// Reprendre sa place sur un autre appareil, avec les douze mots : les taper, voir ce qui revient, puis trente
// secondes pour annuler (ma-place.ts). Les mots ne quittent pas l'appareil : ils donnent l'adresse et la clé
// de la copie que gardent les relais (copie.ts).

import type { Coeur, Phrase } from './coeur';
import { type Copie, lireLaCopie, nouvellePlace, sonNom } from './coffre';
import { type Contexte, avisDuNavigateur, nomDe } from './contexte';
import { auRetourDuReseau } from './entree';
import { type AutreAppareil, type ClasseGardee, type MesAppareils, type Reprise, classes, ecrire, estRelie, listeDesRelais, lire, mesAppareils, neSeGardePas } from './etat';
import { ANNULER_MS, reprendreLaPlace } from './ma-place';
import { oublierLeLien } from './pages';
import { COMBIEN, type Lue, lireLesMots } from './phrase';
import { Relais } from './relais';
import { nomCorrige } from './responsables';
import { codeDe, enTitre, enumerer } from './textes';
import { afficher, cetAppareil, esc, heure, ic, jour, ligneDErreur, relireLaPage, remplacer } from './vue';

const RETOUR = `<button class="btn retour" id="retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>`;
const PAS_LUE: Record<string, string> = {
  'navigateur-ancien': 'Ce navigateur est trop ancien pour ouvrir ta copie. Mets-le à jour, ou prends-en un autre.',
  'version-plus-recente': 'Ta copie vient d’une version plus récente. Mets à jour Opn-Link pour la lire.',
};

function illisible(): boolean {
  try {
    classes();
    return false;
  } catch {
    return true;
  }
}

/// `neSOuvrePlus` : l'app ne relit plus ce que garde l'appareil. La copie en prend la place.
export function reprendre(coeur: Coeur, neSOuvrePlus: boolean): void {
  const aNeuf = neSOuvrePlus || illisible();
  const { principaux, secours } = listeDesRelais();
  // Un relais de secours a pu recevoir seul la dernière copie : on les lit tous.
  const relais = new Relais({ principaux: [...principaux, ...secours], secours: [] });
  let tape = '';
  let lue: Lue = { combien: 0 };
  let cherche: Phrase | undefined;

  const quitter = () => {
    oublierLeLien();
    relireLaPage();
  };
  // Ce que l'appareil suit déjà, et si c'est avec la même phrase. Un appareil relié n'a que les clés.
  const dejaLa = (): ClasseGardee[] => (aNeuf ? [] : classes());
  const chezLui = (phrase: Phrase, cles = phrase.appareil().secrets()): boolean =>
    !aNeuf && (lire<string>('phrase') === phrase.texte() || (estRelie() && lire<string>('cles') === cles));
  const remplace = (lui: boolean): string => (aNeuf || (dejaLa().length && !lui) ? `<p>Ce que garde déjà ${cetAppareil()} s’efface.</p>` : '');
  /// Ceux que la personne avait reliés le restent.
  const avecSesAppareils = (autres: AutreAppareil[] = []): { appareils?: MesAppareils } => {
    const ici = aNeuf ? undefined : mesAppareils()?.moi;
    const restent = autres.filter((a) => a.id !== ici);
    return restent.length ? { appareils: { moi: ici ?? coeur.nouvel_identifiant(), aDire: true, autres: restent } } : {};
  };

  // Le champ s'écrit une fois : le réécrire à chaque lettre gênerait le clavier.
  const suivreLesMots = (fini: boolean, etat = '') => {
    lue = lireLesMots(coeur, tape, fini);
    const attend = !lue.phrase || !!cherche;
    document.getElementById('mots')?.classList.toggle('faux', !!lue.erreur);
    remplacer('lus', `${lue.erreur ? `<p class="erreur">${ic('info-box')}<span>${lue.erreur}</span></p>` : ''}<p class="mono">${etat || `${lue.combien} mot${lue.combien > 1 ? 's' : ''} sur ${COMBIEN}`}</p>`);
    remplacer('suite', `${RETOUR}<button class="touche${attend ? ' attend' : ''}" id="chercher" data-geste="chercher" aria-disabled="${attend}">${attend ? '' : ic('key', 'ic-24')}<span>Reprendre ma place</span></button>`);
  };
  const taper = () => {
    cherche = undefined;
    relais.changement = () => {};
    afficher(
      'tel',
      'Reprendre',
      `<header class="barre"><h1 class="barre-titre">Reprendre</h1></header>
       <main class="page">
         ${avisDuNavigateur()}
         <div class="bloc">
           <label class="champ-nom" for="mots">Ta phrase de secours\u00a0: les ${COMBIEN} mots, dans l’ordre</label>
           <textarea id="mots" class="champ code" rows="4" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-describedby="lus">${esc(tape)}</textarea>
           <div id="lus" role="status"></div>
         </div>
       </main>
       <footer class="bas"><div class="gestes" id="suite">${RETOUR}</div><p class="faits"><span>Ta phrase ne quitte pas ${cetAppareil()}</span></p></footer>`,
      { retour: quitter, chercher: () => void (lue.phrase && !cherche && chercher(lue.phrase)) },
    );
    suivreLesMots(true);
    const champ = document.querySelector<HTMLTextAreaElement>('#mots')!;
    champ.focus();
    champ.setSelectionRange(tape.length, tape.length);
    champ.oninput = () => {
      tape = champ.value;
      cherche = undefined;
      suivreLesMots(false);
    };
    champ.onblur = () => !cherche && suivreLesMots(true);
  };

  const attendreLesRelais = (phrase: Phrase) => {
    suivreLesMots(true, 'Pas de réseau. Je cherche ta copie dès qu’il revient.');
    auRetourDuReseau(relais, () => cherche === phrase && void chercher(phrase));
  };
  const chercher = async (phrase: Phrase) => {
    cherche = phrase;
    if (!relais.ouvert) return attendreLesRelais(phrase);
    suivreLesMots(true, 'Je cherche la copie de tes classes…');
    try {
      const copie = await lireLaCopie(relais, phrase);
      if (cherche !== phrase) return;
      if (copie) apercu(phrase, copie);
      else sansCopie(phrase);
    } catch (e) {
      if (cherche !== phrase) return;
      const code = codeDe(e);
      if (code === 'sans-reseau') return attendreLesRelais(phrase);
      if (!(code in PAS_LUE)) console.error(e);
      cherche = undefined;
      suivreLesMots(true);
      remplacer('lus', ligneDErreur(PAS_LUE[code] ?? 'Ta copie ne s’ouvre pas. Réessaie, ou rejoins ta classe avec son code.'));
    }
  };

  const partir = (reprise: Omit<Reprise, 'part'>, dans = ANNULER_MS) => {
    ecrire('reprise', { ...reprise, part: Date.now() + dans } satisfies Reprise);
    if (!neSeGardePas()) return reprendreLaPlace();
    ecrire('reprise', null);
    remplacer('refus', ligneDErreur(`Il n’y a pas la place de garder tes classes sur ${cetAppareil()}. Libères-en, puis réessaie.`));
  };

  const apercu = (phrase: Phrase, { moi, classes: rendues, manquent, quand, morceaux }: Copie) => {
    const ctx: Contexte = { coeur, relais, moi: coeur.Appareil.relire(moi.cles) };
    for (const c of rendues) if (c.secrets) coeur.reprendre_les_secrets(c.code, c.secrets);
    const lui = chezLui(phrase, moi.cles);
    const nom = rendues.length ? nomDe(sonNom(ctx, rendues[0])) : moi.nom ? nomDe(moi.nom) : 'Ta place';
    const ligne = (c: ClasseGardee) => {
      const { nom: classe, centre, responsables } = coeur.lire_porte(c.code, c.porte);
      const chef = responsables[0];
      const qui = c.role === 'apprenant' ? `${nomDe(nomCorrige(ctx, c.code, c.noms, chef))}, ${chef.role}` : 'tu en es responsable';
      return `<div class="rangee"><div><b>${esc(classe)}</b><span class="mono">${esc(`${centre} · ${qui}`)}</span></div></div>`;
    };
    const tient = rendues.some((c) => c.role !== 'apprenant');
    const suit = rendues.some((c) => c.role === 'apprenant');
    afficher(
      'tel',
      `Reprendre · ${nom}`,
      `<header class="barre"><h1 class="barre-titre">Reprendre</h1></header>
       <main class="page">
         <section class="reponse">${ic('user', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">${esc(nom)}</h2><p class="mono">ta phrase est la bonne</p></div></section>
         <section class="bloc"><p class="etiquette">Ce qui revient sur ${cetAppareil()}</p>
           ${rendues.length ? `<div class="liste">${rendues.map(ligne).join('')}</div>` : '<p class="lu">Ta clé, sans classe pour l’instant.</p>'}
           <p class="mono">Copie du ${jour(quand)}, ${heure(quand)}</p></section>
         <div class="faits-liste">
           ${manquent ? `<p>${manquent > 1 ? `${manquent} de tes classes ne sont pas dans la copie. Redemande leur code` : 'Une de tes classes n’est pas dans la copie. Redemande son code'} à un responsable.</p>` : ''}
           ${suit ? '<p>Tes messages et ce que tu as signé reviennent. Un fichier de plus d’un mois peut attendre qu’un responsable ouvre l’app.</p>' : ''}
           ${tient ? '<p>Ce qu’on t’a envoyé depuis un mois revient. Tes feuilles de présence ne sont pas dans la copie.</p>' : ''}
           <p>${lui ? 'L’autre appareil' : 'Ton ancien téléphone'} n’aura plus ta place.</p>
           ${suit ? '<p>Tes responsables verront que tu as changé d’appareil.</p>' : ''}
           ${remplace(lui)}
         </div>
         <div id="refus"></div>
       </main>
       <footer class="bas"><div class="gestes">${RETOUR}<button class="touche" data-geste="reprendre">${ic('key', 'ic-24')}<span>Reprendre ma place</span></button></div><p class="faits"><span>Rien n’a encore changé</span></p></footer>`,
      {
        retour: taper,
        reprendre: () => {
          // D'un responsable, la copie n'a que sa place : le reste manque, comme quand un navigateur efface la base.
          const siennes = rendues.map((c) => (lui || c.role === 'apprenant' ? c : { ...c, effacee: Date.now() }));
          // Plus récente que celle d'avant, même si l'autre appareil avait une horloge en avance.
          const place = nouvellePlace(Math.max(Date.now(), moi.place.depuis + 1));
          partir({ phrase: phrase.texte(), cles: moi.cles, nom: moi.nom, classes: siennes, place, morceaux, ...avecSesAppareils(moi.appareils), ...(lui ? { chezLui: true } : {}) });
        },
      },
    );
  };

  /// La phrase est bonne, mais les relais n'ont rien : la clé revient, pas les classes.
  const sansCopie = (phrase: Phrase) => {
    const lui = chezLui(phrase);
    const siennes = lui ? dejaLa().map((c) => coeur.lire_porte(c.code, c.porte).nom) : [];
    const efface = remplace(lui);
    const relies = lui && !estRelie() ? mesAppareils()?.autres : undefined;
    afficher(
      'tel',
      'Reprendre · sans copie',
      `<header class="barre"><h1 class="barre-titre">Reprendre</h1></header>
       <main class="page">
         <section class="reponse">${ic('info-box', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Pas de copie pour ces mots</h2><p class="mono">compare-les encore à ton papier</p></div></section>
         <div class="faits-liste">
           <p>Une copie s’efface quand tu l’arrêtes, ou après six mois sans ouvrir l’app.</p>
           ${lui ? `<p>${enTitre(cetAppareil())} garde encore ${esc(enumerer(siennes))}. Tu peux y reprendre ta place.</p>` : '<p>Ta clé, elle, revient. Rejoins ta classe avec son code : elle te reconnaît, et tu y entres dès qu’un responsable ouvre l’app.</p>'}
           ${efface}
         </div>
         <div id="refus"></div>
       </main>
       <footer class="bas"><div class="gestes">${RETOUR}<button class="touche" data-geste="reprendre">${ic('key', 'ic-24')}<span>${lui ? 'Reprendre ma place' : 'Rejoindre ma classe'}</span></button></div><p class="faits"><span>Rien n’a encore changé</span></p></footer>`,
      {
        retour: taper,
        reprendre: () =>
          partir(
            { phrase: phrase.texte(), cles: lui ? lire<string>('cles')! : phrase.appareil().secrets(), classes: [], place: nouvellePlace(Date.now()), morceaux: {}, ...avecSesAppareils(relies), ...(lui ? { chezLui: true } : {}) },
            // Sur un appareil vide, il n'y a rien à annuler.
            lui || efface ? ANNULER_MS : 0,
          ),
      },
    );
  };

  taper();
}
