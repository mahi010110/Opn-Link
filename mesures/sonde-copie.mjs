// Ce que devient sur les relais une copie qu'une personne se garde pour elle : combien de temps elle
// peut rester, si la version suivante la remplace, et si elle s'efface quand on le demande.
//
// node sonde-copie.mjs            # tout mesurer, et laisser un témoin d'un an
// node sonde-copie.mjs relire     # relire les témoins laissés par les mesures d'avant

import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { KIND, connexion, etiquette, maintenant, texte } from './relais.mjs';

const RELAIS = ['nostr.sathoarder.com', 'nos.lol', 'nostr-relay.corb.net', 'nostr-01.yakihonne.com'];
// Un événement « adressable » (NIP-01) : le relais ne garde que le dernier d'une même clé et d'un même `d`.
const ADRESSABLES = [30078, 38571];
const UN_JOUR = 86_400;
const DUREES = [30, 180, 366];
const resultats = new URL('./resultats/', import.meta.url);

const signer = (cle, { kind, tags = [], contenu = texte(1_000), quand = maintenant(), jours = 1 }) =>
  finalizeEvent({ kind, created_at: quand, tags: [...tags, ['expiration', String(quand + jours * UN_JOUR)]], content: contenu }, cle);

/// Relit d'une autre connexion, comme le ferait un autre téléphone.
async function relire(hote, filtre) {
  const c = await connexion(hote);
  const lu = await c.lire(filtre);
  c.ws.close();
  return lu.recus;
}

async function durees(hote, c) {
  const tag = etiquette();
  const reponses = {};
  for (const jours of DUREES) {
    const ev = signer(generateSecretKey(), { kind: KIND, tags: [['x', tag]], jours });
    reponses[`${jours} jours`] = { ...(await c.publier(ev)), id: ev.id };
  }
  const lus = new Set((await relire(hote, { kinds: [KIND], '#x': [tag] })).map((e) => e.id));
  return Object.fromEntries(Object.entries(reponses).map(([j, r]) => [j, { ok: r.ok, message: r.message, relu: lus.has(r.id) }]));
}

async function remplacement(hote, c, kind) {
  const cle = generateSecretKey();
  const auteur = getPublicKey(cle);
  const d = etiquette();
  const filtre = { kinds: [kind], authors: [auteur], '#d': [d] };
  const quand = maintenant() - 10;
  const ancienne = signer(cle, { kind, tags: [['d', d]], quand, jours: 180 });
  const suivante = signer(cle, { kind, tags: [['d', d]], quand: quand + 5, jours: 180, contenu: texte(60_000) });
  const resultat = { premiere: await c.publier(ancienne), suivante: await c.publier(suivante) };
  const lus = await relire(hote, filtre);
  resultat.versions = lus.length;
  resultat.derniere = lus.some((e) => e.id === suivante.id);
  const enRetard = await c.publier(ancienne);
  resultat.ancienneRefusee = !enRetard.ok || !(await relire(hote, filtre)).some((e) => e.id === ancienne.id);
  // NIP-09 : l'auteur demande d'effacer.
  const efface = await c.publier(finalizeEvent({ kind: 5, created_at: maintenant(), tags: [['a', `${kind}:${auteur}:${d}`], ['e', suivante.id], ['k', String(kind)]], content: '' }, cle));
  resultat.efface = { ...efface, restent: (await relire(hote, filtre)).length };
  return resultat;
}

/// Le relais rend-il encore ce qui est vieux de N jours ? On ne lit que des notes publiques.
async function anciens(c) {
  const rendus = {};
  for (const jours of [30, 180, 366]) {
    const lu = await c.lire({ kinds: [1], until: maintenant() - jours * UN_JOUR, limit: 3 });
    rendus[`${jours} jours`] = lu.recus.map((e) => new Date(e.created_at * 1000).toISOString().slice(0, 10));
  }
  return rendus;
}

async function temoin(hote, c) {
  const tag = etiquette();
  const quand = maintenant();
  const ev = signer(generateSecretKey(), { kind: KIND, tags: [['x', tag]], contenu: texte(200), quand, jours: 366 });
  const { ok } = await c.publier(ev);
  return { ok, tag, id: ev.id, laisse: new Date(quand * 1000).toISOString() };
}

async function sonder(hote) {
  try {
    const c = await connexion(hote);
    const resultat = { hote, durees: await durees(hote, c), anciens: await anciens(c) };
    for (const kind of ADRESSABLES) resultat[`remplace ${kind}`] = await remplacement(hote, c, kind);
    resultat.temoin = await temoin(hote, c);
    c.ws.close();
    return { ...resultat, notices: c.notices.slice(0, 3) };
  } catch (e) {
    return { hote, erreur: e.message };
  }
}

if (process.argv[2] === 'relire') {
  for (const nom of readdirSync(resultats).filter((f) => f.startsWith('copie-'))) {
    for (const { hote, temoin: t } of JSON.parse(readFileSync(new URL(nom, resultats), 'utf8'))) {
      if (!t?.ok) continue;
      const lus = await relire(hote, { kinds: [KIND], '#x': [t.tag] }).catch(() => undefined);
      console.log(hote.padEnd(24), `laissé le ${t.laisse.slice(0, 10)}`, lus ? (lus.some((e) => e.id === t.id) ? 'encore là' : 'perdu') : 'pas de réponse');
    }
  }
  process.exit(0);
}

const mesures = await Promise.all(RELAIS.map(sonder));
const jour = new Date().toISOString().slice(0, 10);
writeFileSync(new URL(`copie-${jour}.json`, resultats), `${JSON.stringify(mesures, null, 2)}\n`);
for (const m of mesures) console.log(JSON.stringify(m));
process.exit(0);
