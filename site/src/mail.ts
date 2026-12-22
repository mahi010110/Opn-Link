// Les mails que l'app prépare. Ils s'ouvrent dans la messagerie de la personne : Opn-Link n'envoie
// rien lui-même, et ne sait pas s'ils sont partis.

import { lAbsence } from './absences';
import type { Creneau } from './creneaux';

export interface Mail {
  a: string;
  objet: string;
  corps?: string;
}

/// Celui qui signe le mail : son nom, et celui du centre.
export interface Expediteur {
  nom: string;
  centre: string;
}

/// Une adresse complète, telle qu'une messagerie l'accepte.
export const adresseComplete = (t: string): boolean => /^[^\s\p{C}@<>()[\]\\,;:"]+@[^\s\p{C}@<>()[\]\\,;:"]+\.[^\s\p{C}@<>()[\]\\,;:".]{2,}$/u.test(t);

export const lienDuMail = ({ a, objet, corps }: Mail): string =>
  `mailto:${a.split('@').map(encodeURIComponent).join('@')}?subject=${encodeURIComponent(objet)}${corps ? `&body=${encodeURIComponent(corps.replace(/\n/g, '\r\n'))}` : ''}`;

export function ouvrirLeMail(mail: Mail): void {
  const lien = document.createElement('a');
  lien.href = lienDuMail(mail);
  lien.click();
}

/// Le mail entier, à coller dans une messagerie que le lien n'ouvre pas.
export const enTexte = ({ a, objet, corps }: Mail): string => [a, objet, corps].join('\n\n');

/// « de Karim », « d’Inès ». Devant un h, « de » se dit toujours.
export const de = (nom: string): string => (/^([aeiouœæ]|y[^aeiou])/i.test(nom.normalize('NFD')) ? `d’${nom}` : `de ${nom}`);

const signature = ({ nom, centre }: Expediteur) => `${nom}\n${centre}`;

export const invitation = (a: string, qui: string, classe: string, lien: string, par: Expediteur): Mail => ({
  a,
  objet: `${qui} : ses présences et ses absences`,
  corps: `Bonjour,

Les présences et les absences ${de(qui)} (${classe}, ${par.centre}), toujours à jour :
${lien}

Ce lien s’ouvre sans compte ni application.

${signature(par)}`,
});

/// Prévient l'entreprise d'une absence : la date, justifiée ou non, jamais le motif.
export const absence = (a: string, qui: string, c: Creneau, justifiee: boolean, lien: string, par: Expediteur): Mail => {
  const [jour, demi] = lAbsence(c.date, c.demi).split(', ');
  return {
    a,
    objet: `${qui} : absence ${jour}, ${demi}`,
    corps: `Bonjour,

${qui} n’était pas en cours le ${jour}, ${demi === 'matin' ? 'le matin' : 'l’après-midi'}. L’absence ${justifiee ? 'est justifiée' : 'n’est pas encore justifiée'}.

Ses présences, toujours à jour :
${lien}

${signature(par)}`,
  };
};
