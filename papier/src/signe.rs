//! Un document signé. Les octets du centre restent les premiers du fichier. À la suite : une page de
//! signature, le dessin dans la case du document s'il y en a une, les textes signés qui prouvent tout
//! ça, et le sceau de l'appareil qui fabrique le fichier.

use opn_core::{
    Acceptation, CleAppareil, ClePublique, Document, Porte, RecuDeSignature, SecretsDeClasse, SignatureDeDocument, Trace, Usage,
};
use sha2::{Digest, Sha256};

use crate::brut::{Dictionnaire, Reference, chaine, ecrire_le_tableau};
use crate::ecriture::Ecriture;
use crate::original::{Case, Original, Refus, Signataire};
use crate::page::{HAUTEUR, LARGEUR, Polices, Toile};
use crate::police::{Graisse, Lettres};
use crate::sceau::{Titulaire, poser_la_case, sceller};

const VERIFIER: &str = include_str!("verifier.py");
const MARGE: f32 = 56.7;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Erreur {
    /// Un des textes ne prouve pas ce qu'on lui demande.
    Preuve(opn_core::Erreur),
    /// Le PDF n'est pas celui que le document annonce.
    AutrePdf,
    Pdf(Refus),
}

impl Erreur {
    pub fn code(self) -> &'static str {
        match self {
            Erreur::Preuve(e) => e.code(),
            Erreur::AutrePdf => "autre-pdf",
            Erreur::Pdf(r) => r.code(),
        }
    }
}

impl From<opn_core::Erreur> for Erreur {
    fn from(e: opn_core::Erreur) -> Self {
        Erreur::Preuve(e)
    }
}

impl From<Refus> for Erreur {
    fn from(r: Refus) -> Self {
        Erreur::Pdf(r)
    }
}

/// Les textes signés qui prouvent qu'un apprenant a signé un document.
#[derive(Clone, Copy)]
pub struct Preuves<'a> {
    pub porte: &'a str,
    pub acceptation: &'a str,
    pub document: &'a str,
    pub signature: &'a str,
    pub recu: Option<&'a str>,
    pub contreseing: Option<&'a str>,
}

/// Les preuves relues : tout ce qu'écrit la page de signature vient d'elles.
struct Lues<'a> {
    textes: Preuves<'a>,
    porte: Porte,
    acceptation: Acceptation,
    document: Document,
    signature: SignatureDeDocument,
    recu: Option<RecuDeSignature>,
    contreseing: Option<SignatureDeDocument>,
}

impl<'a> Preuves<'a> {
    fn relire(self, classe: &SecretsDeClasse) -> Result<Lues<'a>, Erreur> {
        let porte = Porte::lire(classe, self.porte)?;
        let responsables: Vec<ClePublique> = porte.responsables.iter().map(|r| r.cle.clone()).collect();
        let document = Document::lire(classe, self.document, &responsables)?;
        if document.usage != Usage::ASigner {
            return Err(opn_core::Erreur::ChampInvalide.into());
        }
        let signature = SignatureDeDocument::lire(classe, self.signature, &document.id, &document.fichier.empreinte())?;
        let acceptation = Acceptation::lire(classe, self.acceptation, &responsables)?;
        if acceptation.membre.cle != signature.cle {
            return Err(opn_core::Erreur::MembreInconnu.into());
        }
        let recu = self.recu.map(|t| RecuDeSignature::lire(classe, t, self.signature, &responsables)).transpose()?;
        let contreseing =
            self.contreseing.map(|t| SignatureDeDocument::lire_contreseing(classe, t, self.signature, &responsables)).transpose()?;
        Ok(Lues { textes: self, porte, acceptation, document, signature, recu, contreseing })
    }
}

impl Lues<'_> {
    /// Le nom d'un responsable. Une clé que la porte ne connaît pas est celle d'un adjoint nommé
    /// depuis : il fabrique le fichier au nom du centre.
    fn responsable(&self, cle: &ClePublique) -> String {
        let connu = self.porte.responsables.iter().find(|r| r.cle == *cle);
        connu.map_or_else(|| self.porte.centre.clone(), |r| format!("{} {}", r.prenom, r.nom))
    }

    /// À qui est l'appareil qui fabrique le fichier.
    fn titulaire(&self, appareil: &ClePublique) -> String {
        if *appareil == self.signature.cle { nom_de(&self.signature) } else { self.responsable(appareil) }
    }
}

fn nom_de(s: &SignatureDeDocument) -> String {
    format!("{} {}", s.prenom, s.nom)
}

/// Fabrique le document signé. `heure` écrit un instant comme on le lit : « mardi 17 novembre 2026 à
/// 9 h 14, heure de Paris ».
pub fn document_signe(
    pdf: &[u8],
    classe: &SecretsDeClasse,
    preuves: Preuves<'_>,
    appareil: &CleAppareil,
    maintenant: u64,
    heure: &dyn Fn(u64) -> String,
) -> Result<Vec<u8>, Erreur> {
    let lues = preuves.relire(classe)?;
    if !lues.document.fichier.est_fait_de(pdf) {
        return Err(Erreur::AutrePdf);
    }
    let original = Original::lire(pdf)?;
    let mut e = original.ecrire_a_la_suite();
    let mut lettres = Lettres::default();
    let polices = Polices::reserver(&mut e);

    let cases = original.cases();
    let mut remplies = Vec::new();
    for (qui, signature) in [(Signataire::Apprenant, Some(&lues.signature)), (Signataire::Centre, lues.contreseing.as_ref())] {
        let Some(signature) = signature else { continue };
        for case in cases.iter().filter(|c| c.pour == Some(qui)) {
            remplir(&mut e, &original, case, signature, &polices, &mut lettres);
            remplies.push(case);
        }
    }

    let (page, sceau) = (e.numero(), e.numero());
    let mut toile = Toile::nouvelle(&mut lettres);
    page_de_signature(&mut toile, &lues, pdf, heure);
    let contenu = e.ajouter_un_flux("", &toile.octets());
    e.poser(
        page,
        format!(
            "<< /Type /Page /Parent {} /MediaBox [0 0 {LARGEUR} {HAUTEUR}] /CropBox [0 0 {LARGEUR} {HAUTEUR}] /Rotate 0 /Resources {} /Contents {contenu} /Annots [{sceau}] >>",
            original.pages,
            polices.ressources()
        ),
    );
    polices.ecrire(&mut e, &lettres);

    original.ajouter_une_page(&mut e, page)?;

    let nom = lues.titulaire(&appareil.publique());
    let titulaire = Titulaire { nom: &nom, centre: &lues.porte.centre };
    poser_la_case(&mut e, sceau, page, &titulaire, "Document signé dans Opn-Link", maintenant);

    let mut catalogue = original.dictionnaire(original.racine).ok_or(Refus::Abime)?;
    let formulaire = formulaire(&mut e, &original, &remplies, sceau);
    catalogue.mettre("AcroForm", formulaire.to_string());
    joindre(&mut e, &original, &mut catalogue, &pieces(&lues, pdf.len()));
    // Des droits d'usage vaudraient pour le fichier d'avant : Acrobat se plaindrait du changement.
    catalogue.retirer("Perms");
    e.poser(original.racine, catalogue.octets());
    Ok(original.relire(sceller(e.finir(), appareil, &titulaire))?)
}

/// Met la trace dans une case du document. Le champ à signer devient un simple tampon, à la même
/// place : la page du centre ne change pas, et la case ne demande plus rien.
fn remplir(e: &mut Ecriture, original: &Original, case: &Case, signature: &SignatureDeDocument, polices: &Polices, lettres: &mut Lettres) {
    let [x0, y0, x1, y1] = case.cadre;
    // Sur une page qui se montre tournée, le dessin se tourne dans l'autre sens pour se lire droit.
    let couchee = case.quarts % 2 == 1;
    let (largeur, hauteur) = if couchee { (y1 - y0, x1 - x0) } else { (x1 - x0, y1 - y0) };
    let tour = ["1 0 0 1 0 0", "0 1 -1 0 0 0", "-1 0 0 -1 0 0", "0 -1 1 0 0 0"][case.quarts as usize];
    let mut toile = Toile::nouvelle(lettres);
    toile.trace_a_l_aise(&signature.trace, [0.0, 0.0, largeur, hauteur]);
    let dessin = e.ajouter_un_flux(
        &format!(
            "/Type /XObject /Subtype /Form /BBox [0 0 {largeur:.2} {hauteur:.2}] /Matrix [{tour}] /Resources {}",
            polices.ressources()
        ),
        &toile.octets(),
    );
    let ancien = original.dictionnaire(case.dessin).unwrap_or_default();
    let mut tampon = Dictionnaire::default();
    for (cle, valeur) in [("Type", "/Annot"), ("Subtype", "/Stamp"), ("F", "708")] {
        tampon.mettre(cle, valeur);
    }
    tampon.mettre("Rect", format!("[{x0:.2} {y0:.2} {x1:.2} {y1:.2}]"));
    tampon.mettre("Contents", chaine(&format!("Signature de {}", nom_de(signature))));
    tampon.mettre("AP", format!("<< /N {dessin} >>"));
    for cle in ["P", "StructParent"] {
        if let Some(v) = ancien.valeur(cle) {
            tampon.mettre(cle, v);
        }
    }
    e.poser(case.dessin, tampon.octets());
}

/// Le formulaire du document, sans les champs devenus des tampons, et avec la case du sceau.
fn formulaire(e: &mut Ecriture, original: &Original, remplies: &[&Case], sceau: Reference) -> Reference {
    let sans_les_remplies = |champs: Vec<Vec<u8>>| -> Vec<Vec<u8>> {
        champs.into_iter().filter(|c| Reference::lire(c).is_none_or(|r| remplies.iter().all(|case| case.champ != r))).collect()
    };
    let mut parents: Vec<Reference> = remplies.iter().filter_map(|c| c.parent).collect();
    parents.dedup();
    for parent in parents {
        if let Some(mut d) = original.dictionnaire(parent) {
            let enfants = d.valeur("Kids").and_then(|k| original.tableau(k)).unwrap_or_default();
            d.mettre("Kids", ecrire_le_tableau(&sans_les_remplies(enfants)));
            e.poser(parent, d.octets());
        }
    }
    let mut formulaire = original.formulaire().unwrap_or_default();
    let mut champs = sans_les_remplies(formulaire.valeur("Fields").and_then(|f| original.tableau(f)).unwrap_or_default());
    champs.push(sceau.to_string().into());
    formulaire.mettre("Fields", ecrire_le_tableau(&champs));
    // Il y a des signatures, et on n'ajoute rien qu'à la suite.
    formulaire.mettre("SigFlags", "3");
    // La version XFA du même formulaire ne connaît pas ces changements, et passerait devant.
    formulaire.retirer("XFA");
    e.ajouter(formulaire.octets())
}

/// Les textes joints au PDF : le nom du fichier, ce qu'il dit, son contenu.
fn pieces(lues: &Lues<'_>, taille: usize) -> Vec<(&'static str, String, String)> {
    let t = &lues.textes;
    let qui = nom_de(&lues.signature);
    let par = |cle: &ClePublique| lues.responsable(cle);
    let mut pieces = vec![
        (
            "porte.txt",
            format!("La classe, le centre et la clé de chaque responsable, signés par {}", par(&lues.porte.chef().cle)),
            t.porte.to_string(),
        ),
        ("acceptation.txt", format!("{} accepte l'appareil de {qui} dans la classe", par(&lues.acceptation.par)), t.acceptation.into()),
        ("document.txt", format!("Le document envoyé par {}, et l'empreinte de son PDF", par(&lues.document.par)), t.document.into()),
        ("signature.txt", format!("{qui} signe cette empreinte, avec son nom, l'heure et sa trace"), t.signature.into()),
    ];
    if let (Some(recu), Some(texte)) = (&lues.recu, t.recu) {
        pieces.push(("recu.txt", format!("L'appareil de {} a reçu cette signature", par(&recu.par)), texte.into()));
    }
    if let (Some(contreseing), Some(texte)) = (&lues.contreseing, t.contreseing) {
        pieces.push(("contreseing.txt", format!("{} signe à son tour", nom_de(contreseing)), texte.into()));
    }
    let liste: String = pieces.iter().map(|(nom, dit, _)| format!("- {nom} : {dit}.\n")).collect();
    let notice = format!(
        "Comment vérifier ce document signé

Ce PDF commence par le document du centre, sans aucun changement : ses
{taille} premiers octets. Opn-Link a écrit la suite : la page de signature,
les textes joints et le sceau.

Les textes joints

{liste}
Comment ils sont signés

La dernière ligne de chaque texte est sa signature : ECDSA P-256 avec
SHA-256, r puis s, 64 octets écrits en base64url. Ce qui est signé est tout ce
qui la précède, sans le dernier saut de ligne. Une clé publique est un point de
65 octets, une empreinte est un SHA-256, tous deux écrits en base64url. Les
heures sont des millisecondes depuis le 1er janvier 1970, en temps universel.

Pour tout vérifier, enregistrez ce PDF et ses pièces jointes dans un même
dossier, puis le programme ci-dessous sous le nom verifier.py. Il demande
Python 3 et sa bibliothèque « cryptography ». Lancez :

    python verifier.py document-signe.pdf

Le programme

{VERIFIER}"
    );
    pieces.push(("verifier.txt", "Comment vérifier ce document signé".into(), notice));
    pieces
}

/// Joint des textes au PDF, à la suite de ceux qu'il porte déjà.
fn joindre(e: &mut Ecriture, original: &Original, catalogue: &mut Dictionnaire, pieces: &[(&'static str, String, String)]) {
    let mut noms = catalogue.valeur("Names").and_then(|n| original.dictionnaire_ici(n)).unwrap_or_default();
    let mut joints =
        noms.valeur("EmbeddedFiles").and_then(|f| original.dictionnaire_ici(f)).map(|f| deja_joints(original, &f)).unwrap_or_default();
    let mut lies = catalogue.valeur("AF").and_then(|a| original.tableau(a)).unwrap_or_default();
    let seuls = joints.is_empty();
    let mut ranges: Vec<_> = pieces.iter().collect();
    ranges.sort_by_key(|(nom, ..)| *nom);
    for (nom, dit, texte) in ranges {
        let contenu =
            e.ajouter_un_flux(&format!("/Type /EmbeddedFile /Subtype /text#2Fplain /Params << /Size {} >>", texte.len()), texte.as_bytes());
        let fiche = e.ajouter(format!(
            "<< /Type /Filespec /F ({nom}) /UF ({nom}) /Desc {} /AFRelationship /Supplement /EF << /F {contenu} /UF {contenu} >> >>",
            chaine(dit)
        ));
        // Les noms se rangent par ordre d'octets, et chacun ne sert qu'une fois. Quand le PDF en a déjà,
        // les nôtres commencent par deux octets qui passent après tous les autres, puis par leur numéro.
        let cle = if seuls { format!("({nom})") } else { format!("(\\377\\377{:010} {nom})", fiche.numero) };
        joints.extend([cle.into_bytes(), fiche.to_string().into()]);
        lies.push(fiche.to_string().into());
    }
    noms.mettre("EmbeddedFiles", [b"<< /Names ".as_slice(), &ecrire_le_tableau(&joints), b" >>"].concat());
    let noms = e.ajouter(noms.octets());
    catalogue.mettre("Names", noms.to_string());
    catalogue.mettre("AF", ecrire_le_tableau(&lies));
}

/// Les fichiers que le PDF portait déjà : leurs noms et leurs fiches, dans l'ordre.
fn deja_joints(original: &Original, arbre: &Dictionnaire) -> Vec<Vec<u8>> {
    let mut trouves = Vec::new();
    let mut a_voir = vec![arbre.clone()];
    // Un arbre qui se mord la queue s'arrête là.
    for _ in 0..1_000 {
        let Some(branche) = a_voir.pop() else { break };
        trouves.extend(branche.valeur("Names").and_then(|n| original.tableau(n)).unwrap_or_default());
        let enfants = branche.valeur("Kids").and_then(|k| original.tableau(k)).unwrap_or_default();
        a_voir.extend(enfants.iter().rev().filter_map(|k| original.dictionnaire_ici(k)));
    }
    trouves
}

fn page_de_signature(t: &mut Toile<'_>, lues: &Lues<'_>, pdf: &[u8], heure: &dyn Fn(u64) -> String) {
    use Graisse::{Forte, Normale};
    const GRIS: f32 = 0.35;
    let largeur = LARGEUR - 2.0 * MARGE;
    let mut y = HAUTEUR - MARGE;

    t.gris(0.0);
    y = t.paragraphe(MARGE, y, largeur, 20.0, Forte, "Page de signature") - 4.0;
    y = t.paragraphe(MARGE, y, largeur, 13.0, Forte, &lues.document.titre);
    t.gris(GRIS);
    y = t.paragraphe(MARGE, y, largeur, 10.0, Normale, &format!("{}, {}", lues.porte.nom, lues.porte.centre)) - 12.0;

    y = bloc(
        t,
        y,
        "Signé par",
        &lues.signature,
        heure,
        lues.recu.as_ref().map(|r| format!("Reçu par {} le {}.", lues.responsable(&r.par), heure(r.quand))),
    );
    if let Some(contreseing) = &lues.contreseing {
        y = bloc(t, y, "Contresigné par", contreseing, heure, None);
    }

    let qui = nom_de(&lues.signature);
    let empreinte: String = Sha256::digest(pdf).iter().map(|o| format!("{o:02x}")).collect();
    t.gris(0.7);
    t.filet(MARGE, y, largeur);
    t.gris(0.0);
    y = t.paragraphe(MARGE, y - 14.0, largeur, 10.0, Forte, "Comment vérifier") - 2.0;
    for texte in [
        format!(
            "Les {} premiers octets de ce fichier sont le document du centre, inchangé. Leur empreinte SHA-256\u{a0}:",
            milliers(pdf.len())
        ),
        empreinte,
        format!(
            "{qui} a signé cette empreinte avec la clé de son appareil. {} a accepté cet appareil dans la classe le {}.",
            lues.responsable(&lues.acceptation.par),
            heure(lues.acceptation.quand)
        ),
        "Les textes signés sont joints à ce PDF. La pièce jointe «\u{a0}verifier.txt\u{a0}» explique comment les vérifier sans Opn-Link."
            .into(),
    ] {
        y = t.paragraphe(MARGE, y, largeur, 9.0, Normale, &texte) - 3.0;
    }
}

/// Qui signe, quand, et sa trace à droite. Rend le bas du bloc.
fn bloc(
    t: &mut Toile<'_>,
    haut: f32,
    titre: &str,
    signature: &SignatureDeDocument,
    heure: &dyn Fn(u64) -> String,
    suite: Option<String>,
) -> f32 {
    use Graisse::{Forte, Normale};
    const TRACE: [f32; 2] = [200.0, 100.0];
    let largeur = LARGEUR - 2.0 * MARGE;
    let texte = largeur - TRACE[0] - 20.0;
    t.gris(0.7);
    t.filet(MARGE, haut, largeur);
    let cadre = [MARGE + largeur - TRACE[0], haut - 14.0 - TRACE[1], TRACE[0], TRACE[1]];
    t.cadre(cadre);
    t.trace(&signature.trace, cadre);
    t.gris(0.35);
    let mut y = t.paragraphe(MARGE, haut - 14.0, texte, 10.0, Normale, titre);
    t.gris(0.0);
    y = t.paragraphe(MARGE, y, texte, 14.0, Forte, &nom_de(signature)) - 2.0;
    y = t.paragraphe(MARGE, y, texte, 10.0, Normale, &heure(signature.quand)) - 4.0;
    t.gris(0.35);
    if matches!(signature.trace, Trace::NomTape(_)) {
        y = t.paragraphe(MARGE, y, texte, 9.0, Normale, "Nom tapé à la place d'un dessin.") - 2.0;
    }
    if let Some(suite) = suite {
        y = t.paragraphe(MARGE, y, texte, 9.0, Normale, &suite);
    }
    y.min(cadre[1]) - 14.0
}

fn milliers(n: usize) -> String {
    let chiffres = n.to_string();
    let premier = chiffres.len() % 3;
    let mut t = chiffres[..premier].to_string();
    for (rang, groupe) in chiffres.as_bytes()[premier..].chunks(3).enumerate() {
        if rang > 0 || premier > 0 {
            t.push('\u{a0}');
        }
        t += std::str::from_utf8(groupe).unwrap_or_default();
    }
    t
}
