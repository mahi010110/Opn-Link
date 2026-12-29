// Ce qui passe avant les classes, à l'ouverture : une place qu'on reprend avec la phrase de secours ou un
// appareil qui se relie, le temps d'annuler, puis l'appareil qui n'a plus sa place, ou qui n'est plus relié.

import { chargerCoeur } from './coeur';
import type { ContexteEntier } from './contexte';
import { toutEffacer } from './effacer';
import { type Liaison, type Reprise, type Secours, classes, ecrire, estResponsable, garderClasse, lire, mesAppareils, noterLeSecours, secours } from './etat';
import { attendreLeReseau, charger, neSOuvrePas, oublierLeLien, ouvrirLeLien } from './pages';
import { enTitre } from './textes';
import { afficher, cetAppareil, esc, heure, ic, jour } from './vue';

export const ANNULER_MS = 30_000;

interface Attente {
  titre: string;
  barre: string;
  pictogramme: string;
  dit: string;
  mot: string;
  faits: string;
  annuler: () => void | Promise<void>;
}
/// Fait une chose à l'heure dite. Jusque-là, l'écran montre les secondes qui restent, et « Annuler ».
function aLHeure(fin: number, faire: () => Promise<void>, { titre, barre, pictogramme, dit, mot, faits, annuler }: Attente): void {
  const passer = () => {
    const reste = Math.ceil((fin - Date.now()) / 1000);
    if (reste <= 0) {
      clearInterval(minuterie);
      return void faire().catch(attendreLeReseau).catch(neSOuvrePas);
    }
    afficher(
      'tel',
      titre,
      `<header class="barre"><h1 class="barre-titre">${barre}</h1></header>
       <main class="page"><section class="reponse">${ic(pictogramme, 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">${dit}</h2><p class="mono">dans ${reste}\u00a0s · ${mot}</p></div></section></main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="annuler">${ic('undo', 'ic-20')}Annuler</button></div><p class="faits"><span>${faits}</span></p></footer>`,
      {
        annuler: async () => {
          clearInterval(minuterie);
          await annuler();
          location.reload();
        },
      },
    );
  };
  const minuterie = setInterval(passer, 1000);
  passer();
}

/// L'appareil a déjà la phrase : ses classes restent, et la copie les complète. Celle d'un responsable
/// s'unit à la sienne, comme avec un autre responsable.
async function completer({ cles, classes: rendues }: Reprise): Promise<void> {
  const ici = (code: string) => classes().find((c) => c.code === code);
  const siennes = rendues.filter((c) => estResponsable(c) && ici(c.code));
  for (const rendue of rendues) if (!siennes.includes(rendue)) garderClasse({ ...ici(rendue.code), ...rendue });
  if (!siennes.length) return;
  const [{ ouvrirLaBase, toutEcrit }, { partage, unir }, coeur] = await Promise.all([charger(() => import('./base-des-classes')), charger(() => import('./partage')), chargerCoeur('entier')]);
  await ouvrirLaBase();
  const ctx = { coeur, moi: coeur.Appareil.relire(cles) } as ContexteEntier;
  for (const rendue of siennes) garderClasse({ ...unir(ctx, ici(rendue.code)!, partage(rendue)), role: rendue.role });
  await toutEcrit();
}

async function prendreLaPlace(reprise: Reprise): Promise<void> {
  const { phrase, cles, nom, classes: rendues, place, morceaux, appareils, chezLui } = reprise;
  if (!chezLui) await toutEffacer('reprise');
  ecrire('phrase', phrase);
  ecrire('cles', cles);
  ecrire('appareils', appareils);
  if (nom) ecrire('moi', nom);
  if (chezLui) await completer(reprise);
  else ecrire('classes', rendues);
  const maintenant = Date.now();
  const sansCopie = !chezLui && !rendues.length;
  const dirigees = rendues.filter(estResponsable).map((c) => c.code);
  ecrire('secours', { vue: maintenant, notee: maintenant, place, morceaux, reprise: { quand: maintenant, classes: dirigees }, ...(sansCopie ? { sansCopie } : { aDire: true }) } satisfies Secours);
  ecrire('reprise', null);
  location.reload();
}

/// Un appareil relié a les clés de la personne, et le dit. Il n'a pas la phrase de secours : elle reste avec sa place.
async function prendreLesCles({ cles, nom, appareils }: Liaison): Promise<void> {
  await toutEffacer('reprise');
  ecrire('cles', cles);
  ecrire('appareils', appareils);
  if (nom) ecrire('moi', nom);
  ecrire('reprise', null);
  location.reload();
}

/// Reprend la place, ou relie l'appareil, tout de suite, ou dans trente secondes s'il y a quelque chose à annuler.
export function reprendreLaPlace(): void {
  oublierLeLien();
  const reprise = lire<Reprise | Liaison>('reprise')!;
  if (!('phrase' in reprise)) {
    return aLHeure(reprise.part, () => prendreLesCles(reprise), {
      titre: 'Relier',
      barre: 'Relier',
      pictogramme: 'link',
      dit: `${enTitre(cetAppareil())} se relie`,
      mot: reprise.qui ? `avec les classes de ${esc(reprise.qui)}` : 'jusque-là, rien ne change',
      faits: 'Rien n’est encore effacé',
      annuler: async () => {
        ecrire('reprise', null);
        await charger(() => import('./partir')).then(({ direQuIlRenonce }) => direQuIlRenonce(reprise)).catch((e) => console.error(e));
      },
    });
  }
  aLHeure(reprise.part, () => prendreLaPlace(reprise), {
    titre: 'Reprendre ma place',
    barre: 'Reprendre',
    pictogramme: 'key',
    dit: `Ta place revient sur ${cetAppareil()}`,
    mot: 'jusque-là, rien ne change',
    faits: 'Rien n’est encore parti',
    annuler: () => ecrire('reprise', null),
  });
}

const toutSEfface = (fin: number, effacer: () => Promise<void>, annuler: () => void): void =>
  aLHeure(fin, () => effacer().then(() => location.reload()), {
    titre: 'Effacer',
    barre: 'Effacer',
    pictogramme: 'trash',
    dit: 'Tout s’efface',
    mot: `ce que garde ${cetAppareil()}`,
    faits: 'Rien n’est encore effacé',
    annuler,
  });

/// L'appareil relié s'efface de lui-même : celui qui tient la place l'apprend, s'il y a du réseau.
async function partir(): Promise<void> {
  const { direQuIlPart } = await charger(() => import('./partir'));
  await direQuIlPart();
  await toutEffacer();
}

function plusRelie(): void {
  afficher(
    'tel',
    'Plus relié',
    `<header class="barre"><h1 class="barre-titre">Opn-Link</h1></header>
     <main class="page">
       <section class="reponse">${ic('link', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">${enTitre(cetAppareil())} n’est plus relié</h2><p class="mono">depuis le ${jour(lire<number>('delie')!)}, ${heure(lire<number>('delie')!)}</p></div></section>
       <div class="faits-liste"><p>Tes classes ne sont plus ici. Elles restent sur ton autre appareil, qui l’a retiré.</p></div>
     </main>
     <footer class="bas"><div class="gestes"><button class="touche" data-geste="recommencer">${ic('check', 'ic-24')}<span>Continuer</span></button></div></footer>`,
    {
      recommencer: () => {
        ecrire('delie', null);
        location.reload();
      },
    },
  );
}

function sansSaPlace(): void {
  const { remplacee, efface } = secours();
  if (efface) return toutSEfface(efface, toutEffacer, () => noterLeSecours({ efface: undefined }));
  const depuis = `${jour(remplacee!)}, ${heure(remplacee!)}`;
  const sesFeuilles = classes().some(estResponsable)
    ? '<p>Les feuilles de présence que tu as gardées ici n’ont pas suivi. Reprends ta place pour les exporter, puis efface.</p>'
    : '';
  afficher(
    'tel',
    'Ta place est ailleurs',
    `<header class="barre"><h1 class="barre-titre">Opn-Link</h1></header>
     <main class="page">
       <section class="reponse">${ic('smartphone', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Ta place est sur un autre appareil</h2><p class="mono">depuis le ${depuis}</p></div></section>
       <div class="faits-liste"><p>Rien n’arrive plus ici, et rien n’en part.</p>${sesFeuilles}<p>Si ce n’est pas toi qui l’as reprise, parles-en à un responsable de ta classe.</p></div>
       <div class="liste"><button class="rangee" data-geste="reprendre">${ic('key', 'ic-20')}<div><b>Reprendre ma place ici</b><span class="mono">avec tes 12 mots</span></div>${ic('chevron-right')}</button></div>
     </main>
     <footer class="bas"><div class="gestes"><button class="btn danger gros-danger" data-geste="effacer">Effacer ${cetAppareil()}</button></div></footer>`,
    {
      reprendre: () => ouvrirLeLien('#secours'),
      effacer: () => {
        noterLeSecours({ efface: Date.now() + ANNULER_MS });
        sansSaPlace();
      },
    },
  );
}

/// L'appareil attend de changer, ou n'a plus rien à lire ni à envoyer : l'app ne montre que cet écran.
export function maPlace(): void {
  if (lire('reprise')) return reprendreLaPlace();
  if (lire('delie')) return plusRelie();
  const miens = mesAppareils();
  if (miens?.efface) return toutSEfface(miens.efface, partir, () => ecrire('appareils', { ...miens, efface: undefined }));
  sansSaPlace();
}

