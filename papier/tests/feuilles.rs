//! La feuille d'une demi-journée et celles d'un mois se fabriquent, et se relisent. `outils/controler.py`
//! les fait passer par des outils qui ne sont pas de nous.

mod commun;

use commun::{CLASSE, LE_17_NOVEMBRE, Relu, awa, cle, identite, paris};
use hayro_syntax::object::{Array, Dict, Stream, String as Chaine};
use opn_core::*;
use opn_papier::{Erreur, FeuilleClose, Horloge, Identites, feuilles_de_presence};

const MINUTE: u64 = 60_000;
const JOUR: u64 = 1_440 * MINUTE;
/// Le mardi 17 novembre 2026, à 9 h à Paris.
const NEUF_HEURES: u64 = LE_17_NOVEMBRE - 10 * MINUTE;

fn sandrine() -> CleAppareil {
    cle(0x31)
}

fn membre(prenom: &str, nom: &str, cle: &CleAppareil) -> Membre {
    Membre { prenom: prenom.into(), nom: nom.into(), cle: cle.publique(), boite: cle.boite() }
}

fn porte(matin: &str, quand: u64) -> String {
    porte_du("Centre Exemple", matin, quand)
}

fn responsable(prenom: &str, nom: &str, role: Role, cle: &CleAppareil) -> Responsable {
    Responsable { prenom: prenom.into(), nom: nom.into(), role, cle: cle.publique(), boite: cle.boite() }
}

fn porte_du(centre: &str, matin: &str, quand: u64) -> String {
    let tous = [responsable("Awa", "Diallo", Role::Formateur, &awa()), responsable("Sandrine", "Robert", Role::Centre, &sandrine())];
    Porte::signer(&CLASSE, "BTS SIO 2", centre, matin, "13:30-17:00", &[], &tous, &awa(), quand).unwrap()
}

fn julien() -> CleAppareil {
    cle(0x35)
}

/// La porte du 18 novembre, où Julien est adjoint.
fn porte_d_aujourd_hui(reglages: &[&str]) -> String {
    let tous = [responsable("Awa", "Diallo", Role::Formateur, &awa()), responsable("Julien", "Morel", Role::Formateur, &julien())];
    Porte::signer(&CLASSE, "BTS SIO 2", "Centre Exemple", "9:00-12:30", "13:30-17:00", reglages, &tous, &awa(), NEUF_HEURES + JOUR).unwrap()
}

/// Un appel ouvert `jours` après le 17 novembre, cinq minutes avant le cours.
fn ouvrir(jours: i64, demi: Demi, inscrits: &[Membre]) -> Feuille {
    let debut = NEUF_HEURES.saturating_add_signed(jours * JOUR as i64) + if demi == Demi::Matin { 0 } else { 270 * MINUTE };
    let date = format!("2026-11-{:02}", 17 + jours);
    Feuille::ouvrir(&CLASSE, &date, demi, &awa(), inscrits, debut - 5 * MINUTE).unwrap()
}

/// L'heure où un appel s'est ouvert, cinq minutes plus tard.
fn debut(feuille: &Feuille) -> u64 {
    feuille.lignes()[0].quand + 5 * MINUTE
}

fn signer(feuille: &mut Feuille, qui: &CleAppareil, voie: Voie, quand: u64) {
    let presence = Presence::depuis_qr(qui, &feuille.qr(quand).unwrap(), quand).unwrap();
    feuille.recevoir(&presence, voie, quand).unwrap();
}

/// Tout le monde signe, sauf `absents`, et l'appel se clôt douze minutes après le début du cours.
fn appel(jours: i64, demi: Demi, inscrits: &[(CleAppareil, Membre)], absents: &[usize]) -> Feuille {
    let membres: Vec<Membre> = inscrits.iter().map(|(_, m)| m.clone()).collect();
    let mut feuille = ouvrir(jours, demi, &membres);
    let debut = debut(&feuille);
    for (rang, (cle, _)) in inscrits.iter().enumerate().filter(|(rang, _)| !absents.contains(rang)) {
        signer(&mut feuille, cle, Voie::Reseau, debut + rang as u64 * 1_000);
    }
    feuille.clore(&awa(), debut + 12 * MINUTE).unwrap();
    feuille
}

fn close(feuille: &Feuille) -> FeuilleClose {
    FeuilleClose {
        journal: feuille.journal(),
        empreinte: feuille.empreinte(),
        porte: porte("9:00-12:30", NEUF_HEURES - 30 * JOUR),
        justifiees: Vec::new(),
        depots: Vec::new(),
    }
}

/// Une correction sans heure, avec son motif.
fn dite(present: bool, motif: &str) -> Correction {
    Correction { present, arrivee: None, depart: None, motif: Some(motif.into()) }
}

fn classe(personnes: &[(&str, &str)]) -> Vec<(CleAppareil, Membre)> {
    personnes
        .iter()
        .enumerate()
        .map(|(rang, (prenom, nom))| (cle(0x40 + rang as u8), membre(prenom, nom, &cle(0x40 + rang as u8))))
        .collect()
}

/// Une preuve qui date la dernière ligne d'une feuille : inscrite dans ce bloc, ou promise par un serveur.
fn preuve(feuille: &Feuille, bloc: Option<u64>) -> String {
    let reponse = match bloc {
        // Un nombre s'écrit sept bits par octet, le plus petit d'abord.
        Some(n) => {
            let hauteur = [(n & 0x7f) as u8 | 0x80, (n >> 7 & 0x7f) as u8 | 0x80, (n >> 14) as u8];
            [&b"\x00\x05\x88\x96\x0d\x73\xd7\x19\x01\x03"[..], &hauteur].concat()
        }
        None => b"\x00\x83\xdf\xe3\x0d\x2e\xf9\x0c\x8e\x13\x12https://exemple.fr".to_vec(),
    };
    let mut depot = Depot::nouveau(feuille.lignes().last().unwrap().empreinte).unwrap();
    depot.ajouter(&reponse).unwrap();
    depot.preuve().unwrap().texte()
}

fn fabriquer(feuilles: &[FeuilleClose]) -> Result<Vec<u8>, Erreur> {
    avec_les_identites(feuilles, None)
}

fn avec_les_identites(feuilles: &[FeuilleClose], identites: Option<&Identites>) -> Result<Vec<u8>, Erreur> {
    let ranger = |a: &str, b: &str| a.to_lowercase().cmp(&b.to_lowercase());
    let maintenant = NEUF_HEURES + 6 * 60 * MINUTE;
    feuilles_de_presence(&CLASSE, feuilles, identites, &sandrine(), maintenant, Horloge { fuseau: &paris }, &ranger)
}

fn relire(feuilles: &[FeuilleClose]) -> Relu {
    Relu::nouveau(&fabriquer(feuilles).unwrap())
}

/// Le texte d'une page, un morceau par ligne, avec des espaces ordinaires.
fn texte(relu: &Relu, page: usize) -> String {
    relu.texte(page).replace('\u{a0}', " ")
}

/// Le même d'une traite, sans compter où les phrases se coupent.
fn d_une_traite(relu: &Relu, page: usize) -> String {
    texte(relu, page).replace('\n', " ")
}

/// Chaque titre du sommaire, et la page où il mène.
fn sommaire(relu: &Relu) -> Vec<(String, usize)> {
    let pages: Vec<_> = relu.0.pages().iter().map(|p| p.raw().obj_id()).collect();
    let sommaire: Dict<'_> = relu.catalogue().get("Outlines").unwrap();
    let mut signet: Option<Dict<'_>> = sommaire.get("First");
    let mut lus = Vec::new();
    while let Some(s) = signet {
        let ecrit: Vec<u16> =
            s.get::<Chaine<'_>>("Title").unwrap().as_bytes()[2..].chunks(2).map(|c| u16::from_be_bytes([c[0], c[1]])).collect();
        let visee = s.get::<Array<'_>>("Dest").unwrap().iter::<Dict<'_>>().next().unwrap().obj_id();
        lus.push((String::from_utf16(&ecrit).unwrap(), pages.iter().position(|p| *p == visee).unwrap()));
        signet = s.get("Next");
    }
    assert_eq!(sommaire.get::<i32>("Count"), Some(lus.len() as i32));
    lus
}

/// Ce que le fichier dit de lui-même.
fn description(relu: &Relu) -> String {
    let description: Stream<'_> = relu.catalogue().get("Metadata").unwrap();
    String::from_utf8(description.decoded().unwrap().to_vec()).unwrap()
}

fn contient(texte: &str, attendus: &[&str]) {
    for attendu in attendus {
        assert!(texte.contains(attendu), "il manque {attendu:?} dans :\n{texte}");
    }
}

#[test]
fn la_page_dit_qui_etait_la_quand_et_comment() {
    let personnes = classe(&[
        ("Léa", "Martin"),
        ("Yanis", "Haddad"),
        ("Inès", "Roux"),
        ("Noah", "Petit"),
        ("Inès", "Diallo-Sow"),
        ("Kevin", "Intrus"),
        ("Julien", "Morel"),
    ]);
    let membres: Vec<Membre> = personnes.iter().map(|(_, m)| m.clone()).collect();
    let cles: Vec<ClePublique> = membres.iter().map(|m| m.cle.clone()).collect();
    let mut f = ouvrir(0, Demi::Matin, &membres);
    signer(&mut f, &personnes[0].0, Voie::Reseau, NEUF_HEURES + 2 * MINUTE + 14_000);
    signer(&mut f, &personnes[1].0, Voie::QrLu, NEUF_HEURES + 3 * MINUTE);
    f.signer_ici(&cles[2], NEUF_HEURES + 4 * MINUTE).unwrap();
    signer(&mut f, &personnes[5].0, Voie::Reseau, NEUF_HEURES + 5 * MINUTE);
    signer(&mut f, &personnes[6].0, Voie::Reseau, NEUF_HEURES + 41 * MINUTE);
    f.noter_retard(&cles[6], NEUF_HEURES + 41 * MINUTE, NEUF_HEURES + 41 * MINUTE).unwrap();
    f.noter_depart(&cles[1], NEUF_HEURES + 140 * MINUTE, NEUF_HEURES + 140 * MINUTE).unwrap();
    f.clore(&awa(), NEUF_HEURES + 200 * MINUTE + 7_000).unwrap();
    f.corriger(&awa(), &cles[4], dite(true, "vue en salle"), NEUF_HEURES + 300 * MINUTE).unwrap();
    f.corriger(&awa(), &cles[5], dite(false, "pas inscrit ce jour-là"), NEUF_HEURES + 301 * MINUTE).unwrap();
    let mut feuille = close(&f);
    feuille.justifiees = vec![cles[3].clone(), cles[0].clone()];

    let relu = relire(&[feuille]);
    assert_eq!(relu.0.pages().len(), 1);
    let page = texte(&relu, 0);
    contient(
        &page,
        &[
            "Feuille de présence\nMardi 17 novembre 2026, matin\nBTS SIO 2, Centre Exemple\n",
            "\nNom et prénom\nSignature\nComment\nLigne\nDurée\n",
            "\nMartin\nLéa\n9 h 02 min 14 s\nsur son téléphone\n1\n3 h 30\n",
            "\nRoux\nInès\n9 h 04 min 00 s\nsur l'appareil du formateur\n3\n3 h 30\n",
            "\nMorel\nJulien\n9 h 41 min 00 s\nsur son téléphone, arrivée à 9 h 41\n5\n2 h 49\n",
            "\nPetit\nNoah\nAbsence justifiée\n",
            "\nDiallo-Sow\nInès\nPas signée\nprésence notée par le formateur\n",
            "\nIntrus\nKevin\nAbsence\nCorrection faite par",
            "\n5 présences, 2 absences\n",
        ],
    );
    contient(
        &d_une_traite(&relu, 0),
        &[
            " Haddad Yanis 9 h 03 min 00 s QR montré, sans réseau, départ à 11 h 20 2 2 h 20 ",
            " Cours de 9 h à 12 h 30, soit 3 h 30. Appel tenu par Awa Diallo, formateur, de 8 h 55 à 12 h 20, heure de Paris. ",
            " Correction faite par Awa Diallo le mardi 17 novembre 2026 à 14 h 00 : présence. Motif : « vue en salle ». Ligne 9. ",
            " Correction faite par Awa Diallo le mardi 17 novembre 2026 à 14 h 01 : absence. Motif : « pas inscrit ce jour-là ». Ligne 10. Sa signature de 9 h 05 min 00 s reste dans le journal, à la ligne 4. ",
            " Signature du formateur Awa Diallo a clos et signé cette feuille le mardi 17 novembre 2026 à 12 h 20 min 07 s, avec la clé de son appareil. ",
            " Comment vérifier Le journal de chaque appel",
            " BTS SIO 2, mardi 17 novembre 2026, matin Page 1 sur 1",
            &f.empreinte(),
        ],
    );
    let ranges = ["\nDiallo-Sow\n", "\nHaddad\n", "\nIntrus\n", "\nMartin\n", "\nMorel\n", "\nPetit\n", "\nRoux\n"];
    assert!(ranges.map(|n| page.find(n).unwrap()).is_sorted(), "dans l'ordre des noms de famille :\n{page}");
}

#[test]
fn une_correction_dit_a_quelle_heure_et_la_duree_suit() {
    let personnes = classe(&[("Léa", "Martin"), ("Noah", "Petit"), ("Yanis", "Haddad"), ("Inès", "Roux")]);
    let mut f = appel(0, Demi::Matin, &personnes, &[1, 2]);
    let a = |minutes: u64| NEUF_HEURES + minutes * MINUTE;
    let arrivee = |minutes: u64| Correction { present: true, arrivee: Some(a(minutes)), depart: None, motif: None };
    let depart = Correction { depart: Some(a(120)), ..dite(true, "départ avec mon accord") };
    let toutes = [
        (1, arrivee(40), 41),
        (2, arrivee(45), 46),
        (0, depart.clone(), 121),
        (2, Correction { arrivee: Some(a(40)), ..depart }, 122),
        (3, arrivee(20), 123),
        (3, dite(false, "erreur de ma part"), 124),
    ];
    for (rang, correction, quand) in toutes {
        f.corriger(&awa(), &personnes[rang].1.cle, correction, a(quand)).unwrap();
    }
    contient(
        &d_une_traite(&relire(&[close(&f)]), 0),
        &[
            " Martin Léa 9 h 00 min 00 s sur son téléphone, départ à 11 h 00 1 2 h Correction faite par Awa Diallo le mardi 17 novembre 2026 à 11 h 01 : présence, départ à 11 h 00. Motif : « départ avec mon accord ». Ligne 6. ",
            " Petit Noah Pas signée présence notée par le formateur, arrivée à 9 h 40 2 h 50 Correction faite par Awa Diallo le mardi 17 novembre 2026 à 9 h 41 : présence, arrivée à 9 h 40. Ligne 4. ",
            // La seconde correction dit tout, et la première reste écrite.
            " Haddad Yanis Pas signée présence notée par le formateur, arrivée à 9 h 40, départ à 11 h 00 1 h 20 ",
            " à 9 h 46 : présence, arrivée à 9 h 45. Ligne 5. Correction faite par Awa Diallo le mardi 17 novembre 2026 à 11 h 02 : présence, arrivée à 9 h 40, départ à 11 h 00. Motif : « départ avec mon accord ». Ligne 7. ",
            " Roux Inès Absence Correction faite par ",
            " à 11 h 04 : absence. Motif : « erreur de ma part ». Ligne 9. Sa signature de 9 h 00 min 03 s reste dans le journal, à la ligne 2. ",
        ],
    );
}

#[test]
fn l_heure_suit_le_fuseau_et_l_horaire_celui_de_la_porte() {
    let personnes = classe(&[("Léa", "Martin")]);
    let f = appel(0, Demi::Matin, &personnes, &[]);
    let feuille = FeuilleClose { porte: porte("8:15-12:00", NEUF_HEURES - JOUR), ..close(&f) };
    let horloge = Horloge { fuseau: &|_| (240, "heure de La Réunion".into()) };
    let pdf = feuilles_de_presence(&CLASSE, &[feuille], None, &awa(), NEUF_HEURES + JOUR, horloge, &|a, b| a.cmp(b)).unwrap();
    let page = d_une_traite(&Relu::nouveau(&pdf), 0);
    contient(
        &page,
        &[
            " Cours de 8 h 15 à 12 h, soit 3 h 45. Appel tenu par Awa Diallo, formateur, de 11 h 55 à 12 h 12, heure de La Réunion. ",
            " Martin Léa 12 h 00 min 00 s sur son téléphone 1 3 h 45 ",
        ],
    );
}

#[test]
fn le_mois_tient_dans_une_grille_puis_chaque_demi_journee_a_sa_page() {
    let personnes = classe(&[("Léa", "Martin"), ("Yanis", "Haddad"), ("Noah", "Petit"), ("Inès", "Roux")]);
    // Inès arrive dans la classe le 16, et corrige son nom le 17.
    let au_debut = appel(-15, Demi::Matin, &personnes[..3], &[1]);
    let le_16 = appel(-1, Demi::ApresMidi, &personnes, &[2]);
    let mut corriges = personnes.clone();
    corriges[3].1.nom = "Leroux".into();
    let mut le_17 = appel(0, Demi::Matin, &corriges, &[0, 2]);
    le_17.corriger(&awa(), &personnes[0].1.cle, dite(true, "téléphone déchargé"), NEUF_HEURES + 60 * MINUTE).unwrap();
    let mut feuilles = [close(&le_17), close(&au_debut), close(&le_16)];
    feuilles[2].justifiees.push(personnes[2].1.cle.clone());
    feuilles[1].porte = porte_du("Ancien nom", "9:00-12:30", NEUF_HEURES - 31 * JOUR);

    let relu = relire(&feuilles);
    assert_eq!(relu.0.pages().len(), 4);
    assert_eq!([0, 1, 2, 3].map(|page| relu.annotations(page).len()), [1, 0, 0, 0], "le sceau tient à la première page");
    let media: Vec<f32> =
        relu.0.pages().iter().map(|p| p.raw().get::<Array<'_>>("MediaBox").unwrap().iter::<f32>().nth(2).unwrap()).collect();
    assert_eq!(media, [841.89, 595.28, 595.28, 595.28], "la grille est couchée");
    let mois = texte(&relu, 0);
    contient(
        &mois,
        &[
            "Présences de novembre 2026\nBTS SIO 2, Centre Exemple\n3 demi-journées, 10 h 30 de cours, du lundi 2 novembre 2026 au mardi 17 novembre 2026.\n",
            "\nlu\n2\nm\nlu\n16\na\nma\n17\nm\nPrésences\nAbsences\nDurée\n",
            "\nHaddad Yanis\nA\nP\nP\n2\n1\n7 h\n",
            "\nLeroux Inès\n–\nP\nP\n2\n0\n7 h\n",
            "\nMartin Léa\nP\nP\nN\n3\n0\n10 h 30\n",
            "\nPetit Noah\nP\nJ\nA\n1\n2\n3 h 30\n",
            "\nBTS SIO 2, novembre 2026\nPage 1 sur 4",
        ],
    );
    assert!(!mois.contains("Roux"), "un nom corrigé ne fait pas deux personnes");
    for (page, titre) in
        [(1, "Lundi 2 novembre 2026, matin"), (2, "Lundi 16 novembre 2026, après-midi"), (3, "Mardi 17 novembre 2026, matin")]
    {
        let page = texte(&relu, page);
        contient(&page, &[titre]);
        assert!(!page.contains("Comment vérifier"), "dit une fois, sous la grille");
    }
    contient(&texte(&relu, 2), &["\nRoux\nInès\n"]);
    assert_eq!([1, 2, 3].map(|page| texte(&relu, page).contains("Ancien nom")), [true, false, false], "chaque feuille a sa porte");

    let attendus = [
        ("Présences de novembre 2026".into(), 0),
        ("Lundi 2 novembre 2026, matin".into(), 1),
        ("Lundi 16 novembre 2026, après-midi".into(), 2),
        ("Mardi 17 novembre 2026, matin".into(), 3),
    ];
    assert_eq!(sommaire(&relu), attendus);
}

/// La même matinée en deux groupes, où chacun est inscrit : Awa voit Léa et Noah, Sandrine voit Yanis et
/// Léa, et personne ne voit Inès.
fn deux_groupes(personnes: &[(CleAppareil, Membre)]) -> [Feuille; 2] {
    let membres: Vec<Membre> = personnes.iter().map(|(_, m)| m.clone()).collect();
    let mut second = Feuille::ouvrir(&CLASSE, "2026-11-17", Demi::Matin, &sandrine(), &membres, NEUF_HEURES).unwrap();
    signer(&mut second, &personnes[2].0, Voie::Reseau, NEUF_HEURES + 3 * MINUTE);
    signer(&mut second, &personnes[0].0, Voie::Reseau, NEUF_HEURES + 4 * MINUTE);
    second.clore(&sandrine(), NEUF_HEURES + 20 * MINUTE).unwrap();
    [appel(0, Demi::Matin, personnes, &[2, 3]), second]
}

#[test]
fn deux_groupes_a_la_meme_heure_ne_font_qu_une_colonne() {
    let personnes = classe(&[("Léa", "Martin"), ("Noah", "Petit"), ("Yanis", "Haddad"), ("Inès", "Roux")]);
    let [premier, second] = deux_groupes(&personnes);
    let relu = relire(&[&appel(0, Demi::ApresMidi, &personnes, &[]), &second, &premier].map(close));
    contient(
        &texte(&relu, 0),
        &[
            "\n2 demi-journées, 7 h de cours, le mardi 17 novembre 2026.\n",
            "\nma\n17\nm\na\nPrésences\n",
            "\nHaddad Yanis\nP\nP\n2\n0\n7 h\n",
            "\nMartin Léa\nP\nP\n2\n0\n7 h\n",
            "\nPetit Noah\nP\nP\n2\n0\n7 h\n",
            "\nRoux Inès\nA\nP\n1\n1\n3 h 30\n",
        ],
    );
    let attendus = [
        ("Présences de novembre 2026".into(), 0),
        ("Mardi 17 novembre 2026, matin, Awa Diallo".into(), 1),
        ("Mardi 17 novembre 2026, matin, Sandrine Robert".into(), 2),
        ("Mardi 17 novembre 2026, après-midi".into(), 3),
    ];
    assert_eq!(sommaire(&relu), attendus);
    let noms: Vec<String> = relu.pieces().into_iter().map(|(_, nom, _)| nom).collect();
    assert_eq!(noms, ["2026-11-17-apres-midi.txt", "2026-11-17-matin-2.txt", "2026-11-17-matin.txt", "porte-1.txt", "verifier.txt"]);
}

#[test]
fn chaque_groupe_dit_qui_etait_dans_l_autre() {
    let personnes = classe(&[("Léa", "Martin"), ("Noah", "Petit"), ("Yanis", "Haddad"), ("Inès", "Roux")]);
    let relu = relire(&deux_groupes(&personnes).map(|feuille| FeuilleClose {
        // Un justificatif d'Yanis ne change rien : il était dans l'autre groupe.
        justifiees: vec![personnes[2].1.cle.clone(), personnes[3].1.cle.clone()],
        ..close(&feuille)
    }));
    assert_eq!(relu.0.pages().len(), 2, "une demi-journée exportée seule n'a pas de grille");
    contient(&description(&relu), &[">Feuille de présence, BTS SIO 2, mardi 17 novembre 2026, matin</rdf:li>"]);
    let [awa, sandrine] = [0, 1].map(|page| texte(&relu, page));
    contient(
        &awa,
        &[
            "\nHaddad\nYanis\nAutre groupe\nappel tenu par Sandrine Robert\nMartin\nLéa\n9 h 00 min 00 s\nsur son téléphone\n",
            "\nPetit\nNoah\n9 h 00 min 01 s\nsur son téléphone\n",
            "\nRoux\nInès\nAbsence justifiée\n",
            "\n2 présences, 1 absence, 1 personne dans l'autre groupe\n",
        ],
    );
    contient(
        &sandrine,
        &[
            "\nHaddad\nYanis\n9 h 03 min 00 s\nsur son téléphone\n",
            "\nMartin\nLéa\n9 h 04 min 00 s\nsur son téléphone\n",
            "\nPetit\nNoah\nAutre groupe\nappel tenu par Awa Diallo\nRoux\nInès\nAbsence justifiée\n",
            "\n2 présences, 1 absence, 1 personne dans l'autre groupe\n",
        ],
    );
    assert_eq!([&awa, &sandrine].map(|page| page.contains("Comment vérifier")), [false, true], "dit une fois, à la fin");
    let en_gras = |dit: &str| relu.morceaux(0).iter().any(|(gras, texte)| *gras && texte == dit);
    assert_eq!(["Absence justifiée", "Autre groupe"].map(en_gras), [true, false], "seule une absence se remarque");
}

#[test]
fn l_autre_groupe_est_celui_de_la_meme_demi_journee() {
    let personnes = classe(&[("Léa", "Martin"), ("Yanis", "Haddad")]);
    let matin = appel(0, Demi::Matin, &personnes, &[1]);
    for ailleurs in [appel(0, Demi::ApresMidi, &personnes, &[]), appel(1, Demi::Matin, &personnes, &[])] {
        let relu = relire(&[&matin, &ailleurs].map(close));
        let page = texte(&relu, 1);
        contient(&page, &["\nHaddad\nYanis\nAbsence\nMartin\n", "\n1 présence, 1 absence\n"]);
    }
}

#[test]
fn une_longue_liste_continue_sur_une_autre_page_avec_ses_titres() {
    let noms: Vec<String> = (0..60).map(|n| format!("Nom{n:02}")).collect();
    let personnes = classe(&noms.iter().map(|nom| ("Alix", nom.as_str())).collect::<Vec<_>>());
    let feuilles = [Demi::Matin, Demi::ApresMidi].map(|demi| close(&appel(0, demi, &personnes, &[])));
    let relu = relire(&feuilles);
    let pages: Vec<String> = (0..relu.0.pages().len()).map(|page| texte(&relu, page)).collect();
    assert_eq!(pages.len(), 6, "deux pages pour chaque tableau");
    for (page, titre) in
        [(0, "\nPrésences\nAbsences\nDurée\n"), (2, "\nSignature\nComment\nLigne\nDurée\n"), (4, "\nSignature\nComment\nLigne\nDurée\n")]
    {
        contient(&pages[page], &[titre, "Nom00"]);
        contient(&format!("\n{}", pages[page + 1]), &[titre, "Nom59"]);
        let ecrits: Vec<usize> =
            noms.iter().map(|nom| pages[page..page + 2].iter().map(|p| p.matches(nom.as_str()).count()).sum()).collect();
        assert_eq!(ecrits, [1; 60], "chacun est écrit une fois");
        assert!(pages[page + 1].ends_with(&format!("\nPage {} sur 6", page + 2)));
    }
    // Rien ne s'écrit dans le pied ni sous lui.
    for page in relu.0.pages().iter() {
        let contenu: Stream<'_> = page.raw().get("Contents").unwrap();
        let ops = String::from_utf8(contenu.decoded().unwrap().to_vec()).unwrap();
        let hauteurs: Vec<f32> = ops
            .lines()
            .filter(|l| l.starts_with("BT"))
            .map(|l| l.split(" Tf ").nth(1).unwrap().split(' ').nth(1).unwrap().parse().unwrap())
            .collect();
        assert_eq!(hauteurs.iter().filter(|y| **y == 28.0).count(), 2);
        assert!(hauteurs.iter().all(|y| *y == 28.0 || *y >= 48.0), "{hauteurs:?}");
    }
}

#[test]
fn la_page_dit_ce_que_sait_le_registre_public() {
    let personnes = classe(&[("Léa", "Martin")]);
    let mut f = appel(0, Demi::Matin, &personnes, &[]);
    let a = NEUF_HEURES + 13 * MINUTE;
    let dit = |feuille: &Feuille, depots: &[(String, u64)]| {
        let feuille = FeuilleClose { depots: depots.to_vec(), ..close(feuille) };
        let page = d_une_traite(&relire(&[feuille]), 0);
        let suite = page.split(" Date au registre public OpenTimestamps ").nth(1).unwrap();
        suite.split(" Empreinte de la feuille : ").next().unwrap().to_owned()
    };
    assert_eq!(dit(&f, &[]), "La feuille n'était pas encore déposée quand ce PDF a été fait.");
    let en_attente = [(preuve(&f, None), a)];
    let deposee = "La feuille a été déposée le mardi 17 novembre 2026 à 9 h 13, et";
    assert_eq!(dit(&f, &en_attente), format!("{deposee} pas encore inscrite dans la chaîne Bitcoin quand ce PDF a été fait."));
    let inscrite = [(preuve(&f, Some(975_993)), a)];
    assert_eq!(dit(&f, &inscrite), format!("{deposee} inscrite dans le bloc 975 993 de la chaîne Bitcoin."));

    f.corriger(&awa(), &personnes[0].1.cle, dite(false, "parti avant"), NEUF_HEURES + 60 * MINUTE).unwrap();
    let suite = "La correction de la ligne 3";
    assert_eq!(
        dit(&f, &inscrite),
        format!(
            "{deposee} inscrite dans le bloc 975 993 de la chaîne Bitcoin. {suite} n'était pas encore déposée quand ce PDF a été fait."
        )
    );
    assert_eq!(dit(&f, &[]), "La feuille n'était pas encore déposée quand ce PDF a été fait.");
    let [premiere] = inscrite;
    assert_eq!(
        dit(&f, &[(preuve(&f, None), NEUF_HEURES + 61 * MINUTE), premiere]),
        format!(
            "{deposee} inscrite dans le bloc 975 993 de la chaîne Bitcoin. {suite} a été déposée le mardi 17 novembre 2026 à 10 h 01, et pas encore inscrite dans la chaîne Bitcoin quand ce PDF a été fait."
        )
    );
}

#[test]
fn tout_ce_qui_prouve_les_feuilles_est_joint() {
    let personnes = classe(&[("Léa", "Martin"), ("Noah", "Petit")]);
    let (matin, soir) = (appel(0, Demi::Matin, &personnes, &[]), appel(0, Demi::ApresMidi, &personnes, &[1]));
    let nouvelle = porte("9:00-12:30", NEUF_HEURES + 60 * MINUTE);
    let depot = preuve(&matin, Some(975_993));
    let feuilles = [
        FeuilleClose { porte: nouvelle.clone(), ..close(&soir) },
        FeuilleClose { depots: vec![(depot.clone(), NEUF_HEURES + 13 * MINUTE)], ..close(&matin) },
    ];
    let ancienne = feuilles[1].porte.clone();
    let relu = relire(&feuilles);
    let pieces = relu.pieces();
    let noms: Vec<&str> = pieces.iter().map(|(_, nom, _)| nom.as_str()).collect();
    assert_eq!(
        noms,
        ["2026-11-17-apres-midi.txt", "2026-11-17-matin.1.ots", "2026-11-17-matin.txt", "porte-1.txt", "porte-2.txt", "verifier.txt"]
    );
    assert!(pieces.is_sorted_by(|a, b| a.0 < b.0), "un lecteur cherche les noms dans l'ordre");
    let contenus: Vec<&[u8]> = pieces.iter().map(|(.., c)| &c[..]).collect();
    let (matin, soir, preuve) = (matin.journal(), soir.journal(), PreuveDuRegistre::lire_texte(&depot).unwrap().octets());
    let attendus = [soir.as_bytes(), &preuve, matin.as_bytes(), ancienne.as_bytes(), nouvelle.as_bytes()];
    assert_eq!(contenus[..5], attendus);
    contient(
        std::str::from_utf8(contenus[5]).unwrap(),
        &[
            "\n- porte-1.txt : La classe, le centre, les horaires et la clé de chaque responsable, signés par Awa Diallo.\n",
            "\n- 2026-11-17-matin.txt : Le journal de l'appel du mardi 17 novembre 2026, matin, tenu par Awa Diallo.\n",
            "\n- 2026-11-17-matin.1.ots : La preuve du registre public pour ce journal, jusqu'à la ligne 3.\n",
            "\nLe programme\n\nimport ",
        ],
    );
    assert!(contenus.iter().all(|c| !c.windows(5).any(|m| m == b"RJ4KP")), "le code de la classe n'y est pas");
    assert_eq!(relu.catalogue().get::<Array<'_>>("AF").unwrap().iter::<Dict<'_>>().count(), 6);
}

#[test]
fn les_identites_verifiees_se_disent_a_la_fin_et_se_joignent() {
    let personnes = classe(&[("Léa", "Martin"), ("Yanis", "Haddad"), ("Noah", "Petit"), ("Inès", "Roux"), ("Tom", "Garcia")]);
    let qui = |rang: usize| &personnes[rang].0;
    let lea = identite(qui(0), ["Léa", "Martin"], &awa(), NEUF_HEURES + 5 * MINUTE);
    let yanis = identite(qui(1), ["Yanis", "Haddad"], &awa(), NEUF_HEURES + 6 * MINUTE);
    let ines = identite(qui(3), ["Inès", "Leroux"], &julien(), NEUF_HEURES + JOUR);
    let tom = identite(qui(4), ["Tom", "Garcia"], &awa(), NEUF_HEURES + JOUR);
    let mut identites = Identites {
        porte: porte_d_aujourd_hui(&["identite-a-verifier"]),
        textes: vec![
            ines.clone(),
            lea.clone(),
            // Une vérification d'avant, une que rien ne prouve, et celle d'une personne d'un autre cours.
            identite(qui(0), ["Léa", "Martin"], &julien(), NEUF_HEURES - JOUR),
            identite(qui(2), ["Noah", "Petit"], &awa(), NEUF_HEURES).replace("Petit", "Grand"),
            identite(&cle(0x51), ["Kevin", "Intrus"], &awa(), NEUF_HEURES),
            yanis.clone(),
            tom.clone(),
        ],
    };
    let feuille = || close(&appel(0, Demi::Matin, &personnes, &[]));
    let relire = |feuilles: &[FeuilleClose], identites: &Identites| Relu::nouveau(&avec_les_identites(feuilles, Some(identites)).unwrap());

    let relu = relire(&[feuille()], &identites);
    let dites = "Par Awa Diallo, le mardi 17 novembre 2026 : Yanis Haddad, Léa Martin. Par Awa Diallo, le mercredi 18 novembre 2026 : Tom Garcia. Par Julien Morel, le mercredi 18 novembre 2026 : Inès Roux (sur la pièce : Inès Leroux).";
    contient(
        &d_une_traite(&relu, 0),
        &[
            " Identités vérifiées Un responsable regarde la pièce d'identité d'une personne, face à face, puis vise le QR que son téléphone signe sur le moment. Les vérifications sont jointes, signées par les deux appareils. ",
            &format!(" {dites} Pas encore, quand ce PDF a été fait : Noah Petit. Comment vérifier "),
        ],
    );
    let pieces = relu.pieces();
    let noms: Vec<&str> = pieces.iter().map(|(_, nom, _)| nom.as_str()).collect();
    assert_eq!(noms, ["2026-11-17-matin.txt", "identites.txt", "porte-1.txt", "porte-2.txt", "verifier.txt"]);
    assert_eq!(std::str::from_utf8(&pieces[1].2).unwrap(), [tom, yanis, lea, ines].join("\n\n"));
    assert_eq!(pieces[3].2, identites.porte.as_bytes(), "Julien n'est pas dans la porte du jour de l'appel");
    contient(
        std::str::from_utf8(&pieces[4].2).unwrap(),
        &[
            "\n- identites.txt : Les identités vérifiées, chacune signée par le téléphone de la personne et par un responsable.\n",
            "\n\nLes identités vérifiées\n\nLe fichier identites.txt a un texte par personne,",
        ],
    );

    // Pour un mois, une fois sous la grille.
    let relu = relire(&[feuille(), close(&appel(0, Demi::ApresMidi, &personnes, &[]))], &identites);
    assert_eq!([0, 1, 2].map(|page| d_une_traite(&relu, page).contains(dites)), [true, false, false]);

    // Le centre ne le demande plus : ce qui est vérifié le reste.
    identites.porte = porte_d_aujourd_hui(&[]);
    let page = d_une_traite(&relire(&[feuille()], &identites), 0);
    contient(&page, &[&format!(" {dites} Comment vérifier ")]);
}

#[test]
fn les_identites_ne_se_disent_que_s_il_y_en_a_ou_si_le_centre_les_demande() {
    let personnes = classe(&[("Léa", "Martin")]);
    let feuille = close(&appel(0, Demi::Matin, &personnes, &[]));
    let fabrique = |reglages: &[&str]| {
        let identites = Identites { porte: porte_d_aujourd_hui(reglages), textes: Vec::new() };
        let relu = Relu::nouveau(&avec_les_identites(std::slice::from_ref(&feuille), Some(&identites)).unwrap());
        let pieces: Vec<String> = relu.pieces().into_iter().map(|(_, nom, _)| nom).collect();
        assert_eq!(pieces, ["2026-11-17-matin.txt", "porte-1.txt", "verifier.txt"]);
        assert!(!String::from_utf8(relu.pieces()[2].2.clone()).unwrap().contains("\nLes identités vérifiées\n"));
        d_une_traite(&relu, 0)
    };
    assert!(!fabrique(&["documents-au-centre"]).contains("dentité"));
    contient(
        &fabrique(&["identite-a-verifier"]),
        &[" que son téléphone signe sur le moment. Pas encore, quand ce PDF a été fait : Léa Martin. Comment vérifier "],
    );
}

#[test]
fn le_fichier_se_dit_une_archive_et_porte_son_sceau() {
    let personnes = classe(&[("Léa", "Martin")]);
    let octets = fabriquer(&[close(&appel(0, Demi::Matin, &personnes, &[]))]).unwrap();
    let relu = Relu::nouveau(&octets);
    let racine = relu.catalogue();
    contient(
        &description(&relu),
        &[
            "<pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance>",
            ">Feuille de présence, BTS SIO 2, mardi 17 novembre 2026, matin</rdf:li>",
            "<rdf:li>Centre Exemple</rdf:li>",
            "<xmp:CreateDate>2026-11-17T14:00:00Z</xmp:CreateDate>",
        ],
    );
    let gris: Dict<'_> = racine.get::<Array<'_>>("OutputIntents").unwrap().iter().next().unwrap();
    let profil: Stream<'_> = gris.get("DestOutputProfile").unwrap();
    assert_eq!(&profil.decoded().unwrap()[36..40], b"acsp");
    assert_eq!(relu.formulaire().get::<i32>("SigFlags"), Some(3));

    let [champ] = &relu.annotations(0)[..] else { panic!("une seule annotation") };
    let sceau: Dict<'_> = champ.get("V").unwrap();
    let plage: Vec<usize> = sceau.get::<Array<'_>>("ByteRange").unwrap().iter::<i32>().map(|n| n as usize).collect();
    assert_eq!((plage[0], plage[2] + plage[3]), (0, octets.len()), "rien n'échappe au sceau");
    let contenu = sceau.get::<Chaine<'_>>("Contents").unwrap().as_bytes().to_vec();
    assert!(contenu.windows(15).any(|m| m == b"Sandrine Robert"), "au nom de qui fait le fichier");
}

#[test]
fn une_lettre_que_la_police_n_a_pas_s_ecrit_avec_un_point_d_interrogation() {
    let personnes = classe(&[("Wei 李", "Zhang"), ("Đorđe", "Nikolić")]);
    let feuille = close(&appel(0, Demi::Matin, &personnes, &[]));
    let relu = relire(&[feuille]);
    contient(&texte(&relu, 0), &["\nZhang\nWei ?\n", "\nNikolić\nĐorđe\n"]);
    let contenu: Stream<'_> = relu.0.pages()[0].raw().get("Contents").unwrap();
    let ops = String::from_utf8(contenu.decoded().unwrap().to_vec()).unwrap();
    let vides = ops
        .lines()
        .filter_map(|l| l.split_once('<')?.1.split_once('>'))
        .filter(|(codes, _)| codes.as_bytes().chunks(4).any(|c| c == b"0000"));
    assert_eq!(vides.count(), 0, "la case vide est interdite dans une archive");
    contient(std::str::from_utf8(&relu.pieces()[0].2).unwrap(), &["\tWei 李\tZhang\t"]);
}

#[test]
fn ce_qui_ne_va_pas_ensemble_se_refuse() {
    let personnes = classe(&[("Léa", "Martin")]);
    let f = appel(0, Demi::Matin, &personnes, &[]);
    let refus = |feuilles: &[FeuilleClose]| fabriquer(feuilles).err();
    let attendu = |e| Some(Erreur::Preuve(e));
    use opn_core::Erreur as E;
    assert_eq!(refus(&[close(&f)]), None);
    assert_eq!(refus(&[]), attendu(E::ChampInvalide));

    let ouverte = ouvrir(0, Demi::Matin, &[personnes[0].1.clone()]);
    assert_eq!(refus(&[close(&ouverte)]), attendu(E::AppelOuvert));
    let change = FeuilleClose { journal: f.journal().replace("\tLéa\t", "\tZoé\t"), ..close(&f) };
    assert_eq!(refus(&[change]), attendu(E::JournalAbime));
    let d_une_autre = FeuilleClose { depots: vec![(preuve(&ouverte, None), 1)], ..close(&f) };
    assert_eq!(refus(&[d_une_autre]), attendu(E::PreuveIllisible));
    let octobre = Feuille::ouvrir(&CLASSE, "2026-10-30", Demi::Matin, &awa(), &[personnes[0].1.clone()], NEUF_HEURES - 18 * JOUR);
    let mut octobre = octobre.unwrap();
    octobre.clore(&awa(), NEUF_HEURES - 18 * JOUR + MINUTE).unwrap();
    assert_eq!(refus(&[close(&octobre)]), None);
    assert_eq!(refus(&[close(&octobre), close(&f)]), attendu(E::ChampInvalide), "un mois à la fois");

    let ailleurs = CodeDeClasse::nouveau().unwrap().secrets();
    let ranger = |a: &str, b: &str| a.cmp(b);
    let autre = feuilles_de_presence(&ailleurs, &[close(&f)], None, &awa(), NEUF_HEURES, Horloge { fuseau: &paris }, &ranger);
    assert_eq!(autre.err(), attendu(E::AutreSeance));
    let mut porte_abimee = close(&f);
    porte_abimee.porte = porte_abimee.porte.replace("Centre Exemple", "Autre centre");
    assert!(refus(&[porte_abimee]).is_some());
}

#[test]
fn octobre_perd_sa_voyelle() {
    let personnes = classe(&[("Léa", "Martin")]);
    let feuilles = [Demi::Matin, Demi::ApresMidi].map(|demi| {
        let quand = NEUF_HEURES - 18 * JOUR + if demi == Demi::Matin { 0 } else { 270 * MINUTE };
        let mut f = Feuille::ouvrir(&CLASSE, "2026-10-30", demi, &awa(), &[personnes[0].1.clone()], quand).unwrap();
        f.clore(&awa(), quand + MINUTE).unwrap();
        close(&f)
    });
    let page = texte(&relire(&feuilles), 0);
    contient(&page, &["Présences d'octobre 2026\n", "\nve\n30\nm\na\n", "\nMartin Léa\nA\nA\n0\n2\n0 min\n"]);
}

#[test]
fn les_feuilles_du_contrat_s_ecrivent() {
    let page = |journal: &str, depots: Vec<(String, u64)>| {
        let feuille = FeuilleClose {
            empreinte: verifier_journal(journal).unwrap(),
            journal: journal.into(),
            porte: include_str!("../../coeur/tests/vecteurs/porte-v1.txt").trim_end().to_owned(),
            justifiees: Vec::new(),
            depots,
        };
        d_une_traite(&relire(&[feuille]), 0)
    };
    let depot = (include_str!("../../coeur/tests/vecteurs/registre-attente-v1.txt").trim_end().to_owned(), LE_17_NOVEMBRE);
    contient(
        &page(include_str!("../../coeur/tests/vecteurs/feuille-v1.txt"), vec![depot]),
        &[
            " Haddad Yanis Pas signée présence notée par le formateur 3 h 30 ",
            " Martin Léa 9 h 00 min 33 s sur son téléphone 1 3 h 30 ",
            " : présence. Motif : « arrivé à 9 h 40, vu en salle ». Ligne 3. ",
        ],
    );
    contient(
        &page(include_str!("../../coeur/tests/vecteurs/feuille-v2.txt"), Vec::new()),
        &[
            " Haddad Yanis Pas signée présence notée par le formateur, arrivée à 9 h 40 2 h 50 ",
            " Martin Léa 9 h 00 min 33 s sur son téléphone, départ à 11 h 00 1 2 h ",
            " : présence, arrivée à 9 h 40. Ligne 3. ",
        ],
    );
}
