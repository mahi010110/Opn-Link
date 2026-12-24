// Un apprenant, au bureau du centre. Mardi 17 novembre, 15 h 20 : Sandrine n'a pas de souris. Elle cherche
// Karim, dont elle écrit mal le nom, lit tout ce que le centre sait de lui, et le relance, lui seul. Le
// téléphone de Karim le dit, et Awa, sa formatrice, voit à qui la relance est allée. Puis la même recherche,
// sur la tablette de Nadia, qui devient un téléphone.
//
// npm run construire, puis npm run bureau-apprenant.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, agrandir, boiteDe, capturer, capturerLEchec, choisirUnFichier, coeur, conclure, horloge, jusqua, lancerLeNavigateur, leChemin, leFocus, net, ouvrirUnAppareil, pdfEcrit } from './banc.mjs';
import { auSuivi, publierSur, regler, seTient, serveur, tabuler, textes, uneClasse, verifier } from './banc.mjs';

const TABLETTE = { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
/// Un jour de cours de 2026, à l'heure de Paris.
const le = (date, heure = '10:00') => new Date(`2026-${date}T${heure}:00${date > '10-24' ? '+01:00' : '+02:00'}`).getTime();
regler(new Date(le('11-17', '15:20')));
const relais = await lancerRelais(0, { horloge });
const navigateur = await lancerLeNavigateur();

const [sandrine, nadia, awa, julien, karim, noah, ...autres] = Array.from({ length: 41 }, () => new coeur.Appareil());
const AU_CENTRE = [['Sandrine', 'Robert', sandrine, 'centre'], ['Nadia', 'Colin', nadia, 'centre']];
const AWA = ['Awa', 'Diallo', awa];
const JULIEN = ['Julien', 'Morel', julien];
const classe = (nom, chef, apprenants, reglages = []) => {
  const qui = [chef, ...AU_CENTRE];
  const faite = uneClasse(nom, qui, apprenants, le('09-28', '09:00'));
  const porte = faite.signerLaPorte(qui, le('09-28', '09:01'), reglages);
  return { ...faite, porte, chef: chef[2], apprenants, chezUnResponsable: (role) => ({ ...faite.chezUnResponsable(role), porte }), chezUnApprenant: (a) => ({ ...faite.chezUnApprenant(a), porte }) };
};
const NOMS = 'Léa Martin, Zoé Perrin, Chloé Bernard, Yanis Haddad, Inès Roux, Tom Garcia, Rayan Cherif, Mathis Leroy, Clara Besson, Samir El Amrani, Lou Ferrand, Jules Carré'.split(', ').map((nom, n) => [nom.split(' ')[0], nom.split(' ').slice(1).join(' '), autres[n]]);
const QUESTIONS = ['nombre Candidatures envoyées', 'nombre Entretiens'];
const meca = classe('CAP Mécanique 1', AWA, [['Karim', 'Benali', karim], ['Noah', 'Petit', noah], ...NOMS.slice(0, 5)]);
// Un autre apprenant s'appelle aussi Léa Martin, dans la classe dont on suit la recherche.
const [, , leaDeSio] = ['Léa', 'Martin', autres[12]];
const sio = classe('BTS SIO 2', JULIEN, [...NOMS.slice(5), ['Léa', 'Martin', leaDeSio]], [coeur.regler_la_recherche('alternance', 1, '2026-11-02', QUESTIONS)]);
// Plus de réponses que la liste n'en montre.
const PRENOMS = 'Sarah, Emma, Nathan, Hugo, Manon, Adam, Jade, Ilyes, Sofia, Louis, Lucas, Camille, Enzo, Aya, Lina, Mehdi, Nina, Maya, Arthur, Salomé, Oscar, Paul'.split(', ');
const gpme = classe('BTS GPME 1', JULIEN, PRENOMS.map((prenom, n) => [prenom, 'Moreau', autres[13 + n]]));

const ecrireA = (cles, code, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);
const lettresDe = (cles, sorte) =>
  relais.gardes
    .filter((e) => e.tags.some(([t, v]) => t === 'x' && v === boiteDe(cles)))
    .map((e) => JSON.parse(cles.ouvrir(e.content)))
    .filter((l) => l.t === sorte);
const responsablesDe = (c) => [sandrine, nadia, c.chef];

/// Une semaine sur deux au centre, les lundis et les mardis.
const ABSENTS = { '2026-10-06 apres-midi': [karim, noah], '2026-11-02 matin': [karim], '2026-11-02 apres-midi': [karim], '2026-11-17 matin': [karim, autres[1]] };
for (const jour of ['10-05', '10-06', '10-19', '10-20', '11-02', '11-03', '11-16', '11-17'])
  for (const demi of ['matin', 'apres-midi'])
    for (const c of [meca, sio]) {
      if (jour === '11-17' && demi === 'apres-midi') continue;
      const absents = ABSENTS[`2026-${jour} ${demi}`] ?? [];
      const debut = le(jour, demi === 'matin' ? '09:02' : '13:32');
      const appel = c.tenirLAppel(c.chef, `2026-${jour}`, demi, debut, c.apprenants.filter(([, , a]) => !absents.includes(a)).map(([, , a], n) => [a, 'reseau', n]));
      appel.clore(debut + 18 * 60_000);
      for (const a of responsablesDe(c)) await ecrireA(a, c.code, { t: 'feuille', porte: c.porte, journal: appel.journal() });
    }
for (const [date, demi, quand] of [['2026-10-06', 'apres-midi', le('10-07')], ['2026-11-02', 'matin', le('11-03')]])
  for (const a of responsablesDe(meca)) await ecrireA(a, meca.code, { t: 'justification', justification: karim.justifier(meca.code, date, demi, 'transport', undefined, quand) });

const PDF = coeur.nouveau_fichier('reglement.pdf', 'application/pdf', new TextEncoder().encode('%PDF-1.4'));
const rendus = (eux, quand) => Object.fromEntries(eux.map((a) => [a.cle(), { quand, rendu: quand }]));
/// Une demande, ou un document à signer, tels qu'un responsable les garde.
const parti = (titre, avant, quand, { aSigner, aGarder, ...plus }) => {
  const id = coeur.nouvel_identifiant();
  const commun = { id, par: sandrine.cle(), quand, arrivee: quand, titre, avant, ...plus };
  if (!aSigner && !aGarder) return { ...commun, texte: sandrine.demander(meca.code, id, 'classe', avant, titre, undefined, quand, quand) };
  const texte = sandrine.envoyer_document(meca.code, id, coeur.nouvel_identifiant(), 'classe', aSigner ? 'a-signer' : 'a-garder', avant, titre, PDF, quand, quand);
  const { envoi, fichier } = coeur.lire_document(meca.code, texte, [sandrine.cle()]);
  return { ...commun, texte, envoi, fichier, aSigner: !!aSigner, publie: 1 };
};
const LES_AUTRES = NOMS.slice(0, 5).map(([, , a]) => a);
const documents = [
  parti('Règlement intérieur', '2026-10-09', le('10-05'), { aSigner: true, signatures: rendus([karim, noah, ...LES_AUTRES], le('10-06')) }),
  parti('Convention de formation', '2026-11-20', le('11-12'), { aSigner: true, signatures: rendus(LES_AUTRES, le('11-13')) }),
  parti('Emploi du temps', undefined, le('11-02'), { aGarder: true }),
];
const demandesSuivies = [
  parti('Attestation d’assurance', '2026-11-12', le('11-03'), { reponses: rendus(LES_AUTRES, le('11-04')) }),
  parti('Taille de la tenue d’atelier', undefined, le('10-05'), { reponses: rendus([karim, noah, ...LES_AUTRES], le('10-08')) }),
];
// L'absence de ce matin, telle que le téléphone de Karim la tient de l'appel.
const CE_MATIN = { seance: coeur.seance(meca.code, '2026-11-17', 'matin'), date: '2026-11-17', demi: 'matin', etat: 'clos', quand: le('11-17', '09:20'), par: awa.cle() };
const ARRET = pdfEcrit(['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>']);
const tuteur = { cle: karim.cle(), quand: le('10-02'), secret: coeur.nouvelle_cle_de_tuteur(), mail: 'c.besson@atelier-exemple.fr' };
const chez = (c, role) => ({ ...c.chezUnResponsable(role), ...(c === meca ? { documents, demandesSuivies, tuteurs: [tuteur] } : {}) });

const ouvrir = async (nom, options, cles, stockage) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles.secrets(), liste: { principaux: [relais.url], secours: [] }, stockage });
  page.setDefaultTimeout(12_000);
  return page;
};
/// Ce que montre la page d'un apprenant : ses présences à gauche, puis ses documents et ses demandes.
const sesSemaines = (page) => textes(page.locator('.deux .bloc').first().locator('.liste > *'));
const sesEnvois = (page) => textes(page.locator('.tableau [role="row"]'));
const envoi = (page, titre) => page.locator('.tableau [role="row"]', { hasText: titre });
const trouves = (page) => textes(page.locator('#trouves .rangee'));
const touches = (page) => textes(page.locator('.chemin > button'));
/// Ce qui a le focus se voit, et une touche du clavier est écrite sur ce qu'elle commande.
const sansTrait = [];
const jusquA = async (page, selecteur) => sansTrait.push(...(await tabuler(page, selecteur)));
const muettes = async (page) => {
  const ecrites = { '/': '/', Backspace: 'Retour arr.', Enter: 'Entrée' };
  const vues = await page.locator('[aria-keyshortcuts]').evaluateAll((e) => e.map((x) => [x.ariaKeyShortcuts, x.querySelector('kbd')?.textContent]));
  return vues.filter(([touche, ecrite]) => ecrites[touche] !== ecrite).map(([touche]) => touche);
};

try {
  const classes = [chez(meca, 'adjoint'), chez(sio, 'adjoint'), chez(gpme, 'adjoint')];
  const ordi = await ouvrir('sandrine', ORDI, sandrine, { classes, moi: { prenom: 'Sandrine', nom: 'Robert' } });
  const clavier = ordi.keyboard;
  await jusqua(async () => (await ordi.locator('.manques > div').count()) === 6, 'les six lignes');
  await seTient(ordi, '278-bureau-ordinateur-chercher-ici', '« À compléter », avec « Chercher un nom »', 32);
  await clavier.press('Backspace');
  await clavier.press('Control+/');
  verifier((await leChemin(ordi)) === 'Centre Exemple › À compléter' && !(await ordi.locator('.chemin a').count()) && !(await muettes(ordi)).length, 'tout en haut du chemin, « Retour arr. » ne fait rien, et « / » est écrite sur « Chercher un nom »');

  // Le nom, même mal écrit.
  await clavier.press('/');
  await ordi.locator('#nom-cherche').waitFor();
  const auDebut = [await leChemin(ordi), await ordi.evaluate(() => document.activeElement.id), await ordi.locator('#combien').innerText(), await ordi.locator('.cote .ici').count()];
  verifier(auDebut.join(', ') === 'Centre Exemple › Chercher un nom, nom-cherche, Parmi 37 apprenants., 0', `« / » ouvre « Chercher un nom », prêt à taper (${auDebut.join(', ')})`);
  const pour = async (nom) => {
    await ordi.fill('#nom-cherche', nom);
    return [await ordi.locator('#combien').innerText(), ...(await trouves(ordi)).map((t) => t.replace(' Entrée', ''))].join(' | ');
  };
  const cherches = {
    e: 'Parmi 37 apprenants.',
    lea: '2 apprenants | Léa Martin BTS SIO 2 | Léa Martin CAP Mécanique 1',
    'martin léa': '2 apprenants | Léa Martin BTS SIO 2 | Léa Martin CAP Mécanique 1',
    'EL AMRANI': '1 apprenant | Samir El Amrani BTS SIO 2',
    be: '3 apprenants | Karim Benali CAP Mécanique 1 | Chloé Bernard CAP Mécanique 1 | Clara Besson BTS SIO 2',
    in: '6 apprenants | Inès Roux CAP Mécanique 1 | Léa Martin BTS SIO 2 | Léa Martin CAP Mécanique 1 | Lina Moreau BTS GPME 1 | Nina Moreau BTS GPME 1 | Zoé Perrin CAP Mécanique 1',
    'jade more': '1 apprenant | Jade Moreau BTS GPME 1',
    benalli: 'Personne de ce nom. Peut-être : | Karim Benali CAP Mécanique 1',
    kairm: 'Personne de ce nom. Peut-être : | Karim Benali CAP Mécanique 1',
    bnal: 'Personne de ce nom. Peut-être : | Karim Benali CAP Mécanique 1',
    garssia: 'Personne de ce nom. Peut-être : | Tom Garcia BTS SIO 2',
    'yanis hadad': 'Personne de ce nom. Peut-être : | Yanis Haddad CAP Mécanique 1',
    'karim roux': 'Personne de ce nom dans tes classes.',
    pti: 'Personne de ce nom dans tes classes.',
  };
  const autrement = [];
  for (const [nom, attendu] of Object.entries(cherches)) {
    const vu = await pour(nom);
    if (vu !== attendu) autrement.push(`${nom} : ${vu}`);
  }
  verifier(!autrement.length, `sans accent, dans le désordre, au milieu d’un nom ou mal écrit, « Chercher un nom » trouve (${autrement.join(' / ') || Object.keys(cherches).join(', ')})`);
  const beaucoup = await pour('moreau');
  verifier(beaucoup.startsWith('22 apprenants, dont voici les premiers. Tape la suite du nom. | Adam Moreau BTS GPME 1') && (await trouves(ordi)).length === 20, `au-delà de vingt, l’écran dit de taper la suite (${beaucoup.slice(0, 90)}…)`);

  await ordi.fill('#nom-cherche', 'benalli');
  await clavier.press('End');
  await clavier.type('/x');
  await clavier.press('Backspace');
  await clavier.press('Backspace');
  verifier((await ordi.inputValue('#nom-cherche')) === 'benalli' && !(await muettes(ordi)).length, 'dans le champ, « / » s’écrit, et « Retour arr. » efface');
  await seTient(ordi, '279-bureau-ordinateur-chercher', '« Chercher un nom »', 32);

  // Sa page.
  await clavier.press('Enter');
  await ordi.locator('.deux').waitFor();
  await seTient(ordi, '280-bureau-ordinateur-apprenant', 'La page de Karim', 32);
  const ouverte = [await leChemin(ordi), await leFocus(ordi), net(await ordi.locator('.cote .ici').innerText()).slice(0, 15), net(await ordi.locator('.reponse').innerText())].join(' ; ');
  verifier(ouverte === 'Centre Exemple › Chercher un nom › Karim Benali ; titre Karim Benali ; CAP Mécanique 1 ; Karim Benali CAP Mécanique 1 · tuteur : c.besson@atelier-exemple.fr' && !(await muettes(ordi)).length, `« Entrée » ouvre le premier (${ouverte})`);
  verifier(/^ses présences · son tuteur les voit, sans les motifs$/i.test(await ordi.locator('.deux .etiquette').first().innerText()), 'au-dessus de ses absences, l’écran dit ce que son tuteur en voit (règle 2)');
  const semaines = await sesSemaines(ordi);
  verifier(
    semaines.join(' / ') ===
      [
        'Absence mardi 17, matin pas justifiée · entreprise pas prévenue Prévenir l’entreprise',
        '9 au 13 nov. pas de cours',
        '2 au 6 nov. 2 absences, 1 justifiée',
        'Absence lundi 2, matin justifiée · transport · entreprise pas prévenue Prévenir l’entreprise',
        'Absence lundi 2, après-midi pas justifiée · entreprise pas prévenue Prévenir l’entreprise',
        '26 au 30 oct. pas de cours',
        '19 au 23 oct. aucune absence',
        '12 au 16 oct. pas de cours',
        '5 au 9 oct. 1 absence justifiée',
        'Absence mardi 6, après-midi justifiée · transport · entreprise pas prévenue Prévenir l’entreprise',
        '28 sept. au 2 oct. pas de cours',
      ].join(' / '),
    `à gauche, ses semaines et ses absences (${semaines.join(' / ')})`,
  );
  const envois = await sesEnvois(ordi);
  verifier(
    envois.join(' / ') === ['Attestation d’assurance en retard, depuis le jeu. 12 nov.', 'Convention de formation avant ven. 20 nov.', 'Taille de la tenue d’atelier reçue le jeu. 8 oct.', 'Règlement intérieur signé le mar. 6 oct.'].join(' / '),
    `à droite, ce qu’il doit, puis ce qu’il a rendu, sans l’emploi du temps qu’on lui a donné (${envois.join(' / ')})`,
  );
  await ordi.locator('.fen-etat', { hasText: /^\s*4 absences depuis le lun\. 28 sept\. · 1 demande en retard\s*$/ }).waitFor();
  verifier((await touches(ordi)).join() === 'Relancer,Lui écrire', 'en bas, les faits ; en haut, « Relancer » et « Lui écrire »');

  // « Relancer » : lui seul, pour tout ce qu'il doit.
  const telAwa = await ouvrir('awa', TEL, awa, { classes: [chez(meca, 'chef')], moi: { prenom: 'Awa', nom: 'Diallo' } });
  const telKarim = await ouvrir('karim', TEL, karim, { classes: [{ ...meca.chezUnApprenant(meca.membres[0]), annoncesAppel: [CE_MATIN] }], moi: { prenom: 'Karim', nom: 'Benali' } });
  await jusquA(ordi, '.chemin [data-geste="relancer"]');
  await clavier.press('Enter');
  await envoi(ordi, 'Attestation d’assurance').getByText('relance à 15 h 20').waitFor();
  await jusqua(() => lettresDe(karim, 'relance').length && lettresDe(karim, 'relance-demande').length, 'les deux relances chez Karim');
  const apres = [await touches(ordi), await leFocus(ordi), await sesEnvois(ordi)].flat().join(' / ');
  verifier(
    apres.startsWith('Lui écrire / Lui écrire / Attestation d’assurance en retard, depuis le jeu. 12 nov. relance à 15 h 20 / Convention de formation avant ven. 20 nov. relance à 15 h 20 / Taille') && lettresDe(karim, 'relance').length === 1 && !lettresDe(noah, 'relance').length && !lettresDe(noah, 'relance-demande').length,
    `« Relancer » écrit à Karim pour sa demande et son document, et à personne d’autre (${apres})`,
  );
  await telKarim.getByText('redemandé par Sandrine Robert').first().waitFor();
  await capturer(telKarim, '281-apprenant-redemande');

  // Le document, depuis sa page. La relance d'une seule personne laisse relancer les autres.
  await jusquA(ordi, '.ouvre[data-geste="document"]');
  await clavier.press('Enter');
  await ordi.getByText('Relance le').waitFor();
  const leDocument = [await leChemin(ordi), net(await ordi.getByText('Relance le').innerText()), ...(await touches(ordi))].join(' ; ');
  verifier(leDocument.startsWith('Centre Exemple › Chercher un nom › Karim Benali › Document ; Relance le mar. 17 nov., 15 h 20, à Karim Benali. ; Relancer Noah Petit'), `un document s’ouvre de sa page, et dit à qui la relance est allée (${leDocument})`);
  await clavier.press('Backspace');
  await ordi.locator('.deux').waitFor();
  verifier((await leFocus(ordi)) === 'Convention de formation', '« Retour arr. » ramène à sa page, au document qu’on avait ouvert');
  await auSuivi(telAwa);
  await telAwa.locator('main .rangee', { hasText: 'Convention de formation' }).click();
  await telAwa.getByText('par Sandrine Robert, à Karim Benali.').waitFor();
  verifier(net(await telAwa.locator('.touche').innerText()) === 'Relancer Noah Petit', 'Awa le voit aussi, et peut encore relancer Noah');

  // Le mail à l'entreprise, le tuteur, un message.
  await jusquA(ordi, '[data-geste="prevenir"]');
  await clavier.press('Enter');
  await ordi.locator('.a-completer', { hasText: 'Absence mardi 17, matin' }).getByText('mail préparé à 15 h 20').waitFor();
  await jusquA(ordi, '#tuteur');
  await clavier.press('Enter');
  await ordi.locator('.chemin h2', { hasText: 'Tuteur' }).waitFor();
  const chezLeTuteur = await leChemin(ordi);
  await clavier.press('Backspace');
  await ordi.locator('.deux').waitFor();
  verifier(chezLeTuteur === 'Centre Exemple › Chercher un nom › Karim Benali › Tuteur' && (await leFocus(ordi)).startsWith('c.besson@atelier-exemple.fr'), `le mail à l’entreprise se prépare de sa page, et son tuteur s’y ouvre (${chezLeTuteur})`);
  await jusquA(ordi, '.chemin [data-geste="ecrire"]');
  await clavier.press('Enter');
  await jusquA(ordi, '#message');
  await clavier.type('Bonjour /x');
  await clavier.press('Backspace');
  verifier((await ordi.inputValue('#message')) === 'Bonjour /' && !(await ordi.locator('.chemin kbd').count()), 'pendant qu’on écrit, le chemin n’a pas de touche');
  await jusquA(ordi, '.chemin [data-geste="retour"]');
  await clavier.press('Enter');
  await ordi.locator('.deux').waitFor();

  // Karim justifie son absence. Le justificatif s'ouvre de sa page, et s'y referme.
  await telKarim.click('[data-geste="presences"]');
  await telKarim.click('[data-geste="ouvrir"][data-date="2026-11-17"]');
  await telKarim.check('input[value="transport"]');
  await choisirUnFichier(telKarim, '[data-geste=joindre]', 'bus.pdf', ARRET);
  await telKarim.locator('.fichier').waitFor();
  await telKarim.click('.touche[data-geste="envoyer"]');
  await ordi.locator('[data-geste="voir"]').waitFor();
  await jusquA(ordi, '[data-geste="voir"]');
  const justifiee = await leFocus(ordi);
  await clavier.press('Enter');
  await ordi.locator('.chemin h2', { hasText: 'Justificatif' }).waitFor();
  const leJustificatif = await leChemin(ordi);
  await clavier.press('Backspace');
  await ordi.locator('.deux').waitFor();
  verifier(
    justifiee === 'Absence mardi 17, matinjustifiée · transport · justificatif · mail préparé à 15 h 20' && leJustificatif === 'Centre Exemple › Chercher un nom › Karim Benali › Justificatif' && (await leFocus(ordi)) === justifiee,
    `le justificatif de Karim arrive sur sa page, s’y ouvre et s’y referme (${justifiee} ; ${leJustificatif})`,
  );

  // « Relancer Noah », de « À compléter » : Karim n'est pas relancé deux fois.
  await jusquA(ordi, '.cote [data-geste="bureau"]');
  await clavier.press('Enter');
  await ordi.locator('.manques').waitFor();
  const [aNoah] = await textes(ordi.locator('.manques > div', { hasText: 'Convention de formation' }));
  await jusquA(ordi, `#relancer-${documents[1].id}`);
  await clavier.press('Enter');
  await jusqua(() => lettresDe(noah, 'relance').length === 1, 'la relance chez Noah');
  verifier(aNoah.endsWith('2 sur 7 n’ont pas signé Relancer Noah Petit') && lettresDe(karim, 'relance').length === 1, `au bureau, il ne reste que Noah à relancer, et Karim n’est pas relancé deux fois (${aNoah})`);

  // Le nom tapé reste au retour d'une page, et s'oublie quand on cherche à nouveau.
  await clavier.press('/');
  await clavier.type('lea');
  await jusquA(ordi, '[data-geste="quelquUn"]');
  await clavier.press('Enter');
  await ordi.locator('.deux').waitFor();
  await seTient(ordi, '282-bureau-ordinateur-apprenant-recherche', 'La page de Léa, dont on suit la recherche', 32);
  const saRecherche = net(await ordi.locator('.deux > .bloc').last().locator('.bloc').first().innerText());
  await jusquA(ordi, '.chemin [data-geste="relancer"]');
  await clavier.press('Enter');
  await ordi.getByText('Relance le mar. 17 nov., 15 h 20.').waitFor();
  await jusqua(() => lettresDe(leaDeSio, 'relance-recherche').length === 1, 'la relance de Léa');
  verifier(
    /^Sa recherche Sans nouvelles depuis 2 semaines$/i.test(saRecherche) && ![...autres.filter((a) => a !== leaDeSio)].some((a) => lettresDe(a, 'relance-recherche').length),
    `celle de BTS SIO 2 est relancée pour sa recherche, elle seule (${saRecherche})`,
  );
  await clavier.press('Backspace');
  await ordi.locator('#nom-cherche').waitFor();
  const revenue = [await ordi.inputValue('#nom-cherche'), await leFocus(ordi)].join(', ');
  await clavier.press('/');
  verifier(revenue.startsWith('lea, Léa Martin') && (await ordi.inputValue('#nom-cherche')) === '' && (await ordi.evaluate(() => document.activeElement.id)) === 'nom-cherche', `« Retour arr. » rend la recherche et son résultat, et « / » en commence une autre (${revenue})`);

  // Une classe, de la colonne : ses présences aux flèches, et ses membres.
  await jusquA(ordi, `.cote [data-code="${meca.code}"]`);
  await clavier.press('Enter');
  await ordi.locator('[role="grid"]').waitFor();
  await jusquA(ordi, '[role="grid"] *');
  await clavier.press('ArrowLeft');
  const jourChoisi = await leFocus(ordi);
  await clavier.press('Enter');
  await ordi.locator('.chemin h2', { hasText: 'Feuille' }).waitFor();
  await clavier.press('Backspace');
  await ordi.locator('[role="grid"]').waitFor();
  verifier((await leFocus(ordi)) === jourChoisi && (await leChemin(ordi)) === 'Centre Exemple › CAP Mécanique 1', `une feuille s’ouvre avec les flèches et « Entrée », et se referme avec « Retour arr. » (${jourChoisi})`);
  await jusquA(ordi, '[data-onglet="membres"]');
  await clavier.press('Enter');
  await jusquA(ordi, `[data-geste="apprenant"][data-cle="${noah.cle()}"]`);
  await clavier.press('Enter');
  await ordi.locator('.deux').waitFor();
  const parLesMembres = await leChemin(ordi);
  await clavier.press('Backspace');
  await ordi.locator('.onglets').waitFor();
  verifier(parLesMembres === 'Centre Exemple › CAP Mécanique 1 › Noah Petit' && (await leFocus(ordi)).startsWith('Noah Petit'), `« Membres » ouvre la page de chacun (${parLesMembres})`);

  // De sa conversation, la même page, sans « Lui écrire ».
  await jusquA(ordi, '.barre [data-geste="messages"]');
  await clavier.press('Enter');
  await jusquA(ordi, '#chercher');
  await clavier.type('noah');
  await jusquA(ordi, '#resultats .rangee');
  await clavier.press('Enter');
  await jusquA(ordi, '[data-geste="sesPresences"]');
  await clavier.press('Enter');
  await ordi.locator('.deux').waitFor();
  const deSaConversation = [await leChemin(ordi), ...(await touches(ordi))].join(' ; ');
  await clavier.press('Backspace');
  await ordi.locator('#message').waitFor();
  verifier(deSaConversation === 'Centre Exemple › Messages › Conversation › Noah Petit ; Relancer', `« Sa semaine », dans une conversation, ouvre la même page (${deSaConversation})`);
  verifier(!sansTrait.length, `tout ce qui prend le focus le montre, d’un trait de 2 pixels (${sansTrait.join(', ') || 'partout'})`);

  // La tablette de Nadia, couchée : la recherche et la page s'ouvrent à droite, et laissent « À compléter ».
  const tab = await ouvrir('nadia', TABLETTE, nadia, { classes, moi: { prenom: 'Nadia', nom: 'Colin' } });
  const aDroite = tab.locator('[data-place="ouverte"]');
  const fenetres = async () => (await tab.locator('.plan > .fen .barre-titre').allTextContents()).join(', ');
  await tab.click(`.cote [data-code="${sio.code}"]`);
  await aDroite.locator('.barre-titre', { hasText: 'BTS SIO 2' }).waitFor();
  const dAbord = await fenetres();
  await tab.click('.outils [data-geste="chercher"]');
  await tab.fill('#nom-cherche', 'benalli');
  await tab.keyboard.press('Enter');
  await seTient(tab, '283-bureau-tablette-couchee-chercher', '« Chercher un nom », sur une tablette couchée');
  verifier((await fenetres()) === 'Le bureau, À compléter, Chercher un nom' && (await tab.evaluate(() => document.activeElement === document.body)) && !(await tab.locator('kbd, [aria-keyshortcuts]').count()), 'à la tablette, « Entrée » referme le clavier, et aucune touche n’est écrite');
  await tab.click('[data-geste="quelquUn"]');
  await aDroite.locator('h2', { hasText: 'Karim Benali' }).waitFor();
  await aDroite.getByText('relance à 15 h 20').first().waitFor();
  await seTient(tab, '284-bureau-tablette-couchee-apprenant', 'La page de Karim, sur une tablette couchée');
  const enBref = await textes(aDroite.locator('main .bloc'));
  verifier(
    enBref.at(-1) === 'À RENDRE Attestation d’assurance à faire · en retard · avant jeu. 12 nov. · relance à 15 h 20 Convention de formation à signer · avant ven. 20 nov. · relance à 15 h 20' && (await textes(tab.locator('.bas .touche'))).join() === 'Lui écrire' && (await tab.locator('.cote .ici').innerText()).startsWith('CAP Mécanique 1'),
    `… et la page, plus étroite, dit la même chose à Nadia (${enBref.join(' / ')})`,
  );
  await tab.click('.bas [data-geste="retour"]');
  await tab.locator('#nom-cherche').waitFor();
  const deNouveau = [await tab.inputValue('#nom-cherche'), await leFocus(tab)].join(', ');
  await tab.click('.bas [data-geste="retour"]');
  await tab.locator('.onglets').waitFor();
  verifier(dAbord === 'Le bureau, À compléter, BTS SIO 2' && deNouveau.startsWith('benalli, Karim Benali') && (await fenetres()) === dAbord, `« Retour » rend la recherche, puis la classe d’où elle s’est ouverte (${deNouveau} ; ${await fenetres()})`);
  await tab.click('.cote [data-geste="messages"]');
  await tab.fill('#chercher', 'noah');
  await tab.click('#resultats .rangee');
  await tab.locator('#message').waitFor();
  const conversation = await fenetres();
  await tab.click('.bas [data-geste="retour"]');
  await tab.locator('#chercher').waitFor();
  const auxMessages = await leFocus(tab);
  await tab.click('.bas [data-geste="retour"]');
  await tab.locator('.onglets').waitFor();
  verifier(conversation === 'Le bureau, À compléter, Noah Petit' && auxMessages.startsWith('Noah Petit') && (await fenetres()) === dAbord, `« Messages » aussi, après une conversation d’une autre classe (${conversation} ; ${auxMessages} ; ${await fenetres()})`);

  // Un téléphone : « Chercher un nom » est dans « Classes ».
  await tab.setViewportSize({ width: 390, height: 844 });
  await tab.emulateMedia({ colorScheme: 'dark' });
  for (const titre of ['Classes', 'À compléter']) {
    await tab.click('[data-geste="retour"]');
    await tab.locator('h1', { hasText: titre }).waitFor();
  }
  await tab.click('[data-geste="mesCours"]');
  await tab.click('[data-geste="chercher"]');
  await tab.fill('#nom-cherche', 'benalli');
  await tab.keyboard.press('Enter');
  await seTient(tab, '285-bureau-telephone-chercher', '« Chercher un nom », au téléphone, en sombre');
  await tab.click('[data-geste="quelquUn"]');
  await tab.locator('h1', { hasText: 'Karim Benali' }).waitFor();
  await seTient(tab, '286-bureau-telephone-apprenant', 'La page de Karim, au téléphone, en sombre');
  const remontees = [];
  for (const titre of ['Chercher un nom', 'Classes', 'À compléter']) {
    await tab.goBack();
    await tab.locator('h1', { hasText: titre }).waitFor();
    remontees.push(await leFocus(tab));
  }
  verifier(remontees.join(', ') === 'Karim BenaliCAP Mécanique 1, Chercher un nom, Classes' && (await tab.evaluate(() => history.state?.ouvertes ?? 0)) === 0, `le retour du téléphone referme la page, la recherche, puis « Classes » (${remontees.join(', ')})`);
  await tab.click('[data-geste="mesCours"]');
  await tab.click('[data-geste="chercher"]');
  await tab.fill('#nom-cherche', 'moreau');
  const grand = await agrandir(tab, '287-bureau-telephone-chercher-200');
  await tab.fill('#nom-cherche', 'benalli');
  await tab.click('[data-geste="quelquUn"]');
  verifier(grand && (await agrandir(tab, '287b-bureau-telephone-apprenant-200')), 'le texte agrandi à 200 %, à 360 pixels : rien ne sort de l’écran');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
