// Les demandes des responsables, sur le téléphone de l'apprenant : celles qui attendent sa réponse, et
// ce qu'il a répondu. En ouvrir une ne dit rien à personne (règle 3).

import { enCours, lireUneDemande, parUrgence } from './documents';
import type { DemandeGardee, Relance } from './etat';
import type { Lettre, Recue } from './lettres';
import { charger } from './pages';
import { type PourLesRecus, lesRecus } from './recus';

export interface PourLesDemandesRecues extends PourLesRecus {
  /// Les garde sur ce téléphone, et redessine ce qui les montre.
  garder: (demandes: DemandeGardee[]) => void;
}

export type DemandesRecues = ReturnType<typeof lesDemandesRecues>;

export function lesDemandesRecues(o: PourLesDemandesRecues) {
  const { coeur, relais, moi } = o.ctx;
  const recues = lesRecus<DemandeGardee>(o, {
    tous: () => o.classe().demandesSuivies ?? [],
    garder: o.garder,
    lire: lireUneDemande,
    // Une demande retirée n'attend plus rien.
    enRetour: (d) => (d.retrait ? undefined : d.reponse),
    parti: (d, parties) => ({ ...d, reponse: { ...d.reponse!, parties } }),
    lettre: (reponse, quand) => ({ v: 1, t: 'reponse', code: o.classe().code, reponse, quand }),
  });
  const { tous, un, responsables, changer } = recues;

  /// Sa réponse ne va pas : un responsable lui en redemande une. Un téléphone neuf ne sait plus ce
  /// qu'il avait répondu.
  const aRefaire = (d: DemandeGardee) => {
    const r = d.redemande;
    return r && r.arrivee <= Date.now() && r.reponse >= (d.reponse?.quand ?? 0) ? r : undefined;
  };

  // Les relais gardent un fichier trente jours. Tant qu'un responsable ne l'a pas reçu, il leur revient.
  let confies: ReturnType<typeof import('./confier').fichiersConfies> | undefined;
  const confierLesFichiers = async () => {
    const attendus = tous().flatMap(({ retrait, reponse: r }) => (!retrait && r?.fichier && responsables().some((cle) => !r.recues?.[cle]) ? [r] : []));
    if (!attendus.length) return;
    const { fichiersConfies } = await charger(() => import('./confier'));
    confies ??= fichiersConfies(coeur, relais, (fichier, publie) => {
      for (const d of tous()) if (d.reponse?.fichier === fichier) changer(d.id, (x) => ({ ...x, reponse: { ...x.reponse!, publie } }));
    });
    for (const { fichier, publie } of attendus) void (publie ? confies.redonner(fichier!, publie, Date.now()) : confies.confier(fichier!, Date.now()));
  };

  /// Une réponse change tant qu'on veut : la dernière compte. Sans mot ni fichier, « C'est fait ».
  const repondre = (id: string, mot?: string, fichier?: string) => {
    const avant = un(id)!.reponse;
    const quand = Math.max(Date.now(), (avant?.quand ?? 0) + 1);
    const texte = moi.repondre(o.classe().code, id, mot, fichier, quand);
    changer(id, (d) => ({ ...d, reponse: { texte, quand, mot, fichier, publie: fichier && avant?.fichier === fichier ? avant.publie : undefined, parties: {} } }));
    recues.envoyer();
    void confierLesFichiers();
  };

  /// Un responsable le relance, ou redemande une réponse qui ne va pas. La demande est dans la lettre :
  /// ce téléphone l'a peut-être manquée.
  const recevoirUneRelance = ({ demande, lettre }: Recue<'relance-demande'>): boolean => {
    if (!recues.recevoir(demande, false)) return false;
    const lue = recues.ouvrir(lettre);
    if (!lue) return false; // Une relance qu'un responsable n'a pas signée ne compte pas.
    const { de: par, quand } = lue;
    const { t, demande: id, cle, reponse, mot, arrivee } = lue.dit;
    const d = un(id);
    if (t !== 'relance' || cle !== moi.cle() || !d) return true;
    const relance: Relance = { par, quand };
    if (quand <= ((mot === undefined ? d.relance : d.redemande)?.quand ?? 0)) return true;
    changer(id, (x) => (mot === undefined ? { ...x, relance } : { ...x, redemande: { ...relance, cle, reponse, mot, arrivee } }));
    recues.renvoyer();
    return true;
  };
  const recevoirUnRecu = ({ lettre }: Recue<'recu-reponse'>): boolean => {
    const lue = recues.ouvrir(lettre);
    if (!lue) return false;
    const { t, demande: id, cle, reponse } = lue.dit;
    const r = un(id)?.reponse;
    if (t !== 'recu' || cle !== moi.cle() || r?.quand !== reponse || r?.recues?.[lue.de]) return true;
    changer(id, (d) => ({ ...d, reponse: { ...d.reponse!, recues: { ...d.reponse!.recues, [lue.de]: lue.quand } } }));
    return true;
  };

  return {
    un,
    aRefaire,
    /// Celles qui attendent une réponse, la plus pressée d'abord.
    aRepondre: () => tous().filter((d) => enCours(d) && (!d.reponse || aRefaire(d))).sort(parUrgence),
    /// Celles à qui il a répondu, la dernière réponse d'abord.
    repondues: () => tous().filter((d) => d.reponse).sort((a, b) => b.reponse!.quand - a.reponse!.quand),
    /// Le dernier responsable qui l'a relancé, ou qui lui redemande une réponse.
    redemandee: (d: DemandeGardee): Relance | undefined => aRefaire(d) ?? (d.reponse ? undefined : d.relance),
    /// Ce qui arrive à une heure dite.
    arrivees: () => tous().flatMap((d) => [d, ...(d.redemande ? [d.redemande] : [])]),
    repondre,
    chaqueSeconde: () => {
      if (recues.chaqueSeconde()) void confierLesFichiers();
    },
    renvoyer: recues.renvoyer,
    recevoirDuFil: (texte: string) => recues.recevoir(texte, true),
    /// Rend `true` si la lettre a pu se juger, ou rien si elle ne parle pas d'une demande.
    recevoirUneLettre: (l: Lettre): boolean | undefined => {
      if (l.t === 'demande-suivie') return recues.recevoir(l.demande, false);
      if (l.t === 'relance-demande') return recevoirUneRelance(l);
      if (l.t === 'recu-reponse') return recevoirUnRecu(l);
      return undefined;
    },
  };
}
