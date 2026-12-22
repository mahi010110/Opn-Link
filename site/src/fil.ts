// Le fil de la classe, chez les responsables : les annonces en vigueur, avec leurs gestes, puis la
// sienne à écrire. Une annonce part à toute la classe : trente secondes pour annuler (règle 6), puis
// elle part, signée.

import { type AnnonceDeLaClasse, enVigueur, garderLaVersion, lireAnnonce, noteHtml, relireLesAnnonces, tropLong } from './annonces';
import type { CoeurEntier } from './coeur';
import { type ContexteEntier, faits } from './contexte';
import { arrivee } from './creneaux';
import type { ClasseGardee } from './etat';
import { publierSurLeFil } from './publier';
import { aQuelMoment, esc, heure, ic, jour, ligneDErreur } from './vue';

const ANNULER_MS = 30_000;
// Les relais gardent une annonce trente jours : passé trois semaines, chaque responsable la
// republie, pour qu'un apprenant qui arrive plus tard la reçoive encore.
const TROIS_SEMAINES_MS = 21 * 86_400_000;

export interface PourLeFil {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  /// Garde la classe sur cet appareil.
  noter: (c: ClasseGardee) => void;
  /// Le nom d'un responsable et son rôle, tels que la classe les voit.
  auteur: (cle: string) => { nom: string; role: string };
  redessiner: () => void;
}

export function leFilDeLaClasse(o: PourLeFil) {
  const { coeur, relais, moi } = o.ctx;
  const responsables = () => o.porte().responsables.map((r) => r.cle);
  let annonces = relireLesAnnonces(coeur, o.classe().fil, o.classe().annoncesDeLaClasse, responsables());
  // L'annonce qu'on écrit, et celle qu'elle remplace.
  let brouillon = '';
  let modifie: string | undefined;
  let erreur: string | undefined;

  const une = (id?: string) => annonces.find((a) => a.id === id);
  const garder = (liste: AnnonceDeLaClasse[], avec: Partial<ClasseGardee> = {}) => {
    annonces = liste;
    o.noter({ ...o.classe(), ...avec, annoncesDeLaClasse: annonces.map((a) => a.signee) });
  };
  const ecrire = (texte = '', id?: string) => {
    [brouillon, modifie, erreur] = [texte, id, undefined];
    o.redessiner();
  };
  const refuser = (raison: string) => {
    erreur = raison;
    o.redessiner();
  };
  const preparer = (attente: Omit<NonNullable<ClasseGardee['annonceEnAttente']>, 'part'>) =>
    o.noter({ ...o.classe(), annonceEnAttente: { ...attente, part: Date.now() + ANNULER_MS } });

  // Une nouvelle version ou un retrait date d'après la version qu'il remplace, même si l'horloge de
  // cet appareil retarde sur celle d'un autre responsable.
  const envoyerALHeure = () => {
    const { fil, annonceEnAttente: attente } = o.classe();
    if (!attente || Date.now() < attente.part || !fil) return;
    const quand = Math.max(Date.now(), (une(attente.id)?.quand ?? 0) + 1);
    const creee = attente.creee ?? quand;
    const signee =
      attente.texte === undefined
        ? moi.retirer_annonce(fil, attente.id, attente.auteur, creee, quand)
        : moi.publier_annonce(fil, attente.id, creee, attente.texte, quand, arrivee(o.porte(), quand));
    const a = lireAnnonce(coeur, fil, signee, responsables())!;
    publierSurLeFil(coeur, relais, fil, signee, a.arrivee);
    garder(garderLaVersion(annonces, a) ?? annonces, { annonceEnAttente: undefined });
  };

  const gestes = {
    publier: () => {
      if (o.classe().annonceEnAttente) return;
      const texte = brouillon.trim();
      if (!texte) return refuser('Écris ton annonce.');
      // Le cœur refuserait de la signer au bout des trente secondes : on le dit tout de suite.
      if (tropLong(texte)) return refuser('Cette annonce est trop longue : coupe-la en deux.');
      preparer({ id: modifie ?? coeur.nouvel_identifiant(), auteur: moi.cle(), creee: une(modifie)?.creee, texte });
      ecrire();
    },
    modifier: (c: HTMLElement) => {
      const a = une(c.dataset.annonce);
      if (!a || a.auteur !== moi.cle()) return;
      ecrire(a.texte, a.id);
      document.querySelector<HTMLTextAreaElement>('#annonce')?.focus();
    },
    retirer: (c: HTMLElement) => {
      const a = une(c.dataset.annonce);
      if (!a || o.classe().annonceEnAttente) return;
      preparer({ id: a.id, auteur: a.auteur, creee: a.creee });
      o.redessiner();
    },
    // Annuler rend le texte : on corrige, puis on publie de nouveau.
    annulerAnnonce: () => {
      const attente = o.classe().annonceEnAttente;
      o.noter({ ...o.classe(), annonceEnAttente: undefined });
      if (attente?.texte === undefined) return o.redessiner();
      ecrire(attente.texte, une(attente.id)?.id);
    },
  };

  const note = (a: AnnonceDeLaClasse): string => {
    const { nom, role } = o.auteur(a.auteur);
    const modifier = `<button class="btn" data-geste="modifier" data-annonce="${esc(a.id)}">${ic('pencil')}Modifier</button>`;
    const retirer = `<button class="btn" data-geste="retirer" data-annonce="${esc(a.id)}">${ic('trash')}Retirer</button>`;
    return noteHtml(a, nom, role, o.classe().annonceEnAttente ? '' : `${a.auteur === moi.cle() ? modifier : ''}${retirer}`);
  };
  const laMienne = (): string => {
    const attente = o.classe().annonceEnAttente;
    if (attente) {
      return `<div class="liste"><div class="rangee"><div><b>${attente.texte === undefined ? 'L’annonce sera retirée' : 'Ton annonce'}</b><span class="mono">part à la classe dans ${Math.max(1, Math.ceil((attente.part - Date.now()) / 1000))}\u00a0s</span></div><button class="btn" data-geste="annulerAnnonce">${ic('undo')}Annuler</button></div></div>`;
    }
    return `<div class="bloc"><label class="champ-nom" for="annonce">${modifie ? 'Ton annonce, à modifier' : 'Ton annonce à la classe'}</label>
      <textarea id="annonce" class="champ${erreur ? ' faux' : ''}" rows="3"${erreur ? ' aria-describedby="erreur-annonce"' : ''}>${esc(brouillon)}</textarea>
      ${erreur ? ligneDErreur(erreur, 'erreur-annonce') : ''}</div>`;
  };

  return {
    une,
    recevoir: (texte: string): boolean => {
      const a = lireAnnonce(coeur, o.classe().fil!, texte, responsables());
      if (!a) return false;
      const ajour = garderLaVersion(annonces, a);
      if (!ajour) return true;
      garder(ajour);
      o.redessiner();
      return true;
    },
    /// Une fois par jour : ce que les relais vont effacer repart.
    entretenir: () => {
      const { fil } = o.classe();
      const anciennes = enVigueur(annonces).filter((a) => Date.now() - a.quand > TROIS_SEMAINES_MS);
      if (fil) for (const a of anciennes) publierSurLeFil(coeur, relais, fil, a.signee, a.arrivee);
    },
    envoyerALHeure,
    gestes,
    /// L'écran s'ouvre : une modification qu'on a quittée ne reste pas, un brouillon si.
    ouvrir: () => {
      if (modifie) [brouillon, modifie] = ['', undefined];
      erreur = undefined;
    },
    /// Une annonce écrite en dehors des heures de la classe arrive à l'ouverture suivante : la touche
    /// le dit.
    ecran: (): { contenu: string; touche: string; bas: string } => {
      const maintenant = Date.now();
      const arrive = arrivee(o.porte(), maintenant);
      const horsDesHeures = arrive > maintenant;
      const quand = horsDesHeures ? `<small>arrivera ${aQuelMoment(arrive, maintenant)}</small>` : '';
      return {
        contenu: `${enVigueur(annonces).map(note).join('') || '<p class="mono">Pas encore d’annonce.</p>'}<div style="flex: 1"></div>${laMienne()}`,
        touche: o.classe().annonceEnAttente ? '' : `<button class="touche" data-geste="publier">${ic('megaphone', 'ic-24')}<span>${modifie ? 'Modifier' : 'Publier'}${quand}</span></button>`,
        bas: horsDesHeures && !relais.attend ? `<p class="faits"><span>${jour(maintenant)}, ${heure(maintenant)} · rouvre ${aQuelMoment(arrive, maintenant)}</span></p>` : faits(relais),
      };
    },
    /// Ce qui se tape reste, même si l'écran se redessine.
    suivreLaSaisie: () => {
      const champ = document.querySelector<HTMLTextAreaElement>('#annonce');
      if (champ) champ.oninput = () => ([brouillon, erreur] = [champ.value, undefined]);
    },
  };
}
