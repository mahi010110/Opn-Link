//! Les identités qu'un responsable a vérifiées, face à face : ce que les pages en disent, et les textes
//! signés à joindre.

use opn_core::{ClePublique, EtatMembre, Identite, Porte, SecretsDeClasse};

use crate::erreur::Erreur;
use crate::horloge::{Horloge, Jour};
use crate::signe::nom_du_responsable;

/// Le réglage de la classe qui demande de vérifier chaque personne.
const DEMANDEES: &str = "identite-a-verifier";

/// Les vérifications que garde l'app, et la porte d'aujourd'hui : elle dit à qui est la clé qui les signe,
/// même quand le responsable a été nommé après l'appel.
pub struct Identites {
    pub porte: String,
    pub textes: Vec<String>,
}

/// La vérification de chaque personne des feuilles, dans l'ordre des noms.
pub(super) struct Verifiees<'a> {
    pub porte: Porte,
    personnes: Vec<(&'a EtatMembre, Option<(Identite, &'a str)>)>,
}

impl<'a> Verifiees<'a> {
    /// La dernière de chacun compte. Celle d'une personne qui n'est pas sur ces feuilles n'a rien à y faire,
    /// et un texte qui ne se vérifie pas ne prouve rien : on fait sans.
    pub fn lire(classe: &SecretsDeClasse, identites: &'a Identites, personnes: &[&'a EtatMembre]) -> Result<Self, Erreur> {
        let porte = Porte::lire(classe, &identites.porte)?;
        let responsables: Vec<ClePublique> = porte.responsables.iter().map(|r| r.cle.clone()).collect();
        let lue = |texte: &'a String| Some((Identite::lire(classe, texte, &responsables).ok()?, texte.as_str()));
        let toutes: Vec<(Identite, &str)> = identites.textes.iter().filter_map(lue).collect();
        let la_sienne = |m: &EtatMembre| toutes.iter().filter(|(i, _)| i.cle == m.cle).max_by_key(|(i, _)| i.quand).cloned();
        Ok(Verifiees { porte, personnes: personnes.iter().map(|m| (*m, la_sienne(m))).collect() })
    }

    pub fn textes(&self) -> Vec<&'a str> {
        self.personnes.iter().filter_map(|(_, i)| i.as_ref()).map(|(_, texte)| *texte).collect()
    }

    /// Qui a vérifié qui, jour par jour. Rien, si personne ne l'est et que la classe ne le demande pas.
    pub fn phrases(&self, h: Horloge<'_>) -> Vec<String> {
        let mut par_jour: Vec<(Jour, String, Vec<String>)> = Vec::new();
        let mut pas_encore = Vec::new();
        for (m, identite) in &self.personnes {
            let nom = format!("{} {}", m.prenom, m.nom);
            let Some((i, _)) = identite else {
                pas_encore.push(nom);
                continue;
            };
            let piece = format!("{} {}", i.prenom, i.nom);
            let nom = if piece == nom { nom } else { format!("{nom} (sur la pièce\u{a0}: {piece})") };
            let (jour, par) = (h.jour(i.quand), nom_du_responsable(&self.porte, &i.par));
            match par_jour.iter_mut().find(|(j, p, _)| (*j, p) == (jour, &par)) {
                Some((.., noms)) => noms.push(nom),
                None => par_jour.push((jour, par, vec![nom])),
            }
        }
        if !self.porte.reglages.iter().any(|r| r == DEMANDEES) {
            pas_encore.clear();
        }
        if par_jour.is_empty() && pas_encore.is_empty() {
            return Vec::new();
        }
        par_jour.sort();
        let jointes = if par_jour.is_empty() { "" } else { " Les vérifications sont jointes, signées par les deux appareils." };
        let mut phrases = vec![format!(
            "Un responsable regarde la pièce d'identité d'une personne, face à face, puis vise le QR que son téléphone signe sur le moment.{jointes}"
        )];
        phrases.extend(
            par_jour.into_iter().map(|(jour, par, noms)| format!("Par {par}, le {}\u{a0}: {}.", jour.en_toutes_lettres(), noms.join(", "))),
        );
        if !pas_encore.is_empty() {
            phrases.push(format!("Pas encore, quand ce PDF a été fait\u{a0}: {}.", pas_encore.join(", ")));
        }
        phrases
    }
}
