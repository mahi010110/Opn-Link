// L'appel d'une classe, chez le responsable qui l'a lancé. S'il a plusieurs appareils, chacun tient le même appel :
// il note ce qu'il voit, le dit aux autres (mon-fil.ts), et n'importe lequel le clôt. Un seul répond aux apprenants
// et partage la feuille : celui qui a lancé l'appel, puis celui qui l'a clos. Les autres le suivent, et prennent sa
// suite s'il ne répond plus. Un téléphone s'endort dès qu'il est dans une poche.

import type { Appel, CoeurEntier } from './coeur';
import type { ContexteEntier } from './contexte';
import { pareil } from './creneaux';
import { type ClasseGardee, appelGarde, garderAppel, plusieursAppareils } from './etat';
import { type FeuilleGardee, sansVerifier } from './feuilles';
import { boiteLue, envoyer } from './lettres';
import { type DUnAppel, MON_FIL, direAuxMiens } from './mon-fil';
import { annoncerLAppel } from './publier';
import { codeDe } from './textes';
import { dateIso, demiJournee } from './vue';

// Une présence arrive à tous les appareils du formateur. Passé ce temps, si celui qui tient l'appel ne l'a pas dite,
// un autre la juge.
const LAISSER_REPONDRE_MS = 5000;
// De même pour la feuille, qui part dès que la clôture ne s'annule plus.
const SANS_FEUILLE_MS = 120_000;
const DIRE_CHAQUE_MS = 1000;
/// Le temps, à l'ouverture, de joindre un relais.
const HORS_LIGNE_MS = 5000;

export interface PourLAppel {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  /// Les apprenants, une ligne chacun, comme le cœur les inscrit à la feuille.
  inscrits: () => string;
  /// Où répondre à un apprenant de la classe.
  boite: (cle: string) => string | undefined;
  monNom: () => string;
  /// Les feuilles closes que connaît cet appareil.
  feuilles: () => FeuilleGardee[];
  /// Un autre appel prend la place de celui-ci : s'il est clos, sa feuille part sans attendre.
  partager: (appel: Appel) => void;
  /// Quelqu'un vient de signer.
  aSigne: (cle: string) => void;
  /// Un autre appareil a changé l'appel. `rouvert` : il vient d'annuler la clôture.
  aChange: (rouvert: boolean) => void;
  /// L'appareil qui a clos ne répond plus : ce que fait une clôture se fait d'ici.
  prendreLaSuite: (appel: Appel) => void;
}

const lignesDe = (journal: string): string[] => journal.split('\n').slice(1);
const sorteDe = (ligne: string): string => ligne.split('\t')[2];
const heureDe = (ligne: string): number => Number(ligne.split('\t')[1]);
/// Ce qui ferme, rouvre ou corrige la feuille, dans l'ordre.
const tours = (journal: string): string[] => lignesDe(journal).filter((l) => ['cloture', 'reouverture', 'correction'].includes(sorteDe(l)));
const finDe = (presence: string): string => presence.slice(-16);

export function lAppelEnCours(o: PourLAppel) {
  const { coeur, relais, moi } = o.ctx;
  const { code } = o.classe();
  const ouvertA = Date.now();
  const garde = appelGarde(code);
  let appel = garde ? coeur.Appel.relire(garde.journal, garde.secret ?? undefined, moi) : undefined;
  /// La fin des présences qui ont eu leur réponse.
  let repondues = garde?.repondues ?? [];
  let suivi = garde?.suivi;
  /// Les lignes notées ici que les autres appareils ne savent pas encore.
  let aDire = garde?.aDire ?? [];
  /// Celles qu'un appareil a notées, et que la feuille close n'a pas.
  let tropTard = garde?.tropTard ?? [];

  const sauver = () => {
    const siNonVide = (lignes: string[]) => (lignes.length ? lignes : undefined);
    if (appel) garderAppel(code, { journal: appel.journal(), secret: appel.secret(), repondues, suivi, aDire: siNonVide(aDire), tropTard: siNonVide(tropTard) });
  };
  /// Un autre appareil le tient.
  const leSuit = () => !!suivi && plusieursAppareils();
  /// Ce que cet appareil sait de ce que les autres ont noté pendant qu'il était fermé.
  const sait = (): 'tout' | 'pas-encore' | 'sans-reseau' => {
    if (!plusieursAppareils()) return 'tout';
    if (relais.ouvert) return boiteLue(relais) && relais.aLu(MON_FIL) ? 'tout' : 'pas-encore';
    return Date.now() - ouvertA < HORS_LIGNE_MS ? 'pas-encore' : 'sans-reseau';
  };
  const aJour = () => sait() !== 'pas-encore';
  /// Cet appareil connaît sa feuille : elle est partie.
  const partagee = (a: Appel) => o.feuilles().some((f) => f.empreinte === a.empreinte());

  const versLaSalle = () => {
    const [presents, inscrits] = appel!.compte();
    envoyer(coeur, relais, moi.boite(), { v: 1, t: 'compte', seance: appel!.seance(), presents, inscrits });
  };
  // Les apprenants l'apprennent sur le fil de la classe : leur téléphone montre « L'appel est ouvert », puis clos.
  const annoncer = () => {
    const { fil } = o.classe();
    if (fil) annoncerLAppel(coeur, relais, fil, appel!.annonce(fil, Date.now()));
  };
  /// L'appel entier, à ses autres appareils : il vient de s'ouvrir, de se clore, ou de se rouvrir.
  const toutDire = () => {
    aDire = [];
    sauver();
    direAuxMiens(o.ctx, { t: 'appel', code, journal: appel!.journal(), secret: appel!.secret() });
  };
  // Toute une classe signe en une minute : ce qui se note part une fois par seconde au plus.
  let ditA = 0;
  const direLesLignes = () => {
    if (!aDire.length || Date.now() - ditA < DIRE_CHAQUE_MS) return;
    ditA = Date.now();
    direAuxMiens(o.ctx, { t: 'lignes', code, lance: sansVerifier(appel!.journal()).quand, lignes: aDire });
    aDire = [];
    sauver();
  };
  const noter = (geste: (a: Appel) => void) => {
    const a = appel!;
    const [avant, [presents]] = [lignesDe(a.journal()).length, a.compte()];
    geste(a);
    if (plusieursAppareils()) aDire = [...aDire, ...lignesDe(a.journal()).slice(avant)];
    sauver();
    direLesLignes();
    if (a.compte()[0] !== presents) versLaSalle();
  };

  /// Juge une présence, à l'heure où elle est arrivée ici. Rend le code de l'erreur si elle ne compte pas.
  const repondre = (presence: string, voie: 'reseau' | 'qr', arrivee = Date.now()): string | undefined => {
    let cle: string;
    try {
      cle = coeur.cle_de_la_presence(presence);
    } catch (e) {
      return codeDe(e);
    }
    // Chaque responsable de chaque classe reçoit les présences : seul celui qui tient l'appel de la séance répond.
    // La feuille dit « appel clos » avant de regarder la séance : on la regarde ici.
    if (!appel) return 'appel-clos';
    const seance = appel.seance();
    if (coeur.seance_de_la_presence(presence) !== seance) return 'autre-seance';
    // Les relais redonnent les présences de la semaine à chaque ouverture : chacune a une réponse.
    const fin = finDe(presence);
    if (voie === 'reseau' && repondues.includes(fin)) return undefined;
    const boite = o.boite(cle);
    if (boite) repondues = [...repondues.filter((x) => x !== fin), fin];
    const sienne = () => appel!.lignes().find((l) => l.cle === cle && l.etat === 'present');
    try {
      noter((a) => {
        if (a.recevoir(presence, voie, arrivee) === 'nouvelle') o.aSigne(cle);
      });
    } catch (e) {
      sauver();
      // Déjà comptée, par le QR de son écran ou à la main, elle ne se refuse pas une fois l'appel clos.
      if (!sienne()) {
        if (boite) envoyer(coeur, relais, boite, { v: 1, t: 'refus', seance, raison: codeDe(e), de: moi.cle(), presence });
        return codeDe(e);
      }
    }
    const ligne = sienne();
    if (boite && ligne) envoyer(coeur, relais, boite, { v: 1, t: 'recu', seance, quand: ligne.quand, par: o.monNom() });
    return undefined;
  };

  // Les présences qu'un autre appareil compte peut-être déjà, et quand elles sont arrivées ici. À l'ouverture, celles
  // de tout l'appel arrivent d'un coup : jugées avant de savoir ce que l'autre a compté, leur code serait périmé.
  const attendent = new Map<string, number>();
  const jugerCellesQuiAttendent = (toutes = false) => {
    for (const [presence, arrivee] of attendent) {
      if (!toutes && (!aJour() || Date.now() - arrivee < LAISSER_REPONDRE_MS)) continue;
      attendent.delete(presence);
      // Une fois l'appel clos, seul celui qui l'a clos répond aux retardataires.
      if (!leSuit() || !appel?.close()) repondre(presence, 'reseau', arrivee);
    }
  };

  /// Reprend les lignes d'un autre journal que cet appareil n'a pas, chacune à son heure. Rend vrai s'il y en a.
  const rejouer = (lignes: string[]): boolean => {
    let neuf = false;
    for (const ligne of lignes) {
      const [, quand, sorte, premier, second] = ligne.split('\t');
      const signe = sorte === 'presence' || sorte === 'ici';
      if (!signe && sorte !== 'retard' && sorte !== 'depart') continue;
      const cle = sorte === 'presence' ? coeur.cle_de_la_presence(second) : premier;
      if (sorte === 'presence') {
        attendent.delete(second);
        repondues = [...repondues.filter((x) => x !== finDe(second)), finDe(second)];
      }
      const ici = appel!.lignes().find((l) => l.cle === cle);
      // La première signature compte, et la dernière heure notée.
      const connue = signe
        ? ici?.etat === 'present'
        : lignesDe(appel!.journal()).some((l) => sorteDe(l) === sorte && l.split('\t')[3] === cle && heureDe(l) >= Number(quand));
      if (!ici || connue || tropTard.includes(ligne)) continue;
      neuf = true;
      if (appel!.close()) {
        tropTard = [...tropTard, ligne];
        continue;
      }
      if (sorte === 'presence') appel!.recevoir(second, premier, Number(quand));
      else if (sorte === 'ici') appel!.signer_ici(cle, Number(quand));
      else if (sorte === 'retard') appel!.noter_retard(cle, Number(second), Number(quand));
      else appel!.noter_depart(cle, Number(second), Number(quand));
      if (signe) o.aSigne(cle);
    }
    return neuf;
  };

  /// Le même appel, vu d'un autre appareil. L'un des deux journaux sert de base, et ce que l'autre a de plus s'y
  /// ajoute. Rend vrai si la base est celui qui arrive.
  const leSienDAbord = (journal: string, estUneFeuille: boolean): boolean => {
    const [ici, la] = [tours(appel!.journal()), tours(journal)];
    const [dernierIci, dernierLa] = [ici[ici.length - 1], la[la.length - 1]];
    if (!dernierLa || ici.includes(dernierLa)) return false;
    if (!dernierIci || la.includes(dernierIci)) return true;
    // Clos deux fois sans se le dire. Une feuille partagée ne change plus (règle 5), et la première clôture compte.
    if (partagee(appel!)) return false;
    return estUneFeuille || heureDe(dernierLa) < heureDe(dernierIci);
  };
  const reunir = (journal: string, estUneFeuille: boolean) => {
    const etaitClos = appel!.close();
    const sien = leSienDAbord(journal, estUneFeuille);
    const miennes = [...lignesDe(appel!.journal()), ...tropTard];
    if (sien) [appel, suivi, tropTard] = [coeur.Appel.relire(journal, appel!.secret(), moi), true, []];
    if (!rejouer([...lignesDe(journal), ...(sien ? miennes : [])]) && !sien) return;
    sauver();
    o.aChange(etaitClos && !appel!.close());
    if (appel!.close()) reentendre();
  };

  /// Un appel lancé sur un autre appareil prend la place de celui d'avant.
  const suivre = (journal: string, secret: string | undefined) => {
    const [la, neuf] = [sansVerifier(journal), coeur.Appel.relire(journal, secret, moi)];
    // Sa feuille est déjà ici : c'est sa clôture qui n'est pas arrivée.
    if (!neuf.close() && o.feuilles().some((f) => f.par === la.par && pareil(f, la))) return;
    if (appel) o.partager(appel);
    [appel, repondues, suivi, aDire, tropTard] = [neuf, [], true, [], []];
    rejouer(lignesDe(journal));
    sauver();
    o.aChange(false);
    reentendre();
  };

  // Ce qui se dit d'un appel que cet appareil n'a pas encore : les relais rendent le plus récent d'abord.
  let enAvance: DUnAppel[] = [];
  /// Ce qu'un autre de ses appareils dit d'un appel.
  const entendre = (mot: DUnAppel): void => {
    const lance = mot.t === 'lignes' ? mot.lance : sansVerifier(mot.journal).quand;
    const ici = appel ? sansVerifier(appel.journal()).quand : 0;
    if (lance < ici) return;
    if (mot.t === 'appel') {
      if (lance === ici) reunir(mot.journal, false);
      // Un appel encore ouvert où quelqu'un a signé garde sa place : il se clôt d'abord.
      else if (appel && !appel.close() && appel.compte()[0]) enAvance.push(mot);
      else suivre(mot.journal, mot.secret);
    } else if (lance > ici) enAvance.push(mot);
    else if (rejouer(mot.lignes)) {
      sauver();
      o.aChange(false);
    }
  };
  const reentendre = () => {
    const mots = enAvance;
    enAvance = [];
    mots.forEach(entendre);
  };

  /// Depuis quand une clôture faite ailleurs attend sa feuille.
  let sansFeuilleDepuis = 0;

  return {
    appel: () => appel,
    sait,
    aJour,
    entendre,
    lancer: () => {
      if (appel) o.partager(appel);
      const maintenant = Date.now();
      appel = coeur.Appel.ouvrir(code, dateIso(maintenant), demiJournee(maintenant, o.porte().apres_midi), moi, o.inscrits(), maintenant);
      [repondues, suivi, tropTard] = [[], undefined, []];
      envoyer(coeur, relais, moi.boite(), { v: 1, t: 'appel', code, journal: appel.journal(), secret: appel.secret()! });
      toutDire();
      annoncer();
    },
    /// Une présence arrivée par le réseau.
    recevoir: (presence: string) => {
      if (leSuit() || !aJour()) attendent.set(presence, Date.now());
      else repondre(presence, 'reseau');
    },
    /// Une présence lue sur l'écran d'un apprenant. Rend le code de l'erreur si elle ne compte pas.
    lireSonQr: (presence: string) => repondre(presence, 'qr'),
    signerIci: (cle: string) => noter((a) => a.signer_ici(cle, Date.now())),
    noterRetard: (cle: string) => noter((a) => a.noter_retard(cle, Date.now(), Date.now())),
    noterDepart: (cle: string) => noter((a) => a.noter_depart(cle, Date.now(), Date.now())),
    /// Rend l'appel clos : un autre, lancé ailleurs et qui l'attendait, prend aussitôt sa place.
    clore: (): Appel => {
      jugerCellesQuiAttendent(true);
      const clos = appel!;
      const [presents, absents] = clos.clore(Date.now());
      suivi = undefined;
      envoyer(coeur, relais, moi.boite(), { v: 1, t: 'clos', seance: clos.seance(), presents, absents, quand: Date.now() });
      toutDire();
      annoncer();
      reentendre();
      return clos;
    },
    annuler: () => {
      appel!.annuler_cloture(Date.now());
      const aReprendre = tropTard;
      [suivi, tropTard] = [undefined, []];
      rejouer(aReprendre);
      envoyer(coeur, relais, moi.boite(), { v: 1, t: 'reouvert', seance: appel!.seance() });
      toutDire();
      annoncer();
      versLaSalle();
    },
    /// La feuille de cet appel vient d'être corrigée ici.
    corrigee: (journal: string) => {
      if (!appel || !journal.startsWith(`${appel.journal()}\n`)) return;
      appel = coeur.Appel.relire(journal, appel.secret(), moi);
      sauver();
    },
    /// Une feuille est arrivée dans la boîte, où n'importe qui peut écrire. Celle de cet appel ne compte que si le
    /// formateur l'a signée : elle vient alors d'un autre de ses appareils.
    feuilleArrivee: (journal: string) => {
      if (!appel || journal === appel.journal() || lignesDe(journal)[0] !== lignesDe(appel.journal())[0]) return;
      try {
        if (!coeur.Appel.relire(journal, undefined, moi).close()) return;
      } catch {
        return;
      }
      reunir(journal, true);
    },
    /// L'appel dont la feuille part d'ici, quand sa clôture ne s'annule plus. Une annulation faite sur un autre
    /// appareil a le temps d'arriver.
    aPartager: (): Appel | undefined => {
      if (leSuit() || !aJour()) return undefined;
      return !plusieursAppareils() || appel?.definitive(Date.now() - LAISSER_REPONDRE_MS) ? appel : undefined;
    },
    /// Les absents d'une feuille close dont un appareil avait la signature.
    signesTropTard: (): string[] =>
      tropTard.flatMap((ligne) => {
        const [, , sorte, premier, second] = ligne.split('\t');
        return sorte === 'presence' ? [coeur.cle_de_la_presence(second)] : sorte === 'ici' ? [premier] : [];
      }),
    chaqueSeconde: () => {
      jugerCellesQuiAttendent();
      direLesLignes();
      const attend = leSuit() && aJour() && appel!.definitive(Date.now()) && !partagee(appel!);
      sansFeuilleDepuis = attend ? sansFeuilleDepuis || Date.now() : 0;
      if (!attend || Date.now() - sansFeuilleDepuis < SANS_FEUILLE_MS) return;
      suivi = undefined;
      sauver();
      o.prendreLaSuite(appel!);
    },
  };
}
