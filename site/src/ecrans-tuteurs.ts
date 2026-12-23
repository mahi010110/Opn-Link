// Les écrans des tuteurs, chez les responsables, ouverts depuis « Membres » ou « Ses présences » :
// les apprenants et leur tuteur, inviter celui d'un apprenant, revoir son partage ou l'arrêter, et
// le mail du centre.

import { nomDe } from './contexte';
import type { Creneau, Demi } from './creneaux';
import { adresseComplete, de, enTexte as mailEnTexte, ouvrirLeMail } from './mail';
import type { Page } from './pages';
import type { Tuteurs } from './tuteurs';
import { afficher, champDeTexte, dateIso, esc, heure, ic, jour } from './vue';

export interface PourLesEcrans {
  tuteurs: Tuteurs;
  classe: () => string;
  mailDuCentre: () => string | undefined;
  /// Le nom d'un autre responsable, ou rien si c'est soi.
  responsable: (cle: string) => string | undefined;
  faits: () => string;
  /// Ouvre un autre écran à la place de celui-ci.
  vers: (page: Page) => void;
  redessiner: () => void;
}

const FAUX = 'Écris une adresse complète, comme nom@entreprise.fr.';
const MAIL = ' inputmode="email" autocomplete="off" autocapitalize="off"';
const retour = `<button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;
// Ce qu'on tape vit avec l'écran : un redessin ne le perd pas.
function suivreLaSaisie<T extends Record<string, string>>(saisi: T): void {
  for (const id of Object.keys(saisi) as (keyof T & string)[]) {
    const champ = document.querySelector<HTMLInputElement>(`#${id}`);
    if (champ) champ.oninput = () => (saisi[id] = champ.value as T[typeof id]);
  }
}

export function ecransDesTuteurs(o: PourLesEcrans) {
  const { tuteurs } = o;

  const tous = (revenir: () => void): Page => {
    const reprendre = () => o.vers(tous(revenir));
    return {
      rendre: () => {
        const mail = o.mailDuCentre();
        const lignes = [...tuteurs.apprenants()]
          .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
          .map((a) => `<button class="rangee" data-geste="ouvrir" data-cle="${a.cle}"><div><b>${esc(nomDe(a))}</b><span class="mono">${esc(tuteurs.de(a.cle)?.mail ?? 'pas de tuteur')}</span></div>${ic('chevron-right')}</button>`);
        afficher(
          'tel',
          'Tuteurs',
          `<header class="barre"><h1 class="barre-titre" tabindex="-1">Tuteurs</h1><span class="mono">${esc(o.classe())}</span></header>
           <main class="page">
             <p class="mono">Un tuteur voit les présences et les absences de son apprenti, rien d’autre de la classe.</p>
             <div class="liste">${lignes.join('')}</div>
             <section class="bloc"><p class="etiquette">Où ils écrivent au centre</p><div class="liste"><div class="rangee"><div><b>${esc(mail ?? 'Pas encore d’adresse')}</b><span class="mono">sur la page de chaque tuteur</span></div><button class="btn" data-geste="mailDuCentre">${mail ? 'Changer' : 'Ajouter'}</button></div></div></section>
           </main>
           <footer class="bas"><div class="gestes">${retour}</div>${o.faits()}</footer>`,
          { retour: revenir, ouvrir: (c) => o.vers(un(c.dataset.cle!, reprendre)), mailDuCentre: () => o.vers(leMailDuCentre(reprendre)) },
        );
      },
    };
  };

  const un = (cle: string, revenir: () => void): Page => {
    const saisi = { mail: '', centre: '' };
    let erreurs = { mail: '', centre: '' };
    let note = '';

    const gestes = {
      retour: revenir,
      preparer: () => {
        if (!tuteurs.de(cle)) {
          const [mail, centre] = [saisi.mail.trim(), saisi.centre.trim()];
          erreurs = { mail: adresseComplete(mail) ? '' : FAUX, centre: !centre || adresseComplete(centre) ? '' : FAUX };
          if (erreurs.mail || erreurs.centre) return o.redessiner();
          tuteurs.inviter(cle, mail, centre);
        }
        const mail = tuteurs.invitation(cle);
        if (mail) ouvrirLeMail(mail);
        note = 'Le mail t’attend dans ta messagerie : c’est toi qui l’envoies.';
        o.redessiner();
      },
      envoyerLien: async () => {
        const url = tuteurs.adresse(cle);
        if (!url) return;
        try {
          if (navigator.share) return await navigator.share({ url });
          await navigator.clipboard.writeText(url);
          note = 'Lien copié.';
          o.redessiner();
        } catch {
          // Renoncer au partage ne change rien.
        }
      },
      arreter: () => {
        note = '';
        tuteurs.arreter(cle);
        o.redessiner();
      },
      annuler: () => {
        tuteurs.annulerLArret(cle);
        o.redessiner();
      },
    };

    const formulaire = (qui: string) => `
      <div class="bloc">${champDeTexte('mail', 'L’e-mail de son tuteur', saisi.mail, MAIL, erreurs.mail)}</div>
      ${o.mailDuCentre() ? '' : `<div class="bloc">${champDeTexte('centre', 'L’e-mail du centre, s’il veut lui écrire', saisi.centre, MAIL, erreurs.centre)}</div>`}
      <div class="faits-liste">
        <p>Il reçoit un lien à lui, sans compte ni app.<span class="mono">Il y voit seulement les présences et les absences ${esc(de(qui))}.</span></p>
        <p>Le téléphone ${esc(de(qui))} lui dit que son tuteur les voit.</p>
        <p>Le mail part de ta messagerie, pas d’Opn-Link.</p>
      </div>`;
    const partage = (mail: string, depuis: number) => {
      const attente = tuteurs.arret(cle);
      const ligne = attente
        ? `<div class="rangee"><div><b>${esc(mail)}</b><span class="mono">le partage s’arrête dans ${Math.max(1, Math.ceil((attente.part - Date.now()) / 1000))}\u00a0s</span></div><button class="btn" id="arret" data-geste="annuler">${ic('undo')}Annuler</button></div>`
        : `<div class="rangee"><div><b>${esc(mail)}</b><span class="mono">voit ses présences depuis le ${jour(depuis)}</span></div></div>
           <div class="rangee gestes-rangee"><button class="btn" data-geste="envoyerLien">${ic('share')}Envoyer le lien</button><button class="btn" id="arret" data-geste="arreter">${ic('eye-off')}Arrêter le partage</button></div>`;
      return `<div class="liste">${ligne}</div>
        ${note ? `<p class="mono" role="status">${note}</p>` : ''}
        <p class="mono">Pour changer de tuteur, arrête ce partage, puis invite le nouveau : son lien sera à lui.</p>`;
    };

    return {
      get aFinir() {
        return !!(saisi.mail || saisi.centre) && !tuteurs.de(cle);
      },
      rendre: () => {
        const a = tuteurs.apprenants().find((x) => x.cle === cle);
        if (!a) return revenir();
        const t = tuteurs.de(cle);
        const touche = tuteurs.arret(cle) ? '' : `<button class="touche" data-geste="preparer">${ic('mail', 'ic-24')}<span>Préparer le mail</span></button>`;
        afficher(
          'tel',
          'Tuteur',
          `<header class="barre"><h1 class="barre-titre" tabindex="-1">Tuteur</h1><span class="mono">${esc(nomDe(a))}</span></header>
           <main class="page">${t ? partage(t.mail, t.quand) : formulaire(nomDe(a))}</main>
           <footer class="bas"><div class="gestes">${retour}${touche}</div>${o.faits()}</footer>`,
          gestes,
        );
        suivreLaSaisie(saisi);
      },
    };
  };

  // Vide, l'adresse disparaît de la page des tuteurs, avec « Écrire au centre ».
  const leMailDuCentre = (revenir: () => void): Page => {
    const saisi = { centre: o.mailDuCentre() ?? '' };
    let erreur = '';
    return {
      aFinir: true,
      rendre: () => {
        afficher(
          'tel',
          'L’e-mail du centre',
          `<header class="barre"><h1 class="barre-titre" tabindex="-1">L’e-mail du centre</h1><span class="mono">${esc(o.classe())}</span></header>
           <main class="page">
             <div class="bloc">${champDeTexte('centre', 'L’e-mail du centre', saisi.centre, MAIL, erreur)}</div>
             <p class="mono">Les tuteurs de la classe le voient, derrière « Écrire au centre ».</p>
           </main>
           <footer class="bas"><div class="gestes">${retour}<button class="touche" data-geste="enregistrer">${ic('check', 'ic-24')}<span>Enregistrer</span></button></div>${o.faits()}</footer>`,
          {
            retour: revenir,
            enregistrer: () => {
              const mail = saisi.centre.trim();
              erreur = !mail || adresseComplete(mail) ? '' : FAUX;
              if (erreur) return o.redessiner();
              if (mail !== (o.mailDuCentre() ?? '')) tuteurs.changerLeMailDuCentre(mail);
              revenir();
            },
          },
        );
        suivreLaSaisie(saisi);
      },
    };
  };

  /// Prévenir l'entreprise d'une absence, si l'apprenant a un tuteur : le geste, puis le mail préparé.
  /// Une messagerie sur le web n'ouvre pas les liens de mail : le texte se copie. `prefixe` : l'entrée et la
  /// page d'un apprenant peuvent montrer la même absence côte à côte.
  const entreprise = (cle: string, c: Creneau, copie = '', prefixe = 'entreprise'): { prepare?: string; bouton: string } | undefined => {
    if (!tuteurs.de(cle)) return undefined;
    const m = tuteurs.mailPrepare(cle, c);
    // Le même id avant et après : le focus reste sur le bouton qui change de geste.
    const id = `${prefixe}-${cle}-${c.date}-${c.demi}`;
    const bouton = (geste: string, texte: string) => `<button class="btn" id="${id}" data-geste="${geste}" data-cle="${cle}" data-date="${c.date}" data-demi="${c.demi}">${texte}</button>`;
    if (!m) return { bouton: bouton('prevenir', `${ic('mail')}Prévenir l’entreprise`) };
    const quand = dateIso(m.quand) === dateIso(Date.now()) ? `à ${heure(m.quand)}` : jour(m.quand);
    const par = o.responsable(m.par);
    return {
      prepare: `mail préparé ${quand}${par ? ` par ${par}` : ''}`,
      bouton: bouton('copierLeMail', `${ic('copy')}${copie === id ? 'Mail copié' : 'Copier le mail'}`),
    };
  };
  const absenceDe = (c: HTMLElement): [string, Creneau] => [c.dataset.cle!, { date: c.dataset.date!, demi: c.dataset.demi as Demi }];
  const prevenir = (c: HTMLElement) => {
    tuteurs.prevenir(...absenceDe(c));
    o.redessiner();
  };
  /// Copie le mail, et rend l'id du bouton pour que l'écran le dise.
  const copierLeMail = async (c: HTMLElement): Promise<string | undefined> => {
    const mail = tuteurs.mailDAbsence(...absenceDe(c));
    if (!mail) return undefined;
    try {
      await navigator.clipboard.writeText(mailEnTexte(mail));
      return c.id;
    } catch {
      return undefined; // Sans accès au presse-papiers, rien n'est copié.
    }
  };

  return { tous, un, entreprise, prevenir, copierLeMail };
}
