//! Un document signé se fabrique et se relit, pour chaque façon d'écrire un PDF. Les PDF de départ
//! sont écrits ici, objet par objet. `outils/controler.py` recommence avec des PDF sortis de vrais
//! logiciels, et des lecteurs qui ne sont pas de nous.

use std::collections::BTreeMap;
use std::sync::LazyLock;

use hayro_syntax::Pdf;
use hayro_syntax::object::{Array, Dict, MaybeRef, Name, Object, Stream, String as Chaine};
use opn_core::*;
use opn_papier::{Erreur, Original, Preuves, Refus, Signataire, document_signe};
use p256::ecdsa::signature::Verifier;
use sha2::{Digest, Sha256};

const LE_17_NOVEMBRE: u64 = 1_794_903_000_000;
static CLASSE: LazyLock<SecretsDeClasse> = LazyLock::new(|| CodeDeClasse::lire("RJ4KP 7MX2D W8QHN").unwrap().secrets());

fn cle(n: u8) -> CleAppareil {
    CleAppareil::depuis_octets(&[n; 32], &[n + 1; 32]).unwrap()
}
fn awa() -> CleAppareil {
    cle(0x11)
}
fn lea() -> CleAppareil {
    cle(0x21)
}
fn julien() -> CleAppareil {
    cle(0x31)
}

/// La façon d'écrire où sont les objets.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Forme {
    /// Une table en texte.
    Table,
    /// Une table dans un flux.
    Flux,
    /// Une table dans un flux, et les objets rangés ensemble dans un autre.
    Groupes,
}
const FORMES: [Forme; 3] = [Forme::Table, Forme::Flux, Forme::Groupes];

/// Écrit un PDF : ses objets, numérotés à partir de 1. Le premier est le catalogue.
fn ecrire(objets: &[&str], forme: Forme, fin: &str) -> Vec<u8> {
    let mut t = b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n".to_vec();
    let groupe = |o: &str| forme == Forme::Groupes && !o.contains("stream");
    // Pour chaque objet : sa sorte, sa place ou le numéro de son groupe, et son rang.
    let mut places = vec![(0u8, 0usize, 65_535usize)];
    let numero_du_groupe = objets.len() + 1;
    let (mut index, mut ensemble) = (String::new(), String::new());
    for (n, o) in objets.iter().enumerate() {
        if groupe(o) {
            places.push((2, numero_du_groupe, index.split(' ').count() / 2));
            index += &format!("{} {} ", n + 1, ensemble.len());
            ensemble += &format!("{o}\n");
        } else {
            places.push((1, t.len(), 0));
            t.extend(format!("{} 0 obj\n{o}\nendobj\n", n + 1).bytes());
        }
    }
    if forme == Forme::Groupes {
        places.push((1, t.len(), 0));
        let nombre = index.split(' ').count() / 2;
        let contenu = format!("{index}{ensemble}");
        t.extend(
            format!(
                "{numero_du_groupe} 0 obj\n<< /Type /ObjStm /N {nombre} /First {} /Length {} >>\nstream\n{contenu}\nendstream\nendobj\n",
                index.len(),
                contenu.len()
            )
            .bytes(),
        );
    }
    let table = t.len();
    if forme == Forme::Table {
        t.extend(format!("xref\n0 {}\n0000000000 65535 f \n", places.len()).bytes());
        places[1..].iter().for_each(|(_, place, _)| t.extend(format!("{place:010} 00000 n \n").bytes()));
        t.extend(format!("trailer\n<< /Size {} /Root 1 0 R {fin} >>\n", places.len()).bytes());
    } else {
        places.push((1, table, 0));
        let donnees: Vec<u8> =
            places.iter().flat_map(|(s, a, b)| [&[*s][..], &(*a as u32).to_be_bytes(), &(*b as u16).to_be_bytes()].concat()).collect();
        let n = places.len();
        t.extend(
            format!("{} 0 obj\n<< /Type /XRef /Size {n} /W [1 4 2] /Root 1 0 R {fin} /Length {} >>\nstream\n", n - 1, donnees.len())
                .bytes(),
        );
        t.extend(donnees);
        t.extend(b"\nendstream\nendobj\n");
    }
    t.extend(format!("startxref\n{table}\n%%EOF").bytes());
    t
}

const CATALOGUE: &str = "<< /Type /Catalog /Pages 2 0 R /AcroForm 5 0 R >>";
const PAGES: &str = "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /MediaBox [0 0 595 842] /Resources << >> >>";
const PREMIERE: &str = "<< /Type /Page /Parent 2 0 R /Contents 7 0 R >>";
const SECONDE: &str = "<< /Type /Page /Parent 2 0 R /Annots [6 0 R] >>";
const FORMULAIRE: &str = "<< /Fields [6 0 R] /DA (/Helv 0 Tf) >>";
const CASE: &str = "<< /Type /Annot /Subtype /Widget /FT /Sig /T (Signature) /F 4 /P 4 0 R /Rect [300 100 500 150] /StructParent 3 >>";
const CONTENU: &str = "<< /Length 27 >>\nstream\n0 0 1 rg 10 10 100 100 re f\nendstream";
const CONVENTION: [&str; 7] = [CATALOGUE, PAGES, PREMIERE, SECONDE, FORMULAIRE, CASE, CONTENU];

fn convention(forme: Forme) -> Vec<u8> {
    ecrire(&CONVENTION, forme, "")
}

/// La même, avec un ou plusieurs objets changés.
fn convention_avec(changes: &[(usize, &str)], ajoutes: &[&str]) -> Vec<u8> {
    let mut objets = CONVENTION.to_vec();
    changes.iter().for_each(|(n, o)| objets[n - 1] = o);
    objets.extend(ajoutes);
    ecrire(&objets, Forme::Table, "")
}

/// Les textes d'une signature, tels que les rend l'app.
struct Dossier {
    document: Document,
    textes: [String; 4],
    recu: String,
    contreseing: String,
}

fn dossier(pdf: &[u8]) -> Dossier {
    let classe = &*CLASSE;
    let responsable = |prenom: &str, nom: &str, role, cle: CleAppareil| Responsable {
        prenom: prenom.into(),
        nom: nom.into(),
        role,
        cle: cle.publique(),
        boite: cle.boite(),
    };
    let responsables = [responsable("Awa", "Diallo", Role::Formateur, awa()), responsable("Julien", "Morel", Role::Centre, julien())];
    let porte =
        Porte::signer(classe, "BTS SIO 2", "Centre Exemple", "9:00-12:30", "13:30-17:00", &[], &responsables, &awa(), LE_17_NOVEMBRE)
            .unwrap();
    let membre = Membre { prenom: "Léa".into(), nom: "Martin".into(), cle: lea().publique(), boite: lea().boite() };
    let acceptation = Acceptation::signer(classe, membre, &awa(), LE_17_NOVEMBRE).unwrap().texte(classe).unwrap();
    let document = Document {
        id: nouvel_identifiant().unwrap(),
        envoi: nouvel_identifiant().unwrap(),
        par: awa().publique(),
        quand: LE_17_NOVEMBRE,
        arrivee: LE_17_NOVEMBRE,
        pour: Destinataires::Classe,
        usage: Usage::ASigner,
        avant: None,
        titre: "Convention de formation".into(),
        fichier: Fichier::nouveau("convention.pdf", "application/pdf", pdf).unwrap(),
    };
    let signature = signer(&document, &lea(), LE_17_NOVEMBRE + 60_000);
    Dossier {
        recu: RecuDeSignature::signer(classe, &signature, &awa(), LE_17_NOVEMBRE + 61_000).unwrap(),
        contreseing: contresigner(&signature, &julien()),
        textes: [porte, acceptation, document.signer(classe, &awa()).unwrap(), signature],
        document,
    }
}

fn signer(document: &Document, qui: &CleAppareil, quand: u64) -> String {
    let trace = Trace::lire("dessin", "400,100;600,100 500,300").unwrap();
    SignatureDeDocument::signer(&CLASSE, document, qui, "Léa", "Martin", trace, quand).unwrap()
}

fn contresigner(signature: &str, qui: &CleAppareil) -> String {
    let trace = Trace::lire("nom", "Julien Morel").unwrap();
    SignatureDeDocument::contresigner(&CLASSE, signature, qui, "Julien", "Morel", trace, LE_17_NOVEMBRE + 90_000).unwrap()
}

impl Dossier {
    fn preuves(&self) -> Preuves<'_> {
        let [porte, acceptation, document, signature] = &self.textes;
        Preuves { porte, acceptation, document, signature, recu: None, contreseing: None }
    }

    fn tout(&self) -> Preuves<'_> {
        Preuves { recu: Some(&self.recu), contreseing: Some(&self.contreseing), ..self.preuves() }
    }
}

fn fabriquer(pdf: &[u8], preuves: Preuves<'_>) -> Result<Vec<u8>, Erreur> {
    document_signe(pdf, &CLASSE, preuves, &lea(), LE_17_NOVEMBRE + 120_000, &|quand| format!("à {} s", (quand - LE_17_NOVEMBRE) / 1000))
}

fn fabrique(pdf: &[u8]) -> Vec<u8> {
    fabriquer(pdf, dossier(pdf).tout()).unwrap()
}

/// Le PDF fabriqué, relu par la bibliothèque.
struct Relu(Pdf);

impl Relu {
    fn nouveau(octets: &[u8]) -> Self {
        Relu(Pdf::new(octets.to_vec()).expect("le PDF fabriqué se relit"))
    }

    fn catalogue(&self) -> Dict<'_> {
        self.0.xref().get(self.0.xref().root_id()).expect("un catalogue")
    }

    fn formulaire(&self) -> Dict<'_> {
        self.catalogue().get("AcroForm").expect("un formulaire")
    }

    fn annotations(&self, page: usize) -> Vec<Dict<'_>> {
        self.0.pages()[page].raw().get::<Array<'_>>("Annots").map(|a| a.iter::<Dict<'_>>().collect()).unwrap_or_default()
    }

    /// Les pièces jointes, avec leur nom dans l'arbre, dans l'ordre du fichier.
    fn pieces(&self) -> Vec<(Vec<u8>, String, String)> {
        let noms: Dict<'_> = self.catalogue().get("Names").expect("des noms");
        let arbre: Array<'_> = noms.get::<Dict<'_>>("EmbeddedFiles").unwrap().get("Names").unwrap();
        let tout: Vec<Object<'_>> = arbre.iter().collect();
        tout.chunks(2)
            .map(|deux| {
                let [Object::String(cle), Object::Dict(fiche)] = deux else { panic!("un nom puis une fiche : {deux:?}") };
                let contenu: Stream<'_> = fiche.get::<Dict<'_>>("EF").unwrap().get("F").unwrap();
                let nom = String::from_utf8(fiche.get::<Chaine<'_>>("UF").unwrap().as_bytes().to_vec()).unwrap();
                (cle.as_bytes().to_vec(), nom, String::from_utf8(contenu.decoded().unwrap().to_vec()).unwrap())
            })
            .collect()
    }

    /// Le texte d'une page que nous avons écrite, comme on le copierait.
    fn texte(&self, page: usize) -> String {
        let page = self.0.pages()[page].raw();
        let polices: Dict<'_> = page.get::<Dict<'_>>("Resources").unwrap().get("Font").unwrap();
        let sens = |nom: &str| -> BTreeMap<String, char> {
            let sens: Stream<'_> = polices.get::<Dict<'_>>(nom).unwrap().get("ToUnicode").unwrap();
            let texte = String::from_utf8(sens.decoded().unwrap().to_vec()).unwrap();
            let lignes = texte.lines().filter_map(|l| l.strip_prefix('<')?.strip_suffix('>')?.split_once("> <"));
            lignes
                .filter(|(g, _)| *g != "0000")
                .map(|(g, c)| (g.into(), char::from_u32(u32::from_str_radix(c, 16).unwrap()).unwrap()))
                .collect()
        };
        let sens = [sens("F0"), sens("F1")];
        let contenu: Stream<'_> = page.get("Contents").unwrap();
        let ops = String::from_utf8(contenu.decoded().unwrap().to_vec()).unwrap();
        let ligne = |l: &str| -> Option<String> {
            let sens = &sens[usize::from(l.strip_prefix("BT /F")?.starts_with('1'))];
            let codes = l.split_once('<')?.1.split_once('>')?.0.as_bytes();
            Some(codes.chunks(4).map(|c| sens[std::str::from_utf8(c).unwrap()]).collect())
        };
        ops.lines().filter_map(ligne).collect::<Vec<_>>().join("\n")
    }
}

fn est(d: &Dict<'_>, cle: &str, valeur: &[u8]) -> bool {
    d.get::<Name<'_>>(cle).is_some_and(|n| n.as_ref() == valeur)
}

#[test]
fn les_octets_du_centre_restent_et_une_page_s_ajoute() {
    for forme in FORMES {
        let pdf = convention(forme);
        assert_eq!(Original::lire(&pdf).unwrap().nombre_de_pages(), 2, "{forme:?}");
        let signe = fabrique(&pdf);
        assert!(signe.starts_with(&pdf));
        let relu = Relu::nouveau(&signe);
        assert_eq!(relu.0.pages().len(), 3, "{forme:?}");
        assert_eq!(relu.catalogue().get::<Dict<'_>>("Pages").unwrap().get::<i32>("Count"), Some(3));
        assert!(relu.0.pages()[0].page_stream().unwrap().starts_with(b"0 0 1 rg"));
        assert!(relu.texte(2).starts_with("Page de signature"));
        // La table est de la même sorte que celle du centre.
        let suite = &signe[pdf.len()..];
        assert_eq!(suite.windows(8).any(|m| m == b"\ntrailer"), forme == Forme::Table);
    }
}

#[test]
fn la_case_recoit_le_dessin_et_ne_demande_plus_rien() {
    for forme in FORMES {
        let pdf = convention(forme);
        let relu = fabrique(&pdf);
        let relu = Relu::nouveau(&relu);
        let [case] = &relu.annotations(1)[..] else { panic!("une seule annotation") };
        assert!(est(case, "Subtype", b"Stamp"));
        assert!(!case.contains_key("FT") && !case.contains_key("T"));
        assert_eq!(case.get::<Array<'_>>("Rect").unwrap().iter::<f32>().collect::<Vec<_>>(), [300.0, 100.0, 500.0, 150.0]);
        assert_eq!(case.get::<i32>("StructParent"), Some(3), "la case garde sa place pour les lecteurs d'écran");
        let dessin: Stream<'_> = case.get::<Dict<'_>>("AP").unwrap().get("N").unwrap();
        assert_eq!(dessin.dict().get::<Array<'_>>("BBox").unwrap().iter::<f32>().collect::<Vec<_>>(), [0.0, 0.0, 200.0, 50.0]);
        let champs: Vec<Dict<'_>> = relu.formulaire().get::<Array<'_>>("Fields").unwrap().iter().collect();
        assert_eq!(champs.len(), 1, "il ne reste que le sceau");
        assert!(est(&champs[0], "FT", b"Sig") && champs[0].contains_key("V"));
        assert!(relu.formulaire().contains_key("DA"), "le reste du formulaire ne change pas");
        assert_eq!(relu.formulaire().get::<i32>("SigFlags"), Some(3));
    }
}

/// Trois cases sur la seconde page, avec les noms donnés.
fn avec_trois_cases(noms: [&str; 3]) -> Vec<u8> {
    let case = |rang: usize, nom: &str| {
        let x = 50 + 170 * rang;
        format!("<< /Type /Annot /Subtype /Widget /FT /Sig /T ({nom}) /P 4 0 R /Rect [{x} 100 {} 150] >>", x + 150)
    };
    let [une, deux, trois] = [case(0, noms[0]), case(1, noms[1]), case(2, noms[2])];
    let page = "<< /Type /Page /Parent 2 0 R /Annots [6 0 R 8 0 R 9 0 R] >>";
    convention_avec(&[(4, page), (5, "<< /Fields [6 0 R 8 0 R 9 0 R] >>"), (6, &une)], &[&deux, &trois])
}

#[test]
fn chaque_case_va_a_qui_son_nom_dit() {
    let pour =
        |noms| -> Vec<Option<Signataire>> { Original::lire(&avec_trois_cases(noms)).unwrap().cases().iter().map(|c| c.pour).collect() };
    let [apprenant, centre, autre] = [Signataire::Apprenant, Signataire::Centre, Signataire::Autre].map(Some);
    assert_eq!(pour(["Le stagiaire", "L'entreprise", "Le centre"]), [apprenant, autre, centre]);
    assert_eq!(pour(["Alternant", "Maitre d'apprentissage", "CFA"]), [apprenant, autre, centre]);
    assert_eq!(pour(["Apprenti", "Representant legal de l'apprenti", "Representant du centre"]), [apprenant, autre, centre]);
    assert_eq!(pour(["Signature1", "Contrat d'apprentissage", "Signature3"]), [None; 3]);

    let pdf = avec_trois_cases(["Le stagiaire", "L'entreprise", "Le centre"]);
    let d = dossier(&pdf);
    for (preuves, remplies) in [(d.preuves(), [true, false, false]), (d.tout(), [true, false, true])] {
        let signe = fabriquer(&pdf, preuves).unwrap();
        let relu = Relu::nouveau(&signe);
        assert_eq!(relu.annotations(1).iter().map(|a| est(a, "Subtype", b"Stamp")).collect::<Vec<_>>(), remplies);
        let champs = relu.formulaire().get::<Array<'_>>("Fields").unwrap().iter::<Dict<'_>>().count();
        assert_eq!(champs, 4 - remplies.iter().filter(|r| **r).count());
    }
}

#[test]
fn une_seule_case_est_a_l_apprenant_sauf_si_son_nom_dit_autre_chose() {
    let pour = |nom: &str| {
        let case = CASE.replace("(Signature)", nom);
        let cases = Original::lire(&convention_avec(&[(6, &case)], &[])).unwrap().cases();
        cases.iter().map(|c| (c.nom.clone(), c.page, c.pour)).collect::<Vec<_>>()
    };
    assert_eq!(pour("(Champ 1)"), [("Champ 1".into(), 1, Some(Signataire::Apprenant))]);
    assert_eq!(pour("(Cachet du centre)"), [("Cachet du centre".into(), 1, Some(Signataire::Centre))]);
    assert_eq!(pour("(Employeur)"), [("Employeur".into(), 1, Some(Signataire::Autre))]);
    assert_eq!(pour("<FEFF00C900740075006400690061006E0074>"), [("Étudiant".into(), 1, Some(Signataire::Apprenant))]);
}

#[test]
fn une_case_rangee_dans_un_groupe_en_sort_seule() {
    let page = "<< /Type /Page /Parent 2 0 R /Annots 11 0 R >>";
    let groupe = "<< /T (signatures) /FT /Sig /Kids 12 0 R >>";
    let pdf = convention_avec(
        &[(4, page), (5, "<< /Fields 13 0 R >>"), (6, groupe)],
        &[
            "<< /FT /Tx /T (ville) /Parent 6 0 R /Type /Annot /Subtype /Widget /P 4 0 R /Rect [50 100 150 120] >>",
            "<< /T (apprenant) /Parent 6 0 R /Kids [10 0 R] >>",
            "<< /Type /Annot /Subtype /Widget /Parent 9 0 R /P 4 0 R /Rect [300 100 500 150] >>",
            "[8 0 R 10 0 R]",
            "[8 0 R 9 0 R]",
            "[6 0 R]",
        ],
    );
    let [case] = &Original::lire(&pdf).unwrap().cases()[..] else { panic!("une case") };
    assert_eq!((case.nom.as_str(), case.pour), ("signatures.apprenant", Some(Signataire::Apprenant)));
    let signe = fabrique(&pdf);
    let relu = Relu::nouveau(&signe);
    let annotations = relu.annotations(1);
    assert!(est(&annotations[0], "FT", b"Tx") && est(&annotations[1], "Subtype", b"Stamp"));
    let champs: Vec<Dict<'_>> = relu.formulaire().get::<Array<'_>>("Fields").unwrap().iter().collect();
    assert_eq!(champs.len(), 2);
    let restent: Vec<Dict<'_>> = champs[0].get::<Array<'_>>("Kids").unwrap().iter().collect();
    assert_eq!(restent.len(), 1, "le champ signé est sorti du groupe, l'autre y reste");
    assert!(est(&restent[0], "FT", b"Tx"));
}

#[test]
fn une_case_signee_cachee_ou_sans_page_ne_se_remplit_pas() {
    let cases = |changes: &[(usize, &str)]| Original::lire(&convention_avec(changes, &[])).unwrap().cases().len();
    assert_eq!(cases(&[]), 1);
    assert_eq!(cases(&[(6, &CASE.replace("/F 4", "/V 7 0 R"))]), 0);
    assert_eq!(cases(&[(6, &CASE.replace("300 100 500 150", "0 0 0 0"))]), 0);
    assert_eq!(cases(&[(6, &CASE.replace("/Sig", "/Tx"))]), 0);
    assert_eq!(cases(&[(4, "<< /Type /Page /Parent 2 0 R >>")]), 0);
    assert_eq!(cases(&[(1, "<< /Type /Catalog /Pages 2 0 R >>")]), 0);
}

#[test]
fn sur_une_page_tournee_le_dessin_se_lit_droit() {
    for (angle, cadre, tour) in [
        (0, [200.0, 50.0], [1.0, 0.0, 0.0, 1.0]),
        (90, [50.0, 200.0], [0.0, 1.0, -1.0, 0.0]),
        (180, [200.0, 50.0], [-1.0, 0.0, 0.0, -1.0]),
        (270, [50.0, 200.0], [0.0, -1.0, 1.0, 0.0]),
    ] {
        let pages = PAGES.replace("/Count 2", &format!("/Count 2 /Rotate {angle}"));
        let signe = fabrique(&convention_avec(&[(2, &pages)], &[]));
        let relu = Relu::nouveau(&signe);
        let dessin: Stream<'_> = relu.annotations(1)[0].get::<Dict<'_>>("AP").unwrap().get("N").unwrap();
        let nombres = |cle: &str| dessin.dict().get::<Array<'_>>(cle).unwrap().iter::<f32>().collect::<Vec<_>>();
        assert_eq!((&nombres("BBox")[2..], &nombres("Matrix")[..4]), (&cadre[..], &tour[..]), "{angle} degrés");
        assert_eq!(relu.0.pages()[2].rotation() as u8, 0, "notre page reste droite");
    }
}

#[test]
fn les_textes_qui_prouvent_la_signature_sont_joints() {
    let pdf = convention(Forme::Table);
    let d = dossier(&pdf);
    let pieces = |preuves| Relu::nouveau(&fabriquer(&pdf, preuves).unwrap()).pieces();
    let tous = pieces(d.tout());
    let noms: Vec<&str> = tous.iter().map(|(_, nom, _)| nom.as_str()).collect();
    assert_eq!(noms, ["acceptation.txt", "contreseing.txt", "document.txt", "porte.txt", "recu.txt", "signature.txt", "verifier.txt"]);
    assert!(tous.is_sorted_by(|a, b| a.0 < b.0), "un lecteur cherche les noms dans l'ordre");
    let contenus: Vec<&str> = tous.iter().take(6).map(|(.., c)| c.as_str()).collect();
    let [porte, acceptation, document, signature] = &d.textes;
    assert_eq!(contenus, [acceptation, &d.contreseing, document, porte, &d.recu, signature]);
    assert!(tous[6].2.contains(&format!("ses\n{} premiers octets", pdf.len())));
    assert!(tous.iter().all(|(.., c)| !c.contains("RJ4KP")), "le code de la classe n'y est pas");
    let noms: Vec<String> = pieces(d.preuves()).into_iter().map(|(_, nom, _)| nom).collect();
    assert_eq!(noms, ["acceptation.txt", "document.txt", "porte.txt", "signature.txt", "verifier.txt"]);
}

#[test]
fn les_pieces_du_centre_restent_devant_les_notres() {
    let fiche = |n: usize| format!("<< /Type /Filespec /F ({n}.txt) /UF ({n}.txt) /EF << /F 12 0 R >> >>");
    let pdf = convention_avec(
        &[(1, "<< /Type /Catalog /Pages 2 0 R /Names 8 0 R /AF [11 0 R] >>")],
        &[
            "<< /Dests 7 0 R /EmbeddedFiles << /Kids [9 0 R 10 0 R] >> >>",
            "<< /Limits [(a) (a)] /Names [(a) 11 0 R] >>",
            "<< /Limits [(signature.txt) (signature.txt)] /Names [(signature.txt) 13 0 R] >>",
            &fiche(1),
            "<< /Type /EmbeddedFile /Length 6 >>\nstream\nannexe\nendstream",
            &fiche(2),
        ],
    );
    let signe = fabrique(&pdf);
    let relu = Relu::nouveau(&signe);
    let pieces = relu.pieces();
    assert_eq!(pieces.iter().map(|p| p.1.as_str()).take(3).collect::<Vec<_>>(), ["1.txt", "2.txt", "acceptation.txt"]);
    assert_eq!((pieces.len(), pieces[0].2.as_str()), (9, "annexe"));
    assert!(pieces.is_sorted_by(|a, b| a.0 < b.0));
    assert_eq!(relu.catalogue().get::<Array<'_>>("AF").unwrap().iter::<Dict<'_>>().count(), 8);
    assert!(relu.catalogue().get::<Dict<'_>>("Names").unwrap().contains_key("Dests"));
    // Signé une seconde fois, pour quelqu'un d'autre : rien ne se perd, et aucun nom ne sert deux fois.
    let encore = Relu::nouveau(&fabrique(&signe)).pieces();
    assert_eq!(encore.len(), 16);
    assert!(encore.is_sorted_by(|a, b| a.0 < b.0));
}

#[test]
fn la_page_dit_qui_a_signe_quand_et_comment_le_verifier() {
    let pdf = convention(Forme::Table);
    let d = dossier(&pdf);
    let texte = |preuves| Relu::nouveau(&fabriquer(&pdf, preuves).unwrap()).texte(2);
    let empreinte: String = Sha256::digest(&pdf).iter().map(|o| format!("{o:02x}")).collect();
    let tout = texte(d.tout());
    for attendu in [
        "Page de signature\nConvention de formation\nBTS SIO 2, Centre Exemple\n",
        "\nSigné par\nLéa Martin\nà 60 s\nReçu par Awa Diallo le à 61 s.\n",
        "\nContresigné par\nJulien Morel\nà 90 s\nNom tapé à la place d'un dessin.\n",
        &empreinte,
    ] {
        assert!(tout.contains(attendu), "il manque {attendu:?} dans :\n{tout}");
    }
    let sans = texte(d.preuves());
    assert!(!sans.contains("Contresigné") && !sans.contains("Reçu par"));
}

/// Les éléments DER écrits à la suite : leur balise, leur contenu, et leurs octets entiers.
fn der(mut t: &[u8]) -> Vec<(u8, &[u8], &[u8])> {
    let mut trouves = Vec::new();
    while !t.is_empty() {
        let (tete, longueur) = match t[1] {
            0x81 => (3, t[2] as usize),
            0x82 => (4, (t[2] as usize) << 8 | t[3] as usize),
            l => (2, l as usize),
        };
        trouves.push((t[0], &t[tete..tete + longueur], &t[..tete + longueur]));
        t = &t[tete + longueur..];
    }
    trouves
}

#[test]
fn le_sceau_couvre_tout_le_fichier_et_se_verifie_avec_la_cle_de_l_appareil() {
    for forme in FORMES {
        let signe = fabrique(&convention(forme));
        let relu = Relu::nouveau(&signe);
        let champ: Dict<'_> = relu.annotations(2)[0].clone();
        let sceau: Dict<'_> = champ.get("V").unwrap();
        assert!(est(&sceau, "SubFilter", b"ETSI.CAdES.detached"));
        let plage: Vec<usize> = sceau.get::<Array<'_>>("ByteRange").unwrap().iter::<i32>().map(|n| n as usize).collect();
        let [0, avant, apres, reste] = plage[..] else { panic!("quatre nombres : {plage:?}") };
        assert_eq!(apres + reste, signe.len(), "rien n'échappe au sceau");
        assert_eq!((signe[avant], signe[apres - 1]), (b'<', b'>'), "sauf sa propre place");
        let empreinte = Sha256::new().chain_update(&signe[..avant]).chain_update(&signe[apres..]).finalize();

        let contenu = sceau.get::<Chaine<'_>>("Contents").unwrap().as_bytes().to_vec();
        let enveloppe = 4 + (usize::from(contenu[2]) << 8 | usize::from(contenu[3]));
        let donnees = der(der(der(&contenu[..enveloppe])[0].1)[1].1)[0].1;
        let donnees = der(donnees);
        let certificat = donnees[3].1;
        let signataire = der(der(donnees[4].1)[0].1);
        let (attributs, signature) = (signataire[3].1, signataire[5].1);
        let valeurs: Vec<&[u8]> = der(attributs).iter().map(|a| der(der(a.1)[1].1)[0].1).collect();
        assert!(valeurs.contains(&&empreinte[..]), "l'empreinte signée est celle du fichier");
        assert!(valeurs.iter().any(|v| v.ends_with(&Sha256::digest(certificat))), "le certificat est désigné par son empreinte");
        assert!(der(attributs).is_sorted_by(|a, b| a.2 < b.2));

        let cle = p256::ecdsa::VerifyingKey::from_sec1_bytes(&lea().publique().octets()).unwrap();
        // La norme signe ces attributs comme un ensemble ordinaire, sans la balise propre à l'enveloppe.
        let mut a_signer = signataire[3].2.to_vec();
        a_signer[0] = 0x31;
        cle.verify(&a_signer, &p256::ecdsa::Signature::from_der(signature).unwrap()).unwrap();

        let parties = der(der(certificat)[0].1);
        cle.verify(parties[0].2, &p256::ecdsa::Signature::from_der(&parties[2].1[1..]).unwrap()).unwrap();
        let lisible = String::from_utf8_lossy(certificat);
        assert!(lisible.contains("Léa Martin") && lisible.contains("Centre Exemple"));
    }
}

#[test]
fn le_sceau_est_au_nom_de_celui_qui_fabrique_le_fichier() {
    let pdf = convention(Forme::Table);
    let d = dossier(&pdf);
    // Un adjoint nommé après la signature n'est pas dans la porte du dossier : il agit pour le centre.
    for (appareil, nom) in [(lea(), "Léa Martin"), (julien(), "Julien Morel"), (cle(0x41), "Centre Exemple")] {
        let signe = document_signe(&pdf, &CLASSE, d.preuves(), &appareil, LE_17_NOVEMBRE, &|_| "l'heure".into()).unwrap();
        let relu = Relu::nouveau(&signe);
        let sceau: Dict<'_> = relu.annotations(2)[0].get("V").unwrap();
        let ecrit = sceau.get::<Chaine<'_>>("Name").unwrap();
        let ecrit: Vec<u16> = ecrit.as_bytes()[2..].chunks(2).map(|c| u16::from_be_bytes([c[0], c[1]])).collect();
        assert_eq!(String::from_utf16(&ecrit).unwrap(), nom);
        // Dans le certificat, le nom suit l'étiquette du nom commun (2.5.4.3) et sa longueur.
        let contenu = sceau.get::<Chaine<'_>>("Contents").unwrap().as_bytes().to_vec();
        let attendu = [&[0x55, 0x04, 0x03, 0x0c, nom.len() as u8][..], nom.as_bytes()].concat();
        assert!(contenu.windows(attendu.len()).any(|m| m == attendu), "{nom}");
        assert_eq!(sceau.get::<Chaine<'_>>("M").unwrap().as_bytes(), b"D:20261117081000Z");
    }
}

#[test]
fn le_fichier_garde_son_premier_identifiant() {
    let identifiants = |fin: &str, forme| {
        let signe = fabrique(&ecrire(&CONVENTION, forme, fin));
        let ou = signe.windows(4).rposition(|m| m == b"/ID ").unwrap();
        String::from_utf8_lossy(&signe[ou..]).lines().next().unwrap().to_owned()
    };
    for forme in [Forme::Table, Forme::Flux] {
        assert!(identifiants("/ID [<C0DE> <AB>]", forme).starts_with("/ID [<C0DE> <"));
        assert!(identifiants("/ID [(un \\) deux) (x)]", forme).starts_with("/ID [(un \\) deux) <"));
        assert!(!identifiants("/ID [<C0DE> <AB>]", forme).contains("<AB>"), "le second change à chaque écriture");
        assert!(identifiants("", forme).starts_with("/ID [<"));
    }
}

#[test]
fn un_pdf_qu_on_ne_peut_pas_signer_se_refuse_avant_l_envoi() {
    let refus = |pdf: &[u8]| Original::lire(pdf).err();
    assert_eq!(refus(b""), Some(Refus::PasUnPdf));
    assert_eq!(refus(b"\x89PNG\r\n\x1a\n"), Some(Refus::PasUnPdf));
    let bon = convention(Forme::Table);
    assert_eq!(refus(&bon), None);
    assert_eq!(refus(&bon[..bon.len() / 2]), Some(Refus::Abime));
    let texte = String::from_utf8_lossy(&bon).into_owned();
    let ailleurs = texte.split("startxref").next().unwrap().to_string() + "startxref\n3\n%%EOF";
    assert_eq!(refus(ailleurs.as_bytes()), Some(Refus::Abime));
    let certifie = convention_avec(&[(1, "<< /Type /Catalog /Pages 2 0 R /Perms << /DocMDP 7 0 R >> >>")], &[]);
    assert_eq!(refus(&certifie), Some(Refus::Verrouille));
    let chiffre = ecrire(&CONVENTION, Forme::Table, "/Encrypt << /Filter /Standard /V 1 /R 2 /O (x) /U (x) /P -4 >> /ID [<00> <00>]");
    assert_eq!(refus(&chiffre), Some(Refus::Protege));
    // Celui-là s'ouvre sans mot de passe, mais interdit les changements.
    assert_eq!(refus(include_bytes!("pdf/protege.pdf")), Some(Refus::Protege));
    let sans_page = convention_avec(&[(2, "<< /Type /Pages /Kids [] /Count 0 >>")], &[]);
    assert_eq!(refus(&sans_page), Some(Refus::Abime));
}

#[test]
fn des_preuves_qui_ne_vont_pas_ensemble_se_refusent() {
    let pdf = convention(Forme::Table);
    let d = dossier(&pdf);
    let essai = |preuves| fabriquer(&pdf, preuves).err();
    let refus = |e| Some(Erreur::Preuve(e));
    assert_eq!(essai(d.tout()), None);

    let autre = dossier(&convention(Forme::Flux));
    assert_eq!(fabriquer(&pdf, autre.preuves()).err(), Some(Erreur::AutrePdf));
    assert!(
        matches!(essai(Preuves { document: &autre.textes[2], ..d.preuves() }), Some(Erreur::Preuve(_))),
        "la signature d'un autre document"
    );
    assert!(matches!(essai(Preuves { recu: Some(&autre.recu), ..d.preuves() }), Some(Erreur::Preuve(_))), "le reçu d'une autre signature");
    assert!(matches!(essai(Preuves { contreseing: Some(&autre.contreseing), ..d.preuves() }), Some(Erreur::Preuve(_))));

    let d_un_autre = signer(&d.document, &cle(0x41), LE_17_NOVEMBRE + 60_000);
    assert_eq!(
        essai(Preuves { signature: &d_un_autre, ..d.preuves() }),
        refus(opn_core::Erreur::MembreInconnu),
        "une autre clé que l'acceptée"
    );
    let par_un_inconnu = contresigner(&d.textes[3], &cle(0x41));
    assert!(matches!(essai(Preuves { contreseing: Some(&par_un_inconnu), ..d.preuves() }), Some(Erreur::Preuve(_))));

    let [reserve, a_garder] =
        [Usage::ASignerPourLeCentre, Usage::AGarder].map(|usage| Document { usage, ..d.document.clone() }.signer(&CLASSE, &awa()).unwrap());
    assert_eq!(essai(Preuves { document: &reserve, ..d.preuves() }), None);
    assert_eq!(
        essai(Preuves { document: &a_garder, ..d.preuves() }),
        refus(opn_core::Erreur::ChampInvalide),
        "un document qui ne se signe pas"
    );
}

#[test]
fn un_formulaire_en_deux_versions_ne_garde_que_celle_qu_on_remplit() {
    let pdf = convention_avec(
        &[(1, "<< /Type /Catalog /Pages 2 0 R /Perms << /UR3 7 0 R >> /AcroForm << /Fields [6 0 R] /XFA [(datasets) 7 0 R] >> >>")],
        &[],
    );
    let signe = fabrique(&pdf);
    let relu = Relu::nouveau(&signe);
    assert!(!relu.formulaire().contains_key("XFA") && !relu.catalogue().contains_key("Perms"));
}

#[test]
fn nos_objets_ne_prennent_pas_la_place_d_un_autre() {
    // Une page cite un contenu qui n'existe pas. Il ne doit pas se mettre à exister.
    for numero in 8..24 {
        let page = format!("<< /Type /Page /Parent 2 0 R /Contents {numero} 0 R >>");
        let signe = fabrique(&convention_avec(&[(3, &page)], &[]));
        let relu = Relu::nouveau(&signe);
        assert!(relu.0.pages()[0].page_stream().unwrap_or_default().is_empty(), "l'objet {numero}");
    }
    // Un fichier dit avoir quatre objets, et il en a dix. Le huitième range les autres.
    let mut pdf = ecrire(&CONVENTION, Forme::Groupes, "/Index [0 10]");
    let ou = pdf.windows(8).position(|m| m == b"/Size 10").unwrap();
    pdf[ou..ou + 8].copy_from_slice(b"/Size 4 ");
    let signe = fabrique(&pdf);
    let relu = Relu::nouveau(&signe);
    assert_eq!(relu.0.pages().len(), 3);
    assert!(relu.formulaire().contains_key("DA"));
    assert!(est(&relu.annotations(1)[0], "Subtype", b"Stamp"));
    assert!(relu.0.pages()[0].page_stream().unwrap().starts_with(b"0 0 1 rg"));
}

#[test]
fn un_pdf_abime_se_refuse_ou_garde_sa_page() {
    // La table compte ses objets à partir de six au lieu de zéro.
    let texte = convention(Forme::Table);
    let ou = texte.windows(7).position(|m| m == b"xref\n0 ").unwrap();
    let decale = [&texte[..ou], b"xref\n6 ", &texte[ou + 7..]].concat();
    assert_eq!(Original::lire(&decale).err(), Some(Refus::Abime));
    // Celui-là, trouvé au hasard, accepte une page vide et perd la nôtre.
    let perdue = include_bytes!("pdf/page-perdue.pdf");
    assert!(Original::lire(perdue).is_ok());
    assert_eq!(fabriquer(perdue, dossier(perdue).preuves()).err(), Some(Erreur::Pdf(Refus::Abime)));

    for forme in FORMES {
        let bon = convention(forme);
        for (rang, ecrit) in (0..bon.len()).flat_map(|i| b"<9".map(|o| (i, o))) {
            let mut casse = bon.clone();
            casse[rang] = ecrit;
            let Ok(original) = Original::lire(&casse) else { continue };
            original.cases();
            if ecrit == b'9' && rang % 5 == 0 {
                let relu = Relu::nouveau(&fabrique(&casse));
                assert_eq!(relu.0.pages().len(), original.nombre_de_pages() + 1, "{forme:?}, octet {rang}");
            }
        }
        (0..bon.len()).for_each(|fin| drop(Original::lire(&bon[..fin])));
    }
}

#[test]
fn une_case_citee_deux_fois_ne_compte_qu_une_fois() {
    let pdf = convention_avec(&[(5, "<< /Fields [6 0 R 6 0 R] >>")], &[]);
    assert_eq!(Original::lire(&pdf).unwrap().cases().len(), 1);
    let signe = fabrique(&pdf);
    let relu = Relu::nouveau(&signe);
    let champs: Vec<MaybeRef<Object<'_>>> = relu.formulaire().get::<Array<'_>>("Fields").unwrap().raw_iter().collect();
    assert_eq!(champs.len(), 1);
}
