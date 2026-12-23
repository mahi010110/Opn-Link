// « Demande », sur le téléphone de l'apprenant : ce qu'un responsable demande, et sa réponse, un mot,
// une photo, un PDF, ou « C'est fait ». L'écran dit à qui elle part (règle 1). Une réponse déjà partie
// se relit ici, et se change.

import { tropLong } from './annonces';
import type { Coeur } from './coeur';
import type { DemandesRecues } from './demandes-recues';
import { avantLe, enRetard, iconeDe, lireLeTexte, sorteEtPoids } from './documents';
import type { DemandeGardee, ReponseGardee } from './etat';
import { lireLeJoint } from './fichier-joint';
import { garderLeFichier } from './fichiers';
import { type FichierJoint, choisir, preparer } from './joindre';
import { texteHtml } from './liens';
import type { Page } from './pages';
import { codeDe, phrase } from './textes';
import { afficher, esc, heure, ic, jour, ligneDErreur, poids } from './vue';

export interface PourRepondre {
  coeur: Coeur;
  demandes: DemandesRecues;
  id: string;
  /// Le nom d'un responsable, et son rôle.
  responsable: (cle: string) => string;
  role: (cle: string) => string;
  /// Ceux qui la recevront : « Awa Diallo et Sandrine Robert ».
  aQui: () => string;
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
  /// La réponse est partie : retour à l'écran du jour, qui porte la chose suivante.
  parti: () => void;
}

const leMoment = (ms: number): string => `${jour(ms)}, ${heure(ms)}`;
const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;

export function repondre(o: PourRepondre): Page {
  const { coeur, demandes } = o;
  // Ce qu'il prépare : un fichier neuf, celui de sa réponse d'avant, un mot, ou « C'est fait ».
  let joint: FichierJoint | undefined;
  let garde: string | undefined;
  let mot: string | undefined;
  let fait = false;
  let faux: { nom: string; sorte: string; taille: number; code: string } | undefined;
  let prepare = false;
  let envoie = false;
  let erreur = '';
  let erreurDuMot = '';
  let change = false;
  let lecture: Page | undefined;

  const dessiner = (suite: () => void) => {
    suite();
    o.redessiner();
  };
  const joindre = async (fichier: File) => {
    dessiner(() => {
      prepare = true;
      erreur = '';
    });
    try {
      joint = await preparer(fichier);
    } catch (e) {
      faux = { nom: fichier.name, sorte: fichier.type, taille: fichier.size, code: codeDe(e) };
    }
    dessiner(() => (prepare = false));
  };
  const envoyer = async () => {
    if (envoie) return;
    const texte = mot?.trim() || undefined;
    erreurDuMot = tropLong(texte ?? '') ? 'C’est trop long : dis-le en moins de mots.' : '';
    erreur = texte || joint || garde || fait ? '' : 'Joins un fichier, écris ta réponse, ou touche «\u00a0C’est fait\u00a0».';
    if (erreur || erreurDuMot) return o.redessiner();
    envoie = true;
    let fichier = garde;
    if (joint) {
      fichier = coeur.nouveau_fichier(joint.nom, joint.sorte, joint.octets);
      await garderLeFichier(coeur.lire_fichier(fichier).empreinte, joint.octets);
    }
    demandes.repondre(o.id, texte, fichier);
    o.parti();
  };

  const gestes = {
    retour: () => {
      if (!change) return o.retour();
      dessiner(() => {
        change = fait = false;
        joint = garde = mot = faux = undefined;
      });
    },
    joindre: () => choisir(joindre),
    photo: () => choisir(joindre, 'image/*', true),
    ecrire: () => {
      dessiner(() => {
        mot = '';
        erreur = '';
      });
      document.querySelector<HTMLTextAreaElement>('#mot')?.focus();
    },
    fait: () =>
      dessiner(() => {
        fait = true;
        erreur = '';
      }),
    retirer: () =>
      dessiner(() => {
        joint = garde = faux = undefined;
        fait = false;
      }),
    envoyer,
    changer: () => {
      const { mot: ecrit, fichier } = demandes.un(o.id)!.reponse!;
      dessiner(() => {
        change = true;
        [mot, garde, fait] = [ecrit, fichier, !ecrit && !fichier];
      });
    },
    ouvrir: () => {
      const { fichier } = demandes.un(o.id)!.reponse!;
      lecture = lireLeJoint(lireLeTexte(coeur, fichier!), 'ta réponse', o.faits, () => {
        lecture?.fermer?.();
        dessiner(() => (lecture = undefined));
      });
      o.redessiner();
    },
  };

  const laDemande = (d: DemandeGardee): string => {
    const role = o.role(d.par);
    return `<h2 class="gros">${esc(d.titre)}</h2>
      <article class="note"><p class="mono">${esc([o.responsable(d.par), role, jour(d.quand)].filter(Boolean).join(' · '))}</p>${d.precision ? `<p class="lu">${texteHtml(d.precision)}</p>` : ''}</article>`;
  };
  const ecran = (d: DemandeGardee, corps: string, touche = '') => {
    const quand = d.retrait ? 'retirée' : [enRetard(d) ? 'en retard' : '', avantLe(d)].filter(Boolean).join(' · ');
    afficher(
      'tel',
      'Demande',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Demande</h1>${quand ? `<span class="mono">${esc(quand)}</span>` : ''}</header>
       <main class="page">${laDemande(d)}${corps}</main>
       <footer class="bas"><div class="gestes">${retour}${touche}</div>${o.faits()}</footer>`,
      gestes,
    );
  };

  const piece = (icone: string, nom: string, sous: string, estFaux = false): string =>
    `<div class="fichier${estFaux ? ' faux' : ''}">${ic(icone, 'ic-24')}<div><b>${esc(nom)}</b>${sous ? `<span class="mono">${sous}</span>` : ''}</div><button class="btn" id="piece" data-geste="retirer">Retirer</button></div>`;
  const laPiece = (): string => {
    if (faux) return `<div class="bloc">${piece(iconeDe(faux.sorte), faux.nom, poids(faux.taille), true)}${ligneDErreur(phrase(faux.code))}</div>`;
    if (joint) return piece(iconeDe(joint.sorte), joint.nom, poids(joint.octets.length));
    const f = garde ? lireLeTexte(coeur, garde) : undefined;
    if (f) return piece(iconeDe(f.sorte), f.nom, poids(f.taille));
    return fait ? piece('checkbox-on', 'C’est fait', '') : '';
  };
  const preparerLaReponse = (d: DemandeGardee) => {
    const refaire = demandes.aRefaire(d);
    const jointe = !!(faux || joint || garde || fait);
    const bouton = (geste: string, icone: string, texte: string, id = '') => `<button class="btn"${id} data-geste="${geste}">${ic(icone)}${texte}</button>`;
    const boutons = [
      jointe ? '' : `${bouton('joindre', 'attachment', 'Joindre', ' id="piece"')}${bouton('photo', 'camera', 'Photo')}`,
      mot === undefined && !fait ? bouton('ecrire', 'pencil', 'Écrire') : '',
      jointe || mot !== undefined ? '' : bouton('fait', 'check', 'C’est fait'),
    ].join('');
    ecran(
      d,
      `${refaire ? `<article class="note"><p class="mono">Redemandé par ${esc(o.responsable(refaire.par))} · ${jour(refaire.quand)}</p><p class="lu">${texteHtml(refaire.mot)}</p></article>` : ''}
       ${mot === undefined ? '' : `<section class="bloc"><label class="champ-nom" for="mot">Ta réponse</label><textarea id="mot" class="champ${erreurDuMot ? ' faux' : ''}" rows="3"${erreurDuMot ? ' aria-describedby="erreur-mot"' : ''}>${esc(mot)}</textarea>${erreurDuMot ? ligneDErreur(erreurDuMot, 'erreur-mot') : ''}</section>`}
       ${laPiece()}
       ${prepare ? '<p class="mono" id="piece" role="status" tabindex="-1">Je prépare ton fichier…</p>' : boutons ? `<div class="note-gestes">${boutons}</div>` : ''}
       ${erreur ? ligneDErreur(erreur) : ''}
       <p class="mono">Part à : ${esc(o.aQui())}</p>`,
      prepare || faux ? '<button class="touche attend" disabled><span>Envoyer</span></button>' : `<button class="touche" data-geste="envoyer">${ic('send', 'ic-24')}<span>Envoyer</span></button>`,
    );
    const zone = document.querySelector<HTMLTextAreaElement>('#mot');
    if (zone) zone.oninput = () => ([mot, erreur, erreurDuMot] = [zone.value, '', '']);
  };

  const laReponse = (d: DemandeGardee, r: ReponseGardee) => {
    const f = r.fichier ? lireLeTexte(coeur, r.fichier) : undefined;
    const ont = Object.keys(r.recues ?? {}).sort((a, b) => r.recues![a] - r.recues![b]);
    ecran(
      d,
      `<section class="bloc"><p class="etiquette">Ta réponse</p>
         ${r.mot ? `<p class="lu">${texteHtml(r.mot)}</p>` : f ? '' : '<p class="lu">C’est fait.</p>'}
         ${f ? `<div class="fichier">${ic(iconeDe(f.sorte), 'ic-24')}<div><b>${esc(f.nom)}</b><span class="mono">${sorteEtPoids(f)}</span></div><button class="btn" id="piece" data-geste="ouvrir">Ouvrir</button></div>` : ''}
         <p class="mono">envoyée le ${leMoment(r.quand)} · ${ont.length ? `reçue par ${esc(ont.map(o.responsable).join(', '))}` : 'pas encore reçue'}</p></section>
       ${d.retrait ? '' : `<div class="note-gestes"><button class="btn" data-geste="changer">${ic('pencil')}Changer ma réponse</button></div>`}`,
    );
  };

  return {
    rendre: () => {
      const d = demandes.un(o.id)!;
      if (lecture) return lecture.rendre();
      if (d.retrait && !d.reponse) return ecran(d, '<p>Un responsable a retiré cette demande. Tu n’as plus à y répondre.</p>');
      if (d.reponse && (d.retrait || !(change || demandes.aRefaire(d)))) return laReponse(d, d.reponse);
      preparerLaReponse(d);
    },
    fermer: () => {
      lecture?.fermer?.();
      lecture = undefined;
    },
  };
}
