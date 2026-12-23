// « Documentation », dans la classe, chez les responsables : les supports déposés, en ajouter un, en
// retirer un.

import type { ContexteEntier } from './contexte';
import { estArrive } from './creneaux';
import type { DepartDuSupport } from './deposer';
import { ceQuEst, iconeDuSupport, nomDuFichier, ouvrirLeSupport, recherche } from './documentation';
import { lireLeTexte, seLitIci } from './documents';
import { enregistrer } from './enregistrer';
import type { ClasseGardee, SupportGarde } from './etat';
import { garderLeFichier, lireLeFichier } from './fichiers';
import { dans } from './page-suivie';
import { type Page, charger } from './pages';
import type { Supports } from './supports';
import type { Apprenant } from './tuteurs';
import { aQuelMoment, esc, heure, ic, jour } from './vue';

export interface PourLesSupports {
  ctx: ContexteEntier;
  supports: Supports;
  classe: () => ClasseGardee;
  nomDeLaClasse: () => string;
  apprenants: () => Apprenant[];
  /// Le nom d'un autre responsable, ou rien si c'est soi.
  responsable: (cle: string) => string | undefined;
  /// L'heure où arrive ce qui part maintenant.
  arrivee: () => number;
  faits: () => string;
  /// Ouvre un autre écran à la place de celui-ci.
  vers: (page: Page) => void;
  /// Revient à l'onglet.
  onglet: () => void;
  redessiner: () => void;
}

export function ecransDeLaDocumentation(o: PourLesSupports) {
  const { supports } = o;
  const { coeur } = o.ctx;
  const deplies = new Set<string>();
  const qui = (s: SupportGarde) => o.responsable(s.par) ?? 'Toi';

  const ouvrir = (s: SupportGarde): string => {
    if (s.lien) return `<a class="btn" href="${esc(s.lien)}" target="_blank" rel="noopener noreferrer">${ic('external-link')}Ouvrir</a>`;
    if (!s.arrive) return '<span class="mono">le fichier arrive</span>';
    const [geste, icone, mot] = seLitIci(coeur.lire_fichier(s.fichier!).sorte) ? ['ouvrirLeSupport', 'eye', 'Ouvrir'] : ['enregistrerLeSupport', 'download', 'Enregistrer'];
    return `<button class="btn" id="ouvrir-${s.id}" data-geste="${geste}" data-support="${s.id}">${ic(icone)}${mot}</button>`;
  };
  const ligne = (s: SupportGarde): string => {
    const attente = supports.retrait(s.id);
    if (attente) return `<div class="rangee"><div><b>${esc(s.titre)}</b><span class="mono">sera retiré ${dans(attente.part)}</span></div><button class="btn" data-geste="annulerRetrait" data-envoi="${s.id}">${ic('undo')}Annuler</button></div>`;
    const deplie = deplies.has(s.id);
    const titre = `<button class="rangee" id="support-${s.id}" data-geste="deplierLeSupport" data-support="${s.id}" aria-expanded="${deplie}">${ic(iconeDuSupport(coeur, s), 'ic-20')}<div><b>${esc(s.titre)}</b><span class="mono">${esc(ceQuEst(coeur, s, qui(s)))}</span></div>${ic(deplie ? 'chevron-up' : 'chevron-down')}</button>`;
    if (!deplie) return titre;
    const quand = estArrive(s) ? `Déposé le ${jour(s.quand)}, ${heure(s.quand)}.` : `Arrivera ${aQuelMoment(s.arrivee)}.`;
    return `${titre}<div class="depliee bloc"><p class="mono">${quand}</p><div class="note-gestes">${ouvrir(s)}<button class="btn" id="retirer-${s.id}" data-geste="retirerLeSupport" data-support="${s.id}">${ic('trash')}Retirer</button></div></div>`;
  };
  const bloc = (titre: string, liste: SupportGarde[]) => (liste.length ? `<section class="bloc"><p class="etiquette">${titre}</p><div class="liste">${liste.map(ligne).join('')}</div></section>` : '');
  const liste = recherche(coeur, (trouves) => bloc('Toute la classe', trouves.filter((s) => !s.pour)) + bloc('Les responsables seulement', trouves.filter((s) => s.pour)));

  const deposer = async (depart?: DepartDuSupport) => {
    const { deposer: fenetre } = await charger(() => import('./deposer'));
    o.vers(
      fenetre(
        {
          classe: o.nomDeLaClasse(),
          apprenants: o.apprenants,
          arrivee: o.arrivee,
          partir: async ({ titre, reserve, lien, piece }) => {
            const fichier = piece && coeur.nouveau_fichier(piece.nom, piece.sorte, piece.octets);
            if (fichier) await garderLeFichier(coeur.lire_fichier(fichier).empreinte, piece.octets);
            supports.preparer({ titre, reserve: reserve || undefined, lien, fichier });
            o.onglet();
          },
          faits: o.faits,
          redessiner: o.redessiner,
          retour: o.onglet,
        },
        depart,
      ),
    );
  };

  return {
    onglet: (): { contenu: string; touche: string } => {
      const { supportEnAttente: attente } = o.classe();
      const tous = supports.enVigueur();
      const quiPart = attente
        ? `<div class="liste"><div class="rangee"><div><b>${esc(attente.titre)}</b><span class="mono">part ${attente.reserve ? 'aux responsables' : 'à la classe'} ${dans(attente.part)}</span></div><button class="btn" data-geste="annulerLeSupport">${ic('undo')}Annuler</button></div></div>`
        : '';
      const vide = attente ? '' : '<p class="mono">Pas encore de support. Ajoute un fichier ou un lien : la classe le retrouve ici jusqu’à sa fermeture.</p>';
      return {
        contenu: quiPart + (tous.length ? liste.html(tous) : vide),
        touche: attente ? '' : `<button class="touche" data-geste="deposer">${ic('plus', 'ic-24')}<span>Ajouter un support</span></button>`,
      };
    },
    suivreLaSaisie: () => liste.suivreLaSaisie(supports.enVigueur),
    gestes: {
      deposer: () => deposer(),
      // Annuler rend ce qui allait partir : on corrige, puis on l'ajoute de nouveau.
      annulerLeSupport: async () => {
        const { fichier } = o.classe().supportEnAttente ?? {};
        const f = fichier ? coeur.lire_fichier(fichier) : undefined;
        const octets = f && (await lireLeFichier(f.empreinte));
        const attente = supports.annulerLeSupport();
        if (attente) void deposer({ ...attente, piece: f && octets && { nom: f.nom, sorte: f.sorte, octets } });
      },
      deplierLeSupport: (c: HTMLElement) => {
        if (!deplies.delete(c.dataset.support!)) deplies.add(c.dataset.support!);
        o.redessiner();
      },
      ouvrirLeSupport: async (c: HTMLElement) => {
        const s = supports.un(c.dataset.support!);
        if (s) o.vers(await ouvrirLeSupport(coeur, s, qui(s), o.faits, o.onglet));
      },
      enregistrerLeSupport: async (c: HTMLElement) => {
        const s = supports.un(c.dataset.support!);
        const f = s?.fichier && lireLeTexte(coeur, s.fichier);
        const octets = f && (await lireLeFichier(f.empreinte));
        if (octets) enregistrer(octets, f.sorte, nomDuFichier(s!.titre, f));
      },
      retirerLeSupport: (c: HTMLElement) => supports.retirer(c.dataset.support!),
    },
  };
}
