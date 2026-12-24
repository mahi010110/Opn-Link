// Ce qui manque à une classe, pour le bureau du centre : les appels dont la feuille n'est pas là, les absences
// dont personne ne s'est occupé, puis les documents et les demandes sans réponse. « Complet jusqu'au » s'arrête
// avant la plus ancienne feuille ou absence. Un document n'y change rien.

import { type ContexteEntier, nomDe } from './contexte';
import { type Creneau, bornes, enTexte, ouvre, pareil, plusJours } from './creneaux';
import { enRetard } from './documents';
import type { Partage, Suivis } from './envoyes';
import type { AnnonceGardee, ClasseGardee, DemandeGardee, DocumentGarde, Suite } from './etat';
import { quandDit } from './page-suivie';
import { direLaSuite } from './partage';
import { type CeQueSaitLeTelephone, toutesLesAbsences } from './semaine';
import type { Apprenant } from './tuteurs';
import { dateIso, esc, heure, ic } from './vue';

const UNE_MINUTE_MS = 60_000;
const UNE_HEURE_MS = 60 * UNE_MINUTE_MS;

/// Une ligne de « Ce qui manque ».
export interface Manque {
  id: string;
  sorte: 'feuille' | 'absence' | 'document' | 'demande';
  /// Le jour du cours, ou le dernier jour pour répondre.
  date: string;
  /// Le matin ou l'après-midi d'une absence. Pour une feuille, c'est dans le titre.
  demi?: string;
  titre: string;
  /// Ce que touche le titre, quand il mène quelque part.
  ouvre?: string;
  /// « pas close », puis « lancée par Julien Morel à 13 h 32 ».
  etat: string;
  suite: string[];
  bouton: string;
  /// Quelqu'un s'en est occupé : elle ne retient plus rien.
  fait?: boolean;
}

/// Où en est une classe, vue du bureau.
export interface EtatDeLaClasse {
  /// La plus ancienne d'abord.
  manques: Manque[];
  /// Jusqu'à quel jour rien ne manque. Rien avant la première feuille.
  complet?: string;
  /// Jusqu'à quel jour cet appareil a tout exporté, s'il reste des feuilles à exporter ou à recevoir, et
  /// s'il l'a déjà fait.
  exporte?: string;
  aExporter: boolean;
  dejaExporte: boolean;
  /// Les feuilles des huit dernières semaines, et celles que le registre public a.
  feuilles: number;
  datees: number;
}

export interface PourLesManques {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => { nom: string; matin: string; apres_midi: string };
  apprenants: () => Apprenant[];
  /// Le nom d'un responsable.
  responsable: (cle: string) => string;
  /// L'appel que tient cet appareil, tant qu'il est ouvert, et quand il l'a lancé.
  monAppel: () => (Creneau & { quand: number }) | undefined;
  /// Ses présences des huit dernières semaines.
  sait: (cle: string) => CeQueSaitLeTelephone;
  /// Prévenir l'entreprise de quelqu'un qui a un tuteur : le geste, puis le mail préparé.
  entreprise: (cle: string, c: Creneau) => { prepare?: string; bouton: string } | undefined;
  documents: Suivis<DocumentGarde>;
  demandes: Suivis<DemandeGardee>;
  noter: (c: ClasseGardee) => void;
}

const ORDRE: Manque['sorte'][] = ['feuille', 'absence', 'document', 'demande'];
export const duPlusAncien = (a: Manque, b: Manque): number => a.date.localeCompare(b.date) || ORDRE.indexOf(a.sorte) - ORDRE.indexOf(b.sorte) || a.titre.localeCompare(b.titre, 'fr');
const leDemi = (c: Creneau): string => (c.demi === 'matin' ? 'matin' : 'après-midi');
/// Le jour de semaine d'avant.
const laVeille = (date: string): string => {
  do date = plusJours(date, -1);
  while (!ouvre(date));
  return date;
};

export function lesManques(o: PourLesManques) {
  const { moi } = o.ctx;
  const suites = () => o.classe().suites ?? [];
  const deLaMeme = (quoi: string, cle: string, c: Creneau) => suites().find((s) => s.quoi === quoi && s.cle === cle && pareil(s, c));
  const suite = (quoi: Suite['quoi'], cle: string, c: Creneau): Suite | undefined => {
    const s = deLaMeme(quoi, cle, c);
    return s?.annulee ? undefined : s;
  };
  /// Garde le dernier mot sur une feuille ou une absence. Rend `false` quand cet appareil en sait déjà autant.
  const garder = (s: Suite): boolean => {
    const avant = deLaMeme(s.quoi, s.cle, s);
    if (avant && avant.quand >= s.quand) return false;
    o.noter({ ...o.classe(), suites: [...suites().filter((x) => x !== avant), s] });
    return true;
  };
  /// Le note ici, et le dit aux autres responsables. L'heure passe après celle d'un appareil qui avance.
  const donner = (quoi: Suite['quoi'], cle: string, { date, demi }: Creneau, annulee?: true): void => {
    const quand = Math.max(Date.now(), (deLaMeme(quoi, cle, { date, demi })?.quand ?? 0) + 1);
    const s: Suite = { quoi, cle, date, demi, par: moi.cle(), quand, annulee };
    garder(s);
    direLaSuite(o.ctx, o.classe(), s);
  };
  /// Celui qui n'est pas soi : « , par Sandrine Robert ».
  const par = (s: Suite): string => (s.par === moi.cle() ? '' : `, par ${o.responsable(s.par)}`);

  const bouton = (geste: string, cle: string, c: Creneau, mot: string): string =>
    `<button class="btn" id="manque-${o.classe().code}-${cle}-${c.date}-${c.demi}" data-geste="${geste}" data-cle="${cle}" data-date="${c.date}" data-demi="${c.demi}">${mot}</button>`;

  // Un appel ouvert manque une fois la demi-journée finie, une heure après son lancement au plus tôt : un
  // cours se tient parfois hors des horaires. Close, une feuille a une minute pour arriver.
  const due = (c: Creneau & { quand: number }, close: boolean) => Math.max(bornes(c, o.porte())[1], c.quand + (close ? UNE_MINUTE_MS : UNE_HEURE_MS));
  const sansFeuille = (): AnnonceGardee[] => {
    const { annoncesAppel = [], feuilles = [], venuLe = 0 } = o.classe();
    return annoncesAppel.filter((a) => a.quand >= venuLe && due(a, a.etat === 'clos') <= Date.now() && !feuilles.some((f) => f.par === a.par && pareil(f, a)));
  };
  const laFeuille = (a: AnnonceGardee): Manque => {
    const qui = o.responsable(a.par);
    const [relance, abandon] = [suite('relance', a.par, a), suite('sans-feuille', a.par, a)];
    const duJour = !!relance && dateIso(relance.quand) === dateIso(Date.now());
    const close = a.etat === 'clos';
    return {
      id: `feuille ${enTexte(a)} ${a.par}`,
      sorte: 'feuille',
      date: a.date,
      titre: `${o.porte().nom}, ${leDemi(a)}`,
      etat: close ? 'pas encore arrivée' : 'pas close',
      suite: [`${close ? 'close' : 'lancée'} par ${qui} à ${heure(a.quand)}`, relance && !abandon ? `relance ${quandDit(relance.quand)}${par(relance)}` : '', abandon ? 'plus attendue' : ''],
      bouton: abandon
        ? bouton('annulerSansFeuille', a.par, a, `${ic('undo')}Annuler`)
        : duJour
          ? bouton('sansFeuille', a.par, a, 'Ne plus l’attendre')
          : bouton('relancerLaFeuille', a.par, a, `Relancer ${esc(qui)}`),
      fait: !!abandon,
    };
  };
  const leMien = (): Manque[] => {
    const a = o.monAppel();
    if (!a || due(a, false) > Date.now()) return [];
    const { nom } = o.porte();
    return [{ id: `feuille ${enTexte(a)}`, sorte: 'feuille', date: a.date, titre: `${nom}, ${leDemi(a)}`, etat: 'pas close', suite: [`lancée par toi à ${heure(a.quand)}`], bouton: bouton('monAppel', '', a, 'Ouvrir l’appel') }];
  };

  const lAbsence = (a: Apprenant, c: Creneau): Manque => {
    const mail = o.entreprise(a.cle, c);
    const ecrit = suite('message', a.cle, c);
    return {
      id: `absence ${enTexte(c)} ${a.cle}`,
      sorte: 'absence',
      date: c.date,
      demi: leDemi(c),
      titre: `${nomDe(a)} · ${o.porte().nom}`,
      ouvre: `data-geste="sonApprenant" data-cle="${a.cle}"`,
      etat: 'pas justifiée',
      suite: [mail && !ecrit ? (mail.prepare ?? 'entreprise pas prévenue') : '', ecrit ? `message ${quandDit(ecrit.quand)}${par(ecrit)}` : ''],
      bouton: mail?.bouton ?? bouton('ecrireDUneAbsence', a.cle, c, `${ic('message-text')}Lui écrire`),
      fait: !!mail?.prepare || !!ecrit,
    };
  };

  /// Un document à signer ou une demande : combien n'ont pas répondu, et « Relancer », une fois par jour.
  const lEnvoi =
    <T extends Partage>(suivis: Suivis<T>, sorte: 'document' | 'demande', verbe: string) =>
    (x: T): Manque => {
      const [manquent, total] = [suivis.sansReponse(x).length, suivis.destinataires(x).length];
      const [relance, eux] = [suivis.relanceDuJour(x), suivis.aRelancer(x)];
      return {
        id: `${sorte} ${x.id}`,
        sorte,
        date: x.avant ?? dateIso(x.arrivee),
        titre: `${x.titre} · ${o.porte().nom}`,
        ouvre: `data-geste="${sorte}" data-envoi="${x.id}"`,
        etat: total === 1 ? `pas ${verbe}` : `${manquent} sur ${total} ${manquent > 1 ? 'n’ont' : 'n’a'} pas ${verbe}`,
        suite: [x.avant ? '' : 'sans dernier jour', enRetard(x) ? 'en retard' : '', relance ? `relance à ${heure(relance.quand)}` : ''],
        bouton: relance ? '' : `<button class="btn" id="relancer-${x.id}" data-geste="relancer" data-envoi="${x.id}">Relancer ${eux.length > 1 ? `les ${eux.length}` : esc(nomDe(eux[0]))}</button>`,
      };
    };

  const etat = (): EtatDeLaClasse => {
    const { feuilles = [], exports } = o.classe();
    const manques = [
      ...sansFeuille().map(laFeuille),
      ...leMien(),
      ...o.apprenants().flatMap((a) => toutesLesAbsences(o.sait(a.cle)).map((c) => lAbsence(a, c))),
      ...o.documents.aSuivre().map(lEnvoi(o.documents, 'document', 'signé')),
      ...o.demandes.aSuivre().map(lEnvoi(o.demandes, 'demande', 'répondu')),
    ].sort(duPlusAncien);
    const leJourDe = (...sortes: Manque['sorte'][]) => manques.find((m) => !m.fait && sortes.includes(m.sorte))?.date;
    const retient = leJourDe('feuille', 'absence');
    // Aujourd'hui ne compte qu'une fois commencé.
    const aujourdhui = dateIso(Date.now());
    const commence = ouvre(aujourdhui) && Date.now() >= bornes({ date: aujourdhui, demi: 'matin' }, o.porte())[0];
    const derniere = feuilles.map((f) => f.date).sort().pop();
    // Après les vacances, les feuilles d'avant n'en disent plus rien ici, mais la classe en a eu.
    const aDesFeuilles = !!derniere || !!exports?.quand || !!exports?.reste.length;
    // Une feuille qui n'est pas arrivée n'est pas non plus dans les fichiers du centre.
    const reste = [...(exports?.reste ?? []).map((x) => x.slice(0, 10)), leJourDe('feuille') ?? []].flat().sort()[0];
    return {
      manques,
      complet: retient ? laVeille(retient) : !aDesFeuilles ? undefined : commence ? aujourdhui : laVeille(aujourdhui),
      exporte: !aDesFeuilles ? undefined : reste ? laVeille(reste) : derniere,
      aExporter: !!reste,
      dejaExporte: !!exports?.quand,
      feuilles: feuilles.length,
      datees: feuilles.filter((f) => f.deposee).length,
    };
  };

  return {
    etat,
    garder,
    /// La dernière fois qu'on a redemandé cette feuille à celui qui tient l'appel, par un autre que lui.
    relanceDe: (c: Creneau, cle: string): Suite | undefined => suite('relance', cle, c),
    relancer: (cle: string, c: Creneau) => donner('relance', cle, c),
    nePlusAttendre: (cle: string, c: Creneau) => donner('sans-feuille', cle, c),
    attendreEncore: (cle: string, c: Creneau) => donner('sans-feuille', cle, c, true),
    ecrit: (cle: string, c: Creneau) => donner('message', cle, c),
  };
}
