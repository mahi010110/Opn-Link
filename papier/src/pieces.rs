//! Les fichiers joints à un PDF : les textes qui prouvent ce qu'il montre, et la notice.

use crate::brut::{Reference, chaine};
use crate::ecriture::Ecriture;

/// Un fichier à joindre.
pub struct Piece {
    pub nom: String,
    /// Ce qu'il dit, en une phrase : c'est ce que montre un lecteur de PDF.
    pub dit: String,
    pub contenu: Vec<u8>,
}

impl Piece {
    pub fn nouvelle(nom: impl Into<String>, dit: impl Into<String>, contenu: impl Into<Vec<u8>>) -> Self {
        Piece { nom: nom.into(), dit: dit.into(), contenu: contenu.into() }
    }

    /// Le type du fichier. Les nôtres sont des textes, sauf les preuves du registre public.
    fn sorte(&self) -> &'static str {
        if self.nom.ends_with(".txt") { "text#2Fplain" } else { "application#2Foctet-stream" }
    }
}

/// « - porte.txt : la classe, le centre. », une ligne par pièce.
pub fn liste(pieces: &[Piece]) -> String {
    pieces.iter().map(|p| format!("- {} : {}.\n", p.nom, p.dit)).collect()
}

/// Écrit les pièces, et rend le nom et la fiche de chacune, dans l'ordre des noms : c'est ainsi qu'un
/// PDF les range.
pub fn poser(e: &mut Ecriture, mut pieces: Vec<Piece>) -> Vec<(String, Reference)> {
    pieces.sort_by(|a, b| a.nom.cmp(&b.nom));
    pieces
        .into_iter()
        .map(|p| {
            let entrees = format!("/Type /EmbeddedFile /Subtype /{} /Params << /Size {} >>", p.sorte(), p.contenu.len());
            let contenu = e.ajouter_un_flux(&entrees, &p.contenu);
            let fiche = e.ajouter(format!(
                "<< /Type /Filespec /F ({0}) /UF ({0}) /Desc {1} /AFRelationship /Supplement /EF << /F {contenu} /UF {contenu} >> >>",
                p.nom,
                chaine(&p.dit)
            ));
            (p.nom, fiche)
        })
        .collect()
}
