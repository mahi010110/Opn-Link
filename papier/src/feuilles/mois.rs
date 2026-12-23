//! Le mois d'un coup d'œil : une personne par ligne, une demi-journée par colonne.

use std::cmp::Ordering;

use opn_core::{ClePublique, Demi, EtatMembre, EtatPresence, Porte, Voie};

use super::jointes::comment_verifier;
use super::{Lue, duree, est_la, pluriel};
use crate::feuillet::{Feuillet, GRIS, MARGE, Pages};
use crate::horloge::Horloge;
use crate::page::{HAUTEUR, LARGEUR};
use crate::police::Graisse::{Forte, Normale};

const NOMS: f32 = 128.0;
const TOTAUX: [&str; 3] = ["Présences", "Absences", "Durée"];
const TOTAL: f32 = 42.0;
const RANGEE: f32 = 12.5;
const TAILLE: f32 = 8.0;

/// Ce que dit une case. Quand deux groupes ont tenu l'appel la même demi-journée, la plus grande
/// compte : une présence passe devant une absence.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Case {
    PasInscrit,
    Absence,
    Justifiee,
    Notee,
    Presence,
}

impl Case {
    fn de(lue: &Lue<'_>, cle: &ClePublique) -> Case {
        match lue.inscrits.iter().find(|m| m.cle == *cle) {
            None => Case::PasInscrit,
            Some(EtatMembre { presence: EtatPresence::Present { voie: Voie::Notee, .. }, .. }) => Case::Notee,
            Some(m) if est_la(m) => Case::Presence,
            Some(m) if lue.justifiee(m) => Case::Justifiee,
            Some(_) => Case::Absence,
        }
    }

    fn lettre(self) -> &'static str {
        match self {
            Case::PasInscrit => "–",
            Case::Absence => "A",
            Case::Justifiee => "J",
            Case::Notee => "N",
            Case::Presence => "P",
        }
    }
}

/// « Présences de novembre 2026 », et devant une voyelle « d'octobre ».
pub(super) fn titre(lues: &[Lue<'_>]) -> String {
    let mois = lues[0].jour.son_mois();
    let de = if mois.starts_with(['a', 'o']) { "d'" } else { "de " };
    format!("Présences {de}{mois}")
}

pub(super) fn ecrire(
    pages: &mut Pages,
    lues: &[Lue<'_>],
    porte: &Porte,
    h: Horloge<'_>,
    par_nom: &dyn Fn(&EtatMembre, &EtatMembre) -> Ordering,
) {
    let moment = |l: &Lue<'_>| (l.jour, l.feuille.demi());
    let demis: Vec<&[Lue<'_>]> = lues.chunk_by(|a, b| moment(a) == moment(b)).collect();
    // Un nom corrigé en cours de mois s'écrit comme sur la dernière feuille.
    let mut personnes: Vec<&EtatMembre> = Vec::new();
    for m in lues.iter().rev().flat_map(|l| &l.inscrits) {
        if personnes.iter().all(|p| p.cle != m.cle) {
            personnes.push(m);
        }
    }
    personnes.sort_by(|a, b| par_nom(a, b));

    let mut f = Feuillet::nouveau(pages, [HAUTEUR, LARGEUR], format!("{}, {}", porte.nom, lues[0].jour.son_mois()));
    f.paragraphe(18.0, Forte, 0.0, &titre(lues));
    f.paragraphe(10.0, Normale, GRIS, &format!("{}, {}", porte.nom, porte.centre));
    let [premier, dernier] = [&lues[0], &lues[lues.len() - 1]].map(|l| l.jour.en_toutes_lettres());
    let quand = if premier == dernier { format!("le {premier}") } else { format!("du {premier} au {dernier}") };
    // Deux groupes à la même heure ne font qu'un cours.
    let cours: i64 = demis.iter().filter_map(|d| d[0].horaires).map(|(debut, fin)| fin - debut).sum();
    f.paragraphe(10.0, Normale, GRIS, &format!("{}, {} de cours, {quand}.", pluriel(demis.len(), "demi-journée"), duree(cours)));
    f.paragraphe(
        8.5,
        Normale,
        GRIS,
        "P\u{a0}: présence signée. N\u{a0}: présence notée par le formateur, sans signature. A\u{a0}: absence. J\u{a0}: absence justifiée. –\u{a0}: pas dans la classe ce jour-là. m\u{a0}: matin. a\u{a0}: après-midi. Chaque demi-journée a sa page plus loin, avec l'heure de chaque signature.",
    );
    f.y -= 6.0;

    let pas = ((f.largeur() - NOMS - TOTAUX.len() as f32 * TOTAL) / demis.len() as f32).min(20.0);
    let fin = NOMS + pas * demis.len() as f32;
    let milieu = |rang: usize| MARGE + NOMS + pas * (rang as f32 + 0.5);
    let droite = |total: usize| MARGE + fin + TOTAL * (total as f32 + 1.0);
    let entiere = droite(TOTAUX.len() - 1) - MARGE;
    let tete = |f: &mut Feuillet<'_>| {
        f.dessiner(|t, y| {
            t.gris(GRIS);
            for (rang, demi) in demis.iter().enumerate() {
                let (jour, sorte) = moment(&demi[0]);
                let meme_jour = |r: Option<usize>| r.and_then(|r| demis.get(r)).is_some_and(|d| d[0].jour == jour);
                if !meme_jour(rang.checked_sub(1)) {
                    // Le jour s'écrit au-dessus de ses deux demi-journées.
                    let place = milieu(rang) + if meme_jour(Some(rang + 1)) { pas / 2.0 } else { 0.0 };
                    t.au_milieu(place, y - 7.0, 7.0, Normale, &jour.nom()[..2]);
                    t.au_milieu(place, y - 16.0, TAILLE, Forte, &jour.jour.to_string());
                }
                t.au_milieu(milieu(rang), y - 25.0, 7.0, Normale, if sorte == Demi::Matin { "m" } else { "a" });
            }
            for (rang, total) in TOTAUX.into_iter().enumerate() {
                t.a_droite(droite(rang), y - 25.0, 7.0, Normale, total);
            }
        });
        f.y -= 29.0;
        f.filet(entiere);
    };
    tete(&mut f);
    for m in personnes {
        if f.faire_place(RANGEE) {
            tete(&mut f);
        }
        let cases: Vec<Case> = demis.iter().map(|d| d.iter().map(|l| Case::de(l, &m.cle)).max().unwrap_or(Case::PasInscrit)).collect();
        let presences = cases.iter().filter(|c| **c >= Case::Notee).count();
        let absences = cases.iter().filter(|c| matches!(c, Case::Absence | Case::Justifiee)).count();
        let minutes: i64 = demis.iter().filter_map(|d| d.iter().filter_map(|l| minutes_de(l, &m.cle, h)).max()).sum();
        f.dessiner(|t, y| {
            let y = y - RANGEE + 3.5;
            t.gris(0.0);
            t.ligne(MARGE, y, TAILLE, Normale, &raccourci(&format!("{} {}", m.nom, m.prenom), NOMS - 4.0));
            for (rang, case) in cases.iter().enumerate() {
                let ordinaire = matches!(case, Case::Presence | Case::PasInscrit);
                t.gris(if ordinaire { GRIS } else { 0.0 });
                t.au_milieu(milieu(rang), y, TAILLE, if ordinaire { Normale } else { Forte }, case.lettre());
            }
            t.gris(0.0);
            for (rang, total) in [presences.to_string(), absences.to_string(), duree(minutes)].iter().enumerate() {
                t.a_droite(droite(rang), y, TAILLE, Normale, total);
            }
        });
        f.y -= RANGEE;
        f.filet(entiere);
    }
    comment_verifier(&mut f);
    f.finir();
}

fn minutes_de(lue: &Lue<'_>, cle: &ClePublique, h: Horloge<'_>) -> Option<i64> {
    lue.minutes_de(lue.inscrits.iter().find(|m| m.cle == *cle)?, h)
}

/// Un nom coupé où il déborde. Il est en entier sur les pages d'après.
fn raccourci(texte: &str, largeur: f32) -> String {
    let tient = |t: &str| Normale.police().largeur(t, TAILLE) <= largeur;
    if tient(texte) {
        return texte.into();
    }
    let mut court = texte.to_string();
    while !court.is_empty() && !tient(&format!("{court}…")) {
        court.pop();
    }
    format!("{}…", court.trim_end())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_nom_trop_long_se_coupe_et_le_dit() {
        assert_eq!(raccourci("Martin Léa", 124.0), "Martin Léa");
        let court = raccourci("de La Rochefoucauld-Montmorency Marie-Antoinette", 124.0);
        assert!(court.starts_with("de La Rochefoucauld") && court.ends_with('…'), "{court}");
        assert!(Normale.police().largeur(&court, TAILLE) <= 124.0);
    }

    #[test]
    fn une_presence_passe_devant_une_absence() {
        let mut cases = [Case::Presence, Case::Absence, Case::PasInscrit, Case::Notee, Case::Justifiee];
        cases.sort();
        assert_eq!(cases.map(Case::lettre).concat(), "–AJNP");
    }
}
