// Le suivi de la recherche, chez les responsables : ce que chacun dit de la sienne, ceux dont on est sans
// nouvelles, et les relances. Chaque responsable reçoit les points de toute la classe, et son appareil
// rend un reçu tout seul, qui ne dit pas si quelqu'un les a lus (règle 3).

import type { CoeurEntier } from './coeur';
import { joursEntre } from './creneaux';
import type { PourLesEnvois } from './envoyes';
import type { ClasseGardee, PointRecu, Relance } from './etat';
import { type Recue, envoyerPourUnMois } from './lettres';
import { direLesRelances } from './partage';
import { laPeriode, periodeDu } from './recherche';
import { attendSonRecu, fichierAttendu, leDernier, siArrive } from './rendus';
import type { Apprenant } from './tuteurs';
import { dateIso } from './vue';

/// Où en est quelqu'un. `muet` : sans nouvelles. `attendu` : sa première réponse n'est pas encore là.
export type Etat = 'muet' | 'bloque' | 'attendu' | 'avance' | 'trouve';

export interface SaRecherche {
  etat: Etat;
  /// Son dernier point, depuis que la classe cherche.
  point?: PointRecu;
  /// Sans nouvelles : depuis combien de semaines.
  semaines?: number;
}

export type Recherches = ReturnType<typeof lesRecherches>;

export function lesRecherches(o: PourLesEnvois) {
  const { coeur, relais, moi } = o.ctx;
  const sait = (): NonNullable<ClasseGardee['recherches']> => o.classe().recherches ?? { points: {}, relances: {} };
  const garder = (recherches: Partial<ReturnType<typeof sait>>) => {
    o.noter({ ...o.classe(), recherches: { ...sait(), ...recherches } });
    o.aChange();
  };
  /// Ce qu'il a dit, le plus ancien d'abord : un point par période.
  const points = (cle: string): PointRecu[] => sait().points[cle] ?? [];
  const tous = () => Object.values(sait().points).flat();
  const garderLePoint = (cle: string, point: PointRecu) =>
    garder({ points: { ...sait().points, [cle]: [...points(cle).filter((p) => p.periode !== point.periode), point].sort((a, b) => a.periode.localeCompare(b.periode)) } });

  const questionnaire = () => o.porte().questionnaire;
  const periode = (): string | undefined => {
    const q = questionnaire();
    return q && laPeriode(q, o.porte());
  };
  const ouEnEst = (a: Apprenant): SaRecherche | undefined => {
    const lundi = periode();
    if (!lundi) return undefined;
    const q = questionnaire()!;
    const point = points(a.cle).filter((p) => p.periode >= q.depuis).at(-1);
    if (point?.avancee === 'trouve') return { etat: 'trouve', point };
    if (point && joursEntre(point.periode, lundi) <= 7 * q.semaines) return { etat: point.avancee as Etat, point };
    // Le questionnaire n'attendait rien de lui avant son entrée dans la classe.
    const depuis = point ? dateIso(point.quand) : periodeDu(q, a.entree > q.depuis ? a.entree : q.depuis);
    if (!point && depuis >= lundi) return { etat: 'attendu' };
    return { etat: 'muet', point, semaines: Math.max(1, Math.floor(joursEntre(depuis, dateIso(Date.now())) / 7)) };
  };

  // Ce qu'un responsable écrit à un apprenant le nomme : renvoyé à un autre, ça ne compte pas.
  const ecrireA = (cle: string, quoi: object, quand: number) => moi.ecrire_aux_responsables(o.classe().code, JSON.stringify({ v: 1, ...quoi, cle }), quand);
  const rendreLesRecus = () => {
    for (const { cle, boite } of o.apprenants()) {
      for (const p of points(cle).filter(attendSonRecu)) {
        envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'recu-point', code: o.classe().code, lettre: ecrireA(cle, { t: 'recu-point', point: p.quand }, Date.now()) });
        garderLePoint(cle, { ...p, rendu: p.partie });
      }
    }
  };
  const recevoirUnPoint = ({ point, quand: partie }: Recue<'point'>): boolean => {
    let lu: ReturnType<CoeurEntier['lire_point']>;
    try {
      lu = coeur.lire_point(o.classe().code, point);
    } catch {
      return true; // Mal signé, ou fait pour une autre classe.
    }
    const { de: cle, periode, quand, avancee, questions, reponses, preuve: fichier } = lu;
    if (!o.apprenants().some((a) => a.cle === cle)) return false;
    const dernier = leDernier<PointRecu>(coeur, points(cle).find((p) => p.periode === periode), { periode, quand, avancee, questions, reponses, fichier, partie });
    if (!dernier) return true;
    garderLePoint(cle, dernier);
    rendreLesRecus();
    return true;
  };

  const relances = (): Record<string, Relance> => sait().relances;
  const relanceDuJour = (cle: string): Relance | undefined => {
    const r = relances()[cle];
    return r && dateIso(r.quand) === dateIso(Date.now()) ? r : undefined;
  };
  /// Le questionnaire l'attend, et personne ne l'a relancé aujourd'hui.
  const aRelancer = (a: Apprenant): boolean => ['muet', 'attendu'].includes(ouEnEst(a)?.etat ?? '') && !relanceDuJour(a.cle);
  const relancer = (cles: string[]) => {
    const { code } = o.classe();
    const quand = Date.now();
    const eux = o.apprenants().filter((a) => cles.includes(a.cle) && aRelancer(a));
    if (!eux.length) return;
    for (const { cle, boite } of eux) envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'relance-recherche', code, lettre: ecrireA(cle, { t: 'relance-recherche' }, quand) });
    const leurs = eux.map((a) => a.cle);
    noterLesRelances(leurs, { par: moi.cle(), quand });
    direLesRelances(o.ctx, o.classe(), leurs, quand);
  };
  const noterLesRelances = (cles: string[], relance: Relance) => {
    const neuves = cles.filter((cle) => relance.quand > (relances()[cle]?.quand ?? 0));
    if (neuves.length) garder({ relances: { ...relances(), ...Object.fromEntries(neuves.map((cle) => [cle, relance])) } });
  };

  return {
    questionnaire,
    periode,
    points,
    ouEnEst,
    aRelancer,
    relancer,
    /// Le lundi de la dernière période où quelqu'un a répondu, depuis que la classe cherche.
    dernierPoint: (): string | undefined => {
      const q = questionnaire();
      return tous().map((p) => p.periode).filter((p) => q && p >= q.depuis).sort().at(-1);
    },
    relance: (cle: string): Relance | undefined => relances()[cle],
    relanceDuJour,
    recevoirUnPoint,
    /// Un autre responsable les a relancés.
    recevoirDesRelances: noterLesRelances,
    manquants: () => tous().flatMap(fichierAttendu),
    /// Dit ceux dont le fichier est sur cet appareil.
    fichiersLa: (la: (fichier: string) => boolean) => {
      if (tous().some((p) => p.arrive !== siArrive(p, la))) {
        garder({ points: Object.fromEntries(Object.entries(sait().points).map(([cle, siens]) => [cle, siens.map((p) => ({ ...p, arrive: siArrive(p, la) }))])) });
      }
      rendreLesRecus();
    },
  };
}
