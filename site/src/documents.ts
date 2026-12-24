// Ce que les responsables envoient à la classe, ou à quelques apprenants : des documents, des demandes
// et des supports. Rien ne change plus une fois envoyé : pour corriger, un responsable retire, et
// envoie de nouveau.

import type { Coeur } from './coeur';
import { enJour, estArrive } from './creneaux';
import type { DemandeGardee, DocumentGarde, Relance, SupportGarde } from './etat';
import { TROIS_SEMAINES_MS } from './lettres';
import { dateIso, jour, poids } from './vue';

/// Ce que chaque appareil garde d'un envoi, quelle que soit sa sorte.
export interface Envoye {
  id: string;
  par: string;
  quand: number;
  arrivee: number;
  avant?: string;
  titre: string;
  texte: string;
  retrait?: string;
  pour?: string[];
}

export const estUnEnvoi = (texte: string): boolean => /^opn-link·(document|demande|support|retrait)·/.test(texte);

/// Un document, son retrait, ses signatures, leurs reçus et leurs contreseings portent son
/// identifiant en troisième ligne. Une demande et un support aussi.
export const idDe = (texte: string): string => texte.split('\n')[2];

export const changerLe = <T extends { id: string }>(liste: T[], id: string, change: (x: T) => T): T[] => liste.map((x) => (x.id === id ? change(x) : x));

/// De quoi juger un texte signé : la classe, et les clés de ses responsables.
export interface DansLaClasse {
  coeur: Coeur;
  code: string;
  responsables: string[];
}

export function lireUnDocument({ coeur, code, responsables }: DansLaClasse, texte: string): DocumentGarde {
  const { id, envoi, par, quand, arrivee, pour_la_classe, a_signer, pour_le_centre, avant, titre, fichier } = coeur.lire_document(code, texte, responsables);
  return { id, envoi, par, quand, arrivee, aSigner: a_signer, pourLeCentre: pour_le_centre || undefined, avant, titre, fichier, texte, pour: pour_la_classe ? undefined : [] };
}
export function lireUneDemande({ coeur, code, responsables }: DansLaClasse, texte: string): DemandeGardee {
  const { id, par, quand, arrivee, pour_la_classe, avant, titre, texte: precision } = coeur.lire_demande_suivie(code, texte, responsables);
  return { id, par, quand, arrivee, avant, titre, precision, texte, pour: pour_la_classe ? undefined : [] };
}
export function lireUnSupport({ coeur, code, responsables }: DansLaClasse, texte: string): SupportGarde {
  const { id, par, quand, arrivee, pour_la_classe, titre, fichier, lien } = coeur.lire_support(code, texte, responsables);
  return { id, par, quand, arrivee, titre, fichier, lien, texte, pour: pour_la_classe ? undefined : [] };
}

/// Range un envoi ou un retrait qui arrive, du fil de la classe ou d'une lettre. Rend la liste à
/// jour, `true` si elle ne change pas, ou `false` si on ne peut pas encore en juger : c'est une autre
/// sorte d'envoi, on ne connaît pas son auteur, ou pas ce qu'il retire. Un envoi qui ne regarde pas
/// cet appareil ne s'y garde pas.
export function ranger<T extends Envoye>(ici: DansLaClasse, lire: (ici: DansLaClasse, texte: string) => T, liste: T[], texte: string, duFil: boolean, meRegarde: (x: T) => boolean = () => true): T[] | boolean {
  try {
    if (/^opn-link·retrait·/.test(texte)) {
      const { retire } = ici.coeur.lire_retrait(ici.code, texte, ici.responsables);
      const vise = liste.find((x) => x.id === retire);
      if (!vise || vise.retrait) return !!vise;
      return changerLe(liste, retire, (x) => ({ ...x, retrait: texte }));
    }
    const lu = lire(ici, texte);
    // Toute la classe a la clé du fil : un envoi personnel qu'on y trouve y a été mis par un autre.
    if ((duFil && lu.pour) || liste.some((x) => x.id === lu.id)) return true;
    return !meRegarde(lu) || [...liste, lu];
  } catch {
    return false;
  }
}

/// Ce responsable suit-il ce document ? Il en reçoit alors les signatures. Réservé au centre, un
/// document ne regarde que lui.
export const leSuit = (r: { role: string }, d: { pourLeCentre?: boolean }): boolean => !d.pourLeCentre || r.role === 'centre';

/// Celui qui entre dans la classe après le dernier jour n'est pas en retard.
export const depuisSonEntree = <T extends { avant?: string }>(liste: T[], entree: string): T[] => liste.map((x) => (x.avant && x.avant < entree ? { ...x, avant: undefined } : x));

/// Les responsables à qui l'apprenant doit renvoyer un texte signé : ils n'ont pas rendu de reçu, et
/// il ne leur est pas parti depuis qu'un responsable le redemande, ou depuis trois semaines, avant que
/// les relais l'effacent.
export function sansRecu<R extends { cle: string }>(responsables: R[], { parties, recues }: { parties: Record<string, number>; recues?: Record<string, number> }, relance?: Relance): R[] {
  const limite = Math.max(Date.now() - TROIS_SEMAINES_MS, relance?.quand ?? 0);
  return responsables.filter((r) => !recues?.[r.cle] && (parties[r.cle] ?? 0) < limite);
}

/// Il est arrivé, et personne ne l'a retiré.
export const enCours = (x: { arrivee: number; retrait?: string }, maintenant = Date.now()): boolean => !x.retrait && estArrive(x, maintenant);

/// Le plus pressé d'abord : ce qui est en retard, le dernier jour le plus proche, puis ce qui n'a pas
/// de date.
export const parUrgence = (a: Envoye, b: Envoye): number => (a.avant ?? '9').localeCompare(b.avant ?? '9') || a.arrivee - b.arrivee || a.quand - b.quand;

/// Le dernier envoi d'abord, et ses documents dans l'ordre choisi.
export const parEnvoi = (a: DocumentGarde, b: DocumentGarde): number => (a.envoi === b.envoi ? a.quand - b.quand : b.quand - a.quand);

/// Le dernier jour compte encore.
export const enRetard = (x: { avant?: string }, maintenant = Date.now()): boolean => !!x.avant && x.avant < dateIso(maintenant);
/// Celui qui est entré dans la classe après le dernier jour n'est pas en retard.
export const estEnRetard = (x: { avant?: string }, a: { entree: string }): boolean => enRetard(x) && a.entree <= x.avant!;

/// « avant ven. 20 nov. », ou rien.
export const avantLe = (x: { avant?: string }): string => (x.avant ? `avant ${jour(enJour(x.avant).getTime())}` : '');

/// Ce que dit le texte d'un fichier : son nom, son type, sa taille, et de quoi le retrouver.
export interface Fichier {
  texte: string;
  nom: string;
  sorte: string;
  taille: number;
  empreinte: string;
  etiquette: string;
}
export const lireLeTexte = (coeur: Coeur, texte: string): Fichier => {
  const { nom, sorte, taille, empreinte, etiquette } = coeur.lire_fichier(texte);
  return { texte, nom, sorte, taille, empreinte, etiquette };
};
/// L'app montre les PDF et les photos. Un autre fichier s'enregistre, et s'ouvre ailleurs.
export const seLitIci = (sorte: string): boolean => sorte === 'application/pdf' || sorte.startsWith('image/');
/// « docx », ou rien si le nom n'en dit pas.
export const extensionDe = (nom: string): string => /\.([^.\s]{1,10})$/.exec(nom)?.[1].toLowerCase() ?? '';
/// « PDF · 96 Ko », ou « DOCX · 48 Ko »
export const sorteEtPoids = ({ nom, sorte, taille }: { nom: string; sorte: string; taille: number }): string =>
  `${sorte === 'application/pdf' ? 'PDF' : seLitIci(sorte) ? 'image' : extensionDe(nom).toUpperCase() || 'fichier'} · ${poids(taille)}`;
/// L'icône d'un fichier. Celui qu'on refuse a parfois un autre type.
export const iconeDe = (sorte: string): string => (sorte === 'application/pdf' ? 'file-text' : sorte.startsWith('image/') ? 'image' : 'file');

/// Le fichier d'un document retiré ne sert plus, sauf à ceux qui l'ont signé : c'est leur preuve.
export const garde = (d: DocumentGarde): boolean => !d.retrait || !!d.signature || Object.keys(d.signatures ?? {}).length > 0;

/// Sans réseau, le site ouvre les documents de cet appareil : sa réserve garde de quoi les lire dès
/// qu'il y en a un (sw.js).
export const garderDeQuoiLire = (): void => void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage('documents'));

/// Note les supports dont le fichier est sur cet appareil. Rend la liste à jour, ou rien si elle ne
/// change pas.
export function noterCeuxQuiSontLa(coeur: Coeur, supports: SupportGarde[], la: (fichier: string) => boolean): SupportGarde[] | undefined {
  const ici = (s: SupportGarde) => (s.fichier && la(s.fichier)) || undefined;
  const changent = supports.filter((s) => s.arrive !== ici(s));
  if (!changent.length) return undefined;
  if (changent.some((s) => ici(s) && coeur.lire_fichier(s.fichier!).sorte === 'application/pdf')) garderDeQuoiLire();
  return supports.map((s) => ({ ...s, arrive: ici(s) }));
}
