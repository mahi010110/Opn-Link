// Les documents, les jours d'après. Awa envoie mardi une attestation à Léa, et le règlement à la
// classe. Noah signe le jour même. Jeudi, Awa relance les autres, et des textes falsifiés arrivent.
// Julien contresigne, une adjointe arrive, un document se retire pendant qu'on le lit. Les relais
// perdent des signatures, que les téléphones renvoient. Trois semaines après, ils allaient tout effacer.
//
// documents.mjs vérifie l'envoi, la lecture et le PDF signé.
//
// npm run construire, puis npm run suivi.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, dessiner, enregistre, horloge, lancerLeNavigateur, lireJusquAuBout, regler, serveur, uneClasse } from './banc.mjs';
import { auSuivi, avancer, boiteDe, capturer, capturerLEchec, choisirUnFichier, classeDe, conclure, enPdf, envoyerASigner, eteindre, gardesDe, jusqua, lireEtSigner, ouvrirUnAppareil, pagesDuPdf, publierSur, rallumer, rendreAuRelais, reseau, texteDe, verifier } from './banc.mjs';

const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
regler(new Date('2026-11-17T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const [reseauDeNoah, reseauDeLea] = await Promise.all([reseau(relais), reseau(relais)]);
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, noah, yanis, lea, ines, karim, kevin] = Array.from({ length: 9 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const classe = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], [['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Léa', 'Martin', lea], ['Inès', 'Roux', ines]], LUNDI_9);
const { code, fil } = classe;
const JETON = Buffer.alloc(16, 7).toString('base64url');
const [deNoah, deYanis, deLea, dInes] = classe.membres;
const ouvrir = async (nom, cles, stockage, { options = TEL, url, liste = LISTE } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), url, cles: cles.secrets(), liste, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const lApprenant = (nom, cles, acceptation, options) => ouvrir(nom, cles, { classes: [classe.chezUnApprenant(acceptation)] }, options);
const documentsDe = async (nom) => (await classeDe(nom)).documents ?? [];
const leDocument = async (nom, titre) => (await documentsDe(nom)).find((d) => d.titre === titre);

const LE_FIL = coeur.etiquette_du_fil(fil);
const sous = (etiquette) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === etiquette));
const relancesDe = (cles) => sous(boiteDe(cles)).filter((e) => JSON.parse(cles.ouvrir(e.content)).t === 'relance').length;
/// Ce que le relais perd, pour un temps.
const perdre = (etiquette) => {
  const perdus = sous(etiquette);
  relais.gardes.splice(0, Infinity, ...relais.gardes.filter((e) => !perdus.includes(e)));
  return perdus;
};
const surLeFil = (texte) => publierSur(relais, LE_FIL, coeur.chiffrer_pour_le_fil(fil, texte));
const ecrireA = (cles, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })));

const laLigne = (page, titre) => page.locator('.rangee', { hasText: titre }).first();

try {
  const unPdf = (titre) => enPdf(navigateur, `<h1>${titre}</h1><p>L’apprenant suit tous les cours prévus à son emploi du temps.</p>`);
  const [reglement, attestation, sortie, convention, avenant] = await Promise.all(['Règlement intérieur', 'Attestation de stage', 'Autorisation de sortie', 'Convention de stage', 'Avenant au contrat'].map(unPdf));

  // Mardi. Awa envoie, Noah signe, Julien n'ouvre pas l'app.
  const telAwa = await ouvrir('awa', awa, { classes: [{ ...classe.chezUnResponsable('chef'), invitations: [{ jeton: JETON, role: 'formateur', quand: horloge() }] }], moi: { prenom: 'Awa', nom: 'Diallo' } });
  await auSuivi(telAwa);
  await envoyerASigner(telAwa, 'Attestation de stage', attestation, 'Léa Martin');
  await envoyerASigner(telAwa, 'Règlement intérieur', reglement);
  verifier((await laLigne(telAwa, 'Attestation de stage').innerText()).includes('Léa Martin · pas encore signé'), 'un document à signer pour Léa seule : « Suivi » dit si elle a signé, sans compte');
  const telNoah = await lApprenant('noah', noah, deNoah, { liste: { principaux: reseauDeNoah.urls, secours: [] } });
  await lireEtSigner(telNoah);
  await laLigne(telAwa, 'Règlement intérieur').getByText('1 sur 4').waitFor();
  await telAwa.click('[data-geste="retour"]');
  await telAwa.locator('.touche').waitFor();
  verifier((await telAwa.locator('[data-geste="relancer"]').count()) === 0, 'le jour même, « À suivre » ne demande pas de relancer');

  // Jeudi. Le relais a perdu le règlement et son fichier : la relance le redonne.
  await avancer(2 * JOUR);
  const { fichier } = await leDocument('awa', 'Règlement intérieur');
  const duReglement = coeur.lire_fichier(fichier);
  perdre(LE_FIL);
  const morceaux = perdre(duReglement.etiquette);
  await telAwa.locator('[data-geste="relancer"]').waitFor();
  await capturer(telAwa, '100-formateur-a-suivre');
  const aSuivre = (await telAwa.locator('.rangee', { has: telAwa.locator('[data-geste="relancer"]') }).allInnerTexts()).join('\n');
  verifier(/Règlement intérieur\s+3 sans réponse · avant ven\. 20 nov\./.test(aSuivre) && !aSuivre.includes('Attestation'), 'jeudi, « À suivre » : trois sans réponse, avant vendredi. L’attestation, sans date, attend trois jours');
  const ordiJulien = await ouvrir('julien', julien, { classes: [classe.chezUnResponsable('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: ORDI });
  await auSuivi(ordiJulien);
  await laLigne(ordiJulien, 'Attestation de stage').waitFor();
  await telAwa.click('[data-geste="relancer"]');
  await telAwa.getByText('relance à 10 h').waitFor();
  await laLigne(ordiJulien, 'Règlement intérieur').click();
  await ordiJulien.getByText(/Relance le jeu\. 19 nov\., 10\sh\s\d\d, par Awa Diallo\./).waitFor();
  await capturer(ordiJulien, '101-formateur-relance-ordinateur');
  verifier(
    (await telAwa.locator('[data-geste="relancer"]').count()) === 0 && (await ordiJulien.locator('[data-geste="relancer"]').count()) === 0 && [noah, yanis, lea, ines].map(relancesDe).join() === '0,1,1,1',
    'Awa relance : une fois par jour pour tous les responsables, et Noah, qui a signé, ne reçoit rien',
  );
  verifier((await ordiJulien.getByText('le fichier arrive').count()) === 1 && (await ordiJulien.locator('[data-geste="enregistrer"]').count()) === 0, 'Julien apprend le règlement par la relance : son fichier n’est pas encore là, et l’écran le dit');
  const telInes = await lApprenant('ines', ines, dInes);
  await telInes.click('.touche[data-geste="lireEtSigner"]');
  await telInes.getByText('Le document arrive. Il s’ouvrira ici.').waitFor();
  await capturer(telInes, '102-apprenant-document-arrive');
  await rendreAuRelais(relais, morceaux);
  await telInes.locator('.feuille').waitFor();
  await ordiJulien.locator('[data-geste="enregistrer"]').waitFor();
  verifier(true, 'chez Inès aussi : « Le document arrive », puis il s’ouvre tout seul');
  await telInes.click('[data-geste="retour"]');

  // Des textes falsifiés, par des apprenants de la classe et par Kevin, que personne n'a accepté.
  const unFaux = coeur.nouveau_fichier('faux.pdf', 'application/pdf', attestation);
  const personnel = await leDocument('awa', 'Attestation de stage');
  const envoyeParAwa = await leDocument('awa', 'Règlement intérieur');
  const responsables = [awa.cle(), julien.cle()];
  await surLeFil(yanis.envoyer_document(code, coeur.nouvel_identifiant(), coeur.nouvel_identifiant(), 'classe', 'a-signer', undefined, 'Faux règlement', unFaux, horloge(), horloge()));
  await surLeFil(personnel.texte);
  await surLeFil(yanis.retirer(code, envoyeParAwa.id, horloge()));
  const signee = (qui, texte, prenom, nom, quand = horloge()) => qui.signer_document(code, texte, responsables, prenom, nom, 'nom', `${prenom} ${nom}`, quand);
  await ecrireA(awa, { t: 'signature', signature: signee(yanis, personnel.texte, 'Yanis', 'Haddad'), quand: horloge() });
  await ecrireA(awa, { t: 'signature', signature: signee(kevin, envoyeParAwa.texte, 'Kevin', 'Intrus'), quand: horloge() });
  await ecrireA(awa, { t: 'signature', signature: signee(noah, envoyeParAwa.texte, 'Noah', 'Petit'), quand: horloge() });
  await ecrireA(ines, { t: 'relance', document: envoyeParAwa.texte, lettre: yanis.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'relance', document: envoyeParAwa.id }), horloge() + 60_000) });

  // Le soir, plus d'appel à attendre : le document est la réponse.
  await avancer(9 * HEURE);
  const telYanis = await lApprenant('yanis', yanis, deYanis);
  await telYanis.locator('.touche[data-geste="lireEtSigner"]').waitFor();
  await capturer(telYanis, '103-apprenant-a-signer');
  verifier(/À signer Règlement intérieur · avant ven\. 20 nov\. · redemandé par Awa Diallo/.test(await texteDe(telYanis)), 'le soir, chez Yanis : « À signer », avant quand, et qui le redemande');
  await lireEtSigner(telYanis);
  verifier((await telYanis.locator('.touche').count()) === 0 && /En règle|Présence|absence/.test(await texteDe(telYanis)), 'il signe : l’écran du jour n’a plus rien à lui demander');
  await telInes.locator('.touche[data-geste="lireEtSigner"]').waitFor();
  verifier((await texteDe(telInes)).includes('redemandé par Awa Diallo'), 'une relance signée par Yanis ne compte pas : Inès voit celle d’Awa');
  await lireEtSigner(telInes);
  await telAwa.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="suivi"]');
  await laLigne(telAwa, 'Règlement intérieur').getByText('3 sur 4').waitFor();

  // Julien contresigne les trois, d'un seul dessin.
  await ordiJulien.locator('[data-geste="contresigner"]', { hasText: 'Contresigner les 3' }).click();
  await ordiJulien.locator('.dessin').waitFor();
  await capturer(ordiJulien, '104-formateur-contresigner-ordinateur');
  await ordiJulien.click('.touche[data-geste="valider"]');
  verifier((await ordiJulien.getByText('Dessine ta signature dans le cadre.').count()) === 1, 'contresigner sans dessin : une phrase sous le cadre');
  await dessiner(ordiJulien);
  await ordiJulien.click('.touche[data-geste="valider"]');
  await ordiJulien.getByText('contresigné').nth(2).waitFor();
  await laLigne(telAwa, 'Règlement intérieur').click();
  await telAwa.getByText('contresigné').nth(2).waitFor();
  await capturer(telAwa, '105-formateur-contresigne');
  verifier((await telAwa.locator('[data-geste="contresigner"]').count()) === 0, 'un seul dessin de Julien contresigne les trois, et Awa le voit : rien d’autre à contresigner');
  const contresigne = await enregistre(telAwa, `#pdf-${noah.cle()}`);
  const signature = (await pagesDuPdf(contresigne.octets)).at(-1);
  verifier(/Contresigné par Julien Morel/.test(signature) && contresigne.octets.includes('opn-link·signature·v1'), 'le PDF de Noah porte les deux signatures');
  await telNoah.click('[data-geste="documents"]');
  await telNoah.click('[data-geste="ouvrir"]');
  await telNoah.getByText(/reçu par (Awa Diallo|Julien Morel) · contresigné/).waitFor();
  verifier(true, 'Noah l’apprend, sans rien demander');
  await telNoah.click('[data-geste="retour"]');
  await telNoah.click('[data-geste="retour"]');

  // Rien n'est resté des textes falsifiés.
  const chezAwa = await documentsDe('awa');
  const leSien = chezAwa.find((d) => d.titre === 'Règlement intérieur');
  verifier(chezAwa.length === 2 && !leSien.retrait && !(await documentsDe('noah')).some((d) => d.titre !== 'Règlement intérieur'), 'un document et un retrait signés par un apprenant ne comptent pas, ni un document personnel trouvé sur le fil');
  verifier(
    !chezAwa.find((d) => d.titre === 'Attestation de stage').signatures && Object.keys(leSien.signatures).sort().join() === [noah, yanis, ines].map((a) => a.cle()).sort().join(),
    'ni la signature de Kevin, qui n’est pas de la classe, ni celle de Yanis sur le document de Léa',
  );
  verifier(leSien.signatures[noah.cle()].quand < horloge() - JOUR, 'Noah signe une deuxième fois : la première compte');

  // Vendredi, dernier jour.
  await avancer(15 * HEURE);
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.locator('[data-geste="relancer"]').nth(1).waitFor();
  const vendredi = (await telAwa.locator('.rangee', { has: telAwa.locator('[data-geste="relancer"]') }).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
  verifier(vendredi[0].startsWith('Règlement intérieur 1 sans réponse · avant ven. 20 nov.') && vendredi[1].startsWith('Attestation de stage 1 sans réponse'), 'vendredi, le plus pressé d’abord : le règlement, puis l’attestation, trois jours après');
  for (const reste of [1, 0]) {
    await telAwa.locator('[data-geste="relancer"]').first().click();
    await jusqua(async () => (await telAwa.locator('[data-geste="relancer"]').count()) === reste, 'une relance de plus');
  }
  const telLea = await lApprenant('lea', lea, deLea, { liste: { principaux: reseauDeLea.urls, secours: [] } });
  await telLea.locator('.touche', { hasText: 'Règlement intérieur' }).waitFor();
  await jusqua(async () => (await documentsDe('lea')).filter((d) => d.arrive).length === 2, 'les deux documents chez Léa');
  await lireEtSigner(telLea);
  await telLea.locator('.touche', { hasText: 'Attestation de stage' }).waitFor();
  verifier((await documentsDe('lea')).filter((d) => d.signature).length === 1, 'Léa a deux documents, arrivés à part : elle signe le plus pressé, et la touche porte l’autre');
  await eteindre('awa');
  await eteindre('julien');
  await lireEtSigner(telLea);
  await telLea.getByText('Tout est parti').waitFor();
  await eteindre('lea');
  // Le téléphone de Julien est fermé : il ne saura rien de cette signature.
  perdre(boiteDe(julien));

  // Sandrine devient adjointe pendant que son téléphone est fermé. En rouvrant, il reçoit les
  // documents et les signatures avant la lettre qui l'accepte.
  await rallumer('awa');
  const { responsables: [chef] } = coeur.lire_porte(code, classe.porte);
  const telSandrine = await ouvrir('sandrine', sandrine, {}, { url: `/index.html#a=${code}.${coeur.cle_courte(chef.cle)}.${JETON}.f` });
  await telSandrine.fill('#prenom', 'Sandrine');
  await telSandrine.fill('#nom', 'Robert');
  await telSandrine.click('.touche');
  await telAwa.locator('[data-geste="accepterAdjoint"]').waitFor();
  await eteindre('sandrine');
  await telAwa.click('[data-geste="accepterAdjoint"]');
  await jusqua(() => sous(boiteDe(sandrine)).filter((e) => JSON.parse(sandrine.ouvrir(e.content)).t === 'signature').length === 3, 'les signatures des téléphones ouverts, dans la boîte de Sandrine');
  await rallumer('sandrine');
  await telSandrine.locator('[data-geste="classe"]').waitFor();
  await auSuivi(telSandrine);
  await laLigne(telSandrine, 'Attestation de stage').waitFor();
  await laLigne(telSandrine, 'Règlement intérieur').getByText('3 sur 4').waitFor();
  await capturer(telSandrine, '106-formateur-nouvelle-adjointe');
  verifier((await laLigne(telSandrine, 'Attestation de stage').innerText()).includes('Léa Martin'), 'une nouvelle adjointe reçoit les documents, à qui ils sont, et les signatures des téléphones ouverts');

  // Un document se retire pendant qu'Inès le lit, et pendant que Noah le signe sans réseau.
  await auSuivi(telAwa);
  await laLigne(telAwa, 'Règlement intérieur').getByText('4 sur 4').waitFor();
  verifier((await laLigne(telAwa, 'Attestation de stage').innerText()).includes('Léa Martin · signé'), 'Awa rouvre l’app : les signatures de Léa l’attendaient');
  const recusDe = (cles) => sous(boiteDe(cles)).map((e) => JSON.parse(cles.ouvrir(e.content))).filter((l) => l.t === 'recu-signature').map((l) => l.recu.split('\n'));
  const deNoahPar = recusDe(noah).map((lignes) => `${lignes[2]} ${lignes[4]}`);
  verifier(deNoahPar.length === 3 && new Set(deNoahPar).size === 3, `rouvrir l’app ne renvoie pas les reçus : Noah en a un d’Awa, un de Julien et un de Sandrine (${deNoahPar.length})`);
  await envoyerASigner(telAwa, 'Autorisation de sortie', sortie);
  await rallumer('julien');
  await auSuivi(ordiJulien);
  await laLigne(ordiJulien, 'Autorisation de sortie').click();
  await telInes.click('.touche[data-geste="lireEtSigner"]');
  await telInes.locator('.feuille').waitFor();
  await telNoah.click('.touche[data-geste="lireEtSigner"]');
  await lireJusquAuBout(telNoah);
  await telNoah.click('.touche[data-geste="dessiner"]');
  reseauDeNoah.couper();
  await dessiner(telNoah);
  await ordiJulien.click('[data-geste="retirer"]');
  await ordiJulien.getByText(/Le document sera retiré dans/).waitFor();
  await ordiJulien.click('[data-geste="annulerRetrait"]');
  await avancer(31_000);
  await ordiJulien.locator('[data-geste="retirer"]').waitFor();
  verifier(!(await leDocument('julien', 'Autorisation de sortie')).retrait, 'retirer attend trente secondes, et s’annule');
  await ordiJulien.click('[data-geste="retirer"]');
  await avancer(15_000);
  await ordiJulien.getByText(/Le document sera retiré dans 1\d\s/).waitFor();
  await laLigne(telAwa, 'Autorisation de sortie').click();
  await telAwa.click('[data-geste="retirer"]');
  await capturer(telAwa, '107-formateur-retirer');
  await avancer(16_000);
  await telInes.getByText('Un responsable a retiré ce document.').waitFor();
  await capturer(telInes, '108-apprenant-document-retire');
  await telAwa.locator('[data-onglet="suivi"]').waitFor();
  await avancer(16_000);
  await telAwa.waitForTimeout(1500);
  const retraits = sous(LE_FIL).filter((e) => coeur.dechiffrer_du_fil(fil, e.content).startsWith('opn-link·retrait·') && e.created_at > horloge() / 1000 - 120);
  verifier(retraits.length === 1 && !(await classeDe('awa')).retraitsEnAttente.length && !(await texteDe(telAwa)).includes('Autorisation de sortie'), 'Inès le lisait, son écran le dit. Awa le retirait aussi : un seul retrait part, et le document quitte « Suivi »');
  await telInes.click('[data-geste="retour"]');
  await telInes.locator('.semaine').waitFor();
  verifier((await telInes.locator('.touche').count()) === 0, 'Inès n’a plus rien à signer');
  await telNoah.click('.touche[data-geste="valider"]');
  await telNoah.locator('.semaine').waitFor();
  reseauDeNoah.retablir();
  await telAwa.getByText('Retirés').waitFor({ timeout: 25_000 });
  await capturer(telAwa, '109-formateur-retires');
  verifier(/Retirés Autorisation de sortie signé par 1/i.test(await texteDe(telAwa)), 'Noah l’avait signé sans réseau : sa signature arrive, et Awa la garde, sous « Retirés »');
  await telNoah.click('[data-geste="documents"]');
  await telNoah.locator('[data-geste="ouvrir"]', { hasText: 'Autorisation' }).click();
  await telNoah.getByText(/retiré depuis/).waitFor();
  const preuve = await enregistre(telNoah, '.touche[data-geste="garder"]');
  verifier(preuve.octets.includes('opn-link·signature·v1'), 'et lui garde sa preuve, avec « retiré depuis »');

  // L'appareil n'a plus les fichiers que personne n'a signés, une fois rouvert (règle 9).
  await eteindre('ines');
  await rallumer('ines');
  await telInes.locator('.semaine').waitFor();
  const empreinteDe = async (nom, titre) => coeur.lire_fichier((await leDocument(nom, titre)).fichier).empreinte;
  const retiree = await empreinteDe('ines', 'Autorisation de sortie');
  await jusqua(async () => !(await gardesDe('ines', 'fichiers')).has(retiree), 'le fichier retiré, effacé chez Inès');
  verifier((await gardesDe('ines', 'fichiers')).has(duReglement.empreinte), 'chez Inès, le fichier du document retiré s’efface, et celui qu’elle a signé reste');

  // Inès signe sa convention pendant que les responsables n'ont pas l'app ouverte, et les relais
  // perdent ses lettres. Lundi, Awa la relance.
  await envoyerASigner(telAwa, 'Convention de stage', convention, 'Inès Roux');
  await choisirUnFichier(telAwa, '[data-geste="documentASigner"]', 'Avenant au contrat.pdf', avenant);
  await telAwa.click('[data-geste="choisir"]');
  await telAwa.locator('[data-geste="cocher"]', { hasText: 'Yanis Haddad' }).click();
  await telAwa.click('.touche[data-geste="partir"]:not(.attend)');
  await telAwa.locator('[data-geste="annulerEnvoi"]').waitFor();
  await avancer(31_000);
  await telAwa.locator('[data-geste="document"]', { hasText: 'Avenant au contrat' }).waitFor();
  await telAwa.getByText('Tout est parti').waitFor();
  const lAvenant = coeur.lire_fichier((await leDocument('awa', 'Avenant au contrat')).fichier).etiquette;
  await Promise.all(['awa', 'julien', 'sandrine', 'yanis'].map(eteindre));
  await lireEtSigner(telInes);
  await telInes.getByText('Tout est parti').waitFor();
  for (const r of [awa, julien, sandrine]) perdre(boiteDe(r));
  await avancer(3 * JOUR);
  await rallumer('awa');
  await auSuivi(telAwa);
  const avantLaRelance = await laLigne(telAwa, 'Convention de stage').innerText();
  await laLigne(telAwa, 'Convention de stage').click();
  await telAwa.click('[data-geste="relancer"]');
  await telAwa.getByText('1 sur 1 a signé').waitFor();
  verifier(avantLaRelance.includes('Inès Roux · pas encore signé'), 'la signature d’Inès s’est perdue : Awa la relance, et son téléphone la renvoie tout seul');

  // Trois semaines après, les relais vont effacer le règlement. Awa rouvre l'app, puis Julien.
  await Promise.all(['awa', 'noah', 'ines'].map(eteindre));
  await avancer(22 * JOUR);
  const recents = (etiquette) => sous(etiquette).filter((e) => e.created_at > horloge() / 1000 - HEURE / 1000);
  await rallumer('awa');
  await jusqua(() => recents(duReglement.etiquette).length > 0, 'le fichier du règlement, redonné');
  await telAwa.getByText('Tout est parti').waitFor();
  await jusqua(async () => (await leDocument('awa', 'Règlement intérieur')).publie > horloge() - HEURE, 'le règlement, noté comme redonné');
  const redonnes = [recents(duReglement.etiquette).length, recents(LE_FIL).length];
  await rallumer('julien');
  await jusqua(async () => (await leDocument('julien', 'Règlement intérieur')).publie > horloge() - HEURE, 'Julien voit que c’est fait');
  verifier(redonnes[0] === morceaux.length && [recents(duReglement.etiquette).length, recents(LE_FIL).length].join() === redonnes.join(), 'trois semaines après, Awa redonne le règlement et son fichier aux relais, et Julien voit que c’est fait');
  await auSuivi(ordiJulien);
  await laLigne(ordiJulien, 'Attestation de stage').getByText('Léa Martin · pas encore signé').waitFor();
  // Son réseau est lent : le reçu d'Awa arrive trois secondes après l'ouverture.
  reseauDeLea.retarder(0, 3000);
  await rallumer('lea');
  await laLigne(ordiJulien, 'Attestation de stage').getByText('Léa Martin · signé').waitFor();
  const renvoyees = (cles) => recents(boiteDe(cles)).filter((e) => JSON.parse(cles.ouvrir(e.content)).t === 'signature').length;
  verifier(renvoyees(julien) === 1 && renvoyees(awa) === 0, 'Julien n’a jamais eu la signature de l’attestation : trois semaines après, le téléphone de Léa la lui renvoie, et rien à Awa, qui l’a');

  // Un document pour une seule personne ne se redonne pas tout seul : c'est la relance qui le fait.
  verifier(recents(lAvenant).length === 0, 'personne n’a redonné aux relais l’avenant de Yanis');
  await auSuivi(telAwa);
  await laLigne(telAwa, 'Avenant au contrat').click();
  await telAwa.click('[data-geste="relancer"]');
  await jusqua(() => recents(lAvenant).length > 0, 'le fichier de l’avenant, redonné');
  await rallumer('yanis');
  await telYanis.getByText('redemandé par Awa Diallo').waitFor();
  const enRetard = await texteDe(telYanis);
  await telYanis.click('.touche[data-geste="lireEtSigner"]');
  await telYanis.locator('.feuille').waitFor();
  verifier(/Avenant au contrat à signer · en retard · avant ven\. 27 nov\. · redemandé par Awa Diallo/.test(enRetard), 'Awa relance Yanis : l’avenant repart avec son fichier, et Yanis lit qu’il est en retard');

  // Awa en retire trois à la suite, puis garde la convention.
  const retires = ['Avenant au contrat', 'Convention de stage', 'Attestation de stage'];
  await telAwa.click('[data-geste="retour"]');
  for (const titre of retires) {
    await laLigne(telAwa, titre).click();
    await telAwa.click('[data-geste="retirer"]');
    await telAwa.click('[data-geste="retour"]');
    await avancer(5000);
  }
  verifier((await telAwa.locator('[data-geste="annulerRetrait"]').count()) === 3, 'trois retraits à la suite : chacun a ses trente secondes, et son « Annuler »');
  await laLigne(telAwa, 'Convention de stage').locator('[data-geste="annulerRetrait"]').click();
  await avancer(31_000);
  await jusqua(async () => !(await classeDe('awa')).retraitsEnAttente.length, 'les retraits partis');
  verifier((await Promise.all(retires.map(async (titre) => !!(await leDocument('awa', titre)).retrait))).join() === 'true,false,true', 'Awa a gardé la convention, et les deux autres sont retirés');

  const telKarim = await (async () => {
    await avancer(12 * JOUR);
    const acceptation = classe.accepter(['Karim', 'Benali', karim], horloge());
    return lApprenant('karim', karim, acceptation);
  })();
  await telKarim.locator('.touche', { hasText: 'Règlement intérieur' }).waitFor();
  const chezKarim = await texteDe(telKarim);
  await telKarim.click('.touche[data-geste="lireEtSigner"]');
  await telKarim.locator('.feuille').waitFor();
  verifier(chezKarim.includes('À signer Règlement intérieur') && !/en retard|avant ven/.test(chezKarim), 'Karim arrive en décembre, cinq semaines après l’envoi : il reçoit le règlement, et l’app ne lui dit pas qu’il est en retard');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all([reseauDeNoah.fermer(), reseauDeLea.fermer()]);
  await relais.fermer();
}
conclure();
