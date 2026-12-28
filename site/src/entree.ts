// Sans classe : viser le QR de la sienne, ou taper son code, puis demander à entrer. Un formateur ou
// le centre crée la sienne.

import { couper, poser, viser } from './camera';
import { ouvrirLesClasses } from './classes';
import { type Contexte, avisDuNavigateur, nomDe } from './contexte';
import { classes, garderClasse, secours } from './etat';
import { chercherPorte, codeNormal, envoyer, lireLien, lireLienDAdjoint, lireLienDAppareil } from './lettres';
import { ligneDuSecours, oublierLeLien, ouvrirLeLien } from './pages';
import type { Relais } from './relais';
import { nomCorrige, nomsAJour, nomsDesResponsables } from './responsables';
import { codeDe, phrase, propre } from './textes';
import { afficher, champDeTexte, codeAffiche, esc, ic, ligneDErreur } from './vue';

type Porte = ReturnType<Contexte['coeur']['choisir_porte']>;
// La porte trouvée, et les noms corrigés de ses responsables, qui voyagent avec elle.
export type Trouvee = { porte: Porte; noms: string[] };

async function trouver(ctx: Contexte, tape: string, chef?: string): Promise<Trouvee> {
  const code = codeNormal(tape);
  const { porte, textes } = await chercherPorte(ctx.coeur, ctx.relais, code, chef);
  return { porte, noms: nomsAJour(ctx, code, nomsDesResponsables(ctx, code, porte.texte, textes)) };
}

export function sansClasse(ctx: Contexte): void {
  ctx.relais.changement = () => {};
  afficher(
    'tel',
    'Opn-Link',
    `<header class="barre"><h1 class="barre-titre">Opn-Link</h1></header>
     <main class="page">
       <section><h2 class="tres-gros" tabindex="-1">Rejoins ta classe</h2><p class="mono">Le formateur montre le QR de la classe à la salle.</p></section>
       ${avisDuNavigateur()}
       <div class="liste">
         ${ligneDuCode}
         ${secours().sansCopie ? '' : ligneDuSecours}
         <button class="rangee" data-geste="creer">${ic('plus', 'ic-20')}<div><b>Créer une classe</b><span class="mono">pour un formateur ou le centre</span></div>${ic('chevron-right')}</button>
       </div>
     </main>
     <footer class="bas"><div class="gestes"><button class="touche" data-geste="viser">${ic('qr-code', 'ic-24')}<span>Viser le QR de ma classe</span></button></div></footer>`,
    { code: () => taperLeCode(ctx), secours: () => ouvrirLeLien('#secours'), creer: () => ouvrirLeLien('#creer'), viser: () => viserLeQr(ctx) },
  );
}

const ligneDuCode = `<button class="rangee" data-geste="code">${ic('pencil', 'ic-20')}<div><b>Taper un code</b><span class="mono">celui de ta classe, ou d’un autre appareil</span></div>${ic('chevron-right')}</button>`;

// Le QR de la classe est un lien, comme celui qui invite un adjoint, et celui d'un autre appareil à soi.
function viserLeQr(ctx: Contexte): void {
  let [ici, sansCamera, autreQr] = [true, false, false];
  const quitter = (suite: () => void) => () => {
    ici = false;
    couper();
    suite();
  };
  const ecran = () => {
    afficher(
      'tel',
      'QR',
      `<header class="barre"><h1 class="barre-titre" tabindex="-1">QR</h1></header>
       <main class="page">
         <div class="viseur" role="img" aria-label="La caméra">
           <i class="viseur-coin hg"></i><i class="viseur-coin hd"></i><i class="viseur-coin bg"></i><i class="viseur-coin bd"></i>
           <p class="viseur-mot">${sansCamera ? 'La caméra ne s’ouvre pas' : 'Vise le QR de la classe'}</p>
         </div>
         ${autreQr ? ligneDErreur('Ce QR n’est ni celui d’une classe, ni celui d’un appareil.') : ''}
         ${sansCamera ? `<div class="liste">${ligneDuCode}</div>` : ''}
       </main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div></footer>`,
      { code: quitter(() => taperLeCode(ctx)), retour: quitter(() => sansClasse(ctx)) },
    );
    poser();
  };
  ecran();
  viser(ctx.coeur, (lu) => {
    const ancre = lu.match(/#.*/)?.[0] ?? '';
    if (lireLien(ancre) || lireLienDAdjoint(ancre) || lireLienDAppareil(ancre)) return quitter(() => ouvrirLeLien(ancre))();
    autreQr = true;
    ecran();
  }).then((ouverte) => {
    if (ouverte || !ici) return;
    sansCamera = true;
    ecran();
  });
}

// Sans réseau, la recherche reprend d'elle-même dès qu'un relais répond.
export function auRetourDuReseau(relais: Relais, reprendre: () => void): void {
  relais.changement = () => {
    if (!relais.ouvert) return;
    relais.changement = () => {};
    reprendre();
  };
}

function taperLeCode(ctx: Contexte, texte = '', erreur?: string): void {
  let cherche = false;
  const attente = erreur === 'sans-reseau';
  if (attente) erreur = undefined;
  afficher(
    'tel',
    'Code',
    `<header class="barre"><h1 class="barre-titre">Code</h1></header>
     <main class="page"><div class="bloc">
       <label class="champ-nom" for="code">Le code de ta classe, ou d’un autre appareil</label>
       <input id="code" class="champ code${erreur ? ' faux' : ''}" value="${esc(texte)}" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"${erreur ? ' aria-describedby="erreur"' : ''}>
       ${erreur ? `<p class="erreur" id="erreur" role="alert">${ic('info-box')}<span>${esc(phrase(erreur))}</span></p>` : `<p class="mono" id="etat" role="status">${attente ? esc(phrase('sans-reseau')) : ''}</p>`}
     </div></main>
     <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button></div></footer>`,
    { retour: () => sansClasse(ctx) },
  );
  const champ = document.querySelector<HTMLInputElement>('#code')!;
  champ.focus();
  champ.setSelectionRange(champ.value.length, champ.value.length);
  const chercher = async () => {
    const valeur = champ.value;
    if (cherche || valeur.replace(/[\s-]/g, '').length < 15) return;
    cherche = true;
    const etat = document.querySelector('#etat');
    if (etat) etat.textContent = 'Je cherche la classe…';
    try {
      rejoindre(ctx, codeNormal(valeur), await trouver(ctx, valeur));
    } catch (e) {
      if (codeDe(e) === 'code-d-appareil') return ouvrirLeLien(`#l=${codeNormal(valeur)}`);
      taperLeCode(ctx, valeur, codeDe(e));
    }
  };
  champ.oninput = chercher;
  if (attente) auRetourDuReseau(ctx.relais, chercher);
}

/// Le lien du QR mène ici : la classe s'affiche tout de suite, sans rien taper.
export function rejoindreParLien(ctx: Contexte, code: string, chef: string): Promise<void> {
  return chercherLaClasse(ctx, code, chef, (trouvee) => rejoindre(ctx, code, trouvee));
}

/// Cherche la classe d'un lien, et passe à la suite une fois trouvée. Sans réseau, elle attend.
export async function chercherLaClasse(ctx: Contexte, code: string, chef: string, suite: (trouvee: Trouvee) => void): Promise<void> {
  oublierLeLien();
  // Le focus va au titre de la barre, puis à la réponse quand il y en a une.
  const ecran = (corps: string, titre = '') => afficher('tel', 'Rejoindre', `<header class="barre"><h1 class="barre-titre"${titre}>Rejoindre</h1></header><main class="page">${corps}</main>`, {});
  const chercher = async () => {
    try {
      suite(await trouver(ctx, code, chef));
    } catch (e) {
      if (codeDe(e) !== 'sans-reseau') return taperLeCode(ctx, codeAffiche(code), codeDe(e));
      ecran(
        `<section class="reponse">${ic('reload', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Pas de réseau</h2><p class="mono">Je cherche la classe dès qu’il revient</p></div></section>`,
      );
      auRetourDuReseau(ctx.relais, chercher);
    }
  };
  ecran('<p class="mono" role="status">Je cherche la classe…</p>', ' tabindex="-1"');
  await chercher();
}

export type Erreurs = { prenom?: string; nom?: string };

export const champDuNom = (erreurs: Erreurs, id: 'prenom' | 'nom', libelle: string, valeur: string, autocomplete: string) =>
  champDeTexte(id, libelle, valeur, ` autocomplete="${autocomplete}" autocapitalize="words"`, erreurs[id]);

/// Le prénom et le nom tapés, ou les erreurs à montrer sous les champs.
export function nomTape(): { prenom: string; nom: string; erreurs?: Erreurs } {
  const [prenom, nom] = ['#prenom', '#nom'].map((id) => propre(document.querySelector<HTMLInputElement>(id)!.value));
  if (prenom && nom) return { prenom, nom };
  return { prenom, nom, erreurs: { prenom: prenom ? undefined : 'Écris ton prénom.', nom: nom ? undefined : 'Écris ton nom.' } };
}

function rejoindre(ctx: Contexte, code: string, trouvee: Trouvee, prenom = '', nom = '', erreurs: Erreurs = {}): void {
  const { porte, noms } = trouvee;
  const chef = porte.responsables[0];
  const nomDuChef = nomDe(nomCorrige(ctx, code, noms, chef));
  const champ = (id: 'prenom' | 'nom', libelle: string, valeur: string, autocomplete: string) => champDuNom(erreurs, id, libelle, valeur, autocomplete);
  afficher(
    'tel',
    `Rejoindre · ${porte.nom}`,
    `<header class="barre"><h1 class="barre-titre">Rejoindre</h1></header>
     <main class="page">
       <section><h2 class="tres-gros" tabindex="-1">${esc(porte.nom)}</h2><p class="mono">${esc(porte.centre)} · ${esc(nomDuChef)}, ${esc(chef.role)}</p></section>
       ${avisDuNavigateur()}
       <div class="bloc">${champ('prenom', 'Prénom', prenom, 'given-name')}</div>
       <div class="bloc">${champ('nom', 'Nom', nom, 'family-name')}</div>
       <p class="mono">Les responsables de la classe verront ton prénom et ton nom.</p>
       ${classes().length || secours().sansCopie ? '' : `<section class="bloc"><p class="etiquette">Tu y étais déjà ?</p><div class="liste">${ligneDuSecours}</div></section>`}
     </main>
     <footer class="bas"><div class="gestes"><button class="touche" data-geste="rejoindre">${ic('users', 'ic-24')}<span>Rejoindre</span></button></div></footer>`,
    {
      secours: () => ouvrirLeLien('#secours'),
      rejoindre: () => {
        const { prenom: p, nom: n, erreurs } = nomTape();
        if (erreurs) return rejoindre(ctx, code, trouvee, p, n, erreurs);
        const demande = ctx.moi.demander_entree(code, p, n, Date.now());
        // Sa clé est celle d'avant : si la classe la connaît, elle rend sa place sans rien demander.
        const reprise = secours().sansCopie;
        for (const r of porte.responsables) envoyer(ctx.coeur, ctx.relais, r.boite, { v: 1, t: 'entree', code, demande, reprise });
        garderClasse({ code, role: 'apprenant', porte: porte.texte, demande, noms });
        ouvrirLesClasses(ctx, code);
      },
    },
  );
}
