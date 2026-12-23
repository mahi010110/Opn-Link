// La documentation de la classe, chez les responsables : les supports que chacun dépose, un fichier ou
// un lien, pour toute la classe ou pour les responsables seulement. Un support réservé ne passe que
// dans leurs lettres.

import { fichiersConfies } from './confier';
import { arrivee } from './creneaux';
import { lireUnSupport, noterCeuxQuiSontLa } from './documents';
import { ANNULER_MS, type PourLesEnvois, lesEnvoyes } from './envoyes';
import type { SupportEnAttente, SupportGarde } from './etat';

export type Supports = ReturnType<typeof lesSupports>;

export function lesSupports(o: PourLesEnvois) {
  const { coeur, relais, moi } = o.ctx;
  const envoyes = lesEnvoyes<SupportGarde>(o, {
    nom: 'supports',
    dans: (c) => c.supports,
    avec: (supports) => ({ supports }),
    lire: lireUnSupport,
  });
  const { tous, garder, attendre, dire, diffuser } = envoyes;
  const enVigueur = () => tous().filter((s) => !s.retrait);

  const confies = fichiersConfies(coeur, relais, (fichier, publie) => garder(tous().map((s) => (s.fichier === fichier ? { ...s, publie } : s))));
  const confierLesFichiers = () => {
    for (const s of enVigueur()) if (s.fichier && s.par === moi.cle() && !s.publie) void confies.confier(s.fichier, s.arrivee);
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
    /// À l'ouverture : les fichiers qui n'étaient pas partis en entier.
    reprendre: confierLesFichiers,
    /// Une fois par jour : les fichiers réservés que les relais vont effacer. Un nouvel adjoint les
    /// attendra.
    entretenir: async () => {
      for (const { pour, fichier, arrive, publie = 0, arrivee } of enVigueur()) if (pour && fichier && arrive) await confies.redonner(fichier, Math.max(publie, arrivee), arrivee);
    },
    chaqueSeconde: () => {
      deposerALHeure();
      envoyes.retirerALHeure();
    },
  };
}
