// Ce que la personne fait sur un de ses appareils, les autres l'apprennent par leur fil (mon-fil.ts). Ce que les
// autres gens lui envoient arrive déjà à chacun : ils ont la même boîte. Celui qu'on vient de relier reçoit toutes
// ses classes. Tout s'arrête quand il ne reste qu'un appareil.

import { sePresenter } from './cet-appareil';
import { accueillir, congedier, entendre, leSuivi } from './classes';
import { type Contexte, aLeCoeurEntier } from './contexte';
import { type AutreAppareil, CLASSES_AU_PLUS, type ClasseGardee, appelGarde, classes, ecrire, lire, mesAppareils, noterMesAppareils, pourUnResponsable } from './etat';
import { attendusDepuis, confierLeFichier, lireLeFichier } from './fichiers';
import { UN_JOUR } from './lettres';
import { type Attendus, CONNU, MON_FIL, type Mot, type Recu, ecouterMonFil, estDuCours, unMot } from './mon-fil';
import { charger } from './pages';
import { type Paquet, SANS_NOUVELLES_MS, desFichiers, enFichiers, partsDuPaquet } from './paquets';
import { type Part, enParts, ensemble, octetsDe, sesGestes, socle } from './parts';
import { aPartager, unirLesClasses } from './unir';

/// Ce que cet appareil a lu et dit sur le fil.
interface Connu {
  /// Quand il a fini de le lire, la dernière fois.
  lu?: number;
  /// Les mots déjà lus, et quand ils sont partis.
  vus: Record<string, number>;
  /// Par classe, ce que les autres savent de ce que la personne y a fait. Une classe sans rien ici leur part en entier.
  gestes: Record<string, string[] | null>;
  /// Par classe et par appareil, quand il l'a dite en entier pour la dernière fois.
  entieres: Record<string, number>;
  /// Les classes qu'elle a quittées, et quand.
  quittees: Record<string, number>;
  /// Par classe à redire en entier, depuis quand il lui en manque les paquets.
  depuis: Record<string, number>;
  /// Par classe, les paquets que cet appareil doit donner, et ceux qu'il attend.
  aDonner: Record<string, string[]>;
  aRecevoir: Attendus;
  /// Les fichiers qu'on lui demande, et ceux qu'il a demandés, et quand.
  fichiers: string[];
  demandes: Record<string, number>;
}
const connu = (): Connu => ({ vus: {}, gestes: {}, entieres: {}, quittees: {}, depuis: {}, aDonner: {}, aRecevoir: {}, fichiers: [], demandes: {}, ...lire<Connu>(CONNU) });
/// Une classe qu'elle a quittée.
const oublier = (c: Connu, code: string): void => [c.gestes, c.depuis, c.aDonner, c.aRecevoir].forEach((table) => delete table[code]);
function noter(changer: (c: Connu) => void): void {
  const c = connu();
  changer(c);
  ecrire(CONNU, c);
}

const UN_JOUR_MS = UN_JOUR * 1000;
// Un relais garde un mot trente jours, et un fichier sept : au-delà, un appareil resté fermé en a manqué.
const VINGT_CINQ_JOURS_MS = 25 * UN_JOUR_MS;
const UN_MOIS_ET_PLUS_MS = 32 * UN_JOUR_MS;
const SEPT_JOURS_MS = 7 * UN_JOUR_MS;
// Plusieurs gestes de suite partent ensemble, et ce que rend un relais se lit d'un coup.
const REUNIR_MS = 2000;
const TOUT_LIRE_MS = 300;
// Un mot chiffré tient dans un événement de 64 Ko.
const DANS_UN_MOT = 40_000;
const FICHIERS_PAR_MOT = 40;

let arreter: (() => void) | undefined;

/// Suit le fil tant que la personne a un autre appareil. Un seul suivi par page.
export function suivreMesAppareils(ctx: Contexte): void {
  if (arreter || !mesAppareils()?.autres.length) return;
  const { coeur, relais } = ctx;
  let arrete = false;
  const miens = () => mesAppareils()!;
  const dire = (mot: Mot) => relais.publier(unMot(ctx, miens().moi, mot));

  // Une chose à la fois : une classe entière peut peser plusieurs fichiers.
  const ratees = new Set<string>();
  const direLaClasse = async (code: string, classe: Part, entiere?: true, paquets?: string[]) => {
    const la = aPartager(classe);
    const mot = { t: 'classe', code, entiere, incomplete: classe.effacee || classe.perdues ? true : undefined, paquets } as const;
    if (octetsDe(JSON.stringify([la, paquets])) <= DANS_UN_MOT) return dire({ ...mot, la });
    const fichiers = await enFichiers(coeur, relais, enParts(la));
    if (!arrete) dire({ ...mot, fichiers });
  };
  /// Celui qui vient de recevoir la classe suit aussi l'appel qui s'y fait.
  const direSonAppel = (code: string) => {
    const garde = appelGarde(code);
    if (garde) dire({ t: 'appel', code, journal: garde.journal, secret: garde.secret });
  };
  // Une classe entière et ses paquets se lisent dans une classe ouverte : à l'ouverture de la page, elle ne l'est pas
  // encore.
  let pasOuverte = false;
  /// Le premier fichier, ou le premier paquet, qu'un autre appareil attend de celui-ci. Il ne l'a pas toujours.
  const aDonner = (): (() => Promise<void>) | undefined => {
    const { fichiers, aDonner: noms } = connu();
    const [texte] = fichiers;
    if (texte) {
      return async () => {
        try {
          const octets = await lireLeFichier(coeur.lire_fichier(texte).empreinte);
          if (octets) await confierLeFichier(coeur, relais, texte, octets);
        } catch (e) {
          console.error(e);
        }
        if (!arrete) noter((c) => (c.fichiers = c.fichiers.filter((x) => x !== texte)));
      };
    }
    for (const [code, [nom]] of Object.entries(noms)) {
      const suivi = leSuivi(code);
      if (!suivi) pasOuverte = true;
      const paquets = suivi?.paquets;
      if (!paquets) continue;
      return async () => {
        try {
          const textes = await enFichiers(coeur, relais, partsDuPaquet(await paquets.lire(nom)));
          if (!arrete) dire({ t: 'paquet', code, nom, fichiers: textes });
        } catch (e) {
          console.error(e);
        }
        if (arrete) return;
        noter((c) => {
          const reste = (c.aDonner[code] ?? []).filter((x) => x !== nom);
          if (reste.length) c.aDonner[code] = reste;
          else delete c.aDonner[code];
        });
      };
    }
    return undefined;
  };
  /// La première chose que les autres appareils ne savent pas.
  const aDire = (): (() => void | Promise<void>) | undefined => {
    const { gestes, depuis } = connu();
    const derniere = lire<string>('derniere-classe');
    const siennes = [...classes()].sort((a, b) => Number(b.code === derniere) - Number(a.code === derniere));
    const quittee = Object.keys(gestes).find((code) => !siennes.some((c) => c.code === code));
    if (quittee) {
      return () => {
        dire({ t: 'quittee', code: quittee });
        noter((c) => {
          oublier(c, quittee);
          c.quittees[quittee] = Date.now();
        });
      };
    }
    for (const classe of siennes) {
      const { code } = classe;
      // La copie d'une classe dont la base n'est pas encore relue ne dit pas tout.
      if (classe.enBase || ratees.has(code)) continue;
      // Le navigateur en a effacé la base : un autre appareil l'a peut-être encore en entier.
      if (classe.effacee && !redemandees.has(code)) return () => redemander([code]);
      const tous = sesGestes(classe);
      const connus = gestes[code] && new Set(gestes[code]);
      const neufs = connus ? tous.filter(([marque]) => !connus.has(marque)) : undefined;
      if (neufs && !neufs.length) continue;
      const suivi = leSuivi(code);
      if (!neufs && !suivi) {
        pasOuverte = true;
        continue;
      }
      return async () => {
        const quand = Date.now();
        let paquets: string[] | undefined;
        try {
          if (!neufs) paquets = await suivi!.paquets?.noms(depuis[code] ?? 0);
          await direLaClasse(code, neufs ? ensemble(neufs.map(([, la]) => la)) : classe, neufs ? undefined : true, paquets);
        } catch (e) {
          console.error(e);
          ratees.add(code);
          return;
        }
        if (arrete) return;
        if (!neufs) direSonAppel(code);
        noter((c) => {
          // On l'a redemandée entre-temps, et il en manquait depuis plus longtemps : elle repart.
          if (!neufs && (c.depuis[code] ?? 0) < (depuis[code] ?? 0)) return;
          c.gestes[code] = [...new Set([...(c.gestes[code] ?? []), ...tous.map(([marque]) => marque)])];
          if (neufs) return;
          c.entieres[`${code} ${miens().moi}`] = quand;
          delete c.depuis[code];
          if (paquets?.length) c.aDonner[code] = [...new Set([...paquets, ...(c.aDonner[code] ?? [])])];
        });
      };
    }
    return undefined;
  };
  const uneParUne = (suivante: () => (() => void | Promise<void>) | undefined) => {
    let enCours = false;
    return async () => {
      if (enCours) return;
      enCours = true;
      for (let suite = suivante(); suite && !arrete; suite = suivante()) await suite();
      enCours = false;
    };
  };
  // Un paquet met parfois une minute à partir : ce que la personne fait pendant ce temps ne l'attend pas.
  const [lesMots, lesPaquets] = [uneParUne(aDire), uneParUne(aDonner)];
  let prevu: ReturnType<typeof setTimeout> | undefined;
  const toutDire = async () => {
    clearTimeout(prevu);
    prevu = undefined;
    await lesMots();
    await lesPaquets();
  };
  const bientot = () => {
    if (!arrete) prevu ??= setTimeout(toutDire, REUNIR_MS);
  };
  const auPlusVite = () => {
    if (document.hidden && prevu) void toutDire();
  };

  type DUneClasse = Extract<Recu, { t: 'classe' | 'paquet' | 'exportees' | 'rendu' }>;
  const aLire = new Map<string, Recu & { parts?: Part[] }>();
  /// Ce qui attend que sa classe arrive, ou s'ouvre.
  const enAvance = new Map<string, DUneClasse>();
  /// Les classes que cet appareil n'a pas encore, et depuis quand il le sait.
  const inconnues = new Map<string, number>();
  const redemandees = new Set<string>();
  const redemander = (codes: string[]) => {
    const neufs = codes.filter((code) => !redemandees.has(code));
    neufs.forEach((code) => redemandees.add(code));
    if (neufs.length) dire({ t: 'redemande', codes: neufs });
  };
  /// Des paquets que les relais n'ont plus, par code et par nom.
  const perdus = new Map<string, [code: string, nom: string]>();
  const redemanderDesPaquets = (paquets: [code: string, nom: string][]) => {
    if (!paquets.length) return;
    dire({ t: 'manque', paquets });
    noter((c) => {
      for (const [code, nom] of paquets) if (c.aRecevoir[code]?.[nom]) c.aRecevoir[code][nom] = Date.now();
    });
  };

  const attendreLesParts = async (id: string, mot: Extract<Recu, { t: 'classe' }>) => {
    const parts = await desFichiers<Part>(coeur, relais, mot.fichiers!);
    if (arrete) return;
    if (!parts) return redemander([mot.code]);
    aLire.set(id, { ...mot, fichiers: undefined, parts });
    lireBientot();
  };
  const plusTard = (id: string, mot: DUneClasse): false => {
    enAvance.set(id, mot);
    return false;
  };
  // Les paquets se rangent l'un après l'autre : ceux d'une année pèsent plusieurs mégaoctets.
  let rangement = Promise.resolve();
  let aRanger = 0;
  const ranger = async (id: string, { code, nom, fichiers, quand }: Extract<Recu, { t: 'paquet' }>) => {
    if (arrete) return;
    const parts = await desFichiers<Paquet>(coeur, relais, fichiers);
    if (!parts && !arrete) redemanderDesPaquets([[code, nom]]);
    for (const part of parts ?? []) await leSuivi(code)?.paquets?.ranger(nom, part);
    if (arrete) return;
    noter((c) => {
      c.vus[id] = quand;
      if (!parts || !c.aRecevoir[code]) return;
      delete c.aRecevoir[code][nom];
      if (!Object.keys(c.aRecevoir[code]).length) delete c.aRecevoir[code];
    });
    if (parts) leSuivi(code)?.actualiser();
  };
  /// Réunit une part d'une classe à ce qu'on en sait ici. Faux si elle ne suffit pas à l'ouvrir.
  const prendre = async (code: string, la: Part, quand: number): Promise<boolean> => {
    if ((la.role ?? 'apprenant') !== 'apprenant' || pourUnResponsable()) {
      if (!aLeCoeurEntier(ctx)) {
        noterMesAppareils({ ...miens(), responsable: true });
        location.reload();
        return new Promise(() => {});
      }
      const { ouvrirLaBase } = await charger(() => import('./base-des-classes'));
      await ouvrirLaBase();
    }
    const ici = classes().find((c) => c.code === code);
    if (!ici && (!la.porte || classes().length >= CLASSES_AU_PLUS)) return false;
    if (la.secrets) coeur.reprendre_les_secrets(code, la.secrets);
    accueillir(unirLesClasses(ctx, ici ?? socle(la as ClasseGardee), la), quand);
    const role = ici?.role ?? la.role;
    noter((c) => {
      // Celle qu'on lui a redemandée reste à redire en entier.
      if (c.gestes[code] !== null) c.gestes[code] = [...new Set([...(c.gestes[code] ?? []), ...sesGestes(la, role).map(([marque]) => marque)])];
    });
    return true;
  };
  /// « Moi » les montre : s'il est à l'écran, il se redessine.
  const lesAutres = (autres: AutreAppareil[]) => {
    noterMesAppareils({ ...miens(), autres });
    relais.changement();
  };
  /// Vrai si le mot a servi, ou ne servira jamais. Sinon, il se relit à l'ouverture suivante.
  const lireUn = async (id: string, mot: Recu & { parts?: Part[] }): Promise<boolean> => {
    const { relie, autres, moi } = miens();
    // Celui qui tient la place répond à tous. Un appareil relié ne répond qu'à lui.
    const pourMoi = !relie || mot.de === autres[0]?.id;
    if ('code' in mot && mot.quand <= (connu().quittees[mot.code] ?? 0)) return true;
    if (mot.t === 'classe') {
      const { code, de, quand, paquets } = mot;
      // Le même appareil l'a redite depuis, en entier.
      if (quand < (connu().entieres[`${code} ${de}`] ?? 0)) return true;
      // Ses paquets s'annoncent avant qu'elle soit là : leurs mots n'attendent pas les fichiers de la classe.
      if (paquets?.length && !mot.parts) {
        const maintenant = Date.now();
        noter((c) => (c.aRecevoir[code] = { ...c.aRecevoir[code], ...Object.fromEntries(paquets.map((nom) => [nom, maintenant])) }));
      }
      if (mot.fichiers) {
        void attendreLesParts(id, mot).catch((e) => console.error(e));
        return false;
      }
      for (const la of mot.parts ?? [mot.la ?? {}]) {
        if (await prendre(code, la, quand)) continue;
        if (!inconnues.has(code)) inconnues.set(code, Date.now());
        enAvance.set(id, mot);
        return false;
      }
      inconnues.delete(code);
      if (mot.entiere) {
        noter((c) => (c.entieres[`${code} ${de}`] = quand));
        if (relie && !miens().servi) noterMesAppareils({ ...miens(), servi: true });
        const ici = classes().find((c) => c.code === code);
        if (!mot.incomplete && (ici?.effacee || ici?.perdues)) accueillir({ ...ici, effacee: undefined, perdues: undefined }, quand);
      }
    } else if (mot.t === 'paquet') {
      const { code, nom, quand } = mot;
      const suivi = leSuivi(code);
      if (!suivi) return plusTard(id, mot);
      if (!suivi.paquets) return false;
      if (Date.now() - quand > SEPT_JOURS_MS) {
        if (connu().aRecevoir[code]?.[nom]) perdus.set(`${code} ${nom}`, [code, nom]);
        return true;
      }
      perdus.delete(`${code} ${nom}`);
      aRanger++;
      rangement = rangement.then(() => ranger(id, mot)).catch((e) => console.error(e)).finally(() => aRanger--);
      return false;
    } else if (mot.t === 'exportees') {
      const suivi = leSuivi(mot.code);
      if (!suivi) return plusTard(id, mot);
      if (!suivi.exportees) return false;
      suivi.exportees(mot.feuilles, mot.quand);
    } else if (mot.t === 'rendu') {
      const suivi = leSuivi(mot.code);
      if (!suivi) return plusTard(id, mot);
      if (!suivi.rendueAilleurs) return false;
      suivi.rendueAilleurs(mot.a, mot.demande);
    } else if (mot.t === 'quittee') {
      const { code, quand } = mot;
      noter((c) => {
        c.quittees[code] = quand;
        oublier(c, code);
      });
      congedier(code);
    } else if (mot.t === 'redemande') {
      if (!pourMoi) return true;
      noter((c) => {
        for (const code of mot.codes ?? Object.keys(c.gestes)) {
          if (!(code in c.gestes) || (c.entieres[`${code} ${moi}`] ?? 0) >= mot.quand) continue;
          c.gestes[code] = null;
          c.depuis[code] = Math.min(mot.depuis ?? 0, c.depuis[code] ?? Infinity);
        }
      });
    } else if (mot.t === 'manque') {
      if (!pourMoi) return true;
      const siennes = classes().map((c) => c.code);
      noter((c) => {
        c.fichiers = [...new Set([...c.fichiers, ...(mot.fichiers ?? [])])];
        for (const [code, nom] of mot.paquets ?? []) if (siennes.includes(code)) c.aDonner[code] = [...new Set([...(c.aDonner[code] ?? []), nom])];
      });
    } else if (mot.t === 'principal') {
      const { sorte, navigateur, depuis } = mot;
      if (relie && depuis > (autres[0]?.depuis ?? 0)) lesAutres([{ id: mot.de, sorte, navigateur, depuis }]);
    } else if (mot.t === 'parti' && !relie) {
      lesAutres(autres.filter((a) => a.id !== mot.de));
    }
    return true;
  };
  let lit = false;
  let lecture: ReturnType<typeof setTimeout> | undefined;
  const toutLire = async () => {
    lecture = undefined;
    if (lit) return;
    lit = true;
    while (aLire.size && !arrete) {
      const lot = [...aLire].sort(([, a], [, b]) => a.quand - b.quand);
      aLire.clear();
      for (const [id, mot] of lot) {
        if (arrete) break;
        const lu = await lireUn(id, mot).catch((e) => console.error(e));
        if (lu && !arrete) noter((c) => (c.vus[id] = mot.quand));
      }
    }
    lit = false;
    redemanderDesPaquets([...perdus.values()]);
    perdus.clear();
    bientot();
  };
  const lireBientot = () => {
    lecture ??= setTimeout(toutLire, TOUT_LIRE_MS);
  };
  const recevoir = (mot: Recu, id: string) => {
    const { moi, relie } = miens();
    if (mot.t === 'retire' && mot.appareil === moi && relie) return void seRetirer();
    if (mot.de === moi) return;
    // Il n'a pas de place dans `vus`.
    if (estDuCours(mot)) return entendre(mot);
    if (connu().vus[id]) return;
    aLire.set(id, mot);
    lireBientot();
  };

  /// Retiré par l'autre : ce qui attendait de partir d'ici part d'abord, s'il y a du réseau.
  let seRetire = false;
  const seRetirer = async () => {
    if (seRetire) return;
    seRetire = true;
    for (let n = 0; relais.attend && n < 10; n++) await new Promise((ok) => setTimeout(ok, 1000));
    finir();
    const { toutEffacer } = await charger(() => import('./effacer'));
    ecrire('delie', Date.now());
    await toutEffacer('delie');
    location.reload();
  };

  const chaqueSeconde = () => {
    if (!mesAppareils()?.autres.length) return finir();
    const { autres } = miens();
    const partis = autres.filter((a) => a.retire && a.retire <= Date.now());
    if (partis.length) {
      for (const a of partis) dire({ t: 'retire', appareil: a.id });
      noterMesAppareils({ ...miens(), autres: autres.filter((a) => !partis.includes(a)) });
      return;
    }
    if (pasOuverte) {
      pasOuverte = false;
      bientot();
    }
    for (const [id, mot] of enAvance) {
      if (!leSuivi(mot.code)) continue;
      enAvance.delete(id);
      aLire.set(id, mot);
      lireBientot();
    }
    if (!relais.aLu(MON_FIL) || lit || lecture) return;
    redemander([...inconnues].flatMap(([code, depuis]) => (Date.now() - depuis > SANS_NOUVELLES_MS ? [code] : [])));
    const { lu, demandes, aRecevoir } = connu();
    const depuisHier = (quand = 0) => Date.now() - quand > UN_JOUR_MS;
    if (depuisHier(lu)) {
      if (lu && Date.now() - lu > VINGT_CINQ_JOURS_MS) dire({ t: 'redemande', depuis: lu });
      if (!aRanger) redemanderDesPaquets(Object.entries(aRecevoir).flatMap(([code, noms]) => Object.keys(noms).flatMap((nom): [string, string][] => (depuisHier(noms[nom]) ? [[code, nom]] : []))));
      noter((c) => {
        c.lu = Date.now();
        for (const [id, quand] of Object.entries(c.vus)) if (Date.now() - quand > UN_MOIS_ET_PLUS_MS) delete c.vus[id];
        for (const [texte, quand] of Object.entries(c.demandes)) if (depuisHier(quand)) delete c.demandes[texte];
      });
    }
    const fichiers = relais.aLu('fichiers') ? attendusDepuis(SANS_NOUVELLES_MS).filter((texte) => depuisHier(demandes[texte.slice(-20)])) : [];
    if (!fichiers.length) return;
    const lot = fichiers.slice(0, FICHIERS_PAR_MOT);
    dire({ t: 'manque', fichiers: lot });
    noter((c) => lot.forEach((texte) => (c.demandes[texte.slice(-20)] = Date.now())));
  };

  const finir = () => {
    if (arrete) return;
    arrete = true;
    arreter = undefined;
    clearInterval(secondes);
    clearTimeout(prevu);
    clearTimeout(lecture);
    removeEventListener('garde', bientot);
    document.removeEventListener('visibilitychange', auPlusVite);
    relais.taire(MON_FIL);
    ecrire(CONNU, null);
    if (!mesAppareils()?.relie) ecrire('appareils', null);
  };
  arreter = finir;
  const secondes = setInterval(chaqueSeconde, 1000);
  addEventListener('garde', bientot);
  document.addEventListener('visibilitychange', auPlusVite);
  ecouterMonFil(ctx, recevoir);
  const { aDire: placeReprise, ...reste } = miens();
  if (placeReprise) {
    noterMesAppareils(reste);
    dire({ t: 'principal', ...sePresenter(), depuis: Date.now() });
    dire({ t: 'redemande' });
    for (const { code } of classes()) redemandees.add(code);
  }
  bientot();
}

/// Un appareil vient de se relier : toutes les classes repartent, en entier.
export function toutDonner(ctx: Contexte): void {
  noter((c) => {
    c.gestes = {};
    c.aDonner = {};
  });
  suivreMesAppareils(ctx);
  dispatchEvent(new Event('garde'));
}
