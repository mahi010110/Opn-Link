# Les mesures du 15 novembre 2026

Faites avant les maquettes, à la demande du mainteneur : « je veux tout
savoir avant les maquettes ». Les sondes sont dans `mesures/` et se relancent
(voir [../mesures/README.md](../mesures/README.md)). Les chiffres bruts sont
dans `mesures/resultats/`.

Une mesure vaut pour le jour où elle a été faite. Les relais publics changent,
il faut les remesurer de temps en temps, comme dans OpenContact.

## Les relais Nostr

Les 7 relais par défaut d'OpenContact, mesurés quatre fois dans
l'après-midi. Pour chacun : écrire un message, le relire depuis une autre
connexion, la taille maximum d'un message, 20 messages d'un coup, et 30
téléphones qui signent en même temps depuis la même adresse Internet, comme
une classe derrière la box d'un centre. Le pays vient de l'adresse IP du
relais (base GeoLite, par le service du RIPE).

| Relais | Pays | Écrit et relu | Taille max | Classe de 30 | Verdict |
|---|---|---|---|---|---|
| nostr.sathoarder.com | France | 4 fois sur 4 | 60 Ko | 30 sur 30 | fiable |
| nos.lol | Allemagne | 4 sur 4 | 60 Ko | 30 sur 30 | fiable |
| nostr-relay.corb.net | États-Unis | 4 sur 4 | 200 Ko | 30 sur 30 | fiable |
| nostr-01.yakihonne.com | Singapour | 4 sur 4 | 60 Ko | 30 sur 30 | fiable |
| nostr.data.haus | Allemagne | 2 sur 4 | 60 Ko | 0 à 30 | instable |
| bucket.coracle.social | États-Unis | 3 sur 4 | 60 Ko | 20 à 30 | instable |
| relay.froth.zone | Finlande | 0 sur 4 | aucune | 0 | en panne |

- Les relais fiables acceptent aussi 20 messages envoyés d'un coup.
- La limite de 60 Ko vient des relais strfry, qui refusent un événement de plus
  de 64 Ko (« event too large »).
- nostr.data.haus a cessé de rendre nos messages, puis a refusé toutes les
  signatures de notre adresse, juste après l'envoi d'un fichier de 1 Mo.
  Quelques minutes plus tard, il acceptait de nouveau les signatures, sans
  toujours rendre ce qu'il avait reçu.
- bucket.coracle.social échoue par moments à ouvrir la connexion.
- relay.froth.zone répond, mais refuse toute écriture (« relay experienced an
  error »).
- À une demande, nostr.sathoarder.com, nos.lol et nostr-01.yakihonne.com
  rendent 500 événements au plus, les plus récents, même quand on en demande
  2 000. nostr-relay.corb.net a rendu les 2 000. Les trois premiers donnent la
  suite quand on redemande ce qui est plus ancien que le dernier reçu. Mesuré
  le 23 décembre 2026.
- Les quatre relais retenus acceptent et rendent un événement qui expire dans
  30, 180 ou 366 jours. Ils rendent aussi des notes publiques vieilles de 366
  jours. Mesuré le 24 décembre 2026, une seule fois.
- Le même jour, un événement de 60 000 caractères d'une sorte « adressable »
  (NIP-01, 30078 et 38571) remplace le précédent sur les quatre : il n'en reste
  qu'un, et l'ancien envoyé de nouveau ne revient pas. Une demande d'effacement
  (NIP-09) ne laisse rien.
- Quand on redonne l'ancien à un relais qui a plus récent, nostr.sathoarder.com,
  nos.lol et nostr-01.yakihonne.com répondent `false`, « replaced: have newer event ».
  nostr-relay.corb.net répond `true`, « duplicate: ». Mesuré le 28 décembre 2026.
- À une question qui ne ramène rien, une étiquette que personne n'emploie, les
  quatre relais répondent en moins de 230 millisecondes. nostr-relay.corb.net ne
  répond pas à une demande de zéro événement (`limit: 0`). Mesuré le 28 décembre
  2026.

Ce qu'on en tire :

- « replaced: » n'est pas un refus : le relais a mieux. L'app ne l'écarte pas ;
- les relais par défaut d'Opn-Link sont nostr.sathoarder.com et nos.lol, en
  Europe, puis nostr-relay.corb.net et nostr-01.yakihonne.com en secours
  (décidé le 15 novembre 2026) ;
- une classe entière qui signe en même temps depuis la même adresse passe ;
- l'app demande la suite tant qu'un relais rend une page pleine. Sans ça, un
  téléphone qui suit dix classes, ou un responsable qui reçoit beaucoup de
  fichiers, manquerait les plus anciens sans le savoir ;
- comme OpenContact, l'app écarte d'elle-même un relais qui refuse ses
  messages ;
- la copie que la phrase de secours retrouve peut rester six mois sur les
  relais, dans un événement qu'on remplace. Une classe d'un an chez un
  apprenant fait 219 Ko, et 33 Ko une fois compressée : elle tient dans un
  événement (calculé le 24 décembre 2026 sur des données inventées). Qu'un
  relais rende encore dans six mois ce qu'il a accepté reste à relire : la
  sonde a laissé un témoin d'un an sur chacun ;
- l'app pose cette question à un relais muet depuis trente secondes, ou quand
  la page se réveille. S'il ne répond pas en cinq secondes, elle rouvre la
  connexion.

## Les gros fichiers

Quatre serveurs Blossom, en déposant un fichier chiffré de 600 Ko puis de
2 Mo :

| Serveur | Réponse |
|---|---|
| blossom.primal.net | refusé, type de fichier non accepté |
| cdn.nostrcheck.me | refusé, type de fichier non reconnu |
| cdn.satellite.earth | refusé, il faut un abonnement |
| blossom.band | refusé, type non accepté, offre payante proposée |

Ce sont des hébergeurs d'images et de vidéos. Ils regardent le type du
fichier, et un fichier chiffré n'en a pas. La liste publique des serveurs
(blossomservers.com) ne se lit qu'avec un navigateur, les autres n'ont pas été
testés.

Par les relais, un fichier chiffré de 1 Mo découpé en 23 morceaux :

| Relais | Envoi | Relecture |
|---|---|---|
| nostr-relay.corb.net | 23 sur 23, en 2 s | identique, en 0,1 s |
| nostr.sathoarder.com | 23 sur 23, en 20 s | identique, en 0,9 s |
| nos.lol | 23 sur 23, en 6,5 s | identique, en 0,8 s |
| nostr.data.haus | 20 sur 23, puis plus de réponse | rien |

Ce qu'on en tire (décidé le 15 novembre 2026, le mainteneur a laissé le
choix) :

- jusqu'à 1 Mo, un fichier passe par les relais, en morceaux répartis entre
  plusieurs relais, et les photos sont compressées avant l'envoi ;
- quand les deux appareils sont connectés en même temps, le fichier passe en
  direct, sans limite ;
- au-delà, un lien vers l'espace où le centre range ses fichiers ;
- les hébergeurs gratuits sans compte (0x0.st, catbox) n'ont pas été retenus :
  ils sont tenus par des particuliers et peuvent fermer ou changer leurs
  règles du jour au lendemain.

## La date des feuilles (OpenTimestamps)

- Dépôt d'une empreinte : les 4 serveurs testés répondent, en 0,9 à 1,9 s. Leur
  réponse autorise n'importe quel site à la lire, donc un navigateur peut
  déposer. Il doit envoyer une requête simple : les serveurs ne répondent pas
  aux pré-vérifications des navigateurs.
- Une preuve en attente pèse 584 octets.
- Déposée à 17 h 56 (heure de Paris), la preuve avait sa transaction Bitcoin à
  18 h 15, et elle était complète au contrôle de 19 h 06, dans les blocs
  975993 et 975994. La preuve complète pèse 2,4 Ko.
- Pour compléter une preuve, il faut relire les serveurs. Un navigateur le
  peut : leur réponse autorise n'importe quel site à la lire. La première sonde
  avait conclu le contraire. Elle demandait une preuve qui n'existait pas
  encore, et ce refus-là ne porte pas l'autorisation : le navigateur le montre
  comme une panne de réseau. Corrigé le 23 décembre 2026.
- Remesuré ce jour-là, d'un vrai navigateur ouvert sur la page publiée : les
  trois serveurs de [contrat.md](contrat.md) prennent un dépôt en 0,8 à 1,2 s,
  et répondent 205 à 277 octets. La suite des trois promesses de novembre se
  relit en 0,4 à 1 s, pour 896 à 1 106 octets. Un quatrième serveur,
  `ots.btc.catallaxy.com`, refuse les navigateurs.

## Le poids du cœur dans le navigateur

Compilé en WebAssembly, optimisé pour la taille, puis compressé (gzip) :

| Ce que contient le cœur | Poids compressé |
|---|---|
| le chiffrement (P-256, AES-GCM, HKDF, PBKDF2) | 56 Ko |
| + la signature des événements Nostr, écrite à la main avec k256 | 78 Ko |
| + la bibliothèque Nostr complète (rust-nostr) | 1 279 Ko |
| + la création et la lecture des QR | 163 Ko |
| le téléphone d'un apprenant (chiffrement, Nostr à la main, QR) | 186 Ko |
| + le travail sur les PDF (lopdf), pour les responsables | 486 Ko |

Ce qu'on en tire :

- rust-nostr se compile pour le navigateur, à condition de lui donner une
  horloge, mais il ajoute 1,2 Mo, surtout des tables Unicode pour lire les
  adresses web. Opn-Link écrit lui-même le peu de Nostr dont il a besoin
  (signer, envoyer, lire), avec k256 ;
- le travail sur les PDF ne se charge que chez les responsables.

Mesuré ensuite sur le prototype (16 novembre 2026) :

- le cœur de l'appel, avec ce qu'il expose au navigateur, la signature des
  événements Nostr et le dessin des QR, pèse 116 Ko compressés, et 6 Ko de
  JavaScript autour ;
- le premier chargement chez un apprenant, mesuré dans Chromium, fait 230
  Ko compressés, dont 88 Ko de polices : sous le plafond de 300 Ko
  ([regles.md](regles.md), partie 7). La lecture des QR par la caméra n'y
  est pas encore.

Mesuré le 17 novembre 2026, pour lire les QR avec la caméra : rqrr ajoute
85 Ko compressés au cœur, et le premier chargement d'un apprenant passe à
337 Ko. quircs, un portage en Rust de la bibliothèque quirc, sous licence
MIT, en ajoute 11,5 : le premier chargement reste à 265 Ko.

Mesuré le 22 décembre 2026, pour couper le cœur en deux versions :

- le cœur entier et son JavaScript pèsent 172 Ko compressés. La version d'un
  apprenant ou d'un tuteur, sans ce que seul un responsable appelle, en pèse
  146 ;
- le premier chargement d'un apprenant passe de 292 à 266 Ko, dont 88 Ko de
  polices. Celui d'un responsable fait 226 Ko sans les polices ;
- `wasm-opt`, l'outil de Binaryen qui retasse le WebAssembly, n'aide pas : une
  fois compressé, le cœur pèse 164,5 Ko au mieux, contre 162,3 sans lui ;
- avec les documents, les annonces qui portent un fichier et le premier écran
  complété, le premier chargement d'un apprenant fait 280 Ko, et celui d'un
  responsable 253 Ko sans les polices. Hors ligne, un apprenant garde 385 Ko, un
  responsable 220 de plus, et de quoi lire un PDF en ajoute 965 au premier
  document ;
- GitHub Pages dit au navigateur de garder chaque fichier dix minutes. Une
  mise à jour du site demande donc si le fichier a changé avant de le garder,
  sinon l'ancien `app.js` entrait dans la réserve de la nouvelle version.

Mesuré le 23 décembre 2026, avec la feuille de présence, l'identité et ce que
dit l'app quand elle ne s'ouvre pas : le premier chargement d'un apprenant fait
284 Ko, et celui d'un responsable 278 Ko sans les polices. Hors ligne, un
apprenant garde 392 Ko, un responsable 243 de plus, et de quoi lire et faire un
PDF en ajoute 1 016 au premier document.

Avec les demandes et la documentation, le même jour : 289 Ko chez un apprenant, et
296 Ko sans les polices chez un responsable. Hors ligne, 404 Ko, et 258 de plus
chez un responsable.

Mesuré le 24 décembre 2026, avec le bureau du centre : 298 Ko chez un apprenant, dont
165 pour le cœur et 88 pour les polices. Les polices étaient ce qui pouvait
s'alléger :

- Public Sans vient maintenant en trois fichiers : les lettres du français (26 Ko),
  celles des autres langues d'Europe (18), et celles du vietnamien (8). Le navigateur
  prend les deux derniers quand un nom en a besoin. Comparés lettre par lettre au
  fichier du kit, les trois ont la même version, et ni une forme ni une largeur ne
  change. Le premier chargement d'un apprenant fait 286 Ko ;
- IBM Plex Mono reste entière, 38 Ko. Les fichiers découpés que publie IBM dessinent
  autrement le « r » et l'astérisque. Ceux de Fontsource ont les mêmes formes et
  rendraient 24 Ko de plus, mais la licence de Plex réserve son nom, et un fichier
  modifié n'a pas le droit de le porter ([questions-ouvertes.md](questions-ouvertes.md)) ;
- découper Silkscreen rendrait moins d'1 Ko.

## Un mois de feuilles

Quarante demi-journées de vingt-quatre apprenants, mesurées le 23 décembre 2026
sur la machine de l'environnement cloud :

- un responsable qui rouvre l'app après un mois reçoit les quarante feuilles et
  leurs preuves d'un coup. Tout est vérifié et gardé en 2 secondes, et en 8 dans
  un Chromium ralenti quatre fois, à peu près un téléphone d'entrée de gamme.
  Avant de les revoir, c'était 7 et 30 : chaque signature se vérifiait deux
  fois, et chaque feuille qui arrivait faisait relire toutes les preuves ;
- vérifier une signature prend 1 ms, donc 27 pour une feuille. Compiler les
  courbes elliptiques pour la vitesse gagnerait un tiers, contre 20 Ko de plus :
  l'apprenant dépasserait son plafond de 300 ;
- compiler SHA-256 pour la vitesse ne pèse rien de plus. Ouvrir le code d'une
  classe prend 120 ms au lieu de 155 ;
- le PDF du mois se fait en 0,3 seconde sous Node, et pèse 1 094 Ko.

## Ouvrir l'app avec beaucoup de classes

Mesuré le 24 décembre 2026 dans Chromium, sur la machine de l'environnement cloud, chez
une personne du centre, avec des classes de vingt-cinq apprenants à la fin d'une année
ordinaire. « Au ralenti » veut dire un processeur ralenti quatre fois, à peu près un
ordinateur ou un téléphone d'entrée de gamme :

- avant, dix classes s'ouvraient en 0,85 seconde, et en 3,7 au ralenti. Une seconde de
  calcul passait à vérifier 1 200 signatures que l'appareil avait déjà vérifiées ;
- maintenant, l'appareil les retient ([contrat.md](contrat.md), « Les signatures déjà
  vérifiées »). Dix classes s'ouvrent en 0,24 seconde, et en 0,9 au ralenti. Vingt
  classes en 0,35, et en 1,3 au ralenti ;
- après trois semaines sans ouvrir l'app, il fallait 31 secondes. Les 710 textes que les
  relais allaient effacer repartaient d'un coup, et chaque reçu réécrivait la liste des
  envois et tout l'écran. Ils repartent par paquets de dix, l'écran se dessine une fois
  pour tous, et c'est fini en moins de 5 secondes, sans gêner la page ;
- chez un apprenant, une classe d'une année s'ouvre en 0,05 seconde au lieu de 0,1, et en
  0,3 au lieu de 0,6 avec un processeur ralenti six fois.

La place, avec les mêmes classes : une classe ordinaire fait 609 000 caractères, une
classe à temps plein où l'on écrit beaucoup 2 211 000. localStorage en tient cinq
millions. Y écrire avec sept classes bloquait la page 22 ms à chaque changement, et 187
sur un processeur ralenti six fois. Dans la base du navigateur, une classe ordinaire
entière en prend 1,2, et 7,6 au ralenti. Une page qui se ferme peut encore y écrire ce
qu'un geste vient de faire, mais plus rien une fois l'événement `pagehide` reçu : ce
qu'elle écrit à ce moment-là se perd dans Chromium.

## Le code de la classe, dans le navigateur

Le cœur tire les secrets d'une classe de son code par PBKDF2-SHA-256, 100 000
tours, comme OpenContact. Mesuré le 23 novembre 2026, dans le cœur compilé en
WebAssembly, sous Node, sur la machine de l'environnement cloud : 210 ms par
code, en moyenne sur cinq codes.

L'écran en a besoin pour relire la porte, chaque acceptation et chaque
demande, à chaque dessin. Avec un adjoint, l'écran du formateur recalculait
plusieurs fois par seconde, et la page ne répondait plus. Le cœur garde
maintenant ces secrets le temps de la page : le calcul se fait une fois par
classe, puis il prend 0,1 ms. Sur un vieux téléphone, ce premier calcul sera
plus long : à mesurer sur place.

Mesuré le 24 novembre 2026 dans Chromium, sur la même machine : 140 ms par
code, de 132 à 154 ms sur dix codes. Un téléphone qui suit dix classes
attendrait donc 1,4 s à chaque ouverture, avant le premier écran. Il garde
maintenant les secrets avec chaque classe (`opn-link·secrets·v1`,
[contrat.md](contrat.md)) : le calcul ne se fait qu'une fois, quand on entre
dans la classe.

## Les QR codes

Mesurés sur un ordinateur, avec une correction d'erreur moyenne et un contenu
réaliste :

| QR | Contenu | Taille | Relu en |
|---|---|---|---|
| l'appel (classe, séance, code, heure) | 64 caractères | 37 × 37 cases | 7 ms |
| la signature sans réseau | 172 caractères | 53 × 53 cases | 12 ms |
| l'invitation à une classe | 163 caractères | 53 × 53 cases | 12 ms |

Le QR de l'appel reste lisible projeté au fond d'une salle. Un téléphone lira
plus lentement qu'un ordinateur, mais la marge est large.

Le 23 novembre 2026, avec le lecteur du cœur (quircs), sur des images de 640
× 480 pixels en niveaux de gris, le QR penché de 3 degrés sur un mur gris,
quarante contenus tirés au hasard pour chaque cas :

| QR | Filmé sur | Ratés |
|---|---|---|
| une présence sans réseau, 172 caractères | 250 pixels | 1 sur 40 |
| une présence sans réseau, 172 caractères | 380 pixels | 0 sur 40 |
| le lien d'une classe, 96 caractères | 250 pixels | 0 sur 40 |

Une image ratée ne l'est que pour elle : la caméra en lit cinq par seconde,
et la main qui tient le téléphone bouge. Le scénario de la classe filme donc
cinq poses un peu différentes.

## Les PDF

Sur une convention fictive faite avec un autre outil (pyHanko), qui contient
une case de signature vide :

- Opn-Link trouve la case (son nom, sa page, son cadre) avec lopdf, y pose le
  dessin, et ajoute une page de signature. Les accents s'affichent bien.
- Le sceau PAdES, signé en ECDSA P-256, est fait avec la bibliothèque
  underskrift. Sa version 0.1.4 a un bug : elle hache une seconde fois
  l'empreinte avant de signer en ECDSA, et la signature ne se vérifie pas.
  pyHanko et OpenSSL l'ont refusée tous les deux.
- Avec notre propre signataire, une vingtaine de lignes qui signent
  l'empreinte telle quelle, le sceau est accepté par pyHanko (intact, valide,
  couvre tout le fichier, format PAdES) et par OpenSSL.
- Ce même signataire permet de signer avec une clé qui ne quitte jamais le
  trousseau du système ou le navigateur.
- Le document scellé est dans `mesures/resultats/convention-scellee.pdf`.

Mesuré le 22 décembre 2026, pour choisir ce qui lit et ce qui écrit un PDF
dans le navigateur, compressé (gzip) :

| Bibliothèque | Ce qu'elle fait | Poids |
|---|---|---|
| pdf.js 6.5.438, pour les navigateurs plus anciens | montre les pages, rend le texte | 551 Ko |
| hayro 0.10.0, en Rust, avec ses polices | montre les pages | 1 610 Ko |
| pdf-lib 1.17.1 | écrit | 207 Ko |
| lopdf 0.48.0, en Rust, sans ses options | lit et écrit la structure | 362 Ko |
| hayro-syntax 0.10.0 et pdf-writer 0.16.0, en Rust | lisent et écrivent la structure | 128 Ko |

pdf.js pèse trois fois moins que hayro, et rend le texte que « Écouter » lit.
Le site n'en garde que ce qu'il appelle : 539 Ko.

Écrit ensuite, `papier/` fabrique un document signé avec hayro-syntax, et sans
pdf-writer : 235 Ko, dont 42 pour les deux graisses de la police. Le premier
essai, avec lopdf et underskrift, en ajoutait 300 au cœur. Un document signé
pèse 40 Ko de plus que son PDF.

## Trouvé par recherche, à vérifier sur un vrai iPhone

- La caméra d'un site ajouté à l'écran d'accueil d'un iPhone a des bugs
  signalés de 2019 à 2025 : image figée, autorisation redemandée, image tournée
  sur iPadOS 26.
- Sans cet ajout, Safari efface les données d'un site après 7 jours sans
  visite. Un apprenti qui passe trois semaines en entreprise perdrait tout.
- Choisi par Claude, le mainteneur ayant laissé le choix : on propose
  l'installation sur l'écran d'accueil, et un code de 6 chiffres, affiché sous
  le QR et qui change en même temps que lui, sert de secours quand la caméra
  ne marche pas.

Sources : [WebKit, bug 185448](https://bugs.webkit.org/show_bug.cgi?id=185448),
[WebKit, bug 273938](https://bugs.webkit.org/show_bug.cgi?id=273938),
[WebKit, bug 275527](https://bugs.webkit.org/show_bug.cgi?id=275527),
[WebKit, bug 215884](https://bugs.webkit.org/show_bug.cgi?id=215884),
[WebKit, bug 299591](https://bugs.webkit.org/show_bug.cgi?id=299591),
[notes de Maximiliano Firtman sur les PWA iOS](https://firt.dev/notes/pwa-ios/).

## Ce qui ne se mesure que sur place

- Le Wi-Fi d'un vrai centre : ce qu'il bloque.
- Trente vrais téléphones dans une salle, derrière la box du centre.
- La caméra de vrais iPhone et de vieux Android, installés ou non.
- La vitesse de lecture d'un QR sur un vieux téléphone.
