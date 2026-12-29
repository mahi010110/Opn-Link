// Une classe en parts : ce qu'une personne y a fait, que ses autres appareils n'apprennent que d'elle, ou la classe
// entière, en morceaux qui tiennent chacun dans un fichier (mes-appareils.ts).

import type { ClasseGardee } from './etat';
import { DANS_UN_FICHIER } from './paquets';

export const octetsDe = (texte: string): number => new TextEncoder().encode(texte).length;
const fin = (texte: string): string => texte.slice(-10);

export type Part = Partial<ClasseGardee>;
// Le fichier joint à ce qu'elle a fait part de cet appareil, parfois longtemps après. Ses autres appareils l'apprennent
// aussi : ils ne le renvoient pas, et ne le disent plus « en cours d'envoi ».
const siParti = (quand?: number): string => (quand ? 'p' : '');

/// Ce qu'une personne a fait dans une classe et que ses autres appareils n'apprennent que d'elle : une marque
/// courte, et la part de la classe qui le dit. Un responsable écrit le reste à tous les responsables, lui compris.
export function sesGestes(c: Part, role = c.role): [marque: string, la: Part][] {
  const lus = (c.messages ?? []).filter((m) => !m.nouveau).map((m): [string, Part] => [`m${m.quand}${fin(m.de)}`, { messages: [m] }]);
  if (role !== 'apprenant') {
    const invitations = (c.invitations ?? []).map((i): [string, Part] => [`i${fin(i.jeton)}`, { invitations: [i] }]);
    const eteint = c.questionnaireEteint;
    return [...lus, ...invitations, ...(eteint ? [[`q${fin(eteint)}`, { questionnaireEteint: eteint }] as [string, Part]] : [])];
  }
  return [
    ...lus,
    ...(c.nom ? [[`n${fin(c.nom)}`, { nom: c.nom }] as [string, Part]] : []),
    ...(c.presences ?? []).map((p): [string, Part] => [`p${fin(p.presence)}`, { presences: [p] }]),
    ...(c.justifications ?? []).map((j): [string, Part] => [`j${j.quand}${siParti(j.parti)}`, { justifications: [j] }]),
    ...(c.documents ?? []).flatMap((d): [string, Part][] => [
      ...(d.lu ? [[`l${fin(d.id)}`, { documents: [d] }] as [string, Part]] : []),
      ...(d.signature ? [[`s${fin(d.signature.texte)}`, { documents: [d] }] as [string, Part]] : []),
    ]),
    ...(c.demandesSuivies ?? []).flatMap((d): [string, Part][] => (d.reponse ? [[`r${fin(d.reponse.texte)}${siParti(d.reponse.publie)}`, { demandesSuivies: [d] }]] : [])),
    ...(c.maRecherche?.points ?? []).map((p): [string, Part] => [`t${fin(p.texte)}${siParti(p.publie)}`, { maRecherche: { points: [p] } }]),
  ];
}
/// Plusieurs parts en une. La même chose, deux fois, n'y est qu'une.
export function ensemble(parts: Part[]): Part {
  const la: Record<string, unknown> = {};
  const points = parts.flatMap((p) => p.maRecherche?.points ?? []);
  for (const part of parts) for (const [champ, x] of Object.entries(part)) la[champ] = Array.isArray(x) ? [...new Set([...((la[champ] as unknown[]) ?? []), ...x])] : x;
  return points.length ? { ...la, maRecherche: { points } } : la;
}

/// De quoi ouvrir une classe, et rien d'autre.
export const socle = ({ code, secrets, role, porte, passations, fil, acceptation, demande }: ClasseGardee): ClasseGardee => ({ code, secrets, role, porte, passations, fil, acceptation, demande });
/// Une classe trop longue pour un fichier, en plusieurs parts. Chacune dit de quoi l'ouvrir : elles arrivent dans
/// n'importe quel ordre.
export function enParts(la: Part): Part[] {
  if (!la.porte || octetsDe(JSON.stringify(la)) <= DANS_UN_FICHIER) return [la];
  const base = socle(la as ClasseGardee);
  const debut = octetsDe(JSON.stringify(base));
  const parts: Record<string, unknown>[] = [];
  let poids = Infinity;
  const ajouter = (champ: string, x: unknown, enListe: boolean) => {
    const sien = octetsDe(JSON.stringify(x));
    if (poids + sien > DANS_UN_FICHIER) {
      parts.push({ ...base });
      poids = debut;
    }
    const part = parts[parts.length - 1];
    if (enListe) ((part[champ] ??= []) as unknown[]).push(x);
    else part[champ] = x;
    poids += sien;
  };
  for (const [champ, x] of Object.entries(la)) {
    if (champ in base) continue;
    if (Array.isArray(x)) for (const un of x) ajouter(champ, un, true);
    else ajouter(champ, x, false);
  }
  return parts as Part[];
}
