// « Présences », de bout en bout. Sandrine, du centre, ouvre l'onglet avant la première feuille, et il
// se remplit sous ses yeux. Elle ouvre une demi-journée où la classe était en deux groupes, exporte sans
// réseau, puis avec, passe d'un mois à l'autre, et exporte novembre. Awa clôt l'appel de ce matin et ouvre
// la feuille depuis son écran, pendant que le registre public la date.
//
// Les classes se posent dans le stockage, déjà faites, et les feuilles des autres jours arrivent en
// lettres : feuilles.mjs joue leur voyage.
//
// npm run construire, puis npm run presences.

import { lancerRelais } from '../outils/relais.mjs';
import { TEL, adresses, coeur, defilerJusqua, enregistre, gardesDe, horloge, lancerLeNavigateur, pages, regler, registre, serveur, servi, uneClasse } from './banc.mjs';
import { aLaClasse, agrandir, avancer, boiteDe, capturer, capturerLEchec, conclure, jusqua, ouvrirUnAppareil, pagesDuPdf, publierSur, seRecouvrent, texteDe, tropPetits, verifier } from './banc.mjs';

const HEURE = 3_600_000;
/// L'heure de Paris, l'été comme l'hiver.
const a = (quand) => new Date(`${quand}:00+0${quand >= '2026-03-29' && quand < '2026-10-25' ? 2 : 1}:00`).getTime();
regler(a('2026-11-17T09:12'));
const relais = await lancerRelais(0, { horloge });
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, lea, noah, yanis, ines, chloe, rayan, sarah, emma, nathan] = Array.from({ length: 12 }, () => new coeur.Appareil());
const CLASSE = [
  ['Léa', 'Martin', lea], ['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines], ['Chloé', 'Bernard', chloe],
  ['Rayan', 'Cherif', rayan], ['Sarah', 'Colin', sarah], ['Emma', 'Dubois', emma], ['Nathan', 'Faure', nathan],
];
const classe = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien], ['Sandrine', 'Robert', sandrine, 'centre']], CLASSE, a('2025-12-01T09:00'));
const { code, porte } = classe;
const saufNoah = CLASSE.map(([, , x]) => x).filter((x) => x !== noah);

/// Un appel clos douze minutes après son ouverture, ou vingt quand Julien le tient.
const unAppel = (par, date, demi, presences) => {
  const ouvert = a(`${date}T${demi === 'matin' ? '09:00' : '13:30'}`);
  const appel = classe.tenirLAppel(par, date, demi, ouvert, presences);
  appel.clore(ouvert + (par === julien ? 20 : 12) * 60_000);
  return appel;
};
const envoyerLaFeuille = async (appel, ...aQui) => {
  for (const cles of aQui) await publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, t: 'feuille', code, journal: appel.journal(), porte })), 30);
};
const ouvrir = async (nom, cles, enPlus = {}, saClasse = {}) => {
  const role = nom === 'awa' ? 'chef' : 'adjoint';
  const page = await ouvrirUnAppareil(navigateur, nom, TEL, {
    quand: new Date(horloge()),
    cles: cles.secrets(),
    liste: { principaux: [relais.url], secours: [] },
    stockage: { classes: [{ ...classe.chezUnResponsable(role), ...saClasse }], ...enPlus },
    // Le premier export se fait d'abord sans réseau.
    attendues: /WebSocket|net::ERR_FAILED/,
    avant: () => {
      window.demandes = 0;
      navigator.storage.persist = async () => !!++window.demandes;
      // Tout ce que la touche a dit.
      window.dits = [];
      new MutationObserver(() => window.dits.push(document.querySelector('#exporter')?.textContent)).observe(document, { subtree: true, childList: true });
    },
  });
  page.setDefaultTimeout(15_000);
  return page;
};
const auxPresences = async (page) => {
  await aLaClasse(page);
  await page.click('[data-onglet="presences"]');
};
const leMois = (page, nom) => page.locator('h2', { hasText: new RegExp(`^${nom}$`) }).waitFor();
/// Ce que chaque case dit à un lecteur d'écran.
const cases = (page) => page.$$eval('.case', (c) => c.map((x) => x.getAttribute('aria-label').replace(/\s+/g, ' ')));
const uneCase = (page, quand) => page.locator(`button.case[data-feuille="${quand}"]`);
const lignes = (page, titre) =>
  page.locator('.bloc', { has: page.locator('.etiquette', { hasText: new RegExp(`^${titre}$`) }) }).locator('.rangee').evaluateAll((r) => r.map((x) => [...x.querySelectorAll('b, .mono')].map((e) => e.textContent.replace(/\s+/g, ' ')).join(' : ')));
/// Ce que déplie une ligne : chaque fait, et ce qui l'accompagne.
const deplie = async (page, qui) => {
  await page.locator('[data-geste="deplier"]', { hasText: qui }).click();
  return page.locator('.depliee').evaluateAll((d) => d.map((x) => [...x.querySelectorAll('p')].map((p) => p.innerText.replace(/\s+/g, ' ')).join(' | ')));
};
/// Au doigt, rien n'est trop petit ni l'un sur l'autre, et à 200 % rien ne sort de l'écran.
const seTouche = async (page, nom, quoi, rouvrir) => {
  const [petits, ensemble] = [await tropPetits(page), await seRecouvrent(page)];
  await capturer(page, nom);
  verifier(!petits.length && !ensemble.length && (await agrandir(page, `${nom}-200`, rouvrir)), `${quoi} : des gestes de 44 pixels au moins, l’un à côté de l’autre (${[...petits, ...ensemble].join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);
};

try {
  const lundi = [
    unAppel(awa, '2026-11-16', 'matin', [[lea, 'reseau', 2], [yanis, 'qr', 3], [ines, 'ici', 4], [chloe, 'reseau', 5]]),
    unAppel(julien, '2026-11-16', 'matin', [[rayan, 'reseau', 1], [lea, 'reseau', 1], [sarah, 'reseau', 2], [emma, 'reseau', 3]]),
  ];

  // Sandrine ouvre « Présences » avant la première feuille.
  const telSandrine = await ouvrir('sandrine', sandrine, {}, { justifications: [{ cle: noah.cle(), date: '2026-11-16', demi: 'matin', seance: lundi[0].seance(), motif: 'maladie', quand: a('2026-11-16T18:00') }] });
  await auxPresences(telSandrine);
  await telSandrine.getByText('Pas encore de feuille.').waitFor();
  await capturer(telSandrine, '140-centre-presences-vide');
  verifier(!(await telSandrine.locator('.touche, .case').count()), 'sans feuille, « Présences » dit quand la première arrive, et ne propose pas d’export');
  await envoyerLaFeuille(lundi[0], sandrine);
  await uneCase(telSandrine, '2026-11-16 matin').getByText('4/9').waitFor();
  await envoyerLaFeuille(lundi[1], sandrine);
  await uneCase(telSandrine, '2026-11-16 matin').getByText('7/9').waitFor();
  verifier(true, 'les feuilles arrivent, l’onglet se remplit : deux groupes font une case, où chacun compte une fois');

  // Les autres feuilles de l'année.
  const autres = [
    unAppel(julien, '2026-11-16', 'apres-midi', saufNoah.slice(1).map((x, n) => [x, 'reseau', n + 1])),
    unAppel(awa, '2026-11-12', 'matin', CLASSE.map(([, , x], n) => [x, 'reseau', n + 1])),
    unAppel(julien, '2026-10-01', 'matin', saufNoah.map((x, n) => [x, 'reseau', n + 1])),
    unAppel(julien, '2026-06-15', 'matin', [[lea, 'reseau', 2]]),
    unAppel(julien, '2025-12-15', 'matin', [[lea, 'reseau', 2]]),
  ];
  for (const appel of autres) await envoyerLaFeuille(appel, sandrine);
  await jusqua(async () => (await gardesDe('sandrine', 'feuilles')).size === 7, 'les sept feuilles chez Sandrine');
  await telSandrine.click('[data-geste="retour"]');
  await auxPresences(telSandrine);
  await telSandrine.locator('#mois-avant').waitFor();
  const jours = (n) => ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'].map((j, i) => `${j} ${n + i}`);
  const semaine = (n, sinon, ...dites) => ['matin', 'après-midi'].flatMap((demi) => jours(n).map((j) => `${j}, ${demi} : ${dites.find(([quand]) => quand === `${j}, ${demi}`)?.[1] ?? sinon}`));
  verifier(
    JSON.stringify(await cases(telSandrine)) ===
      JSON.stringify([
        ...semaine(16, 'pas encore de feuille', ['lundi 16, matin', '7 présences sur 9'], ['lundi 16, après-midi', '7 présences sur 9']),
        ...semaine(9, 'pas de feuille', ['jeudi 12, matin', '9 présences sur 9']),
      ]),
    'novembre : une case par demi-journée, la semaine en cours d’abord, et les semaines sans feuille n’y sont pas',
  );
  verifier(/Novembre 2026 Octobre Cette semaine · 16 au 20 nov\..* 9 au 13 nov\..*Exporter novembre 4 feuilles, jusqu’au lun\. 16 nov\./i.test(await texteDe(telSandrine)), 'le mois, celui d’avant, et ce que l’export emporte');
  verifier((await telSandrine.evaluate(() => window.demandes)) === 1, 'l’app a demandé au navigateur de garder les feuilles en ouvrant, et ne le redemande pas à l’export');
  let enRangs;
  await seTouche(telSandrine, '141-centre-presences', '« Présences »', async () => {
    for (const onglet of ['membres', 'presences']) await telSandrine.click(`[data-onglet="${onglet}"]`);
    const semaines = telSandrine.locator('.semaine');
    await defilerJusqua(semaines.first());
    enRangs ??= await semaines.evaluateAll((s) => s.map((x) => x.matches('.en-rangs')).join());
  });
  verifier(enRangs === 'true,true' && !(await telSandrine.locator('.en-rangs').count()), 'avec ce texte-là, chaque semaine passe en rangs, un jour par ligne');

  // Lundi matin, la classe était en deux groupes. Léa a signé dans les deux.
  await uneCase(telSandrine, '2026-11-16 matin').click();
  const enTete = 'Feuille BTS SIO 2 7 présences, 2 absences lundi 16 novembre 2026, matin appels tenus par Awa Diallo et Julien Morel';
  verifier((await texteDe(telSandrine)).toLowerCase().startsWith(enTete.toLowerCase()), 'une case ouvre la demi-journée entière, avec qui a tenu chaque appel');
  verifier(
    JSON.stringify(await lignes(telSandrine, 'Absences')) === JSON.stringify(['Nathan Faure : pas justifiée', 'Noah Petit : justifiée']) &&
      JSON.stringify(await lignes(telSandrine, 'Présences')) ===
        JSON.stringify([
          'Chloé Bernard : 9 h 05 · sur son téléphone',
          'Rayan Cherif : 9 h 01 · sur son téléphone',
          'Sarah Colin : 9 h 02 · sur son téléphone',
          'Emma Dubois : 9 h 03 · sur son téléphone',
          'Yanis Haddad : 9 h 03 · QR montré, sans réseau',
          'Léa Martin : 9 h 01 · sur son téléphone',
          'Inès Roux : 9 h 04 · sur l’appareil du formateur',
        ]),
    'chacun y est une fois, par nom de famille : comment il a signé, et sa première signature quand il en a deux',
  );
  const { code: vu } = lundi[1].preuve_de(lea.cle());
  verifier(
    JSON.stringify(await deplie(telSandrine, 'Léa Martin')) ===
      JSON.stringify([
        `Signée à 9 h 01 min 00 s avec la clé de son téléphone | Code de l’appel : ${vu.slice(0, 3)} ${vu.slice(3)} affiché de 9 h 01 min 00 s à 9 h 01 min 10 s | Reçue à 9 h 01 min 01 s par Julien Morel, sur son appareil | Ligne 2 du journal de la feuille`,
      ]),
    'une présence se déplie : l’heure signée, le code que montrait la salle, qui l’a reçue et sa ligne dans le journal',
  );
  await capturer(telSandrine, '142-centre-feuille-depliee');
  verifier(JSON.stringify(await deplie(telSandrine, 'Inès Roux')) === JSON.stringify(['Signée à 9 h 04 min 00 s par Awa Diallo, sur son appareil | Ligne 3 du journal de la feuille']), 'une autre se déplie à sa place, et une signature sur l’appareil du formateur n’a pas de code');
  const bas = telSandrine.locator('.bloc').last();
  verifier(
    /^Les feuilles Close et signée à 9 h 12 par Awa Diallo, formateur Pas encore au registre public .* Close et signée à 9 h 20 par Julien Morel, formateur Pas encore/i.test((await bas.innerText()).replace(/\s+/g, ' ')) && !/maladie/i.test(await texteDe(telSandrine)),
    'dessous, chaque feuille : qui l’a close, et où elle en est au registre public. Le motif d’une absence n’y est pas',
  );
  await seTouche(telSandrine, '143-centre-feuille', 'une feuille');

  // Le premier export charge de quoi faire un PDF : il lui faut le réseau.
  servi.manque = /papier\/opn_papier/;
  await pages.sandrine.contexte.setOffline(true);
  await telSandrine.click('#exporter');
  await telSandrine.locator('.erreur').waitFor();
  await capturer(telSandrine, '144-centre-export-sans-reseau');
  verifier(/Pas de réseau pour faire ce PDF\. Réessaie quand il revient\./.test(await texteDe(telSandrine)) && (await telSandrine.locator('.touche:not(.attend)').count()) === 1, 'sans réseau, le premier export le dit, et la touche reste');
  await telSandrine.click('[data-geste="retour"]');
  await leMois(telSandrine, 'Novembre 2026');
  verifier(!(await telSandrine.locator('.erreur').count()), 'cette erreur ne suit pas dans l’onglet');
  servi.manque = undefined;
  await pages.sandrine.contexte.setOffline(false);
  await uneCase(telSandrine, '2026-11-16 matin').click();
  let combien = 0;
  telSandrine.on('download', () => combien++);
  await telSandrine.evaluate(() => (window.dits = []));
  const duLundi = await enregistre(telSandrine, '#exporter');
  verifier((await telSandrine.evaluate(() => window.dits)).some((t) => t === 'Je prépare le PDF…') && !(await telSandrine.locator('.erreur').count()), 'le réseau revient : la touche dit qu’elle prépare le PDF');
  const texte = await pagesDuPdf(duLundi.octets);
  verifier(
    duLundi.nom === 'Feuille de présence, lundi 16 novembre 2026, matin, BTS SIO 2.pdf' &&
      texte.length === 2 &&
      /Appel tenu par Awa Diallo.*Cherif Rayan Autre groupe appel tenu par Julien Morel.*Petit Noah Absence justifiée/.test(texte[0]) &&
      /Appel tenu par Julien Morel.*Bernard Chloé Autre groupe appel tenu par Awa Diallo/.test(texte[1]) &&
      !texte.some((t) => /maladie/i.test(t)),
    'le PDF a une page par groupe, l’absence justifiée sans son motif',
  );
  verifier(lundi.every((appel) => duLundi.octets.includes(Buffer.from(appel.journal()))) && !duLundi.octets.includes(Buffer.from(code)), 'il porte le journal de chaque appel, et pas le code de la classe');

  // D'un mois à l'autre : seuls ceux qui ont une feuille.
  await telSandrine.click('[data-geste="retour"]');
  await telSandrine.click('#mois-avant');
  await leMois(telSandrine, 'Octobre 2026');
  verifier(/Octobre 2026 Juin Novembre 28 sept\. au 2 oct\..*Exporter octobre 1 feuille/i.test(await texteDe(telSandrine)), 'octobre, d’un geste. Avant lui, juin : l’été n’a pas de feuille');
  verifier(
    JSON.stringify(await cases(telSandrine)) === JSON.stringify(['jeudi 1, matin : 8 présences sur 9', 'vendredi 2, matin : pas de feuille', 'jeudi 1, après-midi : pas de feuille', 'vendredi 2, après-midi : pas de feuille']),
    'd’une semaine à cheval sur deux mois, il ne montre que ses jours',
  );
  await telSandrine.click('#mois-avant');
  await leMois(telSandrine, 'Juin 2026');
  await telSandrine.locator('#mois-avant', { hasText: 'Décembre 2025' }).click();
  await leMois(telSandrine, 'Décembre 2025');
  verifier(!(await telSandrine.locator('#mois-avant').count()) && /Juin 2026/.test(await telSandrine.locator('#mois-apres').innerText()), 'une autre année le dit, et le premier mois n’en a pas avant lui');

  // Awa clôt l'appel de ce matin. Le registre public met du temps à répondre.
  registre.lent = 1500;
  const appel = classe.tenirLAppel(awa, '2026-11-17', 'matin', a('2026-11-17T09:00'), saufNoah.map((x, n) => [x, 'reseau', n + 1]));
  const telAwa = await ouvrir('awa', awa, { appels: { [code]: { journal: appel.journal(), secret: appel.secret() } } });
  await telAwa.click('[data-geste="clore"]');
  await telAwa.locator('[data-geste="annuler"]').waitFor();
  await telAwa.getByText('La feuille part au registre public dans').waitFor();
  verifier(!(await telAwa.locator('[data-geste="voirLaFeuille"]').count()), 'pendant les trente secondes, la clôture s’annule : la feuille ne se montre pas encore');
  await avancer(31_000);
  await telAwa.locator('[data-geste="voirLaFeuille"]').waitFor();
  await telAwa.getByText('La feuille n’est pas encore au registre public').waitFor();
  verifier(!(await telAwa.locator('[data-geste="annuler"]').count()), 'ensuite « Voir la feuille » prend sa place, et la ligne de faits ne dit pas trop tôt qu’elle est au registre');
  await telAwa.getByText(/Feuille déposée au registre public à 9\sh\s12/).waitFor();
  await seTouche(telAwa, '145-formateur-clos', 'l’appel clos');
  await telAwa.click('[data-geste="voirLaFeuille"]');
  await telAwa.getByText('Close et signée').waitFor();
  verifier(
    /8 présences, 1 absence mardi 17 novembre 2026, matin appel tenu par toi .*Close et signée à 9 h 12 par toi Déposée au registre public déposée le mar\. 17 nov\. à 9 h 12 · la preuve se complète/i.test(await texteDe(telAwa)),
    'Awa ouvre sa feuille d’un geste : elle vient d’aller au registre public',
  );
  registre.lent = 0;
  registre.bloc = 981_247;
  await avancer(HEURE);
  await telAwa.getByText('Datée au registre public').waitFor();
  verifier(/Reçue à 9 h 01 min 01 s par toi, sur ton appareil/.test((await deplie(telAwa, 'Léa Martin')).join()), 'une heure après, la feuille est datée : la page ouverte le dit, et la présence se déplie');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.getByText('Clos et signé').waitFor();
  verifier(true, '« Retour » ramène à l’appel clos');

  // La feuille de ce matin est arrivée chez Sandrine, qui regardait un autre mois.
  verifier(/Décembre 2025/.test(await telSandrine.locator('h2').innerText()) && (await gardesDe('sandrine', 'feuilles')).size === 8, 'une feuille arrive : le mois qu’on regarde ne change pas');
  for (const nom of ['Juin 2026', 'Octobre 2026', 'Novembre 2026']) {
    await telSandrine.click('#mois-apres');
    await leMois(telSandrine, nom);
  }
  combien = 0;
  const deuxFois = () => {
    const taper = () => document.querySelector('#exporter').click();
    taper();
    setTimeout(taper, 0);
  };
  const duMois = await enregistre(telSandrine, () => telSandrine.evaluate(deuxFois));
  const mois = await pagesDuPdf(duMois.octets);
  verifier(
    duMois.nom === 'Feuilles de présence, novembre 2026, BTS SIO 2.pdf' && mois.length === 6 && /^Présences de novembre 2026 .*Petit Noah P J A A 1 3 3 h 30/.test(mois[0]) && /Mardi 17 novembre 2026, matin/.test(mois[5]),
    'novembre en un fichier : le récapitulatif, puis une page par feuille, celle de ce matin comprise',
  );
  await telSandrine.waitForTimeout(500);
  verifier(combien === 1, 'deux gestes pendant qu’il se prépare ne font qu’un fichier');
  verifier([...adresses].every((h) => h.startsWith('127.0.0.1')), `aucune requête ne quitte la machine (${[...adresses].filter((h) => !h.startsWith('127.0.0.1')).join(', ') || 'aucune'})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
