//! Ce que cette partie expose au navigateur. Les heures arrivent en millisecondes (`Date.now()`),
//! les erreurs repartent avec leur code, que l'écran traduit.

use std::cmp::Ordering;

use js_sys::{Array, Function};
use opn_core::{CleAppareil, ClePublique, CodeDeClasse, SecretsDeClasse};
use wasm_bindgen::prelude::*;

use crate::erreur::Erreur;
use crate::feuilles::{FeuilleClose, Identites, feuilles_de_presence};
use crate::horloge::Horloge;
use crate::original::{Original, Signataire};
use crate::signe::{Preuves, document_signe};

impl From<Erreur> for JsValue {
    fn from(e: Erreur) -> Self {
        JsError::new(e.code()).into()
    }
}

/// Demande au navigateur de combien de minutes son fuseau avance sur le temps universel à cet instant,
/// et son nom : `[60, 'heure de Paris']`.
fn fuseau_du_navigateur(fuseau: &Function, quand: u64) -> (i64, String) {
    let rendu = fuseau.call1(&JsValue::NULL, &(quand as f64).into()).ok().and_then(|r| r.dyn_into::<Array>().ok()).unwrap_or_default();
    (rendu.get(0).as_f64().unwrap_or_default() as i64, rendu.get(1).as_string().unwrap_or_default())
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
    identite: Option<String>,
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
        Ok(DossierDeSignature { classe, porte, acceptation, identite: None, document, signature, recu: None, contreseing: None })
    }

    /// L'identité de l'apprenant, vérifiée par un responsable.
    pub fn ajouter_l_identite(&mut self, texte: String) {
        self.identite = Some(texte);
    }

    pub fn ajouter_le_recu(&mut self, texte: String) {
        self.recu = Some(texte);
    }

    pub fn ajouter_le_contreseing(&mut self, texte: String) {
        self.contreseing = Some(texte);
    }

    /// Le document signé. `appareil` est le texte des clés de celui qui le fabrique, et `fuseau(quand)`
    /// dit l'heure du navigateur : `[60, 'heure de Paris']`.
    pub fn en_pdf(&self, pdf: &[u8], appareil: &str, maintenant: f64, fuseau: &Function) -> Result<Vec<u8>, Erreur> {
        let preuves = Preuves {
            porte: &self.porte,
            acceptation: &self.acceptation,
            identite: self.identite.as_deref(),
            document: &self.document,
            signature: &self.signature,
            recu: self.recu.as_deref(),
            contreseing: self.contreseing.as_deref(),
        };
        let horloge = Horloge { fuseau: &|quand| fuseau_du_navigateur(fuseau, quand) };
        document_signe(pdf, &self.classe, preuves, &CleAppareil::relire(appareil)?, maintenant.max(0.0) as u64, horloge)
    }
}

/// Les feuilles closes d'une demi-journée ou d'un mois, réunies pour en faire un PDF.
#[wasm_bindgen]
pub struct DossierDeFeuilles {
    classe: SecretsDeClasse,
    feuilles: Vec<FeuilleClose>,
    identites: Option<Identites>,
}

#[wasm_bindgen]
impl DossierDeFeuilles {
    #[wasm_bindgen(constructor)]
    pub fn nouveau(code: &str, secrets: &str) -> Result<DossierDeFeuilles, Erreur> {
        let classe = SecretsDeClasse::lire(&CodeDeClasse::lire(code)?, secrets)?;
        Ok(DossierDeFeuilles { classe, feuilles: Vec::new(), identites: None })
    }

    /// Ajoute une feuille que l'appareil a déjà vérifiée : son journal, l'empreinte gardée ce jour-là, la
    /// porte de la classe au moment de l'appel, et la clé de chaque personne dont l'absence est justifiée.
    pub fn ajouter(&mut self, journal: String, empreinte: String, porte: String, justifiees: Vec<String>) -> Result<(), Erreur> {
        let justifiees = justifiees.iter().map(|c| ClePublique::lire(c)).collect::<Result<_, _>>()?;
        self.feuilles.push(FeuilleClose { journal, empreinte, porte, justifiees, depots: Vec::new() });
        Ok(())
    }

    /// Une preuve du registre public pour la dernière feuille ajoutée, et quand elle y a été déposée.
    pub fn ajouter_une_preuve(&mut self, preuve: String, quand: f64) {
        if let Some(feuille) = self.feuilles.last_mut() {
            feuille.depots.push((preuve, quand.max(0.0) as u64));
        }
    }

    /// Les identités vérifiées de la classe, et sa porte d'aujourd'hui. Seules celles des personnes de ces
    /// feuilles sont jointes.
    pub fn ajouter_les_identites(&mut self, porte: String, textes: Vec<String>) {
        self.identites = Some(Identites { porte, textes });
    }

    /// Les feuilles en PDF. `fuseau(quand)` dit l'heure du navigateur, et `ranger(a, b)` compare deux noms
    /// comme les écrans : un nombre négatif quand le premier passe devant.
    pub fn en_pdf(&self, appareil: &str, maintenant: f64, fuseau: &Function, ranger: &Function) -> Result<Vec<u8>, Erreur> {
        let horloge = Horloge { fuseau: &|quand| fuseau_du_navigateur(fuseau, quand) };
        let ranger = |a: &str, b: &str| {
            let rendu = ranger.call2(&JsValue::NULL, &a.into(), &b.into()).ok().and_then(|r| r.as_f64()).unwrap_or_default();
            rendu.partial_cmp(&0.0).unwrap_or(Ordering::Equal)
        };
        let (appareil, maintenant) = (CleAppareil::relire(appareil)?, maintenant.max(0.0) as u64);
        feuilles_de_presence(&self.classe, &self.feuilles, self.identites.as_ref(), &appareil, maintenant, horloge, &ranger)
    }
}
