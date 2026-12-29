// L'écran de la salle, avec un téléphone et un ordinateur reliés. D'où que l'appel soit lancé, l'ordinateur d'Awa montre
// le QR et son téléphone les noms, et chacun sait ce que fait l'autre. « Montrer à la salle », sur le téléphone, agit
// sur l'ordinateur. Celui de Sandrine est au bureau du centre : il garde ce qu'elle y fait.
//
// Avec un seul appareil, c'est salle.mjs.
//
// npm run construire, puis npm run appareils-salle.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, pages, regler, serveur, uneClasse } from './banc.mjs';
import { aLaClasse, avancer, boiteDe, capturer, capturerLEchec, conclure, deuxAppareils, eteindre, guetterLesNoms, jusqua, nomsALaSalle, ouvrirUnAppareil, publierSur, rallumer, stocke, texteDe, verifier } from './banc.mjs';

const HEURE = 3_600_000;
const LUNDI_9 = new Date('2026-11-16T09:00:00+01:00').getTime();
const LUNDI_14 = LUNDI_9 + 5 * HEURE;
const MARDI_9 = LUNDI_9 + 24 * HEURE;
regler(new Date(LUNDI_9 + 5 * 60_000));
const relais = await lancerRelais(0, { horloge });
const navigateur = await lancerLeNavigateur();
const [awa, sandrine, lea, yanis] = Array.from({ length: 4 }, () => new coeur.Appareil());
const APPRENANTS = [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis]];
const sio2 = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Sandrine', 'Robert', sandrine, 'centre']], APPRENANTS, LUNDI_9);
const sio1 = uneClasse('BTS SIO 1', [['Awa', 'Diallo', awa]], APPRENANTS, LUNDI_9);
const NOMS = ['Léa', 'Martin', 'Yanis', 'Haddad'];
const dAwa = deuxAppareils({ moi: { prenom: 'Awa', nom: 'Diallo' }, 'derniere-classe': sio2.code, classes: [sio2.chezUnResponsable('chef'), sio1.chezUnResponsable('chef')] }, LUNDI_9);
const deSandrine = deuxAppareils({ moi: { prenom: 'Sandrine', nom: 'Robert' }, 'derniere-classe': sio2.code, classes: [sio2.chezUnResponsable('adjoint')] }, LUNDI_9);

const ouvrir = async (nom, cles, options, stockage) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, {
    quand: new Date(horloge()),
    cles: cles.secrets(),
    liste: { principaux: [relais.url], secours: [] },
    stockage,
    avant: guetterLesNoms(NOMS),
  });
  page.setDefaultTimeout(12_000);
  return page;
};
const DIT = 'Ton ordinateur montre le QR à la salle';
const ilLeDit = (page) => page.getByText(DIT).first().waitFor();
const ilNeLeDitPlus = (page) => jusqua(async () => !(await page.getByText(DIT).count()), 'le téléphone ne dit plus que l’ordinateur montre le QR');
const nombre = (page, quoi) => page.locator(quoi).count();
const aLaSalle = (page, titre) => page.locator('.salle .barre-titre', { hasText: titre }).waitFor();
const auCours = (page) => page.locator('.onglets').waitFor();
const bouton = (page, mot) => page.locator('[data-geste="montrer"]', { hasText: mot }).waitFor();
const jusquA = (quand) => avancer(quand - horloge());
const signe = async (nom, code, cles, qui) => {
  const { journal, secret } = (await stocke(pages[nom].page, nom, 'appels'))[code];
  const presence = qui.signer_qr(coeur.Appel.relire(journal, secret, cles).qr(horloge()).texte, horloge());
  publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, t: 'presence', presence })));
};
const invite = async (tel) => {
  await aLaClasse(tel);
  await tel.click('[data-onglet="membres"]');
  await tel.click('[data-geste="inviter"]');
  await tel.locator('.qr[data-lien]').waitFor();
};

try {
  const [tel, ordi] = await Promise.all([ouvrir('tel', awa, TEL, dAwa.tel), ouvrir('ordi', awa, ORDI, dAwa.ordi)]);
  await auCours(ordi);
  await jusqua(() => relais.connexions.length >= 2, 'les deux appareils joignent le relais');

  // L'appel du matin, lancé du téléphone pendant qu'elle tape son nom à l'ordinateur.
  await ordi.click('[data-geste="moi"]');
  await ordi.click('[data-geste="corrigerNom"]');
  await ordi.fill('#nom', 'Diallo-S');
  await tel.click('.touche[data-geste="lancer"]');
  await aLaSalle(ordi, 'Appel · BTS SIO 2');
  await ilLeDit(tel);
  verifier(
    !(await nombre(tel, '[data-qr]')) && /Léa Martin/.test(await texteDe(tel)) && (await nombre(ordi, '.salle-qr[data-qr]')) === 1,
    'lancé du téléphone, l’appel s’affiche tout seul à l’ordinateur. Le téléphone passe aux noms, et dit qui montre le QR',
  );
  // Elle remet aussitôt le QR sur son téléphone : quelqu'un le vise.
  await tel.click('[data-geste="voirLeQr"]');
  await ordi.click('[data-geste="voirLesNoms"]');
  const saisi = await ordi.inputValue('#nom');
  await ilNeLeDitPlus(tel);
  await ordi.click('[data-geste="voirLeQr"]');
  await ilLeDit(tel);
  verifier((await nombre(tel, '[data-qr]')) === 1, 'elle remet le QR sur son téléphone : l’ordinateur qui le montre aussi ne l’en enlève pas');
  verifier(saisi === 'Diallo-S', '« Voir les noms », à l’ordinateur : elle y retrouve le nom qu’elle tapait');

  await tel.click('[data-geste="voirLesNoms"]');
  await capturer(tel, '343-telephone-et-ordinateur');
  await ordi.click('[data-geste="voirLesNoms"]');
  for (let n = 0; n < 2; n++) await ordi.click('main [data-geste="retour"], footer [data-geste="retour"]');
  await ilNeLeDitPlus(tel);
  await ordi.click('[data-geste="voirLeQr"]');
  await ilLeDit(tel);
  verifier(!(await nombre(tel, '[data-qr]')), 'l’ordinateur passe aux noms, puis revient au QR : le téléphone le dit à chaque fois, sans changer d’écran');

  await eteindre('ordi');
  await ilNeLeDitPlus(tel);
  await signe('tel', sio2.code, awa, lea);
  await tel.locator('h2', { hasText: '1 sur 2' }).waitFor();
  await rallumer('ordi');
  await ordi.locator('.salle-compte', { hasText: '1 sur 2' }).waitFor();
  await ilLeDit(tel);
  verifier(true, 'l’ordinateur se ferme : le téléphone ne dit plus qu’il montre le QR. Rouvert, il le montre de nouveau');

  await tel.click('[data-geste="clore"]');
  await ordi.getByText(/^Appel clos · /).waitFor();
  verifier((await nombre(ordi, '.salle-corps')) === 1 && (await texteDe(ordi)).includes('1 sur 2'), 'clos du téléphone, l’appel l’est à l’écran de la salle, qui garde l’heure et le compte');
  await ordi.click('[data-geste="voirLesNoms"]');
  await auCours(ordi);

  // « Montrer à la salle », du téléphone.
  await invite(tel);
  await tel.click('[data-geste="montrer"]');
  await aLaSalle(ordi, 'Rejoindre · BTS SIO 2');
  await bouton(tel, 'Arrêter de montrer');
  await ordi.click('[data-geste="retour"]');
  await bouton(tel, 'Montrer à la salle');
  verifier(true, '« Montrer à la salle », sur le téléphone, met le QR de la classe à l’ordinateur. On l’y ferme : le téléphone le sait');
  await tel.click('[data-geste="montrer"]');
  await aLaSalle(ordi, 'Rejoindre · BTS SIO 2');
  await tel.click('[data-geste="montrer"]');
  await auCours(ordi);
  await tel.click('[data-geste="montrer"]');
  await aLaSalle(ordi, 'Rejoindre · BTS SIO 2');
  await tel.click('[data-geste="retour"]');
  await auCours(ordi);
  verifier(true, '« Arrêter de montrer », ou quitter la page sur le téléphone, rend l’ordinateur au cours');

  // L'ordinateur est sur l'autre classe.
  await ordi.locator('.cote .rangee', { hasText: 'BTS SIO 1' }).click();
  await ordi.locator('.fen', { hasText: 'BTS SIO 1' }).first().waitFor();
  await tel.click('[data-geste="inviter"]');
  await tel.click('[data-geste="montrer"]');
  await aLaSalle(ordi, 'Rejoindre · BTS SIO 2');
  verifier(true, 'l’ordinateur montrait une autre classe : il passe à celle que le téléphone demande');
  await ordi.click('[data-geste="retour"]');
  await bouton(tel, 'Montrer à la salle');
  await ordi.locator('.cote .rangee', { hasText: 'BTS SIO 1' }).click();
  await ordi.click('[data-onglet="fil"]');
  await ordi.fill('#annonce', 'Le TP commence');
  await tel.click('[data-geste="montrer"]');
  await bouton(tel, 'Arrêter de montrer');
  await bouton(tel, 'Montrer à la salle');
  verifier((await ordi.inputValue('#annonce')) === 'Le TP commence' && !(await nombre(ordi, '.salle-corps')), 'on y écrit une annonce : il ne l’interrompt pas, et le téléphone apprend que rien ne se montre');
  await ordi.fill('#annonce', '');
  await ordi.locator('.cote .rangee', { hasText: 'BTS SIO 2' }).click();

  // L'ordinateur s'ouvre après la demande.
  await eteindre('ordi');
  await tel.click('[data-geste="montrer"]');
  await avancer(9 * 60_000);
  await rallumer('ordi');
  await aLaSalle(ordi, 'Rejoindre · BTS SIO 2');
  await eteindre('ordi');
  await bouton(tel, 'Montrer à la salle');
  await tel.click('[data-geste="montrer"]');
  await avancer(11 * 60_000);
  await rallumer('ordi');
  await auCours(ordi);
  await ordi.waitForTimeout(1500);
  verifier(!(await nombre(ordi, '.salle-corps')), 'ouvert quelques minutes après la demande, l’ordinateur montre ce que le téléphone attend. Après dix minutes, il ne le montre plus');
  await tel.click('[data-geste="retour"]');
  await tel.click('[data-geste="retour"]');

  // Léa écrit dans la boîte d'Awa ce que se disent ses appareils, et sous l'étiquette de leur fil sans en avoir la clé.
  const inscrits = APPRENANTS.map(([prenom, nom, a]) => [prenom, nom, a.cle(), a.boite()].join('\t')).join('\n');
  const faux = coeur.Appel.ouvrir(sio2.code, '2026-11-16', 'apres-midi', lea, inscrits, horloge());
  const dAutrui = [
    { t: 'montrer', code: sio2.code, quoi: 'rejoindre' },
    { t: 'appel', code: sio2.code, journal: faux.journal(), secret: faux.secret() },
    { t: 'classe', code: sio2.code, porte: sio2.porte },
  ].map((mot) => JSON.stringify({ v: 1, de: dAwa.tel.appareils.moi, quand: horloge(), ...mot }));
  for (const mot of dAutrui) {
    await publierSur(relais, boiteDe(awa), coeur.sceller(awa.boite(), mot));
    await publierSur(relais, coeur.etiquette_du_fil(awa.fil()), coeur.chiffrer_pour_le_fil(lea.fil(), mot));
  }
  const message = lea.ecrire_message(sio2.code, awa.cle(), undefined, 'Bonjour, je serai en retard.', horloge(), horloge());
  await publierSur(relais, boiteDe(awa), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'message', code: sio2.code, message })));
  await ordi.getByText(/Léa Martin/).first().waitFor();
  await ordi.waitForTimeout(1200);
  verifier(!(await nombre(ordi, '.salle-corps')) && !(await stocke(ordi, 'ordi', 'appels'))?.[sio2.code]?.journal.includes(lea.cle() + '\n'), 'un apprenant écrit à l’ordinateur de montrer quelque chose, ou un faux appel : il n’en tient pas compte');

  // L'après-midi, lancé du téléphone pendant que l'ordinateur est fermé.
  await jusquA(LUNDI_14);
  await eteindre('ordi');
  await tel.click('.touche[data-geste="lancer"]');
  await tel.locator('[data-qr]').waitFor();
  await avancer(60_000);
  await rallumer('ordi');
  await aLaSalle(ordi, 'Appel · BTS SIO 2');
  await ilLeDit(tel);
  verifier((await nombre(tel, '[data-qr]')) === 1, 'l’ordinateur n’arrive qu’une minute après : le téléphone garde le QR, que quelqu’un vise peut-être');
  await tel.click('[data-geste="clore"]');
  await tel.getByText('Clos et signé').first().waitFor();

  // Mardi : lancé de l'ordinateur, et oublié ouvert.
  await jusquA(MARDI_9);
  await auCours(ordi);
  await ordi.locator('.touche[data-geste="lancer"]').click();
  await ordi.locator('.salle-qr[data-qr]').waitFor();
  await ilLeDit(tel);
  verifier(!(await nombre(tel, '[data-qr]')), 'lancé de l’ordinateur, l’appel s’ouvre sur les noms au téléphone');
  for (const nom of ['tel', 'ordi']) await eteindre(nom);
  await jusquA(MARDI_9 + 24 * HEURE);
  for (const nom of ['tel', 'ordi']) await rallumer(nom);
  for (const page of [tel, ordi]) await page.locator('[data-geste="clore"]').first().waitFor();
  verifier(!(await nombre(ordi, '[data-qr]')) && !(await nombre(tel, '[data-qr]')), 'oublié la veille, il s’ouvre sur les noms des deux côtés');
  const vus = await Promise.all([tel, ordi].map(nomsALaSalle));
  for (const nom of ['tel', 'ordi']) await eteindre(nom);

  // Au centre, l'ordinateur de Sandrine est à son bureau.
  const [telSandrine, bureau] = await Promise.all([ouvrir('tel-sandrine', sandrine, TEL, deSandrine.tel), ouvrir('bureau', sandrine, ORDI, deSandrine.ordi)]);
  await bureau.locator('.cote').waitFor();
  const avant = await bureau.title();
  await aLaClasse(telSandrine);
  await telSandrine.click('[data-geste="faireLAppel"]');
  await telSandrine.click('.touche[data-geste="lancer"]');
  await telSandrine.locator('[data-qr]').waitFor();
  await jusqua(async () => (await stocke(bureau, 'bureau', 'appels'))?.[sio2.code], 'l’appel, à l’ordinateur de Sandrine');
  await bureau.waitForTimeout(1500);
  const auBureau = !(await nombre(bureau, '.salle-corps')) && (await bureau.title()) === avant;
  verifier(auBureau && (await nombre(telSandrine, '[data-qr]')) === 1, 'au centre, l’appel lancé du téléphone de Sandrine ne prend pas l’écran de son bureau : son téléphone garde le QR');
  await bureau.locator('.cote .rangee', { hasText: 'BTS SIO 2' }).click();
  await bureau.locator('.rangee', { hasText: 'Yanis Haddad' }).first().waitFor();
  verifier(!(await nombre(bureau, '.salle-corps, [data-qr]')), 'elle y ouvre la classe : l’ordinateur montre les noms, et pas le QR');
  vus.push(...(await Promise.all([telSandrine, bureau].map(nomsALaSalle))));
  verifier(!vus.some(Boolean), `à aucun moment un écran n’a montré à la fois ce que voit la salle et le nom d’un apprenant${vus.filter(Boolean).map((v) => ` (${v})`).join('')}`);
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await relais.fermer();
}
conclure();
