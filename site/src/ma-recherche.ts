// Le suivi de la recherche, sur le téléphone de l'apprenant : si le questionnaire attend sa réponse, et
// ce qu'il a déjà dit. Une période a un seul point : le refaire remplace le premier.

import type { ClasseGardee, PointGarde, PointSigne, Relance } from './etat';
import { type Lettre, TRENTE_JOURS } from './lettres';
import { laPeriode } from './recherche';
import { type PourLesRecus, lesFichiersJoints, lesRetours } from './recus';

export interface PourMaRecherche extends PourLesRecus {
  /// La garde sur ce téléphone, et redessine ce qui la montre.
  garder: (recherche: NonNullable<ClasseGardee['maRecherche']>) => void;
}

export type MaRecherche = ReturnType<typeof maRecherche>;

export function maRecherche(o: PourMaRecherche) {
  const { moi } = o.ctx;
  const sait = () => o.classe().maRecherche ?? { points: [] };
  const points = (): PointSigne[] => sait().points;
  const dernier = () => points().at(-1);
  const changer = (quand: number, change: (p: PointSigne) => PointSigne) => o.garder({ ...sait(), points: points().map((p) => (p.quand === quand ? change(p) : p)) });
  // Un nouveau responsable reçoit les points du mois, et le dernier quel que soit son âge : celui qui a
  // trouvé n'en fera plus d'autre.
  const aDire = () => points().filter((p) => p === dernier() || p.quand > Date.now() - TRENTE_JOURS * 1000);

  const retours = lesRetours<PointSigne>(o, {
    tous: aDire,
    enRetour: (p) => p,
    parti: (p, parties) => changer(p.quand, (x) => ({ ...x, parties })),
    relance: () => sait().relance,
    lettre: (point, quand) => ({ v: 1, t: 'point', code: o.classe().code, point, quand }),
  });
  const confierLesPreuves = lesFichiersJoints(o, aDire, (fichier, publie) => {
    for (const p of points()) if (p.fichier === fichier) changer(p.quand, (x) => ({ ...x, publie }));
  });

  const questionnaire = () => o.porte().questionnaire;
  const periode = (): string | undefined => {
    const q = questionnaire();
    return q && laPeriode(q, o.porte());
  };

  return {
    points,
    questionnaire,
    periode,
    /// La période dont le questionnaire attend sa réponse. Il ne revient pas à celui qui a trouvé.
    aFaire: (): string | undefined => {
      const lundi = periode();
      if (!lundi) return undefined;
      const { depuis } = questionnaire()!;
      const p = dernier();
      return p && p.periode >= depuis && (p.avancee === 'trouve' || p.periode >= lundi) ? undefined : lundi;
    },
    /// Le dernier responsable qui l'a relancé depuis son dernier point.
    redemandee: (): Relance | undefined => {
      const { relance } = sait();
      return relance && relance.quand > (dernier()?.quand ?? 0) ? relance : undefined;
    },
    repondre: (dit: Omit<PointGarde, 'quand'>) => {
      const avant = points().find((p) => p.periode === dit.periode);
      const quand = Math.max(Date.now(), (dernier()?.quand ?? 0) + 1);
      const { fichier } = dit;
      const texte = moi.faire_le_point(o.classe().code, dit.periode, dit.avancee, dit.questions, dit.reponses, fichier, quand);
      const point: PointSigne = { ...dit, quand, texte, publie: fichier && avant?.fichier === fichier ? avant.publie : undefined, parties: {} };
      o.garder({ ...sait(), points: [...points().filter((p) => p !== avant), point].sort((a, b) => a.periode.localeCompare(b.periode)) });
      retours.envoyer();
      void confierLesPreuves();
    },
    renvoyer: retours.renvoyer,
    chaqueSeconde: () => {
      if (retours.chaqueSeconde()) void confierLesPreuves();
    },
    /// Rend `true` si la lettre a pu se juger, ou rien si elle ne parle pas de sa recherche.
    recevoirUneLettre: (l: Lettre): boolean | undefined => {
      if (l.t !== 'recu-point' && l.t !== 'relance-recherche') return undefined;
      const lue = retours.ouvrir(l.lettre);
      if (!lue) return false; // Ce qu'un responsable n'a pas signé ne compte pas.
      const { de, quand } = lue;
      const { t, cle, point } = lue.dit;
      if (t !== l.t || cle !== moi.cle()) return true;
      if (t === 'recu-point') {
        if (points().some((p) => p.quand === point && !p.recues?.[de])) changer(point, (p) => ({ ...p, recues: { ...p.recues, [de]: quand } }));
      } else if (quand > (sait().relance?.quand ?? 0)) {
        o.garder({ ...sait(), relance: { par: de, quand } });
        retours.renvoyer();
      }
      return true;
    },
  };
}
