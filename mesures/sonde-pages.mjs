// Combien d'événements un relais rend à une demande, et si on obtient les suivants en redemandant ce
// qui est plus ancien que le dernier reçu. La sonde ne fait que lire des notes publiques.
//
// node sonde-pages.mjs

import { writeFileSync } from 'node:fs';
import { connexion } from './relais.mjs';

const RELAIS = ['nostr.sathoarder.com', 'nos.lol', 'nostr-relay.corb.net', 'nostr-01.yakihonne.com'];
const VOULUS = 2_000;

const bilan = ({ eose, recus }) => {
  const heures = recus.map((e) => e.created_at);
  return { eose, recus: recus.length, duPlusRecent: heures.every((h, n) => !n || h <= heures[n - 1]), plusAncien: Math.min(...heures) };
};

async function sonder(hote) {
  try {
    const c = await connexion(hote);
    const premiere = await c.lire({ kinds: [1], limit: VOULUS });
    const page = bilan(premiere);
    const plafonne = page.eose && page.recus < VOULUS;
    const resultat = { hote, demandes: VOULUS, page };
    if (plafonne && page.recus) {
      resultat.sansLimite = bilan(await c.lire({ kinds: [1] }));
      const connus = new Set(premiere.recus.map((e) => e.id));
      const suivante = await c.lire({ kinds: [1], until: page.plusAncien });
      resultat.suivante = { ...bilan(suivante), nouveaux: suivante.recus.filter((e) => !connus.has(e.id)).length };
    }
    c.ws.close();
    return { ...resultat, notices: c.notices.slice(0, 3) };
  } catch (e) {
    return { hote, erreur: e.message };
  }
}

const resultats = await Promise.all(RELAIS.map(sonder));
const jour = new Date().toISOString().slice(0, 10);
writeFileSync(new URL(`./resultats/pages-${jour}.json`, import.meta.url), `${JSON.stringify(resultats, null, 2)}\n`);
for (const r of resultats) console.log(JSON.stringify(r));
