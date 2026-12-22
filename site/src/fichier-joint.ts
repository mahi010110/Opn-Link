// Le fichier joint à une annonce : le lire, et l'enregistrer.

import { type Fichier, sorteEtPoids } from './documents';
import { lireLeFichier } from './fichiers';
import { lecteur } from './lecteur';
import type { Page } from './pages';

export const lireLeJoint = (f: Fichier, qui: string, faits: () => string, retour: () => void): Page =>
  lecteur({
    barre: 'Document',
    titre: f.nom.replace(/\.[^.]*$/, ''),
    sous: `${qui} · ${sorteEtPoids(f)}`,
    sorte: f.sorte,
    octets: () => lireLeFichier(f.empreinte),
    lu: true,
    faits,
    retour,
  });
