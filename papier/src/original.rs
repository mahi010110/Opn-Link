//! Le PDF du centre, tel qu'il l'a choisi. On n'y change rien : on lit ce qu'il faut pour écrire à la
//! suite, et on dit d'avance ce qui empêcherait de le faire.

use hayro_syntax::object::{Array, Dict, Object, ObjectIdentifier, Rect, String as Chaine};
use hayro_syntax::{LoadPdfError, Pdf};

use crate::brut::{Dictionnaire, Reference, ecrire_le_tableau, elements, entier, passer_les_blancs, plus_haut_cite};
use crate::ecriture::{Ecriture, Suite};

/// Ce qui empêche de signer un PDF. L'écran le dit à celui qui l'envoie, avant l'envoi.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refus {
    PasUnPdf,
    /// Un mot de passe l'ouvre, ou limite ce qu'on peut en faire.
    Protege,
    /// Il est certifié : lui ajouter une page casserait la signature qu'il porte.
    Verrouille,
    /// Il s'ouvre peut-être, mais sa structure est fausse : on ne peut pas écrire à la suite.
    Abime,
}

impl Refus {
    pub fn code(self) -> &'static str {
        match self {
            Refus::PasUnPdf => "pas-un-pdf",
            Refus::Protege => "pdf-protege",
            Refus::Verrouille => "pdf-verrouille",
            Refus::Abime => "pdf-abime",
        }
    }
}

/// Qui signe dans une case du PDF.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Signataire {
    Apprenant,
    Centre,
    /// Quelqu'un qui signe hors d'Opn-Link : l'entreprise, un parent. Sa case reste vide.
    Autre,
}

/// Une case de signature du PDF, que personne n'a encore signée.
#[derive(Clone, Debug)]
pub struct Case {
    pub nom: String,
    /// Le rang de sa page, à partir de 0.
    pub page: usize,
    pub pour: Option<Signataire>,
    pub(crate) champ: Reference,
    /// Le dictionnaire qui cite ce champ : le formulaire, ou un champ qui en contient d'autres.
    pub(crate) parent: Option<Reference>,
    pub(crate) dessin: Reference,
    /// x, y, x, y en points, comme le PDF les donne.
    pub(crate) cadre: [f32; 4],
    /// De combien de quarts de tour la page se montre tournée.
    pub(crate) quarts: u8,
}

pub struct Original {
    octets: Vec<u8>,
    pdf: Pdf,
    table: usize,
    en_flux: bool,
    fin: Dictionnaire,
    pub(crate) racine: Reference,
    pub(crate) pages: Reference,
}

/// La fin du fichier donne la place de la dernière table des objets.
fn derniere_table(t: &[u8]) -> Option<(usize, bool, Dictionnaire)> {
    const MOT: &[u8] = b"startxref";
    let dernier = t.windows(MOT.len()).rposition(|m| m == MOT)?;
    let table = usize::try_from(entier(t, passer_les_blancs(t, dernier + MOT.len()))?.0).ok()?;
    if t.get(table..)?.starts_with(b"xref") {
        let mut i = passer_les_blancs(t, table + 4);
        while !t[i..].starts_with(b"trailer") {
            // Une suite d'objets : son premier numéro, son nombre, puis vingt octets par objet.
            let (_, j) = entier(t, i)?;
            let (nombre, j) = entier(t, passer_les_blancs(t, j))?;
            i = passer_les_blancs(t, j.checked_add(usize::try_from(nombre).ok()?.checked_mul(20)?).filter(|i| *i < t.len())?);
        }
        return Some((table, false, Dictionnaire::lire_a(t, i + 7)?.0));
    }
    let (_, i) = entier(t, table)?;
    let (_, i) = entier(t, passer_les_blancs(t, i))?;
    let i = passer_les_blancs(t, i);
    let (fin, _) = t[i..].starts_with(b"obj").then(|| Dictionnaire::lire_a(t, i + 3))??;
    (fin.valeur("Type") == Some(b"/XRef")).then_some((table, true, fin))
}

impl Original {
    pub fn lire(octets: &[u8]) -> Result<Self, Refus> {
        if !octets.starts_with(b"%PDF-") {
            return Err(Refus::PasUnPdf);
        }
        let pdf = Pdf::new(octets.to_vec()).map_err(|e| match e {
            LoadPdfError::Decryption(_) => Refus::Protege,
            LoadPdfError::Invalid => Refus::Abime,
        })?;
        let (table, en_flux, fin) = derniere_table(octets).ok_or(Refus::Abime)?;
        if fin.valeur("Encrypt").is_some() {
            return Err(Refus::Protege);
        }
        let racine = fin.reference("Root").ok_or(Refus::Abime)?;
        let vide = Reference { numero: 0, generation: 0 };
        let mut original = Original { octets: octets.to_vec(), pdf, table, en_flux, fin, racine, pages: vide };
        let catalogue = original.dictionnaire(racine).ok_or(Refus::Abime)?;
        original.pages = catalogue.reference("Pages").ok_or(Refus::Abime)?;
        if original.nombre_de_pages() == 0 {
            return Err(Refus::Abime);
        }
        let permis = catalogue.valeur("Perms").and_then(|p| original.dictionnaire_ici(p));
        if permis.is_some_and(|p| p.valeur("DocMDP").is_some()) {
            return Err(Refus::Verrouille);
        }
        original.essayer()?;
        Ok(original)
    }

    /// Ajoute une page vide, et regarde si elle se retrouve. Un lecteur répare un fichier abîmé à sa
    /// façon, et peut ne plus y arriver une fois qu'on a écrit à la suite : mieux vaut le savoir avant
    /// d'envoyer le document.
    fn essayer(&self) -> Result<(), Refus> {
        let mut e = self.ecrire_a_la_suite();
        let page = e.ajouter(format!("<< /Type /Page /Parent {} /MediaBox [0 0 1 1] >>", self.pages));
        self.ajouter_une_page(&mut e, page)?;
        e.poser(self.racine, self.dictionnaire(self.racine).ok_or(Refus::Abime)?.octets());
        self.relire(e.finir()).map(|_| ())
    }

    /// Rend un fichier écrit à la suite de celui-ci, si on y retrouve une page de plus.
    pub(crate) fn relire(&self, ecrit: Vec<u8>) -> Result<Vec<u8>, Refus> {
        let relu = Pdf::new(ecrit.clone()).map_err(|_| Refus::Abime)?;
        if relu.pages().len() == self.nombre_de_pages() + 1 { Ok(ecrit) } else { Err(Refus::Abime) }
    }

    pub(crate) fn ecrire_a_la_suite(&self) -> Ecriture {
        let suite = Suite { table: Some(self.table), en_flux: self.en_flux, fin: self.fin.clone() };
        Ecriture::a_la_suite(&self.octets, suite, self.premier_numero_libre())
    }

    /// Met une page au bout du document.
    pub(crate) fn ajouter_une_page(&self, e: &mut Ecriture, page: Reference) -> Result<(), Refus> {
        let mut pages = self.dictionnaire(self.pages).ok_or(Refus::Abime)?;
        let mut enfants = pages.valeur("Kids").and_then(|k| self.tableau(k)).ok_or(Refus::Abime)?;
        enfants.push(page.to_string().into());
        pages.mettre("Kids", ecrire_le_tableau(&enfants));
        pages.mettre("Count", (self.nombre_de_pages() + 1).to_string());
        e.poser(self.pages, pages.octets());
        Ok(())
    }

    pub fn nombre_de_pages(&self) -> usize {
        self.pdf.pages().len()
    }

    /// Le premier numéro que le fichier n'emploie pas. Certains fichiers annoncent moins d'objets
    /// qu'ils n'en ont, ou en citent qui n'existent pas : nos objets ne doivent pas prendre leur place.
    fn premier_numero_libre(&self) -> u32 {
        const RESERVE: u32 = 64;
        let annonce = self.fin.entier("Size").and_then(|n| u32::try_from(n).ok()).unwrap_or(1);
        let cites = self.pdf.objects().into_iter().map(|o| match &o {
            Object::Dict(d) => plus_haut_cite(d.data()),
            Object::Array(a) => plus_haut_cite(a.data()),
            Object::Stream(s) => plus_haut_cite(s.dict().data()),
            _ => 0,
        });
        let mut premier = annonce.max(cites.max().unwrap_or(0) + 1);
        while (premier..premier + RESERVE).any(|n| self.pdf.xref().get::<Object<'_>>(ObjectIdentifier::new(n, 0)).is_some()) {
            premier += RESERVE;
        }
        premier
    }

    fn dict(&self, r: Reference) -> Option<Dict<'_>> {
        self.pdf.xref().get(ObjectIdentifier::new(r.numero, r.generation as i32))
    }

    pub(crate) fn dictionnaire(&self, r: Reference) -> Option<Dictionnaire> {
        self.dict(r).and_then(|d| Dictionnaire::lire(d.data()))
    }

    /// Un dictionnaire écrit là, ou ailleurs et cité là.
    pub(crate) fn dictionnaire_ici(&self, valeur: &[u8]) -> Option<Dictionnaire> {
        match Reference::lire(valeur) {
            Some(r) => self.dictionnaire(r),
            None => Dictionnaire::lire(valeur),
        }
    }

    /// Les éléments d'un tableau écrit là, ou ailleurs et cité là.
    pub(crate) fn tableau(&self, valeur: &[u8]) -> Option<Vec<Vec<u8>>> {
        let ailleurs = match Reference::lire(valeur) {
            Some(r) => {
                let tableau: Array<'_> = self.pdf.xref().get(ObjectIdentifier::new(r.numero, r.generation as i32))?;
                // La bibliothèque rend ce qu'il y a entre les crochets.
                Some([b"[", tableau.data(), b"]"].concat())
            }
            None => None,
        };
        Some(elements(ailleurs.as_deref().unwrap_or(valeur))?.into_iter().map(<[u8]>::to_vec).collect())
    }

    pub(crate) fn formulaire(&self) -> Option<Dictionnaire> {
        self.dictionnaire(self.racine).and_then(|c| self.dictionnaire_ici(c.valeur("AcroForm")?))
    }

    /// Les cases de signature libres, et à qui elles sont. Une seule case est à l'apprenant, sauf si
    /// son nom dit autre chose. Quand il y en a plusieurs, leur nom décide, et une case dont le nom ne
    /// dit rien reste vide.
    pub fn cases(&self) -> Vec<Case> {
        let champs = self.formulaire().and_then(|f| self.tableau(f.valeur("Fields")?)).unwrap_or_default();
        let mut cases = Vec::new();
        let mut a_voir: Vec<(Reference, Option<Reference>, bool, String)> =
            champs.iter().rev().filter_map(|c| Some((Reference::lire(c)?, None, false, String::new()))).collect();
        let mut vus = Vec::new();
        while let Some((r, parent, herite, prefixe)) = a_voir.pop() {
            let Some(d) = self.dict(r).filter(|_| !vus.contains(&r.numero)) else { continue };
            vus.push(r.numero);
            let brut = Dictionnaire::lire(d.data()).unwrap_or_default();
            let signature = brut.valeur("FT").map_or(herite, |t| t == b"/Sig");
            let nom = match d.get::<Chaine<'_>>("T") {
                Some(t) if prefixe.is_empty() => texte(t.as_bytes()),
                Some(t) => format!("{prefixe}.{}", texte(t.as_bytes())),
                None => prefixe,
            };
            if brut.valeur("V").is_some() {
                continue;
            }
            let enfants: Vec<Reference> =
                brut.valeur("Kids").and_then(|k| self.tableau(k)).unwrap_or_default().iter().filter_map(|e| Reference::lire(e)).collect();
            let est_un_dessin =
                |e: &Reference| self.dictionnaire(*e).is_some_and(|d| d.valeur("Subtype") == Some(b"/Widget") && d.valeur("T").is_none());
            let dessin = if enfants.is_empty() { Some(r) } else { enfants.iter().copied().find(est_un_dessin) };
            match dessin {
                Some(dessin) if signature => cases.extend(self.case(r, parent, dessin, nom)),
                Some(_) => {}
                None => a_voir.extend(enfants.into_iter().rev().map(|e| (e, Some(r), signature, nom.clone()))),
            }
        }
        if let [seule] = &mut cases[..] {
            seule.pour = seule.pour.or(Some(Signataire::Apprenant));
        }
        cases
    }

    fn case(&self, champ: Reference, parent: Option<Reference>, dessin: Reference, nom: String) -> Option<Case> {
        let d = self.dict(dessin)?;
        let cadre = d.get::<Rect>("Rect")?;
        let cite = |page: &hayro_syntax::page::Page<'_>| {
            let annotations = Dictionnaire::lire(page.raw().data()).and_then(|p| self.tableau(p.valeur("Annots")?));
            annotations.is_some_and(|a| a.iter().any(|e| Reference::lire(e) == Some(dessin)))
        };
        let page = self.pdf.pages().iter().position(cite)?;
        let quarts = self.pdf.pages()[page].rotation() as u8;
        let cadre = [cadre.x0, cadre.y0, cadre.x1, cadre.y1].map(|v| v as f32);
        let visible = cadre[2] - cadre[0] > 1.0 && cadre[3] - cadre[1] > 1.0;
        visible.then(|| Case { pour: a_qui(&nom), nom, page, champ, parent, dessin, cadre, quarts })
    }
}

/// Un texte du PDF : en UTF-16 s'il commence par FE FF, sinon proche du latin-1.
fn texte(octets: &[u8]) -> String {
    match octets.strip_prefix(b"\xfe\xff") {
        Some(suite) => String::from_utf16_lossy(&suite.chunks_exact(2).map(|p| u16::from_be_bytes([p[0], p[1]])).collect::<Vec<_>>()),
        None => octets.iter().map(|o| *o as char).collect(),
    }
}

fn a_qui(nom: &str) -> Option<Signataire> {
    const APPRENANT: [&str; 8] = ["apprenant", "stagiaire", "alternant", "apprenti", "etudiant", "élève", "eleve", "étudiant"];
    const CENTRE: [&str; 6] = ["centre", "organisme", "cfa", "formateur", "ecole", "école"];
    const AUTRE: [&str; 8] = ["entreprise", "employeur", "représentant", "representant", "parent", "tuteur", "maître", "maitre"];
    // « Contrat d'apprentissage » ne dit pas qui signe.
    let nom = nom.to_lowercase().replace("apprentissage", "");
    // Dans cet ordre : « Représentant du CFA » est le centre, « Représentant légal de l'apprenti » non.
    let ordre = [(&CENTRE[..], Signataire::Centre), (&AUTRE, Signataire::Autre), (&APPRENANT, Signataire::Apprenant)];
    ordre.into_iter().find(|(mots, _)| mots.iter().any(|m| nom.contains(m))).map(|(_, qui)| qui)
}
