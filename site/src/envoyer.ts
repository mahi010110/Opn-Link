// Envoyer des documents à la classe ou à quelques apprenants, à signer ou à garder. Un PDF à signer
// s'essaie avant de partir : il doit s'afficher en entier, et pouvoir recevoir une signature.

import type { CoeurEntier } from './coeur';
import type { EnvoiEnAttente } from './etat';
import { choisir, preparer } from './joindre';
import type { Page } from './pages';
import { examiner } from './papier';
import { ouvrirLePdf } from './pdf';
import { type Destination, type PourChoisir, choisirAQui, enMajuscule, leJourPropose, manqueAuTitre } from './pour-envoyer';
import { codeDe, propre } from './textes';
import { afficher, champDeTexte, esc, ic, ligneDErreur, poids } from './vue';

/// Les fichiers choisis, et le reste s'il s'agit d'un envoi annulé, à reprendre.
export interface Depart extends Destination {
  fichiers: File[];
  titres?: string[];
}

export interface PourEnvoyer extends PourChoisir {
  coeur: CoeurEntier;
  classe: string;
  aSigner: boolean;
  /// Le chef a réservé au centre les documents à signer.
  pourLeCentre: boolean;
  partir: (envoi: Omit<EnvoiEnAttente, 'part'>, fichiers: [empreinte: string, octets: Uint8Array][]) => void;
  faits: () => string;
  retour: () => void;
}

interface Piece {
  id: string;
  nom: string;
  titre: string;
  sorte: string;
  /// Le fichier, une fois essayé.
  octets?: Uint8Array;
  pages?: number;
  avecCase?: boolean;
  refus?: string;
  erreurDuTitre?: string;
}

const PHRASES: Record<string, string> = {
  'fichier-trop-lourd': 'Trop lourd pour partir d’ici : 1 Mo au plus. Exporte-le en plus léger, ou coupe-le en deux.',
  'fichier-illisible': 'Ce fichier ne s’ouvre pas. Choisis un PDF.',
  'pas-un-pdf': 'Ce fichier n’est pas un PDF. Enregistre ton document en PDF, puis choisis-le.',
  'pdf-protege': 'Ce PDF est protégé : personne ne pourrait le signer. Enregistre-le sans mot de passe.',
  'pdf-verrouille': 'Ce PDF est verrouillé par une signature : rien ne peut s’y ajouter. Choisis celui d’avant.',
  'sans-reseau': 'Pas de réseau pour ouvrir ce PDF. Choisis-le de nouveau quand il revient.',
};
const phrase = (code: string) => PHRASES[code] ?? 'Ce PDF ne s’affiche pas en entier. Exporte-le de nouveau depuis ton logiciel.';

/// « reglement-interieur_2026.pdf » devient « Reglement interieur 2026 ».
const titreDe = (nom: string): string => enMajuscule(propre(nom.replace(/\.[^.]*$/, '').replace(/[-_\s]+/g, ' ')));

export function envoyer(o: PourEnvoyer, depart: Depart): Page {
  let pieces: Piece[] = [];
  let numero = 0;
  const aQui = choisirAQui(o, { pour: depart.pour, avant: depart.titres || !o.aSigner ? depart.avant : leJourPropose() }, o.aSigner);

  const essayer = async (piece: Piece, fichier: File) => {
    try {
      const { nom, sorte, octets } = await preparer(fichier);
      Object.assign(piece, { nom, sorte });
      if (o.aSigner) {
        Object.assign(piece, await examiner(octets));
        (await ouvrirLePdf(octets)).fermer();
      }
      piece.octets = octets;
    } catch (e) {
      piece.refus = phrase(codeDe(e));
    }
    if (pieces.includes(piece)) o.redessiner();
  };
  const ajouter = (fichier: File, titre = titreDe(fichier.name), aLaPlaceDe?: string) => {
    const piece: Piece = { id: String(++numero), nom: fichier.name, titre, sorte: fichier.type };
    pieces = aLaPlaceDe ? pieces.map((p) => (p.id === aLaPlaceDe ? piece : p)) : [...pieces, piece];
    void essayer(piece, fichier);
  };
  depart.fichiers.forEach((f, n) => ajouter(f, depart.titres?.[n]));

  const choisirUn = (aLaPlaceDe?: string) =>
    choisir(
      (fichier) => {
        ajouter(fichier, undefined, aLaPlaceDe);
        o.redessiner();
      },
      o.aSigner ? 'application/pdf' : undefined,
    );

  const partir = () => {
    for (const p of pieces) p.erreurDuTitre = manqueAuTitre(propre(p.titre), { vide: 'Donne-lui un titre.', long: 'Ce titre est trop long.' });
    if (pieces.some((p) => p.erreurDuTitre || !p.octets)) return o.redessiner();
    const documents = pieces.map((p) => ({ id: o.coeur.nouvel_identifiant(), titre: propre(p.titre), fichier: o.coeur.nouveau_fichier(p.nom, p.sorte, p.octets!) }));
    o.partir(
      { documents, aSigner: o.aSigner, pourLeCentre: o.pourLeCentre || undefined, ...aQui.choix() },
      documents.map((d, n) => [o.coeur.lire_fichier(d.fichier).empreinte, pieces[n].octets!]),
    );
  };

  const gestes = {
    retour: o.retour,
    ajouter: () => choisirUn(),
    changer: (c: HTMLElement) => choisirUn(c.dataset.piece),
    enlever: (c: HTMLElement) => {
      pieces = pieces.filter((p) => p.id !== c.dataset.piece);
      o.redessiner();
    },
    ...aQui.gestes,
    partir,
  };

  const laPiece = (p: Piece): string => {
    const seule = pieces.length === 1;
    const pages = p.pages ? `${p.pages} page${p.pages > 1 ? 's' : ''} · ` : '';
    const etat = p.refus ? '' : `<span class="mono">${p.octets ? pages + poids(p.octets.length) : 'J’essaie de l’ouvrir…'}</span>`;
    return `<section class="bloc">
      <div class="fichier${p.refus ? ' faux' : ''}">${ic(p.sorte.startsWith('image') ? 'image' : 'file-text', 'ic-24')}<div><b>${esc(p.nom)}</b>${etat}</div><button class="btn" id="piece-${p.id}" data-geste="${seule ? 'changer' : 'enlever'}" data-piece="${p.id}">${seule ? 'Changer' : 'Enlever'}</button></div>
      ${p.refus ? ligneDErreur(p.refus) : champDeTexte(`titre-${p.id}`, 'Son titre', p.titre, ' autocomplete="off"', p.erreurDuTitre)}
      ${p.avecCase ? '<p class="mono">La signature de chacun ira dans la case prévue du PDF.</p>' : ''}
    </section>`;
  };

  return {
    rendre: () => {
      afficher(
        'tel',
        o.aSigner ? 'À signer' : 'À garder',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">${o.aSigner ? 'À signer' : 'À garder'}</h1><span class="mono">${esc(o.classe)}</span></header>
         <main class="page">
           ${pieces.map(laPiece).join('')}
           <div class="note-gestes"><button class="btn" data-geste="ajouter">${ic('plus')}Ajouter un document</button></div>
           ${aQui.lignes()}
           ${o.pourLeCentre ? '<p class="mono">Réservé au centre : lui seul reçoit les signatures.</p>' : ''}
         </main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>${aQui.touche(pieces.every((p) => p.octets))}</div>${o.faits()}</footer>`,
        gestes,
      );
      for (const p of pieces) {
        const champ = document.querySelector<HTMLInputElement>(`#titre-${p.id}`);
        if (champ) champ.oninput = () => Object.assign(p, { titre: champ.value, erreurDuTitre: undefined });
      }
      aQui.poser();
    },
  };
}
