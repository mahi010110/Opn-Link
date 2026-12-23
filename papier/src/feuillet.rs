//! Des pages qui se suivent : un texte passe à la suivante quand il n'y a plus de place. Les pieds
//! s'écrivent à la fin, quand on sait combien il y a de pages.

use crate::brut::Reference;
use crate::ecriture::Ecriture;
use crate::page::{Polices, Toile, hauteur_du_paragraphe};
use crate::police::Graisse::{self, Normale};
use crate::police::Lettres;

pub const MARGE: f32 = 42.5;
/// Le bas de ce qui s'écrit, au-dessus du pied.
const BAS: f32 = 48.0;
const PIED: f32 = 28.0;
pub const GRIS: f32 = 0.35;
const FILET: f32 = 0.75;

struct Page {
    largeur: f32,
    hauteur: f32,
    ops: Vec<u8>,
    /// Ce que dit son pied, à gauche. À droite, il y a son numéro.
    pied: String,
}

#[derive(Default)]
pub struct Pages {
    ecrites: Vec<Page>,
    pub lettres: Lettres,
}

impl Pages {
    pub fn combien(&self) -> usize {
        self.ecrites.len()
    }

    /// Écrit les pages sous `arbre`. Le sceau tient à la première.
    pub fn ecrire(mut self, e: &mut Ecriture, polices: Polices, arbre: Reference, sceau: Reference) -> Vec<Reference> {
        let combien = self.combien();
        let mut toutes = Vec::new();
        for (rang, page) in self.ecrites.into_iter().enumerate() {
            let mut toile = Toile::nouvelle(&mut self.lettres);
            toile.gris(GRIS);
            toile.ligne(MARGE, PIED, 8.0, Normale, &page.pied);
            toile.a_droite(page.largeur - MARGE, PIED, 8.0, Normale, &format!("Page {} sur {combien}", rang + 1));
            let contenu = e.ajouter_un_flux("", &[page.ops, toile.octets()].concat());
            let sceau = if rang == 0 { format!(" /Annots [{sceau}]") } else { String::new() };
            toutes.push(e.ajouter(format!(
                "<< /Type /Page /Parent {arbre} /MediaBox [0 0 {} {}] /Resources {} /Contents {contenu}{sceau} >>",
                page.largeur,
                page.hauteur,
                polices.ressources()
            )));
        }
        polices.ecrire(e, &self.lettres);
        let enfants: Vec<String> = toutes.iter().map(Reference::to_string).collect();
        e.poser(arbre, format!("<< /Type /Pages /Kids [{}] /Count {combien} >>", enfants.join(" ")));
        toutes
    }
}

/// La page qui s'écrit, du haut vers le bas.
pub struct Feuillet<'p> {
    pages: &'p mut Pages,
    page: Page,
    /// Le bas de ce qui est déjà écrit.
    pub y: f32,
}

impl<'p> Feuillet<'p> {
    pub fn nouveau(pages: &'p mut Pages, [largeur, hauteur]: [f32; 2], pied: String) -> Self {
        Feuillet { pages, page: Page { largeur, hauteur, ops: Vec::new(), pied }, y: hauteur - MARGE }
    }

    /// La largeur entre les marges.
    pub fn largeur(&self) -> f32 {
        self.page.largeur - 2.0 * MARGE
    }

    /// Dessine à la hauteur où on en est, sans descendre.
    pub fn dessiner<T>(&mut self, dessin: impl FnOnce(&mut Toile<'_>, f32) -> T) -> T {
        let mut toile = Toile::nouvelle(&mut self.pages.lettres);
        let rendu = dessin(&mut toile, self.y);
        self.page.ops.extend(toile.octets());
        rendu
    }

    pub fn paragraphe(&mut self, taille: f32, graisse: Graisse, gris: f32, texte: &str) {
        let largeur = self.largeur();
        self.y = self.dessiner(|t, y| {
            t.gris(gris);
            t.paragraphe(MARGE, y, largeur, taille, graisse, texte)
        });
    }

    /// Un titre gris, et ce qu'il annonce, sur la même page.
    pub fn bloc(&mut self, titre: &str, lignes: &[String]) {
        const TAILLE: f32 = 9.0;
        let hauteur = |t: &str| hauteur_du_paragraphe(self.largeur(), TAILLE, Normale, t);
        if !self.faire_place(hauteur(titre) + lignes.iter().map(|l| hauteur(l)).sum::<f32>() + 5.0) {
            self.y -= 5.0;
        }
        self.paragraphe(8.5, Normale, GRIS, titre);
        for ligne in lignes {
            self.paragraphe(TAILLE, Normale, 0.0, ligne);
        }
    }

    pub fn filet(&mut self, largeur: f32) {
        self.dessiner(|t, y| {
            t.gris(FILET);
            t.filet(MARGE, y, largeur);
        });
    }

    /// Garde cette hauteur pour la suite, sur une page neuve si celle-ci n'en a plus assez : elle rend
    /// alors `true`.
    pub fn faire_place(&mut self, hauteur: f32) -> bool {
        if self.y - hauteur >= BAS {
            return false;
        }
        self.finir_la_page();
        self.y = self.page.hauteur - MARGE;
        true
    }

    fn finir_la_page(&mut self) {
        let ops = std::mem::take(&mut self.page.ops);
        self.pages.ecrites.push(Page { ops, pied: self.page.pied.clone(), ..self.page });
    }

    pub fn finir(mut self) {
        self.finir_la_page();
    }
}
