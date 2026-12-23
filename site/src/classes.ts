// Les classes de ce téléphone. Chacune a son suivi, qui lit ses lettres, ses annonces et sa porte
// même quand une autre est à l'écran. Une seule s'affiche : la classe du moment, choisie avec
// l'heure, les horaires et les cours passés, ou celle qu'on choisit dans « Mes cours ». Chez un
// responsable, une tablette ou un ordinateur montre plusieurs fenêtres à la fois (fenetres.ts).

import { apprenant } from './apprenant';
import type { Coeur } from './coeur';
import { type Contexte, type ContexteEntier, aLeCoeurEntier, faits } from './contexte';
import { joursEntre } from './creneaux';
import { sansClasse } from './entree';
import { CLASSES_AU_PLUS, type ClasseGardee, classes, ecrire, estResponsable, garderClasse, lire, pourUnResponsable } from './etat';
import { type Correspondance, afficherLesMessages } from './messages';
import { attendreLeReseau, charger, oublierLeLien, prendreLaDerniereVersion } from './pages';
import { afficher, dateIso, esc, horaire, ic, jour } from './vue';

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
  /// Son écran d'entrée se montre à côté de la fenêtre ouverte, s'il y a la place.
  entreeACote?: true;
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
}

/// Ce que l'app offre au suivi d'une classe.
export interface Navigation {
  /// Sa classe est à l'écran : lui seul dessine. Avec plusieurs fenêtres, celle de droite est la sienne.
  affichee(): boolean;
  /// Dessine son écran d'entrée à côté de la fenêtre ouverte. Rend faux s'il n'y a qu'une fenêtre, ou si
  /// une autre classe est à l'écran.
  aCote(entree: () => void): boolean;
  /// La fenêtre de droite devient la sienne : on y ouvre quelque chose de sa classe.
  prendre(): void;
  /// Le téléphone suit plusieurs classes, et leur liste n'est pas à côté.
  plusieurs(): boolean;
  mesCours(): void;
  /// Quelque chose a changé qui peut faire de sa classe la classe du moment.
  aChange(): void;
  /// Sa classe a changé de nature, ou n'est plus là : un adjoint accepté, une demande retirée.
  relancer(): void;
  /// « Messages » chez un responsable, pour toutes ses classes. Depuis les entrées, la recherche
  /// repart de zéro ; au retour d'une conversation, elle reste.
  messages(depuisLeMenu?: boolean): void;
  /// Un message est arrivé, ou a été lu : la liste de « Messages » suit, si elle est à l'écran.
  messagesChangent(): void;
}

let ctx: Contexte | undefined;
const suivis = new Map<string, Suivi>();

// Les écrans des responsables se chargent à part : un apprenant ne les télécharge pas, et son
// premier chargement tient sous 300 Ko (docs/regles.md, partie 4).
type EcransDesResponsables = typeof import('./formateur') & typeof import('./creer') & typeof import('./adjoint') & typeof import('./fenetres') & { ctx: ContexteEntier };
let responsables: EcransDesResponsables | undefined;
export async function chargerLesEcransDesResponsables(contexte: Contexte): Promise<EcransDesResponsables> {
  if (!aLeCoeurEntier(contexte)) {
    // La page s'est ouverte chez un apprenant, avec le cœur léger, et un autre onglet vient de créer
    // une classe : en s'ouvrant à nouveau, elle prend le cœur entier.
    location.reload();
    return new Promise(() => {});
  }
  const [formateur, creer, adjoint, fenetres] = await charger(() =>
    Promise.all([import('./formateur'), import('./creer'), import('./adjoint'), import('./fenetres')]),
  ).catch(attendreLeReseau);
  responsables ??= { ...formateur, ...creer, ...adjoint, ...fenetres, ctx: contexte };
  return responsables;
}
// La classe à l'écran, ou la dernière, quand « Mes cours » ou « Créer une classe » la recouvre.
let affichee: string | undefined;
let aLEcran: 'classe' | 'mes-cours' | 'messages' | 'creer' | 'ailleurs' = 'classe';
let ecranCreer = () => {};
let minuteEcoulee: ReturnType<typeof setInterval> | undefined;

/// « Mes cours » chez un formateur ou le centre, « Mes classes » chez un apprenant.
export const titreDesClasses = (): string => (classes().some(estResponsable) ? 'Mes cours' : 'Mes classes');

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

/// Un téléphone suit dix classes au plus : en rejoindre ou en créer une de plus s'arrête là, et le dit.
export function plein(contexte: Contexte): boolean {
  if (classes().length < CLASSES_AU_PLUS) return false;
  ctx = contexte;
  aLEcran = 'ailleurs';
  oublierLeLien();
  afficher(
    'tel',
    'Dix classes',
    `<header class="barre"><h1 class="barre-titre">Dix classes</h1></header>
     <main class="page"><section class="reponse">${ic('info-box', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Dix classes au plus</h2><p class="mono">Cet appareil en suit déjà ${CLASSES_AU_PLUS}. Une classe fermée libère sa place.</p></div></section></main>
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
      if (affichee !== code || !yALaPlace('entree')) return false;
      responsables!.dessiner('entree', entree);
      dessinerLaColonne();
      return true;
    },
    prendre: () => {
      if (affichee === code && yALaPlace('entree')) aLEcran = 'classe';
    },
    plusieurs: () => suivis.size > 1 && !yALaPlace('cote'),
    mesCours: ouvrirMesCours,
    aChange: reconsiderer,
    relancer: () => relancer(code),
    messages: (depuisLeMenu = false) => ouvrirMessages(depuisLeMenu),
    messagesChangent: () => aLEcran === 'messages' && ecranMessages(),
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
       <footer class="bas"><div class="gestes">${nav.plusieurs() ? `<button class="btn retour" data-geste="mesCours">${ic('arrow-left', 'ic-20')}${titreDesClasses()}</button>` : ''}<button class="touche" data-geste="reessayer">${ic('reload', 'ic-24')}<span>Réessayer</span></button></div></footer>`,
      { mesCours: nav.mesCours, reessayer: () => location.reload() },
    );
  };
  return { code, porte: () => undefined, rendre, revenir: () => {}, aLEntree: () => true, moment: () => ({ urgence: -1 }), actualiser: () => {}, arreter: () => {} };
}

/// Ouvre les classes du téléphone, et montre celle demandée, ou la classe du moment.
export function ouvrirLesClasses(contexte: Contexte, code?: string): void {
  ctx = contexte;
  const gardees = classes();
  if (!responsables && pourUnResponsable()) {
    chargerLesEcransDesResponsables(contexte).then(() => ouvrirLesClasses(contexte, code));
    return;
  }
  for (const [c, suivi] of suivis) {
    if (gardees.some((g) => g.code === c)) continue;
    suivi.arreter();
    suivis.delete(c);
  }
  for (const classe of gardees) if (!suivis.has(classe.code)) suivis.set(classe.code, suivre(classe));
  contexte.relais.changement = actualiser;
  if (!minuteEcoulee) {
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reconsiderer());
    minuteEcoulee = setInterval(suivreLHeure, 1000);
    addEventListener('resize', disposer);
  }
  if (!suivis.size) {
    affichee = undefined;
    aLEcran = 'ailleurs';
    disposer();
    return sansClasse(contexte);
  }
  montrer(code && suivis.has(code) ? code : duMoment().suivi.code);
}

function montrer(code: string): void {
  const suivi = devenir(code);
  suivi.revenir();
  suivi.rendre();
  dessinerLaColonne();
}

/// Cette classe passe à l'écran, à la place de celle qui y était.
function devenir(code: string): Suivi {
  if (affichee !== code) {
    suivis.get(affichee ?? '')?.revenir();
    responsables?.oublier();
  }
  affichee = code;
  aLEcran = 'classe';
  ecrire('derniere-classe', code);
  disposer();
  return suivis.get(code)!;
}

const yALaPlace = (place: 'cote' | 'entree'): boolean => !!responsables?.yALaPlace(place);

/// Autant de fenêtres que l'écran en tient, chez un responsable qui suit une classe.
function disposer(): void {
  const suivi = suivis.get(affichee ?? '');
  responsables?.disposer(!suivi ? [] : suivi.entreeACote ? ['cote', 'entree', 'ouverte'] : ['cote', 'ouverte'], dessiner);
}

function dessiner(): void {
  if (aLEcran === 'mes-cours' && yALaPlace('cote')) aLEcran = 'classe';
  dessinerLaColonne();
  suivis.get(affichee ?? '')?.rendre();
  if (aLEcran === 'mes-cours') ecranMesCours();
  else if (aLEcran === 'messages') ecranMessages();
  else if (aLEcran === 'creer') ecranCreer();
}

function dessinerLaColonne(): void {
  if (yALaPlace('cote')) responsables!.dessiner('cote', ecranMesCours);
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
const duMoment = (): Rangee => {
  const derniere = lire<string>('derniere-classe');
  return rangees((a, b) => Number(b.code === derniere) - Number(a.code === derniere))[0];
};

// Un appel s'ouvre dans une autre classe pendant qu'on regarde l'écran d'entrée d'une classe où
// rien ne presse : l'app montre celle de l'appel. Au milieu d'un geste, elle ne bouge pas.
function reconsiderer(): void {
  dessinerLaColonne();
  if (aLEcran !== 'classe' || !affichee || document.activeElement?.matches('textarea, input:not([type="radio"])')) return;
  const actuelle = suivis.get(affichee);
  if (!actuelle?.aLEntree()) return;
  const meilleure = duMoment();
  if (meilleure.suivi.code !== affichee && meilleure.moment.urgence > actuelle.moment().urgence) montrer(meilleure.suivi.code);
}

function actualiser(): void {
  dessinerLaColonne();
  if (aLEcran === 'mes-cours') ecranMesCours();
  else if (aLEcran === 'messages') ecranMessages();
  if (aLEcran === 'classe' || yALaPlace('entree')) suivis.get(affichee ?? '')?.actualiser();
}

// Les écrans disent ce qui presse, ce qui est en retard, et ce qui arrive à l'ouverture de la classe.
// Une app restée ouverte redessine le sien à chaque minute, dès qu'on la regarde.
let minute = 0;
function suivreLHeure(): void {
  const ici = Math.floor(Date.now() / 60_000);
  if (ici === minute || document.visibilityState !== 'visible') return;
  minute = ici;
  actualiser();
}

function relancer(code: string): void {
  suivis.get(code)?.arreter();
  suivis.delete(code);
  const classe = classes().find((c) => c.code === code);
  if (classe) suivis.set(code, suivre(classe));
  if (aLEcran === 'mes-cours') ecranMesCours();
  else if (aLEcran === 'classe' && affichee === code) ouvrirLesClasses(ctx!, classe ? code : undefined);
}

/// Ce qui n'est pas d'une classe s'ouvre à la place de ce qu'on y avait ouvert.
function ouvrir(quoi: 'mes-cours' | 'messages' | 'creer'): void {
  suivis.get(affichee ?? '')?.revenir();
  aLEcran = quoi;
}

function ouvrirMesCours(): void {
  if (yALaPlace('cote')) return montrer(affichee!);
  ouvrir('mes-cours');
  ecranMesCours();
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
  const plein = classes().length >= CLASSES_AU_PLUS && '<p class="mono">Dix classes au plus sur cet appareil.</p>';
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
      creer: () => {
        const depuis = aLEcran === 'mes-cours' ? ouvrirMesCours : () => montrer(affichee!);
        ouvrir('creer');
        chargerLesEcransDesResponsables(ctx!).then((r) => {
          ecranCreer = () => r.creer(r.ctx, depuis);
          if (aLEcran === 'creer') ecranCreer();
        });
      },
      retour: () => ouvrirLesClasses(ctx!, affichee),
    },
  );
}

// « Messages » chez un responsable : toutes ses classes, rangées par ce qui attend une réponse.
function ouvrirMessages(depuisLeMenu: boolean): void {
  ouvrir('messages');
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
      retour: () => ouvrirLesClasses(ctx!, affichee),
    },
  });
}
