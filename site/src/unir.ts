// Réunit ce que deux appareils d'une même personne savent d'une classe. Ce qui est chez l'un ou chez l'autre
// reste. Ce qui ne peut être qu'un suit une règle où les deux font le même choix, quel que soit celui qui
// parle le premier : ils finissent par savoir la même chose.

import { garderLaVersion, relireLesAnnonces } from './annonces';
import { type Contexte, aLeCoeurEntier } from './contexte';
import { type Creneau, enTexte } from './creneaux';
import type { AnnonceGardee, ClasseGardee, CorrectionRecue, DemandeGardee, DocumentGarde, JustificationGardee, MailPrepare, PresenceGardee, SupportGarde } from './etat';
import { chefActuel, partage, unir } from './partage';
import type { Rendu } from './rendus';
import { suivreLaClasse, union } from './responsables';

/// Le même texte pour la même chose, quel que soit l'ordre où elle a été écrite.
export const canon = (x: unknown): string =>
  JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? '';

/// Ce qu'on garde de deux versions de la même chose.
type Regle<T> = (ici: T, la: T) => T;

const siDeux = <T>(a: T | undefined, b: T | undefined, regle: Regle<T>): T | undefined => (a === undefined || b === undefined ? (a ?? b) : regle(a, b));
const leMien = <T>(a: T): T => a;
/// L'une des deux, et la même des deux côtés.
const auChoix = <T>(a: T, b: T): T => (canon(a) >= canon(b) ? a : b);
const laDerniere = <T extends { quand: number }>(a: T, b: T): T => (a.quand !== b.quand ? (a.quand > b.quand ? a : b) : auChoix(a, b));
const laPremiere = <T extends { quand: number }>(a: T, b: T): T => (laDerniere(a, b) === a ? b : a);
/// Deux textes signés qui disent la même chose : n'importe lequel, mais le même.
const unSeul = (a?: string, b?: string): string | undefined => siDeux(a, b, (x, y) => (x < y ? x : y));
const lePlusGrand = (a?: number, b?: number): number | undefined => siDeux(a, b, Math.max);
const lePlusPetit = (a?: number, b?: number): number | undefined => siDeux(a, b, Math.min);

/// Deux listes. `nom` dit ce qui est la même chose des deux côtés.
const liste =
  <T>(nom: (x: T) => string, regle: Regle<T>, ordre?: (x: T, y: T) => number): Regle<T[]> =>
  (ici, la) => {
    const toutes = new Map(ici.map((x) => [nom(x), x]));
    for (const x of la) toutes.set(nom(x), siDeux(toutes.get(nom(x)), x, regle)!);
    return ordre ? [...toutes.values()].sort(ordre) : [...toutes.values()];
  };
const table =
  <T>(regle: Regle<T>): Regle<Record<string, T>> =>
  (ici, la) => {
    const toutes = { ...ici };
    for (const [cle, x] of Object.entries(la)) toutes[cle] = siDeux(toutes[cle], x, regle)!;
    return toutes;
  };
const lesPlusGrands = table<number>(Math.max);
const plusAncien = (a: { periode: string }, b: { periode: string }) => a.periode.localeCompare(b.periode);
const plusRecent = (a: { quand: number }, b: { quand: number }) => b.quand - a.quand;
const id = (x: { id: string }) => x.id;
const sienne = (x: Creneau & { cle: string }) => `${enTexte(x)} ${x.cle}`;
const relances = liste<{ par: string; quand: number }>((r) => `${r.par} ${r.quand}`, laDerniere) as <R>(a: R[], b: R[]) => R[];

/// Ce qu'un apprenant a signé en retour, et où c'en est chez chaque responsable.
interface EnRetour {
  texte: string;
  quand: number;
  parties: Record<string, number>;
  recues?: Record<string, number>;
  publie?: number;
  recu?: string;
  contreseing?: string;
}
/// De deux signatures du même document, la première compte chez les responsables. De deux réponses, la dernière.
const enRetour =
  (premiere: boolean) =>
  <T extends EnRetour>(a: T, b: T): T =>
    a.texte !== b.texte
      ? (a.quand !== b.quand ? a.quand < b.quand === premiere : a.texte < b.texte)
        ? a
        : b
      : {
          ...a,
          parties: lesPlusGrands(a.parties, b.parties),
          recues: siDeux(a.recues, b.recues, lesPlusGrands),
          publie: lePlusGrand(a.publie, b.publie),
          recu: unSeul(a.recu, b.recu),
          contreseing: unSeul(a.contreseing, b.contreseing),
        };
/// Chez les responsables, la dernière réponse d'un apprenant.
const unRendu = <T extends Rendu>(a: T, b: T): T =>
  a.quand !== b.quand ? laDerniere(a, b) : { ...a, partie: Math.max(a.partie, b.partie), rendu: lePlusGrand(a.rendu, b.rendu) };

/// Refusée, une présence se signe de nouveau : celle qui est reçue compte, ou la dernière signée.
const unePresence = (a: PresenceGardee, b: PresenceGardee): PresenceGardee => {
  if (a.presence !== b.presence) return !a.recu !== !b.recu ? (a.recu ? a : b) : a.signee > b.signee || (a.signee === b.signee && a.presence > b.presence) ? a : b;
  const recu = siDeux(a.recu, b.recu, laPremiere);
  return { ...a, recu, refus: recu ? undefined : siDeux(a.refus, b.refus, liste((r) => r.de, auChoix)) };
};
const uneJustification = (a: JustificationGardee, b: JustificationGardee): JustificationGardee => {
  const [x, y] = [a, b].map(({ motif, quand, justificatif }) => ({ motif, quand, justificatif }));
  if (canon(x) !== canon(y)) return laDerniere(x, y) === x ? a : b;
  return { ...a, parti: lePlusGrand(a.parti, b.parti), recu: a.recu || b.recu };
};
const pourQui = (a?: string[], b?: string[]): string[] | undefined => (a || b ? union(a, b) : undefined);
const unDocument = (a: DocumentGarde, b: DocumentGarde): DocumentGarde => ({
  ...a,
  retrait: unSeul(a.retrait, b.retrait),
  lu: a.lu || b.lu,
  signature: siDeux(a.signature, b.signature, enRetour(true)),
  relance: siDeux(a.relance, b.relance, laDerniere),
  pour: pourQui(a.pour, b.pour),
  signatures: siDeux(
    a.signatures,
    b.signatures,
    table((x, y) => (x.quand !== y.quand ? laPremiere(x, y) : { ...x, rendu: Math.max(x.rendu, y.rendu), contresignee: siDeux(x.contresignee, y.contresignee, laPremiere) })),
  ),
  relances: siDeux(a.relances, b.relances, relances),
  publie: lePlusGrand(a.publie, b.publie),
  redit: lePlusGrand(a.redit, b.redit),
});
const uneDemande = (a: DemandeGardee, b: DemandeGardee): DemandeGardee => ({
  ...a,
  retrait: unSeul(a.retrait, b.retrait),
  reponse: siDeux(a.reponse, b.reponse, enRetour(false)),
  relance: siDeux(a.relance, b.relance, laDerniere),
  redemande: siDeux(a.redemande, b.redemande, laDerniere),
  pour: pourQui(a.pour, b.pour),
  reponses: siDeux(a.reponses, b.reponses, table(unRendu)),
  relances: siDeux(a.relances, b.relances, relances),
  redemandes: siDeux(a.redemandes, b.redemandes, relances),
  redit: lePlusGrand(a.redit, b.redit),
});
const unSupport = (a: SupportGarde, b: SupportGarde): SupportGarde => ({ ...a, retrait: unSeul(a.retrait, b.retrait), publie: lePlusGrand(a.publie, b.publie) });

/// Ce que devient chaque champ d'une classe. `ici` : il ne regarde que cet appareil, et n'en sort pas.
/// `signe` : le cœur le vérifie d'abord, plus bas. Un champ neuf dit sa règle, ou rien ne se compile.
const REGLES: { [C in keyof Required<ClasseGardee>]: 'ici' | 'signe' | Regle<NonNullable<ClasseGardee[C]>> } = {
  code: leMien,
  secrets: leMien,
  role: 'signe',
  porte: 'signe',
  passations: 'signe',
  fil: 'signe',
  acceptation: 'signe',
  demande: 'signe',
  membres: 'signe',
  demandes: 'signe',
  dehors: 'signe',
  cours: 'signe',
  noms: 'signe',
  nom: 'signe',
  tuteurs: 'signe',
  mailDuCentre: 'signe',
  annoncesDeLaClasse: 'signe',
  prochain: laDerniere,
  venuLe: Math.min,
  invitations: liste((i) => i.jeton, laDerniere),
  candidats: liste((c) => c.jeton, leMien),
  presences: liste((p) => p.seance, unePresence),
  annoncesAppel: liste((a: AnnonceGardee) => `${a.seance} ${a.par}`, laDerniere, plusRecent),
  corrections: liste<CorrectionRecue>(enTexte, laDerniere),
  jointsPartis: lesPlusGrands,
  messages: liste((m) => `${m.de} ${m.pour} ${m.quand}`, (a, b) => ({ ...a, nouveau: a.nouveau && b.nouveau })),
  feuilles: liste(
    (f) => `${enTexte(f)} ${f.par}`,
    (a, b) => (a.longueur === b.longueur ? { ...a, deposee: lePlusPetit(a.deposee, b.deposee) } : a.longueur > b.longueur ? a : b),
  ),
  exports: leMien,
  suites: liste((s) => `${s.quoi} ${sienne(s)}`, laDerniere),
  justifications: liste(sienne, uneJustification),
  documents: liste(id, unDocument),
  demandesSuivies: liste(id, uneDemande),
  supports: liste(id, unSupport),
  maRecherche: (a, b) => ({ points: liste((p: (typeof a.points)[number]) => p.periode, enRetour(false), plusAncien)(a.points, b.points), relance: siDeux(a.relance, b.relance, laDerniere) }),
  recherches: (a, b) => ({
    points: table(liste((p: (typeof a.points)[string][number]) => p.periode, unRendu, plusAncien))(a.points, b.points),
    relances: table(laDerniere)(a.relances, b.relances),
  }),
  questionnaireEteint: leMien,
  identites: liste((i) => i.cle, laDerniere),
  mailsPrepares: liste<MailPrepare>(sienne, laPremiere),
  tuteur: laDerniere,
  reprises: lesPlusGrands,

  portePubliee: 'ici',
  partageLe: 'ici',
  prochainEnAttente: 'ici',
  passationEnAttente: 'ici',
  horairesEnAttente: 'ici',
  nomEnAttente: 'ici',
  annonceEnAttente: 'ici',
  auRegistre: 'ici',
  correctionsEnAttente: 'ici',
  questionnaireEnAttente: 'ici',
  envoiEnAttente: 'ici',
  demandeEnAttente: 'ici',
  supportEnAttente: 'ici',
  retraitsEnAttente: 'ici',
  identitesEnAttente: 'ici',
  tuteursADire: 'ici',
  arretsEnAttente: 'ici',
  enBase: 'ici',
  effacee: 'ici',
};

/// Ce qu'un autre appareil peut apprendre de cette classe : ni ce qui attend de partir d'ici, ni ce que
/// celui-ci a dans ses fichiers.
export function aPartager<C extends Partial<ClasseGardee>>(classe: C): C {
  const dites = Object.entries(classe).filter(([champ]) => REGLES[champ as keyof ClasseGardee] !== 'ici');
  return JSON.parse(JSON.stringify(Object.fromEntries(dites), (nom, x) => (nom === 'arrive' || nom === 'entiere' ? undefined : x)));
}

/// L'un de deux textes signés, choisi d'après l'heure que `lire` y trouve.
function unTexte(a: string | undefined, b: string | undefined, lire: (texte: string) => { quand: number }, laquelle: typeof laDerniere): string | undefined {
  if (!a || !b || a === b) return a ?? b;
  const lus = [a, b].flatMap((texte) => {
    try {
      return [{ texte, quand: lire(texte).quand }];
    } catch {
      return []; // Un texte que le cœur ne reconnaît plus ne se choisit pas.
    }
  });
  return siDeux(lus[0], lus[1], laquelle)?.texte ?? a;
}

/// Ce que le cœur vérifie avant de le garder : qui est responsable, qui est dans la classe, et ce que chacun
/// a signé.
function ceQuiEstSigne(ctx: Contexte, ici: ClasseGardee, la: Partial<ClasseGardee>): ClasseGardee {
  const { coeur, moi } = ctx;
  const { code } = ici;
  let classe = ici;
  if (la.porte && ici.role !== 'apprenant' && aLeCoeurEntier(ctx)) {
    classe = unir(ctx, ici, partage(la as ClasseGardee));
    classe = { ...classe, role: chefActuel(ctx, classe) === moi.cle() ? 'chef' : 'adjoint' };
  } else {
    for (const texte of [...(la.passations ?? []), la.porte, ...(la.noms ?? [])]) if (texte) classe = suivreLaClasse(ctx, classe, texte) ?? classe;
    classe = { ...classe, fil: ici.fil ?? la.fil };
  }
  const responsables = coeur.lire_porte(code, classe.porte).responsables.map((r) => r.cle);
  // Une personne admise n'attend plus.
  const demande = classe.fil ? undefined : unTexte(ici.demande, la.demande, (t) => coeur.lire_demande(code, t), laDerniere);
  const acceptation = unTexte(ici.acceptation, la.acceptation, (t) => coeur.lire_acceptation(code, t, responsables), laPremiere);
  const nom = unTexte(ici.nom, la.nom, (t) => coeur.lire_correction_de_nom(code, t), laDerniere);
  const candidats = classe.candidats?.filter((c) => !responsables.includes(coeur.lire_demande(code, c.demande).cle));
  let { annoncesDeLaClasse } = ici;
  if (la.annoncesDeLaClasse) {
    let annonces = relireLesAnnonces(coeur, classe.fil, annoncesDeLaClasse, responsables);
    for (const a of relireLesAnnonces(coeur, classe.fil, la.annoncesDeLaClasse, responsables)) annonces = garderLaVersion(annonces, a) ?? annonces;
    annoncesDeLaClasse = annonces.map((a) => a.signee);
  }
  return { ...classe, demande, acceptation, nom, candidats, annoncesDeLaClasse };
}

/// La classe d'ici, complétée par ce qu'en sait un autre appareil de la même personne. `la` peut n'en être
/// qu'une partie.
export function unirLesClasses(ctx: Contexte, ici: ClasseGardee, la: Partial<ClasseGardee>): ClasseGardee {
  const reunie: Record<string, unknown> = { ...ici };
  for (const [champ, x] of Object.entries(la)) {
    const regle = REGLES[champ as keyof ClasseGardee];
    if (regle === 'ici' || regle === 'signe') continue;
    // Un champ d'une version plus récente reste tel quel.
    reunie[champ] = siDeux(reunie[champ], x, (regle ?? leMien) as Regle<unknown>);
  }
  return ceQuiEstSigne(ctx, reunie as unknown as ClasseGardee, la);
}
