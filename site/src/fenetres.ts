// Plusieurs fenêtres côte à côte, chez les responsables : l'entrée et la fenêtre ouverte à la tablette,
// « Mes cours » en plus quand elle est couchée, et à l'ordinateur. Ce sont les écrans du téléphone,
// chacun dans sa fenêtre. Leurs touches et leurs lignes de faits vont en bas, dans une barre commune.

import { type Ecrit, type Gestes, brancher, compterLesFenetres, curseur, dejaEcrit, passer, reecrire, rendreLeFocus, repereDe, sansHeure, titreDeLaPage } from './vue';

export type Place = 'cote' | 'entree' | 'ouverte';

// Les largeurs de docs/regles.md, partie 2. En rem : avec un texte agrandi, il tient moins de fenêtres.
const DEUX = 600 / 16;
const TROIS = 901 / 16;
// Un tableau à sept colonnes, à côté de « Mes cours ».
const TABLEAU = 1270 / 16;
// Celles des maquettes. À l'ordinateur, la classe a plus de place que le cours.
const LARGEURS = {
  tablette: { cote: '15rem', entree: 'minmax(0, 1fr)', ouverte: 'minmax(0, 1fr)' },
  ordinateur: { cote: '250px', entree: 'minmax(0, 5fr)', ouverte: 'minmax(0, 7fr)' },
};

let places: Place[] = [];
let ordinateur = false;
let largePourUnTableau = false;
const ecrits = new Map<Place, Ecrit>();
const contenus = new WeakMap<Element, string>();
/// Où s'écrit le prochain écran.
let ici: Place | 'repos' = 'ouverte';
/// Une fenêtre est ouverte à droite, à la place de la classe.
let ouverte = false;
/// D'où elle s'est ouverte : sa ligne est marquée, et le focus y revient quand elle se ferme.
let ouvreur: string | undefined;
/// Ce qu'on vient de toucher hors de la fenêtre de droite, et qui va peut-être y ouvrir quelque chose.
let touche: { repere: string; ligne: boolean } | undefined;

export const yALaPlace = (place: Place): boolean => places.includes(place);
export const aLOrdinateur = (): boolean => ordinateur;
/// Une fenêtre dont le `main` est `large` peut prendre la place du cours et de la classe.
export const tientUnTableau = (): boolean => largePourUnTableau;
/// Le dernier geste vient d'une autre fenêtre que celle de droite.
export const dAilleurs = (): boolean => !!touche;
/// À droite revient ce qu'on y faisait : l'entrée n'a pas ouvert cette fenêtre-là.
export const reprendre = (): void => void (ouvreur = undefined);

/// Ce que `faire` écrit va dans cette fenêtre. « repos » : à droite, quand rien n'y est ouvert.
export function dessiner(place: Place | 'repos', faire: () => void): void {
  const avant = ici;
  ici = place;
  try {
    faire();
  } finally {
    ici = avant;
  }
}

/// Un écran du téléphone, en morceaux : sa fenêtre, ses gestes et sa ligne de faits. De l'entrée, seule
/// la touche descend dans la barre commune : ses autres gestes restent dans sa fenêtre, comme une erreur.
function repartir(html: string, place: Place): Record<string, string> {
  const ecran = document.createElement('template');
  // Une page a un seul `main`, la fenêtre de droite, et un seul titre de premier rang : celui de l'entrée,
  // ou de cette fenêtre quand la classe n'a pas d'entrée à côté.
  const premier = place === (yALaPlace('entree') ? 'entree' : 'ouverte');
  const enFenetre = place === 'ouverte' ? html : html.replace('<main', '<div').replace('</main>', '</div>');
  ecran.innerHTML = premier ? enFenetre : enFenetre.replace('<h1', '<h2').replace('</h1>', '</h2>');
  const oter = (quoi: string): string =>
    [...ecran.content.querySelectorAll(quoi)]
      .map((e) => {
        e.remove();
        return e.outerHTML;
      })
      .join('');
  const haut = ecran.content.querySelector('.haut');
  haut?.remove();
  const faits = oter('.bas > .faits, .bas > #faits');
  const gestes = oter(place === 'entree' ? '.bas .touche' : '.bas > .gestes > *');
  const bas = ecran.content.querySelector('.bas');
  if (!bas?.textContent?.trim()) bas?.remove();
  return { haut: haut?.innerHTML ?? '', fenetre: ecran.innerHTML, gestes, faits };
}

/// De quoi remettre une fenêtre et ses grilles à la même hauteur, une fois réécrites. Une grille qui suit
/// le temps s'ouvre sur sa fin, et y reste quand une colonne s'ajoute.
function hauteurs(zone: HTMLElement, neuve = false): () => void {
  const page = () => zone.querySelector('.page, .fen-corps');
  const grilles = () => [...zone.querySelectorAll<HTMLElement>('.defile')];
  const suitLaFin = (g: HTMLElement) => 'fin' in g.dataset && g.scrollLeft + g.clientWidth >= g.scrollWidth - 1;
  const defile = neuve ? 0 : (page()?.scrollTop ?? 0);
  const defilent = new Map(neuve ? [] : grilles().map((g) => [g.dataset.defile, { x: suitLaFin(g) ? undefined : g.scrollLeft, y: g.scrollTop }]));
  return () => {
    page()?.scrollTo(0, defile);
    for (const g of grilles()) {
      const { x, y = 0 } = defilent.get(g.dataset.defile) ?? {};
      g.scrollTo(x ?? ('fin' in g.dataset ? g.scrollWidth : 0), y);
    }
  };
}
function remplir(zone: HTMLElement, contenu: string, ouvre: boolean): void {
  if (!ouvre && contenus.get(zone) === contenu) return;
  const remettre = hauteurs(zone, ouvre);
  zone.innerHTML = contenu;
  contenus.set(zone, contenu);
  remettre();
}

function ecrire(titre: string, html: string, gestes: Gestes): void {
  const place = ici === 'repos' ? 'ouverte' : ici;
  const avant = ecrits.get(place);
  const aDroite = place === 'ouverte';
  const seFerme = ouverte && ici === 'repos';
  const autre = avant?.titre !== titre || seFerme || (aDroite && !!touche?.ligne);
  const meme = !autre && dejaEcrit(avant!, html);
  ecrits.set(place, { titre, html: sansHeure(html), gestes });
  if (aDroite) {
    ouverte = ici === 'ouverte';
    if (ouverte && autre && touche) ouvreur = touche.repere;
    if (autre) touche = undefined;
  }
  if (!meme) {
    const zones = [...document.querySelectorAll<HTMLElement>(`[data-place="${place}"]`)];
    const tenait = zones.some((z) => z.contains(document.activeElement));
    // Une fenêtre qui s'ouvre prend le focus, et l'entrée d'une autre classe aussi. Ce qui change à côté
    // de ce qu'on fait ne le prend pas.
    const prend = autre && (tenait || (place === 'entree' ? !avant : ici === 'ouverte'));
    const morceaux = repartir(html, place);
    const siennes = zones.map((z) => hauteurs(z));
    const quittee = autre && aDroite && avant ? passer(avant.titre, titre, () => siennes.forEach((remettre) => remettre())) : undefined;
    reecrire(
      zones,
      prend,
      () => {
        for (const zone of zones) remplir(zone, morceaux[zone.dataset.partie!], autre);
      },
      quittee,
    );
    zones.find((z) => z.matches('section'))?.setAttribute('aria-label', titre);
    if (seFerme && prend && ouvreur) rendreLeFocus(document.querySelector<HTMLElement>(ouvreur));
  }
  if (!ouverte) ouvreur = undefined;
  marquer();
  const titreAvant = document.title;
  document.title = titreDeLaPage((ouverte ? undefined : ecrits.get('entree')?.titre) ?? ecrits.get('ouverte')?.titre ?? titre);
  compterLesFenetres(document.title !== titreAvant);
}

function marquer(): void {
  const choisie = ouvreur ? document.querySelector(ouvreur) : null;
  for (const ligne of document.querySelectorAll('[data-place="entree"] .rangee')) {
    ligne.classList.toggle('ici', ligne === choisie);
    if (ligne === choisie) ligne.setAttribute('aria-current', 'true');
    else ligne.removeAttribute('aria-current');
  }
}

function toucher(cible: HTMLElement): void {
  const { place } = cible.closest<HTMLElement>('[data-place]')!.dataset;
  touche = place === 'ouverte' ? undefined : { repere: `[data-place="${place}"] ${repereDe(cible)}`, ligne: cible.matches('.rangee') };
  ecrits.get(place as Place)?.gestes[cible.dataset.geste!]?.(cible);
}

/// Une autre classe s'affiche : ses fenêtres s'ouvrent.
export function oublier(): void {
  ecrits.delete('entree');
  ecrits.delete('ouverte');
  [ouverte, ouvreur, touche] = [false, undefined, undefined];
}

const cadre = (): string => {
  const zone = (place: Place, partie: string) => (yALaPlace(place) ? `<div data-place="${place}" data-partie="${partie}"></div>` : '');
  const fenetre = (place: Place) => {
    const balise = place === 'ouverte' ? 'div' : 'section';
    return `<${balise} class="fen${place === 'cote' ? ' cote' : ''}" data-place="${place}" data-partie="fenetre"></${balise}>`;
  };
  const largeurs = LARGEURS[ordinateur ? 'ordinateur' : 'tablette'];
  return `${ordinateur && yALaPlace('entree') ? '<header class="barre" data-place="entree" data-partie="haut"></header>' : ''}
    <div class="plan" style="--fenetres: ${places.map((p) => largeurs[p]).join(' ')}">${places.map(fenetre).join('')}</div>
    <footer class="bas"><div class="gestes">${zone('ouverte', 'gestes')}${zone('entree', 'gestes')}</div><div class="les-faits">${zone('entree', 'faits')}${zone('ouverte', 'faits')}</div></footer>`;
};

const champs = () => [...document.querySelectorAll<HTMLInputElement>('input[id]:not([type="radio"], [type="file"]), textarea[id]')];

/// Met côte à côte, parmi ces fenêtres, celles qui tiennent sur l'écran. Quand elles changent, tout se
/// redessine, et ce qu'on tapait reste. Une autre classe prend le focus.
export function disposer(voulues: Place[], redessiner: () => void): void {
  const racine = document.documentElement;
  const largeur = racine.clientWidth / parseFloat(getComputedStyle(racine).fontSize);
  const tiennent = largeur >= TROIS ? voulues : largeur >= DEUX ? voulues.filter((p) => p !== 'cote') : [];
  const suite = tiennent.length > 1 ? tiennent : [];
  const souris = suite.includes('cote') && matchMedia('(pointer: fine)').matches;
  const large = souris && largeur >= TABLEAU;
  if (suite.join() === places.join() && souris === ordinateur && large === largePourUnTableau) return;

  const autreClasse = places.length > 0 && !ecrits.has('ouverte');
  const tapes = new Map(champs().map((c) => [c.id, c.value]));
  const tenu = !autreClasse && document.activeElement?.matches('a, button, input, textarea') ? repereDe(document.activeElement) : undefined;
  const ou = tenu ? curseur() : undefined;
  // Tourner la tablette laisse ouverte la fenêtre de droite, et sa ligne marquée.
  if (!yALaPlace('entree') || !suite.includes('entree')) oublier();
  ecrits.clear();
  [places, ordinateur, largePourUnTableau] = [suite, souris, large];
  if (places.length) {
    document.body.className = ordinateur ? 'ordi' : 'tab';
    document.body.innerHTML = cadre();
    brancher({ ecrire, toucher });
  } else brancher();
  redessiner();
  for (const c of champs()) c.value = tapes.get(c.id) ?? c.value;
  if (tenu) rendreLeFocus(document.querySelector<HTMLElement>(tenu), ou);
}
