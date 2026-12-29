// Les classes de ce téléphone. Chacune a son suivi, qui lit ses lettres, ses annonces et sa porte
// même quand une autre est à l'écran. Une seule s'affiche : la classe du moment, choisie avec
// l'heure, les horaires et les cours passés, ou celle qu'on choisit dans « Mes cours ». Chez un
// responsable, une tablette ou un ordinateur montre plusieurs fenêtres à la fois (fenetres.ts).

import { apprenant } from './apprenant';
import type { SaPart, leBureau as faireLeBureau } from './bureau';
import type { Coeur } from './coeur';
import { type Contexte, type ContexteEntier, aLeCoeurEntier, faits } from './contexte';
import { joursEntre } from './creneaux';
import { sansClasse } from './entree';
import { CLASSES_AU_PLUS, type ClasseGardee, classes, ecrire, estResponsable, garderClasse, lire, mesAppareils, oublierClasse, plusieursAppareils, pourUnResponsable } from './etat';
import { type Lettre, distribuer, recevoir } from './lettres';
import { type Correspondance, afficherLesMessages } from './messages';
import type { DuCours } from './mon-fil';
import { attendreLeReseau, charger, oublierLeLien, prendreLaDerniereVersion } from './pages';
import type { Paquets } from './paquets';
import { enTitre } from './textes';
import { afficher, cetAppareil, dateIso, esc, horaire, ic, jour, lAppareil, sousLeDoigt } from './vue';

/// Ce qu'une classe dit de maintenant : de quoi choisir la classe du moment et ranger « Mes cours ».
export interface Moment {
  /// 2 : un appel ouvert, 1 : un cours aujourd'hui qui n'est pas fini, 0 : rien maintenant, -1 : une
  /// classe qui ne s'ouvre pas.
  urgence: number;
  /// Le début du cours de maintenant, ou du prochain cours connu, en millisecondes.
  prochain?: number;
  /// La demande d'entrée attend un responsable.
  attente?: boolean;
}

/// Le suivi d'une classe : ce que l'écran de la classe offre au reste de l'app.
export interface Suivi {
  readonly code: string;
  /// Son nom et son centre. Rien si cette version de l'app ne sait pas lire la classe.
  porte(): { nom: string; centre: string } | undefined;
  /// Son écran d'entrée se montre à côté de la fenêtre ouverte, s'il y a la place. Au bureau du centre,
  /// une classe n'en a un que pendant l'appel.
  entreeACote?(): boolean;
  /// Chez un responsable : ce que voit la salle prend tout l'écran, à la place des fenêtres.
  enGrand?(): boolean;
  /// Chez un responsable : ce que la classe donne au bureau du centre.
  bureau?: SaPart;
  rendre(): void;
  /// Remet la classe à son écran d'entrée, sans dessiner.
  revenir(): void;
  aLEntree(): boolean;
  moment(): Moment;
  /// Le réseau a changé, ou l'heure : l'écran suit, sauf celui où l'on écrit.
  actualiser(): void;
  arreter(): void;
  /// Chez un responsable : ceux à qui il peut écrire dans la classe, et ce qu'ils se sont écrit.
  correspondances?(): Correspondance[];
  /// Chez un responsable : ouvre la conversation avec quelqu'un de la classe.
  conversation?(cle: string): void;
  /// Chez un responsable : ouvre la page d'un apprenant, trouvé par son nom.
  apprenant?(cle: string): void;
  /// Un autre appareil de la personne a complété la classe, déjà gardée. Ce qu'on tape à l'écran y reste.
  prendre?(classe: ClasseGardee): void;
  /// Chez un responsable : ce qu'un autre de ses appareils dit d'un appel de la classe, ou de l'écran de la salle.
  entendre?(mot: DuCours): void;
  /// Chez un responsable : ce qu'il garde de la classe à part d'elle.
  paquets?: Paquets;
  /// Chez un responsable : les feuilles d'un PDF enregistré sur un autre de ses appareils.
  exportees?(feuilles: string[], quand: number): void;
  /// Chez un responsable : un autre de ses appareils répond à celui-ci, qui a redemandé à cette heure ce qui lui manque.
  rendueAilleurs?(cle: string, demande: number): void;
}

/// Ce que l'app offre au suivi d'une classe.
export interface Navigation {
  /// Sa classe est à l'écran : lui seul dessine. Avec plusieurs fenêtres, celle de droite est la sienne.
  affichee(): boolean;
  /// Dessine ce qui est à côté de la fenêtre ouverte, quand il y a la place : son écran d'entrée, et la
  /// liste des classes.
  aCote(entree: () => void): void;
  /// La fenêtre de droite devient la sienne : on y ouvre quelque chose de sa classe. Depuis une ligne du
  /// bureau, sa classe passe à l'écran.
  prendre(depuisLeBureau: boolean): void;
  /// Sa classe passe à l'écran, sauf si on écrit dans une autre.
  venir(): void;
  /// Ce que voit la salle prend tout l'écran, ou le rend aux fenêtres.
  disposer(): void;
  /// Ce responsable a le bureau du centre.
  auBureau(): boolean;
  leBureau(): void;
  /// Ce que sait sa classe a changé : le bureau suit.
  change(): void;
  /// Le téléphone suit plusieurs classes, et leur liste n'est pas à côté.
  plusieurs(): boolean;
  mesCours(): void;
  /// Le geste qui y mène. Au bureau du centre, au téléphone, une classe s'ouvre depuis cette liste : c'est un
  /// « Retour », que suit celui du téléphone.
  versLesClasses(): 'retour' | 'mesCours';
  /// Quelque chose a changé qui peut faire de sa classe la classe du moment.
  aChange(): void;
  /// Sa classe a changé de nature, ou n'est plus là : un adjoint accepté, une demande retirée.
  relancer(): void;
  /// « Messages » chez un responsable, pour toutes ses classes. Depuis les entrées, la recherche
  /// repart de zéro ; au retour d'une conversation, elle reste.
  messages(depuisLeMenu?: boolean): void;
  /// Un message est arrivé, ou a été lu : la liste de « Messages » suit, si elle est à l'écran.
  messagesChangent(): void;
  /// « Chercher un nom », au retour de la page d'un apprenant.
  chercher(): void;
}

let ctx: Contexte | undefined;
const suivis = new Map<string, Suivi>();

// Les écrans des responsables se chargent à part : un apprenant ne les télécharge pas, et son
// premier chargement tient sous 300 Ko (docs/regles.md, partie 4).
type EcransDesResponsables = typeof import('./formateur') & typeof import('./creer') & typeof import('./adjoint') & typeof import('./fenetres') & typeof import('./bureau') & { ctx: ContexteEntier };
let responsables: EcransDesResponsables | undefined;
export async function chargerLesEcransDesResponsables(contexte: Contexte): Promise<EcransDesResponsables> {
  if (!aLeCoeurEntier(contexte)) {
    // La page s'est ouverte chez un apprenant, avec le cœur léger, et un autre onglet vient de créer
    // une classe : en s'ouvrant à nouveau, elle prend le cœur entier.
    location.reload();
    return new Promise(() => {});
  }
  const ecrans = await charger(() => Promise.all([import('./formateur'), import('./creer'), import('./adjoint'), import('./fenetres'), import('./bureau'), import('./base-des-classes')])).catch(attendreLeReseau);
  const [formateur, creer, adjoint, fenetres, bureau, { ouvrirLaBase }] = ecrans;
  await ouvrirLaBase();
  responsables ??= { ...formateur, ...creer, ...adjoint, ...fenetres, ...bureau, ctx: contexte };
  return responsables;
}
// La classe à l'écran, ou la dernière, quand « Mes cours » ou « Créer une classe » la recouvre.
let affichee: string | undefined;
type HorsClasse = 'bureau' | 'mes-cours' | 'messages' | 'chercher' | 'creer';
let aLEcran: 'classe' | HorsClasse | 'ailleurs' = 'classe';
// « À compléter » est à l'écran, ou ce qu'on y a ouvert.
let duBureau = false;
// « Retour » dans « Messages », « Chercher un nom » et « Créer une classe ».
let revenirDuDepart = () => {};
let ecranCreer = () => {};
let minuteEcoulee: ReturnType<typeof setInterval> | undefined;

let leBureau: ReturnType<typeof faireLeBureau> | undefined;
/// Le bureau du centre, quand ce responsable en est dans une classe au moins.
function bureau(): typeof leBureau {
  if (!responsables || ![...suivis.values()].some((s) => s.bureau?.duCentre())) return undefined;
  return (leBureau ??= responsables.leBureau({
    ctx: responsables.ctx,
    suivis: () => [...suivis.values()],
    classe: () => affichee,
    estOuvert: () => duBureau,
    ici: () => (aLEcran === 'bureau' || (aLEcran === 'classe' && duBureau) ? 'bureau' : aLEcran === 'classe' ? affichee : undefined),
    ouvrir: () => montrerLeBureau(true),
    choisir: montrer,
    classes: ouvrirMesCours,
    messages: () => ouvrirMessages(true),
    chercher: ouvrirLaRecherche,
    quitterLaRecherche: () => revenirDuDepart(),
    apprenant: (code, cle) => devenir(code).apprenant!(cle),
    creer: ouvrirCreer,
  }));
}

/// « Classes » au bureau du centre, « Mes cours » chez un formateur, « Mes classes » chez un apprenant.
export const titreDesClasses = (): string => (bureau() ? 'Classes' : classes().some(estResponsable) ? 'Mes cours' : 'Mes classes');

/// Les secrets d'une classe se tirent de son code en 140 ms, à chaque ouverture : le téléphone les
/// garde avec la classe, et le cœur les reprend (docs/mesures.md).
export function reprendreLesSecrets(coeur: Coeur, classe: ClasseGardee): void {
  try {
    if (classe.secrets) return coeur.reprendre_les_secrets(classe.code, classe.secrets);
  } catch {
    // Des secrets qu'il ne relit pas, le cœur les tire à nouveau du code.
  }
  garderClasse({ ...classe, secrets: coeur.secrets_de_la_classe(classe.code) });
}

/// Un appareil suit vingt classes au plus : en rejoindre ou en créer une de plus s'arrête là, et le dit.
export function plein(contexte: Contexte): boolean {
  if (classes().length < CLASSES_AU_PLUS) return false;
  ctx = contexte;
  aLEcran = 'ailleurs';
  oublierLeLien();
  afficher(
    'tel',
    'Vingt classes',
    `<header class="barre"><h1 class="barre-titre">Vingt classes</h1></header>
     <main class="page"><section class="reponse">${ic('info-box', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Vingt classes au plus</h2><p class="mono">Cet appareil en suit déjà ${CLASSES_AU_PLUS}. Une classe fermée libère sa place.</p></div></section></main>
     <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div></footer>`,
    { retour: () => ouvrirLesClasses(contexte) },
  );
  return true;
}

function suivre(classe: ClasseGardee): Suivi {
  const code = classe.code;
  const nav: Navigation = {
    affichee: () => aLEcran === 'classe' && affichee === code,
    aCote: (entree) => {
      if (affichee !== code) return;
      if (yALaPlace('entree') && !responsables!.auBureau()) responsables!.dessiner('entree', entree);
      dessinerACote();
    },
    prendre: (depuisLeBureau) => {
      if (depuisLeBureau) {
        if (affichee !== code) {
          suivis.get(affichee ?? '')?.revenir();
          // Couchée, une tablette montre une classe à côté d'« À compléter » : celle-ci la remplace.
          if (aLEcran === 'classe') responsables!.oublier();
        }
        [affichee, aLEcran] = [code, 'classe'];
      } else if (affichee === code && yALaPlace('entree')) aLEcran = 'classe';
      if (affichee === code) disposer();
    },
    venir: () => {
      if (!nav.affichee() && !onEcrit()) devenir(code);
    },
    disposer: () => disposer(),
    auBureau: () => !!bureau(),
    leBureau: () => montrerLeBureau(false),
    change: () => leBureau && bientot(),
    plusieurs: () => suivis.size > 1 && !yALaPlace('cote'),
    mesCours: ouvrirMesCours,
    versLesClasses: () => (bureau() ? 'retour' : 'mesCours'),
    aChange: reconsiderer,
    relancer: () => relancer(code),
    messages: (depuisLeMenu = false) => ouvrirMessages(depuisLeMenu),
    messagesChangent: () => aLEcran === 'messages' && ecranMessages(),
    chercher: () => {
      ouvrir('chercher');
      dessinerHorsClasse();
    },
  };
  try {
    reprendreLesSecrets(ctx!.coeur, classe);
    if (classe.role === 'apprenant') return apprenant(ctx!, code, nav);
    const { formateur, attenteDAdjoint, ctx: entier } = responsables!;
    return estResponsable(classe) && classe.fil ? formateur(entier, code, nav) : attenteDAdjoint(entier, code, nav);
  } catch (e) {
    console.error(e);
    return classeIllisible(code, nav);
  }
}

// Une classe donnée par un autre appareil de la personne arrive parfois après ses lettres, et après son appel : les
// relais ne les redonnent qu'à l'ouverture suivante. Ils l'attendent ici.
const EN_AVANCE_AU_PLUS = 1000;
let lettresEnAvance: Lettre[] = [];
let motsEnAvance: DuCours[] = [];
let boiteSuivie = false;
function suivreLaBoite(): void {
  if (boiteSuivie || !(suivis.size || plusieursAppareils())) return;
  boiteSuivie = true;
  recevoir(ctx!.coeur, ctx!.relais, ctx!.moi, (l) => {
    if ('code' in l && l.code && !suivis.has(l.code) && plusieursAppareils() && lettresEnAvance.length < EN_AVANCE_AU_PLUS) lettresEnAvance.push(l);
  });
}
/// La classe telle qu'elle est ouverte sur cet appareil, une fois qu'elle l'est.
export const leSuivi = (code: string): Suivi | undefined => suivis.get(code);
/// Ce qu'un autre appareil de la personne dit d'un appel, ou de l'écran de la salle.
export function entendre(mot: DuCours): void {
  const suivi = suivis.get(mot.code);
  if (suivi) suivi.entendre?.(mot);
  else motsEnAvance.push(mot);
}
function lancerLeSuivi(classe: ClasseGardee): void {
  const { code } = classe;
  const suivi = suivre(classe);
  suivis.set(code, suivi);
  const mots = motsEnAvance.filter((m) => m.code === code && m.t !== 'montrer');
  const lettres = lettresEnAvance.filter((l) => 'code' in l && l.code === code);
  motsEnAvance = motsEnAvance.filter((m) => !mots.includes(m));
  lettresEnAvance = lettresEnAvance.filter((l) => !lettres.includes(l));
  for (const mot of mots) suivi.entendre?.(mot);
  distribuer(lettres);
}
/// Ce qu'un téléphone a demandé de montrer à la salle avant que l'app soit ouverte ici.
function montrerCeQuiEstDemande(): void {
  const mots = motsEnAvance.filter((m) => suivis.has(m.code));
  motsEnAvance = motsEnAvance.filter((m) => !mots.includes(m));
  mots.forEach(entendre);
}

/// Une classe abîmée, ou gardée par une version plus récente. Les autres s'ouvrent quand même. Celle-ci
/// reste telle quelle, avec l'appel qui y est ouvert (docs/regles.md, règle 10).
function classeIllisible(code: string, nav: Navigation): Suivi {
  prendreLaDerniereVersion(nav.affichee);
  const rendre = () => {
    if (!nav.affichee()) return;
    afficher(
      'tel',
      'Classe',
      `<header class="barre"><h1 class="barre-titre">Classe</h1></header>
       <main class="page"><section class="reponse">${ic('info-box', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Cette classe ne s’ouvre pas</h2><p class="mono">Cette version d’Opn-Link ne sait pas lire ce que l’appareil en garde. Rien n’est effacé.</p></div></section></main>
       <footer class="bas"><div class="gestes">${nav.plusieurs() ? `<button class="btn retour" data-geste="${nav.versLesClasses()}">${ic('arrow-left', 'ic-20')}${titreDesClasses()}</button>` : ''}<button class="touche" data-geste="reessayer">${ic('reload', 'ic-24')}<span>Réessayer</span></button></div></footer>`,
      { mesCours: nav.mesCours, retour: nav.mesCours, reessayer: () => location.reload() },
    );
  };
  return { code, porte: () => undefined, rendre, revenir: () => {}, aLEntree: () => true, moment: () => ({ urgence: -1 }), actualiser: () => {}, arreter: () => {} };
}

/// Ouvre les classes du téléphone, et montre celle demandée, ou la classe du moment.
export function ouvrirLesClasses(contexte: Contexte, code?: string): void {
  ctx = contexte;
  arrivent = false;
  const gardees = classes();
  // Un autre onglet a pu créer une classe : cette page n'en a que la copie.
  if (pourUnResponsable() && (!responsables || gardees.some((c) => c.enBase))) {
    chargerLesEcransDesResponsables(contexte).then(() => ouvrirLesClasses(contexte, code));
    return;
  }
  for (const [c, suivi] of suivis) {
    if (gardees.some((g) => g.code === c)) continue;
    suivi.arreter();
    suivis.delete(c);
  }
  for (const classe of gardees) if (!suivis.has(classe.code)) lancerLeSuivi(classe);
  suivreLaBoite();
  contexte.relais.changement = bientot;
  if (!minuteEcoulee) {
    document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? reconsiderer() : garderLesVerifiees()));
    minuteEcoulee = setInterval(suivreLHeure, 1000);
    addEventListener('resize', disposer);
    addEventListener('place', actualiser);
  }
  if (!suivis.size) {
    affichee = undefined;
    aLEcran = 'ailleurs';
    disposer();
    const miens = mesAppareils();
    arrivent = !!miens?.relie && !miens.servi;
    return arrivent ? classesEnRoute() : sansClasse(contexte);
  }
  const { suivi, moment } = duMoment()!;
  if (code && suivis.has(code)) montrer(code);
  // Le centre arrive à son bureau, sauf pendant un appel qu'il tient.
  else if (!bureau() || moment.urgence === 2) montrer(suivi.code);
  else {
    if (!suivis.has(affichee ?? '')) affichee = suivi.code;
    montrerLeBureau(true);
  }
  montrerCeQuiEstDemande();
}

// L'appareil vient de se relier, et n'a encore reçu aucune classe.
let arrivent = false;
function classesEnRoute(): void {
  const [autre] = mesAppareils()!.autres;
  afficher(
    'tel',
    'Tes classes arrivent',
    `<header class="barre"><h1 class="barre-titre">Opn-Link</h1></header>
     <main class="page"><section class="reponse">${ic('link', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Tes classes arrivent</h2><p class="mono">garde Opn-Link ouvert sur ${lAppareil('ton', autre.sorte)}</p></div></section></main>
     <footer class="bas">${faits(ctx!.relais, `${enTitre(cetAppareil())} est relié`)}</footer>`,
    {},
  );
}

// L'autre appareil dit d'abord la classe qu'il montrait. Une grosse classe arrive après les autres : l'écran, ouvert sur
// la première venue, passe alors à elle, sauf si la personne a déjà fait un geste.
let ouverteSur = 0;

/// Une classe que donne un autre appareil de la personne : neuve ici, ou complétée. `dite` : l'heure de son mot.
export function accueillir(classe: ClasseGardee, dite: number): void {
  const { code } = classe;
  const avant = classes().find((c) => c.code === code);
  garderClasse(classe);
  if (!ctx) return;
  const suivi = suivis.get(code);
  // Une demande acceptée change la nature de l'écran.
  if (suivi?.prendre && !avant?.fil === !classe.fil) return suivi.prendre(classe);
  if (suivi) return relancer(code);
  if (arrivent) {
    ouverteSur = dite;
    return ouvrirLesClasses(ctx);
  }
  const suite = () => {
    const gardee = classes().find((c) => c.code === code);
    if (gardee && !suivis.has(code)) lancerLeSuivi(gardee);
    if (dite >= ouverteSur || aLEcran !== 'classe') actualiser();
    else {
      ouverteSur = dite;
      montrer(code);
    }
    montrerCeQuiEstDemande();
  };
  if (classe.role === 'apprenant' || responsables) suite();
  else void chargerLesEcransDesResponsables(ctx).then(suite);
}
/// Une classe que la personne a quittée sur un autre appareil.
export function congedier(code: string): void {
  oublierClasse(code);
  if (ctx) relancer(code);
}

/// « À compléter » passe à l'écran. `deNouveau` : on y arrive, on ne revient pas d'une de ses lignes.
function montrerLeBureau(deNouveau: boolean): void {
  if (!bureau()) return ouvrirLesClasses(ctx!, affichee);
  ouvrir('bureau');
  duBureau = true;
  if (deNouveau) leBureau!.arriver();
  disposer();
  dessiner();
}

function montrer(code: string): void {
  // D'abord : au bureau, une classe n'a plus d'écran d'entrée une fois son appel fini.
  suivis.get(code)!.revenir();
  devenir(code).rendre();
  dessinerACote();
}

/// Cette classe passe à l'écran, à la place de celle qui y était, ou du bureau.
function devenir(code: string): Suivi {
  if (affichee !== code || aLEcran === 'bureau') {
    suivis.get(affichee ?? '')?.revenir();
    responsables?.oublier(aLEcran === 'messages' || aLEcran === 'chercher');
  }
  affichee = code;
  aLEcran = 'classe';
  duBureau = false;
  ecrire('derniere-classe', code);
  disposer();
  return suivis.get(code)!;
}

const yALaPlace = (place: 'cote' | 'entree'): boolean => !!responsables?.yALaPlace(place);

/// Autant de fenêtres que l'écran en tient, chez un responsable qui suit une classe. Aucune quand la salle le regarde.
function disposer(): void {
  const suivi = suivis.get(affichee ?? '');
  const seule = bureau() ? 'bureau' : 'seule';
  const quoi = suivi?.enGrand?.() ? 'salle' : aLEcran !== 'bureau' && suivi?.entreeACote?.() ? 'cours' : seule;
  responsables?.disposer(suivi && quoi, dessiner, () => (aLEcran === 'classe' ? suivis.get(affichee ?? '')?.porte()?.nom : undefined));
}

function dessiner(): void {
  if (aLEcran === 'mes-cours' && yALaPlace('cote')) aLEcran = duBureau ? 'bureau' : 'classe';
  // Couchée, une tablette garde « À compléter » au milieu : à droite, il y a une classe.
  if (aLEcran === 'bureau' && yALaPlace('entree')) [aLEcran, duBureau] = ['classe', false];
  dessinerACote();
  suivis.get(affichee ?? '')?.rendre();
  dessinerHorsClasse();
  if (aLEcran === 'creer') ecranCreer();
}
/// Ce qui est à l'écran sans être d'une classe.
function dessinerHorsClasse(): void {
  if (aLEcran === 'mes-cours') ecranMesCours();
  else if (aLEcran === 'messages') ecranMessages();
  else if (aLEcran === 'chercher') bureau()?.recherche();
  else if (aLEcran === 'bureau') responsables!.dessiner('repos', bureau()!.aCompleter);
}

/// Ce qui est à côté de la classe sans être à elle : la liste des classes, et « À compléter ».
function dessinerACote(): void {
  if (yALaPlace('cote')) responsables!.dessiner('cote', ecranMesCours);
  if (yALaPlace('entree') && responsables!.auBureau()) responsables!.dessiner('entree', bureau()!.aCompleter);
}

// La classe du moment : un appel ouvert, puis un cours aujourd'hui qui n'est pas fini, puis le
// prochain cours le plus proche. À égalité, la dernière classe montrée.
interface Rangee {
  suivi: Suivi;
  moment: Moment;
}
const rangees = (aEgalite: (a: Suivi, b: Suivi) => number): Rangee[] => {
  const tard = (m: Moment) => m.prochain ?? Number.MAX_SAFE_INTEGER;
  return [...suivis.values()]
    .map((suivi) => ({ suivi, moment: suivi.moment() }))
    .sort((a, b) => b.moment.urgence - a.moment.urgence || tard(a.moment) - tard(b.moment) || aEgalite(a.suivi, b.suivi));
};
const duMoment = (): Rangee | undefined => {
  const derniere = lire<string>('derniere-classe');
  return rangees((a, b) => Number(b.code === derniere) - Number(a.code === derniere))[0];
};

const onEcrit = (): boolean => !!document.activeElement?.matches('textarea, input:not([type="radio"])');

// Un appel s'ouvre dans une autre classe pendant qu'on regarde l'écran d'entrée d'une classe où
// rien ne presse : l'app montre celle de l'appel. Au milieu d'un geste, elle ne bouge pas.
function reconsiderer(): void {
  if (sousLeDoigt(reconsiderer)) return;
  dessinerACote();
  if (aLEcran !== 'classe' || !affichee || bureau() || onEcrit()) return;
  const actuelle = suivis.get(affichee);
  if (!actuelle?.aLEntree()) return;
  const meilleure = duMoment()!;
  if (meilleure.suivi.code !== affichee && meilleure.moment.urgence > actuelle.moment().urgence) montrer(meilleure.suivi.code);
}

// Des lettres arrivent ensemble, et des envois partent d'un coup : l'écran se redessine une fois pour tous. Ce que
// fait un geste se voit dès qu'il finit. Une case, elle, se coche après le clic : la réécrire avant perdrait la réponse.
let prevu: ReturnType<typeof setTimeout> | undefined;
function bientot(): void {
  prevu ??= setTimeout(redessiner, 100);
}
function redessiner(): void {
  clearTimeout(prevu);
  prevu = undefined;
  actualiser();
}
document.addEventListener('click', (e) => {
  if (!(e.target as Element).closest('[data-geste]')) return;
  ouverteSur = 0;
  if (prevu) redessiner();
});

function actualiser(): void {
  if (sousLeDoigt(actualiser)) return;
  dessinerACote();
  dessinerHorsClasse();
  if (aLEcran === 'classe' || yALaPlace('entree')) suivis.get(affichee ?? '')?.actualiser();
}

// Les écrans disent ce qui presse, ce qui est en retard, et ce qui arrive à l'ouverture de la classe.
// Une app restée ouverte redessine le sien à chaque minute, dès qu'on la regarde.
let minute = 0;
function suivreLHeure(): void {
  const ici = Math.floor(Date.now() / 60_000);
  if (ici === minute || document.visibilityState !== 'visible') return;
  minute = ici;
  garderLesVerifiees();
  actualiser();
}
/// Les signatures que le cœur a vérifiées, il ne les revérifie pas à l'ouverture suivante.
function garderLesVerifiees(): void {
  const texte = ctx!.coeur.signatures_verifiees();
  if (texte) ecrire('verifiees', texte);
}

function relancer(code: string): void {
  suivis.get(code)?.arreter();
  suivis.delete(code);
  const classe = classes().find((c) => c.code === code);
  if (classe) lancerLeSuivi(classe);
  if (aLEcran === 'classe' && affichee === code) return ouvrirLesClasses(ctx!, classe ? code : undefined);
  // Celle qui n'est plus là ne reste pas derrière ce qui est à l'écran.
  if (!suivis.has(affichee ?? '')) affichee = duMoment()?.suivi.code;
  actualiser();
}

/// Ce qui n'est pas d'une classe s'ouvre à la place de ce qu'on y avait ouvert.
function ouvrir(quoi: HorsClasse): void {
  suivis.get(affichee ?? '')?.revenir();
  aLEcran = quoi;
  dessinerACote();
}

/// La même chose, d'où « Retour » ramène là où on était : la liste des classes, « À compléter », ou cette
/// classe. Au bureau, à l'ordinateur, le chemin dit que c'est « À compléter ».
function partirVers(quoi: HorsClasse): void {
  const code = affichee;
  revenirDuDepart = aLEcran === 'mes-cours' ? ouvrirMesCours : duBureau || responsables?.auChemin() ? () => montrerLeBureau(false) : () => ouvrirLesClasses(ctx!, code);
  ouvrir(quoi);
}

function ouvrirMesCours(): void {
  if (yALaPlace('cote')) return montrer(affichee!);
  ouvrir('mes-cours');
  ecranMesCours();
}

function ouvrirCreer(): void {
  partirVers('creer');
  chargerLesEcransDesResponsables(ctx!).then((r) => {
    ecranCreer = () => r.creer(r.ctx, revenirDuDepart, bureau() ? 'centre' : 'formateur');
    if (aLEcran === 'creer') ecranCreer();
  });
}

// « aujourd'hui, 13 h 30 », « mer. 18, 9 h » dans la semaine, puis la date entière.
function quand(ms: number): string {
  const d = new Date(ms);
  const heure = horaire(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`);
  const dans = joursEntre(dateIso(Date.now()), dateIso(ms));
  if (dans === 0) return `aujourd’hui, ${heure}`;
  if (dans < 7) return `${new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(d)} ${d.getDate()}, ${heure}`;
  return `${jour(ms)}, ${heure}`;
}

// « Mes cours » range les classes par l'heure du prochain cours (conception, partie 4), et par nom celles
// qui n'en ont pas : une ligne ne change pas de place quand on la choisit. À côté de la classe, une
// colonne : la liste seule, et de quoi en créer une.
function ecranMesCours(): void {
  const enColonne = yALaPlace('cote');
  const auCentre = bureau();
  if (auCentre) return enColonne ? auCentre.colonne() : auCentre.liste();
  const titre = titreDesClasses();
  const chevron = enColonne ? '' : ic('chevron-right');
  const nomDe = (s: Suivi) => s.porte()?.nom ?? '';
  const lignes = rangees((a, b) => nomDe(a).localeCompare(nomDe(b), 'fr')).map(({ suivi, moment }) => {
    const ici = suivi.code === affichee ? ' ici' : '';
    const ligne = (nom: string, sous: string) =>
      `<button class="rangee${ici}" data-geste="choisir" data-code="${suivi.code}"${ici ? ' aria-current="true"' : ''}><div><b>${esc(nom)}</b><span class="mono">${esc(sous)}</span></div>${chevron}</button>`;
    const porte = suivi.porte();
    if (!porte) return ligne('Une classe', 'ne s’ouvre pas');
    const maintenant = moment.urgence === 2 || (moment.urgence === 1 && (moment.prochain ?? 0) <= Date.now());
    const etat = moment.attente ? 'demande envoyée' : maintenant ? 'maintenant' : moment.prochain ? quand(moment.prochain) : '';
    return ligne(porte.nom, [etat, porte.centre].filter(Boolean).join(' · '));
  });
  const boutonCreer = `<button class="btn" data-geste="creer">${ic('plus')}Créer une classe</button>`;
  const plein = classes().length >= CLASSES_AU_PLUS && '<p class="mono">Vingt classes au plus sur cet appareil.</p>';
  const pourCreer = classes().some(estResponsable) ? plein || (enColonne ? boutonCreer : `<div class="note-gestes">${boutonCreer}</div>`) : '';
  const barre = `<header class="barre"><h1 class="barre-titre" tabindex="-1">${titre}</h1></header>`;
  afficher(
    'tel',
    titre,
    enColonne
      ? `${barre}<div class="fen-corps serre">${lignes.join('')}</div>${pourCreer && `<div class="cote-bas">${pourCreer}</div>`}`
      : `${barre}
     <main class="page">
       <div class="liste">${lignes.join('')}</div>
       ${pourCreer}
     </main>
     <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${faits(ctx!.relais)}</footer>`,
    {
      choisir: (c) => ouvrirLesClasses(ctx!, c.dataset.code),
      creer: ouvrirCreer,
      retour: () => ouvrirLesClasses(ctx!, affichee),
    },
  );
}

/// « Chercher un nom », dans toutes les classes de ce responsable.
function ouvrirLaRecherche(): void {
  partirVers('chercher');
  bureau()!.chercher();
}

// « Messages » chez un responsable : toutes ses classes, rangées par ce qui attend une réponse.
function ouvrirMessages(depuisLeMenu: boolean): void {
  if (depuisLeMenu) partirVers('messages');
  else ouvrir('messages');
  ecranMessages(depuisLeMenu);
}

function ecranMessages(depuisLeMenu = false): void {
  const moi = lire<{ prenom: string; nom: string }>('moi');
  afficherLesMessages({
    qui: moi ? `${moi.prenom} ${moi.nom}` : '',
    correspondances: [...suivis.values()].flatMap((s) => s.correspondances?.() ?? []),
    faits: faits(ctx!.relais),
    depuisLeMenu,
    gestes: {
      ecrire: (c) => {
        if (suivis.get(c.dataset.code!)?.conversation) devenir(c.dataset.code!).conversation!(c.dataset.cle!);
      },
      retour: revenirDuDepart,
    },
  });
}
