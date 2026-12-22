// Ce que partagent les écrans : écrire une page, les icônes, les heures, les gestes.

import { joursEntre } from './creneaux';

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

type Geste = (cible: HTMLElement) => void;
let gestes: Record<string, Geste> = {};

document.addEventListener('click', (e) => {
  const lien = (e.target as Element).closest('a[href="#"]');
  if (lien) e.preventDefault();
  const cible = (e.target as Element).closest<HTMLElement>('[data-geste]');
  if (cible && !cible.hasAttribute('disabled')) gestes[cible.dataset.geste!]?.(cible);
});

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

let affiche = '';

const TITRE = ':is(h1, h2)[tabindex]';
// Le champ caché de joindre.ts vit à côté de l'écran : il ne prend pas le focus.
const prenables = () => [...document.body.querySelectorAll<HTMLInputElement>('a[href], button:not([disabled]), input, textarea')];

// De quoi retrouver, dans l'écran redessiné, l'élément qui avait le focus.
function repereDuFocus(): string | undefined {
  const e = document.activeElement;
  if (!e || e === document.body) return undefined;
  if (e.matches(TITRE)) return TITRE;
  if (e.id) return `#${CSS.escape(e.id)}`;
  const reperes = [...e.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'name' || a.name === 'value');
  return reperes.length ? e.localName + reperes.map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : undefined;
}

/// Écrit un écran. Une fenêtre qui s'ouvre change le titre de la page, et le focus va au sien. La
/// même fenêtre redessinée garde sa place, et le focus reste sur ce qu'on touchait, un champ avec
/// son curseur, ou passe au voisin de ce qui a disparu. Un écran qui n'a pas changé reste tel quel,
/// et l'heure y avance seule : un relais qui se reconnecte, ou une minute qui passe, redessinait
/// sinon la page sous le doigt.
export function afficher(classe: string, titre: string, html: string, nouveauxGestes: Record<string, Geste>): void {
  gestes = nouveauxGestes;
  const sansHeure = html.replace(HORLOGE, '$1');
  if (document.body.className === classe && affiche === sansHeure) {
    const heureIci = document.getElementById('horloge');
    if (heureIci) heureIci.textContent = html.match(HORLOGE)![2];
    return;
  }
  const titreDeLaPage = `${titre} · Opn-Link`;
  const ouvre = document.title !== titreDeLaPage;
  const repere = ouvre ? TITRE : repereDuFocus();
  const place = ouvre ? -1 : prenables().findIndex((e) => e === document.activeElement);
  const { selectionStart: debut, selectionEnd: fin } = prenables()[place] ?? {};
  const defile = ouvre ? 0 : (document.querySelector('main')?.scrollTop ?? 0);
  affiche = sansHeure;
  document.body.className = classe;
  document.body.innerHTML = html;
  document.title = titreDeLaPage;
  document.querySelector('main')?.scrollTo(0, defile);
  const cible = (repere && document.querySelector<HTMLInputElement>(repere)) || prenables()[Math.min(place, prenables().length - 1)];
  cible?.focus({ preventScroll: true });
  if (typeof debut === 'number') cible?.setSelectionRange?.(debut, fin!);
}

const ecrit = new WeakMap<Element, string>();
/// Réécrit une partie de l'écran, si elle a changé, et rend si elle l'a été. Le focus y reste. Un
/// écran où un geste dure, lire ou dessiner, s'écrit une fois : le réécrire en entier arrêterait le geste.
export function remplacer(id: string, html: string): boolean {
  const ici = document.getElementById(id);
  if (!ici || ecrit.get(ici) === html) return false;
  const tenu = ici.contains(document.activeElement) ? document.activeElement!.id : '';
  ici.innerHTML = html;
  ecrit.set(ici, html);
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
