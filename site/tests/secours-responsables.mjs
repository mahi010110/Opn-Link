// La phrase de secours d'un responsable. Le téléphone d'Awa date d'avant la phrase : ses clés sont tirées au
// hasard, et la copie les porte. Elle le perd, reprend sa place sur un autre, y accepte Inès, puis retrouve le
// premier. Sans réseau, elle y accepte Noah, et arrête la copie : celle du nouveau n'en souffre pas, et repart si un
// autre appareil la vide. Elle reprend sa place sur l'ancien : ses feuilles n'en avaient pas bougé, et la classe a tout
// le monde. Son ordinateur, lui, ne s'ouvre plus. Sandrine, au centre, n'a la phrase à noter qu'une fois pour ses trois
// classes.
//
// Le scénario d'un apprenant est à part (secours.mjs).
//
// npm run construire, puis npm run secours-responsables.

import { entropyToMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/french.js';
import { gunzipSync } from 'node:zlib';

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, leChemin, pages, regler, serveur, seTient, uneClasse } from './banc.mjs';
import { aLaClasse, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, eteindre, gardesDe, jusqua, net, ouvrirUnAppareil, publierSur, rallumer, rendreAuRelais, reseau, stocke, texteDe, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T09:05:00+01:00');
const ENTREE = MERCREDI.getTime() - 9 * 86_400_000;
regler(MERCREDI);
const relais = await lancerRelais(0, { horloge });
const [leReseau, leReseauDuNeuf] = [await reseau(relais), await reseau(relais)];
const navigateur = await lancerLeNavigateur();

const [awa, sandrine, lea, yanis, ines, noah] = Array.from({ length: 6 }, () => new coeur.Appareil());
const [AWA, SANDRINE] = [['Awa', 'Diallo', awa], ['Sandrine', 'Robert', sandrine, 'centre']];
const [LEA, YANIS] = [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis]];
const sio2 = uneClasse('BTS SIO 2', [AWA], [LEA, YANIS], ENTREE);
const sesClasses = ['BTS MCO 1', 'BTS NDRC 1', 'CAP Cuisine 1'].map((nom) => uneClasse(nom, [SANDRINE], [LEA, YANIS], ENTREE));

const ouvrir = async (nom, ecran, options) => {
  const page = await ouvrirUnAppareil(navigateur, nom, ecran, { quand: new Date(horloge()), liste: { principaux: [relais.url], secours: [] }, ...options });
  page.setDefaultTimeout(10_000);
  return page;
};
const gardeDe = (page, nom, cle) => page.evaluate((c) => JSON.parse(localStorage.getItem(c)), `opl_proto_${nom}_${cle}`);
const titre = (page, texte) => page.locator(':is(h1, h2)', { hasText: texte });
const laPhraseDue = (page) => page.locator('[data-geste="secours"]', { hasText: 'Ta phrase de secours' });
const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify({ v: 1, ...lettre })));
/// Les douze mots, puis ce qui revient, puis les trente secondes.
const reprendreAvec = async (page, mots, geste = 'secours') => {
  await page.click(`[data-geste="${geste}"]`);
  await page.fill('#mots', mots);
  await page.click('#chercher');
  await titre(page, 'Awa Diallo').waitFor();
};
const pourDeBon = async (page) => {
  await page.click('[data-geste="reprendre"]');
  await titre(page, 'Ta place revient').waitFor();
  await avancer(31_000);
};
/// Ce que dit un morceau de sa copie, ou rien s'il est vidé.
const lesMorceaux = (phrase) => {
  const coffre = coeur.Phrase.relire(phrase).coffre();
  return (nom) => {
    const e = relais.gardes.find((g) => g.kind === 30078 && g.pubkey === coffre.auteur() && g.tags[0][1] === coffre.etiquette(nom));
    const octets = Buffer.from(e ? coffre.ouvrir(e.content) : []);
    return octets.length ? JSON.parse(octets[0] === 0x1f ? gunzipSync(octets) : octets) : undefined;
  };
};

/// Awa.
async function awaPerdSonTelephone() {
  const tel = await ouvrir('awa', TEL, {
    liste: { principaux: leReseau.urls, secours: [] },
    stockage: { cles: awa.secrets(), moi: { prenom: 'Awa', nom: 'Diallo' }, classes: [{ ...sio2.chezUnResponsable('chef'), partageLe: horloge(), demandes: [noah.demander_entree(sio2.code, 'Noah', 'Petit', horloge())] }] },
  });
  // Un appel clos : sa feuille ne sera que sur ce téléphone.
  await tel.click('[data-geste="lancer"]');
  await tel.click('[data-geste="clore"]');
  await titre(tel, 'Clos et signé').waitFor();
  await laPhraseDue(tel).waitFor();
  await avancer(31_000);
  await jusqua(async () => (await gardesDe('awa', 'feuilles')).size === 1, 'la feuille close');
  await ecrireA(awa, { t: 'message', code: sio2.code, message: lea.ecrire_message(sio2.code, awa.cle(), undefined, 'J’arrive.', horloge(), horloge()) });
  await jusqua(async () => (await classeDe('awa')).messages?.length === 1, 'le message de Léa');
  await laPhraseDue(tel).click();
  await tel.locator('.mots').waitFor();
  verifier((await texteDe(tel)).includes('Les feuilles de présence n’y sont pas : exporte-les.'), 'à un responsable, « Secours » dit que ses feuilles ne sont pas dans la copie');
  await seTient(tel, '307-secours-responsable', '« Secours » chez un responsable');
  const phrase = await gardeDe(tel, 'awa', 'phrase');
  const mots = (await tel.locator('.mots li').allTextContents()).join(' ');
  verifier(mots === entropyToMnemonic(Buffer.from(phrase, 'base64url'), wordlist).normalize('NFC') && (await gardeDe(tel, 'awa', 'cles')) === awa.secrets(), 'un téléphone d’avant la phrase en tire une, et garde ses clés');
  await tel.click('[data-geste="noterLaPhrase"]');
  await titre(tel, 'Clos et signé').waitFor();
  verifier(!(await laPhraseDue(tel).count()), 'la phrase notée ne s’affiche plus sous « À suivre »');
  const morceau = lesMorceaux(phrase);
  await jusqua(() => morceau('moi') && morceau(sio2.code), 'la copie d’Awa');
  const [moi, { classe }] = [morceau('moi'), morceau(sio2.code)];
  verifier(moi.cles === awa.secrets() && moi.nom.prenom === 'Awa' && classe.role === 'chef' && classe.membres.length === 2 && !['messages', 'feuilles', 'cours', 'annoncesAppel'].some((champ) => champ in classe), 'la copie porte ses clés, et de quoi rester responsable : ni messages, ni feuilles');
  await eteindre('awa');

  const neuf = await ouvrir('neuf', TEL, { liste: { principaux: leReseauDuNeuf.urls, secours: [] } });
  await reprendreAvec(neuf, mots);
  const apercu = await texteDe(neuf);
  verifier(/BTS SIO 2 Centre Exemple · tu en es responsable/.test(apercu) && /Tes feuilles de présence ne sont pas dans la copie\./.test(apercu) && !/Tes responsables verront/.test(apercu), 'l’aperçu dit ce qui revient à un responsable, et ce qui ne revient pas');
  await seTient(neuf, '308-reprendre-responsable', 'ce qui revient à un responsable');
  await pourDeBon(neuf);
  await neuf.locator('[data-geste="classe"]').waitFor();
  await jusqua(async () => (await classeDe('neuf')).perdues, 'ce que personne ne peut lui rendre');
  verifier(!(await classeDe('neuf')).effacee, 'elle dirige la classe seule : l’app retient que ses feuilles sont perdues, et ne les redemande à personne');
  await jusqua(() => morceau('moi').place.id !== moi.place.id, 'la place du nouveau téléphone, dite au relais');
  const place = morceau('moi').place.id;
  await jusqua(async () => (await classeDe('neuf')).messages?.length === 1, 'le message de Léa, par les relais');
  await ecrireA(awa, { t: 'entree', code: sio2.code, demande: ines.demander_entree(sio2.code, 'Inès', 'Roux', horloge()) });
  await neuf.click('[data-geste="accepter"]');
  await neuf.click('.touche[data-geste="valider"]');
  await jusqua(async () => (await classeDe('neuf')).membres.length === 3, 'Inès dans la classe');
  verifier(true, 'sur le nouveau téléphone, elle est toujours chef : elle accepte Inès');

  // La copie part, et la réponse du relais se perd. Pendant ce temps, un appareil qui ne sait rien de la reprise la vide.
  const coffre = coeur.Phrase.relire(phrase).coffre();
  const unVide = (nom, quand) => JSON.parse(coffre.evenement(nom, new Uint8Array(), quand + 86_400, quand));
  relais.tait = (e) => e.kind === 30078 && coffre.ouvrir(e.content).length > 0;
  await neuf.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await jusqua(() => morceau(sio2.code).classe.membres.length === 3, 'Inès dans la copie');
  const copieEntiere = () => morceau('moi')?.place.id === place && morceau(sio2.code)?.classe.membres.length === 3;
  await rendreAuRelais(relais, ['moi', sio2.code].map((nom) => unVide(nom, Math.floor(horloge() / 1000) + 5)));
  relais.tait = () => false;
  leReseauDuNeuf.couper();
  leReseauDuNeuf.retablir();
  await jusqua(copieEntiere, 'la copie vidée, repartie');
  verifier(true, 'un autre appareil vide la copie pendant qu’elle part : elle repart en entier');
  // Deux morceaux de la même seconde : le relais garde celui dont le numéro est le plus petit.
  const sien = relais.gardes.find((e) => e.kind === 30078 && e.tags[0][1] === coffre.etiquette('moi'));
  let vide = unVide('moi', sien.created_at);
  while (vide.id > sien.id) vide = unVide('moi', sien.created_at);
  await rendreAuRelais(relais, [vide]);
  await jusqua(copieEntiere, 'la place, redite');
  verifier(true, 'un vide daté de la même seconde ne reste pas non plus');

  // Elle retrouve l'ancien. Il n'a pas de réseau : il ne sait rien de tout ça.
  leReseau.couper();
  await avancer(60_000);
  await rallumer('awa');
  await tel.click('[data-geste="accepter"]');
  await tel.click('.touche[data-geste="valider"]');
  await jusqua(async () => (await classeDe('awa')).membres.length === 3, 'Noah dans la classe, sur l’ancien téléphone');
  await tel.locator('[data-geste="moi"]').click();
  await tel.click('[data-geste="secours"]');
  await tel.click('[data-geste="arreterLaCopie"]');
  await tel.locator('.mono', { hasText: 's’efface d’Internet dès qu’il y a du réseau' }).waitFor();
  verifier(true, 'sans réseau, l’ancien téléphone arrête sa copie, et dit qu’elle n’est pas encore effacée');
  // Le relais tarde à dire qui a la place.
  const morceauxDeLaCopie = () => relais.gardes.filter((e) => e.kind === 30078).map((e) => e.id).join();
  const avantSonRetour = morceauxDeLaCopie();
  relais.lectureMs = 2500;
  leReseau.retablir();
  await titre(tel, 'Ta place est sur un autre appareil').waitFor({ timeout: 25_000 });
  relais.lectureMs = 0;
  verifier(copieEntiere() && morceauxDeLaCopie() === avantSonRetour, 'le réseau revient : l’ancien apprend qu’il n’a plus la place, et ne vide pas la copie du nouveau');
  const dit = await texteDe(tel);
  verifier(dit.includes('Les feuilles de présence que tu as gardées ici n’ont pas suivi. Reprends ta place pour les exporter, puis efface.'), 'il dit que des feuilles sont restées là');
  await seTient(tel, '309-place-ailleurs-responsable', '« Ta place est sur un autre appareil », chez un responsable');

  // Elle reprend sa place sur l'ancien.
  await reprendreAvec(tel, mots, 'reprendre');
  verifier(!(await texteDe(tel)).includes('s’efface'), 'c’est la phrase de ce téléphone : rien ne s’y efface');
  await pourDeBon(tel);
  await tel.locator('[data-geste="classe"]').waitFor();
  const revenue = await classeDe('awa');
  verifier(revenue.membres.length === 4 && revenue.role === 'chef' && revenue.messages.length === 1 && !revenue.effacee && (await gardesDe('awa', 'feuilles')).size === 1, 'l’ancien téléphone retrouve sa place : sa feuille y est encore, avec Noah, accepté là, et Inès, acceptée sur l’autre');
  await titre(neuf, 'Ta place est sur un autre appareil').waitFor();
  verifier(true, 'l’autre s’arrête à son tour');
  await eteindre('neuf');

  // Son ordinateur ne relit plus ce qu'il garde.
  const abime = await ouvrir('abime', TEL, { stockage: { cles: awa.secrets(), classes: 'effacé à moitié' }, attendues: /WebSocket|is not a function|not iterable/ });
  await titre(abime, 'Opn-Link ne s’ouvre pas').waitFor();
  await seTient(abime, '310-ne-s-ouvre-pas', '« Opn-Link ne s’ouvre pas », avec la phrase de secours');
  await reprendreAvec(abime, mots);
  verifier((await texteDe(abime)).includes('Ce que garde déjà ce téléphone s’efface.'), 'l’app ne s’ouvre plus : la phrase la remet en route, et l’aperçu dit que ce que gardait l’appareil s’efface');
  await pourDeBon(abime);
  await abime.locator('[data-geste="classe"]').waitFor();
  verifier((await classeDe('abime')).membres.length === 4, 'sa classe est là');
}

/// Une classe encore vide : la phrase n'est pas due.
async function julienCommence() {
  const [julien, moi] = [new coeur.Appareil(), { prenom: 'Julien', nom: 'Morel' }];
  const vide = uneClasse('BTS SIO 1', [['Julien', 'Morel', julien]], [], ENTREE);
  const tel = await ouvrir('julien', TEL, { stockage: { cles: julien.secrets(), moi, classes: [{ ...vide.chezUnResponsable('chef'), partageLe: horloge() }] } });
  await tel.locator('[data-geste="inviter"]').first().waitFor();
  const avant = await laPhraseDue(tel).count();
  await ecrireA(julien, { t: 'entree', code: vide.code, demande: lea.demander_entree(vide.code, 'Léa', 'Martin', horloge()) });
  await tel.click('[data-geste="accepter"]');
  await tel.click('.touche[data-geste="valider"]');
  await laPhraseDue(tel).waitFor();
  verifier(!avant, 'une classe encore vide : rien à noter. La phrase est due dès qu’une personne y entre');
}

/// Sandrine.
async function sandrineAuCentre() {
  const ordi = await ouvrir('sandrine', ORDI, {
    stockage: { cles: sandrine.secrets(), moi: { prenom: 'Sandrine', nom: 'Robert' }, classes: sesClasses.map((c) => ({ ...c.chezUnResponsable('chef'), partageLe: horloge(), ...(c === sesClasses[0] ? { reprises: { [lea.cle()]: horloge() - 86_400_000 } } : {}) })) },
  });
  await laPhraseDue(ordi).waitFor();
  verifier((await laPhraseDue(ordi).count()) === 1 && (await ordi.locator('main [data-geste="secours"]').count()) === 1, 'au centre, la phrase est due une fois, pour ses trois classes');
  await capturer(ordi, '311-bureau-phrase-due');
  await ordi.locator('[data-geste="choisir"]', { hasText: 'BTS NDRC 1' }).click();
  await ordi.click('[data-geste="faireLAppel"]');
  await ordi.locator('[data-geste="lancer"]').waitFor();
  verifier(!(await laPhraseDue(ordi).count()), 'le cours d’une classe, ouvert depuis le bureau, ne la redemande pas');
  await ordi.locator('.cote [data-geste="bureau"]').click();
  await laPhraseDue(ordi).click();
  await ordi.locator('.mots').waitFor();
  await seTient(ordi, '312-bureau-secours', '« Secours » au bureau', 32);
  await ordi.click('[data-geste="noterLaPhrase"]');
  await titre(ordi, 'À compléter').waitFor();
  verifier(!(await laPhraseDue(ordi).count()), '« C’est noté » ramène à « À compléter », sans la ligne');
  await ordi.locator('[data-geste="choisir"]', { hasText: 'BTS MCO 1' }).click();
  await laPhraseDue(ordi).waitFor({ state: 'detached' });
  await aLaClasse(ordi);
  await ordi.click('[data-onglet="membres"]');
  await ordi.locator('main [data-geste="apprenant"]', { hasText: 'Léa Martin' }).click();
  const page = net(await ordi.locator('main .reponse').first().innerText());
  verifier(/a changé de téléphone le mar\. 17 nov\./.test(page), `la page de Léa dit qu’elle a changé de téléphone (${page})`);
  await capturer(ordi, '313-page-de-lea-telephone-change');
}

const jouer = async (scenario, quoi) => {
  try {
    await scenario();
  } catch (e) {
    await capturerLEchec();
    console.error(e);
    verifier(false, `${quoi} va au bout (${net(e.message).slice(0, 300)})`);
  }
};
try {
  await jouer(awaPerdSonTelephone, 'le scénario d’Awa');
  for (const nom of Object.keys(pages)) await eteindre(nom);
  await jouer(sandrineAuCentre, 'celui de Sandrine');
  await jouer(julienCommence, 'celui de Julien');
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all([leReseau, leReseauDuNeuf, relais].map((r) => r.fermer()));
}
conclure();
