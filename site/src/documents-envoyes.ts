// Les documents, chez les responsables : ce qu'ils envoient à la classe ou à quelques apprenants, qui
// a signé, et la preuve de chaque signature. Chacun reçoit toutes les signatures, et son appareil
// rend un reçu tout seul, qui ne dit pas si quelqu'un les a ouvertes (règle 3).

import type { CoeurEntier } from './coeur';
import { fichiersConfies } from './confier';
import { arrivee } from './creneaux';
import { enCours, garde, garderDeQuoiLire, idDe, leSuit, lireUnDocument, parEnvoi } from './documents';
import { ANNULER_MS, type PourLesEnvois, lesEnvoyes, lesReponses } from './envoyes';
import type { DocumentGarde, EnvoiEnAttente, Relance } from './etat';
import { type Recue, envoyerPourUnMois } from './lettres';
import { magasin } from './magasin';
import { publierSurLeFil } from './publier';

/// Le réglage du chef, tel que l'écrit la porte de la classe.
export const DOCUMENTS_AU_CENTRE = 'documents-au-centre';

export type DocumentsEnvoyes = ReturnType<typeof lesDocumentsEnvoyes>;

export function lesDocumentsEnvoyes(o: PourLesEnvois) {
  const { coeur, relais, moi } = o.ctx;
  // Les textes signés d'une classe pèsent trop pour localStorage : une signature fait jusqu'à 6 Ko.
  const preuves = magasin<string>('preuves');
  const responsables = () => o.porte().responsables.map((r) => r.cle);
  const reserves = () => o.porte().reglages.includes(DOCUMENTS_AU_CENTRE);
  /// Un document réservé au centre ne regarde pas un formateur : ni lui, ni ceux qui l'ont signé.
  const meRegarde = (d: { pourLeCentre?: boolean }) => o.porte().responsables.some((r) => r.cle === moi.cle() && leSuit(r, d));

  const envoyes = lesEnvoyes<DocumentGarde>(o, {
    nom: 'documents',
    dans: (c) => c.documents,
    avec: (documents) => ({ documents }),
    lire: lireUnDocument,
    meRegarde,
    lettre: (document) => ({ v: 1, t: 'document', code: o.classe().code, document }),
    premier: garderDeQuoiLire,
  });
  const { tous, un, garder, changer, attendre, dire, destinataires, diffuser } = envoyes;
  const signatures = lesReponses(o, envoyes, {
    attendUneReponse: (d) => d.aSigner,
    aRepondu: (d, cle) => !!d.signatures?.[cle],
    relance: (d, quand) => {
      const { code } = o.classe();
      const lettre = moi.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'relance', document: d.id }), quand);
      return () => ({ v: 1, t: 'relance', code, document: d.texte, lettre });
    },
  });

  const preparer = (envoi: Omit<EnvoiEnAttente, 'part'>) => attendre({ envoiEnAttente: { ...envoi, part: Date.now() + ANNULER_MS } });
  /// Annuler rend ce qui allait partir.
  const annulerLEnvoi = (): EnvoiEnAttente | undefined => {
    const attente = o.classe().envoiEnAttente;
    attendre({ envoiEnAttente: undefined });
    return attente;
  };
  const envoyerALHeure = () => {
    const { code, fil, envoiEnAttente: attente } = o.classe();
    if (!attente || Date.now() < attente.part || !fil) return;
    const { aSigner, pourLeCentre, avant, pour } = attente;
    const usage = !aSigner ? 'a-garder' : pourLeCentre ? 'a-signer-pour-le-centre' : 'a-signer';
    const envoi = coeur.nouvel_identifiant();
    const maintenant = Date.now();
    // Les relais rendent le plus récent d'abord : une milliseconde d'écart garde l'ordre choisi.
    const nouveaux = attente.documents.map(({ id, titre, fichier }, n): DocumentGarde => {
      const quand = maintenant + n;
      const arrive = arrivee(o.porte(), quand);
      const texte = moi.envoyer_document(code, id, envoi, pour ? 'personnes' : 'classe', usage, avant, titre, fichier, quand, arrive);
      return { id, envoi, par: moi.cle(), quand, arrivee: arrive, aSigner, pourLeCentre, avant, titre, fichier, texte, arrive: true, pour };
    });
    garder([...tous(), ...nouveaux], { envoiEnAttente: undefined });
    for (const d of nouveaux) diffuser(d, d.texte);
    confierLesFichiers();
  };

  const confies = fichiersConfies(coeur, relais, (fichier, publie) => garder(tous().map((d) => (d.fichier === fichier ? { ...d, publie } : d))));
  const confierLesFichiers = () => {
    for (const d of tous()) if (d.par === moi.cle() && !d.publie && !d.retrait) void confies.confier(d.fichier, d.arrivee);
  };
  const entretenir = (d: DocumentGarde) =>
    confies.redonner(d.fichier, Math.max(d.publie ?? 0, d.arrivee), d.arrivee, () => {
      const { fil } = o.classe();
      if (!d.pour && fil) publierSurLeFil(coeur, relais, fil, d.texte, d.arrivee);
    });

  // Une signature ne compte que d'un apprenant à qui le document est envoyé. La plus ancienne
  // compte. Sa preuve se garde d'abord : un reçu parti veut dire qu'elle est là. Les relais
  // redonnent les signatures du mois à chaque ouverture, et le reçu ne repart que si l'apprenant a
  // renvoyé la sienne depuis, faute de l'avoir eu.
  const enTrain = new Set<string>();
  const recevoirUneSignature = ({ signature, quand: partie }: Recue<'signature'>): boolean => {
    const { code } = o.classe();
    const d = un(idDe(signature));
    if (!d) return false;
    let lue: ReturnType<CoeurEntier['lire_signature']>;
    try {
      lue = coeur.lire_signature(code, signature, d.id, coeur.lire_fichier(d.fichier).empreinte);
    } catch {
      return true; // Celle d'un autre PDF, ou mal signée.
    }
    const { cle, quand } = lue;
    const apprenant = destinataires(d).find((a) => a.cle === cle);
    if (!apprenant) return false;
    const deja = d.signatures?.[cle];
    if (enTrain.has(signature) || (deja && (quand > deja.quand || (quand === deja.quand && partie <= deja.rendu)))) return true;
    const compter = async () => {
      const recu = moi.recu_de_signature(code, signature, Date.now());
      await preuves.garder([[`signature ${d.id} ${cle}`, signature], [`recu ${d.id} ${cle}`, recu]]);
      enTrain.delete(signature);
      if (o.arrete()) return;
      const contresignee = deja?.quand === quand ? deja.contresignee : undefined;
      changer(d.id, (x) => ({ ...x, signatures: { ...x.signatures, [cle]: { quand, rendu: Math.max(Date.now(), partie), contresignee } } }));
      envoyerPourUnMois(coeur, relais, apprenant.boite, { v: 1, t: 'recu-signature', code, recu });
    };
    enTrain.add(signature);
    void compter();
    return true;
  };

  const garderLeContreseing = async (id: string, cle: string, contreseing: string, contresignee: Relance) => {
    await preuves.garder([[`contreseing ${id} ${cle}`, contreseing]]);
    changer(id, (d) => ({ ...d, signatures: { ...d.signatures, [cle]: { ...d.signatures![cle], contresignee } } }));
  };
  /// Ceux dont la signature n'a pas encore de contreseing.
  const aContresigner = (d: DocumentGarde) => signatures.ontRepondu(d).filter((a) => !d.signatures![a.cle].contresignee);
  /// Un seul dessin contresigne toutes ces signatures. Chaque apprenant reçoit le sien, et les autres
  /// responsables qui suivent le document les reçoivent tous.
  const contresigner = async (id: string, maniere: 'dessin' | 'nom', trace: string, { prenom, nom }: { prenom: string; nom: string }) => {
    const { code } = o.classe();
    const autres = o.porte().responsables.filter((r) => r.cle !== moi.cle() && leSuit(r, un(id)!));
    for (const { cle, boite } of aContresigner(un(id)!)) {
      const signature = await preuves.lire(`signature ${id} ${cle}`);
      if (!signature || o.arrete()) continue;
      const quand = Date.now();
      const contreseing = moi.contresigner(code, signature, prenom, nom, maniere, trace, quand);
      await garderLeContreseing(id, cle, contreseing, { par: moi.cle(), quand });
      for (const b of [boite, ...autres.map((r) => r.boite)]) envoyerPourUnMois(coeur, relais, b, { v: 1, t: 'contreseing', code, cle, contreseing });
    }
  };
  const recevoirUnContreseing = ({ cle, contreseing }: Recue<'contreseing'>): boolean => {
    const id = idDe(contreseing);
    const signature = un(id)?.signatures?.[cle];
    if (!signature) return false;
    if (signature.contresignee) return true;
    const verifier = async () => {
      const signee = (await preuves.lire(`signature ${id} ${cle}`)) ?? '';
      const { cle: par, quand } = coeur.lire_contreseing(o.classe().code, contreseing, signee, responsables());
      await garderLeContreseing(id, cle, contreseing, { par, quand });
    };
    verifier().catch(() => {}); // Un contreseing qu'aucun responsable n'a signé, ou celui d'une autre signature.
    return true;
  };

  /// Les textes signés d'un apprenant, de quoi faire son PDF.
  const preuvesDe = async (id: string, cle: string): Promise<{ signature: string; recu?: string; contreseing?: string } | undefined> => {
    const [signature, recu, contreseing] = await Promise.all(['signature', 'recu', 'contreseing'].map((quoi) => preuves.lire(`${quoi} ${id} ${cle}`)));
    return signature ? { signature, recu, contreseing } : undefined;
  };

  return {
    ...envoyes,
    ...signatures,
    /// Le chef a réservé au centre les documents à signer.
    reserves,
    /// Cet appareil peut en envoyer un.
    peutFaireSigner: () => meRegarde({ pourLeCentre: reserves() }),
    enVigueur: () => tous().filter((d) => !d.retrait).sort(parEnvoi),
    /// Ceux qu'on a retirés après une signature : leurs preuves restent.
    retires: () => tous().filter((d) => d.retrait && garde(d)).sort(parEnvoi),
    relancer: (id: string) => {
      if (signatures.relancer(id)) void entretenir(un(id)!);
    },
    aContresigner,
    recevoirUneSignature,
    recevoirUnContreseing,
    preparer,
    annulerLEnvoi,
    contresigner,
    preuvesDe,
    /// Dit aux autres responsables tout ce qu'on sait des documents : à un nouvel adjoint, ou après
    /// une longue absence.
    direTout: () => dire(tous()),
    /// Dit ceux du centre à quelqu'un du centre qui arrive : le chef qui l'accepte ne les a pas
    /// toujours.
    direCeuxDuCentre: () => dire(tous().filter((d) => d.pourLeCentre)),
    manquants: () => tous().filter((d) => garde(d) && !d.arrive).map((d) => d.fichier),
    /// Dit ceux dont le fichier est sur cet appareil.
    fichiersLa: (la: (fichier: string) => boolean) => {
      if (tous().some((d) => !!d.arrive !== la(d.fichier))) garder(tous().map((d) => ({ ...d, arrive: la(d.fichier) || undefined })));
    },
    /// À l'ouverture : les fichiers qui n'étaient pas partis en entier, puis ceux que les relais vont
    /// effacer, l'un après l'autre.
    reprendre: async () => {
      confierLesFichiers();
      for (const d of tous()) if (!d.pour && d.arrive && enCours(d)) await entretenir(d);
    },
    chaqueSeconde: () => {
      envoyerALHeure();
      envoyes.retirerALHeure();
    },
  };
}
