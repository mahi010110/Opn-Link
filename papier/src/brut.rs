//! Les objets d'un PDF, en octets. Pour changer une clé d'un dictionnaire sans toucher au reste,
//! on découpe son texte : ce qui n'est pas changé se recopie à l'octet près.

/// L'imbrication la plus profonde qu'on accepte : un fichier piégé ne vide pas la pile.
const PROFONDEUR: usize = 64;

/// Le plus grand numéro d'objet qu'un lecteur accepte (ISO 32000-1, annexe C).
const NUMERO_AU_PLUS: u32 = 8_388_607;

fn est_blanc(o: u8) -> bool {
    matches!(o, 0 | b'\t' | b'\n' | 0x0c | b'\r' | b' ')
}

fn est_separateur(o: u8) -> bool {
    matches!(o, b'(' | b')' | b'<' | b'>' | b'[' | b']' | b'{' | b'}' | b'/' | b'%')
}

fn est_regulier(o: u8) -> bool {
    !est_blanc(o) && !est_separateur(o)
}

/// Saute les blancs et les commentaires.
pub fn passer_les_blancs(t: &[u8], mut i: usize) -> usize {
    while let Some(&o) = t.get(i) {
        if o == b'%' {
            i += t[i..].iter().take_while(|o| !matches!(o, b'\n' | b'\r')).count();
        } else if est_blanc(o) {
            i += 1;
        } else {
            break;
        }
    }
    i
}

fn fin_du_mot(t: &[u8], debut: usize) -> usize {
    debut + t[debut..].iter().take_while(|o| est_regulier(**o)).count()
}

/// Lit un nombre entier sans signe, et rend où il finit.
pub fn entier(t: &[u8], debut: usize) -> Option<(u64, usize)> {
    let fin = fin_du_mot(t, debut);
    let texte = std::str::from_utf8(&t[debut..fin]).ok()?;
    texte.bytes().all(|o| o.is_ascii_digit()).then(|| texte.parse().ok())?.map(|n| (n, fin))
}

/// Lit une référence, comme `12 0 R` : l'objet, sa génération, et où elle finit.
fn reference_a(t: &[u8], debut: usize) -> Option<(Reference, usize)> {
    let (numero, i) = entier(t, debut)?;
    let (generation, i) = entier(t, passer_les_blancs(t, i))?;
    let i = passer_les_blancs(t, i);
    let fin = fin_du_mot(t, i);
    (&t[i..fin] == b"R").then_some((Reference { numero: numero.try_into().ok()?, generation: generation.try_into().ok()? }, fin))
}

/// Un objet désigné par son numéro et sa génération.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Reference {
    pub numero: u32,
    pub generation: u16,
}

impl Reference {
    /// Le texte n'est que cette référence, et rien d'autre.
    pub fn lire(texte: &[u8]) -> Option<Self> {
        let (r, fin) = reference_a(texte, passer_les_blancs(texte, 0))?;
        (passer_les_blancs(texte, fin) == texte.len()).then_some(r)
    }
}

impl std::fmt::Display for Reference {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} {} R", self.numero, self.generation)
    }
}

/// Le plus grand numéro d'objet que cite un texte, ou zéro.
pub fn plus_haut_cite(t: &[u8]) -> u32 {
    let mots: Vec<&[u8]> = t.split(|o| !est_regulier(*o)).filter(|m| !m.is_empty()).collect();
    let numeros = mots.windows(3).filter(|m| m[2] == b"R").filter_map(|m| Some(reference_a(&m.join(&b' '), 0)?.0.numero));
    numeros.filter(|n| *n <= NUMERO_AU_PLUS).max().unwrap_or(0)
}

/// Où finit l'objet qui commence là : nombre, nom, chaîne, tableau, dictionnaire ou référence.
fn fin_de_l_objet(t: &[u8], debut: usize, profondeur: usize) -> Option<usize> {
    if profondeur > PROFONDEUR {
        return None;
    }
    match (t.get(debut)?, t.get(debut + 1)) {
        (b'/', _) => Some(fin_du_mot(t, debut + 1)),
        (b'(', _) => fin_de_la_chaine(t, debut),
        (b'[', _) => {
            let mut i = passer_les_blancs(t, debut + 1);
            while t.get(i)? != &b']' {
                i = passer_les_blancs(t, fin_de_l_objet(t, i, profondeur + 1)?);
            }
            Some(i + 1)
        }
        (b'<', Some(b'<')) => {
            let mut i = passer_les_blancs(t, debut + 2);
            while !t[i..].starts_with(b">>") {
                i = passer_les_blancs(t, fin_de_l_objet(t, i, profondeur + 1)?);
            }
            Some(i + 2)
        }
        (b'<', _) => t[debut..].iter().position(|o| *o == b'>').map(|n| debut + n + 1),
        (o, _) if est_regulier(*o) => reference_a(t, debut).map(|(_, fin)| fin).or(Some(fin_du_mot(t, debut))),
        _ => None,
    }
}

fn fin_de_la_chaine(t: &[u8], debut: usize) -> Option<usize> {
    let (mut ouvertes, mut i) = (0usize, debut);
    loop {
        match t.get(i)? {
            b'\\' => i += 1,
            b'(' => ouvertes += 1,
            b')' => ouvertes -= 1,
            _ => {}
        }
        i += 1;
        if ouvertes == 0 {
            return Some(i);
        }
    }
}

/// Un nom peut s'écrire avec des codes : `/P#61ges` vaut `/Pages`.
fn nom(ecrit: &[u8]) -> Vec<u8> {
    let (mut lu, mut i) = (Vec::with_capacity(ecrit.len()), 0);
    while i < ecrit.len() {
        let code = (ecrit[i] == b'#').then(|| ecrit.get(i + 1..i + 3)).flatten();
        match code.and_then(|c| u8::from_str_radix(std::str::from_utf8(c).ok()?, 16).ok()) {
            Some(o) => {
                lu.push(o);
                i += 3;
            }
            None => {
                lu.push(ecrit[i]);
                i += 1;
            }
        }
    }
    lu
}

/// Ce que contient un tableau, chaque élément en octets.
pub fn elements(tableau: &[u8]) -> Option<Vec<&[u8]>> {
    let mut i = passer_les_blancs(tableau, 0);
    if tableau.get(i)? != &b'[' {
        return None;
    }
    i = passer_les_blancs(tableau, i + 1);
    let mut trouves = Vec::new();
    while tableau.get(i)? != &b']' {
        let fin = fin_de_l_objet(tableau, i, 0)?;
        trouves.push(&tableau[i..fin]);
        i = passer_les_blancs(tableau, fin);
    }
    Some(trouves)
}

pub fn ecrire_le_tableau(elements: &[Vec<u8>]) -> Vec<u8> {
    [b"[".as_slice(), &elements.join(&b' '), b"]"].concat()
}

/// Un dictionnaire dont les valeurs restent en octets.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Dictionnaire(Vec<(Vec<u8>, Vec<u8>)>);

impl Dictionnaire {
    /// Lit le dictionnaire qui commence là, et rend où il finit.
    pub fn lire_a(t: &[u8], debut: usize) -> Option<(Self, usize)> {
        let mut i = passer_les_blancs(t, debut);
        if !t.get(i..)?.starts_with(b"<<") {
            return None;
        }
        i = passer_les_blancs(t, i + 2);
        let mut entrees = Vec::new();
        while !t[i..].starts_with(b">>") {
            if t.get(i)? != &b'/' {
                return None;
            }
            let fin = fin_du_mot(t, i + 1);
            let cle = t[i + 1..fin].to_vec();
            let valeur = passer_les_blancs(t, fin);
            i = fin_de_l_objet(t, valeur, 0)?;
            entrees.push((cle, t[valeur..i].to_vec()));
            i = passer_les_blancs(t, i);
        }
        Some((Dictionnaire(entrees), i + 2))
    }

    pub fn lire(texte: &[u8]) -> Option<Self> {
        Self::lire_a(texte, 0).map(|(d, _)| d)
    }

    pub fn valeur(&self, cle: &str) -> Option<&[u8]> {
        self.0.iter().find(|(c, _)| nom(c) == cle.as_bytes()).map(|(_, v)| &v[..])
    }

    pub fn reference(&self, cle: &str) -> Option<Reference> {
        self.valeur(cle).and_then(Reference::lire)
    }

    pub fn entier(&self, cle: &str) -> Option<u64> {
        let valeur = self.valeur(cle)?;
        entier(valeur, 0).filter(|(_, fin)| *fin == valeur.len()).map(|(n, _)| n)
    }

    /// Remplace la valeur d'une clé, ou l'ajoute à la fin.
    pub fn mettre(&mut self, cle: &str, valeur: impl Into<Vec<u8>>) {
        self.retirer(cle);
        self.0.push((cle.into(), valeur.into()));
    }

    pub fn retirer(&mut self, cle: &str) {
        self.0.retain(|(c, _)| nom(c) != cle.as_bytes());
    }

    pub fn octets(&self) -> Vec<u8> {
        let mut t = b"<<".to_vec();
        for (cle, valeur) in &self.0 {
            t.extend_from_slice(b"\n/");
            t.extend_from_slice(cle);
            t.push(b' ');
            t.extend_from_slice(valeur);
        }
        t.extend_from_slice(b"\n>>");
        t
    }
}

/// Un texte pour un lecteur de PDF, en UTF-16, écrit en hexadécimal : aucun caractère à échapper.
pub fn chaine(texte: &str) -> String {
    let codes: String = texte.encode_utf16().map(|u| format!("{u:04X}")).collect();
    format!("<FEFF{codes}>")
}

#[cfg(test)]
mod tests {
    use super::*;

    const PAGE: &[u8] = b"<< /Type /Page % une page\n /Kids[3 0 R 4 0 R]/Titre (un \\) deux (trois))\r\n /B <48 65> /N -1.50 /V true/Q 12 /D << /E << /F [ (]) ] >> >> /P 7 1 R>>";

    #[test]
    fn un_dictionnaire_se_decoupe_sans_rien_perdre() {
        let d = Dictionnaire::lire(PAGE).unwrap();
        let v = |cle: &str| d.valeur(cle).map(|v| std::str::from_utf8(v).unwrap());
        assert_eq!(v("Type"), Some("/Page"));
        assert_eq!(v("Kids"), Some("[3 0 R 4 0 R]"));
        assert_eq!(v("Titre"), Some("(un \\) deux (trois))"));
        assert_eq!((v("B"), v("N"), v("V")), (Some("<48 65>"), Some("-1.50"), Some("true")));
        assert_eq!(v("D"), Some("<< /E << /F [ (]) ] >> >>"));
        assert_eq!((d.entier("Q"), d.entier("N"), d.entier("P")), (Some(12), None, None));
        assert_eq!(d.reference("P"), Some(Reference { numero: 7, generation: 1 }));
        assert_eq!((d.reference("Q"), v("Absent")), (None, None));
        assert_eq!(Dictionnaire::lire(&d.octets()), Some(d));
    }

    #[test]
    fn changer_une_cle_laisse_les_autres() {
        let mut d = Dictionnaire::lire(b"<</A 1/P#61ges 2 0 R/C(x)>>").unwrap();
        assert_eq!(d.reference("Pages"), Some(Reference { numero: 2, generation: 0 }));
        d.mettre("Pages", "9 0 R");
        d.mettre("Neuve", "[1]");
        d.retirer("A");
        assert_eq!(d.octets(), b"<<\n/C (x)\n/Pages 9 0 R\n/Neuve [1]\n>>");
    }

    #[test]
    fn un_tableau_donne_ses_elements() {
        let e = elements(b" [ 1 0 R 12 0 << /A [2] >> (a b)/N 3 0 R]").unwrap();
        assert_eq!(e, [&b"1 0 R"[..], b"12", b"0", b"<< /A [2] >>", b"(a b)", b"/N", b"3 0 R"]);
        assert_eq!(elements(b"[]"), Some(vec![]));
    }

    #[test]
    fn un_objet_mal_ferme_ou_trop_imbrique_ne_se_lit_pas() {
        for faux in [&b"<< /A 1"[..], b"<< /A (x >>", b"<< /A [1 >>", b"<< 1 /A >>", b"<< /A >>", b"[1]", b""] {
            assert_eq!(Dictionnaire::lire(faux), None, "{}", String::from_utf8_lossy(faux));
        }
        assert_eq!(elements(b"[1 2"), None);
        let puits = [vec![b'['; 10_000], vec![b']'; 10_000]].concat();
        assert_eq!(elements(&puits), None);
    }

    #[test]
    fn le_plus_haut_numero_cite_se_trouve_partout() {
        assert_eq!(plus_haut_cite(b"<< /A 3 0 R /B [12 0 R 7 0 R]/C<</D 4 0 R>> /E 40 /F 99 0 >>"), 12);
        assert_eq!(plus_haut_cite(b"<< /A 9999999999 0 R /B 8388608 0 R /C (R) >>"), 0);
    }

    #[test]
    fn une_chaine_garde_ses_accents() {
        assert_eq!(chaine("Léa"), "<FEFF004C00E90061>");
    }
}
