// Ce qu'un apprenant dit de sa recherche, tel qu'il le relit et tel que le lisent les responsables.

import type { PointGarde } from './etat';
import { texteHtml } from './liens';
import { esc } from './vue';

/// Ce qu'une question attend, un nombre ou quelques mots, et ce qu'elle demande.
export const lireLaQuestion = (question: string): { nombre: boolean; libelle: string } => ({
  nombre: question.startsWith('nombre '),
  libelle: question.slice(question.indexOf(' ') + 1),
});

// « cand. » pour « Candidatures envoyées » : le premier mot, coupé avant sa deuxième voyelle.
const DEBUT = /^[^aeiouyàâäéèêëîïôöùûüœ]*[aeiouyàâäéèêëîïôöùûüœ]+[^aeiouyàâäéèêëîïôöùûüœ]+(?=[aeiouyàâäéèêëîïôöùûüœ])/;
const ENTIER_JUSQUA = 5;
const enCourt = (mot: string): string => (mot.length > ENTIER_JUSQUA && DEBUT.test(mot) ? `${DEBUT.exec(mot)![0]}.` : mot);

/// Les questions qui comptent, en court : « cand. », « rép. », « entr. ». Deux mots qui s'abrègent
/// pareil restent entiers.
export function enCourts(libelles: string[]): string[] {
  const mots = libelles.map((l) => l.split(/\s/)[0].toLowerCase());
  const courts = mots.map(enCourt);
  return courts.map((c, n) => (courts.indexOf(c) === courts.lastIndexOf(c) ? c : mots.indexOf(mots[n]) === mots.lastIndexOf(mots[n]) ? mots[n] : libelles[n].toLowerCase()));
}

/// Ses nombres en une ligne : « cand. 4 · rép. 1 · entr. 0 ».
export function enNombres({ questions, reponses }: PointGarde): string {
  const nombres = questions.map((q, n) => ({ ...lireLaQuestion(q), reponse: reponses[n] })).filter((x) => x.nombre);
  const courts = enCourts(nombres.map((x) => x.libelle));
  return nombres.map((x, n) => `${courts[n]} ${x.reponse}`).join(' · ');
}

/// Ses réponses, une ligne par question.
export const reponsesHtml = ({ questions, reponses }: PointGarde): string =>
  `<div class="liste">${questions
    .map((q, n) => {
      const { nombre, libelle } = lireLaQuestion(q);
      const reponse = nombre ? `<b class="mono">${esc(reponses[n])}</b>` : '';
      const mots = nombre ? '' : `<span class="lu">${reponses[n] ? texteHtml(reponses[n]) : 'pas de réponse'}</span>`;
      return `<div class="rangee"><div><b>${esc(libelle)}</b>${mots}</div>${reponse}</div>`;
    })
    .join('')}</div>`;
