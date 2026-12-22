import { chargerLesEcransDesResponsables, ouvrirLesClasses, plein } from './classes';
import { chargerCoeur } from './coeur';
import { rejoindreCommeAdjoint, rejoindreParLien } from './entree';
import { appliquerLeTheme, classes, clesDeLAppareil, ecran, ecrire, lire, listeDesRelais, rangerParClasse } from './etat';
import { lireLien, lireLienDAdjoint } from './lettres';
import { charger } from './pages';
import { Relais } from './relais';

appliquerLeTheme();

// Un tuteur ouvre sa page depuis un mail. Elle ne pose rien sur son appareil : ni clés, ni classes,
// ni copie du site pour le hors ligne.
const lienDUnTuteur = location.hash.match(/^#t=(.*)/)?.[1];

// Un lien collé dans un onglet où le site est déjà ouvert ne change que l'ancre : la page se relit.
addEventListener('hashchange', () => /^#[art]=/.test(location.hash) && location.reload());

if (lienDUnTuteur === undefined && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

chargerCoeur().then((coeur) => {
  if (lienDUnTuteur !== undefined) {
    charger(() => import('./tuteur')).then(({ pageDuTuteur }) => pageDuTuteur(coeur, new Relais(listeDesRelais()), lienDUnTuteur));
    return;
  }
  const envois = { lire: () => lire<string[]>('envois') ?? [], ecrire: (e: string[]) => ecrire('envois', e) };
  const ctx = { coeur, relais: new Relais(listeDesRelais(), envois), moi: clesDeLAppareil(coeur) };
  if (ecran === 'salle') {
    import('./salle').then(({ salle }) => salle(ctx));
    return;
  }
  rangerParClasse();
  if (lire('fichiers')) charger(() => import('./fichiers')).then((f) => f.balayer(coeur));
  if (location.hash === '#creer') {
    if (!plein(ctx)) chargerLesEcransDesResponsables().then((r) => r.creer(ctx));
    return;
  }
  const lien = lireLien(location.hash);
  const invitation = lireLienDAdjoint(location.hash);
  const code = (lien ?? invitation)?.code;
  // Le lien d'une classe qu'on suit déjà l'ouvre : y entrer une seconde fois effacerait l'acceptation.
  const connue = classes().some((c) => c.code === code);
  if ((lien || invitation) && !connue && plein(ctx)) return;
  if (lien && !connue) return rejoindreParLien(ctx, lien.code, lien.chef);
  if (invitation && !connue) return rejoindreCommeAdjoint(ctx, invitation);
  if (code) history.replaceState(null, '', location.pathname + location.search);
  ouvrirLesClasses(ctx, code);
});
