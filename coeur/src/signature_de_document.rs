//! La signature d'un document. L'appareil de l'apprenant signe l'empreinte du PDF qu'il a lu, avec
//! son nom, l'heure, et son dessin ou son nom tapé. Un responsable contresigne de la même façon, par
//! dessus cette signature. Elle ne part qu'aux responsables, et le premier appareil qui la reçoit en
//! rend un reçu signé : l'apprenant garde la preuve qu'il a rendu son document.

use crate::classe::SecretsDeClasse;
use crate::cles::{CleAppareil, ClePublique};
use crate::document::Document;
use crate::encodage::{b64, champ, identifiant, lire_signe, sha256, texte_signe};
use crate::erreur::Erreur;

const FORMAT: &str = "opn-link·signature·v1";
const RECU: &str = "opn-link·recu·v1";
const PAS_UN_CONTRESEING: &str = "-";

/// Le cadre d'un dessin : x de 0 à 1000 vers la droite, y de 0 à 500 vers le bas.
pub const CADRE_DU_DESSIN: (u16, u16) = (1000, 500);
/// Le texte d'un dessin, en octets. Une signature d'une dizaine de traits en fait 2 000.
pub const DESSIN_AU_PLUS: usize = 6_000;
const NOM_TAPE_AU_PLUS: usize = 200;

/// Ce que la personne a fait pour signer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Trace {
    /// Des traits au doigt : chacun est une suite de points. Un point seul est un trait aussi.
    Dessin(Vec<Vec<(u16, u16)>>),
    /// Son nom, pour qui ne peut pas dessiner.
    NomTape(String),
}

impl Trace {
    /// `dessin` ou `nom`.
    pub fn maniere(&self) -> &'static str {
        match self {
            Trace::Dessin(_) => "dessin",
            Trace::NomTape(_) => "nom",
        }
    }

    /// Un dessin s'écrit `480,104;490,70 920,124` : un espace entre deux traits, un point-virgule
    /// entre deux points. Un nom tapé s'écrit tel quel.
    pub fn texte(&self) -> String {
        match self {
            Trace::Dessin(traits) => {
                traits.iter().map(|t| t.iter().map(|(x, y)| format!("{x},{y}")).collect::<Vec<_>>().join(";")).collect::<Vec<_>>().join(" ")
            }
            Trace::NomTape(nom) => nom.clone(),
        }
    }

    pub fn lire(maniere: &str, texte: &str) -> Result<Self, Erreur> {
        let trace = match maniere {
            "dessin" if texte.len() <= DESSIN_AU_PLUS => Trace::Dessin(
                texte.split(' ').map(|t| t.split(';').map(lire_point).collect::<Result<_, Erreur>>()).collect::<Result<_, Erreur>>()?,
            ),
            "nom" if champ(texte)?.len() <= NOM_TAPE_AU_PLUS && !texte.trim().is_empty() => Trace::NomTape(texte.into()),
            _ => return Err(Erreur::ChampInvalide),
        };
        // Une seule écriture par dessin : `007,5` se lirait comme `7,5`.
        if trace.texte() == texte { Ok(trace) } else { Err(Erreur::ChampInvalide) }
    }
}

fn lire_point(texte: &str) -> Result<(u16, u16), Erreur> {
    let (x, y) = texte.split_once(',').ok_or(Erreur::ChampInvalide)?;
    let nombre = |t: &str| t.parse::<u16>().map_err(|_| Erreur::ChampInvalide);
    let (x, y) = (nombre(x)?, nombre(y)?);
    if x <= CADRE_DU_DESSIN.0 && y <= CADRE_DU_DESSIN.1 { Ok((x, y)) } else { Err(Erreur::ChampInvalide) }
}

/// L'empreinte d'une signature : SHA-256 de son texte, en base64url. Le contreseing et le reçu la
/// portent, et ne valent que pour elle.
fn empreinte(signature: &str) -> String {
    b64(&sha256(&[signature.trim_end_matches('\n').as_bytes()]))
}

/// Un document signé, par un apprenant ou, par dessus sa signature, par un responsable.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SignatureDeDocument {
    /// L'identifiant du document.
    pub document: String,
    /// L'empreinte de son fichier : SHA-256, en base64url.
    pub empreinte: String,
    pub cle: ClePublique,
    pub prenom: String,
    pub nom: String,
    /// L'heure de l'appareil qui signe.
    pub quand: u64,
    pub trace: Trace,
}

impl SignatureDeDocument {
    fn signer_sur(&self, classe: &SecretsDeClasse, signataire: &CleAppareil, contresignee: &str) -> Result<String, Erreur> {
        texte_signe(
            FORMAT,
            &[
                classe.etiquette(),
                &self.document,
                &self.empreinte,
                &self.cle.texte(),
                &self.prenom,
                &self.nom,
                &self.quand.to_string(),
                contresignee,
                self.trace.maniere(),
                &self.trace.texte(),
            ],
            signataire,
        )
    }

    /// L'apprenant signe un document à signer, avec son nom et sa trace.
    pub fn signer(
        classe: &SecretsDeClasse,
        document: &Document,
        apprenant: &CleAppareil,
        prenom: &str,
        nom: &str,
        trace: Trace,
        quand: u64,
    ) -> Result<String, Erreur> {
        if !document.usage.a_signer() {
            return Err(Erreur::ChampInvalide);
        }
        SignatureDeDocument {
            document: document.id.clone(),
            empreinte: document.fichier.empreinte(),
            cle: apprenant.publique(),
            prenom: prenom.into(),
            nom: nom.into(),
            quand,
            trace,
        }
        .signer_sur(classe, apprenant, PAS_UN_CONTRESEING)
    }

    /// Un responsable contresigne le document que porte cette signature d'un apprenant.
    pub fn contresigner(
        classe: &SecretsDeClasse,
        signature: &str,
        responsable: &CleAppareil,
        prenom: &str,
        nom: &str,
        trace: Trace,
        quand: u64,
    ) -> Result<String, Erreur> {
        let signee = Self::d_un_apprenant(classe, signature)?;
        SignatureDeDocument { cle: responsable.publique(), prenom: prenom.into(), nom: nom.into(), quand, trace, ..signee }.signer_sur(
            classe,
            responsable,
            &empreinte(signature),
        )
    }

    /// Relit la signature d'un apprenant. Elle ne compte que pour le document donné : son
    /// identifiant, et l'empreinte de son fichier.
    pub fn lire(classe: &SecretsDeClasse, texte: &str, document: &str, fichier: &str) -> Result<Self, Erreur> {
        let signature = Self::d_un_apprenant(classe, texte)?;
        if signature.document != document || signature.empreinte != fichier { Err(Erreur::AutreSeance) } else { Ok(signature) }
    }

    /// Relit un contreseing. Il ne compte que pour cette signature d'un apprenant, et signé par l'un
    /// des responsables donnés.
    pub fn lire_contreseing(classe: &SecretsDeClasse, texte: &str, signature: &str, responsables: &[ClePublique]) -> Result<Self, Erreur> {
        let signee = Self::d_un_apprenant(classe, signature)?;
        let (contreseing, contresignee) = Self::relire(classe, texte)?;
        if contresignee != empreinte(signature) || (&contreseing.document, &contreseing.empreinte) != (&signee.document, &signee.empreinte)
        {
            return Err(Erreur::AutreSeance);
        }
        if responsables.contains(&contreseing.cle) { Ok(contreseing) } else { Err(Erreur::PasLeFormateur) }
    }

    fn d_un_apprenant(classe: &SecretsDeClasse, texte: &str) -> Result<Self, Erreur> {
        match Self::relire(classe, texte)? {
            (signature, PAS_UN_CONTRESEING) => Ok(signature),
            _ => Err(Erreur::AutreSeance),
        }
    }

    /// Vérifie que la clé qu'elle porte l'a signée, pour cette classe. Rend aussi ce qu'elle contresigne.
    fn relire<'a>(classe: &SecretsDeClasse, texte: &'a str) -> Result<(Self, &'a str), Erreur> {
        let (champs, signature, signe) = lire_signe(texte, FORMAT)?;
        let [etiquette, document, fichier, cle, prenom, nom, quand, contresignee, maniere, trace] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        if etiquette != classe.etiquette() {
            return Err(Erreur::AutreSeance);
        }
        let cle = ClePublique::lire(cle)?;
        cle.verifier(signe.as_bytes(), &signature)?;
        let lue = SignatureDeDocument {
            document: identifiant(document)?.into(),
            empreinte: fichier.into(),
            cle,
            prenom: prenom.into(),
            nom: nom.into(),
            quand: quand.parse().map_err(|_| Erreur::Encodage)?,
            trace: Trace::lire(maniere, trace)?,
        };
        Ok((lue, contresignee))
    }
}

/// Le reçu d'une signature : l'appareil d'un responsable dit quand il l'a reçue. Il ne dit pas si
/// quelqu'un l'a ouverte.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RecuDeSignature {
    pub par: ClePublique,
    pub quand: u64,
}

impl RecuDeSignature {
    pub fn signer(classe: &SecretsDeClasse, signature: &str, responsable: &CleAppareil, quand: u64) -> Result<String, Erreur> {
        let signee = SignatureDeDocument::d_un_apprenant(classe, signature)?;
        let champs = [classe.etiquette(), &signee.document, &empreinte(signature), &responsable.publique().texte(), &quand.to_string()];
        texte_signe(RECU, &champs, responsable)
    }

    /// Relit un reçu. Il ne compte que pour cette signature, et signé par l'un des responsables donnés.
    pub fn lire(classe: &SecretsDeClasse, texte: &str, signature: &str, responsables: &[ClePublique]) -> Result<Self, Erreur> {
        let signee = SignatureDeDocument::d_un_apprenant(classe, signature)?;
        let (champs, sceau, signe) = lire_signe(texte, RECU)?;
        let [etiquette, document, recue, par, quand] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        if etiquette != classe.etiquette() || document != signee.document || recue != empreinte(signature) {
            return Err(Erreur::AutreSeance);
        }
        let par = ClePublique::lire(par)?;
        if !responsables.contains(&par) {
            return Err(Erreur::PasLeFormateur);
        }
        par.verifier(signe.as_bytes(), &sceau)?;
        Ok(RecuDeSignature { par, quand: quand.parse().map_err(|_| Erreur::Encodage)? })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classe::CodeDeClasse;
    use crate::document::{Destinataires, Usage};
    use crate::encodage::nouvel_identifiant;
    use crate::fichier::Fichier;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    const DESSIN: &str = "120,300;180,90;240,310 700,250";

    fn dessin() -> Trace {
        Trace::lire("dessin", DESSIN).unwrap()
    }

    struct Scene {
        classe: SecretsDeClasse,
        awa: CleAppareil,
        lea: CleAppareil,
        yanis: CleAppareil,
        reglement: Document,
    }

    impl Scene {
        fn nouvelle() -> Self {
            let awa = CleAppareil::nouvelle().unwrap();
            Scene {
                classe: CodeDeClasse::nouveau().unwrap().secrets(),
                lea: CleAppareil::nouvelle().unwrap(),
                yanis: CleAppareil::nouvelle().unwrap(),
                reglement: Document {
                    id: nouvel_identifiant().unwrap(),
                    envoi: nouvel_identifiant().unwrap(),
                    par: awa.publique(),
                    quand: 5,
                    arrivee: 5,
                    pour: Destinataires::Classe,
                    usage: Usage::ASigner,
                    avant: None,
                    titre: "Règlement intérieur".into(),
                    fichier: Fichier::nouveau("reglement.pdf", "application/pdf", b"%PDF-1.7").unwrap(),
                },
                awa,
            }
        }

        fn signee_par_lea(&self) -> String {
            SignatureDeDocument::signer(&self.classe, &self.reglement, &self.lea, "Léa", "Martin", dessin(), 8).unwrap()
        }

        fn lire(&self, texte: &str) -> Result<SignatureDeDocument, Erreur> {
            SignatureDeDocument::lire(&self.classe, texte, &self.reglement.id, &self.reglement.fichier.empreinte())
        }
    }

    #[test]
    fn un_dessin_et_un_nom_tape_se_relisent() {
        assert_eq!(dessin(), Trace::Dessin(vec![vec![(120, 300), (180, 90), (240, 310)], vec![(700, 250)]]));
        assert_eq!((dessin().maniere(), dessin().texte().as_str()), ("dessin", DESSIN));
        let bords = Trace::lire("dessin", "0,0;1000,500").unwrap();
        assert_eq!(bords, Trace::Dessin(vec![vec![(0, 0), CADRE_DU_DESSIN]]));
        let tape = Trace::lire("nom", "Léa Martin").unwrap();
        assert_eq!((tape.maniere(), tape.texte().as_str(), &tape), ("nom", "Léa Martin", &Trace::NomTape("Léa Martin".into())));
    }

    #[test]
    fn un_dessin_mal_ecrit_hors_du_cadre_ou_vide_se_refuse() {
        let points = |combien: usize| vec!["1000,500"; combien].join(";");
        assert!(Trace::lire("dessin", &points(666)).is_ok());
        for (maniere, faux) in [
            ("dessin", ""),
            ("dessin", "120"),
            ("dessin", "120,"),
            ("dessin", "120,300;"),
            ("dessin", "120,300  180,90"),
            ("dessin", "1001,300"),
            ("dessin", "120,501"),
            ("dessin", "-1,300"),
            ("dessin", "+12,300"),
            ("dessin", "012,300"),
            ("dessin", "12.5,300"),
            ("dessin", &points(667)),
            ("nom", ""),
            ("nom", "   "),
            ("nom", "Léa\nMartin"),
            ("nom", &"é".repeat(101)),
            ("photo", "120,300"),
        ] {
            assert_eq!(Trace::lire(maniere, faux), Err(Erreur::ChampInvalide), "{maniere} {faux}");
        }
    }

    #[test]
    fn une_signature_se_relit_avec_son_document() {
        let s = Scene::nouvelle();
        let lue = s.lire(&s.signee_par_lea()).unwrap();
        assert_eq!((lue.document.as_str(), lue.empreinte), (s.reglement.id.as_str(), s.reglement.fichier.empreinte()));
        assert_eq!((lue.cle, lue.prenom.as_str(), lue.nom.as_str(), lue.quand), (s.lea.publique(), "Léa", "Martin", 8));
        assert_eq!(lue.trace, dessin());
    }

    #[test]
    fn une_signature_changee_ne_compte_pas() {
        let s = Scene::nouvelle();
        let texte = s.signee_par_lea();
        for change in [
            texte.replace("\nMartin\n", "\nMarchand\n"),
            texte.replace("\n8\n", "\n9\n"),
            texte.replace(DESSIN, "120,300;180,90"),
            texte.replace(&s.lea.publique().texte(), &s.yanis.publique().texte()),
        ] {
            assert_ne!(change, texte);
            assert_eq!(s.lire(&change), Err(Erreur::SignatureInvalide));
        }
    }

    #[test]
    fn une_signature_ne_vaut_que_pour_son_document() {
        let s = Scene::nouvelle();
        let texte = s.signee_par_lea();
        let (id, fichier) = (&s.reglement.id, s.reglement.fichier.empreinte());
        let autre_pdf = Fichier::nouveau("reglement.pdf", "application/pdf", b"%PDF-1.4").unwrap();
        assert_eq!(SignatureDeDocument::lire(&s.classe, &texte, id, &autre_pdf.empreinte()), Err(Erreur::AutreSeance));
        assert_eq!(SignatureDeDocument::lire(&s.classe, &texte, &nouvel_identifiant().unwrap(), &fichier), Err(Erreur::AutreSeance));
        let autre_classe = CodeDeClasse::nouveau().unwrap().secrets();
        assert_eq!(SignatureDeDocument::lire(&autre_classe, &texte, id, &fichier), Err(Erreur::AutreSeance));
    }

    #[test]
    fn un_document_a_garder_ne_se_signe_pas() {
        let s = Scene::nouvelle();
        let signer = |usage| {
            let document = Document { usage, ..s.reglement.clone() };
            SignatureDeDocument::signer(&s.classe, &document, &s.lea, "Léa", "Martin", dessin(), 8)
        };
        assert!(signer(Usage::ASigner).is_ok() && signer(Usage::ASignerPourLeCentre).is_ok());
        assert_eq!(signer(Usage::AGarder), Err(Erreur::ChampInvalide));
    }

    #[test]
    fn un_responsable_contresigne_une_seule_signature() {
        let s = Scene::nouvelle();
        let responsables = [s.awa.publique()];
        let de_lea = s.signee_par_lea();
        let trace = Trace::NomTape("Awa Diallo".into());
        let contreseing = SignatureDeDocument::contresigner(&s.classe, &de_lea, &s.awa, "Awa", "Diallo", trace.clone(), 12).unwrap();
        let lu = SignatureDeDocument::lire_contreseing(&s.classe, &contreseing, &de_lea, &responsables).unwrap();
        assert_eq!((lu.cle, lu.prenom.as_str(), lu.quand, lu.trace), (s.awa.publique(), "Awa", 12, trace.clone()));
        assert_eq!((&lu.document, lu.empreinte), (&s.reglement.id, s.reglement.fichier.empreinte()));

        // Il ne passe ni pour une signature d'apprenant, ni pour le contreseing d'une autre.
        assert_eq!(s.lire(&contreseing), Err(Erreur::AutreSeance));
        assert_eq!(SignatureDeDocument::lire_contreseing(&s.classe, &de_lea, &de_lea, &responsables), Err(Erreur::AutreSeance));
        let de_yanis = SignatureDeDocument::signer(&s.classe, &s.reglement, &s.yanis, "Yanis", "Haddad", dessin(), 8).unwrap();
        assert_eq!(SignatureDeDocument::lire_contreseing(&s.classe, &contreseing, &de_yanis, &responsables), Err(Erreur::AutreSeance));
        let par_yanis = SignatureDeDocument::contresigner(&s.classe, &de_lea, &s.yanis, "Awa", "Diallo", trace, 12).unwrap();
        assert_eq!(SignatureDeDocument::lire_contreseing(&s.classe, &par_yanis, &de_lea, &responsables), Err(Erreur::PasLeFormateur));
        assert_eq!(
            SignatureDeDocument::contresigner(&s.classe, &contreseing, &s.awa, "Awa", "Diallo", dessin(), 13),
            Err(Erreur::AutreSeance)
        );
    }

    #[test]
    fn un_contreseing_forge_sur_un_autre_document_ne_compte_pas() {
        let s = Scene::nouvelle();
        let de_lea = s.signee_par_lea();
        let ailleurs = SignatureDeDocument { document: nouvel_identifiant().unwrap(), cle: s.awa.publique(), ..s.lire(&de_lea).unwrap() }
            .signer_sur(&s.classe, &s.awa, &empreinte(&de_lea))
            .unwrap();
        assert_eq!(SignatureDeDocument::lire_contreseing(&s.classe, &ailleurs, &de_lea, &[s.awa.publique()]), Err(Erreur::AutreSeance));
    }

    #[test]
    fn le_recu_d_un_responsable_ne_vaut_que_pour_cette_signature() {
        let s = Scene::nouvelle();
        let responsables = [s.awa.publique()];
        let de_lea = s.signee_par_lea();
        let recu = RecuDeSignature::signer(&s.classe, &de_lea, &s.awa, 9).unwrap();
        assert_eq!(
            RecuDeSignature::lire(&s.classe, &recu, &de_lea, &responsables),
            Ok(RecuDeSignature { par: s.awa.publique(), quand: 9 })
        );
        let de_yanis = SignatureDeDocument::signer(&s.classe, &s.reglement, &s.yanis, "Yanis", "Haddad", dessin(), 8).unwrap();
        assert_eq!(RecuDeSignature::lire(&s.classe, &recu, &de_yanis, &responsables), Err(Erreur::AutreSeance));
        let par_yanis = RecuDeSignature::signer(&s.classe, &de_lea, &s.yanis, 9).unwrap();
        assert_eq!(RecuDeSignature::lire(&s.classe, &par_yanis, &de_lea, &responsables), Err(Erreur::PasLeFormateur));
        let plus_tot = recu.replace("\n9\n", "\n4\n");
        assert_eq!(RecuDeSignature::lire(&s.classe, &plus_tot, &de_lea, &responsables), Err(Erreur::SignatureInvalide));
    }

    #[test]
    fn un_recu_qui_se_contredit_ne_compte_pas() {
        let s = Scene::nouvelle();
        let de_lea = s.signee_par_lea();
        let (cle, recue, autre) = (s.awa.publique().texte(), empreinte(&de_lea), nouvel_identifiant().unwrap());
        let lire = |etiquette: &str, document: &str| {
            let texte = texte_signe(RECU, &[etiquette, document, &recue, &cle, "9"], &s.awa).unwrap();
            RecuDeSignature::lire(&s.classe, &texte, &de_lea, &[s.awa.publique()])
        };
        assert!(lire(s.classe.etiquette(), &s.reglement.id).is_ok());
        assert_eq!(lire(s.classe.etiquette(), &autre), Err(Erreur::AutreSeance));
        assert_eq!(lire(CodeDeClasse::nouveau().unwrap().secrets().etiquette(), &s.reglement.id), Err(Erreur::AutreSeance));
    }
}
