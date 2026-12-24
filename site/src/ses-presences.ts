// Les présences d'un apprenant chez un responsable, d'après les feuilles closes : ses semaines, ses
// absences, le justificatif de celles qui en ont un, et son tuteur. « Ses présences » les montre, et sa
// page au bureau du centre.

import { jamaisArrive, leMotif } from './absences';
import { type Creneau, enJour, lundiDe, pareil, plusJours } from './creneaux';
import type { JustificationGardee } from './etat';
import { type Page, charger } from './pages';
import { type CeQueSaitLeTelephone, SEMAINES_AU_PLUS, absences, auCentre, dixHtml, lAbsenceDuJour, nomDeLaSemaine, semaineHtml, semainesHtml, sesLundis, toutesLesAbsences } from './semaine';
import { sansAccents } from './textes';
import { type Gestes, afficher, esc, ic, jour } from './vue';

export interface PourSesPresences {
  qui: string;
  /// Le jour où un responsable l'a fait entrer dans la classe.
  entree: string;
  sait: () => CeQueSaitLeTelephone;
  justifications: () => JustificationGardee[];
  /// Le type d'un fichier, que dit son texte, puis ses octets, s'ils sont arrivés.
  sorte: (texte: string) => string;
  lire: (texte: string) => Promise<Uint8Array | undefined>;
  /// L'adresse de son tuteur, s'il en a un.
  tuteur: () => string | undefined;
  ouvrirLeTuteur: () => void;
  /// Où en est le mail qui prévient son entreprise d'une absence, et le geste.
  entreprise: (absence: Creneau, copie: string) => { prepare?: string; bouton: string } | undefined;
  prevenir: (c: HTMLElement) => void;
  copierLeMail: (c: HTMLElement) => Promise<string | undefined>;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
}

export interface SesPresences extends Page {
  /// Un justificatif est ouvert : `rendre` le montre.
  lit: () => boolean;
  /// Pour sa page, au bureau, à l'ordinateur : cette semaine en grand, puis une rangée pour chacune.
  enGrand: () => string;
  tuteur: () => string | undefined;
  sonTuteur: () => string;
  /// « 1 absence depuis le lun. 28 sept. »
  enBref: () => string;
  gestes: Gestes;
}

/// « aucune absence », « 2 absences, 1 justifiée »
export function combienDAbsences(sait: CeQueSaitLeTelephone, lundi?: string): string {
  const [toutes, aJustifier] = [absences(sait, true, lundi).length, absences(sait, false, lundi).length];
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  if (!toutes) return 'aucune absence';
  if (!aJustifier) return `${pluriel(toutes, 'absence')} ${toutes > 1 ? 'justifiées' : 'justifiée'}`;
  return `${pluriel(toutes, 'absence')}${aJustifier < toutes ? `, ${pluriel(toutes - aJustifier, 'justifiée')}` : ''}`;
}

const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;

export function sesPresences(o: PourSesPresences): SesPresences {
  let lecture: Page | undefined;
  let copie = '';

  const fermer = () => {
    lecture?.fermer?.();
    lecture = undefined;
  };
  const voir = async (c: HTMLElement) => {
    const { lecteur } = await charger(() => import('./lecteur'));
    const j = o.justifications().find((x) => x.date === c.dataset.date && x.demi === c.dataset.demi);
    if (!j?.justificatif) return;
    const { date, demi, justificatif } = j;
    lecture = lecteur({
      barre: 'Justificatif',
      titre: o.qui,
      sous: lAbsenceDuJour({ date, demi }),
      note: 'Seuls les responsables de la classe le voient. L’app l’efface quand la classe ferme.',
      nom: `justificatif-${sansAccents(o.qui).replace(/[^a-z0-9]+/g, '-')}-${date}-${demi}`,
      sorte: o.sorte(justificatif),
      octets: () => o.lire(justificatif),
      lu: true,
      faits: o.faits,
      retour: () => {
        fermer();
        o.redessiner();
      },
    });
    o.redessiner();
  };

  /// Une absence : ce qu'on en sait, de quoi ouvrir son justificatif, et le bouton du mail à l'entreprise.
  const lAbsence = (a: Creneau) => {
    const j = o.justifications().find((x) => pareil(x, a));
    const joint = !j?.justificatif ? [] : [j.arrive ? 'justificatif' : jamaisArrive(j) ? 'justificatif pas arrivé' : 'le justificatif arrive'];
    const mail = o.entreprise(a, copie);
    const etat = [...(j ? ['justifiée', leMotif(j.motif), ...joint] : ['pas justifiée']), ...(mail ? [mail.prepare ?? 'entreprise pas prévenue'] : [])].join(' · ');
    return {
      quoi: `<b>${esc(lAbsenceDuJour(a))}</b><span class="mono">${esc(etat)}</span>`,
      voir: j?.arrive ? `data-geste="voir" data-date="${a.date}" data-demi="${a.demi}"` : '',
      bouton: mail?.bouton ?? '',
    };
  };
  const ligne = (a: Creneau) => {
    const { quoi, voir, bouton } = lAbsence(a);
    const gestes = bouton && `<div class="rangee gestes-rangee">${bouton}</div>`;
    return voir ? `<button class="rangee" ${voir}><div>${quoi}</div>${ic('chevron-right')}</button>${gestes}` : `<div class="rangee"><div>${quoi}</div></div>${gestes}`;
  };
  /// Son bouton au bout de la ligne.
  const ligneLarge = (a: Creneau) => {
    const { quoi, voir, bouton } = lAbsence(a);
    return `<div class="rangee a-completer">${voir ? `<button class="quoi ouvre" ${voir}>${quoi}</button>` : `<div class="quoi">${quoi}</div>`}${bouton}</div>`;
  };
  const sonTuteur = () => {
    const mail = o.tuteur();
    if (!mail) return `<div class="note-gestes"><button class="btn" id="tuteur" data-geste="tuteur">${ic('mail')}Inviter son tuteur</button></div>`;
    return `<section class="bloc"><p class="etiquette">Son tuteur</p><div class="liste"><button class="rangee" id="tuteur" data-geste="tuteur"><div><b>${esc(mail)}</b><span class="mono">voit ses présences et ses absences</span></div>${ic('chevron-right')}</button></div></section>`;
  };
  // Les feuilles se gardent huit semaines, les justifications jusqu'à la fermeture de la classe.
  const avant = () => {
    const lundi = plusJours(lundiDe(o.sait().maintenant.date), -7 * (SEMAINES_AU_PLUS - 1));
    const lignes = o.justifications().filter((j) => j.date < lundi).sort((a, b) => b.date.localeCompare(a.date)).map(ligne);
    return lignes.length ? `<section class="bloc"><p class="etiquette">Avant le ${jour(enJour(lundi).getTime())}</p><div class="liste">${lignes.join('')}</div></section>` : '';
  };

  const enGrand = () => {
    const sait = o.sait();
    const sesAbsences = (lundi: string) => absences(sait, true, lundi).reverse().map(ligneLarge).join('');
    const [cetteSemaine, ...cellesDAvant] = sesLundis(sait, o.entree);
    const rangees = cellesDAvant.map(
      (lundi) => `<div class="rangee"><div><b>${nomDeLaSemaine(lundi)}</b><span class="mono">${auCentre(sait, lundi) ? combienDAbsences(sait, lundi) : 'pas de cours'}</span></div>${dixHtml(sait, lundi)}</div>${sesAbsences(lundi)}`,
    );
    const lignes = [sesAbsences(cetteSemaine), ...rangees].join('');
    return `${semaineHtml(sait)}${lignes && `<div class="liste">${lignes}</div>`}${avant()}`;
  };
  const enBref = () => {
    const sait = o.sait();
    const toutes = toutesLesAbsences(sait, true).length;
    const depuis = [o.entree, sesLundis(sait, o.entree).at(-1)!].sort().at(-1)!;
    return `${toutes || 'aucune'} absence${toutes > 1 ? 's' : ''} depuis le ${jour(enJour(depuis).getTime())}`;
  };
  const gestes: Gestes = {
    voir,
    tuteur: o.ouvrirLeTuteur,
    prevenir: o.prevenir,
    copierLeMail: async (c) => {
      copie = (await o.copierLeMail(c)) ?? '';
      o.redessiner();
    },
  };

  return {
    lit: () => !!lecture,
    enGrand,
    tuteur: o.tuteur,
    sonTuteur,
    enBref,
    gestes,
    rendre: () => {
      if (lecture) return lecture.rendre();
      afficher(
        'tel',
        'Ses présences',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Ses présences</h1><span class="mono">${esc(o.qui)}</span></header>
         <main class="page">${semainesHtml(o.sait(), o.entree, ligne)}${avant()}${sonTuteur()}</main>
         <footer class="bas"><div class="gestes">${retour}</div>${o.faits()}</footer>`,
        { ...gestes, retour: o.retour },
      );
    },
    fermer,
  };
}
