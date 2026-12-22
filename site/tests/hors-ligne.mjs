// Le site gardé sur l'appareil. Chacun garde les écrans qu'il emploie : un apprenant n'a ni le
// cœur entier, ni les écrans des responsables. Ce qui manque attend le réseau, et l'écran le dit.
// Une nouvelle version remplace tout, sans rien retirer à un responsable.
//
// Léa suit deux classes. Awa crée la sienne, puis lance l'appel sans réseau, dès sa première visite.
// Le réseau de Noah lâche au premier chargement, puis il n'en a plus quand on l'invite comme adjoint.
//
// npm run construire, puis npm run hors-ligne.

import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lancerRelais } from '../outils/relais.mjs';
import { DIST, TEL, chromium, coeur, horloge, pages, regler, serveur, servi, site } from './banc.mjs';
import { capturer, capturerLEchec, conclure, ouvrirUnAppareil, publierSur, stocke, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T10:00:00+01:00');
regler(MERCREDI);
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await chromium.launch();

const [awa, julien, lea] = Array.from({ length: 3 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const ligne = (prenom, nom, a) => [prenom, nom, 'formateur', a.cle(), a.boite()].join('\t');
const nouveauCode = () => coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
const suivieParLea = (nom, absence) => {
  const code = nouveauCode();
  const porte = coeur.signer_porte(code, nom, 'Centre Exemple', '9:00-12:30', '13:30-17:00', ligne('Julien', 'Morel', julien), julien, LUNDI_9);
  const cloture = new Date(`${absence}T09:15:00+01:00`).getTime();
  return {
    code,
    porte,
    fil: coeur.nouveau_secret_du_fil(),
    role: 'apprenant',
    acceptation: julien.accepter(code, lea.demander_entree(code, 'Léa', 'Martin', LUNDI_9), LUNDI_9),
    annoncesAppel: [{ seance: coeur.seance(code, absence, 'matin'), date: absence, demi: 'matin', etat: 'clos', quand: cloture, par: julien.cle() }],
  };
};

// La classe qu'ouvre Léa.
const classeDeLea = () => {
  const code = nouveauCode();
  const porte = coeur.signer_porte(code, 'Atelier du soir', 'Centre Exemple', '9:00-12:30', '13:30-17:00', ligne('Léa', 'Martin', lea), lea, horloge());
  return { code, porte, fil: coeur.nouveau_secret_du_fil(), role: 'chef', membres: [], demandes: [], dehors: [], portePubliee: horloge() };
};

/// Les réserves du site sur un appareil, et les fichiers qu'elles gardent.
const reserve = (page) =>
  page.evaluate(async () => {
    const noms = (await caches.keys()).filter((n) => n.startsWith('opn-link-'));
    const fichiers = await Promise.all(noms.map(async (n) => (await (await caches.open(n)).keys()).map((r) => decodeURIComponent(new URL(r.url).pathname.slice(1)))));
    return { noms, fichiers: fichiers.flat() };
  });
const jusqua = async (vrai, quoi) => {
  for (let essai = 0; essai < 200; essai++) {
    if (await vrai().catch(() => false)) return;
    await new Promise((ok) => setTimeout(ok, 50));
  }
  throw new Error(`Jamais arrivé : ${quoi}`);
};
const siteGarde = (page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
const couper = (nom) => pages[nom].contexte.setOffline(true);
/// Le navigateur garde dix minutes ce qu'il vient de charger : sans cela, il ne reste que la réserve du site.
const viderLeNavigateur = async (nom) => {
  const outils = await pages[nom].contexte.newCDPSession(pages[nom].page);
  await outils.send('Network.clearBrowserCache');
  await outils.detach();
};
const retablir = (nom) => pages[nom].contexte.setOffline(false);
const morceaux = readdirSync(join(DIST, 'morceaux')).map((f) => `morceaux/${f}`);
const duTuteur = (f) => f.startsWith('morceaux/tuteur-');
const aLesEcransDUnResponsable = async (page) => {
  const { fichiers } = await reserve(page);
  return ['coeur/entier/opn_core_bg.wasm', ...morceaux.filter((f) => !duTuteur(f))].every((f) => fichiers.includes(f));
};
const pourUnResponsable = (f) => f.startsWith('coeur/entier/') || /^morceaux\/(formateur|creer|adjoint|salle)-/.test(f);
const essais = mkdtempSync(join(tmpdir(), 'opn-link-hors-ligne-'));

try {
  const ouvrir = async (nom, options) => {
    const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: MERCREDI, liste: LISTE, ...options });
    page.setDefaultTimeout(10_000);
    return page;
  };

  // La première visite d'une apprenante, puis plus de réseau.
  const classesDeLea = [suivieParLea('BTS SIO 2', '2026-11-17'), suivieParLea('BTS SIO 1', '2026-11-16')];
  const telLea = await ouvrir('lea', { cles: lea.secrets(), stockage: { classes: classesDeLea } });
  await telLea.locator('[data-geste="presences"]').waitFor();
  await siteGarde(telLea);
  const chezLea = (await reserve(telLea)).fichiers;
  verifier(chezLea.includes('coeur/leger/opn_core_bg.wasm') && !chezLea.some((f) => pourUnResponsable(f) || duTuteur(f)), `le téléphone d’une apprenante garde ses écrans, sans le cœur entier ni ceux des autres (${chezLea.length} fichiers)`);
  await viderLeNavigateur('lea');
  await couper('lea');
  await telLea.reload();
  await telLea.click('[data-geste="presences"]');
  await telLea.locator('[data-geste="ouvrir"]').first().click();
  await telLea.locator('[data-geste="joindre"]').waitFor();
  verifier(true, 'dès la visite suivante, sans réseau, elle ouvre ses présences et l’écran pour justifier');

  // Awa crée une classe à sa première visite, accepte Léa, et n'a plus de réseau pour l'appel.
  const telAwa = await ouvrir('awa', { url: '/index.html#creer', cles: awa.secrets() });
  for (const [champ, valeur] of [['prenom', 'Awa'], ['nom', 'Diallo'], ['classe', 'BTS SIO 2'], ['centre', 'Centre Exemple']]) await telAwa.fill(`#${champ}`, valeur);
  await telAwa.click('[data-geste="creer"]');
  await telAwa.getByText('Inviter des apprenants').waitFor();
  const { code } = (await stocke(telAwa, 'awa', 'classes'))[0];
  const demande = JSON.stringify({ v: 1, t: 'entree', code, demande: lea.demander_entree(code, 'Léa', 'Martin', horloge()) });
  await publierSur(relais, coeur.etiquette_de_boite(awa.boite()), coeur.sceller(awa.boite(), demande));
  await telAwa.click('[data-geste="accepter"]');
  await telAwa.click('[data-geste="valider"]');
  await telAwa.locator('[data-geste="lancer"]').waitFor();
  await jusqua(() => aLesEcransDUnResponsable(telAwa), 'les écrans des responsables, gardés chez Awa');
  await viderLeNavigateur('awa');
  await couper('awa');
  await telAwa.reload();
  await telAwa.click('[data-geste="lancer"]');
  await telAwa.locator('[data-geste="clore"]').waitFor();
  verifier(true, 'un responsable garde aussi les siens dès sa première visite : sans réseau, Awa rouvre sa classe et lance l’appel');

  // Le réseau de Noah lâche pendant le premier chargement.
  servi.manque = /opn_core_bg\.wasm$/;
  const telNoah = await ouvrir('noah', { attendues: /WebSocket|Failed to load resource/ });
  await telNoah.getByText('Pas de réseau').waitFor();
  await capturer(telNoah, '60-pas-de-reseau');
  servi.manque = undefined;
  await telNoah.click('[data-geste="reessayer"]');
  await telNoah.getByText('Rejoins ta classe').waitFor();
  verifier(true, 'le premier chargement s’arrête en route : l’écran dit que le réseau manque, et « Réessayer » reprend');
  await siteGarde(telNoah);

  // Noah est invité comme adjoint : ces écrans ne sont pas sur son téléphone, et il n'a pas de réseau.
  await couper('noah');
  const porteDAwa = coeur.lire_porte(code, (await stocke(telAwa, 'awa', 'classes'))[0].porte);
  const jeton = Buffer.alloc(16, 7).toString('base64url');
  await telNoah.goto('about:blank');
  await telNoah.goto(`${site}/index.html?appareil=noah#a=${code}.${coeur.cle_courte(porteDAwa.responsables[0].cle)}.${jeton}.f`);
  await telNoah.getByText('Pas de réseau').waitFor();
  await retablir('noah');
  await telNoah.getByText('t’invite comme adjoint').waitFor();
  await jusqua(() => aLesEcransDUnResponsable(telNoah), 'les écrans des responsables, gardés chez Noah');
  verifier(true, 'un écran que le téléphone n’a pas attend le réseau, et s’ouvre tout seul à son retour');

  // Une nouvelle version, pendant que le navigateur garde encore l'ancienne pour dix minutes.
  servi.dossier = join(essais, 'dist');
  cpSync(DIST, servi.dossier, { recursive: true });
  const reecrire = (fichier, change) => writeFileSync(join(servi.dossier, fichier), change(readFileSync(join(servi.dossier, fichier), 'utf8')));
  reecrire('app.js', (t) => `${t}\ndocument.documentElement.dataset.version = 'nouvelle';\n`);
  reecrire('sw.js', (t) => t.replace(/opn-link-[0-9a-f]{12}/, 'opn-link-nouvelle'));
  const telephones = [['noah', telNoah], ['lea', telLea], ['awa', telAwa]];
  for (const [nom, page] of telephones) {
    await retablir(nom);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await jusqua(async () => (await reserve(page)).noms.join() === 'opn-link-nouvelle', `la nouvelle version chez ${nom}`);
  }
  const apres = (await reserve(telLea)).fichiers;
  verifier((await aLesEcransDUnResponsable(telAwa)) && !apres.some((f) => pourUnResponsable(f) || duTuteur(f)), 'une nouvelle version garde à Awa les écrans des responsables, et n’en donne aucun à Léa');
  for (const [nom, page] of telephones) {
    await couper(nom);
    await page.reload();
    await jusqua(() => page.evaluate(() => document.documentElement.dataset.version === 'nouvelle'), `la nouvelle version à l’écran de ${nom}`);
  }
  await telNoah.getByText('Rejoins ta classe').waitFor();
  await telLea.locator('[data-geste="presences"]').waitFor();
  await telAwa.locator('[data-geste="clore"]').waitFor();
  verifier(true, 'elle remplace tout, même quand le navigateur de Noah garde encore l’ancienne : chacun la rouvre sans réseau');

  // Léa ouvre une classe à elle dans un autre onglet. Le premier tourne encore avec le cœur léger.
  await retablir('lea');
  await telLea.click('[data-geste="mesClasses"]');
  await telLea.evaluate((classe) => {
    const cle = 'opl_proto_lea_classes';
    localStorage.setItem(cle, JSON.stringify([classe, ...JSON.parse(localStorage.getItem(cle))]));
  }, classeDeLea());
  await telLea.click('[data-geste="retour"]');
  await telLea.click('[data-geste="mesClasses"]');
  await telLea.locator('[data-geste="choisir"]').filter({ hasText: 'Atelier du soir' }).click();
  await telLea.getByText('Inviter des apprenants').waitFor();
  verifier(true, 'Léa crée une classe dans un autre onglet : le premier se recharge avec le cœur entier');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  rmSync(essais, { recursive: true, force: true });
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
