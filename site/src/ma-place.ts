// Ce qui passe avant les classes, à l'ouverture : une place qu'on reprend avec la phrase de secours, le temps
// d'annuler, puis l'appareil qui n'a plus la sienne.

import { chargerCoeur } from './coeur';
import type { ContexteEntier } from './contexte';
import { toutEffacer } from './effacer';
import { type Reprise, type Secours, classes, ecrire, estResponsable, garderClasse, lire, noterLeSecours, secours } from './etat';
import { attendreLeReseau, charger, neSOuvrePas, oublierLeLien, ouvrirLeLien } from './pages';
import { afficher, cetAppareil, heure, ic, jour } from './vue';

export const ANNULER_MS = 30_000;

interface Attente {
  titre: string;
  barre: string;
  pictogramme: string;
  dit: string;
  mot: string;
  faits: string;
  annuler: () => void;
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
        annuler: () => {
          clearInterval(minuterie);
          annuler();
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
  const { phrase, cles, nom, classes: rendues, place, morceaux, chezLui } = reprise;
  if (!chezLui) await toutEffacer('reprise');
  ecrire('phrase', phrase);
  ecrire('cles', cles);
  if (nom) ecrire('moi', nom);
  if (chezLui) await completer(reprise);
  else ecrire('classes', rendues);
  const maintenant = Date.now();
  const sansCopie = !chezLui && !rendues.length;
  ecrire('secours', { vue: maintenant, notee: maintenant, place, morceaux, ...(sansCopie ? { sansCopie } : { aDire: true }) } satisfies Secours);
  ecrire('reprise', null);
  location.reload();
}

/// Reprend la place tout de suite, ou dans trente secondes s'il y a quelque chose à annuler.
export function reprendreLaPlace(): void {
  oublierLeLien();
  const reprise = lire<Reprise>('reprise')!;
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

function sansSaPlace(): void {
  const { remplacee, efface } = secours();
  if (efface) {
    return aLHeure(efface, () => toutEffacer().then(() => location.reload()), {
      titre: 'Effacer',
      barre: 'Effacer',
      pictogramme: 'trash',
      dit: 'Tout s’efface',
      mot: `ce que garde ${cetAppareil()}`,
      faits: 'Rien n’est encore effacé',
      annuler: () => noterLeSecours({ efface: undefined }),
    });
  }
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
     <footer class="bas"><div class="gestes"><button class="touche" data-geste="effacer">${ic('trash', 'ic-24')}<span>Effacer ${cetAppareil()}</span></button></div></footer>`,
    {
      reprendre: () => ouvrirLeLien('#secours'),
      effacer: () => {
        noterLeSecours({ efface: Date.now() + ANNULER_MS });
        sansSaPlace();
      },
    },
  );
}

export const maPlace = (): void => (lire('reprise') ? reprendreLaPlace() : sansSaPlace());
