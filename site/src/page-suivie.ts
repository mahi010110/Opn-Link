// Ce que partagent « Suivi », la page d'un document et celle d'une demande, chez les responsables : où
// on en est, montrer à la salle, relancer, retirer.

import type { AMontrer, laSalle } from './a-la-salle';
import { nomDe } from './contexte';
import { enJour, estArrive } from './creneaux';
import { avantLe, enCours, estEnRetard } from './documents';
import type { Partage, Suivis } from './envoyes';
import type { Apprenant } from './tuteurs';
import { aQuelMoment, dateIso, esc, heure, ic, jour } from './vue';

export interface PourUnePage {
  nomDeLaClasse: () => string;
  /// Le nom d'un autre responsable, ou rien si c'est soi.
  responsable: (cle: string) => string | undefined;
  /// L'heure où arrive ce qui part maintenant.
  arrivee: () => number;
  /// « Montrer à la salle », et l'arrêter.
  salle: Pick<ReturnType<typeof laSalle>, 'bouton' | 'montrer' | 'quitter'>;
  faits: () => string;
  /// Revient à « Suivi ».
  suivi: () => void;
  redessiner: () => void;
}

export const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;
export const dans = (part: number): string => `dans ${Math.max(1, Math.ceil((part - Date.now()) / 1000))}\u00a0s`;
export const parNom = (a: Apprenant, b: Apprenant): number => a.nom.localeCompare(b.nom, 'fr');
export const uneLigne = (parties: string[]): string => esc(parties.filter(Boolean).join(' · '));
/// Quand quelqu'un s'en est occupé : « à 10 h 04 », ou « le mar. 17 nov. » un autre jour.
export const quandDit = (ms: number): string => (dateIso(ms) === dateIso(Date.now()) ? `à ${heure(ms)}` : `le ${jour(ms)}`);

/// Où en est un envoi : à qui il est parti, combien ont répondu, et le dernier jour.
export function ouEnSont<T extends Partage>(suivis: Suivis<T>) {
  const combien = (x: T) => ({ fait: suivis.ontRepondu(x).length, total: suivis.destinataires(x).length });
  const lesRetards = (x: T) => suivis.sansReponse(x).filter((a) => estEnRetard(x, a));
  /// « arrivera lundi, 8 h », puis « avant ven. 20 nov. », puis « 5 en retard, depuis le ven. 20 nov. »
  const dernierJour = (x: T): string => {
    if (!estArrive(x)) return `arrivera ${aQuelMoment(x.arrivee)}`;
    const retards = lesRetards(x).length;
    if (!retards) return avantLe(x);
    return `${combien(x).total > 1 ? `${retards} ` : ''}en retard, depuis le ${jour(enJour(x.avant!).getTime())}`;
  };
  return {
    combien,
    dernierJour,
    /// « Léa Martin », ou « 3 apprenants » : ceux qu'on a choisis.
    quelques: (pour: string[]): string => {
      const choisis = suivis.destinataires({ pour });
      return choisis.length === 1 ? nomDe(choisis[0]) : `${choisis.length} apprenants`;
    },
    /// Ce que « À suivre » dit de ceux qui manquent.
    quiManque: (x: T): string[] => {
      const manquent = suivis.sansReponse(x).length;
      return [lesRetards(x).length === manquent ? '' : `${manquent} sans réponse`, dernierJour(x)];
    },
  };
}

/// Les gestes que partagent la page d'un document et celle d'une demande.
export function pageSuivie<T extends Partage>(o: PourUnePage, suivis: Suivis<T>, quoi: 'document' | 'demande', id: string) {
  const aMontrer: AMontrer = { quoi, id };
  const enVigueur = (x: T) => !x.retrait && !suivis.retrait(x.id);
  return {
    enVigueur,
    /// Ce qui n'est que pour quelques-uns ne se montre pas à la salle.
    montrer: (x: T): string => (!x.pour && enVigueur(x) && enCours(x) ? o.salle.bouton(aMontrer) : ''),
    retirer: (x: T): string => (enVigueur(x) ? `<button class="btn" id="retrait" data-geste="retirer">${ic('trash')}Retirer</button>` : ''),
    /// Le retrait qui attend ses trente secondes.
    quiPart: (x: T, quoi: string, ensuite: string): string => {
      const attente = suivis.retrait(x.id);
      return attente
        ? `<div class="liste"><div class="rangee"><div><b>${quoi} ${dans(attente.part)}</b><span class="mono">${ensuite}</span></div><button class="btn" id="retrait" data-geste="annulerRetrait">${ic('undo')}Annuler</button></div></div>`
        : '';
    },
    laRelance: (x: T): string => {
      if (!x.relances?.length) return '';
      const { par, quand, a } = x.relances.reduce((r, s) => (r.quand > s.quand ? r : s));
      const [qui, lui] = [o.responsable(par), suivis.destinataires(x).find((d) => d.cle === a)];
      return `<p class="mono">Relance le ${jour(quand)}, ${heure(quand)}${qui ? `, par ${esc(qui)}` : ''}${lui ? `, à ${esc(nomDe(lui))}` : ''}.</p>`;
    },
    /// Une fois par jour au plus, pour tous les responsables.
    relancer: (x: T): string => {
      const eux = suivis.aRelancer(x);
      if (!enVigueur(x) || !enCours(x) || !eux.length) return '';
      return `<button class="touche" data-geste="relancer">${ic('send', 'ic-24')}<span>${eux.length === 1 ? `Relancer ${esc(nomDe(eux[0]))}` : `Relancer les ${eux.length}`}</span></button>`;
    },
    gestes: {
      retour: o.suivi,
      montrer: () => o.salle.montrer(aMontrer),
      relancer: () => suivis.relancer(id),
      retirer: () => suivis.retirer(id),
      annulerRetrait: () => suivis.annulerLeRetrait(id),
    },
    fermer: o.salle.quitter,
  };
}
