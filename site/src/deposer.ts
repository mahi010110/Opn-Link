// « Support » : ce qu'un responsable ajoute à la documentation de la classe, un fichier ou un lien, et
// pour qui.

import { iconeDe } from './documents';
import { type FichierJoint, choisir, preparer } from './joindre';
import type { Page } from './pages';
import { manqueAuTitre, titreDe } from './pour-envoyer';
import { codeDe, propre } from './textes';
import type { Apprenant } from './tuteurs';
import { aQuelMoment, afficher, champDeTexte, esc, ic, ligneDErreur, poids } from './vue';

export interface SupportPret {
  titre: string;
  /// Pour les responsables seulement.
  reserve?: boolean;
  lien?: string;
  piece?: FichierJoint;
}
/// Un support annulé, à reprendre.
export type DepartDuSupport = SupportPret;

export interface PourDeposer {
  classe: string;
  apprenants: () => Apprenant[];
  /// L'heure où arrive ce qui part maintenant.
  arrivee: () => number;
  partir: (support: SupportPret) => void;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
}

const PHRASES: Record<string, string> = {
  'fichier-trop-lourd': 'Trop lourd pour partir d’ici : 1 Mo au plus. Range-le où le centre range ses fichiers, et colle son lien.',
  'fichier-vide': 'Ce fichier est vide. Choisis-en un autre.',
};
const phrase = (code: string) => PHRASES[code] ?? 'Cette image ne s’ouvre pas ici. Enregistre-la en JPEG, puis joins-la de nouveau.';

const LIEN_AU_PLUS = 2_000;
/// L'adresse d'un lien collé, ou rien si ce n'en est pas une. « exemple.fr/cours », sans rien devant,
/// en est une. Un mot seul n'en est une qu'avec « http:// » : le centre a peut-être son propre réseau.
const adresseDe = (colle: string): string | undefined => {
  const entier = /^https?:\/\//i.test(colle.trim());
  try {
    const adresse = new URL(entier ? colle.trim() : `https://${colle.trim()}`);
    const mene = !adresse.username && (entier || /\.[a-z]/i.test(adresse.hostname));
    return mene && adresse.href.length <= LIEN_AU_PLUS ? adresse.href : undefined;
  } catch {
    return undefined;
  }
};

export function deposer(o: PourDeposer, depart?: DepartDuSupport): Page {
  let titre = depart?.titre ?? '';
  let reserve = !!depart?.reserve;
  /// Le texte du champ, ou rien tant qu'on ne colle pas de lien.
  let lien = depart?.lien;
  let piece: { nom: string; sorte: string; taille: number; pret?: FichierJoint; code?: string } | undefined =
    depart?.piece && { nom: depart.piece.nom, sorte: depart.piece.sorte, taille: depart.piece.octets.length, pret: depart.piece };
  /// Le titre vient du nom du fichier : le fichier suivant le remplace.
  let titreDuFichier = '';
  let erreurs: { quoi?: string; lien?: string; titre?: string } = {};

  const joindre = (fichier: File) => {
    const ici = { nom: fichier.name, sorte: fichier.type, taille: fichier.size } as NonNullable<typeof piece>;
    [piece, lien, erreurs] = [ici, undefined, {}];
    if (!titre || titre === titreDuFichier) titre = titreDuFichier = titreDe(fichier.name);
    const essayer = async () => {
      try {
        const pret = await preparer(fichier, true);
        Object.assign(ici, { nom: pret.nom, sorte: pret.sorte, taille: pret.octets.length, pret });
      } catch (e) {
        ici.code = codeDe(e);
      }
      if (piece === ici) o.redessiner();
    };
    void essayer();
    o.redessiner();
  };

  const partir = () => {
    const adresse = lien === undefined ? undefined : adresseDe(lien);
    erreurs = {
      quoi: !piece?.pret && lien === undefined ? 'Joins un fichier, ou colle un lien.' : undefined,
      lien: lien === undefined || adresse ? undefined : lien.trim() ? 'Ce lien ne marche pas. Copie-le en entier, depuis la page où il mène.' : 'Colle le lien ici.',
      titre: manqueAuTitre(propre(titre), { vide: 'Donne-lui un titre.', long: 'Ce titre est trop long.' }),
    };
    if (erreurs.quoi || erreurs.lien || erreurs.titre) return o.redessiner();
    o.partir({ titre: propre(titre), reserve, ...(adresse ? { lien: adresse } : { piece: piece!.pret }) });
  };

  const champDuLien = () => champDeTexte('lien', 'Le lien du fichier', lien ?? '', ' inputmode="url" autocomplete="off" autocapitalize="off"', erreurs.lien);
  const laPiece = (): string => {
    const { nom, sorte, taille, pret, code } = piece!;
    const etat = code || pret ? poids(taille) : 'Je le prépare…';
    return `<section class="bloc">
      <div class="fichier${code ? ' faux' : ''}">${ic(iconeDe(sorte), 'ic-24')}<div><b>${esc(nom)}</b><span class="mono">${etat}</span></div><button class="btn" id="piece" data-geste="enlever">Enlever</button></div>
      ${code ? ligneDErreur(phrase(code)) : ''}
    </section>`;
  };
  const leFichierOuLeLien = (): string => {
    if (piece) return laPiece() + (lien === undefined ? '' : `<section class="bloc">${champDuLien()}</section>`);
    const joindreUn = `<button class="btn" id="joindre" data-geste="joindre">${ic('attachment')}Joindre un fichier</button>`;
    if (lien !== undefined) return `<section class="bloc">${champDuLien()}<div class="note-gestes">${joindreUn}</div></section>`;
    return `<section class="bloc"><div class="note-gestes">${joindreUn}<button class="btn" id="coller" data-geste="coller">${ic('link')}Coller un lien</button></div>${erreurs.quoi ? ligneDErreur(erreurs.quoi) : '<p class="mono">Un fichier fait 1 Mo au plus. Pour un plus lourd, une vidéo par exemple, colle le lien de l’endroit où le centre le range.</p>'}</section>`;
  };
  const pourQui = (): string => {
    const n = o.apprenants().length;
    const un = (valeur: string, texte: string, coche: boolean) => `<label><input type="radio" name="pour" value="${valeur}"${coche ? ' checked' : ''}><span class="rond"></span>${texte}</label>`;
    const combien = n ? `<span>Toute la classe<span class="mono">${n} apprenant${n > 1 ? 's' : ''}</span></span>` : 'Toute la classe';
    return `<section class="bloc"><p class="etiquette">Pour qui</p><div class="choix" role="radiogroup" aria-label="Pour qui">${un('classe', combien, !reserve)}${un('responsables', 'Les responsables seulement', reserve)}</div></section>`;
  };

  /// Pour qui, ou quand il arrivera si la classe est fermée à cette heure (règle 1).
  const suite = (): string => {
    if (reserve) return 'pour les responsables';
    const arrive = o.arrivee();
    if (arrive > Date.now()) return `arrivera ${aQuelMoment(arrive)}`;
    const n = o.apprenants().length;
    return n > 1 ? `pour les ${n} apprenants` : 'pour la classe';
  };

  return {
    get aFinir() {
      return !!(titre || lien || piece);
    },
    rendre: () => {
      // Trop lourd, il ne reste que son lien : le champ est là sans qu'on le demande.
      if (piece?.code === 'fichier-trop-lourd') lien ??= '';
      const attend = !!piece && !piece.pret && lien === undefined;
      afficher(
        'tel',
        'Support',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Support</h1><span class="mono">${esc(o.classe)}</span></header>
         <main class="page">
           ${leFichierOuLeLien()}
           <section class="bloc">${champDeTexte('titre', 'Son titre', titre, ' autocomplete="off"', erreurs.titre)}</section>
           ${pourQui()}
         </main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button><button class="touche${attend ? ' attend' : ''}" data-geste="partir"${attend ? ' disabled' : ''}>${ic('plus', 'ic-24')}<span>Ajouter<small>${suite()}</small></span></button></div>${o.faits()}</footer>`,
        {
          retour: o.retour,
          joindre: () => choisir(joindre, ''),
          coller: () => {
            [lien, erreurs] = ['', {}];
            o.redessiner();
            document.querySelector<HTMLInputElement>('#lien')!.focus();
          },
          enlever: () => {
            [piece, lien, erreurs] = [undefined, undefined, {}];
            o.redessiner();
            document.getElementById('joindre')!.focus();
          },
          partir,
        },
      );
      const leTitre = document.querySelector<HTMLInputElement>('#titre')!;
      leTitre.oninput = () => {
        titre = leTitre.value;
        erreurs.titre = undefined;
      };
      const leLien = document.querySelector<HTMLInputElement>('#lien');
      if (leLien) {
        leLien.oninput = () => {
          lien = leLien.value;
          erreurs.lien = undefined;
        };
      }
      for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="pour"]')) {
        radio.onchange = () => {
          reserve = radio.value === 'responsables';
          o.redessiner();
        };
      }
    },
  };
}
