// La fenêtre « Secours » : les douze mots, à écrire sur papier, puis la copie qu'ils rouvrent.

import type { Contexte } from './contexte';
import { arreterLaCopie, derniereCopie, garderUneCopie, tenirSaPlace } from './copie';
import { classes, estResponsable, laPhrase, noterLeSecours, secours } from './etat';
import type { Page } from './pages';
import { COMBIEN, motsDe } from './phrase';
import { afficher, cetAppareil, heure, ic, jour } from './vue';

export function pageDuSecours(ctx: Contexte, retour: () => void, redessiner: () => void): Page {
  const mots = motsDe(laPhrase(ctx.coeur));
  const sansLesFeuilles = classes().some(estResponsable) ? ' Les feuilles de présence n’y sont pas : exporte-les.' : '';

  const laCopie = (): string => {
    const { arretee, aVider } = secours();
    const partie = derniereCopie();
    const etat = arretee ? (aVider ? `s’efface d’Internet${ctx.relais.ouvert ? '' : ' dès qu’il y a du réseau'}` : `effacée d’Internet le ${jour(arretee)}, ${heure(arretee)}`) : partie ? `partie le ${jour(partie)}, ${heure(partie)}` : 'part dès qu’il y a du réseau';
    const bouton = arretee ? `<button class="btn" id="copie" data-geste="refaireLaCopie">Refaire</button>` : `<button class="btn" id="copie" data-geste="arreterLaCopie">Arrêter</button>`;
    return `<section class="bloc"><p class="etiquette">La copie de tes classes</p>
      <div class="liste"><div class="rangee"><div><b>${arretee ? 'Copie arrêtée' : 'Copie chiffrée, sur Internet'}</b><span class="mono">${etat}</span></div>${bouton}</div></div>
      <p class="mono">${arretee ? 'Sans elle, ces mots ne te rendent pas tes classes.' : `Seuls ces ${COMBIEN} mots l’ouvrent. Elle suit tes classes, toute seule.${sansLesFeuilles}`}</p></section>`;
  };

  return {
    rendre: () => {
      if (!secours().vue) noterLeSecours({ vue: Date.now() });
      tenirSaPlace(ctx);
      const { notee } = secours();
      afficher(
        'tel',
        'Secours',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Secours</h1></header>
         <main class="page">
           <p class="lu">Écris ces ${COMBIEN} mots sur papier, dans l’ordre.</p>
           <ol class="mots">${mots.map((mot) => `<li>${mot}</li>`).join('')}</ol>
           <p class="avis"><b>Qui a ces ${COMBIEN} mots prend ta place.</b>Ne les photographie pas, ne les envoie à personne.</p>
           ${notee ? laCopie() : `<p class="mono">« C’est noté » garde aussi sur Internet une copie chiffrée de tes classes, que seuls ces mots ouvrent. Tu peux l’arrêter ici.${sansLesFeuilles}</p>`}
         </main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>${notee ? '' : `<button class="touche" data-geste="noterLaPhrase">${ic('check', 'ic-24')}<span>C’est noté</span></button>`}</div><p class="faits"><span>Ces mots ne quittent pas ${cetAppareil()}</span></p></footer>`,
        {
          retour,
          noterLaPhrase: () => {
            garderUneCopie();
            retour();
          },
          arreterLaCopie: () => {
            arreterLaCopie();
            redessiner();
          },
          refaireLaCopie: () => {
            garderUneCopie();
            redessiner();
          },
        },
      );
    },
  };
}
