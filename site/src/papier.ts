// Le PDF d'un document signé, celui des feuilles de présence, et l'examen d'un PDF avant de l'envoyer.
// Ce qui écrit dans un PDF pèse plus que le cœur : il se charge la première fois qu'on en a besoin.

import type { Appareil } from './coeur';
import type { FeuilleEntiere } from './feuilles';
import { charger } from './pages';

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
  identite?: string;
  document: string;
  signature: string;
  recu?: string;
  contreseing?: string;
}

/// De combien de minutes l'heure de cet appareil avance sur le temps universel à cet instant, et le nom
/// de cette heure : les pages l'écrivent.
function fuseau(quand: number): [minutes: number, nom: string] {
  const date = new Date(quand);
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  const sonNom = () => new Intl.DateTimeFormat('fr-FR', { timeZoneName: 'long' }).formatToParts(date).find((p) => p.type === 'timeZoneName')?.value;
  return [-date.getTimezoneOffset(), timeZone === 'Europe/Paris' ? 'heure de Paris' : (sonNom() ?? 'heure de cet appareil')];
}

/// Le document signé : le PDF d'origine, sa page de signature et ses preuves.
export async function lePdfSigne(classe: { code: string; secrets: string }, p: Preuves, pdf: Uint8Array, moi: Appareil): Promise<Uint8Array> {
  const { DossierDeSignature } = await chargerPapier();
  const dossier = new DossierDeSignature(classe.code, classe.secrets, p.porte, p.acceptation, p.document, p.signature);
  try {
    if (p.identite) dossier.ajouter_l_identite(p.identite);
    if (p.recu) dossier.ajouter_le_recu(p.recu);
    if (p.contreseing) dossier.ajouter_le_contreseing(p.contreseing);
    return dossier.en_pdf(pdf, moi.secrets(), Date.now(), fuseau);
  } finally {
    dossier.free();
  }
}

/// Les feuilles d'une demi-journée, ou celles d'un mois avec leur récapitulatif. `justifiees` : les
/// absences justifiées, par la clé de chacun. `identites` : celles qu'on a vérifiées dans la classe.
export async function lesFeuillesEnPdf(
  classe: { code: string; secrets: string; porte: string; identites: string[] },
  feuilles: (FeuilleEntiere & { justifiees: string[] })[],
  moi: Appareil,
): Promise<Uint8Array> {
  const { DossierDeFeuilles } = await chargerPapier();
  const dossier = new DossierDeFeuilles(classe.code, classe.secrets);
  try {
    dossier.ajouter_les_identites(classe.porte, classe.identites);
    for (const f of feuilles) {
      dossier.ajouter(f.journal, f.empreinte, f.porte, f.justifiees);
      for (const p of f.preuves) dossier.ajouter_une_preuve(p.texte, p.quand);
    }
    return dossier.en_pdf(moi.secrets(), Date.now(), fuseau, (a: string, b: string) => a.localeCompare(b, 'fr'));
  } finally {
    dossier.free();
  }
}
