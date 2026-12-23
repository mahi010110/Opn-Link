use crate::appel::{Demi, IdSeance, PAS_DU_QR_MS, Presence as PresenceSignee, Qr, SecretDeSeance, VALIDITE_DU_CODE_MS, code_du_qr};
use crate::classe::{Membre, SecretsDeClasse};
use crate::cles::{CleAppareil, ClePublique, Signature};
use crate::encodage::{champ, hex, sha256};
use crate::erreur::Erreur;

/// Le formateur a trente secondes pour annuler une clôture.
pub const ANNULER_CLOTURE_MS: u64 = 30_000;

const ENTETE: &str = "opn-link·feuille·v2";
/// La première version, où une correction n'a pas de place pour une heure. L'app la lit toujours.
const ANCIEN_ENTETE: &str = "opn-link·feuille·v1";
/// Ce qu'une correction ne dit pas : une heure, ou son motif.
const RIEN: &str = "-";

/// Par où une présence est arrivée chez le formateur.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Voie {
    /// Par le réseau, scellée dans sa boîte.
    Reseau,
    /// Le formateur a lu le QR de l'apprenant sans réseau, en face de lui.
    QrLu,
    /// L'apprenant a signé sur l'appareil du formateur.
    Ici,
    /// Le formateur l'a notée après la clôture : une correction, sans signature de l'apprenant.
    Notee,
}

impl Voie {
    pub fn texte(self) -> &'static str {
        match self {
            Voie::Reseau => "reseau",
            Voie::QrLu => "qr",
            Voie::Ici => "ici",
            Voie::Notee => "notee",
        }
    }

    fn lire(texte: &str) -> Result<Self, Erreur> {
        match texte {
            "reseau" => Ok(Voie::Reseau),
            "qr" => Ok(Voie::QrLu),
            _ => Err(Erreur::JournalAbime),
        }
    }
}

/// Ce que devient une présence reçue.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Recu {
    /// Elle entre dans la feuille.
    Nouvelle,
    /// L'apprenant avait déjà signé : rien ne change.
    Deja,
}

/// Où en est un apprenant dans la feuille.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EtatPresence {
    PasEncore,
    Present { quand: u64, voie: Voie },
    Absent,
}

/// Un apprenant inscrit à la feuille, et son état.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EtatMembre {
    pub prenom: String,
    pub nom: String,
    pub cle: ClePublique,
    pub presence: EtatPresence,
    pub retard: Option<u64>,
    pub depart: Option<u64>,
    /// Combien de corrections disent quelque chose de lui, après la clôture. Elles restent visibles.
    pub corrections: u32,
}

/// Ce qui prouve la présence d'un apprenant : sa ligne dans le journal.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PreuveDePresence {
    /// Le rang de la ligne, comme le journal l'écrit.
    pub ligne: usize,
    /// Quand l'appareil du formateur l'a reçue.
    pub recue: u64,
    pub voie: Voie,
    /// Rien si l'apprenant a signé sur l'appareil du formateur.
    pub telephone: Option<SigneeAuTelephone>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SigneeAuTelephone {
    /// L'heure du téléphone. Elle se lit, mais ne prouve rien.
    pub signee: u64,
    pub code: String,
    /// Depuis quand la salle voyait ce code, pendant dix secondes. Rien tant que le secret de l'appel
    /// n'est pas révélé.
    pub montre: Option<u64>,
}

/// Ce que le formateur corrige d'une personne après la clôture. La dernière correction dit tout.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Correction {
    pub present: bool,
    /// Rien : depuis le début du cours.
    pub arrivee: Option<u64>,
    /// Rien : jusqu'à la fin du cours.
    pub depart: Option<u64>,
    /// Rien, quand une heure suffit à l'expliquer.
    pub motif: Option<String>,
}

impl Correction {
    fn lire(etat: &str, champs: &[&str], entete: &str) -> Result<Self, Erreur> {
        let present = match etat {
            "present" => true,
            "absent" => false,
            _ => return Err(Erreur::JournalAbime),
        };
        let dit = |t: &str| Some(t.to_owned()).filter(|t| t != RIEN);
        let heure = |t: &str| dit(t).map(|t| t.parse().map_err(|_| Erreur::JournalAbime)).transpose();
        match *champs {
            [motif] if entete == ANCIEN_ENTETE => Ok(Correction { present, arrivee: None, depart: None, motif: Some(motif.into()) }),
            [arrivee, depart, motif] if entete == ENTETE => {
                Ok(Correction { present, arrivee: heure(arrivee)?, depart: heure(depart)?, motif: dit(motif) })
            }
            _ => Err(Erreur::JournalAbime),
        }
    }

    fn champs(&self) -> [String; 4] {
        let heure = |h: Option<u64>| h.map_or_else(|| RIEN.into(), |h| h.to_string());
        let motif = self.motif.clone().unwrap_or_else(|| RIEN.into());
        [if self.present { "present" } else { "absent" }.into(), heure(self.arrivee), heure(self.depart), motif]
    }

    /// Une absence n'a pas d'heure. On arrive avant de partir, et aucune heure n'est à venir. Sans
    /// heure, il faut un motif.
    fn verifier(&self, maintenant: u64) -> Result<(), Erreur> {
        let heures: Vec<u64> = self.arrivee.into_iter().chain(self.depart).collect();
        let bonne = match heures.last() {
            None => self.motif.is_some(),
            Some(derniere) => self.present && *derniere <= maintenant && heures.is_sorted_by(|a, b| a < b),
        };
        if bonne { Ok(()) } else { Err(Erreur::ChampInvalide) }
    }
}

/// Une correction, telle que le journal la garde.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CorrectionDePresence {
    pub ligne: usize,
    pub quand: u64,
    pub correction: Correction,
}

#[derive(Clone, Debug)]
struct Inscrit {
    prenom: String,
    nom: String,
    cle: ClePublique,
}

#[derive(Clone, Debug)]
enum Evenement {
    Ouverture {
        classe: String,
        seance: IdSeance,
        date: String,
        demi: Demi,
        formateur: ClePublique,
        engagement: String,
        inscrits: Vec<Inscrit>,
    },
    Presence {
        voie: Voie,
        presence: PresenceSignee,
    },
    Ici {
        membre: ClePublique,
    },
    Retard {
        membre: ClePublique,
        heure: u64,
    },
    Depart {
        membre: ClePublique,
        heure: u64,
    },
    Cloture {
        presents: u32,
        absents: u32,
        secret: SecretDeSeance,
        signature: Signature,
    },
    Reouverture,
    Correction {
        membre: ClePublique,
        correction: Correction,
        signature: Signature,
    },
}

impl Evenement {
    fn champs(&self) -> Vec<String> {
        match self {
            Evenement::Ouverture { classe, seance, date, demi, formateur, engagement, inscrits } => {
                let mut c = vec![
                    "ouverture".into(),
                    classe.clone(),
                    seance.texte().into(),
                    date.clone(),
                    demi.texte().into(),
                    formateur.texte(),
                    engagement.clone(),
                ];
                for i in inscrits {
                    c.extend([i.prenom.clone(), i.nom.clone(), i.cle.texte()]);
                }
                c
            }
            Evenement::Presence { voie, presence } => vec!["presence".into(), voie.texte().into(), presence.texte()],
            Evenement::Ici { membre } => vec!["ici".into(), membre.texte()],
            Evenement::Retard { membre, heure } => vec!["retard".into(), membre.texte(), heure.to_string()],
            Evenement::Depart { membre, heure } => vec!["depart".into(), membre.texte(), heure.to_string()],
            Evenement::Cloture { presents, absents, secret, .. } => {
                vec!["cloture".into(), presents.to_string(), absents.to_string(), secret.texte()]
            }
            Evenement::Reouverture => vec!["reouverture".into()],
            Evenement::Correction { membre, correction, .. } => {
                ["correction".into(), membre.texte()].into_iter().chain(correction.champs()).collect()
            }
        }
    }

    fn signature(&self) -> Option<&Signature> {
        match self {
            Evenement::Cloture { signature, .. } | Evenement::Correction { signature, .. } => Some(signature),
            _ => None,
        }
    }

    fn lire(champs: &[&str], entete: &str) -> Result<Self, Erreur> {
        let abime = |_| Erreur::JournalAbime;
        let nombre = |t: &str| t.parse::<u64>().map_err(|_| Erreur::JournalAbime);
        Ok(match champs {
            ["ouverture", classe, seance, date, demi, formateur, engagement, reste @ ..] if reste.len() % 3 == 0 => Evenement::Ouverture {
                classe: (*classe).into(),
                seance: IdSeance::lire(seance).map_err(abime)?,
                date: (*date).into(),
                demi: Demi::lire(demi).map_err(abime)?,
                formateur: ClePublique::lire(formateur).map_err(abime)?,
                engagement: (*engagement).into(),
                inscrits: reste
                    .chunks(3)
                    .map(|i| Ok(Inscrit { prenom: i[0].into(), nom: i[1].into(), cle: ClePublique::lire(i[2]).map_err(abime)? }))
                    .collect::<Result<_, Erreur>>()?,
            },
            ["presence", voie, presence] => {
                Evenement::Presence { voie: Voie::lire(voie)?, presence: PresenceSignee::sans_verifier(presence).map_err(abime)? }
            }
            ["ici", membre] => Evenement::Ici { membre: ClePublique::lire(membre).map_err(abime)? },
            ["retard", membre, heure] => Evenement::Retard { membre: ClePublique::lire(membre).map_err(abime)?, heure: nombre(heure)? },
            ["depart", membre, heure] => Evenement::Depart { membre: ClePublique::lire(membre).map_err(abime)?, heure: nombre(heure)? },
            ["cloture", presents, absents, secret, signature] => Evenement::Cloture {
                presents: presents.parse().map_err(|_| Erreur::JournalAbime)?,
                absents: absents.parse().map_err(|_| Erreur::JournalAbime)?,
                secret: SecretDeSeance::lire(secret).map_err(abime)?,
                signature: Signature::lire(signature).map_err(abime)?,
            },
            ["reouverture"] => Evenement::Reouverture,
            ["correction", membre, etat, dite @ .., signature] => Evenement::Correction {
                membre: ClePublique::lire(membre).map_err(abime)?,
                correction: Correction::lire(etat, dite, entete)?,
                signature: Signature::lire(signature).map_err(abime)?,
            },
            _ => return Err(Erreur::JournalAbime),
        })
    }
}

/// Une ligne du journal. Chaque ligne porte l'empreinte de la précédente :
/// on peut ajouter, jamais changer ni retirer sans que ça se voie.
#[derive(Clone, Debug)]
pub struct Ligne {
    pub quand: u64,
    pub texte: String,
    pub empreinte: [u8; 32],
    evenement: Evenement,
}

fn texte_de_ligne(n: usize, quand: u64, champs: &[String]) -> String {
    let mut t = format!("{n}\t{quand}");
    for c in champs {
        t.push('\t');
        t.push_str(c);
    }
    t
}

fn empreinte_de(entete: &str, precedente: &[u8; 32], texte: &str) -> [u8; 32] {
    sha256(&[entete.as_bytes(), precedente, texte.as_bytes()])
}

/// La feuille de présence d'une demi-journée, tenue par l'appareil du formateur.
#[derive(Clone, Debug)]
pub struct Feuille {
    /// Sa version, qui entre dans chaque empreinte : une feuille garde la sienne.
    entete: &'static str,
    secret: Option<SecretDeSeance>,
    lignes: Vec<Ligne>,
}

impl Feuille {
    /// Le formateur lance l'appel.
    pub fn ouvrir(
        classe: &SecretsDeClasse,
        date: &str,
        demi: Demi,
        formateur: &CleAppareil,
        inscrits: &[Membre],
        maintenant: u64,
    ) -> Result<Self, Erreur> {
        let secret = SecretDeSeance::nouveau()?;
        Self::ouvrir_avec(classe, date, demi, formateur, inscrits, secret, maintenant)
    }

    pub(crate) fn ouvrir_avec(
        classe: &SecretsDeClasse,
        date: &str,
        demi: Demi,
        formateur: &CleAppareil,
        inscrits: &[Membre],
        secret: SecretDeSeance,
        maintenant: u64,
    ) -> Result<Self, Erreur> {
        let inscrits = inscrits
            .iter()
            .map(|m| Ok(Inscrit { prenom: champ(&m.prenom)?.into(), nom: champ(&m.nom)?.into(), cle: m.cle.clone() }))
            .collect::<Result<Vec<_>, Erreur>>()?;
        let ouverture = Evenement::Ouverture {
            classe: classe.etiquette().into(),
            seance: classe.seance(date, demi)?,
            date: champ(date)?.into(),
            demi,
            formateur: formateur.publique(),
            engagement: secret.engagement(),
            inscrits,
        };
        let mut feuille = Feuille { entete: ENTETE, secret: Some(secret), lignes: Vec::new() };
        feuille.ajouter(ouverture, maintenant, None)?;
        Ok(feuille)
    }

    fn ajouter(&mut self, evenement: Evenement, quand: u64, formateur: Option<&CleAppareil>) -> Result<(), Erreur> {
        let mut champs = evenement.champs();
        for c in &champs {
            champ(c)?;
        }
        let precedente = self.lignes.last().map_or([0u8; 32], |l| l.empreinte);
        let n = self.lignes.len();
        let evenement = match (evenement, formateur) {
            (Evenement::Cloture { presents, absents, secret, .. }, Some(f)) => {
                let signature = f.signer(&empreinte_de(self.entete, &precedente, &texte_de_ligne(n, quand, &champs)));
                champs.push(signature.texte());
                Evenement::Cloture { presents, absents, secret, signature }
            }
            (Evenement::Correction { membre, correction, .. }, Some(f)) => {
                let signature = f.signer(&empreinte_de(self.entete, &precedente, &texte_de_ligne(n, quand, &champs)));
                champs.push(signature.texte());
                Evenement::Correction { membre, correction, signature }
            }
            (e, _) => e,
        };
        let texte = texte_de_ligne(n, quand, &champs);
        let empreinte = empreinte_de(self.entete, &precedente, &texte);
        self.lignes.push(Ligne { quand, texte, empreinte, evenement });
        Ok(())
    }

    fn ouverture(&self) -> (&IdSeance, &ClePublique, &[Inscrit], u64, &str, &str, Demi) {
        match &self.lignes[0].evenement {
            Evenement::Ouverture { seance, formateur, inscrits, classe, date, demi, .. } => {
                (seance, formateur, inscrits, self.lignes[0].quand, classe, date, *demi)
            }
            _ => unreachable!("une feuille commence toujours par son ouverture"),
        }
    }

    /// Le secret de l'appel, que gardent les appareils du formateur tant que l'appel est ouvert.
    pub fn secret(&self) -> Option<&SecretDeSeance> {
        self.secret.as_ref()
    }

    pub fn seance(&self) -> &IdSeance {
        self.ouverture().0
    }

    pub fn classe(&self) -> &str {
        self.ouverture().4
    }

    /// La clé du formateur qui a ouvert l'appel : elle signe chacune de ses lignes.
    pub fn formateur(&self) -> &ClePublique {
        self.ouverture().1
    }

    pub fn date(&self) -> &str {
        self.ouverture().5
    }

    pub fn demi(&self) -> Demi {
        self.ouverture().6
    }

    /// La fenêtre de dix secondes en cours, comptée depuis le lancement de l'appel.
    pub fn fenetre(&self, maintenant: u64) -> u64 {
        maintenant.saturating_sub(self.ouverture().3) / PAS_DU_QR_MS
    }

    /// Ce que montre le QR de la salle à cet instant.
    pub fn qr(&self, maintenant: u64) -> Result<Qr, Erreur> {
        if self.close() {
            return Err(Erreur::AppelClos);
        }
        let secret = self.secret.as_ref().ok_or(Erreur::AppelClos)?;
        let fenetre = self.fenetre(maintenant);
        Ok(Qr { seance: self.seance().clone(), fenetre, code: code_du_qr(secret, fenetre) })
    }

    /// L'heure de la clôture, si l'appel est clos.
    pub fn cloture_a(&self) -> Option<u64> {
        let mut close = None;
        for l in &self.lignes {
            match l.evenement {
                Evenement::Cloture { .. } => close = Some(l.quand),
                Evenement::Reouverture => close = None,
                _ => {}
            }
        }
        close
    }

    pub fn close(&self) -> bool {
        self.cloture_a().is_some()
    }

    /// Close, et de la version où une correction peut dire une heure.
    pub fn se_corrige(&self) -> bool {
        self.close() && self.entete == ENTETE
    }

    /// Close depuis plus de trente secondes : la clôture ne s'annule plus.
    pub fn definitive(&self, maintenant: u64) -> bool {
        self.cloture_a().is_some_and(|c| maintenant.saturating_sub(c) > ANNULER_CLOTURE_MS)
    }

    fn inscrit(&self, cle: &ClePublique) -> Result<(), Erreur> {
        if self.ouverture().2.iter().any(|i| &i.cle == cle) { Ok(()) } else { Err(Erreur::AppareilNonAccepte) }
    }

    /// La ligne où un inscrit a signé.
    fn signature_de(&self, cle: &ClePublique) -> Option<(usize, &Ligne, Voie)> {
        self.lignes.iter().enumerate().find_map(|(rang, l)| match &l.evenement {
            Evenement::Presence { voie, presence } if presence.cle == *cle => Some((rang, l, *voie)),
            Evenement::Ici { membre } if membre == cle => Some((rang, l, Voie::Ici)),
            _ => None,
        })
    }

    fn a_signe(&self, cle: &ClePublique) -> bool {
        self.signature_de(cle).is_some()
    }

    /// Les fenêtres dont le code vaut encore, pour une présence arrivée à cet instant.
    fn fenetres_valables(&self, voie: Voie, maintenant: u64) -> core::ops::RangeInclusive<u64> {
        let debut = match voie {
            Voie::Reseau => self.fenetre(maintenant.saturating_sub(VALIDITE_DU_CODE_MS)),
            Voie::QrLu | Voie::Ici | Voie::Notee => 0,
        };
        debut..=self.fenetre(maintenant)
    }

    /// La fenêtre où la salle montrait le code d'une présence. Un code tapé ne la dit pas : on la
    /// cherche parmi celles qui valaient encore.
    fn fenetre_du_code(&self, presence: &PresenceSignee, voie: Voie, recue: u64) -> Option<u64> {
        let secret = self.secret.as_ref()?;
        presence.fenetre.or_else(|| self.fenetres_valables(voie, recue).find(|f| code_du_qr(secret, *f) == presence.code))
    }

    fn verifier_code(&self, presence: &PresenceSignee, voie: Voie, maintenant: u64) -> Result<(), Erreur> {
        let Some(secret) = &self.secret else { return Ok(()) };
        let valables = self.fenetres_valables(voie, maintenant);
        let bonne = |f: u64| code_du_qr(secret, f) == presence.code;
        match presence.fenetre {
            Some(f) if f > *valables.end() || !bonne(f) => Err(Erreur::CodeInconnu),
            Some(f) if f < *valables.start() => Err(Erreur::CodePerime),
            Some(_) => Ok(()),
            None if valables.clone().any(bonne) => Ok(()),
            None if (0..*valables.start()).any(bonne) => Err(Erreur::CodePerime),
            None => Err(Erreur::CodeInconnu),
        }
    }

    /// Une présence arrive. Elle entre si elle est signée par l'appareil accepté d'un inscrit,
    /// pour cette séance, avec un code que l'écran a montré, et avant la clôture.
    pub fn recevoir(&mut self, presence: &PresenceSignee, voie: Voie, maintenant: u64) -> Result<Recu, Erreur> {
        if matches!(voie, Voie::Ici | Voie::Notee) {
            return Err(Erreur::ChampInvalide);
        }
        if self.close() {
            return Err(Erreur::AppelClos);
        }
        if &presence.seance != self.seance() {
            return Err(Erreur::AutreSeance);
        }
        presence.verifier_signature()?;
        self.inscrit(&presence.cle)?;
        if self.a_signe(&presence.cle) {
            return Ok(Recu::Deja);
        }
        self.verifier_code(presence, voie, maintenant)?;
        self.ajouter(Evenement::Presence { voie, presence: presence.clone() }, maintenant, None)?;
        Ok(Recu::Nouvelle)
    }

    /// L'apprenant n'a pas de téléphone : il signe sur celui du formateur. La feuille le dit.
    pub fn signer_ici(&mut self, membre: &ClePublique, maintenant: u64) -> Result<Recu, Erreur> {
        if self.close() {
            return Err(Erreur::AppelClos);
        }
        self.inscrit(membre).map_err(|_| Erreur::MembreInconnu)?;
        if self.a_signe(membre) {
            return Ok(Recu::Deja);
        }
        self.ajouter(Evenement::Ici { membre: membre.clone() }, maintenant, None)?;
        Ok(Recu::Nouvelle)
    }

    pub fn noter_retard(&mut self, membre: &ClePublique, heure: u64, maintenant: u64) -> Result<(), Erreur> {
        self.noter(Evenement::Retard { membre: membre.clone(), heure }, membre, maintenant)
    }

    pub fn noter_depart(&mut self, membre: &ClePublique, heure: u64, maintenant: u64) -> Result<(), Erreur> {
        self.noter(Evenement::Depart { membre: membre.clone(), heure }, membre, maintenant)
    }

    fn noter(&mut self, evenement: Evenement, membre: &ClePublique, maintenant: u64) -> Result<(), Erreur> {
        if self.close() {
            return Err(Erreur::AppelClos);
        }
        self.inscrit(membre).map_err(|_| Erreur::MembreInconnu)?;
        self.ajouter(evenement, maintenant, None)
    }

    /// Le formateur clôt et contresigne. Chaque case vide devient une absence,
    /// et le secret de l'appel est révélé pour que chacun puisse revérifier les codes.
    pub fn clore(&mut self, formateur: &CleAppareil, maintenant: u64) -> Result<(u32, u32), Erreur> {
        if self.close() {
            return Err(Erreur::AppelClos);
        }
        if &formateur.publique() != self.ouverture().1 {
            return Err(Erreur::PasLeFormateur);
        }
        let secret = self.secret.clone().ok_or(Erreur::AppelClos)?;
        let inscrits = self.ouverture().2.len() as u32;
        let presents = self.ouverture().2.iter().filter(|i| self.a_signe(&i.cle)).count() as u32;
        let signature = Signature([0u8; 64]);
        self.ajouter(Evenement::Cloture { presents, absents: inscrits - presents, secret, signature }, maintenant, Some(formateur))?;
        Ok((presents, inscrits - presents))
    }

    /// Annule la clôture, dans les trente secondes, si rien n'a été ajouté depuis.
    pub fn annuler_cloture(&mut self, maintenant: u64) -> Result<(), Erreur> {
        match self.lignes.last() {
            Some(Ligne { evenement: Evenement::Cloture { .. }, quand, .. }) if maintenant.saturating_sub(*quand) <= ANNULER_CLOTURE_MS => {
                self.ajouter(Evenement::Reouverture, maintenant, None)
            }
            Some(Ligne { evenement: Evenement::Cloture { .. }, .. }) | Some(Ligne { evenement: Evenement::Correction { .. }, .. }) => {
                Err(Erreur::ClotureDefinitive)
            }
            _ => Err(Erreur::AppelOuvert),
        }
    }

    /// Après la clôture, seul le formateur corrige, et la correction reste visible.
    pub fn corriger(
        &mut self,
        formateur: &CleAppareil,
        membre: &ClePublique,
        correction: Correction,
        maintenant: u64,
    ) -> Result<(), Erreur> {
        if !self.close() {
            return Err(Erreur::AppelOuvert);
        }
        if &formateur.publique() != self.ouverture().1 {
            return Err(Erreur::PasLeFormateur);
        }
        if !self.se_corrige() {
            return Err(Erreur::ClotureDefinitive);
        }
        self.inscrit(membre).map_err(|_| Erreur::MembreInconnu)?;
        let correction = Correction { motif: correction.motif.filter(|m| m != RIEN), ..correction };
        correction.verifier(maintenant)?;
        let signature = Signature([0u8; 64]);
        self.ajouter(Evenement::Correction { membre: membre.clone(), correction, signature }, maintenant, Some(formateur))
    }

    /// Chaque inscrit et son état, dans l'ordre de l'ouverture.
    pub fn etat(&self) -> Vec<EtatMembre> {
        let close = self.close();
        self.ouverture()
            .2
            .iter()
            .map(|i| {
                let mut etat = EtatMembre {
                    prenom: i.prenom.clone(),
                    nom: i.nom.clone(),
                    cle: i.cle.clone(),
                    presence: if close { EtatPresence::Absent } else { EtatPresence::PasEncore },
                    retard: None,
                    depart: None,
                    corrections: 0,
                };
                let signee = self.signature_de(&i.cle).map(|(_, l, voie)| EtatPresence::Present { quand: l.quand, voie });
                etat.presence = signee.unwrap_or(etat.presence);
                for l in &self.lignes {
                    match &l.evenement {
                        Evenement::Retard { membre, heure } if *membre == i.cle => etat.retard = Some(*heure),
                        Evenement::Depart { membre, heure } if *membre == i.cle => etat.depart = Some(*heure),
                        Evenement::Correction { membre, correction, .. } if *membre == i.cle => {
                            etat.corrections += 1;
                            etat.presence = match correction.present {
                                true => signee.unwrap_or(EtatPresence::Present { quand: l.quand, voie: Voie::Notee }),
                                false => EtatPresence::Absent,
                            };
                            // Dans la première version, une correction ne dit rien des heures.
                            if self.entete == ENTETE {
                                (etat.retard, etat.depart) = (correction.arrivee, correction.depart);
                            }
                        }
                        _ => {}
                    }
                }
                etat
            })
            .collect()
    }

    /// La signature d'un inscrit, telle que le journal la garde. Une correction ne l'efface pas.
    pub fn preuve_de(&self, cle: &ClePublique) -> Option<PreuveDePresence> {
        let (ligne, l, voie) = self.signature_de(cle)?;
        let telephone = match &l.evenement {
            Evenement::Presence { presence, .. } => {
                let montre = self.fenetre_du_code(presence, voie, l.quand).map(|f| self.ouverture().3 + f * PAS_DU_QR_MS);
                Some(SigneeAuTelephone { signee: presence.heure, code: presence.code.clone(), montre })
            }
            _ => None,
        };
        Some(PreuveDePresence { ligne, recue: l.quand, voie, telephone })
    }

    pub fn corrections_de(&self, cle: &ClePublique) -> Vec<CorrectionDePresence> {
        let lignes = self.lignes.iter().enumerate();
        lignes
            .filter_map(|(rang, l)| match &l.evenement {
                Evenement::Correction { membre, correction, .. } if membre == cle => {
                    Some(CorrectionDePresence { ligne: rang, quand: l.quand, correction: correction.clone() })
                }
                _ => None,
            })
            .collect()
    }

    /// Combien ont signé, sur combien d'inscrits. C'est tout ce que voit la salle.
    pub fn compte(&self) -> (u32, u32) {
        let inscrits = self.ouverture().2;
        let presents = inscrits.iter().filter(|i| self.a_signe(&i.cle)).count();
        (presents as u32, inscrits.len() as u32)
    }

    /// L'empreinte de la dernière ligne : c'est elle qui part au registre public.
    pub fn empreinte(&self) -> String {
        hex(&self.lignes.last().expect("une feuille a toujours son ouverture").empreinte)
    }

    pub fn lignes(&self) -> &[Ligne] {
        &self.lignes
    }

    /// La ligne que date une preuve du registre, et tout ce qui la précède avec elle.
    pub fn ligne_de(&self, empreinte: &[u8; 32]) -> Option<usize> {
        self.lignes.iter().position(|l| l.empreinte == *empreinte)
    }

    /// Le journal en texte, une ligne par événement : c'est ce que gardent le formateur,
    /// le centre et l'apprenant, et ce qui prouve la feuille.
    pub fn journal(&self) -> String {
        let mut t = String::from(self.entete);
        for l in &self.lignes {
            t.push('\n');
            t.push_str(&l.texte);
        }
        t
    }

    /// Relit un journal, en vérifiant chaque ligne comme à son arrivée.
    /// Le secret de l'appel, s'il est connu, permet de continuer l'appel.
    pub fn relire(journal: &str, secret: Option<SecretDeSeance>) -> Result<Self, Erreur> {
        Self::lire(journal, secret, true)
    }

    /// Relit un journal déjà vérifié, dont on a gardé l'empreinte : si elle est la même, rien n'a
    /// changé. Vérifier de nouveau chaque signature prendrait deux secondes pour un mois de cours.
    pub fn relire_connue(journal: &str, empreinte: &str) -> Result<Self, Erreur> {
        let feuille = Self::lire(journal, None, false)?;
        if feuille.empreinte() == empreinte { Ok(feuille) } else { Err(Erreur::JournalAbime) }
    }

    fn lire(journal: &str, secret: Option<SecretDeSeance>, verifier: bool) -> Result<Self, Erreur> {
        let mut lignes = journal.split('\n');
        let entete = match lignes.next() {
            Some(ENTETE) => ENTETE,
            Some(ANCIEN_ENTETE) => ANCIEN_ENTETE,
            _ => return Err(Erreur::JournalAbime),
        };
        let lues: Vec<(u64, Evenement, String)> = lignes
            .enumerate()
            .map(|(n, texte)| {
                let champs: Vec<&str> = texte.split('\t').collect();
                if champs.len() < 3 || champs[0] != n.to_string() {
                    return Err(Erreur::JournalAbime);
                }
                let quand = champs[1].parse().map_err(|_| Erreur::JournalAbime)?;
                Ok((quand, Evenement::lire(&champs[2..], entete)?, texte.to_owned()))
            })
            .collect::<Result<_, Erreur>>()?;
        let revele = lues.iter().rev().find_map(|(_, e, _)| match e {
            Evenement::Cloture { secret, .. } => Some(secret.clone()),
            _ => None,
        });
        let Some((_, Evenement::Ouverture { engagement, formateur, .. }, _)) = lues.first() else {
            return Err(Erreur::JournalAbime);
        };
        let secret = revele.or(secret);
        if secret.as_ref().is_some_and(|s| &s.engagement() != engagement) {
            return Err(Erreur::JournalAbime);
        }
        let formateur = formateur.clone();
        let mut feuille = Feuille { entete, secret, lignes: Vec::new() };
        for (quand, evenement, texte) in lues {
            let precedente = feuille.lignes.last().map_or([0u8; 32], |l| l.empreinte);
            if verifier {
                feuille.verifier_ligne(&evenement, quand, &precedente, &texte, &formateur)?;
            }
            feuille.lignes.push(Ligne { quand, empreinte: empreinte_de(entete, &precedente, &texte), texte, evenement });
        }
        Ok(feuille)
    }

    fn verifier_ligne(
        &self,
        evenement: &Evenement,
        quand: u64,
        precedente: &[u8; 32],
        texte: &str,
        formateur: &ClePublique,
    ) -> Result<(), Erreur> {
        let abime = |_| Erreur::JournalAbime;
        if let Some(signature) = evenement.signature() {
            let sans = texte.rsplit_once('\t').ok_or(Erreur::JournalAbime)?.0;
            formateur.verifier(&empreinte_de(self.entete, precedente, sans), signature).map_err(abime)?;
        }
        if self.lignes.is_empty() != matches!(evenement, Evenement::Ouverture { .. }) {
            return Err(Erreur::JournalAbime);
        }
        let mut essai = self.clone();
        match evenement {
            Evenement::Ouverture { .. } => Ok(()),
            Evenement::Presence { voie, presence } => match essai.recevoir(presence, *voie, quand).map_err(abime)? {
                Recu::Nouvelle => Ok(()),
                Recu::Deja => Err(Erreur::JournalAbime),
            },
            Evenement::Ici { membre } => match essai.signer_ici(membre, quand).map_err(abime)? {
                Recu::Nouvelle => Ok(()),
                Recu::Deja => Err(Erreur::JournalAbime),
            },
            Evenement::Retard { membre, .. } | Evenement::Depart { membre, .. } => {
                if self.close() {
                    return Err(Erreur::JournalAbime);
                }
                self.inscrit(membre).map_err(abime)
            }
            Evenement::Cloture { presents, absents, .. } => {
                let (p, total) = self.compte();
                if self.close() || *presents != p || *absents != total - p {
                    return Err(Erreur::JournalAbime);
                }
                Ok(())
            }
            Evenement::Reouverture => essai.annuler_cloture(quand).map_err(abime),
            Evenement::Correction { membre, correction, .. } => {
                if !self.close() {
                    return Err(Erreur::JournalAbime);
                }
                self.inscrit(membre).and_then(|_| correction.verifier(quand)).map_err(abime)
            }
        }
    }
}

/// Vérifie un journal reçu, sans rien savoir de plus : les empreintes, les signatures,
/// les codes une fois le secret révélé. Rend l'empreinte de la dernière ligne.
pub fn verifier_journal(journal: &str) -> Result<String, Erreur> {
    Feuille::relire(journal, None).map(|f| f.empreinte())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classe::CodeDeClasse;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    #[test]
    fn une_correction_a_les_champs_de_sa_version() {
        let sans_heure = Correction { present: false, arrivee: None, depart: None, motif: Some("-".into()) };
        assert_eq!(Correction::lire("absent", &["-"], ANCIEN_ENTETE), Ok(sans_heure));
        let avec = Correction { present: true, arrivee: Some(40), depart: None, motif: None };
        assert_eq!(Correction::lire("present", &["40", "-", "-"], ENTETE), Ok(avec.clone()));
        assert_eq!(avec.champs(), ["present", "40", "-", "-"]);
        for (etat, champs, entete) in [
            ("present", &["40", "-", "-"][..], ANCIEN_ENTETE),
            ("present", &["vu en salle"], ENTETE),
            ("present", &["tard", "-", "-"], ENTETE),
            ("présent", &["40", "-", "-"], ENTETE),
        ] {
            assert_eq!(Correction::lire(etat, champs, entete), Err(Erreur::JournalAbime), "{etat} {champs:?} {entete}");
        }
    }

    const NEUF_HEURES: u64 = 1_763_366_400_000;
    const MINUTE: u64 = 60_000;

    fn ouverte() -> (Feuille, CleAppareil, CleAppareil) {
        let [awa, lea] = [(); 2].map(|_| CleAppareil::nouvelle().unwrap());
        let membre = Membre { prenom: "Léa".into(), nom: "Martin".into(), cle: lea.publique(), boite: lea.boite() };
        let classe = CodeDeClasse::lire("RJ4KP 7MX2D W8QHN").unwrap().secrets();
        (Feuille::ouvrir(&classe, "2026-11-17", Demi::Matin, &awa, &[membre], NEUF_HEURES).unwrap(), awa, lea)
    }

    /// Un appel clos à 9 h 12, où un retard a été noté.
    fn close(entete: &'static str) -> (Feuille, CleAppareil, ClePublique) {
        let (mut feuille, awa, lea) = ouverte();
        feuille.entete = entete;
        feuille.noter_retard(&lea.publique(), NEUF_HEURES + 5 * MINUTE, NEUF_HEURES + 5 * MINUTE).unwrap();
        feuille.clore(&awa, NEUF_HEURES + 12 * MINUTE).unwrap();
        (feuille, awa, lea.publique())
    }

    fn ecrire(feuille: &mut Feuille, awa: &CleAppareil, membre: &ClePublique, correction: Correction) {
        let ligne = Evenement::Correction { membre: membre.clone(), correction, signature: Signature([0u8; 64]) };
        feuille.ajouter(ligne, NEUF_HEURES + 60 * MINUTE, Some(awa)).unwrap();
    }

    #[test]
    fn dans_la_premiere_version_une_correction_garde_le_retard() {
        let vue = Correction { present: true, arrivee: None, depart: None, motif: Some("vue en salle".into()) };
        for (entete, retard) in [(ANCIEN_ENTETE, Some(NEUF_HEURES + 5 * MINUTE)), (ENTETE, None)] {
            let (mut feuille, awa, lea) = close(entete);
            ecrire(&mut feuille, &awa, &lea, vue.clone());
            assert_eq!(feuille.etat()[0].retard, retard, "{entete}");
        }
    }

    /// Le formateur écrit son journal : seule la signature de l'apprenant prouve sa présence.
    #[test]
    fn une_presence_que_l_apprenant_n_a_pas_signee_ne_se_relit_pas() {
        let (feuille, awa, lea) = ouverte();
        let t = NEUF_HEURES + MINUTE;
        let qr = feuille.qr(t).unwrap();
        let vraie = PresenceSignee::depuis_qr(&lea, &qr, t).unwrap();
        let fausse = PresenceSignee { signature: PresenceSignee::depuis_qr(&awa, &qr, t).unwrap().signature, ..vraie.clone() };
        let close_avec = |presence: PresenceSignee| {
            let mut feuille = feuille.clone();
            feuille.ajouter(Evenement::Presence { voie: Voie::Reseau, presence }, t, None).unwrap();
            feuille.clore(&awa, NEUF_HEURES + 12 * MINUTE).unwrap();
            feuille
        };
        assert!(Feuille::relire(&close_avec(vraie).journal(), None).is_ok());
        let triche = close_avec(fausse);
        assert_eq!(Feuille::relire(&triche.journal(), None).err(), Some(Erreur::JournalAbime));
        // Une feuille connue ne se vérifie pas deux fois : son empreinte suffit.
        assert!(Feuille::relire_connue(&triche.journal(), &triche.empreinte()).is_ok());
    }

    /// Le formateur signe ce qu'il veut avec sa clé : qui relit refait les vérifications.
    #[test]
    fn une_correction_signee_mais_impossible_ne_se_relit_pas() {
        let a = |minutes: u64| Some(NEUF_HEURES + minutes * MINUTE);
        let vue = Correction { present: true, arrivee: a(40), depart: a(60), motif: None };
        let relire = |correction: Correction| {
            let (mut feuille, awa, lea) = close(ENTETE);
            ecrire(&mut feuille, &awa, &lea, correction);
            Feuille::relire(&feuille.journal(), None).map(|_| ())
        };
        assert_eq!(relire(vue.clone()), Ok(()));
        for impossible in [
            Correction { depart: a(61), ..vue.clone() },
            Correction { arrivee: a(60), ..vue.clone() },
            Correction { present: false, ..vue.clone() },
            Correction { arrivee: None, depart: None, ..vue },
        ] {
            assert_eq!(relire(impossible.clone()), Err(Erreur::JournalAbime), "{impossible:?}");
        }
    }
}
