// L'app de Julien est restée fermée quarante jours : les relais n'ont plus les lettres d'un mois. Il redemande à Awa ce
// qui a changé depuis, et elle ne lui rend que cela. Elle a deux appareils : un seul répond. Le navigateur de Sandrine,
// lui, a effacé sa base. Le téléphone d'Awa est fermé, et c'est son ordinateur qui répond.
//
// Le téléphone perdu est à part (restitution.mjs).
//
// npm run construire, puis npm run restitution-absence.

import { lancerRelais } from '../outils/relais.mjs';
import { ENTREE, FEUILLES, JOUR, MINUTE, PREUVES, RESPONSABLES, a, awa, code, feuillesDe, garnir, julien, laVieDeLaClasse, lea, leReglement, navigateur, noah, porte } from './automne.mjs';
import { recue, reglement, repere, saClasse, sandrine, signee, unDocument, yanis } from './automne.mjs';
import { ORDI, TEL, avancer, boiteDe, capturerLEchec, classeDe, coeur, conclure, deuxAppareils, eteindre, gardesDe, horloge, jusqua, ouvrirUnAppareil, pages, serveur, surSonFil, verifier } from './banc.mjs';

const relais = await lancerRelais(0, { horloge });
const lettresA = (qui) =>
  relais.gardes
    .filter((e) => e.tags[0][1] === boiteDe(qui))
    .map((e) => JSON.parse(qui.ouvrir(e.content)))
    .filter((l) => l.t === 'responsables')
    .map((l) => {
      const { de, quand, contenu } = coeur.lire_entre_responsables(code, l.lettre, RESPONSABLES);
      return { de, quand, ...JSON.parse(contenu) };
    });
const demandesDe = (de, qui) => lettresA(qui).filter((l) => l.t === 'il-manque' && l.de === de.cle());
const rendusA = (qui) => lettresA(qui).filter((l) => l.t === 'voici');
const ouvrir = async (nom, options, stockage) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { url: '/vide', quand: new Date(horloge()), liste: { principaux: [relais.url], secours: [] }, attendues: /WebSocket|Failed to load resource/, stockage });
  page.setDefaultTimeout(15_000);
  return page;
};
const nomme = (prenom, nom) => ({ prenom, nom });

// Depuis que Julien a fermé l'app : trois feuilles, la charte et sa signature, une absence justifiée, une réponse de Léa.
const LE_5 = a('2026-11-05T18:00');
const laCharte = { ...unDocument('Charte informatique', reglement, 'a-signer'), quand: LE_5 };
const deNoah = recue(laCharte, noah, signee(noah, 'Noah', 'Petit', a('2026-11-10T18:00'), laCharte), a('2026-11-10T18:00'));
const laVie = laVieDeLaClasse();
const [attestation] = laVie.demandesSuivies;
const rendu = (jour, mot) => ({ quand: a(jour), partie: a(jour), rendu: a(jour), mot });
const avant = { ...laVie, documents: [leReglement], suites: [], mailsPrepares: [], annoncesAppel: [] };
const depuis = {
  ...laVie,
  documents: [leReglement, laCharte],
  demandesSuivies: [{ ...attestation, reponses: { ...attestation.reponses, [yanis.cle()]: rendu('2026-11-12T18:00', 'Je l’ai perdue') } }],
  justifications: [...laVie.justifications, { cle: yanis.cle(), seance: coeur.seance(code, '2026-11-17', 'matin'), date: '2026-11-17', demi: 'matin', motif: 'entreprise', quand: a('2026-11-17T12:00') }],
};

try {
  // Awa a relié son ordinateur à son téléphone, et tous deux ont tout.
  const siens = deuxAppareils({ cles: awa.secrets(), moi: nomme('Awa', 'Diallo'), classes: [saClasse('chef', { ...depuis, venuLe: undefined })] }, ENTREE);
  await Promise.all([ouvrir('tel', TEL, siens.tel), ouvrir('ordi', ORDI, siens.ordi)]);
  await Promise.all(['tel', 'ordi'].map((nom) => garnir(nom, FEUILLES, [...PREUVES, ...deNoah], [[leReglement, reglement], [laCharte, reglement]])));
  await jusqua(() => surSonFil(relais, awa, 'classe').length === 2, 'la classe, dite par ses deux appareils');

  await ouvrir('julien', TEL, { cles: julien.secrets(), moi: nomme('Julien', 'Morel'), classes: [saClasse('adjoint', { ...avant, toutLu: LE_5 }, FEUILLES.slice(0, 2))] });
  await garnir('julien', FEUILLES.slice(0, 2), PREUVES, [[leReglement, reglement]]);
  await jusqua(() => demandesDe(julien, awa).length, 'ce que Julien demande à Awa');
  const [laSienne] = demandesDe(julien, awa);
  verifier(laSienne.depuis === LE_5 - JOUR && laSienne.a.join() === awa.cle() && !Object.keys(laSienne.ai).length, 'après quarante jours, Julien demande à Awa ce qui a changé depuis la veille du dernier jour');
  await jusqua(async () => (await classeDe('julien')).toutLu > LE_5, 'tout est revenu chez Julien');
  const ceuxDeJulien = rendusA(julien);
  verifier(ceuxDeJulien.map((r) => r.nom).join() === `classe,feuilles 2026-12,feuilles 2026-11,document ${laCharte.id}`, 'elle ne lui rend que cela : ni octobre, ni le règlement signé en octobre');
  const siennes = await feuillesDe('julien');
  const chezJulien = await classeDe('julien');
  verifier(
    [...siennes.keys()].sort().join() === FEUILLES.map(repere).sort().join() && chezJulien.exports.reste.length === 3 && (await gardesDe('julien', 'preuves')).size === PREUVES.length + deNoah.length,
    'il a les trois feuilles et la signature de Noah. Seules ces trois feuilles sont à exporter',
  );
  verifier(
    chezJulien.demandesSuivies[0].reponses[yanis.cle()].mot === 'Je l’ai perdue' && chezJulien.demandesSuivies[0].reponses[lea.cle()] && chezJulien.justifications.length === 2 && !chezJulien.aRetrouver && !chezJulien.perdues,
    'et la réponse de Yanis, avec son absence justifiée',
  );
  await avancer(2 * MINUTE + 1000);
  await pages.ordi.page.waitForTimeout(2500);
  const [dit] = surSonFil(relais, awa, 'rendu');
  verifier(rendusA(julien).length === 4 && dit.a === julien.cle() && dit.demande === laSienne.quand, 'un seul des deux appareils d’Awa répond : il le dit à l’autre');

  // Le navigateur de Sandrine a effacé sa base. Le téléphone d'Awa est fermé.
  await eteindre('tel');
  const reste = saClasse('adjoint', {});
  for (const champ of ['feuilles', 'exports']) delete reste[champ];
  await ouvrir('sandrine', ORDI, { cles: sandrine.secrets(), moi: nomme('Sandrine', 'Robert'), classes: [{ ...reste, enBase: true }] });
  await garnir('sandrine', [], []);
  await jusqua(() => demandesDe(sandrine, awa).length, 'ce que Sandrine demande à Awa');
  await pages.ordi.page.waitForTimeout(2500);
  const trop = rendusA(sandrine).length;
  await avancer(2 * MINUTE + 1000);
  await jusqua(async () => !(await classeDe('sandrine')).effacee, 'tout est revenu chez Sandrine');
  verifier(!trop && rendusA(sandrine).length === 6 && surSonFil(relais, awa, 'rendu').length === 2, 'le téléphone d’Awa est fermé : son ordinateur attend deux minutes, puis rend tout à Sandrine');
  verifier((await feuillesDe('sandrine')).size === 5 && (await gardesDe('sandrine', 'preuves')).size === PREUVES.length + deNoah.length, 'elle a les cinq feuilles, et les signatures des deux documents');
} catch (e) {
  await capturerLEchec();
  throw e;
} finally {
  await navigateur.close();
  await relais.fermer();
  serveur.close();
}
conclure();
