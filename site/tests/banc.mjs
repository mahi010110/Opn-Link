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
import { photoDuDessin } from '../outils/camera.mjs';
import { promesse, suite } from '../outils/registre.mjs';
import { lancerPasserelle } from '../outils/relais.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
/// Un navigateur. Sans l'UTF-8, celui d'un conteneur nomme « download » un fichier qui a un accent.
export const lancerLeNavigateur = () => chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } });
export { chromium };
export { filmer, simulerUneCamera } from '../outils/camera.mjs';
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

/// Le registre public, joué ici : il promet d'inscrire chaque empreinte qu'on lui donne, puis rend la
/// suite de la preuve une fois `bloc` connu. Comme les vrais, il refuse sans dire à la page pourquoi.
/// `muet` coupe la communication, et `coupees` compte ces fois-là. `lent` retarde ses réponses, en
/// millisecondes.
export const registre = { adresse: '', depots: [], demandes: [], bloc: undefined, muet: false, coupees: 0, lent: 0 };
const reponseDuRegistre = (requete, corps) => {
  if (requete.method === 'POST' && requete.url === '/digest') {
    registre.depots.push({ empreinte: corps.toString('hex'), entetes: requete.headers, quand: horloge() });
    return promesse(registre.adresse);
  }
  registre.demandes.push({ message: requete.url.split('/').pop(), quand: horloge() });
  return registre.bloc && suite(registre.bloc);
};
const serveurDuRegistre = createServer((requete, reponse) => {
  const morceaux = [];
  requete.on('data', (m) => morceaux.push(m));
  requete.on('end', async () => {
    if (registre.muet) {
      registre.coupees++;
      // La demande est lue en entier : détruire `requete` laisserait la connexion ouverte, sans réponse.
      return requete.socket.destroy();
    }
    const octets = reponseDuRegistre(requete, Buffer.concat(morceaux));
    if (registre.lent) await new Promise((ok) => setTimeout(ok, registre.lent));
    if (!octets) return reponse.writeHead(404).end('Pending confirmation in Bitcoin blockchain');
    reponse.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end(Buffer.from(octets));
  });
});
await new Promise((ok) => serveurDuRegistre.listen(0, '127.0.0.1', ok));
serveurDuRegistre.unref();
registre.adresse = `http://127.0.0.1:${serveurDuRegistre.address().port}`;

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
/// champ qu'elle attend, et « Retour » le rend à ce qu'on avait touché. Un écran redessiné le laisse
/// à ce qu'on touchait, ou à son voisin. Une fenêtre qui change à côté ne le prend pas.
const surveillerLeFocus = () => {
  let geste;
  let colonne;
  const noter = ({ target }) => {
    const touche = target.closest('[data-geste]');
    if (touche) [geste, colonne] = [touche.dataset.geste, touche.closest('.cote')];
  };
  document.addEventListener('click', noter, true);
  const { get, set } = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', {
    configurable: true,
    get,
    set(html) {
      const [titre, avant] = [document.title, document.activeElement];
      const fenetre = this.matches('[data-place]');
      const aCote = fenetre && avant !== document.body && !this.contains(avant);
      set.call(this, html);
      if (this !== document.body && !fenetre) return;
      queueMicrotask(() => {
        const ouvre = document.title !== titre;
        const ou = document.activeElement;
        // Ce qu'on choisit dans la colonne des classes prend le focus, même s'il était déjà à l'écran.
        if (colonne && ou.matches(':is(h1, h2)[tabindex]')) return;
        const perdu = ouvre && !fenetre ? !ou.matches(geste === 'retour' ? '[tabindex], a, button, input, textarea' : ':is(h1, h2)[tabindex], input, textarea, [aria-expanded="true"]') : avant !== document.body && (ou === document.body || (!ouvre && aCote && avant.isConnected && ou !== avant));
        if (perdu) console.error(`« ${document.title} » ${ouvre ? 's’ouvre' : 'se redessine'}, et le focus passe de « ${avant.textContent.trim().slice(0, 40)} » (${avant.localName}) à ${ou.localName}`);
      });
    },
  });
};

/// Ouvre un appareil à l'heure donnée. Son stockage de départ ne se pose qu'une fois : ce que l'app
/// y écrit ou en efface ensuite reste au rechargement. `cles`, elles, reviennent à chaque fois : un
/// téléphone où l'on reprend sa place les a dans `stockage`. Une erreur de la page est un échec, sauf
/// celles attendues.
/// `avant` tourne dans la page avant l'app.
export async function ouvrirUnAppareil(navigateur, nom, options, { quand, url = '/index.html', cles, liste, userAgent, camera = false, stockage = {}, attendues = /WebSocket/, registres = [registre.adresse], avant }) {
  const contexte = await navigateur.newContext({
    ...options,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    ...(userAgent ? { userAgent } : {}),
    ...(camera ? { permissions: ['camera'] } : {}),
  });
  await contexte.clock.setSystemTime(quand);
  await contexte.addInitScript(
    ([nom, cles, liste, registres, stockage]) => {
      if (location.protocol === 'about:') return;
      localStorage.setItem(`opl_proto_${nom}_relais`, JSON.stringify(liste));
      localStorage.setItem(`opl_proto_${nom}_registre`, JSON.stringify({ serveurs: registres, suite: 'http://127\\.0\\.0\\.1:\\d+' }));
      if (cles) localStorage.setItem(`opl_proto_${nom}_cles`, JSON.stringify(cles));
      const deja = Object.entries(stockage);
      if (!deja.length || localStorage.getItem('banc')) return;
      localStorage.setItem('banc', 'posé');
      for (const [cle, valeur] of deja) localStorage.setItem(`opl_proto_${nom}_${cle}`, JSON.stringify(valeur));
    },
    [nom, cles, liste, registres, stockage],
  );
  await contexte.addInitScript(surveillerLeFocus);
  if (avant) await contexte.addInitScript(avant);
  const page = await contexte.newPage();
  page.on('pageerror', (e) => echecs.push(`${nom} : ${e.message}`));
  // Le registre public refuse ce qu'il n'a pas encore : le navigateur l'écrit dans sa console.
  const duRegistre = (m) => `${m.text()} ${m.location().url}`.includes(registre.adresse);
  page.on('console', (m) => m.type() === 'error' && !attendues.test(m.text()) && !duRegistre(m) && echecs.push(`${nom} : ${m.text()} ${m.location().url}`));
  // Une photo qu'on regarde a une adresse « blob: », dans l'appareil : elle n'a pas d'hôte.
  page.on('request', (r) => new URL(r.url()).host && adresses.add(new URL(r.url()).host));
  page.on('websocket', (ws) => adresses.add(new URL(ws.url()).host));
  const [chemin, ancre = ''] = url.split('#');
  await page.goto(`${site}${chemin}${chemin.includes('?') ? '&' : '?'}appareil=${nom}${ancre ? `#${ancre}` : ''}`);
  pages[nom] = { page, contexte };
  return page;
}

/// Une classe déjà faite : `classe.mjs` joue la création, l'entrée et l'acceptation. Chaque personne
/// est `[prénom, nom, ses clés]`, et le premier responsable est le chef. Un responsable du centre
/// l'écrit après ses clés.
export function uneClasse(nom, responsables, apprenants, quand) {
  const code = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
  const chef = responsables[0][2];
  const signerLaPorte = (qui, date, reglages = []) =>
    coeur.signer_porte(code, nom, 'Centre Exemple', '9:00-12:30', '13:30-17:00', reglages, qui.map(([prenom, nom, a, role = 'formateur']) => [prenom, nom, role, a.cle(), a.boite()].join('\t')).join('\n'), chef, date);
  const accepter = ([prenom, nom, a], date = quand) => chef.accepter(code, a.demander_entree(code, prenom, nom, date), date);
  const commun = { code, porte: signerLaPorte(responsables, quand), fil: coeur.nouveau_secret_du_fil(), portePubliee: horloge() };
  const membres = apprenants.map((a) => accepter(a));
  return {
    ...commun,
    membres,
    signerLaPorte,
    accepter,
    /// Un appel ouvert à cette heure : qui signe, par quelle voie, et combien de minutes après.
    tenirLAppel: (par, date, demi, ouvert, presences) => {
      const appel = coeur.Appel.ouvrir(code, date, demi, par, apprenants.map(([prenom, nom, a]) => [prenom, nom, a.cle(), a.boite()].join('\t')).join('\n'), ouvert);
      for (const [a, voie, minutes] of presences) {
        const signee = ouvert + minutes * 60_000;
        if (voie === 'ici') appel.signer_ici(a.cle(), signee);
        else appel.recevoir(a.signer_qr(appel.qr(signee).texte, signee), voie, signee + 1000);
      }
      return appel;
    },
    chezUnApprenant: (acceptation) => ({ ...commun, role: 'apprenant', acceptation }),
    chezUnResponsable: (role) => ({ ...commun, role, membres, demandes: [], dehors: [] }),
  };
}

/// Avance l'heure des relais et de chaque appareil ouvert, chacun depuis la sienne. L'app compare des
/// heures : trente secondes pour annuler se jouent sans les attendre.
export async function avancer(ms) {
  regler(horloge() + ms);
  await Promise.all(Object.values(pages).map(async ({ page, contexte }) => contexte.clock.setSystemTime((await page.evaluate(() => Date.now())) + ms)));
}
/// Le même temps, par petits bonds : une page regarde l'heure chaque seconde, et croit avoir dormi si elle en a perdu
/// plus de cinq.
export async function attendreEveille(ms) {
  for (const fin = horloge() + ms; horloge() < fin; ) {
    await avancer(3000);
    await new Promise((ok) => setTimeout(ok, 1050));
  }
}

/// Prend l'écran en photo. Aucun geste n'y est caché : une ligne qui s'ouvre le montre à son bout, sauf
/// dans « Mes cours » rangé en colonne, où tout s'ouvre à côté.
export async function capturer(page, nom) {
  const cachees = await page.evaluate(() => [...document.querySelectorAll('button.rangee:not([role]), a.rangee')].filter((e) => !e.lastElementChild?.matches('.ic') && !e.closest('.cote')).map((e) => e.textContent.trim()));
  if (cachees.length) echecs.push(`${nom} : une ligne s'ouvre sans le montrer (${cachees.join(', ')})`);
  // Une icône se charge la première fois qu'elle apparaît.
  await page.evaluate(() => {
    const adresses = new Set([...document.querySelectorAll('.ic')].map((e) => /url\("(.+)"\)/.exec(getComputedStyle(e).maskImage)[1]));
    return Promise.all([...adresses].map((src) => Object.assign(new Image(), { src }).decode().catch(() => {})));
  });
  await page.screenshot({ path: join(CAPTURES, `${nom}.png`) });
}
/// L'écran de chaque appareil au moment d'un échec, pour comprendre sans relancer.
export async function capturerLEchec() {
  for (const [nom, { page }] of Object.entries(pages)) await page.screenshot({ path: join(CAPTURES, `echec-${nom}.png`) }).catch(() => {});
}
/// Rien ne sort en largeur, ni de l'écran, ni d'une partie qui défile : là, le document ne grandit pas.
/// Une grille, elle, défile de côté dans son cadre. Ce qui est écrit sur un bouton tient dedans.
export const tientEnLargeur = (page) =>
  page.evaluate(
    () =>
      [document.documentElement, ...document.querySelectorAll('header, nav, main, footer, section, div:not(.defile)')].every((e) => (e !== document.documentElement && getComputedStyle(e).overflowX === 'visible') || e.scrollWidth <= e.clientWidth) &&
      [...document.querySelectorAll('button')].every((e) => e.scrollWidth <= e.clientWidth + 1),
  );
/// Les gestes trop petits : moins de 44 pixels au doigt, ou de 32 à la souris (docs/regles.md). À la souris,
/// une case de grille a au moins 24 pixels, et le titre de sa colonne fait la même chose en 32.
export const tropPetits = (page, taille = 44) =>
  page.evaluate(
    (taille) =>
      [...document.querySelectorAll('button, a, .choix label')]
        .map((e) => [e.getAttribute('aria-label') ?? e.textContent.trim(), e.getBoundingClientRect(), (taille < 44 && e.matches('.grille .case') ? 24 : taille) - 0.5])
        .filter(([, r, mini]) => r.width > 0 && (r.width < mini || r.height < mini))
        .map(([t, r]) => `${t} ${Math.round(r.width)} × ${Math.round(r.height)}`),
    taille,
  );
/// Les gestes qui se recouvrent : le doigt ouvrirait l'un pour l'autre. Ce qui a défilé hors de sa
/// fenêtre, ou de sa grille, ne compte pas.
export const seRecouvrent = (page) =>
  page.evaluate(() => {
    const DEFILENT = '.page, .fen-corps, .defile';
    const cibles = [...document.querySelectorAll('button, a')].flatMap((e) => {
      const cadres = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight }];
      for (let c = e.parentElement.closest(DEFILENT); c; c = c.parentElement.closest(DEFILENT)) cadres.push(c.getBoundingClientRect());
      const [left, top] = ['left', 'top'].map((bord) => Math.max(...cadres.map((c) => c[bord])));
      const [right, bottom] = ['right', 'bottom'].map((bord) => Math.min(...cadres.map((c) => c[bord])));
      return [...e.getClientRects()]
        .map((r) => ({ left: Math.max(r.left, left), right: Math.min(r.right, right), top: Math.max(r.top, top), bottom: Math.min(r.bottom, bottom) }))
        .filter((r) => r.left < r.right && r.top < r.bottom)
        .map((r) => ({ e, r }));
    });
    const ensemble = ({ r: a }, { r: b }) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    return cibles.flatMap((x, n) => cibles.slice(n + 1).flatMap((y) => (x.e !== y.e && ensemble(x, y) ? [`${x.e.textContent.trim()} et ${y.e.textContent.trim()}`] : [])));
  });
/// L'écran à 360 pixels, le texte agrandi à 200 % : tient-il en largeur ? `rouvrir` le redessine, quand
/// il se range autrement selon la place.
export async function agrandir(page, nom, rouvrir = async () => {}) {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await rouvrir();
  await capturer(page, nom);
  const tient = await tientEnLargeur(page);
  await page.evaluate(() => (document.documentElement.style.fontSize = ''));
  await page.setViewportSize(TEL.viewport);
  await rouvrir();
  return tient;
}
/// Attend que ce soit vrai, trente secondes au plus.
export async function jusqua(vrai, quoi) {
  for (const fin = Date.now() + 30_000; Date.now() < fin; ) {
    if (await vrai()) return;
    await new Promise((ok) => setTimeout(ok, 50));
  }
  throw new Error(`Jamais arrivé : ${quoi}`);
}
/// Fait défiler l'écran jusqu'à cet endroit. L'app peut le redessiner au même moment.
export const defilerJusqua = (endroit) =>
  jusqua(
    () =>
      endroit.evaluate((e) => {
        e.scrollIntoView({ block: 'nearest' });
        return e.isConnected;
      }),
    'cet endroit de l’écran',
  );
/// Ferme l'app d'un appareil, qui garde son stockage. `rallumer` la rouvre à l'heure du scénario.
export async function eteindre(nom) {
  pages[nom].adresse ??= pages[nom].page.url();
  await pages[nom].page.goto('about:blank');
}
/// Fermée, sur une adresse du site qui n'est pas l'app : son stockage se lit et se change.
export async function eteindreSurPlace(nom) {
  await eteindre(nom);
  await pages[nom].page.goto(`${site}/icone-192.png`);
}
export async function rallumer(nom) {
  await pages[nom].contexte.clock.setSystemTime(new Date(horloge()));
  await pages[nom].page.goto(pages[nom].adresse);
}
/// Ce que garde un appareil, sous une clé de localStorage. La classe d'un responsable est dans la base :
/// elle se lit en entier, comme l'app la relit.
export async function stocke(page, nom, cle) {
  const garde = JSON.parse(await page.evaluate((c) => localStorage.getItem(c), `opl_proto_${nom}_${cle}`));
  if (cle !== 'classes' || !garde?.some((c) => c.enBase)) return garde;
  const rangees = [...(await laBase(page, nom, 'classes'))];
  return garde.map((c) => (c.enBase ? Object.assign({}, ...rangees.filter(([ou]) => ou.startsWith(`${c.code} `)).map(([, champ]) => champ)) : c));
}
/// Sa première classe, ou celle de ce code.
export const classeDe = async (nom, code) => (await stocke(pages[nom].page, nom, 'classes')).find((c) => !code || c.code === code);
/// Ce que gardent le téléphone et l'ordinateur d'un même responsable, reliés depuis `depuis`.
export function deuxAppareils(stockage, depuis) {
  const [tel, ordi] = [coeur.nouvel_identifiant(), coeur.nouvel_identifiant()];
  return {
    tel: {
      ...stockage,
      phrase: new coeur.Phrase().texte(),
      secours: { vue: depuis, arretee: depuis, notee: depuis },
      appareils: { moi: tel, autres: [{ id: ordi, sorte: 'ordinateur', navigateur: 'Chrome sur Linux', depuis }] },
    },
    ordi: { ...stockage, appareils: { moi: ordi, relie: depuis, servi: true, responsable: true, autres: [{ id: tel, sorte: 'telephone', navigateur: 'Chrome sur Android', depuis }] } },
  };
}
/// Ce que se disent les appareils d'une même personne, sous cette sorte de mot.
export const surSonFil = (relais, cles, t) =>
  relais.gardes
    .filter((e) => e.tags[0][1] === coeur.etiquette_du_fil(cles.fil()))
    .map((e) => JSON.parse(coeur.dechiffrer_du_fil(cles.fil(), e.content)))
    .filter((m) => m.t === t);
// Ce qui n'est qu'à un appareil : ce qui y attend de partir, ce qu'il a dans ses fichiers, et quand il a publié.
const QU_ICI = /EnAttente$|^(portePubliee|partageLe|auRegistre|tuteursADire|enBase|effacee|toutLu|aRetrouver|aRendre|perdues|exports|aConfier|publie|rendu|arrive|entiere)$/;
/// Ce qu'un appareil sait d'une classe, champ par champ, en texte et dans un ordre qui se compare.
async function ceQuIlSait(nom, code) {
  const ranger = (x) => {
    if (Array.isArray(x)) return x.map(ranger).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
    if (!x || typeof x !== 'object') return x;
    return Object.fromEntries(Object.keys(x).sort().flatMap((k) => (QU_ICI.test(k) || x[k] === undefined ? [] : [[k, ranger(x[k])]])));
  };
  // Un champ vide et un champ absent disent la même chose.
  return Object.fromEntries(Object.entries(ranger(await classeDe(nom, code))).map(([champ, x]) => [champ, JSON.stringify(x)]).filter(([, x]) => !['[]', '{}'].includes(x)));
}
/// Attend que deux appareils sachent la même chose de leur première classe, ou de celle de ce code. Sinon, dit
/// quoi ne va pas.
export async function saventPareil(un, autre, code) {
  let differences = [];
  await jusqua(async () => {
    const [a, b] = await Promise.all([ceQuIlSait(un, code), ceQuIlSait(autre, code)]);
    differences = [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .filter((champ) => a[champ] !== b[champ])
      .map((champ) => {
        const [x = '', y = ''] = [a[champ], b[champ]];
        const ou = Math.max(0, [...x].findIndex((c, n) => c !== y[n]) - 80);
        return `${champ} : …${x.slice(ou, ou + 240)} / …${y.slice(ou, ou + 240)}`;
      });
    return !differences.length;
  }, 'la même classe sur les deux').catch((e) => {
    throw new Error(`${e.message}\n${differences.join('\n')}`);
  });
}
/// Tout ce qu'on lit à l'écran, sur une ligne.
export const texteDe = async (page) => (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
/// L'étiquette sous laquelle arrivent les lettres de quelqu'un.
export const boiteDe = (cles) => coeur.etiquette_de_boite(cles.boite());

/// Ce que garde un appareil dans IndexedDB, sous une base : la clé de chaque chose, et la chose.
export const gardesDe = (nom, base) => laBase(pages[nom].page, nom, base);
async function laBase(page, nom, base) {
  const gardes = await page.evaluate(async (base) => {
    if (!(await indexedDB.databases()).some((b) => b.name === base)) return [];
    return new Promise((ok, refus) => {
      const demande = indexedDB.open(base);
      demande.onerror = () => refus(demande.error);
      demande.onsuccess = () => {
        const magasin = demande.result.transaction('fichiers').objectStore('fichiers');
        const cles = magasin.getAllKeys();
        // En base64 : une liste de nombres occupe Playwright une seconde par fichier.
        magasin.getAll().onsuccess = (e) => {
          ok(cles.result.map((c, n) => [c, e.target.result[n] instanceof Uint8Array ? { octets: e.target.result[n].toBase64() } : { chose: e.target.result[n] }]));
          demande.result.close();
        };
      };
    });
  }, `opl_proto_${nom}_${base}`);
  return new Map(gardes.map(([cle, { octets, chose }]) => [cle, octets === undefined ? chose : Buffer.from(octets, 'base64')]));
}
/// Change ce que garde un appareil dans une base. Une chose absente s'efface.
export const ecrireDansLaBase = (nom, base, choses) =>
  pages[nom].page.evaluate(
    ([base, choses]) =>
      new Promise((ok, refus) => {
        const demande = indexedDB.open(base);
        demande.onerror = () => refus(demande.error);
        demande.onupgradeneeded = () => demande.result.createObjectStore('fichiers');
        demande.onsuccess = () => {
          const transaction = demande.result.transaction('fichiers', 'readwrite');
          const magasin = transaction.objectStore('fichiers');
          for (const [cle, chose] of choses) chose === undefined ? magasin.delete(cle) : magasin.put(chose, cle);
          transaction.oncomplete = () => {
            demande.result.close();
            ok();
          };
        };
      }),
    [`opl_proto_${nom}_${base}`, choses],
  );

/// La photo d'un QR qu'aucun appareil du scénario ne montre.
export const photoDuQr = (navigateur, texte) => photoDuDessin(navigateur, coeur.svg_du_qr(texte));

/// Donne une voix française à un appareil, dès sa prochaine page : la sienne, ou une voix en ligne. Le
/// Chromium des tests n'en a pas.
export const simulerUneVoix = (nom, locale = true) =>
  pages[nom].contexte.addInitScript((locale) => {
    window.__ditsALaVoix = [];
    const voix = [{ name: 'Voix française', lang: 'fr-FR', localService: locale, default: true, voiceURI: 'fr' }];
    const synthese = { getVoices: () => voix, speak: (u) => window.__ditsALaVoix.push(u.text), cancel: () => {}, addEventListener: () => {}, removeEventListener: () => {} };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synthese });
    window.SpeechSynthesisUtterance = class {
      constructor(texte) {
        this.text = texte;
      }
    };
  }, locale);
export const ditsALaVoix = (page) => page.evaluate(() => window.__ditsALaVoix);

/// Donne ces événements à un relais, comme le ferait un autre client.
export async function rendreAuRelais(relais, evenements) {
  const ws = new WebSocket(relais.url);
  await new Promise((ok) => ws.on('open', ok));
  for (const e of evenements) {
    ws.send(JSON.stringify(['EVENT', e]));
    await new Promise((ok) => ws.once('message', ok));
  }
  ws.close();
}
/// Ce que quelqu'un publie lui-même sur un relais, sans passer par l'app : un événement sous une étiquette.
export function publierSur(relais, etiquette, contenu, jours = 1) {
  const seconde = Math.floor(horloge() / 1000);
  return rendreAuRelais(relais, [JSON.parse(coeur.evenement_nostr(etiquette, seconde + jours * 86_400, contenu, seconde))]);
}

/// Un vrai PDF, fait par Chromium. Chaque `<section>` finit sa page.
export async function enPdf(navigateur, html) {
  const page = await navigateur.newPage();
  await page.setContent(`<style>body { font: 12pt/1.5 sans-serif; } section { break-after: page; }</style>${html}`);
  const pdf = await page.pdf({ format: 'A4', margin: { top: '2cm', bottom: '2cm', left: '2cm', right: '2cm' } });
  await page.close();
  return pdf;
}
/// Un PDF écrit à la main, objet par objet : de quoi en faire un que l'app refuse.
export function pdfEcrit(objets, fin = '') {
  let texte = '%PDF-1.4\n';
  const places = objets.map((objet, n) => {
    const ici = texte.length;
    texte += `${n + 1} 0 obj\n${objet}\nendobj\n`;
    return `${String(ici).padStart(10, '0')} 00000 n \n`;
  });
  const table = texte.length;
  return Buffer.from(`${texte}xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${places.join('')}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R ${fin} >>\nstartxref\n${table}\n%%EOF\n`, 'latin1');
}
/// Choisit un fichier dans la fenêtre du téléphone.
export async function choisirUnFichier(page, geste, name, buffer, mimeType = 'application/pdf') {
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.click(geste)]);
  await choix.setFiles({ name, mimeType, buffer });
}
/// La réserve du site a de quoi lire un PDF et en faire un, sans réseau.
export const deQuoiLire = (page) => page.evaluate(async () => (await Promise.all(['pdf/pdf.js', 'pdf/pdf.worker.js', 'papier/opn_papier_bg.wasm'].map((f) => caches.match(f)))).every(Boolean));
/// Le fichier que l'app enregistre : son nom, et ses octets. `geste` est la touche, ou ce qu'on fait.
export async function enregistre(page, geste) {
  const [t] = await Promise.all([page.waitForEvent('download'), typeof geste === 'string' ? page.click(geste) : geste()]);
  return { nom: t.suggestedFilename(), octets: readFileSync(await t.path()) };
}
/// Défile jusqu'à la dernière page du document ouvert, et attend la touche.
export async function lireJusquAuBout(page) {
  await page.locator('#feuilles > *').first().waitFor();
  await page.evaluate(() => document.querySelector('main').scrollTo(0, 1e9));
  await page.locator('#touche .touche:not(.attend)').waitFor();
}
/// Une signature au doigt, d'un trait.
export async function dessiner(page) {
  const { x, y, width, height } = await page.locator('.dessin').boundingBox();
  await page.mouse.move(x + width * 0.2, y + height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x + width * (0.2 + i * 0.05), y + height * (0.5 + 0.25 * Math.sin(i)));
  await page.mouse.up();
}
/// Un apprenant lit et signe ce que porte sa touche.
export async function lireEtSigner(page) {
  await page.click('.touche[data-geste="lireEtSigner"]');
  await lireJusquAuBout(page);
  await page.click('.touche[data-geste="dessiner"]');
  await dessiner(page);
  await page.click('.touche[data-geste="valider"]');
  await page.locator('.semaine').waitFor();
}
/// À mettre dans `avant`, chez un responsable : un guetteur note chaque fois qu'un de ces noms passe à côté de ce que voit
/// la salle, même un instant, dans l'app et dans ses fenêtres à part. `nomsALaSalle` le relit.
export const guetterLesNoms = (noms) =>
  `(${(noms) => {
    if (location.protocol === 'about:' && !window.opener) return;
    new MutationObserver(() => {
      if (!document.querySelector('[data-qr], .salle-corps, .bande-corps')) return;
      const dit = `${document.title} ${document.body.textContent}`;
      const vus = noms.filter((n) => dit.includes(n));
      if (vus.length) localStorage.setItem('noms-a-la-salle', `${vus.join(', ')} sur « ${document.title} »`);
    }).observe(document, { subtree: true, childList: true, characterData: true });
    window.guette = true;
  }})(${JSON.stringify(noms)});`;
export const nomsALaSalle = (page) => page.evaluate(() => localStorage.getItem('noms-a-la-salle'));

/// Lance l'appel, puis passe du QR aux noms.
export async function lancerLAppel(page) {
  await page.click('.touche[data-geste="lancer"]');
  await page.click('[data-geste="voirLesNoms"]');
  await page.locator('[data-geste="voirLeQr"]').waitFor();
}
/// Relie un appareil neuf à ce téléphone, par le code. Les deux restent où ils étaient.
export async function relier(tel, neuf) {
  await tel.click('[data-geste="moi"]');
  await tel.click('[data-geste="relier"]');
  const code = await tel.locator('.grand-code[data-code]').getAttribute('data-code');
  await neuf.click('[data-geste="code"]');
  await neuf.fill('#code', code);
  await tel.locator('#nombre').waitFor();
  await tel.click('[data-geste="relier"]');
  await tel.locator('[data-geste="retirerAppareil"]').waitFor();
  await tel.click('[data-geste="retour"]');
}
/// Un responsable ouvre sa classe : par « Classe », ou par la liste quand il est du centre. Elle est déjà là
/// quand elle tient à côté du reste, ou quand l'app s'ouvre dessus.
export async function aLaClasse(page) {
  const liste = page.locator('main [data-geste="choisir"]');
  await page.locator('.menu, .plan, .onglets').or(liste).first().waitFor();
  const [classe, classes] = [page.locator('[data-geste="classe"]'), page.locator('body > .menu [data-geste="mesCours"]')];
  if (await classe.count()) return classe.click();
  if (await classes.count()) await classes.click();
  else if (!(await liste.count())) return;
  await liste.first().click();
}
/// Un responsable ouvre « Suivi ».
export async function auSuivi(page) {
  await aLaClasse(page);
  await page.click('[data-onglet="suivi"]');
}
/// Avance au clavier jusqu'à cet élément, et rend ce qui a pris le focus en chemin sans le montrer : il
/// y faut un trait de 2 pixels (docs/regles.md).
export async function tabuler(page, selecteur) {
  const sansTrait = [];
  for (let n = 0; n < 80; n++) {
    await page.keyboard.press('Tab');
    const ici = await page.evaluate((s) => {
      const e = document.activeElement;
      if (e === document.body) return { trait: true };
      const { outlineStyle, outlineWidth } = getComputedStyle(e.closest('.choix label') ?? e);
      return { arrive: e.matches(s), quoi: e.textContent.trim() || e.id, trait: outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2 };
    }, selecteur);
    if (!ici.trait) sansTrait.push(ici.quoi);
    if (ici.arrive) return sansTrait;
  }
  throw new Error(`Le clavier n’atteint pas ${selecteur}`);
}
export const net = (t) => t.replace(/\s+/g, ' ').trim();
/// Les textes d'un endroit. Détaché de la page par un écran qui se redessine, un texte se lirait d'un
/// bloc : on relit.
export const textes = async (endroit) => {
  for (;;) {
    const lus = await endroit.evaluateAll((e) => e.every((x) => x.isConnected) && e.map((x) => x.innerText));
    if (lus) return lus.map(net);
  }
};
/// Ce qui a le focus : ce qui y est écrit, et si c'est le titre de la fenêtre.
export const leFocus = (page) => page.evaluate(() => (({ activeElement: e }) => `${e.matches('h1, h2') ? 'titre ' : ''}${e.textContent.trim().replace(/\s+/g, ' ')}`)(document));
/// Le chemin en haut d'une fenêtre, au bureau, sans la touche du clavier qui y est écrite.
export const leChemin = (page) =>
  page
    .locator('.chemin > nav > :is(a, span:not(.ic)), .chemin > h2')
    .evaluateAll((morceaux) => morceaux.map((m) => [...m.childNodes].filter((n) => n.nodeName !== 'KBD').map((n) => n.textContent).join('').trim()).join(' › '));
/// Prend une page du bureau en photo : ses gestes se touchent, rien ne sort, et elle n'a qu'un titre.
export async function seTient(page, nom, quoi, taille = 44) {
  await capturer(page, nom);
  const vus = [
    ...(await tropPetits(page, taille)),
    ...(await seRecouvrent(page)),
    ...((await tientEnLargeur(page)) ? [] : ['ça sort en largeur']),
    ...(await page.evaluate(() => (document.querySelectorAll('main').length === 1 && document.querySelectorAll('h1').length === 1 ? [] : ['deux écrans principaux, ou deux titres']))),
  ];
  verifier(!vus.length, `${quoi} : des gestes de ${taille} pixels au moins, et rien ne sort des fenêtres (${vus.join(', ') || 'tout y est'})`);
}
/// À l'ordinateur, une demande ou un document à signer est une colonne de « Suivi ». Son titre l'ouvre.
export const laColonne = (page, titre) => page.locator('.grille .tete button', { hasText: titre });
/// Il envoie un document à signer depuis « Suivi », à toute la classe ou à une personne, et les
/// trente secondes passent.
export async function envoyerASigner(page, titre, pdf, pour) {
  await choisirUnFichier(page, '[data-geste="documentASigner"]', `${titre}.pdf`, pdf);
  if (pour) {
    await page.click('[data-geste="choisir"]');
    await page.locator('[data-geste="cocher"]', { hasText: pour }).click();
    await page.click('[data-geste="leJour"]');
    await page.check('input[name="avant"][value=""]');
  }
  await page.click('.touche[data-geste="partir"]:not(.attend)');
  await page.locator('[data-geste="annulerEnvoi"]').waitFor();
  await avancer(31_000);
  await page.locator('[data-geste="document"]', { hasText: titre }).waitFor();
}
/// Il demande quelque chose depuis « Suivi », à toute la classe avant vendredi, ou à une personne, sans
/// date, et les trente secondes passent.
export async function demander(page, titre, pour) {
  await page.click('.touche[data-geste="nouvelleDemande"]');
  await page.fill('#titre', titre);
  if (pour) {
    await page.click('[data-geste="choisir"]');
    await page.locator('[data-geste="cocher"]', { hasText: pour }).click();
    await page.click('[data-geste="leJour"]');
    await page.check('input[name="avant"][value=""]');
  }
  await page.click('.touche[data-geste="partir"]');
  await page.locator('[data-geste="annulerLaDemande"]').waitFor();
  await avancer(31_000);
  await page.locator('[data-geste="demande"]', { hasText: titre }).waitFor();
}
/// Un responsable ouvre « Documentation ».
export async function aLaDocumentation(page) {
  await aLaClasse(page);
  await page.click('[data-onglet="documentation"]');
}
/// Un support déposé, chez un responsable. Celui qui attend de partir a sa ligne aussi.
export const leSupportDepose = (page, titre) => page.locator('[data-geste="deplierLeSupport"]', { hasText: titre });
/// Il dépose un support, un fichier ou un lien, et les trente secondes passent.
export async function deposer(page, titre, { fichier, sorte, octets, lien, reserve }) {
  await page.click('.touche[data-geste="deposer"]');
  if (lien) {
    await page.click('[data-geste="coller"]');
    await page.fill('#lien', lien);
  } else await choisirUnFichier(page, '[data-geste="joindre"]', fichier, octets, sorte);
  await page.fill('#titre', titre);
  if (reserve) await page.check('input[name="pour"][value="responsables"]');
  await page.click('.touche[data-geste="partir"]:not(.attend)');
  await page.locator('[data-geste="annulerLeSupport"]').waitFor();
  await avancer(31_000);
  await leSupportDepose(page, titre).waitFor();
}
/// Le texte de chaque page d'un PDF, lu sans l'app.
export async function pagesDuPdf(octets) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const lecture = getDocument({ data: new Uint8Array(octets), verbosity: 0 });
  const pdf = await lecture.promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) pages.push((await (await pdf.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ').replace(/\s+/g, ' '));
  await lecture.destroy();
  return pages;
}

/// Le réseau d'un téléphone : une passerelle par relais, que le test coupe et rétablit.
export async function reseau(...relais) {
  const passerelles = await Promise.all(relais.map((r) => lancerPasserelle(r.url)));
  return {
    urls: passerelles.map((x) => x.url),
    couper: () => passerelles.forEach((x) => x.couper()),
    retablir: () => passerelles.forEach((x) => x.retablir()),
    retarder: (n, ms) => passerelles[n].retarder(ms),
    rendreMuettes: () => passerelles.forEach((x) => x.rendreMuettes()),
    fermer: () => Promise.all(passerelles.map((x) => x.fermer())),
  };
}
