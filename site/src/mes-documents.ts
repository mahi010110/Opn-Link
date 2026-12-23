// « Mes documents » : ce que l'apprenant doit signer, ce qu'il a signé, ce qu'on lui a envoyé à garder,
// ce qu'il a répondu aux demandes, et son dernier mot sur sa recherche. Le PDF d'un document signé se fait
// sur son téléphone, avec ses preuves.

import type { Contexte } from './contexte';
import type { DemandesRecues } from './demandes-recues';
import { avantLe, enRetard, iconeDe, sorteEtPoids } from './documents';
import type { DocumentsRecus } from './documents-recus';
import { enregistrer } from './enregistrer';
import type { ClasseGardee, DemandeGardee, DocumentGarde } from './etat';
import { lireLeFichier } from './fichiers';
import { lecteur } from './lecteur';
import type { MaRecherche } from './ma-recherche';
import { type Page, charger } from './pages';
import { AVANCEES, laSemaineDu, taRecherche } from './recherche';
import { codeDe } from './textes';
import { afficher, esc, heure, ic, jour, ligneDErreur } from './vue';

export interface PourMesDocuments {
  documents: DocumentsRecus;
  demandes: DemandesRecues;
  recherche: MaRecherche;
  coeur: Contexte['coeur'];
  responsable: (cle: string) => string;
  /// « redemandé par Awa Diallo », ou rien.
  redemande: (d: DocumentGarde) => string;
  signer: (id: string) => void;
  ouvrir: (id: string) => void;
  ouvrirLaDemande: (id: string) => void;
  ouvrirLaRecherche: () => void;
  faits: () => string;
  retour: () => void;
}

/// « reçu par Awa Diallo » : le premier responsable qui l'a eu.
const recuPar = (responsable: (cle: string) => string, recues: Record<string, number> = {}): string => {
  const par = Object.keys(recues).sort((a, b) => recues[a] - recues[b])[0];
  return par ? `reçu par ${responsable(par)}` : 'pas encore reçu';
};

export function mesDocuments(o: PourMesDocuments): Page {
  const { documents, demandes, recherche, coeur } = o;
  const ligne = (geste: string, icone: string, d: { id: string; titre: string }, etat: string[]) =>
    `<button class="rangee" data-geste="${geste}" data-envoi="${d.id}">${ic(icone, 'ic-20')}<div><b>${esc(d.titre)}</b><span class="mono">${esc(etat.filter(Boolean).join(' · '))}</span></div>${ic('chevron-right')}</button>`;
  /// « attestation-rc.pdf · mar. 17 nov. · reçu par Awa Diallo »
  const envoyee = (d: DemandeGardee) => {
    const { quand, mot, fichier, recues } = d.reponse!;
    const f = fichier ? coeur.lire_fichier(fichier) : undefined;
    return ligne('ouvrirLaDemande', f ? iconeDe(f.sorte) : 'message-reply', d, [f?.nom ?? (mot ? 'ta réponse' : 'c’est fait'), jour(quand), recuPar(o.responsable, recues)]);
  };
  /// « semaine du 16 nov. · ça avance · reçu par Awa Diallo »
  const saRecherche = (): string[] => {
    const p = recherche.points().at(-1);
    return p ? [ligne('ouvrirLaRecherche', 'briefcase', { id: 'recherche', titre: taRecherche(recherche.questionnaire()) }, [laSemaineDu(p.periode), AVANCEES[p.avancee].toLowerCase(), recuPar(o.responsable, p.recues)])] : [];
  };
  const bloc = (titre: string, lignes: string[]) => (lignes.length ? `<section class="bloc"><p class="etiquette">${titre}</p><div class="liste">${lignes.join('')}</div></section>` : '');
  return {
    rendre: () => {
      const blocs = [
        bloc('À signer', documents.aSigner().map((d) => ligne('signer', 'pen-square', d, [enRetard(d) ? 'en retard' : '', avantLe(d), o.redemande(d)]))),
        bloc('Signés', documents.signes().map((d) => ligne('ouvrir', 'file-text', d, [`signé le ${jour(d.signature!.quand)}`, sorteEtPoids(coeur.lire_fichier(d.fichier))]))),
        bloc('Envoyés', [...saRecherche(), ...demandes.repondues().map(envoyee)]),
        bloc('Reçus', documents.recus().map((d) => ligne('ouvrir', 'file-text', d, [o.responsable(d.par), sorteEtPoids(coeur.lire_fichier(d.fichier))]))),
      ].join('');
      afficher(
        'tel',
        'Mes documents',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Mes documents</h1></header>
         <main class="page">${blocs || '<p class="mono">Pas encore de document. Ceux que t’enverront les responsables arriveront ici.</p>'}</main>
         <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div>${o.faits()}</footer>`,
        { retour: o.retour, signer: (c) => o.signer(c.dataset.envoi!), ouvrir: (c) => o.ouvrir(c.dataset.envoi!), ouvrirLaDemande: (c) => o.ouvrirLaDemande(c.dataset.envoi!), ouvrirLaRecherche: o.ouvrirLaRecherche },
      );
    },
  };
}

export interface PourOuvrir {
  ctx: Contexte;
  documents: DocumentsRecus;
  id: string;
  classe: () => ClasseGardee;
  responsable: (cle: string) => string;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
}

/// Un document signé ou à garder : le lire, et l'enregistrer. Signé, il s'enregistre avec sa page de
/// signature et ses preuves.
export function ouvrirUnDocument(o: PourOuvrir): Page {
  const { coeur, moi } = o.ctx;
  const d = o.documents.un(o.id)!;
  const { sorte, empreinte } = coeur.lire_fichier(d.fichier);
  let prepare = false;
  let erreur = '';

  const etatDeLaSignature = (): string[] => {
    const { quand, recues, contreseing } = o.documents.un(o.id)!.signature!;
    return [`signé le ${jour(quand)}, ${heure(quand)}`, recuPar(o.responsable, recues), contreseing ? 'contresigné' : '', d.retrait ? 'retiré depuis' : ''];
  };
  const enregistrerLeSigne = async (octets: Uint8Array) => {
    const { signature, recu, contreseing } = { ...o.documents.un(o.id)!.signature!, signature: o.documents.un(o.id)!.signature!.texte };
    const { code, porte, acceptation, identites } = o.classe();
    const { lePdfSigne } = await charger(() => import('./papier'));
    enregistrer(await lePdfSigne({ code, secrets: coeur.secrets_de_la_classe(code) }, { porte, acceptation: acceptation!, identite: identites?.[0]?.texte, document: d.texte, signature, recu, contreseing }, octets, moi), sorte, `${d.titre}, signé`);
  };

  return lecteur({
    barre: 'Document',
    titre: d.titre,
    sous: (d.signature ? etatDeLaSignature() : [o.responsable(d.par), sorteEtPoids(coeur.lire_fichier(d.fichier))]).filter(Boolean).join(' · '),
    sorte,
    octets: () => lireLeFichier(empreinte),
    lu: true,
    touche: (_, pages) => {
      if (prepare) return '<button class="touche attend" disabled><span>Enregistrer<small>je prépare le PDF…</small></span></button>';
      return pages ? `<button class="touche" data-geste="garder">${ic('download', 'ic-24')}<span>Enregistrer${d.signature ? '<small>avec ta signature</small>' : ''}</span></button>` : '';
    },
    gestes: {
      garder: async () => {
        const octets = await lireLeFichier(empreinte);
        if (!octets || prepare) return;
        if (!d.signature) return enregistrer(octets, sorte, d.titre);
        [prepare, erreur] = [true, ''];
        o.redessiner();
        try {
          await enregistrerLeSigne(octets);
        } catch (e) {
          erreur = codeDe(e) === 'sans-reseau' ? 'Pas de réseau pour faire ce PDF. Réessaie quand il revient.' : 'Ce PDF n’a pas pu se faire. Les preuves de ta signature restent sur ce téléphone.';
        } finally {
          prepare = false;
          o.redessiner();
        }
      },
    },
    faits: () => `${erreur ? ligneDErreur(erreur) : ''}${o.faits()}`,
    retour: o.retour,
  });
}
