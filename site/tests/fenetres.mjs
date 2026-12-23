// Plusieurs fenêtres côte à côte, chez un responsable : une seule au téléphone, l'entrée et la fenêtre
// ouverte à la tablette, « Mes cours » en plus quand elle est couchée, et à l'ordinateur. Awa fait
// l'appel sur sa tablette, qui tourne pendant l'écriture d'un message. À l'ordinateur, Awa change de
// classe, puis fait un cours entier au clavier, sans souris.
//
// npm run construire, puis npm run fenetres.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, avancer, capturer, capturerLEchec, coeur, conclure, horloge, lancerLeNavigateur, pages, regler, serveur, uneClasse, verifier } from './banc.mjs';
import { boiteDe, jusqua, ouvrirUnAppareil, publierSur, reseau, seRecouvrent, stocke, texteDe, tientEnLargeur } from './banc.mjs';

const TABLETTE = { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const COUCHEE = { width: 1180, height: 820 };

regler(new Date('2026-11-17T09:02:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const reseauDAwa = await reseau(relais);
const navigateur = await lancerLeNavigateur();

const [awa, julien, lea, ines, noah, yanis, tom, zoe, karim] = Array.from({ length: 9 }, () => new coeur.Appareil());
const LUNDI = new Date('2026-11-09T09:00:00+01:00').getTime();
const sio2 = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], [['Léa', 'Martin', lea], ['Inès', 'Roux', ines], ['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis]], LUNDI);
const sio1 = uneClasse('BTS SIO 1', [['Awa', 'Diallo', awa]], [['Tom', 'Garcia', tom], ['Zoé', 'Préau', zoe]], LUNDI);
// Awa suit aussi une formation, chez Karim.
const secours = uneClasse('Premiers secours', [['Karim', 'Benali', karim]], [['Awa', 'Diallo', awa]], LUNDI);

const ouvrir = async (nom, options, classes, principaux) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: awa.secrets(), liste: { principaux, secours: [] }, stockage: { classes, moi: { prenom: 'Awa', nom: 'Diallo' } } });
  page.setDefaultTimeout(15_000);
  return page;
};

/// Les fenêtres à l'écran, de gauche à droite, et ce qui n'y est qu'une fois.
const aLEcran = (page) =>
  page.evaluate(() => {
    const seVoit = (e) => e.getClientRects().length > 0;
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    const { activeElement: tenu } = document;
    const bas = document.querySelector('body > .bas').getBoundingClientRect();
    return {
      fenetres: [...document.querySelectorAll('.plan > .fen')]
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        .map((f) => f.querySelector('.barre-titre').textContent)
        .join(),
      touches: [...document.querySelectorAll('.touche')].filter(seVoit).map((t) => t.querySelector('span:not(.ic)').firstChild.textContent).join(),
      choisie: [...document.querySelectorAll('[data-place="entree"] [aria-current="true"]')].map((e) => e.querySelector('b').textContent).join(),
      faits: [...document.querySelectorAll('.faits')].filter(seVoit).map((f) => f.textContent.trim()).join(' | '),
      focus: `${tenu.matches('h1, h2') ? 'titre ' : ''}${tenu.value || tenu.textContent.trim()}`,
      seuls: document.querySelectorAll('main').length === 1 && document.querySelectorAll('h1').length === 1 && new Set(ids).size === ids.length,
      enBas: [...document.querySelectorAll('.fen')].every((f) => Math.abs(f.getBoundingClientRect().bottom - (bas.top - parseFloat(getComputedStyle(f.parentElement).paddingBottom))) < 1) && innerHeight - Math.max(...[...document.querySelectorAll('.faits')].map((f) => f.getBoundingClientRect().bottom)) < 24,
    };
  });
/// Les gestes plus petits que ça, en pixels : 44 au doigt, 32 à la souris.
const plusPetits = (page, taille) =>
  page.evaluate(
    (taille) =>
      [...document.querySelectorAll('button, a, .choix label')]
        .map((e) => [e.textContent.trim(), e.getBoundingClientRect()])
        .filter(([, r]) => r.width > 0 && (r.width < taille || r.height < taille))
        .map(([t, r]) => `${t} ${Math.round(r.width)} × ${Math.round(r.height)}`),
    taille - 0.5,
  );
const defauts = async (page, taille) => {
  const { seuls, enBas } = await aLEcran(page);
  return [
    ...(await plusPetits(page, taille)),
    ...(await seRecouvrent(page)),
    ...((await tientEnLargeur(page)) ? [] : ['ça sort en largeur']),
    ...(enBas ? [] : ['les fenêtres ne vont pas jusqu’en bas']),
    ...(seuls ? [] : ['deux fois le même nom, ou deux écrans principaux']),
  ];
};
const seTient = async (page, nom, quoi, taille = 44) => {
  await capturer(page, nom);
  const vus = await defauts(page, taille);
  verifier(!vus.length, `${quoi} : des gestes de ${taille} pixels au moins, rien ne sort des fenêtres, et rien n’y est en double (${vus.join(', ') || 'tout y est'})`);
};

const aGauche = (page) => page.locator('[data-place="entree"]');
const aDroite = (page) => page.locator('[data-place="ouverte"]');
const ligne = (page, nom) => aGauche(page).locator('.rangee', { hasText: nom });
const tailler = async (page, width, height) => {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(150);
};
const laSaisie = (page, selecteur) => page.locator(selecteur).evaluate((e) => [e.value, e.selectionStart, e === document.activeElement].join());

try {
  const tab = await ouvrir('tablette', TABLETTE, [sio2.chezUnResponsable('chef'), sio1.chezUnResponsable('chef')], reseauDAwa.urls);
  await aDroite(tab).getByText('Où en est chacun').waitFor();
  await seTient(tab, '246-tablette-cours', 'La tablette debout');
  let vu = await aLEcran(tab);
  const surUneLigne = await tab.locator('.onglets a').evaluateAll((a) => a.length === 5 && a.every((x) => x.offsetTop === a[0].offsetTop));
  verifier(vu.fenetres === 'Centre Exemple,Classe' && vu.touches === 'Lancer l’appel' && vu.faits === 'Tout est parti' && vu.focus === 'titre Centre Exemple' && surUneLigne, `deux fenêtres : le cours à gauche, la classe à droite, ses cinq onglets sur une ligne, une seule touche, une seule ligne de faits, et le focus sur le cours (${JSON.stringify(vu)})`);

  // Autant de fenêtres que l'écran en tient.
  const vues = [];
  for (const [largeur, hauteur] of [[390, 844], [599, 900], [600, 900], [900, 700], [901, 700], [1180, 820]]) {
    await tailler(tab, largeur, hauteur);
    vues.push(`${largeur} : ${(await aLEcran(tab)).fenetres.split(',').filter(Boolean).length || 1}`);
  }
  verifier(vues.join(', ') === '390 : 1, 599 : 1, 600 : 2, 900 : 2, 901 : 3, 1180 : 3', `une fenêtre sous 600 pixels, deux à partir de 600, trois à partir de 901 (${vues.join(', ')})`);
  verifier((await tab.locator('.menu a').allTextContents()).join() === 'Classe,Messages,Moi', '« Mes cours », ouvert à gauche, n’est plus dans le menu');
  await tab.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await tailler(tab, 1180, 821);
  verifier((await tab.locator('.plan').count()) === 0 && (await tientEnLargeur(tab)), 'le texte agrandi à 200 % : une seule fenêtre, à la même largeur');
  await tab.evaluate(() => (document.documentElement.style.fontSize = ''));

  // Chaque onglet, et ce qui s'y ouvre, dans la fenêtre la plus étroite.
  await tailler(tab, 600, 900);
  const serres = [];
  const regarder = async (quoi) => serres.push(...(await defauts(tab, 44)).map((d) => `${quoi} : ${d}`));
  for (const onglet of ['fil', 'suivi', 'presences', 'documentation', 'membres']) {
    await tab.click(`[data-onglet="${onglet}"]`);
    await tab.locator(`[data-onglet="${onglet}"].ici`).waitFor();
    await regarder(onglet);
  }
  for (const geste of ['inviter', 'tuteurs', 'nommer', 'reglages', 'passer']) {
    await aDroite(tab).locator(`[data-geste="${geste}"]`).first().click();
    await aDroite(tab).locator('[data-geste="retour"]').waitFor();
    await regarder(geste);
    await tab.click('[data-geste="retour"]');
    await tab.locator('.onglets').waitFor();
  }
  verifier(!serres.length, `à 600 pixels, les cinq onglets et cinq fenêtres tiennent dans leur moitié (${serres.join(' ; ') || 'rien ne sort'})`);

  // L'appel : les gestes d'Inès à côté de la liste, puis la tablette tourne.
  await tailler(tab, 820, 1180);
  await tab.click('[data-onglet="suivi"]');
  await tab.click('.touche[data-geste="lancer"]');
  await aGauche(tab).getByText('0 sur 4').waitFor();
  const appelGarde = (await stocke(tab, 'tablette', 'appels'))[sio2.code];
  const appel = coeur.Appel.relire(appelGarde.journal, appelGarde.secret, awa);
  const signe = (x) => publierSur(relais, boiteDe(awa), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'presence', presence: x.signer_code(appel.seance(), appel.qr(horloge()).code, horloge()) })));
  await ligne(tab, 'Inès Roux').click();
  await seTient(tab, '247-tablette-appel', 'Pendant l’appel');
  vu = await aLEcran(tab);
  verifier(vu.fenetres === 'Centre Exemple,Inès Roux' && vu.choisie === 'Inès Roux' && vu.touches === 'Clore et signer' && vu.focus === 'titre Inès Roux', `les gestes d’Inès s’ouvrent à droite : sa ligne est choisie, « Clore et signer » reste, et le focus va à la fenêtre (${JSON.stringify(vu)})`);
  await tailler(tab, COUCHEE.width, COUCHEE.height);
  await seTient(tab, '248-tablette-couchee-appel', 'La tablette couchée');
  vu = await aLEcran(tab);
  verifier(vu.fenetres === 'Mes cours,Centre Exemple,Inès Roux' && vu.choisie === 'Inès Roux', `la tablette tourne : Inès reste ouverte, sa ligne reste choisie, et « Mes cours » vient à gauche (${JSON.stringify(vu)})`);
  await tab.getByText('Signer sur ma tablette').click();
  await aGauche(tab).getByText('1 sur 4').waitFor();
  vu = await aLEcran(tab);
  verifier(vu.fenetres === 'Mes cours,Centre Exemple,Classe' && /^Inès Roux.*sur ta tablette · 9:02$/.test(vu.focus) && !vu.choisie, `Inès a signé : la fenêtre se ferme, et le focus revient à sa ligne (${JSON.stringify(vu)})`);

  // Un message en cours d'écriture : une présence arrive, la tablette tourne, on va voir Noah.
  await tab.click('[data-geste="messages"]');
  await tab.fill('#chercher', 'yan');
  await aDroite(tab).locator('[data-geste="ecrire"]').click();
  await tab.fill('#message', 'Bonjour Yanis, tu viens ?');
  await tab.locator('#message').evaluate((e) => e.setSelectionRange(14, 14));
  await signe(lea);
  await aGauche(tab).getByText('2 sur 4').waitFor();
  const pendantLAppel = await laSaisie(tab, '#message');
  await tailler(tab, 820, 1180);
  const apresAvoirTourne = await laSaisie(tab, '#message');
  verifier(pendantLAppel === 'Bonjour Yanis, tu viens ?,14,true' && apresAvoirTourne === pendantLAppel, `Léa signe, puis la tablette tourne : le message en cours, son curseur et le focus restent (${pendantLAppel} / ${apresAvoirTourne})`);
  await capturer(tab, '249-tablette-message');
  await tab.click('[data-geste="messages"]');
  await tab.locator('#chercher').waitFor();
  await ligne(tab, 'Noah Petit').click();
  await aDroite(tab).locator('[data-geste="retard"]').click();
  await aGauche(tab).getByText('retard noté à 9:02').waitFor();
  await tab.click('[data-geste="messages"]');
  await tab.fill('#chercher', 'yan');
  await aDroite(tab).locator('[data-geste="ecrire"]').click();
  verifier((await tab.inputValue('#message')) === 'Bonjour Yanis, tu viens ?', 'Awa passe de « Messages » à Noah, note son retard, et le message à Yanis l’attend');
  await tab.click('[data-geste="moi"]');
  await tab.click('[data-geste="corrigerNom"]');
  await tab.fill('#nom', 'Diallo-S');
  await signe(noah);
  await aGauche(tab).getByText('3 sur 4').waitFor();
  verifier((await laSaisie(tab, '#nom')) === 'Diallo-S,8,true', 'Noah signe pendant qu’Awa corrige son nom : la liste avance, et le champ garde ce qui est tapé');
  await tab.click('[data-geste="retour"]');
  await tab.click('[data-geste="retour"]');

  // Une demande à moitié écrite revient quand on ferme ce qui l'a recouverte.
  await tab.click('[data-geste="nouvelleDemande"]');
  await tab.fill('#titre', 'Attestation d’assurance');
  await ligne(tab, 'Yanis Haddad').click();
  await aDroite(tab).locator('[data-geste="ici"]').waitFor();
  await tab.click('[data-geste="retour"]');
  await tab.locator('#titre').waitFor();
  vu = await aLEcran(tab);
  verifier((await tab.inputValue('#titre')) === 'Attestation d’assurance' && !vu.choisie && vu.touches === 'Envoyer aux 4', `la demande à moitié écrite revient avec son texte, sa touche, et aucune ligne choisie (${JSON.stringify(vu)})`);
  await tab.click('[data-geste="retour"]');
  await tab.locator('.onglets').waitFor();
  await tab.click('[data-geste="nouvelleDemande"]');
  verifier((await tab.inputValue('#titre')) === '', '« Retour » l’abandonne, comme au téléphone');
  await tab.click('[data-geste="classe"]');
  await tab.locator('.onglets').waitFor();

  // Sans réseau, la ligne de faits le dit une fois pour les deux fenêtres.
  await pages.tablette.contexte.setOffline(true);
  reseauDAwa.couper();
  await ligne(tab, 'Yanis Haddad').click();
  await aDroite(tab).locator('[data-geste="ici"]').click();
  await jusqua(async () => /^Pas de réseau · \d envois? attend(ent)?$/.test((await aLEcran(tab)).faits), 'une seule ligne de faits, sans réseau');
  await pages.tablette.contexte.setOffline(false);
  reseauDAwa.retablir();
  await jusqua(async () => (await aLEcran(tab)).faits === 'Ton ordinateur montre le QR à la salle', 'tout est parti');
  verifier(true, 'sans réseau, une seule ligne dit ce qui attend, pour les deux fenêtres');
  await tab.click('.touche[data-geste="clore"]');
  await aGauche(tab).locator('.bas [data-geste="annuler"]').waitFor();
  await seTient(tab, '250-tablette-clos', 'La feuille close, à la tablette');
  verifier((await aLEcran(tab)).touches === '' && (await tab.locator('.fen .bas .faits').count()) === 0, 'rien n’est dû : pas de touche, et « Annuler la clôture » reste avec le cours');

  // L'ordinateur : trois fenêtres, et la barre du haut.
  const ordi = await ouvrir('ordi', ORDI, [sio2.chezUnResponsable('chef'), sio1.chezUnResponsable('chef'), secours.chezUnApprenant(secours.membres[0])], [relais.url]);
  await aDroite(ordi).getByText('Où en est chacun').waitFor();
  await seTient(ordi, '251-ordinateur-cours', 'L’ordinateur', 32);
  vu = await aLEcran(ordi);
  verifier(vu.fenetres === 'Mes cours,Le cours,Classe' && vu.touches === 'Lancer l’appel' && /^Centre Exemple mar\. 17 nov\. · 9 h 02 · Awa Diallo Messages Moi/i.test(await texteDe(ordi)), `« Mes cours » à gauche, le cours au milieu, la classe à droite, et le centre, l’heure et les entrées en haut (${JSON.stringify(vu)})`);
  const rangees = () => ordi.locator('.cote .rangee b').allTextContents();
  const avant = (await rangees()).join();
  await aDroite(ordi).locator('[data-onglet="membres"]').click();
  await aDroite(ordi).locator('[data-geste="inviter"]').click();
  await ordi.locator('.cote .rangee', { hasText: 'BTS SIO 1' }).click();
  await aGauche(ordi).locator('h2', { hasText: 'BTS SIO 1' }).waitFor();
  vu = await aLEcran(ordi);
  verifier(vu.fenetres === 'Mes cours,Le cours,Classe' && vu.focus === 'titre Le cours' && (await aDroite(ordi).getByText('BTS SIO 1 · 2 apprenants').count()) === 1, `une autre classe : ses deux fenêtres s’ouvrent, l’invitation de la première se ferme, et le focus va au cours (${JSON.stringify(vu)})`);
  verifier((await rangees()).join() === avant && (await ordi.locator('.cote .rangee.ici b').textContent()) === 'BTS SIO 1', 'dans « Mes cours », la classe choisie change, pas l’ordre');
  await ordi.locator('.cote .rangee', { hasText: 'BTS SIO 2' }).click();
  await aGauche(ordi).locator('h2', { hasText: 'BTS SIO 2' }).waitFor();
  verifier((await aLEcran(ordi)).fenetres === 'Mes cours,Le cours,Classe', 'de retour dans la première, son invitation ne s’est pas rouverte');
  await ordi.click('.cote [data-geste="creer"]');
  await ordi.fill('#classe', 'BTS SIO 3');
  await seTient(ordi, '252-ordinateur-creer', '« Créer une classe », à droite', 32);
  vu = await aLEcran(ordi);
  await tailler(ordi, 820, 800);
  verifier(vu.fenetres === 'Mes cours,Le cours,Créer une classe' && vu.touches === 'Créer la classe' && (await laSaisie(ordi, '#classe')) === 'BTS SIO 3,9,true', `la fenêtre rétrécit pendant qu’on tape : le nom de la classe reste (${await laSaisie(ordi, '#classe')})`);
  await tailler(ordi, 1280, 800);
  await ordi.click('[data-geste="retour"]');
  await ordi.click('.cote [data-geste="creer"]');
  await ordi.locator('#classe').waitFor();
  await ordi.click('[data-geste="retour"]');
  verifier((await aLEcran(ordi)).focus === 'Créer une classe', '« Retour » rend le focus au bouton qui avait ouvert la fenêtre');

  // La formation d'Awa : là, Awa est apprenant, et cette classe a une seule fenêtre à côté de « Mes cours ».
  await ordi.locator('.cote .rangee', { hasText: 'Premiers secours' }).click();
  await ordi.locator('.semaine').waitFor();
  await seTient(ordi, '253-ordinateur-apprenant', 'La classe où Awa est apprenant', 32);
  vu = await aLEcran(ordi);
  await tailler(ordi, 820, 800);
  verifier(
    vu.fenetres.split(',').length === 2 && vu.focus === `titre ${vu.fenetres.split(',')[1]}` && (await ordi.locator('.plan').count()) === 0 && (await ordi.locator('[data-geste="mesClasses"]').count()) === 1,
    `cette classe n’a pas de fenêtre de cours : elle s’ouvre à côté de « Mes cours », prend le focus, et reste seule sur un écran étroit (${JSON.stringify(vu)})`,
  );
  await tailler(ordi, 1280, 800);

  // Le cours de BTS SIO 1, au clavier. À chaque arrêt, le focus se voit : un trait de 2 pixels.
  const sansTrait = new Set();
  const tabuler = async (selecteur) => {
    for (let n = 0; n < 80; n++) {
      await ordi.keyboard.press('Tab');
      const ici = await ordi.evaluate((s) => {
        const e = document.activeElement;
        if (e === document.body) return { trait: true };
        const { outlineStyle, outlineWidth } = getComputedStyle(e.closest('.choix label') ?? e);
        return { arrive: e.matches(s), quoi: e.textContent.trim() || e.id, trait: outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2 };
      }, selecteur);
      if (!ici.trait) sansTrait.add(ici.quoi);
      if (ici.arrive) return;
    }
    throw new Error(`Le clavier n’atteint pas ${selecteur}`);
  };
  const entrer = async (selecteur) => {
    await tabuler(selecteur);
    await ordi.keyboard.press('Enter');
  };
  await entrer(`.cote [data-code="${sio1.code}"]`);
  await entrer('.touche[data-geste="lancer"]');
  await aGauche(ordi).getByText('0 sur 2').waitFor();
  await entrer(`[data-geste="nom"][data-cle="${tom.cle()}"]`);
  await entrer('[data-geste="ici"]');
  await aGauche(ordi).getByText('1 sur 2').waitFor();
  verifier(/^Tom Garcia/.test((await aLEcran(ordi)).focus), 'au clavier : Tom signe sur l’ordinateur, et le focus revient à sa ligne');
  await capturer(ordi, '254-ordinateur-appel-clavier');
  await entrer('.touche[data-geste="clore"]');
  await aGauche(ordi).getByText('Clos et signé').waitFor();
  await entrer('[data-onglet="fil"]');
  await tabuler('#annonce');
  await ordi.keyboard.type('Demain, on commence à dix heures.');
  await entrer('[data-geste="publier"]');
  await ordi.locator('[data-geste="annulerAnnonce"]').waitFor();
  await entrer('[data-onglet="suivi"]');
  await entrer('[data-geste="nouvelleDemande"]');
  await tabuler('#titre');
  await ordi.keyboard.type('Attestation d’assurance');
  await entrer('.touche[data-geste="partir"]');
  await ordi.locator('[data-geste="annulerLaDemande"]').waitFor();
  await entrer('.barre [data-geste="moi"]');
  await tabuler('input[name="theme"]');
  await ordi.keyboard.press('ArrowDown');
  await ordi.keyboard.press('ArrowDown');
  await seTient(ordi, '255-ordinateur-moi-sombre', '« Moi », en sombre', 32);
  verifier((await stocke(ordi, 'ordi', 'theme')) === 'sombre' && (await texteDe(ordi)).includes('Comme l’ordinateur'), 'le thème se choisit aux flèches');
  await entrer('[data-geste="retour"]');
  verifier((await aLEcran(ordi)).focus === 'Moi' && !sansTrait.size, `un cours entier sans souris, et le focus se voit partout (${[...sansTrait].join(', ') || 'partout'})`);
  const LE_FIL = coeur.etiquette_du_fil(sio1.fil);
  const surLeFil = () => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === LE_FIL)).map((e) => coeur.dechiffrer_du_fil(sio1.fil, e.content).split('\n')[0]);
  await avancer(31_000);
  await jusqua(() => ['opn-link·annonce·v1', 'opn-link·demande·v1'].every((t) => surLeFil().includes(t)), 'l’annonce et la demande, parties sur le fil');
  verifier(true, 'l’annonce et la demande écrites au clavier partent à la classe');

  // BTS SIO 1 a cours l'après-midi. À l'heure dite, l'app le montre à celui qui revient, sauf s'il écrivait.
  await ordi.locator('.cote .rangee', { hasText: 'BTS SIO 2' }).click();
  await ordi.click('[data-onglet="fil"]');
  await ordi.fill('#annonce', 'La salle change');
  await avancer(new Date('2026-11-17T12:45:00+01:00') - horloge());
  const revenir = () => ordi.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await revenir();
  const enEcrivant = `${await laSaisie(ordi, '#annonce')},${await ordi.locator('.cote .rangee.ici b').textContent()}`;
  await ordi.click('.barre [data-geste="moi"]');
  await ordi.click('[data-geste="corrigerNom"]');
  await ordi.fill('#nom', 'Diallo-Sow');
  await avancer(60_000);
  await ordi.locator('.barre', { hasText: 'Awa Diallo' }).getByText(/12\sh\s46/).waitFor();
  verifier((await laSaisie(ordi, '#nom')) === 'Diallo-Sow,10,true', 'une minute passe pendant qu’Awa corrige son nom : l’heure avance, et le champ garde ce qui est tapé');
  for (let n = 0; n < 2; n++) await ordi.click('[data-geste="retour"]');
  await ordi.click('[data-onglet="suivi"]');
  await revenir();
  await jusqua(async () => (await ordi.locator('.cote .rangee.ici b').textContent()) === 'BTS SIO 1', 'la classe qui a cours');
  verifier(enEcrivant === 'La salle change,15,true,BTS SIO 2', `l’app ne change pas de classe au milieu d’un message, et montre ensuite celle qui a cours (${enEcrivant})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  await reseauDAwa.fermer();
  serveur.close();
}
conclure();
