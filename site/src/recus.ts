// Ce que partagent les documents, les demandes et le suivi de la recherche sur le téléphone de
// l'apprenant : ranger ce qui arrive, et faire parvenir à chaque responsable ce qu'il a signé en retour.

import type { Coeur } from './coeur';
import type { Contexte } from './contexte';
import { type DansLaClasse, type Envoye, changerLe, depuisSonEntree, ranger, sansRecu } from './documents';
import type { ClasseGardee, Relance } from './etat';
import { type Lettre, boiteLue, envoyerPourUnMois } from './lettres';
import { charger } from './pages';

export interface PourLesRecus {
  ctx: Contexte;
  classe: () => ClasseGardee;
  porte: () => ReturnType<Coeur['lire_porte']>;
  /// Le jour où l'apprenant est entré dans la classe.
  entree: () => string;
}

/// Ce qu'il a signé en retour : quand c'est parti à chaque responsable, puis quand il l'a reçu.
interface EnRetour {
  texte: string;
  parties: Record<string, number>;
  recues?: Record<string, number>;
}

interface Retours<T> {
  tous: () => T[];
  enRetour: (x: T) => EnRetour | undefined;
  /// Note à qui c'est parti.
  parti: (x: T, parties: EnRetour['parties']) => void;
  leSuit?: (r: { role: string }, x: T) => boolean;
  relance: (x: T) => Relance | undefined;
  lettre: (texte: string, quand: number) => Lettre;
}

/// Ce que l'apprenant signe part à chaque responsable qui le suit, et repart à celui qui n'a pas rendu
/// de reçu.
export function lesRetours<T>(o: PourLesRecus, { tous, enRetour, parti, leSuit = () => true, relance, lettre }: Retours<T>) {
  const { coeur, relais } = o.ctx;
  const responsables = () => o.porte().responsables.map((r) => r.cle);
  // Un reçu attend peut-être dans la boîte : rien ne repart avant qu'elle soit lue.
  let aRenvoyer = true;
  const envoyer = () => {
    const quand = Date.now();
    for (const x of tous()) {
      const signe = enRetour(x);
      const attendent = signe ? sansRecu(o.porte().responsables.filter((r) => leSuit(r, x)), signe, relance(x)) : [];
      if (!signe || !attendent.length) continue;
      for (const r of attendent) envoyerPourUnMois(coeur, relais, r.boite, lettre(signe.texte, quand));
      parti(x, { ...signe.parties, ...Object.fromEntries(attendent.map((r) => [r.cle, quand])) });
    }
  };
  return {
    responsables,
    envoyer,
    /// Ce qu'un responsable lui écrit, signé, ou rien si ce n'en est pas un.
    ouvrir: (lettre: string) => {
      try {
        const { de, quand, contenu } = coeur.lire_entre_responsables(o.classe().code, lettre, responsables());
        return { de, quand, dit: JSON.parse(contenu) };
      } catch {
        return undefined;
      }
    },
    /// La classe a un nouveau responsable, ou on lui redemande : tout se vérifie de nouveau.
    renvoyer: () => {
      aRenvoyer = true;
    },
    /// Rend vrai une fois, quand il est temps de renvoyer.
    chaqueSeconde: (): boolean => {
      if (!aRenvoyer || !boiteLue(relais)) return false;
      aRenvoyer = false;
      envoyer();
      return true;
    },
  };
}

/// Les fichiers joints à ce qu'il signe. Les relais les gardent trente jours : tant qu'un responsable ne
/// les a pas reçus, ils leur reviennent. `parti` apprend quand les relais en ont eu un en entier.
export function lesFichiersJoints(o: PourLesRecus, tous: () => { fichier?: string; publie?: number; recues?: Record<string, number> }[], parti: (fichier: string, quand: number) => void): () => Promise<void> {
  let confies: ReturnType<typeof import('./confier').fichiersConfies> | undefined;
  return async () => {
    const attendus = tous().filter((x) => x.fichier && o.porte().responsables.some((r) => !x.recues?.[r.cle]));
    if (!attendus.length) return;
    const { fichiersConfies } = await charger(() => import('./confier'));
    confies ??= fichiersConfies(o.ctx.coeur, o.ctx.relais, parti);
    for (const { fichier, publie } of attendus) void (publie ? confies.redonner(fichier!, publie, Date.now()) : confies.confier(fichier!, Date.now()));
  };
}

interface Sorte<T> extends Omit<Retours<T>, 'parti' | 'relance'> {
  garder: (liste: T[]) => void;
  lire: (ici: DansLaClasse, texte: string) => T;
  parti: (x: T, parties: EnRetour['parties']) => T;
}

export function lesRecus<T extends Envoye & { relance?: Relance }>(o: PourLesRecus, sorte: Sorte<T>) {
  const { tous, garder } = sorte;
  const changer = (id: string, change: (x: T) => T) => garder(changerLe(tous(), id, change));
  const retours = lesRetours<T>(o, { ...sorte, parti: (x, parties) => changer(x.id, (y) => sorte.parti(y, parties)), relance: (x) => x.relance });
  return {
    ...retours,
    tous,
    un: (id: string) => tous().find((x) => x.id === id),
    changer,
    recevoir: (texte: string, duFil: boolean): boolean => {
      const liste = ranger({ coeur: o.ctx.coeur, code: o.classe().code, responsables: retours.responsables() }, sorte.lire, tous(), texte, duFil);
      if (typeof liste === 'boolean') return liste;
      garder(depuisSonEntree(liste, o.entree()));
      return true;
    },
  };
}
