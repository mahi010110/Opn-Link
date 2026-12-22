//! Signe un PDF au nom de personnes inventées, pour voir le résultat dans un lecteur de PDF :
//!
//!     cargo run --example signer -- reglement.pdf signe.pdf [contresigne]

use opn_core::*;
use opn_papier::{Original, Preuves, document_signe};

const DESSIN: &str = "150,325;170,260;205,190;245,150;290,140;335,170;350,230;340,310;320,370;345,340;400,290;415,300;430,350;465,320;500,280;525,300;560,350 290,390;420,372;600,350;760,350";
const CELUI_DU_CENTRE: &str = "220,360;260,250;330,120;350,170;370,280;390,360 270,280;400,262 430,330;450,290;480,330;500,290;530,335;570,290;600,320;590,350;560,330;640,300;720,310 700,140";

fn main() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let [entree, sortie, suite @ ..] = &arguments[..] else { panic!("signer <entrée.pdf> <sortie.pdf> [contresigne]") };
    let pdf = std::fs::read(entree).expect("le PDF à signer");
    match Original::lire(&pdf) {
        Ok(o) => {
            println!("{entree} : {} pages, {} octets", o.nombre_de_pages(), pdf.len());
            o.cases().iter().for_each(|c| println!("  case « {} », page {}, pour {:?}", c.nom, c.page + 1, c.pour));
        }
        Err(refus) => return println!("{entree} : refusé, {}", refus.code()),
    }

    let cle = |n: u8| CleAppareil::depuis_octets(&[n; 32], &[n + 1; 32]).unwrap();
    let (awa, lea) = (cle(0x11), cle(0x21));
    let classe = CodeDeClasse::lire("RJ4KP 7MX2D W8QHN").unwrap().secrets();
    let le_17_novembre = 1_794_903_000_000;
    let chef = Responsable { prenom: "Awa".into(), nom: "Diallo".into(), role: Role::Formateur, cle: awa.publique(), boite: awa.boite() };
    let porte =
        Porte::signer(&classe, "BTS SIO 2", "Centre Exemple", "9:00-12:30", "13:30-17:00", &[chef], &awa, le_17_novembre - 9).unwrap();
    let membre = Membre { prenom: "Léa".into(), nom: "Martin".into(), cle: lea.publique(), boite: lea.boite() };
    let acceptation = Acceptation::signer(&classe, membre, &awa, le_17_novembre - 86_400_000).unwrap().texte(&classe).unwrap();
    let document = Document {
        id: nouvel_identifiant().unwrap(),
        envoi: nouvel_identifiant().unwrap(),
        par: awa.publique(),
        quand: le_17_novembre,
        arrivee: le_17_novembre,
        pour: Destinataires::Classe,
        usage: Usage::ASigner,
        avant: Some("2026-11-20".into()),
        titre: "Convention de formation".into(),
        fichier: Fichier::nouveau("convention.pdf", "application/pdf", &pdf).unwrap(),
    };
    let texte = document.signer(&classe, &awa).unwrap();
    let trace = Trace::lire("dessin", DESSIN).unwrap();
    let signature = SignatureDeDocument::signer(&classe, &document, &lea, "Léa", "Martin", trace, le_17_novembre + 240_000).unwrap();
    let recu = RecuDeSignature::signer(&classe, &signature, &awa, le_17_novembre + 241_000).unwrap();
    let contreseing = suite.first().map(|_| {
        let trace = Trace::lire("dessin", CELUI_DU_CENTRE).unwrap();
        SignatureDeDocument::contresigner(&classe, &signature, &awa, "Awa", "Diallo", trace, le_17_novembre + 600_000).unwrap()
    });
    let preuves = Preuves {
        porte: &porte,
        acceptation: &acceptation,
        document: &texte,
        signature: &signature,
        recu: Some(&recu),
        contreseing: contreseing.as_deref(),
    };
    // L'app écrit l'heure avec le navigateur. Ici, celle du 17 novembre à Paris suffit.
    let heure = |quand: u64| {
        let minutes = quand / 60_000 % 1_440 + 60;
        let jour = if quand < le_17_novembre - 80_000_000 { "lundi 16" } else { "mardi 17" };
        format!("{jour} novembre 2026 à {} h {:02}, heure de Paris", minutes / 60, minutes % 60)
    };
    let signe = document_signe(&pdf, &classe, preuves, &lea, le_17_novembre + 700_000, &heure).expect("un document signé");
    assert!(signe.starts_with(&pdf));
    std::fs::write(sortie, &signe).unwrap();
    println!("{sortie} : {} octets, dont {} ajoutés", signe.len(), signe.len() - pdf.len());
}
