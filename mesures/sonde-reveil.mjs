// Un téléphone endort une page qu'on ne regarde plus, et sa connexion peut mourir sans qu'elle le sache. Au réveil,
// l'app demande au relais s'il est encore là, par une question qui ne ramène rien. Répond-il, et en combien de temps ?
//
// node sonde-reveil.mjs

import { writeFileSync } from 'node:fs';
import { KIND, connexion, etiquette } from './relais.mjs';

const RELAIS = ['nostr.sathoarder.com', 'nos.lol', 'nostr-relay.corb.net', 'nostr-01.yakihonne.com'];
const QUESTIONS = {
  'aucun événement demandé': () => ({ kinds: [KIND], limit: 0 }),
  'une étiquette que personne n’utilise': () => ({ kinds: [KIND], '#x': [etiquette()], limit: 1 }),
};
const FOIS = 4;
const TROP_MS = 5_000;

function demander(ws, id, filtre) {
  const debut = performance.now();
  let recus = 0;
  return new Promise((ok) => {
    const finir = (reponse) => {
      clearTimeout(tard);
      ws.off('message', lire);
      ws.send(JSON.stringify(['CLOSE', id]));
      ok({ reponse, recus, ms: Math.round(performance.now() - debut) });
    };
    const tard = setTimeout(() => finir('rien'), TROP_MS);
    const lire = (m) => {
      const [sorte, a] = JSON.parse(String(m));
      if (a !== id) return;
      if (sorte === 'EVENT') recus++;
      else finir(sorte);
    };
    ws.on('message', lire);
    ws.send(JSON.stringify(['REQ', id, filtre]));
  });
}

const resultats = {};
await Promise.all(
  RELAIS.map(async (hote) => {
    const { ws, notices } = await connexion(hote);
    resultats[hote] = {};
    for (const [nom, filtre] of Object.entries(QUESTIONS)) {
      resultats[hote][nom] = [];
      for (let n = 0; n < FOIS; n++) resultats[hote][nom].push(await demander(ws, `la${n}${nom.length}`, filtre()));
    }
    resultats[hote].notices = notices;
    ws.close();
  }),
);
for (const hote of RELAIS) {
  for (const nom of Object.keys(QUESTIONS)) {
    console.log(`${hote}, ${nom} : ${resultats[hote][nom].map((f) => `${f.reponse} ${f.ms} ms${f.recus ? `, ${f.recus} reçus` : ''}`).join(' ; ')}`);
  }
  if (resultats[hote].notices.length) console.log(`  ${resultats[hote].notices.join(' ; ')}`);
}
const jour = new Date().toISOString().slice(0, 10);
writeFileSync(new URL(`./resultats/reveil-${jour}.json`, import.meta.url), `${JSON.stringify(Object.fromEntries(RELAIS.map((h) => [h, resultats[h]])), null, 1)}\n`);
