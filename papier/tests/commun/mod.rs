//! Ce que partagent les tests : une classe inventée, et un PDF qu'on relit.

use std::collections::BTreeMap;
use std::sync::LazyLock;

use hayro_syntax::Pdf;
use hayro_syntax::object::{Array, Dict, Object, Stream, String as Chaine};
use opn_core::*;

/// Le mardi 17 novembre 2026, à 9 h 10 à Paris.
pub const LE_17_NOVEMBRE: u64 = 1_794_903_000_000;
pub static CLASSE: LazyLock<SecretsDeClasse> = LazyLock::new(|| CodeDeClasse::lire("RJ4KP 7MX2D W8QHN").unwrap().secrets());

/// L'heure de Paris, en hiver.
pub fn paris(_: u64) -> (i64, String) {
    (60, "heure de Paris".into())
}

pub fn cle(n: u8) -> CleAppareil {
    CleAppareil::depuis_octets(&[n; 32], &[n + 1; 32]).unwrap()
}

pub fn awa() -> CleAppareil {
    cle(0x11)
}

/// L'identité de quelqu'un, vérifiée devant son téléphone.
pub fn identite(qui: &CleAppareil, [prenom, nom]: [&str; 2], par: &CleAppareil, quand: u64) -> String {
    let telephone = Telephone::lire(&CLASSE, &Telephone::qr(&CLASSE, qui, quand).unwrap(), quand).unwrap();
    Identite::signer(&CLASSE, prenom, nom, &telephone, par, quand).unwrap()
}

/// Le PDF fabriqué, relu par la bibliothèque.
pub struct Relu(pub Pdf);

impl Relu {
    pub fn nouveau(octets: &[u8]) -> Self {
        Relu(Pdf::new(octets.to_vec()).expect("le PDF fabriqué se relit"))
    }

    pub fn catalogue(&self) -> Dict<'_> {
        self.0.xref().get(self.0.xref().root_id()).expect("un catalogue")
    }

    pub fn formulaire(&self) -> Dict<'_> {
        self.catalogue().get("AcroForm").expect("un formulaire")
    }

    pub fn annotations(&self, page: usize) -> Vec<Dict<'_>> {
        self.0.pages()[page].raw().get::<Array<'_>>("Annots").map(|a| a.iter::<Dict<'_>>().collect()).unwrap_or_default()
    }

    /// Les pièces jointes, avec leur nom dans l'arbre, dans l'ordre du fichier.
    pub fn pieces(&self) -> Vec<(Vec<u8>, String, Vec<u8>)> {
        let noms: Dict<'_> = self.catalogue().get("Names").expect("des noms");
        let arbre: Array<'_> = noms.get::<Dict<'_>>("EmbeddedFiles").unwrap().get("Names").unwrap();
        let tout: Vec<Object<'_>> = arbre.iter().collect();
        tout.chunks(2)
            .map(|deux| {
                let [Object::String(cle), Object::Dict(fiche)] = deux else { panic!("un nom puis une fiche : {deux:?}") };
                let contenu: Stream<'_> = fiche.get::<Dict<'_>>("EF").unwrap().get("F").unwrap();
                let nom = String::from_utf8(fiche.get::<Chaine<'_>>("UF").unwrap().as_bytes().to_vec()).unwrap();
                (cle.as_bytes().to_vec(), nom, contenu.decoded().unwrap().to_vec())
            })
            .collect()
    }

    /// Le texte d'une page que nous avons écrite, comme on le copierait.
    pub fn texte(&self, page: usize) -> String {
        self.morceaux(page).into_iter().map(|(_, texte)| texte).collect::<Vec<_>>().join("\n")
    }

    /// Chaque morceau de texte d'une page, et s'il est en gras.
    pub fn morceaux(&self, page: usize) -> Vec<(bool, String)> {
        let page = self.0.pages()[page].raw();
        let polices: Dict<'_> = page.get::<Dict<'_>>("Resources").unwrap().get("Font").unwrap();
        let sens = |nom: &str| -> BTreeMap<String, char> {
            let sens: Stream<'_> = polices.get::<Dict<'_>>(nom).unwrap().get("ToUnicode").unwrap();
            let texte = String::from_utf8(sens.decoded().unwrap().to_vec()).unwrap();
            let lignes = texte.lines().filter_map(|l| l.strip_prefix('<')?.strip_suffix('>')?.split_once("> <"));
            lignes
                .filter(|(g, _)| *g != "0000")
                .map(|(g, c)| (g.into(), char::from_u32(u32::from_str_radix(c, 16).unwrap()).unwrap()))
                .collect()
        };
        let sens = [sens("F0"), sens("F1")];
        let contenu: Stream<'_> = page.get("Contents").unwrap();
        let ops = String::from_utf8(contenu.decoded().unwrap().to_vec()).unwrap();
        let morceau = |l: &str| -> Option<(bool, String)> {
            let gras = l.strip_prefix("BT /F")?.starts_with('1');
            let codes = l.split_once('<')?.1.split_once('>')?.0.as_bytes();
            Some((gras, codes.chunks(4).map(|c| sens[usize::from(gras)][std::str::from_utf8(c).unwrap()]).collect()))
        };
        ops.lines().filter_map(morceau).collect()
    }
}
