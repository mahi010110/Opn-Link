// Créer une classe, depuis le premier écran, par le lien « #creer », ou depuis « Mes cours ».

import { ouvrirLesClasses } from './classes';
import { type ContexteEntier, avisDuNavigateur } from './contexte';
import { type ClasseGardee, type Moi, ecrire, garderClasse, lire } from './etat';
import { aTaper, champsDesHoraires, lireLesHoraires } from './horaires';
import { codeNormal, envoyer } from './lettres';
import { oublierLeLien } from './pages';
import { publierPorte } from './publier';
import { propre } from './textes';
import { afficher, champDeTexte, ic } from './vue';

type Role = 'formateur' | 'centre';

interface Saisie {
  prenom: string;
  nom: string;
  role: Role;
  classe: string;
  centre: string;
  matin: [string, string];
  apresMidi: [string, string];
}

type Erreurs = Partial<Record<'prenom' | 'nom' | 'classe' | 'centre' | 'horaires', string>> & { heuresFausses?: string[] };

/// `role` : ce qui est coché d'avance, « du centre » quand cet appareil en a déjà le bureau.
export function creer(ctx: ContexteEntier, retour: () => void, role: Role = 'formateur', saisie?: Saisie, erreurs: Erreurs = {}): void {
  const moi = lire<Moi>('moi');
  const s: Saisie = saisie ?? { prenom: moi?.prenom ?? '', nom: moi?.nom ?? '', role, classe: '', centre: '', matin: aTaper('9:00-12:30'), apresMidi: aTaper('13:30-17:00') };
  const champ = (id: 'prenom' | 'nom' | 'classe' | 'centre', libelle: string, valeur: string, extra = '') =>
    `<div class="bloc">${champDeTexte(id, libelle, valeur, extra, erreurs[id])}</div>`;
  const suis = (r: Role, libelle: string) => `<label><input type="radio" name="role" value="${r}"${s.role === r ? ' checked' : ''}><span class="rond"></span>${libelle}</label>`;
  afficher(
    'tel',
    'Créer une classe',
    `<header class="barre"><h1 class="barre-titre" tabindex="-1">Créer une classe</h1></header>
     <main class="page">
       ${avisDuNavigateur()}
       ${moi ? '' : `${champ('prenom', 'Ton prénom', s.prenom, ' autocomplete="given-name" autocapitalize="words"')}${champ('nom', 'Ton nom', s.nom, ' autocomplete="family-name" autocapitalize="words"')}`}
       ${champ('classe', 'Nom de la classe', s.classe)}
       ${champ('centre', 'Nom du centre', s.centre)}
       ${champsDesHoraires({ matin: s.matin, apresMidi: s.apresMidi }, erreurs.horaires, erreurs.heuresFausses)}
       <section class="bloc"><p class="etiquette">Tu es</p><div class="choix" role="radiogroup" aria-label="Tu es">${suis('formateur', 'Formateur')}${suis('centre', 'Du centre')}</div></section>
       <p class="mono">Tu seras le chef de la classe.</p>
     </main>
     <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button><button class="touche" data-geste="creer">${ic('plus', 'ic-24')}<span>Créer la classe</span></button></div></footer>`,
    {
      retour,
      creer: () => {
        const valeur = (id: string) => propre(document.querySelector<HTMLInputElement>(`#${id}`)?.value ?? '');
        const horaires = lireLesHoraires();
        const lue: Saisie = {
          prenom: moi?.prenom ?? valeur('prenom'),
          nom: moi?.nom ?? valeur('nom'),
          role: document.querySelector<HTMLInputElement>('input[name="role"]:checked')!.value as Role,
          classe: valeur('classe'),
          centre: valeur('centre'),
          matin: horaires.saisis.matin,
          apresMidi: horaires.saisis.apresMidi,
        };
        const manque: Erreurs = {};
        if (!lue.prenom) manque.prenom = 'Écris ton prénom.';
        if (!lue.nom) manque.nom = 'Écris ton nom.';
        if (!lue.classe) manque.classe = 'Écris le nom de la classe.';
        if (!lue.centre) manque.centre = 'Écris le nom du centre.';
        if (horaires.erreur) Object.assign(manque, { horaires: horaires.erreur, heuresFausses: horaires.heuresFausses });
        else [lue.matin, lue.apresMidi] = [horaires.lus!.matin, horaires.lus!.apresMidi];
        if (Object.keys(manque).length) return creer(ctx, retour, role, lue, manque);

        const { coeur, relais } = ctx;
        const code = codeNormal(coeur.nouveau_code_de_classe());
        const chef = [lue.prenom, lue.nom, lue.role, ctx.moi.cle(), ctx.moi.boite()].join('\t');
        const porte = coeur.signer_porte(code, lue.classe, lue.centre, lue.matin.join('-'), lue.apresMidi.join('-'), [], chef, ctx.moi, Date.now());
        const classe: ClasseGardee = { code, role: 'chef', porte, fil: coeur.nouveau_secret_du_fil(), membres: [], demandes: [], dehors: [], portePubliee: Date.now() };
        ecrire('moi', { prenom: lue.prenom, nom: lue.nom });
        garderClasse(classe);
        publierPorte(coeur, relais, code, porte);
        envoyer(coeur, relais, ctx.moi.boite(), { v: 1, t: 'classe', classe });
        oublierLeLien();
        ouvrirLesClasses(ctx, code);
      },
    },
  );
}
