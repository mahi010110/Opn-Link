// La phrase de secours d'un apprenant. Léa note ses douze mots, et une copie chiffrée de ses classes part sur les
// relais. Son téléphone reste chez elle : elle reprend sa place sur un autre, annule, puis recommence pour de bon.
// Elle y signe sa présence, et l'ancien s'arrête. Il se rouvre plus tard sans rien écrire par-dessus. Yanis, lui,
// n'a plus de copie, et celle d'Inès vient d'une version plus récente.
//
// Le scénario des responsables est à part (secours-responsables.mjs).
//
// npm run construire, puis npm run secours.

import { entropyToMnemonic, mnemonicToEntropy } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/french.js';
import { gunzipSync } from 'node:zlib';

import { lancerRelais } from '../outils/relais.mjs';
import { TEL, agrandir, coeur, horloge, lancerLeNavigateur, leFocus, pages, regler, serveur, seTient, uneClasse } from './banc.mjs';
import { aLaClasse, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, ecrireDansLaBase, eteindre, gardesDe, jusqua, net, ouvrirUnAppareil, publierSur, rallumer, reseau, stocke, texteDe, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T09:05:00+01:00');
const ENTREE = MERCREDI.getTime() - 9 * 86_400_000;
regler(MERCREDI);
const [relais, second] = await Promise.all([lancerRelais(0, { horloge }), lancerRelais(0, { horloge })]);
const [leReseau, leSecond] = [await reseau(relais), await reseau(second)];
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [phraseDeLea, phraseDeYanis, phraseDInes] = Array.from({ length: 3 }, () => new coeur.Phrase());
const [lea, yanis, ines] = [phraseDeLea, phraseDeYanis, phraseDInes].map((phrase) => phrase.appareil());
const [awa, nadia] = [new coeur.Appareil(), new coeur.Appareil()];
const AWA = ['Awa', 'Diallo', awa];
const [LEA, YANIS, INES] = [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines]];
const sio2 = uneClasse('BTS SIO 2', [AWA], [LEA, YANIS, INES], ENTREE);
const soir = uneClasse('Atelier du soir', [['Nadia', 'Colin', nadia]], [LEA], ENTREE);

/// Les mots d'une phrase, d'après une autre bibliothèque que la nôtre.
const motsDe = (phrase) => entropyToMnemonic(Buffer.from(phrase.texte(), 'base64url'), wordlist).normalize('NFC').split(/\s/);
const coffreDeLea = phraseDeLea.coffre();
const morceau = (nom, coffre = coffreDeLea, ou = relais) => ou.gardes.find((e) => e.kind === 30078 && e.pubkey === coffre.auteur() && e.tags[0][1] === coffre.etiquette(nom));
/// Ce que dit un morceau, ou rien s'il est vidé.
const ouvert = (nom, coffre = coffreDeLea, ou = relais) => {
  const octets = Buffer.from(coffre.ouvrir(morceau(nom, coffre, ou).content));
  return octets.length ? JSON.parse(octets[0] === 0x1f ? gunzipSync(octets) : octets) : undefined;
};
/// Combien de morceaux de coffre sont venus : ils n'ont pas d'étiquette `x`.
const venus = () => relais.connexions.reduce((n, c) => n + (c.etiquettes.get(undefined)?.venus ?? 0), 0);
const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify({ v: 1, ...lettre })));
const unMessage = (pour, texte) => ecrireA(pour, { t: 'message', code: sio2.code, message: awa.ecrire_message(sio2.code, pour.cle(), undefined, texte, horloge(), horloge()) });

const ouvrir = async (nom, stockage, options = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), liste: LISTE, stockage, ...options });
  page.setDefaultTimeout(10_000);
  return page;
};
const phraseDue = (page) => page.locator('[data-geste="secours"]', { hasText: 'Ta phrase de secours' });
const gardeDe = (page, nom, cle) => page.evaluate((c) => JSON.parse(localStorage.getItem(c)), `opl_proto_${nom}_${cle}`);
const titre = (page, texte) => page.locator(':is(h1, h2)', { hasText: texte });
/// Tape les mots sur un appareil où rien ne s'affiche encore.
const taper = async (page, texte) => {
  await page.click('[data-geste="secours"]');
  await page.fill('#mots', texte);
};
const reprendre = (page) => page.click('[data-geste="reprendre"]');
/// Le même écran, au texte agrandi à 200 % sur un petit téléphone.
const seTientEnGrand = async (page, numero, quoi) => verifier(await agrandir(page, `${numero}-200`), `${quoi} : à 200 %, rien ne sort de l’écran`);

try {
  // Le téléphone de Léa. La phrase est due, une fois.
  const unJour = { stockage: { phrase: phraseDeLea.texte(), cles: lea.secrets(), classes: [sio2.chezUnApprenant(sio2.membres[0]), soir.chezUnApprenant(soir.membres[0])] } };
  const tel = await ouvrir('lea', unJour.stockage);
  await phraseDue(tel).waitFor();
  const entree = await texteDe(tel);
  verifier(/ENSUITE Ta phrase de secours 12 mots, à garder sur papier/i.test(entree), 'une phrase pas encore notée attend sous « Ensuite »');
  await capturer(tel, '295-secours-due');
  await phraseDue(tel).click();
  await tel.locator('.mots').waitFor();
  const montres = await tel.locator('.mots li').allTextContents();
  verifier(montres.join(' ') === motsDe(phraseDeLea).join(' ') && montres.length === 12, `« Secours » montre les douze mots, les mêmes que ceux d’une autre bibliothèque (${montres.slice(0, 3).join(', ')}…)`);
  await seTient(tel, '296-secours', '« Secours »');
  await seTientEnGrand(tel, '296b-secours', '« Secours »');
  await tel.click('[data-geste="retour"]');
  await phraseDue(tel).waitFor();
  await avancer(6 * 60_000);
  await tel.waitForTimeout(1500);
  verifier(venus() === 0 && !relais.gardes.some((e) => e.kind === 30078), 'tant que rien n’est noté, aucune copie ne part');
  await tel.click('[data-geste="moi"]');
  await tel.click('[data-geste="secours"]');
  await tel.locator('.mots').waitFor();
  await tel.click('[data-geste="noterLaPhrase"]');
  await tel.locator('.barre-titre', { hasText: 'Moi' }).waitFor();
  await jusqua(() => morceau('moi') && morceau(sio2.code) && morceau(soir.code), 'la copie sur le relais');
  const [moi, copieDeSio2] = [ouvert('moi'), ouvert(sio2.code)];
  verifier(venus() === 3 && moi.cles === lea.secrets() && moi.classes.join() === [sio2.code, soir.code].join() && copieDeSio2.classe.acceptation === sio2.membres[0], '« C’est noté » : un morceau par classe, et un qui dit qui elle est');
  const surLeRelais = JSON.stringify(relais.gardes.filter((e) => e.kind === 30078));
  verifier(
    ![sio2.code, soir.code, 'Léa', 'Martin', 'BTS SIO', 'Atelier', lea.cle(), lea.boite()].some((mot) => surLeRelais.includes(mot)) && relais.gardes.filter((e) => e.kind === 30078).every((e) => e.tags.map(([nom]) => nom).join() === 'd,expiration' && Math.abs(Number(e.tags[1][1]) - horloge() / 1000 - 180 * 86_400) < 60),
    'le relais n’y lit ni nom, ni classe, ni clé, et les efface au bout de 180 jours',
  );
  await tel.click('[data-geste="retour"]');
  await tel.locator('.semaine').waitFor();
  verifier(!(await phraseDue(tel).count()), 'la phrase notée n’attend plus');

  // Awa lui écrit deux fois. La copie suit, sans repartir à chaque message.
  await unMessage(lea, 'Pense à ton dossier de stage.');
  await jusqua(async () => (await classeDe('lea')).messages?.length === 1, 'le premier message');
  await avancer(11_000);
  await tel.waitForTimeout(1500);
  const avantCinqMinutes = venus();
  await unMessage(lea, 'Et à la convention.');
  await jusqua(async () => (await classeDe('lea')).messages.length === 2, 'le second message');
  await avancer(5 * 60_000);
  await jusqua(() => ouvert(sio2.code).classe.messages?.length === 2, 'les messages dans la copie');
  await tel.waitForTimeout(500);
  verifier(avantCinqMinutes === 3 && venus() === 4, `la copie suit au bout de cinq minutes, et seul le morceau qui a changé repart (${avantCinqMinutes} envois, puis ${venus()})`);

  // Le téléphone de Léa reste chez elle, éteint. Un message de plus y est arrivé, que la copie n'a pas encore.
  await unMessage(lea, 'Je te rends ta copie demain.');
  await jusqua(async () => (await classeDe('lea')).messages.length === 3, 'le troisième message');
  const laisse = venus();
  await eteindre('lea');
  // Les relais n'ont plus les deux premiers : seule la copie les a encore.
  const sesLettres = relais.gardes.filter((e) => e.tags[0][1] === boiteDe(lea)).sort((a, b) => a.created_at - b.created_at);
  for (const e of sesLettres.slice(0, 2)) relais.gardes.splice(relais.gardes.indexOf(e), 1);

  // Un autre téléphone, vide. Elle se trompe d'abord.
  const mots = motsDe(phraseDeLea);
  const neuf = await ouvrir('neuf', {}, { liste: { principaux: [...leReseau.urls, ...leSecond.urls], secours: [] } });
  await neuf.locator('[data-geste="secours"]').waitFor();
  await seTient(neuf, '297-premier-ecran', 'le premier écran, avec « J’ai une phrase de secours »');
  const clesDuNeuf = await gardeDe(neuf, 'neuf', 'cles');
  await taper(neuf, `${mots.slice(0, 7).join(' ')} niege ${mots.slice(8).join(' ')}`);
  const erreur = neuf.locator('#lus .erreur');
  await erreur.waitFor();
  verifier(net(await erreur.textContent()) === 'Le 8e mot, « niege », n’est pas dans la liste. Corrige-le.' && (await neuf.locator('#chercher').getAttribute('aria-disabled')) === 'true', 'un mot mal recopié : l’écran dit lequel, et la touche attend');
  await seTient(neuf, '298-reprendre-un-mot-faux', '« Reprendre », avec un mot faux');
  await seTientEnGrand(neuf, '298b-reprendre-un-mot-faux', '« Reprendre », avec un mot faux');
  await neuf.fill('#mots', `${mots.join(' ')} abaisser`);
  verifier(net(await erreur.textContent()) === 'Il y a 13 mots, et la phrase en a 12. Enlève ce qui est en trop.', 'un mot de trop se voit');
  // Deux mots échangés passent une fois sur seize : on en prend deux qui ne passent pas.
  const bonne = (liste) => {
    try {
      return !!mnemonicToEntropy(liste.join(' ').normalize('NFKD'), wordlist);
    } catch {
      return false;
    }
  };
  const echange = mots.slice(1).map((_, n) => mots.with(n, mots[n + 1]).with(n + 1, mots[n])).find((liste) => !bonne(liste));
  await neuf.fill('#mots', echange.join(' '));
  await erreur.waitFor();
  verifier(net(await erreur.textContent()) === 'Ces 12 mots ne vont pas ensemble. Compare-les à ton papier, dans l’ordre.', 'deux mots échangés se voient');
  await neuf.fill('#mots', mots.slice(0, 5).join(' '));
  await neuf.locator('#lus', { hasText: '5 mots sur 12' }).waitFor();
  await neuf.fill('#mots', `${mots.slice(0, 5).join(' ')} ${mots[5].slice(0, 2)}`);
  verifier(!(await erreur.count()) && (await neuf.locator('#lus').innerText()) === '6 mots sur 12', 'un mot en cours ne passe pas pour une faute');
  // En majuscules, sans accents, numérotés comme sur le papier, quatre lettres pour chaque mot long.
  const recopies = mots.map((mot, n) => `${n + 1}. ${mot.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().slice(0, n % 2 ? 4 : 8)}`).join('\n');
  await neuf.fill('#mots', recopies);
  await neuf.locator('#lus', { hasText: '12 mots sur 12' }).waitFor();

  // Sans réseau, elle attend. Rien d'autre ne se fait.
  for (const r of [leReseau, leSecond]) r.couper();
  await neuf.click('#chercher');
  await neuf.locator('#lus', { hasText: 'Pas de réseau. Je cherche ta copie dès qu’il revient.' }).waitFor({ timeout: 3000 });
  verifier(true, 'sans réseau, l’écran le dit, et cherchera dès qu’il revient');
  for (const r of [leReseau, leSecond]) r.retablir();
  await neuf.locator('h2', { hasText: 'Léa Martin' }).waitFor({ timeout: 25_000 });
  const apercu = await texteDe(neuf);
  verifier(
    /BTS SIO 2 Centre Exemple · Awa Diallo, formateur/.test(apercu) && /Atelier du soir Centre Exemple · Nadia Colin, formateur/.test(apercu) && /Ton ancien téléphone n’aura plus ta place\./.test(apercu) && /Tes responsables verront que tu as changé d’appareil\./.test(apercu) && /Rien n’a encore changé/.test(apercu),
    'le réseau revient : l’écran montre ce qui revient, et dit que l’ancien téléphone perd la place',
  );
  verifier((await leFocus(neuf)) === 'titre Léa Martin', 'le focus est sur son nom');
  await seTient(neuf, '299-reprendre-apercu', 'ce qui revient');
  await seTientEnGrand(neuf, '299b-reprendre-apercu', 'ce qui revient');
  await neuf.goBack();
  await neuf.locator('#mots').waitFor();
  const duTelephone = await neuf.inputValue('#mots');
  await neuf.click('#chercher');
  await titre(neuf, 'Léa Martin').waitFor();
  await neuf.click('[data-geste="retour"]');
  verifier(duTelephone === recopies && (await neuf.inputValue('#mots')) === recopies, '« Retour » et le retour du téléphone gardent ce qui a été tapé');
  await neuf.click('#chercher');
  await titre(neuf, 'Léa Martin').waitFor();
  await reprendre(neuf);
  await titre(neuf, 'Ta place revient sur ce téléphone').waitFor();
  await seTient(neuf, '300-reprendre-annuler', 'les trente secondes');
  await avancer(20_000);
  await neuf.locator('.mono', { hasText: /dans \d\s?s · jusque-là, rien ne change/ }).waitFor();
  await neuf.click('[data-geste="annuler"]');
  await neuf.locator('[data-geste="viser"]').waitFor();
  await avancer(60_000);
  await neuf.waitForTimeout(500);
  verifier((await gardeDe(neuf, 'neuf', 'cles')) === clesDuNeuf && !(await gardeDe(neuf, 'neuf', 'classes'))?.length && venus() === laisse && ouvert('moi').place.id === moi.place.id, '« Annuler » : le téléphone est comme avant, et rien n’est parti');

  // Pour de bon.
  await taper(neuf, mots.join(' '));
  await neuf.click('#chercher');
  await titre(neuf, 'Léa Martin').waitFor();
  await reprendre(neuf);
  await titre(neuf, 'Ta place revient sur ce téléphone').waitFor();
  await avancer(31_000);
  await neuf.locator('.semaine').waitFor();
  await jusqua(async () => (await classeDe('neuf')).messages.length === 3, 'le troisième message');
  verifier(
    (await gardeDe(neuf, 'neuf', 'cles')) === lea.secrets() && (await stocke(neuf, 'neuf', 'classes')).map((c) => c.fil).join() === [sio2.fil, soir.fil].join() && !(await phraseDue(neuf).count()),
    'au bout de trente secondes, ses deux classes sont là, avec les messages que seule la copie avait encore, et celui qu’elle n’avait pas. La phrase n’est plus due',
  );
  await jusqua(() => ouvert('moi').place.id !== moi.place.id, 'la place dite aux relais');
  verifier(ouvert('moi').place.depuis > moi.place.depuis, 'les relais disent que la place a changé d’appareil');
  await neuf.click('[data-geste="messages"]');
  await neuf.locator('main .rangee', { hasText: 'Awa Diallo' }).first().click();
  verifier((await texteDe(neuf)).includes('Pense à ton dossier de stage.') && (await texteDe(neuf)).includes('Je te rends ta copie demain.'), 'elle les relit à l’écran');
  await neuf.click('[data-geste="retour"]');
  await neuf.click('[data-geste="retour"]');

  // Awa ouvre l'app : elle voit que Léa a changé de téléphone. Elle fait l'appel, et Léa signe avec le nouveau.
  const telAwa = await ouvrir('awa', { classes: [{ ...sio2.chezUnResponsable('chef'), partageLe: horloge() }], moi: { prenom: 'Awa', nom: 'Diallo' } }, { cles: awa.secrets() });
  await telAwa.locator('[data-geste="lancer"]').waitFor();
  await jusqua(async () => (await classeDe('awa')).reprises?.[lea.cle()], 'la reprise de Léa chez Awa');
  await aLaClasse(telAwa);
  await telAwa.click('[data-onglet="membres"]');
  const membres = (await telAwa.locator('main .rangee').allInnerTexts()).map(net);
  verifier(
    membres.some((m) => /^Léa Martin .* · a changé de téléphone le mer\. 18 nov\.$/.test(m)) && !membres.some((m) => /^(Yanis|Inès).*a changé/.test(m)),
    `« Membres » dit que Léa a changé de téléphone, et d’elle seule (${membres.find((m) => m.startsWith('Léa'))})`,
  );
  await capturer(telAwa, '301-membres-a-change-de-telephone');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="lancer"]');
  await neuf.locator('[data-geste="signer"]').click();
  const { journal, secret } = (await gardeDe(telAwa, 'awa', 'appels'))[sio2.code];
  for (const n of coeur.Appel.relire(journal, secret, awa).qr(await telAwa.evaluate(() => Date.now())).code) await neuf.click(`[data-geste="chiffre"][data-n="${n}"]`);
  await jusqua(async () => (await classeDe('neuf')).presences?.[0]?.recu, 'la présence reçue');
  verifier(true, 'Léa signe sa présence avec le nouveau téléphone, et Awa la reçoit');

  // Elle rallume l'ancien : il a un message que la copie n'avait pas, et il se tait.
  const deLaNouvelle = ouvert('moi').place.id;
  await jusqua(async () => !(await gardeDe(neuf, 'neuf', 'secours')).aDire, 'la reprise dite');
  const dejaVenus = venus();
  // Le relais tarde : l'ancien ne doit rien envoyer avant d'avoir lu qui a la place.
  relais.lectureMs = 3000;
  await rallumer('lea');
  await titre(tel, 'Ta place est sur un autre appareil').waitFor();
  relais.lectureMs = 0;
  await tel.waitForTimeout(500);
  verifier(venus() === dejaVenus && ouvert('moi').place.id === deLaNouvelle, 'l’ancien téléphone se rouvre plus tard : il n’écrit rien par-dessus la copie');
  await seTient(tel, '302-place-ailleurs', '« Ta place est sur un autre appareil »');
  await seTientEnGrand(tel, '302b-place-ailleurs', '« Ta place est sur un autre appareil »');
  await tel.click('[data-geste="reprendre"]');
  await tel.locator('#mots').waitFor();
  await tel.goBack();
  await titre(tel, 'Ta place est sur un autre appareil').waitFor();
  await tel.reload();
  await titre(tel, 'Ta place est sur un autre appareil').waitFor();
  const surAwa = relais.gardes.filter((e) => e.tags[0][1] === boiteDe(awa)).length;
  await unMessage(lea, 'À demain.');
  await tel.waitForTimeout(800);
  verifier((await classeDe('lea')).messages.length === 3 && relais.gardes.filter((e) => e.tags[0][1] === boiteDe(awa)).length === surAwa, 'il ne reçoit plus rien, et n’envoie plus rien');

  // Elle l'efface, change d'avis, puis recommence.
  await ecrireDansLaBase('lea', 'fichiers', [['une photo', 'son justificatif']]);
  await tel.click('[data-geste="effacer"]');
  await titre(tel, 'Tout s’efface').waitFor();
  await seTient(tel, '303-effacer-annuler', 'les trente secondes avant d’effacer');
  await tel.reload();
  await tel.locator('.mono', { hasText: /dans \d+\s?s · ce que garde ce téléphone/ }).waitFor();
  await tel.click('[data-geste="annuler"]');
  await titre(tel, 'Ta place est sur un autre appareil').waitFor();
  await avancer(60_000);
  verifier((await classeDe('lea')).messages.length === 3 && (await gardesDe('lea', 'fichiers')).size === 1, '« Effacer ce téléphone », puis « Annuler » : tout y est encore');
  await tel.click('[data-geste="effacer"]');
  await titre(tel, 'Tout s’efface').waitFor();
  await avancer(31_000);
  await tel.locator('[data-geste="viser"]').waitFor();
  const restent = await tel.evaluate(async () => [...Object.values(localStorage), ...(await indexedDB.databases()).map((b) => b.name)].join('\n'));
  verifier(![lea.secrets(), phraseDeLea.texte(), sio2.code, 'Pense à ton dossier', '_fichiers'].some((mot) => restent.includes(mot)), 'trente secondes après, il est vide : ni clé, ni phrase, ni classe, ni fichier');

  // L'app passe derrière : ce qui a changé part sans attendre les cinq minutes.
  const avantDePasser = [venus(), ouvert(sio2.code).classe.presences?.length ?? 0];
  await neuf.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await jusqua(() => ouvert(sio2.code)?.classe.presences?.length === 1, 'la présence dans la copie');
  await neuf.evaluate(() => delete document.hidden);
  verifier(avantDePasser.join() === `${venus() - 1},0`, 'l’app passe derrière : la présence rejoint la copie sans attendre');

  // Elle arrête la copie. L'un des deux relais est injoignable à ce moment-là : il en a encore les morceaux.
  const PARTOUT = ['moi', sio2.code, soir.code];
  await jusqua(() => PARTOUT.every((nom) => morceau(nom, coffreDeLea, second) && ouvert(nom, coffreDeLea, second)), 'la copie sur le second relais');
  await neuf.click('[data-geste="moi"]');
  await neuf.click('[data-geste="secours"]');
  await neuf.locator('#copie', { hasText: 'Arrêter' }).waitFor();
  await seTient(neuf, '304-secours-note', '« Secours », une fois la phrase notée');
  await seTientEnGrand(neuf, '304b-secours-note', '« Secours », une fois la phrase notée');
  leSecond.couper();
  await neuf.click('#copie');
  await neuf.locator('#copie', { hasText: 'Refaire' }).waitFor();
  await jusqua(() => PARTOUT.every((nom) => !ouvert(nom)), 'les morceaux vidés');
  await neuf.locator('.mono', { hasText: /effacée d’Internet le mer\. 18 nov\./ }).waitFor();
  verifier(PARTOUT.every((nom) => Number(morceau(nom).tags[1][1]) - horloge() / 1000 < 87_000), '« Arrêter » : chaque morceau laisse la place à un vide, qui s’efface le lendemain');
  await capturer(neuf, '305-copie-arretee');
  const arretee = venus();
  await unMessage(lea, 'Tu passes à l’oral jeudi.');
  await jusqua(async () => (await classeDe('neuf')).messages.some((m) => m.texte.includes('l’oral')), 'le message de l’oral');
  await avancer(6 * 60_000);
  await neuf.waitForTimeout(1500);
  verifier(venus() === arretee && PARTOUT.every((nom) => ouvert(nom, coffreDeLea, second)), 'la copie arrêtée, plus rien ne part');
  leSecond.retablir();
  await neuf.reload();
  await neuf.locator('.semaine').waitFor();
  await jusqua(() => PARTOUT.every((nom) => !ouvert(nom, coffreDeLea, second)), 'les morceaux du second relais vidés');
  await neuf.waitForTimeout(1000);
  verifier(PARTOUT.every((nom) => !ouvert(nom)), 'l’autre relais revient : l’app vide aussi ce qu’il avait');
  const autre = await ouvrir('autre', {});
  await autre.locator('[data-geste="secours"]').waitFor();
  await taper(autre, mots.join(' '));
  await autre.click('#chercher');
  await titre(autre, 'Pas de copie pour ces mots').waitFor();
  verifier(true, 'ses mots, sur un autre téléphone, ne rouvrent plus rien');
  await eteindre('autre');
  await neuf.click('[data-geste="moi"]');
  await neuf.click('[data-geste="secours"]');
  await neuf.click('#copie');
  await jusqua(() => ouvert(sio2.code)?.classe.messages.some((m) => m.texte.includes('l’oral')) && ouvert('moi'), 'la copie refaite');
  verifier(true, '« Refaire » : elle repart, à jour');

  // Yanis n'a plus de copie. Sa clé revient de ses mots, et sa classe le reconnaît.
  const vide = await ouvrir('yanis', {});
  await vide.locator('[data-geste="secours"]').waitFor();
  await taper(vide, motsDe(phraseDeYanis).join(' '));
  await vide.click('#chercher');
  await titre(vide, 'Pas de copie pour ces mots').waitFor();
  await seTient(vide, '306-pas-de-copie', '« Pas de copie pour ces mots »');
  await reprendre(vide);
  await vide.locator('[data-geste="code"]').click();
  verifier((await gardeDe(vide, 'yanis', 'cles')) === yanis.secrets(), 'sans copie, la clé revient tout de suite : il n’y avait rien à annuler');
  await vide.fill('#code', sio2.code);
  await vide.locator('#prenom').waitFor();
  verifier(!(await vide.locator('[data-geste="secours"]').count()), '« Rejoindre » ne propose plus la phrase qu’il vient de taper');
  await vide.fill('#prenom', 'Yanis');
  await vide.fill('#nom', 'Haddad');
  await vide.click('[data-geste="rejoindre"]');
  await vide.locator('.semaine').waitFor();
  const chezAwa = await classeDe('awa');
  verifier(!chezAwa.demandes?.length && chezAwa.membres.length === 3 && !!chezAwa.reprises[yanis.cle()], 'sa classe le reconnaît à sa clé : il y entre sans que personne ait à l’accepter, et Awa voit qu’il a changé de téléphone');

  // La copie d'Inès vient d'une version plus récente. Son téléphone, resté à l'ancienne, n'y touche pas.
  const coffreDInes = phraseDInes.coffre();
  const [depuis, s] = [horloge() - 3_600_000, Math.floor(horloge() / 1000)];
  const place = { id: 'b'.repeat(16), depuis };
  const duFutur = JSON.parse(coffreDInes.evenement('moi', Buffer.from(JSON.stringify({ v: 2, t: 'moi', place, trousseau: {} })), s + 86_400, s));
  relais.gardes.push(duFutur);
  const restee = await ouvrir('ines', { phrase: phraseDInes.texte(), cles: ines.secrets(), classes: [sio2.chezUnApprenant(sio2.membres[2])], secours: { vue: depuis, notee: depuis, place } });
  await restee.locator('.semaine').waitFor();
  await restee.waitForTimeout(1500);
  await avancer(6 * 60_000);
  await restee.waitForTimeout(1500);
  verifier(relais.gardes.filter((e) => e.pubkey === coffreDInes.auteur()).map((e) => e.id).join() === duFutur.id, 'une copie d’une version plus récente : l’app n’écrit pas par-dessus');
  const ancienne = await ouvrir('ancienne', {});
  await ancienne.locator('[data-geste="secours"]').waitFor();
  await taper(ancienne, motsDe(phraseDInes).join(' '));
  await ancienne.click('#chercher');
  await ancienne.locator('#lus .erreur').waitFor();
  verifier(net(await ancienne.locator('#lus .erreur').textContent()) === 'Ta copie vient d’une version plus récente. Mets à jour Opn-Link pour la lire.', 'reprendre sa place avec une version trop ancienne : l’écran dit de mettre à jour');
} catch (e) {
  await capturerLEchec();
  console.error(e);
  verifier(false, `le scénario va au bout (${net(e.message).slice(0, 300)})`);
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all([leReseau, leSecond, relais, second].map((x) => x.fermer()));
}
conclure();
