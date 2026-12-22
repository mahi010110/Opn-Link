// Lire et signer. L'apprenant lit chaque document jusqu'au bout, puis un seul dessin signe tous ceux
// qui sont arrivés ensemble. L'écran dit à qui part la signature (règle 1).

import type { Coeur } from './coeur';
import { type Trace, cadreDeSignature } from './dessin';
import { avantLe } from './documents';
import type { DocumentsRecus } from './documents-recus';
import type { DocumentGarde } from './etat';
import { lireLeFichier } from './fichiers';
import { lecteur } from './lecteur';
import type { Page } from './pages';
import { afficher, esc, heure, ic, jour, remplacer } from './vue';

export interface PourSigner {
  coeur: Coeur;
  documents: DocumentsRecus;
  /// Celui qu'on a touché.
  premier: string;
  responsable: (cle: string) => string;
  /// Ceux qui recevront la signature de ces documents : « Awa Diallo et Sandrine Robert ».
  aQui: (documents: DocumentGarde[]) => string;
  signer: (ids: string[], trace: Trace) => void;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
}

const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;

export function signer(o: PourSigner): Page {
  const { coeur, documents } = o;
  const { envoi } = documents.un(o.premier)!;
  let ici = o.premier;
  let lecture: Page | undefined;
  let cadre: ReturnType<typeof cadreDeSignature> | undefined;
  let chaqueSeconde: ReturnType<typeof setInterval> | undefined;
  const ensemble = () => documents.aSigner().filter((d) => d.envoi === envoi);
  // Un document de l'envoi peut arriver pendant qu'on signe les autres : il reste à lire.
  const lus = () => ensemble().filter((d) => d.lu);

  const lire = (id: string) => {
    lecture?.fermer?.();
    lecture = undefined;
    ici = id;
    o.redessiner();
  };
  const lecteurDe = (d: DocumentGarde) =>
    lecteur({
      barre: 'Document',
      titre: d.titre,
      sous: [o.responsable(d.par), `à signer ${avantLe(d)}`.trim()].join(' · '),
      sorte: coeur.lire_fichier(d.fichier).sorte,
      octets: () => lireLeFichier(coeur.lire_fichier(d.fichier).empreinte),
      lu: d.lu,
      fini: () => documents.noterLu(d.id),
      touche: (fini, pages) => {
        const autre = ensemble().find((x) => x.id !== d.id && !x.lu);
        const mot = autre ? 'Document suivant' : 'Signer';
        if (!fini) return `<button class="touche attend" disabled><span>${mot}<small>après la ${pages ? `page ${pages}` : 'dernière page'}</small></span></button>`;
        return autre
          ? `<button class="touche" data-geste="suivant" data-document="${autre.id}">${ic('file-text', 'ic-24')}<span>${mot}<small>${esc(autre.titre)}</small></span></button>`
          : `<button class="touche" data-geste="dessiner">${ic('pen-square', 'ic-24')}<span>${mot}</span></button>`;
      },
      gestes: {
        suivant: (c) => lire(c.dataset.document!),
        dessiner: () => {
          lecture?.fermer?.();
          cadre = cadreDeSignature();
          o.redessiner();
        },
      },
      faits: o.faits,
      retour: o.retour,
    });

  const ecranDuDessin = (d: DocumentGarde, leCadre: NonNullable<typeof cadre>) => {
    afficher(
      'tel',
      'Signer',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Signer</h1></header>
       <main class="page">
         <section><h2 class="gros">${esc(d.titre)}</h2><p class="mono" id="aussi"></p></section>
         <div class="bloc" id="signature"></div>
         <p class="mono" id="quand"></p>
       </main>
       <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="valider">${ic('check', 'ic-24')}<span>Valider</span></button></div><div id="faits"></div></footer>`,
      {
        ...leCadre.gestes,
        retour: () => {
          cadre = undefined;
          o.redessiner();
        },
        valider: () => {
          const trace = leCadre.lire();
          if (trace) o.signer(lus().map((x) => x.id), trace);
        },
      },
    );
    const autres = lus().filter((x) => x.id !== d.id);
    remplacer('aussi', autres.length ? `Ta signature vaut aussi pour : ${esc(autres.map((x) => x.titre).join(', '))}` : '');
    direLHeure();
    chaqueSeconde ??= setInterval(direLHeure, 1000);
    remplacer('faits', o.faits());
    leCadre.poser();
  };
  // Dessiner prend du temps : l'heure affichée est celle qu'aura la signature.
  const direLHeure = () => remplacer('quand', `Signé avec la clé de ce téléphone, ${jour(Date.now())}, ${heure(Date.now())}. Ta signature part à ${esc(o.aQui(lus()))}.`);

  const ecranRetire = (d: DocumentGarde) =>
    afficher(
      'tel',
      'Document retiré',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Document</h1></header>
       <main class="page"><section><h2 class="gros">${esc(d.titre)}</h2><p>Un responsable a retiré ce document. Tu n’as plus à le signer.</p></section></main>
       <footer class="bas"><div class="gestes">${retour}</div>${o.faits()}</footer>`,
      { retour: o.retour },
    );

  const fermer = () => {
    lecture?.fermer?.();
    lecture = undefined;
    cadre = undefined;
    clearInterval(chaqueSeconde);
    chaqueSeconde = undefined;
  };
  return {
    rendre: () => {
      const d = ensemble().find((x) => x.id === ici);
      if (!d) {
        fermer();
        return ecranRetire(documents.un(ici)!);
      }
      if (cadre) return ecranDuDessin(d, cadre);
      lecture ??= lecteurDe(d);
      lecture.rendre();
    },
    fermer,
  };
}
