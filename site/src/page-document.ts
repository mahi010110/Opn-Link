// La page d'un document envoyé, chez les responsables : qui l'a signé, relancer, montrer à la salle,
// contresigner, retirer. Le PDF d'un document signé se fait ici, à la demande.

import { type ContexteEntier, nomDe } from './contexte';
import { iconeDe } from './documents';
import type { DocumentsEnvoyes } from './documents-envoyes';
import { enregistrer } from './enregistrer';
import type { ClasseGardee, DocumentGarde } from './etat';
import { lireLeFichier } from './fichiers';
import { type PourUnePage, ouEnSont, pageSuivie, parNom, retour, uneLigne } from './page-suivie';
import { type Page, charger } from './pages';
import { deLAutreAppareil } from './paquets';
import { codeDe } from './textes';
import type { Apprenant } from './tuteurs';
import { afficher, esc, heure, ic, jour, ligneDErreur, paves, poids, remplacer } from './vue';

export interface PourUnDocument extends PourUnePage {
  ctx: ContexteEntier;
  documents: DocumentsEnvoyes;
  classe: () => ClasseGardee;
  /// Le texte signé qui a fait entrer cet apprenant dans la classe.
  acceptation: (cle: string) => string;
  moi: () => { prenom: string; nom: string };
}

export function pageDUnDocument(o: PourUnDocument, id: string): Page {
  const { documents } = o;
  const { coeur, moi } = o.ctx;
  const { combien, dernierJour, quelques } = ouEnSont(documents);
  const page = pageSuivie(o, documents, id, (d) => ({ titre: d.titre, ...combien(d) }));
  // L'apprenant dont le PDF se fait, et pourquoi le dernier n'a pas pu se faire.
  let enTrain = '';
  let erreur = '';
  let cadre: ReturnType<typeof import('./dessin').cadreDeSignature> | undefined;

  const pdfDe = async (cle: string) => {
    if (enTrain) return;
    const d = documents.un(id)!;
    [enTrain, erreur] = [cle, ''];
    o.redessiner();
    try {
      const [preuves, octets, { lePdfSigne }] = await Promise.all([documents.preuvesDe(id, cle), lireLeFichier(coeur.lire_fichier(d.fichier).empreinte), charger(() => import('./papier'))]);
      if (!preuves) throw new Error('pas-encore-la');
      const { code, porte, identites } = o.classe();
      const classe = { code, secrets: coeur.secrets_de_la_classe(code) };
      const identite = identites?.find((i) => i.cle === cle)?.texte;
      const signe = await lePdfSigne(classe, { ...preuves, porte, acceptation: o.acceptation(cle), identite, document: d.texte }, octets!, moi);
      const qui = documents.destinataires(d).find((a) => a.cle === cle);
      enregistrer(signe, 'application/pdf', `${d.titre}, ${qui ? nomDe(qui) : 'signé'}`);
    } catch (e) {
      const pourquoi: Record<string, string> = {
        'sans-reseau': 'Pas de réseau pour faire ce PDF. Réessaie quand il revient.',
        'pas-encore-la': `Cette signature arrive encore ${deLAutreAppareil()}. Ouvre l’app dessus, puis réessaie.`,
      };
      erreur = pourquoi[codeDe(e)] ?? 'Ce PDF n’a pas pu se faire. Les preuves de la signature restent sur cet appareil.';
    } finally {
      enTrain = '';
      o.redessiner();
    }
  };

  const gestes = {
    ...page.gestes,
    enregistrer: async () => {
      const d = documents.un(id)!;
      const { sorte, empreinte } = coeur.lire_fichier(d.fichier);
      const octets = await lireLeFichier(empreinte);
      if (octets) enregistrer(octets, sorte, d.titre);
    },
    pdf: (c: HTMLElement) => pdfDe(c.dataset.cle!),
    contresigner: async () => {
      const { cadreDeSignature } = await charger(() => import('./dessin'));
      cadre = cadreDeSignature();
      o.redessiner();
    },
  };

  const signature = (d: DocumentGarde, a: Apprenant): string => {
    const { quand, contresignee } = d.signatures![a.cle];
    const etat = enTrain === a.cle ? 'je prépare le PDF…' : uneLigne([`${jour(quand)}, ${heure(quand)}`, contresignee ? 'contresigné' : '']);
    const bouton = d.arrive ? `<button class="btn" id="pdf-${a.cle}" data-geste="pdf" data-cle="${a.cle}" aria-label="Enregistrer le PDF signé de ${esc(nomDe(a))}">${ic('download')}PDF</button>` : '';
    return `<div class="rangee"><div><b>${esc(nomDe(a))}</b><span class="mono">${etat}</span></div>${bouton}</div>`;
  };

  const ecranDuDocument = (d: DocumentGarde) => {
    const [ont, sans] = [documents.ontRepondu(d).sort(parNom), documents.sansReponse(d).sort(parNom)];
    const { fait, total } = combien(d);
    const fichier = coeur.lire_fichier(d.fichier);
    const par = o.responsable(d.par);
    const aContresigner = documents.retrait(d.id) ? 0 : documents.aContresigner(d).length;
    const sous = [d.retrait ? 'retiré' : '', d.aSigner ? `${fait} sur ${total} ${fait > 1 ? 'ont' : 'a'} signé` : d.pour ? quelques(d.pour) : 'toute la classe', d.retrait ? '' : dernierJour(d)];
    const boutons = [
      d.aSigner ? page.montrer(d) : '',
      aContresigner ? `<button class="btn" data-geste="contresigner">${ic('pen-square')}Contresigner${aContresigner > 1 ? ` les ${aContresigner}` : ''}</button>` : '',
      page.retirer(d),
    ].join('');
    const envoye = `envoyé ${par ? `par ${par} ` : ''}le ${jour(d.quand)}`;
    afficher(
      'tel',
      'Document',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Document</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>
       <main class="page">
         <section class="bloc"><div><h2 class="gros">${esc(d.titre)}</h2><p class="mono">${uneLigne(sous)}</p></div>${d.aSigner && total > 1 ? paves(fait, total) : ''}</section>
         <div class="fichier">${ic(iconeDe(fichier.sorte), 'ic-24')}<div><b>${fichier.sorte === 'application/pdf' ? 'PDF' : 'Image'} · ${poids(fichier.taille)}</b><span class="mono">${uneLigne([envoye, d.pourLeCentre ? 'réservé au centre' : ''])}</span></div>${d.arrive ? `<button class="btn" data-geste="enregistrer">${ic('download')}Enregistrer</button>` : '<span class="mono">le fichier arrive</span>'}</div>
         ${page.quiPart(d, 'Le document sera retiré', d.aSigner ? 'ceux qui l’ont signé gardent leur preuve' : 'il disparaît chez ceux qui l’ont reçu')}
         ${boutons ? `<div class="note-gestes">${boutons}</div>` : ''}
         ${page.laRelance(d)}
         ${d.aSigner && !d.retrait && sans.length ? `<section class="bloc"><p class="etiquette">Pas encore signé</p><div class="liste">${sans.map((a) => `<div class="rangee"><div><b>${esc(nomDe(a))}</b></div></div>`).join('')}</div></section>` : ''}
         ${ont.length ? `<section class="bloc"><p class="etiquette">Ont signé</p><div class="liste">${ont.map((a) => signature(d, a)).join('')}</div>${erreur ? ligneDErreur(erreur) : ''}</section>` : ''}
       </main>
       <footer class="bas"><div class="gestes">${retour}${d.aSigner ? page.relancer(d) : ''}</div>${o.faits()}</footer>`,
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
      if (!d || (d.retrait && !documents.ontRepondu(d).length)) return o.suivi();
      page.direALaSalle(d);
      if (cadre && documents.aContresigner(d).length) return ecranDuContreseing(d, cadre);
      cadre = undefined;
      ecranDuDocument(d);
    },
    fermer: () => {
      cadre = undefined;
      page.fermer();
    },
  };
}
