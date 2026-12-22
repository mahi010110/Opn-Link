//! Ce que cette partie expose au navigateur. Les heures arrivent en millisecondes (`Date.now()`),
//! les erreurs repartent avec leur code, que l'écran traduit.

use js_sys::Function;
use opn_core::{CleAppareil, CodeDeClasse, SecretsDeClasse};
use wasm_bindgen::prelude::*;

use crate::original::{Original, Signataire};
use crate::signe::{Erreur, Preuves};

impl From<Erreur> for JsValue {
    fn from(e: Erreur) -> Self {
        JsError::new(e.code()).into()
    }
}

/// Ce qu'on sait d'un PDF avant de l'envoyer à signer.
#[wasm_bindgen]
pub struct Examen {
    pub pages: usize,
    /// Ses cases de signature qui se rempliront toutes seules.
    pub cases_de_l_apprenant: usize,
    pub cases_du_centre: usize,
    /// Celles qui resteront vides : une autre personne y signe, ou leur nom ne dit pas qui.
    pub cases_vides: usize,
}

/// Regarde si un PDF peut se signer. Sinon, l'erreur dit pourquoi.
#[wasm_bindgen]
pub fn examiner(pdf: &[u8]) -> Result<Examen, Erreur> {
    let original = Original::lire(pdf)?;
    let cases = original.cases();
    let combien = |qui| cases.iter().filter(|c| c.pour == Some(qui)).count();
    let (apprenant, centre) = (combien(Signataire::Apprenant), combien(Signataire::Centre));
    Ok(Examen {
        pages: original.nombre_de_pages(),
        cases_de_l_apprenant: apprenant,
        cases_du_centre: centre,
        cases_vides: cases.len() - apprenant - centre,
    })
}

/// Les textes d'une signature, réunis pour en faire un PDF.
#[wasm_bindgen]
pub struct DossierDeSignature {
    classe: SecretsDeClasse,
    porte: String,
    acceptation: String,
    document: String,
    signature: String,
    recu: Option<String>,
    contreseing: Option<String>,
}

#[wasm_bindgen]
impl DossierDeSignature {
    /// `secrets` est ce que l'appareil garde de la classe (`secrets_de_la_classe` dans le cœur).
    #[wasm_bindgen(constructor)]
    pub fn nouveau(
        code: &str,
        secrets: &str,
        porte: String,
        acceptation: String,
        document: String,
        signature: String,
    ) -> Result<DossierDeSignature, Erreur> {
        let classe = SecretsDeClasse::lire(&CodeDeClasse::lire(code)?, secrets)?;
        Ok(DossierDeSignature { classe, porte, acceptation, document, signature, recu: None, contreseing: None })
    }

    pub fn ajouter_le_recu(&mut self, texte: String) {
        self.recu = Some(texte);
    }

    pub fn ajouter_le_contreseing(&mut self, texte: String) {
        self.contreseing = Some(texte);
    }

    /// Le document signé. `appareil` est le texte des clés de celui qui le fabrique, et `heure` écrit
    /// un instant comme on le lit : « mardi 17 novembre 2026 à 9 h 14, heure de Paris ».
    pub fn en_pdf(&self, pdf: &[u8], appareil: &str, maintenant: f64, heure: &Function) -> Result<Vec<u8>, Erreur> {
        let preuves = Preuves {
            porte: &self.porte,
            acceptation: &self.acceptation,
            document: &self.document,
            signature: &self.signature,
            recu: self.recu.as_deref(),
            contreseing: self.contreseing.as_deref(),
        };
        let heure = |quand: u64| heure.call1(&JsValue::NULL, &(quand as f64).into()).ok().and_then(|t| t.as_string()).unwrap_or_default();
        crate::signe::document_signe(pdf, &self.classe, preuves, &CleAppareil::relire(appareil)?, maintenant.max(0.0) as u64, &heure)
    }
}
