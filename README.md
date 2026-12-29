# Opn-Link

Opn-Link relie le centre de formation, les formateurs, les apprenants et
leurs tuteurs en entreprise. On y fait l'appel, on y signe les documents,
les responsables y publient leurs annonces, et chaque apprenant peut leur
écrire en privé. L'app est libre et gratuite. Elle n'a pas de serveur : les
données restent sur les appareils, et ce qui doit voyager passe chiffré par
des relais publics.

Le site est en ligne : **https://mahi010110.github.io/Opn-Link/**

![Six écrans du téléphone : l'appel ouvert, la signature en visant le QR, la clôture par le formateur, « En règle » en sombre, un message privé, « Mes présences »](docs/images/telephone.png)

## L'essayer seul, dans un navigateur

C'est un prototype : prenez des noms inventés. Chaque onglet ci-dessous joue
un appareil différent.

1. Ouvrez https://mahi010110.github.io/Opn-Link/ et choisissez « Créer une
   classe » : vous êtes le formateur. « Inviter des apprenants » montre le
   code de la classe.
2. Dans un deuxième onglet, ouvrez
   https://mahi010110.github.io/Opn-Link/?appareil=lea, tapez ce code et
   demandez à entrer : vous êtes Léa, une apprenante.
3. Revenez au formateur, et acceptez Léa dans « À suivre ».
4. Lancez l'appel. Il s'ouvre sur ce que voit la salle : un QR et six chiffres,
   sans aucun nom. À l'ordinateur, « Voir les noms » rend la liste au formateur, et
   au téléphone c'est « Liste ».
5. Chez Léa, « Signer ma présence », puis tapez les chiffres.

Les lettres passent par des relais Nostr publics : il faut le réseau, et
quelques secondes parfois.

## Ce que fait l'app

- L'appel en salle. L'écran de la salle montre un QR qui change toutes les
  dix secondes, et jamais un nom. L'apprenant signe en le visant avec son
  téléphone, ou en tapant les six chiffres. Sans réseau, son téléphone
  affiche un QR que le formateur lit avec le sien.
- La feuille de présence. Le formateur la clôt et la signe. Elle ne change
  plus ensuite : une correction s'ajoute et reste visible. Un registre public
  (OpenTimestamps) la date, sans voir aucun nom. Une demi-journée ou un mois
  s'exporte en PDF/A, avec les signatures et de quoi tout vérifier.
- L'écran du jour de l'apprenant répond d'abord à sa question : « Je suis en
  règle ? ». Il montre sa semaine, ses absences, et la seule chose à faire
  maintenant.
- Les absences. L'apprenant les retrouve dans « Mes présences », et les
  justifie, avec une photo ou un PDF s'il en a un. Le motif et le justificatif
  ne partent qu'aux responsables, chiffrés, et sa copie s'efface de son
  téléphone quand ils l'ont reçue.
- Le tuteur en entreprise. Un responsable lui envoie un lien, qui ouvre une
  page sans compte : les présences et les absences de son apprenti, jamais le
  motif. L'apprenant le sait, et le partage s'arrête quand le centre veut.
  Après l'appel, « Prévenir l'entreprise » prépare le mail d'une absence.
- Les annonces de la classe, que l'apprenant lit ou écoute, avec un fichier ou
  un lien, et les messages privés entre un apprenant et ses responsables. Écrits
  le soir, ils n'arrivent qu'à l'ouverture suivante.
- Les documents à signer. Un responsable envoie un PDF à la classe ou à quelques
  apprenants. Chacun le lit jusqu'à la dernière page sur son téléphone, et signe
  d'un dessin, même sans réseau. Le PDF signé garde les octets du PDF envoyé, avec
  une page de signature et de quoi vérifier qui a signé. Un responsable relance
  ceux qui manquent, et contresigne d'un seul dessin. Le chef peut réserver ces
  documents au centre.
- Les demandes. Un responsable demande une attestation, une photo, une taille de
  blouse. Chacun répond depuis son téléphone par un mot, une photo ou un PDF, et
  le responsable voit qui manque, relance, ou redemande ce qui ne va pas.
- La documentation de la classe : des fichiers et des liens, que l'apprenant
  retrouve, cherche et relit sans réseau. Un support peut rester entre
  responsables.
- La recherche de stage ou d'alternance, si le chef la suit. L'apprenant répond de
  temps en temps à quelques questions, et un tableau dit où en est chacun : ceux
  dont on est sans nouvelles, ceux qui bloquent, ceux qui ont trouvé.
- L'identité, si le centre le demande. Un responsable regarde une fois la pièce
  d'identité de chacun, puis vise le QR de son téléphone. Les PDF disent qui l'a
  vérifiée et quand, et rien n'est gardé de la pièce.
- Le bureau du centre. L'app s'y ouvre sur ce qui manque dans toutes ses classes :
  une feuille pas close, une absence pas justifiée, un document pas signé. Chaque
  ligne porte son geste, et une date dit jusqu'à quand tout est complet, avant un
  contrôle. Un nom se trouve même mal écrit.
- Plusieurs classes par téléphone. L'app s'ouvre sur la classe du moment.
- L'ordinateur à côté du téléphone. « Moi » les relie avec un code, sans compte : les
  deux écrans montrent le même nombre, et rien ne part sans un oui. Ce qu'on fait sur l'un
  se retrouve sur l'autre. Le formateur lance l'appel sur son téléphone, et l'ordinateur
  montre le QR à la salle, en grand, sur un second écran ou en bande au-dessus des
  diapositives.
- Un téléphone perdu ne fait pas perdre sa place. Douze mots écrits sur papier la rendent
  sur un autre, avec ses classes, ses messages et ce qu'on a signé. L'ancien s'arrête, et
  les responsables voient que la personne a changé de téléphone.
- Les responsables : un chef, des adjoints, la main qui se passe, et l'état
  de la classe partagé entre eux par des lettres signées.

![L'écran de la salle pendant l'appel](docs/images/salle.png)

## Où en est le projet

Au 29 décembre 2026, le cadrage, la recherche, la conception, les 71
maquettes et les règles sont faits et validés. La première version complète
est construite à environ 80 % : l'appel, la feuille de présence et son PDF, les
classes et les responsables, les annonces, les messages, la justification des
absences, la page du tuteur, les documents à signer, la vérification de
l'identité, les demandes, la documentation, le suivi de la recherche de stage, le
bureau du centre, la phrase de secours et l'ordinateur relié au téléphone marchent de
bout en bout. À la tablette et à l'ordinateur, les responsables ont plusieurs fenêtres
côte à côte. Restent la fermeture d'une classe, et l'app pour ordinateur. L'ordre est
dans [docs/prototype.md](docs/prototype.md).

## Les choix techniques

- Un cœur en Rust, compilé en WebAssembly pour le site. Le même cœur servira
  l'app pour ordinateur, avec Tauri. Il ne lit ni l'horloge, ni le réseau, ni
  le disque : il reçoit l'heure et rend des décisions, ce qui le rend
  testable à l'octet près.
- Pas de serveur à payer. Les lettres passent par des relais Nostr publics,
  choisis après les avoir mesurés, avec des relais de secours. Le protocole
  Nostr est écrit à la main avec k256 : la bibliothèque complète pesait
  1,2 Mo de trop.
- Le chiffrement : P-256 pour signer (ECDSA) et pour la boîte aux lettres
  (ECDH), AES-256-GCM, HKDF et PBKDF2. Une lettre est scellée pour son seul
  destinataire, avec une clé jetable, et chaque événement est signé par une
  clé jetable : un relais ne relie pas deux messages à la même personne.
- Les formats sont décrits à l'octet près dans
  [docs/contrat.md](docs/contrat.md), chacun avec son vecteur de test et un
  numéro de version. Une version future devra toujours lire les anciennes.
- Un site léger. Le premier chargement d'un apprenant pèse 295 Ko
  compressés, pour un plafond de 300 Ko. Le cœur se compile en deux versions :
  celle d'un apprenant laisse de côté ce que seuls les responsables appellent.
  Leurs écrans, la page du tuteur et ce qui lit un PDF se chargent à part.
- Le PDF signé se fabrique sur l'appareil, en Rust, sans service extérieur :
  rien n'est réécrit dans le fichier du centre, et un sceau PAdES montre s'il a
  changé depuis.
- Deux appareils d'une même personne gardent chacun la classe entière, et la réunissent
  sans serveur : l'ordre dans lequel les nouvelles arrivent ne change pas le résultat.
- Le site reste utilisable sans réseau : il s'installe sur l'écran
  d'accueil, et ce qui attend de partir est gardé et dit à l'écran.
- L'accessibilité compte dès les maquettes : texte agrandi à 200 %,
  étiquettes pour les lecteurs d'écran, thème clair et sombre. Le texte
  agrandi est vérifié par le scénario.

## Comment c'est testé

- 189 tests du cœur, lancés en natif puis dans Chromium, en WebAssembly. Les
  formats sont vérifiés contre leurs vecteurs. 65 autres tests portent sur ce qui
  fabrique les PDF. Un programme à part fait relire 25 sortes de documents signés
  par poppler, OpenSSL et pyHanko, et les feuilles de présence par veraPDF.
- Quarante-deux scénarios Playwright jouent la classe de bout en bout, sur plusieurs
  appareils et des relais locaux : 1 314 vérifications. Le plus long crée une
  classe, la rejoint, fait l'appel sur dix appareils, coupe le réseau, décale les
  horloges et essaie de tricher. Les autres jouent le justificatif d'une absence,
  le tuteur, les annonces avec un fichier, les documents à signer et les jours
  d'après, ceux réservés au centre, les feuilles closes et leur PDF, leurs
  corrections, l'appel en deux groupes, l'identité de chacun, les demandes, la
  documentation, le suivi de la recherche, le bureau du centre, ce qui se passe de
  novembre à janvier, les fenêtres côte à côte et le clavier, le retour du
  téléphone, les téléphones qu'on rouvre, le site sans réseau, puis avec une nouvelle
  version, l'app qui ne peut pas s'ouvrir ou rien garder, le téléphone perdu dont on
  reprend la place, et le téléphone et l'ordinateur d'une même personne, dont l'un dort,
  perd le réseau ou se fait retirer.
- Le banc d'essai surveille à chaque écran que le focus ne se perd pas, pour
  qui navigue au clavier ou avec un lecteur d'écran.
- Chaque vérification nouvelle se prouve en cassant exprès ce qu'elle garde,
  dans une copie du site : le scénario doit échouer. Une vérification qui ne
  voit pas son défaut est renforcée.
- Un écran qui change est montré avant et après, sur téléphone et sur
  ordinateur, en clair et en sombre.

## Comment le projet est mené

Rien n'a été codé avant que le produit soit cadré : la recherche sur les
usagers et leurs écrans, le concept, la navigation, les maquettes, puis dix
règles à ne jamais casser, chacune avec la façon de la vérifier
([docs/regles.md](docs/regles.md)). Ce qui dépend d'un service public se
mesure avant d'être décidé ([docs/mesures.md](docs/mesures.md)). Chaque
décision est datée dans [docs/carnet.md](docs/carnet.md), et ce qui reste à
trancher attend dans [docs/questions-ouvertes.md](docs/questions-ouvertes.md),
avec une recommandation.

Le mainteneur conduit le produit : il fixe le cadre et les règles, tranche
les décisions et valide chaque étape. Le code et la documentation sont écrits
avec Claude Code, un agent d'IA, qui suit ces règles
([CLAUDE.md](CLAUDE.md)).

## Lancer le projet

Il faut Rust et Node.js. `npm run classe` demande aussi Playwright et
Chromium.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
(cd opn-link/site && npm install)

cd opn-link/coeur && cargo test
cd ../site && npm run construire && npm run verifier && npm run classe
```

`npm run classe` joue le plus long des scénarios, et range ses captures dans
`site/captures/`. Les quarante et un autres sont dans
[docs/prototype.md](docs/prototype.md), partie « Lancer les tests ».
`node outils/planches.mjs` réunit les captures en planches. Le site construit est
dans `site/dist/`, et se publie sur GitHub Pages à chaque arrivée sur `main`.

## La documentation

- [docs/projet.md](docs/projet.md) : ce que fait l'app, et ce que contient
  la première version
- [docs/conception.md](docs/conception.md) : le concept, « la réponse
  d'abord », et la navigation de chaque interface
- [maquettes/](maquettes/) : les 71 écrans validés, en HTML
- [docs/regles.md](docs/regles.md) : les règles, chacune avec la façon de la
  vérifier
- [docs/ux.md](docs/ux.md) : les exigences d'UX et de design
- [docs/architecture.md](docs/architecture.md) : l'architecture
- [docs/contrat.md](docs/contrat.md) : les formats et leurs vecteurs de test
- [docs/prototype.md](docs/prototype.md) : ce qui est construit, la suite,
  et les choix à valider
- [docs/mesures.md](docs/mesures.md) : les relais, les fichiers,
  l'horodatage, le poids du site, mesurés (les sondes sont dans
  [mesures/](mesures/))
- [docs/recherche/](docs/recherche/) : les recherches faites avant de
  commencer

Opn-Link utilise le matériel de design d'OpenContact, l'app de suivi de la
recherche de stage, le style « Utilitaire 98 ». Ses jetons, ses polices et
ses icônes sont dans [maquettes/kit/](maquettes/kit/), avec les licences des
polices. Les écrans et la navigation sont propres à Opn-Link.

## In English

Opn-Link is a free, serverless app for vocational training centres:
attendance by rotating QR code (it also works offline), signed attendance
sheets exported as PDF/A and dated by a public register, documents to sign,
identity checks done face to face, class announcements, tracked requests, shared
course material, job-search follow-up, private messages, absence reporting, and an
office for the centre that lists what is missing across all its classes. A phone and a
computer can be linked without any account, and a lost phone is recovered with twelve
words on paper. Data stays on the devices and travels end-to-end encrypted through
public Nostr relays. The core is written in Rust and compiled to WebAssembly; the site
is TypeScript without a framework. It is tested by 189 core tests and forty-two
Playwright scenarios (1,314 checks, up to ten devices at once), and every new check is
proven by breaking on purpose what it guards.

## Licence

MIT ou Apache-2.0, au choix, comme Rust et Tauri
([LICENSE-MIT](LICENSE-MIT), [LICENSE-APACHE](LICENSE-APACHE)).
