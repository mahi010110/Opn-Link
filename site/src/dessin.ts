// Signer d'un dessin, au doigt ou à la souris, ou de son nom tapé pour qui ne peut pas dessiner. Le
// dessin s'écrit comme dans le contrat : des points entiers dans un cadre de 1000 sur 500.

import { champDeTexte, ic, ligneDErreur, remplacer } from './vue';

export interface Trace {
  maniere: 'dessin' | 'nom';
  trace: string;
}

type Point = [x: number, y: number];

const LARGEUR = 1000;
const HAUTEUR = 500;
// Ce que le cœur accepte, en octets.
const DESSIN_AU_PLUS = 6000;
const NOM_AU_PLUS = 200;
// Un point tous les quatre millièmes du cadre suffit à suivre un trait.
const ECART = 4;

const chemin = (trait: Point[]) => `M${trait.map((p) => p.join(' ')).join('L')}${trait.length === 1 ? 'h0' : ''}`;

/// Les traits, sans les points trop près du précédent.
const enTexte = (traits: Point[][], ecart: number): string =>
  traits
    .map((trait) => {
      const gardes: Point[] = [];
      for (const p of trait) {
        const avant = gardes[gardes.length - 1];
        if (!avant || p === trait[trait.length - 1] || Math.hypot(p[0] - avant[0], p[1] - avant[1]) >= ecart) gardes.push(p);
      }
      return gardes.map((p) => p.join()).join(';');
    })
    .join(' ');

/// Le cadre où l'on signe. L'écran lui garde une place, `<div class="bloc" id="signature"></div>`,
/// appelle `poser` chaque fois qu'il s'écrit, et ajoute ses gestes aux siens.
export function cadreDeSignature() {
  let traits: Point[][] = [];
  let tape: string | undefined;
  let erreur = '';

  const poser = () => {
    const contenu =
      tape === undefined
        ? `<div class="dessin" role="img" aria-label="Dessine ta signature ici"><svg viewBox="0 0 ${LARGEUR} ${HAUTEUR}" aria-hidden="true">${traits.map((t) => `<path d="${chemin(t)}"/>`).join('')}</svg></div>
           ${erreur ? ligneDErreur(erreur) : ''}
           <div class="note-gestes"><button class="btn" data-geste="effacer" id="effacer">${ic('undo')}Effacer</button><button class="btn" data-geste="maniere" id="maniere">Taper mon nom</button></div>`
        : `${champDeTexte('nom-tape', 'Ton prénom et ton nom', '', ' autocomplete="name"', erreur)}
           <div class="note-gestes"><button class="btn" data-geste="maniere" id="maniere">${ic('pencil')}Dessiner</button></div>`;
    if (!remplacer('signature', contenu)) return;
    const champ = document.querySelector<HTMLInputElement>('#nom-tape');
    if (champ) {
      champ.value = tape!;
      champ.oninput = () => {
        tape = champ.value;
        erreur = '';
      };
    } else suivreLeDoigt(document.querySelector('.dessin')!);
  };

  const suivreLeDoigt = (cadre: HTMLElement) => {
    const svg = cadre.querySelector('svg')!;
    let trait: { doigt: number; points: Point[]; ligne: SVGPathElement } | undefined;
    const ou = (e: PointerEvent): Point => {
      const { left, top, width, height } = svg.getBoundingClientRect();
      const dedans = (part: number, tout: number) => Math.round(Math.min(Math.max(part, 0), 1) * tout);
      return [dedans((e.clientX - left) / width, LARGEUR), dedans((e.clientY - top) / height, HAUTEUR)];
    };
    const suivre = (points: Point[]) => {
      trait!.points.push(...points);
      trait!.ligne.setAttribute('d', chemin(trait!.points));
    };
    cadre.onpointerdown = (e) => {
      if (trait || e.button) return;
      cadre.setPointerCapture(e.pointerId);
      trait = { doigt: e.pointerId, points: [], ligne: svg.appendChild(document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement) };
      suivre([ou(e)]);
    };
    cadre.onpointermove = (e) => {
      if (e.pointerId !== trait?.doigt) return;
      const tous = e.getCoalescedEvents?.() ?? [];
      suivre((tous.length ? tous : [e]).map(ou));
    };
    cadre.onpointerup = (e) => {
      if (e.pointerId !== trait?.doigt) return;
      traits = [...traits, trait.points];
      trait = undefined;
      erreur = '';
      poser();
    };
    // Le téléphone reprend le doigt, pour un appel ou un geste à lui : ce trait n'était pas fini.
    cadre.onpointercancel = (e) => {
      if (e.pointerId !== trait?.doigt) return;
      trait.ligne.remove();
      trait = undefined;
    };
  };

  const leNom = (): string => {
    const nom = tape!.normalize('NFC').replace(/\p{C}/gu, '').trim();
    erreur = !nom ? 'Écris ton prénom et ton nom.' : new TextEncoder().encode(nom).length > NOM_AU_PLUS ? 'Ce nom est trop long.' : '';
    return nom;
  };
  const leDessin = (): string => {
    let ecart = ECART;
    let trace = enTexte(traits, ecart);
    while (trace.length > DESSIN_AU_PLUS && ecart < LARGEUR) trace = enTexte(traits, (ecart *= 1.5));
    erreur = !trace ? 'Dessine ta signature dans le cadre.' : trace.length > DESSIN_AU_PLUS ? 'Il y a trop de traits. Efface, et signe plus simplement.' : '';
    return trace;
  };

  return {
    poser,
    /// Ce qui est dessiné ou tapé, ou rien, avec l'erreur sous le cadre.
    lire: (): Trace | undefined => {
      const maniere = tape === undefined ? 'dessin' : 'nom';
      const trace = maniere === 'nom' ? leNom() : leDessin();
      poser();
      return erreur ? undefined : { maniere, trace };
    },
    gestes: {
      effacer: () => {
        traits = [];
        erreur = '';
        poser();
      },
      maniere: () => {
        tape = tape === undefined ? '' : undefined;
        erreur = '';
        poser();
        document.querySelector<HTMLInputElement>('#nom-tape')?.focus();
      },
    },
  };
}
