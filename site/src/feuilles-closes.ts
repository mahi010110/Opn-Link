// Les feuilles closes, chez les responsables. Celui qui a tenu l'appel envoie le journal aux autres
// quand sa clôture ne s'annule plus, et dépose son empreinte au registre public. Chacun vérifie la
// feuille et la garde en entier, avec ce qui la prouve, dans une base à elle : une année de feuilles
// ne tiendrait pas dans localStorage. Lui seul corrige sa feuille, qui repart alors aux mêmes endroits.

import type { Appel, CoeurEntier } from './coeur';
import { empreinteDe } from './coffre';
import type { ContexteEntier } from './contexte';
import { type Creneau, enTexte, pareil, plusJours } from './creneaux';
import { type ClasseGardee, type Correction, type CorrectionEnAttente, plusieursAppareils } from './etat';
import { type FeuilleEntiere, type FeuilleGardee, type FeuilleProuvee, type PreuveDuRegistre, avecLaFeuille, dejaGardee, huitSemainesAvant, lireFeuille, sansVerifier } from './feuilles';
import { type Lettre, envoyerPourUnMois } from './lettres';
import { magasin } from './magasin';
import { direAuxMiens } from './mon-fil';
import { direLaPreuve } from './partage';
import { completer, deposer, estComplete } from './registre';
import { dateIso } from './vue';

const ANNULER_MS = 30_000;
const UNE_MINUTE_MS = 60_000;
const UNE_HEURE_MS = 3_600_000;
const DIX_ANS = 3_653;

export interface PourLesFeuilles {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  /// Garde la classe sur cet appareil.
  noter: (c: ClasseGardee) => void;
  /// À garder avec une feuille qui change pour ces apprenants : leurs tuteurs l'apprennent.
  auxTuteurs: (cles: string[]) => Partial<ClasseGardee>;
  /// Où écrire à un apprenant de la classe.
  boite: (cle: string) => string | undefined;
  /// Une feuille d'ici vient d'être corrigée : l'écran de l'appel en montre peut-être encore l'ancienne.
  corrigee: (journal: string) => void;
  arrete: () => boolean;
  /// Une feuille ou une preuve est arrivée.
  aChange: () => void;
}

/// La preuve d'une feuille, dans la lettre du responsable qui l'a déposée.
interface LettreDePreuve {
  de: string;
  quand: number;
  contenu: Creneau & { longueur: number; preuve: string };
}

/// Une feuille, à une certaine longueur de son journal.
type Version = Creneau & { par: string; longueur: number };

export type FeuillesCloses = ReturnType<typeof lesFeuillesCloses>;

export function lesFeuillesCloses(o: PourLesFeuilles) {
  const { coeur, relais, moi } = o.ctx;
  const entieres = magasin<FeuilleEntiere>('feuilles');
  const toutes = (): FeuilleGardee[] => o.classe().feuilles ?? [];
  const cleDe = (c: Creneau & { par: string }) => `${o.classe().code} ${enTexte(c)} ${c.par}`;
  const datees = async () => {
    const { code } = o.classe();
    return (await entieres.cles()).filter((cle) => cle.startsWith(`${code} `)).map((cle) => ({ cle, date: cle.split(' ')[1] }));
  };
  const responsable = (cle: string) => o.porte().responsables.some((r) => r.cle === cle);
  // Cet appareil a une version de ces feuilles qui n'est pas exportée.
  const repere = (f: Creneau & { par: string }) => `${enTexte(f)} ${f.par}`;
  const aExporter = (feuilles: (Creneau & { par: string })[]): Partial<ClasseGardee> => {
    const { exports } = o.classe();
    return { exports: { ...exports, reste: [...new Set([...(exports?.reste ?? []), ...feuilles.map(repere)])] } };
  };
  // Un autre appareil de la personne dit parfois ce qu'il a exporté avant que la feuille arrive ici.
  const exporteesEnAvance = new Map<string, number>();
  /// Ces feuilles sont dans les fichiers du centre. Une version plus longue, arrivée entre-temps, n'y est pas.
  const sontExportees = (feuilles: Version[], quand: number) => {
    const depassee = (f: Version) => toutes().some((x) => x.par === f.par && pareil(x, f) && x.longueur > f.longueur);
    const faites = new Set(feuilles.filter((f) => !depassee(f)).map(repere));
    const { exports } = o.classe();
    o.noter({ ...o.classe(), exports: { reste: (exports?.reste ?? []).filter((x) => !faites.has(x)), quand: Math.max(exports?.quand ?? 0, quand) } });
  };

  // Une feuille et sa preuve peuvent arriver ensemble : chacune lit ce qui est gardé et y ajoute, l'une
  // après l'autre.
  let file: Promise<unknown> = Promise.resolve();
  const aSonTour = <T>(geste: () => Promise<T>): Promise<T> => {
    const fait = file.then(geste);
    file = fait.catch(() => {});
    return fait;
  };

  /// Garde ce journal s'il continue celui qu'on a (règle 5), et rend la feuille telle qu'elle est gardée.
  const garder = async (journal: string, porte: string): Promise<FeuilleEntiere | undefined> => {
    const lue = sansVerifier(journal);
    const avant = await entieres.lire(cleDe(lue));
    if (avant && avant.longueur >= lue.longueur) return avant;
    if (avant && !journal.startsWith(`${avant.journal}\n`)) return undefined;
    const f = lireFeuille(coeur, o.classe().code, journal);
    if (!f) return undefined;
    const entiere = { ...f, journal, porte: avant?.porte ?? porte, preuves: avant?.preuves ?? [] };
    await entieres.garder([[cleDe(f), entiere]]);
    return entiere;
  };
  /// Ce qu'elle dit de chacun, pour les écrans de tous les jours.
  const legere = ({ journal: _j, porte: _p, preuves, ...f }: FeuilleEntiere): FeuilleGardee => ({ ...f, entiere: true, deposee: preuves.find((p) => p.longueur === f.longueur)?.quand });
  const noter = (f: FeuilleEntiere, avec: Partial<ClasseGardee> = {}) => o.noter({ ...o.classe(), ...avec, feuilles: avecLaFeuille(toutes(), legere(f)) });
  const prevoir = (feuille: string, quand?: number) => ({
    auRegistre: [...(o.classe().auRegistre ?? []).filter((a) => a.feuille !== feuille), ...(quand === undefined ? [] : [{ feuille, quand }])],
  });

  const auxAutres = ({ journal, porte }: FeuilleEntiere) => {
    const { code } = o.classe();
    for (const r of o.porte().responsables) {
      if (r.cle !== moi.cle() || plusieursAppareils()) envoyerPourUnMois(coeur, relais, r.boite, { v: 1, t: 'feuille', code, journal, porte });
    }
  };
  /// Une version neuve d'une feuille d'ici part aux autres responsables et au registre public, et les
  /// tuteurs de ces apprenants l'apprennent.
  const diffuser = (f: FeuilleEntiere, cles: string[], avec: Partial<ClasseGardee> = {}) => {
    auxAutres(f);
    noter(f, { ...avec, ...aExporter([f]), ...o.auxTuteurs(cles), ...prevoir(cleDe(f), Date.now()) });
    o.aChange();
  };
  // Appelé chaque seconde : une feuille ne se partage qu'une fois. Passé huit semaines, seule la base
  // sait encore qu'elle l'a été.
  let partagee = '';
  const partager = (appel: Appel) => {
    if (!appel.close() || appel.empreinte() === partagee) return;
    partagee = appel.empreinte();
    const journal = appel.journal();
    if (dejaGardee(toutes(), journal)) return;
    const { porte } = o.classe();
    void aSonTour(async () => {
      if (sansVerifier(journal).date < huitSemainesAvant() && (await entieres.lire(cleDe(sansVerifier(journal))))) return;
      const f = await garder(journal, porte);
      if (f && !o.arrete()) diffuser(f, [...Object.keys(f.presents), ...f.absents]);
    });
  };

  // La porte qui voyage avec la feuille est celle de la clôture. Si un chef d'ici ne l'a pas signée,
  // celle de cet appareil la remplace.
  const porteDe = (texte = ''): string => {
    const { code, porte } = o.classe();
    try {
      return responsable(coeur.lire_porte(code, texte).responsables[0].cle) ? texte : porte;
    } catch {
      return porte;
    }
  };
  const recevoir = ({ journal, porte }: Extract<Lettre, { t: 'feuille' }>): boolean => {
    if (dejaGardee(toutes(), journal)) return true;
    // Seul un responsable de la classe tient un appel : la feuille d'un autre ne compte pas.
    if (!responsable(sansVerifier(journal).par)) return false;
    void aSonTour(async () => {
      const f = await garder(journal, porteDe(porte));
      if (!f || o.arrete()) return;
      const avant = toutes().find((x) => x.par === f.par && pareil(x, f));
      const corriges = Object.keys(f.corrections ?? {}).filter((cle) => f.corrections![cle] !== avant?.corrections?.[cle]);
      // L'autre groupe : les absences de ma feuille attendaient la sienne.
      const autreGroupe = !avant && toutes().some((x) => x.par === moi.cle() && pareil(x, f));
      const dejaExportee = f.longueur <= (exporteesEnAvance.get(repere(f)) ?? 0);
      noter(f, { ...aExporter(dejaExportee ? [] : [f]), ...o.auxTuteurs(autreGroupe ? [...Object.keys(f.presents), ...f.absents] : corriges) });
      o.aChange();
      preuvesEnAvance(f);
    });
    return true;
  };

  // Les feuilles gardées avant que l'app note ses exports : aucune ne compte comme exportée.
  void aSonTour(async () => {
    if (o.classe().exports) return;
    const { length } = `${o.classe().code} `;
    const reste = (await datees()).map(({ cle }) => cle.slice(length));
    if (!o.arrete()) o.noter({ ...o.classe(), exports: { reste } });
  });

  // Une correction s'écrit trente secondes après, le temps d'annuler (règle 6). Elle attend sur l'appareil
  // jusqu'à ce que la feuille corrigée y soit gardée : une page fermée trop tôt la finit à l'ouverture.
  const enAttente = () => o.classe().correctionsEnAttente ?? [];
  const correctionEnAttente = (cle: string, c: Creneau) => enAttente().find((x) => x.cle === cle && pareil(x, c));
  const sans = (celle?: CorrectionEnAttente) => ({ correctionsEnAttente: enAttente().filter((x) => x !== celle) });
  const corriger = (cle: string, { date, demi }: Creneau, correction: Correction) => {
    const { correctionsEnAttente } = sans(correctionEnAttente(cle, { date, demi }));
    o.noter({ ...o.classe(), correctionsEnAttente: [...correctionsEnAttente, { cle, date, demi, ...correction, part: Date.now() + ANNULER_MS }] });
  };
  const memeCorrection = (a: Correction | undefined, b: Correction) => a?.present === b.present && a.arrivee === b.arrivee && a.depart === b.depart && a.motif === b.motif;
  const ecrireLaCorrection = async (due: CorrectionEnAttente) => {
    const { cle, present, arrivee, depart, motif } = due;
    const f = await entieres.lire(cleDe({ ...due, par: moi.cle() }));
    let corrigee: FeuilleEntiere | undefined;
    try {
      const appel = coeur.Appel.relire_connue(f!.journal, f!.empreinte, moi);
      if (!memeCorrection(appel.corrections_de(cle).pop(), due)) appel.corriger(cle, present, arrivee, depart, motif, Date.now());
      corrigee = await garder(appel.journal(), f!.porte);
    } catch {
      // Une feuille effacée, une horloge remise en arrière : rien ne s'écrit, et la feuille le montre.
    }
    if (o.arrete()) return;
    const finie = sans(correctionEnAttente(cle, due));
    if (corrigee) {
      o.corrigee(corrigee.journal);
      direALApprenant(due);
      return diffuser(corrigee, [cle], finie);
    }
    o.noter({ ...o.classe(), ...finie });
    o.aChange();
  };
  let sEcrit = false;
  const corrigerALHeure = () => {
    const due = enAttente().find((x) => x.part <= Date.now());
    if (!due || sEcrit) return;
    sEcrit = true;
    void aSonTour(() => ecrireLaCorrection(due)).finally(() => (sEcrit = false));
  };
  /// Ce que l'apprenant et son tuteur sauront d'une demi-journée, une fois ma feuille corrigée. Les deux ne
  /// montrent que huit semaines, et une présence dans l'autre groupe y reste une présence.
  const deviendra = (cle: string, c: Creneau, present: boolean): 'present' | 'absent' | undefined => {
    if (c.date < huitSemainesAvant()) return undefined;
    return present || toutes().some((f) => f.par !== moi.cle() && pareil(f, c) && cle in f.presents) ? 'present' : 'absent';
  };
  /// Le téléphone de l'apprenant l'apprend si sa demi-journée devient ce que dit la feuille.
  const leDitALApprenant = (cle: string, c: Creneau, present: boolean) => deviendra(cle, c, present) === (present ? 'present' : 'absent');
  const direALApprenant = ({ part: _, ...correction }: CorrectionEnAttente) => {
    const boite = o.boite(correction.cle);
    if (!boite || !leDitALApprenant(correction.cle, correction, correction.present)) return;
    const { code } = o.classe();
    const lettre = moi.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'correction', ...correction }), Date.now());
    envoyerPourUnMois(coeur, relais, boite, { v: 1, t: 'correction', code, lettre });
  };

  /// La feuille avec ces preuves, chacune à la place de celle qui date les mêmes lignes.
  const avecSesPreuves = async (cle: string, f: FeuilleEntiere, neuves: PreuveDuRegistre[]): Promise<FeuilleEntiere> => {
    const autres = f.preuves.filter((p) => !neuves.some((n) => n.longueur === p.longueur));
    const prouvee = { ...f, preuves: [...autres, ...neuves].sort((a, b) => a.longueur - b.longueur) };
    await entieres.garder([[cle, prouvee]]);
    return prouvee;
  };
  const garderLaPreuve = (cle: string, preuve: PreuveDuRegistre) =>
    aSonTour(async () => {
      const f = await entieres.lire(cle);
      if (!f) return;
      const prouvee = await avecSesPreuves(cle, f, [preuve]);
      if (o.arrete()) return;
      noter(prouvee);
      o.aChange();
    });
  /// Combien de lignes du journal date cette preuve, ou zéro si elle date autre chose.
  const dateDuJournal = (f: FeuilleEntiere, preuve: string): number => {
    try {
      const appel = coeur.Appel.relire_connue(f.journal, f.empreinte, moi);
      return (appel.ligne_de(coeur.lire_preuve(preuve).empreinte) ?? -1) + 1;
    } catch {
      return 0;
    }
  };
  // Les relais rendent le plus récent d'abord : une preuve arrive souvent avant sa feuille, et l'attend ici.
  const enAvance = new Map<string, LettreDePreuve[]>();
  const preuvesEnAvance = (f: FeuilleEntiere) => {
    const preuves = enAvance.get(cleDe(f)) ?? [];
    enAvance.delete(cleDe(f));
    preuves.forEach(recevoirUnePreuve);
  };
  /// Celui qui a tenu l'appel dit que sa feuille est datée.
  const recevoirUnePreuve = (lettre: LettreDePreuve): void => {
    const { de: par, quand, contenu } = lettre;
    const { date, demi, longueur, preuve } = contenu;
    const ici = toutes().find((f) => f.par === par && pareil(f, { date, demi }));
    if (ici?.deposee && ici.longueur === longueur) return;
    const cle = cleDe({ date, demi, par });
    if (date >= huitSemainesAvant() && (!ici?.entiere || ici.longueur < longueur)) {
      enAvance.set(cle, [...(enAvance.get(cle) ?? []), lettre]);
      return;
    }
    const verifier = async () => {
      const f = await entieres.lire(cle);
      if (!f || f.preuves.some((p) => p.longueur === longueur) || dateDuJournal(f, preuve) !== longueur) return;
      await garderLaPreuve(cle, { texte: preuve, quand, longueur });
      if (!o.arrete()) o.noter({ ...o.classe(), ...prevoir(cle, quand + UNE_HEURE_MS) });
    };
    void verifier();
  };

  /// Dépose une feuille au registre public, ou demande la suite de ses preuves. Rend quand y retourner,
  /// ou rien quand toutes mènent à un bloc.
  const avancerAuRegistre = async (cle: string): Promise<number | undefined> => {
    const f = await entieres.lire(cle);
    if (!f) return undefined;
    if (f.par === moi.cle() && !f.preuves.some((p) => p.longueur === f.longueur)) {
      const quand = Date.now();
      const texte = await deposer(coeur, f.empreinte);
      if (!texte) return Date.now() + UNE_MINUTE_MS;
      const preuve = { texte, quand, longueur: f.longueur };
      await garderLaPreuve(cle, preuve);
      direLaPreuve(o.ctx, o.classe(), f, preuve);
      return quand + UNE_HEURE_MS;
    }
    let derniere = 0;
    for (const p of f.preuves) {
      if (estComplete(coeur, p.texte)) continue;
      const texte = await completer(coeur, p.texte);
      if (texte) await garderLaPreuve(cle, { ...p, texte });
      else derniere = p.quand;
    }
    // En général, le bloc est là dans l'heure. Ensuite, on redemande de plus en plus rarement.
    return derniere ? Date.now() + Math.max(UNE_HEURE_MS, (Date.now() - derniere) / 2) : undefined;
  };
  // La feuille peut encore être déposée, ou une de ses preuves complétée.
  const attendLeRegistre = (f: FeuilleEntiere) => f.preuves.some((p) => !estComplete(coeur, p.texte)) || (f.par === moi.cle() && !f.preuves.some((p) => p.longueur === f.longueur));
  /// Range des feuilles qu'un autre appareil gardait : ceux qui doivent les connaître les connaissent. S'il est à la
  /// même personne, la classe dit déjà lesquelles sont exportées. Sinon, celles qui manquaient ici restent à exporter.
  const ranger = (recues: FeuilleProuvee[], dUnAutre = false): Promise<void> =>
    aSonTour(async () => {
      const complete = (preuves: PreuveDuRegistre[], longueur: number) => preuves.some((p) => p.longueur === longueur && estComplete(coeur, p.texte));
      const rangees: FeuilleEntiere[] = [];
      const manquaient: FeuilleEntiere[] = [];
      for (const { journal, porte, preuves } of recues) {
        if (o.arrete()) return;
        const lue = sansVerifier(journal);
        if (!responsable(lue.par)) continue;
        const { longueur: avant = 0 } = (await entieres.lire(cleDe(lue))) ?? {};
        // Une feuille qui ne se vérifie pas ne se range pas.
        const f = await garder(journal, porteDe(porte));
        if (!f) continue;
        if (f.longueur > avant) manquaient.push(f);
        const neuves = preuves.filter((p) => !complete(f.preuves, p.longueur) && dateDuJournal(f, p.texte) === p.longueur);
        rangees.push(neuves.length ? await avecSesPreuves(cleDe(f), f, neuves) : f);
      }
      if (o.arrete()) return;
      const { auRegistre = [] } = o.classe();
      const prevues = new Set(auRegistre.map((a) => a.feuille));
      const quand = Date.now() + UNE_HEURE_MS;
      const aPrevoir = rangees.filter((f) => !prevues.has(cleDe(f)) && attendLeRegistre(f)).map((f) => ({ feuille: cleDe(f), quand }));
      const { exports } = dUnAutre ? aExporter(manquaient) : o.classe();
      o.noter({ ...o.classe(), exports, auRegistre: [...auRegistre, ...aPrevoir], feuilles: rangees.reduce((liste, f) => avecLaFeuille(liste, legere(f)), toutes()) });
      o.aChange();
      rangees.forEach(preuvesEnAvance);
    });

  const duMois = (mois: string) => entieres.lireTout(`${o.classe().code} ${mois}`);
  /// Les mois où une feuille a changé depuis cette heure, le plus récent d'abord. La dernière ligne d'un journal
  /// est sa clôture, ou une correction.
  const moisDepuis = async (depuis: number): Promise<string[]> => {
    if (!depuis) return [...new Set((await datees()).map((f) => f.date.slice(0, 7)))].sort().reverse();
    const derniere = (journal: string) => Number(journal.slice(journal.lastIndexOf('\n') + 1).split('\t')[1]);
    return [...new Set((await duMois('')).filter((f) => derniere(f.journal) >= depuis).map((f) => f.date.slice(0, 7)))].sort().reverse();
  };

  // Une demande à la fois. Une correction faite pendant ce temps a sa place dans la file : elle y reste.
  let enRoute = false;
  const allerAuRegistre = async () => {
    const due = o.classe().auRegistre?.find((a) => a.quand <= Date.now());
    if (enRoute || !due || !navigator.onLine) return;
    enRoute = true;
    const quand = await avancerAuRegistre(due.feuille).finally(() => (enRoute = false));
    const encore = o.classe().auRegistre?.some((a) => a.feuille === due.feuille && a.quand === due.quand);
    if (encore && !o.arrete()) o.noter({ ...o.classe(), ...prevoir(due.feuille, quand) });
  };

  return {
    toutes,
    recevoir,
    recevoirUnePreuve,
    /// La feuille de cet appel, une fois gardée ici.
    celleDe: (appel: Appel) => toutes().find((f) => f.empreinte === appel.empreinte()),
    /// Les mois qui ont une feuille ici, dans l'ordre : « 2026-11 ».
    mois: async () => [...new Set((await datees()).map((f) => f.date.slice(0, 7)))].sort(),
    duMois,
    /// Corrige ce que dit d'une personne la feuille que cet appareil a signée, dans trente secondes.
    corriger,
    correctionEnAttente,
    /// Passé son heure, une correction est en train de s'écrire.
    annulerLaCorrection: (cle: string, c: Creneau) => {
      const x = correctionEnAttente(cle, c);
      if (x && x.part > Date.now()) o.noter({ ...o.classe(), ...sans(x) });
    },
    deviendra,
    leDitALApprenant,
    moisDepuis,
    /// Ces mois, chacun avec une empreinte : la même chez deux responsables qui ont les mêmes feuilles, datées pareil.
    empreintesDepuis: (depuis: number) =>
      aSonTour(async () => {
        const deLaFeuille = (f: FeuilleEntiere) => `${f.empreinte} ${f.preuves.map((p) => p.longueur).sort((a, b) => a - b)}`;
        const empreinte = async (mois: string) => empreinteDe((await duMois(mois)).map(deLaFeuille).sort().join('\n'));
        return Promise.all((await moisDepuis(depuis)).map(async (mois): Promise<[string, string]> => [mois, await empreinte(mois)]));
      }),
    ranger,
    /// Celles d'un PDF qu'on vient d'enregistrer.
    exportees: (feuilles: FeuilleEntiere[]) => {
      sontExportees(feuilles, Date.now());
      direAuxMiens(o.ctx, { t: 'exportees', code: o.classe().code, feuilles: feuilles.map((f) => `${repere(f)} ${f.longueur}`) });
    },
    /// Celles d'un PDF enregistré sur un autre appareil de la personne.
    exporteesAilleurs: (dites: string[], quand: number) => {
      const versions = dites.map((dite): Version => {
        const [date, demi, par, longueur] = dite.split(' ');
        return { date, demi: demi as Creneau['demi'], par, longueur: Number(longueur) };
      });
      for (const v of versions) exporteesEnAvance.set(repere(v), Math.max(v.longueur, exporteesEnAvance.get(repere(v)) ?? 0));
      sontExportees(versions, quand);
      o.aChange();
    },
    /// À garder avec une absence qu'on vient de justifier : sa feuille ne s'exporte plus pareil.
    justifiee: (cle: string, c: Creneau): Partial<ClasseGardee> => aExporter(toutes().filter((f) => pareil(f, c) && f.absents.includes(cle))),
    /// Renvoie une feuille que j'ai close, quand un responsable l'attend toujours. Les autres la reçoivent
    /// aussi : ils voient la relance, et ne relancent pas.
    renvoyer: (c: Creneau) =>
      aSonTour(async () => {
        const f = await entieres.lire(cleDe({ ...c, par: moi.cle() }));
        if (f && !o.arrete()) auxAutres(f);
      }),
    /// À l'ouverture : une feuille de plus de dix ans s'efface (règle 9).
    oublierLesAnciennes: async () => {
      const limite = plusJours(dateIso(Date.now()), -DIX_ANS);
      await entieres.effacer((await datees()).filter((f) => f.date < limite).map((f) => f.cle));
    },
    /// Un autre appel prend la place de celui-ci : s'il est clos, sa clôture ne s'annule plus.
    partager,
    chaqueSeconde: (appel?: Appel) => {
      if (appel?.definitive(Date.now())) partager(appel);
      corrigerALHeure();
      void allerAuRegistre();
    },
  };
}
