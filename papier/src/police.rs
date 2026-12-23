//! Les polices des PDF : la Public Sans du matériel, en deux graisses. Chaque PDF n'emporte que les
//! lettres qu'il emploie.

use std::collections::{BTreeMap, BTreeSet};

/// Les graisses, dans l'ordre où la page nomme ses polices : `/F0` et `/F1`.
pub const GRAISSES: [Graisse; 2] = [Graisse::Normale, Graisse::Forte];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Graisse {
    Normale,
    Forte,
}

/// Une police TrueType. Les deux fichiers sortent du même outil (`outils/polices.py`) : on y lit les
/// tables sans vérifier ce que l'outil vient d'écrire.
pub struct Police {
    octets: &'static [u8],
    pub nom: &'static str,
}

const NORMALE: Police = Police { octets: include_bytes!("../polices/PublicSans-Regular.ttf"), nom: "PublicSans-Regular" };
const FORTE: Police = Police { octets: include_bytes!("../polices/PublicSans-SemiBold.ttf"), nom: "PublicSans-SemiBold" };

fn u16_a(t: &[u8], i: usize) -> u16 {
    u16::from_be_bytes([t[i], t[i + 1]])
}

fn u32_a(t: &[u8], i: usize) -> usize {
    u32::from_be_bytes([t[i], t[i + 1], t[i + 2], t[i + 3]]) as usize
}

impl Graisse {
    pub fn police(self) -> &'static Police {
        match self {
            Graisse::Normale => &NORMALE,
            Graisse::Forte => &FORTE,
        }
    }
}

/// Ce qu'un PDF dit d'une police, en millièmes de sa taille.
pub struct Mesures {
    pub cadre: [i32; 4],
    pub montante: i32,
    pub descendante: i32,
    pub capitales: i32,
}

impl Police {
    fn table(&self, etiquette: &[u8; 4]) -> &'static [u8] {
        let t = self.octets;
        let nombre = u16_a(t, 4) as usize;
        let place = (0..nombre).map(|n| 12 + 16 * n).find(|i| &t[*i..i + 4] == etiquette);
        place.map(|i| &t[u32_a(t, i + 8)..][..u32_a(t, i + 12)]).unwrap_or_default()
    }

    fn em(&self) -> i32 {
        u16_a(self.table(b"head"), 18) as i32
    }

    fn en_milliemes(&self, valeur: u16) -> i32 {
        (valeur as i16 as i32 * 1000) / self.em()
    }

    /// Le glyphe qui s'écrit pour un caractère : « ? » quand la police ne l'a pas. Sa case vide, le
    /// glyphe 0, est interdite dans un PDF fait pour l'archivage (ISO 19005-3, 6.2.11.8).
    fn glyphe_ecrit(&self, c: char) -> (u16, char) {
        match self.glyphe(c) {
            0 => (self.glyphe('?'), '?'),
            g => (g, c),
        }
    }

    /// Le glyphe d'un caractère, ou 0 quand la police ne l'a pas.
    fn glyphe(&self, c: char) -> u16 {
        let (Ok(code), t) = (u16::try_from(c as u32), self.table(b"cmap")) else { return 0 };
        let format4 = (0..u16_a(t, 2) as usize).map(|n| u32_a(t, 4 + 8 * n + 4)).find(|i| u16_a(t, *i) == 4);
        let Some(t) = format4.map(|i| &t[i..]) else { return 0 };
        let double = u16_a(t, 6) as usize;
        let (fins, debuts) = (14, 16 + double);
        let (ecarts, places) = (debuts + double, debuts + 2 * double);
        let Some(s) = (0..double).step_by(2).find(|s| u16_a(t, fins + s) >= code) else { return 0 };
        let debut = u16_a(t, debuts + s);
        if debut > code {
            return 0;
        }
        let (ecart, place) = (u16_a(t, ecarts + s), u16_a(t, places + s) as usize);
        if place == 0 {
            return code.wrapping_add(ecart);
        }
        match u16_a(t, places + s + place + 2 * (code - debut) as usize) {
            0 => 0,
            g => g.wrapping_add(ecart),
        }
    }

    /// De combien avance un glyphe, en millièmes de la taille du texte.
    pub fn avance(&self, glyphe: u16) -> i32 {
        let derniere = u16_a(self.table(b"hhea"), 34) - 1;
        self.en_milliemes(u16_a(self.table(b"hmtx"), 4 * glyphe.min(derniere) as usize))
    }

    pub fn largeur(&self, texte: &str, taille: f32) -> f32 {
        texte.chars().map(|c| self.avance(self.glyphe_ecrit(c).0)).sum::<i32>() as f32 * taille / 1000.0
    }

    pub fn mesures(&self) -> Mesures {
        let (head, hhea, os2) = (self.table(b"head"), self.table(b"hhea"), self.table(b"OS/2"));
        Mesures {
            cadre: [36, 38, 40, 42].map(|i| self.en_milliemes(u16_a(head, i))),
            montante: self.en_milliemes(u16_a(hhea, 4)),
            descendante: self.en_milliemes(u16_a(hhea, 6)),
            capitales: self.en_milliemes(u16_a(os2, 88)),
        }
    }

    fn contour(&self, glyphe: u16) -> &'static [u8] {
        let loca = self.table(b"loca");
        let place = |g: usize| 2 * u16_a(loca, 2 * g) as usize;
        &self.table(b"glyf")[place(glyphe as usize)..place(glyphe as usize + 1)]
    }

    /// Une lettre accentuée se dessine avec sa lettre et son accent, qu'il faut garder aussi.
    fn avec_leurs_parties(&self, glyphes: &BTreeSet<u16>) -> BTreeSet<u16> {
        let mut tous = BTreeSet::new();
        let mut a_voir: Vec<u16> = glyphes.iter().copied().chain([0]).collect();
        while let Some(g) = a_voir.pop() {
            let contour = self.contour(g);
            if !tous.insert(g) || contour.is_empty() || (u16_a(contour, 0) as i16) >= 0 {
                continue;
            }
            let mut i = 10;
            loop {
                let drapeaux = u16_a(contour, i);
                a_voir.push(u16_a(contour, i + 2));
                i += 4 + if drapeaux & 0x0001 != 0 { 4 } else { 2 };
                i += match drapeaux {
                    d if d & 0x0008 != 0 => 2,
                    d if d & 0x0040 != 0 => 4,
                    d if d & 0x0080 != 0 => 8,
                    _ => 0,
                };
                if drapeaux & 0x0020 == 0 {
                    break;
                }
            }
        }
        tous
    }

    /// Le fichier de la police, sans le dessin des lettres que le PDF n'emploie pas. Les glyphes
    /// gardent leur numéro.
    pub fn taillee(&self, glyphes: &BTreeSet<u16>) -> Vec<u8> {
        let gardes = self.avec_leurs_parties(glyphes);
        let (mut glyf, mut loca) = (Vec::new(), Vec::new());
        for g in 0..u16_a(self.table(b"maxp"), 4) {
            loca.extend_from_slice(&((glyf.len() / 2) as u16).to_be_bytes());
            if gardes.contains(&g) {
                glyf.extend_from_slice(self.contour(g));
            }
        }
        loca.extend_from_slice(&((glyf.len() / 2) as u16).to_be_bytes());
        let mut head = self.table(b"head").to_vec();
        head[8..12].fill(0);
        let tables: [(&[u8; 4], &[u8]); 6] = [
            (b"glyf", &glyf),
            (b"head", &head),
            (b"hhea", self.table(b"hhea")),
            (b"hmtx", self.table(b"hmtx")),
            (b"loca", &loca),
            (b"maxp", self.table(b"maxp")),
        ];
        let mut fichier = Vec::from(0x0001_0000u32.to_be_bytes());
        // Le nombre de tables, puis de quoi les chercher par moitiés : 64, 2 et 32 pour six tables.
        for n in [6u16, 64, 2, 32] {
            fichier.extend_from_slice(&n.to_be_bytes());
        }
        let mut place = 12 + 16 * tables.len();
        for (etiquette, table) in &tables {
            fichier.extend_from_slice(&etiquette[..]);
            for n in [somme(table), place as u32, table.len() as u32] {
                fichier.extend_from_slice(&n.to_be_bytes());
            }
            place += table.len().next_multiple_of(4);
        }
        let mut place_de_head = 0;
        for (etiquette, table) in &tables {
            if *etiquette == b"head" {
                place_de_head = fichier.len();
            }
            fichier.extend_from_slice(table);
            fichier.resize(fichier.len().next_multiple_of(4), 0);
        }
        let ajustement = 0xB1B0_AFBAu32.wrapping_sub(somme(&fichier));
        fichier[place_de_head + 8..place_de_head + 12].copy_from_slice(&ajustement.to_be_bytes());
        fichier
    }
}

fn somme(table: &[u8]) -> u32 {
    table
        .chunks(4)
        .map(|c| {
            let mut mot = [0; 4];
            mot[..c.len()].copy_from_slice(c);
            u32::from_be_bytes(mot)
        })
        .fold(0, u32::wrapping_add)
}

/// Les lettres qu'un PDF emploie, par graisse : ce que chaque glyphe veut dire.
#[derive(Default)]
pub struct Lettres([BTreeMap<u16, char>; 2]);

impl Lettres {
    /// Le texte en numéros de glyphes, comme l'écrit une page.
    pub fn ecrire(&mut self, graisse: Graisse, texte: &str) -> String {
        let (police, lettres) = (graisse.police(), &mut self.0[graisse as usize]);
        texte
            .chars()
            .map(|c| {
                let (g, c) = police.glyphe_ecrit(c);
                lettres.entry(g).or_insert(c);
                format!("{g:04X}")
            })
            .collect()
    }

    pub fn de(&self, graisse: Graisse) -> &BTreeMap<u16, char> {
        &self.0[graisse as usize]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn la_police_a_les_accents_des_noms() {
        for graisse in GRAISSES {
            let police = graisse.police();
            for c in "Léa Zoé Loïc Çelik Ngọc Łukasz Škoda Đorđe Ğül Øyvind Þór ’«»…€œŒÿŸ–\u{a0}".chars() {
                assert_ne!(police.glyphe(c), 0, "{} n'a pas {c}", police.nom);
            }
            assert_eq!((police.glyphe('ω'), police.glyphe('李'), police.glyphe('😀')), (0, 0, 0));
        }
    }

    #[test]
    fn un_texte_a_sa_largeur() {
        let police = Graisse::Normale.police();
        let seule = police.largeur("a", 10.0);
        assert!(seule > 3.0 && seule < 8.0, "{seule}");
        assert!((police.largeur("aa", 10.0) - 2.0 * seule).abs() < 0.001);
        assert!(police.largeur("i", 10.0) < police.largeur("m", 10.0));
        assert!(Graisse::Forte.police().largeur("Signature", 10.0) > police.largeur("Signature", 10.0));
    }

    #[test]
    fn la_police_taillee_garde_les_lettres_et_leurs_accents() {
        let police = Graisse::Normale.police();
        let (e, aigu) = (police.glyphe('e'), police.glyphe('é'));
        let taillee: &'static [u8] = Box::leak(police.taillee(&BTreeSet::from([aigu])).into_boxed_slice());
        assert!(taillee.len() < 6_000, "{}", taillee.len());
        assert_eq!(somme(taillee), 0xB1B0_AFBA);
        let relue = Police { octets: taillee, nom: "essai" };
        for g in police.avec_leurs_parties(&BTreeSet::from([aigu])) {
            assert_eq!(relue.contour(g), police.contour(g));
        }
        assert!(!relue.contour(e).is_empty(), "é se dessine avec e");
        assert!(relue.contour(police.glyphe('w')).is_empty());
        assert_eq!(relue.avance(aigu), police.avance(aigu));
    }

    #[test]
    fn les_lettres_se_souviennent_de_ce_qu_elles_veulent_dire() {
        let mut lettres = Lettres::default();
        assert_eq!(lettres.ecrire(Graisse::Forte, "ée").len(), 8);
        assert_eq!(lettres.ecrire(Graisse::Forte, "李"), lettres.ecrire(Graisse::Forte, "?"));
        let forte: Vec<char> = lettres.de(Graisse::Forte).values().copied().collect();
        assert_eq!(forte.len(), 3);
        assert!(forte.contains(&'é') && forte.contains(&'?'));
        assert_eq!(Graisse::Forte.police().largeur("李", 10.0), Graisse::Forte.police().largeur("?", 10.0));
        assert!(lettres.de(Graisse::Normale).is_empty());
    }
}
