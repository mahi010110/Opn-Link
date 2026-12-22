//! Un document qu'un responsable envoie à la classe, ou à quelques personnes : un PDF du centre à
//! signer, ou un fichier à garder. Une fois envoyé, il ne change plus : ce qu'un apprenant signe est
//! ce qu'il a lu. N'importe quel responsable peut le retirer. Ses octets voyagent à part, en
//! morceaux : le document porte le texte du fichier.

use crate::classe::SecretsDeClasse;
use crate::cles::{CleAppareil, ClePublique};
use crate::encodage::{champ, date, identifiant, lire_signe, texte_signe};
use crate::erreur::Erreur;
use crate::fichier::Fichier;

const FORMAT: &str = "opn-link·document·v1";
const RETRAIT: &str = "opn-link·retrait·v1";
const SANS_DATE: &str = "-";
const PDF: &str = "application/pdf";
const TITRE_AU_PLUS: usize = 200;

/// À qui le document est envoyé. Un document pour la classe voyage sur son fil, que tous lisent.
/// Celui de quelques personnes ne part que dans leurs boîtes : trouvé sur le fil, il ne compte pas.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Destinataires {
    Classe,
    Personnes,
}

impl Destinataires {
    pub fn texte(self) -> &'static str {
        match self {
            Destinataires::Classe => "classe",
            Destinataires::Personnes => "personnes",
        }
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        match texte {
            "classe" => Ok(Destinataires::Classe),
            "personnes" => Ok(Destinataires::Personnes),
            _ => Err(Erreur::ChampInvalide),
        }
    }
}

/// Ce que le document demande.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Usage {
    ASigner,
    /// Le chef a réservé au centre les documents à signer : la signature ne part qu'à lui.
    ASignerPourLeCentre,
    AGarder,
}

impl Usage {
    pub fn texte(self) -> &'static str {
        match self {
            Usage::ASigner => "a-signer",
            Usage::ASignerPourLeCentre => "a-signer-pour-le-centre",
            Usage::AGarder => "a-garder",
        }
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        match texte {
            "a-signer" => Ok(Usage::ASigner),
            "a-signer-pour-le-centre" => Ok(Usage::ASignerPourLeCentre),
            "a-garder" => Ok(Usage::AGarder),
            _ => Err(Erreur::ChampInvalide),
        }
    }

    pub fn a_signer(self) -> bool {
        self != Usage::AGarder
    }
}

/// Un document envoyé, signé par le responsable qui l'envoie.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Document {
    /// 16 octets tirés au hasard, en base64url.
    pub id: String,
    /// Un autre identifiant, le même pour les documents envoyés ensemble : un seul dessin les signe tous.
    pub envoi: String,
    pub par: ClePublique,
    pub quand: u64,
    /// L'heure à partir de laquelle le montrer.
    pub arrivee: u64,
    pub pour: Destinataires,
    pub usage: Usage,
    /// Le dernier jour pour le signer.
    pub avant: Option<String>,
    pub titre: String,
    pub fichier: Fichier,
}

impl Document {
    fn verifier(&self) -> Result<(), Erreur> {
        identifiant(&self.id)?;
        identifiant(&self.envoi)?;
        self.avant.as_deref().map(date).transpose()?;
        let tient = champ(&self.titre)?.len() <= TITRE_AU_PLUS && self.quand <= self.arrivee;
        let coherent = if self.usage.a_signer() { self.fichier.sorte == PDF } else { self.avant.is_none() };
        if tient && coherent { Ok(()) } else { Err(Erreur::ChampInvalide) }
    }

    /// Le responsable qui l'envoie le signe.
    pub fn signer(&self, classe: &SecretsDeClasse, responsable: &CleAppareil) -> Result<String, Erreur> {
        self.verifier()?;
        if self.par != responsable.publique() {
            return Err(Erreur::PasLeFormateur);
        }
        texte_signe(
            FORMAT,
            &[
                classe.etiquette(),
                &self.id,
                &self.envoi,
                &self.par.texte(),
                &self.quand.to_string(),
                &self.arrivee.to_string(),
                self.pour.texte(),
                self.usage.texte(),
                self.avant.as_deref().unwrap_or(SANS_DATE),
                &self.titre,
                &self.fichier.texte(),
            ],
            responsable,
        )
    }

    /// Relit un document de cette classe. Il ne compte que signé par l'un des responsables donnés.
    pub fn lire(classe: &SecretsDeClasse, texte: &str, responsables: &[ClePublique]) -> Result<Self, Erreur> {
        let (champs, signature, signe) = lire_signe(texte, FORMAT)?;
        let [etiquette, id, envoi, par, quand, arrivee, pour, usage, avant, titre, fichier] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        if etiquette != classe.etiquette() {
            return Err(Erreur::AutreSeance);
        }
        let nombre = |t: &str| t.parse::<u64>().map_err(|_| Erreur::Encodage);
        let document = Document {
            id: id.into(),
            envoi: envoi.into(),
            par: ClePublique::lire(par)?,
            quand: nombre(quand)?,
            arrivee: nombre(arrivee)?,
            pour: Destinataires::lire(pour)?,
            usage: Usage::lire(usage)?,
            avant: (avant != SANS_DATE).then(|| avant.into()),
            titre: titre.into(),
            fichier: Fichier::lire(fichier)?,
        };
        if !responsables.contains(&document.par) {
            return Err(Erreur::PasLeFormateur);
        }
        document.par.verifier(signe.as_bytes(), &signature)?;
        document.verifier()?;
        Ok(document)
    }
}

/// Un document retiré : il n'est plus à signer ni à garder. Celui qui l'avait déjà signé garde sa preuve.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Retrait {
    /// L'identifiant du document.
    pub document: String,
    pub par: ClePublique,
    pub quand: u64,
}

impl Retrait {
    pub fn signer(classe: &SecretsDeClasse, responsable: &CleAppareil, document: &str, quand: u64) -> Result<String, Erreur> {
        let champs = [classe.etiquette(), identifiant(document)?, &responsable.publique().texte(), &quand.to_string()];
        texte_signe(RETRAIT, &champs, responsable)
    }

    /// Relit un retrait. Il ne compte que signé par l'un des responsables donnés, l'auteur du
    /// document ou un autre.
    pub fn lire(classe: &SecretsDeClasse, texte: &str, responsables: &[ClePublique]) -> Result<Self, Erreur> {
        let (champs, signature, signe) = lire_signe(texte, RETRAIT)?;
        let [etiquette, document, par, quand] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        if etiquette != classe.etiquette() {
            return Err(Erreur::AutreSeance);
        }
        let par = ClePublique::lire(par)?;
        if !responsables.contains(&par) {
            return Err(Erreur::PasLeFormateur);
        }
        par.verifier(signe.as_bytes(), &signature)?;
        Ok(Retrait { document: identifiant(document)?.into(), par, quand: quand.parse().map_err(|_| Erreur::Encodage)? })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classe::CodeDeClasse;
    use crate::encodage::nouvel_identifiant;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    fn cles() -> (SecretsDeClasse, CleAppareil, CleAppareil, CleAppareil) {
        (
            CodeDeClasse::nouveau().unwrap().secrets(),
            CleAppareil::nouvelle().unwrap(),
            CleAppareil::nouvelle().unwrap(),
            CleAppareil::nouvelle().unwrap(),
        )
    }

    fn reglement(par: &CleAppareil) -> Document {
        Document {
            id: nouvel_identifiant().unwrap(),
            envoi: nouvel_identifiant().unwrap(),
            par: par.publique(),
            quand: 5,
            arrivee: 9,
            pour: Destinataires::Classe,
            usage: Usage::ASigner,
            avant: Some("2026-11-20".into()),
            titre: "Règlement intérieur".into(),
            fichier: Fichier::nouveau("reglement-interieur.pdf", "application/pdf", b"%PDF-1.7").unwrap(),
        }
    }

    #[test]
    fn un_document_se_relit_tel_qu_il_est_parti() {
        let (classe, awa, julien, _) = cles();
        let responsables = [awa.publique(), julien.publique()];
        let a_signer = reglement(&awa);
        for d in [Document { usage: Usage::ASignerPourLeCentre, ..a_signer.clone() }, a_signer] {
            assert_eq!(Document::lire(&classe, &d.signer(&classe, &awa).unwrap(), &responsables), Ok(d.clone()));
        }
        let calendrier = Fichier::nouveau("calendrier.jpg", "image/jpeg", b"calendrier").unwrap();
        let a_garder =
            Document { usage: Usage::AGarder, pour: Destinataires::Personnes, avant: None, fichier: calendrier, ..reglement(&julien) };
        assert_eq!(Document::lire(&classe, &a_garder.signer(&classe, &julien).unwrap(), &responsables), Ok(a_garder));
    }

    #[test]
    fn seul_un_responsable_envoie_un_document() {
        let (classe, awa, _, lea) = cles();
        let responsables = [awa.publique()];
        assert_eq!(Document::lire(&classe, &reglement(&lea).signer(&classe, &lea).unwrap(), &responsables), Err(Erreur::PasLeFormateur));
        assert_eq!(reglement(&awa).signer(&classe, &lea), Err(Erreur::PasLeFormateur));
        // Léa met la clé d'Awa, et signe avec la sienne.
        let vrai = reglement(&awa).signer(&classe, &awa).unwrap();
        let de_lea = reglement(&lea).signer(&classe, &lea).unwrap();
        let signature_de_lea = de_lea.rsplit_once('\n').unwrap().1;
        let au_nom_d_awa = format!("{}\n{signature_de_lea}", vrai.rsplit_once('\n').unwrap().0);
        assert_eq!(Document::lire(&classe, &au_nom_d_awa, &responsables), Err(Erreur::SignatureInvalide));
    }

    #[test]
    fn un_document_change_ou_d_une_autre_classe_ne_compte_pas() {
        let (classe, awa, _, _) = cles();
        let responsables = [awa.publique()];
        let document = reglement(&awa);
        let texte = document.signer(&classe, &awa).unwrap();
        let autre = Fichier::nouveau("reglement-interieur.pdf", "application/pdf", b"%PDF-1.4").unwrap();
        for change in [
            texte.replace("Règlement intérieur", "Charte informatique"),
            texte.replace("\n2026-11-20\n", "\n2026-11-27\n"),
            texte.replace("\nclasse\n", "\npersonnes\n"),
            texte.replace("\na-signer\n", "\na-signer-pour-le-centre\n"),
            texte.replace(&document.fichier.texte(), &autre.texte()),
        ] {
            assert_ne!(change, texte);
            assert_eq!(Document::lire(&classe, &change, &responsables), Err(Erreur::SignatureInvalide));
        }
        assert_eq!(Document::lire(&CodeDeClasse::nouveau().unwrap().secrets(), &texte, &responsables), Err(Erreur::AutreSeance));
        assert_eq!(Document::lire(&classe, &texte.replacen("·v1\n", "·v2\n", 1), &responsables), Err(Erreur::Encodage));
    }

    #[test]
    fn un_document_mal_forme_ne_part_pas_et_ne_se_lit_pas() {
        let (classe, awa, _, _) = cles();
        let bon = || reglement(&awa);
        let image = Fichier::nouveau("reglement.jpg", "image/jpeg", b"image").unwrap();
        for (raison, faux) in [
            ("un identifiant court", Document { id: "court".into(), ..bon() }),
            ("un envoi court", Document { envoi: "court".into(), ..bon() }),
            ("un titre vide", Document { titre: String::new(), ..bon() }),
            ("un titre sur deux lignes", Document { titre: "Règlement\nintérieur".into(), ..bon() }),
            ("un titre trop long", Document { titre: "é".repeat(101), ..bon() }),
            ("une date qui n'en est pas une", Document { avant: Some("vendredi".into()), ..bon() }),
            ("une arrivée avant l'envoi", Document { arrivee: 4, ..bon() }),
            ("une image à signer", Document { fichier: image.clone(), ..bon() }),
            ("une image à signer pour le centre", Document { usage: Usage::ASignerPourLeCentre, fichier: image.clone(), ..bon() }),
            ("un document à garder avant une date", Document { usage: Usage::AGarder, ..bon() }),
        ] {
            assert_eq!(faux.signer(&classe, &awa), Err(Erreur::ChampInvalide), "{raison}");
        }
        assert!(Document { titre: "é".repeat(100), arrivee: 5, avant: None, ..bon() }.signer(&classe, &awa).is_ok());

        // Bien signé par une autre app, mais mal formé.
        let d = bon();
        let cle = awa.publique().texte();
        let champs =
            [classe.etiquette(), &d.id, &d.envoi, &cle, "5", "9", "classe", "a-signer", "-", "Règlement intérieur", &image.texte()];
        assert_eq!(Document::lire(&classe, &texte_signe(FORMAT, &champs, &awa).unwrap(), &[awa.publique()]), Err(Erreur::ChampInvalide));
    }

    #[test]
    fn un_responsable_retire_le_document_d_un_autre() {
        let (classe, awa, julien, lea) = cles();
        let responsables = [awa.publique(), julien.publique()];
        let id = reglement(&awa).id;
        let texte = Retrait::signer(&classe, &julien, &id, 8).unwrap();
        assert_eq!(Retrait::lire(&classe, &texte, &responsables), Ok(Retrait { document: id.clone(), par: julien.publique(), quand: 8 }));
        let par_lea = Retrait::signer(&classe, &lea, &id, 8).unwrap();
        assert_eq!(Retrait::lire(&classe, &par_lea, &responsables), Err(Erreur::PasLeFormateur));
        let d_un_autre = texte.replace(&id, &nouvel_identifiant().unwrap());
        assert_eq!(Retrait::lire(&classe, &d_un_autre, &responsables), Err(Erreur::SignatureInvalide));
        assert_eq!(Retrait::lire(&CodeDeClasse::nouveau().unwrap().secrets(), &texte, &responsables), Err(Erreur::AutreSeance));
        assert_eq!(Retrait::signer(&classe, &julien, "court", 8), Err(Erreur::ChampInvalide));
    }
}
