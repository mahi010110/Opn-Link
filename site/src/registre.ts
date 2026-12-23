// Le registre public, OpenTimestamps, qui date les feuilles closes : il inscrit des empreintes dans la
// chaîne Bitcoin. Ce qui part est l'empreinte de celle de la feuille, mêlée à seize octets tirés au
// hasard : le registre ne sait pas de quoi il s'agit (docs/contrat.md, « Le registre public »).

import type { CoeurEntier } from './coeur';
import { lire } from './etat';

// Mesurés depuis un navigateur (docs/mesures.md). La suite d'une preuve se demande à l'adresse qu'elle
// porte, et une preuve vient parfois d'un autre appareil : `suite` dit celles où l'app peut aller.
const PAR_DEFAUT = {
  serveurs: ['https://a.pool.opentimestamps.org', 'https://b.pool.opentimestamps.org', 'https://a.pool.eternitywall.com'],
  suite: 'https://[a-z.]+\\.calendar\\.(opentimestamps\\.org|eternitywall\\.com)',
};
const registre = (): typeof PAR_DEFAUT => lire('registre') ?? PAR_DEFAUT;
const SANS_REPONSE_MS = 10_000;

async function demander(adresse: string, options?: RequestInit): Promise<Uint8Array | undefined> {
  const arret = new AbortController();
  const attente = setTimeout(() => arret.abort(), SANS_REPONSE_MS);
  try {
    const reponse = await fetch(adresse, { ...options, credentials: 'omit', referrerPolicy: 'no-referrer', signal: arret.signal });
    return reponse.ok ? new Uint8Array(await reponse.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(attente);
  }
}

/// Donne une empreinte à tous les serveurs à la fois. Un seul qui répond suffit. Rend la preuve, encore
/// incomplète, ou rien si aucun n'a répondu.
export async function deposer(coeur: CoeurEntier, empreinte: string): Promise<string | undefined> {
  const depot = coeur.DepotAuRegistre.nouveau(empreinte);
  try {
    const envoi = { method: 'POST', body: new Uint8Array(depot.a_envoyer()) };
    let recues = 0;
    for (const reponse of await Promise.all(registre().serveurs.map((serveur) => demander(`${serveur}/digest`, envoi)))) {
      try {
        if (!reponse) continue;
        depot.ajouter(reponse);
        recues++;
      } catch {
        // Ce que répond ce serveur ne se lit pas : les autres suffisent.
      }
    }
    return recues ? depot.preuve() : undefined;
  } finally {
    depot.free();
  }
}

/// La preuve mène à un bloc de la chaîne.
export const estComplete = (coeur: CoeurEntier, preuve: string): boolean => coeur.lire_preuve(preuve).blocs.length > 0;

/// Demande la suite d'une preuve aux serveurs qui ont promis d'inscrire l'empreinte. Rend la preuve
/// complète, ou rien si aucun ne l'a encore.
export async function completer(coeur: CoeurEntier, preuve: string): Promise<string | undefined> {
  const connus = new RegExp(`^(?:${registre().suite})$`);
  for (const { serveur, message } of coeur.lire_preuve(preuve).promesses) {
    const reponse = connus.test(serveur) ? await demander(`${serveur}/timestamp/${message}`) : undefined;
    try {
      const completee = reponse && coeur.completer_preuve(preuve, message, reponse);
      if (completee && estComplete(coeur, completee)) return completee;
    } catch {
      // Une suite qui ne part pas de ce message : un autre serveur l'aura.
    }
  }
  return undefined;
}
