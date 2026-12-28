// La page d'un apprenant, chez les responsables : ce qu'il dit de sa recherche, ses présences, et ce qu'il
// lui reste à rendre. De quoi le relancer, ou lui écrire. Au bureau du centre, à l'ordinateur, tout ce
// qu'on sait de lui tient sur la page.

import { nomDe } from './contexte';
import { enJour } from './creneaux';
import { avantLe, estEnRetard } from './documents';
import type { PourLesTableaux } from './ecran-tableau';
import { type Partage, type Suivis, saRelance } from './envoyes';
import type { PointRecu } from './etat';
import { auChemin } from './fenetres';
import { retour, uneLigne } from './page-suivie';
import type { Page } from './pages';
import { enNombres, reponsesHtml } from './point';
import { laSemaineDu } from './recherche';
import type { Etat } from './recherches';
import { fichierRendu, lireLeRendu } from './rendus';
import { ajusterLaSemaine } from './semaine';
import { ETATS, lignesDuTableau, semaines } from './tableau';
import { enTitre, enumerer } from './textes';
import type { Apprenant } from './tuteurs';
import { type Gestes, afficher, esc, heure, ic, jour } from './vue';

const leMoment = (ms: number): string => `${jour(ms)}, ${heure(ms)}`;
const ICONES: Record<string, string> = { muet: 'square-alert', bloque: 'square-alert', attendu: 'clock', avance: 'briefcase', trouve: 'checkbox-on' };

/// `parleDeja` : elle s'ouvre depuis la conversation, où « Retour » ramène, et où sa semaine est déjà.
export function pageDUnApprenant(o: PourLesTableaux, cle: string, retourA: () => void, parleDeja = false): Page {
  const { coeur, recherches, documents, demandes } = o;
  const deplies = new Set<string>();
  let lecture: Page | undefined;
  const revenirIci = () => o.vers(page);
  const presences = o.sesPresences(cle, revenirIci);

  const fermer = () => {
    presences?.fermer?.();
    lecture?.fermer?.();
    lecture = undefined;
  };
  const lePoint = (periode: string) => recherches.points(cle).find((p) => p.periode === periode);
  const gestes = (a: Apprenant): Gestes => ({
    ...presences?.gestes,
    retour: retourA,
    ecrire: () => o.ecrire(cle),
    // Tout ce qu'il doit, et que personne ne lui a redemandé aujourd'hui.
    relancer: () => {
      recherches.relancer([cle]);
      for (const { id } of aRendre()) {
        documents.relancer(id, cle);
        demandes.relancer(id, cle);
      }
    },
    sesPresences: () => presences && o.vers(presences),
    document: (c) => o.ouvrirLEnvoi('document', c.dataset.envoi!, revenirIci),
    demande: (c) => o.ouvrirLEnvoi('demande', c.dataset.envoi!, revenirIci),
    deplier: (c) => {
      if (!deplies.delete(c.dataset.periode!)) deplies.add(c.dataset.periode!);
      o.redessiner();
    },
    ouvrir: async (c) => {
      const { periode, fichier } = lePoint(c.dataset.periode!)!;
      lecture = await lireLeRendu(coeur, {
        barre: 'Preuve',
        qui: nomDe(a),
        quoi: `Recherche, ${laSemaineDu(periode)}`,
        fichier: fichier!,
        faits: o.faits,
        retour: () => {
          fermer();
          o.redessiner();
        },
      });
      o.redessiner();
    },
  });

  const reponses = (p: PointRecu) => `${reponsesHtml(p)}${fichierRendu(coeur, p, `id="ouvrir-${p.periode}" data-periode="${p.periode}"`)}`;
  const plie = (p: PointRecu): string => {
    const ouvert = deplies.has(p.periode);
    const etat = [ETATS[p.avancee as Etat], ouvert ? `répondu le ${leMoment(p.quand)}` : enNombres(p)];
    return `<button class="rangee" id="point-${p.periode}" data-geste="deplier" data-periode="${p.periode}" aria-expanded="${ouvert}"><div><b>${esc(enTitre(laSemaineDu(p.periode)))}</b><span class="mono">${uneLigne(etat)}</span></div>${ic(ouvert ? 'chevron-up' : 'chevron-down')}</button>${ouvert ? `<div class="depliee bloc">${reponses(p)}</div>` : ''}`;
  };
  const laRelance = (depuis: number): string => {
    const r = recherches.relance(cle);
    if (!r || r.quand < depuis) return '';
    const qui = o.responsable(r.par);
    return `<p class="mono">Relance le ${leMoment(r.quand)}${qui ? `, par ${esc(qui)}` : ''}.</p>`;
  };
  /// À l'ordinateur, le nom est déjà en grand : elle tient en une ligne, sous son titre.
  const saRecherche = (a: Apprenant, large = false): string => {
    const { etat, point, semaines: n } = recherches.ouEnEst(a) ?? {};
    const avant = recherches.points(cle).filter((p) => p.periode !== point?.periode).reverse();
    const sous = n ? semaines(n) : point ? `${laSemaineDu(point.periode)} · répondu le ${leMoment(point.quand)}` : 'le questionnaire l’attend';
    const ligne = (icone: string, titre: string) => `<div class="liste"><div class="rangee">${ic(icone)}<div><b>${titre}</b><span class="mono">${esc(sous)}</span></div></div></div>`;
    const enGrand = (icone: string, titre: string) => `<section class="reponse">${ic(icone, 'ic-32')}<div><h2 class="tres-gros">${titre}</h2><p class="mono">${esc(sous)}</p></div></section>`;
    const enHaut = etat ? `${(large ? ligne : enGrand)(ICONES[etat], enTitre(ETATS[etat]))}${laRelance(point?.quand ?? 0)}` : '';
    const dernier = point ? `${n ? `<section class="bloc"><p class="etiquette">Sa dernière réponse, ${esc(jour(point.quand))}</p>${reponses(point)}</section>` : reponses(point)}` : '';
    const tout = `${enHaut}${dernier}${avant.length ? `<section class="bloc"><p class="etiquette">${etat ? 'Avant' : 'Sa recherche'}</p><div class="liste">${avant.map(plie).join('')}</div></section>` : ''}`;
    return large && etat ? `<section class="bloc"><p class="etiquette">Sa recherche</p>${tout}</section>` : tout;
  };

  /// Ce qu'il doit encore, le plus pressé d'abord.
  const aRendre = (): Partage[] => lignesDuTableau(o).find((l) => l.a.cle === cle)?.aRendre ?? [];
  const redemande = (x: Partage): string => {
    const relance = saRelance(x, cle);
    return relance ? `relance à ${heure(relance.quand)}` : '';
  };
  const ceQuIlDoit = (a: Apprenant, dus: Partage[]): string => {
    const ligne = (x: Partage) => [x.fichier ? 'à signer' : 'à faire', estEnRetard(x, a) ? 'en retard' : '', avantLe(x), redemande(x)];
    const lignes = dus.map((x) => `<div class="rangee"><div><b>${esc(x.titre)}</b><span class="mono">${uneLigne(ligne(x))}</span></div></div>`);
    return dus.length ? `<section class="bloc"><p class="etiquette">À rendre</p><div class="liste">${lignes.join('')}</div></section>` : '';
  };

  /// Ses documents à signer et ses demandes : ce qu'il doit encore, puis ce qu'il a rendu, et quand.
  const sesEnvois = (a: Apprenant, dus: Partage[]): string => {
    const rang = (geste: 'document' | 'demande', { id, titre }: Partage, etat: string): string =>
      `<div role="row"><span role="rowheader"><button class="ouvre" id="envoi-${id}" data-geste="${geste}" data-envoi="${id}"><b>${esc(titre)}</b></button></span><span role="cell">${etat}</span></div>`;
    const manque = (x: Partage): string => {
      const refaite = !x.fichier && demandes.redemandee(demandes.un(x.id)!, cle);
      const attend = refaite ? `redemandée le ${jour(refaite.quand)}` : avantLe(x) || (x.fichier ? 'pas encore signé' : 'pas encore répondu');
      const etat = estEnRetard(x, a) ? `<span class="manque">en retard, depuis le ${jour(enJour(x.avant!).getTime())}</span>` : `<span class="mono">${attend}</span>`;
      return rang(x.fichier ? 'document' : 'demande', x, `${etat}${redemande(x) && `<br><span class="mono">${redemande(x)}</span>`}`);
    };
    const rendu = <T extends Partage>(suivis: Suivis<T>, geste: 'document' | 'demande', dit: string, quand: (x: T) => number) => (x: T) =>
      suivis.ontRepondu(x).some((r) => r.cle === cle) ? [{ quand: quand(x), html: rang(geste, x, `<span class="case faite">${dit} le ${jour(quand(x))}</span>`) }] : [];
    const rendus = [
      ...demandes.enVigueur().flatMap(rendu(demandes, 'demande', 'reçue', (d) => d.reponses![cle].quand)),
      ...documents.enVigueur().flatMap(rendu(documents, 'document', 'signé', (d) => d.signatures![cle].quand)),
    ].sort((x, y) => y.quand - x.quand);
    const rangs = [...dus.map(manque), ...rendus.map((r) => r.html)];
    const titre = 'Ses documents et ses demandes';
    return rangs.length ? `<section class="bloc"><p class="etiquette">${titre}</p><div class="tableau" role="table" aria-label="${titre}" style="--colonnes: minmax(0, 1fr) 13.5rem">${rangs.join('')}</div></section>` : '';
  };
  /// « 1 demande et 2 documents en retard »
  const enRetard = (a: Apprenant, dus: Partage[]): string => {
    const retards = dus.filter((x) => estEnRetard(x, a));
    const signer = retards.filter((x) => x.fichier).length;
    const dits = [['demande', retards.length - signer] as const, ['document', signer] as const].flatMap(([mot, n]) => (n ? [`${n} ${mot}${n > 1 ? 's' : ''}`] : []));
    return dits.length ? `${enumerer(dits)} en retard` : '';
  };

  const bouton = (balise: 'touche' | 'btn', geste: string, icone: string, mot: string) =>
    balise === 'touche' ? `<button class="touche" data-geste="${geste}">${ic(icone, 'ic-24')}<span>${mot}</span></button>` : `<button class="btn" data-geste="${geste}">${ic(icone)}${mot}</button>`;
  const LUI_ECRIRE = ['ecrire', 'message-text', 'Lui écrire'] as const;

  const page: Page = {
    rendre: () => {
      if (lecture) return lecture.rendre();
      const a = o.apprenants().find((x) => x.cle === cle);
      if (!a || !presences) return retourA();
      if (presences.lit()) return presences.rendre();
      const dus = aRendre();
      const relancer = recherches.aRelancer(a) || dus.some((x) => !saRelance(x, cle));
      const nom = esc(nomDe(a));
      const enTete = `<header class="barre"><h1 class="barre-titre" tabindex="-1">${nom}</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>`;
      const large = auChemin();
      const changement = o.changement(cle);
      const ecrire = parleDeja ? '' : bouton(relancer ? 'btn' : 'touche', ...LUI_ECRIRE);
      const touches = `${relancer ? bouton('touche', 'relancer', 'send', 'Relancer') : ''}${large || !relancer ? ecrire : ''}`;
      const etroite = () => `${saRecherche(a)}
           ${parleDeja ? '' : `<div class="liste">${o.saSemaine(cle)}</div>`}
           ${ceQuIlDoit(a, dus)}
           ${relancer && ecrire ? `<div class="note-gestes">${ecrire}</div>` : ''}
           ${changement ? `<p class="mono">${enTitre(changement)}.</p>` : ''}`;
      const enGrand = () => {
        const tuteur = presences.tuteur();
        return `<section class="reponse">${ic('user', 'ic-32')}<div><h2 class="tres-gros">${nom}</h2><p class="mono">${uneLigne([o.nomDeLaClasse(), tuteur ? `tuteur : ${tuteur}` : '', changement])}</p></div></section>
           <div class="deux">
             <section class="bloc"><p class="etiquette">Ses présences${tuteur ? ' · son tuteur les voit, sans les motifs' : ''}</p>${presences.enGrand()}</section>
             <div class="bloc">${saRecherche(a, true)}${sesEnvois(a, dus)}${presences.sonTuteur()}</div>
           </div>`;
      };
      afficher(
        'tel',
        nomDe(a),
        `${enTete}
         <main class="page">${large ? enGrand() : etroite()}</main>
         <footer class="bas"><div class="gestes">${retour}${touches}</div>${o.faits(large ? [presences.enBref(), enRetard(a, dus)].filter(Boolean).join(' · ') : undefined)}</footer>`,
        gestes(a),
      );
      if (large) ajusterLaSemaine(o.sait(cle));
    },
    fermer,
  };
  return page;
}
