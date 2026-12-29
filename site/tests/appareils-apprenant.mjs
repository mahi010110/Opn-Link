// Léa, son téléphone et l'ordinateur de chez elle, qui suivait déjà une classe avec une autre clé. Il dit ce qui va
// s'effacer, elle renonce, puis le relie. Un mot de son téléphone se perd, et un message d'Awa arrive avant sa
// classe. Elle signe, répond, justifie et fait le point à l'ordinateur : son téléphone n'a plus rien à lui demander,
// et rien ne part deux fois. Elle laisse tomber une demande d'entrée. Elle perd son téléphone, et reprend sa place
// sur un neuf : l'ordinateur lui rend ce qui manque. Enfin, elle efface l'ordinateur depuis lui.
//
// appareils.mjs joue le code, le refus, l'appel et « Retirer ».
//
// npm run construire, puis npm run appareils-apprenant.

import { entropyToMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/french.js';

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, avancer, boiteDe, capturer, capturerLEchec, choisirUnFichier, coeur, conclure, enPdf, eteindre, gardesDe, horloge, jusqua, lancerLeNavigateur, lireEtSigner } from './banc.mjs';
import { net, ouvrirUnAppareil, pages, publierSur, rallumer, regler, reseau, saventPareil, seTient, serveur, stocke, surSonFil, texteDe, uneClasse, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T10:00:00+01:00');
const ENTREE = MERCREDI.getTime() - 9 * 86_400_000;
const QUESTIONS = ['nombre Candidatures envoyées', 'texte Avec qui'];
regler(MERCREDI);
const relais = await lancerRelais(0, { horloge });
const chez = { tel: await reseau(relais), ordi: await reseau(relais), neuf: await reseau(relais) };
const navigateur = await lancerLeNavigateur();

const phrase = new coeur.Phrase();
const MOTS = entropyToMnemonic(Buffer.from(phrase.texte(), 'base64url'), wordlist).normalize('NFC');
const lea = phrase.appareil();
const [awa, nadia, karim, dAvant] = Array.from({ length: 4 }, () => new coeur.Appareil());
const RESPONSABLES = [['Awa', 'Diallo', awa]];
const sio2 = uneClasse('BTS SIO 2', RESPONSABLES, [['Léa', 'Martin', lea]], ENTREE);
const mco = uneClasse('BTS MCO 1', [['Nadia', 'Colin', nadia]], [['Léa', 'Martin', lea]], ENTREE);
const cuisine = uneClasse('CAP Cuisine 1', [['Karim', 'Benali', karim]], [], ENTREE);
const soir = uneClasse('Atelier du soir', [['Nadia', 'Colin', nadia]], [['Léa', 'Martin', dAvant]], ENTREE);
const { code } = sio2;

/// Une année de messages, lus : la classe ne tient plus dans un mot du fil.
const LONG = 'Le dossier se rend au secrétariat, avec la convention signée et le carnet de suivi. '.repeat(4);
const lus = Array.from({ length: 160 }, (_, n) => ({ de: awa.cle(), pour: lea.cle(), quand: ENTREE + n * 60_000, arrivee: ENTREE + n * 60_000, texte: `${n + 1}. ${LONG}` }));
const mardi = { date: '2026-11-17', demi: 'matin' };
const chezLea = {
  ...sio2.chezUnApprenant(sio2.membres[0]),
  porte: sio2.signerLaPorte(RESPONSABLES, ENTREE + 1, [coeur.regler_la_recherche('alternance', 1, '2026-11-16', QUESTIONS)]),
  messages: lus,
  annoncesAppel: [{ ...mardi, seance: coeur.seance(code, mardi.date, mardi.demi), etat: 'clos', quand: MERCREDI.getTime() - 86_000_000, par: awa.cle() }],
};

const sous = (etiquette) => relais.gardes.filter((e) => e.tags[0][1] === etiquette);
const LE_FIL = coeur.etiquette_du_fil(lea.fil());
const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify({ v: 1, code, ...lettre })));
const surLeFilDeLaClasse = (texte) => publierSur(relais, coeur.etiquette_du_fil(sio2.fil), coeur.chiffrer_pour_le_fil(sio2.fil, texte));
/// Ce qu'a reçu Awa, sorte par sorte.
const lettresDAwa = () => sous(boiteDe(awa)).map((e) => JSON.parse(awa.ouvrir(e.content)));
const recues = (t) => lettresDAwa().filter((l) => l.t === t);
const deposer = async (nom, octets) => {
  const fichier = coeur.nouveau_fichier(nom, 'application/pdf', octets);
  for (const morceau of coeur.morceaux_du_fichier(fichier, octets)) await publierSur(relais, coeur.lire_fichier(fichier).etiquette, morceau, 30);
  return fichier;
};
const envoisDe = (fichier) => new Set(sous(coeur.lire_fichier(fichier).etiquette).map((e) => e.id)).size;

const ouvrir = async (nom, options, stockage) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), liste: { principaux: chez[nom].urls, secours: [] }, stockage });
  page.setDefaultTimeout(12_000);
  return page;
};
const gardeDe = (nom, cle) => pages[nom].page.evaluate((c) => JSON.parse(localStorage.getItem(c)), `opl_proto_${nom}_${cle}`);
const sesClasses = async (nom) => (await stocke(pages[nom].page, nom, 'classes')) ?? [];
const laClasse = async (nom, { code } = sio2) => (await sesClasses(nom)).find((c) => c.code === code);
const titre = (page, texte) => page.locator(':is(h1, h2)', { hasText: texte });
const appareilsDe = async (page) => (await page.locator('.bloc', { hasText: 'Mes appareils' }).locator('.rangee').allInnerTexts()).map(net);
/// Le téléphone montre un code, l'ordinateur l'ouvre par son lien, les deux montrent le nombre, et elle dit oui.
const relier = async (tel, ordi) => {
  await tel.click('[data-geste="relier"]');
  const lien = await tel.locator('.grand-code[data-code]').getAttribute('data-code');
  await ordi.evaluate((l) => (location.hash = `#l=${l}`), lien);
  await titre(ordi, 'Relier cet ordinateur').waitFor();
  return async () => {
    await ordi.click('.touche[data-geste="relier"]');
    await Promise.all([tel, ordi].map((page) => page.locator('#nombre').waitFor()));
    await tel.click('.touche[data-geste="relier"]');
    await titre(ordi, 'Cet ordinateur se relie').waitFor();
    await titre(tel, 'Moi').waitFor();
  };
};
/// L'écran d'entrée d'une de ses classes.
const aSaClasse = async (page, nom) => {
  await page.locator('[data-geste="mesClasses"]').first().click();
  await page.locator('[data-geste="choisir"]', { hasText: nom }).click();
};
const ecrire = async (page, a, texte) => {
  await page.click('[data-geste="messages"]');
  await page.locator('main .rangee', { hasText: a }).first().click();
  await page.fill('#message', texte);
  await page.click('[data-geste="envoyerMessage"]');
  await page.click('[data-geste="retour"]');
  await page.click('[data-geste="retour"]');
};

try {
  const pdf = await enPdf(navigateur, '<h1>Attestation</h1><p>Transport en panne le mardi 17 novembre.</p>');
  const reglement = await enPdf(navigateur, '<h1>Règlement intérieur</h1><p>Le centre ouvre à 8 heures.</p>');
  const nom = { prenom: 'Léa', nom: 'Martin' };
  const attente = { code: cuisine.code, role: 'apprenant', porte: cuisine.porte, demande: lea.demander_entree(cuisine.code, 'Léa', 'Martin', horloge()) };
  const tel = await ouvrir('tel', TEL, {
    phrase: phrase.texte(),
    cles: lea.secrets(),
    moi: nom,
    secours: { vue: ENTREE, notee: ENTREE, place: { id: '00112233445566aa', depuis: ENTREE } },
    'derniere-classe': code,
    classes: [chezLea, mco.chezUnApprenant(mco.membres[0]), attente],
  });
  await tel.locator('.semaine').waitFor();
  const ordi = await ouvrir('ordi', ORDI, { cles: dAvant.secrets(), moi: nom, secours: { vue: ENTREE, arretee: ENTREE, notee: ENTREE }, classes: [soir.chezUnApprenant(soir.membres[0])] });
  await ordi.locator('.semaine').waitFor();

  // L'ordinateur suit déjà une classe. Il dit qu'elle s'effacera, et elle revient en arrière.
  await tel.click('[data-geste="moi"]');
  await relier(tel, ordi);
  verifier(/Ce qu’il garde déjà s’efface : Atelier du soir\./.test(await texteDe(ordi)), 'l’ordinateur suit déjà une classe : il dit laquelle va s’effacer');
  await seTient(ordi, '334-relier-ce-qui-s-efface', '« Relier », ce qui va s’effacer', 32);
  await ordi.click('[data-geste="retour"]');
  await ordi.locator('.semaine').waitFor();
  await tel.click('[data-geste="retour"]');

  // Elle dit oui, puis annule à l'ordinateur.
  await (await relier(tel, ordi))();
  verifier((await appareilsDe(tel)).length === 3, 'elle dit oui : le téléphone montre l’ordinateur');
  verifier(/dans \d+\s?s · avec les classes de Léa Martin/.test(net(await texteDe(ordi))), 'trente secondes pour annuler, et l’écran dit de qui viennent les classes');
  await capturer(ordi, '335-relier-annuler');
  await avancer(20_000);
  await ordi.click('[data-geste="annuler"]');
  await ordi.locator('.semaine').waitFor();
  await jusqua(async () => !(await gardeDe('tel', 'appareils'))?.autres?.length, 'le téléphone, seul');
  await avancer(31_000);
  await ordi.waitForTimeout(500);
  verifier(
    (await gardeDe('ordi', 'cles')) === dAvant.secrets() && (await sesClasses('ordi')).map((c) => c.code).join() === soir.code && (await appareilsDe(tel)).length === 2,
    '« Annuler » : l’ordinateur garde sa classe et sa clé, et le téléphone ne le montre plus',
  );

  // Pour de bon. L'ordinateur perd son réseau avant de changer. Le téléphone dit ses classes pendant ce temps : les
  // relais perdent l'une d'elles, et Awa écrit après.
  await (await relier(tel, ordi))();
  chez.ordi.couper();
  await jusqua(() => surSonFil(relais, lea, 'classe').filter((m) => m.entiere).length === 3, 'ses trois classes, sur son fil');
  verifier(!!surSonFil(relais, lea, 'classe').find((m) => m.code === code).fichiers?.length, 'une année de messages ne tient pas dans un mot : la classe part dans un fichier');
  relais.gardes.splice(
    relais.gardes.findIndex((e) => e.tags[0][1] === LE_FIL && JSON.parse(coeur.dechiffrer_du_fil(lea.fil(), e.content)).code === mco.code),
    1,
  );
  await tel.click('[data-geste="retour"]');
  await aSaClasse(tel, 'BTS MCO 1');
  await ecrire(tel, 'Nadia Colin', 'Je serai là lundi.');
  await jusqua(() => surSonFil(relais, lea, 'classe').some((m) => m.code === mco.code), 'son message à Nadia, sur son fil');
  await aSaClasse(tel, 'BTS SIO 2');
  await ecrireA(lea, { t: 'message', message: awa.ecrire_message(code, lea.cle(), undefined, 'Pense à ton dossier de stage.', horloge(), horloge()) });
  await avancer(31_000);
  await titre(ordi, 'Tes classes arrivent').waitFor();
  verifier((await gardeDe('ordi', 'cles')) === lea.secrets() && !(await sesClasses('ordi')).length, 'trente secondes après, l’ordinateur a sa clé et plus rien de l’ancienne. Sans réseau, il dit que ses classes arrivent');
  chez.ordi.retablir();
  await ordi.locator('.semaine').waitFor({ timeout: 25_000 });
  await jusqua(async () => (await laClasse('ordi'))?.messages?.length === 161, 'tous ses messages');
  verifier((await laClasse('ordi')).messages.filter((m) => m.nouveau).map((m) => m.texte).join() === 'Pense à ton dossier de stage.', 'la classe arrive entière, avec le message d’Awa que l’ordinateur a lu avant elle');
  verifier(!(await laClasse('ordi', mco)), 'le mot qui disait l’autre classe s’est perdu : l’ordinateur ne l’a pas');
  await avancer(46_000);
  await jusqua(async () => (await laClasse('ordi', mco))?.messages?.length === 1, 'l’autre classe, redemandée');
  verifier(surSonFil(relais, lea, 'redemande').length === 1 && (await sesClasses('ordi')).length === 3, 'au bout de quarante-cinq secondes il la redemande, et le téléphone la redit, avec ce qu’elle y a écrit');

  // Un document à signer, une demande, une absence et le questionnaire. Elle fait tout à l'ordinateur.
  const vendredi = '2026-11-20';
  const leReglement = await deposer('reglement.pdf', reglement);
  const [envoi, id, demande] = Array.from({ length: 3 }, () => coeur.nouvel_identifiant());
  await surLeFilDeLaClasse(awa.envoyer_document(code, id, envoi, 'classe', 'a-signer', vendredi, 'Règlement intérieur', leReglement, horloge(), horloge()));
  await surLeFilDeLaClasse(awa.demander(code, demande, 'classe', vendredi, 'Attestation de responsabilité civile', undefined, horloge(), horloge()));
  for (const page of [tel, ordi]) await page.locator('[data-geste="ouvrirDemande"]').first().waitFor();
  await tel.locator('[data-geste="lireEtSigner"], [data-geste="ouvrirDocument"]').first().waitFor();
  await jusqua(async () => (await laClasse('ordi')).documents?.[0]?.arrive !== false && (await gardesDe('ordi', 'fichiers')).size, 'le règlement, à l’ordinateur');
  await capturer(ordi, '336-ordinateur-relie-ce-qui-attend');
  // Le relais garde les fichiers sans le dire, comme sur un réseau lent : ses appareils se parlent avant qu'ils soient
  // partis.
  const LETTRES = [boiteDe(awa), boiteDe(lea), LE_FIL];
  relais.tait = (e) => e.kind === 8571 && !LETTRES.includes(e.tags[0][1]);
  await ordi.locator('[data-geste="justifier"]').first().click();
  await ordi.check('input[value="transport"]');
  await choisirUnFichier(ordi, '[data-geste="joindre"]', 'panne.pdf', pdf);
  await ordi.locator('.fichier', { hasText: 'panne.pdf' }).waitFor();
  await ordi.click('.touche[data-geste="envoyer"]');
  await ordi.locator('.semaine').waitFor();
  await lireEtSigner(ordi);
  await ordi.locator('[data-geste="ouvrirDemande"]').first().click();
  await choisirUnFichier(ordi, '[data-geste="joindre"]', 'attestation-rc.pdf', pdf);
  await ordi.locator('.fichier', { hasText: 'attestation-rc.pdf' }).waitFor();
  await ordi.click('.touche[data-geste="envoyer"]');
  await ordi.locator('.semaine').waitFor();
  await ordi.locator('[data-geste="faireLePoint"]').first().click();
  await ordi.fill('#reponse-0', '4');
  await ordi.locator('.choix label', { hasText: 'Ça avance' }).click();
  await ordi.click('.touche[data-geste="envoyer"]');
  await ordi.locator('.semaine').waitFor();
  await jusqua(async () => (await laClasse('tel')).maRecherche?.points?.length === 1, 'son point, sur le téléphone');
  const DUS = ['justifier', 'lireEtSigner', 'ouvrirDemande', 'faireLePoint'].map((geste) => `[data-geste="${geste}"]`).join();
  await jusqua(async () => !(await tel.locator(DUS).count()), 'plus rien à faire, sur le téléphone');
  verifier(!(await ordi.locator(DUS).count()), 'elle justifie, signe, répond et fait le point à l’ordinateur : le téléphone n’a plus rien à lui demander');
  await saventPareil('tel', 'ordi', code);
  const SORTES = ['justification', 'signature', 'reponse', 'point'];
  const { justifications, demandesSuivies } = await laClasse('tel');
  const joints = [justifications[0].justificatif, demandesSuivies[0].reponse.fichier];
  await tel.click('[data-geste="presences"]');
  await tel.getByText('justificatif en cours d’envoi').waitFor();
  relais.tait = () => false;
  chez.ordi.couper();
  chez.ordi.retablir();
  await jusqua(async () => {
    const { justifications, demandesSuivies } = await laClasse('tel');
    return justifications[0].parti && demandesSuivies[0].reponse.publie;
  }, 'les deux fichiers partis, vus du téléphone');
  const empreintes = joints.map((texte) => coeur.lire_fichier(texte).empreinte);
  const ici = await gardesDe('tel', 'fichiers');
  await tel.getByText('justificatif envoyé').waitFor();
  verifier(!empreintes.some((e) => ici.has(e)), 'ses deux fichiers finissent de partir de l’ordinateur : le téléphone le dit, sans les télécharger');
  await tel.click('[data-geste="retour"]');
  await tel.click('[data-geste="documents"]');
  await tel.locator('main .rangee', { hasText: 'Attestation de responsabilité civile' }).click();
  await tel.click('#piece[data-geste="ouvrir"]');
  await tel.locator('#feuilles .feuille', { hasText: 'Transport en panne' }).waitFor();
  verifier((await gardesDe('tel', 'fichiers')).has(empreintes[1]), 'elle ouvre sa réponse sur le téléphone : le fichier arrive à ce moment-là');

  // Le téléphone se rouvre, avec ce fichier : rien ne part de nouveau.
  await tel.reload();
  await tel.locator('.semaine').waitFor();
  await tel.waitForTimeout(2500);
  const partis = [...SORTES.map((t) => recues(t).length), ...joints.map(envoisDe)].join();
  verifier(partis === '1,1,1,1,1,1', `le téléphone se rouvre : rien de ce qu’elle a fait à l’ordinateur ne part une seconde fois (${partis})`);

  // Elle laisse tomber sa demande d'entrer en cuisine.
  await aSaClasse(ordi, 'CAP Cuisine 1');
  await ordi.click('[data-geste="pasMaClasse"]');
  await jusqua(async () => (await sesClasses('tel')).length === 2, 'une classe de moins sur le téléphone');
  verifier((await sesClasses('ordi')).length === 2 && !(await laClasse('tel', cuisine)), '« Ce n’est pas ma classe » à l’ordinateur : elle quitte aussi le téléphone');

  // Son téléphone tombe à l'eau. Elle écrit à Awa de l'ordinateur, et les relais ont oublié ce que se disaient ses
  // appareils quand elle reprend sa place sur un téléphone neuf.
  await avancer(5 * 60_000);
  const coffre = phrase.coffre();
  const laCopie = () => relais.gardes.find((e) => e.kind === 30078 && e.pubkey === coffre.auteur() && e.tags[0][1] === coffre.etiquette('moi'));
  await jusqua(() => laCopie() && tel.evaluate((c) => !JSON.parse(localStorage.getItem(c)).sansCopie, 'opl_proto_tel_secours'), 'sa copie');
  await tel.waitForTimeout(2500);
  await eteindre('tel');
  await aSaClasse(ordi, 'BTS SIO 2');
  await ecrire(ordi, 'Awa Diallo', 'Mon téléphone est tombé à l’eau.');
  await jusqua(() => surSonFil(relais, lea, 'classe').some((m) => m.la?.messages?.some((x) => /tombé à l’eau/.test(x.texte))), 'son message, sur son fil');
  for (const e of sous(LE_FIL)) relais.gardes.splice(relais.gardes.indexOf(e), 1);
  const neuf = await ouvrir('neuf', TEL, {});
  await neuf.click('[data-geste="secours"]');
  await neuf.fill('#mots', MOTS);
  await neuf.click('#chercher');
  await titre(neuf, 'Léa Martin').waitFor();
  await neuf.click('.touche[data-geste="reprendre"]');
  await titre(neuf, 'Ta place revient sur ce téléphone').waitFor();
  await avancer(31_000);
  await neuf.locator('.semaine').waitFor();
  await jusqua(async () => (await laClasse('neuf'))?.messages?.some((m) => /tombé à l’eau/.test(m.texte)), 'ce que seul l’ordinateur savait encore');
  verifier(surSonFil(relais, lea, 'principal').length === 1 && surSonFil(relais, lea, 'redemande').length === 1, 'elle reprend sa place sur un téléphone neuf : l’ordinateur lui rend ce que la copie n’avait pas');
  await neuf.click('[data-geste="moi"]');
  await ordi.click('[data-geste="moi"]');
  verifier((await appareilsDe(neuf)).some((l) => l.startsWith('Un ordinateur')) && (await gardeDe('ordi', 'appareils')).autres[0].id === (await gardeDe('neuf', 'appareils')).moi, 'l’ordinateur reste relié, au téléphone neuf');
  await rallumer('tel');
  await titre(tel, 'Ta place est sur un autre appareil').waitFor();
  verifier(true, 'l’ancien téléphone, séché, n’a plus la place');
  await eteindre('tel');

  // L'ordinateur s'efface depuis lui.
  await ordi.click('[data-geste="effacerIci"]');
  await titre(ordi, 'Tout s’efface').waitFor();
  await seTient(ordi, '337-effacer-cet-ordinateur', '« Effacer cet ordinateur », le temps d’annuler', 32);
  await ordi.click('[data-geste="annuler"]');
  await ordi.locator('.semaine').waitFor();
  await avancer(31_000);
  await ordi.waitForTimeout(1500);
  verifier((await sesClasses('ordi')).length === 2 && (await appareilsDe(neuf)).some((l) => l.startsWith('Un ordinateur')), '« Annuler » : l’ordinateur garde tout, et reste relié');
  await ordi.click('[data-geste="moi"]');
  await ordi.click('[data-geste="effacerIci"]');
  await avancer(31_000);
  await ordi.locator('[data-geste="viser"]').waitFor();
  await jusqua(async () => !(await appareilsDe(neuf)).some((l) => l.startsWith('Un ordinateur')), 'le téléphone, seul');
  const restent = await ordi.evaluate(() => Object.entries(localStorage).flat().join('\n'));
  verifier(![lea.secrets(), code, 'BTS SIO'].some((mot) => restent.includes(mot)) && !(await gardesDe('ordi', 'fichiers')).size, 'il s’efface : ni clé, ni classe, ni fichier, et le téléphone ne le montre plus');
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all(Object.values(chez).map((r) => r.fermer()));
  await relais.fermer();
}
conclure();
