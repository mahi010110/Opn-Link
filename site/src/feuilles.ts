// Ce que dit une feuille close de chaque inscrit : une présence, à quelle heure, ou une absence. Chaque
// responsable la vérifie, et garde cela huit semaines pour les écrans de tous les jours. La feuille
// entière, avec son journal et ses preuves, est à part (feuilles-closes.ts).

import type { CoeurEntier } from './coeur';
import { type Creneau, type Demi, pareil, plusJours } from './creneaux';
import type { CeQueSaitLeTelephone } from './semaine';
import { dateIso, heure } from './vue';

/// Une feuille close, déjà vérifiée.
export interface FeuilleGardee extends Creneau {
  /// La clé du formateur qui a tenu l'appel.
  par: string;
  cloture: number;
  empreinte: string;
  /// Le nombre de lignes du journal : une correction en ajoute une.
  longueur: number;
  /// Les présents et l'heure de leur présence, puis les absents.
  presents: Record<string, number>;
  absents: string[];
  /// Parmi les présents, ceux que le formateur a notés : ils n'ont pas signé.
  notees?: string[];
  /// Combien de corrections parlent de chacun, pour ceux qui en ont.
  corrections?: Record<string, number>;
  /// Quand sa dernière ligne a été déposée au registre public.
  deposee?: number;
  /// Cet appareil garde aussi la feuille entière.
  entiere?: boolean;
}

/// Une feuille avec ce qui la prouve, gardée des années.
export interface FeuilleEntiere extends FeuilleGardee {
  journal: string;
  /// La porte de la classe à la clôture : ses horaires, et qui était responsable.
  porte: string;
  preuves: PreuveDuRegistre[];
}

/// Une feuille telle que la donne un autre appareil : le reste se lit dans son journal.
export type FeuilleProuvee = Pick<FeuilleEntiere, 'journal' | 'porte' | 'preuves'>;

/// Une preuve du registre public : quand elle a été demandée, et combien de lignes du journal elle date.
export interface PreuveDuRegistre {
  texte: string;
  quand: number;
  longueur: number;
}

const HUIT_SEMAINES = 56;
/// Le premier jour que couvrent les huit dernières semaines.
export const huitSemainesAvant = (): string => plusJours(dateIso(Date.now()), -HUIT_SEMAINES);

/// Relit le journal d'une feuille close de la classe, ou rien s'il ne se vérifie pas.
export function lireFeuille(coeur: CoeurEntier, code: string, journal: string): FeuilleGardee | undefined {
  try {
    const f = coeur.lire_feuille(code, journal);
    const lignes = f.lignes;
    return {
      date: f.date,
      demi: f.demi as Demi,
      par: f.formateur,
      cloture: f.cloture,
      empreinte: f.empreinte,
      longueur: f.longueur,
      presents: Object.fromEntries(lignes.filter((l) => l.etat === 'present').map((l) => [l.cle, l.quand])),
      absents: lignes.filter((l) => l.etat === 'absent').map((l) => l.cle),
      notees: lignes.filter((l) => l.voie === 'notee').map((l) => l.cle),
      corrections: Object.fromEntries(lignes.filter((l) => l.corrections).map((l) => [l.cle, l.corrections])),
    };
  } catch {
    return undefined;
  }
}

/// Quel appel dit être ce journal, quand il a été lancé, et combien il a de lignes. Le vérifier coûte une
/// signature par présence, et les relais renvoient les lettres du mois à chaque ouverture.
export function sansVerifier(journal: string): Creneau & { par: string; quand: number; longueur: number } {
  const lignes = journal.split('\n');
  const [, quand, , , , date = '', demi = '', par = ''] = lignes[1]?.split('\t') ?? [];
  return { date, demi: demi as Demi, par, quand: Number(quand), longueur: lignes.length - 1 };
}

const laMeme = (a: Creneau & { par: string }, b: Creneau & { par: string }) => a.par === b.par && pareil(a, b);

/// Une feuille déjà gardée en entier, dans sa version ou une plus longue.
export function dejaGardee(feuilles: FeuilleGardee[], journal: string): boolean {
  const lue = sansVerifier(journal);
  return feuilles.some((f) => f.entiere && laMeme(f, lue) && f.longueur >= lue.longueur);
}

/// Met une feuille à la place d'une version d'avant de la même, et oublie celles de plus de huit semaines.
export const avecLaFeuille = (feuilles: FeuilleGardee[], f: FeuilleGardee): FeuilleGardee[] =>
  [...feuilles.filter((x) => !laMeme(x, f)), f].filter((x) => x.date >= huitSemainesAvant());

const SANS_HEURE = ['notee', 'justifiee', 'absent'];
/// Un appel tenu en deux groupes a deux feuilles pour la même demi-journée. La première présence signée
/// compte, sinon une présence notée, sinon l'absence justifiée, sinon l'absence. Une présence signée
/// s'écrit par son heure.
export function ceQuiCompte(a: string | undefined, b: string): string {
  if (a === undefined) return b;
  const [avant, apres] = [SANS_HEURE.indexOf(a), SANS_HEURE.indexOf(b)];
  return apres < avant || (apres === avant && Number(b) < Number(a)) ? b : a;
}

/// Ses heures, quand ce ne sont pas celles du cours : « arrivée à 9 h 40 », « départ à 11 h 00 ».
export const sesHeures = (c: { arrivee?: number; depart?: number }): string[] => [
  ...(c.arrivee ? [`arrivée à ${heure(c.arrivee)}`] : []),
  ...(c.depart ? [`départ à ${heure(c.depart)}`] : []),
];
/// « une présence, arrivée à 9 h 40 »
export const enMots = (c: { present: boolean; arrivee?: number; depart?: number }): string => [c.present ? 'une présence' : 'une absence', ...sesHeures(c)].join(', ');

/// Ce que disent les feuilles d'un apprenant : de quoi dessiner sa semaine comme sur son téléphone.
export function ceQueDisentLesFeuilles(
  feuilles: FeuilleGardee[],
  cle: string,
  maintenant: Creneau,
  prochain?: CeQueSaitLeTelephone['prochain'],
  justifiees: Creneau[] = [],
  /// En deux groupes, la feuille de l'autre n'est pas encore là : personne ne manque encore.
  attend: (c: Creneau) => boolean = () => false,
): CeQueSaitLeTelephone {
  const siennes = feuilles.filter((f) => cle in f.presents || f.absents.includes(cle));
  return {
    maintenant,
    presences: siennes.filter((f) => cle in f.presents).map((f) => ({ date: f.date, demi: f.demi, signee: f.notees?.includes(cle) ? undefined : f.presents[cle] })),
    appels: siennes.map((f) => ({ date: f.date, demi: f.demi, etat: attend(f) ? 'ouvert' : 'clos' })),
    prochain,
    justifiees,
  };
}
