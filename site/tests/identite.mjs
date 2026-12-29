// L'identité des apprenants, vérifiée face à face. Awa, chef, allume le réglage, puis passe de table en
// table pendant l'appel : elle regarde la pièce d'identité de chacun, et vise le QR que son téléphone
// montre dans « Moi ». Léa n'a pas de réseau. Yanis corrige son nom après coup, et se vérifie de nouveau.
// Julien, puis Sandrine, du centre, l'apprennent, et les PDF disent qui a vérifié qui.
//
// La caméra d'Awa filme le vrai écran de chaque téléphone.
//
// npm run construire, puis npm run identite.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, enPdf, enregistre, horloge, lancerLeNavigateur, pages, regler, reseau, serveur, uneClasse } from './banc.mjs';
import { aLaClasse, agrandir, auSuivi, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, envoyerASigner, eteindre, filmer, jusqua, lireEtSigner, ouvrirUnAppareil } from './banc.mjs';
import { lancerLAppel, pagesDuPdf, photoDuQr, publierSur, rallumer, seRecouvrent, simulerUneCamera, stocke, texteDe, tropPetits, verifier } from './banc.mjs';

const a = (quand) => new Date(`${quand}:00+01:00`).getTime();
regler(a('2026-11-17T09:02'));
const relais = await lancerRelais(0, { horloge });
const reseauDeLea = await reseau(relais);
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, lea, yanis, ines, noah, kevin] = Array.from({ length: 8 }, () => new coeur.Appareil());
const classe = uneClasse(
  'BTS SIO 2',
  [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]],
  [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines], ['Noah', 'Petit', noah]],
  a('2026-11-09T09:00'),
);
const { code, membres } = classe;
const RESPONSABLES = [awa, julien, sandrine].map((x) => x.cle());

const ouvrir = async (nom, cles, stockage, { options = TEL, ...reste } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles.secrets(), liste: LISTE, stockage, ...reste });
  page.setDefaultTimeout(15_000);
  return page;
};
const apprenant = (nom, cles, rang, options) => ouvrir(nom, cles, { classes: [classe.chezUnApprenant(membres[rang])] }, options);
const aLEntree = async (page) => {
  while (await page.locator('[data-geste="retour"]').count()) await page.click('[data-geste="retour"]');
};
const auxMembres = async (page) => {
  await aLEntree(page);
  await aLaClasse(page);
  await page.click('[data-onglet="membres"]');
};
const auxReglages = async (page) => {
  await auxMembres(page);
  await page.click('[data-geste="reglages"]');
};
const laLigne = (page, titre) => page.locator('.rangee', { hasText: titre }).first();
const interrupteur = (page) => page.locator('[role="switch"][data-reglage="identite-a-verifier"]');
const ouvrirMoi = (page) => page.click('[data-geste="moi"]');
const leQr = (page) => page.locator('[data-telephone]');
/// Dix secondes passent, et le téléphone montre un nouveau QR.
const unNouveauQr = async (page) => {
  const avant = await leQr(page).getAttribute('data-telephone');
  await avancer(10_000);
  await jusqua(async () => (await leQr(page).getAttribute('data-telephone')) !== avant, 'un nouveau QR');
};
/// Awa met le téléphone de quelqu'un devant sa caméra.
const viser = async (page, telephone) => filmer(page, await telephone.locator('.qr').screenshot());
const viserUnTexte = async (page, texte) => filmer(page, await photoDuQr(navigateur, texte));
const leNom = (page) => page.locator('h2').textContent();
const attendreLeNom = (page, nom) => page.getByRole('heading', { name: nom, exact: true }).waitFor();
const enTete = async (page) => (await page.locator('header .mono').textContent()).trim();
const lesPas = async (page) => (await page.locator('.pas li').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).join(' / ');
const allumees = (page) => page.evaluate(() => window.__camera.pistes.filter((p) => p.readyState === 'live').length);
const lettresPour = (cles, t) =>
  relais.gardes
    .filter((e) => e.tags.some(([sorte, valeur]) => sorte === 'x' && valeur === boiteDe(cles)))
    .map((e) => JSON.parse(cles.ouvrir(e.content)))
    .filter((l) => l.t === t);
/// Les vérifications que les autres responsables ont dites à quelqu'un.
const ditesA = (cles) =>
  lettresPour(cles, 'responsables')
    .map((l) => JSON.parse(coeur.lire_entre_responsables(code, l.lettre, RESPONSABLES).contenu))
    .filter((c) => c.t === 'identites')
    .flatMap((c) => c.identites)
    .map((t) => coeur.lire_identite(code, t, RESPONSABLES));
const deQui = (identites) => identites.map((i) => `${i.prenom} ${i.nom}`).join();
/// Au doigt, rien n'est trop petit ni l'un sur l'autre, et à 200 % rien ne sort de l'écran.
const seTouche = async (page, nom, quoi) => {
  const [petits, ensemble] = [await tropPetits(page), await seRecouvrent(page)];
  await capturer(page, nom);
  verifier(!petits.length && !ensemble.length && (await agrandir(page, `${nom}-200`)), `${quoi} : des gestes de 44 pixels au moins, l’un à côté de l’autre (${[...petits, ...ensemble].join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);
};

try {
  const reglement = await enPdf(navigateur, '<h1>Règlement intérieur</h1><p>L’apprenant suit tous les cours prévus à son emploi du temps.</p>');
  const telAwa = await ouvrir('awa', awa, { classes: [classe.chezUnResponsable('chef')], moi: { prenom: 'Awa', nom: 'Diallo' } }, { avant: simulerUneCamera });
  const ordiJulien = await ouvrir('julien', julien, { classes: [classe.chezUnResponsable('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: ORDI });
  const telLea = await apprenant('lea', lea, 0, { liste: { principaux: reseauDeLea.urls, secours: [] } });
  const [telYanis, telInes, telNoah] = [await apprenant('yanis', yanis, 1), await apprenant('ines', ines, 2), await apprenant('noah', noah, 3)];

  // Le réglage est éteint : rien n'en parle, sauf « Réglages ».
  await lancerLAppel(telAwa);
  await telAwa.getByRole('heading', { name: '0 sur 4' }).waitFor();
  await ouvrirMoi(telLea);
  await auxMembres(ordiJulien);
  const partout = [await texteDe(telAwa), await texteDe(telLea), await texteDe(ordiJulien)];
  await telAwa.click(`[data-cle="${lea.cle()}"]`);
  partout.push(await texteDe(telAwa));
  verifier(!partout.some((t) => /identité/i.test(t)), 'le réglage est éteint : ni l’appel, ni « Membres », ni « Moi » ne parlent d’identité');
  await auxReglages(telAwa);
  await capturer(telAwa, '170-formateur-reglages-identite-eteint');
  verifier((await interrupteur(telAwa).getAttribute('aria-checked')) === 'false' && (await interrupteur(telAwa).innerText()).includes('éteint · personne ne montre de pièce d’identité'), '« Réglages » : l’interrupteur, éteint');

  // Awa l'allume.
  await interrupteur(telAwa).click();
  await seTouche(telAwa, '171-formateur-reglages-identite', '« Réglages »');
  verifier((await interrupteur(telAwa).getAttribute('aria-checked')) === 'true' && (await interrupteur(telAwa).innerText()).includes('allumé · une fois chacun, face à face, avec sa pièce d’identité'), 'un geste l’allume, et l’écran dit ce que ça demande');
  await leQr(telLea).waitFor();
  const aQui = (await texteDe(telLea)).match(/Montre ta pièce d’identité et ce QR à ([^.]+)\./)?.[1];
  await capturer(telLea, '172-apprenant-moi-identite');
  verifier(aQui === 'Awa Diallo ou Julien Morel', `« Moi » dit à qui montrer sa pièce d’identité et le QR de son téléphone (${aQui})`);
  await telLea.emulateMedia({ colorScheme: 'dark' });
  await capturer(telLea, '172b-apprenant-moi-identite-sombre');
  await telLea.emulateMedia({ colorScheme: 'light' });
  await seTouche(telLea, '172-apprenant-moi-identite', '« Moi »');
  await ordiJulien.getByText('identité à vérifier').first().waitFor();
  await capturer(ordiJulien, '173-formateur-membres-identite-ordinateur');
  verifier((await ordiJulien.locator('[data-geste="verifierIdentite"]').count()) === 4 && !(await ordiJulien.locator('[data-geste="reglages"]').count()), 'chez Julien, « Membres » dit les quatre à vérifier, et le réglage reste au chef');

  // Léa n'a plus de réseau : son QR change quand même.
  reseauDeLea.couper();
  await unNouveauQr(telLea);
  verifier(coeur.cle_du_telephone(code, await leQr(telLea).getAttribute('data-telephone'), horloge()) === lea.cle(), 'sans réseau, le QR du téléphone se signe de nouveau toutes les dix secondes');

  // L'appel dit qui reste à vérifier, et un nom ouvre l'écran.
  await aLEntree(telAwa);
  await capturer(telAwa, '174-formateur-appel-identite');
  verifier((await telAwa.getByText('identité à vérifier').count()) === 4, 'pendant l’appel, la liste dit les identités à vérifier');
  await telAwa.click(`[data-cle="${lea.cle()}"]`);
  await seTouche(telAwa, '175-formateur-nom-identite', 'un nom');
  await telAwa.click('[data-geste="verifierIdentite"]');
  await attendreLeNom(telAwa, 'Léa Martin');
  await seTouche(telAwa, '176-formateur-identite', '« Identité »');
  verifier((await enTete(telAwa)) === '4 à vérifier sur 4' && (await telAwa.locator('.barre.maintenant').count()) === 1 && (await lesPas(telAwa)) === '1 Regarde sa pièce d’identité / 2 Vise le QR de son téléphone', 'l’écran donne un nom, et quoi faire dans l’ordre');
  verifier((await texteDe(telAwa)).includes('Ta vérification part à Léa Martin et Julien Morel.'), 'avant de viser, l’écran dit à qui part la vérification');

  // Les QR qui ne vont pas.
  const ditDuQr = async (texte) => {
    const avant = await telAwa.locator('.erreur').allTextContents();
    await viserUnTexte(telAwa, texte);
    await jusqua(async () => (await telAwa.locator('.erreur').count()) && (await telAwa.locator('.erreur').textContent()) !== avant[0], 'ce que dit l’écran d’un autre QR');
    return texteDe({ evaluate: () => telAwa.locator('.erreur').innerText() });
  };
  const { journal, secret } = (await stocke(telAwa, 'awa', 'appels'))[code];
  const deLaSalle = await ditDuQr(coeur.Appel.relire(journal, secret, awa).qr(horloge()).texte);
  verifier(deLaSalle === 'Ce n’est pas le bon QR. Il est dans « Moi », sur son téléphone.', `le QR de l’appel : « ${deLaSalle} »`);
  await capturer(telAwa, '177-formateur-identite-autre-qr');
  const autreClasse = await ditDuQr(lea.montrer_son_telephone(coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase(), horloge()));
  verifier(autreClasse === 'Ce QR est celui d’une autre classe. Sur son téléphone, ouvre BTS SIO 2, puis « Moi ».', `le QR de Léa dans une autre classe : « ${autreClasse} »`);
  const vieux = await ditDuQr(lea.montrer_son_telephone(code, horloge() - 6 * 60_000));
  verifier(vieux === 'Ce QR date de 8 h 56, et il est 9 h 02 ici. Regarde si son téléphone est à l’heure.', `une photo d’il y a six minutes : « ${vieux} »`);
  const dehors = await ditDuQr(kevin.montrer_son_telephone(code, horloge()));
  verifier(dehors === 'Ce téléphone n’est pas dans la classe. Accepte d’abord sa demande.', `le téléphone de quelqu’un qui n’est pas dans la classe : « ${dehors} »`);
  verifier((await enTete(telAwa)) === '4 à vérifier sur 4' && (await leNom(telAwa)) === 'Léa Martin', 'aucun de ces QR ne vérifie personne');

  // Celui de Léa, sur son téléphone sans réseau.
  await viser(telAwa, telLea);
  await attendreLeNom(telAwa, 'Noah Petit');
  await capturer(telAwa, '178-formateur-identite-part');
  const derniere = await laLigne(telAwa, 'Léa Martin').innerText();
  const attente = Number(derniere.match(/identité vérifiée · part dans (\d+)\s*s/)?.[1]);
  verifier((await enTete(telAwa)) === '3 à vérifier sur 4' && attente > 20 && attente <= 30, `le QR de Léa la vérifie, et l’écran passe à la personne suivante (${derniere.replace(/\s+/g, ' ')})`);
  verifier((await telAwa.evaluate(() => document.activeElement.textContent)) === 'Noah Petit' && !(await telAwa.locator('.erreur').count()), 'le focus passe au nom suivant, et l’erreur d’avant est partie');
  await avancer(20_000);
  await telAwa.waitForTimeout(1200);
  verifier(!lettresPour(lea, 'identite').length && !ditesA(julien).length, 'vingt secondes après, rien n’est parti');

  // Awa annule : la pièce n'allait pas. Le téléphone de Léa est toujours devant la caméra.
  await telAwa.click('[data-geste="annulerIdentite"]');
  await attendreLeNom(telAwa, 'Léa Martin');
  // Il y reste plus de deux minutes : le premier QR a vieilli, et c'est le dernier lu qui sert.
  await avancer(130_000);
  await unNouveauQr(telLea);
  await viser(telAwa, telLea);
  await telAwa.waitForTimeout(1200);
  await seTouche(telAwa, '179-formateur-identite-telephone-lu', '« Identité », le téléphone lu');
  verifier(
    (await enTete(telAwa)) === '4 à vérifier sur 4' && (await leNom(telAwa)) === 'Léa Martin' && (await lesPas(telAwa)) === 'Son téléphone est lu / 2 Regarde sa pièce d’identité' && !lettresPour(lea, 'identite').length,
    '« Annuler » revient à Léa, son téléphone déjà lu : rien ne part, et rien ne se valide sans la touche',
  );
  await telAwa.click('.touche[data-geste="valider"]');
  await attendreLeNom(telAwa, 'Noah Petit');
  await avancer(31_000);
  await laLigne(telAwa, 'Léa Martin').getByText(/identité vérifiée à/).waitFor();
  await jusqua(() => ditesA(julien).length === 1 && lettresPour(lea, 'identite').length === 1, 'la vérification de Léa');
  await telAwa.getByText('Tout est parti').waitFor();
  verifier(deQui(ditesA(julien)) === 'Léa Martin' && ![yanis, ines, noah].some((x) => lettresPour(x, 'identite').length), 'trente secondes après, elle part à Léa et à Julien, et à personne d’autre');
  await ordiJulien.getByText('identité vérifiée le mar. 17 nov.').waitFor();
  verifier((await ordiJulien.locator('[data-geste="verifierIdentite"]').count()) === 3 && !(await laLigne(ordiJulien, 'Léa Martin').evaluate((e) => e.matches('button'))), 'chez Julien, Léa est vérifiée, et sa ligne ne s’ouvre plus');
  verifier((await leQr(telLea).count()) === 1, 'Léa, sans réseau, ne le sait pas encore');
  reseauDeLea.retablir();
  await telLea.getByText('Identité vérifiée').waitFor();
  await capturer(telLea, '180-apprenant-moi-verifiee');
  verifier(/Identité vérifiée mar\. 17 nov\., 9 h 0\d · par Awa Diallo/.test(await texteDe(telLea)) && !(await leQr(telLea).count()), 'son réseau revient : « Moi » dit quand et par qui, et le QR n’est plus là');

  // Inès tend son téléphone, alors que l'écran attend Noah.
  await ouvrirMoi(telInes);
  await leQr(telInes).waitFor();
  await viser(telAwa, telInes);
  await attendreLeNom(telAwa, 'Inès Roux');
  await telAwa.waitForTimeout(1200);
  verifier((await enTete(telAwa)) === '3 à vérifier sur 4' && (await lesPas(telAwa)) === 'Son téléphone est lu / 2 Regarde sa pièce d’identité', 'le QR d’Inès amène à son nom : sa pièce d’identité se regarde d’abord, et rien ne se valide seul');
  await telAwa.click('.touche[data-geste="valider"]');
  await attendreLeNom(telAwa, 'Yanis Haddad');
  verifier((await enTete(telAwa)) === '2 à vérifier sur 4', 'la touche la vérifie, et l’écran passe à la suivante');
  await unNouveauQr(telInes);
  await viser(telAwa, telInes);
  await telAwa.waitForTimeout(1200);
  verifier(!(await telAwa.locator('.erreur').count()), 'le téléphone d’Inès, encore devant la caméra, ne dit rien de plus');
  // Léa, déjà vérifiée, tend encore le sien : une photo d'avant, encore fraîche.
  await viserUnTexte(telAwa, lea.montrer_son_telephone(code, horloge()));
  await telAwa.getByText('L’identité de Léa Martin est déjà vérifiée.').waitFor();
  await jusqua(() => lettresPour(lea, 'identite').length === 2, 'la vérification redite à Léa');
  verifier((await leNom(telAwa)) === 'Yanis Haddad', 'quelqu’un de déjà vérifié : l’écran le dit, et sa vérification lui est redite');

  // Awa vérifie Yanis, et ferme l'app aussitôt.
  await ouvrirMoi(telYanis);
  await leQr(telYanis).waitFor();
  await viser(telAwa, telYanis);
  await attendreLeNom(telAwa, 'Noah Petit');
  await eteindre('awa');
  await avancer(40_000);
  const attendait = !lettresPour(yanis, 'identite').length;
  await rallumer('awa');
  await telAwa.click('[data-geste="voirLesNoms"]');
  await telYanis.getByText('Identité vérifiée').waitFor();
  verifier(attendait, 'l’app fermée avant les trente secondes : la vérification part à la prochaine ouverture');

  // Yanis corrige son nom : il se vérifie de nouveau.
  await telYanis.click('[data-geste="corrigerNom"]');
  verifier((await texteDe(telYanis)).includes('Il faudra vérifier de nouveau ton identité.'), 'avant de corriger son nom, Yanis lit qu’il faudra vérifier de nouveau son identité');
  await capturer(telYanis, '181-apprenant-nom-identite');
  await telYanis.fill('#nom', 'Haddad-Roux');
  await telYanis.locator('.touche').click();
  await avancer(31_000);
  await leQr(telYanis).waitFor();
  await telAwa.locator(`[data-cle="${yanis.cle()}"]`, { hasText: 'identité à vérifier' }).waitFor();
  verifier((await telAwa.getByText('identité à vérifier').count()) === 2, 'son nom corrigé, « Moi » montre de nouveau le QR, et l’appel le compte parmi ceux à vérifier');
  await telAwa.click(`[data-cle="${yanis.cle()}"]`);
  await telAwa.click('[data-geste="verifierIdentite"]');
  await attendreLeNom(telAwa, 'Yanis Haddad-Roux');
  await viser(telAwa, telYanis);
  await attendreLeNom(telAwa, 'Noah Petit');
  await avancer(31_000);
  await telYanis.getByText('Identité vérifiée').waitFor();
  await eteindre('yanis');
  await rallumer('yanis');
  await telYanis.getByText('Tout est parti').waitFor();
  await telYanis.waitForTimeout(500);
  await ouvrirMoi(telYanis);
  const chezYanis = (await classeDe('yanis')).identites.map((i) => `${i.prenom} ${i.nom}`);
  verifier((await telYanis.getByText('Identité vérifiée').count()) === 1 && chezYanis.join() === 'Yanis Haddad-Roux', 'Yanis rouvre l’app : les relais redonnent aussi sa vérification d’avant, et la dernière reste');

  // Une vérification ne vaut que signée par un responsable.
  await ouvrirMoi(telNoah);
  await leQr(telNoah).waitFor();
  const parYanis = yanis.verifier_identite(code, noah.montrer_son_telephone(code, horloge()), 'Noah', 'Petit', horloge());
  for (const identite of [parYanis, lettresPour(lea, 'identite')[0].identite]) await publierSur(relais, boiteDe(noah), coeur.sceller(noah.boite(), JSON.stringify({ v: 1, t: 'identite', code, identite })));
  const parJulien = julien.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'identites', identites: [parYanis] }), horloge());
  await publierSur(relais, boiteDe(awa), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'responsables', code, porte: (await classeDe('julien')).porte, passations: [], lettre: parJulien })));
  await telAwa.waitForTimeout(1500);
  verifier((await leQr(telNoah).count()) === 1 && (await enTete(telAwa)) === '1 à vérifier sur 4', 'une vérification que Yanis signe lui-même ne compte ni chez Noah ni chez Awa');
  verifier(!(await classeDe('noah')).identites, 'et celle de Léa ne se garde pas chez Noah');

  // Une présence n'attend pas la vérification.
  await aLEntree(telNoah);
  await telNoah.click('[data-geste="signer"]');
  const encore = (await stocke(telAwa, 'awa', 'appels'))[code];
  for (const n of coeur.Appel.relire(encore.journal, encore.secret, awa).qr(await telAwa.evaluate(() => Date.now())).code) await telNoah.click(`[data-geste="chiffre"][data-n="${n}"]`);
  await telNoah.getByText('· reçue par Awa Diallo').waitFor();
  await aLEntree(telAwa);
  await telAwa.getByRole('heading', { name: '1 sur 4' }).waitFor();
  verifier((await laLigne(telAwa, 'Noah Petit').innerText()).includes('identité à vérifier'), 'Noah signe sa présence avant d’être vérifié : elle compte');
  await capturer(telAwa, '182-formateur-appel-reste-un');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await relais.fermer();
  await reseauDeLea.fermer();
}
conclure();
