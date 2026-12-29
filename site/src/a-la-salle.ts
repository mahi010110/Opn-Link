// Ce que l'appareil d'un responsable montre à la salle. Un écran qui montre le QR de l'appel ne montre aucun nom
// (docs/regles.md, règle 4) : au téléphone, le QR et les noms se remplacent l'un l'autre. Là où plusieurs fenêtres
// tiennent côte à côte, ce que voit la salle prend tout l'écran à leur place. À l'ordinateur, il va aussi dans une
// fenêtre à part (fenetre-a-part.ts).
//
// Avec plusieurs appareils, l'ordinateur montre le QR et le téléphone les noms, d'où que l'appel soit lancé. Ils se le
// disent sur leur fil (mon-fil.ts).

import type { lAppelEnCours } from './appel-en-cours';
import type { Appel } from './coeur';
import { type ContexteEntier, faits } from './contexte';
import { type Sorte, mesAppareils, neSeGardePas } from './etat';
import { type APart, PLEIN_ECRAN, enBande, seReduit, surLAutreEcran, unAutreEcran } from './fenetre-a-part';
import { plusieursTiennent } from './fenetres';
import { type DeLaSalle, direAuxMiens } from './mon-fil';
import { retour } from './page-suivie';
import { enTitre } from './textes';
import { dateIso, ic, lAppareil, ligneDErreur, sorteDIci } from './vue';
import { type DeLAppel, type Ecran, type Ensemble, type Montre, vueDeLaBande, vueDeLaSalle } from './vue-salle';

/// Ce qu'on demande de montrer. `id` : celui du document ou de la demande.
export interface AMontrer {
  quoi: 'rejoindre' | 'document' | 'demande';
  id?: string;
}
/// L'appel, lui, se montre dès qu'il s'ouvre.
type Quoi = AMontrer | { quoi: 'appel'; id?: undefined };
const L_APPEL: Quoi = { quoi: 'appel' };
const memes = (a: Quoi, b: Quoi | undefined): boolean => a.quoi === b?.quoi && a.id === b.id;

// L'ordinateur dit qu'il montre le QR : le téléphone qui vient de lancer l'appel passe seul aux noms. Plus tard,
// quelqu'un vise peut-être son écran, et les noms n'y viennent que d'un geste.
const PASSER_AUX_NOMS_MS = 5000;
// Ce qu'un téléphone demandait de montrer ne se montre plus sur un ordinateur ouvert bien après.
const DEMANDE_DEPUIS_MS = 10 * 60_000;
const AFFICHER_CLOS_MS = 3000;
// Un navigateur refuse de garder l'écran allumé quand la batterie est basse : inutile d'insister chaque seconde.
const REDEMANDER_MS = 60_000;

const RANGS: Record<Sorte, number> = { telephone: 0, tablette: 1, ordinateur: 2 };
const bouton = (geste: string, icone: string, mot: string): string => `<button class="btn" data-geste="${geste}">${ic(icone)}${mot}</button>`;

export interface PourLaSalle {
  ctx: ContexteEntier;
  code: string;
  classe: () => { nom: string; centre: string };
  enCours: ReturnType<typeof lAppelEnCours>;
  /// L'appel ouvert, ou celui de la demi-journée une fois clos.
  appel: () => Appel | undefined;
  /// Il est de la demi-journée où l'on est.
  deMaintenant: (a: Appel) => boolean;
  /// La touche qui clôt l'appel, et le bouton qui annule la clôture, tant qu'il le peut.
  clore: () => string;
  annuler: () => string;
  /// Le prochain cours que la clôture annonce.
  prochain: () => string | undefined;
  /// Le lien de la classe, et combien y sont ou demandent à y entrer.
  lien: () => string;
  ont: () => number;
  /// Où en est un document ou une demande. Rien quand il n'y a plus à le montrer.
  ensemble: (quoi: AMontrer) => Ensemble | undefined;
  /// Ce responsable a le bureau du centre : son ordinateur n'est pas celui de la salle.
  auBureau: () => boolean;
  /// La classe est à l'écran.
  affichee: () => boolean;
  /// Ce qu'on a demandé de montrer dans cette fenêtre-ci.
  demande: () => AMontrer | undefined;
  /// L'y montre, ou l'arrête.
  montrerIci: (quoi?: AMontrer) => void;
  redessiner: () => void;
}

export function laSalle(o: PourLaSalle) {
  const { coeur, relais } = o.ctx;
  const { lanceA, leSuit } = o.enCours;
  const ouvert = (): boolean => o.appel()?.close() === false;

  // Les fenêtres à part : l'autre écran, qui suit tout ce qu'on montre à la salle, et la bande des diapositives.
  let autre: APart | undefined;
  let surLAutre: Quoi = L_APPEL;
  let bande: APart | undefined;
  let bloquee = false;
  const autreOuvert = (): boolean => !!autre?.ouverte();
  const estSurLAutre = (quoi: Quoi): boolean => autreOuvert() && memes(quoi, surLAutre);

  // Lequel de ses appareils montre le QR, et de quel appel.
  const montrent = new Map<string, { lance?: number; quand: number }>();
  const leMontre = (id: string): boolean => ouvert() && montrent.get(id)?.lance === lanceA();

  // Ce que cet appareil montre de l'appel lancé à cette heure, depuis quand, et si la personne l'a choisi.
  let pour = 0;
  let depuis = 0;
  let montre: 'qr' | 'noms' = 'noms';
  let choisi = false;
  /// L'appel a pris tout l'écran. Une fois clos, il y reste : les noms des absents attendent un geste.
  let resteIci = false;
  const parDefaut = (): 'qr' | 'noms' => {
    // Un appel oublié la veille se clôt, il ne se signe plus.
    if (autreOuvert() || !o.deMaintenant(o.appel()!)) return 'noms';
    if (sorteDIci() === 'ordinateur') return leSuit() && o.auBureau() ? 'noms' : 'qr';
    return leSuit() || [...montrent.keys()].some(leMontre) ? 'noms' : 'qr';
  };
  const montreLeQr = (): boolean => ouvert() && lanceA() === pour && montre === 'qr';
  const choisir = (quoi: 'qr' | 'noms') => {
    [montre, choisi, resteIci] = [quoi, true, false];
  };

  const deLAppel = (): DeLAppel | undefined => {
    const a = o.appel();
    if (!a) return undefined;
    const [fait, total] = a.compte();
    if (a.close()) return { quoi: 'clos', quand: a.cloture_a()!, prochain: o.prochain(), fait, total };
    const { texte, code } = a.qr(Date.now());
    return { quoi: 'appel', texte, code, fait, total };
  };
  const contenu = (quoi: Quoi): Montre | undefined => {
    if (quoi.quoi === 'appel') return deLAppel();
    if (quoi.quoi === 'rejoindre') return { quoi: 'rejoindre', code: o.code, lien: o.lien(), ont: o.ont() };
    const ensemble = o.ensemble(quoi);
    return ensemble && { quoi: 'ensemble', ...ensemble };
  };
  /// Le QR qui est à l'écran : il en change toutes les dix secondes.
  let dernierQr = '';
  const aLEcran = (m: Montre | undefined) => {
    if (m?.quoi === 'appel') dernierQr = m.texte;
    return m;
  };
  /// Dans une fenêtre à part, l'appel clos se lit encore trois secondes.
  const lAppelJusquAuBout = () => {
    let closDepuis = 0;
    return (): DeLAppel | undefined => {
      const m = deLAppel();
      closDepuis = m?.quoi === 'clos' ? closDepuis || Date.now() : 0;
      return closDepuis && Date.now() - closDepuis > AFFICHER_CLOS_MS ? undefined : m;
    };
  };

  let dit = 0;
  const direQuIlMontre = (lance: number) => {
    if (lance === dit) return;
    dit = lance;
    if (ouvert()) direAuxMiens(o.ctx, { t: 'montre', code: o.code, lance: lance || undefined });
  };

  // « Montrer à la salle » : sur cet appareil, ou sur l'un des siens qui a un plus grand écran. Un téléphone seul n'a
  // rien où montrer.
  const ou = (): 'ici' | 'la-bas' | undefined => {
    const rang = RANGS[sorteDIci()];
    if (mesAppareils()?.autres.some((a) => !a.retire && RANGS[a.sorte] > rang)) return 'la-bas';
    return rang ? 'ici' : undefined;
  };
  const demander = (quoi: AMontrer | undefined) => direAuxMiens(o.ctx, { t: 'montrer', code: o.code, ...(quoi ?? { quoi: 'rien' }) });
  let laBas: AMontrer | undefined;
  const demanderLaBas = (quoi: AMontrer | undefined) => {
    laBas = quoi;
    demander(quoi);
  };
  /// Quand un autre appareil a demandé ce qui se montre ici.
  let demandee = 0;
  let derniereDemande = 0;
  const arreterCeQuIlADemande = () => {
    demandee = 0;
    if (surLAutre.quoi !== 'appel') autre?.fermer();
    o.montrerIci();
  };
  /// On l'a arrêté d'ici, ou un appel a pris sa place : celui qui l'avait demandé l'apprend.
  const direQueCEstFini = () => {
    demandee = 0;
    demander(undefined);
  };
  const entendre = (mot: DeLaSalle) => {
    if (mot.t === 'montre') {
      if (mot.quand < (montrent.get(mot.de)?.quand ?? 0)) return;
      montrent.set(mot.de, mot);
      if (!choisi && Date.now() - depuis < PASSER_AUX_NOMS_MS && parDefaut() === 'noms') montre = 'noms';
      return o.redessiner();
    }
    if (mot.quand <= derniereDemande || Date.now() - mot.quand > DEMANDE_DEPUIS_MS) return;
    derniereDemande = mot.quand;
    if (mot.quoi === 'rien') {
      laBas = undefined;
      return demandee ? arreterCeQuIlADemande() : o.redessiner();
    }
    if (sorteDIci() === 'telephone') return;
    demandee = mot.quand;
    if (autreOuvert()) surLAutre = { quoi: mot.quoi, id: mot.id };
    else o.montrerIci({ quoi: mot.quoi, id: mot.id });
  };

  // Un écran qui s'éteint ne montre plus rien. Le navigateur le laisse de nouveau s'éteindre quand la page se cache.
  let allume: WakeLockSentinel | undefined;
  let demandeA = 0;
  const resterAllume = () => {
    if (document.hidden || !o.affichee() || !(montreLeQr() || o.demande())) {
      void allume?.release();
      [allume, demandeA] = [undefined, 0];
    } else if ((!allume || allume.released) && Date.now() - demandeA > REDEMANDER_MS) {
      demandeA = Date.now();
      navigator.wakeLock?.request('screen').then(
        (veille) => (demandeA ? (allume = veille) : void veille.release()),
        () => {},
      );
    }
  };

  const seFerme = () => {
    direQuIlMontre(0);
    if (demandee) direQueCEstFini();
  };
  addEventListener('pagehide', seFerme);

  return {
    /// Un appel vient peut-être de s'ouvrir, ici ou sur un autre de ses appareils. Rend vrai s'il se montre sur celui-ci.
    suivre: (): boolean => {
      if (!ouvert() || lanceA() === pour) return false;
      [pour, depuis, choisi, resteIci] = [lanceA(), Date.now(), false, false];
      montre = parDefaut();
      surLAutre = L_APPEL;
      return montre === 'qr';
    },
    montreLeQr,
    choisir,
    /// Le QR de maintenant et ses six chiffres, pour l'écran où ils remplacent les noms.
    leQr: () => aLEcran(deLAppel()) as Extract<DeLAppel, { quoi: 'appel' }>,
    /// Ce qui prend tout l'écran, à la place des fenêtres.
    enGrand: (): Quoi | undefined => {
      if (!o.affichee()) return undefined;
      return o.demande() ?? (plusieursTiennent() && (montreLeQr() || (resteIci && !!o.appel())) ? L_APPEL : undefined);
    },
    /// L'écrit, avec les gestes du formateur sous le compte. Rien quand il n'y a plus à le montrer.
    ecran: (quoi: Quoi): Ecran | undefined => {
      const m = aLEcran(contenu(quoi));
      if (!m) return undefined;
      if (quoi.quoi === 'appel') resteIci = true;
      const ailleurs = unAutreEcran() ? bouton('autreEcran', 'monitor', 'Sur l’autre écran') : '';
      const gestes =
        m.quoi === 'appel'
          ? [bouton('voirLesNoms', 'list-box', 'Voir les noms'), ailleurs, seReduit() ? bouton('reduire', 'minus', 'Réduire') : '', o.clore()]
          : m.quoi === 'clos'
            ? [o.annuler(), bouton('voirLesNoms', 'arrow-left', 'Revenir au cours')]
            : [retour, ailleurs];
      if (bloquee) gestes.push(ligneDErreur('Le navigateur a bloqué la fenêtre. Autorise celles de ce site, puis réessaie.'));
      // La salle n'a pas à lire que tout est parti.
      if (relais.horsLigne || neSeGardePas()) gestes.push(faits(relais));
      return vueDeLaSalle(coeur, o.classe(), m, { gestes: gestes.join('') });
    },
    /// La salle a le second écran, et cette fenêtre-ci revient au formateur : ses noms, ou la page d'où il montrait.
    autreEcran: (quoi: Quoi) => {
      surLAutre = quoi;
      const lAppel = lAppelJusquAuBout();
      autre?.fermer();
      autre = surLAutreEcran(() => {
        const m = surLAutre.quoi === 'appel' ? lAppel() : contenu(surLAutre);
        return m && vueDeLaSalle(coeur, o.classe(), m, { enHaut: PLEIN_ECRAN });
      });
      bloquee = !autre;
      if (autre && quoi.quoi === 'appel') choisir('noms');
      if (autre && quoi.quoi !== 'appel') o.montrerIci();
      else o.redessiner();
    },
    reduire: async () => {
      bande?.fermer();
      const lAppel = lAppelJusquAuBout();
      bande = await enBande(() => {
        const m = lAppel();
        return m && vueDeLaBande(m);
      });
    },
    /// Quel autre écran montre le QR, pour la ligne de faits.
    quiLeMontre: (): string | undefined => {
      if (ouvert() && estSurLAutre(L_APPEL)) return 'L’autre écran montre le QR à la salle';
      const celui = mesAppareils()?.autres.find((a) => leMontre(a.id));
      return celui && `${enTitre(lAppareil('ton', celui.sorte))} montre le QR à la salle`;
    },
    /// « Montrer à la salle », et « Arrêter de montrer » quand elle le voit déjà.
    bouton: (quoi: AMontrer): string => (ou() ? bouton('montrer', 'projector', memes(quoi, laBas) || estSurLAutre(quoi) ? 'Arrêter de montrer' : 'Montrer à la salle') : ''),
    montrer: (quoi: AMontrer) => {
      if (estSurLAutre(quoi)) autre!.fermer();
      else if (autreOuvert()) surLAutre = quoi;
      else if (ou() === 'ici') return o.montrerIci(quoi);
      else demanderLaBas(memes(quoi, laBas) ? undefined : quoi);
      o.redessiner();
    },
    /// On quitte la fenêtre d'où un autre appareil le montrait.
    quitter: () => {
      if (laBas) demanderLaBas(undefined);
    },
    /// La classe revient à son écran d'entrée.
    revenir: () => {
      resteIci = false;
    },
    entendre,
    /// Rend vrai quand le QR qui est à l'écran n'est plus celui de maintenant.
    chaqueSeconde: (): boolean => {
      const ici = o.affichee() && !document.hidden && montreLeQr();
      const seVoit = ici || (estSurLAutre(L_APPEL) && autre!.seVoit());
      direQuIlMontre(ouvert() && seVoit && sorteDIci() !== 'telephone' ? lanceA() : 0);
      resterAllume();
      // Un téléphone qui s'éteint n'arrête rien : ce qu'il a fait montrer ne passe pas la nuit.
      if (demandee && dateIso(demandee) !== dateIso(Date.now())) arreterCeQuIlADemande();
      if (demandee && !o.demande() && !(autreOuvert() && surLAutre.quoi !== 'appel')) direQueCEstFini();
      return o.affichee() && montreLeQr() && o.appel()!.qr(Date.now()).texte !== dernierQr;
    },
    arreter: () => {
      removeEventListener('pagehide', seFerme);
      seFerme();
      autre?.fermer();
      bande?.fermer();
      void allume?.release();
    },
  };
}
