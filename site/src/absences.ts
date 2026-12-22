// Les absences justifiées. L'apprenant dit pourquoi il était absent : le motif part aux seuls
// responsables, signé par son appareil. Ni la classe, ni plus tard le tuteur, ne le lisent.

import type { Coeur } from './coeur';
import { type Demi, enJour } from './creneaux';
import type { JustificationGardee } from './etat';

export const MOTIFS = [
  ['maladie', 'Maladie'],
  ['transport', 'Transport'],
  ['entreprise', 'Entreprise'],
  ['autre', 'Autre raison'],
] as const;

/// « transport », « autre raison » : le motif tel qu'une phrase le dit.
export const leMotif = (motif: string): string => (MOTIFS.find(([id]) => id === motif)?.[1] ?? motif).toLowerCase();

/// « mardi 17 novembre, matin »
export const lAbsence = (date: string, demi: Demi): string =>
  `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(enJour(date))}, ${demi === 'matin' ? 'matin' : 'après-midi'}`;

/// Ce que l'app sait montrer. Le reste ne se télécharge pas : un justificatif n'est pas un programme.
const SORTES = ['image/jpeg', 'application/pdf'];

/// Relit la justification d'une absence, ou rien si l'apprenant qu'elle porte ne l'a pas signée.
export function lireJustification(coeur: Coeur, code: string, texte: string): JustificationGardee | undefined {
  try {
    const j = coeur.lire_justification(code, texte);
    const joint = j.justificatif && SORTES.includes(coeur.lire_fichier(j.justificatif).sorte) ? { justificatif: j.justificatif } : {};
    return { cle: j.apprenant, seance: j.seance, date: j.date, demi: j.demi as Demi, motif: j.motif, quand: j.quand, ...joint };
  } catch {
    return undefined;
  }
}

export type EtatDuJustificatif = 'part' | 'parti' | 'recu' | 'perdu';
// Les relais gardent un justificatif sept jours (lettres.ts).
const SEPT_JOURS_MS = 7 * 86_400_000;

/// Où en est le justificatif d'une absence chez l'apprenant : en route vers les relais, parti, reçu
/// par un responsable, ou perdu, quand les relais l'ont effacé avant.
export const etatDuJustificatif = (j: JustificationGardee, maintenant = Date.now()): EtatDuJustificatif | undefined => {
  if (!j.justificatif) return undefined;
  if (j.recu) return 'recu';
  if (j.parti === undefined) return 'part';
  return maintenant - j.parti > SEPT_JOURS_MS ? 'perdu' : 'parti';
};

/// Chez un responsable : le justificatif annoncé n'est pas là, et les relais ne l'ont plus.
export const jamaisArrive = (j: JustificationGardee, maintenant = Date.now()): boolean => !!j.justificatif && !j.arrive && maintenant - j.quand > SEPT_JOURS_MS;

/// Garde la dernière justification de chaque absence. Rend la liste à jour, ou rien si elle ne
/// change pas.
export function garderLaJustification(liste: JustificationGardee[], j: JustificationGardee): JustificationGardee[] | undefined {
  const meme = (x: JustificationGardee) => x.cle === j.cle && x.seance === j.seance;
  const avant = liste.find(meme);
  if (avant && avant.quand >= j.quand) return undefined;
  // Le même justificatif, avec un autre motif : l'apprenant sait déjà s'il est parti, ou reçu.
  const suite = avant?.justificatif && avant.justificatif === j.justificatif ? { parti: avant.parti, recu: avant.recu } : {};
  return [...liste.filter((x) => !meme(x)), { ...j, ...suite }];
}
