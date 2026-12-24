//! Le coffre d'une personne : la copie de ses classes, que les relais gardent pour le jour où elle perd son téléphone.
//! Seule sa phrase de secours le trouve et l'ouvre. Chaque morceau remplace le précédent : les relais n'en gardent
//! que le dernier.

use k256::schnorr::SigningKey;

use crate::chiffre;
use crate::encodage::hex;
use crate::erreur::Erreur;
use crate::nostr;

/// La sorte des données qu'une app garde pour quelqu'un (NIP-78). Un relais n'en garde que la dernière par auteur et
/// par étiquette `d`.
pub const SORTE: u16 = 30078;
const SEL: &str = "opn-link·coffre·v1";

#[derive(Clone)]
pub struct Coffre {
    auteur: SigningKey,
    cle: [u8; 32],
}

impl Coffre {
    pub(crate) fn depuis_octets(auteur: &[u8; 32], cle: [u8; 32]) -> Result<Self, Erreur> {
        Ok(Coffre { auteur: SigningKey::from_slice(auteur).map_err(|_| Erreur::CleInvalide)?, cle })
    }

    /// L'auteur sous lequel on cherche le coffre sur les relais.
    pub fn auteur(&self) -> String {
        nostr::auteur(&self.auteur)
    }

    /// L'étiquette d'un morceau. Elle ne dit pas son nom aux relais.
    pub fn etiquette(&self, nom: &str) -> String {
        format!("opl-coffre-{}", hex(&chiffre::deriver(&self.cle, SEL, nom).0))
    }

    /// Un morceau chiffré, prêt à partir. Il remplace celui de même nom, s'il est plus récent.
    pub fn evenement(&self, nom: &str, contenu: &[u8], expiration_s: u64, maintenant_s: u64) -> Result<String, Erreur> {
        let chiffre = chiffre::chiffrer(&self.cle, contenu)?;
        nostr::evenement_avec(&self.auteur, SORTE, 'd', &self.etiquette(nom), expiration_s, &chiffre, maintenant_s)
    }

    pub fn ouvrir(&self, contenu: &str) -> Result<Vec<u8>, Erreur> {
        chiffre::dechiffrer(&self.cle, contenu)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::phrase::Phrase;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    fn champ(evenement: &str, nom: &str) -> String {
        evenement.split(&format!("\"{nom}\":\"")).nth(1).unwrap().split('"').next().unwrap().into()
    }

    #[test]
    fn seule_la_phrase_ouvre_le_coffre() {
        let phrase = Phrase::nouvelle().unwrap();
        let (coffre, autre) = (phrase.coffre().unwrap(), Phrase::nouvelle().unwrap().coffre().unwrap());
        let e = coffre.evenement("moi", b"BTS SIO 2", 1_814_000_000, 1_798_000_000).unwrap();
        assert!(!e.contains("BTS"));
        assert_eq!(phrase.coffre().unwrap().ouvrir(&champ(&e, "content")).unwrap(), b"BTS SIO 2");
        assert_eq!(autre.ouvrir(&champ(&e, "content")), Err(Erreur::LettreIllisible));
    }

    #[test]
    fn un_morceau_prend_la_place_du_precedent() {
        let coffre = Phrase::nouvelle().unwrap().coffre().unwrap();
        let [avant, apres] = [1, 2].map(|quand| coffre.evenement("moi", b"{}", 1_814_000_000, quand).unwrap());
        // Les relais remplacent un événement de même auteur, de même sorte et de même étiquette.
        assert!(avant.contains("\"kind\":30078"));
        assert_eq!(champ(&avant, "pubkey"), coffre.auteur());
        assert_eq!(champ(&apres, "pubkey"), coffre.auteur());
        let etiquettes = format!("\"tags\":[[\"d\",\"{}\"],[\"expiration\",\"1814000000\"]]", coffre.etiquette("moi"));
        assert!(avant.contains(&etiquettes) && apres.contains(&etiquettes));
        // Deux morceaux ne se remplacent pas l'un l'autre, et leur étiquette ne dit rien.
        assert_ne!(coffre.etiquette("moi"), coffre.etiquette("rj4kp7mx2dw8qhn"));
        assert!(!coffre.etiquette("moi").contains("moi"));
    }
}
