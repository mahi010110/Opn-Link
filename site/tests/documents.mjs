// Les documents, de bout en bout. Awa envoie le règlement et la charte à sa classe, après quatre PDF
// que l'app refuse. Noah les lit jusqu'au bout et les signe d'un seul dessin, pendant que son réseau
// tombe. Yanis signe de son nom, pendant qu'Awa montre le règlement à la salle. Chacun fait le PDF
// signé sur son appareil. Awa envoie ensuite à Léa seule un certificat à garder, et à tous une photo.
// Le soir, elle envoie un dernier document, qui n'arrive que le lendemain. Ce qui attend une autre heure
// se montre à la sienne.
//
// Les classes se posent dans le stockage, déjà faites. Ce qui se passe les jours d'après, relancer,
// contresigner, retirer, est dans suivi.mjs.
//
// npm run construire, puis npm run documents.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lancerRelais } from '../outils/relais.mjs';
import { DIST, ORDI, TEL, adresses, choisirUnFichier, coeur, deQuoiLire, enregistre, horloge, lancerLeNavigateur, lireJusquAuBout, pages, regler, serveur, uneClasse } from './banc.mjs';
import { agrandir, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, enPdf, gardesDe, jusqua, ouvrirUnAppareil, pagesDuPdf, pdfEcrit, publierSur, reseau, stocke, texteDe, tropPetits, verifier } from './banc.mjs';

const papier = await import(pathToFileURL(join(DIST, 'papier', 'opn_papier.js')).href);
await papier.default({ module_or_path: readFileSync(join(DIST, 'papier', 'opn_papier_bg.wasm')) });

const HEURE = 3_600_000;
const MARDI = new Date('2026-11-17T10:00:00+01:00');
regler(MARDI);
const relais = [await lancerRelais(0, { horloge, reponseMs: 100 }), await lancerRelais(0, { horloge, reponseMs: 100 })];
const LISTE = { principaux: relais.map((r) => r.url), secours: [] };
const reseauDeNoah = await reseau(...relais);
const navigateur = await lancerLeNavigateur();

const [awa, julien, noah, yanis, lea, ines] = Array.from({ length: 6 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const classe = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], [['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Léa', 'Martin', lea], ['Inès', 'Roux', ines]], LUNDI_9);
const ouvrir = async (nom, cles, stockage, { options = TEL, url, liste = LISTE } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), url, cles: cles.secrets(), liste, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const documentsDe = async (nom) => (await stocke(pages[nom].page, nom, 'classes'))[0].documents ?? [];
const surLesRelais = () => [...new Map(relais.flatMap((r) => r.gardes).map((e) => [e.id, e])).values()];
const sansNom = async (page) => !/Noah|Petit|Yanis|Haddad|Léa|Martin|Inès|Roux/i.test(await texteDe(page));

const article = (titre, fois = 6) => `<h2>${titre}</h2>${'<p>L’apprenant suit tous les cours prévus à son emploi du temps. Sa présence est signée à chaque demi-journée. Une absence se justifie dans les 48 heures.</p>'.repeat(fois)}`;

try {
  const reglement = await enPdf(navigateur, `<section><h1>Règlement intérieur</h1>${article('Article 1. Objet')}</section><section>${article('Article 2. Assiduité')}</section>${article('Article 3. Matériel')}`);
  const charte = await enPdf(navigateur, `<h1>Charte informatique</h1>${article('Article 1. Les ordinateurs du centre', 2)}`);
  const certificat = await enPdf(navigateur, '<h1>Certificat de scolarité</h1><p>Léa Martin suit la formation BTS SIO 2.</p>');

  // Quatre fichiers qu'on ne peut pas faire signer : l'app le dit avant de les envoyer.
  const telAwa = await ouvrir('awa', awa, { classes: [classe.chezUnResponsable('chef')], moi: { prenom: 'Awa', nom: 'Diallo' } });
  await telAwa.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="suivi"]');
  await capturer(telAwa, '80-formateur-suivi-vide');
  const unePage = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'];
  const refuses = [
    ['photo.png', 'image/png', await telAwa.screenshot(), 'Ce fichier n’est pas un PDF. Enregistre ton document en PDF, puis choisis-le.'],
    ['lourd.pdf', 'application/pdf', Buffer.concat([charte, Buffer.alloc(1_000_000)]), 'Trop lourd pour partir d’ici : 1 Mo au plus.'],
    ['protege.pdf', 'application/pdf', pdfEcrit([...unePage, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>', `<< /Filter /Standard /V 1 /R 2 /O <${'41'.repeat(32)}> /U <${'42'.repeat(32)}> /P -4 >>`], '/Encrypt 4 0 R /ID [<00> <00>]'), 'Ce PDF est protégé : personne ne pourrait le signer.'],
    [
      'image-abimee.pdf',
      'application/pdf',
      pdfEcrit([
        ...unePage,
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /XObject << /I 5 0 R >> >> >>',
        '<< /Length 30 >>\nstream\nq 300 0 0 300 50 50 cm /I Do Q\nendstream',
        '<< /Type /XObject /Subtype /Image /Width 300 /Height 300 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length 12 >>\nstream\npas un JPEG.\nendstream',
      ]),
      'Ce PDF ne s’affiche pas en entier. Exporte-le de nouveau depuis ton logiciel.',
    ],
  ];
  let geste = '[data-geste="documentASigner"]';
  for (const [nom, sorte, octets, phrase] of refuses) {
    await choisirUnFichier(telAwa, geste, nom, octets, sorte);
    await telAwa.locator('.fichier.faux').filter({ hasText: nom.replace(/\.png$/, '') }).waitFor();
    verifier((await texteDe(telAwa)).includes(phrase) && (await telAwa.locator('.touche.attend').count()) === 1, `${nom} : « ${phrase.split(/[.:]/)[0].trim()} », sous le fichier, et rien ne peut partir`);
    geste = '[data-geste="changer"]';
  }
  await capturer(telAwa, '81-formateur-pdf-refuse');

  // Le règlement et la charte, avec leur titre, leur date, et trente secondes pour annuler.
  await choisirUnFichier(telAwa, geste, 'reglement-interieur_2026.pdf', reglement);
  await telAwa.locator('.touche:not(.attend)').waitFor();
  const [titre] = [telAwa.locator('.champ').first()];
  verifier((await titre.inputValue()) === 'Reglement interieur 2026' && (await texteDe(telAwa)).includes(`3 pages · ${Math.round(reglement.length / 1000)} Ko`), 'un bon PDF : son titre vient du nom du fichier, et l’écran dit ses trois pages');
  await titre.fill('  ');
  await telAwa.click('.touche[data-geste="partir"]');
  verifier((await telAwa.getByText('Donne-lui un titre.').count()) === 1 && !(await stocke(telAwa, 'awa', 'classes'))[0].envoiEnAttente, 'sans titre, rien ne part, et le champ le dit');
  await titre.fill('Règlement intérieur');
  await choisirUnFichier(telAwa, '[data-geste="ajouter"]', 'charte-informatique.pdf', charte);
  await telAwa.locator('.touche:not(.attend)').waitFor();
  verifier((await titre.inputValue()) === 'Règlement intérieur' && (await telAwa.locator('.champ').nth(1).inputValue()) === 'Charte informatique' && !(await telAwa.locator('.erreur').count()), 'un deuxième document s’ajoute : le titre corrigé reste, sans son erreur');
  await capturer(telAwa, '82-formateur-envoyer');
  const avant = () => telAwa.locator('.rangee', { hasText: 'Avant le' }).innerText();
  verifier((await avant()).includes('Vendredi 20 novembre'), 'le dernier jour proposé : le vendredi, à trois jours au moins');
  await telAwa.click('[data-geste="leJour"]');
  await telAwa.check('input[value="2026-11-23"]');
  await capturer(telAwa, '83-formateur-avant-le');
  verifier((await avant()).includes('Lundi 23 novembre') && (await telAwa.locator('input[name="avant"][value="2026-11-22"]').count()) === 0, '« Changer » ouvre les jours, sans les dimanches : Awa choisit lundi 23');
  await telAwa.check('input[value="2026-11-20"]');
  await telAwa.click('[data-geste="leJour"]');
  await telAwa.click('[data-geste="choisir"]');
  verifier((await telAwa.locator('.touche.attend').innerText()).replace(/\s+/g, ' ') === 'Envoyer choisis à qui', '« Choisir » sans personne : la touche attend');
  await telAwa.locator('[data-geste="cocher"]', { hasText: 'Léa Martin' }).click();
  await capturer(telAwa, '84-formateur-choisir');
  verifier((await telAwa.locator('.touche').innerText()).trim() === 'Envoyer à Léa Martin', 'la touche dit à qui ça part (règle 1)');
  await telAwa.click('[data-geste="choisir"]');
  verifier((await telAwa.locator('.touche').innerText()).trim() === 'Envoyer aux 4', '« Toute la classe » : « Envoyer aux 4 »');
  const petits = await tropPetits(telAwa);
  verifier(!petits.length && (await agrandir(telAwa, '82b-formateur-envoyer-200')), `« À signer » : des gestes de 44 pixels au moins (${petits.join(', ') || 'tous'}), et rien ne sort de l’écran à 200 %`);

  const avantTout = surLesRelais().length;
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText(/part à la classe dans \d+\s*s/).waitFor();
  await capturer(telAwa, '85-formateur-envoi-en-attente');
  verifier((await telAwa.locator('[data-geste="documentASigner"], [data-geste="documentAGarder"]').count()) === 0, 'l’envoi attend trente secondes, avec « Annuler » : un autre ne se prépare pas pendant ce temps');
  await telAwa.click('[data-geste="annulerEnvoi"]');
  await telAwa.locator('.touche[data-geste="partir"]:not(.attend)').waitFor();
  const repris = [await titre.inputValue(), await telAwa.locator('.champ').nth(1).inputValue(), await avant()].join(' · ');
  await avancer(31_000);
  await telAwa.waitForTimeout(1200);
  verifier(/^Règlement intérieur · Charte informatique · .*Vendredi 20 novembre/s.test(repris) && surLesRelais().length === avantTout, '« Annuler » rend les deux documents, leurs titres et leur date, et rien n’est parti');
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText(/part à la classe dans/).waitFor();
  await telAwa.reload();
  await telAwa.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="suivi"]');
  verifier((await telAwa.getByText(/part à la classe dans/).count()) === 1, 'l’app se recharge pendant l’attente : l’envoi est toujours là');
  await avancer(31_000);
  await telAwa.locator('[data-geste="document"]').nth(1).waitFor();
  const lignes = await telAwa.locator('[data-geste="document"]').allInnerTexts();
  verifier(lignes[0].includes('Règlement intérieur') && lignes[1].includes('Charte informatique') && lignes.every((l) => l.includes('0 sur 4 · avant ven. 20 nov.')), 'trente secondes après, il part : « Suivi » dit « 0 sur 4 · avant ven. 20 nov. », dans l’ordre choisi');
  await telAwa.getByText('Tout est parti').waitFor();

  // Noah les reçoit, et les lit sans que personne le sache.
  const telNoah = await ouvrir('noah', noah, { classes: [classe.chezUnApprenant(classe.membres[0])] }, { liste: { principaux: reseauDeNoah.urls, secours: [] } });
  await telNoah.locator('.touche[data-geste="lireEtSigner"]').waitFor();
  await jusqua(async () => (await documentsDe('noah')).filter((d) => d.arrive).length === 2, 'les deux fichiers chez Noah');
  await capturer(telNoah, '86-apprenant-jour-ensuite');
  const ensuite = await telNoah.locator('.rangee[data-geste="lireEtSigner"]').allInnerTexts();
  verifier(
    ensuite.length === 2 && /Règlement intérieur\s+à signer · avant ven\. 20 nov\./.test(ensuite[0]) && ensuite[1].includes('Charte informatique') && (await telNoah.locator('.touche').innerText()).replace(/\s+/g, ' ') === 'Lire et signer Règlement intérieur',
    'chez Noah, « Ensuite » les montre dans l’ordre d’Awa, et la touche porte le premier',
  );
  const evenements = surLesRelais();
  const pese = Math.max(...evenements.map((e) => Buffer.byteLength(JSON.stringify(['EVENT', e]))));
  verifier(
    evenements.every((e) => !/Règlement|Charte|opn-link|%PDF|Diallo/.test(e.content)) && pese <= 64 * 1024,
    `sur les relais, tout est chiffré, ni titre ni PDF ne s’y lisent, et chaque morceau tient dans leur limite (${(pese / 1024).toFixed(1)} Ko au plus)`,
  );
  const { fichier } = (await documentsDe('noah'))[0];
  const morceaux = evenements.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === coeur.lire_fichier(fichier).etiquette));
  const jours = (e) => (Number(e.tags.find(([t]) => t === 'expiration')[1]) - e.created_at) / 86_400;
  verifier(morceaux.length > 0 && morceaux.every((e) => jours(e) === 30), 'les relais gardent un document trente jours');

  const avantDeLire = surLesRelais().length;
  await telNoah.click('.touche[data-geste="lireEtSigner"]');
  await telNoah.locator('.feuille').nth(2).waitFor();
  await capturer(telNoah, '87-apprenant-lire');
  verifier(
    (await telNoah.locator('#touche .touche').isDisabled()) && (await texteDe(telNoah)).includes('Document suivant après la page 3') && (await texteDe(telNoah)).includes('Awa Diallo · à signer avant ven. 20 nov.'),
    'le règlement s’ouvre dans l’app : la touche attend la page 3',
  );
  await lireJusquAuBout(telNoah);
  verifier((await telNoah.locator('.touche').innerText()).replace(/\s+/g, ' ') === 'Document suivant Charte informatique', 'à la fin du premier, la touche ouvre le suivant');
  await telNoah.click('.touche[data-geste="suivant"]');
  await telNoah.locator('.gros', { hasText: 'Charte informatique' }).waitFor();
  await lireJusquAuBout(telNoah);
  await telNoah.waitForTimeout(600);
  verifier(surLesRelais().length === avantDeLire, 'lire n’envoie rien : personne ne sait que Noah a ouvert ses documents (règle 3)');
  await telNoah.click('.touche[data-geste="dessiner"]');
  await telNoah.locator('.dessin').waitFor();
  const ditAQui = await texteDe(telNoah);
  verifier(ditAQui.includes('Ta signature vaut aussi pour : Règlement intérieur') && ditAQui.includes('Ta signature part à Awa Diallo et Julien Morel.'), 'avant de signer, l’écran dit ce que la signature couvre, et à qui elle part (règle 1)');
  await telNoah.click('.touche[data-geste="valider"]');
  verifier((await telNoah.getByText('Dessine ta signature dans le cadre.').count()) === 1, '« Valider » sans dessin : une phrase sous le cadre');

  // Le dessin : un trait interrompu s'efface, et un écran qui se réécrit ne coupe pas celui en cours.
  const cadre = await telNoah.locator('.dessin').boundingBox();
  const point = (x, y) => [cadre.x + cadre.width * x, cadre.y + cadre.height * y];
  await telNoah.evaluate(([x, y]) => {
    const doigt = (type, dx) => document.querySelector('.dessin').dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: x + dx, clientY: y }));
    Element.prototype.setPointerCapture = () => {};
    doigt('pointerdown', 0);
    doigt('pointermove', 40);
    doigt('pointercancel', 40);
  }, point(0.3, 0.5));
  verifier((await telNoah.locator('.dessin path').count()) === 0, 'un trait que le téléphone interrompt disparaît : il n’était pas fini');
  await telNoah.mouse.move(...point(0.15, 0.6));
  await telNoah.mouse.down();
  for (let i = 0; i <= 15; i++) await telNoah.mouse.move(...point(0.15 + i * 0.02, 0.5 + 0.2 * Math.sin(i / 2)));
  const minute = await telNoah.locator('#quand').innerText();
  await avancer(60_000);
  reseauDeNoah.couper();
  await jusqua(async () => (await telNoah.locator('#quand').innerText()) !== minute, 'l’heure change à l’écran');
  for (let i = 16; i <= 35; i++) await telNoah.mouse.move(...point(0.15 + i * 0.02, 0.5 + 0.2 * Math.sin(i / 2)));
  await telNoah.mouse.up();
  await telNoah.mouse.move(...point(0.2, 0.85));
  await telNoah.mouse.down();
  await telNoah.mouse.move(...point(0.8, 0.8), { steps: 8 });
  await telNoah.mouse.up();
  await capturer(telNoah, '88-apprenant-dessiner');
  const largeur = await telNoah.locator('.dessin path').first().evaluate((p) => p.getBBox().width);
  verifier((await telNoah.locator('.dessin path').count()) === 2 && largeur > 680, `l’heure change et le réseau tombe pendant le premier trait : il continue d’un bout à l’autre (${Math.round(largeur)} millièmes du cadre)`);
  const petitsAuDessin = await tropPetits(telNoah);
  await telNoah.click('.touche[data-geste="valider"]');
  await telNoah.locator('.semaine').waitFor();
  verifier(
    (await telNoah.locator('[data-geste="lireEtSigner"]').count()) === 0 && /4 envois attendent/.test(await texteDe(telNoah)) && !petitsAuDessin.length,
    'Noah valide sans réseau : retour seul à l’écran du jour, plus rien à signer, et l’écran dit que quatre envois attendent',
  );
  await telNoah.reload();
  await telNoah.locator('.semaine').waitFor();
  verifier((await documentsDe('noah')).every((d) => d.signature), 'l’app se recharge sans réseau : ses signatures sont gardées');
  reseauDeNoah.retablir();
  await telAwa.getByText('1 sur 4').nth(1).waitFor({ timeout: 25_000 });
  const chezAwa = await documentsDe('awa');
  const preuves = await gardesDe('awa', 'preuves');
  const signees = chezAwa.map((d) => coeur.lire_signature(classe.code, preuves.get(`signature ${d.id} ${noah.cle()}`), d.id, coeur.lire_fichier(d.fichier).empreinte));
  verifier(
    signees.length === 2 && signees[0].trace === signees[1].trace && signees.every((s) => s.nom === 'Petit' && s.maniere === 'dessin' && s.trace.split(' ').length === 2),
    'le réseau revenu, Awa les reçoit : un seul dessin signe les deux, avec ses deux traits',
  );

  // Julien, sur son ordinateur, a les mêmes documents et les mêmes signatures, sans qu'Awa y soit
  // pour rien.
  const ordiJulien = await ouvrir('julien', julien, { classes: [classe.chezUnResponsable('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: ORDI });
  await ordiJulien.click('[data-geste="classe"]');
  await ordiJulien.click('[data-onglet="suivi"]');
  await ordiJulien.getByText('1 sur 4').nth(1).waitFor();
  await capturer(ordiJulien, '89-formateur-suivi-ordinateur');
  await jusqua(() => deQuoiLire(ordiJulien), 'de quoi lire un PDF, gardé chez Julien');
  verifier(true, 'Julien, l’adjoint, ouvre l’app après coup : les documents et les signatures sont là, et son ordinateur garde de quoi les lire sans réseau');

  // Le PDF signé, chez Awa puis chez Noah.
  await telAwa.locator('[data-geste="document"]', { hasText: 'Règlement' }).click();
  await telAwa.getByText('Ont signé').waitFor();
  await capturer(telAwa, '90-formateur-document');
  verifier(/1 sur 4 a signé · avant ven\. 20 nov\..*Pas encore signé Yanis Haddad Léa Martin Inès Roux Ont signé Noah Petit/i.test(await texteDe(telAwa)), 'la page du document : qui manque, puis qui a signé, dans l’ordre des noms');
  const original = await enregistre(telAwa, '[data-geste="enregistrer"]');
  verifier(original.nom === 'Règlement intérieur.pdf' && original.octets.equals(reglement), '« Enregistrer » rend le PDF d’Awa, octet pour octet');
  const leSigne = async (page, geste, nom) => {
    const pdf = await enregistre(page, geste);
    const texte = await pagesDuPdf(pdf.octets);
    return (
      pdf.nom === nom &&
      pdf.octets.subarray(0, reglement.length).equals(reglement) &&
      papier.examiner(pdf.octets).pages === 4 &&
      /Page de signature Règlement intérieur BTS SIO 2, Centre Exemple Signé par Noah Petit mardi 17 novembre 2026 à 10 h 0\d, heure de Paris Reçu par (Awa Diallo|Julien Morel)/.test(texte[3]) &&
      ['porte', 'acceptation', 'document', 'signature', 'recu'].every((t) => pdf.octets.includes(`opn-link·${t}·`))
    );
  };
  verifier(await leSigne(telAwa, '[data-geste="pdf"]', 'Règlement intérieur, Noah Petit.pdf'), 'le PDF signé chez Awa : le sien, inchangé, puis la page de signature et les textes qui la prouvent');
  await telNoah.click('[data-geste="documents"]');
  await telNoah.locator('[data-geste="ouvrir"]').nth(1).waitFor();
  await capturer(telNoah, '91-apprenant-mes-documents');
  await jusqua(async () => (await documentsDe('noah')).every((d) => d.signature.recu), 'les reçus chez Noah');
  await telNoah.locator('[data-geste="ouvrir"]', { hasText: 'Règlement' }).click();
  await telNoah.locator('.touche[data-geste="garder"]').waitFor();
  await capturer(telNoah, '92-apprenant-document-signe');
  const etat = await texteDe(telNoah);
  verifier(/signé le mar\. 17 nov\., 10 h 0\d · reçu par (Awa Diallo|Julien Morel)/.test(etat) && !/\bvu\b|\blu par/.test(etat), 'Noah relit ce qu’il a signé : l’écran dit qui l’a reçu, jamais qui l’a ouvert (règle 3)');
  verifier(await leSigne(telNoah, '[data-geste="garder"]', 'Règlement intérieur, signé.pdf'), 'il l’enregistre avec sa signature, le même que chez Awa');
  await telNoah.click('[data-geste="retour"]');
  await telNoah.locator('.barre-titre', { hasText: 'Mes documents' }).waitFor();

  // « Ensemble », sur l'écran de la salle.
  const salle = await ouvrir('salle', awa, { 'classes-de-la-salle': { [classe.code]: classe.chezUnResponsable('chef') } }, { options: ORDI, url: '/index.html?ecran=salle' });
  await salle.getByText('Lance l’appel depuis ton téléphone').waitFor();
  await telAwa.click('[data-geste="montrer"]');
  await salle.getByText('1 sur 4').waitFor();
  await capturer(salle, '93-salle-ensemble');
  verifier((await texteDe(salle)).includes('À lire et à signer sur votre téléphone Règlement intérieur') && (await sansNom(salle)), 'Awa montre le règlement à la salle : le titre et « 1 sur 4 », aucun nom (règle 4)');
  const telYanis = await ouvrir('yanis', yanis, { classes: [classe.chezUnApprenant(classe.membres[1])] });
  await telYanis.click('.touche[data-geste="lireEtSigner"]');
  await lireJusquAuBout(telYanis);
  await telYanis.click('.touche[data-geste="suivant"]');
  await telYanis.locator('.gros', { hasText: 'Charte informatique' }).waitFor();
  await lireJusquAuBout(telYanis);
  await telYanis.click('.touche[data-geste="dessiner"]');
  await telYanis.click('[data-geste="maniere"]');
  verifier(await telYanis.evaluate(() => document.activeElement?.id === 'nom-tape'), '« Taper mon nom », pour qui ne peut pas dessiner : le champ est prêt');
  await telYanis.click('.touche[data-geste="valider"]');
  verifier((await telYanis.getByText('Écris ton prénom et ton nom.').count()) === 1, 'sans nom, rien ne part, et le champ le dit');
  await telYanis.fill('#nom-tape', 'Yanis Haddad');
  await capturer(telYanis, '94-apprenant-taper-mon-nom');
  await telYanis.click('.touche[data-geste="valider"]');
  await salle.getByText('2 sur 4').waitFor();
  await telAwa.getByText('2 sur 4 ont signé').waitFor();
  verifier(await sansNom(salle), 'Yanis signe de son nom : la salle passe à « 2 sur 4 », toujours sans nom');
  await telAwa.click('[data-geste="retour"]');
  await salle.getByText('Lance l’appel depuis ton téléphone').waitFor();
  verifier(true, 'Awa quitte la page : la salle ne montre plus rien');

  // Un document à garder, pour Léa seule, puis une photo pour tous.
  await choisirUnFichier(telAwa, '[data-geste="documentAGarder"]', 'certificat-de-scolarité.pdf'.normalize('NFD'), certificat); // Un Mac écrit ses noms ainsi.
  await telAwa.locator('.touche:not(.attend)').waitFor();
  verifier((await telAwa.getByText('Avant le').count()) === 0, 'un document à garder n’a pas de dernier jour');
  await telAwa.click('[data-geste="choisir"]');
  await telAwa.locator('[data-geste="cocher"]', { hasText: 'Léa Martin' }).click();
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText('part à Léa Martin dans').waitFor();
  await avancer(31_000);
  await telAwa.locator('.rangee', { hasText: 'Certificat de scolarité' }).filter({ hasText: 'Léa Martin' }).waitFor();
  await choisirUnFichier(telAwa, '[data-geste="documentAGarder"]', 'plan-du-centre.png', await telAwa.screenshot(), 'image/png');
  await telAwa.click('.touche[data-geste="partir"]:not(.attend)');
  await telAwa.getByText('part à la classe dans').waitFor();
  await avancer(31_000);
  await ordiJulien.locator('.rangee', { hasText: 'Certificat de scolarité' }).filter({ hasText: 'Léa Martin' }).waitFor();
  await ordiJulien.locator('.rangee', { hasText: 'Plan du centre' }).filter({ hasText: 'Toute la classe' }).waitFor();
  const telLea = await ouvrir('lea', lea, { classes: [classe.chezUnApprenant(classe.membres[2])] });
  await jusqua(async () => (await documentsDe('lea')).filter((d) => d.arrive).length === 4, 'les quatre documents chez Léa');
  await capturer(telLea, '95-apprenant-a-lire');
  await telNoah.click('[data-geste="retour"]');
  await telNoah.locator('.rangee[data-geste="ouvrirDocument"]', { hasText: 'Plan du centre' }).waitFor();
  const personnel = 'Certificat de scolarité';
  verifier(
    (await telLea.locator('.rangee[data-geste="ouvrirDocument"]', { hasText: personnel }).count()) === 1 && ![...(await documentsDe('noah')), ...(await documentsDe('yanis'))].some((d) => d.titre === personnel),
    'le certificat n’arrive que chez Léa, sous « À lire ». Julien sait à qui il est, les autres apprenants n’en savent rien (règle 2)',
  );
  await telLea.getByText('Tout est parti').waitFor();
  const avantDOuvrir = surLesRelais().length;
  await telLea.locator('.rangee', { hasText: personnel }).click();
  await telLea.locator('.touche[data-geste="garder"]').waitFor();
  const garde = await enregistre(telLea, '[data-geste="garder"]');
  verifier(garde.nom === 'Certificat de scolarité.pdf' && garde.octets.equals(certificat), 'elle l’ouvre et l’enregistre : le PDF d’Awa, octet pour octet');
  await telLea.click('[data-geste="retour"]');
  await telLea.locator('.rangee', { hasText: 'Plan du centre' }).click();
  await telLea.locator('img.piece').waitFor();
  await capturer(telLea, '96-apprenant-image');
  await telLea.click('[data-geste="retour"]');
  await telLea.locator('.semaine').waitFor();
  await telLea.waitForTimeout(600);
  verifier((await telLea.locator('[data-geste="ouvrirDocument"]').count()) === 0 && surLesRelais().length === avantDOuvrir, 'ouverts, ils quittent « À lire », et rien n’est parti (règle 3)');
  await telLea.click('[data-geste="documents"]');
  await telLea.locator('.etiquette', { hasText: 'Reçus' }).waitFor();
  await capturer(telLea, '97-apprenant-documents-recus');
  verifier(/À signer Règlement intérieur avant ven\. 20 nov\. Charte informatique avant ven\. 20 nov\. Reçus Plan du centre Awa Diallo · image · \d+ Ko Certificat de scolarité Awa Diallo · PDF · \d+ Ko/i.test(await texteDe(telLea)), '« Mes documents » les range : à signer, puis reçus');
  verifier((await agrandir(telLea, '97b-apprenant-documents-200')) && !(await tropPetits(telLea)).length, '« Mes documents » : le texte agrandi à 200 % tient, et chaque geste fait au moins 44 pixels');

  // Le soir, un document part, et attend l'ouverture de la classe pour se montrer.
  const SORTIE = 'Autorisation de sortie';
  const laTouche = async (page) => (await page.locator('.touche').innerText()).replace(/\s+/g, ' ');
  await ordiJulien.click('[data-onglet="fil"]');
  const avantLeSoir = await laTouche(ordiJulien);
  await avancer(9 * HEURE);
  await jusqua(async () => (await laTouche(ordiJulien)) === 'Publier arrivera demain à 8 h', 'la touche de Julien, une fois la classe fermée');
  verifier(avantLeSoir === 'Publier', 'la classe ferme : sur le fil resté ouvert chez Julien, la touche dit maintenant « arrivera demain à 8 h »');
  await choisirUnFichier(telAwa, '[data-geste="documentASigner"]', `${SORTIE}.pdf`, charte);
  await telAwa.locator('.touche[data-geste="partir"]:not(.attend)').waitFor();
  const leSoir = await laTouche(telAwa);
  await telAwa.click('.touche[data-geste="partir"]');
  await telAwa.getByText('part à la classe dans').waitFor();
  await avancer(31_000);
  await telAwa.locator('.rangee', { hasText: SORTIE }).getByText('0 sur 4 · arrivera demain à 8 h').waitFor();
  await capturer(telAwa, '98-formateur-arrivera-demain');
  verifier(leSoir === 'Envoyer aux 4 arrivera demain à 8 h', 'le soir, la touche dit que le document arrivera demain à 8 h, puis « Suivi » aussi');
  await telAwa.locator('[data-geste="document"]', { hasText: SORTIE }).click();
  await telAwa.locator('[data-geste="retirer"]').waitFor();
  verifier((await telAwa.locator('[data-geste="montrer"], [data-geste="relancer"]').count()) === 0, 'pas encore arrivé, il ne se montre pas à la salle et ne se relance pas');
  await jusqua(async () => (await documentsDe('lea')).some((d) => d.titre === SORTIE && d.arrive), 'le document du soir chez Léa');
  verifier(!(await texteDe(telLea)).includes(SORTIE), 'le téléphone de Léa l’a déjà, et ne le montre pas');
  await avancer(13 * HEURE);
  await telLea.locator('[data-geste="signer"]', { hasText: SORTIE }).waitFor();
  verifier(true, 'le lendemain à 8 h, il apparaît tout seul sous « À signer »');
  await telAwa.locator('[data-geste="montrer"]').waitFor();
  await jusqua(async () => (await laTouche(ordiJulien)) === 'Publier', 'la touche de Julien, une fois la classe ouverte');
  verifier(!(await texteDe(telAwa)).includes('arrivera'), 'chez Awa et Julien aussi, l’écran suit l’ouverture : plus rien n’« arrivera demain »');

  // Les horaires ont changé depuis l'envoi : un document, une annonce et deux messages attendent des
  // heures qui ne sont plus celle de l'ouverture. Chacun se montre à la sienne, sur un écran resté ouvert.
  const DIX_MINUTES = HEURE / 6;
  const dans = (n) => horloge() + n * DIX_MINUTES;
  const surLeFil = (texte) => publierSur(relais[0], coeur.etiquette_du_fil(classe.fil), coeur.chiffrer_pour_le_fil(classe.fil, texte));
  const ecrireA = (cles, message) => publierSur(relais[0], boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, t: 'message', code: classe.code, message })));
  const PLAN = 'Plan des salles';
  const STADE = 'Rendez-vous au stade à 14 h.';
  await surLeFil(julien.envoyer_document(classe.code, coeur.nouvel_identifiant(), coeur.nouvel_identifiant(), 'classe', 'a-garder', undefined, PLAN, coeur.nouveau_fichier('plan.pdf', 'application/pdf', charte), horloge(), dans(1)));
  await surLeFil(julien.publier_annonce(classe.fil, coeur.nouvel_identifiant(), horloge(), STADE, horloge(), dans(2)));
  await ecrireA(lea, julien.ecrire_message(classe.code, lea.cle(), undefined, 'Ta convention est arrivée.', horloge(), dans(3)));
  await ecrireA(awa, lea.ecrire_message(classe.code, awa.cle(), undefined, 'Mon train est en retard.', horloge(), dans(4)));
  await telLea.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="retour"]');
  await jusqua(async () => (await classeDe('lea')).messages?.length && (await classeDe('awa')).messages?.length, 'les messages chez Léa et chez Awa');
  await telAwa.locator('.rangee', { hasText: PLAN }).getByText('arrivera').waitFor();
  verifier(!/Plan des salles|stade|Julien Morel t’a écrit/.test(await texteDe(telLea)), 'avant l’heure, Léa n’en voit rien');
  // L'écran d'entrée se redessine à chaque minute : l'arrivée se guette sur les autres.
  await telLea.click('[data-geste="documents"]');
  await telLea.getByText('Reçus').waitFor();
  await avancer(DIX_MINUTES);
  await telLea.locator('.rangee', { hasText: PLAN }).waitFor();
  await telAwa.locator('.rangee', { hasText: PLAN }).getByText('arrivera').waitFor({ state: 'detached' });
  await telLea.click('[data-geste="retour"]');
  await telLea.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="fil"]');
  await telAwa.locator('.note', { hasText: STADE }).getByText('arrivera').waitFor();
  await avancer(DIX_MINUTES);
  await telLea.locator('.note', { hasText: STADE }).waitFor();
  await telAwa.locator('.note', { hasText: STADE }).getByText('arrivera').waitFor({ state: 'detached' });
  for (const page of [telLea, telAwa]) {
    await page.click('[data-geste="retour"]');
    await page.click('[data-geste="messages"]');
  }
  await avancer(DIX_MINUTES);
  await telLea.locator('.rangee', { hasText: 'Julien Morel' }).getByText('nouveau message').waitFor();
  verifier(!(await texteDe(telAwa)).includes('Léa Martin'), 'chacun se montre à son heure chez Léa : le document dans « Mes documents », l’annonce dans « Classe », le message dans « Messages »');
  await avancer(DIX_MINUTES);
  await telAwa.locator('.rangee', { hasText: 'Léa Martin' }).waitFor();
  verifier(true, 'chez Awa aussi, jusqu’au message de Léa');
  await telAwa.click('[data-geste="retour"]');

  // Awa montre l'autorisation à la salle, puis son téléphone s'éteint sans dire d'arrêter.
  await telAwa.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="suivi"]');
  await telAwa.locator('[data-geste="document"]', { hasText: SORTIE }).click();
  await telAwa.click('[data-geste="montrer"]');
  await salle.getByText(SORTIE).waitFor();
  await telAwa.goto('about:blank');
  const lendemains = [];
  const nePassePasLaNuit = async (montre) => {
    await salle.reload();
    await montre.waitFor();
    await avancer(24 * HEURE);
    const enAttente = salle.getByText('Lance l’appel depuis ton téléphone');
    await enAttente.waitFor();
    lendemains.push(await salle.locator('.barre .mono').textContent());
    await salle.reload();
    await enAttente.waitFor();
    await salle.waitForTimeout(1500);
    return !(await montre.count());
  };
  verifier(
    await nePassePasLaNuit(salle.getByText(SORTIE)),
    'le lendemain, la salle ne montre plus le document, qu’elle soit restée ouverte ou qu’on la rouvre',
  );
  await publierSur(relais[0], boiteDe(awa), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'montrer', code: classe.code, quoi: 'rejoindre', quand: horloge() })), 7);
  verifier(
    (await nePassePasLaNuit(salle.locator('[data-lien]'))) && lendemains.join() === 'jeu. 19 nov.,ven. 20 nov.',
    `ni le QR de la classe, et sa date suit les jours (${lendemains.join(', ')})`,
  );

  const attendues = [new URL(relais[0].url).host, new URL(relais[1].url).host, ...reseauDeNoah.urls.map((u) => new URL(u).host), `127.0.0.1:${serveur.address().port}`];
  verifier([...adresses].every((a) => attendues.includes(a)), `l’app ne parle qu’à son site et aux relais (${adresses.size} adresses)`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await reseauDeNoah.fermer();
  await Promise.all(relais.map((r) => r.fermer()));
}
conclure();
