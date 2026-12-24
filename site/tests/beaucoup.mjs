// Beaucoup d'un coup. Sandrine, au centre, rouvre son ordinateur : les relais ont effacé les annonces de ses
// trois classes, et il les redonne une par une. Relancer trente apprenants n'écrit ni l'écran, ni la liste de ce
// qui attend, trente fois. Le téléphone de Léa ne vérifie pas deux fois la même signature, et un message part même
// si elle ferme l'app aussitôt.
//
// npm run construire, puis npm run beaucoup.

import { createHash } from 'node:crypto';

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, regler, serveur, uneClasse } from './banc.mjs';
import { boiteDe, capturerLEchec, conclure, eteindreSurPlace, jusqua, ouvrirUnAppareil, publierSur, rallumer, reseau, stocke, texteDe, verifier } from './banc.mjs';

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
  await ordi.locator('[data-geste="relancer"]').first().click();
  await jusqua(() => TRENTE.every(([, , a]) => venus(boiteDe(a)) === 1), 'les trente relances');
  const auMoment = await ordi.evaluate(() => window.__compte.auPlus);
  await jusqua(async () => (await laFile(ordi, 'sandrine')).length === 0, 'les trente relances parties');
  await ordi.waitForTimeout(500);
  const apres = await ordi.evaluate(() => ({ ...window.__compte }));
  const [ecrans, listes] = [apres.ecrans - avant.ecrans, apres.listes - avant.listes];
  verifier(auMoment >= 30 && listes <= 6 && ecrans <= 12, `« Relancer » écrit à trente apprenants : tout est gardé d’un coup, et l’écran suit sans se redessiner trente fois (${listes} écritures de la liste, ${ecrans} de l’écran)`);

  // Léa. La deuxième annonce de sa classe est fausse : son texte a été changé, et la signature ne va plus avec.
  const vraie = uneAnnonce(mco1, 'Le stage commence lundi.');
  const lignes = uneAnnonce(mco1, 'Le cours de jeudi est maintenu.').split('\n');
  const changee = lignes.map((l) => (l === Buffer.from('Le cours de jeudi est maintenu.').toString('base64url') ? Buffer.from('Le cours de jeudi est annulé.').toString('base64url') : l)).join('\n');
  const deLea = { ...mco1.chezUnApprenant(mco1.membres[0]), annoncesDeLaClasse: [vraie, changee] };
  const tel = await ouvrirUnAppareil(navigateur, 'lea', TEL, {
    quand: new Date(horloge()), cles: lea.secrets(), liste: { principaux: leReseau.urls, secours: [] },
    stockage: { classes: [deLea], moi: { prenom: 'Léa', nom: 'Martin' } },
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
  const [saClasse] = await stocke(tel, 'lea', 'classes');
  verifier(saClasse.annoncesDeLaClasse.includes(vraie) && !saClasse.annoncesDeLaClasse.includes(changee), 'l’annonce au texte changé n’est plus dans sa classe');
  await tel.evaluate((choses) => choses.forEach(([cle, chose]) => localStorage.setItem(`opl_proto_lea_${cle}`, JSON.stringify(chose))), [
    ['classes', [{ ...saClasse, annoncesDeLaClasse: [...saClasse.annoncesDeLaClasse, changee] }]],
    ['verifiees', avecElle(enFermant, changee, awa)],
  ]);
  await rallumer('lea');
  await tel.getByText('Pensez à vos conventions.').first().waitFor();
  await tel.click('[data-geste="classe"]');
  verifier((await texteDe(tel)).includes('Le cours de jeudi est annulé.'), 'à l’ouverture suivante, le téléphone ne revérifie pas ce qui est dans sa liste');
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
