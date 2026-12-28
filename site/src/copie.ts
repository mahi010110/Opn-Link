// Une fois la phrase de secours notée, l'appareil garde sur les relais une copie de ses classes, à jour. Il
// regarde d'abord si un autre a pris sa place : un vieux téléphone rouvert n'écrit pas par-dessus.

import type { Coffre } from './coeur';
import { MOI, type MorceauDeClasse, type MorceauDeMoi, SORTE, empreinteDe, nouvellePlace, passeDevant, serrer, sonNom } from './coffre';
import type { Contexte } from './contexte';
import { type ClasseGardee, type Moi, type Place, classes, laPhrase, lire, noterLeSecours, secours } from './etat';
import { TRENTE_JOURS, UN_JOUR, envoyerPourUnMois, secondes } from './lettres';
import type { EvenementNostr } from './relais';

const DUREE = 180 * UN_JOUR;
// Un événement fait 64 Ko au plus sur les relais d'Opn-Link : une fois chiffré, un morceau grossit d'un tiers.
const AU_PLUS = 45_000;
// Une classe pèse jusqu'à 60 Ko : une conversation ne la fait pas repartir à chaque message.
const REGROUPE_MS = 10_000;
const ENTRE_DEUX_MS = 5 * 60_000;
const MESSAGES_GARDES = 200;

let ctx: Contexte | undefined;
let coffre: Coffre;
// Quand regarder ce qui a changé : à l'ouverture, puis dix secondes après un changement, cinq minutes au moins
// après l'envoi d'avant, puis chaque jour.
let aRegarder = 0;
let partieA = -Infinity;
let aChange = false;
let enCours = false;
// Ce qu'on a lu de sa place et qu'on ne comprend pas : une version plus récente l'a écrit, on n'y touche pas.
let dUneAutreVersion = false;
// L'heure du dernier événement de ce coffre, en secondes : le suivant doit être plus récent pour le remplacer.
let dernier = 0;
const aLaSuite = (): number => (dernier = Math.max(secondes(), dernier + 1));

const sans = (classe: ClasseGardee, ...champs: (keyof ClasseGardee)[]): ClasseGardee => {
  const reste = { ...classe };
  for (const champ of champs) delete reste[champ];
  return reste;
};

/// Ce qu'on garde d'une classe : la première de ces versions qui tient dans un événement. Celle d'un
/// responsable se limite à sa place : ses feuilles et ses messages sont trop gros, et chez les autres.
function versions(classe: ClasseGardee): ClasseGardee[] {
  const { code, role, porte, passations, fil, secrets, acceptation, demande, membres, venuLe, nom, noms, tuteurs, mailDuCentre, tuteur } = classe;
  const saPlace = { code, role, porte, passations, fil, secrets, acceptation, demande, membres, venuLe, nom, noms, tuteurs, mailDuCentre, tuteur } as ClasseGardee;
  if (role !== 'apprenant') return [saPlace];
  const quiAttendent = (Object.keys(classe) as (keyof ClasseGardee)[]).filter((champ) => champ.endsWith('EnAttente'));
  const entiere = sans(classe, ...quiAttendent);
  // Ce que le fil de la classe redonne de lui-même.
  const sansLeFil = sans(entiere, 'annoncesDeLaClasse', 'supports', 'annoncesAppel');
  const derniers = [...(classe.messages ?? [])].sort((a, b) => b.quand - a.quand).slice(0, MESSAGES_GARDES);
  return [entiere, sansLeFil, { ...sansLeFil, messages: derniers }, saPlace];
}
const morceauDeClasse = (classe: ClasseGardee): string => JSON.stringify({ v: 1, t: 'classe', classe } satisfies MorceauDeClasse);

interface Voulu {
  /// Le morceau entier : il sert à voir ce qui a changé.
  texte: string;
  /// Ce qui part, ou rien si même le strict nécessaire est trop lourd.
  octets: () => Promise<Uint8Array | undefined>;
}
/// Les morceaux de la copie, par leur nom.
function aGarder(place: Place): Map<string, Voulu> {
  const siennes = classes();
  const voulus = new Map<string, Voulu>();
  for (const classe of siennes) {
    const choix = versions(classe);
    const octets = async () => {
      for (const version of choix) {
        const serre = await serrer(morceauDeClasse(version));
        if (serre.length <= AU_PLUS) return serre;
      }
      return undefined;
    };
    voulus.set(classe.code, { texte: morceauDeClasse(choix[0]), octets });
  }
  // En dernier : qui le lit trouve déjà les classes qu'il annonce.
  const moi = JSON.stringify({ v: 1, t: 'moi', place, cles: lire<string>('cles')!, nom: lire<Moi>('moi'), classes: siennes.map((c) => c.code) } satisfies MorceauDeMoi);
  return voulus.set(MOI, { texte: moi, octets: async () => new TextEncoder().encode(moi) });
}

/// Un morceau vide prend la place d'un autre, et s'efface le lendemain.
function vider(noms: string[]): string[] {
  const quand = aLaSuite();
  return noms.map((nom) => coffre.evenement(nom, new Uint8Array(), quand + UN_JOUR, quand));
}

async function regarder(): Promise<void> {
  const { morceaux = {}, place } = secours();
  const voulus = aGarder(place!);
  const quittees = Object.keys(morceaux).filter((nom) => !voulus.has(nom));
  const partent: [nom: string, octets: Uint8Array, empreinte: string][] = [];
  for (const [nom, { texte, octets }] of voulus) {
    const empreinte = await empreinteDe(texte);
    const avant = morceaux[nom];
    if (avant?.empreinte === empreinte && avant.quand > secondes() - TRENTE_JOURS) continue;
    const contenu = await octets();
    if (contenu) partent.push([nom, contenu, empreinte]);
  }
  if (!partent.length && !quittees.length) return;
  const quand = aLaSuite();
  partieA = Date.now();
  await ctx!.relais.confier([...vider(quittees), ...partent.map(([nom, octets]) => coffre.evenement(nom, octets, quand + DUREE, quand))]);
  const apres = secours();
  // On l'a arrêtée pendant qu'elle partait.
  if (apres.arretee) return vider(partent.map(([nom]) => nom)).forEach((e) => ctx!.relais.publier(e));
  const gardes = { ...apres.morceaux };
  for (const nom of quittees) delete gardes[nom];
  for (const [nom, , empreinte] of partent) gardes[nom] = { empreinte, quand };
  noterLeSecours({ morceaux: gardes });
}

function passer(): void {
  const { notee, arretee, remplacee } = secours();
  if (enCours || !notee || arretee || remplacee || dUneAutreVersion || Date.now() < aRegarder || !ctx!.relais.aLu('place')) return;
  aRegarder = Date.now() + UN_JOUR * 1000;
  [enCours, aChange] = [true, false];
  regarder()
    .catch((e) => console.error(e))
    .finally(() => {
      enCours = false;
    });
}

/// Qui tient la place, d'après les relais : cet appareil, ou un autre depuis.
function lireLaPlace(e: EvenementNostr): void {
  dernier = Math.max(dernier, e.created_at);
  const octets = coffre.ouvrir(e.content);
  if (!octets.length) return;
  let vue: Place;
  try {
    vue = (JSON.parse(new TextDecoder().decode(octets)) as MorceauDeMoi).place;
    dUneAutreVersion = !vue.id;
  } catch {
    dUneAutreVersion = true;
  }
  if (dUneAutreVersion) return;
  const { place, morceaux } = secours();
  if (vue!.id === place?.id) return;
  if (!place || passeDevant(vue!, place)) {
    noterLeSecours({ remplacee: Math.min(vue!.depuis, Date.now()) });
    return location.reload();
  }
  // Un appareil d'avant a écrit après nous : la nôtre repart.
  noterLeSecours({ morceaux: { ...morceaux, [MOI]: { empreinte: '', quand: e.created_at } } });
  aRegarder = 0;
}

/// Une place reprise se dit aux responsables de chaque classe : sinon, un apprenant pourrait la prêter le
/// temps d'une signature sans que personne le voie.
function direLaReprise(contexte: Contexte): void {
  const { coeur, relais, moi } = contexte;
  for (const classe of classes()) {
    if (!classe.acceptation) continue;
    const { code } = classe;
    const { prenom, nom } = sonNom(contexte, classe);
    const demande = moi.demander_entree(code, prenom, nom, Date.now());
    for (const r of coeur.lire_porte(code, classe.porte).responsables) envoyerPourUnMois(coeur, relais, r.boite, { v: 1, t: 'entree', code, demande, reprise: true });
  }
  noterLeSecours({ aDire: undefined });
}

/// Dès que les mots se sont montrés, quelqu'un peut les taper ailleurs : l'appareil guette sa place. La copie
/// ne part qu'une fois la phrase notée.
export function tenirSaPlace(contexte: Contexte): void {
  if (ctx) return;
  ctx = contexte;
  coffre = laPhrase(ctx.coeur).coffre();
  dernier = Math.max(0, ...Object.values(secours().morceaux ?? {}).map((m) => m.quand));
  if (secours().aDire) direLaReprise(ctx);
  ctx.relais.ecouter('place', { kinds: [SORTE], authors: [coffre.auteur()], '#d': [coffre.etiquette(MOI)] }, lireLaPlace);
  addEventListener('garde', () => {
    aChange = true;
    aRegarder = Math.min(aRegarder, Math.max(Date.now() + REGROUPE_MS, partieA + ENTRE_DEUX_MS));
  });
  setInterval(passer, 1000);
  // L'app passe derrière : ce qui a changé part sans attendre.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !aChange) return;
    aRegarder = 0;
    passer();
  });
}

/// « C'est noté », ou la copie qu'on refait.
export function garderUneCopie(): void {
  const { notee, place } = secours();
  noterLeSecours({ notee: notee ?? Date.now(), place: place ?? nouvellePlace(Date.now()), arretee: undefined });
  aRegarder = 0;
  passer();
}

/// La copie s'arrête, et ce que les relais en ont s'efface.
export function arreterLaCopie(): void {
  const { morceaux = {} } = secours();
  noterLeSecours({ arretee: Date.now(), morceaux: undefined });
  for (const e of vider(Object.keys(morceaux))) ctx!.relais.publier(e);
}

/// Quand la copie est partie pour la dernière fois, ou rien si elle attend encore.
export function derniereCopie(): number | undefined {
  const { morceaux } = secours();
  return morceaux?.[MOI] && Math.max(...Object.values(morceaux).map((m) => m.quand)) * 1000;
}
