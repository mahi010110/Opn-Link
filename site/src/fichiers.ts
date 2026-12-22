// Les fichiers joints. L'appareil les garde dans IndexedDB, sous leur empreinte : localStorage
// s'arrête à cinq millions de caractères, trois photos. Entre les appareils, ils passent par les
// relais, en morceaux que le cœur chiffre.

import type { Coeur } from './coeur';
import { appareil, classes, ecrire } from './etat';
import { ecouterLesMorceaux, publierLesMorceaux } from './lettres';
import type { Relais } from './relais';

const MAGASIN = 'fichiers';
let base: Promise<IDBDatabase> | undefined;
// Sans stockage, comme dans une fenêtre privée, un fichier vit le temps de la page.
const enMemoire = new Map<string, Uint8Array>();

const ouvrir = () =>
  (base ??= new Promise((ok, refus) => {
    const demande = indexedDB.open(`opl_proto_${appareil}_fichiers`, 1);
    demande.onupgradeneeded = () => demande.result.createObjectStore(MAGASIN);
    demande.onsuccess = () => ok(demande.result);
    demande.onerror = () => refus(demande.error);
  }));

async function faire<T>(mode: IDBTransactionMode, geste: (m: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const transaction = (await ouvrir()).transaction(MAGASIN, mode);
  return new Promise((ok, refus) => {
    const demande = geste(transaction.objectStore(MAGASIN));
    transaction.oncomplete = () => ok(demande.result);
    transaction.onabort = () => refus(transaction.error);
  });
}

export async function garderLeFichier(empreinte: string, octets: Uint8Array): Promise<void> {
  try {
    await faire('readwrite', (m) => m.put(octets, empreinte));
  } catch {
    enMemoire.set(empreinte, octets);
  }
  ecrire('fichiers', true);
}

export async function lireLeFichier(empreinte: string): Promise<Uint8Array | undefined> {
  try {
    return enMemoire.get(empreinte) ?? (await faire('readonly', (m) => m.get(empreinte)));
  } catch {
    return undefined;
  }
}

/// Efface les fichiers qu'aucune classe de l'appareil ne cite plus, et ceux que l'apprenant n'a
/// plus besoin de garder : un responsable les a reçus (règle 9). Rend les empreintes de ceux qui
/// restent.
export async function balayer(coeur: Coeur): Promise<Set<string>> {
  // Les fichiers d'abord : celui qui s'ajoute pendant ce temps n'est pas dans la liste.
  const gardes = new Set([...(await faire('readonly', (m) => m.getAllKeys()).catch(() => [])).map(String), ...enMemoire.keys()]);
  const cites = new Set(classes().flatMap((c) => (c.justifications ?? []).flatMap((j) => (j.justificatif && !j.recu ? [coeur.lire_fichier(j.justificatif).empreinte] : []))));
  for (const empreinte of gardes) {
    if (cites.has(empreinte)) continue;
    gardes.delete(empreinte);
    enMemoire.delete(empreinte);
    await faire('readwrite', (m) => m.delete(empreinte)).catch(() => {});
  }
  if (!cites.size) ecrire('fichiers', null);
  return gardes;
}

/// Confie un fichier aux relais. La promesse se tient quand il est parti en entier.
export const confierLeFichier = (coeur: Coeur, relais: Relais, texte: string, octets: Uint8Array): Promise<void> =>
  publierLesMorceaux(coeur, relais, coeur.lire_fichier(texte).etiquette, coeur.morceaux_du_fichier(texte, octets));

/// Attend un fichier, et le rend une fois entier et vérifié. Rend de quoi arrêter d'attendre.
export function attendreLeFichier(coeur: Coeur, relais: Relais, texte: string, rappel: (octets: Uint8Array) => void): () => void {
  const arrivage = new coeur.Arrivage(texte);
  const arreter = ecouterLesMorceaux(relais, coeur.lire_fichier(texte).etiquette, (morceau) => {
    try {
      if (arrivage.ajouter(morceau)) return;
      const octets = arrivage.octets();
      arreter();
      rappel(octets);
    } catch {
      // Un morceau qui n'est pas de ce fichier ne compte pas.
    }
  });
  return arreter;
}
