// Le tuteur, de bout en bout. Awa invite Michel, le tuteur de Karim. Michel ouvre sa page depuis le
// mail, sans app ni compte. Karim manque un cours : Awa prévient son entreprise, Karim justifie son
// absence, et Michel lit « justifiée », jamais le motif. Sandrine, au centre, invite le même Michel
// pour Léa. Awa arrête le partage de Karim : plus rien ne part, ni ce jour-là, ni quand Nadia rouvre
// un téléphone resté fermé dix jours, et Julien le sien, quarante jours plus tard.
//
// Les classes se posent dans le stockage, déjà faites : classe.mjs joue leur création.
//
// npm run construire, puis npm run tuteur.

import { lancerRelais } from '../outils/relais.mjs';
import { TEL, adresses, avancer, chromium, coeur, horloge, pages, regler, serveur } from './banc.mjs';
import { capturer, capturerLEchec, conclure, eteindre, jusqua, ouvrirUnAppareil, publierSur, rallumer, reseau, stocke, tientEnLargeur, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T10:00:00+01:00');
const JOUR = 86_400_000;
regler(MERCREDI);
const relais = [await lancerRelais(0, { horloge }), await lancerRelais(0, { horloge })];
const LISTE = { principaux: relais.map((r) => r.url), secours: [] };
const navigateur = await chromium.launch();

// La classe : Awa la tient, Sandrine est au centre, Julien et Nadia aident. Karim, Léa et Yanis y sont.
const [awa, sandrine, julien, nadia, karim, lea, yanis] = Array.from({ length: 7 }, () => new coeur.Appareil());
const code = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
const a = (quand) => new Date(`${quand}:00+01:00`).getTime();
const ENTREE = a('2026-10-26T08:30');
const ligne = (prenom, nom, role, x) => [prenom, nom, role, x.cle(), x.boite()].join('\t');
const porte = coeur.signer_porte(
  code,
  'CAP Mécanique 1',
  'Centre Exemple',
  '9:00-12:30',
  '13:30-17:00',
  [],
  [ligne('Awa', 'Diallo', 'formateur', awa), ligne('Sandrine', 'Robert', 'centre', sandrine), ligne('Julien', 'Morel', 'formateur', julien), ligne('Nadia', 'Essai', 'formateur', nadia)].join('\n'),
  awa,
  ENTREE,
);
const accepter = (x, prenom, nom) => awa.accepter(code, x.demander_entree(code, prenom, nom, ENTREE), ENTREE);
const membres = [accepter(karim, 'Karim', 'Benali'), accepter(lea, 'Léa', 'Martin'), accepter(yanis, 'Yanis', 'Haddad')];
const commun = { code, porte, fil: coeur.nouveau_secret_du_fil(), portePubliee: MERCREDI.getTime(), partageLe: MERCREDI.getTime() };

let empreinte = 0;
const feuille = (date, par, presents, absents) => ({
  date,
  demi: 'matin',
  par: par.cle(),
  cloture: a(`${date}T09:30`),
  empreinte: String(empreinte++).repeat(64),
  longueur: 3,
  presents: Object.fromEntries(presents.map(([x, quand]) => [x.cle(), a(`${date}T${quand}`)])),
  absents: absents.map((x) => x.cle()),
});
// Une feuille corrigée de Léa : ce qu'elle dit, et combien de corrections elle a reçues.
const corrigee = (f, notees = []) => ({ ...f, notees: notees.map((x) => x.cle()), corrections: { [lea.cle()]: 1 } });
// Le 10, l'appel s'est tenu en deux groupes. Karim et Léa ont signé dans les deux, Karim d'abord chez
// Julien, Léa d'abord chez Awa. Le 12 aussi : Awa a noté Karim absent, et Sandrine, qui a sa propre
// feuille, l'a vu à 9 h 05.
const feuillesDAwa = [
  feuille('2026-10-29', awa, [[yanis, '09:01']], [karim, lea]),
  feuille('2026-11-10', awa, [[karim, '09:10'], [lea, '09:04'], [yanis, '09:02']], []),
  feuille('2026-11-10', julien, [[karim, '09:03'], [lea, '09:20']], []),
  feuille('2026-11-12', awa, [[lea, '09:02'], [yanis, '09:02']], [karim]),
  corrigee(feuille('2026-11-05', awa, [[lea, '14:00']], []), [lea]),
  feuille('2026-11-05', julien, [], [lea]),
  feuille('2026-11-06', julien, [[lea, '09:01']], []),
];
// Awa a noté Léa présente le 5, Julien l'a corrigée en absence le 6 : pour chacun de ces deux jours, une
// des deux responsables n'a que la feuille d'avant. Le 27 octobre, Awa l'a notée, mais elle avait signé
// chez Julien.
const feuillesDeSandrine = [
  feuille('2026-11-12', sandrine, [[karim, '09:05']], []),
  feuille('2026-11-05', awa, [], [lea]),
  corrigee(feuille('2026-11-06', julien, [], [lea])),
  corrigee(feuille('2026-10-27', awa, [[lea, '14:00']], []), [lea]),
  feuille('2026-10-27', julien, [[lea, '09:01']], []),
];
const deTransport = { cle: karim.cle(), seance: coeur.seance(code, '2026-10-29', 'matin'), date: '2026-10-29', demi: 'matin', motif: 'transport', quand: a('2026-10-30T08:00') };
const responsable = (role, feuilles, justifications = []) => ({ ...commun, role, membres, demandes: [], dehors: [], feuilles, justifications });
const apprenant = (n) => ({ ...commun, role: 'apprenant', acceptation: membres[n] });

// Un mail s'ouvre dans la messagerie, que ce navigateur n'a pas : le banc garde son adresse.
const garderLesMails = () => {
  window.mails = [];
  const { click } = HTMLAnchorElement.prototype;
  HTMLAnchorElement.prototype.click = function () {
    if (this.protocol === 'mailto:') window.mails.push(this.href);
    else click.call(this);
  };
};
const ouvrir = async (nom, x, classe) => {
  const page = await ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), cles: x.secrets(), liste: LISTE, stockage: { classes: [classe] } });
  await pages[nom].contexte.addInitScript(garderLesMails);
  await pages[nom].contexte.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(garderLesMails);
  return page;
};
const mailsDe = async (page) =>
  (await page.evaluate(() => window.mails)).map((href) => {
    const url = new URL(href);
    return { a: decodeURIComponent(url.pathname), objet: url.searchParams.get('subject'), corps: url.searchParams.get('body') };
  });
const ouvrirLeLien = (nom, lien, liste = LISTE) => ouvrirUnAppareil(navigateur, nom, TEL, { quand: new Date(horloge()), url: `/index.html${new URL(lien).hash}`, liste });
const lAccueil = async (page) => {
  while (await page.locator('[data-geste="retour"]').count()) await page.click('[data-geste="retour"]');
};
const lesTuteurs = async (page) => {
  await lAccueil(page);
  await page.click('[data-geste="classe"]');
  await page.click('[data-onglet="membres"]');
  await page.locator('[data-geste="tuteurs"]').first().click();
};
const sesPresences = async (page, nom) => {
  await lAccueil(page);
  await page.click('[data-geste="messages"]');
  await page.fill('#chercher', nom);
  await page.click('[data-geste="ecrire"]');
  await page.click('[data-geste="sesPresences"]');
};
// Les espaces insécables comptent comme les autres.
const lu = async (element) => (await element.innerText()).replace(/\u00a0/g, ' ');
const texte = (page) => lu(page.locator('main'));
const reponses = (page) => page.locator('h2.tres-gros').allInnerTexts();
const focus = (page) => page.evaluate(() => document.activeElement.dataset.geste ?? document.activeElement.localName);
const surLesRelais = () => [...new Map(relais.flatMap((r) => r.gardes).map((e) => [e.id, e])).values()];
const sous = (etiquette) => surLesRelais().filter((e) => e.tags.some(([t, v]) => t === 'x' && v === etiquette));
/// Ce que les responsables ont publié pour un lien, dans l'ordre.
const publies = (lien) =>
  sous(coeur.etiquette_du_tuteur(lien))
    .flatMap((e) => {
      try {
        const { quand, depuis, cases, adresse, nom } = coeur.lire_pour_le_tuteur(lien, e.content);
        return [{ quand, depuis, cases: [...cases], adresse, nom }];
      } catch {
        return [];
      }
    })
    .sort((x, y) => x.quand - y.quand);
/// Les lettres de la boîte d'un appareil, ouvertes.
const lettresDe = (x, t) => sous(coeur.etiquette_de_boite(x.boite())).map((e) => JSON.parse(x.ouvrir(e.content))).filter((l) => l.t === t);
const semaine = (page, titre) => page.locator('.rangee', { hasText: titre });

try {
  const telAwa = await ouvrir('awa', awa, responsable('chef', feuillesDAwa, [deTransport]));

  // Inviter le tuteur de Karim. L'écran dit qui verra quoi avant que rien ne parte.
  await lesTuteurs(telAwa);
  verifier((await telAwa.locator('.rangee', { hasText: 'pas de tuteur' }).count()) === 3, '« Inviter un tuteur » montre les trois apprenants, sans tuteur');
  await capturer(telAwa, '60-formateur-tuteurs');
  await telAwa.click(`[data-geste="ouvrir"][data-cle="${karim.cle()}"]`);
  const avantLEnvoi = await texte(telAwa);
  verifier(
    ['Il y voit seulement les présences et les absences de Karim Benali.', 'Le téléphone de Karim Benali lui dit que son tuteur les voit.', 'Le mail part de ta messagerie, pas d’Opn-Link.'].every((t) => avantLEnvoi.includes(t)),
    'avant l’envoi, l’écran dit ce que verra le tuteur, que Karim le saura, et d’où part le mail (règle 1)',
  );
  await telAwa.fill('#mail', 'm.garnier');
  await telAwa.locator('#mail').evaluate((e) => {
    e.setSelectionRange(2, 2);
    e.dataset.avant = '';
  });
  const deLea = lea.ecrire_message(code, awa.cle(), undefined, 'Bonjour, je serai là mercredi.', horloge(), horloge());
  await publierSur(relais[0], coeur.etiquette_de_boite(awa.boite()), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'message', code, message: deLea })));
  await telAwa.locator('#mail:not([data-avant])').waitFor();
  verifier(
    await telAwa.evaluate(() => document.activeElement.id === 'mail' && document.activeElement.selectionStart === 2 && document.activeElement.value === 'm.garnier'),
    'une lettre arrive pendant qu’Awa tape : l’écran se redessine, ce qui est tapé reste, et le curseur aussi',
  );
  const avantLErreur = surLesRelais().length;
  await telAwa.fill('#centre', 'scolarite@centre');
  await telAwa.click('[data-geste="preparer"]');
  verifier(
    (await telAwa.locator('#erreur-mail').innerText()).includes('Écris une adresse complète') &&
      (await telAwa.locator('#erreur-centre').count()) === 1 &&
      (await telAwa.inputValue('#mail')) === 'm.garnier' &&
      surLesRelais().length === avantLErreur &&
      !(await mailsDe(telAwa)).length,
    'une adresse incomplète est refusée sous son champ, ce qui est tapé reste, et rien ne part',
  );
  await capturer(telAwa, '61-formateur-tuteur-erreur');
  await telAwa.fill('#mail', 'm.garnier@garage-exemple.fr');
  await telAwa.fill('#centre', 'scolarite@centre-exemple.fr');
  await telAwa.click('[data-geste="preparer"]');
  await telAwa.getByText('voit ses présences depuis le').waitFor();
  const [invitation] = await mailsDe(telAwa);
  const adresseDeKarim = invitation.corps.match(/https?:\S+/)[0];
  const lienDeKarim = new URL(adresseDeKarim).hash.slice(3);
  verifier(
    invitation.a === 'm.garnier@garage-exemple.fr' && invitation.objet === 'Karim Benali : ses présences et ses absences' && /^[\w-]{22}$/.test(lienDeKarim) && invitation.corps.includes('Awa Diallo\r\nCentre Exemple'),
    `le mail à Michel est prêt dans la messagerie d’Awa, avec son lien (« ${invitation.objet} »)`,
  );
  await capturer(telAwa, '62-formateur-tuteur');
  await telAwa.click('[data-geste="envoyerLien"]');
  await telAwa.getByText('Lien copié.').waitFor();
  verifier((await telAwa.evaluate(() => navigator.clipboard.readText())) === adresseDeKarim, '« Envoyer le lien » copie la même adresse, quand l’appareil ne sait pas partager');

  // Michel ouvre le mail : sa page, sans compte. Il n'y a pas encore eu de cours cette semaine.
  await jusqua(() => publies(lienDeKarim).length, 'les présences de Karim sur les relais');
  const telMichel = await ouvrirLeLien('michel', adresseDeKarim);
  await telMichel.locator('h2.tres-gros').waitFor();
  verifier(
    (await reponses(telMichel)).join() === 'Pas encore de cours cette semaine.' && (await telMichel.title()) === 'Karim Benali · Opn-Link' && (await focus(telMichel)) === 'h1',
    'le lien ouvre la page de Karim, dont le nom est le titre',
  );
  verifier(
    (await lu(semaine(telMichel, '26 au 30 oct.'))).includes('Jeudi 29, matin : absence justifiée.') &&
      (await lu(semaine(telMichel, '2 au 6 nov.'))).includes('pas de cours') &&
      (await semaine(telMichel, '9 au 13 nov.').locator('[aria-label="mardi 10, matin : présence signée à 9\u00a0h\u00a003"]').count()) === 1 &&
      (await telMichel.locator('.liste .rangee').count()) === 3,
    'dessous, les semaines d’avant depuis la première feuille : l’absence justifiée, la semaine sans cours, et la première heure des deux groupes',
  );
  verifier((await lu(semaine(telMichel, '9 au 13 nov.'))).includes('Jeudi 12, matin : absence pas encore justifiée.'), 'jeudi 12, Awa a noté Karim absent');
  const telSandrine = await ouvrir('sandrine', sandrine, responsable('adjoint', feuillesDeSandrine));
  await semaine(telMichel, 'au centre, aucune absence').waitFor();
  verifier((await semaine(telMichel, '9 au 13 nov.').locator('[aria-label="jeudi 12, matin : présence signée à 9\u00a0h\u00a005"]').count()) === 1, 'Sandrine l’a vu ce jour-là dans l’autre groupe : la page ouverte se corrige, la présence compte');
  // Julien et Nadia apprennent l'invitation, puis leur téléphone reste fermé.
  await ouvrir('julien', julien, responsable('adjoint', []));
  await ouvrir('nadia', nadia, responsable('adjoint', []));
  const connait = async (nom) => JSON.stringify((await stocke(pages[nom].page, nom, 'classes'))[0].tuteurs ?? []).includes('garage-exemple');
  await jusqua(async () => (await connait('julien')) && (await connait('nadia')) && publies(lienDeKarim).length >= 4, 'l’invitation chez Julien et chez Nadia');
  for (const nom of ['julien', 'nadia']) await eteindre(nom);

  // L'appel de ce matin : Léa est là, Karim et Yanis manquent. Tant que la clôture s'annule,
  // personne dehors ne l'apprend.
  await lAccueil(telAwa);
  await telAwa.click('[data-geste="lancer"]');
  await telAwa.click(`[data-geste="nom"][data-cle="${lea.cle()}"]`);
  await telAwa.click('[data-geste="ici"]');
  await telAwa.click('[data-geste="clore"]');
  await telAwa.getByText('Annuler la clôture').waitFor();
  const decrit = (lien) => publies(lien).flatMap((p) => p.cases);
  await telAwa.waitForTimeout(1500);
  verifier(
    (await telAwa.locator('[data-geste="prevenir"]').count()) === 0 && !decrit(lienDeKarim).some((c) => c.startsWith('2026-11-18')),
    'tant que la clôture s’annule, « Prévenir l’entreprise » n’est pas là, et rien ne part au tuteur',
  );
  await avancer(31_000);
  await telAwa.locator('[data-geste="prevenir"]').first().waitFor();
  verifier(
    (await telAwa.locator('[data-geste="prevenir"]').count()) === 1 && (await telAwa.locator('.rangee', { hasText: 'Karim Benali' }).locator('[data-geste="prevenir"]').count()) === 1,
    'la feuille close, « Prévenir l’entreprise » est à côté de Karim, pas de Yanis, qui n’a pas de tuteur',
  );
  await telMichel.getByText('Une absence, mercredi matin.').waitFor();
  verifier((await texte(telMichel)).includes('Mercredi 18, matin : absence pas encore justifiée.'), 'la page de Michel, restée ouverte, le dit aussitôt : « Une absence, mercredi matin. »');
  await capturer(telMichel, '63-tuteur-absence');

  // Prévenir l'entreprise : un mail prêt, avec la réponse dans son objet.
  await telAwa.focus('[data-geste="prevenir"]');
  await telAwa.keyboard.press('Enter');
  await telAwa.locator('[data-geste="copierLeMail"]').waitFor();
  const [, prevenu] = await mailsDe(telAwa);
  verifier(
    prevenu.objet === 'Karim Benali : absence mercredi 18 novembre, matin' && prevenu.corps.includes('n’est pas encore justifiée') && prevenu.corps.includes(adresseDeKarim) && prevenu.a === 'm.garnier@garage-exemple.fr',
    `« Prévenir l’entreprise » prépare le mail, la réponse dans l’objet (« ${prevenu.objet} »)`,
  );
  verifier((await focus(telAwa)) === 'copierLeMail' && (await texte(telAwa)).includes('mail préparé à 10 h 00'), 'l’écran dit que le mail est préparé, sans dire qu’il est parti, et le focus reste sur le bouton');
  await capturer(telAwa, '64-formateur-entreprise-prevenue');
  await telAwa.click('[data-geste="copierLeMail"]');
  await telAwa.getByText('Mail copié').waitFor();
  const copie = await telAwa.evaluate(() => navigator.clipboard.readText());
  verifier([prevenu.a, prevenu.objet, 'n’est pas encore justifiée', adresseDeKarim].every((t) => copie.includes(t)), '« Copier le mail » le donne en entier, pour une messagerie que le lien n’ouvre pas');
  await sesPresences(telSandrine, 'karim');
  await telSandrine.getByText('mail préparé à 10 h 00 par Awa Diallo').waitFor();
  verifier((await telSandrine.locator('[data-geste="prevenir"]').count()) === 0, 'Sandrine voit qu’Awa a préparé ce mail : elle n’en prépare pas un second');
  await capturer(telSandrine, '65-centre-ses-presences-tuteur');

  // Karim sait qu'un tuteur le suit. Il justifie son absence : le motif reste aux responsables.
  const telKarim = await ouvrir('karim', karim, apprenant(0));
  await telKarim.click('[data-geste="presences"]');
  await telKarim.getByText('Ton tuteur voit ces cases et rien d’autre.').waitFor();
  await capturer(telKarim, '66-apprenant-presences-tuteur');
  await telKarim.click('[data-geste="ouvrir"][data-date="2026-11-18"]');
  await telKarim.locator('#pourquoi').waitFor();
  verifier((await texte(telKarim)).includes('Ton tuteur verra « justifiée », jamais le motif ni le justificatif.'), 'le téléphone de Karim dit que son tuteur voit ses présences, et ce qu’il verra de la justification');
  await capturer(telKarim, '67-apprenant-absence-tuteur');
  await telKarim.click('input[value="maladie"] + .rond');
  await telKarim.click('[data-geste="envoyer"]');
  await telMichel.getByText('Une absence justifiée, mercredi matin.').waitFor();
  const [chezAwa] = await stocke(telAwa, 'awa', 'classes');
  const chezMichel = await telMichel.content();
  const toutCeQuiPart = JSON.stringify(publies(lienDeKarim));
  verifier(
    chezAwa.justifications.some((j) => j.motif === 'maladie') && !/maladie|transport/i.test(chezMichel + toutCeQuiPart),
    'Awa lit « maladie » ; Michel lit « justifiée » : le motif n’est ni sur sa page, ni dans ce qui part vers lui (règle 2)',
  );
  await telSandrine.click('[data-geste="copierLeMail"]');
  await telSandrine.getByText('Mail copié').waitFor();
  const copieDeSandrine = await telSandrine.evaluate(() => navigator.clipboard.readText());
  verifier(copieDeSandrine.includes('L’absence est justifiée.') && copieDeSandrine.includes('Sandrine Robert') && !/maladie/i.test(copieDeSandrine), 'le mail suit la justification, signé de Sandrine, sans le motif');

  // Ce qu'un autre publie sous l'étiquette de Michel ne compte pas. Un nom corrigé le suit, une fois
  // qu'Awa et Sandrine ont fini de dire la justification : il ne part pas avec elle.
  const justifiee = () => publies(lienDeKarim).filter((p) => p.cases.includes('2026-11-18 matin justifiee')).length;
  await jusqua(() => justifiee() === 2, 'la justification, dite par Awa et par Sandrine');
  const autre = coeur.nouvelle_cle_de_tuteur();
  const etiquette = coeur.etiquette_du_tuteur(lienDeKarim);
  await publierSur(relais[0], etiquette, coeur.ecrire_au_tuteur(autre, 'Karim', 'Intrus', 'Fausse classe', 'Faux centre', undefined, '2026-10-26', ['2026-11-18 matin absent'], horloge() + 60_000));
  await publierSur(relais[0], etiquette, 'OPC1.illisible');
  const boiteDAwa = coeur.etiquette_de_boite(awa.boite());
  await publierSur(relais[0], boiteDAwa, coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'nom', code, correction: karim.corriger_son_nom(code, 'Karim', 'Benali-Roux', horloge()) })));
  await telMichel.getByText('Karim Benali-Roux').waitFor();
  verifier(!/Intrus|Faux centre|Fausse classe/.test(await telMichel.content()), 'un texte que les responsables n’ont pas signé ne compte pas ; le nom corrigé de Karim arrive');

  // Michel suit aussi Léa. Sandrine l'invite avec la même adresse, écrite autrement.
  await sesPresences(telSandrine, 'léa');
  verifier(
    (await telSandrine.locator('[aria-label="mardi 27, matin : présence signée à 9\u00a0h\u00a001"]').count()) === 1,
    'chez Sandrine aussi, Léa notée dans un groupe et signée dans l’autre a sa signature, à son heure',
  );
  await telSandrine.click('[data-geste="tuteur"]');
  verifier((await telSandrine.locator('#centre').count()) === 0, 'l’e-mail du centre est déjà connu : Sandrine n’a que celui du tuteur à écrire');
  await telSandrine.fill('#mail', 'M.Garnier@Garage-Exemple.fr');
  await telSandrine.click('[data-geste="preparer"]');
  await telSandrine.getByText('voit ses présences depuis le').waitFor();
  const adresseDesDeux = (await mailsDe(telSandrine)).at(-1).corps.match(/https?:\S+/)[0];
  const [lienDeLea, secondLien] = new URL(adresseDesDeux).hash.slice(3).split('.');
  verifier(secondLien === lienDeKarim, 'même adresse, même tuteur : le lien du mail porte Léa, puis Karim');
  await jusqua(() => publies(lienDeLea).length >= 2, 'les présences de Léa, chez Awa et chez Sandrine');
  verifier(decrit(lienDeLea).filter((c) => c.startsWith('2026-11-10')).join() === `2026-11-10 matin ${a('2026-11-10T09:04')}`, 'mardi 10, Léa a signé dans les deux groupes : la première heure compte, dans quelque ordre que soient les feuilles');
  // Le lien neuf se colle dans l'onglet déjà ouvert.
  await telMichel.evaluate((hash) => (location.hash = hash), new URL(adresseDesDeux).hash);
  await telMichel.getByText('Léa Martin · CAP Mécanique 1').waitFor();
  const page = await texte(telMichel);
  verifier(
    (await reponses(telMichel)).join(' | ') === 'Léa était au centre cette semaine. | Une absence justifiée, mercredi matin.' &&
      page.includes('Vous voyez seulement les présences et les absences de Léa et de Karim.') &&
      page.includes('Léa : mis à jour mer. 18 nov. à') &&
      (await telMichel.locator('.barre .mono').innerText()) === 'Centre Exemple',
    'deux apprentis, deux parties sur la même page, et le nom du centre une seule fois',
  );
  const corrigees = decrit(lienDeLea).filter((c) => /^2026-11-0[56]/.test(c));
  const laCase = (dit) => semaine(telMichel, '2 au 6 nov.').locator(`[aria-label="${dit}"]`).count();
  verifier(
    [...new Set(corrigees)].sort().join() === `2026-11-05 matin absent,2026-11-05 matin notee 1,2026-11-06 matin ${a('2026-11-06T09:01')},2026-11-06 matin absent 1` &&
      (await laCase('jeudi 5, matin : une présence notée par le formateur')) === 1 &&
      (await laCase('vendredi 6, matin : une absence')) === 1,
    'après une correction, un responsable qui n’a que la feuille d’avant publie encore l’ancienne réponse : la page croit celui qui a lu la correction, dans un sens comme dans l’autre',
  );
  const ecrire = await telMichel.locator('a[href^="mailto:"]').evaluateAll((liens) => liens.map((x) => decodeURIComponent(x.href)));
  verifier(ecrire.join() === 'mailto:scolarite@centre-exemple.fr?subject=Léa Martin et Karim Benali-Roux', '« Écrire au centre » : une fois par centre, avec le nom des apprentis dans l’objet');
  const bas = await telMichel.locator('h2.tres-gros').nth(1).evaluate((e) => e.getBoundingClientRect().bottom);
  const avant = await telMichel.getByText(/^Avant/).first().evaluate((e) => e.getBoundingClientRect().top);
  verifier(bas < TEL.viewport.height && bas < avant, 'les deux réponses se lisent sans faire défiler, et les semaines d’avant viennent après');
  await capturer(telMichel, '68-tuteur-deux-apprentis');
  const petites = await telMichel.evaluate(() => [...document.querySelectorAll('a, button')].filter((e) => e.getBoundingClientRect().height < 43.5).length);
  await telMichel.setViewportSize({ width: 360, height: 640 });
  await telMichel.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await telMichel.evaluate((hash) => (location.hash = hash), `${new URL(adresseDesDeux).hash}.coupe`);
  await telMichel.getByText('Ce lien est coupé').waitFor();
  await telMichel.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await avancer(61_000);
  await telMichel.clock.runFor(61_000);
  await telMichel.locator('.semaine.en-rangs').nth(1).waitFor();
  verifier((await tientEnLargeur(telMichel)) && !petites, 'à 360 px avec le texte à 200 %, les deux semaines passent en rangs, rien ne sort en largeur, et les cibles font 44 px');
  verifier((await reponses(telMichel)).length === 2, 'un lien coupé montre les apprentis qu’il a encore, et le dit');
  await capturer(telMichel, '69-tuteur-texte-200');
  await telMichel.evaluate(() => (document.documentElement.style.fontSize = ''));
  await telMichel.setViewportSize(TEL.viewport);

  // Karim a la lettre signée d'Awa qui lui parle de son tuteur. Renvoyée à Sandrine, elle n'arrête rien.
  const [laLettre] = lettresDe(karim, 'suivi');
  await publierSur(relais[0], coeur.etiquette_de_boite(sandrine.boite()), coeur.sceller(sandrine.boite(), JSON.stringify({ v: 1, t: 'responsables', code, porte, passations: [], lettre: laLettre.lettre })));
  await telSandrine.waitForTimeout(1200);
  verifier((await stocke(telSandrine, 'sandrine', 'classes'))[0].tuteurs.filter((t) => t.secret).length === 2, 'la lettre qui dit à Karim qu’un tuteur le suit, renvoyée par lui à Sandrine, n’arrête pas le partage');

  // Retirer l'e-mail du centre retire « Écrire au centre ».
  await lesTuteurs(telAwa);
  const lesMails = await Promise.all([karim, lea, yanis].map((x) => lu(telAwa.locator(`[data-geste="ouvrir"][data-cle="${x.cle()}"] .mono`))));
  verifier(lesMails.join() === 'm.garnier@garage-exemple.fr,M.Garnier@Garage-Exemple.fr,pas de tuteur', `Awa voit aussi le tuteur que Sandrine a invité pour Léa (${lesMails.join(', ')})`);
  await telAwa.click('[data-geste="mailDuCentre"]');
  await telAwa.fill('#centre', '');
  await telAwa.click('[data-geste="enregistrer"]');
  await jusqua(async () => !(await telMichel.locator('a[href^="mailto:"]').count()), 'la page sans « Écrire au centre »');
  verifier((await telAwa.getByText('Pas encore d’adresse').count()) === 1, 'Awa retire l’e-mail du centre : « Écrire au centre » quitte la page de Michel');

  // Arrêter le partage : trente secondes pour annuler, puis plus rien ne part (règles 1 et 6).
  await telAwa.click(`[data-geste="ouvrir"][data-cle="${karim.cle()}"]`);
  const avantLArret = publies(lienDeKarim).length;
  await telAwa.focus('[data-geste="arreter"]');
  await telAwa.keyboard.press('Enter');
  await telAwa.getByText('le partage s’arrête dans').waitFor();
  await capturer(telAwa, '70-formateur-tuteur-arret');
  await telAwa.waitForTimeout(2200);
  verifier((await focus(telAwa)) === 'annuler' && (await telAwa.locator('.touche').count()) === 0, 'le partage s’arrête dans trente secondes, et le focus reste sur « Annuler » pendant le compte à rebours');
  await telAwa.keyboard.press('Enter');
  await telAwa.locator('[data-geste="arreter"]').waitFor();
  await avancer(31_000);
  await telAwa.waitForTimeout(1500);
  verifier(publies(lienDeKarim).length === avantLArret && (await reponses(telMichel))[1] === 'Une absence justifiée, mercredi matin.', '« Annuler » : le partage continue, rien n’est parti');

  const { secret } = (await stocke(telAwa, 'awa', 'classes'))[0].tuteurs.find((t) => t.cle === karim.cle());
  await telAwa.click('[data-geste="arreter"]');
  await avancer(31_000);
  await telMichel.getByText('Ce partage est arrêté.').waitFor();
  const arret = publies(lienDeKarim).findLast((p) => !p.depuis).quand;
  await telKarim.bringToFront();
  await jusqua(async () => (await stocke(telKarim, 'karim', 'classes'))[0].tuteur.suit === false, 'l’arrêt chez Karim');
  await lAccueil(telKarim);
  await telKarim.click('[data-geste="presences"]');
  await telKarim.locator('.dix').first().waitFor();
  verifier(
    (await reponses(telMichel)).join(' | ') === 'Léa était au centre cette semaine. | Ce partage est arrêté.' && !(await texte(telKarim)).includes('tuteur'),
    'l’arrêt : la page de Michel le dit pour Karim et garde Léa ; le téléphone de Karim ne parle plus de tuteur',
  );
  await capturer(telMichel, '71-tuteur-partage-arrete');
  await jusqua(async () => !JSON.stringify(await stocke(telSandrine, 'sandrine', 'classes')).includes(secret), 'l’arrêt chez Sandrine');
  verifier(!JSON.stringify(await stocke(telAwa, 'awa', 'classes')).includes(secret), 'la clé du lien n’est plus chez aucun des responsables ouverts : ils ne peuvent plus y écrire');
  await telKarim.click('[data-geste="ouvrir"][data-date="2026-11-18"]');
  await telKarim.click('input[value="autre"] + .rond');
  await telKarim.click('[data-geste="envoyer"]');
  await jusqua(async () => (await stocke(telAwa, 'awa', 'classes'))[0].justifications.some((j) => j.motif === 'autre'), 'le nouveau motif chez Awa');
  await telAwa.waitForTimeout(1500);

  // Un appareil sans réseau au moment de l'arrêt peut encore publier après : le partage reste arrêté.
  await publierSur(relais[0], etiquette, coeur.ecrire_au_tuteur(secret, 'Karim', 'Benali-Roux', 'CAP Mécanique 1', 'Centre Exemple', undefined, '2026-10-26', ['2026-11-18 matin absent'], horloge() + 1000));
  await telMichel.waitForTimeout(800);
  verifier((await reponses(telMichel))[1] === 'Ce partage est arrêté.', 'une fois arrêté, le partage le reste sur la page de Michel, même si un texte publié sans le savoir arrive après');
  const enRetard = publies(lienDeKarim).at(-1).quand;

  // Dix jours plus tard, Nadia rouvre son téléphone : les relais ont encore le mot sur l'arrêt, mais
  // plus la lettre qui disait tout le reste.
  for (const nom of ['karim', 'sandrine', 'awa']) await eteindre(nom);
  await avancer(10 * JOUR);
  const rouvrirSurRelaisLents = async (nom) => {
    verifier(JSON.stringify(await (await rouvrirEtLire(nom)).avant).includes(secret), `${nom === 'nadia' ? 'Nadia' : 'Julien'} rouvre un téléphone longtemps fermé : il a encore la clé du lien arrêté`);
    await jusqua(async () => !JSON.stringify(await stocke(pages[nom].page, nom, 'classes')).includes(secret), 'la clé oubliée');
    await pages[nom].page.waitForTimeout(2500);
    const apres = publies(lienDeKarim).filter((p) => p.quand >= arret && p.quand !== enRetard);
    verifier(apres.length > 1 && apres.every((p) => !p.depuis && !p.cases.length), `après l’arrêt, aucun responsable n’a plus publié une seule présence de Karim (${apres.length} textes, tous « arrêté »)`);
    await eteindre(nom);
  };
  await rouvrirSurRelaisLents('nadia');

  // Trois semaines plus tard, ce qui dure se redit, avant que les relais l'effacent.
  await avancer(12 * JOUR);
  const [textesDeLea, lettresDeLea] = [publies(lienDeLea).length, lettresDe(lea, 'suivi').length];
  await rallumer('awa');
  await jusqua(() => publies(lienDeLea).length > textesDeLea && lettresDe(lea, 'suivi').length > lettresDeLea, 'le partage de Léa redit');
  await telAwa.waitForTimeout(1500);
  verifier(publies(lienDeLea).at(-1).quand > horloge() - JOUR, 'trois semaines plus tard, les présences de Léa repartent, et son téléphone apprend de nouveau que son tuteur les voit');
  await eteindre('awa');

  // Julien rouvre son téléphone quarante jours après l'arrêt. Il croit encore Karim suivi, et les
  // relais mettent deux secondes à lui rendre ses lettres.
  await avancer(18 * JOUR);
  await rouvrirSurRelaisLents('julien');
  // Julien ne savait pas pour Léa : l'invitation date de quand il était fermé, et les relais l'ont effacée.
  await rallumer('julien');
  const connaitLea = async () => (await stocke(pages.julien.page, 'julien', 'classes'))[0].tuteurs.some((t) => t.cle === lea.cle() && t.secret);
  const savait = await connaitLea();
  await rallumer('awa');
  await jusqua(connaitLea, 'le tuteur de Léa chez Julien');
  verifier(!savait, 'après sa longue absence, Julien a dit ce qu’il savait : Awa rouvre son téléphone, et lui répond ce qui lui manque');
  await eteindre('awa');

  // Trente jours sans rien : les relais ont tout effacé.
  await avancer(31 * JOUR);
  const telVide = await ouvrirLeLien('michel-plus-tard', adresseDeKarim);
  await telVide.getByText('Rien depuis trente jours.').waitFor();
  verifier((await telVide.getByText('Le centre peut vous le dire.').count()) === 1, 'trente jours après le dernier mot, la page dit qu’elle n’a rien, et vers qui se tourner');
  await capturer(telVide, '72-tuteur-rien');

  // Sans réseau, la page le dit et se remplit seule quand il revient. Un lien tronqué le dit aussi.
  await rallumer('awa');
  await jusqua(() => publies(lienDeLea).at(-1).quand > horloge() - JOUR, 'le partage de Léa, redit par Awa');
  const reseauDeMichel = await reseau(...relais);
  reseauDeMichel.couper();
  const telSansReseau = await ouvrirLeLien('michel-sans-reseau', adresseDesDeux, { principaux: reseauDeMichel.urls, secours: [] });
  await telSansReseau.getByText('Pas de réseau.').waitFor({ timeout: 25_000 });
  await capturer(telSansReseau, '73-tuteur-sans-reseau');
  reseauDeMichel.retablir();
  await telSansReseau.getByText('Léa Martin · CAP Mécanique 1').waitFor({ timeout: 25_000 });
  verifier((await texte(telSansReseau)).includes('Rien depuis trente jours pour un autre apprenti de ce lien.'), 'sans réseau, la page le dit, puis se remplit seule quand il revient');
  await telVide.evaluate((hash) => (location.hash = hash), `#t=${lienDeKarim.slice(0, 12)}`);
  await telVide.getByText('Ce lien est incomplet.').waitFor();
  verifier(true, 'un lien tronqué par la messagerie : la page dit de l’ouvrir depuis le mail, ou de le copier en entier');
  await capturer(telVide, '74-tuteur-lien-incomplet');

  // Rien ne reste chez Michel : ni clés, ni présences, ni copie du site.
  const reste = await Promise.all(
    ['michel', 'michel-plus-tard', 'michel-sans-reseau'].map(async (nom) => {
      const { page } = pages[nom];
      return page.evaluate(async (duBanc) => {
        const cles = Object.keys(localStorage).filter((c) => !duBanc.includes(c));
        const bases = await indexedDB.databases();
        const caches_ = await caches.keys();
        const travailleurs = await navigator.serviceWorker.getRegistrations();
        return [...cles, ...bases.map((b) => b.name), ...caches_, ...travailleurs.map(() => 'service worker')];
      }, ['relais', 'registre'].map((c) => `opl_proto_${nom}_${c}`));
    }),
  );
  verifier(!reste.flat().length, `rien ne reste sur le téléphone de Michel${reste.flat().length ? ` : ${reste.flat().join(', ')}` : ''}`);
  verifier([...adresses].every((h) => h.startsWith('127.0.0.1')), 'aucune requête ne quitte la machine');
  await reseauDeMichel.fermer();
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  for (const r of relais) await r.fermer();
  serveur.close();
}
conclure();

/// Rouvre un appareil sur des relais lents à lire. Rend ce qu'il gardait à cet instant.
async function rouvrirEtLire(nom) {
  for (const r of relais) r.lectureMs = 2000;
  await rallumer(nom);
  const avant = stocke(pages[nom].page, nom, 'classes');
  setTimeout(() => relais.forEach((r) => (r.lectureMs = 0)), 1500);
  return { avant };
}
