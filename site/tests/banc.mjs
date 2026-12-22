// Le banc des scénarios : le site construit, servi sur cette machine, de vrais appareils joués par
// Playwright, et une horloge commune aux appareils et aux relais. Chaque scénario est un processus
// à part, avec ses relais : plusieurs peuvent tourner en même temps.

import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';
import { lancerPasserelle } from '../outils/relais.mjs';

export const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = fileURLToPath(new URL('..', import.meta.url));
export const DIST = join(SITE, 'dist');
export const CAPTURES = join(SITE, 'captures');
mkdirSync(CAPTURES, { recursive: true });

const COEUR = join(DIST, 'coeur', 'entier');
export const coeur = await import(pathToFileURL(join(COEUR, 'opn_core.js')).href);
await coeur.default({ module_or_path: readFileSync(join(COEUR, 'opn_core_bg.wasm')) });

export const echecs = [];
export const verifier = (condition, message) => {
  if (!condition) echecs.push(message);
  console.log(`${condition ? '✓' : '✗'} ${message}`);
};
export function conclure() {
  if (!echecs.length) return;
  console.error(`\n${echecs.length} échec(s) :\n${echecs.join('\n')}`);
  process.exitCode = 1;
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
/// Ce que sert le serveur : la version construite, ou une autre, et les fichiers qui n'arrivent pas.
export const servi = { dossier: DIST, manque: undefined };
// Comme GitHub Pages : le navigateur garde chaque fichier dix minutes, puis demande s'il a changé.
export const serveur = createServer((requete, reponse) => {
  const chemin = normalize(decodeURIComponent(new URL(requete.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (servi.manque?.test(chemin)) return requete.destroy();
  try {
    const contenu = readFileSync(join(servi.dossier, chemin === '/' ? 'index.html' : chemin));
    const entetes = { 'Content-Type': TYPES[extname(chemin)] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600', ETag: `"${createHash('sha256').update(contenu).digest('hex').slice(0, 16)}"` };
    if (requete.headers['if-none-match'] === entetes.ETag) return reponse.writeHead(304, entetes).end();
    reponse.writeHead(200, entetes);
    reponse.end(contenu);
  } catch {
    reponse.writeHead(404).end();
  }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
export const site = `http://127.0.0.1:${serveur.address().port}`;

let ecart = 0;
export const horloge = () => Date.now() + ecart;
export const regler = (date) => {
  ecart = date - Date.now();
};

export const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
export const ORDI = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

/// Les appareils ouverts, par leur nom, et les adresses qu'ils ont contactées.
export const pages = {};
export const adresses = new Set();

/// Le focus ne se perd pas (docs/regles.md) : une fenêtre qui s'ouvre le donne à son titre, ou au
/// champ qu'elle attend, et un écran redessiné le laisse à ce qu'on touchait, ou à son voisin.
const surveillerLeFocus = () => {
  const { get, set } = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', {
    configurable: true,
    get,
    set(html) {
      const [titre, avait] = [document.title, document.activeElement !== document.body];
      set.call(this, html);
      if (this !== document.body) return;
      queueMicrotask(() => {
        const ouvre = document.title !== titre;
        const ou = document.activeElement;
        if (ouvre ? !ou.matches(':is(h1, h2)[tabindex], input') : avait && ou === document.body) console.error(`« ${document.title} » ${ouvre ? 's’ouvre' : 'se redessine'}, et le focus est sur ${ou.localName}`);
      });
    },
  });
};

/// Ouvre un appareil à l'heure donnée. Son stockage de départ ne se pose qu'une fois : ce que l'app
/// y écrit ensuite reste au rechargement. Une erreur de la page est un échec, sauf celles attendues.
export async function ouvrirUnAppareil(navigateur, nom, options, { quand, url = '/index.html', cles, liste, userAgent, camera = false, stockage = {}, attendues = /WebSocket/ }) {
  const contexte = await navigateur.newContext({
    ...options,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    ...(userAgent ? { userAgent } : {}),
    ...(camera ? { permissions: ['camera'] } : {}),
  });
  await contexte.clock.setSystemTime(quand);
  await contexte.addInitScript(
    ([nom, cles, liste, stockage]) => {
      if (location.protocol === 'about:') return;
      localStorage.setItem(`opl_proto_${nom}_relais`, JSON.stringify(liste));
      if (cles) localStorage.setItem(`opl_proto_${nom}_cles`, JSON.stringify(cles));
      for (const [cle, valeur] of Object.entries(stockage)) localStorage.getItem(`opl_proto_${nom}_${cle}`) ?? localStorage.setItem(`opl_proto_${nom}_${cle}`, JSON.stringify(valeur));
    },
    [nom, cles, liste, stockage],
  );
  await contexte.addInitScript(surveillerLeFocus);
  const page = await contexte.newPage();
  page.on('pageerror', (e) => echecs.push(`${nom} : ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !attendues.test(m.text()) && echecs.push(`${nom} : ${m.text()} ${m.location().url}`));
  // Une photo qu'on regarde a une adresse « blob: », dans l'appareil : elle n'a pas d'hôte.
  page.on('request', (r) => new URL(r.url()).host && adresses.add(new URL(r.url()).host));
  page.on('websocket', (ws) => adresses.add(new URL(ws.url()).host));
  const [chemin, ancre = ''] = url.split('#');
  await page.goto(`${site}${chemin}${chemin.includes('?') ? '&' : '?'}appareil=${nom}${ancre ? `#${ancre}` : ''}`);
  pages[nom] = { page, contexte };
  return page;
}

/// Avance l'heure des relais et de chaque appareil ouvert, chacun depuis la sienne. L'app compare des
/// heures : trente secondes pour annuler se jouent sans les attendre.
export async function avancer(ms) {
  regler(horloge() + ms);
  await Promise.all(Object.values(pages).map(async ({ page, contexte }) => contexte.clock.setSystemTime((await page.evaluate(() => Date.now())) + ms)));
}

export const capturer = (page, nom) => page.screenshot({ path: join(CAPTURES, `${nom}.png`) });
/// L'écran de chaque appareil au moment d'un échec, pour comprendre sans relancer.
export async function capturerLEchec() {
  for (const [nom, { page }] of Object.entries(pages)) await page.screenshot({ path: join(CAPTURES, `echec-${nom}.png`) }).catch(() => {});
}
/// Rien ne sort en largeur, ni de l'écran, ni d'une partie qui défile : là, le document ne grandit pas.
export const tientEnLargeur = (page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll('header, nav, main, footer, section, div')].every((e) => (e !== document.documentElement && getComputedStyle(e).overflowX === 'visible') || e.scrollWidth <= e.clientWidth),
  );
/// Ce que garde un appareil, sous une clé.
export const stocke = async (page, nom, cle) => JSON.parse(await page.evaluate((c) => localStorage.getItem(c), `opl_proto_${nom}_${cle}`));

/// Ce que quelqu'un publie lui-même sur un relais, sans passer par l'app : un événement sous une étiquette.
export async function publierSur(relais, etiquette, contenu) {
  const seconde = Math.floor(horloge() / 1000);
  const ws = new WebSocket(relais.url);
  await new Promise((ok) => ws.on('open', ok));
  ws.send(`["EVENT",${coeur.evenement_nostr(etiquette, seconde + 86_400, contenu, seconde)}]`);
  await new Promise((ok) => ws.on('message', ok));
  ws.close();
}

/// Le réseau d'un téléphone : une passerelle par relais, que le test coupe et rétablit.
export async function reseau(...relais) {
  const passerelles = await Promise.all(relais.map((r) => lancerPasserelle(r.url)));
  return {
    urls: passerelles.map((x) => x.url),
    couper: () => passerelles.forEach((x) => x.couper()),
    retablir: () => passerelles.forEach((x) => x.retablir()),
    retarder: (n, ms) => passerelles[n].retarder(ms),
    fermer: () => Promise.all(passerelles.map((x) => x.fermer())),
  };
}
