// Les documents, chez les responsables : ce qu'ils envoient à la classe ou à quelques apprenants, qui
// a signé, et la preuve de chaque signature. Chacun reçoit toutes les signatures, et son appareil
// rend un reçu tout seul, qui ne dit pas si quelqu'un les a ouvertes (règle 3).

import type { CoeurEntier } from './coeur';
import type { ContexteEntier } from './contexte';
import { arrivee, joursEntre } from './creneaux';
import { changerLe, enCours, garde, garderDeQuoiLire, idDe, parEnvoi, parUrgence, ranger } from './documents';
import type { ClasseGardee, DocumentGarde, EnvoiEnAttente, Relance } from './etat';
import { confierLeFichier, lireLeFichier, surLesRelais } from './fichiers';
import { type Lettre, TRENTE_JOURS, envoyerPourUnMois, secondes } from './lettres';
import { magasin } from './magasin';
import { type DocumentPartage, direLesDocuments } from './partage';
import { publierSurLeFil } from './publier';
import type { Apprenant } from './tuteurs';
import { dateIso } from './vue';

const ANNULER_MS = 30_000;
// Les relais gardent un document et son fichier trente jours. Tant qu'il est en vigueur, un
// responsable les leur redonne au bout de trois semaines, pour l'apprenant qui arrive plus tard.
const TROIS_SEMAINES_MS = 21 * 86_400_000;
// « À suivre » montre ce qui manque à trois jours du dernier jour. Sans date, trois jours après l'envoi.
const TROIS_JOURS = 3;

export interface PourLesDocuments {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  apprenants: () => Apprenant[];
  /// Garde la classe sur cet appareil.
  noter: (c: ClasseGardee) => void;
  arrete: () => boolean;
  /// Les documents ont changé : l'écran, et les fichiers à attendre.
  aChange: () => void;
}

export type DocumentsEnvoyes = ReturnType<typeof lesDocumentsEnvoyes>;

type Recue<T extends Lettre['t']> = Extract<Lettre, { t: T }>;

export function lesDocumentsEnvoyes(o: PourLesDocuments) {
  const { coeur, relais, moi } = o.ctx;
  // Les textes signés d'une classe pèsent trop pour localStorage : une signature fait jusqu'à 6 Ko.
  const preuves = magasin<string>('preuves');
  const tous = (): DocumentGarde[] => o.classe().documents ?? [];
  const un = (id: string) => tous().find((d) => d.id === id);
  const responsables = () => o.porte().responsables.map((r) => r.cle);
  const garder = (documents: DocumentGarde[], avec: Partial<ClasseGardee> = {}) => {
    if (documents.length && !tous().length) garderDeQuoiLire();
    o.noter({ ...o.classe(), ...avec, documents });
    o.aChange();
  };
  const changer = (id: string, change: (d: DocumentGarde) => DocumentGarde) => garder(changerLe(tous(), id, change));
  const attendre = (avec: Partial<ClasseGardee>) => {
    o.noter({ ...o.classe(), ...avec });
    o.aChange();
  };

  /// Ceux qui doivent l'avoir : les apprenants d'aujourd'hui, ou ceux qu'on a choisis.
  const destinataires = (d: { pour?: string[] }): Apprenant[] => o.apprenants().filter((a) => !d.pour || d.pour.includes(a.cle));
  const ontSigne = (d: DocumentGarde) => destinataires(d).filter((a) => d.signatures?.[a.cle]);
  const sansReponse = (d: DocumentGarde) => destinataires(d).filter((a) => !d.signatures?.[a.cle]);
  const presse = (d: DocumentGarde, aujourdhui: string): boolean => {
    const depuis = joursEntre(dateIso(d.arrivee), aujourdhui);
    return depuis > 0 && (d.avant ? joursEntre(aujourdhui, d.avant) <= TROIS_JOURS : depuis >= TROIS_JOURS);
  };
  /// Ceux qu'il faut relancer, le plus pressé d'abord.
  const aSuivre = () => tous().filter((d) => d.aSigner && enCours(d) && presse(d, dateIso(Date.now())) && sansReponse(d).length).sort(parUrgence);
  const relanceDuJour = (d: DocumentGarde) => d.relances?.find((r) => dateIso(r.quand) === dateIso(Date.now()));

  const recevoirDuFil = (texte: string): boolean => {
    const documents = ranger(coeur, o.classe().code, tous(), texte, responsables(), true);
    if (typeof documents === 'boolean') return documents;
    garder(documents);
    return true;
  };
  /// Ce qu'un autre responsable sait des documents s'ajoute à ce qu'on sait, et ne retire rien.
  const recevoirDUnResponsable = (recus: DocumentPartage[]) => {
    let documents = tous();
    for (const { texte, retrait, pour, relances = [] } of recus) {
      for (const t of retrait ? [texte, retrait] : [texte]) {
        const range = ranger(coeur, o.classe().code, documents, t, responsables(), false);
        if (typeof range !== 'boolean') documents = range;
      }
      documents = changerLe(documents, idDe(texte), (d) => ({
        ...d,
        pour: d.pour && [...new Set([...d.pour, ...(pour ?? [])])],
        relances: [...new Map([...(d.relances ?? []), ...relances].map((r) => [`${r.par} ${r.quand}`, r])).values()],
      }));
    }
    garder(documents);
  };

  /// Un document ou son retrait part à ceux qui doivent l'avoir : sur le fil pour toute la classe,
  /// sinon dans la boîte de chacun, et les autres responsables l'apprennent à part.
  const diffuser = (d: DocumentGarde, texte: string) => {
    const { code, fil } = o.classe();
    if (!d.pour) return publierSurLeFil(coeur, relais, fil!, texte, d.arrivee);
    for (const { boite } of destinataires(d)) envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'document', code, document: texte }, d.arrivee);
    direLesDocuments(o.ctx, o.classe(), [d]);
  };

  // Un envoi part à plusieurs personnes : trente secondes pour l'annuler (règle 6).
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
    const { aSigner, avant, pour } = attente;
    const envoi = coeur.nouvel_identifiant();
    const maintenant = Date.now();
    // Les relais rendent le plus récent d'abord : une milliseconde d'écart garde l'ordre choisi.
    const envoyes = attente.documents.map(({ id, titre, fichier }, n): DocumentGarde => {
      const quand = maintenant + n;
      const arrive = arrivee(o.porte(), quand);
      const texte = moi.envoyer_document(code, id, envoi, pour ? 'personnes' : 'classe', aSigner ? 'a-signer' : 'a-garder', avant, titre, fichier, quand, arrive);
      return { id, envoi, par: moi.cle(), quand, arrivee: arrive, aSigner, avant, titre, fichier, texte, arrive: true, pour };
    });
    garder([...tous(), ...envoyes], { envoiEnAttente: undefined });
    for (const d of envoyes) diffuser(d, d.texte);
    confierLesFichiers();
  };

  const retirer = (id: string) => attendre({ retraitEnAttente: { id, part: Date.now() + ANNULER_MS } });
  const annulerLeRetrait = () => attendre({ retraitEnAttente: undefined });
  const retirerALHeure = () => {
    const attente = o.classe().retraitEnAttente;
    if (!attente || Date.now() < attente.part) return;
    const d = un(attente.id);
    if (!d || d.retrait) return annulerLeRetrait(); // Un autre responsable l'a retiré entre-temps.
    const retrait = moi.retirer_document(o.classe().code, d.id, Date.now());
    garder(changerLe(tous(), d.id, (x) => ({ ...x, retrait })), { retraitEnAttente: undefined });
    diffuser(un(d.id)!, retrait);
  };

  // Un fichier à la fois, et une seule fois : `faire` rend quand il est parti en entier. Un envoi
  // interrompu repart de zéro à l'ouverture suivante.
  const enRoute = new Set<string>();
  const publier = async (id: string, faire: () => Promise<number | undefined>) => {
    if (enRoute.has(id)) return;
    enRoute.add(id);
    try {
      const publie = await faire();
      if (publie) changer(id, (d) => ({ ...d, publie }));
    } catch {
      // Sans réseau, on ne sait pas ce que gardent les relais : on regardera à l'ouverture suivante.
    } finally {
      enRoute.delete(id);
    }
  };
  const confier = async (d: DocumentGarde): Promise<number | undefined> => {
    const octets = await lireLeFichier(coeur.lire_fichier(d.fichier).empreinte);
    if (!octets) return undefined;
    await confierLeFichier(coeur, relais, d.fichier, octets, Math.max(Math.floor(d.arrivee / 1000), secondes()) + TRENTE_JOURS);
    return Date.now();
  };
  const confierLesFichiers = () => {
    for (const d of tous()) if (d.par === moi.cle() && !d.publie && !d.retrait) void publier(d.id, () => confier(d));
  };
  /// Redonne aux relais ce qu'ils vont effacer. Un autre responsable l'a peut-être déjà fait.
  const entretenir = (d: DocumentGarde) =>
    publier(d.id, async () => {
      const limite = Date.now() - TROIS_SEMAINES_MS;
      if (Math.max(d.publie ?? 0, d.arrivee) > limite) return undefined;
      const publie = await surLesRelais(coeur, relais, d.fichier, Math.floor(limite / 1000));
      if (publie) return publie * 1000;
      const { fil } = o.classe();
      if (!d.pour && fil) publierSurLeFil(coeur, relais, fil, d.texte, d.arrivee);
      return confier(d);
    });

  /// Redemande à ceux qui n'ont pas signé. Le document repart avec, et la trace reste : qui a
  /// relancé, et quand.
  const relancer = (id: string) => {
    const d = un(id);
    if (!d || d.retrait || relanceDuJour(d)) return;
    const { code } = o.classe();
    const quand = Date.now();
    const lettre = moi.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'relance', document: id }), quand);
    for (const { boite } of sansReponse(d)) envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'relance', code, document: d.texte, lettre });
    const relance: Relance = { par: moi.cle(), quand };
    changer(id, (x) => ({ ...x, relances: [...(x.relances ?? []), relance] }));
    direLesDocuments(o.ctx, o.classe(), [un(id)!]);
    void entretenir(d);
  };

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
  const aContresigner = (d: DocumentGarde) => ontSigne(d).filter((a) => !d.signatures![a.cle].contresignee);
  /// Un seul dessin contresigne toutes ces signatures. Chaque apprenant reçoit le sien, et les autres
  /// responsables les reçoivent tous.
  const contresigner = async (id: string, maniere: 'dessin' | 'nom', trace: string, { prenom, nom }: { prenom: string; nom: string }) => {
    const { code } = o.classe();
    for (const { cle, boite } of aContresigner(un(id)!)) {
      const signature = await preuves.lire(`signature ${id} ${cle}`);
      if (!signature || o.arrete()) continue;
      const quand = Date.now();
      const contreseing = moi.contresigner(code, signature, prenom, nom, maniere, trace, quand);
      await garderLeContreseing(id, cle, contreseing, { par: moi.cle(), quand });
      const autres = o.porte().responsables.filter((r) => r.cle !== moi.cle());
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
    un,
    enVigueur: () => tous().filter((d) => !d.retrait).sort(parEnvoi),
    /// Ceux qu'on a retirés après une signature : leurs preuves restent.
    retires: () => tous().filter((d) => d.retrait && garde(d)).sort(parEnvoi),
    destinataires,
    ontSigne,
    sansReponse,
    aContresigner,
    aSuivre,
    relanceDuJour,
    recevoirDuFil,
    recevoirDUnResponsable,
    recevoirUneSignature,
    recevoirUnContreseing,
    preparer,
    annulerLEnvoi,
    retirer,
    annulerLeRetrait,
    relancer,
    contresigner,
    preuvesDe,
    /// Dit aux autres responsables tout ce qu'on sait des documents : à un nouvel adjoint, ou après
    /// une longue absence.
    direTout: () => direLesDocuments(o.ctx, o.classe(), tous()),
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
      retirerALHeure();
    },
  };
}
