// Les captures avant/après d'un écran, à montrer au mainteneur avant `main` (CLAUDE.md) : la
// version d'une référence git, construite à part, à côté de celle du dossier de travail, au
// téléphone et à l'ordinateur, en clair et en sombre.
//
// npm run construire, puis :
//   node outils/avant-apres.mjs sans-classe  le premier écran, viser le QR de sa classe, « Créer une classe »
//   node outils/avant-apres.mjs jour      l'écran du jour de l'apprenant : avant l'appel, ouvert, clos
//   node outils/avant-apres.mjs signer    l'écran « Signer » : avec la caméra, sans caméra
//   node outils/avant-apres.mjs semaine   l'écran du jour de l'apprenant : en règle, puis en entreprise
//   node outils/avant-apres.mjs lire      « Lire son QR », chez le formateur
//   node outils/avant-apres.mjs prochain  le formateur après la clôture, et « Changer »
//   node outils/avant-apres.mjs redemande l'écran d'accueil redemandé, plus de sept jours avant le cours
//   node outils/avant-apres.mjs membres   « Membres » chez le chef, avec un adjoint
//   node outils/avant-apres.mjs adjoint   la fenêtre « Adjoint »
//   node outils/avant-apres.mjs passer    la fenêtre « Passer la main »
//   node outils/avant-apres.mjs reglages  les réglages du chef, puis les horaires
//   node outils/avant-apres.mjs moi       « Moi » chez l'apprenant, puis la fenêtre « Nom »
//   node outils/avant-apres.mjs moi-formateur  « Moi » chez le formateur, puis la fenêtre « Nom »
//   node outils/avant-apres.mjs classe    l'apprenant : « À lire » sur l'écran du jour, puis « Classe »
//   node outils/avant-apres.mjs fil       le formateur : le fil de la classe, puis l'onglet « Membres »
//   node outils/avant-apres.mjs messages  l'apprenant : « À lire » avec un message, « Messages », la conversation, le soir
//   node outils/avant-apres.mjs messages-formateur  le formateur : « À suivre », « Messages », la conversation
//   node outils/avant-apres.mjs sa-semaine  le formateur : la conversation avec Léa, et sa semaine d'après les feuilles closes
//   node outils/avant-apres.mjs absences  l'apprenant : une absence, « Mes présences », « Justifier »
//   node outils/avant-apres.mjs justificatif  l'apprenant : une photo jointe, « Mes présences », un justificatif pas arrivé
//   node outils/avant-apres.mjs ses-presences  le formateur : la conversation, « Ses présences », « Justificatif »
//   node outils/avant-apres.mjs tuteurs   le formateur : « Membres », inviter un tuteur, son partage, prévenir l'entreprise
//   node outils/avant-apres.mjs tuteur    la page d'un tuteur : une absence, deux apprentis, un partage arrêté
//   node outils/avant-apres.mjs suivi     l'apprenant qu'un tuteur suit : « Mes présences », « Absence »
//   node outils/avant-apres.mjs documents l'apprenant : deux documents à signer, lire, signer, « Mes documents »
//   node outils/avant-apres.mjs suivi-des-documents  le formateur : « À suivre », « Suivi », envoyer, un document et ses réponses
//   node outils/avant-apres.mjs demandes  « À suivre », « Suivi », une demande et ses réponses, puis l'apprenant qui répond
//   node outils/avant-apres.mjs documentation  l'onglet du formateur, « Support », puis « Classe » et « Documentation » chez l'apprenant
//   node outils/avant-apres.mjs joindre   un PDF joint à une annonce : le fil du formateur, « À lire », le PDF ouvert
//   node outils/avant-apres.mjs reserver  les documents réservés au centre : « Réglages », « Suivi » du chef, puis du centre
//   node outils/avant-apres.mjs presences le formateur : l'appel clos, « Présences », une feuille, « Corriger »
//   node outils/avant-apres.mjs depart    le formateur : la liste de l'appel, « Noter un départ »
//   node outils/avant-apres.mjs identite  l'identité à vérifier : « Réglages », la liste de l'appel, « Identité », « Membres », « Moi »
//   node outils/avant-apres.mjs pannes    l'app ne s'ouvre pas, une classe non plus, rien ne se garde, l'ordinateur à recharger
//   node outils/avant-apres.mjs fenetres  le formateur à la tablette et à l'ordinateur : l'appel, « Suivi », « Présences »
//   node outils/avant-apres.mjs bureau    le centre : ce qui manque, une classe, un apprenant
//   node outils/avant-apres.mjs secours   la phrase de secours : la noter, reprendre sa place, et ce qu'en voit le formateur
//   node outils/avant-apres.mjs salle     l'appel vu de la salle : seul, avec l'ordinateur relié, clos, puis « Rejoindre »
//   node outils/avant-apres.mjs relier    relier un ordinateur : le code, le nombre, « Moi » sur les deux, l'appel
//   node outils/avant-apres.mjs mes-cours « Mes cours » chez le formateur, trois classes, puis « Créer une classe »
//   node outils/avant-apres.mjs deux-classes  Léa dans deux classes : la barre, « Mes classes », l'appel de l'autre classe
//   node outils/avant-apres.mjs signer bc08a5f   comparer à un autre commit que celui de GitHub
//
// « Avant », c'est origin/main : la branche main d'un clone neuf peut dater de plusieurs jours.
// Léa et Awa sont posées dans le stockage, Léa déjà acceptée. Les annonces partent d'un relais local.
// Un geste qui n'existe pas dans une version laisse l'écran tel quel.
// Un cas neuf s'ajoute à CAS : ses états, et le geste qui mène à l'écran. Un écran qui n'existait pas du
// tout est marqué `neuf` : la planche n'en montre que l'après. Un cas qui ne concerne pas le téléphone, ou
// aussi la tablette, donne ses `ecrans`. Un état peut donner les siens.

import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';
import { wordlist } from '@scure/bip39/wordlists/french.js';
import { filmer, photoDuDessin, simulerUneCamera } from './camera.mjs';
import { promesse, suite } from './registre.mjs';
import { lancerRelais } from './relais.mjs';

const [cas = 'jour', reference = 'origin/main'] = process.argv.slice(2);
const SITE = fileURLToPath(new URL('..', import.meta.url));
const RACINE = join(SITE, '..');
const CAPTURES = join(SITE, 'captures');
const SORTIE = join(CAPTURES, `.avant-apres-${cas}`);
mkdirSync(SORTIE, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright');

// La version d'avant, construite à part avec son cœur et ses styles. Elle reste dans captures/ : le
// cas suivant la retrouve prête.
const commit = execSync(`git rev-parse --short ${reference}`, { cwd: RACINE, encoding: 'utf8' }).trim();
const AVANT = join(CAPTURES, `.version-${commit}`);
const PRETE = join(AVANT, 'prete');
if (!existsSync(PRETE)) {
  rmSync(AVANT, { recursive: true, force: true });
  mkdirSync(AVANT, { recursive: true });
  execSync(`git archive ${commit} | tar -x -C ${AVANT}`, { cwd: RACINE });
  symlinkSync(join(SITE, 'node_modules'), join(AVANT, 'site', 'node_modules'));
  execSync('node outils/construire.mjs', { cwd: join(AVANT, 'site'), stdio: 'ignore' });
  writeFileSync(PRETE, '');
}

// Chaque version a son cœur : celui d'avant ne relit pas toujours une feuille écrite par celui d'aujourd'hui.
async function leCoeurDe(dist) {
  const dossier = [join(dist, 'coeur', 'entier'), join(dist, 'coeur')].find((d) => existsSync(join(d, 'opn_core.js')));
  const coeur = await import(pathToFileURL(join(dossier, 'opn_core.js')).href);
  await coeur.default({ module_or_path: readFileSync(join(dossier, 'opn_core_bg.wasm')) });
  return coeur;
}
const coeur = await leCoeurDe(join(SITE, 'dist'));
const coeurDAvant = await leCoeurDe(join(AVANT, 'site', 'dist'));

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
async function servir(dist) {
  const serveur = createServer((requete, reponse) => {
    const chemin = normalize(decodeURIComponent(new URL(requete.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    try {
      const contenu = readFileSync(join(dist, chemin === '/' ? 'index.html' : chemin));
      reponse.writeHead(200, { 'Content-Type': TYPES[extname(chemin)] ?? 'application/octet-stream' });
      reponse.end(contenu);
    } catch {
      reponse.writeHead(404).end();
    }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${serveur.address().port}`, fermer: () => serveur.close() };
}
const VERSIONS = [
  ['avant', `Avant (${reference})`, await servir(join(AVANT, 'site', 'dist'))],
  ['apres', 'Après', await servir(join(SITE, 'dist'))],
];

// Une classe inventée : Awa la tient, Léa y est acceptée. Le matin du mardi 17 novembre 2026.
const OUVERTURE = new Date('2026-11-17T09:01:00+01:00').getTime();
const CLOTURE = new Date('2026-11-17T09:12:00+01:00').getTime();
const awa = new coeur.Appareil();
const lea = new coeur.Appareil();
const code = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
const porte = coeur.signer_porte(code, 'BTS SIO 2', 'Centre Exemple', '9:00-12:30', '13:30-17:00', [], ['Awa', 'Diallo', 'formateur', awa.cle(), awa.boite()].join('\t'), awa, OUVERTURE - 3600_000);
const acceptation = awa.accepter(code, lea.demander_entree(code, 'Léa', 'Martin', OUVERTURE - 3000_000), OUVERTURE - 2000_000);
const julien = new coeur.Appareil();
const porteAvecJulien = coeur.signer_porte(
  code, 'BTS SIO 2', 'Centre Exemple', '9:00-12:30', '13:30-17:00',
  [],
  [['Awa', 'Diallo', 'formateur', awa.cle(), awa.boite()], ['Julien', 'Morel', 'formateur', julien.cle(), julien.boite()]].map((r) => r.join('\t')).join('\n'),
  awa, OUVERTURE - 1000_000,
);
const fil = coeur.nouveau_secret_du_fil();
const julienCorrige = julien.corriger_son_nom(code, 'Julien', 'Morel-Petit', OUVERTURE - 500_000);
const LUNDI = OUVERTURE - 86_400_000;
const annonceDAwa = awa.publier_annonce(fil, coeur.nouvel_identifiant(), LUNDI, 'Lundi 23, le cours a lieu en salle B12.\nApportez votre ordinateur, chargé.', LUNDI, LUNDI);
const appel = coeur.Appel.ouvrir(code, '2026-11-17', 'matin', awa, ['Léa', 'Martin', lea.cle(), lea.boite()].join('\t'), OUVERTURE);
const appelOuvert = { journal: appel.journal(), secret: appel.secret() };
const JEUDI = new Date('2026-11-19T10:00:00+01:00').getTime();
const seance = coeur.seance(code, '2026-11-17', 'matin');
const signee = OUVERTURE + 60_000;
const presenceDeLea = lea.signer_code(seance, '123456', signee);
const recu = { quand: signee + 2000, par: 'Awa Diallo' };
// Les messages, comme dans les maquettes : déjà vérifiés, tels que les garde le téléphone.
const MARDI_MIDI = new Date('2026-11-17T12:40:00+01:00').getTime();
const MARDI_APRES_MIDI = new Date('2026-11-17T14:10:00+01:00').getTime();
const MARDI_SOIR = new Date('2026-11-17T21:14:00+01:00').getTime();
const LUNDI_SOIR = new Date('2026-11-16T17:22:00+01:00').getTime();
const messageDAwa = { de: awa.cle(), pour: lea.cle(), quand: MARDI_MIDI, arrivee: MARDI_MIDI, texte: 'Pense à ton attestation avant vendredi.', nouveau: true };
const messageDeLea = { de: lea.cle(), pour: awa.cle(), quand: LUNDI_SOIR, arrivee: LUNDI_SOIR, texte: 'Bonjour, l’entreprise n’a pas encore signé ma convention. Je peux l’envoyer lundi ?', nouveau: true };

async function deposer(relais, etiquette, contenu) {
  const s = Math.floor(Date.now() / 1000);
  const ws = new WebSocket(relais.url);
  await new Promise((ok) => ws.on('open', ok));
  ws.send(`["EVENT",${coeur.evenement_nostr(etiquette, s + 3600, contenu, s)}]`);
  await new Promise((ok) => ws.on('message', ok));
  ws.close();
}
const surLeFil = (relais, fil, annonce) => deposer(relais, coeur.etiquette_du_fil(fil), coeur.chiffrer_pour_le_fil(fil, annonce));
const confier = async (relais, fichier, octets) => {
  for (const morceau of coeur.morceaux_du_fichier(fichier, octets)) await deposer(relais, coeur.lire_fichier(fichier).etiquette, morceau);
};
const lesRelais = [];
async function relaisAvec(...annonces) {
  // Les écrans vivent en novembre 2026 : pour un relais à l'heure d'aujourd'hui, leurs envois ont expiré.
  const relais = await lancerRelais(0, { horloge: () => 0 });
  lesRelais.push(relais);
  for (const annonce of annonces) await surLeFil(relais, fil, annonce);
  return relais;
}
// Une deuxième classe au même centre, et une troisième ailleurs : Awa les tient, Léa est aussi en BTS SIO 1.
const ligneDAwa = ['Awa', 'Diallo', 'formateur', awa.cle(), awa.boite()].join('\t');
const code1 = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
const porte1 = coeur.signer_porte(code1, 'BTS SIO 1', 'Centre Exemple', '9:00-12:30', '13:30-17:00', [], ligneDAwa, awa, OUVERTURE - 3600_000);
const fil1 = coeur.nouveau_secret_du_fil();
const acceptation1 = awa.accepter(code1, lea.demander_entree(code1, 'Léa', 'Martin', OUVERTURE - 3000_000), OUVERTURE - 2000_000);
const code3 = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
const porte3 = coeur.signer_porte(code3, 'Titre pro TSSR', 'Institut Essai', '8:30-12:00', '13:00-16:30', [], ligneDAwa, awa, OUVERTURE - 3600_000);
const fil3 = coeur.nouveau_secret_du_fil();
const OUVERTURE_JEUDI = JEUDI - 10 * 60_000;
const appel1 = coeur.Appel.ouvrir(code1, '2026-11-19', 'matin', awa, ['Léa', 'Martin', lea.cle(), lea.boite()].join('\t'), OUVERTURE_JEUDI);

const relaisVide = await relaisAvec();
const relaisOuvert = await relaisAvec(appel.annonce(fil, OUVERTURE));
appel.clore(CLOTURE);
const relaisClos = await relaisAvec(appel.annonce(fil, CLOTURE));
const relaisProchain = await relaisAvec(appel.annonce(fil, CLOTURE), awa.prochain_cours(fil, '2026-11-23', 'matin', CLOTURE));
const relaisLoin = await relaisAvec(appel.annonce(fil, CLOTURE), awa.prochain_cours(fil, '2026-11-30', 'matin', CLOTURE));
const relaisAutreClasse = await relaisAvec(appel.annonce(fil, CLOTURE), awa.prochain_cours(fil, '2026-11-23', 'matin', CLOTURE));
await surLeFil(relaisAutreClasse, fil1, appel1.annonce(fil1, OUVERTURE_JEUDI));
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const appelClos = { journal: appel.journal(), secret: appel.secret() };

// Ce que gardent les appareils, sous les clés d'avant et d'après : chaque version y lit les siennes.
const leaASigne = {
  presence: { seance, presence: presenceDeLea, signee, recu },
  presences: [{ seance, date: '2026-11-17', demi: 'matin', presence: presenceDeLea, signee, recu }],
};
const awaTientLaClasse = (heure, appelGarde, enPlus = {}) => ({
  cles: awa.secrets(),
  moi: { prenom: 'Awa', nom: 'Diallo' },
  classes: [{ code, role: 'chef', porte, fil, membres: [acceptation], portePubliee: heure, ...enPlus }],
  appel: appelGarde,
});

// Deux feuilles closes de mardi, telles que les garde Awa : Léa présente le matin, absente l'après-midi.
const feuillesDeMardi = [
  { date: '2026-11-17', demi: 'matin', par: awa.cle(), cloture: CLOTURE, empreinte: '0'.repeat(64), longueur: 3, presents: { [lea.cle()]: signee }, absents: [] },
  { date: '2026-11-17', demi: 'apres-midi', par: awa.cle(), cloture: CLOTURE + 5 * 3600_000, empreinte: '1'.repeat(64), longueur: 2, presents: {}, absents: [lea.cle()] },
];
const leaAUnMessage = { ...leaASigne, classes: [{ code, role: 'apprenant', porte, fil, acceptation, annoncesDeLaClasse: [annonceDAwa], messages: [messageDAwa] }] };
const leaDansDeuxClasses = { ...leaASigne, classes: [{ code, role: 'apprenant', porte, fil, acceptation }, { code: code1, role: 'apprenant', porte: porte1, fil: fil1, acceptation: acceptation1 }] };
const awaTientTroisClasses = {
  cles: awa.secrets(),
  moi: { prenom: 'Awa', nom: 'Diallo' },
  classes: [
    { code, role: 'chef', porte, fil, membres: [acceptation], portePubliee: JEUDI, cours: ['2026-11-17 matin'], prochain: { date: '2026-11-23', demi: 'matin', quand: CLOTURE } },
    { code: code1, role: 'chef', porte: porte1, fil: fil1, membres: [acceptation1], portePubliee: JEUDI },
    { code: code3, role: 'chef', porte: porte3, fil: fil3, membres: [], portePubliee: JEUDI, prochain: { date: '2026-11-20', demi: 'apres-midi', quand: CLOTURE } },
  ],
  appel: appelClos,
  appels: { [code]: appelClos, [code1]: { journal: appel1.journal(), secret: appel1.secret() } },
};

// La caméra simulée de Chromium filme un mur gris, sans QR : le viseur reste ouvert.
const MUR = join(SORTIE, 'mur.y4m');
writeFileSync(MUR, Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\nFRAME\n'), Buffer.alloc(640 * 480, 140), Buffer.alloc(640 * 240, 128)]));
const navigateur = await chromium.launch();
const navigateurCamera = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${MUR}`] });

// Léa a deux absences. Elle justifie celle de mardi après-midi avec la photo d'un certificat.
const absencesDeLea = [['2026-11-16', 'matin'], ['2026-11-17', 'apres-midi']].map(([date, demi]) => ({ seance: coeur.seance(code, date, demi), date, demi, etat: 'clos', quand: CLOTURE, par: awa.cle() }));
const photo = Buffer.from(
  await (async () => {
    const page = await navigateur.newPage();
    return page
      .evaluate(() => {
        const toile = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 });
        const ctx = toile.getContext('2d');
        ctx.fillStyle = '#eceae3';
        ctx.fillRect(0, 0, 900, 1200);
        ctx.fillStyle = '#222';
        ctx.font = '56px serif';
        ctx.fillText('Certificat médical', 90, 180);
        ctx.font = '32px serif';
        ['Je soussigné, docteur Exemple, certifie que', 'l’état de santé de Léa Martin demande un', 'repos le 17 novembre 2026.'].forEach((t, n) => ctx.fillText(t, 90, 320 + n * 60));
        return toile.toDataURL('image/jpeg', 0.8).split(',')[1];
      })
      .finally(() => page.close());
  })(),
  'base64',
);
const fichier = coeur.nouveau_fichier('certificat.jpg', 'image/jpeg', photo);
const justifiee = lea.justifier(code, '2026-11-17', 'apres-midi', 'maladie', fichier, JEUDI - 3600_000);
const relaisJustificatif = await relaisAvec();
await deposer(relaisJustificatif, coeur.etiquette_de_boite(awa.boite()), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'justification', code, justification: justifiee })));
await confier(relaisJustificatif, fichier, photo);
const leaEstAbsente = (enPlus = {}) => ({ classes: [{ code, role: 'apprenant', porte: porteAvecJulien, fil, acceptation, annoncesAppel: absencesDeLea, ...enPlus }] });
const leaAJustifie = (etat) => leaEstAbsente({ justifications: [{ cle: lea.cle(), ...absencesDeLea[1], motif: 'maladie', quand: JEUDI - 3600_000, justificatif: fichier, ...etat }] });
const joindreLaPhoto = async (page) => {
  await page.locator('[data-geste="presences"]').click({ timeout: 5000 });
  await page.locator('[data-date="2026-11-17"]').first().click({ timeout: 5000 });
  await page.check('input[value="maladie"]');
  const [choix] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('[data-geste=joindre]', { timeout: 5000 })]);
  await choix.setFiles({ name: 'certificat.jpg', mimeType: 'image/jpeg', buffer: photo });
  await page.locator('[data-geste="aussi"]').first().click({ timeout: 5000 });
};
const ouvrirLaConversation = async (page) => {
  await page.locator('[data-geste="messages"]').click({ timeout: 5000 });
  await page.locator('[data-geste="ecrire"]').first().click({ timeout: 5000 });
};

// Michel est le tuteur de Léa, et de Karim, d'une autre classe. Awa a publié leurs semaines.
const clesDeTuteur = { lea: coeur.nouvelle_cle_de_tuteur(), karim: coeur.nouvelle_cle_de_tuteur(), arrete: coeur.nouvelle_cle_de_tuteur() };
const lienDe = (qui) => coeur.lien_du_tuteur(clesDeTuteur[qui]);
const relaisTuteur = await relaisAvec();
for (const [qui, prenom, nom, classe, depuis, cases] of [
  ['lea', 'Léa', 'Martin', 'BTS SIO 2', '2026-11-02', ['2026-11-05 matin 1762329780000', '2026-11-10 matin absent', '2026-11-12 matin justifiee', `2026-11-17 matin ${signee}`, '2026-11-17 apres-midi absent']],
  ['karim', 'Karim', 'Benali', 'CAP Mécanique 1', '2026-11-02', [`2026-11-16 matin ${signee - 86_400_000}`, `2026-11-17 matin ${signee}`]],
  ['arrete', 'Karim', 'Benali', 'CAP Mécanique 1', undefined, []],
]) {
  const texte = coeur.ecrire_au_tuteur(clesDeTuteur[qui], prenom, nom, classe, 'Centre Exemple', 'scolarite@centre-exemple.fr', depuis, cases, JEUDI - 3600_000);
  await deposer(relaisTuteur, coeur.etiquette_du_tuteur(lienDe(qui)), texte);
}
const tuteurDeLea = { tuteurs: [{ cle: lea.cle(), quand: LUNDI, secret: clesDeTuteur.lea, mail: 'm.garnier@garage-exemple.fr' }], mailDuCentre: { mail: 'scolarite@centre-exemple.fr', quand: LUNDI } };
const leTuteurDe = (geste) => async (page) => {
  await ouvrirMembres(page);
  await page.locator('[data-geste="tuteurs"]').first().click({ timeout: 5000 });
  await page.locator('[data-geste="ouvrir"]').first().click({ timeout: 5000 });
  await geste?.(page);
};

const lireSonQr = async (page) => {
  await page.locator('[data-geste="nom"]').first().click({ timeout: 5000 });
  await page.locator('[data-geste="lireQr"]').click({ timeout: 5000 });
  await page.waitForTimeout(1500);
};
const changerLeProchain = (page) => page.locator('[data-geste="changerProchain"]').click({ timeout: 5000 });
// « Classe » s'ouvre sur le fil depuis le 24 novembre 2026 : « Membres » est un onglet. Avant, il
// n'y avait pas d'onglet, et « Classe » menait droit aux membres.
const ouvrirMembres = async (page) => {
  // À l'ordinateur, la classe est déjà ouverte à côté du cours.
  await page.locator('[data-geste="classe"], [data-onglet="membres"]').first().click({ timeout: 5000 });
  await page.locator('[data-onglet="membres"]').click({ timeout: 1000 }).catch(() => {});
};
const puis = (geste) => async (page) => {
  await ouvrirMembres(page);
  await page.locator(`[data-geste="${geste}"]`).click({ timeout: 5000 });
};
const signer = async (page) => {
  await page.locator('[data-geste="signer"]').click({ timeout: 15_000 });
  await page.waitForFunction(() => !document.querySelector('.viseur video') || document.querySelector('.viseur video').readyState >= 2, null, { timeout: 15_000 });
};

// La classe a quatre apprenants. Lundi, Awa leur envoie deux documents à signer et un à garder. Noah et
// Yanis signent le premier.
const ARTICLE = '<p>L’apprenant suit tous les cours prévus à son emploi du temps. Sa présence est signée à chaque demi-journée. Une absence se justifie dans les 48 heures.</p>';
const REGLEMENT = `<section><h1>Règlement intérieur</h1><h2>Article 1. Objet</h2>${ARTICLE.repeat(5)}</section><h2>Article 2. Assiduité</h2>${ARTICLE.repeat(4)}`;
const CHARTE = `<h1>Charte informatique</h1><h2>Article 1. Les ordinateurs du centre</h2>${ARTICLE.repeat(3)}`;
const COURS = '<h1>Chapitre 5. Le routage</h1><p>Un routeur relie deux réseaux, et choisit par où passe chaque paquet.</p><h2>La table de routage</h2><p>Chaque ligne dit vers quel réseau elle mène, et par quelle passerelle.</p>';
const PLANNING = '<h1>Planning du 23 novembre</h1><p>Lundi 23, le cours a lieu en salle B12.</p><p>Mardi 24, pas de cours.</p>';
async function enPdf(html) {
  const page = await navigateur.newPage();
  await page.setContent(`<style>body { font: 12pt/1.5 sans-serif; } section { break-after: page; }</style>${html}`);
  return Buffer.from(await page.pdf({ format: 'A4', margin: { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' } }).finally(() => page.close()));
}
function quatreApprenants() {
  const camarades = [['Noah', 'Petit'], ['Yanis', 'Haddad'], ['Inès', 'Roux']].map(([prenom, nom]) => ({ prenom, nom, a: new coeur.Appareil() }));
  const membres = [acceptation, ...camarades.map(({ prenom, nom, a }) => awa.accepter(code, a.demander_entree(code, prenom, nom, OUVERTURE - 3000_000), OUVERTURE - 2000_000))];
  return { camarades, membres };
}
async function laClasseSigne({ usage = 'a-signer', reglages = [] } = {}) {
  const { camarades, membres } = quatreApprenants();
  const sandrine = new coeur.Appareil();
  const responsables = [['Awa', 'Diallo', 'formateur', awa], ['Sandrine', 'Robert', 'centre', sandrine]];
  const laPorte = (reglages) => coeur.signer_porte(code, 'BTS SIO 2', 'Centre Exemple', '9:00-12:30', '13:30-17:00', reglages, responsables.map(([prenom, nom, role, a]) => [prenom, nom, role, a.cle(), a.boite()].join('\t')).join('\n'), awa, OUVERTURE - 1000_000);
  const commun = { code, porte: laPorte(reglages), fil, portePubliee: JEUDI };
  const relais = await relaisAvec();
  const envoyer = async (titre, html, sort, avant) => {
    const octets = await enPdf(html);
    const fichier = coeur.nouveau_fichier(`${titre}.pdf`, 'application/pdf', octets);
    const texte = awa.envoyer_document(code, coeur.nouvel_identifiant(), coeur.nouvel_identifiant(), 'classe', sort, avant, titre, fichier, LUNDI, LUNDI);
    await surLeFil(relais, fil, texte);
    await confier(relais, fichier, octets);
    return texte;
  };
  const reglement = await envoyer('Règlement intérieur', REGLEMENT, usage, '2026-11-20');
  await envoyer('Charte informatique', CHARTE, usage, '2026-11-20');
  await envoyer('Plan des salles', PLANNING, 'a-garder');
  for (const { prenom, nom, a } of camarades.slice(0, 2)) {
    const signature = a.signer_document(code, reglement, [awa.cle(), sandrine.cle()], prenom, nom, 'nom', `${prenom} ${nom}`, LUNDI + 3600_000);
    for (const boite of usage === 'a-signer' ? [awa.boite(), sandrine.boite()] : [sandrine.boite()]) {
      await deposer(relais, coeur.etiquette_de_boite(boite), coeur.sceller(boite, JSON.stringify({ v: 1, t: 'signature', code, signature, quand: LUNDI + 3600_000 })));
    }
  }
  const chez = (qui, a, prenom, nom, role) => {
    const stockage = (porte) => ({ cles: a.secrets(), moi: { prenom, nom }, classes: [{ ...commun, porte, role, membres }] });
    // Une version qui ne connaît pas ce réglage ne lit pas une porte qui l'a.
    return { qui, relais, heure: JEUDI, stockage: stockage(commun.porte), avant: { stockage: stockage(laPorte([])) } };
  };
  return {
    lea: { relais, heure: JEUDI, stockage: { classes: [{ ...commun, role: 'apprenant', acceptation }] } },
    awa: chez('awa', awa, 'Awa', 'Diallo', 'chef'),
    sandrine: chez('sandrine', sandrine, 'Sandrine', 'Robert', 'adjoint'),
  };
}
// Lundi, Awa demande deux choses à la même classe, et dépose des supports. Noah et Yanis ont répondu.
async function laClasseRepond() {
  const { camarades, membres } = quatreApprenants();
  const [noah, yanis] = camarades;
  const relais = await relaisAvec();
  const demander = async (titre, avant, precision, quand) => {
    const id = coeur.nouvel_identifiant();
    await surLeFil(relais, fil, awa.demander(code, id, 'classe', avant, titre, precision, quand, quand));
    return id;
  };
  const enFichier = async (nom, sorte, octets) => {
    const fichier = coeur.nouveau_fichier(nom, sorte, octets);
    await confier(relais, fichier, octets);
    return fichier;
  };
  const attestation = await demander('Attestation de responsabilité civile', '2026-11-20', 'Envoie-moi ton attestation, en photo ou en PDF. Ton assurance te la donne en ligne.', LUNDI);
  await demander('Taille de ta blouse', undefined, 'S, M, L ou XL, pour les ateliers de janvier.', LUNDI + 600_000);
  const deNoah = await enFichier('attestation-rc.pdf', 'application/pdf', await enPdf('<h1>Attestation d’assurance</h1><p>Responsabilité civile, du 1er septembre 2026 au 31 août 2027.</p>'));
  for (const [{ a }, mot, joint, quand] of [
    [noah, undefined, deNoah, LUNDI + 3600_000],
    [yanis, 'Mon assurance me l’envoie jeudi, je te la donne vendredi matin.', undefined, LUNDI + 5 * 3600_000],
  ]) {
    await deposer(relais, coeur.etiquette_de_boite(awa.boite()), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'reponse', code, reponse: a.repondre(code, attestation, mot, joint, quand), quand })));
  }
  const cours = await enFichier('chapitre-5-le-routage.pdf', 'application/pdf', await enPdf(COURS));
  const tp = await enFichier('tp-3-adressage.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', Buffer.from('PK\u0003\u0004 TP 3, adressage IP. '.repeat(2_000)));
  const corrige = await enFichier('corrige-tp-3.pdf', 'application/pdf', await enPdf('<h1>Corrigé du TP 3</h1>'));
  const supports = [['Planning de l’année', 'https://centre.exemple.fr/planning'], ['Vidéo du cours 4', 'https://drive.exemple.fr/cours/4'], ['TP 3. L’adressage IP', tp], ['Chapitre 5. Le routage', cours]];
  for (const [n, [titre, contenu]] of supports.entries()) {
    const quand = LUNDI + n * 60_000;
    await surLeFil(relais, fil, awa.deposer_support(code, coeur.nouvel_identifiant(), 'classe', titre, contenu, quand, quand));
  }
  // Un support réservé aux responsables ne passe pas par le fil : Awa l'a sur son téléphone.
  const id = coeur.nouvel_identifiant();
  const reserve = { id, par: awa.cle(), quand: LUNDI, arrivee: LUNDI, titre: 'Corrigé du TP 3', fichier: corrige, pour: [], texte: awa.deposer_support(code, id, 'responsables', 'Corrigé du TP 3', corrige, LUNDI, LUNDI) };
  const commun = { code, porte, fil, portePubliee: JEUDI };
  return {
    lea: { relais, heure: JEUDI, stockage: { classes: [{ ...commun, role: 'apprenant', acceptation }] } },
    awa: { qui: 'awa', relais, heure: JEUDI, stockage: { cles: awa.secrets(), moi: { prenom: 'Awa', nom: 'Diallo' }, classes: [{ ...commun, role: 'chef', membres, supports: [reserve] }] } },
  };
}
const lire = async (page) => {
  await page.locator('.touche[data-geste="lireEtSigner"]').click({ timeout: 5000 });
  await page.locator('#feuilles > *').first().waitFor();
};
const dessiner = async (page) => {
  await lire(page);
  await page.evaluate(() => document.querySelector('main').scrollTo(0, 1e9));
  await page.locator('.touche[data-geste="dessiner"]:not(.attend)').click({ timeout: 5000 });
  const { x, y, width, height } = await page.locator('.dessin').boundingBox();
  await page.mouse.move(x + width * 0.2, y + height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x + width * (0.2 + i * 0.05), y + height * (0.5 + 0.25 * Math.sin(i)));
  await page.mouse.up();
};
const choisirUnFichier = async (page, geste, name, buffer) => {
  const [choix] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.locator(geste).click({ timeout: 5000 })]);
  await choix.setFiles({ name, mimeType: 'application/pdf', buffer });
};
const aLOnglet = (onglet) => async (page) => {
  await page.locator('[data-geste="classe"]').click({ timeout: 5000 });
  await page.locator(`[data-onglet="${onglet}"]`).click({ timeout: 2000 });
};
const auSuivi = aLOnglet('suivi');

// Les vingt-quatre de maquettes/ecrans/bureau-presences.html. Awa a fait l'appel deux jours par semaine,
// matin et après-midi, d'octobre au mardi 17 novembre. Le registre public a daté toutes ses feuilles, et
// la preuve de ce matin se complète encore.
const LES_24 = [
  'Chloé Bernard', 'Rayan Cherif', 'Sarah Colin', 'Emma Dubois', 'Nathan Faure', 'Hugo Fontaine', 'Tom Garcia', 'Manon Girard',
  'Yanis Haddad', 'Adam Koné', 'Jade Lambert', 'Mathis Leroy', 'Ilyes Mansouri', 'Léa Martin', 'Sofia Mendes', 'Louis Meyer',
  'Lucas Moreau', 'Zoé Perrin', 'Noah Petit', 'Camille Robin', 'Enzo Rossi', 'Inès Roux', 'Aya Traoré', 'Lina Vidal',
];
const JOURS_DE_COURS = ['10-05', '10-06', '10-12', '10-13', '10-19', '10-20', '11-02', '11-03', '11-09', '11-10', '11-16', '11-17'];
const aParis = (date, h) => new Date(`${date}T${h}:00+0${date < '2026-10-25' ? 2 : 1}:00`).getTime();
const UN_BLOC = 981_247;
function dateeAuRegistre(empreinte, bloc) {
  const depot = coeur.DepotAuRegistre.nouveau(empreinte);
  depot.ajouter(new Uint8Array(promesse('https://a.pool.opentimestamps.org')));
  const preuve = depot.preuve();
  return bloc ? coeur.completer_preuve(preuve, coeur.lire_preuve(preuve).promesses[0].message, new Uint8Array(suite(bloc))) : preuve;
}
function laClasseDes24() {
  const eux = LES_24.map((qui) => qui.split(' ')).map(([prenom, nom]) => ({ prenom, nom, a: nom === 'Martin' ? lea : new coeur.Appareil() }));
  return {
    eux,
    celui: (nom) => eux.find((x) => x.nom === nom).a,
    inscrits: eux.map(({ prenom, nom, a }) => [prenom, nom, a.cle(), a.boite()].join('\t')).join('\n'),
    membres: eux.map(({ prenom, nom, a }) => awa.accepter(code, a.demander_entree(code, prenom, nom, OUVERTURE - 3000_000), OUVERTURE - 2000_000)),
  };
}
// Un appel de la classe, tenu par le cœur `c`. Adam arrive en retard quand on le demande.
function appelDes24(c, { eux, celui, inscrits }, { date, demi, ouvert, manquent, retard }) {
  const chez = (a) => (c === coeur ? a : c.Appareil.relire(a.secrets()));
  const appel = c.Appel.ouvrir(code, date, demi, chez(awa), inscrits, ouvert);
  eux.forEach(({ a }, i) => {
    const quand = ouvert + 60_000 + i * 7000;
    if (!manquent(i)) appel.recevoir(chez(a).signer_qr(appel.qr(quand).texte, quand), 'reseau', quand + 1000);
  });
  if (retard) appel.noter_retard(celui('Koné').cle(), ouvert + 9 * 60_000, ouvert + 9 * 60_000);
  return appel;
}
const gardeDe = (appel) => ({ journal: appel.journal(), secret: appel.secret() });
async function laClasseADesFeuilles() {
  const classe = laClasseDes24();
  const { celui, membres } = classe;
  const relais = await relaisAvec();
  const aSaBoite = (lettre) => deposer(relais, coeur.etiquette_de_boite(awa.boite()), coeur.sceller(awa.boite(), JSON.stringify(lettre)));
  const seances = JOURS_DE_COURS.flatMap((j) => ['matin', 'apres-midi'].map((demi) => ({ date: `2026-${j}`, demi, ouvert: aParis(`2026-${j}`, demi === 'matin' ? '09:01' : '13:31') }))).slice(0, -1);
  const clos = (c, n) => {
    const appel = appelDes24(c, classe, { ...seances[n], manquent: (i) => (i * 5 + n * 3) % 19 === 6, retard: n % 4 === 2 });
    appel.clore(seances[n].ouvert + 11 * 60_000);
    return appel;
  };
  let dernier;
  for (const [n, { date, demi, ouvert }] of seances.entries()) {
    const appel = clos(coeur, n);
    if (date === '2026-11-16' && demi === 'matin') {
      appel.corriger(celui('Martin').cle(), true, undefined, aParis(date, '11:00'), undefined, aParis(date, '12:20'));
      appel.corriger(celui('Mansouri').cle(), true, aParis(date, '09:20'), undefined, 'téléphone sans batterie', aParis(date, '12:22'));
    }
    dernier = appel;
    const longueur = appel.journal().split('\n').length - 1;
    const quand = ouvert + 12 * 60_000;
    await aSaBoite({ v: 1, t: 'feuille', code, journal: appel.journal(), porte });
    const preuve = { v: 1, t: 'preuve', date, demi, longueur, preuve: dateeAuRegistre(appel.empreinte(), date < '2026-11-17' && UN_BLOC) };
    await aSaBoite({ v: 1, t: 'responsables', code, porte, passations: [], lettre: awa.ecrire_aux_responsables(code, JSON.stringify(preuve), quand) });
  }
  const chezAwa = (appel) => awaTientLaClasse(CLOTURE, gardeDe(appel), { membres, cours: ['2026-11-17 matin'], prochain: { date: '2026-11-17', demi: 'apres-midi', quand: CLOTURE } });
  return {
    qui: 'awa', relais, heure: CLOTURE + 2 * 60_000, stockage: chezAwa(dernier),
    avant: { relais: relaisVide, stockage: chezAwa(clos(coeurDAvant, seances.length - 1)) },
  };
}
// Les feuilles arrivent en lettres, et chacune se vérifie : l'onglet se remplit en quelques secondes.
const auxPresences = async (page) => {
  await page.locator('[data-geste="classe"]').click({ timeout: 5000 });
  await page.locator('[data-onglet="presences"]').click({ timeout: 1000 });
  await page.getByText('11 feuilles').waitFor({ timeout: 30_000 });
};
const laFeuilleDu = (quand, qui, geste) => async (page) => {
  await auxPresences(page);
  await page.locator(`[data-feuille="${quand}"]`).click({ timeout: 5000 });
  if (!qui) return;
  const ligne = page.locator('[data-geste="deplier"]', { hasText: qui });
  await ligne.click({ timeout: 5000 });
  if (geste) return geste(page);
  await ligne.evaluate((e) => e.scrollIntoView({ block: 'start' }));
};

// Sandrine, du centre, suit quatre classes que tient Awa. Mardi 17 novembre, 15 h 20 : l'appel de lundi
// après-midi n'est pas clos en BTS MCO 1, Karim et Noah manquent, et deux n'ont pas signé le règlement.
async function leCentre() {
  const maintenant = aParis('2026-11-17', '15:20');
  const debut = aParis('2026-11-02', '08:00');
  const sandrine = new coeur.Appareil();
  const relais = await relaisAvec();
  const responsables = [['Awa', 'Diallo', 'formateur', awa], ['Sandrine', 'Robert', 'centre', sandrine]].map(([prenom, nom, role, a]) => [prenom, nom, role, a.cle(), a.boite()].join('\t')).join('\n');
  const uneClasse = (nom, noms, garde = () => ({})) => {
    const sien = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
    const eux = noms.map((qui) => qui.split(' ')).map(([prenom, nom]) => ({ prenom, nom, a: new coeur.Appareil() }));
    const membres = eux.map(({ prenom, nom, a }) => awa.accepter(sien, a.demander_entree(sien, prenom, nom, debut), debut));
    const saPorte = coeur.signer_porte(sien, nom, 'Centre Exemple', '9:00-12:30', '13:30-17:00', [], responsables, awa, debut);
    return { code: sien, porte: saPorte, eux, garde: { code: sien, role: 'adjoint', porte: saPorte, fil: coeur.nouveau_secret_du_fil(), membres, portePubliee: maintenant, ...garde(sien, eux) } };
  };
  const pasClos = (sien) => ({ annoncesAppel: [{ seance: coeur.seance(sien, '2026-11-16', 'apres-midi'), date: '2026-11-16', demi: 'apres-midi', etat: 'ouvert', quand: aParis('2026-11-16', '13:32'), par: awa.cle() }] });
  const reglement = coeur.nouveau_fichier('reglement.pdf', 'application/pdf', await enPdf(REGLEMENT));
  const aSigner = (sien, eux) => {
    const id = coeur.nouvel_identifiant();
    const envoi = coeur.nouvel_identifiant();
    const texte = awa.envoyer_document(sien, id, envoi, 'classe', 'a-signer', '2026-11-20', 'Règlement intérieur', reglement, debut, debut);
    const signatures = Object.fromEntries(eux.slice(0, -2).map(({ a }) => [a.cle(), { quand: debut + 3600_000, rendu: debut + 3600_000 }]));
    return { documents: [{ id, envoi, par: awa.cle(), quand: debut, arrivee: debut, aSigner: true, avant: '2026-11-20', titre: 'Règlement intérieur', fichier: reglement, texte, signatures }] };
  };
  const unTuteur = (_, eux) => ({ tuteurs: [{ cle: eux[0].a.cle(), quand: debut, secret: coeur.nouvelle_cle_de_tuteur(), mail: 'm.garnier@garage-exemple.fr' }], mailDuCentre: { mail: 'scolarite@centre-exemple.fr', quand: debut } });
  const classes = [
    uneClasse('BTS SIO 2', LES_24.slice(0, 19), aSigner),
    uneClasse('BTS MCO 1', LES_24.slice(19), pasClos),
    uneClasse('CAP Cuisine 2', LES_24.slice(4, 12)),
    uneClasse('CAP Mécanique 1', ['Karim Benali', ...LES_24.slice(12, 18)], unTuteur),
  ];
  const absents = ['Karim Benali', 'Noah Petit'];
  for (const c of classes) {
    const inscrits = c.eux.map(({ prenom, nom, a }) => [prenom, nom, a.cle(), a.boite()].join('\t')).join('\n');
    for (const [date, demi] of [['2026-11-16', 'matin'], ['2026-11-16', 'apres-midi'], ['2026-11-17', 'matin']]) {
      if (c.garde.annoncesAppel && demi === 'apres-midi') continue;
      const ouvert = aParis(date, demi === 'matin' ? '09:01' : '13:31');
      const appel = coeur.Appel.ouvrir(c.code, date, demi, awa, inscrits, ouvert);
      c.eux.forEach(({ prenom, nom, a }, i) => {
        const quand = ouvert + 60_000 + i * 7000;
        if (date !== '2026-11-17' || !absents.includes(`${prenom} ${nom}`)) appel.recevoir(a.signer_qr(appel.qr(quand).texte, quand), 'reseau', quand + 1000);
      });
      appel.clore(ouvert + 11 * 60_000);
      const aSaBoite = (lettre) => deposer(relais, coeur.etiquette_de_boite(sandrine.boite()), coeur.sceller(sandrine.boite(), JSON.stringify({ v: 1, code: c.code, porte: c.porte, ...lettre })));
      await aSaBoite({ t: 'feuille', journal: appel.journal() });
      const preuve = { v: 1, t: 'preuve', date, demi, longueur: appel.journal().split('\n').length - 1, preuve: dateeAuRegistre(appel.empreinte(), UN_BLOC) };
      await aSaBoite({ t: 'responsables', passations: [], lettre: awa.ecrire_aux_responsables(c.code, JSON.stringify(preuve), ouvert + 12 * 60_000) });
    }
  }
  return { qui: 'sandrine', relais, heure: maintenant, stockage: { cles: sandrine.secrets(), moi: { prenom: 'Sandrine', nom: 'Robert' }, classes: classes.map((c) => c.garde) } };
}

// Un cas qui fabrique des PDF ou des feuilles est une fonction : les autres n'ont pas à les attendre.
/// Les mots de la phrase d'exemple du contrat, et ce qu'un relais garde sous elle.
async function laPhraseDeSecours() {
  const phrase = coeur.Phrase.relire('AAECAwQFBgcICQoLDA0ODw');
  const mots = [...phrase.mots()].map((rang) => wordlist[rang].normalize('NFC'));
  const coffre = phrase.coffre();
  const place = { id: 'a'.repeat(16), depuis: LUNDI };
  const relais = await relaisAvec();
  const morceau = (nom, contenu) => relais.gardes.push(JSON.parse(coffre.evenement(nom, Buffer.from(JSON.stringify({ v: 1, ...contenu })), JEUDI / 1000 + 86_400, OUVERTURE / 1000)));
  morceau(code, { t: 'classe', classe: { code, role: 'apprenant', porte, fil, acceptation } });
  morceau('moi', { t: 'moi', place, cles: lea.secrets(), classes: [code] });
  const taper = (texte) => async (page) => {
    await page.locator('[data-geste="secours"]').click({ timeout: 2000 });
    await page.fill('#mots', texte);
    await page.locator('#mots').blur();
  };
  const sansClasse = { qui: 'nadia', relais, stockage: {} };
  const chezLea = (secours) => ({ relais: relaisVide, stockage: { phrase: phrase.texte(), ...(secours ? { secours } : {}) } });
  const chezAwa = (enPlus) => ({ qui: 'awa', relais: relaisVide, stockage: awaTientLaClasse(OUVERTURE, undefined, enPlus) });
  const heure = OUVERTURE - 6 * 60_000;
  return {
    titre: 'La phrase de secours',
    etats: [
      { nom: 'L’apprenant, la phrase à noter', ...chezLea() },
      { nom: '« Secours »', neuf: true, ...chezLea(), geste: (page) => page.locator('[data-geste="secours"]').click({ timeout: 2000 }) },
      { nom: '« Moi »', ...chezLea(), geste: (page) => page.locator('[data-geste="moi"]').click({ timeout: 2000 }) },
      { nom: 'Le premier écran', ...sansClasse },
      { nom: 'Un mot mal recopié', neuf: true, ...sansClasse, geste: taper([...mots.slice(0, 7), 'boukle', ...mots.slice(8)].join(' ')) },
      {
        nom: 'Ce qui revient',
        neuf: true,
        ...sansClasse,
        geste: async (page) => {
          await taper(mots.join(' '))(page);
          await page.click('#chercher', { timeout: 5000 });
          await page.locator('[data-geste="reprendre"]').waitFor({ timeout: 20_000 });
        },
      },
      { nom: 'L’ancien téléphone', neuf: true, ...chezLea({ vue: LUNDI, notee: LUNDI, place, remplacee: heure - 3600_000 }) },
      { nom: 'Le formateur, la phrase à noter', ...chezAwa() },
      { nom: '« Membres », Léa a changé de téléphone', ...chezAwa({ reprises: { [lea.cle()]: heure - 3600_000 } }), geste: ouvrirMembres },
    ].map((etat) => ({ heure, ...etat })),
  };
}
const parLeCode = (relais, sousCe, mot) => deposer(relais, coeur.etiquette_de_classe(sousCe), coeur.chiffrer_pour_la_classe(sousCe, JSON.stringify({ v: 1, ...mot })));
/// Le premier mot de cette sorte que l'app écrit sous un code, une fois arrivé au relais.
async function leMot(relais, sousCe, t) {
  for (let n = 0; n < 100; n++) {
    const mots = relais.gardes.filter((e) => e.tags[0][1] === coeur.etiquette_de_classe(sousCe)).map((e) => JSON.parse(coeur.dechiffrer_pour_la_classe(sousCe, e.content)));
    const mot = mots.find((m) => m.t === t);
    if (mot) return mot;
    await new Promise((ok) => setTimeout(ok, 50));
  }
  throw new Error(`« ${t} » n'est pas arrivé`);
}
const UN_TELEPHONE = { id: 'telephone-de-lea', sorte: 'telephone', navigateur: 'Safari sur iPhone', depuis: OUVERTURE - 3600_000 };
const UN_ORDINATEUR = { id: 'ordinateur-relie', sorte: 'ordinateur', navigateur: 'Chrome sur Windows', depuis: OUVERTURE - 3600_000 };
const relieA = (...autres) => ({ appareils: { moi: 'cet-appareil', autres } });
/// L'appareil relié à un autre, qui tient la place.
const relieDepuis = (autre) => ({ appareils: { moi: 'cet-appareil', relie: OUVERTURE - 3600_000, autres: [autre] } });
async function relierUnAppareil() {
  const relais = await relaisAvec();
  const phrase = coeur.Phrase.relire('AAECAwQFBgcICQoLDA0ODw');
  const chezLea = { relais, stockage: { phrase: phrase.texte() } };
  const auMoi = (page) => page.locator('[data-geste="moi"]').click({ timeout: 2000 });
  const auCode = async (page) => {
    await auMoi(page);
    await page.locator('[data-geste="relier"]').click({ timeout: 2000 });
    return page.locator('.grand-code[data-code]').getAttribute('data-code', { timeout: 5000 });
  };
  const jetable = new coeur.Appareil();
  const alea = coeur.nouvel_identifiant();
  const engagement = coeur.engagement(jetable.boite(), alea);
  return {
    titre: 'Relier un autre appareil',
    etats: [
      { nom: '« Moi », chez l’apprenant', ...chezLea, geste: auMoi },
      { nom: '« Relier », le code', neuf: true, ...chezLea, geste: auCode },
      {
        nom: 'Un appareil se présente',
        neuf: true,
        ...chezLea,
        geste: async (page) => {
          const sousCe = await auCode(page);
          await parLeCode(relais, sousCe, { t: 'engagement', engagement, sorte: 'ordinateur', navigateur: 'Chrome sur Windows' });
          await leMot(relais, sousCe, 'defi');
          await parLeCode(relais, sousCe, { t: 'ouverture', engagement, boite: jetable.boite(), alea });
          await page.locator('#nombre').waitFor({ timeout: 5000 });
        },
      },
      {
        nom: 'L’appareil qui se relie',
        neuf: true,
        qui: 'nadia',
        relais,
        stockage: {},
        geste: async (page) => {
          const sousCe = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
          await parLeCode(relais, sousCe, { t: 'offre' });
          await page.locator('[data-geste="code"]').click({ timeout: 2000 });
          await page.fill('#code', sousCe);
          const { engagement: leSien } = await leMot(relais, sousCe, 'engagement');
          await parLeCode(relais, sousCe, { t: 'defi', engagement: leSien, defi: coeur.nouvel_identifiant() });
          await page.locator('#nombre').waitFor({ timeout: 5000 });
        },
      },
      { nom: '« Moi », avec un ordinateur relié', neuf: true, relais, stockage: { ...chezLea.stockage, ...relieA(UN_ORDINATEUR) }, geste: auMoi },
      { nom: '« Moi », sur l’appareil relié', neuf: true, relais, stockage: relieDepuis(UN_TELEPHONE), geste: auMoi },
      { nom: 'L’appel, vu de l’appareil relié', neuf: true, relais: relaisOuvert, heure: OUVERTURE + 60_000, stockage: relieDepuis(UN_TELEPHONE) },
      { nom: 'Retiré par l’autre', neuf: true, relais, stockage: { delie: OUVERTURE - 7 * 60_000 } },
    ].map((etat) => ({ heure: OUVERTURE - 6 * 60_000, ...etat })),
  };
}
async function laSalle() {
  const classe = laClasseDes24();
  const enAppel = (c, enPlus) => ({ ...awaTientLaClasse(OUVERTURE, gardeDe(appelDes24(c, classe, { date: '2026-11-17', demi: 'matin', ouvert: OUVERTURE, manquent: (i) => i > 19 })), { membres: classe.membres }), ...enPlus });
  const heure = OUVERTURE + 10 * 60_000;
  const lAppel = (enPlus) => ({ qui: 'awa', relais: relaisVide, heure, stockage: enAppel(coeur, enPlus), avant: { stockage: enAppel(coeurDAvant) } });
  // L'ordinateur d'Awa dit à son téléphone qu'il montre le QR.
  const relaisDeLOrdi = await relaisAvec();
  const ilMontre = { v: 1, de: UN_ORDINATEUR.id, quand: heure - 5000, t: 'montre', code, lance: OUVERTURE };
  await deposer(relaisDeLOrdi, coeur.etiquette_du_fil(awa.fil()), coeur.chiffrer_pour_le_fil(awa.fil(), JSON.stringify(ilMontre)));
  const avantLeCours = { qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: awaTientLaClasse(OUVERTURE) };
  const { awa: aDesDocuments } = await laClasseSigne();
  const clique = (geste) => (page) => page.locator(`[data-geste="${geste}"]`).first().click({ timeout: 5000 });
  return {
    titre: 'L’appel, et ce que voit la salle',
    etats: [
      { nom: 'L’appel est ouvert', ...lAppel() },
      { nom: 'Les noms', ...lAppel(), geste: clique('voirLesNoms') },
      { nom: 'Le téléphone, quand l’ordinateur relié montre le QR', ...lAppel(relieA(UN_ORDINATEUR)), relais: relaisDeLOrdi, ecrans: ['tel'], geste: (page) => page.waitForTimeout(1500) },
      { nom: 'Clos', ...lAppel(), heure: CLOTURE, geste: clique('clore') },
      { nom: '« Inviter », sur un téléphone seul', ...avantLeCours, ecrans: ['tel'], geste: puis('inviter') },
      {
        nom: '« Montrer à la salle », à l’ordinateur : le QR de la classe',
        ...avantLeCours,
        ecrans: ['ordi'],
        geste: async (page) => {
          await puis('inviter')(page);
          await clique('montrer')(page);
        },
      },
      {
        nom: '« Montrer à la salle », à l’ordinateur : un document à signer',
        ...aDesDocuments,
        ecrans: ['ordi'],
        geste: async (page) => {
          await page.locator('[data-onglet="suivi"]').click({ timeout: 5000 });
          await page.locator('[data-geste="document"]', { hasText: 'Règlement' }).first().click({ timeout: 5000 });
          await clique('montrer')(page);
        },
      },
    ],
  };
}
const CAS = {
  secours: laPhraseDeSecours,
  relier: relierUnAppareil,
  salle: laSalle,
  presences: async () => {
    const chezAwa = await laClasseADesFeuilles();
    return {
      titre: 'Les feuilles de présence, chez le formateur',
      etats: [
        { nom: 'L’appel clos', geste: (page) => page.getByText('déposée au registre public').waitFor({ timeout: 10_000 }) },
        { nom: '« Présences »', geste: auxPresences },
        {
          nom: 'Le mois d’avant',
          neuf: true,
          geste: async (page) => {
            await auxPresences(page);
            await page.locator('#mois-avant').click({ timeout: 5000 });
            await page.getByText('12 feuilles').waitFor({ timeout: 10_000 });
          },
        },
        { nom: 'Une demi-journée', neuf: true, geste: laFeuilleDu('2026-11-17 matin') },
        { nom: 'Ce qui prouve une présence', neuf: true, geste: laFeuilleDu('2026-11-17 matin', 'Léa Martin') },
        {
          nom: '« Corriger »',
          neuf: true,
          geste: laFeuilleDu('2026-11-17 matin', 'Léa Martin', async (page) => {
            await page.locator('[data-geste="corrigerLaFeuille"]').click({ timeout: 5000 });
            await page.fill('#depart', '9 h 10');
            await page.fill('#motif', 'rendez-vous à la mairie');
          }),
        },
        { nom: 'Une feuille corrigée', neuf: true, geste: laFeuilleDu('2026-11-16 matin', 'Ilyes Mansouri') },
      ].map((etat) => ({ ...chezAwa, ...etat })),
    };
  },
  depart: async () => {
    const classe = laClasseDes24();
    const chezAwa = (c) => awaTientLaClasse(OUVERTURE, gardeDe(appelDes24(c, classe, { date: '2026-11-17', demi: 'matin', ouvert: OUVERTURE, manquent: (i) => i > 19, retard: true })), { membres: classe.membres });
    const gestesDe = (qui) => (page) => page.locator('.rangee', { hasText: qui }).first().click({ timeout: 5000 });
    return {
      titre: 'La liste de l’appel, chez le formateur',
      etats: [
        { nom: 'La liste de l’appel' },
        { nom: 'Une personne qui a signé', neuf: true, geste: gestesDe('Léa Martin') },
        {
          nom: 'Son départ noté',
          neuf: true,
          geste: async (page) => {
            await gestesDe('Léa Martin')(page);
            await page.locator('[data-geste="depart"]').click({ timeout: 5000 });
            await page.getByText('départ noté à').evaluate((e) => e.scrollIntoView({ block: 'center' }));
          },
        },
      ].map((etat) => ({ qui: 'awa', relais: relaisVide, heure: OUVERTURE + 10 * 60_000, stockage: chezAwa(coeur), avant: { stockage: chezAwa(coeurDAvant) }, ...etat })),
    };
  },
  identite: async () => {
    const classe = laClasseDes24();
    const responsables = [['Awa', 'Diallo', 'formateur', awa.cle(), awa.boite()], ['Julien', 'Morel', 'formateur', julien.cle(), julien.boite()]].map((r) => r.join('\t')).join('\n');
    const quiLaDemande = coeur.signer_porte(code, 'BTS SIO 2', 'Centre Exemple', '9:00-12:30', '13:30-17:00', ['identite-a-verifier'], responsables, awa, OUVERTURE - 1000_000);
    const verifiee = ({ prenom, nom, a }, quand) => ({ cle: a.cle(), prenom, nom, par: awa.cle(), quand, texte: awa.verifier_identite(code, a.montrer_son_telephone(code, quand), prenom, nom, quand) });
    // Lundi, Awa a vu les treize premiers. Léa est la suivante.
    const identites = classe.eux.slice(0, 13).map((qui) => verifiee(qui, LUNDI));
    const maintenant = OUVERTURE + 10 * 60_000;
    const chezAwa = (c, enPlus) => awaTientLaClasse(OUVERTURE, gardeDe(appelDes24(c, classe, { date: '2026-11-17', demi: 'matin', ouvert: OUVERTURE, manquent: (i) => i > 19 })), { membres: classe.membres, ...enPlus });
    const chezLea = (enPlus) => ({ ...leaASigne, classes: [{ code, role: 'apprenant', fil, acceptation: classe.membres[13], ...enPlus }] });
    const qrDeLea = await photoDuDessin(navigateur, coeur.svg_du_qr(lea.montrer_son_telephone(code, maintenant)));
    const surLeNom = (page) => page.locator('.rangee', { hasText: 'Léa Martin' }).first().click({ timeout: 5000 });
    const aLIdentite = async (page) => {
      await surLeNom(page);
      await page.locator('[data-geste="verifierIdentite"]').first().click({ timeout: 5000 });
      await page.locator('.viseur video').waitFor({ timeout: 5000 });
    };
    const jusquA = (qui) => (page) => page.locator('.rangee', { hasText: qui }).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
    const auMoi = (page) => page.locator('[data-geste="moi"]').click({ timeout: 5000 });
    const awaTientLAppel = { qui: 'awa', filme: true, stockage: chezAwa(coeur, { porte: quiLaDemande, identites }), avant: { stockage: chezAwa(coeurDAvant, { porte: porteAvecJulien }) } };
    const leaALaClasse = { stockage: chezLea({ porte: quiLaDemande }), avant: { stockage: chezLea({ porte: porteAvecJulien }) } };
    return {
      titre: 'L’identité des apprenants, vérifiée face à face',
      etats: [
        { nom: '« Réglages », chez le chef', ...awaTientLAppel, geste: puis('reglages') },
        { nom: 'La liste de l’appel', ...awaTientLAppel, geste: jusquA('Louis Meyer') },
        { nom: '« Identité », chez le formateur', neuf: true, ...awaTientLAppel, geste: aLIdentite },
        {
          nom: 'Le téléphone de Léa vient d’être lu',
          neuf: true,
          ...awaTientLAppel,
          geste: async (page) => {
            await aLIdentite(page);
            await filmer(page, qrDeLea);
            await page.locator('#annuler').waitFor({ timeout: 10_000 });
            await filmer(page);
          },
        },
        { nom: '« Membres »', ...awaTientLAppel, geste: async (page) => {
          await ouvrirMembres(page);
          await jusquA('Jade Lambert')(page);
        } },
        { nom: '« Moi », chez Léa', ...leaALaClasse, geste: auMoi },
        { nom: '« Moi », une fois vérifiée', ...leaALaClasse, stockage: chezLea({ porte: quiLaDemande, identites: [verifiee(classe.eux[13], maintenant - 60_000)] }), geste: auMoi },
      ].map((etat) => ({ relais: relaisVide, heure: maintenant, ...etat })),
    };
  },
  pannes: () => {
    // Ce qu'écrirait une version plus récente : un format que celle-ci ne connaît pas.
    const plusRecent = (texte) => texte.replace(/·v\d+/, '·v99');
    const sansWebAssembly = () => delete window.WebAssembly;
    const rienNeSeGarde = () => {
      const vrai = window.localStorage;
      const refuser = () => {
        throw new DOMException('Access is denied for this document.', 'SecurityError');
      };
      // L'adresse du relais vient d'ici : l'app ne doit joindre que lui.
      const lire = (cle) => (/_(relais|registre)$/.test(cle) ? vrai.getItem(cle) : refuser());
      Object.defineProperty(window, 'localStorage', { value: { getItem: lire, setItem: refuser, removeItem: refuser } });
    };
    // La base du navigateur refuse d'écrire, comme sur un appareil plein.
    const plein = (page) =>
      page.evaluate(() => {
        const { transaction } = IDBDatabase.prototype;
        IDBDatabase.prototype.transaction = function (...demande) {
          const t = transaction.apply(this, demande);
          if (demande[1] === 'readwrite') {
            Object.defineProperty(t, 'error', { value: new DOMException('', 'QuotaExceededError') });
            t.commit = () => t.abort();
          }
          return t;
        };
      });
    const deuxClasses = [{ code, role: 'apprenant', porte, fil, acceptation }, { code: code1, role: 'apprenant', porte: plusRecent(porte1), fil: fil1, acceptation: acceptation1 }];
    const mesClasses = (page) => page.locator('[data-geste="mesClasses"]').click({ timeout: 5000 });
    return {
      titre: 'Quand l’app ne peut pas s’ouvrir, ou rien garder',
      etats: [
        { nom: 'Un navigateur trop ancien, ou bloqué', avantLApp: sansWebAssembly },
        { nom: 'Des clés que l’app ne relit pas', stockage: { cles: 'abîmées' } },
        { nom: 'Une classe que l’app ne relit pas, parmi deux', stockage: { classes: deuxClasses }, geste: mesClasses },
        {
          nom: 'Cette classe',
          neuf: true,
          stockage: { classes: deuxClasses },
          geste: async (page) => {
            await mesClasses(page);
            await page.locator('.rangee', { hasText: 'ne s’ouvre pas' }).click({ timeout: 5000 });
          },
        },
        { nom: 'Un navigateur qui ne garde rien', qui: 'nouveau', stockage: {}, avantLApp: rienNeSeGarde },
        {
          nom: 'Plus de place sur l’appareil',
          qui: 'awa',
          stockage: awaTientLaClasse(OUVERTURE),
          geste: async (page) => {
            await plein(page);
            // À l'ordinateur, la classe est déjà ouverte à côté du cours, sur « Suivi ».
            await page.locator('[data-geste="classe"], [data-onglet="fil"]').first().click({ timeout: 5000 });
            await page.fill('#annonce', 'Demain, le cours commence à 10 h.');
            await page.click('[data-geste="publier"]');
          },
        },
        {
          nom: 'À l’ordinateur, quand l’appel ouvert au téléphone vient d’une version plus récente',
          qui: 'awa',
          stockage: { ...awaTientLaClasse(OUVERTURE), appareils: { moi: 'ordi', relie: OUVERTURE, servi: true, responsable: true, autres: [{ id: 'tel', sorte: 'telephone', navigateur: 'Chrome sur Android', depuis: OUVERTURE }] } },
          geste: () =>
            deposer(relaisVide, coeur.etiquette_du_fil(awa.fil()), coeur.chiffrer_pour_le_fil(awa.fil(), JSON.stringify({ v: 1, de: 'tel', quand: OUVERTURE, t: 'appel', code, journal: plusRecent(appelOuvert.journal), secret: appelOuvert.secret }))),
          avant: {
            ancre: '&ecran=salle',
            stockage: { cles: awa.secrets(), 'classes-de-la-salle': { [code]: { code, role: 'chef', porte, membres: [acceptation] } } },
            geste: () => deposer(relaisVide, coeur.etiquette_de_boite(awa.boite()), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'appel', code, journal: plusRecent(appelOuvert.journal), secret: appelOuvert.secret }))),
          },
        },
      ].map((etat) => ({ relais: relaisVide, heure: OUVERTURE + 60_000, ...etat })),
    };
  },
  documents: async () => {
    const { lea: chezLea } = await laClasseSigne();
    return {
      titre: 'Les documents à signer, chez l’apprenant',
      etats: [
        { nom: 'L’écran du jour, deux documents à signer' },
        { nom: 'Lire', geste: lire },
        { nom: 'Signer', geste: dessiner },
        { nom: '« Mes documents »', geste: (page) => page.locator('[data-geste="documents"]').click({ timeout: 5000 }) },
      ].map((etat) => ({ ...chezLea, ...etat })),
    };
  },
  'suivi-des-documents': async () => {
    const { awa: chezAwa } = await laClasseSigne();
    const convention = await enPdf(CHARTE.replace('Charte informatique', 'Convention de formation'));
    return {
      titre: 'Les documents, chez le formateur',
      etats: [
        { nom: '« À suivre »' },
        { nom: '« Suivi »', geste: auSuivi },
        {
          nom: 'Envoyer un document à signer',
          geste: async (page) => {
            await auSuivi(page);
            await choisirUnFichier(page, '[data-geste="documentASigner"]', 'convention-de-formation.pdf', convention);
            await page.locator('.touche[data-geste="partir"]:not(.attend)').waitFor({ timeout: 10_000 });
          },
        },
        {
          nom: 'Un document, et ceux qui n’ont pas répondu',
          geste: async (page) => {
            await auSuivi(page);
            await page.locator('[data-geste="document"]', { hasText: 'Règlement intérieur' }).click({ timeout: 5000 });
          },
        },
      ].map((etat) => ({ ...chezAwa, ...etat })),
    };
  },
  demandes: async () => {
    const chez = await laClasseRepond();
    const attestation = await enPdf('<h1>Attestation d’assurance</h1>');
    const ouvrirLAttestation = (page) => page.locator('[data-geste="ouvrirDemande"]', { hasText: 'Attestation' }).first().click({ timeout: 5000 });
    const repondre = async (page) => {
      await ouvrirLAttestation(page);
      await choisirUnFichier(page, '[data-geste="joindre"]', 'attestation-rc.pdf', attestation);
      await page.locator('.fichier', { hasText: 'attestation-rc.pdf' }).waitFor({ timeout: 5000 });
    };
    return {
      titre: 'Les demandes',
      etats: [
        { nom: '« À suivre », chez le formateur', ...chez.awa },
        { nom: '« Suivi »', neuf: true, ...chez.awa, geste: auSuivi },
        {
          nom: '« Nouvelle demande »',
          neuf: true,
          ...chez.awa,
          geste: async (page) => {
            await auSuivi(page);
            await page.locator('[data-geste="nouvelleDemande"]').click({ timeout: 5000 });
            await page.fill('#titre', 'Photo pour ta carte');
            await page.fill('#precision', 'De face, sur un fond clair.');
          },
        },
        {
          nom: 'Une demande, et ce que chacun a répondu',
          neuf: true,
          ...chez.awa,
          geste: async (page) => {
            await auSuivi(page);
            await page.locator('.rangee', { hasText: 'Attestation' }).first().click({ timeout: 5000 });
            await page.locator('.rangee', { hasText: 'Yanis Haddad' }).click({ timeout: 5000 });
          },
        },
        { nom: 'L’écran du jour, chez l’apprenant', ...chez.lea },
        { nom: '« Demande », chez l’apprenant', neuf: true, ...chez.lea, geste: repondre },
        {
          nom: '« Mes documents », la réponse envoyée',
          neuf: true,
          ...chez.lea,
          geste: async (page) => {
            await repondre(page);
            await page.locator('.touche[data-geste="envoyer"]').click({ timeout: 5000 });
            await page.locator('[data-geste="documents"]').click({ timeout: 5000 });
          },
        },
      ],
    };
  },
  documentation: async () => {
    const chez = await laClasseRepond();
    const suite = await enPdf(COURS.replace('Chapitre 5. Le routage', 'Chapitre 6. Le pare-feu'));
    const aLaDocumentation = async (page) => {
      await page.locator('[data-geste="classe"]').click({ timeout: 5000 });
      await page.locator('.rangee', { hasText: 'Documentation' }).click({ timeout: 5000 });
    };
    return {
      titre: 'La documentation de la classe',
      etats: [
        { nom: '« Classe », chez le formateur', ...chez.awa, geste: (page) => page.locator('[data-geste="classe"]').click({ timeout: 5000 }) },
        { nom: '« Documentation », chez le formateur', neuf: true, ...chez.awa, geste: aLOnglet('documentation') },
        {
          nom: '« Support »',
          neuf: true,
          ...chez.awa,
          geste: async (page) => {
            await aLOnglet('documentation')(page);
            await page.locator('[data-geste="deposer"]').click({ timeout: 5000 });
            await choisirUnFichier(page, '[data-geste="joindre"]', 'chapitre-6-le-pare-feu.pdf', suite);
            await page.locator('.touche[data-geste="partir"]:not(.attend)').waitFor({ timeout: 5000 });
          },
        },
        { nom: '« Classe », chez l’apprenant', ...chez.lea, geste: (page) => page.locator('[data-geste="classe"]').click({ timeout: 5000 }) },
        { nom: '« Documentation », chez l’apprenant', neuf: true, ...chez.lea, geste: aLaDocumentation },
        {
          nom: 'Un support, ouvert dans l’app',
          neuf: true,
          ...chez.lea,
          geste: async (page) => {
            await aLaDocumentation(page);
            await page.locator('.rangee', { hasText: 'Le routage' }).click({ timeout: 5000 });
            await page.locator('#feuilles > *').first().waitFor();
          },
        },
      ],
    };
  },
  joindre: async () => {
    const planning = await enPdf(PLANNING);
    const fichier = coeur.nouveau_fichier('planning.pdf', 'application/pdf', planning);
    const texte = 'La semaine prochaine change : le planning est joint. Les salles sont sur https://centre.exemple.fr/salles.';
    const relais = await relaisAvec(awa.publier_annonce(fil, coeur.nouvel_identifiant(), LUNDI, texte, LUNDI, LUNDI, fichier));
    await confier(relais, fichier, planning);
    return {
      titre: 'Un fichier ou un lien dans une annonce',
      etats: [
        {
          nom: 'Le fil, chez le formateur',
          qui: 'awa',
          stockage: awaTientLaClasse(JEUDI),
          geste: async (page) => {
            await page.locator('[data-geste="classe"]').click({ timeout: 5000 });
            await page.fill('#annonce', 'Vendredi, réunion avec les tuteurs : le programme est joint.');
            await choisirUnFichier(page, '[data-geste="joindre"]', 'programme.pdf', planning);
          },
        },
        { nom: '« À lire », chez l’apprenant' },
        {
          nom: 'Le PDF, ouvert dans l’app',
          geste: async (page) => {
            await page.locator('[data-geste="ouvrirLeJoint"]').click({ timeout: 5000 });
            await page.locator('#feuilles > *').first().waitFor();
          },
        },
      ].map((etat) => ({ relais, heure: JEUDI, ...etat })),
    };
  },
  reserver: async () => {
    const reserves = await laClasseSigne({ usage: 'a-signer-pour-le-centre', reglages: ['documents-au-centre'] });
    return {
      titre: 'Les documents à signer, réservés au centre',
      etats: [
        { nom: '« Réglages », chez le chef', ...reserves.awa, geste: puis('reglages') },
        { nom: '« Suivi » chez Awa, formateur et chef', ...reserves.awa, geste: auSuivi },
        { nom: '« Suivi » chez Sandrine, du centre', ...reserves.sandrine, geste: auSuivi },
      ],
    };
  },
  fenetres: async () => {
    const classe = laClasseDes24();
    const enAppel = (c) => awaTientLaClasse(OUVERTURE, gardeDe(appelDes24(c, classe, { date: '2026-11-17', demi: 'matin', ouvert: OUVERTURE, manquent: (i) => i > 19, retard: true })), { membres: classe.membres });
    const { awa: aDesDocuments } = await laClasseSigne();
    const aDesFeuilles = await laClasseADesFeuilles();
    // À côté du cours, la classe est déjà ouverte.
    const surLOnglet = (onglet) => async (page) => {
      if (!(await page.locator('.onglets').count())) await page.locator('[data-geste="classe"]').click({ timeout: 5000 });
      await page.locator(`[data-onglet="${onglet}"]`).click({ timeout: 5000 });
    };
    return {
      titre: 'Le formateur, à la tablette et à l’ordinateur',
      ecrans: ['tablette', 'ordi'],
      etats: [
        { nom: 'Pendant l’appel', qui: 'awa', relais: relaisVide, heure: OUVERTURE + 10 * 60_000, stockage: enAppel(coeur), avant: { stockage: enAppel(coeurDAvant) } },
        { nom: '« Suivi »', ...aDesDocuments, geste: surLOnglet('suivi') },
        {
          nom: '« Présences »',
          ...aDesFeuilles,
          geste: async (page) => {
            await surLOnglet('presences')(page);
            await page.getByText('11 feuilles').waitFor({ timeout: 30_000 });
          },
        },
      ],
    };
  },
  bureau: async () => {
    const chezSandrine = await leCentre();
    // Avant, il n'y avait ni bureau, ni feuilles gardées : rien à attendre.
    const toutEstLa = async (page) => {
      if (await page.getByText('À compléter').count()) await page.getByText('11 feuilles sur 11').waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {});
    };
    const choisir = async (page, nom) => {
      const [colonne, classes] = [page.locator('.cote .rangee', { hasText: nom }), page.locator('[data-geste="mesCours"]')];
      if (await colonne.count()) return colonne.click();
      if (await classes.count()) await classes.first().click();
      await page.locator('main .rangee', { hasText: nom }).click({ timeout: 5000 });
    };
    return {
      titre: 'Le centre, qui suit quatre classes',
      ecrans: ['tel', 'tablette', 'ordi'],
      etats: [
        { nom: 'L’app s’ouvre', geste: toutEstLa },
        {
          nom: 'Une classe',
          geste: async (page) => {
            await toutEstLa(page);
            await choisir(page, 'BTS SIO 2');
            if (!(await page.locator('.onglets').count())) await page.locator('[data-geste="classe"]').click({ timeout: 5000 });
            await page.locator('[data-onglet="presences"]').click({ timeout: 5000 });
          },
        },
        {
          nom: 'Un nom cherché, puis la page de cet apprenant',
          neuf: true,
          geste: async (page) => {
            await toutEstLa(page);
            if (!(await page.locator('[data-geste="chercher"]').count())) await page.locator('[data-geste="mesCours"]').click();
            await page.locator('[data-geste="chercher"]').first().click({ timeout: 5000 });
            await page.fill('#nom-cherche', 'karim bénali');
            await page.locator('[data-geste="quelquUn"]').first().click({ timeout: 5000 });
          },
        },
      ].map((etat) => ({ ...chezSandrine, ...etat })),
    };
  },
  'sans-classe': {
    titre: 'Le premier écran, sans classe',
    etats: [
      { nom: 'Le site ouvert sans lien' },
      { nom: 'Viser le QR (la caméra filme un mur gris)', camera: true, geste: (page) => page.locator('[data-geste="viser"]').click({ timeout: 2000 }) },
      {
        nom: '« Créer une classe »',
        geste: async (page) => {
          await page.locator('[data-geste="creer"]').click({ timeout: 2000 });
          await page.locator('#classe').waitFor({ timeout: 5000 });
        },
      },
    ].map((etat) => ({ qui: 'nadia', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: {}, ...etat })),
  },
  jour: {
    titre: 'L’écran du jour de l’apprenant',
    etats: [
      { nom: 'Avant l’appel', relais: relaisVide, heure: OUVERTURE - 6 * 60_000 },
      { nom: 'L’appel est ouvert', relais: relaisOuvert, heure: OUVERTURE + 4 * 60_000 },
      { nom: 'L’appel clos sans sa présence', relais: relaisClos, heure: CLOTURE + 3 * 60_000 },
    ],
  },
  absences: {
    titre: 'Les absences, chez l’apprenant',
    etats: [
      { nom: 'L’appel clos sans sa présence', relais: relaisClos, heure: CLOTURE + 3 * 60_000 },
      { nom: '« Mes présences »', relais: relaisClos, heure: CLOTURE + 3 * 60_000, geste: (page) => page.locator('[data-geste="presences"]').click({ timeout: 5000 }) },
      {
        nom: 'Justifier une absence',
        relais: relaisClos,
        heure: CLOTURE + 3 * 60_000,
        geste: async (page) => {
          await page.locator('.touche[data-geste="justifier"]').click({ timeout: 5000 });
          await page.check('input[value="transport"]');
        },
      },
    ],
  },
  signer: {
    titre: 'L’écran « Signer »',
    etats: [
      { nom: 'Avec la caméra (elle filme un mur gris)', relais: relaisOuvert, heure: OUVERTURE + 4 * 60_000, camera: true, geste: signer },
      { nom: 'Sans caméra', relais: relaisOuvert, heure: OUVERTURE + 4 * 60_000, geste: signer },
    ],
  },
  semaine: {
    titre: 'L’écran du jour de l’apprenant, sa semaine',
    etats: [
      { nom: 'L’appel clos, sa présence reçue, le prochain cours lundi', relais: relaisProchain, heure: CLOTURE + 3 * 60_000, stockage: leaASigne },
      { nom: 'Jeudi, en entreprise', relais: relaisProchain, heure: JEUDI, stockage: leaASigne },
    ],
  },
  redemande: {
    titre: 'L’écran d’accueil, redemandé avant plus de sept jours sans cours',
    etats: [{ nom: 'Jeudi, sur iPhone, le prochain cours le lundi 30', relais: relaisLoin, heure: JEUDI, stockage: leaASigne, iphone: true }],
  },
  membres: {
    titre: '« Membres », chez le chef, avec un adjoint',
    etats: [
      { nom: 'Awa est chef, Julien adjoint', qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: awaTientLaClasse(OUVERTURE, undefined, { porte: porteAvecJulien }), geste: ouvrirMembres },
      {
        nom: 'Julien a corrigé son nom',
        qui: 'awa',
        relais: relaisVide,
        heure: OUVERTURE - 6 * 60_000,
        stockage: awaTientLaClasse(OUVERTURE, undefined, { porte: porteAvecJulien, noms: [julienCorrige] }),
        geste: ouvrirMembres,
      },
    ],
  },
  'moi-formateur': {
    titre: '« Moi », chez le formateur',
    etats: [
      { nom: 'Moi', qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: awaTientLaClasse(OUVERTURE), geste: (page) => page.locator('[data-geste="moi"]').click({ timeout: 5000 }) },
      {
        nom: 'Corriger son nom',
        qui: 'awa',
        relais: relaisVide,
        heure: OUVERTURE - 6 * 60_000,
        stockage: awaTientLaClasse(OUVERTURE),
        geste: async (page) => {
          await page.locator('[data-geste="moi"]').click({ timeout: 5000 });
          await page.locator('[data-geste="corrigerNom"]').click({ timeout: 5000 });
        },
      },
    ],
  },
  adjoint: {
    titre: 'La fenêtre « Adjoint »',
    etats: [{ nom: 'Nommer un adjoint', qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: awaTientLaClasse(OUVERTURE, undefined, { porte: porteAvecJulien }), geste: puis('nommer') }],
  },
  passer: {
    titre: 'La fenêtre « Passer la main »',
    etats: [{ nom: 'Passer la main à Julien', qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: awaTientLaClasse(OUVERTURE, undefined, { porte: porteAvecJulien }), geste: puis('passer') }],
  },
  moi: {
    titre: '« Moi », chez l’apprenant',
    etats: [
      { nom: 'Moi', relais: relaisProchain, heure: CLOTURE + 3 * 60_000, stockage: leaASigne, geste: (page) => page.locator('[data-geste="moi"]').click({ timeout: 5000 }) },
      {
        nom: 'Corriger son nom',
        relais: relaisProchain,
        heure: CLOTURE + 3 * 60_000,
        stockage: leaASigne,
        geste: async (page) => {
          await page.locator('[data-geste="moi"]').click({ timeout: 5000 });
          await page.locator('[data-geste="corrigerNom"]').click({ timeout: 5000 });
        },
      },
    ],
  },
  reglages: {
    titre: 'Les réglages du chef',
    etats: [
      { nom: 'Réglages', qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: awaTientLaClasse(OUVERTURE, undefined, { porte: porteAvecJulien }), geste: puis('reglages') },
      {
        nom: 'Les horaires',
        qui: 'awa',
        relais: relaisVide,
        heure: OUVERTURE - 6 * 60_000,
        stockage: awaTientLaClasse(OUVERTURE, undefined, { porte: porteAvecJulien }),
        geste: async (page) => {
          await puis('reglages')(page);
          await page.locator('[data-geste="horaires"]').click({ timeout: 5000 });
        },
      },
    ],
  },
  'mes-cours': {
    titre: '« Mes cours », chez le formateur',
    etats: [
      { nom: 'Trois classes, un appel ouvert en BTS SIO 1', qui: 'awa', relais: relaisVide, heure: JEUDI, stockage: awaTientTroisClasses, geste: (page) => page.locator('[data-geste="mesCours"]').click({ timeout: 5000 }) },
      {
        nom: '« Créer une classe », depuis « Mes cours »',
        qui: 'awa',
        relais: relaisVide,
        heure: JEUDI,
        stockage: awaTientTroisClasses,
        geste: async (page) => {
          await page.locator('[data-geste="mesCours"]').click({ timeout: 5000 });
          await page.locator('[data-geste="creer"]').click({ timeout: 5000 });
        },
      },
    ],
  },
  'deux-classes': {
    titre: 'L’apprenant dans deux classes',
    etats: [
      { nom: 'Jeudi, BTS SIO 2 en entreprise', relais: relaisProchain, heure: JEUDI, stockage: leaDansDeuxClasses },
      { nom: '« Mes classes »', relais: relaisProchain, heure: JEUDI, stockage: leaDansDeuxClasses, geste: (page) => page.locator('[data-geste="mesClasses"]').click({ timeout: 5000 }) },
      { nom: 'Un appel ouvert en BTS SIO 1', relais: relaisAutreClasse, heure: JEUDI, stockage: leaDansDeuxClasses },
    ],
  },
  classe: {
    titre: 'Les annonces, chez l’apprenant',
    etats: [
      { nom: '« À lire », sur l’écran du jour', relais: relaisProchain, heure: CLOTURE + 3 * 60_000, voix: true, stockage: { ...leaASigne, classes: [{ code, role: 'apprenant', porte, fil, acceptation, annoncesDeLaClasse: [annonceDAwa] }] } },
      {
        nom: '« Classe »',
        relais: relaisProchain,
        heure: CLOTURE + 3 * 60_000,
        voix: true,
        stockage: { ...leaASigne, classes: [{ code, role: 'apprenant', porte, fil, acceptation, annoncesDeLaClasse: [annonceDAwa] }] },
        geste: (page) => page.locator('[data-geste="classe"]').click({ timeout: 5000 }),
      },
    ],
  },
  fil: {
    titre: '« Classe », chez le formateur',
    etats: [
      {
        nom: 'Le fil',
        qui: 'awa',
        relais: relaisVide,
        heure: OUVERTURE - 6 * 60_000,
        stockage: awaTientLaClasse(OUVERTURE, undefined, { annoncesDeLaClasse: [annonceDAwa] }),
        geste: (page) => page.locator('[data-geste="classe"]').click({ timeout: 5000 }),
      },
      { nom: 'L’onglet « Membres »', qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: awaTientLaClasse(OUVERTURE, undefined, { annoncesDeLaClasse: [annonceDAwa] }), geste: ouvrirMembres },
    ],
  },
  messages: {
    titre: 'Les messages, chez l’apprenant',
    etats: [
      { nom: '« À lire » : un message d’Awa', relais: relaisProchain, heure: MARDI_APRES_MIDI, voix: true, stockage: leaAUnMessage },
      { nom: '« Messages »', relais: relaisProchain, heure: MARDI_APRES_MIDI, stockage: leaAUnMessage, geste: (page) => page.locator('[data-geste="messages"]').click({ timeout: 5000 }) },
      {
        nom: 'La conversation',
        relais: relaisProchain,
        heure: MARDI_APRES_MIDI,
        stockage: leaAUnMessage,
        geste: async (page) => {
          await page.locator('[data-geste="messages"]').click({ timeout: 5000 });
          await page.locator('[data-geste="conversation"]').first().click({ timeout: 5000 });
          await page.fill('#message', 'Oui, je l’envoie ce soir.');
        },
      },
      {
        nom: 'Le soir, à 21 h 14',
        relais: relaisProchain,
        heure: MARDI_SOIR,
        stockage: leaAUnMessage,
        geste: async (page) => {
          await page.locator('[data-geste="messages"]').click({ timeout: 5000 });
          await page.locator('[data-geste="conversation"]').first().click({ timeout: 5000 });
          await page.fill('#message', 'Bonsoir, mon train de demain est supprimé. J’arriverai vers 9 h 30.');
        },
      },
    ],
  },
  'messages-formateur': {
    titre: 'Les messages, chez le formateur',
    etats: [
      { nom: '« À suivre » : Léa a écrit', qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, stockage: awaTientLaClasse(OUVERTURE, undefined, { messages: [messageDeLea] }) },
      {
        nom: '« Messages »',
        qui: 'awa',
        relais: relaisVide,
        heure: OUVERTURE - 6 * 60_000,
        stockage: awaTientLaClasse(OUVERTURE, undefined, { messages: [messageDeLea] }),
        geste: (page) => page.locator('[data-geste="messages"]').click({ timeout: 5000 }),
      },
      {
        nom: 'La conversation',
        qui: 'awa',
        relais: relaisVide,
        heure: OUVERTURE - 6 * 60_000,
        stockage: awaTientLaClasse(OUVERTURE, undefined, { messages: [messageDeLea] }),
        geste: async (page) => {
          await page.locator('[data-geste="messages"]').click({ timeout: 5000 });
          await page.locator('[data-geste="ecrire"]').first().click({ timeout: 5000 });
          await page.fill('#message', 'Oui, lundi. Envoie-la dans la demande « Convention de stage » : elle arrive aussi au centre.');
        },
      },
    ],
  },
  'sa-semaine': {
    titre: '« Sa semaine », chez le formateur',
    etats: [
      {
        nom: 'La conversation avec Léa, jeudi',
        qui: 'awa',
        relais: relaisVide,
        heure: JEUDI,
        stockage: awaTientLaClasse(JEUDI, undefined, { messages: [messageDeLea], feuilles: feuillesDeMardi }),
        geste: ouvrirLaConversation,
      },
    ],
  },
  justificatif: {
    titre: 'Le justificatif, chez l’apprenant',
    etats: [
      { nom: '« Absence », la photo jointe, pour les deux absences', relais: relaisVide, heure: JEUDI, stockage: leaEstAbsente(), geste: joindreLaPhoto },
      { nom: '« Mes présences », le justificatif reçu', relais: relaisVide, heure: JEUDI, stockage: leaAJustifie({ parti: JEUDI - 3500_000, recu: true }), geste: (page) => page.locator('[data-geste="presences"]').click({ timeout: 5000 }) },
      { nom: 'Huit jours plus tard, personne ne l’a reçu', relais: relaisVide, heure: JEUDI + 8 * 86_400_000, stockage: leaAJustifie({ parti: JEUDI - 3500_000 }) },
    ],
  },
  'ses-presences': {
    titre: '« Ses présences » et « Justificatif », chez le formateur',
    etats: [
      { nom: 'La conversation avec Léa', geste: ouvrirLaConversation },
      {
        nom: '« Ses présences »',
        geste: async (page) => {
          await ouvrirLaConversation(page);
          await page.locator('[data-geste="sesPresences"]').click({ timeout: 5000 });
        },
      },
      {
        nom: '« Justificatif »',
        geste: async (page) => {
          await ouvrirLaConversation(page);
          await page.locator('[data-geste="sesPresences"]').click({ timeout: 5000 });
          await page.locator('[data-geste="voir"]').first().click({ timeout: 5000 });
        },
      },
    ].map((etat) => ({ qui: 'awa', relais: relaisJustificatif, heure: JEUDI, stockage: awaTientLaClasse(JEUDI, undefined, { messages: [messageDeLea], feuilles: feuillesDeMardi }), ...etat })),
  },
  tuteurs: {
    titre: 'Les tuteurs, chez le formateur',
    etats: [
      { nom: '« Membres »', stockage: awaTientLaClasse(OUVERTURE, undefined, tuteurDeLea), geste: ouvrirMembres },
      { nom: 'Inviter un tuteur', stockage: awaTientLaClasse(OUVERTURE), geste: leTuteurDe((page) => page.fill('#mail', 'm.garnier@garage-exemple.fr')) },
      { nom: 'Un tuteur, et son partage', stockage: awaTientLaClasse(OUVERTURE, undefined, tuteurDeLea), geste: leTuteurDe() },
      { nom: 'L’appel clos, « Prévenir l’entreprise »', heure: CLOTURE + 40_000, stockage: awaTientLaClasse(CLOTURE, appelClos, { ...tuteurDeLea, cours: ['2026-11-17 matin'], prochain: { date: '2026-11-23', demi: 'matin', quand: CLOTURE } }) },
      {
        nom: '« Ses présences »',
        heure: JEUDI,
        stockage: awaTientLaClasse(JEUDI, undefined, { ...tuteurDeLea, messages: [messageDeLea], feuilles: feuillesDeMardi, mailsPrepares: [{ cle: lea.cle(), date: '2026-11-17', demi: 'apres-midi', par: awa.cle(), quand: JEUDI - 600_000 }] }),
        geste: async (page) => {
          await ouvrirLaConversation(page);
          await page.locator('[data-geste="sesPresences"]').click({ timeout: 5000 });
        },
      },
    ].map((etat) => ({ qui: 'awa', relais: relaisVide, heure: OUVERTURE - 6 * 60_000, ...etat })),
  },
  tuteur: {
    titre: 'La page du tuteur',
    etats: [
      { nom: 'Une absence cette semaine', ancre: `#t=${lienDe('lea')}` },
      { nom: 'Deux apprentis', ancre: `#t=${lienDe('karim')}.${lienDe('lea')}` },
      { nom: 'Le partage est arrêté', ancre: `#t=${lienDe('arrete')}` },
    ].map((etat) => ({ qui: 'tuteur', relais: relaisTuteur, heure: JEUDI, stockage: {}, ...etat })),
  },
  suivi: {
    titre: 'L’apprenant qu’un tuteur suit',
    etats: [
      { nom: '« Mes présences »', geste: (page) => page.locator('[data-geste="presences"]').click({ timeout: 5000 }) },
      {
        nom: '« Absence »',
        geste: async (page) => {
          await page.locator('[data-geste="presences"]').click({ timeout: 5000 });
          await page.locator('[data-date="2026-11-17"]').first().click({ timeout: 5000 });
        },
      },
    ].map((etat) => ({ relais: relaisVide, heure: JEUDI, stockage: leaEstAbsente({ tuteur: { suit: true, quand: LUNDI } }), ...etat })),
  },
  lire: {
    titre: '« Lire son QR », chez le formateur',
    etats: [
      { nom: 'Avec la caméra (elle filme un mur gris)', qui: 'awa', relais: relaisVide, heure: OUVERTURE + 4 * 60_000, camera: true, stockage: awaTientLaClasse(OUVERTURE, appelOuvert), geste: lireSonQr },
    ],
  },
  prochain: {
    titre: 'Le formateur après la clôture, et le prochain cours',
    etats: [
      { nom: 'Clos et signé', qui: 'awa', relais: relaisVide, heure: CLOTURE + 40_000, stockage: awaTientLaClasse(CLOTURE, appelClos, { cours: ['2026-11-17 matin'], prochain: { date: '2026-11-23', demi: 'matin', quand: CLOTURE } }) },
      { nom: '« Changer »', qui: 'awa', relais: relaisVide, heure: CLOTURE + 40_000, stockage: awaTientLaClasse(CLOTURE, appelClos, { cours: ['2026-11-17 matin'], prochain: { date: '2026-11-23', demi: 'matin', quand: CLOTURE } }), geste: changerLeProchain },
    ],
  },
};
if (!CAS[cas]) throw new Error(`Cas inconnu : ${cas}. Cas connus : ${Object.keys(CAS).join(', ')}`);
const { titre: TITRE, etats: ETATS, ecrans = ['tel', 'ordi'] } = typeof CAS[cas] === 'function' ? await CAS[cas]() : CAS[cas];

const ECRANS = [
  ['tel', 'Téléphone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['tablette', 'Tablette', { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }],
  ['ordi', 'Ordinateur', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }],
].filter(([ecran]) => ecrans.includes(ecran));
const THEMES = [
  ['light', 'clair'],
  ['dark', 'sombre'],
];
const classe = { code, role: 'apprenant', porte, fil, acceptation };
async function photographier(etat, site, options, theme, fichier) {
  const nav = etat.camera ? navigateurCamera : navigateur;
  const contexte = await nav.newContext({
    ...options,
    colorScheme: theme,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    ...(etat.camera ? { permissions: ['camera'] } : {}),
    ...(etat.iphone ? { userAgent: IPHONE } : {}),
  });
  await contexte.clock.setSystemTime(new Date(etat.heure));
  if (etat.filme) await contexte.addInitScript(simulerUneCamera);
  // Une voix française de l'appareil, simulée : Chromium sans écran n'en a pas.
  if (etat.voix) {
    await contexte.addInitScript(() => {
      const voix = [{ name: 'Voix française', lang: 'fr-FR', localService: true, default: true, voiceURI: 'fr' }];
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => voix, speak: () => {}, cancel: () => {}, addEventListener: () => {}, removeEventListener: () => {} } });
    });
  }
  const qui = etat.qui ?? 'lea';
  const stockage = qui === 'lea' ? { cles: lea.secrets(), classes: [classe], 'accueil-propose': 1, ...etat.stockage } : etat.stockage;
  await contexte.addInitScript(
    ([qui, stockage, liste]) => {
      for (const [cle, valeur] of Object.entries(stockage)) if (valeur !== undefined) localStorage.setItem(`opl_proto_${qui}_${cle}`, JSON.stringify(valeur));
      localStorage.setItem(`opl_proto_${qui}_relais`, JSON.stringify(liste));
      // Rien ne part au vrai registre public.
      localStorage.setItem(`opl_proto_${qui}_registre`, JSON.stringify({ serveurs: [], suite: '' }));
    },
    [qui, stockage, { principaux: [etat.relais.url], secours: [] }],
  );
  if (etat.avantLApp) await contexte.addInitScript(etat.avantLApp);
  const page = await contexte.newPage();
  await page.goto(`${site.url}/index.html?appareil=${qui}${etat.ancre ?? ''}`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);
  await etat.geste?.(page).catch((e) => etat.apres && console.log(`Après, « ${etat.nom} » : le geste s'arrête en route. ${e.message.split('\n')[0]}`));
  await page.waitForTimeout(500);
  await page.screenshot({ path: fichier });
  await contexte.close();
}

const rangs = [];
for (const [n, etat] of ETATS.entries()) {
  for (const [version, libelle, site] of VERSIONS) {
    if (version === 'avant' && etat.neuf) continue;
    const sesEcrans = ECRANS.filter(([ecran]) => !etat.ecrans || etat.ecrans.includes(ecran));
    const images = await Promise.all(
      sesEcrans.flatMap(([ecran, nomEcran, options]) =>
        THEMES.map(async ([theme, nomTheme]) => {
          const fichier = join(SORTIE, `${n}-${version}-${ecran}-${theme}.png`);
          await photographier(version === 'avant' ? { ...etat, ...etat.avant } : { ...etat, apres: true }, site, options, theme, fichier);
          return [fichier, `${nomEcran}, ${nomTheme}`];
        }),
      ),
    );
    const colonnes = sesEcrans.map(([ecran]) => (ecran === 'tel' ? '195px 195px' : '1fr 1fr')).join(' ');
    rangs.push([`${etat.nom} · ${etat.neuf ? 'Nouveau' : libelle}`, images, colonnes]);
  }
}

const echappe = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const LARGEUR = ecrans.length > 2 ? 3200 : 1800;
const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><style>
  body { width: ${LARGEUR}px; margin: 0; padding: 32px; background: #fff; color: #1d242c; font-family: system-ui, sans-serif; }
  h1 { font-size: 26px; margin: 0 0 8px; } h2 { font-size: 18px; margin: 24px 0 10px; }
  .rang { display: grid; gap: 16px; align-items: start; }
  img { display: block; width: 100%; border: 1px solid #1d242c; } figure { margin: 0; } figcaption { font-size: 13px; margin-top: 6px; }
</style><h1>${echappe(TITRE)}, avant et après</h1>${rangs
  .map(([titre, images, colonnes]) => `<h2>${echappe(titre)}</h2><div class="rang" style="grid-template-columns: ${colonnes}">${images.map(([f, l]) => `<figure><img src="${pathToFileURL(f)}"><figcaption>${l}</figcaption></figure>`).join('')}</div>`)
  .join('')}`;
const brouillon = join(SORTIE, 'planche.html');
writeFileSync(brouillon, html);
const page = await navigateur.newPage({ viewport: { width: LARGEUR + 64, height: 600 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(brouillon).href, { waitUntil: 'networkidle' });
const planche = join(CAPTURES, `avant-apres-${cas}.png`);
await page.screenshot({ path: planche, fullPage: true });
await navigateur.close();
await navigateurCamera.close();
for (const relais of lesRelais) await relais.fermer();
for (const [, , site] of VERSIONS) site.fermer();
console.log(`✓ captures/avant-apres-${cas}.png`);
