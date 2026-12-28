// « Moi » et la fenêtre « Nom », chez l'apprenant comme chez un responsable : le nom que voient les
// autres, qu'on corrige soi-même, ses appareils, la phrase de secours et le thème.

import { nomDe } from './contexte';
import { champDuNom, type Erreurs } from './entree';
import { type AutreAppareil, type Theme, appliquerLeTheme, ecrire, estRelie, lire, mesAppareils, noterMesAppareils, secours } from './etat';
import { ligneDuSecours } from './pages';
import { enTitre } from './textes';
import { afficher, cetAppareil, esc, ic, iconeDeLAppareil, jour, lAppareil, sorteDIci } from './vue';

type Gestes = Parameters<typeof afficher>[3];
type Nom = { prenom: string; nom: string };

/// Ce qui change d'un rôle à l'autre : qui voit le nom, et à qui part la correction.
export interface PourQui {
  /// « le nom que voient les responsables »
  voit: string;
  /// « part aux responsables »
  part: string;
  /// La phrase de la fenêtre « Nom ».
  verront: string;
  /// « signe ta présence » : ce que fait l'appareil qui tient la place, et lui seul.
  place: string;
}

const ANNULER_MS = 30_000;
const COMME = { telephone: 'le téléphone', tablette: 'la tablette', ordinateur: 'l’ordinateur' };
const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;

const enSecondes = (ms: number): string => `${Math.max(1, Math.ceil((ms - Date.now()) / 1000))}\u00a0s`;

/// Cet appareil et les autres. Celui qui tient la place en relie et en retire. Un appareil relié s'efface de
/// lui-même, et peut prendre la place avec la phrase de secours.
function mesAppareilsHtml(place: string): string {
  const { relie, autres = [] } = mesAppareils() ?? {};
  const rangee = (sorte: AutreAppareil['sorte'], nom: string, sous: string, bouton = '') =>
    `<div class="rangee">${ic(iconeDeLAppareil(sorte), 'ic-20')}<div><b>${enTitre(nom)}</b><span class="mono">${esc(sous)}</span></div>${bouton}</div>`;
  if (relie) {
    const [autre] = autres;
    return `<div class="liste">${rangee(sorteDIci(), cetAppareil(), `relié le ${jour(relie)}`)}${rangee(autre.sorte, lAppareil('ton', autre.sorte), `${autre.navigateur} · ${place}`)}${ligneDuSecours}</div>
      <div class="note-gestes"><button class="btn" data-geste="effacerIci">${ic('trash')}Effacer ${cetAppareil()}</button></div>`;
  }
  const lignes = autres.map(({ id, sorte, navigateur, depuis, retire }) =>
    retire
      ? rangee(sorte, lAppareil('un', sorte), `s’efface dans ${enSecondes(retire)}`, `<button class="btn" data-geste="garderAppareil" data-appareil="${id}">${ic('undo')}Annuler</button>`)
      : rangee(sorte, lAppareil('un', sorte), `${navigateur} · depuis le ${jour(depuis)}`, `<button class="btn" data-geste="retirerAppareil" data-appareil="${id}">Retirer</button>`),
  );
  return `<div class="liste">${rangee(sorteDIci(), cetAppareil(), place)}${lignes.join('')}<button class="rangee" data-geste="relier"><div><b>Relier un autre appareil</b></div>${ic('chevron-right')}</button></div>`;
}
const retirer = (c: HTMLElement, retire?: number): void => {
  const miens = mesAppareils()!;
  noterMesAppareils({ ...miens, autres: miens.autres.map((a) => (a.id === c.dataset.appareil ? { ...a, retire } : a)) });
};
/// Leurs gestes, sauf « Relier », qui ouvre une page.
export const gestesDesAppareils = (redessiner: () => void): Gestes => ({
  retirerAppareil: (c) => {
    retirer(c, Date.now() + ANNULER_MS);
    redessiner();
  },
  garderAppareil: (c) => {
    retirer(c);
    redessiner();
  },
  effacerIci: () => {
    noterMesAppareils({ ...mesAppareils()!, efface: Date.now() + ANNULER_MS });
    location.reload();
  },
});
/// Un appareil se retire dans quelques secondes : l'écran les compte.
export const unSeRetire = (): boolean => !!mesAppareils()?.autres.some((a) => a.retire);

/// « Moi » : le nom, avec « Corriger », ou le nom qui attend de partir, avec « Annuler ». Puis
/// l'identité, chez l'apprenant, ses appareils, la phrase de secours et le thème.
export function afficherMoi(classe: string, nom: Nom, attente: (Nom & { part: number }) | undefined, pourQui: PourQui, faits: string, gestes: Gestes, identite = ''): void {
  const choisi = lire<Theme>('theme');
  const choix = (valeur: string, libelle: string, coche: boolean) =>
    `<label><input type="radio" name="theme" value="${valeur}"${coche ? ' checked' : ''}><span class="rond"></span>${libelle}</label>`;
  const ligneDuNom = attente
    ? `<div class="rangee"><div><b>${esc(nomDe(attente))}</b><span class="mono">${pourQui.part} dans ${enSecondes(attente.part)}</span></div><button class="btn" data-geste="annulerNom">${ic('undo')}Annuler</button></div>`
    : `<div class="rangee"><div><b>${esc(nomDe(nom))}</b><span class="mono">${pourQui.voit}</span></div><button class="btn" data-geste="corrigerNom">Corriger</button></div>`;
  afficher(
    'tel',
    'Moi',
    `<header class="barre"><h1 class="barre-titre" tabindex="-1">Moi</h1><span class="mono">${esc(classe)}</span></header>
     <main class="page">
       <div class="liste">${ligneDuNom}</div>
       ${identite}
       <section class="bloc"><p class="etiquette">Mes appareils</p>${mesAppareilsHtml(pourQui.place)}</section>
       ${estRelie() ? '' : laPhrase()}
       <section class="bloc"><p class="etiquette">Thème</p><div class="choix" role="radiogroup" aria-label="Thème">${choix('telephone', `Comme ${COMME[sorteDIci()]}`, !choisi)}${choix('clair', 'Clair', choisi === 'clair')}${choix('sombre', 'Sombre', choisi === 'sombre')}</div></section>
     </main>
     <footer class="bas"><div class="gestes">${retour}</div>${faits}</footer>`,
    gestes,
  );
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="theme"]')) {
    radio.onchange = () => {
      ecrire('theme', radio.value === 'telephone' ? null : radio.value);
      appliquerLeTheme();
    };
  }
}

const laPhrase = (): string =>
  `<section class="bloc"><p class="etiquette">Ma phrase de secours</p><div class="liste"><div class="rangee">${ic('key', 'ic-20')}<div><b>12 mots, à garder sur papier</b><span class="mono">elle te rend ta place si tu perds ${cetAppareil()}</span></div><button class="btn" data-geste="secours">Voir</button></div></div></section>`;

/// La phrase de secours est due une fois : elle attend à l'écran d'entrée jusqu'à « C'est noté ». Un appareil
/// relié n'en a pas.
export const ligneDeLaPhrase = (): string =>
  secours().notee || estRelie() ? '' : `<button class="rangee" data-geste="secours">${ic('key', 'ic-20')}<div><b>Ta phrase de secours</b><span class="mono">12 mots, à garder sur papier</span></div>${ic('chevron-right')}</button>`;

/// La fenêtre « Nom » : les deux champs de « Rejoindre », et qui verra la correction.
export function afficherNom(classe: string, saisi: Nom, erreurs: Erreurs, pourQui: PourQui, faits: string, gestes: Gestes): void {
  afficher(
    'tel',
    'Nom',
    `<header class="barre"><h1 class="barre-titre" tabindex="-1">Nom</h1><span class="mono">${esc(classe)}</span></header>
     <main class="page">
       <div class="bloc">${champDuNom(erreurs, 'prenom', 'Prénom', saisi.prenom, 'given-name')}</div>
       <div class="bloc">${champDuNom(erreurs, 'nom', 'Nom', saisi.nom, 'family-name')}</div>
       <p class="mono">${pourQui.verront}</p>
     </main>
     <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="corriger">${ic('pencil', 'ic-24')}<span>Corriger</span></button></div>${faits}</footer>`,
    gestes,
  );
}
