// Ce qu'un responsable publie pour toute la classe : sur le fil, sous l'étiquette de la classe, et
// les liens qu'il donne pour y entrer.

import type { Coeur, CoeurEntier } from './coeur';
import { TRENTE_JOURS, UN_JOUR, codeNormal, secondes } from './lettres';
import type { Relais } from './relais';

// Quand chaque texte du fil et de la porte est parti pour la dernière fois, en secondes, d'ici ou de
// l'appareil d'un autre responsable. Un relais ne rend chaque copie qu'une fois à la page : ce qu'on en
// sait vaut pour toute la page.
const dernieresCopies = new Map<string, number>();
export const copieVue = (texte: string, quand: number): void => void dernieresCopies.set(texte, Math.max(quand, dernieresCopies.get(texte) ?? 0));
/// Aucune copie n'est partie depuis cette durée.
export const sansCopieDepuis = (texte: string, ms: number): boolean => Date.now() - (dernieresCopies.get(texte) ?? 0) * 1000 > ms;

/// Un responsable dit à la classe, sur le fil, que l'appel est ouvert ou clos. Les relais gardent
/// l'annonce trente jours : un apprenant qui rouvre l'app plus tard apprend encore son absence.
export function annoncerLAppel(coeur: CoeurEntier, relais: Relais, fil: string, annonce: string): void {
  const maintenant = secondes();
  relais.publier(coeur.evenement_nostr(coeur.etiquette_du_fil(fil), maintenant + TRENTE_JOURS, coeur.chiffrer_pour_le_fil(fil, annonce), maintenant));
}

/// Un responsable dit le prochain cours. Les relais le gardent jusqu'au lendemain de ce cours.
export function annoncerLeProchain(coeur: CoeurEntier, relais: Relais, fil: string, prochain: string, date: string): void {
  const maintenant = secondes();
  const [a, m, j] = date.split('-').map(Number);
  const lendemain = Math.floor(new Date(a, m - 1, j + 2).getTime() / 1000);
  relais.publier(coeur.evenement_nostr(coeur.etiquette_du_fil(fil), Math.max(lendemain, maintenant + UN_JOUR), coeur.chiffrer_pour_le_fil(fil, prochain), maintenant));
}

// Les relais gardent chaque copie trente jours après son arrivée, ou après son départ (entretien.ts).
function copiePourLeFil(coeur: CoeurEntier, fil: string, texte: string, arrivee: number): string {
  const maintenant = secondes();
  const expiration = Math.max(Math.floor(arrivee / 1000), maintenant) + TRENTE_JOURS;
  copieVue(texte, maintenant);
  return coeur.evenement_nostr(coeur.etiquette_du_fil(fil), expiration, coeur.chiffrer_pour_le_fil(fil, texte), maintenant);
}

/// Un responsable publie une annonce, un envoi ou un retrait sur le fil.
export function publierSurLeFil(coeur: CoeurEntier, relais: Relais, fil: string, texte: string, arrivee: number): void {
  relais.publier(copiePourLeFil(coeur, fil, texte, arrivee));
}

/// Il redonne ceux que les relais vont effacer. Chaque relais les reçoit un par un, comme les morceaux d'un
/// fichier. Rend quand ils les ont.
export const redonnerAuFil = (coeur: CoeurEntier, relais: Relais, fil: string, textes: { texte: string; arrivee: number }[]): Promise<void> =>
  relais.confier(textes.map(({ texte, arrivee }) => copiePourLeFil(coeur, fil, texte, arrivee)));

/// Un responsable publie la porte de la classe, une passation ou son nom corrigé, sous l'étiquette
/// du code. Les relais les gardent trente jours.
export function publierPorte(coeur: CoeurEntier, relais: Relais, code: string, porte: string): void {
  const maintenant = secondes();
  const chiffree = coeur.chiffrer_pour_la_classe(code, porte);
  relais.publier(coeur.evenement_nostr(coeur.etiquette_de_classe(code), maintenant + TRENTE_JOURS, chiffree, maintenant));
  copieVue(porte, maintenant);
}

/// Le lien du QR de la classe : le code, et la clé du chef, qui seule signe la vraie porte.
/// Il passe après #, que le navigateur n'envoie jamais au serveur du site.
export function lienDeLaClasse(coeur: Coeur, code: string, cleDuChef: string): string {
  return `${location.origin}${location.pathname}#r=${codeNormal(code)}.${coeur.cle_courte(cleDuChef)}`;
}

/// L'invitation d'un adjoint : le lien de la classe, un jeton que le chef a tiré pour elle, et le
/// rôle proposé, f pour formateur ou c pour centre. Sans un jeton qu'il a donné, le chef ne voit
/// pas la demande.
export function lienDAdjoint(coeur: Coeur, code: string, cleDuChef: string, jeton: string, role: string): string {
  return `${location.origin}${location.pathname}#a=${codeNormal(code)}.${coeur.cle_courte(cleDuChef)}.${jeton}.${role === 'centre' ? 'c' : 'f'}`;
}

/// Un jeton tiré au hasard, 16 octets en base64url.
export function nouveauJeton(): string {
  const octets = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...octets)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
