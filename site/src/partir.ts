// Un appareil qui n'est plus relié, ou qui renonce à l'être, le dit à l'autre, pour qu'il ne le montre plus.

import { chargerCoeur } from './coeur';
import { type Liaison, envois, lire, listeDesRelais, mesAppareils } from './etat';
import { unMot } from './mon-fil';
import { Relais } from './relais';

// Sans réseau, il s'efface quand même, et l'autre le retirera de sa liste.
const AU_PLUS_MS = 5000;

async function leDepart(cles: string, appareil: string): Promise<string> {
  const coeur = await chargerCoeur('leger');
  return unMot({ coeur, moi: coeur.Appareil.relire(cles) }, appareil, { t: 'parti' });
}

export async function direQuIlPart(): Promise<void> {
  const [miens, cles] = [mesAppareils(), lire<string>('cles')];
  if (!miens || !cles) return;
  const mot = await leDepart(cles, miens.moi);
  await Promise.race([new Relais(listeDesRelais()).confier([mot]), new Promise((ok) => setTimeout(ok, AU_PLUS_MS))]);
}

/// Il garde ses classes : ce mot part avec ce qu'il envoie, même s'il n'a pas de réseau maintenant.
export async function direQuIlRenonce({ cles, appareils }: Liaison): Promise<void> {
  new Relais(listeDesRelais(), envois).publier(await leDepart(cles, appareils.moi));
}
