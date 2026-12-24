// Beaucoup d'un coup. Sandrine, au centre, rouvre son ordinateur : les relais ont effacé les annonces de ses
// trois classes, et il les redonne une par une. Relancer trente apprenants n'écrit ni l'écran, ni la liste de ce
// qui attend, trente fois. Le téléphone de Léa ne vérifie pas deux fois la même signature, et un message part même
// si elle ferme l'app aussitôt.
//
// npm run construire, puis npm run beaucoup.

import { createHash } from 'node:crypto';

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, regler, serveur, uneClasse } from './banc.mjs';
import { boiteDe, capturerLEchec, classeDe, conclure, eteindreSurPlace, jusqua, ouvrirUnAppareil, pages, publierSur, rallumer, reseau, stocke, texteDe, verifier } from './banc.mjs';

const MERCREDI = new Date('2026-11-18T09:05:00+01:00');
const ENTREE = MERCREDI.getTime() - 40 * 86_400_000;
regler(MERCREDI);
// Il répond au bout de trente millisecondes : on y voit ce qui part ensemble.
const relais = await lancerRelais(0, { horloge, reponseMs: 30 });
const leReseau = await reseau(relais);
const navigateur = await lancerLeNavigateur();

const [awa, sandrine, lea] = Array.from({ length: 3 }, () => new coeur.Appareil());
const RESPONSABLES = [['Awa', 'Diallo', awa], ['Sandrine', 'Robert', sandrine, 'centre']];
const TRENTE = Array.from({ length: 30 }, (_, n) => ['Inès', `Moreau ${n + 1}`, new coeur.Appareil()]);
const LEA = ['Léa', 'Martin', lea];
const sio2 = uneClasse('BTS SIO 2', RESPONSABLES, TRENTE, ENTREE);
const mco1 = uneClasse('BTS MCO 1', RESPONSABLES, [LEA], ENTREE);
const ndrc1 = uneClasse('BTS NDRC 1', RESPONSABLES, [LEA], ENTREE);

const uneAnnonce = (c, texte, quand = ENTREE) => awa.publier_annonce(c.fil, coeur.nouvel_identifiant(), quand, texte, quand, quand);
const vingtAnnonces = (c) => Array.from({ length: 25 }, (_, n) => uneAnnonce(c, `Annonce ${n + 1}.`, ENTREE + n * 60_000));
const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify({ v: 1, ...lettre })));
/// Le bouton de la souris descend, et reste en bas.
const appuyer = async (page, ou) => {
  const place = await ou.boundingBox();
  await page.mouse.move(place.x + place.width / 2, place.y + place.height / 2);
  await page.mouse.down();
};
const laFile = (page, nom) => page.evaluate((c) => JSON.parse(localStorage.getItem(c) ?? '[]'), `opl_proto_${nom}_envois`);

/// Compte ce que la page écrit : l'écran, et la liste de ce qui attend.
const compter = () => {
  if (location.protocol === 'about:') return;
  window.__compte = { ecrans: 0, listes: 0, auPlus: 0 };
  const { get, set } = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', {
    configurable: true,
    get,
    set(html) {
      if (this.matches('body, [data-partie="fenetre"]')) window.__compte.ecrans++;
      set.call(this, html);
    },
  });
  const poser = Storage.prototype.setItem;
  Storage.prototype.setItem = function (cle, texte) {
    if (cle.endsWith('_envois')) {
      window.__compte.listes++;
      window.__compte.auPlus = Math.max(window.__compte.auPlus, JSON.parse(texte).length);
    }
    poser.call(this, cle, texte);
  };
};

/// La liste des signatures vérifiées, telle que l'écrit docs/contrat.md : 16 octets tirés pour cet appareil,
/// puis les empreintes, 16 octets chacune.
const enBlocs = (texte) => {
  const octets = Buffer.from(texte?.split('\n')[1] ?? '', 'base64url');
  return Array.from({ length: octets.length / 16 }, (_, n) => octets.subarray(n * 16, n * 16 + 16));
};
const empreinte = (liste, texte, par) => {
  const coupe = texte.lastIndexOf('\n');
  const octets = (t) => Buffer.from(t, 'base64url');
  return createHash('sha256').update(enBlocs(liste)[0]).update(octets(texte.slice(coupe + 1))).update(octets(par.cle())).update(texte.slice(0, coupe)).digest().subarray(0, 16);
};
const contient = (liste, texte, par) => !!liste && enBlocs(liste).slice(1).some((e) => e.equals(empreinte(liste, texte, par)));
const avecElle = (liste, texte, par) => {
  const [sel, ...empreintes] = enBlocs(liste);
  return `opn-link·verifiees·v1\n${Buffer.concat([sel, ...[...empreintes, empreinte(liste, texte, par)].sort(Buffer.compare)]).toString('base64url')}`;
};

try {
  // Sandrine n'a pas ouvert l'app depuis un mois. Les relais n'ont plus rien de ses trois classes.
  const identifiant = coeur.nouvel_identifiant();
  const fichier = coeur.nouveau_fichier('reglement.pdf', 'application/pdf', Buffer.from('%PDF-1.7 le règlement'));
  const reglement = {
    id: identifiant, envoi: identifiant, par: awa.cle(), quand: ENTREE, arrivee: ENTREE, aSigner: true, titre: 'Règlement intérieur', fichier, signatures: {}, publie: horloge(),
    texte: awa.envoyer_document(sio2.code, identifiant, identifiant, 'classe', 'a-signer', undefined, 'Règlement intérieur', fichier, ENTREE, ENTREE),
  };
  const chezSandrine = [sio2, mco1, ndrc1].map((c) => ({ ...c.chezUnResponsable('adjoint'), venuLe: ENTREE, partageLe: horloge(), annoncesDeLaClasse: vingtAnnonces(c), ...(c === sio2 ? { documents: [reglement] } : {}) }));
  const ordi = await ouvrirUnAppareil(navigateur, 'sandrine', ORDI, {
    quand: new Date(horloge()), cles: sandrine.secrets(), liste: { principaux: leReseau.urls, secours: [] },
    stockage: { classes: chezSandrine, moi: { prenom: 'Sandrine', nom: 'Robert' } },
    avant: compter,
  });
  ordi.setDefaultTimeout(10_000);
  const fils = [sio2, mco1, ndrc1].map((c) => coeur.etiquette_du_fil(c.fil));
  const venus = (etiquette) => relais.connexions.reduce((n, c) => n + (c.etiquettes.get(etiquette)?.venus ?? 0), 0);
  await jusqua(() => fils.every((f) => venus(f) >= 25), 'les annonces redonnées');
  await ordi.waitForTimeout(500);
  const surLeFil = fils.map((f) => relais.connexions.map((c) => c.etiquettes.get(f)).find(Boolean));
  const compte = await ordi.evaluate(() => window.__compte);
  verifier(
    surLeFil.every((s) => s.venus === 25 && s.ensemble === 1),
    `les relais avaient tout effacé : l’ordinateur de Sandrine redonne les vingt-cinq annonces de chaque classe, chacune une fois le reçu de l’autre arrivé (${surLeFil.map((s) => `${s.venus}, ${s.ensemble} à la fois`).join(' ; ')})`,
  );
  verifier(compte.auPlus <= 6 && compte.ecrans < 40, `elles ne s’ajoutent pas à la liste de ce qui attend, et l’écran ne s’écrit pas soixante-quinze fois (${compte.auPlus} dans la liste, ${compte.ecrans} écritures)`);

  // Trente apprenants n'ont pas signé.
  await jusqua(async () => (await laFile(ordi, 'sandrine')).length === 0, 'tout parti chez Sandrine');
  const avant = await ordi.evaluate(() => ({ ...window.__compte }));
  // L'une d'elles signe pendant que Sandrine appuie sur « Relancer ».
  const relancer = ordi.locator('[data-geste="relancer"]').first();
  await appuyer(ordi, relancer);
  const [, sonNom, premiereInes] = TRENTE[0];
  const signature = premiereInes.signer_document(sio2.code, reglement.texte, [awa.cle(), sandrine.cle()], 'Inès', sonNom, 'nom', `Inès ${sonNom}`, horloge());
  ecrireA(sandrine, { t: 'signature', code: sio2.code, signature, quand: horloge() });
  await jusqua(async () => Object.keys((await classeDe('sandrine')).documents[0].signatures).length === 1, 'la signature chez Sandrine');
  await ordi.waitForTimeout(300);
  await ordi.mouse.up();
  const lesAutres = TRENTE.slice(1);
  await jusqua(() => lesAutres.every(([, , a]) => venus(boiteDe(a)) === 1), 'les vingt-neuf relances');
  const auMoment = await ordi.evaluate(() => window.__compte.auPlus);
  await jusqua(async () => (await laFile(ordi, 'sandrine')).length === 0, 'les relances parties');
  await ordi.waitForTimeout(500);
  const apres = await ordi.evaluate(() => ({ ...window.__compte }));
  const [ecrans, listes] = [apres.ecrans - avant.ecrans, apres.listes - avant.listes];
  verifier(auMoment >= 29 && listes <= 6 && ecrans <= 12, `une signature arrive pendant que Sandrine appuie sur « Relancer » : le geste part quand même, aux vingt-neuf autres. Tout est gardé d’un coup, et l’écran suit sans se redessiner vingt-neuf fois (${listes} écritures de la liste, ${ecrans} de l’écran)`);

  // Awa tient l'appel. Les trente signent pendant qu'elle appuie sur « Clore » : l'écran attend qu'elle relâche.
  const ordiAwa = await ouvrirUnAppareil(navigateur, 'awa', ORDI, {
    quand: new Date(horloge()), cles: awa.secrets(), liste: { principaux: leReseau.urls, secours: [] },
    stockage: { classes: [{ ...sio2.chezUnResponsable('chef'), portePubliee: horloge(), partageLe: horloge() }], moi: { prenom: 'Awa', nom: 'Diallo' } },
  });
  ordiAwa.setDefaultTimeout(10_000);
  await ordiAwa.click('[data-geste="lancer"]');
  const clore = ordiAwa.locator('[data-geste="clore"]');
  await clore.getByText('0 présent').waitFor();
  const lAppel = async () => (await stocke(ordiAwa, 'awa', 'appels'))[sio2.code];
  const { journal, secret } = await lAppel();
  const qr = coeur.Appel.relire(journal, secret, awa).qr(horloge()).texte;
  const signent = (eux) => eux.forEach(([, , a]) => ecrireA(awa, { t: 'presence', presence: a.signer_qr(qr, horloge()) }));
  const recues = (n) => jusqua(async () => (await lAppel()).journal.split('\n').length >= journal.split('\n').length + n, `${n} présences chez Awa`);
  // Un appui à côté des boutons, comme pour prendre du texte.
  const ailleurs = ordiAwa.getByText('Pas encore signé');
  await appuyer(ordiAwa, ailleurs);
  signent(TRENTE.slice(0, 1));
  await recues(1);
  await ordiAwa.waitForTimeout(300);
  const tenu = await clore.innerText();
  await ordiAwa.mouse.up();
  await clore.getByText('1 présent').waitFor({ timeout: 2000 });
  verifier(tenu.includes('0 présent'), 'une présence arrive pendant qu’Awa appuie à côté des boutons : l’écran la montre dès qu’elle relâche');
  await appuyer(ordiAwa, ailleurs);
  signent(TRENTE.slice(1, 2));
  await clore.getByText('2 présents').waitFor({ timeout: 6000 });
  verifier(true, 'elle garde le doigt appuyé : l’écran n’attend pas plus de trois secondes');
  await ordiAwa.mouse.up();
  await appuyer(ordiAwa, clore);
  signent(TRENTE.slice(2));
  await recues(30);
  await ordiAwa.waitForTimeout(300);
  await ordiAwa.mouse.up();
  const aussitot = await ordiAwa.locator('[data-geste="annuler"]').count();
  verifier(aussitot === 1 && /30 présents/.test(await texteDe(ordiAwa)), 'vingt-huit présences arrivent pendant qu’elle appuie sur « Clore » : l’appel se clôt aussitôt, avec les trente');

  // Léa. La deuxième annonce de sa classe est fausse : son texte a été changé, et la signature ne va plus avec.
  const vraie = uneAnnonce(mco1, 'Le stage commence lundi.');
  const lignes = uneAnnonce(mco1, 'Le cours de jeudi est maintenu.').split('\n');
  const changee = lignes.map((l) => (l === Buffer.from('Le cours de jeudi est maintenu.').toString('base64url') ? Buffer.from('Le cours de jeudi est annulé.').toString('base64url') : l)).join('\n');
  const deLea = { ...mco1.chezUnApprenant(mco1.membres[0]), annoncesDeLaClasse: [vraie, changee] };
  const sonAutreClasse = ndrc1.chezUnApprenant(ndrc1.membres[0]);
  const tel = await ouvrirUnAppareil(navigateur, 'lea', TEL, {
    quand: new Date(horloge()), cles: lea.secrets(), liste: { principaux: leReseau.urls, secours: [] },
    stockage: { classes: [deLea, sonAutreClasse], moi: { prenom: 'Léa', nom: 'Martin' } },
  });
  tel.setDefaultTimeout(10_000);
  const lesVerifiees = () => stocke(tel, 'lea', 'verifiees');
  await jusqua(async () => contient(await lesVerifiees(), vraie, awa), 'la liste des signatures chez Léa');
  const premiere = await lesVerifiees();
  verifier(!contient(premiere, changee, awa) && !(await texteDe(tel)).includes('annulé'), 'le téléphone de Léa retient la signature de l’annonce qu’il a vérifiée, et pas celle d’un texte changé, qui ne s’affiche pas');

  // Une annonce arrive, et Léa ferme l'app dans la minute.
  const nouvelle = uneAnnonce(mco1, 'Pensez à vos conventions.', horloge());
  publierSur(relais, coeur.etiquette_du_fil(mco1.fil), coeur.chiffrer_pour_le_fil(mco1.fil, nouvelle));
  await tel.getByText('Pensez à vos conventions.').first().waitFor();
  await eteindreSurPlace('lea');
  const enFermant = await lesVerifiees();
  verifier([vraie, nouvelle].every((a) => contient(enFermant, a, awa)), 'elle ferme l’app : ce qui vient d’être vérifié est retenu aussi');

  // La liste sert vraiment : on remet la fausse dans la classe, son empreinte dans la liste, et elle s'affiche.
  const [saClasse, lAutre] = await stocke(tel, 'lea', 'classes');
  verifier(saClasse.annoncesDeLaClasse.includes(vraie) && !saClasse.annoncesDeLaClasse.includes(changee), 'l’annonce au texte changé n’est plus dans sa classe');
  await tel.evaluate((choses) => choses.forEach(([cle, chose]) => localStorage.setItem(`opl_proto_lea_${cle}`, JSON.stringify(chose))), [
    ['classes', [{ ...saClasse, annoncesDeLaClasse: [...saClasse.annoncesDeLaClasse, changee] }, lAutre]],
    ['verifiees', avecElle(enFermant, changee, awa)],
  ]);
  await rallumer('lea');
  await tel.getByText('Pensez à vos conventions.').first().waitFor();
  await tel.click('[data-geste="classe"]');
  verifier((await texteDe(tel)).includes('Le cours de jeudi est annulé.'), 'à l’ouverture suivante, le téléphone ne revérifie pas ce qui est dans sa liste');
  await tel.click('[data-geste="retour"]');

  // Elle fait défiler l'écran du doigt : ce geste n'est pas un appui, et l'écran suit.
  const doigt = await pages.lea.contexte.newCDPSession(tel);
  const toucher = (type, y) => doigt.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
  await toucher('touchStart', 500);
  for (const y of [470, 440, 410]) await toucher('touchMove', y);
  publierSur(relais, coeur.etiquette_du_fil(mco1.fil), coeur.chiffrer_pour_le_fil(mco1.fil, uneAnnonce(mco1, 'Jeudi, le cours est en salle 9.', horloge())));
  await tel.getByText('Jeudi, le cours est en salle 9.').first().waitFor({ timeout: 2000 });
  verifier(true, 'une annonce arrive pendant que Léa fait défiler : elle s’affiche sans attendre qu’elle lève le doigt');
  await toucher('touchEnd');

  // Une annonce arrive, et un appel s'ouvre dans son autre classe, pendant qu'elle appuie sur « Messages ». Le clic
  // d'un iPhone, que Chromium n'imite pas, vient un peu après le relâché.
  await appuyer(tel, tel.locator('[data-geste="messages"]'));
  await tel.evaluate(() => (window.__sousLeDoigt = document.querySelector('[data-geste="messages"]')));
  const appel = ndrc1.tenirLAppel(awa, '2026-11-18', 'matin', horloge(), []);
  publierSur(relais, coeur.etiquette_du_fil(ndrc1.fil), coeur.chiffrer_pour_le_fil(ndrc1.fil, appel.annonce(ndrc1.fil, horloge())));
  const deVendredi = uneAnnonce(mco1, 'Vendredi, le cours est en salle 12.', horloge());
  publierSur(relais, coeur.etiquette_du_fil(mco1.fil), coeur.chiffrer_pour_le_fil(mco1.fil, deVendredi));
  await jusqua(async () => {
    const [mco, ndrc] = await stocke(tel, 'lea', 'classes');
    return mco.annoncesDeLaClasse.includes(deVendredi) && ndrc.annoncesAppel?.length;
  }, 'l’annonce, et l’appel de l’autre classe, chez Léa');
  await tel.waitForTimeout(300);
  await tel.evaluate(async () => {
    dispatchEvent(new PointerEvent('pointerup'));
    await new Promise((ok) => setTimeout(ok, 40));
    window.__sousLeDoigt.click();
  });
  await tel.locator('[data-geste="conversation"]', { hasText: 'Awa Diallo' }).waitFor();
  await tel.mouse.up();
  verifier(true, 'une annonce arrive et un appel s’ouvre dans son autre classe pendant qu’elle appuie sur « Messages » : la fenêtre s’ouvre, l’écran n’a pas changé sous son doigt');
  await tel.click('[data-geste="retour"]');

  // Sans réseau, elle écrit à Awa, et ferme l'app dans la foulée.
  leReseau.couper();
  await tel.click('[data-geste="messages"]');
  await tel.locator('[data-geste="conversation"]', { hasText: 'Awa Diallo' }).click();
  await tel.fill('#message', 'Je serai en retard demain.');
  await tel.evaluate(() => {
    document.querySelector('[data-geste="envoyerMessage"]').click();
    location.href = '/icone-192.png';
  });
  await tel.waitForURL('**/icone-192.png');
  const enAttente = (await laFile(tel, 'lea')).length;
  leReseau.retablir();
  await rallumer('lea');
  await jusqua(() => relais.gardes.some((e) => e.tags.some(([, x]) => x === boiteDe(awa))), 'le message de Léa');
  await jusqua(async () => (await laFile(tel, 'lea')).length === 0, 'la liste de Léa vidée');
  verifier(enAttente === 1, 'un message écrit juste avant de fermer l’app se garde, et part au retour du réseau');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await leReseau.fermer();
  await relais.fermer();
  serveur.close();
}
conclure();
