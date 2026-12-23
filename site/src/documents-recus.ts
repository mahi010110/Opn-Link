// Les documents, sur le téléphone de l'apprenant : ceux qu'il doit signer, ceux qu'il garde, et la
// preuve de ses signatures. En ouvrir un ne dit rien à personne (règle 3).

import type { Trace } from './dessin';
import { changerLe, enCours, garde, garderDeQuoiLire, idDe, leSuit, lireUnDocument, parEnvoi, parUrgence } from './documents';
import type { DocumentGarde } from './etat';
import type { Lettre, Recue } from './lettres';
import { type PourLesRecus, lesRecus } from './recus';

export interface PourLesDocumentsRecus extends PourLesRecus {
  /// Les garde sur ce téléphone, et redessine ce qui les montre.
  garder: (documents: DocumentGarde[]) => void;
}

export type DocumentsRecus = ReturnType<typeof lesDocumentsRecus>;

export function lesDocumentsRecus(o: PourLesDocumentsRecus) {
  const { coeur, moi } = o.ctx;
  const garder = (documents: DocumentGarde[]) => {
    if (documents.length && !tous().length) garderDeQuoiLire();
    o.garder(documents);
  };
  const recus = lesRecus<DocumentGarde>(o, {
    tous: () => o.classe().documents ?? [],
    garder,
    lire: lireUnDocument,
    enRetour: (d) => d.signature,
    parti: (d, parties) => ({ ...d, signature: { ...d.signature!, parties } }),
    leSuit,
    lettre: (signature, quand) => ({ v: 1, t: 'signature', code: o.classe().code, signature, quand }),
  });
  const { tous, un, responsables, changer } = recus;

  /// Un responsable redemande un document. Il est dans la lettre : ce téléphone l'a peut-être manqué.
  const recevoirUneRelance = ({ document, lettre }: Recue<'relance'>): boolean => {
    if (!recus.recevoir(document, false)) return false;
    const lue = recus.ouvrir(lettre);
    if (!lue) return false; // Une relance qu'un responsable n'a pas signée ne compte pas.
    const { de: par, quand, dit } = lue;
    const d = un(dit.document);
    if (dit.t !== 'relance' || !d || quand <= (d.relance?.quand ?? 0)) return true;
    changer(d.id, (x) => ({ ...x, relance: { par, quand } }));
    recus.renvoyer();
    return true;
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
    recus.envoyer();
  };

  const recevoirUnRecu = ({ recu }: Recue<'recu-signature'>): boolean => {
    const id = idDe(recu);
    const signature = un(id)?.signature;
    if (!signature) return true;
    try {
      const { par, quand } = coeur.lire_recu(o.classe().code, recu, signature.texte, responsables());
      if (!signature.recues?.[par]) changer(id, (d) => ({ ...d, signature: { ...signature, recues: { ...signature.recues, [par]: quand }, recu: signature.recu ?? recu } }));
      return true;
    } catch {
      return false;
    }
  };
  const recevoirUnContreseing = ({ contreseing }: Recue<'contreseing'>): boolean => {
    const id = idDe(contreseing);
    const signature = un(id)?.signature;
    if (!signature || signature.contreseing) return true;
    try {
      coeur.lire_contreseing(o.classe().code, contreseing, signature.texte, responsables());
      changer(id, (d) => ({ ...d, signature: { ...signature, contreseing } }));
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
    chaqueSeconde: recus.chaqueSeconde,
    renvoyer: recus.renvoyer,
    recevoirDuFil: (texte: string) => recus.recevoir(texte, true),
    /// Rend `true` si la lettre a pu se juger, ou rien si elle ne parle pas d'un document.
    recevoirUneLettre: (l: Lettre): boolean | undefined => {
      if (l.t === 'document') return recus.recevoir(l.document, false);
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
