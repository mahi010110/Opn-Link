// Une grille, à l'ordinateur : une ligne par apprenant, une colonne par chose. Ses titres et ses noms
// restent en vue pendant qu'elle défile. La touche Tab s'y arrête une fois, et les flèches s'y déplacent.

import { nomDe } from './contexte';
import { parNom } from './page-suivie';
import type { Apprenant } from './tuteurs';
import { esc } from './vue';

/// Où quelqu'un en est, dans une case : un mot court, ou le relief seul.
export interface CaseDeGrille {
  etat?: 'faite' | 'absent' | 'justifiee' | 'ailleurs';
  mot?: string;
  /// Ce qu'en dit un lecteur d'écran.
  dit: string;
}
export interface Colonne {
  /// Le geste de son titre et de ses cases, et ce qu'il ouvre.
  ouvre: string;
  titre: string;
  /// Son titre pour un lecteur d'écran, quand il est abrégé.
  dit?: string;
  ici?: boolean;
  laCase: (cle: string) => CaseDeGrille;
}
export interface Grille {
  nom: string;
  colonnes: Colonne[];
  apprenants: Apprenant[];
  /// Une dernière colonne, sans geste.
  compte?: { titre: string; de: (cle: string) => string };
  /// Ses colonnes portent un titre entier. Sinon elles suivent le temps, et la grille s'ouvre sur la
  /// dernière.
  large?: boolean;
}

export function grilleDeLaClasse({ nom, colonnes, apprenants, compte, large }: Grille): string {
  const premiere = large ? 0 : colonnes.length - 1;
  const titres = colonnes.map(
    ({ ouvre, titre, dit, ici }, n) =>
      `<span class="tete${large ? ' large' : ''}${ici ? ' ici' : ''}" role="columnheader"${ici ? ' aria-current="time"' : ''}><button class="ouvre" tabindex="${n === premiere ? 0 : -1}" ${ouvre}${dit ? ` aria-label="${dit}"` : ''}>${titre}</button></span>`,
  );
  const laCase = (c: Colonne, n: number, cle: string): string => {
    const { etat, mot = '', dit } = c.laCase(cle);
    const attributs = `class="case${etat ? ` ${etat}` : ''}" role="gridcell" tabindex="-1" aria-label="${dit}" data-cle="${cle}"`;
    return etat === 'ailleurs' ? `<span ${attributs} data-colonne="${n}"></span>` : `<button ${attributs} ${c.ouvre}>${mot}</button>`;
  };
  const rangs = [...apprenants]
    .sort(parNom)
    .map(
      (a) =>
        `<div role="row"><span class="nom" role="rowheader">${esc(nomDe(a))}</span>${colonnes.map((c, n) => laCase(c, n, a.cle)).join('')}${compte ? `<span class="compte" role="gridcell" tabindex="-1" data-compte="${a.cle}">${compte.de(a.cle)}</span>` : ''}</div>`,
    );
  const largeurs = `fit-content(12rem) repeat(${colonnes.length}, minmax(${large ? 8 : 2.25}rem, 1fr))${compte ? ' max-content' : ''}`;
  return enCadre(
    nom,
    apprenants.length,
    1.65,
    `<div class="grille" role="grid" aria-label="${nom}" style="grid-template-columns: ${largeurs}">
      <div role="row"><span class="tete coin" role="columnheader" aria-label="Apprenant">${TOUCHES}</span>${titres.join('')}${compte ? `<span class="tete" role="columnheader">${compte.titre}</span>` : ''}</div>
      ${rangs.join('')}
    </div>`,
    !large,
  );
}
/// Ce qui défile dans son cadre, sans la page. Il se resserre pour tenir dans la fenêtre, et garde huit
/// lignes en vue : `hauteur` est celle d'une ligne, en rem. `parLaFin` : il s'ouvre sur sa droite.
export const enCadre = (nom: string, lignes: number, hauteur: number, html: string, parLaFin = false): string =>
  `<div class="defile" data-defile="${nom}"${parLaFin ? ' data-fin' : ''} style="min-height: ${3.5 + hauteur * Math.min(lignes, 8)}rem">${html}</div>`;
/// Une touche du clavier est écrite sur ce qu'elle commande.
export const TOUCHES = '<span aria-hidden="true"><kbd>flèches</kbd> <kbd>Entrée</kbd></span>';

const PAS: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0], Home: [0, -Infinity], End: [0, Infinity] };
/// Ce qui prend le focus dans une case : elle, ou le bouton qu'elle porte. Un nom seul ne le prend pas.
const prenable = (c: Element | undefined): HTMLElement | null | undefined => (c?.matches('[tabindex]') ? (c as HTMLElement) : c?.querySelector<HTMLElement>('[tabindex]'));

document.addEventListener('keydown', (e) => {
  const pas = PAS[e.key];
  const ici = (e.target as Element).closest('[role="grid"] [role="row"] > *');
  if (!pas || !ici || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  const rangs = [...ici.closest('[role="grid"]')!.querySelectorAll('[role="row"]')].map((r) => [...r.children].filter(prenable));
  const ligne = rangs.findIndex((r) => r.includes(ici));
  const rang = rangs[ligne + pas[0]];
  const cible = rang && prenable(rang[Math.min(Math.max(rangs[ligne].indexOf(ici) + pas[1], 0), rang.length - 1)]);
  cible?.focus({ preventScroll: true });
  // Le navigateur laisserait une case à moitié cachée.
  cible?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});

// La touche Tab revient à la case qu'on a quittée.
document.addEventListener('focusin', ({ target }) => {
  const grille = (target as Element).closest('[role="grid"]');
  if (!grille) return;
  grille.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
  (target as Element).setAttribute('tabindex', '0');
});
