// La documentation, sur le téléphone de l'apprenant : la liste arrive avec le fil de la classe, et un
// fichier ne vient que si on l'ouvre. Il reste ensuite sur le téléphone, pour le relire sans réseau.

import { enCours, lireUnSupport, noterCeuxQuiSontLa, ranger } from './documents';
import type { SupportGarde } from './etat';
import type { PourLesRecus } from './recus';

export interface PourLesSupportsRecus extends Omit<PourLesRecus, 'entree'> {
  /// Les garde sur ce téléphone, et redessine ce qui les montre.
  garder: (supports: SupportGarde[]) => void;
}

export type SupportsRecus = ReturnType<typeof lesSupportsRecus>;

export function lesSupportsRecus(o: PourLesSupportsRecus) {
  const { coeur } = o.ctx;
  const tous = (): SupportGarde[] => o.classe().supports ?? [];
  const enVigueur = () => tous().filter((s) => enCours(s));
  const demandes = new Set<string>();
  return {
    tous,
    /// Le dernier arrivé d'abord.
    enVigueur: () => enVigueur().sort((a, b) => b.arrivee - a.arrivee || b.quand - a.quand),
    recevoirDuFil: (texte: string): boolean => {
      const responsables = o.porte().responsables.map((r) => r.cle);
      const liste = ranger({ coeur, code: o.classe().code, responsables }, lireUnSupport, tous(), texte, true);
      if (typeof liste === 'boolean') return liste;
      o.garder(liste);
      return true;
    },
    /// Fait venir son fichier.
    demander: (id: string) => {
      demandes.add(id);
      o.garder(tous());
    },
    manquants: () => enVigueur().flatMap((s) => (s.fichier && !s.arrive && demandes.has(s.id) ? [s.fichier] : [])),
    fichiersLa: (la: (fichier: string) => boolean) => {
      const supports = noterCeuxQuiSontLa(coeur, tous(), la);
      if (supports) o.garder(supports);
    },
  };
}
