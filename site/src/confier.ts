// Les fichiers qu'un responsable confie aux relais, avec un document ou une annonce. Les relais les
// gardent trente jours. Tant que ce qu'ils accompagnent est en vigueur, un responsable les redonne au
// bout de trois semaines, pour l'apprenant qui arrive plus tard.

import type { CoeurEntier } from './coeur';
import { confierLeFichier, lireLeFichier, surLesRelais } from './fichiers';
import { TRENTE_JOURS, secondes } from './lettres';
import type { Relais } from './relais';

export const TROIS_SEMAINES_MS = 21 * 86_400_000;

/// `parti` apprend quand les relais ont eu un fichier en entier.
export function fichiersConfies(coeur: CoeurEntier, relais: Relais, parti: (fichier: string, quand: number) => void) {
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
  const donner = async (fichier: string, arrivee: number): Promise<number | undefined> => {
    const octets = await lireLeFichier(coeur.lire_fichier(fichier).empreinte);
    if (!octets) return undefined;
    await confierLeFichier(coeur, relais, fichier, octets, Math.max(Math.floor(arrivee / 1000), secondes()) + TRENTE_JOURS);
    return Date.now();
  };
  return {
    confier: (fichier: string, arrivee: number) => envoyer(fichier, () => donner(fichier, arrivee)),
    /// Redonne aux relais un fichier qu'ils ont depuis plus de trois semaines, et `avec` ce qu'il
    /// accompagne. Un autre responsable l'a peut-être déjà fait.
    redonner: (fichier: string, depuis: number, arrivee: number, avec: () => void = () => {}) =>
      envoyer(fichier, async () => {
        const limite = Date.now() - TROIS_SEMAINES_MS;
        if (depuis > limite) return undefined;
        const dejaLa = await surLesRelais(coeur, relais, fichier, Math.floor(limite / 1000));
        if (dejaLa) return dejaLa * 1000;
        avec();
        return donner(fichier, arrivee);
      }),
  };
}
