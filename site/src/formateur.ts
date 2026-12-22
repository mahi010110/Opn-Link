// Le téléphone du formateur, dans une classe : les demandes d'entrée, et l'appel.
// La salle montre le QR, le téléphone montre les noms. Sa caméra lit le QR d'un apprenant sans réseau.
// Le chef ou un adjoint : tous font l'appel. Seul le chef nomme les adjoints.

import { garderLaJustification, leMotif, lireJustification } from './absences';
import { type AnnonceDeLaClasse, enVigueur, garderLaVersion, lireAnnonce, noteHtml, relireLesAnnonces, tropLong } from './annonces';
import { couper, poser, viser } from './camera';
import type { Moment, Navigation, Suivi } from './classes';
import type { Appel } from './coeur';
import { type ContexteEntier, faits, nomDe } from './contexte';
import { type Creneau, type Demi, arrivee, bornes, enJour, enTexte, lireCreneau, lundiDe, nomDeLaSemaine, ouvre, pareil, plusJours, proposerLeProchain, rang, suivant } from './creneaux';
import { estUnDocument } from './documents';
import { lesDocumentsEnvoyes } from './documents-envoyes';
import { type Ensemble, ecransDesDocuments } from './ecrans-documents';
import { ceQueDisentLesFeuilles, dejaGardee, garderLaFeuille, lireFeuille } from './feuilles';
import { type ClasseGardee, appelGarde, classes, ecrire, garderAppel, garderClasse } from './etat';
import { balayer, fichiersAttendus, lireLeFichier } from './fichiers';
import { type Horaires, champsDesHoraires, lireLesHoraires } from './horaires';
import { type Erreurs, nomTape } from './entree';
import { type Lettre, boiteLue, ecouterLaPorte, ecouterLeFil, envoyer, envoyerPourUnMois, envoyerUnMessage, quiAttend, recevoir } from './lettres';
import { type Correspondant, afficherConversation, avec, bullesHtml, dejaGarde, lignesDesNonLus, lireMessage, marquerLus, phraseDuMessage } from './messages';
import { type PourQui, afficherMoi, afficherNom } from './moi';
import type { Page } from './pages';
import { type EtatPartage, aDeQuoiRepondre, chefActuel, ecrireAuxResponsables, etatChange, fusionner, ouvrirLaLettre } from './partage';
import { annoncerLAppel, annoncerLeProchain, lienDAdjoint, lienDeLaClasse, nouveauJeton, publierPorte, publierSurLeFil } from './publier';
import { nomCorrige, nomsAJour, nomsDesResponsables, suivreLaClasse } from './responsables';
import { absences, dixHtml } from './semaine';
import { sesPresences } from './ses-presences';
import { codeDe, phrase } from './textes';
import { ecransDesTuteurs } from './ecrans-tuteurs';
import { type Apprenant, lesTuteurs } from './tuteurs';
import { aQuelMoment, afficher, codeAffiche, dateIso, demiJournee, esc, heure, heureCourte, horaire, ic, jour, paves } from './vue';

type Vue =
  | { ecran: 'cours'; copie?: string }
  | { ecran: 'inviter'; montre: boolean; copie?: boolean }
  | { ecran: 'accepter'; dehors: Set<string> }
  | { ecran: 'membres' }
  | { ecran: 'fil'; brouillon: string; modifie?: string; erreur?: string }
  | { ecran: 'suivi' }
  | { ecran: 'nom'; cle: string }
  | { ecran: 'lire'; cle: string; erreur?: string; sansCamera?: boolean }
  | { ecran: 'prochain'; choix: Creneau }
  | { ecran: 'adjoint'; jeton: string; role: 'formateur' | 'centre'; montre: boolean; copie?: boolean }
  | { ecran: 'passer'; vers: string }
  | { ecran: 'reglages' }
  | { ecran: 'horaires'; saisis?: Horaires; erreur?: string; heuresFausses?: string[] }
  | { ecran: 'moi' }
  | { ecran: 'monNom'; prenom: string; nom: string; erreurs?: Erreurs }
  | { ecran: 'conversation'; cle: string; brouillon: string; erreur?: string; retour: 'cours' | 'messages' }
  | { ecran: 'page'; page: Page };

const ANNULER_MS = 30_000;
// Les relais gardent une annonce trente jours : passé trois semaines, chaque responsable la
// republie, pour qu'un apprenant qui arrive plus tard la reçoive encore.
const TROIS_SEMAINES_MS = 21 * 86_400_000;
const HUIT_SEMAINES = 56;
// « Changer » propose les trois semaines qui viennent : une alternance tient dedans.
const JOURS_PROPOSES = 21;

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
  const garde = appelGarde(code);
  let appel = garde ? coeur.Appel.relire(garde.journal, garde.secret ?? undefined, moi) : undefined;
  let repondues = garde?.repondues ?? [];
  let vue: Vue = { ecran: 'cours' };
  let arrete = false;
  const arrets: (() => void)[] = [];
  let annoncesDeLaClasse = relireLesAnnonces(coeur, classe.fil, classe.annoncesDeLaClasse, responsables());
  let messages = classe.messages ?? [];
  const huitSemainesAvant = () => plusJours(dateIso(Date.now()), -HUIT_SEMAINES);
  let feuilles = (classe.feuilles ?? []).filter((f) => f.date >= huitSemainesAvant());
  let justifications = classe.justifications ?? [];
  // Ce qui ne regarde que cet appareil, sans lettre aux autres responsables ni à la salle.
  const noter = (nouvelle: ClasseGardee) => {
    if (arrete) return; // Un envoi fini après coup n'écrase pas la classe reprise par un autre suivi.
    classe = nouvelle;
    garderClasse(classe);
  };
  // Une feuille qui a passé huit semaines s'efface à l'ouverture, même sans nouvelle feuille (règle 9),
  // et les mails préparés pour ses absences avec elle.
  const mailsPrepares = classe.mailsPrepares?.filter((m) => m.date >= huitSemainesAvant());
  if (feuilles.length < (classe.feuilles?.length ?? 0) || mailsPrepares?.length !== classe.mailsPrepares?.length) noter({ ...classe, feuilles, mailsPrepares });

  // Relire une acceptation vérifie sa signature : pour une classe entière, 50 ms sur un ordinateur.
  const membres = retenir(
    () => [classe.membres, classe.porte],
    () => (classe.membres ?? []).map((a) => coeur.lire_acceptation(classe.code, a, responsables())),
  );
  const demandes = () => (classe.demandes ?? []).map((d) => coeur.lire_demande(classe.code, d));
  // Ceux à qui écrire dans la classe : les autres responsables, puis les apprenants acceptés.
  const correspondants = (): (Correspondant & { boite: string })[] => [
    ...porte.responsables.filter((r) => r.cle !== moi.cle()).map((r) => ({ code: classe.code, classe: porte.nom, cle: r.cle, boite: r.boite, nom: nomDe(nomActuel(r)), role: r.role })),
    ...membres().map((m) => ({ code: classe.code, classe: porte.nom, cle: m.cle, boite: m.boite, nom: nomDe(nomActuel(m)) })),
  ];
  const nomDeLaCle = (cle: string) => correspondants().find((c) => c.cle === cle)?.nom ?? 'Quelqu’un';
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
    classe = change ? { ...nouvelle, partageLe: diffuser ? Date.now() : undefined } : nouvelle;
    porte = coeur.lire_porte(classe.code, classe.porte);
    garderClasse(classe);
    // La salle n'a besoin que de la porte, des membres et des demandes : la lettre reste petite.
    const { code, role, porte: p, membres, demandes, secrets } = classe;
    envoyer(coeur, relais, moi.boite(), { v: 1, t: 'classe', classe: { code, role, porte: p, membres, demandes, secrets } });
    if (diffuser && change) ecrireAuxResponsables(ctx, classe);
    if (change) relireCeQuiAttend();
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
    documents.direTout();
    noter({ ...classe, partageLe: Date.now() });
  };
  const tuteurs = lesTuteurs({ ctx, classe: () => classe, porte: () => porte, apprenants, monNom: nomFormateur, noter, changer });
  const ecrans = ecransDesTuteurs({
    tuteurs,
    classe: () => porte.nom,
    mailDuCentre: () => classe.mailDuCentre?.mail || undefined,
    responsable: (cle) => (cle === moi.cle() ? undefined : nomDeLaCle(cle)),
    faits: () => faits(relais),
    vers: (page) => vers({ ecran: 'page', page }),
    redessiner: () => rendre(),
  });
  const documents = lesDocumentsEnvoyes({
    ctx,
    classe: () => classe,
    porte: () => porte,
    apprenants,
    noter,
    arrete: () => arrete,
    aChange: () => {
      void suivreLesFichiers();
      relireCeQuiAttend();
      if (vue.ecran === 'cours' || vue.ecran === 'suivi' || vue.ecran === 'page') rendre();
    },
  });
  const suiviDesDocuments = ecransDesDocuments({
    ctx,
    documents,
    classe: () => classe,
    nomDeLaClasse: () => porte.nom,
    apprenants,
    responsable: (cle) => (cle === moi.cle() ? undefined : nomDeLaCle(cle)),
    acceptation: (cle) => classe.membres![membres().findIndex((m) => m.cle === cle)],
    moi: () => nomActuel(maLigne()),
    arrivee: () => arrivee(porte, Date.now()),
    montrer: (ensemble) => montrer(ensemble ?? 'rien'),
    faits: () => faits(relais),
    vers: (page) => vers({ ecran: 'page', page }),
    suivi: () => vers({ ecran: 'suivi' }),
    redessiner: () => rendre(),
  });
  // Une nouvelle porte ou une passation date d'après la porte et la passation d'avant, même si
  // l'horloge de cet appareil retarde sur celle d'un autre responsable : sinon, elle ne compterait pas.
  const heureSuivante = () =>
    Math.max(Date.now(), porte.quand + 1, ...(classe.passations ?? []).map((t) => coeur.lire_passation(classe.code, t).quand + 1));
  const signerLaPorte = (lignes: string[], matin = porte.matin, apresMidi = porte.apres_midi) =>
    coeur.signer_porte(classe.code, porte.nom, porte.centre, matin, apresMidi, lignes.join('\n'), moi, heureSuivante());
  // Le nouveau chef publie aussitôt une porte où il est en premier : l'ancien y reste, comme adjoint.
  const prendreLaMain = () => {
    if (!estChef() || porte.responsables[0].cle === moi.cle()) return;
    const moiDAbord = [...porte.responsables].sort((a, b) => Number(b.cle === moi.cle()) - Number(a.cle === moi.cle()));
    const nouvelle = signerLaPorte(moiDAbord.map(enLigne));
    publierPorte(coeur, relais, classe.code, nouvelle);
    changer({ ...classe, role: 'chef', porte: nouvelle, portePubliee: Date.now() });
  };
  // Une porte ou une passation venue des relais : la porte suit le chef actuel. Le nom corrigé
  // d'un responsable voyage aussi par là.
  const laPorte = quiAttend((texte: string): boolean => {
    const suivie = suivreLaClasse(ctx, classe, texte);
    if (!suivie) return false;
    changer(suivie);
    prendreLaMain();
    rendre();
    return true;
  });
  const sauverLAppel = () => {
    if (appel) garderAppel(classe.code, { journal: appel.journal(), secret: appel.secret(), repondues });
  };
  const versLaSalle = () => {
    if (!appel) return;
    const [presents, inscrits] = appel.compte();
    envoyer(coeur, relais, moi.boite(), { v: 1, t: 'compte', seance: appel.seance(), presents, inscrits });
  };
  // Les apprenants l'apprennent sur le fil : leur téléphone montre « L'appel est ouvert », puis clos.
  const annoncer = () => {
    if (appel && classe.fil) annoncerLAppel(coeur, relais, classe.fil, appel.annonce(classe.fil, Date.now()));
  };
  const montrer = (quoi: 'rejoindre' | 'rien' | Ensemble) => {
    const { code } = classe;
    const quand = Date.now();
    envoyer(coeur, relais, moi.boite(), typeof quoi === 'string' ? { v: 1, t: 'montrer', code, quoi, quand } : { v: 1, t: 'ensemble', code, ...quoi, quand });
  };
  // Le prochain cours, dit à la classe sur le fil : c'est ainsi que les apprenants savent quand
  // revient l'appel, et que leur téléphone sait les jours sans cours. Il part à toute la classe et
  // remplace le précédent : il attend trente secondes, qu'on peut annuler (règle 6). Proposé à la
  // clôture, il part avec la feuille, quand la clôture ne s'annule plus.
  const finDeLaCloture = () => (appel?.close() ? (appel.cloture_a() ?? 0) + ANNULER_MS : 0);
  const preparerProchain = (c: Creneau) => {
    const part = Math.max(Date.now() + ANNULER_MS, finDeLaCloture());
    changer({ ...classe, prochainEnAttente: { ...c, part } });
  };
  const envoyerLeProchainALHeure = () => {
    const attente = classe.prochainEnAttente;
    if (!attente || Date.now() < attente.part || !classe.fil) return;
    const quand = Date.now();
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
    changer({ ...classe, role: 'adjoint', passations: [...(classe.passations ?? []), passation], passationEnAttente: undefined });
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
  // Une annonce part à toute la classe : trente secondes pour annuler (règle 6), puis elle part,
  // signée. Une nouvelle version ou un retrait date d'après la version qu'il remplace, même si
  // l'horloge de cet appareil retarde sur celle d'un autre responsable.
  const envoyerLAnnonceALHeure = () => {
    const attente = classe.annonceEnAttente;
    if (!attente || Date.now() < attente.part || !classe.fil) return;
    const avant = annoncesDeLaClasse.find((a) => a.id === attente.id);
    const quand = Math.max(Date.now(), (avant?.quand ?? 0) + 1);
    const creee = attente.creee ?? quand;
    const signee =
      attente.texte === undefined
        ? moi.retirer_annonce(classe.fil, attente.id, attente.auteur, creee, quand)
        : moi.publier_annonce(classe.fil, attente.id, creee, attente.texte, quand, arrivee(porte, quand));
    const a = lireAnnonce(coeur, classe.fil, signee, responsables())!;
    publierSurLeFil(coeur, relais, classe.fil, signee, a.arrivee);
    annoncesDeLaClasse = garderLaVersion(annoncesDeLaClasse, a) ?? annoncesDeLaClasse;
    noter({ ...classe, annonceEnAttente: undefined, annoncesDeLaClasse: annoncesDeLaClasse.map((x) => x.signee) });
  };
  const leFil = quiAttend((texte: string): boolean => {
    if (estUnDocument(texte)) return documents.recevoirDuFil(texte);
    const a = lireAnnonce(coeur, classe.fil!, texte, responsables());
    if (!a) return false;
    const ajour = garderLaVersion(annoncesDeLaClasse, a);
    if (!ajour) return true;
    annoncesDeLaClasse = ajour;
    noter({ ...classe, annoncesDeLaClasse: annoncesDeLaClasse.map((x) => x.signee) });
    if (vue.ecran === 'fil') rendre();
    return true;
  });
  // Les nouveaux horaires remplacent ceux de toute la classe : trente secondes pour annuler, puis
  // la porte qui les porte part, et les téléphones des apprenants la suivent.
  const changerLesHorairesALHeure = () => {
    const attente = classe.horairesEnAttente;
    if (!attente || Date.now() < attente.part) return;
    if (!estChef()) return changer({ ...classe, horairesEnAttente: undefined });
    const nouvelle = signerLaPorte(porte.responsables.map(enLigne), attente.matin, attente.apresMidi);
    publierPorte(coeur, relais, classe.code, nouvelle);
    changer({ ...classe, porte: nouvelle, portePubliee: Date.now(), horairesEnAttente: undefined });
  };

  // La feuille close part aux autres responsables quand sa clôture ne s'annule plus : chacun la
  // garde, pour la semaine de chaque apprenant.
  const partagerLaFeuille = () => {
    if (!appel?.definitive(Date.now())) return;
    const journal = appel.journal();
    if (dejaGardee(feuilles, journal)) return;
    const f = lireFeuille(coeur, classe.code, journal)!;
    const gardees = garderLaFeuille(feuilles, f, huitSemainesAvant());
    if (!gardees) return;
    for (const r of porte.responsables) if (r.cle !== moi.cle()) envoyerPourUnMois(coeur, relais, r.boite, { v: 1, t: 'feuille', code: classe.code, journal });
    feuilles = gardees;
    noter({ ...classe, feuilles, tuteursADire: tuteurs.aDire([...Object.keys(f.presents), ...f.absents]) });
  };

  // Un fichier arrive en morceaux, à côté de la justification ou du document qui porte sa clé. Celui
  // que plus rien ne cite, parce qu'on l'a retiré ou remplacé, s'efface d'ici.
  const attendus = fichiersAttendus(coeur, relais, () => void suivreLesFichiers());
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
    documents.fichiersLa(la);
    // Passé trente jours, la justification elle-même a quitté les relais : rien ne viendra plus.
    const manquants = justifications.filter((j) => j.justificatif && !j.arrive && Date.now() - j.quand <= TRENTE_JOURS_MS);
    attendus.suivre([...manquants.map((j) => j.justificatif!), ...documents.manquants()]);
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
    const texte = v.brouillon.trim();
    const erreur = phraseDuMessage(texte);
    if (erreur) return vers({ ...v, erreur });
    const quand = Date.now();
    const arrive = arrivee(porte, quand);
    envoyerUnMessage(coeur, relais, c.boite, classe.code, moi.ecrire_message(classe.code, c.cle, undefined, texte, quand, arrive), arrive);
    messages = [...messages, { de: moi.cle(), pour: c.cle, quand, arrivee: arrive, texte }];
    noter({ ...classe, messages });
    vers({ ...v, brouillon: '', erreur: undefined });
  };

  const adjoints = () => {
    const chef = chefActuel(ctx, classe);
    return porte.responsables.filter((r) => r.cle !== chef);
  };

  const proposerALaCloture = (a: Appel) => {
    const ce: Creneau = { date: a.date(), demi: a.demi() as Demi };
    const limite = plusJours(ce.date, -HUIT_SEMAINES);
    const cours = [...new Set([...(classe.cours ?? []), enTexte(ce)])].filter((t) => t >= limite).sort();
    classe = { ...classe, cours };
    preparerProchain(proposerLeProchain(cours.map(lireCreneau), ce));
  };

  // Chaque responsable republie la porte, les passations et les noms corrigés des responsables :
  // ils restent trente jours sur les relais.
  if (!classe.portePubliee || Date.now() - classe.portePubliee > UN_JOUR_MS) {
    const nomsCorriges = nomsDesResponsables(ctx, classe.code, classe.porte, classe.noms ?? []);
    for (const texte of [classe.porte, ...(classe.passations ?? []), ...nomsCorriges]) publierPorte(coeur, relais, classe.code, texte);
    const anciennes = enVigueur(annoncesDeLaClasse).filter((a) => Date.now() - a.quand > TROIS_SEMAINES_MS);
    if (classe.fil) for (const a of anciennes) publierSurLeFil(coeur, relais, classe.fil, a.signee, a.arrivee);
    // Les lettres entre responsables quittent les relais au bout de sept jours. Après une plus longue
    // absence, cet appareil dit ce qu'il sait, et ceux qui en savent plus lui répondent.
    if (classe.portePubliee && Date.now() - classe.portePubliee > SEPT_JOURS_MS) toutRedire();
    changer({ ...classe, portePubliee: Date.now() });
  }

  const lancer = () => {
    const maintenant = Date.now();
    const inscrits = membres()
      .map((m) => {
        const { prenom, nom } = nomActuel(m);
        return [prenom, nom, m.cle, m.boite].join('\t');
      })
      .join('\n');
    repondues = [];
    appel = coeur.Appel.ouvrir(classe.code, dateIso(maintenant), demiJournee(maintenant, porte.apres_midi), moi, inscrits, maintenant);
    sauverLAppel();
    envoyer(coeur, relais, moi.boite(), { v: 1, t: 'appel', code: classe.code, journal: appel.journal(), secret: appel.secret()! });
    annoncer();
    vue = { ecran: 'cours' };
    rendre();
  };

  const repondre = (presence: string, voie: 'reseau' | 'qr'): string | undefined => {
    let cle: string;
    try {
      cle = coeur.cle_de_la_presence(presence);
    } catch (e) {
      return codeDe(e);
    }
    const qui = membres().find((m) => m.cle === cle);
    // Chaque responsable de chaque classe reçoit les présences : seul celui qui tient l'appel de
    // la séance répond. La feuille dit « appel clos » avant de regarder la séance : on la regarde ici.
    if (!appel) return 'appel-clos';
    if (coeur.seance_de_la_presence(presence) !== appel.seance()) return 'autre-seance';
    // Les relais redonnent les présences de la semaine à chaque ouverture : chacune a une réponse.
    const fin = presence.slice(-16);
    if (voie === 'reseau' && repondues.includes(fin)) return undefined;
    if (qui) repondues = [...repondues.filter((x) => x !== fin), fin];
    const sienne = () => appel!.lignes().find((l) => l.cle === cle && l.etat === 'present');
    try {
      if (appel.recevoir(presence, voie, Date.now()) === 'nouvelle') versLaSalle();
    } catch (e) {
      // Déjà comptée, par le QR de son écran ou à la main, elle ne se refuse pas une fois l'appel clos.
      if (!sienne()) {
        if (qui) envoyer(coeur, relais, qui.boite, { v: 1, t: 'refus', seance: appel.seance(), raison: codeDe(e) });
        sauverLAppel();
        return codeDe(e);
      }
    }
    sauverLAppel();
    const ligne = sienne();
    if (qui && ligne) envoyer(coeur, relais, qui.boite, { v: 1, t: 'recu', seance: appel.seance(), quand: ligne.quand, par: nomFormateur() });
    return undefined;
  };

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

  // Une invitation d'adjoint se garde dès qu'elle est montrée ou envoyée, sept jours au plus. Son
  // rôle suit ce que le chef a coché.
  const garderInvitation = (v: Extract<Vue, { ecran: 'adjoint' }>) => {
    const encore = (classe.invitations ?? []).filter((i) => i.jeton !== v.jeton && Date.now() - i.quand < SEPT_JOURS_MS);
    changer({ ...classe, invitations: [...encore, { jeton: v.jeton, role: v.role, quand: Date.now() }] });
  };

  // Quitter un écran arrête ce qu'il tenait : le QR montré à la salle, la caméra, un document ouvert.
  const quitter = (pour: Vue) => {
    if (vue.ecran === 'inviter' && vue.montre && pour.ecran !== 'inviter') montrer('rien');
    if (vue.ecran === 'lire' && pour.ecran !== 'lire') couper();
    if (vue.ecran === 'page' && !(pour.ecran === 'page' && pour.page === vue.page)) vue.page.fermer?.();
    vue = pour;
  };
  const vers = (v: Vue) => {
    quitter(v);
    rendre();
  };

  // La caméra lit cinq images par seconde : un QR refusé n'est refusé qu'une fois, sans renvoyer
  // de refus à l'apprenant à chaque image.
  let dernierQrRefuse = '';
  const lirePresence = (texte: string) => {
    if (vue.ecran !== 'lire' || texte === dernierQrRefuse) return;
    const erreur = repondre(texte, 'qr');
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

  const gestes = {
    lancer,
    inviter: () => vers({ ecran: 'inviter', montre: false }),
    montrer: () => {
      if (vue.ecran !== 'inviter') return;
      montrer(vue.montre ? 'rien' : 'rejoindre');
      vers({ ecran: 'inviter', montre: !vue.montre });
    },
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
    classe: () => vers({ ecran: 'fil', brouillon: '' }),
    onglet: (c: HTMLElement) => vers(c.dataset.onglet === 'fil' ? { ecran: 'fil', brouillon: '' } : { ecran: c.dataset.onglet as 'suivi' | 'membres' }),
    ...suiviDesDocuments.gestes,
    publier: () => {
      if (vue.ecran !== 'fil' || classe.annonceEnAttente) return;
      const texte = vue.brouillon.trim();
      if (!texte) return vers({ ...vue, erreur: 'Écris ton annonce.' });
      // Le cœur refuserait de la signer au bout des trente secondes : on le dit tout de suite.
      if (tropLong(texte)) return vers({ ...vue, erreur: 'Cette annonce est trop longue : coupe-la en deux.' });
      const id = vue.modifie;
      const avant = annoncesDeLaClasse.find((a) => a.id === id);
      noter({ ...classe, annonceEnAttente: { id: avant?.id ?? coeur.nouvel_identifiant(), auteur: moi.cle(), creee: avant?.creee, texte, part: Date.now() + ANNULER_MS } });
      vers({ ecran: 'fil', brouillon: '' });
    },
    modifier: (c: HTMLElement) => {
      const a = annoncesDeLaClasse.find((x) => x.id === c.dataset.annonce);
      if (!a || a.auteur !== moi.cle()) return;
      vers({ ecran: 'fil', brouillon: a.texte, modifie: a.id });
      document.querySelector<HTMLTextAreaElement>('#annonce')?.focus();
    },
    retirer: (c: HTMLElement) => {
      const a = annoncesDeLaClasse.find((x) => x.id === c.dataset.annonce);
      if (!a || classe.annonceEnAttente) return;
      noter({ ...classe, annonceEnAttente: { id: a.id, auteur: a.auteur, creee: a.creee, part: Date.now() + ANNULER_MS } });
      rendre();
    },
    // Annuler rend le texte : on corrige, puis on publie de nouveau.
    annulerAnnonce: () => {
      const attente = classe.annonceEnAttente;
      noter({ ...classe, annonceEnAttente: undefined });
      if (attente?.texte === undefined) return rendre();
      const modifie = annoncesDeLaClasse.some((a) => a.id === attente.id) ? attente.id : undefined;
      vers({ ecran: 'fil', brouillon: attente.texte, modifie });
    },
    tuteurs: () => vers({ ecran: 'page', page: ecrans.tous(() => vers({ ecran: 'membres' })) }),
    prevenir: (c: HTMLElement) => ecrans.prevenir(c),
    copierLeMail: async (c: HTMLElement) => {
      const copie = await ecrans.copierLeMail(c);
      if (copie && vue.ecran === 'cours') vers({ ecran: 'cours', copie });
    },
    nommer: () => vers({ ecran: 'adjoint', jeton: nouveauJeton(), role: 'formateur', montre: false }),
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
    reglages: () => {
      if (estChef()) vers({ ecran: 'reglages' });
    },
    horaires: () => {
      if (estChef()) vers({ ecran: 'horaires' });
    },
    enregistrerHoraires: () => {
      if (vue.ecran !== 'horaires' || !estChef()) return;
      const { saisis, lus, erreur, heuresFausses } = lireLesHoraires();
      if (!lus) return vers({ ecran: 'horaires', saisis, erreur, heuresFausses });
      const [matin, apresMidi] = [lus.matin.join('-'), lus.apresMidi.join('-')];
      const inchanges = matin === porte.matin && apresMidi === porte.apres_midi;
      changer({ ...classe, horairesEnAttente: inchanges ? undefined : { matin, apresMidi, part: Date.now() + ANNULER_MS } });
      vers({ ecran: 'reglages' });
    },
    annulerHoraires: () => {
      changer({ ...classe, horairesEnAttente: undefined });
      rendre();
    },
    annulerPassation: () => {
      changer({ ...classe, passationEnAttente: undefined });
      rendre();
    },
    accepterAdjoint: (c: HTMLElement) => {
      const candidat = candidats().find((x) => x.qui.cle === c.dataset.cle);
      if (!candidat || !estChef()) return;
      const { prenom, nom, cle, boite } = candidat.qui;
      const nouvelle = signerLaPorte([...porte.responsables.map(enLigne), enLigne({ prenom, nom, role: candidat.role, cle, boite })]);
      publierPorte(coeur, relais, classe.code, nouvelle);
      changer({
        ...classe,
        porte: nouvelle,
        portePubliee: Date.now(),
        candidats: (classe.candidats ?? []).filter((x) => x.jeton !== candidat.jeton),
        invitations: (classe.invitations ?? []).filter((i) => i.jeton !== candidat.jeton),
      });
      documents.direTout();
      rendre();
    },
    nom: (c: HTMLElement) => vers({ ecran: 'nom', cle: c.dataset.cle! }),
    retour: () => {
      if (vue.ecran === 'conversation' && vue.retour === 'messages') {
        vue = { ecran: 'cours' };
        return nav.messages();
      }
      vers(
        vue.ecran === 'horaires'
          ? { ecran: 'reglages' }
          : vue.ecran === 'monNom'
            ? { ecran: 'moi' }
            : vue.ecran === 'adjoint' || vue.ecran === 'passer' || vue.ecran === 'reglages'
              ? { ecran: 'membres' }
              : { ecran: 'cours' },
      );
    },
    ici: () => {
      if ((vue.ecran !== 'nom' && vue.ecran !== 'lire') || !appel) return;
      appel.signer_ici(vue.cle, Date.now());
      sauverLAppel();
      versLaSalle();
      vers({ ecran: 'cours' });
    },
    retard: () => {
      if (vue.ecran !== 'nom' || !appel) return;
      appel.noter_retard(vue.cle, Date.now(), Date.now());
      sauverLAppel();
      vers({ ecran: 'cours' });
    },
    lireQr: () => {
      if (vue.ecran === 'nom') ouvrirLaCamera(vue.cle);
    },
    clore: () => {
      if (!appel) return;
      const [presents, absents] = appel.clore(Date.now());
      sauverLAppel();
      envoyer(coeur, relais, moi.boite(), { v: 1, t: 'clos', seance: appel.seance(), presents, absents, quand: Date.now() });
      annoncer();
      proposerALaCloture(appel);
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
      if (!appel) return;
      appel.annuler_cloture(Date.now());
      changer({ ...classe, prochainEnAttente: undefined });
      sauverLAppel();
      envoyer(coeur, relais, moi.boite(), { v: 1, t: 'reouvert', seance: appel.seance() });
      annoncer();
      versLaSalle();
      rendre();
    },
    mesCours: () => nav.mesCours(),
    messages: () => nav.messages(true),
    conversation: (c: HTMLElement) => vers({ ecran: 'conversation', cle: c.dataset.cle!, brouillon: '', retour: 'cours' }),
    sesPresences: () => {
      const depart = vue;
      const qui = depart.ecran === 'conversation' && membres().find((m) => m.cle === depart.cle);
      if (!qui) return;
      const page = sesPresences({
        qui: nomDe(nomActuel(qui)),
        entree: dateIso(qui.quand),
        sait: () => ceQueSaitLaClasse(qui.cle),
        justifications: () => justifications.filter((j) => j.cle === qui.cle),
        fichier: (texte) => coeur.lire_fichier(texte),
        lire: async (texte) => {
          const octets = await lireLeFichier(coeur.lire_fichier(texte).empreinte);
          if (!octets) await suivreLesFichiers();
          return octets;
        },
        tuteur: () => tuteurs.de(qui.cle)?.mail,
        ouvrirLeTuteur: () => vers({ ecran: 'page', page: ecrans.un(qui.cle, () => vers({ ecran: 'page', page })) }),
        entreprise: (a, copie) => ecrans.entreprise(qui.cle, a, copie),
        prevenir: ecrans.prevenir,
        copierLeMail: ecrans.copierLeMail,
        faits: () => faits(relais),
        redessiner: () => rendre(),
        retour: () => vers(depart),
      });
      vers({ ecran: 'page', page });
    },
    envoyerMessage: () => envoyerLeMessage(),
    moi: () => vers({ ecran: 'moi' }),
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

  const MENU = `<nav class="menu" aria-label="Entrées"><a href="#" data-geste="classe">Classe</a><a href="#" data-geste="messages">Messages</a><a href="#" data-geste="mesCours">Mes cours</a><a href="#" data-geste="moi">Moi</a></nav>`;
  const barre = (maintenant: number, ouvert: boolean) =>
    `<header class="barre${ouvert ? ' maintenant' : ''}"><h1 class="barre-titre" tabindex="-1">${esc(porte.centre)}</h1><span class="mono">${jour(maintenant)} · ${heure(maintenant)}</span></header>`;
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
    const touche = n === 0
      ? `<button class="touche" data-geste="inviter">${ic('qr-code', 'ic-24')}<span>Inviter des apprenants</span></button>`
      : `<button class="touche" data-geste="lancer">${ic('qr-code', 'ic-24')}<span>Lancer l’appel</span></button>`;
    afficher(
      'tel',
      porte.nom,
      `${barre(maintenant, false)}${MENU}
       <main class="page">
         <section class="reponse">${ic('users', 'ic-32')}<div>
           <h2 class="tres-gros">${esc(porte.nom)}</h2>
           <p class="mono">${demi === 'matin' ? 'Matin' : 'Après-midi'}, ${horaire(debut)} à ${horaire(fin)} · ${pluriel(n, 'apprenant')}</p>
         </div></section>
         ${aSuivre([ligneDesDemandes(), ...lignesDesCandidats(), ...suiviDesDocuments.aSuivre(), ...lignesDesNonLus(messages, nomDeLaCle)])}
       </main>
       <footer class="bas"><div class="gestes">${touche}</div>${faits(relais)}</footer>`,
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
           <button class="btn" data-geste="montrer">${ic('projector')}${v.montre ? 'Arrêter de montrer' : 'Montrer à la salle'}</button>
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
      .map((m) => ({ ...nomActuel(m), avant: nomDe(m), corrige: nomDe(nomActuel(m)) !== nomDe(m), quand: m.quand }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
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
         ${liste.length ? `<section class="bloc"><p class="etiquette">${pluriel(liste.length, 'apprenant')}</p><div class="liste">${liste
           .map((m) => `<div class="rangee"><div><b>${esc(nomDe(m))}</b><span class="mono">${m.corrige ? `avant : ${esc(m.avant)} · ` : ''}depuis le ${jour(m.quand)}</span></div></div>`)
           .join('')}</div></section>` : ''}
         ${suivis ? `<div class="liste"><button class="rangee" id="tuteurs" data-geste="tuteurs"><div><b>${pluriel(suivis, 'tuteur')}</b></div>${ic('chevron-right')}</button></div>` : ''}
         <div class="note-gestes">
           <button class="btn" data-geste="inviter">${ic('qr-code')}Inviter des apprenants</button>
           ${liste.length ? `<button class="btn" data-geste="tuteurs">${ic('mail')}Inviter un tuteur</button>` : ''}
           ${estChef() ? `<button class="btn" data-geste="nommer">${ic('plus')}Nommer un adjoint</button>` : ''}
           ${estChef() ? `<button class="btn" data-geste="reglages">${ic('settings-2')}Réglages</button>` : ''}
         </div>
         ${estChef() && adjoints().length && !attente ? `<section class="bloc"><p class="etiquette">La fin</p><div class="note-gestes"><button class="btn" data-geste="passer">${ic('switch')}Passer la main</button></div></section>` : ''}`,
      `<div class="gestes">${retour}</div>${faits(relais)}`,
    );
  };

  // La fenêtre « Classe » : ses onglets, ceux qui marchent déjà. Présences et Documentation
  // viendront avec leurs étapes.
  const ONGLETS = [
    ['fil', 'Fil'],
    ['suivi', 'Suivi'],
    ['membres', 'Membres'],
  ] as const;
  const fenetreClasse = (onglet: (typeof ONGLETS)[number][0], contenu: string, bas: string) =>
    afficher(
      'tel',
      ONGLETS.find(([id]) => id === onglet)![1],
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Classe</h1><span class="mono">${esc(porte.nom)}</span></header>
       <nav class="onglets" aria-label="Dans la classe">${ONGLETS.map(([id, nom]) => `<a href="#" data-geste="onglet" data-onglet="${id}"${id === onglet ? ' class="ici" aria-current="page"' : ''}>${nom}</a>`).join('')}</nav>
       <main class="page">${contenu}</main>
       <footer class="bas">${bas}</footer>`,
      gestes,
    );

  // Le fil : les annonces en vigueur, avec leurs gestes, puis la sienne à écrire. Une annonce
  // écrite en dehors des heures de la classe arrive à l'ouverture suivante : la touche le dit.
  const auteurDe = (a: AnnonceDeLaClasse) => porte.responsables.find((r) => r.cle === a.auteur);
  const ecranFil = (v: Extract<Vue, { ecran: 'fil' }>) => {
    const maintenant = Date.now();
    const attente = classe.annonceEnAttente;
    const gestesDe = (a: AnnonceDeLaClasse) =>
      attente
        ? ''
        : `${a.auteur === moi.cle() ? `<button class="btn" data-geste="modifier" data-annonce="${esc(a.id)}">${ic('pencil')}Modifier</button>` : ''}<button class="btn" data-geste="retirer" data-annonce="${esc(a.id)}">${ic('trash')}Retirer</button>`;
    const notes = enVigueur(annoncesDeLaClasse)
      .map((a) => {
        const r = auteurDe(a);
        return noteHtml(a, r ? nomDe(nomActuel(r)) : 'Un responsable', r?.role ?? '', gestesDe(a), maintenant);
      })
      .join('');
    const arrive = arrivee(porte, maintenant);
    const horsDesHeures = arrive > maintenant;
    const contenu = attente
      ? `<div class="liste"><div class="rangee"><div><b>${attente.texte === undefined ? 'L’annonce sera retirée' : 'Ton annonce'}</b><span class="mono">part à la classe dans ${Math.max(1, Math.ceil((attente.part - maintenant) / 1000))}\u00a0s</span></div><button class="btn" data-geste="annulerAnnonce">${ic('undo')}Annuler</button></div></div>`
      : `<div class="bloc"><label class="champ-nom" for="annonce">${v.modifie ? 'Ton annonce, à modifier' : 'Ton annonce à la classe'}</label>
         <textarea id="annonce" class="champ${v.erreur ? ' faux' : ''}" rows="3"${v.erreur ? ' aria-describedby="erreur-annonce"' : ''}>${esc(v.brouillon)}</textarea>
         ${v.erreur ? `<p class="erreur" id="erreur-annonce">${ic('info-box')}<span>${esc(v.erreur)}</span></p>` : ''}</div>`;
    const touche = attente
      ? ''
      : `<button class="touche" data-geste="publier">${ic('megaphone', 'ic-24')}<span>${v.modifie ? 'Modifier' : 'Publier'}${horsDesHeures ? `<small>arrivera ${aQuelMoment(arrive, maintenant)}</small>` : ''}</span></button>`;
    const ligne = horsDesHeures && !relais.attend ? `<p class="faits"><span>${jour(maintenant)}, ${heure(maintenant)} · rouvre ${aQuelMoment(arrive, maintenant)}</span></p>` : faits(relais);
    fenetreClasse(
      'fil',
      `${notes || '<p class="mono">Pas encore d’annonce.</p>'}<div style="flex: 1"></div>${contenu}`,
      `<div class="gestes">${retour}${touche}</div>${ligne}`,
    );
    const champ = document.querySelector<HTMLTextAreaElement>('#annonce');
    if (!champ) return;
    champ.oninput = () => {
      if (vue.ecran === 'fil') vue = { ...vue, brouillon: champ.value, erreur: undefined };
    };
  };

  const ecranSuivi = () => {
    const { contenu, touche } = suiviDesDocuments.suivi();
    fenetreClasse('suivi', contenu, `<div class="gestes">${retour}${touche}</div>${faits(relais)}`);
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

  // Les réglages ne montrent que ce qui marche déjà : les horaires. Les interrupteurs de la maquette
  // (l'identité, les documents, le suivi) viendront avec leurs fonctions.
  const ecranReglages = () => {
    const attente = classe.horairesEnAttente;
    const texte = (matin: string, apresMidi: string) =>
      [matin, apresMidi].map((h) => h.split('-').map(horaire).join(' à ')).join(' · ');
    const ligne = attente
      ? `<div class="rangee"><div><b>Les horaires</b><span class="mono">${texte(attente.matin, attente.apresMidi)} · dans ${Math.max(1, Math.ceil((attente.part - Date.now()) / 1000))}\u00a0s</span></div><button class="btn" data-geste="annulerHoraires">${ic('undo')}Annuler</button></div>`
      : `<button class="rangee" data-geste="horaires"><div><b>Les horaires</b><span class="mono">${texte(porte.matin, porte.apres_midi)}</span></div>${ic('chevron-right')}</button>`;
    afficher(
      'tel',
      'Réglages',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Réglages</h1><span class="mono">${esc(porte.nom)} · chef</span></header>
       <main class="page">
         <div class="liste">${ligne}</div>
         <p class="mono">Seul le chef voit cet écran.</p>
       </main>
       <footer class="bas"><div class="gestes">${retour}</div>${faits(relais)}</footer>`,
      gestes,
    );
  };

  const ecranHoraires = (v: Extract<Vue, { ecran: 'horaires' }>) => {
    const actuels: Horaires = { matin: porte.matin.split('-') as [string, string], apresMidi: porte.apres_midi.split('-') as [string, string] };
    afficher(
      'tel',
      'Horaires',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Horaires</h1><span class="mono">${esc(porte.nom)} · chef</span></header>
       <main class="page">
         ${champsDesHoraires(v.saisis ?? actuels, v.erreur, v.heuresFausses)}
         <p class="mono">Les responsables et les apprenants de la classe verront les nouveaux horaires.</p>
       </main>
       <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="enregistrerHoraires">${ic('check', 'ic-24')}<span>Enregistrer</span></button></div>${faits(relais)}</footer>`,
      gestes,
    );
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

  const liste = (a: Appel, maintenant: number) => {
    const lignes = a.lignes();
    const manquent = lignes.filter((l) => l.etat !== 'present');
    const ont = lignes.filter((l) => l.etat === 'present').sort((x, y) => y.quand - x.quand);
    const [presents, inscrits] = a.compte();
    const comment = (l: (typeof lignes)[number]) => (l.voie === 'ici' ? 'sur ton téléphone · ' : l.voie === 'qr' ? 'QR lu · ' : '');
    afficher(
      'tel',
      'L’appel',
      `${barre(maintenant, true)}${MENU}
       <main class="page">
         <section class="bloc">
           <div><h2 class="tres-gros" tabindex="-1">${presents} sur ${inscrits}</h2><p class="mono">${esc(porte.nom)} · l’appel est ouvert</p></div>
           ${paves(presents, inscrits)}
         </section>
         ${manquent.length ? `<section class="bloc"><p class="etiquette">Pas encore signé</p><div class="liste">${manquent
           .map((l) => `<button class="rangee" data-geste="nom" data-cle="${l.cle}"><div><b>${esc(l.prenom)} ${esc(l.nom)}</b>${l.retard ? `<span class="mono">retard noté à ${heureCourte(l.retard)}</span>` : ''}</div>${ic('chevron-right')}</button>`)
           .join('')}</div></section>` : ''}
         ${ont.length ? `<section class="bloc"><p class="etiquette">Ont signé</p><div class="liste">${ont
           .map((l) => `<div class="rangee faite"><div><b>${esc(l.prenom)} ${esc(l.nom)}</b></div><span class="mono">${comment(l)}${heureCourte(l.quand)}</span></div>`)
           .join('')}</div></section>` : ''}
       </main>
       <footer class="bas"><div class="gestes"><button class="touche" data-geste="clore">${ic('check', 'ic-24')}<span>Clore et signer<small>${pluriel(presents, 'présent')} · ${pluriel(inscrits - presents, 'absent')}</small></span></button></div>${faits(relais, 'Ton ordinateur montre le QR à la salle')}</footer>`,
      gestes,
    );
  };

  const nom = (a: Appel, cle: string) => {
    const l = a.lignes().find((x) => x.cle === cle);
    if (!l) return;
    afficher(
      'tel',
      `${l.prenom} ${l.nom}`,
      `<header class="barre maintenant"><h1 class="barre-titre" tabindex="-1">${esc(l.prenom)} ${esc(l.nom)}</h1><span class="mono">pas encore signé</span></header>
       <main class="page"><div class="liste">
         <button class="rangee" data-geste="ici">${ic('smartphone', 'ic-24')}<div><b>Signer sur mon téléphone</b><span class="mono">sans téléphone</span></div>${ic('chevron-right')}</button>
         <button class="rangee" data-geste="lireQr">${ic('qr-code', 'ic-24')}<div><b>Lire son QR</b><span class="mono">sans réseau</span></div>${ic('chevron-right')}</button>
         <button class="rangee" data-geste="retard">${ic('clock', 'ic-24')}<div><b>Noter un retard</b><span class="mono">l’heure s’écrit sur la feuille</span></div>${ic('chevron-right')}</button>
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
         ${v.sansCamera ? `<div class="liste"><button class="rangee" data-geste="ici">${ic('smartphone', 'ic-24')}<div><b>Signer sur mon téléphone</b><span class="mono">à la place de son QR</span></div>${ic('chevron-right')}</button></div>` : ''}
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

  const apres = (a: Appel, maintenant: number, copie = '') => {
    const lignes = a.lignes();
    const [presents, inscrits] = a.compte();
    const cloture = a.cloture_a() ?? maintenant;
    const reste = Math.ceil((cloture + ANNULER_MS - maintenant) / 1000);
    const absents = lignes.filter((l) => l.etat === 'absent');
    afficher(
      'tel',
      'Clos et signé',
      `${barre(maintenant, false)}${MENU}
       <main class="page">
         <section class="reponse">${ic('checkbox-on', 'ic-32')}<div>
           <h2 class="tres-gros" tabindex="-1">Clos et signé</h2>
           <p class="mono">${esc(porte.nom)} · ${heure(cloture)} · ${pluriel(presents, 'présent')}, ${pluriel(inscrits - presents, 'absent')}</p>
         </div></section>
         ${ligneDuProchain(maintenant, reste > 0)}
         ${aSuivre([
           ligneDesDemandes(),
           ...lignesDesCandidats(),
           ...suiviDesDocuments.aSuivre(),
           ...lignesDesNonLus(messages, nomDeLaCle),
           ...absents.map((l) => {
             const c: Creneau = { date: a.date(), demi: a.demi() as Demi };
             const j = justifications.find((x) => x.cle === l.cle && pareil(x, c));
             // Une clôture qui s'annule encore n'a prévenu personne : ni les tuteurs, ni leur entreprise.
             const mail = reste > 0 ? undefined : ecrans.entreprise(l.cle, c, copie);
             const etats = [`une absence ce ${c.demi === 'matin' ? 'matin' : 'après-midi'}`, ...(j ? [`justifiée : ${leMotif(j.motif)}`] : []), ...(mail?.prepare ? [mail.prepare] : [])];
             return `<div class="rangee"><div><b>${esc(l.prenom)} ${esc(l.nom)}</b><span class="mono">${esc(etats.join(' · '))}</span></div>${mail?.bouton ?? ''}</div>`;
           }),
         ])}
       </main>
       <footer class="bas">${reste > 0 ? `<div class="gestes"><button class="btn retour" data-geste="annuler">${ic('undo', 'ic-20')}Annuler la clôture · ${reste} s</button></div>` : ''}${faits(relais, reste > 0 ? 'La feuille part au registre public dans 30 secondes' : `Feuille close · empreinte ${a.empreinte().slice(0, 12)}`)}</footer>`,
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
    const a = annoncesDeLaClasse.find((x) => x.id === id && !x.retiree);
    if (!a) return 'en réponse à une annonce';
    return `en réponse à ${a.auteur === moi.cle() ? 'ton annonce' : 'l’annonce'} du ${jour(a.arrivee)}`;
  };
  // Les présences d'un apprenant, telles que les disent les feuilles closes de la classe.
  const ceQueSaitLaClasse = (cle: string) => {
    const creneau = (ms: number): Creneau => ({ date: dateIso(ms), demi: demiJournee(ms, porte.apres_midi) });
    const prochain = classe.prochain && { annonce: creneau(classe.prochain.quand), cours: { date: classe.prochain.date, demi: classe.prochain.demi as Demi } };
    return ceQueDisentLesFeuilles(feuilles, cle, creneau(Date.now()), prochain, justifications.filter((j) => j.cle === cle));
  };
  const saSemaine = (cle: string) => {
    const sait = ceQueSaitLaClasse(cle);
    const toutes = absences(sait, true).length;
    const aJustifier = absences(sait).length;
    const combien = !toutes
      ? 'aucune absence'
      : !aJustifier
        ? `${pluriel(toutes, 'absence')} ${toutes > 1 ? 'justifiées' : 'justifiée'}`
        : aJustifier < toutes
          ? `${pluriel(toutes, 'absence')}, ${pluriel(toutes - aJustifier, 'justifiée')}`
          : pluriel(toutes, 'absence');
    return `<div class="liste"><button class="rangee" data-geste="sesPresences" aria-label="Ses présences. Cette semaine : ${combien}"><div><b>Sa semaine</b><span class="mono">${combien}</span></div>${dixHtml(sait)}${ic('chevron-right')}</button></div>`;
  };
  const ecranConversation = (v: Extract<Vue, { ecran: 'conversation' }>) => {
    const c = correspondants().find((x) => x.cle === v.cle);
    if (!c) return avant(Date.now());
    const lus = marquerLus(messages, v.cle);
    if (lus) {
      messages = lus;
      noter({ ...classe, messages });
    }
    const maintenant = Date.now();
    const arrive = arrivee(porte, maintenant);
    afficherConversation({
      qui: c.nom,
      sous: porte.nom,
      haut: c.role ? '' : saSemaine(c.cle),
      bulles: bullesHtml(avec(messages, v.cle, maintenant), moi.cle(), reponseA, maintenant),
      libelle: 'Ton message',
      brouillon: v.brouillon,
      erreur: v.erreur,
      arrive,
      horsDesHeures: relais.attend ? '' : `<p class="faits"><span>${jour(maintenant)}, ${heure(maintenant)} · rouvre ${aQuelMoment(arrive, maintenant)}</span></p>`,
      faits: faits(relais),
      gestes,
      saisie: (texte) => {
        if (vue.ecran === 'conversation') vue = { ...vue, brouillon: texte, erreur: undefined };
      },
    });
  };

  const rendre = () => {
    if (arrete || !nav.affichee()) return;
    const maintenant = Date.now();
    if (vue.ecran === 'conversation') return ecranConversation(vue);
    if (vue.ecran === 'page') return vue.page.rendre();
    if (vue.ecran === 'moi') return afficherMoi(porte.nom, nomActuel(maLigne()), classe.nomEnAttente, POUR_LA_CLASSE, faits(relais), gestes);
    if (vue.ecran === 'monNom') return afficherNom(porte.nom, vue, vue.erreurs ?? {}, POUR_LA_CLASSE, faits(relais), gestes);
    if (vue.ecran === 'prochain') return ecranProchain(vue);
    if (vue.ecran === 'adjoint') return ecranAdjoint(vue);
    if (vue.ecran === 'passer') return ecranPasser(vue);
    if (vue.ecran === 'reglages') return ecranReglages();
    if (vue.ecran === 'horaires') return ecranHoraires(vue);
    if (vue.ecran === 'inviter') return inviter(vue);
    if (vue.ecran === 'accepter') return ecranAccepter(vue);
    if (vue.ecran === 'membres') return ecranMembres();
    if (vue.ecran === 'fil') return ecranFil(vue);
    if (vue.ecran === 'suivi') return ecranSuivi();
    if (vue.ecran === 'nom' && appel && !appel.close()) return nom(appel, vue.cle);
    if (vue.ecran === 'lire' && appel && !appel.close()) return lireQr(vue);
    const autreDemi = appel && (appel.date() !== dateIso(maintenant) || appel.demi() !== demiJournee(maintenant, porte.apres_midi));
    if (!appel || (appel.close() && autreDemi)) return avant(maintenant);
    if (appel.close()) return apres(appel, maintenant, vue.ecran === 'cours' ? vue.copie : undefined);
    return liste(appel, maintenant);
  };

  // Ce que la classe dit de maintenant : l'appel ouvert, puis le cours de maintenant, connu par son
  // appel clos, par le prochain cours annoncé, ou par l'habitude (le mardi matin, c'est BTS SIO 2).
  const moment = (): Moment => {
    const ici = creneauDuMoment();
    const [debut, fin] = bornes(ici, porte);
    if (appel && !appel.close()) return { urgence: 2, prochain: debut };
    const prevu = classe.prochainEnAttente ?? classe.prochain;
    const prochain = prevu && { date: prevu.date, demi: prevu.demi as Demi };
    const fait = appel?.date() === ici.date && appel.demi() === ici.demi;
    const jourDe = (c: Creneau) => enJour(c.date).getDay();
    const habitude = (!prochain || rang(prochain) < rang(ici)) && (classe.cours ?? []).map(lireCreneau).some((c) => c.demi === ici.demi && jourDe(c) === jourDe(ici) && c.date < ici.date);
    if (Date.now() < fin && (fait || (prochain && rang(prochain) === rang(ici)) || habitude)) return { urgence: 1, prochain: debut };
    return { urgence: 0, prochain: prochain && rang(prochain) > rang(ici) ? bornes(prochain, porte)[0] : undefined };
  };

  const laBoite = quiAttend((l: Lettre): boolean => {
    if (l.t === 'presence') {
      repondre(l.presence, 'reseau');
    } else if (l.t === 'entree' && l.code === classe.code) {
      let demande;
      try {
        demande = coeur.lire_demande(classe.code, l.demande);
      } catch {
        return true; // Une demande mal signée ne s'affiche pas.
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
      // Sans un jeton que le chef a donné, il y a sept jours au plus, la demande ne s'affiche pas.
      const invitation = (classe.invitations ?? []).find((i) => i.jeton === l.jeton && Date.now() - i.quand < SEPT_JOURS_MS);
      if (!invitation || !estChef()) return true;
      let qui;
      try {
        qui = coeur.lire_demande(classe.code, l.demande);
      } catch {
        return true;
      }
      if (responsables().includes(qui.cle) || candidats().some((c) => c.qui.cle === qui.cle)) return true;
      changer({ ...classe, candidats: [...(classe.candidats ?? []), { demande: l.demande, role: invitation.role, jeton: l.jeton }] });
    } else if (l.t === 'feuille' && l.code === classe.code) {
      if (dejaGardee(feuilles, l.journal)) return true;
      const f = lireFeuille(coeur, classe.code, l.journal);
      // Seul un responsable de la classe tient un appel : la feuille d'un autre ne compte pas.
      if (!f || !responsables().includes(f.par)) return false;
      const gardees = garderLaFeuille(feuilles, f, huitSemainesAvant());
      if (!gardees) return true;
      feuilles = gardees;
      noter({ ...classe, feuilles });
      if (vue.ecran === 'conversation') rendre();
    } else if (l.t === 'justification' && l.code === classe.code) {
      const j = lireJustification(coeur, classe.code, l.justification);
      // Seul un apprenant de la classe justifie ses absences.
      if (!j || !membres().some((m) => m.cle === j.cle)) return false;
      const gardees = garderLaJustification(justifications, j);
      if (!gardees) return true;
      justifications = gardees;
      noter({ ...classe, justifications, tuteursADire: tuteurs.aDire([j.cle]) });
      void suivreLesFichiers();
      if (vue.ecran === 'conversation') rendre();
    } else if (l.t === 'message' && l.code === classe.code) {
      const m = lireMessage(coeur, classe.code, l.message, moi.cle(), correspondants().map((c) => c.cle));
      if (!m) return false;
      if (dejaGarde(messages, m)) return true;
      messages = [...messages, m.de === moi.cle() ? m : { ...m, nouveau: true }];
      noter({ ...classe, messages });
      nav.messagesChangent();
      if (vue.ecran === 'conversation') rendre();
    } else if (l.t === 'signature' && l.code === classe.code) {
      return documents.recevoirUneSignature(l);
    } else if (l.t === 'contreseing' && l.code === classe.code) {
      return documents.recevoirUnContreseing(l);
    } else if (l.t === 'responsables' && l.code === classe.code) {
      const lettre = ouvrirLaLettre(ctx, classe, l);
      if (!lettre) return false;
      if (lettre.contenu.t === 'documents') {
        documents.recevoirDUnResponsable(lettre.contenu.documents);
        return true;
      }
      if (lettre.contenu.t === 'mail') {
        const { cle, date, demi } = lettre.contenu;
        tuteurs.garderLeMail({ cle, date, demi, par: lettre.de, quand: lettre.quand });
        rendre();
        return true;
      }
      const fusion = fusionner(ctx, classe, lettre);
      if (!fusion) return true;
      const { de, quand } = lettre;
      const tuteursDAvant = classe.tuteurs;
      if (etatChange(classe, fusion.classe)) changer(fusion.classe, false);
      tuteurs.finir(tuteursDAvant);
      if (fusion.recu && quand > (derniersEtats.get(de)?.quand ?? 0)) derniersEtats.set(de, { quand, etat: fusion.recu });
      // Il vient d'écrire à tous exactement ce que sait cet appareil.
      const partageLe = Math.min(quand, Date.now());
      if (fusion.recu && !aDeQuoiRepondre(classe, fusion.recu) && partageLe > (classe.partageLe ?? 0)) noter({ ...classe, partageLe });
      prendreLaMain();
    } else {
      return true;
    }
    if (vue.ecran === 'cours' || vue.ecran === 'accepter' || vue.ecran === 'membres' || vue.ecran === 'page') rendre();
    return true;
  });
  arrets.push(recevoir(coeur, relais, moi, laBoite.lire));
  void suivreLesFichiers();
  arrets.push(ecouterLaPorte(coeur, relais, classe.code, laPorte.lire));
  if (classe.fil) arrets.push(ecouterLeFil(coeur, relais, classe.fil, leFil.lire));
  let vuJusqua = Date.now();
  const chaqueSeconde = setInterval(() => {
    // Un message écrit en dehors des heures de la classe se montre à son heure d'arrivée.
    const arrive = messages.some((m) => m.arrivee > vuJusqua && m.arrivee <= Date.now());
    vuJusqua = Date.now();
    if (arrive) {
      nav.messagesChangent();
      if (vue.ecran === 'cours' || vue.ecran === 'conversation') rendre();
    }
    partagerLaFeuille();
    const annonce = classe.annonceEnAttente;
    envoyerLAnnonceALHeure();
    if (annonce && vue.ecran === 'fil') rendre();
    const avant = classe.prochainEnAttente;
    const passation = classe.passationEnAttente;
    const horaires = classe.horairesEnAttente;
    const monNom = classe.nomEnAttente;
    const arretDUnPartage = classe.arretsEnAttente?.length;
    const envoiDeDocument = classe.envoiEnAttente || classe.retraitEnAttente;
    repondreAuxResponsables();
    tuteurs.chaqueSeconde();
    documents.chaqueSeconde();
    envoyerLeProchainALHeure();
    passerLaMainALHeure();
    changerLesHorairesALHeure();
    envoyerMonNomALHeure();
    if (monNom && vue.ecran === 'moi') rendre();
    if (horaires && vue.ecran === 'reglages') rendre();
    const decompte = (appel?.close() && !appel.definitive(Date.now() - 2000)) || avant;
    if (decompte && vue.ecran === 'cours') rendre();
    if (passation && vue.ecran === 'membres') rendre();
    if ((arretDUnPartage || envoiDeDocument) && vue.ecran === 'page') rendre();
    if (envoiDeDocument && vue.ecran === 'suivi') rendre();
  }, 1000);
  envoyerLeProchainALHeure();
  passerLaMainALHeure();
  changerLesHorairesALHeure();
  envoyerMonNomALHeure();
  envoyerLAnnonceALHeure();
  partagerLaFeuille();
  tuteurs.chaqueSeconde();
  documents.chaqueSeconde();
  void documents.reprendre();

  return {
    code,
    rendre,
    revenir: () => quitter({ ecran: 'cours' }),
    aLEntree: () => vue.ecran === 'cours',
    moment,
    // Un redessin pendant qu'on tape son nom remettrait celui d'avant dans les champs.
    reseau: () => {
      if (vue.ecran !== 'lire' && vue.ecran !== 'monNom') rendre();
    },
    correspondances: () => correspondants().map(({ boite: _, ...correspondant }) => ({ correspondant, fil: avec(messages, correspondant.cle) })),
    conversation: (cle: string) => vers({ ecran: 'conversation', cle, brouillon: '', retour: 'messages' }),
    arreter: () => {
      arrete = true;
      if (vue.ecran === 'lire' && nav.affichee()) couper();
      if (vue.ecran === 'page') vue.page.fermer?.();
      attendus.suivre([]);
      for (const fin of arrets) fin();
      clearInterval(chaqueSeconde);
    },
  };
}
