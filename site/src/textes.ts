// Les erreurs du cœur, dites avec des mots. Un code technique ne s'affiche jamais.

export function phrase(code: string, formateur = 'ton formateur'): string {
  switch (code) {
    case 'code-perime':
      return 'Ce code a changé. Regarde l’écran de la salle et retape les 6 chiffres.';
    case 'code-inconnu':
      return 'Ce code ne correspond pas. Regarde l’écran de la salle et retape les 6 chiffres.';
    case 'appel-clos':
      return `L’appel est clos. Parle à ${formateur}.`;
    case 'appareil-non-accepte':
      return `Ce téléphone ne signe pas ta présence. Parle à ${formateur}.`;
    case 'autre-seance':
      return 'Ce code est celui d’un autre appel. Regarde l’écran de ta salle.';
    case 'qr-inconnu':
      return 'Ce QR n’est pas celui d’une présence.';
    case 'autre-qr':
      return 'Ce QR n’est pas celui de l’appel. Vise l’écran de la salle.';
    case 'code-de-classe-invalide':
    case 'porte-inconnue':
      return 'Aucune classe n’a ce code. Compare-le à celui de l’écran, bloc par bloc.';
    case 'porte-ambigue':
      return 'Ce code mène à deux classes. Demande à ton formateur le lien de la classe.';
    case 'champ-invalide':
      return 'Écris-le en toutes lettres.';
    case 'fichier-trop-lourd':
      return 'Trop lourd pour partir d’ici : 1 Mo au plus. Prends-le plutôt en photo.';
    case 'fichier-illisible':
      return 'Ce fichier ne s’ouvre pas. Joins une photo ou un PDF.';
    case 'fichier-perdu':
      return 'Ce fichier n’est plus sur ton téléphone. Joins-le de nouveau.';
    case 'sans-reseau':
      return 'Pas de réseau. Je cherche la classe dès qu’il revient.';
    default:
      return `Ça n’a pas marché. Réessaie, ou montre ton écran à ${formateur}.`;
  }
}

/// Un nom ou un titre, avant de le garder. Certains claviers, et les noms de fichier d'un Mac, écrivent un
/// « é » en deux caractères : le même nom aurait deux écritures, et le PDF ne saurait pas dessiner l'accent.
export const propre = (texte: string): string => texte.normalize('NFC').trim();

/// « sans nouvelles » en tête d'une ligne : « Sans nouvelles ».
export const enTitre = (mot: string): string => mot[0].toUpperCase() + mot.slice(1);

/// Un texte tel qu'on le cherche : « Léa » se trouve en tapant « lea ».
export const sansAccents = (texte: string): string => texte.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/// « Awa, Julien et Sandrine », ou « Awa, Julien ou Sandrine »
export const enumerer = (noms: string[], avant: 'et' | 'ou' = 'et'): string => (noms.length > 1 ? `${noms.slice(0, -1).join(', ')} ${avant} ${noms[noms.length - 1]}` : noms[0]);

export const codeDe = (e: unknown): string => (e instanceof Error ? e.message : String(e));
