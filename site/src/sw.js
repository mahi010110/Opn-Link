// Le service worker garde le site sur l'appareil : il s'ouvre ensuite sans réseau.
// La construction remplace la version et les listes de fichiers. La version change dès qu'un
// fichier gardé change, et l'ancienne réserve s'efface.

const CACHE = 'opn-link-__VERSION__';
const POUR_TOUS = __POUR_TOUS__;
// Le cœur entier et les écrans des responsables : l'appareil d'un apprenant ne les garde pas.
const POUR_LES_RESPONSABLES = __POUR_LES_RESPONSABLES__;
// De quoi lire un PDF et fabriquer celui d'un document signé : gardé avec le premier document.
const POUR_LES_DOCUMENTS = __POUR_LES_DOCUMENTS__;

// Le navigateur a pu garder l'ancien app.js dix minutes, comme GitHub Pages le lui dit : sans
// « no-cache », il entrerait dans la réserve de la nouvelle version.
async function garder(fichiers) {
  const reserve = await caches.open(CACHE);
  const manque = await Promise.all(fichiers.map(async (f) => !(await reserve.match(f))));
  await reserve.addAll(fichiers.filter((_, i) => manque[i]).map((f) => new Request(f, { cache: 'no-cache' })));
}

// Une mise à jour garde aussi ce que l'ancienne réserve gardait pour un responsable, ou pour les
// documents.
async function dejaLa() {
  const [responsable, documents] = await Promise.all(['coeur/entier/opn_core_bg.wasm', 'pdf/pdf.js'].map((f) => caches.match(f)));
  return [...POUR_TOUS, ...(responsable ? POUR_LES_RESPONSABLES : []), ...(documents ? POUR_LES_DOCUMENTS : [])];
}

self.addEventListener('install', (e) => {
  e.waitUntil(dejaLa().then(garder).then(() => self.skipWaiting()));
});

self.addEventListener('message', (e) => {
  if (e.data === 'responsable') e.waitUntil(garder(POUR_LES_RESPONSABLES));
  if (e.data === 'documents') e.waitUntil(garder(POUR_LES_DOCUMENTS));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n.startsWith('opn-link-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const requete = e.request;
  if (requete.method !== 'GET' || new URL(requete.url).origin !== location.origin) return;
  if (requete.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then((gardee) => gardee ?? fetch(requete)));
    return;
  }
  e.respondWith(
    caches.match(requete, { ignoreSearch: true }).then(
      (gardee) =>
        gardee ??
        fetch(requete).then((reponse) => {
          if (reponse.ok) {
            const copie = reponse.clone();
            caches.open(CACHE).then((reserve) => reserve.put(requete, copie));
          }
          return reponse;
        }),
    ),
  );
});
