// Ce qui ne tient pas dans localStorage, qui s'arrête à cinq millions de caractères : IndexedDB, une
// base par sorte de chose. Ce que le navigateur refuse reste en mémoire, la ligne de faits le dit, et
// l'écriture suivante le réessaie.

import { type Perte, appareil, ecrire, lire, neSeGardePas, noterUnRefus } from './etat';

const MAGASIN = 'fichiers';
const UN_MOIS_MS = 30 * 24 * 3600 * 1000;

/// Demande au navigateur de ne rien effacer d'ici quand la place manque : une feuille se garde des années.
/// Chrome et Safari décident seuls, selon qu'on ouvre souvent l'app : on redemande chaque mois. Firefox
/// pose la question, et retient un refus.
export function garderPourLongtemps(): void {
  if (!navigator.storage?.persist || Date.now() - (lire<number>('garder-demande') ?? 0) < UN_MOIS_MS) return;
  ecrire('garder-demande', Date.now());
  void navigator.storage.persist();
}

export interface Magasin<T> {
  /// Garde plusieurs choses d'un coup : toutes, ou aucune. Vrai une fois qu'elles sont écrites.
  garder: (choses: [cle: string, chose: T][]) => Promise<boolean>;
  lire: (cle: string) => Promise<T | undefined>;
  /// Tout ce qui est rangé sous une clé qui commence ainsi.
  lireTout: (debut: string) => Promise<T[]>;
  /// Tout ce que contient la base, avec les clés. Lève une erreur quand elle ne se lit pas.
  entrees: () => Promise<Map<string, T>>;
  cles: () => Promise<string[]>;
  effacer: (cles: string[]) => Promise<void>;
  /// Efface tout ce qui est rangé sous une clé qui commence ainsi.
  effacerTout: (debut: string) => Promise<void>;
}

// Les bases qui n'ont pas tout écrit. Dès qu'une autre écrit, elles réessaient.
const enRetard = new Map<string, () => Promise<void>>();

const sous = (debut: string) => IDBKeyRange.bound(debut, `${debut}\uffff`);

export function magasin<T>(nom: string): Magasin<T> {
  let base: Promise<IDBDatabase> | undefined;
  const pasEcrit = new Map<string, T>();

  const ouvrir = () =>
    (base ??= new Promise((ok, refus) => {
      const demande = indexedDB.open(`opl_proto_${appareil}_${nom}`, 1);
      demande.onupgradeneeded = () => demande.result.createObjectStore(MAGASIN);
      demande.onsuccess = () => {
        // Une version plus récente, dans un autre onglet, ne change la base que si personne ne la tient.
        demande.result.onversionchange = () => demande.result.close();
        ok(demande.result);
      };
      demande.onerror = () => refus(demande.error);
    }));
  async function essayer<R>(mode: IDBTransactionMode, geste: (m: IDBObjectStore) => IDBRequest<R> | void): Promise<R | undefined> {
    const transaction = (await ouvrir()).transaction(MAGASIN, mode);
    return new Promise((ok, refus) => {
      transaction.onabort = () => refus(transaction.error);
      const demande = geste(transaction.objectStore(MAGASIN));
      transaction.oncomplete = () => ok(demande?.result);
      // Sans attendre la suite : la page peut se fermer juste après.
      if (mode === 'readwrite') transaction.commit?.();
    });
  }
  // Un iPhone coupe la base d'une app restée longtemps derrière : elle se rouvre, et le geste se refait.
  const faire: typeof essayer = (mode, geste) =>
    essayer(mode, geste).catch((e) => {
      base = undefined;
      if (e?.name === 'QuotaExceededError') throw e;
      return essayer(mode, geste);
    });

  // La ligne de faits suit tout de suite : on peut fermer l'app dans la minute.
  const noter = (perte?: Perte) => {
    const avant = neSeGardePas();
    noterUnRefus(nom, perte);
    if (neSeGardePas() !== avant) dispatchEvent(new Event('place'));
  };
  async function toutEcrire(): Promise<void> {
    const lot = [...pasEcrit];
    if (!lot.length) return;
    try {
      await faire('readwrite', (m) => lot.forEach(([cle, chose]) => m.put(chose, cle)));
      for (const [cle, chose] of lot) if (pasEcrit.get(cle) === chose) pasEcrit.delete(cle);
      enRetard.delete(nom);
      noter();
      enRetard.forEach((reessayer) => void reessayer());
    } catch (e) {
      enRetard.set(nom, toutEcrire);
      noter((e as DOMException)?.name === 'QuotaExceededError' ? 'plein' : 'panne');
    }
  }
  let derniere = Promise.resolve();

  const entrees = async (debut = '') => {
    let cles: IDBRequest<IDBValidKey[]>;
    const choses = await faire<T[]>('readonly', (m) => {
      cles = m.getAllKeys(sous(debut));
      return m.getAll(sous(debut));
    });
    return new Map(cles!.result.map((cle, n) => [String(cle), choses![n]]));
  };
  const enAttente = (debut = '') => [...pasEcrit].filter(([cle]) => cle.startsWith(debut));

  return {
    // Une écriture à la fois : ce qui arrive entre-temps part ensemble dans la suivante.
    garder: async (choses) => {
      for (const [cle, chose] of choses) pasEcrit.set(cle, chose);
      await (derniere = derniere.then(toutEcrire));
      return choses.every(([cle]) => !pasEcrit.has(cle));
    },
    lire: async (cle) => pasEcrit.get(cle) ?? (await faire<T>('readonly', (m) => m.get(cle)).catch(() => undefined)),
    lireTout: async (debut) => [...new Map([...(await entrees(debut).catch(() => [])), ...enAttente(debut)]).values()],
    entrees: async () => new Map([...(await entrees()), ...pasEcrit]),
    cles: async () => [...((await faire('readonly', (m) => m.getAllKeys()).catch(() => [])) ?? []).map(String), ...pasEcrit.keys()],
    effacer: async (cles) => {
      for (const cle of cles) pasEcrit.delete(cle);
      if (cles.length) await faire('readwrite', (m) => cles.forEach((cle) => m.delete(cle))).catch(() => {});
    },
    effacerTout: async (debut) => {
      for (const [cle] of enAttente(debut)) pasEcrit.delete(cle);
      await faire('readwrite', (m) => m.delete(sous(debut))).catch(() => {});
    },
  };
}
