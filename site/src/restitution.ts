// Un responsable qui a perdu son téléphone n'a plus les feuilles closes, ni ce que la classe lui a rendu. Celui dont
// l'app est restée fermée un mois a manqué des lettres. Les autres responsables ont encore tout : son appareil le leur
// redemande, à l'un puis à l'autre, et le leur rend de même (docs/contrat.md, « Ce qui manque à un responsable »).

import { garderLAppel } from './appels';
import type { CoeurEntier } from './coeur';
import type { ContexteEntier } from './contexte';
import { bornes, enTexte, lireCreneau } from './creneaux';
import { leSuit } from './documents';
import {
  type ARendre,
  type ARetrouver,
  type AnnonceGardee,
  type ClasseGardee,
  type DemandeGardee,
  type JustificationGardee,
  type MailPrepare,
  type PointRecu,
  type Relance,
  type ReponseRecue,
  type Suite,
  estRelie,
  noterLeSecours,
  plusieursAppareils,
  secours,
} from './etat';
import { huitSemainesAvant } from './feuilles';
import type { Identites } from './identites';
import { TRENTE_JOURS, TROIS_SEMAINES_MS, UN_JOUR, boiteLue, classesLues } from './lettres';
import { MON_FIL, direAuxMiens, paquetsAttendus } from './mon-fil';
import { DANS_UN_FICHIER, type Paquet, type Paquets, desFichiers, enFichiers, enLots, estDUnDocument, partsDuPaquet } from './paquets';
import { type CeQuiManque, type EnvoiPartage, type EtatPartage, type PaquetRendu, direCeQuiManque, direSaReprise, enPartage, type ouvrirLaLettre, partage, rendreUnPaquet } from './partage';
import { leDernier } from './rendus';
import { unirLesClasses } from './unir';
import { dateIso } from './vue';

const UN_JOUR_MS = UN_JOUR * 1000;
// Un relais garde une lettre trente jours. Cinq de moins, pour ne rien laisser passer.
const VINGT_CINQ_JOURS_MS = 25 * UN_JOUR_MS;
// Il redonne une demande pendant trente jours : on se souvient un peu plus longtemps d'y avoir répondu.
const UN_MOIS_ET_PLUS_MS = 32 * UN_JOUR_MS;
// Un relais rend ses lettres d'un coup, la dernière d'abord.
const TOUT_LIRE_MS = 300;
// L'appareil qui tient la place répond d'abord. Un appareil relié prend son tour s'il ne le fait pas.
const LAISSER_REPONDRE_MS = 120_000;

/// Le premier paquet : ce qu'un responsable sait de la classe, une chose après l'autre, chacune avec sa sorte.
const CLASSE = 'classe';
interface Choses {
  etat: EtatPartage;
  documents: EnvoiPartage;
  demandes: EnvoiPartage;
  supports: EnvoiPartage;
  identites: string;
  justifications: JustificationGardee;
  reponses: ReponseRecue & { demande: string; cle: string };
  points: PointRecu & { cle: string };
  relances: Relance & { cle: string };
  suites: Suite;
  mails: MailPrepare;
  appels: AnnonceGardee;
  reprises: { cle: string; quand: number };
}
type Chose = { [S in keyof Choses]: [sorte: S, chose: Choses[S]] }[keyof Choses];
const ENVOIS = ['documents', 'demandes', 'supports'] as const;

export interface PourLaRestitution {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  /// Ses apprenants, et quand chacun a été accepté.
  membres: () => { cle: string; quand: number }[];
  paquets: Paquets;
  envois: Record<(typeof ENVOIS)[number], { recevoirDUnResponsable: (recus: EnvoiPartage[]) => void }>;
  identites: Identites;
  /// Réunit ce que les responsables partagent, vu par un autre, à ce qu'on en sait.
  reunir: (etat: EtatPartage) => void;
  /// Garde la classe sur cet appareil.
  noter: (c: ClasseGardee) => void;
  /// Garde une classe complétée, et la montre.
  prendre: (c: ClasseGardee) => void;
  /// À garder avec une absence qui se trouve justifiée.
  justifiee: (j: JustificationGardee) => Partial<ClasseGardee>;
  arrete: () => boolean;
  /// Quelque chose est revenu, ou est redemandé à quelqu'un d'autre.
  aChange: () => void;
}

// L'autre responsable a peut-être une autre version de l'app : ce qui n'a pas la forme attendue ne se garde pas.
const aLaForme = (x: object | undefined, mots: string, heures = 'quand'): boolean => {
  const sont = (noms: string, type: string) => noms.split(' ').every((nom) => typeof (x as Record<string, unknown> | undefined)?.[nom] === type);
  return sont(mots, 'string') && sont(heures, 'number');
};
const enTextes = (liste: unknown): liste is string[] => Array.isArray(liste) && liste.every((x) => typeof x === 'string');

export type Restitution = ReturnType<typeof laRestitution>;

export function laRestitution(o: PourLaRestitution) {
  const { coeur, relais, moi } = o.ctx;
  const { code } = o.classe();
  const autres = () => o.porte().responsables.filter((r) => r.cle !== moi.cle());

  // Celui à qui il manque quelque chose.

  /// Depuis quand il lui en manque, ou rien.
  const besoin = (): number | undefined => {
    const { effacee, toutLu, venuLe = 0 } = o.classe();
    if (effacee) return venuLe;
    return toutLu && Date.now() - toutLu > VINGT_CINQ_JOURS_MS ? Math.max(venuLe, toutLu - UN_JOUR_MS) : undefined;
  };
  /// Les appels clos que cette personne a annoncés sur le fil de la classe. Le bureau ne les attend de personne.
  let mesAppels: AnnonceGardee[] = [];
  /// Il n'y a pas de feuille d'avant : ni avant son arrivée, ni avant la première entrée.
  const leDebut = (): number => Math.max(o.classe().venuLe ?? 0, Math.min(...o.membres().map((m) => m.quand)));
  /// Les autres ont tout depuis cette heure. La rend s'il a perdu des feuilles d'avant. Les cours des huit dernières
  /// semaines viennent avec leur réponse, et ceux du mois avec les annonces que gardent les relais : plus loin, on ne
  /// sait pas s'il y en a eu.
  const siPerdues = (jusque: number, ontRepondu: boolean): number | undefined => {
    const debut = leDebut();
    if (jusque <= debut) return undefined;
    if (dateIso(debut) < (ontRepondu ? huitSemainesAvant() : dateIso(Date.now() - TRENTE_JOURS * 1000))) return jusque;
    const { cours = [], annoncesAppel = [], feuilles = [] } = o.classe();
    const la = new Set(feuilles.map(enTexte));
    const tenus = [...cours, ...[...annoncesAppel, ...mesAppels].filter((a) => a.etat === 'clos').map(enTexte)];
    return tenus.some((c) => !la.has(c) && bornes(lireCreneau(c), o.porte())[0] < jusque) ? jusque : undefined;
  };
  const garder = (aRetrouver: ARetrouver) => o.noter({ ...o.classe(), aRetrouver });
  const aFini = ({ reponses }: ARetrouver, cle: string): boolean => !!reponses[cle] && !reponses[cle].attendus.length;

  /// Il a tout ce qu'il pouvait avoir. Ceux à qui il le demandait encore l'apprennent.
  const finir = (perdues: number | undefined) => {
    const { aRetrouver } = o.classe();
    const quand = Math.max(Date.now(), (aRetrouver?.quand ?? 0) + 1);
    for (const cle of aRetrouver?.a ?? []) if (!aFini(aRetrouver!, cle)) direCeQuiManque(o.ctx, o.classe(), cle, { a: [], depuis: 0, ai: {} }, quand);
    o.noter({ ...o.classe(), toutLu: Date.now(), effacee: undefined, aRetrouver: undefined, perdues });
    o.aChange();
  };

  const demanderA = async (lesquels: { cle: string; role: string }[], depuis: number, quand: number) => {
    const a = lesquels.map((r) => r.cle);
    const ont = await Promise.all(lesquels.map((r) => o.paquets.empreintes(depuis, r)));
    const { aRetrouver } = o.classe();
    if (o.arrete() || !aRetrouver) return;
    a.forEach((cle, n) => direCeQuiManque(o.ctx, o.classe(), cle, { a, depuis, ai: ont[n] }, quand));
    if (plusieursAppareils()) direCeQuiManque(o.ctx, o.classe(), moi.cle(), { a, depuis, ai: {} }, quand);
    garder({ ...aRetrouver, quand, a });
    o.aChange();
  };
  let demande = false;
  let range = false;
  /// Une personne d'abord, celle d'après si elle n'a pas répondu dans la journée, ou pas tout rendu : une année de
  /// feuilles pèse plusieurs mégaoctets, et toutes les ont.
  const demander = () => {
    const { aRetrouver, effacee, perdues, toutLu = 0 } = o.classe();
    const depuis = besoin();
    if (depuis === undefined) {
      // Un autre appareil de la personne a tout rendu.
      if (aRetrouver) return finir(perdues);
      if (Date.now() - toutLu > UN_JOUR_MS) o.noter({ ...o.classe(), toutLu: Date.now() });
      return;
    }
    if (!aRetrouver || demande || range) return;
    const { vu, quand = 0, a, reponses } = aRetrouver;
    // Ses autres appareils ont peut-être tout.
    if (plusieursAppareils() && Date.now() - vu < UN_JOUR_MS) return;

    const eux = autres();
    // Ce que le centre se réserve, seul le centre le rend.
    const auCentre = o.porte().responsables.some((r) => r.cle === moi.cle() && r.role === 'centre') && eux.some((r) => r.role === 'centre');
    if (auCentre) eux.sort((x, y) => Number(y.role === 'centre') - Number(x.role === 'centre'));
    const avaitTout = (r: { cle: string; role: string }) =>
      aFini(aRetrouver, r.cle) && (reponses[r.cle].depuis ?? Infinity) <= Math.max(depuis, leDebut()) && (!auCentre || r.role === 'centre');
    const restent = eux.filter((r) => !aFini(aRetrouver, r.cle));
    if (eux.some(avaitTout) || !restent.length) {
      return finir(effacee ? siPerdues(Math.min(effacee, ...eux.flatMap((r) => reponses[r.cle]?.depuis ?? [])), Object.keys(reponses).length > 0) : perdues);
    }
    const sollicites = restent.filter((r) => a.includes(r.cle));
    const suivant = restent.find((r) => !a.includes(r.cle));
    const enRoute = sollicites.some((r) => reponses[r.cle]);
    const patience = !sollicites.length ? 0 : suivant || enRoute ? UN_JOUR_MS : TROIS_SEMAINES_MS;
    if (Date.now() - quand < patience) return;
    demande = true;
    void demanderA(suivant ? [...sollicites, suivant] : sollicites, depuis, Math.max(Date.now(), quand + 1))
      .catch((e) => console.error(e))
      .finally(() => (demande = false));
  };

  const lesAbsencesEtLeReste = (choses: Chose[]): Partial<ClasseGardee> => {
    const membres = new Set(o.membres().map((m) => m.cle));
    const demandees = new Map((o.classe().demandesSuivies ?? []).map((d) => [d.id, {} as Record<string, ReponseRecue>]));
    const recherches: NonNullable<ClasseGardee['recherches']> = { points: {}, relances: {} };
    const [justifications, suites, mailsPrepares, annoncesAppel]: [JustificationGardee[], Suite[], MailPrepare[], AnnonceGardee[]] = [[], [], [], []];
    const reprises: Record<string, number> = {};
    // Son app est peut-être ouverte depuis des semaines : elle n'a pas encore oublié ce qui a fait son temps.
    const compteEncore = ({ date }: { date: string }) => date >= huitSemainesAvant();
    const lire = ([sorte, x]: Chose): void => {
      if (sorte === 'suites' && aLaForme(x, 'quoi cle date demi par') && compteEncore(x)) suites.push(x);
      if (sorte === 'mails' && aLaForme(x, 'cle date demi par') && compteEncore(x)) mailsPrepares.push(x);
      if (sorte === 'appels' && aLaForme(x, 'seance date demi etat par') && x.par !== moi.cle() && compteEncore(x)) annoncesAppel.push(x);
      if (sorte === 'reprises' && aLaForme(x, 'cle')) reprises[x.cle] = x.quand;
      if (sorte === 'relances' && aLaForme(x, 'cle par') && membres.has(x.cle)) recherches.relances[x.cle] = { par: x.par, quand: x.quand };
      if (sorte === 'justifications' && aLaForme(x, 'cle seance date demi motif') && membres.has(x.cle)) {
        const { cle, seance, date, demi, motif, quand, justificatif } = x;
        if (justificatif) coeur.lire_fichier(justificatif);
        justifications.push({ cle, seance, date, demi, motif, quand, justificatif });
      }
      if (sorte === 'reponses' && aLaForme(x, 'demande cle', 'quand partie') && membres.has(x.cle)) {
        const { demande, cle, quand, fichier, partie } = x;
        const mot = typeof x.mot === 'string' ? x.mot : undefined;
        // L'apprenant a déjà eu un reçu.
        const r = leDernier<ReponseRecue>(coeur, undefined, { quand, mot, fichier, partie, rendu: partie });
        const siennes = demandees.get(demande);
        if (r && siennes) siennes[cle] = r;
      }
      if (sorte === 'points' && aLaForme(x, 'cle periode avancee', 'quand partie') && enTextes(x.questions) && enTextes(x.reponses) && membres.has(x.cle)) {
        const { cle, periode, quand, avancee, questions, reponses, fichier, partie } = x;
        const p = leDernier<PointRecu>(coeur, undefined, { periode, quand, avancee, questions, reponses, fichier, partie, rendu: partie });
        if (p) recherches.points[cle] = [...(recherches.points[cle] ?? []), p];
      }
    };
    for (const chose of choses) essayer(() => lire(chose));
    const demandesSuivies = [...demandees].flatMap(([id, reponses]) => (Object.keys(reponses).length ? [{ id, reponses } as DemandeGardee] : []));
    return { justifications, suites, mailsPrepares, annoncesAppel, reprises, recherches, demandesSuivies };
  };
  /// Une chose qui ne se lit pas ne retient pas les autres.
  const essayer = (geste: () => void) => {
    try {
      geste();
    } catch (e) {
      console.error(e);
    }
  };
  const prendreLaClasse = (recues: Chose[]) => {
    const choses = recues.filter((c) => Array.isArray(c));
    const de = <S extends keyof Choses>(voulue: S) => choses.flatMap(([sorte, x]) => (sorte === voulue ? [x as Choses[S]] : []));
    // Ses membres et ses documents d'abord : le reste parle d'eux.
    for (const etat of de('etat')) essayer(() => o.reunir(etat));
    for (const sorte of ENVOIS) essayer(() => o.envois[sorte].recevoirDUnResponsable(de(sorte).filter((x) => typeof x?.texte === 'string')));
    essayer(() => o.identites.recevoir(de('identites').filter((texte) => typeof texte === 'string'), o.classe().porte));
    const avant = new Set((o.classe().justifications ?? []).map((j) => `${j.cle} ${j.seance}`));
    const reste = lesAbsencesEtLeReste(choses);
    o.prendre(unirLesClasses(o.ctx, o.classe(), reste));
    for (const j of reste.justifications!) if (!avant.has(`${j.cle} ${j.seance}`)) o.noter({ ...o.classe(), ...o.justifiee(j) });
  };

  type Arrive = { de: string; pour: number; nom: string; fichiers: string[] };
  const aRanger: Arrive[] = [];
  const attendus = ({ de, pour }: Arrive): string[] => {
    const r = o.classe().aRetrouver?.reponses[de];
    return r?.pour === pour ? r.attendus : [];
  };
  /// La classe d'abord, puis le mois le plus récent. Les signatures d'un document attendent qu'elle dise lequel.
  const leSuivant = (): Arrive | undefined => {
    const place = (p: Arrive) => attendus(p).indexOf(p.nom);
    const [premier] = aRanger.filter((p) => !estDUnDocument(p.nom) || !attendus(p).includes(CLASSE)).sort((x, y) => place(x) - place(y));
    if (premier) aRanger.splice(aRanger.indexOf(premier), 1);
    return premier;
  };
  const ranger = async (p: Arrive) => {
    try {
      const parts = await desFichiers<object>(coeur, relais, p.fichiers);
      // Ce que les relais n'ont plus reste attendu, et se redemande.
      if (!parts || o.arrete()) return;
      if (p.nom === CLASSE) prendreLaClasse(parts.flat() as Chose[]);
      else for (const part of parts) await o.paquets.ranger(p.nom, part as Paquet, true);
    } catch (e) {
      console.error(e);
      // L'appareil n'a plus de place : il le redemandera. Ce qui ne se lit pas ne se lira pas mieux demain.
      if (e instanceof DOMException) return;
    }
    const { aRetrouver } = o.classe();
    if (o.arrete() || !aRetrouver || !attendus(p).includes(p.nom)) return;
    const { [p.de]: r } = aRetrouver.reponses;
    garder({ ...aRetrouver, reponses: { ...aRetrouver.reponses, [p.de]: { ...r, attendus: r.attendus.filter((nom) => nom !== p.nom) } } });
    o.aChange();
  };
  const toutRanger = async () => {
    if (range) return;
    range = true;
    await new Promise((ok) => setTimeout(ok, TOUT_LIRE_MS));
    for (let p = leSuivant(); p && !o.arrete(); p = leSuivant()) await ranger(p);
    range = false;
  };
  const recevoirUnPaquet = (de: string, { pour, depuis, paquets, nom, fichiers }: PaquetRendu) => {
    const { aRetrouver } = o.classe();
    // Il répond à ce que cet appareil a demandé, ou un autre de la même personne pour la même perte.
    if (!aRetrouver || (pour !== aRetrouver.quand && pour < aRetrouver.vu) || !enTextes(paquets) || !enTextes(fichiers)) return;
    const deja = aRetrouver.reponses[de];
    if (deja && deja.pour > pour) return;
    if (deja?.pour !== pour) garder({ ...aRetrouver, reponses: { ...aRetrouver.reponses, [de]: { pour, depuis, attendus: paquets } } });
    const p = { de, pour, nom, fichiers };
    if (!attendus(p).includes(nom)) return;
    aRanger.push(p);
    void toutRanger();
  };

  // Celui qui a encore tout.

  const retenir = (cle: string, r: ARendre) => o.noter({ ...o.classe(), aRendre: { ...o.classe().aRendre, [cle]: r } });
  const recevoirUneDemande = (de: string, quand: number, { a, depuis, ai }: CeQuiManque) => {
    const { aRetrouver, aRendre = {} } = o.classe();
    if (de === moi.cle()) {
      // Un autre de mes appareils l'a demandé : les réponses viennent aussi ici.
      if (aRetrouver && a.length && quand > (aRetrouver.quand ?? 0)) garder({ ...aRetrouver, quand, a });
      return;
    }
    if (quand <= (aRendre[de]?.quand ?? 0) || Date.now() - quand > UN_MOIS_ET_PLUS_MS) return;
    retenir(de, a.includes(moi.cle()) ? { quand, depuis, ai } : { quand, depuis, ai: {}, paquets: [] });
  };
  const laClasse = (lui: { role: string }, depuis: number): Chose[] => {
    const c = o.classe();
    const recentes = <T extends { quand: number }>(liste: T[] = []) => liste.filter((x) => x.quand >= depuis);
    // Ce que cet appareil a dans ses fichiers, et les reçus qu'il a rendus, ne regardent que lui.
    const sansLeMien = <T extends { arrive?: boolean; rendu?: number }>({ arrive: _a, rendu: _r, ...x }: T) => x as T;
    const { points = {}, relances = {} } = c.recherches ?? {};
    const dites = <S extends keyof Choses>(sorte: S, liste: Choses[S][]) => liste.map((x) => [sorte, x] as unknown as Chose);
    return [
      ['etat', partage(c)],
      ...dites('documents', (c.documents ?? []).filter((d) => leSuit(lui, d)).map(enPartage)),
      ...dites('demandes', (c.demandesSuivies ?? []).map(enPartage)),
      ...dites('supports', (c.supports ?? []).map(enPartage)),
      ...dites('identites', recentes(c.identites).map((i) => i.texte)),
      ...dites('justifications', recentes(c.justifications).map(sansLeMien)),
      ...dites('reponses', (c.demandesSuivies ?? []).flatMap((d) => Object.entries(d.reponses ?? {}).flatMap(([cle, r]) => (r.quand >= depuis ? [{ ...sansLeMien(r), demande: d.id, cle }] : [])))),
      ...dites('points', Object.entries(points).flatMap(([cle, siens]) => recentes(siens).map((p) => ({ ...sansLeMien(p), cle })))),
      ...dites('relances', Object.entries(relances).map(([cle, r]) => ({ ...r, cle }))),
      ...dites('suites', c.suites ?? []),
      ...dites('mails', c.mailsPrepares ?? []),
      ...dites('appels', c.annoncesAppel ?? []),
      ...dites('reprises', Object.entries(c.reprises ?? {}).map(([cle, quand]) => ({ cle, quand }))),
    ];
  };
  const rendreTout = async (lui: { cle: string; role: string }, quand: number) => {
    // Il a pu redemander entre-temps, ou ne plus rien demander.
    const encore = (): ARendre | undefined => {
      const r = o.classe().aRendre?.[lui.cle];
      return !o.arrete() && r?.quand === quand ? r : undefined;
    };
    if (!encore()!.paquets) {
      direAuxMiens(o.ctx, { t: 'rendu', code, a: lui.cle, demande: quand });
      const { depuis, ai } = encore()!;
      const siens = await o.paquets.empreintes(depuis, lui);
      if (!encore()) return;
      retenir(lui.cle, { quand, depuis, ai: {}, paquets: [CLASSE, ...Object.keys(siens).filter((nom) => siens[nom] !== ai[nom])] });
    }
    const { venuLe = 0, perdues = 0 } = o.classe();
    const avaitTout = besoin() === undefined && !paquetsAttendus(code).length ? Math.max(venuLe, perdues) : undefined;
    for (let r = encore(); r && (r.partis ?? 0) < r.paquets!.length; r = encore()) {
      const { depuis, paquets = [], partis = 0 } = r;
      const nom = paquets[partis];
      const parts = nom === CLASSE ? enLots(laClasse(lui, depuis), DANS_UN_FICHIER) : partsDuPaquet(await o.paquets.lire(nom));
      const fichiers = await enFichiers(coeur, relais, parts);
      if (!encore()) return;
      rendreUnPaquet(o.ctx, o.classe(), lui.cle, { pour: quand, depuis: avaitTout, paquets, nom, fichiers });
      retenir(lui.cle, { ...encore()!, partis: partis + 1 });
    }
  };
  const vues = new Map<string, number>();
  const ratees = new Set<string>();
  /// Un appareil relié attend que celui qui tient la place ait eu le temps de le faire.
  const sonTour = (repere: string): boolean => {
    if (!estRelie()) return true;
    if (!vues.has(repere)) vues.set(repere, Date.now());
    return Date.now() - vues.get(repere)! > LAISSER_REPONDRE_MS;
  };
  let rend = false;
  const rendre = () => {
    if (rend) return;
    for (const lui of autres()) {
      const r = o.classe().aRendre?.[lui.cle];
      const repere = `${lui.cle} ${r?.quand}`;
      if (!r || (r.partis ?? 0) >= (r.paquets?.length ?? 1) || ratees.has(repere) || !sonTour(repere)) continue;
      rend = true;
      rendreTout(lui, r.quand)
        .catch((e) => {
          console.error(e);
          ratees.add(repere);
        })
        .finally(() => (rend = false));
      return;
    }
  };

  const vieilles = Object.entries(o.classe().aRendre ?? {}).filter(([, r]) => Date.now() - r.quand > UN_MOIS_ET_PLUS_MS);
  if (vieilles.length) o.noter({ ...o.classe(), aRendre: Object.fromEntries(Object.entries(o.classe().aRendre!).filter((r) => !vieilles.some(([cle]) => cle === r[0]))) });
  const noterUneReprise = (cle: string, quand: number) => {
    const { reprises } = o.classe();
    if (quand > (reprises?.[cle] ?? 0)) o.noter({ ...o.classe(), reprises: { ...reprises, [cle]: quand } });
  };
  /// La place reprise ici, dite une fois aux responsables que donne la dernière porte.
  const direSiReprise = () => {
    const { reprise } = secours();
    if (!reprise?.classes.includes(code)) return;
    noterUneReprise(moi.cle(), reprise.quand);
    direSaReprise(o.ctx, o.classe(), reprise.quand);
    noterLeSecours({ reprise: { ...reprise, classes: reprise.classes.filter((x) => x !== code) } });
  };

  return {
    /// Une lettre d'un responsable. Vrai si elle parlait de cela.
    recevoir: ({ de, quand, contenu }: NonNullable<ReturnType<typeof ouvrirLaLettre>>): boolean => {
      if (contenu.t === 'il-manque') recevoirUneDemande(de, quand, contenu);
      else if (contenu.t === 'voici') recevoirUnPaquet(de, contenu);
      else if (contenu.t === 'reprise') noterUneReprise(de, quand);
      else return false;
      return true;
    },
    /// Un appel que cette personne a annoncé, d'ici ou d'un appareil qu'elle n'a plus.
    unDesSiens: (a: AnnonceGardee) => {
      mesAppels = garderLAppel(mesAppels, a) ?? mesAppels;
    },
    /// Un autre appareil de la personne répond à cette demande.
    rendueAilleurs: (cle: string, demande: number) => {
      const r = o.classe().aRendre?.[cle];
      if (demande > (r?.quand ?? 0) || (demande === r?.quand && !r.paquets)) retenir(cle, { quand: demande, depuis: 0, ai: {}, paquets: [] });
    },
    chaqueSeconde: () => {
      if (besoin() !== undefined && !o.classe().aRetrouver) garder({ vu: Date.now(), a: [], reponses: {} });
      // Ce que les relais gardent encore suffit parfois.
      if (!boiteLue(relais) || !classesLues(relais) || (plusieursAppareils() && !relais.aLu(MON_FIL))) return;
      direSiReprise();
      demander();
      rendre();
    },
  };
}
