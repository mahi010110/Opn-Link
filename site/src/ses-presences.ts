// « Ses présences » chez un responsable : les semaines d'un apprenant d'après les feuilles closes,
// ses absences, et le justificatif de celles qui en ont un.

import { jamaisArrive, leMotif } from './absences';
import { type Creneau, enJour, lundiDe, pareil, plusJours } from './creneaux';
import type { JustificationGardee } from './etat';
import { type Page, charger } from './pages';
import { type CeQueSaitLeTelephone, SEMAINES_AU_PLUS, lAbsenceDuJour, semainesHtml } from './semaine';
import { afficher, esc, ic, jour } from './vue';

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

const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;
const sansAccents = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function sesPresences(o: PourSesPresences): Page {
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

  const ligne = (a: Creneau) => {
    const j = o.justifications().find((x) => pareil(x, a));
    const joint = !j?.justificatif ? [] : [j.arrive ? 'justificatif' : jamaisArrive(j) ? 'justificatif pas arrivé' : 'le justificatif arrive'];
    const mail = o.entreprise(a, copie);
    const etat = [...(j ? ['justifiée', leMotif(j.motif), ...joint] : ['pas justifiée']), ...(mail ? [mail.prepare ?? 'entreprise pas prévenue'] : [])].join(' · ');
    const quoi = `<div><b>${esc(lAbsenceDuJour(a))}</b><span class="mono">${esc(etat)}</span></div>`;
    const gestes = mail ? `<div class="rangee gestes-rangee">${mail.bouton}</div>` : '';
    if (!j?.arrive) return `<div class="rangee">${quoi}</div>${gestes}`;
    return `<button class="rangee" data-geste="voir" data-date="${a.date}" data-demi="${a.demi}">${quoi}${ic('chevron-right')}</button>${gestes}`;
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

  return {
    rendre: () => {
      if (lecture) return lecture.rendre();
      afficher(
        'tel',
        'Ses présences',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Ses présences</h1><span class="mono">${esc(o.qui)}</span></header>
         <main class="page">${semainesHtml(o.sait(), o.entree, ligne)}${avant()}${sonTuteur()}</main>
         <footer class="bas"><div class="gestes">${retour}</div>${o.faits()}</footer>`,
        {
          retour: o.retour,
          voir,
          tuteur: o.ouvrirLeTuteur,
          prevenir: o.prevenir,
          copierLeMail: async (c) => {
            copie = (await o.copierLeMail(c)) ?? '';
            o.redessiner();
          },
        },
      );
    },
    fermer,
  };
}
