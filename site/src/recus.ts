// Ce que partagent les documents et les demandes sur le téléphone de l'apprenant : les ranger quand
// ils arrivent, et faire parvenir à chaque responsable ce qu'il a signé en retour.

import type { Coeur } from './coeur';
import type { Contexte } from './contexte';
import { type DansLaClasse, type Envoye, changerLe, depuisSonEntree, ranger, sansRecu } from './documents';
import type { ClasseGardee, Relance } from './etat';
import { type Lettre, boiteLue, envoyerPourUnMois } from './lettres';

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

interface Sorte<T> {
  tous: () => T[];
  garder: (liste: T[]) => void;
  lire: (ici: DansLaClasse, texte: string) => T;
  enRetour: (x: T) => EnRetour | undefined;
  parti: (x: T, parties: EnRetour['parties']) => T;
  leSuit?: (r: { role: string }, x: T) => boolean;
  lettre: (texte: string, quand: number) => Lettre;
}

export function lesRecus<T extends Envoye & { relance?: Relance }>(o: PourLesRecus, sorte: Sorte<T>) {
  const { coeur, relais } = o.ctx;
  const { tous, garder, enRetour, parti, leSuit = () => true } = sorte;
  const un = (id: string) => tous().find((x) => x.id === id);
  const responsables = () => o.porte().responsables.map((r) => r.cle);
  const changer = (id: string, change: (x: T) => T) => garder(changerLe(tous(), id, change));

  // Un reçu attend peut-être dans la boîte : rien ne repart avant qu'elle soit lue.
  let aRenvoyer = true;
  /// Part à chaque responsable qui le suit, et repart à celui qui n'a pas rendu de reçu.
  const envoyer = () => {
    const quand = Date.now();
    for (const x of tous()) {
      const signe = enRetour(x);
      const attendent = signe ? sansRecu(o.porte().responsables.filter((r) => leSuit(r, x)), signe, x.relance) : [];
      if (!signe || !attendent.length) continue;
      for (const r of attendent) envoyerPourUnMois(coeur, relais, r.boite, sorte.lettre(signe.texte, quand));
      changer(x.id, (y) => parti(y, { ...signe.parties, ...Object.fromEntries(attendent.map((r) => [r.cle, quand])) }));
    }
  };

  return {
    tous,
    un,
    responsables,
    changer,
    envoyer,
    recevoir: (texte: string, duFil: boolean): boolean => {
      const liste = ranger({ coeur, code: o.classe().code, responsables: responsables() }, sorte.lire, tous(), texte, duFil);
      if (typeof liste === 'boolean') return liste;
      garder(depuisSonEntree(liste, o.entree()));
      return true;
    },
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
