// Le fil de la classe, chez les responsables : les annonces en vigueur, avec leurs gestes, puis la
// sienne à écrire, et le fichier qu'on y joint. Une annonce part à toute la classe : trente secondes
// pour annuler (règle 6), puis elle part, signée.

import { type AnnonceDeLaClasse, enVigueur, garderLaVersion, lireAnnonce, noteHtml, relireLesAnnonces, tropLong } from './annonces';
import type { CoeurEntier } from './coeur';
import { fichiersConfies } from './confier';
import { type ContexteEntier, faits } from './contexte';
import { arrivee } from './creneaux';
import { garderDeQuoiLire, iconeDe, sorteEtPoids } from './documents';
import type { SurLeFil } from './entretien';
import type { ClasseGardee } from './etat';
import { garderLeFichier, lireLeFichier } from './fichiers';
import { choisir, preparer as preparerLeFichier } from './joindre';
import { type Page, charger } from './pages';
import { publierSurLeFil } from './publier';
import { codeDe } from './textes';
import { aQuelMoment, esc, heure, ic, jour, ligneDErreur, poids } from './vue';

const ANNULER_MS = 30_000;

export interface PourLeFil {
  ctx: ContexteEntier;
  classe: () => ClasseGardee;
  porte: () => ReturnType<CoeurEntier['lire_porte']>;
  /// Garde la classe sur cet appareil.
  noter: (c: ClasseGardee) => void;
  /// Les annonces ont changé : les fichiers à attendre, et ceux qui ne servent plus.
  aChange: () => void;
  /// Le nom d'un responsable et son rôle, tels que la classe les voit.
  auteur: (cle: string) => { nom: string; role: string };
  vers: (page: Page) => void;
  fil: () => void;
  redessiner: () => void;
}

/// Le fichier joint à l'annonce qu'on écrit.
interface Piece {
  nom: string;
  sorte: string;
  taille: number;
  /// Son texte, une fois prêt.
  texte?: string;
  /// Ses octets, tant que l'appareil ne les garde pas.
  octets?: Uint8Array;
  refus?: string;
}

const refusDe = (code: string): string =>
  code === 'fichier-trop-lourd'
    ? 'Trop lourd pour partir d’ici : 1 Mo au plus. Range-le où le centre range ses fichiers, et colle son lien dans ton annonce.'
    : 'Ce fichier ne s’ouvre pas dans l’app. Joins une photo ou un PDF, ou colle un lien dans ton annonce.';

export function leFilDeLaClasse(o: PourLeFil) {
  const { coeur, relais, moi } = o.ctx;
  const responsables = () => o.porte().responsables.map((r) => r.cle);
  let annonces = relireLesAnnonces(coeur, o.classe().fil, o.classe().annoncesDeLaClasse, responsables());
  // L'annonce qu'on écrit, son fichier, et celle qu'elle remplace.
  let brouillon = '';
  let piece: Piece | undefined;
  let modifie: string | undefined;
  let erreur: string | undefined;

  const une = (id?: string) => annonces.find((a) => a.id === id);
  const partis = () => o.classe().jointsPartis ?? {};
  const garder = (liste: AnnonceDeLaClasse[], avec: Partial<ClasseGardee> = {}) => {
    annonces = liste;
    const cites = annonces.map((a) => a.joint?.etiquette);
    const jointsPartis = Object.fromEntries(Object.entries(partis()).filter(([etiquette]) => cites.includes(etiquette)));
    o.noter({ ...o.classe(), ...avec, jointsPartis, annoncesDeLaClasse: annonces.map((a) => a.signee) });
    if (enVigueur(annonces).some((a) => a.joint?.sorte === 'application/pdf')) garderDeQuoiLire();
    o.aChange();
  };
  const ecrire = (texte = '', id?: string, joint?: Piece) => {
    [brouillon, modifie, piece, erreur] = [texte, id, joint, undefined];
    o.redessiner();
  };
  const refuser = (raison: string) => {
    erreur = raison;
    o.redessiner();
  };
  const preparer = (attente: Omit<NonNullable<ClasseGardee['annonceEnAttente']>, 'part'>) =>
    o.noter({ ...o.classe(), annonceEnAttente: { ...attente, part: Date.now() + ANNULER_MS } });

  const confies = fichiersConfies(coeur, relais, (fichier, quand) =>
    o.noter({ ...o.classe(), jointsPartis: { ...partis(), [coeur.lire_fichier(fichier).etiquette]: quand } }),
  );
  const confierLesFichiers = () => {
    for (const { joint, auteur, arrivee } of enVigueur(annonces)) if (joint && auteur === moi.cle() && !partis()[joint.etiquette]) void confies.confier(joint.texte, arrivee);
  };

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
        : moi.publier_annonce(fil, attente.id, creee, attente.texte, quand, arrivee(o.porte(), quand), attente.joint);
    const a = lireAnnonce(coeur, fil, signee, responsables())!;
    publierSurLeFil(coeur, relais, fil, signee, a.arrivee);
    garder(garderLaVersion(annonces, a) ?? annonces, { annonceEnAttente: undefined });
    confierLesFichiers();
  };

  const joindre = async (fichier: File) => {
    const ici: Piece = { nom: fichier.name, sorte: fichier.type, taille: fichier.size };
    piece = ici;
    o.redessiner();
    try {
      const { nom, sorte, octets } = await preparerLeFichier(fichier);
      Object.assign(ici, { nom, sorte, octets, taille: octets.length, texte: coeur.nouveau_fichier(nom, sorte, octets) });
    } catch (e) {
      ici.refus = refusDe(codeDe(e));
    }
    if (piece === ici) o.redessiner();
  };

  const gestes = {
    joindre: () => choisir(joindre),
    enlever: () => {
      piece = undefined;
      o.redessiner();
    },
    publier: async () => {
      if (o.classe().annonceEnAttente || (piece && !piece.texte)) return;
      const texte = brouillon.trim();
      if (!texte) return refuser('Écris ton annonce.');
      // Le cœur refuserait de la signer au bout des trente secondes : on le dit tout de suite.
      if (tropLong(texte)) return refuser('Cette annonce est trop longue : coupe-la en deux.');
      const attente = { id: modifie ?? coeur.nouvel_identifiant(), auteur: moi.cle(), creee: une(modifie)?.creee, texte, joint: piece?.texte };
      if (piece?.octets) await garderLeFichier(coeur.lire_fichier(piece.texte!).empreinte, piece.octets);
      if (o.classe().annonceEnAttente) return; // Un deuxième toucher, pendant ce temps.
      preparer(attente);
      ecrire();
    },
    modifier: (c: HTMLElement) => {
      const a = une(c.dataset.annonce);
      if (!a || a.auteur !== moi.cle()) return;
      ecrire(a.texte, a.id, a.joint && { ...a.joint });
      document.querySelector<HTMLTextAreaElement>('#annonce')?.focus();
    },
    retirer: (c: HTMLElement) => {
      const a = une(c.dataset.annonce);
      if (!a || o.classe().annonceEnAttente) return;
      preparer({ id: a.id, auteur: a.auteur, creee: a.creee });
      o.redessiner();
    },
    // Annuler rend le texte et le fichier : on corrige, puis on publie de nouveau.
    annulerAnnonce: async () => {
      const attente = o.classe().annonceEnAttente;
      const joint = attente?.joint ? coeur.lire_fichier(attente.joint) : undefined;
      const octets = joint && (await lireLeFichier(joint.empreinte));
      if (!o.classe().annonceEnAttente) return; // Elle est partie entre-temps.
      o.noter({ ...o.classe(), annonceEnAttente: undefined });
      o.aChange();
      if (attente?.texte === undefined) return o.redessiner();
      ecrire(attente.texte, une(attente.id)?.id, joint && { nom: joint.nom, sorte: joint.sorte, taille: joint.taille, texte: attente.joint, octets });
    },
    ouvrirLeJoint: async (c: HTMLElement) => {
      const { joint, auteur } = une(c.dataset.annonce)!;
      const { lireLeJoint } = await charger(() => import('./fichier-joint'));
      o.vers(lireLeJoint(joint!, o.auteur(auteur).nom, () => faits(relais), o.fil));
    },
  };

  const note = (a: AnnonceDeLaClasse): string => {
    const { nom, role } = o.auteur(a.auteur);
    const modifier = `<button class="btn" data-geste="modifier" data-annonce="${esc(a.id)}">${ic('pencil')}Modifier</button>`;
    const retirer = `<button class="btn" data-geste="retirer" data-annonce="${esc(a.id)}">${ic('trash')}Retirer</button>`;
    return noteHtml(a, nom, role, o.classe().annonceEnAttente ? '' : `${a.auteur === moi.cle() ? modifier : ''}${retirer}`);
  };
  /// Le fichier joint, ou de quoi en joindre un, et la touche quand elle se range avec.
  const leJoint = (publier: string): string => {
    if (!piece) return `<div class="note-gestes"><button class="btn" id="joint" data-geste="joindre">${ic('attachment')}Joindre</button>${publier}</div>`;
    const { nom, sorte, taille, texte, refus } = piece;
    const etat = refus ? poids(taille) : texte ? sorteEtPoids(piece) : 'Je le prépare…';
    return `<div class="fichier${refus ? ' faux' : ''}">${ic(iconeDe(sorte), 'ic-24')}<div><b>${esc(nom)}</b><span class="mono">${etat}</span></div><button class="btn" id="joint" data-geste="enlever">Enlever</button></div>${refus ? ligneDErreur(refus) : ''}${publier && `<div class="note-gestes">${publier}</div>`}`;
  };
  const laMienne = (publier: string): string => {
    const attente = o.classe().annonceEnAttente;
    if (attente) {
      const quoi = attente.texte === undefined ? 'L’annonce sera retirée' : `Ton annonce${attente.joint ? `, avec ${esc(coeur.lire_fichier(attente.joint).nom)}` : ''}`;
      return `<div class="liste"><div class="rangee"><div><b>${quoi}</b><span class="mono">part à la classe dans ${Math.max(1, Math.ceil((attente.part - Date.now()) / 1000))}\u00a0s</span></div><button class="btn" data-geste="annulerAnnonce">${ic('undo')}Annuler</button></div></div>`;
    }
    return `<div class="bloc"><label class="champ-nom" for="annonce">${modifie ? 'Ton annonce, à modifier' : 'Ton annonce à la classe'}</label>
      <textarea id="annonce" class="champ${erreur ? ' faux' : ''}" rows="3"${erreur ? ' aria-describedby="erreur-annonce"' : ''}>${esc(brouillon)}</textarea>
      ${erreur ? ligneDErreur(erreur, 'erreur-annonce') : ''}${leJoint(publier)}</div>`;
  };

  return {
    une,
    /// La classe a été complétée d'ailleurs.
    relire: () => {
      annonces = relireLesAnnonces(coeur, o.classe().fil, o.classe().annoncesDeLaClasse, responsables());
    },
    recevoir: (texte: string): boolean => {
      const a = lireAnnonce(coeur, o.classe().fil!, texte, responsables());
      if (!a) return false;
      const ajour = garderLaVersion(annonces, a);
      if (!ajour) return true;
      garder(ajour);
      o.redessiner();
      return true;
    },
    /// Les fichiers joints aux annonces en vigueur.
    joints: () => enVigueur(annonces).flatMap((a) => a.joint ?? []),
    /// À l'ouverture : le fichier qui n'était pas parti en entier.
    reprendre: confierLesFichiers,
    /// Ce que le fil garde tant que la classe est ouverte. Un retrait y reste aussi.
    surLeFil: (): SurLeFil[] => annonces.map(({ signee, arrivee, joint }) => ({ texte: signee, arrivee, fichier: joint?.texte })),
    envoyerALHeure,
    gestes,
    /// L'écran s'ouvre : une modification qu'on a quittée ne reste pas, un brouillon si.
    ouvrir: () => {
      if (modifie) [brouillon, piece, modifie] = ['', undefined, undefined];
      if (piece?.refus) piece = undefined;
      erreur = undefined;
    },
    /// Une annonce écrite en dehors des heures de la classe arrive à l'ouverture suivante : la touche
    /// le dit. À côté de l'entrée, elle devient un bouton, sous l'annonce.
    ecran: (enBouton?: (touche: string) => string): { contenu: string; touche: string; bas: string } => {
      const maintenant = Date.now();
      const arrive = arrivee(o.porte(), maintenant);
      const horsDesHeures = arrive > maintenant;
      const quand = horsDesHeures ? `<small>arrivera ${aQuelMoment(arrive, maintenant)}</small>` : '';
      const attend = !!piece && !piece.texte;
      const touche = o.classe().annonceEnAttente
        ? ''
        : `<button class="touche${attend ? ' attend' : ''}" data-geste="publier"${attend ? ' disabled' : ''}>${ic('megaphone', 'ic-24')}<span>${modifie ? 'Modifier' : 'Publier'}${quand}</span></button>`;
      return {
        contenu: `${enVigueur(annonces).map(note).join('') || '<p class="mono">Pas encore d’annonce.</p>'}<div style="flex: 1"></div>${laMienne(enBouton?.(touche) ?? '')}`,
        touche: enBouton ? '' : touche,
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
