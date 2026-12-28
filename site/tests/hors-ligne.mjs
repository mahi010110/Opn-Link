// Le site gardé sur l'appareil. Chacun garde les écrans qu'il emploie : un apprenant n'a ni le
// cœur entier, ni les écrans des responsables. Ce qui manque attend le réseau, et l'écran le dit.
// Une nouvelle version remplace tout, sans rien retirer à un responsable.
//
// Léa suit deux classes, et une annonce lui apporte un PDF. Inès signe un document sans réseau. Awa
// crée sa classe, puis lance l'appel sans réseau, dès sa première visite. Le réseau de Noah lâche au
// premier chargement, puis il n'en a plus quand on l'invite comme adjoint.
//
// npm run construire, puis npm run hors-ligne.

import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lancerRelais } from '../outils/relais.mjs';
import { DIST, TEL, coeur, deQuoiLire, enregistre, horloge, lancerLeNavigateur, lireEtSigner, pages, regler, serveur, servi, site, uneClasse } from './banc.mjs';
import { capturer, capturerLEchec, conclure, enPdf, gardesDe, jusqua, ouvrirUnAppareil, publierSur, stocke, texteDe, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T10:00:00+01:00');
regler(MERCREDI);
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, lea, ines] = Array.from({ length: 4 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const ligne = (prenom, nom, a) => [prenom, nom, 'formateur', a.cle(), a.boite()].join('\t');
const nouveauCode = () => coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
const suivieParLea = (nom, absence) => {
  const code = nouveauCode();
  const porte = coeur.signer_porte(code, nom, 'Centre Exemple', '9:00-12:30', '13:30-17:00', [], ligne('Julien', 'Morel', julien), julien, LUNDI_9);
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

const classeDInes = uneClasse('BTS SIO 3', [['Julien', 'Morel', julien]], [['Inès', 'Roux', ines]], LUNDI_9);

// La classe qu'ouvre Léa.
const classeDeLea = () => {
  const code = nouveauCode();
  const porte = coeur.signer_porte(code, 'Atelier du soir', 'Centre Exemple', '9:00-12:30', '13:30-17:00', [], ligne('Léa', 'Martin', lea), lea, horloge());
  return { code, porte, fil: coeur.nouveau_secret_du_fil(), role: 'chef', membres: [], demandes: [], dehors: [], portePubliee: horloge() };
};

/// Envoie un PDF de Julien à une classe : ses morceaux, et sur le fil le texte signé qui le cite.
const envoyerUnPdf = async (fil, titre, signer) => {
  const pdf = await enPdf(navigateur, `<h1>${titre}</h1><p>Lundi 23, le cours a lieu en salle B12.</p>`);
  const fichier = coeur.nouveau_fichier(`${titre}.pdf`, 'application/pdf', pdf);
  for (const morceau of coeur.morceaux_du_fichier(fichier, pdf)) await publierSur(relais, coeur.lire_fichier(fichier).etiquette, morceau);
  await publierSur(relais, coeur.etiquette_du_fil(fil), coeur.chiffrer_pour_le_fil(fil, signer(fichier)));
};

/// Les réserves du site sur un appareil.
const reserves = (page) => page.evaluate(async () => (await caches.keys()).filter((n) => n.startsWith('opn-link-')));
/// Les fichiers qu'elles gardent. Pas pendant une mise à jour : ouvrir une réserve qui vient de
/// s'effacer la referait, vide.
const reserve = (page) =>
  page.evaluate(async () => {
    const noms = (await caches.keys()).filter((n) => n.startsWith('opn-link-'));
    return (await Promise.all(noms.map(async (n) => (await (await caches.open(n)).keys()).map((r) => decodeURIComponent(new URL(r.url).pathname.slice(1)))))).flat();
  });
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
  const fichiers = await reserve(page);
  return ['coeur/entier/opn_core_bg.wasm', ...morceaux.filter((f) => !duTuteur(f))].every((f) => fichiers.includes(f));
};
const pourUnResponsable = (f) => f.startsWith('coeur/entier/') || /^morceaux\/(formateur|creer|adjoint|salle)-/.test(f);
const pourLesDocuments = (f) => /^(pdf|papier)\//.test(f);
const essais = mkdtempSync(join(tmpdir(), 'opn-link-hors-ligne-'));

try {
  const ouvrir = async (nom, options) => {
    const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: MERCREDI, liste: LISTE, ...options });
    page.setDefaultTimeout(10_000);
    return page;
  };

  // La première visite d'une apprenante, puis plus de réseau.
  const classesDeLea = [suivieParLea('BTS SIO 2', '2026-11-17'), suivieParLea('BTS SIO 1', '2026-11-16')];
  const [{ fil }] = classesDeLea;
  await envoyerUnPdf(fil, 'Planning', (fichier) => julien.publier_annonce(fil, coeur.nouvel_identifiant(), horloge(), 'Le planning est joint.', horloge(), horloge(), fichier));
  const telLea = await ouvrir('lea', { cles: lea.secrets(), stockage: { classes: classesDeLea } });
  await telLea.locator('[data-geste="presences"]').waitFor();
  await siteGarde(telLea);
  await jusqua(() => deQuoiLire(telLea), 'de quoi lire un PDF, gardé chez Léa');
  await jusqua(async () => (await gardesDe('lea', 'fichiers')).size === 1, 'le planning chez Léa');
  const chezLea = await reserve(telLea);
  verifier(chezLea.includes('coeur/leger/opn_core_bg.wasm') && !chezLea.some((f) => pourUnResponsable(f) || duTuteur(f)), `le téléphone d’une apprenante garde ses écrans, sans le cœur entier ni ceux des autres (${chezLea.length} fichiers)`);
  await viderLeNavigateur('lea');
  await couper('lea');
  await telLea.reload();
  await telLea.click('[data-geste="presences"]');
  await telLea.locator('[data-geste="ouvrir"]').first().click();
  await telLea.locator('[data-geste="joindre"]').waitFor();
  verifier(true, 'dès la visite suivante, sans réseau, elle ouvre ses présences et l’écran pour justifier');
  const polices = await telLea.evaluate(async () => {
    document.body.append(Object.assign(document.createElement('p'), { id: 'des-noms', textContent: 'Ayşe Nguyễn' }));
    document.querySelector('#des-noms').getBoundingClientRect();
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.family.includes('Public Sans')).map((f) => `${f.status} ${f.unicodeRange.split(',')[0]}`);
  });
  const chargees = polices.filter((f) => f.startsWith('loaded')).sort().join(' ; ');
  verifier(chargees === 'loaded U+0-FF ; loaded U+100-2BA ; loaded U+102-103', `les lettres plus rares d’un nom s’affichent dans la même police, sans réseau (${chargees})`);
  await telLea.reload();
  await telLea.click('[data-geste="secours"]');
  const mots = telLea.locator('.mots li');
  await mots.last().waitFor();
  const [combien, vides] = [await mots.count(), await mots.filter({ hasNotText: /\p{L}{4}/u }).count()];
  verifier(combien === 12 && !vides, 'elle lit les douze mots de sa phrase de secours');
  await telLea.click('[data-geste="retour"]');
  await telLea.click('[data-geste="ouvrirLeJoint"]');
  await telLea.locator('.feuille').waitFor();
  verifier((await texteDe(telLea)).includes('Lundi 23, le cours a lieu en salle B12.'), 'elle lit aussi le PDF joint à une annonce, qu’elle n’avait pas encore ouvert');

  // Inès a un document à signer. Elle le lit, le signe et enregistre le PDF signé, sans réseau.
  await envoyerUnPdf(classeDInes.fil, 'Règlement intérieur', (fichier) =>
    julien.envoyer_document(classeDInes.code, coeur.nouvel_identifiant(), coeur.nouvel_identifiant(), 'classe', 'a-signer', '2026-11-20', 'Règlement intérieur', fichier, horloge(), horloge()),
  );
  const telInes = await ouvrir('ines', { cles: ines.secrets(), stockage: { classes: [classeDInes.chezUnApprenant(classeDInes.membres[0])] } });
  await siteGarde(telInes);
  await jusqua(() => deQuoiLire(telInes), 'de quoi lire un PDF, gardé chez Inès');
  await jusqua(async () => (await gardesDe('ines', 'fichiers')).size === 1, 'le règlement chez Inès');
  await viderLeNavigateur('ines');
  await couper('ines');
  await telInes.reload();
  await lireEtSigner(telInes);
  await telInes.click('[data-geste="documents"]');
  await telInes.locator('[data-geste="ouvrir"]', { hasText: 'Règlement intérieur' }).click();
  const signe = await enregistre(telInes, '.touche[data-geste="garder"]');
  verifier(signe.nom === 'Règlement intérieur, signé.pdf' && signe.octets.includes('opn-link·signature·v1'), 'sans réseau, Inès lit un document pour la première fois, le signe, et enregistre le PDF signé');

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
  verifier(!(await reserve(telNoah)).some(pourLesDocuments), 'sans document, un téléphone ne garde pas de quoi en lire');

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
  const telephones = [['noah', telNoah], ['lea', telLea], ['awa', telAwa], ['ines', telInes]];
  for (const [nom, page] of telephones) {
    await retablir(nom);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await jusqua(async () => (await reserves(page)).join() === 'opn-link-nouvelle', `la nouvelle version chez ${nom}`);
  }
  const apres = await reserve(telLea);
  verifier((await aLesEcransDUnResponsable(telAwa)) && !apres.some((f) => pourUnResponsable(f) || duTuteur(f)), 'une nouvelle version garde à Awa les écrans des responsables, et n’en donne aucun à Léa');
  verifier((await deQuoiLire(telLea)) && (await deQuoiLire(telInes)) && !(await reserve(telNoah)).some(pourLesDocuments), 'elle garde à Léa et à Inès de quoi lire un PDF, et n’en donne pas à Noah');
  for (const [nom, page] of telephones) {
    await couper(nom);
    await page.reload();
    // La page se recharge d'elle-même : pendant ce temps, on ne peut rien lui demander.
    await jusqua(() => page.evaluate(() => document.documentElement.dataset.version === 'nouvelle').catch(() => false), `la nouvelle version à l’écran de ${nom}`);
  }
  await telNoah.getByText('Rejoins ta classe').waitFor();
  await telLea.locator('[data-geste="presences"]').waitFor();
  await telAwa.locator('[data-geste="clore"]').waitFor();
  await telInes.locator('[data-geste="documents"]').waitFor();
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
