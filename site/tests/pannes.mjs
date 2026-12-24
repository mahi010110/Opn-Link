// Quand l'app ne peut pas s'ouvrir, ou rien garder, l'écran le dit. Et ce qu'elle ne sait pas lire
// reste intact sur l'appareil, le temps qu'une version plus récente arrive.
//
// Noah change de navigateur : trop ancien, sans JavaScript, ou qui bloque WebAssembly. Le téléphone de
// Yanis garde des clés abîmées. Léa suit deux classes, dont une d'une version plus récente. Awa y
// tient un appel, et l'écran de la salle reste ouvert sur l'ancienne version. Le navigateur d'Inès ne
// garde rien, et l'ordinateur de Julien n'a plus de place.
//
// npm run construire, puis npm run pannes.

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lancerRelais } from '../outils/relais.mjs';
import { DIST, ORDI, TEL, coeur, horloge, lancerLeNavigateur, pages, regler, serveur, servi, site, uneClasse } from './banc.mjs';
import { agrandir, avancer, boiteDe, capturer, capturerLEchec, conclure, jusqua, ouvrirUnAppareil, publierSur, stocke, texteDe, tropPetits, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T09:05:00+01:00');
regler(MERCREDI);
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();
const essais = mkdtempSync(join(tmpdir(), 'opn-link-pannes-'));

const [awa, julien, lea, ines, yanis] = Array.from({ length: 5 }, () => new coeur.Appareil());
const ENTREE = MERCREDI.getTime() - 9 * 86_400_000;
const [AWA, JULIEN, LEA] = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien], ['Léa', 'Martin', lea]];
const x = uneClasse('BTS SIO 2', [AWA, JULIEN], [LEA], ENTREE);
const soir = uneClasse('Atelier du soir', [AWA], [LEA], ENTREE);

// Ce qu'écrirait une version plus récente : un format que celle-ci ne connaît pas, et un champ de plus.
const plusRecent = (texte) => texte.replace(/·v\d+/, '·v99');
const [CLASSE, OUVERTE] = [/Cette classe ne s’ouvre pas/, /Opn-Link ne s’ouvre pas/];
const ouvrir = async (nom, a, options = {}, ecran = TEL) => {
  const page = await ouvrirUnAppareil(navigateur, nom, ecran, { quand: new Date(horloge()), cles: a?.secrets(), liste: LISTE, attendues: /WebSocket|Failed to load resource/, ...options });
  page.setDefaultTimeout(10_000);
  return page;
};
/// Une classe gardée, sans les secrets que l'app tire de son code et range à côté.
const sansSecrets = ({ secrets, ...classe }) => JSON.stringify(classe);
/// Met en ligne une version plus récente du site, qui se reconnaît à son nom.
const publierLaVersion = (nom) => {
  servi.dossier = join(essais, nom);
  cpSync(DIST, servi.dossier, { recursive: true });
  const reecrire = (fichier, change) => writeFileSync(join(servi.dossier, fichier), change(readFileSync(join(servi.dossier, fichier), 'utf8')));
  reecrire('app.js', (t) => `${t}\ndocument.documentElement.dataset.version = '${nom}';\n`);
  reecrire('sw.js', (t) => t.replace(/opn-link-[0-9a-f]{12}/, `opn-link-${nom}`));
};
const aLaVersion = (page, nom) => page.evaluate((nom) => document.documentElement.dataset.version === nom, nom).catch(() => false);
const garde = (page, nom, cle) => page.evaluate((c) => localStorage.getItem(c), `opl_proto_${nom}_${cle}`);
const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify(lettre)), 7);

/// À la première visite, le site se garde sur l'appareil, et une page qui ne sait pas tout lire se
/// recharge aussitôt, comme pour une nouvelle version. Le test l'attend avant de la regarder.
const compter = () => sessionStorage.setItem('ouvertures', Number(sessionStorage.getItem('ouvertures')) + 1);
const sEstRechargee = (page) => jusqua(() => page.evaluate(() => sessionStorage.getItem('ouvertures') === '2').catch(() => false), 'la page rechargée d’elle-même');

/// Une page ouverte par quelqu'un d'autre que l'app : ce que dit index.html seul.
const ouvrirSansLApp = async ({ javaScriptEnabled = true, app, avant } = {}) => {
  const contexte = await navigateur.newContext({ ...TEL, javaScriptEnabled });
  if (avant) await contexte.addInitScript(avant);
  const page = await contexte.newPage();
  if (app !== undefined) await page.route('**/app.js', (r) => (app === null ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: app })));
  await page.goto(`${site}/index.html`);
  const dit = page.getByText('Il lui faut un navigateur à jour');
  await dit.waitFor({ timeout: 5000 }).catch(() => {});
  const lu = (await dit.isVisible()) && !(await page.getByText('Chargement…').isVisible());
  return { page, lu, fermer: () => contexte.close() };
};

try {
  // Ce que dit la page quand l'app elle-même ne démarre pas.
  const essaisDeNoah = {
    'sans JavaScript': { javaScriptEnabled: false },
    'avec un navigateur qui ne sait pas lire app.js': { app: 'const ouvrir = 1 ?!? 2;' },
    'avec un navigateur qui ne connaît pas les modules': { app: '', avant: () => delete HTMLScriptElement.prototype.noModule },
    'quand app.js n’arrive pas': { app: null },
  };
  for (const [quoi, comment] of Object.entries(essaisDeNoah)) {
    const { page, lu, fermer } = await ouvrirSansLApp(comment);
    verifier(lu, `${quoi}, la page dit qu’Opn-Link ne s’ouvre pas, et ce qu’il lui faut`);
    if (comment.app === null) await capturer(page, '140-sans-app');
    await fermer();
  }

  // Un navigateur qui n'a pas de quoi faire tourner le cœur.
  const sansWebAssembly = () => delete window.WebAssembly;
  const attendues = /WebSocket|WebAssembly|404/;
  const telNoah = await ouvrir('noah', undefined, { avant: sansWebAssembly, attendues });
  await telNoah.getByText(OUVERTE).waitFor();
  verifier((await texteDe(telNoah)).includes('comme le mode Isolement d’un iPhone'), 'sans WebAssembly, l’écran dit que le navigateur est trop ancien, ou bloqué');
  await capturer(telNoah, '141-navigateur-bloque');
  verifier(await agrandir(telNoah, '142-navigateur-bloque-200'), 'cet écran tient en largeur, le texte agrandi à 200 %');
  const mail = await ouvrir('mail', undefined, { url: `/index.html#t=${Buffer.alloc(16, 3).toString('base64url')}`, avant: sansWebAssembly, attendues });
  await mail.getByText(OUVERTE).waitFor();
  verifier(!/\b(tu|ton|ta|tes|toi)\b/i.test(await texteDe(mail)), 'un tuteur lit le même écran, qui ne le tutoie pas');
  const vieux = await ouvrir('vieux', undefined, { url: '/vide', attendues });
  const [entete, sectionInconnue] = [[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0], [0x7f, 0]];
  await vieux.route('**/opn_core_bg.wasm', (r) => r.fulfill({ contentType: 'application/wasm', body: Buffer.from([...entete, ...sectionInconnue]) }));
  await vieux.goto(`${site}/index.html?appareil=vieux`);
  await vieux.getByText(OUVERTE).waitFor();
  verifier((await texteDe(vieux)).includes('Ce navigateur est trop ancien'), 'un navigateur qui ne sait pas compiler le cœur le dit aussi');

  // Les clés de Yanis ne se lisent pas : en tirer de neuves lui ferait perdre ses classes.
  const classeDeYanis = x.chezUnApprenant(x.accepter(['Yanis', 'Haddad', yanis]));
  const telYanis = await ouvrir('yanis', undefined, { avant: compter, stockage: { cles: 'opn-link·cles·v99', classes: [classeDeYanis] }, attendues: /WebSocket|Error: encodage|SyntaxError/ });
  await sEstRechargee(telYanis);
  await telYanis.getByText(OUVERTE).waitFor();
  verifier((await texteDe(telYanis)).includes('Cette version ne sait pas lire ce que garde cet appareil. Rien n’est effacé.'), 'des clés abîmées : l’écran le dit, et que rien n’est effacé');
  verifier((await garde(telYanis, 'yanis', 'cles')) === '"opn-link·cles·v99"' && (await stocke(telYanis, 'yanis', 'classes'))[0].code === x.code, 'ses clés et sa classe sont toujours là, telles quelles');
  await capturer(telYanis, '143-cles-abimees');
  await telYanis.evaluate(([c, t]) => localStorage.setItem(c, t), ['opl_proto_yanis_cles', JSON.stringify(yanis.secrets())]);
  await telYanis.click('[data-geste="reessayer"]');
  await telYanis.getByText('Pas d’appel ouvert').waitFor();
  verifier(true, '« Réessayer » ouvre l’app dès que ses clés se lisent');
  await telYanis.evaluate(() => localStorage.setItem('opl_proto_yanis_classes', '[{"code":'));
  await telYanis.reload();
  await telYanis.getByText(OUVERTE).waitFor();
  verifier((await garde(telYanis, 'yanis', 'classes')) === '[{"code":', 'un texte coupé au milieu ne passe pas pour une absence : l’app ne propose pas de rejoindre une classe par-dessus');

  // Une des deux classes de Léa vient d'une version plus récente, qui y garde un champ de plus.
  const recente = { ...x.chezUnApprenant(x.membres[0]), porte: plusRecent(x.porte), nouveaute: { v: 99, choses: ['à garder'] } };
  const telLea = await ouvrir('lea', lea, { stockage: { classes: [recente, soir.chezUnApprenant(soir.membres[0])], 'derniere-classe': x.code }, attendues: /WebSocket|porte-inconnue/ });
  await telLea.locator('[data-geste="mesClasses"]').waitFor();
  await telLea.waitForFunction(() => navigator.serviceWorker.controller);
  await telLea.reload();
  await telLea.click('[data-geste="classe"]');
  verifier(/Atelier du soir/i.test(await texteDe(telLea)), 'une classe ne se lit pas : l’autre s’ouvre, même si Léa avait fini sur celle-là');
  await telLea.click('[data-geste="retour"]');
  await telLea.click('[data-geste="mesClasses"]');
  await telLea.locator('[data-geste="choisir"]').nth(1).waitFor();
  const lignes = await telLea.locator('[data-geste="choisir"]').allInnerTexts();
  verifier(lignes[0].includes('Atelier du soir') && /Une classe\s+ne s’ouvre pas/.test(lignes[1]), '« Mes classes » les montre toutes les deux, et dit laquelle ne s’ouvre pas');
  await capturer(telLea, '144-mes-classes');
  await telLea.locator('[data-geste="choisir"]').nth(1).click();
  await telLea.getByText(CLASSE).waitFor();
  await capturer(telLea, '145-classe-illisible');
  verifier(!(await tropPetits(telLea)).length && (await agrandir(telLea, '146-classe-illisible-200')), 'l’écran de cette classe : des gestes de 44 pixels au moins, et rien ne sort à 200 %');
  await telLea.click('[data-geste="mesCours"]');
  await telLea.locator('[data-geste="choisir"]').first().click();
  await telLea.locator('[data-geste="classe"]').waitFor();
  await publierSur(relais, coeur.etiquette_du_fil(soir.fil), coeur.chiffrer_pour_le_fil(soir.fil, awa.publier_annonce(soir.fil, coeur.nouvel_identifiant(), horloge(), 'Demain, on commence à 18 h.', horloge(), horloge())));
  await jusqua(async () => (await stocke(telLea, 'lea', 'classes'))[1].annoncesDeLaClasse?.length === 1, 'l’annonce de l’atelier chez Léa');
  verifier(sansSecrets((await stocke(telLea, 'lea', 'classes'))[0]) === JSON.stringify(recente), 'la vie de l’autre classe continue, et celle-ci reste intacte, avec ce que l’app n’y comprend pas');

  // Awa tient un appel qu'une version plus récente a ouvert.
  const appel = x.tenirLAppel(awa, '2026-11-18', 'matin', MERCREDI.getTime(), []);
  const ouvert = { [x.code]: { journal: plusRecent(appel.journal()), secret: appel.secret() } };
  const telAwa = await ouvrir('awa', awa, { avant: compter, stockage: { classes: [x.chezUnResponsable('chef')], appels: ouvert }, attendues: /WebSocket|journal-abime/ });
  await sEstRechargee(telAwa);
  await telAwa.getByText(CLASSE).waitFor();
  verifier((await telAwa.locator('[data-geste="lancer"], [data-geste="mesCours"]').count()) === 0 && JSON.stringify(await stocke(telAwa, 'awa', 'appels')) === JSON.stringify(ouvert), 'un appel ouvert ne se lit pas : la classe le dit, et l’app n’en lance pas un autre par-dessus');

  // La salle est restée ouverte. L'appel de la veille, puis celui de ce matin, sont d'une version plus récente.
  const lettreDAppel = (journal) => ({ v: 1, t: 'appel', code: x.code, journal, secret: appel.secret() });
  await ecrireA(awa, lettreDAppel(plusRecent(appel.journal())));
  const salle = await ouvrir('ordi', awa, { url: '/index.html?ecran=salle', stockage: { 'classes-de-la-salle': { [x.code]: x.chezUnResponsable('chef') } } }, ORDI);
  await salle.waitForFunction(() => navigator.serviceWorker.controller);
  await salle.reload();
  await salle.getByText('Lance l’appel depuis ton téléphone').waitFor();
  await salle.waitForTimeout(1000);
  verifier((await texteDe(salle)).includes('Lance l’appel depuis ton téléphone'), 'un ancien appel que les relais redonnent n’affiche rien sur l’écran de la salle');
  await ecrireA(awa, lettreDAppel(appel.journal()));
  await salle.locator('[data-qr]').waitFor();
  publierLaVersion('deux');
  await salle.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await jusqua(() => aLaVersion(salle, 'deux'), 'la version deux dans la salle');
  await salle.locator('[data-qr]').waitFor();
  verifier(true, 'une nouvelle version arrive pendant l’appel : la salle la prend toute seule, et remontre le QR');
  await ecrireA(awa, lettreDAppel(plusRecent(appel.journal())));
  await salle.getByText('Cette page ne sait pas lire l’appel').waitFor();
  verifier((await texteDe(salle)).includes('Recharge-la pour prendre la dernière version.'), 'un appel qu’elle ne sait pas lire, et pas de version plus récente : la salle dit de recharger la page');
  await capturer(salle, '147-salle-a-recharger');
  await ecrireA(awa, lettreDAppel(appel.journal()));
  await salle.locator('[data-qr]').waitFor();
  verifier(true, 'un appel qu’elle sait lire s’affiche ensuite');
  // Le navigateur cherche lui-même une version, une seconde après chaque ouverture : ici, c'est à la salle de la demander.
  await salle.waitForTimeout(3000);
  publierLaVersion('trois');
  await ecrireA(awa, lettreDAppel(plusRecent(appel.journal())));
  await jusqua(() => aLaVersion(salle, 'trois'), 'la version trois dans la salle');
  verifier(true, 'le même, une fois la version suivante en ligne : la salle la demande elle-même, et la prend');
  // Léa écrit un message dans l'autre classe quand la nouvelle version arrive.
  await telLea.click('[data-geste="messages"]');
  await telLea.locator('button.rangee', { hasText: 'Awa Diallo' }).click();
  await telLea.locator('textarea').fill('Bonjour, je');
  await telLea.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await jusqua(() => telLea.evaluate(async () => (await caches.keys()).join() === 'opn-link-trois' && navigator.serviceWorker.controller?.state === 'activated').catch(() => false), 'la nouvelle version chez Léa');
  await telLea.waitForTimeout(500);
  verifier(!(await aLaVersion(telLea, 'trois')) && (await telLea.locator('textarea').count()) === 1 && (await telLea.locator('textarea').inputValue()) === 'Bonjour, je', 'Léa écrit dans son autre classe quand une nouvelle version arrive : rien ne se recharge sous ses doigts');
  await telAwa.click('[data-geste="reessayer"]');
  await jusqua(() => aLaVersion(telAwa, 'trois'), 'la nouvelle version chez Awa');
  verifier(true, 'une classe qui ne s’ouvre pas demande la nouvelle version, et se recharge quand elle est là');

  // Le navigateur d'Inès ne garde rien. Le banc y pose quand même l'adresse de ses relais.
  const rienNeSeGarde = () => {
    if (location.protocol === 'about:') return;
    const vrai = window.localStorage;
    const refuser = () => {
      throw new DOMException('Access is denied for this document.', 'SecurityError');
    };
    const lire = (cle) => (/_(relais|registre)$/.test(cle) ? vrai.getItem(cle) : refuser());
    Object.defineProperty(window, 'localStorage', { value: { getItem: lire, setItem: refuser, removeItem: refuser } });
    for (const sorte of ['sessionStorage', 'indexedDB']) Object.defineProperty(window, sorte, { get: refuser });
  };
  const AVIS = /Ce navigateur ne garde rien\s*Ta classe s’effacerait en fermant la page/;
  const telInes = await ouvrir('ines', undefined, { avant: rienNeSeGarde, attendues: /WebSocket|Failed to load resource|SecurityError/ });
  await telInes.getByText('Rejoins ta classe').waitFor();
  verifier(AVIS.test(await texteDe(telInes)), 'un navigateur qui ne garde rien : le premier écran le dit, et quoi faire');
  await capturer(telInes, '148-ne-garde-rien');
  await telInes.goto(`${site}/index.html?appareil=ines#creer`);
  await telInes.locator('#classe').waitFor();
  verifier(AVIS.test(await texteDe(telInes)), 'avant de créer une classe aussi');
  await publierSur(relais, coeur.etiquette_de_classe(x.code), coeur.chiffrer_pour_la_classe(x.code, x.porte), 7);
  await telInes.goto('about:blank');
  await telInes.goto(`${site}/index.html?appareil=ines#a=${x.code}.${coeur.cle_courte(awa.cle())}.${Buffer.alloc(16, 7).toString('base64url')}.f`);
  await telInes.getByText('t’invite comme adjoint').waitFor();
  verifier(AVIS.test(await texteDe(telInes)), 'avant de demander à être adjoint');
  await telInes.goto('about:blank');
  await telInes.goto(`${site}/index.html?appareil=ines#r=${x.code}.${coeur.cle_courte(awa.cle())}`);
  await telInes.locator('#prenom').waitFor();
  verifier(AVIS.test(await texteDe(telInes)), 'et avant de rejoindre celle d’un QR');
  await capturer(telInes, '149-ne-garde-rien-rejoindre');
  verifier(await agrandir(telInes, '150-ne-garde-rien-200'), 'rien ne sort de cet écran à 200 %');
  await telInes.fill('#prenom', 'Inès');
  await telInes.fill('#nom', 'Roux');
  await telInes.click('[data-geste="rejoindre"]');
  await telInes.getByText('Demande envoyée').waitFor();
  const demandes = () => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === boiteDe(awa))).map((e) => JSON.parse(awa.ouvrir(e.content))).filter((l) => l.t === 'entree');
  await jusqua(() => demandes().length === 1, 'la demande d’Inès');
  const { demande } = demandes()[0];
  await publierSur(relais, coeur.etiquette_de_boite(coeur.lire_demande(x.code, demande).boite), coeur.sceller(coeur.lire_demande(x.code, demande).boite, JSON.stringify({ v: 1, t: 'admis', code: x.code, porte: x.porte, fil: x.fil, acceptation: awa.accepter(x.code, demande, horloge()) })));
  await telInes.getByText('Pas d’appel ouvert').waitFor();
  verifier((await texteDe(telInes)).includes('Ce navigateur ne garde rien · tout s’efface en fermant la page'), 'elle entre quand même, le temps de la page, et la ligne de faits le rappelle');
  await capturer(telInes, '151-ne-garde-rien-classe');

  // L'ordinateur de Julien n'a plus de place : le navigateur refuse d'agrandir la base où est sa classe, et
  // abandonne l'écriture. Chromium ne recompte la place que toutes les trente secondes : on le joue ici.
  const placeComptee = () => {
    const { transaction } = IDBDatabase.prototype;
    IDBDatabase.prototype.transaction = function (...demande) {
      const t = transaction.apply(this, demande);
      if (window.__plein && demande[1] === 'readwrite') {
        Object.defineProperty(t, 'error', { value: new DOMException('', 'QuotaExceededError') });
        t.commit = () => t.abort();
      }
      return t;
    };
  };
  const ordiJulien = await ouvrir('julien', julien, { avant: placeComptee, stockage: { classes: [x.chezUnResponsable('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } } }, ORDI);
  await ordiJulien.locator('[data-onglet="fil"]').waitFor();
  await ordiJulien.evaluate(() => (window.__plein = true));
  const PLEIN = 'Plus de place sur cet appareil · la suite ne se garde pas';
  await ordiJulien.click('[data-onglet="fil"]');
  await ordiJulien.fill('#annonce', 'Le cours de demain commence à 10 h.');
  await ordiJulien.click('[data-geste="publier"]');
  await ordiJulien.locator('[data-geste="annulerAnnonce"]').waitFor();
  await ordiJulien.getByText(PLEIN).first().waitFor();
  verifier(true, 'plus de place sur l’ordinateur : ce que Julien fait reste à l’écran, et la ligne de faits le dit');
  await capturer(ordiJulien, '152-plus-de-place');
  await ordiJulien.click('[data-geste="moi"]');
  await ordiJulien.locator('input[value="sombre"]').check({ force: true });
  await ordiJulien.click('[data-geste="retour"]');
  await avancer(31_000);
  await ordiJulien.locator('article.note', { hasText: 'Le cours de demain commence à 10 h.' }).waitFor();
  verifier(!(await stocke(ordiJulien, 'julien', 'classes'))[0].annoncesDeLaClasse?.length, 'rien ne s’est écrit sur l’appareil, et l’annonce est partie quand même');
  await ordiJulien.evaluate(() => (window.__plein = false));
  await ordiJulien.fill('#annonce', 'Et finit à midi.');
  await ordiJulien.click('[data-geste="publier"]');
  await ordiJulien.locator('[data-geste="annulerAnnonce"]').waitFor();
  await ordiJulien.getByText(PLEIN).first().waitFor({ state: 'detached' });
  verifier((await stocke(ordiJulien, 'julien', 'classes'))[0].annoncesDeLaClasse.length === 1 && (await stocke(ordiJulien, 'julien', 'theme')) === 'sombre', 'la place revient : tout s’écrit au geste suivant, avec ce qui n’avait pas pu se garder');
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
