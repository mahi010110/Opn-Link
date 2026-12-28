import { prefixe } from './etat';

const BASES = ['classes', 'fichiers', 'preuves', 'feuilles'];
// Le thème n'est à personne. Les relais et le registre, seuls les tests les écrivent.
const RESTENT = ['theme', 'relais', 'registre'];

const effacerLaBase = (nom: string): Promise<void> =>
  new Promise((ok) => {
    try {
      const demande = indexedDB.deleteDatabase(prefixe + nom);
      // Tenue par un autre onglet, elle s'efface quand il se ferme.
      demande.onsuccess = demande.onerror = demande.onblocked = () => ok();
    } catch {
      ok(); // Ce navigateur n'a pas de base.
    }
  });

/// Efface tout ce que l'app garde de la personne sur cet appareil, sauf une clé qui sert encore.
export async function toutEffacer(sauf?: string): Promise<void> {
  for (const cle of Object.keys(localStorage)) {
    const nom = cle.slice(prefixe.length);
    if (cle.startsWith(prefixe) && nom !== sauf && !RESTENT.includes(nom)) localStorage.removeItem(cle);
  }
  await Promise.all(BASES.map(effacerLaBase));
}
