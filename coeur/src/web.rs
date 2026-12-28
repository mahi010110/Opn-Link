//! Ce que le cœur expose au navigateur. Les heures arrivent en millisecondes (`Date.now()`),
//! les erreurs repartent avec leur code, que l'écran traduit.
//!
//! Le site en charge une version par métier : celle d'un responsable, ou celle d'un apprenant et
//! d'un tuteur, sans le module `responsable`, qui pèse 26 Ko de moins (docs/mesures.md).

#[cfg(feature = "responsable")]
mod responsable;

use std::cell::RefCell;

use wasm_bindgen::prelude::*;

use crate::annonce::{AnnonceDeLAppel, ProchainCours};
use crate::annonce_de_la_classe::{AnnonceDeLaClasse, EtatDeLAnnonce};
use crate::appel::{Demi, IdSeance, Presence, Qr};
use crate::classe::{Acceptation, CodeDeClasse, Membre, SecretsDeClasse};
use crate::cles::{CleAppareil, ClePublique};
use crate::coffre;
use crate::demande_suivie::{DemandeSuivie, Reponse};
use crate::document::{Destinataires, Document, Usage};
use crate::entree::{Demande, Porte};
use crate::erreur::Erreur;
use crate::fichier::{Fichier, FichierQuiArrive};
use crate::fil::SecretDuFil;
use crate::identite::{Identite, Telephone};
use crate::justification::{Justification, Motif};
use crate::lettre;
use crate::liaison;
use crate::message::MessagePrive;
use crate::phrase;
use crate::recherche::{Avancee, Point, Question, Questionnaire, Repondu};
use crate::responsables::{CorrectionDeNom, EntreResponsables, Passation};
use crate::retrait::Retrait;
use crate::signature_de_document::{RecuDeSignature, SignatureDeDocument, Trace};
use crate::support::{Contenu, Lecteurs, Support};
use crate::tuteur::{Case, LienDuTuteur, Partage, PourLeTuteur};

impl From<Erreur> for JsValue {
    fn from(e: Erreur) -> Self {
        JsError::new(e.code()).into()
    }
}

thread_local! {
    static SECRETS: RefCell<Vec<(String, SecretsDeClasse)>> = const { RefCell::new(Vec::new()) };
}

/// Les secrets d'une classe se tirent de son code par PBKDF2, 100 000 tours : un calcul long dans
/// le navigateur, dont l'écran a besoin à chaque dessin. On les garde le temps de la page, et
/// l'appareil les garde avec la classe (`secrets_de_la_classe`).
fn secrets(code: &str) -> Result<SecretsDeClasse, Erreur> {
    let code = CodeDeClasse::lire(code)?;
    SECRETS.with(|gardes| {
        let mut gardes = gardes.borrow_mut();
        if let Some((_, s)) = gardes.iter().find(|(c, _)| c == code.texte()) {
            return Ok(s.clone());
        }
        let s = code.secrets();
        gardes.push((code.texte().to_owned(), s.clone()));
        Ok(s)
    })
}

fn heure(ms: f64) -> u64 {
    ms.max(0.0) as u64
}

fn demi(texte: &str) -> Result<Demi, Erreur> {
    Demi::lire(texte)
}

fn cles(textes: &[String]) -> Result<Vec<ClePublique>, Erreur> {
    textes.iter().map(|c| ClePublique::lire(c)).collect()
}

/// Les clés de cet appareil.
#[wasm_bindgen]
pub struct Appareil(CleAppareil);

#[wasm_bindgen]
impl Appareil {
    #[wasm_bindgen(constructor)]
    pub fn nouveau() -> Result<Appareil, Erreur> {
        Ok(Appareil(CleAppareil::nouvelle()?))
    }

    /// Relit les clés gardées : le texte rendu par `secrets()`.
    pub fn relire(secrets: &str) -> Result<Appareil, Erreur> {
        Ok(Appareil(CleAppareil::relire(secrets)?))
    }

    /// Les deux clés secrètes en un texte, pour que l'appareil les garde.
    pub fn secrets(&self) -> String {
        self.0.secrets()
    }

    pub fn cle(&self) -> String {
        self.0.publique().texte()
    }

    pub fn boite(&self) -> String {
        self.0.boite().texte()
    }

    pub fn ouvrir(&self, lettre: &str) -> Result<String, Erreur> {
        String::from_utf8(self.0.ouvrir(lettre)?).map_err(|_| Erreur::LettreIllisible)
    }

    /// Le secret du fil que cette personne partage avec ses autres appareils. Il se lit et s'écrit
    /// comme celui d'une classe.
    pub fn fil(&self) -> String {
        self.0.fil().texte()
    }

    /// Signe sa présence avec le QR lu par la caméra. Rend la présence en texte.
    pub fn signer_qr(&self, qr: &str, maintenant: f64) -> Result<String, Erreur> {
        Ok(Presence::depuis_qr(&self.0, &Qr::lire(qr)?, heure(maintenant))?.texte())
    }

    /// Demande à entrer dans la classe : le prénom, le nom, et les clés de cet appareil, signés par lui.
    pub fn demander_entree(&self, code: &str, prenom: &str, nom: &str, maintenant: f64) -> Result<String, Erreur> {
        Demande::signer(&secrets(code)?, prenom, nom, &self.0, heure(maintenant))
    }

    /// Signe sa présence avec les six chiffres tapés.
    pub fn signer_code(&self, seance: &str, code: &str, maintenant: f64) -> Result<String, Erreur> {
        Ok(Presence::depuis_code(&self.0, IdSeance::lire(seance)?, code, heure(maintenant))?.texte())
    }

    /// Corrige son prénom et son nom, signés par cet appareil. Les responsables gardent l'ancien.
    pub fn corriger_son_nom(&self, code: &str, prenom: &str, nom: &str, maintenant: f64) -> Result<String, Erreur> {
        CorrectionDeNom::signer(&secrets(code)?, &self.0, prenom, nom, heure(maintenant))
    }

    /// Le QR que ce téléphone montre au responsable qui vérifie une identité. Il vieillit en deux minutes.
    pub fn montrer_son_telephone(&self, code: &str, maintenant: f64) -> Result<String, Erreur> {
        Telephone::qr(&secrets(code)?, &self.0, heure(maintenant))
    }

    /// Écrit un message privé à quelqu'un de la classe, en réponse à une annonce ou non. Il se
    /// montre à l'heure d'arrivée.
    pub fn ecrire_message(
        &self,
        code: &str,
        pour: &str,
        annonce: Option<String>,
        texte: &str,
        maintenant: f64,
        arrivee: f64,
    ) -> Result<String, Erreur> {
        let classe = secrets(code)?;
        MessagePrive::ecrire(&classe, &self.0, &ClePublique::lire(pour)?, annonce.as_deref(), texte, heure(maintenant), heure(arrivee))?
            .texte(&classe)
    }

    /// Justifie son absence à une demi-journée, avec le texte d'un justificatif ou non. Elle part
    /// aux seuls responsables.
    pub fn justifier(
        &self,
        code: &str,
        date: &str,
        demi_journee: &str,
        motif: &str,
        justificatif: Option<String>,
        maintenant: f64,
    ) -> Result<String, Erreur> {
        let justificatif = justificatif.map(|t| Fichier::lire(&t)).transpose()?;
        let (demi, motif) = (demi(demi_journee)?, Motif::lire(motif)?);
        Justification::signer(&secrets(code)?, &self.0, date, demi, motif, justificatif.as_ref(), heure(maintenant))
    }

    /// Signe un document à signer, envoyé par l'un des responsables donnés. `maniere` vaut `dessin`
    /// ou `nom`, et `trace` porte les points du dessin ou le nom tapé.
    #[allow(clippy::too_many_arguments)]
    pub fn signer_document(
        &self,
        code: &str,
        document: &str,
        responsables: Vec<String>,
        prenom: &str,
        nom: &str,
        maniere: &str,
        trace: &str,
        maintenant: f64,
    ) -> Result<String, Erreur> {
        let classe = secrets(code)?;
        let document = Document::lire(&classe, document, &cles(&responsables)?)?;
        SignatureDeDocument::signer(&classe, &document, &self.0, prenom, nom, Trace::lire(maniere, trace)?, heure(maintenant))
    }

    /// Répond à la demande d'un responsable par un texte, par le texte d'un fichier, ou par les deux.
    /// Sans rien, la réponse dit que c'est fait.
    pub fn repondre(
        &self,
        code: &str,
        demande: &str,
        texte: Option<String>,
        fichier: Option<String>,
        maintenant: f64,
    ) -> Result<String, Erreur> {
        let fichier = fichier.map(|t| Fichier::lire(&t)).transpose()?;
        Reponse::signer(&secrets(code)?, &self.0, demande, texte.as_deref(), fichier.as_ref(), heure(maintenant))
    }

    /// Fait le point sur sa recherche, pour la période qui commence ce lundi-là. `avancee` vaut `avance`,
    /// `bloque` ou `trouve`. Chaque réponse est à la place de sa question, telle que le questionnaire
    /// l'écrit.
    #[allow(clippy::too_many_arguments)]
    pub fn faire_le_point(
        &self,
        code: &str,
        periode: &str,
        avancee: &str,
        questions: Vec<String>,
        reponses: Vec<String>,
        preuve: Option<String>,
        maintenant: f64,
    ) -> Result<String, Erreur> {
        if questions.len() != reponses.len() {
            return Err(Erreur::ChampInvalide);
        }
        let preuve = preuve.map(|t| Fichier::lire(&t)).transpose()?;
        let reponses = questions
            .iter()
            .zip(reponses)
            .map(|(question, reponse)| Ok(Repondu { question: Question::lire(question)?, reponse }))
            .collect::<Result<Vec<_>, Erreur>>()?;
        Point::signer(&secrets(code)?, &self.0, periode, Avancee::lire(avancee)?, &reponses, preuve.as_ref(), heure(maintenant))
    }
}

/// L'étiquette de la classe, que voient les relais.
#[wasm_bindgen]
pub fn etiquette_de_classe(code: &str) -> Result<String, Erreur> {
    Ok(secrets(code)?.etiquette().to_owned())
}

/// Les secrets de la classe en texte, à garder sur l'appareil avec elle : les tirer du code
/// prend 140 ms dans un navigateur, à chaque ouverture (docs/mesures.md).
#[wasm_bindgen]
pub fn secrets_de_la_classe(code: &str) -> Result<String, Erreur> {
    let code = CodeDeClasse::lire(code)?;
    Ok(secrets(code.texte())?.texte(&code))
}

/// Redonne au cœur les secrets gardés d'une classe : il ne les tire plus de son code.
#[wasm_bindgen]
pub fn reprendre_les_secrets(code: &str, texte: &str) -> Result<(), Erreur> {
    let code = CodeDeClasse::lire(code)?;
    let relus = SecretsDeClasse::lire(&code, texte)?;
    SECRETS.with(|gardes| {
        let mut gardes = gardes.borrow_mut();
        if !gardes.iter().any(|(c, _)| c == code.texte()) {
            gardes.push((code.texte().to_owned(), relus));
        }
    });
    Ok(())
}

/// Les signatures déjà vérifiées, en un texte à garder sur l'appareil, ou rien de nouveau : les vérifier toutes à
/// chaque ouverture bloquait la page (docs/mesures.md).
#[wasm_bindgen]
pub fn signatures_verifiees() -> Option<String> {
    crate::signatures_verifiees()
}

/// Redonne au cœur les signatures que l'appareil a déjà vérifiées.
#[wasm_bindgen]
pub fn reprendre_les_verifiees(texte: &str) {
    crate::reprendre_les_verifiees(texte);
}

/// L'identifiant d'une demi-journée de la classe, calculé sans rien échanger.
#[wasm_bindgen]
pub fn seance(code: &str, date: &str, demi_journee: &str) -> Result<String, Erreur> {
    Ok(secrets(code)?.seance(date, demi(demi_journee)?)?.texte().to_owned())
}

/// Un responsable de la classe.
#[wasm_bindgen(getter_with_clone)]
#[derive(Clone)]
pub struct ResponsableJs {
    pub prenom: String,
    pub nom: String,
    /// `formateur` ou `centre`.
    pub role: String,
    pub cle: String,
    pub boite: String,
}

/// Ce que le chef demande à la classe sur sa recherche.
#[wasm_bindgen(getter_with_clone)]
#[derive(Clone)]
pub struct QuestionnaireJs {
    /// `alternance` ou `stage`.
    pub recherche: String,
    /// Il revient toutes les tant de semaines.
    pub semaines: u8,
    /// Le lundi où le suivi commence.
    pub depuis: String,
    /// `nombre Candidatures envoyées`, ou `texte Ce qui te bloque`.
    pub questions: Vec<String>,
}

/// Ce que dit la porte d'une classe.
#[wasm_bindgen(getter_with_clone)]
pub struct PorteJs {
    pub nom: String,
    pub centre: String,
    pub matin: String,
    pub apres_midi: String,
    pub quand: f64,
    /// Les réglages allumés, un mot chacun.
    pub reglages: Vec<String>,
    /// Celui du suivi de la recherche, s'il est allumé.
    pub questionnaire: Option<QuestionnaireJs>,
    pub texte: String,
    pub responsables: Vec<ResponsableJs>,
}

impl From<Porte> for PorteJs {
    fn from(p: Porte) -> Self {
        PorteJs {
            responsables: p
                .responsables
                .iter()
                .map(|r| ResponsableJs {
                    prenom: r.prenom.clone(),
                    nom: r.nom.clone(),
                    role: r.role.texte().into(),
                    cle: r.cle.texte(),
                    boite: r.boite.texte(),
                })
                .collect(),
            nom: p.nom,
            centre: p.centre,
            matin: p.matin,
            apres_midi: p.apres_midi,
            quand: p.quand as f64,
            questionnaire: Questionnaire::des_reglages(&p.reglages).map(|q| QuestionnaireJs {
                recherche: q.recherche.texte().into(),
                semaines: q.semaines,
                depuis: q.depuis,
                questions: q.questions.iter().filter_map(|x| x.texte().ok()).collect(),
            }),
            reglages: p.reglages,
            texte: p.texte,
        }
    }
}

/// Un apprenant qui demande à entrer, ou qui a été accepté.
#[wasm_bindgen(getter_with_clone)]
pub struct MembreJs {
    pub prenom: String,
    pub nom: String,
    pub cle: String,
    pub boite: String,
    pub quand: f64,
}

fn membre_js(m: Membre, quand: u64) -> MembreJs {
    MembreJs { prenom: m.prenom, nom: m.nom, cle: m.cle.texte(), boite: m.boite.texte(), quand: quand as f64 }
}

/// Choisit la porte parmi celles que rendent les relais. `chef` vient du lien du QR, s'il y en a un.
#[wasm_bindgen]
pub fn choisir_porte(code: &str, textes: Vec<String>, chef: Option<String>) -> Result<PorteJs, Erreur> {
    let chef = chef.map(|c| ClePublique::lire(&c)).transpose()?;
    let textes: Vec<&str> = textes.iter().map(String::as_str).collect();
    Ok(crate::entree::choisir_porte(&secrets(code)?, &textes, chef.as_ref())?.into())
}

#[wasm_bindgen]
pub fn lire_porte(code: &str, texte: &str) -> Result<PorteJs, Erreur> {
    Ok(Porte::lire(&secrets(code)?, texte)?.into())
}

/// Qui a passé la main, à qui, et quand.
#[wasm_bindgen(getter_with_clone)]
pub struct PassationJs {
    pub ancien: String,
    pub nouveau: String,
    pub quand: f64,
}

/// Relit une passation, et vérifie que l'ancien chef l'a signée.
#[wasm_bindgen]
pub fn lire_passation(code: &str, texte: &str) -> Result<PassationJs, Erreur> {
    let p = Passation::lire(&secrets(code)?, texte)?;
    Ok(PassationJs { ancien: p.ancien.texte(), nouveau: p.nouveau.texte(), quand: p.quand as f64 })
}

/// Un nom corrigé : la clé de celui qui l'a corrigé, et son nouveau nom.
#[wasm_bindgen(getter_with_clone)]
pub struct CorrectionJs {
    pub cle: String,
    pub prenom: String,
    pub nom: String,
    pub quand: f64,
}

/// Relit un nom corrigé, et vérifie que la clé qu'il porte l'a signé.
#[wasm_bindgen]
pub fn lire_correction_de_nom(code: &str, texte: &str) -> Result<CorrectionJs, Erreur> {
    let c = CorrectionDeNom::lire(&secrets(code)?, texte)?;
    Ok(CorrectionJs { cle: c.cle.texte(), prenom: c.prenom, nom: c.nom, quand: c.quand as f64 })
}

/// Une identité vérifiée : à qui est la clé, sous quel nom, et qui l'a vérifiée.
#[wasm_bindgen(getter_with_clone)]
pub struct IdentiteJs {
    pub cle: String,
    pub prenom: String,
    pub nom: String,
    pub par: String,
    pub quand: f64,
}

/// Relit une identité vérifiée. Elle ne compte que signée par l'un des responsables donnés.
#[wasm_bindgen]
pub fn lire_identite(code: &str, texte: &str, responsables: Vec<String>) -> Result<IdentiteJs, Erreur> {
    let i = Identite::lire(&secrets(code)?, texte, &cles(&responsables)?)?;
    Ok(IdentiteJs { cle: i.cle.texte(), prenom: i.prenom, nom: i.nom, par: i.par.texte(), quand: i.quand as f64 })
}

/// Le chef actuel : on suit les passations, parmi les textes donnés, à partir du chef qu'on connaît.
#[wasm_bindgen]
pub fn chef_actuel(code: &str, textes: Vec<String>, depart: &str) -> Result<String, Erreur> {
    let classe = secrets(code)?;
    let passations: Vec<Passation> = textes.iter().filter_map(|t| Passation::lire(&classe, t).ok()).collect();
    let regnes = crate::responsables::lignee(&passations, &ClePublique::lire(depart)?);
    Ok(regnes.last().expect("une lignée a toujours un chef").chef.texte())
}

/// Une lettre d'un responsable aux autres.
#[wasm_bindgen(getter_with_clone)]
pub struct EntreResponsablesJs {
    pub de: String,
    pub quand: f64,
    pub contenu: String,
}

/// Relit une lettre entre responsables. Elle ne compte que signée par l'un des responsables donnés.
#[wasm_bindgen]
pub fn lire_entre_responsables(code: &str, texte: &str, responsables: Vec<String>) -> Result<EntreResponsablesJs, Erreur> {
    let responsables = cles(&responsables)?;
    let l = EntreResponsables::lire(&secrets(code)?, texte, &responsables)?;
    Ok(EntreResponsablesJs { de: l.de.texte(), quand: l.quand as f64, contenu: l.contenu })
}

#[wasm_bindgen]
pub fn lire_demande(code: &str, demande: &str) -> Result<MembreJs, Erreur> {
    let d = Demande::lire(&secrets(code)?, demande)?;
    Ok(membre_js(d.membre, d.quand))
}

/// Relit une acceptation, et vérifie qu'un des responsables donnés l'a signée.
#[wasm_bindgen]
pub fn lire_acceptation(code: &str, acceptation: &str, responsables: Vec<String>) -> Result<MembreJs, Erreur> {
    let responsables = cles(&responsables)?;
    let a = Acceptation::lire(&secrets(code)?, acceptation, &responsables)?;
    Ok(membre_js(a.membre, a.quand))
}

/// Un code neuf, tel qu'on l'affiche : celui d'une classe, ou celui d'un appareil qui en relie un autre.
#[wasm_bindgen]
pub fn nouveau_code_de_classe() -> Result<String, Erreur> {
    Ok(CodeDeClasse::nouveau()?.affiche())
}

/// Chiffre pour qui a ce code : c'est ainsi que voyagent la porte d'une classe et ce que se disent deux
/// appareils qui se relient.
#[wasm_bindgen]
pub fn chiffrer_pour_la_classe(code: &str, texte: &str) -> Result<String, Erreur> {
    secrets(code)?.chiffrer(texte.as_bytes())
}

#[wasm_bindgen]
pub fn dechiffrer_pour_la_classe(code: &str, chiffre: &str) -> Result<String, Erreur> {
    String::from_utf8(secrets(code)?.dechiffrer(chiffre)?).map_err(|_| Erreur::LettreIllisible)
}

#[wasm_bindgen]
pub fn etiquette_du_fil(secret: &str) -> Result<String, Erreur> {
    Ok(SecretDuFil::lire(secret)?.etiquette())
}

#[wasm_bindgen]
pub fn chiffrer_pour_le_fil(secret: &str, texte: &str) -> Result<String, Erreur> {
    SecretDuFil::lire(secret)?.chiffrer(texte.as_bytes())
}

#[wasm_bindgen]
pub fn dechiffrer_du_fil(secret: &str, chiffre: &str) -> Result<String, Erreur> {
    String::from_utf8(SecretDuFil::lire(secret)?.dechiffrer(chiffre)?).map_err(|_| Erreur::LettreIllisible)
}

/// Le texte du QR que montre l'image de la caméra, en niveaux de gris. Rend l'erreur `pas-de-qr`
/// tant qu'aucun QR n'est lisible.
#[wasm_bindgen]
pub fn lire_qr(gris: &[u8], largeur: u32, hauteur: u32) -> Result<String, Erreur> {
    crate::lecture::lire_qr(gris, largeur as usize, hauteur as usize)
}

/// L'état de l'appel d'une demi-journée, tel qu'un responsable l'a annoncé sur le fil.
#[wasm_bindgen(getter_with_clone)]
pub struct AnnonceJs {
    pub seance: String,
    pub date: String,
    /// `matin` ou `apres-midi`.
    pub demi: String,
    /// `ouvert` ou `clos`.
    pub etat: String,
    pub quand: f64,
    /// La clé du responsable qui l'a signée.
    pub par: String,
}

/// Une version d'une annonce à la classe, telle qu'un responsable l'a signée.
#[wasm_bindgen(getter_with_clone)]
pub struct AnnonceDeLaClasseJs {
    pub id: String,
    pub auteur: String,
    pub creee: f64,
    pub quand: f64,
    pub arrivee: f64,
    pub retiree: bool,
    /// Vide pour une annonce retirée.
    pub texte: String,
    /// Le texte du fichier joint, avec sa clé.
    pub joint: Option<String>,
    /// La clé du responsable qui a signé cette version.
    pub par: String,
}

/// Relit une annonce à la classe venue du fil, et vérifie qu'un des responsables donnés l'a signée.
#[wasm_bindgen]
pub fn lire_annonce(fil: &str, texte: &str, responsables: Vec<String>) -> Result<AnnonceDeLaClasseJs, Erreur> {
    let responsables = cles(&responsables)?;
    let a = AnnonceDeLaClasse::lire(&SecretDuFil::lire(fil)?, texte, &responsables)?;
    Ok(AnnonceDeLaClasseJs {
        id: a.id,
        auteur: a.auteur.texte(),
        creee: a.creee as f64,
        quand: a.quand as f64,
        arrivee: a.arrivee as f64,
        retiree: a.etat == EtatDeLAnnonce::Retiree,
        texte: a.texte,
        joint: a.joint.map(|f| f.texte()),
        par: a.par.texte(),
    })
}

/// L'absence qu'un apprenant justifie, telle qu'il l'a signée.
#[wasm_bindgen(getter_with_clone)]
pub struct JustificationJs {
    pub apprenant: String,
    pub seance: String,
    pub date: String,
    /// `matin` ou `apres-midi`.
    pub demi: String,
    /// `maladie`, `transport`, `entreprise` ou `autre`.
    pub motif: String,
    pub quand: f64,
    /// Le texte du fichier joint.
    pub justificatif: Option<String>,
}

/// Relit la justification d'une absence, et vérifie que l'apprenant qu'elle porte l'a signée.
#[wasm_bindgen]
pub fn lire_justification(code: &str, texte: &str) -> Result<JustificationJs, Erreur> {
    let j = Justification::lire(&secrets(code)?, texte)?;
    Ok(JustificationJs {
        apprenant: j.apprenant.texte(),
        seance: j.seance.texte().to_owned(),
        date: j.date,
        demi: j.demi.texte().to_owned(),
        motif: j.motif.texte().to_owned(),
        quand: j.quand as f64,
        justificatif: j.justificatif.map(|f| f.texte()),
    })
}

/// Le texte d'un fichier neuf, avec sa clé, tirée pour lui.
#[wasm_bindgen]
pub fn nouveau_fichier(nom: &str, sorte: &str, octets: &[u8]) -> Result<String, Erreur> {
    Ok(Fichier::nouveau(nom, sorte, octets)?.texte())
}

/// Ce que dit le texte d'un fichier.
#[wasm_bindgen(getter_with_clone)]
pub struct FichierJs {
    pub nom: String,
    pub sorte: String,
    pub taille: usize,
    pub empreinte: String,
    /// L'étiquette de ses morceaux sur les relais.
    pub etiquette: String,
}

#[wasm_bindgen]
pub fn lire_fichier(texte: &str) -> Result<FichierJs, Erreur> {
    let f = Fichier::lire(texte)?;
    Ok(FichierJs { empreinte: f.empreinte(), etiquette: f.etiquette(), nom: f.nom, sorte: f.sorte, taille: f.taille })
}

/// Les morceaux chiffrés d'un fichier, dans l'ordre, prêts à partir.
#[wasm_bindgen]
pub fn morceaux_du_fichier(texte: &str, octets: &[u8]) -> Result<Vec<String>, Erreur> {
    let f = Fichier::lire(texte)?;
    (0..f.nombre_de_morceaux()).map(|rang| f.chiffrer_morceau(octets, rang)).collect()
}

/// Un fichier dont les morceaux arrivent.
#[wasm_bindgen]
pub struct Arrivage(FichierQuiArrive);

#[wasm_bindgen]
impl Arrivage {
    #[wasm_bindgen(constructor)]
    pub fn nouveau(texte: &str) -> Result<Arrivage, Erreur> {
        Ok(Arrivage(FichierQuiArrive::nouveau(Fichier::lire(texte)?)))
    }

    /// Range un morceau, et rend le nombre de ceux qui manquent.
    pub fn ajouter(&mut self, morceau: &str) -> Result<usize, Erreur> {
        self.0.ajouter(morceau)
    }

    pub fn octets(&self) -> Result<Vec<u8>, Erreur> {
        self.0.octets()
    }
}

/// Un document envoyé par un responsable.
#[wasm_bindgen(getter_with_clone)]
pub struct DocumentJs {
    pub id: String,
    /// Le même pour les documents envoyés ensemble.
    pub envoi: String,
    pub par: String,
    pub quand: f64,
    pub arrivee: f64,
    /// Pour toute la classe, ou pour quelques personnes seulement.
    pub pour_la_classe: bool,
    /// À signer, ou à garder.
    pub a_signer: bool,
    /// Réservé au centre : la signature ne part qu'à lui.
    pub pour_le_centre: bool,
    pub avant: Option<String>,
    pub titre: String,
    /// Le texte de son fichier.
    pub fichier: String,
}

/// Relit un document, et vérifie qu'un des responsables donnés l'a envoyé.
#[wasm_bindgen]
pub fn lire_document(code: &str, texte: &str, responsables: Vec<String>) -> Result<DocumentJs, Erreur> {
    let d = Document::lire(&secrets(code)?, texte, &cles(&responsables)?)?;
    Ok(DocumentJs {
        id: d.id,
        envoi: d.envoi,
        par: d.par.texte(),
        quand: d.quand as f64,
        arrivee: d.arrivee as f64,
        pour_la_classe: d.pour == Destinataires::Classe,
        a_signer: d.usage.a_signer(),
        pour_le_centre: d.usage == Usage::ASignerPourLeCentre,
        avant: d.avant,
        titre: d.titre,
        fichier: d.fichier.texte(),
    })
}

/// Ce qui est retiré, un document, une demande ou un support, par qui, et quand.
#[wasm_bindgen(getter_with_clone)]
pub struct RetraitJs {
    pub retire: String,
    pub par: String,
    pub quand: f64,
}

/// Relit un retrait, et vérifie qu'un des responsables donnés l'a signé.
#[wasm_bindgen]
pub fn lire_retrait(code: &str, texte: &str, responsables: Vec<String>) -> Result<RetraitJs, Erreur> {
    let r = Retrait::lire(&secrets(code)?, texte, &cles(&responsables)?)?;
    Ok(RetraitJs { retire: r.retire, par: r.par.texte(), quand: r.quand as f64 })
}

/// Ce qu'un responsable demande.
#[wasm_bindgen(getter_with_clone)]
pub struct DemandeSuivieJs {
    pub id: String,
    pub par: String,
    pub quand: f64,
    pub arrivee: f64,
    /// À toute la classe, ou à quelques personnes seulement.
    pub pour_la_classe: bool,
    pub avant: Option<String>,
    pub titre: String,
    pub texte: Option<String>,
}

/// Relit une demande suivie, et vérifie qu'un des responsables donnés l'a envoyée.
#[wasm_bindgen]
pub fn lire_demande_suivie(code: &str, texte: &str, responsables: Vec<String>) -> Result<DemandeSuivieJs, Erreur> {
    let d = DemandeSuivie::lire(&secrets(code)?, texte, &cles(&responsables)?)?;
    Ok(DemandeSuivieJs {
        id: d.id,
        par: d.par.texte(),
        quand: d.quand as f64,
        arrivee: d.arrivee as f64,
        pour_la_classe: d.pour == Destinataires::Classe,
        avant: d.avant,
        titre: d.titre,
        texte: d.texte,
    })
}

/// Un support de la documentation : un fichier, ou un lien.
#[wasm_bindgen(getter_with_clone)]
pub struct SupportJs {
    pub id: String,
    pub par: String,
    pub quand: f64,
    pub arrivee: f64,
    /// Pour toute la classe, ou pour les responsables seulement.
    pub pour_la_classe: bool,
    pub titre: String,
    /// Le texte de son fichier.
    pub fichier: Option<String>,
    pub lien: Option<String>,
}

/// Relit un support, et vérifie qu'un des responsables donnés l'a déposé.
#[wasm_bindgen]
pub fn lire_support(code: &str, texte: &str, responsables: Vec<String>) -> Result<SupportJs, Erreur> {
    let s = Support::lire(&secrets(code)?, texte, &cles(&responsables)?)?;
    let (fichier, lien) = match s.contenu {
        Contenu::Fichier(fichier) => (Some(fichier.texte()), None),
        Contenu::Lien(lien) => (None, Some(lien)),
    };
    Ok(SupportJs {
        id: s.id,
        par: s.par.texte(),
        quand: s.quand as f64,
        arrivee: s.arrivee as f64,
        pour_la_classe: s.pour == Lecteurs::Classe,
        titre: s.titre,
        fichier,
        lien,
    })
}

/// La signature d'un document, ou son contreseing.
#[wasm_bindgen(getter_with_clone)]
pub struct SignatureDeDocumentJs {
    pub document: String,
    pub cle: String,
    pub prenom: String,
    pub nom: String,
    pub quand: f64,
    /// `dessin` ou `nom`.
    pub maniere: String,
    pub trace: String,
}

impl From<SignatureDeDocument> for SignatureDeDocumentJs {
    fn from(s: SignatureDeDocument) -> Self {
        SignatureDeDocumentJs {
            cle: s.cle.texte(),
            quand: s.quand as f64,
            maniere: s.trace.maniere().into(),
            trace: s.trace.texte(),
            document: s.document,
            prenom: s.prenom,
            nom: s.nom,
        }
    }
}

/// Relit la signature d'un apprenant. Elle ne compte que pour ce document : son identifiant, et
/// l'empreinte de son fichier.
#[wasm_bindgen]
pub fn lire_signature(code: &str, texte: &str, document: &str, empreinte: &str) -> Result<SignatureDeDocumentJs, Erreur> {
    Ok(SignatureDeDocument::lire(&secrets(code)?, texte, document, empreinte)?.into())
}

/// Relit le contreseing de cette signature, et vérifie qu'un des responsables donnés l'a signé.
#[wasm_bindgen]
pub fn lire_contreseing(code: &str, texte: &str, signature: &str, responsables: Vec<String>) -> Result<SignatureDeDocumentJs, Erreur> {
    Ok(SignatureDeDocument::lire_contreseing(&secrets(code)?, texte, signature, &cles(&responsables)?)?.into())
}

/// Quel responsable a reçu une signature, et quand.
#[wasm_bindgen(getter_with_clone)]
pub struct RecuJs {
    pub par: String,
    pub quand: f64,
}

/// Relit le reçu de cette signature, et vérifie qu'un des responsables donnés l'a signé.
#[wasm_bindgen]
pub fn lire_recu(code: &str, texte: &str, signature: &str, responsables: Vec<String>) -> Result<RecuJs, Erreur> {
    let r = RecuDeSignature::lire(&secrets(code)?, texte, signature, &cles(&responsables)?)?;
    Ok(RecuJs { par: r.par.texte(), quand: r.quand as f64 })
}

/// Un message privé, tel que celui qui l'a écrit l'a signé.
#[wasm_bindgen(getter_with_clone)]
pub struct MessageJs {
    pub de: String,
    pub pour: String,
    pub quand: f64,
    pub arrivee: f64,
    /// L'annonce de la classe à laquelle il répond.
    pub annonce: Option<String>,
    pub texte: String,
}

/// Relit un message privé de la classe, entre `moi` et l'une des clés données, et vérifie qui l'a signé.
#[wasm_bindgen]
pub fn lire_message(code: &str, texte: &str, moi: &str, autres: Vec<String>) -> Result<MessageJs, Erreur> {
    let autres = cles(&autres)?;
    let m = MessagePrive::lire(&secrets(code)?, texte, &ClePublique::lire(moi)?, &autres)?;
    Ok(MessageJs {
        de: m.de.texte(),
        pour: m.pour.texte(),
        quand: m.quand as f64,
        arrivee: m.arrivee as f64,
        annonce: m.annonce,
        texte: m.texte,
    })
}

#[wasm_bindgen]
pub fn etiquette_du_tuteur(lien: &str) -> Result<String, Erreur> {
    Ok(LienDuTuteur::lire(lien)?.etiquette())
}

/// Ce que lit le tuteur d'un apprenti.
#[wasm_bindgen(getter_with_clone)]
pub struct PourLeTuteurJs {
    pub prenom: String,
    pub nom: String,
    pub classe: String,
    pub centre: String,
    pub adresse: Option<String>,
    pub quand: f64,
    /// Le premier jour dont parlent ces feuilles, ou rien quand le partage est arrêté.
    pub depuis: Option<String>,
    /// Une ligne par demi-journée, comme `ecrire_au_tuteur` les prend.
    pub cases: Vec<String>,
}

/// Relit ce qui passe sous le lien d'un tuteur, et vérifie que la clé du lien l'a signé.
#[wasm_bindgen]
pub fn lire_pour_le_tuteur(lien: &str, chiffre: &str) -> Result<PourLeTuteurJs, Erreur> {
    let lien = LienDuTuteur::lire(lien)?;
    let texte = String::from_utf8(lien.dechiffrer(chiffre)?).map_err(|_| Erreur::LettreIllisible)?;
    let p = PourLeTuteur::lire(&lien, &texte)?;
    let (depuis, cases) = match p.partage {
        Partage::EnCours { depuis, cases } => (Some(depuis), cases.iter().map(Case::texte).collect::<Result<_, Erreur>>()?),
        Partage::Arrete => (None, vec![]),
    };
    Ok(PourLeTuteurJs {
        prenom: p.prenom,
        nom: p.nom,
        classe: p.classe,
        centre: p.centre,
        adresse: p.adresse,
        quand: p.quand as f64,
        depuis,
        cases,
    })
}

/// Le prochain cours d'une classe, tel qu'un responsable l'a annoncé sur le fil.
#[wasm_bindgen(getter_with_clone)]
pub struct ProchainJs {
    pub date: String,
    /// `matin` ou `apres-midi`.
    pub demi: String,
    pub quand: f64,
    pub par: String,
}

/// Relit le prochain cours venu du fil, et vérifie qu'un des responsables donnés l'a signé.
#[wasm_bindgen]
pub fn lire_prochain_cours(fil: &str, texte: &str, responsables: Vec<String>) -> Result<ProchainJs, Erreur> {
    let responsables = cles(&responsables)?;
    let p = ProchainCours::lire(&SecretDuFil::lire(fil)?, texte, &responsables)?;
    Ok(ProchainJs { date: p.date, demi: p.demi.texte().into(), quand: p.quand as f64, par: p.par.texte() })
}

/// Relit une annonce de l'appel venue du fil, et vérifie qu'un des responsables donnés l'a signée.
#[wasm_bindgen]
pub fn lire_annonce_de_l_appel(code: &str, fil: &str, texte: &str, responsables: Vec<String>) -> Result<AnnonceJs, Erreur> {
    let responsables = cles(&responsables)?;
    let a = AnnonceDeLAppel::lire(&SecretDuFil::lire(fil)?, &secrets(code)?, texte, &responsables)?;
    Ok(AnnonceJs {
        seance: a.seance.texte().into(),
        date: a.date,
        demi: a.demi.texte().into(),
        etat: a.etat.texte().into(),
        quand: a.quand as f64,
        par: a.par.texte(),
    })
}

/// La phrase de secours d'une personne. Le site a la liste des mots, le cœur n'en connaît que les rangs.
#[wasm_bindgen]
pub struct Phrase(phrase::Phrase);

#[wasm_bindgen]
impl Phrase {
    #[wasm_bindgen(constructor)]
    pub fn nouvelle() -> Result<Phrase, Erreur> {
        Ok(Phrase(phrase::Phrase::nouvelle()?))
    }

    /// Relit la phrase gardée : le texte rendu par `texte()`.
    pub fn relire(texte: &str) -> Result<Phrase, Erreur> {
        Ok(Phrase(phrase::Phrase::lire(texte)?))
    }

    /// Relit la phrase tapée, d'après le rang de chaque mot dans la liste.
    pub fn depuis_mots(rangs: Vec<u16>) -> Result<Phrase, Erreur> {
        Ok(Phrase(phrase::Phrase::depuis_mots(&rangs)?))
    }

    pub fn texte(&self) -> String {
        self.0.texte()
    }

    pub fn mots(&self) -> Vec<u16> {
        self.0.mots().to_vec()
    }

    /// Les clés que donne la phrase, toujours les mêmes.
    pub fn appareil(&self) -> Result<Appareil, Erreur> {
        Ok(Appareil(self.0.cles()?))
    }

    pub fn coffre(&self) -> Result<Coffre, Erreur> {
        Ok(Coffre(self.0.coffre()?))
    }
}

/// Le coffre où les relais gardent la copie de ses classes.
#[wasm_bindgen]
pub struct Coffre(coffre::Coffre);

#[wasm_bindgen]
impl Coffre {
    /// L'auteur sous lequel on cherche ses morceaux.
    pub fn auteur(&self) -> String {
        self.0.auteur()
    }

    /// L'étiquette `d` d'un morceau.
    pub fn etiquette(&self, nom: &str) -> String {
        self.0.etiquette(nom)
    }

    /// Un morceau chiffré, prêt à partir : il remplace celui de même nom. Les heures sont en secondes.
    pub fn evenement(&self, nom: &str, contenu: &[u8], expiration_s: f64, maintenant_s: f64) -> Result<String, Erreur> {
        self.0.evenement(nom, contenu, heure(expiration_s), heure(maintenant_s))
    }

    pub fn ouvrir(&self, contenu: &str) -> Result<Vec<u8>, Erreur> {
        self.0.ouvrir(contenu)
    }
}

/// Un identifiant neuf : celui d'une annonce, d'un document ou d'un appareil, ou le hasard d'une liaison.
#[wasm_bindgen]
pub fn nouvel_identifiant() -> Result<String, Erreur> {
    crate::encodage::nouvel_identifiant()
}

/// Ce qu'un appareil qui demande à se relier envoie d'abord, avant de montrer sa boîte.
#[wasm_bindgen]
pub fn engagement(boite: &str, alea: &str) -> Result<String, Erreur> {
    liaison::engagement(&ClePublique::lire(boite)?, alea)
}

/// Les quatre chiffres que montrent les deux écrans.
#[wasm_bindgen]
pub fn nombre_de_liaison(boite: &str, alea: &str, defi: &str) -> Result<String, Erreur> {
    liaison::nombre(&ClePublique::lire(boite)?, alea, defi)
}

/// Une clé publique sous sa forme courte, pour la faire tenir dans un lien.
#[wasm_bindgen]
pub fn cle_courte(cle: &str) -> Result<String, Erreur> {
    Ok(ClePublique::lire(cle)?.courte())
}

/// La séance que porte le QR de la salle, pour savoir de quelle classe il vient.
#[wasm_bindgen]
pub fn seance_du_qr(qr: &str) -> Result<String, Erreur> {
    Ok(Qr::lire(qr)?.seance.texte().to_owned())
}

#[wasm_bindgen]
pub fn sceller(boite: &str, texte: &str) -> Result<String, Erreur> {
    lettre::sceller(&ClePublique::lire(boite)?, texte.as_bytes())
}

#[wasm_bindgen]
pub fn etiquette_de_boite(boite: &str) -> Result<String, Erreur> {
    Ok(lettre::etiquette_de_boite(&ClePublique::lire(boite)?))
}

/// Un événement Nostr prêt à partir, signé d'une clé jetable. Les heures sont en secondes, comme Nostr.
#[wasm_bindgen]
pub fn evenement_nostr(etiquette: &str, expiration_s: f64, contenu: &str, maintenant_s: f64) -> Result<String, Erreur> {
    crate::nostr::evenement(etiquette, heure(expiration_s), contenu, heure(maintenant_s))
}

/// Le dessin d'un QR, en SVG.
#[wasm_bindgen]
pub fn svg_du_qr(texte: &str) -> Result<String, Erreur> {
    crate::dessin::svg_du_qr(texte)
}
