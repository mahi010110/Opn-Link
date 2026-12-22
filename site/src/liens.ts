// Les liens que quelqu'un écrit dans une annonce ou un message. L'écran montre l'adresse entière :
// on sait où on va avant d'y toucher.

import { esc } from './vue';

const FIN_DE_PHRASE = /[.,;:!?…'’]+$/;
// « (voir https://exemple.fr/plan). » : la ponctuation est à la phrase, pas à l'adresse. Une adresse
// garde les parenthèses qu'elle a ouvertes.
const sansPonctuation = (adresse: string): string => {
  const court = adresse.replace(FIN_DE_PHRASE, '');
  const deTrop = court.endsWith(')') && court.split(')').length > court.split('(').length;
  return deTrop ? court.slice(0, -1).replace(FIN_DE_PHRASE, '') : court;
};
const mene = (adresse: string): boolean => {
  try {
    return !!new URL(adresse).hostname;
  } catch {
    return false;
  }
};

const motAMot = (texte: string, mot: (t: string) => string, lien: (avant: string, adresse: string, apres: string) => string): string =>
  texte
    .split(/(\s+)/)
    .map((t) => {
      const debut = t.search(/https?:\/\//i);
      const adresse = debut < 0 ? '' : sansPonctuation(t.slice(debut).split(/[<>"«»]/)[0]);
      return mene(adresse) ? lien(t.slice(0, debut), adresse, t.slice(debut + adresse.length)) : mot(t);
    })
    .join('');

/// Le texte en HTML, avec ses lignes et ses liens. Le site qu'on ouvre ne sait pas d'où on vient.
export const texteHtml = (texte: string): string =>
  motAMot(
    texte,
    (t) => esc(t).replace(/\n/g, '<br>'),
    (avant, adresse, apres) => `<span class="lien">${esc(avant)}<a href="${esc(adresse)}" target="_blank" rel="noopener noreferrer">${esc(adresse)}</a>${esc(apres)}</span>`,
  );

/// Le texte pour « Écouter » : la voix épellerait une adresse.
export const texteADire = (texte: string): string => motAMot(texte, (t) => t, (avant, _, apres) => `${avant}un lien${apres}`);
