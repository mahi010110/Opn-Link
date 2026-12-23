// « Questionnaire », chez le chef : ce que cherche la classe, quand le questionnaire revient, et ce qu'il
// demande.

import { enJour } from './creneaux';
import { retour } from './page-suivie';
import type { Page } from './pages';
import { lireLaQuestion } from './point';
import { manqueAuTitre } from './pour-envoyer';
import type { Questionnaire } from './recherche';
import { propre } from './textes';
import { afficher, champDeTexte, dateIso, esc, ic, jour } from './vue';

/// Ce que demande un suivi qu'on allume, avant que le chef y touche.
export const TOUT_PRET: Omit<Questionnaire, 'depuis'> = { recherche: 'alternance', semaines: 1, questions: ['nombre Candidatures envoyées', 'nombre Réponses reçues', 'nombre Entretiens'] };

const QUESTIONS_AU_PLUS = 10;
const RYTHMES: [semaines: number, quand: string][] = [
  [1, 'Chaque semaine'],
  [2, 'Toutes les deux semaines'],
  [4, 'Toutes les quatre semaines'],
];

/// « chaque semaine · 4 questions ». « Où en es-tu » est toujours posée.
export function leRythme({ semaines, questions }: Pick<Questionnaire, 'semaines' | 'questions'>): string {
  const n = questions.length + 1;
  const quand = RYTHMES.find(([s]) => s === semaines)?.[1].toLowerCase() ?? `toutes les ${semaines} semaines`;
  return `${quand} · ${n} question${n > 1 ? 's' : ''}`;
}

export interface PourLeQuestionnaire {
  nomDeLaClasse: string;
  actuel: Questionnaire;
  /// Quand commence une autre recherche, si des apprenants ont déjà répondu pour celle-ci.
  repart: () => string | undefined;
  enregistrer: (q: Omit<Questionnaire, 'depuis'>) => void;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
}

export function leQuestionnaire(o: PourLeQuestionnaire): Page {
  let { recherche, semaines, questions } = o.actuel;
  let ajout: { sorte: string; libelle: string } | undefined;
  let erreur: string | undefined;

  /// Ajoute la question tapée. Rend `false` si elle ne va pas.
  const ajouter = (): boolean => {
    const libelle = propre(ajout!.libelle);
    const deja = questions.some((q) => lireLaQuestion(q).libelle === libelle);
    erreur = manqueAuTitre(libelle, { vide: 'Écris ta question.', long: 'C’est trop long pour une question.' }) ?? (deja ? 'Cette question y est déjà.' : undefined);
    if (erreur) return false;
    questions = [...questions, `${ajout!.sorte} ${libelle}`];
    ajout = undefined;
    return true;
  };

  const choix = (nom: string, titre: string, valeurs: [string | number, string][], choisie: string | number): string =>
    `<section class="bloc"><p class="etiquette" id="titre-${nom}">${titre}</p><div class="choix" role="radiogroup" aria-labelledby="titre-${nom}">${valeurs
      .map(([valeur, texte]) => `<label><input type="radio" name="${nom}" value="${valeur}"${valeur === choisie ? ' checked' : ''}><span class="rond"></span>${texte}</label>`)
      .join('')}</div></section>`;
  const laQuestion = (q: string, n: number): string => {
    const { nombre, libelle } = lireLaQuestion(q);
    return `<div class="rangee"><div><b>${esc(libelle)}</b><span class="mono">${nombre ? 'un nombre' : 'quelques mots'}</span></div><button class="btn" data-geste="enlever" data-question="${n}" aria-label="Enlever «\u00a0${esc(libelle)}\u00a0»">Enlever</button></div>`;
  };
  const lAjout = (): string => {
    if (questions.length >= QUESTIONS_AU_PLUS) return '<p class="mono">Dix questions, c’est le plus.</p>';
    if (!ajout) return `<div class="note-gestes"><button class="btn" id="ajout" data-geste="ajouter">${ic('plus')}Ajouter une question</button></div>`;
    return `<section class="bloc">${champDeTexte('question', 'Ta question', ajout.libelle, ' autocomplete="off"', erreur)}</section>
      ${choix('sorte', 'L’apprenant répond par', [['nombre', 'Un nombre'], ['texte', 'Quelques mots']], ajout.sorte)}
      <div class="note-gestes"><button class="btn" id="ajout" data-geste="ajouterCelleCi">${ic('plus')}Ajouter</button></div>`;
  };

  const gestes = {
    retour: o.retour,
    enlever: (c: HTMLElement) => {
      questions = questions.filter((_, n) => n !== Number(c.dataset.question));
      o.redessiner();
    },
    ajouter: () => {
      ajout = { sorte: 'nombre', libelle: '' };
      o.redessiner();
      document.getElementById('question')!.focus();
    },
    ajouterCelleCi: () => {
      ajouter();
      o.redessiner();
    },
    enregistrer: () => {
      // Une question tapée mais pas ajoutée compte aussi : elle se perdrait sans un mot.
      if (ajout && propre(ajout.libelle) && !ajouter()) return o.redessiner();
      o.enregistrer({ recherche, semaines, questions });
    },
  };

  return {
    aFinir: true,
    rendre: () => {
      const repart = recherche === o.actuel.recherche ? undefined : o.repart();
      const quand = repart && repart > dateIso(Date.now()) ? ` le ${jour(enJour(repart).getTime())}` : '';
      afficher(
        'tel',
        'Questionnaire',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Questionnaire</h1><span class="mono">${esc(o.nomDeLaClasse)} · chef</span></header>
         <main class="page">
           ${choix('recherche', 'La classe cherche', [['alternance', 'Une alternance'], ['stage', 'Un stage']], recherche)}
           ${repart ? `<p class="mono">Une nouvelle recherche commence${quand} : chacun y répondra, même ceux qui ont trouvé.</p>` : ''}
           ${choix('semaines', 'Le questionnaire revient', RYTHMES, semaines)}
           <section class="bloc"><p class="etiquette">Il demande</p><div class="liste">${questions.map(laQuestion).join('')}<div class="rangee"><div><b>Où en es-tu</b><span class="mono">ça avance, je bloque, j’ai trouvé</span></div></div></div></section>
           ${lAjout()}
           <p class="mono">Les apprenants de la classe auront le nouveau questionnaire.</p>
         </main>
         <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="enregistrer">${ic('check', 'ic-24')}<span>Enregistrer</span></button></div>${o.faits()}</footer>`,
        gestes,
      );
      const suivre = (nom: string, change: (valeur: string) => void) => {
        for (const radio of document.querySelectorAll<HTMLInputElement>(`input[name="${nom}"]`)) {
          radio.onchange = () => {
            change(radio.value);
            o.redessiner();
          };
        }
      };
      suivre('recherche', (valeur) => (recherche = valeur));
      suivre('semaines', (valeur) => (semaines = Number(valeur)));
      suivre('sorte', (valeur) => (ajout!.sorte = valeur));
      const champ = document.querySelector<HTMLInputElement>('#question');
      if (champ) {
        champ.oninput = () => {
          ajout!.libelle = champ.value;
          erreur = undefined;
        };
      }
    },
  };
}
