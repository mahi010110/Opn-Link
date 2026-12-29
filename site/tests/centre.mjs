// Réserver au centre les documents à signer. Awa, chef et formateur, envoie un règlement, invite
// Sandrine, du centre, et allume le réglage. Sandrine fait signer un contrat : ni Awa ni Julien ne
// savent qui l'a signé. Nadia, du centre aussi, arrive plus tard. Awa éteint le réglage, le rallume,
// et passe la main à Sandrine.
//
// npm run construire, puis npm run centre.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, choisirUnFichier, coeur, dessiner, horloge, laColonne, lancerLeNavigateur, lireJusquAuBout, pages, regler, serveur, uneClasse } from './banc.mjs';
import { agrandir, auSuivi, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, enPdf, envoyerASigner, gardesDe, jusqua, lireEtSigner, ouvrirUnAppareil, seRecouvrent, texteDe, tropPetits, verifier } from './banc.mjs';

regler(new Date('2026-11-17T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, nadia, karim, lea, yanis] = Array.from({ length: 7 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const FORMATEURS = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]];
const classe = uneClasse('BTS SIO 2', FORMATEURS, [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis]], LUNDI_9);
const { code } = classe;
// Le chef a eu une app plus récente : la porte porte un réglage que celle-ci ne connaît pas.
const porte = classe.signerLaPorte(FORMATEURS, LUNDI_9, ['reglage-a-venir']);
const [deLea, deYanis] = classe.membres;
const ouvrir = async (nom, cles, stockage, { options = TEL, url } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), url, cles: cles.secrets(), liste: LISTE, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const documentsDe = async (nom) => (await classeDe(nom)).documents ?? [];
const laLigne = (page, titre) => page.locator('.rangee', { hasText: titre }).first();
/// Ce qui est arrivé à quelqu'un, ouvert avec sa clé.
const lettresDe = (cles) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === boiteDe(cles))).map((e) => cles.ouvrir(e.content));
const parlentDe = (cles, id) => lettresDe(cles).filter((l) => l.includes(id));
const signaturesChez = (cles, id) => parlentDe(cles, id).filter((l) => JSON.parse(l).t === 'signature').length;
const laPorteDe = async (nom) => coeur.lire_porte(code, (await classeDe(nom)).porte);
const reserver = (page) => page.locator('[role="switch"][data-reglage="documents-au-centre"]');
const auxReglages = async (page) => {
  await page.click('[data-geste="classe"]');
  await page.click('[data-onglet="membres"]');
  await page.click('[data-geste="reglages"]');
};
const aLEntree = async (page) => {
  while (await page.locator('[data-geste="retour"]').count()) await page.click('[data-geste="retour"]');
};
/// Lit un document jusqu'au cadre de la signature, et rend la phrase qui dit à qui elle part.
const jusquAuCadre = async (page) => {
  await page.click('.touche[data-geste="lireEtSigner"]');
  await lireJusquAuBout(page);
  await page.click('.touche[data-geste="dessiner"]');
  await page.locator('.dessin').waitFor();
  return (await texteDe(page)).match(/Ta signature part à ([^.]+)\./)?.[1];
};
const signer = async (page) => {
  await dessiner(page);
  await page.click('.touche[data-geste="valider"]');
  await page.locator('.semaine').waitFor();
};
/// Quelqu'un ouvre l'invitation que montre le chef, et le chef l'accepte.
const faireEntrer = async (chef, nom, cles, prenom, nomDeFamille) => {
  await chef.click('[data-geste="montrerInvitation"]');
  const invitation = await chef.locator('[data-lien]').getAttribute('data-lien');
  const page = await ouvrir(nom, cles, {}, { url: `/index.html#${invitation.split('#')[1]}` });
  await page.locator('#prenom').waitFor();
  const propose = await texteDe(page);
  await page.fill('#prenom', prenom);
  await page.fill('#nom', nomDeFamille);
  await page.click('[data-geste="demander"]');
  await aLEntree(chef);
  await chef.click('[data-geste="accepterAdjoint"]');
  await page.locator('.onglets').waitFor();
  return { page, propose };
};

try {
  const [reglement, contrat, attestation] = await Promise.all(
    ['Règlement intérieur', 'Contrat de formation', 'Attestation de stage'].map((titre) => enPdf(navigateur, `<h1>${titre}</h1><p>L’apprenant suit tous les cours prévus à son emploi du temps.</p>`)),
  );
  const telAwa = await ouvrir('awa', awa, { classes: [{ ...classe.chezUnResponsable('chef'), porte, portePubliee: 0 }], moi: { prenom: 'Awa', nom: 'Diallo' } });
  const ordiJulien = await ouvrir('julien', julien, { classes: [{ ...classe.chezUnResponsable('adjoint'), porte }], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: ORDI });
  const telLea = await ouvrir('lea', lea, { classes: [{ ...classe.chezUnApprenant(deLea), porte }] });
  await jusqua(() => relais.gardes.some((e) => e.tags[0][1] === coeur.etiquette_de_classe(code)), 'la porte de la classe, sur le relais');
  await auSuivi(telAwa);
  await envoyerASigner(telAwa, 'Règlement intérieur', reglement);
  await telAwa.click('[data-geste="retour"]');
  await auSuivi(ordiJulien);
  await laColonne(ordiJulien, 'Règlement intérieur').waitFor();

  // Personne du centre dans la classe : le réglage propose de l'inviter.
  await auxReglages(telAwa);
  await capturer(telAwa, '130-formateur-reglages-sans-centre');
  verifier((await reserver(telAwa).count()) === 0 && (await laLigne(telAwa, 'Réserver au centre les documents à signer').locator('[data-geste="inviterLeCentre"]').count()) === 1, 'sans personne du centre, rien à réserver : « Réglages » propose « Inviter le centre »');
  await telAwa.click('[data-geste="inviterLeCentre"]');
  verifier(await telAwa.locator('input[name="role"][value="centre"]').isChecked(), '« Inviter le centre » ouvre « Adjoint », avec « Le centre » déjà choisi');
  await telAwa.click('[data-geste="retour"]');
  verifier((await telAwa.locator('h1').textContent()) === 'Réglages', '« Retour » revient aux réglages');
  await telAwa.click('[data-geste="inviterLeCentre"]');
  const { page: telSandrine, propose } = await faireEntrer(telAwa, 'sandrine', sandrine, 'Sandrine', 'Robert');
  verifier(propose.includes('centre · publier, faire l’appel, voir le suivi'), 'l’invitation dit à Sandrine qu’elle entre pour le centre');

  await auxReglages(telAwa);
  await reserver(telAwa).waitFor();
  await capturer(telAwa, '131-formateur-reglages-eteint');
  verifier((await reserver(telAwa).getAttribute('aria-checked')) === 'false' && (await reserver(telAwa).innerText()).includes('éteint · tous les responsables les envoient'), 'Sandrine est là : le réglage devient un interrupteur, éteint');

  // Tant qu'il est éteint, tout se partage.
  const tous = await jusquAuCadre(telLea);
  verifier(tous === 'Awa Diallo, Julien Morel et Sandrine Robert', `le réglage est éteint : la signature de Léa part à tous les responsables (${tous})`);
  await signer(telLea);
  await laColonne(ordiJulien, 'Règlement intérieur').getByText('1 sur 2').waitFor();
  await auSuivi(telSandrine);
  await laLigne(telSandrine, 'Règlement intérieur').getByText('1 sur 2').waitFor();

  // Awa l'allume : l'écran change avec le geste, sans attendre le réseau.
  const aussitot = await telAwa.evaluate(() => {
    const bouton = () => document.querySelector('[data-reglage="documents-au-centre"]');
    bouton().click();
    return bouton().getAttribute('aria-checked');
  });
  await capturer(telAwa, '132-formateur-reglages-allume');
  verifier(aussitot === 'true' && (await reserver(telAwa).innerText()).includes('allumé · lui seul les envoie et voit qui a signé'), 'un geste l’allume, et l’écran dit aussitôt ce que ça change');
  const petits = await tropPetits(telAwa);
  verifier(!petits.length && !(await seRecouvrent(telAwa)).length && (await agrandir(telAwa, '132b-formateur-reglages-200')), `« Réglages » : des gestes de 44 pixels au moins (${petits.join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);
  await ordiJulien.getByText('Les documents à signer viennent du centre.').waitFor();
  await capturer(ordiJulien, '133-formateur-suivi-reserve-ordinateur');
  await jusqua(async () => (await laPorteDe('lea')).reglages.length === 2, 'la nouvelle porte chez Léa');
  verifier((await laPorteDe('julien')).reglages.join() === 'documents-au-centre,reglage-a-venir', 'le réglage part avec la porte de la classe, à côté de celui que l’app ne connaît pas');
  verifier(
    (await ordiJulien.locator('[data-geste="documentASigner"]').count()) === 0 && (await ordiJulien.locator('[data-geste="documentAGarder"]').count()) === 1 && (await ordiJulien.locator('[data-geste="nouvelleDemande"]').count()) === 1 && (await laColonne(ordiJulien, 'Règlement intérieur').innerText()).includes('1 sur 2'),
    'chez Julien, tout de suite : plus de document à signer, « Document à garder » et « Nouvelle demande » restent, et le règlement aussi',
  );
  await choisirUnFichier(ordiJulien, '[data-geste="documentAGarder"]', 'plan-du-centre.pdf', attestation);
  await ordiJulien.locator('.touche[data-geste="partir"]:not(.attend)').waitFor();
  verifier(!(await texteDe(ordiJulien)).includes('Réservé au centre'), 'un document à garder n’est pas réservé');
  await ordiJulien.click('[data-geste="retour"]');
  await aLEntree(telAwa);
  await auSuivi(telAwa);
  await capturer(telAwa, '134-formateur-suivi-reserve');
  verifier((await telAwa.locator('[data-geste="documentASigner"]').count()) === 0 && (await telAwa.getByText('Les documents à signer viennent du centre.').count()) === 1, 'Awa est chef, mais n’est pas du centre : c’est pareil chez Awa');

  // Sandrine envoie un contrat à la classe, et une attestation à Léa.
  await choisirUnFichier(telSandrine, '[data-geste="documentASigner"]', 'Contrat de formation.pdf', contrat);
  await telSandrine.locator('.touche[data-geste="partir"]:not(.attend)').waitFor();
  await capturer(telSandrine, '135-centre-envoyer');
  verifier((await telSandrine.getByText('Réservé au centre : lui seul reçoit les signatures.').count()) === 1, 'avant l’envoi, l’écran de Sandrine dit que c’est réservé au centre');
  await telSandrine.click('[data-geste="retour"]');
  await envoyerASigner(telSandrine, 'Contrat de formation', contrat);
  await envoyerASigner(telSandrine, 'Attestation de stage', attestation, 'Léa Martin');
  const leContrat = (await documentsDe('sandrine')).find((d) => d.titre === 'Contrat de formation');
  const lAttestation = (await documentsDe('sandrine')).find((d) => d.titre === 'Attestation de stage');
  await telLea.locator('.touche', { hasText: 'Contrat de formation' }).waitFor();
  const auCentre = await jusquAuCadre(telLea);
  await capturer(telLea, '136-apprenant-signature-au-centre');
  verifier(auCentre === 'Sandrine Robert', `avant de signer le contrat, Léa lit à qui part sa signature (${auCentre})`);
  await signer(telLea);
  await telLea.locator('.touche', { hasText: 'Attestation de stage' }).waitFor();
  await lireEtSigner(telLea);
  await laLigne(telSandrine, 'Contrat de formation').getByText('1 sur 2').waitFor();
  await laLigne(telSandrine, 'Attestation de stage').getByText('Léa Martin · signé').waitFor();
  await laLigne(telSandrine, 'Contrat de formation').click();
  await telSandrine.getByText('réservé au centre').waitFor();
  await telSandrine.click('[data-geste="contresigner"]');
  await telSandrine.locator('.dessin').waitFor();
  await dessiner(telSandrine);
  await telSandrine.click('.touche[data-geste="valider"]');
  await telSandrine.getByText('contresigné').waitFor();
  await capturer(telSandrine, '137-centre-document');
  await telSandrine.getByText('Tout est parti').waitFor();
  await telLea.getByText('Tout est parti').waitFor();

  // Ce que les formateurs en ont eu : rien.
  const reserves = [leContrat, lAttestation];
  const fuites = [awa, julien].flatMap((cles) => reserves.flatMap((d) => parlentDe(cles, d.id)));
  verifier(signaturesChez(sandrine, leContrat.id) === 1 && signaturesChez(sandrine, lAttestation.id) === 1 && !fuites.length, `les signatures, le contreseing et l’attestation de Léa ne partent qu’à Sandrine : aucune lettre aux formateurs n’en parle (${fuites.length})`);
  const chezLesFormateurs = (await Promise.all(['awa', 'julien'].map(async (nom) => [await documentsDe(nom), await gardesDe(nom, 'fichiers')]))).flatMap(([documents, fichiers]) => [
    ...documents.map((d) => d.titre),
    ...reserves.filter((d) => fichiers.has(coeur.lire_fichier(d.fichier).empreinte)).map((d) => `le fichier de ${d.titre}`),
  ]);
  verifier(chezLesFormateurs.join() === 'Règlement intérieur,Règlement intérieur' && !/Contrat|Attestation/.test((await texteDe(telAwa)) + (await texteDe(ordiJulien))), `leurs appareils ne gardent que le règlement (${[...new Set(chezLesFormateurs)].join(', ')})`);

  // Nadia, du centre aussi, est acceptée par Awa, qui n'a pas ces documents : Sandrine les lui donne.
  await telAwa.click('[data-onglet="membres"]');
  await telAwa.click('[data-geste="nommer"]');
  await telAwa.check('input[name="role"][value="centre"]');
  const { page: telNadia } = await faireEntrer(telAwa, 'nadia', nadia, 'Nadia', 'Essai');
  verifier((await laPorteDe('awa')).reglages.join() === 'documents-au-centre,reglage-a-venir', 'nommer un adjoint ne change pas les réglages');
  await auSuivi(telNadia);
  await laLigne(telNadia, 'Contrat de formation').getByText('1 sur 2').waitFor();
  await laLigne(telNadia, 'Attestation de stage').getByText('Léa Martin · signé').waitFor();
  verifier((await telNadia.locator('[data-geste="documentASigner"]').count()) === 1 && !parlentDe(awa, lAttestation.id).length, 'Nadia arrive du centre : Sandrine lui dit les documents réservés, et Léa lui envoie ses signatures');
  const telYanis = await ouvrir('yanis', yanis, { classes: [{ ...classe.chezUnApprenant(deYanis), porte }] });
  await lireEtSigner(telYanis);
  await telYanis.locator('.touche', { hasText: 'Contrat de formation' }).waitFor();

  // Awa éteint le réglage : ce qui était réservé le reste.
  await auxReglages(telAwa);
  await reserver(telAwa).click();
  await ordiJulien.locator('[data-geste="documentASigner"]').waitFor();
  verifier((await reserver(telAwa).getAttribute('aria-checked')) === 'false' && (await laPorteDe('awa')).reglages.join() === 'reglage-a-venir', 'le même geste l’éteint, et Julien peut de nouveau faire signer un document');
  const deuxAuCentre = await jusquAuCadre(telYanis);
  await signer(telYanis);
  await telSandrine.getByText('2 sur 2 ont signé').waitFor();
  await laLigne(telNadia, 'Contrat de formation').getByText('2 sur 2').waitFor();
  verifier(deuxAuCentre === 'Sandrine Robert et Nadia Essai' && !parlentDe(awa, leContrat.id).length && !parlentDe(julien, leContrat.id).length, `le contrat, envoyé réservé, le reste : la signature de Yanis part à ${deuxAuCentre}`);
  await telSandrine.click('[data-geste="retour"]');
  await choisirUnFichier(telSandrine, '[data-geste="documentASigner"]', 'Charte.pdf', reglement);
  await telSandrine.locator('.touche[data-geste="partir"]:not(.attend)').waitFor();
  verifier(!(await texteDe(telSandrine)).includes('Réservé au centre'), 'éteint, le prochain document de Sandrine n’est plus réservé');
  await telSandrine.click('[data-geste="retour"]');

  // Awa le rallume, et passe la main à Sandrine, qui change les horaires.
  await reserver(telAwa).click();
  await ordiJulien.getByText('Les documents à signer viennent du centre.').waitFor();
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="passer"]');
  await telAwa.locator('label', { hasText: 'Sandrine Robert' }).click();
  await telAwa.click('[data-geste="passerLaMain"]');
  await avancer(31_000);
  await telSandrine.click('[data-onglet="membres"]');
  await telSandrine.click('[data-geste="reglages"]');
  await reserver(telSandrine).waitFor();
  verifier((await reserver(telSandrine).getAttribute('aria-checked')) === 'true' && (await laPorteDe('sandrine')).responsables[0].prenom === 'Sandrine', 'Awa passe la main : le réglage reste allumé chez Sandrine, qui peut l’éteindre');
  await telSandrine.click('[data-geste="horaires"]');
  await telSandrine.fill('#matin-debut', '8 h 30');
  await telSandrine.click('[data-geste="enregistrerHoraires"]');
  await avancer(31_000);
  await jusqua(async () => (await laPorteDe('julien')).matin === '8:30-12:30', 'les nouveaux horaires chez Julien');
  verifier((await laPorteDe('julien')).reglages.join() === 'documents-au-centre,reglage-a-venir' && (await reserver(telAwa).count()) === 0, 'changer les horaires garde les réglages, et Awa, qui n’est plus chef, ne les voit plus');

  // Une autre classe, sans aucun document, où Karim est formateur.
  const responsables = [['Sandrine', 'Robert', sandrine, 'centre'], ['Karim', 'Benali', karim]];
  const vide = uneClasse('BTS SIO 1', responsables, [], LUNDI_9);
  const telKarim = await ouvrir('karim', karim, { classes: [{ ...vide.chezUnResponsable('adjoint'), porte: vide.signerLaPorte(responsables, LUNDI_9, ['documents-au-centre']) }] });
  await auSuivi(telKarim);
  await capturer(telKarim, '138-formateur-suivi-vide-reserve');
  verifier(/Rien à suivre pour l’instant\. Demande quelque chose à la classe, ou envoie-lui un document\. Les documents à signer viennent du centre\. Document à garder Retour/.test(await texteDe(telKarim)), 'sans document non plus, l’écran d’un formateur ne propose pas d’en faire signer un');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await relais.fermer();
}
conclure();
