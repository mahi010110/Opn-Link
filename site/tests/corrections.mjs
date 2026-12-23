// Corriger une feuille close, de bout en bout. Mardi matin, Awa a clos l'appel à 9 h 12. Karim arrive à
// 9 h 35 : elle corrige sa feuille. Karim, Sandrine, du centre, et Michel, le tuteur de Karim, le voient
// chacun chez soi, et Michel n'apprend ni l'heure ni le pourquoi. Elle corrige aussi une signature faite
// par erreur, une autre qui n'est jamais arrivée, un départ, la feuille d'un jour où la classe était en
// deux groupes, et une feuille plus vieille que ce que montrent les téléphones.
//
// Les classes se posent dans le stockage, déjà faites, et l'appel aussi : classe.mjs les joue.
//
// npm run construire, puis npm run corrections.

import { lancerRelais } from '../outils/relais.mjs';
import { TEL, adresses, coeur, horloge, lancerLeNavigateur, pages, regler, registre, serveur, uneClasse } from './banc.mjs';
import { agrandir, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, eteindre, gardesDe, jusqua, ouvrirUnAppareil, publierSur, rallumer, seRecouvrent, texteDe, tropPetits, verifier } from './banc.mjs';

const MINUTE = 60_000;
/// L'heure de Paris, l'été comme l'hiver.
const a = (quand) => new Date(`${quand}:00+0${quand < '2026-10-25' ? 2 : 1}:00`).getTime();
regler(a('2026-11-17T09:40'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, karim, lea, yanis, noah] = Array.from({ length: 7 }, () => new coeur.Appareil());
const classe = uneClasse(
  'CAP Mécanique 1',
  [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien], ['Sandrine', 'Robert', sandrine, 'centre']],
  [['Karim', 'Benali', karim], ['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis], ['Noah', 'Petit', noah]],
  a('2026-09-01T09:00'),
);
const { code, porte, membres } = classe;
const secretDuTuteur = coeur.nouvelle_cle_de_tuteur();
const lienDuTuteur = coeur.lien_du_tuteur(secretDuTuteur);
const deMichel = { tuteurs: [{ cle: karim.cle(), quand: a('2026-09-02T10:00'), secret: secretDuTuteur, mail: 'm.garnier@garage-exemple.fr' }] };

const unAppel = (par, date, presences, apres = 12) => {
  const appel = classe.tenirLAppel(par, date, 'matin', a(`${date}T09:00`), presences);
  appel.clore(a(`${date}T09:00`) + apres * MINUTE);
  return appel;
};
// Le 15 septembre est plus vieux que huit semaines. Hier, la classe était en deux groupes, et Karim a
// signé dans les deux.
const septembre = unAppel(awa, '2026-09-15', [[lea, 'reseau', 1]]);
const lundi = [unAppel(awa, '2026-11-16', [[karim, 'reseau', 2], [lea, 'reseau', 3]]), unAppel(julien, '2026-11-16', [[karim, 'reseau', 5], [yanis, 'reseau', 6]], 20)];
// Ce matin, Awa note le retard de Léa. La signature de Noah ne lui arrive pas.
const A_9H02 = a('2026-11-17T09:02');
const RETARD_DE_LEA = a('2026-11-17T09:05') + 37_000;
const mardi = classe.tenirLAppel(awa, '2026-11-17', 'matin', a('2026-11-17T09:00'), []);
const signer = (cles) => cles.signer_qr(mardi.qr(A_9H02).texte, A_9H02);
const signees = { yanis: signer(yanis), noah: signer(noah) };
mardi.recevoir(signees.yanis, 'reseau', A_9H02 + 1000);
mardi.noter_retard(lea.cle(), RETARD_DE_LEA, RETARD_DE_LEA);
mardi.recevoir(lea.signer_qr(mardi.qr(RETARD_DE_LEA + MINUTE).texte, RETARD_DE_LEA + MINUTE), 'reseau', RETARD_DE_LEA + MINUTE);
mardi.clore(a('2026-11-17T09:12'));

const responsable = async (nom, cles, enPlus = {}) => {
  const role = nom === 'awa' ? 'chef' : 'adjoint';
  const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), cles: cles.secrets(), liste: LISTE, stockage: { classes: [{ ...classe.chezUnResponsable(role), ...deMichel }], ...enPlus } });
  page.setDefaultTimeout(15_000);
  return page;
};
/// Le téléphone d'un apprenant après l'appel de ce matin, avec la présence qu'il y a signée, et son reçu.
const apprenant = async (nom, cles, rang, recu) => {
  const seance = mardi.seance();
  const [date, demi] = ['2026-11-17', 'matin'];
  const presences = signees[nom] ? [{ seance, date, demi, presence: signees[nom], signee: A_9H02, recu }] : [];
  const annoncesAppel = [{ seance, date, demi, etat: 'clos', quand: a('2026-11-17T09:12'), par: awa.cle() }];
  const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), cles: cles.secrets(), liste: LISTE, stockage: { classes: [{ ...classe.chezUnApprenant(membres[rang]), presences, annoncesAppel }] } });
  page.setDefaultTimeout(15_000);
  return page;
};
const ecrireA = (cles, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);
const lettresDe = (cles, t) =>
  relais.gardes
    .filter((e) => e.tags.some(([sorte, valeur]) => sorte === 'x' && valeur === boiteDe(cles)))
    .map((e) => JSON.parse(cles.ouvrir(e.content)))
    .filter((l) => l.t === t);
/// Les corrections écrites à un apprenant, la plus ancienne d'abord.
const corrigeesPour = (cles) => lettresDe(cles, 'correction').map((l) => coeur.lire_entre_responsables(code, l.lettre, [awa.cle()])).sort((x, y) => x.quand - y.quand).map((l) => JSON.parse(l.contenu));
/// Tout ce que les responsables ont dit à Michel : chaque texte, déchiffré.
const chezMichel = () => relais.gardes.filter((e) => e.tags.some(([, valeur]) => valeur === coeur.etiquette_du_tuteur(lienDuTuteur))).map((e) => coeur.lire_pour_le_tuteur(lienDuTuteur, e.content));
const auTuteur = (quand) => chezMichel().flatMap((t) => t.cases.filter((c) => c.startsWith(quand)));
const laFeuille = async (nom, quand = '2026-11-17 matin', par = awa) => (await gardesDe(nom, 'feuilles')).get(`${code} ${quand} ${par.cle()}`);

const sansEspaces = (texte) => texte.replace(/\s+/g, ' ').trim();
const ligneDe = (page, qui) => page.locator('.rangee', { has: page.locator('b', { hasText: qui }) });
const dit = async (page, qui) => sansEspaces(await ligneDe(page, qui).locator('.mono').innerText());
const deplier = async (page, qui) => {
  if ((await ligneDe(page, qui).getAttribute('aria-expanded')) !== 'true') await ligneDe(page, qui).click();
  return sansEspaces(await page.locator('.depliee').innerText());
};
const ouvrirLaCorrection = async (page, qui) => {
  await deplier(page, qui);
  await page.click('[data-geste="corrigerLaFeuille"]');
  await page.locator('#motif').waitFor();
};
const remplir = async (page, champs) => {
  for (const [id, texte] of Object.entries(champs)) await page.fill(`#${id}`, texte);
};
const apercu = async (page) => sansEspaces(await page.locator('#apercu').innerText());
/// Valide, et rend les erreurs : sous quel champ, et ce qu'elles disent.
const valider = async (page) => {
  await page.click('[data-geste="valider"]');
  return page.locator('input[aria-describedby]').evaluateAll((c) => c.map((x) => `${x.id} : ${document.getElementById(x.getAttribute('aria-describedby')).textContent.replace(/\s+/g, ' ').trim()}`));
};
const onglet = async (page) => {
  await page.click('[data-geste="classe"]');
  await page.click('[data-onglet="presences"]');
};
const seTouche = async (page, nom, quoi) => {
  const [petits, ensemble] = [await tropPetits(page), await seRecouvrent(page)];
  await capturer(page, nom);
  verifier(!petits.length && !ensemble.length && (await agrandir(page, `${nom}-200`)), `${quoi} : des gestes de 44 pixels au moins, l’un à côté de l’autre (${[...petits, ...ensemble].join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);
};

try {
  const telSandrine = await responsable('sandrine', sandrine);
  const telAwa = await responsable('awa', awa, { appels: { [code]: { journal: mardi.journal(), secret: mardi.secret() } } });
  const telKarim = await apprenant('karim', karim, 0);
  const telYanis = await apprenant('yanis', yanis, 2, { par: 'Awa Diallo', quand: A_9H02 + 1000 });
  const telNoah = await apprenant('noah', noah, 3);
  await telKarim.getByRole('heading', { name: 'Une absence' }).waitFor();
  await jusqua(async () => (await laFeuille('sandrine')) && auTuteur('2026-11-17 matin').length, 'la feuille de ce matin chez Sandrine, et chez Michel');
  const telMichel = await ouvrirUnAppareil(navigateur, 'michel', TEL, { quand: new Date(horloge()), url: `/index.html#t=${lienDuTuteur}`, liste: LISTE });
  await telMichel.getByText('Une absence, mardi matin.').waitFor();
  const avant = await laFeuille('awa');

  // Karim arrive. Une absence se déplie pour se corriger, chez Awa, qui a signé la feuille.
  await telAwa.click('[data-geste="voirLaFeuille"]');
  verifier((await deplier(telAwa, 'Karim Benali')) === 'Corriger', 'chez celle qui a signé la feuille, une absence se déplie pour se corriger');
  await seTouche(telAwa, '150-formateur-feuille-absence', 'une absence dépliée');
  await ouvrirLaCorrection(telAwa, 'Karim Benali');
  verifier(
    /^Feuille CAP Mécanique 1 Karim Benali mardi 17 novembre 2026, matin la feuille dit : une absence Arrivée, si ce n’est pas à 9 h 00 Départ, si ce n’est pas à 12 h 30 Pourquoi/i.test(await texteDe(telAwa)) &&
      (await telAwa.inputValue('#arrivee')) === '9\u00a0h\u00a040' &&
      (await apercu(telAwa)) === 'La feuille dira : une présence, arrivée à 9 h 40 ce qu’elle dit maintenant y reste visible La correction part à Julien Morel, Sandrine Robert et Karim Benali son tuteur verra une présence, jamais pourquoi',
    '« Corriger » dit ce que la feuille dit, ce qu’elle dira, et à qui ça part. Pendant le cours, l’heure d’arrivée est déjà celle de maintenant',
  );
  await seTouche(telAwa, '151-formateur-corriger', '« Corriger »');

  // Chaque erreur est sous son champ, et ce qui est tapé reste.
  const attendues = [
    [{ arrivee: 'vers 9 h', depart: '' }, 'arrivee : Écris l’heure comme 9 h 40.'],
    [{ arrivee: '10 h 30', depart: '' }, 'arrivee : Cette heure n’est pas encore passée.'],
    [{ arrivee: '7 h 30', depart: '' }, 'arrivee : Cette feuille est celle du matin, 9 h 00 à 12 h 30.'],
    [{ arrivee: '9 h 35', depart: '9 h 20' }, 'depart : Le départ vient après l’arrivée.'],
    [{ arrivee: '9 h', depart: '25 h' }, 'depart : Écris l’heure comme 9 h 40.'],
    [{ arrivee: '', depart: '' }, 'motif : Donne une heure, ou dis pourquoi.'],
  ];
  const lues = [];
  for (const [champs, attendue] of attendues) {
    await remplir(telAwa, champs);
    const trouvees = await valider(telAwa);
    if (!trouvees.length) break;
    const restent = await telAwa.$$eval('#arrivee, #depart', (c) => c.map((x) => x.value).join());
    lues.push(trouvees.join() === attendue && restent === Object.values(champs).join());
    if (attendue.startsWith('depart : Le')) await capturer(telAwa, '152-formateur-corriger-erreur');
  }
  verifier(lues.length === attendues.length && lues.every(Boolean), `une heure mal écrite, à venir, d’une autre demi-journée ou à l’envers, et rien du tout : une phrase sous le champ, et ce qui est tapé reste (${lues.join()})`);

  // Une feuille de Julien arrive pendant qu'elle tape.
  await telAwa.fill('#motif', '  bus en   panne');
  await telAwa.fill('#arrivee', '9 h 35');
  verifier(/^La feuille dira : une présence, arrivée à 9 h 35 /.test(await apercu(telAwa)) && !(await telAwa.locator('.erreur').count()), 'l’aperçu suit ce qu’on tape, et l’erreur s’en va');
  for (const cles of [awa, sandrine]) await ecrireA(cles, { t: 'feuille', journal: lundi[1].journal(), porte });
  await jusqua(async () => await laFeuille('awa', '2026-11-16 matin', julien), 'la feuille de Julien chez Awa');
  verifier(
    (await telAwa.inputValue('#motif')) === '  bus en   panne' && (await telAwa.inputValue('#arrivee')) === '9 h 35' && (await telAwa.evaluate(() => document.activeElement.id)) === 'arrivee',
    'une feuille qui arrive n’efface rien',
  );

  // Trente secondes pour annuler, et rien ne part.
  await telAwa.click('[data-geste="valider"]');
  await telAwa.locator('[data-geste="annulerLaCorrection"]').waitFor();
  verifier(
    (await telAwa.evaluate(() => document.activeElement.dataset.geste)) === 'deplier' &&
      (await dit(telAwa, 'Karim Benali')) === 'pas justifiée · correction en attente' &&
      /^Correction : une présence, arrivée à 9 h 35 s’écrit sur la feuille dans (30|29|28) s Annuler$/.test(await deplier(telAwa, 'Karim Benali')) &&
      /La correction part dans 30 secondes/.test(await texteDe(telAwa)),
    'la correction attend trente secondes sur la ligne de Karim, avec « Annuler »',
  );
  await seTouche(telAwa, '153-formateur-correction-en-attente', 'une correction en attente');
  await telAwa.locator('.depliee', { hasText: /dans 2\d\ss/ }).waitFor();
  verifier(true, 'les secondes se comptent à l’écran');
  await telAwa.click('[data-geste="annulerLaCorrection"]');
  verifier((await telAwa.evaluate(() => document.activeElement.dataset.geste)) === 'corrigerLaFeuille' && (await dit(telAwa, 'Karim Benali')) === 'pas justifiée', '« Annuler » l’enlève, et le focus reste à sa place');
  const ceQuiEstParti = () => JSON.stringify([lettresDe(julien, 'feuille').length, lettresDe(sandrine, 'feuille').length, corrigeesPour(karim).length, auTuteur('2026-11-17').length]);
  const parti = ceQuiEstParti();
  await avancer(31_000);
  await telAwa.waitForTimeout(1500);
  verifier(ceQuiEstParti() === parti && (await laFeuille('awa')).journal === avant.journal, 'annulée, elle ne s’écrit pas et ne part à personne');

  // Elle recommence, et ferme l'app avant la fin des trente secondes. Le registre public met du temps à
  // répondre.
  registre.lent = 1500;
  await ouvrirLaCorrection(telAwa, 'Karim Benali');
  await remplir(telAwa, { arrivee: '935', motif: '  bus en   panne' });
  await telAwa.click('[data-geste="valider"]');
  await telAwa.locator('[data-geste="annulerLaCorrection"]').waitFor();
  await eteindre('awa');
  await avancer(5 * MINUTE);
  verifier(ceQuiEstParti() === parti, 'l’app fermée, la correction attend');
  await rallumer('awa');
  await telKarim.getByRole('heading', { name: 'En règle' }).waitFor();
  verifier(corrigeesPour(karim).map((l) => l.motif).join() === 'bus en panne', 'à la réouverture, elle s’écrit, une seule fois, son motif sans espaces en trop, et le téléphone de Karim passe à « En règle »');
  await telAwa.click('[data-geste="voirLaFeuille"]');
  const auRegistre = (dit) => telAwa.locator('.faits-liste p', { hasText: dit }).waitFor();
  await auRegistre('Pas encore au registre public');
  verifier(true, 'la preuve d’avant ne date pas cette correction : la feuille le dit, jusqu’à la réponse du registre');
  await auRegistre('Déposée au registre public');
  registre.lent = 0;
  await telAwa.click('[data-geste="retour"]');
  const apres = await laFeuille('awa');
  verifier(apres.journal.startsWith(`${avant.journal}\n`) && apres.longueur === avant.longueur + 1, 'la feuille garde tout ce qu’elle disait, et une ligne de plus');
  await jusqua(async () => (await laFeuille('sandrine')).journal === apres.journal, 'la feuille corrigée chez Sandrine');
  await jusqua(async () => (await laFeuille('awa')).preuves.some((p) => p.longueur === apres.longueur), 'la feuille corrigée au registre public');
  verifier(lettresDe(julien, 'feuille').some((l) => l.journal === apres.journal) && !(await classeDe('awa')).correctionsEnAttente.length, 'elle part aux autres responsables et au registre public, et plus rien n’attend');

  await telAwa.getByText('Clos et signé').waitFor();
  verifier(/3 présents, 1 absent/.test(await texteDe(telAwa)) && !(await ligneDe(telAwa, 'Karim Benali').count()), 'l’écran de l’appel suit : Karim n’est plus dans « À suivre »');
  await telAwa.click('[data-geste="voirLaFeuille"]');
  verifier(
    (await dit(telAwa, 'Karim Benali')) === 'notée par toi · arrivée à 9 h 35 · corrigée' &&
      (await deplier(telAwa, 'Karim Benali')) === 'Correction à 9 h 45 : une présence, arrivée à 9 h 35 par toi · « bus en panne » Corriger' &&
      /1 correction, visible Karim Benali, à 9 h 45/.test(await texteDe(telAwa)),
    'chez Awa, la feuille montre la correction, son heure et pourquoi',
  );
  await seTouche(telAwa, '154-formateur-feuille-corrigee', 'une feuille corrigée');

  // L'app fermée juste après avoir gardé la feuille, avant d'avoir noté que c'est fait.
  await eteindre('awa');
  await telAwa.goto(pages.awa.adresse.replace('index.html', 'icone-192.png'));
  await telAwa.evaluate(([cle, correction]) => {
    const classes = JSON.parse(localStorage.getItem(cle));
    localStorage.setItem(cle, JSON.stringify(classes.map((c) => ({ ...c, correctionsEnAttente: [correction] }))));
  }, ['opl_proto_awa_classes', { cle: karim.cle(), date: '2026-11-17', demi: 'matin', present: true, arrivee: a('2026-11-17T09:35'), motif: 'bus en panne', part: horloge() - 1000 }]);
  await rallumer('awa');
  await jusqua(async () => !(await classeDe('awa')).correctionsEnAttente.length, 'la correction déjà faite');
  verifier((await laFeuille('awa')).longueur === apres.longueur, 'la même correction ne s’écrit pas deux fois');
  await telAwa.click('[data-geste="voirLaFeuille"]');

  // Chez Sandrine, qui n'a pas signé cette feuille.
  await onglet(telSandrine);
  await telSandrine.click('[data-feuille="2026-11-17 matin"]');
  verifier(
    (await dit(telSandrine, 'Karim Benali')) === 'notée par Awa Diallo · arrivée à 9 h 35 · corrigée' &&
      (await deplier(telSandrine, 'Karim Benali')) === 'Correction à 9 h 45 : une présence, arrivée à 9 h 35 par Awa Diallo · « bus en panne »' &&
      (await ligneDe(telSandrine, 'Noah Petit').evaluate((e) => e.localName)) === 'div',
    'Sandrine lit la même chose, et ne peut rien corriger : elle n’a pas signé cette feuille',
  );

  // Chez Karim, et chez Michel.
  verifier(await telKarim.locator('.case[aria-label="mardi 17, matin : une présence notée par le formateur"]').count(), 'la semaine de Karim dit « notée »');
  await telKarim.click('[data-geste="presences"]');
  verifier((await dit(telKarim, 'Présence mardi 17, matin')) === 'notée par Awa Diallo · arrivée à 9 h 35 · « bus en panne »', '« Mes présences » lui dit qui l’a notée, à quelle heure et pourquoi');
  await seTouche(telKarim, '155-apprenant-mes-presences-notee', 'une présence notée');
  await telMichel.getByText('Karim était au centre cette semaine.').waitFor();
  verifier(
    (await telMichel.locator('.case[aria-label="mardi 17, matin : une présence notée par le formateur"]').count()) === 1 && !/panne|9\s?h\s?35|arrivée/.test(`${await texteDe(telMichel)} ${JSON.stringify(chezMichel())}`),
    'Michel voit une présence notée. Ni l’heure ni le pourquoi ne sont partis chez lui',
  );

  // Yanis a signé, et il est reparti aussitôt.
  await ouvrirLaCorrection(telAwa, 'Yanis Haddad');
  verifier(/la feuille dit : une présence .*Ce qu’elle doit dire Une présence Une absence/i.test(sansEspaces(await telAwa.locator('main').innerText())) && !(await telAwa.inputValue('#arrivee')), 'une présence signée peut devenir une absence, et ses heures ne sont pas remplies d’avance');
  const sansRienChanger = await valider(telAwa);
  verifier(!sansRienChanger.length && (await telAwa.locator('[data-geste="corrigerLaFeuille"]').count()) === 1 && !(await classeDe('awa')).correctionsEnAttente.length, 'sans rien changer, « Corriger la feuille » ne corrige rien');
  await ouvrirLaCorrection(telAwa, 'Yanis Haddad');
  await telAwa.fill('#motif', 'sorti');
  await telAwa.locator('.choix label', { hasText: 'Une absence' }).click();
  verifier(
    (await telAwa.inputValue('#motif')) === 'sorti' && !(await telAwa.locator('#arrivee, #depart').count()) && (await apercu(telAwa)) === 'La feuille dira : une absence ce qu’elle dit maintenant y reste visible La correction part à Julien Morel, Sandrine Robert et Yanis Haddad',
    'une absence n’a pas d’heure, ce qui est tapé reste, et sans tuteur la ligne n’en parle pas',
  );
  await telAwa.fill('#motif', '');
  verifier((await valider(telAwa)).join() === 'motif : Dis pourquoi.', 'une présence signée ne s’efface pas sans dire pourquoi');
  await seTouche(telAwa, '156-formateur-corriger-en-absence', '« Corriger » une présence');
  await telAwa.fill('#motif', 'reparti sans suivre le cours');
  await telAwa.click('[data-geste="valider"]');
  await telAwa.locator('[data-geste="annulerLaCorrection"]').waitFor();
  await avancer(31_000);
  await telYanis.getByRole('heading', { name: 'Une absence' }).waitFor();
  verifier(/Une absence Matin · corrigée à 9 h 4\d par Awa Diallo/.test(await texteDe(telYanis)) && (await telYanis.locator('.touche[data-geste="justifier"]').count()) === 1, 'le téléphone de Yanis le dit, avec qui l’a corrigée, et propose de justifier');
  await capturer(telYanis, '157-apprenant-absence-corrigee');
  await telYanis.click('[data-geste="presences"]');
  verifier((await dit(telYanis, 'Absence mardi 17, matin')) === 'pas encore justifiée · corrigée par Awa Diallo · « reparti sans suivre le cours »', 'dans « Mes présences », il lit pourquoi');
  await seTouche(telYanis, '158-apprenant-mes-presences-corrigee', 'une absence corrigée');
  await telYanis.click('[data-geste="contester"]');
  await telYanis.locator('textarea').waitFor();
  verifier(/Awa Diallo/i.test(await telYanis.locator('.barre').innerText()), '« C’est une erreur » écrit à celle qui a corrigé');

  // Des lettres qui ne comptent pas : celle qu'un apprenant s'est écrite, celle d'un autre, et une plus
  // ancienne. Elles arrivent sur un téléphone ouvert, puis avec toutes celles du mois.
  const ecrite = (qui, contenu, quand = horloge()) => ({ t: 'correction', lettre: qui.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'correction', date: '2026-11-17', demi: 'matin', present: true, ...contenu }), quand) });
  await ecrireA(yanis, ecrite(yanis, { cle: yanis.cle(), motif: 'falsifiée' }));
  await ecrireA(yanis, ecrite(awa, { cle: karim.cle(), motif: 'celle d’un autre' }));
  await ecrireA(yanis, ecrite(awa, { cle: yanis.cle(), motif: 'plus ancienne' }, a('2026-11-17T09:20')));
  const sesMotifs = async () => {
    await telYanis.waitForTimeout(1000);
    return (await classeDe('yanis')).corrections.map((c) => c.motif).join();
  };
  const ouvert = await sesMotifs();
  await eteindre('yanis');
  await rallumer('yanis');
  await telYanis.getByRole('heading', { name: 'Une absence' }).waitFor();
  verifier([ouvert, await sesMotifs()].every((m) => m === 'reparti sans suivre le cours'), 'une correction que Yanis s’est écrite, celle de Karim et une plus ancienne ne changent rien chez lui');

  // Noah a signé sans réseau, et sa signature n'est jamais arrivée. Une correction peut n'avoir qu'un motif.
  verifier(/Présence envoyée 9 h 02 · pas encore reçue par Awa Diallo/.test(await texteDe(telNoah)), 'le téléphone de Noah attend toujours son reçu');
  await ouvrirLaCorrection(telAwa, 'Noah Petit');
  await remplir(telAwa, { arrivee: '', motif: 'son téléphone n’avait pas de réseau' });
  await telAwa.click('[data-geste="valider"]');
  await telAwa.locator('[data-geste="annulerLaCorrection"]').waitFor();
  await avancer(31_000);
  await telNoah.getByRole('heading', { name: 'En règle' }).waitFor();
  await telNoah.click('[data-geste="presences"]');
  verifier((await dit(telNoah, 'Présence mardi 17, matin')) === 'notée par Awa Diallo · « son téléphone n’avait pas de réseau »', 'corrigée, elle n’attend plus rien : une présence notée, pas une signature reçue');

  // Julien ouvre l'appel du deuxième groupe, la même demi-journée.
  const deJulien = classe.tenirLAppel(julien, '2026-11-17', 'matin', horloge(), []);
  await publierSur(relais, coeur.etiquette_du_fil(classe.fil), coeur.chiffrer_pour_le_fil(classe.fil, deJulien.annonce(classe.fil, horloge())), 30);
  await telYanis.getByRole('heading', { name: 'L’appel est ouvert' }).waitFor();
  await telKarim.click('[data-geste="retour"]');
  await telKarim.getByRole('heading', { name: 'En règle' }).waitFor();
  verifier(!(await telKarim.locator('[data-geste="signer"]').count()), 'un autre appel s’ouvre : Yanis peut le signer, et Karim, déjà noté, n’a rien à faire');
  await telYanis.click('[data-geste="signer"]');
  for (const n of deJulien.qr(await telYanis.evaluate(() => Date.now())).code) await telYanis.click(`[data-geste="chiffre"][data-n="${n}"]`);
  await telYanis.getByRole('heading', { name: 'Présence envoyée' }).waitFor();
  await jusqua(() => lettresDe(yanis, 'refus').length, 'le refus d’Awa, dont l’appel est clos');
  await telYanis.waitForTimeout(500);
  verifier((await telYanis.getByText('pas encore reçue par Julien Morel').count()) === 1 && (await telYanis.locator('.case.faite').count()) === 1, 'signée après la correction, sa présence dans l’autre groupe compte, et l’appel clos d’Awa ne la refuse pas');

  // Léa part plus tôt. Son départ s'ajoute, sa signature et son retard restent.
  await ouvrirLaCorrection(telAwa, 'Léa Martin');
  verifier((await telAwa.inputValue('#arrivee')) === '9\u00a0h\u00a005', 'le retard noté pendant l’appel est déjà écrit');
  await telAwa.fill('#depart', '11 h');
  verifier((await valider(telAwa)).join() === 'depart : Cette heure n’est pas encore passée.', 'un départ ne s’écrit pas d’avance');
  await avancer(a('2026-11-17T11:05') - (await telAwa.evaluate(() => Date.now())));
  await telAwa.click('[data-geste="valider"]');
  await telAwa.locator('[data-geste="annulerLaCorrection"]').waitFor();
  await avancer(31_000);
  await jusqua(async () => /corrigée/.test(await dit(telAwa, 'Léa Martin')), 'le départ de Léa sur la feuille');
  verifier((await dit(telAwa, 'Léa Martin')) === '9 h 06 · sur son téléphone · arrivée à 9 h 05 · départ à 11 h 00 · corrigée' && /Signée à 9 h 06 min 37 s/.test(await deplier(telAwa, 'Léa Martin')), 'un départ s’ajoute à côté de sa signature');
  const { v, t, cle, ...deLea } = corrigeesPour(lea)[0];
  verifier(
    v === 1 && t === 'correction' && cle === lea.cle() && JSON.stringify(deLea) === JSON.stringify({ date: '2026-11-17', demi: 'matin', present: true, arrivee: RETARD_DE_LEA, depart: a('2026-11-17T11:00') }),
    'la lettre à Léa dit ses deux heures, celle de son retard à la seconde près, et rien de plus',
  );

  // Hier, en deux groupes : Karim reste présent chez Julien.
  const deja = corrigeesPour(karim).length;
  await ecrireA(awa, { t: 'feuille', journal: lundi[0].journal(), porte });
  await ecrireA(awa, { t: 'feuille', journal: septembre.journal(), porte });
  await jusqua(async () => (await laFeuille('awa', '2026-11-16 matin')) && (await laFeuille('awa', '2026-09-15 matin')), 'les feuilles d’Awa');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.getByText('Clos et signé').waitFor();
  await onglet(telAwa);
  await telAwa.click('[data-feuille="2026-11-16 matin"]');
  verifier(!/Corriger/.test(await deplier(telAwa, 'Yanis Haddad')), 'la feuille de l’autre groupe ne se corrige pas ici : Julien l’a signée');
  await ouvrirLaCorrection(telAwa, 'Karim Benali');
  await telAwa.locator('.choix label', { hasText: 'Une absence' }).click();
  await telAwa.fill('#motif', 'dans l’autre groupe');
  verifier((await apercu(telAwa)).endsWith('La correction part à Julien Morel et Sandrine Robert son tuteur verra une présence, jamais pourquoi'), 'en deux groupes, une présence chez Julien reste une présence : rien à dire à Karim, et l’écran ne dit pas que son tuteur verra une absence');
  await telAwa.click('[data-geste="valider"]');
  await telAwa.locator('[data-geste="annulerLaCorrection"]').waitFor();
  await avancer(31_000);
  await jusqua(async () => (await laFeuille('awa', '2026-11-16 matin')).corrections?.[karim.cle()], 'la feuille d’hier corrigée');
  await telAwa.waitForTimeout(500);
  verifier((await dit(telAwa, 'Karim Benali')) === '9 h 05 · sur son téléphone' && corrigeesPour(karim).length === deja, 'la page montre alors sa signature chez Julien, et Karim ne reçoit pas de lettre');
  await jusqua(() => auTuteur('2026-11-16 matin').filter((c) => c.endsWith(' 1')).length > 1, 'la feuille d’hier chez Michel, dite par Awa et par Sandrine');
  verifier(auTuteur('2026-11-16 matin').every((c) => Number(c.split(' ')[2])), 'et Michel voit toujours une présence');

  // Le 15 septembre : les téléphones ne le montrent plus.
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('#mois-avant');
  await telAwa.click('[data-feuille="2026-09-15 matin"]');
  await ouvrirLaCorrection(telAwa, 'Karim Benali');
  verifier((await apercu(telAwa)).endsWith('La correction part à Julien Morel et Sandrine Robert') && !(await telAwa.inputValue('#arrivee')), 'après huit semaines, ni l’apprenant ni son tuteur ne sont prévenus, et l’écran le dit');
  await telAwa.fill('#motif', 'oubli de ma part');
  await telAwa.click('[data-geste="valider"]');
  await telAwa.locator('[data-geste="annulerLaCorrection"]').waitFor();
  await avancer(31_000);
  await jusqua(async () => (await laFeuille('awa', '2026-09-15 matin')).corrections?.[karim.cle()], 'la feuille de septembre corrigée');
  await jusqua(() => lettresDe(sandrine, 'feuille').some((l) => l.journal.includes('2026-09-15') && l.journal.split('\n').length > septembre.journal().split('\n').length), 'la feuille de septembre chez Sandrine');
  verifier(corrigeesPour(karim).length === deja && !auTuteur('2026-09-15').length, 'la feuille de septembre corrigée part aux responsables, et à eux seuls');
  verifier([...adresses].every((h) => h.startsWith('127.0.0.1')), 'rien ne part ailleurs que sur les relais et le registre public');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
