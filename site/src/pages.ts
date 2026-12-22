// Les écrans à part : chacun est un morceau du site, chargé quand on l'ouvre, pour que le premier
// chargement tienne sous son plafond (docs/regles.md, partie 4).

import { afficher, ic } from './vue';

/// Un écran ouvert par-dessus le suivi d'une classe. Il a son état et ses gestes, et le suivi le
/// redessine quand quelque chose change.
export interface Page {
  rendre(): void;
  /// L'écran n'est plus là : ce qu'il tenait se relâche. Il peut se rouvrir.
  fermer?(): void;
}

/// Le lien qui a ouvert la page a servi : la recharger ne le rejoue pas.
export const oublierLeLien = (): void => history.replaceState(null, '', location.pathname + location.search);

/// Comme si on ouvrait ce lien : la page se relit, et prend le cœur et les écrans qu'il lui faut.
export function ouvrirLeLien(ancre: string): void {
  history.replaceState(null, '', ancre);
  location.reload();
}

const RECHARGE = 'opl_proto_recharge';

/// Charge un morceau du site. Une nouvelle version a pu remplacer les morceaux pendant que la page
/// était ouverte : la page se recharge alors, une seule fois, et prend la nouvelle.
export async function charger<T>(importer: () => Promise<T>): Promise<T> {
  try {
    const module = await importer();
    sessionStorage.removeItem(RECHARGE);
    return module;
  } catch (e) {
    if (!navigator.onLine || sessionStorage.getItem(RECHARGE)) throw e;
    sessionStorage.setItem(RECHARGE, '1');
    location.reload();
    return new Promise(() => {});
  }
}

/// Il manque de quoi ouvrir le premier écran, sur l'appareil et sur le réseau : la page l'attend, et
/// le dit.
export async function attendreLeReseau(erreur: unknown): Promise<never> {
  if (!(erreur instanceof TypeError)) throw erreur;
  afficher(
    'tel',
    'Pas de réseau',
    `<header class="barre"><h1 class="barre-titre">Opn-Link</h1></header>
     <main class="page"><section class="reponse">${ic('reload', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Pas de réseau</h2><p class="mono">Cet écran s’ouvre dès qu’il revient</p></div></section></main>
     <footer class="bas"><div class="gestes"><button class="touche" data-geste="reessayer">${ic('reload', 'ic-24')}<span>Réessayer</span></button></div></footer>`,
    { reessayer: () => location.reload() },
  );
  addEventListener('online', () => location.reload());
  return new Promise(() => {});
}
