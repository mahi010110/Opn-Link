// Relier un autre appareil, chez une apprenante. Léa montre un code sur son téléphone. Un appareil qui n'est pas à
// elle se présente, elle le refuse. Un code passe. Puis son ordinateur se relie : il reçoit ses classes, sans la
// phrase de secours, et ce qu'elle fait sur l'un, l'autre l'apprend. Elle signe sa présence sur le téléphone, et
// nulle part ailleurs. Elle retire l'ordinateur : il s'efface, et plus rien ne part vers lui.
//
// La suite chez l'apprenante, un document signé à l'ordinateur ou un téléphone perdu, est dans
// appareils-apprenant.mjs. Les responsables ont les leurs : appareils-responsables, -envois, -appel, -coupures et
// -paquets.
//
// npm run construire, puis npm run appareils.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, agrandir, coeur, horloge, lancerLeNavigateur, leFocus, pages, regler, serveur, seTient, uneClasse } from './banc.mjs';
import { attendreEveille, avancer, boiteDe, capturer, capturerLEchec, conclure, eteindre, gardesDe, jusqua, net, ouvrirUnAppareil, publierSur, rallumer, reseau, stocke, textes, texteDe, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T09:05:00+01:00');
const ENTREE = MERCREDI.getTime() - 9 * 86_400_000;
regler(MERCREDI);
const relais = await lancerRelais(0, { horloge });
const leReseau = await reseau(relais);
const navigateur = await lancerLeNavigateur();

const phrase = new coeur.Phrase();
const lea = phrase.appareil();
const [awa, nadia, noah] = [new coeur.Appareil(), new coeur.Appareil(), new coeur.Appareil()];
const sio2 = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa]], [['Léa', 'Martin', lea], ['Noah', 'Petit', noah]], ENTREE);
const soir = uneClasse('Atelier du soir', [['Nadia', 'Colin', nadia]], [['Léa', 'Martin', lea]], ENTREE);

const sous = (etiquette) => relais.gardes.filter((e) => e.tags[0][1] === etiquette);
/// Ce que se disent les appareils de Léa, en clair.
const surSonFil = () => sous(coeur.etiquette_du_fil(lea.fil())).map((e) => JSON.parse(coeur.dechiffrer_du_fil(lea.fil(), e.content)));
/// Ce qui s'est dit sous un code.
const sousLeCode = (code) => sous(coeur.etiquette_de_classe(code)).map((e) => JSON.parse(coeur.dechiffrer_pour_la_classe(code, e.content)));
const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify({ v: 1, ...lettre })));
const unMessage = (texte) => ecrireA(lea, { t: 'message', code: sio2.code, message: awa.ecrire_message(sio2.code, lea.cle(), undefined, texte, horloge(), horloge()) });

const ouvrir = async (nom, options, stockage, plus = {}) => {
  // Le téléphone de Léa a son réseau, que l'essai coupe.
  const liste = { principaux: nom === 'lea' ? leReseau.urls : [relais.url], secours: [] };
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), liste, stockage, ...plus });
  page.setDefaultTimeout(10_000);
  return page;
};
const gardeDe = (nom, cle) => pages[nom].page.evaluate((c) => JSON.parse(localStorage.getItem(c)), `opl_proto_${nom}_${cle}`);
const laClasse = async (nom, { code }) => (await stocke(pages[nom].page, nom, 'classes'))?.find((c) => c.code === code);
const titre = (page, texte) => page.locator(':is(h1, h2)', { hasText: texte });
const appareilsDe = async (page) => (await page.locator('.bloc', { hasText: 'Mes appareils' }).locator('.rangee').allInnerTexts()).map(net);
/// Depuis l'écran d'entrée : « Moi », « Relier un autre appareil », et le code qui s'y montre.
const montrerUnCode = async (page) => {
  await page.click('[data-geste="relier"]');
  return page.locator('.grand-code[data-code]').getAttribute('data-code');
};
const taperLeCode = async (page, code) => {
  await page.click('[data-geste="code"]');
  await page.fill('#code', code);
};
const leNombre = async (page) => net(await page.locator('#nombre').textContent());
/// Tout ce que garde un appareil, en un texte.
const toutCeQuIlGarde = (page) =>
  page.evaluate(async () => {
    const bases = await indexedDB.databases();
    return [...Object.entries(localStorage).flat(), ...bases.map((b) => b.name)].join('\n');
  });
/// Les conversations avec Awa, puis « Retour ».
const lireLaConversation = async (page) => {
  await page.click('[data-geste="messages"]');
  await page.locator('main .rangee', { hasText: 'Awa Diallo' }).first().click();
  await page.locator('#message').waitFor();
};

try {
  const tel = await ouvrir('lea', TEL, {
    phrase: phrase.texte(),
    cles: lea.secrets(),
    secours: { vue: ENTREE, arretee: ENTREE, notee: ENTREE },
    'derniere-classe': sio2.code,
    classes: [sio2.chezUnApprenant(sio2.membres[0]), soir.chezUnApprenant(soir.membres[0])],
  });
  await tel.locator('.semaine').waitFor();
  await tel.click('[data-geste="moi"]');
  verifier((await appareilsDe(tel)).join(' | ') === 'Ce téléphone signe ta présence | Relier un autre appareil', '« Moi » : un seul appareil, celui qui signe la présence, et de quoi en relier un autre');
  await seTient(tel, '314-moi-mes-appareils', '« Moi », avec « Mes appareils »');

  // Quelqu'un d'autre a lu le code. Léa voit un appareil qui n'est pas le sien.
  const premierCode = await montrerUnCode(tel);
  verifier(sousLeCode(premierCode).map((m) => m.t).join() === 'offre' && !surSonFil().length, 'le code se montre : rien d’elle n’est parti');
  verifier((await tel.locator('.qr[data-lien]').getAttribute('data-lien')).endsWith(`/index.html#l=${premierCode}`), 'le QR est un lien vers l’app, avec ce code');
  await seTient(tel, '315-relier-le-code', '« Relier », le code');
  const intrus = await ouvrir('intrus', TEL, {});
  await seTient(intrus, '316-premier-ecran', 'le premier écran : le code peut être celui d’un autre appareil');
  await taperLeCode(intrus, premierCode);
  await intrus.locator('#nombre').waitFor();
  await tel.locator('#nombre').waitFor();
  verifier((await leFocus(tel)) === 'titre Un téléphone demande à se relier', 'un appareil se présente : l’écran de Léa dit lequel, et prend le focus');
  await tel.click('[data-geste="refuser"]');
  await titre(intrus, 'L’autre appareil a dit non').waitFor();
  const secondCode = await tel.locator('.grand-code[data-code]').getAttribute('data-code');
  verifier(
    secondCode !== premierCode && (await tel.locator('[role="status"]').innerText()) === 'Cet appareil est refusé. Voici un autre code, pour le tien.' && !(await toutCeQuIlGarde(intrus)).includes(lea.secrets()),
    '« Ce n’est pas moi » : il n’a rien reçu, et un autre code se montre',
  );
  verifier(sousLeCode(premierCode).map((m) => m.t).join() === 'offre,engagement,defi,ouverture,non', 'le refus se dit à l’autre appareil');
  await seTient(intrus, '317-relier-refuse', 'l’appareil refusé');
  await eteindre('intrus');

  // Cinq minutes sans personne.
  await avancer(5 * 60_000 + 1000);
  await titre(tel, 'Ce code ne vaut plus').waitFor();
  await seTient(tel, '318-code-passe', 'le code de plus de cinq minutes');
  const ordi = await ouvrir('ordi', ORDI, {});
  await taperLeCode(ordi, secondCode);
  await ordi.getByText('Je demande à l’autre appareil…').waitFor();
  await jusqua(() => sousLeCode(secondCode).length === 2, 'sa demande');
  await avancer(21_000);
  await titre(ordi, 'L’autre appareil ne répond pas').waitFor();
  verifier(sousLeCode(secondCode).map((m) => m.t).join() === 'offre,engagement', 'cinq minutes passées, le téléphone ne répond plus à ce code');
  await ordi.click('[data-geste="retour"]');

  // Un autre a lu le code, et attend le défi pour choisir sa boîte : il viserait le nombre que montre le vrai appareil.
  await tel.click('[data-geste="unAutreCode"]');
  const vise = await tel.locator('.grand-code[data-code]').getAttribute('data-code');
  const dire = (mot) => publierSur(relais, coeur.etiquette_de_classe(vise), coeur.chiffrer_pour_la_classe(vise, JSON.stringify({ v: 1, ...mot })));
  const [promise, choisie] = [new coeur.Appareil().boite(), new coeur.Appareil().boite()];
  const alea = coeur.nouvel_identifiant();
  const engagement = coeur.engagement(promise, alea);
  await dire({ t: 'engagement', engagement, sorte: 'ordinateur', navigateur: 'Chrome sur Linux' });
  await jusqua(() => sousLeCode(vise).some((m) => m.t === 'defi'), 'le défi du téléphone');
  await dire({ t: 'ouverture', engagement, boite: choisie, alea });
  await tel.waitForTimeout(800);
  const nombreMontre = await tel.locator('#nombre').count();
  // Vingt secondes suffisent, et l'écran se redessine à chaque minute.
  await avancer(60_000);
  await titre(tel, 'Ce code ne vaut plus').waitFor();
  verifier(!nombreMontre, 'un appareil n’a pas ouvert ce qu’il avait promis : le téléphone ne montre aucun nombre, et ce code ne vaut plus');

  // Pour de bon. Sans réseau d'abord : rien ne se montre qui ne marcherait pas.
  leReseau.couper();
  await tel.click('[data-geste="unAutreCode"]');
  await titre(tel, 'Pas de réseau').waitFor({ timeout: 25_000 });
  leReseau.retablir();
  const code = await tel.locator('.grand-code[data-code]').getAttribute('data-code', { timeout: 25_000 });
  verifier(true, 'sans réseau, l’écran le dit, et montre un code dès qu’il revient');
  await taperLeCode(ordi, code);
  await ordi.locator('#nombre').waitFor({ timeout: 25_000 });
  await tel.locator('#nombre').waitFor();
  const [ici, la] = [await leNombre(tel), await leNombre(ordi)];
  verifier(/^\d\d \d\d$/.test(ici) && ici === la, `les deux écrans montrent le même nombre (${ici})`);
  verifier((await textes(tel.locator('main'))).join().includes('Un ordinateur demande à se relier Chrome sur Linux'), 'le téléphone dit quel appareil demande');
  await seTient(tel, '319-relier-le-oui', '« Relier », le nombre sur le téléphone');
  await capturer(ordi, '320-relier-le-nombre');
  // Un troisième appareil lit le même code, trop tard.
  const tard = await ouvrir('tard', TEL, {}, { url: `/index.html#l=${code}` });
  await titre(tard, 'Ce code a déjà servi').waitFor();
  verifier((await leNombre(tel)) === ici, 'un autre appareil lit le même code : il est pris, et le nombre ne change pas');
  await eteindre('tard');
  await tel.click('[data-geste="relier"]');
  await titre(tel, 'Moi').waitFor();
  await ordi.locator('.semaine').waitFor({ timeout: 20_000 });
  await jusqua(async () => (await stocke(ordi, 'ordi', 'classes')).length === 2, 'les deux classes');
  verifier(
    (await gardeDe('ordi', 'cles')) === lea.secrets() && (await laClasse('ordi', sio2)).acceptation === sio2.membres[0] && (await laClasse('ordi', soir)).fil === soir.fil,
    'elle dit oui : ses deux classes arrivent sur l’ordinateur',
  );
  const garde = await toutCeQuIlGarde(ordi);
  verifier(!garde.includes(phrase.texte()) && !/_(phrase|secours)\n/.test(garde), 'l’ordinateur n’a pas la phrase de secours');
  const enClair = JSON.stringify(relais.gardes);
  verifier(
    ![sio2.code, soir.code, code, 'Léa', 'Martin', 'BTS SIO', 'Atelier', lea.secrets(), lea.cle(), lea.boite()].some((mot) => enClair.includes(mot)) && !sousLeCode(code).some((m) => JSON.stringify(m).includes(lea.secrets())),
    'le relais n’a rien lu de tout ça, et qui aurait lu le code non plus',
  );
  verifier((await appareilsDe(tel)).join(' | ') === 'Ce téléphone signe ta présence | Un ordinateur Chrome sur Linux · depuis le mer. 18 nov. Retirer | Relier un autre appareil', '« Moi » montre l’ordinateur, et « Retirer »');
  await seTient(tel, '321-moi-ordinateur-relie', '« Moi », avec l’ordinateur relié');
  verifier(await agrandir(tel, '321b-moi-ordinateur-relie-200'), '« Moi », avec l’ordinateur relié : à 200 %, rien ne sort de l’écran');
  await tel.click('[data-geste="retour"]');
  await ordi.click('[data-geste="moi"]');
  const chezLOrdi = await texteDe(ordi);
  verifier(
    /Cet ordinateur relié le mer\. 18 nov\. Ton téléphone Chrome sur (Linux|Android) · signe ta présence/.test(chezLOrdi) && !/12 mots, à garder|Relier un autre/i.test(chezLOrdi) && (await ordi.locator('[data-geste="effacerIci"]').count()) === 1,
    '« Moi » sur l’ordinateur : il dit que le téléphone signe la présence, ne montre pas de phrase, et peut s’effacer',
  );
  await capturer(ordi, '322-moi-sur-l-ordinateur');
  await ordi.click('[data-geste="retour"]');

  // Ce qui arrive à Léa arrive aux deux. Ce qu'elle lit et écrit sur l'un, l'autre l'apprend.
  await unMessage('Pense à ton dossier de stage.');
  for (const nom of ['lea', 'ordi']) await jusqua(async () => (await laClasse(nom, sio2)).messages?.length === 1, `le message d'Awa chez ${nom}`);
  verifier((await laClasse('ordi', sio2)).messages[0].nouveau && (await laClasse('lea', sio2)).messages[0].nouveau, 'Awa écrit : les deux appareils ont son message');
  await lireLaConversation(ordi);
  await ordi.fill('#message', 'Il est presque fini.');
  await ordi.click('[data-geste="envoyerMessage"]');
  await jusqua(async () => (await laClasse('lea', sio2)).messages?.length === 2, 'sa réponse sur le téléphone');
  const surLeTelephone = (await laClasse('lea', sio2)).messages;
  verifier(surLeTelephone[1].texte === 'Il est presque fini.' && !surLeTelephone[0].nouveau, 'elle lit et répond sur l’ordinateur : le téléphone a sa réponse, et le message n’y est plus à lire');
  await tel.locator('.semaine').waitFor();
  verifier(!/Pense à ton dossier/.test(await texteDe(tel)), 'l’écran d’entrée du téléphone ne le propose plus');
  const dits = surSonFil().filter((m) => m.t === 'classe' && !m.entiere);
  verifier(dits.length === 1 && Object.keys(dits[0].la).join() === 'messages', 'seul ce qu’elle a fait est parti sur son fil, en une fois');
  await ordi.click('[data-geste="retour"]');
  await ordi.click('[data-geste="retour"]');

  // L'appel. L'ordinateur le voit, et ne signe pas.
  const appel = sio2.tenirLAppel(awa, '2026-11-18', 'matin', horloge(), []);
  publierSur(relais, coeur.etiquette_du_fil(sio2.fil), coeur.chiffrer_pour_le_fil(sio2.fil, appel.annonce(sio2.fil, horloge())));
  await titre(ordi, 'L’appel est ouvert').waitFor();
  await titre(tel, 'L’appel est ouvert').waitFor();
  verifier(
    (await tel.locator('[data-geste="signer"]').count()) === 1 && !(await ordi.locator('[data-geste="signer"]').count()) && /signe depuis ton téléphone/.test(await texteDe(ordi)),
    'l’appel s’ouvre : « Signer ma présence » n’est que sur le téléphone, et l’ordinateur le dit',
  );
  await capturer(ordi, '323-appel-vu-de-l-ordinateur');
  await tel.click('[data-geste="signer"]');
  for (const n of appel.qr(horloge()).code) await tel.click(`[data-geste="chiffre"][data-n="${n}"]`);
  // Son téléphone perd le réseau aussitôt : l'ordinateur reçoit le reçu d'Awa avant de savoir que Léa a signé.
  const presence = () => sous(boiteDe(awa)).map((e) => JSON.parse(awa.ouvrir(e.content))).find((l) => l.t === 'presence')?.presence;
  await jusqua(presence, 'sa présence, chez Awa');
  leReseau.couper();
  appel.recevoir(presence(), 'reseau', horloge());
  await ecrireA(lea, { t: 'recu', seance: appel.seance(), quand: horloge(), par: 'Awa Diallo' });
  await ordi.waitForTimeout(500);
  const avantLeMot = (await laClasse('ordi', sio2)).presences?.length ?? 0;
  leReseau.retablir();
  for (const page of [ordi, tel]) await page.locator('.reponse', { hasText: /Présence signée\s*9\sh\s1\d · reçue par Awa Diallo/ }).waitFor();
  verifier(!avantLeMot && appel.compte()[0] === 1, 'elle signe sur le téléphone : les deux écrans disent qu’Awa l’a reçue, même si l’ordinateur l’a su avant de voir la signature');

  // L'ordinateur éteint rattrape ce qu'elle a fait sans lui.
  await eteindre('ordi');
  await lireLaConversation(tel);
  await tel.fill('#message', 'Je te l’apporte demain.');
  await tel.click('[data-geste="envoyerMessage"]');
  await jusqua(() => surSonFil().some((m) => m.la?.messages?.some((x) => x.texte === 'Je te l’apporte demain.')), 'son message sur son fil');
  await tel.click('[data-geste="retour"]');
  await tel.click('[data-geste="retour"]');
  await rallumer('ordi');
  await jusqua(async () => (await laClasse('ordi', sio2)).messages.length === 3, 'le message écrit pendant qu’il était éteint');
  verifier(true, 'l’ordinateur se rallume : il apprend ce qu’elle a écrit sans lui');

  // Elle le retire, annule, puis recommence.
  await tel.click('[data-geste="moi"]');
  await tel.click('[data-geste="retirerAppareil"]');
  await seTient(tel, '324-retirer-annuler', '« Retirer », le temps d’annuler');
  await attendreEveille(6000);
  await tel.locator('.rangee', { hasText: /s’efface dans (1\d|2[0-4])\s?s/ }).waitFor();
  await tel.click('[data-geste="garderAppareil"]');
  await avancer(40_000);
  await tel.waitForTimeout(1500);
  verifier(!surSonFil().some((m) => m.t === 'retire') && (await laClasse('ordi', sio2)), '« Retirer », puis « Annuler » : rien ne part, l’ordinateur garde tout');
  await tel.click('[data-geste="retirerAppareil"]');
  await avancer(31_000);
  await titre(pages.ordi.page, 'Cet ordinateur n’est plus relié').waitFor({ timeout: 25_000 });
  await capturer(pages.ordi.page, '325-plus-relie');
  const restent = await toutCeQuIlGarde(pages.ordi.page);
  verifier(![lea.secrets(), sio2.code, 'Pense à ton dossier', '_fichiers', 'BTS SIO'].some((mot) => restent.includes(mot)) && !(await gardesDe('ordi', 'fichiers')).size, 'retiré, l’ordinateur s’efface : ni clé, ni classe, ni message');
  await pages.ordi.page.click('[data-geste="recommencer"]');
  await pages.ordi.page.locator('[data-geste="viser"]').waitFor();
  await jusqua(async () => !(await gardeDe('lea', 'appareils')), 'le téléphone, seul');
  verifier((await appareilsDe(tel)).join(' | ') === 'Ce téléphone signe ta présence | Relier un autre appareil', '« Moi » ne le montre plus');
  const avant = surSonFil().length;
  await tel.click('[data-geste="retour"]');
  await lireLaConversation(tel);
  await tel.fill('#message', 'À demain.');
  await tel.click('[data-geste="envoyerMessage"]');
  await avancer(5000);
  await tel.waitForTimeout(3000);
  verifier(surSonFil().length === avant && !(await gardeDe('lea', 'entre-appareils')), 'le partage est arrêté : plus rien ne part vers un autre appareil');
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await leReseau.fermer();
  await relais.fermer();
}
conclure();
