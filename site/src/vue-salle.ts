// Ce que voit la salle : le QR de l'appel, celui pour entrer dans la classe, ou ce que tous signent ou remplissent
// ensemble. Rien ici ne reçoit de nom, à part celui de la classe (docs/regles.md, règle 4).

import type { CoeurEntier } from './coeur';
import { codeAffiche, esc, heure, horloge, jour, paves } from './vue';

/// Où en est la classe d'un document ou d'une demande.
export interface Ensemble {
  demande: boolean;
  titre: string;
  fait: number;
  total: number;
}
export type DeLAppel =
  | { quoi: 'appel'; texte: string; code: string; fait: number; total: number }
  /// `prochain` : le prochain cours, que la salle apprend en même temps.
  | { quoi: 'clos'; quand: number; prochain?: string; fait: number; total: number };
export type Montre = DeLAppel | { quoi: 'rejoindre'; code: string; lien: string; ont: number } | ({ quoi: 'ensemble' } & Ensemble);
export interface Ecran {
  titre: string;
  html: string;
}

/// « 482 913 »
export const enTrois = (code: string): string => `${code.slice(0, 3)} ${code.slice(3)}`;
export const leQrDeLAppel = (coeur: CoeurEntier, classe: string, texte: string): string =>
  `<div class="${classe}" role="img" aria-label="Le QR de l’appel" data-qr="${esc(texte)}">${coeur.svg_du_qr(texte)}</div>`;

const TITRES = { appel: 'Appel', clos: 'Appel', rejoindre: 'Rejoindre', ensemble: 'Ensemble' };
const seul = (quoi: string): string => `<main class="salle-corps seul"><div>${quoi}</div></main>`;
const avecUnQr = (qr: string, aCote: string): string => `<main class="salle-corps">${qr}<div class="salle-a-cote">${aCote}</div></main>`;

/// `gestes` : ceux du formateur, sous le compte, quand c'est la fenêtre de l'app. `enHaut` : celui d'une fenêtre à part.
export function vueDeLaSalle(coeur: CoeurEntier, classe: { nom: string; centre: string }, m: Montre, { gestes = '', enHaut = '' } = {}): Ecran {
  const maintenant = Date.now();
  const titre = `${TITRES[m.quoi]} · ${classe.nom}`;
  const barre = (aDroite: string, enCours = false) =>
    `<header class="barre${enCours ? ' maintenant' : ''}"><h1 class="barre-titre" tabindex="-1">${esc(titre)}</h1>${aDroite}${enHaut}</header>`;
  const leJour = `<span class="mono">${jour(maintenant)}</span>`;
  const bas = (fait: number, total: number, compte = `${fait} sur ${total}`) =>
    `<footer class="salle-bas">${paves(fait, total)}<p class="salle-compte">${compte}</p>${gestes && `<div class="salle-gestes">${gestes}</div>`}</footer>`;
  const ecran = (): string => {
    switch (m.quoi) {
      case 'appel':
        return `${barre(horloge(maintenant), true)}
          ${avecUnQr(leQrDeLAppel(coeur, 'salle-qr', m.texte), `<p class="salle-mot">Visez le QR avec Opn-Link,<br>ou tapez le code</p><p class="salle-code" data-code="${m.code}">${enTrois(m.code)}</p>`)}
          ${bas(m.fait, m.total)}`;
      case 'clos':
        return `${barre(leJour)}
          ${seul(`<p class="salle-titre">Appel clos · ${heure(m.quand)}</p>${m.prochain ? `<p class="salle-mot">Prochain cours : ${esc(m.prochain)}</p>` : ''}`)}
          ${bas(m.fait, m.total)}`;
      case 'rejoindre':
        return `${barre(`<span class="mono">${esc(classe.centre)}</span>`)}
          ${avecUnQr(
            `<div class="salle-qr" role="img" aria-label="Le QR de la classe" data-lien="${esc(m.lien)}">${coeur.svg_du_qr(m.lien)}</div>`,
            `<p class="salle-mot">Visez ce QR avec l’appareil photo<br>de votre téléphone</p>
             <p class="salle-mot">ou allez sur ${esc(location.host)}<br>et tapez le code de la classe</p>
             <p class="salle-code long" data-code="${esc(m.code)}">${codeAffiche(m.code)}</p>`,
          )}
          ${bas(m.ont, Math.max(m.ont, 1), `${m.ont} ${m.ont > 1 ? 'ont' : 'a'} rejoint`)}`;
      case 'ensemble':
        return `${barre(leJour, true)}
          ${seul(`<p class="salle-mot">${m.demande ? 'Répondez sur votre téléphone' : 'À lire et à signer sur votre téléphone'}</p><p class="salle-titre">${esc(m.titre)}</p>`)}
          ${bas(m.fait, m.total)}`;
    }
  };
  return { titre, html: ecran() };
}

/// L'appel réduit à ses six chiffres et à son compte, au-dessus des diapositives.
export const vueDeLaBande = (m: DeLAppel): Ecran => ({
  titre: 'Appel',
  html:
    m.quoi === 'clos'
      ? `<main class="bande-corps"><p class="salle-compte">Appel clos · ${heure(m.quand)}</p></main>`
      : `<main class="bande-corps"><p class="salle-code">${enTrois(m.code)}</p><p class="salle-compte">${m.fait} sur ${m.total}</p></main>`,
});
