//! De quoi écrire une page : du texte, des filets, et la trace d'une signature. Les mesures sont en
//! points, comptées depuis le bas à gauche.

use opn_core::{CADRE_DU_DESSIN, Trace};

use crate::brut::Reference;
use crate::ecriture::Ecriture;
use crate::police::{GRAISSES, Graisse, Lettres};

/// Une page A4.
pub const LARGEUR: f32 = 595.28;
pub const HAUTEUR: f32 = 841.89;

/// L'encre d'une signature : un bleu de stylo, qui reste sombre sur une copie en noir et blanc.
const ENCRE: &str = "0.08 0.16 0.45";

/// Un nombre tel qu'un PDF l'écrit, au centième.
fn n(v: f32) -> String {
    let t = format!("{v:.2}");
    t.trim_end_matches('0').trim_end_matches('.').into()
}

/// L'espace entre deux lignes d'un paragraphe, pour une taille de un.
const INTERLIGNE: f32 = 1.4;

/// « 975 993 », sans couper le nombre au bout d'une ligne.
pub fn milliers(n: usize) -> String {
    let chiffres = n.to_string();
    let premier = chiffres.len() % 3;
    let mut t = chiffres[..premier].to_string();
    for (rang, groupe) in chiffres.as_bytes()[premier..].chunks(3).enumerate() {
        if rang > 0 || premier > 0 {
            t.push('\u{a0}');
        }
        t += std::str::from_utf8(groupe).unwrap_or_default();
    }
    t
}

/// La hauteur que prendra un paragraphe.
pub fn hauteur_du_paragraphe(largeur: f32, taille: f32, graisse: Graisse, texte: &str) -> f32 {
    couper(graisse, texte, taille, largeur).len() as f32 * taille * INTERLIGNE
}

pub struct Toile<'l> {
    ops: String,
    lettres: &'l mut Lettres,
}

impl<'l> Toile<'l> {
    pub fn nouvelle(lettres: &'l mut Lettres) -> Self {
        Toile { ops: String::new(), lettres }
    }

    pub fn octets(self) -> Vec<u8> {
        self.ops.into_bytes()
    }

    /// Le gris du texte et des filets qui suivent, de 0 pour le noir à 1.
    pub fn gris(&mut self, gris: f32) {
        self.ops += &format!("{0} g {0} G\n", n(gris));
    }

    pub fn ligne(&mut self, x: f32, y: f32, taille: f32, graisse: Graisse, texte: &str) {
        if texte.is_empty() {
            return;
        }
        let codes = self.lettres.ecrire(graisse, texte);
        self.ops += &format!("BT /F{} {} Tf {} {} Td <{codes}> Tj ET\n", graisse as usize, n(taille), n(x), n(y));
    }

    /// Écrit une ligne qui finit à cette place.
    pub fn a_droite(&mut self, droite: f32, y: f32, taille: f32, graisse: Graisse, texte: &str) {
        self.ligne(droite - graisse.police().largeur(texte, taille), y, taille, graisse, texte);
    }

    pub fn au_milieu(&mut self, milieu: f32, y: f32, taille: f32, graisse: Graisse, texte: &str) {
        self.ligne(milieu - graisse.police().largeur(texte, taille) / 2.0, y, taille, graisse, texte);
    }

    /// Écrit un texte à partir de `haut`, en allant à la ligne dans la largeur donnée. Rend le bas.
    pub fn paragraphe(&mut self, x: f32, haut: f32, largeur: f32, taille: f32, graisse: Graisse, texte: &str) -> f32 {
        let mut y = haut;
        for ligne in couper(graisse, texte, taille, largeur) {
            self.ligne(x, y - taille, taille, graisse, &ligne);
            y -= taille * INTERLIGNE;
        }
        y
    }

    pub fn filet(&mut self, x: f32, y: f32, largeur: f32) {
        self.ops += &format!("0.6 w {} {} m {} {} l S\n", n(x), n(y), n(x + largeur), n(y));
    }

    pub fn cadre(&mut self, [x, y, largeur, hauteur]: [f32; 4]) {
        self.ops += &format!("0.6 w {} {} {} {} re S\n", n(x), n(y), n(largeur), n(hauteur));
    }

    /// La trace telle qu'elle a été faite, le cadre du dessin à l'échelle de celui-ci.
    pub fn trace(&mut self, trace: &Trace, cadre: [f32; 4]) {
        self.trace_depuis(trace, [0.0, 0.0, CADRE_DU_DESSIN.0 as f32, CADRE_DU_DESSIN.1 as f32], cadre);
    }

    /// La trace agrandie, pour remplir une case du document sans la déformer.
    pub fn trace_a_l_aise(&mut self, trace: &Trace, cadre: [f32; 4]) {
        let mut bords = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
        if let Trace::Dessin(traits) = trace {
            for (x, y) in traits.iter().flatten().map(|(x, y)| (*x as f32, *y as f32)) {
                bords = [bords[0].min(x), bords[1].min(y), bords[2].max(x), bords[3].max(y)];
            }
        }
        // Un point ou un trait tout droit n'a pas de surface : on lui en donne une.
        let (milieu_x, milieu_y) = ((bords[0] + bords[2]) / 2.0, (bords[1] + bords[3]) / 2.0);
        let (l, h) = ((bords[2] - bords[0]).max(200.0) / 2.0, (bords[3] - bords[1]).max(100.0) / 2.0);
        self.trace_depuis(trace, [milieu_x - l, milieu_y - h, milieu_x + l, milieu_y + h], cadre);
    }

    fn trace_depuis(&mut self, trace: &Trace, vu: [f32; 4], [x, y, largeur, hauteur]: [f32; 4]) {
        let marge = (hauteur.min(largeur) * 0.08).min(6.0);
        let (utile_l, utile_h) = (largeur - 2.0 * marge, hauteur - 2.0 * marge);
        self.ops += &format!("q {ENCRE} RG {ENCRE} rg\n");
        match trace {
            Trace::Dessin(traits) => {
                let echelle = (utile_l / (vu[2] - vu[0])).min(utile_h / (vu[3] - vu[1]));
                let gauche = x + (largeur - (vu[2] - vu[0]) * echelle) / 2.0;
                let haut = y + (hauteur + (vu[3] - vu[1]) * echelle) / 2.0;
                self.ops += &format!("{} w 1 J 1 j\n", n((largeur * 0.0075).clamp(0.8, 1.8)));
                for trait_ in traits {
                    // Un trait d'un seul point est un point : on y revient, et les bouts ronds le montrent.
                    let points = trait_.iter().chain(trait_.first().filter(|_| trait_.len() == 1));
                    for (rang, (px, py)) in points.enumerate() {
                        let (px, py) = (gauche + (*px as f32 - vu[0]) * echelle, haut - (*py as f32 - vu[1]) * echelle);
                        self.ops += &format!("{} {} {}\n", n(px), n(py), if rang == 0 { "m" } else { "l" });
                    }
                    self.ops += "S\n";
                }
            }
            Trace::NomTape(nom) => {
                let police = Graisse::Normale.police();
                let taille = (utile_l / police.largeur(nom, 1.0)).min(utile_h * 0.6).min(20.0);
                let gauche = x + (largeur - police.largeur(nom, taille)) / 2.0;
                self.ligne(gauche, y + hauteur / 2.0 - taille * 0.35, taille, Graisse::Normale, nom);
            }
        }
        self.ops += "Q\n";
    }
}

/// Coupe un texte en lignes qui tiennent dans la largeur. Un mot trop long se coupe où il déborde.
fn couper(graisse: Graisse, texte: &str, taille: f32, largeur: f32) -> Vec<String> {
    let police = graisse.police();
    let tient = |t: &str| police.largeur(t, taille) <= largeur;
    let mut lignes = vec![String::new()];
    for mot in texte.split(' ') {
        let ligne = lignes.last_mut().expect("il y a toujours une ligne");
        let suite = if ligne.is_empty() { mot.to_string() } else { format!("{ligne} {mot}") };
        if tient(&suite) {
            *ligne = suite;
            continue;
        }
        if !ligne.is_empty() {
            lignes.push(String::new());
        }
        for c in mot.chars() {
            let ligne = lignes.last_mut().expect("il y a toujours une ligne");
            if ligne.is_empty() || tient(&format!("{ligne}{c}")) {
                ligne.push(c);
            } else {
                lignes.push(c.into());
            }
        }
    }
    lignes
}

/// Les polices d'un PDF. Leurs numéros se réservent d'abord, et leurs lettres s'écrivent à la fin,
/// quand on sait lesquelles servent.
pub struct Polices([Reference; 2]);

impl Polices {
    pub fn reserver(e: &mut Ecriture) -> Self {
        Polices(GRAISSES.map(|_| e.numero()))
    }

    /// Ce que cite une page pour les employer.
    pub fn ressources(&self) -> String {
        format!("<< /Font << /F0 {} /F1 {} >> >>", self.0[0], self.0[1])
    }

    pub fn ecrire(self, e: &mut Ecriture, lettres: &Lettres) {
        for graisse in GRAISSES {
            let (police, employes) = (graisse.police(), lettres.de(graisse));
            let fichier = police.taillee(&employes.keys().copied().collect());
            let nom = format!("OPNLNK+{}", police.nom);
            let m = police.mesures();
            let donnees = e.ajouter_un_flux(&format!("/Length1 {}", fichier.len()), &fichier);
            let description = e.ajouter(format!(
                "<< /Type /FontDescriptor /FontName /{nom} /Flags 4 /FontBBox [{} {} {} {}] /ItalicAngle 0 /Ascent {} /Descent {} /CapHeight {} /StemV 80 /FontFile2 {donnees} >>",
                m.cadre[0], m.cadre[1], m.cadre[2], m.cadre[3], m.montante, m.descendante, m.capitales
            ));
            let largeurs: String = employes.keys().map(|g| format!("{g} [{}] ", police.avance(*g))).collect();
            let lettres_seules = e.ajouter(format!(
                "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /{nom} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor {description} /DW 0 /W [{}] /CIDToGIDMap /Identity >>",
                largeurs.trim_end()
            ));
            let sens = e.ajouter_un_flux("", sens_des_glyphes(employes.iter()).as_bytes());
            e.poser(
                self.0[graisse as usize],
                format!("<< /Type /Font /Subtype /Type0 /BaseFont /{nom} /Encoding /Identity-H /DescendantFonts [{lettres_seules}] /ToUnicode {sens} >>"),
            );
        }
    }
}

/// Ce que veut dire chaque glyphe, pour copier le texte, le chercher ou le faire lire à voix haute.
fn sens_des_glyphes<'a>(lettres: impl Iterator<Item = (&'a u16, &'a char)>) -> String {
    let lignes: Vec<String> = lettres
        .map(|(g, c)| {
            let mut codes = [0; 2];
            let codes: String = c.encode_utf16(&mut codes).iter().map(|u| format!("{u:04X}")).collect();
            format!("<{g:04X}> <{codes}>\n")
        })
        .collect();
    // Un bloc a cent lignes au plus.
    let blocs: String = lignes.chunks(100).map(|b| format!("{} beginbfchar\n{}endbfchar\n", b.len(), b.concat())).collect();
    format!(
        "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n{blocs}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_texte_va_a_la_ligne_dans_sa_largeur() {
        let texte = "Reçu par Awa Diallo, mardi 17 novembre 2026 à 9 h 14, heure de Paris.";
        let lignes = couper(Graisse::Normale, texte, 10.0, 120.0);
        assert!(lignes.len() > 2);
        assert_eq!(lignes.join(" "), texte);
        assert!(lignes.iter().all(|l| Graisse::Normale.police().largeur(l, 10.0) <= 120.0));
        let mot = "3881b689cd95c3465fdd0a7ee5278812d12eb30e565860c54f0f1c0a32bbfb09";
        let lignes = couper(Graisse::Normale, mot, 10.0, 120.0);
        assert!(lignes.len() > 1);
        assert_eq!(lignes.concat(), mot);
        assert!(lignes.iter().all(|l| Graisse::Normale.police().largeur(l, 10.0) <= 120.0));
    }

    /// Les points que trace la toile, dans le repère de la page.
    fn points(ops: &str) -> Vec<(f32, f32)> {
        ops.lines()
            .filter(|l| l.ends_with(" m") || l.ends_with(" l"))
            .map(|l| {
                let v: Vec<f32> = l.split(' ').take(2).map(|v| v.parse().unwrap()).collect();
                (v[0], v[1])
            })
            .collect()
    }

    #[test]
    fn un_dessin_reste_dans_sa_case_et_a_l_endroit() {
        let trace = Trace::lire("dessin", "400,100;600,100 500,300").unwrap();
        for a_l_aise in [false, true] {
            let mut lettres = Lettres::default();
            let mut toile = Toile::nouvelle(&mut lettres);
            let cadre = [300.0, 100.0, 220.0, 50.0];
            if a_l_aise {
                toile.trace_a_l_aise(&trace, cadre)
            } else {
                toile.trace(&trace, cadre)
            }
            let p = points(std::str::from_utf8(&toile.octets()).unwrap());
            assert_eq!(p.len(), 4, "le point seul se trace deux fois");
            assert!(p.iter().all(|(x, y)| (300.0..=520.0).contains(x) && (100.0..=150.0).contains(y)), "{p:?}");
            assert!(p[0].1 > p[2].1, "le haut du dessin est en haut");
            assert!(p[0].0 < p[1].0 && ((p[0].0 + p[1].0) / 2.0 - p[2].0).abs() < 0.1);
            assert!((p[1].0 - p[0].0 - (p[0].1 - p[2].1)).abs() < 0.1, "ni étiré ni tassé");
        }
    }

    #[test]
    fn un_point_seul_et_un_nom_tape_tiennent_dans_leur_case() {
        let mut lettres = Lettres::default();
        let mut toile = Toile::nouvelle(&mut lettres);
        toile.trace_a_l_aise(&Trace::lire("dessin", "0,0").unwrap(), [10.0, 10.0, 100.0, 20.0]);
        let p = points(std::str::from_utf8(&toile.octets()).unwrap());
        assert!(p.iter().all(|(x, y)| (*x - 60.0).abs() < 0.1 && (*y - 20.0).abs() < 0.1), "{p:?}");
        let mut toile = Toile::nouvelle(&mut lettres);
        let nom = "Marie-Antoinette de La Rochefoucauld-Montmorency";
        toile.trace_a_l_aise(&Trace::NomTape(nom.into()), [10.0, 10.0, 100.0, 20.0]);
        let ops = String::from_utf8(toile.octets()).unwrap();
        let taille: f32 = ops.split("/F0 ").nth(1).unwrap().split(' ').next().unwrap().parse().unwrap();
        assert!(Graisse::Normale.police().largeur(nom, taille) <= 100.0);
    }
}
