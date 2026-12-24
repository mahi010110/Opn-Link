// Les demandes suivies, un lundi. Awa demande une attestation à sa classe, et chacun répond à sa façon :
// Léa joint un PDF, Yanis écrit, Noah dit que c'est fait, et la salle compte. Julien trouve celui de Léa
// illisible, et le lui redemande : Léa le prend en photo, puis change encore sa réponse. Une autre
// demande ne va qu'à deux apprenants, et se retire pendant qu'Inès y répond.
//
// npm run construire, puis npm run demandes.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, adresses, auSuivi, choisirUnFichier, coeur, enregistre, horloge, laColonne, lancerLeNavigateur, regler, registre, serveur, uneClasse } from './banc.mjs';
import { agrandir, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, enPdf, gardesDe, jusqua, ouvrirUnAppareil, seRecouvrent, texteDe, tropPetits, verifier } from './banc.mjs';

regler(new Date('2026-11-16T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, noah, yanis, lea, ines] = Array.from({ length: 6 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const classe = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], [['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Léa', 'Martin', lea], ['Inès', 'Roux', ines]], LUNDI_9);
const [deNoah, deYanis, deLea, dInes] = classe.membres;
const ouvrir = async (nom, cles, stockage, options = TEL, url = undefined) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), url, cles: cles.secrets(), liste: LISTE, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const lApprenant = (nom, cles, acceptation) => ouvrir(nom, cles, { classes: [classe.chezUnApprenant(acceptation)] });

const LE_FIL = coeur.etiquette_du_fil(classe.fil);
const sous = (etiquette) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === etiquette));
const lettresDe = (cles, sorte) => sous(boiteDe(cles)).map((e) => JSON.parse(cles.ouvrir(e.content))).filter((l) => l.t === sorte);
const demandesDe = async (nom) => (await classeDe(nom)).demandesSuivies ?? [];
const laDemande = async (nom, titre) => (await demandesDe(nom)).find((d) => d.titre === titre);
const laLigne = (page, titre) => page.locator('.rangee', { hasText: titre }).first();
const depliee = (page, nom) => page.locator('.rangee', { hasText: nom }).locator('+ .depliee');
const sansNom = async (page) => !/Noah|Petit|Yanis|Haddad|Léa|Martin|Inès|Roux/i.test(await texteDe(page));

const ATTESTATION = 'Attestation de responsabilité civile';
const PRECISION = 'Envoie-moi ton attestation, en photo ou en PDF.';
const PHOTO = 'Photo pour ta carte';

try {
  const attestation = await enPdf(navigateur, '<h1>Attestation d’assurance</h1><p>Responsabilité civile, du 1er septembre 2026 au 31 août 2027.</p>');

  // « Nouvelle demande », avec ce qui empêche de l'envoyer.
  const telAwa = await ouvrir('awa', awa, { classes: [classe.chezUnResponsable('chef')], moi: { prenom: 'Awa', nom: 'Diallo' } });
  await auSuivi(telAwa);
  verifier(/Rien à suivre pour l’instant\. Demande quelque chose à la classe, ou envoie-lui un document\. Document à signer Document à garder Retour Nouvelle demande/.test(await texteDe(telAwa)), '« Suivi » vide dit quoi faire, et propose une demande ou un document');
  await telAwa.click('.touche[data-geste="nouvelleDemande"]');
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText('Écris ce que tu demandes.').waitFor();
  await capturer(telAwa, '190-formateur-demande-sans-titre');
  await telAwa.fill('#titre', 'é'.repeat(101));
  await telAwa.fill('#precision', 'é'.repeat(4097));
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText('C’est trop long pour un titre. Précise-le dessous.').waitFor();
  verifier((await telAwa.getByText('C’est trop long : dis-le en moins de mots.').count()) === 1 && (await telAwa.locator('#precision').inputValue()).length === 4097, 'sans titre, ou trop longue, rien ne part : l’écran dit pourquoi sous chaque champ, et garde ce qui est tapé');
  await telAwa.fill('#titre', ATTESTATION);
  await telAwa.fill('#precision', PRECISION);
  await telAwa.click('[data-geste="leJour"]');
  verifier((await telAwa.locator('input[name="avant"]:checked').getAttribute('value')) === '2026-11-20', 'sans rien changer, chacun a jusqu’à vendredi');
  await telAwa.check('input[name="avant"][value="2026-11-19"]');
  await capturer(telAwa, '191-formateur-nouvelle-demande');
  const petits = await tropPetits(telAwa);
  verifier(!petits.length && !(await seRecouvrent(telAwa)).length && (await agrandir(telAwa, '191b-formateur-nouvelle-demande-200')), `« Nouvelle demande » : des gestes de 44 pixels au moins (${petits.join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);

  // Trente secondes pour annuler, et rien n'est perdu.
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText(/part à la classe dans 30\s/).waitFor();
  await capturer(telAwa, '192-formateur-demande-part');
  verifier((await telAwa.locator('[data-geste="nouvelleDemande"]').count()) === 0 && (await telAwa.locator('[data-geste="documentASigner"]').count()) === 1, 'elle attend trente secondes : une autre demande ne se prépare pas, un document oui');
  await telAwa.click('[data-geste="annulerLaDemande"]');
  verifier((await telAwa.locator('#titre').inputValue()) === ATTESTATION && (await telAwa.locator('#precision').inputValue()) === PRECISION && (await texteDe(telAwa)).includes('Jeudi 19 novembre'), '« Annuler » rend le titre, la précision et la date');
  await avancer(31_000);
  await telAwa.waitForTimeout(1500);
  await telAwa.click('[data-geste="leJour"]');
  await telAwa.check('input[name="avant"][value="2026-11-20"]');
  verifier(!sous(LE_FIL).length && !(await demandesDe('awa')).length, 'annulée, rien n’est parti');
  await telAwa.click('.touche[data-geste="partir"]');
  await avancer(31_000);
  await laLigne(telAwa, ATTESTATION).getByText('0 sur 4 · avant ven. 20 nov.').waitFor();

  // Chez Léa. L'ouvrir ne dit rien à personne, et l'écran dit à qui part la réponse.
  const telLea = await lApprenant('lea', lea, deLea);
  await telLea.locator('.touche[data-geste="ouvrirDemande"]').waitFor();
  await capturer(telLea, '193-apprenant-demande-ensuite');
  verifier(/Ensuite Attestation de responsabilité civile à faire · avant ven\. 20 nov\. .*Répondre à une demande Attestation de responsabilité civile/i.test(await texteDe(telLea)), 'chez Léa : la demande est dans « Ensuite » et dans la touche, avec son dernier jour');
  const avant = relais.gardes.length;
  await telLea.click('.touche[data-geste="ouvrirDemande"]');
  await telLea.getByText(PRECISION).waitFor();
  await capturer(telLea, '194-apprenant-demande');
  const petitsChezLea = await tropPetits(telLea);
  verifier(!petitsChezLea.length && !(await seRecouvrent(telLea)).length && (await agrandir(telLea, '194b-apprenant-demande-200')), `« Demande » : des gestes de 44 pixels au moins (${petitsChezLea.join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.getByText(/Joins un fichier, écris ta réponse, ou touche «\sC’est fait\s»\./).waitFor();
  await choisirUnFichier(telLea, '[data-geste="joindre"]', 'lourd.pdf', Buffer.concat([attestation, Buffer.alloc(1_000_000)]));
  await telLea.getByText('Trop lourd pour partir d’ici : 1 Mo au plus.').waitFor();
  verifier(await telLea.locator('.touche').isDisabled(), 'sans réponse, ou avec un fichier trop lourd, « Envoyer » n’envoie rien, et l’écran dit quoi faire');
  await telLea.click('[data-geste="retirer"]');
  await telLea.click('[data-geste="fait"]');
  verifier((await telLea.locator('.fichier').innerText()).includes('C’est fait') && (await telLea.locator('[data-geste="joindre"], [data-geste="ecrire"]').count()) === 0, '« C’est fait » se choisit comme un fichier, et se retire');
  await telLea.click('[data-geste="retirer"]');
  await telLea.click('[data-geste="ecrire"]');
  await telLea.keyboard.type('Voici mon attestation.');
  await choisirUnFichier(telLea, '[data-geste="joindre"]', 'attestation-rc.pdf', attestation);
  await telLea.locator('.fichier', { hasText: 'attestation-rc.pdf' }).waitFor();
  await capturer(telLea, '195-apprenant-reponse-jointe');
  verifier(relais.gardes.length === avant && (await telLea.locator('#mot').inputValue()) === 'Voici mon attestation.' && (await texteDe(telLea)).includes('Part à : Awa Diallo et Julien Morel'), 'jusqu’ici rien n’est parti de son téléphone (règle 3), et l’écran dit à qui ira sa réponse (règle 1)');
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.locator('.semaine').waitFor();
  await jusqua(() => lettresDe(julien, 'reponse').length, 'la réponse dans la boîte de Julien');
  verifier((await telLea.locator('.touche').count()) === 0 && !(await texteDe(telLea)).includes('Ensuite'), 'elle répond : retour à l’écran du jour, qui n’a plus rien à lui demander');
  verifier(lettresDe(awa, 'reponse').length === 1 && lettresDe(julien, 'reponse').length === 1 && ![noah, yanis, ines].some((x) => lettresDe(x, 'reponse').length) && sous(LE_FIL).length === 1, 'sa réponse part à chaque responsable, et à personne d’autre (règle 2)');

  // Chez Awa : la réponse, son fichier, et la salle qui compte sans nommer personne.
  await laLigne(telAwa, ATTESTATION).getByText('1 sur 4').waitFor();
  await laLigne(telAwa, ATTESTATION).click();
  await laLigne(telAwa, 'Léa Martin').getByText('attestation-rc.pdf').waitFor();
  verifier(/1 sur 4 a répondu · avant ven\. 20 nov\. Toi · lun\. 16 nov\., 10 h \d\d Envoie-moi ton attestation, en photo ou en PDF\. .*Pas encore répondu Yanis Haddad Noah Petit Inès Roux Ont répondu Léa Martin/i.test(await texteDe(telAwa)), 'chez Awa : sa demande, qui n’a pas répondu, et la réponse de Léa');
  await laLigne(telAwa, 'Léa Martin').click();
  await depliee(telAwa, 'Léa Martin').locator('[data-geste="ouvrir"]').waitFor();
  await capturer(telAwa, '196-formateur-demande');
  verifier((await depliee(telAwa, 'Léa Martin').innerText()).includes('Voici mon attestation.'), 'sa ligne se déplie sur son mot et son fichier');
  await telAwa.click('[data-geste="ouvrir"]');
  await telAwa.locator('#feuilles', { hasText: 'Responsabilité civile, du 1er septembre' }).waitFor();
  const lue = await enregistre(telAwa, '.touche[data-geste="enregistrer"]');
  verifier(lue.nom === 'Attestation de responsabilité civile, Léa Martin.pdf' && lue.octets.equals(attestation), `le fichier s’ouvre dans l’app, et s’enregistre à son nom (${lue.nom})`);
  await telAwa.click('[data-geste="retour"]');
  await telLea.click('[data-geste="documents"]');
  await telLea.getByText(/attestation-rc\.pdf · lun\. 16 nov\. · reçu par Awa Diallo/).waitFor();
  await capturer(telLea, '197-apprenant-envoyes');
  verifier(!sous(boiteDe(lea)).some((e) => /ouvert|lu/.test(Object.keys(JSON.parse(lea.ouvrir(e.content))).join())) && lettresDe(lea, 'recu-reponse').length === 1, 'chez Léa, « Envoyés » : l’appareil d’Awa a rendu un seul reçu, qui ne dit pas si Awa l’a ouverte');

  const salle = await ouvrir('salle', awa, { 'classes-de-la-salle': { [classe.code]: classe.chezUnResponsable('chef') } }, ORDI, '/index.html?ecran=salle');
  await salle.getByText('Lance l’appel depuis ton téléphone').waitFor();
  await telAwa.click('[data-geste="montrer"]');
  await salle.getByText('1 sur 4').waitFor();
  const telYanis = await lApprenant('yanis', yanis, deYanis);
  await telYanis.click('.touche[data-geste="ouvrirDemande"]');
  await telYanis.click('[data-geste="ecrire"]');
  await telYanis.keyboard.type('Je ne l’ai pas encore reçue : mon assurance me l’envoie jeudi.\nJe te la donne vendredi matin.\nhttps://assurance.exemple/suivi');
  await telYanis.click('.touche[data-geste="envoyer"]');
  await salle.getByText('2 sur 4').waitFor();
  await capturer(salle, '198-salle-demande');
  verifier((await texteDe(salle)).includes(`Répondez sur votre téléphone ${ATTESTATION}`) && (await sansNom(salle)), 'la salle montre la demande et le compte, qui suit les réponses, sans aucun nom (règle 4)');
  await telAwa.click('[data-geste="montrer"]');
  await salle.getByText('Lance l’appel depuis ton téléphone').waitFor();
  const deYanisChezAwa = await laLigne(telAwa, 'Yanis Haddad').innerText();
  await laLigne(telAwa, 'Yanis Haddad').click();
  verifier(
    deYanisChezAwa.includes('Je ne l’ai pas encore reçue : mon assurance me l’envoie… · lun. 16 nov.') && (await depliee(telAwa, 'Yanis Haddad').locator('a[href="https://assurance.exemple/suivi"]').count()) === 1 && (await depliee(telAwa, 'Yanis Haddad').innerText()).includes('\nJe te la donne vendredi matin.'),
    'une réponse écrite montre ses premiers mots, puis tout, avec ses lignes et son lien',
  );
  const telNoah = await lApprenant('noah', noah, deNoah);
  await telNoah.click('.touche[data-geste="ouvrirDemande"]');
  await telNoah.click('[data-geste="fait"]');
  await telNoah.click('.touche[data-geste="envoyer"]');
  await laLigne(telAwa, 'Noah Petit').getByText('C’est fait').waitFor();
  verifier(true, 'Noah dit que c’est fait, sans rien joindre : trois gestes');

  // Julien ouvre l'app plus tard : il a tout. Le PDF de Léa ne va pas, il le lui redemande.
  const ordiJulien = await ouvrir('julien', julien, { classes: [classe.chezUnResponsable('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } }, ORDI);
  await auSuivi(ordiJulien);
  await laColonne(ordiJulien, ATTESTATION).getByText('3 sur 4').waitFor();
  await laColonne(ordiJulien, ATTESTATION).click();
  await laLigne(ordiJulien, 'Léa Martin').click();
  await depliee(ordiJulien, 'Léa Martin').locator('[data-geste="ouvrir"]').waitFor();
  verifier((await texteDe(ordiJulien)).includes('Awa Diallo · lun. 16 nov., 10 h'), 'Julien ouvre l’app après : il a la demande d’Awa, les trois réponses, et le fichier');
  await ordiJulien.click('[data-geste="redemander"]');
  await ordiJulien.click('.touche[data-geste="valider"]');
  await ordiJulien.getByText('Écris ce qui ne va pas.').waitFor();
  await ordiJulien.fill('#mot', 'La date est coupée. Reprends-la en entier.');
  await capturer(ordiJulien, '199-formateur-redemander-ordinateur');
  verifier((await texteDe(ordiJulien)).includes('Part à : Léa Martin.'), 'redemander veut une raison, et dit à qui elle part');
  await ordiJulien.click('.touche[data-geste="valider"]');
  await telAwa.getByText('2 sur 4 ont répondu').waitFor();
  await laLigne(telAwa, 'Léa Martin').getByText('répondu le lun. 16 nov.').waitFor();
  await capturer(telAwa, '200-formateur-redemandee');
  verifier(
    /Pas encore répondu Léa Martin .*attestation-rc\.pdf .*Redemandé le lun\. 16 nov\., 10 h \d\d, par Julien Morel La date est coupée\. Reprends-la en entier\. Inès Roux Ont répondu/i.test(await texteDe(telAwa)) && (await depliee(telAwa, 'Léa Martin').locator('[data-geste="redemander"]').count()) === 0,
    'Awa l’apprend aussitôt : Léa manque de nouveau, sa première réponse reste là, avec qui la redemande et pourquoi',
  );
  await telLea.click('[data-geste="retour"]');
  await telLea.locator('.touche[data-geste="ouvrirDemande"]').waitFor();
  verifier(/à faire · avant ven\. 20 nov\. · redemandé par Julien Morel/.test(await texteDe(telLea)), 'chez Léa, la demande revient, avec qui la redemande');
  await telLea.click('.touche[data-geste="ouvrirDemande"]');
  await telLea.getByText('La date est coupée. Reprends-la en entier.').waitFor();
  await capturer(telLea, '201-apprenant-redemandee');

  // Léa la prend en photo. Le nouveau fichier remplace l'ancien partout.
  const image = await telLea.screenshot();
  await choisirUnFichier(telLea, '[data-geste="photo"]', 'IMG_2031.png', image, 'image/png');
  await telLea.locator('.fichier', { hasText: 'IMG_2031.jpg' }).waitFor();
  const appareilPhoto = await telLea.evaluate(() => {
    const champ = document.querySelector('html > input[type="file"]');
    return `${champ.accept} ${champ.getAttribute('capture')}`;
  });
  await telLea.click('.touche[data-geste="envoyer"]');
  await telAwa.getByText('3 sur 4 ont répondu').waitFor();
  await depliee(telAwa, 'Léa Martin').locator('.fichier', { hasText: 'IMG_2031.jpg' }).locator('[data-geste="ouvrir"]').waitFor();
  const lesFichiers = async (nom) => [...(await gardesDe(nom, 'fichiers')).values()];
  const uneSeulePhoto = async (nom) => {
    const gardes = await lesFichiers(nom);
    return gardes.length === 1 && gardes[0].subarray(0, 2).toString('hex') === 'ffd8';
  };
  for (const nom of ['awa', 'julien', 'lea']) await jusqua(() => uneSeulePhoto(nom), `la photo seule chez ${nom}`);
  verifier(appareilPhoto === 'image/* environment', '« Photo » ouvre l’appareil photo, et la photo remplace le PDF : il s’efface chez Awa, chez Julien et chez Léa');

  // Elle ajoute un mot. La photo ne repart pas.
  const { fichier: laPhoto } = (await laDemande('lea', ATTESTATION)).reponse;
  const morceaux = () => sous(coeur.lire_fichier(laPhoto).etiquette).length;
  const partis = morceaux();
  await telLea.click('[data-geste="documents"]');
  await telLea.locator('[data-geste="ouvrirLaDemande"]').click();
  await telLea.getByText(/envoyée le lun\. 16 nov\., 10\sh\s\d\d · reçue par (Awa Diallo, Julien Morel|Julien Morel, Awa Diallo)/).waitFor();
  await capturer(telLea, '202-apprenant-reponse-envoyee');
  await telLea.click('[data-geste="ouvrir"]');
  await telLea.locator('#feuilles img').waitFor();
  await telLea.click('[data-geste="retour"]');
  await telLea.click('[data-geste="changer"]');
  verifier((await telLea.locator('.fichier').innerText()).includes('IMG_2031.jpg'), '« Changer ma réponse » reprend ce qui est parti');
  await telLea.click('[data-geste="ecrire"]');
  await telLea.keyboard.type('Reprise en entier.');
  await telLea.click('.touche[data-geste="envoyer"]');
  await depliee(telAwa, 'Léa Martin').getByText('Reprise en entier.').waitFor();
  await jusqua(async () => (await laDemande('lea', ATTESTATION)).reponse.recues?.[awa.cle()], 'le reçu de la réponse changée');
  verifier(partis > 0 && morceaux() === partis && (await depliee(telAwa, 'Léa Martin').locator('[data-geste="ouvrir"]').count()) === 1, 'elle ajoute un mot : la réponse change, et la photo ne repart pas');

  // Une demande à deux apprenants : la classe n'en voit rien, l'autre responsable si.
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('.touche[data-geste="nouvelleDemande"]');
  await telAwa.fill('#titre', PHOTO);
  await telAwa.click('[data-geste="choisir"]');
  for (const nom of ['Inès Roux', 'Noah Petit']) await telAwa.locator('[data-geste="cocher"]', { hasText: nom }).click();
  await telAwa.click('[data-geste="leJour"]');
  await telAwa.check('input[name="avant"][value=""]');
  await capturer(telAwa, '203-formateur-demande-a-deux');
  const surLeFil = sous(LE_FIL).length;
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText(/part à 2 apprenants dans/).waitFor();
  await avancer(31_000);
  await ordiJulien.click('[data-geste="retour"]');
  await laColonne(ordiJulien, PHOTO).getByText('0 sur 2').waitFor();
  const telInes = await lApprenant('ines', ines, dInes);
  await telInes.locator('.rangee', { hasText: PHOTO }).waitFor();
  verifier(sous(LE_FIL).length === surLeFil && lettresDe(ines, 'demande-suivie').length === 1 && lettresDe(noah, 'demande-suivie').length === 1 && ![lea, yanis].some((x) => lettresDe(x, 'demande-suivie').length), 'une demande à deux apprenants part dans leurs deux boîtes, jamais sur le fil, et Julien la suit aussi');
  verifier(/Ensuite Attestation de responsabilité civile à faire · avant ven\. 20 nov\. Photo pour ta carte à faire /i.test(await texteDe(telInes)), 'chez Inès, la plus pressée d’abord, puis celle qui n’a pas de date');
  await telNoah.locator('.touche[data-geste="ouvrirDemande"]', { hasText: PHOTO }).waitFor();

  // Awa la retire pendant qu'Inès y répond.
  await telInes.locator('.rangee', { hasText: PHOTO }).click();
  await telInes.click('[data-geste="ecrire"]');
  await telInes.keyboard.type('La voici');
  await laLigne(telAwa, PHOTO).click();
  await telAwa.click('[data-geste="retirer"]');
  await telAwa.getByText('elle disparaît chez ceux qui l’ont reçue').waitFor();
  await avancer(31_000);
  await telInes.getByText('Un responsable a retiré cette demande. Tu n’as plus à y répondre.').waitFor();
  await capturer(telInes, '204-apprenant-demande-retiree');
  await telAwa.locator('[data-onglet="suivi"]').waitFor();
  await telNoah.locator('.semaine').waitFor();
  await jusqua(async () => (await telNoah.locator('.touche').count()) === 0, 'plus rien à faire chez Noah');
  verifier(!(await texteDe(telAwa)).includes(PHOTO) && (await telInes.locator('[data-geste="envoyer"]').count()) === 0, 'retirée pendant qu’Inès y répond : son écran le dit, Noah n’a plus rien à faire, et elle quitte « Suivi »');

  // Celle de la classe se retire aussi, mais ce que chacun a répondu reste.
  await laLigne(telAwa, ATTESTATION).click();
  await telAwa.click('[data-geste="retirer"]');
  await telAwa.getByText('ce que chacun a répondu reste ici').waitFor();
  await avancer(31_000);
  await telAwa.getByText(/retirée · 3 sur 4 ont répondu/).waitFor();
  verifier((await telAwa.locator('[data-geste="retirer"], [data-geste="montrer"], [data-geste="relancer"], [data-geste="redemander"]').count()) === 0, 'la demande de la classe est retirée : il n’y a plus rien à y faire, et les réponses restent');
  await telAwa.click('[data-geste="retour"]');
  await capturer(telAwa, '205-formateur-demandes-retirees');
  verifier(/Retirés Attestation de responsabilité civile 3 réponses/i.test(await texteDe(telAwa)), '« Suivi » la garde sous « Retirés », avec ses trois réponses');
  await telInes.click('[data-geste="retour"]');
  await telInes.locator('.semaine').waitFor();
  await jusqua(async () => (await telInes.locator('.touche').count()) === 0, 'plus rien à faire chez Inès');
  await telLea.click('[data-geste="documents"]');
  await telLea.locator('[data-geste="ouvrirLaDemande"]').click();
  await telLea.getByText('Reprise en entier.').waitFor();
  verifier((await telLea.locator('[data-geste="changer"]').count()) === 0 && (await telLea.locator('.barre').innerText()).includes('retirée'), 'chez Léa, sa réponse reste, avec « retirée »');

  // Le soir. Ce qu'on demande arrive à l'ouverture de la classe, et ce qu'on redemande aussi.
  const BADGE = 'Le numéro de ton badge';
  const a = (moment) => avancer(new Date(moment) - horloge());
  await a('2026-11-16T18:30:00+01:00');
  await telAwa.click('.touche[data-geste="nouvelleDemande"]');
  await telAwa.fill('#titre', BADGE);
  await telAwa.locator('.touche', { hasText: /arrivera demain à 8\sh/ }).click();
  await telAwa.locator('[data-geste="annulerLaDemande"]').waitFor();
  await avancer(31_000);
  await laLigne(telAwa, BADGE).getByText(/arrivera demain à 8\sh/).waitFor();
  await jusqua(() => laDemande('noah', BADGE), 'la demande du soir sur le téléphone de Noah');
  const leSoir = await telNoah.locator('.touche').count();
  await a('2026-11-17T08:00:10+01:00');
  await telNoah.locator('.touche[data-geste="ouvrirDemande"]', { hasText: BADGE }).click();
  await telNoah.click('[data-geste="fait"]');
  await telNoah.click('.touche[data-geste="envoyer"]');
  await laLigne(telAwa, BADGE).getByText('1 sur 4').waitFor();
  verifier(!leSoir, 'demandé le soir : le téléphone de Noah l’a déjà, et le lui montre à 8 h');
  await a('2026-11-17T18:30:00+01:00');
  await laLigne(telAwa, BADGE).click();
  await laLigne(telAwa, 'Noah Petit').click();
  await telAwa.click('[data-geste="redemander"]');
  await telAwa.fill('#mot', 'Il me faut le numéro.');
  await telAwa.locator('.touche', { hasText: /arrivera demain à 8\sh/ }).click();
  await jusqua(async () => (await laDemande('noah', BADGE)).redemande, 'la relance du soir sur le téléphone de Noah');
  const leLendemain = await telNoah.locator('.touche').count();
  await a('2026-11-18T08:00:10+01:00');
  await telNoah.locator('.touche[data-geste="ouvrirDemande"]', { hasText: BADGE }).click();
  await telNoah.getByText('Il me faut le numéro.').waitFor();
  verifier(!leLendemain, 'redemandé le soir : il ne le voit que le lendemain à 8 h');

  const locales = [relais.url, serveur.address().port, registre.adresse].map((x) => String(x).replace(/^\w+:\/\//, ''));
  verifier([...adresses].every((a) => locales.some((l) => a === l || a.endsWith(`:${l}`))), `aucun appareil n’a contacté autre chose que le site et le relais (${[...adresses].join(', ')})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await relais.fermer();
}
conclure();
