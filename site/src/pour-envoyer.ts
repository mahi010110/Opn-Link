// Ce que partagent les fenêtres qui envoient à la classe un document, une demande ou un support : le
// titre, à qui ça part, et le dernier jour pour répondre.

import { nomDe } from './contexte';
import { enJour, joursEntre, lundiDe, nomDeLaSemaine, ouvre, plusJours } from './creneaux';
import { propre } from './textes';
import type { Apprenant } from './tuteurs';
import { aQuelMoment, dateIso, esc, ic } from './vue';

export interface Destination {
  /// Rien : toute la classe.
  pour?: string[];
  /// Rien : sans date.
  avant?: string;
}

export interface PourChoisir {
  apprenants: () => Apprenant[];
  /// L'heure où arrive ce qui part maintenant.
  arrivee: () => number;
  redessiner: () => void;
}

const VENDREDI = 5;
// Deux semaines jour par jour, puis chaque fin de semaine pendant deux mois.
const JOUR_PAR_JOUR = 14;
const JOURS_EN_TOUT = 70;
// Sans rien changer, chacun a au moins trois jours, jusqu'à la fin d'une semaine.
const AU_MOINS = 3;
const TITRE_AU_PLUS = 200;

/// Ce que dit l'écran, sous le titre, quand rien ne part.
export const manqueAuTitre = (titre: string, { vide, long }: { vide: string; long: string }): string | undefined =>
  !titre ? vide : new TextEncoder().encode(titre).length > TITRE_AU_PLUS ? long : undefined;

const enMajuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
/// « reglement-interieur_2026.pdf » devient « Reglement interieur 2026 ».
export const titreDe = (nom: string): string => enMajuscule(propre(nom.replace(/\.[^.]*$/, '').replace(/[-_\s]+/g, ' ')));
const leJour = (date: string) => enMajuscule(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(enJour(date)));

function joursProposes(aujourdhui: string): string[] {
  const jours = Array.from({ length: JOURS_EN_TOUT }, (_, n) => plusJours(aujourdhui, n));
  return jours.filter((d, n) => ouvre(d) && (n < JOUR_PAR_JOUR || enJour(d).getDay() === VENDREDI));
}

export const leJourPropose = (): string | undefined => {
  const aujourdhui = dateIso(Date.now());
  return joursProposes(aujourdhui).find((d) => enJour(d).getDay() === VENDREDI && joursEntre(aujourdhui, d) >= AU_MOINS);
};

/// « Pour », « Avant le », et la touche qui dit à qui ça part et quand ça arrive (règle 1).
export function choisirAQui(o: PourChoisir, depart: Destination, avecUnJour = true) {
  const aujourdhui = dateIso(Date.now());
  let pour = depart.pour && new Set(depart.pour);
  let { avant } = depart;
  let choisitLeJour = false;

  const lesNoms = (): string =>
    [...o.apprenants()]
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
      .map((a) => `<button class="rangee" role="checkbox" aria-checked="${pour!.has(a.cle)}" data-geste="cocher" data-cle="${a.cle}">${ic(pour!.has(a.cle) ? 'checkbox-on' : 'checkbox', 'ic-24')}<div><b>${esc(nomDe(a))}</b></div></button>`)
      .join('');
  const lesJours = (): string => {
    const groupes = new Map<string, string[]>();
    const arrive = dateIso(o.arrivee());
    for (const d of joursProposes(aujourdhui).filter((d) => d >= arrive)) {
      const titre = joursEntre(aujourdhui, d) < JOUR_PAR_JOUR ? nomDeLaSemaine(lundiDe(d), aujourdhui) : 'Plus tard';
      groupes.set(titre, [...(groupes.get(titre) ?? []), d]);
    }
    const un = (valeur: string, texte: string) => `<label><input type="radio" name="avant" value="${valeur}"${valeur === (avant ?? '') ? ' checked' : ''}><span class="rond"></span>${texte}</label>`;
    return `<div class="choix" role="radiogroup" aria-label="Avant le">${un('', 'Sans date')}</div>${[...groupes]
      .map(([titre, jours]) => `<section class="bloc"><p class="etiquette">${titre}</p><div class="choix" role="radiogroup" aria-label="${titre}">${jours.map((d) => un(d, leJour(d))).join('')}</div></section>`)
      .join('')}`;
  };
  const destinataires = () => o.apprenants().filter((a) => !pour || pour.has(a.cle));

  return {
    choix: (): Destination => ({ pour: pour && [...pour], avant }),
    lignes: (): string => {
      const n = o.apprenants().length;
      const choisis = destinataires();
      const aQui = !pour ? 'Toute la classe' : !choisis.length ? 'À choisir' : choisis.length === 1 ? esc(nomDe(choisis[0])) : `${choisis.length} apprenants`;
      return `<div class="liste">
          <div class="rangee"><div><span class="mono">Pour</span><b>${aQui}</b>${pour || !n ? '' : `<span class="mono">${n} apprenant${n > 1 ? 's' : ''}</span>`}</div>${n ? `<button class="btn" id="choisir" data-geste="choisir">${pour ? 'Toute la classe' : 'Choisir'}</button>` : ''}</div>
          ${pour ? lesNoms() : ''}
          ${avecUnJour ? `<div class="rangee"><div><span class="mono">Avant le</span><b>${avant ? leJour(avant) : 'Sans date'}</b></div><button class="btn" id="le-jour" data-geste="leJour" aria-expanded="${choisitLeJour}">${choisitLeJour ? 'Fermer' : 'Changer'}</button></div>` : ''}
        </div>
        ${choisitLeJour ? lesJours() : ''}`;
    },
    touche: (pret: boolean): string => {
      const choisis = destinataires();
      const sansPersonne = !!pour && !choisis.length;
      const envoyerA = sansPersonne ? 'Envoyer' : !choisis.length ? 'Envoyer à la classe' : choisis.length === 1 ? `Envoyer à ${esc(nomDe(choisis[0]))}` : `Envoyer aux ${choisis.length}`;
      const arrive = o.arrivee();
      const suite = sansPersonne ? 'choisis à qui' : arrive > Date.now() ? `arrivera ${aQuelMoment(arrive)}` : '';
      const attend = sansPersonne || !pret;
      return `<button class="touche${attend ? ' attend' : ''}" data-geste="partir"${attend ? ' disabled' : ''}>${ic('send', 'ic-24')}<span>${envoyerA}${suite ? `<small>${suite}</small>` : ''}</span></button>`;
    },
    gestes: {
      choisir: () => {
        pour = pour ? undefined : new Set();
        o.redessiner();
      },
      cocher: (c: HTMLElement) => {
        if (!pour!.delete(c.dataset.cle!)) pour!.add(c.dataset.cle!);
        o.redessiner();
      },
      leJour: () => {
        choisitLeJour = !choisitLeJour;
        o.redessiner();
      },
    },
    /// Une fois l'écran écrit : le jour choisi.
    poser: () => {
      for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="avant"]')) {
        radio.onchange = () => {
          avant = radio.value || undefined;
          o.redessiner();
        };
      }
    },
  };
}
