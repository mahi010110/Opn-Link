// Ce que se disent l'appareil qui tient la place d'une personne et celui qui s'y relie, sous le code que montre
// le premier (docs/contrat.md, « Relier un autre appareil »). Les écrans sont dans relier.ts et se-relier.ts.

import { sePresenter } from './cet-appareil';
import { sonNom } from './coffre';
import { type Contexte, nomDe } from './contexte';
import { type AutreAppareil, type Liaison, type Sorte, classes, ecrire, lire, mesAppareils } from './etat';
import { UNE_OFFRE, codeNormal, secondes } from './lettres';

// L'horloge d'un appareil peut être fausse : les relais gardent une heure ce qui ne sert que cinq minutes.
const UNE_HEURE = 3600;
const CODE_MS = 5 * 60_000;
// L'autre répond dans la seconde, tant que les deux écrans sont ouverts.
const SANS_REPONSE_MS = 20_000;

type Ici = Pick<AutreAppareil, 'sorte' | 'navigateur'>;
type Mot =
  | ({ t: 'engagement'; engagement: string } & Ici)
  | { t: 'defi'; engagement: string; defi: string }
  | { t: 'ouverture'; engagement: string; boite: string; alea: string }
  | { t: 'oui'; engagement: string; cles: string }
  | { t: 'non'; engagement: string };

/// Ce que reçoit l'appareil relié, scellé pour lui. `qui` : le nom de la personne, à montrer.
export type Cles = Omit<Liaison, 'part'> & { v: 1; t: 'cles'; qui?: string };

const SORTES: Sorte[] = ['telephone', 'tablette', 'ordinateur'];

/// Écoute ce qui se dit sous un code, et rend de quoi y écrire.
function canal({ coeur, relais }: Pick<Contexte, 'coeur' | 'relais'>, code: string, entendre: (mot: Mot) => void): (mot: Mot | string) => void {
  const etiquette = coeur.etiquette_de_classe(code);
  relais.ecouter('liaison', { kinds: [8571], '#x': [etiquette] }, (e) => {
    let mot: Mot & { v?: number };
    try {
      mot = JSON.parse(coeur.dechiffrer_pour_la_classe(code, e.content));
    } catch {
      return; // Ce qui ne se lit pas ne vient pas de l'autre appareil.
    }
    if (mot?.v === 1) entendre(mot);
  });
  return (mot) => {
    const texte = typeof mot === 'string' ? mot : JSON.stringify({ v: 1, ...mot });
    relais.publier(coeur.evenement_nostr(etiquette, secondes() + UNE_HEURE, coeur.chiffrer_pour_la_classe(code, texte), secondes()));
  };
}

/// Quatre chiffres, à comparer d'un écran à l'autre.
const enDeux = (nombre: string): string => `${nombre.slice(0, 2)} ${nombre.slice(2)}`;

export interface Offre {
  readonly code: string;
  /// L'appareil qui demande, et le nombre que les deux écrans montrent.
  demande(): (Ici & { nombre: string }) | undefined;
  /// Le code ne vaut plus rien.
  passee(): boolean;
  repondre(oui: boolean): void;
  fermer(): void;
}

/// Montre un code neuf, et attend l'appareil qui le lit. Le premier à se présenter a le code pour lui : un
/// second qui l'aurait lu par-dessus l'épaule n'entre pas.
export function offrir(ctx: Contexte, change: () => void): Offre {
  const { coeur, relais, moi } = ctx;
  const code = codeNormal(coeur.nouveau_code_de_classe());
  const defi = coeur.nouvel_identifiant();
  let fin = Date.now() + CODE_MS;
  let minuterie = setTimeout(change, CODE_MS);
  let premier: Extract<Mot, { t: 'engagement' }> | undefined;
  let demande: (Ici & { nombre: string; boite: string }) | undefined;
  const passee = () => !demande && Date.now() >= fin;

  const ouvrir = ({ boite, alea }: Extract<Mot, { t: 'ouverture' }>) => {
    const { engagement, sorte, navigateur } = premier!;
    try {
      if (coeur.engagement(boite, alea) !== engagement || !SORTES.includes(sorte)) return;
      demande = { sorte, navigateur: String(navigateur).slice(0, 40), nombre: enDeux(coeur.nombre_de_liaison(boite, alea, defi)), boite };
    } catch {
      return; // Il n'a pas ouvert ce qu'il avait promis.
    }
    clearTimeout(minuterie);
    change();
  };
  const dire = canal(ctx, code, (mot) => {
    if (mot.t === 'engagement' && !premier && !passee()) {
      premier = mot;
      dire({ t: 'defi', engagement: mot.engagement, defi });
      clearTimeout(minuterie);
      fin = Date.now() + SANS_REPONSE_MS;
      minuterie = setTimeout(change, SANS_REPONSE_MS);
    } else if (mot.t === 'ouverture' && mot.engagement === premier?.engagement && !demande) ouvrir(mot);
  });
  dire(UNE_OFFRE);

  const relier = ({ sorte, navigateur, boite }: NonNullable<typeof demande>) => {
    const depuis = Date.now();
    const miens = mesAppareils() ?? { moi: coeur.nouvel_identifiant(), autres: [] };
    const neuf: AutreAppareil = { id: coeur.nouvel_identifiant(), sorte, navigateur, depuis };
    const premiere = classes()[0];
    const cles: Cles = {
      v: 1,
      t: 'cles',
      cles: moi.secrets(),
      nom: lire('moi'),
      qui: premiere && nomDe(sonNom(ctx, premiere)),
      appareils: { moi: neuf.id, relie: depuis, responsable: classes().some((c) => c.role !== 'apprenant'), autres: [{ id: miens.moi, ...sePresenter(), depuis }] },
    };
    dire({ t: 'oui', engagement: premier!.engagement, cles: coeur.sceller(boite, JSON.stringify(cles)) });
    ecrire('appareils', { ...miens, autres: [...miens.autres, neuf] });
  };
  return {
    code,
    demande: () => demande,
    passee,
    repondre: (oui) => {
      if (!demande) return;
      if (oui) relier(demande);
      else dire({ t: 'non', engagement: premier!.engagement });
      demande = undefined;
    },
    fermer: () => {
      if (demande) dire({ t: 'non', engagement: premier!.engagement });
      clearTimeout(minuterie);
      relais.taire('liaison');
    },
  };
}

/// Pourquoi l'autre appareil ne donne rien : il a dit non, il a pris un autre appareil, ou il se tait.
export type Refus = 'non' | 'pris' | 'silence';

/// Demande à se relier à l'appareil qui montre ce code. `change` apprend le nombre à montrer, ou le refus.
export function demander(ctx: Pick<Contexte, 'coeur' | 'relais'>, code: string, change: (etat: { nombre?: string; refus?: Refus }) => void, relie: (cles: Cles) => void): () => void {
  const { coeur, relais } = ctx;
  const jetable = new coeur.Appareil();
  const [boite, alea] = [jetable.boite(), coeur.nouvel_identifiant()];
  const engagement = coeur.engagement(boite, alea);
  let defie = false;
  let depuis = Date.now();
  const minuterie = setInterval(() => {
    // Sans réseau, le temps ne compte pas.
    if (!relais.ouvert) depuis = Date.now();
    else if (!defie && Date.now() - depuis >= SANS_REPONSE_MS) finir({ refus: 'silence' });
  }, 1000);
  const arreter = () => {
    clearInterval(minuterie);
    relais.taire('liaison');
  };
  const finir = (etat: { refus: Refus }) => {
    arreter();
    change(etat);
  };
  const dire = canal(ctx, code, (mot) => {
    if (mot.t === 'defi' && !defie) {
      if (mot.engagement !== engagement) return finir({ refus: 'pris' });
      defie = true;
      dire({ t: 'ouverture', engagement, boite, alea });
      change({ nombre: enDeux(coeur.nombre_de_liaison(boite, alea, mot.defi)) });
    } else if (mot.t === 'non' && mot.engagement === engagement) finir({ refus: 'non' });
    else if (mot.t === 'oui' && mot.engagement === engagement) {
      let cles: Cles;
      try {
        cles = JSON.parse(jetable.ouvrir(mot.cles));
        coeur.Appareil.relire(cles.cles);
      } catch {
        return; // Ce oui n'est pas de l'appareil qui a donné le défi, ou il est abîmé.
      }
      arreter();
      relie(cles);
    }
  });
  dire({ t: 'engagement', engagement, ...sePresenter() });
  return arreter;
}
