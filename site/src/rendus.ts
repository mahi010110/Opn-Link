// Ce qu'un apprenant rend, chez les responsables : sa réponse à une demande, ou ce qu'il dit de sa
// recherche, avec une photo ou un PDF s'il en a joint un.

import type { Coeur } from './coeur';
import { garderDeQuoiLire, iconeDe, lireLeTexte, sorteEtPoids } from './documents';
import { lireLeFichier } from './fichiers';
import { TRENTE_JOURS } from './lettres';
import { type Page, charger } from './pages';
import { esc, ic } from './vue';

export interface Rendu {
  quand: number;
  fichier?: string;
  /// Le fichier est sur cet appareil.
  arrive?: boolean;
  /// Quand est partie la dernière lettre qui le portait, et celle dont le reçu est rendu.
  partie: number;
  rendu?: number;
}

/// Ce que l'app sait montrer. Le reste ne se garde pas.
const LISIBLES = ['image/jpeg', 'application/pdf'];

/// Ce qui arrive, s'il y a du neuf : plus récent que ce qu'on a, ou renvoyé faute de reçu.
export function leDernier<T extends Rendu>(coeur: Coeur, deja: T | undefined, recu: T): T | undefined {
  const sorte = recu.fichier && coeur.lire_fichier(recu.fichier).sorte;
  if (sorte && !LISIBLES.includes(sorte)) return undefined;
  if (deja && recu.quand <= deja.quand) return recu.quand === deja.quand && recu.partie > deja.partie ? { ...deja, partie: recu.partie } : undefined;
  if (sorte === 'application/pdf') garderDeQuoiLire();
  return recu;
}

/// Son reçu part quand tout est là, fichier compris. Les relais redonnent les lettres du mois à chaque
/// ouverture : il ne repart que si l'apprenant a renvoyé la sienne depuis, faute de l'avoir eu.
export const attendSonRecu = (r: Rendu): boolean => r.rendu !== r.partie && (!r.fichier || !!r.arrive);

/// Passé trente jours, son fichier a quitté les relais : il ne vient plus tout seul.
const nArrivePlus = (r: Rendu): boolean => Date.now() - r.partie > TRENTE_JOURS * 1000;
export const fichierAttendu = (r: Rendu): string[] => (r.fichier && !r.arrive && !nArrivePlus(r) ? [r.fichier] : []);
export const siArrive = (r: Rendu, la: (fichier: string) => boolean): true | undefined => (!!r.fichier && la(r.fichier)) || undefined;

/// Le fichier rendu, avec « Ouvrir » une fois arrivé. `repere` : ses attributs.
export function fichierRendu(coeur: Coeur, r: Rendu, repere: string): string {
  if (!r.fichier) return '';
  const f = lireLeTexte(coeur, r.fichier);
  const etat = r.arrive ? sorteEtPoids(f) : nArrivePlus(r) ? 'pas arrivé' : 'le fichier arrive';
  return `<div class="fichier">${ic(iconeDe(f.sorte), 'ic-24')}<div><b>${esc(f.nom)}</b><span class="mono">${etat}</span></div>${r.arrive ? `<button class="btn" data-geste="ouvrir" ${repere}>Ouvrir</button>` : ''}</div>`;
}

export interface PourLire {
  barre: string;
  qui: string;
  /// « Attestation de responsabilité civile », ou « Recherche d’alternance ».
  quoi: string;
  fichier: string;
  faits: () => string;
  retour: () => void;
}

export async function lireLeRendu(coeur: Coeur, { barre, qui, quoi, fichier, faits, retour }: PourLire): Promise<Page> {
  const { lecteur } = await charger(() => import('./lecteur'));
  const f = lireLeTexte(coeur, fichier);
  return lecteur({ barre, titre: qui, sous: `${quoi} · ${sorteEtPoids(f)}`, nom: `${quoi}, ${qui}`, sorte: f.sorte, octets: () => lireLeFichier(f.empreinte), lu: true, faits, retour });
}
