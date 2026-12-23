// Ce que deviennent les identités vérifiées. Léa et Yanis l'ont été il y a une semaine, Inès aussi, mais
// sous un nom qu'elle a corrigé depuis. Sandrine, du centre, entre dans la classe et l'apprend. Awa finit la
// classe, puis les PDF disent qui a vérifié qui. Après un mois d'absence, Julien rattrape tout.
//
// Les vérifications d'avant se posent dans le stockage, déjà faites : identite.mjs les joue.
//
// npm run construire, puis npm run identite-preuves.

import { lancerRelais } from '../outils/relais.mjs';
import { TEL, coeur, enPdf, enregistre, horloge, lancerLeNavigateur, pages, regler, serveur, uneClasse } from './banc.mjs';
import { agrandir, auSuivi, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, envoyerASigner, eteindre, filmer, jusqua, lireEtSigner, ouvrirUnAppareil } from './banc.mjs';
import { pagesDuPdf, photoDuQr, rallumer, seRecouvrent, simulerUneCamera, texteDe, tropPetits, verifier } from './banc.mjs';

const a = (quand) => new Date(`${quand}:00+01:00`).getTime();
const LUNDI_9 = a('2026-11-09T09:10');
regler(a('2026-11-17T09:10'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, lea, yanis, ines, noah] = Array.from({ length: 7 }, () => new coeur.Appareil());
const FORMATEURS = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]];
const classe = uneClasse('BTS SIO 2', FORMATEURS, [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis], ['Inès', 'Leroux', ines], ['Noah', 'Petit', noah]], a('2026-11-02T09:00'));
const { code, membres } = classe;
const porte = classe.signerLaPorte(FORMATEURS, LUNDI_9, ['identite-a-verifier']);
const parQui = [awa, julien, sandrine].map((x) => x.cle());
const gardee = (texte) => {
  const { cle, prenom, nom, par, quand } = coeur.lire_identite(code, texte, parQui);
  return { cle, prenom, nom, par, quand, texte };
};
const verifiee = (qui, prenom, nom, par, quand = LUNDI_9) => gardee(par.verifier_identite(code, qui.montrer_son_telephone(code, quand), prenom, nom, quand));
const [deLea, deYanis, dInes] = [verifiee(lea, 'Léa', 'Martin', awa), verifiee(yanis, 'Yanis', 'Haddad', julien), verifiee(ines, 'Inès', 'Leroux', awa)];
const noms = [ines.corriger_son_nom(code, 'Inès', 'Roux', a('2026-11-10T09:00'))];

const ouvrir = async (nom, cles, stockage, { options = TEL, ...reste } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles.secrets(), liste: LISTE, stockage, ...reste });
  page.setDefaultTimeout(15_000);
  return page;
};
const aLEntree = async (page) => {
  while (await page.locator('[data-geste="retour"]').count()) await page.click('[data-geste="retour"]');
};
const auxMembres = async (page) => {
  await aLEntree(page);
  await page.click('[data-geste="classe"]');
  await page.click('[data-onglet="membres"]');
};
const laLigne = (page, titre) => page.locator('.rangee', { hasText: titre }).first();
const lignes = async (page) => (await page.locator('.bloc', { hasText: 'apprenants' }).locator('.rangee').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).join(' / ');
const attendreLeNom = (page, nom) => page.getByRole('heading', { name: nom, exact: true }).waitFor();
const viserUnTexte = async (page, texte) => filmer(page, await photoDuQr(navigateur, texte));
const enTete = async (page) => (await page.locator('header .mono').textContent()).trim();
const allumees = (page) => page.evaluate(() => window.__camera.pistes.filter((p) => p.readyState === 'live').length);
/// Les vérifications dites à un responsable, lettre par lettre.
const lettresDIdentites = (cles) =>
  relais.gardes
    .filter((e) => e.tags.some(([sorte, valeur]) => sorte === 'x' && valeur === boiteDe(cles)))
    .map((e) => ({ octets: JSON.stringify(e).length, quand: e.created_at, l: JSON.parse(cles.ouvrir(e.content)) }))
    .filter(({ l }) => l.t === 'responsables')
    .map((x) => ({ ...x, contenu: JSON.parse(coeur.lire_entre_responsables(code, x.l.lettre, parQui).contenu) }))
    .filter(({ contenu }) => contenu.t === 'identites');
const pageDe = async (pdf, quoi) => (await pagesDuPdf(pdf.octets)).filter((t) => t.includes(quoi)).join(' ');

try {
  const reglement = await enPdf(navigateur, '<h1>Règlement intérieur</h1><p>L’apprenant suit tous les cours prévus à son emploi du temps.</p>');
  const telAwa = await ouvrir(
    'awa',
    awa,
    { classes: [{ ...classe.chezUnResponsable('chef'), porte, portePubliee: 0, noms, identites: [deLea, deYanis, dInes] }], moi: { prenom: 'Awa', nom: 'Diallo' } },
    { avant: simulerUneCamera },
  );

  // La caméra : un écran quitté puis rouvert avant qu'elle s'ouvre, puis une caméra refusée.
  await auxMembres(telAwa);
  await capturer(telAwa, '183-formateur-membres-identites');
  verifier(
    (await lignes(telAwa)) ===
      'Yanis Haddad depuis le lun. 2 nov. · identité vérifiée le lun. 9 nov. / Léa Martin depuis le lun. 2 nov. · identité vérifiée le lun. 9 nov. / Noah Petit depuis le lun. 2 nov. · identité à vérifier / Inès Roux avant : Inès Leroux · depuis le lun. 2 nov. · identité à vérifier',
    'hors de l’appel, « Membres » dit qui est vérifié, et quand. Inès a corrigé son nom depuis : à vérifier de nouveau',
  );
  await telAwa.evaluate(() => (window.__camera.delai = 500));
  const verifierNoah = () => telAwa.click(`[data-geste="verifierIdentite"][data-cle="${noah.cle()}"]`);
  await verifierNoah();
  await telAwa.click('[data-geste="retour"]');
  await verifierNoah();
  await telAwa.click('[data-geste="retour"]');
  await verifierNoah();
  await telAwa.locator('.viseur video').waitFor();
  await telAwa.waitForTimeout(700);
  const uneSeule = await allumees(telAwa);
  await telAwa.click('[data-geste="retour"]');
  verifier(uneSeule === 1 && (await allumees(telAwa)) === 0, `l’écran quitté et rouvert avant que la caméra s’ouvre : une seule s’allume (${uneSeule}), et « Retour » l’éteint`);
  await telAwa.evaluate(() => Object.assign(window.__camera, { delai: 0, refus: true }));
  await verifierNoah();
  await telAwa.getByText('La caméra ne s’ouvre pas').waitFor();
  await capturer(telAwa, '184-formateur-identite-sans-camera');
  const petits = [...(await tropPetits(telAwa)), ...(await seRecouvrent(telAwa))];
  verifier(
    !petits.length && (await texteDe(telAwa)).includes('Autorise la caméra pour ce site, dans les réglages de ton navigateur, puis rouvre cet écran.') && (await agrandir(telAwa, '184-formateur-identite-sans-camera-200')),
    'la caméra refusée : l’écran dit quoi faire, et ça tient à 200 %',
  );
  await telAwa.click('[data-geste="retour"]');
  await telAwa.evaluate(() => (window.__camera.refus = false));

  // Sandrine entre dans la classe : elle sait qui est vérifié.
  await telAwa.click('[data-geste="nommer"]');
  await telAwa.check('input[name="role"][value="centre"]');
  await telAwa.click('[data-geste="montrerInvitation"]');
  const invitation = await telAwa.locator('[data-lien]').getAttribute('data-lien');
  const telSandrine = await ouvrir('sandrine', sandrine, {}, { url: `/index.html#${invitation.split('#')[1]}` });
  await telSandrine.locator('#prenom').waitFor();
  await telSandrine.fill('#prenom', 'Sandrine');
  await telSandrine.fill('#nom', 'Robert');
  await telSandrine.click('[data-geste="demander"]');
  await aLEntree(telAwa);
  await telAwa.click('[data-geste="accepterAdjoint"]');
  await auxMembres(telSandrine);
  await telSandrine.getByText('identité vérifiée le').first().waitFor();
  verifier((await telSandrine.getByText('identité vérifiée le lun. 9 nov.').count()) === 2 && (await telSandrine.getByText('identité à vérifier').count()) === 2, 'Sandrine entre dans la classe : son téléphone sait qui est vérifié');

  // Un QR lu trop tôt : la pièce d'identité se cherche trois minutes.
  await auxMembres(telAwa);
  await verifierNoah();
  verifier((await enTete(telAwa)) === '2 à vérifier sur 4' && !(await telAwa.locator('.barre.maintenant').count()), 'hors de l’appel, la barre n’est pas celle de l’appel');
  await viserUnTexte(telAwa, ines.montrer_son_telephone(code, horloge()));
  await attendreLeNom(telAwa, 'Inès Roux');
  await avancer(3 * 60_000);
  await telAwa.click('.touche[data-geste="valider"]');
  await telAwa.getByText('Son QR a plus de deux minutes. Vise-le de nouveau.').waitFor();
  verifier((await enTete(telAwa)) === '2 à vérifier sur 4' && !(await telAwa.locator('.touche').count()), 'la pièce d’identité cherchée trois minutes : son QR a trop vieilli, l’écran demande de le viser de nouveau');
  // Personne n'attend plus : la caméra s'éteint, et « Annuler » la rallume.
  await viserUnTexte(telAwa, ines.montrer_son_telephone(code, horloge()));
  await attendreLeNom(telAwa, 'Noah Petit');
  await viserUnTexte(telAwa, noah.montrer_son_telephone(code, horloge()));
  await attendreLeNom(telAwa, 'Rien à vérifier');
  await capturer(telAwa, '185-formateur-identite-rien');
  const eteinte = (await allumees(telAwa)) === 0;
  await telAwa.click('[data-geste="annulerIdentite"]');
  await attendreLeNom(telAwa, 'Noah Petit');
  await telAwa.locator('.viseur video').waitFor();
  verifier(eteinte && (await allumees(telAwa)) === 1, 'toute la classe vérifiée : « Rien à vérifier », la caméra s’éteint, et « Annuler » la rallume');
  await telAwa.click('[data-geste="retour"]');
  await avancer(31_000);
  await telSandrine.getByText('avant : Inès Leroux · depuis le lun. 2 nov. · identité vérifiée le mar. 17 nov.').waitFor();

  // Un document signé, et une feuille : leurs PDF disent qui a vérifié qui.
  await aLEntree(telAwa);
  await auSuivi(telAwa);
  await envoyerASigner(telAwa, 'Règlement intérieur', reglement);
  const chez = (rang, identites) => ({ classes: [{ ...classe.chezUnApprenant(membres[rang]), porte, noms: rang === 2 ? noms : [], identites }] });
  const [telLea, telNoah] = [await ouvrir('lea', lea, chez(0, [deLea])), await ouvrir('noah', noah, chez(3))];
  await lireEtSigner(telLea);
  await lireEtSigner(telNoah);
  await telAwa.click('[data-geste="retour"]');
  await auSuivi(telAwa);
  await laLigne(telAwa, 'Règlement intérieur').getByText('2 sur 4').waitFor();
  await laLigne(telAwa, 'Règlement intérieur').click();
  const chezAwa = await pageDe(await enregistre(telAwa, `#pdf-${lea.cle()}`), 'Page de signature');
  const deNoah = await pageDe(await enregistre(telAwa, `#pdf-${noah.cle()}`), 'Page de signature');
  const DIT = 'Identité vérifiée face à face par Awa Diallo le lundi 9 novembre 2026 à 9 h 10, heure de Paris.';
  await telLea.click('[data-geste="documents"]');
  await telLea.locator('[data-geste="ouvrir"]', { hasText: 'Règlement' }).click();
  const chezLea = await enregistre(telLea, '.touche[data-geste="garder"]');
  verifier(chezAwa.includes(DIT) && (await pageDe(chezLea, 'Page de signature')).includes(DIT) && chezLea.octets.includes('opn-link·identite·v1'), 'le règlement signé par Léa dit qui a vérifié son identité, chez Awa comme chez Léa');
  verifier(deNoah.includes('Signé par Noah Petit') && !deNoah.includes('Identité vérifiée'), 'celui de Noah, pas encore vérifié, n’en dit rien');

  await aLEntree(telAwa);
  await telAwa.click('[data-geste="lancer"]');
  await telAwa.click(`[data-cle="${lea.cle()}"]`);
  await telAwa.click('[data-geste="ici"]');
  await telAwa.getByRole('heading', { name: '1 sur 4' }).waitFor();
  await telAwa.click('[data-geste="clore"]');
  await avancer(31_000);
  await telAwa.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="presences"]');
  await telAwa.click('button.case[data-feuille="2026-11-17 matin"]');
  const duJour = await enregistre(telAwa, '#exporter');
  const feuille = (await pagesDuPdf(duJour.octets)).join(' ');
  verifier(
    ['Identités vérifiées', 'Par Awa Diallo, le lundi 9 novembre 2026 : Léa Martin.', 'Par Julien Morel, le lundi 9 novembre 2026 : Yanis Haddad.', 'Par Awa Diallo, le mardi 17 novembre 2026 : Inès Roux.', 'Pas encore, quand ce PDF a été fait : Noah Petit.'].every((t) => feuille.includes(t)) &&
      duJour.octets.includes(deLea.texte) &&
      !duJour.octets.includes(dInes.texte),
    'la feuille du jour dit qui a vérifié chacun, et qui ne l’est pas encore, avec la dernière vérification de chacun',
  );

  // Un mois plus tard, les relais ont tout oublié. Awa rouvre l'app, puis Julien.
  await eteindre('awa');
  await avancer(31 * 86_400_000);
  const anciennes = lettresDIdentites(julien).length;
  // Une longue année : la classe a vu passer du monde, et une lettre ne porte pas plus de 64 Ko.
  const autres = Array.from({ length: 130 }, (_, n) => verifiee(new coeur.Appareil(), 'Personne', `Exemple ${n + 1}`, awa));
  await pages.awa.contexte.addInitScript((autres) => {
    if (location.protocol === 'about:' || localStorage.getItem('dites')) return;
    localStorage.setItem('dites', '1');
    const classes = JSON.parse(localStorage.getItem('opl_proto_awa_classes'));
    classes[0].identites.push(...autres);
    localStorage.setItem('opl_proto_awa_classes', JSON.stringify(classes));
  }, autres);
  await rallumer('awa');
  await jusqua(() => lettresDIdentites(julien).slice(anciennes).flatMap((l) => l.contenu.identites).length === 133, 'les identités redites à Julien');
  const redites = lettresDIdentites(julien).slice(anciennes);
  verifier(redites.length > 1 && redites.every((l) => l.octets < 64 * 1024), `cent trente-trois vérifications partent en ${redites.length} lettres, sous la limite des relais (${(Math.max(...redites.map((l) => l.octets)) / 1024).toFixed(1)} Ko au plus)`);
  const telJulien = await ouvrir('julien', julien, { classes: [{ ...classe.chezUnResponsable('adjoint'), porte }], moi: { prenom: 'Julien', nom: 'Morel' } });
  await auxMembres(telJulien);
  await telJulien.getByText('identité vérifiée le mar. 17 nov.').waitFor();
  verifier((await telJulien.getByText('identité vérifiée le lun. 9 nov.').count()) === 2 && (await telJulien.getByText('identité à vérifier').count()) === 1, 'Julien ouvre l’app un mois après, quand les relais ont oublié les lettres : Awa les a redites');

  // Awa éteint le réglage : ce qui est vérifié le reste.
  await auxMembres(telAwa);
  await telAwa.click('[data-geste="reglages"]');
  await telAwa.click('[data-reglage="identite-a-verifier"]');
  await telJulien.getByText('identité à vérifier').waitFor({ state: 'detached' });
  await capturer(telJulien, '186-formateur-membres-reglage-eteint');
  verifier((await telJulien.getByText('identité vérifiée').count()) === 3 && !(await telJulien.locator('[data-geste="verifierIdentite"]').count()), 'le réglage éteint : plus rien à vérifier, et ce qui l’a été reste dit');
  for (const tel of [telLea, telNoah]) {
    await aLEntree(tel);
    await tel.click('[data-geste="moi"]');
  }
  await jusqua(async () => !(await telNoah.locator('#telephone').count()), 'le QR de Noah qui part');
  verifier(!/identité/i.test(await texteDe(telNoah)) && (await texteDe(telLea)).includes('Identité vérifiée lun. 9 nov., 9 h 10 · par Awa Diallo'), 'chez Noah, plus de QR. Chez Léa, « Identité vérifiée » reste');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await relais.fermer();
}
conclure();
