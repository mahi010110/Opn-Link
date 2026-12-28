// Le coffre : la copie des classes d'une personne, que les relais gardent et que sa phrase de secours rouvre.
// Un morceau dit qui tient sa place et quelles classes elle suit, et chaque classe a le sien. Les formats sont
// dans docs/contrat.md, « Le coffre ».

import type { Coeur, Phrase } from './coeur';
import type { Contexte } from './contexte';
import type { ClasseGardee, Moi, Place, Secours } from './etat';
import type { EvenementNostr, Relais } from './relais';
import { nomCorrige } from './responsables';

export const SORTE = 30078;
export const MOI = 'moi';

export interface MorceauDeMoi {
  v: 1;
  t: 'moi';
  place: Place;
  /// Les clés de l'appareil. Un appareil d'avant la phrase a tiré les siennes au hasard.
  cles: string;
  nom?: Moi;
  /// Les codes de ses classes, dans l'ordre où l'appareil les suit.
  classes: string[];
}
export interface MorceauDeClasse {
  v: 1;
  t: 'classe';
  classe: ClasseGardee;
}

/// Une copie relue. `manquent` : combien de ses classes les relais n'ont pas rendues.
export interface Copie {
  moi: MorceauDeMoi;
  classes: ClasseGardee[];
  manquent: number;
  /// Quand elle est partie, en millisecondes.
  quand: number;
  morceaux: NonNullable<Secours['morceaux']>;
}

/// Le nom de la personne dans une classe, tel que les autres le voient.
export function sonNom(ctx: Contexte, { code, porte, role, acceptation, demande, nom, noms }: ClasseGardee): { prenom: string; nom: string } {
  const { coeur, moi } = ctx;
  if (nom) return coeur.lire_correction_de_nom(code, nom);
  const { responsables } = coeur.lire_porte(code, porte);
  const saLigne = role === 'apprenant' ? undefined : responsables.find((r) => r.cle === moi.cle());
  const lui = saLigne ?? (acceptation ? coeur.lire_acceptation(code, acceptation, responsables.map((r) => r.cle)) : coeur.lire_demande(code, demande!));
  return nomCorrige(ctx, code, noms, lui);
}

const hexadecimal = (octets: Uint8Array): string => [...octets].map((o) => o.toString(16).padStart(2, '0')).join('');
export const nouvellePlace = (depuis: number): Place => ({ id: hexadecimal(crypto.getRandomValues(new Uint8Array(8))), depuis });
/// Deux appareils qui se croient chacun à la place tombent d'accord : la plus récente l'emporte.
export const passeDevant = (a: Place, b: Place): boolean => a.depuis > b.depuis || (a.depuis === b.depuis && a.id > b.id);

export const empreinteDe = async (texte: string): Promise<string> => hexadecimal(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte))));

const parLeFlux = async (octets: Uint8Array<ArrayBuffer>, flux: GenericTransformStream): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(flux as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());

/// Un morceau en octets, compressé si le navigateur sait le faire. Un JSON commence par une accolade, un gzip
/// par 1f : à la lecture, le premier octet dit lequel c'est.
export async function serrer(texte: string): Promise<Uint8Array> {
  const octets = new TextEncoder().encode(texte);
  return typeof CompressionStream === 'undefined' ? octets : parLeFlux(octets, new CompressionStream('gzip'));
}
async function desserrer(octets: Uint8Array): Promise<string> {
  if (octets[0] !== 0x1f) return new TextDecoder().decode(octets);
  if (typeof DecompressionStream === 'undefined') throw new Error('navigateur-ancien');
  return new TextDecoder().decode(await parLeFlux(new Uint8Array(octets), new DecompressionStream('gzip')));
}

/// Un morceau relu, ou rien s'il a été vidé. Il vient peut-être d'une version plus récente.
async function relire<T extends { v: 1 }>(octets: Uint8Array): Promise<{ morceau: T; texte: string } | undefined> {
  if (!octets.length) return undefined;
  const texte = await desserrer(octets);
  const morceau = JSON.parse(texte) as T;
  if (morceau.v !== 1) throw new Error('version-plus-recente');
  return { morceau, texte };
}

/// Ce que les relais gardent sous une phrase, ou rien. Vingt classes pèsent un million de caractères : la
/// recherche leur laisse plus de temps qu'à une porte.
export async function lireLaCopie(coeur: Coeur, relais: Relais, phrase: Phrase): Promise<Copie | undefined> {
  const coffre = phrase.coffre();
  const derniers = new Map<string, EvenementNostr>();
  for (const e of await relais.chercher({ kinds: [SORTE], authors: [coffre.auteur()] }, 15_000)) {
    const d = e.tags.find(([nom]) => nom === 'd')?.[1] ?? '';
    if (e.created_at > (derniers.get(d)?.created_at ?? 0)) derniers.set(d, e);
  }
  const ouvrir = async <T extends { v: 1 }>(nom: string) => {
    const e = derniers.get(coffre.etiquette(nom));
    const lu = e && (await relire<T>(coffre.ouvrir(e.content)));
    return lu && { morceau: lu.morceau, garde: { empreinte: await empreinteDe(lu.texte), quand: e.created_at } };
  };
  const lu = await ouvrir<MorceauDeMoi>(MOI);
  if (!lu) return undefined;
  const morceaux: Copie['morceaux'] = {};
  const classes: ClasseGardee[] = [];
  for (const code of lu.morceau.classes) {
    const classe = await ouvrir<MorceauDeClasse>(code);
    if (!classe) continue;
    classes.push(classe.morceau.classe);
    morceaux[code] = classe.garde;
  }
  const quand = Math.max(...[lu.garde, ...Object.values(morceaux)].map((g) => g.quand)) * 1000;
  return { moi: lu.morceau, classes, manquent: lu.morceau.classes.length - classes.length, quand, morceaux };
}
