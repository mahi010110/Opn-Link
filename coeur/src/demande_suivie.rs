//! Une demande suivie : un responsable demande quelque chose à la classe, ou à quelques personnes.
//! Chacune répond par un texte, un fichier, ou « C'est fait ». Les responsables voient qui a répondu,
//! jamais qui a ouvert la demande.

use crate::classe::SecretsDeClasse;
use crate::cles::{CleAppareil, ClePublique};
use crate::document::Destinataires;
use crate::encodage::{RIEN, date, identifiant, lire_signe, lire_texte_ou_rien, texte_ou_rien, texte_signe, titre};
use crate::erreur::Erreur;
use crate::fichier::Fichier;

const FORMAT: &str = "opn-link·demande·v1";
const REPONSE: &str = "opn-link·reponse·v1";

/// Une demande, signée par le responsable qui l'envoie. Une fois envoyée, elle ne change plus : on la
/// retire, et on en envoie une autre.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DemandeSuivie {
    /// 16 octets tirés au hasard, en base64url.
    pub id: String,
    pub par: ClePublique,
    pub quand: u64,
    /// L'heure à partir de laquelle la montrer.
    pub arrivee: u64,
    /// Celle de quelques personnes ne part que dans leurs boîtes : trouvée sur le fil, elle ne compte pas.
    pub pour: Destinataires,
    /// Le dernier jour pour répondre.
    pub avant: Option<String>,
    pub titre: String,
    /// Ce que le titre ne dit pas.
    pub texte: Option<String>,
}

impl DemandeSuivie {
    fn verifier(&self) -> Result<(), Erreur> {
        identifiant(&self.id)?;
        self.avant.as_deref().map(date).transpose()?;
        titre(&self.titre)?;
        if self.quand <= self.arrivee { Ok(()) } else { Err(Erreur::ChampInvalide) }
    }

    /// Le responsable qui l'envoie la signe.
    pub fn signer(&self, classe: &SecretsDeClasse, responsable: &CleAppareil) -> Result<String, Erreur> {
        self.verifier()?;
        if self.par != responsable.publique() {
            return Err(Erreur::PasLeFormateur);
        }
        texte_signe(
            FORMAT,
            &[
                classe.etiquette(),
                &self.id,
                &self.par.texte(),
                &self.quand.to_string(),
                &self.arrivee.to_string(),
                self.pour.texte(),
                self.avant.as_deref().unwrap_or(RIEN),
                &self.titre,
                &texte_ou_rien(self.texte.as_deref())?,
            ],
            responsable,
        )
    }

    /// Relit une demande de cette classe. Elle ne compte que signée par l'un des responsables donnés.
    pub fn lire(classe: &SecretsDeClasse, texte: &str, responsables: &[ClePublique]) -> Result<Self, Erreur> {
        let (champs, signature, signe) = lire_signe(texte, FORMAT)?;
        let [etiquette, id, par, quand, arrivee, pour, avant, titre, contenu] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        if etiquette != classe.etiquette() {
            return Err(Erreur::AutreSeance);
        }
        let nombre = |t: &str| t.parse::<u64>().map_err(|_| Erreur::Encodage);
        let demande = DemandeSuivie {
            id: id.into(),
            par: ClePublique::lire(par)?,
            quand: nombre(quand)?,
            arrivee: nombre(arrivee)?,
            pour: Destinataires::lire(pour)?,
            avant: (avant != RIEN).then(|| avant.into()),
            titre: titre.into(),
            texte: lire_texte_ou_rien(contenu)?,
        };
        if !responsables.contains(&demande.par) {
            return Err(Erreur::PasLeFormateur);
        }
        demande.par.verifier(signe.as_bytes(), &signature)?;
        demande.verifier()?;
        Ok(demande)
    }
}

/// Ce qu'un apprenant répond à une demande : un texte, un fichier, ou les deux. Sans rien, il dit que
/// c'est fait. La réponse la plus récente compte.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Reponse {
    /// L'identifiant de la demande.
    pub demande: String,
    pub de: ClePublique,
    pub quand: u64,
    pub texte: Option<String>,
    pub fichier: Option<Fichier>,
}

impl Reponse {
    pub fn signer(
        classe: &SecretsDeClasse,
        apprenant: &CleAppareil,
        demande: &str,
        texte: Option<&str>,
        fichier: Option<&Fichier>,
        quand: u64,
    ) -> Result<String, Erreur> {
        let champs = [
            classe.etiquette(),
            identifiant(demande)?,
            &apprenant.publique().texte(),
            &quand.to_string(),
            &texte_ou_rien(texte)?,
            &fichier.map_or_else(|| RIEN.into(), Fichier::texte),
        ];
        texte_signe(REPONSE, &champs, apprenant)
    }

    /// Relit une réponse, et vérifie qu'elle est faite pour cette classe et signée par la clé qu'elle porte.
    pub fn lire(classe: &SecretsDeClasse, texte: &str) -> Result<Self, Erreur> {
        let (champs, signature, signe) = lire_signe(texte, REPONSE)?;
        let [etiquette, demande, de, quand, contenu, fichier] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        if etiquette != classe.etiquette() {
            return Err(Erreur::AutreSeance);
        }
        let de = ClePublique::lire(de)?;
        de.verifier(signe.as_bytes(), &signature)?;
        Ok(Reponse {
            demande: identifiant(demande)?.into(),
            de,
            quand: quand.parse().map_err(|_| Erreur::Encodage)?,
            texte: lire_texte_ou_rien(contenu)?,
            fichier: if fichier == RIEN { None } else { Some(Fichier::lire(fichier)?) },
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classe::CodeDeClasse;
    use crate::encodage::{TEXTE_AU_PLUS, b64, nouvel_identifiant};
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    fn cles() -> (SecretsDeClasse, CleAppareil, CleAppareil, CleAppareil) {
        let [awa, julien, lea] = [(); 3].map(|()| CleAppareil::nouvelle().unwrap());
        (CodeDeClasse::nouveau().unwrap().secrets(), awa, julien, lea)
    }

    fn attestation(par: &CleAppareil) -> DemandeSuivie {
        DemandeSuivie {
            id: nouvel_identifiant().unwrap(),
            par: par.publique(),
            quand: 5,
            arrivee: 9,
            pour: Destinataires::Classe,
            avant: Some("2026-11-20".into()),
            titre: "Attestation de responsabilité civile".into(),
            texte: Some("Demande-la à ton assurance.\nUne photo suffit.".into()),
        }
    }

    #[test]
    fn une_demande_se_relit_telle_qu_elle_est_partie() {
        let (classe, awa, julien, _) = cles();
        let responsables = [awa.publique(), julien.publique()];
        let entiere = attestation(&awa);
        let courte = DemandeSuivie { pour: Destinataires::Personnes, avant: None, texte: None, arrivee: 5, ..attestation(&julien) };
        for (d, par) in [(entiere, &awa), (courte, &julien)] {
            assert_eq!(DemandeSuivie::lire(&classe, &d.signer(&classe, par).unwrap(), &responsables), Ok(d));
        }
    }

    #[test]
    fn seul_un_responsable_demande() {
        let (classe, awa, _, lea) = cles();
        let responsables = [awa.publique()];
        let de_lea = attestation(&lea).signer(&classe, &lea).unwrap();
        assert_eq!(DemandeSuivie::lire(&classe, &de_lea, &responsables), Err(Erreur::PasLeFormateur));
        assert_eq!(attestation(&awa).signer(&classe, &lea), Err(Erreur::PasLeFormateur));
        // Léa met la clé d'Awa, et signe avec la sienne.
        let d = attestation(&awa);
        let champs = [classe.etiquette(), &d.id, &d.par.texte(), "5", "9", "classe", "-", &d.titre, "-"];
        let au_nom_d_awa = texte_signe(FORMAT, &champs, &lea).unwrap();
        assert_eq!(DemandeSuivie::lire(&classe, &au_nom_d_awa, &responsables), Err(Erreur::SignatureInvalide));
        assert!(DemandeSuivie::lire(&classe, &texte_signe(FORMAT, &champs, &awa).unwrap(), &responsables).is_ok());
    }

    #[test]
    fn une_demande_changee_ou_d_une_autre_classe_ne_compte_pas() {
        let (classe, awa, _, _) = cles();
        let responsables = [awa.publique()];
        let demande = attestation(&awa);
        let texte = demande.signer(&classe, &awa).unwrap();
        for change in [
            texte.replace(&demande.id, &nouvel_identifiant().unwrap()),
            texte.replace("\n9\n", "\n8\n"),
            texte.replace("\nclasse\n", "\npersonnes\n"),
            texte.replace("\n2026-11-20\n", "\n2026-11-27\n"),
            texte.replace("Attestation", "Assurance"),
            texte.replace(&b64(demande.texte.as_ref().unwrap().as_bytes()), "-"),
        ] {
            assert_ne!(change, texte);
            assert_eq!(DemandeSuivie::lire(&classe, &change, &responsables), Err(Erreur::SignatureInvalide));
        }
        assert_eq!(DemandeSuivie::lire(&CodeDeClasse::nouveau().unwrap().secrets(), &texte, &responsables), Err(Erreur::AutreSeance));
        assert_eq!(DemandeSuivie::lire(&classe, &texte.replacen("·v1\n", "·v2\n", 1), &responsables), Err(Erreur::Encodage));
    }

    #[test]
    fn une_demande_mal_formee_ne_part_pas_et_ne_se_lit_pas() {
        let (classe, awa, _, _) = cles();
        let bonne = || attestation(&awa);
        for (raison, fausse) in [
            ("un identifiant court", DemandeSuivie { id: "court".into(), ..bonne() }),
            ("un titre vide", DemandeSuivie { titre: String::new(), ..bonne() }),
            ("un titre sur deux lignes", DemandeSuivie { titre: "Attestation\nd'assurance".into(), ..bonne() }),
            ("un titre trop long", DemandeSuivie { titre: "é".repeat(101), ..bonne() }),
            ("une date qui n'en est pas une", DemandeSuivie { avant: Some("vendredi".into()), ..bonne() }),
            ("une arrivée avant l'envoi", DemandeSuivie { arrivee: 4, ..bonne() }),
            ("un texte vide", DemandeSuivie { texte: Some(" \n".into()), ..bonne() }),
            ("un texte trop long", DemandeSuivie { texte: Some("a".repeat(TEXTE_AU_PLUS + 1)), ..bonne() }),
        ] {
            assert_eq!(fausse.signer(&classe, &awa), Err(Erreur::ChampInvalide), "{raison}");
        }
        assert!(DemandeSuivie { titre: "é".repeat(100), texte: Some("a".repeat(TEXTE_AU_PLUS)), ..bonne() }.signer(&classe, &awa).is_ok());

        // Bien signées par une autre app, mais mal formées.
        let (id, cle) = (nouvel_identifiant().unwrap(), awa.publique().texte());
        let lue = |champs: [&str; 8]| {
            let champs: Vec<&str> = [classe.etiquette()].into_iter().chain(champs).collect();
            DemandeSuivie::lire(&classe, &texte_signe(FORMAT, &champs, &awa).unwrap(), &[awa.publique()]).map(|_| ())
        };
        let vide = b64(b"  ");
        assert_eq!(lue([&id, &cle, "5", "9", "classe", "-", "Titre", "-"]), Ok(()));
        for (champs, erreur) in [
            (["court", &cle, "5", "9", "classe", "-", "Titre", "-"], Erreur::ChampInvalide),
            ([&id, &cle, "5", "4", "classe", "-", "Titre", "-"], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "responsables", "-", "Titre", "-"], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "classe", "demain", "Titre", "-"], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "classe", "-", &"é".repeat(101), "-"], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "classe", "-", "Titre", &vide], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "classe", "-", "Titre", "pas du base64url"], Erreur::Encodage),
            ([&id, &cle, "cinq", "9", "classe", "-", "Titre", "-"], Erreur::Encodage),
        ] {
            assert_eq!(lue(champs), Err(erreur), "{champs:?}");
        }
    }

    #[test]
    fn on_repond_par_un_texte_un_fichier_ou_c_est_fait() {
        let (classe, _, _, lea) = cles();
        let id = nouvel_identifiant().unwrap();
        let photo = Fichier::nouveau("attestation-rc.jpg", "image/jpeg", b"attestation").unwrap();
        for (texte, fichier) in
            [(None, None), (Some("Je l’ai\ndonnée hier."), None), (None, Some(&photo)), (Some("La voilà."), Some(&photo))]
        {
            let reponse = Reponse::signer(&classe, &lea, &id, texte, fichier, 7).unwrap();
            let attendue =
                Reponse { demande: id.clone(), de: lea.publique(), quand: 7, texte: texte.map(Into::into), fichier: fichier.cloned() };
            assert_eq!(Reponse::lire(&classe, &reponse), Ok(attendue));
        }
    }

    #[test]
    fn une_reponse_changee_ou_d_une_autre_classe_ne_compte_pas() {
        let (classe, awa, _, lea) = cles();
        let id = nouvel_identifiant().unwrap();
        let photo = Fichier::nouveau("attestation-rc.jpg", "image/jpeg", b"attestation").unwrap();
        let autre = Fichier::nouveau("attestation-rc.jpg", "image/jpeg", b"autre").unwrap();
        let texte = Reponse::signer(&classe, &lea, &id, Some("La voilà."), Some(&photo), 7).unwrap();
        for change in [
            texte.replace(&id, &nouvel_identifiant().unwrap()),
            texte.replace(&lea.publique().texte(), &awa.publique().texte()),
            texte.replace("\n7\n", "\n8\n"),
            texte.replace(&b64("La voilà.".as_bytes()), "-"),
            texte.replace(&photo.texte(), &autre.texte()),
            texte.replace(&photo.texte(), "-"),
        ] {
            assert_ne!(change, texte);
            assert_eq!(Reponse::lire(&classe, &change), Err(Erreur::SignatureInvalide));
        }
        assert_eq!(Reponse::lire(&CodeDeClasse::nouveau().unwrap().secrets(), &texte), Err(Erreur::AutreSeance));
        assert_eq!(Reponse::lire(&classe, &texte.replacen("·v1\n", "·v2\n", 1)), Err(Erreur::Encodage));
    }

    #[test]
    fn une_reponse_mal_formee_ne_part_pas_et_ne_se_lit_pas() {
        let (classe, _, _, lea) = cles();
        let id = nouvel_identifiant().unwrap();
        assert_eq!(Reponse::signer(&classe, &lea, "court", None, None, 7), Err(Erreur::ChampInvalide));
        assert_eq!(Reponse::signer(&classe, &lea, &id, Some(" "), None, 7), Err(Erreur::ChampInvalide));
        assert_eq!(Reponse::signer(&classe, &lea, &id, Some(&"a".repeat(TEXTE_AU_PLUS + 1)), None, 7), Err(Erreur::ChampInvalide));

        let cle = lea.publique().texte();
        let lue = |champs: [&str; 5]| {
            let champs: Vec<&str> = [classe.etiquette()].into_iter().chain(champs).collect();
            Reponse::lire(&classe, &texte_signe(REPONSE, &champs, &lea).unwrap()).map(|_| ())
        };
        let trop_long = b64("a".repeat(TEXTE_AU_PLUS + 1).as_bytes());
        assert_eq!(lue([&id, &cle, "7", "-", "-"]), Ok(()));
        for (champs, erreur) in [
            (["court", &cle, "7", "-", "-"], Erreur::ChampInvalide),
            ([&id, &cle, "sept", "-", "-"], Erreur::Encodage),
            ([&id, &cle, "7", &trop_long, "-"], Erreur::ChampInvalide),
            ([&id, &cle, "7", "-", "attestation.pdf"], Erreur::Encodage),
        ] {
            assert_eq!(lue(champs), Err(erreur), "{champs:?}");
        }
    }
}
