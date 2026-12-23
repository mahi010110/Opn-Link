//! Fait le PDF de feuilles de présence inventées, pour les voir dans un lecteur de PDF :
//!
//!     cargo run --example feuille -- feuille.pdf [mois]
//!
//! Sans `mois`, celle du mardi 17 novembre 2026 au matin, avec un retard, un départ, une absence
//! justifiée et des corrections. Le centre demande de vérifier les identités, et il en reste deux à faire.
//! Les blocs que citent les preuves du registre public sont inventés aussi.

use opn_core::*;
use opn_papier::{FeuilleClose, Horloge, Identites, feuilles_de_presence};

const INSCRITS: [(&str, &str); 24] = [
    ("Chloé", "Bernard"),
    ("Rayan", "Cherif"),
    ("Sarah", "Colin"),
    ("Inès", "Diallo-Sow"),
    ("Emma", "Dubois"),
    ("Nathan", "Faure"),
    ("Hugo", "Fontaine"),
    ("Tom", "Garcia"),
    ("Manon", "Girard"),
    ("Yanis", "Haddad"),
    ("Adam", "Koné"),
    ("Jade", "Lambert"),
    ("Lucas", "Lefèvre"),
    ("Léa", "Martin"),
    ("Camille", "Mercier"),
    ("Julien", "Morel"),
    ("Đorđe", "Nikolić"),
    ("Noah", "Petit"),
    ("Marie-Antoinette", "de La Rochefoucauld-Montmorency"),
    ("Inès", "Roux"),
    ("Enzo", "Simon"),
    ("Zoé", "Thomas"),
    ("Ngọc", "Trần"),
    ("Wei 李", "Zhang"),
];
const MINUTE: u64 = 60_000;
const JOUR: u64 = 1_440 * MINUTE;
/// Le mardi 17 novembre 2026, à minuit à Paris.
const LE_17: u64 = 1_794_870_000_000;
const ATTENTE: &[u8] = b"\x00\x83\xdf\xe3\x0d\x2e\xf9\x0c\x8e\x13\x12https://exemple.fr";
/// Des octets mis devant et derrière, des SHA-256, et le bloc 975 993.
const BLOC: &[u8] = b"\xf1\x04pair\x08\xf0\x03une\x08\x08\x00\x05\x88\x96\x0d\x73\xd7\x19\x01\x03\xf9\xc8\x3b";

fn cle(n: u8) -> CleAppareil {
    CleAppareil::depuis_octets(&[n; 32], &[n + 1; 32]).unwrap()
}

fn awa() -> CleAppareil {
    cle(0x11)
}

fn sandrine() -> CleAppareil {
    cle(0x21)
}

fn membre(rang: usize) -> Membre {
    let (cle, (prenom, nom)) = (cle(0x40 + rang as u8), INSCRITS[rang]);
    Membre { prenom: prenom.into(), nom: nom.into(), cle: cle.publique(), boite: cle.boite() }
}

fn porte(classe: &SecretsDeClasse, matin: &str, quand: u64) -> String {
    porte_reglee(classe, matin, &[], quand)
}

fn porte_reglee(classe: &SecretsDeClasse, matin: &str, reglages: &[&str], quand: u64) -> String {
    let responsable = |prenom: &str, nom: &str, role, cle: CleAppareil| Responsable {
        prenom: prenom.into(),
        nom: nom.into(),
        role,
        cle: cle.publique(),
        boite: cle.boite(),
    };
    let tous = [responsable("Awa", "Diallo", Role::Formateur, awa()), responsable("Sandrine", "Robert", Role::Centre, sandrine())];
    Porte::signer(classe, "BTS SIO 2", "Centre Exemple", matin, "13:30-17:00", reglages, &tous, &awa(), quand).unwrap()
}

/// Awa vérifie presque tout le monde pendant le premier appel, et Sandrine deux personnes l'après-midi.
fn identites(classe: &SecretsDeClasse) -> Identites {
    let verifier = |rang: usize| {
        let (par, minutes) = if [3, 21].contains(&rang) { (sandrine(), 900) } else { (awa(), 545 + rang as u64) };
        let (quand, membre) = (LE_17 + minutes * MINUTE, membre(rang));
        // Camille a donné son nom d'usage, et sa pièce en porte un autre.
        let nom = if rang == 14 { "Mercier-Petit" } else { &membre.nom };
        let qr = Telephone::qr(classe, &cle(0x40 + rang as u8), quand - 4_000).unwrap();
        Identite::signer(classe, &membre.prenom, nom, &Telephone::lire(classe, &qr, quand).unwrap(), &par, quand).unwrap()
    };
    Identites {
        porte: porte_reglee(classe, "9:00-12:30", &["identite-a-verifier"], LE_17),
        textes: (0..INSCRITS.len()).filter(|rang| ![17, 19].contains(rang)).map(verifier).collect(),
    }
}

/// L'appel d'une demi-journée, encore ouvert, et l'heure où commence le cours. `absents` compte dans
/// l'ordre de la liste.
fn appel(classe: &SecretsDeClasse, par: &CleAppareil, jour: u64, demi: Demi, absents: &[usize]) -> (Feuille, u64) {
    let debut = LE_17 + jour * JOUR - 17 * JOUR + if demi == Demi::Matin { 540 } else { 810 } * MINUTE;
    let inscrits: Vec<Membre> = (0..INSCRITS.len()).map(membre).collect();
    let mut feuille = Feuille::ouvrir(classe, &format!("2026-11-{jour:02}"), demi, par, &inscrits, debut - 2 * MINUTE).unwrap();
    for rang in (0..INSCRITS.len()).filter(|rang| !absents.contains(rang)) {
        let quand = debut + rang as u64 * 11_300;
        // La neuvième n'a pas son téléphone, et celui de la troisième n'a pas de réseau.
        if rang == 8 {
            feuille.signer_ici(&membre(rang).cle, quand).unwrap();
        } else {
            let presence = Presence::depuis_qr(&cle(0x40 + rang as u8), &feuille.qr(quand).unwrap(), quand - 900).unwrap();
            feuille.recevoir(&presence, if rang == 2 { Voie::QrLu } else { Voie::Reseau }, quand).unwrap();
        }
    }
    (feuille, debut)
}

/// Dépose la feuille, telle qu'elle est maintenant, à un registre qui répond ceci.
fn deposer(feuille: &Feuille, reponse: &[u8]) -> (String, u64) {
    let derniere = feuille.lignes().last().unwrap();
    let mut depot = Depot::nouveau(derniere.empreinte).unwrap();
    depot.ajouter(reponse).unwrap();
    (depot.preuve().unwrap().texte(), derniere.quand + MINUTE)
}

fn close(feuille: &Feuille, porte: &str, justifiees: &[usize], depots: Vec<(String, u64)>) -> FeuilleClose {
    FeuilleClose {
        journal: feuille.journal(),
        empreinte: feuille.empreinte(),
        porte: porte.into(),
        justifiees: justifiees.iter().map(|rang| membre(*rang).cle).collect(),
        depots,
    }
}

fn celle_du_17(classe: &SecretsDeClasse) -> FeuilleClose {
    let (mut feuille, neuf_heures) = appel(classe, &awa(), 17, Demi::Matin, &[7, 17, 19, 21]);
    let (nathan, tom) = (membre(5).cle, membre(7).cle);
    for (qui, minutes) in [(10, 41), (3, 130)] {
        let quand = neuf_heures + minutes * MINUTE;
        let noter = if minutes < 60 { Feuille::noter_retard } else { Feuille::noter_depart };
        noter(&mut feuille, &membre(qui).cle, quand, quand).unwrap();
    }
    feuille.clore(&awa(), neuf_heures + 200 * MINUTE + 30_000).unwrap();
    let mut depots = vec![deposer(&feuille, BLOC)];
    let quinze_heures = neuf_heures + 360 * MINUTE;
    let sans_heure = |present, motif: &str| Correction { present, arrivee: None, depart: None, motif: Some(motif.into()) };
    let arrivee = Correction { present: true, arrivee: Some(neuf_heures + 40 * MINUTE), depart: None, motif: None };
    feuille.corriger(&awa(), &tom, arrivee, quinze_heures).unwrap();
    depots.push(deposer(&feuille, ATTENTE));
    let dites = [
        (nathan, sans_heure(false, "erreur de ma part, départ avant le cours")),
        (membre(19).cle, sans_heure(true, "son téléphone était déchargé")),
        (membre(1).cle, Correction { depart: Some(neuf_heures + 120 * MINUTE), ..sans_heure(true, "départ avec mon accord") }),
    ];
    for (rang, (qui, correction)) in (1..).zip(dites) {
        feuille.corriger(&awa(), &qui, correction, quinze_heures + rang * MINUTE).unwrap();
    }
    close(&feuille, &porte(classe, "9:00-12:30", LE_17 - 30 * JOUR), &[17], depots)
}

/// Le reste de novembre : des semaines de cinq jours, sauf un vendredi après-midi. Le matin du 26, la
/// classe est en deux groupes, et Jade n'est dans aucun des deux.
fn les_autres(classe: &SecretsDeClasse) -> Vec<FeuilleClose> {
    let mut feuilles = Vec::new();
    for jour in (2..=27).filter(|jour| (jour - 2) % 7 < 5) {
        for demi in [Demi::Matin, Demi::ApresMidi] {
            if [(17, Demi::Matin), (20, Demi::ApresMidi)].contains(&(jour, demi)) {
                continue;
            }
            // L'horaire du matin change le 16.
            let porte =
                if jour < 16 { porte(classe, "8:30-12:00", LE_17 - 40 * JOUR) } else { porte(classe, "9:00-12:30", LE_17 - 30 * JOUR) };
            let groupes: Vec<(CleAppareil, Vec<usize>)> = if (jour, demi) == (26, Demi::Matin) {
                vec![(awa(), (0..12).collect()), (sandrine(), (11..INSCRITS.len()).collect())]
            } else {
                vec![(awa(), (0..INSCRITS.len()).filter(|rang| (rang * 7 + jour as usize * 5 + 15).is_multiple_of(41)).collect())]
            };
            for (par, absents) in groupes {
                let (mut feuille, debut) = appel(classe, &par, jour, demi, &absents);
                feuille.clore(&par, debut + 20 * MINUTE).unwrap();
                let depot = deposer(&feuille, BLOC);
                feuilles.push(close(&feuille, &porte, if jour % 2 == 0 { &absents } else { &[] }, vec![depot]));
            }
        }
    }
    feuilles
}

fn main() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let (sortie, mois) = match &arguments[..] {
        [sortie] => (sortie, false),
        [sortie, mois] if mois == "mois" => (sortie, true),
        _ => panic!("feuille <sortie.pdf> [mois]"),
    };
    let classe = CodeDeClasse::lire("RJ4KP 7MX2D W8QHN").unwrap().secrets();
    let mut feuilles = vec![celle_du_17(&classe)];
    if mois {
        feuilles.extend(les_autres(&classe));
    }
    let paris = Horloge { fuseau: &|_| (60, "heure de Paris".into()) };
    let ranger = |a: &str, b: &str| a.to_lowercase().cmp(&b.to_lowercase());
    let maintenant = if mois { LE_17 + 11 * JOUR } else { LE_17 + 1_000 * MINUTE };
    let pdf = feuilles_de_presence(&classe, &feuilles, Some(&identites(&classe)), &sandrine(), maintenant, paris, &ranger).unwrap();
    std::fs::write(sortie, &pdf).unwrap();
    println!("{sortie} : {} octets, feuilles : {}", pdf.len(), feuilles.len());
}
