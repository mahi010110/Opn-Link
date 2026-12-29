// Un appel tenu par un formateur sur son téléphone et sur son ordinateur. Awa le lance sur le téléphone, puis relie
// l'ordinateur : la classe y arrive avec l'appel en cours. Ce que l'un compte, l'autre l'apprend, et un seul répond aux
// apprenants. Le téléphone s'endort dans une poche : l'ordinateur prend sa suite. Elle clôt sur l'un, annule sur
// l'autre, et la feuille ne part qu'une fois. Une lettre forgée ne change rien.
//
// Les coupures de réseau sont à part (appareils-coupures.mjs).
//
// npm run construire, puis npm run appareils-appel.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, pages, regler, registre, serveur, seTient, uneClasse } from './banc.mjs';
import { avancer, boiteDe, capturer, capturerLEchec, conclure, eteindre, jusqua, lancerLAppel, net, ouvrirUnAppareil, publierSur, rallumer, relier, reseau, stocke, texteDe, verifier } from './banc.mjs';

const MARDI = new Date('2026-11-17T09:05:00+01:00');
const ENTREE = MARDI.getTime() - 9 * 86_400_000;
regler(MARDI);
const relais = await lancerRelais(0, { horloge });
const [chezLeTelephone, chezLOrdinateur] = [await reseau(relais), await reseau(relais)];
const navigateur = await lancerLeNavigateur();

const phrase = new coeur.Phrase();
const awa = phrase.appareil();
const [julien, lea, yanis, ines, noah, karim] = Array.from({ length: 6 }, () => new coeur.Appareil());
const APPRENANTS = [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines], ['Noah', 'Petit', noah], ['Karim', 'Benali', karim]];
const sio2 = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], APPRENANTS, ENTREE);

const lettres = (a, t) =>
  relais.gardes
    .filter((e) => e.tags[0][1] === boiteDe(a))
    .map((e) => ({ ...JSON.parse(a.ouvrir(e.content)), jours: Math.round((e.tags[1][1] - e.created_at) / 86_400) }))
    .filter((l) => l.t === t);
/// Les prochains cours annoncés à la classe.
const prochains = () =>
  relais.gardes
    .filter((e) => e.tags[0][1] === coeur.etiquette_du_fil(sio2.fil))
    .map((e) => coeur.dechiffrer_du_fil(sio2.fil, e.content))
    .filter((texte) => texte.startsWith('opn-link·prochain'));
/// Ce que se disent les appareils d'Awa.
const LE_FIL = coeur.etiquette_du_fil(awa.fil());
const surSonFil = (t) =>
  relais.gardes
    .filter((e) => e.tags[0][1] === LE_FIL)
    .map((e) => ({ ...JSON.parse(coeur.dechiffrer_du_fil(awa.fil(), e.content)), jours: Math.round((e.tags[1][1] - e.created_at) / 86_400) }))
    .filter((m) => m.t === t);
const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify({ v: 1, ...lettre })));

const ouvrir = async (nom, options, liste, stockage) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), liste: { principaux: liste.urls, secours: [] }, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const garde = async (nom) => (await stocke(pages[nom].page, nom, 'appels'))?.[sio2.code];
const titre = (page, texte) => page.locator(':is(h1, h2)', { hasText: texte }).first();
/// L'appel tel que le tient un appareil d'Awa.
const lAppelDe = async (nom) => {
  const { journal, secret } = await garde(nom);
  return coeur.Appel.relire(journal, secret, awa);
};
const signe = async (a) => {
  const { journal, secret } = await garde('tel');
  const presence = a.signer_qr(coeur.Appel.relire(journal, secret, awa).qr(horloge()).texte, horloge());
  ecrireA(awa, { t: 'presence', presence });
  return presence;
};
const compte = (nom, combien) => titre(pages[nom].page, new RegExp(`^${combien} sur 5$`)).waitFor();
const lesDeuxComptent = (combien) => Promise.all(['tel', 'ordi'].map((nom) => compte(nom, combien)));
const rangeeDe = async (nom, qui) => net(await pages[nom].page.locator('.rangee', { hasText: qui }).first().innerText());
const signerSurLeSien = async (nom, qui) => {
  const { page } = pages[nom];
  await page.locator('.rangee', { hasText: qui }).first().click();
  await page.click('[data-geste="ici"]');
};

try {
  const tel = await ouvrir('tel', TEL, chezLeTelephone, {
    phrase: phrase.texte(),
    cles: awa.secrets(),
    moi: { prenom: 'Awa', nom: 'Diallo' },
    secours: { vue: ENTREE, arretee: ENTREE, notee: ENTREE },
    'derniere-classe': sio2.code,
    classes: [sio2.chezUnResponsable('chef')],
  });
  await lancerLAppel(tel);
  await compte('tel', 0);
  await signe(lea);
  await compte('tel', 1);
  await jusqua(() => lettres(lea, 'recu').length === 1, 'le reçu de Léa');
  verifier(!surSonFil('appel').length && !surSonFil('lignes').length, 'un seul appareil : l’appel ne se dit à personne d’autre');

  // Elle relie son ordinateur pendant l'appel.
  const ordi = await ouvrir('ordi', ORDI, chezLOrdinateur, {});
  await relier(tel, ordi);
  await ordi.click('[data-geste="voirLesNoms"]');
  await lesDeuxComptent(1);
  verifier((await rangeeDe('ordi', 'Léa Martin')).startsWith('Léa Martin 9:0'), 'l’ordinateur relié reçoit la classe, et l’appel en cours avec elle');
  verifier(surSonFil('appel').every((m) => m.jours === 2 && m.code === sio2.code), 'l’appel ne reste que deux jours sur les relais');

  // Chacun compte, et l'autre l'apprend.
  await signerSurLeSien('ordi', 'Yanis Haddad');
  await lesDeuxComptent(2);
  verifier(/^Yanis Haddad sur ton appareil 9:0\d$/.test(await rangeeDe('tel', 'Yanis Haddad')), 'Yanis signe sur l’ordinateur : le téléphone le compte');
  await signe(ines);
  await lesDeuxComptent(3);
  await ordi.waitForTimeout(6500);
  verifier(lettres(ines, 'recu').length === 1 && lettres(lea, 'recu').length === 1, 'Inès signe du sien : les deux la comptent, un seul lui répond');
  verifier((await Promise.all(['tel', 'ordi'].map((nom) => rangeeDe(nom, 'Inès Roux')))).every((ligne) => /^Inès Roux 9:0\d$/.test(ligne)), 'sur les deux, c’est sa signature qui est notée');
  await seTient(tel, '326-appel-sur-les-deux-telephone', 'l’appel sur le téléphone');
  await capturer(ordi, '327-appel-sur-les-deux-ordinateur');

  // Le téléphone dort.
  await eteindre('tel');
  await pages.ordi.page.locator('.rangee', { hasText: 'Yanis Haddad' }).first().click();
  await ordi.click('[data-geste="depart"]');
  const appel = await lAppelDe('ordi');
  const signee = noah.signer_qr(appel.qr(horloge()).texte, horloge());
  ecrireA(awa, { t: 'presence', presence: signee });
  await compte('ordi', 4);
  await jusqua(() => lettres(noah, 'recu').length === 1, 'le reçu de Noah');
  verifier(true, 'le téléphone dort : l’ordinateur compte Noah, et lui répond');
  // Le relais rend ce que se disent ses appareils après sa boîte : le téléphone lit la présence de Noah sans savoir
  // encore qu'elle est comptée.
  relais.lectureMs = (filtres) => (filtres.some((f) => f['#x']?.includes(LE_FIL)) ? 3000 : 0);
  await rallumer('tel');
  await pages.tel.page.click('[data-geste="voirLesNoms"]');
  await compte('tel', 4);
  relais.lectureMs = 0;
  verifier(/départ noté à 9:0\d/.test(await rangeeDe('tel', 'Yanis Haddad')), 'il se réveille : il sait qui a signé, et le départ noté sans lui');
  await pages.tel.page.waitForTimeout(6500);
  verifier(lettres(noah, 'recu').length === 1 && !lettres(noah, 'refus').length, 'il ne répond pas une seconde fois à Noah, et ne le refuse pas');

  // Une lettre forgée : tout le monde peut écrire dans sa boîte, et Julien connaît la forme d'une feuille.
  const [enTete, ouverture] = (await garde('tel')).journal.split('\n');
  const lance = Number(ouverture.split('\t')[1]);
  ecrireA(awa, { t: 'feuille', code: sio2.code, journal: [enTete, ouverture, `1\t${lance + 1000}\tici\t${karim.cle()}`].join('\n') });
  ecrireA(awa, { t: 'lignes', code: sio2.code, lance, lignes: [`1\t${lance + 1000}\tici\t${karim.cle()}`] });
  await pages.tel.page.waitForTimeout(1500);
  verifier((await lAppelDe('tel')).compte()[0] === 4 && (await lAppelDe('ordi')).compte()[0] === 4, 'une lettre forgée ne fait signer personne');

  // Clore sur l'un, annuler sur l'autre.
  await ordi.click('[data-geste="clore"]');
  for (const nom of ['tel', 'ordi']) await titre(pages[nom].page, 'Clos et signé').waitFor();
  verifier((await garde('tel')).journal === (await garde('ordi')).journal, 'close sur l’ordinateur, la feuille est la même sur les deux');
  await seTient(pages.tel.page, '328-clos-ailleurs', 'la clôture faite sur l’ordinateur, vue du téléphone');
  await pages.tel.page.click('[data-geste="annuler"]');
  await lesDeuxComptent(4);
  await avancer(40_000);
  await ordi.waitForTimeout(1500);
  verifier(!lettres(julien, 'feuille').length && !prochains().length, 'annulée sur le téléphone, elle se rouvre sur l’ordinateur : rien n’est parti, ni feuille ni prochain cours');

  // Pour de bon.
  await pages.tel.page.click('[data-geste="clore"]');
  await titre(ordi, 'Clos et signé').waitFor();
  await pages.ordi.contexte.clock.setSystemTime(horloge() + 36_000);
  await ordi.waitForTimeout(2500);
  verifier(!lettres(julien, 'feuille').length, 'l’horloge de l’ordinateur avance : il n’envoie pas la feuille à la place du téléphone');
  await avancer(36_000);
  await jusqua(() => lettres(julien, 'feuille').length, 'la feuille chez Julien');
  await jusqua(() => registre.depots.length, 'le dépôt au registre');
  for (const nom of ['tel', 'ordi']) await pages[nom].page.locator('[data-geste="voirLaFeuille"]').waitFor();
  await ordi.waitForTimeout(2500);
  verifier(lettres(julien, 'feuille').length === 1 && registre.depots.length === 1, 'close sur le téléphone : une seule feuille part, et une seule va au registre');
  const partie = coeur.Appel.relire(lettres(julien, 'feuille')[0].journal, undefined, julien);
  const signees = Object.fromEntries(partie.lignes().map((l) => [l.prenom, l.voie]));
  verifier(
    ['Léa', 'Inès', 'Noah'].every((prenom) => signees[prenom] === 'reseau') && signees['Yanis'] === 'ici' && !signees['Karim'],
    'elle porte les signatures reçues par l’un et par l’autre',
  );
  await ordi.click('[data-geste="voirLaFeuille"]');
  await ordi.getByText('Yanis Haddad').first().waitFor();
  verifier((await texteDe(ordi)).includes('Karim Benali'), 'la feuille s’ouvre aussi sur l’ordinateur');
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all([chezLeTelephone.fermer(), chezLOrdinateur.fermer()]);
  await relais.fermer();
}
conclure();
