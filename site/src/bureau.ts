// Le bureau du centre : « À compléter », ce qui manque dans toutes les classes, le plus ancien d'abord, et la
// colonne des classes, avec le jour jusqu'où chacune est complète. Il existe dès que ce responsable est du
// centre dans une de ses classes. Chaque ligne porte le geste qui la règle : c'est celui de sa classe.

import { type EtatDeLaClasse, type Manque, duPlusAncien } from './a-completer';
import type { Suivi } from './classes';
import { type ContexteEntier, faits } from './contexte';
import { enJour } from './creneaux';
import { CLASSES_AU_PLUS, type Moi, lire } from './etat';
import { auChemin, nommerLeBureau, yALaPlace } from './fenetres';
import { uneLigne } from './page-suivie';
import { type Gestes, afficher, dateIso, esc, horloge, ic, jour } from './vue';

/// Ce qu'une classe donne au bureau.
export interface SaPart {
  /// Dans cette classe, ce responsable est du centre.
  duCentre: () => boolean;
  etat: () => EtatDeLaClasse;
  /// Le reste de ce qui l'attend : une demande d'entrée, un message.
  aSuivre: () => string[];
  /// Fait un geste de la classe, touché au bureau. Ce qu'il ouvre ramène ensuite au bureau, ou à la classe.
  toucher: (geste: string, cible: HTMLElement, auBureau: boolean) => void;
}

export interface PourLeBureau {
  ctx: ContexteEntier;
  suivis: () => Suivi[];
  /// La dernière classe montrée.
  classe: () => string | undefined;
  /// « À compléter » est à l'écran, ou ce qu'on y a ouvert.
  estOuvert: () => boolean;
  ouvrir: () => void;
  choisir: (code: string) => void;
  /// La liste des classes, au téléphone.
  classes: () => void;
  messages: () => void;
  creer: () => void;
  redessiner: () => void;
}

/// « vendredi 13 novembre »
const enEntier = (date: string): string => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(enJour(date));
const enCourt = (date: string): string => jour(enJour(date).getTime());
const laPlusAncienne = (dates: (string | undefined)[]): string | undefined => dates.filter((d) => d !== undefined).sort()[0];

export function leBureau(o: PourLeBureau) {
  // Une ligne réglée pendant qu'on est là reste à sa place, avec ce qu'on en a fait. Elle s'en va à la visite
  // suivante.
  const vues = new Set<string>();
  let prevu: ReturnType<typeof setTimeout> | undefined;

  const parNom = (a: Suivi, b: Suivi) => (a.porte()?.nom ?? '').localeCompare(b.porte()?.nom ?? '', 'fr');
  const classes = () => o.suivis().sort(parNom);
  /// Celles qui s'ouvrent, chacune avec ce qu'elle donne au bureau.
  const ouvertes = () => classes().flatMap((s) => (s.bureau ? [{ code: s.code, nom: s.porte()!.nom, centre: s.porte()!.centre, part: s.bureau }] : []));
  const centre = (): string => ouvertes().find((c) => c.part.duCentre())?.centre ?? '';
  const partDe = (code?: string): SaPart | undefined => (ouvertes().find((c) => c.code === code) ?? ouvertes()[0])?.part;

  const gestesDuBureau: Gestes = {
    bureau: o.ouvrir,
    choisir: (c) => o.choisir(c.dataset.code!),
    // Sa classe s'ouvre à son appel.
    monAppel: (c) => o.choisir(c.closest<HTMLElement>('[data-code]')!.dataset.code!),
    mesCours: o.classes,
    messages: o.messages,
    moi: (c) => partDe(o.classe())?.toucher('moi', c, o.estOuvert()),
    creer: o.creer,
    retour: o.ouvrir,
  };
  /// Les autres gestes d'un écran sont ceux de la classe de leur ligne.
  const gestesDe = (html: string): Gestes => {
    const noms = [...html.matchAll(/data-geste="(\w+)"/g)].map(([, nom]) => nom);
    return { ...Object.fromEntries(noms.map((nom) => [nom, (c: HTMLElement) => partDe(c.closest<HTMLElement>('[data-code]')!.dataset.code)!.toucher(nom, c, o.estOuvert())])), ...gestesDuBureau };
  };
  const ecrire = (titre: string, html: string) => afficher('tel', titre, html, gestesDe(html));

  const faitsDuBureau = (etats: EtatDeLaClasse[]): string => {
    const n = o.suivis().length;
    const [feuilles, datees] = [etats.reduce((s, e) => s + e.feuilles, 0), etats.reduce((s, e) => s + e.datees, 0)];
    return faits(o.ctx.relais, `${n} classe${n > 1 ? 's' : ''}${feuilles ? ` · au registre public : ${datees} feuille${datees > 1 ? 's' : ''} sur ${feuilles}` : ''}`);
  };

  const laReponse = (etats: EtatDeLaClasse[], manque: boolean): string => {
    const complet = laPlusAncienne(etats.map((e) => e.complet));
    const exporte = laPlusAncienne(etats.map((e) => e.exporte));
    const sous = [
      manque ? '' : 'Rien ne manque.',
      !exporte ? '' : etats.some((e) => e.dejaExporte) ? `Exporté jusqu’au ${enEntier(exporte)}` : 'Pas encore exporté',
    ].filter(Boolean);
    return `<section class="reponse">${ic(manque ? 'calendar' : 'checkbox-on', 'ic-32')}<div>
      <h2 class="tres-gros">${complet ? `Complet jusqu’au ${enEntier(complet)}` : manque ? 'À compléter' : 'Pas encore de feuille'}</h2>
      ${sous.map((dit) => `<p class="mono">${dit}</p>`).join('')}
    </div></section>`;
  };

  /// De qui, ou de quoi il s'agit. Quand ça s'ouvre, le nom et les faits se touchent ensemble.
  const quoi = (m: Manque, faits: string[]): string => {
    const [balise, ouvre] = m.ouvre ? ['button', ` ${m.ouvre}`] : ['div', ''];
    return `<${balise} class="quoi${ouvre && ' ouvre'}"${ouvre}><b>${esc(m.titre)}</b><span class="mono">${uneLigne([...faits, ...m.suite])}</span></${balise}>`;
  };
  /// À l'ordinateur : le jour, ce que c'est, de qui il s'agit, et le geste.
  const enColonnes = ({ code, m }: { code: string; m: Manque }): string =>
    `<div data-code="${code}"><span class="mono">${enCourt(m.date)}</span><span class="mono">${m.sorte}</span>${quoi(m, [m.demi ?? '', m.etat])}<span>${m.bouton}</span></div>`;
  const enRangee = ({ code, m }: { code: string; m: Manque }): string => {
    const quand = `${enCourt(m.date)}${m.demi ? `, ${m.demi}` : ''}`;
    const etat = m.sorte === 'feuille' || m.sorte === 'absence' ? `${m.sorte} ${m.etat}` : m.etat;
    return `<div class="rangee a-completer" data-code="${code}">${quoi(m, [quand, etat])}${m.bouton}</div>`;
  };

  /// « À compléter » : l'écran d'entrée du centre.
  const aCompleter = (): void => {
    const parts = ouvertes();
    const etats = parts.map(({ part }) => part.etat());
    const tous = parts.flatMap(({ code }, n) => etats[n].manques.map((m) => ({ code, m, repere: `${code} ${m.id}` })));
    for (const { m, repere } of tous) if (!m.fait) vues.add(repere);
    const lignes = tous.filter(({ repere }) => vues.has(repere)).sort((a, b) => duPlusAncien(a.m, b.m));
    const manque = lignes.some(({ m }) => !m.fait);
    const blocs = parts.map(({ code, nom, part }) => {
      const suivre = part.aSuivre().filter(Boolean);
      return suivre.length ? `<section class="bloc" data-code="${code}"><p class="etiquette">À suivre · ${esc(nom)}</p><div class="liste">${suivre.join('')}</div></section>` : '';
    });
    const large = auChemin();
    ecrire(
      'À compléter',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">À compléter</h1>${large ? '' : horloge(Date.now())}</header>
       ${yALaPlace('cote') ? '' : '<nav class="menu" aria-label="Entrées"><a href="#" data-geste="mesCours">Classes</a><a href="#" data-geste="messages">Messages</a><a href="#" data-geste="moi">Moi</a></nav>'}
       <main class="page">
         ${laReponse(etats, manque)}
         ${lignes.length ? `<section class="bloc"><p class="etiquette">Ce qui manque, le plus ancien d’abord</p>${large ? `<div class="manques">${lignes.map(enColonnes).join('')}</div>` : `<div class="liste">${lignes.map(enRangee).join('')}</div>`}</section>` : ''}
         ${blocs.join('')}
       </main>
       <footer class="bas">${faitsDuBureau(etats)}</footer>`,
    );
  };

  const creer = () => {
    const plein = o.suivis().length >= CLASSES_AU_PLUS;
    return plein ? '<p class="mono">Dix classes au plus sur cet appareil.</p>' : `<button class="btn" data-geste="creer">${ic('plus')}Créer une classe</button>`;
  };
  const rangeeDe = (s: Suivi, enColonne: boolean): string => {
    const ici = enColonne && !o.estOuvert() && s.code === o.classe();
    const nom = s.porte()?.nom ?? 'Une classe';
    const etat = s.bureau?.etat();
    const complet = etat?.complet;
    const attend = s.porte() ? 'demande envoyée' : 'ne s’ouvre pas';
    // Un appel que tient cet appareil, laissé ouvert : on le retrouve.
    const appel = s.moment().urgence === 2;
    const ouvre = `<button class="rangee${ici ? ' ici' : ''}" data-geste="choisir" data-code="${s.code}"${ici ? ' aria-current="true"' : ''}`;
    const derriere = appel || (complet && complet < dateIso(Date.now())) ? 'derriere' : '';
    if (enColonne) {
      const dit = appel ? 'appel ouvert' : !etat ? attend : complet ? enCourt(complet) : '';
      return `${ouvre}${complet && !appel ? ` aria-label="${esc(nom)}, complet jusqu’au ${dit}"` : ''}><div><b>${esc(nom)}</b></div><span class="mono ${derriere}">${dit}</span></button>`;
    }
    const dit = appel ? 'appel ouvert' : !etat ? attend : complet ? `complet jusqu’au ${enCourt(complet)}` : 'pas encore de feuille';
    const exporte = !etat?.exporte ? '' : etat.dejaExporte ? ` · exporté jusqu’au ${enCourt(etat.exporte)}` : ' · pas encore exporté';
    return `${ouvre}><div><b>${esc(nom)}</b><span class="mono"><span class="${derriere}">${dit}</span>${exporte}</span></div>${ic('chevron-right')}</button>`;
  };

  return {
    aCompleter,
    /// La colonne, à gauche des autres fenêtres. À l'ordinateur, elle porte aussi la barre du haut.
    colonne: (): void => {
      nommerLeBureau(esc(centre()));
      const moi = lire<Moi>('moi');
      const ici = o.estOuvert();
      const haut = `<header class="haut"><h1 class="barre-titre">${esc(centre())}</h1><span class="mono">${horloge(Date.now())} · ${esc(moi ? `${moi.prenom} ${moi.nom}` : '')}</span><button class="btn" data-geste="messages">Messages</button><button class="btn" data-geste="moi">Moi</button></header>`;
      ecrire(
        'Le bureau',
        `${auChemin() ? haut : ''}<header class="barre"><h2 class="barre-titre">Le bureau</h2></header>
         ${auChemin() ? '' : '<nav class="menu" aria-label="Entrées"><a href="#" data-geste="messages">Messages</a><a href="#" data-geste="moi">Moi</a></nav>'}
         <div class="fen-corps serre">
           <button class="rangee${ici ? ' ici' : ''}" data-geste="bureau"${ici ? ' aria-current="true"' : ''}><div><b>À compléter</b></div></button>
           <p class="etiquette">Classes<span>complet jusqu’au</span></p>
           ${classes().map((s) => rangeeDe(s, true)).join('')}
         </div>
         <div class="cote-bas">${creer()}</div>`,
      );
    },
    /// « Classes », au téléphone.
    liste: (): void =>
      ecrire(
        'Classes',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Classes</h1></header>
         <main class="page"><div class="liste">${classes().map((s) => rangeeDe(s, false)).join('')}</div>
           <div class="note-gestes">${creer()}</div>
         </main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${faitsDuBureau(ouvertes().map(({ part }) => part.etat()))}</footer>`,
      ),
    /// On arrive au bureau : ce qui était réglé n'y est plus.
    arriver: () => vues.clear(),
    /// Une classe a changé. Plusieurs lettres arrivent ensemble : le bureau ne se redessine qu'une fois.
    change: () => {
      prevu ??= setTimeout(() => {
        prevu = undefined;
        o.redessiner();
      }, 100);
    },
  };
}
