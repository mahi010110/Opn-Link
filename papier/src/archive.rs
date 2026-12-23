//! Ce qui fait d'un PDF une archive (PDF/A-3b, ISO 19005-3) : il dit lui-même ce qu'il est, et ses gris
//! ont une mesure, au lieu de dépendre de chaque écran et de chaque imprimante.

use crate::brut::Reference;
use crate::ecriture::Ecriture;
use crate::horloge::en_temps_universel;

/// Écrit la description et la mesure des gris. Rend ce que la racine du PDF en dit.
pub fn ecrire(e: &mut Ecriture, titre: &str, centre: &str, maintenant: u64) -> String {
    let description = e.ajouter_un_flux("/Type /Metadata /Subtype /XML", description(titre, centre, maintenant).as_bytes());
    let profil = e.ajouter_un_flux("/N 1", &profil_de_gris());
    let gris: Reference = e.ajouter(format!(
        "<< /Type /OutputIntent /S /GTS_PDFA1 /OutputConditionIdentifier (Custom) /Info (Gris, gamma 2,2) /DestOutputProfile {profil} >>"
    ));
    format!("/Lang (fr-FR) /ViewerPreferences << /DisplayDocTitle true >> /Metadata {description} /OutputIntents [{gris}]")
}

/// Ce que le fichier dit de lui-même (XMP), et sa promesse de suivre la norme.
fn description(titre: &str, centre: &str, maintenant: u64) -> String {
    let xml = |t: &str| t.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
    format!(
        "<?xpacket begin=\"\u{feff}\" id=\"W5M0MpCehiHzreSzNTczkc9d\"?>
<x:xmpmeta xmlns:x=\"adobe:ns:meta/\"><rdf:RDF xmlns:rdf=\"http://www.w3.org/1999/02/22-rdf-syntax-ns#\">
<rdf:Description rdf:about=\"\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:xmp=\"http://ns.adobe.com/xap/1.0/\" xmlns:pdfaid=\"http://www.aiim.org/pdfa/ns/id/\">
<pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance>
<dc:format>application/pdf</dc:format>
<dc:title><rdf:Alt><rdf:li xml:lang=\"x-default\">{}</rdf:li></rdf:Alt></dc:title>
<dc:creator><rdf:Seq><rdf:li>{}</rdf:li></rdf:Seq></dc:creator>
<xmp:CreatorTool>Opn-Link</xmp:CreatorTool><xmp:CreateDate>{}</xmp:CreateDate>
</rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end=\"r\"?>",
        xml(titre),
        xml(centre),
        en_temps_universel(maintenant)
    )
}

/// Un profil ICC (ICC.1:2001-04) : le gris d'un écran courant, qui suit une puissance de 2,2.
fn profil_de_gris() -> Vec<u8> {
    const TETE: usize = 128;
    /// La lumière du jour D50, à laquelle un profil ramène ses mesures.
    const BLANC: [u32; 3] = [0xf6d6, 0x1_0000, 0xd32d];
    let mots = |m: &[u32]| m.iter().flat_map(|m| m.to_be_bytes()).collect::<Vec<u8>>();
    let nom = b"Gris, gamma 2,2\0";
    let parties: [(&[u8], Vec<u8>); 4] = [
        // Le nom se dit aussi en Unicode et pour les vieux Macintosh : ces places-là restent vides.
        (b"desc", [&b"desc"[..], &mots(&[0, nom.len() as u32]), nom, &[0; 78]].concat()),
        (b"cprt", [&b"text"[..], &mots(&[0]), b"Domaine public\0"].concat()),
        (b"wtpt", [&b"XYZ "[..], &mots(&[0]), &mots(&BLANC)].concat()),
        // 2,2 sur deux octets, un pour l'entier et un pour la fraction.
        (b"kTRC", [&b"curv"[..], &mots(&[0, 1]), &[2, 0x33]].concat()),
    ];
    let mut table = mots(&[parties.len() as u32]);
    let mut contenus = Vec::new();
    for (etiquette, contenu) in &parties {
        let place = TETE + 4 + 12 * parties.len() + contenus.len();
        table.extend_from_slice(etiquette);
        table.extend(mots(&[place as u32, contenu.len() as u32]));
        contenus.extend_from_slice(contenu);
        contenus.resize(contenus.len().next_multiple_of(4), 0);
    }
    let date = [2026u16, 1, 1, 0, 0, 0].map(u16::to_be_bytes).concat();
    let mut tete = [
        &mots(&[(TETE + table.len() + contenus.len()) as u32, 0, 0x0210_0000])[..],
        b"mntrGRAYXYZ ",
        &date,
        b"acsp",
        &[0; 28],
        &mots(&BLANC),
    ]
    .concat();
    tete.resize(TETE, 0);
    [tete, table, contenus].concat()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn une_description_reste_du_xml() {
        let d = description("Présences <BTS & CAP>", "Centre \"Exemple\"", 1_794_903_245_000);
        assert!(d.contains(">Présences &lt;BTS &amp; CAP&gt;</rdf:li>") && d.contains("<xmp:CreateDate>2026-11-17T08:14:05Z<"));
        assert_eq!(d.matches('<').count(), d.matches('>').count());
    }

    #[test]
    fn chaque_partie_du_profil_est_a_sa_place() {
        let p = profil_de_gris();
        let mot = |i: usize| u32::from_be_bytes(p[i..i + 4].try_into().unwrap()) as usize;
        assert_eq!((mot(0), mot(128)), (p.len(), 4));
        for (rang, sorte) in [b"desc", b"text", b"XYZ ", b"curv"].into_iter().enumerate() {
            let (place, taille) = (mot(136 + 12 * rang), mot(140 + 12 * rang));
            assert_eq!(&p[place..place + 4], sorte);
            assert!(place % 4 == 0 && place + taille <= p.len());
        }
    }
}
