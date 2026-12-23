//! Ce qu'un responsable a envoyé, un document, une demande ou un support, se retire de la même façon.
//! N'importe quel responsable peut le faire. Les identifiants sont tirés au hasard : un retrait ne
//! peut pas viser autre chose que ce qu'il nomme.

use crate::classe::SecretsDeClasse;
use crate::cles::{CleAppareil, ClePublique};
use crate::encodage::{identifiant, lire_signe, texte_signe};
use crate::erreur::Erreur;

const FORMAT: &str = "opn-link·retrait·v1";

/// Un document qui n'est plus à signer ni à garder, une demande qui n'attend plus de réponse, ou un
/// support ôté. Celui qui avait déjà signé le document garde sa preuve.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Retrait {
    /// L'identifiant de ce qui est retiré.
    pub retire: String,
    pub par: ClePublique,
    pub quand: u64,
}

impl Retrait {
    pub fn signer(classe: &SecretsDeClasse, responsable: &CleAppareil, retire: &str, quand: u64) -> Result<String, Erreur> {
        let champs = [classe.etiquette(), identifiant(retire)?, &responsable.publique().texte(), &quand.to_string()];
        texte_signe(FORMAT, &champs, responsable)
    }

    /// Relit un retrait. Il ne compte que signé par l'un des responsables donnés, l'auteur de ce qui
    /// est retiré ou un autre.
    pub fn lire(classe: &SecretsDeClasse, texte: &str, responsables: &[ClePublique]) -> Result<Self, Erreur> {
        let (champs, signature, signe) = lire_signe(texte, FORMAT)?;
        let [etiquette, retire, par, quand] = champs[..] else {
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
        Ok(Retrait { retire: identifiant(retire)?.into(), par, quand: quand.parse().map_err(|_| Erreur::Encodage)? })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classe::CodeDeClasse;
    use crate::encodage::nouvel_identifiant;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    #[test]
    fn un_responsable_retire_ce_qu_un_autre_a_envoye() {
        let classe = CodeDeClasse::nouveau().unwrap().secrets();
        let [awa, julien, lea] = [(); 3].map(|()| CleAppareil::nouvelle().unwrap());
        let responsables = [awa.publique(), julien.publique()];
        let id = nouvel_identifiant().unwrap();
        let texte = Retrait::signer(&classe, &julien, &id, 8).unwrap();
        assert_eq!(Retrait::lire(&classe, &texte, &responsables), Ok(Retrait { retire: id.clone(), par: julien.publique(), quand: 8 }));
        let par_lea = Retrait::signer(&classe, &lea, &id, 8).unwrap();
        assert_eq!(Retrait::lire(&classe, &par_lea, &responsables), Err(Erreur::PasLeFormateur));
        let d_un_autre = texte.replace(&id, &nouvel_identifiant().unwrap());
        assert_eq!(Retrait::lire(&classe, &d_un_autre, &responsables), Err(Erreur::SignatureInvalide));
        assert_eq!(Retrait::lire(&CodeDeClasse::nouveau().unwrap().secrets(), &texte, &responsables), Err(Erreur::AutreSeance));
        assert_eq!(Retrait::signer(&classe, &julien, "court", 8), Err(Erreur::ChampInvalide));
    }
}
