//! Signe un PDF au nom de personnes inventées, pour voir le résultat dans un lecteur de PDF :
//!
//!     cargo run --example signer -- reglement.pdf signe.pdf [contresigne] [reserve] [verifiee]
//!
//! Réservé au centre, le document vient de lui, et lui seul reçoit la signature. `verifiee` : Awa a vérifié
//! l'identité de Léa.

use opn_core::*;
use opn_papier::{Horloge, Original, Preuves, document_signe};

const DESSIN: &str = "150,325;170,260;205,190;245,150;290,140;335,170;350,230;340,310;320,370;345,340;400,290;415,300;430,350;465,320;500,280;525,300;560,350 290,390;420,372;600,350;760,350";
const CELUI_DU_CENTRE: &str = "220,360;260,250;330,120;350,170;370,280;390,360 270,280;400,262 430,330;450,290;480,330;500,290;530,335;570,290;600,320;590,350;560,330;640,300;720,310 700,140";

fn main() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let [entree, sortie, suite @ ..] = &arguments[..] else {
        panic!("signer <entrée.pdf> <sortie.pdf> [contresigne] [reserve] [verifiee]")
    };
    let demande = |mot: &str| suite.iter().any(|s| s == mot);
    let pdf = std::fs::read(entree).expect("le PDF à signer");
    match Original::lire(&pdf) {
        Ok(o) => {
            println!("{entree} : {} pages, {} octets", o.nombre_de_pages(), pdf.len());
            o.cases().iter().for_each(|c| println!("  case « {} », page {}, pour {:?}", c.nom, c.page + 1, c.pour));
        }
        Err(refus) => return println!("{entree} : refusé, {}", refus.code()),
    }

    let cle = |n: u8| CleAppareil::depuis_octets(&[n; 32], &[n + 1; 32]).unwrap();
    let (awa, lea, sandrine) = (cle(0x11), cle(0x21), cle(0x41));
    let classe = CodeDeClasse::lire("RJ4KP 7MX2D W8QHN").unwrap().secrets();
    let le_17_novembre = 1_794_903_000_000;
    let responsable = |prenom: &str, nom: &str, role, cle: &CleAppareil| Responsable {
        prenom: prenom.into(),
        nom: nom.into(),
        role,
        cle: cle.publique(),
        boite: cle.boite(),
    };
    let responsables = [responsable("Awa", "Diallo", Role::Formateur, &awa), responsable("Sandrine", "Robert", Role::Centre, &sandrine)];
    let reserve = demande("reserve");
    let (reglages, usage, suit) =
        if reserve { (&["documents-au-centre"][..], Usage::ASignerPourLeCentre, &sandrine) } else { (&[][..], Usage::ASigner, &awa) };
    let porte = Porte::signer(
        &classe,
        "BTS SIO 2",
        "Centre Exemple",
        "9:00-12:30",
        "13:30-17:00",
        reglages,
        &responsables,
        &awa,
        le_17_novembre - 9,
    )
    .unwrap();
    let membre = Membre { prenom: "Léa".into(), nom: "Martin".into(), cle: lea.publique(), boite: lea.boite() };
    let acceptation = Acceptation::signer(&classe, membre, &awa, le_17_novembre - 86_400_000).unwrap().texte(&classe).unwrap();
    let document = Document {
        id: nouvel_identifiant().unwrap(),
        envoi: nouvel_identifiant().unwrap(),
        par: suit.publique(),
        quand: le_17_novembre,
        arrivee: le_17_novembre,
        pour: Destinataires::Classe,
        usage,
        avant: Some("2026-11-20".into()),
        titre: "Convention de formation".into(),
        fichier: Fichier::nouveau("convention.pdf", "application/pdf", &pdf).unwrap(),
    };
    let texte = document.signer(&classe, suit).unwrap();
    let trace = Trace::lire("dessin", DESSIN).unwrap();
    let signature = SignatureDeDocument::signer(&classe, &document, &lea, "Léa", "Martin", trace, le_17_novembre + 240_000).unwrap();
    let recu = RecuDeSignature::signer(&classe, &signature, suit, le_17_novembre + 241_000).unwrap();
    let contreseing = demande("contresigne").then(|| {
        let trace = Trace::lire("dessin", CELUI_DU_CENTRE).unwrap();
        let (prenom, nom) = if reserve { ("Sandrine", "Robert") } else { ("Awa", "Diallo") };
        SignatureDeDocument::contresigner(&classe, &signature, suit, prenom, nom, trace, le_17_novembre + 600_000).unwrap()
    });
    let identite = demande("verifiee").then(|| {
        let a_9_h_05 = le_17_novembre - 300_000;
        let telephone = Telephone::lire(&classe, &Telephone::qr(&classe, &lea, a_9_h_05).unwrap(), a_9_h_05).unwrap();
        Identite::signer(&classe, "Léa", "Martin", &telephone, &awa, a_9_h_05).unwrap()
    });
    let preuves = Preuves {
        porte: &porte,
        acceptation: &acceptation,
        identite: identite.as_deref(),
        document: &texte,
        signature: &signature,
        recu: Some(&recu),
        contreseing: contreseing.as_deref(),
    };
    // L'app demande le fuseau au navigateur. Ici, celui de Paris en hiver suffit.
    let horloge = Horloge { fuseau: &|_| (60, "heure de Paris".into()) };
    let signe = document_signe(&pdf, &classe, preuves, &lea, le_17_novembre + 700_000, horloge).expect("un document signé");
    assert!(signe.starts_with(&pdf));
    std::fs::write(sortie, &signe).unwrap();
    println!("{sortie} : {} octets, dont {} ajoutés", signe.len(), signe.len() - pdf.len());
}
