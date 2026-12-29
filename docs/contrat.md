# Le contrat des formats

Ce que le cœur écrit et relit, à l'octet près. C'est ce qu'une autre
version d'Opn-Link, ou un autre programme, doit produire pour être compris.

Brouillon du prototype, écrit le 16 novembre 2026. Les formats sont en
version 1, mais ils ne sont figés qu'avec l'accord du mainteneur. Une fois
figés, ils ne changent plus de nom : un format qui évolue prend une nouvelle
version, et l'app lit toujours l'ancienne ([regles.md](regles.md),
règle 10).

Chaque format a ses vecteurs de test, dans `coeur/tests/vecteurs.rs` et
`coeur/tests/vecteurs/`. Ils tournent en Rust et dans un navigateur. Ils ne
se régénèrent pas : une version future doit toujours les relire.

## Ce qui vaut partout

- Le texte est en UTF-8.
- Les octets s'écrivent en base64url, sans `=` à la fin.
- Les heures sont des millisecondes depuis le 1er janvier 1970 (UTC).
- Ce qu'on signe : une étiquette qui dit le format, puis un champ par ligne,
  séparés par `\n`. Un champ n'est jamais vide et ne contient aucun
  caractère de contrôle.
- Le cœur ne lit jamais l'horloge. On lui donne l'heure.

## Les clés

- P-256 pour signer (ECDSA avec SHA-256) et pour la boîte aux lettres
  (ECDH), deux clés séparées par appareil.
- Une clé publique s'écrit sur ses 65 octets (`04`, x, y), comme la donne
  WebCrypto : 87 caractères. C'est cette forme qui entre dans tout ce qu'on
  signe.
- La forme courte (33 octets, 44 caractères) sert seulement à faire tenir
  une clé dans un QR.
- Une signature fait 64 octets, r puis s, comme WebCrypto : 86 caractères.
- Les clés d'un appareil neuf sortent de la phrase de secours de la personne
  (« La phrase de secours », plus bas). Un appareil ouvert avant l'arrivée de la
  phrase garde les siennes, tirées au hasard : le coffre les porte.
- Les appareils d'une même personne ont les mêmes clés. Pour les autres, c'est
  une seule personne, avec une seule boîte.

## Le code de la classe

C'est la porte de la classe : il permet de la trouver et de demander à
entrer, rien de plus. Il s'affiche sous le QR, et on peut le taper.

- 15 caractères pris dans `abcdefghjkmnpqrstuvwxyz23456789`. Il s'affiche
  en majuscules, en trois blocs de cinq. À la lecture, les espaces, les
  tirets et les majuscules ne comptent pas.
- PBKDF2-SHA-256 sur le code en minuscules, sel `opn-link·classe·v1`,
  100 000 tours, 48 octets :
  - les 16 premiers donnent l'étiquette que voient les relais :
    `opl-classe-` puis leur écriture hexadécimale ;
  - les 32 suivants sont la clé de la classe, qui chiffre sa porte.

C'est le schéma des groupes d'OpenContact, avec un autre sel. Comme pour
leurs groupes « sur demande », le code ne donne pas le fil : une photo du QR
de la salle permet de demander à entrer, pas de lire les annonces.

Vecteur : `RJ4KP 7MX2D W8QHN` donne
`opl-classe-48c4e5ebf83ef60682ad29918ce4ec5a`.

## Les secrets gardés

Tirer l'étiquette et la clé d'une classe de son code prend 140 ms dans un
navigateur, à chaque ouverture de l'app ([mesures.md](mesures.md)). Le
téléphone les garde donc avec la classe, en texte, une valeur par ligne :

```
opn-link·secrets·v1
<le code, en minuscules>
<l'étiquette>
<la clé de la classe, 32 octets en base64url>
```

Ils ne valent que pour le code qu'ils portent. Ils restent sur les
appareils de la personne, qui a déjà le code.

Vecteur : `coeur/tests/vecteurs/secrets-v1.txt`, pour le code ci-dessus.

## Les signatures déjà vérifiées

À chaque ouverture, l'app relit des centaines de textes signés, et vérifier une
signature prend 1 ms ([mesures.md](mesures.md)). Elle retient donc celles qui sont
bonnes, dans un texte de deux lignes :

```
opn-link·verifiees·v1
<16 octets tirés au hasard pour cet appareil, puis les empreintes, en base64url>
```

Une empreinte fait 16 octets : le début du SHA-256 de ces 16 octets tirés au hasard,
de la signature (64 octets), de la clé de qui signe (65 octets) et du texte signé, l'un
après l'autre. Elles sont rangées de la plus petite à la plus grande.

- Une signature refusée ne se retient jamais. Un texte changé a une autre empreinte,
  et se vérifie.
- L'app en garde 8 000. Au-delà, il ne reste que celles qu'elle a rencontrées depuis
  son ouverture.
- Un texte qu'elle ne sait pas lire ne compte pas : tout se vérifie de nouveau.
- Il ne sort pas de l'appareil.

Vecteur : `coeur/tests/vecteurs/verifiees-v1.txt`.

## La phrase de secours

Douze mots à garder sur papier. Ils rendent sa place à quelqu'un qui a perdu son
téléphone.

- La graine : 16 octets tirés au hasard. L'appareil la garde en base64url.
- Les mots : ceux de BIP-39 et de sa liste française, 2 048 mots. À la suite des
  128 bits de la graine viennent les 4 premiers bits de son SHA-256. Chaque mot
  porte 11 de ces 132 bits : son rang dans la liste, à partir de zéro.
- À la lecture, les majuscules, les accents, les chiffres et la ponctuation ne
  comptent pas, et les quatre premières lettres d'un mot suffisent : deux mots de la
  liste n'ont jamais les mêmes. Une faute de mot ou d'ordre se voit quinze fois sur
  seize.

Tout le reste sort de la graine par HKDF-SHA-256, sel `opn-link·phrase·v1`, 32 octets
chaque fois :

| Info | Ce que ça donne |
|---|---|
| `signe` | la clé P-256 qui signe |
| `boite` | la clé P-256 de la boîte aux lettres |
| `auteur` | la clé secp256k1 qui signe les morceaux du coffre |
| `coffre` | la clé AES-256 qui les chiffre |

Une graine dont l'une de ces clés n'en serait pas une ne sert pas : l'appareil en tire
une autre. C'est une fois sur quatre milliards.

Vecteur : les octets 0 à 15 donnent « abaisser agréable inductif agréable éligible achat
bolide boucle amateur exister dérober bloquer ». La suite est dans
`coeur/tests/vecteurs.rs`, calculée par un autre programme.

## Le coffre

La copie de ses classes, que les relais gardent pour le jour où la personne perd son
téléphone. Elle n'existe qu'une fois la phrase notée.

- Un événement Nostr de sorte 30078 (NIP-78), signé par la clé `auteur`, toujours la
  même. Un relais ne garde que le dernier par auteur et par étiquette `d` : un morceau
  prend la place du précédent. Mesuré le 24 décembre 2026 sur les quatre relais
  ([mesures.md](mesures.md)).
- L'étiquette `d` : `opl-coffre-`, puis les 16 premiers des 48 octets tirés de la clé
  `coffre` par HKDF-SHA-256, sel `opn-link·coffre·v1`, info le nom du morceau, en
  hexadécimal. Un relais ne sait donc pas de quelle classe il s'agit.
- Le contenu : `OPC1.`, chiffré par la clé `coffre`, comme tout ce qui se chiffre par
  une clé partagée.
- Il expire 180 jours après son envoi.

Vecteur : `coeur/tests/vecteurs/coffre-chiffre-v1.txt`, avec la phrase ci-dessus.

Un morceau est un JSON, compressé en gzip ou non : son premier octet le dit, `1f` ou
une accolade. Il fait 45 000 octets au plus avant le chiffrement. Zéro octet, c'est un
morceau vidé.

- `moi`, jamais compressé :
  `{"v":1,"t":"moi","place":...,"cles":...,"nom":...,"classes":[...],"appareils":[...]}`.
  Les clés de l'appareil, le nom de la personne quand elle est responsable, et le code
  de chaque classe, dans l'ordre. La place dit quel appareil est le sien : `id`, huit
  octets au hasard en hexadécimal, et `depuis`, quand il l'a prise. `appareils`, s'il y en
  a, ce sont ceux qu'elle a reliés, tels que `appareils` les garde (« Les lettres du
  prototype ») : celui qui reprend la place peut encore les retirer.
- Un par classe, sous le nom de son code : `{"v":1,"t":"classe","classe":{...}}`, telle
  que l'appareil la garde (« Les lettres du prototype »). Celle d'un apprenant y est
  entière, sans ce qui attend trente secondes. Si elle est trop lourde, elle laisse
  d'abord ce que le fil redonne, `annoncesDeLaClasse`, `supports` et `annoncesAppel`,
  puis les messages au-delà des 200 derniers. Celle d'un responsable n'a que de quoi le
  rester : ce que dit la copie de la liste, plus bas. Ses feuilles et ses messages n'y
  sont pas.

L'appareil envoie un morceau quand il change, les classes d'abord, `moi` ensuite : dix
secondes après un changement, cinq minutes au moins après l'envoi d'avant, ou quand l'app
passe derrière. Il le renvoie au bout de trente jours. Chaque envoi date d'après le
précédent, d'une seconde au moins. Un relais qui a plus récent répond « replaced: », et
ce n'est pas un refus. Le morceau d'une classe quittée se vide. Quand la personne arrête
sa copie, tous se vident, une fois que l'app a relu `moi` et que la place est toujours la
sienne : un téléphone resté sans réseau ne vide pas la copie de celui qui l'a remplacé.
Un morceau vidé expire le lendemain. Un relais injoignable ce jour-là garde l'ancien,
chiffré : à chaque ouverture, l'app écoute tous ses morceaux, et vide ceux d'avant
l'arrêt. Ce vide date du jour de l'arrêt : il ne remplace pas ce qu'un autre appareil a
écrit depuis.

L'appareil qui a montré les mots, ou à qui on les a tapés, écoute `moi`. Une place qui a
un `depuis` plus grand que la sienne, ou le même et un `id` plus grand, l'emporte : il
n'écrit plus rien, n'ouvre plus les classes et le dit. Une place plus ancienne ne compte
pas, et la sienne repart. Si `moi` est vidé à la seconde de son dernier envoi ou après,
c'est qu'un autre appareil a arrêté sa copie sans rien savoir : tout repart. Tout repart
aussi quand un événement daté plus tard arrive pendant un envoi : un relais a pu garder
celui-là. Un `moi` qu'il ne sait pas lire vient d'une version plus récente : il n'écrit
pas par-dessus.

Reprendre sa place : lire les morceaux, écrire les clés et les classes, tirer une place
neuve, plus récente que celle de la copie, puis tout renvoyer, car un relais a pu perdre
un morceau. Un apprenant le dit aux responsables par une demande d'entrée signée, marquée
`reprise`. Sur l'appareil qui a déjà cette phrase, rien ne s'efface : la classe d'un
responsable s'unit à la sienne, comme avec une lettre entre responsables.

## Le fil de ses appareils

Ce qu'une personne fait sur un de ses appareils, ses autres appareils l'apprennent par un
fil à elle. Il marche comme celui d'une classe (« Le secret du fil »), mais son secret ne
se remet à personne : HKDF-SHA-256 sur la clé secrète qui signe puis celle de la boîte,
sel `opn-link·mes-appareils·v1`, info `fil`, 32 octets. Seuls les appareils de la
personne le lisent, et ce qui s'y trouve vient forcément de l'un d'eux.

Rien n'y part tant qu'elle n'a qu'un appareil. Ce que les autres lui envoient n'y passe
pas : tous ses appareils ont la même boîte.

Un mot du fil est un JSON : `v` (1), l'appareil qui parle (`de`, 16 octets tirés au hasard
quand on le relie, en base64url), l'heure (`quand`), et `t` :

- `classe` : ce que l'appareil sait de la classe `code`. Avec `entiere`, tout ce qu'il en
  a. Sinon, ce que la personne vient d'y faire et que ses autres appareils n'apprennent que
  par elle : un message écrit ou lu, une présence signée, une justification, un document lu
  ou signé, une réponse, un point sur sa recherche, son nom corrigé, une invitation
  d'adjoint, le questionnaire éteint. C'est une classe où ne sont que ces champs (`la`).
  Une justification, une réponse ou un point avec un fichier joint se redit quand les relais
  ont eu ce fichier en entier. Un autre appareil de l'apprenant ne le télécharge que si on
  l'ouvre, et jamais celui d'une justification.
  Au-delà de 40 000 octets, elle est dans des fichiers `application/gzip` (`fichiers`, leurs
  textes, partie « Le fichier en morceaux »), 900 000 octets au plus avant d'être compressés.
  Chacun dit de quoi ouvrir la classe : ils arrivent dans n'importe quel ordre. Chez un
  responsable, `paquets` dit le nom de ceux qui suivent, et `incomplete` qu'il en a perdu,
  lui aussi : celui qui le lit ne croit pas avoir tout retrouvé ;
- `paquet` : ce qu'un responsable garde de la classe `code` à part d'elle, sous un nom
  (`nom`), dans des fichiers `application/gzip` (`fichiers`) ;
- `quittee` : la personne n'est plus dans la classe `code` ;
- `redemande` : un appareil n'a pas pu lire les classes `codes`, son navigateur en a effacé
  la base, ou il est resté fermé plus de vingt-cinq jours et les redemande toutes, avec
  leurs paquets changés depuis l'heure `depuis`. Celui qui tient la place les redit en
  entier. Un appareil relié ne répond qu'à lui ;
- `manque` : ce que les relais n'ont plus et qu'un appareil attend encore. Des paquets
  (`paquets`, chacun `[code, nom]`), ou des fichiers que citent ses classes (`fichiers`, leurs
  textes, quarante au plus). Y répond le même appareil qu'à `redemande`, s'il les a. Un
  fichier ne se redemande qu'une fois par jour ;
- `exportees` : les feuilles de la classe `code` qui viennent d'aller dans un PDF
  (`feuilles`). Une ligne chacune, séparée par des espaces : la date, la demi-journée, la clé
  de qui a tenu l'appel, et la longueur de son journal ;
- `rendu` : dans la classe `code`, l'appareil qui parle répond au responsable de la clé `a`,
  qui a redemandé à l'heure `demande` ce qui lui manque. Les autres n'y répondent pas ;
- `principal` : un autre appareil tient la place, avec sa sorte (`sorte`), son navigateur et
  son système (`navigateur`), et l'heure où il l'a prise (`depuis`) ;
- `retire` : l'appareil `appareil` est retiré. Il laisse partir ce qui attend, dix secondes
  au plus, puis s'efface ;
- `parti` : l'appareil qui parle s'efface de lui-même, ou la personne a annulé pendant les
  trente secondes où il se reliait ;
- `appel` : l'appel d'une classe (`code`), tel que l'a l'appareil qui parle, son journal
  (`journal`) et son secret (`secret`). Il part quand l'appel s'ouvre, se clôt ou se rouvre,
  et avec une classe entière ;
- `lignes` : ce qui vient d'être noté dans l'appel lancé à l'heure `lance`, des lignes de son
  journal (`lignes`), une fois par seconde au plus ;
- `montre` : l'appareil qui parle montre à la salle le QR de l'appel lancé à l'heure `lance`,
  dans la classe `code`. Sans `lance`, il ne le montre plus. Un téléphone ne le dit
  jamais ;
- `montrer` : ce qu'un téléphone demande à un plus grand écran de montrer à la salle (`quoi`),
  dans la classe `code`. `rejoindre` est le QR de la classe, `document` et `demande` disent où
  elle en est de celui-là (`id`). `rien`, dans un sens ou dans l'autre, dit que ce qu'il avait
  demandé ne se montre plus. L'autre appareil le suit s'il le lit dans les dix minutes, et
  s'arrête de lui-même quand le jour change.

Ce qui attend trente secondes ne passe pas par ce fil, ni ce qui ne parle que de l'appareil :
si un fichier ou une feuille entière y sont, ce qu'il lui reste à dire, à donner ou à
dater. Une classe qui arrive se réunit à celle de l'appareil, champ par champ
(`site/src/unir.ts`) : une liste s'unit, un retrait se garde, et ce qui ne peut être qu'un
suit le plus récent. Les deux appareils finissent avec la même classe, dans quelque ordre
que les mots arrivent.

Un paquet a un nom et un contenu, un JSON :

- `feuilles 2026-11` : les feuilles closes d'un mois (`feuilles`), chacune avec son journal
  (`journal`), la porte de sa clôture (`porte`) et ses preuves du registre public (`preuves`,
  comme dans la base `feuilles`) ;
- `document <identifiant>` : les signatures d'un document (`signatures`), chacune avec son
  texte signé (`signature`), et quand ils existent le reçu (`recu`) et le contreseing
  (`contreseing`).

Au-delà de 900 000 octets, il est en plusieurs fichiers. Celui qui reçoit vérifie chaque
texte avant de le garder : qui a tenu l'appel, chaque signature du journal, ce que date une
preuve, à qui le document a été envoyé, et qui a fait le reçu et le contreseing. Un paquet au
nom inconnu ne se garde pas. Les paquets partent l'un après l'autre, le mois le plus récent
d'abord.

Un appel tenu sur deux appareils ne se dit que là. Une boîte reçoit les lettres de tout le
monde, et une ligne `ici` du journal n'est pas signée : venue d'une lettre, elle ferait
signer quelqu'un d'absent. Chaque appareil rejoue à leur heure les lignes qu'il n'a pas. Pour
une même personne, la première signature reste, et la dernière heure notée. De deux journaux
du même appel, celui qui continue l'autre par une clôture ou une réouverture sert de base.
Clos des deux côtés sans se le dire, une feuille déjà partie ne change plus, et sinon la
première clôture compte. Une signature que la feuille close n'a pas se garde à part : l'écran
la montre, et rouvrir l'appel la compte. Un appel plus récent prend la place de celui
d'avant, sauf s'il est encore ouvert et que quelqu'un y a signé.

Celui qui a lancé l'appel, puis celui qui l'a clos, répond aux apprenants et envoie la feuille.
Les autres jugent une présence restée cinq secondes sans réponse, à l'heure où elle leur est
arrivée. Ils envoient la feuille, et annoncent le prochain cours, s'ils ne l'ont pas vue partir
deux minutes après.

## Relier un autre appareil

Le téléphone montre un QR et un code. L'autre appareil le lit, les deux écrans montrent
le même nombre, et rien ne passe sans un oui sur le téléphone. Le code a la forme de
celui d'une classe, et donne de la même façon une étiquette et une clé, sous lesquelles
les deux appareils s'écrivent.

Quelqu'un qui a lu le code par-dessus une épaule peut lire et écrire sous cette
étiquette. Le nombre sert à ça :

1. l'appareil qui demande tire une boîte jetable et 16 octets au hasard, l'aléa. Il
   envoie leur empreinte, l'engagement : SHA-256 de `opn-link·liaison·v1`, la boîte
   et l'aléa, un par ligne ;
2. le téléphone répond par 16 octets au hasard, le défi. Il n'en tire qu'un par code,
   pour le premier engagement qu'il reçoit ;
3. l'appareil montre sa boîte et son aléa. Le téléphone vérifie qu'ils vont avec
   l'engagement ;
4. chacun calcule le nombre : SHA-256 de `opn-link·nombre·v1`, la boîte, l'aléa et le
   défi, un par ligne. Les 8 premiers octets, gros-boutistes, modulo 10 000, sur
   quatre chiffres.

Quelqu'un qui se glisse entre les deux a dû choisir sa clé avant de connaître le défi :
les deux nombres ne se ressemblent qu'une fois sur dix mille. Après le oui, le
téléphone scelle ses clés pour la boîte jetable.

Ce que les deux s'écrivent est un JSON, avec `v` (1) et `t` :

- `offre` : le téléphone montre ce code. Celui qui y cherche une classe sait ainsi que ce
  n'en est pas une ;
- `engagement` : l'engagement, et comment l'appareil se présente, sa sorte et son
  navigateur ;
- `defi`, `ouverture` (`boite`, `alea`), `non` : ils répètent l'engagement dont ils parlent ;
- `oui` : l'engagement, et une lettre (`cles`) scellée pour la boîte jetable. Elle porte les
  clés de la personne (`cles`), son nom de responsable (`nom`), le nom à montrer (`qui`) et
  ce que l'appareil relié gardera sous `appareils`. Elle ne porte pas la phrase de secours.

Le code vaut cinq minutes, et l'appareil qui s'est présenté a vingt secondes pour ouvrir son
engagement. Celui qui se relie efface ce qu'il gardait, trente secondes après le oui, le
temps d'annuler. Le lien du QR : l'adresse du site, puis `#l=<code en minuscules>`.

Un appareil relié a les mêmes clés que le téléphone. Il lit, écrit et signe les documents.
Il ne signe pas de présence, et ne montre pas le QR qui sert à vérifier l'identité : c'est
l'app qui l'empêche, les clés n'y suffiraient pas. Tant qu'il ne s'est pas rouvert, un
appareil retiré a toujours ces clés.

## La séance

L'identifiant d'une demi-journée. Il se calcule des deux côtés, sans rien
échanger.

- HMAC-SHA-256, avec la clé de la classe, sur
  `opn-link·seance·v1\n<date>\n<demi>`.
- `<date>` s'écrit `AAAA-MM-JJ`, `<demi>` vaut `matin` ou `apres-midi`.
- Les 9 premiers octets, en base64url : 12 caractères.

Vecteurs, pour le code ci-dessus et le 17 novembre 2026 : `rMP92Y86dEqy`
le matin, `Y79LPiRW-lpH` l'après-midi.

## Le QR de la salle

```
OPL1.<séance>.<fenêtre>.<code>
```

- Le formateur tire un secret de 32 octets quand il lance l'appel.
- La fenêtre compte les dix secondes depuis le lancement : 0, 1, 2…
- Le code de six chiffres : HMAC-SHA-256 avec le secret, sur
  `opn-link·code·v1` suivi de la fenêtre en 8 octets (gros-boutiste). Les 4
  premiers octets, lus comme un entier gros-boutiste, modulo 1 000 000,
  écrits sur six chiffres.
- L'engagement, publié à l'ouverture de la feuille : SHA-256 de
  `opn-link·engagement·v1` suivi du secret, en base64url. Le secret, lui,
  n'est révélé qu'à la clôture.
- Le QR ne porte aucun nom.

Vecteurs, avec un secret de 32 octets valant `07` : l'engagement
`zOUhGpib3ZPJ26Y1QWRH2e_IvxgGIY32rMkwC5aNG8g`, et les codes `218210`,
`490691`, `673754`, `055972` pour les fenêtres 0 à 3. Le QR de la fenêtre 3
le matin : `OPL1.rMP92Y86dEqy.3.055972` (26 caractères).

## La présence

```
OPS1.<séance>.<code>.<fenêtre>.<heure>.<clé courte>.<signature>
```

- `<fenêtre>` vaut `-` quand le code a été tapé à la main.
- `<heure>` est l'heure de l'appareil de l'apprenant. Elle se lit, mais ne
  prouve rien.
- La signature porte sur
  `opn-link·presence·v1\n<séance>\n<clé longue>\n<code>\n<fenêtre>\n<heure>`.
- C'est ce que montre le QR d'un apprenant sans réseau (environ 170
  caractères), et ce qui part, scellé, dans la boîte du formateur.

Le formateur l'accepte si :

- elle est pour sa séance ;
- elle est signée par l'appareil qu'un responsable a accepté pour cet
  apprenant ;
- le code est celui d'une fenêtre que l'écran a montrée. Par le réseau, la
  fenêtre a au plus une minute. Lue en face à face dans le QR de
  l'apprenant, elle peut être plus ancienne ;
- l'appel n'est pas clos.

Une deuxième présence du même apprenant ne change rien.

Vecteur : la clé de signature de 32 octets valant `21` signe la fenêtre 3 à
l'heure `1763366432000`. Le texte complet est dans `coeur/tests/vecteurs.rs`.

## La lettre

```
OPB1.<base64url de : clé jetable (65 octets), IV (12 octets), chiffré>
```

- Une clé P-256 jetable par lettre. ECDH avec la clé de la boîte du
  destinataire, puis HKDF-SHA-256 (sel `opn-link·boite·v1`, info `lettre`),
  32 octets pour AES-256-GCM.
- L'étiquette de la boîte, que voient les relais : `opl-boite-` puis les 16
  premiers octets, en hexadécimal, de SHA-256 sur `opn-link·boite·v1·`
  suivi de la clé de la boîte écrite en base64url.

C'est le schéma de la boîte aux lettres d'OpenContact (OCB1), avec d'autres
sels.

Vecteur : `coeur/tests/vecteurs/lettre-v1.txt`, scellée pour la boîte de 32
octets valant `12`. Elle contient la présence ci-dessus.

## Les textes signés

La porte, la demande d'entrée et l'acceptation sont des textes signés : une
étiquette de format, un champ par ligne, puis la signature en dernière
ligne. Ce qui est signé, c'est le texte sans sa dernière ligne. On les lit
sans rien deviner, et la signature se vérifie à l'octet près.

## Le chiffrement par une clé partagée

```
OPC1.<base64url de : IV (12 octets), chiffré>
```

AES-256-GCM, un IV neuf à chaque fois. La porte se chiffre avec la clé de la
classe, le fil avec la clé du fil.

## La porte

Le chef la publie sur les relais, sous l'étiquette de la classe, chiffrée
avec sa clé. Elle dit à qui a le code ce qu'il rejoint, et à qui demander.

```
opn-link·porte·v2
<étiquette de la classe>
<nom de la classe>
<nom du centre>
<horaires du matin>
<horaires de l'après-midi>
<heure>
<réglages>
<prénom>  <nom>  <rôle>  <clé>  <boîte>   (cinq lignes par responsable, le chef en premier)
<signature du chef>
```

- Le rôle vaut `formateur` ou `centre`.
- Les horaires s'écrivent `9:00-12:30`.
- `<réglages>` porte ceux que le chef a allumés, un mot chacun, dans l'ordre
  alphabétique, séparés par un espace. Un réglage qui n'y est pas est éteint.
  Quand tout est éteint, la porte s'écrit en version 1, `opn-link·porte·v1`,
  la même sans cette ligne : une app plus ancienne la lit encore.
- `documents-au-centre` réserve au centre les documents à signer (partie « Le
  document envoyé »).
- `identite-a-verifier` demande aux responsables de vérifier l'identité de
  chaque apprenant (partie « L'identité vérifiée »).
- `recherche:<questionnaire>` suit la recherche de stage ou d'alternance (partie
  « Le suivi de la recherche »). C'est le seul réglage qui porte une valeur.
- Un réglage que l'app ne connaît pas vient d'une version plus récente. Il
  reste dans la porte quand le chef la signe de nouveau.
- Le lien du QR de la classe porte la clé du chef. L'app suit ses
  passations (partie suivante) jusqu'au chef actuel, et prend la porte la
  plus récente qu'il a signée. Tant qu'il n'en a pas publié, celle de son
  prédécesseur vaut, si elle date d'avant la passation. Une porte signée par
  un ancien chef après sa passation ne compte pas.
- Un code tapé à la main ne porte pas de clé : si les portes publiées pour
  ce code ne mènent pas au même chef, l'app ne choisit pas.
- Nommer un adjoint, c'est signer une nouvelle porte qui le compte.

Vecteurs : `coeur/tests/vecteurs/porte-v1.txt`, et la même chiffrée,
`porte-chiffree-v1.txt`. `porte-v2.txt` : le mercredi 18 novembre 2026 à 10 h,
Awa réserve au centre les documents à signer. Sandrine Robert y est, pour le
centre.

## La passation

Le chef passe la main à un autre responsable. Il signe seul : c'est sa clé
qui fait foi.

```
opn-link·passation·v1
<étiquette de la classe>
<clé de l'ancien chef>
<clé du nouveau chef>
<heure>
<signature de l'ancien chef>
```

- Un chef ne passe la main qu'une fois : sa première passation compte, et ce
  qu'il signe ensuite comme chef ne compte plus. Seul le nouveau chef peut la
  lui rendre, par une passation à lui.
- Le nouveau chef signe aussitôt une porte où il est en premier. L'ancien y
  reste, comme adjoint.
- Elle voyage comme la porte : sous l'étiquette de la classe, chiffrée par
  sa clé. Les responsables la redonnent aux relais avec la porte, et
  l'apprenant la garde avec elle.

Vecteur : `coeur/tests/vecteurs/passation-v1.txt`, Awa passe la main à la
clé tirée des octets `31` et `32`, le 17 novembre 2026 à midi.

## La lettre entre responsables

Les responsables s'écrivent pour partager l'état de la classe. Leurs boîtes
sont dans la porte, que tout apprenant peut lire : la lettre est donc signée
par celui qui l'écrit. La même lettre dit à un apprenant qu'un tuteur voit
ses présences.

```
opn-link·responsables·v1
<étiquette de la classe>
<clé de celui qui écrit>
<heure>
<contenu, sur une ligne>
<signature>
```

- Elle ne compte que signée par un responsable de la porte.
- Le contenu est du JSON, sans retour à la ligne (partie « Les lettres du
  prototype »).

Vecteur : `coeur/tests/vecteurs/responsables-v1.txt`, signée par Awa le 17
novembre 2026 à 9 h 30, pour le contenu `{"v":1,"t":"classe"}`.

## Le nom corrigé

Chacun peut corriger son prénom et son nom. La correction est signée par
l'appareil de la personne : personne ne corrige le nom d'un autre.

```
opn-link·nom·v1
<étiquette de la classe>
<clé de la personne>
<prénom>
<nom>
<heure>
<signature de la personne>
```

- Celle d'un apprenant part scellée dans la boîte de chaque responsable, et
  voyage entre eux avec l'état de la classe.
- Celle d'un responsable voyage aussi avec la porte, chiffrée comme elle
  sous l'étiquette de la classe : toute la classe la lit, sans attendre le
  chef, dont la signature sur la porte garde l'ancien nom. Celle d'un
  apprenant n'y passe jamais : qui a le code de la classe lirait son nom.
- La plus récente compte. Les responsables voient l'ancien nom à côté du
  nouveau.
- Une feuille déjà ouverte garde le nom de son ouverture. Les appels
  suivants prennent le nouveau.

Vecteur : `coeur/tests/vecteurs/nom-v1.txt`, Léa devient Léa Martin-Dupont,
le 19 novembre 2026.

## La demande d'entrée

```
opn-link·entree·v1
<étiquette de la classe>
<prénom>
<nom>
<clé de l'apprenant>
<boîte de l'apprenant>
<heure>
<signature de l'apprenant>
```

Elle est signée par l'appareil qui signera la présence : personne ne peut
demander à entrer avec la clé d'un autre. Elle part scellée dans la boîte de
chaque responsable. Ses camarades ne la voient pas.

Vecteur : `coeur/tests/vecteurs/demande-v1.txt`.

## L'acceptation

```
opn-link·acceptation·v1
<étiquette de la classe>
<prénom>
<nom>
<clé>
<boîte>
<clé du responsable>
<heure>
<signature du responsable>
```

Seule une acceptation signée par un responsable de la porte compte. C'est la
porte que l'apprenant connaît déjà, mise à jour avec celle qui voyage à côté :
celle-ci ne compte que signée par le chef actuel, d'après les passations.

Vecteur : `coeur/tests/vecteurs/acceptation-v1.txt`.

## L'identité vérifiée

Quand le centre le demande, un responsable vérifie une fois chaque
apprenant, face à face. Il regarde sa pièce d'identité, puis vise le QR que
son téléphone montre. Ce QR est un texte :

```
OPI1.<heure du téléphone>.<clé, courte>.<signature>
```

Le téléphone signe ceci, avec sa clé en forme longue :

```
opn-link·telephone·v1
<étiquette de la classe>
<clé de l'apprenant>
<heure du téléphone>
```

Le QR change toutes les dix secondes. Il ne vaut que pour cette classe, et
le cœur le refuse quand son heure et celle du responsable ont plus de deux
minutes d'écart : la photo d'un QR ne sert plus à rien ensuite.

Le responsable signe alors la vérification :

```
opn-link·identite·v1
<étiquette de la classe>
<prénom>
<nom>
<clé de l'apprenant>
<heure du téléphone>
<signature du téléphone>
<clé du responsable>
<heure>
<signature du responsable>
```

- Elle ne compte que signée par un responsable de la porte, avec la
  signature du téléphone, et les deux heures à moins de deux minutes l'une de
  l'autre. Un responsable seul ne peut pas l'écrire.
- Elle vaut pour le nom qu'elle porte. Un nom corrigé depuis se vérifie de
  nouveau. La plus récente de chacun compte.
- Elle ne garde rien de la pièce d'identité : ni photo, ni numéro, ni date de
  naissance.
- Elle part trente secondes après, le temps d'annuler, à l'apprenant et aux
  autres responsables. Le tuteur ne la reçoit pas.

Vecteur : `coeur/tests/vecteurs/identite-v1.txt`, Awa vérifie Léa le 17
novembre 2026 à 9 h 05. Le QR est dans `coeur/tests/vecteurs.rs`.

## Le secret du fil

Le fil porte les annonces et ce que la classe se dit. Son secret, 32 octets
tirés au hasard, n'est jamais affiché. Un responsable le remet à l'apprenant
qu'il accepte, scellé pour lui seul.

- HKDF-SHA-256 sur le secret, sel `opn-link·fil·v1`, info `fil`, 48 octets :
  les 16 premiers donnent l'étiquette `opl-fil-` et leur écriture
  hexadécimale, les 32 suivants la clé du fil.
- Retirer un membre change ce secret. Le code de la classe, lui, ne change
  que si le chef refait l'invitation.

Vecteurs : un secret de 32 octets valant `09` donne
`opl-fil-68e3771df5dddf4deb00bafc6ef946a7`, et
`coeur/tests/vecteurs/fil-chiffre-v1.txt` se déchiffre en
« Lundi 23, salle B12. ».

## L'annonce de l'appel

Le responsable qui tient l'appel dit à la classe, sur le fil, que l'appel
d'une demi-journée est ouvert, puis clos. Chaque membre a le secret du fil :
l'annonce est donc signée, pour qu'un apprenant ne puisse pas clore l'appel
sur le téléphone des autres.

```
opn-link·appel·v1
<étiquette du fil>
<séance>
<date>
<demi-journée>
<état>
<heure>
<clé du responsable>
<signature du responsable>
```

- La date s'écrit `2026-11-17`, la demi-journée `matin` ou `apres-midi`,
  l'état `ouvert` ou `clos`.
- Elle ne compte que signée par un responsable de la porte, pour ce fil, et
  si la séance est bien celle de sa date et de sa demi-journée.
- Pour une même séance, l'annonce la plus récente de chaque responsable
  compte : une classe en deux groupes a deux appels, et l'un peut être clos
  pendant que l'autre est ouvert. Annuler une clôture se dit par une nouvelle
  annonce `ouvert`.
- L'apprenant signe sa présence pour la séance annoncée. Sans annonce, il
  la calcule avec l'heure et les horaires de la porte.

Elle voyage chiffrée par la clé du fil (`OPC1.`), dans un événement sous
l'étiquette du fil, qui expire au bout de trente jours.

Vecteur : `coeur/tests/vecteurs/appel-v1.txt`, signé par Awa pour le fil de
secret `09` et la classe des autres vecteurs, le matin du 17 novembre 2026.

## Le prochain cours

À la clôture, le responsable dit à la classe, sur le fil, la demi-journée du
prochain cours. C'est ainsi que le téléphone de l'apprenant sait quand
revient l'appel, et que les demi-journées d'ici là sont sans cours.

```
opn-link·prochain·v1
<étiquette du fil>
<date>
<demi-journée>
<heure>
<clé du responsable>
<signature du responsable>
```

- La date s'écrit `2026-11-23`, la demi-journée `matin` ou `apres-midi`.
  Une date écrite autrement ne se signe pas.
- Il ne compte que signé par un responsable de la porte, pour ce fil.
- Le plus récent compte. Changer le prochain cours, c'est en signer un
  nouveau.
- Les demi-journées entre son heure et le cours qu'il annonce sont sans
  cours : elles s'affichent en trame dans la semaine de l'apprenant.

Il voyage chiffré par la clé du fil (`OPC1.`), dans un événement sous
l'étiquette du fil, qui expire le surlendemain du cours, et au plus tôt un
jour après son envoi. Le téléphone relit le fil sur huit semaines : en
alternance, le prochain cours est parfois loin.

Vecteur : `coeur/tests/vecteurs/prochain-v1.txt`, signé par Awa pour le même
fil, à la clôture du 17 novembre 2026 à 9 h 12, pour le lundi 23 au matin.

## L'annonce à la classe

Seuls les responsables publient sur le fil. Toute la classe lit.

```
opn-link·annonce·v1
<étiquette du fil>
<identifiant>
<clé de l'auteur>
<créée>
<heure>
<arrivée>
<état>
<texte>
<clé du signataire>
<signature du signataire>
```

- L'identifiant fait 16 octets tirés au hasard, en base64url. Toutes les
  versions d'une annonce le portent, avec la même heure de création.
- L'état vaut `publiee` ou `retiree`. Une version publiée est signée par
  son auteur : lui seul modifie son annonce. Un retrait est signé par
  n'importe quel responsable de la porte, et vaut tout de suite.
- Le texte, en UTF-8, s'écrit en base64url : une annonce a souvent
  plusieurs lignes, et un champ n'en a qu'une. Il fait 8 Ko au plus. Un
  retrait n'a pas de texte : `-`.
- L'arrivée est l'heure où la montrer. Écrite pendant les heures de la
  classe, une annonce arrive tout de suite. Sinon, à l'ouverture suivante :
  une heure avant le début du matin, le prochain jour de semaine. C'est
  l'appareil qui la reçoit qui attend.
- Pour un même identifiant, la version la plus récente compte. Une version
  qui ne porte pas l'auteur et la création de la première ne compte pas.
- Elle montre « modifiée » quand son heure est après sa création.

Avec un fichier joint, elle s'écrit en version 2 : les mêmes champs, puis le
texte du fichier (partie « Le fichier en morceaux ») avant la signature.

```
opn-link·annonce·v2
<les neuf champs de la version 1>
<texte du fichier>
<signature du signataire>
```

- Sans fichier, elle s'écrit toujours en version 1. L'app lit les deux.
- Enlever le fichier, c'est publier une version plus récente qui n'en porte
  pas. Chaque appareil l'efface alors, comme quand l'annonce est retirée.
- Un retrait ne porte pas de fichier.

Elle voyage chiffrée par la clé du fil (`OPC1.`), dans un événement sous
l'étiquette du fil, qui expire trente jours après son arrivée. Elle repart
avant, avec son fichier, et son retrait de même (partie « Ce que les relais
gardent »). Sur les appareils, une annonce et son fichier vivent jusqu'à son
retrait, et son retrait jusqu'à la fermeture de la classe.

Vecteurs : `coeur/tests/vecteurs/annonce-v1.txt`, publiée par Awa pour le
même fil le dimanche 22 novembre 2026 à 21 h 14, et qui arrive le lundi à
8 h. `annonce-v2.txt` : deux minutes plus tard, elle y joint le planning, un
faux PDF de 57 octets, « %PDF-1.7 Planning de la semaine du 23 novembre, BTS
SIO 2 ».

## Le message privé

Un apprenant écrit à un responsable, un responsable à un apprenant ou à un
autre responsable. Deux apprenants ne s'écrivent pas.

```
opn-link·message·v1
<étiquette de la classe>
<clé de celui qui écrit>
<clé de celui à qui il écrit>
<heure>
<arrivée>
<annonce>
<texte>
<signature de celui qui écrit>
```

- Il part scellé dans la boîte de celui à qui il est écrit. Il est signé :
  la boîte d'un responsable est dans la porte, que tout apprenant lit.
- Il ne compte qu'entre les deux clés qu'il porte. Un apprenant ne lit que
  ceux des responsables de la porte, un responsable ceux des autres
  responsables et des apprenants acceptés.
- L'annonce est l'identifiant de l'annonce à laquelle il répond, ou `-`.
- Le texte s'écrit en base64url, comme celui d'une annonce, et fait 8 Ko
  au plus.
- L'arrivée suit les heures de la classe, comme pour une annonce. C'est
  l'appareil qui le reçoit qui attend pour le montrer.

L'événement qui le porte expire trente jours après son arrivée, et chaque
appareil relit sa boîte sur trente jours : un apprenant en entreprise trois
semaines le reçoit encore à son retour. Sur les appareils, il vit jusqu'à la
fermeture de la classe. Ouvrir un message n'envoie rien (règle 3).

Vecteur : `coeur/tests/vecteurs/message-v1.txt`, écrit par Léa à Awa le
lundi 23 novembre 2026 à 21 h 14, en réponse à l'annonce ci-dessus, et qui
arrive le mardi à 8 h.

## La justification d'une absence

L'apprenant dit pourquoi il était absent. Le motif ne va qu'aux
responsables.

```
opn-link·justification·v1
<étiquette de la classe>
<clé de l'apprenant>
<séance>
<date>
<demi>
<motif>
<heure>
<signature de l'apprenant>
```

- Elle est signée par l'appareil qui a manqué l'appel, et ne compte que pour
  la séance de sa demi-journée, dans cette classe.
- Le motif vaut `maladie`, `transport`, `entreprise` ou `autre`.
- Elle part scellée dans la boîte de chaque responsable, qui ne la garde que
  pour un apprenant de la classe. Pour une même absence, la plus récente
  compte.

Vecteur : `coeur/tests/vecteurs/justification-v1.txt`, Léa justifie son
absence du mardi 17 novembre 2026, le matin, par le transport, à midi.

Avec un justificatif joint, elle s'écrit en version 2 : les mêmes champs,
puis le texte du fichier (partie suivante) avant la signature.

```
opn-link·justification·v2
<les sept champs de la version 1>
<texte du fichier>
<signature de l'apprenant>
```

- Sans justificatif, elle s'écrit toujours en version 1. L'app lit les deux.
- Retirer un justificatif, c'est signer une justification plus récente qui
  n'en porte pas. Chaque responsable efface alors le fichier.
- Un responsable ne prend qu'une photo (`image/jpeg`) ou un PDF
  (`application/pdf`). Avec un autre type, il ne garde que le motif.

Vecteur : `coeur/tests/vecteurs/justification-v2.txt`, la même absence,
justifiée par la maladie, avec le fichier du vecteur ci-dessous.

## Le fichier en morceaux

Un relais refuse un événement de plus de 64 Ko. Un fichier part donc en
morceaux, chiffrés par une clé tirée pour lui seul. Le texte du fichier porte
cette clé. Il ne part que scellé, dans ce que le fichier accompagne.

```
OPF1.<clé>.<empreinte>.<taille>.<type>.<nom>
```

- La clé fait 32 octets tirés au hasard. L'empreinte est le SHA-256 du
  fichier. La taille est en octets, 1 000 000 au plus.
- Le type MIME et le nom, 255 octets au plus, s'écrivent en base64url. L'app
  joint une photo (`image/jpeg`) ou un PDF (`application/pdf`).
- HKDF-SHA-256 sur la clé, sel `opn-link·fichier·v1`, info `fichier`, 48
  octets : les 16 premiers donnent l'étiquette `opl-fichier-` et leur
  écriture hexadécimale, les 32 suivants la clé des morceaux.
- Un morceau porte 45 000 octets du fichier, le dernier ce qui reste. Ce que
  chiffre `OPC1.` commence par son rang, compté à partir de 0, sur 2 octets
  gros-boutistes.
- Celui qui reçoit range les morceaux, venus dans n'importe quel ordre. Il ne
  garde le fichier que si sa taille et son empreinte sont les bonnes.
- L'app donne un morceau à la fois à chaque relais, et attend sa réponse
  avant le suivant : après un envoi d'un seul coup, un relais a refusé
  toutes nos signatures ([mesures.md](mesures.md)).

Vecteur : `coeur/tests/vecteurs/fichier-v1.txt`, le texte puis le seul
morceau d'un faux certificat de 55 octets, « Certificat médical de Léa
Martin, le 17 novembre 2026 ». Son étiquette :
`opl-fichier-e8da3086f8a7aa7d22367079d7dc279f`.

## Le document envoyé

Un responsable envoie un PDF à signer, ou un fichier à garder, à toute la
classe ou à quelques personnes.

```
opn-link·document·v1
<étiquette de la classe>
<identifiant>
<envoi>
<clé du responsable>
<heure>
<arrivée>
<pour>
<usage>
<avant>
<titre>
<texte du fichier>
<signature du responsable>
```

- L'identifiant et l'envoi font 16 octets tirés au hasard, en base64url. Les
  documents envoyés ensemble portent le même envoi : l'apprenant les lit
  tous, puis un seul dessin les signe.
- Il ne compte que signé par un responsable de la porte.
- Il ne change plus : l'apprenant signe ce qu'il a lu. Pour corriger un
  document, on le retire et on en envoie un autre.
- `<pour>` vaut `classe` ou `personnes`. Un document pour la classe voyage
  sur son fil, chiffré par la clé du fil. Un document pour quelques personnes
  part scellé dans la boîte de chacune. Trouvé sur le fil, il ne compte pas :
  toute la classe a la clé du fil, et un apprenant pourrait y mettre celui
  qu'il a reçu.
- `<usage>` vaut `a-signer`, `a-signer-pour-le-centre` ou `a-garder`. Un
  document à signer est un PDF (`application/pdf`). Lui seul peut avoir un
  dernier jour pour le signer (`2026-11-20`), sinon `-`.
- `a-signer-pour-le-centre` : le chef a réservé au centre les documents à
  signer. Les signatures et les contreseings ne partent alors qu'aux
  responsables dont le rôle est `centre`. Le document, lui, passe par le fil
  comme les autres : l'appareil d'un formateur le voit, et ne le garde pas,
  même celui du chef. C'est écrit dans le document, et non lu dans la porte :
  ce que l'apprenant a lu avant de signer reste vrai quand le réglage change.
- Le titre tient sur une ligne, 200 octets au plus.
- L'arrivée suit les heures de la classe, comme pour une annonce.
- Le fichier part en morceaux (partie précédente).

N'importe quel responsable de la porte retire un document :

```
opn-link·retrait·v1
<étiquette de la classe>
<identifiant de ce qui est retiré>
<clé du responsable>
<heure>
<signature du responsable>
```

Il n'est alors plus à signer, ni à garder. Celui qui l'avait signé garde sa
preuve. Une demande et un support (parties suivantes) se retirent avec le même
texte : un identifiant est tiré au hasard, il ne désigne qu'une chose.

Vecteurs : `coeur/tests/vecteurs/document-v1.txt`, le règlement intérieur
qu'Awa envoie à la classe le mardi 17 novembre 2026 à 9 h 10, à signer avant
le vendredi. Son fichier est un faux PDF de 46 octets, « %PDF-1.7 Règlement
intérieur, Centre Exemple ». `retrait-v1.txt` : Julien le retire le lendemain
à 9 h. `document-reserve-v1.txt` : Sandrine l'envoie de nouveau à 10 h 5,
réservé au centre et sans dernier jour.

## La signature d'un document

```
opn-link·signature·v1
<étiquette de la classe>
<identifiant du document>
<empreinte du PDF>
<clé de celui qui signe>
<prénom>
<nom>
<heure>
<signature contresignée>
<manière>
<trace>
<signature>
```

- L'empreinte est celle du texte du fichier : SHA-256 du PDF, en base64url. La
  signature ne compte que pour ce document et ce PDF.
- L'heure est celle de l'appareil qui signe.
- La manière vaut `dessin`, ou `nom` pour qui ne peut pas dessiner et tape son
  nom. Un nom tapé fait 200 octets au plus.
- Un dessin s'écrit `150,325;245,150 290,390;600,350` : un espace entre deux
  traits, un point-virgule entre deux points. Chaque point est en nombres
  entiers dans un cadre de 1000 sur 500, x vers la droite et y vers le bas. Un
  nombre n'a ni signe ni zéro devant. Le tout fait 6 000 octets au plus.
- Chez l'apprenant, la signature contresignée vaut `-`.
- Un responsable contresigne avec le même format : sa clé, son nom et sa
  trace, et l'empreinte de la signature de l'apprenant (SHA-256 de son texte,
  en base64url). Le contreseing ne compte que pour elle.
- Pour un même document et une même personne, la signature la plus ancienne
  compte.

L'appareil d'un responsable qui reçoit une signature rend un reçu à
l'apprenant, tout seul. C'est sa preuve d'avoir rendu le document :

```
opn-link·recu·v1
<étiquette de la classe>
<identifiant du document>
<empreinte de la signature>
<clé du responsable>
<heure>
<signature du responsable>
```

Il ne dit pas si quelqu'un a ouvert le document signé (règle 3).

Vecteurs : `coeur/tests/vecteurs/signature-v1.txt`, Léa signe le règlement
ci-dessus à 9 h 14, d'un dessin de deux traits. `recu-v1.txt`, l'appareil
d'Awa la reçoit une seconde après. `contreseing-v1.txt`, Awa contresigne à
9 h 20, de son nom tapé.

## Le document signé, en PDF

L'appareil de l'apprenant ou d'un responsable le fabrique quand quelqu'un le
demande. Il ne voyage pas : chacun le refait avec le PDF et les textes signés
qu'il garde.

- Il commence par les octets du PDF envoyé, sans aucun changement. Leur
  nombre et leur empreinte sont dans le texte du document. Le reste s'ajoute à
  la suite, comme le permet le format (ISO 32000-1, partie 7.5.6).
- Une page de signature vient après la dernière. Elle dit le titre, la classe
  et le centre, qui a signé et quand, avec sa trace, quel responsable a reçu
  la signature, qui a contresigné, et comment tout vérifier. Quand un
  responsable a vérifié l'identité de l'apprenant, elle dit qui et quand, avec
  le nom de la pièce d'identité s'il est différent. Un caractère que sa police
  n'a pas s'y écrit « ? » ; les textes joints le gardent.
- La trace va aussi dans la case de signature du PDF, s'il en a une. Une case
  seule est à l'apprenant. Quand il y en a plusieurs, leur nom dit à qui elles
  sont : l'apprenant, ou le centre pour un contreseing. Celle de l'entreprise
  ou d'un parent reste vide, comme celle dont le nom ne dit rien.
- Les textes signés sont joints au PDF, à l'octet près : `porte.txt`,
  `acceptation.txt`, `document.txt`, `signature.txt`, puis `identite.txt`,
  `recu.txt` et `contreseing.txt` s'il y en a. `verifier.txt` explique comment
  les vérifier sans Opn-Link, avec un programme d'une page. Le code de la
  classe n'y est pas.
- L'appareil qui fabrique le fichier y pose un sceau PAdES
  (`ETSI.CAdES.detached`, ECDSA P-256 avec SHA-256), avec sa clé et un
  certificat qu'elle signe elle-même. Un lecteur de PDF voit ainsi que rien n'a
  changé depuis. Il ne sait pas à qui est la clé : les textes joints le disent.

Il ne se fabrique que si les textes vont ensemble : la clé qui a signé est
celle qu'un responsable a acceptée, et celle de l'identité vérifiée, le
document est à signer, et le PDF est bien celui qu'il annonce. Un PDF chiffré,
certifié ou abîmé ne peut pas recevoir de page. L'app le dit avant l'envoi.

## La demande suivie

Un responsable demande quelque chose à toute la classe, ou à quelques
personnes. Chacune répond par un texte, un fichier, ou « C'est fait ».

```
opn-link·demande·v1
<étiquette de la classe>
<identifiant>
<clé du responsable>
<heure>
<arrivée>
<pour>
<avant>
<titre>
<texte>
<signature du responsable>
```

- L'identifiant fait 16 octets tirés au hasard, en base64url.
- Elle ne compte que signée par un responsable de la porte. Elle ne change
  plus : pour la corriger, on la retire et on en envoie une autre.
- `<pour>` vaut `classe` ou `personnes`. Elle prend le même chemin qu'un
  document : le fil de la classe, ou la boîte de chacune. Trouvée sur le fil,
  une demande à quelques personnes ne compte pas.
- `<avant>` est le dernier jour pour répondre (`2026-11-20`), ou `-`.
- Le titre tient sur une ligne, 200 octets au plus. Le texte s'écrit en
  base64url, 8 Ko au plus, ou `-` quand le titre suffit.
- L'arrivée suit les heures de la classe, comme pour une annonce.

Ce que l'apprenant répond :

```
opn-link·reponse·v1
<étiquette de la classe>
<identifiant de la demande>
<clé de l'apprenant>
<heure>
<texte>
<texte du fichier>
<signature de l'apprenant>
```

- Le texte s'écrit en base64url, 8 Ko au plus. Sans texte, ou sans fichier,
  le champ vaut `-`. Sans l'un ni l'autre, l'apprenant dit que c'est fait.
- Elle part scellée dans la boîte de chaque responsable, qui ne la garde que
  pour une personne à qui la demande est envoyée. La plus récente compte.
- Le fichier part en morceaux. Comme pour un justificatif, un responsable ne
  prend qu'une photo (`image/jpeg`) ou un PDF (`application/pdf`).

Vecteurs : `coeur/tests/vecteurs/demande-suivie-v1.txt`, Awa demande à la
classe une attestation de responsabilité civile, avant le vendredi 20 novembre
2026. Elle l'écrit le dimanche 15 à 21 h 14, et la demande arrive le lundi à
8 h. `reponse-faite-v1.txt` : Léa dit que c'est fait, le mardi à 9 h 14.
`reponse-v1.txt` : à midi, elle envoie un mot et un faux PDF de 61 octets,
« %PDF-1.7 Attestation de responsabilité civile de Léa Martin ».

## Le support de la documentation

Un responsable dépose un support dans la documentation de la classe : un
fichier, ou le lien d'un fichier rangé ailleurs.

```
opn-link·support·v1
<étiquette de la classe>
<identifiant>
<clé du responsable>
<heure>
<arrivée>
<pour>
<titre>
<texte du fichier, ou lien>
<signature du responsable>
```

- L'identifiant fait 16 octets tirés au hasard, en base64url.
- Il ne compte que signé par un responsable de la porte. Il ne change plus : on
  le retire, et on en dépose un autre.
- `<pour>` vaut `classe` ou `responsables`. Celui de la classe voyage sur son
  fil. Celui des responsables ne part que dans leurs lettres. Trouvé sur le
  fil, il ne compte pas : un apprenant ne doit pas le voir.
- Le titre tient sur une ligne, 200 octets au plus.
- Un lien commence par `https://` ou `http://`, sans espace, 2 000 octets au
  plus.
- Le fichier a n'importe quel type. L'app montre un PDF ou une image. Elle
  enregistre les autres sans les ouvrir, sous le titre du support et avec
  l'extension de leur nom.
- L'arrivée suit les heures de la classe, comme pour une annonce. Un support
  réservé aux responsables arrive aussitôt.

Vecteurs : `coeur/tests/vecteurs/support-v1.txt`, Awa dépose le TP 3 pour la
classe le mardi 17 novembre 2026 à 9 h 10, un faux PDF de 31 octets,
« %PDF-1.7 TP 3. L’adressage IP ». `support-lien-v1.txt` : Julien dépose le
lien du corrigé pour les responsables le dimanche 22 novembre à 21 h 14. Il
arrive le lundi à 8 h.

## Le suivi de la recherche

Le chef l'allume pour sa classe. Le questionnaire est un réglage de la porte :
`recherche:`, puis ce texte en base64url. Il n'a pas de signature à lui, le chef
signe la porte.

```
opn-link·questionnaire·v1
<recherche>
<semaines>
<depuis>
<sorte> <question>   (une ligne par question)
```

- `<recherche>` vaut `alternance` ou `stage`.
- Il revient toutes les `<semaines>` semaines, de 1 à 52. L'app propose 1, 2
  ou 4.
- `<depuis>` est le lundi où le suivi commence (`2026-11-16`). Les périodes se
  comptent de là. Rien ne part sur les relais quand l'une commence : chaque
  appareil la connaît.
- `<sorte>` vaut `nombre` ou `texte`. La question tient sur une ligne, 200
  octets au plus, et il y en a dix au plus.
- « Où en es-tu » n'est pas dans la liste : elle est toujours posée.
- Un questionnaire que l'app ne sait pas lire vient d'une version plus récente.
  Il reste dans la porte, et l'app ne le montre qu'au chef, en lui disant de se
  mettre à jour. Éteint puis rallumé, il revient tel quel.

À chaque période, l'apprenant fait le point :

```
opn-link·point·v1
<étiquette de la classe>
<clé de l'apprenant>
<période>
<heure>
<avancée>
<texte du fichier>
<sorte> <réponse> <question>   (une ligne par question)
<signature de l'apprenant>
```

- `<période>` est le lundi où elle commence. Pour une même période, le point le
  plus récent compte.
- `<avancée>` vaut `avance`, `bloque` ou `trouve`.
- Le fichier est ce qu'il joint s'il le veut, ou `-`. Un responsable ne prend
  qu'une photo (`image/jpeg`) ou un PDF (`application/pdf`).
- Les questions sont écrites avec leurs réponses : elles gardent leur sens quand
  le chef change le questionnaire. Un nombre s'écrit en chiffres. Un texte
  s'écrit en base64url, ou `-` s'il est vide. Les réponses ne dépassent pas 8 Ko
  ensemble.
- Il part scellé dans la boîte de chaque responsable, et nulle part ailleurs.

Vecteurs : `coeur/tests/vecteurs/questionnaire-v1.txt`, le questionnaire tout
prêt, chaque semaine à partir du lundi 16 novembre 2026. `point-v1.txt` : Léa y
répond ce lundi à 9 h 20, 4 candidatures, 1 réponse, 0 entretien, et ça avance.
`point-trouve-v1.txt` : le lundi 7 décembre à 18 h 05, elle a trouvé, et joint un
faux PDF de 49 octets, « %PDF-1.7 Contrat d’apprentissage de Léa Martin ».

## Ce que lit un tuteur

Un tuteur ouvre une page depuis un mail, sans app ni compte. Il y lit les
présences et les absences d'un seul apprenti, telles que les disent les
feuilles closes. Les responsables tirent une clé P-256 pour chaque apprenti
suivi, et se la partagent.

```
opn-link·tuteur·v1
<clé publique du lien>
<prénom>
<nom>
<classe>
<centre>
<mail du centre>
<heure>
<premier jour>
<date> <demi> <ce que dit la feuille>
…
<signature, par la clé du lien>
```

- Le lien, ce sont les 16 premiers octets du SHA-256 de `opn-link·tuteur·v1`
  suivi de la clé publique, sur ses 65 octets : 22 caractères. Celui qui a
  le lien peut lire. Seuls les responsables, qui ont la clé secrète, peuvent
  écrire.
- HKDF-SHA-256 sur ces 16 octets, sel `opn-link·tuteur·v1`, info `tuteur`, 48
  octets : les 16 premiers donnent l'étiquette `opl-tuteur-` et leur écriture
  hexadécimale, les 32 suivants la clé qui chiffre le texte (`OPC1.`).
- Une ligne par demi-journée où l'appel a été clos, sur huit semaines au
  plus : `2026-11-17 matin absent`, `justifiee`, ou l'heure de la présence. Le
  motif d'une absence n'y est jamais.
- La version 2 (`opn-link·tuteur·v2`) s'écrit quand le formateur a corrigé une
  de ces demi-journées après la clôture. Sa ligne finit par le nombre de
  corrections qu'elle a reçues, sur toutes ses feuilles : `2026-11-17 matin
  absent 1`. Une présence qu'il a notée dit `notee` et pas d'heure, puisque
  personne ne l'a signée. Le reste ne change pas, ni le lien ni sa clé. Sans
  correction, le texte est en version 1 et le nombre ne s'écrit pas.
- Le premier jour est celui dont parlent ces lignes. Avant lui, elles ne
  disent rien, même pas qu'il n'y avait pas cours.
- À la place du premier jour, `fini` arrête le partage, et aucune ligne ne
  suit.
- Le mail du centre s'écrit `-` quand personne ne l'a donné.

La page vérifie que la clé publique donne bien le lien, puis la signature.
Chaque responsable publie ce que disent les feuilles qu'il a : la page
rassemble les textes des trente derniers jours, durée de vie de l'événement
qui les porte. Pour une même demi-journée, le texte qui connaît le plus de
corrections l'emporte : ceux d'avant disent encore ce que la feuille disait.
S'ils en connaissent autant, une présence l'emporte sur une absence, et une
absence justifiée sur une absence qui ne l'est pas. Entre deux présences, la
première heure compte, et une présence signée l'emporte sur une présence
notée. Un responsable qui reçoit une feuille corrigée publie donc à nouveau.
Quand la classe est en deux groupes, une absence ne s'y écrit pas avant la
feuille de l'autre groupe, ou le lendemain si elle n'arrive pas.
Les noms et le mail du centre sont ceux du texte le plus récent. Un partage
arrêté le reste.

Vecteurs : la clé secrète de 32 octets valant `51` donne le lien
`oIrWXfnX9bZ6h4ATdHZSZA` et l'étiquette
`opl-tuteur-82d8816ee6e371085439fd4d2c0e0281`.
`coeur/tests/vecteurs/tuteur-v1.txt` dit que Karim Benali était au centre le
lundi 16 novembre 2026, puis absent le mardi matin.
`coeur/tests/vecteurs/tuteur-chiffre-v1.txt` est le même texte, chiffré.
`coeur/tests/vecteurs/tuteur-v2.txt` dit, le mardi soir, qu'une correction a
noté sa présence du matin.

## La feuille de présence

Un journal où l'on ne peut qu'ajouter. La première ligne dit sa version,
`opn-link·feuille·v2`, puis une ligne par événement, ses champs séparés par
des tabulations :

```
<n>	<heure>	<sorte>	<champs…>
```

- `<n>` compte les lignes à partir de 0. `<heure>` est l'heure de
  l'appareil du formateur.
- L'empreinte d'une ligne : SHA-256 de la version (`opn-link·feuille·v2`), de
  l'empreinte de la ligne d'avant (32 octets à zéro pour la première), et du
  texte de la ligne. On ne peut rien changer, retirer ou intercaler sans que
  les empreintes suivantes changent.
- Une ligne signée (`cloture`, `correction`) finit par la signature du
  formateur, faite sur l'empreinte du texte de la ligne sans sa signature.
- L'empreinte de la dernière ligne part au registre public, trente secondes
  après la clôture, puis après chaque correction (partie « Le registre
  public »).

Les sortes de lignes :

| Sorte | Champs |
|---|---|
| `ouverture` | étiquette de la classe, séance, date, demi, clé du formateur, engagement, puis prénom, nom et clé de chaque inscrit |
| `presence` | `reseau` ou `qr`, la présence |
| `ici` | clé de l'apprenant, qui a signé sur l'appareil du formateur |
| `retard`, `depart` | clé de l'apprenant, heure |
| `cloture` | présents, absents, secret de l'appel, signature |
| `reouverture` | rien : la clôture est annulée, dans les trente secondes |
| `correction` | clé de l'apprenant, `present` ou `absent`, heure d'arrivée, heure de départ, motif, signature |

Qui vérifie une feuille rejoue chaque ligne avec les règles de l'appel. Une
fois le secret révélé, il revérifie chaque code. Il n'a besoin de rien
d'autre que la feuille.

La dernière correction d'un apprenant dit tout de lui : s'il était là, et à
quelles heures. `present` lui rend sa signature, s'il avait signé avant la
clôture. Sinon, sa présence est notée par le formateur : elle n'est pas signée,
et l'app le dit partout où elle la montre.

- Un `-` à la place d'une heure : celle du cours. À la place du motif : il n'y
  en a pas. Les heures remplacent le retard et le départ notés pendant l'appel.
- Une absence n'a pas d'heure. L'arrivée est avant le départ, et aucune heure
  n'est après celle de la correction.
- Le motif est obligatoire quand la correction ne donne aucune heure.

Seul le responsable qui a signé la feuille la corrige, avec la clé qui l'a
ouverte. Dans l'app, la correction attend trente secondes sur son appareil, le
temps d'annuler (règle 6). Elle s'écrit ensuite, et la feuille repart aux autres
responsables et au registre public.

La version 1 (`opn-link·feuille·v1`) n'a pas les deux heures dans une
correction : seulement `present` ou `absent`, puis le motif, qui est alors
obligatoire. L'app la lit toujours. Un appel ouvert avec elle se finit avec
elle, et la feuille close ne se corrige plus.

Vecteurs : `coeur/tests/vecteurs/feuille-v1.txt`. Une présence par le réseau,
une clôture, puis une correction. Son empreinte :
`dbf1a4850aa7bf151b5208c11381da4a82002af7b2b5a2397e7a76ae9c873480`.
`feuille-v2.txt` est le même appel, puis deux corrections : Yanis arrive à
9 h 40, sans motif, et Léa part à 11 h. Son empreinte :
`3bc2bc4455c5915746f8dd5ec40165bd3c533718c978e1b4cc33193cc6f2a2b9`.

## Le registre public

OpenTimestamps date une empreinte sans rien savoir d'elle : ses serveurs
rassemblent celles qu'ils reçoivent, et inscrivent leur racine dans la chaîne
Bitcoin. L'app y dépose l'empreinte d'une feuille close, puis celle de chaque
correction. Personne ne peut ensuite prétendre que la feuille a été écrite plus
tôt, ni la réécrire après coup.

- Ce qui part : le SHA-256 de l'empreinte suivie de 16 octets tirés au hasard,
  32 octets en tout. Le registre ne voit ni la feuille ni son empreinte.
- À qui : `https://a.pool.opentimestamps.org`,
  `https://b.pool.opentimestamps.org` et `https://a.pool.eternitywall.com`, par
  un `POST` à `/digest`, sans aucun en-tête à nous. Une seule réponse suffit.
- La réponse : la suite des calculs qui mène au message que le serveur promet
  d'inscrire, et son adresse. L'app refuse plus de 1 500 octets.
- La preuve : un fichier `.ots`, celui de l'outil `ots`. On y trouve
  l'empreinte, les 16 octets, puis ce que chaque serveur a répondu. Elle voyage
  et se garde en base64url.
- La suite : en général dans l'heure, le serveur donne le reste du chemin, par
  un `GET` à `<son adresse>/timestamp/<message promis, en hexadécimal>`. L'app
  refuse plus de 10 000 octets. La preuve est complète dès qu'elle mène à un
  bloc de la chaîne.
- Qui et quand : l'appareil qui a tenu l'appel dépose la feuille, et envoie la
  preuve aux autres responsables. Sans réponse, il recommence au bout d'une
  minute. Chacun demande ensuite la suite de son côté, une heure après le dépôt,
  puis de plus en plus rarement tant que la preuve n'est pas complète.
- L'adresse où demander la suite est dans la preuve, qui vient parfois d'un
  autre appareil. L'app ne va qu'aux calendriers d'`opentimestamps.org` et
  d'`eternitywall.com`.
- Ce que le registre voit d'autre : l'adresse réseau, comme tout serveur, et le
  site d'où vient la demande, que le navigateur ajoute de lui-même (`Origin`).

L'app relit la preuve et refait ses calculs, mais elle n'a pas la chaîne
Bitcoin. Qui vérifie regarde si le bloc a bien la racine que trouve la preuve,
dans un explorateur, ou avec `ots verify -d <empreinte> <fichier>`.

Vecteurs : `coeur/tests/vecteurs/registre-attente-v1.txt`, la preuve de la
feuille d'exemple, déposée pour de vrai dans la nuit du 22 au 23 décembre 2026.
Les 16 octets y valent tous `05`, et `registre-reponses-v1.txt` garde ce que les
trois serveurs ont répondu. Vingt-cinq minutes plus tard, l'un d'eux donnait la
suite (`registre-suite-v1.txt`), qui mène au bloc 981 247 : la preuve complète est
dans `registre-complete-v1.txt`.

## La feuille de présence, en PDF

L'appareil d'un responsable fabrique ce fichier quand il exporte une feuille
close, ou celles d'un mois. Il ne voyage pas.

- C'est un PDF/A-3b (ISO 19005-3), le format de l'archivage qui accepte des
  pièces jointes. Ses polices et ses gris sont dans le fichier.
- Une page par demi-journée : la classe et le centre, la date, les heures du
  cours et qui a tenu l'appel. Puis une ligne par inscrit, par nom de famille :
  l'heure de sa signature, comment elle est arrivée, sa ligne dans le journal et
  la durée de sa présence, ou le mot « Absence » à la place de la signature. Une
  absence justifiée le dit, sans son motif. Une correction s'écrit dessous, avec
  qui, quand, les heures et le motif qu'elle donne.
- La durée va du début à la fin du cours, d'après les horaires de la porte. Un
  retard et un départ la raccourcissent, notés pendant l'appel ou par une
  correction.
- Celles d'un mois commencent par un récapitulatif : une colonne par
  demi-journée, puis les présences, les absences et la durée de chacun. Un
  fichier ne porte qu'un mois.
- Deux groupes qui ont fait l'appel la même demi-journée ont chacun leur page, et
  une seule colonne dans le récapitulatif. Sur la page d'un groupe, une personne
  que l'autre appel a vue est écrite « Autre groupe », avec qui a tenu cet autre
  appel. Elle ne compte pas parmi les absences.
- Les identités vérifiées se disent une fois, à la fin de la demi-journée ou sous
  le récapitulatif du mois : qui a vérifié qui, jour par jour, avec le nom de la
  pièce d'identité s'il est différent. Quand le centre le demande, la page nomme
  aussi ceux qu'il reste à vérifier. S'il ne le demande pas et que personne ne
  l'est, elle n'en parle pas. Une identité qui ne se vérifie pas n'y est pas.
- Les heures sont celles du fuseau de l'appareil, que la page nomme.
- Un caractère que la police n'a pas s'écrit « ? ». Le journal joint le garde.
- Les pièces jointes : le journal de chaque feuille à l'octet près
  (`2026-11-17-matin.txt`, puis `2026-11-17-matin-2.txt` pour un deuxième
  groupe), ses preuves du registre public (`2026-11-17-matin.1.ots`), et la
  porte de la classe à la clôture (`porte-1.txt`). `identites.txt` a les
  identités vérifiées des personnes de ces feuilles, séparées par une ligne
  vide, et la porte d'aujourd'hui les accompagne : elle seule nomme un
  responsable arrivé après l'appel. `verifier.txt` explique comment les
  vérifier sans Opn-Link, avec un petit programme en Python. Le code de la
  classe n'y est pas.
- Le sceau est celui d'un document signé, avec la clé de l'appareil qui exporte.

Le fichier ne se fabrique que si chaque journal a toujours l'empreinte qu'il
avait quand l'appareil l'a vérifié en entier, et si chaque preuve du registre date
une de ses lignes.

## Les durées de vie

Chaque donnée a une durée de vie ([regles.md](regles.md), règle 9). Le
tableau est dans [architecture.md](architecture.md), partie « Le moins de
données possible ». Pour l'appel :

- le secret de l'appel vit sur les appareils du formateur jusqu'à la
  clôture, puis dans la feuille ;
- la feuille vit chez le centre, ou chez le chef, de 5 à 10 ans. Chez les
  autres, jusqu'à la fermeture de la classe. Ses preuves du registre public
  vivent avec elle ;
- un envoi qu'aucun relais n'a encore accepté vit sur l'appareil jusqu'à ce
  qu'un relais l'accepte, au plus jusqu'à l'expiration de son événement :
  7 jours pour une lettre, 30 pour un message privé et pour la porte ;
- l'annonce de l'appel reste trente jours sur les relais : un apprenant qui
  rouvre l'app plus tard apprend encore son absence. Sur son téléphone, huit
  semaines, pour sa semaine et « Mes présences » ;
- un document envoyé, ses signatures, ses contreseings et ses reçus restent
  trente jours sur les relais. Le document signé vit chez le centre, ou chez
  le chef, de 5 à 10 ans. Chez les autres, jusqu'à la fermeture de la
  classe ;
- une demande suivie, les réponses, leurs fichiers, les relances et les reçus
  restent trente jours sur les relais. Sur les appareils, ils vivent jusqu'à la
  fermeture de la classe. Une réponse qui en remplace une autre l'efface, avec
  son fichier ;
- un point sur la recherche, le fichier joint et le reçu restent trente jours sur
  les relais. Sur les appareils, ils vivent jusqu'à la fermeture de la classe. Un
  point qui en remplace un autre l'efface, avec son fichier ;
- un support et son fichier restent trente jours sur les relais, et y repartent
  tant que la classe dure. Sur les appareils, ils vivent jusqu'à la fermeture
  de la classe. Quand un responsable le retire, son fichier s'efface partout.
  Sur le téléphone d'un apprenant, un fichier ne vient que s'il l'ouvre ;
- une justification reste trente jours sur les relais. Sur le téléphone de
  l'apprenant, huit semaines. Chez les responsables, jusqu'à la fermeture de
  la classe ;
- un justificatif reste sept jours sur les relais. Le téléphone de
  l'apprenant efface sa copie dès qu'un responsable l'a reçu, et au plus tard
  avec la justification, au bout de huit semaines. Chez les responsables, il
  vit jusqu'à la fermeture de la classe, ou jusqu'à ce que l'apprenant le
  retire ;
- le prochain cours reste sur les relais jusqu'au surlendemain du cours. Sur
  le téléphone de l'apprenant, le plus récent seulement, jusqu'à sept jours
  après sa date ;
- les présences signées restent huit semaines sur le téléphone de
  l'apprenant. Ce qu'un formateur a corrigé de lui aussi, et la lettre qui le
  porte, trente jours sur les relais ;
- ce que se disent les appareils d'une même personne reste trente jours sur les
  relais. Un appareil retiré et une classe quittée s'y disent un an : un ordinateur
  peut rester éteint tout un été. Un appel n'y reste que deux jours, ce qui se montre à
  la salle un jour, et ce qui sert à relier une heure. Les fichiers d'une classe et d'un paquet y restent sept jours :
  passé ce temps, un appareil les redemande. La liste de ses appareils, et ce que
  chacun a lu et dit sur leur fil, vivent sur l'appareil tant qu'il en reste deux ;
- la copie que rouvre la phrase de secours reste 180 jours sur les relais, et
  repart tant que l'app s'ouvre. Elle s'efface quand la personne l'arrête. La
  phrase et l'état de la copie vivent sur l'appareil jusqu'à ce qu'on l'efface.
  Quand quelqu'un a changé d'appareil, les responsables le gardent jusqu'à la
  fermeture de la classe ;
- ce qu'un responsable redemande aux autres reste trente jours sur les relais, et ce
  qu'ils lui rendent sept. Chacun se souvient trente-deux jours de ce qu'on lui a
  redemandé ;
- les demi-journées où l'appel a été clos restent huit semaines chez le
  formateur : l'app y apprend le rythme de la classe pour proposer le
  prochain cours ;
- une invitation d'adjoint vit sept jours chez le chef. Les passations vivent
  avec la porte, jusqu'à la fermeture de la classe ;
- les secrets gardés vivent avec la classe sur l'appareil, et partent avec
  elle ;
- un message privé reste trente jours après son arrivée sur les relais. Sur
  les appareils, il vit jusqu'à la fermeture de la classe ;
- le tuteur d'un apprenant, son adresse et la clé de son lien vivent chez les
  responsables jusqu'à la fermeture de la classe, ou jusqu'à l'arrêt du
  partage. Ils en gardent ensuite la date, pour qu'un appareil longtemps
  fermé ne le reprenne pas ;
- ce que lit un tuteur reste trente jours sur les relais, et repart toutes
  les trois semaines tant que le partage dure. Sa page ne garde rien sur son
  appareil ;
- le mail du centre vit jusqu'à la fermeture de la classe, ou jusqu'à ce qu'un
  responsable le retire. Qui a préparé un mail pour une entreprise, et quand,
  se garde huit semaines, comme la feuille. Ce que les responsables ont fait
  d'une feuille ou d'une absence qui manque aussi ;
- l'annonce d'un appel qu'un autre responsable tient se garde le jour même, puis
  tant que sa feuille n'est pas là, huit semaines au plus ;
- une identité vérifiée reste trente jours sur les relais, et se redit à un
  nouvel adjoint. Sur les appareils, la plus récente de chacun vit jusqu'à la
  fermeture de la classe. Chez le centre, ou chez le chef, elle vit ensuite
  avec les feuilles et les documents qu'elle accompagne. Le QR d'un téléphone
  ne se garde pas ;
- la lettre qui porte une feuille close aux autres responsables, et celle qui
  porte sa preuve, restent trente jours sur les relais. Chacun garde huit
  semaines ce que dit la feuille, pour les écrans de tous les jours. La feuille
  entière est à part, avec ses preuves : dix ans au plus.

## L'événement Nostr

- La sorte 8571, celle de la boîte aux lettres d'OpenContact, gardée par six
  relais sur sept (mesuré).
- Les étiquettes : `["x", <étiquette>]`, celle d'une boîte, d'une classe,
  d'un fil ou d'un fichier, et `["expiration", <secondes>]` (NIP-40).
- Le contenu : une lettre `OPB1.` pour une boîte, `OPC1.` pour le reste.
- Une clé jetable secp256k1 par événement, qui signe l'identifiant calculé
  comme NIP-01 le demande (`coeur/src/nostr.rs`).
- Un morceau de coffre a une autre sorte, une étiquette `d` au lieu de `x`, et
  toujours le même auteur (« Le coffre »).

## Ce que les relais gardent

Un événement expire au plus tard trente jours après son arrivée. Un morceau de
coffre expire au bout de 180 jours, et ce qui efface quelque chose des autres
appareils d'une personne, `retire` et `quittee`, au bout d'un an. Ce que la classe
doit encore pouvoir lire repart avant, depuis l'appareil d'un responsable, celui qui
l'a écrit ou un autre.
L'appareil regarde une fois par jour, quand il a relu tout le fil et la porte : il
sait alors ce qu'un autre a retiré, et ce qu'un autre a déjà redonné.

- La porte, les passations et les noms corrigés des responsables repartent
  quand aucune copie n'a moins d'un jour.
- Une annonce, un document, une demande ou un support pour toute la classe
  repartent quand aucune copie n'a moins de trois semaines. Le fichier part
  d'abord, puis le texte : un texte récent sur le fil dit que son fichier l'est
  aussi. Un appareil qui n'a pas le fichier laisse faire un autre.
- Un retrait repart comme le texte qu'il retire, jusqu'à la fermeture de la
  classe : un téléphone fermé plus d'un mois l'apprend en se rouvrant.
- Un document ou une demande à quelques-uns ne passe pas par le fil. Une
  relance le porte de nouveau, avec son fichier. Son retrait repart toutes les
  trois semaines, de l'appareil qui l'a signé.
- Le fichier d'un support réservé aux responsables repart au bout de trois
  semaines, si les relais n'en ont pas de plus récent.
- Un apprenant renvoie sa signature ou sa réponse, avec son fichier, au
  responsable dont il n'a pas de reçu, au bout de trois semaines, ou quand on
  la lui redemande.

## Ce qui manque à un responsable

Celui qui a perdu son téléphone n'a plus les feuilles closes, ni ce que la classe lui a
rendu. Celui dont l'app est restée fermée vingt-cinq jours a pu manquer des lettres, que
les relais n'ont plus. Les autres responsables ont encore tout. Son appareil le leur
redemande, et le leur répond, sans que personne ait rien à faire.

Trois contenus voyagent pour cela dans la lettre entre responsables :

- `{"v":1,"t":"reprise"}`, à tous : celui qui écrit a repris sa place sur un autre appareil,
  à l'heure de la lettre ;
- `{"v":1,"t":"il-manque","a":[...],"depuis":...,"ai":{...}}` : il redemande ce qui a changé
  depuis l'heure `depuis`, ou tout si elle est à zéro. `a` a les clés de ceux à qui il le
  demande, et chacun a sa lettre. `ai` a l'empreinte de chaque paquet qu'il a déjà. Une
  demande remplace celle d'avant. Avec une liste `a` vide, il ne demande plus rien ;
- `{"v":1,"t":"voici","pour":...,"depuis":...,"paquets":[...],"nom":...,"fichiers":[...]}`, à
  celui qui a demandé : un paquet (`nom`), dans des fichiers `application/gzip`. `pour` est
  l'heure de sa demande, et `paquets` a les noms de tous ceux qui lui sont rendus. Celui qui
  répond a lui-même tout reçu depuis l'heure `depuis`. Elle n'y est pas s'il lui manque des
  choses, à lui aussi.

Les deux premières restent trente jours sur les relais, la dernière et ses fichiers sept.

Les paquets sont ceux du fil de ses appareils, `feuilles 2026-11` et
`document <identifiant>`. Avant eux part le paquet `classe`, une liste de paires, la sorte
d'une chose puis la chose :

- `etat` : ce que porte la lettre `classe` ;
- `documents`, `demandes`, `supports` : ce que la lettre du même nom dit de l'un d'eux. Un
  document réservé au centre ne va qu'au centre, ses signatures aussi ;
- `identites` : le texte signé d'une identité ;
- `justifications`, `suites`, `mails`, `appels` : une absence justifiée, ce qui a été fait
  d'une feuille ou d'une absence qui manque, un mail préparé, l'annonce d'un appel ;
- `reponses`, `points` : la réponse d'un apprenant (`cle`) à une demande (`demande`), ou son
  point sur sa recherche, sans texte signé : un responsable ne le garde pas ;
- `relances`, `reprises` : la dernière relance d'un apprenant sur sa recherche, et quand
  quelqu'un a changé d'appareil, avec sa clé (`cle`).

L'empreinte d'un paquet a douze caractères : le début, en hexadécimal, du SHA-256 de ses
lignes, triées et séparées par `\n`. Une feuille a une ligne, l'empreinte de son journal, un
espace, puis le nombre de lignes que date chacune de ses preuves, du plus petit au plus
grand, séparés par des virgules. Une signature aussi : la clé de l'apprenant, l'heure de la
signature, et `true` si elle est contresignée, `false` sinon, séparées par des espaces. Celui
qui répond ne rend pas un paquet qui a la même empreinte chez lui.

L'appareil demande à un seul d'abord, dans l'ordre de la porte, puis à un autre chaque jour,
tant qu'il n'a pas tout. Quelqu'un du centre commence par le centre. Quand tous sont
sollicités et que rien ne vient, il redemande toutes les trois semaines. Il s'arrête quand
l'un d'eux, qui avait tout, lui a tout rendu, et le dit aux autres. Si personne n'a les
feuilles d'avant une date, il garde cette date et n'en demande plus.

Celui qui répond envoie ses paquets l'un après l'autre, et reprend où il en était si l'app
se ferme. S'il a plusieurs appareils, celui qui tient la place répond, ou un autre au bout
de deux minutes.

Celui qui reçoit vérifie chaque texte signé, comme pour un paquet de son propre fil. Une
absence justifiée, une réponse ou un point n'en ont pas : il les tient de ce responsable, et
ne garde que ceux des membres de la classe. Il laisse ce qui a déjà fait son temps, et ce qui
n'a pas la forme attendue. Les feuilles qui lui manquaient sont à exporter. Un message privé
ne revient pas : il n'est qu'à ceux qui l'ont écrit et reçu. Le fichier d'une réponse, d'un
point ou d'une absence ne revient que si les relais l'ont encore.

## Les lettres du prototype

Le prototype fait passer ces lettres, en JSON, scellées dans la boîte du
destinataire. Elles ne sont pas encore figées.

| Lettre | De qui, à qui | Ce qu'elle porte |
|---|---|---|
| `presence` | l'apprenant, au formateur | sa présence `OPS1.` |
| `recu` | le formateur, à l'apprenant | la séance, l'heure de réception et le nom de qui l'a reçue |
| `refus` | le formateur, à l'apprenant | la séance, le code de l'erreur, la clé de ce formateur (`de`) et la présence refusée (`presence`). Une présence n'est refusée qu'une fois que tous les appels encore ouverts de sa séance l'ont refusée. Avant le 23 décembre 2026, `de` et `presence` n'y sont pas : le refus compte tout de suite |
| `entree` | l'apprenant, à chaque responsable | sa demande d'entrée. Avec `reprise`, il a repris sa place sur un autre appareil. Le responsable qui le connaît le note et lui renvoie `admis`. Celui qui ne le connaît pas y lit une demande comme une autre |
| `admis` | le responsable, à l'apprenant | la porte, l'acceptation et le secret du fil |
| `adjoint` | l'adjoint invité, au chef seul | sa demande, signée comme celle d'un apprenant, et le jeton de l'invitation |
| `nom` | l'apprenant, à chaque responsable | son nom corrigé (partie « Le nom corrigé ») |
| `responsables` | un responsable, à chacun des autres, et à lui-même s'il a plusieurs appareils | la porte et les passations, puis une lettre entre responsables (partie du même nom) |
| `message` | l'apprenant ou un responsable, à celui à qui il écrit | le code de la classe, et le message privé signé (partie « Le message privé ») |
| `feuille` | le responsable qui a tenu l'appel, à chacun des autres, et à lui-même s'il a plusieurs appareils | le code de la classe, le journal de la feuille close, et la porte de la classe ce jour-là (`porte`), quand la clôture ne s'annule plus |
| `justification` | l'apprenant, à chaque responsable | le code de la classe, et la justification signée (partie « La justification d'une absence ») |
| `suivi` | un responsable, à l'apprenant | le code de la classe, et une lettre signée comme entre responsables : un tuteur voit ses présences, ou ne les voit plus |
| `correction` | le responsable qui a corrigé sa feuille, à l'apprenant dont elle parle | le code de la classe, et une lettre signée comme entre responsables : ce que la feuille dit de lui maintenant |
| `identite` | le responsable qui l'a vérifiée, à l'apprenant | le code de la classe, et la vérification signée (partie « L'identité vérifiée »). « Moi » le dit, et le PDF que l'apprenant fait la porte |
| `document` | un responsable, à chaque apprenant choisi | le code de la classe, et un document ou son retrait (partie « Le document envoyé »). Ceux de toute la classe passent par son fil |
| `relance` | un responsable, à chaque apprenant qui n'a pas signé | le code de la classe, le document, et une lettre signée comme entre responsables, `{"v":1,"t":"relance","document":<identifiant>}` |
| `signature` | l'apprenant, à chaque responsable, ou au centre seul quand le document lui est réservé | le code de la classe, sa signature (partie « La signature d'un document »), et l'heure de l'envoi (`quand`). Une signature renvoyée demande un nouveau reçu |
| `recu-signature` | l'appareil d'un responsable, à l'apprenant | le code de la classe et le reçu |
| `contreseing` | un responsable, à l'apprenant, aux autres responsables qui reçoivent la signature, et à lui-même s'il a plusieurs appareils | le code de la classe, la clé de l'apprenant et le contreseing de sa signature |
| `demande-suivie` | un responsable, à chaque apprenant choisi | le code de la classe, et une demande ou son retrait (partie « La demande suivie »). Celles de toute la classe passent par son fil |
| `relance-demande` | un responsable, à chaque apprenant qui n'a pas répondu, ou à qui il redemande une réponse | le code de la classe, la demande, et une lettre signée comme entre responsables, `relance` |
| `reponse` | l'apprenant, à chaque responsable | le code de la classe, sa réponse, et l'heure de l'envoi (`quand`). Une réponse renvoyée demande un nouveau reçu |
| `recu-reponse` | l'appareil d'un responsable, à l'apprenant | le code de la classe, et une lettre signée comme entre responsables, `recu`. Il part quand la réponse et son fichier sont là, sans dire si quelqu'un les a ouverts (règle 3) |
| `point` | l'apprenant, à chaque responsable | le code de la classe, son point sur la recherche (partie « Le suivi de la recherche »), et l'heure de l'envoi (`quand`). Un point renvoyé demande un nouveau reçu |
| `recu-point` | l'appareil d'un responsable, à l'apprenant | le code de la classe, et une lettre signée comme entre responsables, `recu-point`. Il part quand le point et son fichier sont là |
| `relance-recherche` | un responsable, à chaque apprenant dont il attend des nouvelles | le code de la classe, et une lettre signée comme entre responsables, `relance-recherche` |
| `arrive` | un responsable, à l'apprenant | le code de la classe, l'étiquette et l'empreinte du justificatif que son appareil a reçu en entier. L'apprenant ne le croit que si les deux sont les bonnes : l'étiquette se lit sur les relais, l'empreinte seulement dans la justification. Elle ne dit pas si quelqu'un l'a ouvert (règle 3) |

Jusqu'au 29 décembre 2026, l'écran de la salle était une page à part, avec ses lettres :
`appel`, `compte`, `clos`, `reouvert`, `classe`, `montrer` et `ensemble`. L'app ne les lit
plus.

Une feuille gardée ne laisse sa place qu'à un journal qui commence par le sien,
ligne pour ligne (règle 5). La porte qui l'accompagne dit les horaires du jour et
qui était responsable. Si elle ne se lit pas, ou si aucun responsable de la classe
ne l'a signée, l'appareil garde la sienne à la place.

La lettre entre responsables porte en contenu
`{"v":1,"t":"classe","etat":{...}}` : la porte, les passations, le secret du
fil, les acceptations, les demandes, les clés laissées dehors, les
demi-journées de cours, le prochain cours, le tuteur de chaque apprenant et
le mail du centre. Celui qui la reçoit met d'abord sa porte à jour avec celle
qui voyage à côté, vérifie la signature avec les responsables de cette porte,
puis fusionne : les listes s'unissent, une acceptation ne compte que signée
par un responsable, la première acceptation d'un apprenant gagne, et ce qui
ne peut être qu'un, le prochain cours ou le tuteur d'un apprenant, suit le
plus récent. Rien ne se retire ainsi.

Les relais rendent les lettres de la semaine à chaque ouverture. Un appareil
les lit toutes, puis répond une fois, si un autre responsable en sait moins
que lui, et si rien n'a été écrit à tous depuis six jours. Un appareil resté
fermé plus de sept jours, durée de vie de ces lettres, écrit en rouvrant ce
qu'il sait.

Les relais rendent le plus récent d'abord. Une porte peut donc arriver avant
la passation qui fait de son auteur le chef, et un message, une annonce, une
feuille ou une justification avant la lettre qui présente celui qui signe.
L'appareil les garde en mémoire, deux cents au plus par sorte, et les relit
quand la porte ou les membres changent. Ils ne s'affichent pas avant. Une preuve
du registre public attend de même sa feuille.

Trois contenus redemandent et rendent ce qui manque à un responsable (partie « Ce qui
manque à un responsable »). D'autres voyagent dans la même lettre signée, et restent trente
jours sur les relais :

- `{"v":1,"t":"tuteur","tuteur":{...}}`, aux autres responsables : le dernier
  mot sur le tuteur d'un apprenant, la clé de l'apprenant (`cle`), la date
  (`quand`), et, tant que le partage dure, la clé du lien (`secret`) et
  l'adresse (`mail`). Un arrêt se redit toutes les trois semaines ;
- `{"v":1,"t":"mail","cle":...,"date":...,"demi":...}`, aux autres
  responsables : le mail qui prévient l'entreprise de cette absence est
  préparé ;
- `{"v":1,"t":"suite","quoi":...,"cle":...,"date":...,"demi":...}`, aux autres
  responsables : ce qu'il vient de faire d'une feuille ou d'une absence qui
  manque. `relance` : il redemande cette feuille au responsable de cette clé,
  qui tient l'appel. `sans-feuille` : il ne l'attend plus. `message` : il a écrit
  à l'apprenant de cette clé pour son absence. Avec `annulee`, c'est défait. La
  plus récente compte, pour une même feuille ou une même absence. L'appareil
  relancé, s'il a clos sa feuille, la renvoie à tous les autres responsables :
  ils voient la relance, et ne relancent pas. Une feuille qu'on n'attendait plus
  compte quand même en arrivant ;
- `{"v":1,"t":"preuve","date":...,"demi":...,"longueur":...,"preuve":...}`, aux
  autres responsables : la preuve du registre public (`.ots`, en base64url) qui
  date les `longueur` premières lignes de la feuille que l'auteur a tenue ce
  jour-là. L'heure de la lettre est celle du dépôt ;
- `{"v":1,"t":"suivi","cle":...,"suit":true}`, à l'apprenant. Il ne dit pas
  `tuteur` : renvoyé par l'apprenant à un responsable, il passerait pour un
  arrêt du partage ;
- `{"v":1,"t":"correction","cle":...,"date":...,"demi":...,"present":true,"arrivee":...,"depart":...,"motif":...}`,
  à l'apprenant : ce que dit de lui une feuille corrigée. Les deux heures et le
  motif n'y sont que s'il y en a. La plus récente d'une demi-journée compte.
  Elle ne part pas pour une feuille de plus de huit semaines, ni pour une
  absence quand la feuille d'un autre groupe a vu l'apprenant la même
  demi-journée ;
- `{"v":1,"t":"identites","identites":[...]}`, aux autres responsables : des
  identités vérifiées, chacune dans son texte signé. Au-delà de 40 000
  octets, il y a plusieurs lettres. Toutes se redisent à un nouvel adjoint, et
  après plus de sept jours sans ouvrir l'app ;
- `{"v":1,"t":"documents","documents":[...]}`, aux autres responsables : ce
  que l'appareil sait des documents. Pour chacun, son texte signé (`texte`),
  celui de son retrait (`retrait`), les clés de ceux à qui il est envoyé si
  ce n'est pas toute la classe (`pour`), et les relances, qui et quand
  (`relances`). Quand une relance n'est allée qu'à un apprenant, sa clé y est
  (`a`). Une version qui ne lit pas `a` la prend pour une relance de tous ceux
  qui manquent, et ne propose plus de les relancer ce jour-là. Au-delà de
  40 000 octets, il y a plusieurs lettres. Ceux qui sont réservés au centre
  partent à part, à lui seul. Quand quelqu'un du centre arrive dans la classe,
  un autre du centre les lui dit : le chef qui l'accepte ne les a pas
  toujours ;
- `{"v":1,"t":"demandes","demandes":[...]}`, aux autres responsables : ce que
  l'appareil sait des demandes suivies, comme pour les documents, et les
  réponses qu'on a redemandées (`redemandes`) : à qui (`cle`), par qui, quand,
  l'heure de la réponse qui ne va pas (`reponse`), le mot qui dit pourquoi
  (`mot`), et son arrivée ;
- `{"v":1,"t":"supports","supports":[...]}`, aux autres responsables : ce que
  l'appareil sait des supports de la documentation, leur texte signé et celui
  de leur retrait. Ceux qui sont réservés aux responsables (`pour`, une liste
  vide) ne passent que là ;
- `{"v":1,"t":"relance","demande":<identifiant>,"cle":...}`, à l'apprenant de
  cette clé : un responsable attend toujours sa réponse. Avec `reponse`, `mot`
  et `arrivee`, il redemande celle de cette heure-là, et dit pourquoi. Une
  réponse plus récente la rend sans objet ;
- `{"v":1,"t":"recu","demande":<identifiant>,"cle":...,"reponse":...}`, à
  l'apprenant de cette clé : l'appareil d'un responsable a reçu la réponse de
  cette heure-là ;
- `{"v":1,"t":"relance-recherche","cles":[...]}`, aux autres responsables : ceux
  qu'il vient de relancer sur leur recherche. L'heure de la lettre est celle de
  la relance ;
- `{"v":1,"t":"relance-recherche","cle":...}`, à l'apprenant de cette clé : un
  responsable attend de ses nouvelles. Un point plus récent la rend sans
  objet ;
- `{"v":1,"t":"recu-point","point":...,"cle":...}`, à l'apprenant de cette clé :
  l'appareil d'un responsable a reçu le point de cette heure-là.

Ce qu'un responsable écrit à un apprenant sur une demande ou sur sa recherche
porte sa clé : la même lettre, renvoyée à un autre, ne compte pas.

Un responsable qui arrive dans la classe reçoit de chaque apprenant ses points
des trente derniers jours, et le dernier quel que soit son âge : celui qui a
trouvé n'en fait plus d'autre.

La porte voyage autrement : un événement sous l'étiquette de la classe, dont
le contenu est la porte chiffrée par la clé de la classe (`OPC1.`). Le chef
la publie à la création. Les passations et les noms corrigés des responsables
voyagent de la même façon. L'apprenant écoute cette étiquette : sa porte
suit le chef, il envoie sa présence à chaque responsable, et il lit leurs
noms à jour.

Le lien du QR de la classe : l'adresse du site, puis
`#r=<code en minuscules>.<clé du chef, forme courte>`. Ce qui suit `#` ne
part jamais vers le serveur du site.

L'invitation d'un adjoint : l'adresse du site, puis
`#a=<code>.<clé du chef, forme courte>.<jeton>.<f ou c>`. Le jeton, 16
octets tirés au hasard en base64url, ne sert qu'à elle. Le chef ne voit une
demande d'adjoint que si elle porte le jeton d'une invitation qu'il a
montrée ou envoyée il y a moins de sept jours. Elle s'efface quand celui
qu'il a invité entre dans la porte. La dernière lettre dit le rôle proposé,
formateur ou centre ; le chef garde le rôle de son côté.

Le lien d'un tuteur : l'adresse du site, puis `#t=<lien>`, le lien de la
partie « Ce que lit un tuteur ». Un tuteur qui suit plusieurs apprentis a
leurs liens à la suite, séparés par des points, dix au plus.

Les clés de stockage du prototype commencent par `opl_proto_`, suivies du
nom de l'appareil. Elles disparaîtront avec lui.

- `cles`, `moi` : les clés de l'appareil, et le prénom et le nom de la
  personne ;
- `classes` : les classes que suit l'appareil, vingt au plus. Celle d'un
  apprenant y est entière. Celle d'un responsable n'y a qu'une copie, marquée
  `enBase` : la classe entière est dans la base `classes`, plus bas ;
- `appels` : chez un responsable, l'appel qu'il tient dans chaque classe,
  son journal et son secret, par code de classe, et la fin des présences qui
  ont eu leur réponse (`repondues`) : les relais les rendent à chaque
  ouverture. S'il a plusieurs appareils, un autre le tient (`suivi`), les
  lignes que les autres ne savent pas encore (`aDire`), et celles que la feuille
  close n'a pas (`tropTard`) ;
- `derniere-classe` : le code de la dernière classe montrée ;
- `accueil-propose`, `accueil-redemande` : quand l'app a proposé l'écran
  d'accueil, puis quand elle l'a redemandé ;
- `theme` : le thème choisi dans « Moi », `clair` ou `sombre`, ou rien pour
  suivre le téléphone ;
- `relais` : la liste des relais, `{"principaux": [...], "secours": [...]}`.
  Seuls les tests l'écrivent ; sans elle, l'app prend la liste par défaut ;
- `registre` : les serveurs du registre public et les adresses où demander la
  suite d'une preuve, `{"serveurs": [...], "suite": <expression>}`. Seuls les
  tests l'écrivent aussi ;
- `garder-demande` : quand l'app a demandé pour la dernière fois au navigateur
  de ne rien effacer d'ici. Elle le demande quand une classe passe dans la
  base, puis à une clôture ou à un export, une fois par mois au plus ;
- `envois` : les événements Nostr qu'aucun relais n'a encore acceptés, en
  texte. Les morceaux d'un fichier n'y sont pas : le fichier reste sur
  l'appareil, et repart en entier à l'ouverture suivante ;
- `fichiers` : vrai quand l'appareil garde des fichiers joints ou des
  documents ;
- `verifiees` : les signatures que l'appareil a déjà vérifiées (partie « Les
  signatures déjà vérifiées »). Elle s'écrit une fois par minute au plus, et quand
  l'app passe derrière ou se ferme ;
- `phrase` : la graine de la phrase de secours. Elle ne quitte pas l'appareil ;
- `secours` : quand les mots se sont montrés (`vue`), quand la personne les a notés
  (`notee`), quand elle a arrêté la copie (`arretee`) et les morceaux que les relais
  en ont encore (`aVider`), la place de l'appareil (`place`), ce que les relais ont de
  chaque morceau, son empreinte et sa date en secondes (`morceaux`). Après une reprise, si ceux qui dirigent ses
  classes ne le savent pas encore (`aDire`), son heure et les codes des classes dont les
  autres responsables ne le savent pas non plus (`reprise`), ou qu'il n'y avait pas de
  copie (`sansCopie`). Quand un autre
  appareil a pris la place (`remplacee`), et quand celui-ci s'efface (`efface`), le
  temps d'annuler ;
- `reprise` : ce qui revient d'une copie, ou ce qu'a donné l'appareil qui relie celui-ci,
  pendant les trente secondes où ça s'annule ;
- `appareils` : ceux de la personne, quand elle en a plusieurs. Le numéro de celui-ci
  (`moi`), et les autres (`autres`) : leur numéro (`id`), leur sorte, leur navigateur, depuis
  quand, et l'heure où celui-là se retire (`retire`), le temps d'annuler. Un appareil relié
  dit depuis quand il l'est (`relie`), n'a dans `autres` que celui qui tient la place, et
  sait s'il lui faut le cœur entier (`responsable`), s'il a reçu une classe (`servi`), et
  quand il s'efface (`efface`). Celui qui vient de reprendre la place ne l'a pas encore dit
  aux autres (`aDire`) ;
- `entre-appareils` : quand l'appareil a fini de lire leur fil (`lu`), les mots déjà lus et
  leur heure (`vus`), et, par classe, ce que les autres savent de ce que la personne y a fait
  (`gestes`), quand chacun l'a dite en entier (`entieres`), quand elle l'a quittée
  (`quittees`), les noms des paquets à donner (`aDonner`) et de ceux qu'il attend, avec
  l'heure où il les a demandés (`aRecevoir`), et l'heure depuis laquelle un autre appareil
  les veut (`depuis`). Et les fichiers qu'un autre appareil demande (`fichiers`), et ceux
  qu'il a demandés lui-même, un jour (`demandes`) ;
- `delie` : quand un autre appareil a retiré celui-ci, jusqu'à ce que la personne l'ait lu.

Un appareil remplacé garde ce qu'il avait, sans rien lire ni envoyer, jusqu'à ce que la
personne l'efface ou y reprenne sa place. S'effacer enlève toutes ces clés et toutes les
bases, sauf `theme`, `relais` et `registre`, et `delie` pour un appareil retiré.

Le reste est dans des bases IndexedDB, nommées de même. Chacune a un seul
magasin, `fichiers`.

Les classes d'un responsable sont dans la base `opl_proto_<appareil>_classes`.
Chaque champ d'une classe a sa rangée, sous le code de la classe et le nom du
champ, séparés par un espace. La rangée est un objet qui a ce seul champ. Un
message qui arrive ne réécrit donc que les messages.

C'est la liste de localStorage qui dit quelles classes suit l'appareil, et dans
quel ordre. La copie qu'elle garde a de quoi rester responsable de la classe :
`code`, `role`, `porte`, `passations`, `fil`, `secrets`, `demande`, `venuLe`,
`membres`, `noms`, `tuteurs` et `mailDuCentre`. Quand la place manque, un
navigateur peut effacer les bases d'un site et laisser localStorage. La classe
repart alors de sa copie, et `effacee` dit quand l'app l'a vu.

Une classe de la liste sans `enBase` y est entière : elle vient d'une version
d'avant, ou la base l'a refusée. Elle passe devant ce que la base en a, et ne
se réduit à sa copie qu'une fois la base écrite. Sans IndexedDB, elle reste
entière dans la liste. Quand la base a des classes et ne s'ouvre pas, l'app
s'arrête et le dit : elle ne repart pas des copies. Elle ne lit pas les rangées
d'une classe qui n'est pas dans la liste.

Les fichiers joints et les documents sont dans la base
`opl_proto_<appareil>_fichiers`, chacun sous son empreinte. À l'ouverture,
l'app efface ceux qu'aucune classe ne cite plus.

Un responsable a aussi la base `opl_proto_<appareil>_preuves` : les
textes signés de chaque document. Ils y sont sous `signature`, `recu` ou
`contreseing`, puis l'identifiant du document et la clé de l'apprenant,
séparés par des espaces.

Et la base `opl_proto_<appareil>_feuilles` : les feuilles closes
entières, sous le code de la classe, la date, la demi-journée et la clé de qui a
tenu l'appel, séparés par des espaces. Chacune reprend ce qu'en dit `feuilles`,
et y ajoute le journal (`journal`), la porte ce jour-là (`porte`) et ses preuves
du registre public (`preuves`) : la preuve, l'heure du dépôt et le nombre de
lignes qu'elle date (`texte`, `quand`, `longueur`). À l'ouverture, l'app efface
celles de plus de dix ans.

Une classe garde son code, le rôle de la personne, la porte
et ses passations (`passations`), le secret du fil, et ses secrets gardés
(`secrets`, partie « Les secrets gardés »). Le rôle `adjoint` marque un
responsable qui n'est pas chef, ou qui attend l'accord du chef tant qu'il
n'a pas le secret du fil. En plus :

- chez chacun : le nom corrigé qui part dans trente secondes
  (`nomEnAttente`), la correction la plus récente du nom de chaque
  responsable (`noms`), les annonces à la classe, signées, la dernière
  version de chacune, retraits compris (`annoncesDeLaClasse`), et les
  messages privés écrits et reçus, déjà vérifiés, ceux qu'on n'a pas encore
  ouverts marqués `nouveau` (`messages`), et les documents, avec leur texte
  signé, celui de leur retrait, et si le fichier est sur l'appareil
  (`documents`). Les demandes suivies, avec les mêmes textes
  (`demandesSuivies`), et les supports de la documentation, de même que les
  documents (`supports`) ;
- chez l'apprenant : son acceptation, ou sa demande tant qu'il attend, ses
  présences signées avec leur demi-journée, leur réception, et les appels qui
  l'ont refusée tant qu'un autre peut la compter (`presences`), les annonces de
  l'appel des huit dernières semaines, une par séance et par responsable, déjà
  vérifiées (`annoncesAppel`), ce qu'un formateur a corrigé de
  lui, une fois par demi-journée, avec qui et quand, huit semaines aussi
  (`corrections`), ses absences justifiées, avec le texte du justificatif,
  quand il est parti en entier (`parti`) et si un responsable l'a reçu (`recu`)
  (`justifications`), le dernier prochain cours vérifié (`prochain`), si un
  tuteur voit ses présences (`tuteur`), son dernier nom corrigé (`nom`), et son
  identité vérifiée, la plus récente (`identites`, une liste d'une seule). Pour
  chaque document, s'il l'a lu, ce qui ne sort pas de ses appareils, sa
  signature, quand elle est partie à chaque responsable et quand chacun l'a
  reçue, et la dernière relance. Pour chaque demande, sa réponse, de même
  (`reponse`), quand les relais ont eu le fichier en entier (`publie`), la
  dernière relance, et la réponse qu'on lui redemande (`redemande`). Ses points
  sur la recherche, de même que ses réponses, et la dernière relance
  (`maRecherche`) ;
- chez les responsables : les acceptations, les demandes et les clés
  laissées dehors, les demi-journées où l'appel a été clos (`cours`), le
  dernier prochain cours annoncé (`prochain`) et celui qui attend la fin des
  trente secondes (`prochainEnAttente`), et l'annonce qui part dans trente
  secondes, une nouvelle version avec le texte de son fichier, ou un retrait
  (`annonceEnAttente`). Les fichiers que cet appareil n'a pas fini de donner aux
  relais, chacun avec l'heure où arrive ce qui le porte (`aConfier`) : les autres
  appareils de la personne n'ont rien à renvoyer. `noms` y garde aussi
  la correction la plus récente du nom de chaque membre, qui voyage entre
  eux. Les feuilles closes de la classe, huit semaines, déjà
  vérifiées : leur demi-journée, qui a tenu l'appel, l'heure de chaque
  présence et les absents, les présences que le formateur a notées (`notees`),
  combien de corrections parlent de chacun (`corrections`), le nombre de lignes
  du journal (`longueur`), quand la dernière est allée au registre public
  (`deposee`), et si la feuille entière est ici (`entiere`) (`feuilles`). Celles
  qui attendent le registre, et quand y retourner (`auRegistre`). Celles que
  l'appareil n'a pas exportées dans leur dernière version, une ligne chacune, la
  demi-journée puis la clé du formateur, et l'heure du dernier export
  (`exports`, avec `reste` et `quand`) : les autres responsables ne le savent
  pas, seulement les autres appareils de la personne. Les annonces des appels
  que d'autres tiennent, le jour même, puis tant que la feuille n'est pas là
  (`annoncesAppel`) : une absence attend la feuille de l'autre groupe, jusqu'à
  la fin du jour. Ce que les responsables ont fait
  d'une feuille ou d'une absence qui manque, avec qui et quand (`suites`). Chez
  un adjoint, l'heure de la première porte où il est (`venuLe`) : les feuilles
  d'avant ne lui ont pas été envoyées. Les corrections
  qui s'écrivent dans trente secondes (`correctionsEnAttente`). Les absences que
  les apprenants ont justifiées, avec le texte du justificatif et si l'appareil
  l'a reçu (`arrive`), jusqu'à la fermeture de la classe (`justifications`).
  Les identités vérifiées, la plus récente de chacun, avec le nom qu'elle
  porte, qui l'a signée, quand, et son texte (`identites`), et celles qui
  partent dans trente secondes (`identitesEnAttente`).
  Quand tout ce que sait l'appareil a été écrit aux autres (`partageLe`). Le
  tuteur de chaque apprenant (`tuteurs`), le mail du centre (`mailDuCentre`),
  les mails préparés pour une entreprise (`mailsPrepares`), les partages qui
  s'arrêtent dans trente secondes (`arretsEnAttente`), et quand redire à
  chaque tuteur ce que disent les feuilles, ou aux responsables qu'un partage
  est arrêté (`tuteursADire`). Pour chaque document, à qui il est envoyé, qui
  l'a signé et quand, qui a contresigné, les relances, chacune avec la clé de
  l'apprenant quand elle n'est allée qu'à lui (`a`), et quand le fichier a été
  redonné aux relais (`publie`). Pour chaque demande suivie, à qui elle est
  faite, la dernière réponse de chacun (`reponses`), si son fichier est là
  (`arrive`), quand est partie la lettre qui la portait et celle dont le reçu est
  rendu (`partie`, `rendu`), les relances, et les réponses redemandées. Pour les
  deux, quand leur retrait est reparti chez ceux qui les avaient reçus (`redit`).
  Pour chaque support, s'il est réservé aux responsables (`pour`), et quand son
  fichier a été redonné aux relais (`publie`). Les points de chaque apprenant
  sur sa recherche, le dernier de chaque période, de même que les réponses, et sa
  dernière relance (`recherches`). L'envoi, la demande, le support et les
  retraits qui partent dans trente secondes (`envoiEnAttente`,
  `demandeEnAttente`, `supportEnAttente`, `retraitsEnAttente`). Quand l'appareil
  a ouvert la classe pour la dernière fois, au jour près (`portePubliee`) : après
  plus de sept jours, il redit aux autres responsables tout ce qu'il sait. Quand
  il a eu tout ce que gardent les relais, au jour près aussi (`toutLu`) : après
  plus de vingt-cinq jours, il redemande aux autres ce qu'il a manqué. Quand
  il a vu que le navigateur avait effacé la classe de la base, ou qu'elle est
  revenue de la copie d'un responsable (`effacee`). Ce qui lui manque
  (`aRetrouver`) : quand il l'a vu (`vu`), quand il l'a redemandé (`quand`) et à
  qui (`a`), et, par la clé de chacun de ceux qui ont répondu (`reponses`), à
  quelle demande (`pour`), depuis quand celui-là a tout (`depuis`) et les paquets
  qui ne sont pas encore là (`attendus`). Ce que les autres lui redemandent, par
  leur clé (`aRendre`) : la dernière demande de chacun (`quand`, `depuis`, `ai`),
  les paquets à lui rendre (`paquets`) et combien sont partis (`partis`). La date
  avant laquelle personne n'a pu lui rendre ses feuilles (`perdues`). Quand
  quelqu'un a repris sa place sur un autre appareil, par sa clé (`reprises`) ;
- chez le chef : les invitations d'adjoint de moins de sept jours
  (`invitations`), les demandes d'adjoint qui attendent son accord
  (`candidats`), la main qu'il passe (`passationEnAttente`), les horaires
  (`horairesEnAttente`) et le questionnaire de suivi (`questionnaireEnAttente`)
  qui changent, dans trente secondes, et le réglage du questionnaire qu'il a
  éteint, tel quel (`questionnaireEteint`).

Le 24 novembre 2026, ce que l'appareil gardait à part rejoint sa classe :
`appel` devient `appels`, `presences`, `annonces-appel` et `prochain` vont
dans la classe de l'apprenant, et `classe-de-la-salle` devient
`classes-de-la-salle`. L'app relit une fois les anciennes clés, puis les
efface. Les deux dernières servaient à la page de la salle : elle est dans l'app
depuis le 29 décembre 2026, qui les efface à l'ouverture. `presence`, qui gardait la seule présence du moment, avait été
remplacée par `presences` le 23 novembre 2026. `jointsPartis`, qui gardait
quand le fichier d'une annonce était parti, ne se lit plus depuis le
29 décembre 2026 : `aConfier` dit ce qui reste à donner.

L'app n'écrit jamais par-dessus une clé qu'elle ne sait pas relire. Une classe
illisible reste telle quelle dans `classes`, et les autres s'écrivent à côté. Des
clés d'appareil, une liste de classes ou un appel illisibles ne passent pas pour
une absence : l'app le dit au lieu d'en créer d'autres.

Ce que le navigateur refuse d'écrire, faute de place ou de droit, reste en mémoire
le temps de la page, et l'écran le dit. Chaque écriture suivante essaie de
nouveau tout ce qui attend, dans localStorage et dans toutes les bases.

La page d'un tuteur n'écrit aucune de ces clés, et n'installe pas le service
worker.

Le service worker garde le site dans une réserve nommée `opn-link-` suivi de
l'empreinte des fichiers gardés. Une nouvelle version efface l'ancienne. Chaque
appareil y garde les écrans d'un apprenant. La page d'un responsable envoie le
message `responsable` au service worker, qui garde alors aussi le cœur entier
et ses écrans. Au premier document, ou au premier PDF joint à une annonce, à
une réponse ou à la documentation, le message `documents` lui fait garder de
quoi lire un PDF et fabriquer celui d'un document signé. Une nouvelle version les garde à son tour si l'ancienne
les avait.

## Ce qui n'est pas encore écrit

- Les clés de stockage, dans le navigateur et dans l'app pour ordinateur.
