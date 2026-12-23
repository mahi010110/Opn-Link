//! Ce que seuls un responsable et l'écran de la salle appellent : ouvrir une classe, tenir un
//! appel, publier, écrire à un tuteur.

use wasm_bindgen::prelude::*;

use super::{Appareil, demi, heure, secrets};
use crate::annonce::{AnnonceDeLAppel, EtatDeLAppel, ProchainCours};
use crate::annonce_de_la_classe::AnnonceDeLaClasse;
use crate::appel::{self, Presence};
use crate::classe::{Acceptation, CodeDeClasse, Membre};
use crate::cles::{CleAppareil, ClePublique};
use crate::demande_suivie::{DemandeSuivie, Reponse};
use crate::document::{Destinataires, Document, Usage};
use crate::encodage::hex;
use crate::entree::{Demande, Porte, Responsable, Role};
use crate::erreur::Erreur;
use crate::feuille::{self, Correction, EtatPresence, Feuille, Recu, Voie};
use crate::fichier::Fichier;
use crate::fil::SecretDuFil;
use crate::identite::{Identite, Telephone};
use crate::recherche::{Point, Question, Questionnaire, Recherche};
use crate::registre::{Depot, PreuveDuRegistre};
use crate::responsables::{EntreResponsables, Passation};
use crate::retrait::Retrait;
use crate::signature_de_document::{RecuDeSignature, SignatureDeDocument, Trace};
use crate::support::{Contenu, Lecteurs, Support};
use crate::tuteur::{Case, CleDuTuteur, Partage, PourLeTuteur};

#[wasm_bindgen]
impl Appareil {
    /// Accepte une demande d'entrée. Rend l'acceptation signée, à remettre à l'apprenant.
    pub fn accepter(&self, code: &str, demande: &str, maintenant: f64) -> Result<String, Erreur> {
        let classe = secrets(code)?;
        let demande = Demande::lire(&classe, demande)?;
        Acceptation::signer(&classe, demande.membre, &self.0, heure(maintenant))?.texte(&classe)
    }

    /// Le chef passe la main à un autre responsable. La passation voyage comme la porte.
    pub fn passer_la_main(&self, code: &str, nouveau: &str, maintenant: f64) -> Result<String, Erreur> {
        Passation::signer(&secrets(code)?, &self.0, &ClePublique::lire(nouveau)?, heure(maintenant))
    }

    /// Signe qu'une pièce d'identité à ce nom va avec le téléphone qui montre ce QR.
    pub fn verifier_identite(&self, code: &str, qr: &str, prenom: &str, nom: &str, maintenant: f64) -> Result<String, Erreur> {
        let (classe, quand) = (secrets(code)?, heure(maintenant));
        Identite::signer(&classe, prenom, nom, &Telephone::lire(&classe, qr, quand)?, &self.0, quand)
    }

    /// Une lettre aux autres responsables, signée : leurs boîtes sont dans la porte, que tous lisent.
    pub fn ecrire_aux_responsables(&self, code: &str, contenu: &str, maintenant: f64) -> Result<String, Erreur> {
        EntreResponsables::signer(&secrets(code)?, &self.0, contenu, heure(maintenant))
    }

    /// Le responsable dit à la classe, sur le fil, la date et la demi-journée du prochain cours.
    pub fn prochain_cours(&self, fil: &str, date: &str, demi_journee: &str, maintenant: f64) -> Result<String, Erreur> {
        let fil = SecretDuFil::lire(fil)?;
        ProchainCours::signer(&fil, date, demi(demi_journee)?, &self.0, heure(maintenant))?.texte(&fil)
    }

    /// Le responsable publie une annonce à la classe, ou une nouvelle version de la sienne : même
    /// identifiant, même heure de création. Elle arrive à l'heure dite, avec le fichier qu'on y joint.
    #[allow(clippy::too_many_arguments)]
    pub fn publier_annonce(
        &self,
        fil: &str,
        id: &str,
        creee: f64,
        texte: &str,
        maintenant: f64,
        arrivee: f64,
        joint: Option<String>,
    ) -> Result<String, Erreur> {
        let fil = SecretDuFil::lire(fil)?;
        let joint = joint.map(|j| Fichier::lire(&j)).transpose()?;
        AnnonceDeLaClasse::publier(&fil, id, heure(creee), texte, joint.as_ref(), &self.0, heure(maintenant), heure(arrivee))?.texte(&fil)
    }

    /// Le responsable retire une annonce, la sienne ou celle d'un autre.
    pub fn retirer_annonce(&self, fil: &str, id: &str, auteur: &str, creee: f64, maintenant: f64) -> Result<String, Erreur> {
        let fil = SecretDuFil::lire(fil)?;
        AnnonceDeLaClasse::retirer(&fil, id, &ClePublique::lire(auteur)?, heure(creee), &self.0, heure(maintenant))?.texte(&fil)
    }

    /// Le responsable envoie un document à la classe (`classe`) ou à quelques personnes
    /// (`personnes`), à signer (`a-signer`, ou `a-signer-pour-le-centre` s'il lui est réservé) avant un
    /// jour ou non, ou à garder (`a-garder`).
    #[allow(clippy::too_many_arguments)]
    pub fn envoyer_document(
        &self,
        code: &str,
        id: &str,
        envoi: &str,
        pour: &str,
        usage: &str,
        avant: Option<String>,
        titre: &str,
        fichier: &str,
        maintenant: f64,
        arrivee: f64,
    ) -> Result<String, Erreur> {
        Document {
            id: id.into(),
            envoi: envoi.into(),
            par: self.0.publique(),
            quand: heure(maintenant),
            arrivee: heure(arrivee),
            pour: Destinataires::lire(pour)?,
            usage: Usage::lire(usage)?,
            avant,
            titre: titre.into(),
            fichier: Fichier::lire(fichier)?,
        }
        .signer(&secrets(code)?, &self.0)
    }

    /// Le responsable demande quelque chose à la classe (`classe`) ou à quelques personnes
    /// (`personnes`), avant un jour ou non.
    #[allow(clippy::too_many_arguments)]
    pub fn demander(
        &self,
        code: &str,
        id: &str,
        pour: &str,
        avant: Option<String>,
        titre: &str,
        texte: Option<String>,
        maintenant: f64,
        arrivee: f64,
    ) -> Result<String, Erreur> {
        DemandeSuivie {
            id: id.into(),
            par: self.0.publique(),
            quand: heure(maintenant),
            arrivee: heure(arrivee),
            pour: Destinataires::lire(pour)?,
            avant,
            titre: titre.into(),
            texte,
        }
        .signer(&secrets(code)?, &self.0)
    }

    /// Le responsable dépose un support pour la classe (`classe`), ou pour les responsables seulement
    /// (`responsables`). `contenu` est le texte d'un fichier, ou un lien.
    #[allow(clippy::too_many_arguments)]
    pub fn deposer_support(
        &self,
        code: &str,
        id: &str,
        pour: &str,
        titre: &str,
        contenu: &str,
        maintenant: f64,
        arrivee: f64,
    ) -> Result<String, Erreur> {
        Support {
            id: id.into(),
            par: self.0.publique(),
            quand: heure(maintenant),
            arrivee: heure(arrivee),
            pour: Lecteurs::lire(pour)?,
            titre: titre.into(),
            contenu: Contenu::lire(contenu)?,
        }
        .signer(&secrets(code)?, &self.0)
    }

    /// Le responsable retire un document, une demande ou un support, le sien ou celui d'un autre.
    pub fn retirer(&self, code: &str, id: &str, maintenant: f64) -> Result<String, Erreur> {
        Retrait::signer(&secrets(code)?, &self.0, id, heure(maintenant))
    }

    /// Le responsable contresigne le document qu'un apprenant a signé.
    #[allow(clippy::too_many_arguments)]
    pub fn contresigner(
        &self,
        code: &str,
        signature: &str,
        prenom: &str,
        nom: &str,
        maniere: &str,
        trace: &str,
        maintenant: f64,
    ) -> Result<String, Erreur> {
        let trace = Trace::lire(maniere, trace)?;
        SignatureDeDocument::contresigner(&secrets(code)?, signature, &self.0, prenom, nom, trace, heure(maintenant))
    }

    /// Le reçu que cet appareil rend à l'apprenant dont il a reçu la signature.
    pub fn recu_de_signature(&self, code: &str, signature: &str, maintenant: f64) -> Result<String, Erreur> {
        RecuDeSignature::signer(&secrets(code)?, signature, &self.0, heure(maintenant))
    }
}

/// Un identifiant neuf, pour une annonce, un document, une demande ou un support.
#[wasm_bindgen]
pub fn nouvel_identifiant() -> Result<String, Erreur> {
    crate::encodage::nouvel_identifiant()
}

/// La réponse d'un apprenant à une demande. Sans texte ni fichier, il dit que c'est fait.
#[wasm_bindgen(getter_with_clone)]
pub struct ReponseJs {
    pub demande: String,
    pub de: String,
    pub quand: f64,
    pub texte: Option<String>,
    /// Le texte de son fichier.
    pub fichier: Option<String>,
}

/// Relit une réponse, et vérifie que l'apprenant qu'elle porte l'a signée.
#[wasm_bindgen]
pub fn lire_reponse(code: &str, texte: &str) -> Result<ReponseJs, Erreur> {
    let r = Reponse::lire(&secrets(code)?, texte)?;
    Ok(ReponseJs { demande: r.demande, de: r.de.texte(), quand: r.quand as f64, texte: r.texte, fichier: r.fichier.map(|f| f.texte()) })
}

/// Le réglage de la porte qui allume le suivi de la recherche, avec son questionnaire. `recherche`
/// vaut `alternance` ou `stage`.
#[wasm_bindgen]
pub fn regler_la_recherche(recherche: &str, semaines: u8, depuis: &str, questions: Vec<String>) -> Result<String, Erreur> {
    let questions = questions.iter().map(|q| Question::lire(q)).collect::<Result<_, _>>()?;
    Questionnaire { recherche: Recherche::lire(recherche)?, semaines, depuis: depuis.into(), questions }.reglage()
}

/// Le point d'un apprenant sur sa recherche.
#[wasm_bindgen(getter_with_clone)]
pub struct PointJs {
    pub de: String,
    /// Le lundi où commence la période.
    pub periode: String,
    pub quand: f64,
    /// `avance`, `bloque` ou `trouve`.
    pub avancee: String,
    /// Les questions, comme dans le questionnaire, et ses réponses, dans le même ordre.
    pub questions: Vec<String>,
    pub reponses: Vec<String>,
    /// Le texte du fichier joint.
    pub preuve: Option<String>,
}

/// Relit un point, et vérifie que l'apprenant qu'il porte l'a signé.
#[wasm_bindgen]
pub fn lire_point(code: &str, texte: &str) -> Result<PointJs, Erreur> {
    let p = Point::lire(&secrets(code)?, texte)?;
    Ok(PointJs {
        de: p.de.texte(),
        periode: p.periode,
        quand: p.quand as f64,
        avancee: p.avancee.texte().into(),
        questions: p.reponses.iter().map(|r| r.question.texte()).collect::<Result<_, _>>()?,
        reponses: p.reponses.into_iter().map(|r| r.reponse).collect(),
        preuve: p.preuve.map(|f| f.texte()),
    })
}

/// Un code de classe neuf, tel qu'on l'affiche.
#[wasm_bindgen]
pub fn nouveau_code_de_classe() -> Result<String, Erreur> {
    Ok(CodeDeClasse::nouveau()?.affiche())
}

/// Le chef signe la porte, avec les réglages allumés. Les responsables arrivent en texte : une ligne
/// chacun, prénom, nom, rôle, clé et boîte séparés par des tabulations, le chef en premier.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn signer_porte(
    code: &str,
    nom: &str,
    centre: &str,
    matin: &str,
    apres_midi: &str,
    reglages: Vec<String>,
    responsables: &str,
    chef: &Appareil,
    maintenant: f64,
) -> Result<String, Erreur> {
    let responsables = responsables
        .lines()
        .filter(|l| !l.is_empty())
        .map(|l| match l.split('\t').collect::<Vec<_>>()[..] {
            [prenom, nom, role, cle, boite] => Ok(Responsable {
                prenom: prenom.into(),
                nom: nom.into(),
                role: Role::lire(role)?,
                cle: ClePublique::lire(cle)?,
                boite: ClePublique::lire(boite)?,
            }),
            _ => Err(Erreur::ChampInvalide),
        })
        .collect::<Result<Vec<_>, Erreur>>()?;
    let reglages: Vec<&str> = reglages.iter().map(String::as_str).collect();
    Porte::signer(&secrets(code)?, nom, centre, matin, apres_midi, &reglages, &responsables, &chef.0, heure(maintenant))
}

/// Chiffre pour qui a le code de la classe : c'est ainsi que voyage la porte.
#[wasm_bindgen]
pub fn chiffrer_pour_la_classe(code: &str, texte: &str) -> Result<String, Erreur> {
    secrets(code)?.chiffrer(texte.as_bytes())
}

#[wasm_bindgen]
pub fn nouveau_secret_du_fil() -> Result<String, Erreur> {
    Ok(SecretDuFil::nouveau()?.texte())
}

#[wasm_bindgen]
pub fn chiffrer_pour_le_fil(secret: &str, texte: &str) -> Result<String, Erreur> {
    SecretDuFil::lire(secret)?.chiffrer(texte.as_bytes())
}

/// La clé secrète d'un lien neuf, pour le tuteur d'un apprenti. Seuls les responsables la gardent.
#[wasm_bindgen]
pub fn nouvelle_cle_de_tuteur() -> Result<String, Erreur> {
    Ok(CleDuTuteur::nouvelle()?.texte())
}

/// Ce que porte l'adresse que reçoit le tuteur.
#[wasm_bindgen]
pub fn lien_du_tuteur(cle: &str) -> Result<String, Erreur> {
    Ok(CleDuTuteur::lire(cle)?.lien().texte())
}

/// Ce que lit le tuteur d'un apprenti, signé par la clé de son lien et chiffré pour lui. Une ligne
/// par demi-journée : `2026-11-17 matin absent`, `justifiee`, ou l'heure de la présence. Sans
/// premier jour, le partage est arrêté.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn ecrire_au_tuteur(
    cle: &str,
    prenom: &str,
    nom: &str,
    classe: &str,
    centre: &str,
    adresse: Option<String>,
    depuis: Option<String>,
    cases: Vec<String>,
    maintenant: f64,
) -> Result<String, Erreur> {
    let cle = CleDuTuteur::lire(cle)?;
    let partage = match depuis {
        Some(depuis) => Partage::EnCours { depuis, cases: cases.iter().map(|c| Case::lire(c)).collect::<Result<_, Erreur>>()? },
        None => Partage::Arrete,
    };
    let texte = PourLeTuteur {
        prenom: prenom.into(),
        nom: nom.into(),
        classe: classe.into(),
        centre: centre.into(),
        adresse,
        quand: heure(maintenant),
        partage,
    }
    .signer(&cle)?;
    cle.lien().chiffrer(texte.as_bytes())
}

/// Une clé publique sous sa forme longue, celle qui se compare.
#[wasm_bindgen]
pub fn cle_longue(cle: &str) -> Result<String, Erreur> {
    Ok(ClePublique::lire(cle)?.texte())
}

/// La clé du téléphone qui montre ce QR, pour savoir à qui il est.
#[wasm_bindgen]
pub fn cle_du_telephone(code: &str, qr: &str, maintenant: f64) -> Result<String, Erreur> {
    Ok(Telephone::lire(&secrets(code)?, qr, heure(maintenant))?.cle.texte())
}

/// La clé de l'appareil qui a signé une présence, pour savoir qui elle concerne.
#[wasm_bindgen]
pub fn cle_de_la_presence(presence: &str) -> Result<String, Erreur> {
    Ok(Presence::lire(presence)?.cle.texte())
}

/// La séance d'une présence : chaque responsable la reçoit, seul celui qui tient cet appel répond.
#[wasm_bindgen]
pub fn seance_de_la_presence(presence: &str) -> Result<String, Erreur> {
    Ok(Presence::lire(presence)?.seance.texte().to_owned())
}

#[wasm_bindgen]
pub fn verifier_journal(journal: &str) -> Result<String, Erreur> {
    feuille::verifier_journal(journal)
}

#[wasm_bindgen]
pub fn pas_du_qr() -> f64 {
    appel::PAS_DU_QR_MS as f64
}

/// Ce que montre l'écran de la salle à un instant.
#[wasm_bindgen(getter_with_clone)]
pub struct QrDeLaSalle {
    pub texte: String,
    pub code: String,
}

/// Un inscrit et son état, pour la liste du formateur.
#[derive(Clone)]
#[wasm_bindgen(getter_with_clone)]
pub struct Ligne {
    pub prenom: String,
    pub nom: String,
    pub cle: String,
    /// `pas-encore`, `present` ou `absent`.
    pub etat: String,
    /// `reseau`, `qr`, `ici` ou `notee` pour une présence, sinon vide.
    pub voie: String,
    pub quand: f64,
    pub retard: Option<f64>,
    pub depart: Option<f64>,
    /// Combien de corrections parlent de lui.
    pub corrections: u32,
}

/// Ce qui prouve la présence d'un apprenant.
#[wasm_bindgen(getter_with_clone, js_name = PreuveDePresence)]
pub struct PreuveJs {
    /// Sa ligne dans le journal.
    pub ligne: u32,
    /// Quand l'appareil du formateur l'a reçue.
    pub recue: f64,
    /// `reseau`, `qr` ou `ici`.
    pub voie: String,
    /// L'heure de son téléphone, et le code qu'il a signé. Rien quand la voie est `ici`.
    pub signee: Option<f64>,
    pub code: Option<String>,
    /// Depuis quand la salle voyait ce code, pendant dix secondes.
    pub montre: Option<f64>,
}

#[wasm_bindgen(getter_with_clone, js_name = CorrectionDePresence)]
pub struct CorrectionDePresenceJs {
    pub ligne: u32,
    pub quand: f64,
    pub present: bool,
    /// Ses heures, quand ce ne sont pas celles du cours.
    pub arrivee: Option<f64>,
    pub depart: Option<f64>,
    pub motif: Option<String>,
}

/// L'appel, tenu par l'appareil du formateur.
#[wasm_bindgen]
pub struct Appel {
    feuille: Feuille,
    formateur: CleAppareil,
}

/// Les inscrits arrivent en texte : une ligne par apprenant, prénom, nom, clé et boîte séparés par des tabulations.
fn lire_inscrits(texte: &str) -> Result<Vec<Membre>, Erreur> {
    texte
        .lines()
        .filter(|l| !l.is_empty())
        .map(|l| match l.split('\t').collect::<Vec<_>>()[..] {
            [prenom, nom, cle, boite] => {
                Ok(Membre { prenom: prenom.into(), nom: nom.into(), cle: ClePublique::lire(cle)?, boite: ClePublique::lire(boite)? })
            }
            _ => Err(Erreur::ChampInvalide),
        })
        .collect()
}

#[wasm_bindgen]
impl Appel {
    /// Le formateur lance l'appel d'une demi-journée.
    pub fn ouvrir(
        code: &str,
        date: &str,
        demi_journee: &str,
        formateur: &Appareil,
        inscrits: &str,
        maintenant: f64,
    ) -> Result<Appel, Erreur> {
        let secrets = secrets(code)?;
        let feuille = Feuille::ouvrir(&secrets, date, demi(demi_journee)?, &formateur.0, &lire_inscrits(inscrits)?, heure(maintenant))?;
        Ok(Appel { feuille, formateur: formateur.0.clone() })
    }

    /// Reprend un appel gardé : son journal et son secret.
    pub fn relire(journal: &str, secret: Option<String>, formateur: &Appareil) -> Result<Appel, Erreur> {
        let secret = secret.map(|s| appel::SecretDeSeance::lire(&s)).transpose()?;
        Ok(Appel { feuille: Feuille::relire(journal, secret)?, formateur: formateur.0.clone() })
    }

    /// Reprend une feuille close que cet appareil a déjà vérifiée, et dont il a gardé l'empreinte.
    pub fn relire_connue(journal: &str, empreinte: &str, formateur: &Appareil) -> Result<Appel, Erreur> {
        Ok(Appel { feuille: Feuille::relire_connue(journal, empreinte)?, formateur: formateur.0.clone() })
    }

    pub fn seance(&self) -> String {
        self.feuille.seance().texte().to_owned()
    }

    /// Le secret de l'appel, à garder avec le journal pour reprendre l'appel.
    pub fn secret(&self) -> Option<String> {
        self.feuille.secret().map(|s| s.texte())
    }

    pub fn qr(&self, maintenant: f64) -> Result<QrDeLaSalle, Erreur> {
        let qr = self.feuille.qr(heure(maintenant))?;
        Ok(QrDeLaSalle { texte: qr.texte(), code: qr.code })
    }

    /// Une présence arrive, par le réseau (`reseau`) ou lue dans le QR de l'apprenant (`qr`).
    /// Rend `nouvelle` ou `deja`.
    pub fn recevoir(&mut self, presence: &str, voie: &str, maintenant: f64) -> Result<String, Erreur> {
        let voie = match voie {
            "reseau" => Voie::Reseau,
            "qr" => Voie::QrLu,
            _ => return Err(Erreur::ChampInvalide),
        };
        recu(self.feuille.recevoir(&Presence::sans_verifier(presence)?, voie, heure(maintenant))?)
    }

    pub fn signer_ici(&mut self, cle: &str, maintenant: f64) -> Result<String, Erreur> {
        recu(self.feuille.signer_ici(&ClePublique::lire(cle)?, heure(maintenant))?)
    }

    pub fn noter_retard(&mut self, cle: &str, a: f64, maintenant: f64) -> Result<(), Erreur> {
        self.feuille.noter_retard(&ClePublique::lire(cle)?, heure(a), heure(maintenant))
    }

    pub fn noter_depart(&mut self, cle: &str, a: f64, maintenant: f64) -> Result<(), Erreur> {
        self.feuille.noter_depart(&ClePublique::lire(cle)?, heure(a), heure(maintenant))
    }

    /// Clôt et contresigne. Rend le nombre de présents et d'absents.
    pub fn clore(&mut self, maintenant: f64) -> Result<Vec<u32>, Erreur> {
        let (presents, absents) = self.feuille.clore(&self.formateur, heure(maintenant))?;
        Ok(vec![presents, absents])
    }

    pub fn annuler_cloture(&mut self, maintenant: f64) -> Result<(), Erreur> {
        self.feuille.annuler_cloture(heure(maintenant))
    }

    /// Le formateur corrige une feuille close. `arrivee` et `depart` : les heures de la personne, quand ce
    /// ne sont pas celles du cours. Sans heure, il faut un motif.
    pub fn corriger(
        &mut self,
        cle: &str,
        present: bool,
        arrivee: Option<f64>,
        depart: Option<f64>,
        motif: Option<String>,
        maintenant: f64,
    ) -> Result<(), Erreur> {
        let correction = Correction { present, arrivee: arrivee.map(heure), depart: depart.map(heure), motif };
        self.feuille.corriger(&self.formateur, &ClePublique::lire(cle)?, correction, heure(maintenant))
    }

    /// Une feuille close se corrige, sauf celles de la première version.
    pub fn se_corrige(&self) -> bool {
        self.feuille.se_corrige()
    }

    pub fn close(&self) -> bool {
        self.feuille.close()
    }

    /// Ce que le formateur dit à la classe sur le fil : l'appel est ouvert, ou clos.
    pub fn annonce(&self, fil: &str, maintenant: f64) -> Result<String, Erreur> {
        let etat = if self.feuille.close() { EtatDeLAppel::Clos } else { EtatDeLAppel::Ouvert };
        let fil = SecretDuFil::lire(fil)?;
        let f = &self.feuille;
        AnnonceDeLAppel::signer(&fil, f.seance(), f.date(), f.demi(), etat, &self.formateur, heure(maintenant))?.texte(&fil)
    }

    pub fn cloture_a(&self) -> Option<f64> {
        self.feuille.cloture_a().map(|h| h as f64)
    }

    pub fn date(&self) -> String {
        self.feuille.date().to_owned()
    }

    /// `matin` ou `apres-midi`.
    pub fn demi(&self) -> String {
        self.feuille.demi().texte().to_owned()
    }

    pub fn definitive(&self, maintenant: f64) -> bool {
        self.feuille.definitive(heure(maintenant))
    }

    /// Combien ont signé, et combien sont inscrits : tout ce que voit la salle.
    pub fn compte(&self) -> Vec<u32> {
        let (presents, inscrits) = self.feuille.compte();
        vec![presents, inscrits]
    }

    pub fn lignes(&self) -> Vec<Ligne> {
        lignes_de(&self.feuille)
    }

    /// Ce qui prouve la présence d'un apprenant, s'il a signé.
    pub fn preuve_de(&self, cle: &str) -> Result<Option<PreuveJs>, Erreur> {
        let preuve = self.feuille.preuve_de(&ClePublique::lire(cle)?);
        Ok(preuve.map(|p| PreuveJs {
            ligne: p.ligne as u32,
            recue: p.recue as f64,
            voie: p.voie.texte().into(),
            signee: p.telephone.as_ref().map(|t| t.signee as f64),
            montre: p.telephone.as_ref().and_then(|t| t.montre).map(|m| m as f64),
            code: p.telephone.map(|t| t.code),
        }))
    }

    /// Ce que le formateur a corrigé pour un apprenant, dans l'ordre.
    pub fn corrections_de(&self, cle: &str) -> Result<Vec<CorrectionDePresenceJs>, Erreur> {
        let corrections = self.feuille.corrections_de(&ClePublique::lire(cle)?);
        Ok(corrections
            .into_iter()
            .map(|c| CorrectionDePresenceJs {
                ligne: c.ligne as u32,
                quand: c.quand as f64,
                present: c.correction.present,
                arrivee: c.correction.arrivee.map(|h| h as f64),
                depart: c.correction.depart.map(|h| h as f64),
                motif: c.correction.motif,
            })
            .collect())
    }

    /// La ligne que date une preuve du registre, d'après son empreinte.
    pub fn ligne_de(&self, empreinte: &str) -> Result<Option<u32>, Erreur> {
        Ok(self.feuille.ligne_de(&une_empreinte(empreinte)?).map(|n| n as u32))
    }

    pub fn journal(&self) -> String {
        self.feuille.journal()
    }

    pub fn empreinte(&self) -> String {
        self.feuille.empreinte()
    }
}

fn lignes_de(feuille: &Feuille) -> Vec<Ligne> {
    feuille
        .etat()
        .into_iter()
        .map(|e| {
            let (etat, voie, quand) = match e.presence {
                EtatPresence::PasEncore => ("pas-encore", "", 0),
                EtatPresence::Absent => ("absent", "", 0),
                EtatPresence::Present { quand, voie } => ("present", voie.texte(), quand),
            };
            Ligne {
                prenom: e.prenom,
                nom: e.nom,
                cle: e.cle.texte(),
                etat: etat.into(),
                voie: voie.into(),
                quand: quand as f64,
                retard: e.retard.map(|h| h as f64),
                depart: e.depart.map(|h| h as f64),
                corrections: e.corrections,
            }
        })
        .collect()
}

/// Une feuille close, telle que la garde un responsable qui ne l'a pas tenue.
#[wasm_bindgen(getter_with_clone)]
pub struct FeuilleLue {
    pub seance: String,
    pub date: String,
    /// `matin` ou `apres-midi`.
    pub demi: String,
    /// La clé du formateur qui a tenu l'appel.
    pub formateur: String,
    pub cloture: f64,
    pub empreinte: String,
    /// Le nombre de lignes du journal : une correction en ajoute une.
    pub longueur: u32,
    pub lignes: Vec<Ligne>,
}

/// Relit le journal d'une feuille close de la classe, venu d'un autre responsable, et vérifie
/// chacune de ses lignes.
#[wasm_bindgen]
pub fn lire_feuille(code: &str, journal: &str) -> Result<FeuilleLue, Erreur> {
    let feuille = Feuille::relire(journal, None)?;
    if feuille.classe() != secrets(code)?.etiquette() {
        return Err(Erreur::AutreSeance);
    }
    let cloture = feuille.cloture_a().ok_or(Erreur::AppelOuvert)?;
    Ok(FeuilleLue {
        seance: feuille.seance().texte().to_owned(),
        date: feuille.date().to_owned(),
        demi: feuille.demi().texte().to_owned(),
        formateur: feuille.formateur().texte(),
        cloture: cloture as f64,
        empreinte: feuille.empreinte(),
        longueur: feuille.lignes().len() as u32,
        lignes: lignes_de(&feuille),
    })
}

fn recu(r: Recu) -> Result<String, Erreur> {
    Ok(match r {
        Recu::Nouvelle => "nouvelle",
        Recu::Deja => "deja",
    }
    .into())
}

fn de_hex(texte: &str) -> Result<Vec<u8>, Erreur> {
    let chiffre = |c: &u8| char::from(*c).to_digit(16).ok_or(Erreur::Encodage);
    let (paires, reste) = texte.as_bytes().as_chunks::<2>();
    if !reste.is_empty() {
        return Err(Erreur::Encodage);
    }
    paires.iter().map(|[a, b]| Ok((chiffre(a)? << 4 | chiffre(b)?) as u8)).collect()
}

/// L'empreinte d'une feuille, comme `Appel.empreinte` la donne.
fn une_empreinte(texte: &str) -> Result<[u8; 32], Erreur> {
    de_hex(texte)?.try_into().map_err(|_| Erreur::Encodage)
}

/// L'empreinte d'une feuille à dater au registre public.
#[wasm_bindgen]
pub struct DepotAuRegistre(Depot);

#[wasm_bindgen]
impl DepotAuRegistre {
    pub fn nouveau(empreinte: &str) -> Result<DepotAuRegistre, Erreur> {
        Ok(DepotAuRegistre(Depot::nouveau(une_empreinte(empreinte)?)?))
    }

    /// Les 32 octets à donner à chaque serveur du registre. Ils ne disent rien de la feuille.
    pub fn a_envoyer(&self) -> Vec<u8> {
        self.0.a_envoyer().to_vec()
    }

    /// Ajoute ce qu'un serveur a répondu.
    pub fn ajouter(&mut self, reponse: &[u8]) -> Result<(), Erreur> {
        self.0.ajouter(reponse)
    }

    /// La preuve, dès qu'un serveur a répondu.
    pub fn preuve(&self) -> Result<String, Erreur> {
        Ok(self.0.preuve()?.texte())
    }
}

/// Ce que dit une preuve du registre.
#[wasm_bindgen(getter_with_clone)]
pub struct PreuveDeDate {
    pub empreinte: String,
    /// À qui demander la suite, tant qu'aucun bloc ne date l'empreinte.
    pub promesses: Vec<PromesseDuRegistre>,
    /// Les blocs de la chaîne Bitcoin qui la datent.
    pub blocs: Vec<u32>,
}

#[wasm_bindgen(getter_with_clone)]
#[derive(Clone)]
pub struct PromesseDuRegistre {
    pub serveur: String,
    /// En hexadécimal, comme dans l'adresse où demander la suite.
    pub message: String,
}

#[wasm_bindgen]
pub fn lire_preuve(preuve: &str) -> Result<PreuveDeDate, Erreur> {
    let preuve = PreuveDuRegistre::lire_texte(preuve)?;
    let promesses = preuve.promesses().into_iter().map(|p| PromesseDuRegistre { serveur: p.serveur, message: hex(&p.message) }).collect();
    let blocs = preuve.blocs().iter().map(|b| u32::try_from(b.hauteur).map_err(|_| Erreur::PreuveIllisible)).collect::<Result<_, _>>()?;
    Ok(PreuveDeDate { empreinte: hex(&preuve.empreinte), promesses, blocs })
}

/// La preuve avec la suite qu'un serveur donne à sa promesse.
#[wasm_bindgen]
pub fn completer_preuve(preuve: &str, message: &str, reponse: &[u8]) -> Result<String, Erreur> {
    Ok(PreuveDuRegistre::lire_texte(preuve)?.completee(&de_hex(message)?, reponse)?.texte())
}
