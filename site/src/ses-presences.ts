// « Ses présences » chez un responsable : les semaines d'un apprenant d'après les feuilles closes,
// ses absences, et le justificatif de celles qui en ont un.

import { jamaisArrive, leMotif } from './absences';
import { type Creneau, enJour, lundiDe, pareil, plusJours } from './creneaux';
import type { JustificationGardee } from './etat';
import type { Page } from './pages';
import { type CeQueSaitLeTelephone, SEMAINES_AU_PLUS, lAbsenceDuJour, semainesHtml } from './semaine';
import { afficher, esc, ic, jour, poids } from './vue';

export interface PourSesPresences {
  qui: string;
  /// Le jour où un responsable l'a fait entrer dans la classe.
  entree: string;
  sait: () => CeQueSaitLeTelephone;
  justifications: () => JustificationGardee[];
  /// Ce que dit le texte d'un fichier : son type et sa taille.
  fichier: (texte: string) => { sorte: string; taille: number };
  lire: (texte: string) => Promise<Uint8Array | undefined>;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
}

const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;
const sansAccents = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
// Une seule image à la fois en mémoire : la suivante prend la place de celle d'avant.
let adresse = '';

export function sesPresences(o: PourSesPresences): Page {
  let ouvert: (JustificationGardee & { sorte: string; taille: number }) | undefined;

  const voir = async (c: HTMLElement) => {
    const j = o.justifications().find((x) => x.date === c.dataset.date && x.demi === c.dataset.demi);
    const octets = j?.justificatif && (await o.lire(j.justificatif));
    if (!j?.justificatif || !octets) return o.redessiner();
    const { sorte } = o.fichier(j.justificatif);
    URL.revokeObjectURL(adresse);
    adresse = URL.createObjectURL(new Blob([octets as Uint8Array<ArrayBuffer>], { type: sorte }));
    ouvert = { ...j, sorte, taille: octets.length };
    o.redessiner();
  };

  const ligne = (a: Creneau) => {
    const j = o.justifications().find((x) => pareil(x, a));
    const joint = !j?.justificatif ? [] : [j.arrive ? 'justificatif' : jamaisArrive(j) ? 'justificatif pas arrivé' : 'le justificatif arrive'];
    const etat = j ? ['justifiée', leMotif(j.motif), ...joint].join(' · ') : 'pas justifiée';
    const quoi = `<div><b>${esc(lAbsenceDuJour(a))}</b><span class="mono">${esc(etat)}</span></div>`;
    if (!j?.arrive) return `<div class="rangee">${quoi}</div>`;
    return `<button class="rangee" data-geste="voir" data-date="${a.date}" data-demi="${a.demi}">${quoi}${ic('chevron-right')}</button>`;
  };
  // Les feuilles se gardent huit semaines, les justifications jusqu'à la fermeture de la classe.
  const avant = () => {
    const lundi = plusJours(lundiDe(o.sait().maintenant.date), -7 * (SEMAINES_AU_PLUS - 1));
    const lignes = o.justifications().filter((j) => j.date < lundi).sort((a, b) => b.date.localeCompare(a.date)).map(ligne);
    return lignes.length ? `<section class="bloc"><p class="etiquette">Avant le ${jour(enJour(lundi).getTime())}</p><div class="liste">${lignes.join('')}</div></section>` : '';
  };

  const ecranDuJustificatif = (j: NonNullable<typeof ouvert>) => {
    const pdf = j.sorte === 'application/pdf';
    const nom = `justificatif-${sansAccents(o.qui).replace(/[^a-z0-9]+/g, '-')}-${j.date}-${j.demi}.${pdf ? 'pdf' : 'jpg'}`;
    const contenu = pdf
      ? `<div class="fichier">${ic('file', 'ic-24')}<div><b>${esc(nom)}</b><span class="mono">${poids(j.taille)}</span></div></div>`
      : `<img class="piece" src="${adresse}" alt="Le justificatif de ${esc(o.qui)}">`;
    afficher(
      'tel',
      'Justificatif',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Justificatif</h1><span class="mono">${esc(o.qui)}</span></header>
       <main class="page"><section class="bloc"><p class="etiquette">${esc(lAbsenceDuJour(j))}</p>${contenu}</section><p class="mono">Seuls les responsables de la classe le voient. L’app l’efface quand la classe ferme.</p></main>
       <footer class="bas"><div class="gestes">${retour}<a class="touche" href="${adresse}" download="${nom}">${ic('download', 'ic-24')}<span>Enregistrer</span></a></div>${o.faits()}</footer>`,
      {
        retour: () => {
          ouvert = undefined;
          o.redessiner();
        },
      },
    );
  };

  return {
    rendre: () => {
      if (ouvert) return ecranDuJustificatif(ouvert);
      afficher(
        'tel',
        'Ses présences',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Ses présences</h1><span class="mono">${esc(o.qui)}</span></header>
         <main class="page">${semainesHtml(o.sait(), o.entree, ligne)}${avant()}</main>
         <footer class="bas"><div class="gestes">${retour}</div>${o.faits()}</footer>`,
        { retour: o.retour, voir },
      );
    },
  };
}
