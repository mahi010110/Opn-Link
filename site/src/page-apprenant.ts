// La page d'un apprenant, chez les responsables : ce qu'il dit de sa recherche, ses présences, et ce qu'il
// lui reste à rendre. De quoi le relancer, ou lui écrire.

import { nomDe } from './contexte';
import { avantLe, enRetard } from './documents';
import type { PourLesTableaux } from './ecran-tableau';
import type { PointRecu } from './etat';
import { retour, uneLigne } from './page-suivie';
import type { Page } from './pages';
import { enNombres, reponsesHtml } from './point';
import { laSemaineDu } from './recherche';
import type { Etat } from './recherches';
import { fichierRendu, lireLeRendu } from './rendus';
import { ETATS, lignesDuTableau, semaines } from './tableau';
import { enTitre } from './textes';
import type { Apprenant } from './tuteurs';
import { afficher, esc, heure, ic, jour } from './vue';

const leMoment = (ms: number): string => `${jour(ms)}, ${heure(ms)}`;
const ICONES: Record<string, string> = { muet: 'square-alert', bloque: 'square-alert', attendu: 'clock', avance: 'briefcase', trouve: 'checkbox-on' };

/// `parleDeja` : elle s'ouvre depuis la conversation, où « Retour » ramène, et où sa semaine est déjà.
export function pageDUnApprenant(o: PourLesTableaux, cle: string, retourA: () => void, parleDeja = false): Page {
  const { coeur, recherches } = o;
  const deplies = new Set<string>();
  let lecture: Page | undefined;

  const fermer = () => {
    lecture?.fermer?.();
    lecture = undefined;
  };
  const lePoint = (periode: string) => recherches.points(cle).find((p) => p.periode === periode);
  const gestes = (a: Apprenant) => ({
    retour: retourA,
    ecrire: () => o.ecrire(cle),
    relancer: () => recherches.relancer([cle]),
    sesPresences: () => o.sesPresences(cle),
    deplier: (c: HTMLElement) => {
      if (!deplies.delete(c.dataset.periode!)) deplies.add(c.dataset.periode!);
      o.redessiner();
    },
    ouvrir: async (c: HTMLElement) => {
      const { periode, fichier } = lePoint(c.dataset.periode!)!;
      lecture = await lireLeRendu(coeur, {
        barre: 'Preuve',
        qui: nomDe(a),
        quoi: `Recherche, ${laSemaineDu(periode)}`,
        fichier: fichier!,
        faits: o.faits,
        retour: () => {
          fermer();
          o.redessiner();
        },
      });
      o.redessiner();
    },
  });

  const reponses = (p: PointRecu) => `${reponsesHtml(p)}${fichierRendu(coeur, p, `id="ouvrir-${p.periode}" data-periode="${p.periode}"`)}`;
  const plie = (p: PointRecu): string => {
    const ouvert = deplies.has(p.periode);
    const etat = [ETATS[p.avancee as Etat], ouvert ? `répondu le ${leMoment(p.quand)}` : enNombres(p)];
    return `<button class="rangee" id="point-${p.periode}" data-geste="deplier" data-periode="${p.periode}" aria-expanded="${ouvert}"><div><b>${esc(enTitre(laSemaineDu(p.periode)))}</b><span class="mono">${uneLigne(etat)}</span></div>${ic(ouvert ? 'chevron-up' : 'chevron-down')}</button>${ouvert ? `<div class="depliee bloc">${reponses(p)}</div>` : ''}`;
  };
  const laRelance = (depuis: number): string => {
    const r = recherches.relance(cle);
    if (!r || r.quand < depuis) return '';
    const qui = o.responsable(r.par);
    return `<p class="mono">Relance le ${leMoment(r.quand)}${qui ? `, par ${esc(qui)}` : ''}.</p>`;
  };
  const saRecherche = (a: Apprenant): string => {
    const { etat, point, semaines: n } = recherches.ouEnEst(a) ?? {};
    const avant = recherches.points(cle).filter((p) => p.periode !== point?.periode).reverse();
    const sous = n ? semaines(n) : point ? `${laSemaineDu(point.periode)} · répondu le ${leMoment(point.quand)}` : 'le questionnaire l’attend';
    const enHaut = etat ? `<section class="reponse">${ic(ICONES[etat], 'ic-32')}<div><h2 class="tres-gros">${enTitre(ETATS[etat])}</h2><p class="mono">${esc(sous)}</p></div></section>${laRelance(point?.quand ?? 0)}` : '';
    const dernier = point ? `${n ? `<section class="bloc"><p class="etiquette">Sa dernière réponse, ${esc(jour(point.quand))}</p>${reponses(point)}</section>` : reponses(point)}` : '';
    return `${enHaut}${dernier}${avant.length ? `<section class="bloc"><p class="etiquette">${etat ? 'Avant' : 'Sa recherche'}</p><div class="liste">${avant.map(plie).join('')}</div></section>` : ''}`;
  };
  const aRendre = (a: Apprenant): string => {
    const dus = lignesDuTableau(o).find((l) => l.a.cle === cle)?.aRendre ?? [];
    // Entré dans la classe après le dernier jour, il n'est pas en retard.
    const ligne = (x: (typeof dus)[number]) => [x.fichier ? 'à signer' : 'à faire', enRetard(x) && a.entree <= x.avant! ? 'en retard' : '', avantLe(x)];
    return dus.length ? `<section class="bloc"><p class="etiquette">À rendre</p><div class="liste">${dus.map((x) => `<div class="rangee"><div><b>${esc(x.titre)}</b><span class="mono">${uneLigne(ligne(x))}</span></div></div>`).join('')}</div></section>` : '';
  };

  return {
    rendre: () => {
      if (lecture) return lecture.rendre();
      const a = o.apprenants().find((x) => x.cle === cle);
      if (!a) return retourA();
      const relancer = recherches.aRelancer(a);
      const touche = (geste: string, icone: string, mot: string) => `<button class="touche" data-geste="${geste}">${ic(icone, 'ic-24')}<span>${mot}</span></button>`;
      afficher(
        'tel',
        nomDe(a),
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">${esc(nomDe(a))}</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>
         <main class="page">
           ${saRecherche(a)}
           ${parleDeja ? '' : `<div class="liste">${o.saSemaine(cle)}</div>`}
           ${aRendre(a)}
           ${relancer && !parleDeja ? `<div class="note-gestes"><button class="btn" data-geste="ecrire">${ic('message-text')}Lui écrire</button></div>` : ''}
         </main>
         <footer class="bas"><div class="gestes">${retour}${relancer ? touche('relancer', 'send', 'Relancer') : parleDeja ? '' : touche('ecrire', 'message-text', 'Lui écrire')}</div>${o.faits()}</footer>`,
        gestes(a),
      );
    },
    fermer,
  };
}
