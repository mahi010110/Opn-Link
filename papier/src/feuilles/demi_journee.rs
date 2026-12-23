//! La page d'une demi-journée : une ligne par personne, puis ce qui prouve la feuille.

use opn_core::{Correction, CorrectionDePresence, EtatMembre, EtatPresence, Voie};

use super::jointes::conclure;
use super::{Lue, duree, est_la, majuscule, pluriel};
use crate::feuillet::{Feuillet, GRIS, MARGE, Pages};
use crate::horloge::{Horloge, heure_ronde};
use crate::page::{HAUTEUR, LARGEUR, hauteur_du_paragraphe, milliers};
use crate::police::Graisse::{Forte, Normale};

const TITRES: [&str; 5] = ["Nom et prénom", "Signature", "Comment", "Ligne", "Durée"];
/// Où commencent les trois premières colonnes, puis où finissent les deux autres.
const COLONNES: [f32; 5] = [0.0, 158.0, 256.0, 452.0, 510.0];
/// La largeur du texte dans les trois premières.
const LARGEURS: [f32; 3] = [150.0, 90.0, 168.0];
const TAILLE: f32 = 9.0;
const TAILLE_D_UNE_CORRECTION: f32 = 8.5;

/// `fin` : ce qui se dit des identités, quand aucune autre page ne finit le fichier.
pub(super) fn ecrire(pages: &mut Pages, lue: &Lue<'_>, fin: Option<&[String]>, h: Horloge<'_>) {
    let mut f = Feuillet::nouveau(pages, [LARGEUR, HAUTEUR], format!("{}, {}", lue.porte.nom, lue.moment()));
    f.paragraphe(18.0, Forte, 0.0, "Feuille de présence");
    f.paragraphe(12.0, Forte, 0.0, &majuscule(&lue.moment()));
    f.paragraphe(10.0, Normale, GRIS, &format!("{}, {}", lue.porte.nom, lue.porte.centre));
    let (ouverte, close) = (lue.feuille.lignes()[0].quand, lue.feuille.cloture_a().unwrap_or_default());
    let cours = lue.horaires.map_or(String::new(), |(debut, fin)| {
        format!("Cours de {} à {}, soit {}. ", heure_ronde(debut), heure_ronde(fin), duree(fin - debut))
    });
    let zone = (h.fuseau)(ouverte).1;
    let appel = format!("Appel tenu par {}, de {} à {}, {zone}.", lue.formateur_et_role(), h.heure(ouverte), h.heure(close));
    f.paragraphe(10.0, Normale, GRIS, &(cours + &appel));
    f.y -= 8.0;

    titres(&mut f);
    for m in &lue.inscrits {
        ligne(&mut f, &Dite::de(lue, m, h));
    }

    let presences = lue.inscrits.iter().filter(|m| est_la(m)).count();
    let ailleurs = lue.ailleurs.len();
    let absences = lue.inscrits.len() - presences - ailleurs;
    if !f.faire_place(48.0) {
        f.y -= 6.0;
    }
    let mut compte = format!("{}, {}", pluriel(presences, "présence"), pluriel(absences, "absence"));
    if ailleurs > 0 {
        compte += &format!(", {} dans l'autre groupe", pluriel(ailleurs, "personne"));
    }
    f.paragraphe(10.0, Forte, 0.0, &compte);
    f.paragraphe(
        8.5,
        Normale,
        GRIS,
        "Chacun signe avec la clé de son appareil, accepté dans la classe par un responsable, le code que montre la salle et qui change toutes les dix secondes. L'heure est celle où l'appareil du formateur a reçu la signature.",
    );
    let signee = format!(
        "{} a clos et signé cette feuille le {} à {}, avec la clé de son appareil.",
        lue.formateur(),
        h.jour(close).en_toutes_lettres(),
        h.seconde(close)
    );
    f.bloc("Signature du formateur", &[signee]);
    f.bloc("Date au registre public OpenTimestamps", &au_registre(lue, h));
    if let Some(identites) = fin {
        conclure(&mut f, identites);
    }
    f.finir();
}

/// Ce que le registre public sait de la feuille, un dépôt par phrase, puis l'empreinte qu'il date.
fn au_registre(lue: &Lue<'_>, h: Horloge<'_>) -> Vec<String> {
    let corrigees: Vec<usize> = lue.inscrits.iter().flat_map(|m| lue.feuille.corrections_de(&m.cle)).map(|c| c.ligne).collect();
    let quoi = |ligne: usize| {
        if corrigees.contains(&ligne) { format!("La correction de la ligne {ligne}") } else { "La feuille".into() }
    };
    let mut dits: Vec<String> = lue
        .depots
        .iter()
        .map(|d| {
            let ou = match d.preuve.blocs().first() {
                Some(bloc) => format!("inscrite dans le bloc {} de la chaîne Bitcoin", milliers(bloc.hauteur as usize)),
                None => "pas encore inscrite dans la chaîne Bitcoin quand ce PDF a été fait".into(),
            };
            format!("{} a été déposée le {} à {}, et {ou}.", quoi(d.ligne), h.jour(d.quand).en_toutes_lettres(), h.heure(d.quand))
        })
        .collect();
    let derniere = lue.feuille.lignes().len() - 1;
    match lue.depots.last() {
        None => dits.push("La feuille n'était pas encore déposée quand ce PDF a été fait.".into()),
        Some(d) if d.ligne < derniere => dits.push(format!("{} n'était pas encore déposée quand ce PDF a été fait.", quoi(derniere))),
        Some(_) => {}
    }
    dits.push(format!("Empreinte de la feuille\u{a0}: {}", lue.feuille.empreinte()));
    dits
}

/// Ce que la feuille dit d'une personne.
struct Dite {
    nom: String,
    prenom: String,
    signature: String,
    comment: String,
    /// La ligne du journal où est sa signature.
    ligne: Option<usize>,
    duree: String,
    absence: bool,
    corrections: Vec<String>,
}

impl Dite {
    fn de(lue: &Lue<'_>, m: &EtatMembre, h: Horloge<'_>) -> Dite {
        let la = est_la(m);
        let ailleurs = lue.ailleurs(m);
        let (signature, comment) = match (m.presence, ailleurs) {
            (EtatPresence::Present { quand, voie }, _) => match voie {
                Voie::Reseau => (h.seconde(quand), "sur son téléphone".into()),
                Voie::QrLu => (h.seconde(quand), "QR montré, sans réseau".into()),
                Voie::Ici => (h.seconde(quand), "sur l'appareil du formateur".into()),
                Voie::Notee => ("Pas signée".into(), "présence notée par le formateur".into()),
            },
            (_, Some(par)) => ("Autre groupe".into(), format!("appel tenu par {par}")),
            _ if lue.justifiee(m) => ("Absence justifiée".into(), String::new()),
            _ => ("Absence".into(), String::new()),
        };
        let comment: Vec<String> = Some(comment).filter(|c| !c.is_empty()).into_iter().chain(ses_heures(m.retard, m.depart, h)).collect();
        let signee = lue.feuille.preuve_de(&m.cle);
        let mut corrections: Vec<String> = lue.feuille.corrections_de(&m.cle).iter().map(|c| correction(lue, c, h)).collect();
        if let (Some(p), false) = (&signee, la) {
            corrections.push(format!("Sa signature de {} reste dans le journal, à la ligne {}.", h.seconde(p.recue), p.ligne));
        }
        Dite {
            nom: m.nom.clone(),
            prenom: m.prenom.clone(),
            signature,
            comment: comment.join(", "),
            ligne: signee.filter(|_| la).map(|p| p.ligne),
            duree: lue.minutes_de(m, h).map(duree).unwrap_or_default(),
            absence: !la && ailleurs.is_none(),
            corrections,
        }
    }
}

/// Les heures d'une personne, quand ce ne sont pas celles du cours.
fn ses_heures(arrivee: Option<u64>, depart: Option<u64>, h: Horloge<'_>) -> impl Iterator<Item = String> {
    [arrivee.map(|q| format!("arrivée à {}", h.heure(q))), depart.map(|q| format!("départ à {}", h.heure(q)))].into_iter().flatten()
}

fn correction(lue: &Lue<'_>, c: &CorrectionDePresence, h: Horloge<'_>) -> String {
    let Correction { present, arrivee, depart, motif } = &c.correction;
    let etat = if *present { "présence" } else { "absence" };
    let dit: Vec<String> = [etat.into()].into_iter().chain(ses_heures(*arrivee, *depart, h)).collect();
    let motif = motif.as_ref().map(|m| format!(" Motif\u{a0}: «\u{a0}{m}\u{a0}».")).unwrap_or_default();
    format!(
        "Correction faite par {} le {} à {}\u{a0}: {}.{motif} Ligne {}.",
        lue.formateur(),
        h.jour(c.quand).en_toutes_lettres(),
        h.heure(c.quand),
        dit.join(", "),
        c.ligne
    )
}

fn titres(f: &mut Feuillet<'_>) {
    f.dessiner(|t, y| {
        t.gris(GRIS);
        for (rang, (titre, x)) in TITRES.into_iter().zip(COLONNES).enumerate() {
            if rang < LARGEURS.len() {
                t.ligne(MARGE + x, y - 9.0, 8.0, Normale, titre);
            } else {
                t.a_droite(MARGE + x, y - 9.0, 8.0, Normale, titre);
            }
        }
    });
    f.y -= 14.0;
    f.filet(f.largeur());
}

fn ligne(f: &mut Feuillet<'_>, d: &Dite) {
    /// Au-dessus et au-dessous du texte.
    const ESPACE: f32 = 1.5;
    let nom = format!("{} {}", d.nom, d.prenom);
    let sous = f.largeur() - COLONNES[1];
    let hauteurs = [
        hauteur_du_paragraphe(LARGEURS[0], TAILLE, Forte, &nom),
        hauteur_du_paragraphe(LARGEURS[1], TAILLE, Forte, &d.signature),
        hauteur_du_paragraphe(LARGEURS[2], TAILLE, Normale, &d.comment),
    ];
    let premiere = hauteurs.into_iter().fold(0.0, f32::max);
    let corrections: f32 = d.corrections.iter().map(|c| hauteur_du_paragraphe(sous, TAILLE_D_UNE_CORRECTION, Normale, c)).sum();
    let hauteur = premiere + corrections + 2.0 * ESPACE;
    if f.faire_place(hauteur) {
        titres(f);
    }
    f.dessiner(|t, haut| {
        let y = haut - ESPACE;
        t.gris(0.0);
        // Le nom de famille est plus fort : on ne le prend pas pour le prénom. Un nom qui va à la
        // ligne l'est en entier.
        if hauteurs[0] < 2.0 * TAILLE {
            t.ligne(MARGE, y - TAILLE, TAILLE, Forte, &d.nom);
            t.ligne(MARGE + Forte.police().largeur(&format!("{} ", d.nom), TAILLE), y - TAILLE, TAILLE, Normale, &d.prenom);
        } else {
            t.paragraphe(MARGE, y, LARGEURS[0], TAILLE, Forte, &nom);
        }
        t.paragraphe(MARGE + COLONNES[1], y, LARGEURS[1], TAILLE, if d.absence { Forte } else { Normale }, &d.signature);
        t.gris(GRIS);
        t.paragraphe(MARGE + COLONNES[2], y, LARGEURS[2], TAILLE, Normale, &d.comment);
        if let Some(ligne) = d.ligne {
            t.a_droite(MARGE + COLONNES[3], y - TAILLE, TAILLE, Normale, &ligne.to_string());
        }
        t.gris(0.0);
        t.a_droite(MARGE + COLONNES[4], y - TAILLE, TAILLE, Normale, &d.duree);
        let mut bas = y - premiere;
        for c in &d.corrections {
            bas = t.paragraphe(MARGE + COLONNES[1], bas, sous, TAILLE_D_UNE_CORRECTION, Normale, c);
        }
    });
    f.y -= hauteur;
    f.filet(f.largeur());
}
