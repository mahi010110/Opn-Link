// Le justificatif d'une absence, de bout en bout. Noah a trois absences. Il en justifie deux avec
// la photo d'un certificat, prise de travers, où le téléphone a écrit le lieu. Son réseau tombe au
// milieu de l'envoi, et la page se recharge. Awa et Julien, les deux responsables, l'ouvrent.
// Noah change ensuite de motif, remplace la photo par un PDF, puis retire tout. La troisième
// absence part pendant que les deux téléphones des responsables sont éteints : huit jours après, il
// renvoie son justificatif.
//
// Les classes se posent dans le stockage, déjà faites : classe.mjs joue leur création. Un relais
// principal prend son temps pour répondre, l'autre refuse toute écriture : le secours le remplace.
//
// npm run construire, puis npm run justificatifs.

import { readFileSync } from 'node:fs';
import { lancerRelais } from '../outils/relais.mjs';
import { TEL, adresses, chromium, coeur, horloge, pages, regler, serveur } from './banc.mjs';
import { capturer, capturerLEchec, conclure, ouvrirUnAppareil, publierSur, reseau, stocke, tientEnLargeur, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T10:00:00+01:00');
regler(MERCREDI);
const lent = await lancerRelais(0, { horloge, reponseMs: 150 });
const ferme = await lancerRelais(0, { horloge, refuser: true });
const secours = await lancerRelais(0, { horloge, reponseMs: 150 });
const LISTE = { principaux: [lent.url, ferme.url], secours: [secours.url] };
const reseauDeNoah = await reseau(lent, ferme, secours);
const [l, f, s] = reseauDeNoah.urls;
const navigateur = await chromium.launch();

// La classe : Awa la tient, Julien l'aide, Noah et Yanis y sont.
const [awa, julien, noah, yanis] = Array.from({ length: 4 }, () => new coeur.Appareil());
const code = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const ligne = (prenom, nom, a) => [prenom, nom, 'formateur', a.cle(), a.boite()].join('\t');
const porte = coeur.signer_porte(code, 'BTS SIO 2', 'Centre Exemple', '9:00-12:30', '13:30-17:00', [ligne('Awa', 'Diallo', awa), ligne('Julien', 'Morel', julien)].join('\n'), awa, LUNDI_9);
const fil = coeur.nouveau_secret_du_fil();
const accepter = (a, prenom, nom) => awa.accepter(code, a.demander_entree(code, prenom, nom, LUNDI_9), LUNDI_9);
const [deNoah, deYanis] = [accepter(noah, 'Noah', 'Petit'), accepter(yanis, 'Yanis', 'Haddad')];
const cours = [
  { date: '2026-11-12', demi: 'matin', cloture: new Date('2026-11-12T09:15:00+01:00').getTime() },
  { date: '2026-11-17', demi: 'matin', cloture: new Date('2026-11-17T09:12:00+01:00').getTime() },
  { date: '2026-11-17', demi: 'apres-midi', cloture: new Date('2026-11-17T13:45:00+01:00').getTime() },
];
const commun = { code, porte, fil, portePubliee: MERCREDI.getTime() };
const chezNoah = {
  ...commun,
  role: 'apprenant',
  acceptation: deNoah,
  annoncesAppel: cours.map(({ date, demi, cloture }) => ({ seance: coeur.seance(code, date, demi), date, demi, etat: 'clos', quand: cloture, par: awa.cle() })),
};
const feuilles = cours.map(({ date, demi, cloture }, n) => ({
  seance: coeur.seance(code, date, demi),
  date,
  demi,
  par: awa.cle(),
  cloture,
  empreinte: String(n).repeat(64),
  longueur: 3,
  presents: { [yanis.cle()]: cloture - 600_000 },
  absents: [noah.cle()],
}));
const chezUnResponsable = (role) => ({ ...commun, role, membres: [deNoah, deYanis], demandes: [], dehors: [], feuilles });

const ouvrir = (nom, cles, classe, liste = LISTE) =>
  ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), cles: cles.secrets(), liste, stockage: { classes: [classe], moi: { prenom: 'Awa', nom: 'Diallo' } } });
const rouvrir = async (nom) => {
  await pages[nom].contexte.clock.setSystemTime(new Date(horloge()));
  await pages[nom].page.goto(pages[nom].adresse);
};
const eteindre = async (nom) => {
  pages[nom].adresse ??= pages[nom].page.url();
  await pages[nom].page.goto('about:blank');
};

// La photo que rend un téléphone tenu debout : l'image est couchée, et l'EXIF dit de la tourner.
// Une croix rouge marque son coin en haut à gauche ; une fois droite, elle est en haut à droite.
async function photoDuCertificat(qualite) {
  const page = await navigateur.newPage();
  const base64 = await page.evaluate((qualite) => {
    const toile = Object.assign(document.createElement('canvas'), { width: 2400, height: 1800 });
    const ctx = toile.getContext('2d');
    const grain = ctx.createImageData(2400, 1800);
    for (let i = 0; i < grain.data.length; i += 4) {
      const gris = 200 + ((i * 7919) % 45);
      grain.data.set([gris, gris, gris - 8, 255], i);
    }
    ctx.putImageData(grain, 0, 0);
    ctx.save();
    ctx.translate(0, 1800);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#222';
    ctx.font = '92px serif';
    ctx.fillText('Certificat médical', 180, 420);
    ctx.font = '54px serif';
    ['Je soussigné, docteur Exemple, certifie', 'que l’état de santé de Noah Petit', 'demande un repos le 17 novembre 2026.'].forEach((t, n) => ctx.fillText(t, 180, 640 + n * 110));
    ctx.restore();
    ctx.fillStyle = '#d00';
    ctx.fillRect(130, 190, 180, 60);
    ctx.fillRect(190, 130, 60, 180);
    return toile.toDataURL('image/jpeg', qualite).split(',')[1];
  }, qualite);
  await page.close();
  const jpeg = Buffer.from(base64, 'base64');
  const tiff = Buffer.alloc(140);
  const entree = (ou, balise, type, combien, valeur) => {
    tiff.writeUInt16LE(balise, ou);
    tiff.writeUInt16LE(type, ou + 2);
    tiff.writeUInt32LE(combien, ou + 4);
    if (typeof valeur === 'string') tiff.write(valeur, ou + 8, 'latin1');
    else tiff.writeUInt32LE(valeur, ou + 8);
  };
  tiff.write('II*\0', 0, 'latin1');
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(2, 8);
  entree(10, 0x0112, 3, 1, 6); // Orientation : tourner d'un quart de tour à droite.
  entree(22, 0x8825, 4, 1, 38); // Le lieu, plus loin.
  tiff.writeUInt16LE(4, 38);
  entree(40, 0x0001, 2, 2, 'N\0');
  entree(52, 0x0002, 5, 3, 92);
  entree(64, 0x0003, 2, 2, 'E\0');
  entree(76, 0x0004, 5, 3, 116);
  [48, 1, 51, 1, 30, 1, 2, 1, 21, 1, 3, 1].forEach((n, i) => tiff.writeUInt32LE(n, 92 + i * 4));
  const corps = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const longueur = Buffer.alloc(2);
  longueur.writeUInt16BE(corps.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), longueur, corps, jpeg.subarray(2)]);
}
const pdf = (octets) => {
  const debut = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
  return Buffer.concat([debut, Buffer.alloc(Math.max(0, octets - debut.length), 0x20)]);
};

const joindre = async (page, name, mimeType, buffer) => {
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-geste=joindre]')]);
  await choix.setFiles({ name, mimeType, buffer });
  await page.locator('.fichier').waitFor();
};
// Ce que garde l'appareil dans IndexedDB : le nom de chaque fichier, et ses octets.
const fichiersDe = async (nom) => {
  const gardes = await pages[nom].page.evaluate(async (base) => {
    if (!(await indexedDB.databases()).some((b) => b.name === base)) return [];
    return new Promise((ok, refus) => {
      const demande = indexedDB.open(base);
      demande.onerror = () => refus(demande.error);
      demande.onsuccess = () => {
        const magasin = demande.result.transaction('fichiers').objectStore('fichiers');
        const cles = magasin.getAllKeys();
        // En base64 : une liste de nombres occupe Playwright une seconde par fichier.
        magasin.getAll().onsuccess = (e) => {
          ok(cles.result.map((c, n) => [c, e.target.result[n].toBase64()]));
          demande.result.close();
        };
      };
    });
  }, `opl_proto_${nom}_fichiers`);
  return new Map(gardes.map(([empreinte, octets]) => [empreinte, Buffer.from(octets, 'base64')]));
};
// Ce que fait un navigateur à qui la place manque : les fichiers partent, le reste demeure.
const perdreLesFichiers = (nom) =>
  pages[nom].page.evaluate(
    (base) =>
      new Promise((ok, refus) => {
        const demande = indexedDB.open(base);
        demande.onerror = () => refus(demande.error);
        demande.onsuccess = () => {
          const transaction = demande.result.transaction('fichiers', 'readwrite');
          transaction.objectStore('fichiers').clear();
          transaction.oncomplete = () => ok(demande.result.close());
        };
      }),
    `opl_proto_${nom}_fichiers`,
  );
const justifications = async (nom) => (await stocke(pages[nom].page, nom, 'classes'))[0].justifications ?? [];
const jusqua = async (vrai, quoi) => {
  for (let essai = 0; essai < 400; essai++) {
    if (await vrai()) return;
    await new Promise((ok) => setTimeout(ok, 50));
  }
  throw new Error(`Jamais arrivé : ${quoi}`);
};
const surLesRelais = () => [...new Map([...lent.gardes, ...secours.gardes].map((e) => [e.id, e])).values()];
const morceauxDe = (relais, texte) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === coeur.lire_fichier(texte).etiquette));
const tropPetits = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button, a, .choix label')]
      .map((e) => [e.textContent.trim(), e.getBoundingClientRect()])
      .filter(([, r]) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
      .map(([t, r]) => `${t} ${Math.round(r.width)} × ${Math.round(r.height)}`),
  );
const agrandir = async (page, nom) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await capturer(page, nom);
  const tient = await tientEnLargeur(page);
  await page.evaluate(() => (document.documentElement.style.fontSize = ''));
  await page.setViewportSize(TEL.viewport);
  return tient;
};

try {
  const [photo, petitePhoto] = [await photoDuCertificat(0.95), await photoDuCertificat(0.3)];
  const tel = await ouvrir('noah', noah, chezNoah, { principaux: [l, f], secours: [s] });

  // Ce qui ne peut pas partir.
  await tel.click('[data-geste="presences"]');
  await tel.locator('.rangee', { hasText: 'Absence mardi 17, matin' }).waitFor();
  verifier((await tel.locator('[data-geste="contester"]').count()) === 3, '« Mes présences » montre les trois absences de Noah, de deux semaines, à justifier ou à contester');
  await tel.click('[data-geste="ouvrir"][data-date="2026-11-17"][data-demi="matin"]');
  await tel.locator('[data-geste=joindre]').waitFor();
  const avantTout = surLesRelais().length;
  await tel.click('.touche[data-geste="envoyer"]');
  verifier((await tel.getByText('Choisis la raison de ton absence.').count()) === 1, 'sans motif, rien ne part : l’écran le dit sous les choix');
  await tel.check('input[value="maladie"]');
  await joindre(tel, 'certificat.jpg', 'image/jpeg', Buffer.from('Ce n’est pas une photo.'));
  verifier(
    (await tel.locator('.fichier.faux').count()) === 1 &&
      (await tel.getByText('Ce fichier ne s’ouvre pas. Joins une photo ou un PDF.').count()) === 1 &&
      (await tel.locator('.touche[data-geste="envoyer"]').count()) === 0,
    'un fichier qui n’est ni une photo ni un PDF : une phrase sous lui, et rien ne peut partir',
  );
  verifier(await tel.evaluate(() => document.activeElement?.dataset.geste === 'retirer'), 'le fichier choisi, le focus passe à « Retirer », qui prend la place de « Joindre »');
  await tel.click('[data-geste=retirer]');
  verifier(await tel.evaluate(() => document.activeElement?.dataset.geste === 'joindre'), '« Retirer », et le focus revient à « Joindre »');
  await joindre(tel, 'scan.pdf', 'application/pdf', pdf(1_200_000));
  await capturer(tel, '47-apprenant-justificatif-trop-lourd');
  verifier((await tel.getByText('Trop lourd pour partir d’ici : 1 Mo au plus. Prends-le plutôt en photo.').count()) === 1, 'un PDF de 1,2 Mo est refusé, avec ce qu’il faut faire');
  await tel.click('[data-geste=retirer]');
  await joindre(tel, 'scan.pdf', 'application/pdf', Buffer.from('Ce n’est pas un PDF.'));
  verifier((await tel.locator('.fichier.faux').count()) === 1, 'un PDF qui n’en est pas un est refusé');
  await tel.click('[data-geste=retirer]');

  // La photo : refaite plus petite, droite, sans le lieu. Elle justifie deux absences.
  await joindre(tel, 'IMG_2041.jpeg', 'image/jpeg', photo);
  const poidsAffiche = await tel.locator('.fichier .mono').innerText();
  verifier(photo.length > 1_000_000 && /^\d+\sKo$/.test(poidsAffiche), `la photo de ${(photo.length / 1e6).toFixed(1)} Mo est refaite plus petite (${poidsAffiche})`);
  verifier(
    (await tel.locator('.avis').innerText()).replace(/\s+/g, ' ').includes('Justificatif médical Il part seulement aux responsables : Awa Diallo et Julien Morel.'),
    'avant l’envoi, l’écran dit à qui il part, par leurs noms (règle 1)',
  );
  await tel.click('[data-geste="aussi"][data-demi="apres-midi"]');
  verifier(
    (await tel.locator('[data-geste="aussi"]').count()) === 2 && (await tel.locator('[data-geste="aussi"][aria-checked="true"]').count()) === 1,
    '« Aussi pour » propose les deux autres absences : Noah coche mardi après-midi',
  );
  await capturer(tel, '48-apprenant-justificatif');
  const petits = await tropPetits(tel);
  verifier(!petits.length, `« Absence » : chaque geste fait au moins 44 pixels (${petits.join(', ') || 'tous'})`);
  verifier(await agrandir(tel, '48b-apprenant-justificatif-200'), '« Absence », le texte agrandi à 200 %, à 360 pixels : rien ne sort de l’écran');
  verifier(surLesRelais().length === avantTout, 'tant que Noah n’a pas envoyé, rien n’est parti');

  // Le réseau tombe au milieu de l'envoi, et la page se recharge : le justificatif attend sur le
  // téléphone, et repart en entier.
  await tel.click('.touche[data-geste="envoyer"]');
  let texte;
  await jusqua(async () => (texte = (await justifications('noah'))[0]?.justificatif), 'la justification de Noah');
  await jusqua(() => morceauxDe(lent, texte).length >= 2, 'deux morceaux sur le premier relais');
  reseauDeNoah.couper();
  const partisAvant = morceauxDe(lent, texte).length + morceauxDe(secours, texte).length;
  await tel.reload();
  await tel.getByText(/Pas de réseau · \d+ envois? attend/).waitFor({ timeout: 15_000 });
  await tel.click('[data-geste="presences"]');
  await tel.locator('.rangee', { hasText: 'justificatif en cours d’envoi' }).first().waitFor();
  verifier(
    (await tel.locator('.rangee', { hasText: 'justifiée · maladie · justificatif en cours d’envoi' }).count()) === 2 && (await fichiersDe('noah')).size === 1,
    `le réseau tombe après ${partisAvant} morceaux, la page se recharge : les deux absences sont justifiées, le justificatif est gardé une fois, en cours d’envoi`,
  );
  reseauDeNoah.retablir();
  await tel.locator('.rangee', { hasText: 'justificatif envoyé' }).first().waitFor({ timeout: 30_000 });
  verifier(true, 'le réseau revenu, il repart sans rien demander : « justificatif envoyé »');
  const combien = coeur.morceaux_du_fichier(texte, (await fichiersDe('noah')).values().next().value).length;
  await jusqua(() => morceauxDe(secours, texte).length >= combien && morceauxDe(lent, texte).length >= combien, 'le fichier entier sur les deux relais');
  verifier(combien > 3, `chaque relais qui l’accepte finit par l’avoir en entier (${combien} morceaux)`);
  const morceaux = [...morceauxDe(lent, texte), ...morceauxDe(secours, texte)];
  const plusLourd = Math.max(...morceaux.map((e) => Buffer.byteLength(JSON.stringify(['EVENT', e]))));
  verifier(plusLourd <= 64 * 1024, `un morceau tient dans la limite des relais, 64 Ko (${(plusLourd / 1024).toFixed(1)} Ko au plus)`);
  const duree = (e) => Number(e.tags.find(([t]) => t === 'expiration')[1]) - e.created_at;
  verifier(morceaux.every((e) => duree(e) === 7 * 86_400), 'les relais le gardent sept jours, pas plus');
  const { etiquette } = coeur.lire_fichier(texte);
  const passages = [...lent.connexions, ...secours.connexions].flatMap((c) => c.etiquettes.get(etiquette) ?? []);
  const ensemble = Math.max(...passages.map((p) => p.ensemble));
  verifier(ensemble === 1, `les morceaux partent un par un : jamais deux en même temps vers un relais (${ensemble})`);
  verifier(passages.every((p) => p.venus <= combien), `un justificatif pour deux absences ne part qu’une fois (${passages.map((p) => p.venus).join(', ')} morceaux par connexion)`);
  verifier(
    morceaux.every((e) => /^OPC1\.[A-Za-z0-9_-]+$/.test(e.content)) && surLesRelais().every((e) => !/opn-link·justification|OPF1\.|IMG_2041|Noah Petit/.test(e.content)),
    'sur les relais, tout est chiffré : ni la photo, ni son nom, ni le motif ne s’y lisent',
  );
  verifier(
    ferme.connexions.some((c) => c.etiquettes.has(etiquette)) && ferme.connexions.every((c) => (c.etiquettes.get(etiquette)?.venus ?? 0) <= 1),
    'le relais qui refuse est écarté dès le premier morceau refusé',
  );

  // Les responsables ouvrent leur téléphone.
  const telAwa = await ouvrir('awa', awa, chezUnResponsable('chef'));
  const telJulien = await ouvrir('julien', julien, chezUnResponsable('adjoint'));
  await jusqua(async () => (await justifications('awa')).filter((j) => j.arrive).length === 2 && (await justifications('julien')).filter((j) => j.arrive).length === 2, 'le justificatif chez Awa et Julien');
  const [[empreinte, recue]] = [...(await fichiersDe('awa'))];
  verifier(
    (await fichiersDe('awa')).size === 1 && (await fichiersDe('julien')).has(empreinte) && (await justifications('awa')).every((j) => j.motif === 'maladie'),
    'les deux responsables reçoivent la photo et son motif, pour les deux absences, et ne la gardent qu’une fois',
  );
  verifier(photo.includes('Exif') && !recue.includes('Exif') && recue.length <= 1_000_000, `la photo reçue ne dit plus où elle a été prise (${Math.round(recue.length / 1000)} Ko)`);
  await tel.locator('.rangee', { hasText: 'justificatif reçu' }).first().waitFor({ timeout: 20_000 });
  await capturer(tel, '49-apprenant-presences-justifiees');
  await jusqua(async () => (await fichiersDe('noah')).size === 0, 'la copie de Noah effacée');
  verifier((await stocke(tel, 'noah', 'fichiers')) === null, 'reçue, la photo s’efface du téléphone de Noah, et « Mes présences » dit « justificatif reçu »');

  // Le navigateur de Julien perd la photo : l'app la reprend sur les relais.
  await perdreLesFichiers('julien');
  await telJulien.reload();
  await jusqua(async () => (await fichiersDe('julien')).has(empreinte), 'la photo reprise chez Julien');
  verifier((await justifications('julien')).every((j) => j.arrive), 'le navigateur de Julien a perdu la photo : à l’ouverture suivante, l’app la reprend sur les relais');

  // Awa l'ouvre depuis sa conversation avec Noah.
  await telAwa.click('[data-geste="messages"]');
  await telAwa.fill('#chercher', 'noah');
  await telAwa.click('[data-geste="ecrire"]');
  await telAwa.fill('#message', 'Merci pour ton justificatif.');
  await telAwa.click('[data-geste="sesPresences"]');
  await capturer(telAwa, '50-formateur-ses-presences');
  verifier(
    (await telAwa.locator('.rangee', { hasText: 'justifiée · maladie' }).count()) === 2 && (await telAwa.locator('.rangee', { hasText: 'pas justifiée' }).count()) === 1,
    '« Ses présences » : les deux absences justifiées de Noah, avec leur motif, et celle de jeudi 12 qui ne l’est pas',
  );
  const avantDOuvrir = surLesRelais().length;
  await telAwa.click('[data-geste="voir"][data-demi="matin"]');
  const image = telAwa.locator('img.piece');
  await image.waitFor();
  const vue = await image.evaluate(async (i) => {
    await i.decode();
    const toile = Object.assign(document.createElement('canvas'), { width: i.naturalWidth, height: i.naturalHeight });
    const ctx = toile.getContext('2d');
    ctx.drawImage(i, 0, 0);
    const rouge = (x, y) => ctx.getImageData(x, y, 1, 1).data[0] > 150 && ctx.getImageData(x, y, 1, 1).data[1] < 90;
    return { taille: `${i.naturalWidth} × ${i.naturalHeight}`, aDroite: rouge(i.naturalWidth - 147, 147), aGauche: rouge(147, 147) };
  });
  await capturer(telAwa, '51-formateur-justificatif');
  verifier(vue.taille === '1200 × 1600' && vue.aDroite && !vue.aGauche, `Awa voit la photo droite, comme Noah l’a prise (${vue.taille})`);
  const [telechargement] = await Promise.all([telAwa.waitForEvent('download'), telAwa.click('.touche[download]')]);
  verifier(
    telechargement.suggestedFilename() === 'justificatif-noah-petit-2026-11-17-matin.jpg' && readFileSync(await telechargement.path()).equals(recue),
    `« Enregistrer » la donne avec un nom qui la retrouve (${telechargement.suggestedFilename()})`,
  );
  await telAwa.waitForTimeout(800);
  verifier(surLesRelais().length === avantDOuvrir, 'ouvrir et enregistrer n’envoient rien : Noah ne sait pas qu’Awa l’a regardée (règle 3)');
  verifier(await agrandir(telAwa, '51b-formateur-justificatif-200'), '« Justificatif », le texte agrandi à 200 %, à 360 pixels : rien ne sort de l’écran');
  const petitsChezAwa = await tropPetits(telAwa);
  await telAwa.click('[data-geste="retour"]');
  petitsChezAwa.push(...(await tropPetits(telAwa)));
  verifier(!petitsChezAwa.length, `« Ses présences » et « Justificatif » : chaque geste fait au moins 44 pixels (${petitsChezAwa.join(', ') || 'tous'})`);
  verifier(await agrandir(telAwa, '50b-formateur-ses-presences-200'), '« Ses présences », le texte agrandi à 200 %, à 360 pixels : rien ne sort de l’écran');
  await telAwa.click('[data-geste="retour"]');
  verifier((await telAwa.inputValue('#message')) === 'Merci pour ton justificatif.', '« Retour » ramène à la conversation, avec ce qu’Awa y écrivait');
  await telAwa.click('[data-geste="sesPresences"]');

  // Noah change de motif, sans réseau : son téléphone sait que la photo est reçue, et elle ne repart pas.
  await tel.click('[data-geste="ouvrir"][data-date="2026-11-17"][data-demi="matin"]');
  await tel.locator('[data-geste=retirer]').waitFor();
  await capturer(tel, '52-apprenant-justificatif-recu');
  verifier(
    (await tel.locator('.fichier', { hasText: 'IMG_2041.jpg' }).getByText('reçu').count()) === 1 && (await tel.locator('.touche').count()) === 0,
    'l’absence justifiée se rouvre : son motif, la photo, « reçu ». Rien n’a changé, donc pas de touche',
  );
  const morceauxAvant = morceauxDe(lent, texte).length;
  reseauDeNoah.couper();
  await tel.check('input[value="autre"]');
  await tel.click('.touche[data-geste="envoyer"]');
  await tel.getByText(/Pas de réseau · \d+ envois? attend/).waitFor({ timeout: 15_000 });
  const toujoursRecu = await tel.locator('.rangee', { hasText: 'justifiée · autre raison · justificatif reçu' }).count();
  reseauDeNoah.retablir();
  await telAwa.locator('.rangee', { hasText: 'justifiée · autre raison' }).waitFor({ timeout: 15_000 });
  verifier(
    toujoursRecu === 1 && (await telAwa.locator('[data-geste="voir"]').count()) === 2 && morceauxDe(lent, texte).length === morceauxAvant,
    'Noah change le motif du matin : Awa lit le nouveau, garde la photo, et la photo ne repart pas',
  );

  // Il remplace la photo de l'après-midi par un PDF, celle du matin par une plus légère, puis
  // retire les deux.
  const remplacer = async (demi, geste) => {
    await tel.locator(`[data-geste="ouvrir"][data-date="2026-11-17"][data-demi="${demi}"]`).click();
    await tel.click('[data-geste=retirer]');
    await geste?.();
    await tel.click('.touche[data-geste="envoyer"]');
    await tel.locator('[data-geste="ouvrir"]').first().waitFor();
  };
  await remplacer('apres-midi', async () => {
    verifier((await tel.getByText('Le justificatif déjà envoyé s’efface de leur app.').count()) === 1, 'retirer ce qui est déjà parti : l’écran prévient avant l’envoi qu’il s’effacera chez les responsables (règle 6)');
    await joindre(tel, 'arrêt de travail.pdf', 'application/pdf', pdf(130_000));
  });
  await jusqua(async () => (await fichiersDe('awa')).size === 2, 'le PDF chez Awa');
  await telAwa.click('[data-geste="voir"][data-demi="apres-midi"]');
  await telAwa.locator('.fichier', { hasText: '.pdf' }).waitFor();
  await capturer(telAwa, '53-formateur-justificatif-pdf');
  const [enPdf] = await Promise.all([telAwa.waitForEvent('download'), telAwa.click('.touche[download]')]);
  verifier(
    enPdf.suggestedFilename() === 'justificatif-noah-petit-2026-11-17-apres-midi.pdf' && readFileSync(await enPdf.path()).equals(pdf(130_000)),
    `le PDF remplace la photo de l’après-midi, octet pour octet (${enPdf.suggestedFilename()})`,
  );
  await telAwa.click('[data-geste="retour"]');
  await remplacer('matin', () => joindre(tel, 'petite.jpg', 'image/jpeg', petitePhoto));
  await jusqua(async () => (await fichiersDe('awa')).size === 2 && !(await fichiersDe('awa')).has(empreinte), 'la petite photo chez Awa');
  verifier(
    petitePhoto.length < 1_000_000 && petitePhoto.includes('Exif') && [...(await fichiersDe('awa')).values()].every((o) => !o.includes('Exif')),
    `une photo de ${Math.round(petitePhoto.length / 1000)} Ko, qui pouvait partir telle quelle, est refaite aussi : elle ne dit pas où elle a été prise`,
  );
  await remplacer('matin');
  await remplacer('apres-midi');
  await telAwa.locator('[data-geste="voir"]').first().waitFor({ state: 'detached', timeout: 15_000 });
  await jusqua(async () => !(await fichiersDe('awa')).size && !(await fichiersDe('julien')).size, 'les fichiers retirés effacés chez Awa et Julien');
  await jusqua(async () => !(await fichiersDe('noah')).size, 'les fichiers retirés effacés chez Noah');
  verifier(
    (await telAwa.locator('.rangee', { hasText: 'justifiée ·' }).count()) === 2,
    'Noah retire ses justificatifs : ils s’effacent chez Awa, chez Julien et chez lui, et les deux absences restent justifiées',
  );

  // Yanis, un vrai apprenant de la classe, joint une page web. Elle ne compte pas : l'app ne montre
  // que des photos et des PDF.
  const page = Buffer.from('<script>alert(1)</script>');
  const pageJointe = coeur.nouveau_fichier('certificat.html', 'text/html', page);
  await publierSur(
    secours,
    coeur.etiquette_de_boite(awa.boite()),
    coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'justification', code, justification: yanis.justifier(code, '2026-11-17', 'matin', 'autre', pageJointe, horloge()) })),
  );
  await jusqua(async () => (await justifications('awa')).some((j) => j.cle === yanis.cle()), 'la justification de Yanis chez Awa');
  verifier(!(await justifications('awa')).find((j) => j.cle === yanis.cle()).justificatif, 'un fichier qui n’est ni une photo ni un PDF ne compte pas : Awa ne garde que le motif');

  // Les téléphones des responsables sont éteints. Noah justifie jeudi 12, avec la même photo que
  // mardi : le reçu de mardi, encore sur les relais, ne vaut pas pour elle. Yanis lui en envoie un
  // faux : il lit l'étiquette du fichier sur les relais, comme tout le monde, mais pas son empreinte.
  for (const nom of ['awa', 'julien']) await eteindre(nom);
  await tel.click('[data-geste="ouvrir"][data-date="2026-11-12"]');
  await tel.locator('[data-geste=joindre]').waitFor();
  await tel.check('input[value="transport"]');
  await joindre(tel, 'billet.jpg', 'image/jpeg', photo);
  verifier((await tel.locator('.avis b').innerText()) === 'Justificatif', 'pour un autre motif que la maladie, ce n’est pas un « justificatif médical »');
  await tel.click('.touche[data-geste="envoyer"]');
  await tel.locator('.rangee', { hasText: 'justifiée · transport · justificatif envoyé' }).waitFor({ timeout: 30_000 });
  const billet = (await justifications('noah')).find((j) => j.date === '2026-11-12').justificatif;
  const fauxRecu = { v: 1, t: 'arrive', code, etiquette: coeur.lire_fichier(billet).etiquette, empreinte: coeur.lire_fichier(pageJointe).empreinte };
  await publierSur(secours, coeur.etiquette_de_boite(noah.boite()), coeur.sceller(noah.boite(), JSON.stringify(fauxRecu)));
  await tel.reload();
  await tel.waitForTimeout(1500);
  verifier(
    coeur.lire_fichier(billet).empreinte === empreinte && (await fichiersDe('noah')).size === 1 && !(await justifications('noah')).find((j) => j.justificatif === billet).recu,
    'ni le reçu de mardi pour la même photo, ni le faux de Yanis ne comptent : le téléphone de Noah garde sa copie',
  );

  // Huit jours après, les relais ont effacé le fichier avant que quelqu'un le reçoive.
  await eteindre('noah');
  regler(new Date('2026-11-26T10:00:00+01:00'));
  await rouvrir('awa');
  await telAwa.click('[data-geste="messages"]');
  await telAwa.fill('#chercher', 'noah');
  await telAwa.click('[data-geste="ecrire"]');
  await telAwa.click('[data-geste="sesPresences"]');
  await telAwa.locator('.rangee', { hasText: 'justifiée · transport · justificatif pas arrivé' }).waitFor({ timeout: 15_000 });
  verifier(true, 'huit jours plus tard, Awa lit la justification, et que son justificatif n’est pas arrivé');
  await rouvrir('noah');
  await tel.locator('section', { hasText: 'À lire' }).getByText('Ton justificatif n’est pas arrivé').waitFor({ timeout: 15_000 });
  await capturer(tel, '54-apprenant-justificatif-pas-arrive');
  await tel.click('[data-geste="justifier"][data-date="2026-11-12"]');
  await tel.getByText('Renvoyer aux responsables').waitFor();
  await capturer(tel, '55-apprenant-justificatif-renvoyer');
  verifier((await tel.getByText('Il n’est arrivé chez aucun responsable en sept jours. Renvoie-le.').count()) === 1, 'chez Noah, l’écran du jour le dit sous « À lire », et mène à « Renvoyer »');
  await tel.click('.touche[data-geste="envoyer"]');
  await telAwa.locator('[data-geste="voir"][data-date="2026-11-12"]').waitFor({ timeout: 30_000 });
  await tel.getByText('Ton justificatif n’est pas arrivé').waitFor({ state: 'detached', timeout: 15_000 });
  await jusqua(async () => !(await fichiersDe('noah')).size, 'la copie de Noah effacée après le renvoi');
  verifier(coeur.lire_fichier(billet).empreinte === [...(await fichiersDe('awa')).keys()][0], 'renvoyé, il arrive chez Awa, et « À lire » n’en parle plus');

  // Le téléphone de Noah perd un justificatif avant qu'il parte : il le dit, et le redemande.
  await tel.click('[data-geste="presences"]');
  await tel.click('[data-geste="ouvrir"][data-date="2026-11-17"][data-demi="matin"]');
  await tel.locator('[data-geste=joindre]').waitFor();
  await joindre(tel, 'certificat.jpg', 'image/jpeg', petitePhoto);
  reseauDeNoah.couper();
  await tel.click('.touche[data-geste="envoyer"]');
  const duMatin = async () => (await justifications('noah')).find((j) => j.date === '2026-11-17' && j.demi === 'matin');
  await jusqua(async () => (await duMatin()).justificatif, 'le justificatif gardé chez Noah');
  await perdreLesFichiers('noah');
  reseauDeNoah.retablir();
  await tel.reload();
  await tel.click('[data-geste="justifier"][data-date="2026-11-17"]');
  await tel.click('.touche[data-geste="envoyer"]');
  await tel.locator('.fichier.faux').waitFor();
  await capturer(tel, '56-apprenant-justificatif-perdu');
  verifier(
    (await tel.getByText('Ce fichier n’est plus sur ton téléphone. Joins-le de nouveau.').count()) === 1 && !(await justifications('awa')).find((j) => j.demi === 'matin' && j.arrive && j.date === '2026-11-17'),
    'le téléphone de Noah a perdu le fichier avant l’envoi : « À lire » le dit, et « Renvoyer » demande de le joindre de nouveau',
  );
  await tel.click('[data-geste=retirer]');
  await joindre(tel, 'certificat.jpg', 'image/jpeg', petitePhoto);
  await tel.click('.touche[data-geste="envoyer"]');
  await telAwa.locator('[data-geste="voir"][data-date="2026-11-17"][data-demi="matin"]').waitFor({ timeout: 30_000 });
  verifier(true, 'joint de nouveau, il arrive chez Awa');

  // Neuf semaines plus tard, Noah n'a plus rien de ces absences. Awa n'a plus les feuilles, et garde
  // les justificatifs jusqu'à la fermeture de la classe.
  regler(new Date('2027-01-20T10:00:00+01:00'));
  await rouvrir('noah');
  await tel.click('[data-geste="presences"]');
  await tel.locator('.dix').first().waitFor();
  const [resteChezNoah] = await stocke(tel, 'noah', 'classes');
  verifier(
    (await tel.locator('.rangee').count()) === 0 && !resteChezNoah.justifications.length && !resteChezNoah.annoncesAppel.length && !(await fichiersDe('noah')).size,
    'neuf semaines plus tard, « Mes présences » n’a plus ces absences, et le téléphone de Noah non plus (règle 9)',
  );
  await rouvrir('awa');
  await telAwa.click('[data-geste="messages"]');
  await telAwa.fill('#chercher', 'noah');
  await telAwa.click('[data-geste="ecrire"]');
  await telAwa.click('[data-geste="sesPresences"]');
  const avant = telAwa.locator('section', { hasText: 'Avant le lun. 30 nov.' });
  await avant.locator('[data-geste="voir"]').first().waitFor({ timeout: 15_000 });
  verifier(
    (await avant.locator('.rangee', { hasText: 'justifiée ·' }).count()) === 3 && (await avant.locator('[data-geste="voir"]').count()) === 2 && !(await stocke(telAwa, 'awa', 'classes'))[0].feuilles.length,
    'Awa n’a plus les feuilles de ces cours, et retrouve les trois absences justifiées, avec deux justificatifs, sous « Avant le »',
  );

  verifier([...adresses].every((h) => h.startsWith('127.0.0.1')), `aucune requête ne quitte la machine (${[...adresses].join(', ')})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await reseauDeNoah.fermer();
  for (const r of [lent, ferme, secours]) await r.fermer();
  serveur.close();
}
conclure();
