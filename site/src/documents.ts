// Les documents que les responsables envoient à la classe, ou à quelques apprenants : ce que chaque
// appareil en garde. Un document ne change plus une fois envoyé : pour le corriger, un responsable
// le retire, et en envoie un autre.

import type { Coeur } from './coeur';
import { enJour } from './creneaux';
import type { DocumentGarde } from './etat';
import { dateIso, jour, poids } from './vue';

export const estUnDocument = (texte: string): boolean => /^opn-link·(document|retrait)·/.test(texte);

/// Un document, son retrait, ses signatures, leurs reçus et leurs contreseings portent son
/// identifiant en troisième ligne.
export const idDe = (texte: string): string => texte.split('\n')[2];

export const changerLe = (documents: DocumentGarde[], id: string, change: (d: DocumentGarde) => DocumentGarde): DocumentGarde[] =>
  documents.map((d) => (d.id === id ? change(d) : d));

/// Range un document ou un retrait qui arrive, du fil de la classe ou d'une lettre. Rend la liste à
/// jour, `true` si elle ne change pas, ou `false` si on ne peut pas encore en juger : on ne connaît
/// pas son auteur, ou pas le document qu'il retire. Un document qui ne regarde pas cet appareil ne
/// s'y garde pas.
export function ranger(
  coeur: Coeur,
  code: string,
  documents: DocumentGarde[],
  texte: string,
  responsables: string[],
  duFil: boolean,
  meRegarde: (d: DocumentGarde) => boolean = () => true,
): DocumentGarde[] | boolean {
  try {
    if (/^opn-link·retrait·/.test(texte)) {
      const { document } = coeur.lire_retrait(code, texte, responsables);
      const retire = documents.find((d) => d.id === document);
      if (!retire || retire.retrait) return !!retire;
      return changerLe(documents, document, (d) => ({ ...d, retrait: texte }));
    }
    const { id, envoi, par, quand, arrivee, pour_la_classe, a_signer, pour_le_centre, avant, titre, fichier } = coeur.lire_document(code, texte, responsables);
    // Toute la classe a la clé du fil : un document personnel qu'on y trouve y a été mis par un autre.
    if ((duFil && !pour_la_classe) || documents.some((d) => d.id === id)) return true;
    const pourLeCentre = pour_le_centre || undefined;
    const d: DocumentGarde = { id, envoi, par, quand, arrivee, aSigner: a_signer, pourLeCentre, avant: avant || undefined, titre, fichier, texte, pour: pour_la_classe ? undefined : [] };
    return !meRegarde(d) || [...documents, d];
  } catch {
    return false;
  }
}

/// Ce responsable suit-il ce document ? Il en reçoit alors les signatures. Réservé au centre, un
/// document ne regarde que lui.
export const leSuit = (r: { role: string }, d: { pourLeCentre?: boolean }): boolean => !d.pourLeCentre || r.role === 'centre';

/// Il est arrivé, et personne ne l'a retiré.
export const enCours = (d: DocumentGarde, maintenant = Date.now()): boolean => !d.retrait && d.arrivee <= maintenant;

/// Le plus pressé d'abord : ce qui est en retard, le dernier jour le plus proche, puis ce qui n'a pas
/// de date.
export const parUrgence = (a: DocumentGarde, b: DocumentGarde): number =>
  (a.avant ?? '9').localeCompare(b.avant ?? '9') || a.arrivee - b.arrivee || a.quand - b.quand;

/// Le dernier envoi d'abord, et ses documents dans l'ordre choisi.
export const parEnvoi = (a: DocumentGarde, b: DocumentGarde): number => (a.envoi === b.envoi ? a.quand - b.quand : b.quand - a.quand);

/// Le dernier jour compte encore.
export const enRetard = (d: DocumentGarde, maintenant = Date.now()): boolean => !!d.avant && d.avant < dateIso(maintenant);

/// « avant ven. 20 nov. », ou rien.
export const avantLe = (d: { avant?: string }): string => (d.avant ? `avant ${jour(enJour(d.avant).getTime())}` : '');

/// Ce que dit le texte d'un fichier : son nom, son type, sa taille, et de quoi le retrouver.
export interface Fichier {
  texte: string;
  nom: string;
  sorte: string;
  taille: number;
  empreinte: string;
  etiquette: string;
}
export const lireLeTexte = (coeur: Coeur, texte: string): Fichier => {
  const { nom, sorte, taille, empreinte, etiquette } = coeur.lire_fichier(texte);
  return { texte, nom, sorte, taille, empreinte, etiquette };
};
/// « PDF · 96 Ko »
export const sorteEtPoids = ({ sorte, taille }: { sorte: string; taille: number }): string => `${sorte === 'application/pdf' ? 'PDF' : 'image'} · ${poids(taille)}`;
/// L'icône d'un fichier. Celui qu'on refuse a parfois un autre type.
export const iconeDe = (sorte: string): string => (sorte === 'application/pdf' ? 'file-text' : sorte.startsWith('image/') ? 'image' : 'file');

/// Le fichier d'un document retiré ne sert plus, sauf à ceux qui l'ont signé : c'est leur preuve.
export const garde = (d: DocumentGarde): boolean => !d.retrait || !!d.signature || Object.keys(d.signatures ?? {}).length > 0;

/// Sans réseau, le site ouvre les documents de cet appareil : sa réserve garde de quoi les lire dès
/// qu'il y en a un (sw.js).
export const garderDeQuoiLire = (): void => void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage('documents'));
