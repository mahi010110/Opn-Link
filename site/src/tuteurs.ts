// Les tuteurs, chez les responsables. Chaque apprenant suivi a un lien, dont ils se partagent la
// clé. Celui qui clôt l'appel y publie ce que disent ses feuilles, et chacun y publie l'absence
// qu'on vient de justifier. L'apprenant sait qu'un tuteur le suit.

import type { ContexteEntier } from './contexte';
import { nomDe } from './contexte';
import { type Creneau, enTexte, pareil } from './creneaux';
import { type ClasseGardee, type MailPrepare, type TuteurGarde, classes, estResponsable } from './etat';
import { ceQuiCompte } from './feuilles';
import { boiteLue, envoyerPourUnMois } from './lettres';
import * as mails from './mail';
import { direLeMailPrepare, direLeTuteur } from './partage';
import { dateIso } from './vue';

const ANNULER_MS = 30_000;
const TRENTE_JOURS = 30 * 86_400;
// Les relais gardent trente jours ce qu'on publie : au bout de trois semaines, chacun le redit.
const TROIS_SEMAINES_MS = 21 * 86_400_000;
// Un lien fait 22 caractères : à dix apprentis pour un tuteur, l'adresse tient encore dans un mail.
const LIENS_AU_PLUS = 10;
// Quand redire à un tuteur ce qu'on sait : une heure, ou tout de suite. Ce qui est en route le reste
// jusqu'à ce qu'un relais le prenne : si la page se recharge avant, il repart.
const TOUT_DE_SUITE = 0;
const EN_ROUTE = 1;

export type TuteurActif = Required<TuteurGarde>;

/// Un apprenant de la classe : son nom d'aujourd'hui, et le jour où il y est entré.
export interface Apprenant {
  cle: string;
  boite: string;
  prenom: string;
  nom: string;
  entree: string;
}

export interface PourLesTuteurs {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => { nom: string; centre: string };
  apprenants: () => Apprenant[];
  monNom: () => string;
  /// En deux groupes, jusqu'à quand une absence de cette demi-journée attend la feuille de l'autre.
  finDeLAttente: (c: Creneau) => number | undefined;
  /// Garde la classe sur cet appareil.
  noter: (c: ClasseGardee) => void;
  /// Garde la classe, et partage ce qui change avec les autres responsables.
  changer: (c: ClasseGardee) => void;
}

export type Tuteurs = ReturnType<typeof lesTuteurs>;

const actif = (t: TuteurGarde): t is TuteurActif => !!t.secret && !!t.mail;

export function lesTuteurs(o: PourLesTuteurs) {
  const { coeur, relais, moi } = o.ctx;
  const apprenant = (cle: string) => o.apprenants().find((a) => a.cle === cle);
  const de = (cle: string): TuteurActif | undefined => o.classe().tuteurs?.filter(actif).find((t) => t.cle === cle);
  /// Les tuteurs des apprenants de la classe.
  const tous = (): TuteurActif[] => o.apprenants().flatMap((a) => de(a.cle) ?? []);
  const arretes = (): TuteurGarde[] => (o.classe().tuteurs ?? []).filter((t) => !actif(t));
  const memeMot = (x: { cle: string; quand: number }, t: { cle: string; quand: number }) => x.cle === t.cle && x.quand === t.quand;
  /// L'arrêt d'un partage, tant qu'il s'annule. Il vise une invitation : si un autre responsable en a
  /// fait une nouvelle entre-temps, celle-là continue.
  const arret = (cle: string) => {
    const t = de(cle);
    return t && o.classe().arretsEnAttente?.find((x) => memeMot(x, t));
  };

  const repere = (t: TuteurGarde) => `${t.cle} ${t.quand}`;
  // Un partage arrêté s'est dit aux autres responsables le jour même.
  const prevu = (t: TuteurGarde): number =>
    o.classe().tuteursADire?.[repere(t)] ?? (t.secret ? TOUT_DE_SUITE : t.quand + TROIS_SEMAINES_MS);
  const calendrier = (lesquels: TuteurGarde[], quand: number): Record<string, number> =>
    Object.fromEntries([...tous(), ...arretes()].map((t) => [repere(t), lesquels.includes(t) ? quand : prevu(t)]));
  /// À garder avec ce qui vient de changer pour ces apprenants : leurs tuteurs l'apprennent aussitôt.
  const aDire = (cles: string[]): Record<string, number> => calendrier(tous().filter((t) => cles.includes(t.cle)), TOUT_DE_SUITE);

  // Ce que disent les feuilles de cet appareil. Le jour où elles commencent part avec elles : un
  // adjoint arrivé plus tard ne sait pas ce qu'il y avait avant.
  const evenement = (t: TuteurActif, arrete = false): string => {
    const a = apprenant(t.cle)!;
    const { feuilles = [], justifications = [], mailDuCentre } = o.classe();
    const { nom, centre } = o.porte();
    const lignes = new Map<string, { dit: string; corrections: number }>();
    for (const f of feuilles) {
      const justifiee = () => (justifications.some((j) => j.cle === a.cle && pareil(j, f)) ? 'justifiee' : 'absent');
      const absence = () => (o.finDeLAttente(f) ? undefined : justifiee());
      const presence = () => (f.notees?.includes(a.cle) ? 'notee' : String(f.presents[a.cle]));
      const dit = a.cle in f.presents ? presence() : f.absents.includes(a.cle) ? absence() : undefined;
      if (!dit) continue;
      const avant = lignes.get(enTexte(f));
      lignes.set(enTexte(f), { dit: ceQuiCompte(avant?.dit, dit), corrections: (avant?.corrections ?? 0) + (f.corrections?.[a.cle] ?? 0) });
    }
    const depuis = [a.entree, feuilles.map((f) => f.date).sort()[0] ?? dateIso(Date.now())].sort()[1];
    const cases = [...lignes].map(([c, { dit, corrections }]) => [c, dit, ...(corrections ? [corrections] : [])].join(' ')).sort();
    const seconde = Math.floor(Date.now() / 1000);
    const texte = coeur.ecrire_au_tuteur(t.secret, a.prenom, a.nom, nom, centre, mailDuCentre?.mail || undefined, arrete ? undefined : depuis, arrete ? [] : cases, Date.now());
    return coeur.evenement_nostr(coeur.etiquette_du_tuteur(coeur.lien_du_tuteur(t.secret)), seconde + TRENTE_JOURS, texte, seconde);
  };

  // L'apprenant l'apprend par une lettre signée : un tuteur suit ses présences, ou ne les suit plus.
  // Elle ne dit pas « tuteur », comme entre responsables : renvoyée par lui à l'un d'eux, elle
  // passerait pour un arrêt.
  const direALApprenant = ({ cle, quand, secret }: TuteurGarde) => {
    const { code } = o.classe();
    const lettre = moi.ecrire_aux_responsables(code, JSON.stringify({ v: 1, t: 'suivi', cle, suit: !!secret }), quand);
    envoyerPourUnMois(coeur, relais, apprenant(cle)!.boite, { v: 1, t: 'suivi', code, lettre });
  };

  // Le dernier mot sur le tuteur d'un apprenant date d'après celui d'avant, même si l'horloge de cet
  // appareil retarde sur celle d'un autre responsable.
  const apres = (avant?: { quand: number }) => Math.max(Date.now(), (avant?.quand ?? 0) + 1);
  const fixerLeTuteur = (cle: string, nouveau: { secret?: string; mail?: string }, avec: Partial<ClasseGardee>) => {
    const { tuteurs = [] } = o.classe();
    const avant = tuteurs.find((t) => t.cle === cle);
    const tuteur = { cle, quand: apres(avant), ...nouveau };
    o.changer({ ...o.classe(), ...avec, tuteurs: [...tuteurs.filter((t) => t !== avant), tuteur] });
    direLeTuteur(o.ctx, o.classe(), tuteur);
    direALApprenant(tuteur);
  };
  const mailDuCentre = (mail: string) => ({ mailDuCentre: { mail, quand: apres(o.classe().mailDuCentre) } });

  const inviter = (cle: string, mail: string, centre: string) => {
    if (apprenant(cle)) fixerLeTuteur(cle, { secret: coeur.nouvelle_cle_de_tuteur(), mail }, centre ? mailDuCentre(centre) : {});
  };
  /// Une adresse vide retire celle d'avant.
  const changerLeMailDuCentre = (mail: string) =>
    o.changer({ ...o.classe(), ...mailDuCentre(mail), tuteursADire: aDire(tous().map((t) => t.cle)) });

  // Arrêter attend trente secondes, le temps d'annuler (règle 6), et rien ne part au tuteur pendant
  // ce temps. Ensuite sa page le dit, et la clé disparaît de chez les responsables : plus personne ne
  // peut y écrire.
  const sansArret = (cle: string) => o.classe().arretsEnAttente?.filter((x) => x.cle !== cle);
  const arreter = (cle: string) => {
    const t = de(cle);
    if (t) o.noter({ ...o.classe(), arretsEnAttente: [...(sansArret(cle) ?? []), { cle, quand: t.quand, part: Date.now() + ANNULER_MS }] });
  };
  const annulerLArret = (cle: string) => o.noter({ ...o.classe(), arretsEnAttente: sansArret(cle) });
  const arreterALHeure = () => {
    for (const attente of o.classe().arretsEnAttente ?? []) {
      if (Date.now() < attente.part) continue;
      const arretsEnAttente = sansArret(attente.cle);
      const t = tous().find((x) => memeMot(x, attente));
      if (!t) {
        o.noter({ ...o.classe(), arretsEnAttente }); // Un autre responsable l'a déjà arrêté, ou remplacé.
        continue;
      }
      relais.publier(evenement(t, true));
      fixerLeTuteur(t.cle, {}, { arretsEnAttente });
    }
  };
  /// Après une fusion, les liens qui ne servent plus le disent, une fois de plus : cet appareil a pu
  /// y écrire sans savoir qu'un autre responsable avait arrêté le partage, ou invité de son côté.
  const finir = (avant: TuteurGarde[] = []) => {
    for (const t of avant.filter(actif)) if (apprenant(t.cle) && de(t.cle)?.secret !== t.secret) relais.publier(evenement(t, true));
  };

  // Rien ne part à un tuteur avant que la boîte soit lue : une lettre peut dire que son partage est
  // arrêté. Un texte à la fois par relais, comme les morceaux d'un fichier : à la clôture, une classe
  // entière d'apprentis en fait partir trente.
  let enRoute = false;
  const prochaineFois = () => (o.classe().feuilles ?? []).map((f) => o.finDeLAttente(f)).find(Boolean) ?? Date.now() + TROIS_SEMAINES_MS;
  const dire = () => {
    const presses = tous().filter((t) => prevu(t) <= Date.now() && !arret(t.cle));
    if (enRoute || !presses.length || !boiteLue(relais)) return;
    enRoute = true;
    const fixer = (lesquels: TuteurActif[], quand: number) => o.noter({ ...o.classe(), tuteursADire: calendrier(lesquels, quand) });
    // La lettre à l'apprenant quitte aussi les relais au bout de trente jours : elle repart avec.
    for (const t of presses) if (prevu(t) > EN_ROUTE) direALApprenant(t);
    relais.confier(presses.map((t) => evenement(t))).then(() => {
      enRoute = false;
      fixer(tous().filter((t) => prevu(t) === EN_ROUTE), prochaineFois());
    });
    fixer(presses, EN_ROUTE);
  };
  // Un appareil fermé plus d'un mois n'a plus rien dans sa boîte : un partage arrêté se redit aux
  // autres responsables, pour qu'aucun ne le reprenne sans le savoir.
  const redireLesArrets = () => {
    const aRedire = arretes().filter((t) => prevu(t) <= Date.now());
    if (!aRedire.length) return;
    for (const t of aRedire) direLeTuteur(o.ctx, o.classe(), t);
    o.noter({ ...o.classe(), tuteursADire: calendrier(aRedire, Date.now() + TROIS_SEMAINES_MS) });
  };

  // Un tuteur qui suit deux apprentis les voit sur la même page : son lien porte tous ceux que ce
  // téléphone lui connaît, dans toutes ses classes.
  const adresseDe = (t: TuteurActif): string => {
    const aLui = classes()
      .filter(estResponsable)
      .flatMap((c) => c.tuteurs?.filter(actif) ?? [])
      .filter((x) => x.mail.toLowerCase() === t.mail.toLowerCase() && x.secret !== t.secret);
    const liens = [t, ...aLui].slice(0, LIENS_AU_PLUS).map((x) => coeur.lien_du_tuteur(x.secret));
    return `${location.origin}${location.pathname}#t=${liens.join('.')}`;
  };
  const adresse = (cle: string): string | undefined => {
    const t = de(cle);
    return t && adresseDe(t);
  };
  const expediteur = () => ({ nom: o.monNom(), centre: o.porte().centre });
  const invitation = (cle: string): mails.Mail | undefined => {
    const [t, a] = [de(cle), apprenant(cle)];
    return t && a && mails.invitation(t.mail, nomDe(a), o.porte().nom, adresseDe(t), expediteur());
  };
  const mailDAbsence = (cle: string, c: Creneau): mails.Mail | undefined => {
    const [t, a] = [de(cle), apprenant(cle)];
    const justifiee = !!o.classe().justifications?.some((j) => j.cle === cle && pareil(j, c));
    return t && a && mails.absence(t.mail, nomDe(a), c, justifiee, adresseDe(t), expediteur());
  };

  const mailPrepare = (cle: string, c: Creneau) => o.classe().mailsPrepares?.find((m) => m.cle === cle && pareil(m, c));
  /// Garde le premier mail préparé pour une absence, de quelque responsable qu'il vienne.
  const garderLeMail = (m: MailPrepare) => {
    if (!mailPrepare(m.cle, m)) o.noter({ ...o.classe(), mailsPrepares: [...(o.classe().mailsPrepares ?? []), m] });
  };
  const prevenir = (cle: string, { date, demi }: Creneau) => {
    const mail = mailDAbsence(cle, { date, demi });
    if (!mail) return;
    mails.ouvrirLeMail(mail);
    const m = { cle, date, demi, par: moi.cle(), quand: Date.now() };
    garderLeMail(m);
    direLeMailPrepare(o.ctx, o.classe(), m);
  };

  return {
    apprenants: o.apprenants,
    de,
    tous,
    arret,
    aDire,
    inviter,
    changerLeMailDuCentre,
    arreter,
    annulerLArret,
    finir,
    adresse,
    invitation,
    mailDAbsence,
    mailPrepare,
    garderLeMail,
    prevenir,
    chaqueSeconde: () => {
      arreterALHeure();
      redireLesArrets();
      dire();
    },
  };
}
