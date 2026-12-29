// Réunir ce que deux appareils savent d'une classe (src/unir.ts). Des classes tirées au hasard, dont les
// pièces se croisent souvent, et ce qui reste vrai pour toutes : les deux appareils arrivent à la même
// chose, quel que soit l'ordre, et rien ne se perd. Un numéro de tirage se rejoue : `npm run unir 42`.

import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { TEL, conclure, lancerLeNavigateur, ouvrirUnAppareil, serveur, verifier } from './banc.mjs';

const TIRAGES = 1500;
const seul = Number(process.argv[2]) || undefined;
const { outputFiles } = await esbuild.build({
  stdin: { contents: "export * from './unir'; export { chargerCoeur } from './coeur';", resolveDir: fileURLToPath(new URL('../src', import.meta.url)), loader: 'ts' },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'essai',
  target: 'es2022',
});

/// Dans la page : tire des classes, et rend ce qui n'est pas vrai.
async function essayer({ tirages, seul }) {
  const { unirLesClasses, aPartager, canon, chargerCoeur } = essai;
  const coeur = await chargerCoeur('entier');
  const [awa, julien, lea, yanis] = [0, 1, 2, 3].map(() => new coeur.Appareil());
  const code = coeur.nouveau_code_de_classe().replace(/\s/g, '').toLowerCase();
  const fil = coeur.nouveau_secret_du_fil();
  const T = 1_800_000_000_000;
  const ligne = (a, prenom, role = 'formateur') => [prenom, 'Essai', role, a.cle(), a.boite()].join('\t');
  const porte = (chef, qui, quand) => coeur.signer_porte(code, 'BTS SIO 2', 'Centre Exemple', '9:00-12:30', '13:30-17:00', [], qui.join('\n'), chef, quand);
  const [A, J] = [ligne(awa, 'Awa'), ligne(julien, 'Julien')];
  const passation = awa.passer_la_main(code, julien.cle(), T + 20);
  // La vie d'une porte : seule, avec un adjoint, puis passée à lui.
  const portes = [
    { porte: porte(awa, [A], T) },
    { porte: porte(awa, [A, J], T + 10) },
    { porte: porte(awa, [A, J], T + 10), passations: [passation] },
    { porte: porte(julien, [J, A], T + 30), passations: [passation] },
  ];
  const demandes = [
    [lea, 'Léa', 1],
    [lea, 'Léa', 2],
    [yanis, 'Yanis', 3],
  ].map(([a, prenom, n]) => a.demander_entree(code, prenom, 'Essai', T + n));
  const acceptations = [
    [awa, 0, 11],
    [awa, 1, 12],
    [julien, 0, 13],
    [awa, 2, 14],
  ].map(([par, n, quand]) => par.accepter(code, demandes[n], T + quand));
  const noms = [
    [lea, 'Léa-Marie', 40],
    [lea, 'Lia', 41],
    [awa, 'Awa-Rose', 42],
  ].map(([a, prenom, n]) => a.corriger_son_nom(code, prenom, 'Essai', T + n));
  /// Deux annonces, chacune avec sa version d'avant : l'app ne garde que la dernière qu'elle connaît.
  const annonces = [0, 1].map((n) => {
    const id = coeur.nouvel_identifiant();
    return [awa.publier_annonce(fil, id, T + n, `Annonce ${n}`, T + n, T + n), n ? awa.publier_annonce(fil, id, T + n, 'Changée', T + n + 50, T + n + 50) : awa.retirer_annonce(fil, id, awa.cle(), T + n, T + n + 50)];
  });

  let etat;
  // mulberry32 : le même numéro donne le même tirage.
  const hasard = () => {
    etat = (etat + 0x6d2b79f5) | 0;
    let t = Math.imul(etat ^ (etat >>> 15), 1 | etat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const un = (liste) => liste[Math.floor(hasard() * liste.length)];
  const peutEtre = (faire) => (hasard() < 0.6 ? faire() : undefined);
  const quelques = (liste) => peutEtre(() => liste.filter(() => hasard() < 0.6));
  const quand = () => 1 + Math.floor(hasard() * 4); // Souvent la même heure.
  const [IDS, GENS] = [['a', 'b', 'c'], ['x', 'y']];
  const parmi = (noms, faire) => peutEtre(() => noms.filter(() => hasard() < 0.6).map(faire));
  const chacun = (faire) => peutEtre(() => Object.fromEntries(GENS.filter(() => hasard() < 0.6).map((g) => [g, faire(g)])));
  const relance = () => ({ par: un(GENS), quand: quand() });
  const signe = () => {
    const [q, v] = [quand(), un(['1', '2'])];
    return { texte: `signé ${q} ${v}`, quand: q, parties: chacun(quand) ?? {}, recues: chacun(quand), publie: peutEtre(quand), recu: peutEtre(() => un(['r1', 'r2'])), contreseing: peutEtre(() => un(['c1', 'c2'])) };
  };
  const rendu = () => {
    const q = quand();
    return { quand: q, mot: `mot ${q}`, partie: quand(), rendu: peutEtre(quand), arrive: peutEtre(() => true) };
  };
  const jours = ['2026-12-01', '2026-12-02'].flatMap((date) => ['matin', 'apres-midi'].map((demi) => ({ date, demi })));
  const envoi = (id) => ({ id, titre: `Titre ${id}`, texte: `texte ${id}`, retrait: peutEtre(() => `retrait ${id}`), arrive: peutEtre(() => true) });
  const personnel = (id) => (id === 'c' ? un([['x'], ['y'], ['x', 'y']]) : undefined);
  const periodes = ['2026-11-30', '2026-12-14'];

  const appels = () => parmi(jours, (c) => ({ ...c, seance: `${c.date} ${c.demi}`, etat: un(['ouvert', 'clos']), quand: quand(), par: un(GENS) }))?.sort((x, y) => y.quand - x.quand);

  const enCommun = () => ({
    code,
    secrets: 'secrets',
    prochain: peutEtre(() => ({ ...un(jours), quand: quand() })),
    annoncesDeLaClasse: peutEtre(() => annonces.map(un).filter(() => hasard() < 0.6)),
    messages: parmi([1, 2, 3], (n) => ({ de: un(GENS), pour: 'moi', quand: n, arrivee: n, texte: `message ${n}`, nouveau: peutEtre(() => true) })),
    documents: parmi(IDS, (id) => ({
      ...envoi(id),
      publie: peutEtre(quand),
      aSigner: true,
      lu: peutEtre(() => true),
      signature: peutEtre(signe),
      relance: peutEtre(relance),
      pour: personnel(id),
      signatures: chacun(() => ({ quand: quand(), rendu: quand(), contresignee: peutEtre(relance) })),
      relances: peutEtre(() => [relance()]),
      redit: peutEtre(quand),
    })),
    demandesSuivies: parmi(IDS, (id) => ({
      ...envoi(id),
      reponse: peutEtre(signe),
      relance: peutEtre(relance),
      redemande: peutEtre(() => ({ ...relance(), mot: un(['floue', 'coupée']) })),
      pour: personnel(id),
      reponses: chacun(rendu),
      relances: peutEtre(() => [relance()]),
      redemandes: peutEtre(() => [{ ...relance(), cle: 'x', mot: un(['floue', 'coupée']) }]),
    })),
    supports: parmi(IDS, (id) => ({ ...envoi(id), publie: peutEtre(quand) })),
    justifications: parmi(jours, (c) => ({ ...c, cle: un(GENS), seance: 's', motif: un(['transport', 'autre']), quand: quand(), parti: peutEtre(quand), recu: peutEtre(() => true), arrive: peutEtre(() => true) })),
    prochainEnAttente: peutEtre(() => ({ ...un(jours), part: quand() })),
    portePubliee: peutEtre(quand),
  });
  const chezUnApprenant = () => {
    const admis = hasard() < 0.7;
    return {
      ...enCommun(),
      role: 'apprenant',
      ...un(portes),
      ...(admis ? { fil, acceptation: un(acceptations.slice(0, 3)) } : { demande: un(demandes.slice(0, 2)), annoncesDeLaClasse: undefined }),
      noms: quelques([noms[2]]),
      nom: peutEtre(() => un(noms.slice(0, 2))),
      presences: parmi(jours, (c) => {
        const [signee, recu] = [quand(), peutEtre(relance)];
        const refus = recu ? undefined : peutEtre(() => [{ de: un(GENS), raison: un(['code-perime', 'code-faux']) }]);
        return { ...c, seance: `${c.date} ${c.demi}`, presence: `présence ${signee}`, signee, recu, refus };
      }),
      annoncesAppel: appels(),
      corrections: parmi(jours, (c) => ({ ...c, present: hasard() < 0.5, par: un(GENS), quand: quand() })),
      maRecherche: peutEtre(() => ({ points: parmi(periodes, (periode) => ({ periode, ...signe() })) ?? [], relance: peutEtre(relance) })),
      tuteur: peutEtre(() => ({ suit: hasard() < 0.5, quand: quand() })),
    };
  };
  const chezUnResponsable = () => {
    const saPorte = un(portes);
    // Personne ne garde une acceptation de Julien avant de le savoir responsable.
    const connues = acceptations.filter((_, n) => n !== 2 || saPorte !== portes[0]);
    return {
      ...enCommun(),
      role: 'adjoint',
      ...saPorte,
      fil,
      membres: quelques(connues),
      demandes: quelques(demandes),
      dehors: quelques([yanis.cle()]),
      cours: quelques(['2026-12-01 matin', '2026-12-02 matin']),
      noms: quelques(noms),
      mailDuCentre: peutEtre(() => ({ mail: un(['a@centre-exemple.fr', 'b@centre-exemple.fr']), quand: quand() })),
      tuteurs: parmi(GENS, (cle) => ({ cle, quand: quand(), mail: un(['m', 'n']) })),
      invitations: parmi(IDS, (jeton) => ({ jeton, role: un(['formateur', 'centre']), quand: quand() })),
      candidats: parmi(IDS, (jeton) => ({ jeton, role: 'formateur', demande: demandes[2] })),
      annoncesAppel: appels(),
      feuilles: parmi(jours, (c) => {
        const [par, longueur] = [un(GENS), quand()];
        return { ...c, par, longueur, empreinte: `e${longueur}`, presents: {}, absents: [], deposee: peutEtre(quand), entiere: peutEtre(() => true) };
      }),
      suites: parmi(jours, (c) => ({ ...c, quoi: un(['relance', 'message']), cle: un(GENS), ...relance(), annulee: peutEtre(() => true) })),
      mailsPrepares: parmi(jours, (c) => ({ ...c, cle: un(GENS), ...relance() })),
      recherches: peutEtre(() => ({ points: chacun(() => parmi(periodes, (periode) => ({ periode, ...rendu() })) ?? []) ?? {}, relances: chacun(relance) ?? {} })),
      identites: parmi(GENS, (cle) => ({ cle, prenom: un(['Léa', 'Lia']), ...relance() })),
      reprises: chacun(quand),
      exports: { reste: [], quand: 1 },
      auRegistre: [{ feuille: 'f', quand: quand() }],
    };
  };

  // Le rang d'une liste ne compte pas, sauf où l'app s'en sert. Une liste vide ne dit rien de plus que pas de liste.
  const vide = (x) => x === undefined || (typeof x === 'object' && !Object.keys(x).length);
  const enOrdre = (x) => {
    if (Array.isArray(x)) return x.map(enOrdre).sort((a, b) => (canon(a) < canon(b) ? -1 : 1));
    return x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enOrdre(v)]).filter(([, v]) => !vide(v))) : x;
  };
  const dit = (c) => canon(enOrdre(aPartager(c)));
  /// Où deux classes diffèrent.
  const ecart = (a, b) => Object.keys({ ...a, ...b }).filter((k) => canon(enOrdre(aPartager({ [k]: a[k] }))) !== canon(enOrdre(aPartager({ [k]: b[k] }))));
  const range = (liste, avant) => (liste ?? []).every((x, n) => !n || avant(liste[n - 1], x));
  const noms_ = { messages: (m) => `${m.de} ${m.quand}`, documents: (d) => d.id, demandesSuivies: (d) => d.id, supports: (s) => s.id, presences: (p) => p.seance, feuilles: (f) => `${f.date} ${f.demi} ${f.par}` };

  const faux = [];
  const [premier, dernier] = seul ? [seul, seul] : [1, tirages];
  for (let n = premier; n <= dernier; n++) {
    etat = n;
    const eleve = n % 2 === 0;
    const ctx = { coeur, moi: eleve ? lea : awa };
    const tirer = eleve ? chezUnApprenant : chezUnResponsable;
    const [a, b, c] = [tirer(), tirer(), tirer()];
    const avant = canon([a, b, c]);
    const unir = (x, y) => unirLesClasses(ctx, x, aPartager(y));
    const [ab, ba] = [unir(a, b), unir(b, a)];
    const vrai = (condition, quoi) => condition || faux.push(`tirage ${n}, ${eleve ? 'un apprenant' : 'un responsable'} : ${quoi}`);
    vrai(dit(ab) === dit(ba), `les deux appareils ne savent pas la même chose (${ecart(ab, ba)})`);
    const [parLaGauche, parLaDroite] = [unir(ab, c), unir(a, unir(b, c))];
    vrai(dit(parLaGauche) === dit(parLaDroite), `à trois, l'ordre change ce qu'ils savent (${ecart(parLaGauche, parLaDroite)})`);
    vrai(dit(unir(ab, b)) === dit(ab), `entendre deux fois la même chose la change (${ecart(unir(ab, b), ab)})`);
    vrai(dit(unir(ab, { messages: b.messages, documents: b.documents })) === dit(ab), 'une partie déjà connue change la classe');
    for (const [champ, nom] of Object.entries(noms_)) {
      const la = new Set((ab[champ] ?? []).map(nom));
      vrai([...(a[champ] ?? []), ...(b[champ] ?? [])].every((x) => la.has(nom(x))), `${champ} : quelque chose s'est perdu`);
      vrai(la.size === (ab[champ] ?? []).length, `${champ} : quelque chose est en double`);
    }
    vrai(canon(ab.prochainEnAttente) === canon(a.prochainEnAttente) && ab.portePubliee === a.portePubliee && canon(ab.auRegistre) === canon(a.auRegistre), 'ce qui ne regarde que cet appareil a changé');
    vrai((ab.documents ?? []).every((d) => d.arrive === a.documents?.find((x) => x.id === d.id)?.arrive), 'un fichier passe pour arrivé ici');
    vrai((ab.feuilles ?? []).every((f) => !f.entiere || a.feuilles?.some((x) => x.entiere && x.par === f.par && x.longueur === f.longueur)), 'une feuille passe pour entière ici');
    vrai(!ab.fil || !ab.demande, 'une personne admise attend encore');
    vrai(range(ab.annoncesAppel, (x, y) => x.quand >= y.quand), 'les appels ne sont plus rangés');
    vrai(range(ab.maRecherche?.points, (x, y) => x.periode < y.periode), 'les points ne sont plus rangés');
    if (!eleve) vrai(ab.role === ([a, b].some((x) => x.passations) ? 'adjoint' : 'chef'), 'le rôle ne suit pas la passation');
    vrai(canon([a, b, c]) === avant, 'la classe de départ a changé en place');
  }

  // Ce qui gagne, quand les deux appareils ne savent pas la même chose.
  const eleve = { code, secrets: 'secrets', role: 'apprenant', ...portes[1], fil, acceptation: acceptations[0] };
  const responsable = { ...eleve, role: 'adjoint', acceptation: undefined };
  const reunis = (classe, champ, x, y) => {
    const ctx = { coeur, moi: classe === eleve ? lea : awa };
    const [a, b] = [{ ...classe, [champ]: x }, { ...classe, [champ]: y }];
    const [ab, ba] = [unirLesClasses(ctx, a, aPartager(b)), unirLesClasses(ctx, b, aPartager(a))];
    return canon(ab[champ]) === canon(ba[champ]) ? ab[champ] : 'pas la même chose des deux côtés';
  };
  const message = { de: 'x', pour: 'moi', quand: 1, arrivee: 1, texte: 'Bonjour' };
  const signature = (quand, partie) => ({ texte: `signé ${quand}`, quand, parties: { x: partie } });
  const document = (signature, plus = {}) => [{ id: 'a', titre: 'a', texte: 'a', aSigner: true, signature, ...plus }];
  const presence = (signee, plus) => [{ ...jours[0], seance: 's', presence: `présence ${signee}`, signee, ...plus }];
  const feuille = (longueur, plus) => [{ ...jours[0], par: 'x', longueur, ...plus }];
  const unDe = (liste) => liste?.[0] ?? {};
  const regles = {
    'un message lu sur un appareil est lu': !unDe(reunis(eleve, 'messages', [{ ...message, nouveau: true }], [{ ...message, nouveau: false }])).nouveau,
    'un message lu nulle part reste nouveau': unDe(reunis(eleve, 'messages', [{ ...message, nouveau: true }], [{ ...message, nouveau: true }])).nouveau === true,
    'de deux signatures, la première compte': unDe(reunis(eleve, 'documents', document(signature(2, 2)), document(signature(1, 1)))).signature?.quand === 1,
    'de deux réponses, la dernière compte': unDe(reunis(eleve, 'demandesSuivies', [{ id: 'a', reponse: signature(2, 2) }], [{ id: 'a', reponse: signature(1, 1) }])).reponse?.quand === 2,
    'un envoi parti d’un appareil est parti': unDe(reunis(eleve, 'documents', document(signature(1, 1)), document(signature(1, 5)))).signature?.parties.x === 5,
    'un document lu sur un appareil est lu': unDe(reunis(eleve, 'documents', document(undefined), document(undefined, { lu: true }))).lu === true,
    'un document retiré est retiré': unDe(reunis(eleve, 'documents', document(undefined), document(undefined, { retrait: 'r' }))).retrait === 'r',
    'la présence reçue compte': unDe(reunis(eleve, 'presences', presence(1, { recu: { quand: 1, par: 'x' } }), presence(2, {}))).signee === 1,
    'une présence reçue n’est plus refusée': !unDe(reunis(eleve, 'presences', presence(1, { recu: { quand: 1, par: 'x' } }), presence(1, { refus: [{ de: 'y', raison: 'code-faux' }] }))).refus,
    'la feuille la plus longue compte': unDe(reunis(responsable, 'feuilles', feuille(5, {}), feuille(9, {}))).longueur === 9,
    'une feuille datée au registre le reste': unDe(reunis(responsable, 'feuilles', feuille(5, {}), feuille(5, { deposee: 3 }))).deposee === 3,
    'le premier mail préparé compte': unDe(reunis(responsable, 'mailsPrepares', [{ ...jours[0], cle: 'x', par: 'x', quand: 2 }], [{ ...jours[0], cle: 'x', par: 'y', quand: 1 }])).quand === 1,
    'le dernier état d’un appel compte': unDe(reunis(eleve, 'annoncesAppel', [{ seance: 's', par: 'x', etat: 'ouvert', quand: 1 }], [{ seance: 's', par: 'x', etat: 'clos', quand: 2 }])).etat === 'clos',
    'la dernière identité vérifiée compte': unDe(reunis(responsable, 'identites', [{ cle: 'x', prenom: 'Léa', quand: 1 }], [{ cle: 'x', prenom: 'Lia', quand: 2 }])).prenom === 'Lia',
    'la première acceptation compte': reunis(eleve, 'acceptation', acceptations[1], acceptations[0]) === acceptations[0],
    'le dernier nom corrigé compte': reunis(eleve, 'nom', noms[0], noms[1]) === noms[1],
    'un nouveau champ passe tel quel': canon(reunis(eleve, 'plusTard', undefined, { x: 1 })) === canon({ x: 1 }),
    'une classe où l’on est admis n’attend plus': !unirLesClasses({ coeur, moi: lea }, { ...eleve, fil: undefined, demande: demandes[0] }, aPartager(eleve)).demande,
    'un adjoint nommé entre-temps n’est plus candidat': !unirLesClasses({ coeur, moi: awa }, { ...responsable, candidats: [{ jeton: 'j', role: 'formateur', demande: julien.demander_entree(code, 'Julien', 'Essai', T) }] }, { ...portes[1] }).candidats.length,
    'ce qui attend ici, et les fichiers d’ici, ne sortent pas': (() => {
      const dit = aPartager({ ...eleve, annonceEnAttente: { part: 1 }, aConfier: [{ fichier: 'f', arrivee: 1 }], documents: document(undefined, { arrive: true }), feuilles: feuille(5, { entiere: true }) });
      return !('annonceEnAttente' in dit) && !('aConfier' in dit) && !('arrive' in dit.documents[0]) && !('entiere' in dit.feuilles[0]) && dit.documents[0].id === 'a';
    })(),
  };
  return { faux, combien: dernier - premier + 1, regles };
}

const navigateur = await lancerLeNavigateur();
try {
  const page = await ouvrirUnAppareil(navigateur, 'lea', TEL, { quand: new Date('2026-12-28T09:00:00+01:00'), url: '/vide', liste: { principaux: [], secours: [] }, attendues: /404/ });
  await page.addScriptTag({ content: outputFiles[0].text });
  const { faux, combien, regles } = await page.evaluate(essayer, { tirages: TIRAGES, seul });
  for (const [quoi, vrai] of Object.entries(regles)) verifier(vrai, quoi);
  verifier(!faux.length, `${combien} tirages : deux appareils arrivent à la même classe, sans rien perdre`);
  for (const f of faux.slice(0, 12)) console.log(`  ${f}`);
  if (faux.length) console.log(`  ${faux.length} en tout`);
} finally {
  await navigateur.close();
  serveur.close();
}
conclure();
