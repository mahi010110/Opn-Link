//! Le suivi de la recherche de stage ou d'alternance. Le chef règle un questionnaire, qui voyage dans
//! la porte avec ses autres réglages. À chaque période, l'apprenant fait le point : il répond aux
//! questions, et dit où il en est. Son point part aux seuls responsables.

use crate::classe::SecretsDeClasse;
use crate::cles::{CleAppareil, ClePublique};
use crate::encodage::{
    RIEN, TEXTE_AU_PLUS, a_signer, b64, champ, date, de_b64, lire_signe, lire_texte_ou_rien, texte_ou_rien, texte_signe, titre,
};
use crate::erreur::Erreur;
use crate::fichier::Fichier;

const QUESTIONNAIRE: &str = "opn-link·questionnaire·v1";
const POINT: &str = "opn-link·point·v1";
/// Le début du réglage qui porte le questionnaire, en base64url.
const REGLAGE: &str = "recherche:";
const SEMAINES_AU_PLUS: u8 = 52;
const QUESTIONS_AU_PLUS: usize = 10;

/// Ce que cherche la classe.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Recherche {
    Alternance,
    Stage,
}

impl Recherche {
    pub fn texte(self) -> &'static str {
        match self {
            Recherche::Alternance => "alternance",
            Recherche::Stage => "stage",
        }
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        match texte {
            "alternance" => Ok(Recherche::Alternance),
            "stage" => Ok(Recherche::Stage),
            _ => Err(Erreur::ChampInvalide),
        }
    }
}

/// Une question du chef : elle attend un nombre, ou quelques mots.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Question {
    Nombre(String),
    Texte(String),
}

impl Question {
    fn parties(&self) -> Result<(&'static str, &str), Erreur> {
        let (sorte, question) = match self {
            Question::Nombre(q) => ("nombre", q),
            Question::Texte(q) => ("texte", q),
        };
        Ok((sorte, titre(champ(question)?)?))
    }

    /// `nombre Candidatures envoyées`, ou `texte Ce qui te bloque`.
    pub fn texte(&self) -> Result<String, Erreur> {
        let (sorte, question) = self.parties()?;
        Ok(format!("{sorte} {question}"))
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        let (sorte, question) = texte.split_once(' ').ok_or(Erreur::Encodage)?;
        Self::de(sorte, question)
    }

    fn de(sorte: &str, question: &str) -> Result<Self, Erreur> {
        let question = titre(champ(question)?)?.into();
        match sorte {
            "nombre" => Ok(Question::Nombre(question)),
            "texte" => Ok(Question::Texte(question)),
            _ => Err(Erreur::ChampInvalide),
        }
    }
}

/// Ce que le chef demande à la classe, et tous les combien. « Où en es-tu » n'y est pas : elle est
/// toujours posée.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Questionnaire {
    pub recherche: Recherche,
    /// Il revient toutes les tant de semaines.
    pub semaines: u8,
    /// Le lundi où le suivi commence.
    pub depuis: String,
    pub questions: Vec<Question>,
}

impl Questionnaire {
    fn verifier(self) -> Result<Self, Erreur> {
        date(&self.depuis)?;
        let bon = (1..=SEMAINES_AU_PLUS).contains(&self.semaines) && self.questions.len() <= QUESTIONS_AU_PLUS;
        if bon { Ok(self) } else { Err(Erreur::ChampInvalide) }
    }

    /// Le réglage que le chef met dans la porte. C'est elle qu'il signe.
    pub fn reglage(self) -> Result<String, Erreur> {
        let q = self.verifier()?;
        let mut champs = vec![q.recherche.texte().to_owned(), q.semaines.to_string(), q.depuis];
        for question in &q.questions {
            champs.push(question.texte()?);
        }
        let texte = a_signer(QUESTIONNAIRE, &champs.iter().map(String::as_str).collect::<Vec<_>>())?;
        Ok(format!("{REGLAGE}{}", b64(&texte)))
    }

    /// Le questionnaire, parmi les réglages de la porte. Rien si le suivi est éteint, ou si une version
    /// plus récente l'a écrit.
    pub fn des_reglages(reglages: &[String]) -> Option<Self> {
        reglages.iter().find_map(|r| Self::lire(r.strip_prefix(REGLAGE)?).ok())
    }

    fn lire(valeur: &str) -> Result<Self, Erreur> {
        let texte = String::from_utf8(de_b64(valeur)?).map_err(|_| Erreur::Encodage)?;
        let mut lignes = texte.split('\n');
        if lignes.next() != Some(QUESTIONNAIRE) {
            return Err(Erreur::Encodage);
        }
        let mut suivante = || lignes.next().ok_or(Erreur::Encodage);
        Questionnaire {
            recherche: Recherche::lire(suivante()?)?,
            semaines: suivante()?.parse().map_err(|_| Erreur::Encodage)?,
            depuis: suivante()?.into(),
            questions: lignes.map(Question::lire).collect::<Result<_, _>>()?,
        }
        .verifier()
    }
}

/// Où en est la recherche d'un apprenant.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Avancee {
    Avance,
    Bloque,
    Trouve,
}

impl Avancee {
    pub fn texte(self) -> &'static str {
        match self {
            Avancee::Avance => "avance",
            Avancee::Bloque => "bloque",
            Avancee::Trouve => "trouve",
        }
    }

    pub fn lire(texte: &str) -> Result<Self, Erreur> {
        match texte {
            "avance" => Ok(Avancee::Avance),
            "bloque" => Ok(Avancee::Bloque),
            "trouve" => Ok(Avancee::Trouve),
            _ => Err(Erreur::ChampInvalide),
        }
    }
}

/// Une question, et ce que l'apprenant y répond : des chiffres, ou ce qu'il a écrit. Un texte peut
/// rester vide.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Repondu {
    pub question: Question,
    pub reponse: String,
}

impl Repondu {
    /// `nombre 4 Candidatures envoyées`. Un texte s'écrit en base64url, ou `-` s'il est vide.
    fn texte(&self) -> Result<String, Erreur> {
        let (sorte, question) = self.question.parties()?;
        let reponse = match self.question {
            Question::Nombre(_) => nombre(&self.reponse)?,
            Question::Texte(_) => texte_ou_rien(Some(&*self.reponse).filter(|t| !t.trim().is_empty()))?,
        };
        Ok(format!("{sorte} {reponse} {question}"))
    }

    fn lire(texte: &str) -> Result<Self, Erreur> {
        let [sorte, reponse, question] = texte.splitn(3, ' ').collect::<Vec<_>>()[..] else {
            return Err(Erreur::Encodage);
        };
        let question = Question::de(sorte, question)?;
        let reponse = match question {
            Question::Nombre(_) => nombre(reponse)?,
            Question::Texte(_) => lire_texte_ou_rien(reponse)?.unwrap_or_default(),
        };
        Ok(Repondu { question, reponse })
    }
}

fn nombre(chiffres: &str) -> Result<String, Erreur> {
    chiffres.parse::<u32>().map(|n| n.to_string()).map_err(|_| Erreur::ChampInvalide)
}

/// Le point d'un apprenant sur sa recherche, signé par son appareil. Pour une période, le plus récent
/// compte. Les questions y sont écrites : la réponse garde son sens quand le chef change le questionnaire.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Point {
    pub de: ClePublique,
    /// Le lundi où commence la période.
    pub periode: String,
    pub quand: u64,
    pub avancee: Avancee,
    /// Ce qu'il joint s'il le veut : une photo ou un PDF.
    pub preuve: Option<Fichier>,
    pub reponses: Vec<Repondu>,
}

impl Point {
    /// Les réponses ensemble ne dépassent pas un message : la lettre qui les porte passe par les relais.
    fn verifier(periode: &str, reponses: &[Repondu]) -> Result<(), Erreur> {
        date(periode)?;
        let ecrit: usize = reponses.iter().map(|r| r.reponse.len()).sum();
        let bon = reponses.len() <= QUESTIONS_AU_PLUS && ecrit <= TEXTE_AU_PLUS;
        if bon { Ok(()) } else { Err(Erreur::ChampInvalide) }
    }

    pub fn signer(
        classe: &SecretsDeClasse,
        apprenant: &CleAppareil,
        periode: &str,
        avancee: Avancee,
        reponses: &[Repondu],
        preuve: Option<&Fichier>,
        quand: u64,
    ) -> Result<String, Erreur> {
        Self::verifier(periode, reponses)?;
        let mut champs = vec![
            classe.etiquette().to_owned(),
            apprenant.publique().texte(),
            periode.into(),
            quand.to_string(),
            avancee.texte().into(),
            preuve.map_or_else(|| RIEN.into(), Fichier::texte),
        ];
        for r in reponses {
            champs.push(r.texte()?);
        }
        texte_signe(POINT, &champs.iter().map(String::as_str).collect::<Vec<_>>(), apprenant)
    }

    /// Relit un point, et vérifie qu'il est fait pour cette classe et signé par la clé qu'il porte.
    pub fn lire(classe: &SecretsDeClasse, texte: &str) -> Result<Self, Erreur> {
        let (champs, signature, signe) = lire_signe(texte, POINT)?;
        let [etiquette, de, periode, quand, avancee, preuve, reponses @ ..] = &champs[..] else {
            return Err(Erreur::Encodage);
        };
        if *etiquette != classe.etiquette() {
            return Err(Erreur::AutreSeance);
        }
        let de = ClePublique::lire(de)?;
        de.verifier(signe.as_bytes(), &signature)?;
        let reponses = reponses.iter().map(|r| Repondu::lire(r)).collect::<Result<Vec<_>, _>>()?;
        Self::verifier(periode, &reponses)?;
        Ok(Point {
            de,
            periode: (*periode).into(),
            quand: quand.parse().map_err(|_| Erreur::Encodage)?,
            avancee: Avancee::lire(avancee)?,
            preuve: if *preuve == RIEN { None } else { Some(Fichier::lire(preuve)?) },
            reponses,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classe::CodeDeClasse;
    use crate::entree::{Porte, Responsable, Role};
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    fn nombre_de(question: &str) -> Question {
        Question::Nombre(question.into())
    }

    fn texte_de(question: &str) -> Question {
        Question::Texte(question.into())
    }

    fn chaque_semaine() -> Questionnaire {
        Questionnaire {
            recherche: Recherche::Alternance,
            semaines: 1,
            depuis: "2026-11-16".into(),
            questions: vec![nombre_de("Candidatures envoyées"), nombre_de("Entretiens"), texte_de("Ce qui te bloque")],
        }
    }

    fn repondu(question: Question, reponse: &str) -> Repondu {
        Repondu { question, reponse: reponse.into() }
    }

    fn reponses() -> Vec<Repondu> {
        vec![
            repondu(nombre_de("Candidatures envoyées"), "4"),
            repondu(nombre_de("Entretiens"), "0"),
            repondu(texte_de("Ce qui te bloque"), "Personne ne répond.\nJe relance lundi."),
            repondu(texte_de("Une piste"), ""),
        ]
    }

    #[test]
    fn le_questionnaire_voyage_dans_la_porte() {
        let classe = CodeDeClasse::nouveau().unwrap().secrets();
        let awa = CleAppareil::nouvelle().unwrap();
        let chef =
            Responsable { prenom: "Awa".into(), nom: "Diallo".into(), role: Role::Formateur, cle: awa.publique(), boite: awa.boite() };
        let porte = |reglages: &[&str]| {
            let texte =
                Porte::signer(&classe, "BTS", "Centre", "9:00-12:30", "13:30-17:00", reglages, std::slice::from_ref(&chef), &awa, 1)
                    .unwrap();
            Porte::lire(&classe, &texte).unwrap()
        };
        let court = Questionnaire { recherche: Recherche::Stage, semaines: 52, depuis: "2026-09-07".into(), questions: Vec::new() };
        for q in [chaque_semaine(), court] {
            let lue = porte(&["un-reglage-a-venir", &q.clone().reglage().unwrap(), "documents-au-centre"]);
            assert_eq!(Questionnaire::des_reglages(&lue.reglages), Some(q));
            assert_eq!(lue.reglages.len(), 3);
        }
        assert_eq!(Questionnaire::des_reglages(&porte(&["documents-au-centre"]).reglages), None);
    }

    #[test]
    fn un_questionnaire_mal_forme_ne_se_regle_pas_et_ne_se_lit_pas() {
        let dix = |n| vec![nombre_de("Candidatures envoyées"); n];
        for (raison, faux) in [
            ("jamais", Questionnaire { semaines: 0, ..chaque_semaine() }),
            ("plus d'un an", Questionnaire { semaines: 53, ..chaque_semaine() }),
            ("une date qui n'en est pas une", Questionnaire { depuis: "lundi".into(), ..chaque_semaine() }),
            ("onze questions", Questionnaire { questions: dix(11), ..chaque_semaine() }),
            ("une question vide", Questionnaire { questions: vec![nombre_de("")], ..chaque_semaine() }),
            ("une question sur deux lignes", Questionnaire { questions: vec![texte_de("Ce qui\nte bloque")], ..chaque_semaine() }),
            ("une question trop longue", Questionnaire { questions: vec![texte_de(&"é".repeat(101))], ..chaque_semaine() }),
        ] {
            assert_eq!(faux.reglage(), Err(Erreur::ChampInvalide), "{raison}");
        }
        assert!(Questionnaire { questions: dix(10), ..chaque_semaine() }.reglage().is_ok());

        // Écrits par une autre app. Celui d'une version plus récente reste dans la porte, sans se lire.
        let lu = |texte: &str| Questionnaire::des_reglages(&[format!("{REGLAGE}{}", b64(texte.as_bytes()))]);
        let bon = format!("{QUESTIONNAIRE}\nstage\n2\n2026-11-16\nnombre Candidatures envoyées");
        assert_eq!(lu(&bon).unwrap().questions, [nombre_de("Candidatures envoyées")]);
        for (raison, texte) in [
            ("une version plus récente", bon.replace("·v1\n", "·v2\n")),
            ("une recherche inconnue", bon.replace("\nstage\n", "\nemploi\n")),
            ("une semaine en lettres", bon.replace("\n2\n", "\ndeux\n")),
            ("jamais", bon.replace("\n2\n", "\n0\n")),
            ("une date qui n'en est pas une", bon.replace("2026-11-16", "lundi")),
            ("une question d'une sorte inconnue", bon.replace("nombre ", "dessin ")),
            ("une question vide", bon.replace("nombre Candidatures envoyées", "nombre ")),
            ("sans la date", format!("{QUESTIONNAIRE}\nstage\n2")),
            ("onze questions", format!("{bon}{}", "\nnombre Entretiens".repeat(10))),
        ] {
            assert_ne!(texte, bon, "{raison}");
            assert_eq!(lu(&texte), None, "{raison}");
        }
        assert_eq!(Questionnaire::des_reglages(&["recherche:pas du base64url".into(), "recherche".into()]), None);
    }

    #[test]
    fn un_point_se_relit_tel_qu_il_est_parti() {
        let classe = CodeDeClasse::nouveau().unwrap().secrets();
        let lea = CleAppareil::nouvelle().unwrap();
        let convention = Fichier::nouveau("convention.pdf", "application/pdf", b"%PDF-1.7").unwrap();
        for (avancee, reponses, preuve) in
            [(Avancee::Avance, reponses(), None), (Avancee::Bloque, Vec::new(), None), (Avancee::Trouve, reponses(), Some(convention))]
        {
            let texte = Point::signer(&classe, &lea, "2026-11-16", avancee, &reponses, preuve.as_ref(), 5).unwrap();
            let lu = Point { de: lea.publique(), periode: "2026-11-16".into(), quand: 5, avancee, preuve, reponses };
            assert_eq!(Point::lire(&classe, &texte), Ok(lu));
        }
    }

    #[test]
    fn un_point_change_ou_signe_par_un_autre_ne_compte_pas() {
        let classe = CodeDeClasse::nouveau().unwrap().secrets();
        let [lea, noah] = [(); 2].map(|()| CleAppareil::nouvelle().unwrap());
        let texte = Point::signer(&classe, &lea, "2026-11-16", Avancee::Bloque, &reponses(), None, 5).unwrap();
        for change in [
            texte.replace(&lea.publique().texte(), &noah.publique().texte()),
            texte.replace("\n2026-11-16\n", "\n2026-11-23\n"),
            texte.replace("\n5\n", "\n6\n"),
            texte.replace("\nbloque\n", "\ntrouve\n"),
            texte.replace("\nnombre 4 ", "\nnombre 40 "),
            texte.replace(" Entretiens", " Réponses"),
        ] {
            assert_ne!(change, texte);
            assert_eq!(Point::lire(&classe, &change), Err(Erreur::SignatureInvalide));
        }
        assert_eq!(Point::lire(&CodeDeClasse::nouveau().unwrap().secrets(), &texte), Err(Erreur::AutreSeance));
        assert_eq!(Point::lire(&classe, &texte.replacen("·v1\n", "·v2\n", 1)), Err(Erreur::Encodage));
    }

    #[test]
    fn un_point_mal_forme_ne_part_pas_et_ne_se_lit_pas() {
        let classe = CodeDeClasse::nouveau().unwrap().secrets();
        let lea = CleAppareil::nouvelle().unwrap();
        let signe = |periode: &str, reponses: &[Repondu]| Point::signer(&classe, &lea, periode, Avancee::Avance, reponses, None, 5);
        let long = "a".repeat(TEXTE_AU_PLUS);
        assert!(signe("2026-11-16", &vec![repondu(nombre_de("Entretiens"), "1"); 10]).is_ok());
        assert!(signe("2026-11-16", &[repondu(texte_de("Où"), &long)]).is_ok());
        for (raison, periode, faux) in [
            ("une période qui n'est pas une date", "lundi", reponses()),
            ("onze réponses", "2026-11-16", vec![repondu(nombre_de("Entretiens"), "1"); 11]),
            ("un nombre en lettres", "2026-11-16", vec![repondu(nombre_de("Entretiens"), "deux")]),
            ("un nombre vide", "2026-11-16", vec![repondu(nombre_de("Entretiens"), "")]),
            ("un nombre négatif", "2026-11-16", vec![repondu(nombre_de("Entretiens"), "-1")]),
            ("une question vide", "2026-11-16", vec![repondu(nombre_de(""), "1")]),
            ("des textes trop longs", "2026-11-16", vec![repondu(texte_de("Où"), &long), repondu(texte_de("Qui"), "b")]),
        ] {
            assert_eq!(signe(periode, &faux), Err(Erreur::ChampInvalide), "{raison}");
        }

        // Bien signés par une autre app, mais mal formés.
        let cle = lea.publique().texte();
        let lu = |champs: &[&str]| {
            let champs: Vec<&str> = [classe.etiquette()].iter().chain(champs).copied().collect();
            Point::lire(&classe, &texte_signe(POINT, &champs, &lea).unwrap()).map(|_| ())
        };
        assert_eq!(lu(&[&cle, "2026-11-16", "5", "avance", "-", "nombre 4 Entretiens"]), Ok(()));
        let onze: Vec<&str> = [&*cle, "2026-11-16", "5", "avance", "-"].into_iter().chain(["nombre 4 Entretiens"; 11]).collect();
        for (champs, erreur) in [
            (&[&*cle, "2026-11-16", "5", "avance"][..], Erreur::Encodage),
            (&[&cle, "lundi", "5", "avance", "-"], Erreur::ChampInvalide),
            (&[&cle, "2026-11-16", "cinq", "avance", "-"], Erreur::Encodage),
            (&[&cle, "2026-11-16", "5", "cherche", "-"], Erreur::ChampInvalide),
            (&[&cle, "2026-11-16", "5", "avance", "OPF1.abc"], Erreur::Encodage),
            (&[&cle, "2026-11-16", "5", "avance", "-", "nombre 4"], Erreur::Encodage),
            (&[&cle, "2026-11-16", "5", "avance", "-", "nombre quatre Entretiens"], Erreur::ChampInvalide),
            (&[&cle, "2026-11-16", "5", "avance", "-", "dessin 4 Entretiens"], Erreur::ChampInvalide),
            (&[&cle, "2026-11-16", "5", "avance", "-", "texte été Ce qui te bloque"], Erreur::Encodage),
            (&onze, Erreur::ChampInvalide),
        ] {
            assert_eq!(lu(champs), Err(erreur), "{champs:?}");
        }
    }
}
