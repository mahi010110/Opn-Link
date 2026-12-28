// Ce que partagent les écrans : écrire une page, les icônes, les heures, les gestes.

import { joursEntre } from './creneaux';
import type { Sorte } from './etat';

const echappes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => echappes[c]);

export const ic = (nom: string, taille = ''): string =>
  `<span class="ic ${taille}" aria-hidden="true" style="-webkit-mask-image:url(kit/assets/icons/${nom}.svg);mask-image:url(kit/assets/icons/${nom}.svg)"></span>`;

const espace = ' ';
export const heure = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getHours()}${espace}h${espace}${String(d.getMinutes()).padStart(2, '0')}`;
};
export const heureCourte = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const jour = (ms: number): string =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(ms));
export const dateIso = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/// « 240 Ko »
export const poids = (octets: number): string =>
  octets < 1_000_000 ? `${Math.max(1, Math.round(octets / 1000))}${espace}Ko` : `${(octets / 1_000_000).toFixed(1).replace('.', ',')}${espace}Mo`;
/// « 9:00 » devient « 9 h », « 12:30 » devient « 12 h 30 ».
export const horaire = (h: string): string => {
  const [heures, minutes = '00'] = h.split(':');
  return minutes === '00' ? `${Number(heures)}${espace}h` : `${Number(heures)}${espace}h${espace}${minutes}`;
};

/// « aujourd’hui à 8 h », « demain à 8 h », « lundi à 8 h » dans la semaine, puis la date.
export function aQuelMoment(ms: number, maintenant = Date.now()): string {
  const d = new Date(ms);
  const h = horaire(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`);
  const dans = joursEntre(dateIso(maintenant), dateIso(ms));
  if (dans === 0) return `aujourd’hui à ${h}`;
  if (dans === 1) return `demain à ${h}`;
  if (dans < 7) return `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(d)} à ${h}`;
  return `${jour(ms)} à ${h}`;
}

/// Le matin ou l'après-midi, d'après les horaires de l'après-midi (« 13:30-17:00 »).
/// L'appel de l'après-midi peut se lancer une heure avant son début.
export const demiJournee = (ms: number, apresMidi: string): 'matin' | 'apres-midi' => {
  const d = new Date(ms);
  const [h, m] = apresMidi.split('-')[0].split(':').map(Number);
  return d.getHours() * 60 + d.getMinutes() < h * 60 + m - 60 ? 'matin' : 'apres-midi';
};

export type Gestes = Record<string, (cible: HTMLElement) => void>;
/// Un écran écrit : son titre, son HTML sans l'heure, et ses gestes.
export interface Ecrit {
  titre: string;
  html: string;
  gestes: Gestes;
}
const RIEN: Ecrit = { titre: '', html: '', gestes: {} };
let ecrit = RIEN;

/// Les fenêtres côte à côte, quand il y a la place (fenetres.ts) : chaque écran s'écrit dans la sienne, et
/// un geste va à celle d'où il vient.
export interface CoteACote {
  ecrire(titre: string, html: string, gestes: Gestes): void;
  toucher(cible: HTMLElement): void;
}
let coteACote: CoteACote | undefined;
export function brancher(fenetres?: CoteACote): void {
  [coteACote, ecrit] = [fenetres, RIEN];
}

// Le retour du téléphone ferme la fenêtre (docs/regles.md, partie 2). Chaque fenêtre qu'on ouvre ajoute
// une page à l'historique, et la quitter touche « Retour ». À l'écran d'entrée il n'en reste aucune : le
// retour quitte l'app.
export const dansLHistorique = (): number => history.state?.ouvertes ?? 0;
let ouvertes = dansLHistorique();
let enRoute = false;
let dernierGeste: string | undefined;
let dernierRepere: string | undefined;
const boutonRetour = () => document.querySelector<HTMLElement>('[data-geste="retour"]');
function accorder(): void {
  if (enRoute) return;
  const trop = dansLHistorique() - ouvertes;
  enRoute = trop > 0;
  if (enRoute) history.go(-trop);
  for (let n = dansLHistorique(); n < ouvertes; ) history.pushState({ ouvertes: ++n }, '');
}
addEventListener('popstate', () => {
  const duTelephone = !enRoute && dansLHistorique() < ouvertes;
  enRoute = false;
  if (duTelephone) boutonRetour()?.click();
  accorder();
});
/// La fenêtre se ferme en relisant la page : l'historique est déjà comme il faut.
export function relireLaPage(): void {
  ouvertes = dansLHistorique();
  location.reload();
}
/// Un écran s'est écrit. `ouvre` : son titre n'est plus le même. Les onglets d'une classe sont une seule
/// fenêtre. Celle qu'un lien ouvre ne compte pas : le retour rend la page d'où l'on vient.
export function compterLesFenetres(ouvre: boolean): void {
  if (!boutonRetour()) ouvertes = 0;
  else if (ouvre && dernierGeste) {
    if (dernierGeste !== 'onglet') ouvertes = Math.max(1, ouvertes + (dernierGeste === 'retour' ? -1 : 1));
    dernierGeste = undefined;
  }
  accorder();
}

/// Une fenêtre quittée pour une autre : ce qu'on y avait touché, et de quoi la remettre à la même hauteur.
interface Quittee {
  repere?: string;
  remettre: () => void;
}
// « Retour » ramène là où on était. Le titre d'une fenêtre suffit à la retrouver : deux fenêtres n'ont
// jamais le même.
const quittees = new Map<string, Quittee>();
/// Une fenêtre prend la place d'une autre. Rend ce qu'elle était, quand « Retour » y ramène.
export function passer(avant: string, titre: string, remettre: () => void): Quittee | undefined {
  const quittee = dernierGeste === 'retour' ? quittees.get(titre) : undefined;
  quittees.delete(titre);
  quittees.set(avant, { repere: dernierRepere, remettre });
  return quittee;
}

document.addEventListener('click', (e) => {
  const lien = (e.target as Element).closest('a[href="#"]');
  if (lien) e.preventDefault();
  const cible = (e.target as Element).closest<HTMLElement>('[data-geste]');
  if (!cible || cible.hasAttribute('disabled')) return;
  [dernierGeste, dernierRepere] = [cible.dataset.geste, repereDe(cible)];
  if (coteACote) coteACote.toucher(cible);
  else ecrit.gestes[cible.dataset.geste!]?.(cible);
});

// À la souris et sur un iPhone, un bouton réécrit entre l'appui et le relâché perd le clic. Ce que le réseau change
// pendant ce temps s'écrit juste après : cent millisecondes, un iPhone donne le clic un peu plus tard.
const APPUI_MS = 3000;
const APRES_MS = 100;
let appui: ReturnType<typeof setTimeout> | undefined;
const apresLAppui = new Set<() => void>();
const appuyer = (ms: number) => {
  clearTimeout(appui);
  appui = setTimeout(relacher, ms);
};
function relacher(): void {
  clearTimeout(appui);
  appui = undefined;
  const attendent = [...apresLAppui];
  apresLAppui.clear();
  attendent.forEach((redessiner) => redessiner());
}
addEventListener('pointerdown', () => appuyer(APPUI_MS), true);
for (const fin of ['pointerup', 'pointercancel']) addEventListener(fin, () => appui && appuyer(APRES_MS), true);
// Ce que fait le geste, lui, se voit tout de suite.
addEventListener(
  'click',
  () => {
    clearTimeout(appui);
    appui = undefined;
    if (apresLAppui.size) setTimeout(relacher);
  },
  true,
);
/// Vrai pendant qu'on appuie sur l'écran : ce dessin attend qu'on relâche.
export const sousLeDoigt = (redessiner: () => void): boolean => appui !== undefined && !!apresLAppui.add(redessiner);

// L'erreur d'un champ s'en va dès qu'on le corrige, sans réécrire l'écran sous le clavier.
document.addEventListener('input', (e) => {
  const champ = e.target as Element;
  const erreur = champ.getAttribute('aria-describedby');
  if (!erreur?.startsWith('erreur')) return;
  document.getElementById(erreur)?.remove();
  champ.removeAttribute('aria-describedby');
  champ.classList.remove('faux');
});

const HORLOGE = /(id="horloge">)([^<]*)/;
/// Le jour et l'heure, dans la barre d'un écran.
export const horloge = (ms: number): string => `<span class="mono" id="horloge">${jour(ms)} · ${heure(ms)}</span>`;

const TITRE = ':is(h1, h2)[tabindex]';

/// De quoi retrouver un élément dans l'écran redessiné.
export function repereDe(e: Element | null): string | undefined {
  if (!e || e === document.body) return undefined;
  if (e.matches(TITRE)) return TITRE;
  if (e.id) return `#${CSS.escape(e.id)}`;
  const reperes = [...e.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'name' || a.name === 'value');
  return reperes.length ? e.localName + reperes.map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : undefined;
}

/// Le curseur de celui qui a le focus, à lui rendre une fois l'écran redessiné.
export const curseur = (): [number, number] | undefined => {
  const { selectionStart: debut, selectionEnd: fin } = document.activeElement as HTMLInputElement;
  return typeof debut === 'number' ? [debut, fin!] : undefined;
};
export function rendreLeFocus(cible: HTMLElement | null | undefined, ou?: [number, number]): void {
  cible?.focus({ preventScroll: true });
  if (ou) (cible as HTMLInputElement | undefined)?.setSelectionRange?.(...ou);
}

/// Réécrit des parties de la page. Une fenêtre qui s'ouvre donne le focus à son titre, et une fenêtre où
/// l'on revient, à ce qui l'avait fait quitter. La même, redessinée, le laisse sur ce qu'on touchait, un
/// champ avec son curseur, ou le passe au voisin de ce qui a disparu.
export function reecrire(zones: Element[], ouvre: boolean, ecrire: () => void, quittee?: Quittee): void {
  // Le champ caché de joindre.ts vit à côté de l'écran : il ne prend pas le focus.
  const prenables = () => zones.flatMap((z) => [...z.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, textarea')]);
  const tenu = zones.some((z) => z.contains(document.activeElement)) ? document.activeElement : null;
  const reperes = ouvre ? [quittee?.repere, TITRE] : [repereDe(tenu)];
  const place = ouvre ? -1 : prenables().findIndex((e) => e === tenu);
  const ou = tenu ? curseur() : undefined;
  ecrire();
  quittee?.remettre();
  const la = reperes.flatMap((r) => (r ? zones.map((z) => z.querySelector<HTMLElement>(r)) : [])).find(Boolean);
  rendreLeFocus(la || prenables()[Math.min(place, prenables().length - 1)], ou);
}

export const sansHeure = (html: string): string => html.replace(HORLOGE, '$1');
/// Le même écran, redessiné : il reste tel quel, et l'heure y avance seule. Un relais qui se reconnecte,
/// ou une minute qui passe, redessinait sinon la page sous le doigt.
export function dejaEcrit(avant: Ecrit, html: string): boolean {
  if (avant.html !== sansHeure(html)) return false;
  const heureIci = document.getElementById('horloge');
  const suite = html.match(HORLOGE);
  if (heureIci && suite) heureIci.textContent = suite[2];
  return true;
}

export const titreDeLaPage = (titre: string): string => `${titre} · Opn-Link`;

/// L'appareil qu'on a en main.
export const sorteDIci = (): Sorte => (matchMedia('(pointer: fine)').matches ? 'ordinateur' : Math.min(screen.width, screen.height) < 600 ? 'telephone' : 'tablette');
const APPAREILS: Record<Sorte, { nom: string; icone: string; mon: string; ce: string; un: string }> = {
  telephone: { nom: 'téléphone', icone: 'smartphone', mon: 'mon', ce: 'ce', un: 'un' },
  tablette: { nom: 'tablette', icone: 'smartphone', mon: 'ma', ce: 'cette', un: 'une' },
  ordinateur: { nom: 'ordinateur', icone: 'laptop', mon: 'mon', ce: 'cet', un: 'un' },
};
/// Un appareil dans une phrase : « mon téléphone », « cette tablette », « un ordinateur ».
export const lAppareil = (mot: 'mon' | 'ton' | 'ce' | 'un', sorte = sorteDIci()): string => {
  const a = APPAREILS[sorte];
  return `${mot === 'ton' ? a.mon.replace('m', 't') : a[mot]} ${a.nom}`;
};
export const iconeDeLAppareil = (sorte = sorteDIci()): string => APPAREILS[sorte].icone;
export const cetAppareil = (): string => lAppareil('ce');

/// Écrit un écran. Une fenêtre qui s'ouvre change le titre de la page ; la même, redessinée, garde sa
/// place.
export function afficher(classe: string, titre: string, html: string, gestes: Gestes): void {
  if (coteACote && classe === 'tel') return coteACote.ecrire(titre, html, gestes);
  const meme = document.body.className === classe && dejaEcrit(ecrit, html);
  const avant = ecrit.titre;
  ecrit = { titre, html: sansHeure(html), gestes };
  if (meme) return;
  const ouvre = document.title !== titreDeLaPage(titre);
  const defile = document.querySelector('main')?.scrollTop ?? 0;
  const remettre = () => document.querySelector('main')?.scrollTo(0, defile);
  const quittee = ouvre ? passer(avant, titre, remettre) : undefined;
  reecrire(
    [document.body],
    ouvre,
    () => {
      document.body.className = classe;
      document.body.innerHTML = html;
      document.title = titreDeLaPage(titre);
      if (!ouvre) remettre();
    },
    quittee,
  );
  compterLesFenetres(ouvre);
}

const remplis = new WeakMap<Element, string>();
/// Réécrit une partie de l'écran, si elle a changé, et rend si elle l'a été. Le focus y reste. Un
/// écran où un geste dure, lire ou dessiner, s'écrit une fois : le réécrire en entier arrêterait le geste.
export function remplacer(id: string, html: string): boolean {
  const ici = document.getElementById(id);
  if (!ici || remplis.get(ici) === html) return false;
  const tenu = ici.contains(document.activeElement) ? document.activeElement!.id : '';
  ici.innerHTML = html;
  remplis.set(ici, html);
  if (tenu) (document.getElementById(tenu) ?? ici.querySelector<HTMLElement>('button, input'))?.focus({ preventScroll: true });
  return true;
}

/// Un champ d'une ligne : son nom au-dessus, son erreur dessous. Ce qui est tapé reste.
export const champDeTexte = (id: string, libelle: string, valeur: string, attributs = '', erreur = ''): string =>
  `<label class="champ-nom" for="${id}">${libelle}</label>
   <input id="${id}" class="champ${erreur ? ' faux' : ''}" value="${esc(valeur)}" autocorrect="off" spellcheck="false"${attributs}${erreur ? ` aria-describedby="erreur-${id}"` : ''}>
   ${erreur ? ligneDErreur(erreur, `erreur-${id}`) : ''}`;
export const ligneDErreur = (erreur: string, id = ''): string => `<p class="erreur"${id ? ` id="${id}"` : ''} role="alert">${ic('info-box')}<span>${esc(erreur)}</span></p>`;

export const paves = (fait: number, total: number): string =>
  `<div class="paves" role="img" aria-label="${fait} sur ${total}">${Array.from({ length: total }, (_, n) => `<span class="pave${n < fait ? ' fait' : ''}"></span>`).join('')}</div>`;

/// Le code d'une classe tel qu'on l'affiche : trois blocs de cinq, en majuscules.
export const codeAffiche = (code: string): string => code.replace(/[\s-]/g, '').toUpperCase().replace(/(.{5})(?=.)/g, '$1 ');

/// Ajouter le site à l'écran d'accueil. Sur Android, le navigateur le propose par un événement
/// qu'on garde pour le bon moment. Sur iPhone, il faut passer par Safari.
let invitationAInstaller: (Event & { prompt?: () => Promise<void> }) | undefined;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  invitationAInstaller = e;
});

export const surLEcranDAccueil = (): boolean =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const surIPhone = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent);
export const installable = (): boolean => invitationAInstaller !== undefined;
export async function installer(): Promise<void> {
  await invitationAInstaller?.prompt?.();
  invitationAInstaller = undefined;
}
