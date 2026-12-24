// Le suivi de la recherche, les semaines d'après. Yanis a trouvé, Noah bloque, Léa répond sans réseau, et
// Inès ne dit rien. Le lundi suivant, le questionnaire revient quand la classe ouvre. Awa relance Inès, et
// des textes falsifiés arrivent. Sept semaines après, les relais ont tout effacé, et une nouvelle adjointe
// apprend quand même qui a trouvé. Awa passe la classe à la recherche d'un stage. Un autre chef allume le
// suivi un samedi.
//
// recherche.mjs vérifie le premier jour.
//
// npm run construire, puis npm run recherche-semaines.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, choisirUnFichier, coeur, horloge, lancerLeNavigateur, regler, serveur, uneClasse } from './banc.mjs';
import { avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, ecrireDansLaBase, enPdf, eteindre, gardesDe, jusqua, ouvrirUnAppareil, publierSur, rallumer, reseau, texteDe, verifier } from './banc.mjs';

const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
regler(new Date('2026-11-16T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const reseauDeLea = await reseau(relais);
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, noah, yanis, lea, ines, kevin, karim, zoe] = Array.from({ length: 10 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const JANVIER = new Date('2027-01-04T10:00:00+01:00').getTime();
const QUESTIONS = ['nombre Candidatures envoyées', 'nombre Réponses reçues', 'nombre Entretiens'];
const responsables = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]];
const classe = uneClasse('BTS SIO 2', responsables, [['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis], ['Léa', 'Martin', lea], ['Inès', 'Roux', ines]], LUNDI_9);
const { code } = classe;
const [, deYanis, deLea, dInes] = classe.membres;
const porte = classe.signerLaPorte(responsables, LUNDI_9 + 1, [coeur.regler_la_recherche('alternance', 1, '2026-11-16', QUESTIONS)]);
const JETON = Buffer.alloc(16, 7).toString('base64url');
const ouvrir = async (nom, cles, stockage, { options = TEL, url, liste = LISTE, avant } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), url, cles: cles.secrets(), liste, stockage, avant });
  page.setDefaultTimeout(15_000);
  return page;
};
const lApprenant = (nom, cles, acceptation, options) => ouvrir(nom, cles, { classes: [{ ...classe.chezUnApprenant(acceptation), porte }] }, options);

const sous = (etiquette) => relais.gardes.filter((e) => e.tags.some(([t, v]) => t === 'x' && v === etiquette));
const lettresDe = (cles, sorte) => sous(boiteDe(cles)).map((e) => JSON.parse(cles.ouvrir(e.content))).filter((l) => l.t === sorte);
const ecrireA = (cles, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);
const faireLePoint = (qui, periode, avancee, nombres, { preuve, quand = horloge(), pour = code } = {}) => qui.faire_le_point(pour, periode, avancee, QUESTIONS, nombres.map(String), preuve, quand);
const direA = async (qui, ...point) => {
  const lettre = { t: 'point', point: faireLePoint(...point), quand: horloge() };
  for (const r of qui) await ecrireA(r, lettre);
};
const pointsDe = async (nom, cles) => (await classeDe(nom)).recherches?.points[cles.cle()] ?? [];
const laLigne = (page, titre) => page.locator('.rangee', { hasText: titre }).first();
const aSuivre = (page, quoi = 'Recherche d’alternance') => laLigne(page, quoi);
const questionnaire = (page) => page.locator('[data-geste="faireLePoint"]');
const repondre = async (page, avancee) => {
  await page.locator('.choix label', { hasText: avancee }).click();
  await page.click('.touche[data-geste="envoyer"]');
  await page.locator('.semaine').waitFor();
};
/// Laisse à un écran le temps de suivre l'heure.
const laisserFaire = (page) => page.waitForTimeout(1500);

try {
  const contrat = await enPdf(navigateur, '<h1>Contrat d’apprentissage</h1><p>Garage Exemple, du 1er décembre 2026 au 31 août 2028.</p>');

  // Lundi. Yanis a trouvé, et joint son contrat. Noah bloque. Léa répond sans réseau, et ferme l'app.
  const telAwa = await ouvrir('awa', awa, { classes: [{ ...classe.chezUnResponsable('chef'), porte, invitations: [{ jeton: JETON, role: 'centre', quand: JANVIER }] }], moi: { prenom: 'Awa', nom: 'Diallo' } });
  const telYanis = await lApprenant('yanis', yanis, deYanis);
  await questionnaire(telYanis).first().click();
  await choisirUnFichier(telYanis, '[data-geste="joindre"]', 'contrat.pdf', contrat);
  await telYanis.locator('.fichier', { hasText: 'contrat.pdf' }).waitFor();
  await repondre(telYanis, 'J’ai trouvé');
  await jusqua(async () => (await pointsDe('awa', yanis))[0]?.arrive, 'le contrat de Yanis chez Awa');
  await direA([awa, julien], noah, '2026-11-16', 'bloque', [2, 0, 0]);
  // Sa connexion tombe pendant qu'elle coche.
  const cocherALaCoupure = () => {
    const { WebSocket: Vraie } = window;
    window.WebSocket = class extends Vraie {
      constructor(...a) {
        super(...a);
        this.addEventListener('close', () => setTimeout(() => window.__aLaCoupure?.()));
      }
    };
  };
  const telLea = await lApprenant('lea', lea, deLea, { liste: { principaux: reseauDeLea.urls, secours: [] }, avant: cocherALaCoupure });
  await questionnaire(telLea).first().click();
  await telLea.fill('#reponse-0', '3');
  await telLea.evaluate(() => {
    window.__aLaCoupure = () => {
      delete window.__aLaCoupure;
      document.querySelector('.choix input[value="bloque"]').closest('label').click();
      window.__cochee = document.querySelector('.choix input:checked')?.value ?? 'aucune';
    };
  });
  reseauDeLea.couper();
  const cochee = await (await telLea.waitForFunction(() => window.__cochee)).jsonValue();
  verifier(cochee === 'bloque' && (await telLea.locator('.choix input:checked').count()) === 1, `la connexion tombe pendant que Léa coche une réponse : elle reste cochée (${cochee})`);
  await repondre(telLea, 'Ça avance');
  await telLea.getByText(/Pas de réseau/).waitFor();
  await eteindre('lea');
  await avancer(JOUR);
  reseauDeLea.retablir();
  verifier(!lettresDe(awa, 'point').some((l) => l.point.includes(lea.cle())), 'Léa répond sans réseau, puis ferme l’app : rien n’est encore parti');
  await rallumer('lea');
  await jusqua(async () => (await pointsDe('awa', lea)).length, 'la réponse de Léa chez Awa');
  await aSuivre(telAwa).getByText('1 bloque').waitFor();
  verifier((await aSuivre(telAwa).innerText()).replace(/\s+/g, ' ') === 'Recherche d’alternance 1 bloque', 'elle rouvre l’app le lendemain : sa réponse arrive. « À suivre » dit que Noah bloque, et laisse à Inès sa semaine pour répondre');

  // Le lundi suivant. La classe ouvre à 8 h, une heure avant le cours.
  await avancer(6 * JOUR - 2.5 * HEURE);
  await laisserFaire(telLea);
  verifier((await questionnaire(telLea).count()) === 0 && (await aSuivre(telAwa).innerText()).includes('1 bloque'), 'lundi, 7 h 30 : le questionnaire de la semaine n’est pas encore revenu');
  await avancer(HEURE / 2 + 60_000);
  await telLea.locator('.touche[data-geste="faireLePoint"]').waitFor();
  await laisserFaire(telYanis);
  verifier((await questionnaire(telYanis).count()) === 0, '8 h : il revient chez Léa, et plus chez Yanis, qui a trouvé');
  await avancer(2 * HEURE);
  await aSuivre(telAwa).getByText('1 sans nouvelles · 1 bloque').waitFor();
  await aSuivre(telAwa).click();
  await laLigne(telAwa, 'Inès Roux').getByText('depuis 1 semaine').waitFor();
  await capturer(telAwa, '241-formateur-tableau-sans-nouvelles');
  verifier(/1 a trouvé, 1 est sans nouvelles .*Sans nouvelles Inès Roux depuis 1 semaine Bloque Noah Petit cand\. 2 .*Ça avance Léa Martin cand\. 3 .*Trouvé Yanis Haddad lun\. 16 nov\. Retour Relancer Inès Roux/i.test(await texteDe(telAwa)), 'Inès n’a rien dit de la semaine : sans nouvelles, elle passe en haut du tableau, avec sa relance');
  await telAwa.click('.touche[data-geste="relancer"]');
  await laLigne(telAwa, 'Inès Roux').getByText(/relance à 10\sh/).waitFor();
  const relances = [noah, yanis, lea, ines].map((x) => lettresDe(x, 'relance-recherche').length).join();
  await telAwa.click('[data-geste="retour"]');
  await aSuivre(telAwa).waitFor();
  verifier(relances === '0,0,0,1' && (await aSuivre(telAwa).innerText()).replace(/\s+/g, ' ') === 'Recherche d’alternance 1 bloque', 'Awa relance Inès, et personne d’autre : « À suivre » n’en parle plus');
  const ordiJulien = await ouvrir('julien', julien, { classes: [{ ...classe.chezUnResponsable('adjoint'), porte }], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: ORDI });
  await aSuivre(ordiJulien).getByText('1 bloque', { exact: true }).waitFor();
  await aSuivre(ordiJulien).click();
  await ordiJulien.getByRole('button', { name: 'Inès Roux' }).click();
  await ordiJulien.getByText(/Relance le lun\. 23 nov\., 10\sh\s\d\d, par Awa Diallo\./).waitFor();
  verifier((await ordiJulien.locator('[data-geste="relancer"]').count()) === 0, 'une relance par jour pour tous les responsables : Julien, qui ouvre l’app après, voit celle d’Awa');

  // Des textes falsifiés, par des apprenants de la classe et par Kevin, que personne n'a accepté.
  const { quand: deLeaLe } = (await pointsDe('awa', lea))[0];
  await direA([awa], kevin, '2026-11-23', 'trouve', [1, 1, 1]);
  await direA([awa], lea, '2026-11-16', 'trouve', [9, 9, 9], { quand: deLeaLe - 1000 });
  await direA([awa], noah, '2026-11-23', 'trouve', [1, 1, 1], { pour: coeur.nouveau_code_de_classe() });
  await direA([awa], noah, '2026-11-23', 'trouve', [1, 1, 1], { preuve: coeur.nouveau_fichier('virus.exe', 'application/octet-stream', contrat) });
  const parYanis = (quoi) => yanis.ecrire_aux_responsables(code, JSON.stringify({ v: 1, ...quoi }), horloge());
  await ecrireA(lea, lettresDe(ines, 'relance-recherche')[0]);
  await ecrireA(lea, { t: 'relance-recherche', lettre: parYanis({ t: 'relance-recherche', cle: lea.cle() }) });
  await ecrireA(lea, { t: 'recu-point', lettre: parYanis({ t: 'recu-point', point: deLeaLe, cle: lea.cle() }) });

  const telInes = await lApprenant('ines', ines, dInes);
  await telInes.getByText(/à faire · semaine du 23 nov\. · redemandé par Awa Diallo/).waitFor();
  await capturer(telInes, '242-apprenant-questionnaire-redemande');
  await questionnaire(telInes).first().click();
  await telInes.fill('#reponse-0', '1');
  await repondre(telInes, 'Ça avance');
  await telLea.click('.touche[data-geste="faireLePoint"]');
  await telLea.getByText('Compte ce que tu as fait depuis le lun. 16 nov., ta dernière réponse').waitFor();
  await telLea.fill('#reponse-0', '2');
  await repondre(telLea, 'Ça avance');
  await jusqua(async () => (await pointsDe('awa', ines)).length === 1 && (await pointsDe('awa', lea)).length === 2, 'les réponses d’Inès et de Léa chez Awa');
  const [avant] = await pointsDe('awa', lea);
  verifier(!(await pointsDe('awa', kevin)).length && avant.quand === deLeaLe && avant.reponses.join() === '3,0,0' && (await pointsDe('awa', noah)).length === 1, 'chez Awa : ni la réponse de Kevin, ni une plus ancienne de Léa, ni celles de Noah pour une autre classe, ou avec un fichier que l’app ne montre pas');
  const chezLea = (await classeDe('lea')).maRecherche;
  verifier(!chezLea.relance && chezLea.points[0].recues && Object.keys(chezLea.points[0].recues).every((cle) => [awa, julien].some((r) => r.cle() === cle)), 'chez Léa : la relance d’Inès, celle qu’a signée Yanis et son reçu ne comptent pas');

  // Le 7 décembre. Plus personne ne répond.
  await avancer(14 * JOUR);
  await aSuivre(telAwa).getByText('3 sans nouvelles', { exact: true }).waitFor();
  await aSuivre(telAwa).click();
  const muets = () => telAwa.locator('.bloc', { hasText: /Sans nouvelles/i }).locator('.rangee').allInnerTexts();
  verifier((await muets()).map((t) => t.replace(/\s+/g, ' ')).join(' / ') === 'Noah Petit depuis 3 semaines / Léa Martin depuis 2 semaines / Inès Roux depuis 2 semaines', `deux semaines après, celui dont on est sans nouvelles depuis le plus longtemps est en haut (${(await muets()).join(' / ').replace(/\s+/g, ' ')})`);
  await telAwa.click('.touche[data-geste="relancer"]');
  await laLigne(telAwa, 'Noah Petit').getByText(/relance à 10\sh/).waitFor();
  // Personne n'ouvrira l'app d'ici janvier : c'est cette copie de la porte que Sandrine trouvera.
  await jusqua(() => sous(coeur.etiquette_de_classe(code)).some((e) => e.created_at > horloge() / 1000 - 60), 'la porte redonnée aux relais');
  await avancer(JOUR);
  await telAwa.locator('.touche', { hasText: 'Relancer les 3' }).waitFor();
  await telAwa.click('[data-geste="retour"]');
  await telAwa.locator('.touche[data-geste="lancer"]').waitFor();
  verifier((await aSuivre(telAwa).count()) === 0, 'relancés lundi, « À suivre » les laisse jusqu’au lundi suivant, et le tableau propose encore de les relancer');

  // Le 4 janvier, les relais ont effacé ce qui date de novembre. Sandrine entre comme adjointe.
  await Promise.all(['awa', 'julien', 'yanis', 'lea', 'ines'].map(eteindre));
  await avancer(27 * JOUR);
  const { responsables: [chef] } = coeur.lire_porte(code, classe.porte);
  const telSandrine = await ouvrir('sandrine', sandrine, {}, { url: `/index.html#a=${code}.${coeur.cle_courte(chef.cle)}.${JETON}.c` });
  await telSandrine.fill('#prenom', 'Sandrine');
  await telSandrine.fill('#nom', 'Robert');
  await telSandrine.click('.touche');
  await rallumer('awa');
  await telAwa.click('[data-geste="accepterAdjoint"]');
  await telSandrine.click('[data-onglet="suivi"]');
  const dejaChezAwa = lettresDe(awa, 'point').length;
  await rallumer('yanis');
  await telSandrine.click('[data-geste="tableau"]');
  await laLigne(telSandrine, 'Yanis Haddad').getByText('lun. 16 nov.').waitFor();
  verifier((await texteDe(telSandrine)).includes('1 a trouvé, 3 sont sans nouvelles') && lettresDe(awa, 'point').length === dejaChezAwa, 'Sandrine arrive en janvier : le téléphone de Yanis lui redit qu’il a trouvé, et ne redit rien à Awa');
  await laLigne(telSandrine, 'Yanis Haddad').click();
  await telSandrine.click('[data-geste="ouvrir"]');
  await telSandrine.locator('#feuilles', { hasText: 'Garage Exemple, du 1er décembre 2026' }).waitFor();
  verifier((await gardesDe('sandrine', 'fichiers')).size === 1, 'son contrat repart aussi : les relais l’avaient effacé');

  // Awa passe la classe à la recherche d'un stage, toutes les deux semaines.
  await telAwa.click('[data-geste="classe"]');
  await telAwa.click('[data-onglet="membres"]');
  await telAwa.click('[data-geste="reglages"]');
  await telAwa.click('[data-geste="questionnaire"]');
  await telAwa.locator('.choix label', { hasText: 'Un stage' }).click();
  await telAwa.getByText('Une nouvelle recherche commence : chacun y répondra, même ceux qui ont trouvé.').waitFor();
  await telAwa.locator('.choix label', { hasText: 'Toutes les deux semaines' }).click();
  await capturer(telAwa, '243-formateur-questionnaire-stage');
  await telAwa.click('.touche[data-geste="enregistrer"]');
  await telAwa.getByText(/recherche de stage · toutes les deux semaines · 4 questions · dans \d+\s/).waitFor();
  verifier((await questionnaire(telYanis).count()) === 0, 'elle change de recherche : l’écran prévient que chacun y répondra, et rien ne part avant trente secondes');
  await avancer(31_000);
  await telYanis.locator('.touche', { hasText: 'Ta recherche de stage' }).click();
  await telYanis.getByText('Compte les 14 derniers jours').waitFor();
  await repondre(telYanis, 'Je bloque');
  await telAwa.click('[data-geste="retour"]');
  await telAwa.click('[data-geste="retour"]');
  await aSuivre(telAwa, 'Recherche de stage').getByText('1 bloque').waitFor();
  await aSuivre(telAwa, 'Recherche de stage').click();
  await laLigne(telAwa, 'Yanis Haddad').click();
  await laLigne(telAwa, 'semaine du 16 nov.').click();
  await telAwa.locator('[data-geste="ouvrir"]').waitFor();
  await capturer(telAwa, '244-formateur-un-apprenant-avant');
  verifier(/Bloque semaine du 4 janv\. .*Avant semaine du 16 nov\. trouvé/i.test(await texteDe(telAwa)), 'Yanis répond pour son stage, et sa page garde ce qu’il disait de son alternance, avec son contrat');
  await avancer(7 * JOUR);
  await laisserFaire(telYanis);
  const apresUneSemaine = await questionnaire(telYanis).count();
  await avancer(7 * JOUR);
  await telYanis.locator('.touche', { hasText: 'Ta recherche de stage' }).waitFor();
  verifier(apresUneSemaine === 0, 'le questionnaire revient au bout de deux semaines, pas d’une');

  // Samedi. Karim, chef d'une autre classe, avait un questionnaire écrit par une version plus récente.
  await Promise.all(['awa', 'sandrine', 'yanis'].map(eteindre));
  await avancer(5 * JOUR);
  const autre = uneClasse('BTS SIO 1', [['Karim', 'Benali', karim]], [['Zoé', 'Préau', zoe]], LUNDI_9);
  const PLUS_RECENT = `recherche:${Buffer.from('opn-link·questionnaire·v2\nune suite').toString('base64url')}`;
  const sonAutrePorte = autre.signerLaPorte([['Karim', 'Benali', karim]], LUNDI_9 + 1, [PLUS_RECENT]);
  const ordiKarim = await ouvrir('karim', karim, { classes: [{ ...autre.chezUnResponsable('chef'), porte: sonAutrePorte }], moi: { prenom: 'Karim', nom: 'Benali' } }, { options: ORDI });
  const telZoe = await ouvrir('zoe', zoe, { classes: [{ ...autre.chezUnApprenant(autre.membres[0]), porte: sonAutrePorte }] });
  await ordiKarim.click('[data-onglet="membres"]');
  await ordiKarim.click('[data-geste="reglages"]');
  await ordiKarim.getByText('Mets à jour Opn-Link pour le lire.').waitFor();
  const suivi = ordiKarim.locator('[data-geste="suivreLaRecherche"]');
  await suivi.click();
  await suivi.getByText('éteint').waitFor();
  await suivi.click();
  await ordiKarim.getByText('Mets à jour Opn-Link pour le lire.').waitFor();
  const reglages = async (nom) => coeur.lire_porte(autre.code, (await classeDe(nom)).porte).reglages.join();
  verifier((await reglages('karim')) === PLUS_RECENT && (await questionnaire(telZoe).count()) === 0, 'un questionnaire que cette version ne lit pas : l’écran dit quoi faire, et l’éteindre puis le rallumer le garde intact (règle 10)');

  // Un suivi qu'on allume le samedi commence le lundi.
  const sansSuivi = autre.signerLaPorte([['Karim', 'Benali', karim]], horloge() + 60_000);
  await ecrireDansLaBase('karim', 'classes', [[`${autre.code} porte`, { porte: sansSuivi }], [`${autre.code} questionnaireEteint`]]);
  await ordiKarim.reload();
  await ordiKarim.click('[data-onglet="membres"]');
  await ordiKarim.click('[data-geste="reglages"]');
  await suivi.getByText('éteint').waitFor();
  await suivi.click();
  await ordiKarim.getByText('recherche d’alternance · chaque semaine · 4 questions · dès le lun. 25 janv.').waitFor();
  await capturer(ordiKarim, '245-formateur-suivi-allume-un-samedi');
  await jusqua(async () => (await reglages('zoe')) === (await reglages('karim')), 'le questionnaire chez Zoé');
  await laisserFaire(telZoe);
  const samedi = await questionnaire(telZoe).count();
  await ordiKarim.click('[data-geste="retour"]');
  await ordiKarim.click('[data-onglet="suivi"]');
  await ordiKarim.click('[data-geste="tableau"]');
  await ordiKarim.getByText('recherche d’alternance · le questionnaire part le lun. 25 janv.').waitFor();
  await avancer(2 * JOUR);
  await telZoe.locator('.touche[data-geste="faireLePoint"]').waitFor();
  verifier(samedi === 0, 'allumé un samedi, le suivi commence lundi : l’écran de Karim le dit, et Zoé n’a rien avant');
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
