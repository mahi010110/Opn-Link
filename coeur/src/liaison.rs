//! Relier un autre appareil. Qui a lu le code par-dessus une épaule peut lire et écrire tout ce que les deux
//! appareils se disent. Un nombre, que la personne compare sur les deux écrans, dit que personne ne s'est glissé
//! entre eux. L'appareil qui demande donne d'abord l'empreinte de sa clé, le téléphone tire ensuite son défi, et la
//! clé ne se montre qu'après : personne ne peut en chercher une qui donnerait le même nombre.

use crate::cles::ClePublique;
use crate::encodage::{a_signer, b64, identifiant, sha256};
use crate::erreur::Erreur;

/// Ce que l'appareil envoie d'abord : l'empreinte de sa boîte et d'un identifiant tiré au hasard.
pub fn engagement(boite: &ClePublique, alea: &str) -> Result<String, Erreur> {
    Ok(b64(&empreinte("opn-link·liaison·v1", &[&boite.texte(), identifiant(alea)?])?))
}

/// Les quatre chiffres que montrent les deux écrans, d'après le défi tiré par le téléphone.
pub fn nombre(boite: &ClePublique, alea: &str, defi: &str) -> Result<String, Erreur> {
    let e = empreinte("opn-link·nombre·v1", &[&boite.texte(), identifiant(alea)?, identifiant(defi)?])?;
    let premiers = u64::from_be_bytes(e[..8].try_into().map_err(|_| Erreur::Encodage)?);
    Ok(format!("{:04}", premiers % 10_000))
}

fn empreinte(format: &str, champs: &[&str]) -> Result<[u8; 32], Erreur> {
    Ok(sha256(&[&a_signer(format, champs)?]))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cles::CleAppareil;
    use crate::encodage::nouvel_identifiant;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    #[test]
    fn les_deux_ecrans_montrent_le_meme_nombre() {
        let boite = CleAppareil::nouvelle().unwrap().boite();
        let (alea, defi) = (nouvel_identifiant().unwrap(), nouvel_identifiant().unwrap());
        // Le téléphone relit la clé et l'aléa comme ils ont voyagé.
        let relue = ClePublique::lire(&boite.texte()).unwrap();
        assert_eq!(engagement(&boite, &alea).unwrap(), engagement(&relue, &alea).unwrap());
        let n = nombre(&boite, &alea, &defi).unwrap();
        assert_eq!(n, nombre(&relue, &alea, &defi).unwrap());
        assert!(n.len() == 4 && n.bytes().all(|o| o.is_ascii_digit()));
    }

    #[test]
    fn une_autre_cle_un_autre_alea_ou_un_autre_defi_changent_tout() {
        let [a, b] = [0x51, 0x52].map(|o| CleAppareil::depuis_octets(&[o; 32], &[o; 32]).unwrap().boite());
        let [un, deux] = [1u8, 2].map(|o| b64(&[o; 16]));
        assert_ne!(engagement(&a, &un).unwrap(), engagement(&b, &un).unwrap());
        assert_ne!(engagement(&a, &un).unwrap(), engagement(&a, &deux).unwrap());
        // Deux nombres se ressemblent une fois sur dix mille : ceux-ci ne se ressemblent pas.
        let nombres = [nombre(&a, &un, &un), nombre(&b, &un, &un), nombre(&a, &deux, &un), nombre(&a, &un, &deux)].map(Result::unwrap);
        for (n, x) in nombres.iter().enumerate() {
            assert!(!nombres[..n].contains(x), "{nombres:?}");
        }
    }

    #[test]
    fn un_alea_trop_court_ne_cache_rien_et_se_refuse() {
        let boite = CleAppareil::nouvelle().unwrap().boite();
        let bon = nouvel_identifiant().unwrap();
        assert_eq!(engagement(&boite, "AA"), Err(Erreur::ChampInvalide));
        assert_eq!(nombre(&boite, "AA", &bon), Err(Erreur::ChampInvalide));
        assert_eq!(nombre(&boite, &bon, "AA"), Err(Erreur::ChampInvalide));
    }
}
