// Les demandes, chez les responsables : ce qu'ils demandent à la classe ou à quelques apprenants, et ce
// que chacun a répondu. Chacun reçoit toutes les réponses, et son appareil rend un reçu tout seul, qui
// ne dit pas si quelqu'un les a ouvertes (règle 3).

import type { CoeurEntier } from './coeur';
import { arrivee } from './creneaux';
import { enCours, garderDeQuoiLire, lireUneDemande } from './documents';
import { ANNULER_MS, type PourLesEnvois, lesEnvoyes, lesReponses } from './envoyes';
import type { DemandeEnAttente, DemandeGardee, Redemande, ReponseRecue } from './etat';
import { type Recue, TRENTE_JOURS, TROIS_SEMAINES_MS, envoyerPourUnMois } from './lettres';
import { publierSurLeFil } from './publier';

/// Une photo ou un PDF, ce que l'app sait montrer. Le reste ne se garde pas.
const LISIBLES = ['image/jpeg', 'application/pdf'];

export type DemandesEnvoyees = ReturnType<typeof lesDemandesEnvoyees>;

/// Passé trente jours, le fichier d'une réponse a quitté les relais : il ne vient plus tout seul.
export const nArrivePlus = (r: ReponseRecue): boolean => !r.arrive && Date.now() - r.partie > TRENTE_JOURS * 1000;

export function lesDemandesEnvoyees(o: PourLesEnvois) {
  const { coeur, relais, moi } = o.ctx;
  const envoyes = lesEnvoyes<DemandeGardee>(o, {
    nom: 'demandes',
    dans: (c) => c.demandesSuivies,
    avec: (demandesSuivies) => ({ demandesSuivies }),
    lire: lireUneDemande,
    lettre: (demande) => ({ v: 1, t: 'demande-suivie', code: o.classe().code, demande }),
  });
  const { tous, un, garder, changer, attendre, dire, destinataires, diffuser } = envoyes;

  /// On lui a redemandé sa réponse, et il n'en a pas envoyé d'autre depuis. Une demande retirée
  /// n'attend plus rien : sa réponse d'avant compte.
  const redemandee = (d: DemandeGardee, cle: string): Redemande | undefined =>
    d.retrait ? undefined : (d.redemandes ?? []).filter((r) => r.cle === cle && r.reponse >= (d.reponses?.[cle]?.quand ?? 0)).sort((a, b) => b.quand - a.quand)[0];

  // Ce qu'un responsable écrit à un apprenant le nomme : renvoyé à un autre, ça ne compte pas.
  const ecrireA = (cle: string, quoi: object, quand: number) => moi.ecrire_aux_responsables(o.classe().code, JSON.stringify({ v: 1, ...quoi, cle }), quand);

  const reponses = lesReponses(o, envoyes, {
    attendUneReponse: () => true,
    aRepondu: (d, cle) => !!d.reponses?.[cle] && !redemandee(d, cle),
    relance: (d, quand) => ({ cle }) => ({ v: 1, t: 'relance-demande', code: o.classe().code, demande: d.texte, lettre: ecrireA(cle, { t: 'relance', demande: d.id }, quand) }),
  });

  const preparer = (demande: Omit<DemandeEnAttente, 'part'>) => attendre({ demandeEnAttente: { ...demande, part: Date.now() + ANNULER_MS } });
  /// Annuler rend ce qui allait partir.
  const annulerLaDemande = (): DemandeEnAttente | undefined => {
    const attente = o.classe().demandeEnAttente;
    attendre({ demandeEnAttente: undefined });
    return attente;
  };
  const envoyerALHeure = () => {
    const { code, fil, demandeEnAttente: attente } = o.classe();
    if (!attente || Date.now() < attente.part || !fil) return;
    const { titre, precision, pour, avant } = attente;
    const id = coeur.nouvel_identifiant();
    const quand = Date.now();
    const arrive = arrivee(o.porte(), quand);
    const texte = moi.demander(code, id, pour ? 'personnes' : 'classe', avant, titre, precision, quand, arrive);
    garder([...tous(), { id, par: moi.cle(), quand, arrivee: arrive, avant, titre, precision, texte, pour }], { demandeEnAttente: undefined });
    diffuser(un(id)!, texte);
  };

  const changerLaReponse = (id: string, cle: string, change: (r: ReponseRecue) => ReponseRecue) => changer(id, (d) => ({ ...d, reponses: { ...d.reponses, [cle]: change(d.reponses![cle]) } }));
  // Un reçu part quand tout est là, la réponse et son fichier. Les relais redonnent les réponses du mois
  // à chaque ouverture : il ne repart que si l'apprenant a renvoyé la sienne depuis, faute de l'avoir eu.
  const rendreLesRecus = () => {
    for (const d of tous()) {
      for (const { cle, boite } of destinataires(d)) {
        const r = d.reponses?.[cle];
        if (!r || r.rendu === r.partie || (r.fichier && !r.arrive)) continue;
        envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'recu-reponse', code: o.classe().code, lettre: ecrireA(cle, { t: 'recu', demande: d.id, reponse: r.quand }, Date.now()) });
        changerLaReponse(d.id, cle, (x) => ({ ...x, rendu: x.partie }));
      }
    }
  };
  /// La plus récente compte, et seulement d'un apprenant à qui la demande est faite.
  const recevoirUneReponse = ({ reponse, quand: partie }: Recue<'reponse'>): boolean => {
    let lue: ReturnType<CoeurEntier['lire_reponse']>;
    try {
      lue = coeur.lire_reponse(o.classe().code, reponse);
    } catch {
      return true; // Mal signée, ou faite pour une autre classe.
    }
    const { demande: id, de: cle, quand, texte: mot, fichier } = lue;
    const d = un(id);
    if (!d || !destinataires(d).some((a) => a.cle === cle)) return false;
    const sorte = fichier && coeur.lire_fichier(fichier).sorte;
    if (sorte && !LISIBLES.includes(sorte)) return true;
    const deja = d.reponses?.[cle];
    if (deja && (quand < deja.quand || (quand === deja.quand && partie <= deja.partie))) return true;
    if (sorte === 'application/pdf') garderDeQuoiLire();
    const { arrive, rendu } = deja?.quand === quand ? deja : { arrive: undefined, rendu: undefined };
    changer(id, (x) => ({ ...x, reponses: { ...x.reponses, [cle]: { quand, mot, fichier, arrive, partie, rendu } } }));
    rendreLesRecus();
    return true;
  };

  /// Redemande sa réponse à quelqu'un, avec un mot qui dit ce qui ne va pas.
  const redemander = (id: string, cle: string, mot: string) => {
    const d = un(id);
    const qui = d && destinataires(d).find((a) => a.cle === cle);
    const r = d?.reponses?.[cle];
    if (!qui || !r || redemandee(d, cle)) return;
    const quand = Date.now();
    const redemande: Redemande = { par: moi.cle(), quand, cle, reponse: r.quand, mot, arrivee: arrivee(o.porte(), quand) };
    const lettre = ecrireA(cle, { t: 'relance', demande: id, reponse: r.quand, mot, arrivee: redemande.arrivee }, quand);
    envoyerPourUnMois(coeur, relais, qui.boite, { v: 1, t: 'relance-demande', code: o.classe().code, demande: d.texte, lettre }, redemande.arrivee);
    changer(id, (x) => ({ ...x, redemandes: [...(x.redemandes ?? []), redemande] }));
    dire([un(id)!]);
  };

  const recues = () => tous().flatMap((d) => Object.values(d.reponses ?? {}));
  return {
    ...envoyes,
    ...reponses,
    relancer: (id: string) => void reponses.relancer(id),
    redemandee,
    redemander,
    enVigueur: () => tous().filter((d) => !d.retrait).sort((a, b) => b.quand - a.quand),
    /// Celles qu'on a retirées après une réponse : ce que chacun a envoyé reste.
    retires: () => tous().filter((d) => d.retrait && Object.keys(d.reponses ?? {}).length).sort((a, b) => b.quand - a.quand),
    recevoirUneReponse,
    preparer,
    annulerLaDemande,
    direTout: () => dire(tous()),
    manquants: () => recues().flatMap((r) => (r.fichier && !r.arrive && !nArrivePlus(r) ? [r.fichier] : [])),
    /// Dit celles dont le fichier est sur cet appareil.
    fichiersLa: (la: (fichier: string) => boolean) => {
      const ici = (r: ReponseRecue) => (r.fichier && la(r.fichier)) || undefined;
      if (recues().some((r) => r.arrive !== ici(r))) {
        garder(tous().map((d) => ({ ...d, reponses: d.reponses && Object.fromEntries(Object.entries(d.reponses).map(([cle, r]) => [cle, { ...r, arrive: ici(r) }])) })));
      }
      rendreLesRecus();
    },
    /// Une fois par jour : ce que la classe doit encore faire, et que les relais vont effacer, repart
    /// sur le fil.
    entretenir: () => {
      const { fil } = o.classe();
      if (!fil) return;
      for (const d of tous()) if (!d.pour && enCours(d) && Date.now() - d.quand > TROIS_SEMAINES_MS) publierSurLeFil(coeur, relais, fil, d.texte, d.arrivee);
    },
    chaqueSeconde: () => {
      envoyerALHeure();
      envoyes.retirerALHeure();
    },
  };
}
