// Les fichiers joints. L'appareil les garde à part, sous leur empreinte (magasin.ts). Entre les
// appareils, ils passent par les relais, en morceaux que le cœur chiffre.

import { jointDe } from './annonces';
import type { Coeur } from './coeur';
import { garde } from './documents';
import { type ClasseGardee, classes, ecrire } from './etat';
import { ecouterLesMorceaux, publierLesMorceaux } from './lettres';
import { magasin } from './magasin';
import type { Relais } from './relais';

const fichiers = magasin<Uint8Array>('fichiers');

export const garderLeFichier = (empreinte: string, octets: Uint8Array): Promise<void> => garderLesFichiers([[empreinte, octets]]);
/// Garde plusieurs fichiers d'un coup, tant que la classe ne les cite pas encore : gardés un à un, le
/// premier s'effacerait si l'appareil balayait entre deux.
export async function garderLesFichiers(plusieurs: [empreinte: string, octets: Uint8Array][]): Promise<void> {
  await fichiers.garder(plusieurs);
  ecrire('fichiers', true);
}

export const lireLeFichier = (empreinte: string): Promise<Uint8Array | undefined> => fichiers.lire(empreinte);

/// Les fichiers dont une classe a besoin. Un justificatif que l'apprenant a fait parvenir ne reste pas sur son téléphone.
export const cites = (c: ClasseGardee): string[] => [
  ...(c.justifications ?? []).flatMap((j) => (j.justificatif && !j.recu ? [j.justificatif] : [])),
  ...(c.documents ?? []).filter(garde).map((d) => d.fichier),
  ...(c.envoiEnAttente?.documents ?? []).map((d) => d.fichier),
  ...[...(c.supports ?? []).filter((s) => !s.retrait), c.supportEnAttente].flatMap((s) => s?.fichier ?? []),
  ...(c.demandesSuivies ?? []).flatMap((d) => [d.reponse, ...Object.values(d.reponses ?? {})].flatMap((r) => r?.fichier ?? [])),
  ...[...(c.maRecherche?.points ?? []), ...Object.values(c.recherches?.points ?? {}).flat()].flatMap((p) => p.fichier ?? []),
  ...[...(c.annoncesDeLaClasse ?? []).map(jointDe), c.annonceEnAttente?.joint].flatMap((texte) => texte ?? []),
];

/// Efface les fichiers qui ne servent plus à aucune classe de l'appareil (règle 9). Rend les
/// empreintes de ceux qui restent.
export async function balayer(coeur: Coeur): Promise<Set<string>> {
  // Les fichiers d'abord : celui qui s'ajoute pendant ce temps n'est pas dans la liste.
  const gardes = await fichiers.cles();
  // D'une classe d'un responsable, tant que la base n'est pas relue, on ne sait pas quels fichiers elle cite.
  if (classes().some((c) => c.enBase)) return new Set(gardes);
  const utiles = new Set(classes().flatMap(cites).map((texte) => coeur.lire_fichier(texte).empreinte));
  await fichiers.effacer(gardes.filter((empreinte) => !utiles.has(empreinte)));
  if (!utiles.size) ecrire('fichiers', null);
  return new Set(gardes.filter((empreinte) => utiles.has(empreinte)));
}

/// Confie un fichier aux relais, sept jours ou jusqu'à l'heure donnée, en secondes. La promesse se
/// tient quand il est parti en entier.
export const confierLeFichier = (coeur: Coeur, relais: Relais, texte: string, octets: Uint8Array, jusqua?: number): Promise<void> =>
  publierLesMorceaux(coeur, relais, coeur.lire_fichier(texte).etiquette, coeur.morceaux_du_fichier(texte, octets), jusqua);

/// Quand un fichier est parti sur les relais, s'ils l'ont encore en entier, envoyé depuis l'heure
/// donnée. Les deux heures sont en secondes.
export async function surLesRelais(coeur: Coeur, relais: Relais, texte: string, depuis: number): Promise<number | undefined> {
  const morceaux = await relais.chercher({ kinds: [8571], '#x': [coeur.lire_fichier(texte).etiquette], since: depuis });
  const arrivage = new coeur.Arrivage(texte);
  const entier = morceaux.some((e) => {
    try {
      return arrivage.ajouter(e.content) === 0;
    } catch {
      return false; // Un morceau qui n'est pas de ce fichier.
    }
  });
  return entier ? Math.min(...morceaux.map((e) => e.created_at)) : undefined;
}

/// Attend un fichier, et le rend une fois entier et vérifié. `avance` apprend l'arrivée de chaque morceau. Rend de
/// quoi arrêter d'attendre.
export function attendreLeFichier(coeur: Coeur, relais: Relais, texte: string, rappel: (octets: Uint8Array) => void, avance?: () => void): () => void {
  const arrivage = new coeur.Arrivage(texte);
  const arreter = ecouterLesMorceaux(relais, coeur.lire_fichier(texte).etiquette, (morceau) => {
    try {
      const manquent = arrivage.ajouter(morceau);
      avance?.();
      if (manquent) return;
      const octets = arrivage.octets();
      arreter();
      rappel(octets);
    } catch {
      // Un morceau qui n'est pas de ce fichier ne compte pas.
    }
  });
  return arreter;
}

// Ce qu'attend l'appareil, toutes classes confondues, et depuis quand.
const attente = new Map<string, number>();
/// Les fichiers qui se font attendre depuis plus longtemps que ça.
export const attendusDepuis = (ms: number): string[] => [...attente].flatMap(([texte, depuis]) => (Date.now() - depuis > ms ? [texte] : []));

/// Les fichiers que cet appareil attend des relais. `suivre` reçoit la liste de ceux qui manquent, et
/// `arriver` apprend lequel vient d'être gardé, entier.
export function fichiersAttendus(coeur: Coeur, relais: Relais, arriver: (texte: string) => void): { suivre: (textes: string[]) => void } {
  const attendus = new Map<string, () => void>();
  return {
    suivre: (textes) => {
      for (const [texte, arreter] of attendus) {
        if (textes.includes(texte)) continue;
        arreter();
        attendus.delete(texte);
        attente.delete(texte);
      }
      for (const texte of textes) {
        if (attendus.has(texte)) continue;
        const garderPuisDire = async (octets: Uint8Array) => {
          attente.delete(texte);
          await garderLeFichier(coeur.lire_fichier(texte).empreinte, octets);
          if (attendus.delete(texte)) arriver(texte);
        };
        attente.set(texte, Date.now());
        attendus.set(texte, attendreLeFichier(coeur, relais, texte, garderPuisDire));
      }
    },
  };
}
