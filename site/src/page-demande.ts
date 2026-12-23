// La page d'une demande, chez les responsables : ce que chacun a répondu, relancer ceux qui manquent,
// redemander une réponse qui ne va pas, montrer à la salle, retirer.

import { tropLong } from './annonces';
import type { CoeurEntier } from './coeur';
import { nomDe } from './contexte';
import { iconeDe, lireLeTexte, sorteEtPoids } from './documents';
import { type DemandesEnvoyees, nArrivePlus } from './demandes-envoyees';
import type { DemandeGardee } from './etat';
import { lireLeFichier } from './fichiers';
import { texteHtml } from './liens';
import { type PourUnePage, ouEnSont, pageSuivie, parNom, retour, uneLigne } from './page-suivie';
import { type Page, charger } from './pages';
import type { Apprenant } from './tuteurs';
import { aQuelMoment, afficher, esc, heure, ic, jour, ligneDErreur, paves } from './vue';

export interface PourUneDemande extends PourUnePage {
  coeur: CoeurEntier;
  demandes: DemandesEnvoyees;
}

const DEBUT = 60;
/// Les premiers mots d'une réponse, sur sa ligne.
const debut = (mot: string): string => {
  const ligne = mot.replace(/\s+/g, ' ');
  return ligne.length > DEBUT ? `${ligne.slice(0, DEBUT).replace(/ \S*$/, '')}…` : ligne;
};

const leMoment = (ms: number): string => `${jour(ms)}, ${heure(ms)}`;

export function pageDUneDemande(o: PourUneDemande, id: string): Page {
  const { coeur, demandes } = o;
  const { combien, dernierJour } = ouEnSont(demandes);
  const page = pageSuivie(o, demandes, id, (d) => ({ quoi: 'demande', titre: d.titre, ...combien(d) }));
  const deplies = new Set<string>();
  let lecture: Page | undefined;
  let aRefaire: { cle: string; mot: string; erreur?: string } | undefined;
  const leNom = (cle: string) => nomDe(demandes.destinataires(demandes.un(id)!).find((a) => a.cle === cle)!);

  const fermerLaLecture = () => {
    lecture?.fermer?.();
    lecture = undefined;
  };
  const ouvrir = async (cle: string) => {
    const { lecteur } = await charger(() => import('./lecteur'));
    const { titre, reponses } = demandes.un(id)!;
    const f = lireLeTexte(coeur, reponses![cle].fichier!);
    lecture = lecteur({
      barre: 'Réponse',
      titre: leNom(cle),
      sous: `${titre} · ${sorteEtPoids(f)}`,
      nom: `${titre}, ${leNom(cle)}`,
      sorte: f.sorte,
      octets: () => lireLeFichier(f.empreinte),
      lu: true,
      faits: o.faits,
      retour: () => {
        fermerLaLecture();
        o.redessiner();
      },
    });
    o.redessiner();
  };

  const gestes = {
    ...page.gestes,
    deplier: (c: HTMLElement) => {
      if (!deplies.delete(c.dataset.cle!)) deplies.add(c.dataset.cle!);
      o.redessiner();
    },
    ouvrir: (c: HTMLElement) => ouvrir(c.dataset.cle!),
    redemander: (c: HTMLElement) => {
      aRefaire = { cle: c.dataset.cle!, mot: '' };
      o.redessiner();
    },
  };

  const reponse = (d: DemandeGardee, a: Apprenant): string => {
    const r = d.reponses![a.cle];
    const f = r.fichier ? lireLeTexte(coeur, r.fichier) : undefined;
    const ouverte = deplies.has(a.cle);
    const redemandee = demandes.redemandee(d, a.cle);
    const repondu = leMoment(r.quand);
    // Dépliée, sa ligne ne répète pas ce qu'on lit dessous.
    const etat = ouverte ? [`répondu le ${repondu}`] : redemandee ? [`redemandé le ${jour(redemandee.quand)}`] : [f?.nom ?? (r.mot ? debut(r.mot) : 'C’est fait'), repondu];
    const ligne = `<button class="rangee" id="reponse-${a.cle}" data-geste="deplier" data-cle="${a.cle}" aria-expanded="${ouverte}"><div><b>${esc(nomDe(a))}</b><span class="mono">${uneLigne(etat)}</span></div>${ic(ouverte ? 'chevron-up' : 'chevron-down')}</button>`;
    if (!ouverte) return ligne;
    const par = redemandee && o.responsable(redemandee.par);
    const suite = redemandee
      ? `<div><p class="mono">Redemandé le ${leMoment(redemandee.quand)}${par ? `, par ${esc(par)}` : ''}</p><p class="lu">${texteHtml(redemandee.mot)}</p></div>`
      : page.enVigueur(d)
        ? `<div class="note-gestes"><button class="btn" id="redemander-${a.cle}" data-geste="redemander" data-cle="${a.cle}">${ic('reload')}Redemander</button></div>`
        : '';
    const leFichier = f
      ? `<div class="fichier">${ic(iconeDe(f.sorte), 'ic-24')}<div><b>${esc(f.nom)}</b><span class="mono">${r.arrive ? sorteEtPoids(f) : nArrivePlus(r) ? 'pas arrivé' : 'le fichier arrive'}</span></div>${r.arrive ? `<button class="btn" id="ouvrir-${a.cle}" data-geste="ouvrir" data-cle="${a.cle}">Ouvrir</button>` : ''}</div>`
      : '';
    return `${ligne}<div class="depliee bloc">${r.mot ? `<p class="lu">${texteHtml(r.mot)}</p>` : f ? '' : '<p class="lu">C’est fait.</p>'}${leFichier}${suite}</div>`;
  };

  const laDemande = (d: DemandeGardee) => {
    const [ont, sans] = [demandes.ontRepondu(d).sort(parNom), demandes.sansReponse(d).sort(parNom)];
    const { fait, total } = combien(d);
    const sous = [d.retrait ? 'retirée' : '', `${fait} sur ${total} ${fait > 1 ? 'ont' : 'a'} répondu`, d.retrait ? '' : dernierJour(d)];
    const boutons = `${page.montrer(d)}${page.retirer(d)}`;
    // Celui à qui on redemande sa réponse manque encore, mais ce qu'il a envoyé reste là.
    const manque = (a: Apprenant) => (d.reponses?.[a.cle] ? reponse(d, a) : `<div class="rangee"><div><b>${esc(nomDe(a))}</b></div></div>`);
    afficher(
      'tel',
      'Demande',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Demande</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>
       <main class="page">
         <section class="bloc"><div><h2 class="gros">${esc(d.titre)}</h2><p class="mono">${uneLigne(sous)}</p></div>${total > 1 ? paves(fait, total) : ''}</section>
         <article class="note"><p class="mono">${esc(o.responsable(d.par) ?? 'Toi')} · ${leMoment(d.quand)}</p>${d.precision ? `<p class="lu">${texteHtml(d.precision)}</p>` : ''}</article>
         ${page.quiPart(d, 'La demande sera retirée', Object.keys(d.reponses ?? {}).length ? 'ce que chacun a répondu reste ici' : 'elle disparaît chez ceux qui l’ont reçue')}
         ${boutons ? `<div class="note-gestes">${boutons}</div>` : ''}
         ${page.laRelance(d)}
         ${!d.retrait && sans.length ? `<section class="bloc"><p class="etiquette">Pas encore répondu</p><div class="liste">${sans.map(manque).join('')}</div></section>` : ''}
         ${ont.length ? `<section class="bloc"><p class="etiquette">Ont répondu</p><div class="liste">${ont.map((a) => reponse(d, a)).join('')}</div></section>` : ''}
       </main>
       <footer class="bas"><div class="gestes">${retour}${page.relancer(d)}</div>${o.faits()}</footer>`,
      gestes,
    );
  };

  const ceQuiNeVaPas = (d: DemandeGardee, ici: NonNullable<typeof aRefaire>) => {
    const { quand } = d.reponses![ici.cle];
    const arrive = o.arrivee();
    const fermer = () => {
      aRefaire = undefined;
      o.redessiner();
    };
    afficher(
      'tel',
      'Redemander',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Redemander</h1><span class="mono">${esc(leNom(ici.cle))}</span></header>
       <main class="page">
         <section><h2 class="gros">${esc(d.titre)}</h2><p class="mono">répondu le ${leMoment(quand)}</p></section>
         <section class="bloc"><label class="champ-nom" for="mot">Ce qui ne va pas</label>
           <textarea id="mot" class="champ${ici.erreur ? ' faux' : ''}" rows="3"${ici.erreur ? ' aria-describedby="erreur-mot"' : ''}>${esc(ici.mot)}</textarea>
           ${ici.erreur ? ligneDErreur(ici.erreur, 'erreur-mot') : ''}</section>
         <p class="mono">Part à : ${esc(leNom(ici.cle))}. Sa réponse d’avant reste ici jusqu’à la prochaine.</p>
       </main>
       <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="valider">${ic('send', 'ic-24')}<span>Redemander${arrive > Date.now() ? `<small>arrivera ${aQuelMoment(arrive)}</small>` : ''}</span></button></div>${o.faits()}</footer>`,
      {
        retour: fermer,
        valider: () => {
          const mot = ici.mot.trim();
          ici.erreur = !mot ? 'Écris ce qui ne va pas.' : tropLong(mot) ? 'C’est trop long : dis-le en moins de mots.' : undefined;
          if (ici.erreur) return o.redessiner();
          aRefaire = undefined;
          demandes.redemander(id, ici.cle, mot);
          o.redessiner();
        },
      },
    );
    const champ = document.querySelector<HTMLTextAreaElement>('#mot')!;
    champ.oninput = () => {
      ici.mot = champ.value;
      ici.erreur = undefined;
    };
  };

  return {
    rendre: () => {
      const d = demandes.un(id);
      if (!d || (d.retrait && !Object.keys(d.reponses ?? {}).length)) return o.suivi();
      page.direALaSalle(d);
      if (lecture) return lecture.rendre();
      // Un autre responsable l'a déjà redemandée, ou a retiré la demande.
      if (aRefaire && page.enVigueur(d) && !demandes.redemandee(d, aRefaire.cle)) return ceQuiNeVaPas(d, aRefaire);
      aRefaire = undefined;
      laDemande(d);
    },
    fermer: () => {
      fermerLaLecture();
      aRefaire = undefined;
      page.fermer();
    },
  };
}
