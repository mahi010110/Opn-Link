// « Où en est chacun », chez les responsables : ceux qui ont besoin d'eux en haut, relancer ceux dont on est
// sans nouvelles, et la page d'un apprenant. Une classe dont la recherche n'est pas suivie a ce tableau
// aussi, avec les absences et ce qu'il reste à rendre.

import type { CoeurEntier } from './coeur';
import { nomDe } from './contexte';
import { enJour } from './creneaux';
import { tientUnTableau } from './fenetres';
import { TOUCHES, enCadre } from './grille';
import { pageDUnApprenant } from './page-apprenant';
import { retour } from './page-suivie';
import type { Page } from './pages';
import { enNombres } from './point';
import { laRecherche, laSemaineDu } from './recherche';
import type { Etat } from './recherches';
import type { SesPresences } from './ses-presences';
import { DU_PLUS_PRESSE, ETATS, type LigneDuTableau, type PourLeTableau, exporterEnTableur, laReponse, lesNombres, lignesDuTableau, semaines, sesAbsences } from './tableau';
import { enTitre } from './textes';
import { afficher, dateIso, esc, heure, ic, jour } from './vue';

export interface PourLesTableaux extends PourLeTableau {
  coeur: CoeurEntier;
  nomDeLaClasse: () => string;
  /// Le nom d'un autre responsable, ou rien si c'est soi.
  responsable: (cle: string) => string | undefined;
  /// Cet appareil lui a écrit depuis cette heure.
  ecritDepuis: (cle: string, quand: number) => boolean;
  /// « Sa semaine », et le geste qui ouvre ses présences.
  saSemaine: (cle: string) => string;
  /// « a changé de téléphone le lun. 28 déc. », ou rien.
  changement: (cle: string) => string;
  /// Ses présences, qui ramènent à `retour`. Rien s'il n'est plus de la classe.
  sesPresences: (cle: string, retour: () => void) => SesPresences | undefined;
  /// Ouvre un document ou une demande, qui ramène ensuite à `retour`.
  ouvrirLEnvoi: (geste: 'document' | 'demande', id: string, retour: () => void) => void;
  /// Ouvre la conversation, qui revient ensuite ici.
  ecrire: (cle: string) => void;
  faits: (texte?: string) => string;
  vers: (page: Page) => void;
  redessiner: () => void;
}

export function ecransDuTableau(o: PourLesTableaux) {
  const { recherches } = o;
  const compte = (n: number, mot: string) => (n ? `${n} ${mot}${n > 1 && mot === 'absence' ? 's' : ''}` : '');

  const etatDe = ({ a, recherche, aRendre }: LigneDuTableau): string[] => {
    const { etat, point, semaines: n } = recherche ?? {};
    const relance = recherches.relanceDuJour(a.cle);
    const repondu = point && etat !== 'muet';
    return [
      n ? semaines(n) : '',
      repondu && etat !== 'trouve' ? enNombres(point) : '',
      repondu ? jour(point.quand) : '',
      relance ? `relance à ${heure(relance.quand)}` : '',
      compte(sesAbsences(o.sait(a.cle)).toutes, 'absence'),
      compte(aRendre.length, 'à rendre'),
    ].filter(Boolean);
  };
  const rangee = (l: LigneDuTableau): string =>
    `<button class="rangee" data-geste="apprenant" data-cle="${l.a.cle}"><div><b>${esc(nomDe(l.a))}</b><span class="mono">${etatDe(l).map((d) => `<span class="d-un-tenant">${esc(d)}</span>`).join(' · ')}</span></div>${ic('chevron-right')}</button>`;
  const bloc = (titre: string, lignes: LigneDuTableau[]) => (lignes.length ? `<section class="bloc"><p class="etiquette">${titre}</p><div class="liste">${lignes.map(rangee).join('')}</div></section>` : '');

  /// À l'ordinateur, une ligne par apprenant : ceux qui ont besoin d'un responsable en haut, chacun avec
  /// son geste.
  const enTableau = (lignes: LigneDuTableau[]): string => {
    const nombres = lesNombres(recherches.questionnaire()!.questions);
    const saRecherche: Record<Etat, (dit: string) => string> = {
      muet: (dit) => `<span class="manque">${dit}</span>`,
      bloque: (dit) => `<b>${dit}</b>`,
      attendu: (dit) => `<span class="mono">${dit}</span>`,
      avance: (dit) => dit,
      trouve: (dit) => `<span class="case faite">${dit}</span>`,
    };
    const sonGeste = ({ a, recherche }: LigneDuTableau): string => {
      const relance = recherches.relanceDuJour(a.cle);
      if (relance) return `<span class="mono">relance à ${heure(relance.quand)}</span>`;
      const bouton = (geste: string, mot: string) => `<button class="btn" tabindex="-1" data-geste="${geste}" data-cle="${a.cle}">${mot}</button>`;
      return recherches.aRelancer(a) ? bouton('relancerUn', 'Relancer') : recherche?.etat === 'bloque' ? bouton('ecrire', 'Lui écrire') : '';
    };
    const rang = (l: LigneDuTableau, n: number): string => {
      const { etat, point, semaines: depuis } = l.recherche!;
      const repondu = point && etat !== 'muet' ? point : undefined;
      const cases = [
        saRecherche[etat](ETATS[etat]),
        `<span class="mono">${depuis ? semaines(depuis) : repondu && etat !== 'trouve' ? esc(nombres.de(repondu)) : ''}</span>`,
        `<span class="mono">${repondu ? jour(repondu.quand) : ''}</span>`,
        `<span class="mono">${sesAbsences(o.sait(l.a.cle)).toutes || ''}</span>`,
        `<span class="mono">${l.aRendre.length || ''}</span>`,
        sonGeste(l),
      ];
      return `<div role="row"><span role="rowheader"><button class="ouvre" tabindex="${n ? -1 : 0}" data-geste="apprenant" data-cle="${l.a.cle}"><b>${esc(nomDe(l.a))}</b></button></span>${cases.map((c) => `<span role="gridcell">${c}</span>`).join('')}</div>`;
    };
    const titres = ['Apprenant', 'Recherche', esc(nombres.titre), 'Répondu', 'Absences', 'À rendre'];
    return enCadre(
      'Tableau',
      lignes.length,
      2.6,
      `<div class="tableau" role="grid" aria-label="Où en est chacun" style="--colonnes: minmax(10rem, 2fr) minmax(10.5rem, 1fr) minmax(9.5rem, 1fr) minmax(7rem, 1fr) minmax(6rem, 0.5fr) minmax(6rem, 0.5fr) 9.5rem">
        <div class="tete" role="row">${titres.map((t) => `<span role="columnheader">${t}</span>`).join('')}<span role="columnheader" aria-label="Geste">${TOUCHES}</span></div>
        ${lignes.map(rang).join('')}
      </div>`,
    );
  };

  /// « recherche d’alternance · semaine du 16 nov. »
  const deQuoi = (): string => {
    const [q, lundi] = [recherches.questionnaire(), recherches.periode()];
    if (!q) return 'documents à signer et demandes';
    return `${laRecherche(q)} · ${lundi ? laSemaineDu(lundi) : `le questionnaire part le ${jour(enJour(q.depuis).getTime())}`}`;
  };

  const tableau = (retourA: () => void): Page => {
    const page: Page = {
      rendre: () => {
        const lignes = lignesDuTableau(o);
        const suivies = lignes.some((l) => l.recherche);
        const large = suivies && tientUnTableau();
        const eux = lignes.filter(({ a }) => recherches.aRelancer(a)).map(({ a }) => a);
        const groupes = suivies
          ? DU_PLUS_PRESSE.map((etat) => bloc(enTitre(ETATS[etat]), lignes.filter((l) => l.recherche?.etat === etat)))
          : [bloc('À rendre', lignes.filter((l) => l.aRendre.length)), bloc('Rien à rendre', lignes.filter((l) => !l.aRendre.length))];
        const exporter = `<button class="btn" data-geste="exporter">${ic('download')}Exporter en tableur</button>`;
        const touche = eux.length ? `<button class="touche" data-geste="relancer">${ic('send', 'ic-24')}<span>${eux.length > 1 ? `Relancer les ${eux.length}` : `Relancer ${esc(nomDe(eux[0]))}`}</span></button>` : '';
        afficher(
          'tel',
          'Tableau',
          `<header class="barre"><h1 class="barre-titre" tabindex="-1">Tableau</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>
           <main class="page${large ? ' large' : ''}">
             <section class="reponse">${ic(suivies ? 'briefcase' : 'chart', 'ic-32')}<div><h2 class="tres-gros">${laReponse(lignes)}</h2><p class="mono">${esc(deQuoi())}</p></div>${large ? exporter : ''}</section>
             ${large ? '' : `<div class="note-gestes">${exporter}</div>`}
             ${large ? enTableau(lignes) : groupes.join('')}
           </main>
           <footer class="bas"><div class="gestes">${retour}${touche}</div>${o.faits(large ? 'Ceux qui ont besoin de toi sont en haut' : undefined)}</footer>`,
          {
            retour: retourA,
            relancer: () => recherches.relancer(eux.map((a) => a.cle)),
            relancerUn: (c) => recherches.relancer([c.dataset.cle!]),
            ecrire: (c) => o.ecrire(c.dataset.cle!),
            exporter: () => exporterEnTableur(o, o.nomDeLaClasse()),
            apprenant: (c) => o.vers(pageDUnApprenant(o, c.dataset.cle!, () => o.vers(page))),
          },
        );
      },
    };
    return page;
  };

  return {
    tableau,
    /// La page d'un apprenant, ouverte d'ailleurs que du tableau.
    apprenant: (cle: string, retourA: () => void, parleDeja = false): Page => pageDUnApprenant(o, cle, retourA, parleDeja),
    /// En haut de « Suivi ».
    ligne: (): string =>
      o.apprenants().length
        ? `<div class="liste"><button class="rangee" id="tableau" data-geste="tableau"><div><b>Où en est chacun</b><span class="mono">${esc(laReponse(lignesDuTableau(o)))}</span></div>${ic('chevron-right')}</button></div>`
        : '',
    /// Dans « À suivre », sur l'écran d'entrée : ceux dont on est sans nouvelles et que personne n'a
    /// relancés depuis le début de la période, et ceux que ça bloque et à qui on n'a pas écrit depuis.
    aSuivre: (): string[] => {
      const lundi = recherches.periode();
      if (!lundi) return [];
      const eux = o.apprenants().map((a) => ({ a, ...recherches.ouEnEst(a) }));
      const relance = (cle: string) => dateIso(recherches.relance(cle)?.quand ?? 0) >= lundi;
      const muets = eux.filter((x) => x.etat === 'muet' && !relance(x.a.cle)).length;
      const bloquent = eux.filter((x) => x.etat === 'bloque' && !o.ecritDepuis(x.a.cle, x.point!.quand)).length;
      const dits = [muets ? `${muets} sans nouvelles` : '', bloquent ? `${bloquent} ${bloquent > 1 ? 'bloquent' : 'bloque'}` : ''].filter(Boolean);
      return dits.length ? [`<button class="rangee" data-geste="tableau"><div><b>${esc(enTitre(laRecherche(recherches.questionnaire()!)))}</b><span class="mono">${dits.join(' · ')}</span></div>${ic('chevron-right')}</button>`] : [];
    },
    /// Sous « Sa semaine », dans sa conversation.
    saRecherche: (cle: string): string => {
      const a = o.apprenants().find((x) => x.cle === cle);
      const sienne = a && recherches.ouEnEst(a);
      if (!sienne) return '';
      const { etat, point, semaines: n } = sienne;
      const dit = [ETATS[etat], n ? semaines(n) : point ? jour(point.quand) : ''].filter(Boolean).join(n ? ' ' : ' · ');
      return `<button class="rangee" id="recherche" data-geste="sonSuivi"><div><b>Sa recherche</b><span class="mono">${esc(dit)}</span></div>${ic('chevron-right')}</button>`;
    },
  };
}
