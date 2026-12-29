// Une fenêtre à part, sur l'ordinateur du formateur : ce que voit la salle, à poser sur le second écran, ou la bande qui
// reste au-dessus de ses diapositives. L'app l'écrit, la redessine et la ferme. Cette fenêtre n'a ni clé, ni réseau, ni
// code à elle.

import type { Ecran } from './vue-salle';
import { ic, sorteDIci } from './vue';

export interface APart {
  /// Elle est ouverte, et on la voit.
  seVoit(): boolean;
  ouverte(): boolean;
  fermer(): void;
}

// Ce que TypeScript ne décrit pas encore. Seuls Chrome et Edge les ont.
declare global {
  interface Window {
    documentPictureInPicture?: { requestWindow(taille: { width: number; height: number }): Promise<Window> };
  }
  interface Screen {
    readonly isExtended?: boolean;
  }
}

const REDESSINER_MS = 500;

/// L'ordinateur a peut-être un second écran. Un navigateur qui sait qu'il n'en a pas le dit.
export const unAutreEcran = (): boolean => sorteDIci() === 'ordinateur' && screen.isExtended !== false;
export const seReduit = (): boolean => sorteDIci() === 'ordinateur' && !!window.documentPictureInPicture;

/// `dessiner` ne rend plus rien quand elle n'a plus à être là.
function tenir(w: Window, corps: string, dessiner: () => Ecran | undefined): APart {
  const { document: page } = w;
  // Les styles se recopient : hors ligne, une fenêtre sans adresse ne trouverait pas leur fichier.
  const styles = page.createElement('style');
  styles.textContent = [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n');
  page.head.append(styles);
  page.documentElement.lang = 'fr';
  page.body.className = corps;
  const fermer = () => {
    removeEventListener('pagehide', fermer);
    w.close();
  };
  let ecrit = '';
  const suivre = () => {
    const ecran = dessiner();
    if (!ecran) return fermer();
    page.documentElement.dataset.theme = document.documentElement.dataset.theme;
    if (ecran.html === ecrit) return;
    ecrit = ecran.html;
    page.title = ecran.titre;
    page.body.innerHTML = ecran.html;
  };
  suivre();
  // L'app passe souvent derrière les diapositives, et son horloge ralentit. Celle de cette fenêtre continue.
  w.setInterval(suivre, REDESSINER_MS);
  addEventListener('pagehide', fermer);
  return { ouverte: () => !w.closed, seVoit: () => !w.closed && !page.hidden, fermer };
}

/// Le geste d'une fenêtre qu'on vient de poser sur le second écran.
export const PLEIN_ECRAN = `<button class="btn" data-geste="pleinEcran">${ic('monitor')}Plein écran</button>`;

/// Rien quand le navigateur bloque les fenêtres de ce site.
export function surLAutreEcran(dessiner: () => Ecran | undefined): APart | undefined {
  const w = open('', '', 'popup,width=1024,height=640');
  if (!w) return undefined;
  w.document.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-geste="pleinEcran"]')) void w.document.documentElement.requestFullscreen();
  });
  return tenir(w, 'salle', dessiner);
}

export const enBande = async (dessiner: () => Ecran | undefined): Promise<APart> =>
  tenir(await window.documentPictureInPicture!.requestWindow({ width: 440, height: 150 }), 'en-bande', dessiner);
