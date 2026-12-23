//! La documentation partagée : un support de cours, déposé par un responsable. C'est un fichier, ou le
//! lien d'un fichier rangé ailleurs quand il est trop lourd pour les relais. N'importe quel
//! responsable peut le retirer.

use crate::classe::SecretsDeClasse;
use crate::cles::{CleAppareil, ClePublique};
use crate::encodage::{champ, identifiant, lire_signe, texte_signe, titre};
use crate::erreur::Erreur;
use crate::fichier::Fichier;

const FORMAT: &str = "opn-link·support·v1";
const LIEN_AU_PLUS: usize = 2000;

/// Qui trouve le support dans la documentation. Celui de la classe voyage sur son fil, que tous
/// lisent. Celui des responsables ne part que dans leurs lettres : trouvé sur le fil, il ne compte pas.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Lecteurs {
    Classe,
    Responsables,
}

impl Lecteurs {
    pub fn texte(self) -> &'static str {
        match self {
            Lecteurs::Classe => "classe",
            Lecteurs::Responsables => "responsables",
        }
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        match texte {
            "classe" => Ok(Lecteurs::Classe),
            "responsables" => Ok(Lecteurs::Responsables),
            _ => Err(Erreur::ChampInvalide),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Contenu {
    /// Ses octets voyagent à part, en morceaux.
    Fichier(Fichier),
    /// Une adresse `https://` ou `http://`.
    Lien(String),
}

impl Contenu {
    pub fn texte(&self) -> String {
        match self {
            Contenu::Fichier(fichier) => fichier.texte(),
            Contenu::Lien(lien) => lien.clone(),
        }
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        let Some(adresse) = texte.strip_prefix("https://").or_else(|| texte.strip_prefix("http://")) else {
            return Fichier::lire(texte).map(Contenu::Fichier);
        };
        let tient = texte.len() <= LIEN_AU_PLUS && !adresse.starts_with('/') && !champ(adresse)?.contains(char::is_whitespace);
        if tient { Ok(Contenu::Lien(texte.into())) } else { Err(Erreur::ChampInvalide) }
    }
}

/// Un support, signé par le responsable qui le dépose.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Support {
    /// 16 octets tirés au hasard, en base64url.
    pub id: String,
    pub par: ClePublique,
    pub quand: u64,
    /// L'heure à partir de laquelle le montrer.
    pub arrivee: u64,
    pub pour: Lecteurs,
    pub titre: String,
    pub contenu: Contenu,
}

impl Support {
    fn verifier(&self) -> Result<(), Erreur> {
        identifiant(&self.id)?;
        titre(&self.titre)?;
        Contenu::lire(&self.contenu.texte())?;
        if self.quand <= self.arrivee { Ok(()) } else { Err(Erreur::ChampInvalide) }
    }

    /// Le responsable qui le dépose le signe.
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
                &self.titre,
                &self.contenu.texte(),
            ],
            responsable,
        )
    }

    /// Relit un support de cette classe. Il ne compte que signé par l'un des responsables donnés.
    pub fn lire(classe: &SecretsDeClasse, texte: &str, responsables: &[ClePublique]) -> Result<Self, Erreur> {
        let (champs, signature, signe) = lire_signe(texte, FORMAT)?;
        let [etiquette, id, par, quand, arrivee, pour, titre, contenu] = champs[..] else {
            return Err(Erreur::Encodage);
        };
        if etiquette != classe.etiquette() {
            return Err(Erreur::AutreSeance);
        }
        let nombre = |t: &str| t.parse::<u64>().map_err(|_| Erreur::Encodage);
        let support = Support {
            id: id.into(),
            par: ClePublique::lire(par)?,
            quand: nombre(quand)?,
            arrivee: nombre(arrivee)?,
            pour: Lecteurs::lire(pour)?,
            titre: titre.into(),
            contenu: Contenu::lire(contenu)?,
        };
        if !responsables.contains(&support.par) {
            return Err(Erreur::PasLeFormateur);
        }
        support.par.verifier(signe.as_bytes(), &signature)?;
        support.verifier()?;
        Ok(support)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classe::CodeDeClasse;
    use crate::encodage::nouvel_identifiant;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    fn cles() -> (SecretsDeClasse, CleAppareil, CleAppareil, CleAppareil) {
        let [awa, julien, lea] = [(); 3].map(|()| CleAppareil::nouvelle().unwrap());
        (CodeDeClasse::nouveau().unwrap().secrets(), awa, julien, lea)
    }

    fn cours(par: &CleAppareil) -> Support {
        Support {
            id: nouvel_identifiant().unwrap(),
            par: par.publique(),
            quand: 5,
            arrivee: 9,
            pour: Lecteurs::Classe,
            titre: "TP réseau, séance 3".into(),
            contenu: Contenu::Fichier(Fichier::nouveau("tp-reseau.pdf", "application/pdf", b"%PDF-1.7").unwrap()),
        }
    }

    #[test]
    fn un_support_se_relit_tel_qu_il_est_parti() {
        let (classe, awa, julien, _) = cles();
        let responsables = [awa.publique(), julien.publique()];
        let lien = Contenu::Lien("https://drive.exemple.fr/d/1a2B?usp=sharing#p4".into());
        let reserve = Support { pour: Lecteurs::Responsables, arrivee: 5, contenu: lien, ..cours(&julien) };
        for (s, par) in [(cours(&awa), &awa), (reserve, &julien)] {
            assert_eq!(Support::lire(&classe, &s.signer(&classe, par).unwrap(), &responsables), Ok(s));
        }
    }

    #[test]
    fn seul_un_responsable_depose_un_support() {
        let (classe, awa, _, lea) = cles();
        let responsables = [awa.publique()];
        assert_eq!(Support::lire(&classe, &cours(&lea).signer(&classe, &lea).unwrap(), &responsables), Err(Erreur::PasLeFormateur));
        assert_eq!(cours(&awa).signer(&classe, &lea), Err(Erreur::PasLeFormateur));
        // Léa met la clé d'Awa, et signe avec la sienne.
        let s = cours(&awa);
        let champs = [classe.etiquette(), &s.id, &s.par.texte(), "5", "9", "classe", &s.titre, &s.contenu.texte()];
        let au_nom_d_awa = texte_signe(FORMAT, &champs, &lea).unwrap();
        assert_eq!(Support::lire(&classe, &au_nom_d_awa, &responsables), Err(Erreur::SignatureInvalide));
        assert_eq!(Support::lire(&classe, &texte_signe(FORMAT, &champs, &awa).unwrap(), &responsables), Ok(s));
    }

    #[test]
    fn un_support_change_ou_d_une_autre_classe_ne_compte_pas() {
        let (classe, awa, _, _) = cles();
        let responsables = [awa.publique()];
        let support = cours(&awa);
        let texte = support.signer(&classe, &awa).unwrap();
        for change in [
            texte.replace(&support.id, &nouvel_identifiant().unwrap()),
            texte.replace("\n9\n", "\n8\n"),
            texte.replace("\nclasse\n", "\nresponsables\n"),
            texte.replace("séance 3", "séance 4"),
            texte.replace(&support.contenu.texte(), &cours(&awa).contenu.texte()),
            texte.replace(&support.contenu.texte(), "https://drive.exemple.fr/d/1a2B"),
        ] {
            assert_ne!(change, texte);
            assert_eq!(Support::lire(&classe, &change, &responsables), Err(Erreur::SignatureInvalide));
        }
        assert_eq!(Support::lire(&CodeDeClasse::nouveau().unwrap().secrets(), &texte, &responsables), Err(Erreur::AutreSeance));
        assert_eq!(Support::lire(&classe, &texte.replacen("·v1\n", "·v2\n", 1), &responsables), Err(Erreur::Encodage));
    }

    #[test]
    fn un_support_mal_forme_ne_part_pas_et_ne_se_lit_pas() {
        let (classe, awa, _, _) = cles();
        let lien = |l: &str| Support { contenu: Contenu::Lien(l.into()), ..cours(&awa) };
        let trop_long = format!("https://{}", "a".repeat(LIEN_AU_PLUS - 7));
        for (raison, faux) in [
            ("un identifiant court", Support { id: "court".into(), ..cours(&awa) }),
            ("un titre vide", Support { titre: String::new(), ..cours(&awa) }),
            ("un titre trop long", Support { titre: "é".repeat(101), ..cours(&awa) }),
            ("une arrivée avant l'envoi", Support { arrivee: 4, ..cours(&awa) }),
            ("un lien sans adresse", lien("https://")),
            ("un lien sans serveur", lien("https:///fichier.pdf")),
            ("un lien avec une espace", lien("https://drive.exemple.fr/tp reseau.pdf")),
            ("un lien sur deux lignes", lien("https://drive.exemple.fr/\ntp.pdf")),
            ("un lien trop long", lien(&trop_long)),
        ] {
            assert_eq!(faux.signer(&classe, &awa), Err(Erreur::ChampInvalide), "{raison}");
        }
        assert!(lien(&trop_long[..trop_long.len() - 1]).signer(&classe, &awa).is_ok());
        assert!(lien("http://intranet.exemple.fr/tp.pdf").signer(&classe, &awa).is_ok());
        for autre in ["javascript:alert(1)", "file:///etc/hosts", "drive.exemple.fr", "HTTPS://drive.exemple.fr"] {
            assert_eq!(lien(autre).signer(&classe, &awa), Err(Erreur::Encodage), "{autre}");
        }

        // Bien signés par une autre app, mais mal formés.
        let (id, cle) = (nouvel_identifiant().unwrap(), awa.publique().texte());
        let lu = |champs: [&str; 7]| {
            let champs: Vec<&str> = [classe.etiquette()].into_iter().chain(champs).collect();
            Support::lire(&classe, &texte_signe(FORMAT, &champs, &awa).unwrap(), &[awa.publique()]).map(|_| ())
        };
        let bon = "https://drive.exemple.fr/tp.pdf";
        assert_eq!(lu([&id, &cle, "5", "9", "classe", "Titre", bon]), Ok(()));
        for (champs, erreur) in [
            (["court", &cle, "5", "9", "classe", "Titre", bon], Erreur::ChampInvalide),
            ([&id, &cle, "5", "4", "classe", "Titre", bon], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "personnes", "Titre", bon], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "classe", &"é".repeat(101), bon], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "classe", "Titre", "https://un deux"], Erreur::ChampInvalide),
            ([&id, &cle, "5", "9", "classe", "Titre", "javascript:alert(1)"], Erreur::Encodage),
            ([&id, &cle, "5", "neuf", "classe", "Titre", bon], Erreur::Encodage),
        ] {
            assert_eq!(lu(champs), Err(erreur), "{champs:?}");
        }
    }
}
