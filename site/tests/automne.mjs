// Une classe d'octobre à la mi-décembre, telle que la gardent ses responsables : des feuilles closes et datées, des
// documents signés, ce que les apprenants ont rendu. Les scénarios la posent dans les appareils, déjà faite :
// feuilles.mjs, documents.mjs, demandes.mjs et recherche.mjs jouent ces gestes.

import { promesse, suite } from '../outils/registre.mjs';
import { coeur, ecrireDansLaBase, enPdf, gardesDe, horloge, lancerLeNavigateur, pages, rallumer, registre, regler, site, uneClasse } from './banc.mjs';

export const [MINUTE, JOUR] = [60_000, 86_400_000];
/// Une heure de Paris, à l'heure d'été jusqu'au 25 octobre.
export const a = (quand) => new Date(`${quand}:00+0${quand < '2026-10-25' ? 2 : 1}:00`).getTime();
regler(a('2026-12-15T10:30'));
export const ENTREE = a('2026-10-01T09:00');
export const navigateur = await lancerLeNavigateur();

export const phrase = new coeur.Phrase();
export const awa = phrase.appareil();
export const [julien, sandrine, lea, noah, yanis, kevin] = Array.from({ length: 6 }, () => new coeur.Appareil());
const EUX = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien], ['Sandrine', 'Robert', sandrine, 'centre']];
const APPRENANTS = [['Léa', 'Martin', lea], ['Noah', 'Petit', noah], ['Yanis', 'Haddad', yanis]];
const QUESTIONS = ['nombre Candidatures envoyées', 'nombre Entretiens'];
const faite = uneClasse('BTS SIO 2', EUX, APPRENANTS, ENTREE);
export const { code, tenirLAppel } = faite;
export const porte = faite.signerLaPorte(EUX, ENTREE + 1, ['identite-a-verifier', coeur.regler_la_recherche('alternance', 1, '2026-10-05', QUESTIONS)]);
export const classe = { ...faite, porte, chezUnResponsable: (role) => ({ ...faite.chezUnResponsable(role), porte }) };
export const RESPONSABLES = EUX.map(([, , x]) => x.cle());

export const unAppelClos = (par, date, demi, heure, presences) => {
  const ouvert = a(`${date}T${heure}`);
  const appel = tenirLAppel(par, date, demi, ouvert, presences);
  appel.clore(ouvert + 12 * MINUTE);
  return appel;
};
export const [ATTENDUE, COMPLETE] = [false, true];
/// Ce que le registre public dit de cette version de la feuille.
export const uneDate = (appel, complete, quand) => {
  const depot = coeur.DepotAuRegistre.nouveau(appel.empreinte());
  depot.ajouter(new Uint8Array(promesse(registre.adresse)));
  const preuve = depot.preuve();
  const [{ message }] = coeur.lire_preuve(preuve).promesses;
  return { texte: complete ? coeur.completer_preuve(preuve, message, new Uint8Array(suite(975_310))) : preuve, quand, longueur: appel.journal().split('\n').length - 1 };
};
/// Une feuille telle que l'app la garde, et ce que la classe en dit.
export const gardee = (appel, preuves) => {
  const journal = appel.journal();
  const { date, demi, formateur: par, cloture, empreinte, longueur, lignes } = coeur.lire_feuille(code, journal);
  const ceux = (quoi) => lignes.filter(quoi).map((l) => l.cle);
  const presents = Object.fromEntries(lignes.filter((l) => l.etat === 'present').map((l) => [l.cle, l.quand]));
  const corrections = Object.fromEntries(lignes.filter((l) => l.corrections).map((l) => [l.cle, l.corrections]));
  return { date, demi, par, cloture, empreinte, longueur, presents, absents: ceux((l) => l.etat === 'absent'), notees: ceux((l) => l.voie === 'notee'), corrections, journal, porte, preuves };
};
export const repere = ({ date, demi, par }) => `${date} ${demi} ${par}`;
const legere = ({ journal: _j, porte: _p, preuves, ...f }) => ({ ...f, entiere: true, deposee: preuves.at(-1)?.quand });

export const octobre = unAppelClos(awa, '2026-10-06', 'matin', '09:00', [[lea, 'reseau', 2], [noah, 'qr', 3], [yanis, 'ici', 4]]);
/// Celle de Julien, où Noah manquait par erreur.
export const corrigee = unAppelClos(julien, '2026-10-08', 'matin', '09:00', [[lea, 'reseau', 2], [yanis, 'reseau', 2]]);
const avantCorrection = uneDate(corrigee, COMPLETE, a('2026-10-08T09:13'));
corrigee.corriger(noah.cle(), true, a('2026-10-08T09:25'), undefined, 'Signature oubliée', a('2026-10-08T09:30'));
export const novembre = unAppelClos(awa, '2026-11-17', 'matin', '09:00', [[lea, 'reseau', 2], [noah, 'reseau', 3]]);
const lApresMidi = unAppelClos(julien, '2026-11-17', 'apres-midi', '13:30', [[noah, 'reseau', 2], [yanis, 'reseau', 3]]);
const hier = unAppelClos(awa, '2026-12-14', 'matin', '09:00', [[lea, 'reseau', 1], [noah, 'reseau', 2], [yanis, 'reseau', 2]]);
export const FEUILLES = [
  gardee(octobre, [uneDate(octobre, COMPLETE, a('2026-10-06T09:13'))]),
  gardee(corrigee, [avantCorrection, uneDate(corrigee, COMPLETE, a('2026-10-08T09:31'))]),
  gardee(novembre, [uneDate(novembre, COMPLETE, a('2026-11-17T09:13'))]),
  gardee(lApresMidi, [uneDate(lApresMidi, COMPLETE, a('2026-11-17T13:43'))]),
  gardee(hier, [uneDate(hier, ATTENDUE, a('2026-12-14T09:13'))]),
];

export const reglement = await enPdf(navigateur, '<section><h1>Règlement intérieur</h1><p>On arrive à l’heure.</p></section>');
/// Un document tel qu'un responsable le garde : à toute la classe, ou à ceux dont voici les clés.
export const unDocument = (titre, octets, sort, pour, par = awa) => {
  const [id, envoi] = [coeur.nouvel_identifiant(), coeur.nouvel_identifiant()];
  const fichier = coeur.nouveau_fichier(`${titre}.pdf`, 'application/pdf', octets);
  const texte = par.envoyer_document(code, id, envoi, pour ? 'personnes' : 'classe', sort, undefined, titre, fichier, ENTREE, ENTREE);
  const pourLeCentre = sort === 'a-signer-pour-le-centre' || undefined;
  return { id, envoi, par: par.cle(), quand: ENTREE, arrivee: ENTREE, aSigner: sort !== 'a-garder', pourLeCentre, titre, fichier, pour, signatures: {}, publie: ENTREE, texte };
};
export const signee = (qui, prenom, nom, quand, d) => qui.signer_document(code, d.texte, RESPONSABLES, prenom, nom, 'nom', `${prenom} ${nom}`, quand);
/// Note qu'une signature est arrivée, et rend ses preuves comme l'app les garde.
export const recue = (d, qui, signature, quand, contreseing) => {
  const parJulien = contreseing && { par: julien.cle(), quand: contreseing };
  d.signatures[qui.cle()] = { quand, rendu: quand, contresignee: parJulien };
  const preuves = { signature, recu: awa.recu_de_signature(code, signature, quand + MINUTE), contreseing: contreseing && julien.contresigner(code, signature, 'Julien', 'Morel', 'nom', 'Julien Morel', contreseing) };
  return Object.entries(preuves).flatMap(([quoi, texte]) => (texte ? [[`${quoi} ${d.id} ${qui.cle()}`, texte]] : []));
};
export const leReglement = unDocument('Règlement intérieur', reglement, 'a-signer');
export const deLea = signee(lea, 'Léa', 'Martin', a('2026-10-02T18:00'), leReglement);
export const PREUVES = [
  ...recue(leReglement, lea, deLea, a('2026-10-02T18:00'), a('2026-10-05T09:00')),
  ...recue(leReglement, noah, signee(noah, 'Noah', 'Petit', a('2026-10-03T19:00'), leReglement), a('2026-10-03T19:00')),
];

/// Ce que les apprenants ont rendu, et ce que les responsables se sont dit.
export const laVieDeLaClasse = () => {
  const id = coeur.nouvel_identifiant();
  const quand = a('2026-10-07T10:00');
  const rendu = (jour, plus) => ({ quand: a(jour), partie: a(jour), rendu: a(jour), ...plus });
  const attestation = {
    ...{ id, par: awa.cle(), quand, arrivee: quand, titre: 'Attestation d’assurance', texte: awa.demander(code, id, 'classe', undefined, 'Attestation d’assurance', undefined, quand, quand) },
    reponses: { [lea.cle()]: rendu('2026-10-08T18:00', { mot: 'Chez mes parents' }), [noah.cle()]: rendu('2026-10-09T18:00', { mot: 'Envoyée par mail' }) },
  };
  const lien = coeur.nouvel_identifiant();
  const support = { id: lien, par: julien.cle(), quand, arrivee: quand, titre: 'Le cours de réseau', lien: 'https://exemple.fr/reseau', texte: julien.deposer_support(code, lien, 'classe', 'Le cours de réseau', 'https://exemple.fr/reseau', quand, quand) };
  const verifiee = sandrine.verifier_identite(code, lea.montrer_son_telephone(code, ENTREE), 'Léa', 'Martin', ENTREE);
  return {
    demandesSuivies: [attestation],
    supports: [support],
    identites: [{ cle: lea.cle(), prenom: 'Léa', nom: 'Martin', par: sandrine.cle(), quand: ENTREE, texte: verifiee }],
    justifications: [{ cle: noah.cle(), seance: coeur.seance(code, '2026-10-08', 'matin'), date: '2026-10-08', demi: 'matin', motif: 'transport', quand: a('2026-10-08T12:00') }],
    recherches: {
      points: { [lea.cle()]: [rendu('2026-10-13T18:00', { periode: '2026-10-12', avancee: 'avance', questions: QUESTIONS, reponses: ['4', '1'] })] },
      relances: { [noah.cle()]: { par: sandrine.cle(), quand: a('2026-12-10T10:00') } },
    },
    suites: [{ quoi: 'message', cle: noah.cle(), date: '2026-11-17', demi: 'apres-midi', par: julien.cle(), quand: a('2026-11-18T10:00') }],
    mailsPrepares: [{ cle: yanis.cle(), date: '2026-11-17', demi: 'matin', par: sandrine.cle(), quand: a('2026-11-18T09:00') }],
    annoncesAppel: [{ seance: coeur.seance(code, '2026-11-10', 'matin'), date: '2026-11-10', demi: 'matin', etat: 'clos', quand: a('2026-11-10T09:12'), par: julien.cle() }],
    cours: FEUILLES.map((f) => `${f.date} ${f.demi}`).filter((c) => c > '2026-10-20'),
  };
};
/// La classe, dans la liste de quelqu'un qui en garde ces feuilles.
export const saClasse = (role, plus, feuilles = FEUILLES) => ({
  ...classe.chezUnResponsable(role),
  venuLe: ENTREE,
  partageLe: horloge(),
  feuilles: feuilles.filter((f) => f.date > '2026-10-20').map(legere),
  exports: { reste: [], quand: horloge() },
  ...plus,
});
/// Pose dans un appareil ses feuilles, ses signatures et ses fichiers, puis l'ouvre. Il attendait sur « /vide ».
export async function garnir(nom, feuilles, preuves, fichiers = []) {
  await ecrireDansLaBase(nom, 'feuilles', feuilles.map((f) => [`${code} ${repere(f)}`, f]));
  await ecrireDansLaBase(nom, 'preuves', preuves);
  // Un fichier est un tableau d'octets, que Playwright ne sait pas donner tel quel.
  await pages[nom].page.evaluate(
    ([base, choses]) =>
      new Promise((ok) => {
        const demande = indexedDB.open(base);
        demande.onupgradeneeded = () => demande.result.createObjectStore('fichiers');
        demande.onsuccess = () => {
          const transaction = demande.result.transaction('fichiers', 'readwrite');
          for (const [cle, octets] of choses) transaction.objectStore('fichiers').put(Uint8Array.fromBase64(octets), cle);
          transaction.oncomplete = () => ok(demande.result.close());
        };
      }),
    [`opl_proto_${nom}_fichiers`, fichiers.map(([d, octets]) => [empreinteDuFichier(d), octets.toString('base64')])],
  );
  pages[nom].adresse = `${site}/index.html?appareil=${nom}`;
  await rallumer(nom);
}
export const empreinteDuFichier = (d) => coeur.lire_fichier(d.fichier).empreinte;
/// Les feuilles que garde un appareil, par leur demi-journée et la clé de qui a tenu l'appel.
export const feuillesDe = async (nom) => new Map([...(await gardesDe(nom, 'feuilles'))].map(([cle, f]) => [cle.slice(code.length + 1), f]));
/// Ce qu'il garde des feuilles et des signatures, dans un ordre qui se compare.
export const toutDe = async (nom) => JSON.stringify([[...(await feuillesDe(nom))].map(([cle, { journal, porte, preuves }]) => [cle, journal, porte, preuves]).sort(), [...(await gardesDe(nom, 'preuves'))].sort()]);
