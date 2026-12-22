//! Le sceau d'un PDF, au format PAdES : un lecteur de PDF montre que rien n'a changé depuis qu'un
//! appareil l'a posé. Il se fait avec la clé de l'appareil, et un certificat qu'elle signe elle-même.

use opn_core::{CleAppareil, ClePublique, Signature};
use sha2::{Digest, Sha256};

use crate::brut::{Reference, chaine};
use crate::ecriture::Ecriture;

/// De quoi loger la signature et son certificat, en octets. Elle en fait moins de mille.
const PLACE: usize = 2_048;
const PLAGE: &str = "[0 0000000000 0000000000 0000000000]";
/// Ce qu'un certificat permet comme longueur de nom.
const NOM_AU_PLUS: usize = 64;

const SHA256: &[u8] = &[0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01];
const ECDSA_SHA256: &[u8] = &[0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02];
const CLE_EC: &[u8] = &[0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01];
const P256: &[u8] = &[0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07];
const NOM_COMMUN: &[u8] = &[0x55, 0x04, 0x03];
const ORGANISATION: &[u8] = &[0x55, 0x04, 0x0a];
const EMPLOI_DE_LA_CLE: &[u8] = &[0x55, 0x1d, 0x0f];
const DONNEES: &[u8] = &[0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x01];
const DONNEES_SIGNEES: &[u8] = &[0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x02];
const SORTE_DU_CONTENU: &[u8] = &[0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x09, 0x03];
const EMPREINTE_DU_CONTENU: &[u8] = &[0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x09, 0x04];
const CERTIFICAT_DU_SIGNATAIRE: &[u8] = &[0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x09, 0x10, 0x02, 0x2f];

const ENTIER: u8 = 0x02;
const BITS: u8 = 0x03;
const OCTETS: u8 = 0x04;
const IDENTIFIANT: u8 = 0x06;
const TEXTE: u8 = 0x0c;
const DATE: u8 = 0x17;
const DATE_LONGUE: u8 = 0x18;
const SUITE: u8 = 0x30;
const ENSEMBLE: u8 = 0x31;
/// Une étiquette propre à la structure qui la porte : `[0]`, `[3]`.
const PROPRE: u8 = 0xa0;

/// Un élément DER : sa balise, sa longueur, ce qu'il contient.
fn der(balise: u8, parties: &[&[u8]]) -> Vec<u8> {
    let contenu = parties.concat();
    let mut t = vec![balise];
    match contenu.len() {
        l @ 0..=0x7f => t.push(l as u8),
        l @ 0x80..=0xff => t.extend([0x81, l as u8]),
        l => t.extend([0x82, (l >> 8) as u8, l as u8]),
    }
    t.extend(contenu);
    t
}

/// Un entier positif : sans zéro de trop devant, et un zéro quand le premier bit le dirait négatif.
fn entier(octets: &[u8]) -> Vec<u8> {
    let debut = octets.iter().position(|o| *o != 0).unwrap_or(octets.len() - 1);
    let utile = &octets[debut..];
    if utile[0] >= 0x80 { der(ENTIER, &[&[0], utile]) } else { der(ENTIER, &[utile]) }
}

fn algorithme(identifiant: &[u8]) -> Vec<u8> {
    der(SUITE, &[&der(IDENTIFIANT, &[identifiant])])
}

fn signature_der(signature: &Signature) -> Vec<u8> {
    let (r, s) = signature.octets().split_at(32);
    der(SUITE, &[&entier(r), &entier(s)])
}

/// Au nom de qui le sceau est posé.
pub struct Titulaire<'a> {
    pub nom: &'a str,
    pub centre: &'a str,
}

/// Le numéro d'un certificat, tiré de sa clé : le même appareil a toujours le même certificat.
fn numero(cle: &ClePublique) -> Vec<u8> {
    let mut n = Sha256::digest(cle.octets())[..16].to_vec();
    n[0] = n[0] & 0x7f | 0x40;
    entier(&n)
}

fn nom_du_titulaire(t: &Titulaire<'_>) -> Vec<u8> {
    let partie = |identifiant: &[u8], valeur: &str| {
        let court: String = valeur.chars().take(NOM_AU_PLUS).collect();
        der(ENSEMBLE, &[&der(SUITE, &[&der(IDENTIFIANT, &[identifiant]), &der(TEXTE, &[court.as_bytes()])])])
    };
    der(SUITE, &[&partie(ORGANISATION, t.centre), &partie(NOM_COMMUN, t.nom)])
}

/// Le certificat d'un appareil, signé par lui-même. Personne d'autre ne s'en porte garant : ce sont
/// les textes joints au PDF qui disent à qui est la clé.
fn certificat(appareil: &CleAppareil, titulaire: &Titulaire<'_>) -> Vec<u8> {
    let cle = appareil.publique();
    let nom = nom_du_titulaire(titulaire);
    // Signer, et engager sa signature.
    let emploi = der(SUITE, &[&der(IDENTIFIANT, &[EMPLOI_DE_LA_CLE]), &[0x01, 0x01, 0xff], &der(OCTETS, &[&der(BITS, &[&[6, 0xc0]])])]);
    let a_signer = der(
        SUITE,
        &[
            &der(PROPRE, &[&entier(&[2])]),
            &numero(&cle),
            &algorithme(ECDSA_SHA256),
            &nom,
            // La fin est la date que la norme donne aux certificats qui n'en ont pas.
            &der(SUITE, &[&der(DATE, &[b"260101000000Z"]), &der(DATE_LONGUE, &[b"99991231235959Z"])]),
            &nom,
            &der(SUITE, &[&der(SUITE, &[&der(IDENTIFIANT, &[CLE_EC]), &der(IDENTIFIANT, &[P256])]), &der(BITS, &[&[0], &cle.octets()])]),
            &der(PROPRE + 3, &[&der(SUITE, &[&emploi])]),
        ],
    );
    let signature = signature_der(&appareil.signer(&a_signer));
    der(SUITE, &[&a_signer, &algorithme(ECDSA_SHA256), &der(BITS, &[&[0], &signature])])
}

/// La signature d'une empreinte, dans l'enveloppe qu'attend un lecteur de PDF (CMS, CAdES).
fn enveloppe(empreinte: &[u8], appareil: &CleAppareil, titulaire: &Titulaire<'_>) -> Vec<u8> {
    let certificat = certificat(appareil, titulaire);
    let attribut = |identifiant: &[u8], valeur: Vec<u8>| der(SUITE, &[&der(IDENTIFIANT, &[identifiant]), &der(ENSEMBLE, &[&valeur])]);
    let mut attributs = [
        attribut(SORTE_DU_CONTENU, der(IDENTIFIANT, &[DONNEES])),
        attribut(EMPREINTE_DU_CONTENU, der(OCTETS, &[empreinte])),
        attribut(CERTIFICAT_DU_SIGNATAIRE, der(SUITE, &[&der(SUITE, &[&der(SUITE, &[&der(OCTETS, &[&Sha256::digest(&certificat)])])])])),
    ];
    // DER range les éléments d'un ensemble par ordre d'octets.
    attributs.sort();
    let attributs = attributs.concat();
    let signature = signature_der(&appareil.signer(&der(ENSEMBLE, &[&attributs])));
    let signataire = der(
        SUITE,
        &[
            &entier(&[1]),
            &der(SUITE, &[&nom_du_titulaire(titulaire), &numero(&appareil.publique())]),
            &algorithme(SHA256),
            &der(PROPRE, &[&attributs]),
            &algorithme(ECDSA_SHA256),
            &der(OCTETS, &[&signature]),
        ],
    );
    let contenu = der(
        SUITE,
        &[
            &entier(&[1]),
            &der(ENSEMBLE, &[&algorithme(SHA256)]),
            &algorithme(DONNEES),
            &der(PROPRE, &[&certificat]),
            &der(ENSEMBLE, &[&signataire]),
        ],
    );
    der(SUITE, &[&der(IDENTIFIANT, &[DONNEES_SIGNEES]), &der(PROPRE, &[&contenu])])
}

/// La date d'un PDF, en temps universel.
fn date_du_pdf(quand: u64) -> String {
    let (jours, secondes) = ((quand / 86_400_000) as i64, quand / 1000 % 86_400);
    // Du nombre de jours depuis 1970 à la date, sans table ni boucle (Howard Hinnant, « civil_from_days »).
    let z = jours + 719_468;
    let ere = z.div_euclid(146_097);
    let jour_de_l_ere = z.rem_euclid(146_097);
    let an = (jour_de_l_ere - jour_de_l_ere / 1_460 + jour_de_l_ere / 36_524 - jour_de_l_ere / 146_096) / 365;
    let jour_de_l_an = jour_de_l_ere - (365 * an + an / 4 - an / 100);
    let m = (5 * jour_de_l_an + 2) / 153;
    let (jour, mois) = (jour_de_l_an - (153 * m + 2) / 5 + 1, if m < 10 { m + 3 } else { m - 9 });
    let annee = an + ere * 400 + i64::from(mois <= 2);
    format!("D:{annee:04}{mois:02}{jour:02}{:02}{:02}{:02}Z", secondes / 3600, secondes / 60 % 60, secondes % 60)
}

/// Pose la case du sceau, encore vide, sur une page. Rend le champ, à citer dans le formulaire.
pub fn poser_la_case(e: &mut Ecriture, champ: Reference, page: Reference, titulaire: &Titulaire<'_>, raison: &str, quand: u64) {
    let signature = e.ajouter(format!(
        "<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /ETSI.CAdES.detached /Name {} /Reason {} /M ({}) /ByteRange {PLAGE} /Contents <{}> >>",
        chaine(titulaire.nom),
        chaine(raison),
        date_du_pdf(quand),
        "0".repeat(2 * PLACE)
    ));
    // Invisible, imprimable et verrouillée. Son nom porte son numéro : un fichier scellé deux fois n'a
    // pas deux champs du même nom.
    e.poser(
        champ,
        format!(
            "<< /Type /Annot /Subtype /Widget /FT /Sig /T {} /F 132 /Rect [0 0 0 0] /P {page} /V {signature} >>",
            chaine(&format!("Sceau Opn-Link {}", champ.numero))
        ),
    );
}

/// Signe tout le fichier, sauf la place de la signature, et l'y écrit.
pub fn sceller(mut octets: Vec<u8>, appareil: &CleAppareil, titulaire: &Titulaire<'_>) -> Vec<u8> {
    let vide = format!("/ByteRange {PLAGE} /Contents <");
    let debut = octets.windows(vide.len()).rposition(|m| m == vide.as_bytes()).expect("la case vient d'être posée");
    let avant = debut + vide.len() - 1;
    let apres = avant + 2 * PLACE + 2;
    let plage = format!("[0 {avant:010} {apres:010} {:010}]", octets.len() - apres);
    let ou = debut + "/ByteRange ".len();
    octets[ou..ou + plage.len()].copy_from_slice(plage.as_bytes());
    let mut empreinte = Sha256::new();
    empreinte.update(&octets[..avant]);
    empreinte.update(&octets[apres..]);
    let enveloppe: String = enveloppe(&empreinte.finalize(), appareil, titulaire).iter().map(|o| format!("{o:02X}")).collect();
    octets[avant + 1..avant + 1 + enveloppe.len()].copy_from_slice(enveloppe.as_bytes());
    octets
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_entier_garde_son_signe_et_perd_ses_zeros() {
        assert_eq!(entier(&[0, 0, 5]), [2, 1, 5]);
        assert_eq!(entier(&[0x80]), [2, 2, 0, 0x80]);
        assert_eq!(entier(&[0, 0]), [2, 1, 0]);
    }

    #[test]
    fn une_longueur_s_ecrit_sur_un_deux_ou_trois_octets() {
        assert_eq!(der(OCTETS, &[&[7; 127]])[..3], [4, 127, 7]);
        assert_eq!(der(OCTETS, &[&[7; 128]])[..4], [4, 0x81, 128, 7]);
        assert_eq!(der(OCTETS, &[&[7; 300]])[..5], [4, 0x82, 1, 44, 7]);
    }

    #[test]
    fn la_date_suit_le_calendrier() {
        assert_eq!(date_du_pdf(0), "D:19700101000000Z");
        assert_eq!(date_du_pdf(1_794_903_240_000), "D:20261117081400Z");
        assert_eq!(date_du_pdf(1_709_251_199_000), "D:20240229235959Z");
        assert_eq!(date_du_pdf(1_709_251_200_000), "D:20240301000000Z");
    }
}
