// Le bureau du centre, jour après jour. Mardi 17 novembre, Julien oublie de clore son appel, et la feuille
// d'Awa se perd en route. Sandrine et Nadia, du centre, relancent, n'attendent plus, et chacune voit ce
// qu'a fait l'autre. Les absences se règlent, les feuilles s'exportent, et ce qui change ensuite est de
// nouveau à exporter. Camille arrive jeudi : on ne lui demande rien d'avant. Neuf semaines plus tard, il
// n'en reste rien.
//
// bureau.mjs vérifie le premier jour, et les écrans.
//
// npm run construire, puis npm run bureau-suites.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, avancer, boiteDe, capturer, capturerLEchec, coeur, conclure, eteindre, horloge, jusqua, lancerLeNavigateur, net, ouvrirUnAppareil, pages } from './banc.mjs';
import { enregistre, publierSur, rallumer, regler, seTient, serveur, stocke, textes, uneClasse, verifier } from './banc.mjs';

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
/// Un jour de novembre 2026, à l'heure de Paris.
const le = (jour, heure) => new Date(`2026-11-${jour}T${heure}:00+01:00`).getTime();
regler(new Date(le('17', '16:58')));
const relais = await lancerRelais(0, { horloge });
const navigateur = await lancerLeNavigateur();

const [sandrine, nadia, camille, awa, julien, karim, noah, lea, tom, zoe] = Array.from({ length: 10 }, () => new coeur.Appareil());
const RESPONSABLES = [['Sandrine', 'Robert', sandrine, 'centre'], ['Nadia', 'Colin', nadia, 'centre'], ['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]];
const classe = (nom, apprenants) => ({ ...uneClasse(nom, RESPONSABLES, apprenants, le('02', '09:00')), nom, apprenants });
const sio = classe('BTS SIO 2', [['Karim', 'Benali', karim], ['Noah', 'Petit', noah], ['Léa', 'Martin', lea]]);
const mco = classe('BTS MCO 1', [['Tom', 'Garcia', tom], ['Zoé', 'Perrin', zoe]]);
const DEUX = [sio, mco];

const ecrireA = (cles, c, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code: c.code, ...lettre })), 30);
const LANCE = { matin: '09:02', 'apres-midi': '13:32' };
const tenir = (c, par, jour, demi, absents = [], heure = LANCE[demi]) =>
  c.tenirLAppel(par, `2026-11-${jour}`, demi, le(jour, heure), c.apprenants.filter(([, , a]) => !absents.includes(a)).map(([, , a], n) => [a, 'reseau', n]));
/// Les autres responsables voient un appel, ouvert ou clos, sur le fil de la classe.
const annoncer = (c, appel, quand) => publierSur(relais, coeur.etiquette_du_fil(c.fil), coeur.chiffrer_pour_le_fil(c.fil, appel.annonce(c.fil, quand)), 30);
const feuilleA = async (c, appel, eux) => {
  for (const a of eux) await ecrireA(a, c, { t: 'feuille', porte: c.porte, journal: appel.journal() });
};
const closes = new Map();
for (const [jour, demi] of [['13', 'matin'], ['13', 'apres-midi'], ['16', 'matin'], ['16', 'apres-midi'], ['17', 'matin']])
  for (const [c, par] of [[sio, julien], [mco, awa]]) {
    const appel = tenir(c, par, jour, demi);
    appel.clore(le(jour, LANCE[demi]) + 18 * MINUTE);
    closes.set(`${c.nom} ${jour} ${demi}`, appel);
    await feuilleA(c, appel, [sandrine, nadia]);
  }
const oublie = tenir(sio, julien, '17', 'apres-midi', [noah]);
await annoncer(sio, oublie, le('17', '13:32'));

const tuteur = { cle: karim.cle(), quand: le('09', '10:00'), secret: coeur.nouvelle_cle_de_tuteur(), mail: 'c.besson@atelier-exemple.fr' };
const chez = (c, role) => ({ ...c.chezUnResponsable(role), ...(c === sio ? { tuteurs: [tuteur] } : {}) });
const sansLesMails = () => {
  const { click } = HTMLAnchorElement.prototype;
  HTMLAnchorElement.prototype.click = function () {
    if (this.protocol !== 'mailto:') click.call(this);
  };
};
const ouvrir = async (nom, options, cles, stockage, { enAvance = 0, url } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge() + enAvance), url, cles: cles.secrets(), liste: { principaux: [relais.url], secours: [] }, stockage, avant: sansLesMails });
  page.setDefaultTimeout(12_000);
  return page;
};
const saClasse = async (nom, c) => (await stocke(pages[nom].page, nom, 'classes')).find((x) => x.code === c.code);
const sontArrivees = (nom, c, combien) => jusqua(async () => (await saClasse(nom, c)).feuilles?.length === combien, `${combien} feuilles de ${c.nom} chez ${nom}`);
const sonAnnonce = (nom, c, etat) => jusqua(async () => (await saClasse(nom, c)).annoncesAppel?.at(-1)?.etat === etat, `l’appel de ${c.nom}, ${etat}, chez ${nom}`);
/// Avance l'heure, et laisse les écrans s'en apercevoir.
const passer = async (ms) => {
  await avancer(ms);
  await new Promise((ok) => setTimeout(ok, 1300));
};
const jusquAu = (jour, heure) => passer(le(jour, heure) - horloge());

/// Ce que dit « À compléter » : la réponse, puis ce qui manque.
const lignes = (page) => textes(page.locator('.manques > div, .rangee.a-completer'));
const ligne = (page, quoi) => page.locator('.manques > div, .rangee.a-completer', { hasText: quoi });
const reponse = async (page) => net(await page.locator('.reponse > div').first().innerText());
const toutDit = async (page) => [await reponse(page), ...(await lignes(page))].join(' / ');
/// Attend que « À compléter » dise ça, et rend ce qu'il dit.
const dira = async (page, quoi) => {
  await jusqua(async () => (await toutDit(page)).includes(quoi), quoi).catch(() => {});
  return toutDit(page);
};
const revenir = async (page) => {
  if (page === ordi) {
    await page.locator('.cote .rangee', { hasText: 'BTS MCO 1' }).click();
    await page.locator('.cote [data-geste="bureau"]').click();
  } else {
    await page.click('[data-geste="mesCours"]');
    await page.click('[data-geste="retour"]');
  }
  await page.locator('.reponse').waitFor();
};
/// Sandrine exporte le mois d'une classe, et revient à « À compléter ». L'app laisse 50 ms à l'écran avant de
/// faire le PDF : `pendant` s'y glisse.
const exporter = async (c, pendant) => {
  await ordi.locator('.cote .rangee', { hasText: c.nom }).click();
  await ordi.locator('#exporter').waitFor();
  await enregistre(ordi, async () => {
    if (!pendant) return ordi.click('#exporter');
    await ordi.evaluate(() => {
      const { setTimeout } = window;
      window.setTimeout = (geste, ms, ...suite) => (ms === 50 ? ((window.reprendre = geste), 0) : setTimeout(geste, ms, ...suite));
      window.rendreLHeure = () => (window.setTimeout = setTimeout);
    });
    await ordi.click('#exporter');
    await ordi.waitForFunction(() => window.reprendre);
    await pendant();
    await ordi.evaluate(() => (window.rendreLHeure(), window.reprendre()));
  });
  await ordi.locator('.cote [data-geste="bureau"]').click();
  await ordi.locator('.reponse').waitFor();
};

let ordi;
let tel;
try {
  ordi = await ouvrir('sandrine', ORDI, sandrine, { classes: DEUX.map((c) => chez(c, 'chef')), moi: { prenom: 'Sandrine', nom: 'Robert' } });
  // L'horloge de Nadia a cinq minutes d'avance.
  tel = await ouvrir('nadia', TEL, nadia, { classes: DEUX.map((c) => chez(c, 'adjoint')), moi: { prenom: 'Nadia', nom: 'Colin' } }, { enAvance: 5 * MINUTE });
  for (const nom of ['sandrine', 'nadia']) for (const c of DEUX) await sontArrivees(nom, c, 5);
  await sonAnnonce('sandrine', sio, 'ouvert');
  await passer(0);

  // Mardi, 17 h. Un appel ouvert ne manque qu'une fois la demi-journée finie.
  const avantLaFin = await toutDit(ordi);
  await jusquAu('17', '17:01');
  const aLaFin = await dira(ordi, 'pas close');
  verifier(
    avantLaFin === 'Complet jusqu’au mardi 17 novembre Rien ne manque. Pas encore exporté' && aLaFin === 'Complet jusqu’au lundi 16 novembre Pas encore exporté / mar. 17 nov. feuille BTS SIO 2, après-midi pas close · lancée par Julien Morel à 13 h 32 Relancer Julien Morel',
    `un appel ouvert ne manque pas avant 17 h, et manque après (${avantLaFin} ; ${aLaFin})`,
  );

  // Awa fait cours le soir. Son appel a une heure, puis sa feuille a une minute pour arriver.
  await jusquAu('17', '18:10');
  const soir = tenir(mco, awa, '17', 'apres-midi', [], '18:10');
  await annoncer(mco, soir, le('17', '18:10'));
  await sonAnnonce('sandrine', mco, 'ouvert');
  await jusquAu('17', '19:08');
  const dansLHeure = await lignes(ordi);
  await jusquAu('17', '19:12');
  const uneHeureApres = await dira(ordi, 'BTS MCO 1');
  verifier(dansLHeure.length === 1 && uneHeureApres.includes('BTS MCO 1, après-midi pas close · lancée par Awa Diallo à 18 h 10 Relancer Awa Diallo'), `un cours tenu hors des horaires a une heure avant de manquer (${uneHeureApres})`);
  await jusquAu('17', '19:30');
  soir.clore(horloge());
  await annoncer(mco, soir, horloge());
  await sonAnnonce('sandrine', mco, 'clos');
  await passer(0);
  const dansLaMinute = await lignes(ordi);
  await jusquAu('17', '19:32');
  const uneMinuteApres = await dira(ordi, 'BTS MCO 1');
  verifier(dansLaMinute.length === 1 && uneMinuteApres.includes('BTS MCO 1, après-midi pas encore arrivée · close par Awa Diallo à 19 h 30 Relancer Awa Diallo'), `close, une feuille a une minute pour arriver (${uneMinuteApres})`);

  // Elle s'est perdue en route. Le téléphone d'Awa l'a : relancé par Sandrine, il la renvoie à tout le monde.
  await ligne(ordi, 'BTS MCO 1').getByText('Relancer Awa Diallo').click();
  await ligne(ordi, 'BTS SIO 2').getByText('Relancer Julien Morel').click();
  await ligne(tel, 'BTS MCO 1').getByText('relance à 19 h 32, par Sandrine Robert').waitFor();
  await feuilleA(mco, soir, [awa]);
  await ouvrir('awa', TEL, awa, { classes: [mco.chezUnResponsable('adjoint')], moi: { prenom: 'Awa', nom: 'Diallo' } });
  for (const nom of ['sandrine', 'nadia']) await sontArrivees(nom, mco, 6);
  await passer(0);
  const [chezSandrine, chezNadia] = [await lignes(ordi), await lignes(tel)];
  verifier(chezSandrine.length === 1 && chezNadia.length === 1 && chezSandrine[0].startsWith('mar. 17 nov. feuille BTS SIO 2'), `une feuille perdue en route revient aux deux dès que le téléphone d’Awa s’ouvre (${chezNadia.join(' / ')})`);
  await eteindre('awa');

  // Mercredi. La relance d'hier est écrite, et on peut relancer de nouveau, une fois par jour.
  await jusquAu('18', '10:00');
  const lendemain = [await dira(ordi, 'Relancer Julien'), await dira(tel, 'Relancer Julien')];
  await seTient(ordi, '288-bureau-suites-lendemain', 'Le lendemain, à l’ordinateur', 32);
  verifier(
    lendemain[0].endsWith('lancée par Julien Morel à 13 h 32 · relance le mar. 17 nov. Relancer Julien Morel') && lendemain[1].endsWith('· relance le mar. 17 nov., par Sandrine Robert Relancer Julien Morel'),
    `le lendemain, la relance de la veille est écrite, et on peut relancer (${lendemain.join(' ; ')})`,
  );
  await ligne(ordi, 'BTS SIO 2').getByText('Relancer Julien Morel').click();
  await ligne(ordi, 'BTS SIO 2').getByText('Ne plus l’attendre').click();
  const sansElle = await dira(ordi, 'plus attendue');
  await ligne(tel, 'BTS SIO 2').getByText('plus attendue').waitFor();
  verifier(
    sansElle === 'Complet jusqu’au mercredi 18 novembre Rien ne manque. Pas encore exporté / mar. 17 nov. feuille BTS SIO 2, après-midi pas close · lancée par Julien Morel à 13 h 32 · plus attendue Annuler' &&
      (await reponse(tel)).startsWith('Complet jusqu’au mercredi 18 novembre') &&
      /^Réglé$/i.test(await ordi.locator('main .etiquette').first().innerText()),
    `« Ne plus l’attendre » : elle ne retient plus rien, chez Nadia non plus (${sansElle})`,
  );
  // Le dernier geste compte, même quand l'horloge de Nadia avance.
  await ligne(tel, 'BTS SIO 2').getByText('Annuler').click();
  const annulee = await dira(ordi, 'Ne plus l’attendre');
  await ligne(tel, 'BTS SIO 2').getByText('Ne plus l’attendre').click();
  await ligne(ordi, 'BTS SIO 2').getByText('Annuler').click();
  const deNouveau = await dira(tel, 'Ne plus l’attendre');
  verifier(annulee.startsWith('Complet jusqu’au lundi 16 novembre') && deNouveau.startsWith('Complet jusqu’au lundi 16 novembre'), `Nadia l’annule chez Sandrine, puis Sandrine chez Nadia, dont l’horloge avance (${annulee} ; ${deNouveau})`);
  await ligne(ordi, 'BTS SIO 2').getByText('Ne plus l’attendre').click();
  await ligne(tel, 'BTS SIO 2').getByText('plus attendue').waitFor();
  for (const page of [ordi, tel]) await revenir(page);
  verifier([await toutDit(ordi), await toutDit(tel)].every((dit) => dit === 'Complet jusqu’au mercredi 18 novembre Rien ne manque. Pas encore exporté'), `à la visite suivante, ce qui est réglé n’y est plus (${await toutDit(ordi)} ; ${await toutDit(tel)})`);

  // Julien clôt enfin. Sa feuille compte, et Noah n'y était pas. Ce matin, Karim n'était pas là.
  const cloture = horloge();
  oublie.clore(cloture);
  await annoncer(sio, oublie, cloture);
  await feuilleA(sio, oublie, [sandrine, nadia]);
  const cours = tenir(sio, julien, '18', 'matin', [karim]);
  cours.clore(le('18', '09:20'));
  await feuilleA(sio, cours, [sandrine, nadia]);
  for (const nom of ['sandrine', 'nadia']) await sontArrivees(nom, sio, 7);
  const enRetard = await dira(ordi, 'Karim');
  verifier(
    enRetard ===
      [
        'Complet jusqu’au lundi 16 novembre Pas encore exporté',
        'mar. 17 nov. absence Noah Petit · BTS SIO 2 après-midi · pas justifiée Lui écrire',
        'mer. 18 nov. absence Karim Benali · BTS SIO 2 matin · pas justifiée · entreprise pas prévenue Prévenir l’entreprise',
      ].join(' / '),
    `une feuille qu’on n’attendait plus compte quand même, et ses absences sont à régler (${enRetard})`,
  );

  // Sandrine écrit à Noah, Nadia prévient l'entreprise de Karim : c'est réglé pour les deux.
  await ligne(ordi, 'Noah Petit').getByText('Lui écrire').click();
  await ordi.click('[data-geste="envoyerMessage"]');
  await ordi.click('.chemin [data-geste="retour"]');
  await ligne(tel, 'Noah Petit').getByText(/message à .*, par Sandrine Robert/).waitFor();
  await ligne(tel, 'Karim Benali').getByText('Prévenir l’entreprise').click();
  await ligne(ordi, 'Karim Benali').getByText(/mail préparé à .* par Nadia Colin/).waitFor();
  await capturer(tel, '289-bureau-suites-telephone-regle');
  const regle = [await reponse(ordi), await reponse(tel)];
  for (const nom of ['sandrine', 'nadia']) {
    await eteindre(nom);
    await rallumer(nom);
  }
  [ordi, tel] = ['sandrine', 'nadia'].map((nom) => pages[nom].page);
  for (const page of [ordi, tel]) await page.locator('.reponse').waitFor();
  await passer(0);
  const rouvertes = [await toutDit(ordi), await toutDit(tel)];
  verifier(
    regle.every((dit) => dit.startsWith('Complet jusqu’au mercredi 18 novembre')) && rouvertes.every((dit) => dit === 'Complet jusqu’au mercredi 18 novembre Rien ne manque. Pas encore exporté'),
    `ce que l’une règle l’est aussi pour l’autre, et le reste quand les deux rouvrent l’app (${rouvertes.join(' ; ')})`,
  );

  // Sandrine exporte. La date s'arrête avant ce qui n'est pas exporté, dans toutes les classes.
  // L'app vient de se rouvrir : une classe lit d'abord ses feuilles sur l'appareil.
  await ordi.evaluate(() => {
    window.dits = [];
    window.guet = new MutationObserver(() => window.dits.push(document.querySelector('main')?.textContent.trim() ?? ''));
    window.guet.observe(document.body, { subtree: true, childList: true });
  });
  await exporter(sio);
  const dits = await ordi.evaluate(() => (window.guet.disconnect(), window.dits));
  verifier(dits.includes('') && !dits.some((dit) => dit.includes('Pas encore de feuille')), `le temps de lire ses feuilles, une classe ne dit pas qu’elle n’en a pas (${dits.length} écrans)`);
  const uneClasseSurDeux = await reponse(ordi);
  await exporter(mco);
  await seTient(ordi, '290-bureau-suites-exporte', 'Tout est exporté', 32);
  verifier(
    uneClasseSurDeux.endsWith('Exporté jusqu’au jeudi 12 novembre') && (await reponse(ordi)).endsWith('Exporté jusqu’au mercredi 18 novembre') && (await reponse(tel)).endsWith('Pas encore exporté'),
    `« Exporté jusqu’au » attend la dernière classe, et ne parle que de cet appareil (${uneClasseSurDeux} ; ${await reponse(ordi)} ; ${await reponse(tel)})`,
  );
  await ecrireA(sandrine, sio, { t: 'justification', justification: noah.justifier(sio.code, '2026-11-17', 'apres-midi', 'transport', undefined, horloge()) });
  const justifiee = await dira(ordi, 'Exporté jusqu’au lundi 16 novembre');
  const deVendredi = closes.get('BTS SIO 2 13 apres-midi');
  deVendredi.corriger(lea.cle(), false, undefined, undefined, 'Partie avant l’appel', horloge());
  await feuilleA(sio, deVendredi, [sandrine]);
  const corrigee = await dira(ordi, 'Exporté jusqu’au jeudi 12 novembre');
  verifier(justifiee.includes('Exporté jusqu’au lundi 16 novembre') && corrigee.includes('Exporté jusqu’au jeudi 12 novembre'), `une absence justifiée, puis une feuille corrigée, sont de nouveau à exporter (${justifiee} ; ${corrigee})`);
  verifier(corrigee.includes('ven. 13 nov. absence Léa Martin · BTS SIO 2 après-midi · pas justifiée Lui écrire') && corrigee.startsWith('Complet jusqu’au jeudi 12 novembre'), 'l’absence qu’ajoute une correction est à régler comme une autre');
  await exporter(sio, async () => {
    deVendredi.corriger(lea.cle(), true, undefined, undefined, 'Elle était là', horloge());
    await feuilleA(sio, deVendredi, [sandrine]);
    await jusqua(async () => (await saClasse('sandrine', sio)).feuilles.every((f) => lea.cle() in f.presents), 'la deuxième correction');
  });
  const pendant = await toutDit(ordi);
  await exporter(sio);
  verifier(
    pendant === 'Complet jusqu’au mercredi 18 novembre Rien ne manque. Exporté jusqu’au jeudi 12 novembre' && (await toutDit(ordi)) === 'Complet jusqu’au mercredi 18 novembre Rien ne manque. Exporté jusqu’au mercredi 18 novembre',
    `une correction arrivée pendant que le PDF se fait n’y est pas : elle reste à exporter (${pendant} ; ${await toutDit(ordi)})`,
  );

  // Mercredi après-midi, Julien oublie encore. Jeudi, Camille arrive au centre.
  await annoncer(sio, tenir(sio, julien, '18', 'apres-midi'), le('18', '13:32'));
  await jusquAu('19', '10:00');
  const pasLa = await dira(ordi, 'mer. 18 nov. feuille BTS SIO 2');
  verifier(pasLa.startsWith('Complet jusqu’au mardi 17 novembre Exporté jusqu’au mardi 17 novembre'), `une feuille qui n’est pas là n’est pas exportée non plus (${pasLa})`);
  await ordi.locator('.cote .rangee', { hasText: 'BTS SIO 2' }).click();
  await ordi.click('[data-onglet="membres"]');
  await ordi.click('[data-geste="nommer"]');
  await ordi.locator('.choix label', { hasText: 'Le centre' }).click();
  await ordi.click('[data-geste="montrerInvitation"]');
  const invitation = await ordi.locator('[data-lien]').getAttribute('data-lien');
  const telCamille = await ouvrir('camille', TEL, camille, {}, { url: `/index.html#${invitation.split('#')[1]}` });
  await telCamille.fill('#prenom', 'Camille');
  await telCamille.fill('#nom', 'Mercier');
  await telCamille.click('[data-geste="demander"]');
  await ordi.locator('.cote [data-geste="bureau"]').click();
  await ordi.locator('.bloc', { hasText: 'Camille Mercier demande à être adjoint' }).locator('[data-geste="accepterAdjoint"]').click();
  await telCamille.locator('.onglets').waitFor();
  for (const titre of ['Classes', 'À compléter']) {
    await telCamille.click('[data-geste="retour"]');
    await telCamille.locator('h1', { hasText: titre }).waitFor();
  }
  await jusqua(async () => (await saClasse('camille', sio)).annoncesAppel?.length, 'l’appel de mercredi chez Camille');
  // Ce matin, Julien a clos son appel, et sa feuille s'est perdue.
  const jeudi = tenir(sio, julien, '19', 'matin');
  jeudi.clore(horloge() + MINUTE);
  await annoncer(sio, jeudi, horloge() + MINUTE);
  await jusquAu('19', '12:31');
  const chezCamille = await dira(telCamille, 'jeu. 19 nov.');
  verifier(
    chezCamille === 'Complet jusqu’au mercredi 18 novembre / BTS SIO 2, matin jeu. 19 nov. · feuille pas encore arrivée · close par Julien Morel à 10 h 01 Relancer Julien Morel' && (await lignes(ordi)).length === 2,
    `Camille arrive : il lui manque la feuille d’aujourd’hui, et rien d’avant elle (${chezCamille})`,
  );

  // Nadia remplace Awa l'après-midi, et oublie de clore.
  await jusquAu('19', '13:40');
  await tel.click('[data-geste="mesCours"]');
  await tel.locator('.rangee', { hasText: 'BTS MCO 1' }).click();
  await tel.click('[data-geste="faireLAppel"]');
  await tel.click('.touche[data-geste="lancer"]');
  await tel.getByText('l’appel est ouvert').waitFor();
  await tel.click('[data-geste="bureau"]');
  await tel.locator('.reponse').waitFor();
  await jusquAu('20', '09:00');
  const parElle = await dira(tel, 'lancée par toi');
  const chezElle = (await lignes(tel)).length;
  await seTient(tel, '291-bureau-suites-telephone-son-appel', 'Son propre appel, resté ouvert');
  const chezLAutre = await dira(ordi, 'Nadia Colin');
  await ligne(tel, 'BTS MCO 1').getByText('Ouvrir l’appel').click();
  await tel.getByText('l’appel est ouvert').waitFor();
  verifier(
    chezElle === 3 && /BTS MCO 1, après-midi jeu\. 19 nov\. · feuille pas close · lancée par toi à 13 h 4\d Ouvrir l’appel/.test(parElle) && /BTS MCO 1, après-midi pas close · lancée par Nadia Colin à 13 h 4\d Relancer Nadia Colin/.test(chezLAutre),
    `l’appel qu’on a laissé ouvert soi-même manque aussi, et s’ouvre de là (${parElle} ; ${chezLAutre})`,
  );

  // Nadia n'attend plus la feuille de mercredi, puis l'attend de nouveau. Une semaine plus tard, les relais
  // n'ont plus rien du fil. Ce qui manque manque toujours.
  await tel.click('[data-geste="bureau"]');
  const deMercredi = (page) => ligne(page, 'mer. 18 nov.');
  for (const geste of ['Relancer Julien Morel', 'Ne plus l’attendre', 'Annuler']) {
    await deMercredi(tel).getByText(geste).click();
    await deMercredi(ordi).getByText({ 'Relancer Julien Morel': 'relance à', 'Ne plus l’attendre': 'plus attendue', Annuler: 'relance à' }[geste]).waitFor();
  }
  await eteindre('camille');
  await jusquAu('27', '10:00');
  const etiquettes = DEUX.map((c) => coeur.etiquette_du_fil(c.fil));
  relais.gardes.splice(0, Infinity, ...relais.gardes.filter((e) => !e.tags.some(([t, v]) => t === 'x' && etiquettes.includes(v))));
  await eteindre('sandrine');
  await rallumer('sandrine');
  ordi = pages.sandrine.page;
  const plusTard = await dira(ordi, 'Nadia Colin');
  verifier(
    (await deMercredi(ordi).innerText()).includes('relance le ven. 20 nov., par Nadia Colin') &&
      (await lignes(ordi)).map((l) => l.split(' · ')[0]).join(' / ') === 'mer. 18 nov. feuille BTS SIO 2, après-midi pas close / jeu. 19 nov. feuille BTS MCO 1, après-midi pas close / jeu. 19 nov. feuille BTS SIO 2, matin pas encore arrivée' &&
      plusTard.startsWith('Complet jusqu’au mardi 17 novembre'),
    `une semaine après, une feuille qui manque est toujours réclamée, même oubliée des relais, et le dernier mot de Nadia tient (${plusTard})`,
  );

  // Neuf semaines après, tout ça s'efface (règle 9).
  await eteindre('sandrine');
  await avancer(new Date('2027-01-22T08:00:00+01:00').getTime() - horloge());
  await rallumer('sandrine');
  ordi = pages.sandrine.page;
  const apresLesFetes = await dira(ordi, 'Rien ne manque');
  await passer(2 * HEURE);
  const enCours = await dira(ordi, 'vendredi 22');
  await passer(24 * HEURE);
  const leSamedi = await dira(ordi, 'vendredi 22');
  const gardes = Object.entries(await saClasse('sandrine', sio)).filter(([quoi]) => ['feuilles', 'annoncesAppel', 'suites', 'mailsPrepares'].includes(quoi)).map(([quoi, x]) => `${quoi} ${x.length}`);
  verifier(apresLesFetes.startsWith('Complet jusqu’au jeudi 21 janvier Rien ne manque.') && gardes.sort().join() === 'annoncesAppel 0,feuilles 0,mailsPrepares 0,suites 0', `au bout de neuf semaines, rien n’en reste sur l’appareil (${apresLesFetes} ; ${gardes.join(', ')})`);
  verifier([enCours, leSamedi].every((dit) => dit.startsWith('Complet jusqu’au vendredi 22 janvier Rien ne manque.')), `un jour compte quand il commence, et le samedi n’en est pas un (${apresLesFetes} ; ${enCours} ; ${leSamedi})`);
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
