// L'appareil d'un responsable, dans une classe : les demandes d'entrée, l'appel, et tout ce qui s'y envoie.
// Sa caméra lit le QR d'un apprenant sans réseau.
// Le chef ou un adjoint : tous font l'appel. Seul le chef nomme les adjoints.

import { lesManques } from './a-completer';
import { type AMontrer, laSalle } from './a-la-salle';
import { garderLaJustification, leMotif, lireJustification } from './absences';
import { lAppelEnCours } from './appel-en-cours';
import { garderLAppel, lireUnAppel } from './appels';
import { couper, poser, viser } from './camera';
import type { Moment, Navigation, Suivi } from './classes';
import type { Appel } from './coeur';
import { lesFichiersAConfier } from './confier';
import { type ContexteEntier, faits, nomDe } from './contexte';
import { type Creneau, type Demi, arrivee, bornes, enJour, enTexte, lireCreneau, lundiDe, nomDeLaSemaine, ouvre, pareil, plusJours, proposerLeProchain, rang, suivant } from './creneaux';
import { estUnEnvoi, garderDeQuoiLire } from './documents';
import { lesDemandesEnvoyees } from './demandes-envoyees';
import { lesDocumentsEnvoyes } from './documents-envoyes';
import { ecransDeLaDocumentation } from './ecran-documentation';
import { ecransDuTableau } from './ecran-tableau';
import { ecransDesFeuilles } from './ecrans-feuilles';
import { ecransDuSuivi } from './ecrans-suivi';
import { verifierDesIdentites } from './ecran-identite';
import { aLOrdinateur, auChemin, dAilleurs, dessiner, enSalle, reprendre, yALaPlace } from './fenetres';
import { ceQueDisentLesFeuilles, huitSemainesAvant, sansVerifier } from './feuilles';
import { lesFeuillesCloses } from './feuilles-closes';
import { lEntretien } from './entretien';
import type { PourLesEnvois } from './envoyes';
import { type AnnonceGardee, type ClasseGardee, classes, ecrire, estRelie, garderClasse, plusieursAppareils } from './etat';
import { balayer, fichiersAttendus, lireLeFichier } from './fichiers';
import { leFilDeLaClasse } from './fil';
import { lesIdentites } from './identites';
import { type Erreurs, nomTape } from './entree';
import { type Lettre, boiteLue, ecouterLaPorte, ecouterLeFil, envoyer, envoyerPourUnMois, envoyerUnMessage, quiAttend, recevoir } from './lettres';
import { garderPourLongtemps } from './magasin';
import { de } from './mail';
import { type Correspondant, afficherConversation, avec, bullesHtml, dejaGarde, lignesDesNonLus, lireMessage, marquerLus, phraseDuMessage } from './messages';
import { type PourQui, afficherMoi, afficherNom, gestesDesAppareils, ligneDeLaPhrase, unSeRetire } from './moi';
import { quandDit } from './page-suivie';
import { type Page, charger, ouvrirLeLien, prendreLaDerniereVersion } from './pages';
import { lAutreAppareil, lesPaquets } from './paquets';
import { type EtatPartage, aDeQuoiRepondre, chefActuel, ecrireAuxResponsables, etatChange, fusionner, ouvrirLaLettre, selonLaPorte, unir } from './partage';
import { annoncerLeProchain, copieVue, lienDAdjoint, lienDeLaClasse, nouveauJeton, publierPorte } from './publier';
import { lesRecherches } from './recherches';
import { type DansLaPorte, lesReglages } from './reglages';
import { nomCorrige, nomsAJour, nomsDesResponsables, suivreLaClasse } from './responsables';
import { laRestitution } from './restitution';
import { dixHtml } from './semaine';
import { type SesPresences, combienDAbsences, sesPresences } from './ses-presences';
import { lesSupports } from './supports';
import { enumerer, phrase } from './textes';
import { ecransDesTuteurs } from './ecrans-tuteurs';
import { type Apprenant, lesTuteurs } from './tuteurs';
import { enTrois, leQrDeLAppel } from './vue-salle';
import { type Gestes, aQuelMoment, afficher, codeAffiche, dateIso, demiJournee, esc, heure, heureCourte, horaire, horloge, ic, iconeDeLAppareil, jour, lAppareil, paves, sousLeDoigt } from './vue';

type Vue =
  | { ecran: 'cours' }
  | { ecran: 'inviter'; copie?: boolean; retour: Vue }
  | { ecran: 'salle'; quoi: AMontrer; retour: Vue }
  | { ecran: 'accepter'; dehors: Set<string> }
  | { ecran: 'membres' }
  | { ecran: 'fil' }
  | { ecran: 'suivi' }
  | { ecran: 'presences' }
  | { ecran: 'documentation' }
  | { ecran: 'nom'; cle: string }
  | { ecran: 'lire'; cle: string; erreur?: string; sansCamera?: boolean }
  | { ecran: 'prochain'; choix: Creneau }
  | { ecran: 'adjoint'; jeton: string; role: 'formateur' | 'centre'; montre: boolean; copie?: boolean; retour: Vue }
  | { ecran: 'passer'; vers: string }
  | { ecran: 'moi' }
  | { ecran: 'monNom'; prenom: string; nom: string; erreurs?: Erreurs }
  | { ecran: 'conversation'; cle: string; erreur?: string; retour: Vue | 'messages'; absence?: Creneau }
  | { ecran: 'page'; page: Page };

// La fenêtre « Classe » et ses onglets.
const ONGLETS = [
  ['fil', 'Fil'],
  ['suivi', 'Suivi'],
  ['presences', 'Présences'],
  ['documentation', 'Documentation'],
  ['membres', 'Membres'],
] as const;
type Onglet = (typeof ONGLETS)[number][0];
// Le centre ouvre une classe pour ses présences : elles passent devant.
const AU_CENTRE: Onglet[] = ['presences', 'suivi', 'fil', 'documentation', 'membres'];
const estUnOnglet = (v: Vue): v is Extract<Vue, { ecran: Onglet }> => ONGLETS.some(([id]) => id === v.ecran);
/// La touche d'un onglet, en simple bouton : à côté de l'entrée, celle du bas est à ce qui est dû.
const enBouton = (touche: string): string => touche.replace('class="touche', 'class="btn').replace(' ic-24', '');

const REJOINDRE: AMontrer = { quoi: 'rejoindre' };
const ANNULER_MS = 30_000;
// « Changer » propose les trois semaines qui viennent : une alternance tient dedans.
const JOURS_PROPOSES = 21;

/// La demi-journée que porte un geste.
const sonCreneau = (c: HTMLElement): Creneau => ({ date: c.dataset.date!, demi: c.dataset.demi as Demi });
const surUneAbsence = (c: Creneau): string =>
  `Tu n’étais pas en cours ${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(enJour(c.date))}, ${c.demi === 'matin' ? 'le matin' : 'l’après-midi'}. Justifie ton absence dans « Mes présences », ou dis-moi pourquoi.`;
/// « lundi 23, matin »
const leCours = (c: Creneau): string =>
  `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric' }).format(enJour(c.date))}, ${c.demi === 'matin' ? 'matin' : 'après-midi'}`;

// Le formateur lit le QR d'un autre : les phrases du cœur s'adressent à l'apprenant, celles-ci à lui.
const phraseDuQr = (code: string, formateur: string): string =>
  code === 'qr-inconnu'
    ? 'Ce QR n’est pas une présence. Vise celui de son téléphone.'
    : code === 'autre-seance'
      ? 'Cette présence est celle d’un autre appel.'
      : code === 'membre-inconnu'
        ? 'Cette présence est celle de quelqu’un qui n’est pas dans la classe.'
        : phrase(code, formateur);
const UN_JOUR_MS = 24 * 3600 * 1000;
const SEPT_JOURS_MS = 7 * UN_JOUR_MS;
// Une lettre entre responsables quitte les relais au bout de sept jours : au-delà de six, elle se redit.
const SIX_JOURS_MS = 6 * UN_JOUR_MS;
const TRENTE_JOURS_MS = 30 * UN_JOUR_MS;
const enLigne = (r: { prenom: string; nom: string; role: string; cle: string; boite: string }) => [r.prenom, r.nom, r.role, r.cle, r.boite].join('\t');
const POUR_LA_CLASSE: PourQui = {
  voit: 'le nom que voit la classe',
  part: 'part à la classe',
  verront: 'Toute la classe verra ton nouveau nom. Les autres responsables verront l’ancien à côté.',
  place: 'garde ta phrase de secours',
};

/// Un calcul qui ne se refait que si ce dont il dépend a changé.
function retenir<T>(selon: () => unknown[], faire: () => T): () => T {
  let vu: unknown[] | undefined;
  let valeur: T;
  return () => {
    const la = selon();
    if (!vu || la.some((x, n) => x !== vu![n])) valeur = faire();
    vu = la;
    return valeur;
  };
}

export function formateur(ctx: ContexteEntier, code: string, nav: Navigation): Suivi {
  const { coeur, relais, moi } = ctx;
  let classe = classes().find((c) => c.code === code)!;
  let porte = coeur.lire_porte(classe.code, classe.porte);
  const responsables = () => porte.responsables.map((r) => r.cle);
  // Le nom d'une personne, corrigé si elle l'a fait : celui d'un apprenant, ou d'un responsable.
  const nomActuel = (p: { cle: string; prenom: string; nom: string }) => nomCorrige(ctx, classe.code, classe.noms, p);
  const maLigne = () => porte.responsables.find((r) => r.cle === moi.cle()) ?? porte.responsables[0];
  const nomFormateur = () => nomDe(nomActuel(maLigne()));
  let vue: Vue = { ecran: 'cours' };
  let demandeLaDerniere = false;
  const enCours = lAppelEnCours({
    ctx,
    classe: () => classe,
    porte: () => porte,
    inscrits: () =>
      membres()
        .map((m) => {
          const { prenom, nom } = nomActuel(m);
          return [prenom, nom, m.cle, m.boite].join('\t');
        })
        .join('\n'),
    boite: (cle) => membres().find((m) => m.cle === cle)?.boite,
    monNom: nomFormateur,
    feuilles: () => classe.feuilles ?? [],
    partager: (a) => feuilles.partager(a),
    // Sa présence arrive pendant qu'on ouvre ses gestes : ils changeraient sous le doigt.
    aSigne: (cle) => {
      if (vue.ecran === 'nom' && vue.cle === cle) quitter({ ecran: 'cours' });
    },
    aChange: (rouvert) => {
      // Le prochain cours proposé à la clôture ne part plus, comme quand on l'annule ici.
      if (rouvert && classe.prochainEnAttente) noter({ ...classe, prochainEnAttente: undefined });
      nav.change();
      nav.aChange();
      if (seVoit('cours', 'nom', 'lire')) rendre();
    },
    prendreLaSuite: (a) => proposerALaCloture(a),
    neSeLitPas: () => {
      if (!demandeLaDerniere) prendreLaDerniereVersion(() => nav.affichee() && vue.ecran === 'cours');
      demandeLaDerniere = true;
      if (seVoit('cours')) rendre();
    },
  });
  const { appel } = enCours;
  // Au bureau du centre, une classe n'a d'écran d'entrée que pendant l'appel : le reste du temps, elle
  // s'ouvre à ses onglets.
  const tientLAppel = () => !!appel() && !appel()!.definitive(Date.now());
  let faitLAppel = tientLAppel();
  const tientLeCours = () => faitLAppel || !nav.auBureau();
  // Avec plusieurs fenêtres, la classe reste ouverte à côté de l'entrée, à cet onglet, tant qu'on n'ouvre
  // pas autre chose.
  let onglet: Onglet | undefined;
  const auRepos = (): Onglet => onglet ?? (!nav.auBureau() ? 'suivi' : membres().length ? 'presences' : 'membres');
  const resteOuverte = () => yALaPlace('entree') || !tientLeCours();
  const aCote = () => yALaPlace('cote') || yALaPlace('entree');
  const seVoit = (...ecrans: Vue['ecran'][]): boolean =>
    ecrans.includes(vue.ecran) ||
    ((yALaPlace('entree') || !!salle.enGrand()) && ecrans.includes('cours')) ||
    (resteOuverte() && vue.ecran === 'cours' && ecrans.includes(auRepos()));
  // Le geste vient d'une ligne du bureau : ce qu'il ouvre y revient, si « À compléter » n'est pas à côté.
  let duBureau: { revient: boolean } | undefined;
  // Le mail qu'on vient de copier depuis l'entrée, les messages qu'on n'a pas fini d'écrire, et ce qu'on
  // tapait dans la fenêtre de droite quand l'entrée en a ouvert une autre à sa place.
  let copie: string | undefined;
  const brouillons = new Map<string, string>();
  const aReprendre: Vue[] = [];
  let arrete = false;
  const arrets: (() => void)[] = [];
  let messages = classe.messages ?? [];
  let justifications = classe.justifications ?? [];
  // Ce qui ne regarde que cet appareil, sans lettre aux autres responsables.
  const noter = (nouvelle: ClasseGardee) => {
    if (arrete) return; // Un envoi fini après coup n'écrase pas la classe reprise par un autre suivi.
    classe = nouvelle;
    garderClasse(classe);
    nav.change();
  };
  // Ce que dit une feuille s'efface à l'ouverture au bout de huit semaines, même sans nouvelle feuille
  // (règle 9), et avec elle ce que les responsables ont fait de ses absences.
  const recentes = <T extends Creneau>(liste?: T[]) => liste?.filter((x) => x.date >= huitSemainesAvant());
  const [feuillesRecentes, mailsPrepares, suites] = [recentes(classe.feuilles), recentes(classe.mailsPrepares), recentes(classe.suites)];
  if ([feuillesRecentes, mailsPrepares, suites].some((x, n) => x?.length !== [classe.feuilles, classe.mailsPrepares, classe.suites][n]?.length)) {
    noter({ ...classe, feuilles: feuillesRecentes, mailsPrepares, suites });
  }

  // Relire une acceptation vérifie sa signature : pour une classe entière, 50 ms sur un ordinateur.
  const membres = retenir(
    () => [classe.membres, classe.porte],
    () => (classe.membres ?? []).map((a) => coeur.lire_acceptation(classe.code, a, responsables())),
  );
  const acceptationDe = (cle: string): string => classe.membres![membres().findIndex((m) => m.cle === cle)];
  const demandes = () => (classe.demandes ?? []).map((d) => coeur.lire_demande(classe.code, d));
  // Ceux à qui écrire dans la classe : les autres responsables, puis les apprenants acceptés.
  const correspondants = (): (Correspondant & { boite: string })[] => [
    ...porte.responsables.filter((r) => r.cle !== moi.cle()).map((r) => ({ code: classe.code, classe: porte.nom, cle: r.cle, boite: r.boite, nom: nomDe(nomActuel(r)), role: r.role })),
    ...membres().map((m) => ({ code: classe.code, classe: porte.nom, cle: m.cle, boite: m.boite, nom: nomDe(nomActuel(m)) })),
  ];
  const nomDeLaCle = (cle: string) => correspondants().find((c) => c.cle === cle)?.nom ?? 'Quelqu’un';
  const autresResponsables = () => porte.responsables.filter((r) => r.cle !== moi.cle()).map((r) => nomDe(nomActuel(r)));
  const lien = () => lienDeLaClasse(coeur, classe.code, porte.responsables[0].cle);

  const apprenants = retenir(
    () => [membres(), classe.noms],
    (): Apprenant[] => membres().map((m) => ({ cle: m.cle, boite: m.boite, ...nomActuel(m), entree: dateIso(m.quand) })),
  );

  const estChef = () => chefActuel(ctx, classe) === moi.cle();
  const candidats = () => (classe.candidats ?? []).map((c) => ({ ...c, qui: coeur.lire_demande(classe.code, c.demande) }));

  // Ce que les responsables partagent repart aux autres, par une lettre signée.
  const changer = (nouvelle: ClasseGardee, diffuser = true) => {
    const change = etatChange(classe, nouvelle);
    const connus = responsables();
    porte = coeur.lire_porte(nouvelle.code, nouvelle.porte);
    const suite = selonLaPorte(ctx, nouvelle);
    noter(change ? { ...suite, partageLe: diffuser ? Date.now() : undefined } : suite);
    if (diffuser && change) ecrireAuxResponsables(ctx, classe);
    if (change) relireCeQuiAttend();
    if (!estChef() && porte.responsables.some((r) => r.role === 'centre' && !connus.includes(r.cle))) documents.direCeuxDuCentre();
  };
  const relireCeQuiAttend = () =>
    queueMicrotask(() => {
      if (!arrete) for (const ce of [laPorte, leFil, laBoite]) ce.relire();
    });
  // Ce que chaque autre responsable savait à sa dernière lettre. Les relais redonnent celles de la
  // semaine à chaque ouverture : une fois toutes lues, une seule réponse part, si l'un d'eux en sait
  // moins, et si ce qu'on sait n'est pas déjà dans sa boîte.
  const derniersEtats = new Map<string, { quand: number; etat: EtatPartage }>();
  const repondreAuxResponsables = () => {
    if (!derniersEtats.size || !boiteLue(relais)) return;
    const enRetard = [...derniersEtats.values()].some(({ etat }) => aDeQuoiRepondre(classe, etat));
    derniersEtats.clear();
    if (enRetard && Date.now() - (classe.partageLe ?? 0) > SIX_JOURS_MS) toutRedire();
  };
  const toutRedire = () => {
    ecrireAuxResponsables(ctx, classe);
    for (const e of [...lesEnvois, identites]) e.direTout();
    noter({ ...classe, partageLe: Date.now() });
  };
  // Les appels que d'autres responsables tiennent aujourd'hui. En deux groupes, une absence ici est
  // peut-être une présence là-bas : elle attend l'autre feuille. Un appel se clôt parfois bien après le
  // cours, mais celui qu'on oublie ne retient rien au-delà du jour même.
  const autresAppels = () => (classe.annoncesAppel ?? []).filter((a) => a.date === dateIso(Date.now()));
  const sansSaFeuille = (a: Creneau & { par: string }) => !feuilles.toutes().some((f) => f.par === a.par && pareil(f, a));
  const feuillesAttendues = (c: Creneau) => autresAppels().filter((a) => pareil(a, c) && sansSaFeuille(a));
  /// L'appel d'ici peut démentir l'autre feuille, lui aussi, tant que la sienne n'est pas gardée.
  const leMienAttend = ({ date, demi }: Creneau) => {
    const a = appel();
    return a?.date() === date && a.demi() === demi && date === dateIso(Date.now()) && sansSaFeuille({ date, demi, par: moi.cle() });
  };
  const finDeLAttente = (c: Creneau) => (feuillesAttendues(c).length || leMienAttend(c) ? enJour(plusJours(c.date, 1)).getTime() : undefined);
  // Au-delà du jour, une annonce ne se garde que tant que sa feuille n'est pas là : le bureau la réclame.
  const lesAnnonces = () => (classe.annoncesAppel ?? []).filter(aGarder);
  const aGarder = (a: AnnonceGardee) => a.date === dateIso(Date.now()) || (a.date >= huitSemainesAvant() && sansSaFeuille(a));
  const noterUnAppel = (a: AnnonceGardee) => {
    if (a.par === moi.cle()) return restitution.unDesSiens(a);
    const ajour = aGarder(a) && garderLAppel(lesAnnonces(), a);
    if (!ajour) return;
    noter({ ...classe, annoncesAppel: ajour });
    if (seVoit('cours', 'conversation', 'page')) rendre();
  };
  const tuteurs = lesTuteurs({ ctx, classe: () => classe, porte: () => porte, apprenants, monNom: nomFormateur, finDeLAttente, noter, changer });
  const ecrans = ecransDesTuteurs({
    tuteurs,
    classe: () => porte.nom,
    mailDuCentre: () => classe.mailDuCentre?.mail || undefined,
    responsable: (cle) => (cle === moi.cle() ? undefined : nomDeLaCle(cle)),
    faits: () => faits(relais),
    vers: (page) => vers({ ecran: 'page', page }),
    redessiner: () => rendre(),
  });
  const feuilles = lesFeuillesCloses({
    ctx,
    classe: () => classe,
    porte: () => porte,
    noter,
    auxTuteurs: (cles) => ({ tuteursADire: tuteurs.aDire(cles) }),
    boite: (cle) => membres().find((m) => m.cle === cle)?.boite,
    corrigee: enCours.corrigee,
    arrete: () => arrete,
    aChange: async () => {
      if (seVoit('presences', 'page')) await presences.relire();
      if (seVoit('cours', 'conversation', 'presences', 'page')) rendre();
    },
  });
  const faitsDesPresences = (legende?: string) => faits(relais, classe.correctionsEnAttente?.length ? 'La correction part dans 30 secondes' : legende);
  const presences = ecransDesFeuilles({
    ctx,
    feuilles,
    classe: () => classe,
    nomDeLaClasse: () => porte.nom,
    apprenants,
    maintenant: () => creneauDuMoment(),
    justifiee: (cle, c) => justifications.some((j) => j.cle === cle && pareil(j, c)),
    tuteur: (cle) => !!tuteurs.de(cle),
    autresResponsables: () => autresResponsables(),
    retour: () => retour,
    faits: () => faitsDesPresences(),
    vers: (page) => vers({ ecran: 'page', page }),
    onglet: () => vers({ ecran: 'presences' }),
    redessiner: () => rendre(),
  });
  const fichiers = lesFichiersAConfier({ ctx, classe: () => classe, noter });
  const pourLesEnvois: PourLesEnvois = {
    ctx,
    classe: () => classe,
    porte: () => porte,
    apprenants,
    noter,
    arrete: () => arrete,
    fichiers,
    aChange: () => {
      void suivreLesFichiers();
      relireCeQuiAttend();
      if (seVoit('cours', 'suivi', 'documentation', 'conversation', 'page')) rendre();
    },
  };
  const documents = lesDocumentsEnvoyes(pourLesEnvois);
  // `demandes` sont celles d'entrer dans la classe. Celles-ci attendent une réponse de chacun.
  const demandesSuivies = lesDemandesEnvoyees(pourLesEnvois);
  const supports = lesSupports(pourLesEnvois);
  /// Par le nom que leur donnent les lettres entre responsables.
  const envois = { documents, demandes: demandesSuivies, supports };
  const lesEnvois = Object.values(envois);
  const identites = lesIdentites({ ctx, classe: () => classe, porte: () => porte, apprenants, noter });
  const recherches = lesRecherches(pourLesEnvois);
  const paquets = lesPaquets(feuilles, documents);
  /// Ce qu'un autre responsable sait de plus. Il n'a pas besoin de le réapprendre.
  const reunir = (completee: ClasseGardee) => {
    const tuteursDAvant = classe.tuteurs;
    if (etatChange(classe, completee)) changer(completee, false);
    tuteurs.finir(tuteursDAvant);
  };
  /// La classe, complétée par un autre appareil.
  const prendre = (completee: ClasseGardee) => {
    classe = completee;
    porte = coeur.lire_porte(classe.code, classe.porte);
    [messages, justifications] = [classe.messages ?? [], classe.justifications ?? []];
    annonces.relire();
    nav.change();
    nav.messagesChangent();
    void suivreLesFichiers();
    relireCeQuiAttend();
    redessiner();
  };
  const restitution = laRestitution({
    ctx,
    classe: () => classe,
    porte: () => porte,
    membres,
    paquets,
    envois,
    identites,
    reunir: (etat) => {
      reunir(unir(ctx, classe, etat));
      prendreLaMain();
    },
    noter,
    prendre: (completee) => {
      noter(completee);
      prendre(completee);
    },
    justifiee: (j) => feuilles.justifiee(j.cle, j),
    arrete: () => arrete,
    aChange: () => {
      if (seVoit('presences', 'membres', 'page')) rendre();
    },
  });
  const manques = lesManques({
    ctx,
    classe: () => classe,
    porte: () => porte,
    apprenants,
    responsable: nomDeLaCle,
    monAppel: () => {
      const a = appel();
      return a && !a.close() ? sansVerifier(a.journal()) : undefined;
    },
    sait: (cle) => ceQueSaitLaClasse(cle),
    entreprise: (cle, c) => ecrans.entreprise(cle, c, copie),
    documents,
    demandes: demandesSuivies,
    noter,
  });
  const annonces = leFilDeLaClasse({
    ctx,
    classe: () => classe,
    porte: () => porte,
    noter,
    fichiers,
    aChange: () => void suivreLesFichiers(),
    vers: (page) => vers({ ecran: 'page', page }),
    fil: () => vers({ ecran: 'fil' }),
    auteur: (cle) => {
      const r = porte.responsables.find((x) => x.cle === cle);
      return { nom: r ? nomDe(nomActuel(r)) : 'Un responsable', role: r?.role ?? '' };
    },
    redessiner: () => {
      if (seVoit('fil')) rendre();
    },
  });
  /// L'appel dont parle l'écran d'entrée : ouvert, ou clos pendant cette demi-journée.
  const deMaintenant = (a: Appel): boolean => pareil({ date: a.date(), demi: a.demi() as Demi }, creneauDuMoment());
  const appelDuCours = (): Appel | undefined => {
    const a = appel();
    return a && (!a.close() || deMaintenant(a)) ? a : undefined;
  };
  const salle = laSalle({
    ctx,
    code,
    classe: () => porte,
    enCours,
    appel: appelDuCours,
    deMaintenant,
    clore: () => toucheDeCloture(),
    annuler: () => annulerLaCloture(),
    prochain: () => {
      const prochain = classe.prochainEnAttente ?? classe.prochain;
      return prochain && leCours({ date: prochain.date, demi: prochain.demi as Demi });
    },
    lien,
    ont: () => membres().length + demandes().length,
    ensemble: (quoi) => suivi.ensemble(quoi),
    auBureau: nav.auBureau,
    affichee: nav.affichee,
    demande: () => (vue.ecran === 'salle' ? vue.quoi : undefined),
    montrerIci: (quoi) => {
      const retour = vue.ecran === 'salle' ? vue.retour : vue;
      if (!quoi) return vue.ecran === 'salle' ? vers(retour) : undefined;
      nav.venir();
      if (nav.affichee()) vers({ ecran: 'salle', quoi, retour });
    },
    redessiner: () => redessiner(),
  });
  const suivi = ecransDuSuivi({
    ctx,
    documents,
    demandes: demandesSuivies,
    classe: () => classe,
    nomDeLaClasse: () => porte.nom,
    apprenants,
    responsable: (cle) => (cle === moi.cle() ? undefined : nomDeLaCle(cle)),
    acceptation: (cle) => acceptationDe(cle),
    moi: () => nomActuel(maLigne()),
    arrivee: () => arrivee(porte, Date.now()),
    salle,
    ouEnEstChacun: () => tableaux.ligne(),
    faits: () => faits(relais),
    vers: (page) => vers({ ecran: 'page', page }),
    suivi: () => vers({ ecran: 'suivi' }),
    redessiner: () => rendre(),
  });
  const tableaux = ecransDuTableau({
    coeur,
    recherches,
    documents,
    demandes: demandesSuivies,
    nomDeLaClasse: () => porte.nom,
    apprenants,
    responsable: (cle) => (cle === moi.cle() ? undefined : nomDeLaCle(cle)),
    sait: (cle) => ceQueSaitLaClasse(cle),
    ecritDepuis: (cle, quand) => messages.some((m) => m.de === moi.cle() && m.pour === cle && m.quand > quand),
    saSemaine: (cle) => saSemaine(cle),
    changement: (cle) => changementDeTelephone(cle),
    sesPresences: (cle, retour) => presencesDe(cle, retour),
    ouvrirLEnvoi: (geste, id, retour) => suivi.ouvrir(geste, id, retour),
    ecrire: (cle) => vers({ ecran: 'conversation', cle, retour: vue }),
    faits: (texte) => faits(relais, texte),
    vers: (page) => vers({ ecran: 'page', page }),
    redessiner: () => rendre(),
  });
  const documentation = ecransDeLaDocumentation({
    ctx,
    supports,
    classe: () => classe,
    nomDeLaClasse: () => porte.nom,
    apprenants,
    responsable: (cle) => (cle === moi.cle() ? undefined : nomDeLaCle(cle)),
    arrivee: () => arrivee(porte, Date.now()),
    faits: () => faits(relais),
    vers: (page) => vers({ ecran: 'page', page }),
    onglet: () => vers({ ecran: 'documentation' }),
    redessiner: () => rendre(),
  });
  // Une nouvelle porte ou une passation date d'après la porte et la passation d'avant, même si
  // l'horloge de cet appareil retarde sur celle d'un autre responsable : sinon, elle ne compterait pas.
  const heureSuivante = () =>
    Math.max(Date.now(), porte.quand + 1, ...(classe.passations ?? []).map((t) => coeur.lire_passation(classe.code, t).quand + 1));
  const changerLaPorte = ({ qui = porte.responsables.map(enLigne), matin = porte.matin, apresMidi = porte.apres_midi, reglages = porte.reglages }: DansLaPorte, avec: Partial<ClasseGardee> = {}) => {
    const nouvelle = coeur.signer_porte(classe.code, porte.nom, porte.centre, matin, apresMidi, reglages, qui.join('\n'), moi, heureSuivante());
    publierPorte(coeur, relais, classe.code, nouvelle);
    changer({ ...classe, ...avec, porte: nouvelle, portePubliee: Date.now() });
  };
  // Le nouveau chef publie aussitôt une porte où il est en premier : l'ancien y reste, comme adjoint.
  const prendreLaMain = () => {
    if (!estChef() || porte.responsables[0].cle === moi.cle()) return;
    const moiDAbord = [...porte.responsables].sort((a, b) => Number(b.cle === moi.cle()) - Number(a.cle === moi.cle()));
    changerLaPorte({ qui: moiDAbord.map(enLigne) });
  };
  // Une porte ou une passation venue des relais : la porte suit le chef actuel. Le nom corrigé
  // d'un responsable voyage aussi par là.
  const laPorte = quiAttend((texte: string): boolean => {
    const suivie = suivreLaClasse(ctx, classe, texte);
    if (!suivie) return false;
    changer(suivie);
    prendreLaMain();
    redessiner();
    return true;
  });
  // Le prochain cours, dit à la classe sur le fil : c'est ainsi que les apprenants savent quand
  // revient l'appel, et que leur téléphone sait les jours sans cours. Il part à toute la classe et
  // remplace le précédent : il attend trente secondes, qu'on peut annuler (règle 6). Proposé à la
  // clôture, il part avec la feuille, quand la clôture ne s'annule plus.
  const finDeLaCloture = () => (appel()?.cloture_a() ?? 0) + ANNULER_MS;
  const preparerProchain = (c: Creneau) => {
    const part = Math.max(Date.now() + ANNULER_MS, finDeLaCloture());
    changer({ ...classe, prochainEnAttente: { ...c, part } });
  };
  const envoyerLeProchainALHeure = () => {
    const attente = classe.prochainEnAttente;
    if (!attente || Date.now() < attente.part || !classe.fil || !enCours.aJour()) return;
    const quand = Date.now();
    // Resté sur un appareil fermé, il ne remplace pas celui que la classe a reçu depuis.
    if (classe.prochain && classe.prochain.quand >= attente.part) return noter({ ...classe, prochainEnAttente: undefined });
    annoncerLeProchain(coeur, relais, classe.fil, moi.prochain_cours(classe.fil, attente.date, attente.demi, quand), attente.date);
    changer({ ...classe, prochain: { date: attente.date, demi: attente.demi, quand }, prochainEnAttente: undefined });
  };
  // Passer la main change le chef pour toute la classe, et seul le nouveau chef peut la rendre :
  // trente secondes pour annuler (règle 6), puis la passation signée part avec la porte.
  const passerLaMainALHeure = () => {
    const attente = classe.passationEnAttente;
    if (!attente || Date.now() < attente.part) return;
    if (!estChef()) return changer({ ...classe, passationEnAttente: undefined });
    const passation = moi.passer_la_main(classe.code, attente.vers, heureSuivante());
    publierPorte(coeur, relais, classe.code, passation);
    changer({ ...classe, passations: [...(classe.passations ?? []), passation], passationEnAttente: undefined });
  };
  // Le nom corrigé part trente secondes après, le temps d'annuler (règle 6). Il voyage avec la
  // porte, que toute la classe lit, et les autres responsables le reçoivent avec l'état partagé.
  const envoyerMonNomALHeure = () => {
    const attente = classe.nomEnAttente;
    if (!attente || Date.now() < attente.part) return;
    const correction = moi.corriger_son_nom(classe.code, attente.prenom, attente.nom, Date.now());
    publierPorte(coeur, relais, classe.code, correction);
    ecrire('moi', { prenom: attente.prenom, nom: attente.nom });
    changer({ ...classe, noms: nomsAJour(ctx, classe.code, [...(classe.noms ?? []), correction]), nomEnAttente: undefined });
  };
  const leFil = quiAttend((texte: string): boolean => {
    if (estUnEnvoi(texte)) return lesEnvois.some((e) => e.recevoirDuFil(texte));
    const a = lireUnAppel(coeur, classe.code, classe.fil!, texte, porte.responsables.map((r) => r.cle));
    if (!a) return annonces.recevoir(texte);
    noterUnAppel(a);
    return true;
  });
  const reglages = lesReglages({
    coeur,
    classe: () => classe,
    porte: () => porte,
    estChef,
    changer,
    changerLaPorte,
    dernierPoint: recherches.dernierPoint,
    inviterLeCentre: () => vers({ ecran: 'adjoint', jeton: nouveauJeton(), role: 'centre', montre: false, retour: vue }),
    vers: (page) => vers({ ecran: 'page', page }),
    retour: () => vers({ ecran: 'membres' }),
    faits: () => faits(relais),
    redessiner: () => rendre(),
  });

  // Un fichier arrive en morceaux, à côté de la justification ou du document qui porte sa clé. Celui
  // que plus rien ne cite, parce qu'on l'a retiré ou remplacé, s'efface d'ici.
  const attendus = fichiersAttendus(coeur, relais, async () => {
    await suivreLesFichiers();
    if (!arrete && vue.ecran === 'page') rendre();
  });
  const suivreLesFichiers = async () => {
    const gardes = await balayer(coeur);
    if (arrete) return;
    const la = (texte: string) => gardes.has(coeur.lire_fichier(texte).empreinte);
    const changees = justifications.filter((j) => j.justificatif && !!j.arrive !== la(j.justificatif));
    if (changees.length) {
      justifications = justifications.map((j) => (j.justificatif ? { ...j, arrive: la(j.justificatif) || undefined } : j));
      noter({ ...classe, justifications });
      if (vue.ecran === 'page') rendre();
    }
    // L'app le dit à l'apprenant, dont le téléphone efface alors sa copie.
    for (const { cle, justificatif } of changees) if (la(justificatif!)) direQuIlEstRecu(cle, justificatif!);
    for (const e of [...lesEnvois, recherches]) e.fichiersLa(la);
    // Passé trente jours, la justification elle-même a quitté les relais : rien ne viendra plus.
    const manquants = justifications.filter((j) => j.justificatif && !j.arrive && Date.now() - j.quand <= TRENTE_JOURS_MS);
    const joints = annonces.joints().filter((j) => !gardes.has(j.empreinte));
    attendus.suivre([...manquants.map((j) => j.justificatif!), ...[...lesEnvois, recherches].flatMap((e) => e.manquants()), ...joints.map((j) => j.texte)]);
  };
  const direQuIlEstRecu = (cle: string, texte: string) => {
    const boite = membres().find((m) => m.cle === cle)?.boite;
    const { etiquette, empreinte } = coeur.lire_fichier(texte);
    if (boite) envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'arrive', code: classe.code, etiquette, empreinte });
  };

  // Un message part tout de suite : il ne remplace rien, et la barre dit à qui il part (règle 1).
  const envoyerLeMessage = () => {
    if (vue.ecran !== 'conversation') return;
    const v = vue;
    const c = correspondants().find((x) => x.cle === v.cle);
    if (!c) return vers({ ecran: 'cours' });
    const texte = (brouillons.get(v.cle) ?? '').trim();
    const erreur = phraseDuMessage(texte);
    if (erreur) return vers({ ...v, erreur });
    const quand = Date.now();
    const arrive = arrivee(porte, quand);
    envoyerUnMessage(coeur, relais, c.boite, classe.code, moi.ecrire_message(classe.code, c.cle, undefined, texte, quand, arrive), arrive);
    messages = [...messages, { de: moi.cle(), pour: c.cle, quand, arrivee: arrive, texte }];
    noter({ ...classe, messages });
    brouillons.delete(v.cle);
    if (v.absence) manques.ecrit(v.cle, v.absence);
    vers({ ...v, erreur: undefined, absence: undefined });
  };

  const adjoints = () => {
    const chef = chefActuel(ctx, classe);
    return porte.responsables.filter((r) => r.cle !== chef);
  };

  const proposerALaCloture = (a: Appel) => {
    const ce: Creneau = { date: a.date(), demi: a.demi() as Demi };
    const cours = [...new Set([...(classe.cours ?? []), enTexte(ce)])].filter((t) => t >= huitSemainesAvant()).sort();
    classe = { ...classe, cours };
    preparerProchain(proposerLeProchain(cours.map(lireCreneau), ce));
  };

  const entretenir = lEntretien({
    ctx,
    classe: () => classe,
    arrete: () => arrete,
    aLaPorte: () => [classe.porte, ...(classe.passations ?? []), ...nomsDesResponsables(ctx, classe.code, classe.porte, classe.noms ?? [])],
    surLeFil: () => [annonces, ...lesEnvois].flatMap((e) => e.surLeFil()),
    leReste: async () => {
      for (const e of lesEnvois) await e.entretenir();
    },
  });
  if (!classe.portePubliee || Date.now() - classe.portePubliee > UN_JOUR_MS) {
    // Les lettres entre responsables quittent les relais au bout de sept jours. Après une plus longue
    // absence, cet appareil dit ce qu'il sait, et ceux qui en savent plus lui répondent.
    if (classe.portePubliee && Date.now() - classe.portePubliee > SEPT_JOURS_MS) toutRedire();
    changer({ ...classe, portePubliee: Date.now() });
  }

  const accepter = (dehors: Set<string>) => {
    const acceptees: string[] = [];
    for (const d of classe.demandes ?? []) {
      const m = coeur.lire_demande(classe.code, d);
      if (dehors.has(m.cle)) continue;
      const acceptation = moi.accepter(classe.code, d, Date.now());
      envoyer(coeur, relais, m.boite, { v: 1, t: 'admis', code: classe.code, porte: classe.porte, fil: classe.fil!, acceptation });
      acceptees.push(acceptation);
    }
    changer({ ...classe, membres: [...(classe.membres ?? []), ...acceptees], demandes: [], dehors: [...(classe.dehors ?? []), ...dehors] });
  };

  // Un apprenant a repris sa place avec sa phrase de secours. On le note, et on lui rend ce que sa copie n'avait
  // peut-être pas. Les relais redonnent la même lettre pendant un mois.
  const rendreSaPlace = ({ cle, quand }: { cle: string; quand: number }) => {
    const m = membres().find((x) => x.cle === cle)!;
    if (quand <= Math.max(m.quand, classe.reprises?.[cle] ?? 0)) return;
    noter({ ...classe, reprises: { ...classe.reprises, [cle]: quand } });
    envoyer(coeur, relais, m.boite, { v: 1, t: 'admis', code: classe.code, porte: classe.porte, fil: classe.fil!, acceptation: acceptationDe(cle) });
  };
  const changementDeTelephone = (cle: string): string => {
    const quand = classe.reprises?.[cle];
    return quand ? `a changé de téléphone le ${jour(Math.min(quand, Date.now()))}` : '';
  };

  // Une invitation d'adjoint se garde dès qu'elle est montrée ou envoyée, sept jours au plus. Son
  // rôle suit ce que le chef a coché.
  const garderInvitation = (v: Extract<Vue, { ecran: 'adjoint' }>) => {
    const encore = (classe.invitations ?? []).filter((i) => i.jeton !== v.jeton && Date.now() - i.quand < SEPT_JOURS_MS);
    changer({ ...classe, invitations: [...encore, { jeton: v.jeton, role: v.role, quand: Date.now() }] });
  };

  // Quitter un écran arrête ce qu'il tenait : ce qu'il montrait à la salle, la caméra, un document ouvert.
  const quitter = (pour: Vue) => {
    if (vue.ecran === 'inviter' && pour.ecran !== 'inviter') salle.quitter();
    if (vue.ecran === 'lire' && pour.ecran !== 'lire') couper();
    if (vue.ecran === 'page' && !(pour.ecran === 'page' && pour.page === vue.page)) {
      if (vue.page.aFinir && dAilleurs()) aReprendre.push(vue);
      else vue.page.fermer?.();
    }
    [vue, copie] = [pour, undefined];
  };
  const vers = (v: Vue) => {
    quitter(v);
    if (duBureau && (v.ecran === 'cours' || estUnOnglet(v))) {
      const { revient } = duBureau;
      duBureau = undefined;
      if (revient) return nav.leBureau();
    }
    nav.prendre(!!duBureau);
    rendre();
  };

  // La caméra lit cinq images par seconde : un QR refusé n'est refusé qu'une fois, sans renvoyer
  // de refus à l'apprenant à chaque image.
  let dernierQrRefuse = '';
  const lirePresence = (texte: string) => {
    if (vue.ecran !== 'lire' || texte === dernierQrRefuse) return;
    const erreur = enCours.lireSonQr(texte);
    if (!erreur) return vers({ ecran: 'cours' });
    dernierQrRefuse = texte;
    vers({ ...vue, erreur });
  };
  const ouvrirLaCamera = (cle: string) => {
    dernierQrRefuse = '';
    vers({ ecran: 'lire', cle });
    viser(coeur, lirePresence).then((ouverte) => {
      if (!ouverte && vue.ecran === 'lire') vers({ ...vue, sansCamera: true });
    });
  };

  /// « Ses présences », qui ramènent à `retour`. Rien si cet apprenant n'est plus de la classe.
  const presencesDe = (cle: string, retour: () => void): SesPresences | undefined => {
    const qui = membres().find((m) => m.cle === cle);
    if (!qui) return undefined;
    return sesPresences({
      qui: nomDe(nomActuel(qui)),
      entree: dateIso(qui.quand),
      sait: () => ceQueSaitLaClasse(cle),
      justifications: () => justifications.filter((j) => j.cle === cle),
      sorte: (texte) => coeur.lire_fichier(texte).sorte,
      lire: async (texte) => {
        const octets = await lireLeFichier(coeur.lire_fichier(texte).empreinte);
        if (!octets) await suivreLesFichiers();
        return octets;
      },
      tuteur: () => tuteurs.de(cle)?.mail,
      // Elles s'ouvrent seules, ou sur sa page : « Retour » ramène à l'écran d'où l'on part.
      ouvrirLeTuteur: () => {
        const depart = vue;
        vers({ ecran: 'page', page: ecrans.un(cle, () => vers(depart)) });
      },
      entreprise: (a, copie) => ecrans.entreprise(cle, a, copie, 'mail'),
      prevenir: ecrans.prevenir,
      copierLeMail: ecrans.copierLeMail,
      faits: () => faits(relais),
      redessiner: () => rendre(),
      retour,
    });
  };

  /// Ouvre une page à la place d'une conversation, où elle ramène.
  const depuisSaConversation = (pageDe: (cle: string, retour: () => void) => Page | undefined) => {
    const depart = vue;
    const page = depart.ecran === 'conversation' && pageDe(depart.cle, () => vers(depart));
    if (page) vers({ ecran: 'page', page });
  };

  const gestes = {
    lancer: () => {
      enCours.lancer();
      rendre();
    },
    recharger: () => location.reload(),
    voirLesNoms: () => {
      salle.choisir('noms');
      rendre();
    },
    voirLeQr: () => {
      salle.choisir('qr');
      rendre();
    },
    autreEcran: () => {
      const quoi = salle.enGrand();
      if (quoi) salle.autreEcran(quoi);
    },
    reduire: () => void salle.reduire(),
    inviter: () => vers({ ecran: 'inviter', retour: vue }),
    montrer: () => salle.montrer(REJOINDRE),
    envoyerLien: async () => {
      try {
        if (navigator.share) await navigator.share({ title: porte.nom, url: lien() });
        else await navigator.clipboard.writeText(lien());
        if (vue.ecran === 'inviter') vers({ ...vue, copie: !navigator.share });
      } catch {
        // Renoncer au partage ne change rien.
      }
    },
    accepter: () => vers({ ecran: 'accepter', dehors: new Set() }),
    cocher: (c: HTMLElement) => {
      if (vue.ecran !== 'accepter') return;
      const dehors = new Set(vue.dehors);
      if (dehors.has(c.dataset.cle!)) dehors.delete(c.dataset.cle!);
      else dehors.add(c.dataset.cle!);
      vers({ ecran: 'accepter', dehors });
    },
    valider: () => {
      if (vue.ecran !== 'accepter') return;
      accepter(vue.dehors);
      vers({ ecran: 'cours' });
    },
    // Le centre fait l'appel à la place d'un formateur : la classe retrouve son écran d'entrée.
    faireLAppel: () => {
      faitLAppel = true;
      vers({ ecran: 'cours' });
    },
    bureau: () => nav.leBureau(),
    relancerLaFeuille: (c: HTMLElement) => manques.relancer(c.dataset.cle!, sonCreneau(c)),
    sansFeuille: (c: HTMLElement) => manques.nePlusAttendre(c.dataset.cle!, sonCreneau(c)),
    annulerSansFeuille: (c: HTMLElement) => manques.attendreEncore(c.dataset.cle!, sonCreneau(c)),
    sonApprenant: (c: HTMLElement) => vers({ ecran: 'page', page: tableaux.apprenant(c.dataset.cle!, () => vers({ ecran: 'cours' }), false) }),
    // Sans tuteur, il n'y a pas d'entreprise à prévenir : on écrit à l'apprenant. Le texte est prêt, et se change.
    ecrireDUneAbsence: (c: HTMLElement) => {
      const [cle, absence] = [c.dataset.cle!, sonCreneau(c)];
      if (!brouillons.get(cle)) brouillons.set(cle, surUneAbsence(absence));
      vers({ ecran: 'conversation', cle, retour: { ecran: 'cours' }, absence });
    },
    classe: () => {
      if (yALaPlace('entree')) {
        aReprendre.length = 0;
        return vers({ ecran: 'cours' });
      }
      annonces.ouvrir();
      vers({ ecran: 'fil' });
    },
    onglet: (c: HTMLElement) => {
      const onglet = c.dataset.onglet as Onglet;
      if (onglet === 'presences') return void presences.ouvrir();
      if (onglet === 'fil') annonces.ouvrir();
      vers({ ecran: onglet });
    },
    ...annonces.gestes,
    ...suivi.gestes,
    ...presences.gestes,
    ...documentation.gestes,
    voirLaFeuille: () => {
      const a = appel();
      if (a) void presences.ouvrirUne({ date: a.date(), demi: a.demi() as Demi }, () => vers({ ecran: 'cours' }));
    },
    tuteurs: () => vers({ ecran: 'page', page: ecrans.tous(() => vers({ ecran: 'membres' })) }),
    prevenir: (c: HTMLElement) => ecrans.prevenir(c),
    copierLeMail: async (c: HTMLElement) => {
      copie = await ecrans.copierLeMail(c);
      nav.change();
      if (copie && seVoit('cours')) rendre();
    },
    nommer: () => vers({ ecran: 'adjoint', jeton: nouveauJeton(), role: 'formateur', montre: false, retour: { ecran: 'membres' } }),
    montrerInvitation: () => {
      if (vue.ecran !== 'adjoint') return;
      garderInvitation(vue);
      vers({ ...vue, montre: !vue.montre });
    },
    envoyerInvitation: async () => {
      if (vue.ecran !== 'adjoint') return;
      const v = vue;
      garderInvitation(v);
      const lien = lienDAdjoint(coeur, classe.code, moi.cle(), v.jeton, v.role);
      try {
        if (navigator.share) await navigator.share({ title: porte.nom, url: lien });
        else await navigator.clipboard.writeText(lien);
        if (vue.ecran === 'adjoint') vers({ ...vue, copie: !navigator.share });
      } catch {
        // Renoncer au partage ne change rien.
      }
    },
    passer: () => {
      const premier = adjoints()[0];
      if (premier && estChef()) vers({ ecran: 'passer', vers: premier.cle });
    },
    passerLaMain: () => {
      if (vue.ecran !== 'passer' || !estChef()) return;
      changer({ ...classe, passationEnAttente: { vers: vue.vers, part: Date.now() + ANNULER_MS } });
      vers({ ecran: 'membres' });
    },
    reglages: () => reglages.ouvrir(),
    annulerPassation: () => {
      changer({ ...classe, passationEnAttente: undefined });
      rendre();
    },
    accepterAdjoint: (c: HTMLElement) => {
      const candidat = candidats().find((x) => x.qui.cle === c.dataset.cle);
      if (!candidat || !estChef()) return;
      const { prenom, nom, cle, boite } = candidat.qui;
      changerLaPorte({ qui: [...porte.responsables, { prenom, nom, role: candidat.role, cle, boite }].map(enLigne) });
      for (const e of [...lesEnvois, identites]) e.direTout();
      rendre();
    },
    nom: (c: HTMLElement) => vers({ ecran: 'nom', cle: c.dataset.cle! }),
    retour: () => {
      if ('retour' in vue) return vue.retour === 'messages' ? nav.messages() : vers(vue.retour);
      if (vue.ecran === 'lire') return vers({ ecran: 'nom', cle: vue.cle });
      // Au bureau, ses onglets s'ouvrent depuis la liste des classes, et l'appel depuis ses onglets.
      if (vue.ecran === 'cours' && !faitLAppel) return yALaPlace('cote') ? nav.leBureau() : nav.mesCours();
      if (vue.ecran === 'cours') faitLAppel = tientLAppel();
      vers({ ecran: vue.ecran === 'monNom' ? 'moi' : vue.ecran === 'passer' ? 'membres' : 'cours' });
    },
    ici: () => {
      if (vue.ecran !== 'nom' && vue.ecran !== 'lire') return;
      enCours.signerIci(vue.cle);
      vers({ ecran: 'cours' });
    },
    retard: () => {
      if (vue.ecran !== 'nom') return;
      enCours.noterRetard(vue.cle);
      vers({ ecran: 'cours' });
    },
    depart: () => {
      if (vue.ecran !== 'nom') return;
      enCours.noterDepart(vue.cle);
      vers({ ecran: 'cours' });
    },
    lireQr: () => {
      if (vue.ecran === 'nom') ouvrirLaCamera(vue.cle);
    },
    verifierIdentite: (c: HTMLElement) => {
      const depart: Vue = { ecran: vue.ecran === 'membres' ? 'membres' : 'cours' };
      const page = verifierDesIdentites({
        coeur,
        identites,
        apprenants,
        code: classe.code,
        classe: () => porte.nom,
        premier: c.dataset.cle!,
        autresResponsables,
        enCours: () => !!appel() && !appel()!.close(),
        faits: (texte) => faits(relais, texte),
        redessiner: () => rendre(),
        retour: () => vers(depart),
      });
      vers({ ecran: 'page', page });
    },
    clore: () => {
      // Le réseau vient de tomber : la touche dit ce qu'elle attend.
      if (!enCours.aJour()) return rendre();
      garderPourLongtemps();
      proposerALaCloture(enCours.clore());
      rendre();
    },
    changerProchain: () => {
      const actuel = classe.prochainEnAttente ?? classe.prochain;
      vers({ ecran: 'prochain', choix: actuel ? { date: actuel.date, demi: actuel.demi as Demi } : suivant(creneauDuMoment()) });
    },
    annoncerProchain: () => {
      if (vue.ecran !== 'prochain') return;
      preparerProchain(vue.choix);
      vers({ ecran: 'cours' });
    },
    annulerProchain: () => {
      changer({ ...classe, prochainEnAttente: undefined });
      rendre();
    },
    annuler: () => {
      enCours.annuler();
      changer({ ...classe, prochainEnAttente: undefined });
      rendre();
    },
    mesCours: () => nav.mesCours(),
    messages: () => nav.messages(true),
    conversation: (c: HTMLElement) => vers({ ecran: 'conversation', cle: c.dataset.cle!, retour: { ecran: 'cours' } }),
    tableau: () => {
      const depart: Vue = { ecran: vue.ecran === 'suivi' ? 'suivi' : 'cours' };
      vers({ ecran: 'page', page: tableaux.tableau(() => vers(depart)) });
    },
    /// Sa page, depuis « Membres », au bureau du centre.
    apprenant: (c: HTMLElement) => vers({ ecran: 'page', page: tableaux.apprenant(c.dataset.cle!, () => vers({ ecran: 'membres' })) }),
    sonSuivi: () => depuisSaConversation((cle, retour) => tableaux.apprenant(cle, retour, true)),
    // Au bureau, à l'ordinateur, sa page montre aussi ses présences.
    sesPresences: () => depuisSaConversation((cle, retour) => (auChemin() ? tableaux.apprenant(cle, retour, true) : presencesDe(cle, retour))),
    envoyerMessage: () => envoyerLeMessage(),
    moi: () => vers({ ecran: 'moi' }),
    secours: async () => {
      if (estRelie()) return ouvrirLeLien('#secours');
      const [depart, venuDuBureau] = [vue, duBureau];
      const { pageDuSecours } = await charger(() => import('./secours'));
      if (vue !== depart) return;
      duBureau = venuDuBureau;
      vers({ ecran: 'page', page: pageDuSecours(ctx, () => vers(depart), () => rendre()) });
    },
    relier: async () => {
      const depart = vue;
      const { pageRelier } = await charger(() => import('./relier'));
      if (vue === depart) vers({ ecran: 'page', page: pageRelier(ctx, () => vers(depart), () => rendre()) });
    },
    ...gestesDesAppareils(() => rendre()),
    corrigerNom: () => vers({ ecran: 'monNom', ...nomActuel(maLigne()) }),
    corriger: () => {
      const { prenom, nom, erreurs } = nomTape();
      if (erreurs) return vers({ ecran: 'monNom', prenom, nom, erreurs });
      const actuel = nomActuel(maLigne());
      if (prenom !== actuel.prenom || nom !== actuel.nom) changer({ ...classe, nomEnAttente: { prenom, nom, part: Date.now() + ANNULER_MS } });
      vers({ ecran: 'moi' });
    },
    annulerNom: () => {
      changer({ ...classe, nomEnAttente: undefined });
      rendre();
    },
  };

  // À l'ordinateur, le centre, l'heure et les entrées sont en haut de la page, au-dessus des fenêtres. Au
  // bureau, à la tablette, la colonne a déjà les entrées.
  const barre = (maintenant: number, ouvert: boolean, sous = porte.nom) => {
    const enCours = ouvert ? ' maintenant' : '';
    if (!aLOrdinateur() && nav.auBureau() && yALaPlace('cote')) return `<header class="barre${enCours}"><h1 class="barre-titre" tabindex="-1">Le cours</h1>${horloge(maintenant)}</header>`;
    if (!aLOrdinateur()) {
      const mesCours = yALaPlace('cote') ? '' : nav.auBureau() ? '<a href="#" data-geste="bureau">Le bureau</a>' : '<a href="#" data-geste="mesCours">Mes cours</a>';
      return `<header class="barre${enCours}"><h1 class="barre-titre" tabindex="-1">${esc(porte.centre)}</h1>${horloge(maintenant)}</header>
        <nav class="menu" aria-label="Entrées"><a href="#" data-geste="classe">Classe</a><a href="#" data-geste="messages">Messages</a>${mesCours}<a href="#" data-geste="moi">Moi</a></nav>`;
    }
    return `<header class="haut"><h1 class="barre-titre">${esc(porte.centre)}</h1><span class="mono">${horloge(maintenant)} · ${esc(nomFormateur())}</span><button class="btn" data-geste="messages">Messages</button><button class="btn" data-geste="moi">Moi</button></header>
      <header class="barre${enCours}"><h2 class="barre-titre" tabindex="-1">Le cours</h2>${sous && `<span class="mono">${esc(sous)}</span>`}</header>`;
  };
  // Le nom de la classe : dans la barre du cours à l'ordinateur, dans la réponse ailleurs.
  const etLaClasse = (quoi: string) => (aLOrdinateur() ? quoi : `${esc(porte.nom)} · ${quoi}`);
  const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;
  const creneauDuMoment = (): Creneau => ({ date: dateIso(Date.now()), demi: demiJournee(Date.now(), porte.apres_midi) });
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

  const aSuivre = (lignes: string[]) =>
    lignes.some(Boolean) ? `<section class="bloc"><p class="etiquette">À suivre</p><div class="liste">${lignes.join('')}</div></section>` : '';
  const ligneDesDemandes = () => {
    const attendent = demandes();
    if (!attendent.length) return '';
    const qui = attendent.length > 1 ? `${attendent.length} demandent à entrer` : `${esc(nomDe(attendent[0]))} demande à entrer`;
    return `<div class="rangee"><div><b>${qui}</b><span class="mono">depuis ${heure(Math.min(...attendent.map((d) => d.quand)))}</span></div><button class="btn" data-geste="accepter">${ic('check')}Accepter</button></div>`;
  };
  // Le bureau du centre la montre une fois pour toutes ses classes. Une classe vide ne se perd pas.
  const laPhraseDue = () => (membres().length && !nav.auBureau() ? ligneDeLaPhrase() : '');
  // Seul le chef voit ceux qui demandent à être adjoint : leur arrivée passe par son accord.
  const lignesDesCandidats = () =>
    estChef()
      ? candidats().map(
          (c) =>
            `<div class="rangee"><div><b>${esc(nomDe(c.qui))} demande à être adjoint</b><span class="mono">${esc(c.role)} · depuis ${heure(c.qui.quand)}</span></div><button class="btn" data-geste="accepterAdjoint" data-cle="${c.qui.cle}">${ic('check')}Accepter</button></div>`,
        )
      : [];

  const avant = (maintenant: number) => {
    const demi = demiJournee(maintenant, porte.apres_midi);
    const [debut, fin] = (demi === 'matin' ? porte.matin : porte.apres_midi).split('-');
    const n = membres().length;
    const illisible = enCours.illisible();
    const ailleurs = !!illisible && pareil(illisible, creneauDuMoment());
    const touche = ailleurs
      ? `<button class="touche" data-geste="recharger">${ic('reload', 'ic-24')}<span>Recharger</span></button>`
      : n === 0
        ? `<button class="touche" data-geste="inviter">${ic('qr-code', 'ic-24')}<span>Inviter des apprenants</span></button>`
        : `<button class="touche" data-geste="lancer">${ic('qr-code', 'ic-24')}<span>Lancer l’appel</span></button>`;
    afficher(
      'tel',
      porte.nom,
      `${barre(maintenant, false, '')}
       <main class="page">
         <section class="reponse">${ic('users', 'ic-32')}<div>
           <h2 class="tres-gros">${esc(porte.nom)}</h2>
           <p class="mono">${demi === 'matin' ? 'Matin' : 'Après-midi'}, ${horaire(debut)} à ${horaire(fin)} · ${pluriel(n, 'apprenant')}</p>
         </div></section>
         ${ailleurs ? `<p class="avis"><b>L’appel est sur ${lAutreAppareil()}</b>Cette version d’Opn-Link ne sait pas le lire. Recharge la page pour prendre la dernière.</p>` : ''}
         ${aSuivre([ligneDesDemandes(), ...lignesDesCandidats(), ...suivi.aSuivre(), ...tableaux.aSuivre(), ...lignesDesNonLus(messages, nomDeLaCle), laPhraseDue()])}
       </main>
       <footer class="bas"><div class="gestes">${nav.auBureau() && !yALaPlace('entree') ? retour : ''}${touche}</div>${faits(relais)}</footer>`,
      gestes,
    );
  };

  const inviter = (v: Extract<Vue, { ecran: 'inviter' }>) => {
    afficher(
      'tel',
      'Inviter',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Inviter</h1><span class="mono">${esc(porte.nom)}</span></header>
       <main class="page">
         <div class="qr" role="img" aria-label="Le QR de la classe" data-lien="${esc(lien())}">${coeur.svg_du_qr(lien())}</div>
         <p class="grand-code" data-code="${esc(classe.code)}">${codeAffiche(classe.code)}</p>
         <div class="note-gestes" style="justify-content: center">
           ${salle.bouton(REJOINDRE)}
           <button class="btn" data-geste="envoyerLien">${ic('share')}${v.copie ? 'Lien copié' : 'Envoyer le lien'}</button>
         </div>
         <p class="mono">Chaque apprenant demande à entrer, et un responsable accepte.</p>
       </main>
       <footer class="bas"><div class="gestes">${retour}</div>${faits(relais)}</footer>`,
      gestes,
    );
  };

  const ecranAccepter = (v: Extract<Vue, { ecran: 'accepter' }>) => {
    const liste = demandes();
    const gardes = liste.filter((d) => !v.dehors.has(d.cle));
    const libelle = gardes.length === 0 ? 'Laisser dehors' : gardes.length === 1 ? `Accepter ${esc(nomDe(gardes[0]))}` : `Accepter les ${gardes.length}`;
    afficher(
      'tel',
      'Accepter',
      `<header class="barre"><h1 class="barre-titre">Accepter</h1><span class="mono">${esc(porte.nom)}</span></header>
       <main class="page">
         <section><h2 class="tres-gros" tabindex="-1">${liste.length > 1 ? `${liste.length} demandent à entrer` : '1 demande à entrer'}</h2><p class="mono">Décoche un nom pour le laisser dehors.</p></section>
         <div class="liste">${liste
           .map((d) => `<button class="rangee" role="checkbox" aria-checked="${!v.dehors.has(d.cle)}" data-geste="cocher" data-cle="${d.cle}">${ic(v.dehors.has(d.cle) ? 'checkbox' : 'checkbox-on', 'ic-24')}<div><b>${esc(nomDe(d))}</b></div><span class="mono">${heureCourte(d.quand)}</span></button>`)
           .join('')}</div>
       </main>
       <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="valider">${ic('check', 'ic-24')}<span>${libelle}</span></button></div>${faits(relais)}</footer>`,
      gestes,
    );
  };

  // Une personne ne voit que les gestes de son rôle : nommer un adjoint reste au chef.
  const ecranMembres = () => {
    const liste = membres()
      .map((m) => ({ ...nomActuel(m), cle: m.cle, avant: nomDe(m), corrige: nomDe(nomActuel(m)) !== nomDe(m), quand: m.quand, identite: identites.de(m.cle) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    const ligneDuMembre = (m: (typeof liste)[number]) => {
      const aVerifier = !m.identite && identites.demandees();
      const identite = m.identite ? `identité vérifiée le ${jour(m.identite.quand)}` : aVerifier ? 'identité à vérifier' : '';
      const dits = [m.corrige ? `avant : ${m.avant}` : '', `depuis le ${jour(m.quand)}`, identite, changementDeTelephone(m.cle)].filter(Boolean);
      const qui = `<div><b>${esc(nomDe(m))}</b><span class="mono">${dits.map((d) => `<span class="d-un-tenant">${esc(d)}</span>`).join(' · ')}</span></div>`;
      const geste = aVerifier ? 'verifierIdentite' : nav.auBureau() ? 'apprenant' : '';
      return geste ? `<button class="rangee" data-geste="${geste}" data-cle="${m.cle}">${qui}${ic('chevron-right')}</button>` : `<div class="rangee">${qui}</div>`;
    };
    const chef = chefActuel(ctx, classe);
    const attente = classe.passationEnAttente;
    const suivis = tuteurs.tous().length;
    fenetreClasse(
      'membres',
      `<section class="bloc"><p class="etiquette">Responsables</p><div class="liste">${porte.responsables
           .map((r) => {
             const devient = attente?.vers === r.cle ? ` · devient chef dans ${Math.max(1, Math.ceil((attente.part - Date.now()) / 1000))}\u00a0s` : '';
             const annuler = devient ? `<button class="btn" data-geste="annulerPassation">${ic('undo')}Annuler</button>` : '';
             const corrige = nomDe(nomActuel(r)) !== nomDe(r) ? ` · avant : ${esc(nomDe(r))}` : '';
             return `<div class="rangee" data-responsable="${r.cle}"><div><b>${esc(nomDe(nomActuel(r)))}</b><span class="mono">${esc(r.role)} · ${r.cle === chef ? 'chef' : 'adjoint'}${corrige}${devient}</span></div>${annuler}</div>`;
           })
           .join('')}</div></section>
         ${liste.length ? `<section class="bloc"><p class="etiquette">${pluriel(liste.length, 'apprenant')}</p><div class="liste">${liste.map(ligneDuMembre).join('')}</div></section>` : ''}
         ${suivis ? `<div class="liste"><button class="rangee" id="tuteurs" data-geste="tuteurs"><div><b>${pluriel(suivis, 'tuteur')}</b></div>${ic('chevron-right')}</button></div>` : ''}
         <div class="note-gestes">
           <button class="btn" data-geste="inviter">${ic('qr-code')}Inviter des apprenants</button>
           ${liste.length ? `<button class="btn" data-geste="tuteurs">${ic('mail')}Inviter un tuteur</button>` : ''}
           ${estChef() ? `<button class="btn" data-geste="nommer">${ic('plus')}Nommer un adjoint</button>` : ''}
           ${estChef() ? `<button class="btn" data-geste="reglages">${ic('settings-2')}Réglages</button>` : ''}
         </div>
         ${estChef() && adjoints().length && !attente ? `<section class="bloc"><p class="etiquette">La fin</p><div class="note-gestes"><button class="btn" data-geste="passer">${ic('switch')}Passer la main</button></div></section>` : ''}`,
    );
  };

  /// Un onglet de la classe. À côté d'une autre fenêtre, il n'a pas de « Retour », et ses gestes sont en
  /// haut. Au bureau, à l'ordinateur, sa touche est au bout du chemin.
  const fenetreClasse = (onglet: Onglet, contenu: string, { touche = '', boutons = '', erreur = '', bas = faits(relais) } = {}) => {
    const enHaut = !aCote() ? '' : auChemin() ? boutons + erreur : touche || boutons ? enBouton(touche) + boutons + erreur : '';
    const enBas = boutons && !aCote() ? `<div class="note-gestes">${boutons}</div>` : '';
    const combien = pluriel(membres().length, 'apprenant');
    const gestesDuBas = !aCote() ? `${erreur}<div class="gestes">${retour}${touche}</div>` : auChemin() && touche ? `<div class="gestes">${touche}</div>` : '';
    afficher(
      'tel',
      ONGLETS.find(([id]) => id === onglet)![1],
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">${nav.auBureau() ? esc(porte.nom) : 'Classe'}</h1><span class="mono">${nav.auBureau() ? combien : `${esc(porte.nom)}${aCote() ? ` · ${combien}` : ''}`}</span></header>
       <nav class="onglets" aria-label="Dans la classe">${(nav.auBureau() ? AU_CENTRE : ONGLETS.map(([id]) => id)).map((id) => `<a href="#" data-geste="onglet" data-onglet="${id}"${id === onglet ? ' class="ici" aria-current="page"' : ''}>${ONGLETS.find(([x]) => x === id)![1]}</a>`).join('')}</nav>
       ${enHaut && `<div class="outils">${enHaut}</div>`}
       <main class="page">${contenu}${enBas}</main>
       <footer class="bas">${gestesDuBas}${bas}</footer>`,
      gestes,
    );
  };

  const ecranFil = () => {
    const { contenu, touche, bas } = annonces.ecran(aCote() ? enBouton : undefined);
    fenetreClasse('fil', contenu, { touche, bas });
    annonces.suivreLaSaisie();
  };

  const ecranSuivi = () => {
    const { contenu, touche, boutons } = suivi.onglet();
    fenetreClasse('suivi', contenu, { touche, boutons });
  };

  const ecranDocumentation = () => {
    const { contenu, touche } = documentation.onglet();
    fenetreClasse('documentation', contenu, { touche });
    documentation.suivreLaSaisie();
  };

  const ecranPresences = () => {
    const { contenu, touche, erreur, legende } = presences.onglet();
    const boutons = nav.auBureau() && membres().length ? `<button class="btn" data-geste="faireLAppel">${ic('qr-code')}Faire l’appel</button>` : '';
    fenetreClasse('presences', contenu, { touche, boutons, erreur, bas: faitsDesPresences(legende) });
    presences.ajuster();
  };

  const ecranPasser = (v: Extract<Vue, { ecran: 'passer' }>) => {
    const choisi = adjoints().find((r) => r.cle === v.vers) ?? adjoints()[0];
    if (!choisi) return vers({ ecran: 'membres' });
    const nom = esc(nomDe(nomActuel(choisi)));
    afficher(
      'tel',
      'Passer la main',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Passer la main</h1><span class="mono">${esc(porte.nom)} · chef</span></header>
       <main class="page">
         <section class="bloc"><p class="etiquette">Le nouveau chef</p><div class="choix" role="radiogroup" aria-label="Le nouveau chef">${adjoints()
           .map((r) => `<label><input type="radio" name="chef" value="${r.cle}"${r.cle === choisi.cle ? ' checked' : ''}><span class="rond"></span><span>${esc(nomDe(nomActuel(r)))}<span class="mono">${esc(r.role)} · adjoint</span></span></label>`)
           .join('')}</div></section>
         <div class="faits-liste">
           <p>${nom} pourra nommer les adjoints, régler la classe et la fermer.</p>
           <p>Ton rôle devient : adjoint. Tu gardes tes cours et tes messages.</p>
           <p>Seul le nouveau chef pourra te rendre la main.</p>
         </div>
       </main>
       <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="passerLaMain">${ic('switch', 'ic-24')}<span>Passer la main<small>à ${nom}</small></span></button></div>${faits(relais)}</footer>`,
      gestes,
    );
    for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="chef"]')) {
      radio.onchange = () => {
        if (vue.ecran !== 'passer') return;
        vue = { ...vue, vers: radio.value };
        rendre();
      };
    }
  };

  // Le chef invite un formateur ou le centre. L'invitation est un lien, avec un jeton tiré pour
  // elle : le chef la montre en QR ou l'envoie, puis accepte la demande dans « À suivre ».
  const ecranAdjoint = (v: Extract<Vue, { ecran: 'adjoint' }>) => {
    const lien = lienDAdjoint(coeur, classe.code, moi.cle(), v.jeton, v.role);
    const choix = (role: 'formateur' | 'centre', libelle: string) =>
      `<label><input type="radio" name="role" value="${role}"${v.role === role ? ' checked' : ''}><span class="rond"></span>${libelle}</label>`;
    afficher(
      'tel',
      'Adjoint',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Adjoint</h1><span class="mono">${esc(porte.nom)} · chef</span></header>
       <main class="page">
         <section class="bloc"><p class="etiquette">Tu invites</p><div class="choix" role="radiogroup" aria-label="Tu invites">${choix('formateur', 'Un formateur')}${choix('centre', 'Le centre')}</div></section>
         <div class="faits-liste">
           <p>Un adjoint publie, fait l’appel, envoie des documents et voit le suivi.</p>
           <p>Nommer, régler et fermer la classe restent au chef.</p>
           <p>Son arrivée passe par ton accord : rien ne se voit avant.</p>
         </div>
         ${v.montre ? `<div class="qr" role="img" aria-label="Le QR de l’invitation" data-lien="${esc(lien)}">${coeur.svg_du_qr(lien)}</div>` : ''}
         <div class="note-gestes"><button class="btn" data-geste="montrerInvitation">${ic('qr-code')}${v.montre ? 'Cacher le QR' : 'Montrer un QR'}</button></div>
       </main>
       <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="envoyerInvitation">${ic('share', 'ic-24')}<span>${v.copie ? 'Lien copié' : 'Envoyer l’invitation'}</span></button></div>${faits(relais)}</footer>`,
      gestes,
    );
    for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="role"]')) {
      radio.onchange = () => {
        if (vue.ecran !== 'adjoint') return;
        vue = { ...vue, role: radio.value as 'formateur' | 'centre' };
        if ((classe.invitations ?? []).some((i) => vue.ecran === 'adjoint' && i.jeton === vue.jeton)) garderInvitation(vue);
        rendre();
      };
    }
  };

  /// Sans les noms : elle se montre aussi à la salle.
  const toucheDeCloture = (): string => {
    const attend = !enCours.aJour();
    const [presents, inscrits] = appel()!.compte();
    const sous = attend ? `j’attends ce qu’a noté ${lAutreAppareil()}` : `${pluriel(presents, 'présent')} · ${pluriel(inscrits - presents, 'absent')}`;
    return `<button class="touche${attend ? ' attend' : ''}" data-geste="clore" aria-disabled="${attend}">${attend ? '' : ic('check', 'ic-24')}<span>Clore et signer<small>${sous}</small></span></button>`;
  };
  const annulerLaCloture = (): string => {
    const reste = Math.ceil((finDeLaCloture() - Date.now()) / 1000);
    return reste > 0 ? `<button class="btn retour" data-geste="annuler">${ic('undo', 'ic-20')}Annuler la clôture · ${reste}\u00a0s</button>` : '';
  };
  const teteDeLAppel = ([presents, inscrits]: Iterable<number>, bouton: string, dessous = '') =>
    `<section class="bloc">
       <div class="tete-appel"><div><h2 class="tres-gros" tabindex="-1">${presents} sur ${inscrits}</h2><p class="mono">${etLaClasse('l’appel est ouvert')}</p>${dessous}</div>${bouton}</div>
       ${paves(presents, inscrits)}
     </section>`;

  /// Quelqu'un vise cet écran : il montre le QR à la place des noms (docs/regles.md, règle 4).
  const leQr = (maintenant: number) => {
    const { texte, code: chiffres, fait, total } = salle.leQr();
    afficher(
      'tel',
      'L’appel · QR',
      `${barre(maintenant, true)}
       <main class="page">
         ${teteDeLAppel([fait, total], `<button class="btn" data-geste="voirLesNoms">${ic('list-box')}Liste</button>`)}
         <div class="qr-entier">${leQrDeLAppel(coeur, 'qr', texte)}<p class="grand-code" data-code="${chiffres}">${enTrois(chiffres)}</p></div>
       </main>
       <footer class="bas"><div class="gestes">${toucheDeCloture()}</div>${faits(relais, salle.quiLeMontre())}</footer>`,
      gestes,
    );
  };

  const liste = (a: Appel, maintenant: number) => {
    const lignes = a.lignes();
    const manquent = lignes.filter((l) => l.etat !== 'present');
    const ont = lignes.filter((l) => l.etat === 'present').sort((x, y) => y.quand - x.quand);
    const relance = manques.relanceDe({ date: a.date(), demi: a.demi() as Demi }, moi.cle());
    const aVerifier = new Set(identites.aVerifier().map((x) => x.cle));
    /// Comment il a signé, quand ce n'est pas de son téléphone, et ce qui est noté de lui.
    const notees = (l: (typeof lignes)[number]) => {
      const dit = [
        l.voie === 'ici' && 'sur ton appareil',
        l.voie === 'qr' && 'QR lu',
        l.retard && `retard noté à ${heureCourte(l.retard)}`,
        l.depart && `départ noté à ${heureCourte(l.depart)}`,
        aVerifier.has(l.cle) && 'identité à vérifier',
      ].filter(Boolean);
      return dit.length ? `<span class="mono">${dit.join(' · ')}</span>` : '';
    };
    afficher(
      'tel',
      'L’appel',
      `${barre(maintenant, true)}
       <main class="page">
         ${teteDeLAppel(
           a.compte(),
           `<button class="btn" data-geste="voirLeQr">${ic('qr-code')}QR</button>`,
           `${relance ? `<p class="mono">${esc(nomDeLaCle(relance.par))} attend cette feuille · relance ${quandDit(relance.quand)}</p>` : ''}${enCours.sait() === 'sans-reseau' ? `<p class="mono">Pas de réseau · ${lAutreAppareil()} en a peut-être compté d’autres</p>` : ''}`,
         )}
         ${manquent.length ? `<section class="bloc"><p class="etiquette">Pas encore signé</p><div class="liste">${manquent
           .map((l) => `<button class="rangee" data-geste="nom" data-cle="${l.cle}"><div><b>${esc(l.prenom)} ${esc(l.nom)}</b>${notees(l)}</div>${ic('chevron-right')}</button>`)
           .join('')}</div></section>` : ''}
         ${ont.length ? `<section class="bloc"><p class="etiquette">Ont signé</p><div class="liste">${ont
           .map((l) => `<button class="rangee faite" data-geste="nom" data-cle="${l.cle}"><div><b>${esc(l.prenom)} ${esc(l.nom)}</b>${notees(l)}</div><span class="mono">${heureCourte(l.quand)}</span>${ic('chevron-right')}</button>`)
           .join('')}</div></section>` : ''}
       </main>
       <footer class="bas"><div class="gestes">${toucheDeCloture()}</div>${faits(relais, salle.quiLeMontre())}</footer>`,
      gestes,
    );
  };

  const nom = (a: Appel, cle: string) => {
    const l = a.lignes().find((x) => x.cle === cle);
    if (!l) return;
    const signe = l.etat === 'present';
    const noter = (geste: string, icone: string, quoi: string, dejaNotee?: number) =>
      `<button class="rangee" data-geste="${geste}">${ic(icone, 'ic-24')}<div><b>${quoi}</b><span class="mono">${dejaNotee ? `l’heure de maintenant remplacera ${heureCourte(dejaNotee)}` : 'l’heure s’écrit sur la feuille'}</span></div>${ic('chevron-right')}</button>`;
    afficher(
      'tel',
      `${l.prenom} ${l.nom}`,
      `<header class="barre maintenant"><h1 class="barre-titre" tabindex="-1">${esc(l.prenom)} ${esc(l.nom)}</h1><span class="mono">${signe ? `signé à ${heureCourte(l.quand)}` : 'pas encore signé'}</span></header>
       <main class="page"><div class="liste">
         ${
           signe
             ? noter('depart', 'logout', 'Noter un départ', l.depart)
             : `<button class="rangee" data-geste="ici">${ic(iconeDeLAppareil(), 'ic-24')}<div><b>Signer sur ${lAppareil('mon')}</b><span class="mono">sans téléphone</span></div>${ic('chevron-right')}</button>
         <button class="rangee" data-geste="lireQr">${ic('qr-code', 'ic-24')}<div><b>Lire son QR</b><span class="mono">sans réseau</span></div>${ic('chevron-right')}</button>
         ${noter('retard', 'clock', 'Noter un retard', l.retard)}`
         }
         ${
           identites.aVerifier().some((x) => x.cle === cle)
             ? `<button class="rangee" data-geste="verifierIdentite" data-cle="${cle}">${ic('contact', 'ic-24')}<div><b>Vérifier son identité</b><span class="mono">sa pièce d’identité, puis son téléphone</span></div>${ic('chevron-right')}</button>`
             : ''
         }
       </div></main>
       <footer class="bas"><div class="gestes">${retour}</div>${faits(relais)}</footer>`,
      gestes,
    );
  };

  // Sans caméra, le chemin de secours est déjà là : l'apprenant signe sur le téléphone du formateur.
  const lireQr = (v: Extract<Vue, { ecran: 'lire' }>) => {
    const l = membres().find((x) => x.cle === v.cle);
    afficher(
      'tel',
      'Lire son QR',
      `<header class="barre maintenant"><h1 class="barre-titre" tabindex="-1">Lire son QR</h1><span class="mono">${esc(l ? nomDe(l) : '')}</span></header>
       <main class="page">
         <div class="viseur" role="img" aria-label="La caméra">
           <i class="viseur-coin hg"></i><i class="viseur-coin hd"></i><i class="viseur-coin bg"></i><i class="viseur-coin bd"></i>
           <p class="viseur-mot">${v.sansCamera ? 'La caméra ne s’ouvre pas' : 'Vise le QR de son téléphone'}</p>
         </div>
         ${v.erreur ? `<p class="erreur" role="alert">${ic('info-box')}<span>${esc(phraseDuQr(v.erreur, nomFormateur()))}</span></p>` : ''}
         ${v.sansCamera ? `<div class="liste"><button class="rangee" data-geste="ici">${ic(iconeDeLAppareil(), 'ic-24')}<div><b>Signer sur ${lAppareil('mon')}</b><span class="mono">à la place de son QR</span></div>${ic('chevron-right')}</button></div>` : ''}
       </main>
       <footer class="bas"><div class="gestes">${retour}</div>${faits(relais)}</footer>`,
      gestes,
    );
    poser();
  };

  // Pendant le délai de la clôture, son « Annuler » vaut aussi pour le prochain cours : la ligne
  // garde « Changer ». Ensuite, un prochain cours qui attend a son propre « Annuler ».
  const ligneDuProchain = (maintenant: number, clotureAnnulable: boolean) => {
    const attente = classe.prochainEnAttente;
    const affiche = attente ?? classe.prochain;
    if (!affiche) return '';
    const etat = attente ? `part à la classe dans ${Math.max(1, Math.ceil((attente.part - maintenant) / 1000))}\u00a0s` : 'les apprenants le voient';
    const geste = attente && !clotureAnnulable ? `<button class="btn" data-geste="annulerProchain">${ic('undo')}Annuler</button>` : `<button class="btn" data-geste="changerProchain">Changer</button>`;
    return `<div class="liste"><div class="rangee">${ic('calendar', 'ic-20')}<div><b>Prochain cours : ${esc(leCours({ date: affiche.date, demi: affiche.demi as Demi }))}</b><span class="mono">${etat}</span></div>${geste}</div></div>`;
  };

  const ligneQuiAttend = (absences: number, attendues: AnnonceGardee[]) => {
    const noms = attendues.map((x) => nomDeLaCle(x.par));
    const quoi = noms.length > 1 ? `les feuilles ${de(enumerer(noms))} ne sont pas encore là` : `la feuille ${de(noms[0])} n’est pas encore là`;
    return `<div class="rangee"><div><b>${pluriel(absences, 'absence')} à confirmer</b><span class="mono">${esc(quoi)}</span></div></div>`;
  };
  const apres = (a: Appel, maintenant: number) => {
    const lignes = a.lignes();
    const absents = lignes.filter((l) => l.etat === 'absent');
    const c: Creneau = { date: a.date(), demi: a.demi() as Demi };
    // Ceux que l'autre groupe a comptés ne manquent pas.
    const manquent = absents.filter((l) => !feuilles.toutes().some((f) => f.par !== moi.cle() && pareil(f, c) && l.cle in f.presents));
    const attendues = feuillesAttendues(c);
    const tropTard = enCours.signesTropTard();
    const cloture = a.cloture_a() ?? maintenant;
    const reste = finDeLaCloture() - maintenant;
    const gardee = feuilles.celleDe(a);
    const auRegistre = gardee?.deposee ? `Feuille déposée au registre public à ${heure(gardee.deposee)}` : 'La feuille n’est pas encore au registre public';
    afficher(
      'tel',
      'Clos et signé',
      `${barre(maintenant, false)}
       <main class="page">
         <section class="reponse">${ic('checkbox-on', 'ic-32')}<div>
           <h2 class="tres-gros" tabindex="-1">Clos et signé</h2>
           <p class="mono">${etLaClasse(`${heure(cloture)} · ${pluriel(lignes.length - absents.length, 'présent')}, ${pluriel(absents.length, 'absent')}`)}</p>
         </div></section>
         ${ligneDuProchain(maintenant, reste > 0)}
         ${aSuivre([
           ligneDesDemandes(),
           ...lignesDesCandidats(),
           ...suivi.aSuivre(),
           ...tableaux.aSuivre(),
           ...lignesDesNonLus(messages, nomDeLaCle),
           ...(attendues.length && manquent.length ? [ligneQuiAttend(manquent.length, attendues)] : []),
           ...(attendues.length ? [] : manquent).map((l) => {
             const j = justifications.find((x) => x.cle === l.cle && pareil(x, c));
             // Une clôture qui s'annule encore n'a prévenu personne : ni les tuteurs, ni leur entreprise.
             const mail = reste > 0 ? undefined : ecrans.entreprise(l.cle, c, copie);
             const etats = [
               `une absence ce ${c.demi === 'matin' ? 'matin' : 'après-midi'}`,
               ...(tropTard.includes(l.cle) ? ['signature arrivée après la clôture'] : []),
               ...(j ? [`justifiée : ${leMotif(j.motif)}`] : []),
               ...(mail?.prepare ? [mail.prepare] : []),
             ];
             return `<div class="rangee"><div><b>${esc(l.prenom)} ${esc(l.nom)}</b><span class="mono">${esc(etats.join(' · '))}</span></div>${mail?.bouton ?? ''}</div>`;
           }),
           laPhraseDue(),
         ])}
       </main>
       <footer class="bas">${reste > 0 || gardee ? `<div class="gestes">${annulerLaCloture() || `<button class="btn retour" data-geste="voirLaFeuille">${ic('clipboard', 'ic-20')}Voir la feuille</button>`}</div>` : ''}${faits(relais, reste > 0 ? 'La feuille part au registre public dans 30 secondes' : auRegistre)}</footer>`,
      gestes,
    );
  };

  // Les demi-journées des trois semaines qui viennent, groupées par semaine. Le choix vit dans la
  // page tant qu'on n'annonce pas : un redessin ne le perd pas, la vue le suit.
  const ecranProchain = (v: Extract<Vue, { ecran: 'prochain' }>) => {
    const premier = suivant(creneauDuMoment());
    const semaines = new Map<string, Creneau[]>();
    for (let n = 0; n < JOURS_PROPOSES; n++) {
      const date = plusJours(premier.date, n);
      if (!ouvre(date)) continue;
      const lundi = lundiDe(date);
      const creneaux = (['matin', 'apres-midi'] as Demi[]).map((demi) => ({ date, demi })).filter((c) => rang(c) >= rang(premier));
      semaines.set(lundi, [...(semaines.get(lundi) ?? []), ...creneaux]);
    }
    const titre = (lundi: string) => nomDeLaSemaine(lundi, dateIso(Date.now()));
    const ligne = (c: Creneau) =>
      `<label><input type="radio" name="prochain" value="${enTexte(c)}"${rang(c) === rang(v.choix) ? ' checked' : ''}><span class="rond"></span>${esc(leCours(c))}</label>`;
    afficher(
      'tel',
      'Prochain cours',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Prochain cours</h1><span class="mono">${esc(porte.nom)}</span></header>
       <main class="page">
         <p class="mono">Les apprenants de la classe le voient sur leur téléphone.</p>
         ${[...semaines]
           .map(([lundi, creneaux]) => `<section class="bloc"><p class="etiquette">${esc(titre(lundi))}</p><div class="choix" role="radiogroup" aria-label="${esc(titre(lundi))}">${creneaux.map(ligne).join('')}</div></section>`)
           .join('')}
       </main>
       <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="annoncerProchain">${ic('send', 'ic-24')}<span>Annoncer à la classe</span></button></div>${faits(relais)}</footer>`,
      gestes,
    );
    for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="prochain"]')) {
      radio.onchange = () => {
        if (vue.ecran === 'prochain') vue = { ...vue, choix: lireCreneau(radio.value) };
      };
    }
  };

  // La conversation avec quelqu'un de la classe. L'ouvrir marque ses messages comme lus, sur cet
  // appareil seulement : rien ne part (règle 3).
  const reponseA = (id: string) => {
    const a = annonces.une(id);
    if (!a || a.retiree) return 'en réponse à une annonce';
    return `en réponse à ${a.auteur === moi.cle() ? 'ton annonce' : 'l’annonce'} du ${jour(a.arrivee)}`;
  };
  // Les présences d'un apprenant, telles que les disent les feuilles closes de la classe.
  const ceQueSaitLaClasse = (cle: string) => {
    const creneau = (ms: number): Creneau => ({ date: dateIso(ms), demi: demiJournee(ms, porte.apres_midi) });
    const prochain = classe.prochain && { annonce: creneau(classe.prochain.quand), cours: { date: classe.prochain.date, demi: classe.prochain.demi as Demi } };
    return ceQueDisentLesFeuilles(feuilles.toutes(), cle, creneau(Date.now()), prochain, justifications.filter((j) => j.cle === cle), (c) => !!finDeLAttente(c));
  };
  const saSemaine = (cle: string) => {
    const sait = ceQueSaitLaClasse(cle);
    const combien = combienDAbsences(sait);
    return `<button class="rangee" data-geste="sesPresences" aria-label="Ses présences. Cette semaine : ${combien}"><div><b>Sa semaine</b><span class="mono">${combien}</span></div>${dixHtml(sait)}${ic('chevron-right')}</button>`;
  };
  const ecranConversation = (v: Extract<Vue, { ecran: 'conversation' }>) => {
    const c = correspondants().find((x) => x.cle === v.cle);
    if (!c) return vers({ ecran: 'cours' });
    const lus = marquerLus(messages, v.cle);
    if (lus) {
      messages = lus;
      noter({ ...classe, messages });
    }
    const maintenant = Date.now();
    const arrive = arrivee(porte, maintenant);
    // « Retour » ramène à sa page, où sa semaine et sa recherche sont déjà.
    const depuisSaPage = v.retour !== 'messages' && v.retour.ecran === 'page';
    afficherConversation({
      qui: c.nom,
      sous: porte.nom,
      haut: c.role || depuisSaPage ? '' : `<div class="liste">${saSemaine(c.cle)}${tableaux.saRecherche(c.cle)}</div>`,
      bulles: bullesHtml(avec(messages, v.cle, maintenant), moi.cle(), reponseA, maintenant),
      libelle: 'Ton message',
      brouillon: brouillons.get(v.cle) ?? '',
      erreur: v.erreur,
      arrive,
      horsDesHeures: relais.attend ? '' : `<p class="faits"><span>${jour(maintenant)}, ${heure(maintenant)} · rouvre ${aQuelMoment(arrive, maintenant)}</span></p>`,
      faits: faits(relais),
      gestes,
      saisie: (texte) => {
        brouillons.set(v.cle, texte);
        if (vue.ecran === 'conversation') vue = { ...vue, erreur: undefined };
      },
    });
  };

  const entree = () => {
    const [a, maintenant] = [appelDuCours(), Date.now()];
    if (!a) return avant(maintenant);
    if (a.close()) return apres(a, maintenant);
    return salle.montreLeQr() ? leQr(maintenant) : liste(a, maintenant);
  };
  const lesOnglets: Record<Onglet, () => void> = { fil: ecranFil, suivi: ecranSuivi, presences: ecranPresences, documentation: ecranDocumentation, membres: ecranMembres };
  const fenetre = (v: Exclude<Vue, { ecran: 'cours' }>) => {
    switch (v.ecran) {
      case 'conversation':
        return ecranConversation(v);
      case 'page':
        return v.page.rendre();
      case 'moi':
        return afficherMoi(porte.nom, nomActuel(maLigne()), classe.nomEnAttente, POUR_LA_CLASSE, faits(relais), gestes);
      case 'monNom':
        return afficherNom(porte.nom, v, v.erreurs ?? {}, POUR_LA_CLASSE, faits(relais), gestes);
      case 'prochain':
        return ecranProchain(v);
      case 'adjoint':
        return ecranAdjoint(v);
      case 'passer':
        return ecranPasser(v);
      case 'inviter':
        return inviter(v);
      case 'salle':
        return enGrand(v.quoi);
      case 'accepter':
        return ecranAccepter(v);
      case 'nom':
        return nom(appel()!, v.cle);
      case 'lire':
        return lireQr(v);
      default:
        return lesOnglets[v.ecran]();
    }
  };
  /// Ce que voit la salle, seul sur tout l'écran.
  const enGrand = (quoi: Parameters<typeof salle.ecran>[0]): void => {
    const ecran = salle.ecran(quoi);
    if (ecran) return afficher('salle', ecran.titre, ecran.html, gestes);
    // Le document qu'on montrait vient d'être retiré.
    if (vue.ecran === 'salle') vers(vue.retour);
  };
  const rendre = () => {
    if (arrete || sousLeDoigt(rendre)) return;
    // Un appel clos n'a plus de gestes pour une personne.
    if ((vue.ecran === 'nom' || vue.ecran === 'lire') && (!appel() || appel()!.close())) quitter({ ecran: 'cours' });
    // Un appel qui s'ouvre passe devant ce qu'on montrait à la salle.
    if (salle.suivre() && vue.ecran === 'salle') quitter(vue.retour);
    if (resteOuverte() && estUnOnglet(vue)) [onglet, vue] = [vue.ecran, { ecran: 'cours' }];
    const montre = salle.enGrand();
    if (nav.affichee() && !!montre !== enSalle()) return nav.disposer();
    if (montre) return enGrand(montre);
    nav.aCote(entree);
    if (!nav.affichee()) return;
    if (vue.ecran === 'cours' && aReprendre.length) {
      vue = aReprendre.pop()!;
      reprendre();
    }
    if (vue.ecran !== 'cours') fenetre(vue);
    else if (resteOuverte()) dessiner('repos', lesOnglets[auRepos()]);
    else entree();
  };

  // Un redessin pendant qu'on tape son nom remettrait celui d'avant dans les champs. Côte à côte, seules
  // les parties qui changent se réécrivent, et l'entrée continue de dire où en est le cours.
  const redessiner = () => {
    if (yALaPlace('ouverte') || salle.enGrand() || !['lire', 'monNom'].includes(vue.ecran)) rendre();
  };

  // Ce que la classe dit de maintenant : l'appel ouvert, puis le cours de maintenant, connu par son
  // appel clos, par le prochain cours annoncé, ou par l'habitude (le mardi matin, c'est BTS SIO 2).
  const moment = (): Moment => {
    const [a, ici] = [appel(), creneauDuMoment()];
    const [debut, fin] = bornes(ici, porte);
    if (a && !a.close()) return { urgence: 2, prochain: debut };
    const prevu = classe.prochainEnAttente ?? classe.prochain;
    const prochain = prevu && { date: prevu.date, demi: prevu.demi as Demi };
    const fait = !!a && deMaintenant(a);
    const jourDe = (c: Creneau) => enJour(c.date).getDay();
    const habitude = (!prochain || rang(prochain) < rang(ici)) && (classe.cours ?? []).map(lireCreneau).some((c) => c.demi === ici.demi && jourDe(c) === jourDe(ici) && c.date < ici.date);
    if (Date.now() < fin && (fait || (prochain && rang(prochain) === rang(ici)) || habitude)) return { urgence: 1, prochain: debut };
    return { urgence: 0, prochain: prochain && rang(prochain) > rang(ici) ? bornes(prochain, porte)[0] : undefined };
  };

  const laBoite = quiAttend((l: Lettre): boolean => {
    if (l.t === 'presence') {
      enCours.recevoir(l.presence);
    } else if (l.t === 'entree' && l.code === classe.code) {
      let demande;
      try {
        demande = coeur.lire_demande(classe.code, l.demande);
      } catch {
        return true; // Une demande mal signée ne s'affiche pas.
      }
      if (l.reprise && membres().some((m) => m.cle === demande.cle)) {
        rendreSaPlace(demande);
        return true;
      }
      const connue = [...membres(), ...demandes()].some((m) => m.cle === demande.cle) || (classe.dehors ?? []).includes(demande.cle);
      if (connue) return true;
      changer({ ...classe, demandes: [...(classe.demandes ?? []), l.demande] });
    } else if (l.t === 'nom' && l.code === classe.code) {
      let cle;
      try {
        cle = coeur.lire_correction_de_nom(classe.code, l.correction).cle;
      } catch {
        return true; // Une correction que la personne n'a pas signée ne compte pas.
      }
      if (!membres().some((m) => m.cle === cle)) return false;
      const noms = nomsAJour(ctx, classe.code, [...(classe.noms ?? []), l.correction]);
      if (noms.join() === (classe.noms ?? []).join()) return true;
      changer({ ...classe, noms, tuteursADire: tuteurs.aDire([cle]) });
    } else if (l.t === 'adjoint' && l.code === classe.code) {
      // Sans un jeton que le chef a donné, il y a sept jours au plus, la demande ne s'affiche pas. Il l'a
      // peut-être donné depuis un autre appareil, qui ne l'a pas encore dit.
      const invitation = (classe.invitations ?? []).find((i) => i.jeton === l.jeton && Date.now() - i.quand < SEPT_JOURS_MS);
      if (!invitation || !estChef()) return !plusieursAppareils();
      let qui;
      try {
        qui = coeur.lire_demande(classe.code, l.demande);
      } catch {
        return true;
      }
      if (candidats().some((c) => c.qui.cle === qui.cle)) return true;
      changer({ ...classe, candidats: [...(classe.candidats ?? []), { demande: l.demande, role: invitation.role, jeton: l.jeton }] });
    } else if (l.t === 'feuille' && l.code === classe.code) {
      enCours.feuilleArrivee(l.journal);
      return feuilles.recevoir(l);
    } else if (l.t === 'justification' && l.code === classe.code) {
      const j = lireJustification(coeur, classe.code, l.justification);
      // Seul un apprenant de la classe justifie ses absences.
      if (!j || !membres().some((m) => m.cle === j.cle)) return false;
      const gardees = garderLaJustification(justifications, j);
      if (!gardees) return true;
      justifications = gardees;
      noter({ ...classe, justifications, ...feuilles.justifiee(j.cle, j), tuteursADire: tuteurs.aDire([j.cle]) });
      if (j.justificatif && coeur.lire_fichier(j.justificatif).sorte === 'application/pdf') garderDeQuoiLire();
      void suivreLesFichiers();
      if (seVoit('conversation')) rendre();
    } else if (l.t === 'message' && l.code === classe.code) {
      const m = lireMessage(coeur, classe.code, l.message, moi.cle(), correspondants().map((c) => c.cle));
      if (!m) return false;
      if (dejaGarde(messages, m)) return true;
      messages = [...messages, m.de === moi.cle() ? m : { ...m, nouveau: true }];
      noter({ ...classe, messages });
      nav.messagesChangent();
      if (seVoit('conversation')) rendre();
    } else if (l.t === 'signature' && l.code === classe.code) {
      return documents.recevoirUneSignature(l);
    } else if (l.t === 'contreseing' && l.code === classe.code) {
      return documents.recevoirUnContreseing(l);
    } else if (l.t === 'reponse' && l.code === classe.code) {
      return demandesSuivies.recevoirUneReponse(l);
    } else if (l.t === 'point' && l.code === classe.code) {
      return recherches.recevoirUnPoint(l);
    } else if (l.t === 'responsables' && l.code === classe.code) {
      const lettre = ouvrirLaLettre(ctx, classe, l);
      if (!lettre) return false;
      const { t } = lettre.contenu;
      if (t === 'documents' || t === 'demandes' || t === 'supports') {
        envois[t as keyof typeof envois].recevoirDUnResponsable(lettre.contenu[t]);
        return true;
      }
      if (lettre.contenu.t === 'identites') {
        identites.recevoir(lettre.contenu.identites, lettre.porte);
        redessiner();
        return true;
      }
      if (lettre.contenu.t === 'relance-recherche') {
        recherches.recevoirDesRelances(lettre.contenu.cles, { par: lettre.de, quand: lettre.quand });
        return true;
      }
      if (lettre.contenu.t === 'preuve') {
        feuilles.recevoirUnePreuve(lettre);
        return true;
      }
      if (lettre.contenu.t === 'mail') {
        const { cle, date, demi } = lettre.contenu;
        tuteurs.garderLeMail({ cle, date, demi, par: lettre.de, quand: lettre.quand });
        redessiner();
        return true;
      }
      if (lettre.contenu.t === 'suite') {
        const { quoi, cle, date, demi, annulee } = lettre.contenu;
        const neuve = manques.garder({ quoi, cle, date, demi, annulee, par: lettre.de, quand: lettre.quand });
        // Celui qui relance n'a pas ma feuille. Si je l'ai close, elle s'est perdue en route.
        if (neuve && quoi === 'relance' && cle === moi.cle()) void feuilles.renvoyer({ date, demi });
        redessiner();
        return true;
      }
      if (restitution.recevoir(lettre)) {
        redessiner();
        return true;
      }
      const fusion = fusionner(ctx, classe, lettre);
      if (!fusion) return true;
      const { de, quand } = lettre;
      reunir(fusion.classe);
      if (fusion.recu && quand > (derniersEtats.get(de)?.quand ?? 0)) derniersEtats.set(de, { quand, etat: fusion.recu });
      // Il vient d'écrire à tous exactement ce que sait cet appareil.
      const partageLe = Math.min(quand, Date.now());
      if (fusion.recu && !aDeQuoiRepondre(classe, fusion.recu) && partageLe > (classe.partageLe ?? 0)) noter({ ...classe, partageLe });
      prendreLaMain();
    } else {
      return true;
    }
    if (seVoit('cours', 'accepter', 'membres', 'page')) rendre();
    return true;
  });
  arrets.push(recevoir(coeur, relais, moi, laBoite.lire));
  void suivreLesFichiers();
  const noterPuis = (lire: (texte: string) => void) => (texte: string, quand: number) => {
    copieVue(texte, quand);
    lire(texte);
  };
  arrets.push(ecouterLaPorte(coeur, relais, classe.code, noterPuis(laPorte.lire)));
  if (classe.fil) arrets.push(ecouterLeFil(coeur, relais, classe.fil, noterPuis(leFil.lire)));
  // La touche de clôture attend de savoir ce qu'ont noté les autres appareils, ou qu'il n'y a pas de réseau.
  let savait = enCours.sait();
  const chaqueSeconde = setInterval(() => {
    enCours.chaqueSeconde();
    const saitAutreChose = savait !== (savait = enCours.sait());
    if ((saitAutreChose && tientLAppel() && seVoit('cours')) || (salle.chaqueSeconde() && seVoit('cours'))) rendre();
    feuilles.chaqueSeconde(enCours.aPartager());
    const annonce = classe.annonceEnAttente;
    annonces.envoyerALHeure();
    if (annonce && seVoit('fil')) rendre();
    const avant = classe.prochainEnAttente;
    const passation = classe.passationEnAttente;
    const monNom = classe.nomEnAttente;
    const arretDUnPartage = classe.arretsEnAttente?.length;
    const envoiQuiAttend = classe.envoiEnAttente || classe.demandeEnAttente || classe.supportEnAttente || classe.retraitsEnAttente?.length;
    const correction = classe.correctionsEnAttente?.length;
    const identiteQuiPart = classe.identitesEnAttente?.length;
    const reglageQuiPart = reglages.enAttente();
    repondreAuxResponsables();
    restitution.chaqueSeconde();
    tuteurs.chaqueSeconde();
    for (const e of lesEnvois) e.chaqueSeconde();
    entretenir();
    identites.envoyerALHeure();
    envoyerLeProchainALHeure();
    passerLaMainALHeure();
    reglages.partirALHeure();
    envoyerMonNomALHeure();
    if ((monNom || unSeRetire()) && seVoit('moi')) rendre();
    const decompte = (appel()?.close() && !appel()!.definitive(Date.now() - 2000)) || avant;
    if (decompte && seVoit('cours')) rendre();
    if (passation && seVoit('membres')) rendre();
    if ((arretDUnPartage || envoiQuiAttend || correction || identiteQuiPart || reglageQuiPart) && seVoit('page')) rendre();
    if (envoiQuiAttend && seVoit('suivi', 'documentation')) rendre();
  }, 1000);
  envoyerLeProchainALHeure();
  passerLaMainALHeure();
  reglages.partirALHeure();
  envoyerMonNomALHeure();
  identites.envoyerALHeure();
  annonces.envoyerALHeure();
  fichiers.donner();
  void feuilles.oublierLesAnciennes();
  if (lesAnnonces().length < (classe.annoncesAppel?.length ?? 0)) noter({ ...classe, annoncesAppel: lesAnnonces() });
  feuilles.chaqueSeconde(enCours.aPartager());
  restitution.chaqueSeconde();
  tuteurs.chaqueSeconde();
  for (const e of lesEnvois) e.chaqueSeconde();

  return {
    code,
    porte: () => porte,
    entreeACote: tientLeCours,
    enGrand: () => !!salle.enGrand(),
    bureau: {
      duCentre: () => maLigne().role === 'centre',
      apprenants,
      etat: retenir(() => [classe, Math.floor(Date.now() / 60_000), appel()?.close(), copie], manques.etat),
      aSuivre: () => [ligneDesDemandes(), ...lignesDesCandidats(), ...tableaux.aSuivre(), ...lignesDesNonLus(messages, nomDeLaCle)],
      toucher: (geste, cible, revient) => {
        duBureau = { revient };
        (gestes as Gestes)[geste]?.(cible);
        if (vue.ecran === 'cours') duBureau = undefined;
      },
    },
    rendre,
    revenir: () => {
      [duBureau, faitLAppel] = [undefined, tientLAppel()];
      salle.revenir();
      quitter({ ecran: 'cours' });
    },
    // L'appel d'une autre classe passe devant ce que celle-ci montrait à la salle.
    aLEntree: () => vue.ecran === 'cours' || vue.ecran === 'salle',
    moment,
    actualiser: redessiner,
    correspondances: () => correspondants().map(({ boite: _, ...correspondant }) => ({ correspondant, fil: avec(messages, correspondant.cle) })),
    conversation: (cle: string) => vers({ ecran: 'conversation', cle, retour: 'messages' }),
    apprenant: (cle: string) => vers({ ecran: 'page', page: tableaux.apprenant(cle, nav.chercher) }),
    entendre: (mot) => (mot.t === 'montre' || mot.t === 'montrer' ? salle.entendre(mot) : enCours.entendre(mot)),
    paquets,
    exportees: feuilles.exporteesAilleurs,
    rendueAilleurs: restitution.rendueAilleurs,
    prendre,
    arreter: () => {
      arrete = true;
      if (vue.ecran === 'lire' && nav.affichee()) couper();
      if (vue.ecran === 'page') vue.page.fermer?.();
      salle.arreter();
      attendus.suivre([]);
      for (const fin of arrets) fin();
      clearInterval(chaqueSeconde);
    },
  };
}
