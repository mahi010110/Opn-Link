// Où en est chacun : sa recherche, ses absences, et ce qu'il lui reste à signer ou à envoyer. Ce que dit
// le tableau des responsables, et son export en tableur.

import type { DemandesEnvoyees } from './demandes-envoyees';
import { enCours, parUrgence } from './documents';
import type { DocumentsEnvoyes } from './documents-envoyes';
import type { PointGarde } from './etat';
import type { Partage, Suivis } from './envoyes';
import { enregistrer } from './enregistrer';
import { parNom } from './page-suivie';
import { enCourts, lireLaQuestion } from './point';
import type { Etat, Recherches, SaRecherche } from './recherches';
import { type CeQueSaitLeTelephone, toutesLesAbsences } from './semaine';
import type { Apprenant } from './tuteurs';
import { dateIso } from './vue';

export interface PourLeTableau {
  recherches: Recherches;
  documents: DocumentsEnvoyes;
  demandes: DemandesEnvoyees;
  apprenants: () => Apprenant[];
  /// Ses présences des huit dernières semaines.
  sait: (cle: string) => CeQueSaitLeTelephone;
}

export interface LigneDuTableau {
  a: Apprenant;
  /// Rien quand la classe n'est pas suivie, ou pas encore.
  recherche?: SaRecherche;
  /// Les documents et les demandes qu'il doit encore, le plus pressé d'abord.
  aRendre: Partage[];
}

export const ETATS: Record<Etat, string> = { muet: 'sans nouvelles', bloque: 'bloque', attendu: 'pas encore répondu', avance: 'ça avance', trouve: 'trouvé' };
/// Ceux qui ont besoin d'un responsable en haut.
export const DU_PLUS_PRESSE: Etat[] = ['muet', 'bloque', 'attendu', 'avance', 'trouve'];

export const semaines = (n: number): string => `depuis ${n} semaine${n > 1 ? 's' : ''}`;

export function lignesDuTableau({ recherches, documents, demandes, apprenants }: PourLeTableau): LigneDuTableau[] {
  const dus = new Map<string, Partage[]>();
  const compter = <T extends Partage>(suivis: Suivis<T>, liste: T[]) => {
    for (const x of liste) if (enCours(x)) for (const { cle } of suivis.sansReponse(x)) dus.set(cle, [...(dus.get(cle) ?? []), x]);
  };
  compter(documents, documents.enVigueur().filter((d) => d.aSigner));
  compter(demandes, demandes.enVigueur());
  const presse = ({ recherche, aRendre }: LigneDuTableau) => (recherche ? DU_PLUS_PRESSE.indexOf(recherche.etat) : aRendre.length ? 0 : 1);
  return apprenants()
    .map((a): LigneDuTableau => ({ a, recherche: recherches.ouEnEst(a), aRendre: (dus.get(a.cle) ?? []).sort(parUrgence) }))
    .sort((x, y) => presse(x) - presse(y) || (y.recherche?.semaines ?? 0) - (x.recherche?.semaines ?? 0) || parNom(x.a, y.a));
}

/// Les nombres d'un point, dans l'ordre du questionnaire : « cand. · rép. · entr. », puis « 4 · 1 · 0 ».
export function lesNombres(questions: string[]): { titre: string; de: (point: PointGarde) => string } {
  const quiComptent = questions.filter((q) => lireLaQuestion(q).nombre);
  return {
    titre: enCourts(quiComptent.map((q) => lireLaQuestion(q).libelle)).join(' · '),
    de: ({ questions: posees, reponses }) => quiComptent.map((q) => reponses[posees.indexOf(q)] ?? '–').join(' · '),
  };
}

/// Ses absences des huit dernières semaines, et combien il en a justifié.
export function sesAbsences(sait: CeQueSaitLeTelephone): { toutes: number; justifiees: number } {
  const toutes = toutesLesAbsences(sait, true).length;
  return { toutes, justifiees: toutes - toutesLesAbsences(sait).length };
}

/// « 5 ont trouvé, 2 sont sans nouvelles » : la réponse du tableau, en une phrase.
export function laReponse(lignes: LigneDuTableau[]): string {
  const plusieurs = (n: number, un: string, tous: string) => (n ? `${n} ${n > 1 ? tous : un}` : '');
  if (lignes.some((l) => l.recherche)) {
    const n = (etat: Etat) => lignes.filter((l) => l.recherche?.etat === etat).length;
    const dits = [plusieurs(n('trouve'), 'a trouvé', 'ont trouvé'), plusieurs(n('muet'), 'est sans nouvelles', 'sont sans nouvelles'), plusieurs(n('bloque'), 'bloque', 'bloquent')].filter(Boolean);
    if (dits.length) return dits.slice(0, 2).join(', ');
    const repondu = lignes.length - n('attendu');
    return repondu < lignes.length ? `${repondu} sur ${lignes.length} ${repondu > 1 ? 'ont' : 'a'} répondu` : 'Ça avance pour tout le monde';
  }
  return plusieurs(lignes.filter((l) => l.aRendre.length).length, 'doit encore rendre quelque chose', 'doivent encore rendre quelque chose') || 'Tout est rendu';
}

// Un tableur lirait une formule dans ce qu'un apprenant a tapé.
const FORMULE = /^[=+\-@\t\r]/;
const cellule = (x: string | number): string => {
  const texte = FORMULE.test(`${x}`) ? `'${x}` : `${x}`;
  return /[";\r\n]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
};
/// Un fichier qu'Excel et LibreOffice ouvrent en français : des points-virgules, et la marque de l'UTF-8.
export const enCsv = (lignes: (string | number)[][]): Uint8Array => new TextEncoder().encode(`\ufeff${lignes.map((l) => l.map(cellule).join(';')).join('\r\n')}\r\n`);

export function exporterEnTableur(o: PourLeTableau, classe: string): void {
  const questions = o.recherches.questionnaire()?.questions;
  const lePoint = ({ recherche }: LigneDuTableau): (string | number)[] => {
    const { etat, point, semaines: n } = recherche ?? {};
    const dit = etat ? `${ETATS[etat]}${n ? ` ${semaines(n)}` : ''}` : '';
    return [dit, point ? new Intl.DateTimeFormat('fr-FR').format(point.quand) : '', ...questions!.map((q) => point?.reponses[point.questions.indexOf(q)] ?? '')];
  };
  const titres = ['Nom', 'Prénom', ...(questions ? ['Recherche', 'Dernière réponse', ...questions.map((q) => lireLaQuestion(q).libelle)] : []), 'Absences, 8 semaines', 'Dont justifiées', 'À rendre', 'Lesquels'];
  const rang = (l: LigneDuTableau) => {
    const { toutes, justifiees } = sesAbsences(o.sait(l.a.cle));
    return [l.a.nom, l.a.prenom, ...(questions ? lePoint(l) : []), toutes, justifiees, l.aRendre.length, l.aRendre.map((x) => x.titre).join(', ')];
  };
  const rangs = lignesDuTableau(o).sort((x, y) => parNom(x.a, y.a)).map(rang);
  enregistrer(enCsv([titres, ...rangs]), 'text/csv', `${classe}, suivi, ${dateIso(Date.now())}.csv`);
}
