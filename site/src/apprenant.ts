// Le téléphone de l'apprenant, dans une classe : attendre d'être accepté, puis signer sa présence.
// Il apprend sur le fil de la classe que l'appel est ouvert, puis clos, et le prochain cours.
// Sans réseau, il ne peut pas savoir si l'appel est ouvert : la touche « Signer ma présence »
// reste là pendant les heures de la classe. Sans réponse au bout de dix secondes, l'écran montre
// seul le QR à tendre au formateur.

import { etatDuJustificatif, garderLaJustification, lAbsence, lireJustification } from './absences';
import { type AnnonceDeLaClasse, enVigueur, garderLaVersion, lireAnnonce, noteHtml, relireLesAnnonces, toucheEcouter } from './annonces';
import { garderLAppel, lireUnAppel } from './appels';
import { couper, poser, viser } from './camera';
import { type Moment, type Navigation, type Suivi, titreDesClasses } from './classes';
import { type Contexte, faits, nomDe } from './contexte';
import { type Creneau, type Demi, arrivee, bornes, enJour, estArrive, joursEntre, ouvre, pareil, plusJours, rang, sansCours } from './creneaux';
import { lesDemandesRecues } from './demandes-recues';
import { avantLe, enRetard, estUnEnvoi, garderDeQuoiLire, leSuit, lireLeTexte, parUrgence, sorteEtPoids } from './documents';
import { lesDocumentsRecus } from './documents-recus';
import { type Erreurs, nomTape } from './entree';
import { IDENTITE_A_VERIFIER, garderLIdentite, lireIdentite, memeNom } from './identite';
import { type AnnonceGardee, type ClasseGardee, type CorrectionRecue, type JustificationGardee, type PresenceGardee, type Relance, classes, ecrire, estRelie, garderClasse, lire, mesAppareils, oublierClasse, plusieursAppareils } from './etat';
import type { FichierJoint } from './joindre';
import { texteADire } from './liens';
import { type Lettre, ecouterLaPorte, ecouterLeFil, envoyer, envoyerPourUnMois, envoyerUnMessage, quiAttend, recevoir } from './lettres';
import { maRecherche } from './ma-recherche';
import { type MessageGarde, afficherConversation, avec, bullesHtml, dejaGarde, lignesDesNonLus, lireMessage, marquerLus, nonLus, phraseDuMessage } from './messages';
import { type PourQui, afficherMoi, afficherNom, gestesDesAppareils, ligneDeLaPhrase, unSeRetire } from './moi';
import { type Page, charger, ouvrirLeLien } from './pages';
import { laSemaineDu, taRecherche } from './recherche';
import { JOINDRE_MS } from './relais';
import { nomCorrige, porteAJour, suivreLaClasse } from './responsables';
import { type CeQueSaitLeTelephone, absences, ajusterLaSemaine, lAbsenceDuJour, semaineHtml, toutesLesAbsences } from './semaine';
import { lesSupportsRecus } from './supports-recus';
import { enumerer, phrase } from './textes';
import { ecouter } from './voix';
import { aQuelMoment, afficher, dateIso, demiJournee, esc, heure, horaire, horloge, ic, installable, installer, jour, lAppareil, sousLeDoigt, surIPhone, surLEcranDAccueil } from './vue';

type Vue =
  | { ecran: 'jour' }
  | { ecran: 'signer'; chiffres: string; erreur?: string; erreurQr?: string; sansCamera?: boolean }
  | { ecran: 'sans-reseau' }
  | { ecran: 'moi' }
  | { ecran: 'nom'; prenom: string; nom: string; erreurs?: Erreurs }
  | { ecran: 'classe' }
  | { ecran: 'messages' }
  | { ecran: 'conversation'; cle: string; brouillon: string; annonce?: string; erreur?: string; retour: Vue }
  | { ecran: 'page'; page: Page };

interface Prochain extends Creneau {
  quand: number;
  par: string;
}

/// Ce qu'on attend de lui : son titre, où il en est, et le geste qui le fait.
interface Du {
  titre: string;
  etat: string[];
  icone: string;
  reponse: string;
  touche: string;
  geste: string;
}

const SANS_REPONSE_MS = 10_000;
// Les présences signées, les annonces de l'appel, ce qu'un formateur a corrigé et les absences
// justifiées se gardent huit semaines : de quoi dessiner « Mes présences ».
const HUIT_SEMAINES = 56;
const UNE_SEMAINE = 7;
// Safari efface les données d'un site après sept jours sans visite (docs/mesures.md).
const SANS_VISITE_JOURS = 7;
const MENU = `<nav class="menu" aria-label="Entrées"><a href="#" data-geste="classe">Classe</a><a href="#" data-geste="messages">Messages</a><a href="#" data-geste="documents">Mes documents</a><a href="#" data-geste="moi">Moi</a></nav>`;
const POUR_LES_RESPONSABLES: PourQui = {
  voit: 'le nom que voient les responsables',
  part: 'part aux responsables',
  verront: 'Les responsables de la classe verront ton nouveau nom, et l’ancien à côté.',
  place: 'signe ta présence',
};
const ANNULER_MS = 30_000;
const SEPT_JOURS_MS = 7 * 86_400_000;
const QR_DU_TELEPHONE_MS = 10_000;

export function apprenant(ctx: Contexte, code: string, nav: Navigation): Suivi {
  const { coeur, relais, moi } = ctx;
  let classe = classes().find((c) => c.code === code)!;
  let porte = coeur.lire_porte(classe.code, classe.porte);
  let vue: Vue = { ecran: 'jour' };
  // Quitter un écran arrête ce qu'il tenait : la caméra, un document ouvert.
  const quitter = (pour: Vue) => {
    if (vue.ecran === 'signer' && pour.ecran !== 'signer') couper();
    if (vue.ecran === 'page' && !(pour.ecran === 'page' && pour.page === vue.page)) vue.page.fermer?.();
    vue = pour;
  };
  const vers = (v: Vue) => {
    quitter(v);
    rendre();
  };
  let arrete = false;
  // Un appareil relié lit, écrit et signe les documents. La présence se signe sur celui qu'un responsable a
  // accepté : sinon, on relierait le téléphone d'un camarade pour qu'il signe à sa place.
  const signeIci = !estRelie();
  const lAutre = () => lAppareil('ton', mesAppareils()?.autres[0]?.sorte);
  const depuis = (jours: number) => plusJours(dateIso(Date.now()), -jours);
  let presences!: PresenceGardee[];
  let annonces!: AnnonceGardee[];
  // Ce qu'un formateur a corrigé, une fois par demi-journée : le dernier mot compte.
  let corrections!: CorrectionRecue[];
  let prochain: Prochain | undefined;
  let annoncesDeLaClasse!: AnnonceDeLaClasse[];
  let messages!: MessageGarde[];
  let justifications!: JustificationGardee[];
  const lireLaClasse = () => {
    presences = (classe.presences ?? []).filter((p) => p.date >= depuis(HUIT_SEMAINES));
    annonces = (classe.annoncesAppel ?? []).filter((a) => a.date >= depuis(HUIT_SEMAINES)).sort((a, b) => b.quand - a.quand);
    corrections = (classe.corrections ?? []).filter((c) => c.date >= depuis(HUIT_SEMAINES));
    prochain = classe.prochain as Prochain | undefined;
    if (prochain && prochain.date < depuis(UNE_SEMAINE)) prochain = undefined;
    annoncesDeLaClasse = relireLesAnnonces(coeur, classe.fil, classe.annoncesDeLaClasse, porte.responsables.map((r) => r.cle));
    messages = classe.messages ?? [];
    justifications = (classe.justifications ?? []).filter((j) => j.date >= depuis(HUIT_SEMAINES));
  };
  lireLaClasse();
  const garder = () => {
    classe = { ...classe, presences, annoncesAppel: annonces, corrections, prochain, annoncesDeLaClasse: annoncesDeLaClasse.map((a) => a.signee), messages, justifications };
    garderClasse(classe);
  };
  // Ce qui a passé son délai s'efface à l'ouverture, sans attendre la prochaine écriture (règle 9).
  const passe = (gardes: Creneau[] | undefined, restent: Creneau[]) => (gardes?.length ?? 0) > restent.length;
  if (passe(classe.presences, presences) || passe(classe.annoncesAppel, annonces) || passe(classe.corrections, corrections) || passe(classe.justifications, justifications)) garder();
  const justification = (c: Creneau) => justifications.find((j) => pareil(j, c));
  const correctionDe = (c: Creneau) => corrections.find((x) => pareil(x, c));

  const nomDuResponsableDe = (r: (typeof porte.responsables)[number]) => nomDe(nomCorrige(ctx, classe.code, classe.noms, r));
  const formateur = () => nomDuResponsableDe(porte.responsables[0]);
  const maintenant = () => Date.now();
  const demi = () => demiJournee(maintenant(), porte.apres_midi);
  const creneau = (ms: number): Creneau => ({ date: dateIso(ms), demi: demiJournee(ms, porte.apres_midi) });
  const seance = () => coeur.seance(classe.code, dateIso(maintenant()), demi());
  const nomDuResponsable = (cle: string) => {
    const r = porte.responsables.find((x) => x.cle === cle);
    return r ? nomDuResponsableDe(r) : formateur();
  };
  // L'appel de la demi-journée en cours, ouvert s'il en reste un. Sinon, celui d'aujourd'hui que
  // personne n'a encore clos.
  const annonceDuMoment = (): AnnonceGardee | undefined => {
    const aujourdhui = annonces.filter((a) => a.date === dateIso(maintenant()));
    const ouverts = aujourdhui.filter((a) => a.etat === 'ouvert');
    const maintenue = (a: AnnonceGardee) => a.demi === demi();
    return ouverts.find(maintenue) ?? aujourdhui.find(maintenue) ?? ouverts[0];
  };
  const seanceDuMoment = () => annonceDuMoment()?.seance ?? seance();
  /// Ceux qui tiennent l'appel : deux quand la classe est en deux groupes. Sans annonce, le chef.
  const quiTient = (): string[] => {
    const a = annonceDuMoment();
    if (!a) return [formateur()];
    const ouverts = annonces.filter((x) => x.seance === a.seance && x.etat === 'ouvert');
    return (ouverts.length ? ouverts.reverse() : [a]).map((x) => nomDuResponsable(x.par));
  };
  const lUnDEux = () => enumerer(quiTient(), 'ou');
  // Un QR lu en face de l'écran de la salle dit sa séance. Sans annonce, il peut être celui du
  // matin ou de l'après-midi : un appel se lance parfois un peu avant l'heure.
  const seancesDuQr = () => {
    const annonce = annonceDuMoment();
    if (annonce) return [annonce.seance];
    const date = dateIso(maintenant());
    return [coeur.seance(classe.code, date, 'matin'), coeur.seance(classe.code, date, 'apres-midi')];
  };
  // Une feuille corrigée en absence annule la signature d'avant, pas celle de l'autre groupe, plus tard.
  // Corrigée en présence, elle ne compte plus une signature qui n'est pas arrivée.
  const compteEncore = (p: PresenceGardee) => {
    const c = correctionDe(p);
    return !c || (c.present ? !!p.recu : p.signee > c.quand);
  };
  const cetteFois = () => presences.find((p) => p.seance === seanceDuMoment() && compteEncore(p));
  /// Ce qu'un formateur a corrigé de cette demi-journée.
  const correctionDuMoment = () => correctionDe(annonceDuMoment() ?? creneau(maintenant()));
  // La demi-journée d'une séance que le téléphone vient de signer : celle d'une annonce, ou du jour.
  const creneauDe = (s: string): Creneau => {
    const a = annonces.find((x) => x.seance === s);
    if (a) return { date: a.date, demi: a.demi };
    const date = dateIso(maintenant());
    return { date, demi: coeur.seance(classe.code, date, 'matin') === s ? 'matin' : 'apres-midi' };
  };
  // Seul un appel clos se corrige. Une présence corrigée sans signature est notée par le formateur.
  const sait = (): CeQueSaitLeTelephone => ({
    maintenant: creneau(maintenant()),
    presences: [...presences.filter(compteEncore), ...corrections.filter((c) => c.present).map(({ date, demi }) => ({ date, demi }))],
    appels: [...annonces.filter((a) => !correctionDe(a)), ...corrections.map(({ date, demi }) => ({ date, demi, etat: 'clos' }))],
    prochain: prochain && { annonce: creneau(prochain.quand), cours: prochain },
    justifiees: justifications,
  });
  const sansCoursMaintenant = () => !ouvre(dateIso(maintenant())) || (!!prochain && sansCours(creneau(maintenant()), creneau(prochain.quand), prochain));
  // Un appel peut venir : un jour de cours, avant la fin de la demi-journée en cours.
  const appelAttendu = () => {
    if (sansCoursMaintenant()) return false;
    const fin = (demi() === 'matin' ? porte.matin : porte.apres_midi).split('-')[1];
    const [h, m] = fin.split(':').map(Number);
    const d = new Date(maintenant());
    return d.getHours() * 60 + d.getMinutes() < h * 60 + m;
  };
  /// Qui a dit cette absence : celui qui l'a corrigée, ou celui qui a clos l'appel.
  const quiADit = (c: Creneau) => correctionDe(c)?.par ?? annonces.find((a) => pareil(a, c))?.par;
  const debutDe = (c: Creneau) => horaire((c.demi === 'matin' ? porte.matin : porte.apres_midi).split('-')[0]);
  const nomDeLaDemi = (d: string) => (d === 'matin' ? 'matin' : 'après-midi');
  // La barre dit où l'app croit que tu es : au centre, en entreprise, ou le centre fermé le week-end.
  // Avec plusieurs classes, le nom de la classe est écrit à côté, et permet d'en changer.
  const barre = (ouvert = false) => {
    const classeIci = nav.plusieurs() ? `<button class="btn" data-geste="mesClasses">${esc(porte.nom)}</button>` : '';
    if (sansCoursMaintenant()) {
      const lieu = ouvre(dateIso(maintenant())) ? 'En entreprise' : 'Centre fermé';
      return `<header class="barre pas-maintenant"><h1 class="barre-titre" tabindex="-1">${lieu}</h1><span class="mono">${jour(maintenant())}</span>${classeIci}</header>`;
    }
    return `<header class="barre${ouvert ? ' maintenant' : ''}"><h1 class="barre-titre" tabindex="-1">Au centre</h1>${horloge(maintenant())}${classeIci}</header>`;
  };

  const responsables = () => porte.responsables.map((r) => r.cle);
  /// « Awa Diallo et Sandrine Robert » : ceux qui reçoivent ce qu'il envoie.
  const lesNoms = (qui = porte.responsables) => enumerer(qui.map(nomDuResponsableDe));
  const garderCeQuiArrive = (recus: Pick<ClasseGardee, 'documents' | 'demandesSuivies' | 'supports' | 'maRecherche'>) => {
    if (arrete) return;
    classe = { ...classe, ...recus };
    garder();
    void suivreLesFichiers();
    relireCeQuiAttend();
    if (vue.ecran === 'jour' || vue.ecran === 'classe' || vue.ecran === 'page') rendre();
  };
  const pourLesRecus = { ctx, classe: () => classe, porte: () => porte, entree: () => entree() };
  const documents = lesDocumentsRecus({ ...pourLesRecus, garder: (gardes) => garderCeQuiArrive({ documents: gardes }) });
  const demandes = lesDemandesRecues({ ...pourLesRecus, garder: (demandesSuivies) => garderCeQuiArrive({ demandesSuivies }) });
  const supports = lesSupportsRecus({ ...pourLesRecus, garder: (gardes) => garderCeQuiArrive({ supports: gardes }) });
  const recherche = maRecherche({ ...pourLesRecus, garder: (gardee) => garderCeQuiArrive({ maRecherche: gardee }) });
  // Les fichiers des documents et des annonces arrivent en morceaux, à côté des textes qui portent
  // leur clé. Celui d'une annonce retirée s'efface d'ici.
  let attendus: ReturnType<typeof import('./fichiers').fichiersAttendus> | undefined;
  // Ce que l'apprenant a envoyé d'un autre de ses appareils n'arrive ici que s'il l'ouvre.
  const lesSiens = new Set<string>();
  const attendreLeSien = (texte: string) => {
    lesSiens.add(texte);
    void suivreLesFichiers();
  };
  const suivreLesFichiers = async () => {
    const joints = () => enVigueur(annoncesDeLaClasse).flatMap((a) => a.joint ?? []);
    if (!classe.documents?.length && !joints().length && !supports.manquants().length && !lesSiens.size && !lire('fichiers')) return;
    const { balayer, fichiersAttendus } = await fichiers();
    const gardes = await balayer(coeur);
    if (arrete) return;
    for (const x of [documents, supports]) x.fichiersLa((texte) => gardes.has(coeur.lire_fichier(texte).empreinte));
    attendus ??= fichiersAttendus(coeur, relais, async () => {
      await suivreLesFichiers();
      if (!arrete && vue.ecran === 'page') rendre();
    });
    // Une annonce a pu arriver pendant ce temps : la liste se fait maintenant.
    const manquants = [...joints(), ...[...lesSiens].map((texte) => lireLeTexte(coeur, texte))].filter((j) => !gardes.has(j.empreinte));
    attendus.suivre([...documents.manquants(), ...supports.manquants(), ...manquants.map((j) => j.texte)]);
  };
  const recevoirProchain = (texte: string): boolean => {
    let p;
    try {
      p = coeur.lire_prochain_cours(classe.fil!, texte, responsables());
    } catch {
      return false; // Un prochain cours qu'un responsable n'a pas signé ne compte pas.
    }
    if (prochain && prochain.quand >= p.quand) return true;
    prochain = { date: p.date, demi: p.demi as Demi, quand: p.quand, par: p.par };
    garder();
    if (vue.ecran === 'jour') rendre();
    return true;
  };
  // Une annonce à la classe : sa version la plus récente compte, et elle se montre une fois arrivée.
  const recevoirUneAnnonce = (a: AnnonceDeLaClasse) => {
    const ajour = garderLaVersion(annoncesDeLaClasse, a);
    if (!ajour) return;
    annoncesDeLaClasse = ajour;
    garder();
    if (a.joint?.sorte === 'application/pdf') garderDeQuoiLire();
    void suivreLesFichiers();
    if (vue.ecran === 'jour' || vue.ecran === 'classe') rendre();
  };
  const leFil = quiAttend((texte: string): boolean => {
    if (estUnEnvoi(texte)) return [documents, demandes, supports].some((x) => x.recevoirDuFil(texte));
    const deLaClasse = lireAnnonce(coeur, classe.fil!, texte, responsables());
    if (deLaClasse) {
      recevoirUneAnnonce(deLaClasse);
      return true;
    }
    const a = lireUnAppel(coeur, classe.code, classe.fil!, texte, responsables());
    if (!a) return recevoirProchain(texte); // Le fil porte aussi le prochain cours.
    const ajour = a.date >= depuis(HUIT_SEMAINES) && garderLAppel(annonces, a);
    if (!ajour) return true;
    annonces = ajour;
    garder();
    if (vue.ecran === 'jour' || vue.ecran === 'page') rendre();
    nav.aChange();
    return true;
  });
  const arrets: (() => void)[] = [];
  const ecouterLAppel = () => {
    if (classe.fil) arrets.push(ecouterLeFil(coeur, relais, classe.fil, leFil.lire));
  };
  // La porte change quand le chef nomme un adjoint ou passe la main : le téléphone la suit, pour
  // envoyer sa présence à chaque responsable, et reconnaître ce qu'ils signent. Leur nom corrigé
  // voyage avec elle.
  const laPorte = quiAttend((texte: string): boolean => {
    const suivie = suivreLaClasse(ctx, classe, texte);
    if (!suivie) return false;
    prendreLaPorte(suivie);
    redessiner();
    return true;
  });
  const prendreLaPorte = (nouvelle: ClasseGardee) => {
    classe = nouvelle;
    porte = coeur.lire_porte(classe.code, classe.porte);
    garder();
    for (const x of [documents, demandes, recherche]) x.renvoyer();
    relireCeQuiAttend();
  };
  const relireCeQuiAttend = () =>
    queueMicrotask(() => {
      if (!arrete) for (const ce of [laPorte, leFil, laBoite]) ce.relire();
    });

  const attente = () => {
    const demande = coeur.lire_demande(classe.code, classe.demande!);
    afficher(
      'tel',
      porte.nom,
      `<header class="barre pas-maintenant"><h1 class="barre-titre">${esc(porte.nom)}</h1><span class="mono">${esc(porte.centre)}</span>${nav.plusieurs() ? `<button class="btn" data-geste="mesClasses">${titreDesClasses()}</button>` : ''}</header>
       <main class="page">
         <section class="reponse">${ic('clock', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Demande envoyée</h2><p class="mono">${heure(demande.quand)} · un responsable va t’accepter</p></div></section>
         <div class="liste"><div class="rangee"><div><b>${esc(nomDe(demande))}</b><span class="mono">le nom que verront les responsables</span></div></div></div>
         <p class="mono">Tu n’as rien à faire. La classe s’ouvre ici dès que c’est accepté.</p>
         <div class="note-gestes"><button class="btn" data-geste="pasMaClasse">Ce n’est pas ma classe</button></div>
       </main>
       <footer class="bas">${faits(relais, `Demande partie · ${heure(demande.quand)}`)}</footer>`,
      {
        pasMaClasse: () => {
          oublierClasse(classe.code);
          nav.relancer();
        },
        mesClasses: () => nav.mesCours(),
      },
    );
  };

  const versSigner = (chiffres = '', erreur?: string) => {
    const sansCamera = vue.ecran === 'signer' && vue.sansCamera;
    vers({ ecran: 'signer', chiffres, erreur, sansCamera });
    if (sansCamera || !nav.affichee()) return;
    viser(coeur, signerLeQr).then((ouverte) => {
      if (ouverte || vue.ecran !== 'signer') return;
      vers({ ...vue, sansCamera: true });
    });
  };

  const signerLeQr = (qr: string) => {
    if (vue.ecran !== 'signer') return;
    let seanceLue: string | undefined;
    try {
      seanceLue = coeur.seance_du_qr(qr);
    } catch {
      // Ce n'est pas le QR d'un appel : celui de la classe, ou un autre.
    }
    const erreur = !seanceLue ? 'autre-qr' : seancesDuQr().includes(seanceLue) ? undefined : 'autre-seance';
    if (erreur || !seanceLue) {
      if (vue.erreurQr !== erreur) {
        vers({ ...vue, erreurQr: erreur });
      }
      return;
    }
    envoyerPresence(seanceLue, moi.signer_qr(qr, maintenant()));
  };

  const signer = (chiffres: string) => {
    let presence: string;
    try {
      presence = moi.signer_code(seanceDuMoment(), chiffres, maintenant());
    } catch {
      return vers({ ...vue, ecran: 'signer', chiffres, erreur: 'code-inconnu' });
    }
    envoyerPresence(seanceDuMoment(), presence);
  };

  const envoyerPresence = (seanceSignee: string, presence: string) => {
    const garde: PresenceGardee = { seance: seanceSignee, ...creneauDe(seanceSignee), presence, signee: maintenant() };
    presences = [...presences.filter((p) => p.seance !== seanceSignee), garde];
    garder();
    for (const r of porte.responsables) envoyer(coeur, relais, r.boite, { v: 1, t: 'presence', presence });
    quitter({ ecran: 'jour' });
    setTimeout(() => {
      const encore = presences.find((p) => p.seance === seanceSignee);
      if (encore?.signee === garde.signee && !encore.recu && vue.ecran === 'jour') {
        vers({ ecran: 'sans-reseau' });
      }
    }, SANS_REPONSE_MS);
    rendre();
  };

  const taper = (chiffre: string) => {
    if (vue.ecran !== 'signer') return;
    const chiffres = vue.erreur ? chiffre : (vue.chiffres + chiffre).slice(0, 6);
    vue = { ...vue, chiffres, erreur: undefined, erreurQr: undefined };
    if (chiffres.length === 6) return signer(chiffres);
    rendre();
  };

  const effacer = () => {
    if (vue.ecran !== 'signer') return;
    vers({ ...vue, chiffres: vue.chiffres.slice(0, -1), erreur: undefined, erreurQr: undefined });
  };

  // Demandé une fois, juste après la première présence signée, avec la raison, puis redemandé
  // une seule fois quand le prochain cours est à plus de sept jours (conception, partie 4).
  const demandeDAccueil = (): 'accueil-propose' | 'accueil-redemande' | undefined => {
    if (surLEcranDAccueil() || !(surIPhone() || installable())) return undefined;
    if (!lire<number>('accueil-propose')) return cetteFois()?.recu ? 'accueil-propose' : undefined;
    const loin = prochain && joursEntre(dateIso(maintenant()), prochain.date) > SANS_VISITE_JOURS;
    return loin && !lire<number>('accueil-redemande') ? 'accueil-redemande' : undefined;
  };
  const accueil = (demande: 'accueil-propose' | 'accueil-redemande') => {
    // La date ne finit jamais la phrase : « nov. » porte déjà un point, « mai » n'en a pas.
    const cours = demande === 'accueil-redemande' && prochain ? `Ton prochain cours est le ${jour(enJour(prochain.date).getTime())} : ` : '';
    if (surIPhone()) {
      return `<section class="fen"><header class="barre"><h2 class="barre-titre">Sur cet iPhone</h2></header><div class="fen-corps">
        <h3 class="gros">Garde Opn-Link sur ton écran d’accueil</h3>
        <p class="lu">${cours ? `${cours}d’ici là, sans visite, l’iPhone peut effacer tes données après 7 jours.` : 'Sinon, l’iPhone peut effacer tes données après 7 jours sans visite.'}</p>
        <ol class="pas">
          <li><span class="mono">1</span><span>Touche <b>Partager</b> ${ic('upload')}, en bas de l’écran</span></li>
          <li><span class="mono">2</span><span><b>Sur l’écran d’accueil</b></span></li>
          <li><span class="mono">3</span><span><b>Ajouter</b></span></li>
        </ol>
        <div class="note-gestes"><button class="btn" data-geste="plusTard">Plus tard</button></div>
      </div></section>`;
    }
    return `<section class="fen"><header class="barre"><h2 class="barre-titre">Sur ce téléphone</h2></header><div class="fen-corps">
      <h3 class="gros">Garde Opn-Link sur ton écran d’accueil</h3>
      <p class="lu">${cours ? `${cours}tu le retrouves d’un geste, même sans réseau.` : 'Tu le retrouves d’un geste, même sans réseau.'}</p>
      <div class="note-gestes"><button class="btn" data-geste="plusTard">Plus tard</button></div>
    </div></section>`;
  };

  // Le nom que voient les responsables : la dernière correction signée, sinon celui de l'acceptation.
  const monNom = (): { prenom: string; nom: string } => {
    try {
      if (classe.nom) return coeur.lire_correction_de_nom(classe.code, classe.nom);
      return coeur.lire_acceptation(classe.code, classe.acceptation!, responsables());
    } catch {
      return { prenom: '', nom: '' };
    }
  };
  // Le nom corrigé part à chaque responsable trente secondes après, le temps d'annuler (règle 6).
  const envoyerLeNomALHeure = () => {
    const attente = classe.nomEnAttente;
    if (!attente || Date.now() < attente.part) return;
    const correction = moi.corriger_son_nom(classe.code, attente.prenom, attente.nom, Date.now());
    for (const r of porte.responsables) envoyer(coeur, relais, r.boite, { v: 1, t: 'nom', code: classe.code, correction });
    classe = { ...classe, nom: correction, nomEnAttente: undefined };
    garder();
  };

  // Un message part tout de suite : il ne remplace rien, et la barre dit à qui il part (règle 1).
  const envoyerLeMessage = () => {
    if (vue.ecran !== 'conversation') return;
    const v = vue;
    const r = porte.responsables.find((x) => x.cle === v.cle);
    if (!r) {
      return vers({ ecran: 'messages' });
    }
    const texte = v.brouillon.trim();
    const erreur = phraseDuMessage(texte);
    if (erreur) {
      return vers({ ...v, erreur });
    }
    const quand = Date.now();
    const arrive = arrivee(porte, quand);
    envoyerUnMessage(coeur, relais, r.boite, classe.code, moi.ecrire_message(classe.code, r.cle, v.annonce, texte, quand, arrive), arrive);
    messages = [...messages, { de: moi.cle(), pour: r.cle, quand, arrivee: arrive, ...(v.annonce ? { annonce: v.annonce } : {}), texte }];
    garder();
    vers({ ...v, brouillon: '', annonce: undefined, erreur: undefined });
  };

  // Les écrans des présences se chargent quand on les ouvre. Si on touche autre chose entre-temps,
  // l'écran ne saute pas.
  const ouvrirLaPage = async (charge: () => Promise<Page>) => {
    const depart = vue;
    const page = await charge();
    if (vue === depart) vers({ ecran: 'page', page });
  };
  const entree = () => {
    try {
      return dateIso(coeur.lire_acceptation(classe.code, classe.acceptation!, responsables()).quand);
    } catch {
      return dateIso(maintenant());
    }
  };
  const ouvrirMesPresences = () =>
    ouvrirLaPage(async () => {
      const { mesPresences } = await charger(() => import('./mes-presences'));
      return mesPresences({
        classe: porte.nom,
        entree: entree(),
        sait,
        tuteur: () => !!classe.tuteur?.suit,
        justification,
        corrections: () => corrections,
        responsable: nomDeLaCle,
        faits: () => faits(relais),
        retour: () => vers({ ecran: 'jour' }),
        ouvrir: ouvrirLAbsence,
        // « C'est une erreur » écrit au responsable qui a dit l'absence, avec la phrase déjà prête.
        contester: (c) => {
          const cle = responsables().find((r) => r === quiADit(c)) ?? porte.responsables[0].cle;
          vers({ ecran: 'conversation', cle, brouillon: `Mon absence du ${lAbsence(c.date, c.demi)}, est une erreur : j’étais là.`, retour: vue });
        },
      });
    });
  const ouvrirLAbsence = (c: Creneau) => {
    const depart = vue;
    return ouvrirLaPage(async () => {
      const { justifier } = await charger(() => import('./justifier'));
      return justifier({
        absence: c,
        aQui: lesNoms(),
        deja: () => {
          const j = justification(c);
          const etat = j && etatDuJustificatif(j);
          return j && { motif: j.motif, ...(etat ? { joint: { ...lireLeTexte(coeur, j.justificatif!), etat } } : {}) };
        },
        tuteur: () => !!classe.tuteur?.suit,
        autres: justification(c) ? [] : toutesLesAbsences(sait()).filter((x) => !pareil(x, c)),
        faits: () => faits(relais),
        redessiner: () => rendre(),
        retour: () => vers(depart),
        envoyer: async (lesquelles, motif, joint) => {
          const erreur = await envoyerLaJustification(lesquelles, motif, joint);
          if (!erreur) vers(depart);
          return erreur;
        },
      });
    });
  };

  /// « redemandé par Awa Diallo », ou rien.
  const redemande = (r?: Relance) => (r ? `redemandé par ${nomDeLaCle(r.par)}` : '');
  const ouvrirMesDocuments = () =>
    ouvrirLaPage(async () => {
      const { mesDocuments } = await charger(() => import('./mes-documents'));
      return mesDocuments({
        documents,
        demandes,
        recherche,
        coeur,
        responsable: nomDeLaCle,
        redemande: (d) => redemande(d.relance),
        signer: lireEtSigner,
        ouvrir: ouvrirUnDocument,
        ouvrirLaDemande,
        ouvrirLaRecherche: () => faireLePoint(false),
        faits: () => faits(relais),
        retour: () => vers({ ecran: 'jour' }),
      });
    });
  const lireEtSigner = (id: string) => {
    const depart = vue;
    return ouvrirLaPage(async () => {
      const { signer } = await charger(() => import('./signer'));
      return signer({
        coeur,
        documents,
        premier: id,
        responsable: nomDeLaCle,
        aQui: (signes) => lesNoms(porte.responsables.filter((r) => signes.some((d) => leSuit(r, d)))),
        // Le geste dû est fait : retour à l'écran du jour, qui porte la chose suivante.
        signer: (ids, trace) => {
          vers({ ecran: 'jour' });
          documents.signer(ids, trace, monNom());
        },
        faits: () => faits(relais),
        redessiner: () => rendre(),
        retour: () => vers(depart),
      });
    });
  };
  const ouvrirLaDemande = (id: string) => {
    const depart = vue;
    return ouvrirLaPage(async () => {
      const { repondre } = await charger(() => import('./repondre'));
      return repondre({
        coeur,
        demandes,
        id,
        responsable: nomDeLaCle,
        role: (cle) => porte.responsables.find((r) => r.cle === cle)?.role ?? '',
        aQui: lesNoms,
        attendre: attendreLeSien,
        faits: () => faits(relais),
        redessiner: () => rendre(),
        retour: () => vers(depart),
        parti: () => vers({ ecran: 'jour' }),
      });
    });
  };
  const faireLePoint = (aRemplir: boolean) => {
    const depart = vue;
    return ouvrirLaPage(async () => {
      const page = await charger(() => import('./faire-le-point'));
      return page.faireLePoint({
        coeur,
        recherche,
        aRemplir,
        responsable: nomDeLaCle,
        aQui: lesNoms,
        attendre: attendreLeSien,
        faits: () => faits(relais),
        redessiner: () => rendre(),
        retour: () => vers(depart),
        parti: () => vers({ ecran: 'jour' }),
      });
    });
  };
  const ouvrirUnDocument = (id: string) => {
    const depart = vue;
    return ouvrirLaPage(async () => {
      const { ouvrirUnDocument: page } = await charger(() => import('./mes-documents'));
      documents.noterLu(id);
      return page({ ctx, documents, id, classe: () => classe, responsable: nomDeLaCle, faits: () => faits(relais), redessiner: () => rendre(), retour: () => vers(depart) });
    });
  };

  const fichiers = () => charger(() => import('./fichiers'));
  const ouvrirLeJoint = (id: string) => {
    const depart = vue;
    return ouvrirLaPage(async () => {
      const { lireLeJoint } = await charger(() => import('./fichier-joint'));
      const { joint, auteur } = annoncesDeLaClasse.find((a) => a.id === id)!;
      return lireLeJoint(joint!, nomDeLaCle(auteur), () => faits(relais), () => vers(depart));
    });
  };
  const ouvrirLaPhrase = () => {
    const depart = vue;
    return ouvrirLaPage(async () => {
      const { pageDuSecours } = await charger(() => import('./secours'));
      return pageDuSecours(ctx, () => vers(depart), () => rendre());
    });
  };
  const ouvrirRelier = () => {
    const depart = vue;
    return ouvrirLaPage(async () => {
      const { pageRelier } = await charger(() => import('./relier'));
      return pageRelier(ctx, () => vers(depart), () => rendre());
    });
  };
  const ouvrirLaDocumentation = () =>
    ouvrirLaPage(async () => {
      const { laDocumentation } = await charger(() => import('./documentation'));
      return laDocumentation({ coeur, supports, classe: porte.nom, responsable: nomDeLaCle, faits: () => faits(relais), redessiner: () => rendre(), retour: () => vers({ ecran: 'classe' }) });
    });
  // La justification part aux seuls responsables, signée : le motif ne va nulle part ailleurs. Le
  // justificatif part à côté, en morceaux que seul le texte de la justification permet de lire. Le
  // téléphone le garde tant qu'aucun responsable ne l'a reçu.
  const envoyerLaJustification = async (lesquelles: Creneau[], motif: string, joint?: FichierJoint | 'garder'): Promise<string | undefined> => {
    let texte: string | undefined;
    if (joint === 'garder') {
      const j = justification(lesquelles[0])!;
      texte = j.justificatif;
      if (etatDuJustificatif(j) === 'perdu') {
        if (!(await (await fichiers()).lireLeFichier(lireLeTexte(coeur, j.justificatif!).empreinte))) return 'fichier-perdu';
        justifications = justifications.map((x) => (x.justificatif === texte ? { ...x, parti: undefined } : x));
      }
    } else if (joint) {
      texte = coeur.nouveau_fichier(joint.nom, joint.sorte, joint.octets);
      await (await fichiers()).garderLeFichier(coeur.lire_fichier(texte).empreinte, joint.octets);
    }
    for (const c of lesquelles) {
      const signee = moi.justifier(classe.code, c.date, c.demi, motif, texte, Date.now());
      for (const r of porte.responsables) envoyerPourUnMois(coeur, relais, r.boite, { v: 1, t: 'justification', code: classe.code, justification: signee });
      justifications = garderLaJustification(justifications, lireJustification(coeur, classe.code, signee)!) ?? justifications;
    }
    garder();
    // Celui qu'il retire ou remplace quitte son téléphone, même si personne ne l'a encore reçu.
    if (lire('fichiers')) void fichiers().then((f) => f.balayer(coeur));
    envoyerLesJustificatifs();
    return undefined;
  };
  // Un justificatif interrompu repart en entier à l'ouverture suivante.
  const enRoute = new Set<string>();
  const envoyerLesJustificatifs = async () => {
    // Un même justificatif couvre parfois plusieurs absences : il ne part qu'une fois.
    const aEnvoyer = new Set(justifications.filter((j) => etatDuJustificatif(j) === 'part').map((j) => j.justificatif!));
    for (const texte of aEnvoyer) {
      if (enRoute.has(texte)) continue;
      enRoute.add(texte);
      const { lireLeFichier, confierLeFichier } = await fichiers();
      const octets = await lireLeFichier(coeur.lire_fichier(texte).empreinte);
      if (octets) await confierLeFichier(coeur, relais, texte, octets);
      // Un fichier que le téléphone n'a plus ne partira pas : l'écran le dit, comme un fichier perdu. S'il a été
      // joint sur un autre appareil, c'est lui qui l'envoie.
      if (octets || !plusieursAppareils()) noterLeJustificatif(texte, { parti: octets ? Date.now() : 0 });
      enRoute.delete(texte);
    }
  };
  const noterLeJustificatif = (texte: string, etat: { parti: number } | { recu: true }) => {
    if (arrete) return;
    justifications = justifications.map((j) => (j.justificatif === texte ? { ...j, ...etat } : j));
    garder();
    if (vue.ecran === 'jour' || vue.ecran === 'page') rendre();
  };

  const gestes = {
    plusTard: () => {
      const demande = demandeDAccueil();
      if (demande) ecrire(demande, Date.now());
      rendre();
    },
    installer: async () => {
      const demande = demandeDAccueil();
      await installer();
      if (demande) ecrire(demande, Date.now());
      rendre();
    },
    signer: () => versSigner(),
    chiffre: (c: HTMLElement) => taper(c.dataset.n!),
    effacer,
    retour: () => {
      vers(vue.ecran === 'nom' ? { ecran: 'moi' } : vue.ecran === 'conversation' ? vue.retour : { ecran: 'jour' });
    },
    messages: () => {
      vers({ ecran: 'messages' });
    },
    conversation: (c: HTMLElement) => {
      vers({ ecran: 'conversation', cle: c.dataset.cle!, brouillon: '', retour: vue });
    },
    repondre: (c: HTMLElement) => {
      const a = annoncesDeLaClasse.find((x) => x.id === c.dataset.annonce);
      if (!a || !porte.responsables.some((r) => r.cle === a.auteur)) return;
      vers({ ecran: 'conversation', cle: a.auteur, brouillon: '', annonce: a.id, retour: vue });
    },
    envoyerMessage: () => envoyerLeMessage(),
    presences: () => ouvrirMesPresences(),
    documents: () => ouvrirMesDocuments(),
    documentation: () => ouvrirLaDocumentation(),
    lireEtSigner: (c: HTMLElement) => lireEtSigner(c.dataset.document!),
    ouvrirDocument: (c: HTMLElement) => ouvrirUnDocument(c.dataset.document!),
    ouvrirDemande: (c: HTMLElement) => ouvrirLaDemande(c.dataset.demande!),
    faireLePoint: () => faireLePoint(true),
    ouvrirLeJoint: (c: HTMLElement) => ouvrirLeJoint(c.dataset.annonce!),
    justifier: (c: HTMLElement) => ouvrirLAbsence({ date: c.dataset.date!, demi: c.dataset.demi as Demi }),
    moi: () => {
      vers({ ecran: 'moi' });
    },
    secours: () => (signeIci ? ouvrirLaPhrase() : ouvrirLeLien('#secours')),
    relier: () => ouvrirRelier(),
    ...gestesDesAppareils(() => rendre()),
    corrigerNom: () => {
      const n = monNom();
      vers({ ecran: 'nom', prenom: n.prenom, nom: n.nom });
    },
    corriger: () => {
      const { prenom, nom, erreurs } = nomTape();
      if (erreurs) {
        return vers({ ecran: 'nom', prenom, nom, erreurs });
      }
      const actuel = monNom();
      if (prenom !== actuel.prenom || nom !== actuel.nom) {
        classe = { ...classe, nomEnAttente: { prenom, nom, part: Date.now() + ANNULER_MS } };
        garder();
      }
      vers({ ecran: 'moi' });
    },
    annulerNom: () => {
      classe = { ...classe, nomEnAttente: undefined };
      garder();
      rendre();
    },
    mesClasses: () => nav.mesCours(),
    classe: () => {
      vers({ ecran: 'classe' });
    },
    ecouter: (c: HTMLElement) => {
      const a = annoncesDeLaClasse.find((x) => x.id === c.dataset.annonce);
      if (a) ecouter([texteADire(a.texte)]);
    },
  };

  const auClavier = (e: KeyboardEvent) => {
    if (vue.ecran !== 'signer' || !nav.affichee()) return;
    if (/^[0-9]$/.test(e.key)) taper(e.key);
    if (e.key === 'Backspace') effacer();
  };
  document.addEventListener('keydown', auClavier);

  const toucheJustifier = (c: Creneau) =>
    `<div class="gestes"><button class="touche" data-geste="justifier" data-date="${c.date}" data-demi="${c.demi}">${ic('attachment', 'ic-24')}<span>Justifier une absence</span></button></div>`;
  /// Un document à signer ou une demande, le plus pressé d'abord, puis le questionnaire sur sa recherche.
  const lesDus = (): Du[] => {
    const dus = [...documents.aSigner(), ...demandes.aRepondre()].sort(parUrgence).map((d): Du => {
      const etat = (relance?: Relance) => ({ titre: d.titre, etat: [enRetard(d) ? 'en retard' : '', avantLe(d), redemande(relance)].filter(Boolean) });
      return 'aSigner' in d
        ? { ...etat(d.relance), icone: 'pen-square', reponse: 'À signer', touche: 'Lire et signer', geste: `data-geste="lireEtSigner" data-document="${d.id}"` }
        : { ...etat(demandes.redemandee(d)), icone: 'message-reply', reponse: 'À faire', touche: 'Répondre à une demande', geste: `data-geste="ouvrirDemande" data-demande="${d.id}"` };
    });
    const lundi = recherche.aFaire();
    if (!lundi) return dus;
    const etat = [laSemaineDu(lundi), redemande(recherche.redemandee())].filter(Boolean);
    return [...dus, { titre: taRecherche(recherche.questionnaire()), etat, icone: 'briefcase', reponse: 'À faire', touche: 'Répondre au questionnaire', geste: 'data-geste="faireLePoint"' }];
  };
  const ecranDuJour = () => {
    const corrigee = correctionDuMoment();
    const fois = cetteFois();
    const estLa = !!fois || !!corrigee?.present;
    const annonce = annonceDuMoment();
    const laDemi = annonce?.demi ?? demi();
    const qui = esc(enumerer(quiTient()));
    const [debut, fin] = (laDemi === 'matin' ? porte.matin : porte.apres_midi).split('-');
    const nomDeLaDemiCourante = laDemi === 'matin' ? 'Matin' : 'Après-midi';
    const moment = `${nomDeLaDemiCourante}, ${horaire(debut)} à ${horaire(fin)} · ${qui}`;
    const toucheSigner = `<div class="gestes"><button class="touche" data-geste="signer">${ic('qr-code', 'ic-24')}<span>Signer ma présence</span></button></div>`;
    const ouvert = !estLa && annonce?.etat === 'ouvert';
    const clos = annonce?.etat === 'clos';
    const absence = absences(sait())[0];
    const dus = lesDus();
    let ensuite = dus;
    let reponse: string;
    let touche = '';
    let fenetre = '';
    if (fois && (!fois.recu || !clos)) {
      reponse = fois.recu
        ? `${ic('checkbox-on', 'ic-32')}<div><h2 class="tres-gros">Présence signée</h2><p class="mono">${heure(fois.recu.quand)} · reçue par ${esc(fois.recu.par)}</p></div>`
        : `${ic('clock', 'ic-32')}<div><h2 class="tres-gros">Présence envoyée</h2><p class="mono">${heure(fois.signee)} · pas encore reçue par ${esc(lUnDEux())}</p></div>`;
    } else if (ouvert) {
      reponse = `${ic('qr-code', 'ic-32')}<div><h2 class="tres-gros">L’appel est ouvert</h2><p class="mono">${signeIci ? moment : `signe depuis ${lAutre()} · ${qui}`}</p></div>`;
      if (signeIci) touche = toucheSigner;
    } else if (clos && !estLa && !justification(annonce)) {
      const dite = corrigee ? `corrigée à ${heure(corrigee.quand)} par ${esc(nomDuResponsable(corrigee.par))}` : `appel clos à ${heure(annonce.quand)} par ${qui}`;
      reponse = `${ic('square-alert', 'ic-32')}<div><h2 class="tres-gros">Une absence</h2><p class="mono">${nomDeLaDemiCourante} · ${dite}</p></div>`;
      touche = toucheJustifier(annonce);
    } else if (signeIci && !estLa && !corrigee && relais.horsLigne && appelAttendu()) {
      reponse = `${ic('qr-code', 'ic-32')}<div><h2 class="tres-gros">Ta présence</h2><p class="mono">${moment}</p></div>`;
      touche = toucheSigner;
    } else if (absence) {
      const dite = correctionDe(absence) ? 'corrigée' : 'appel clos';
      reponse = `${ic('square-alert', 'ic-32')}<div><h2 class="tres-gros">Une absence</h2><p class="mono">${jour(enJour(absence.date).getTime())}, ${nomDeLaDemi(absence.demi)} · ${dite} par ${esc(nomDuResponsable(quiADit(absence)!))}</p></div>`;
      touche = toucheJustifier(absence);
    } else if (appelAttendu() && !estLa) {
      reponse = `${ic('clock', 'ic-32')}<div><h2 class="tres-gros">Pas d’appel ouvert</h2><p class="mono">${moment}</p></div>`;
    } else if (dus.length) {
      reponse = `${ic(dus[0].icone, 'ic-32')}<div><h2 class="tres-gros">${dus[0].reponse}</h2><p class="mono">${esc([dus[0].titre, ...dus[0].etat].join(' · '))}</p></div>`;
      ensuite = dus.slice(1);
    } else {
      const avenir = prochain && rang(prochain) > rang(creneau(maintenant())) ? prochain : undefined;
      const quand = avenir ? `${sansCoursMaintenant() ? 'Retour au centre' : 'Prochain appel'} : ${jour(enJour(avenir.date).getTime())}, ${debutDe(avenir)}` : '';
      reponse = `${ic('checkbox-on', 'ic-32')}<div><h2 class="tres-gros">En règle</h2>${quand ? `<p class="mono">${quand}</p>` : ''}</div>`;
    }
    if (!touche && dus.length) {
      touche = `<div class="gestes"><button class="touche" ${dus[0].geste}>${ic(dus[0].icone, 'ic-24')}<span>${dus[0].touche}<small>${esc(dus[0].titre)}</small></span></button></div>`;
    }
    const demande = demandeDAccueil();
    if (demande) {
      fenetre = accueil(demande);
      if (!surIPhone()) touche = `<div class="gestes"><button class="touche" data-geste="installer">${ic('download', 'ic-24')}<span>Installer</span></button></div>`;
    }
    const semaine = `<a class="bloc lien-bloc" href="#" data-geste="presences" aria-label="Mes présences"><p class="etiquette">Ma semaine ${ic('chevron-right')}</p>${semaineHtml(sait())}</a>`;
    const lignesDues = ensuite.map((d) => `<button class="rangee" ${d.geste}><div><b>${esc(d.titre)}</b><span class="mono">${esc([d.reponse.toLowerCase(), ...d.etat].join(' · '))}</span></div>${ic('chevron-right')}</button>`).join('') + ligneDeLaPhrase();
    const aLire = derniereAnnonce();
    const perdus = justifications
      .filter((j) => etatDuJustificatif(j) === 'perdu' && !correctionDe(j)?.present)
      .map((j) => `<button class="rangee" data-geste="justifier" data-date="${j.date}" data-demi="${j.demi}">${ic('attachment', 'ic-20')}<div><b>Ton justificatif n’est pas arrivé</b><span class="mono">${esc(lAbsenceDuJour(j))}</span></div>${ic('chevron-right')}</button>`);
    const aGarder = documents
      .aLire()
      .map((d) => `<button class="rangee" data-geste="ouvrirDocument" data-document="${d.id}">${ic('file-text', 'ic-20')}<div><b>${esc(d.titre)}</b><span class="mono">${esc(`${nomDeLaCle(d.par)} · ${sorteEtPoids(coeur.lire_fichier(d.fichier))}`)}</span></div>${ic('chevron-right')}</button>`);
    const lignes = [...perdus, ...aGarder, ...lignesDesNonLus(messages, nomDeLaCle)];
    const lire =
      aLire || lignes.length
        ? `<section class="bloc"><p class="etiquette">À lire</p>${aLire ? annonceHtml(aLire) : ''}${lignes.length ? `<div class="liste">${lignes.join('')}</div>` : ''}</section>`
        : '';
    afficher(
      'tel',
      'Aujourd’hui',
      `${barre(ouvert)}${MENU}<main class="page"><section class="reponse">${reponse}</section>${fenetre}${semaine}${lignesDues ? `<section class="bloc"><p class="etiquette">Ensuite</p><div class="liste">${lignesDues}</div></section>` : ''}${lire}</main><footer class="bas">${touche}${faits(relais)}</footer>`,
      gestes,
    );
    ajusterLaSemaine(sait());
  };

  const ecranSigner = (v: Extract<Vue, { ecran: 'signer' }>) => {
    const cases = Array.from({ length: 6 }, (_, n) => `<span${n === v.chiffres.length ? ' class="ici"' : ''}>${v.chiffres[n] ?? ''}</span>`).join('');
    const touches = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => `<button class="btn" data-geste="chiffre" data-n="${n}">${n}</button>`).join('');
    afficher(
      'tel',
      'Présence',
      `<header class="barre maintenant"><h1 class="barre-titre" tabindex="-1">Présence</h1><span class="mono">${demi() === 'matin' ? 'matin' : 'après-midi'} · ${esc(lUnDEux())}</span></header>
       <main class="page">
         <div class="viseur" role="img" aria-label="La caméra">
           <i class="viseur-coin hg"></i><i class="viseur-coin hd"></i><i class="viseur-coin bg"></i><i class="viseur-coin bd"></i>
           <p class="viseur-mot">${v.sansCamera ? 'La caméra ne s’ouvre pas' : 'Vise le QR de la salle'}</p>
         </div>
         ${v.erreurQr ? `<p class="erreur" role="alert">${ic('info-box')}<span>${esc(phrase(v.erreurQr, lUnDEux()))}</span></p>` : ''}
         <section class="bloc">
           <p class="etiquette">${v.sansCamera ? 'Tape les 6 chiffres de l’écran' : 'Ou tape les 6 chiffres'}</p>
           <div class="code6${v.erreur ? ' faux' : ''}" role="group" aria-label="Le code de l’appel"${v.erreur ? ' aria-describedby="erreur"' : ''}>${cases}</div>
           ${v.erreur ? `<p class="erreur" id="erreur" role="alert">${ic('info-box')}<span>${esc(phrase(v.erreur, lUnDEux()))}</span></p>` : ''}
         </section>
         <div class="chiffres" aria-label="Chiffres">${touches}<span class="btn vide"></span><button class="btn" data-geste="chiffre" data-n="0">0</button><button class="btn" data-geste="effacer" aria-label="Effacer">${ic('delete', 'ic-24')}</button></div>
       </main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${faits(relais)}</footer>`,
      gestes,
    );
    poser();
  };

  const ecranSansReseau = () => {
    const fois = cetteFois();
    if (!fois) return ecranDuJour();
    afficher(
      'tel',
      'Ton QR',
      `<header class="barre maintenant"><h1 class="barre-titre">Présence</h1><span class="mono">${demi() === 'matin' ? 'matin' : 'après-midi'} · ${esc(lUnDEux())}</span></header>
       <main class="page">
         <section><h2 class="gros" tabindex="-1">Montre ce QR à ${esc(lUnDEux())}</h2><p class="mono">Signée à ${heure(fois.signee)} · pas encore reçue</p></section>
         <div class="qr" role="img" aria-label="Le QR de ta présence" data-presence="${esc(fois.presence)}">${coeur.svg_du_qr(fois.presence)}</div>
       </main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${faits(relais)}</footer>`,
      gestes,
    );
  };

  const identite = () => classe.identites?.find((i) => memeNom(i, monNom()));
  const demandeLIdentite = () => porte.reglages.includes(IDENTITE_A_VERIFIER);
  /// Le QR de ce téléphone, signé à l'instant : la photo d'un QR d'avant ne sert à personne.
  const montrerMonTelephone = () => {
    const cadre = document.getElementById('telephone');
    if (!cadre) return;
    const quand = Math.floor(maintenant() / QR_DU_TELEPHONE_MS) * QR_DU_TELEPHONE_MS;
    if (cadre.dataset.quand === `${quand}`) return;
    const qr = moi.montrer_son_telephone(classe.code, quand);
    [cadre.dataset.quand, cadre.dataset.telephone, cadre.innerHTML] = [`${quand}`, qr, coeur.svg_du_qr(qr)];
  };
  const monIdentite = () => {
    const i = identite();
    if (i) return `<div class="liste"><div class="rangee"><div><b>Identité vérifiée</b><span class="mono">${jour(i.quand)}, ${heure(i.quand)} · par ${esc(nomDeLaCle(i.par))}</span></div></div></div>`;
    if (!demandeLIdentite()) return '';
    return `<section class="bloc"><p class="etiquette">Ton identité</p>
      <p class="lu">Le centre demande de la vérifier une fois. ${signeIci ? 'Montre' : `Ouvre « Moi » sur ${lAutre()}, et montre`} ta pièce d’identité et ce QR à ${esc(enumerer(porte.responsables.map(nomDuResponsableDe), 'ou'))}.</p>
      ${signeIci ? '<div class="qr" id="telephone" role="img" aria-label="Le QR de ton téléphone"></div>' : ''}</section>`;
  };
  const ecranMoi = () => {
    afficherMoi(porte.nom, monNom(), classe.nomEnAttente, POUR_LES_RESPONSABLES, faits(relais), gestes, monIdentite());
    montrerMonTelephone();
  };
  const ecranNom = (v: Extract<Vue, { ecran: 'nom' }>) => {
    const deNouveau = demandeLIdentite() && identite() ? ' Il faudra vérifier de nouveau ton identité.' : '';
    afficherNom(porte.nom, v, v.erreurs ?? {}, { ...POUR_LES_RESPONSABLES, verront: POUR_LES_RESPONSABLES.verront + deNouveau }, faits(relais), gestes);
  };

  // Une annonce, signée de son auteur, tel que la classe le voit.
  const annonceHtml = (a: AnnonceDeLaClasse) => {
    const r = porte.responsables.find((x) => x.cle === a.auteur);
    const repondre = r ? `<button class="btn" data-geste="repondre" data-annonce="${esc(a.id)}">${ic('message-reply')}Répondre</button>` : '';
    return noteHtml(a, r ? nomDuResponsableDe(r) : 'Un responsable', r?.role ?? '', toucheEcouter(a) + repondre);
  };
  const annoncesArrivees = () => enVigueur(annoncesDeLaClasse).filter((a) => estArrive(a));
  // « À lire » : la dernière annonce arrivée, de la semaine.
  const derniereAnnonce = () =>
    annoncesArrivees()
      .filter((a) => a.arrivee >= maintenant() - SEPT_JOURS_MS)
      .sort((x, y) => x.arrivee - y.arrivee)
      .pop();
  const ecranClasse = () => {
    const liste = annoncesArrivees();
    const n = supports.enVigueur().length;
    const documentation = n
      ? `<div class="liste"><button class="rangee" data-geste="documentation">${ic('book-open', 'ic-20')}<div><b>Documentation</b><span class="mono">${n} support${n > 1 ? 's' : ''} de cours</span></div>${ic('chevron-right')}</button></div>`
      : '';
    afficher(
      'tel',
      'Classe',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Classe</h1><span class="mono">${esc(porte.nom)}</span></header>
       <main class="page">${documentation}<section class="bloc"><p class="etiquette">Annonces</p>${liste.length ? liste.map(annonceHtml).join('') : '<p class="mono">Pas encore d’annonce.</p>'}</section></main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${faits(relais)}</footer>`,
      gestes,
    );
  };

  const nomDeLaCle = (cle: string) => {
    const r = porte.responsables.find((x) => x.cle === cle);
    return r ? nomDuResponsableDe(r) : 'Un responsable';
  };
  // « Messages » : une ligne par responsable de la classe, marquée quand il y a du nouveau.
  const ecranMessages = () => {
    const maintenant = Date.now();
    const lignes = porte.responsables.map((r) => {
      const neuf = nonLus(messages, maintenant).filter((m) => m.de === r.cle).pop();
      const dernier = avec(messages, r.cle, maintenant).pop();
      const quand = neuf ? `nouveau message, ${jour(neuf.quand)}` : dernier ? jour(dernier.quand) : '';
      return `<button class="rangee" data-geste="conversation" data-cle="${r.cle}"><div><b>${esc(nomDuResponsableDe(r))}</b><span class="mono">${esc([r.role, quand].filter(Boolean).join(' · '))}</span></div>${ic('chevron-right')}</button>`;
    });
    afficher(
      'tel',
      'Messages',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Messages</h1><span class="mono">${esc(porte.nom)}</span></header>
       <main class="page"><div class="liste">${lignes.join('')}</div><p class="mono">Tu écris en privé aux responsables de ta classe. Les autres apprenants ne voient rien.</p></main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${faits(relais)}</footer>`,
      gestes,
    );
  };
  const reponseA = (id: string) => {
    const a = annoncesDeLaClasse.find((x) => x.id === id && !x.retiree);
    return a ? `en réponse à l’annonce du ${jour(a.arrivee)}` : 'en réponse à une annonce';
  };
  // La conversation avec un responsable. L'ouvrir marque ses messages comme lus, sur ce téléphone seulement.
  const ecranConversation = (v: Extract<Vue, { ecran: 'conversation' }>) => {
    const r = porte.responsables.find((x) => x.cle === v.cle);
    if (!r) {
      vue = { ecran: 'messages' };
      return ecranMessages();
    }
    const lus = marquerLus(messages, v.cle);
    if (lus) {
      messages = lus;
      garder();
    }
    const maintenant = Date.now();
    const arrive = arrivee(porte, maintenant);
    const repondA = v.annonce ? annoncesDeLaClasse.find((a) => a.id === v.annonce) : undefined;
    afficherConversation({
      qui: nomDuResponsableDe(r),
      sous: r.role,
      bulles: bullesHtml(avec(messages, v.cle, maintenant), moi.cle(), reponseA, maintenant),
      libelle: repondA ? `Ta réponse à l’annonce du ${jour(repondA.arrivee)}` : 'Ton message',
      brouillon: v.brouillon,
      erreur: v.erreur,
      arrive,
      horsDesHeures: relais.attend ? '' : `<p class="faits"><span>${heure(maintenant)} · le centre rouvre ${aQuelMoment(arrive, maintenant)}</span></p>`,
      faits: faits(relais),
      gestes,
      saisie: (texte) => {
        if (vue.ecran === 'conversation') vue = { ...vue, brouillon: texte, erreur: undefined };
      },
    });
  };

  const rendre = () => {
    if (arrete || !nav.affichee() || sousLeDoigt(rendre)) return;
    if (!classe.acceptation) return attente();
    if (vue.ecran === 'page') return vue.page.rendre();
    if (vue.ecran === 'messages') return ecranMessages();
    if (vue.ecran === 'conversation') return ecranConversation(vue);
    if (vue.ecran === 'signer') return ecranSigner(vue);
    if (vue.ecran === 'moi') return ecranMoi();
    if (vue.ecran === 'classe') return ecranClasse();
    if (vue.ecran === 'nom') return ecranNom(vue);
    if (vue.ecran === 'sans-reseau') return ecranSansReseau();
    return ecranDuJour();
  };

  // Un redessin pendant qu'on tape remettrait le nom d'avant dans les champs.
  const redessiner = () => {
    if (vue.ecran !== 'signer' && vue.ecran !== 'nom') rendre();
  };

  // Ce que la classe dit de maintenant : un appel ouvert sans ta présence, puis un cours connu
  // aujourd'hui qui n'est pas fini, puis le prochain cours.
  const moment = (): Moment => {
    if (!classe.acceptation) return { urgence: 0, attente: true };
    const ici = creneau(maintenant());
    const [debut, fin] = bornes(ici, porte);
    const annonce = annonceDuMoment();
    if (annonce?.etat === 'ouvert' && !cetteFois() && !correctionDuMoment()?.present) return { urgence: 2, prochain: debut };
    const prevu = prochain && rang(prochain) === rang(ici);
    if (maintenant() < fin && (annonce || prevu)) return { urgence: 1, prochain: debut };
    const avenir = prochain && rang(prochain) > rang(ici) ? bornes(prochain, porte)[0] : undefined;
    return { urgence: 0, prochain: avenir };
  };

  const laBoite = quiAttend((l: Lettre): boolean => {
    const envoi = 'code' in l && l.code === classe.code ? (documents.recevoirUneLettre(l) ?? demandes.recevoirUneLettre(l) ?? recherche.recevoirUneLettre(l)) : undefined;
    if (envoi !== undefined) return envoi;
    if (l.t === 'admis' && l.code === classe.code && !classe.acceptation) {
      try {
        const aJour = porteAJour(ctx, classe.code, classe.porte, [l.porte, ...(classe.passations ?? [])]);
        coeur.lire_acceptation(classe.code, l.acceptation, coeur.lire_porte(classe.code, aJour).responsables.map((r) => r.cle));
        prendreLaPorte({ ...classe, demande: undefined, porte: aJour, fil: l.fil, acceptation: l.acceptation });
        ecouterLAppel();
      } catch {
        return false; // Une admission qu'un responsable n'a pas signée ne compte pas.
      }
    } else if (l.t === 'recu' && presences.some((p) => p.seance === l.seance && !p.recu)) {
      // Au rechargement, les relais renvoient les lettres de la semaine : un reçu déjà noté ne
      // change rien, et un nouveau ne fait quitter que l'écran du QR à montrer.
      presences = presences.map((p) => (p.seance === l.seance ? { ...p, recu: { quand: l.quand, par: l.par } } : p));
      garder();
      if (vue.ecran === 'sans-reseau') vue = { ecran: 'jour' };
    } else if ((l.t === 'recu' || l.t === 'refus') && !presences.some((p) => p.seance === l.seance)) {
      // Signée sur un autre appareil, elle arrive parfois après la réponse.
      return !plusieursAppareils();
    } else if (l.t === 'arrive' && l.code === classe.code) {
      // L'étiquette dit lequel : la même photo jointe deux fois est deux fichiers. L'empreinte n'est
      // que dans la justification, que seul un responsable a pu ouvrir.
      const recu = justifications.find((j) => {
        if (!j.justificatif || j.recu) return false;
        const { etiquette, empreinte } = lireLeTexte(coeur, j.justificatif!);
        return etiquette === l.etiquette && empreinte === l.empreinte;
      });
      if (!recu) return true;
      noterLeJustificatif(recu.justificatif!, { recu: true });
      fichiers().then((f) => f.balayer(coeur));
      return true;
    } else if (l.t === 'suivi' && l.code === classe.code) {
      // Un responsable dit qu'un tuteur voit ses présences, ou ne les voit plus. Le dernier mot compte.
      try {
        const { quand, contenu } = coeur.lire_entre_responsables(classe.code, l.lettre, responsables());
        const { t, cle, suit } = JSON.parse(contenu);
        if (t !== 'suivi' || cle !== moi.cle() || quand <= (classe.tuteur?.quand ?? 0)) return true;
        classe = { ...classe, tuteur: { suit, quand } };
      } catch {
        return false; // Une lettre qu'un responsable n'a pas signée ne compte pas.
      }
      garder();
      if (vue.ecran !== 'page') return true;
    } else if (l.t === 'correction' && l.code === classe.code) {
      // Celui qui a tenu l'appel a corrigé sa feuille.
      try {
        const { de, quand, contenu } = coeur.lire_entre_responsables(classe.code, l.lettre, responsables());
        const { t, cle, date, demi, present, arrivee, depart, motif } = JSON.parse(contenu);
        const c: CorrectionRecue = { date, demi, present, arrivee, depart, motif, par: de, quand };
        if (t !== 'correction' || cle !== moi.cle() || date < depuis(HUIT_SEMAINES) || quand <= (correctionDe(c)?.quand ?? 0)) return true;
        corrections = [...corrections.filter((x) => !pareil(x, c)), c];
      } catch {
        return false; // Une lettre qu'un responsable n'a pas signée ne compte pas.
      }
      garder();
      if (vue.ecran !== 'jour' && vue.ecran !== 'page') return true;
    } else if (l.t === 'identite' && l.code === classe.code) {
      const i = lireIdentite(coeur, classe.code, l.identite, responsables());
      if (!i) return false; // Une vérification qu'un responsable n'a pas signée ne compte pas.
      const identites = i.cle === moi.cle() ? garderLIdentite(classe.identites, i) : undefined;
      if (!identites) return true;
      classe = { ...classe, identites };
      garder();
      if (vue.ecran !== 'moi') return true;
    } else if (l.t === 'message' && l.code === classe.code) {
      // Un apprenant ne lit que les messages des responsables de la porte : jamais ceux d'un autre apprenant.
      const m = lireMessage(coeur, classe.code, l.message, moi.cle(), responsables());
      if (!m) return false;
      if (dejaGarde(messages, m)) return true;
      messages = [...messages, m.de === moi.cle() ? m : { ...m, nouveau: true }];
      garder();
      if (vue.ecran !== 'jour' && vue.ecran !== 'messages' && vue.ecran !== 'conversation') return true;
    } else if (l.t === 'refus') {
      // Au rechargement, un refus déjà lu revient : il ne vise que la présence qu'il a refusée.
      const refusee = presences.find((p) => p.seance === l.seance && !p.recu && (!l.presence || l.presence === p.presence));
      if (!refusee) return true;
      // En deux groupes, chaque formateur reçoit la présence, et seul celui dont la salle montrait ce
      // code la compte : l'erreur attend que tous les appels encore ouverts l'aient refusée.
      const refus = [...(refusee.refus ?? []).filter((r) => r.de !== l.de), ...(l.de ? [{ de: l.de, raison: l.raison }] : [])];
      const encorePossible = !!l.de && annonces.some((a) => a.seance === l.seance && a.etat === 'ouvert' && !refus.some((r) => r.de === a.par));
      presences = encorePossible ? presences.map((p) => (p === refusee ? { ...p, refus } : p)) : presences.filter((p) => p !== refusee);
      garder();
      if (!encorePossible && signeIci) versSigner(refusee.presence.split('.')[2] ?? '', refus.some((r) => r.raison === 'code-perime') ? 'code-perime' : l.raison);
      return true;
    } else {
      return true;
    }
    rendre();
    return true;
  });
  arrets.push(recevoir(coeur, relais, moi, laBoite.lire));
  const chaqueSeconde = setInterval(() => {
    const avant = classe.nomEnAttente;
    envoyerLeNomALHeure();
    if (vue.ecran === 'moi' && nav.affichee()) {
      if (avant || unSeRetire()) rendre();
      else montrerMonTelephone();
    }
    for (const x of [documents, demandes, recherche]) x.chaqueSeconde();
  }, 1000);
  // Les voix de l'appareil se chargent après la page : « Écouter » apparaît quand elles sont là.
  const voixChargees = () => (vue.ecran === 'jour' || vue.ecran === 'classe' || vue.ecran === 'page') && rendre();
  if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', voixChargees);
  envoyerLeNomALHeure();
  envoyerLesJustificatifs();
  void suivreLesFichiers();
  const reseauAttendu = setTimeout(() => vue.ecran === 'jour' && rendre(), JOINDRE_MS + 100);
  ecouterLAppel();
  arrets.push(ecouterLaPorte(coeur, relais, classe.code, laPorte.lire));

  return {
    code,
    porte: () => porte,
    rendre,
    revenir: () => quitter({ ecran: 'jour' }),
    aLEntree: () => vue.ecran === 'jour',
    moment,
    actualiser: redessiner,
    prendre: (completee) => {
      classe = completee;
      porte = coeur.lire_porte(classe.code, classe.porte);
      lireLaClasse();
      void suivreLesFichiers();
      relireCeQuiAttend();
      redessiner();
    },
    arreter: () => {
      arrete = true;
      if (vue.ecran === 'signer' && nav.affichee()) couper();
      if (vue.ecran === 'page') vue.page.fermer?.();
      attendus?.suivre([]);
      for (const fin of arrets) fin();
      clearInterval(chaqueSeconde);
      clearTimeout(reseauAttendu);
      document.removeEventListener('keydown', auClavier);
      if ('speechSynthesis' in window) speechSynthesis.removeEventListener('voiceschanged', voixChargees);
    },
  };
}
