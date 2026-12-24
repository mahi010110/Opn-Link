// Ma semaine : une case par demi-journée, du lundi au vendredi. Le téléphone y met ce qu'il sait :
// les présences signées, les appels clos sans elles, l'appel ouvert, et les jours sans cours que le
// formateur a dits en annonçant le prochain cours. Ce qu'il ne sait pas reste une case vide.

import { type Creneau, type Demi, enJour, lundiDe, pareil, plusJours, rang, sansCours } from './creneaux';
import { esc, heure, heureCourte } from './vue';

export interface CeQueSaitLeTelephone {
  maintenant: Creneau;
  /// Une présence que le formateur a notée n'a pas d'heure : personne ne l'a signée.
  presences: (Creneau & { signee?: number })[];
  appels: (Creneau & { etat: string })[];
  prochain?: { annonce: Creneau; cours: Creneau };
  /// Les absences que l'apprenant a justifiées.
  justifiees?: Creneau[];
}

type Etat = 'faite' | 'maintenant' | 'ailleurs' | 'absent' | 'justifiee' | '';
interface Case {
  etat: Etat;
  texte: string;
  dit: string;
}

/// Les feuilles et les présences se gardent huit semaines.
export const SEMAINES_AU_PLUS = 8;
const NOMS = ['lun', 'mar', 'mer', 'jeu', 'ven'];
/// « mardi 17, matin »
export const laDemiJournee = (c: Creneau): string =>
  `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric' }).format(enJour(c.date))}, ${c.demi === 'matin' ? 'matin' : 'après-midi'}`;

export function caseDe(c: Creneau, sait: CeQueSaitLeTelephone): Case {
  const presences = sait.presences.filter((p) => pareil(p, c));
  const signee = presences.find((p) => p.signee)?.signee;
  if (signee) return { etat: 'faite', texte: heureCourte(signee), dit: `présence signée à ${heure(signee)}` };
  if (presences.length) return { etat: 'faite', texte: 'notée', dit: 'une présence notée par le formateur' };
  // En deux groupes, il n'y a pas d'absence tant que l'un des deux appels est ouvert.
  const appels = sait.appels.filter((a) => pareil(a, c)).map((a) => a.etat);
  if (appels.includes('ouvert') && pareil(c, sait.maintenant)) return { etat: 'maintenant', texte: 'appel', dit: 'l’appel est ouvert' };
  if (appels.includes('clos') && sait.justifiees?.some((j) => pareil(j, c))) return { etat: 'justifiee', texte: 'just.', dit: 'une absence justifiée' };
  if (appels.includes('clos')) return { etat: 'absent', texte: 'abs.', dit: 'une absence' };
  if (sait.prochain && sansCours(c, sait.prochain.annonce, sait.prochain.cours)) return { etat: 'ailleurs', texte: '', dit: 'pas de cours' };
  return { etat: '', texte: '', dit: rang(c) < rang(sait.maintenant) ? 'rien de connu' : 'à venir' };
}

/// « Absence mardi 17, matin »
export const lAbsenceDuJour = (c: Creneau): string => `Absence ${laDemiJournee(c)}`;

/// Toutes les absences que le téléphone connaît, la plus récente d'abord : celles à justifier, ou
/// avec celles déjà justifiées.
export function toutesLesAbsences(sait: CeQueSaitLeTelephone, avecLesJustifiees = false): Creneau[] {
  const etats = avecLesJustifiees ? ['absent', 'justifiee'] : ['absent'];
  return sait.appels
    .filter((a, n) => sait.appels.findIndex((b) => pareil(a, b)) === n)
    .filter((a) => rang(a) <= rang(sait.maintenant) && etats.includes(caseDe(a, sait).etat))
    .sort((a, b) => rang(b).localeCompare(rang(a)));
}

/// Celles d'une semaine, la semaine en cours sinon.
export function absences(sait: CeQueSaitLeTelephone, avecLesJustifiees = false, lundi = lundiDe(sait.maintenant.date)): Creneau[] {
  return toutesLesAbsences(sait, avecLesJustifiees).filter((a) => a.date >= lundi && a.date < plusJours(lundi, 7));
}

/// Une semaine en HTML, comme dans les maquettes : une case par demi-journée. En rangs, un jour par
/// rang : pour le texte agrandi. `saCase` ne rend rien pour un jour qui n'a pas sa place ici.
export function grilleHtml(lundi: string, aujourdhui: string, saCase: (c: Creneau) => string | undefined, enRangs = false): string {
  const jours = NOMS.map((nom, n) => ({ nom, date: plusJours(lundi, n) }));
  const uneCase = (date: string, demi: Demi) => saCase({ date, demi }) ?? '<span></span>';
  const jour = (j: (typeof jours)[number], coupe: boolean) =>
    saCase({ date: j.date, demi: 'matin' }) === undefined ? '<span></span>' : `<span class="jour${j.date === aujourdhui ? ' ici' : ''}" aria-hidden="true">${j.nom}${coupe ? '<br>' : ' '}${enJour(j.date).getDate()}</span>`;
  if (enRangs) {
    return `<div class="semaine en-rangs"><span></span><span class="rang" aria-hidden="true">Matin</span><span class="rang" aria-hidden="true">Après-midi</span>${jours
      .map((j) => `${jour(j, false)}${uneCase(j.date, 'matin')}${uneCase(j.date, 'apres-midi')}`)
      .join('')}</div>`;
  }
  const rangee = (nom: string, demi: Demi) => `<span class="rang" aria-hidden="true">${nom}</span>${jours.map((j) => uneCase(j.date, demi)).join('')}`;
  return `<div class="semaine"><span></span>${jours.map((j) => jour(j, true)).join('')}${rangee('Matin', 'matin')}${rangee('Après-<br>midi', 'apres-midi')}</div>`;
}

/// La semaine en cours de quelqu'un.
export const semaineHtml = (sait: CeQueSaitLeTelephone, enRangs = false): string =>
  grilleHtml(
    lundiDe(sait.maintenant.date),
    sait.maintenant.date,
    (c) => {
      const { etat, texte, dit } = caseDe(c, sait);
      const ici = pareil(c, sait.maintenant) && etat === 'ailleurs' ? ' ici' : '';
      return `<span class="case ${etat}${ici}" role="img" aria-label="${esc(`${laDemiJournee(c)} : ${dit}`)}">${esc(texte)}</span>`;
    },
    enRangs,
  );

/// Une semaine en petit, dix cases sans texte : « Sa semaine » chez le formateur, et les semaines
/// de « Mes présences ».
export function dixHtml(sait: CeQueSaitLeTelephone, lundi = lundiDe(sait.maintenant.date)): string {
  const uneCase = (date: string, demi: Demi) => {
    const c = { date, demi };
    const { etat, dit } = caseDe(c, sait);
    return `<span class="case ${etat}" role="img" aria-label="${esc(`${laDemiJournee(c)} : ${dit}`)}"></span>`;
  };
  return `<div class="dix">${NOMS.map((_, n) => plusJours(lundi, n))
    .map((date) => `<span>${uneCase(date, 'matin')}${uneCase(date, 'apres-midi')}</span>`)
    .join('')}</div>`;
}

/// « 16 au 20 nov. »
export function nomDeLaSemaine(lundi: string): string {
  const court = (date: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(enJour(date));
  const vendredi = plusJours(lundi, 4);
  return `${enJour(lundi).getMonth() === enJour(vendredi).getMonth() ? enJour(lundi).getDate() : court(lundi)} au ${court(vendredi)}`;
}

/// Il y a eu un appel cette semaine-là.
export const auCentre = (sait: CeQueSaitLeTelephone, lundi: string): boolean =>
  [...sait.appels, ...sait.presences].some((c) => c.date >= lundi && c.date < plusJours(lundi, 7));

/// Les lundis d'une personne depuis son entrée dans la classe, le plus récent d'abord.
export const sesLundis = (sait: CeQueSaitLeTelephone, entree: string): string[] =>
  Array.from({ length: SEMAINES_AU_PLUS }, (_, n) => plusJours(lundiDe(sait.maintenant.date), -7 * n)).filter((lundi, n) => !n || lundi >= lundiDe(entree));

/// Ses semaines. Sous chacune, ses absences et ce que l'écran y ajoute (`aussi`), dans l'ordre, avec la
/// ligne qu'il en fait.
export function semainesHtml(sait: CeQueSaitLeTelephone, entree: string, ligne: (c: Creneau) => string, aussi: Creneau[] = []): string {
  const cetteSemaine = lundiDe(sait.maintenant.date);
  return sesLundis(sait, entree)
    .map((lundi) => {
      // « pas de cours » ne vaut que pour une semaine finie : celle-ci peut encore en avoir.
      const titre = `${lundi === cetteSemaine ? 'Cette semaine · ' : ''}${nomDeLaSemaine(lundi)}${lundi < cetteSemaine && !auCentre(sait, lundi) ? ' · pas de cours' : ''}`;
      const lignes = [...absences(sait, true, lundi), ...aussi.filter((c) => lundiDe(c.date) === lundi)].sort((a, b) => rang(a).localeCompare(rang(b))).map(ligne);
      return `<section class="bloc"><p class="etiquette">${esc(titre)}</p>${dixHtml(sait, lundi)}${lignes.length ? `<div class="liste">${lignes.join('')}</div>` : ''}</section>`;
    })
    .join('');
}

/// Une case où le texte agrandi ne tient plus.
export const deborde = (grille: Element): boolean => [...grille.querySelectorAll<HTMLElement>('.case, .jour')].some((c) => c.scrollWidth > c.clientWidth + 1);
/// Quand une heure ne tient plus dans sa case, avec le texte agrandi, la semaine passe en rangs.
export function ajusterLaSemaine(sait: CeQueSaitLeTelephone, semaine = document.querySelector('.semaine')): void {
  if (semaine && !semaine.matches('.en-rangs') && deborde(semaine)) semaine.outerHTML = semaineHtml(sait, true);
}
