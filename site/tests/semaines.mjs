// Les demandes et la documentation, les semaines d'après. Léa répond sans réseau. Awa relance les
// autres, et des réponses falsifiées arrivent. Une adjointe rejoint la classe. Au bout d'un mois, les
// relais allaient tout effacer. Inès, sept semaines en entreprise, a gardé l'app fermée : elle retrouve
// ce qui compte encore, et plus ce qu'on a retiré. Karim arrive en janvier.
//
// demandes.mjs et documentation.mjs vérifient le premier jour.
//
// npm run construire, puis npm run semaines.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, aLaDocumentation, auSuivi, choisirUnFichier, coeur, demander, deposer, horloge, laColonne, lancerLeNavigateur, leSupportDepose, regler, serveur, uneClasse } from './banc.mjs';
import { avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, enPdf, eteindre, gardesDe, jusqua, ouvrirUnAppareil, publierSur, rallumer, reseau, texteDe, verifier } from './banc.mjs';

const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
regler(new Date('2026-11-16T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const reseauDeLea = await reseau(relais);
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, noah, yanis, lea, ines, karim, kevin] = Array.from({ length: 9 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const classe = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], [['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Léa', 'Martin', lea], ['Inès', 'Roux', ines]], LUNDI_9);
const { code, fil } = classe;
const [deNoah, deYanis, deLea, dInes] = classe.membres;
const JETON = Buffer.alloc(16, 7).toString('base64url');
const ouvrir = async (nom, cles, stockage, { options = TEL, url, liste = LISTE } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), url, cles: cles.secrets(), liste, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const lApprenant = (nom, cles, acceptation, options) => ouvrir(nom, cles, { classes: [classe.chezUnApprenant(acceptation)] }, options);

const LE_FIL = coeur.etiquette_du_fil(fil);
const sous = (etiquette) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === etiquette));
/// Ce que le relais a reçu depuis une heure.
const recents = (etiquette) => sous(etiquette).filter((e) => e.created_at > (horloge() - HEURE) / 1000);
const auFil = () => recents(LE_FIL).map((e) => coeur.dechiffrer_du_fil(fil, e.content)).sort();
const lettresDe = (cles, sorte, lesquelles = sous) => lesquelles(boiteDe(cles)).map((e) => JSON.parse(cles.ouvrir(e.content))).filter((l) => l.t === sorte);
const perdre = (etiquette) => {
  const perdus = sous(etiquette);
  relais.gardes.splice(0, Infinity, ...relais.gardes.filter((e) => !perdus.includes(e)));
};
const surLeFil = (texte) => publierSur(relais, LE_FIL, coeur.chiffrer_pour_le_fil(fil, texte));
const ecrireA = (cles, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);

const demandesDe = async (nom) => (await classeDe(nom)).demandesSuivies ?? [];
const laDemande = async (nom, titre) => (await demandesDe(nom)).find((d) => d.titre === titre);
const leSupport = async (nom, titre) => (await classeDe(nom)).supports?.find((s) => s.titre === titre);
const sesFichiers = async (nom) => [...(await gardesDe(nom, 'fichiers')).values()];
// Sur un écran large, « À suivre » est à côté, et nomme aussi ces documents.
const laLigne = (page, titre) => page.locator('main .rangee', { hasText: titre }).first();
const depliee = (page, nom) => page.locator('.rangee', { hasText: nom }).locator('+ .depliee');
const aSuivre = async (page) => (await page.locator('.rangee', { has: page.locator('[data-geste="relancer"]') }).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
/// Laisse à un appareil le temps de tout relire, puis de regarder ce qu'il faut redonner.
const laisserFaire = (page) => page.waitForTimeout(3000);

const ATTESTATION = 'Attestation de responsabilité civile';
const PHOTO = 'Photo pour ta carte';
const BLOUSE = 'Taille de ta blouse';
const COURS = 'Chapitre 5. Le routage';
const VIDEO = 'Vidéo du cours 4';
const PLANNING = 'Planning de l’année';
const CORRIGE = 'Corrigé du TP 3';

try {
  const [attestation, cours, corrige] = await Promise.all(
    ['Responsabilité civile, du 1er septembre 2026 au 31 août 2027.', 'Un routeur relie deux réseaux, et choisit par où passe chaque paquet.', 'Le masque est 255.255.255.0.'].map((texte) => enPdf(navigateur, `<p>${texte}</p>`)),
  );

  // Lundi. Awa dépose ses supports, et demande trois choses. Julien n'ouvre pas l'app.
  const telAwa = await ouvrir('awa', awa, { classes: [{ ...classe.chezUnResponsable('chef'), invitations: [{ jeton: JETON, role: 'formateur', quand: horloge() }] }], moi: { prenom: 'Awa', nom: 'Diallo' } });
  await aLaDocumentation(telAwa);
  await deposer(telAwa, COURS, { fichier: 'routage.pdf', octets: cours });
  await deposer(telAwa, VIDEO, { lien: 'https://drive.exemple.fr/cours/4' });
  await deposer(telAwa, PLANNING, { lien: 'https://centre.exemple.fr/planning' });
  await deposer(telAwa, CORRIGE, { fichier: 'corrige.pdf', octets: corrige, reserve: true });
  await telAwa.click('[data-onglet="suivi"]');
  await demander(telAwa, ATTESTATION);
  await demander(telAwa, BLOUSE);
  await demander(telAwa, PHOTO, 'Inès Roux');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.locator('.touche').waitFor();
  verifier((await telAwa.locator('[data-geste="relancer"]').count()) === 0, 'le jour même, « À suivre » ne demande pas de relancer');

  // Inès voit tout, puis part en entreprise. Léa répond sans réseau, et ferme l'app.
  const telInes = await lApprenant('ines', ines, dInes);
  await jusqua(async () => (await demandesDe('ines')).length === 3 && (await classeDe('ines')).supports?.length === 3, 'les trois demandes et les trois supports chez Inès');
  await eteindre('ines');
  const telLea = await lApprenant('lea', lea, deLea, { liste: { principaux: reseauDeLea.urls, secours: [] } });
  await telLea.locator('.touche', { hasText: ATTESTATION }).click();
  reseauDeLea.couper();
  await choisirUnFichier(telLea, '[data-geste="joindre"]', 'attestation-rc.pdf', attestation);
  await telLea.locator('.fichier', { hasText: 'attestation-rc.pdf' }).waitFor();
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.getByText(/Pas de réseau/).waitFor();
  await capturer(telLea, '220-apprenant-reponse-sans-reseau');
  await eteindre('lea');
  await avancer(JOUR);
  reseauDeLea.retablir();
  verifier(!lettresDe(awa, 'reponse').length, 'Léa répond sans réseau, puis ferme l’app : rien n’est encore parti');
  await rallumer('lea');
  await auSuivi(telAwa);
  await laLigne(telAwa, ATTESTATION).getByText('1 sur 4').waitFor();
  await laLigne(telAwa, ATTESTATION).click();
  await laLigne(telAwa, 'Léa Martin').click();
  await depliee(telAwa, 'Léa Martin').locator('[data-geste="ouvrir"]').waitFor();
  verifier((await sesFichiers('awa')).some((f) => f.equals(attestation)), 'elle rouvre l’app le lendemain, avec du réseau : sa réponse et son PDF arrivent chez Awa');
  await jusqua(async () => (await laDemande('lea', ATTESTATION)).reponse.recues?.[awa.cle()], 'le reçu d’Awa');
  // Le relais perd le PDF de Léa, et celui du cours. Julien aura la réponse et le support sans eux.
  const fichierDe = async (titre) => coeur.lire_fichier((await leSupport('awa', titre)).fichier).etiquette;
  const [leCours, leCorrige] = await Promise.all([COURS, CORRIGE].map(fichierDe));
  const morceaux = [leCours, leCorrige].map((etiquette) => sous(etiquette).length);
  perdre(coeur.lire_fichier((await laDemande('lea', ATTESTATION)).reponse.fichier).etiquette);
  perdre(leCours);

  // Jeudi. Awa relance ceux qui n'ont pas répondu.
  await avancer(2 * JOUR);
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.locator('[data-geste="relancer"]').nth(2).waitFor();
  await capturer(telAwa, '221-formateur-a-suivre-demandes');
  const jeudi = await aSuivre(telAwa);
  verifier(
    jeudi[0] === `${ATTESTATION} 3 sans réponse · avant ven. 20 nov. Relancer` && jeudi[1].startsWith(`${BLOUSE} 4 sans réponse`) && jeudi[2] === `${PHOTO} 1 sans réponse Relancer`,
    `jeudi, « À suivre » : ce qui finit vendredi d’abord, puis la photo d’Inès, sans date, trois jours après (${jeudi.join(' / ')})`,
  );
  await telAwa.locator('[data-geste="relancer"]').first().click();
  await laLigne(telAwa, ATTESTATION).getByText(/relance à 10\sh/).waitFor();
  const relances = [noah, yanis, ines, lea].map((x) => lettresDe(x, 'relance-demande').length).join();
  const ordiJulien = await ouvrir('julien', julien, { classes: [classe.chezUnResponsable('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: ORDI });
  await auSuivi(ordiJulien);
  await laColonne(ordiJulien, ATTESTATION).click();
  await ordiJulien.getByText(/Relance le jeu\. 19 nov\., 10\sh\s\d\d, par Awa Diallo\./).waitFor();
  verifier(relances === '1,1,1,0' && (await ordiJulien.locator('.touche[data-geste="relancer"]').count()) === 0 && !(await aSuivre(ordiJulien)).some((t) => t.includes(ATTESTATION)), 'Awa relance les trois autres, une fois par jour pour tous les responsables, et rien ne part à Léa');
  await laLigne(ordiJulien, 'Léa Martin').getByText('attestation-rc.pdf').waitFor();
  await laLigne(ordiJulien, 'Léa Martin').click();
  await depliee(ordiJulien, 'Léa Martin').getByText('le fichier arrive').waitFor();
  verifier(!lettresDe(lea, 'recu-reponse').some((l) => l.lettre.includes(julien.cle())), 'Julien a la réponse de Léa sans son PDF : l’écran le dit, et son appareil ne rend pas de reçu');

  // Des textes falsifiés, par des apprenants de la classe et par Kevin, que personne n'a accepté.
  const [lAttestation, laPhoto] = await Promise.all([ATTESTATION, PHOTO].map((titre) => laDemande('awa', titre)));
  const deLeaAvant = (await laDemande('awa', ATTESTATION)).reponses[lea.cle()].quand;
  const repondre = (qui, demande, mot, fichier, quand = horloge()) => ecrireA(awa, { t: 'reponse', reponse: qui.repondre(code, demande.id, mot, fichier, quand), quand: horloge() });
  await surLeFil(yanis.demander(code, coeur.nouvel_identifiant(), 'classe', undefined, 'Fausse demande', undefined, horloge(), horloge()));
  await surLeFil(laPhoto.texte);
  await surLeFil(yanis.retirer(code, lAttestation.id, horloge()));
  await repondre(yanis, laPhoto, 'Celle d’Inès');
  await repondre(kevin, lAttestation, 'Kevin');
  await repondre(noah, lAttestation, undefined, coeur.nouveau_fichier('virus.exe', 'application/octet-stream', attestation));
  await repondre(lea, lAttestation, 'Une réponse d’avant', undefined, deLeaAvant - 1000);
  const [relanceDeYanis] = lettresDe(yanis, 'relance-demande');
  await ecrireA(lea, relanceDeYanis);
  await ecrireA(noah, { t: 'relance-demande', demande: lAttestation.texte, lettre: yanis.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'relance', demande: lAttestation.id, cle: noah.cle(), reponse: 0, mot: 'Envoie-la à Yanis', arrivee: horloge() }), horloge() + 60_000) });
  await ecrireA(lea, { t: 'recu-reponse', lettre: yanis.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'recu', demande: lAttestation.id, cle: lea.cle(), reponse: deLeaAvant }), horloge()) });

  const telNoah = await lApprenant('noah', noah, deNoah);
  const telYanis = await lApprenant('yanis', yanis, deYanis);
  await telNoah.getByText(/à faire · avant ven\. 20 nov\. · redemandé par Awa Diallo/).waitFor();
  await capturer(telNoah, '222-apprenant-demande-redemandee');
  verifier((await demandesDe('noah')).length === 2 && !/Fausse demande|Photo|Envoie-la à Yanis/.test(await texteDe(telNoah)), 'chez Noah : la relance d’Awa. La fausse demande, celle d’Inès mise sur le fil, et la fausse relance ne comptent pas');
  await telYanis.locator('.touche', { hasText: ATTESTATION }).click();
  await telYanis.click('[data-geste="fait"]');
  await telYanis.click('.touche[data-geste="envoyer"]');
  await telAwa.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="suivi"]');
  await laLigne(telAwa, ATTESTATION).getByText('2 sur 4').waitFor();
  const { reponses, retrait } = await laDemande('awa', ATTESTATION);
  verifier(!retrait && Object.keys(reponses).sort().join() === [lea.cle(), yanis.cle()].sort().join() && reponses[lea.cle()].fichier && !(await laDemande('awa', PHOTO)).reponses, 'chez Awa : ni la réponse de Kevin, ni un fichier que l’app ne montre pas, ni Yanis à la place d’Inès, et celle de Léa reste la plus récente');
  const chezLea = await laDemande('lea', ATTESTATION);
  verifier(Object.keys(chezLea.reponse.recues).join() === awa.cle() && !chezLea.relance, 'chez Léa : le reçu signé par Yanis ne compte pas, ni la relance qui nommait Yanis');

  // Noah envoie une photo qui n'arrivera jamais : son téléphone s'éteint trop tôt.
  const jamais = coeur.nouveau_fichier('photo.jpg', 'image/jpeg', Buffer.from('une photo'));
  await repondre(noah, lAttestation, undefined, jamais);
  await laLigne(telAwa, ATTESTATION).getByText('3 sur 4').waitFor();

  // Lundi, 9 h. Inès est en retard. Awa retire la demande des blouses, la photo d'Inès et la vidéo.
  // Sandrine devient adjointe, le dernier jour de son invitation.
  await avancer(4 * JOUR - HEURE);
  await laLigne(telAwa, ATTESTATION).getByText('3 sur 4 · 1 en retard, depuis le ven. 20 nov.').waitFor();
  await capturer(telAwa, '223-formateur-demande-en-retard');
  verifier(true, 'lundi, « Suivi » compte celle qui est en retard');
  for (const titre of [BLOUSE, PHOTO]) {
    await laLigne(telAwa, titre).click();
    await telAwa.click('[data-geste="retirer"]');
    await telAwa.click('[data-geste="retour"]');
  }
  await telAwa.click('[data-onglet="documentation"]');
  await leSupportDepose(telAwa, VIDEO).click();
  await depliee(telAwa, VIDEO).locator('[data-geste="retirerLeSupport"]').click();
  await avancer(31_000);
  await jusqua(async () => !(await classeDe('awa')).retraitsEnAttente?.length, 'les trois retraits partis');
  const { responsables: [chef] } = coeur.lire_porte(code, classe.porte);
  const telSandrine = await ouvrir('sandrine', sandrine, {}, { url: `/index.html#a=${code}.${coeur.cle_courte(chef.cle)}.${JETON}.f` });
  await telSandrine.fill('#prenom', 'Sandrine');
  await telSandrine.fill('#nom', 'Robert');
  await telSandrine.click('.touche');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="accepterAdjoint"]');
  await telSandrine.locator('[data-geste="classe"]').waitFor();
  await auSuivi(telSandrine);
  await laLigne(telSandrine, ATTESTATION).getByText('2 sur 4').waitFor();
  await laLigne(telSandrine, ATTESTATION).click();
  await laLigne(telSandrine, 'Yanis Haddad').getByText('C’est fait').waitFor();
  await capturer(telSandrine, '224-formateur-nouvelle-adjointe-demande');
  verifier(/Relance le jeu\. 19 nov\., 10 h \d\d, par Awa Diallo\. .*Ont répondu Yanis Haddad C’est fait .*Léa Martin attestation-rc\.pdf/i.test(await texteDe(telSandrine)), 'Sandrine arrive lundi : elle a la demande, sa relance, et les réponses que les téléphones ouverts lui renvoient');
  await telSandrine.click('[data-geste="retour"]');
  await telSandrine.click('[data-onglet="documentation"]');
  await laLigne(telSandrine, CORRIGE).getByText('Awa Diallo · PDF').waitFor();
  verifier((await telSandrine.locator('[data-geste="deplierLeSupport"]').count()) === 3 && !(await texteDe(telSandrine)).includes(VIDEO), 'elle a aussi la documentation, avec le corrigé réservé et son fichier, sans la vidéo retirée');

  // Le 15 décembre, les relais vont effacer ce qui date de novembre. Julien rouvre l'app le premier, puis
  // Awa, puis Sandrine.
  await Promise.all(['awa', 'julien', 'sandrine', 'noah', 'yanis', 'lea'].map(eteindre));
  await avancer(22 * JOUR);
  await rallumer('julien');
  const { texte: duCours } = await leSupport('julien', COURS);
  const aGarder = [lAttestation.texte, (await laDemande('julien', BLOUSE)).retrait, (await leSupport('julien', PLANNING)).texte, (await leSupport('julien', VIDEO)).retrait];
  const redonnes = () => ({ textes: auFil(), fichiers: [leCours, leCorrige].map((etiquette) => recents(etiquette).length), portes: recents(coeur.etiquette_de_classe(code)).length });
  const pareils = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  await jusqua(() => pareils(redonnes(), { textes: [...aGarder].sort(), fichiers: [0, morceaux[1]], portes: 1 }), 'ce que Julien redonne');
  await laisserFaire(ordiJulien);
  verifier(
    pareils(redonnes().textes, [...aGarder].sort()),
    `un mois après, Julien redonne aux relais ce qu’Awa avait mis : la demande, le lien, les deux retraits, et le corrigé réservé, sans que son texte passe par le fil (${redonnes().textes.length} textes)`,
  );
  // Un relais lent : rien ne repart avant qu'il ait tout rendu.
  relais.lectureMs = 2000;
  await rallumer('awa');
  const complet = { textes: [...aGarder, duCours].sort(), fichiers: morceaux, portes: 1 };
  await jusqua(() => pareils(redonnes(), complet) && lettresDe(ines, 'demande-suivie', recents).length, 'ce qu’Awa redonne');
  await laisserFaire(telAwa);
  relais.lectureMs = 0;
  const place = (e) => relais.gardes.indexOf(e);
  const leTexte = recents(LE_FIL).find((e) => coeur.dechiffrer_du_fil(fil, e.content) === duCours);
  verifier(pareils(redonnes(), complet) && recents(leCours).every((e) => place(e) < place(leTexte)), 'Julien n’avait pas le PDF du cours : il a laissé Awa redonner le fichier, puis le support, et rien d’autre ne repart');
  verifier(lettresDe(ines, 'demande-suivie', recents).map((l) => l.demande).join() === (await laDemande('awa', PHOTO)).retrait, 'elle avait retiré la demande faite à Inès seule : elle le lui redit, une fois');
  await rallumer('sandrine');
  await telSandrine.locator('[data-geste="classe"]').waitFor();
  await laisserFaire(telSandrine);
  verifier(pareils(redonnes(), complet) && lettresDe(ines, 'demande-suivie', recents).length === 1, 'Sandrine rouvre l’app la dernière : tout est déjà reparti');
  await jusqua(async () => (await leSupport('julien', COURS)).arrive, 'le cours chez Julien');

  // Léa rouvre l'app : Julien n'a jamais eu son PDF.
  await auSuivi(ordiJulien);
  await laColonne(ordiJulien, ATTESTATION).click();
  await laLigne(ordiJulien, 'Léa Martin').click();
  await depliee(ordiJulien, 'Léa Martin').getByText('le fichier arrive').waitFor();
  await rallumer('lea');
  await depliee(ordiJulien, 'Léa Martin').locator('[data-geste="ouvrir"]').waitFor();
  await jusqua(async () => (await laDemande('lea', ATTESTATION)).reponse.recues?.[julien.cle()], 'le reçu de Julien');
  verifier((await sesFichiers('julien')).some((f) => f.equals(attestation)), 'le téléphone de Léa le redonne tout seul : Julien l’ouvre enfin, et rend son reçu');

  // Le 4 janvier. Inès rouvre l'app, et Karim entre dans la classe.
  await Promise.all(['awa', 'julien', 'sandrine', 'lea'].map(eteindre));
  await avancer(20 * JOUR);
  await rallumer('ines');
  await telInes.locator('.touche', { hasText: ATTESTATION }).waitFor();
  await jusqua(async () => (await laDemande('ines', PHOTO)).retrait && (await laDemande('ines', BLOUSE)).retrait && (await leSupport('ines', VIDEO)).retrait, 'les trois retraits chez Inès');
  await capturer(telInes, '225-apprenant-sept-semaines-apres');
  const chezInes = await texteDe(telInes);
  verifier(/à faire · en retard · avant ven\. 20 nov\./.test(chezInes) && !chezInes.includes(PHOTO) && !chezInes.includes(BLOUSE), 'sept semaines après, Inès retrouve l’attestation, en retard, et plus les deux demandes retirées');
  const lireLeCours = async (page) => {
    await page.click('[data-geste="classe"]');
    await laLigne(page, 'Documentation').getByText('2 supports de cours').waitFor();
    await laLigne(page, 'Documentation').click();
    await laLigne(page, COURS).click();
    await page.locator('#feuilles', { hasText: 'Un routeur relie deux réseaux' }).waitFor();
  };
  await lireLeCours(telInes);
  verifier(true, 'dans la documentation, la vidéo retirée n’est plus là, et le cours s’ouvre : son fichier est encore sur les relais');
  const telKarim = await lApprenant('karim', karim, classe.accepter(['Karim', 'Benali', karim], horloge()));
  await telKarim.locator('.touche', { hasText: ATTESTATION }).waitFor();
  const chezKarim = await texteDe(telKarim);
  await lireLeCours(telKarim);
  verifier((await demandesDe('karim')).length === 1 && !/en retard|avant ven/.test(chezKarim), 'Karim arrive en janvier : il a la demande, sans être en retard, et la documentation');

  // La photo de Noah n'arrivera plus.
  await rallumer('awa');
  await laisserFaire(telAwa);
  verifier(!lettresDe(ines, 'demande-suivie', recents).length, 'vingt jours après l’avoir redit à Inès, Awa rouvre l’app : son retrait ne repart pas encore');
  await auSuivi(telAwa);
  await laLigne(telAwa, ATTESTATION).click();
  await laLigne(telAwa, 'Noah Petit').click();
  await depliee(telAwa, 'Noah Petit').getByText('pas arrivé').waitFor();
  await capturer(telAwa, '226-formateur-fichier-pas-arrive');
  await telAwa.click('[data-geste="redemander"]');
  await telAwa.fill('#mot', 'Ta photo n’est pas arrivée.');
  await telAwa.click('.touche[data-geste="valider"]');
  await rallumer('noah');
  await telNoah.locator('.touche', { hasText: ATTESTATION }).click();
  await telNoah.getByText('Ta photo n’est pas arrivée.').waitFor();
  verifier(true, 'passé trente jours, l’écran d’Awa dit que la photo de Noah n’est pas arrivée : elle la lui redemande');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await reseauDeLea.fermer();
  await relais.fermer();
}
conclure();
