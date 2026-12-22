// « Mes présences » chez l'apprenant : ses semaines dans la classe, et sous chacune ses absences, à
// justifier, à contester, ou déjà justifiées.

import { etatDuJustificatif, leMotif } from './absences';
import type { Creneau } from './creneaux';
import type { JustificationGardee } from './etat';
import type { Page } from './pages';
import { type CeQueSaitLeTelephone, lAbsenceDuJour, semainesHtml } from './semaine';
import { afficher, esc, ic } from './vue';

export interface PourMesPresences {
  classe: string;
  /// Le jour où un responsable l'a fait entrer dans la classe.
  entree: string;
  sait: () => CeQueSaitLeTelephone;
  /// Un tuteur voit ses présences.
  tuteur: () => boolean;
  justification: (absence: Creneau) => JustificationGardee | undefined;
  faits: () => string;
  retour: () => void;
  /// Ouvre « Absence », pour la justifier ou revoir ce qui est parti.
  ouvrir: (absence: Creneau) => void;
  /// « C'est une erreur » : écrit au responsable qui a clos l'appel.
  contester: (absence: Creneau) => void;
}

const JUSTIFICATIFS = { part: 'justificatif en cours d’envoi', parti: 'justificatif envoyé', recu: 'justificatif reçu', perdu: 'justificatif pas reçu' };

export function mesPresences(o: PourMesPresences): Page {
  const absence = (c: HTMLElement) => ({ date: c.dataset.date!, demi: c.dataset.demi as Creneau['demi'] });
  const ligne = (a: Creneau) => {
    const j = o.justification(a);
    const cible = `data-date="${a.date}" data-demi="${a.demi}"`;
    if (j) {
      const etat = etatDuJustificatif(j);
      const sous = ['justifiée', leMotif(j.motif), ...(etat ? [JUSTIFICATIFS[etat]] : [])].join(' · ');
      return `<button class="rangee" data-geste="ouvrir" ${cible}><div><b>${esc(lAbsenceDuJour(a))}</b><span class="mono">${esc(sous)}</span></div>${ic('chevron-right')}</button>`;
    }
    return `<div class="rangee"><div><b>${esc(lAbsenceDuJour(a))}</b><span class="mono">pas encore justifiée</span></div></div>
      <div class="rangee gestes-rangee"><button class="btn" data-geste="ouvrir" ${cible}>${ic('attachment')}Justifier</button><button class="btn" data-geste="contester" ${cible}>C’est une erreur</button></div>`;
  };
  return {
    rendre: () =>
      afficher(
        'tel',
        'Mes présences',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Mes présences</h1><span class="mono">${esc(o.classe)}</span></header>
         <main class="page">${o.tuteur() ? '<p class="mono">Ton tuteur voit ces cases et rien d’autre.</p>' : ''}${semainesHtml(o.sait(), o.entree, ligne)}</main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${o.faits()}</footer>`,
        { retour: o.retour, ouvrir: (c) => o.ouvrir(absence(c)), contester: (c) => o.contester(absence(c)) },
      ),
  };
}
