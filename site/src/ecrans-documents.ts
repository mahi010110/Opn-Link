// « Suivi » et ses documents, chez les responsables : ce qui est parti, qui a signé, relancer,
// montrer à la salle, contresigner, retirer. Le PDF d'un document signé se fait ici, à la demande.

import type { ContexteEntier } from './contexte';
import { nomDe } from './contexte';
import { avantLe, enCours } from './documents';
import type { DocumentsEnvoyes } from './documents-envoyes';
import type { ClasseGardee, DocumentGarde } from './etat';
import { enregistrer } from './enregistrer';
import { garderLesFichiers, lireLeFichier } from './fichiers';
import { choisir } from './joindre';
import { type Page, charger } from './pages';
import { codeDe } from './textes';
import type { Apprenant } from './tuteurs';
import { aQuelMoment, afficher, esc, heure, ic, jour, ligneDErreur, paves, poids, remplacer } from './vue';

/// Ce que montre la salle pendant que la classe signe ensemble. Jamais un nom (règle 4).
export interface Ensemble {
  titre: string;
  fait: number;
  total: number;
}

export interface PourLesEcransDesDocuments {
  ctx: ContexteEntier;
  documents: DocumentsEnvoyes;
  classe: () => ClasseGardee;
  nomDeLaClasse: () => string;
  apprenants: () => Apprenant[];
  /// Le nom d'un autre responsable, ou rien si c'est soi.
  responsable: (cle: string) => string | undefined;
  /// Le texte signé qui a fait entrer cet apprenant dans la classe.
  acceptation: (cle: string) => string;
  moi: () => { prenom: string; nom: string };
  /// L'heure où arrive ce qui part maintenant.
  arrivee: () => number;
  montrer: (ensemble: Ensemble | undefined) => void;
  faits: () => string;
  /// Ouvre un autre écran à la place de celui-ci, ou revient à « Suivi ».
  vers: (page: Page) => void;
  suivi: () => void;
  redessiner: () => void;
}

const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;
const dans = (part: number) => `dans ${Math.max(1, Math.ceil((part - Date.now()) / 1000))}\u00a0s`;
const parNom = (a: Apprenant, b: Apprenant) => a.nom.localeCompare(b.nom, 'fr');

export function ecransDesDocuments(o: PourLesEcransDesDocuments) {
  const { documents } = o;
  const { coeur, moi } = o.ctx;

  /// « Léa Martin », ou « 3 apprenants » : ceux qu'on a choisis.
  const quelques = (pour: string[]): string => {
    const choisis = documents.destinataires({ pour });
    return choisis.length === 1 ? nomDe(choisis[0]) : `${choisis.length} apprenants`;
  };
  const combien = (d: DocumentGarde) => ({ fait: documents.ontSigne(d).length, total: documents.destinataires(d).length });
  const arrivera = (d: DocumentGarde) => (d.arrivee > Date.now() ? `arrivera ${aQuelMoment(d.arrivee)}` : '');
  const avancement = (d: DocumentGarde): string => {
    const { fait, total } = combien(d);
    if (d.pour && total === 1) return `${quelques(d.pour)} · ${fait ? 'signé' : 'pas encore signé'}`;
    return `${fait} sur ${total}`;
  };

  const envoi = async (aSigner: boolean, depart: { fichiers: File[]; titres?: string[]; pour?: string[]; avant?: string }) => {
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

  const ligne = (d: DocumentGarde): string => {
    const attente = o.classe().retraitEnAttente;
    if (attente?.id === d.id) {
      return `<div class="rangee"><div><b>${esc(d.titre)}</b><span class="mono">sera retiré ${dans(attente.part)}</span></div><button class="btn" id="retrait" data-geste="annulerRetrait">${ic('undo')}Annuler</button></div>`;
    }
    const etat = d.retrait
      ? [`signé par ${combien(d).fait}`]
      : d.aSigner
        ? [avancement(d), arrivera(d) || avantLe(d)]
        : [d.pour ? quelques(d.pour) : 'Toute la classe', arrivera(d) || `envoyé le ${jour(d.quand)}`];
    return `<button class="rangee" data-geste="document" data-document="${d.id}"><div><b>${esc(d.titre)}</b><span class="mono">${esc(etat.filter(Boolean).join(' · '))}</span></div>${ic('chevron-right')}</button>`;
  };
  const bloc = (titre: string, liste: DocumentGarde[]) => (liste.length ? `<section class="bloc"><p class="etiquette">${titre}</p><div class="liste">${liste.map(ligne).join('')}</div></section>` : '');

  /// L'onglet « Suivi » de la classe : ce qui part, les documents, et les gestes pour en envoyer.
  const suivi = (): { contenu: string; touche: string } => {
    const enVigueur = documents.enVigueur();
    const attente = o.classe().envoiEnAttente;
    const peutFaireSigner = documents.peutFaireSigner();
    const part = attente
      ? `<div class="liste"><div class="rangee"><div><b>${esc(attente.documents.map((d) => d.titre).join(', '))}</b><span class="mono">part ${attente.pour ? `à ${esc(quelques(attente.pour))}` : 'à la classe'} ${dans(attente.part)}</span></div><button class="btn" data-geste="annulerEnvoi">${ic('undo')}Annuler</button></div></div>`
      : '';
    return {
      contenu: `${part}
        ${enVigueur.length || attente ? '' : `<p class="mono">Pas encore de document.${peutFaireSigner ? ' Envoie un PDF à signer, ou un fichier à garder.' : ''}</p>`}
        ${bloc('À signer', enVigueur.filter((d) => d.aSigner))}
        ${bloc('À garder', enVigueur.filter((d) => !d.aSigner))}
        ${bloc('Retirés', documents.retires())}
        ${peutFaireSigner ? '' : '<p class="mono">Les documents à signer viennent du centre.</p>'}
        ${attente || !peutFaireSigner ? '' : `<div class="note-gestes"><button class="btn" data-geste="documentAGarder">${ic('plus')}Document à garder</button></div>`}`,
      touche: attente
        ? ''
        : peutFaireSigner
          ? `<button class="touche" data-geste="documentASigner">${ic('pen-square', 'ic-24')}<span>Document à signer</span></button>`
          : `<button class="touche" data-geste="documentAGarder">${ic('plus', 'ic-24')}<span>Document à garder</span></button>`,
    };
  };

  /// Dans « À suivre » : les documents qu'on attend encore, avec « Relancer ».
  const aSuivre = (): string[] =>
    documents.aSuivre().map((d) => {
      const manquent = documents.sansReponse(d).length;
      const relance = documents.relanceDuJour(d);
      const etat = [`${manquent} sans réponse`, avantLe(d), relance ? `relance à ${heure(relance.quand)}` : ''].filter(Boolean).join(' · ');
      const bouton = relance ? '' : `<button class="btn" data-geste="relancer" data-document="${d.id}">Relancer</button>`;
      return `<div class="rangee"><div><b>${esc(d.titre)}</b><span class="mono">${etat}</span></div>${bouton}</div>`;
    });

  const un = (id: string): Page => {
    let montre = false;
    let ditALaSalle = '';
    // L'apprenant dont le PDF se fait, et pourquoi le dernier n'a pas pu se faire.
    let enTrain = '';
    let erreur = '';
    let cadre: ReturnType<typeof import('./dessin').cadreDeSignature> | undefined;

    const direALaSalle = (d: DocumentGarde) => {
      const ensemble = montre ? { titre: d.titre, ...combien(d) } : undefined;
      const texte = JSON.stringify(ensemble ?? '');
      if (texte === ditALaSalle || (!montre && !ditALaSalle)) return;
      ditALaSalle = montre ? texte : '';
      o.montrer(ensemble);
    };

    const pdfDe = async (cle: string) => {
      if (enTrain) return;
      const d = documents.un(id)!;
      [enTrain, erreur] = [cle, ''];
      o.redessiner();
      try {
        const [preuves, octets, { lePdfSigne }] = await Promise.all([documents.preuvesDe(id, cle), lireLeFichier(coeur.lire_fichier(d.fichier).empreinte), charger(() => import('./papier'))]);
        const { code, porte, identites } = o.classe();
        const classe = { code, secrets: coeur.secrets_de_la_classe(code) };
        const identite = identites?.find((i) => i.cle === cle)?.texte;
        const signe = await lePdfSigne(classe, { ...preuves!, porte, acceptation: o.acceptation(cle), identite, document: d.texte }, octets!, moi);
        const qui = documents.destinataires(d).find((a) => a.cle === cle);
        enregistrer(signe, 'application/pdf', `${d.titre}, ${qui ? nomDe(qui) : 'signé'}`);
      } catch (e) {
        erreur = codeDe(e) === 'sans-reseau' ? 'Pas de réseau pour faire ce PDF. Réessaie quand il revient.' : 'Ce PDF n’a pas pu se faire. Les preuves de la signature restent sur cet appareil.';
      } finally {
        enTrain = '';
        o.redessiner();
      }
    };

    const gestes = {
      retour: o.suivi,
      enregistrer: async () => {
        const d = documents.un(id)!;
        const { sorte, empreinte } = coeur.lire_fichier(d.fichier);
        const octets = await lireLeFichier(empreinte);
        if (octets) enregistrer(octets, sorte, d.titre);
      },
      montrer: () => {
        montre = !montre;
        o.redessiner();
      },
      relancer: () => documents.relancer(id),
      retirer: () => documents.retirer(id),
      annulerRetrait: () => documents.annulerLeRetrait(),
      pdf: (c: HTMLElement) => pdfDe(c.dataset.cle!),
      contresigner: async () => {
        const { cadreDeSignature } = await charger(() => import('./dessin'));
        cadre = cadreDeSignature();
        o.redessiner();
      },
    };

    const signature = (d: DocumentGarde, a: Apprenant): string => {
      const { quand, contresignee } = d.signatures![a.cle];
      const etat = enTrain === a.cle ? 'je prépare le PDF…' : [`${jour(quand)}, ${heure(quand)}`, contresignee ? 'contresigné' : ''].filter(Boolean).join(' · ');
      const bouton = d.arrive ? `<button class="btn" id="pdf-${a.cle}" data-geste="pdf" data-cle="${a.cle}" aria-label="Enregistrer le PDF signé de ${esc(nomDe(a))}">${ic('download')}PDF</button>` : '';
      return `<div class="rangee"><div><b>${esc(nomDe(a))}</b><span class="mono">${etat}</span></div>${bouton}</div>`;
    };

    const ecranDuDocument = (d: DocumentGarde) => {
      const [ont, sans] = [documents.ontSigne(d).sort(parNom), documents.sansReponse(d).sort(parNom)];
      const { fait, total } = combien(d);
      const { sorte, taille } = coeur.lire_fichier(d.fichier);
      const retrait = o.classe().retraitEnAttente?.id === d.id ? o.classe().retraitEnAttente! : undefined;
      const relance = d.relances?.length ? d.relances.reduce((a, b) => (a.quand > b.quand ? a : b)) : undefined;
      const nomDeLaRelance = relance && o.responsable(relance.par);
      const par = o.responsable(d.par);
      const aContresigner = documents.aContresigner(d).length;
      const enVigueur = !d.retrait && !retrait;
      const sous = [d.retrait ? 'retiré' : '', d.aSigner ? `${fait} sur ${total} ${fait > 1 ? 'ont' : 'a'} signé` : d.pour ? quelques(d.pour) : 'toute la classe', d.retrait ? '' : arrivera(d) || avantLe(d)];
      const boutons = [
        d.aSigner && !d.pour && enVigueur && enCours(d) ? `<button class="btn" data-geste="montrer">${ic('projector')}${montre ? 'Arrêter de montrer' : 'Montrer à la salle'}</button>` : '',
        aContresigner && !retrait ? `<button class="btn" data-geste="contresigner">${ic('pen-square')}Contresigner${aContresigner > 1 ? ` les ${aContresigner}` : ''}</button>` : '',
        enVigueur ? `<button class="btn" id="retrait" data-geste="retirer">${ic('trash')}Retirer</button>` : '',
      ].join('');
      const quiManque = sans.length === 1 ? `Relancer ${esc(nomDe(sans[0]))}` : `Relancer les ${sans.length}`;
      const peutRelancer = d.aSigner && enVigueur && enCours(d) && sans.length && !documents.relanceDuJour(d);
      afficher(
        'tel',
        'Document',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Document</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>
         <main class="page">
           <section class="bloc"><div><h2 class="gros">${esc(d.titre)}</h2><p class="mono">${esc(sous.filter(Boolean).join(' · '))}</p></div>${d.aSigner && total > 1 ? paves(fait, total) : ''}</section>
           <div class="fichier">${ic(sorte === 'application/pdf' ? 'file-text' : 'image', 'ic-24')}<div><b>${sorte === 'application/pdf' ? 'PDF' : 'Image'} · ${poids(taille)}</b><span class="mono">envoyé ${par ? `par ${esc(par)} ` : ''}le ${jour(d.quand)}${d.pourLeCentre ? ' · réservé au centre' : ''}</span></div>${d.arrive ? `<button class="btn" data-geste="enregistrer">${ic('download')}Enregistrer</button>` : '<span class="mono">le fichier arrive</span>'}</div>
           ${retrait ? `<div class="liste"><div class="rangee"><div><b>Le document sera retiré ${dans(retrait.part)}</b><span class="mono">${d.aSigner ? 'ceux qui l’ont signé gardent leur preuve' : 'il disparaît chez ceux qui l’ont reçu'}</span></div><button class="btn" id="retrait" data-geste="annulerRetrait">${ic('undo')}Annuler</button></div></div>` : ''}
           ${boutons ? `<div class="note-gestes">${boutons}</div>` : ''}
           ${relance ? `<p class="mono">Relance le ${jour(relance.quand)}, ${heure(relance.quand)}${nomDeLaRelance ? `, par ${esc(nomDeLaRelance)}` : ''}.</p>` : ''}
           ${d.aSigner && !d.retrait && sans.length ? `<section class="bloc"><p class="etiquette">Pas encore signé</p><div class="liste">${sans.map((a) => `<div class="rangee"><div><b>${esc(nomDe(a))}</b></div></div>`).join('')}</div></section>` : ''}
           ${ont.length ? `<section class="bloc"><p class="etiquette">Ont signé</p><div class="liste">${ont.map((a) => signature(d, a)).join('')}</div>${erreur ? ligneDErreur(erreur) : ''}</section>` : ''}
         </main>
         <footer class="bas"><div class="gestes">${retour}${peutRelancer ? `<button class="touche" data-geste="relancer">${ic('send', 'ic-24')}<span>${quiManque}</span></button>` : ''}</div>${o.faits()}</footer>`,
        gestes,
      );
    };

    const ecranDuContreseing = (d: DocumentGarde, ici: NonNullable<typeof cadre>) => {
      const n = documents.aContresigner(d).length;
      const fermer = () => {
        cadre = undefined;
        o.redessiner();
      };
      afficher(
        'tel',
        'Contresigner',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Contresigner</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>
         <main class="page">
           <section><h2 class="gros">${esc(d.titre)}</h2><p class="mono" id="combien"></p></section>
           <div class="bloc" id="signature"></div>
           <p class="mono">Ta signature va sur le document de chacun, avec la clé de cet appareil. Chacun reçoit le sien.</p>
         </main>
         <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="valider">${ic('check', 'ic-24')}<span>Contresigner</span></button></div><div id="faits"></div></footer>`,
        {
          ...ici.gestes,
          retour: fermer,
          valider: () => {
            const trace = ici.lire();
            if (!trace) return;
            void documents.contresigner(id, trace.maniere, trace.trace, o.moi());
            fermer();
          },
        },
      );
      remplacer('combien', n > 1 ? `${n} signatures` : `La signature de ${esc(nomDe(documents.aContresigner(d)[0]))}`);
      remplacer('faits', o.faits());
      ici.poser();
    };

    return {
      rendre: () => {
        const d = documents.un(id);
        if (!d || (d.retrait && !documents.ontSigne(d).length)) return o.suivi();
        if (d.retrait) montre = false;
        direALaSalle(d);
        if (cadre && documents.aContresigner(d).length) return ecranDuContreseing(d, cadre);
        cadre = undefined;
        ecranDuDocument(d);
      },
      fermer: () => {
        montre = false;
        cadre = undefined;
        if (ditALaSalle) o.montrer(undefined);
        ditALaSalle = '';
      },
    };
  };

  return {
    suivi,
    aSuivre,
    gestes: {
      document: (c: HTMLElement) => o.vers(un(c.dataset.document!)),
      relancer: (c: HTMLElement) => documents.relancer(c.dataset.document!),
      documentASigner: () => choisir((f) => envoi(true, { fichiers: [f] }), 'application/pdf'),
      documentAGarder: () => choisir((f) => envoi(false, { fichiers: [f] })),
      annulerRetrait: () => documents.annulerLeRetrait(),
      // Annuler rend ce qui allait partir : on corrige, puis on l'envoie de nouveau.
      annulerEnvoi: async () => {
        const { envoiEnAttente: attente } = o.classe();
        if (!attente) return;
        const fichiers = attente.documents.map(({ fichier }) => coeur.lire_fichier(fichier));
        const octets = await Promise.all(fichiers.map((f) => lireLeFichier(f.empreinte)));
        if (!documents.annulerLEnvoi()) return; // Il est parti entre-temps.
        const { aSigner, pour, avant } = attente;
        void envoi(aSigner, {
          fichiers: fichiers.map((f, n) => new File([octets[n] as Uint8Array<ArrayBuffer>], f.nom, { type: f.sorte })),
          titres: attente.documents.map((d) => d.titre),
          pour,
          avant,
        });
      },
    },
  };
}
