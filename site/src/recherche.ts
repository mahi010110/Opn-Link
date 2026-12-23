// Le suivi de la recherche de stage ou d'alternance. Le questionnaire est dans la porte de la classe, et
// chaque appareil sait quand il revient : rien ne part sur les relais quand une période commence.

import { arrivee, enJour, joursEntre, plusJours } from './creneaux';
import { dateIso } from './vue';

/// Ce que la porte dit du questionnaire.
export interface Questionnaire {
  /// `alternance` ou `stage`.
  recherche: string;
  /// Il revient toutes les tant de semaines, à partir de ce lundi.
  semaines: number;
  depuis: string;
  /// `nombre Candidatures envoyées`, ou `texte Ce qui te bloque`.
  questions: string[];
}

/// « recherche d’alternance »
export const laRecherche = ({ recherche }: Questionnaire): string => `recherche ${recherche === 'stage' ? 'de stage' : 'd’alternance'}`;

/// Le lundi où commence la période d'un jour.
export const periodeDu = ({ semaines, depuis }: Questionnaire, date: string): string => plusJours(depuis, Math.floor(joursEntre(depuis, date) / (7 * semaines)) * 7 * semaines);

/// Celui de la période en cours, ou rien avant la première. Elle commence à l'ouverture de la classe : ce
/// qu'on demande à un apprenant n'arrive pas la nuit.
export function laPeriode(q: Questionnaire, horaires: { matin: string; apres_midi: string }, maintenant = Date.now()): string | undefined {
  const lundi = periodeDu(q, dateIso(maintenant));
  const debut = maintenant < arrivee(horaires, enJour(lundi).getTime()) ? plusJours(lundi, -7 * q.semaines) : lundi;
  return debut < q.depuis ? undefined : debut;
}

/// « Ta recherche d’alternance », ou « Ta recherche » quand on ne sait plus de quoi.
export const taRecherche = (q?: Questionnaire): string => `Ta ${q ? laRecherche(q) : 'recherche'}`;
/// Où il en est, comme il le dit.
export const AVANCEES: Record<string, string> = { avance: 'Ça avance', bloque: 'Je bloque', trouve: 'J’ai trouvé' };

/// « semaine du 16 nov. »
export const laSemaineDu = (lundi: string): string => `semaine du ${new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(enJour(lundi))}`;
