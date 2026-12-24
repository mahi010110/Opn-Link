// Lire un document dans l'app, d'un bout à l'autre. Au téléphone, une page faite de texte s'écrit à
// la taille de l'app ; les autres se dessinent, et « Voir la page » montre toujours l'original. La
// touche attend la dernière page. Un fichier que l'app ne montre pas s'enregistre.

import { seLitIci } from './documents';
import { enregistrer } from './enregistrer';
import type { Page } from './pages';
import { type PdfOuvert, ouvrirLePdf } from './pdf';
import { codeDe } from './textes';
import { ecouter, peutEcouter } from './voix';
import { afficher, esc, ic, ligneDErreur, remplacer } from './vue';

export interface ALire {
  /// Le mot de la barre : « Document ».
  barre: string;
  titre: string;
  /// Sous le titre : qui l'envoie, et le dernier jour pour le signer.
  sous: string;
  /// Sous le document : qui d'autre le voit.
  note?: string;
  sorte: string;
  /// Le fichier, ou rien tant qu'il n'est pas arrivé.
  octets: () => Promise<Uint8Array | undefined>;
  /// Il a déjà été lu jusqu'au bout.
  lu?: boolean;
  /// La dernière page est atteinte.
  fini?: () => void;
  /// La touche, une fois la dernière page atteinte, ou tant qu'elle l'attend. Le nombre de pages
  /// n'est connu qu'une fois le document ouvert. Un document qui ne s'affiche pas n'a pas de touche.
  /// Sans elle, « Enregistrer ».
  touche?: (fini: boolean, pages?: number) => string;
  /// Le nom du fichier qu'on enregistre, quand ce n'est pas le titre.
  nom?: string;
  gestes?: Record<string, (c: HTMLElement) => void>;
  faits: () => string;
  retour: () => void;
}

const toucheEnregistrer = (_: boolean, pages?: number): string => (pages ? `<button class="touche" data-geste="enregistrer">${ic('download', 'ic-24')}<span>Enregistrer</span></button>` : '');

// Une page A4 dessinée sur moins de 480 pixels a des lettres de moins de 9 pixels : au téléphone, et à
// côté du cours sur une tablette, c'est le texte qui s'ouvre. Jusqu'à 600 pixels, « Agrandir » dessine
// la page deux fois et demie plus large, et elle défile dans son cadre.
const LISIBLE = 480;
const ETROIT = 600;
const largeur = () => document.querySelector('main')!.clientWidth;
const AGRANDI = 2.5;
// La largeur d'une page dessinée, en points : assez pour agrandir l'écran avec deux doigts sans que
// le texte se brouille. Une toile de plus de 16 millions de points reste blanche sur un iPhone.
const POINTS_AU_MOINS = 1400;
const POINTS_AU_PLUS = 2400;
const POINTS_EN_TOUT = 12_000_000;

export function lecteur(o: ALire): Page {
  const touche = o.touche ?? toucheEnregistrer;
  let etat: 'ferme' | 'ouvre' | 'attend' | 'sans-reseau' | 'refuse' | 'ailleurs' | 'ouvert' = 'ferme';
  // L'ouverture en cours, par son numéro : quitter l'écran la laisse tomber.
  let enCours = 0;
  let ouvertures = 0;
  let pdf: PdfOuvert | undefined;
  let contenu: Uint8Array | undefined;
  let adresse = '';
  let fini = !!o.lu;
  let enTexte: boolean | undefined;
  let agrandi = false;
  let defile = 0;
  let seTaire: (() => void) | undefined;
  // Les pages vivent à côté de l'écran, qui se réécrit quand un relais se reconnecte.
  const feuilles = Object.assign(document.createElement('div'), { id: 'feuilles' });
  const dessins = new Map<Element, () => void>();
  let visibles: IntersectionObserver | undefined;
  const taille = new ResizeObserver(() => suivre());

  const devenir = (suite: typeof etat) => {
    etat = suite;
    completer();
  };

  const dessiner = (feuille: Element) => {
    const toile = feuille.querySelector('canvas');
    if (!toile || !pdf || dessins.has(feuille)) return;
    const n = Number((feuille as HTMLElement).dataset.page);
    const { largeur, hauteur } = pdf.pages[n];
    const voulus = Math.max(POINTS_AU_MOINS, toile.getBoundingClientRect().width * devicePixelRatio);
    const { fini: dessinee, arreter } = pdf.dessiner(n, toile, Math.min(voulus, POINTS_AU_PLUS, Math.sqrt((POINTS_EN_TOUT * largeur) / hauteur)));
    dessins.set(feuille, arreter);
    dessinee.then(
      () => toile.setAttribute('data-dessinee', ''),
      (e) => dessins.get(feuille) === arreter && e?.name !== 'RenderingCancelledException' && devenir('refuse'),
    );
  };
  // Une toile garde ses points en mémoire : celles qui sont loin de l'écran rendent les leurs.
  const effacer = (feuille: Element) => {
    const arreter = dessins.get(feuille);
    if (!arreter) return;
    dessins.delete(feuille);
    arreter();
    const toile = feuille.querySelector('canvas')!;
    toile.removeAttribute('data-dessinee');
    toile.width = 0;
  };
  const guetter = () => {
    visibles?.disconnect();
    const main = document.querySelector('main');
    visibles = new IntersectionObserver((entrees) => entrees.forEach((e) => (e.isIntersecting ? dessiner(e.target) : effacer(e.target))), { root: main, rootMargin: '100% 0px' });
    for (const feuille of feuilles.children) visibles.observe(feuille);
  };

  const pageALEcran = () => {
    const { top, bottom } = document.querySelector('main')!.getBoundingClientRect();
    return Math.max(0, [...feuilles.children].filter((f) => f.getBoundingClientRect().top <= (top + bottom) / 2).length - 1);
  };

  const remplir = () => {
    const ici = feuilles.childElementCount && feuilles.isConnected ? pageALEcran() : 0;
    for (const feuille of [...dessins.keys()]) effacer(feuille);
    const { pages } = pdf!;
    feuilles.innerHTML = pages
      .map((p, n) => {
        const texte = p.blocs.map((b) => (b.titre ? `<h3>${esc(b.texte)}</h3>` : `<p>${esc(b.texte)}</p>`)).join('') || '<p>Cette page est une image, sans texte à lire.</p>';
        const nom = `data-page="${n}" aria-label="Page ${n + 1} sur ${pages.length}"`;
        if (enTexte && p.simple) return `<article class="feuille" ${nom}>${texte}</article>`;
        const forme = `aspect-ratio: ${p.largeur} / ${p.hauteur}${agrandi ? `; width: ${AGRANDI * 100}%` : ''}`;
        return `<article class="feuille dessinee" ${nom}${agrandi ? ' tabindex="0"' : ''}><canvas width="0" height="0" style="${forme}" aria-hidden="true"></canvas><div class="a-l-oreille">${texte}</div></article>`;
      })
      .join('');
    if (ici) feuilles.children[ici].scrollIntoView();
    guetter();
  };

  const suivre = () => {
    const main = document.querySelector('main');
    if (!main || !feuilles.isConnected) return;
    if (etat === 'ouvert') {
      if (pdf) remplacer('page', `page ${pageALEcran() + 1} sur ${pdf.pages.length}`);
      if (!fini && feuilles.lastElementChild!.getBoundingClientRect().bottom <= main.getBoundingClientRect().bottom + 24) {
        fini = true;
        o.fini?.();
      }
    }
    const ouvert = etat === 'ouvert' || etat === 'ailleurs';
    remplacer('touche', etat === 'refuse' ? '' : touche(ouvert && fini, ouvert ? (pdf?.pages.length ?? 1) : undefined));
  };

  const taireLaVoix = () => {
    seTaire?.();
    seTaire = undefined;
  };
  // La voix lit chaque paragraphe, et l'écran la suit : à la fin, tout a été lu.
  const lireAVoixHaute = () => {
    const textes = pdf!.pages.flatMap((p, page) => (p.blocs.length ? p.blocs.map((b, n) => ({ texte: b.texte, page, n })) : [{ texte: `La page ${page + 1} est une image, sans texte à lire.`, page, n: 0 }]));
    seTaire = ecouter(
      textes.map((t) => t.texte),
      (k) => {
        const { page, n } = textes[k];
        const feuille = feuilles.children[page];
        (feuille.classList.contains('dessinee') ? feuille : feuille.children[n]).scrollIntoView({ block: 'center' });
      },
      () => {
        seTaire = undefined;
        feuilles.lastElementChild!.scrollIntoView({ block: 'end' });
        completer();
      },
    );
  };

  const gestes = {
    retour: o.retour,
    ecouter: () => {
      if (seTaire) taireLaVoix();
      else lireAVoixHaute();
      completer();
    },
    page: () => {
      taireLaVoix();
      enTexte = !enTexte;
      remplir();
      completer();
    },
    agrandir: () => {
      agrandi = !agrandi;
      remplir();
      completer();
    },
    enregistrer: () => enregistrer(contenu!, o.sorte, o.nom ?? o.titre),
    ...o.gestes,
  };

  const mot = (texte: string) => `<p class="mono" role="status">${ic('clock')} ${texte}</p>`;
  const lecture = () => {
    if (etat === 'ailleurs') return '<p class="mono">Ce fichier s’ouvre dans une autre app. Enregistre-le pour le lire.</p>';
    if (etat === 'attend' && !seLitIci(o.sorte)) return mot(navigator.onLine ? 'Le fichier arrive.' : 'Pas de réseau. Le fichier arrivera dès qu’il revient.');
    if (etat === 'attend') return mot(navigator.onLine ? 'Le document arrive. Il s’ouvrira ici.' : 'Pas de réseau. Le document s’ouvrira ici dès qu’il revient.');
    if (etat === 'sans-reseau') return mot('Pas de réseau. Le document s’ouvrira ici dès qu’il revient.');
    if (etat === 'refuse') {
      return `${ligneDErreur('Ce document ne s’affiche pas en entier dans l’app. Enregistre-le pour l’ouvrir ailleurs.')}
        <button class="btn" id="enregistrer" data-geste="enregistrer">${ic('download')}Enregistrer</button>`;
    }
    if (etat !== 'ouvert') return mot('J’ouvre le document…');
    const pages = pdf?.pages ?? [];
    const dessinees = pages.some((p) => !enTexte || !p.simple);
    return [
      pages.some((p) => p.blocs.length) && peutEcouter() ? `<button class="btn" id="ecouter" data-geste="ecouter">${ic('volume-2')}${seTaire ? 'Arrêter' : 'Écouter'}</button>` : '',
      pages.some((p) => p.simple) ? `<button class="btn" id="voir" data-geste="page">${ic(enTexte ? 'eye' : 'file-text')}${enTexte ? 'Voir la page' : 'Voir le texte'}</button>` : '',
      dessinees && largeur() <= ETROIT ? `<button class="btn" id="agrandir" data-geste="agrandir">${agrandi ? 'Réduire' : 'Agrandir'}</button>` : '',
    ].join('');
  };
  const completer = () => {
    remplacer('faits', o.faits());
    remplacer('lecture', lecture());
    suivre();
  };

  const ouvrir = async () => {
    if (enCours) return;
    const ici = ++ouvertures;
    enCours = ici;
    if (etat === 'ferme') etat = 'ouvre';
    const quitte = () => enCours !== ici;
    try {
      const octets = await o.octets();
      if (quitte()) return;
      if (!octets) return devenir('attend');
      contenu = octets;
      if (!seLitIci(o.sorte)) return devenir('ailleurs');
      if (o.sorte === 'application/pdf') {
        const ouvert = await ouvrirLePdf(octets);
        if (quitte()) return ouvert.fermer();
        pdf = ouvert;
        remplir();
      } else {
        URL.revokeObjectURL(adresse);
        adresse = URL.createObjectURL(new Blob([octets as Uint8Array<ArrayBuffer>], { type: o.sorte }));
        const image = Object.assign(new Image(), { className: 'piece', alt: `${o.barre} : ${o.titre}`, src: adresse });
        await image.decode();
        if (quitte()) return;
        feuilles.replaceChildren(image);
      }
      document.querySelector('main')?.scrollTo(0, defile);
      devenir('ouvert');
    } catch (e) {
      if (!quitte()) devenir(codeDe(e) === 'sans-reseau' ? 'sans-reseau' : 'refuse');
    } finally {
      if (!quitte()) enCours = 0;
    }
  };

  return {
    rendre: () => {
      afficher(
        'tel',
        `${o.barre}, ${o.titre}`,
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">${esc(o.barre)}</h1><span class="mono" id="page"></span></header>
         <main class="page" id="lu" tabindex="0">
           <section><h2 class="gros">${esc(o.titre)}</h2><p class="mono">${esc(o.sous)}</p></section>
           <div class="note-gestes" id="lecture"></div>
           <div id="feuilles"></div>
           ${o.note ? `<p class="mono">${esc(o.note)}</p>` : ''}
         </main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button><div id="touche"></div></div><div id="faits"></div></footer>`,
        gestes,
      );
      const place = document.getElementById('feuilles')!;
      if (place !== feuilles) {
        place.replaceWith(feuilles);
        const main = document.querySelector('main')!;
        main.scrollTop = defile;
        main.onscroll = () => {
          if (etat === 'ouvert') defile = main.scrollTop;
          suivre();
        };
        enTexte ??= largeur() < LISIBLE;
        taille.disconnect();
        taille.observe(main);
        guetter();
      }
      completer();
      if (etat === 'ferme' || etat === 'attend' || etat === 'sans-reseau') void ouvrir();
    },
    fermer: () => {
      etat = 'ferme';
      enCours = 0;
      taireLaVoix();
      visibles?.disconnect();
      taille.disconnect();
      for (const feuille of [...dessins.keys()]) effacer(feuille);
      feuilles.replaceChildren();
      pdf?.fermer();
      pdf = undefined;
      contenu = undefined;
      URL.revokeObjectURL(adresse);
    },
  };
}
