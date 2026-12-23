// Les fichiers confiés aux relais, avec un document, une annonce ou une réponse. Les relais les gardent
// trente jours. Ceux qui vont avec un texte du fil repartent avec lui (entretien.ts). Les autres
// repartent au bout de trois semaines, tant que quelqu'un peut en avoir besoin.

import type { Coeur } from './coeur';
import { confierLeFichier, lireLeFichier, surLesRelais } from './fichiers';
import { TRENTE_JOURS, TROIS_SEMAINES_MS, secondes } from './lettres';
import type { Relais } from './relais';

/// Donne un fichier aux relais, qui le gardent trente jours après l'heure donnée. Rend quand ils l'ont eu
/// en entier, ou rien si cet appareil ne l'a pas.
export async function donnerLeFichier(coeur: Coeur, relais: Relais, fichier: string, arrivee: number): Promise<number | undefined> {
  const octets = await lireLeFichier(coeur.lire_fichier(fichier).empreinte);
  if (!octets) return undefined;
  await confierLeFichier(coeur, relais, fichier, octets, Math.max(Math.floor(arrivee / 1000), secondes()) + TRENTE_JOURS);
  return Date.now();
}

/// `parti` apprend quand les relais ont eu un fichier en entier.
export function fichiersConfies(coeur: Coeur, relais: Relais, parti: (fichier: string, quand: number) => void) {
  // Chaque fichier part une seule fois. Un envoi interrompu repart de zéro à l'ouverture suivante.
  const enRoute = new Set<string>();
  const envoyer = async (fichier: string, faire: () => Promise<number | undefined>) => {
    if (enRoute.has(fichier)) return;
    enRoute.add(fichier);
    try {
      const quand = await faire();
      if (quand) parti(fichier, quand);
    } catch {
      // Sans réseau, on ne sait pas ce que gardent les relais : on regardera à l'ouverture suivante.
    } finally {
      enRoute.delete(fichier);
    }
  };
  const donner = (fichier: string, arrivee: number) => donnerLeFichier(coeur, relais, fichier, arrivee);
  return {
    confier: (fichier: string, arrivee: number) => envoyer(fichier, () => donner(fichier, arrivee)),
    /// Redonne aux relais un fichier qu'ils ont depuis plus de trois semaines. Un autre appareil l'a
    /// peut-être déjà fait : ils disent s'ils en ont un plus récent.
    redonner: (fichier: string, depuis: number, arrivee: number) =>
      envoyer(fichier, async () => {
        const limite = Date.now() - TROIS_SEMAINES_MS;
        if (depuis > limite) return undefined;
        const dejaLa = await surLesRelais(coeur, relais, fichier, Math.floor(limite / 1000));
        return dejaLa ? dejaLa * 1000 : donner(fichier, arrivee);
      }),
  };
}
