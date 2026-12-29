// Un client Nostr réduit à ce dont Opn-Link a besoin : publier, chercher, écouter une étiquette.
// Il passe par deux relais principaux. Tant que moins de deux répondent, il passe aussi par ceux
// de secours. Un relais qui refuse nos messages est écarté dix minutes, sur cet appareil
// (docs/architecture.md, « Les relais par défaut »). Ce qu'aucun relais n'a accepté attend, se
// garde sur l'appareil et repart. Chaque relais qui se connecte reçoit ce qu'il a manqué pendant
// la session : sans ça, un message parti quand un relais était tombé n'existerait que sur l'autre.

export interface EvenementNostr {
  id: string;
  content: string;
  created_at: number;
  tags: string[][];
}

export interface ListeDeRelais {
  principaux: string[];
  secours: string[];
}

/// Où se garde ce qui attend, pour qu'un rechargement de la page ne le perde pas.
export interface GardeDesEnvois {
  lire(): string[];
  ecrire(evenements: string[]): void;
}

interface Envoi {
  texte: string;
  expire: number;
  acceptePar: Set<string>;
}

/// Les morceaux d'un fichier. Un relais en reçoit un à la fois, et commence par ceux que personne
/// n'a encore : ils se répartissent, puis chaque relais finit par tous les avoir. Tout d'un coup,
/// un relais a refusé ensuite toutes nos signatures (docs/mesures.md).
interface Lot {
  morceaux: Map<string, { texte: string; acceptePar: Set<string> }>;
  enRoute: Map<Connexion, string>;
  parti: boolean;
  finir: () => void;
}

interface Ecoute {
  filtre: Record<string, unknown>;
  rappel: (e: EvenementNostr) => void;
}

/// Une page d'une écoute, demandée à un relais. La première reste ouverte, pour ce qui arrive ensuite.
/// `jusqua` borne les suivantes, en secondes.
interface Demande {
  ecoute: string;
  jusqua?: number;
  recus: number;
  plusAncien: number;
}

interface Recherche {
  filtre: Record<string, unknown>;
  trouves: Map<string, EvenementNostr>;
  attendus: Set<Connexion>;
  finis: Set<Connexion>;
  repondu: boolean;
  /// Le délai est passé sans rien trouver : le premier relais qui répond quelque chose suffit.
  prolongee: boolean;
  finir: () => void;
}

const RECONNEXION_MS = 3000;
const DELAI_DE_CONNEXION_MS = 8000;
// Après une série d'échecs, Chromium retarde lui-même chaque connexion d'une à cinq secondes :
// le relais qui a la réponse peut s'ouvrir après le délai d'une recherche.
const RECHERCHE_AU_PLUS_MS = 20_000;
const ECARTE_MS = 10 * 60 * 1000;
// Un téléphone endort la page qu'on ne regarde plus et coupe ses connexions, un réseau en perd, et le navigateur ne le
// dit pas toujours. À une connexion muette, on demande si le relais est encore là. Un des quatre laisse `limit: 0` sans
// réponse. À cette question, ils répondent tous en moins d'un quart de seconde (docs/mesures.md).
const ES_TU_LA = 'es-tu-la';
const QUESTION = JSON.stringify(['REQ', ES_TU_LA, { kinds: [8571], '#x': [ES_TU_LA], limit: 1 }]);
const MUETTE_MS = 30_000;
const SANS_REPONSE_MS = 5000;
// À l'écran, une page regarde l'heure toutes les secondes. Cachée depuis cinq minutes, le navigateur ne la laisse plus
// faire qu'une fois par minute. Un trou plus long : la page dormait.
const SOMMEIL_MS = 5000;
const CACHEE_DEPUIS_MS = 5 * 60 * 1000;
const SOMMEIL_CACHEE_MS = 90_000;
/// Le temps, à l'ouverture ou au réveil, de joindre un relais.
export const JOINDRE_MS = 5000;
const PRINCIPAUX_VOULUS = 2;
const ENVOIS_GARDES = 300;
// Un relais rend d'abord les plus récents, et s'arrête à 500 (docs/mesures.md). Une page plus courte que
// celle-ci est la dernière.
const PAGE_PLEINE = 100;

class Connexion {
  ws?: WebSocket;
  ouverte = false;
  voulue = false;
  ecarteeJusqua = 0;
  /// Les écoutes dont ce relais a rendu tout ce qu'il gardait.
  readonly lues = new Set<string>();
  readonly demandes = new Map<string, Demande>();
  private depuis = 0;
  private reprise?: ReturnType<typeof setTimeout>;
  /// La dernière fois que ce relais a parlé, et l'heure de la question qui attend sa réponse.
  private entendu = 0;
  private question = 0;
  /// La page dormait : ce que ce relais a envoyé pendant ce temps a pu se perdre.
  private dormait = false;

  constructor(
    readonly url: string,
    private readonly relais: Relais,
  ) {}

  get vivante(): boolean {
    return !!this.ws && Date.now() >= this.ecarteeJusqua;
  }

  ouvrir(): void {
    this.voulue = true;
    if (this.ws || this.reprise || Date.now() < this.ecarteeJusqua) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      return this.plusTard();
    }
    this.ws = ws;
    this.relais.enRoute(this);
    // Un relais filtré par le réseau peut laisser la connexion pendue de longues secondes.
    const pendue = setTimeout(() => ws.close(), DELAI_DE_CONNEXION_MS);
    ws.onopen = () => {
      clearTimeout(pendue);
      this.ouverte = true;
      this.depuis = this.entendu = Date.now();
      this.lues.clear();
      this.demandes.clear();
      this.relais.ouverte(this);
    };
    ws.onmessage = (m) => {
      this.entendu = Date.now();
      try {
        this.relais.message(this, JSON.parse(String(m.data)));
      } catch {
        // Un message illisible d'un relais ne change rien chez nous.
      }
    };
    ws.onclose = () => {
      clearTimeout(pendue);
      this.perdue();
    };
  }

  private perdue(): void {
    const attendait = this.question > 0;
    this.ws = undefined;
    this.ouverte = this.dormait = false;
    this.question = 0;
    // La reprise d'abord : sans elle, les secours rouverts aussitôt par fermee() se
    // reconnecteraient en boucle à un relais mort.
    if (attendait) this.rouvrir();
    else this.plusTard();
    this.relais.fermee(this);
  }

  private rouvrir(): void {
    clearTimeout(this.reprise);
    this.reprise = undefined;
    if (this.voulue) this.ouvrir();
    if (!this.ws) this.plusTard();
  }

  /// Une fois par seconde. `reveil` : la page vient de dormir.
  regarder(maintenant: number, reveil: boolean): void {
    if (!this.ouverte) {
      if (reveil && this.reprise) this.rouvrir();
    } else if (!this.question && (reveil || maintenant - this.entendu > MUETTE_MS)) {
      this.dormait = reveil;
      this.question = maintenant;
      this.envoyer(QUESTION);
    } else if (this.question && maintenant - Math.max(this.question, this.entendu) > SANS_REPONSE_MS) {
      // Le navigateur mettrait encore dix secondes à dire la connexion fermée.
      const ws = this.ws!;
      ws.onmessage = ws.onclose = null;
      ws.close();
      this.perdue();
    }
  }

  /// Le relais est là. Il répond dans l'ordre : ce qu'il avait envoyé avant est arrivé.
  repond(): void {
    this.question = 0;
    this.dormait = false;
    this.envoyer(JSON.stringify(['CLOSE', ES_TU_LA]));
  }

  fermer(): void {
    this.voulue = false;
    if (this.ws) this.ws.close();
    else this.relais.oublier(this);
  }

  envoyer(message: string): void {
    if (this.ouverte) this.ws?.send(message);
  }

  ecarter(): void {
    this.ecarteeJusqua = Date.now() + ECARTE_MS;
    this.ws?.close();
  }

  /// Un relais qui ne dit jamais qu'il a fini ne fait pas attendre les autres.
  aLu(ecoute: string): boolean {
    return !this.dormait && (this.lues.has(ecoute) || Date.now() - this.depuis > RECHERCHE_AU_PLUS_MS);
  }

  private plusTard(): void {
    clearTimeout(this.reprise);
    this.reprise = setTimeout(
      () => {
        this.reprise = undefined;
        if (this.voulue) this.ouvrir();
      },
      Math.max(RECONNEXION_MS, this.ecarteeJusqua - Date.now()),
    );
  }
}

export class Relais {
  private principaux: Connexion[];
  private secours: Connexion[];
  private envois = new Map<string, Envoi>();
  private lots = new Set<Lot>();
  private ecoutes = new Map<string, Ecoute>();
  private recherches = new Map<string, Recherche>();
  private vus = new Set<string>();
  private compteur = 0;
  private aGarder = false;
  private aOter?: ReturnType<typeof setTimeout>;
  /// La dernière fois que la page a regardé l'heure, et depuis quand elle est cachée.
  private battu = Date.now();
  private cachee = document.hidden ? Date.now() : Infinity;
  /// La dernière fois qu'un relais était ouvert.
  private joint = Date.now();
  changement: () => void = () => {};

  constructor(
    liste: ListeDeRelais,
    private readonly garde?: GardeDesEnvois,
  ) {
    this.principaux = liste.principaux.map((url) => new Connexion(url, this));
    this.secours = liste.secours.map((url) => new Connexion(url, this));
    for (const texte of garde?.lire() ?? []) this.retenir(texte);
    addEventListener('pagehide', this.oter);
    for (const c of this.principaux) c.ouvrir();
    this.equilibrer();
    setInterval(this.battre, 1000);
    document.addEventListener('visibilitychange', () => {
      this.battre();
      this.cachee = document.hidden ? Date.now() : Infinity;
    });
  }

  private get dormait(): boolean {
    return Date.now() - this.battu > (Date.now() - this.cachee > CACHEE_DEPUIS_MS ? SOMMEIL_CACHEE_MS : SOMMEIL_MS);
  }

  private battre = (): void => {
    const [reveil, maintenant] = [this.dormait, Date.now()];
    this.battu = maintenant;
    if (reveil || this.ouvert) this.joint = maintenant;
    for (const c of this.toutes) c.regarder(maintenant, reveil);
  };

  private get toutes(): Connexion[] {
    return [...this.principaux, ...this.secours];
  }

  get ouvert(): boolean {
    return this.toutes.some((c) => c.ouverte);
  }

  /// Aucun relais n'est ouvert, et ils ont eu le temps de l'être.
  get horsLigne(): boolean {
    return !this.ouvert && Date.now() - this.joint > JOINDRE_MS;
  }

  /// Ce qu'aucun relais n'a encore accepté. Un fichier compte pour un, quel que soit son poids.
  get attend(): number {
    let n = [...this.lots].filter((l) => !l.parti).length;
    for (const e of this.envois.values()) if (!e.acceptePar.size && e.expire > Date.now() / 1000) n++;
    return n;
  }

  /// Les relais de secours servent tant que moins de deux principaux sont en route,
  /// et se referment quand deux principaux répondent.
  private equilibrer(): void {
    if (this.principaux.filter((c) => c.vivante).length < PRINCIPAUX_VOULUS) {
      for (const c of this.secours) c.ouvrir();
    } else if (this.principaux.filter((c) => c.ouverte).length >= PRINCIPAUX_VOULUS) {
      for (const c of this.secours) if (c.voulue) c.fermer();
    }
  }

  enRoute(c: Connexion): void {
    for (const r of this.recherches.values()) if (!r.finis.has(c)) r.attendus.add(c);
  }

  private plusAttendu(r: Recherche, c: Connexion): void {
    if (!r.attendus.delete(c)) return;
    r.finis.add(c);
    if (!r.attendus.size || (r.prolongee && r.trouves.size)) r.finir();
  }

  /// Les recherches en cours n'attendent plus cette connexion.
  oublier(c: Connexion): void {
    for (const r of [...this.recherches.values()]) this.plusAttendu(r, c);
  }

  ouverte(c: Connexion): void {
    for (const id of this.ecoutes.keys()) this.demander(c, id);
    for (const [id, r] of this.recherches) c.envoyer(JSON.stringify(['REQ', id, r.filtre]));
    const maintenant = Date.now() / 1000;
    for (const e of this.envois.values()) if (e.expire > maintenant && !e.acceptePar.has(c.url)) c.envoyer(`["EVENT",${e.texte}]`);
    this.nourrir(c);
    this.equilibrer();
    this.changement();
  }

  fermee(c: Connexion): void {
    for (const lot of this.lots) lot.enRoute.delete(c);
    // D'abord les secours, pour qu'une recherche en cours les attende avant de conclure.
    this.equilibrer();
    if (!c.ws) this.oublier(c);
    this.changement();
  }

  message(c: Connexion, [sorte, a, b, raison]: [string, string, unknown, unknown]): void {
    if (a === ES_TU_LA && sorte !== 'EVENT') return c.repond();
    const recherche = this.recherches.get(a);
    const demande = c.demandes.get(a);
    if (recherche && sorte === 'EVENT') {
      const e = b as EvenementNostr;
      recherche.trouves.set(e.id, e);
    } else if (recherche && (sorte === 'EOSE' || sorte === 'CLOSED')) {
      if (sorte === 'EOSE') recherche.repondu = true;
      this.plusAttendu(recherche, c);
    } else if (demande && sorte === 'EOSE') {
      this.pageLue(c, a, demande);
    } else if (sorte === 'OK') {
      // Un relais qui a déjà l'événement répond « duplicate: », parfois avec false. S'il a une version plus
      // récente du même morceau de coffre, il répond « replaced: » : il a mieux, on ne l'écarte pas.
      if (b === true || /^(duplicate|replaced):/.test(String(raison))) this.accepte(a, c);
      else c.ecarter();
    } else if (demande && sorte === 'EVENT') {
      const e = b as EvenementNostr;
      demande.recus++;
      demande.plusAncien = Math.min(demande.plusAncien, e.created_at);
      if (this.vus.has(e.id)) return;
      this.vus.add(e.id);
      this.ecoutes.get(demande.ecoute)?.rappel(e);
    }
  }

  private demander(c: Connexion, ecoute: string, jusqua?: number): void {
    if (!c.ouverte) return;
    const { filtre } = this.ecoutes.get(ecoute)!;
    const id = `${ecoute}${++this.compteur}`;
    c.demandes.set(id, { ecoute, jusqua, recus: 0, plusAncien: Infinity });
    c.envoyer(JSON.stringify(['REQ', id, jusqua === undefined ? filtre : { ...filtre, until: jusqua }]));
  }

  private abandonner(c: Connexion, id: string): void {
    c.demandes.delete(id);
    c.envoyer(JSON.stringify(['CLOSE', id]));
  }

  private pageLue(c: Connexion, id: string, { ecoute, jusqua = Infinity, recus, plusAncien }: Demande): void {
    if (jusqua !== Infinity) this.abandonner(c, id);
    // Un relais qui rend plus récent que ce qu'on demande rendrait la même page sans fin.
    if (recus < PAGE_PLEINE || plusAncien > jusqua) c.lues.add(ecoute);
    // La seconde du plus ancien peut continuer sur la page suivante. Si elle remplit toute une page,
    // on passe à celle d'avant.
    else this.demander(c, ecoute, plusAncien === jusqua ? plusAncien - 1 : plusAncien);
  }

  private accepte(id: string, c: Connexion): void {
    for (const lot of this.lots) if (lot.morceaux.has(id)) return this.morceauAccepte(lot, id, c);
    const envoi = this.envois.get(id);
    if (!envoi || envoi.acceptePar.has(c.url)) return;
    const attendait = !envoi.acceptePar.size;
    envoi.acceptePar.add(c.url);
    if (!attendait) return;
    this.aOter ??= setTimeout(this.oter, 200);
    this.changement();
  }

  /// Ce qui est parti quitte la liste, au plus tard quand la page se ferme : il repartirait à l'ouverture suivante.
  private oter = (): void => {
    if (!this.aOter) return;
    clearTimeout(this.aOter);
    this.aOter = undefined;
    this.ecrireLaListe();
  };

  private retenir(texte: string): string {
    const e = JSON.parse(texte);
    const expire = Number(e.tags?.find((t: string[]) => t[0] === 'expiration')?.[1] ?? Infinity);
    if (!this.envois.has(e.id)) this.envois.set(e.id, { texte, expire, acceptePar: new Set() });
    for (const [id, envoi] of this.envois) {
      if (this.envois.size <= ENVOIS_GARDES) break;
      if (envoi.acceptePar.size || envoi.expire <= Date.now() / 1000) this.envois.delete(id);
    }
    return e.id;
  }

  /// Ce qui part d'un coup n'écrit la liste qu'une fois, avant que la page puisse se fermer.
  private garder(): void {
    if (this.aGarder) return;
    this.aGarder = true;
    queueMicrotask(() => {
      this.aGarder = false;
      this.ecrireLaListe();
    });
  }
  private ecrireLaListe(): void {
    const maintenant = Date.now() / 1000;
    this.garde?.ecrire([...this.envois.values()].filter((e) => !e.acceptePar.size && e.expire > maintenant).map((e) => e.texte));
  }

  publier(evenement: string): void {
    this.retenir(evenement);
    this.garder();
    for (const c of this.toutes) c.envoyer(`["EVENT",${evenement}]`);
    this.changement();
  }

  /// Confie les morceaux d'un fichier aux relais. La promesse se tient quand chacun est chez au
  /// moins l'un d'eux. Sans réseau, ils attendent, le temps de la page : c'est à celui qui envoie
  /// de garder le fichier, et de recommencer s'il n'est pas parti.
  confier(evenements: string[]): Promise<void> {
    return new Promise((finir) => {
      const morceaux: Lot['morceaux'] = new Map(evenements.map((texte) => [JSON.parse(texte).id, { texte, acceptePar: new Set() }]));
      this.lots.add({ morceaux, enRoute: new Map(), parti: false, finir });
      for (const c of this.toutes) this.nourrir(c);
      this.changement();
    });
  }

  private nourrir(c: Connexion): void {
    if (!c.ouverte) return;
    for (const lot of this.lots) {
      if (lot.enRoute.has(c)) continue;
      const enRoute = new Set(lot.enRoute.values());
      const manquants = [...lot.morceaux].filter(([, m]) => !m.acceptePar.has(c.url));
      const suivant = manquants.find(([id, m]) => !m.acceptePar.size && !enRoute.has(id)) ?? manquants[0];
      if (!suivant) continue;
      lot.enRoute.set(c, suivant[0]);
      c.envoyer(`["EVENT",${suivant[1].texte}]`);
    }
  }

  private morceauAccepte(lot: Lot, id: string, c: Connexion): void {
    lot.morceaux.get(id)!.acceptePar.add(c.url);
    if (lot.enRoute.get(c) === id) lot.enRoute.delete(c);
    const morceaux = [...lot.morceaux.values()];
    // Un relais principal tombé reprend le lot en revenant : c'est là que les autres cherchent.
    if (this.principaux.every((p) => morceaux.every((m) => m.acceptePar.has(p.url)))) this.lots.delete(lot);
    this.nourrir(c);
    if (lot.parti || !morceaux.every((m) => m.acceptePar.size)) return;
    lot.parti = true;
    lot.finir();
    this.changement();
  }

  /// Ce que les relais gardent pour un filtre. La recherche attend chaque relais en service, même
  /// entre deux tentatives : un relais qui répond vite et n'a rien ne doit pas faire conclure
  /// « rien » avant celui qui a la réponse. Au bout du délai, elle rend ce qu'elle a trouvé ; sans
  /// rien, elle attend encore les relais en route, vingt secondes au plus en tout. Elle rend
  /// l'erreur « sans-reseau » si aucun relais n'a répondu.
  chercher(filtre: Record<string, unknown>, delaiMs = 6000): Promise<EvenementNostr[]> {
    return new Promise((ok, refus) => {
      const id = `r${++this.compteur}`;
      const recherche: Recherche = {
        filtre,
        trouves: new Map(),
        attendus: new Set(this.toutes.filter((c) => c.voulue && Date.now() >= c.ecarteeJusqua)),
        finis: new Set(),
        repondu: false,
        prolongee: false,
        finir: () => {
          clearTimeout(minuterie);
          if (!this.recherches.delete(id)) return;
          for (const c of this.toutes) c.envoyer(JSON.stringify(['CLOSE', id]));
          if (recherche.repondu) ok([...recherche.trouves.values()]);
          else refus(new Error('sans-reseau'));
        },
      };
      let minuterie = setTimeout(() => {
        if (recherche.trouves.size || !recherche.attendus.size) return recherche.finir();
        recherche.prolongee = true;
        minuterie = setTimeout(recherche.finir, RECHERCHE_AU_PLUS_MS - delaiMs);
      }, delaiMs);
      this.recherches.set(id, recherche);
      if (!recherche.attendus.size) return recherche.finir();
      for (const c of this.toutes) c.envoyer(JSON.stringify(['REQ', id, filtre]));
    });
  }

  ecouter(id: string, filtre: Record<string, unknown>, rappel: (e: EvenementNostr) => void): void {
    this.ecoutes.set(id, { filtre, rappel });
    for (const c of this.toutes) {
      c.lues.delete(id);
      for (const [demande, d] of [...c.demandes]) if (d.ecoute === id) this.abandonner(c, demande);
      this.demander(c, id);
    }
  }

  /// Arrête une écoute.
  taire(id: string): void {
    this.ecoutes.delete(id);
    for (const c of this.toutes) for (const [demande, { ecoute }] of [...c.demandes]) if (ecoute === id) this.abandonner(c, demande);
  }

  /// Tout ce que les relais gardaient pour une écoute est arrivé.
  aLu(ecoute: string): boolean {
    return this.ouvert && !this.dormait && this.toutes.every((c) => !c.ouverte || c.aLu(ecoute));
  }
}
