// La documentation de la classe, à l'écran : ce que dit la ligne d'un support, en chercher un, et la
// page de l'apprenant.

import type { Coeur } from './coeur';
import { type Fichier, extensionDe, iconeDe, lireLeTexte, seLitIci, sorteEtPoids } from './documents';
import type { SupportGarde } from './etat';
import { lireLeFichier } from './fichiers';
import { type Page, charger } from './pages';
import type { SupportsRecus } from './supports-recus';
import { sansAccents } from './textes';
import { afficher, esc, ic } from './vue';

// En dessous, la liste tient à l'écran.
const CHERCHER_DES = 5;

/// « drive.exemple.fr » : où mène un lien, avant d'y toucher.
const hoteDe = (lien: string): string => {
  try {
    return new URL(lien).hostname.replace(/^www\./, '');
  } catch {
    return lien;
  }
};

export const iconeDuSupport = (coeur: Coeur, s: SupportGarde): string => (s.fichier ? iconeDe(coeur.lire_fichier(s.fichier).sorte) : 'link');
/// « Awa Diallo · PDF · 820 Ko », ou « Awa Diallo · drive.exemple.fr »
export const ceQuEst = (coeur: Coeur, s: SupportGarde, qui: string): string => `${qui} · ${s.fichier ? sorteEtPoids(lireLeTexte(coeur, s.fichier)) : hoteDe(s.lien!)}`;

/// Le champ « Chercher un support », dès que la liste est longue. `lignes` écrit ce qui en reste, au
/// fil de la frappe.
export function recherche(coeur: Coeur, lignes: (supports: SupportGarde[]) => string) {
  let cherche = '';
  const trouves = (supports: SupportGarde[]): SupportGarde[] => {
    const mots = sansAccents(cherche).split(/\s+/).filter(Boolean);
    return supports.filter((s) => {
      const cible = sansAccents(`${s.titre} ${s.fichier ? coeur.lire_fichier(s.fichier).nom : s.lien}`);
      return mots.every((mot) => cible.includes(mot));
    });
  };
  const resultats = (supports: SupportGarde[]): string => {
    const restent = supports.length < CHERCHER_DES ? supports : trouves(supports);
    return restent.length ? lignes(restent) : '<p class="mono">Aucun support ne porte ces mots.</p>';
  };
  return {
    html: (supports: SupportGarde[]): string =>
      `${supports.length < CHERCHER_DES ? '' : `<section class="bloc"><label class="champ-nom" for="chercher">Chercher un support</label><input id="chercher" class="champ" value="${esc(cherche)}" inputmode="search" autocomplete="off" autocorrect="off" spellcheck="false"></section>`}
       <div id="resultats">${resultats(supports)}</div>`,
    suivreLaSaisie: (supports: () => SupportGarde[]) => {
      const champ = document.querySelector<HTMLInputElement>('#chercher');
      if (!champ) return;
      champ.oninput = () => {
        cherche = champ.value;
        document.getElementById('resultats')!.innerHTML = resultats(supports());
      };
    },
  };
}

/// Le nom sous lequel il s'enregistre : son titre, avec l'extension d'un fichier que l'app ne montre pas.
export const nomDuFichier = (titre: string, { nom, sorte }: Fichier): string => {
  const extension = seLitIci(sorte) ? '' : extensionDe(nom);
  return extension ? `${titre}.${extension}` : titre;
};

/// Un support qui est un fichier : le lire s'il se lit ici, et l'enregistrer.
export async function ouvrirLeSupport(coeur: Coeur, s: SupportGarde, qui: string, faits: () => string, retour: () => void): Promise<Page> {
  const { lecteur } = await charger(() => import('./lecteur'));
  const f = lireLeTexte(coeur, s.fichier!);
  return lecteur({
    barre: 'Support',
    titre: s.titre,
    sous: ceQuEst(coeur, s, qui),
    nom: nomDuFichier(s.titre, f),
    sorte: f.sorte,
    octets: () => lireLeFichier(f.empreinte),
    lu: true,
    faits,
    retour,
  });
}

export interface PourLaDocumentation {
  coeur: Coeur;
  supports: SupportsRecus;
  classe: string;
  responsable: (cle: string) => string;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
}

/// « Documentation », chez l'apprenant.
export function laDocumentation(o: PourLaDocumentation): Page {
  const { coeur, supports } = o;
  let lecture: Page | undefined;
  const fermerLaLecture = () => {
    lecture?.fermer?.();
    lecture = undefined;
  };

  const ligne = (s: SupportGarde): string => {
    const dit = `${ic(iconeDuSupport(coeur, s), 'ic-20')}<div><b>${esc(s.titre)}</b><span class="mono">${esc(ceQuEst(coeur, s, o.responsable(s.par)))}</span></div>`;
    return s.fichier
      ? `<button class="rangee" data-geste="ouvrirLeSupport" data-support="${s.id}">${dit}${ic(s.arrive ? 'chevron-right' : 'download')}</button>`
      : `<a class="rangee" href="${esc(s.lien!)}" target="_blank" rel="noopener noreferrer">${dit}${ic('external-link')}</a>`;
  };
  const liste = recherche(coeur, (trouves) => `<div class="liste">${trouves.map(ligne).join('')}</div>`);

  return {
    rendre: () => {
      if (lecture) return lecture.rendre();
      const tous = supports.enVigueur();
      if (!tous.length) return o.retour();
      afficher(
        'tel',
        'Documentation',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Documentation</h1><span class="mono">${esc(o.classe)}</span></header>
         <main class="page">${liste.html(tous)}</main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${o.faits()}</footer>`,
        {
          retour: o.retour,
          ouvrirLeSupport: async (c: HTMLElement) => {
            const s = supports.enVigueur().find((x) => x.id === c.dataset.support);
            if (!s) return;
            supports.demander(s.id);
            lecture = await ouvrirLeSupport(coeur, s, o.responsable(s.par), o.faits, () => {
              fermerLaLecture();
              o.redessiner();
            });
            o.redessiner();
          },
        },
      );
      liste.suivreLaSaisie(supports.enVigueur);
    },
    fermer: fermerLaLecture,
  };
}
