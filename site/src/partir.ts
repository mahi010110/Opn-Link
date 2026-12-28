// Un appareil relié qui s'efface le dit à l'autre, pour qu'il ne le montre plus.

import { chargerCoeur } from './coeur';
import { lire, listeDesRelais, mesAppareils } from './etat';
import { unMot } from './mon-fil';
import { Relais } from './relais';

// Sans réseau, il s'efface quand même, et l'autre le retirera de sa liste.
const AU_PLUS_MS = 5000;

export async function direQuIlPart(): Promise<void> {
  const [miens, cles] = [mesAppareils(), lire<string>('cles')];
  if (!miens || !cles) return;
  const coeur = await chargerCoeur('leger');
  const mot = unMot({ coeur, moi: coeur.Appareil.relire(cles) }, miens.moi, { t: 'parti' });
  await Promise.race([new Relais(listeDesRelais()).confier([mot]), new Promise((ok) => setTimeout(ok, AU_PLUS_MS))]);
}
