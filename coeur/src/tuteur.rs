//! Ce que voit un tuteur : les présences et les absences de son apprenti, sur une page ouverte
//! depuis un mail. Les responsables tirent une clé pour chaque apprenti suivi, et se la partagent.
//! Le lien du mail est l'empreinte de la clé publique : celui qui l'a peut lire, et seuls les
//! responsables, qui ont la clé secrète, peuvent écrire. Un apprenti qui aurait le lien ne
//! pourrait pas s'inventer une présence.

use p256::PublicKey;
use p256::ecdsa::SigningKey;

use crate::appel::Demi;
use crate::chiffre;
use crate::cles::{ClePublique, signer_avec};
use crate::encodage::{a_signer, avec_signature, b64, date, de_b64, hex, lire_signe, sha256};
use crate::erreur::Erreur;
use crate::hasard;

const FORMAT: &str = "opn-link·tuteur·v1";
/// La version 2 dit aussi ce que le formateur a corrigé après la clôture.
const AVEC_CORRECTIONS: &str = "opn-link·tuteur·v2";
const SANS_ADRESSE: &str = "-";
const ARRETE: &str = "fini";

/// La clé secrète d'un lien : elle signe ce que lit le tuteur d'un seul apprenti.
#[derive(Clone)]
pub struct CleDuTuteur(SigningKey);

impl CleDuTuteur {
    pub fn nouvelle() -> Result<Self, Erreur> {
        loop {
            if let Ok(cle) = Self::depuis_octets(&hasard::octets::<32>()?) {
                return Ok(cle);
            }
        }
    }

    pub fn depuis_octets(octets: &[u8]) -> Result<Self, Erreur> {
        SigningKey::from_slice(octets).map(CleDuTuteur).map_err(|_| Erreur::CleInvalide)
    }

    pub fn texte(&self) -> String {
        b64(&self.0.to_bytes())
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        Self::depuis_octets(&de_b64(texte)?)
    }

    fn publique(&self) -> ClePublique {
        ClePublique(PublicKey::from(self.0.verifying_key()))
    }

    pub fn lien(&self) -> LienDuTuteur {
        LienDuTuteur::de(&self.publique())
    }
}

/// Ce que porte l'adresse que reçoit le tuteur, en 22 caractères : un lien court n'est pas coupé
/// par une messagerie.
#[derive(Clone, PartialEq, Eq)]
pub struct LienDuTuteur([u8; 16]);

// Le lien ouvre la page : il ne s'écrit jamais dans un message de débogage.
impl core::fmt::Debug for LienDuTuteur {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        f.write_str("LienDuTuteur(…)")
    }
}

impl LienDuTuteur {
    fn de(cle: &ClePublique) -> Self {
        let mut debut = [0u8; 16];
        debut.copy_from_slice(&sha256(&[FORMAT.as_bytes(), &cle.0.to_sec1_bytes()])[..16]);
        LienDuTuteur(debut)
    }

    pub fn texte(&self) -> String {
        b64(&self.0)
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        Ok(LienDuTuteur(de_b64(texte)?.try_into().map_err(|_| Erreur::Encodage)?))
    }

    fn derive(&self) -> ([u8; 16], [u8; 32]) {
        chiffre::deriver(&self.0, FORMAT, "tuteur")
    }

    /// L'étiquette que voient les relais.
    pub fn etiquette(&self) -> String {
        format!("opl-tuteur-{}", hex(&self.derive().0))
    }

    pub fn chiffrer(&self, texte: &[u8]) -> Result<String, Erreur> {
        chiffre::chiffrer(&self.derive().1, texte)
    }

    pub fn dechiffrer(&self, texte: &str) -> Result<Vec<u8>, Erreur> {
        chiffre::dechiffrer(&self.derive().1, texte)
    }
}

/// Ce qu'une feuille close dit d'une demi-journée. Le motif d'une absence n'y est jamais.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EtatDeLaCase {
    /// L'heure de la présence.
    Presente(u64),
    /// Le formateur a noté la présence après la clôture. Personne ne l'a signée : elle n'a pas d'heure.
    Notee,
    Absente,
    Justifiee,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Case {
    pub date: String,
    pub demi: Demi,
    pub etat: EtatDeLaCase,
    /// Combien de corrections ont été lues avant d'écrire cette case. Chaque responsable publie son texte,
    /// et celui qui en a lu le plus est à jour.
    pub corrections: u32,
}

impl Case {
    /// `2026-11-17 matin absent`, `justifiee`, ou l'heure de la présence. Après une correction,
    /// `2026-11-17 matin notee 1`.
    pub fn texte(&self) -> Result<String, Erreur> {
        let etat = match self.etat {
            EtatDeLaCase::Presente(heure) => heure.to_string(),
            EtatDeLaCase::Notee => "notee".into(),
            EtatDeLaCase::Absente => "absent".into(),
            EtatDeLaCase::Justifiee => "justifiee".into(),
        };
        let corrections = match (self.corrections, self.etat) {
            // Seule une correction note une présence.
            (0, EtatDeLaCase::Notee) => return Err(Erreur::ChampInvalide),
            (0, _) => String::new(),
            (n, _) => format!(" {n}"),
        };
        Ok(format!("{} {} {etat}{corrections}", date(&self.date)?, self.demi.texte()))
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        let mots: Vec<&str> = texte.split(' ').collect();
        let (jour, demi, etat, corrections) = match mots[..] {
            [jour, demi, etat] => (jour, demi, etat, 0),
            [jour, demi, etat, n] => (jour, demi, etat, n.parse().map_err(|_| Erreur::Encodage)?),
            _ => return Err(Erreur::Encodage),
        };
        let etat = match etat {
            "notee" => EtatDeLaCase::Notee,
            "absent" => EtatDeLaCase::Absente,
            "justifiee" => EtatDeLaCase::Justifiee,
            heure => EtatDeLaCase::Presente(heure.parse().map_err(|_| Erreur::Encodage)?),
        };
        let case = Case { date: date(jour)?.into(), demi: Demi::lire(demi)?, etat, corrections };
        // Une case n'a qu'une écriture : sans correction, le nombre ne s'écrit pas.
        if case.texte().is_ok_and(|t| t == texte) { Ok(case) } else { Err(Erreur::Encodage) }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Partage {
    /// Ce que disent les feuilles closes depuis un jour. Avant lui, elles ne disent rien.
    EnCours { depuis: String, cases: Vec<Case> },
    /// Les responsables ne montrent plus rien ici.
    Arrete,
}

impl Partage {
    fn format(&self) -> &'static str {
        match self {
            Partage::EnCours { cases, .. } if cases.iter().any(|c| c.corrections > 0) => AVEC_CORRECTIONS,
            _ => FORMAT,
        }
    }
}

/// Ce que lit le tuteur d'un apprenti, signé par la clé du lien. Chaque responsable y met les
/// feuilles qu'il a : la page les rassemble.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PourLeTuteur {
    pub prenom: String,
    pub nom: String,
    pub classe: String,
    pub centre: String,
    /// Le mail où écrire au centre, si un responsable l'a donné.
    pub adresse: Option<String>,
    pub quand: u64,
    pub partage: Partage,
}

impl PourLeTuteur {
    pub fn signer(&self, cle: &CleDuTuteur) -> Result<String, Erreur> {
        if self.adresse.as_ref().is_some_and(|a| !a.contains('@')) {
            return Err(Erreur::ChampInvalide);
        }
        let (depuis, cases) = match &self.partage {
            Partage::EnCours { depuis, cases } => (date(depuis)?, cases.iter().map(Case::texte).collect::<Result<Vec<_>, Erreur>>()?),
            Partage::Arrete => (ARRETE, vec![]),
        };
        let (publique, quand, adresse) = (cle.publique().texte(), self.quand.to_string(), self.adresse.as_deref().unwrap_or(SANS_ADRESSE));
        let mut champs = vec![&*publique, &self.prenom, &self.nom, &self.classe, &self.centre, adresse, &quand, depuis];
        champs.extend(cases.iter().map(String::as_str));
        let octets = a_signer(self.partage.format(), &champs)?;
        let signature = signer_avec(&cle.0, &octets);
        avec_signature(octets, &signature)
    }

    /// Relit ce qui passe sous un lien, et vérifie que la clé de ce lien l'a signé.
    pub fn lire(lien: &LienDuTuteur, texte: &str) -> Result<Self, Erreur> {
        let format = if texte.starts_with(AVEC_CORRECTIONS) { AVEC_CORRECTIONS } else { FORMAT };
        let (champs, signature, signe) = lire_signe(texte, format)?;
        let [cle, prenom, nom, classe, centre, adresse, quand, depuis, ref cases @ ..] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        let cle = ClePublique::lire(cle)?;
        if LienDuTuteur::de(&cle) != *lien {
            return Err(Erreur::PasLeFormateur);
        }
        cle.verifier(signe.as_bytes(), &signature)?;
        let partage = if depuis == ARRETE && cases.is_empty() {
            Partage::Arrete
        } else {
            Partage::EnCours { depuis: date(depuis)?.into(), cases: cases.iter().map(|c| Case::lire(c)).collect::<Result<_, Erreur>>()? }
        };
        if partage.format() != format {
            return Err(Erreur::Encodage);
        }
        Ok(PourLeTuteur {
            prenom: prenom.into(),
            nom: nom.into(),
            classe: classe.into(),
            centre: centre.into(),
            adresse: (adresse != SANS_ADRESSE).then(|| adresse.into()),
            quand: quand.parse().map_err(|_| Erreur::Encodage)?,
            partage,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    fn case(date: &str, demi: Demi, etat: EtatDeLaCase) -> Case {
        Case { date: date.into(), demi, etat, corrections: 0 }
    }

    fn karim(partage: Partage) -> PourLeTuteur {
        PourLeTuteur {
            prenom: "Karim".into(),
            nom: "Benali".into(),
            classe: "CAP Mécanique 1".into(),
            centre: "Centre Exemple".into(),
            adresse: Some("contact@centre-exemple.fr".into()),
            quand: 9,
            partage,
        }
    }

    fn sa_semaine() -> Partage {
        Partage::EnCours {
            depuis: "2026-11-02".into(),
            cases: vec![
                case("2026-11-16", Demi::Matin, EtatDeLaCase::Presente(7)),
                case("2026-11-16", Demi::ApresMidi, EtatDeLaCase::Justifiee),
                case("2026-11-17", Demi::Matin, EtatDeLaCase::Absente),
            ],
        }
    }

    #[test]
    fn le_tuteur_lit_avec_son_lien_ce_que_signent_les_responsables() {
        let cle = CleDuTuteur::nouvelle().unwrap();
        let chez_un_autre_responsable = CleDuTuteur::lire(&cle.texte()).unwrap();
        let lien = LienDuTuteur::lire(&cle.lien().texte()).unwrap();
        assert_eq!(lien, chez_un_autre_responsable.lien());
        assert_eq!(lien.texte().len(), 22);
        assert!(lien.etiquette().starts_with("opl-tuteur-"));

        let ecrit = karim(sa_semaine());
        let sur_les_relais = lien.chiffrer(ecrit.signer(&cle).unwrap().as_bytes()).unwrap();
        let texte = String::from_utf8(lien.dechiffrer(&sur_les_relais).unwrap()).unwrap();
        assert_eq!(PourLeTuteur::lire(&lien, &texte).unwrap(), ecrit);

        let autre = CleDuTuteur::nouvelle().unwrap().lien();
        assert_ne!(autre.etiquette(), lien.etiquette());
        assert_eq!(autre.dechiffrer(&sur_les_relais), Err(Erreur::LettreIllisible));
        assert_eq!(PourLeTuteur::lire(&autre, &texte), Err(Erreur::PasLeFormateur));
    }

    #[test]
    fn celui_qui_a_le_lien_ne_peut_pas_s_inventer_une_presence() {
        let cle = CleDuTuteur::nouvelle().unwrap();
        let texte = karim(sa_semaine()).signer(&cle).unwrap();
        let present = texte.replace("2026-11-17 matin absent", "2026-11-17 matin 8");
        assert_eq!(PourLeTuteur::lire(&cle.lien(), &present), Err(Erreur::SignatureInvalide));

        let la_sienne = CleDuTuteur::nouvelle().unwrap();
        let signe_par_lui = karim(sa_semaine()).signer(&la_sienne).unwrap();
        assert_eq!(PourLeTuteur::lire(&cle.lien(), &signe_par_lui), Err(Erreur::PasLeFormateur));
        let usurpe = signe_par_lui.replace(&la_sienne.publique().texte(), &cle.publique().texte());
        assert_eq!(PourLeTuteur::lire(&cle.lien(), &usurpe), Err(Erreur::SignatureInvalide));
    }

    #[test]
    fn une_correction_prend_la_version_2() {
        let cle = CleDuTuteur::nouvelle().unwrap();
        let signer = |partage| karim(partage).signer(&cle).unwrap();
        for (etat, dit) in [
            (EtatDeLaCase::Notee, "2026-11-17 matin notee 1"),
            (EtatDeLaCase::Absente, "2026-11-17 matin absent 1"),
            (EtatDeLaCase::Justifiee, "2026-11-17 matin justifiee 1"),
            (EtatDeLaCase::Presente(8), "2026-11-17 matin 8 1"),
        ] {
            let corrigee = Case { corrections: 1, ..case("2026-11-17", Demi::Matin, etat) };
            let cases = vec![case("2026-11-16", Demi::Matin, EtatDeLaCase::Presente(7)), corrigee];
            let partage = Partage::EnCours { depuis: "2026-11-02".into(), cases };
            let texte = signer(partage.clone());
            assert!(texte.starts_with("opn-link·tuteur·v2\n") && texte.contains(&format!("\n{dit}\n")), "{texte}");
            assert_eq!(PourLeTuteur::lire(&cle.lien(), &texte).unwrap(), karim(partage));
        }
        for sans in [sa_semaine(), Partage::Arrete] {
            assert!(signer(sans).starts_with("opn-link·tuteur·v1\n"));
        }
        // Une version ne se fait pas passer pour l'autre.
        let publique = cle.publique().texte();
        for (format, dit) in [(FORMAT, "2026-11-17 matin absent 1"), (AVEC_CORRECTIONS, "2026-11-17 matin absent")] {
            let octets = a_signer(format, &[&publique, "Karim", "Benali", "CAP", "Centre", "-", "9", "2026-11-02", dit]).unwrap();
            let signature = signer_avec(&cle.0, &octets);
            let texte = avec_signature(octets, &signature).unwrap();
            assert_eq!(PourLeTuteur::lire(&cle.lien(), &texte), Err(Erreur::Encodage));
        }
        let sans_correction =
            Partage::EnCours { depuis: "2026-11-02".into(), cases: vec![case("2026-11-17", Demi::Matin, EtatDeLaCase::Notee)] };
        assert_eq!(karim(sans_correction).signer(&cle), Err(Erreur::ChampInvalide));
    }

    #[test]
    fn un_partage_arrete_ne_dit_plus_rien_des_presences() {
        let cle = CleDuTuteur::nouvelle().unwrap();
        let arrete = karim(Partage::Arrete).signer(&cle).unwrap();
        assert_eq!(PourLeTuteur::lire(&cle.lien(), &arrete).unwrap(), karim(Partage::Arrete));
        assert!(!arrete.contains("matin"));

        let publique = cle.publique().texte();
        let champs = [&publique, "Karim", "Benali", "CAP Mécanique 1", "Centre Exemple", "-", "9", "fini", "2026-11-17 matin absent"];
        let octets = a_signer(FORMAT, &champs).unwrap();
        let signature = signer_avec(&cle.0, &octets);
        let bavard = avec_signature(octets, &signature).unwrap();
        assert_eq!(PourLeTuteur::lire(&cle.lien(), &bavard), Err(Erreur::ChampInvalide));
    }

    #[test]
    fn une_adresse_ou_une_case_mal_ecrite_est_refusee() {
        let cle = CleDuTuteur::nouvelle().unwrap();
        let sans_adresse = PourLeTuteur { adresse: None, ..karim(sa_semaine()) };
        assert_eq!(PourLeTuteur::lire(&cle.lien(), &sans_adresse.signer(&cle).unwrap()).unwrap(), sans_adresse);
        assert_eq!(PourLeTuteur { adresse: Some("-".into()), ..sans_adresse }.signer(&cle), Err(Erreur::ChampInvalide));

        for mauvaise in [
            "2026-11-17 matin",
            "2026-11-17 matin maladie",
            "2026-11-17 soir absent",
            "17/11/2026 matin absent",
            "2026-11-17 matin notee",
            "2026-11-17 matin absent 0",
            "2026-11-17 matin absent 01",
            "2026-11-17 matin absent un",
            "2026-11-17 matin absent 1 1",
        ] {
            assert!(Case::lire(mauvaise).is_err(), "{mauvaise}");
        }
        assert!(CleDuTuteur::lire(&b64(&[0u8; 32])).is_err());
        assert!(LienDuTuteur::lire(&b64(&[1u8; 15])).is_err());
    }
}
