// Ce que les responsables envoient à la classe et suivent ensemble : à qui c'est parti, qui n'a pas
// répondu, relancer, retirer. Chacun en garde sa copie, et apprend des autres ce qui n'est pas sur le
// fil de la classe.

import type { CoeurEntier } from './coeur';
import type { AConfier } from './confier';
import type { ContexteEntier } from './contexte';
import { joursEntre } from './creneaux';
import { type DansLaClasse, type Envoye, changerLe, enCours, idDe, parUrgence, ranger } from './documents';
import type { SurLeFil } from './entretien';
import type { ClasseGardee, Redemande, Relance, RelanceDUnEnvoi } from './etat';
import { type Lettre, TROIS_SEMAINES_MS, envoyerPourUnMois } from './lettres';
import { type EnvoiPartage, direLesEnvois } from './partage';
import { publierSurLeFil } from './publier';
import type { Apprenant } from './tuteurs';
import { dateIso } from './vue';

/// Un envoi part à plusieurs personnes, un retrait aussi : trente secondes pour annuler (règle 6).
export const ANNULER_MS = 30_000;
// « À suivre » montre ce qui manque à trois jours du dernier jour. Sans date, trois jours après l'envoi.
const TROIS_JOURS = 3;

export interface PourLesEnvois {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  apprenants: () => Apprenant[];
  /// Garde la classe sur cet appareil.
  noter: (c: ClasseGardee) => void;
  arrete: () => boolean;
  fichiers: AConfier;
  /// Les envois ont changé : l'écran, et les fichiers à attendre.
  aChange: () => void;
}

/// Ce que les responsables gardent d'un envoi, quelle que soit sa sorte.
export interface Partage extends Envoye {
  fichier?: string;
  pourLeCentre?: boolean;
  relances?: RelanceDUnEnvoi[];
  redemandes?: Redemande[];
  redit?: number;
}

/// Ce qui change d'une sorte d'envoi à l'autre.
interface Sorte<T> {
  /// Son nom entre responsables.
  nom: 'documents' | 'demandes' | 'supports';
  /// Où la classe la garde.
  dans: (c: ClasseGardee) => T[] | undefined;
  avec: (liste: T[]) => Partial<ClasseGardee>;
  lire: (ici: DansLaClasse, texte: string) => T;
  meRegarde?: (x: T) => boolean;
  /// La lettre qui porte un envoi, ou son retrait, à quelqu'un. Un support ne part à personne en
  /// particulier.
  lettre?: (texte: string) => Lettre;
  /// Le premier arrive sur cet appareil.
  premier?: () => void;
}

const unir = <R extends Relance>(...listes: (R[] | undefined)[]): R[] => [...new Map(listes.flatMap((l) => l ?? []).map((r) => [`${r.par} ${r.quand}`, r])).values()];

export type Envoyes<T extends Partage> = ReturnType<typeof lesEnvoyes<T>>;

export function lesEnvoyes<T extends Partage>(o: PourLesEnvois, sorte: Sorte<T>) {
  const { coeur, relais, moi } = o.ctx;
  const tous = (): T[] => sorte.dans(o.classe()) ?? [];
  const un = (id: string) => tous().find((x) => x.id === id);
  const ici = (): DansLaClasse => ({ coeur, code: o.classe().code, responsables: o.porte().responsables.map((r) => r.cle) });
  const attendre = (avec: Partial<ClasseGardee>) => {
    o.noter({ ...o.classe(), ...avec });
    o.aChange();
  };
  const garder = (liste: T[], avec: Partial<ClasseGardee> = {}) => {
    if (liste.length && !tous().length) sorte.premier?.();
    attendre({ ...avec, ...sorte.avec(liste) });
  };
  const changer = (id: string, change: (x: T) => T) => garder(changerLe(tous(), id, change));
  const dire = (liste: T[]) => direLesEnvois(o.ctx, o.classe(), sorte.nom, liste);
  /// Ceux qui doivent l'avoir : les apprenants d'aujourd'hui, ou ceux qu'on a choisis.
  const destinataires = (x: { pour?: string[] }): Apprenant[] => o.apprenants().filter((a) => !x.pour || x.pour.includes(a.cle));

  const recevoirDuFil = (texte: string): boolean => {
    const liste = ranger(ici(), sorte.lire, tous(), texte, true, sorte.meRegarde);
    if (typeof liste === 'boolean') return liste;
    garder(liste);
    return true;
  };
  /// Ce qu'un autre responsable en sait s'ajoute à ce qu'on sait, et ne retire rien.
  const recevoirDUnResponsable = (recus: EnvoiPartage[]) => {
    let liste = tous();
    for (const { texte, retrait, pour, relances, redemandes } of recus) {
      for (const t of retrait ? [texte, retrait] : [texte]) {
        const rangee = ranger(ici(), sorte.lire, liste, t, false);
        if (typeof rangee !== 'boolean') liste = rangee;
      }
      liste = changerLe(liste, idDe(texte), (x) => ({
        ...x,
        pour: x.pour && [...new Set([...x.pour, ...(pour ?? [])])],
        relances: unir(x.relances, relances),
        redemandes: unir(x.redemandes, redemandes),
      }));
    }
    garder(liste);
  };

  /// Un envoi ou son retrait part à ceux qui doivent l'avoir : sur le fil pour toute la classe, sinon
  /// dans la boîte de chacun, et les autres responsables l'apprennent à part.
  const diffuser = (x: T, texte: string) => {
    if (!x.pour) return publierSurLeFil(coeur, relais, o.classe().fil!, texte, x.arrivee);
    ecrireAChacun(x, texte);
    dire([x]);
  };
  const ecrireAChacun = (x: T, texte: string) => {
    if (sorte.lettre) for (const { boite } of destinataires(x)) envoyerPourUnMois(coeur, relais, boite, sorte.lettre(texte), x.arrivee);
  };

  const retraits = () => o.classe().retraitsEnAttente ?? [];
  const retirer = (id: string) => attendre({ retraitsEnAttente: [...retraits(), { id, part: Date.now() + ANNULER_MS }] });
  const annulerLeRetrait = (id: string) => attendre({ retraitsEnAttente: retraits().filter((r) => r.id !== id) });
  const retirerALHeure = () => {
    for (const { id, part } of retraits()) {
      const x = un(id);
      if (!x || Date.now() < part) continue;
      annulerLeRetrait(id);
      if (x.retrait) continue; // Un autre responsable l'a retiré entre-temps.
      const retrait = moi.retirer(o.classe().code, id, Date.now());
      changer(id, (y) => ({ ...y, retrait }));
      diffuser(un(id)!, retrait);
    }
  };

  // Un téléphone fermé plus d'un mois n'a pas vu passer un retrait. Pour toute la classe, il reste sur
  // le fil. Dans la boîte de quelques-uns, celui qui a retiré le redit.
  const surLeFil = (): SurLeFil[] =>
    tous()
      .filter((x) => !x.pour)
      .map(({ texte, retrait, arrivee, fichier }) => (retrait ? { texte: retrait, arrivee } : { texte, arrivee, fichier }));
  const redireLesRetraits = () => {
    for (const x of tous()) {
      if (!x.pour || !x.retrait) continue;
      const { par, quand } = coeur.lire_retrait(o.classe().code, x.retrait, ici().responsables);
      if (par !== moi.cle() || Date.now() - (x.redit ?? quand) < TROIS_SEMAINES_MS) continue;
      ecrireAChacun(x, x.retrait);
      changer(x.id, (y) => ({ ...y, redit: Date.now() }));
    }
  };

  return {
    tous,
    un,
    surLeFil,
    /// Une fois par jour : ce qui n'est pas sur le fil, et que les relais vont effacer.
    entretenir: async (): Promise<void> => redireLesRetraits(),
    garder,
    changer,
    attendre,
    dire,
    destinataires,
    recevoirDuFil,
    recevoirDUnResponsable,
    diffuser,
    retirer,
    /// Celui qui attend de partir pour cet envoi, le temps d'annuler.
    retrait: (id: string) => retraits().find((r) => r.id === id),
    annulerLeRetrait,
    retirerALHeure,
  };
}

/// Des envois et leurs réponses, tels que les montrent « Suivi » et la page de chacun.
export type Suivis<T extends Partage> = Envoyes<T> & Omit<ReturnType<typeof lesReponses<T>>, 'relancer'> & { relancer: (id: string, a?: string) => void };

const duJour = (x: Partage): RelanceDUnEnvoi[] => (x.relances ?? []).filter((r) => dateIso(r.quand) === dateIso(Date.now()));
/// La relance d'aujourd'hui qui est allée à cet apprenant : à lui seul, ou à tous ceux qui manquaient.
export const saRelance = (x: Partage, cle: string): Relance | undefined => duJour(x).filter((r) => !r.a || r.a === cle).at(-1);

/// Ce qu'on attend des apprenants pour une sorte d'envoi.
interface Attendu<T> {
  attendUneReponse: (x: T) => boolean;
  aRepondu: (x: T, cle: string) => boolean;
  /// Ce qui dit à chacun qu'un responsable le relance.
  relance: (x: T, quand: number) => (a: Apprenant) => Lettre;
}

/// Qui a répondu, qui manque, et relancer.
export function lesReponses<T extends Partage>(o: PourLesEnvois, envoyes: Envoyes<T>, attendu: Attendu<T>) {
  const { coeur, relais, moi } = o.ctx;
  const { tous, un, changer, dire, destinataires } = envoyes;
  const ontRepondu = (x: T) => destinataires(x).filter((a) => attendu.aRepondu(x, a.cle));
  const sansReponse = (x: T) => destinataires(x).filter((a) => !attendu.aRepondu(x, a.cle));
  const presse = (x: T, aujourdhui: string): boolean => {
    const depuis = joursEntre(dateIso(x.arrivee), aujourdhui);
    return depuis > 0 && (x.avant ? joursEntre(aujourdhui, x.avant) <= TROIS_JOURS : depuis >= TROIS_JOURS);
  };
  /// Ceux qu'on peut relancer : une fois par jour au plus, pour tous les responsables.
  const aRelancer = (x: T) => sansReponse(x).filter((a) => !saRelance(x, a.cle));

  return {
    ontRepondu,
    sansReponse,
    /// Ce qu'il faut relancer, le plus pressé d'abord.
    aSuivre: () => tous().filter((x) => attendu.attendUneReponse(x) && enCours(x) && presse(x, dateIso(Date.now())) && sansReponse(x).length).sort(parUrgence),
    aRelancer,
    /// Celle d'aujourd'hui, une fois que tous ceux qui manquent en ont eu une.
    relanceDuJour: (x: T): Relance | undefined => (aRelancer(x).length ? undefined : duJour(x).at(-1)),
    /// Redemande à ceux qui n'ont pas répondu, ou à un seul. L'envoi repart avec, et la trace reste : qui a
    /// relancé, et quand. Rend `false` quand il n'y a pas lieu.
    relancer: (id: string, seul?: string): boolean => {
      const x = un(id);
      const eux = !x || x.retrait ? [] : aRelancer(x).filter((a) => !seul || a.cle === seul);
      if (!x || !eux.length) return false;
      const quand = Date.now();
      const lettreA = attendu.relance(x, quand);
      for (const a of eux) envoyerPourUnMois(coeur, relais, a.boite, lettreA(a));
      changer(id, (y) => ({ ...y, relances: [...(y.relances ?? []), { par: moi.cle(), quand, a: seul }] }));
      dire([un(id)!]);
      return true;
    },
  };
}
