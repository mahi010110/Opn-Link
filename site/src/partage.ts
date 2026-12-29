// Ce que les responsables d'une classe partagent : la porte et ses passations, le secret du fil,
// les membres, les demandes, les cours, le prochain cours et les tuteurs. Ils se l'écrivent par une
// lettre signée, que chacun vérifie avec la porte qu'il connaît, puis fusionne avec ce qu'il sait.
// Une fusion ne retire rien : les listes s'unissent, et ce qui ne peut être qu'un, le prochain
// cours ou le tuteur d'un apprenant, suit le plus récent.

import type { CoeurEntier } from './coeur';
import type { ContexteEntier } from './contexte';
import type { Creneau } from './creneaux';
import { leSuit } from './documents';
import { type ClasseGardee, type IdentiteGardee, type MailPrepare, type Redemande, type RelanceDUnEnvoi, type Suite, type TuteurGarde, plusieursAppareils } from './etat';
import type { PreuveDuRegistre } from './feuilles';
import { envoyer, envoyerPourUnMois } from './lettres';
import { enLots } from './paquets';
import { nomsAJour, passationsDe, porteAJour, union } from './responsables';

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

/// Un document ou une demande tels que les responsables se les disent. Ce qui part à la classe est
/// aussi sur son fil. Le reste, à qui un envoi personnel est destiné, les relances et ce qu'on
/// redemande ne passent que par là.
export interface EnvoiPartage {
  texte: string;
  retrait?: string;
  pour?: string[];
  relances?: RelanceDUnEnvoi[];
  redemandes?: Redemande[];
}

export interface LettreDeResponsable {
  porte: string;
  passations: string[];
  lettre: string;
}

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
function tuteursAJour(coeur: CoeurEntier, connus: TuteurGarde[] = [], recus: TuteurGarde[] = []): TuteurGarde[] {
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

/// Le chef actuel, en suivant les passations connues depuis le chef de la porte.
export const chefActuel = (ctx: ContexteEntier, classe: ClasseGardee): string =>
  ctx.coeur.chef_actuel(classe.code, classe.passations ?? [], ctx.coeur.lire_porte(classe.code, classe.porte).responsables[0].cle);

/// Écrit aux autres responsables, chacun dans sa boîte, et dans la sienne s'il a plusieurs appareils. La
/// porte et les passations voyagent aussi à côté de la lettre : celui qui la reçoit met d'abord sa porte
/// à jour, pour reconnaître la signature d'un responsable qu'il ne connaissait pas encore.
function ecrireAChacun(
  ctx: ContexteEntier,
  classe: ClasseGardee,
  contenu: unknown,
  quand: number,
  partir: typeof envoyerPourUnMois,
  pourLui: (r: { role: string; cle: string }) => boolean = () => true,
): void {
  const { coeur, relais, moi } = ctx;
  const lettre = moi.ecrire_aux_responsables(classe.code, JSON.stringify(contenu), quand);
  for (const r of coeur.lire_porte(classe.code, classe.porte).responsables) {
    if ((r.cle === moi.cle() && !plusieursAppareils()) || !pourLui(r)) continue;
    partir(coeur, relais, r.boite, { v: 1, t: 'responsables', code: classe.code, porte: classe.porte, passations: classe.passations ?? [], lettre });
  }
}

/// Ce que cet appareil sait de la classe. La lettre est lourde : les relais la gardent sept jours.
export const ecrireAuxResponsables = (ctx: ContexteEntier, classe: ClasseGardee): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'classe', etat: partage(classe) }, Date.now(), envoyer);

/// Le mail qui prévient une entreprise d'une absence est prêt : un autre responsable n'en prépare
/// pas un second.
export const direLeMailPrepare = (ctx: ContexteEntier, classe: ClasseGardee, { cle, date, demi, quand }: MailPrepare): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'mail', cle, date, demi }, quand, envoyerPourUnMois);

/// Ce qu'on vient de faire d'une feuille ou d'une absence qui manque : un autre responsable ne le refait pas.
export const direLaSuite = (ctx: ContexteEntier, classe: ClasseGardee, { quoi, cle, date, demi, annulee, quand }: Suite): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'suite', quoi, cle, date, demi, annulee }, quand, envoyerPourUnMois);

/// Le dernier mot sur le tuteur d'un apprenant : un appareil resté fermé trois semaines ne doit pas
/// écrire à celui dont on a arrêté le partage.
export const direLeTuteur = (ctx: ContexteEntier, classe: ClasseGardee, tuteur: TuteurGarde): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'tuteur', tuteur }, tuteur.quand, envoyerPourUnMois);

/// Ceux qu'on relance sur leur recherche : un autre responsable ne les relance pas le même jour.
export const direLesRelances = (ctx: ContexteEntier, classe: ClasseGardee, cles: string[], quand: number): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'relance-recherche', cles }, quand, envoyerPourUnMois);

/// La preuve du registre public qui date une feuille, chez celui qui a tenu l'appel.
export const direLaPreuve = (ctx: ContexteEntier, classe: ClasseGardee, { date, demi }: Creneau, { texte, quand, longueur }: PreuveDuRegistre): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'preuve', date, demi, longueur, preuve: texte }, quand, envoyerPourUnMois);

/// Il a repris sa place sur un autre appareil.
export const direSaReprise = (ctx: ContexteEntier, classe: ClasseGardee, quand: number): void => ecrireAChacun(ctx, classe, { v: 1, t: 'reprise' }, quand, envoyerPourUnMois);

/// Ce qu'un responsable redemande à ceux dont voici les clés (`a`) : tout ce qui a changé depuis une heure, moins ce
/// qu'il a déjà. Personne dans la liste : il ne demande plus rien.
export interface CeQuiManque {
  a: string[];
  depuis: number;
  /// Par le nom d'un paquet, son empreinte.
  ai: Record<string, string>;
}
export const direCeQuiManque = (ctx: ContexteEntier, classe: ClasseGardee, lui: string, manque: CeQuiManque, quand: number): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'il-manque', ...manque }, quand, envoyerPourUnMois, (r) => r.cle === lui);

/// Un paquet rendu à celui qui le redemande.
export interface PaquetRendu {
  /// L'heure de sa demande.
  pour: number;
  /// Depuis quand celui qui répond a tout reçu. Rien : il lui manque des choses, à lui aussi.
  depuis?: number;
  /// Tous ceux qu'il rend, et le nom de celui-ci.
  paquets: string[];
  nom: string;
  fichiers: string[];
}
export const rendreUnPaquet = (ctx: ContexteEntier, classe: ClasseGardee, lui: string, rendu: PaquetRendu): void =>
  ecrireAChacun(ctx, classe, { v: 1, t: 'voici', ...rendu }, Date.now(), envoyer, (r) => r.cle === lui);

// Un relais refuse un événement de plus de 64 Ko, et une lettre scellée s'allonge d'un tiers.
const LETTRE_AU_PLUS = 40_000;

export const enPartage = ({ texte, retrait, pour, relances, redemandes }: EnvoiPartage): EnvoiPartage => ({ texte, retrait, pour, relances, redemandes });

/// Ce que cet appareil sait de ces documents, de ces demandes ou de ces supports. Un formateur
/// n'apprend rien des documents du centre.
export function direLesEnvois(ctx: ContexteEntier, classe: ClasseGardee, sorte: 'documents' | 'demandes' | 'supports', envois: (EnvoiPartage & { pourLeCentre?: boolean })[]): void {
  for (const pourLeCentre of [false, true]) {
    const partages = envois.filter((x) => !!x.pourLeCentre === pourLeCentre).map(enPartage);
    for (const lot of enLots(partages, LETTRE_AU_PLUS)) {
      ecrireAChacun(ctx, classe, { v: 1, t: sorte, [sorte]: lot }, Date.now(), envoyerPourUnMois, (r) => leSuit(r, { pourLeCentre }));
    }
  }
}

/// Des identités vérifiées, chacune déjà signée.
export function direLesIdentites(ctx: ContexteEntier, classe: ClasseGardee, identites: IdentiteGardee[]): void {
  for (const lot of enLots(identites.map((i) => i.texte), LETTRE_AU_PLUS)) ecrireAChacun(ctx, classe, { v: 1, t: 'identites', identites: lot }, Date.now(), envoyerPourUnMois);
}

/// Ouvre la lettre d'un autre responsable, ou rien si elle n'est pas signée par un responsable de la
/// porte à jour.
export function ouvrirLaLettre(ctx: ContexteEntier, classe: ClasseGardee, l: LettreDeResponsable) {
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
export function fusionner(ctx: ContexteEntier, classe: ClasseGardee, l: ReturnType<typeof ouvrirLaLettre>): { classe: ClasseGardee; recu?: EtatPartage } | undefined {
  const { coeur } = ctx;
  if (l?.contenu.t === 'tuteur') return { classe: { ...classe, tuteurs: tuteursAJour(coeur, classe.tuteurs, [l.contenu.tuteur]) } };
  if (l?.contenu.t !== 'classe') return undefined;
  const recu: EtatPartage = l.contenu.etat;
  return { classe: unir(ctx, { ...classe, porte: l.porte, passations: l.passations }, recu), recu };
}

/// Une classe complétée par ce qu'un autre appareil en sait.
export function unir(ctx: ContexteEntier, classe: ClasseGardee, recu: EtatPartage): ClasseGardee {
  const { coeur } = ctx;
  const passations = union(classe.passations, passationsDe(ctx, classe.code, recu.passations ?? []));
  const porte = porteAJour(ctx, classe.code, classe.porte, [recu.porte, ...passations]);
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
  };
}

/// Ce qui se déduit de la porte et des passations : son propre rôle, et les invitations qui ont servi. Un adjoint
/// nommé n'est plus candidat, et son invitation ne vaut pour personne d'autre.
export function selonLaPorte(ctx: ContexteEntier, classe: ClasseGardee): ClasseGardee {
  const { coeur, moi } = ctx;
  const responsables = coeur.lire_porte(classe.code, classe.porte).responsables.map((r) => r.cle);
  const nommes = classe.candidats?.filter((c) => responsables.includes(coeur.lire_demande(classe.code, c.demande).cle)).map((c) => c.jeton);
  const encore = <T extends { jeton: string }>(liste?: T[]) => (nommes?.length ? liste?.filter((x) => !nommes.includes(x.jeton)) : liste);
  const role = chefActuel(ctx, classe) === moi.cle() ? 'chef' : 'adjoint';
  return { ...classe, role, candidats: encore(classe.candidats), invitations: encore(classe.invitations) };
}

/// Après une fusion, ce qu'on sait de plus repart aux autres. Deux responsables convergent ainsi
/// en un échange : la fusion ne fait qu'ajouter.
export const aDeQuoiRepondre = (fusionnee: ClasseGardee, recu: EtatPartage): boolean => canon(partage(fusionnee)) !== canon(recu);

export const etatChange = (avant: ClasseGardee, apres: ClasseGardee): boolean => canon(partage(avant)) !== canon(partage(apres));
