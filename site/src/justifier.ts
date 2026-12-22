// « Absence » chez l'apprenant : pourquoi, un justificatif s'il en a un, puis l'envoi aux seuls
// responsables, que l'écran nomme (règle 1). Une absence déjà justifiée se rouvre ici : changer de
// motif, joindre ou retirer le justificatif, ou renvoyer celui que personne n'a reçu.

import { type EtatDuJustificatif, MOTIFS } from './absences';
import { type Creneau, enJour, pareil } from './creneaux';
import { type FichierJoint, choisir, preparer } from './joindre';
import type { Page } from './pages';
import { codeDe, phrase } from './textes';
import { afficher, esc, ic, jour, poids } from './vue';

export interface PourUneAbsence {
  absence: Creneau;
  /// Ceux qui la recevront : « Awa Diallo et Sandrine Robert ».
  aQui: string;
  /// Ce qui est déjà parti, quand l'absence est justifiée.
  deja: () => { motif: string; joint?: { nom: string; sorte: string; taille: number; etat: EtatDuJustificatif } } | undefined;
  /// Les autres absences à justifier : un même justificatif en couvre souvent plusieurs.
  autres: Creneau[];
  faits: () => string;
  redessiner: () => void;
  retour: () => void;
  /// `garder` : le justificatif déjà envoyé reste. Rend le code d'une erreur, ou rien.
  envoyer: (absences: Creneau[], motif: string, joint: FichierJoint | 'garder' | undefined) => Promise<string | undefined>;
}

const quand = (c: Creneau, lien = ' · ') => `${jour(enJour(c.date).getTime())}${lien}${c.demi === 'matin' ? 'matin' : 'après-midi'}`;
const ETATS: Record<EtatDuJustificatif, string> = { part: 'envoi en cours', parti: 'envoyé', recu: 'reçu', perdu: 'pas reçu' };

export function justifier(o: PourUneAbsence): Page {
  let motif = o.deja()?.motif;
  let joint: FichierJoint | undefined;
  let garde = !!o.deja()?.joint;
  let faux: { nom: string; sorte: string; taille: number; code: string } | undefined;
  let prepare = false;
  let envoie = false;
  let erreur = '';
  let aussi: Creneau[] = [];
  let dessinee = false;
  let surLeFichier = false;

  const joindre = async (fichier: File) => {
    prepare = true;
    o.redessiner();
    try {
      joint = await preparer(fichier);
    } catch (e) {
      faux = { nom: fichier.name, sorte: fichier.type, taille: fichier.size, code: codeDe(e) };
    }
    prepare = false;
    o.redessiner();
  };

  const gestes = {
    retour: o.retour,
    joindre: () => choisir(joindre),
    retirer: () => {
      if (!joint && !faux) garde = false;
      joint = undefined;
      faux = undefined;
      o.redessiner();
    },
    aussi: (c: HTMLElement) => {
      const autre = o.autres.find((x) => x.date === c.dataset.date && x.demi === c.dataset.demi)!;
      aussi = aussi.some((x) => pareil(x, autre)) ? aussi.filter((x) => !pareil(x, autre)) : [...aussi, autre];
      o.redessiner();
    },
    envoyer: async () => {
      if (envoie) return;
      if (!motif) {
        erreur = 'Choisis la raison de ton absence.';
        return o.redessiner();
      }
      const { nom, sorte, taille } = o.deja()?.joint ?? { nom: '', sorte: '', taille: 0 };
      envoie = true;
      const code = await o.envoyer([o.absence, ...aussi], motif, joint ?? (garde ? 'garder' : undefined));
      envoie = false;
      if (!code) return;
      faux = { nom: joint?.nom ?? nom, sorte: joint?.sorte ?? sorte, taille: joint?.octets.length ?? taille, code };
      joint = undefined;
      garde = false;
      o.redessiner();
    },
  };

  const bloc = (nom: string, sorte: string, sous: string, estFaux = false) =>
    `<div class="fichier${estFaux ? ' faux' : ''}">${ic(sorte.startsWith('image/') ? 'image' : 'file', 'ic-24')}<div><b>${esc(nom)}</b><span class="mono">${sous}</span></div><button class="btn" id="retirer" data-geste="retirer">Retirer</button></div>`;
  const leFichier = (parti: NonNullable<ReturnType<typeof o.deja>>['joint']) => {
    if (faux) {
      return `<div class="bloc">${bloc(faux.nom, faux.sorte, poids(faux.taille), true)}<p class="erreur" role="alert">${ic('info-box')}<span>${esc(phrase(faux.code))}</span></p></div>`;
    }
    const titre = motif === 'maladie' ? 'Justificatif médical' : 'Justificatif';
    if (joint) {
      return `${bloc(joint.nom, joint.sorte, poids(joint.octets.length))}
        <p class="avis"><b>${titre}</b>Il part seulement aux responsables : ${esc(o.aQui)}. L’app efface sa copie de ton téléphone quand ils l’ont reçu.</p>`;
    }
    if (parti && garde) {
      const suite =
        parti.etat === 'perdu'
          ? `<p class="avis"><b>${titre}</b>Il n’est arrivé chez aucun responsable en sept jours. Renvoie-le.</p>`
          : '<p class="mono">Seuls les responsables le voient. Si tu le retires, il s’efface aussi de leur app.</p>';
      return `${bloc(parti.nom, parti.sorte, `${poids(parti.taille)} · ${ETATS[parti.etat]}`)}${suite}`;
    }
    const geste = prepare
      ? '<p class="mono" role="status">Je prépare ton justificatif…</p>'
      : `<div class="note-gestes"><button class="btn" id="joindre" data-geste="joindre">${ic('attachment')}Joindre un justificatif</button></div>`;
    const efface = parti ? ' Le justificatif déjà envoyé s’efface de leur app.' : '';
    return `${geste}<p class="mono">Le motif part seulement aux responsables : ${esc(o.aQui)}.${efface}</p>`;
  };

  const touche = (deja: ReturnType<typeof o.deja>) => {
    const change = !deja || motif !== deja.motif || !!joint || (!!deja.joint && !garde);
    const perdu = garde && deja?.joint?.etat === 'perdu';
    if (prepare || faux) return '<button class="touche attend" disabled><span>Envoyer aux responsables</span></button>';
    if (!change && !perdu) return '';
    return `<button class="touche" data-geste="envoyer">${ic('send', 'ic-24')}<span>${change ? 'Envoyer' : 'Renvoyer'} aux responsables</span></button>`;
  };

  const rendre = () => {
    const deja = o.deja();
    const choix = MOTIFS.map(([id, libelle]) => `<label><input type="radio" name="motif" value="${id}"${motif === id ? ' checked' : ''}><span class="rond"></span>${libelle}</label>`).join('');
    const autres = o.autres.map((c) => {
      const coche = aussi.some((x) => pareil(x, c));
      return `<button class="rangee" role="checkbox" aria-checked="${coche}" data-geste="aussi" data-date="${c.date}" data-demi="${c.demi}">${ic(coche ? 'checkbox-on' : 'checkbox', 'ic-24')}<div><b>${esc(quand(c, ', '))}</b></div></button>`;
    });
    surLeFichier ||= ['joindre', 'retirer'].includes(document.activeElement?.id ?? '');
    afficher(
      'tel',
      'Absence',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Absence</h1><span class="mono">${esc(quand(o.absence))}</span></header>
       <main class="page">
         <section class="bloc"><p class="etiquette" id="pourquoi">Pourquoi</p>
           <div class="choix" role="radiogroup" aria-labelledby="pourquoi"${erreur ? ' aria-describedby="erreur-motif"' : ''}>${choix}</div>
           ${erreur ? `<p class="erreur" id="erreur-motif" role="alert">${ic('info-box')}<span>${esc(erreur)}</span></p>` : ''}
         </section>
         ${leFichier(deja?.joint)}
         ${autres.length ? `<section class="bloc"><p class="etiquette">Aussi pour</p><div class="liste">${autres.join('')}</div></section>` : ''}
       </main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>${touche(deja)}</div>${o.faits()}</footer>`,
      gestes,
      dessinee,
    );
    dessinee = true;
    // « Joindre » et « Retirer » prennent la place l'un de l'autre, le temps de préparer la photo :
    // le focus attend, puis passe au voisin.
    const voisin = document.querySelector<HTMLElement>('#retirer, #joindre');
    if (surLeFichier && voisin) {
      if (document.activeElement === document.body) voisin.focus();
      surLeFichier = false;
    }
    for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="motif"]')) {
      radio.onchange = () => {
        motif = radio.value;
        erreur = '';
        o.redessiner();
      };
    }
  };
  return { rendre };
}
