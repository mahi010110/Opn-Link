// La classe entière, à l'ordinateur : une ligne par apprenant, une colonne par chose. « Suivi » dit qui a
// signé et répondu, « Présences » qui était là, et « Tableau » où en est chacun. Awa a vingt-cinq
// apprenants, et se sert du clavier. Une signature et une feuille arrivent pendant qu'elle est dans une
// grille. Sur la tablette de Julien, les mêmes onglets gardent leurs listes. À la taille d'un téléphone,
// « Retour » le ramène à la ligne qu'il avait ouverte.
//
// npm run construire, puis npm run grilles.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, avancer, boiteDe, capturer, capturerLEchec, coeur, conclure, defilerJusqua, horloge, jusqua, laColonne, lancerLeNavigateur, ouvrirUnAppareil, publierSur, regler } from './banc.mjs';
import { seRecouvrent, serveur, tabuler, texteDe, tientEnLargeur, uneClasse, verifier } from './banc.mjs';

const TABLETTE = { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const JOUR = 86_400_000;
/// Un jour de cours de 2026, à l'heure de Paris.
const le = (date, heure = '10:00') => new Date(`2026-${date}T${heure}:00${date > '10-24' ? '+01:00' : '+02:00'}`).getTime();
regler(new Date(le('11-17', '14:20')));
const relais = await lancerRelais(0, { horloge });
const navigateur = await lancerLeNavigateur();

const NOMS =
  'Chloé Bernard, Rayan Cherif, Sarah Colin, Emma Dubois, Nathan Faure, Hugo Fontaine, Tom Garcia, Manon Girard, Yanis Haddad, Adam Koné, Jade Lambert, Mathis Leroy, Ilyes Mansouri, Léa Martin, Sofia Mendes, Louis Meyer, Lucas Moreau, Zoé Perrin, Noah Petit, Camille Robin, Enzo Rossi, Inès Roux, Aya Traoré, Lina Vidal'
    .split(', ')
    .map((nom) => nom.split(' '));
const [awa, julien, maelle] = Array.from({ length: 3 }, () => new coeur.Appareil());
const eux = NOMS.map(([prenom, nom]) => [prenom, nom, new coeur.Appareil()]);
const qui = (nom) => eux.find(([p, n]) => `${p} ${n}` === nom)[2];
const responsables = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]];
// La classe s'est faite fin octobre, dans le désordre. Maëlle est entrée hier.
const classe = uneClasse('BTS SIO 2', responsables, [...eux].reverse(), le('10-26', '09:00'));
const { code } = classe;
const membres = [...classe.membres, classe.accepter(['Maëlle', 'Caron', maelle], le('11-16', '09:00'))];
const QUESTIONS = ['nombre Candidatures envoyées', 'nombre Réponses reçues', 'nombre Entretiens'];
const porte = classe.signerLaPorte(responsables, le('10-26', '09:01'), [coeur.regler_la_recherche('alternance', 1, '2026-10-26', QUESTIONS)]);

const PDF = coeur.nouveau_fichier('reglement.pdf', 'application/pdf', new TextEncoder().encode('%PDF-1.4'));
const rendus = (noms, quand) => Object.fromEntries(noms.map((nom) => [qui(nom).cle(), { quand, rendu: quand }]));
const tousSauf = (noms, quand) => rendus(eux.map(([p, n]) => `${p} ${n}`).filter((nom) => !noms.includes(nom)), quand);
/// Une demande, ou un document à signer, tels qu'un responsable les garde.
const parti = (titre, avant, quand, { aSigner, pour, ...plus }) => {
  const id = coeur.nouvel_identifiant();
  const a = pour ? 'personnes' : 'classe';
  const commun = { id, par: awa.cle(), quand, arrivee: quand, titre, avant, pour: pour?.map((nom) => qui(nom).cle()), ...plus };
  if (!aSigner) return { ...commun, texte: awa.demander(code, id, a, avant, titre, undefined, quand, quand) };
  const texte = awa.envoyer_document(code, id, coeur.nouvel_identifiant(), a, 'a-signer', avant, titre, PDF, quand, quand);
  const { envoi, fichier } = coeur.lire_document(code, texte, [awa.cle()]);
  return { ...commun, texte, envoi, fichier, aSigner, publie: 1 };
};
const CONTRAT = ['Chloé Bernard', 'Rayan Cherif', 'Sarah Colin', 'Emma Dubois', 'Nathan Faure'];
const reglement = parti('Règlement intérieur', '2026-11-20', le('11-10'), { aSigner: true, signatures: tousSauf(['Rayan Cherif', 'Tom Garcia', 'Noah Petit', 'Inès Roux', 'Lina Vidal'], le('11-11')) });
const documents = [
  reglement,
  parti('Charte informatique', '2026-11-13', le('11-05'), { aSigner: true, signatures: tousSauf(['Rayan Cherif', 'Noah Petit'], le('11-06')) }),
  parti('Convention de Léa', undefined, le('11-12'), { aSigner: true, pour: ['Léa Martin'], signatures: {} }),
];
const demandesSuivies = [
  parti('Contrat d’apprentissage', '2026-11-10', le('11-03'), { pour: CONTRAT, reponses: rendus(CONTRAT, le('11-04')) }),
  parti('Attestation de responsabilité civile', '2026-11-20', le('11-09'), { reponses: tousSauf(['Emma Dubois', 'Adam Koné', 'Noah Petit', 'Enzo Rossi', 'Inès Roux'], le('11-10')) }),
];

const ouvrir = async (nom, cles, options, role, moi) => {
  const stockage = { classes: [{ ...classe.chezUnResponsable(role), porte, membres, documents, demandesSuivies }], moi };
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles.secrets(), liste: { principaux: [relais.url], secours: [] }, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const ecrireA = (cles, lettre, jours = 30) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })), jours);
const auxResponsables = (lettre) => Promise.all([awa, julien].map((r) => ecrireA(r, lettre)));
const lettresDe = (cles, sorte) =>
  relais.gardes
    .filter((e) => e.tags.some(([t, v]) => t === 'x' && v === boiteDe(cles)))
    .map((e) => JSON.parse(cles.ouvrir(e.content)))
    .filter((l) => l.t === sorte);

/// La feuille close d'une demi-journée, où tout le monde est là sauf eux.
const laFeuille = (par, date, demi, absents) => {
  const debut = le(date.slice(5), demi === 'matin' ? '09:02' : '13:32');
  const la = eux.filter(([p, n]) => !absents.includes(`${p} ${n}`));
  const appel = classe.tenirLAppel(par, date, demi, debut, la.map(([, , a], n) => [a, 'reseau', n % 6]));
  appel.clore(debut + 10 * 60_000);
  return { t: 'feuille', porte, journal: appel.journal() };
};
const ABSENTS = { '2026-11-03 apres-midi': ['Tom Garcia'], '2026-11-09 matin': ['Enzo Rossi'], '2026-11-10 matin': ['Léa Martin', 'Noah Petit'], '2026-11-16 apres-midi': ['Lina Vidal'], '2026-11-17 matin': ['Noah Petit', 'Inès Roux'] };
const JOURS = ['2026-10-30', '2026-11-02', '2026-11-03', '2026-11-09', '2026-11-10', '2026-11-16', '2026-11-17'];
for (const date of JOURS)
  for (const demi of ['matin', 'apres-midi']) if (`${date} ${demi}` !== '2026-11-17 apres-midi') await auxResponsables(laFeuille(awa, date, demi, ABSENTS[`${date} ${demi}`] ?? []));
await auxResponsables({ t: 'justification', justification: qui('Tom Garcia').justifier(code, '2026-11-03', 'apres-midi', 'transport', undefined, horloge()) });

// La recherche : cinq ont trouvé, deux bloquent, onze avancent, six ne disent plus rien. Maëlle vient d'arriver.
const AVANCEES = { trouve: NOMS.slice(0, 5), bloque: NOMS.slice(5, 7), avance: NOMS.slice(7, 18) };
let n = 0;
for (const [avancee, noms] of Object.entries(AVANCEES))
  for (const [prenom, nom] of noms) {
    n++;
    const lundi = avancee === 'trouve' ? '11-02' : '11-16';
    const quand = le(lundi);
    await auxResponsables({ t: 'point', point: qui(`${prenom} ${nom}`).faire_le_point(code, `2026-${lundi}`, avancee, QUESTIONS, [`${n % 7}`, `${n % 3}`, `${n % 2}`], undefined, quand), quand });
  }

/// La grille à l'écran, une ligne après l'autre : ses titres, puis chaque nom et ce que dit chaque case.
const laGrille = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="grid"] [role="row"]')].map((rang, n) =>
      [...rang.children].map((c, colonne) => (n && colonne && c.ariaLabel ? `${c.ariaLabel}${c.innerText ? ` (${c.innerText})` : ''}` : c.innerText.replace(/\s+/g, ' ').trim())),
    ),
  );
const laRangee = async (page, nom) => (await laGrille(page)).find(([celui]) => celui === nom).slice(1).join(', ');
/// Ce qui a le focus dans la grille, à quelle ligne et à quelle colonne. `seVoit` : rien ne le cache, ni le
/// bord du cadre, ni les titres, ni les noms, et eux restent en vue.
const ici = (page) =>
  page.evaluate(() => {
    const { activeElement: e } = document;
    const grille = e.closest('[role="grid"]');
    if (!grille) return { ou: 'dehors' };
    const rangs = [...grille.children];
    const rang = e.closest('[role="row"]');
    const case_ = [...rang.children].find((c) => c.contains(e));
    const [r, cadre, titres, noms] = [case_, grille.parentElement, rangs[0].children[1], rang.children[0]].map((x) => x.getBoundingClientRect());
    const dansUnTitre = rang === rangs[0];
    const entier = r.top >= (dansUnTitre ? cadre.top : titres.bottom) - 1 && r.bottom <= cadre.bottom + 1 && (case_ === rang.children[0] || r.left >= noms.right - 1) && r.right <= cadre.right + 1;
    const seVoit = entier && titres.top >= cadre.top - 1 && noms.left >= cadre.left - 1;
    return { ou: `${rang.children[0].textContent.trim()}, ${[...rang.children].indexOf(case_)}`, seVoit };
  });
const touches = async (page, ...quoi) => {
  for (const touche of quoi) await page.keyboard.press(touche);
};
const fois = (n, touche) => Array.from({ length: n }, () => touche);
const defileDe = (page) => page.locator('.defile').evaluate((g) => [g.scrollLeft, g.scrollTop, g.scrollLeft + g.clientWidth >= g.scrollWidth - 1]);
/// Les gestes trop petits à la souris. Une case a au moins 24 pixels, et le titre de sa colonne fait la même
/// chose en 32.
const tropPetits = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button, a')]
      .map((e) => [e.getAttribute('aria-label') ?? e.textContent.trim(), e.getBoundingClientRect(), e.matches('.grille .case') ? 24 : 32])
      .filter(([, r, taille]) => r.width > 0 && (r.width < taille - 0.5 || r.height < taille - 0.5))
      .map(([t, r]) => `${t} ${Math.round(r.width)} × ${Math.round(r.height)}`),
  );
const seTient = async (page, nom, quoi) => {
  await capturer(page, nom);
  const vus = [...(await tropPetits(page)), ...(await seRecouvrent(page)), ...((await tientEnLargeur(page)) ? [] : ['ça sort en largeur'])];
  verifier(!vus.length, `${quoi} : rien de trop petit, rien ne se recouvre, et rien ne sort de sa fenêtre (${vus.slice(0, 6).join(', ') || 'tout y est'})`);
};
const fenetres = (page) => page.evaluate(() => [...document.querySelectorAll('.plan > .fen')].filter((f) => f.getClientRects().length).map((f) => f.querySelector('.barre-titre').textContent).join());
const lesFaits = (page) => page.evaluate(() => [...document.querySelectorAll('.faits')].filter((f) => f.getClientRects().length).map((f) => f.textContent.trim()).join(' | '));

try {
  const ordi = await ouvrir('awa', awa, ORDI, 'chef', { prenom: 'Awa', nom: 'Diallo' });
  const sansTrait = new Set();
  const aller = async (selecteur) => {
    for (const quoi of await tabuler(ordi, selecteur)) sansTrait.add(quoi);
  };
  const entrer = async (selecteur) => {
    await aller(selecteur);
    await ordi.keyboard.press('Enter');
  };

  // « Suivi ».
  await laColonne(ordi, 'Règlement intérieur').waitFor();
  await ordi.getByText('5 ont trouvé, 6 sont sans nouvelles').waitFor();
  await seTient(ordi, '256-ordinateur-suivi', '« Suivi », à l’ordinateur');
  const [titres, ...rangs] = await laGrille(ordi);
  verifier(
    titres.slice(1).join(' / ') === 'Charte informatique 22 sur 25 avant ven. 13 nov. / Attestation de responsabilité civile 19 sur 25 avant ven. 20 nov. / Règlement intérieur 19 sur 25 avant ven. 20 nov. / Contrat d’apprentissage 5 sur 5 avant mar. 10 nov.',
    `une colonne par demande et par document à signer : ce qui manque d’abord, le plus pressé en tête (${titres.slice(1).join(' / ')})`,
  );
  const ordre = [...NOMS, ['Maëlle', 'Caron']].sort(([, a], [, b]) => a.localeCompare(b, 'fr')).map((x) => x.join(' '));
  verifier(rangs.map(([nom]) => nom).join() === ordre.join(), `une ligne par apprenant, dans l’ordre des noms (${rangs.length})`);
  const [chloe, noah, nouvelle] = await Promise.all(['Chloé Bernard', 'Noah Petit', 'Maëlle Caron'].map((nom) => laRangee(ordi, nom)));
  verifier(
    chloe === 'signé (signé), reçue (reçue), signé (signé), reçue (reçue)' && noah === 'en retard (en retard), pas encore répondu, pas encore signé, pas demandé' && nouvelle === 'pas encore signé, pas encore répondu, pas encore signé, pas demandé',
    `chaque case dit où en est cette personne, et Maëlle, entrée après le dernier jour, n’est pas en retard (${[chloe, noah, nouvelle].join(' / ')})`,
  );
  const listes = await ordi.locator('main .bloc').allInnerTexts();
  verifier(!titres.join().includes('Convention') && listes.length === 1 && /^à signer\s+Convention de Léa\s+Léa Martin · pas encore signé$/i.test(listes[0].trim()), `ce qui n’est demandé qu’à Léa reste dans sa liste, sous la grille (${listes.join(' / ').replace(/\s+/g, ' ')})`);

  // Au clavier : la touche Tab s'arrête une fois dans la grille, et les flèches s'y déplacent.
  await aller('#tableau');
  await touches(ordi, 'Tab');
  const entree = await ici(ordi);
  await touches(ordi, 'Tab');
  const sortie = (await ici(ordi)).ou;
  verifier(entree.ou === 'flèches Entrée, 1' && sortie === 'dehors', `Tab entre dans la grille par son premier titre, et en sort (${entree.ou}, puis ${sortie})`);
  await touches(ordi, 'Shift+Tab', ...fois(21, 'ArrowDown'), 'End');
  const enBas = await ici(ordi);
  await capturer(ordi, '257-ordinateur-suivi-clavier');
  await touches(ordi, 'ArrowRight', ...fois(9, 'ArrowDown'));
  const auCoin = await ici(ordi);
  await touches(ordi, 'Home', 'ArrowLeft');
  const auDebut = await ici(ordi);
  await touches(ordi, 'ArrowUp', 'ArrowUp');
  const remonte = await ici(ordi);
  const vus = [entree, enBas, auCoin, auDebut, remonte];
  verifier(
    vus.map((v) => v.ou).join(' / ') === 'flèches Entrée, 1 / Camille Robin, 4 / Lina Vidal, 4 / Lina Vidal, 1 / Inès Roux, 1' && vus.every((v) => v.seVoit),
    `les flèches, Début et Fin vont d’une case à l’autre, et la case atteinte se voit toujours, avec son titre et son nom (${vus.map((v) => `${v.ou}${v.seVoit ? '' : ' cachée'}`).join(' / ')})`,
  );

  // Inès signe pendant qu'Awa est sur sa case.
  await touches(ordi, 'ArrowRight', 'ArrowRight');
  const avant = [await ici(ordi), await defileDe(ordi)];
  const signature = qui('Inès Roux').signer_document(code, reglement.texte, [awa.cle(), julien.cle()], 'Inès', 'Roux', 'nom', 'Inès Roux', horloge());
  await auxResponsables({ t: 'signature', signature, quand: horloge() });
  await laColonne(ordi, 'Règlement intérieur').getByText('20 sur 25').waitFor();
  const apres = [await ici(ordi), await defileDe(ordi)];
  verifier((await laRangee(ordi, 'Inès Roux')) === 'signé (signé), pas encore répondu, signé (signé), pas demandé' && JSON.stringify(apres) === JSON.stringify(avant) && apres[0].ou === 'Inès Roux, 3', `Inès signe : sa case se remplit, le focus y reste, et rien ne bouge (${JSON.stringify(apres)})`);
  await touches(ordi, 'Enter');
  await ordi.locator('main h2', { hasText: 'Règlement intérieur' }).waitFor();
  verifier(/20 sur 25/.test(await texteDe(ordi)), 'Entrée ouvre le document de cette colonne');

  await entrer('[data-geste="retour"]');
  await laColonne(ordi, 'Règlement intérieur').waitFor();
  const deRetour = [await ici(ordi), await defileDe(ordi)];
  verifier(JSON.stringify(deRetour) === JSON.stringify(avant), `« Retour » rend la grille comme Awa l’avait laissée, sur la case d’Inès (${JSON.stringify(deRetour)})`);

  // Un retrait qu'on peut encore annuler garde sa ligne.
  await touches(ordi, 'Enter');
  await entrer('[data-geste="retirer"]');
  await entrer('[data-geste="retour"]');
  const quiPart = ordi.locator('main .rangee', { hasText: /Règlement intérieur\s*sera retiré dans/ });
  await quiPart.waitFor();
  await entrer('[data-geste="annulerRetrait"]');
  await quiPart.waitFor({ state: 'detached' });
  await avancer(31_000);
  await ordi.waitForTimeout(1500);
  verifier((await laColonne(ordi, 'Règlement intérieur').count()) === 1, 'un document qui se retire a sa ligne sous la grille, avec « Annuler »');

  // « Présences ».
  await entrer('[data-onglet="presences"]');
  await ordi.getByRole('columnheader', { name: 'mardi 17, matin : 22 présences sur 24' }).waitFor();
  await seTient(ordi, '258-ordinateur-presences', '« Présences », à l’ordinateur');
  const mois = await laGrille(ordi);
  const [deTom, deNoah, deMaelle] = await Promise.all(['Tom Garcia', 'Noah Petit', 'Maëlle Caron'].map((nom) => laRangee(ordi, nom)));
  verifier(
    mois[0].join(' / ') === 'flèches Entrée / lun 2 mat. / lun 2 apr. / mar 3 mat. / mar 3 apr. / lun 9 mat. / lun 9 apr. / mar 10 mat. / mar 10 apr. / lun 16 mat. / lun 16 apr. / mar 17 mat. / abs.' && (await defileDe(ordi))[2],
    `une colonne par demi-journée qui a une feuille, et la grille s’ouvre sur la dernière (${mois[0].join(' / ')})`,
  );
  verifier(
    deTom === [...fois(3, 'présence'), 'absence justifiée (J)', ...fois(7, 'présence'), '1'].join(', ') && deNoah === [...fois(6, 'présence'), 'absence (A)', ...fois(3, 'présence'), 'absence (A)', '2'].join(', ') && deMaelle === [...fois(11, 'pas sur la feuille'), ''].join(', '),
    `les absences, celle que Tom a justifiée, et leur nombre. Maëlle n’est sur aucune de ces feuilles (${[deTom, deNoah, deMaelle].join(' / ')})`,
  );
  verifier((await lesFaits(ordi)) === 'Tout est parti | A : absence · J : absence justifiée', `en bas, ce que disent les deux lettres (${await lesFaits(ordi)})`);

  // Julien clôt l'appel de l'après-midi : la colonne s'ajoute, et la grille reste sur sa fin.
  await auxResponsables(laFeuille(julien, '2026-11-17', 'apres-midi', ['Léa Martin']));
  const deLApresMidi = ordi.getByRole('columnheader', { name: 'mardi 17, après-midi : 23 présences sur 24' });
  await deLApresMidi.waitFor();
  verifier((await defileDe(ordi))[2] && (await deLApresMidi.getAttribute('aria-current')) === 'time', 'une feuille arrive : sa colonne s’ajoute à droite, en vue, et c’est celle de maintenant');
  await entrer('[data-geste="mois"]');
  await ordi.getByRole('columnheader', { name: 'vendredi 30, matin : 24 présences sur 24' }).waitFor();
  verifier((await laGrille(ordi))[0].length === 4 && (await lesFaits(ordi)) === 'Tout est parti', 'octobre n’a que deux feuilles et pas d’absence : ses lettres ne s’expliquent pas');
  await entrer('[data-geste="mois"]');
  await deLApresMidi.waitFor();
  await aller('[role="grid"] button');
  const surLaFin = await ici(ordi);
  verifier(surLaFin.ou === 'flèches Entrée, 12' && surLaFin.seVoit, `de retour en novembre, Tab arrive sur la dernière demi-journée (${surLaFin.ou})`);
  await touches(ordi, ...fois(7, 'ArrowDown'), 'ArrowLeft', 'Enter');
  await ordi.getByText('mardi 17 novembre 2026, matin').waitFor();
  await entrer('[data-geste="retour"]');
  await deLApresMidi.waitFor();
  verifier((await ici(ordi)).ou === 'Hugo Fontaine, 11', `Entrée ouvre la feuille d’une case, et « Retour » y ramène (${(await ici(ordi)).ou})`);

  // « Tableau ».
  await entrer('[data-onglet="suivi"]');
  await entrer('#tableau');
  await ordi.locator('.tableau').waitFor();
  await seTient(ordi, '259-ordinateur-tableau', '« Tableau », à l’ordinateur');
  const tableau = (await laGrille(ordi)).map((r) => r.join(' | '));
  verifier(
    tableau[1] === 'Noah Petit | sans nouvelles | depuis 3 semaines |  | 2 | 3 | Relancer' && tableau[7] === 'Hugo Fontaine | bloque | 6 · 0 · 0 | lun. 16 nov. |  |  | Lui écrire' && tableau[9] === 'Maëlle Caron | pas encore répondu |  |  |  | 3 | Relancer' && tableau[10] === 'Manon Girard | ça avance | 1 · 2 · 0 | lun. 16 nov. |  |  | ' && tableau[25] === 'Nathan Faure | trouvé |  | lun. 2 nov. |  |  | ',
    `une ligne par apprenant, ceux qui ont besoin d’Awa en haut, chacun avec son geste (${[1, 7, 9, 10, 25].map((n) => tableau[n]).join(' / ')})`,
  );
  verifier((await fenetres(ordi)) === 'Mes cours,Tableau' && (await lesFaits(ordi)) === 'Ceux qui ont besoin de toi sont en haut', `le tableau prend la place du cours et de la classe (${await fenetres(ordi)}, ${await lesFaits(ordi)})`);

  // Relancer une personne, puis écrire à celle que ça bloque.
  await aller('[role="grid"] button');
  await touches(ordi, 'End');
  await capturer(ordi, '260-ordinateur-tableau-clavier');
  const surRelancer = await ordi.evaluate(() => document.activeElement.textContent);
  await touches(ordi, 'Enter');
  await ordi.locator('.touche', { hasText: 'Relancer les 6' }).waitFor();
  const relances = () => eux.map(([, , a]) => lettresDe(a, 'relance-recherche').length);
  await jusqua(() => relances().some(Boolean), 'la relance de Noah');
  verifier(surRelancer === 'Relancer' && /relance à 14\sh\s2\d$/.test((await laGrille(ordi))[1].at(-1)) && relances().map((n, x) => n && NOMS[x].join(' ')).filter(Boolean).join() === 'Noah Petit', `Awa relance Noah depuis sa ligne, et personne d’autre (${(await laGrille(ordi))[1].join(' | ')})`);
  const apresLaRelance = (await ici(ordi)).ou;
  verifier(apresLaRelance === 'Camille Robin, 0', `son bouton a disparu : le focus passe à la ligne d’après (${apresLaRelance})`);
  await touches(ordi, ...fois(5, 'ArrowDown'), 'End', 'Enter');
  await aller('#message');
  await ordi.keyboard.type('On regarde ça ensemble demain ?');
  await entrer('[data-geste="envoyerMessage"]');
  const pendant = await fenetres(ordi);
  await entrer('[data-geste="retour"]');
  await ordi.locator('.tableau').waitFor();
  verifier(pendant === 'Mes cours,Le cours,Hugo Fontaine' && (await fenetres(ordi)) === 'Mes cours,Tableau', `écrire à Hugo ouvre sa conversation à côté du cours, et « Retour » rend le tableau (${pendant})`);
  verifier(!sansTrait.size, `tout s’est fait sans souris, et le focus se voit partout (${[...sansTrait].join(', ') || 'partout'})`);

  // En sombre, puis dans une fenêtre plus étroite : le tableau tient jusqu'à 1 270 pixels, puis il cède.
  await ordi.emulateMedia({ colorScheme: 'dark' });
  await capturer(ordi, '261-ordinateur-tableau-sombre');
  await ordi.setViewportSize({ width: 1270, height: 800 });
  await ordi.waitForTimeout(150);
  const tenuJusque = await ordi.locator('.defile').evaluate((g) => g.scrollWidth <= g.clientWidth);
  await ordi.setViewportSize({ width: 1269, height: 800 });
  await ordi.locator('.tableau').waitFor({ state: 'detached' });
  verifier(tenuJusque && (await fenetres(ordi)) === 'Mes cours,Le cours,Tableau' && (await ordi.locator('main .rangee', { hasText: 'Noah Petit' }).count()) === 1 && (await tientEnLargeur(ordi)), 'à 1 270 pixels, le tableau tient entier. En dessous, il redevient la liste du téléphone, à côté du cours');
  await entrer('[data-geste="retour"]');
  await laColonne(ordi, 'Règlement intérieur').waitFor();
  await capturer(ordi, '262-ordinateur-suivi-sombre');
  await avancer(JOUR);

  // La tablette de Julien : les listes, sans grille.
  const tablette = await ouvrir('julien', julien, TABLETTE, 'adjoint', { prenom: 'Julien', nom: 'Morel' });
  await tablette.locator('main .rangee', { hasText: 'Règlement intérieur' }).getByText('20 sur 25').waitFor();
  const enListe = await tablette.locator('.grille').count();
  await tablette.click('[data-onglet="presences"]');
  await tablette.getByRole('button', { name: 'mardi 17, après-midi : 23 présences sur 24' }).waitFor();
  const enSemaines = await tablette.locator('.defile').count();
  await tablette.click('[data-onglet="suivi"]');
  await tablette.click('#tableau');
  await tablette.locator('main .rangee', { hasText: 'Noah Petit' }).waitFor();
  verifier(!enListe && !enSemaines && !(await tablette.locator('.tableau').count()), 'à la tablette, « Suivi », « Présences » et « Tableau » gardent leurs listes et leurs semaines');

  // Assez bas pour que la page de Zoé défile aussi.
  await tablette.setViewportSize({ width: 390, height: 480 });
  await tablette.locator('.plan').waitFor({ state: 'detached' });
  const zoe = tablette.locator('main .rangee', { hasText: 'Zoé Perrin' });
  await defilerJusqua(zoe);
  const ou = () => tablette.evaluate(() => `${document.activeElement.querySelector('b')?.textContent}, ${Math.round(document.querySelector('main').scrollTop)}`);
  const hauteur = await tablette.locator('main').evaluate((main) => Math.round(main.scrollTop));
  await zoe.click();
  await tablette.locator('.barre-titre', { hasText: 'Zoé Perrin' }).waitFor();
  const enHaut = await tablette.locator('main').evaluate((main) => main.scrollTop);
  await tablette.goBack();
  await zoe.waitFor();
  verifier(hauteur > 400 && enHaut === 0 && (await ou()) === `Zoé Perrin, ${hauteur}`, `au téléphone, la page de Zoé s’ouvre en haut, et le retour ramène à sa ligne, à la même hauteur (${await ou()})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  serveur.close();
  await relais.fermer();
}
conclure();
