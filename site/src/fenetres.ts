// Plusieurs fenêtres côte à côte, chez les responsables : l'entrée et la fenêtre ouverte à la tablette,
// « Mes cours » en plus quand elle est couchée, et à l'ordinateur. Ce sont les écrans du téléphone,
// chacun dans sa fenêtre. Leurs touches et leurs lignes de faits vont en bas, dans une barre commune.
//
// Le bureau du centre a la colonne de ses classes, et une fenêtre à sa droite. À l'ordinateur, un chemin
// remplace la barre de cette fenêtre. Sur une tablette couchée, « À compléter » reste au milieu.

import { type Ecrit, type Gestes, brancher, compterLesFenetres, curseur, dejaEcrit, ic, passer, reecrire, rendreLeFocus, repereDe, sansHeure, titreDeLaPage } from './vue';

export type Place = 'cote' | 'entree' | 'ouverte';
/// Ce qu'un grand écran montre : le cours et sa classe, une classe sans cours, le bureau du centre, ou ce que voit la
/// salle, sans aucune fenêtre.
export type Disposition = 'cours' | 'seule' | 'bureau' | 'salle';

// Les largeurs de docs/regles.md, partie 2. En rem : avec un texte agrandi, il tient moins de fenêtres.
const DEUX = 600 / 16;
const TROIS = 901 / 16;
// Un tableau à sept colonnes, à côté de « Mes cours ».
const TABLEAU = 1270 / 16;
// Celles des maquettes. À l'ordinateur, la classe a plus de place que le cours.
const LARGEURS = {
  tablette: { cote: '15rem', entree: 'minmax(0, 1fr)', ouverte: 'minmax(0, 1fr)' },
  ordinateur: { cote: '250px', entree: 'minmax(0, 5fr)', ouverte: 'minmax(0, 7fr)' },
  bureauATrois: { cote: '15rem', entree: 'minmax(0, 1fr)', ouverte: 'minmax(0, 24rem)' },
  bureauALOrdinateur: { cote: '300px', entree: '', ouverte: 'minmax(0, 1fr)' },
};

let places: Place[] = [];
let ordinateur = false;
let bureau = false;
let largePourUnTableau = false;
let montree: Disposition | undefined;
const ecrits = new Map<Place, Ecrit>();
const contenus = new WeakMap<Element, string>();
/// Où s'écrit le prochain écran.
let ici: Place | 'repos' = 'ouverte';
/// Une fenêtre est ouverte à droite, à la place de la classe.
let ouverte = false;
/// D'où elle s'est ouverte : sa ligne est marquée, et le focus y revient quand elle se ferme.
let ouvreur: string | undefined;
let laClasse: () => string | undefined = () => undefined;
let titreADroite = '';
/// Ce qu'on vient de toucher hors de la fenêtre de droite, et qui va peut-être y ouvrir quelque chose.
let touche: { place: string; repere: string; ligne: boolean } | undefined;

/// Ce qu'on tapait quand la salle a pris tout l'écran : les fenêtres le retrouvent.
let tapeAvant: [string, string][] = [];

const largeur = (): number => {
  const html = document.documentElement;
  return html.clientWidth / parseFloat(getComputedStyle(html).fontSize);
};
export const yALaPlace = (place: Place): boolean => places.includes(place);
/// L'écran en tient plusieurs, même quand la salle n'en voit aucune.
export const plusieursTiennent = (): boolean => largeur() >= DEUX;
export const enSalle = (): boolean => montree === 'salle';
export const aLOrdinateur = (): boolean => ordinateur;
/// Une fenêtre dont le `main` est `large` peut prendre la place du cours et de la classe.
export const tientUnTableau = (): boolean => largePourUnTableau;
export const auBureau = (): boolean => bureau;
/// Au bureau, à l'ordinateur : un chemin est en haut de la fenêtre, avec sa touche, et ses faits en bas.
export const auChemin = (): boolean => bureau && ordinateur;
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

/// Les fenêtres par où on est passé, jusqu'à celle de droite : le titre de chacune, et le mot qui y ramène.
/// `perdue` : on ne sait pas d'où elle s'est ouverte, l'écran n'avait alors qu'une fenêtre.
let chemin: { titre: string; mot: string; perdue: boolean }[] = [];
// Ce que dit sa barre, sauf si elle en donne un autre : une conversation porte le même nom que la page de la
// personne.
const BARRE = /class="barre-titre"(?:[^>]*data-mot="([^"]*)")?[^>]*>([^<]*)/;
const RETOUR = 'data-geste="retour"';
function avancer(titre: string, html: string): void {
  // Une classe, et ce qui s'ouvre de la colonne ou de la barre du haut, viennent juste après le centre.
  const duBureau = !html.includes(RETOUR) || touche?.place === 'cote';
  const avant = duBureau ? [] : chemin;
  const deja = avant.findIndex((c) => c.titre === titre);
  const perdue = avant[deja]?.perdue ?? (!duBureau && !avant.length);
  const [, autre, barre] = BARRE.exec(html) ?? [];
  chemin = [...(deja < 0 ? avant : avant.slice(0, deja)), { titre, mot: autre ?? barre ?? titre, perdue }];
}
/// Le nom du centre, au début du chemin.
let racine = '';
export const nommerLeBureau = (centre: string): void => void (racine = centre);

/// À la place de la barre d'une fenêtre : le centre, les fenêtres d'avant, la sienne, puis ses gestes. Chaque
/// morceau ramène où il dit, et la touche du clavier écrite sur le dernier y ramène aussi. Un formulaire garde
/// ses gestes en dessous de ses champs, où cette touche-là efface ce qu'on tape.
function mettreLeChemin(ecran: DocumentFragment): void {
  const barre = ecran.querySelector('.barre')!;
  const titre = barre.querySelector('.barre-titre')!;
  titre.removeAttribute('class');
  const bas = ecran.querySelector('.bas');
  const seQuitte = bas?.querySelector(`[${RETOUR}]`);
  seQuitte?.remove();
  const avant = [racine, ...chemin.slice(0, -1).map((c) => c.mot)];
  if (chemin[0].perdue && avant.length === 1) avant.push('Retour');
  const tape = !!ecran.querySelector(':is(main, .bas) :is(input, textarea)');
  const morceau = (mot: string, n: number): string => {
    const combien = avant.length - n;
    const geste = combien === 1 && seQuitte ? RETOUR : n ? `data-geste="remonter" data-combien="${combien}"` : 'data-geste="bureau"';
    const touche = combien === 1 && !tape;
    return `<a href="#" ${geste}${touche ? ' aria-keyshortcuts="Backspace"' : ''}>${mot}${touche ? '<kbd aria-hidden="true">Retour arr.</kbd>' : ''}</a>`;
  };
  const gestes = tape ? [] : [...(bas?.querySelectorAll('.gestes > *') ?? [])];
  const enTete = document.createElement('div');
  enTete.className = 'chemin';
  // « À compléter » est tout en haut : il n'y a rien où remonter.
  const morceaux = 'racine' in (barre as HTMLElement).dataset ? [`<span>${racine}</span>`] : avant.map(morceau);
  enTete.innerHTML = `<nav aria-label="Chemin">${morceaux.map((m) => m + ic('chevron-right')).join('')}</nav>`;
  enTete.append(...barre.children, ...gestes);
  barre.replaceWith(enTete);
  const faits = [...(bas?.children ?? [])].filter((e) => e.matches('.faits, #faits'));
  if (!faits.length) return;
  const etat = document.createElement('footer');
  etat.className = 'fen-etat';
  etat.append(...faits);
  bas!.after(etat);
}

/// Un écran du téléphone, en morceaux : sa fenêtre, ses gestes et sa ligne de faits. De l'entrée, seule
/// la touche descend dans la barre commune : ses autres gestes restent dans sa fenêtre, comme une erreur.
function repartir(html: string, place: Place): Record<string, string> {
  const ecran = document.createElement('template');
  // Une page a un seul `main`, la fenêtre de droite, et un seul titre de premier rang : celui de l'entrée,
  // celui de cette fenêtre quand la classe n'a pas d'entrée à côté, ou le nom du centre à l'ordinateur.
  const premier = place === (auChemin() ? 'cote' : yALaPlace('entree') ? 'entree' : 'ouverte');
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
  const sansBarre = auChemin() && place === 'ouverte';
  if (sansBarre) mettreLeChemin(ecran.content);
  const faits = sansBarre ? '' : oter('.bas > .faits, .bas > #faits');
  const gestes = sansBarre ? '' : oter(place === 'entree' ? '.bas .touche' : '.bas > .gestes > *');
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
  // Au bureau, ce qu'on choisit dans la colonne s'ouvre à droite, sans entrée à soi : le focus y va.
  const choisie = aDroite && (bureau && touche?.place === 'cote' ? autre : !avant && !yALaPlace('entree'));
  ecrits.set(place, { titre, html: sansHeure(html), gestes });
  if (aDroite) {
    avancer(titre, html);
    titreADroite = avecSaClasse(titre);
    ouverte = ici === 'ouverte';
    if (ouverte && autre && touche) ouvreur = touche.repere;
    if (autre) touche = undefined;
  }
  if (!meme) {
    const zones = [...document.querySelectorAll<HTMLElement>(`[data-place="${place}"]`)];
    const tenait = zones.some((z) => z.contains(document.activeElement));
    // Une fenêtre qui s'ouvre prend le focus, et l'entrée d'une autre classe aussi. Ce qui change à côté
    // de ce qu'on fait ne le prend pas.
    const prend = autre && (tenait || choisie || (place === 'entree' ? !avant : ici === 'ouverte'));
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
  document.title = titreDeLaPage((ouverte ? undefined : ecrits.get('entree')?.titre) ?? (ecrits.has('ouverte') ? titreADroite : titre));
  compterLesFenetres(document.title !== titreAvant);
}

// Au bureau, une ligne ouvre la fenêtre d'une classe à la place de celle d'une autre : la même personne, le
// même document. Le titre de la page dit laquelle.
function avecSaClasse(titre: string): string {
  const classe = bureau && laClasse();
  return classe && classe !== titre ? `${titre} · ${classe}` : titre;
}

function marquer(): void {
  const choisie = ouvreur ? document.querySelector(ouvreur)?.closest('.rangee') : null;
  for (const ligne of document.querySelectorAll('[data-place="entree"] .rangee')) {
    ligne.classList.toggle('ici', ligne === choisie);
    if (ligne === choisie) ligne.setAttribute('aria-current', 'true');
    else ligne.removeAttribute('aria-current');
  }
}

function toucher(cible: HTMLElement): void {
  const { place } = cible.closest<HTMLElement>('[data-place]')!.dataset;
  const { geste, combien } = cible.dataset;
  touche = place === 'ouverte' ? undefined : { place: place!, repere: `[data-place="${place}"] ${repereDe(cible)}`, ligne: cible.matches('.rangee') };
  // Remonter le chemin, c'est revenir autant de fois.
  if (geste === 'remonter') {
    for (let n = Number(combien); n > 0; n--) document.querySelector<HTMLElement>(`[${RETOUR}]`)?.click();
    return;
  }
  ecrits.get(geste === 'bureau' ? 'cote' : (place as Place))?.gestes[geste!]?.(cible);
}

/// Une autre classe s'affiche : ses fenêtres s'ouvrent. Au bureau, l'entrée n'est à aucune classe : elle
/// reste, et la ligne qu'on vient d'y toucher sera marquée. `saufADroite` : ce qu'on ouvre de cette classe
/// ramène ensuite à la fenêtre de droite, où l'on retrouve sa place.
export function oublier(saufADroite = false): void {
  if (!bureau) {
    ecrits.delete('entree');
    touche = undefined;
  }
  if (!saufADroite) ecrits.delete('ouverte');
  [ouverte, ouvreur] = [false, undefined];
}

const cadre = (): string => {
  const zone = (place: Place, partie: string) => (yALaPlace(place) ? `<div data-place="${place}" data-partie="${partie}"></div>` : '');
  const fenetre = (place: Place) => {
    const balise = place === 'ouverte' ? 'div' : 'section';
    return `<${balise} class="fen${place === 'cote' ? ' cote' : ''}" data-place="${place}" data-partie="fenetre"></${balise}>`;
  };
  const largeurs = LARGEURS[auChemin() ? 'bureauALOrdinateur' : ordinateur ? 'ordinateur' : bureau && yALaPlace('entree') ? 'bureauATrois' : 'tablette'];
  // La barre du haut vient de l'entrée d'une classe, ou de la colonne du bureau.
  const enHaut = auChemin() ? 'cote' : 'entree';
  return `${ordinateur && yALaPlace(enHaut) ? `<header class="barre" data-place="${enHaut}" data-partie="haut"></header>` : ''}
    <div class="plan" style="--fenetres: ${places.map((p) => largeurs[p]).join(' ')}">${places.map(fenetre).join('')}</div>
    ${auChemin() ? '' : `<footer class="bas"><div class="gestes">${zone('ouverte', 'gestes')}${zone('entree', 'gestes')}</div><div class="les-faits">${zone('entree', 'faits')}${zone('ouverte', 'faits')}</div></footer>`}`;
};

const champs = () => [...document.querySelectorAll<HTMLInputElement>('input[id]:not([type="radio"], [type="file"]), textarea[id]')];

/// Les fenêtres qui tiennent sur l'écran. Le bureau n'en a que deux à l'ordinateur : « À compléter » y est
/// aussi large qu'une classe.
function quiTiennent(quoi: Disposition | undefined, largeur: number, souris: boolean): Place[] {
  if (!quoi || quoi === 'salle' || largeur < DEUX) return [];
  const trois = largeur >= TROIS;
  if (quoi === 'bureau') return trois && !souris ? ['cote', 'entree', 'ouverte'] : ['cote', 'ouverte'];
  if (quoi === 'seule') return trois ? ['cote', 'ouverte'] : [];
  return trois ? ['cote', 'entree', 'ouverte'] : ['entree', 'ouverte'];
}

/// Met côte à côte les fenêtres qui tiennent sur l'écran, ou une seule sans `quoi`. Quand elles changent,
/// tout se redessine, et ce qu'on tapait reste. Une autre classe prend le focus, comme l'appel ou le bureau
/// qui s'ouvre. `nomDeLaClasse` : celle qui est à l'écran, s'il y en a une.
export function disposer(quoi: Disposition | undefined, redessiner: () => void, nomDeLaClasse: () => string | undefined): void {
  laClasse = nomDeLaClasse;
  const enRem = largeur();
  const fine = matchMedia('(pointer: fine)').matches;
  const suite = quiTiennent(quoi, enRem, fine);
  const souris = fine && enRem >= TROIS && suite.includes('cote');
  const large = souris && enRem >= TABLEAU;
  const auBureau = quoi === 'bureau' && suite.length > 0;
  const memeCadre = suite.join() === places.join() && souris === ordinateur && large === largePourUnTableau && auBureau === bureau;
  if (memeCadre && enSalle() === (quoi === 'salle')) return;

  const autre = places.length > 0 && (!ecrits.has('ouverte') || quoi !== montree);
  const tapes = new Map([...tapeAvant, ...champs().map((c): [string, string] => [c.id, c.value])]);
  tapeAvant = quoi === 'salle' ? [...tapes] : [];
  const tenu = !autre && document.activeElement?.matches('a, button, input, textarea') ? repereDe(document.activeElement) : undefined;
  const ou = tenu ? curseur() : undefined;
  // Tourner la tablette laisse ouverte la fenêtre de droite, et sa ligne marquée.
  if (!yALaPlace('entree') || !suite.includes('entree')) oublier();
  ecrits.clear();
  [places, ordinateur, largePourUnTableau, bureau, montree] = [suite, souris, large, auBureau, quoi];
  if (places.length) {
    document.body.className = `${ordinateur ? 'ordi' : 'tab'}${bureau ? ' bureau' : ''}`;
    document.body.innerHTML = cadre();
    brancher({ ecrire, toucher });
  } else brancher();
  redessiner();
  for (const c of champs()) c.value = tapes.get(c.id) ?? c.value;
  if (tenu) rendreLeFocus(document.querySelector<HTMLElement>(tenu), ou);
}
