// Les identités vérifiées, chez les responsables. L'un d'eux vérifie, les autres et l'apprenant
// l'apprennent par une lettre : chacun en a besoin pour ses PDF.

import type { CoeurEntier } from './coeur';
import type { ContexteEntier } from './contexte';
import type { ClasseGardee, IdentiteGardee } from './etat';
import { IDENTITE_A_VERIFIER, garderLIdentite, lireIdentite, memeNom } from './identite';
import { envoyerPourUnMois } from './lettres';
import { direLesIdentites } from './partage';
import type { Apprenant } from './tuteurs';

const ANNULER_MS = 30_000;

export interface PourLesIdentites {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  apprenants: () => Apprenant[];
  /// Garde la classe sur cet appareil.
  noter: (c: ClasseGardee) => void;
}

export type Identites = ReturnType<typeof lesIdentites>;

export function lesIdentites(o: PourLesIdentites) {
  const { coeur, relais, moi } = o.ctx;
  const gardees = () => o.classe().identites ?? [];
  const enAttente = () => o.classe().identitesEnAttente ?? [];
  const demandees = () => o.porte().reglages.includes(IDENTITE_A_VERIFIER);
  /// Celle qui vaut pour le nom d'aujourd'hui, même si elle n'est pas encore partie.
  const de = (cle: string): IdentiteGardee | undefined => {
    const a = o.apprenants().find((x) => x.cle === cle);
    return a && [...enAttente(), ...gardees()].find((i) => i.cle === cle && memeNom(i, a));
  };
  /// Ceux qu'il reste à vérifier, par nom de famille. Personne, si le centre ne le demande pas.
  const aVerifier = (): Apprenant[] => (demandees() ? o.apprenants().filter((a) => !de(a.cle)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')) : []);

  /// Signe que la pièce d'identité de cette personne va avec le téléphone qui montre ce QR. Si ce QR
  /// a trop vieilli, le cœur refuse. La vérification part dans trente secondes, le temps d'annuler.
  const verifier = ({ cle, prenom, nom }: Apprenant, qr: string): void => {
    const { code } = o.classe();
    const texte = moi.verifier_identite(code, qr, prenom, nom, Date.now());
    const attente = { ...lireIdentite(coeur, code, texte, [moi.cle()])!, part: Date.now() + ANNULER_MS };
    o.noter({ ...o.classe(), identitesEnAttente: [...enAttente().filter((i) => i.cle !== cle), attente] });
  };
  const annuler = (cle: string) => o.noter({ ...o.classe(), identitesEnAttente: enAttente().filter((i) => i.cle !== cle) });

  const direALApprenant = ({ cle, texte }: IdentiteGardee) => {
    const boite = o.apprenants().find((a) => a.cle === cle)?.boite;
    if (boite) envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'identite', code: o.classe().code, identite: texte });
  };
  const envoyerALHeure = () => {
    const pretes = enAttente().filter((i) => i.part <= Date.now());
    if (!pretes.length) return;
    let identites = gardees();
    for (const { part: _, ...i } of pretes) identites = garderLIdentite(identites, i) ?? identites;
    o.noter({ ...o.classe(), identites, identitesEnAttente: enAttente().filter((i) => !pretes.includes(i)) });
    pretes.forEach(direALApprenant);
    direLesIdentites(o.ctx, o.classe(), pretes);
  };

  /// Celles qu'un autre responsable connaît s'ajoutent. La porte de sa lettre dit qui a pu les signer.
  const recevoir = (textes: string[], porte: string): void => {
    const { code } = o.classe();
    const responsables = coeur.lire_porte(code, porte).responsables.map((r) => r.cle);
    const avant = gardees();
    let identites = avant;
    for (const texte of textes) {
      if (avant.some((i) => i.texte === texte)) continue; // Les relais redonnent celles du mois à chaque ouverture.
      const i = lireIdentite(coeur, code, texte, responsables);
      identites = (i && garderLIdentite(identites, i)) ?? identites;
    }
    if (identites !== avant) o.noter({ ...o.classe(), identites });
  };

  return {
    demandees,
    de,
    aVerifier,
    verifier,
    annuler,
    recevoir,
    /// Quand elle part, ou rien si elle est partie.
    part: (cle: string): number | undefined => enAttente().find((i) => i.cle === cle)?.part,
    /// Son téléphone montre encore son QR : la lettre qui lui dit que c'est fait n'est pas arrivée.
    redire: (cle: string) => {
      const i = gardees().find((x) => x.cle === cle);
      if (i) direALApprenant(i);
    },
    /// À un nouvel adjoint, ou après une longue absence.
    direTout: () => direLesIdentites(o.ctx, o.classe(), gardees()),
    envoyerALHeure,
  };
}
