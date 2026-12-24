//! La phrase de secours : douze mots à garder sur papier, pour reprendre sa place sur un autre téléphone. Ils portent
//! seize octets tirés au hasard, écrits comme BIP-39 le demande, avec sa liste française que garde le site. Les clés
//! de la personne en sortent, et celles du coffre où les relais gardent la copie de ses classes.

use crate::chiffre::tirer;
use crate::cles::CleAppareil;
use crate::coffre::Coffre;
use crate::encodage::{b64, de_b64, sha256};
use crate::erreur::Erreur;
use crate::hasard;

const SEL: &str = "opn-link·phrase·v1";
/// La liste a 2 048 mots : chacun porte onze bits.
const PAR_MOT: u32 = 11;
const MOTS: usize = 12;
/// Le dernier mot porte les sept derniers bits de la graine, puis quatre bits de contrôle.
const DE_CONTROLE: u32 = 4;

#[derive(Clone, PartialEq, Eq)]
pub struct Phrase([u8; 16]);

// La phrase ne s'écrit jamais dans un message de débogage.
impl core::fmt::Debug for Phrase {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        f.write_str("Phrase(…)")
    }
}

impl Phrase {
    /// Une phrase neuve, tirée au hasard.
    pub fn nouvelle() -> Result<Self, Erreur> {
        loop {
            let phrase = Phrase(hasard::octets()?);
            if phrase.cles().is_ok() && phrase.coffre().is_ok() {
                return Ok(phrase);
            }
        }
    }

    /// Les seize octets en un texte, pour que l'appareil les garde.
    pub fn texte(&self) -> String {
        b64(&self.0)
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        Ok(Phrase(de_b64(texte)?.try_into().map_err(|_| Erreur::Encodage)?))
    }

    /// Le rang de chacun des douze mots dans la liste, à partir de zéro.
    pub fn mots(&self) -> [u16; MOTS] {
        let bits = u128::from_be_bytes(self.0);
        let dans_le_dernier = PAR_MOT - DE_CONTROLE;
        let mut mots = [0; MOTS];
        for (n, mot) in mots.iter_mut().enumerate().take(MOTS - 1) {
            *mot = (bits >> (128 - PAR_MOT * (n as u32 + 1))) as u16 & ((1 << PAR_MOT) - 1);
        }
        mots[MOTS - 1] = (bits as u16 & ((1 << dans_le_dernier) - 1)) << DE_CONTROLE | self.controle();
        mots
    }

    /// Relit une phrase d'après les rangs de ses mots. Quinze fois sur seize, une erreur de mot ou d'ordre se voit
    /// ici. La seizième, aucune copie ne répond.
    pub fn depuis_mots(rangs: &[u16]) -> Result<Self, Erreur> {
        let [premiers @ .., dernier] = rangs else { return Err(Erreur::PhraseInvalide) };
        if rangs.len() != MOTS || rangs.iter().any(|r| *r >= 1 << PAR_MOT) {
            return Err(Erreur::PhraseInvalide);
        }
        let bits = premiers.iter().fold(0u128, |bits, r| bits << PAR_MOT | u128::from(*r));
        let phrase = Phrase((bits << (PAR_MOT - DE_CONTROLE) | u128::from(dernier >> DE_CONTROLE)).to_be_bytes());
        if dernier & ((1 << DE_CONTROLE) - 1) == phrase.controle() { Ok(phrase) } else { Err(Erreur::PhraseInvalide) }
    }

    fn controle(&self) -> u16 {
        u16::from(sha256(&[&self.0])[0] >> (8 - DE_CONTROLE))
    }

    /// Les clés de la personne : une phrase redonne toujours les mêmes.
    pub fn cles(&self) -> Result<CleAppareil, Erreur> {
        let (mut signe, mut boite) = ([0u8; 32], [0u8; 32]);
        tirer(&self.0, SEL, "signe", &mut signe);
        tirer(&self.0, SEL, "boite", &mut boite);
        CleAppareil::depuis_octets(&signe, &boite)
    }

    /// Le coffre où les relais gardent la copie de ses classes.
    pub fn coffre(&self) -> Result<Coffre, Erreur> {
        let (mut auteur, mut cle) = ([0u8; 32], [0u8; 32]);
        tirer(&self.0, SEL, "auteur", &mut auteur);
        tirer(&self.0, SEL, "coffre", &mut cle);
        Coffre::depuis_octets(&auteur, cle)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    #[test]
    fn les_mots_sont_ceux_de_bip_39() {
        // Les vecteurs publiés avec BIP-39 : « abandon… about », « legal winner… », « letter advice… », « zoo… wrong ».
        for (octet, attendus) in [
            (0x00, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3]),
            (0x7f, [1019, 2015, 1790, 2039, 1983, 1533, 2031, 1919, 1019, 2015, 1790, 2040]),
            (0x80, [1028, 32, 257, 8, 64, 514, 16, 128, 1028, 32, 257, 4]),
            (0xff, [2047, 2047, 2047, 2047, 2047, 2047, 2047, 2047, 2047, 2047, 2047, 2037]),
        ] {
            let phrase = Phrase([octet; 16]);
            assert_eq!(phrase.mots(), attendus);
            assert_eq!(Phrase::depuis_mots(&attendus).unwrap(), phrase);
        }
    }

    #[test]
    fn douze_mots_rendent_la_meme_phrase_les_memes_cles_et_le_meme_coffre() {
        let phrase = Phrase::nouvelle().unwrap();
        let relue = Phrase::depuis_mots(&phrase.mots()).unwrap();
        assert_eq!(relue, phrase);
        assert_eq!(Phrase::lire(&phrase.texte()).unwrap(), phrase);
        assert_eq!(relue.cles().unwrap().secrets(), phrase.cles().unwrap().secrets());
        assert_eq!(relue.coffre().unwrap().auteur(), phrase.coffre().unwrap().auteur());
        let autre = Phrase::nouvelle().unwrap();
        assert_ne!(autre.cles().unwrap().secrets(), phrase.cles().unwrap().secrets());
        assert_ne!(autre.coffre().unwrap().auteur(), phrase.coffre().unwrap().auteur());
        assert_eq!(format!("{phrase:?}"), "Phrase(…)");
    }

    #[test]
    fn une_faute_se_voit_presque_toujours() {
        let mots = Phrase([0x5a; 16]).mots();
        let mut passent = 0;
        for place in 0..MOTS {
            for rang in 0..1 << PAR_MOT {
                let mut faux = mots;
                faux[place] = rang;
                passent += usize::from(faux != mots && Phrase::depuis_mots(&faux).is_ok());
            }
        }
        // Une sur seize des 12 × 2 047 fautes d'un mot.
        assert!((1_300..1_800).contains(&passent), "{passent}");
        let mut echanges = mots;
        echanges.swap(0, 11);
        assert_eq!(Phrase::depuis_mots(&echanges), Err(Erreur::PhraseInvalide));
    }

    #[test]
    fn il_faut_douze_mots_de_la_liste() {
        // Un premier mot de rang zéro, en trop ou en moins, donnerait les mêmes bits.
        let mots = Phrase([0; 16]).mots();
        for faux in [&mots[1..], &[&[0], &mots[..]].concat(), &[]] {
            assert_eq!(Phrase::depuis_mots(faux), Err(Erreur::PhraseInvalide));
        }
        // Un rang hors de la liste déborderait sur le mot d'avant.
        let mut hors = Phrase([0x7f; 16]).mots();
        hors[0] -= 1;
        hors[1] += 1 << PAR_MOT;
        assert_eq!(Phrase::depuis_mots(&hors), Err(Erreur::PhraseInvalide));
        assert_eq!(Phrase::lire("AAAA"), Err(Erreur::Encodage));
    }
}
