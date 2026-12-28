// « Relier », chez l'appareil qui tient la place : le QR et le code que lit l'autre appareil, puis le nombre à
// comparer, et le oui. Rien ne part avant ce oui.

import { cadreRelier, reponse } from './cadre-relier';
import type { Contexte } from './contexte';
import { classes, estResponsable } from './etat';
import { type Offre, offrir } from './liaison';
import { toutDonner } from './mes-appareils';
import type { Page } from './pages';
import { enTitre } from './textes';
import { type Gestes, cetAppareil, codeAffiche, esc, ic, iconeDeLAppareil, lAppareil } from './vue';

export function pageRelier(ctx: Contexte, retour: () => void, redessiner: () => void): Page {
  const { coeur, relais } = ctx;
  let offre: Offre | undefined;
  let refuse = false;
  const fermer = () => {
    offre?.fermer();
    offre = undefined;
  };
  const unAutreCode = () => {
    fermer();
    redessiner();
  };
  const ecran = (titre: string, corps: string, touche: string, faits: string, gestes: Gestes = {}) => cadreRelier(titre, corps, touche, faits, { retour, ...gestes });

  const sansReseau = () => ecran('Relier', reponse('reload', 'Pas de réseau', 'il en faut un sur les deux appareils'), '', 'Le code se montre dès qu’il revient');
  const plusBon = () =>
    ecran(
      'Relier · code passé',
      reponse('clock', 'Ce code ne vaut plus', 'aucun appareil n’a fini de se relier avec lui'),
      `<button class="touche" data-geste="unAutreCode">${ic('reload', 'ic-24')}<span>Un autre code</span></button>`,
      'Rien n’est relié',
      { unAutreCode },
    );
  const leCode = ({ code }: Offre) => {
    const lien = `${location.origin}${location.pathname}#l=${code}`;
    ecran(
      'Relier · code',
      `${refuse ? '<p class="lu" role="status">Cet appareil est refusé. Voici un autre code, pour le tien.</p>' : ''}
       <ol class="pas">
         <li><span class="mono">1</span>Ouvre Opn-Link sur l’autre appareil</li>
         <li><span class="mono">2</span>Vise ce QR, ou tape ce code</li>
       </ol>
       <div class="qr" role="img" aria-label="Le QR pour relier un appareil" data-lien="${esc(lien)}">${coeur.svg_du_qr(lien)}</div>
       <p class="grand-code" data-code="${esc(code)}">${codeAffiche(code)}</p>
       <p class="mono">Rien n’est relié tant que tu n’as pas dit oui sur ${cetAppareil()}.</p>`,
      '',
      'Ce code vaut 5 minutes',
    );
  };
  const leOui = (o: Offre, { sorte, navigateur, nombre }: NonNullable<ReturnType<Offre['demande']>>) => {
    const un = enTitre(lAppareil('un', sorte));
    const feuilles = classes().some(estResponsable) ? ', et les feuilles de présence' : '';
    ecran(
      `Relier · ${un}`,
      `${reponse(iconeDeLAppareil(sorte), `${un} demande à se relier`, esc(navigateur))}
       <section class="bloc"><p class="etiquette">Son écran montre ce nombre</p><p class="grand-code" id="nombre">${nombre}</p></section>
       <div class="faits-liste">
         <p>Il aura tes classes, tes messages et tes documents${feuilles}.</p>
         <p>Tu peux le retirer quand tu veux, dans « Moi ».</p>
       </div>
       <div class="note-gestes"><button class="btn" data-geste="refuser">Ce n’est pas moi</button></div>`,
      `<button class="touche" data-geste="relier">${ic('link', 'ic-24')}<span>Relier ${lAppareil('ce', sorte)}</span></button>`,
      'Rien n’est relié sans ton oui',
      {
        relier: () => {
          o.repondre(true);
          toutDonner(ctx);
          retour();
        },
        refuser: () => {
          o.repondre(false);
          refuse = true;
          unAutreCode();
        },
      },
    );
  };

  return {
    rendre: () => {
      if (!offre && !relais.ouvert) return sansReseau();
      offre ??= offrir(ctx, redessiner);
      const demande = offre.demande();
      if (demande) return leOui(offre, demande);
      return offre.passee() ? plusBon() : leCode(offre);
    },
    fermer,
  };
}
