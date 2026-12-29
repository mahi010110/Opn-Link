// « Suivi », dans la classe, chez les responsables : les demandes et les documents qui sont partis, où
// on en est, et de quoi en envoyer d'autres.

import type { AMontrer } from './a-la-salle';
import type { ContexteEntier } from './contexte';
import type { DemandesEnvoyees } from './demandes-envoyees';
import { demander } from './demander';
import { avantLe, estEnRetard, parUrgence } from './documents';
import type { DocumentsEnvoyes } from './documents-envoyes';
import type { Depart } from './envoyer';
import type { Partage, Suivis } from './envoyes';
import type { ClasseGardee, DemandeEnAttente, DemandeGardee, DocumentGarde } from './etat';
import { aLOrdinateur } from './fenetres';
import { garderLesFichiers, lireLeFichier } from './fichiers';
import { type CaseDeGrille, type Colonne, grilleDeLaClasse } from './grille';
import { choisir } from './joindre';
import { type PourUneDemande, pageDUneDemande } from './page-demande';
import { type PourUnDocument, pageDUnDocument } from './page-document';
import { dans, ouEnSont, uneLigne } from './page-suivie';
import { type Page, charger } from './pages';
import type { Apprenant } from './tuteurs';
import { esc, heure, ic, jour } from './vue';
import type { Ensemble } from './vue-salle';

export interface PourLeSuivi extends Omit<PourUnDocument & PourUneDemande, 'coeur'> {
  ctx: ContexteEntier;
  documents: DocumentsEnvoyes;
  demandes: DemandesEnvoyees;
  classe: () => ClasseGardee;
  apprenants: () => Apprenant[];
  /// La ligne qui ouvre le tableau de la classe.
  ouEnEstChacun: () => string;
  /// Ouvre un autre écran à la place de celui-ci.
  vers: (page: Page) => void;
}

export function ecransDuSuivi(o: PourLeSuivi) {
  const { documents, demandes } = o;
  const { coeur } = o.ctx;
  const [desDocuments, desDemandes] = [ouEnSont(documents), ouEnSont(demandes)];
  const { quelques } = desDocuments;

  const envoyerDesDocuments = async (aSigner: boolean, depart: Depart) => {
    const { envoyer } = await charger(() => import('./envoyer'));
    o.vers(
      envoyer(
        {
          coeur,
          classe: o.nomDeLaClasse(),
          aSigner,
          pourLeCentre: aSigner && documents.reserves(),
          apprenants: o.apprenants,
          arrivee: o.arrivee,
          partir: async (prepare, fichiers) => {
            await garderLesFichiers(fichiers);
            documents.preparer(prepare);
            o.suivi();
          },
          faits: o.faits,
          redessiner: o.redessiner,
          retour: o.suivi,
        },
        depart,
      ),
    );
  };
  const nouvelleDemande = (depart?: DemandeEnAttente) =>
    o.vers(
      demander(
        {
          classe: o.nomDeLaClasse(),
          apprenants: o.apprenants,
          arrivee: o.arrivee,
          partir: (prepare) => {
            demandes.preparer(prepare);
            o.suivi();
          },
          faits: o.faits,
          redessiner: o.redessiner,
          retour: o.suivi,
        },
        depart,
      ),
    );

  /// « Léa Martin · pas encore signé », ou « 19 sur 24 »
  const avancement = <T extends Partage>({ combien }: ReturnType<typeof ouEnSont<T>>, x: T, oui: string, non: string): string => {
    const { fait, total } = combien(x);
    return x.pour && total === 1 ? `${quelques(x.pour)} · ${fait ? oui : non}` : `${fait} sur ${total}`;
  };
  const etatDuDocument = (d: DocumentGarde): string[] => {
    if (d.retrait) return [`signé par ${desDocuments.combien(d).fait}`];
    const quand = desDocuments.dernierJour(d);
    return d.aSigner ? [avancement(desDocuments, d, 'signé', 'pas encore signé'), quand] : [d.pour ? quelques(d.pour) : 'Toute la classe', quand || `envoyé le ${jour(d.quand)}`];
  };
  const etatDeLaDemande = (d: DemandeGardee): string[] => {
    const n = Object.keys(d.reponses ?? {}).length;
    return d.retrait ? [`${n} réponse${n > 1 ? 's' : ''}`] : [avancement(desDemandes, d, 'a répondu', 'pas encore répondu'), desDemandes.dernierJour(d)];
  };

  const rangee = (geste: 'document' | 'demande', { id, titre }: Partage, etat: string[]): string => {
    const attente = documents.retrait(id);
    return attente
      ? `<div class="rangee"><div><b>${esc(titre)}</b><span class="mono">sera ${geste === 'demande' ? 'retirée' : 'retiré'} ${dans(attente.part)}</span></div><button class="btn" data-geste="annulerRetrait" data-envoi="${id}">${ic('undo')}Annuler</button></div>`
      : `<button class="rangee" data-geste="${geste}" data-envoi="${id}"><div><b>${esc(titre)}</b><span class="mono">${uneLigne(etat)}</span></div>${ic('chevron-right')}</button>`;
  };
  const lesDocuments = (liste: DocumentGarde[]) => liste.map((d) => rangee('document', d, etatDuDocument(d)));
  const lesDemandes = (liste: DemandeGardee[]) => liste.map((d) => rangee('demande', d, etatDeLaDemande(d)));
  const seRetire = ({ id }: Partage) => !!documents.retrait(id);

  /// Ce qui n'est demandé qu'à une personne n'a pas sa colonne : ses autres cases seraient vides.
  const enColonne = ({ pour }: Partage) => pour?.length !== 1;
  /// À l'ordinateur, la classe entière : une colonne par demande et par document à signer. Ce qui manque
  /// encore d'abord, et le plus pressé en tête.
  const grille = (aSigner: DocumentGarde[]): string => {
    const colonne =
      <T extends Partage>(suivis: Suivis<T>, geste: string, { combien }: ReturnType<typeof ouEnSont<T>>, oui: string, non: string) =>
      (x: T): { x: Partage; manque: boolean; colonne: Colonne } => {
        const { fait, total } = combien(x);
        const concernes = new Map(suivis.destinataires(x).map((a) => [a.cle, a]));
        const manquent = new Set(suivis.sansReponse(x).map((a) => a.cle));
        const laCase = (cle: string): CaseDeGrille => {
          const a = concernes.get(cle);
          if (!a) return { etat: 'ailleurs', dit: 'pas demandé' };
          if (!manquent.has(cle)) return { etat: 'faite', mot: oui, dit: oui };
          return estEnRetard(x, a) ? { etat: 'absent', mot: 'en retard', dit: 'en retard' } : { dit: non };
        };
        return { x, manque: manquent.size > 0, colonne: { ouvre: `data-geste="${geste}" data-envoi="${x.id}"`, titre: `<b>${esc(x.titre)}</b><span class="mono">${fait} sur ${total}${avantLe(x) && `<br>${avantLe(x)}`}</span>`, laCase } };
      };
    const colonnes = [
      ...demandes.enVigueur().filter(enColonne).map(colonne(demandes, 'demande', desDemandes, 'reçue', 'pas encore répondu')),
      ...aSigner.filter(enColonne).map(colonne(documents, 'document', desDocuments, 'signé', 'pas encore signé')),
    ].sort((a, b) => Number(b.manque) - Number(a.manque) || parUrgence(a.x, b.x));
    const apprenants = o.apprenants();
    return colonnes.length && apprenants.length ? grilleDeLaClasse({ nom: 'Qui a répondu, qui a signé', colonnes: colonnes.map((c) => c.colonne), apprenants, large: true }) : '';
  };
  const bloc = (titre: string, lignes: string[]) => (lignes.length ? `<section class="bloc"><p class="etiquette">${titre}</p><div class="liste">${lignes.join('')}</div></section>` : '');
  const quiPart = (titre: string, { pour, part }: { pour?: string[]; part: number }, geste: string) =>
    `<div class="rangee"><div><b>${esc(titre)}</b><span class="mono">part ${pour ? `à ${esc(quelques(pour))}` : 'à la classe'} ${dans(part)}</span></div><button class="btn" data-geste="${geste}">${ic('undo')}Annuler</button></div>`;

  /// L'onglet « Suivi » : ce qui part, les demandes, les documents, et les gestes pour en envoyer.
  const onglet = (): { contenu: string; touche: string; boutons: string } => {
    const { envoiEnAttente, demandeEnAttente } = o.classe();
    const enVigueur = documents.enVigueur();
    const aSigner = enVigueur.filter((d) => d.aSigner);
    const enGrille = aLOrdinateur() ? grille(aSigner) : '';
    // Ce que la grille ne dit pas : un retrait qu'on peut encore annuler, et ce qui ne concerne qu'une personne.
    const horsGrille = (x: Partage) => !enGrille || seRetire(x) || !enColonne(x);
    const partent = [
      demandeEnAttente ? quiPart(demandeEnAttente.titre, demandeEnAttente, 'annulerLaDemande') : '',
      envoiEnAttente ? quiPart(envoiEnAttente.documents.map((d) => d.titre).join(', '), envoiEnAttente, 'annulerEnvoi') : '',
    ].join('');
    const blocs = [
      enGrille,
      bloc('Demandes', lesDemandes(demandes.enVigueur().filter(horsGrille))),
      bloc('À signer', lesDocuments(aSigner.filter(horsGrille))),
      bloc('À garder', lesDocuments(enVigueur.filter((d) => !d.aSigner))),
      bloc('Retirés', [...lesDemandes(demandes.retires()), ...lesDocuments(documents.retires())]),
    ].join('');
    const peutFaireSigner = documents.peutFaireSigner();
    const boutons = `${peutFaireSigner ? `<button class="btn" data-geste="documentASigner">${ic('pen-square')}Document à signer</button>` : ''}<button class="btn" data-geste="documentAGarder">${ic('file-text')}Document à garder</button>`;
    return {
      contenu: `${o.ouEnEstChacun()}
        ${partent ? `<div class="liste">${partent}</div>` : ''}
        ${blocs || partent ? blocs : '<p class="mono">Rien à suivre pour l’instant. Demande quelque chose à la classe, ou envoie-lui un document.</p>'}
        ${peutFaireSigner ? '' : '<p class="mono">Les documents à signer viennent du centre.</p>'}`,
      boutons: envoiEnAttente ? '' : boutons,
      touche: demandeEnAttente ? '' : `<button class="touche" data-geste="nouvelleDemande">${ic('plus', 'ic-24')}<span>Nouvelle demande</span></button>`,
    };
  };

  /// Dans « À suivre », sur l'écran d'entrée : ce qu'on attend encore, le plus pressé d'abord, avec
  /// « Relancer ».
  const aSuivre = (): string[] => {
    const ligne = <T extends Partage>(suivis: Suivis<T>, { quiManque }: ReturnType<typeof ouEnSont<T>>) => (x: T): [Partage, string] => {
      const relance = suivis.relanceDuJour(x);
      const bouton = relance ? '' : `<button class="btn" data-geste="relancer" data-envoi="${x.id}">Relancer</button>`;
      return [x, `<div class="rangee"><div><b>${esc(x.titre)}</b><span class="mono">${uneLigne([...quiManque(x), relance ? `relance à ${heure(relance.quand)}` : ''])}</span></div>${bouton}</div>`];
    };
    return [...demandes.aSuivre().map(ligne(demandes, desDemandes)), ...documents.aSuivre().map(ligne(documents, desDocuments))].sort(([a], [b]) => parUrgence(a, b)).map(([, html]) => html);
  };

  /// La page d'un document ou d'une demande. « Retour » ramène à l'onglet, ou d'où elle s'ouvre.
  const ouvrir = (geste: 'document' | 'demande', id: string, retour = o.suivi) => {
    const pour = { ...o, coeur, suivi: retour };
    o.vers(geste === 'document' ? pageDUnDocument(pour, id) : pageDUneDemande(pour, id));
  };

  /// Où en est la classe d'un document ou d'une demande, pour l'écran de la salle. Rien une fois retiré.
  const ensemble = ({ quoi, id }: AMontrer): Ensemble | undefined => {
    const dit = <T extends Partage>(suivis: Suivis<T>, { combien }: ReturnType<typeof ouEnSont<T>>) => {
      const x = suivis.un(id!);
      return x && !x.retrait ? { demande: quoi === 'demande', titre: x.titre, ...combien(x) } : undefined;
    };
    return quoi === 'demande' ? dit(demandes, desDemandes) : dit(documents, desDocuments);
  };

  return {
    onglet,
    aSuivre,
    ouvrir,
    ensemble,
    gestes: {
      document: (c: HTMLElement) => ouvrir('document', c.dataset.envoi!),
      demande: (c: HTMLElement) => ouvrir('demande', c.dataset.envoi!),
      // Chacun ne connaît que les siens.
      relancer: (c: HTMLElement) => {
        demandes.relancer(c.dataset.envoi!);
        documents.relancer(c.dataset.envoi!);
      },
      annulerRetrait: (c: HTMLElement) => documents.annulerLeRetrait(c.dataset.envoi!),
      documentASigner: () => choisir((f) => envoyerDesDocuments(true, { fichiers: [f] }), 'application/pdf'),
      documentAGarder: () => choisir((f) => envoyerDesDocuments(false, { fichiers: [f] })),
      nouvelleDemande: () => nouvelleDemande(),
      // Annuler rend ce qui allait partir : on corrige, puis on l'envoie de nouveau.
      annulerLaDemande: () => {
        const attente = demandes.annulerLaDemande();
        if (attente) nouvelleDemande(attente);
      },
      annulerEnvoi: async () => {
        const { envoiEnAttente: attente } = o.classe();
        if (!attente) return;
        const fichiers = attente.documents.map(({ fichier }) => coeur.lire_fichier(fichier));
        const octets = await Promise.all(fichiers.map((f) => lireLeFichier(f.empreinte)));
        if (!documents.annulerLEnvoi()) return; // Il est parti entre-temps.
        const { aSigner, pour, avant } = attente;
        void envoyerDesDocuments(aSigner, {
          fichiers: fichiers.map((f, n) => new File([octets[n] as Uint8Array<ArrayBuffer>], f.nom, { type: f.sorte })),
          titres: attente.documents.map((d) => d.titre),
          pour,
          avant,
        });
      },
    },
  };
}
