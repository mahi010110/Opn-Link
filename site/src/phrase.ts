// Les douze mots de la phrase de secours, montrés ou tapés. Leur liste ne se charge qu'avec un écran qui en a
// besoin. Le format est dans docs/contrat.md, « La phrase de secours ».

import { wordlist } from '@scure/bip39/wordlists/french.js';
import type { Coeur, Phrase } from './coeur';
import { sansAccents } from './textes';
import { esc } from './vue';

export const COMBIEN = 12;
// La liste écrit ses accents à part, en deux caractères.
const LISTE = wordlist.map((mot) => mot.normalize('NFC'));
const SANS_ACCENTS = LISTE.map(sansAccents);

export const motsDe = (phrase: Phrase): string[] => [...phrase.mots()].map((rang) => LISTE[rang]);

/// Le rang d'un mot dans la liste, ou -1. Deux mots n'ont jamais les mêmes quatre premières lettres : elles
/// suffisent.
function rangDe(mot: string): number {
  const entier = SANS_ACCENTS.indexOf(mot);
  return entier >= 0 || mot.length < 4 ? entier : SANS_ACCENTS.findIndex((m) => m.startsWith(mot));
}

/// Ce qui est tapé : combien de mots, la phrase quand elle est bonne, ou ce qui ne va pas, en HTML.
export interface Lue {
  combien: number;
  phrase?: Phrase;
  erreur?: string;
}

/// Les chiffres et la ponctuation ne comptent pas : on peut recopier « 1. abaisser, 2. agréable ». Le mot
/// qu'on est en train de taper ne se juge qu'une fois `fini`, sauf si aucun mot ne commence comme lui.
export function lireLesMots(coeur: Coeur, texte: string, fini: boolean): Lue {
  const mots = texte.normalize('NFC').match(/\p{L}+/gu) ?? [];
  const combien = mots.length;
  const nus = mots.map(sansAccents);
  const rangs = nus.map(rangDe);
  const enCours = !fini && /\p{L}$/u.test(texte) && SANS_ACCENTS.some((m) => m.startsWith(nus[combien - 1])) ? combien - 1 : -1;
  const inconnu = rangs.findIndex((rang, n) => rang < 0 && n !== enCours);
  if (inconnu >= 0) return { combien, erreur: `Le ${inconnu + 1}<sup>${inconnu ? 'e' : 'er'}</sup> mot, « ${esc(mots[inconnu])} », n’est pas dans la liste. Corrige-le.` };
  if (combien > COMBIEN) return { combien, erreur: `Il y a ${combien} mots, et la phrase en a ${COMBIEN}. Enlève ce qui est en trop.` };
  if (combien < COMBIEN || rangs.includes(-1)) return { combien };
  try {
    return { combien, phrase: coeur.Phrase.depuis_mots(new Uint16Array(rangs)) };
  } catch {
    return { combien, erreur: `Ces ${COMBIEN} mots ne vont pas ensemble. Compare-les à ton papier, dans l’ordre.` };
  }
}
