//! Vérifier l'identité d'un apprenant, face à face. Un responsable regarde sa pièce d'identité, puis
//! vise le QR que son téléphone signe sur le moment. Il signe à son tour que l'un va avec l'autre.

use crate::classe::SecretsDeClasse;
use crate::cles::{CleAppareil, ClePublique, Signature};
use crate::encodage::{a_signer, champ, lire_signe, texte_signe};
use crate::erreur::Erreur;

const QR: &str = "OPI1";
const TELEPHONE: &str = "opn-link·telephone·v1";
const IDENTITE: &str = "opn-link·identite·v1";

/// Ce qui peut séparer l'heure du téléphone de celle du responsable : deux horloges mal réglées, ou le
/// temps de regarder la pièce. Passé ce délai, la photo d'un QR ne sert plus à rien.
pub const ECART_DU_TELEPHONE_MS: u64 = 120_000;

/// Le téléphone qu'un apprenant tient devant un responsable : sa clé et l'heure, signées pour la classe.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Telephone {
    pub cle: ClePublique,
    pub heure: u64,
    signature: Signature,
}

impl Telephone {
    fn octets(classe: &SecretsDeClasse, cle: &ClePublique, heure: u64) -> Result<Vec<u8>, Erreur> {
        a_signer(TELEPHONE, &[classe.etiquette(), &cle.texte(), &heure.to_string()])
    }

    /// Le QR que montre le téléphone.
    pub fn qr(classe: &SecretsDeClasse, appareil: &CleAppareil, heure: u64) -> Result<String, Erreur> {
        let cle = appareil.publique();
        let signature = appareil.signer(&Self::octets(classe, &cle, heure)?);
        Ok(format!("{QR}.{heure}.{}.{}", cle.courte(), signature.texte()))
    }

    /// Lit ce QR pendant que le téléphone le montre.
    pub fn lire(classe: &SecretsDeClasse, qr: &str, maintenant: u64) -> Result<Self, Erreur> {
        let morceaux: Vec<&str> = qr.trim().split('.').collect();
        let [QR, heure, cle, signature] = morceaux[..] else {
            return Err(Erreur::QrInconnu);
        };
        let telephone = Telephone {
            cle: ClePublique::lire(cle).map_err(|_| Erreur::QrInconnu)?,
            heure: heure.parse().map_err(|_| Erreur::QrInconnu)?,
            signature: Signature::lire(signature).map_err(|_| Erreur::QrInconnu)?,
        };
        telephone.verifier(classe, maintenant)?;
        Ok(telephone)
    }

    fn verifier(&self, classe: &SecretsDeClasse, quand: u64) -> Result<(), Erreur> {
        self.cle.verifier(&Self::octets(classe, &self.cle, self.heure)?, &self.signature)?;
        if self.heure.abs_diff(quand) > ECART_DU_TELEPHONE_MS { Err(Erreur::CodePerime) } else { Ok(()) }
    }
}

/// L'identité d'un apprenant, vérifiée par un responsable. Elle vaut pour le nom qu'elle porte : un nom
/// corrigé depuis se vérifie de nouveau.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Identite {
    pub prenom: String,
    pub nom: String,
    pub cle: ClePublique,
    pub par: ClePublique,
    pub quand: u64,
}

impl Identite {
    /// Le responsable signe qu'une pièce d'identité à ce nom va avec le téléphone qu'il vient de viser.
    pub fn signer(
        classe: &SecretsDeClasse,
        prenom: &str,
        nom: &str,
        telephone: &Telephone,
        responsable: &CleAppareil,
        quand: u64,
    ) -> Result<String, Erreur> {
        telephone.verifier(classe, quand)?;
        texte_signe(
            IDENTITE,
            &[
                classe.etiquette(),
                champ(prenom.trim())?,
                champ(nom.trim())?,
                &telephone.cle.texte(),
                &telephone.heure.to_string(),
                &telephone.signature.texte(),
                &responsable.publique().texte(),
                &quand.to_string(),
            ],
            responsable,
        )
    }

    /// Relit une vérification. Elle ne compte que signée par l'un des responsables donnés, devant le
    /// téléphone qu'elle nomme.
    pub fn lire(classe: &SecretsDeClasse, texte: &str, responsables: &[ClePublique]) -> Result<Self, Erreur> {
        let (champs, signature, signe) = lire_signe(texte, IDENTITE)?;
        let [etiquette, prenom, nom, cle, heure, du_telephone, par, quand] = champs[..] else {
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
        let nombre = |texte: &str| texte.parse().map_err(|_| Erreur::Encodage);
        let quand = nombre(quand)?;
        let telephone = Telephone { cle: ClePublique::lire(cle)?, heure: nombre(heure)?, signature: Signature::lire(du_telephone)? };
        telephone.verifier(classe, quand)?;
        Ok(Identite { prenom: prenom.into(), nom: nom.into(), cle: telephone.cle, par, quand })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classe::CodeDeClasse;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    const A_9_H_05: u64 = 1_794_902_700_000;

    fn classe_awa_et_lea() -> (SecretsDeClasse, CleAppareil, CleAppareil) {
        (CodeDeClasse::nouveau().unwrap().secrets(), CleAppareil::nouvelle().unwrap(), CleAppareil::nouvelle().unwrap())
    }

    #[test]
    fn une_identite_verifiee_se_relit() {
        let (classe, awa, lea) = classe_awa_et_lea();
        let qr = Telephone::qr(&classe, &lea, A_9_H_05).unwrap();
        assert!(qr.len() <= 180, "{} caractères", qr.len());
        let telephone = Telephone::lire(&classe, &qr, A_9_H_05 + 8_000).unwrap();
        assert_eq!((telephone.cle.clone(), telephone.heure), (lea.publique(), A_9_H_05));
        let texte = Identite::signer(&classe, " Léa ", "Martin", &telephone, &awa, A_9_H_05 + 9_000).unwrap();
        let attendue =
            Identite { prenom: "Léa".into(), nom: "Martin".into(), cle: lea.publique(), par: awa.publique(), quand: A_9_H_05 + 9_000 };
        assert_eq!(Identite::lire(&classe, &texte, &[lea.publique(), awa.publique()]), Ok(attendue));
        assert_eq!(Identite::signer(&classe, "", "Martin", &telephone, &awa, A_9_H_05), Err(Erreur::ChampInvalide));
    }

    #[test]
    fn la_photo_d_un_qr_ne_sert_plus_apres_deux_minutes() {
        let (classe, awa, lea) = classe_awa_et_lea();
        let qr = Telephone::qr(&classe, &lea, A_9_H_05).unwrap();
        for bonne in [A_9_H_05 - ECART_DU_TELEPHONE_MS, A_9_H_05 + ECART_DU_TELEPHONE_MS] {
            let telephone = Telephone::lire(&classe, &qr, bonne).unwrap();
            assert!(Identite::signer(&classe, "Léa", "Martin", &telephone, &awa, bonne).is_ok());
        }
        let telephone = Telephone::lire(&classe, &qr, A_9_H_05).unwrap();
        for trop_loin in [A_9_H_05 - ECART_DU_TELEPHONE_MS - 1, A_9_H_05 + ECART_DU_TELEPHONE_MS + 1] {
            assert_eq!(Telephone::lire(&classe, &qr, trop_loin), Err(Erreur::CodePerime));
            assert_eq!(Identite::signer(&classe, "Léa", "Martin", &telephone, &awa, trop_loin), Err(Erreur::CodePerime));
        }
    }

    #[test]
    fn le_qr_ne_vaut_que_pour_sa_classe_et_son_telephone() {
        let (classe, awa, lea) = classe_awa_et_lea();
        let qr = Telephone::qr(&classe, &lea, A_9_H_05).unwrap();
        let lire = |qr: &str| Telephone::lire(&classe, qr, A_9_H_05);
        let autre = CodeDeClasse::nouveau().unwrap().secrets();
        assert_eq!(Telephone::lire(&autre, &qr, A_9_H_05), Err(Erreur::SignatureInvalide));
        let d_un_autre = qr.replace(&lea.publique().courte(), &awa.publique().courte());
        assert_eq!(lire(&d_un_autre), Err(Erreur::SignatureInvalide));
        let rajeuni = qr.replace(&A_9_H_05.to_string(), &(A_9_H_05 + 1).to_string());
        assert_eq!(lire(&rajeuni), Err(Erreur::SignatureInvalide));
        for inconnu in ["", "https://exemple.fr", "OPI1.1.2.3", &qr.replacen("OPI1", "OPS1", 1), &format!("{qr}.1")] {
            assert_eq!(lire(inconnu), Err(Erreur::QrInconnu), "{inconnu}");
        }
    }

    #[test]
    fn seul_un_responsable_verifie_une_identite() {
        let (classe, awa, lea) = classe_awa_et_lea();
        let telephone = Telephone::lire(&classe, &Telephone::qr(&classe, &lea, A_9_H_05).unwrap(), A_9_H_05).unwrap();
        let responsables = [awa.publique()];
        let par_elle_meme = Identite::signer(&classe, "Léa", "Martin", &telephone, &lea, A_9_H_05).unwrap();
        assert_eq!(Identite::lire(&classe, &par_elle_meme, &responsables), Err(Erreur::PasLeFormateur));

        let texte = Identite::signer(&classe, "Léa", "Martin", &telephone, &awa, A_9_H_05).unwrap();
        let changee = texte.replace("Martin", "Morel");
        assert_eq!(Identite::lire(&classe, &changee, &responsables), Err(Erreur::SignatureInvalide));
        let autre = CodeDeClasse::nouveau().unwrap().secrets();
        assert_eq!(Identite::lire(&autre, &texte, &responsables), Err(Erreur::AutreSeance));
    }

    /// Une app modifiée peut faire signer n'importe quoi à un responsable, mais pas à l'apprenant.
    #[test]
    fn une_verification_sans_le_telephone_ne_compte_pas() {
        let (classe, awa, lea) = classe_awa_et_lea();
        let telephone = Telephone::lire(&classe, &Telephone::qr(&classe, &lea, A_9_H_05).unwrap(), A_9_H_05).unwrap();
        let signer = |cle: &ClePublique, quand: u64| {
            let (cle, heure, signature) = (cle.texte(), telephone.heure.to_string(), telephone.signature.texte());
            let (par, quand) = (awa.publique().texte(), quand.to_string());
            texte_signe(IDENTITE, &[classe.etiquette(), "Léa", "Martin", &cle, &heure, &signature, &par, &quand], &awa).unwrap()
        };
        let lire = |texte: String| Identite::lire(&classe, &texte, &[awa.publique()]).map(|i| i.cle);
        assert_eq!(lire(signer(&lea.publique(), A_9_H_05)), Ok(lea.publique()));
        assert_eq!(lire(signer(&awa.publique(), A_9_H_05)), Err(Erreur::SignatureInvalide));
        assert_eq!(lire(signer(&lea.publique(), A_9_H_05 + ECART_DU_TELEPHONE_MS + 1)), Err(Erreur::CodePerime));
    }
}
