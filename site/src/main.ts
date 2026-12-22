import { chargerLesEcransDesResponsables, ouvrirLesClasses, plein } from './classes';
import { chargerCoeur } from './coeur';
import { aLeCoeurEntier } from './contexte';
import { rejoindreParLien } from './entree';
import { appliquerLeTheme, classes, clesDeLAppareil, ecran, ecrire, lire, listeDesRelais, pourUnResponsable, rangerParClasse } from './etat';
import { lireLien, lireLienDAdjoint } from './lettres';
import { attendreLeReseau, charger, oublierLeLien } from './pages';
import { Relais } from './relais';

appliquerLeTheme();

// Un tuteur ouvre sa page depuis un mail. Elle ne pose rien sur son appareil : ni clés, ni classes,
// ni copie du site pour le hors ligne.
const lienDUnTuteur = location.hash.match(/^#t=(.*)/)?.[1];

// Un lien collé dans un onglet où le site est déjà ouvert ne change que l'ancre : la page se relit.
addEventListener('hashchange', () => /^#(creer$|[art]=)/.test(location.hash) && location.reload());

const lien = lireLien(location.hash);
const invitation = lireLienDAdjoint(location.hash);
const version = ecran === 'salle' || location.hash === '#creer' || invitation || pourUnResponsable() ? 'entier' : 'leger';

if (lienDUnTuteur === undefined && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // La réserve garde de quoi ouvrir sans réseau les écrans qu'on emploie, pas ceux des autres.
  if (version === 'entier') navigator.serviceWorker.ready.then((r) => r.active?.postMessage('responsable'));
}

chargerCoeur(version).catch(attendreLeReseau).then((coeur) => {
  if (lienDUnTuteur !== undefined) {
    charger(() => import('./tuteur')).catch(attendreLeReseau).then(({ pageDuTuteur }) => pageDuTuteur(coeur, new Relais(listeDesRelais()), lienDUnTuteur));
    return;
  }
  const envois = { lire: () => lire<string[]>('envois') ?? [], ecrire: (e: string[]) => ecrire('envois', e) };
  const ctx = { coeur, relais: new Relais(listeDesRelais(), envois), moi: clesDeLAppareil(coeur) };
  if (ecran === 'salle') {
    if (aLeCoeurEntier(ctx)) charger(() => import('./salle')).catch(attendreLeReseau).then(({ salle }) => salle(ctx));
    return;
  }
  rangerParClasse();
  if (lire('fichiers')) charger(() => import('./fichiers')).then((f) => f.balayer(coeur));
  if (location.hash === '#creer') {
    const retour = () => {
      oublierLeLien();
      ouvrirLesClasses(ctx);
    };
    if (!plein(ctx)) chargerLesEcransDesResponsables(ctx).then((r) => r.creer(r.ctx, retour));
    return;
  }
  const code = (lien ?? invitation)?.code;
  // Le lien d'une classe qu'on suit déjà l'ouvre : y entrer une seconde fois effacerait l'acceptation.
  const connue = classes().some((c) => c.code === code);
  if ((lien || invitation) && !connue && plein(ctx)) return;
  if (lien && !connue) return rejoindreParLien(ctx, lien.code, lien.chef);
  if (invitation && !connue) return void chargerLesEcransDesResponsables(ctx).then((r) => r.rejoindreCommeAdjoint(r.ctx, invitation));
  if (code) oublierLeLien();
  ouvrirLesClasses(ctx, code);
});
