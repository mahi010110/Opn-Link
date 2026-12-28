import { chargerLesEcransDesResponsables, ouvrirLesClasses, plein } from './classes';
import { chargerCoeur } from './coeur';
import { aLeCoeurEntier } from './contexte';
import { rejoindreParLien } from './entree';
import { appliquerLeTheme, classes, clesDeLAppareil, ecran, ecrire, lire, listeDesRelais, mesAppareils, pourUnResponsable, rangerParClasse, secours } from './etat';
import { lireLien, lireLienDAdjoint, lireLienDAppareil } from './lettres';
import { A_NEUF, attendreLeReseau, charger, neSOuvrePas, oublierLeLien } from './pages';
import { Relais } from './relais';

// Un lien collé dans un onglet où le site est déjà ouvert ne change que l'ancre : la page se relit.
addEventListener('hashchange', () => /^#(creer$|secours|[alrt]=)/.test(location.hash) && location.reload());

async function ouvrir(): Promise<void> {
  appliquerLeTheme();
  // Un tuteur ouvre sa page depuis un mail. Elle ne pose rien sur son appareil : ni clés, ni classes,
  // ni copie du site pour le hors ligne.
  const lienDUnTuteur = location.hash.match(/^#t=(.*)/)?.[1];
  if (lienDUnTuteur !== undefined) {
    const coeur = await chargerCoeur('leger').catch(attendreLeReseau);
    const { pageDuTuteur } = await charger(() => import('./tuteur')).catch(attendreLeReseau);
    return pageDuTuteur(coeur, new Relais(listeDesRelais()), lienDUnTuteur);
  }

  const lien = lireLien(location.hash);
  const invitation = lireLienDAdjoint(location.hash);
  // Elle s'ouvre même quand ce que garde l'appareil ne se lit plus : rien ne s'en lit avant elle.
  const auSecours = location.hash.startsWith('#secours');
  const aRelier = lireLienDAppareil(location.hash);
  const deResponsable = () => ecran === 'salle' || location.hash === '#creer' || !!invitation || !!mesAppareils()?.responsable || pourUnResponsable();
  const version = !auSecours && !aRelier && deResponsable() ? 'entier' : 'leger';
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // La réserve garde de quoi ouvrir sans réseau les écrans qu'on emploie, pas ceux des autres.
    if (version === 'entier') navigator.serviceWorker.ready.then((r) => r.active?.postMessage('responsable'));
  }

  // Un appareil qui n'a plus la place, ou qui va s'effacer, ne lit rien et n'envoie rien.
  if (!auSecours && (lire('reprise') || lire('delie') || mesAppareils()?.efface || secours().remplacee)) {
    const { maPlace } = await charger(() => import('./ma-place')).catch(attendreLeReseau);
    return maPlace();
  }

  const coeur = await chargerCoeur(version).catch(attendreLeReseau);
  if (auSecours) {
    const { reprendre } = await charger(() => import('./reprendre')).catch(attendreLeReseau);
    return reprendre(coeur, location.hash === A_NEUF);
  }
  if (aRelier) {
    const { seRelier } = await charger(() => import('./se-relier')).catch(attendreLeReseau);
    return seRelier(coeur, aRelier);
  }
  const envois = { lire: () => lire<string[]>('envois') ?? [], ecrire: (e: string[]) => ecrire('envois', e) };
  const ctx = { coeur, relais: new Relais(listeDesRelais(), envois), moi: clesDeLAppareil(coeur) };
  coeur.reprendre_les_verifiees(lire<string>('verifiees') ?? '');
  if (ecran === 'salle') {
    const { salle } = await charger(() => import('./salle')).catch(attendreLeReseau);
    if (aLeCoeurEntier(ctx)) salle(ctx);
    return;
  }
  rangerParClasse();
  if (secours().vue) charger(() => import('./copie')).then((c) => c.tenirSaPlace(ctx));
  if (lire('fichiers')) charger(() => import('./fichiers')).then((f) => f.balayer(coeur));
  if (mesAppareils()?.autres.length) charger(() => import('./mes-appareils')).then((m) => m.suivreMesAppareils(ctx));
  if (location.hash === '#creer') {
    const retour = () => {
      oublierLeLien();
      ouvrirLesClasses(ctx);
    };
    if (plein(ctx)) return;
    const r = await chargerLesEcransDesResponsables(ctx);
    return r.creer(r.ctx, retour);
  }
  const code = (lien ?? invitation)?.code;
  // Le lien d'une classe qu'on suit déjà l'ouvre : y entrer une seconde fois effacerait l'acceptation.
  const connue = classes().some((c) => c.code === code);
  if ((lien || invitation) && !connue && plein(ctx)) return;
  if (lien && !connue) return rejoindreParLien(ctx, lien.code, lien.chef);
  if (invitation && !connue) {
    const r = await chargerLesEcransDesResponsables(ctx);
    return r.rejoindreCommeAdjoint(r.ctx, invitation);
  }
  if (code) oublierLeLien();
  ouvrirLesClasses(ctx, code);
}

ouvrir().catch(neSOuvrePas);
