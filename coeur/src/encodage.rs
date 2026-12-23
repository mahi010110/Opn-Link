use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use sha2::{Digest, Sha256};

use crate::cles::{CleAppareil, Signature};
use crate::erreur::Erreur;
use crate::hasard;

pub(crate) fn b64(octets: &[u8]) -> String {
    URL_SAFE_NO_PAD.encode(octets)
}

pub(crate) fn de_b64(texte: &str) -> Result<Vec<u8>, Erreur> {
    URL_SAFE_NO_PAD.decode(texte).map_err(|_| Erreur::Encodage)
}

pub(crate) fn hex(octets: &[u8]) -> String {
    octets.iter().map(|o| format!("{o:02x}")).collect()
}

pub(crate) fn sha256(morceaux: &[&[u8]]) -> [u8; 32] {
    let mut h = Sha256::new();
    for m in morceaux {
        h.update(m);
    }
    h.finalize().into()
}

/// Le texte d'une annonce ou d'un message, en octets : il tient dans un événement des relais
/// (60 Ko), avec de la marge.
pub const TEXTE_AU_PLUS: usize = 8 * 1024;
const TITRE_AU_PLUS: usize = 200;
/// Un champ qui n'a rien à dire : un champ vide ne se signe pas.
pub(crate) const RIEN: &str = "-";

/// Ce qu'une personne écrit, sur plusieurs lignes : pas vide, et pas trop long. Il entre en
/// base64url dans un format signé.
pub(crate) fn texte_ecrit(texte: &str) -> Result<&str, Erreur> {
    if texte.trim().is_empty() || texte.len() > TEXTE_AU_PLUS {
        return Err(Erreur::ChampInvalide);
    }
    Ok(texte)
}

/// Un texte écrit qui peut manquer : en base64url dans un format signé, ou `-`.
pub(crate) fn texte_ou_rien(texte: Option<&str>) -> Result<String, Erreur> {
    texte.map_or_else(|| Ok(RIEN.into()), |t| Ok(b64(texte_ecrit(t)?.as_bytes())))
}

pub(crate) fn lire_texte_ou_rien(champ: &str) -> Result<Option<String>, Erreur> {
    if champ == RIEN {
        return Ok(None);
    }
    let texte = String::from_utf8(de_b64(champ)?).map_err(|_| Erreur::Encodage)?;
    Ok(Some(texte_ecrit(&texte)?.into()))
}

/// Un identifiant neuf, pour une annonce, un document, une demande ou un support : 16 octets tirés
/// au hasard, en base64url.
pub fn nouvel_identifiant() -> Result<String, Erreur> {
    Ok(b64(&hasard::octets::<16>()?))
}

/// Un identifiant tiré par `nouvel_identifiant`.
pub(crate) fn identifiant(id: &str) -> Result<&str, Erreur> {
    if de_b64(id).is_ok_and(|o| o.len() == 16) { Ok(id) } else { Err(Erreur::ChampInvalide) }
}

/// Un texte qui entre dans un format signé : ni saut de ligne, ni tabulation,
/// ni autre caractère de contrôle, et pas vide.
pub(crate) fn champ(texte: &str) -> Result<&str, Erreur> {
    if texte.is_empty() || texte.chars().any(char::is_control) {
        return Err(Erreur::ChampInvalide);
    }
    Ok(texte)
}

/// Le titre d'un document, d'une demande ou d'un support : 200 octets au plus. Il tient sur une ligne,
/// comme tout champ d'un texte signé.
pub(crate) fn titre(texte: &str) -> Result<&str, Erreur> {
    if texte.len() > TITRE_AU_PLUS { Err(Erreur::ChampInvalide) } else { Ok(texte) }
}

/// Une date `2026-11-23`, et rien d'autre.
pub(crate) fn date(texte: &str) -> Result<&str, Erreur> {
    let o = texte.as_bytes();
    let bonne = o.len() == 10 && o.iter().enumerate().all(|(i, c)| if i == 4 || i == 7 { *c == b'-' } else { c.is_ascii_digit() });
    if bonne { Ok(texte) } else { Err(Erreur::ChampInvalide) }
}

/// Les octets qu'on signe : une étiquette qui dit le format, puis un champ par ligne.
pub(crate) fn a_signer(format: &str, champs: &[&str]) -> Result<Vec<u8>, Erreur> {
    let mut sortie = String::from(format);
    for c in champs {
        sortie.push('\n');
        sortie.push_str(champ(c)?);
    }
    Ok(sortie.into_bytes())
}

/// Un texte signé : une étiquette de format, un champ par ligne, puis la signature en dernière
/// ligne. Ce qui est signé, c'est le texte sans sa dernière ligne.
pub(crate) fn texte_signe(format: &str, champs: &[&str], signataire: &CleAppareil) -> Result<String, Erreur> {
    let octets = a_signer(format, champs)?;
    let signature = signataire.signer(&octets);
    avec_signature(octets, &signature)
}

pub(crate) fn avec_signature(signe: Vec<u8>, signature: &Signature) -> Result<String, Erreur> {
    let mut texte = String::from_utf8(signe).map_err(|_| Erreur::Encodage)?;
    texte.push('\n');
    texte.push_str(&signature.texte());
    Ok(texte)
}

/// Relit un texte signé : ses champs, sa signature, et la partie signée, que l'appelant vérifie
/// avec la clé qu'il attend.
pub(crate) fn lire_signe<'a>(texte: &'a str, format: &str) -> Result<(Vec<&'a str>, Signature, &'a str), Erreur> {
    let (signe, signature) = texte.trim_end_matches('\n').rsplit_once('\n').ok_or(Erreur::Encodage)?;
    let mut lignes = signe.split('\n');
    if lignes.next() != Some(format) {
        return Err(Erreur::Encodage);
    }
    let champs: Vec<&str> = lignes.collect();
    for c in &champs {
        champ(c)?;
    }
    Ok((champs, Signature::lire(signature)?, signe))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::wasm_bindgen_test as test;

    #[test]
    fn un_champ_vide_ou_avec_un_caractere_de_controle_ne_se_signe_pas_et_ne_se_lit_pas() {
        let cle = CleAppareil::nouvelle().unwrap();
        let bon = texte_signe("essai", &["un", "deux"], &cle).unwrap();
        assert_eq!(lire_signe(&bon, "essai").unwrap().0, ["un", "deux"]);
        for faux in ["", "un\tdeux", "un\ndeux", "un\u{7}"] {
            assert_eq!(texte_signe("essai", &["un", faux], &cle), Err(Erreur::ChampInvalide), "{faux:?}");
        }
        // Signés par une autre app, qui n'a pas vérifié ses champs.
        for faux in ["", "un\tdeux", "un\u{7}"] {
            let signe = format!("essai\nun\n{faux}").into_bytes();
            let signature = cle.signer(&signe);
            let texte = avec_signature(signe, &signature).unwrap();
            assert_eq!(lire_signe(&texte, "essai").map(|_| ()), Err(Erreur::ChampInvalide), "{faux:?}");
        }
    }
}
