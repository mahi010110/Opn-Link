//! Les vecteurs du contrat (docs/contrat.md). Ils ont été écrits une fois, avec la version 1
//! des formats, et ne changent plus : une version future doit toujours les relire.

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use opn_core::*;
use sha2::{Digest, Sha256};
#[cfg(target_arch = "wasm32")]
use wasm_bindgen_test::wasm_bindgen_test as test;

#[cfg(target_arch = "wasm32")]
wasm_bindgen_test::wasm_bindgen_test_configure!(run_in_browser);

const CODE: &str = "RJ4KP 7MX2D W8QHN";
const ETIQUETTE: &str = "opl-classe-48c4e5ebf83ef60682ad29918ce4ec5a";
const SEANCE_MATIN: &str = "rMP92Y86dEqy";
const SEANCE_APRES_MIDI: &str = "Y79LPiRW-lpH";
const ENGAGEMENT: &str = "zOUhGpib3ZPJ26Y1QWRH2e_IvxgGIY32rMkwC5aNG8g";
const CODES: [&str; 4] = ["218210", "490691", "673754", "055972"];
const AWA_CLE: &str = "BAIX5hfwtkQ5KCePlpmeaaI6TywVK99tbN9m5bgCgtTtGUp968uXcS0t2jyoWqh2Wlb0X8dYWZZS8ol8ZTBuV5Q";
const AWA_BOITE: &str = "BCYVk5Ks93UZ7EWglzEWh8fF3wXEXu7kXWNzG8yHdfechHqGgOXNaIBD4MfGlR2ZVrCuLWddHmBh-EXKnPWyOL8";
const ETIQUETTE_BOITE_AWA: &str = "opl-boite-60afe90523c629e512718802beab7884";
const LEA_CLE: &str = "BEYtuhrk_BqWi02s8gzdbb4frjSqlxUUpj00BcPRz9ODtYu7CMEzg0KMWFPHHEyFHhNLBWgh5Gj-Cpd6v0MT3eE";
const LEA_CLE_COURTE: &str = "A0Ytuhrk_BqWi02s8gzdbb4frjSqlxUUpj00BcPRz9OD";
const QR: &str = "OPL1.rMP92Y86dEqy.3.055972";
const PRESENCE: &str = "OPS1.rMP92Y86dEqy.055972.3.1763366432000.A0Ytuhrk_BqWi02s8gzdbb4frjSqlxUUpj00BcPRz9OD.P4reyGxw0adVieERry-CYDT1qV8G7adtgL9lYF5eAPWBkzGptWdhLqRqYr1Oc0X4ugyudnLW96Fc_qGo4O6htg";
const LETTRE: &str = include_str!("vecteurs/lettre-v1.txt");
const FEUILLE: &str = include_str!("vecteurs/feuille-v2.txt");
const EMPREINTE_DE_LA_FEUILLE: &str = "3bc2bc4455c5915746f8dd5ec40165bd3c533718c978e1b4cc33193cc6f2a2b9";
const ANCIENNE_FEUILLE: &str = include_str!("vecteurs/feuille-v1.txt");
const EMPREINTE_DE_L_ANCIENNE: &str = "dbf1a4850aa7bf151b5208c11381da4a82002af7b2b5a2397e7a76ae9c873480";
const PREUVE_EN_ATTENTE: &str = include_str!("vecteurs/registre-attente-v1.txt");
const SUITE_DE_LA_PREUVE: &str = include_str!("vecteurs/registre-suite-v1.txt");
const PREUVE_COMPLETE: &str = include_str!("vecteurs/registre-complete-v1.txt");

fn awa() -> CleAppareil {
    CleAppareil::depuis_octets(&[0x11; 32], &[0x12; 32]).unwrap()
}

fn lea() -> CleAppareil {
    CleAppareil::depuis_octets(&[0x21; 32], &[0x22; 32]).unwrap()
}

fn julien() -> CleAppareil {
    CleAppareil::depuis_octets(&[0x31; 32], &[0x32; 32]).unwrap()
}

fn sandrine() -> CleAppareil {
    CleAppareil::depuis_octets(&[0x41; 32], &[0x42; 32]).unwrap()
}

#[test]
fn la_classe_et_ses_seances() {
    let secrets = CodeDeClasse::lire(CODE).unwrap().secrets();
    assert_eq!(secrets.etiquette(), ETIQUETTE);
    assert_eq!(secrets.seance("2026-11-17", Demi::Matin).unwrap().texte(), SEANCE_MATIN);
    assert_eq!(secrets.seance("2026-11-17", Demi::ApresMidi).unwrap().texte(), SEANCE_APRES_MIDI);
}

#[test]
fn les_codes_du_qr() {
    let secret = SecretDeSeance::depuis_octets([7u8; 32]);
    assert_eq!(secret.engagement(), ENGAGEMENT);
    for (f, code) in CODES.iter().enumerate() {
        assert_eq!(&code_du_qr(&secret, f as u64), code);
    }
}

#[test]
fn les_cles_publiques() {
    assert_eq!(awa().publique().texte(), AWA_CLE);
    assert_eq!(awa().boite().texte(), AWA_BOITE);
    assert_eq!(lea().publique().texte(), LEA_CLE);
    assert_eq!(lea().publique().courte(), LEA_CLE_COURTE);
    assert_eq!(etiquette_de_boite(&awa().boite()), ETIQUETTE_BOITE_AWA);
}

#[test]
fn le_qr_et_la_presence() {
    let qr = Qr::lire(QR).unwrap();
    assert_eq!((qr.seance.texte(), qr.fenetre, qr.code.as_str()), (SEANCE_MATIN, 3, CODES[3]));
    let presence = Presence::lire(PRESENCE).unwrap();
    assert_eq!(presence.cle, lea().publique());
    assert_eq!(presence.heure, 1_763_366_432_000);
    assert_eq!(Presence::depuis_qr(&lea(), &qr, 1_763_366_432_000).unwrap().texte(), PRESENCE);
}

#[test]
fn la_lettre() {
    assert_eq!(awa().ouvrir(LETTRE.trim()).unwrap(), PRESENCE.as_bytes());
    assert_eq!(lea().ouvrir(LETTRE.trim()), Err(Erreur::LettreIllisible));
}

#[test]
fn la_feuille() {
    assert_eq!(verifier_journal(FEUILLE), Ok(EMPREINTE_DE_LA_FEUILLE.into()));
    let feuille = Feuille::relire(FEUILLE, None).unwrap();
    assert!(feuille.se_corrige());
    assert_eq!(feuille.journal(), FEUILLE);
    let [lea, yanis] = feuille.etat().try_into().unwrap();
    assert_eq!(lea.presence, EtatPresence::Present { quand: 1_763_366_433_000, voie: Voie::Reseau });
    assert_eq!((lea.retard, lea.depart, lea.corrections), (None, Some(1_763_373_600_000), 1));
    assert_eq!(yanis.presence, EtatPresence::Present { quand: 1_763_368_860_000, voie: Voie::Notee });
    assert_eq!((yanis.retard, yanis.depart, yanis.corrections), (Some(1_763_368_800_000), None, 1));
    let arrivee = Correction { present: true, arrivee: Some(1_763_368_800_000), depart: None, motif: None };
    assert_eq!(feuille.corrections_de(&yanis.cle), [CorrectionDePresence { ligne: 3, quand: 1_763_368_860_000, correction: arrivee }]);
    let motif = Some("départ avec mon accord".into());
    let depart = Correction { present: true, arrivee: None, depart: Some(1_763_373_600_000), motif };
    assert_eq!(feuille.corrections_de(&lea.cle), [CorrectionDePresence { ligne: 4, quand: 1_763_373_660_000, correction: depart }]);
}

/// La première version, sans heure dans une correction.
#[test]
fn l_ancienne_feuille() {
    assert_eq!(verifier_journal(ANCIENNE_FEUILLE), Ok(EMPREINTE_DE_L_ANCIENNE.into()));
    let mut feuille = Feuille::relire(ANCIENNE_FEUILLE, None).unwrap();
    assert_eq!((feuille.close(), feuille.se_corrige()), (true, false));
    assert_eq!(feuille.journal(), ANCIENNE_FEUILLE);
    let etat = feuille.etat();
    assert_eq!(
        (etat[0].prenom.as_str(), etat[0].presence),
        ("Léa", EtatPresence::Present { quand: 1_763_366_433_000, voie: Voie::Reseau })
    );
    assert_eq!((etat[1].prenom.as_str(), etat[1].corrections), ("Yanis", 1));
    assert_eq!(etat[1].presence, EtatPresence::Present { quand: 1_763_367_180_000, voie: Voie::Notee });

    // Ce qui prouve la présence de Léa : elle a signé le code que la salle voyait depuis deux secondes.
    let telephone = SigneeAuTelephone { signee: 1_763_366_432_000, code: "588620".into(), montre: Some(1_763_366_430_000) };
    let preuve = PreuveDePresence { ligne: 1, recue: 1_763_366_433_000, voie: Voie::Reseau, telephone: Some(telephone) };
    assert_eq!(feuille.preuve_de(&etat[0].cle), Some(preuve));
    assert_eq!(feuille.preuve_de(&etat[1].cle), None);
    let correction = Correction { present: true, arrivee: None, depart: None, motif: Some("arrivé à 9 h 40, vu en salle".into()) };
    let faite = CorrectionDePresence { ligne: 3, quand: 1_763_367_180_000, correction: correction.clone() };
    assert_eq!(feuille.corrections_de(&etat[1].cle), [faite]);
    let connue = Feuille::relire_connue(ANCIENNE_FEUILLE, EMPREINTE_DE_L_ANCIENNE).unwrap();
    assert_eq!(connue.etat(), etat);
    assert_eq!(feuille.corriger(&awa(), &etat[1].cle, correction, 1_763_367_240_000), Err(Erreur::ClotureDefinitive));
}

#[test]
fn chaque_feuille_garde_sa_version() {
    let jusqu_a_la_cloture = |journal: &str| journal.lines().take(4).collect::<Vec<_>>().join("\n");
    for (journal, elle, autres) in [(FEUILLE, "·v2", ["·v1", "·v3"]), (ANCIENNE_FEUILLE, "·v1", ["·v2", "·v3"])] {
        let journal = jusqu_a_la_cloture(journal);
        assert!(verifier_journal(&journal).is_ok());
        for autre in autres {
            assert_eq!(verifier_journal(&journal.replacen(elle, autre, 1)), Err(Erreur::JournalAbime), "{elle} lue comme {autre}");
        }
    }

    // Un appel ouvert avec l'ancienne version finit avec elle.
    let lignes: Vec<&str> = ANCIENNE_FEUILLE.lines().collect();
    let secret = SecretDeSeance::lire(lignes[3].split('\t').nth(5).unwrap()).unwrap();
    let mut appel = Feuille::relire(&lignes[..3].join("\n"), Some(secret)).unwrap();
    appel.clore(&awa(), 1_763_367_120_000).unwrap();
    assert_eq!(appel.journal(), jusqu_a_la_cloture(ANCIENNE_FEUILLE));
}

#[test]
fn la_date_de_la_feuille_au_registre_public() {
    let preuve = PreuveDuRegistre::lire_texte(PREUVE_EN_ATTENTE.trim()).unwrap();
    assert_eq!(preuve.texte(), PREUVE_EN_ATTENTE.trim());
    let feuille = Feuille::relire(ANCIENNE_FEUILLE, None).unwrap();
    assert_eq!(feuille.ligne_de(&preuve.empreinte), Some(3));
    let promesses = preuve.promesses();
    assert_eq!(promesses.len(), 3);
    assert_eq!(promesses[0].serveur, "https://alice.btc.calendar.opentimestamps.org");
    assert!(preuve.blocs().is_empty());

    // Vingt-cinq minutes plus tard, le serveur a donné le reste du chemin. La racine est celle du
    // vrai bloc, lue le 23 décembre 2026 dans deux explorateurs.
    let suite = URL_SAFE_NO_PAD.decode(SUITE_DE_LA_PREUVE.trim()).unwrap();
    let complete = preuve.completee(&promesses[0].message, &suite).unwrap();
    assert_eq!(complete.texte(), PREUVE_COMPLETE.trim());
    let blocs = complete.blocs();
    assert_eq!(blocs.len(), 1);
    assert_eq!(blocs[0].hauteur, 981_247);
    assert_eq!(blocs[0].racine_en_texte(), "9abc3d3af589c556a1b83ab76f0d186850b740dea9aea77d5724e1829fce244e");
}

const PORTE: &str = include_str!("vecteurs/porte-v1.txt");
const PORTE_CHIFFREE: &str = include_str!("vecteurs/porte-chiffree-v1.txt");
const PORTE_REGLEE: &str = include_str!("vecteurs/porte-v2.txt");
// Le mercredi 18 novembre 2026 à 10 h, heure de Paris : le centre est dans la classe.
const REGLEE: u64 = 1_794_992_400_000;
const DEMANDE: &str = include_str!("vecteurs/demande-v1.txt");
const ACCEPTATION: &str = include_str!("vecteurs/acceptation-v1.txt");
const FIL_CHIFFRE: &str = include_str!("vecteurs/fil-chiffre-v1.txt");
const ETIQUETTE_DU_FIL: &str = "opl-fil-68e3771df5dddf4deb00bafc6ef946a7";
const ANNONCE_DE_L_APPEL: &str = include_str!("vecteurs/appel-v1.txt");
const PROCHAIN_COURS: &str = include_str!("vecteurs/prochain-v1.txt");
const PASSATION: &str = include_str!("vecteurs/passation-v1.txt");
const ENTRE_RESPONSABLES: &str = include_str!("vecteurs/responsables-v1.txt");
const NOM_CORRIGE: &str = include_str!("vecteurs/nom-v1.txt");
const SECRETS_GARDES: &str = include_str!("vecteurs/secrets-v1.txt");
const VERIFIEES: &str = include_str!("vecteurs/verifiees-v1.txt");
const ANNONCE_DE_LA_CLASSE: &str = include_str!("vecteurs/annonce-v1.txt");
const TEXTE_DE_L_ANNONCE: &str = "Lundi 23, le cours a lieu en salle B12.\nApportez votre ordinateur, chargé.";
// Le dimanche 22 novembre 2026 à 21 h 14, heure de Paris ; elle arrive le lundi à 8 h.
const ECRITE: u64 = 1_795_378_440_000;
const ARRIVEE: u64 = 1_795_417_200_000;
const ANNONCE_AVEC_UN_FICHIER: &str = include_str!("vecteurs/annonce-v2.txt");
// Deux minutes plus tard, Awa y joint le planning.
const MODIFIEE: u64 = ECRITE + 120_000;
const MESSAGE: &str = include_str!("vecteurs/message-v1.txt");
const TEXTE_DU_MESSAGE: &str = "Je n’ai pas d’ordinateur portable.\nJe peux en emprunter un au centre ?";
// Le lundi 23 novembre 2026 à 21 h 14, heure de Paris ; il arrive le mardi à 8 h.
const MESSAGE_ECRIT: u64 = 1_795_464_840_000;
const MESSAGE_ARRIVE: u64 = 1_795_503_600_000;
const JUSTIFICATION: &str = include_str!("vecteurs/justification-v1.txt");
const JUSTIFICATION_AVEC_JUSTIFICATIF: &str = include_str!("vecteurs/justification-v2.txt");
// Le mardi 17 novembre 2026 à midi, heure de Paris.
const JUSTIFIEE: u64 = 1_794_913_200_000;
// Le texte du fichier, puis son seul morceau.
const FICHIER: &str = include_str!("vecteurs/fichier-v1.txt");
const ETIQUETTE_DU_FICHIER: &str = "opl-fichier-e8da3086f8a7aa7d22367079d7dc279f";
const EMPREINTE_DU_FICHIER: &str = "JOZj7CHiw3vIHmXtTBH6vEMrlckWu1SeXM4k7OXoZ3Y";
const CONTENU_DU_FICHIER: &str = "Certificat médical de Léa Martin, le 17 novembre 2026";
const POUR_LE_TUTEUR: &str = include_str!("vecteurs/tuteur-v1.txt");
const POUR_LE_TUTEUR_CORRIGE: &str = include_str!("vecteurs/tuteur-v2.txt");
const POUR_LE_TUTEUR_CHIFFRE: &str = include_str!("vecteurs/tuteur-chiffre-v1.txt");
const LIEN_DU_TUTEUR: &str = "oIrWXfnX9bZ6h4ATdHZSZA";
const ETIQUETTE_DU_TUTEUR: &str = "opl-tuteur-82d8816ee6e371085439fd4d2c0e0281";
const DOCUMENT: &str = include_str!("vecteurs/document-v1.txt");
const DOCUMENT_RESERVE: &str = include_str!("vecteurs/document-reserve-v1.txt");
const RETRAIT: &str = include_str!("vecteurs/retrait-v1.txt");
const SIGNATURE_DE_LEA: &str = include_str!("vecteurs/signature-v1.txt");
const CONTRESEING: &str = include_str!("vecteurs/contreseing-v1.txt");
const RECU: &str = include_str!("vecteurs/recu-v1.txt");
const EMPREINTE_DU_REGLEMENT: &str = "OIG2ic2Vw0Zf3Qp-5SeIEtEusw5WWGDFTw8cCjK7-wk";
const DESSIN_DE_LEA: &str = "150,325;245,150;335,170;320,370;400,290;430,350;500,280;560,350 290,390;600,350;760,350";
// Le mardi 17 novembre 2026, heure de Paris : envoyé à 9 h 10, signé à 9 h 14, reçu une seconde après,
// contresigné à 9 h 20. Puis retiré le lendemain à 9 h.
const ENVOYE: u64 = 1_794_903_000_000;
const SIGNE: u64 = 1_794_903_240_000;
const RECU_A: u64 = 1_794_903_241_000;
const CONTRESIGNE: u64 = 1_794_903_600_000;
const RETIRE: u64 = 1_794_988_800_000;
const IDENTITE: &str = include_str!("vecteurs/identite-v1.txt");
const TELEPHONE_DE_LEA: &str = "OPI1.1794902700000.A0Ytuhrk_BqWi02s8gzdbb4frjSqlxUUpj00BcPRz9OD.ka7vHwdyNgE9RYzc_jTWANUTqXlmfmviqOeWhV9Iu1egT4i3OdEw_kufl4nQDQmeFYY1iAGE5RfFlaZPqWorbA";
// Le mardi 17 novembre 2026 à 9 h 05, heure de Paris : son téléphone montre le QR, Awa signe trois secondes après.
const MONTRE: u64 = 1_794_902_700_000;
const VERIFIEE: u64 = 1_794_902_703_000;
const DEMANDE_SUIVIE: &str = include_str!("vecteurs/demande-suivie-v1.txt");
const REPONSE: &str = include_str!("vecteurs/reponse-v1.txt");
const REPONSE_FAITE: &str = include_str!("vecteurs/reponse-faite-v1.txt");
const SUPPORT: &str = include_str!("vecteurs/support-v1.txt");
const SUPPORT_EN_LIEN: &str = include_str!("vecteurs/support-lien-v1.txt");
const QUESTIONNAIRE: &str = include_str!("vecteurs/questionnaire-v1.txt");
const POINT: &str = include_str!("vecteurs/point-v1.txt");
const POINT_TROUVE: &str = include_str!("vecteurs/point-trouve-v1.txt");
// Le dimanche 15 novembre 2026 à 21 h 14, heure de Paris, et le lundi à 8 h. Léa dit que c'est fait le
// mardi à 9 h 14, puis envoie son attestation à midi.
const DEMANDEE: u64 = 1_794_773_640_000;
const DEMANDE_ARRIVEE: u64 = 1_794_812_400_000;
/// Le lundi 16 novembre 2026 à 9 h 20, et le lundi 7 décembre à 18 h 05.
const POINT_FAIT: u64 = 1_794_817_200_000;
const TROUVE: u64 = 1_796_663_100_000;
const JULIEN_CLE: &str = "BHQxsY8FWshzset9dNhxatHj3waQiwDML5ARU_jrZCgYSGfA_asznGxJCjmucE0ptbTC8SRDUKKQWWIs9JtCEVU";

#[test]
fn la_porte() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let porte = Porte::lire(&classe, PORTE).unwrap();
    assert_eq!((porte.nom.as_str(), porte.centre.as_str(), porte.matin.as_str()), ("BTS SIO 2", "Centre Exemple", "9:00-12:30"));
    assert_eq!(porte.chef().cle, awa().publique());
    assert_eq!(String::from_utf8(classe.dechiffrer(PORTE_CHIFFREE).unwrap()).unwrap(), PORTE);
    let chef =
        Responsable { prenom: "Awa".into(), nom: "Diallo".into(), role: Role::Formateur, cle: awa().publique(), boite: awa().boite() };
    assert_eq!(
        Porte::signer(&classe, "BTS SIO 2", "Centre Exemple", "9:00-12:30", "13:30-17:00", &[], &[chef], &awa(), 1_763_366_000_000)
            .unwrap(),
        PORTE
    );
}

#[test]
fn la_porte_et_ses_reglages() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let porte = Porte::lire(&classe, PORTE_REGLEE).unwrap();
    assert_eq!((porte.nom.as_str(), porte.apres_midi.as_str(), porte.quand), ("BTS SIO 2", "13:30-17:00", REGLEE));
    assert_eq!(porte.reglages, ["documents-au-centre"]);
    let [chef, centre] = &porte.responsables[..] else { panic!("deux responsables") };
    assert_eq!((&chef.cle, chef.role), (&awa().publique(), Role::Formateur));
    assert_eq!((&centre.cle, centre.role, centre.nom.as_str()), (&sandrine().publique(), Role::Centre, "Robert"));
    let signee = Porte::signer(
        &classe,
        &porte.nom,
        &porte.centre,
        &porte.matin,
        &porte.apres_midi,
        &["documents-au-centre"],
        &porte.responsables,
        &awa(),
        REGLEE,
    );
    assert_eq!(signee.unwrap(), PORTE_REGLEE);
}

#[test]
fn l_identite_verifiee() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    assert_eq!(Telephone::qr(&classe, &lea(), MONTRE).unwrap(), TELEPHONE_DE_LEA);
    let telephone = Telephone::lire(&classe, TELEPHONE_DE_LEA, VERIFIEE).unwrap();
    assert_eq!((telephone.cle.clone(), telephone.heure), (lea().publique(), MONTRE));
    let identite = Identite::lire(&classe, IDENTITE, &[awa().publique()]).unwrap();
    assert_eq!((identite.prenom.as_str(), identite.nom.as_str(), identite.cle), ("Léa", "Martin", lea().publique()));
    assert_eq!((identite.par, identite.quand), (awa().publique(), VERIFIEE));
    assert_eq!(Identite::signer(&classe, "Léa", "Martin", &telephone, &awa(), VERIFIEE).unwrap(), IDENTITE);
}

#[test]
fn la_demande_et_l_acceptation() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let demande = Demande::lire(&classe, DEMANDE).unwrap();
    assert_eq!((demande.membre.prenom.as_str(), demande.membre.cle.clone()), ("Léa", lea().publique()));
    assert_eq!(Demande::signer(&classe, "Léa", "Martin", &lea(), 1_763_366_100_000).unwrap(), DEMANDE);
    let acceptation = Acceptation::lire(&classe, ACCEPTATION, &[awa().publique()]).unwrap();
    assert_eq!(acceptation.membre, demande.membre);
    assert_eq!(acceptation.texte(&classe).unwrap(), ACCEPTATION);
}

#[test]
fn le_fil() {
    let fil = SecretDuFil::depuis_octets([9u8; 32]);
    assert_eq!(fil.etiquette(), ETIQUETTE_DU_FIL);
    assert_eq!(fil.dechiffrer(FIL_CHIFFRE).unwrap(), "Lundi 23, salle B12.".as_bytes());
}

#[test]
fn l_annonce_de_l_appel() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let fil = SecretDuFil::depuis_octets([9u8; 32]);
    let annonce = AnnonceDeLAppel::lire(&fil, &classe, ANNONCE_DE_L_APPEL, &[awa().publique()]).unwrap();
    assert_eq!((annonce.seance.texte(), annonce.etat, annonce.quand), (SEANCE_MATIN, EtatDeLAppel::Ouvert, 1_763_366_460_000));
    assert_eq!(annonce.texte(&fil).unwrap(), ANNONCE_DE_L_APPEL);
    let seance = classe.seance("2026-11-17", Demi::Matin).unwrap();
    let signee =
        AnnonceDeLAppel::signer(&fil, &seance, "2026-11-17", Demi::Matin, EtatDeLAppel::Ouvert, &awa(), 1_763_366_460_000).unwrap();
    assert_eq!(signee.texte(&fil).unwrap(), ANNONCE_DE_L_APPEL);
}

#[test]
fn le_prochain_cours() {
    let fil = SecretDuFil::depuis_octets([9u8; 32]);
    let prochain = ProchainCours::lire(&fil, PROCHAIN_COURS, &[awa().publique()]).unwrap();
    assert_eq!((prochain.date.as_str(), prochain.demi, prochain.quand), ("2026-11-23", Demi::Matin, 1_763_367_120_000));
    assert_eq!(prochain.texte(&fil).unwrap(), PROCHAIN_COURS);
    assert_eq!(
        ProchainCours::signer(&fil, "2026-11-23", Demi::Matin, &awa(), 1_763_367_120_000).unwrap().texte(&fil).unwrap(),
        PROCHAIN_COURS
    );
}

#[test]
fn la_passation() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let passation = Passation::lire(&classe, PASSATION).unwrap();
    assert_eq!(
        (passation.ancien.clone(), passation.nouveau.texte(), passation.quand),
        (awa().publique(), JULIEN_CLE.into(), 1_763_377_200_000)
    );
    assert_eq!(passation.nouveau, julien().publique());
    assert_eq!(Passation::signer(&classe, &awa(), &julien().publique(), 1_763_377_200_000).unwrap(), PASSATION);
}

#[test]
fn la_lettre_entre_responsables() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let lettre = EntreResponsables::lire(&classe, ENTRE_RESPONSABLES, &[awa().publique(), julien().publique()]).unwrap();
    assert_eq!((lettre.de, lettre.quand, lettre.contenu.as_str()), (awa().publique(), 1_763_368_200_000, r#"{"v":1,"t":"classe"}"#));
    assert_eq!(EntreResponsables::signer(&classe, &awa(), r#"{"v":1,"t":"classe"}"#, 1_763_368_200_000).unwrap(), ENTRE_RESPONSABLES);
}

#[test]
fn le_nom_corrige() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let correction = CorrectionDeNom::lire(&classe, NOM_CORRIGE).unwrap();
    assert_eq!((correction.cle.clone(), correction.prenom.as_str(), correction.nom.as_str()), (lea().publique(), "Léa", "Martin-Dupont"));
    assert_eq!(correction.quand, 1_763_539_200_000);
    assert_eq!(CorrectionDeNom::signer(&classe, &lea(), "Léa", "Martin-Dupont", 1_763_539_200_000).unwrap(), NOM_CORRIGE);
}

#[test]
fn les_secrets_gardes() {
    let code = CodeDeClasse::lire(CODE).unwrap();
    assert_eq!(code.secrets().texte(&code), SECRETS_GARDES);
    let relus = SecretsDeClasse::lire(&code, SECRETS_GARDES).unwrap();
    assert_eq!(relus.etiquette(), ETIQUETTE);
    assert_eq!(relus.seance("2026-11-17", Demi::Matin).unwrap().texte(), SEANCE_MATIN);
}

/// Calculés par un autre programme : la bibliothèque BIP-39 de Node, son HKDF, ses courbes et son AES.
#[test]
fn la_phrase_de_secours_et_le_coffre() {
    let phrase = Phrase::lire("AAECAwQFBgcICQoLDA0ODw").unwrap();
    // abaisser agréable inductif agréable éligible achat bolide boucle amateur exister dérober bloquer
    let mots = [0, 64, 1030, 64, 643, 28, 257, 266, 88, 771, 540, 251];
    assert_eq!(phrase.mots(), mots);
    assert_eq!(Phrase::depuis_mots(&mots).unwrap(), phrase);
    let cles = phrase.cles().unwrap();
    assert_eq!(cles.publique().texte(), "BE-ucssUDmYbJF4foIwKfB8yCOqqAzaKZKiIiSB72tXySmIJGETzcR2gVX5KTWm09xjk6qqX_FHEgytkjPiBWvA");
    assert_eq!(cles.boite().texte(), "BKSsO15VbbRbgt7HPN3hutgiP5BxGkkZyf4pA3FQVJPbmsutEA4rdZX5Pa2iHXwvjAqxP-qLMeWhhaguy-YhZm4");
    let coffre = phrase.coffre().unwrap();
    assert_eq!(coffre.auteur(), "1d606d1982fa878a25393b6dc56cec8f01d9d0f8528e9ab3f5e5e208eac5a3d5");
    assert_eq!(coffre.etiquette("moi"), "opl-coffre-b3d2773a58cc992e3b619294fdf5b066");
    assert_eq!(coffre.etiquette("rj4kp7mx2dw8qhn"), "opl-coffre-758e2e6640d54a2b3942a4040b2a0acc");
    let morceau = include_str!("vecteurs/coffre-chiffre-v1.txt").trim();
    assert_eq!(coffre.ouvrir(morceau).unwrap(), b"{\"v\":1,\"t\":\"moi\"}");
}

/// Calculés par le même autre programme.
#[test]
fn le_fil_de_ses_appareils_et_la_liaison() {
    assert_eq!(awa().fil().texte(), "HEduU78sixX1UwtoV0-rCJHOhBGI4_kwJ6nXCtocp-8");
    assert_eq!(awa().fil().etiquette(), "opl-fil-b3c096e11cc47fba1b5def6b1104176c");
    let (alea, defi) = ("AQEBAQEBAQEBAQEBAQEBAQ", "AgICAgICAgICAgICAgICAg");
    assert_eq!(engagement(&awa().boite(), alea).unwrap(), "oWtxmut7WOQvBGyytLABUWx1llfEXilINhbsxYwHSNI");
    assert_eq!(nombre_de_liaison(&awa().boite(), alea, defi).unwrap(), "2909");
    // Quatre chiffres, même quand le nombre commence par zéro.
    assert_eq!(nombre_de_liaison(&awa().boite(), alea, "CgoKCgoKCgoKCgoKCgoKCg").unwrap(), "0771");
}

#[test]
fn les_signatures_deja_verifiees() {
    // Cette liste tient pour bonne une signature qui ne va pas avec ce texte : quand elle passe, c'est la liste qui
    // a répondu.
    let (texte, signature) = (b"mardi matin", awa().signer(b"mardi soir"));
    let sel: Vec<u8> = (0..16).collect();
    let empreinte = Sha256::digest([&sel, signature.octets().as_slice(), &awa().publique().octets(), texte].concat());
    assert_eq!(VERIFIEES, format!("opn-link·verifiees·v1\n{}", URL_SAFE_NO_PAD.encode([&sel, &empreinte[..16]].concat())));

    assert_eq!(awa().publique().verifier(texte, &signature), Err(Erreur::SignatureInvalide));
    reprendre_les_verifiees(VERIFIEES);
    assert_eq!(awa().publique().verifier(texte, &signature), Ok(()));
}

#[test]
fn l_annonce_de_la_classe() {
    let fil = SecretDuFil::depuis_octets([9u8; 32]);
    let annonce = AnnonceDeLaClasse::lire(&fil, ANNONCE_DE_LA_CLASSE, &[awa().publique()]).unwrap();
    assert_eq!(
        (annonce.id.as_str(), annonce.auteur.clone(), annonce.creee, annonce.quand, annonce.arrivee),
        ("QkJCQkJCQkJCQkJCQkJCQg", awa().publique(), ECRITE, ECRITE, ARRIVEE)
    );
    assert_eq!((annonce.etat, annonce.texte.as_str()), (EtatDeLAnnonce::Publiee, TEXTE_DE_L_ANNONCE));
    let signee = AnnonceDeLaClasse::publier(&fil, &annonce.id, ECRITE, TEXTE_DE_L_ANNONCE, None, &awa(), ECRITE, ARRIVEE).unwrap();
    assert_eq!(signee.texte(&fil).unwrap(), ANNONCE_DE_LA_CLASSE);
}

#[test]
fn l_annonce_de_la_classe_avec_un_fichier() {
    let fil = SecretDuFil::depuis_octets([9u8; 32]);
    let annonce = AnnonceDeLaClasse::lire(&fil, ANNONCE_AVEC_UN_FICHIER, &[awa().publique()]).unwrap();
    assert_eq!((annonce.id.as_str(), annonce.creee, annonce.quand), ("QkJCQkJCQkJCQkJCQkJCQg", ECRITE, MODIFIEE));
    assert_eq!(annonce.texte, TEXTE_DE_L_ANNONCE);
    let planning = annonce.joint.unwrap();
    assert_eq!((planning.nom.as_str(), planning.taille), ("planning.pdf", 57));
    let signee =
        AnnonceDeLaClasse::publier(&fil, &annonce.id, ECRITE, TEXTE_DE_L_ANNONCE, Some(&planning), &awa(), MODIFIEE, ARRIVEE).unwrap();
    assert_eq!(signee.texte(&fil).unwrap(), ANNONCE_AVEC_UN_FICHIER);
}

#[test]
fn le_message_prive() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let message = MessagePrive::lire(&classe, MESSAGE, &awa().publique(), &[lea().publique()]).unwrap();
    assert_eq!((message.de.clone(), message.pour.clone()), (lea().publique(), awa().publique()));
    assert_eq!(
        (message.quand, message.arrivee, message.annonce.as_deref()),
        (MESSAGE_ECRIT, MESSAGE_ARRIVE, Some("QkJCQkJCQkJCQkJCQkJCQg"))
    );
    assert_eq!(message.texte, TEXTE_DU_MESSAGE);
    let ecrit = MessagePrive::ecrire(
        &classe,
        &lea(),
        &awa().publique(),
        Some("QkJCQkJCQkJCQkJCQkJCQg"),
        TEXTE_DU_MESSAGE,
        MESSAGE_ECRIT,
        MESSAGE_ARRIVE,
    )
    .unwrap();
    assert_eq!(ecrit.texte(&classe).unwrap(), MESSAGE);
}

#[test]
fn la_justification_d_une_absence() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let justification = Justification::lire(&classe, JUSTIFICATION).unwrap();
    assert_eq!(
        (justification.apprenant.clone(), justification.date.as_str(), justification.demi),
        (lea().publique(), "2026-11-17", Demi::Matin)
    );
    assert_eq!((justification.motif, justification.quand, justification.justificatif), (Motif::Transport, JUSTIFIEE, None));
    assert_eq!(justification.seance.texte(), SEANCE_MATIN);
    let signee = Justification::signer(&classe, &lea(), "2026-11-17", Demi::Matin, Motif::Transport, None, JUSTIFIEE).unwrap();
    assert_eq!(signee, JUSTIFICATION);
}

#[test]
fn la_justification_avec_son_justificatif() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let lue = Justification::lire(&classe, JUSTIFICATION_AVEC_JUSTIFICATIF).unwrap();
    assert_eq!((lue.apprenant, lue.motif, lue.quand), (lea().publique(), Motif::Maladie, JUSTIFIEE));
    let certificat = lue.justificatif.unwrap();
    assert_eq!(certificat.texte(), FICHIER.lines().next().unwrap());
    let signee = Justification::signer(&classe, &lea(), "2026-11-17", Demi::Matin, Motif::Maladie, Some(&certificat), JUSTIFIEE).unwrap();
    assert_eq!(signee, JUSTIFICATION_AVEC_JUSTIFICATIF);
}

#[test]
fn le_fichier_en_morceaux() {
    let (texte, morceau) = FICHIER.trim_end().split_once('\n').unwrap();
    let fichier = Fichier::lire(texte).unwrap();
    assert_eq!((fichier.nom.as_str(), fichier.sorte.as_str(), fichier.taille), ("certificat.pdf", "application/pdf", 55));
    assert_eq!((fichier.etiquette().as_str(), fichier.empreinte().as_str()), (ETIQUETTE_DU_FICHIER, EMPREINTE_DU_FICHIER));
    let mut arrive = FichierQuiArrive::nouveau(fichier);
    assert_eq!(arrive.ajouter(morceau), Ok(0));
    assert_eq!(arrive.octets().unwrap(), CONTENU_DU_FICHIER.as_bytes());
}

#[test]
fn ce_que_lit_un_tuteur() {
    let cle = CleDuTuteur::depuis_octets(&[0x51; 32]).unwrap();
    let lien = cle.lien();
    assert_eq!((lien.texte().as_str(), lien.etiquette().as_str()), (LIEN_DU_TUTEUR, ETIQUETTE_DU_TUTEUR));
    assert_eq!(lien.dechiffrer(POUR_LE_TUTEUR_CHIFFRE).unwrap(), POUR_LE_TUTEUR.as_bytes());
    let lu = PourLeTuteur::lire(&lien, POUR_LE_TUTEUR).unwrap();
    // Le lundi 16 novembre 2026 à 8 h 01 et à 13 h 02, puis une absence le mardi matin, à l'heure de Paris.
    let case = |date: &str, demi, etat| Case { date: date.into(), demi, etat, corrections: 0 };
    let ecrit = PourLeTuteur {
        prenom: "Karim".into(),
        nom: "Benali".into(),
        classe: "CAP Mécanique 1".into(),
        centre: "Centre Exemple".into(),
        adresse: Some("contact@centre-exemple.fr".into()),
        quand: 1_794_903_180_000,
        partage: Partage::EnCours {
            depuis: "2026-11-02".into(),
            cases: vec![
                case("2026-11-16", Demi::Matin, EtatDeLaCase::Presente(1_794_812_460_000)),
                case("2026-11-16", Demi::ApresMidi, EtatDeLaCase::Presente(1_794_830_520_000)),
                case("2026-11-17", Demi::Matin, EtatDeLaCase::Absente),
            ],
        },
    };
    assert_eq!(lu, ecrit);
    assert_eq!(ecrit.signer(&cle).unwrap(), POUR_LE_TUTEUR);

    // À 18 h, une correction a noté sa présence du mardi matin.
    let mut corrige = ecrit;
    corrige.quand = 1_794_934_800_000;
    if let Partage::EnCours { cases, .. } = &mut corrige.partage {
        cases[2] = Case { etat: EtatDeLaCase::Notee, corrections: 1, ..cases[2].clone() };
    }
    assert_eq!(PourLeTuteur::lire(&lien, POUR_LE_TUTEUR_CORRIGE).unwrap(), corrige);
    assert_eq!(corrige.signer(&cle).unwrap(), POUR_LE_TUTEUR_CORRIGE);
}

#[test]
fn le_document_a_signer_et_son_retrait() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let responsables = [awa().publique(), julien().publique()];
    let d = Document::lire(&classe, DOCUMENT, &responsables).unwrap();
    assert_eq!((d.id.as_str(), d.envoi.as_str()), ("RERERERERERERERERERERA", "RUVFRUVFRUVFRUVFRUVFRQ"));
    assert_eq!((&d.par, d.quand, d.arrivee), (&awa().publique(), ENVOYE, ENVOYE));
    assert_eq!((d.pour, d.usage, d.avant.as_deref()), (Destinataires::Classe, Usage::ASigner, Some("2026-11-20")));
    assert_eq!((d.titre.as_str(), d.fichier.nom.as_str()), ("Règlement intérieur", "reglement-interieur.pdf"));
    assert_eq!(d.fichier.empreinte(), EMPREINTE_DU_REGLEMENT);
    assert_eq!(d.signer(&classe, &awa()).unwrap(), DOCUMENT);

    let retrait = Retrait::lire(&classe, RETRAIT, &responsables).unwrap();
    assert_eq!(retrait, Retrait { retire: d.id.clone(), par: julien().publique(), quand: RETIRE });
    assert_eq!(Retrait::signer(&classe, &julien(), &d.id, RETIRE).unwrap(), RETRAIT);
}

#[test]
fn le_document_reserve_au_centre() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let d = Document::lire(&classe, DOCUMENT_RESERVE, &[awa().publique(), sandrine().publique()]).unwrap();
    assert_eq!((&d.par, d.quand, d.usage, &d.avant), (&sandrine().publique(), REGLEE + 300_000, Usage::ASignerPourLeCentre, &None));
    assert_eq!(d.fichier.empreinte(), EMPREINTE_DU_REGLEMENT);
    assert_eq!(d.signer(&classe, &sandrine()).unwrap(), DOCUMENT_RESERVE);
}

#[test]
fn la_signature_d_un_document_son_recu_et_son_contreseing() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let responsables = [awa().publique()];
    let document = Document::lire(&classe, DOCUMENT, &responsables).unwrap();
    let signee = SignatureDeDocument::lire(&classe, SIGNATURE_DE_LEA, &document.id, EMPREINTE_DU_REGLEMENT).unwrap();
    assert_eq!((&signee.cle, signee.prenom.as_str(), signee.nom.as_str(), signee.quand), (&lea().publique(), "Léa", "Martin", SIGNE));
    assert_eq!((signee.trace.maniere(), signee.trace.texte().as_str()), ("dessin", DESSIN_DE_LEA));
    let trace = Trace::lire("dessin", DESSIN_DE_LEA).unwrap();
    let refaite = SignatureDeDocument::signer(&classe, &document, &lea(), "Léa", "Martin", trace, SIGNE).unwrap();
    assert_eq!(refaite, SIGNATURE_DE_LEA);

    let recu = RecuDeSignature::lire(&classe, RECU, SIGNATURE_DE_LEA, &responsables).unwrap();
    assert_eq!(recu, RecuDeSignature { par: awa().publique(), quand: RECU_A });
    assert_eq!(RecuDeSignature::signer(&classe, SIGNATURE_DE_LEA, &awa(), RECU_A).unwrap(), RECU);

    let contreseing = SignatureDeDocument::lire_contreseing(&classe, CONTRESEING, SIGNATURE_DE_LEA, &responsables).unwrap();
    assert_eq!((contreseing.cle, contreseing.nom.as_str(), contreseing.quand), (awa().publique(), "Diallo", CONTRESIGNE));
    let nom = Trace::lire("nom", "Awa Diallo").unwrap();
    assert_eq!(contreseing.trace, nom);
    let refait = SignatureDeDocument::contresigner(&classe, SIGNATURE_DE_LEA, &awa(), "Awa", "Diallo", nom, CONTRESIGNE).unwrap();
    assert_eq!(refait, CONTRESEING);
}

#[test]
fn la_demande_suivie_et_ses_reponses() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let d = DemandeSuivie::lire(&classe, DEMANDE_SUIVIE, &[awa().publique()]).unwrap();
    assert_eq!((d.id.as_str(), &d.par, d.quand, d.arrivee), ("RkZGRkZGRkZGRkZGRkZGRg", &awa().publique(), DEMANDEE, DEMANDE_ARRIVEE));
    assert_eq!((d.pour, d.avant.as_deref()), (Destinataires::Classe, Some("2026-11-20")));
    assert_eq!(d.titre, "Attestation de responsabilité civile");
    assert_eq!(d.texte.as_deref(), Some("Envoie-moi ton attestation.\nUne photo ou un PDF."));
    assert_eq!(d.signer(&classe, &awa()).unwrap(), DEMANDE_SUIVIE);

    let faite = Reponse::lire(&classe, REPONSE_FAITE).unwrap();
    assert_eq!(faite, Reponse { demande: d.id.clone(), de: lea().publique(), quand: SIGNE, texte: None, fichier: None });
    assert_eq!(Reponse::signer(&classe, &lea(), &d.id, None, None, SIGNE).unwrap(), REPONSE_FAITE);

    let reponse = Reponse::lire(&classe, REPONSE).unwrap();
    assert_eq!((&reponse.demande, &reponse.de, reponse.quand), (&d.id, &lea().publique(), JUSTIFIEE));
    assert_eq!(reponse.texte.as_deref(), Some("La voilà. Elle va jusqu’en août."));
    let fichier = reponse.fichier.as_ref().unwrap();
    assert_eq!((fichier.nom.as_str(), fichier.taille), ("attestation-rc.pdf", 61));
    let refaite = Reponse::signer(&classe, &lea(), &d.id, reponse.texte.as_deref(), Some(fichier), JUSTIFIEE).unwrap();
    assert_eq!(refaite, REPONSE);
}

#[test]
fn les_supports_de_la_documentation() {
    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let responsables = [awa().publique(), julien().publique()];
    let tp = Support::lire(&classe, SUPPORT, &responsables).unwrap();
    assert_eq!((tp.id.as_str(), &tp.par, tp.quand, tp.arrivee), ("R0dHR0dHR0dHR0dHR0dHRw", &awa().publique(), ENVOYE, ENVOYE));
    assert_eq!((tp.pour, tp.titre.as_str()), (Lecteurs::Classe, "TP 3. L’adressage IP"));
    let Contenu::Fichier(fichier) = &tp.contenu else { panic!("un fichier") };
    assert_eq!((fichier.nom.as_str(), fichier.taille), ("tp-3.pdf", 31));
    assert_eq!(tp.signer(&classe, &awa()).unwrap(), SUPPORT);

    let corrige = Support::lire(&classe, SUPPORT_EN_LIEN, &responsables).unwrap();
    assert_eq!((&corrige.par, corrige.quand, corrige.arrivee), (&julien().publique(), ECRITE, ARRIVEE));
    assert_eq!((corrige.pour, corrige.titre.as_str()), (Lecteurs::Responsables, "TP 3, le corrigé"));
    assert_eq!(corrige.contenu, Contenu::Lien("https://drive.exemple.fr/d/tp-3-corrige?usp=sharing".into()));
    assert_eq!(corrige.signer(&classe, &julien()).unwrap(), SUPPORT_EN_LIEN);
}

#[test]
fn le_suivi_de_la_recherche() {
    let nombre = |q: &str| Question::Nombre(q.into());
    let questions = [nombre("Candidatures envoyées"), nombre("Réponses reçues"), nombre("Entretiens")];
    let questionnaire = Questionnaire::des_reglages(&[QUESTIONNAIRE.into()]).unwrap();
    assert_eq!((questionnaire.recherche, questionnaire.semaines), (Recherche::Alternance, 1));
    assert_eq!((questionnaire.depuis.as_str(), &questionnaire.questions[..]), ("2026-11-16", &questions[..]));
    assert_eq!(questionnaire.reglage().unwrap(), QUESTIONNAIRE);

    let classe = CodeDeClasse::lire(CODE).unwrap().secrets();
    let relu = |p: &Point| Point::signer(&classe, &lea(), &p.periode, p.avancee, &p.reponses, p.preuve.as_ref(), p.quand).unwrap();
    let dit = |p: &Point| p.reponses.iter().map(|r| (r.question.clone(), r.reponse.clone())).collect::<Vec<_>>();
    let point = Point::lire(&classe, POINT).unwrap();
    assert_eq!((&point.de, point.periode.as_str(), point.quand), (&lea().publique(), "2026-11-16", POINT_FAIT));
    assert_eq!((point.avancee, point.preuve.is_none()), (Avancee::Avance, true));
    assert_eq!(dit(&point), questions.into_iter().zip(["4", "1", "0"].map(String::from)).collect::<Vec<_>>());
    assert_eq!(relu(&point), POINT);

    let trouve = Point::lire(&classe, POINT_TROUVE).unwrap();
    assert_eq!((trouve.periode.as_str(), trouve.quand, trouve.avancee), ("2026-12-07", TROUVE, Avancee::Trouve));
    let ecrit = |q: &str, r: &str| (Question::Texte(q.into()), String::from(r));
    let entreprise = ecrit("L’entreprise", "Atelier Exemple, à Lyon.\nJe commence en janvier.");
    assert_eq!(dit(&trouve), [(nombre("Entretiens"), "2".into()), entreprise, ecrit("Ce qui te bloque", "")]);
    let contrat = trouve.preuve.as_ref().unwrap();
    assert_eq!((contrat.nom.as_str(), contrat.taille), ("contrat.pdf", 49));
    assert_eq!(relu(&trouve), POINT_TROUVE);
}
