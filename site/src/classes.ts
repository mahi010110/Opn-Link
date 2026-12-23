// Les classes de ce téléphone. Chacune a son suivi, qui lit ses lettres, ses annonces et sa porte
// même quand une autre est à l'écran. Une seule s'affiche : la classe du moment, choisie avec
// l'heure, les horaires et les cours passés, ou celle qu'on choisit dans « Mes cours ».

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
  rendre(): void;
  /// Remet la classe à son écran d'entrée, sans dessiner.
  revenir(): void;
  aLEntree(): boolean;
  moment(): Moment;
  /// Le réseau a changé : la ligne de faits suit.
  reseau(): void;
  arreter(): void;
  /// Chez un responsable : ceux à qui il peut écrire dans la classe, et ce qu'ils se sont écrit.
  correspondances?(): Correspondance[];
  /// Chez un responsable : ouvre la conversation avec quelqu'un de la classe.
  conversation?(cle: string): void;
  /// Cette version de l'app ne sait pas lire la classe.
  illisible?: true;
}

/// Ce que l'app offre au suivi d'une classe.
export interface Navigation {
  /// Sa classe est à l'écran : lui seul dessine.
  affichee(): boolean;
  /// Le téléphone suit plusieurs classes.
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
type EcransDesResponsables = typeof import('./formateur') & typeof import('./creer') & typeof import('./adjoint') & { ctx: ContexteEntier };
let responsables: EcransDesResponsables | undefined;
export async function chargerLesEcransDesResponsables(contexte: Contexte): Promise<EcransDesResponsables> {
  if (!aLeCoeurEntier(contexte)) {
    // La page s'est ouverte chez un apprenant, avec le cœur léger, et un autre onglet vient de créer
    // une classe : en s'ouvrant à nouveau, elle prend le cœur entier.
    location.reload();
    return new Promise(() => {});
  }
  const [formateur, creer, adjoint] = await charger(() => Promise.all([import('./formateur'), import('./creer'), import('./adjoint')])).catch(attendreLeReseau);
  responsables ??= { ...formateur, ...creer, ...adjoint, ctx: contexte };
  return responsables;
}
// La classe à l'écran, ou la dernière, quand « Mes cours » ou « Créer une classe » la recouvre.
let affichee: string | undefined;
let aLEcran: 'classe' | 'mes-cours' | 'messages' | 'ailleurs' = 'classe';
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
     <main class="page"><section class="reponse">${ic('info-box', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Dix classes au plus</h2><p class="mono">Ce téléphone en suit déjà ${CLASSES_AU_PLUS}. Une classe fermée libère sa place.</p></div></section></main>
     <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div></footer>`,
    { retour: () => ouvrirLesClasses(contexte) },
  );
  return true;
}

function suivre(classe: ClasseGardee): Suivi {
  const code = classe.code;
  const nav: Navigation = {
    affichee: () => aLEcran === 'classe' && affichee === code,
    plusieurs: () => suivis.size > 1,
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
  return { code, illisible: true, rendre, revenir: () => {}, aLEntree: () => true, moment: () => ({ urgence: -1 }), reseau: () => {}, arreter: () => {} };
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
  contexte.relais.changement = () => {
    if (aLEcran === 'mes-cours') ecranMesCours();
    else if (aLEcran === 'messages') ecranMessages();
    else if (aLEcran === 'classe') suivis.get(affichee ?? '')?.reseau();
  };
  if (!minuteEcoulee) {
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reconsiderer());
    minuteEcoulee = setInterval(suivreLHeure, 1000);
  }
  if (!suivis.size) {
    affichee = undefined;
    aLEcran = 'ailleurs';
    return sansClasse(contexte);
  }
  montrer(code && suivis.has(code) ? code : classeDuMoment());
}

function montrer(code: string): void {
  if (affichee !== code) suivis.get(affichee ?? '')?.revenir();
  affichee = code;
  aLEcran = 'classe';
  ecrire('derniere-classe', code);
  const suivi = suivis.get(code)!;
  suivi.revenir();
  suivi.rendre();
}

// La classe du moment : un appel ouvert, puis un cours aujourd'hui qui n'est pas fini, puis le
// prochain cours le plus proche. À égalité, la dernière classe montrée.
const rangees = (): { suivi: Suivi; moment: Moment }[] => {
  const derniere = lire<string>('derniere-classe');
  const tard = (m: Moment) => m.prochain ?? Number.MAX_SAFE_INTEGER;
  return [...suivis.values()]
    .map((suivi) => ({ suivi, moment: suivi.moment() }))
    .sort((a, b) => b.moment.urgence - a.moment.urgence || tard(a.moment) - tard(b.moment) || Number(b.suivi.code === derniere) - Number(a.suivi.code === derniere));
};
const classeDuMoment = (): string => rangees()[0].suivi.code;

// Un appel s'ouvre dans une autre classe pendant qu'on regarde l'écran d'entrée d'une classe où
// rien ne presse : l'app montre celle de l'appel. Au milieu d'un geste, elle ne bouge pas.
function reconsiderer(): void {
  if (aLEcran !== 'classe' || !affichee) return;
  const actuelle = suivis.get(affichee);
  if (!actuelle?.aLEntree()) return;
  const meilleure = rangees()[0];
  if (meilleure.suivi.code !== affichee && meilleure.moment.urgence > actuelle.moment().urgence) montrer(meilleure.suivi.code);
}

// L'écran d'entrée et la liste des classes disent l'heure, et ce qui presse à cette heure. Une app
// restée ouverte les redessine à chaque minute, dès qu'on la regarde.
let minute = 0;
function suivreLHeure(): void {
  const ici = Math.floor(Date.now() / 60_000);
  if (ici === minute || document.visibilityState !== 'visible') return;
  minute = ici;
  if (aLEcran === 'mes-cours') return ecranMesCours();
  const suivi = aLEcran === 'classe' ? suivis.get(affichee ?? '') : undefined;
  if (suivi?.aLEntree()) suivi.rendre();
}

function relancer(code: string): void {
  suivis.get(code)?.arreter();
  suivis.delete(code);
  const classe = classes().find((c) => c.code === code);
  if (classe) suivis.set(code, suivre(classe));
  if (aLEcran === 'mes-cours') ecranMesCours();
  else if (aLEcran === 'classe' && affichee === code) ouvrirLesClasses(ctx!, classe ? code : undefined);
}

function ouvrirMesCours(): void {
  aLEcran = 'mes-cours';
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

// « Mes cours » range les classes par l'heure du prochain cours, pas par nom (conception, partie 4).
function ecranMesCours(): void {
  const { coeur, relais } = ctx!;
  const titre = titreDesClasses();
  const lignes = rangees().map(({ suivi, moment }) => {
    if (suivi.illisible) return `<button class="rangee" data-geste="choisir" data-code="${suivi.code}"><div><b>Une classe</b><span class="mono">ne s’ouvre pas</span></div>${ic('chevron-right')}</button>`;
    const classe = classes().find((c) => c.code === suivi.code)!;
    const porte = coeur.lire_porte(classe.code, classe.porte);
    const maintenant = moment.urgence === 2 || (moment.urgence === 1 && (moment.prochain ?? 0) <= Date.now());
    const etat = moment.attente ? 'demande envoyée' : maintenant ? 'maintenant' : moment.prochain ? quand(moment.prochain) : '';
    const ici = suivi.code === affichee;
    return `<button class="rangee${ici ? ' ici' : ''}" data-geste="choisir" data-code="${suivi.code}"${ici ? ' aria-current="true"' : ''}><div><b>${esc(porte.nom)}</b><span class="mono">${esc([etat, porte.centre].filter(Boolean).join(' · '))}</span></div>${ic('chevron-right')}</button>`;
  });
  const responsable = classes().some(estResponsable);
  const pourCreer = classes().length < CLASSES_AU_PLUS
    ? `<div class="note-gestes"><button class="btn" data-geste="creer">${ic('plus')}Créer une classe</button></div>`
    : `<p class="mono">Dix classes au plus sur ce téléphone.</p>`;
  afficher(
    'tel',
    titre,
    `<header class="barre"><h1 class="barre-titre" tabindex="-1">${titre}</h1></header>
     <main class="page">
       <div class="liste">${lignes.join('')}</div>
       ${responsable ? pourCreer : ''}
     </main>
     <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${faits(relais)}</footer>`,
    {
      choisir: (c) => ouvrirLesClasses(ctx!, c.dataset.code),
      creer: () => {
        aLEcran = 'ailleurs';
        chargerLesEcransDesResponsables(ctx!).then((r) => r.creer(r.ctx, ouvrirMesCours));
      },
      retour: () => ouvrirLesClasses(ctx!, affichee),
    },
  );
}

// « Messages » chez un responsable : toutes ses classes, rangées par ce qui attend une réponse.
function ouvrirMessages(depuisLeMenu: boolean): void {
  aLEcran = 'messages';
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
        const suivi = suivis.get(c.dataset.code!);
        if (!suivi?.conversation) return;
        if (affichee !== suivi.code) suivis.get(affichee ?? '')?.revenir();
        affichee = suivi.code;
        aLEcran = 'classe';
        ecrire('derniere-classe', suivi.code);
        suivi.conversation(c.dataset.cle!);
      },
      retour: () => ouvrirLesClasses(ctx!, affichee),
    },
  });
}
