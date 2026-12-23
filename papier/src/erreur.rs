use crate::original::Refus;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Erreur {
    /// Un des textes ne prouve pas ce qu'on lui demande.
    Preuve(opn_core::Erreur),
    /// Le PDF n'est pas celui que le document annonce.
    AutrePdf,
    Pdf(Refus),
}

impl Erreur {
    pub fn code(self) -> &'static str {
        match self {
            Erreur::Preuve(e) => e.code(),
            Erreur::AutrePdf => "autre-pdf",
            Erreur::Pdf(r) => r.code(),
        }
    }
}

impl From<opn_core::Erreur> for Erreur {
    fn from(e: opn_core::Erreur) -> Self {
        Erreur::Preuve(e)
    }
}

impl From<Refus> for Erreur {
    fn from(r: Refus) -> Self {
        Erreur::Pdf(r)
    }
}
