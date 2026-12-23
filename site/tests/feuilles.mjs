// Les feuilles de présence, de bout en bout. Mardi matin, Awa clôt l'appel de sa classe. La feuille part
// à Julien et à Sandrine, du centre, et son empreinte va au registre public, qui la date dans l'heure.
// Chacun la garde en entier, avec ses preuves. Des feuilles et des preuves falsifiées arrivent. Huit
// semaines plus tard, les écrans de tous les jours l'oublient. Elle reste dix ans.
//
// Les classes se posent dans le stockage, déjà faites, et l'appel aussi : classe.mjs les joue. Le registre
// public est joué par le banc.
//
// npm run construire, puis npm run feuilles.

import { createHash } from 'node:crypto';
import { lancerRelais } from '../outils/relais.mjs';
import { TEL, adresses, coeur, horloge, lancerLeNavigateur, pages, promesse, regler, registre, serveur, uneClasse } from './banc.mjs';
import { avancer, boiteDe, capturerLEchec, classeDe, conclure, eteindre, gardesDe, jusqua, ouvrirUnAppareil, publierSur, rallumer, verifier } from './banc.mjs';

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;
const a = (quand) => new Date(`${quand}:00+01:00`).getTime();
regler(a('2026-11-17T09:12'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, lea, noah, yanis, ines, kevin] = Array.from({ length: 8 }, () => new coeur.Appareil());
const classe = uneClasse(
  'BTS SIO 2',
  [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien], ['Sandrine', 'Robert', sandrine, 'centre']],
  [['Léa', 'Martin', lea], ['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines]],
  a('2026-10-12T09:00'),
);
const { code, porte } = classe;
const INSCRITS = [['Léa', 'Martin', lea], ['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines]];
const laPorteDe = (chef, matin) => coeur.signer_porte(code, 'BTS SIO 2', 'Centre Exemple', matin, '13:30-17:00', [], [[chef], ...[awa, julien, sandrine].filter((x) => x !== chef).map((x) => [x])].map(([x]) => ['Un', 'Responsable', 'formateur', x.cle(), x.boite()].join('\t')).join('\n'), chef, horloge());

/// Un appel tenu par quelqu'un : qui signe, par quelle voie, et combien de minutes après l'ouverture.
const tenirLAppel = (par, date, demi, ouverture, presences) => {
  const debut = a(`${date}T${ouverture}`);
  const appel = coeur.Appel.ouvrir(code, date, demi, par, INSCRITS.map(([prenom, nom, x]) => [prenom, nom, x.cle(), x.boite()].join('\t')).join('\n'), debut);
  for (const [qui, voie, minutes] of presences) {
    const quand = debut + minutes * MINUTE;
    if (voie === 'ici') appel.signer_ici(qui.cle(), quand);
    else appel.recevoir(qui.signer_qr(appel.qr(quand).texte, quand), voie, quand + 1000);
  }
  return appel;
};
const unAppelClos = (...quoi) => {
  const appel = tenirLAppel(...quoi);
  appel.clore(a(`${quoi[1]}T${quoi[3]}`) + 12 * MINUTE);
  return appel;
};
const ouvrir = async (nom, cles, enPlus = {}, saClasse = {}) => {
  const role = nom === 'awa' ? 'chef' : 'adjoint';
  const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), cles: cles.secrets(), liste: LISTE, stockage: { classes: [{ ...classe.chezUnResponsable(role), ...saClasse }], ...enPlus } });
  page.setDefaultTimeout(15_000);
  return page;
};
const ecrireA = (cles, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);
const lettresDe = (cles, t, depuis = 0) =>
  relais.gardes
    .filter((e) => e.created_at * 1000 >= depuis && e.tags.some(([sorte, valeur]) => sorte === 'x' && valeur === boiteDe(cles)))
    .map((e) => JSON.parse(cles.ouvrir(e.content)))
    .filter((l) => l.t === t);

/// Les feuilles entières que garde un appareil, par « date demi clé ».
const entieres = async (nom) => new Map([...(await gardesDe(nom, 'feuilles'))].map(([cle, f]) => [cle.slice(code.length + 1), f]));
const laFeuille = async (nom, quand = '2026-11-17 matin', par = awa) => (await entieres(nom)).get(`${quand} ${par.cle()}`);
/// Ce qu'en disent les écrans de tous les jours.
const legere = async (nom, date = '2026-11-17') => (await classeDe(nom)).feuilles?.find((f) => f.date === date);
const blocs = (preuve) => [...coeur.lire_preuve(preuve).blocs];
const unePreuve = (empreinte, adresse) => {
  const depot = coeur.DepotAuRegistre.nouveau(empreinte);
  depot.ajouter(new Uint8Array(promesse(adresse)));
  return depot.preuve();
};

try {
  const appel = tenirLAppel(awa, '2026-11-17', 'matin', '09:00', [[lea, 'reseau', 2], [yanis, 'qr', 3], [ines, 'ici', 4]]);
  const telJulien = await ouvrir('julien', julien);
  const telAwa = await ouvrir('awa', awa, { appels: { [code]: { journal: appel.journal(), secret: appel.secret() } } });
  await telAwa.evaluate(() => {
    window.demandes = 0;
    navigator.storage.persist = async () => !!++window.demandes;
  });

  // Une clôture qui s'annule ne sort pas du téléphone d'Awa.
  await telAwa.click('[data-geste="clore"]');
  await telAwa.click('[data-geste="annuler"]');
  await telAwa.locator('[data-geste="clore"]').waitFor();
  await avancer(31_000);
  await telAwa.waitForTimeout(1200);
  verifier(!registre.depots.length && !lettresDe(julien, 'feuille').length && !(await entieres('awa')).size, 'une clôture annulée ne va ni aux autres responsables, ni au registre public');
  await telAwa.click('[data-geste="clore"]');
  await telAwa.locator('[data-geste="annuler"]').waitFor();
  await telAwa.waitForTimeout(1200);
  verifier(!registre.depots.length && !lettresDe(julien, 'feuille').length, 'pendant les trente secondes, la feuille attend');
  verifier((await telAwa.evaluate(() => window.demandes)) === 1, 'à la première clôture, l’app demande une fois au navigateur de ne rien effacer d’ici');

  // Les trente secondes passent. Le registre public ne répond pas : la feuille part quand même aux autres.
  registre.muet = true;
  await avancer(31_000);
  await jusqua(async () => (await laFeuille('julien'))?.longueur, 'la feuille chez Julien');
  const chezAwa = await laFeuille('awa');
  const chezJulien = await laFeuille('julien');
  verifier(
    chezAwa.journal === chezJulien.journal && chezJulien.presents[lea.cle()] === a('2026-11-17T09:02') + 1000 && chezJulien.absents.join() === noah.cle(),
    'trente secondes après, Julien garde la feuille entière : trois présences, et une absence',
  );
  await jusqua(() => registre.coupees, 'une demande au registre qui se tait');
  await telAwa.waitForTimeout(300);
  verifier(!(await laFeuille('awa')).preuves.length && !(await legere('awa')).deposee && (await classeDe('awa')).auRegistre.length === 1, 'le registre public ne répond pas : la feuille attend son tour chez Awa');

  // Pendant ce temps, des feuilles et des preuves qui ne sont pas les bonnes arrivent chez Julien.
  const direLaPreuve = (de, date, demi, longueur, preuve, aQui = julien) => ecrireA(aQui, { t: 'responsables', porte, passations: [], lettre: de.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'preuve', date, demi, longueur, preuve }), horloge()) });
  const pasClose = tenirLAppel(sandrine, '2026-11-16', 'matin', '09:00', [[lea, 'reseau', 2]]);
  const refaite = tenirLAppel(awa, '2026-11-17', 'matin', '09:00', [[lea, 'reseau', 2], [noah, 'ici', 3], [yanis, 'qr', 3], [ines, 'ici', 4]]);
  for (let n = 5; n < 10; n++) refaite.noter_retard(noah.cle(), a(`2026-11-17T09:0${n}`), a(`2026-11-17T09:0${n}`));
  refaite.clore(a('2026-11-17T09:12'));
  await ecrireA(julien, { t: 'feuille', journal: refaite.journal(), porte });
  await ecrireA(julien, { t: 'feuille', journal: unAppelClos(kevin, '2026-11-16', 'matin', '09:00', [[lea, 'reseau', 2]]).journal(), porte });
  await ecrireA(julien, { t: 'feuille', journal: pasClose.journal(), porte });
  await direLaPreuve(awa, '2026-11-17', 'matin', chezAwa.longueur, unePreuve('ab'.repeat(32), registre.adresse));
  await direLaPreuve(sandrine, '2026-11-17', 'matin', chezAwa.longueur, unePreuve(chezAwa.empreinte, registre.adresse));
  // Deux feuilles de Sandrine : l'une avec une porte illisible, l'autre avec celle de Kevin, qui n'est
  // pas de la classe. La preuve de la deuxième dit d'aller demander sa suite ailleurs.
  const [duMatin, deLApresMidi] = [unAppelClos(sandrine, '2026-11-13', 'matin', '09:00', [[noah, 'reseau', 5]]), unAppelClos(sandrine, '2026-11-13', 'apres-midi', '13:30', [[noah, 'reseau', 5]])];
  await ecrireA(julien, { t: 'feuille', journal: duMatin.journal(), porte: 'OPO1.illisible' });
  await ecrireA(julien, { t: 'feuille', journal: deLApresMidi.journal(), porte: laPorteDe(kevin, '9:00-12:30') });
  await direLaPreuve(sandrine, '2026-11-13', 'apres-midi', deLApresMidi.journal().split('\n').length - 1, unePreuve(deLApresMidi.empreinte(), 'https://ailleurs.exemple.fr'));
  await jusqua(async () => (await laFeuille('julien', '2026-11-13 apres-midi', sandrine))?.preuves.length, 'la dernière lettre, lue chez Julien');
  const ici = await entieres('julien');
  verifier(
    refaite.journal().split('\n').length > chezAwa.journal.split('\n').length && JSON.stringify(ici.get(`2026-11-17 matin ${awa.cle()}`)) === JSON.stringify(chezJulien),
    'une feuille close ne change plus : le même appel refait autrement ne compte pas, ni une preuve d’autre chose, ni celle d’un autre responsable',
  );
  verifier(ici.size === 3, 'la feuille de quelqu’un qui n’est pas responsable, et celle d’un appel encore ouvert, ne se gardent pas');
  verifier(['matin', 'apres-midi'].every((demi) => ici.get(`2026-11-13 ${demi} ${sandrine.cle()}`).porte === porte), 'une feuille arrive avec une porte illisible, ou celle d’un inconnu : la porte de l’appareil la remplace');

  // Le registre répond, mais lentement.
  registre.muet = false;
  registre.lent = 2500;
  await avancer(MINUTE + 1000);
  await jusqua(async () => (await laFeuille('julien')).preuves.length, 'la preuve chez Julien');
  registre.lent = 0;
  const [depot] = registre.depots;
  verifier(depot.empreinte.length === 64 && depot.empreinte !== chezAwa.empreinte && depot.empreinte !== createHash('sha256').update(Buffer.from(chezAwa.empreinte, 'hex')).digest('hex'), 'une minute plus tard, elle y va : 32 octets, qui ne sont pas l’empreinte de la feuille');
  const siens = Object.keys(depot.entetes).filter((e) => /^(cookie|referer|authorization|x-)/.test(e));
  verifier(!siens.length && !/opn|awa|classe/i.test(JSON.stringify(depot.entetes)), `la demande ne dit rien d’autre (${siens.join(', ') || 'aucun en-tête à nous'})`);
  const { preuves } = await laFeuille('awa');
  verifier(
    preuves.length === 1 && coeur.lire_preuve(preuves[0].texte).empreinte === chezAwa.empreinte && JSON.stringify((await laFeuille('julien')).preuves) === JSON.stringify(preuves) && (await legere('julien')).deposee === preuves[0].quand,
    'la preuve date la feuille, et Julien a la même',
  );
  verifier(registre.depots.length === 1, 'un registre lent : la feuille n’y va qu’une fois');

  // Sandrine ouvre son téléphone après les autres, quand les horaires de la classe ont changé. Le relais
  // rend le plus récent d'abord : la preuve avant la feuille. Une feuille de Julien, corrigée, a deux
  // preuves, une par version.
  const deJulien = unAppelClos(julien, '2026-11-12', 'matin', '09:00', [[lea, 'reseau', 2]]);
  const [version, longueur] = [deJulien.empreinte(), deJulien.journal().split('\n').length - 1];
  deJulien.corriger(noah.cle(), true, 'Signature oubliée', a('2026-11-12T09:30'));
  await ecrireA(sandrine, { t: 'feuille', journal: deJulien.journal(), porte });
  await direLaPreuve(julien, '2026-11-12', 'matin', longueur, unePreuve(version, registre.adresse), sandrine);
  await direLaPreuve(julien, '2026-11-12', 'matin', longueur + 1, unePreuve(deJulien.empreinte(), registre.adresse), sandrine);
  await ouvrir('sandrine', sandrine, {}, { porte: laPorteDe(awa, '8:30-12:00') });
  await jusqua(async () => (await laFeuille('sandrine'))?.preuves.length, 'la feuille et sa preuve chez Sandrine');
  await jusqua(async () => (await laFeuille('sandrine', '2026-11-12 matin', julien))?.preuves.length === 2, 'les deux preuves d’une feuille corrigée, chez Sandrine');
  verifier((await laFeuille('sandrine')).journal === chezAwa.journal && (await classeDe('sandrine')).porte !== porte && (await laFeuille('sandrine')).porte === porte, 'Sandrine ouvre l’app plus tard : elle a la feuille, sa preuve, et la porte du jour de l’appel');

  // La suite de la preuve, une fois l'empreinte dans un bloc. Chaque appareil la demande de son côté.
  const demandes = registre.demandes.length;
  await avancer(HEURE);
  await jusqua(() => registre.demandes.length >= demandes + 3, 'une demande de chaque appareil');
  await telAwa.waitForTimeout(500);
  verifier(!blocs((await laFeuille('awa')).preuves[0].texte).length, 'une heure après, le registre n’a pas encore le bloc : la preuve reste, incomplète');
  registre.bloc = 981_247;
  await avancer(HEURE);
  for (const nom of ['awa', 'julien', 'sandrine']) await jusqua(async () => blocs((await laFeuille(nom)).preuves[0].texte).length, `la preuve complète chez ${nom}`);
  await jusqua(async () => (await laFeuille('sandrine', '2026-11-12 matin', julien)).preuves.every((p) => blocs(p.texte).length), 'les deux preuves complètes de la feuille corrigée');
  verifier((await laFeuille('sandrine')).preuves[0].quand === preuves[0].quand && blocs((await laFeuille('sandrine')).preuves[0].texte)[0] === 981_247, 'l’heure d’après, chacun complète la sienne, qui mène au bloc');
  const finies = registre.demandes.length;
  await avancer(3 * HEURE);
  await telAwa.waitForTimeout(1200);
  verifier(registre.demandes.length === finies && !(await classeDe('awa')).auRegistre.length, 'une preuve complète ne se demande plus');

  // Huit semaines après, puis dix ans.
  const deposees = registre.depots.length;
  await avancer(57 * JOUR);
  const cinqMinutesAvant = horloge() - 5 * MINUTE;
  for (const nom of ['julien', 'awa']) {
    await eteindre(nom);
    await rallumer(nom);
  }
  for (const page of [telJulien, telAwa]) await page.locator('.menu').waitFor();
  await telAwa.waitForTimeout(1200);
  verifier(!(await legere('julien')) && (await laFeuille('julien')).journal === chezAwa.journal, 'huit semaines après, les écrans de tous les jours l’oublient, et la feuille entière reste');
  verifier(!lettresDe(julien, 'feuille', cinqMinutesAvant).length && registre.depots.length === deposees, 'chez Awa, dont le téléphone garde encore cet appel, elle ne repart pas');
  await eteindre('julien');
  regler(new Date('2036-11-16T10:00:00+01:00'));
  await rallumer('julien');
  await jusqua(async () => (await entieres('julien')).size === 1, 'les feuilles du 13, effacées');
  verifier(!!(await laFeuille('julien')), 'dix ans après, celles du vendredi s’effacent, celle du mardi tient encore un jour');
  verifier([...adresses].every((h) => h.startsWith('127.0.0.1')), `aucune requête ne quitte la machine, même vers l’adresse que donne une preuve (${[...adresses].filter((h) => !h.startsWith('127.0.0.1')).join(', ') || 'aucune'})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
