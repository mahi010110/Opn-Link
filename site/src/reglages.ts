// « Réglages », chez le chef. Un interrupteur vaut tout de suite, et se défait du même geste. Les
// horaires et le questionnaire remplacent ceux de toute la classe : trente secondes pour annuler
// (règle 6), puis la porte qui les porte part, et les téléphones des apprenants la suivent.

import type { CoeurEntier } from './coeur';
import { arrivee, enJour, lundiDe, plusJours } from './creneaux';
import { DOCUMENTS_AU_CENTRE } from './documents-envoyes';
import { ANNULER_MS } from './envoyes';
import type { ClasseGardee } from './etat';
import { type Horaires, aTaper, champsDesHoraires, lireLesHoraires } from './horaires';
import { IDENTITE_A_VERIFIER } from './identite';
import { dans, retour } from './page-suivie';
import type { Page } from './pages';
import { TOUT_PRET, leQuestionnaire, leRythme } from './questionnaire';
import { type Questionnaire, laRecherche } from './recherche';
import { afficher, dateIso, esc, horaire, ic, jour } from './vue';

/// Ce qui change dans la porte de la classe.
export interface DansLaPorte {
  qui?: string[];
  matin?: string;
  apresMidi?: string;
  reglages?: string[];
}

export interface PourLesReglages {
  coeur: CoeurEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  estChef: () => boolean;
  changer: (classe: ClasseGardee) => void;
  /// Signe la porte avec ce qui change, la publie, et garde la classe.
  changerLaPorte: (quoi: DansLaPorte, avec?: Partial<ClasseGardee>) => void;
  /// Le lundi de la dernière période du questionnaire où quelqu'un a répondu.
  dernierPoint: () => string | undefined;
  inviterLeCentre: () => void;
  vers: (page: Page) => void;
  retour: () => void;
  faits: () => string;
  redessiner: () => void;
}

/// Le réglage qui porte le questionnaire commence ainsi.
const estLeQuestionnaire = (reglage: string): boolean => reglage.startsWith('recherche:');

export function lesReglages(o: PourLesReglages) {
  const { coeur, porte } = o;
  const sansQuestionnaire = () => porte().reglages.filter((r) => !estLeQuestionnaire(r));
  const enPlace = () => porte().reglages.find(estLeQuestionnaire);
  /// Celui de la porte. Rien s'il est éteint, ou écrit par une version plus récente d'Opn-Link.
  const actuel = (): Questionnaire | undefined => {
    const q = porte().questionnaire;
    return q && { recherche: q.recherche, semaines: q.semaines, depuis: q.depuis, questions: q.questions };
  };
  const enReglage = (q: Questionnaire) => coeur.regler_la_recherche(q.recherche, q.semaines, q.depuis, q.questions);
  /// Le suivi commence la semaine où la classe rouvre, une nouvelle recherche au premier lundi où personne
  /// n'a déjà répondu : ce qui s'est dit de l'autre ne compte plus.
  const ceLundi = () => lundiDe(dateIso(arrivee(porte(), Date.now())));
  const nouvelleRecherche = (): string => {
    const dernier = o.dernierPoint();
    return dernier && dernier >= ceLundi() ? plusJours(dernier, 7) : ceLundi();
  };

  const horairesALHeure = () => {
    const attente = o.classe().horairesEnAttente;
    if (!attente || Date.now() < attente.part) return;
    if (!o.estChef()) return o.changer({ ...o.classe(), horairesEnAttente: undefined });
    o.changerLaPorte({ matin: attente.matin, apresMidi: attente.apresMidi }, { horairesEnAttente: undefined });
  };
  const questionnaireALHeure = () => {
    const attente = o.classe().questionnaireEnAttente;
    if (!attente || Date.now() < attente.part) return;
    if (!o.estChef() || !enPlace()) return o.changer({ ...o.classe(), questionnaireEnAttente: undefined });
    o.changerLaPorte({ reglages: [...sansQuestionnaire(), enReglage(attente)] }, { questionnaireEnAttente: undefined });
  };

  const basculer = (c: HTMLElement) => {
    if (!o.estChef()) return;
    const reglage = c.dataset.reglage!;
    const autres = porte().reglages.filter((r) => r !== reglage);
    o.changerLaPorte({ reglages: autres.length < porte().reglages.length ? autres : [...autres, reglage] });
  };
  /// Éteint, le questionnaire se garde tel quel, même écrit par une version plus récente : le rallumer le
  /// reprend où il en était.
  const suivreLaRecherche = () => {
    if (!o.estChef()) return;
    const questionnaire = enPlace();
    if (questionnaire) return o.changerLaPorte({ reglages: sansQuestionnaire() }, { questionnaireEteint: questionnaire, questionnaireEnAttente: undefined });
    const repris = o.classe().questionnaireEteint ?? enReglage({ ...TOUT_PRET, depuis: ceLundi() });
    o.changerLaPorte({ reglages: [...sansQuestionnaire(), repris] }, { questionnaireEteint: undefined });
  };

  const interrupteur = (geste: string, titre: string, allume: boolean, etats: { allume: string; eteint: string }): string =>
    `<button class="rangee" role="switch" aria-checked="${allume}" ${geste}><div>${titre}<span class="mono">${allume ? `allumé · ${etats.allume}` : `éteint · ${etats.eteint}`}</span></div><span class="inter${allume ? ' allume' : ''}"></span></button>`;
  const deLaPorte = (reglage: string, titre: string, etats: { allume: string; eteint: string }): string =>
    interrupteur(`data-geste="basculer" data-reglage="${reglage}"`, titre, porte().reglages.includes(reglage), etats);
  const identite = () =>
    deLaPorte(IDENTITE_A_VERIFIER, '<b>Vérifier l’identité des apprenants</b>', {
      allume: 'une fois chacun, face à face, avec sa pièce d’identité',
      eteint: 'personne ne montre de pièce d’identité',
    });
  const reserver = () => {
    const titre = '<b>Réserver au centre les documents à signer</b>';
    const { reglages, responsables } = porte();
    if (!reglages.includes(DOCUMENTS_AU_CENTRE) && !responsables.some((r) => r.role === 'centre')) {
      return `<div class="rangee"><div>${titre}<span class="mono">quand le centre sera dans la classe</span></div><button class="btn" data-geste="inviterLeCentre">${ic('plus')}Inviter le centre</button></div>`;
    }
    return deLaPorte(DOCUMENTS_AU_CENTRE, titre, { allume: 'lui seul les envoie et voit qui a signé', eteint: 'tous les responsables les envoient' });
  };
  /// Ce qui attend a son délai et « Annuler ». Le reste ouvre sa fenêtre.
  const ligne = (titre: string, etat: string, { ouvrir, annuler }: { ouvrir: string; annuler: string }, attente?: { part: number }): string =>
    attente
      ? `<div class="rangee"><div><b>${titre}</b><span class="mono">${esc(etat)} · ${dans(attente.part)}</span></div><button class="btn" id="${ouvrir}" data-geste="${annuler}">${ic('undo')}Annuler</button></div>`
      : `<button class="rangee" id="${ouvrir}" data-geste="${ouvrir}"><div><b>${titre}</b><span class="mono">${esc(etat)}</span></div>${ic('chevron-right')}</button>`;
  const recherche = () => {
    const attente = o.classe().questionnaireEnAttente;
    const q = attente ?? actuel();
    const allume = !!enPlace();
    const titre = 'Le questionnaire de suivi';
    const interrupteurDuSuivi = interrupteur('data-geste="suivreLaRecherche"', '<b>Suivre la recherche de stage ou d’alternance</b>', allume, {
      allume: 'chaque apprenant répond au questionnaire',
      eteint: 'pas de questionnaire',
    });
    if (!allume) return interrupteurDuSuivi;
    if (!q) return `${interrupteurDuSuivi}<div class="rangee"><div><b>${titre}</b><span class="mono">Mets à jour Opn-Link pour le lire.</span></div></div>`;
    const debut = q.depuis > dateIso(Date.now()) ? ` · dès le ${jour(enJour(q.depuis).getTime())}` : '';
    return `${interrupteurDuSuivi}${ligne(titre, `${laRecherche(q)} · ${leRythme(q)}${debut}`, { ouvrir: 'questionnaire', annuler: 'annulerQuestionnaire' }, attente)}`;
  };
  const enClair = (matin: string, apresMidi: string) => [matin, apresMidi].map((h) => h.split('-').map(horaire).join(' à ')).join(' · ');
  const horaires = () => {
    const attente = o.classe().horairesEnAttente;
    return ligne('Les horaires', attente ? enClair(attente.matin, attente.apresMidi) : enClair(porte().matin, porte().apres_midi), { ouvrir: 'horaires', annuler: 'annulerHoraires' }, attente);
  };

  const annuler = (attente: Partial<ClasseGardee>) => {
    o.changer({ ...o.classe(), ...attente });
    o.redessiner();
  };
  const ouvrir = () => o.vers(ecran);
  const ecran: Page = {
    rendre: () => {
      // Un autre a pris la main : ces réglages ne sont plus à lui.
      if (!o.estChef()) return o.retour();
      afficher(
        'tel',
        'Réglages',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Réglages</h1><span class="mono">${esc(porte().nom)} · chef</span></header>
         <main class="page">
           <div class="liste">${identite()}${reserver()}${recherche()}${horaires()}</div>
           <p class="mono">Seul le chef voit cet écran.</p>
         </main>
         <footer class="bas"><div class="gestes">${retour}</div>${o.faits()}</footer>`,
        {
          retour: o.retour,
          basculer,
          suivreLaRecherche,
          inviterLeCentre: o.inviterLeCentre,
          horaires: () => o.vers(lesHoraires()),
          annulerHoraires: () => annuler({ horairesEnAttente: undefined }),
          questionnaire: ouvrirLeQuestionnaire,
          annulerQuestionnaire: () => annuler({ questionnaireEnAttente: undefined }),
        },
      );
    },
  };

  const ouvrirLeQuestionnaire = () => {
    const avant = actuel();
    if (!avant) return;
    const enregistrer = (choisi: Omit<Questionnaire, 'depuis'>) => {
      const q = { ...choisi, depuis: choisi.recherche === avant.recherche ? avant.depuis : nouvelleRecherche() };
      const inchange = enReglage(q) === enReglage(avant);
      o.changer({ ...o.classe(), questionnaireEnAttente: inchange ? undefined : { ...q, part: Date.now() + ANNULER_MS } });
      ouvrir();
    };
    o.vers(
      leQuestionnaire({
        nomDeLaClasse: porte().nom,
        actuel: avant,
        repart: () => (o.dernierPoint() ? nouvelleRecherche() : undefined),
        enregistrer,
        faits: o.faits,
        redessiner: o.redessiner,
        retour: ouvrir,
      }),
    );
  };
  const lesHoraires = (): Page => {
    let saisis: Horaires = { matin: aTaper(porte().matin), apresMidi: aTaper(porte().apres_midi) };
    let erreur: string | undefined;
    let heuresFausses: string[] | undefined;
    const enregistrer = () => {
      const tape = lireLesHoraires();
      if (!tape.lus) {
        ({ saisis, erreur, heuresFausses } = tape);
        return o.redessiner();
      }
      const [matin, apresMidi] = [tape.lus.matin.join('-'), tape.lus.apresMidi.join('-')];
      const inchanges = matin === porte().matin && apresMidi === porte().apres_midi;
      o.changer({ ...o.classe(), horairesEnAttente: inchanges ? undefined : { matin, apresMidi, part: Date.now() + ANNULER_MS } });
      ouvrir();
    };
    return {
      aFinir: true,
      rendre: () => {
        afficher(
          'tel',
          'Horaires',
          `<header class="barre"><h1 class="barre-titre" tabindex="-1">Horaires</h1><span class="mono">${esc(porte().nom)} · chef</span></header>
           <main class="page">
             ${champsDesHoraires(saisis, erreur, heuresFausses)}
             <p class="mono">Les responsables et les apprenants de la classe verront les nouveaux horaires.</p>
           </main>
           <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="enregistrerHoraires">${ic('check', 'ic-24')}<span>Enregistrer</span></button></div>${o.faits()}</footer>`,
          { retour: ouvrir, enregistrerHoraires: enregistrer },
        );
        for (const champ of document.querySelectorAll<HTMLInputElement>('.horaire input')) {
          champ.oninput = () => {
            ({ saisis } = lireLesHoraires());
            erreur = heuresFausses = undefined;
          };
        }
      },
    };
  };

  return {
    ouvrir: () => {
      if (o.estChef()) ouvrir();
    },
    enAttente: () => !!(o.classe().horairesEnAttente || o.classe().questionnaireEnAttente),
    partirALHeure: () => {
      horairesALHeure();
      questionnaireALHeure();
    },
  };
}
