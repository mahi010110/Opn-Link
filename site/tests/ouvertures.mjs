// Rouvrir l'app ne redit rien. Les relais rendent à chaque ouverture les lettres de la semaine :
// une présence relue ne se compte ni ne se refuse une seconde fois, et deux responsables ne se
// répondent que si l'un en sait moins que l'autre. Et rien ne se perd à l'ouverture : les relais
// rendent le plus récent d'abord, une lettre arrive avant celle qui présente son auteur. Une app
// qu'on ne ferme pas suit l'heure.
//
// Awa tient l'appel, Julien est son adjoint. Noah signe, puis son téléphone se ferme avant d'avoir
// son reçu. Léa signe trop tard. Trois apprenants entrent pendant que Julien est fermé. Dans une
// autre classe, Awa nomme Sandrine et passe la main à Julien pendant que deux téléphones sont fermés.
//
// npm run construire, puis npm run ouvertures.

import { lancerRelais } from '../outils/relais.mjs';
import { TEL, avancer, chromium, coeur, horloge, pages, regler, serveur } from './banc.mjs';
import { capturerLEchec, conclure, ouvrirUnAppareil, publierSur, stocke, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T09:05:00+01:00');
const JOUR = 86_400_000;
regler(MERCREDI);
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await chromium.launch();

const [awa, julien, noah, lea, ...nouveaux] = Array.from({ length: 9 }, () => new coeur.Appareil());
const code = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
const ENTREE = MERCREDI.getTime() - 9 * JOUR;
const ligne = (prenom, nom, x) => [prenom, nom, 'formateur', x.cle(), x.boite()].join('\t');
const porte = coeur.signer_porte(code, 'BTS SIO 2', 'Centre Exemple', '9:00-12:30', '13:30-17:00', [ligne('Awa', 'Diallo', awa), ligne('Julien', 'Morel', julien)].join('\n'), awa, ENTREE);
const accepter = (x, prenom, nom) => awa.accepter(code, x.demander_entree(code, prenom, nom, ENTREE), ENTREE);
const membres = [accepter(noah, 'Noah', 'Petit'), accepter(lea, 'Léa', 'Martin')];
const commun = { code, porte, fil: coeur.nouveau_secret_du_fil(), portePubliee: MERCREDI.getTime(), partageLe: MERCREDI.getTime() };
const responsable = (role) => ({ ...commun, role, membres, demandes: [], dehors: [] });

const ouvrir = (nom, x, classe) => ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), cles: x.secrets(), liste: LISTE, stockage: { classes: [classe] } });
const eteindre = async (nom) => {
  pages[nom].adresse ??= pages[nom].page.url();
  await pages[nom].page.goto('about:blank');
};
const rouvrir = async (nom) => {
  await eteindre(nom);
  await pages[nom].page.goto(pages[nom].adresse);
  await pages[nom].page.waitForTimeout(1800); // La boîte se lit, puis une seconde passe.
};
const classeDe = async (nom) => (await stocke(pages[nom].page, nom, 'classes'))[0];
const jusqua = async (vrai, quoi) => {
  for (let essai = 0; essai < 200; essai++) {
    if (await vrai()) return;
    await new Promise((ok) => setTimeout(ok, 50));
  }
  throw new Error(`Jamais arrivé : ${quoi}`);
};
const boiteDe = (x) => coeur.etiquette_de_boite(x.boite());
const lettresDe = (x) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === boiteDe(x))).map((e) => JSON.parse(x.ouvrir(e.content)));
const combien = (x, t) => lettresDe(x).filter((l) => l.t === t).length;
const ecrireA = (x, lettre) => publierSur(relais, boiteDe(x), coeur.sceller(x.boite(), JSON.stringify(lettre)));

try {
  // Une présence relue après la clôture.
  const tel = await ouvrir('awa', awa, responsable('chef'));
  await tel.click('[data-geste="lancer"]');
  await tel.locator('[data-geste="clore"]').waitFor();
  const garde = (await stocke(tel, 'awa', 'appels'))[code];
  const appel = coeur.Appel.relire(garde.journal, garde.secret, awa);
  const signer = (x) => x.signer_code(appel.seance(), appel.qr(horloge()).code, horloge());
  const [deNoah, deLea] = [signer(noah), signer(lea)];
  await ecrireA(awa, { v: 1, t: 'presence', presence: deNoah });
  await tel.getByText('1 présent').waitFor();
  await jusqua(() => combien(noah, 'recu') === 1, 'le reçu de Noah');
  await tel.click('[data-geste="clore"]');
  await tel.getByText('Annuler la clôture').waitFor();
  await ecrireA(awa, { v: 1, t: 'presence', presence: deLea });
  await jusqua(() => combien(lea, 'refus') === 1, 'le refus de Léa');
  await avancer(31_000);
  await tel.getByText('Feuille close').waitFor();
  await rouvrir('awa');
  await rouvrir('awa');
  verifier(
    combien(noah, 'recu') === 1 && combien(noah, 'refus') === 0 && combien(lea, 'refus') === 1,
    `Awa rouvre deux fois son téléphone après la clôture : Noah a son reçu et aucun refus, Léa un seul refus (${combien(noah, 'recu')}, ${combien(noah, 'refus')}, ${combien(lea, 'refus')})`,
  );
  const creneau = { seance: appel.seance(), date: '2026-11-18', demi: 'matin' };
  const telNoah = await ouvrir('noah', noah, { ...commun, role: 'apprenant', acceptation: membres[0], presences: [{ ...creneau, presence: deNoah, signee: MERCREDI.getTime() }] });
  await telNoah.getByText('En règle').waitFor();
  verifier((await classeDe('noah')).presences[0].recu?.par === 'Awa Diallo', 'le téléphone de Noah, fermé avant d’avoir son reçu, le trouve en rouvrant : « En règle »');

  // La même présence, scannée sur l'écran de Noah puis reçue par le réseau, ou signée une seconde
  // fois : elle est comptée, elle ne se refuse pas.
  await ecrireA(awa, { v: 1, t: 'presence', presence: noah.signer_code(appel.seance(), '000000', horloge()) });
  await jusqua(() => combien(noah, 'recu') === 2, 'un second reçu');
  verifier(combien(noah, 'refus') === 0, 'Noah, déjà compté, signe encore une fois l’appel clos : un reçu, jamais un refus');

  // Trois apprenants entrent, un par un. Entre deux, Julien et Awa rouvrent leur téléphone.
  await ouvrir('julien', julien, responsable('adjoint'));
  const aLaCloture = combien(julien, 'responsables');
  for (const [n, x] of nouveaux.slice(0, 3).entries()) {
    await eteindre('julien');
    await ecrireA(awa, { v: 1, t: 'entree', code, demande: x.demander_entree(code, `Prénom${n}`, 'Essai', horloge()) });
    await tel.getByText(`Prénom${n} Essai demande à entrer`).waitFor();
    if (n === 0) verifier((await tel.getByText('Clos et signé').count()) === 1, 'une demande d’entrée se voit aussi une fois l’appel clos, dans « À suivre »');
    await tel.click('[data-geste="accepter"]');
    await tel.click('[data-geste="valider"]');
    await jusqua(async () => (await classeDe('awa')).membres.length === 3 + n, 'l’acceptation');
    if (n === 0) {
      await ecrireA(julien, { v: 1, t: 'justification', code, justification: x.justifier(code, '2026-11-17', 'matin', 'transport', undefined, horloge()) });
      await ecrireA(julien, { v: 1, t: 'message', code, message: x.ecrire_message(code, julien.cle(), undefined, 'Bonjour, je viens d’arriver.', horloge(), horloge()) });
    }
    await rouvrir('julien');
    if (n === 0) {
      const { messages = [], justifications = [] } = await classeDe('julien');
      verifier(messages.length === 1 && justifications.length === 1, 'le premier écrit à Julien, puis Julien rouvre : son message arrive avant la lettre qui le présente, et s’affiche quand même');
    }
    await rouvrir('awa');
  }
  verifier((await classeDe('julien')).membres.length === 5, 'Julien, fermé à chaque entrée, connaît les trois nouveaux');
  verifier(
    combien(awa, 'responsables') === 0 && combien(julien, 'responsables') - aLaCloture === 6,
    `Awa écrit à Julien une fois par demande et par entrée, et Julien, qui n’en sait pas plus, ne répond rien (${combien(julien, 'responsables') - aLaCloture} et ${combien(awa, 'responsables')} lettres)`,
  );
  const avant = relais.gardes.length;
  for (const nom of ['julien', 'awa', 'noah', 'julien', 'awa']) await rouvrir(nom);
  verifier(relais.gardes.length === avant, `rouvrir chaque téléphone sans rien de neuf : rien ne part (${relais.gardes.length - avant} envoi)`);

  // Noah laisse l'app ouverte. L'heure avance sans réécrire l'écran, puis l'après-midi commence.
  await telNoah.evaluate(() => (document.querySelector('.menu').dataset.la = 'oui'));
  const laMeme = () => telNoah.evaluate(() => document.querySelector('.menu').dataset.la === 'oui');
  await avancer(120_000);
  const deuxMinutesApres = new Intl.DateTimeFormat('fr-FR', { minute: '2-digit', timeZone: 'Europe/Paris' }).format(horloge()).padStart(2, '0');
  await telNoah.locator('#horloge', { hasText: `9 h ${deuxMinutesApres}` }).waitFor();
  const rienDAutre = await laMeme();
  await avancer(4 * 3_600_000);
  await telNoah.getByText('Pas d’appel ouvert').waitFor();
  verifier(rienDAutre && (await telNoah.getByText('Après-midi, 13 h 30 à 17 h').count()) === 1, 'une app qu’on ne ferme pas suit l’heure, sans réécrire l’écran, et passe d’elle-même à l’après-midi');
  await avancer(-4 * 3_600_000);

  // Une autre classe. Yanis y est, Inès attend d'être acceptée. Leurs téléphones sont fermés quand
  // Awa nomme Sandrine et passe la main à Julien. Sandrine écrit à la classe et à Yanis, et accepte
  // Inès. Kevin, qui a le code, se fait une porte où il est chef, et accepte Inès aussi.
  const [sandrine, yanis, ines, kevin] = Array.from({ length: 4 }, () => new coeur.Appareil());
  const autre = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
  const laPorte = (chef, quand, ...lignes) => coeur.signer_porte(autre, 'BTS SIO 1', 'Centre Exemple', '9:00-12:30', '13:30-17:00', lignes.join('\n'), chef, quand);
  const [ligneAwa, ligneJulien] = [ligne('Awa', 'Diallo', awa), ligne('Julien', 'Morel', julien)];
  const dAvant = laPorte(awa, ENTREE, ligneAwa);
  const fil = coeur.nouveau_secret_du_fil();
  const deYanis = awa.accepter(autre, yanis.demander_entree(autre, 'Yanis', 'Haddad', ENTREE), ENTREE);
  const dInes = ines.demander_entree(autre, 'Inès', 'Roux', horloge());
  const passation = awa.passer_la_main(autre, julien.cle(), horloge());
  const dApres = laPorte(julien, horloge() + 1, ligneJulien, ligneAwa, ligne('Sandrine', 'Robert', sandrine));
  for (const texte of [passation, dApres]) await publierSur(relais, coeur.etiquette_de_classe(autre), coeur.chiffrer_pour_la_classe(autre, texte));
  const deSandrine = sandrine.publier_annonce(fil, coeur.nouvel_identifiant(), horloge(), 'Le cours de vendredi est en salle 12.', horloge(), horloge());
  await publierSur(relais, coeur.etiquette_du_fil(fil), coeur.chiffrer_pour_le_fil(fil, deSandrine));
  await ecrireA(yanis, { v: 1, t: 'message', code: autre, message: sandrine.ecrire_message(autre, yanis.cle(), undefined, 'Ta convention est arrivée.', horloge(), horloge()) });
  const admettre = (qui, porte) => ecrireA(ines, { v: 1, t: 'admis', code: autre, porte, fil, acceptation: qui.accepter(autre, dInes, horloge()) });
  await admettre(sandrine, dApres);
  await admettre(kevin, laPorte(kevin, horloge() + 2, ligne('Kevin', 'Intrus', kevin)));
  await ouvrir('yanis', yanis, { code: autre, porte: dAvant, fil, role: 'apprenant', acceptation: deYanis });
  await jusqua(async () => (await classeDe('yanis')).porte === dApres, 'la porte de Julien chez Yanis');
  await pages.yanis.page.waitForTimeout(300);
  const chezYanis = await classeDe('yanis');
  verifier(
    chezYanis.messages?.length === 1 && chezYanis.annoncesDeLaClasse?.length === 1,
    'Yanis, fermé pendant la passation, a la porte de Julien dès la première ouverture, avec le message et l’annonce de Sandrine, qu’il ne connaissait pas',
  );
  await ouvrir('ines', ines, { code: autre, porte: dAvant, role: 'apprenant', demande: dInes });
  await jusqua(async () => (await classeDe('ines')).acceptation, 'l’admission d’Inès');
  const chezInes = await classeDe('ines');
  verifier(
    chezInes.porte === dApres && coeur.lire_acceptation(autre, chezInes.acceptation, [sandrine.cle()]).cle === ines.cle(),
    'Inès est acceptée par Sandrine ; l’admission de Kevin, avec sa propre porte, ne compte pas',
  );
  // L'autre téléphone d'Awa ne sait rien non plus : il la croit encore chef, et seule. Chez lui, le
  // relais qui a l'annonce répond avant celui qui a la porte.
  const deLaPorte = relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === coeur.etiquette_de_classe(autre)));
  for (const e of deLaPorte) relais.gardes.splice(relais.gardes.indexOf(e), 1);
  await ouvrir('awa-autre', awa, { code: autre, porte: dAvant, fil, role: 'chef', membres: [deYanis], partageLe: horloge(), portePubliee: horloge() });
  await pages['awa-autre'].page.waitForTimeout(500);
  const tropTot = (await classeDe('awa-autre')).annoncesDeLaClasse?.length ?? 0;
  for (const texte of [dApres, passation]) await publierSur(relais, coeur.etiquette_de_classe(autre), coeur.chiffrer_pour_la_classe(autre, texte));
  await jusqua(async () => (await classeDe('awa-autre')).porte === dApres, 'la porte de Julien chez Awa');
  await pages['awa-autre'].page.waitForTimeout(300);
  verifier(
    tropTot === 0 && (await classeDe('awa-autre')).annoncesDeLaClasse?.length === 1,
    'chez un responsable, l’annonce de Sandrine arrive avant la porte qui la présente : elle attend, puis s’affiche',
  );
  for (const nom of ['yanis', 'ines', 'awa-autre']) await eteindre(nom);

  // Julien reste fermé seize jours. Un apprenant entre le deuxième : les relais n'ont plus la lettre.
  await eteindre('julien');
  await avancer(2 * JOUR);
  await rouvrir('awa');
  await ecrireA(awa, { v: 1, t: 'entree', code, demande: nouveaux[3].demander_entree(code, 'Prénom3', 'Essai', horloge()) });
  await tel.click('[data-geste="accepter"]');
  await tel.click('[data-geste="valider"]');
  await jusqua(async () => (await classeDe('awa')).membres.length === 6, 'la quatrième entrée');
  await avancer(14 * JOUR);
  const lettresDeJulien = combien(julien, 'responsables');
  await rouvrir('awa');
  const aLOuverture = combien(julien, 'responsables') - lettresDeJulien;
  await eteindre('awa');
  await rouvrir('julien');
  await jusqua(async () => (await classeDe('julien')).membres.length === 6, 'le quatrième chez Julien');
  await rouvrir('awa');
  verifier(aLOuverture === 1 && combien(julien, 'responsables') - lettresDeJulien === 1, `après une semaine fermée, un responsable redit une fois ce qu’il sait : Julien, absent seize jours, connaît le quatrième (${aLOuverture} lettre)`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
