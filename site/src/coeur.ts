// Le cœur compilé en WebAssembly, servi à côté de app.js en deux versions. Celle d'un apprenant ou
// d'un tuteur laisse de côté ce que seul un responsable appelle : 26 Ko de moins à télécharger.
export type Coeur = typeof import('../dist/coeur/leger/opn_core.js');
export type Appareil = import('../dist/coeur/leger/opn_core.js').Appareil;
export type Phrase = import('../dist/coeur/leger/opn_core.js').Phrase;
export type Coffre = import('../dist/coeur/leger/opn_core.js').Coffre;
export type CoeurEntier = typeof import('../dist/coeur/entier/opn_core.js');
export type AppareilEntier = import('../dist/coeur/entier/opn_core.js').Appareil;
export type Appel = import('../dist/coeur/entier/opn_core.js').Appel;

export async function chargerCoeur(version: 'leger' | 'entier'): Promise<Coeur> {
  const chemin = `./coeur/${version}/opn_core.js`;
  const coeur: Coeur = await import(chemin);
  await coeur.default();
  return coeur;
}
