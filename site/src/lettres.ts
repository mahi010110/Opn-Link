// Ce qui passe entre les appareils : les lettres scellées dans la boîte du destinataire,
// et la porte de la classe, chiffrée par son code.

import type { Appareil, Coeur } from './coeur';
import type { ClasseGardee } from './etat';
import type { Relais } from './relais';

export type Lettre =
  | { v: 1; t: 'entree'; code: string; demande: string; reprise?: true }
  | { v: 1; t: 'admis'; code: string; porte: string; fil: string; acceptation: string }
  | { v: 1; t: 'classe'; classe: ClasseGardee }
  | { v: 1; t: 'montrer'; code: string; quoi: 'rejoindre' | 'rien'; quand?: number }
  | { v: 1; t: 'ensemble'; code: string; quoi?: 'demande'; titre: string; fait: number; total: number; quand: number }
  | { v: 1; t: 'appel'; code?: string; journal: string; secret: string }
  | { v: 1; t: 'presence'; presence: string }
  | { v: 1; t: 'recu'; seance: string; quand: number; par: string }
  | { v: 1; t: 'refus'; seance: string; raison: string; de?: string; presence?: string }
  | { v: 1; t: 'compte'; seance: string; presents: number; inscrits: number }
  | { v: 1; t: 'clos'; seance: string; presents: number; absents: number; quand: number }
  | { v: 1; t: 'reouvert'; seance: string }
  | { v: 1; t: 'adjoint'; code: string; demande: string; jeton: string }
  | { v: 1; t: 'nom'; code: string; correction: string }
  | { v: 1; t: 'responsables'; code: string; porte: string; passations: string[]; lettre: string }
  | { v: 1; t: 'message'; code: string; message: string }
  | { v: 1; t: 'feuille'; code: string; journal: string; porte?: string }
  | { v: 1; t: 'justification'; code: string; justification: string }
  | { v: 1; t: 'arrive'; code: string; etiquette: string; empreinte: string }
  | { v: 1; t: 'suivi'; code: string; lettre: string }
  | { v: 1; t: 'correction'; code: string; lettre: string }
  | { v: 1; t: 'identite'; code: string; identite: string }
  | { v: 1; t: 'document'; code: string; document: string }
  | { v: 1; t: 'relance'; code: string; document: string; lettre: string }
  | { v: 1; t: 'signature'; code: string; signature: string; quand: number }
  | { v: 1; t: 'recu-signature'; code: string; recu: string }
  | { v: 1; t: 'contreseing'; code: string; cle: string; contreseing: string }
  | { v: 1; t: 'demande-suivie'; code: string; demande: string }
  | { v: 1; t: 'relance-demande'; code: string; demande: string; lettre: string }
  | { v: 1; t: 'reponse'; code: string; reponse: string; quand: number }
  | { v: 1; t: 'recu-reponse'; code: string; lettre: string }
  | { v: 1; t: 'point'; code: string; point: string; quand: number }
  | { v: 1; t: 'recu-point'; code: string; lettre: string }
  | { v: 1; t: 'relance-recherche'; code: string; lettre: string };
/// Une lettre d'une sorte.
export type Recue<T extends Lettre['t']> = Extract<Lettre, { t: T }>;

export const UN_JOUR = 24 * 3600;
const SEPT_JOURS = 7 * UN_JOUR;
// Le prochain cours peut être à plusieurs semaines, en alternance : le fil se relit sur huit.
const HUIT_SEMAINES = 56 * UN_JOUR;
export const TRENTE_JOURS = 30 * UN_JOUR;
/// Ce qui sert encore repart au bout de trois semaines : les relais l'effacent au bout de trente jours.
export const TROIS_SEMAINES_MS = 21 * UN_JOUR * 1000;
export const secondes = () => Math.floor(Date.now() / 1000);

/// Scelle une lettre pour une boîte et la confie aux relais, qui la gardent sept jours, ou jusqu'à
/// l'heure donnée, en secondes.
export function envoyer(coeur: Coeur, relais: Relais, boite: string, lettre: Lettre, jusqua = secondes() + SEPT_JOURS): void {
  const maintenant = secondes();
  const scellee = coeur.sceller(boite, JSON.stringify(lettre));
  relais.publier(coeur.evenement_nostr(coeur.etiquette_de_boite(boite), jusqua, scellee, maintenant));
}

/// Une lettre qui attend un appareil éteint plusieurs semaines : les relais la gardent trente jours
/// après l'heure donnée, et chaque appareil relit sa boîte sur trente jours.
export function envoyerPourUnMois(coeur: Coeur, relais: Relais, boite: string, lettre: Lettre, depuis = Date.now()): void {
  envoyer(coeur, relais, boite, lettre, Math.max(Math.floor(depuis / 1000), secondes()) + TRENTE_JOURS);
}

/// Un message privé reste trente jours après son arrivée : un apprenant en entreprise trois
/// semaines le reçoit encore à son retour.
export function envoyerUnMessage(coeur: Coeur, relais: Relais, boite: string, code: string, message: string, arrivee: number): void {
  envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'message', code, message }, arrivee);
}

// Bien plus que ce que les responsables et les apprenants d'une classe s'écrivent en un mois sans se
// connaître : de quoi borner ce que quelqu'un enverrait pour remplir la mémoire.
const EN_SUSPENS = 200;

/// Les relais rendent le plus récent d'abord : une lettre peut arriver avant celle qui présente son
/// auteur, et la porte d'un nouveau chef avant la passation. Ce que `lire` ne peut pas juger, en
/// rendant `false`, attend, et se relit à chaque `relire`, quand l'appareil en sait plus.
export function quiAttend<T>(lire: (x: T) => boolean): { lire: (x: T) => void; relire: () => void; enAttente: () => T[] } {
  let attente = new Set<T>();
  const recevoir = (x: T) => {
    if (lire(x)) return;
    attente.add(x);
    if (attente.size > EN_SUSPENS) attente.delete(attente.values().next().value!);
  };
  return {
    lire: recevoir,
    relire: () => {
      const avant = attente;
      attente = new Set();
      for (const x of avant) recevoir(x);
    },
    enAttente: () => [...attente],
  };
}

// Un seul abonnement par sorte, pour toutes les classes de l'appareil : la boîte, les fils, les
// portes. Les relais en acceptent de 20 à 200 par connexion (docs/questions-ouvertes.md), et un
// appareil suit jusqu'à vingt classes. Chaque classe s'y inscrit, et chacune ne garde que ce qui est pour elle.
const lecteursDeLettres = new Set<(l: Lettre) => void>();
let boiteEcoutee = false;
/// Donne des lettres aux classes de l'appareil : celles qui arrivent, ou celles d'une classe qui
/// n'était pas encore ouverte.
export const distribuer = (lettres: Lettre[]): void => lettres.forEach((l) => [...lecteursDeLettres].forEach((lecteur) => lecteur(l)));

/// Les lettres de la boîte de cet appareil, celles du mois : un message privé reste trente jours
/// sur les relais, les autres lettres sept. Rend de quoi arrêter de les lire.
export function recevoir(coeur: Coeur, relais: Relais, appareil: Appareil, rappel: (l: Lettre) => void): () => void {
  lecteursDeLettres.add(rappel);
  if (!boiteEcoutee) {
    boiteEcoutee = true;
    relais.ecouter('boite', { kinds: [8571], '#x': [coeur.etiquette_de_boite(appareil.boite())], since: secondes() - TRENTE_JOURS }, (e) => {
      let lettre: Lettre;
      try {
        lettre = JSON.parse(appareil.ouvrir(e.content));
      } catch {
        return; // Une lettre qui ne s'ouvre pas n'était pas pour nous.
      }
      if (lettre?.v === 1) distribuer([lettre]);
    });
  }
  return () => lecteursDeLettres.delete(rappel);
}

/// Les lettres que les relais gardaient pour cet appareil sont toutes lues : il sait ce que les
/// autres ont décidé pendant qu'il était fermé.
export const boiteLue = (relais: Relais): boolean => relais.aLu('boite');
/// De même pour ce que les relais gardaient sur le fil et à la porte de ses classes.
export const classesLues = (relais: Relais): boolean => relais.aLu('fils') && relais.aLu('portes');

export const etiquetteDe = (e: { tags?: string[][] }) => e.tags?.find((t) => t[0] === 'x')?.[1] ?? '';

/// Lit ce qui arrive, avec l'heure où c'est parti, en secondes.
type Lecteur = (texte: string, quand: number) => void;

/// Un abonnement qui suit plusieurs étiquettes. Les inscriptions d'un même instant partent en une
/// seule demande aux relais, qui remplace la précédente.
function abonnementPartage(relais: Relais, id: string, depuis: number) {
  const inscrits = new Map<string, Lecteur>();
  let prevu = false;
  const demander = () => {
    prevu = false;
    relais.ecouter(id, { kinds: [8571], '#x': [...inscrits.keys()], since: secondes() - depuis }, (e) => inscrits.get(etiquetteDe(e))?.(e.content, e.created_at));
  };
  return (etiquette: string, rappel: Lecteur): (() => void) => {
    inscrits.set(etiquette, rappel);
    if (!prevu) {
      prevu = true;
      queueMicrotask(demander);
    }
    return () => {
      if (inscrits.get(etiquette) === rappel) inscrits.delete(etiquette);
    };
  };
}
let fils: ReturnType<typeof abonnementPartage> | undefined;
let portes: ReturnType<typeof abonnementPartage> | undefined;
let fichiers: ReturnType<typeof abonnementPartage> | undefined;

/// Ce qui arrive sur le fil de la classe, déchiffré. Celui qui le lit vérifie qui l'a signé.
/// Rend de quoi arrêter d'écouter.
export function ecouterLeFil(coeur: Coeur, relais: Relais, fil: string, rappel: Lecteur): () => void {
  fils ??= abonnementPartage(relais, 'fils', HUIT_SEMAINES);
  return fils(coeur.etiquette_du_fil(fil), (contenu, quand) => {
    try {
      rappel(coeur.dechiffrer_du_fil(fil, contenu), quand);
    } catch {
      // Ce qui ne se déchiffre pas n'est pas de ce fil.
    }
  });
}

/// Les morceaux chiffrés d'un fichier, sous son étiquette. Les relais les gardent sept jours, ou
/// jusqu'à l'heure donnée, en secondes. La promesse se tient quand ils sont tous partis.
export function publierLesMorceaux(coeur: Coeur, relais: Relais, etiquette: string, morceaux: string[], jusqua = secondes() + SEPT_JOURS): Promise<void> {
  const maintenant = secondes();
  return relais.confier(morceaux.map((m) => coeur.evenement_nostr(etiquette, jusqua, m, maintenant)));
}

/// Les morceaux d'un fichier qui arrivent, encore chiffrés. Rend de quoi arrêter d'écouter.
export function ecouterLesMorceaux(relais: Relais, etiquette: string, rappel: (morceau: string) => void): () => void {
  fichiers ??= abonnementPartage(relais, 'fichiers', TRENTE_JOURS + UN_JOUR);
  return fichiers(etiquette, rappel);
}

/// Ce qui arrive sous l'étiquette de la classe : la porte, les passations de ses chefs, et les
/// noms corrigés de ses responsables.
/// Rend de quoi arrêter d'écouter.
export function ecouterLaPorte(coeur: Coeur, relais: Relais, code: string, rappel: Lecteur): () => void {
  portes ??= abonnementPartage(relais, 'portes', TRENTE_JOURS);
  return portes(coeur.etiquette_de_classe(code), (contenu, quand) => {
    try {
      rappel(coeur.dechiffrer_pour_la_classe(code, contenu), quand);
    } catch {
      // Ce qui ne se déchiffre pas n'est pas de cette classe.
    }
  });
}

/// Ce que publie un appareil sous le code qu'il montre pour en relier un autre (liaison.ts). Il a la forme
/// du code d'une classe : c'est ce qui les distingue.
export const UNE_OFFRE = JSON.stringify({ v: 1, t: 'offre' });

/// Cherche la porte d'une classe sur les relais. Rend la porte, avec tout ce qui voyage sous son
/// étiquette, déchiffré. Rend le code d'erreur du cœur si rien ne va, ou `code-d-appareil`.
export async function chercherPorte(coeur: Coeur, relais: Relais, code: string, chef?: string): Promise<{ porte: ReturnType<Coeur['choisir_porte']>; textes: string[] }> {
  const evenements = await relais.chercher({ kinds: [8571], '#x': [coeur.etiquette_de_classe(code)] });
  const textes: string[] = [];
  // Les passations voyagent avec la porte : le cœur les suit depuis le chef du lien.
  for (const e of evenements) {
    try {
      textes.push(coeur.dechiffrer_pour_la_classe(code, e.content));
    } catch {
      // Ce qui ne se déchiffre pas n'est pas une porte de cette classe.
    }
  }
  if (textes.some((t) => t === UNE_OFFRE)) throw new Error('code-d-appareil');
  return { porte: coeur.choisir_porte(code, textes, chef), textes };
}

/// Le code d'une classe sous la seule forme qu'on garde et qu'on compare : en minuscules, sans espaces.
export const codeNormal = (code: string): string => code.replace(/[\s-]/g, '').toLowerCase();

export function lireLien(hash: string): { code: string; chef: string } | undefined {
  const m = /^#r=([a-z0-9]{15})\.([A-Za-z0-9_-]{44})$/.exec(hash);
  return m ? { code: m[1], chef: m[2] } : undefined;
}

/// Le lien que montre un appareil pour en relier un autre.
export const lireLienDAppareil = (hash: string): string | undefined => /^#l=([a-z0-9]{15})$/.exec(hash)?.[1];

export function lireLienDAdjoint(hash: string): { code: string; chef: string; jeton: string; role: 'formateur' | 'centre' } | undefined {
  const m = /^#a=([a-z0-9]{15})\.([A-Za-z0-9_-]{44})\.([A-Za-z0-9_-]{22})\.([fc])$/.exec(hash);
  return m ? { code: m[1], chef: m[2], jeton: m[3], role: m[4] === 'c' ? 'centre' : 'formateur' } : undefined;
}
