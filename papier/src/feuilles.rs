//! Les feuilles de présence d'une demi-journée ou d'un mois, dans un PDF fait pour l'archivage. Tout ce
//! que disent les pages vient des textes joints : le journal de chaque appel, la porte de la classe et
//! les preuves du registre public.

mod demi_journee;
mod identites;
mod jointes;
mod mois;

use std::cmp::Ordering;

use opn_core::{CleAppareil, ClePublique, Demi, EtatMembre, EtatPresence, Feuille, Porte, PreuveDuRegistre, Role, SecretsDeClasse};

use crate::archive;
use crate::brut::{Reference, chaine};
use crate::ecriture::Ecriture;
use crate::erreur::Erreur;
use crate::feuillet::Pages;
use crate::horloge::{Horloge, Jour, heure_ronde};
use crate::page::Polices;
use crate::pieces;
use crate::sceau::{Titulaire, poser_la_case, sceller};
use crate::signe::nom_du_responsable;

pub use identites::Identites;
use identites::Verifiees;

/// Une feuille close, et ce qui l'accompagne.
pub struct FeuilleClose {
    pub journal: String,
    /// L'empreinte de sa dernière ligne, gardée le jour où l'appareil l'a vérifiée.
    pub empreinte: String,
    /// La porte de la classe au moment de l'appel : le centre, les horaires, à qui est chaque clé.
    pub porte: String,
    /// Ceux dont l'absence est justifiée. Le motif n'est jamais dans le PDF.
    pub justifiees: Vec<ClePublique>,
    /// Chaque preuve du registre public, et quand la feuille y a été déposée.
    pub depots: Vec<(String, u64)>,
}

struct Depot {
    preuve: PreuveDuRegistre,
    quand: u64,
    /// La dernière ligne du journal qu'il date.
    ligne: usize,
}

/// Une feuille relue, prête à s'écrire.
struct Lue<'a> {
    close: &'a FeuilleClose,
    feuille: Feuille,
    /// Dans l'ordre des noms.
    inscrits: Vec<EtatMembre>,
    porte: Porte,
    jour: Jour,
    /// Le début et la fin prévus du cours, en minutes depuis minuit.
    horaires: Option<(i64, i64)>,
    /// Dans l'ordre des lignes qu'ils datent.
    depots: Vec<Depot>,
    /// Ceux qui manquent ici et que l'autre groupe a vus, avec qui a tenu l'autre appel.
    ailleurs: Vec<(ClePublique, String)>,
}

/// Lit `9:00-12:30`.
fn horaires(texte: &str) -> Option<(i64, i64)> {
    let minutes = |t: &str| {
        let (h, m) = t.split_once(':')?;
        Some(h.parse::<i64>().ok()? * 60 + m.parse::<i64>().ok()?)
    };
    let (debut, fin) = texte.split_once('-')?;
    Some((minutes(debut)?, minutes(fin)?)).filter(|(d, f)| d < f)
}

/// « 3 h 30 », « 45 min »
fn duree(minutes: i64) -> String {
    if minutes < 60 { format!("{minutes}\u{a0}min") } else { heure_ronde(minutes) }
}

fn pluriel(combien: usize, quoi: &str) -> String {
    format!("{combien}\u{a0}{quoi}{}", if combien > 1 { "s" } else { "" })
}

fn majuscule(texte: &str) -> String {
    let mut lettres = texte.chars();
    lettres.next().map_or_else(String::new, |l| l.to_uppercase().chain(lettres).collect())
}

fn est_la(m: &EtatMembre) -> bool {
    matches!(m.presence, EtatPresence::Present { .. })
}

impl<'a> Lue<'a> {
    fn relire(classe: &SecretsDeClasse, close: &'a FeuilleClose) -> Result<Self, Erreur> {
        let feuille = Feuille::relire_connue(&close.journal, &close.empreinte)?;
        if feuille.classe() != classe.etiquette() {
            return Err(opn_core::Erreur::AutreSeance.into());
        }
        if !feuille.close() {
            return Err(opn_core::Erreur::AppelOuvert.into());
        }
        let porte = Porte::lire(classe, &close.porte)?;
        let depots = close.depots.iter().map(|(preuve, quand)| {
            let preuve = PreuveDuRegistre::lire_texte(preuve)?;
            let ligne = feuille.ligne_de(&preuve.empreinte).ok_or(opn_core::Erreur::PreuveIllisible)?;
            Ok(Depot { preuve, quand: *quand, ligne })
        });
        let mut depots = depots.collect::<Result<Vec<_>, opn_core::Erreur>>()?;
        depots.sort_by_key(|d| d.ligne);
        let prevus = match feuille.demi() {
            Demi::Matin => &porte.matin,
            Demi::ApresMidi => &porte.apres_midi,
        };
        Ok(Lue {
            close,
            inscrits: feuille.etat(),
            jour: Jour::lire(feuille.date()).ok_or(opn_core::Erreur::ChampInvalide)?,
            horaires: horaires(prevus),
            feuille,
            porte,
            depots,
            ailleurs: Vec::new(),
        })
    }

    fn demi_journee(&self) -> (Jour, Demi) {
        (self.jour, self.feuille.demi())
    }

    fn vus_ailleurs(&self, lues: &[Lue<'_>]) -> Vec<(ClePublique, String)> {
        let autres: Vec<_> = lues.iter().filter(|l| l.demi_journee() == self.demi_journee()).collect();
        let qui = |m: &EtatMembre| autres.iter().find(|l| l.inscrits.iter().any(|x| x.cle == m.cle && est_la(x))).map(|l| l.formateur());
        self.inscrits.iter().filter(|m| !est_la(m)).filter_map(|m| Some((m.cle.clone(), qui(m)?))).collect()
    }

    /// Qui a tenu l'appel de l'autre groupe, où cette personne était.
    fn ailleurs(&self, m: &EtatMembre) -> Option<&str> {
        self.ailleurs.iter().find(|(cle, _)| *cle == m.cle).map(|(_, par)| par.as_str())
    }

    /// « mardi 17 novembre 2026, matin »
    fn moment(&self) -> String {
        let demi = match self.feuille.demi() {
            Demi::Matin => "matin",
            Demi::ApresMidi => "après-midi",
        };
        format!("{}, {demi}", self.jour.en_toutes_lettres())
    }

    fn formateur(&self) -> String {
        nom_du_responsable(&self.porte, self.feuille.formateur())
    }

    /// « Awa Diallo, formateur »
    fn formateur_et_role(&self) -> String {
        let role = self.porte.responsables.iter().find(|r| r.cle == *self.feuille.formateur()).map(|r| r.role);
        match role {
            Some(Role::Formateur) => format!("{}, formateur", self.formateur()),
            Some(Role::Centre) => format!("{}, du centre", self.formateur()),
            None => self.formateur(),
        }
    }

    fn justifiee(&self, m: &EtatMembre) -> bool {
        self.close.justifiees.contains(&m.cle)
    }

    /// Ce que compte une présence : la durée du cours, moins le retard et le départ notés.
    fn minutes_de(&self, m: &EtatMembre, h: Horloge<'_>) -> Option<i64> {
        let (debut, fin) = self.horaires.filter(|_| est_la(m))?;
        let arrivee = m.retard.map_or(debut, |q| h.minutes(q).clamp(debut, fin));
        let depart = m.depart.map_or(fin, |q| h.minutes(q).clamp(debut, fin));
        Some((depart - arrivee).max(0))
    }
}

/// Chaque personne de ces feuilles, une fois. Un nom corrigé entre deux feuilles s'écrit comme sur la
/// dernière.
fn personnes<'a>(lues: &'a [Lue<'_>], par_nom: &dyn Fn(&EtatMembre, &EtatMembre) -> Ordering) -> Vec<&'a EtatMembre> {
    let mut toutes: Vec<&EtatMembre> = Vec::new();
    for m in lues.iter().rev().flat_map(|l| &l.inscrits) {
        if toutes.iter().all(|p| p.cle != m.cle) {
            toutes.push(m);
        }
    }
    toutes.sort_by(|a, b| par_nom(a, b));
    toutes
}

/// Fabrique le PDF d'une demi-journée, une feuille par groupe, ou d'un même mois. `ranger` compare deux
/// noms, comme on les range en français.
pub fn feuilles_de_presence(
    classe: &SecretsDeClasse,
    feuilles: &[FeuilleClose],
    identites: Option<&Identites>,
    appareil: &CleAppareil,
    maintenant: u64,
    horloge: Horloge<'_>,
    ranger: &dyn Fn(&str, &str) -> Ordering,
) -> Result<Vec<u8>, Erreur> {
    let par_nom = |a: &EtatMembre, b: &EtatMembre| ranger(&a.nom, &b.nom).then_with(|| ranger(&a.prenom, &b.prenom));
    let mut lues = feuilles.iter().map(|f| Lue::relire(classe, f)).collect::<Result<Vec<_>, _>>()?;
    lues.sort_by_key(|l| (l.jour, l.feuille.demi() == Demi::ApresMidi, l.feuille.lignes()[0].quand));
    let ailleurs: Vec<_> = lues.iter().map(|l| l.vus_ailleurs(&lues)).collect();
    for (lue, ailleurs) in lues.iter_mut().zip(ailleurs) {
        lue.inscrits.sort_by(par_nom);
        lue.ailleurs = ailleurs;
    }
    let porte = lues.iter().map(|l| &l.porte).max_by_key(|p| p.quand).ok_or(opn_core::Erreur::ChampInvalide)?;
    if lues.iter().any(|l| l.jour.son_mois() != lues[0].jour.son_mois()) {
        return Err(opn_core::Erreur::ChampInvalide.into());
    }

    let personnes = personnes(&lues, &par_nom);
    let identites = identites.map(|i| Verifiees::lire(classe, i, &personnes)).transpose()?;
    let phrases = identites.as_ref().map(|i| i.phrases(horloge)).unwrap_or_default();

    let mut pages = Pages::default();
    let mut signets = Vec::new();
    let une_seule = lues.iter().all(|l| l.demi_journee() == lues[0].demi_journee());
    let titre = if une_seule {
        format!("Feuille de présence, {}, {}", porte.nom, lues[0].moment())
    } else {
        let titre = mois::titre(&lues);
        signets.push((titre.clone(), 0));
        mois::ecrire(&mut pages, &lues, &personnes, porte, &phrases, horloge);
        format!("{titre}, {}", porte.nom)
    };
    for (rang, lue) in lues.iter().enumerate() {
        let groupes = lues.iter().filter(|l| l.demi_journee() == lue.demi_journee()).count();
        let par = if groupes > 1 { format!(", {}", lue.formateur()) } else { String::new() };
        signets.push((majuscule(&lue.moment()) + &par, pages.combien()));
        let fin = (une_seule && rang + 1 == lues.len()).then_some(&phrases[..]);
        demi_journee::ecrire(&mut pages, lue, fin, horloge);
    }

    let nom = nom_du_responsable(porte, &appareil.publique());
    let titulaire = Titulaire { nom: &nom, centre: &porte.centre };
    let (mut e, racine) = Ecriture::neuve();
    let polices = Polices::reserver(&mut e);
    let (arbre, sceau) = (e.numero(), e.numero());
    let toutes = pages.ecrire(&mut e, polices, arbre, sceau);
    poser_la_case(&mut e, sceau, toutes[0], &titulaire, "Feuille de présence faite dans Opn-Link", maintenant);
    let signets = ecrire_les_signets(&mut e, &signets, &toutes);
    let archive = archive::ecrire(&mut e, &titre, &porte.centre, maintenant);
    let jointes = pieces::poser(&mut e, jointes::toutes(&lues, identites.as_ref()));
    let (noms, fiches): (Vec<_>, Vec<_>) = jointes.iter().map(|(nom, fiche)| (format!("({nom}) {fiche}"), fiche.to_string())).unzip();
    e.poser(
        racine,
        format!(
            "<< /Type /Catalog /Pages {arbre} {archive} /Outlines {signets} /AcroForm << /Fields [{sceau}] /SigFlags 3 >> /Names << /EmbeddedFiles << /Names [{}] >> >> /AF [{}] >>",
            noms.join(" "),
            fiches.join(" ")
        ),
    );
    Ok(sceller(e.finir(), appareil, &titulaire))
}

/// Le sommaire qu'un lecteur de PDF montre à côté des pages.
fn ecrire_les_signets(e: &mut Ecriture, signets: &[(String, usize)], pages: &[Reference]) -> Reference {
    let tete = e.numero();
    let places: Vec<Reference> = signets.iter().map(|_| e.numero()).collect();
    for (rang, (titre, page)) in signets.iter().enumerate() {
        let voisin = |cle: &str, r: Option<&Reference>| r.map_or(String::new(), |r| format!(" /{cle} {r}"));
        let avant = voisin("Prev", rang.checked_sub(1).and_then(|r| places.get(r)));
        let apres = voisin("Next", places.get(rang + 1));
        e.poser(
            places[rang],
            format!("<< /Title {} /Parent {tete} /Dest [{} /XYZ null null null]{avant}{apres} >>", chaine(titre), pages[*page]),
        );
    }
    e.poser(tete, format!("<< /Type /Outlines /First {} /Last {} /Count {} >>", places[0], places[places.len() - 1], places.len()));
    tete
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn les_horaires_se_lisent_en_minutes() {
        assert_eq!(horaires("9:00-12:30"), Some((540, 750)));
        assert_eq!(horaires("13:30-17:05"), Some((810, 1_025)));
        for faux in ["", "9:00", "9-12", "12:30-9:00", "9:00-9:00", "neuf:00-12:30"] {
            assert_eq!(horaires(faux), None, "{faux}");
        }
    }

    #[test]
    fn une_duree_et_un_compte_se_lisent() {
        assert_eq!([210, 60, 45, 0].map(duree), ["3\u{a0}h\u{a0}30", "1\u{a0}h", "45\u{a0}min", "0\u{a0}min"]);
        assert_eq!([0, 1, 2].map(|n| pluriel(n, "absence")), ["0\u{a0}absence", "1\u{a0}absence", "2\u{a0}absences"]);
        assert_eq!((majuscule("été"), majuscule("")), ("Été".into(), String::new()));
    }
}
