// Le fil où se parlent les appareils d'une même personne : seules ses clés l'ouvrent, et ce qui s'y trouve vient
// d'elle (docs/contrat.md, « Le fil de ses appareils »).

import type { Contexte } from './contexte';
import type { AutreAppareil, ClasseGardee } from './etat';
import { TRENTE_JOURS, UN_JOUR, secondes } from './lettres';

export type Mot =
  /// Ce qu'un appareil sait d'une classe : tout, ou ce que la personne vient d'y faire. Trop long pour un mot, il
  /// est dans des fichiers.
  | { t: 'classe'; code: string; entiere?: true; la?: Partial<ClasseGardee>; fichiers?: string[] }
  | { t: 'quittee'; code: string }
  /// Des classes à redire en entier : toutes, s'il ne dit pas lesquelles.
  | { t: 'redemande'; codes?: string[] }
  /// L'appareil qui tient la place, quand il change.
  | ({ t: 'principal' } & Omit<AutreAppareil, 'id' | 'retire'>)
  /// Un appareil qu'on retire, ou qui s'en va.
  | { t: 'retire'; appareil: string }
  | { t: 'parti' };
/// `de` : l'appareil qui le dit.
export type Recu = Mot & { v: 1; de: string; quand: number };

const etiquette = ({ coeur, moi }: Pick<Contexte, 'coeur' | 'moi'>): string => coeur.etiquette_du_fil(moi.fil());

/// Un mot, prêt pour les relais. Ce qui s'efface d'un appareil l'y attend un an : un ordinateur reste parfois
/// éteint tout un été.
export function unMot(ctx: Pick<Contexte, 'coeur' | 'moi'>, de: string, mot: Mot): string {
  const { coeur, moi } = ctx;
  const texte = JSON.stringify({ v: 1, de, quand: Date.now(), ...mot } satisfies Recu);
  const maintenant = secondes();
  const jusqua = maintenant + (mot.t === 'retire' || mot.t === 'quittee' ? 366 * UN_JOUR : TRENTE_JOURS);
  return coeur.evenement_nostr(etiquette(ctx), jusqua, coeur.chiffrer_pour_le_fil(moi.fil(), texte), maintenant);
}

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
