// Les écrans à part : chacun est un morceau du site, chargé quand on l'ouvre, pour que le premier
// chargement tienne sous son plafond (docs/regles.md, partie 4).

import { afficher, dansLHistorique, ic } from './vue';

/// Un écran ouvert par-dessus le suivi d'une classe. Il a son état et ses gestes, et le suivi le
/// redessine quand quelque chose change.
export interface Page {
  rendre(): void;
  /// L'écran n'est plus là : ce qu'il tenait se relâche. Il peut se rouvrir.
  fermer?(): void;
  /// On y a tapé quelque chose qui n'est pas parti. À côté de l'entrée, on peut le quitter pour autre
  /// chose : il revient ensuite.
  readonly aFinir?: boolean;
}

/// Le lien qui a ouvert la page a servi : la recharger ne le rejoue pas.
export const oublierLeLien = (): void => history.replaceState(history.state, '', location.pathname + location.search);

/// Comme si on ouvrait ce lien : la page se relit, et prend le cœur et les écrans qu'il lui faut. C'est
/// une fenêtre de plus : le retour du téléphone la ferme.
export function ouvrirLeLien(ancre: string): void {
  history.pushState({ ouvertes: dansLHistorique() + 1 }, '', ancre);
  location.reload();
}

const RECHARGE = 'opl_proto_recharge';

// Dans un navigateur qui ne garde rien, la page ne saurait pas qu'elle s'est déjà rechargée, et
// recommencerait sans fin.
function dejaRechargee(): boolean {
  try {
    if (sessionStorage.getItem(RECHARGE)) return true;
    sessionStorage.setItem(RECHARGE, '1');
    return false;
  } catch {
    return true;
  }
}
function oublierLaRecharge(): void {
  try {
    sessionStorage.removeItem(RECHARGE);
  } catch {
    // Rien n'y était gardé.
  }
}

/// Charge un morceau du site. Une nouvelle version a pu remplacer les morceaux pendant que la page
/// était ouverte : la page se recharge alors, une seule fois, et prend la nouvelle.
export async function charger<T>(importer: () => Promise<T>): Promise<T> {
  try {
    const module = await importer();
    oublierLaRecharge();
    return module;
  } catch (e) {
    if (!navigator.onLine || dejaRechargee()) throw e;
    location.reload();
    return new Promise(() => {});
  }
}

/// Reprendre sa place, sur un appareil dont ce qu'il garde ne s'ouvre plus : la copie le remplace.
export const A_NEUF = '#secours-a-neuf';
export const ligneDuSecours = `<button class="rangee" data-geste="secours">${ic('key', 'ic-20')}<div><b>J’ai une phrase de secours</b><span class="mono">12 mots, pour reprendre ta place</span></div>${ic('chevron-right')}</button>`;

/// `secours` : ce que garde l'appareil ne se relit pas, et la phrase de secours peut le remplacer.
export const ecranDArret = (titre: string, pictogramme: string, mot: string, secours = false): void =>
  afficher(
    'tel',
    titre,
    `<header class="barre"><h1 class="barre-titre">Opn-Link</h1></header>
     <main class="page"><section class="reponse">${ic(pictogramme, 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">${titre}</h2><p class="mono">${mot}</p></div></section>${secours ? `<div class="liste">${ligneDuSecours}</div>` : ''}</main>
     <footer class="bas"><div class="gestes"><button class="touche" data-geste="reessayer">${ic('reload', 'ic-24')}<span>Réessayer</span></button></div></footer>`,
    { reessayer: () => location.reload(), secours: () => ouvrirLeLien(A_NEUF) },
  );

/// Il manque de quoi ouvrir le premier écran, sur l'appareil et sur le réseau : la page l'attend, et
/// le dit.
export async function attendreLeReseau(erreur: unknown): Promise<never> {
  if (!(erreur instanceof TypeError)) throw erreur;
  ecranDArret('Pas de réseau', 'reload', 'Cet écran s’ouvre dès qu’il revient');
  addEventListener('online', () => location.reload());
  return new Promise(() => {});
}

/// L'app ne peut pas s'ouvrir, et la page dit pourquoi. Ce que garde l'appareil reste tel quel. Un
/// tuteur peut lire cet écran : il ne tutoie personne.
export function neSOuvrePas(erreur: unknown): void {
  console.error(erreur);
  const navigateur = typeof WebAssembly === 'undefined' || erreur instanceof WebAssembly.CompileError;
  ecranDArret(
    'Opn-Link ne s’ouvre pas',
    'info-box',
    navigateur
      ? 'Ce navigateur est trop ancien, ou un réglage le bloque, comme le mode Isolement d’un iPhone. Un navigateur à jour ou un autre appareil l’ouvre.'
      : 'Cette version ne sait pas lire ce que garde cet appareil. Rien n’est effacé.',
    !navigateur && !location.hash.startsWith('#t='),
  );
  if (!navigateur) prendreLaDerniereVersion();
}

/// Ce que cette page ne sait pas lire vient sans doute d'une version plus récente : elle la demande, et
/// se recharge dès que le service worker l'a, si `libre` dit qu'on n'y fait rien d'autre.
export function prendreLaDerniereVersion(libre = () => true): void {
  navigator.serviceWorker?.addEventListener('controllerchange', () => libre() && location.reload());
  navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
}
