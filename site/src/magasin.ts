// Ce qui ne tient pas dans localStorage, qui s'arrête à cinq millions de caractères : IndexedDB, une
// base par sorte de chose. Sans stockage, comme dans une fenêtre privée, tout vit le temps de la page.

import { appareil } from './etat';

const MAGASIN = 'fichiers';

export interface Magasin<T> {
  /// Garde plusieurs choses d'un coup : toutes, ou aucune.
  garder: (choses: [cle: string, chose: T][]) => Promise<void>;
  lire: (cle: string) => Promise<T | undefined>;
  cles: () => Promise<string[]>;
  effacer: (cles: string[]) => Promise<void>;
}

export function magasin<T>(nom: string): Magasin<T> {
  let base: Promise<IDBDatabase> | undefined;
  const enMemoire = new Map<string, T>();

  const ouvrir = () =>
    (base ??= new Promise((ok, refus) => {
      const demande = indexedDB.open(`opl_proto_${appareil}_${nom}`, 1);
      demande.onupgradeneeded = () => demande.result.createObjectStore(MAGASIN);
      demande.onsuccess = () => ok(demande.result);
      demande.onerror = () => refus(demande.error);
    }));
  async function faire<R>(mode: IDBTransactionMode, geste: (m: IDBObjectStore) => IDBRequest<R> | void): Promise<R | undefined> {
    const transaction = (await ouvrir()).transaction(MAGASIN, mode);
    return new Promise((ok, refus) => {
      const demande = geste(transaction.objectStore(MAGASIN));
      transaction.oncomplete = () => ok(demande?.result);
      transaction.onabort = () => refus(transaction.error);
    });
  }

  return {
    garder: (choses) =>
      faire('readwrite', (m) => choses.forEach(([cle, chose]) => m.put(chose, cle))).then(
        () => {},
        () => choses.forEach(([cle, chose]) => enMemoire.set(cle, chose)),
      ),
    lire: async (cle) => enMemoire.get(cle) ?? (await faire<T>('readonly', (m) => m.get(cle)).catch(() => undefined)),
    cles: async () => [...((await faire('readonly', (m) => m.getAllKeys()).catch(() => [])) ?? []).map(String), ...enMemoire.keys()],
    effacer: async (cles) => {
      for (const cle of cles) enMemoire.delete(cle);
      if (cles.length) await faire('readwrite', (m) => cles.forEach((cle) => m.delete(cle))).catch(() => {});
    },
  };
}
