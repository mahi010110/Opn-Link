//! Ce qu'Opn-Link écrit en PDF. Un document signé garde les octets du centre, et reçoit à la suite
//! sa page de signature, les textes signés qui le prouvent, et un sceau. Une feuille de présence
//! s'écrit en entier, avec les mêmes preuves et le même sceau.
//!
//! Cette partie est à part du cœur : elle ne se charge que pour un PDF.

mod archive;
mod brut;
mod ecriture;
mod erreur;
mod feuilles;
mod feuillet;
mod horloge;
mod original;
mod page;
mod pieces;
mod police;
mod sceau;
mod signe;
#[cfg(target_arch = "wasm32")]
mod web;

pub use erreur::Erreur;
pub use feuilles::{FeuilleClose, Identites, feuilles_de_presence};
pub use horloge::Horloge;
pub use original::{Case, Original, Refus, Signataire};
pub use signe::{Preuves, document_signe};
