// L'identité vérifiée, des deux côtés : un responsable regarde une pièce d'identité, vise le QR que
// montre le téléphone de l'apprenant, et signe. Rien n'est gardé de la pièce.

import type { Coeur } from './coeur';
import type { IdentiteGardee } from './etat';

/// Le réglage du chef, tel que l'écrit la porte de la classe.
export const IDENTITE_A_VERIFIER = 'identite-a-verifier';

/// Ce que dit une vérification signée par l'un de ces responsables, ou rien.
export function lireIdentite(coeur: Coeur, code: string, texte: string, responsables: string[]): IdentiteGardee | undefined {
  try {
    const { cle, prenom, nom, par, quand } = coeur.lire_identite(code, texte, responsables);
    return { cle, prenom, nom, par, quand, texte };
  } catch {
    return undefined;
  }
}

/// La liste avec celle-ci, qui remplace la précédente de la même personne. Rien, si elle n'est pas plus récente.
export function garderLIdentite(liste: IdentiteGardee[] = [], i: IdentiteGardee): IdentiteGardee[] | undefined {
  const avant = liste.find((x) => x.cle === i.cle);
  return avant && avant.quand >= i.quand ? undefined : [...liste.filter((x) => x !== avant), i];
}

/// Elle vaut pour le nom qu'elle porte : un nom corrigé depuis se vérifie de nouveau.
export const memeNom = (i: IdentiteGardee, p: { prenom: string; nom: string }): boolean => i.prenom === p.prenom && i.nom === p.nom;
