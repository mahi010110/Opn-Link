// Le fil où se parlent les appareils d'une même personne : seules ses clés l'ouvrent, et ce qui s'y trouve vient
// d'elle (docs/contrat.md, « Le fil de ses appareils »).

import type { Contexte } from './contexte';
import { type AutreAppareil, type ClasseGardee, lire, mesAppareils } from './etat';
import { TRENTE_JOURS, UN_JOUR, secondes } from './lettres';

export type Mot =
  /// Ce qu'un appareil sait d'une classe : tout, ou ce que la personne vient d'y faire. Trop long pour un mot, il
  /// est dans des fichiers. `paquets` : les noms de ceux qui suivent. `incomplete` : il en a perdu, lui aussi.
  | { t: 'classe'; code: string; entiere?: true; incomplete?: true; la?: Partial<ClasseGardee>; fichiers?: string[]; paquets?: string[] }
  /// Ce qu'un responsable garde de la classe à part d'elle (paquets.ts).
  | { t: 'paquet'; code: string; nom: string; fichiers: string[] }
  | { t: 'quittee'; code: string }
  /// Des classes à redire en entier : toutes, s'il ne dit pas lesquelles. Leurs paquets, depuis cette heure.
  | { t: 'redemande'; codes?: string[]; depuis?: number }
  /// Ce que les relais n'ont plus : des paquets, ou des fichiers, chacun par son texte.
  | { t: 'manque'; paquets?: [code: string, nom: string][]; fichiers?: string[] }
  /// Les feuilles d'un PDF enregistré : leur demi-journée, qui a tenu l'appel, et la longueur de leur journal.
  | { t: 'exportees'; code: string; feuilles: string[] }
  /// Cet appareil répond au responsable de cette clé, qui a redemandé à cette heure ce qui lui manque.
  | { t: 'rendu'; code: string; a: string; demande: number }
  /// L'appareil qui tient la place, quand il change.
  | ({ t: 'principal' } & Omit<AutreAppareil, 'id' | 'retire'>)
  /// Un appareil qu'on retire, ou qui s'en va.
  | { t: 'retire'; appareil: string }
  | { t: 'parti' }
  /// L'appel d'une classe, tel que l'a l'appareil qui parle : il vient de s'ouvrir, de se clore ou de se rouvrir.
  | { t: 'appel'; code: string; journal: string; secret?: string }
  /// Ce qui vient d'y être noté : des lignes du journal de l'appel lancé à cette heure.
  | { t: 'lignes'; code: string; lance: number; lignes: string[] }
  /// Cet appareil montre à la salle le QR de l'appel lancé à cette heure. Sans heure, il ne montre plus rien.
  | { t: 'montre'; code: string; lance?: number }
  /// « Montrer à la salle », touché sur un téléphone : c'est à l'ordinateur de le faire.
  | { t: 'montrer'; code: string; quoi: 'rejoindre' | 'document' | 'demande' | 'rien'; id?: string };
export type DUnAppel = Extract<Mot, { t: 'appel' | 'lignes' }>;
/// `de` : l'appareil qui le dit.
export type Recu = Mot & { v: 1; de: string; quand: number };
/// Ce qui ne vaut que pendant qu'on fait cours. Il n'attend pas son tour, et se relit sans dommage.
export type DuCours = Extract<Recu, { t: 'appel' | 'lignes' | 'montre' | 'montrer' }>;
export type DeLaSalle = Extract<DuCours, { t: 'montre' | 'montrer' }>;
export const estDuCours = (mot: Recu): mot is DuCours => ['appel', 'lignes', 'montre', 'montrer'].includes(mot.t);

const etiquette = ({ coeur, moi }: Pick<Contexte, 'coeur' | 'moi'>): string => coeur.etiquette_du_fil(moi.fil());

// Ce qui s'efface d'un appareil l'attend un an sur les relais : un ordinateur reste parfois éteint tout un été. Un
// appel ne sert que le jour même, et sa feuille part à part (feuilles-closes.ts).
const JOURS: Partial<Record<Mot['t'], number>> = { retire: 366, quittee: 366, appel: 2, lignes: 2, montre: 1, montrer: 1 };
// Les autres appareils lisent ces mots dans l'ordre de leur heure : deux mots du même instant n'ont pas la même.
let dernier = 0;
/// Un mot, prêt pour les relais.
export function unMot(ctx: Pick<Contexte, 'coeur' | 'moi'>, de: string, mot: Mot): string {
  const { coeur, moi } = ctx;
  dernier = Math.max(Date.now(), dernier + 1);
  const texte = JSON.stringify({ v: 1, de, quand: dernier, ...mot } satisfies Recu);
  const maintenant = secondes();
  const { [mot.t]: jours } = JOURS;
  const jusqua = maintenant + (jours ? jours * UN_JOUR : TRENTE_JOURS);
  return coeur.evenement_nostr(etiquette(ctx), jusqua, coeur.chiffrer_pour_le_fil(moi.fil(), texte), maintenant);
}
/// Le dit aux autres appareils de la personne, si elle en a.
export function direAuxMiens(ctx: Pick<Contexte, 'coeur' | 'moi' | 'relais'>, mot: Mot): void {
  const miens = mesAppareils();
  if (miens?.autres.length) ctx.relais.publier(unMot(ctx, miens.moi, mot));
}

/// Où cet appareil note ce qu'il a lu et dit sur le fil (mes-appareils.ts).
export const CONNU = 'entre-appareils';
/// Les paquets annoncés par un autre appareil et pas encore là, par classe et par nom, et quand cet appareil les a
/// demandés pour la dernière fois.
export type Attendus = Record<string, Record<string, number>>;
export const paquetsAttendus = (code: string): string[] => Object.keys(lire<{ aRecevoir?: Attendus }>(CONNU)?.aRecevoir?.[code] ?? {});

export const MON_FIL = 'mes-appareils';
/// Tout ce que gardent les relais, puis ce qui arrive.
export function ecouterMonFil(ctx: Contexte, rappel: (mot: Recu, id: string) => void): void {
  const { coeur, relais, moi } = ctx;
  relais.ecouter(MON_FIL, { kinds: [8571], '#x': [etiquette(ctx)] }, (e) => {
    let mot: Recu;
    try {
      mot = JSON.parse(coeur.dechiffrer_du_fil(moi.fil(), e.content));
    } catch {
      return; // Ce qui ne s'ouvre pas n'est pas de ce fil.
    }
    if (mot?.v === 1) rappel(mot, e.id.slice(0, 12));
  });
}
