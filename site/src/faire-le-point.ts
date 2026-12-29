// « Suivi », sur le téléphone de l'apprenant : le questionnaire sur sa recherche, puis ce qu'il a répondu,
// qu'il peut changer. L'écran dit à qui ça part (règle 1). Rien n'est coché d'avance : c'est à lui de dire
// où il en est.

import { tropLong } from './annonces';
import type { Coeur } from './coeur';
import { iconeDe, lireLeTexte, sorteEtPoids } from './documents';
import type { PointSigne } from './etat';
import { lireLeJoint } from './fichier-joint';
import type { MaRecherche } from './ma-recherche';
import type { Page } from './pages';
import { BOUTONS_JOINDRE, pieceJointe } from './piece-jointe';
import { enNombres, lireLaQuestion, reponsesHtml } from './point';
import { AVANCEES, laSemaineDu, taRecherche } from './recherche';
import { enTitre } from './textes';
import { afficher, esc, heure, ic, jour, ligneDErreur } from './vue';

export interface PourFaireLePoint {
  coeur: Coeur;
  recherche: MaRecherche;
  /// Le questionnaire tout de suite. Sinon, sa dernière réponse.
  aRemplir: boolean;
  /// Le nom d'un responsable.
  responsable: (cle: string) => string;
  /// Ceux qui le recevront : « Awa Diallo et Sandrine Robert ».
  aQui: () => string;
  /// La preuve qu'il a jointe, qui n'est peut-être que sur un autre de ses appareils.
  attendre: (fichier: string) => void;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
  /// C'est parti : retour à l'écran du jour, qui porte la chose suivante.
  parti: () => void;
}

const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;

export function faireLePoint(o: PourFaireLePoint): Page {
  const { coeur, recherche } = o;
  // Ce qu'il remplit. Le chef peut changer les questions ou les éteindre : elles restent celles-ci.
  let saisie: { periode: string; titre: string; questions: string[]; reponses: string[]; avancee?: string } | undefined;
  let erreur = '';
  let tropLongue = -1;
  let envoie = false;
  let lecture: Page | undefined;
  const piece = pieceJointe(coeur, o.redessiner);

  const remplir = () => {
    const periode = recherche.periode();
    if (!periode) return;
    const { questions } = recherche.questionnaire()!;
    const deja = recherche.points().find((p) => p.periode === periode);
    const vide = (question: string) => (lireLaQuestion(question).nombre ? '0' : '');
    saisie = { periode, titre: taRecherche(recherche.questionnaire()), questions, reponses: questions.map((q) => deja?.reponses[deja.questions.indexOf(q)] ?? vide(q)), avancee: deja?.avancee };
    piece.reprendre(deja?.fichier);
  };
  if (o.aRemplir) remplir();

  const compter = (bouton: HTMLElement, pas: number) => {
    const n = Number(bouton.dataset.question);
    const { questions, reponses } = saisie!;
    reponses[n] = `${Math.min(999, Math.max(0, Number(reponses[n]) + pas))}`;
    document.querySelector<HTMLInputElement>(`#reponse-${n}`)!.value = reponses[n];
    document.querySelector('#compte')!.textContent = `${lireLaQuestion(questions[n]).libelle} : ${reponses[n]}`;
  };

  const gestes = {
    retour: () => {
      if (o.aRemplir || !saisie) return o.retour();
      saisie = undefined;
      o.redessiner();
    },
    moins: (c: HTMLElement) => compter(c, -1),
    plus: (c: HTMLElement) => compter(c, 1),
    joindre: piece.choisir,
    photo: piece.photographier,
    retirer: () => {
      piece.reprendre();
      o.redessiner();
    },
    changer: () => {
      [erreur, tropLongue] = ['', -1];
      remplir();
      o.redessiner();
    },
    envoyer: async () => {
      if (envoie || !saisie) return;
      const { periode, questions, avancee } = saisie;
      const reponses = saisie.reponses.map((r, n) => (lireLaQuestion(questions[n]).nombre ? `${Number(r)}` : r.trim()));
      tropLongue = tropLong(reponses.join('')) ? reponses.reduce((long, r, n) => (r.length > reponses[long].length ? n : long), 0) : -1;
      erreur = avancee ? '' : 'Dis où tu en es : ça avance, tu bloques, ou tu as trouvé.';
      if (erreur || tropLongue >= 0) return o.redessiner();
      envoie = true;
      recherche.repondre({ periode, avancee: avancee!, questions, reponses, fichier: await piece.garder() });
      o.parti();
    },
    ouvrir: () => {
      const fichier = recherche.points().at(-1)!.fichier!;
      o.attendre(fichier);
      lecture = lireLeJoint(lireLeTexte(coeur, fichier), 'ta preuve', o.faits, () => {
        lecture?.fermer?.();
        lecture = undefined;
        o.redessiner();
      });
      o.redessiner();
    },
  };

  const ecran = (quand: string, corps: string, touche = '') => {
    const titre = saisie && !o.aRemplir ? 'Réponse' : 'Suivi';
    afficher(
      'tel',
      titre,
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">${titre}</h1><span class="mono">${esc(quand)}</span></header>
       <main class="page">${corps}</main>
       <footer class="bas"><div class="gestes">${retour}${touche}</div>${o.faits()}</footer>`,
      gestes,
    );
  };

  /// Sans point d'avant, il compte depuis une période. Ensuite, depuis le dernier. Celui d'une autre
  /// recherche ne compte pas.
  const depuisQuand = (periode: string): string => {
    const { depuis = '', semaines = 1 } = recherche.questionnaire() ?? {};
    const avant = recherche.points().filter((p) => p.periode >= depuis && p.periode < periode).at(-1);
    return avant ? `Compte ce que tu as fait depuis le ${jour(avant.quand)}, ta dernière réponse` : `Compte les ${7 * semaines} derniers jours`;
  };
  const leFormulaire = ({ periode, titre, questions, reponses, avancee }: NonNullable<typeof saisie>) => {
    const lues = questions.map((q, n) => ({ n, ...lireLaQuestion(q) }));
    const compteurs = lues.filter((q) => q.nombre).map(({ n, libelle }) =>
      `<div class="rangee"><div><label for="reponse-${n}"><b>${esc(libelle)}</b></label></div><span class="compteur"><button class="btn" data-geste="moins" data-question="${n}" aria-label="${esc(libelle)} : un de moins">${ic('minus')}</button><input id="reponse-${n}" data-question="${n}" inputmode="numeric" maxlength="3" autocomplete="off" value="${reponses[n]}"><button class="btn" data-geste="plus" data-question="${n}" aria-label="${esc(libelle)} : un de plus">${ic('plus')}</button></span></div>`);
    const zones = lues.filter((q) => !q.nombre).map(({ n, libelle }) =>
      `<section class="bloc"><label class="champ-nom" for="reponse-${n}">${esc(libelle)}</label><textarea id="reponse-${n}" class="champ${n === tropLongue ? ' faux' : ''}" rows="2" data-question="${n}"${n === tropLongue ? ' aria-describedby="erreur-reponse"' : ''}>${esc(reponses[n])}</textarea>${n === tropLongue ? ligneDErreur('C’est trop long : dis-le en moins de mots.', 'erreur-reponse') : ''}</section>`);
    ecran(
      laSemaineDu(periode),
      `<section><h2 class="gros">${esc(titre)}</h2>${compteurs.length ? `<p class="mono">${esc(depuisQuand(periode))}</p>` : ''}</section>
       ${compteurs.length ? `<div class="liste">${compteurs.join('')}</div>` : ''}${zones.join('')}<output class="a-l-oreille" id="compte"></output>
       <section class="bloc"><p class="etiquette" id="ou-en-es-tu">Où en es-tu</p>
         <div class="choix" role="radiogroup" aria-labelledby="ou-en-es-tu"${erreur ? ' aria-describedby="erreur-avancee"' : ''}>${Object.entries(AVANCEES)
           .map(([id, libelle]) => `<label><input type="radio" name="avancee" value="${id}"${avancee === id ? ' checked' : ''}><span class="rond"></span>${libelle}</label>`)
           .join('')}</div>
         ${erreur ? ligneDErreur(erreur, 'erreur-avancee') : ''}
         ${avancee === 'trouve' ? '<p class="mono">Le questionnaire ne reviendra plus. Ta réponse se change dans «\u00a0Mes documents\u00a0».</p>' : ''}</section>
       <section class="bloc"><p class="etiquette">Une preuve, si tu veux</p>${piece.html()}${piece.est() ? '' : `<div class="note-gestes">${BOUTONS_JOINDRE}</div>`}</section>
       <p class="mono">Part à : ${esc(o.aQui())}</p>`,
      piece.attend() ? '<button class="touche attend" disabled><span>Envoyer</span></button>' : `<button class="touche" data-geste="envoyer">${ic('send', 'ic-24')}<span>Envoyer</span></button>`,
    );
    for (const champ of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[id^="reponse-"]')) {
      const n = Number(champ.dataset.question);
      const { nombre } = lireLaQuestion(questions[n]);
      if (nombre) champ.onfocus = () => champ.select();
      champ.oninput = () => {
        if (nombre) champ.value = champ.value.replace(/\D/g, '');
        reponses[n] = champ.value;
        if (n === tropLongue) tropLongue = -1;
      };
    }
    for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="avancee"]')) {
      radio.onchange = () => {
        saisie!.avancee = radio.value;
        erreur = '';
        o.redessiner();
      };
    }
  };

  const laReponse = (p: PointSigne) => {
    const f = p.fichier ? lireLeTexte(coeur, p.fichier) : undefined;
    const ont = Object.keys(p.recues ?? {}).sort((a, b) => p.recues![a] - p.recues![b]);
    const q = recherche.questionnaire();
    const [periode, avant] = [recherche.periode(), recherche.points().slice(0, -1).reverse()];
    ecran(
      laSemaineDu(p.periode),
      `<section class="reponse">${ic('briefcase', 'ic-32')}<div><h2 class="tres-gros">${AVANCEES[p.avancee]}</h2><p class="mono">${esc(taRecherche(q && p.periode >= q.depuis ? q : undefined))} · envoyé le ${jour(p.quand)}, ${heure(p.quand)} · ${ont.length ? `reçu par ${esc(ont.map(o.responsable).join(', '))}` : 'pas encore reçu'}</p></div></section>
       ${reponsesHtml(p)}
       ${f ? `<div class="fichier">${ic(iconeDe(f.sorte), 'ic-24')}<div><b>${esc(f.nom)}</b><span class="mono">${sorteEtPoids(f)}</span></div><button class="btn" id="piece" data-geste="ouvrir">Ouvrir</button></div>` : ''}
       ${periode ? `<div class="note-gestes"><button class="btn" data-geste="changer">${ic('pencil')}${periode === p.periode ? 'Changer ma réponse' : 'Répondre de nouveau'}</button></div>` : ''}
       ${avant.length ? `<section class="bloc"><p class="etiquette">Avant</p><div class="liste">${avant.map((a) => `<div class="rangee"><div><b>${enTitre(laSemaineDu(a.periode))}</b><span class="mono">${esc([AVANCEES[a.avancee].toLowerCase(), enNombres(a)].filter(Boolean).join(' · '))}</span></div></div>`).join('')}</div></section>` : ''}`,
    );
  };

  return {
    rendre: () => {
      if (lecture) return lecture.rendre();
      if (saisie) return leFormulaire(saisie);
      const dernier = recherche.points().at(-1);
      if (dernier) return laReponse(dernier);
      // Le chef vient de l'éteindre, avant la première réponse.
      ecran('', '<p>Le questionnaire ne t’attend plus. Tu n’as rien à faire.</p>');
    },
    fermer: () => {
      lecture?.fermer?.();
      lecture = undefined;
    },
  };
}
