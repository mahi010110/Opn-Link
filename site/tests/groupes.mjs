// Une classe en deux groupes, mardi matin : Awa et Julien font l'appel en même temps, chacun dans sa
// salle. Chaque présence arrive aux deux, et seul celui dont la salle montrait le code la compte. Karim
// est chez Awa, Yanis et Noah chez Julien, Léa nulle part. L'appel d'Awa se clôt le premier, et Julien
// clôt le sien sans réseau : aucun des deux n'a la feuille de l'autre à sa clôture.
//
// Les classes se posent dans le stockage, déjà faites : classe.mjs les joue.
//
// npm run construire, puis npm run groupes.

import { lancerRelais } from '../outils/relais.mjs';
import { TEL, adresses, coeur, horloge, lancerLeNavigateur, pages, regler, serveur, uneClasse } from './banc.mjs';
import { agrandir, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, eteindre, gardesDe, jusqua, ouvrirUnAppareil, publierSur, rallumer, reseau, stocke, verifier } from './banc.mjs';

const MINUTE = 60_000;
const a = (quand) => new Date(`${quand}:00+01:00`).getTime();
regler(a('2026-11-17T09:00'));
const relais = await lancerRelais(0, { horloge });
const [reseauDAwa, reseauDeJulien] = [await reseau(relais), await reseau(relais)];
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, karim, lea, yanis, noah] = Array.from({ length: 7 }, () => new coeur.Appareil());
const classe = uneClasse(
  'CAP Mécanique 1',
  [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien], ['Sandrine', 'Robert', sandrine, 'centre']],
  [['Karim', 'Benali', karim], ['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis], ['Noah', 'Petit', noah]],
  a('2026-11-02T09:00'),
);
const { code, membres } = classe;
const [deYanis, deLea] = [coeur.nouvelle_cle_de_tuteur(), coeur.nouvelle_cle_de_tuteur()];
const tuteurs = [[yanis, deYanis], [lea, deLea]].map(([cles, secret]) => ({ cle: cles.cle(), quand: a('2026-11-02T10:00'), secret, mail: 'm.garnier@garage-exemple.fr' }));

const responsable = async (nom, cles, options = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), cles: cles.secrets(), liste: LISTE, stockage: { classes: [{ ...classe.chezUnResponsable(nom === 'awa' ? 'chef' : 'adjoint'), tuteurs }] }, ...options });
  page.setDefaultTimeout(15_000);
  return page;
};
const apprenant = async (nom, cles, rang) => {
  const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), cles: cles.secrets(), liste: LISTE, stockage: { classes: [classe.chezUnApprenant(membres[rang])] } });
  page.setDefaultTimeout(15_000);
  return page;
};
/// Les six chiffres que montre la salle de ce formateur, d'après l'appel que garde son téléphone.
const chiffresDe = async (nom, cles) => {
  const { journal, secret } = (await stocke(pages[nom].page, nom, 'appels'))[code];
  return coeur.Appel.relire(journal, secret, cles).qr(await pages[nom].page.evaluate(() => Date.now())).code;
};
const taper = async (page, chiffres) => {
  for (const n of chiffres) await page.click(`[data-geste="chiffre"][data-n="${n}"]`);
};
const signer = async (page, chiffres) => {
  await page.click('[data-geste="signer"]');
  await taper(page, chiffres);
};
const lettresPour = (cles, t) =>
  relais.gardes
    .filter((e) => e.tags.some(([sorte, valeur]) => sorte === 'x' && valeur === boiteDe(cles)))
    .map((e) => JSON.parse(cles.ouvrir(e.content)))
    .filter((l) => l.t === t);
/// Ce que chaque texte dit au tuteur de cette demi-journée.
const auTuteur = (secret, quand = '2026-11-17 matin') => {
  const lien = coeur.lien_du_tuteur(secret);
  return relais.gardes
    .filter((e) => e.tags.some(([, valeur]) => valeur === coeur.etiquette_du_tuteur(lien)))
    .map((e) => coeur.lire_pour_le_tuteur(lien, e.content))
    .map((t) => t.cases.find((c) => c.startsWith(`${quand} `))?.split(' ')[2] ?? 'rien');
};
const sansEspaces = (texte) => texte.replace(/\s+/g, ' ').trim();
const aSuivre = async (page) => sansEspaces((await page.locator('.bloc', { hasText: 'À suivre' }).allInnerTexts()).join(' '));
const clore = async (page) => {
  await page.click('[data-geste="clore"]');
  await page.getByRole('heading', { name: 'Clos et signé' }).waitFor();
};

try {
  const telAwa = await responsable('awa', awa, { liste: { principaux: reseauDAwa.urls, secours: [] } });
  const telJulien = await responsable('julien', julien, { liste: { principaux: reseauDeJulien.urls, secours: [] } });
  const telSandrine = await responsable('sandrine', sandrine);
  const [telKarim, telLea, telYanis, telNoah] = [await apprenant('karim', karim, 0), await apprenant('lea', lea, 1), await apprenant('yanis', yanis, 2), await apprenant('noah', noah, 3)];
  for (const tel of [telAwa, telJulien]) {
    await tel.click('[data-geste="lancer"]');
    await tel.getByRole('heading', { name: '0 sur 4' }).waitFor();
  }
  await telKarim.getByText('Matin, 9 h à 12 h 30 · Awa Diallo et Julien Morel').waitFor();
  await capturer(telKarim, '160-apprenant-deux-appels');
  verifier((await telKarim.getByRole('heading', { name: 'L’appel est ouvert' }).count()) === 1, 'deux appels ouverts pour la même demi-journée : le téléphone nomme ceux qui les tiennent');

  // Le refus d'un formateur arrive avant le reçu de l'autre, ou après.
  await signer(telKarim, await chiffresDe('awa', awa));
  await signer(telYanis, await chiffresDe('julien', julien));
  for (const [tel, qui] of [[telKarim, 'Awa Diallo'], [telYanis, 'Julien Morel']]) await tel.getByText(new RegExp(`· reçue par ${qui}`)).waitFor();
  await jusqua(() => lettresPour(karim, 'refus').length === 1 && lettresPour(yanis, 'refus').length === 1, 'chacun refusé par l’appel de l’autre salle');
  await telKarim.waitForTimeout(500);
  verifier(
    (await telKarim.getByRole('heading', { name: 'Présence signée' }).count()) === 1 && (await telYanis.getByRole('heading', { name: 'Présence signée' }).count()) === 1 && (await telAwa.getByRole('heading', { name: '1 sur 4' }).count()) === 1 && (await telJulien.getByRole('heading', { name: '1 sur 4' }).count()) === 1,
    'chaque présence arrive aux deux : celui dont la salle montrait le code la compte, et le refus de l’autre ne s’affiche pas',
  );
  await eteindre('julien');
  await signer(telNoah, '000000');
  await jusqua(() => lettresPour(noah, 'refus').length === 1, 'le refus d’Awa');
  await telNoah.waitForTimeout(500);
  verifier((await telNoah.getByText('pas encore reçue par Awa Diallo ou Julien Morel').count()) === 1, 'un code refusé par Awa peut être celui de l’autre salle : l’erreur attend Julien');
  await telNoah.getByRole('heading', { name: 'Montre ce QR à Awa Diallo ou Julien Morel' }).waitFor();
  await capturer(telNoah, '163-apprenant-qr-deux-appels');
  verifier(await agrandir(telNoah, '163-apprenant-qr-deux-appels-200'), 'son QR nomme les deux, et ça tient à 200 %');
  await rallumer('julien');
  await telNoah.getByText('Ce code ne correspond pas. Regarde l’écran de la salle et retape les 6 chiffres.').waitFor();
  await capturer(telNoah, '164-apprenant-code-refuse-par-les-deux');
  verifier(await agrandir(telNoah, '164-apprenant-code-refuse-par-les-deux-200'), 'refusé par les deux, l’écran le dit, et ça tient à 200 %');
  const chiffres = await chiffresDe('julien', julien);
  await eteindre('julien');
  await taper(telNoah, chiffres);
  await jusqua(() => lettresPour(noah, 'refus').length === 3, 'le refus d’Awa');
  await telNoah.getByText('pas encore reçue par Awa Diallo ou Julien Morel').waitFor();
  await eteindre('noah');
  await rallumer('noah');
  await telNoah.getByText(/reçue|Ce code/).first().waitFor();
  await telNoah.waitForTimeout(500);
  const [sienne] = (await classeDe('noah')).presences;
  verifier((await telNoah.getByRole('heading', { name: 'Présence envoyée' }).count()) === 1 && sienne.refus.length === 1, 'rouvert, son téléphone relit les refus d’avant : ils ne visent pas sa nouvelle présence');
  await rallumer('julien');
  await telNoah.getByText(/· reçue par Julien Morel/).waitFor();
  verifier((await telNoah.getByRole('heading', { name: 'Présence signée' }).count()) === 1, 'et Julien la compte');

  // Awa clôt. Julien, qui n'a plus de réseau, fait encore l'appel : personne ne manque encore.
  reseauDeJulien.couper();
  await avancer(10 * MINUTE);
  const dejaDits = auTuteur(deLea).length;
  await clore(telAwa);
  await avancer(31_000);
  await telAwa.locator('[data-geste="voirLaFeuille"]').waitFor();
  await capturer(telAwa, '161-formateur-autre-groupe');
  verifier((await aSuivre(telAwa)).startsWith('À SUIVRE 3 absences à confirmer la feuille de Julien Morel n’est pas encore là Ta phrase de secours'), `chez Awa, les absences attendent la feuille de Julien, et rien ne propose de prévenir une entreprise (${await aSuivre(telAwa)})`);
  verifier(await agrandir(telAwa, '161-formateur-autre-groupe-200'), 'et ça tient à 200 %');
  await telLea.getByText('Matin, 9 h à 12 h 30 · Julien Morel').waitFor();
  verifier((await telLea.getByRole('heading', { name: 'L’appel est ouvert' }).count()) === 1 && (await telLea.locator('.case.maintenant').count()) === 1, 'chez Léa, l’appel d’Awa est clos et celui de Julien ouvert : elle peut encore signer');
  await jusqua(() => [deLea, deYanis].every((secret) => auTuteur(secret).length > dejaDits), 'ce que la feuille d’Awa dit aux tuteurs');
  verifier([...auTuteur(deLea), ...auTuteur(deYanis)].every((dit) => dit === 'rien'), `les tuteurs ne lisent pas une absence que l’autre groupe peut démentir (${[...auTuteur(deLea), ...auTuteur(deYanis)].join()})`);
  await telSandrine.click('[data-geste="messages"]');
  await telSandrine.fill('input', 'Yanis');
  await telSandrine.locator('.rangee', { hasText: 'Yanis Haddad' }).first().click();
  await telSandrine.locator('[data-geste="sesPresences"]').waitFor();
  verifier(/Cette semaine : aucune absence/.test(await telSandrine.locator('[data-geste="sesPresences"]').getAttribute('aria-label')), 'au centre non plus');

  // Julien clôt, toujours sans réseau : il attend la feuille d'Awa, comme elle attend la sienne.
  await avancer(10 * MINUTE);
  await clore(telJulien);
  await avancer(31_000);
  await telJulien.locator('[data-geste="voirLaFeuille"]').waitFor();
  verifier((await aSuivre(telJulien)).startsWith('À SUIVRE 2 absences à confirmer la feuille d’Awa Diallo n’est pas encore là Ta phrase de secours'), `chez Julien sans réseau, les absences attendent la feuille d’Awa (${await aSuivre(telJulien)})`);
  reseauDeJulien.retablir();
  await telLea.getByRole('heading', { name: 'Une absence' }).waitFor();
  verifier((await telLea.getByText(/Matin · appel clos à 9\sh\s2\d par Julien Morel/).count()) === 1, 'les deux appels clos, Léa lit une absence, et qui a clos le dernier');
  await telLea.click('[data-geste="presences"]');
  const sesAbsences = telLea.locator('b', { hasText: 'Absence mardi 17, matin' });
  await sesAbsences.first().waitFor();
  verifier((await sesAbsences.count()) === 1, 'deux appels, une seule absence à justifier');
  await telLea.click('[data-geste="retour"]');
  for (const tel of [telAwa, telJulien]) await tel.locator('.rangee', { hasText: 'Léa Martin' }).waitFor();
  await capturer(telAwa, '162-formateur-les-deux-feuilles');
  const suivre = { awa: await aSuivre(telAwa), julien: await aSuivre(telJulien) };
  verifier(
    Object.values(suivre).every((dit) => /Léa Martin une absence ce matin/.test(dit) && !/Karim|Yanis|Noah|à confirmer/.test(dit)),
    `la feuille de Julien arrivée, seule Léa manque, chez l’un comme chez l’autre (${suivre.awa} ; ${suivre.julien})`,
  );
  await jusqua(() => auTuteur(deLea).includes('absent') && auTuteur(deYanis).some((dit) => Number(dit)), 'les tuteurs l’apprennent');
  verifier(!auTuteur(deYanis).includes('absent'), `le tuteur de Yanis n’a jamais lu une absence (${auTuteur(deYanis).join()})`);
  verifier((await telKarim.locator('.case.faite').count()) === 1 && (await telYanis.locator('.case.faite').count()) === 1, 'chez Karim et Yanis, une présence, quel que soit l’appel clos le dernier');

  // L'après-midi, Julien ouvre son appel. Celui du matin, qu'un autre formateur a oublié de clore, ne le cache pas.
  await avancer(a('2026-11-17T13:30') - horloge());
  const oublie = coeur.Appel.ouvrir(code, '2026-11-17', 'matin', sandrine, '', a('2026-11-17T11:00'));
  await publierSur(relais, coeur.etiquette_du_fil(classe.fil), coeur.chiffrer_pour_le_fil(classe.fil, oublie.annonce(classe.fil, a('2026-11-17T11:00'))), 30);
  await telLea.getByText('Matin, 9 h à 12 h 30 · Sandrine Robert').waitFor();
  await telJulien.click('[data-geste="lancer"]');
  await telLea.getByText('Après-midi, 13 h 30 à 17 h · Julien Morel').waitFor();
  await signer(telLea, await chiffresDe('julien', julien));
  await telLea.getByText(/· reçue par Julien Morel/).waitFor();
  const chezLea = sansEspaces(await telLea.locator('main').innerText());
  verifier(/^Présence signée/.test(chezLea), `un appel du matin jamais clos ne cache pas celui de l’après-midi (${chezLea})`);

  // Awa clôt le sien, Julien oublie. Le lendemain, on ne l'attend plus.
  await telAwa.click('[data-geste="lancer"]');
  await clore(telAwa);
  await avancer(31_000);
  await telAwa.getByText('la feuille de Julien Morel n’est pas encore là').waitFor();
  // Le téléphone de Julien parle aussi au tuteur de Yanis pendant que son appel est ouvert : Awa vient de
  // corriger sa feuille du matin.
  const feuilleDAwa = `${code} 2026-11-17 matin ${awa.cle()}`;
  await jusqua(async () => (await classeDe('julien')).feuilles.some((f) => f.demi === 'apres-midi' && f.par === awa.cle()), 'la feuille d’Awa chez Julien');
  const duMatin = coeur.Appel.relire((await gardesDe('awa', 'feuilles')).get(feuilleDAwa).journal, undefined, awa);
  duMatin.corriger(yanis.cle(), false, undefined, undefined, 'Avec l’autre groupe', horloge());
  const dejaDitsAYanis = auTuteur(deYanis).length;
  await publierSur(relais, boiteDe(julien), coeur.sceller(julien.boite(), JSON.stringify({ v: 1, t: 'feuille', code, journal: duMatin.journal(), porte: classe.porte })), 30);
  await jusqua(() => auTuteur(deYanis).length > dejaDitsAYanis, 'ce que dit le téléphone de Julien au tuteur de Yanis');
  await avancer(a('2026-11-17T18:00') - horloge());
  await telAwa.waitForTimeout(1500);
  const leSoir = auTuteur(deYanis, '2026-11-17 apres-midi');
  await eteindre('awa');
  await avancer(a('2026-11-18T08:00') - horloge());
  await rallumer('awa');
  await telAwa.locator('[data-geste="lancer"]').waitFor();
  await jusqua(() => auTuteur(deYanis, '2026-11-17 apres-midi').includes('absent'), 'l’absence de l’après-midi chez le tuteur de Yanis');
  verifier(leSoir.length > 1 && leSoir.every((dit) => dit === 'rien'), `un appel que personne ne clôt retient les absences jusqu’au lendemain, pas plus (${leSoir.join()})`);
  const gardees = (await classeDe('awa')).annoncesAppel.map((x) => `${x.demi} ${x.par === julien.cle() ? 'Julien' : x.par === sandrine.cle() ? 'Sandrine' : 'Awa'}`);
  verifier(gardees.sort().join() === 'apres-midi Julien,matin Sandrine', `le lendemain, seules restent les annonces des appels dont la feuille n’est pas là (${gardees.join(', ') || 'aucune'})`);

  // Mercredi, les deux clôturent presque ensemble : quand Awa écrit aux tuteurs, la feuille de Julien
  // n'est pas encore là, et son téléphone à lui n'a rien pu dire non plus.
  await eteindre('julien');
  await avancer(a('2026-11-18T09:00') - horloge());
  const deJulien = classe.tenirLAppel(julien, '2026-11-18', 'matin', horloge(), []);
  await publierSur(relais, coeur.etiquette_du_fil(classe.fil), coeur.chiffrer_pour_le_fil(classe.fil, deJulien.annonce(classe.fil, horloge())), 30);
  await telAwa.click('[data-geste="lancer"]');
  const avantMercredi = auTuteur(deLea).length;
  await clore(telAwa);
  await avancer(31_000);
  await telAwa.getByText('la feuille de Julien Morel n’est pas encore là').waitFor();
  await jusqua(() => auTuteur(deLea).length > avantMercredi, 'ce que la feuille de mercredi dit au tuteur de Léa');
  const sansJulien = auTuteur(deLea, '2026-11-18 matin');
  deJulien.clore(horloge());
  await publierSur(relais, boiteDe(awa), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'feuille', code, journal: deJulien.journal(), porte: classe.porte })), 30);
  await jusqua(() => auTuteur(deLea, '2026-11-18 matin').includes('absent'), 'l’absence de mercredi chez le tuteur de Léa');
  verifier(sansJulien.every((dit) => dit === 'rien'), 'la feuille de l’autre groupe arrive après : Awa écrit de nouveau aux tuteurs');

  // L'après-midi, le téléphone d'Awa n'a plus de réseau quand Julien ouvre son appel. Au retour, sa boîte se
  // relit avant le fil, qui dit qu'une partie de la classe est chez Julien.
  await avancer(a('2026-11-18T13:30') - horloge());
  await telAwa.locator('[data-geste="lancer"]').waitFor();
  reseauDAwa.couper();
  const deLApresMidi = classe.tenirLAppel(julien, '2026-11-18', 'apres-midi', horloge(), [[lea, 'reseau', 1]]);
  const leFil = coeur.etiquette_du_fil(classe.fil);
  await publierSur(relais, leFil, coeur.chiffrer_pour_le_fil(classe.fil, deLApresMidi.annonce(classe.fil, horloge())), 30);
  await telAwa.click('[data-geste="lancer"]');
  await clore(telAwa);
  await avancer(31_000);
  relais.lectureMs = (filtres) => (filtres.some((f) => f['#x']?.includes(leFil)) ? 3000 : 0);
  const avantLeRetour = auTuteur(deLea).length;
  reseauDAwa.retablir();
  await jusqua(() => auTuteur(deLea).length > avantLeRetour, 'ce que la feuille de mercredi après-midi dit au tuteur de Léa');
  const auRetour = auTuteur(deLea, '2026-11-18 apres-midi');
  verifier(auRetour.every((dit) => dit === 'rien'), `rien ne part aux tuteurs avant que le fil soit lu : il dit que Julien fait encore l’appel (${auRetour.join()})`);

  const inconnues = [...adresses].filter((h) => !h.startsWith('127.0.0.1:'));
  verifier(!inconnues.length, `aucune requête ne quitte la machine (${inconnues.join(', ') || 'locales'})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await Promise.all([reseauDAwa.fermer(), reseauDeJulien.fermer()]);
  await relais.fermer();
  serveur.close();
}
conclure();
