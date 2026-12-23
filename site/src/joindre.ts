// Le fichier qu'on joint : le justificatif d'un apprenant, ou le document qu'un responsable envoie.
// Un PDF part tel quel. Une photo est refaite, plus petite : elle passe par les relais, et ce que le
// téléphone y avait écrit, comme le lieu où elle a été prise, n'en fait plus partie (règle 1). La
// documentation prend aussi les autres fichiers, tels quels.

import { extensionDe } from './documents';
import { propre } from './textes';

export interface FichierJoint {
  nom: string;
  /// Son type : une photo devient un JPEG.
  sorte: string;
  octets: Uint8Array;
}

/// La limite du cœur : au-delà, un fichier ne passe pas par les relais.
const AU_PLUS = 1_000_000;
// Une page A4 photographiée reste lisible à 1600 pixels. Une photo très détaillée, encore trop
// lourde, passe aux réglages suivants.
const REGLAGES = [
  { cote: 1600, qualite: 0.8 },
  { cote: 1600, qualite: 0.6 },
  { cote: 1200, qualite: 0.5 },
];

// Prendre une photo met la page en arrière-plan : les relais se reconnectent, l'écran se redessine,
// et un champ remplacé entre-temps perdrait la photo. Celui-ci vit donc à côté de l'écran. Safari
// veut le trouver dans la page.
let champ: HTMLInputElement | undefined;

/// Ouvre l'appareil photo ou les fichiers du téléphone, et rend le fichier choisi. `photo` : l'appareil
/// photo tout de suite, là où il y en a un.
export function choisir(rappel: (fichier: File) => void, accept = 'image/*,application/pdf', photo = false): void {
  if (!champ) {
    champ = Object.assign(document.createElement('input'), { type: 'file', hidden: true });
    document.documentElement.append(champ);
  }
  const ici = champ;
  ici.accept = accept;
  if (photo) ici.setAttribute('capture', 'environment');
  else ici.removeAttribute('capture');
  ici.value = '';
  ici.onchange = () => ici.files?.[0] && rappel(ici.files[0]);
  ici.click();
}

// Le cœur refuse un nom vide, trop long, ou avec des caractères de contrôle.
const nomPropre = (nom: string, extension: string) =>
  `${propre(nom.replace(/\.[^.]*$/, '').replace(/\p{C}/gu, '')).slice(0, 60) || 'document'}${extension && `.${extension}`}`;

const enPhoto = (image: HTMLImageElement, cote: number, qualite: number): Promise<Blob | null> => {
  const echelle = Math.min(1, cote / Math.max(image.naturalWidth, image.naturalHeight));
  const toile = document.createElement('canvas');
  toile.width = Math.max(1, Math.round(image.naturalWidth * echelle));
  toile.height = Math.max(1, Math.round(image.naturalHeight * echelle));
  const dessin = toile.getContext('2d')!;
  dessin.imageSmoothingQuality = 'high';
  // Une image sans fond deviendrait noire.
  dessin.fillStyle = '#fff';
  dessin.fillRect(0, 0, toile.width, toile.height);
  dessin.drawImage(image, 0, 0, toile.width, toile.height);
  return new Promise((ok) => toile.toBlob(ok, 'image/jpeg', qualite));
};

/// Un fichier que l'app ne montre pas : il part tel quel. Le navigateur ne connaît pas tous les types.
async function telQuel(fichier: File): Promise<FichierJoint> {
  if (fichier.size > AU_PLUS) throw new Error('fichier-trop-lourd');
  if (!fichier.size) throw new Error('fichier-vide');
  const sorte = /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(fichier.type) && fichier.type.length <= 100 ? fichier.type : 'application/octet-stream';
  return { nom: nomPropre(fichier.name, extensionDe(fichier.name)), sorte, octets: new Uint8Array(await fichier.arrayBuffer()) };
}

// Windows ne donne pas de type aux photos d'un iPhone. Envoyées telles quelles, elles diraient où elles
// ont été prises.
const PHOTO_SANS_TYPE = /\.hei[cf]$/i;

/// Prépare un fichier choisi : un PDF ou une photo, et avec `toutType`, n'importe quel autre. Ce qui ne
/// peut pas partir rend le code d'une erreur.
export async function preparer(fichier: File, toutType = false): Promise<FichierJoint> {
  if (fichier.type === 'application/pdf') {
    if (fichier.size > AU_PLUS) throw new Error('fichier-trop-lourd');
    const octets = new Uint8Array(await fichier.arrayBuffer());
    if (!new TextDecoder().decode(octets.subarray(0, 1024)).includes('%PDF-')) throw new Error('fichier-illisible');
    return { nom: nomPropre(fichier.name, 'pdf'), sorte: 'application/pdf', octets };
  }
  if (toutType && !fichier.type.startsWith('image/') && !PHOTO_SANS_TYPE.test(fichier.name)) return telQuel(fichier);
  // Une vidéo ou un document Word : seule une image se refait.
  if (fichier.type && !fichier.type.startsWith('image/')) throw new Error(fichier.size > AU_PLUS ? 'fichier-trop-lourd' : 'fichier-illisible');
  const adresse = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = adresse;
    await image.decode().catch(() => {
      throw new Error('fichier-illisible');
    });
    for (const { cote, qualite } of REGLAGES) {
      const photo = await enPhoto(image, cote, qualite);
      if (photo && photo.size <= AU_PLUS) return { nom: nomPropre(fichier.name, 'jpg'), sorte: 'image/jpeg', octets: new Uint8Array(await photo.arrayBuffer()) };
    }
    throw new Error('fichier-illisible');
  } finally {
    URL.revokeObjectURL(adresse);
  }
}
