// Ce que les responsables d'une classe partagent : la porte et ses passations, le secret du fil,
// les membres, les demandes, les cours, le prochain cours et les tuteurs. Ils se l'écrivent par une
// lettre signée, que chacun vérifie avec la porte qu'il connaît, puis fusionne avec ce qu'il sait.
// Une fusion ne retire rien : les listes s'unissent, et ce qui ne peut être qu'un, le prochain
// cours ou le tuteur d'un apprenant, suit le plus récent.

import type { Coeur } from './coeur';
import type { Contexte } from './contexte';
import type { ClasseGardee, MailPrepare, TuteurGarde } from './etat';
import { envoyer, envoyerPourUnMois } from './lettres';

export interface EtatPartage {
  porte: string;
  passations: string[];
  fil?: string;
  membres: string[];
  demandes: string[];
  dehors: string[];
  cours: string[];
  prochain?: { date: string; demi: string; quand: number };
  noms?: string[];
  tuteurs?: TuteurGarde[];
  mailDuCentre?: { mail: string; quand: number };
}

export interface LettreDeResponsable {
  porte: string;
  passations: string[];
  lettre: string;
}

const union = (...listes: (string[] | undefined)[]): string[] => [...new Set(listes.flatMap((l) => l ?? []))].sort();

export const partage = (c: ClasseGardee): EtatPartage => ({
  porte: c.porte,
  passations: union(c.passations),
  fil: c.fil,
  membres: union(c.membres),
  demandes: union(c.demandes),
  dehors: union(c.dehors),
  cours: union(c.cours),
  prochain: c.prochain,
  noms: union(c.noms),
  tuteurs: c.tuteurs,
  mailDuCentre: c.mailDuCentre,
});

// La même forme des deux côtés, pour comparer ce qu'on sait à ce qu'on a reçu.
const canon = (e: EtatPartage): string =>
  JSON.stringify([
    e.porte,
    union(e.passations),
    e.fil,
    union(e.membres),
    union(e.demandes),
    union(e.dehors),
    union(e.cours),
    e.prochain,
    union(e.noms),
    union(e.tuteurs?.map((t) => JSON.stringify(t))),
    e.mailDuCentre,
  ]);

/// Le plus récent. À la même heure, deux appareils choisissent le même.
function dernier<T extends { quand: number }>(a: T | undefined, b: T | undefined): T | undefined {
  if (!a || !b) return a ?? b;
  if (a.quand !== b.quand) return a.quand > b.quand ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/// Le tuteur de chaque apprenant : le dernier mot compte, une invitation comme un arrêt.
function tuteursAJour(coeur: Coeur, connus: TuteurGarde[] = [], recus: TuteurGarde[] = []): TuteurGarde[] {
  const parCle = new Map(connus.map((t) => [t.cle, t]));
  for (const t of recus) {
    if (dernier(parCle.get(t.cle), t) !== t) continue;
    try {
      if (t.secret) coeur.lien_du_tuteur(t.secret);
      parCle.set(t.cle, t);
    } catch {
      // Une clé illisible n'ouvrirait aucun lien.
    }
  }
  return [...parCle.values()];
}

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

/// Le chef actuel, en suivant les passations connues depuis le chef de la porte.
export const chefActuel = (ctx: Contexte, classe: ClasseGardee): string =>
  ctx.coeur.chef_actuel(classe.code, classe.passations ?? [], ctx.coeur.lire_porte(classe.code, classe.porte).responsables[0].cle);

/// Écrit aux autres responsables, chacun dans sa boîte. La porte et les passations voyagent aussi à
/// côté de la lettre : celui qui la reçoit met d'abord sa porte à jour, pour reconnaître la
/// signature d'un responsable qu'il ne connaissait pas encore.
function ecrireAChacun(ctx: Contexte, classe: ClasseGardee, contenu: unknown, quand: number, partir: typeof envoyerPourUnMois): void {
  const { coeur, relais, moi } = ctx;
  const lettre = moi.ecrire_aux_responsables(classe.code, JSON.stringify(contenu), quand);
  for (const r of coeur.lire_porte(classe.code, classe.porte).responsables) {
    if (r.cle === moi.cle()) continue;
    partir(coeur, relais, r.boite, { v: 1, t: 'responsables', code: classe.code, porte: classe.porte, passations: classe.passations ?? [], lettre });
  }
}

/// Ce que cet appareil sait de la classe. La lettre est lourde : les relais la gardent sept jours.
export const ecrireAuxResponsables = (ctx: Contexte, classe: ClasseGardee): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'classe', etat: partage(classe) }, Date.now(), envoyer);

/// Le mail qui prévient une entreprise d'une absence est prêt : un autre responsable n'en prépare
/// pas un second.
export const direLeMailPrepare = (ctx: Contexte, classe: ClasseGardee, { cle, date, demi, quand }: MailPrepare): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'mail', cle, date, demi }, quand, envoyerPourUnMois);

/// Le dernier mot sur le tuteur d'un apprenant : un appareil resté fermé trois semaines ne doit pas
/// écrire à celui dont on a arrêté le partage.
export const direLeTuteur = (ctx: Contexte, classe: ClasseGardee, tuteur: TuteurGarde): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'tuteur', tuteur }, tuteur.quand, envoyerPourUnMois);

/// Ouvre la lettre d'un autre responsable, ou rien si elle n'est pas signée par un responsable de la
/// porte à jour.
export function ouvrirLaLettre(ctx: Contexte, classe: ClasseGardee, l: LettreDeResponsable) {
  const passations = union(classe.passations, passationsDe(ctx, classe.code, l.passations));
  try {
    const porte = porteAJour(ctx, classe.code, classe.porte, [l.porte, ...passations]);
    const cles = ctx.coeur.lire_porte(classe.code, porte).responsables.map((r) => r.cle);
    const { de, quand, contenu } = ctx.coeur.lire_entre_responsables(classe.code, l.lettre, cles);
    const lu = JSON.parse(contenu);
    return lu?.v === 1 ? { de, quand, contenu: lu, porte, passations } : undefined;
  } catch {
    return undefined;
  }
}

/// Fusionne ce que sait un autre responsable, d'après sa lettre, avec ce qu'on sait. Une lettre qui
/// ne porte qu'un tuteur n'attend pas de réponse : elle ne rend pas d'état reçu.
export function fusionner(ctx: Contexte, classe: ClasseGardee, l: ReturnType<typeof ouvrirLaLettre>): { classe: ClasseGardee; recu?: EtatPartage } | undefined {
  const { coeur } = ctx;
  if (l?.contenu.t === 'tuteur') return { classe: { ...classe, tuteurs: tuteursAJour(coeur, classe.tuteurs, [l.contenu.tuteur]) } };
  if (l?.contenu.t !== 'classe') return undefined;
  const recu: EtatPartage = l.contenu.etat;
  const passations = union(l.passations, passationsDe(ctx, classe.code, recu.passations ?? []));
  const porte = porteAJour(ctx, classe.code, l.porte, [recu.porte, ...passations]);
  const cles = coeur.lire_porte(classe.code, porte).responsables.map((r) => r.cle);

  // Deux responsables peuvent accepter le même apprenant : la première acceptation compte.
  const parApprenant = new Map<string, { texte: string; quand: number }>();
  for (const texte of union(classe.membres, recu.membres)) {
    try {
      const m = coeur.lire_acceptation(classe.code, texte, cles);
      const avant = parApprenant.get(m.cle);
      if (!avant || m.quand < avant.quand) parApprenant.set(m.cle, { texte, quand: m.quand });
    } catch {
      // Une acceptation qu'aucun responsable n'a signée ne compte pas.
    }
  }
  const dehors = union(classe.dehors, recu.dehors);
  const vues = new Set<string>();
  const demandes = union(classe.demandes, recu.demandes).filter((texte) => {
    try {
      const d = coeur.lire_demande(classe.code, texte);
      if (parApprenant.has(d.cle) || dehors.includes(d.cle) || vues.has(d.cle)) return false;
      vues.add(d.cle);
      return true;
    } catch {
      return false;
    }
  });
  return {
    classe: {
      ...classe,
      porte,
      passations,
      fil: classe.fil ?? recu.fil,
      membres: [...parApprenant.values()].map((m) => m.texte).sort(),
      demandes,
      dehors,
      cours: union(classe.cours, recu.cours),
      prochain: dernier(classe.prochain, recu.prochain),
      noms: nomsAJour(ctx, classe.code, union(classe.noms, recu.noms)),
      tuteurs: tuteursAJour(coeur, classe.tuteurs, recu.tuteurs),
      mailDuCentre: dernier(classe.mailDuCentre, recu.mailDuCentre),
    },
    recu,
  };
}

/// Après une fusion, ce qu'on sait de plus repart aux autres. Deux responsables convergent ainsi
/// en un échange : la fusion ne fait qu'ajouter.
export const aDeQuoiRepondre = (fusionnee: ClasseGardee, recu: EtatPartage): boolean => canon(partage(fusionnee)) !== canon(recu);

export const etatChange = (avant: ClasseGardee, apres: ClasseGardee): boolean => canon(partage(avant)) !== canon(partage(apres));
