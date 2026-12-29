// Un petit relais Nostr, pour que les appareils se parlent pendant les tests, sans dépendre
// des relais publics. Il vérifie chaque événement comme un vrai relais, garde ce qu'il reçoit
// jusqu'à son expiration (NIP-40), et sert les filtres dont Opn-Link a besoin, le plus récent
// d'abord, comme les vrais.
// Avec { refuser: true }, il sert les lectures et refuse toute écriture, comme relay.froth.zone
// le 15 novembre 2026 (docs/mesures.md). Un test qui vit à une autre date lui donne son horloge :
// sinon une annonce qui dure un jour paraît expirée dès le lendemain du jour simulé. Avec
// { reponseMs }, il prend son temps pour répondre, comme un relais à l'autre bout d'Internet. Un test
// change trois choses en cours de route : « lectureMs » retarde ce que le relais gardait, pour toutes les
// demandes ou selon leurs filtres, « auPlus » est le nombre d'événements qu'il rend à une demande, et « tait »
// dit lesquels il garde sans répondre qu'il les a.
//
// node outils/relais.mjs [port]  le lance seul ; sinon les tests appellent lancerRelais().

import { WebSocket, WebSocketServer } from 'ws';
import { verifyEvent } from 'nostr-tools/pure';
import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const expiration = (e) => Number(e.tags.find((t) => t[0] === 'expiration')?.[1] ?? Infinity);

const aUneEtiquette = (e, nom, voulues) => !voulues || e.tags.some((t) => t[0] === nom && voulues.includes(t[1]));
const correspond = (filtre, e) =>
  (!filtre.ids || filtre.ids.includes(e.id)) &&
  (!filtre.kinds || filtre.kinds.includes(e.kind)) &&
  (!filtre.authors || filtre.authors.includes(e.pubkey)) &&
  (!filtre.since || e.created_at >= filtre.since) &&
  (!filtre.until || e.created_at <= filtre.until) &&
  aUneEtiquette(e, 'x', filtre['#x']) &&
  aUneEtiquette(e, 'd', filtre['#d']);

// Un événement de sorte 30000 à 39999 a une adresse : sa sorte, son auteur et son étiquette `d`. Le relais
// n'en garde que le plus récent (NIP-01).
const adresse = (e) => (e.kind >= 30_000 && e.kind < 40_000 ? `${e.kind} ${e.pubkey} ${e.tags.find((t) => t[0] === 'd')?.[1] ?? ''}` : undefined);
const passeAvant = (a, b) => a.created_at > b.created_at || (a.created_at === b.created_at && a.id < b.id);

export async function lancerRelais(port = 0, { refuser = false, horloge = Date.now, reponseMs = 0 } = {}) {
  const serveur = new WebSocketServer({ host: '127.0.0.1', port });
  await new Promise((ok) => serveur.on('listening', ok));
  const gardes = [];
  const abonnements = new Map();
  const refuses = [];
  // Pour chaque connexion, le nombre d'événements reçus : on y voit qui insiste après un refus. Et
  // pour chaque étiquette, combien sont venus, et combien ont attendu leur réponse ensemble, au plus.
  const connexions = [];

  serveur.on('connection', (ws) => {
    const siens = new Map();
    const connexion = { evenements: 0, etiquettes: new Map() };
    connexions.push(connexion);
    abonnements.set(ws, siens);
    ws.on('close', () => abonnements.delete(ws));
    ws.on('message', (brut) => {
      let message;
      try {
        message = JSON.parse(brut.toString());
      } catch {
        return ws.send(JSON.stringify(['NOTICE', 'JSON illisible']));
      }
      const [sorte, ...reste] = message;
      if (sorte === 'EVENT') {
        const [e] = reste;
        connexion.evenements++;
        const etiquette = e?.tags?.find(([t]) => t === 'x')?.[1];
        const suivi = connexion.etiquettes.get(etiquette) ?? { venus: 0, enCours: 0, ensemble: 0 };
        connexion.etiquettes.set(etiquette, suivi);
        suivi.venus++;
        suivi.ensemble = Math.max(suivi.ensemble, ++suivi.enCours);
        const repondre = (accepte, raison = '') => {
          const partir = () => {
            suivi.enCours--;
            if (!relais.tait(e)) ws.send(JSON.stringify(['OK', e?.id ?? '', accepte, raison]));
          };
          if (reponseMs) setTimeout(partir, reponseMs);
          else partir();
        };
        if (refuser) return repondre(false, 'blocked: écriture fermée');
        if (!verifyEvent(e)) {
          refuses.push(e);
          return repondre(false, 'invalid: signature');
        }
        if (expiration(e) * 1000 < horloge()) return repondre(false, 'invalid: expiré');
        if (!gardes.some((g) => g.id === e.id)) {
          const deja = adresse(e) ? gardes.findIndex((g) => adresse(g) === adresse(e)) : -1;
          // La réponse de trois des quatre relais mesurés (docs/mesures.md).
          if (deja >= 0 && passeAvant(gardes[deja], e)) return repondre(false, 'replaced: have newer event');
          if (deja >= 0) gardes.splice(deja, 1);
          gardes.push(e);
        }
        repondre(true);
        for (const [client, subs] of abonnements) {
          for (const [id, filtres] of subs) {
            if (filtres.some((f) => correspond(f, e))) client.send(JSON.stringify(['EVENT', id, e]));
          }
        }
      } else if (sorte === 'REQ') {
        const [id, ...filtres] = reste;
        siens.set(id, filtres);
        const rendre = () => {
          const maintenant = horloge() / 1000;
          const rendus = gardes.toReversed().filter((e) => expiration(e) > maintenant && filtres.some((f) => correspond(f, e)));
          rendus.sort((a, b) => b.created_at - a.created_at);
          for (const e of rendus.slice(0, relais.auPlus)) ws.send(JSON.stringify(['EVENT', id, e]));
          ws.send(JSON.stringify(['EOSE', id]));
        };
        const attente = typeof relais.lectureMs === 'function' ? relais.lectureMs(filtres) : relais.lectureMs;
        if (attente) setTimeout(rendre, attente);
        else rendre();
      } else if (sorte === 'CLOSE') {
        siens.delete(reste[0]);
      }
    });
  });

  let arrete = false;
  const relais = {
    url: `ws://127.0.0.1:${serveur.address().port}`,
    gardes,
    refuses,
    connexions,
    lectureMs: 0,
    auPlus: 500,
    tait: () => false,
    fermer: () => new Promise((ok) => {
      if (arrete) return ok();
      arrete = true;
      for (const c of serveur.clients) c.terminate();
      serveur.close(() => ok());
    }),
  };
  return relais;
}

// Un relais mort : il coupe chaque connexion dès qu'elle arrive, et compte les tentatives.
export async function lancerRelaisMort(port = 0) {
  let tentatives = 0;
  const serveur = createNetServer((socket) => {
    tentatives++;
    socket.destroy();
  });
  await new Promise((ok) => serveur.listen(port, '127.0.0.1', ok));
  return {
    url: `ws://127.0.0.1:${serveur.address().port}`,
    get tentatives() {
      return tentatives;
    },
    fermer: () => new Promise((ok) => serveur.close(() => ok())),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const relais = await lancerRelais(Number(process.argv[2] ?? 7447));
  console.log(`Relais local : ${relais.url}`);
}

// Une passerelle vers un relais, que les tests coupent et rétablissent : c'est le réseau d'un
// téléphone. Elle n'accepte la connexion qu'une fois le relais joint, comme un vrai réseau :
// un relais tombé derrière elle reste injoignable, au lieu de s'ouvrir puis se fermer aussitôt.
// Retardée, elle ne joint le relais qu'au bout du délai : un relais lent, ou une connexion que le
// navigateur fait attendre. Muettes, ses connexions ne portent plus rien, et personne ne le dit : c'est ce que
// retrouve un téléphone qui a dormi. Celles qui s'ouvrent ensuite passent.
export async function lancerPasserelle(vers) {
  const http = createServer();
  const serveur = new WebSocketServer({ noServer: true });
  await new Promise((ok) => http.listen(0, '127.0.0.1', ok));
  let coupee = false;
  let retard = 0;
  const liaisons = new Set();
  http.on('upgrade', (requete, socket, tete) => setTimeout(() => {
    if (coupee || socket.destroyed) return socket.destroy();
    const relais = new WebSocket(vers);
    relais.on('error', () => socket.destroy());
    relais.once('open', () => {
      if (coupee) {
        relais.terminate();
        return socket.destroy();
      }
      serveur.handleUpgrade(requete, socket, tete, (client) => {
        const liaison = { client, relais, muette: false };
        liaisons.add(liaison);
        client.on('error', () => {});
        relais.on('message', (m) => !liaison.muette && client.readyState === 1 && client.send(m.toString()));
        client.on('message', (m) => relais.readyState === 1 && relais.send(m.toString()));
        const fermer = () => {
          liaisons.delete(liaison);
          client.terminate();
          relais.terminate();
        };
        client.on('close', fermer);
        relais.on('close', fermer);
      });
    });
  }, retard));
  return {
    url: `ws://127.0.0.1:${http.address().port}`,
    couper: () => {
      coupee = true;
      for (const l of liaisons) {
        l.client.terminate();
        l.relais.terminate();
      }
    },
    retablir: () => {
      coupee = false;
    },
    retarder: (ms) => {
      retard = ms;
    },
    rendreMuettes: () => {
      for (const l of liaisons) {
        l.muette = true;
        l.client.pause();
      }
    },
    fermer: () => new Promise((ok) => {
      for (const l of liaisons) {
        l.client.terminate();
        l.relais.terminate();
      }
      http.closeAllConnections();
      http.close(ok);
    }),
  };
}
