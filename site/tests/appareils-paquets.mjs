// Ce qu'un appareil relié n'a pas encore. Le téléphone d'Awa garde des feuilles depuis octobre et un document signé,
// que les relais n'ont plus. Elle relie son ordinateur : il reçoit tout par paquets, un mois après l'autre, et vérifie
// avant de ranger. Il exporte, complète une preuve du registre, puis rend tout au téléphone, dont le navigateur a
// effacé la base. Des paquets forgés ne changent rien.
//
// Les feuilles se posent dans la base du téléphone, déjà closes : feuilles.mjs les joue. Relier est dans
// appareils.mjs, et l'appel dans appareils-appel.mjs.
//
// npm run construire, puis npm run appareils-paquets.

import { promesse, suite } from '../outils/registre.mjs';
import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, agrandir, coeur, enPdf, horloge, lancerLeNavigateur, pages, regler, registre, serveur, seTient, site, uneClasse } from './banc.mjs';
import { auSuivi, avancer, boiteDe, capturer, capturerLEchec, classeDe, conclure, ecrireDansLaBase, enregistre, eteindre, eteindreSurPlace, gardesDe, jusqua, laColonne, net, ouvrirUnAppareil, pagesDuPdf, publierSur, rallumer, rendreAuRelais, reseau, stocke, textes, verifier } from './banc.mjs';

const [MINUTE, JOUR] = [60_000, 86_400_000];
/// Une heure de Paris, à l'heure d'été jusqu'au 25 octobre.
const a = (quand) => new Date(`${quand}:00+0${quand < '2026-10-25' ? 2 : 1}:00`).getTime();
regler(a('2026-12-15T10:30'));
const ENTREE = a('2026-10-01T09:00');
const relais = await lancerRelais(0, { horloge });
const [chezLeTelephone, chezLOrdinateur] = [await reseau(relais), await reseau(relais)];
const navigateur = await lancerLeNavigateur();

const phrase = new coeur.Phrase();
const awa = phrase.appareil();
const [julien, lea, noah, yanis, kevin] = Array.from({ length: 5 }, () => new coeur.Appareil());
const APPRENANTS = [['Léa', 'Martin', lea], ['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis]];
const classe = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], APPRENANTS, ENTREE);
const { code, porte } = classe;
const RESPONSABLES = [awa.cle(), julien.cle()];

const unAppelClos = (par, date, demi, heure, presences) => {
  const ouvert = a(`${date}T${heure}`);
  const appel = classe.tenirLAppel(par, date, demi, ouvert, presences);
  appel.clore(ouvert + 12 * MINUTE);
  return appel;
};
const [ATTENDUE, COMPLETE] = [false, true];
// Un texte forgé qui ne se vérifie pas s'écrit dans la console, et ne se range pas.
const ATTENDUES = /WebSocket|Failed to load resource|pas-le-formateur/;
/// Ce que le registre public dit de cette version de la feuille.
const uneDate = (appel, complete, quand) => {
  const depot = coeur.DepotAuRegistre.nouveau(appel.empreinte());
  depot.ajouter(new Uint8Array(promesse(registre.adresse)));
  const preuve = depot.preuve();
  const [{ message }] = coeur.lire_preuve(preuve).promesses;
  return { texte: complete ? coeur.completer_preuve(preuve, message, new Uint8Array(suite(975_310))) : preuve, quand, longueur: appel.journal().split('\n').length - 1 };
};
/// Une feuille telle que l'app la garde.
const gardee = (appel, preuves) => {
  const journal = appel.journal();
  const { date, demi, formateur: par, cloture, empreinte, longueur, lignes } = coeur.lire_feuille(code, journal);
  const ceux = (quoi) => lignes.filter(quoi).map((l) => l.cle);
  const presents = Object.fromEntries(lignes.filter((l) => l.etat === 'present').map((l) => [l.cle, l.quand]));
  const corrections = Object.fromEntries(lignes.filter((l) => l.corrections).map((l) => [l.cle, l.corrections]));
  return { date, demi, par, cloture, empreinte, longueur, presents, absents: ceux((l) => l.etat === 'absent'), notees: ceux((l) => l.voie === 'notee'), corrections, journal, porte, preuves };
};
const repere = ({ date, demi, par }) => `${date} ${demi} ${par}`;

const octobre = unAppelClos(awa, '2026-10-06', 'matin', '09:00', [[lea, 'reseau', 2], [noah, 'qr', 3], [yanis, 'ici', 4]]);
const corrigee = unAppelClos(julien, '2026-10-08', 'matin', '09:00', [[lea, 'reseau', 2], [yanis, 'reseau', 2]]);
const avantCorrection = uneDate(corrigee, COMPLETE, a('2026-10-08T09:13'));
corrigee.corriger(noah.cle(), true, a('2026-10-08T09:25'), undefined, 'Signature oubliée', a('2026-10-08T09:30'));
const novembre = unAppelClos(awa, '2026-11-17', 'matin', '09:00', [[lea, 'reseau', 2], [noah, 'reseau', 3]]);
const lApresMidi = unAppelClos(julien, '2026-11-17', 'apres-midi', '13:30', [[noah, 'reseau', 2], [yanis, 'reseau', 3]]);
const hier = unAppelClos(awa, '2026-12-14', 'matin', '09:00', [[lea, 'reseau', 1], [noah, 'reseau', 2], [yanis, 'reseau', 2]]);
const FEUILLES = [
  gardee(octobre, [uneDate(octobre, COMPLETE, a('2026-10-06T09:13'))]),
  gardee(corrigee, [avantCorrection, uneDate(corrigee, COMPLETE, a('2026-10-08T09:31'))]),
  gardee(novembre, [uneDate(novembre, COMPLETE, a('2026-11-17T09:13'))]),
  gardee(lApresMidi, [uneDate(lApresMidi, COMPLETE, a('2026-11-17T13:43'))]),
  gardee(hier, [uneDate(hier, ATTENDUE, a('2026-12-14T09:13'))]),
];
const legere = ({ journal: _j, porte: _p, preuves, ...f }) => ({ ...f, entiere: true, deposee: preuves.at(-1).quand });

const reglement = await enPdf(navigateur, '<section><h1>Règlement intérieur</h1><p>On arrive à l’heure.</p></section>');
const attestation = Buffer.from('%PDF-1.7 l’attestation de Yanis');
const unDocument = (id, titre, octets, aQui, sort) => {
  const envoi = coeur.nouvel_identifiant();
  const fichier = coeur.nouveau_fichier(`${titre}.pdf`, 'application/pdf', octets);
  return { id, envoi, par: awa.cle(), quand: ENTREE, arrivee: ENTREE, aSigner: sort === 'a-signer', titre, fichier, signatures: {}, publie: ENTREE, texte: awa.envoyer_document(code, id, envoi, aQui, sort, undefined, titre, fichier, ENTREE, ENTREE) };
};
const leReglement = unDocument(coeur.nouvel_identifiant(), 'Règlement intérieur', reglement, 'classe', 'a-signer');
const laCharte = unDocument(coeur.nouvel_identifiant(), 'Charte informatique', reglement, 'classe', 'a-signer');
const deYanis = { ...unDocument(coeur.nouvel_identifiant(), 'Attestation de stage', attestation, 'personnes', 'a-garder'), pour: [yanis.cle()] };
const signee = (qui, prenom, nom, quand, d = leReglement) => qui.signer_document(code, d.texte, RESPONSABLES, prenom, nom, 'nom', `${prenom} ${nom}`, quand);
const [deLea, deNoah] = [signee(lea, 'Léa', 'Martin', a('2026-10-02T18:00')), signee(noah, 'Noah', 'Petit', a('2026-10-03T19:00'))];
const contreseing = julien.contresigner(code, deLea, 'Julien', 'Morel', 'nom', 'Julien Morel', a('2026-10-05T09:00'));
leReglement.signatures = {
  [lea.cle()]: { quand: a('2026-10-02T18:00'), rendu: a('2026-10-02T18:00'), contresignee: { par: julien.cle(), quand: a('2026-10-05T09:00') } },
  [noah.cle()]: { quand: a('2026-10-03T19:00'), rendu: a('2026-10-03T19:00') },
};
const PREUVES = [
  [`signature ${leReglement.id} ${lea.cle()}`, deLea],
  [`recu ${leReglement.id} ${lea.cle()}`, awa.recu_de_signature(code, deLea, a('2026-10-02T18:01'))],
  [`contreseing ${leReglement.id} ${lea.cle()}`, contreseing],
  [`signature ${leReglement.id} ${noah.cle()}`, deNoah],
  [`recu ${leReglement.id} ${noah.cle()}`, awa.recu_de_signature(code, deNoah, a('2026-10-03T19:01'))],
];

const FIL = coeur.etiquette_du_fil(awa.fil());
/// Ce que se disent les appareils d'Awa.
const enClair = (e) => (e.tags[0][1] === FIL ? JSON.parse(coeur.dechiffrer_du_fil(awa.fil(), e.content)) : undefined);
const surSonFil = (t) => relais.gardes.flatMap((e) => enClair(e) ?? []).filter((m) => m.t === t);
/// Le téléphone parle le premier : il dit la classe.
const duTelephone = (t) => surSonFil(t).filter((m) => m.de === surSonFil('classe')[0].de);
/// Un mot que le téléphone n'a pas dit, sous son nom : l'ordinateur le lit, et lui l'ignore.
const direSurSonFil = (mot) => publierSur(relais, FIL, coeur.chiffrer_pour_le_fil(awa.fil(), JSON.stringify({ v: 1, de: surSonFil('classe')[0].de, quand: horloge(), ...mot })), 30);
const confier = async (fichier, octets) => {
  for (const morceau of coeur.morceaux_du_fichier(fichier, octets)) await publierSur(relais, coeur.lire_fichier(fichier).etiquette, morceau, 30);
};
/// Coupe un réseau à l'instant où ce mot arrive au relais : ce que son appareil allait dire après attend.
const couperApres = (t, chez) => {
  let coupe = false;
  relais.gardes.push = (e) => {
    const combien = Array.prototype.push.call(relais.gardes, e);
    if (enClair(e)?.t === t) {
      delete relais.gardes.push;
      chez.couper();
      coupe = true;
    }
    return combien;
  };
  return () => jusqua(() => coupe, `un mot « ${t} » sur le relais`);
};
const ecrireA = (qui, lettre) => publierSur(relais, boiteDe(qui), coeur.sceller(qui.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);

const ouvrir = async (nom, options, chez, plus) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), liste: { principaux: chez.urls, secours: [] }, ...plus });
  page.setDefaultTimeout(15_000);
  return page;
};
const feuillesDe = async (nom) => new Map([...(await gardesDe(nom, 'feuilles'))].map(([cle, f]) => [cle.slice(code.length + 1), f]));
/// Ce qu'un appareil garde des feuilles et des signatures, dans un ordre qui se compare.
const toutDe = async (nom) => JSON.stringify([[...(await feuillesDe(nom))].map(([cle, { journal, porte, preuves }]) => [cle, journal, porte, preuves]).sort(), [...(await gardesDe(nom, 'preuves'))].sort()]);
const lesMemes = (quoi) => jusqua(async () => (await toutDe('tel')) === (await toutDe('ordi')), quoi);
const enAttente = async (nom) => (await stocke(pages[nom].page, nom, 'entre-appareils'))?.aRecevoir?.[code];
/// La ligne de « Présences » qui dit ce qui arrive encore.
const arrivent = (page) => page.locator('p.mono', { hasText: 'arrivent' });
const auxPresences = async (page) => {
  await page.locator('[data-geste="classe"], [data-onglet="fil"]').first().click();
  await page.click('[data-onglet="presences"]');
};

try {
  // La base du téléphone, comme l'app l'a remplie depuis octobre. Le relais garde le règlement, que l'app y
  // redonne toutes les trois semaines, et plus rien de l'attestation.
  for (const d of [leReglement, laCharte]) await confier(d.fichier, reglement);
  const tel = await ouvrir('tel', TEL, chezLeTelephone, {
    url: '/vide',
    attendues: ATTENDUES,
    stockage: {
      phrase: phrase.texte(),
      cles: awa.secrets(),
      moi: { prenom: 'Awa', nom: 'Diallo' },
      secours: { vue: ENTREE, arretee: ENTREE, notee: ENTREE },
      'derniere-classe': code,
      classes: [
        {
          ...classe.chezUnResponsable('chef'),
          venuLe: ENTREE,
          partageLe: horloge(),
          documents: [leReglement, laCharte, deYanis],
          feuilles: FEUILLES.filter((f) => f.date > '2026-10-20').map(legere),
          exports: { reste: [repere(FEUILLES[4])], quand: a('2026-12-01T09:00') },
        },
      ],
    },
  });
  const empreinte = (d) => coeur.lire_fichier(d.fichier).empreinte;
  await ecrireDansLaBase('tel', 'feuilles', FEUILLES.map((f) => [`${code} ${repere(f)}`, f]));
  await ecrireDansLaBase('tel', 'preuves', PREUVES);
  await tel.evaluate((octets) => (window.octets = octets.map((o) => Uint8Array.fromBase64(o))) && undefined, [reglement, attestation].map((o) => o.toString('base64')));
  await tel.evaluate(
    ([nom, cles]) =>
      new Promise((ok) => {
        const demande = indexedDB.open(nom);
        demande.onupgradeneeded = () => demande.result.createObjectStore('fichiers');
        demande.onsuccess = () => {
          const transaction = demande.result.transaction('fichiers', 'readwrite');
          cles.forEach((cle, n) => transaction.objectStore('fichiers').put(window.octets[n], cle));
          transaction.oncomplete = () => ok(demande.result.close());
        };
      }),
    ['opl_proto_tel_fichiers', [leReglement, deYanis].map(empreinte)],
  );
  pages.tel.adresse = `${site}/index.html?appareil=tel`;
  await rallumer('tel');
  await tel.click('[data-geste="moi"]');
  await tel.click('[data-geste="relier"]');
  const leCode = await tel.locator('.grand-code[data-code]').getAttribute('data-code');

  // L'ordinateur se relie. Le relais garde les morceaux de fichiers sans le dire au téléphone : la classe arrive, et
  // le premier paquet n'en finit pas de partir.
  const connues = [FIL, coeur.etiquette_de_classe(code), coeur.etiquette_du_fil(classe.fil), ...[awa, julien, lea, noah, yanis].map(boiteDe)];
  relais.tait = (e) => !connues.includes(e.tags[0][1]) && e.content.length > 1000;
  const ordi = await ouvrir('ordi', ORDI, chezLOrdinateur, { stockage: {}, attendues: ATTENDUES });
  await ordi.click('[data-geste="code"]');
  await ordi.fill('#code', leCode);
  await tel.locator('#nombre').waitFor();
  await tel.click('[data-geste="relier"]');
  await jusqua(() => surSonFil('classe').length, 'la classe sur le relais');
  const [annonce] = surSonFil('classe');
  verifier(annonce.paquets.join() === `feuilles 2026-12,feuilles 2026-11,feuilles 2026-10,document ${leReglement.id}`, 'avec la classe, le téléphone dit quels paquets suivent : les mois, du plus récent au plus ancien, et le document signé');
  await auxPresences(ordi);
  await arrivent(ordi).waitFor();
  verifier(
    (await textes(arrivent(ordi))).join() === 'Les feuilles arrivent de ton téléphone, quand l’app y est ouverte.' && !(await ordi.getByText('Pas encore de feuille').count()) && !(await feuillesDe('ordi')).size,
    '« Présences » : les feuilles arrivent du téléphone, et l’écran ne dit pas qu’il n’y en a pas',
  );
  await capturer(ordi, '331-relie-feuilles-attendues');
  await tel.click('[data-geste="retour"]');
  await tel.click('[data-geste="messages"]');
  await tel.fill('#chercher', 'Léa');
  await tel.locator('[data-geste="ecrire"]', { hasText: 'Léa Martin' }).click();
  await tel.fill('#message', 'Passe me voir à la pause.');
  await tel.click('[data-geste="envoyerMessage"]');
  await jusqua(async () => (await classeDe('ordi')).messages?.length === 1, 'le message d’Awa sur l’ordinateur');
  verifier(!surSonFil('paquet').length, 'un message écrit pendant ce temps n’attend pas la fin du paquet');

  // Le réseau revient pour de bon, puis se coupe après le premier mois.
  relais.tait = () => false;
  chezLeTelephone.couper();
  const premierMois = couperApres('paquet', chezLeTelephone);
  chezLeTelephone.retablir();
  await premierMois();
  await ordi.locator('h2', { hasText: 'Décembre 2026' }).waitFor();
  verifier(
    (await textes(arrivent(ordi))).join() === 'D’autres feuilles arrivent encore de ton téléphone, quand l’app y est ouverte : octobre et novembre.' && [...(await feuillesDe('ordi')).keys()].join() === repere(FEUILLES[4]),
    'décembre est là, et l’écran dit les mois qui manquent encore',
  );
  await seTient(ordi, '332-relie-des-mois-attendus', '« Présences », pendant que des mois arrivent', 32);
  await auSuivi(ordi);
  await laColonne(ordi, 'Règlement intérieur').click();
  const pdfDeLea = `#pdf-${lea.cle()}`;
  await ordi.click(pdfDeLea);
  await ordi.getByText('Cette signature arrive encore de ton téléphone. Ouvre l’app dessus, puis réessaie.').waitFor();
  verifier(true, 'le PDF signé attend la signature, et l’écran dit quoi faire');
  await capturer(ordi, '333-relie-signature-attendue');

  // Le reste part pendant que l'ordinateur est fermé. Ses bases mettent désormais une seconde et demie à s'ouvrir : il
  // lit ces paquets avant d'avoir ouvert la classe.
  await eteindre('ordi');
  await pages.ordi.contexte.addInitScript(() => {
    const { set } = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'onsuccess');
    Object.defineProperty(IDBOpenDBRequest.prototype, 'onsuccess', {
      set(faire) {
        set.call(this, (e) => setTimeout(() => faire.call(this, e), 1500));
      },
    });
  });
  chezLeTelephone.retablir();
  await jusqua(() => surSonFil('paquet').length === 4, 'les quatre paquets sur le relais');
  await rallumer('ordi');
  await lesMemes('les feuilles et les signatures sur l’ordinateur');
  verifier((await feuillesDe('ordi')).size === 5 && (await gardesDe('ordi', 'preuves')).size === 5, 'l’ordinateur garde les cinq feuilles et les deux signatures, avec leurs preuves, comme le téléphone');
  await jusqua(async () => !(await enAttente('ordi')), 'plus rien à attendre');
  await auSuivi(ordi);
  await laColonne(ordi, 'Règlement intérieur').click();
  const signe = await enregistre(ordi, pdfDeLea);
  const pagesSignees = await pagesDuPdf(signe.octets);
  verifier(signe.nom === 'Règlement intérieur, Léa Martin.pdf' && /Signé par Léa Martin.*Julien Morel/.test(pagesSignees.at(-1)), 'il fait le PDF signé de Léa, contresigné par Julien');
  await ordi.click('[data-geste="retour"]');
  await ordi.click('[data-onglet="presences"]');
  await ordi.locator('h2', { hasText: 'Décembre 2026' }).waitFor();
  verifier(!(await arrivent(ordi).count()), '« Présences » ne dit plus que des feuilles arrivent');
  await ordi.click('#mois-avant');
  await ordi.locator('h2', { hasText: 'Novembre' }).waitFor();
  await ordi.click('#mois-avant');
  await ordi.locator('[data-feuille="2026-10-08 matin"]').first().click();
  await ordi.getByText('Datée au registre public').waitFor();
  const [feuilleDeJulien] = await textes(ordi.locator('main'));
  verifier(/appel tenu par Julien Morel/.test(feuilleDeJulien) && /1 correction, visible Noah Petit/.test(feuilleDeJulien), 'une feuille d’octobre s’ouvre entière : qui l’a tenue, sa date au registre, et sa correction');
  await ordi.click('[data-geste="retour"]');

  // L'attestation n'est plus sur les relais depuis longtemps. L'ordinateur la demande.
  verifier(!(await gardesDe('ordi', 'fichiers')).has(empreinte(deYanis)), 'l’attestation de Yanis n’est plus sur les relais');
  await avancer(46_000);
  await jusqua(async () => (await gardesDe('ordi', 'fichiers')).get(empreinte(deYanis))?.equals(attestation), 'l’attestation, redonnée');
  verifier(surSonFil('manque').length === 1 && !surSonFil('manque')[0].paquets, 'l’ordinateur la demande une fois, et le téléphone la redonne');

  // Le téléphone se ferme. Julien clôt l'appel du matin : l'ordinateur reçoit sa feuille, complète la preuve d'hier et
  // exporte le mois.
  await eteindre('tel');
  const deJulien = unAppelClos(julien, '2026-12-15', 'matin', '10:15', [[lea, 'reseau', 1], [yanis, 'reseau', 1]]);
  await ecrireA(awa, { t: 'feuille', journal: deJulien.journal(), porte });
  registre.bloc = 981_247;
  await avancer(61 * MINUTE);
  await jusqua(async () => coeur.lire_preuve((await feuillesDe('ordi')).get(repere(FEUILLES[4])).preuves[0].texte).blocs.length === 1, 'la preuve d’hier, complète');
  verifier(true, 'l’ordinateur complète lui-même une preuve reçue incomplète');
  await jusqua(async () => (await classeDe('ordi')).exports.reste.length === 2, 'deux feuilles à exporter');
  await ordi.click('[data-onglet="fil"]');
  await ordi.click('[data-onglet="presences"]');
  await ordi.locator('h2', { hasText: 'Décembre' }).waitFor();
  const export_ = await enregistre(ordi, '#exporter');
  await jusqua(async () => !(await classeDe('ordi')).exports.reste.length, 'plus rien à exporter sur l’ordinateur');
  verifier((await pagesDuPdf(export_.octets)).length >= 2, 'l’ordinateur exporte les deux feuilles de décembre');
  // Sur le téléphone, la lettre de Julien arrive après ce que dit l'ordinateur.
  const sesLettres = relais.gardes.filter((e) => e.tags[0][1] === boiteDe(awa));
  for (const e of sesLettres) relais.gardes.splice(relais.gardes.indexOf(e), 1);
  await rallumer('tel');
  await jusqua(async () => (await classeDe('tel')).exports.quand > a('2026-12-15T11:00'), 'l’export, sur le téléphone');
  verifier(!(await classeDe('tel')).exports.reste.length && (await feuillesDe('tel')).size === 5, 'le téléphone l’apprend en s’ouvrant : la feuille d’hier n’est plus à exporter');
  await rendreAuRelais(relais, sesLettres);
  await jusqua(async () => (await feuillesDe('tel')).size === 6, 'la feuille de Julien, sur le téléphone');
  await tel.waitForTimeout(300);
  verifier(!(await classeDe('tel')).exports.reste.length, 'celle de Julien, qui arrive après, ne l’est pas non plus');

  // Des paquets forgés, avec les clés d'Awa : l'ordinateur vérifie quand même chaque texte.
  const paquetDe = async (nom, quoi) => {
    const octets = Buffer.from(await new Response(new Blob([JSON.stringify(quoi)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const fichier = coeur.nouveau_fichier('classe.json.gz', 'application/gzip', octets);
    await confier(fichier, octets);
    await direSurSonFil({ t: 'paquet', code, nom, fichiers: [fichier] });
  };
  const deKevin = unAppelClos(kevin, '2026-12-10', 'matin', '09:00', [[lea, 'reseau', 2]]);
  const pasClose = classe.tenirLAppel(julien, '2026-12-11', 'matin', a('2026-12-11T09:00'), [[lea, 'reseau', 2]]);
  const changee = unAppelClos(julien, '2026-12-09', 'matin', '09:00', [[lea, 'reseau', 2]]);
  const bonne = unAppelClos(julien, '2026-12-10', 'apres-midi', '13:30', [[noah, 'reseau', 2]]);
  await paquetDe('feuilles 2026-12', {
    feuilles: [deKevin, pasClose, { journal: () => changee.journal().replace(lea.cle(), noah.cle()) }, bonne].map((x) => ({ journal: x.journal(), porte, preuves: x === bonne ? [uneDate(novembre, COMPLETE, horloge())] : [] })),
  });
  const deYanisSignee = signee(yanis, 'Yanis', 'Haddad', a('2026-12-14T18:00'));
  const deKevinSignee = signee(kevin, 'Kevin', 'Intrus', a('2026-12-14T18:00'));
  await paquetDe(`document ${leReglement.id}`, {
    signatures: [
      { signature: deKevinSignee, recu: awa.recu_de_signature(code, deKevinSignee, horloge()) },
      { signature: deYanisSignee, recu: yanis.recu_de_signature(code, deYanisSignee, horloge()) },
      { signature: signee(lea, 'Léa', 'Martin', a('2026-12-14T18:00')) },
    ],
  });
  const sonRecu = awa.recu_de_signature(code, deYanisSignee, horloge());
  await paquetDe(`document ${leReglement.id}`, { signatures: [{ signature: deYanisSignee, recu: sonRecu }] });
  await jusqua(async () => (await classeDe('ordi')).documents[0].signatures[yanis.cle()], 'la signature de Yanis');
  const chezElle = await feuillesDe('ordi');
  verifier(
    chezElle.size === 7 && chezElle.get(`2026-12-10 apres-midi ${julien.cle()}`).preuves.length === 0,
    'un paquet forgé : la feuille d’un inconnu, celle qui n’est pas close, celle qu’on a changée et la preuve d’une autre ne se rangent pas',
  );
  const { signatures } = (await classeDe('ordi')).documents[0];
  const sesPreuves = await gardesDe('ordi', 'preuves');
  verifier(
    !signatures[kevin.cle()] && signatures[lea.cle()].quand === a('2026-10-02T18:00') && sesPreuves.get(`signature ${leReglement.id} ${lea.cle()}`) === deLea && sesPreuves.get(`recu ${leReglement.id} ${yanis.cle()}`) === sonRecu,
    'ni la signature d’un inconnu, ni une plus récente que celle qui compte, ni le reçu d’un apprenant',
  );

  // Un paquet dont les relais ont perdu le fichier.
  await direSurSonFil({ t: 'paquet', code, nom: 'feuilles 2026-11', fichiers: [coeur.nouveau_fichier('classe.json.gz', 'application/gzip', Buffer.from('perdu'))] });
  await ordi.waitForTimeout(1000);
  await avancer(46_000);
  await jusqua(() => surSonFil('manque').some((m) => m.paquets?.join() === `${code},feuilles 2026-11`), 'le paquet perdu, redemandé');
  await jusqua(() => surSonFil('paquet').filter((m) => m.nom === 'feuilles 2026-11').length === 3, 'le paquet perdu, redonné');
  verifier(true, 'un paquet que les relais ont perdu se redemande au bout de quarante-cinq secondes, et le téléphone le redonne');

  // Un paquet annoncé, qui ne vient pas.
  await direSurSonFil({ t: 'classe', code, la: {}, paquets: ['feuilles 2026-10'] });
  await jusqua(async () => (await enAttente('ordi'))?.['feuilles 2026-10'], 'le paquet annoncé');
  await avancer(25 * 60 * MINUTE);
  await jusqua(async () => surSonFil('manque').at(-1).paquets?.join() === `${code},feuilles 2026-10` && !(await enAttente('ordi')), 'le paquet qui n’est pas venu, redemandé et redonné');
  verifier(true, 'un paquet annoncé qui n’est pas venu se redemande le lendemain, et le téléphone le donne');

  // Le téléphone redemande la classe, et dit aussitôt autre chose : l'ordinateur lit les deux d'un coup.
  const maintenant = horloge();
  await direSurSonFil({ t: 'redemande', codes: [code], quand: maintenant });
  await direSurSonFil({ t: 'classe', code, la: {}, quand: maintenant + 1 });
  await jusqua(async () => {
    const { entieres, aRecevoir } = await stocke(tel, 'tel', 'entre-appareils');
    return Object.keys(entieres).length === 2 && !aRecevoir[code];
  }, 'la classe redemandée, et ses paquets');
  verifier(true, 'une classe redemandée se redit en entier, même quand l’autre appareil a parlé entre-temps');

  // Le navigateur du téléphone efface sa base. Il demande tout à l'ordinateur, et se ferme aussitôt.
  await eteindreSurPlace('tel');
  await tel.evaluate(async () => {
    for (const { name } of await indexedDB.databases()) await new Promise((ok) => (indexedDB.deleteDatabase(name).onsuccess = ok));
  });
  const [motsAvant, paquetsAvant] = [surSonFil('classe').length, surSonFil('paquet').length];
  const demande = couperApres('redemande', chezLeTelephone);
  await rallumer('tel');
  await demande();
  await jusqua(() => surSonFil('paquet').length === paquetsAvant + 4, 'les quatre paquets de l’ordinateur');
  await jusqua(async () => (await feuillesDe('tel')).size, 'la feuille de Julien, que sa lettre redonne');
  verifier(
    surSonFil('classe').length === motsAvant + 1 && (await feuillesDe('tel')).size === 1 && !(await gardesDe('tel', 'preuves')).size && (await classeDe('tel')).effacee,
    'le téléphone a perdu sa base : il redemande la classe, et l’ordinateur la redit avec ses quatre paquets',
  );
  await eteindre('tel');
  chezLeTelephone.retablir();
  await avancer(8 * JOUR);
  await rallumer('tel');
  await lesMemes('tout, à nouveau, sur le téléphone');
  verifier(
    surSonFil('manque').at(-1).paquets.length === 4 && surSonFil('classe').length === motsAvant + 1 && !(await classeDe('tel')).effacee && !(await enAttente('tel')),
    'il s’ouvre huit jours plus tard : la classe est là, les relais n’ont plus ses paquets, il les redemande et retrouve tout',
  );

  // L'ordinateur reste éteint vingt-six jours. Pendant ce temps, une feuille arrive en janvier, une autre d'octobre
  // se corrige, et Noah signe la charte.
  await eteindre('ordi');
  await avancer(26 * JOUR);
  const deJanvier = unAppelClos(julien, '2027-01-12', 'matin', '09:00', [[lea, 'reseau', 1]]);
  corrigee.corriger(yanis.cle(), false, undefined, undefined, 'Erreur de ligne', horloge());
  for (const appel of [deJanvier, corrigee]) await ecrireA(awa, { t: 'feuille', journal: appel.journal(), porte });
  await ecrireA(awa, { t: 'signature', signature: signee(noah, 'Noah', 'Petit', horloge(), laCharte), quand: horloge() });
  await jusqua(async () => (await feuillesDe('tel')).size === 8 && (await classeDe('tel')).documents.some((d) => d.id === laCharte.id && d.signatures[noah.cle()]), 'ce qui est arrivé sur le téléphone');
  // Le téléphone, qui n'avait rien lu depuis vingt-six jours non plus, demande aussi : chacun répond à l'autre.
  const avantLeRetour = duTelephone('classe').length;
  await rallumer('ordi');
  await jusqua(() => duTelephone('classe').length > avantLeRetour, 'la classe redite');
  verifier(
    duTelephone('classe').at(-1).paquets.join() === `feuilles 2027-01,feuilles 2026-10,document ${laCharte.id}`,
    'après vingt-six jours, l’ordinateur ne redemande que ce qui a changé depuis : une feuille, une correction, une signature',
  );
  // Chaque appareil fait son reçu d'une signature qu'il a lue dans la boîte : le reste est pareil.
  await jusqua(async () => {
    const feuilles = await feuillesDe('ordi');
    const signature = (await gardesDe('ordi', 'preuves')).has(`signature ${laCharte.id} ${noah.cle()}`);
    return feuilles.size === 8 && feuilles.get(`2026-10-08 matin ${julien.cle()}`).journal === corrigee.journal() && signature;
  }, 'ce qui a changé, sur l’ordinateur');
  await auxPresences(pages.ordi.page);
  await agrandir(pages.ordi.page, '« Présences » sur l’ordinateur relié');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await Promise.all([chezLeTelephone, chezLOrdinateur].map((r) => r.fermer()));
  await relais.fermer();
  serveur.close();
}
conclure();
