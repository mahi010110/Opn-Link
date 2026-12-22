//! Ce qu'Opn-Link écrit en PDF. Un document signé garde les octets du centre, et reçoit à la suite
//! sa page de signature, les textes signés qui le prouvent, et un sceau.
//!
//! Cette partie est à part du cœur : elle ne se charge que pour un PDF.

mod brut;
mod ecriture;
mod original;
mod page;
mod police;
mod sceau;
mod signe;
#[cfg(target_arch = "wasm32")]
mod web;

pub use original::{Case, Original, Refus, Signataire};
pub use signe::{Erreur, Preuves, document_signe};
