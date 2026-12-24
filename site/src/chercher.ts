// « Chercher un nom », au bureau du centre : les apprenants de toutes ses classes. Un nom mal écrit se
// trouve aussi.

import { nomDe } from './contexte';
import { auChemin } from './fenetres';
import { parNom, retour } from './page-suivie';
import { sansAccents } from './textes';
import type { Apprenant } from './tuteurs';
import { afficher, esc, ic } from './vue';

/// Un apprenant, une fois par classe.
export interface QuelquUn {
  a: Apprenant;
  code: string;
  classe: string;
}

export interface PourChercher {
  /// Dans l'ordre des classes : deux personnes du même nom y restent.
  tous: () => QuelquUn[];
  faits: () => string;
  ouvrir: (code: string, cle: string) => void;
  retour: () => void;
}

const LIGNES_AU_PLUS = 20;
const mots = (texte: string): string[] => sansAccents(texte).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/// Une lettre seule irait à presque tout le monde.
const assez = (tape: string): boolean => mots(tape).join('').length > 1;

/// Combien de fautes de frappe séparent ce qu'on a tapé du début d'un mot : une lettre oubliée, en trop
/// ou changée, ou deux lettres à l'envers.
function fautes(tape: string, mot: string): number {
  let avant: number[] = [];
  let ici = Array.from({ length: mot.length + 1 }, (_, n) => n);
  for (let i = 1; i <= tape.length; i++) {
    const suite = [i];
    for (let j = 1; j <= mot.length; j++) {
      const inversees = i > 1 && j > 1 && tape[i - 1] === mot[j - 2] && tape[i - 2] === mot[j - 1];
      suite[j] = Math.min(ici[j] + 1, suite[j - 1] + 1, ici[j - 1] + Number(tape[i - 1] !== mot[j - 1]), inversees ? avant[j - 2] + 1 : Infinity);
    }
    [avant, ici] = [ici, suite];
  }
  return Math.min(...ici);
}
// Un mot court ressemble vite à un autre.
const fautesAuPlus = (tape: string): number => (tape.length < 4 ? 0 : tape.length < 7 ? 1 : 2);

/// Ceux dont chaque mot tapé commence un nom, puis ceux où il est au milieu. À défaut, ceux dont le nom y
/// ressemble.
function trouver(tape: string, tous: QuelquUn[]): { trouves: QuelquUn[]; presque: boolean } {
  if (!assez(tape)) return { trouves: [], presque: false };
  const cherches = mots(tape);
  const ranges = [...tous].sort((x, y) => parNom(x.a, y.a) || x.a.prenom.localeCompare(y.a.prenom, 'fr'));
  const ceuxDont = (va: (tape: string, mot: string) => boolean) =>
    ranges.filter(({ a }) => {
      const siens = mots(nomDe(a));
      return cherches.every((c) => siens.some((m) => va(c, m)));
    });
  const surs = new Set([...ceuxDont((c, m) => m.startsWith(c)), ...ceuxDont((c, m) => m.includes(c))]);
  return surs.size ? { trouves: [...surs], presque: false } : { trouves: ceuxDont((c, m) => fautes(c, m) <= fautesAuPlus(c)), presque: true };
}

export function chercherUnNom(o: PourChercher) {
  // Reste au retour d'un apprenant.
  let tape = '';

  const resultats = (): { combien: string; lignes: string } => {
    const tous = o.tous();
    const { trouves, presque } = trouver(tape, tous);
    const n = trouves.length;
    const apprenants = (combien: number) => `${combien} apprenant${combien > 1 ? 's' : ''}`;
    // À l'ordinateur, « Entrée » ouvre le premier.
    const ligne = ({ a, code, classe }: QuelquUn, rang: number) => {
      const premier = !rang && auChemin();
      return `<button class="rangee" data-geste="quelquUn" data-code="${code}" data-cle="${a.cle}"${premier ? ' aria-keyshortcuts="Enter"' : ''}><div><b>${esc(nomDe(a))}</b><span class="mono">${esc(classe)}</span></div>${premier ? '<kbd aria-hidden="true">Entrée</kbd>' : ''}${ic('chevron-right')}</button>`;
    };
    return {
      combien: !assez(tape) ? `Parmi ${apprenants(new Set(tous.map((q) => q.a.cle)).size)}.` : !n ? 'Personne de ce nom dans tes classes.' : presque ? 'Personne de ce nom. Peut-être :' : n > LIGNES_AU_PLUS ? `${apprenants(n)}, dont voici les premiers. Tape la suite du nom.` : apprenants(n),
      lignes: n ? `<div class="liste">${trouves.slice(0, LIGNES_AU_PLUS).map(ligne).join('')}</div>` : '',
    };
  };

  const rendre = (): void => {
    const { combien, lignes } = resultats();
    afficher(
      'tel',
      'Chercher un nom',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Chercher un nom</h1></header>
       <main class="page">
         <label class="champ-nom" for="nom-cherche">Le nom d’un apprenant, même mal écrit</label>
         <input id="nom-cherche" class="champ" value="${esc(tape)}" enterkeyhint="search" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false">
         <p class="mono" id="combien" role="status">${combien}</p>
         <div id="trouves">${lignes}</div>
       </main>
       <footer class="bas"><div class="gestes">${retour}</div>${o.faits()}</footer>`,
      { retour: o.retour, quelquUn: (c) => o.ouvrir(c.dataset.code!, c.dataset.cle!) },
    );
    const champ = document.querySelector<HTMLInputElement>('#nom-cherche')!;
    champ.oninput = () => {
      tape = champ.value;
      const suite = resultats();
      document.querySelector('#combien')!.textContent = suite.combien;
      document.querySelector('#trouves')!.innerHTML = suite.lignes;
    };
    champ.onkeydown = ({ key }) => {
      if (key !== 'Enter') return;
      if (auChemin()) document.querySelector<HTMLElement>('#trouves [aria-keyshortcuts="Enter"]')?.click();
      else champ.blur(); // Le clavier du téléphone cachait la liste.
    };
  };

  return {
    /// On l'ouvre pour taper : le focus va au champ.
    ouvrir: (): void => {
      tape = '';
      rendre();
      document.querySelector<HTMLInputElement>('#nom-cherche')!.focus();
    },
    rendre,
  };
}
