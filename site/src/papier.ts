// Le PDF d'un document signé, et l'examen d'un PDF avant de l'envoyer. Ce qui écrit dans un PDF pèse
// plus que le cœur : il se charge la première fois qu'on en a besoin.

import type { Appareil } from './coeur';
import { charger } from './pages';
import { heure } from './vue';

type Papier = typeof import('../dist/papier/opn_papier.js');

let papier: Promise<Papier> | undefined;
const chargerPapier = () =>
  (papier ??= charger<Papier>(async () => {
    const module: Papier = await import(new URL('papier/opn_papier.js', document.baseURI).href);
    await module.default();
    return module;
  }).catch(() => {
    papier = undefined;
    throw new Error('sans-reseau');
  }));

/// Le nombre de pages d'un PDF, et s'il a une case pour la signature de l'apprenant. L'erreur dit
/// pourquoi il ne peut pas se signer.
export async function examiner(pdf: Uint8Array): Promise<{ pages: number; avecCase: boolean }> {
  const { pages, cases_de_l_apprenant } = (await chargerPapier()).examiner(pdf);
  return { pages, avecCase: cases_de_l_apprenant > 0 };
}

export interface Preuves {
  porte: string;
  acceptation: string;
  document: string;
  signature: string;
  recu?: string;
  contreseing?: string;
}

/// « mardi 17 novembre 2026 à 9 h 14, heure de Paris »
function dateEtHeure(quand: number): string {
  const date = new Date(quand);
  const jour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  const nomDeLaZone = () => new Intl.DateTimeFormat('fr-FR', { timeZoneName: 'long' }).formatToParts(date).find((p) => p.type === 'timeZoneName')?.value;
  return `${jour} à ${heure(quand)}, ${timeZone === 'Europe/Paris' ? 'heure de Paris' : nomDeLaZone()}`;
}

/// Le document signé : le PDF d'origine, sa page de signature et ses preuves.
export async function lePdfSigne(classe: { code: string; secrets: string }, p: Preuves, pdf: Uint8Array, moi: Appareil): Promise<Uint8Array> {
  const { DossierDeSignature } = await chargerPapier();
  const dossier = new DossierDeSignature(classe.code, classe.secrets, p.porte, p.acceptation, p.document, p.signature);
  try {
    if (p.recu) dossier.ajouter_le_recu(p.recu);
    if (p.contreseing) dossier.ajouter_le_contreseing(p.contreseing);
    return dossier.en_pdf(pdf, moi.secrets(), Date.now(), dateEtHeure);
  } finally {
    dossier.free();
  }
}
