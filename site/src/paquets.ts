// Ce qu'un responsable garde d'une classe à part d'elle : les feuilles closes, et ce qui prouve les signatures des
// documents. Un appareil qui ne l'a pas le reçoit par paquets : un par mois de feuilles, un par document signé.

import type { Coeur } from './coeur';
import { desserrer, serrer } from './coffre';
import type { DocumentsEnvoyes, SignatureProuvee } from './documents-envoyes';
import { mesAppareils } from './etat';
import type { FeuilleProuvee } from './feuilles';
import type { FeuillesCloses } from './feuilles-closes';
import { attendreLeFichier, confierLeFichier } from './fichiers';
import { paquetsAttendus } from './mon-fil';
import type { Relais } from './relais';
import { lAppareil } from './vue';

export interface Paquet {
  feuilles?: FeuilleProuvee[];
  signatures?: SignatureProuvee[];
}
export interface Paquets {
  /// Leurs noms, du plus récent au plus ancien : ceux où quelque chose a changé depuis cette heure.
  noms: (depuis: number) => Promise<string[]>;
  /// Ceux qui regardent un autre responsable, chacun avec une empreinte : la même là où il y a la même chose.
  empreintes: (depuis: number, lui: { role: string }) => Promise<Record<string, string>>;
  lire: (nom: string) => Promise<Paquet>;
  /// Garde ce que cet appareil n'a pas, une fois vérifié. `dUnAutre` : il vient d'un autre responsable.
  ranger: (nom: string, paquet: Paquet, dUnAutre?: boolean) => Promise<void>;
}

const [FEUILLES, DOCUMENT] = ['feuilles', 'document'];
/// Celui-ci porte les signatures d'un document, qui doit déjà être là.
export const estDUnDocument = (nom: string): boolean => nom.startsWith(`${DOCUMENT} `);
/// Les mois de feuilles que nomment ces paquets : « 2026-11 ».
export const moisDe = (noms: string[]): string[] => noms.flatMap((nom) => (nom.startsWith(`${FEUILLES} `) ? [nom.slice(FEUILLES.length + 1)] : [])).sort();
export function lesPaquets(feuilles: FeuillesCloses, documents: DocumentsEnvoyes): Paquets {
  return {
    noms: async (depuis) => [...(await feuilles.moisDepuis(depuis)).map((mois) => `${FEUILLES} ${mois}`), ...documents.signesDepuis(depuis).map((id) => `${DOCUMENT} ${id}`)],
    lire: async (nom) => {
      const [sorte, quoi] = nom.split(' ');
      if (sorte !== FEUILLES) return { signatures: await documents.signaturesDe(quoi) };
      return { feuilles: (await feuilles.duMois(quoi)).map(({ journal, porte, preuves }) => ({ journal, porte, preuves })) };
    },
    empreintes: async (depuis, lui) => {
      const [mois, signes] = await Promise.all([feuilles.empreintesDepuis(depuis), documents.empreintesDepuis(depuis, lui)]);
      const nommes = (sorte: string, liste: [string, string][]) => liste.map(([quoi, empreinte]) => [`${sorte} ${quoi}`, empreinte.slice(0, 12)]);
      return Object.fromEntries([...nommes(FEUILLES, mois), ...nommes(DOCUMENT, signes)]);
    },
    ranger: async (nom, paquet, dUnAutre) => {
      const [sorte, quoi] = nom.split(' ');
      if (sorte === FEUILLES) await feuilles.ranger(paquet.feuilles ?? [], dUnAutre);
      if (sorte === DOCUMENT) await documents.rangerLesSignatures(quoi, paquet.signatures ?? []);
    },
  };
}
/// Les mois dont un autre appareil n'a pas encore donné les feuilles à celui-ci : « 2026-11 ».
export const moisAttendus = (code: string): string[] => moisDe(paquetsAttendus(code));

const leSeulAutre = () => {
  const autres = mesAppareils()?.autres ?? [];
  return autres.length === 1 ? autres[0] : undefined;
};
/// « ton téléphone », ou « un autre de tes appareils ».
export const lAutreAppareil = (): string => {
  const autre = leSeulAutre();
  return autre ? lAppareil('ton', autre.sorte) : 'un autre de tes appareils';
};
export const deLAutreAppareil = (): string => `${leSeulAutre() ? 'de ' : 'd’'}${lAutreAppareil()}`;

/// En autant de lots qu'il faut pour qu'aucun ne dépasse ce poids, en octets.
export function enLots<T>(choses: T[], auPlus: number): T[][] {
  const lots: T[][] = [];
  let poids = auPlus;
  for (const chose of choses) {
    const pese = new TextEncoder().encode(JSON.stringify(chose)).length;
    if (poids + pese > auPlus) {
      lots.push([]);
      poids = 0;
    }
    lots[lots.length - 1].push(chose);
    poids += pese;
  }
  return lots;
}

// Un fichier tient dans un million d'octets.
export const DANS_UN_FICHIER = 900_000;
/// Les parts d'un paquet qui tiennent chacune dans un fichier.
export const partsDuPaquet = ({ feuilles = [], signatures = [] }: Paquet): Paquet[] => [
  ...enLots(feuilles, DANS_UN_FICHIER).map((lot) => ({ feuilles: lot })),
  ...enLots(signatures, DANS_UN_FICHIER).map((lot) => ({ signatures: lot })),
];

/// Confie chaque part aux relais, serrée et chiffrée dans un fichier. Rend les textes qui les ouvrent, une fois
/// qu'ils y sont tous.
export async function enFichiers(coeur: Coeur, relais: Relais, parts: object[]): Promise<string[]> {
  const textes: string[] = [];
  for (const part of parts) {
    const octets = await serrer(JSON.stringify(part));
    const texte = coeur.nouveau_fichier('classe.json.gz', 'application/gzip', octets);
    await confierLeFichier(coeur, relais, texte, octets);
    textes.push(texte);
  }
  return textes;
}

// Les relais ont dit tout ce qu'ils ont, et plus aucun morceau n'arrive : au bout de ce temps, ils ne l'ont plus.
export const SANS_NOUVELLES_MS = 45_000;
/// Les parts que portent ces fichiers, ou rien quand les relais ne les ont plus.
export function desFichiers<T>(coeur: Coeur, relais: Relais, textes: string[]): Promise<T[] | undefined> {
  if (!textes.length) return Promise.resolve([]);
  return new Promise((ok, refus) => {
    const recus = new Map<string, Uint8Array>();
    let nouvelles = Date.now();
    const finir = () => {
      clearInterval(veille);
      for (const arreter of arrets) arreter();
      if (recus.size < textes.length) return ok(undefined);
      Promise.all(textes.map(async (texte) => JSON.parse(await desserrer(recus.get(texte)!)) as T)).then(ok, refus);
    };
    const veille = setInterval(() => {
      if (relais.aLu('fichiers') && Date.now() - nouvelles > SANS_NOUVELLES_MS) finir();
    }, 1000);
    const arrets = textes.map((texte) =>
      attendreLeFichier(
        coeur,
        relais,
        texte,
        (octets) => {
          recus.set(texte, octets);
          if (recus.size === textes.length) finir();
        },
        () => (nouvelles = Date.now()),
      ),
    );
  });
}
