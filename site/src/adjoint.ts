// L'adjoint invité ouvre son lien à lui, demande au chef, et attend son accord.

import { type Navigation, type Suivi, ouvrirLesClasses, titreDesClasses } from './classes';
import { type ContexteEntier, avisDuNavigateur, faits, nomDe } from './contexte';
import { type Erreurs, type Trouvee, champDuNom, chercherLaClasse, nomTape } from './entree';
import { classes, ecrire, garderClasse, oublierClasse } from './etat';
import { type Lettre, distribuer, envoyer, quiAttend, recevoir } from './lettres';
import { fusionner, ouvrirLaLettre } from './partage';
import { nomCorrige } from './responsables';
import { afficher, esc, heure, ic } from './vue';

/// L'invitation d'un adjoint mène ici : la classe s'affiche, et le rôle proposé.
export function rejoindreCommeAdjoint(ctx: ContexteEntier, lien: Invitation): Promise<void> {
  return chercherLaClasse(ctx, lien.code, lien.chef, (trouvee) => demanderAuChef(ctx, lien, trouvee));
}

interface Invitation {
  code: string;
  chef: string;
  jeton: string;
  role: 'formateur' | 'centre';
}

// La demande d'un adjoint part au seul chef, avec le jeton de l'invitation : sans lui, le chef ne
// la voit pas. Elle est signée comme celle d'un apprenant, par l'appareil de celui qui demande.
function demanderAuChef(ctx: ContexteEntier, lien: Invitation, trouvee: Trouvee, prenom = '', nom = '', erreurs: Erreurs = {}): void {
  const { porte, noms } = trouvee;
  const chef = porte.responsables[0];
  const nomDuChef = nomDe(nomCorrige(ctx, lien.code, noms, chef));
  afficher(
    'tel',
    `Rejoindre · ${porte.nom}`,
    `<header class="barre"><h1 class="barre-titre">Rejoindre</h1></header>
     <main class="page">
       <section><h2 class="tres-gros" tabindex="-1">${esc(porte.nom)}</h2><p class="mono">${esc(porte.centre)} · ${esc(nomDuChef)}, ${esc(chef.role)}</p></section>
       ${avisDuNavigateur()}
       <div class="liste"><div class="rangee">${ic('users', 'ic-24')}<div><b>${esc(nomDuChef)} t’invite comme adjoint</b><span class="mono">${lien.role} · publier, faire l’appel, voir le suivi</span></div></div></div>
       <div class="bloc">${champDuNom(erreurs, 'prenom', 'Prénom', prenom, 'given-name')}</div>
       <div class="bloc">${champDuNom(erreurs, 'nom', 'Nom', nom, 'family-name')}</div>
       <p class="mono">Ta demande part au chef. Une fois acceptée, la classe verra ton prénom et ton nom.</p>
     </main>
     <footer class="bas"><div class="gestes"><button class="touche" data-geste="demander">${ic('users', 'ic-24')}<span>Rejoindre</span></button></div></footer>`,
    {
      demander: () => {
        const { prenom: p, nom: n, erreurs } = nomTape();
        if (erreurs) return demanderAuChef(ctx, lien, trouvee, p, n, erreurs);
        const demande = ctx.moi.demander_entree(lien.code, p, n, Date.now());
        envoyer(ctx.coeur, ctx.relais, chef.boite, { v: 1, t: 'adjoint', code: lien.code, demande, jeton: lien.jeton });
        ecrire('moi', { prenom: p, nom: n });
        garderClasse({ code: lien.code, role: 'adjoint', porte: porte.texte, demande, noms });
        ouvrirLesClasses(ctx, lien.code);
      },
    },
  );
}

/// L'adjoint attend l'accord du chef. La classe s'ouvre ici dès qu'il accepte : sa lettre porte la
/// porte qui compte l'adjoint, et l'état de la classe.
export function attenteDAdjoint(ctx: ContexteEntier, code: string, nav: Navigation): Suivi {
  const { coeur, relais, moi } = ctx;
  const classe = classes().find((c) => c.code === code)!;
  const porte = coeur.lire_porte(classe.code, classe.porte);
  const demande = coeur.lire_demande(classe.code, classe.demande!);
  let arrete = false;
  const rendre = () => {
    if (arrete || !nav.affichee()) return;
    afficher(
      'tel',
      porte.nom,
      `<header class="barre pas-maintenant"><h1 class="barre-titre">${esc(porte.nom)}</h1><span class="mono">${esc(porte.centre)}</span>${nav.plusieurs() ? `<button class="btn" data-geste="${nav.versLesClasses()}">${titreDesClasses()}</button>` : ''}</header>
       <main class="page">
         <section class="reponse">${ic('clock', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1">Demande envoyée</h2><p class="mono">${heure(demande.quand)} · ${esc(nomDe(nomCorrige(ctx, classe.code, classe.noms, porte.responsables[0])))} va l’accepter</p></div></section>
         <div class="liste"><div class="rangee"><div><b>${esc(nomDe(demande))}</b><span class="mono">adjoint · le nom que verra la classe</span></div></div></div>
         <p class="mono">Tu n’as rien à faire. La classe s’ouvre ici dès que c’est accepté.</p>
         <div class="note-gestes"><button class="btn" data-geste="pasMaClasse">Ce n’est pas ma classe</button></div>
       </main>
       <footer class="bas">${faits(relais, `Demande partie · ${heure(demande.quand)}`)}</footer>`,
      {
        pasMaClasse: () => {
          oublierClasse(classe.code);
          nav.relancer();
        },
        mesCours: nav.mesCours,
        retour: nav.mesCours,
      },
    );
  };
  // La classe écrit à un nouvel adjoint dès qu'elle le connaît, parfois avant que lui le sache. Ces
  // lettres attendent qu'elle s'ouvre ici.
  const laBoite = quiAttend<Lettre>((l) => {
    if (!('code' in l) || l.code !== classe.code) return true;
    const fusion = l.t === 'responsables' && fusionner(ctx, classe, ouvrirLaLettre(ctx, classe, l));
    if (!fusion) return false;
    const neuve = coeur.lire_porte(classe.code, fusion.classe.porte);
    if (!neuve.responsables.some((r) => r.cle === moi.cle())) return false;
    garderClasse({ ...fusion.classe, demande: undefined, venuLe: neuve.quand });
    nav.relancer();
    distribuer(laBoite.enAttente());
    return true;
  });
  const finDeLEcoute = recevoir(coeur, relais, moi, laBoite.lire);
  return {
    code,
    porte: () => porte,
    rendre,
    revenir: () => {},
    aLEntree: () => true,
    moment: () => ({ urgence: 0, attente: true }),
    actualiser: rendre,
    arreter: () => {
      arrete = true;
      finDeLEcoute();
    },
  };
}
