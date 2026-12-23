// Les appels annoncés sur le fil de la classe. Deux groupes font deux appels pour la même séance, un
// par responsable : l'annonce la plus récente de chacun compte.

import type { Coeur } from './coeur';
import type { Demi } from './creneaux';
import type { AnnonceGardee } from './etat';

export function lireUnAppel(coeur: Coeur, code: string, fil: string, texte: string, responsables: string[]): AnnonceGardee | undefined {
  try {
    const { seance, date, demi, etat, quand, par } = coeur.lire_annonce_de_l_appel(code, fil, texte, responsables);
    return { seance, date, demi: demi as Demi, etat, quand, par };
  } catch {
    return undefined; // Le fil porte autre chose, ou un responsable ne l'a pas signée.
  }
}

/// La plus récente d'abord. Rien quand on en sait déjà autant.
export function garderLAppel(gardes: AnnonceGardee[], a: AnnonceGardee): AnnonceGardee[] | undefined {
  const avant = gardes.find((x) => x.seance === a.seance && x.par === a.par);
  if (avant && avant.quand >= a.quand) return undefined;
  return [a, ...gardes.filter((x) => x !== avant)].sort((x, y) => y.quand - x.quand);
}
