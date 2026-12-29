// Les annonces qui portent un fichier ou un lien. Lundi, Awa joint le planning à la sienne, après une
// vidéo trop lourde. Léa et Julien l'ouvrent. Awa corrige le texte, puis remplace le planning par une
// photo, qui arrive en deux fois chez Noah. Julien joint le même planning à la sienne, et son réseau
// tombe pendant l'envoi. Trois semaines après, les relais allaient tout effacer.
//
// classe.mjs joue les annonces sans fichier : les trente secondes, le soir, « Écouter », le retrait.
//
// npm run construire, puis npm run annonces.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, adresses, choisirUnFichier, coeur, deQuoiLire, defilerJusqua, ditsALaVoix, enregistre, horloge, lancerLeNavigateur, pages, regler, serveur, uneClasse } from './banc.mjs';
import { aLaClasse, agrandir, avancer, capturer, capturerLEchec, classeDe, conclure, enPdf, eteindre, gardesDe, jusqua, ouvrirUnAppareil, rallumer, rendreAuRelais, reseau, seRecouvrent, simulerUneVoix, texteDe, tropPetits, verifier } from './banc.mjs';

const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
regler(new Date('2026-11-16T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const reseauDeJulien = await reseau(relais);
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, lea, noah, karim] = Array.from({ length: 6 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const classe = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], [['Léa', 'Martin', lea], ['Noah', 'Petit', noah]], LUNDI_9);
const autreClasse = uneClasse('BTS SIO 1', [['Sandrine', 'Robert', sandrine]], [['Noah', 'Petit', noah]], LUNDI_9);
const ouvrir = async (nom, cles, stockage, { options = TEL, liste = LISTE, avant } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles.secrets(), liste, stockage, avant });
  page.setDefaultTimeout(15_000);
  return page;
};
const lApprenant = (nom, cles, acceptation) => ouvrir(nom, cles, { classes: [classe.chezUnApprenant(acceptation)] });
/// Un stockage lent : la lecture que demande la première annonce finit après celles des suivantes.
const stockageLent = () => {
  const { getAllKeys } = IDBObjectStore.prototype;
  let lente = false;
  IDBObjectStore.prototype.getAllKeys = function () {
    const debut = performance.now();
    const tenir = () => performance.now() - debut < 500 && (this.count().onsuccess = tenir);
    if (!lente && localStorage.getItem('opl_proto_karim_classes').includes('annoncesDeLaClasse')) {
      lente = true;
      tenir();
    }
    return getAllKeys.call(this);
  };
};
/// Le dernier fichier joint à une annonce que garde un appareil, tel que son texte le dit.
const jointsDe = async (nom) => (await classeDe(nom)).annoncesDeLaClasse.filter((t) => t.startsWith('opn-link·annonce·v2')).map((t) => coeur.lire_fichier(t.split('\n').at(-2)));
const empreintesDe = async (nom) => [...(await gardesDe(nom, 'fichiers')).keys()];
const sous = (etiquette) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === etiquette));
const LE_FIL = coeur.etiquette_du_fil(classe.fil);

const auFil = async (page) => {
  await aLaClasse(page);
  if (await page.locator('.plan').count()) await page.click('[data-onglet="fil"]');
};
const laNote = (page, texte) => page.locator('article.note', { hasText: texte });
const publier = async (page) => {
  await page.click('[data-geste="publier"]:not(.attend)');
  await page.getByText(/part à la classe dans \d+\s*s/).waitFor();
};
const attendre30s = async (page) => {
  await avancer(31_000);
  await page.locator('[data-geste="annulerAnnonce"]').waitFor({ state: 'detached' });
};
const TEXTE = 'La semaine prochaine change : le planning est joint.\nLes salles sont sur https://centre.exemple.fr/salles?semaine=48&groupe=2.';

try {
  const planning = await enPdf(navigateur, '<h1>Planning du 23 novembre</h1><p>Lundi 23, le cours a lieu en salle B12.</p><p>Mardi 24, pas de cours.</p>');
  const telAwa = await ouvrir('awa', awa, { classes: [classe.chezUnResponsable('chef')], moi: { prenom: 'Awa', nom: 'Diallo' } });
  const telLea = await lApprenant('lea', lea, classe.membres[0]);
  // L'heure du téléphone de Léa retarde de trente secondes.
  await pages.lea.contexte.clock.setSystemTime(new Date(horloge() - 30_000));
  const ordiJulien = await ouvrir('julien', julien, { classes: [classe.chezUnResponsable('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: ORDI, liste: { principaux: reseauDeJulien.urls, secours: [] } });

  // Ce que l'app ne prend pas : elle dit où le mettre.
  await auFil(telAwa);
  await capturer(telAwa, '110-formateur-joindre');
  await telAwa.fill('#annonce', TEXTE);
  await choisirUnFichier(telAwa, '[data-geste="joindre"]', 'cours-4-en-video.mp4', Buffer.alloc(1_200_000), 'video/mp4');
  await telAwa.locator('.fichier.faux').waitFor();
  await defilerJusqua(telAwa.locator('.erreur'));
  await capturer(telAwa, '111-formateur-joint-trop-lourd');
  verifier(
    (await texteDe(telAwa)).includes('Trop lourd pour partir d’ici : 1 Mo au plus. Range-le où le centre range ses fichiers, et colle son lien dans ton annonce.') &&
      (await telAwa.locator('.touche.attend').count()) === 1 &&
      (await telAwa.inputValue('#annonce')) === TEXTE,
    'une vidéo de 1,2 Mo : l’app dit où la mettre, la touche attend, et le texte reste',
  );
  await telAwa.click('[data-geste="enlever"]');
  await choisirUnFichier(telAwa, '[data-geste="joindre"]', 'compte-rendu.docx', Buffer.from('PK'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  await telAwa.locator('.fichier.faux').waitFor();
  verifier((await texteDe(telAwa)).includes('Ce fichier ne s’ouvre pas dans l’app. Joins une photo ou un PDF, ou colle un lien dans ton annonce.'), 'un document Word : l’app dit ce qu’elle prend');
  await telAwa.click('[data-geste="enlever"]');
  verifier((await telAwa.locator('[data-geste="joindre"]').count()) === 1 && (await telAwa.locator('.touche.attend, .erreur').count()) === 0, '« Enlever » : la touche revient, et l’erreur s’en va');

  // Le planning part avec l'annonce, au bout de trente secondes.
  await choisirUnFichier(telAwa, '[data-geste="joindre"]', 'planning.pdf', planning);
  await telAwa.locator('.fichier:not(.faux)', { hasText: `PDF · ${Math.round(planning.length / 1000)}` }).waitFor();
  await telAwa.fill('#annonce', '  ');
  await telAwa.click('.touche[data-geste="publier"]');
  verifier((await telAwa.getByText('Écris ton annonce.').count()) === 1 && (await telAwa.locator('.fichier', { hasText: 'planning.pdf' }).count()) === 1, 'un fichier sans texte ne part pas : l’écran demande l’annonce, et le fichier reste');
  await telAwa.fill('#annonce', TEXTE);
  verifier((await telAwa.locator('.erreur, .faux').count()) === 0, 'l’erreur s’en va dès qu’Awa écrit');
  await capturer(telAwa, '112-formateur-joint');
  const petits = await tropPetits(telAwa);
  verifier(!petits.length && (await agrandir(telAwa, '112b-formateur-joint-200')), `le fil, un fichier joint : des gestes de 44 pixels au moins (${petits.join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);
  const compose = async () => [await telAwa.inputValue('#annonce'), await telAwa.locator('.bloc .fichier b').allInnerTexts()].flat().join(' · ');
  await telAwa.click('[data-geste="retour"]');
  await auFil(telAwa);
  verifier((await compose()) === `${TEXTE} · planning.pdf`, 'Awa quitte le fil et y revient : l’annonce commencée est toujours là, avec son fichier');
  await publier(telAwa);
  await capturer(telAwa, '113-formateur-annonce-en-attente');
  verifier((await telAwa.locator('.rangee', { hasText: 'Ton annonce, avec planning.pdf' }).count()) === 1, 'l’annonce attend trente secondes, et l’écran dit qu’elle porte le fichier');
  await telAwa.click('[data-geste="annulerAnnonce"]');
  await telAwa.locator('#annonce').waitFor();
  await avancer(31_000);
  await telAwa.waitForTimeout(1200);
  verifier(
    (await telAwa.inputValue('#annonce')) === TEXTE && (await telAwa.locator('.fichier', { hasText: 'planning.pdf' }).count()) === 1 && !sous(LE_FIL).length && !(await empreintesDe('awa')).length,
    '« Annuler » rend le texte et le fichier, rien n’est parti, et l’appareil n’en garde pas de copie',
  );
  await publier(telAwa);
  await telAwa.reload();
  await auFil(telAwa);
  verifier((await telAwa.getByText('Ton annonce, avec planning.pdf').count()) === 1, 'l’app se recharge pendant l’attente : l’annonce et son fichier sont toujours là');
  await attendre30s(telAwa);
  const [duPlanning] = await jointsDe('awa');
  await jusqua(() => sous(duPlanning.etiquette).length === 1, 'le planning sur le relais');
  await jusqua(async () => !(await classeDe('awa')).aConfier.length, 'le planning, noté comme parti');
  await jusqua(() => deQuoiLire(telAwa), 'de quoi relire son planning sans réseau, gardé chez Awa');

  // Léa le lit, avec son lien et son fichier. Julien aussi, sans pouvoir le modifier.
  await laNote(telLea, 'le planning est joint').waitFor();
  verifier(true, 'Léa la voit dès qu’elle part, sur un téléphone dont l’heure retarde de trente secondes');
  await simulerUneVoix('lea');
  await telLea.reload();
  await telLea.click('[data-geste="ecouter"]');
  verifier((await ditsALaVoix(telLea)).join() === TEXTE.replace(/https:.*2/, 'un lien'), '« Écouter » dit « un lien », sans épeler l’adresse');
  await capturer(telLea, '114-apprenant-annonce-avec-un-fichier');
  const liens = (page) => page.locator('.lu a').evaluateAll((a) => a.map((x) => [x.textContent, x.href, x.target, x.rel].join(' ')));
  const adresse = 'https://centre.exemple.fr/salles?semaine=48&groupe=2';
  verifier(
    (await liens(telLea)).join() === `${adresse} ${adresse} _blank noopener noreferrer` && (await telLea.locator('.lu').innerText()).endsWith('groupe=2.'),
    'l’adresse écrite dans l’annonce s’ouvre d’un geste, à part, sans le point de la phrase, et sans dire d’où on vient',
  );
  const petitsChezLea = await tropPetits(telLea);
  verifier(!petitsChezLea.length && (await agrandir(telLea, '114b-apprenant-annonce-200')), `chez Léa, des gestes de 44 pixels au moins, le lien compris (${petitsChezLea.join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);
  await jusqua(async () => (await empreintesDe('lea')).includes(duPlanning.empreinte), 'le planning chez Léa');
  await telLea.click('[data-geste="ouvrirLeJoint"]');
  await telLea.locator('.feuille').waitFor();
  await capturer(telLea, '115-apprenant-lire-un-fichier-joint');
  const lu = await texteDe(telLea);
  const garde = await enregistre(telLea, '.touche[data-geste="enregistrer"]');
  verifier(/planning Awa Diallo · PDF · \d+ Ko/.test(lu) && lu.includes('Lundi 23, le cours a lieu en salle B12.') && garde.nom === 'planning.pdf' && garde.octets.equals(planning), 'Léa ouvre le planning dans l’app, voit de qui il vient, et l’enregistre tel qu’il est parti');
  await telLea.click('[data-geste="retour"]');
  verifier((await telLea.locator('.semaine').count()) === 1, '« Retour » : l’écran du jour');
  await auFil(ordiJulien);
  await laNote(ordiJulien, 'le planning est joint').waitFor();
  await jusqua(async () => (await empreintesDe('julien')).includes(duPlanning.empreinte), 'le planning chez Julien');
  await jusqua(() => deQuoiLire(ordiJulien), 'de quoi lire un PDF, gardé chez Julien');
  await capturer(ordiJulien, '116-julien-fil');
  verifier((await ordiJulien.locator('[data-geste="modifier"]').count()) === 0 && (await liens(ordiJulien)).length === 1, 'chez Julien, la même annonce, qu’il ne peut que retirer, et de quoi lire le planning sans réseau');
  await ordiJulien.click('[data-geste="ouvrirLeJoint"]');
  await ordiJulien.locator('.feuille.dessinee canvas[data-dessinee]').waitFor();
  verifier((await texteDe(ordiJulien)).includes('planning Awa Diallo · PDF'), 'Julien ouvre le planning dans l’app');
  await ordiJulien.click('[data-geste="retour"]');
  await ordiJulien.locator('#annonce').waitFor();

  // Awa corrige son texte : le même fichier reste joint, sans repartir.
  await telAwa.click('[data-geste="modifier"]');
  const aModifier = await compose();
  await telAwa.click('[data-geste="retour"]');
  await auFil(telAwa);
  verifier(aModifier === `${TEXTE} · planning.pdf` && (await compose()) === '', '« Modifier » reprend le texte et le fichier. Quitter l’écran laisse tomber la modification');
  await telAwa.click('[data-geste="modifier"]');
  await telAwa.fill('#annonce', 'Lundi et mardi changent : le planning est joint.');
  await publier(telAwa);
  await attendre30s(telAwa);
  await laNote(telLea, 'Lundi et mardi changent').waitFor();
  await telAwa.getByText('Tout est parti').waitFor();
  const [apresCorrection] = await jointsDe('lea');
  verifier(
    (await telLea.getByText(/· modifiée/).count()) === 1 && apresCorrection.etiquette === duPlanning.etiquette && sous(duPlanning.etiquette).length === 1 && (await empreintesDe('lea')).includes(duPlanning.empreinte),
    'Awa corrige le texte : le planning reste joint, et ne repart pas',
  );

  // Une photo prend sa place : le planning s'efface partout.
  await telAwa.click('[data-geste="modifier"]');
  await telAwa.click('[data-geste="enlever"]');
  await choisirUnFichier(telAwa, '[data-geste="joindre"]', 'tableau.png', await telLea.screenshot(), 'image/png');
  await telAwa.locator('.fichier', { hasText: 'tableau.jpg' }).waitFor();
  await publier(telAwa);
  await attendre30s(telAwa);
  await telLea.locator('.fichier', { hasText: 'tableau.jpg' }).waitFor();
  const [duTableau] = await jointsDe('awa');
  for (const nom of ['awa', 'julien', 'lea']) await jusqua(async () => (await empreintesDe(nom)).join() === duTableau.empreinte, `chez ${nom}, le tableau seul`);
  verifier(true, 'une photo remplace le planning : chaque appareil reçoit la photo, et efface le planning (règle 9)');
  await telLea.click('[data-geste="ouvrirLeJoint"]');
  await telLea.locator('img.piece').waitFor();
  await capturer(telLea, '117-apprenant-lire-une-photo-jointe');
  verifier(await telLea.locator('img.piece').evaluate((i) => i.complete && i.naturalWidth > 0), 'Léa regarde la photo dans l’app');
  await telLea.click('[data-geste="retour"]');

  // Noah suit deux classes. La photo finit d'arriver pendant qu'il regarde l'autre.
  const [enRetard] = sous(duTableau.etiquette);
  relais.gardes.splice(relais.gardes.indexOf(enRetard), 1);
  const telNoah = await ouvrir('noah', noah, { classes: [classe.chezUnApprenant(classe.membres[1]), autreClasse.chezUnApprenant(autreClasse.membres[0])], 'derniere-classe': classe.code });
  await telNoah.click('[data-geste="ouvrirLeJoint"]');
  await telNoah.getByText('Le document arrive. Il s’ouvrira ici.').waitFor();
  verifier(!(await telNoah.locator('.touche').count()), 'la photo n’est pas encore entière chez Noah : l’écran le dit, sans rien à enregistrer');
  await telNoah.click('[data-geste="retour"]');
  const passerA = async (nom) => {
    await telNoah.click('[data-geste="mesClasses"]');
    await telNoah.locator('[data-geste="choisir"]', { hasText: nom }).click();
    await telNoah.locator('header.barre [data-geste="mesClasses"]', { hasText: nom }).waitFor();
  };
  await passerA('BTS SIO 1');
  await rendreAuRelais(relais, [enRetard]);
  await passerA('BTS SIO 2');
  await telNoah.click('[data-geste="ouvrirLeJoint"]');
  await telNoah.locator('img.piece').waitFor();
  verifier(true, 'son dernier morceau arrive pendant que Noah regarde son autre classe : la photo s’ouvre à son retour');

  // Julien joint le même planning à trois annonces. Son réseau tombe avant que la deuxième parte, et il retire la
  // troisième avant qu'il revienne.
  const annoncer = async (texte) => {
    await ordiJulien.fill('#annonce', texte);
    await choisirUnFichier(ordiJulien, '[data-geste="joindre"]', 'planning.pdf', planning);
    await ordiJulien.locator('[data-geste="enlever"]').waitFor();
    await publier(ordiJulien);
  };
  await annoncer('Le groupe A suit ce planning.');
  await attendre30s(ordiJulien);
  await laNote(telLea, 'Le groupe A suit ce planning.').waitFor();
  await annoncer('Le groupe B aussi.');
  reseauDeJulien.couper();
  await attendre30s(ordiJulien);
  await annoncer('Le groupe C non plus.');
  await attendre30s(ordiJulien);
  await laNote(ordiJulien, 'Le groupe C non plus.').waitFor();
  const retire = (await jointsDe('julien')).filter((f) => f.nom === 'planning.pdf');
  await laNote(ordiJulien, 'Le groupe C non plus.').locator('[data-geste="retirer"]').click();
  await attendre30s(ordiJulien);
  await laNote(ordiJulien, 'Le groupe C non plus.').waitFor({ state: 'detached' });
  await eteindre('julien');
  reseauDeJulien.retablir();
  await telLea.waitForTimeout(500);
  verifier((await laNote(telLea, 'Le groupe B aussi.').count()) === 0, 'sans réseau, l’annonce de Julien ne part pas');
  await rallumer('julien');
  await laNote(telLea, 'Le groupe B aussi.').waitFor();
  const lesPlannings = (await jointsDe('julien')).filter((f) => f.nom === 'planning.pdf');
  await jusqua(() => lesPlannings.every((f) => sous(f.etiquette).length === 1), 'les deux plannings sur le relais');
  verifier(
    lesPlannings.length === 2 && lesPlannings[0].etiquette !== lesPlannings[1].etiquette && lesPlannings[0].empreinte === lesPlannings[1].empreinte,
    'il rouvre l’app avec du réseau : l’annonce part, et son fichier aussi. Le même fichier joint deux fois part deux fois, chacun avec sa clé',
  );
  await ordiJulien.getByText('Tout est parti').first().waitFor();
  await ordiJulien.waitForTimeout(500);
  verifier(retire.length === 3 && retire.filter((f) => sous(f.etiquette).length).length === 2, 'le fichier de l’annonce retirée ne part pas');
  await auFil(ordiJulien);
  await laNote(ordiJulien, 'Le groupe A suit ce planning.').locator('[data-geste="retirer"]').click();
  await attendre30s(ordiJulien);
  await telLea.click('[data-geste="classe"]');
  await laNote(telLea, 'Le groupe B aussi.').waitFor();
  await laNote(telLea, 'Le groupe A suit ce planning.').waitFor({ state: 'detached' });
  await telLea.waitForTimeout(500);
  verifier((await empreintesDe('lea')).includes(duPlanning.empreinte), 'Julien retire la première : le planning reste chez Léa, l’autre annonce le porte encore');
  await capturer(telLea, '118-apprenant-classe');

  // Des adresses au milieu d'un texte, et ce qui n'en est pas une.
  await telAwa.fill('#annonce', 'Le plan (https://exemple.fr/plan), puis (Https://fr.wikipedia.org/wiki/Java_(langage)) et https://fr.wikipedia.org/wiki/Rust_(langage) !\n<b>gras</b>, http://, javascript:alert(1) et https://exemple.fr/une-adresse-tres-longue-qui-ne-tient-pas-sur-une-seule-ligne-de-telephone');
  await publier(telAwa);
  await attendre30s(telAwa);
  await laNote(telLea, 'Le plan (').waitFor();
  const adressesDuTexte = (await laNote(telLea, 'Le plan (').locator('.lu a').evaluateAll((a) => a.map((x) => x.href))).join(' ');
  verifier(
    adressesDuTexte === 'https://exemple.fr/plan https://fr.wikipedia.org/wiki/Java_(langage) https://fr.wikipedia.org/wiki/Rust_(langage) https://exemple.fr/une-adresse-tres-longue-qui-ne-tient-pas-sur-une-seule-ligne-de-telephone' &&
      (await laNote(telLea, 'Le plan (').locator('.lu').innerText()).includes('<b>gras</b>, http://, javascript:alert(1) et'),
    'entre parenthèses, avec une majuscule ou des parenthèses dedans : chaque adresse s’ouvre, et le reste s’affiche tel quel',
  );
  await defilerJusqua(laNote(telLea, 'Le plan ('));
  await capturer(telLea, '119-apprenant-liens');
  const recouverts = await seRecouvrent(telLea);
  verifier(!recouverts.length, `deux liens l’un sous l’autre ne se recouvrent pas (${recouverts.join(', ') || 'aucun'})`);
  verifier(await agrandir(telLea, '119b-apprenant-liens-200'), 'une longue adresse se coupe : rien ne sort de l’écran à 200 %');
  await telLea.click('[data-geste="retour"]');
  await telLea.click('[data-geste="messages"]');
  await telLea.locator('[data-geste="conversation"]', { hasText: 'Awa Diallo' }).click();
  await telLea.fill('#message', 'Mon rapport : https://exemple.fr/rapport');
  await telLea.click('[data-geste="envoyerMessage"]');
  await telLea.locator('.bulle a[href="https://exemple.fr/rapport"]').waitFor();
  const petitsLiens = await tropPetits(telLea);
  await capturer(telLea, '120-apprenant-message-avec-un-lien');
  verifier(!petitsLiens.length, `dans un message aussi, une adresse s’ouvre d’un geste (${petitsLiens.join(', ') || '44 pixels au moins'})`);

  // Trois semaines après, les relais vont effacer le tableau. Awa rouvre l'app, puis Julien.
  await Promise.all(['awa', 'julien', 'lea'].map(eteindre));
  await avancer(22 * JOUR);
  const recents = (etiquette) => sous(etiquette).filter((e) => e.created_at > (horloge() - HEURE) / 1000).length;
  await rallumer('awa');
  const surLeFil = () => sous(LE_FIL).filter((e) => e.created_at > (horloge() - HEURE) / 1000).map((e) => coeur.dechiffrer_du_fil(classe.fil, e.content));
  const gardees = (await classeDe('awa')).annoncesDeLaClasse;
  await jusqua(() => surLeFil().length === gardees.length, 'chaque annonce, de nouveau sur le fil');
  const redonnes = recents(duTableau.etiquette);
  await rallumer('julien');
  await auFil(ordiJulien);
  await ordiJulien.waitForTimeout(3000);
  verifier(redonnes === sous(duTableau.etiquette).length - redonnes && recents(duTableau.etiquette) === redonnes && surLeFil().sort().join() === [...gardees].sort().join(), `trois semaines après, Awa redonne aux relais chaque annonce et chaque retrait, avec la photo. Julien voit que c’est fait : tout repart une seule fois (${gardees.length} textes)`);
  await avancer(12 * JOUR);
  // Le fil a reçu depuis plus de messages qu'un relais n'en rend d'un coup. La première page s'arrête dans
  // la seconde d'une annonce, et plus bas, une seule seconde en remplit une entière.
  relais.auPlus = 100;
  const seconde = Math.floor(horloge() / 1000) - 3600;
  const auFilDe = (quand, contenu = 'illisible') => JSON.parse(coeur.evenement_nostr(LE_FIL, seconde + 30 * 86_400, contenu, quand));
  const bavardage = (combien, quand) => Array.from({ length: combien }, (_, n) => auFilDe(quand(n)));
  const deJeudi = awa.publier_annonce(classe.fil, coeur.nouvel_identifiant(), seconde * 1000, 'Jeudi, le cours commence à 10 h.', seconde * 1000, seconde * 1000);
  await rendreAuRelais(relais, [
    ...bavardage(150, () => seconde - 60),
    auFilDe(seconde, coeur.chiffrer_pour_le_fil(classe.fil, deJeudi)),
    ...bavardage(20, () => seconde),
    ...bavardage(99, (n) => seconde + 1 + n),
  ]);
  // Les morceaux arrivent bien après les annonces, et après la première lecture du stockage.
  relais.lectureMs = 800;
  const deKarim = classe.accepter(['Karim', 'Benali', karim], horloge());
  const telKarim = await ouvrir('karim', karim, { classes: [classe.chezUnApprenant(deKarim)], fichiers: true }, { avant: stockageLent });
  await auFil(telKarim);
  await laNote(telKarim, 'Lundi et mardi changent').locator('[data-geste="ouvrirLeJoint"]').click();
  await telKarim.locator('img.piece').waitFor();
  await jusqua(async () => (await empreintesDe('karim')).length === 2, 'la photo et le planning chez Karim');
  relais.lectureMs = 0;
  verifier(true, 'Karim arrive en décembre, cinq semaines après : les annonces lui viennent d’un coup, il ouvre la photo, et l’autre fichier arrive aussi');
  await telKarim.click('[data-geste="retour"]');
  await laNote(telKarim, 'Jeudi, le cours commence à 10 h.').waitFor();
  verifier((await laNote(telKarim, 'Le groupe B aussi.').count()) === 1, 'le relais ne rend que cent messages à la fois : le téléphone demande la suite, et toutes les annonces arrivent');

  // Chacun ne garde que ce qui sert : la photo enlevée et le planning retiré, plus aucun fichier.
  await auFil(telAwa);
  await laNote(telAwa, 'Lundi et mardi changent').locator('[data-geste="modifier"]').click();
  await telAwa.click('[data-geste="enlever"]');
  await publier(telAwa);
  await attendre30s(telAwa);
  await jusqua(async () => (await empreintesDe('karim')).join() === duPlanning.empreinte, 'chez Karim, le planning seul');
  verifier(
    (await laNote(telKarim, 'Lundi et mardi changent').locator('.fichier').count()) === 0 && (await laNote(telKarim, 'Le groupe B aussi.').locator('.fichier').count()) === 1,
    'Awa enlève la photo : l’annonce reste sans fichier, et la photo s’efface chez Karim',
  );
  await laNote(telAwa, 'Le groupe B aussi.').locator('[data-geste="retirer"]').click();
  await attendre30s(telAwa);
  await laNote(telKarim, 'Le groupe B aussi.').waitFor({ state: 'detached' });
  for (const nom of ['awa', 'karim']) await jusqua(async () => !(await empreintesDe(nom)).length, `chez ${nom}, plus de fichier`);
  verifier(!(await empreintesDe('awa')).length && !(await classeDe('awa')).aConfier.length, 'la dernière annonce retirée, plus aucun fichier ne reste');
  verifier([...adresses].every((a) => a.startsWith('127.0.0.1')), `aucune requête ne quitte la machine (${[...adresses].join(', ')})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await reseauDeJulien.fermer();
  await relais.fermer();
}
conclure();
