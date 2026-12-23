// « Mes présences » chez l'apprenant : ses semaines dans la classe, et sous chacune ses absences, à
// justifier, à contester, ou déjà justifiées, puis ce qu'un formateur a corrigé.

import { etatDuJustificatif, leMotif } from './absences';
import { type Creneau, pareil } from './creneaux';
import type { CorrectionRecue, JustificationGardee } from './etat';
import { sesHeures } from './feuilles';
import type { Page } from './pages';
import { type CeQueSaitLeTelephone, lAbsenceDuJour, laDemiJournee, semainesHtml } from './semaine';
import { afficher, esc, ic } from './vue';

export interface PourMesPresences {
  classe: string;
  /// Le jour où un responsable l'a fait entrer dans la classe.
  entree: string;
  sait: () => CeQueSaitLeTelephone;
  /// Un tuteur voit ses présences.
  tuteur: () => boolean;
  justification: (absence: Creneau) => JustificationGardee | undefined;
  /// Ce qu'un formateur a corrigé, une fois par demi-journée.
  corrections: () => CorrectionRecue[];
  /// Le nom d'un responsable, d'après sa clé.
  responsable: (cle: string) => string;
  faits: () => string;
  retour: () => void;
  /// Ouvre « Absence », pour la justifier ou revoir ce qui est parti.
  ouvrir: (absence: Creneau) => void;
  /// « C'est une erreur » : écrit au responsable qui a dit l'absence.
  contester: (absence: Creneau) => void;
}

const JUSTIFICATIFS = { part: 'justificatif en cours d’envoi', parti: 'justificatif envoyé', recu: 'justificatif reçu', perdu: 'justificatif pas reçu' };

export function mesPresences(o: PourMesPresences): Page {
  const absence = (c: HTMLElement) => ({ date: c.dataset.date!, demi: c.dataset.demi as Creneau['demi'] });
  /// « notée par Awa Diallo · arrivée à 9 h 40 · « bus en panne » »
  const parQui = (c: CorrectionRecue, mot = 'corrigée') => [`${mot} par ${o.responsable(c.par)}`, ...sesHeures(c), ...(c.motif ? [`«\u00a0${c.motif}\u00a0»`] : [])];
  const ligne = (a: Creneau) => {
    const j = o.justification(a);
    const corrigee = o.corrections().find((c) => pareil(c, a));
    const cible = `data-date="${a.date}" data-demi="${a.demi}"`;
    if (corrigee?.present) {
      const signee = o.sait().presences.some((p) => pareil(p, a) && p.signee);
      return `<div class="rangee"><div><b>${esc(`Présence ${laDemiJournee(a)}`)}</b><span class="mono">${esc(parQui(corrigee, signee ? 'corrigée' : 'notée').join(' · '))}</span></div></div>`;
    }
    const pourquoi = corrigee ? parQui(corrigee) : [];
    if (j) {
      const etat = etatDuJustificatif(j);
      const sous = ['justifiée', leMotif(j.motif), ...(etat ? [JUSTIFICATIFS[etat]] : []), ...pourquoi].join(' · ');
      return `<button class="rangee" data-geste="ouvrir" ${cible}><div><b>${esc(lAbsenceDuJour(a))}</b><span class="mono">${esc(sous)}</span></div>${ic('chevron-right')}</button>`;
    }
    return `<div class="rangee"><div><b>${esc(lAbsenceDuJour(a))}</b><span class="mono">${esc(['pas encore justifiée', ...pourquoi].join(' · '))}</span></div></div>
      <div class="rangee gestes-rangee"><button class="btn" data-geste="ouvrir" ${cible}>${ic('attachment')}Justifier</button><button class="btn" data-geste="contester" ${cible}>C’est une erreur</button></div>`;
  };
  return {
    rendre: () =>
      afficher(
        'tel',
        'Mes présences',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Mes présences</h1><span class="mono">${esc(o.classe)}</span></header>
         <main class="page">${o.tuteur() ? '<p class="mono">Ton tuteur voit ces cases et rien d’autre.</p>' : ''}${semainesHtml(o.sait(), o.entree, ligne, o.corrections().filter((c) => c.present))}</main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${o.faits()}</footer>`,
        { retour: o.retour, ouvrir: (c) => o.ouvrir(absence(c)), contester: (c) => o.contester(absence(c)) },
      ),
  };
}
