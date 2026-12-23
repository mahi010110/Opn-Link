// « Où en est chacun », chez les responsables : ceux qui ont besoin d'eux en haut, relancer ceux dont on est
// sans nouvelles, et la page d'un apprenant. Une classe dont la recherche n'est pas suivie a ce tableau
// aussi, avec les absences et ce qu'il reste à rendre.

import type { CoeurEntier } from './coeur';
import { nomDe } from './contexte';
import { enJour } from './creneaux';
import { pageDUnApprenant } from './page-apprenant';
import { retour } from './page-suivie';
import type { Page } from './pages';
import { enNombres } from './point';
import { laRecherche, laSemaineDu } from './recherche';
import { DU_PLUS_PRESSE, ETATS, type LigneDuTableau, type PourLeTableau, exporterEnTableur, laReponse, lignesDuTableau, semaines, sesAbsences } from './tableau';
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
  sesPresences: (cle: string) => void;
  /// Ouvre la conversation, qui revient ensuite ici.
  ecrire: (cle: string) => void;
  faits: () => string;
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
        const eux = lignes.filter(({ a }) => recherches.aRelancer(a)).map(({ a }) => a);
        const groupes = suivies
          ? DU_PLUS_PRESSE.map((etat) => bloc(enTitre(ETATS[etat]), lignes.filter((l) => l.recherche?.etat === etat)))
          : [bloc('À rendre', lignes.filter((l) => l.aRendre.length)), bloc('Rien à rendre', lignes.filter((l) => !l.aRendre.length))];
        const touche = eux.length ? `<button class="touche" data-geste="relancer">${ic('send', 'ic-24')}<span>${eux.length > 1 ? `Relancer les ${eux.length}` : `Relancer ${esc(nomDe(eux[0]))}`}</span></button>` : '';
        afficher(
          'tel',
          'Tableau',
          `<header class="barre"><h1 class="barre-titre" tabindex="-1">Tableau</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>
           <main class="page">
             <section class="reponse">${ic(suivies ? 'briefcase' : 'chart', 'ic-32')}<div><h2 class="tres-gros">${laReponse(lignes)}</h2><p class="mono">${esc(deQuoi())}</p></div></section>
             <div class="note-gestes"><button class="btn" data-geste="exporter">${ic('download')}Exporter en tableur</button></div>
             ${groupes.join('')}
           </main>
           <footer class="bas"><div class="gestes">${retour}${touche}</div>${o.faits()}</footer>`,
          {
            retour: retourA,
            relancer: () => recherches.relancer(eux.map((a) => a.cle)),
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
    /// La page d'un apprenant, ouverte depuis sa conversation : « Retour » y ramène.
    apprenant: (cle: string, retourA: () => void): Page => pageDUnApprenant(o, cle, retourA, true),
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
      return dits.length ? [`<button class="rangee" id="tableau" data-geste="tableau"><div><b>${esc(enTitre(laRecherche(recherches.questionnaire()!)))}</b><span class="mono">${dits.join(' · ')}</span></div>${ic('chevron-right')}</button>`] : [];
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
