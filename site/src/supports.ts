// La documentation de la classe, chez les responsables : les supports que chacun dépose, un fichier ou
// un lien, pour toute la classe ou pour les responsables seulement. Un support réservé ne passe que
// dans leurs lettres.

import { fichiersConfies } from './confier';
import { arrivee } from './creneaux';
import { enCours, lireUnSupport, noterCeuxQuiSontLa } from './documents';
import { ANNULER_MS, type PourLesEnvois, lesEnvoyes } from './envoyes';
import type { SupportEnAttente, SupportGarde } from './etat';
import { TROIS_SEMAINES_MS } from './lettres';
import { publierSurLeFil } from './publier';

export type Supports = ReturnType<typeof lesSupports>;

export function lesSupports(o: PourLesEnvois) {
  const { coeur, relais, moi } = o.ctx;
  const envoyes = lesEnvoyes<SupportGarde>(o, {
    nom: 'supports',
    dans: (c) => c.supports,
    avec: (supports) => ({ supports }),
    lire: lireUnSupport,
  });
  const { tous, garder, changer, attendre, dire, diffuser } = envoyes;
  const enVigueur = () => tous().filter((s) => !s.retrait);
  const surLeFil = (s: SupportGarde) => {
    const { fil } = o.classe();
    if (!s.pour && fil) publierSurLeFil(coeur, relais, fil, s.texte, s.arrivee);
  };

  const confies = fichiersConfies(coeur, relais, (fichier, publie) => garder(tous().map((s) => (s.fichier === fichier ? { ...s, publie } : s))));
  const confierLesFichiers = () => {
    for (const s of enVigueur()) if (s.fichier && s.par === moi.cle() && !s.publie) void confies.confier(s.fichier, s.arrivee);
  };
  // La documentation dure autant que la classe, et les relais effacent au bout de trente jours : un
  // responsable, quel qu'il soit, redonne ce qui va partir.
  const entretenir = async (s: SupportGarde) => {
    const depuis = Math.max(s.publie ?? 0, s.arrivee);
    if (s.fichier) return confies.redonner(s.fichier, depuis, s.arrivee, () => surLeFil(s));
    if (Date.now() - depuis < TROIS_SEMAINES_MS) return;
    surLeFil(s);
    changer(s.id, (x) => ({ ...x, publie: Date.now() }));
  };

  const preparer = (support: Omit<SupportEnAttente, 'part'>) => attendre({ supportEnAttente: { ...support, part: Date.now() + ANNULER_MS } });
  /// Annuler rend ce qui allait partir.
  const annulerLeSupport = (): SupportEnAttente | undefined => {
    const attente = o.classe().supportEnAttente;
    attendre({ supportEnAttente: undefined });
    return attente;
  };
  const deposerALHeure = () => {
    const { code, fil, supportEnAttente: attente } = o.classe();
    if (!attente || Date.now() < attente.part || !fil) return;
    const { titre, fichier, lien, reserve } = attente;
    const id = coeur.nouvel_identifiant();
    const quand = Date.now();
    // Les heures de la classe sont là pour les apprenants.
    const arrive = reserve ? quand : arrivee(o.porte(), quand);
    const texte = moi.deposer_support(code, id, reserve ? 'responsables' : 'classe', titre, (fichier ?? lien)!, quand, arrive);
    const support: SupportGarde = { id, par: moi.cle(), quand, arrivee: arrive, titre, fichier, lien, texte, pour: reserve ? [] : undefined };
    garder([...tous(), support], { supportEnAttente: undefined });
    diffuser(support, texte);
    confierLesFichiers();
  };

  return {
    ...envoyes,
    /// Le dernier déposé d'abord.
    enVigueur: () => enVigueur().sort((a, b) => b.quand - a.quand),
    preparer,
    annulerLeSupport,
    direTout: () => dire(tous()),
    manquants: () => enVigueur().flatMap((s) => (s.fichier && !s.arrive ? [s.fichier] : [])),
    /// Dit ceux dont le fichier est sur cet appareil.
    fichiersLa: (la: (fichier: string) => boolean) => {
      const supports = noterCeuxQuiSontLa(coeur, tous(), la);
      if (supports) garder(supports);
    },
    /// À l'ouverture : les fichiers qui n'étaient pas partis en entier, puis ce que les relais vont
    /// effacer, l'un après l'autre.
    reprendre: async () => {
      confierLesFichiers();
      for (const s of enVigueur()) if (enCours(s) && (s.lien || s.arrive)) await entretenir(s);
    },
    chaqueSeconde: () => {
      deposerALHeure();
      envoyes.retirerALHeure();
    },
  };
}
