// Le fichier que l'apprenant joint à une réponse, ou à ce qu'il dit de sa recherche : une photo, un PDF,
// ou celui de sa réponse d'avant.

import type { Coeur } from './coeur';
import { iconeDe, lireLeTexte } from './documents';
import { garderLeFichier } from './fichiers';
import { type FichierJoint, choisir, preparer } from './joindre';
import { codeDe, phrase } from './textes';
import { esc, ic, ligneDErreur, poids } from './vue';

/// Ce qui est joint, avec de quoi le retirer.
export const ligneJointe = (icone: string, nom: string, sous = '', faux = false): string =>
  `<div class="fichier${faux ? ' faux' : ''}">${ic(icone, 'ic-24')}<div><b>${esc(nom)}</b>${sous ? `<span class="mono">${sous}</span>` : ''}</div><button class="btn" id="piece" data-geste="retirer">Retirer</button></div>`;

export function pieceJointe(coeur: Coeur, redessiner: () => void) {
  let joint: FichierJoint | undefined;
  let garde: string | undefined;
  let faux: { nom: string; sorte: string; taille: number; code: string } | undefined;
  let prepare = false;

  const joindre = async (fichier: File) => {
    prepare = true;
    redessiner();
    try {
      joint = await preparer(fichier);
    } catch (e) {
      faux = { nom: fichier.name, sorte: fichier.type, taille: fichier.size, code: codeDe(e) };
    }
    prepare = false;
    redessiner();
  };

  return {
    /// Repart du fichier d'une réponse d'avant, ou de rien.
    reprendre: (texte?: string) => {
      [joint, faux, garde] = [undefined, undefined, texte];
    },
    choisir: () => choisir(joindre),
    photographier: () => choisir(joindre, 'image/*', true),
    /// Il y en a une, ou elle se prépare.
    est: () => !!(prepare || faux || joint || garde),
    /// Elle ne part pas encore : elle se prépare, ou elle ne va pas.
    attend: () => prepare || !!faux,
    html: (): string => {
      if (prepare) return '<p class="mono" id="piece" role="status" tabindex="-1">Je prépare ton fichier…</p>';
      if (faux) return `<div class="bloc">${ligneJointe(iconeDe(faux.sorte), faux.nom, poids(faux.taille), true)}${ligneDErreur(phrase(faux.code))}</div>`;
      if (joint) return ligneJointe(iconeDe(joint.sorte), joint.nom, poids(joint.octets.length));
      const f = garde ? lireLeTexte(coeur, garde) : undefined;
      return f ? ligneJointe(iconeDe(f.sorte), f.nom, poids(f.taille)) : '';
    },
    /// Le texte du fichier, une fois ses octets gardés sur ce téléphone, ou rien.
    garder: async (): Promise<string | undefined> => {
      if (!joint) return garde;
      const texte = coeur.nouveau_fichier(joint.nom, joint.sorte, joint.octets);
      await garderLeFichier(coeur.lire_fichier(texte).empreinte, joint.octets);
      return texte;
    },
  };
}

/// Les boutons qui joignent, tant que rien ne l'est.
export const BOUTONS_JOINDRE = `<button class="btn" id="piece" data-geste="joindre">${ic('attachment')}Joindre</button><button class="btn" data-geste="photo">${ic('camera')}Photo</button>`;
