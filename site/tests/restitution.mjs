// Awa a perdu son téléphone. Avec sa phrase, elle reprend sa place sur un autre, qui n'a ni ses feuilles ni ce que la
// classe a rendu. Il les redemande à Julien, dont l'app est fermée, puis le lendemain à Sandrine. Les relais perdent
// une partie de ce qu'elle rend : il ne redemande que ce qui manque. Julien rouvre l'app, et n'a plus rien à rendre.
//
// L'absence de plus d'un mois est à part (restitution-absence.mjs), et la phrase aussi (secours-responsables.mjs).
//
// npm run construire, puis npm run restitution.

import { entropyToMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/french.js';

import { lancerRelais } from '../outils/relais.mjs';
import { ENTREE, FEUILLES, JOUR, PREUVES, RESPONSABLES, a, awa, code, feuillesDe, gardee, garnir, julien, kevin, laVieDeLaClasse, lea, leReglement, navigateur, noah, phrase } from './automne.mjs';
import { porte, recue, reglement, saClasse, sandrine, signee, unAppelClos, unDocument, yanis } from './automne.mjs';
import { ORDI, TEL, avancer, boiteDe, capturerLEchec, classeDe, coeur, conclure, eteindre, gardesDe, horloge, jusqua, ouvrirUnAppareil, publierSur, rallumer, reseau, serveur, verifier } from './banc.mjs';

const relais = await lancerRelais(0, { horloge });
const [chezElle, chezSandrine] = [await reseau(relais), await reseau(relais)];
const ATTENDUES = /WebSocket|Failed to load resource/;

/// Les lettres des responsables à l'un d'eux, ouvertes.
const lettresA = (qui) =>
  relais.gardes
    .filter((e) => e.tags[0][1] === boiteDe(qui))
    .map((e) => JSON.parse(qui.ouvrir(e.content)))
    .filter((l) => l.t === 'responsables')
    .map((l) => {
      const { de, quand, contenu } = coeur.lire_entre_responsables(code, l.lettre, [...RESPONSABLES, kevin.cle()]);
      return { de, quand, ...JSON.parse(contenu) };
    });
const demandesA = (qui) => lettresA(qui).filter((l) => l.t === 'il-manque');
const rendusPar = (qui) => lettresA(awa).filter((l) => l.t === 'voici' && l.de === qui.cle());
const ecrireA = (qui, lettre) => publierSur(relais, boiteDe(qui), coeur.sceller(qui.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);
const deLaPartDe = (de, contenu, quand = horloge()) => ({ t: 'responsables', porte, passations: [], lettre: de.ecrire_aux_responsables(code, JSON.stringify({ v: 1, ...contenu }), quand) });
/// Ce que dit un paquet, dans un fichier confié aux relais.
const enFichier = async (quoi) => {
  const octets = Buffer.from(await new Response(new Blob([JSON.stringify(quoi)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const fichier = coeur.nouveau_fichier('classe.json.gz', 'application/gzip', octets);
  for (const morceau of coeur.morceaux_du_fichier(fichier, octets)) await publierSur(relais, coeur.lire_fichier(fichier).etiquette, morceau, 7);
  return fichier;
};
/// Le relais n'a plus ces fichiers.
const perdre = (fichiers) => {
  const etiquettes = new Set(fichiers.map((f) => coeur.lire_fichier(f).etiquette));
  const restent = relais.gardes.filter((e) => !etiquettes.has(e.tags[0][1]));
  relais.gardes.splice(0, relais.gardes.length, ...restent);
};
const ouvrir = async (nom, options, plus) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), liste: { principaux: [relais.url], secours: [] }, attendues: ATTENDUES, ...plus });
  page.setDefaultTimeout(15_000);
  return page;
};
const titre = (page, texte) => page.locator(':is(h1, h2)', { hasText: texte });

// Ce que Sandrine garde en plus : un document réservé au centre, et ce que Léa lui a écrit.
const laConvention = unDocument('Convention de formation', reglement, 'a-signer-pour-le-centre', [yanis.cle()], sandrine);
const deYanis = recue(laConvention, yanis, signee(yanis, 'Yanis', 'Haddad', a('2026-10-12T18:00'), laConvention), a('2026-10-12T18:00'));
const laVie = laVieDeLaClasse();
const deLeaASandrine = { de: lea.cle(), pour: sandrine.cle(), quand: a('2026-12-01T10:00'), arrivee: a('2026-12-01T10:00'), texte: 'Je peux passer au bureau ?' };
const mailDuCentre = { mail: 'scolarite@centre-exemple.fr', quand: a('2026-10-20T10:00') };

try {
  // Le téléphone d'Awa garde une copie de sa place, puis elle le perd.
  await ouvrir('perdu', TEL, {
    stockage: {
      phrase: phrase.texte(),
      cles: awa.secrets(),
      moi: { prenom: 'Awa', nom: 'Diallo' },
      secours: { vue: ENTREE, notee: ENTREE, place: { id: '0123456789abcdef', depuis: ENTREE } },
      classes: [saClasse('chef', { venuLe: undefined })],
    },
  });
  await jusqua(() => relais.gardes.filter((e) => e.kind === 30078).length === 2, 'sa copie sur le relais');
  await eteindre('perdu');
  // Dans le mois, Julien a clos une feuille : les relais la gardent encore pour elle.
  const deJulien = unAppelClos(julien, '2026-12-08', 'matin', '09:00', [[lea, 'reseau', 1], [yanis, 'reseau', 2]]);
  await ecrireA(awa, { t: 'feuille', porte, journal: deJulien.journal() });

  // Sandrine est au bureau du centre. Son app est fermée, comme celle de Julien.
  const leursFeuilles = [...FEUILLES, gardee(deJulien, [])];
  await ouvrir('sandrine', ORDI, {
    url: '/vide',
    liste: { principaux: chezSandrine.urls, secours: [] },
    stockage: {
      cles: sandrine.secrets(),
      moi: { prenom: 'Sandrine', nom: 'Robert' },
      classes: [saClasse('adjoint', { ...laVie, documents: [leReglement, laConvention], messages: [deLeaASandrine], mailDuCentre }, leursFeuilles)],
    },
  });

  const neuf = await ouvrir('neuf', TEL, { liste: { principaux: chezElle.urls, secours: [] } });
  await neuf.click('[data-geste="secours"]');
  await neuf.fill('#mots', entropyToMnemonic(Buffer.from(phrase.texte(), 'base64url'), wordlist).normalize('NFC'));
  await neuf.click('#chercher');
  await titre(neuf, 'Awa Diallo').waitFor();
  await neuf.click('[data-geste="reprendre"]');
  await titre(neuf, 'Ta place revient').waitFor();
  await avancer(31_000);
  await jusqua(() => demandesA(julien).length, 'sa demande à Julien');
  const [laPremiere] = demandesA(julien);
  verifier(
    laPremiere.de === awa.cle() && laPremiere.a.join() === julien.cle() && laPremiere.depuis === 0 && Object.keys(laPremiere.ai).join() === 'feuilles 2026-12' && !demandesA(sandrine).length,
    'le nouveau téléphone redemande tout à Julien, à lui seul, et dit la feuille de décembre qu’il a déjà',
  );
  verifier([julien, sandrine].every((x) => lettresA(x).filter((l) => l.t === 'reprise' && l.de === awa.cle()).length === 1), 'les deux apprennent qu’elle a changé d’appareil');

  // Kevin n'est pas responsable : ce qu'il demande et ce qu'il prétend rendre ne comptent pas. L'app de Julien, elle,
  // est d'une autre version : sa réponse a des choses qui n'ont pas la bonne forme, et un paquet qui ne vient pas.
  const uneSuite = { quoi: 'sans-feuille', cle: julien.cle(), date: '2026-12-01', demi: 'matin', par: julien.cle(), quand: a('2026-12-03T10:00') };
  const paquetDe = async (de, choses) => ecrireA(awa, deLaPartDe(de, { t: 'voici', pour: laPremiere.quand, depuis: 0, paquets: ['classe', 'feuilles 2026-09'], nom: 'classe', fichiers: [await enFichier(choses)] }));
  await ecrireA(awa, deLaPartDe(kevin, { t: 'il-manque', a: [awa.cle()], depuis: 0, ai: {} }));
  await paquetDe(kevin, [['suites', { ...uneSuite, date: '2026-12-02' }]]);
  await paquetDe(julien, [
    'rien',
    ['inconnue', {}],
    ['documents', { texte: 'pas un document' }],
    ['supports', null],
    ['identites', 12],
    ['justifications', { cle: kevin.cle(), seance: 's', date: '2026-10-08', demi: 'matin', motif: 'transport', quand: 1 }],
    ['justifications', { cle: noah.cle(), date: '2026-10-08', demi: 'matin', motif: 'transport', quand: 1 }],
    ['points', { cle: lea.cle(), periode: '2026-10-05', avancee: 'avance', quand: 1, partie: 1, questions: 'une', reponses: [1] }],
    ['suites', uneSuite],
  ]);
  await jusqua(async () => (await classeDe('neuf')).suites?.length, 'ce qui se lit chez Julien');
  const [lue] = [await classeDe('neuf')];
  verifier(
    lue.suites.map((s) => s.date).join() === '2026-12-01' && !lue.justifications?.length && !lue.recherches?.points[lea.cle()] && !lue.documents?.length && !lettresA(kevin).length,
    'une réponse mal faite : l’app garde ce qui se lit, et laisse le reste. Celle de quelqu’un qui n’est pas responsable ne compte pas',
  );

  // Julien ne rend pas le reste de la journée.
  await avancer(JOUR / 2);
  await neuf.waitForTimeout(1500);
  verifier(!demandesA(sandrine).length, 'à midi, elle attend encore Julien');
  await avancer(JOUR / 2);
  await jusqua(() => demandesA(sandrine).length, 'sa demande à Sandrine');
  verifier(demandesA(sandrine)[0].a.join() === [julien, sandrine].map((x) => x.cle()).join(), 'le lendemain, elle redemande à Sandrine aussi');

  // Le téléphone d'Awa n'a plus de réseau. Sandrine ouvre l'app, la ferme au milieu de sa réponse, puis la rouvre.
  chezElle.couper();
  relais.gardes.push = (e) => {
    const combien = Array.prototype.push.call(relais.gardes, e);
    if (e.tags[0][1] === boiteDe(awa) && rendusPar(sandrine).length === 2) {
      delete relais.gardes.push;
      chezSandrine.couper();
    }
    return combien;
  };
  await garnir('sandrine', leursFeuilles, [...PREUVES, ...deYanis], [[leReglement, reglement]]);
  await jusqua(() => rendusPar(sandrine).length === 2, 'le début de sa réponse');
  await eteindre('sandrine');
  chezSandrine.retablir();
  await rallumer('sandrine');
  await jusqua(() => new Set(rendusPar(sandrine).map((r) => r.nom)).size === 5, 'les cinq paquets de Sandrine');
  const rendus = rendusPar(sandrine);
  const LES_CINQ = `classe,feuilles 2026-12,feuilles 2026-11,feuilles 2026-10,document ${leReglement.id}`;
  verifier(rendus[0].paquets.join() === LES_CINQ, 'Sandrine rend la classe, ses feuilles du mois le plus récent au plus ancien, et les signatures');
  verifier(rendus.length <= 6 && rendus.every((r) => r.paquets.join() === LES_CINQ), 'fermée au milieu, son app reprend où elle en était');

  // Les relais perdent novembre et les signatures avant qu'Awa les ait.
  perdre(rendus.filter((r) => /2026-11|document/.test(r.nom)).flatMap((r) => r.fichiers));
  chezElle.retablir();
  await jusqua(async () => (await feuillesDe('neuf')).size === 2, 'décembre');
  // Il attend quarante-cinq secondes ce que les relais n'ont plus, un paquet après l'autre.
  await neuf.waitForTimeout(1500);
  await avancer(46_000);
  await jusqua(async () => (await feuillesDe('neuf')).size === 4, 'octobre');
  await neuf.waitForTimeout(1500);
  await avancer(46_000);
  await neuf.waitForTimeout(1500);
  const attendus = (await classeDe('neuf')).aRetrouver.reponses[sandrine.cle()].attendus;
  verifier(attendus.join() === `feuilles 2026-11,document ${leReglement.id}` && demandesA(sandrine).length === 1, 'les relais en ont perdu deux : le téléphone les attend encore');
  await avancer(JOUR);
  await jusqua(async () => !(await classeDe('neuf')).effacee, 'tout est revenu');
  const redonnes = rendusPar(sandrine).slice(rendus.length).map((r) => r.nom);
  verifier(
    Object.keys(demandesA(sandrine)[1].ai).join() === 'feuilles 2026-12,feuilles 2026-10' && redonnes.join() === `classe,feuilles 2026-11,document ${leReglement.id}`,
    'le lendemain, il les redemande, et Sandrine ne rend que cela',
  );
  const [siennes, celles] = [await feuillesDe('neuf'), await feuillesDe('sandrine')];
  verifier(
    siennes.size === 6 && [...celles].every(([cle, f]) => siennes.get(cle)?.journal === f.journal && siennes.get(cle).preuves.length === f.preuves.length),
    'le téléphone d’Awa a les six feuilles, corrections et dates du registre comprises',
  );
  const revenue = await classeDe('neuf');
  verifier(revenue.exports.reste.length === 6 && !revenue.perdues && !revenue.aRetrouver && revenue.toutLu, 'elles sont toutes à exporter, et il ne manque plus rien');
  await jusqua(() => demandesA(julien).length === 4, 'le mot à Julien');
  verifier(!demandesA(julien).at(-1).a.length, 'Julien apprend qu’elle ne lui demande plus rien');

  const { documents, demandesSuivies, supports, identites, justifications, recherches, suites, mailsPrepares, annoncesAppel, messages = [] } = revenue;
  const preuves = await gardesDe('neuf', 'preuves');
  verifier(
    documents.map((d) => d.titre).join() === 'Règlement intérieur' && Object.keys(documents[0].signatures).length === 2 && documents[0].signatures[lea.cle()].contresignee.par === julien.cle() && preuves.size === PREUVES.length,
    'le règlement revient avec ses deux signatures et leurs preuves. Du document réservé au centre, pas un mot',
  );
  verifier(
    demandesSuivies[0].reponses[lea.cle()].mot === 'Chez mes parents' && demandesSuivies[0].reponses[noah.cle()].mot === 'Envoyée par mail' && supports[0].titre === 'Le cours de réseau' && identites[0].par === sandrine.cle(),
    'la demande revient avec ses réponses, et la documentation, et l’identité de Léa',
  );
  verifier(
    justifications[0].motif === 'transport' && recherches.points[lea.cle()][0].reponses.join() === '4,1' && recherches.relances[noah.cle()].par === sandrine.cle() && suites.length === 2 && mailsPrepares.length === 1,
    'l’absence justifiée de Noah, le point de Léa, et ce que les autres ont déjà fait',
  );
  verifier(annoncesAppel.some((x) => x.date === '2026-11-10') && revenue.mailDuCentre.mail === mailDuCentre.mail && !messages.length, 'un appel de novembre, le mail du centre, et rien de ce que Léa a écrit à Sandrine');
  const lettresAuxApprenants = relais.gardes.filter((e) => [lea, noah, yanis].some((x) => e.tags[0][1] === boiteDe(x)));
  verifier(!lettresAuxApprenants.length, 'aucun apprenant ne reçoit de nouveau reçu');

  // Julien rouvre l'app.
  const deJulienAvant = rendusPar(julien).length;
  await ouvrir('julien', TEL, {
    url: '/vide',
    stockage: { cles: julien.secrets(), moi: { prenom: 'Julien', nom: 'Morel' }, classes: [saClasse('adjoint', { documents: [leReglement] }, leursFeuilles)] },
  });
  await garnir('julien', leursFeuilles, PREUVES);
  await jusqua(async () => (await classeDe('julien')).aRendre?.[awa.cle()], 'ce qu’Awa lui demandait');
  await avancer(5000);
  await avancer(5000);
  verifier(rendusPar(julien).length === deJulienAvant && (await classeDe('julien')).reprises[awa.cle()], 'Julien ouvre l’app : elle ne rend rien de plus, et sait qu’Awa a changé d’appareil');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await Promise.all([chezElle, chezSandrine].map((r) => r.fermer()));
  await relais.fermer();
  serveur.close();
}
conclure();
