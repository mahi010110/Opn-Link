// « Nouvelle demande » : ce qu'un responsable demande à la classe ou à quelques apprenants, et avant
// quand.

import { tropLong } from './annonces';
import type { DemandeEnAttente } from './etat';
import type { Page } from './pages';
import { type PourChoisir, choisirAQui, leJourPropose, manqueAuTitre } from './pour-envoyer';
import { propre } from './textes';
import { afficher, champDeTexte, esc, ic, ligneDErreur } from './vue';

export interface PourDemander extends PourChoisir {
  classe: string;
  partir: (demande: Omit<DemandeEnAttente, 'part'>) => void;
  faits: () => string;
  retour: () => void;
}

/// `depart` : une demande annulée, à reprendre.
export function demander(o: PourDemander, depart?: DemandeEnAttente): Page {
  let titre = depart?.titre ?? '';
  let precision = depart?.precision ?? '';
  let erreurs: { titre?: string; precision?: string } = {};
  const aQui = choisirAQui(o, depart ?? { avant: leJourPropose() });

  const partir = () => {
    erreurs = {
      titre: manqueAuTitre(propre(titre), { vide: 'Écris ce que tu demandes.', long: 'C’est trop long pour un titre. Précise-le dessous.' }),
      precision: tropLong(precision.trim()) ? 'C’est trop long : dis-le en moins de mots.' : undefined,
    };
    if (erreurs.titre || erreurs.precision) return o.redessiner();
    o.partir({ titre: propre(titre), precision: precision.trim() || undefined, ...aQui.choix() });
  };

  return {
    get aFinir() {
      return !!(titre || precision);
    },
    rendre: () => {
      afficher(
        'tel',
        'Nouvelle demande',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Nouvelle demande</h1><span class="mono">${esc(o.classe)}</span></header>
         <main class="page">
           <section class="bloc">${champDeTexte('titre', 'Ce que tu demandes', titre, ' autocomplete="off"', erreurs.titre)}</section>
           <section class="bloc"><label class="champ-nom" for="precision">Précise, si ça ne suffit pas</label>
             <textarea id="precision" class="champ${erreurs.precision ? ' faux' : ''}" rows="3"${erreurs.precision ? ' aria-describedby="erreur-precision"' : ''}>${esc(precision)}</textarea>
             ${erreurs.precision ? ligneDErreur(erreurs.precision, 'erreur-precision') : ''}
             <p class="mono">Chacun répond par un mot, une photo ou un PDF, ou dit « C’est fait ».</p></section>
           ${aQui.lignes()}
         </main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>${aQui.touche(true)}</div>${o.faits()}</footer>`,
        { retour: o.retour, ...aQui.gestes, partir },
      );
      const champ = document.querySelector<HTMLInputElement>('#titre')!;
      champ.oninput = () => {
        titre = champ.value;
        erreurs.titre = undefined;
      };
      const zone = document.querySelector<HTMLTextAreaElement>('#precision')!;
      zone.oninput = () => {
        precision = zone.value;
        erreurs.precision = undefined;
      };
      aQui.poser();
    },
  };
}
