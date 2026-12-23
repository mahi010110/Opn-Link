//! Les textes joints aux feuilles, et de quoi les vérifier sans Opn-Link.

use opn_core::Porte;

use super::Lue;
use super::identites::Verifiees;
use crate::feuillet::Feuillet;
use crate::pieces::{self, Piece};
use crate::signe::nom_du_responsable;

const VERIFIER: &str = include_str!("../verifier-feuille.py");

/// La fin du fichier : les identités vérifiées, s'il y a lieu, puis comment tout vérifier.
pub(super) fn conclure(f: &mut Feuillet<'_>, identites: &[String]) {
    if !identites.is_empty() {
        f.bloc("Identités vérifiées", identites);
    }
    let texte = "Le journal de chaque appel, avec toutes ses signatures, la porte de la classe et les preuves du registre public sont joints à ce PDF. La pièce jointe «\u{a0}verifier.txt\u{a0}» dit comment les vérifier sans Opn-Link. Le registre ne connaît que l'empreinte d'une feuille\u{a0}: il prouve qu'elle existait à la date du bloc, et qu'elle n'a pas changé depuis.";
    f.bloc("Comment vérifier", &[texte.to_string()]);
}

pub(super) fn toutes(lues: &[Lue<'_>], identites: Option<&Verifiees<'_>>) -> Vec<Piece> {
    let mut jointes: Vec<Piece> = Vec::new();
    let identites = identites.map(|i| (i, i.textes())).filter(|(_, textes)| !textes.is_empty());
    let mut portes: Vec<&Porte> = lues.iter().map(|l| &l.porte).chain(identites.iter().map(|(i, _)| &i.porte)).collect();
    portes.sort_by_key(|p| p.quand);
    portes.dedup_by_key(|p| &p.texte);
    for (rang, porte) in portes.into_iter().enumerate() {
        let chef = nom_du_responsable(porte, &porte.chef().cle);
        let dit = format!("La classe, le centre, les horaires et la clé de chaque responsable, signés par {chef}");
        jointes.push(Piece::nouvelle(format!("porte-{}.txt", rang + 1), dit, porte.texte.as_str()));
    }
    for lue in lues {
        let (date, demi) = (lue.feuille.date(), lue.feuille.demi().texte());
        // Deux groupes peuvent avoir tenu l'appel la même demi-journée.
        let base = (1..)
            .map(|n| if n == 1 { format!("{date}-{demi}") } else { format!("{date}-{demi}-{n}") })
            .find(|base| jointes.iter().all(|p| p.nom != format!("{base}.txt")))
            .unwrap_or_default();
        let dit = format!("Le journal de l'appel du {}, tenu par {}", lue.moment(), lue.formateur());
        jointes.push(Piece::nouvelle(format!("{base}.txt"), dit, lue.feuille.journal()));
        for (rang, depot) in lue.depots.iter().enumerate() {
            let dit = format!("La preuve du registre public pour ce journal, jusqu'à la ligne {}", depot.ligne);
            jointes.push(Piece::nouvelle(format!("{base}.{}.ots", rang + 1), dit, depot.preuve.octets()));
        }
    }
    if let Some((_, textes)) = &identites {
        let dit = "Les identités vérifiées, chacune signée par le téléphone de la personne et par un responsable";
        jointes.push(Piece::nouvelle("identites.txt", dit, textes.join("\n\n")));
    }
    let notice = notice(&pieces::liste(&jointes), if identites.is_some() { LES_IDENTITES } else { "" });
    jointes.push(Piece::nouvelle("verifier.txt", "Comment vérifier ces feuilles", notice));
    jointes
}

const LES_IDENTITES: &str = "Les identités vérifiées

Le fichier identites.txt a un texte par personne, séparé du suivant par une ligne
vide. Il dit, une ligne chacun : sa version, la classe, le prénom, le nom, la clé
de la personne, l'heure de son téléphone, la signature de ce téléphone, la clé du
responsable, l'heure, puis la signature du responsable sur toutes ces lignes. Le
téléphone a signé quatre lignes : « opn-link·telephone·v1 », la classe, sa clé et
son heure. Les deux heures ont deux minutes d'écart au plus. Rien n'est gardé de la
pièce d'identité.

";

fn notice(liste: &str, identites: &str) -> String {
    format!(
        "Comment vérifier ces feuilles de présence

Opn-Link a fabriqué ce PDF, et son sceau dit s'il a changé depuis : un lecteur
de PDF le vérifie tout seul. Le certificat du sceau est fait par l'appareil, et
personne d'autre ne s'en porte garant. Ce qui prouve les présences, ce sont les
textes joints.

Les textes joints

{liste}
Comment un journal est fait

D'abord sa version. Puis une ligne par événement : son numéro, son heure, sa
sorte et ses champs, séparés par des tabulations. L'empreinte d'une ligne est le
SHA-256 de la version, des 32 octets de l'empreinte d'avant (des zéros pour la
ligne 0) et du texte de la ligne. Changer une ligne change toutes les empreintes
d'après.

- ouverture : la classe, la séance, la date, la demi-journée, la clé du
  formateur, l'empreinte du secret de l'appel, puis le prénom, le nom et la clé
  de chaque personne inscrite.
- presence : par où elle est arrivée, puis ce qu'a signé l'appareil de la
  personne : la séance, le code vu dans la salle, sa fenêtre de dix secondes
  (« - » si le code a été tapé), l'heure de l'appareil, sa clé et sa signature.
- ici : la personne a signé sur l'appareil du formateur.
- retard, depart : l'heure notée par le formateur.
- cloture : le nombre de présences et d'absences, le secret de l'appel, et la
  signature du formateur sur l'empreinte de la ligne sans cette signature.
- reouverture : la clôture a été annulée, dans les trente secondes.
- correction : la personne, « present » ou « absent », son heure d'arrivée, son
  heure de départ, le motif, et la signature du formateur, faite comme celle de la
  clôture. « - » dit que l'heure est celle du cours, ou qu'il n'y a pas de motif.
  La dernière correction d'une personne remplace ce qui a été noté d'elle avant.
  Dans un journal en version 1, une correction n'a pas d'heure.

Les signatures sont en ECDSA P-256 avec SHA-256 : r puis s, 64 octets écrits en
base64url. Les heures sont des millisecondes depuis le 1er janvier 1970, en temps
universel. Le secret de l'appel redonne chaque code que la salle a vu.

{identites}Le registre public

Un fichier .ots est une preuve OpenTimestamps : la suite des calculs qui mène de
l'empreinte d'un journal à la racine d'un bloc de la chaîne Bitcoin. L'outil
« ots » la vérifie, avec l'empreinte qu'affiche le programme ci-dessous :

    ots verify -d <empreinte> <fichier.ots>

Pour tout vérifier

Enregistrez les pièces jointes dans un dossier, et le programme ci-dessous dans
le même dossier, sous le nom verifier.py. Il demande Python 3 et sa bibliothèque
« cryptography ». Lancez :

    python verifier.py

Il refait tous les calculs, et affiche ce que dit chaque journal, à comparer avec
les pages du PDF. Une lettre que la police des pages n'a pas s'y écrit « ? » : le
journal la garde.

Le programme

{VERIFIER}"
    )
}
