// Les écrans à part : chacun est un morceau du site, chargé quand on l'ouvre, pour que le premier
// chargement tienne sous son plafond (docs/regles.md, partie 4).

/// Un écran ouvert par-dessus le suivi d'une classe. Il a son état et ses gestes, et le suivi le
/// redessine quand quelque chose change.
export interface Page {
  rendre(): void;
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
