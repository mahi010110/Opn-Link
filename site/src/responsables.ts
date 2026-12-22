// Qui sont les responsables d'une classe, et sous quel nom : la porte et les passations, que chaque
// appareil suit depuis le chef qu'il connaît, et les noms corrigés.

import type { Contexte } from './contexte';
import type { ClasseGardee } from './etat';

export const union = (...listes: (string[] | undefined)[]): string[] => [...new Set(listes.flatMap((l) => l ?? []))].sort();

/// Les noms corrigés, vérifiés : la correction la plus récente de chaque personne.
export function nomsAJour(ctx: Contexte, code: string, textes: string[]): string[] {
  const parCle = new Map<string, { texte: string; quand: number }>();
  for (const texte of new Set(textes)) {
    try {
      const c = ctx.coeur.lire_correction_de_nom(code, texte);
      const avant = parCle.get(c.cle);
      if (!avant || c.quand > avant.quand) parCle.set(c.cle, { texte, quand: c.quand });
    } catch {
      // Une correction que la personne n'a pas signée ne compte pas.
    }
  }
  return [...parCle.values()].map((c) => c.texte).sort();
}

/// Le nom d'une personne, corrigé si elle l'a fait, parmi des corrections déjà vérifiées.
export function nomCorrige(ctx: Contexte, code: string, noms: string[] | undefined, p: { cle: string; prenom: string; nom: string }): { prenom: string; nom: string } {
  for (const texte of noms ?? []) {
    try {
      const c = ctx.coeur.lire_correction_de_nom(code, texte);
      if (c.cle === p.cle) return { prenom: c.prenom, nom: c.nom };
    } catch {
      // Une correction illisible ne change pas le nom.
    }
  }
  return { prenom: p.prenom, nom: p.nom };
}

/// Les noms corrigés des responsables de la porte, parmi des textes venus d'ailleurs. Ceux-là
/// voyagent avec la porte, que toute la classe lit : jamais ceux des apprenants.
export function nomsDesResponsables(ctx: Contexte, code: string, porte: string, textes: string[]): string[] {
  const cles = ctx.coeur.lire_porte(code, porte).responsables.map((r) => r.cle);
  return textes.filter((texte) => {
    try {
      return cles.includes(ctx.coeur.lire_correction_de_nom(code, texte).cle);
    } catch {
      return false;
    }
  });
}

/// Les passations valables de cette classe, parmi des textes venus d'ailleurs.
export const passationsDe = (ctx: Contexte, code: string, textes: string[]): string[] =>
  textes.filter((t) => {
    try {
      ctx.coeur.lire_passation(code, t);
      return true;
    } catch {
      return false;
    }
  });

/// La porte à jour : on suit les passations depuis le chef de la porte qu'on a, et on prend la
/// porte du chef actuel parmi celles qu'on connaît.
export function porteAJour(ctx: Contexte, code: string, porte: string, textes: string[]): string {
  const chef = ctx.coeur.lire_porte(code, porte).responsables[0].cle;
  try {
    return ctx.coeur.choisir_porte(code, [porte, ...textes], chef).texte;
  } catch {
    return porte;
  }
}

/// Ce qui voyage sous l'étiquette de la classe : la porte du chef actuel, une passation, le nom
/// corrigé d'un responsable. Rend la classe à jour, ou rien si ce texte n'y change rien.
export function suivreLaClasse(ctx: Contexte, classe: ClasseGardee, texte: string): ClasseGardee | undefined {
  const passations = union(classe.passations, passationsDe(ctx, classe.code, [texte]));
  const porte = porteAJour(ctx, classe.code, classe.porte, [texte, ...passations]);
  const noms = nomsAJour(ctx, classe.code, [...(classe.noms ?? []), ...nomsDesResponsables(ctx, classe.code, porte, [texte])]);
  if (porte === classe.porte && passations.length === (classe.passations ?? []).length && noms.join() === (classe.noms ?? []).join()) return undefined;
  return { ...classe, porte, passations, noms };
}
