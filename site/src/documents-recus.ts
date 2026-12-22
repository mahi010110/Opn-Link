// Les documents, sur le téléphone de l'apprenant : ceux qu'il doit signer, ceux qu'il garde, et la
// preuve de ses signatures. En ouvrir un ne dit rien à personne (règle 3).

import type { Coeur } from './coeur';
import type { Contexte } from './contexte';
import type { Trace } from './dessin';
import { changerLe, enCours, garde, garderDeQuoiLire, idDe, leSuit, parEnvoi, parUrgence, ranger } from './documents';
import type { ClasseGardee, DocumentGarde, SignatureGardee } from './etat';
import { type Lettre, boiteLue, envoyerPourUnMois } from './lettres';

// Les relais gardent une signature trente jours.
const TROIS_SEMAINES_MS = 21 * 86_400_000;

export interface PourLesDocumentsRecus {
  ctx: Contexte;
  classe: () => ClasseGardee;
  porte: () => ReturnType<Coeur['lire_porte']>;
  /// Le jour où l'apprenant est entré dans la classe.
  entree: () => string;
  /// Les garde sur ce téléphone, et redessine ce qui les montre.
  garder: (documents: DocumentGarde[]) => void;
}

export type DocumentsRecus = ReturnType<typeof lesDocumentsRecus>;

type Recue<T extends Lettre['t']> = Extract<Lettre, { t: T }>;

export function lesDocumentsRecus(o: PourLesDocumentsRecus) {
  const { coeur, relais, moi } = o.ctx;
  const tous = (): DocumentGarde[] => o.classe().documents ?? [];
  const un = (id: string) => tous().find((d) => d.id === id);
  const responsables = () => o.porte().responsables.map((r) => r.cle);
  const garder = (documents: DocumentGarde[]) => {
    if (documents.length && !tous().length) garderDeQuoiLire();
    o.garder(documents);
  };
  const changer = (id: string, change: (d: DocumentGarde) => DocumentGarde) => garder(changerLe(tous(), id, change));
  const noterLaSignature = (id: string, change: (s: SignatureGardee) => Partial<SignatureGardee>) =>
    changer(id, (d) => ({ ...d, signature: { ...d.signature!, ...change(d.signature!) } }));

  const recevoir = (texte: string, duFil: boolean): boolean => {
    const documents = ranger(coeur, o.classe().code, tous(), texte, responsables(), duFil);
    if (typeof documents === 'boolean') return documents;
    // Celui qui entre dans la classe après le dernier jour n'est pas en retard.
    const entree = o.entree();
    garder(documents.map((d) => (d.avant && d.avant < entree ? { ...d, avant: undefined } : d)));
    return true;
  };
  /// Un responsable redemande un document. Il est dans la lettre : ce téléphone l'a peut-être manqué.
  const recevoirUneRelance = ({ document, lettre }: Recue<'relance'>): boolean => {
    if (!recevoir(document, false)) return false;
    try {
      const { de, quand, contenu } = coeur.lire_entre_responsables(o.classe().code, lettre, responsables());
      const { t, document: id } = JSON.parse(contenu);
      const d = un(id);
      if (t !== 'relance' || !d || quand <= (d.relance?.quand ?? 0)) return true;
      changer(id, (x) => ({ ...x, relance: { par: de, quand } }));
      aRenvoyer = true;
      return true;
    } catch {
      return false; // Une relance qu'un responsable n'a pas signée ne compte pas.
    }
  };

  // Une signature part à chaque responsable qui suit le document. Elle repart à celui qui n'a pas
  // rendu de reçu : trois semaines après, avant que les relais l'effacent, ou quand un responsable la
  // redemande.
  const envoyerLesSignatures = () => {
    const quand = Date.now();
    for (const d of tous()) {
      if (!d.signature) continue;
      const { texte, parties, recues } = d.signature;
      const limite = Math.max(quand - TROIS_SEMAINES_MS, d.relance?.quand ?? 0);
      const attendent = o.porte().responsables.filter((r) => leSuit(r, d) && !recues?.[r.cle] && (parties[r.cle] ?? 0) < limite);
      if (!attendent.length) continue;
      for (const r of attendent) envoyerPourUnMois(coeur, relais, r.boite, { v: 1, t: 'signature', code: o.classe().code, signature: texte, quand });
      noterLaSignature(d.id, () => ({ parties: { ...parties, ...Object.fromEntries(attendent.map((r) => [r.cle, quand])) } }));
    }
  };
  // Un reçu attend peut-être dans la boîte : une signature ne repart qu'une fois la boîte lue.
  let aRenvoyer = true;
  const chaqueSeconde = () => {
    if (!aRenvoyer || !boiteLue(relais)) return;
    aRenvoyer = false;
    envoyerLesSignatures();
  };
  /// Un seul dessin signe tous ces documents.
  const signer = (ids: string[], { maniere, trace }: Trace, { prenom, nom }: { prenom: string; nom: string }) => {
    const quand = Date.now();
    let documents = tous();
    for (const id of ids) {
      const texte = moi.signer_document(o.classe().code, un(id)!.texte, responsables(), prenom, nom, maniere, trace, quand);
      documents = changerLe(documents, id, (d) => ({ ...d, signature: { texte, quand, parties: {} } }));
    }
    garder(documents);
    envoyerLesSignatures();
  };

  const recevoirUnRecu = ({ recu }: Recue<'recu-signature'>): boolean => {
    const signature = un(idDe(recu))?.signature;
    if (!signature) return true;
    try {
      const { par, quand } = coeur.lire_recu(o.classe().code, recu, signature.texte, responsables());
      if (!signature.recues?.[par]) noterLaSignature(idDe(recu), (s) => ({ recues: { ...s.recues, [par]: quand }, recu: s.recu ?? recu }));
      return true;
    } catch {
      return false;
    }
  };
  const recevoirUnContreseing = ({ contreseing }: Recue<'contreseing'>): boolean => {
    const signature = un(idDe(contreseing))?.signature;
    if (!signature || signature.contreseing) return true;
    try {
      coeur.lire_contreseing(o.classe().code, contreseing, signature.texte, responsables());
      noterLaSignature(idDe(contreseing), () => ({ contreseing }));
      return true;
    } catch {
      return false;
    }
  };

  return {
    un,
    tous,
    /// Ce qu'il reste à signer, le plus pressé d'abord.
    aSigner: () => tous().filter((d) => d.aSigner && enCours(d) && !d.signature).sort(parUrgence),
    /// À garder, et pas encore ouverts sur ce téléphone.
    aLire: () => tous().filter((d) => !d.aSigner && enCours(d) && !d.lu).sort(parUrgence),
    signes: () => tous().filter((d) => d.signature).sort((a, b) => b.signature!.quand - a.signature!.quand || a.quand - b.quand),
    recus: () => tous().filter((d) => !d.aSigner && enCours(d)).sort(parEnvoi),
    noterLu: (id: string) => {
      if (!un(id)?.lu) changer(id, (d) => ({ ...d, lu: true }));
    },
    signer,
    chaqueSeconde,
    /// La classe a un nouveau responsable : il n'a encore aucune signature.
    renvoyerLesSignatures: () => {
      aRenvoyer = true;
    },
    recevoirDuFil: (texte: string) => recevoir(texte, true),
    /// Rend `true` si la lettre a pu se juger, ou rien si elle ne parle pas d'un document.
    recevoirUneLettre: (l: Lettre): boolean | undefined => {
      if (l.t === 'document') return recevoir(l.document, false);
      if (l.t === 'relance') return recevoirUneRelance(l);
      if (l.t === 'recu-signature') return recevoirUnRecu(l);
      if (l.t === 'contreseing') return recevoirUnContreseing(l);
      return undefined;
    },
    manquants: () => tous().filter((d) => garde(d) && !d.arrive).map((d) => d.fichier),
    fichiersLa: (la: (fichier: string) => boolean) => {
      if (tous().some((d) => !!d.arrive !== la(d.fichier))) garder(tous().map((d) => ({ ...d, arrive: la(d.fichier) || undefined })));
    },
  };
}
