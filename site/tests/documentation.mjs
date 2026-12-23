// La documentation de la classe, un lundi. Awa y dépose un cours en PDF, un TP en DOCX et le lien d'une
// vidéo trop lourde, puis un corrigé pour les responsables seulement. Léa les ouvre sur son téléphone,
// et les relit sans réseau. Julien a tout reçu, et retire un support d'Awa. Noah en glisse un faux.
//
// npm run construire, puis npm run documentation.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, adresses, choisirUnFichier, coeur, enregistre, horloge, lancerLeNavigateur, regler, serveur, site, uneClasse } from './banc.mjs';
import { agrandir, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, enPdf, gardesDe, jusqua, ouvrirUnAppareil, pages, publierSur, reseau, seRecouvrent, tientEnLargeur, texteDe, tropPetits, verifier } from './banc.mjs';

regler(new Date('2026-11-16T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const reseauDeLea = await reseau(relais);
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, lea, noah] = Array.from({ length: 4 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const classe = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], [['Léa', 'Martin', lea], ['Noah', 'Petit', noah]], LUNDI_9);
const [deLea, deNoah] = classe.membres;
const ouvrir = async (nom, cles, stockage, options = TEL, liste = LISTE) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles.secrets(), liste, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};

const LE_FIL = coeur.etiquette_du_fil(classe.fil);
const sous = (etiquette) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === etiquette));
const surLeFil = () => sous(LE_FIL).map((e) => coeur.dechiffrer_du_fil(classe.fil, e.content));
const supportsDe = async (nom) => (await classeDe(nom)).supports ?? [];
const leSupport = async (nom, titre) => (await supportsDe(nom)).find((s) => s.titre === titre);
const laLigne = (page, titre) => page.locator('.rangee', { hasText: titre }).first();
/// Celle d'un support déposé, chez un responsable. Celui qui attend de partir a la sienne aussi.
const depose = (page, titre) => page.locator('[data-geste="deplierLeSupport"]', { hasText: titre });
const depliee = (page, titre) => page.locator('.rangee', { hasText: titre }).locator('+ .depliee');
const lesTitres = (page) => page.locator('.liste .rangee b').allInnerTexts();
const sesFichiers = async (nom) => [...(await gardesDe(nom, 'fichiers')).values()];
const aLaDocumentation = async (page) => {
  await page.click('[data-geste="classe"]');
  await page.click('[data-onglet="documentation"]');
};
/// Dépose un support, et laisse passer les trente secondes.
const deposer = async (page, titre, { fichier, sorte, octets, lien, reserve }) => {
  await page.click('.touche[data-geste="deposer"]');
  if (lien) {
    await page.click('[data-geste="coller"]');
    await page.fill('#lien', lien);
  } else await choisirUnFichier(page, '[data-geste="joindre"]', fichier, octets, sorte);
  await page.fill('#titre', titre);
  if (reserve) await page.check('input[name="pour"][value="responsables"]');
  await page.click('.touche[data-geste="partir"]:not(.attend)');
  await page.locator('[data-geste="annulerLeSupport"]').waitFor();
  await avancer(31_000);
  await depose(page, titre).waitFor();
};

const COURS = 'Chapitre 5. Le routage';
const TP = 'TP 3. L’adressage IP';
const VIDEO = 'Vidéo du cours 4';
const CORRIGE = 'Corrigé du TP 3';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

try {
  const cours = await enPdf(navigateur, '<h1>Le routage</h1><p>Un routeur relie deux réseaux, et choisit par où passe chaque paquet.</p>');
  const corrige = await enPdf(navigateur, '<h1>Corrigé</h1><p>Le masque est 255.255.255.0.</p>');
  // L'app ne lit pas un DOCX : ses octets n'ont pas à en être un.
  const tp = Buffer.from('PK\u0003\u0004 TP 3, adressage IP. '.repeat(2_000));

  // « Documentation », vide, au bout des onglets de la classe.
  const telAwa = await ouvrir('awa', awa, { classes: [classe.chezUnResponsable('chef')], moi: { prenom: 'Awa', nom: 'Diallo' } });
  await aLaDocumentation(telAwa);
  await capturer(telAwa, '206-formateur-documentation-vide');
  const surUneLigne = async (largeur) => {
    await telAwa.setViewportSize({ width: largeur, height: 640 });
    const hauts = await telAwa.locator('.onglets a').evaluateAll((onglets) => onglets.map((o) => o.getBoundingClientRect().top));
    return hauts.length === 5 && new Set(hauts).size === 1 && !(await tropPetits(telAwa)).length && (await tientEnLargeur(telAwa));
  };
  verifier((await surUneLigne(360)) && (await surUneLigne(390)) && (await agrandir(telAwa, '206b-formateur-documentation-200')), 'les cinq onglets de la classe tiennent sur une ligne à 360 et à 390 pixels, et rien ne sort de l’écran à 200 %');
  verifier(/Pas encore de support\. Ajoute un fichier ou un lien : la classe le retrouve ici jusqu’à sa fermeture\. Retour Ajouter un support/.test(await texteDe(telAwa)), 'vide, la documentation dit quoi faire');

  // Ce qui empêche d'ajouter un support se dit sous chaque champ.
  await telAwa.click('.touche[data-geste="deposer"]');
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText('Joins un fichier, ou colle un lien.').waitFor();
  await capturer(telAwa, '207-formateur-support-sans-rien');
  verifier((await telAwa.getByText('Donne-lui un titre.').count()) === 1, 'sans fichier ni titre, rien ne s’ajoute : l’écran dit les deux');
  await choisirUnFichier(telAwa, '[data-geste="joindre"]', 'vide.txt', Buffer.alloc(0), 'text/plain');
  await telAwa.getByText('Ce fichier est vide. Choisis-en un autre.').waitFor();
  verifier(await telAwa.locator('.touche').isDisabled(), 'un fichier vide ne s’ajoute pas');
  await telAwa.click('[data-geste="enlever"]');
  await telAwa.fill('#titre', '');
  await choisirUnFichier(telAwa, '[data-geste="joindre"]', 'cours-4-en-video.mp4', Buffer.alloc(1_000_001), 'video/mp4');
  await telAwa.getByText('Trop lourd pour partir d’ici : 1 Mo au plus. Range-le où le centre range ses fichiers, et colle son lien.').waitFor();
  const refus = [];
  for (const [colle, dit] of [['', 'Colle le lien ici.'], ['la vidéo du cours', 'Ce lien ne marche pas.'], ['javascript:alert(1)', 'Ce lien ne marche pas.'], ['https://awa:secret@drive.exemple.fr/v', 'Ce lien ne marche pas.']]) {
    await telAwa.fill('#lien', colle);
    await telAwa.click('.touche[data-geste="partir"]');
    refus.push((await telAwa.locator('.erreur', { hasText: dit }).count()) === 1 && (await telAwa.locator('#lien').inputValue()) === colle);
  }
  await capturer(telAwa, '208-formateur-support-trop-lourd');
  verifier(refus.every(Boolean) && (await telAwa.locator('#titre').inputValue()) === 'Cours 4 en video', `trop lourd, le champ du lien est là, le titre vient du fichier, et un faux lien ne passe pas (${refus.join(', ')})`);
  await telAwa.fill('#lien', 'drive.exemple.fr/cours/4?partage=oui');
  await telAwa.fill('#titre', VIDEO);
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText(/part à la classe dans 30\s/).waitFor();
  await telAwa.click('[data-geste="annulerLeSupport"]');
  verifier((await telAwa.locator('#lien').inputValue()) === 'https://drive.exemple.fr/cours/4?partage=oui' && (await telAwa.locator('#titre').inputValue()) === VIDEO, '« Annuler » rend le lien et le titre');
  await avancer(31_000);
  verifier(!surLeFil().length && !(await supportsDe('awa')).length, 'annulé, rien n’est parti');
  await telAwa.click('.touche[data-geste="partir"]');
  await avancer(31_000);
  await depose(telAwa, VIDEO).getByText('Toi · drive.exemple.fr').waitFor();

  // Un PDF. Son titre vient du nom du fichier, et se corrige.
  await telAwa.click('.touche[data-geste="deposer"]');
  await choisirUnFichier(telAwa, '[data-geste="joindre"]', 'chapitre-5-le-routage.pdf', cours);
  await telAwa.locator('.touche:not(.attend)').waitFor();
  const propose = await telAwa.locator('#titre').inputValue();
  await telAwa.fill('#titre', COURS);
  await capturer(telAwa, '209-formateur-support');
  const petits = await tropPetits(telAwa);
  verifier(propose === 'Chapitre 5 le routage' && !petits.length && !(await seRecouvrent(telAwa)).length && (await agrandir(telAwa, '209b-formateur-support-200')), `« Support » : le titre du fichier est proposé, des gestes de 44 pixels au moins (${petits.join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);
  verifier(/Toute la classe 2 apprenants Les responsables seulement Retour Ajouter pour les 2 apprenants/i.test(await texteDe(telAwa)), 'l’écran dit pour qui, avant d’ajouter (règle 1)');
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.click('[data-geste="annulerLeSupport"]');
  verifier((await telAwa.locator('.fichier').innerText()).includes('chapitre-5-le-routage.pdf') && (await telAwa.locator('#titre').inputValue()) === COURS, '« Annuler » rend aussi le fichier');
  await telAwa.click('.touche[data-geste="partir"]:not(.attend)');
  await telAwa.getByText(/part à la classe dans/).waitFor();
  await capturer(telAwa, '210-formateur-support-part');
  verifier((await telAwa.locator('[data-geste="deposer"]').count()) === 0, 'un support à la fois : le suivant attend que celui-ci soit parti');
  await avancer(31_000);
  await deposer(telAwa, TP, { fichier: 'tp-3-adressage.docx', sorte: DOCX, octets: tp });

  // Le corrigé ne va qu'aux responsables : ni le fil ni les boîtes des apprenants n'en disent rien.
  await jusqua(() => surLeFil().length === 3, 'les trois supports sur le fil');
  await deposer(telAwa, CORRIGE, { fichier: 'corrige-tp-3.pdf', octets: corrige, reserve: true });
  await capturer(telAwa, '211-formateur-documentation');
  const lettresA = (cles) => sous(boiteDe(cles)).map((e) => JSON.parse(cles.ouvrir(e.content)));
  await jusqua(() => lettresA(julien).length, 'la lettre à Julien');
  verifier(surLeFil().length === 3 && !lettresA(lea).length && !lettresA(noah).length && !surLeFil().some((t) => t.includes(CORRIGE)), 'le corrigé réservé aux responsables ne passe ni par le fil, ni chez les apprenants (règle 2)');
  verifier(/Toute la classe TP 3\. L’adressage IP Toi · DOCX · \d+ Ko Chapitre 5\. Le routage Toi · PDF · \d+ Ko Vidéo du cours 4 Toi · drive\.exemple\.fr Les responsables seulement Corrigé du TP 3 Toi · PDF · \d+ Ko/i.test(await texteDe(telAwa)), 'chez Awa, le dernier déposé d’abord, et ce qui est réservé à part');

  // Chez Léa. L'écran du jour n'en dit rien, « Classe » si. Le corrigé n'y est pas.
  const telLea = await ouvrir('lea', lea, { classes: [classe.chezUnApprenant(deLea)] }, TEL, { principaux: reseauDeLea.urls, secours: [] });
  await jusqua(async () => (await supportsDe('lea')).length === 3, 'les trois supports chez Léa');
  verifier((await telLea.locator('.touche').count()) === 0 && !/support|documentation/i.test(await texteDe(telLea)), 'un support ne se met pas en travers : l’écran du jour ne change pas');
  await telLea.click('[data-geste="classe"]');
  await laLigne(telLea, 'Documentation').getByText('3 supports de cours').waitFor();
  await capturer(telLea, '212-apprenant-classe-documentation');
  const envoyes = relais.gardes.length;
  await laLigne(telLea, 'Documentation').click();
  await laLigne(telLea, COURS).waitFor();
  await capturer(telLea, '213-apprenant-documentation');
  const petitsChezLea = await tropPetits(telLea);
  verifier(!petitsChezLea.length && !(await seRecouvrent(telLea)).length && (await agrandir(telLea, '213b-apprenant-documentation-200')), `« Documentation », chez l’apprenant : des lignes de 44 pixels au moins (${petitsChezLea.join(', ') || 'toutes'}), et rien ne sort de l’écran à 200 %`);
  verifier((await lesTitres(telLea)).join(' / ') === `${TP} / ${COURS} / ${VIDEO}` && !(await sesFichiers('lea')).length && !(await telLea.locator('#chercher').count()), 'elle voit les trois supports de la classe, et aucun fichier n’est encore sur son téléphone');
  const video = laLigne(telLea, VIDEO);
  verifier((await video.getAttribute('href')) === 'https://drive.exemple.fr/cours/4?partage=oui' && (await video.getAttribute('target')) === '_blank' && /noopener/.test(await video.getAttribute('rel')) && (await video.innerText()).includes('drive.exemple.fr'), 'le lien dit où il mène avant qu’on y touche, et s’ouvre à côté');

  // Elle ouvre le cours : son fichier vient, et lui seul. Personne n'en sait rien (règle 3).
  await laLigne(telLea, COURS).click();
  await telLea.locator('#feuilles', { hasText: 'Un routeur relie deux réseaux' }).waitFor();
  await capturer(telLea, '214-apprenant-support');
  verifier((await texteDe(telLea)).includes('Awa Diallo · PDF · ') && (await sesFichiers('lea')).length === 1 && (await sesFichiers('lea'))[0].equals(cours) && relais.gardes.length === envoyes, 'elle ouvre le cours dans l’app : lui seul est venu, et rien ne part de son téléphone (règle 3)');
  const sauve = await enregistre(telLea, '.touche[data-geste="enregistrer"]');
  verifier(sauve.nom === `${COURS}.pdf` && sauve.octets.equals(cours), `il s’enregistre sous son titre (${sauve.nom})`);
  await telLea.click('[data-geste="retour"]');
  await laLigne(telLea, COURS).waitFor();

  // Sans réseau, le cours se relit. Le TP attend, et arrive quand le réseau revient.
  await jusqua(() => telLea.evaluate(async () => !!(await caches.match('pdf/pdf.js'))), 'de quoi lire un PDF sans réseau');
  reseauDeLea.couper();
  await pages.lea.contexte.setOffline(true);
  await telLea.reload();
  await telLea.click('[data-geste="classe"]');
  await laLigne(telLea, 'Documentation').click();
  await laLigne(telLea, COURS).click();
  await telLea.locator('#feuilles', { hasText: 'Un routeur relie deux réseaux' }).waitFor();
  await telLea.click('[data-geste="retour"]');
  await laLigne(telLea, TP).click();
  await telLea.getByText('Pas de réseau. Le fichier arrivera dès qu’il revient.').waitFor();
  await capturer(telLea, '215-apprenant-support-sans-reseau');
  verifier(true, 'sans réseau, l’app rouvre le cours déjà lu, et dit ce que le TP attend (règle 7)');
  await pages.lea.contexte.setOffline(false);
  reseauDeLea.retablir();
  await telLea.getByText('Ce fichier s’ouvre dans une autre app. Enregistre-le pour le lire.').waitFor();
  await capturer(telLea, '216-apprenant-support-ailleurs');
  const leTp = await enregistre(telLea, '.touche[data-geste="enregistrer"]');
  verifier(leTp.nom === `${TP}.docx` && leTp.octets.equals(tp), `le réseau revient, le TP arrive, et s’enregistre pour s’ouvrir ailleurs (${leTp.nom})`);
  await telLea.click('[data-geste="retour"]');

  // Julien ouvre l'app plus tard : il a tout, le corrigé aussi, et ses fichiers viennent seuls.
  const ordiJulien = await ouvrir('julien', julien, { classes: [classe.chezUnResponsable('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } }, ORDI);
  await jusqua(async () => (await sesFichiers('julien')).length === 3, 'les trois fichiers chez Julien');
  await aLaDocumentation(ordiJulien);
  await laLigne(ordiJulien, CORRIGE).getByText('Awa Diallo · PDF').waitFor();
  await laLigne(ordiJulien, CORRIGE).click();
  await capturer(ordiJulien, '217-formateur-documentation-ordinateur');
  await depliee(ordiJulien, CORRIGE).locator('[data-geste="ouvrirLeSupport"]').click();
  await ordiJulien.locator('#feuilles canvas[data-dessinee]').first().waitFor();
  await ordiJulien.click('[data-geste="retour"]');
  await laLigne(ordiJulien, TP).click();
  const chezJulien = await enregistre(ordiJulien, `[data-geste="enregistrerLeSupport"]`);
  verifier((await lesTitres(ordiJulien)).length === 4 && chezJulien.nom === `${TP}.docx` && chezJulien.octets.equals(tp), 'chez Julien : les quatre supports et leurs fichiers, le corrigé s’ouvre, le TP s’enregistre d’un geste');

  // Il retire le TP d'Awa. Trente secondes pour annuler, puis il disparaît partout, avec son fichier.
  const retirer = () => depliee(ordiJulien, TP).locator('[data-geste="retirerLeSupport"]').click();
  await retirer();
  await laLigne(ordiJulien, TP).getByText(/sera retiré dans 30\s/).waitFor();
  await laLigne(ordiJulien, TP).locator('[data-geste="annulerRetrait"]').click();
  await avancer(31_000);
  await depliee(ordiJulien, TP).waitFor();
  verifier(!surLeFil().some((t) => t.startsWith('opn-link·retrait')), 'il annule : rien n’est retiré');
  await retirer();
  await laLigne(ordiJulien, TP).getByText(/sera retiré dans 30\s/).waitFor();
  await avancer(31_000);
  for (const page of [telAwa, telLea, ordiJulien]) await jusqua(async () => !(await lesTitres(page)).includes(TP), 'le TP disparu');
  await jusqua(async () => (await sesFichiers('lea')).length === 1 && (await sesFichiers('awa')).length === 2 && (await sesFichiers('julien')).length === 2, 'le fichier du TP effacé partout');
  verifier((await lesTitres(telLea)).length === 2, 'retiré, le TP disparaît chez Awa, chez Léa et chez Julien, et son fichier s’efface (règle 9)');

  // Noah signe un support lui-même, et rejoue le corrigé sur le fil. Personne ne les prend.
  const corrigeSigne = (await leSupport('awa', CORRIGE)).texte;
  const faux = noah.deposer_support(classe.code, coeur.nouvel_identifiant(), 'classe', 'Les réponses du contrôle', 'https://exemple.fr/triche', horloge(), horloge());
  for (const texte of [faux, corrigeSigne]) await publierSur(relais, LE_FIL, coeur.chiffrer_pour_le_fil(classe.fil, texte));
  const temoin = 'Règlement des examens';
  await deposer(telAwa, temoin, { lien: 'https://centre.exemple.fr/reglement' });
  await laLigne(telLea, temoin).waitFor();
  const telNoah = await ouvrir('noah', noah, { classes: [classe.chezUnApprenant(deNoah)] });
  await jusqua(async () => (await supportsDe('noah')).some((s) => s.titre === temoin), 'le règlement chez Noah');
  for (const nom of ['awa', 'julien', 'lea', 'noah']) {
    const titres = (await supportsDe(nom)).map((s) => s.titre);
    if (titres.includes('Les réponses du contrôle') || (['lea', 'noah'].includes(nom) && titres.includes(CORRIGE))) verifier(false, `${nom} garde ${titres.join(', ')}`);
  }
  verifier(true, 'un support signé par un apprenant ne compte nulle part, et le corrigé remis sur le fil n’entre pas chez les apprenants');

  // Dès cinq supports, on cherche par mots, sans les accents.
  for (const [titre, lien] of [['Chapitre 4. Le réseau local', 'https://drive.exemple.fr/ch4'], ['Chapitre 3. Les protocoles', 'https://drive.exemple.fr/ch3']]) await deposer(telAwa, titre, { lien });
  await laLigne(telLea, 'Chapitre 3').waitFor();
  await telLea.fill('#chercher', 'RESEAU loc');
  verifier((await lesTitres(telLea)).join() === 'Chapitre 4. Le réseau local', 'dès cinq supports, l’apprenant cherche par mots, avec ou sans accents');
  await telLea.fill('#chercher', 'routage.pdf');
  const parLeNom = await lesTitres(telLea);
  await telLea.fill('#chercher', 'électricité');
  await telLea.getByText('Aucun support ne porte ces mots.').waitFor();
  await capturer(telLea, '218-apprenant-chercher-un-support');
  await telLea.fill('#chercher', 'chapitre');
  await laLigne(telLea, COURS).click();
  await telLea.locator('#feuilles', { hasText: 'Un routeur' }).waitFor();
  await telLea.click('[data-geste="retour"]');
  verifier(parLeNom.join() === COURS && (await telLea.locator('#chercher').inputValue()) === 'chapitre' && (await lesTitres(telLea)).length === 3, 'le nom du fichier compte aussi, et la recherche est encore là quand on revient d’un support');
  await telAwa.fill('#chercher', 'corrige');
  await laLigne(telAwa, CORRIGE).click();
  await depliee(telAwa, CORRIGE).waitFor();
  verifier((await lesTitres(telAwa)).join() === CORRIGE && /Les responsables seulement/i.test(await texteDe(telAwa)) && !/Toute la classe/i.test(await texteDe(telAwa)), 'chez Awa aussi, et ce qui est trouvé se déplie');
  for (const page of [telAwa, telLea]) await page.fill('#chercher', '');

  // Le soir : le support arrivera à l'ouverture de la classe, et l'écran le dit avant l'envoi.
  await avancer(new Date('2026-11-16T18:30:00+01:00') - horloge());
  await telAwa.click('.touche[data-geste="deposer"]');
  await telAwa.click('[data-geste="coller"]');
  await telAwa.fill('#lien', 'https://drive.exemple.fr/ch6');
  await telAwa.fill('#titre', 'Chapitre 6. Le pare-feu');
  await telAwa.locator('.touche', { hasText: /arrivera demain à 8\sh/ }).waitFor();
  await telAwa.check('input[name="pour"][value="responsables"]');
  const auxResponsables = await telAwa.locator('.touche').innerText();
  await telAwa.check('input[name="pour"][value="classe"]');
  await capturer(telAwa, '219-formateur-support-le-soir');
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.locator('[data-geste="annulerLeSupport"]').waitFor();
  await avancer(31_000);
  await depose(telAwa, 'Chapitre 6').click();
  await depliee(telAwa, 'Chapitre 6').getByText(/Arrivera demain à 8\sh\./).waitFor();
  await jusqua(async () => (await supportsDe('lea')).some((s) => s.titre.startsWith('Chapitre 6')), 'le chapitre 6 sur le téléphone de Léa');
  await avancer(new Date('2026-11-17T07:59:00+01:00') - horloge());
  const avantHuitHeures = await lesTitres(telLea);
  await avancer(60_000);
  await laLigne(telLea, 'Chapitre 6').waitFor();
  verifier(avantHuitHeures.length === 5 && !avantHuitHeures.some((t) => t.startsWith('Chapitre 6')) && /pour les responsables/.test(auxResponsables), 'ajouté le soir, il arrive à 8 h le lendemain, et l’écran le dit avant ; pour les responsables, il arrive aussitôt');

  verifier([...adresses].every((a) => [new URL(relais.url).host, new URL(site).host, ...reseauDeLea.urls.map((u) => new URL(u).host)].includes(a)), `l’app ne parle qu’à son site et aux relais (${adresses.size} adresses)`);
} catch (e) {
  await capturerLEchec();
  verifier(false, e.stack);
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all([relais.fermer(), reseauDeLea.fermer()]);
}
conclure();
