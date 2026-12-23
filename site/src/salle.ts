// L'écran de la salle : le QR pour rejoindre la classe, celui de l'appel, ou ce que tous signent ou
// remplissent ensemble. Aucun nom, jamais. Il tourne sur l'ordinateur du formateur, qui reçoit de son
// téléphone l'état de ses classes. Il montre la classe dont le téléphone lance l'appel, ou qu'il
// montre à la salle.

import type { Appel } from './coeur';
import { type ContexteEntier } from './contexte';
import { type ClasseGardee, ecrire, lire } from './etat';
import { type Lettre, boiteLue, recevoir } from './lettres';
import { prendreLaDerniereVersion } from './pages';
import { lienDeLaClasse } from './publier';
import { afficher, codeAffiche, dateIso, esc, heure, horloge, jour, paves } from './vue';

const AFFICHER_CLOS_MS = 3000;
const CLOTURE_RECENTE_MS = 60_000;

export function salle(ctx: ContexteEntier): void {
  const { coeur, relais, moi } = ctx;
  const connues = lire<Record<string, ClasseGardee>>('classes-de-la-salle') ?? {};
  // Avant le 24 novembre 2026, la salle ne gardait qu'une classe.
  const ancienne = lire<ClasseGardee>('classe-de-la-salle');
  if (ancienne) {
    connues[ancienne.code] ??= ancienne;
    ecrire('classes-de-la-salle', connues);
    ecrire('classe-de-la-salle', null);
  }
  // Les secrets voyagent avec la classe : la salle ne les tire pas du code à chaque ouverture.
  const reprendre = (c: ClasseGardee) => {
    try {
      if (c.secrets) coeur.reprendre_les_secrets(c.code, c.secrets);
    } catch {
      // Sans eux, le cœur les tire du code.
    }
  };
  for (const c of Object.values(connues)) reprendre(c);
  const seules = Object.keys(connues);
  let code = seules.length === 1 ? seules[0] : undefined;
  const classe = () => (code ? connues[code] : undefined);
  // Ce que le téléphone montre, et depuis quand : les relais redonnent les lettres de la semaine à
  // chaque ouverture, les plus récentes d'abord.
  let montre: Extract<Lettre, { t: 'ensemble' }> | 'rejoindre' | undefined;
  let montreDepuis = 0;
  let appel: Appel | undefined;
  let compte = [0, 0];
  let clos: number | undefined;
  /// L'appel qui vient de s'ouvrir est d'une version plus récente que cette page.
  let tropRecent = false;
  let dernier = '';

  const porte = () => {
    const c = classe();
    return c ? coeur.lire_porte(c.code, c.porte) : undefined;
  };
  const nom = () => porte()?.nom ?? 'Opn-Link';

  const attente = () =>
    afficher(
      'salle',
      nom(),
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">${esc(nom())}</h1><span class="mono">${jour(Date.now())}</span></header>
       <main class="salle-corps" style="grid-template-columns: 1fr"><p class="salle-mot">Lance l’appel depuis ton téléphone.<br>Il s’affichera ici.</p></main>`,
      {},
    );

  const aRecharger = () =>
    afficher(
      'salle',
      nom(),
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">${esc(nom())}</h1><span class="mono">${jour(Date.now())}</span></header>
       <main class="salle-corps" style="grid-template-columns: 1fr"><p class="salle-mot">Cette page ne sait pas lire l’appel.<br>Recharge-la pour prendre la dernière version.</p></main>`,
      {},
    );

  const ecranRejoindre = () => {
    const c = classe()!;
    const p = porte()!;
    const lien = lienDeLaClasse(coeur, c.code, p.responsables[0].cle);
    const ont = (c.membres?.length ?? 0) + (c.demandes?.length ?? 0);
    afficher(
      'salle',
      `Rejoindre · ${p.nom}`,
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">Rejoindre · ${esc(p.nom)}</h1><span class="mono">${esc(p.centre)}</span></header>
       <main class="salle-corps">
         <div class="salle-qr" role="img" aria-label="Le QR de la classe" data-lien="${esc(lien)}">${coeur.svg_du_qr(lien)}</div>
         <div>
           <p class="salle-mot">Visez ce QR avec l’appareil photo<br>de votre téléphone</p>
           <p class="salle-mot" style="margin-top: 5vh">ou allez sur ${esc(location.host)}<br>et tapez le code de la classe</p>
           <p class="salle-code" style="font-size: 4.9vw" data-code="${esc(c.code)}">${codeAffiche(c.code)}</p>
         </div>
       </main>
       <footer class="salle-bas">${paves(ont, Math.max(ont, 1))}<p class="salle-compte">${ont} ${ont > 1 ? 'ont' : 'a'} rejoint</p></footer>`,
      {},
    );
  };

  const ecranEnsemble = ({ quoi, titre, fait, total }: Extract<Lettre, { t: 'ensemble' }>) =>
    afficher(
      'salle',
      `Ensemble · ${nom()}`,
      `<header class="barre maintenant"><h1 class="barre-titre" tabindex="-1">Ensemble · ${esc(nom())}</h1><span class="mono">${jour(Date.now())}</span></header>
       <main class="salle-corps" style="grid-template-columns: 1fr"><div><p class="salle-mot">${quoi === 'demande' ? 'Répondez sur votre téléphone' : 'À lire et à signer sur votre téléphone'}</p><p class="salle-titre">${esc(titre)}</p></div></main>
       <footer class="salle-bas">${paves(fait, total)}<p class="salle-compte">${fait} sur ${total}</p></footer>`,
      {},
    );

  const rendre = () => {
    const maintenant = Date.now();
    const titre = `Appel · ${nom()}`;
    if (tropRecent) return aRecharger();
    if (clos !== undefined) {
      afficher(
        'salle',
        titre,
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">${esc(titre)}</h1><span class="mono">${jour(maintenant)}</span></header>
         <main class="salle-corps" style="grid-template-columns: 1fr"><p class="salle-titre">Appel clos · ${heure(clos)}</p></main>
         <footer class="salle-bas">${paves(compte[0], compte[1])}<p class="salle-compte">${compte[0]} sur ${compte[1]}</p></footer>`,
        {},
      );
      return;
    }
    if (!appel) return !montre || !classe() ? attente() : montre === 'rejoindre' ? ecranRejoindre() : ecranEnsemble(montre);
    let qr;
    try {
      qr = appel.qr(maintenant);
    } catch {
      return attente();
    }
    dernier = qr.texte;
    const code = `${qr.code.slice(0, 3)} ${qr.code.slice(3)}`;
    afficher(
      'salle',
      titre,
      `<header class="barre maintenant"><h1 class="barre-titre" tabindex="-1">${esc(titre)}</h1>${horloge(maintenant)}</header>
       <main class="salle-corps">
         <div class="salle-qr" role="img" aria-label="Le QR de l’appel" data-qr="${esc(qr.texte)}">${coeur.svg_du_qr(qr.texte)}</div>
         <div>
           <p class="salle-mot">Visez le QR avec Opn-Link,<br>ou tapez le code</p>
           <p class="salle-code" data-code="${qr.code}">${code}</p>
         </div>
       </main>
       <footer class="salle-bas">${paves(compte[0], compte[1])}<p class="salle-compte">${compte[0]} sur ${compte[1]}</p></footer>`,
      {},
    );
  };

  recevoir(coeur, relais, moi, (l) => {
    if (l.t === 'classe') {
      connues[l.classe.code] = l.classe;
      reprendre(l.classe);
      ecrire('classes-de-la-salle', connues);
      code ??= Object.keys(connues).length === 1 ? l.classe.code : undefined;
    } else if (l.t === 'montrer' || l.t === 'ensemble') {
      const quand = l.quand ?? 0;
      if (quand < montreDepuis) return;
      montreDepuis = quand;
      code = l.code;
      // Un téléphone qui s'éteint ne dit pas à la salle d'arrêter : ce qu'il montrait ne passe pas la nuit.
      montre = dateIso(quand) !== dateIso(Date.now()) ? undefined : l.t === 'ensemble' ? l : l.quoi === 'rejoindre' ? 'rejoindre' : undefined;
    } else if (l.t === 'appel') {
      code = l.code ?? code;
      try {
        appel = coeur.Appel.relire(l.journal, l.secret, moi);
        tropRecent = false;
      } catch {
        // Les relais redonnent aussi les appels de la semaine, finis depuis longtemps.
        if (!boiteLue(relais)) return;
        appel = undefined;
        tropRecent = true;
        prendreLaDerniereVersion();
        return rendre();
      }
      const [presents, inscrits] = appel.compte();
      compte = [presents, inscrits];
      clos = undefined;
      montre = undefined;
    } else if (appel && 'seance' in l && l.seance === appel.seance()) {
      if (l.t === 'compte') compte = [l.presents, l.inscrits];
      if (l.t === 'reouvert') clos = undefined;
      if (l.t === 'clos') {
        compte = [l.presents, l.presents + l.absents];
        // Une lettre arrivée un peu en retard montre encore la clôture, trois secondes à partir de là.
        if (Date.now() - l.quand < CLOTURE_RECENTE_MS) {
          clos = l.quand;
          setTimeout(() => {
            if (clos === l.quand) {
              clos = undefined;
              appel = undefined;
              rendre();
            }
          }, AFFICHER_CLOS_MS);
        } else {
          appel = undefined;
        }
      }
    } else {
      return;
    }
    rendre();
  });

  // L'écran de la salle reste ouvert des jours. Il n'a rien à perdre : il prend chaque nouvelle version
  // dès qu'elle est là, et les relais lui redonnent l'appel en cours.
  if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());

  let aujourdhui = dateIso(Date.now());
  setInterval(() => {
    if (dateIso(Date.now()) !== aujourdhui) {
      aujourdhui = dateIso(Date.now());
      montre = undefined;
      rendre();
    }
    if (!appel || clos !== undefined) return;
    try {
      if (appel.qr(Date.now()).texte !== dernier) rendre();
    } catch {
      rendre();
    }
  }, 500);
  rendre();
}
