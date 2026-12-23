//! Un PDF en train de s'écrire : les objets, puis la table qui dit où ils sont.

use sha2::{Digest, Sha256};

use crate::brut::{Dictionnaire, Reference, elements};

/// Ce que suit une écriture : un PDF qui existe, dont on garde les octets, ou rien.
pub struct Suite {
    /// Où est sa dernière table des objets. Rien pour un PDF neuf.
    pub table: Option<usize>,
    /// Cette table est un flux, comme depuis PDF 1.5, et la nôtre doit l'être aussi.
    pub en_flux: bool,
    /// Ce que dit sa fin : sa racine, son identifiant, son nombre d'objets.
    pub fin: Dictionnaire,
}

pub struct Ecriture {
    octets: Vec<u8>,
    places: Vec<(Reference, usize)>,
    suivant: u32,
    suite: Suite,
}

impl Ecriture {
    /// Commence un PDF. Rend aussi sa racine, qui reste à écrire.
    pub fn neuve() -> (Self, Reference) {
        let racine = Reference { numero: 1, generation: 0 };
        let mut fin = Dictionnaire::default();
        fin.mettre("Root", racine.to_string());
        // Quatre octets qui ne sont pas du texte disent aux outils que le fichier n'en est pas un.
        let octets = b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n".to_vec();
        (Ecriture { octets, places: Vec::new(), suivant: 2, suite: Suite { table: None, en_flux: false, fin } }, racine)
    }

    /// Écrit à la suite d'un PDF. `premier` est un numéro d'objet que rien n'emploie, ni ceux d'après.
    pub fn a_la_suite(octets: &[u8], suite: Suite, premier: u32) -> Self {
        let mut octets = octets.to_vec();
        octets.push(b'\n');
        Ecriture { octets, places: Vec::new(), suivant: premier, suite }
    }

    /// Réserve un numéro d'objet, pour le citer avant de l'écrire.
    pub fn numero(&mut self) -> Reference {
        self.suivant += 1;
        Reference { numero: self.suivant - 1, generation: 0 }
    }

    pub fn poser(&mut self, r: Reference, corps: impl AsRef<[u8]>) {
        self.places.push((r, self.octets.len()));
        self.octets.extend_from_slice(format!("{} {} obj\n", r.numero, r.generation).as_bytes());
        self.octets.extend_from_slice(corps.as_ref());
        self.octets.extend_from_slice(b"\nendobj\n");
    }

    pub fn ajouter(&mut self, corps: impl AsRef<[u8]>) -> Reference {
        let r = self.numero();
        self.poser(r, corps);
        r
    }

    /// Un flux : un dictionnaire, puis des octets. `entrees` complète le dictionnaire.
    pub fn ajouter_un_flux(&mut self, entrees: &str, donnees: &[u8]) -> Reference {
        let tete = format!("<< {entrees} /Length {} >>\nstream\n", donnees.len());
        self.ajouter([tete.as_bytes(), donnees, b"\nendstream"].concat())
    }

    /// Écrit la table des objets et la fin du fichier.
    pub fn finir(mut self) -> Vec<u8> {
        let table_ici = self.octets.len();
        let mut fin = Dictionnaire::default();
        for cle in ["Root", "Info"] {
            if let Some(v) = self.suite.fin.valeur(cle) {
                fin.mettre(cle, v);
            }
        }
        if let Some(avant) = self.suite.table {
            fin.mettre("Prev", avant.to_string());
        }
        fin.mettre("ID", self.identifiant());
        let ecrit = if self.suite.en_flux { self.table_en_flux(fin) } else { self.table_en_texte(fin) };
        self.octets.extend_from_slice(&ecrit);
        self.octets.extend_from_slice(format!("\nstartxref\n{table_ici}\n%%EOF\n").as_bytes());
        self.octets
    }

    /// Le premier identifiant dit de quel fichier on vient. Le second change à chaque écriture.
    fn identifiant(&self) -> Vec<u8> {
        let empreinte: String = Sha256::digest(&self.octets)[..16].iter().map(|o| format!("{o:02X}")).collect();
        let neuf = format!("<{empreinte}>");
        let anciens = self.suite.fin.valeur("ID").and_then(elements).unwrap_or_default();
        [b"[", anciens.first().copied().unwrap_or(neuf.as_bytes()), b" ", neuf.as_bytes(), b"]"].concat()
    }

    /// Les objets rangés par numéro, en suites sans trou.
    fn rangees(&mut self) -> Vec<Vec<(Reference, usize)>> {
        self.places.sort_by_key(|(r, _)| r.numero);
        let mut rangees: Vec<Vec<(Reference, usize)>> = Vec::new();
        for place in &self.places {
            match rangees.last_mut() {
                Some(r) if r.last().is_some_and(|(d, _)| d.numero + 1 == place.0.numero) => r.push(*place),
                _ => rangees.push(vec![*place]),
            }
        }
        rangees
    }

    fn table_en_texte(&mut self, mut fin: Dictionnaire) -> Vec<u8> {
        let mut t = String::from("xref\n");
        let neuf = self.suite.table.is_none();
        for (rang, rangee) in self.rangees().into_iter().enumerate() {
            // La table d'un PDF neuf commence par l'objet zéro, toujours libre.
            if neuf && rang == 0 {
                t += &format!("0 {}\n0000000000 65535 f \n", rangee.len() + 1);
            } else {
                t += &format!("{} {}\n", rangee[0].0.numero, rangee.len());
            }
            for (r, place) in rangee {
                t += &format!("{place:010} {:05} n \n", r.generation);
            }
        }
        fin.mettre("Size", self.suivant.to_string());
        [t.as_bytes(), b"trailer\n", &fin.octets()].concat()
    }

    fn table_en_flux(&mut self, mut fin: Dictionnaire) -> Vec<u8> {
        let r = self.numero();
        self.places.push((r, self.octets.len()));
        let (mut index, mut donnees) = (String::new(), Vec::new());
        for rangee in self.rangees() {
            index += &format!("{} {} ", rangee[0].0.numero, rangee.len());
            for (r, place) in rangee {
                donnees.push(1);
                donnees.extend_from_slice(&(place as u32).to_be_bytes());
                donnees.extend_from_slice(&r.generation.to_be_bytes());
            }
        }
        fin.mettre("Type", "/XRef");
        fin.mettre("Size", self.suivant.to_string());
        fin.mettre("W", "[1 4 2]");
        fin.mettre("Index", format!("[{}]", index.trim_end()));
        fin.mettre("Length", donnees.len().to_string());
        let tete = format!("{} {} obj\n", r.numero, r.generation);
        [tete.as_bytes(), &fin.octets(), b"\nstream\n", &donnees, b"\nendstream\nendobj"].concat()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ecrit(en_flux: bool) -> Vec<u8> {
        let suite = Suite { table: Some(77), en_flux, fin: Dictionnaire::lire(b"<< /Size 9 /Root 1 0 R /XRefStm 12 >>").unwrap() };
        let mut e = Ecriture::a_la_suite(b"%PDF-1.4", suite, 9);
        e.poser(Reference { numero: 4, generation: 2 }, "(quatre)");
        assert_eq!(e.ajouter("(neuf)"), Reference { numero: 9, generation: 0 });
        e.poser(Reference { numero: 3, generation: 0 }, "(trois)");
        e.finir()
    }

    #[test]
    fn la_table_dit_ou_est_chaque_objet_et_sa_generation() {
        let t = String::from_utf8(ecrit(false)).unwrap();
        let place = |texte: &str| format!("{:010}", t.find(texte).unwrap());
        let [trois, quatre, neuf] = ["3 0 obj", "4 2 obj", "9 0 obj"].map(place);
        let table = format!("xref\n3 2\n{trois} 00000 n \n{quatre} 00002 n \n9 1\n{neuf} 00000 n \ntrailer\n");
        assert!(t.contains(&table), "{t}");
        assert!(t.contains("/Prev 77\n") && t.contains("/Size 10\n") && !t.contains("XRefStm"));
        assert!(t.ends_with(&format!("startxref\n{}\n%%EOF\n", t.find("xref\n").unwrap())));
    }

    #[test]
    fn un_pdf_neuf_n_a_rien_avant_lui() {
        let (mut e, racine) = Ecriture::neuve();
        e.ajouter("(deux)");
        e.poser(racine, "<< /Type /Catalog >>");
        let ecrit = e.finir();
        assert!(ecrit.starts_with(b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n"));
        let place = |quoi: &[u8]| ecrit.windows(quoi.len()).position(|m| m == quoi).unwrap();
        let table =
            format!("xref\n0 3\n0000000000 65535 f \n{:010} 00000 n \n{:010} 00000 n \ntrailer\n", place(b"1 0 obj"), place(b"2 0 obj"));
        let fin = String::from_utf8_lossy(&ecrit[place(b"xref\n")..]).into_owned();
        assert!(fin.starts_with(&table), "{fin}");
        assert!(fin.contains("/Root 1 0 R\n") && fin.contains("/Size 3\n") && fin.contains("/ID [<") && !fin.contains("/Prev"));
    }

    #[test]
    fn la_table_en_flux_dit_la_meme_chose() {
        let t = ecrit(true);
        let texte = String::from_utf8_lossy(&t).into_owned();
        assert!(texte.contains("/Index [3 2 9 2]\n") && texte.contains("/Size 11\n") && texte.contains("/Prev 77\n"));
        let debut = t.windows(7).rposition(|m| m == b"stream\n").unwrap();
        let debut = t[..debut].windows(8).rposition(|m| m == b"\nstream\n").unwrap() + 8;
        let ou = |quoi: &[u8]| t.windows(quoi.len()).position(|m| m == quoi).unwrap() as u32;
        let attendu: Vec<u8> = [(ou(b"3 0 obj"), 0u16), (ou(b"4 2 obj"), 2), (ou(b"9 0 obj"), 0), (ou(b"10 0 obj"), 0)]
            .iter()
            .flat_map(|(place, generation)| [&[1][..], &place.to_be_bytes(), &generation.to_be_bytes()].concat())
            .collect();
        assert_eq!(t[debut..debut + 28], attendu);
    }
}
