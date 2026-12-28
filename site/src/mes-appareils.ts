// Ce que la personne fait sur un de ses appareils, les autres l'apprennent par leur fil (mon-fil.ts). Ce que les
// autres gens lui envoient arrive déjà à chacun : ils ont la même boîte. Celui qu'on vient de relier reçoit toutes
// ses classes. Tout s'arrête quand il ne reste qu'un appareil.

import { sePresenter } from './cet-appareil';
import { accueillir, congedier, entendre } from './classes';
import { desserrer, serrer } from './coffre';
import { type Contexte, aLeCoeurEntier } from './contexte';
import { CLASSES_AU_PLUS, type ClasseGardee, appelGarde, classes, ecrire, lire, mesAppareils, noterMesAppareils, pourUnResponsable } from './etat';
import { attendreLeFichier, confierLeFichier } from './fichiers';
import { UN_JOUR } from './lettres';
import { MON_FIL, type Mot, type Recu, ecouterMonFil, unMot } from './mon-fil';
import { charger } from './pages';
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
}
const CLE = 'entre-appareils';
const connu = (): Connu => ({ vus: {}, gestes: {}, entieres: {}, quittees: {}, ...lire<Connu>(CLE) });
function noter(changer: (c: Connu) => void): void {
  const c = connu();
  changer(c);
  ecrire(CLE, c);
}

// Un relais garde un mot trente jours : au-delà, un appareil resté fermé en a manqué.
const VINGT_CINQ_JOURS_MS = 25 * UN_JOUR * 1000;
const UN_MOIS_ET_PLUS_MS = 32 * UN_JOUR * 1000;
// Plusieurs gestes de suite partent ensemble, et ce que rend un relais se lit d'un coup.
const REUNIR_MS = 2000;
const TOUT_LIRE_MS = 300;
// Un fichier que les relais n'ont plus : au bout de ce temps, l'appareil le redemande.
const SANS_NOUVELLES_MS = 45_000;
// Un mot chiffré tient dans un événement de 64 Ko, et un fichier dans un million d'octets.
const DANS_UN_MOT = 40_000;
const DANS_UN_FICHIER = 900_000;

const octetsDe = (texte: string): number => new TextEncoder().encode(texte).length;
const fin = (texte: string): string => texte.slice(-10);

type Part = Partial<ClasseGardee>;
/// Ce qu'une personne a fait dans une classe et que ses autres appareils n'apprennent que d'elle : une marque
/// courte, et la part de la classe qui le dit. Un responsable écrit le reste à tous les responsables, lui compris.
function sesGestes(c: Part, role = c.role): [marque: string, la: Part][] {
  const lus = (c.messages ?? []).filter((m) => !m.nouveau).map((m): [string, Part] => [`m${m.quand}${fin(m.de)}`, { messages: [m] }]);
  if (role !== 'apprenant') {
    const invitations = (c.invitations ?? []).map((i): [string, Part] => [`i${fin(i.jeton)}`, { invitations: [i] }]);
    const eteint = c.questionnaireEteint;
    return [...lus, ...invitations, ...(eteint ? [[`q${fin(eteint)}`, { questionnaireEteint: eteint }] as [string, Part]] : [])];
  }
  return [
    ...lus,
    ...(c.nom ? [[`n${fin(c.nom)}`, { nom: c.nom }] as [string, Part]] : []),
    ...(c.presences ?? []).map((p): [string, Part] => [`p${fin(p.presence)}`, { presences: [p] }]),
    ...(c.justifications ?? []).map((j): [string, Part] => [`j${j.quand}`, { justifications: [j] }]),
    ...(c.documents ?? []).flatMap((d): [string, Part][] => [
      ...(d.lu ? [[`l${fin(d.id)}`, { documents: [d] }] as [string, Part]] : []),
      ...(d.signature ? [[`s${fin(d.signature.texte)}`, { documents: [d] }] as [string, Part]] : []),
    ]),
    ...(c.demandesSuivies ?? []).flatMap((d): [string, Part][] => (d.reponse ? [[`r${fin(d.reponse.texte)}`, { demandesSuivies: [d] }]] : [])),
    ...(c.maRecherche?.points ?? []).map((p): [string, Part] => [`t${fin(p.texte)}`, { maRecherche: { points: [p] } }]),
  ];
}
/// Plusieurs parts en une. La même chose, deux fois, n'y est qu'une.
function ensemble(parts: Part[]): Part {
  const la: Record<string, unknown> = {};
  const points = parts.flatMap((p) => p.maRecherche?.points ?? []);
  for (const part of parts) for (const [champ, x] of Object.entries(part)) la[champ] = Array.isArray(x) ? [...new Set([...((la[champ] as unknown[]) ?? []), ...x])] : x;
  return points.length ? { ...la, maRecherche: { points } } : la;
}

const socle = ({ code, secrets, role, porte, passations, fil, acceptation, demande }: ClasseGardee): ClasseGardee => ({ code, secrets, role, porte, passations, fil, acceptation, demande });
/// Une classe trop longue pour un fichier, en plusieurs parts. Chacune dit de quoi l'ouvrir : elles arrivent dans
/// n'importe quel ordre.
function enParts(la: Part): Part[] {
  if (!la.porte || octetsDe(JSON.stringify(la)) <= DANS_UN_FICHIER) return [la];
  const base = socle(la as ClasseGardee);
  const debut = octetsDe(JSON.stringify(base));
  const parts: Record<string, unknown>[] = [];
  let poids = Infinity;
  const ajouter = (champ: string, x: unknown, enListe: boolean) => {
    const sien = octetsDe(JSON.stringify(x));
    if (poids + sien > DANS_UN_FICHIER) {
      parts.push({ ...base });
      poids = debut;
    }
    const part = parts[parts.length - 1];
    if (enListe) ((part[champ] ??= []) as unknown[]).push(x);
    else part[champ] = x;
    poids += sien;
  };
  for (const [champ, x] of Object.entries(la)) {
    if (champ in base) continue;
    if (Array.isArray(x)) for (const un of x) ajouter(champ, un, true);
    else ajouter(champ, x, false);
  }
  return parts as Part[];
}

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
  const direLaClasse = async (code: string, classe: Part, entiere?: true) => {
    const la = aPartager(classe);
    if (octetsDe(JSON.stringify(la)) <= DANS_UN_MOT) return dire({ t: 'classe', code, entiere, la });
    const fichiers: string[] = [];
    for (const part of enParts(la)) {
      const octets = await serrer(JSON.stringify(part));
      const fichier = coeur.nouveau_fichier('classe.json.gz', 'application/gzip', octets);
      await confierLeFichier(coeur, relais, fichier, octets);
      fichiers.push(fichier);
    }
    if (!arrete) dire({ t: 'classe', code, entiere, fichiers });
  };
  /// Celui qui vient de recevoir la classe suit aussi l'appel qui s'y fait.
  const direSonAppel = (code: string) => {
    const garde = appelGarde(code);
    if (garde) dire({ t: 'appel', code, journal: garde.journal, secret: garde.secret });
  };
  /// La première chose que les autres appareils ne savent pas.
  const aDire = (): (() => void | Promise<void>) | undefined => {
    const { gestes } = connu();
    const derniere = lire<string>('derniere-classe');
    const siennes = [...classes()].sort((a, b) => Number(b.code === derniere) - Number(a.code === derniere));
    const quittee = Object.keys(gestes).find((code) => !siennes.some((c) => c.code === code));
    if (quittee) {
      return () => {
        dire({ t: 'quittee', code: quittee });
        noter((c) => {
          delete c.gestes[quittee];
          c.quittees[quittee] = Date.now();
        });
      };
    }
    for (const classe of siennes) {
      const { code } = classe;
      // La copie d'une classe dont la base n'est pas encore relue ne dit pas tout.
      if (classe.enBase || ratees.has(code)) continue;
      const tous = sesGestes(classe);
      const connus = gestes[code] && new Set(gestes[code]);
      const neufs = connus ? tous.filter(([marque]) => !connus.has(marque)) : undefined;
      if (neufs && !neufs.length) continue;
      return async () => {
        const quand = Date.now();
        try {
          await direLaClasse(code, neufs ? ensemble(neufs.map(([, la]) => la)) : classe, neufs ? undefined : true);
        } catch (e) {
          console.error(e);
          ratees.add(code);
          return;
        }
        if (arrete) return;
        if (!neufs) direSonAppel(code);
        noter((c) => {
          c.gestes[code] = [...new Set([...(c.gestes[code] ?? []), ...tous.map(([marque]) => marque)])];
          if (!neufs) c.entieres[`${code} ${miens().moi}`] = quand;
        });
      };
    }
    return undefined;
  };
  let parle = false;
  let prevu: ReturnType<typeof setTimeout> | undefined;
  const toutDire = async () => {
    clearTimeout(prevu);
    prevu = undefined;
    if (parle) return;
    parle = true;
    for (let suite = aDire(); suite && !arrete; suite = aDire()) await suite();
    parle = false;
  };
  const bientot = () => {
    if (!arrete) prevu ??= setTimeout(toutDire, REUNIR_MS);
  };
  const auPlusVite = () => {
    if (document.hidden && prevu) void toutDire();
  };

  const aLire = new Map<string, Recu & { parts?: Part[] }>();
  /// Les classes dont il manque un morceau ici, et depuis quand.
  const manquent = new Map<string, number>();
  const redemandees = new Set<string>();
  /// Ce que la personne a fait dans une classe que cet appareil n'a pas encore.
  const enAvance = new Map<string, Extract<Recu, { t: 'classe' }>>();
  const manque = (code: string) => manquent.has(code) || manquent.set(code, Date.now());

  const attendreLesFichiers = async (id: string, mot: Extract<Recu, { t: 'classe' }>) => {
    manque(mot.code);
    const parts = await Promise.all(
      mot.fichiers!.map((texte) => new Promise<Uint8Array>((ok) => attendreLeFichier(coeur, relais, texte, ok)).then(async (octets) => JSON.parse(await desserrer(octets)) as Part)),
    );
    aLire.set(id, { ...mot, fichiers: undefined, parts });
    lireBientot();
  };
  /// Réunit une part d'une classe à ce qu'on en sait ici. Faux si elle ne suffit pas à l'ouvrir.
  const prendre = async (code: string, la: Part): Promise<boolean> => {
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
    accueillir(unirLesClasses(ctx, ici ?? socle(la as ClasseGardee), la));
    const role = ici?.role ?? la.role;
    noter((c) => {
      c.gestes[code] = [...new Set([...(c.gestes[code] ?? []), ...sesGestes(la, role).map(([marque]) => marque)])];
    });
    for (const [id, mot] of enAvance) if (mot.code === code && enAvance.delete(id)) aLire.set(id, mot);
    return true;
  };
  /// Vrai si le mot a servi, ou ne servira jamais. Sinon, il se relit à l'ouverture suivante.
  const lireUn = async (id: string, mot: Recu & { parts?: Part[] }): Promise<boolean> => {
    const { relie, autres, moi } = miens();
    if (mot.t === 'classe') {
      const { code, de, quand } = mot;
      const { quittees, entieres } = connu();
      // Elle l'a quittée depuis, ou le même appareil l'a redite depuis, en entier.
      if (quand <= (quittees[code] ?? 0) || quand < (entieres[`${code} ${de}`] ?? 0)) return true;
      if (mot.fichiers) {
        void attendreLesFichiers(id, mot).catch((e) => console.error(e));
        return false;
      }
      for (const la of mot.parts ?? [mot.la ?? {}]) {
        if (await prendre(code, la)) continue;
        manque(code);
        enAvance.set(id, mot);
        return false;
      }
      manquent.delete(code);
      if (mot.entiere) {
        noter((c) => {
          c.entieres[`${code} ${de}`] = quand;
        });
        if (relie && !miens().servi) noterMesAppareils({ ...miens(), servi: true });
      }
    } else if (mot.t === 'quittee') {
      const { code, quand } = mot;
      if (quand <= (connu().quittees[code] ?? 0)) return true;
      noter((c) => {
        c.quittees[code] = quand;
        delete c.gestes[code];
      });
      congedier(code);
    } else if (mot.t === 'redemande') {
      // Celui qui tient la place répond à tous. Un appareil relié ne répond qu'à lui.
      if (relie && mot.de !== autres[0]?.id) return true;
      noter((c) => {
        for (const code of mot.codes ?? Object.keys(c.gestes)) if (code in c.gestes && (c.entieres[`${code} ${moi}`] ?? 0) < mot.quand) c.gestes[code] = null;
      });
    } else if (mot.t === 'principal') {
      const { sorte, navigateur, depuis } = mot;
      if (relie && depuis > (autres[0]?.depuis ?? 0)) noterMesAppareils({ ...miens(), autres: [{ id: mot.de, sorte, navigateur, depuis }] });
    } else if (mot.t === 'parti' && !relie) {
      noterMesAppareils({ ...miens(), autres: autres.filter((a) => a.id !== mot.de) });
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
    bientot();
  };
  const lireBientot = () => {
    lecture ??= setTimeout(toutLire, TOUT_LIRE_MS);
  };
  const recevoir = (mot: Recu, id: string) => {
    const { moi, relie } = miens();
    if (mot.t === 'retire' && mot.appareil === moi && relie) return void seRetirer();
    if (mot.de === moi) return;
    // Un appel n'attend pas son tour, et se relit sans dommage : il n'a pas de place dans `vus`.
    if (mot.t === 'appel' || mot.t === 'lignes') return entendre(mot);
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
    if (!relais.aLu(MON_FIL) || lit || lecture) return;
    const { lu } = connu();
    if (Date.now() - (lu ?? 0) > UN_JOUR * 1000) {
      if (lu && Date.now() - lu > VINGT_CINQ_JOURS_MS) dire({ t: 'redemande' });
      noter((c) => {
        c.lu = Date.now();
        for (const [id, quand] of Object.entries(c.vus)) if (Date.now() - quand > UN_MOIS_ET_PLUS_MS) delete c.vus[id];
      });
    }
    const codes = [...manquent].flatMap(([code, depuis]) => (Date.now() - depuis > SANS_NOUVELLES_MS && !redemandees.has(code) ? [code] : []));
    if (!codes.length) return;
    codes.forEach((code) => redemandees.add(code));
    dire({ t: 'redemande', codes });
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
    ecrire(CLE, null);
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
  }
  bientot();
}

/// Un appareil vient de se relier : toutes les classes repartent, en entier.
export function toutDonner(ctx: Contexte): void {
  noter((c) => {
    c.gestes = {};
  });
  suivreMesAppareils(ctx);
  dispatchEvent(new Event('garde'));
}
