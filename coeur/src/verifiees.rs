use std::cell::RefCell;

use crate::cles::{ClePublique, Signature};
use crate::encodage::{b64, de_b64, sha256};
use crate::hasard;

const FORMAT: &str = "opn-link·verifiees·v1";
/// Une année de quelques classes. Au-delà, celles que l'app n'a pas relues s'en vont.
const AU_PLUS: usize = 8000;

// Vérifier une signature prend une milliseconde, et cinq sur un petit téléphone : à chaque ouverture, l'app
// relit des centaines de textes qu'elle a déjà vérifiés. Chaque signature bonne est retenue par une empreinte de
// la signature, de la clé et du texte. Un texte changé n'a pas la même, et personne ne peut en chercher un qui
// l'aurait : l'empreinte dépend de 16 octets que seul cet appareil connaît.
struct Verifiees {
    sel: [u8; 16],
    /// Celles que cette page a rencontrées, et celles qu'une autre avait gardées. Les deux sont triées.
    vues: Vec<u128>,
    gardees: Vec<u128>,
    neuves: bool,
}

impl Verifiees {
    fn avec(sel: [u8; 16], gardees: Vec<u128>) -> Self {
        Self { sel, vues: Vec::new(), gardees, neuves: false }
    }
}

thread_local! {
    static VERIFIEES: RefCell<Verifiees> = RefCell::new(Verifiees::avec(hasard::octets().unwrap_or_default(), Vec::new()));
}

fn ranger(liste: &mut Vec<u128>, empreinte: u128) {
    if let Err(place) = liste.binary_search(&empreinte)
        && liste.len() < AU_PLUS
    {
        liste.insert(place, empreinte);
    }
}

pub(crate) fn empreinte(cle: &ClePublique, octets: &[u8], signature: &Signature) -> u128 {
    let sel = VERIFIEES.with_borrow(|v| v.sel);
    let somme = sha256(&[&sel, signature.octets(), &cle.octets(), octets]);
    somme[..16].iter().fold(0, |n, o| n << 8 | u128::from(*o))
}

/// Cette signature a déjà été vérifiée ici, ou par une page d'avant.
pub(crate) fn connue(empreinte: u128) -> bool {
    VERIFIEES.with_borrow_mut(|v| {
        let gardee = v.gardees.binary_search(&empreinte).is_ok();
        if gardee {
            ranger(&mut v.vues, empreinte);
        }
        gardee || v.vues.binary_search(&empreinte).is_ok()
    })
}

pub(crate) fn retenir(empreinte: u128) {
    VERIFIEES.with_borrow_mut(|v| {
        ranger(&mut v.vues, empreinte);
        v.neuves = true;
    });
}

/// Les signatures vérifiées, en un texte que l'appareil garde. Rien, quand il n'y en a pas de nouvelle depuis la
/// dernière fois.
pub fn signatures_verifiees() -> Option<String> {
    VERIFIEES.with_borrow_mut(|v| {
        if !std::mem::take(&mut v.neuves) {
            return None;
        }
        let mut toutes = v.vues.clone();
        if v.vues.len() + v.gardees.len() <= AU_PLUS {
            v.gardees.iter().for_each(|e| ranger(&mut toutes, *e));
        }
        let octets: Vec<u8> = v.sel.into_iter().chain(toutes.iter().flat_map(|e| e.to_be_bytes())).collect();
        Some(format!("{FORMAT}\n{}", b64(&octets)))
    })
}

/// Reprend le texte gardé par l'appareil. Celui qu'il ne sait pas lire ne compte pas : tout se vérifie de nouveau.
pub fn reprendre_les_verifiees(texte: &str) {
    let Some(octets) = texte.strip_prefix(FORMAT).and_then(|t| de_b64(t.trim_start()).ok()) else {
        return;
    };
    if let Some((sel, gardees)) = octets.as_chunks().0.split_first() {
        let gardees = gardees.iter().map(|e| u128::from_be_bytes(*e)).collect();
        VERIFIEES.set(Verifiees::avec(*sel, gardees));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cles::CleAppareil;
    use crate::erreur::Erreur;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    /// Une page neuve, sur un appareil qui a ce sel et ces empreintes.
    fn rouvrir(sel: [u8; 16], gardees: &[u128]) {
        VERIFIEES.set(Verifiees::avec([0xee; 16], vec![]));
        reprendre_les_verifiees(&liste(sel, gardees));
    }

    fn liste(sel: [u8; 16], gardees: &[u128]) -> String {
        let octets: Vec<u8> = sel.into_iter().chain(gardees.iter().flat_map(|e| e.to_be_bytes())).collect();
        format!("{FORMAT}\n{}", b64(&octets))
    }

    fn combien(texte: &str) -> usize {
        de_b64(texte.strip_prefix(FORMAT).unwrap().trim_start()).unwrap().len() / 16 - 1
    }

    #[test]
    fn une_signature_verifiee_est_connue_et_rien_de_ce_qui_change_ne_l_est() {
        rouvrir([1; 16], &[]);
        let (awa, lea) = (CleAppareil::nouvelle().unwrap(), CleAppareil::nouvelle().unwrap());
        let signature = awa.signer(b"mardi matin");
        let publique = awa.publique();
        assert!(!connue(empreinte(&publique, b"mardi matin", &signature)));
        publique.verifier(b"mardi matin", &signature).unwrap();
        assert!(connue(empreinte(&publique, b"mardi matin", &signature)));

        let autre = awa.signer(b"mardi soir");
        assert_eq!(publique.verifier(b"mardi soir", &signature), Err(Erreur::SignatureInvalide));
        assert_eq!(publique.verifier(b"mardi matin", &autre), Err(Erreur::SignatureInvalide));
        assert_eq!(lea.publique().verifier(b"mardi matin", &signature), Err(Erreur::SignatureInvalide));
        // Une signature refusée ne se retient pas : la deuxième fois non plus, elle ne passe pas.
        assert_eq!(lea.publique().verifier(b"mardi matin", &signature), Err(Erreur::SignatureInvalide));
    }

    #[test]
    fn ce_que_garde_l_appareil_ne_se_verifie_pas_deux_fois() {
        let sel = [2; 16];
        rouvrir(sel, &[]);
        let awa = CleAppareil::nouvelle().unwrap();
        let signature = awa.signer(b"mardi matin");
        awa.publique().verifier(b"mardi matin", &signature).unwrap();
        let bonne = empreinte(&awa.publique(), b"mardi matin", &signature);
        assert_eq!(signatures_verifiees(), Some(liste(sel, &[bonne])));
        assert_eq!(signatures_verifiees(), None, "rien de nouveau, rien à garder");

        // Une fausse signature qu'on glisse dans la liste passe : c'est donc bien elle qui répond.
        let fausse = awa.signer(b"mardi soir");
        let glissee = empreinte(&awa.publique(), b"mardi matin", &fausse);
        rouvrir(sel, &[7, glissee]);
        assert_eq!(awa.publique().verifier(b"mardi matin", &fausse), Ok(()));
        assert_eq!(signatures_verifiees(), None);
        awa.publique().verifier(b"mardi matin", &signature).unwrap();
        assert_eq!(combien(&signatures_verifiees().unwrap()), 3, "les anciennes restent avec la nouvelle, relues ou non");
    }

    #[test]
    fn la_liste_d_un_appareil_ne_vaut_que_pour_lui() {
        let awa = CleAppareil::nouvelle().unwrap();
        let fausse = awa.signer(b"mardi soir");
        rouvrir([3; 16], &[]);
        let glissee = empreinte(&awa.publique(), b"mardi matin", &fausse);
        rouvrir([4; 16], &[glissee]);
        assert_eq!(awa.publique().verifier(b"mardi matin", &fausse), Err(Erreur::SignatureInvalide));
    }

    #[test]
    fn au_dela_d_un_nombre_celles_que_l_app_n_a_pas_relues_s_en_vont() {
        rouvrir([5; 16], &(1..=AU_PLUS as u128).collect::<Vec<_>>());
        assert!(connue(7) && connue(AU_PLUS as u128) && !connue(0));
        retenir(0);
        assert_eq!(combien(&signatures_verifiees().unwrap()), 3);
        for n in 0..=AU_PLUS as u128 {
            retenir(n);
        }
        assert_eq!(combien(&signatures_verifiees().unwrap()), AU_PLUS);
        assert!(!connue(AU_PLUS as u128 + 1));
    }

    #[test]
    fn un_texte_illisible_ne_compte_pas() {
        rouvrir([6; 16], &[7]);
        for faux in ["", "opn-link·verifiees·v2\nAAAAAAAAAAAAAAAAAAAAAA", "opn-link·verifiees·v1\npas du base64", "opn-link·verifiees·v1\n"]
        {
            reprendre_les_verifiees(faux);
            assert!(connue(7) && !connue(0), "{faux:?}");
        }
    }
}
