// L'appareil qui se relie : il a lu le code de l'autre, montre le même nombre que lui, et attend son oui. Ce
// qu'il gardait s'efface alors, et le temps d'annuler est celui de ma-place.ts. Un appareil neuf n'a pas encore
// de clés, et n'en tire pas : il aura celles de l'autre.

import { cadreRelier, reponse } from './cadre-relier';
import type { Coeur } from './coeur';
import { type Liaison, classes, ecrire, listeDesRelais, neSeGardePas } from './etat';
import { type Cles, type Refus, demander } from './liaison';
import { ANNULER_MS, reprendreLaPlace } from './ma-place';
import { oublierLeLien } from './pages';
import { Relais } from './relais';
import { enTitre, enumerer } from './textes';
import { cetAppareil, esc, ic, relireLaPage } from './vue';

const REFUS: Record<Refus, [titre: string, mot: string]> = {
  non: ['L’autre appareil a dit non', 'rien n’est relié'],
  pris: ['Ce code a déjà servi', 'demandes-en un autre sur l’autre appareil'],
  silence: ['L’autre appareil ne répond pas', 'vérifie qu’il montre encore ce code'],
};

export function seRelier(coeur: Coeur, code: string): void {
  const { principaux, secours } = listeDesRelais();
  // L'autre appareil n'est peut-être que sur un relais de secours.
  const relais = new Relais({ principaux: [...principaux, ...secours], secours: [] });
  const siennes = classes().map((c) => {
    try {
      return coeur.lire_porte(c.code, c.porte).nom;
    } catch {
      return 'une classe qui ne s’ouvre plus';
    }
  });
  let arreter = () => {};
  const quitter = () => {
    arreter();
    oublierLeLien();
    relireLaPage();
  };
  const ecran = (titre: string, corps: string, touche = '', faits = 'Rien n’est relié sans ton oui') =>
    cadreRelier(titre, corps, touche, faits, { retour: quitter, relier: chercher, reessayer: chercher });

  const avertir = () =>
    ecran(
      'Relier',
      `${reponse('link', `Relier ${cetAppareil()}`, 'à celui qui montre ce code')}
       <div class="faits-liste">
         <p>Il aura les classes, les messages et les documents de l’autre.</p>
         <p>Ce qu’il garde déjà s’efface : ${esc(enumerer(siennes))}.</p>
       </div>`,
      `<button class="touche" data-geste="relier">${ic('link', 'ic-24')}<span>Relier</span></button>`,
      'Rien n’a encore changé',
    );
  const attendre = () =>
    relais.horsLigne
      ? ecran('Relier · attente', reponse('reload', 'Pas de réseau', 'je demande à l’autre appareil dès qu’il revient'))
      : ecran('Relier · attente', '<p class="mono" role="status">Je demande à l’autre appareil…</p>');
  const leNombre = (nombre: string) =>
    ecran(
      'Relier · nombre',
      `${reponse('link', 'Dis oui sur l’autre appareil', 's’il montre le même nombre')}
       <section class="bloc"><p class="etiquette">Le nombre</p><p class="grand-code" id="nombre">${nombre}</p></section>`,
    );
  const rate = (refus: Refus) => {
    const [titre, mot] = REFUS[refus];
    const encore = refus === 'silence' ? `<button class="touche" data-geste="reessayer">${ic('reload', 'ic-24')}<span>Réessayer</span></button>` : '';
    ecran(`Relier · ${titre}`, reponse('info-box', titre, mot), encore, 'Rien n’est relié');
  };
  const relie = ({ cles, nom, qui, appareils }: Cles) => {
    ecrire('reprise', { part: Date.now() + (siennes.length ? ANNULER_MS : 0), cles, nom, qui, appareils } satisfies Liaison);
    if (!neSeGardePas()) return reprendreLaPlace();
    ecrire('reprise', null);
    ecran('Relier · plein', reponse('info-box', `${enTitre(cetAppareil())} n’a plus de place`, 'libères-en, puis demande un autre code'), '', 'Rien n’est gardé ici');
  };
  function chercher(): void {
    attendre();
    relais.changement = attendre;
    arreter = demander(
      { coeur, relais },
      code,
      ({ nombre, refus }) => {
        relais.changement = () => {};
        if (refus) rate(refus);
        else leNombre(nombre!);
      },
      relie,
    );
  }
  if (typeof DecompressionStream === 'undefined') {
    return ecran('Relier', reponse('info-box', 'Ce navigateur est trop ancien', 'mets-le à jour, ou prends-en un autre'), '', 'Rien n’est relié');
  }
  if (siennes.length) avertir();
  else chercher();
}
