//! Les dates et les heures, comme une page les écrit. Le navigateur connaît le fuseau de l'appareil :
//! c'est tout ce qu'on lui demande.

const JOURS: [&str; 7] = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MOIS: [&str; 12] =
    ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

const MINUTES_PAR_JOUR: i64 = 1_440;

/// Un jour du calendrier.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Jour {
    pub annee: i64,
    pub mois: i64,
    pub jour: i64,
}

impl Jour {
    /// Du nombre de jours depuis 1970 à la date, sans table ni boucle (Howard Hinnant, « civil_from_days »).
    pub fn depuis_1970(jours: i64) -> Self {
        let z = jours + 719_468;
        let ere = z.div_euclid(146_097);
        let jour_de_l_ere = z.rem_euclid(146_097);
        let an = (jour_de_l_ere - jour_de_l_ere / 1_460 + jour_de_l_ere / 36_524 - jour_de_l_ere / 146_096) / 365;
        let jour_de_l_an = jour_de_l_ere - (365 * an + an / 4 - an / 100);
        let m = (5 * jour_de_l_an + 2) / 153;
        let mois = if m < 10 { m + 3 } else { m - 9 };
        Jour { annee: an + ere * 400 + i64::from(mois <= 2), mois, jour: jour_de_l_an - (153 * m + 2) / 5 + 1 }
    }

    /// L'inverse (« days_from_civil »).
    fn jours_depuis_1970(self) -> i64 {
        let annee = self.annee - i64::from(self.mois <= 2);
        let an = annee.rem_euclid(400);
        let jour_de_l_an = (153 * ((self.mois + 9) % 12) + 2) / 5 + self.jour - 1;
        annee.div_euclid(400) * 146_097 + an * 365 + an / 4 - an / 100 + jour_de_l_an - 719_468
    }

    /// Lit `2026-11-17`.
    pub fn lire(texte: &str) -> Option<Self> {
        let [annee, mois, jour] = texte.split('-').map(|n| n.parse().ok()).collect::<Option<Vec<i64>>>()?[..] else { return None };
        let lu = Jour { annee, mois, jour };
        (Self::depuis_1970(lu.jours_depuis_1970()) == lu).then_some(lu)
    }

    /// Le nom du jour : « mardi ».
    pub fn nom(self) -> &'static str {
        JOURS[(self.jours_depuis_1970() + 3).rem_euclid(7) as usize]
    }

    /// « mardi 17 novembre 2026 »
    pub fn en_toutes_lettres(self) -> String {
        let premier = if self.jour == 1 { "er" } else { "" };
        format!("{} {}{premier} {}", self.nom(), self.jour, self.son_mois())
    }

    /// « novembre 2026 »
    pub fn son_mois(self) -> String {
        format!("{} {}", MOIS[(self.mois - 1) as usize], self.annee)
    }
}

/// Des minutes depuis minuit : « 9 h 14 », « 9 h » à l'heure pile.
pub fn heure_ronde(minutes: i64) -> String {
    match (minutes / 60, minutes % 60) {
        (h, 0) => format!("{h}\u{a0}h"),
        (h, m) => format!("{h}\u{a0}h\u{a0}{m:02}"),
    }
}

/// L'heure de l'appareil qui fabrique le PDF.
#[derive(Clone, Copy)]
pub struct Horloge<'a> {
    /// De combien de minutes son fuseau avance sur le temps universel à cet instant, et son nom :
    /// « heure de Paris ».
    pub fuseau: &'a dyn Fn(u64) -> (i64, String),
}

impl Horloge<'_> {
    fn minutes_depuis_1970(&self, quand: u64) -> i64 {
        (quand / 60_000) as i64 + (self.fuseau)(quand).0
    }

    pub fn jour(&self, quand: u64) -> Jour {
        Jour::depuis_1970(self.minutes_depuis_1970(quand).div_euclid(MINUTES_PAR_JOUR))
    }

    /// Les minutes depuis minuit.
    pub fn minutes(&self, quand: u64) -> i64 {
        self.minutes_depuis_1970(quand).rem_euclid(MINUTES_PAR_JOUR)
    }

    /// « 9 h 14 », et « 9 h 00 » à l'heure pile.
    pub fn heure(&self, quand: u64) -> String {
        let minutes = self.minutes(quand);
        format!("{}\u{a0}h\u{a0}{:02}", minutes / 60, minutes % 60)
    }

    /// « 9 h 14 min 05 s »
    pub fn seconde(&self, quand: u64) -> String {
        format!("{}\u{a0}min\u{a0}{:02}\u{a0}s", self.heure(quand), quand / 1000 % 60)
    }

    /// « mardi 17 novembre 2026 à 9 h 14, heure de Paris »
    pub fn instant(&self, quand: u64) -> String {
        format!("{} à {}, {}", self.jour(quand).en_toutes_lettres(), self.heure(quand), (self.fuseau)(quand).1)
    }
}

/// Un instant en temps universel : `2026-11-17T08:14:05Z`.
pub fn en_temps_universel(quand: u64) -> String {
    let (j, s) = (Jour::depuis_1970((quand / 86_400_000) as i64), quand / 1000 % 86_400);
    format!("{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z", j.annee, j.mois, j.jour, s / 3600, s / 60 % 60, s % 60)
}

/// Le même, comme l'écrit un PDF : `D:20261117081405Z`.
pub fn pour_un_pdf(quand: u64) -> String {
    format!("D:{}", en_temps_universel(quand).replace(['-', ':', 'T'], ""))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_jour_se_lit_et_dit_son_nom() {
        let lu = |t: &str| Jour::lire(t).map(Jour::en_toutes_lettres);
        assert_eq!(lu("2026-11-17").as_deref(), Some("mardi 17 novembre 2026"));
        assert_eq!(lu("2024-02-29").as_deref(), Some("jeudi 29 février 2024"));
        assert_eq!(lu("2027-01-01").as_deref(), Some("vendredi 1er janvier 2027"));
        assert_eq!(lu("1970-01-01").as_deref(), Some("jeudi 1er janvier 1970"));
        for faux in ["2026-02-30", "2026-13-01", "2026-00-10", "2026-11", "2026-11-17-1", "mardi", ""] {
            assert_eq!(lu(faux), None, "{faux}");
        }
        assert_eq!(Jour::lire("2026-08-31").unwrap().son_mois(), "août 2026");
    }

    #[test]
    fn chaque_jour_de_quatre_siecles_revient_a_sa_place() {
        for jours in -40_000..110_000 {
            let j = Jour::depuis_1970(jours);
            assert_eq!(j.jours_depuis_1970(), jours);
            assert!(j < Jour::depuis_1970(jours + 1));
        }
    }

    #[test]
    fn le_temps_universel_suit_le_calendrier() {
        assert_eq!(en_temps_universel(1_794_903_245_000), "2026-11-17T08:14:05Z");
        assert_eq!(pour_un_pdf(0), "D:19700101000000Z");
        assert_eq!(pour_un_pdf(1_709_251_199_000), "D:20240229235959Z");
        assert_eq!(pour_un_pdf(1_709_251_200_000), "D:20240301000000Z");
    }

    #[test]
    fn une_heure_suit_son_fuseau() {
        // Le 17 novembre 2026, à 8 h 14 min 05 s en temps universel.
        let t = 1_794_903_245_000;
        let paris = Horloge { fuseau: &|_| (60, "heure de Paris".into()) };
        assert_eq!(paris.instant(t), "mardi 17 novembre 2026 à 9\u{a0}h\u{a0}14, heure de Paris");
        assert_eq!((paris.seconde(t).as_str(), paris.minutes(t)), ("9\u{a0}h\u{a0}14\u{a0}min\u{a0}05\u{a0}s", 554));
        // Aux Marquises, il est encore lundi soir.
        let marquises = Horloge { fuseau: &|_| (-570, "heure des îles Marquises".into()) };
        assert_eq!(marquises.instant(t), "lundi 16 novembre 2026 à 22\u{a0}h\u{a0}44, heure des îles Marquises");
        assert_eq!((heure_ronde(540), heure_ronde(750)), ("9\u{a0}h".into(), "12\u{a0}h\u{a0}30".into()));
    }
}
