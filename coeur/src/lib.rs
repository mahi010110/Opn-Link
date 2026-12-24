//! Le cœur d'Opn-Link : les règles de l'appel, les clés et les formats.
//!
//! Il ne lit ni l'horloge, ni le disque, ni le réseau. Il reçoit l'heure en
//! millisecondes depuis 1970, et rend des décisions. Les formats sont décrits
//! dans `docs/contrat.md`.

mod annonce;
mod annonce_de_la_classe;
mod appel;
mod chiffre;
mod classe;
mod cles;
mod coffre;
mod demande_suivie;
mod dessin;
mod document;
mod encodage;
mod entree;
mod erreur;
mod feuille;
mod fichier;
mod fil;
mod hasard;
mod identite;
mod justification;
mod lecture;
mod lettre;
mod liaison;
mod message;
mod nostr;
mod phrase;
mod recherche;
mod registre;
mod responsables;
mod retrait;
mod signature_de_document;
mod support;
mod tuteur;
mod verifiees;
#[cfg(all(target_arch = "wasm32", feature = "site"))]
mod web;

pub use annonce::{AnnonceDeLAppel, EtatDeLAppel, ProchainCours};
pub use annonce_de_la_classe::{AnnonceDeLaClasse, EtatDeLAnnonce};
pub use appel::{Demi, IdSeance, PAS_DU_QR_MS, Presence, Qr, SecretDeSeance, VALIDITE_DU_CODE_MS, code_du_qr};
pub use classe::{Acceptation, CodeDeClasse, Membre, SecretsDeClasse};
pub use cles::{CleAppareil, ClePublique, Signature};
pub use coffre::{Coffre, SORTE as SORTE_DU_COFFRE};
pub use demande_suivie::{DemandeSuivie, Reponse};
pub use dessin::svg_du_qr;
pub use document::{Destinataires, Document, Usage};
pub use encodage::{TEXTE_AU_PLUS, nouvel_identifiant};
pub use entree::{Demande, Porte, Responsable, Role, choisir_porte};
pub use erreur::Erreur;
pub use feuille::{
    ANNULER_CLOTURE_MS, Correction, CorrectionDePresence, EtatMembre, EtatPresence, Feuille, Ligne, PreuveDePresence, Recu,
    SigneeAuTelephone, Voie, verifier_journal,
};
pub use fichier::{FICHIER_AU_PLUS, Fichier, FichierQuiArrive, MORCEAU_DE_FICHIER};
pub use fil::SecretDuFil;
pub use identite::{ECART_DU_TELEPHONE_MS, Identite, Telephone};
pub use justification::{Justification, Motif};
pub use lecture::lire_qr;
pub use lettre::{etiquette_de_boite, ouvrir, sceller};
pub use liaison::{engagement, nombre as nombre_de_liaison};
pub use message::MessagePrive;
pub use nostr::{SORTE as SORTE_NOSTR, evenement as evenement_nostr};
pub use phrase::Phrase;
pub use recherche::{Avancee, Point, Question, Questionnaire, Recherche, Repondu};
pub use registre::{Bloc, Depot, PreuveDuRegistre, Promesse};
pub use responsables::{CorrectionDeNom, EntreResponsables, Passation, Regne, lignee};
pub use retrait::Retrait;
pub use signature_de_document::{CADRE_DU_DESSIN, DESSIN_AU_PLUS, RecuDeSignature, SignatureDeDocument, Trace};
pub use support::{Contenu, Lecteurs, Support};
pub use tuteur::{Case, CleDuTuteur, EtatDeLaCase, LienDuTuteur, Partage, PourLeTuteur};
pub use verifiees::{reprendre_les_verifiees, signatures_verifiees};

#[cfg(all(test, target_arch = "wasm32"))]
wasm_bindgen_test::wasm_bindgen_test_configure!(run_in_browser);
