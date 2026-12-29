import type { Appareil, AppareilEntier, Coeur, CoeurEntier } from './coeur';
import { neSeGardePas } from './etat';
import type { Relais } from './relais';

/// Ce que chaque écran reçoit : le cœur, le relais, et les clés de l'appareil.
export interface Contexte {
  coeur: Coeur;
  relais: Relais;
  moi: Appareil;
}

/// Le même, chez un responsable.
export interface ContexteEntier extends Contexte {
  coeur: CoeurEntier;
  moi: AppareilEntier;
}

export const aLeCoeurEntier = (ctx: Contexte): ctx is ContexteEntier => 'Appel' in ctx.coeur;

const PERTE = {
  plein: 'Plus de place sur cet appareil · la suite ne se garde pas',
  ferme: 'Ce navigateur ne garde rien · tout s’efface en fermant la page',
  panne: 'Ce navigateur n’écrit plus · la suite ne se garde pas',
};

/// La ligne de faits, en bas de l'écran : ce qui est parti, ce qui attend, et ce qui ne se garde pas.
/// Deux fenêtres côte à côte disent une seule fois ce qui leur est commun.
export function faits(relais: Relais, texte?: string): string {
  const refus = neSeGardePas();
  const perte = refus ? `<p class="faits commun"><span class="attend">${PERTE[refus]}</span></p>` : '';
  const n = relais.attend;
  if (n) return `${perte}<p class="faits commun"><span class="attend">${relais.horsLigne ? 'Pas de réseau · ' : ''}${n} envoi${n > 1 ? 's attendent' : ' attend'}</span></p>`;
  return `${perte}<p class="faits${texte ? '' : ' commun'}"><span>${texte ?? (relais.horsLigne ? 'Pas de réseau · tout est parti' : 'Tout est parti')}</span></p>`;
}

/// Avant d'entrer dans une classe, ou d'en créer une, dans un navigateur qui ne garde rien.
export const avisDuNavigateur = (): string =>
  neSeGardePas() === 'ferme' ? '<p class="avis"><b>Ce navigateur ne garde rien</b>Ta classe s’effacerait en fermant la page. Autorise les cookies de ce site, ou ouvre-le dans un autre navigateur.</p>' : '';

export const nomDe = (p: { prenom: string; nom: string }): string => `${p.prenom} ${p.nom}`;
