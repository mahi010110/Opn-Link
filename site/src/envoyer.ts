// Envoyer des documents à la classe ou à quelques apprenants, à signer ou à garder. Un PDF à signer
// s'essaie avant de partir : il doit s'afficher en entier, et pouvoir recevoir une signature.

import type { CoeurEntier } from './coeur';
import { nomDe } from './contexte';
import { enJour, joursEntre, lundiDe, nomDeLaSemaine, ouvre, plusJours } from './creneaux';
import type { EnvoiEnAttente } from './etat';
import { choisir, preparer } from './joindre';
import type { Page } from './pages';
import { examiner } from './papier';
import { ouvrirLePdf } from './pdf';
import { codeDe, propre } from './textes';
import type { Apprenant } from './tuteurs';
import { aQuelMoment, afficher, champDeTexte, dateIso, esc, ic, ligneDErreur, poids } from './vue';

/// Les fichiers choisis, et le reste s'il s'agit d'un envoi annulé, à reprendre.
export interface Depart {
  fichiers: File[];
  titres?: string[];
  pour?: string[];
  avant?: string;
}

export interface PourEnvoyer {
  coeur: CoeurEntier;
  classe: string;
  aSigner: boolean;
  /// Le chef a réservé au centre les documents à signer.
  pourLeCentre: boolean;
  apprenants: () => Apprenant[];
  /// L'heure où arrive ce qui part maintenant.
  arrivee: () => number;
  partir: (envoi: Omit<EnvoiEnAttente, 'part'>, fichiers: [empreinte: string, octets: Uint8Array][]) => void;
  faits: () => string;
  redessiner: () => void;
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

const VENDREDI = 5;
// Deux semaines jour par jour, puis chaque fin de semaine pendant deux mois.
const JOUR_PAR_JOUR = 14;
const JOURS_EN_TOUT = 70;
// Sans rien changer, chacun a au moins trois jours, jusqu'à la fin d'une semaine.
const AU_MOINS = 3;
const TITRE_AU_PLUS = 200;

const PHRASES: Record<string, string> = {
  'fichier-trop-lourd': 'Trop lourd pour partir d’ici : 1 Mo au plus. Exporte-le en plus léger, ou coupe-le en deux.',
  'fichier-illisible': 'Ce fichier ne s’ouvre pas. Choisis un PDF.',
  'pas-un-pdf': 'Ce fichier n’est pas un PDF. Enregistre ton document en PDF, puis choisis-le.',
  'pdf-protege': 'Ce PDF est protégé : personne ne pourrait le signer. Enregistre-le sans mot de passe.',
  'pdf-verrouille': 'Ce PDF est verrouillé par une signature : rien ne peut s’y ajouter. Choisis celui d’avant.',
  'sans-reseau': 'Pas de réseau pour ouvrir ce PDF. Choisis-le de nouveau quand il revient.',
};
const manqueAuTitre = (titre: string): string | undefined =>
  !titre ? 'Donne-lui un titre.' : new TextEncoder().encode(titre).length > TITRE_AU_PLUS ? 'Ce titre est trop long.' : undefined;
const phrase = (code: string) => PHRASES[code] ?? 'Ce PDF ne s’affiche pas en entier. Exporte-le de nouveau depuis ton logiciel.';

const enMajuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
/// « reglement-interieur_2026.pdf » devient « Reglement interieur 2026 ».
const titreDe = (nom: string): string => enMajuscule(propre(nom.replace(/\.[^.]*$/, '').replace(/[-_\s]+/g, ' ')));
const leJour = (date: string) => enMajuscule(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(enJour(date)));

function joursProposes(aujourdhui: string): string[] {
  const jours = Array.from({ length: JOURS_EN_TOUT }, (_, n) => plusJours(aujourdhui, n));
  return jours.filter((d, n) => ouvre(d) && (n < JOUR_PAR_JOUR || enJour(d).getDay() === VENDREDI));
}

export function envoyer(o: PourEnvoyer, depart: Depart): Page {
  const aujourdhui = dateIso(Date.now());
  let pieces: Piece[] = [];
  let numero = 0;
  // Rien : toute la classe.
  let pour = depart.pour && new Set(depart.pour);
  let avant = !o.aSigner ? undefined : depart.titres ? depart.avant : joursProposes(aujourdhui).find((d) => enJour(d).getDay() === VENDREDI && joursEntre(aujourdhui, d) >= AU_MOINS);
  let choisitLeJour = false;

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
  const destinataires = () => o.apprenants().filter((a) => !pour || pour.has(a.cle));

  const partir = () => {
    for (const p of pieces) p.erreurDuTitre = manqueAuTitre(propre(p.titre));
    if (pieces.some((p) => p.erreurDuTitre || !p.octets)) return o.redessiner();
    const documents = pieces.map((p) => ({ id: o.coeur.nouvel_identifiant(), titre: propre(p.titre), fichier: o.coeur.nouveau_fichier(p.nom, p.sorte, p.octets!) }));
    o.partir(
      { documents, aSigner: o.aSigner, pourLeCentre: o.pourLeCentre || undefined, pour: pour && [...pour], avant },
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
    choisir: () => {
      pour = pour ? undefined : new Set();
      o.redessiner();
    },
    cocher: (c: HTMLElement) => {
      if (!pour!.delete(c.dataset.cle!)) pour!.add(c.dataset.cle!);
      o.redessiner();
    },
    leJour: () => {
      choisitLeJour = !choisitLeJour;
      o.redessiner();
    },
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
  const lesNoms = (): string =>
    [...o.apprenants()]
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
      .map((a) => `<button class="rangee" role="checkbox" aria-checked="${pour!.has(a.cle)}" data-geste="cocher" data-cle="${a.cle}">${ic(pour!.has(a.cle) ? 'checkbox-on' : 'checkbox', 'ic-24')}<div><b>${esc(nomDe(a))}</b></div></button>`)
      .join('');
  const lesJours = (): string => {
    const groupes = new Map<string, string[]>();
    for (const d of joursProposes(aujourdhui)) {
      const titre = joursEntre(aujourdhui, d) < JOUR_PAR_JOUR ? nomDeLaSemaine(lundiDe(d), aujourdhui) : 'Plus tard';
      groupes.set(titre, [...(groupes.get(titre) ?? []), d]);
    }
    const un = (valeur: string, texte: string) => `<label><input type="radio" name="avant" value="${valeur}"${valeur === (avant ?? '') ? ' checked' : ''}><span class="rond"></span>${texte}</label>`;
    return `<div class="choix" role="radiogroup" aria-label="Avant le">${un('', 'Sans date')}</div>${[...groupes]
      .map(([titre, jours]) => `<section class="bloc"><p class="etiquette">${titre}</p><div class="choix" role="radiogroup" aria-label="${titre}">${jours.map((d) => un(d, leJour(d))).join('')}</div></section>`)
      .join('')}`;
  };

  return {
    rendre: () => {
      const n = o.apprenants().length;
      const choisis = destinataires();
      const sansPersonne = !!pour && !choisis.length;
      const aQui = !pour ? 'Toute la classe' : sansPersonne ? 'À choisir' : choisis.length === 1 ? esc(nomDe(choisis[0])) : `${choisis.length} apprenants`;
      const envoyerA = sansPersonne ? 'Envoyer' : !n ? 'Envoyer à la classe' : choisis.length === 1 ? `Envoyer à ${esc(nomDe(choisis[0]))}` : `Envoyer aux ${choisis.length}`;
      const pret = !sansPersonne && pieces.every((p) => p.octets);
      const arrive = o.arrivee();
      const suite = sansPersonne ? 'choisis à qui' : arrive > Date.now() ? `arrivera ${aQuelMoment(arrive)}` : '';
      afficher(
        'tel',
        o.aSigner ? 'À signer' : 'À garder',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">${o.aSigner ? 'À signer' : 'À garder'}</h1><span class="mono">${esc(o.classe)}</span></header>
         <main class="page">
           ${pieces.map(laPiece).join('')}
           <div class="note-gestes"><button class="btn" data-geste="ajouter">${ic('plus')}Ajouter un document</button></div>
           <div class="liste">
             <div class="rangee"><div><span class="mono">Pour</span><b>${aQui}</b>${pour || !n ? '' : `<span class="mono">${n} apprenant${n > 1 ? 's' : ''}</span>`}</div>${n ? `<button class="btn" id="choisir" data-geste="choisir">${pour ? 'Toute la classe' : 'Choisir'}</button>` : ''}</div>
             ${pour ? lesNoms() : ''}
             ${o.aSigner ? `<div class="rangee"><div><span class="mono">Avant le</span><b>${avant ? leJour(avant) : 'Sans date'}</b></div><button class="btn" id="le-jour" data-geste="leJour" aria-expanded="${choisitLeJour}">${choisitLeJour ? 'Fermer' : 'Changer'}</button></div>` : ''}
           </div>
           ${choisitLeJour ? lesJours() : ''}
           ${o.pourLeCentre ? '<p class="mono">Réservé au centre : lui seul reçoit les signatures.</p>' : ''}
         </main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button><button class="touche${pret ? '' : ' attend'}" data-geste="partir"${pret ? '' : ' disabled'}>${ic('send', 'ic-24')}<span>${envoyerA}${suite ? `<small>${suite}</small>` : ''}</span></button></div>${o.faits()}</footer>`,
        gestes,
      );
      for (const p of pieces) {
        const champ = document.querySelector<HTMLInputElement>(`#titre-${p.id}`);
        if (champ) champ.oninput = () => Object.assign(p, { titre: champ.value, erreurDuTitre: undefined });
      }
      for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="avant"]')) {
        radio.onchange = () => {
          avant = radio.value || undefined;
          o.redessiner();
        };
      }
    },
  };
}
