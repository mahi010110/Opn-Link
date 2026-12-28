// Construit le site dans dist/ : le cœur compilé en WebAssembly, le matériel des maquettes,
// et l'interface en TypeScript. Puis mesure ce que pèse le premier chargement.

import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const COEUR = join(SITE, '..', 'coeur');
const PAPIER = join(SITE, '..', 'papier');
// Le vrai chemin : avant-apres.mjs construit une autre version avec un lien vers ce dossier, et
// esbuild donne aux polices leur adresse d'après lui.
const MAQUETTES = realpathSync(join(SITE, '..', 'maquettes'));
const DIST = join(SITE, 'dist');

if (!existsSync(join(MAQUETTES, 'kit'))) {
  console.error('Le matériel manque : lance « npm install && npm run style » dans maquettes/.');
  process.exit(1);
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

const lancer = (commande, options, cwd) => new Promise((ok, ko) => {
  const fini = (code) => (code === 0 ? ok() : ko(new Error(`${commande} s'est arrêté avec le code ${code}`)));
  spawn(commande, options, { cwd, stdio: 'inherit' }).on('error', ko).on('close', fini);
});
const enWebAssembly = async (dossier, nom, cible, sortie, options = []) => {
  await lancer('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--target-dir', cible, ...options], dossier);
  await lancer('wasm-bindgen', [
    '--target', 'web', '--remove-name-section', '--remove-producers-section',
    '--out-dir', sortie,
    join(cible, 'wasm32-unknown-unknown', 'release', `${nom}.wasm`),
  ], dossier);
  // wasm-bindgen écrit son JavaScript avec ses commentaires : 6 Ko compressés de trop.
  await build({ entryPoints: [join(sortie, `${nom}.js`)], outfile: join(sortie, `${nom}.js`), allowOverwrite: true, format: 'esm', target: 'es2020', minify: true, logLevel: 'warning' });
};
// Le cœur entier sert aux responsables et à l'écran de la salle, le léger aux apprenants et aux
// tuteurs. Chacun a son dossier de construction : cargo donne le même nom aux deux fichiers. Ce qui
// écrit un PDF signé est à part : il ne se charge que pour en faire un.
await Promise.all([
  enWebAssembly(COEUR, 'opn_core', join(COEUR, 'target', 'entier'), join(DIST, 'coeur', 'entier')),
  enWebAssembly(COEUR, 'opn_core', join(COEUR, 'target', 'leger'), join(DIST, 'coeur', 'leger'), ['--no-default-features', '--features', 'site']),
  enWebAssembly(PAPIER, 'opn_papier', join(PAPIER, 'target', 'site'), join(DIST, 'papier')),
]);

// pdf.js montre les documents. Il pèse plus que tout le reste : il se charge avec le premier qu'on
// ouvre. Seul ce que le site appelle part, dans sa version pour les navigateurs plus anciens. Les
// deux polices de symboles et les trois décodeurs servent aux PDF qui n'apportent pas les leurs.
const PDFJS = join(SITE, 'node_modules', 'pdfjs-dist');
await Promise.all(
  [
    ['pdf.js', "export { GlobalWorkerOptions, OPS, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';"],
    ['pdf.worker.js', "import 'pdfjs-dist/legacy/build/pdf.worker.mjs';"],
  ].map(([sortie, contents]) =>
    build({ stdin: { contents, resolveDir: SITE, loader: 'js' }, outfile: join(DIST, 'pdf', sortie), bundle: true, format: 'esm', target: 'es2022', minify: true, logLevel: 'error' }),
  ),
);
const POUR_PDFJS = ['wasm/openjpeg.wasm', 'wasm/jbig2.wasm', 'wasm/qcms_bg.wasm', 'standard_fonts/FoxitSymbol.pfb', 'standard_fonts/FoxitDingbats.pfb'];
const LICENCES = ['LICENSE', 'wasm/LICENSE_OPENJPEG', 'wasm/LICENSE_JBIG2', 'wasm/LICENSE_QCMS', 'standard_fonts/LICENSE_FOXIT'];
for (const f of [...POUR_PDFJS, ...LICENCES]) cpSync(join(PDFJS, f), join(DIST, 'pdf', f));

cpSync(join(MAQUETTES, 'kit'), join(DIST, 'kit'), { recursive: true });
cpSync(join(SITE, 'index.html'), join(DIST, 'index.html'));
const PUBLIC_SANS = join(SITE, 'node_modules', '@fontsource-variable', 'public-sans');
const DECOUPEES = ['latin', 'latin-ext', 'vietnamese'].map((lettres) => `public-sans-${lettres}-wght-normal.woff2`);
for (const f of DECOUPEES) cpSync(join(PUBLIC_SANS, 'files', f), join(DIST, 'polices', f));
cpSync(join(PUBLIC_SANS, 'LICENSE'), join(DIST, 'polices', 'OFL-PublicSans.txt'));
// Les mots de la phrase de secours viennent de ce paquet, sous licence MIT.
cpSync(join(SITE, 'node_modules', '@scure', 'bip39', 'LICENSE'), join(DIST, 'MIT-bip39.txt'));
// Les styles des maquettes et ceux du site, en un seul fichier : neuf demandes de moins. Les
// polices restent à part.
await build({
  stdin: { contents: '@import url("maquettes/style.css");\n@import url("site/src/polices.css");\n@import url("site/src/site.css");', resolveDir: join(SITE, '..'), loader: 'css' },
  bundle: true,
  minify: true,
  outfile: join(DIST, 'style.css'),
  plugins: [{
    name: 'polices',
    setup: (b) => b.onResolve({ filter: /\.woff2$/ }, (a) => ({ path: a.path.startsWith('polices/') ? a.path : relative(MAQUETTES, join(a.resolveDir, a.path)), external: true })),
  }],
  logLevel: 'warning',
});

// Les écrans des responsables et de la salle partent en morceaux à part, chargés quand il le faut :
// un apprenant ne les télécharge pas (docs/regles.md, partie 4).
const { metafile } = await build({
  entryPoints: [join(SITE, 'src', 'main.ts')],
  absWorkingDir: SITE,
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  metafile: true,
  outdir: DIST,
  entryNames: 'app',
  chunkNames: 'morceaux/[name]-[hash]',
  logLevel: 'warning',
});
const morceauDe = (ecran) => Object.keys(metafile.outputs).find((f) => metafile.outputs[f].entryPoint === `src/${ecran}.ts`);
/// Les fichiers que demandent des morceaux du site, en suivant leurs imports.
const demandesPar = (depart, { sauf = [], sortes = ['import-statement', 'dynamic-import'] } = {}) => {
  const vus = new Set();
  const suivre = (f) => {
    if (vus.has(f) || sauf.includes(f)) return;
    vus.add(f);
    metafile.outputs[f].imports.filter((i) => sortes.includes(i.kind)).forEach((i) => suivre(i.path));
  };
  depart.forEach(suivre);
  return [...vus].map((f) => relative('dist', f));
};
const APP = 'dist/app.js';
const ECRANS_DES_RESPONSABLES = ['formateur', 'creer', 'adjoint', 'fenetres', 'bureau', 'base-des-classes', 'salle'].map(morceauDe);

// Les couleurs du manifeste et de l'icône viennent des jetons du matériel, jamais écrites à la main.
const jetons = readFileSync(join(DIST, 'kit', 'styles', 'tokens', 'colors.css'), 'utf8');
const jeton = (nom) => jetons.match(new RegExp(`--${nom}:\\s*(#[0-9A-Fa-f]{6})`))[1];
const [fond, encre, accent, papier] = [jeton('gray-2'), jeton('ink'), jeton('teal'), jeton('gray-1')];

// L'icône : le pictogramme « lien » du matériel, clair sur l'accent. Rendue en PNG par Chromium.
const lien = readFileSync(join(DIST, 'kit', 'assets', 'icons', 'link.svg'), 'utf8').match(/d="([^"]+)"/)[1];
const { chromium } = createRequire(import.meta.url)('playwright');
const navigateur = await chromium.launch();
for (const [nom, taille, part] of [['icone-180', 180, 0.6], ['icone-192', 192, 0.6], ['icone-512', 512, 0.6], ['icone-masquable-512', 512, 0.45]]) {
  const page = await navigateur.newPage({ viewport: { width: taille, height: taille } });
  await page.setContent(`<body style="margin:0"><div style="width:${taille}px;height:${taille}px;background:${accent};display:grid;place-items:center"><svg width="${part * 100}%" height="${part * 100}%" viewBox="0 0 24 24" fill="${papier}" shape-rendering="crispEdges"><path d="${lien}"/></svg></div>`);
  await page.screenshot({ path: join(DIST, `${nom}.png`) });
  await page.close();
}
await navigateur.close();

writeFileSync(join(DIST, 'manifest.webmanifest'), JSON.stringify({
  name: 'Opn-Link',
  short_name: 'Opn-Link',
  lang: 'fr',
  start_url: './index.html',
  scope: './',
  display: 'standalone',
  background_color: fond,
  theme_color: encre,
  icons: [
    { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icone-masquable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));

// Ce que le service worker garde d'avance : de quoi ouvrir chaque écran sans réseau, avec les
// polices et les icônes que l'interface emploie. Le reste se garde en passant.
const source = readdirSync(join(SITE, 'src')).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(SITE, 'src', f), 'utf8')).join('\n');
// Tout nom d'icône cité dans le code, même posé par une condition.
const icones = [...new Set([...source.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]))].filter((n) => existsSync(join(DIST, 'kit', 'assets', 'icons', `${n}.svg`)));
const encoder = (chemin) => chemin.split('/').map(encodeURIComponent).join('/');
// La page du tuteur ne se garde pas : elle s'ouvre depuis un mail, et ne pose rien sur son appareil.
const pourTous = [
  'index.html', ...demandesPar([APP], { sauf: [...ECRANS_DES_RESPONSABLES, morceauDe('tuteur')] }), 'style.css', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png',
  'coeur/leger/opn_core.js', 'coeur/leger/opn_core_bg.wasm',
  ...['IBMPlexMono-Regular', 'IBMPlexMono-Medium', 'IBMPlexMono-SemiBold', 'Silkscreen-Regular'].map((f) => `kit/assets/fonts/${f}.woff2`),
  ...DECOUPEES.map((f) => `polices/${f}`),
  ...icones.map((n) => `kit/assets/icons/${n}.svg`),
];
const pourLesResponsables = ['coeur/entier/opn_core.js', 'coeur/entier/opn_core_bg.wasm', ...demandesPar(ECRANS_DES_RESPONSABLES)].filter((f) => !pourTous.includes(f));
const pourLesDocuments = ['pdf/pdf.js', 'pdf/pdf.worker.js', ...POUR_PDFJS.map((f) => `pdf/${f}`), 'papier/opn_papier.js', 'papier/opn_papier_bg.wasm'];
const version = createHash('sha256');
for (const f of [...pourTous, ...pourLesResponsables, ...pourLesDocuments]) version.update(f).update(readFileSync(join(DIST, f)));
writeFileSync(join(DIST, 'sw.js'), readFileSync(join(SITE, 'src', 'sw.js'), 'utf8')
  .replace('__VERSION__', version.digest('hex').slice(0, 12))
  .replace('__POUR_TOUS__', JSON.stringify(pourTous.map(encoder)))
  .replace('__POUR_LES_RESPONSABLES__', JSON.stringify(pourLesResponsables.map(encoder)))
  .replace('__POUR_LES_DOCUMENTS__', JSON.stringify(pourLesDocuments.map(encoder))));

const poids = (f) => (/\.(woff2|png)$/.test(f) ? statSync(join(DIST, f)).size : gzipSync(readFileSync(join(DIST, f)), { level: 9 }).length);
const somme = (fichiers) => fichiers.reduce((o, f) => o + poids(f), 0);
const ko = (o) => `${(o / 1024).toFixed(1)} Ko`;
const dEmblee = { sortes: ['import-statement'] };
const chargements = {
  'un apprenant': ['leger', [APP]],
  'un responsable': ['entier', [APP, ...['formateur', 'creer', 'adjoint', 'fenetres', 'bureau', 'base-des-classes'].map(morceauDe)]],
};
const lignes = Object.entries(chargements).map(([qui, [version, depart]]) => {
  const parts = {
    'le cœur': somme([`coeur/${version}/opn_core_bg.wasm`, `coeur/${version}/opn_core.js`]),
    "l'interface": somme(demandesPar(depart, dEmblee)),
    'les styles et la page': somme(['style.css', 'index.html']),
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return `  ${`chez ${qui}`.padEnd(20)} ${ko(total)} au premier chargement, sans les polices (${Object.entries(parts).map(([nom, o]) => `${nom} ${ko(o)}`).join(', ')})`;
});
console.log(lignes.join('\n'));
console.log(`  ${'gardé hors ligne'.padEnd(20)} ${ko(somme(pourTous))}, dont les polices et ${icones.length} icônes, ${ko(somme(pourLesResponsables))} de plus chez un responsable, et ${ko(somme(pourLesDocuments))} avec le premier document`);
