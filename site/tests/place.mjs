// Où vont les classes d'un responsable. Au bout d'une année, une seule pèse 600 000 caractères, et
// localStorage en tient cinq millions pour tout le site : elles sont dans la base du navigateur, et la liste
// de localStorage n'en a qu'une copie, avec de quoi en rester responsable.
//
// Le téléphone d'Awa vient d'une version d'avant : elle est chef de BTS SIO 2, adjointe de BTS MCO 1, et
// suit un atelier du soir en apprenante. La base se ferme, se vide, coupe la connexion. Un second onglet
// crée une classe. L'ordinateur de Julien n'a plus de place dès le premier jour, celui de Sandrine n'a pas
// de base, et la page de Nadia s'est fermée au milieu.
//
// npm run construire, puis npm run place.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, pages, regler, serveur, site, uneClasse } from './banc.mjs';
import { avancer, boiteDe, capturer, capturerLEchec, conclure, ecrireDansLaBase, eteindre, eteindreSurPlace, gardesDe, jusqua, ouvrirUnAppareil, publierSur, rallumer, stocke, texteDe, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T09:05:00+01:00');
const ENTREE = MERCREDI.getTime() - 9 * 86_400_000;
regler(MERCREDI);
const relais = await lancerRelais(0, { horloge });
const LISTE = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, nadia, lea, yanis] = Array.from({ length: 6 }, () => new coeur.Appareil());
const [AWA, JULIEN, SANDRINE, NADIA] = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien], ['Sandrine', 'Robert', sandrine, 'centre'], ['Nadia', 'Colin', nadia]];
const [LEA, YANIS] = [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis]];
const sio2 = uneClasse('BTS SIO 2', [AWA, JULIEN, SANDRINE, NADIA], [LEA, YANIS], ENTREE);
const mco1 = uneClasse('BTS MCO 1', [JULIEN, AWA], [LEA], ENTREE);
const soir = uneClasse('Atelier du soir', [NADIA], [AWA], ENTREE);

const uneAnnonce = (c, par, texte, quand = horloge()) => par.publier_annonce(c.fil, coeur.nouvel_identifiant(), quand, texte, quand, quand);
const surLeFil = (c, texte) => publierSur(relais, coeur.etiquette_du_fil(c.fil), coeur.chiffrer_pour_le_fil(c.fil, texte));
const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify(lettre)));
const unMessage = (de, texte, quand = horloge()) => ({ v: 1, t: 'message', code: sio2.code, message: de.ecrire_message(sio2.code, awa.cle(), undefined, texte, quand, quand) });

const ouvrir = async (nom, a, options = {}, ecran = TEL) => {
  const page = await ouvrirUnAppareil(navigateur, nom, ecran, { quand: new Date(horloge()), cles: a.secrets(), liste: LISTE, attendues: /WebSocket|Failed to load resource/, ...options });
  page.setDefaultTimeout(10_000);
  return page;
};
/// Ce qu'il y a dans localStorage, sans la base.
const laListe = (nom) => pages[nom].page.evaluate((c) => JSON.parse(localStorage.getItem(c) ?? '[]'), `opl_proto_${nom}_classes`);
const laCopie = async (nom, c) => (await laListe(nom)).find((x) => x.code === c.code);
const enEntier = async (nom, c) => (await stocke(pages[nom].page, nom, 'classes')).find((x) => x.code === c.code);
const enBase = async (nom, c) => (await laCopie(nom, c))?.enBase === true;
const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lancer = (page) => page.locator('[data-geste="lancer"]');
const mesCours = (page) => page.locator('[data-geste="choisir"]');

try {
  // Le téléphone d'Awa, gardé par la version d'avant : trois classes entières dans localStorage.
  const messages = Array.from({ length: 40 }, (_, n) => ({ de: lea.cle(), pour: awa.cle(), quand: ENTREE + n * 60_000, arrivee: ENTREE + n * 60_000, texte: `Question ${n + 1} sur le dossier. ${'Voici où j’en suis. '.repeat(20)}` }));
  const suites = [{ quoi: 'message', cle: lea.cle(), date: '2026-11-10', demi: 'matin', par: awa.cle(), quand: ENTREE + 86_400_000 }];
  const deSio2 = { ...sio2.chezUnResponsable('chef'), messages, suites, cours: ['2026-11-10 matin'], nouveaute: { v: 99, choses: ['à garder'] } };
  const deMco1 = { ...mco1.chezUnResponsable('adjoint'), venuLe: ENTREE, annoncesDeLaClasse: [uneAnnonce(mco1, julien, 'Le stage se choisit avant Noël.', ENTREE)] };
  const support = coeur.nouveau_fichier('plan.pdf', 'application/pdf', Buffer.from('%PDF-1.7 le plan du cours'));
  deSio2.supports = [{ id: 's1', par: awa.cle(), quand: ENTREE, arrivee: ENTREE, titre: 'Le plan', texte: 'opn-link·support·v99', fichier: support }];
  const tel = await ouvrir('awa', awa, {
    url: '/vide',
    attendues: /WebSocket|Failed to load resource|UnknownError/,
    stockage: { classes: [soir.chezUnApprenant(soir.membres[0]), deSio2, deMco1], moi: { prenom: 'Awa', nom: 'Diallo' }, fichiers: true, 'derniere-classe': sio2.code },
  });
  const orphelin = coeur.nouveau_fichier('ancien.pdf', 'application/pdf', Buffer.from('%PDF-1.7 plus personne ne le cite'));
  const empreinte = (texte) => coeur.lire_fichier(texte).empreinte;
  await ecrireDansLaBase('awa', 'fichiers', [[empreinte(support), 'le plan'], [empreinte(orphelin), 'un ancien']]);
  const avant = await tel.evaluate((c) => localStorage.getItem(c).length, 'opl_proto_awa_classes');
  pages.awa.adresse = `${site}/index.html?appareil=awa`;
  await rallumer('awa');
  await lancer(tel).waitFor();
  await jusqua(async () => (await enBase('awa', sio2)) && (await enBase('awa', mco1)), 'les deux classes d’Awa dans la base');
  const apres = await tel.evaluate((c) => localStorage.getItem(c).length, 'opl_proto_awa_classes');
  const [sio2Reprise, mco1Reprise] = [await enEntier('awa', sio2), await enEntier('awa', mco1)];
  verifier(
    ['messages', 'suites', 'cours', 'membres', 'fil', 'nouveaute'].every((champ) => pareil(sio2Reprise[champ], deSio2[champ])) && pareil(mco1Reprise.annoncesDeLaClasse, deMco1.annoncesDeLaClasse) && mco1Reprise.venuLe === ENTREE,
    'les classes gardées par la version d’avant passent dans la base, entières, avec ce que l’app n’y comprend pas',
  );
  const copie = await laCopie('awa', sio2);
  verifier(
    !copie.messages && !copie.suites && !copie.supports && copie.role === 'chef' && copie.fil === sio2.fil && pareil(copie.membres, sio2.membres) && apres < avant / 3,
    `localStorage n’en garde que de quoi en rester responsable (${avant} caractères avant, ${apres} après)`,
  );
  verifier(pareil((await laListe('awa')).map((c) => c.code), [soir.code, sio2.code, mco1.code]) && !(await enBase('awa', soir)) && !!(await laCopie('awa', soir)).acceptation, 'l’ordre ne change pas, et la classe qu’Awa suit en apprenante reste entière dans localStorage');
  await jusqua(async () => (await gardesDe('awa', 'fichiers')).size === 1, 'le balayage des fichiers');
  verifier((await gardesDe('awa', 'fichiers')).has(empreinte(support)), 'à l’ouverture, le fichier que cite une classe de la base reste, et celui que plus rien ne cite s’efface');

  // Un message arrive : lui seul se réécrit.
  await tel.evaluate(() => {
    window.__ecrits = [];
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = function (chose, cle) {
      window.__ecrits.push(cle);
      return put.call(this, chose, cle);
    };
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (cle, texte) {
      if (cle.endsWith('_classes')) window.__ecrits.push('la liste');
      return setItem.call(this, cle, texte);
    };
  });
  await ecrireA(awa, unMessage(yanis, 'Je serai en retard demain.'));
  await jusqua(async () => (await enEntier('awa', sio2)).messages.length === 41, 'le message de Yanis dans la base');
  const ecrits = await tel.evaluate(() => window.__ecrits);
  verifier(pareil([...new Set(ecrits)], [`${sio2.code} messages`]), `un message arrive : seuls les messages de sa classe se réécrivent (${[...new Set(ecrits)].map((c) => c.replace(/^\w{15} /, '')).join(', ')})`);
  await surLeFil(soir, uneAnnonce(soir, nadia, 'Samedi, on commence à 10 h.'));
  await jusqua(async () => (await laCopie('awa', soir)).annoncesDeLaClasse?.length === 1, 'l’annonce de l’atelier');
  const ordre = (await laListe('awa')).map((c) => c.code);
  verifier(!(await laCopie('awa', sio2)).messages && (await enBase('awa', sio2)) && pareil(ordre, [soir.code, sio2.code, mco1.code]), 'l’atelier change dans localStorage : les deux autres classes n’y reviennent pas, et l’ordre reste le même');

  // Awa publie une annonce et quitte aussitôt.
  await tel.click('[data-geste="classe"]');
  await tel.click('[data-onglet="fil"]');
  await tel.fill('#annonce', 'Pas de cours demain.');
  await tel.evaluate(() => {
    document.querySelector('[data-geste="publier"]').click();
    location.href = '/icone-192.png';
  });
  await tel.waitForURL('**/icone-192.png');
  verifier((await enEntier('awa', sio2)).annonceEnAttente?.texte === 'Pas de cours demain.', 'un geste fait juste avant de fermer l’app se garde');
  // Elle la rouvre et annule. Le téléphone, à court de mémoire, tue l'app avant qu'elle ait fini de se dessiner.
  const tuee = await pages.awa.contexte.newPage();
  tuee.setDefaultTimeout(10_000);
  await tuee.goto(pages.awa.adresse);
  await tuee.click('[data-geste="classe"]');
  await tuee.click('[data-onglet="fil"]');
  await tuee.locator('[data-geste="annulerAnnonce"]').waitFor();
  const systeme = await pages.awa.contexte.newCDPSession(tuee);
  const occupee = tuee
    .evaluate(async () => {
      document.querySelector('[data-geste="annulerAnnonce"]').click();
      // Ce que le geste a commencé d'écrire part, et la page ne fait plus rien d'autre.
      for (let n = 0; n < 200; n++) await null;
      for (let n = 0; n < 1e10; n++) window.occupee = n;
    })
    .catch(() => {});
  await new Promise((ok) => setTimeout(ok, 300));
  void systeme.send('Page.crash').catch(() => {});
  await occupee;
  await tuee.close();
  verifier(!(await enEntier('awa', sio2)).annonceEnAttente, 'le téléphone tue l’app juste après un geste : il se garde aussi');
  await ecrireDansLaBase('awa', 'fichiers', [[empreinte(orphelin), 'un ancien']]);
  await rallumer('awa');
  await lancer(tel).waitFor();
  await jusqua(async () => !(await gardesDe('awa', 'fichiers')).has(empreinte(orphelin)), 'le balayage à l’ouverture suivante');
  verifier((await gardesDe('awa', 'fichiers')).has(empreinte(support)), 'aux ouvertures suivantes aussi, le balayage attend que la base soit relue');

  // iOS coupe la connexion à la base d'une app restée derrière.
  await tel.evaluate(() => {
    const { transaction } = IDBDatabase.prototype;
    IDBDatabase.prototype.transaction = function (...demande) {
      IDBDatabase.prototype.transaction = transaction;
      window.__coupee = true;
      this.close();
      return transaction.apply(this, demande);
    };
  });
  await ecrireA(awa, unMessage(yanis, 'Finalement je suis à l’heure.'));
  await jusqua(async () => (await enEntier('awa', sio2)).messages.length === 42, 'le second message de Yanis');
  verifier((await tel.evaluate(() => window.__coupee)) && !(await texteDe(tel)).includes('ne se garde pas'), 'la connexion à la base coupée, l’écriture se refait sur une neuve, sans rien dire');

  // Le navigateur n'ouvre plus la base.
  await eteindreSurPlace('awa');
  await pages.awa.contexte.addInitScript(() => {
    if (location.protocol === 'about:' || !sessionStorage.getItem('sans-base')) return;
    IDBFactory.prototype.open = () => {
      const demande = { error: new DOMException('', 'UnknownError') };
      queueMicrotask(() => demande.onerror());
      return demande;
    };
  });
  await tel.evaluate(() => sessionStorage.setItem('sans-base', '1'));
  const listeAvant = await laListe('awa');
  await rallumer('awa');
  await tel.getByText('Opn-Link ne s’ouvre pas').first().waitFor();
  await capturer(tel, '293-base-fermee');
  verifier((await texteDe(tel)).includes('Ce navigateur ne relit pas ce qu’il garde de tes classes. Rien n’est effacé.') && pareil(await laListe('awa'), listeAvant), 'la base ne s’ouvre plus : l’écran le dit et quoi faire, et la liste reste telle quelle');
  await tel.evaluate(() => sessionStorage.removeItem('sans-base'));
  await tel.click('[data-geste="reessayer"]');
  await lancer(tel).waitFor();
  verifier((await enEntier('awa', sio2)).messages.length === 42, '« Réessayer » : tout est là');

  // Chrome efface la base quand la place manque, pas localStorage.
  await eteindreSurPlace('awa');
  await tel.evaluate(async () => {
    for (const { name } of await indexedDB.databases()) await new Promise((ok) => (indexedDB.deleteDatabase(name).onsuccess = ok));
  });
  await rallumer('awa');
  await lancer(tel).waitFor();
  await jusqua(async () => (await enBase('awa', sio2)) && (await enBase('awa', mco1)) && !!(await enEntier('awa', sio2)).effacee, 'les classes rangées à nouveau');
  const revenue = await enEntier('awa', sio2);
  verifier(revenue.role === 'chef' && pareil(revenue.membres, sio2.membres) && revenue.fil === sio2.fil && !revenue.suites, 'la base effacée par le navigateur : Awa reste chef, avec sa classe');
  await jusqua(async () => (await enEntier('awa', sio2)).messages?.length === 2, 'les messages que les relais ont encore');
  verifier(true, 'ce que les relais gardent encore revient');

  // Un second onglet crée une classe. Le premier, ouvert avant, la trouve en revenant à « Mes cours ».
  const second = await pages.awa.contexte.newPage();
  second.setDefaultTimeout(10_000);
  await second.goto(`${site}/index.html?appareil=awa#creer`);
  await second.fill('#classe', 'BTS NDRC 1');
  await second.fill('#centre', 'Centre Exemple');
  await second.click('[data-geste="creer"]');
  await second.getByText('Inviter des apprenants').waitFor();
  await jusqua(async () => (await laListe('awa')).length === 4 && (await laListe('awa')).at(-1).enBase, 'la classe neuve dans la base');
  await second.click('[data-geste="classe"]');
  await second.click('[data-onglet="fil"]');
  await second.fill('#annonce', 'Bienvenue à tous.');
  await second.click('[data-geste="publier"]');
  const laNeuve = async () => enEntier('awa', (await laListe('awa')).at(-1));
  await jusqua(async () => (await laNeuve()).annonceEnAttente, 'la première annonce de la classe neuve');
  await second.close();
  await tel.click('[data-geste="mesCours"]');
  await tel.locator('[data-geste="retour"]').click();
  await tel.click('[data-geste="mesCours"]');
  await mesCours(tel).nth(3).waitFor();
  await mesCours(tel).filter({ hasText: 'BTS NDRC 1' }).click();
  await tel.getByText('Inviter des apprenants').waitFor();
  await tel.click('[data-geste="classe"]');
  await tel.click('[data-onglet="fil"]');
  verifier((await texteDe(tel)).includes('Ton annonce part à la classe') && !(await laNeuve()).effacee, 'une classe créée dans un autre onglet s’ouvre dans celui-ci, entière');
  await tel.click('[data-geste="annulerAnnonce"]');
  await tel.click('[data-geste="retour"]');

  // Un mois plus tard, l'app redemande au navigateur de ne rien effacer : Chrome accepte quand on l'ouvre souvent.
  await tel.evaluate(() => {
    window.__demandes = 0;
    navigator.storage.persist = async () => !!++window.__demandes;
  });
  const clore = async () => {
    await tel.click('[data-geste="clore"]');
    await tel.getByText('Annuler la clôture').waitFor();
  };
  await tel.click('[data-geste="mesCours"]');
  await mesCours(tel).filter({ hasText: 'BTS SIO 2' }).click();
  await tel.click('[data-geste="lancer"]');
  await clore();
  const leJourMeme = await tel.evaluate(() => window.__demandes);
  await avancer(31 * 86_400_000);
  // Le doigt est plus rapide que la seconde de l'app : la feuille de l'appel d'avant n'est pas encore partie.
  await tel.evaluate(() => {
    dispatchEvent(new Event('place'));
    document.querySelector('[data-geste="lancer"]').click();
  });
  await jusqua(async () => (await gardesDe('awa', 'feuilles')).size === 1, 'la feuille de l’appel d’avant chez Awa');
  verifier(true, 'un appel lancé dès que celui d’avant est définitif : sa feuille se garde');
  await clore();
  verifier(leJourMeme === 0 && (await tel.evaluate(() => window.__demandes)) === 1, 'l’app a demandé au navigateur de garder ses classes en les rangeant : à la clôture, elle ne le redemande qu’au bout d’un mois');
  regler(MERCREDI);

  // La page de Nadia s'est fermée entre la base et la liste : la liste a la classe entière, plus récente.
  const telNadia = await ouvrir('nadia', nadia, { url: '/vide', stockage: { classes: [{ ...sio2.chezUnResponsable('adjoint'), venuLe: ENTREE, messages: messages.slice(0, 3) }], moi: { prenom: 'Nadia', nom: 'Colin' } } });
  const vieille = { ...sio2.chezUnResponsable('adjoint'), venuLe: ENTREE, messages: messages.slice(0, 1), envoiEnAttente: { titre: 'déjà parti' } };
  await ecrireDansLaBase('nadia', 'classes', Object.entries(vieille).map(([champ, valeur]) => [`${sio2.code} ${champ}`, { [champ]: valeur }]));
  pages.nadia.adresse = `${site}/index.html?appareil=nadia`;
  await rallumer('nadia');
  await lancer(telNadia).waitFor();
  await jusqua(() => enBase('nadia', sio2), 'la classe de Nadia dans la base');
  const chezNadia = await enEntier('nadia', sio2);
  verifier(chezNadia.messages.length === 3 && !chezNadia.envoiEnAttente, 'la page fermée avant la fin : la classe entière de localStorage passe avant celle de la base');

  // L'ordinateur de Julien n'a plus de place dès le premier jour.
  const deJulien = { ...sio2.chezUnResponsable('adjoint'), venuLe: ENTREE, messages: messages.slice(0, 5) };
  const ordi = await ouvrir('julien', julien, { url: '/vide', stockage: { classes: [deJulien], moi: { prenom: 'Julien', nom: 'Morel' } } }, ORDI);
  const place = await pages.julien.contexte.newCDPSession(ordi);
  const { origin } = new URL(site);
  await place.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 });
  pages.julien.adresse = `${site}/index.html?appareil=julien`;
  await rallumer('julien');
  await jusqua(async () => (await laCopie('julien', sio2)).feuilles?.length === 1, 'la feuille close par Awa');
  await ordi.getByText('Plus de place sur cet appareil · la suite ne se garde pas').first().waitFor();
  await capturer(ordi, '294-base-pleine');
  verifier(!(await enBase('julien', sio2)) && (await laCopie('julien', sio2)).messages.length === 5, 'plus de place dès l’ouverture : la classe reste entière dans localStorage, et la ligne de faits dit que la place manque');
  await place.send('Storage.overrideQuotaForOrigin', { origin });
  await ecrireA(julien, { v: 1, t: 'message', code: sio2.code, message: lea.ecrire_message(sio2.code, julien.cle(), undefined, 'Bonjour', horloge(), horloge()) });
  await jusqua(() => enBase('julien', sio2), 'la classe de Julien dans la base');
  await ordi.getByText('Plus de place sur cet appareil').first().waitFor({ state: 'detached' });
  verifier((await enEntier('julien', sio2)).messages.length === 6, 'la place revient : au premier changement, la classe passe dans la base, et l’écran ne dit plus rien');
  verifier((await gardesDe('julien', 'feuilles')).size === 1, 'la feuille arrivée entre-temps, que sa base avait refusée, se garde aussi');
  // Elle manque de nouveau pendant qu'il lit le message : rien ne part, et rien n'arrive. Chromium ne recompte
  // la place que toutes les trente secondes, alors l'écriture s'abandonne ici.
  await ordi.evaluate(() => {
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
  await ordi.click('[data-geste="messages"]');
  await ordi.locator('[data-geste="conversation"]', { hasText: 'Léa Martin' }).click();
  await ordi.getByText('Plus de place sur cet appareil · la suite ne se garde pas').first().waitFor();
  verifier(true, 'la place manque pendant qu’il lit : l’écran le dit tout de suite');

  // Le navigateur de Sandrine n'a pas de base.
  const sansBase = () => {
    IDBFactory.prototype.open = () => {
      const demande = { error: new DOMException('', 'InvalidStateError') };
      queueMicrotask(() => demande.onerror());
      return demande;
    };
  };
  const telSandrine = await ouvrir('sandrine', sandrine, { avant: sansBase, stockage: { classes: [{ ...sio2.chezUnResponsable('adjoint'), venuLe: ENTREE }], moi: { prenom: 'Sandrine', nom: 'Robert' } }, attendues: /WebSocket|Failed to load resource|InvalidStateError/ });
  await telSandrine.locator('h1', { hasText: 'À compléter' }).waitFor();
  await ecrireA(sandrine, { v: 1, t: 'message', code: sio2.code, message: lea.ecrire_message(sio2.code, sandrine.cle(), undefined, 'Bonjour', horloge(), horloge()) });
  await jusqua(async () => (await laCopie('sandrine', sio2)).messages?.length === 1, 'le message chez Sandrine');
  await telSandrine.reload();
  await telSandrine.locator('h1', { hasText: 'À compléter' }).waitFor();
  verifier(!(await enBase('sandrine', sio2)) && (await laCopie('sandrine', sio2)).messages.length === 1, 'dans un navigateur sans base, la classe reste entière dans localStorage, et s’ouvre comme avant');

  // Une demande d'adjoint retirée ne laisse rien dans la base.
  const invitation = `#a=${mco1.code}.${coeur.cle_courte(julien.cle())}.${Buffer.alloc(16, 7).toString('base64url')}.f`;
  await publierSur(relais, coeur.etiquette_de_classe(mco1.code), coeur.chiffrer_pour_la_classe(mco1.code, mco1.porte), 7);
  await eteindre('nadia');
  await telNadia.goto(`${site}/index.html?appareil=nadia${invitation}`);
  await telNadia.fill('#prenom', 'Nadia');
  await telNadia.fill('#nom', 'Colin');
  await telNadia.click('[data-geste="demander"]');
  await telNadia.getByText('Demande envoyée').waitFor();
  await jusqua(() => enBase('nadia', mco1), 'la demande dans la base');
  await telNadia.click('[data-geste="pasMaClasse"]');
  await jusqua(async () => ![...(await gardesDe('nadia', 'classes')).keys()].some((cle) => cle.startsWith(mco1.code)), 'la base sans cette classe');
  verifier((await laListe('nadia')).length === 1, 'une demande d’adjoint retirée ne laisse rien, ni dans la liste, ni dans la base');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
