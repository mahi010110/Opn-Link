// Ce qu'un vrai navigateur obtient d'OpenTimestamps depuis la page publiée : déposer une empreinte
// tirée au hasard, relire la suite d'une preuve inscrite, et demander celle qui n'existe pas encore.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(new URL('../site/package.json', import.meta.url))('playwright');

const DEPOTS = [
  'https://a.pool.opentimestamps.org',
  'https://b.pool.opentimestamps.org',
  'https://a.pool.eternitywall.com',
  'https://ots.btc.catallaxy.com',
  'https://alice.btc.calendar.opentimestamps.org',
  'https://bob.btc.calendar.opentimestamps.org',
  'https://finney.calendar.eternitywall.com',
];
// Les trois promesses de resultats/horodatage/feuille-essai.bin.ots, déposé le 15 novembre 2026.
const PROMESSES = {
  'https://alice.btc.calendar.opentimestamps.org': '6af9e4466f2c3f2e7c05898452da4c1107b02c364b7599e14e23c171efba95e5b76426d95e393404f2d6d1b0',
  'https://bob.btc.calendar.opentimestamps.org': '6af9e446982152dbccc5bae8b8cb2002e36f31228d7bd124f5cb9d3019359f17bedb511cd43681b4b20fb3f9',
  'https://finney.calendar.eternitywall.com': '6af9e445559f25079e0307e18405742bce3fd0ebd50ee1fe5556627fd09243dc32d778adfcabdbd8988ea6c1',
};

const navigateur = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
const page = await navigateur.newPage();
await page.goto('https://mahi010110.github.io/Opn-Link/', { waitUntil: 'domcontentloaded' });
const resultats = await page.evaluate(
  async ([depots, promesses]) => {
    const mesurer = async (serveur, quoi, adresse, options) => {
      const debut = performance.now();
      const fin = () => Math.round(performance.now() - debut);
      try {
        const r = await fetch(serveur + adresse, options);
        return { quoi, serveur, statut: r.status, octets: (await r.arrayBuffer()).byteLength, ms: fin() };
      } catch (e) {
        return { quoi, serveur, erreur: e.message, ms: fin() };
      }
    };
    return Promise.all([
      ...depots.map((s) => mesurer(s, 'dépôt', '/digest', { method: 'POST', body: crypto.getRandomValues(new Uint8Array(32)) })),
      ...Object.entries(promesses).map(([s, m]) => mesurer(s, 'preuve inscrite', `/timestamp/${m}`)),
      ...Object.keys(promesses).map((s) => mesurer(s, 'preuve qui n’existe pas', `/timestamp/${'00'.repeat(44)}`)),
    ]);
  },
  [DEPOTS, PROMESSES],
);
await navigateur.close();
const jour = new Date().toISOString().slice(0, 10);
writeFileSync(new URL(`./resultats/horodatage-navigateur-${jour}.json`, import.meta.url), `${JSON.stringify(resultats, null, 2)}\n`);
for (const r of resultats) console.log(JSON.stringify(r));
