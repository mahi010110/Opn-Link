// Le registre public, OpenTimestamps : il date une empreinte sans rien savoir d'elle. Ses serveurs
// rassemblent les empreintes reçues et inscrivent leur racine dans la chaîne Bitcoin. Une preuve est
// la suite des calculs qui mène de l'empreinte à cette racine, au format de l'outil `ots`.
// Elle est vraie sans le registre : qui la vérifie refait les calculs et regarde le bloc.

use crate::encodage::{b64, de_b64, hex, sha256};
use crate::erreur::Erreur;
use crate::hasard;

const ENTETE: &[u8] = b"\x00OpenTimestamps\x00\x00Proof\x00\xbf\x89\xe2\xe8\x84\xe8\x92\x94";
const VERSION: u8 = 1;
const ATTENTE: [u8; 8] = [0x83, 0xdf, 0xe3, 0x0d, 0x2e, 0xf9, 0x0c, 0x8e];
const BITCOIN: [u8; 8] = [0x05, 0x88, 0x96, 0x0d, 0x73, 0xd7, 0x19, 0x01];

const ATTESTATION: u8 = 0x00;
const SHA256: u8 = 0x08;
const AJOUTER: u8 = 0xf0;
const PRECEDER: u8 = 0xf1;
const FOURCHE: u8 = 0xff;

/// Les limites de l'outil `ots` : ce qui les dépasse n'est pas une preuve.
const MESSAGE_AU_PLUS: usize = 4_096;
const ATTESTATION_AU_PLUS: usize = 8_192;
const PROFONDEUR: usize = 256;
/// Ce qu'un serveur répond à un dépôt fait 240 octets, et la suite de sa promesse 1,1 Ko (mesuré). La
/// preuve voyage avec la feuille, dans une lettre qui doit tenir sur les relais.
const PROMESSE_AU_PLUS: usize = 1_500;
const SUITE_AU_PLUS: usize = 10_000;

#[derive(Clone, Debug, PartialEq, Eq)]
enum Calcul {
    Ajouter(Vec<u8>),
    Preceder(Vec<u8>),
    Sha256,
}

impl Calcul {
    fn faire(&self, message: &[u8]) -> Result<Vec<u8>, Erreur> {
        let suite = match self {
            Calcul::Ajouter(o) => [message, o].concat(),
            Calcul::Preceder(o) => [o, message].concat(),
            Calcul::Sha256 => sha256(&[message]).to_vec(),
        };
        if suite.len() > MESSAGE_AU_PLUS { Err(Erreur::PreuveIllisible) } else { Ok(suite) }
    }
}

/// Ce qui finit un chemin de la preuve.
#[derive(Clone, Debug, PartialEq, Eq)]
enum Attestation {
    /// Ce serveur a promis d'inscrire le message, et dira où.
    Attente(String),
    /// Le message est la racine de ce bloc de la chaîne Bitcoin.
    Bitcoin(u64),
    Autre([u8; 8], Vec<u8>),
}

#[derive(Clone, Debug, PartialEq, Eq)]
enum Suite {
    Attestation(Attestation),
    Calcul(Calcul, Etape),
}

/// Un moment de la preuve : tout ce qui part d'un même message. Il y a toujours au moins une suite.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Etape(Vec<Suite>);

struct Lecture<'a>(&'a [u8]);

impl<'a> Lecture<'a> {
    fn octets(&mut self, combien: usize) -> Result<&'a [u8], Erreur> {
        let (pris, reste) = self.0.split_at_checked(combien).ok_or(Erreur::PreuveIllisible)?;
        self.0 = reste;
        Ok(pris)
    }

    fn octet(&mut self) -> Result<u8, Erreur> {
        Ok(self.octets(1)?[0])
    }

    /// Un nombre, sept bits par octet, le plus petit d'abord.
    fn nombre(&mut self) -> Result<u64, Erreur> {
        let mut n = 0u64;
        for rang in 0..9 {
            let o = self.octet()?;
            n |= u64::from(o & 0x7f) << (7 * rang);
            if o & 0x80 == 0 {
                return Ok(n);
            }
        }
        Err(Erreur::PreuveIllisible)
    }

    fn suite_d_octets(&mut self, au_plus: usize) -> Result<&'a [u8], Erreur> {
        let combien = usize::try_from(self.nombre()?).map_err(|_| Erreur::PreuveIllisible)?;
        if combien > au_plus {
            return Err(Erreur::PreuveIllisible);
        }
        self.octets(combien)
    }

    fn attestation(&mut self) -> Result<Attestation, Erreur> {
        let sorte: [u8; 8] = self.octets(8)?.try_into().map_err(|_| Erreur::PreuveIllisible)?;
        let contenu = self.suite_d_octets(ATTESTATION_AU_PLUS)?;
        let mut dedans = Lecture(contenu);
        let attestation = match sorte {
            ATTENTE => {
                let serveur = str::from_utf8(dedans.suite_d_octets(1_000)?).map_err(|_| Erreur::PreuveIllisible)?;
                Attestation::Attente(serveur.to_owned())
            }
            BITCOIN => Attestation::Bitcoin(dedans.nombre()?),
            _ => return Ok(Attestation::Autre(sorte, contenu.to_vec())),
        };
        if dedans.0.is_empty() { Ok(attestation) } else { Err(Erreur::PreuveIllisible) }
    }

    fn etape(&mut self, message: &[u8], reste: usize) -> Result<Etape, Erreur> {
        let reste = reste.checked_sub(1).ok_or(Erreur::PreuveIllisible)?;
        let mut suites = Vec::new();
        loop {
            let balise = self.octet()?;
            let fourche = balise == FOURCHE;
            let calcul = match if fourche { self.octet()? } else { balise } {
                ATTESTATION => None,
                SHA256 => Some(Calcul::Sha256),
                AJOUTER => Some(Calcul::Ajouter(self.suite_d_octets(MESSAGE_AU_PLUS)?.to_vec())),
                PRECEDER => Some(Calcul::Preceder(self.suite_d_octets(MESSAGE_AU_PLUS)?.to_vec())),
                _ => return Err(Erreur::PreuveIllisible),
            };
            suites.push(match calcul {
                None => Suite::Attestation(self.attestation()?),
                Some(calcul) => {
                    let etape = self.etape(&calcul.faire(message)?, reste)?;
                    Suite::Calcul(calcul, etape)
                }
            });
            if !fourche {
                return Ok(Etape(suites));
            }
        }
    }
}

fn ecrire_nombre(t: &mut Vec<u8>, mut n: u64) {
    while n >= 0x80 {
        t.push(n as u8 | 0x80);
        n >>= 7;
    }
    t.push(n as u8);
}

fn ecrire_octets(t: &mut Vec<u8>, octets: &[u8]) {
    ecrire_nombre(t, octets.len() as u64);
    t.extend_from_slice(octets);
}

impl Attestation {
    fn ecrire(&self, t: &mut Vec<u8>) {
        let mut contenu = Vec::new();
        let (sorte, contenu) = match self {
            Attestation::Attente(serveur) => {
                ecrire_octets(&mut contenu, serveur.as_bytes());
                (&ATTENTE, &contenu)
            }
            Attestation::Bitcoin(bloc) => {
                ecrire_nombre(&mut contenu, *bloc);
                (&BITCOIN, &contenu)
            }
            Attestation::Autre(sorte, contenu) => (sorte, contenu),
        };
        t.extend_from_slice(sorte);
        ecrire_octets(t, contenu);
    }
}

impl Etape {
    fn ecrire(&self, t: &mut Vec<u8>) {
        for (rang, suite) in self.0.iter().enumerate() {
            if rang + 1 < self.0.len() {
                t.push(FOURCHE);
            }
            match suite {
                Suite::Attestation(a) => {
                    t.push(ATTESTATION);
                    a.ecrire(t);
                }
                Suite::Calcul(calcul, etape) => {
                    match calcul {
                        Calcul::Ajouter(o) => {
                            t.push(AJOUTER);
                            ecrire_octets(t, o);
                        }
                        Calcul::Preceder(o) => {
                            t.push(PRECEDER);
                            ecrire_octets(t, o);
                        }
                        Calcul::Sha256 => t.push(SHA256),
                    }
                    etape.ecrire(t);
                }
            }
        }
    }

    /// Refait les calculs, et montre chaque attestation avec le message qu'elle atteste.
    fn parcourir(&self, message: &[u8], voir: &mut dyn FnMut(&[u8], &Attestation)) {
        for suite in &self.0 {
            match suite {
                Suite::Attestation(a) => voir(message, a),
                // Chaque calcul a déjà été fait à la lecture.
                Suite::Calcul(calcul, etape) => {
                    if let Ok(m) = calcul.faire(message) {
                        etape.parcourir(&m, voir);
                    }
                }
            }
        }
    }

    /// Fait suivre ce que répond un serveur à la promesse qu'il avait faite.
    fn completer(&mut self, message: &[u8], promis: &[u8], reponse: &Etape) -> bool {
        let attend = |s: &Suite| matches!(s, Suite::Attestation(Attestation::Attente(_)));
        if message == promis && self.0.iter().any(attend) {
            for suite in &reponse.0 {
                if !self.0.contains(suite) {
                    self.0.push(suite.clone());
                }
            }
            return true;
        }
        self.0.iter_mut().any(|suite| match suite {
            Suite::Calcul(calcul, etape) => calcul.faire(message).is_ok_and(|m| etape.completer(&m, promis, reponse)),
            Suite::Attestation(_) => false,
        })
    }
}

/// Ce qu'un serveur répond : une suite de calculs, qui part du message qu'on lui a donné.
fn lire_la_reponse(message: &[u8], reponse: &[u8], au_plus: usize) -> Result<Etape, Erreur> {
    if reponse.len() > au_plus {
        return Err(Erreur::PreuveIllisible);
    }
    let mut lecture = Lecture(reponse);
    let etape = lecture.etape(message, PROFONDEUR)?;
    if lecture.0.is_empty() { Ok(etape) } else { Err(Erreur::PreuveIllisible) }
}

/// Une empreinte à dater. Ce qui part est son empreinte à elle, mêlée à seize octets tirés au
/// hasard : le registre ne voit pas l'empreinte de la feuille.
pub struct Depot {
    empreinte: [u8; 32],
    sel: [u8; 16],
    reponses: Vec<Suite>,
}

impl Depot {
    pub fn nouveau(empreinte: [u8; 32]) -> Result<Self, Erreur> {
        Ok(Self::avec(empreinte, hasard::octets()?))
    }

    pub(crate) fn avec(empreinte: [u8; 32], sel: [u8; 16]) -> Self {
        Depot { empreinte, sel, reponses: Vec::new() }
    }

    /// Les 32 octets à donner aux serveurs.
    pub fn a_envoyer(&self) -> [u8; 32] {
        sha256(&[&self.empreinte, &self.sel])
    }

    /// Ajoute ce qu'un serveur a répondu. Sans promesse ni bloc, ce n'est pas une réponse.
    pub fn ajouter(&mut self, reponse: &[u8]) -> Result<(), Erreur> {
        let message = self.a_envoyer();
        let etape = lire_la_reponse(&message, reponse, PROMESSE_AU_PLUS)?;
        let mut utile = false;
        etape.parcourir(&message, &mut |_, a| utile |= !matches!(a, Attestation::Autre(..)));
        if !utile {
            return Err(Erreur::PreuveIllisible);
        }
        self.reponses.extend(etape.0);
        Ok(())
    }

    /// La preuve, dès qu'un serveur a répondu.
    pub fn preuve(&self) -> Result<PreuveDuRegistre, Erreur> {
        if self.reponses.is_empty() {
            return Err(Erreur::PreuveIllisible);
        }
        let melee = Etape(vec![Suite::Calcul(Calcul::Sha256, Etape(self.reponses.clone()))]);
        let depart = Etape(vec![Suite::Calcul(Calcul::Ajouter(self.sel.to_vec()), melee)]);
        PreuveDuRegistre { empreinte: self.empreinte, depart }.relue()
    }
}

/// Un serveur a promis d'inscrire ce message : c'est avec lui qu'on lui demande la suite.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Promesse {
    pub serveur: String,
    pub message: Vec<u8>,
}

/// Un bloc de la chaîne Bitcoin, et la racine que la preuve lui trouve.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Bloc {
    pub hauteur: u64,
    pub racine: [u8; 32],
}

impl Bloc {
    /// La racine comme l'écrivent les explorateurs de la chaîne Bitcoin : le dernier octet d'abord.
    pub fn racine_en_texte(&self) -> String {
        let mut octets = self.racine;
        octets.reverse();
        hex(&octets)
    }
}

/// La preuve qu'une empreinte existait à une date.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PreuveDuRegistre {
    pub empreinte: [u8; 32],
    depart: Etape,
}

impl PreuveDuRegistre {
    pub fn lire(octets: &[u8]) -> Result<Self, Erreur> {
        let mut lecture = Lecture(octets.strip_prefix(ENTETE).ok_or(Erreur::PreuveIllisible)?);
        if lecture.octet()? != VERSION || lecture.octet()? != SHA256 {
            return Err(Erreur::PreuveIllisible);
        }
        let empreinte: [u8; 32] = lecture.octets(32)?.try_into().map_err(|_| Erreur::PreuveIllisible)?;
        let depart = lecture.etape(&empreinte, PROFONDEUR)?;
        if !lecture.0.is_empty() {
            return Err(Erreur::PreuveIllisible);
        }
        Ok(PreuveDuRegistre { empreinte, depart })
    }

    /// La preuve telle qu'elle voyage et se garde : le fichier `.ots`, en base64url.
    pub fn texte(&self) -> String {
        b64(&self.octets())
    }

    pub fn lire_texte(texte: &str) -> Result<Self, Erreur> {
        Self::lire(&de_b64(texte)?)
    }

    /// Le fichier `.ots`.
    pub fn octets(&self) -> Vec<u8> {
        let mut t = [ENTETE, &[VERSION, SHA256], &self.empreinte].concat();
        self.depart.ecrire(&mut t);
        t
    }

    /// Les serveurs à qui demander la suite.
    pub fn promesses(&self) -> Vec<Promesse> {
        let mut promesses = Vec::new();
        self.depart.parcourir(&self.empreinte, &mut |message, a| {
            if let Attestation::Attente(serveur) = a {
                promesses.push(Promesse { serveur: serveur.clone(), message: message.to_vec() });
            }
        });
        promesses
    }

    /// Les blocs que la preuve désigne. Elle est complète dès qu'il y en a un : qui la vérifie regarde
    /// dans la chaîne si ce bloc a bien cette racine.
    pub fn blocs(&self) -> Vec<Bloc> {
        let mut blocs = Vec::new();
        self.depart.parcourir(&self.empreinte, &mut |message, a| {
            if let (Attestation::Bitcoin(hauteur), Ok(racine)) = (a, message.try_into()) {
                blocs.push(Bloc { hauteur: *hauteur, racine });
            }
        });
        blocs
    }

    /// La preuve avec la suite qu'un serveur donne à sa promesse. Elle doit mener à un bloc.
    pub fn completee(&self, promis: &[u8], reponse: &[u8]) -> Result<Self, Erreur> {
        let suite = lire_la_reponse(promis, reponse, SUITE_AU_PLUS)?;
        let mut mene_a_un_bloc = false;
        suite.parcourir(promis, &mut |m, a| mene_a_un_bloc |= m.len() == 32 && matches!(a, Attestation::Bitcoin(_)));
        let mut complete = self.clone();
        if !mene_a_un_bloc || !complete.depart.completer(&self.empreinte, promis, &suite) {
            return Err(Erreur::PreuveIllisible);
        }
        complete.relue()
    }

    /// Des réponses qui se lisent chacune peuvent faire, mises bout à bout, une preuve trop profonde
    /// pour se relire.
    fn relue(self) -> Result<Self, Erreur> {
        Self::lire(&self.octets())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    // Un vrai dépôt : l'empreinte de la feuille d'exemple du contrat, et ce que les trois serveurs ont
    // répondu.
    const REPONSES: &str = include_str!("../tests/vecteurs/registre-reponses-v1.txt");
    const EN_ATTENTE: &str = include_str!("../tests/vecteurs/registre-attente-v1.txt");
    // La preuve de l'essai de novembre, écrite et complétée par l'outil `ots`.
    const DE_L_OUTIL: &[u8] = include_bytes!("../../mesures/resultats/horodatage/feuille-essai.bin.ots");

    fn empreinte() -> [u8; 32] {
        PreuveDuRegistre::lire_texte(EN_ATTENTE.trim()).unwrap().empreinte
    }

    fn reponses() -> Vec<Vec<u8>> {
        REPONSES.lines().map(|l| de_b64(l).unwrap()).collect()
    }

    fn preuve_en_attente() -> PreuveDuRegistre {
        let mut depot = Depot::avec(empreinte(), [5; 16]);
        for r in reponses() {
            depot.ajouter(&r).unwrap();
        }
        depot.preuve().unwrap()
    }

    fn attestation(a: Attestation) -> Vec<u8> {
        let mut t = Vec::new();
        Etape(vec![Suite::Attestation(a)]).ecrire(&mut t);
        t
    }

    /// Ce que répond un serveur une fois la racine inscrite.
    fn suite(calcul: &[u8], hauteur: u64) -> Vec<u8> {
        [calcul, &attestation(Attestation::Bitcoin(hauteur))].concat()
    }

    #[test]
    fn un_depot_reunit_ce_que_repondent_les_serveurs() {
        let depot = Depot::avec(empreinte(), [5; 16]);
        assert_eq!(hex(&depot.a_envoyer()), "38cd89bf095cd7b76f262328a01f194c3b850650b288d2278a4e11ebc68c7a6e");
        assert_eq!(depot.preuve().unwrap_err(), Erreur::PreuveIllisible);

        let preuve = preuve_en_attente();
        assert_eq!(preuve.texte(), EN_ATTENTE.trim());
        assert_eq!(PreuveDuRegistre::lire_texte(EN_ATTENTE.trim()).unwrap(), preuve);
        assert!(preuve.blocs().is_empty());
        let serveurs: Vec<String> = preuve.promesses().into_iter().map(|p| p.serveur).collect();
        assert_eq!(
            serveurs,
            [
                "https://alice.btc.calendar.opentimestamps.org",
                "https://bob.btc.calendar.opentimestamps.org",
                "https://finney.calendar.eternitywall.com"
            ]
        );
    }

    #[test]
    fn deux_depots_de_la_meme_empreinte_n_envoient_pas_la_meme_chose() {
        let [un, deux] = [(); 2].map(|_| Depot::nouveau(empreinte()).unwrap());
        assert_ne!(un.a_envoyer(), deux.a_envoyer());
        assert_ne!(un.a_envoyer(), empreinte());
    }

    #[test]
    fn une_preuve_de_l_outil_ots_se_relit_et_se_recrit() {
        let preuve = PreuveDuRegistre::lire(DE_L_OUTIL).unwrap();
        assert_eq!(hex(&preuve.empreinte), "5871bf64180d3505585bdbac2c0c898f036085c34908700c1eaa5407e073ac72");
        assert_eq!(preuve.octets(), DE_L_OUTIL);
        let blocs: Vec<(u64, String)> = preuve.blocs().iter().map(|b| (b.hauteur, b.racine_en_texte())).collect();
        // Les racines que ces deux blocs ont dans la chaîne Bitcoin.
        assert_eq!(
            blocs,
            [
                (975_993, "c58905aec1aa00982828ea3e650ed2c91980e73c3bddeac24a661882d97c4f01".into()),
                (975_994, "83529cdfb4571b89e62bbe4d5f83bb5be3f6f0f0c2b87e14225fbd137131ca9e".into())
            ]
        );
    }

    #[test]
    fn la_suite_d_une_promesse_mene_a_un_bloc() {
        let preuve = preuve_en_attente();
        let promesses = preuve.promesses();
        let complete = preuve.completee(&promesses[1].message, &suite(&[SHA256], 976_321)).unwrap();
        let racine = sha256(&[&promesses[1].message]);
        assert_eq!(complete.blocs(), [Bloc { hauteur: 976_321, racine }]);
        assert_eq!(complete.promesses().len(), 3);
        assert_eq!(PreuveDuRegistre::lire(&complete.octets()).unwrap(), complete);

        let encore = complete.completee(&promesses[1].message, &suite(&[SHA256], 976_321)).unwrap();
        assert_eq!(encore, complete);
        let deux = complete.completee(&promesses[0].message, &suite(&[SHA256], 976_322)).unwrap();
        assert_eq!(deux.blocs().iter().map(|b| b.hauteur).collect::<Vec<_>>(), [976_322, 976_321]);
    }

    #[test]
    fn une_suite_qui_ne_mene_pas_a_un_bloc_est_refusee() {
        let preuve = preuve_en_attente();
        let promis = &preuve.promesses()[0].message;
        let refusee = |message: &[u8], reponse: &[u8]| assert_eq!(preuve.completee(message, reponse).unwrap_err(), Erreur::PreuveIllisible);
        refusee(promis, &attestation(Attestation::Attente("https://ailleurs.exemple".into())));
        // Un bloc n'atteste que 32 octets, et la promesse en fait 44.
        refusee(promis, &attestation(Attestation::Bitcoin(976_321)));
        // Un message étranger à la preuve, puis un moment de la preuve où personne n'a rien promis.
        refusee(&sha256(&[b"ailleurs"]), &suite(&[SHA256], 976_321));
        refusee(&Depot::avec(empreinte(), [5; 16]).a_envoyer(), &suite(&[SHA256], 976_321));
        refusee(promis, &[&suite(&[SHA256], 976_321)[..], &[0]].concat());
        // Chacune se lit seule, mais pas au bout de la preuve, ou elle ne tiendrait plus dans une lettre.
        let longue = suite(&[SHA256; PROFONDEUR - 1], 976_321);
        assert!(lire_la_reponse(promis, &longue, SUITE_AU_PLUS).is_ok());
        refusee(promis, &longue);
        let lourde = suite(&[&[AJOUTER, 0xa0, 0x1f], &[7; 4_000][..], &[SHA256]].concat().repeat(3), 976_321);
        assert!(lire_la_reponse(promis, &lourde, usize::MAX).is_ok());
        refusee(promis, &lourde);
    }

    #[test]
    fn une_reponse_qui_n_est_pas_une_promesse_est_refusee() {
        let mut depot = Depot::avec(empreinte(), [5; 16]);
        let bonne = &reponses()[0];
        for fin in 0..bonne.len() {
            assert_eq!(depot.ajouter(&bonne[..fin]), Err(Erreur::PreuveIllisible), "coupée à {fin}");
        }
        let suivie = [bonne, &[0u8][..]].concat();
        let inconnue = attestation(Attestation::Autre([7; 8], vec![1, 2, 3]));
        let trop_longue = [vec![AJOUTER, 0xc6, 0x0a], vec![0; 1_350], bonne.clone()].concat();
        for r in [&b"<html>Service indisponible</html>"[..], &suivie, &inconnue, &trop_longue] {
            assert_eq!(depot.ajouter(r), Err(Erreur::PreuveIllisible));
        }
        assert_eq!(depot.preuve().unwrap_err(), Erreur::PreuveIllisible);
        depot.ajouter(bonne).unwrap();
        assert_eq!(depot.preuve().unwrap().promesses().len(), 1);
    }

    #[test]
    fn ce_qu_atteste_un_autre_registre_reste_dans_la_preuve() {
        let mut depot = Depot::avec(empreinte(), [5; 16]);
        let ailleurs = attestation(Attestation::Autre([7; 8], vec![1, 2, 3]));
        let reponse = [&[FOURCHE], &ailleurs[..], &reponses()[0]].concat();
        depot.ajouter(&reponse).unwrap();
        let octets = depot.preuve().unwrap().octets();
        assert_eq!(PreuveDuRegistre::lire(&octets).unwrap().octets(), octets);
        assert!(octets.windows(ailleurs.len()).any(|o| o == ailleurs));
    }

    #[test]
    fn une_preuve_abimee_ne_se_lit_pas() {
        for fin in 0..DE_L_OUTIL.len() {
            assert_eq!(PreuveDuRegistre::lire(&DE_L_OUTIL[..fin]).unwrap_err(), Erreur::PreuveIllisible, "coupée à {fin}");
        }
        assert!(PreuveDuRegistre::lire(&[DE_L_OUTIL, &[0]].concat()).is_err());
        // Un octet changé se voit, ou mène ailleurs : jamais aux mêmes blocs.
        let vraie = PreuveDuRegistre::lire(DE_L_OUTIL).unwrap();
        for rang in 0..DE_L_OUTIL.len() {
            let mut abimee = DE_L_OUTIL.to_vec();
            abimee[rang] ^= 1;
            if let Ok(lue) = PreuveDuRegistre::lire(&abimee) {
                assert_ne!(lue, vraie);
                assert!(lue.empreinte != vraie.empreinte || lue.blocs() != vraie.blocs() || lue.promesses() != vraie.promesses());
            }
        }
    }

    #[test]
    fn un_calcul_trop_long_ne_se_fait_pas() {
        let ajouter = |combien: usize| {
            let mut t = vec![AJOUTER];
            ecrire_octets(&mut t, &vec![7; combien]);
            t
        };
        let mene = |calculs: Vec<u8>| lire_la_reponse(&[0; 32], &suite(&calculs, 1), usize::MAX);
        assert!(mene([ajouter(MESSAGE_AU_PLUS - 32), vec![SHA256]].concat()).is_ok());
        assert!(mene([ajouter(MESSAGE_AU_PLUS - 31), vec![SHA256]].concat()).is_err());
        assert!(mene([ajouter(2_000), ajouter(2_065), vec![SHA256]].concat()).is_err());
    }

    #[test]
    fn une_attestation_n_a_rien_a_cacher() {
        let bloc = |contenu: &[u8]| {
            let mut t = [&[ATTESTATION], &BITCOIN[..]].concat();
            ecrire_octets(&mut t, contenu);
            lire_la_reponse(&[0; 32], &t, usize::MAX)
        };
        assert!(bloc(&[1]).is_ok());
        assert!(bloc(&[1, 0]).is_err());
        assert!(bloc(&[]).is_err());
    }

    #[test]
    fn une_preuve_trop_profonde_ne_se_lit_pas() {
        let avec = |calculs: usize| {
            let debut = [ENTETE, &[VERSION, SHA256], &empreinte()].concat();
            [debut, vec![SHA256; calculs], attestation(Attestation::Bitcoin(1))].concat()
        };
        assert!(PreuveDuRegistre::lire(&avec(PROFONDEUR - 1)).is_ok());
        assert!(PreuveDuRegistre::lire(&avec(PROFONDEUR)).is_err());
        assert!(PreuveDuRegistre::lire(&avec(1_000_000)).is_err());
    }
}
