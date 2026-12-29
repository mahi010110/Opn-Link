// Les documents, chez les responsables : ce qu'ils envoient à la classe ou à quelques apprenants, qui
// a signé, et la preuve de chaque signature. Chacun reçoit toutes les signatures, et son appareil
// rend un reçu tout seul, qui ne dit pas si quelqu'un les a ouvertes (règle 3).

import type { CoeurEntier } from './coeur';
import { empreinteDe } from './coffre';
import { fichiersConfies } from './confier';
import { arrivee } from './creneaux';
import { garde, garderDeQuoiLire, idDe, leSuit, lireUnDocument, parEnvoi } from './documents';
import { ANNULER_MS, type PourLesEnvois, lesEnvoyes, lesReponses } from './envoyes';
import { type DocumentGarde, type EnvoiEnAttente, type Relance, plusieursAppareils } from './etat';
import { type Recue, envoyerPourUnMois } from './lettres';
import { magasin } from './magasin';

/// Le réglage du chef, tel que l'écrit la porte de la classe.
export const DOCUMENTS_AU_CENTRE = 'documents-au-centre';

/// Une signature, et ce qui la prouve avec elle.
export interface SignatureProuvee {
  signature: string;
  recu?: string;
  contreseing?: string;
}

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
    garder([...tous(), ...nouveaux], { envoiEnAttente: undefined, ...o.fichiers.avec(nouveaux) });
    for (const d of nouveaux) diffuser(d, d.texte);
    o.fichiers.donner();
  };

  const confies = fichiersConfies(coeur, relais, (fichier, publie) => garder(tous().map((d) => (d.fichier === fichier ? { ...d, publie } : d))));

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
    const autres = o.porte().responsables.filter((r) => (r.cle !== moi.cle() || plusieursAppareils()) && leSuit(r, un(id)!));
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
  const preuvesDe = async (id: string, cle: string): Promise<SignatureProuvee | undefined> => {
    const [signature, recu, contreseing] = await Promise.all(['signature', 'recu', 'contreseing'].map((quoi) => preuves.lire(`${quoi} ${id} ${cle}`)));
    return signature ? { signature, recu, contreseing } : undefined;
  };
  /// Range les signatures d'un document qu'un autre appareil gardait. L'apprenant a déjà eu son reçu.
  const rangerLesSignatures = async (id: string, recues: SignatureProuvee[]): Promise<void> => {
    const d = un(id);
    if (!d) return;
    const { code } = o.classe();
    const { empreinte } = coeur.lire_fichier(d.fichier);
    for (const { signature, recu, contreseing } of recues) {
      try {
        const { cle, quand } = coeur.lire_signature(code, signature, id, empreinte);
        const deja = un(id)?.signatures?.[cle];
        // La plus ancienne compte, et celle d'un inconnu ne compte pas.
        if (deja ? deja.quand < quand : !destinataires(d).some((a) => a.cle === cle)) continue;
        const connue = deja?.quand === quand ? deja : undefined;
        const avant = connue && (await preuvesDe(id, cle));
        if (recu) coeur.lire_recu(code, recu, signature, responsables());
        const contresignee = contreseing && coeur.lire_contreseing(code, contreseing, signature, responsables());
        const neuves: Record<string, string | undefined> = { signature, recu, contreseing };
        await preuves.garder(Object.entries(neuves).flatMap(([quoi, texte]): [string, string][] => (texte && !avant?.[quoi as keyof SignatureProuvee] ? [[`${quoi} ${id} ${cle}`, texte]] : [])));
        if (o.arrete()) return;
        if (connue && (connue.contresignee || !contresignee)) continue;
        const { cle: par, quand: aQuand } = contresignee || {};
        changer(id, (x) => ({ ...x, signatures: { ...x.signatures, [cle]: { quand, rendu: connue?.rendu ?? quand, contresignee: par ? { par, quand: aQuand! } : undefined } } }));
      } catch (e) {
        console.error(e); // Un texte qui ne se vérifie pas ne se range pas.
      }
    }
  };

  /// Ceux qui ont une signature ou un contreseing depuis cette heure, le plus récent d'abord.
  const signesDepuis = (depuis: number): DocumentGarde[] =>
    tous()
      .filter((d) => Object.values(d.signatures ?? {}).some((s) => Math.max(s.quand, s.contresignee?.quand ?? 0) >= depuis))
      .sort(parEnvoi);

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
    relancer: (id: string, a?: string) => {
      if (!signatures.relancer(id, a)) return;
      // Un document personnel n'est pas sur le fil, où il se redonnerait tout seul.
      const { pour, fichier, publie = 0, arrivee } = un(id)!;
      if (pour) void confies.redonner(fichier, Math.max(publie, arrivee), arrivee);
    },
    aContresigner,
    recevoirUneSignature,
    recevoirUnContreseing,
    preparer,
    annulerLEnvoi,
    contresigner,
    preuvesDe,
    signesDepuis: (depuis: number) => signesDepuis(depuis).map((d) => d.id),
    /// Ceux que suit ce responsable, chacun avec une empreinte : la même là où sont les mêmes signatures.
    empreintesDepuis: (depuis: number, lui: { role: string }) => {
      const empreinte = (d: DocumentGarde) => empreinteDe(Object.entries(d.signatures!).map(([cle, s]) => `${cle} ${s.quand} ${!!s.contresignee}`).sort().join('\n'));
      return Promise.all(signesDepuis(depuis).filter((d) => leSuit(lui, d)).map(async (d): Promise<[string, string]> => [d.id, await empreinte(d)]));
    },
    signaturesDe: async (id: string) => (await Promise.all(Object.keys(un(id)?.signatures ?? {}).map((cle) => preuvesDe(id, cle)))).flatMap((p) => p ?? []),
    rangerLesSignatures,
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
    chaqueSeconde: () => {
      envoyerALHeure();
      envoyes.retirerALHeure();
    },
  };
}
