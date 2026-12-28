// Le cadre des deux écrans de « Relier » : celui qui montre le code, et celui qui le lit.

import { afficher, ic } from './vue';

export const reponse = (pictogramme: string, titre: string, mot: string): string =>
  `<section class="reponse">${ic(pictogramme, 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">${titre}</h2><p class="mono">${mot}</p></div></section>`;

/// `gestes` a toujours « Retour ». Une réponse prend le focus. Sans réponse, c'est le titre de la fenêtre.
export function cadreRelier(titre: string, corps: string, touche: string, faits: string, gestes: Parameters<typeof afficher>[3]): void {
  afficher(
    'tel',
    titre,
    `<header class="barre"><h1 class="barre-titre"${corps.includes('<h2') ? '' : ' tabindex="-1"'}>Relier</h1></header>
     <main class="page">${corps}</main>
     <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>${touche}</div><p class="faits"><span>${faits}</span></p></footer>`,
    gestes,
  );
}
