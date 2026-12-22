//! Un fichier qui passe par les relais. Ils refusent un événement de plus de 64 Ko : il part en
//! morceaux, chiffrés par une clé tirée pour lui seul. Le texte `OPF1.` porte cette clé et
//! l'empreinte du fichier. Il voyage scellé, avec ce que le fichier accompagne.

use hkdf::Hkdf;
use sha2::Sha256;

use crate::chiffre;
use crate::encodage::{b64, champ, de_b64, hex, sha256};
use crate::erreur::Erreur;
use crate::hasard;

const PREFIXE: &str = "OPF1.";
const SEL: &[u8] = "opn-link·fichier·v1".as_bytes();

/// 45 000 octets font 60 000 caractères en base64url, sous la limite des relais (docs/mesures.md).
pub const MORCEAU_DE_FICHIER: usize = 45_000;
/// Au-delà, il faut un lien vers l'endroit où le centre range ses fichiers.
pub const FICHIER_AU_PLUS: usize = 1_000_000;
const NOM_AU_PLUS: usize = 255;
const TYPE_AU_PLUS: usize = 100;

/// Ce qu'il faut pour retrouver un fichier sur les relais, le déchiffrer, et savoir qu'il est entier.
#[derive(Clone, PartialEq, Eq)]
pub struct Fichier {
    cle: [u8; 32],
    empreinte: [u8; 32],
    pub taille: usize,
    /// Son type MIME, comme `image/jpeg`.
    pub sorte: String,
    pub nom: String,
}

// La clé ne s'écrit jamais dans un message de débogage.
impl core::fmt::Debug for Fichier {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        write!(f, "Fichier({}, {} octets)", self.nom, self.taille)
    }
}

fn sorte_valide(sorte: &str) -> bool {
    let moitie = |m: &str| !m.is_empty() && m.bytes().all(|o| o.is_ascii_lowercase() || o.is_ascii_digit() || b".+-_".contains(&o));
    sorte.len() <= TYPE_AU_PLUS && sorte.split_once('/').is_some_and(|(a, b)| moitie(a) && moitie(b))
}

impl Fichier {
    /// Un fichier neuf : sa clé est tirée au hasard, et ne sert qu'à lui.
    pub fn nouveau(nom: &str, sorte: &str, octets: &[u8]) -> Result<Self, Erreur> {
        Self::verifie(hasard::octets()?, sha256(&[octets]), octets.len(), sorte, nom)
    }

    fn verifie(cle: [u8; 32], empreinte: [u8; 32], taille: usize, sorte: &str, nom: &str) -> Result<Self, Erreur> {
        if taille > FICHIER_AU_PLUS {
            return Err(Erreur::FichierTropLourd);
        }
        if taille == 0 || !sorte_valide(sorte) || champ(nom)?.len() > NOM_AU_PLUS {
            return Err(Erreur::ChampInvalide);
        }
        Ok(Fichier { cle, empreinte, taille, sorte: sorte.into(), nom: nom.into() })
    }

    /// `OPF1.<clé>.<empreinte>.<taille>.<type>.<nom>`
    pub fn texte(&self) -> String {
        format!(
            "{PREFIXE}{}.{}.{}.{}.{}",
            b64(&self.cle),
            b64(&self.empreinte),
            self.taille,
            b64(self.sorte.as_bytes()),
            b64(self.nom.as_bytes())
        )
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        let champs: Vec<&str> = texte.strip_prefix(PREFIXE).ok_or(Erreur::Encodage)?.split('.').collect();
        let [cle, empreinte, taille, sorte, nom] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        let octets32 = |t: &str| de_b64(t)?.try_into().map_err(|_| Erreur::Encodage);
        let texte = |t: &str| String::from_utf8(de_b64(t)?).map_err(|_| Erreur::Encodage);
        Self::verifie(octets32(cle)?, octets32(empreinte)?, taille.parse().map_err(|_| Erreur::Encodage)?, &texte(sorte)?, &texte(nom)?)
    }

    /// L'empreinte SHA-256 de ses octets. Seul celui qui a son texte la connaît.
    pub fn empreinte(&self) -> String {
        b64(&self.empreinte)
    }

    pub fn nombre_de_morceaux(&self) -> usize {
        self.taille.div_ceil(MORCEAU_DE_FICHIER)
    }

    fn derive(&self) -> ([u8; 16], [u8; 32]) {
        let mut sortie = [0u8; 48];
        Hkdf::<Sha256>::new(Some(SEL), &self.cle).expand(b"fichier", &mut sortie).expect("48 octets tiennent dans HKDF-SHA-256");
        let (mut etiquette, mut cle) = ([0u8; 16], [0u8; 32]);
        etiquette.copy_from_slice(&sortie[..16]);
        cle.copy_from_slice(&sortie[16..]);
        (etiquette, cle)
    }

    /// L'étiquette de ses morceaux, que voient les relais.
    pub fn etiquette(&self) -> String {
        format!("opl-fichier-{}", hex(&self.derive().0))
    }

    /// Chiffre un morceau, compté à partir de 0. Son rang est dans ce qui est chiffré : deux
    /// morceaux échangés se remettent à leur place, ou se refusent.
    pub fn chiffrer_morceau(&self, octets: &[u8], rang: usize) -> Result<String, Erreur> {
        if octets.len() != self.taille || rang >= self.nombre_de_morceaux() {
            return Err(Erreur::ChampInvalide);
        }
        let debut = rang * MORCEAU_DE_FICHIER;
        let fin = self.taille.min(debut + MORCEAU_DE_FICHIER);
        let rang = u16::try_from(rang).map_err(|_| Erreur::ChampInvalide)?;
        chiffre::chiffrer(&self.derive().1, &[&rang.to_be_bytes(), &octets[debut..fin]].concat())
    }
}

/// Un fichier qui arrive : ses morceaux viennent dans le désordre, et parfois en double.
pub struct FichierQuiArrive {
    fichier: Fichier,
    morceaux: Vec<Option<Vec<u8>>>,
}

impl FichierQuiArrive {
    pub fn nouveau(fichier: Fichier) -> Self {
        let morceaux = vec![None; fichier.nombre_de_morceaux()];
        FichierQuiArrive { fichier, morceaux }
    }

    /// Range un morceau à sa place. Rend le nombre de ceux qui manquent.
    pub fn ajouter(&mut self, morceau: &str) -> Result<usize, Erreur> {
        let clair = chiffre::dechiffrer(&self.fichier.derive().1, morceau)?;
        let (rang, octets) = clair.split_first_chunk::<2>().ok_or(Erreur::Encodage)?;
        let rang = usize::from(u16::from_be_bytes(*rang));
        let place = self.morceaux.get_mut(rang).ok_or(Erreur::Encodage)?;
        let attendus = MORCEAU_DE_FICHIER.min(self.fichier.taille - rang * MORCEAU_DE_FICHIER);
        if octets.len() != attendus {
            return Err(Erreur::Encodage);
        }
        place.get_or_insert_with(|| octets.to_vec());
        Ok(self.manquants())
    }

    pub fn manquants(&self) -> usize {
        self.morceaux.iter().filter(|m| m.is_none()).count()
    }

    /// Les octets du fichier entier, si son empreinte est la bonne.
    pub fn octets(&self) -> Result<Vec<u8>, Erreur> {
        let octets: Vec<u8> = self.morceaux.iter().flatten().flatten().copied().collect();
        if octets.len() != self.fichier.taille || sha256(&[&octets]) != self.fichier.empreinte {
            return Err(Erreur::FichierAbime);
        }
        Ok(octets)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    fn octets(taille: usize) -> Vec<u8> {
        (0..taille).map(|n| (n * 7 + n / 251) as u8).collect()
    }

    #[test]
    fn un_fichier_part_en_morceaux_et_se_recolle() {
        let contenu = octets(2 * MORCEAU_DE_FICHIER + 10);
        let fichier = Fichier::nouveau("certificat.jpg", "image/jpeg", &contenu).unwrap();
        assert_eq!(fichier.nombre_de_morceaux(), 3);
        let recu = Fichier::lire(&fichier.texte()).unwrap();
        assert_eq!(recu, fichier);
        assert!(recu.etiquette().starts_with("opl-fichier-"));
        let mut arrive = FichierQuiArrive::nouveau(recu);
        for (rang, manquants) in [(2, 2), (0, 1), (0, 1), (1, 0)] {
            assert_eq!(arrive.octets(), Err(Erreur::FichierAbime));
            assert_eq!(arrive.ajouter(&fichier.chiffrer_morceau(&contenu, rang).unwrap()), Ok(manquants));
        }
        assert_eq!(arrive.octets().unwrap(), contenu);
    }

    #[test]
    fn un_morceau_tient_dans_un_evenement_des_relais() {
        let contenu = octets(MORCEAU_DE_FICHIER);
        let fichier = Fichier::nouveau("a.pdf", "application/pdf", &contenu).unwrap();
        assert_eq!(fichier.nombre_de_morceaux(), 1);
        let evenement = crate::nostr::evenement(&fichier.etiquette(), 2, &fichier.chiffrer_morceau(&contenu, 0).unwrap(), 1).unwrap();
        assert!(evenement.len() < 61_000, "{} octets", evenement.len());
    }

    #[test]
    fn un_morceau_d_un_autre_fichier_ou_qui_n_a_pas_sa_taille_ne_se_range_pas() {
        let contenu = octets(MORCEAU_DE_FICHIER + 5);
        let fichier = Fichier::nouveau("a.jpg", "image/jpeg", &contenu).unwrap();
        let autre = Fichier::nouveau("a.jpg", "image/jpeg", &contenu).unwrap();
        assert_ne!(fichier.etiquette(), autre.etiquette());
        let mut arrive = FichierQuiArrive::nouveau(fichier.clone());
        assert_eq!(arrive.ajouter(&autre.chiffrer_morceau(&contenu, 0).unwrap()), Err(Erreur::LettreIllisible));
        let forger = |clair: &[u8]| chiffre::chiffrer(&fichier.derive().1, clair).unwrap();
        assert_eq!(arrive.ajouter(&forger(&[0, 2, 9])), Err(Erreur::Encodage));
        assert_eq!(arrive.ajouter(&forger(&[0, 1, 9])), Err(Erreur::Encodage));
        assert_eq!(arrive.ajouter(&forger(&[0])), Err(Erreur::Encodage));
        assert_eq!(arrive.manquants(), 2);
    }

    #[test]
    fn un_contenu_change_ne_passe_pas_pour_le_fichier() {
        let contenu = octets(20);
        let fichier = Fichier::nouveau("a.pdf", "application/pdf", &contenu).unwrap();
        let mut change = contenu.clone();
        change[3] ^= 1;
        let mut arrive = FichierQuiArrive::nouveau(fichier.clone());
        assert_eq!(arrive.ajouter(&fichier.chiffrer_morceau(&change, 0).unwrap()), Ok(0));
        assert_eq!(arrive.octets(), Err(Erreur::FichierAbime));
    }

    #[test]
    fn un_fichier_trop_lourd_vide_ou_mal_nomme_ne_part_pas() {
        assert!(Fichier::nouveau("a.pdf", "application/pdf", &octets(FICHIER_AU_PLUS)).is_ok());
        assert_eq!(Fichier::nouveau("a.pdf", "application/pdf", &octets(FICHIER_AU_PLUS + 1)), Err(Erreur::FichierTropLourd));
        for (nom, sorte, contenu) in [
            ("a.pdf", "application/pdf", &[][..]),
            ("", "application/pdf", &[1]),
            ("a\nb.pdf", "application/pdf", &[1]),
            (&"é".repeat(128), "application/pdf", &[1]),
            ("a.pdf", "pdf", &[1]),
            ("a.pdf", "application/", &[1]),
            ("a.pdf", "text/html; charset=utf-8", &[1]),
        ] {
            assert_eq!(Fichier::nouveau(nom, sorte, contenu), Err(Erreur::ChampInvalide), "{nom} {sorte}");
        }
    }

    #[test]
    fn un_texte_de_fichier_illisible_se_refuse() {
        let fichier = Fichier::nouveau("a.pdf", "application/pdf", &[1]).unwrap();
        let texte = fichier.texte();
        for faux in [texte.replace("OPF1.", "OPF2."), texte.replacen(".1.", ".x.", 1), format!("{texte}.reste"), "OPF1.a.b".into()] {
            assert_eq!(Fichier::lire(&faux), Err(Erreur::Encodage), "{faux}");
        }
        assert_eq!(Fichier::lire(&texte.replacen(".1.", ".1000001.", 1)), Err(Erreur::FichierTropLourd));
        assert!(!format!("{fichier:?}").contains(&b64(&fichier.cle)));
    }
}
