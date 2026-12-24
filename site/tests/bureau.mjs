// Le bureau du centre. Mardi 17 novembre, 15 h 20 : Sandrine, à l'ordinateur, suit cinq classes, et attend
// d'entrer dans une sixième. Julien n'a pas clos son appel de lundi, Karim et Noah manquent depuis ce matin,
// trois n'ont pas signé le règlement. Sandrine règle chaque ligne d'où elle est, et Nadia, du centre aussi,
// le voit sur sa tablette. Puis la tablette tourne, et devient un téléphone.
//
// npm run construire, puis npm run bureau.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, avancer, boiteDe, capturer, capturerLEchec, coeur, conclure, horloge, jusqua, lancerLeNavigateur, ouvrirUnAppareil, publierSur, regler, serveur, uneClasse, verifier } from './banc.mjs';
import { TEL, seRecouvrent, stocke, texteDe, tientEnLargeur, tropPetits } from './banc.mjs';

const TABLETTE = { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
/// Un jour de novembre 2026, à l'heure de Paris.
const le = (jour, heure) => new Date(`2026-11-${jour}T${heure}:00+01:00`).getTime();
regler(new Date(le('17', '15:20')));
const relais = await lancerRelais(0, { horloge });
const navigateur = await lancerLeNavigateur();

const [sandrine, nadia, awa, julien, karim, noah, lea, yanis, ines, tom, zoe, rayan, camille] = Array.from({ length: 13 }, () => new coeur.Appareil());
const AU_CENTRE = [['Sandrine', 'Robert', sandrine, 'centre'], ['Nadia', 'Colin', nadia, 'centre']];
const AWA = ['Awa', 'Diallo', awa];
const JULIEN = ['Julien', 'Morel', julien];
const DEUX = [['Tom', 'Garcia', tom], ['Zoé', 'Perrin', zoe]];
const classe = (nom, chef, apprenants, avec = [], reglages = []) => {
  const qui = [chef, ...AU_CENTRE, ...avec];
  const faite = uneClasse(nom, qui, apprenants, le('02', '09:00'));
  const porte = faite.signerLaPorte(qui, le('02', '09:01'), reglages);
  return { ...faite, nom, porte, chef: chef[2], apprenants, chezUnResponsable: (role) => ({ ...faite.chezUnResponsable(role), porte }) };
};
const mco = classe('BTS MCO 1', JULIEN, DEUX);
const meca = classe('CAP Mécanique 1', AWA, [['Karim', 'Benali', karim], ...DEUX]);
const sio = classe('BTS SIO 2', AWA, [['Léa', 'Martin', lea], ['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines]]);
// Camille vient d'arriver au centre, et n'a que cette classe, dont on suit la recherche.
const gpme = classe('BTS GPME 1', JULIEN, DEUX, [['Camille', 'Mercier', camille, 'centre']], [coeur.regler_la_recherche('alternance', 1, '2026-11-16', ['nombre Candidatures envoyées', 'nombre Entretiens'])]);
const cuisine = classe('CAP Cuisine 2', AWA, DEUX);
const CLASSES = [cuisine, mco, sio, gpme, meca];
// Sandrine a demandé à entrer dans une classe d'Awa, qui n'a pas encore répondu.
const vente = uneClasse('Titre pro Vente 1', [AWA], [], le('02', '09:00'));
const enAttente = { code: vente.code, porte: vente.porte, role: 'adjoint', demande: sandrine.demander_entree(vente.code, 'Sandrine', 'Robert', le('17', '14:00')) };

const ecrireA = (cles, code, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);
const lettresDe = (cles, sorte) =>
  relais.gardes
    .filter((e) => e.tags.some(([t, v]) => t === 'x' && v === boiteDe(cles)))
    .map((e) => JSON.parse(cles.ouvrir(e.content)))
    .filter((l) => l.t === sorte);
const lancer = (c, jour, demi, absents = []) =>
  c.tenirLAppel(c.chef, `2026-11-${jour}`, demi, le(jour, demi === 'matin' ? '09:02' : '13:32'), c.apprenants.filter(([p]) => !absents.includes(p)).map(([, , a], n) => [a, 'reseau', n]));
/// Un appel se clôt, et sa feuille part au centre.
const clore = async (c, jour, demi, absents) => {
  const appel = lancer(c, jour, demi, absents);
  appel.clore(le(jour, demi === 'matin' ? '09:20' : '13:50'));
  for (const a of [sandrine, nadia]) await ecrireA(a, c.code, { t: 'feuille', porte: c.porte, journal: appel.journal() });
};
const ABSENTS = new Map([[meca, ['Karim']], [sio, ['Noah']]]);
for (const jour of ['13', '16', '17'])
  for (const demi of ['matin', 'apres-midi'])
    for (const c of CLASSES) {
      if (jour === '17' && demi === 'apres-midi') continue;
      if (c === mco && jour === '16' && demi === 'apres-midi') continue;
      await clore(c, jour, demi, jour === '17' ? ABSENTS.get(c) : []);
    }
const oublie = lancer(mco, '16', 'apres-midi');
await publierSur(relais, coeur.etiquette_du_fil(mco.fil), coeur.chiffrer_pour_le_fil(mco.fil, oublie.annonce(mco.fil, le('16', '13:32'))), 30);

const PDF = coeur.nouveau_fichier('reglement.pdf', 'application/pdf', new TextEncoder().encode('%PDF-1.4'));
const reglement = (() => {
  const id = coeur.nouvel_identifiant();
  const quand = le('10', '10:00');
  const texte = sandrine.envoyer_document(sio.code, id, coeur.nouvel_identifiant(), 'classe', 'a-signer', '2026-11-20', 'Règlement intérieur', PDF, quand, quand);
  const { envoi, fichier } = coeur.lire_document(sio.code, texte, [sandrine.cle()]);
  return { id, par: sandrine.cle(), quand, arrivee: quand, titre: 'Règlement intérieur', avant: '2026-11-20', texte, envoi, fichier, aSigner: true, publie: 1, signatures: { [lea.cle()]: { quand, rendu: quand } } };
})();
const tuteur = { cle: karim.cle(), quand: le('09', '10:00'), secret: coeur.nouvelle_cle_de_tuteur(), mail: 'c.besson@atelier-exemple.fr' };
const auCentre = (c) => ({ ...c.chezUnResponsable('adjoint'), ...(c === sio ? { documents: [reglement] } : {}), ...(c === meca ? { tuteurs: [tuteur] } : {}) });

/// Les mails préparés s'ouvrent dans l'app de mail : ici, on les garde.
const garderLesMails = () => {
  window.mails = [];
  const { click } = HTMLAnchorElement.prototype;
  HTMLAnchorElement.prototype.click = function () {
    if (this.protocol === 'mailto:') window.mails.push(this.href);
    else click.call(this);
  };
};
const ouvrir = async (nom, options, cles, stockage) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles.secrets(), liste: { principaux: [relais.url], secours: [] }, stockage, avant: garderLesMails });
  page.setDefaultTimeout(12_000);
  return page;
};

const net = (t) => t.replace(/\s+/g, ' ').trim();
const textes = async (endroit) => (await endroit.allInnerTexts()).map(net);
/// Les lignes de « Ce qui manque », dans l'ordre.
const lignes = (page) => textes(page.locator('.manques > div, .rangee.a-completer'));
const ligne = (page, quoi) => page.locator('.manques > div, .rangee.a-completer', { hasText: quoi });
const reponse = async (page) => net(await page.locator('.reponse > div').first().innerText());
const colonne = (page) => textes(page.locator('.cote .rangee'));
const dansLaColonne = (page, nom) => page.locator('.cote .rangee', { hasText: nom });
const chemin = async (page) => (await textes(page.locator('.chemin > nav > a, .chemin > h2'))).join(' › ');
const fenetres = async (page) => (await page.locator('.plan > .fen .barre-titre').allTextContents()).join(', ');
const focus = (page) => page.evaluate(() => (({ activeElement: e }) => `${e.matches('h1, h2') ? 'titre ' : ''}${e.textContent.trim().replace(/\s+/g, ' ')}`)(document));
const defauts = async (page, taille) => [
  ...(await tropPetits(page, taille)),
  ...(await seRecouvrent(page)),
  ...((await tientEnLargeur(page)) ? [] : ['ça sort en largeur']),
  ...(await page.evaluate(() => (document.querySelectorAll('main').length === 1 && document.querySelectorAll('h1').length === 1 ? [] : ['deux écrans principaux, ou deux titres']))),
];
const seTient = async (page, nom, quoi, taille = 44) => {
  await capturer(page, nom);
  const vus = await defauts(page, taille);
  verifier(!vus.length, `${quoi} : des gestes de ${taille} pixels au moins, et rien ne sort des fenêtres (${vus.join(', ') || 'tout y est'})`);
};

try {
  const ordi = await ouvrir('sandrine', ORDI, sandrine, { classes: [...CLASSES.map(auCentre), enAttente], moi: { prenom: 'Sandrine', nom: 'Robert' } });
  await ordi.getByText('Complet jusqu’au vendredi 13 novembre').waitFor();
  await jusqua(async () => (await lignes(ordi)).length === 4, 'les quatre lignes');
  await seTient(ordi, '263-bureau-ordinateur', 'Le bureau, à l’ordinateur', 32);
  const vues = await lignes(ordi);
  verifier(
    vues.join(' / ') ===
      [
        'lun. 16 nov. feuille BTS MCO 1, après-midi pas close · lancée par Julien Morel à 13 h 32 Relancer Julien Morel',
        'mar. 17 nov. absence Karim Benali · CAP Mécanique 1 matin · pas justifiée · entreprise pas prévenue Prévenir l’entreprise',
        'mar. 17 nov. absence Noah Petit · BTS SIO 2 matin · pas justifiée Lui écrire',
        'ven. 20 nov. document Règlement intérieur · BTS SIO 2 3 sur 4 n’ont pas signé Relancer les 3',
      ].join(' / '),
    `ce qui manque dans les cinq classes, le plus ancien d’abord, chacun avec son geste (${vues.join(' / ')})`,
  );
  verifier(
    (await colonne(ordi)).join(', ') === 'À compléter, BTS GPME 1 mar. 17 nov., BTS MCO 1 ven. 13 nov., BTS SIO 2 lun. 16 nov., CAP Cuisine 2 mar. 17 nov., CAP Mécanique 1 lun. 16 nov., Titre pro Vente 1 demande envoyée',
    `la colonne range les classes par nom, chacune avec le jour jusqu’où elle est complète (${(await colonne(ordi)).join(', ')})`,
  );
  const enGras = await ordi.locator('.cote .rangee .mono').evaluateAll((dates) => dates.filter((d) => getComputedStyle(d).fontWeight >= 600).map((d) => d.textContent));
  verifier(enGras.join() === 'ven. 13 nov.,lun. 16 nov.,lun. 16 nov.', `une date en retard est écrite plus fort (${enGras.join()})`);
  verifier((await chemin(ordi)) === 'Centre Exemple › À compléter' && (await ordi.title()) === 'À compléter · Opn-Link' && (await focus(ordi)) === 'titre À compléter', 'à l’ordinateur, le chemin dit où on est');
  verifier(net(await ordi.locator('.fen-etat').innerText()).startsWith('6 classes · au registre public : ') && (await ordi.locator('body > .bas').count()) === 0, 'les faits sont en bas de la fenêtre');

  // La feuille de Julien. Son téléphone tient encore l'appel de lundi. Nadia, du centre, voit la relance.
  const tab = await ouvrir('nadia', TABLETTE, nadia, { classes: CLASSES.map(auCentre), moi: { prenom: 'Nadia', nom: 'Colin' } });
  const telJulien = await ouvrir('julien', TEL, julien, {
    classes: [mco.chezUnResponsable('chef')],
    moi: { prenom: 'Julien', nom: 'Morel' },
    appels: { [mco.code]: { journal: oublie.journal(), secret: oublie.secret(), repondues: [] } },
  });
  await telJulien.getByText('l’appel est ouvert').waitFor();
  await ligne(tab, 'BTS MCO 1').getByText('Relancer Julien Morel').waitFor();
  await ligne(ordi, 'BTS MCO 1').getByText('Relancer Julien Morel').click();
  await telJulien.getByText('Sandrine Robert attend cette feuille · relance à 15 h 20').waitFor();
  await capturer(telJulien, '264-formateur-feuille-attendue');
  await ligne(tab, 'BTS MCO 1').getByText('relance à 15 h 20, par Sandrine Robert').waitFor();
  verifier(
    (await lignes(ordi))[0].endsWith('· relance à 15 h 20 Ne plus l’attendre') && (await focus(ordi)) === 'Ne plus l’attendre' && (await ligne(tab, 'BTS MCO 1').getByRole('button').innerText()) === 'Ne plus l’attendre',
    '« Relancer Julien Morel » : son appel dit qui attend la feuille, Nadia le voit aussi, et la relance ne part qu’une fois par jour',
  );

  // L'absence de Karim, qui a un tuteur : le mail à l'entreprise se prépare.
  await ligne(ordi, 'Karim Benali').getByText('Prévenir l’entreprise').click();
  await ligne(ordi, 'Karim Benali').getByText('mail préparé à 15 h 20').waitFor();
  const [mail] = await ordi.evaluate(() => window.mails);
  verifier(decodeURIComponent(mail).startsWith('mailto:c.besson@atelier-exemple.fr') && decodeURIComponent(mail).includes('Karim Benali') && (await colonne(ordi)).includes('CAP Mécanique 1 mar. 17 nov.'), '« Prévenir l’entreprise » prépare le mail de son tuteur, et sa classe est complète jusqu’à aujourd’hui');

  // Celle de Noah, qui n'en a pas : on lui écrit. Le texte est prêt.
  await ligne(ordi, 'Noah Petit').getByText('Lui écrire').click();
  await ordi.locator('#message').waitFor();
  await capturer(ordi, '265-bureau-ordinateur-ecrire');
  const pret = await ordi.inputValue('#message');
  verifier(pret === 'Tu n’étais pas en cours mardi 17 novembre, le matin. Justifie ton absence dans « Mes présences », ou dis-moi pourquoi.', `sans tuteur, le message à Noah est prêt (${pret})`);
  verifier((await chemin(ordi)) === 'Centre Exemple › À compléter › Noah Petit' && (await focus(ordi)) === 'titre Noah Petit', `le chemin mène au bureau (${await chemin(ordi)})`);
  verifier((await ordi.locator('.fen .bas .touche[data-geste="envoyerMessage"]').count()) === 1 && (await ordi.locator('.chemin .touche').count()) === 0, 'là où on écrit, la touche reste sous le texte');
  await ordi.click('[data-geste="envoyerMessage"]');
  await jusqua(() => lettresDe(noah, 'message').length === 1, 'le message chez Noah');
  await ordi.click('.chemin [data-geste="retour"]');
  await ligne(ordi, 'Noah Petit').getByText('message à 15 h 20').waitFor();
  verifier((await focus(ordi)) === 'Lui écrire' && (await colonne(ordi)).includes('BTS SIO 2 mar. 17 nov.'), 'de retour au bureau, la ligne dit que c’est fait, et le focus y est');
  await ligne(tab, 'Noah Petit').getByText('message à 15 h 20, par Sandrine Robert').waitFor();

  // Le document. Son titre l'ouvre, et le chemin ramène.
  await ligne(ordi, 'Règlement intérieur').locator('.ouvre').click();
  await ordi.getByText('1 sur 4 a signé').waitFor();
  await seTient(ordi, '266-bureau-ordinateur-document', 'Un document, à l’ordinateur', 32);
  verifier((await chemin(ordi)) === 'Centre Exemple › À compléter › Document' && (await ordi.locator('.chemin [data-geste="relancer"]').count()) === 1, `la touche d’une fenêtre est au bout de son chemin (${await chemin(ordi)})`);
  await ordi.locator('.chemin a', { hasText: 'À compléter' }).click();
  await ligne(ordi, 'Règlement intérieur').getByText('Relancer les 3').click();
  await ligne(ordi, 'Règlement intérieur').getByText('relance à 15 h 20').waitFor();
  await jusqua(() => [noah, yanis, ines].every((a) => lettresDe(a, 'relance').length === 1), 'la relance chez les trois');
  verifier(!lettresDe(lea, 'relance').length, '« Relancer les 3 » écrit à ceux qui n’ont pas signé, et à personne d’autre');

  // Julien clôt. Sa feuille arrive, et plus rien ne retient la date.
  await telJulien.click('[data-geste="clore"]');
  await avancer(31_000);
  await ordi.getByText('Complet jusqu’au mardi 17 novembre').waitFor();
  await capturer(ordi, '267-bureau-ordinateur-regle');
  verifier((await lignes(ordi)).length === 3 && (await colonne(ordi)).includes('BTS MCO 1 mar. 17 nov.'), 'la feuille de Julien arrive : sa ligne s’en va, et le centre est complet jusqu’à aujourd’hui');
  await dansLaColonne(ordi, 'À compléter').click();
  verifier((await lignes(ordi)).map((l) => l.split(' ')[3]).join() === 'document' && (await focus(ordi)) === 'titre À compléter', `« À compléter », de nouveau : ce qui est réglé n’y est plus (${(await lignes(ordi)).join(' / ')})`);

  // Une classe, depuis la colonne.
  await dansLaColonne(ordi, 'BTS SIO 2').click();
  await ordi.locator('.grille').waitFor();
  await seTient(ordi, '268-bureau-ordinateur-classe', 'Une classe, à l’ordinateur', 32);
  const onglets = await textes(ordi.locator('.onglets a'));
  verifier((await chemin(ordi)) === 'Centre Exemple › BTS SIO 2' && onglets.join() === 'Présences,Suivi,Fil,Documentation,Membres' && (await focus(ordi)) === 'titre BTS SIO 2' && (await ordi.locator('.cote .ici').innerText()).startsWith('BTS SIO 2'), `une classe s’ouvre à ses présences (${onglets.join()})`);
  await ordi.locator('.grille [data-geste="feuille"]').last().click();
  await ordi.locator('.fen h2', { hasText: '3 présences, 1 absence' }).waitFor();
  verifier((await chemin(ordi)) === 'Centre Exemple › BTS SIO 2 › Feuille', `une feuille se referme par le chemin (${await chemin(ordi)})`);
  await ordi.locator('.chemin a', { hasText: 'BTS SIO 2' }).click();
  await ordi.locator('.onglets').waitFor();
  verifier((await ordi.evaluate(() => document.activeElement.dataset.geste)) === 'feuille', '… et le focus revient au jour qu’on avait ouvert');

  // Un tableau large ne pousse pas la colonne.
  await dansLaColonne(ordi, 'BTS GPME 1').click();
  await ordi.click('[data-onglet="suivi"]');
  const avantLeTableau = await dansLaColonne(ordi, 'BTS SIO 2').boundingBox();
  await ordi.click('[data-geste="tableau"]');
  await ordi.locator('main.large').waitFor();
  verifier((await dansLaColonne(ordi, 'BTS SIO 2').boundingBox()).width === avantLeTableau.width, `« Tableau » s’ouvre à côté de la colonne, qui garde sa largeur (${avantLeTableau.width} px)`);

  // Trois fenêtres plus loin, un morceau du chemin remonte d'un coup.
  await dansLaColonne(ordi, 'CAP Mécanique 1').click();
  await ordi.click('[data-onglet="membres"]');
  await ordi.click('#tuteurs');
  await ordi.locator('.rangee[data-geste="ouvrir"]', { hasText: 'Karim Benali' }).click();
  await ordi.getByText('c.besson@atelier-exemple.fr').first().waitFor();
  const long = await chemin(ordi);
  await capturer(ordi, '269-bureau-ordinateur-chemin');
  await ordi.locator('.chemin a', { hasText: 'CAP Mécanique 1' }).click();
  await ordi.locator('.onglets').waitFor();
  verifier(long === 'Centre Exemple › CAP Mécanique 1 › Tuteurs › Tuteur' && (await chemin(ordi)) === 'Centre Exemple › CAP Mécanique 1' && (await ordi.locator('[data-onglet="membres"].ici').count()) === 1, `chaque morceau du chemin ramène où il dit (${long})`);
  await ordi.waitForTimeout(300);
  verifier((await ordi.evaluate(() => history.state?.ouvertes ?? 0)) === 0, 'et l’historique du navigateur suit');

  // « Messages », « Moi », et « Créer une classe » s'ouvrent à droite, et ramènent où on était.
  await ordi.click('.barre [data-geste="messages"]');
  await ordi.locator('#chercher').waitFor();
  const parMessages = await chemin(ordi);
  await ordi.click('.chemin [data-geste="retour"]');
  await ordi.click('.barre [data-geste="moi"]');
  await ordi.locator('[data-geste="corrigerNom"]').waitFor();
  const parMoi = await chemin(ordi);
  await ordi.locator('.chemin a', { hasText: 'Centre Exemple' }).click();
  await ordi.locator('.reponse').waitFor();
  verifier(parMessages === 'Centre Exemple › CAP Mécanique 1 › Messages' && parMoi === 'Centre Exemple › CAP Mécanique 1 › Moi' && (await chemin(ordi)) === 'Centre Exemple › À compléter', `« Messages » et « Moi » s’ouvrent depuis la classe, et le nom du centre ramène au bureau (${parMessages}, ${parMoi})`);
  await ordi.click('[data-geste="creer"]');
  await ordi.locator('#classe').waitFor();
  await seTient(ordi, '270-bureau-ordinateur-creer', '« Créer une classe », à l’ordinateur', 32);
  verifier((await chemin(ordi)) === 'Centre Exemple › À compléter › Créer une classe', `« Créer une classe » aussi (${await chemin(ordi)})`);
  await ordi.click('.chemin [data-geste="retour"]');
  await dansLaColonne(ordi, 'Titre pro Vente 1').click();
  await ordi.locator('h2', { hasText: 'Demande envoyée' }).waitFor();
  verifier((await chemin(ordi)) === 'Centre Exemple › Titre pro Vente 1', 'une classe où Sandrine attend d’entrer s’ouvre aussi');

  // Sandrine crée une classe. Quelqu'un demande à y entrer pendant qu'elle regarde ce qui manque.
  await ordi.click('.cote [data-geste="creer"]');
  await ordi.fill('#classe', 'BTS NDRC 1');
  await ordi.fill('#centre', 'Centre Exemple');
  const dAvance = await ordi.locator('input[name="role"]:checked').getAttribute('value');
  await ordi.click('.touche[data-geste="creer"]');
  await ordi.locator('.onglets').waitFor();
  const neuve = (await stocke(ordi, 'sandrine', 'classes')).map((c) => ({ code: c.code, porte: coeur.lire_porte(c.code, c.porte) })).find((c) => c.porte.nom === 'BTS NDRC 1');
  verifier(
    dAvance === 'centre' && neuve.porte.responsables[0].role === 'centre' && (await ordi.locator('.onglets .ici').innerText()) === 'Membres' && (await chemin(ordi)) === 'Centre Exemple › BTS NDRC 1',
    `au bureau, la classe qu’on crée est du centre, et s’ouvre à ses membres (${dAvance}, ${await chemin(ordi)})`,
  );
  await dansLaColonne(ordi, 'À compléter').click();
  await ecrireA(sandrine, neuve.code, { t: 'entree', demande: rayan.demander_entree(neuve.code, 'Rayan', 'Cherif', horloge()) });
  await ordi.locator('.bloc', { hasText: 'Rayan Cherif demande à entrer' }).waitFor();
  const aSuivre = net(await ordi.locator('.bloc', { hasText: 'Rayan Cherif demande à entrer' }).innerText());
  await ordi.locator('.bloc [data-geste="accepter"]').click();
  await ordi.locator('.touche[data-geste="valider"]').waitFor();
  const pourAccepter = await chemin(ordi);
  await ordi.click('.touche[data-geste="valider"]');
  await ordi.locator('.reponse').waitFor();
  verifier(
    /^À suivre · BTS NDRC 1 /i.test(aSuivre) && pourAccepter === 'Centre Exemple › À compléter › Accepter' && lettresDe(rayan, 'admis').length === 1 && !(await ordi.getByText('Rayan Cherif').count()),
    `une demande d’entrée arrive au bureau, sous le nom de sa classe, et s’y accepte (${aSuivre} ; ${pourAccepter})`,
  );

  // Sandrine remplace un formateur : la classe retrouve son écran d'entrée, le temps de l'appel.
  await dansLaColonne(ordi, 'CAP Cuisine 2').click();
  await ordi.click('[data-geste="faireLAppel"]');
  await ordi.locator('.touche[data-geste="lancer"]').waitFor();
  await seTient(ordi, '271-bureau-ordinateur-appel', 'L’appel fait par le centre, à l’ordinateur', 32);
  const pourLAppel = await fenetres(ordi);
  await ordi.click('.touche[data-geste="lancer"]');
  await ordi.getByText('l’appel est ouvert').waitFor();
  await dansLaColonne(ordi, 'À compléter').click();
  await ordi.locator('.chemin').waitFor();
  const pendant = [await fenetres(ordi), await dansLaColonne(ordi, 'CAP Cuisine 2').innerText()].map(net).join(' / ');
  await dansLaColonne(ordi, 'CAP Cuisine 2').click();
  await ordi.getByText('l’appel est ouvert').waitFor();
  verifier(pourLAppel === 'Le bureau, Le cours, CAP Cuisine 2' && pendant === 'Le bureau / CAP Cuisine 2 appel ouvert', `« Faire l’appel » ouvre « Le cours » entre les deux fenêtres, et la colonne dit que l’appel est ouvert (${pourLAppel} ; ${pendant})`);
  await ordi.click('[data-geste="clore"]');
  await avancer(31_000);
  await dansLaColonne(ordi, 'CAP Cuisine 2').click();
  await ordi.locator('.chemin').waitFor();
  verifier((await fenetres(ordi)) === 'Le bureau' && (await chemin(ordi)) === 'Centre Exemple › CAP Cuisine 2', 'l’appel clos, la classe revient à ses onglets');

  // La tablette de Nadia, couchée : « À compléter » reste au milieu.
  await seTient(tab, '272-bureau-tablette-couchee', 'Le bureau, sur une tablette couchée');
  const troisDAbord = await fenetres(tab);
  await dansLaColonne(tab, 'CAP Mécanique 1').click();
  await tab.locator('[data-place="ouverte"] .barre-titre', { hasText: 'CAP Mécanique 1' }).waitFor();
  const apresLaColonne = await focus(tab);
  await ligne(tab, 'Noah Petit').locator('.ouvre').click();
  await tab.locator('[data-place="ouverte"] [data-geste="retour"], .bas [data-geste="retour"]').first().waitFor();
  await seTient(tab, '273-bureau-tablette-couchee-ligne', 'La ligne ouverte, à côté');
  verifier(troisDAbord.startsWith('Le bureau, À compléter, ') && apresLaColonne === 'titre CAP Mécanique 1' && (await ligne(tab, 'Noah Petit').getAttribute('aria-current')) === 'true' && (await tab.locator('.cote .ici').innerText()).startsWith('BTS SIO 2'), `couchée : les classes, ce qui manque, et la classe. Une ligne ouvre la sienne à côté, et reste marquée (${troisDAbord} ; ${apresLaColonne})`);
  await tab.click('.bas [data-geste="retour"]');
  await tab.locator('.onglets').waitFor();
  verifier((await focus(tab)).startsWith('Noah Petit · BTS SIO 2') && (await fenetres(tab)) === 'Le bureau, À compléter, BTS SIO 2', `« Retour » rend la classe, et le focus à la ligne (${await focus(tab)})`);
  // Debout : deux fenêtres.
  await tab.setViewportSize({ width: 820, height: 1180 });
  await tab.waitForTimeout(200);
  const debout = await fenetres(tab);
  await dansLaColonne(tab, 'À compléter').click();
  await seTient(tab, '274-bureau-tablette', 'Le bureau, sur une tablette debout');
  verifier(debout === 'Le bureau, BTS SIO 2' && (await fenetres(tab)) === 'Le bureau, À compléter', `debout : les classes, et une fenêtre (${debout} ; ${await fenetres(tab)})`);
  await ligne(tab, 'Règlement intérieur').locator('.ouvre').click();
  await tab.click('.bas [data-geste="retour"]');
  await tab.locator('.reponse').waitFor();
  verifier((await fenetres(tab)) === 'Le bureau, À compléter' && (await focus(tab)).startsWith('Règlement intérieur'), '« Retour » d’une ligne revient au bureau');

  // Un téléphone : une fenêtre.
  await tab.setViewportSize({ width: 390, height: 844 });
  await tab.waitForTimeout(200);
  await seTient(tab, '275-bureau-telephone', 'Le bureau, au téléphone');
  const menu = await textes(tab.locator('.menu a'));
  await tab.click('[data-geste="mesCours"]');
  await tab.locator('h1', { hasText: 'Classes' }).waitFor();
  await seTient(tab, '276-bureau-telephone-classes', '« Classes », au téléphone');
  const auTelephone = await textes(tab.locator('main .rangee'));
  await tab.locator('.rangee', { hasText: 'BTS SIO 2' }).click();
  await tab.locator('.onglets').waitFor();
  await seTient(tab, '277-bureau-telephone-classe', 'Une classe, au téléphone');
  await tab.goBack();
  await tab.locator('h1', { hasText: 'Classes' }).waitFor();
  const auRetour = await focus(tab);
  await tab.goBack();
  await tab.locator('h1', { hasText: 'À compléter' }).waitFor();
  verifier(menu.join() === 'Classes,Messages,Moi' && auTelephone[1] === 'BTS MCO 1 complet jusqu’au mar. 17 nov. · pas encore exporté' && auRetour.startsWith('BTS SIO 2'), `au téléphone, les classes ont leur écran, et le retour du téléphone en revient (${menu.join()} ; ${auTelephone.join(' / ')} ; ${auRetour})`);
  for (const [geste, titre] of [['messages', 'Messages'], ['moi', 'Moi']]) {
    await tab.click(`.menu [data-geste="${geste}"]`);
    await tab.locator('h1', { hasText: titre }).waitFor();
    await tab.click('[data-geste="retour"]');
    await tab.locator('h1', { hasText: 'À compléter' }).waitFor();
  }
  await ligne(tab, 'Règlement intérieur').locator('.ouvre').click();
  await tab.locator('h1', { hasText: 'Document' }).waitFor();
  await tab.click('[data-geste="retour"]');
  await tab.locator('h1', { hasText: 'À compléter' }).waitFor();
  verifier((await focus(tab)).startsWith('Règlement intérieur') && (await tab.evaluate(() => history.state?.ouvertes ?? 0)) === 0, '« Messages », « Moi » et une ligne ramènent tous au bureau');

  // Camille arrive avec une seule classe, dont son téléphone n'a encore aucune feuille.
  const telCamille = await ouvrir('camille', TEL, camille, { classes: [gpme.chezUnResponsable('adjoint')], moi: { prenom: 'Camille', nom: 'Mercier' } });
  await telCamille.locator('h1', { hasText: 'À compléter' }).waitFor();
  const auDebut = await reponse(telCamille);
  await telCamille.click('[data-geste="mesCours"]');
  await telCamille.locator('main [data-geste="creer"]').waitFor();
  const uneSeule = await textes(telCamille.locator('main .rangee'));
  await telCamille.locator('main .rangee').click();
  await telCamille.locator('.onglets').waitFor();
  await telCamille.click('[data-geste="retour"]');
  await telCamille.locator('h1', { hasText: 'Classes' }).waitFor();
  verifier(auDebut === 'Pas encore de feuille Rien ne manque.' && uneSeule.join() === 'BTS GPME 1 pas encore de feuille', `avec une seule classe et aucune feuille, le bureau le dit, et « Créer une classe » reste à portée (${auDebut} ; ${uneSeule.join()})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
