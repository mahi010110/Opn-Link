// Montrer un PDF dans l'app : pdf.js dessine ses pages, et rend leur texte. Une page faite de texte
// se lit alors à la taille de l'app, sur un téléphone où une page A4 serait illisible. Une page avec
// un tableau, des colonnes, des cases à cocher, un champ rempli ou une grande image ne se montre que
// dessinée : son texte seul dirait autre chose que la page.

import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';
import { charger } from './pages';

type PdfJs = Pick<typeof import('pdfjs-dist'), 'getDocument' | 'GlobalWorkerOptions' | 'OPS'>;

const adresse = (chemin: string) => new URL(`pdf/${chemin}`, document.baseURI).href;
const OUVRIER = adresse('pdf.worker.js');
const DECODEURS = ['wasm/openjpeg.wasm', 'wasm/jbig2.wasm', 'wasm/qcms_bg.wasm', 'standard_fonts/FoxitSymbol.pfb', 'standard_fonts/FoxitDingbats.pfb'].map(adresse);

let pdfjs: Promise<PdfJs> | undefined;
// pdf.js n'essaie qu'une fois de charger son ouvrier : on s'assure d'abord qu'il est là.
const chargerPdfJs = () =>
  (pdfjs ??= Promise.all([charger<PdfJs>(() => import(adresse('pdf.js'))), fetch(OUVRIER)]).then(
    ([module]) => {
      module.GlobalWorkerOptions.workerSrc = OUVRIER;
      return module;
    },
    () => {
      pdfjs = undefined;
      throw new Error('sans-reseau');
    },
  ));

export interface Bloc {
  titre: boolean;
  texte: string;
}

export interface PageDePdf {
  largeur: number;
  hauteur: number;
  /// Le texte de la page, dans l'ordre : rien, si elle n'en a pas.
  blocs: Bloc[];
  /// Son texte dit tout ce qu'elle montre.
  simple: boolean;
}

export interface PdfOuvert {
  pages: PageDePdf[];
  /// Dessine une page à la largeur de sa toile, en points de l'écran. Rend de quoi arrêter.
  dessiner: (page: number, toile: HTMLCanvasElement, largeur: number) => { fini: Promise<void>; arreter: () => void };
  fermer: () => void;
}

interface Bout {
  texte: string;
  x: number;
  y: number;
  largeur: number;
  taille: number;
  gras: boolean;
}
interface Ligne {
  droite: number;
  y: number;
  taille: number;
  gras: boolean;
  texte: string;
  /// Où le texte reprend après un vide, et si ce vide est grand.
  reprises: { x: number; grand: boolean }[];
}

// Une espace insécable garde « 13 h 30 » sur une ligne.
const ESPACES = /[^\S\u00a0\u202f]+/g;
const mediane = (nombres: number[]) => [...nombres].sort((a, b) => a - b)[Math.floor(nombres.length / 2)] ?? 0;

/// Range les bouts de texte d'une page en lignes, de haut en bas.
function enLignes(bouts: Bout[]): Ligne[] {
  const lignes: Bout[][] = [];
  for (const b of [...bouts].sort((a, c) => c.y - a.y || a.x - c.x)) {
    const ici = lignes[lignes.length - 1];
    if (ici && Math.abs(ici[0].y - b.y) < Math.max(ici[0].taille, b.taille) * 0.4) ici.push(b);
    else lignes.push([b]);
  }
  return lignes.map((ici) => {
    ici.sort((a, b) => a.x - b.x);
    let texte = '';
    let droite = ici[0].x;
    const reprises: Ligne['reprises'] = [];
    for (const b of ici) {
      const vide = b.x - droite;
      if (texte && vide > b.taille * 0.45 && !PUCE.test(`${texte.trim()} `)) reprises.push({ x: b.x, grand: vide > b.taille });
      texte += texte && vide > b.taille * 0.15 && !/\s$/.test(texte) && !/^\s/.test(b.texte) ? ` ${b.texte}` : b.texte;
      droite = Math.max(droite, b.x + b.largeur);
    }
    return { droite, y: ici[0].y, taille: mediane(ici.map((b) => b.taille)), gras: ici.every((b) => b.gras), texte: texte.replace(ESPACES, ' ').trim(), reprises };
  });
}

/// Deux colonnes, ou les cases d'un tableau : le texte de lignes qui se suivent reprend au même
/// endroit. Un petit vide aligné peut être un hasard dans un texte justifié : il en faut deux.
function enColonnes(lignes: Ligne[]): boolean {
  let indices = 0;
  lignes.slice(1).forEach((l, n) => {
    for (const r of l.reprises) {
      const dessus = lignes[n].reprises.find((x) => Math.abs(x.x - r.x) < 0.5);
      if (dessus) indices += dessus.grand && r.grand ? 2 : 1;
    }
  });
  return indices > 1;
}

const PUCE = /^([•●○■▪‣–—*-]|\(?\d{1,2}[.)]|\(?[a-z][.)]|§)\s/;
const INTITULE = /^(article|titre|chapitre|annexe|section|partie|préambule)\b/i;

/// Réunit les lignes d'une page en paragraphes et en titres. `corps` est la taille du texte courant.
function enBlocs(lignes: Ligne[], corps: number): Bloc[] {
  const droite = Math.max(...lignes.map((l) => l.droite));
  const ecarts = lignes.slice(1).map((l, n) => lignes[n].y - l.y);
  const interligne = mediane(ecarts.filter((e) => e < corps * 2)) || corps * 1.3;
  const blocs: (Bloc & { taille: number; gras: boolean })[] = [];
  lignes.forEach((l, n) => {
    const avant = lignes[n - 1];
    const bloc = blocs[blocs.length - 1];
    // Le premier mot de cette ligne tenait au bout de la précédente : l'auteur est allé à la ligne.
    const premier = l.texte.split(' ')[0].length * l.taille * 0.5;
    const suite =
      avant &&
      avant.y - l.y < interligne * 1.4 &&
      Math.abs(avant.taille - l.taille) < 0.5 &&
      avant.gras === l.gras &&
      !PUCE.test(l.texte) &&
      !INTITULE.test(l.texte) &&
      droite - avant.droite < premier + l.taille * 1.5;
    if (suite && bloc) bloc.texte += /[‐-]$/.test(bloc.texte) ? l.texte : ` ${l.texte}`;
    else blocs.push({ titre: false, texte: l.texte, taille: l.taille, gras: l.gras });
  });
  return blocs.map(({ texte, taille, gras }) => ({
    titre: texte.length < 120 && (taille > corps * 1.12 || ((gras || INTITULE.test(texte)) && !/[.;:,]$/.test(texte))),
    texte: texte.replace(/\u00ad\s?/g, ''),
  }));
}

/// Ce que la page montre en plus de son texte : la part que couvrent ses images, de 0 à 1, et les
/// petits carrés tracés, qui sont souvent des cases à cocher.
async function aCoteDuTexte(pdfjs: PdfJs, page: PDFPageProxy, surface: number): Promise<{ images: number; cases: boolean }> {
  const { fnArray, argsArray } = await page.getOperatorList();
  const { save, restore, transform, constructPath, paintFormXObjectBegin, paintFormXObjectEnd, paintImageXObject, paintInlineImageXObject, paintImageMaskXObject } = pdfjs.OPS;
  // Une image remplit un carré de 1 sur 1 : la matrice en cours donne sa surface.
  let matrice = 1;
  const piles: number[] = [];
  let couvert = 0;
  let cases = false;
  const attendues: string[] = [];
  const echelle = (m: number[]) => Math.abs(m[0] * m[3] - m[1] * m[2]);
  fnArray.forEach((operation, n) => {
    const args = argsArray[n];
    if (operation === save) piles.push(matrice);
    else if (operation === restore || operation === paintFormXObjectEnd) matrice = piles.pop() ?? 1;
    else if (operation === transform) matrice *= echelle(args as number[]);
    else if (operation === paintFormXObjectBegin) {
      piles.push(matrice);
      if (args?.[0]) matrice *= echelle(args[0] as number[]);
    } else if (operation === paintImageXObject || operation === paintInlineImageXObject || operation === paintImageMaskXObject) {
      couvert += matrice;
      if (typeof args[0] === 'string') attendues.push(args[0]);
    } else if (operation === constructPath && args?.[2]) {
      const [gauche, bas, droite, haut] = args[2] as ArrayLike<number> & Iterable<number>;
      const [large, haute] = [(droite - gauche) * Math.sqrt(matrice), (haut - bas) * Math.sqrt(matrice)];
      if (large > 5 && large < 25 && Math.abs(large - haute) < 3) cases = true;
    }
  });
  // Une image que pdf.js ne décode pas laisse un blanc, sans rien dire.
  for (const nom of attendues) {
    const image = await new Promise((ok) => (nom.startsWith('g_') ? page.commonObjs : page.objs).get(nom, ok));
    if (!image) throw new Error('pdf-incomplet');
  }
  return { images: couvert / surface, cases };
}

// Un champ de formulaire rempli, une note ou un tampon posés sur la page ne sont pas dans son texte.
const horsDuTexte = (a: { subtype: string; fieldValue?: unknown; checkBox?: boolean; radioButton?: boolean }) =>
  a.subtype === 'Widget' ? a.checkBox || a.radioButton || (a.fieldValue !== null && a.fieldValue !== undefined && a.fieldValue !== '') : !['Link', 'Popup'].includes(a.subtype);

// Word et LibreOffice écrivent leurs puces avec une police de symboles. Ses autres signes, une case
// cochée ou une flèche, n'ont pas de texte sûr : la page se montre alors dessinée.
const SYMBOLES = /symbol|dingbat|wingding|webding/i;
const PUCES_DE_SYMBOLE = /^[\uf0b7\uf0a7\uf0d8\u00b7\u2022\u25aa\u25cf\u25e6o§Ø-]$/;
const SANS_TEXTE = /[\ue000-\uf8ff\ufffd\u0000-\u0008]/;

async function lirePage(pdfjs: PdfJs, page: PDFPageProxy) {
  const { width: largeur, height: hauteur, transform } = page.getViewport({ scale: 1 });
  const { images, cases } = await aCoteDuTexte(pdfjs, page, largeur * hauteur);
  const [{ items }, annotations] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
  const police = (nom: string): { name?: string; bold?: boolean; black?: boolean; missingFile?: boolean } => (page.commonObjs.has(nom) ? page.commonObjs.get(nom) : {});
  let fidele = true;
  const bouts: Bout[] = [];
  for (const i of items) {
    if (!('str' in i) || !i.str.trim()) continue;
    const { name = '', bold, black, missingFile } = police(i.fontName);
    let texte = i.str;
    if (SYMBOLES.test(name)) {
      // Dessinée avec une autre police, une coche deviendrait un 4.
      if (missingFile) throw new Error('pdf-incomplet');
      if (PUCES_DE_SYMBOLE.test(texte.trim())) texte = '• ';
      else fidele = false;
    }
    if (SANS_TEXTE.test(texte)) fidele = false;
    // Le repère de l'écran, pour une page tournée : y descend, on le remet dans l'autre sens.
    const [a, b, c, d, e, f] = transform;
    const [ma, mb, , , mx, my] = i.transform;
    const [dx, dy] = [a * ma + c * mb, b * ma + d * mb];
    if (Math.abs(dy) > Math.abs(dx) * 0.05 || dx < 0) fidele = false;
    bouts.push({ texte, x: a * mx + c * my + e, y: hauteur - (b * mx + d * my + f), largeur: i.width, taille: Math.hypot(i.transform[2], i.transform[3]) || i.height, gras: !!(bold || black) || /bold|black/i.test(name) });
  }
  const lignes = enLignes(bouts);
  // Les images décodées ne restent pas : quarante pages numérisées rempliraient la mémoire.
  page.cleanup();
  const simple = lignes.length > 0 && fidele && !enColonnes(lignes) && images < 0.25 && !cases && !annotations.some(horsDuTexte);
  return { largeur, hauteur, lignes, simple };
}

/// La taille du texte courant, celle de la plupart des caractères.
const tailleCourante = (lignes: Ligne[]) => mediane(lignes.flatMap((l) => Array<number>(Math.ceil(l.texte.length / 20)).fill(l.taille)));

/// Ouvre un PDF et lit ses pages. Un PDF qui ne se montrerait pas en entier ne s'ouvre pas : on ne
/// signe pas une page où il manque quelque chose. L'erreur `sans-reseau` ne dit rien du PDF : il
/// manque de quoi le lire, et on peut recommencer.
export async function ouvrirLePdf(octets: Uint8Array): Promise<PdfOuvert> {
  const module = await chargerPdfJs();
  try {
    return await lireLePdf(module, octets);
  } catch (e) {
    await Promise.all(DECODEURS.map((a) => fetch(a))).catch(() => {
      throw new Error('sans-reseau');
    });
    throw e;
  }
}

async function lireLePdf(module: PdfJs, octets: Uint8Array): Promise<PdfOuvert> {
  const tache = module.getDocument({
    // pdf.js prend les octets pour lui : l'appelant garde les siens.
    data: octets.slice(),
    wasmUrl: adresse('wasm/'),
    standardFontDataUrl: adresse('standard_fonts/'),
    stopAtErrors: true,
    // Le nom des polices : sans lui, une case cochée passerait pour une lettre.
    fontExtraProperties: true,
    verbosity: 0,
  });
  try {
    const pdf: PDFDocumentProxy = await tache.promise;
    const lues: Awaited<ReturnType<typeof lirePage>>[] = [];
    for (let n = 1; n <= pdf.numPages; n++) lues.push(await lirePage(module, await pdf.getPage(n)));
    // Une page presque vide, comme la dernière, ne dit pas à elle seule quel est le texte courant.
    const partout = tailleCourante(lues.flatMap((p) => p.lignes));
    return {
      pages: lues.map(({ largeur, hauteur, lignes, simple }) => ({
        largeur,
        hauteur,
        simple,
        blocs: lignes.length ? enBlocs(lignes, lignes.length > 8 ? tailleCourante(lignes) : partout) : [],
      })),
      dessiner: (numero, toile, largeur) => {
        let rendu: RenderTask | undefined;
        let arrete = false;
        const fini = (async () => {
          const page = await pdf.getPage(numero + 1);
          if (arrete) return;
          const viewport = page.getViewport({ scale: largeur / lues[numero].largeur });
          toile.width = Math.round(viewport.width);
          toile.height = Math.round(viewport.height);
          rendu = page.render({ canvas: toile, viewport });
          await rendu.promise;
        })();
        return {
          fini,
          arreter: () => {
            arrete = true;
            rendu?.cancel();
          },
        };
      },
      fermer: () => void tache.destroy(),
    };
  } catch (e) {
    void tache.destroy();
    throw e;
  }
}
