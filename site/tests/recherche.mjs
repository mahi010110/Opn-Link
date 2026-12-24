// Le suivi de la recherche, le premier jour. Awa l'allume, et chacun a le questionnaire. Elle y ajoute une
// question pendant que Léa le remplit. Léa joint une preuve, Noah bloque, Yanis a trouvé, Inès ne répond
// pas. Les responsables ouvrent le tableau de la classe, la page de chacun, et l'exportent en tableur.
//
// recherche-semaines.mjs joue les semaines d'après.
//
// npm run construire, puis npm run recherche.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, auSuivi, choisirUnFichier, coeur, enregistre, horloge, lancerLeNavigateur, regler, serveur, uneClasse } from './banc.mjs';
import { agrandir, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, enPdf, gardesDe, jusqua, ouvrirUnAppareil, reseau, seRecouvrent, texteDe, tropPetits, verifier } from './banc.mjs';

regler(new Date('2026-11-16T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const reseauDAwa = await reseau(relais);
const navigateur = await lancerLeNavigateur();

const [awa, julien, noah, yanis, lea, ines] = Array.from({ length: 6 }, () => new coeur.Appareil());
const responsables = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]];
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const classe = uneClasse('BTS SIO 2', responsables, [['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Léa', 'Martin', lea], ['Inès', 'Roux', ines]], LUNDI_9);
const [deNoah, deYanis, deLea] = classe.membres;
// La porte a aussi un réglage que cette version ne connaît pas.
const porte = classe.signerLaPorte(responsables, LUNDI_9 + 1, ['reglage-a-venir']);
const ouvrir = async (nom, cles, stockage, { options = TEL, liste = LISTE } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles.secrets(), liste, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const lApprenant = (nom, cles, acceptation) => ouvrir(nom, cles, { classes: [{ ...classe.chezUnApprenant(acceptation), porte }] });

const LE_FIL = coeur.etiquette_du_fil(classe.fil);
const sous = (etiquette) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === etiquette));
const lettresDe = (cles, sorte) => sous(boiteDe(cles)).map((e) => JSON.parse(cles.ouvrir(e.content))).filter((l) => l.t === sorte);
const laPorteDe = async (nom) => coeur.lire_porte(classe.code, (await classeDe(nom)).porte);
const questionnaireDe = async (nom) => (await laPorteDe(nom)).questionnaire;
const pointsDe = async (nom, cles) => (await classeDe(nom)).recherches?.points[cles.cle()] ?? [];
const laLigne = (page, titre) => page.locator('.rangee', { hasText: titre }).first();
const suivi = (page) => page.locator('[data-geste="suivreLaRecherche"]');
/// Des gestes assez grands, qui ne se recouvrent pas, et rien ne sort de l'écran, même le texte agrandi.
const seTouche = async (page, nom, quoi) => {
  await capturer(page, nom);
  const petits = await tropPetits(page);
  verifier(!petits.length && !(await seRecouvrent(page)).length && (await agrandir(page, `${nom}-200`)), `${quoi} : des gestes de 44 pixels au moins (${petits.join(', ') || 'tous'}), et rien ne sort de l’écran, le texte agrandi à 200 %`);
};
/// Dit où il en est, et l'envoie.
const repondre = async (page, avancee) => {
  await page.locator('.choix label', { hasText: avancee }).click();
  await page.click('.touche[data-geste="envoyer"]');
  await page.locator('.semaine').waitFor();
};

try {
  const lettre = await enPdf(navigateur, '<h1>Ta candidature est bien arrivée</h1><p>Garage Exemple te répondra avant vendredi.</p>');

  // Éteint, rien ne se voit. L'allumer donne le questionnaire à chacun, sans une lettre.
  const telLea = await lApprenant('lea', lea, deLea);
  await telLea.locator('.semaine').waitFor();
  const telAwa = await ouvrir('awa', awa, { classes: [{ ...classe.chezUnResponsable('chef'), porte }], moi: { prenom: 'Awa', nom: 'Diallo' } }, { liste: { principaux: reseauDAwa.urls, secours: [] } });
  await telAwa.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="membres"]');
  await telAwa.click('[data-geste="reglages"]');
  await suivi(telAwa).getByText('éteint · pas de questionnaire').waitFor();
  verifier((await telAwa.locator('#questionnaire').count()) === 0 && !(await texteDe(telLea)).includes('recherche'), 'éteint, le suivi ne montre rien aux apprenants, et le chef n’a pas de questionnaire à régler');
  const avant = relais.gardes.length;
  await suivi(telAwa).click();
  await telAwa.getByText('recherche d’alternance · chaque semaine · 4 questions').waitFor();
  await seTouche(telAwa, '227-formateur-reglages-recherche', '« Réglages »');
  await telLea.locator('.touche[data-geste="faireLePoint"]').waitFor();
  await capturer(telLea, '228-apprenant-questionnaire-a-faire');
  verifier(/Ensuite Ta recherche d’alternance à faire · semaine du 16 nov\. .*Répondre au questionnaire Ta recherche d’alternance/i.test(await texteDe(telLea)), 'un geste du chef, et Léa a le questionnaire de la semaine dans « Ensuite » et dans la touche');
  verifier((await laPorteDe('lea')).reglages.some((r) => r === 'reglage-a-venir') && !sous(boiteDe(lea)).length && !sous(LE_FIL).length, `le questionnaire voyage dans la porte de la classe, à côté du réglage que l’app ne connaît pas : aucune lettre à personne (${relais.gardes.length - avant} événements)`);

  // Léa le remplit.
  await telLea.click('.touche[data-geste="faireLePoint"]');
  await telLea.getByText('Compte les 7 derniers jours').waitFor();
  await seTouche(telLea, '229-apprenant-questionnaire', 'Le questionnaire');
  for (let n = 0; n < 4; n++) await telLea.click('[data-geste="plus"][data-question="0"]');
  await telLea.click('[data-geste="moins"][data-question="1"]');
  verifier((await telLea.locator('#compte').textContent()) === 'Réponses reçues : 0' && (await telLea.inputValue('#reponse-0')) === '4', 'le compteur dit ce qu’il compte à qui ne voit pas l’écran, et ne descend pas sous zéro');
  await telLea.locator('#reponse-1').click();
  await telLea.keyboard.type('1a');
  verifier((await telLea.inputValue('#reponse-1')) === '1' && (await telLea.locator('input[name="avancee"]:checked').count()) === 0, 'un nombre se tape aussi, sans les lettres, et rien n’est coché d’avance');
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.getByText('Dis où tu en es : ça avance, tu bloques, ou tu as trouvé.').waitFor();
  verifier((await telLea.inputValue('#reponse-0')) === '4' && !lettresDe(awa, 'point').length, 'sans dire où elle en est, rien ne part, et ce qu’elle a tapé reste');

  // Pendant ce temps, Awa change le questionnaire.
  await telAwa.click('[data-geste="questionnaire"]');
  await seTouche(telAwa, '230-formateur-questionnaire', '« Questionnaire »');
  verifier(/La classe cherche Une alternance Un stage .*Candidatures envoyées un nombre Enlever Réponses reçues un nombre Enlever Entretiens un nombre Enlever Où en es-tu ça avance, je bloque, j’ai trouvé Ajouter une question/i.test(await texteDe(telAwa)), 'le questionnaire tout prêt : trois nombres, et « Où en es-tu », qui ne s’enlève pas');
  await telAwa.locator('[data-geste="enlever"][data-question="2"]').click();
  await telAwa.click('[data-geste="ajouter"]');
  verifier(await telAwa.locator('#question').evaluate((e) => e === document.activeElement), '« Ajouter une question » ouvre le champ, prêt à taper');
  await telAwa.click('[data-geste="ajouterCelleCi"]');
  await telAwa.getByText('Écris ta question.').waitFor();
  await telAwa.fill('#question', 'Réponses reçues');
  await telAwa.click('[data-geste="ajouterCelleCi"]');
  await telAwa.getByText('Cette question y est déjà.').waitFor();
  await telAwa.fill('#question', 'é'.repeat(101));
  await telAwa.click('[data-geste="ajouterCelleCi"]');
  await telAwa.getByText('C’est trop long pour une question.').waitFor();
  await capturer(telAwa, '231-formateur-question-trop-longue');
  await telAwa.fill('#question', 'Ce qui te bloque');
  await telAwa.locator('.choix label', { hasText: 'Quelques mots' }).click();
  verifier((await telAwa.inputValue('#question')) === 'Ce qui te bloque', 'une question vide, déjà posée ou trop longue ne s’ajoute pas : l’écran dit pourquoi, et ce qui est tapé reste');
  await telAwa.click('[data-geste="ajouterCelleCi"]');
  await telAwa.locator('.rangee', { hasText: 'Ce qui te bloque' }).getByText('quelques mots').waitFor();
  await telAwa.click('[data-geste="ajouter"]');
  await telAwa.fill('#question', 'Entretiens');
  await telAwa.click('.touche[data-geste="enregistrer"]');
  await telAwa.getByText(/recherche d’alternance · chaque semaine · 5 questions · dans \d+\s/).waitFor();
  await capturer(telAwa, '232-formateur-questionnaire-part');
  await telAwa.click('[data-geste="annulerQuestionnaire"]');
  await telAwa.getByText('recherche d’alternance · chaque semaine · 4 questions').waitFor();
  await avancer(31_000);
  await telAwa.waitForTimeout(1500);
  verifier((await questionnaireDe('awa')).questions.length === 3, '« Enregistrer » attend trente secondes, et « Annuler » garde celui d’avant');
  await telAwa.click('[data-geste="questionnaire"]');
  await telAwa.click('[data-geste="ajouter"]');
  await telAwa.fill('#question', 'Ce qui te bloque');
  await telAwa.locator('.choix label', { hasText: 'Quelques mots' }).click();
  await telAwa.click('.touche[data-geste="enregistrer"]');
  await avancer(31_000);
  await jusqua(async () => (await questionnaireDe('lea')).questions.length === 4, 'le nouveau questionnaire chez Léa');
  verifier((await questionnaireDe('lea')).questions.join() === 'nombre Candidatures envoyées,nombre Réponses reçues,nombre Entretiens,texte Ce qui te bloque', 'une question tapée sans toucher « Ajouter » compte aussi, et le nouveau questionnaire arrive chez Léa');
  verifier((await telLea.locator('textarea').count()) === 0 && (await telLea.inputValue('#reponse-0')) === '4', 'Léa était en train de répondre : ses questions ne changent pas sous ses doigts');

  // Léa joint une preuve, et envoie.
  await choisirUnFichier(telLea, '[data-geste="joindre"]', 'candidature.pdf', lettre);
  await telLea.locator('.fichier', { hasText: 'candidature.pdf' }).waitFor();
  await telLea.locator('.choix label', { hasText: 'Ça avance' }).click();
  await capturer(telLea, '233-apprenant-questionnaire-rempli');
  verifier((await texteDe(telLea)).includes('Part à : Awa Diallo et Julien Morel') && !lettresDe(awa, 'point').length, 'l’écran dit à qui ça part, et rien n’est encore parti (règle 1)');
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.locator('.semaine').waitFor();
  verifier((await telLea.locator('.touche').count()) === 0 && !(await texteDe(telLea)).includes('Ta recherche'), 'une fois envoyé, le questionnaire ne l’attend plus cette semaine');
  await jusqua(() => lettresDe(julien, 'point').length, 'le point de Léa chez Julien');
  verifier(lettresDe(awa, 'point').length === 1 && ![noah, yanis, ines].some((x) => sous(boiteDe(x)).length) && !sous(LE_FIL).length, 'sa réponse part à chaque responsable, et à personne d’autre');

  // Le tableau, chez Awa.
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="retour"]');
  await auSuivi(telAwa);
  await laLigne(telAwa, 'Où en est chacun').getByText('1 sur 4 a répondu').waitFor();
  await laLigne(telAwa, 'Où en est chacun').click();
  await laLigne(telAwa, 'Léa Martin').getByText('cand. 4').waitFor();
  await seTouche(telAwa, '234-formateur-tableau', '« Tableau »');
  verifier(/1 sur 4 a répondu recherche d’alternance · semaine du 16 nov\. Exporter en tableur Pas encore répondu Yanis Haddad Noah Petit Inès Roux Ça avance Léa Martin cand\. 4 · rép\. 1 · entr\. 0 · lun\. 16 nov\. Retour Relancer les 3/i.test(await texteDe(telAwa)), 'le tableau commence par la réponse, et range la classe : trois n’ont pas répondu, et les nombres de Léa');

  // La page de Léa, sa preuve, et lui écrire.
  await laLigne(telAwa, 'Léa Martin').click();
  await telAwa.locator('[data-geste="ouvrir"]').waitFor();
  await seTouche(telAwa, '235-formateur-un-apprenant', 'La page d’un apprenant');
  await telAwa.click('[data-geste="ouvrir"]');
  await telAwa.locator('#feuilles', { hasText: 'Garage Exemple te répondra avant vendredi' }).waitFor();
  const preuve = await enregistre(telAwa, '.touche[data-geste="enregistrer"]');
  verifier(preuve.nom === 'Recherche, semaine du 16 nov., Léa Martin.pdf' && preuve.octets.equals(lettre), `sa preuve s’ouvre dans l’app, et s’enregistre à son nom (${preuve.nom})`);
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('.touche[data-geste="ecrire"]');
  await telAwa.locator('#message').waitFor();
  verifier((await telAwa.locator('main .rangee').count()) === 0, 'de sa page à sa conversation, qui ne répète ni sa semaine ni sa recherche');
  for (const ou of ['Candidatures envoyées', 'Exporter en tableur', 'Où en est chacun']) {
    await telAwa.click('[data-geste="retour"]');
    await telAwa.getByText(ou, { exact: true }).waitFor();
  }
  verifier(true, '« Retour » revient sur ses pas : sa page, le tableau, « Suivi »');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="messages"]');
  await telAwa.fill('#chercher', 'léa');
  await telAwa.locator('[data-geste="ecrire"]', { hasText: 'Léa Martin' }).click();
  await laLigne(telAwa, 'Sa recherche').getByText('ça avance · lun. 16 nov.').waitFor();
  await capturer(telAwa, '236-formateur-conversation-recherche');
  await laLigne(telAwa, 'Sa recherche').click();
  await telAwa.getByText('Candidatures envoyées').waitFor();
  verifier((await telAwa.locator('[data-geste="ecrire"], [data-geste="sesPresences"]').count()) === 0, 'de sa conversation à sa page, qui ne propose alors ni de lui écrire, ni sa semaine');
  for (let n = 0; n < 3; n++) await telAwa.click('[data-geste="retour"]');
  await auSuivi(telAwa);

  // Léa voit ses reçus, et change sa réponse : la question ajoutée est là.
  await telLea.click('[data-geste="documents"]');
  await laLigne(telLea, 'Ta recherche d’alternance').getByText('semaine du 16 nov. · ça avance · reçu par Awa Diallo').waitFor();
  await laLigne(telLea, 'Ta recherche d’alternance').click();
  await telLea.click('[data-geste="changer"]');
  await telLea.fill('textarea', 'Personne ne répond au téléphone.\nJ’y passe jeudi.');
  verifier((await telLea.inputValue('#reponse-0')) === '4' && (await telLea.locator('.fichier').innerText()).includes('candidature.pdf'), '« Changer ma réponse » la rend telle qu’elle était, preuve comprise');
  await telLea.click('[data-geste="retirer"]');
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.locator('.semaine').waitFor();
  await jusqua(async () => (await pointsDe('awa', lea))[0]?.questions.length === 4, 'sa nouvelle réponse chez Awa');
  await jusqua(async () => (await gardesDe('awa', 'fichiers')).size === 0 && (await gardesDe('lea', 'fichiers')).size === 0, 'la preuve effacée des deux téléphones');
  verifier((await pointsDe('awa', lea)).length === 1, 'la dernière réponse remplace la première, et la preuve retirée s’efface chez Awa et chez Léa');
  await telLea.click('[data-geste="documents"]');
  await laLigne(telLea, 'Ta recherche d’alternance').click();
  await telLea.getByText(/reçu par Awa Diallo/).waitFor();
  await capturer(telLea, '237-apprenant-sa-reponse');

  // Noah bloque, et Yanis a trouvé.
  const telNoah = await lApprenant('noah', noah, deNoah);
  await telNoah.click('.touche[data-geste="faireLePoint"]');
  await telNoah.fill('#reponse-0', '12');
  await telNoah.fill('textarea', 'é'.repeat(4097));
  await telNoah.locator('.choix label', { hasText: 'Je bloque' }).click();
  await telNoah.click('.touche[data-geste="envoyer"]');
  await telNoah.getByText('C’est trop long : dis-le en moins de mots.').waitFor();
  await telNoah.fill('textarea', '=HYPERLINK("http://exemple.fr"; "Clique")');
  await repondre(telNoah, 'Je bloque');
  const telYanis = await lApprenant('yanis', yanis, deYanis);
  await telYanis.click('.touche[data-geste="faireLePoint"]');
  await telYanis.locator('.choix label', { hasText: 'J’ai trouvé' }).click();
  await telYanis.getByText(/Le questionnaire ne reviendra plus\./).waitFor();
  await repondre(telYanis, 'J’ai trouvé');
  const ordiJulien = await ouvrir('julien', julien, { classes: [{ ...classe.chezUnResponsable('adjoint'), porte }], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: ORDI });
  await laLigne(ordiJulien, 'Recherche d’alternance').getByText('1 bloque').waitFor();
  await capturer(ordiJulien, '238-formateur-a-suivre-recherche');
  await laLigne(ordiJulien, 'Recherche d’alternance').click();
  await ordiJulien.locator('.tableau').waitFor();
  await capturer(ordiJulien, '239-formateur-tableau-ordi');
  const auTableau = (await ordiJulien.locator('.tableau [role="row"]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  verifier(
    auTableau.slice(1).join(' / ') === 'Noah Petit bloque 12 · 0 · 0 lun. 16 nov. Lui écrire / Inès Roux pas encore répondu Relancer / Léa Martin ça avance 4 · 1 · 0 lun. 16 nov. / Yanis Haddad trouvé lun. 16 nov.' &&
      /1 a trouvé, 1 bloque .* Retour Relancer Inès Roux/.test(await texteDe(ordiJulien)),
    `chez Julien, « À suivre » dit qui bloque, et le tableau met en haut celui qui a besoin de lui, avec son geste (${auTableau.join(' / ')})`,
  );
  await ordiJulien.getByRole('button', { name: 'Noah Petit' }).click();
  await ordiJulien.getByText('=HYPERLINK').waitFor();
  await ordiJulien.click('.touche[data-geste="ecrire"]');
  await ordiJulien.fill('textarea', 'On regarde ça ensemble demain ?');
  await ordiJulien.click('[data-geste="envoyerMessage"]');
  for (let n = 0; n < 3; n++) await ordiJulien.click('[data-geste="retour"]');
  await ordiJulien.locator('.touche[data-geste="lancer"]').waitFor();
  verifier((await laLigne(ordiJulien, 'Recherche d’alternance').count()) === 0, 'Julien lui a écrit : « À suivre » ne le lui rappelle plus');

  // Le tableur.
  await telAwa.click('[data-geste="tableau"]');
  await laLigne(telAwa, 'Noah Petit').getByText('cand. 12').waitFor();
  const { nom, octets } = await enregistre(telAwa, '[data-geste="exporter"]');
  const lignes = octets.toString('utf8').split('\r\n');
  verifier(nom === 'BTS SIO 2, suivi, 2026-11-16.csv' && lignes[0] === '\ufeffNom;Prénom;Recherche;Dernière réponse;Candidatures envoyées;Réponses reçues;Entretiens;Ce qui te bloque;Absences, 8 semaines;Dont justifiées;À rendre;Lesquels', `l’export porte le nom de la classe et la date, et une colonne par question (${nom})`);
  verifier(lignes[1] === 'Haddad;Yanis;trouvé;16/11/2026;0;0;0;;0;0;0;' && lignes[3].startsWith('Petit;Noah;bloque;16/11/2026;12;0;0;"\'=HYPERLINK(""http://exemple.fr""; ""Clique"")";') && lignes[4] === 'Roux;Inès;pas encore répondu;;;;;;0;0;0;', `une ligne par apprenant, et une formule tapée par un apprenant reste du texte (${lignes[3]})`);

  // Éteint sans réseau, il disparaît partout au retour du réseau, puis revient tel qu'il était.
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-onglet="membres"]');
  await telAwa.click('[data-geste="reglages"]');
  reseauDAwa.couper();
  await suivi(telAwa).click();
  await suivi(telAwa).getByText('éteint · pas de questionnaire').waitFor();
  await telAwa.getByText(/Pas de réseau/).waitFor();
  verifier(!!(await questionnaireDe('julien')), 'sans réseau, l’interrupteur répond, et l’écran dit que ça attend');
  reseauDAwa.retablir();
  await jusqua(async () => !(await questionnaireDe('julien')), 'le suivi éteint chez Julien');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-onglet="suivi"]');
  await laLigne(telAwa, 'Où en est chacun').getByText('Tout est rendu').waitFor();
  await laLigne(telAwa, 'Où en est chacun').click();
  await telAwa.getByText('documents à signer et demandes').waitFor();
  await capturer(telAwa, '240-formateur-tableau-sans-recherche');
  verifier(!/Trouvé|bloque|cand\./.test(await texteDe(telAwa)), 'éteint, le tableau ne parle plus de la recherche, et dit encore qui a quelque chose à rendre');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-onglet="membres"]');
  await telAwa.click('[data-geste="reglages"]');
  await suivi(telAwa).click();
  await telAwa.getByText('recherche d’alternance · chaque semaine · 5 questions').waitFor();
  await jusqua(async () => (await questionnaireDe('julien'))?.questions.length === 4, 'le suivi rallumé chez Julien');
  await laLigne(ordiJulien, 'Recherche d’alternance').waitFor({ state: 'detached' });
  verifier((await laPorteDe('julien')).reglages.includes('reglage-a-venir') && (await telLea.locator('.touche[data-geste="faireLePoint"]').count()) === 0, 'rallumé, il reprend ses questions, et ceux qui ont répondu cette semaine n’ont rien à refaire');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await reseauDAwa.fermer();
  await relais.fermer();
}
conclure();
