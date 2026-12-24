// Les relais effacent ce qu'ils gardent au bout de trente jours. Ce que la classe doit encore pouvoir
// lire repart avant, depuis l'appareil d'un responsable, quel qu'il soit : un apprenant arrive en
// décembre, un téléphone reste fermé tout l'été. L'appareil relit d'abord le fil et la porte. Il sait
// ainsi ce qu'un autre a retiré, et ce qu'un autre a déjà redonné.

import { donnerLeFichier } from './confier';
import type { ContexteEntier } from './contexte';
import type { ClasseGardee } from './etat';
import { TROIS_SEMAINES_MS, UN_JOUR, classesLues } from './lettres';
import { publierPorte, redonnerAuFil, sansCopieDepuis } from './publier';

const UN_JOUR_MS = UN_JOUR * 1000;
// Une classe a une centaine de textes à la fin d'une année. Tous d'un coup, ils bloqueraient la page, et un
// relais pourrait nous écarter.
const PAR_PAQUET = 10;

/// Un texte que le fil garde tant que la classe est ouverte, et le fichier qu'il annonce.
export interface SurLeFil {
  texte: string;
  arrivee: number;
  fichier?: string;
}

interface PourLEntretien {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  arrete: () => boolean;
  /// La porte, et ce qui voyage avec elle.
  aLaPorte: () => string[];
  surLeFil: () => SurLeFil[];
  /// Ce qui ne passe ni par l'une ni par l'autre.
  leReste: () => Promise<void>;
}

/// Regarde une fois par jour. Rend de quoi le faire à l'heure, chaque seconde.
export function lEntretien(o: PourLEntretien): () => void {
  const { coeur, relais } = o.ctx;
  const redonner = async () => {
    const { code, fil } = o.classe();
    for (const texte of o.aLaPorte()) if (sansCopieDepuis(texte, UN_JOUR_MS)) publierPorte(coeur, relais, code, texte);
    const paquet: SurLeFil[] = [];
    const partir = async () => {
      if (paquet.length && !o.arrete()) await redonnerAuFil(coeur, relais, fil!, paquet.splice(0));
    };
    for (const x of fil ? o.surLeFil() : []) {
      if (!sansCopieDepuis(x.texte, TROIS_SEMAINES_MS)) continue;
      // Le fichier d'abord, un seul à la fois : revoir le texte sur le fil dit que son fichier est
      // reparti. Celui que cet appareil n'a pas repart d'un autre.
      if (x.fichier && !(await donnerLeFichier(coeur, relais, x.fichier, x.arrivee))) continue;
      paquet.push(x);
      if (paquet.length === PAR_PAQUET) await partir();
      if (o.arrete()) return;
    }
    await partir();
    await o.leReste();
  };
  let derniereFois = 0;
  return () => {
    if (Date.now() - derniereFois < UN_JOUR_MS || !classesLues(relais)) return;
    derniereFois = Date.now();
    void redonner();
  };
}
