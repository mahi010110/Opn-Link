# Le prototype

Proposé par Fable 5 le 16 novembre 2026, une fois les maquettes et les
règles validées. Le mainteneur a donné son feu vert le même jour (« En
attendant tu peux commencer toi même »). Le travail se fait sur une branche,
et n'arrive sur `main` qu'avec son accord.

## Reprendre le travail

Pour une nouvelle discussion, dans un conteneur neuf.

1. Partir de `main`, et travailler sur la branche que donne la session.
2. Préparer les outils. Le script de démarrage de l'environnement « OpenContact
   et Opn-Link » le fait tout seul, s'il est enregistré. Sinon, depuis le
   dossier qui contient `opn-link` :

   ```sh
   rustup target add wasm32-unknown-unknown
   cargo install wasm-bindgen-cli --version 0.2.130 --locked
   (cd opn-link/maquettes && npm install)
   (cd opn-link/site && npm install)
   ```

   Le matériel de design est dans `maquettes/kit/` depuis le 21 décembre
   2026. Pour changer la version d'OpenContact (`VERSION_OC` dans
   `maquettes/outils/prendre-style.mjs`), cloner `Open-Contact` à côté de
   `opn-link`, puis lancer `npm run style` dans `maquettes/`.
3. Vérifier que tout passe, comme le 29 décembre 2026 :
   - `cd coeur && cargo test` : 189 tests ;
   - `cargo test --target wasm32-unknown-unknown` : les mêmes, dans
     Chromium ;
   - `cd ../papier && cargo test` : 65 tests, sur ce qui fabrique les PDF ;
   - `cd ../site && npm run construire && npm run verifier` : le cœur
     d'abord, dont les types de l'interface ont besoin ;
   - les quarante-deux scénarios de « Lancer les tests », plus bas, sans aucun échec ;
   - `node outils/planches.mjs` : les captures en planches, à regarder.
4. Reprendre la suite, dans l'ordre de « La suite » plus bas. Les
   questions qui attendent le mainteneur sont dans
   [questions-ouvertes.md](questions-ouvertes.md), partie « Le prototype ».

- Le travail avance sur une branche avant d'arriver sur `main`. Si une
  branche de travail a des commits que `main` n'a pas, demander au
  mainteneur de les fusionner avant de reprendre. Le 29 décembre 2026, c'est
  `claude/quirky-fermat-tgb4d4`.
- Pousser sur `main` demande l'accord explicite du mainteneur, à chaque
  fois. La session le bloque sinon.
- Seul Chromium est installé. Le pilote Chrome de l'environnement n'a pas la
  version de Chromium : les tests du cœur dans le navigateur passent par
  `coeur/outils/navigateur.mjs`, et télécharger un autre pilote a été
  refusé.
- Un écran qui change se montre au mainteneur avant `main`, avant et après :
  `node outils/avant-apres.mjs <cas>` dans `site/` (partie « Comment on
  livre »).

Le but est de confirmer les outils de [architecture.md](architecture.md),
partie « Les outils envisagés », sur le moment qui compte le plus :
l'appel.

## Où il en est

Fait le 16 novembre 2026 :

- le cœur de l'appel en Rust, dans `coeur/` (le paquet `opn-core`) : les
  clés d'un appareil, le code de la classe, la lettre scellée, la séance, le
  QR qui change avec son code de six chiffres, la présence signée, et la
  feuille tenue en journal, avec la clôture, son annulation et les
  corrections ;
- 38 tests, dont l'appel d'un mardi matin joué avec une horloge qu'on
  avance, et les vecteurs du contrat. Ils tournent en Rust et, compilés en
  WebAssembly, dans Chromium ;
- le peu de Nostr qu'il faut (un événement signé d'une clé jetable) et le
  dessin d'un QR, dans le cœur ;
- trois vérifications cassées exprès font bien échouer les tests, en Rust
  comme dans le navigateur ;
- ce que le cœur expose au navigateur (`coeur/src/web.rs`) ;
- [contrat.md](contrat.md), brouillon, avec ses vecteurs ;
- les fichiers de licence ;
- le site, dans `site/` : l'écran de la salle, le téléphone de l'apprenant
  et celui du formateur, branchés sur le cœur, en TypeScript, sans React,
  avec les pièces des maquettes ;
- un petit relais Nostr local pour les tests (`site/outils/relais.mjs`), qui
  vérifie chaque événement comme un vrai relais ;
- l'appel joué par Playwright avec six appareils (ce scénario est devenu
  `site/tests/classe.mjs` le 17 novembre) :
  l'ordinateur du formateur, son téléphone, et quatre apprenants. Léa signe,
  Yanis se trompe de code puis signe, Inès n'a pas de réseau et tend son QR,
  Noah est absent. Le formateur clôt. Les captures sont dans
  `site/captures/`, en planches.

Ce que le scénario vérifie, en plus du parcours :

- la salle ne montre aucun nom, à chaque étape ;
- un code faux est refusé avec une phrase, pas un code technique ;
- la feuille close se vérifie seule ;
- le relais accepte chaque événement signé par le cœur ;
- aucun nom ne passe en clair sur le relais ;
- les appareils ne contactent aucune autre adresse ;
- le premier chargement tient sous 300 Ko.

Ce qui est mesuré :

- le cœur pèse 116 Ko compressés, avec Nostr et le dessin des QR ;
- le premier chargement chez un apprenant fait 230 Ko compressés, dont 88
  Ko de polices : sous le plafond de 300 Ko ;
- l'interface pèse 6 Ko compressés, sans React ;
- le QR de la salle porte 26 caractères et fait 25 × 25 cases, au lieu des
  37 × 37 prévus : il se lira de plus loin. Celui d'un apprenant sans réseau
  porte 172 caractères.

Ce que les captures ont montré, et qui est corrigé : les lignes de la liste
du formateur étaient centrées et encadrées comme des boutons, et l'heure de
l'après-midi était mal lue, ce qui affichait « Après-midi » à 9 h.

Fait le 17 novembre 2026, le premier morceau de la première version,
rejoindre une classe :

- dans le cœur : la porte de la classe, la demande d'entrée signée par
  l'appareil de l'apprenant, l'acceptation en texte, le secret du fil, et
  leurs vecteurs. 48 tests, en Rust et dans Chromium ;
- sur le site : créer une classe (le lien d'entrée `#creer`), inviter (le QR,
  qui est un lien, le code, « Montrer à la salle », « Envoyer le lien »),
  rejoindre par le lien ou en tapant le code, attendre d'être accepté,
  accepter en décochant ceux qu'on laisse dehors, voir les membres. L'écran
  de la salle montre le QR de la classe et combien ont rejoint ;
- l'état de chaque appareil (ses clés, ses classes) remplace la
  configuration que posaient les tests. L'appel se fait avec les vrais
  membres ;
- TypeScript vérifie les types de l'interface (`npm run verifier`) ;
- le scénario `site/tests/classe.mjs` remplace celui de l'appel seul. Awa
  crée la classe et l'invite à la salle. Léa, Inès, Noah et Kevin ouvrent le
  lien, Yanis tape le code, d'abord de travers. Awa accepte tout le monde
  sauf Kevin. Puis l'appel, comme avant. Le réseau revenu, Inès reçoit la
  réponse du formateur.

Ce que ce scénario vérifie en plus :

- le lien du QR de la classe reste court (96 caractères), et il ouvre la
  classe déjà affichée ;
- un code de classe faux et une heure illisible sont refusés avec une
  phrase, sous le champ, et seul le champ fautif est marqué ;
- Kevin, laissé dehors, ne reçoit rien : ni réponse, ni secret du fil, et il
  n'est pas sur la feuille ;
- ni un nom, ni le nom de la classe ne passent en clair sur le relais.

Mesuré le 17 novembre 2026 : le cœur pèse 128 Ko compressés, l'interface
11 Ko, et le premier chargement chez un apprenant 248 Ko, dont 88 Ko de
polices. C'est sous le plafond de 300 Ko.

Ce que les captures et le scénario ont montré, et qui est corrigé : le
champ d'heure de Chromium affichait « 01:30 » pour 13 h 30, il est remplacé
par un champ de texte qui lit « 9 h 30 » comme « 930 » ; et le code de la
classe était gardé sous deux formes, si bien que le formateur ne voyait pas
les demandes.

Fait ensuite le 17 novembre 2026, le site devient installable et marche sans
réseau une fois ouvert :

- un service worker garde le site sur l'appareil : le cœur, l'interface, les
  styles, les polices des premiers écrans et les icônes que le code emploie,
  253 Ko en 37 fichiers. Sa version est l'empreinte de ces fichiers : elle
  change dès que l'un d'eux change ;
- un manifeste, et l'icône : le pictogramme « lien » du matériel, clair sur
  l'accent, rendu en PNG à la construction. Ses couleurs viennent des jetons ;
- après la première présence signée, l'app propose une fois de la garder sur
  l'écran d'accueil : les trois pas de Safari sur iPhone, la touche
  « Installer » ailleurs, quand le navigateur le permet ;
- le scénario recharge le téléphone de Léa sans réseau : le site se rouvre
  depuis l'appareil, avec sa présence signée.

Le contrôle « rien en clair sur le relais » cherchait des prénoms dans du
base64, où trois lettres comme « Awa » tombent par hasard. Il vérifie
maintenant que chaque contenu est scellé ou chiffré, et qu'aucun nom complet
ne s'y lit. Une copie de la porte publiée exprès en clair le fait bien
échouer.

Fait ensuite le 17 novembre 2026, les relais publics :

- l'app passe par les relais de [architecture.md](architecture.md), partie
  « Les relais par défaut » : nostr.sathoarder.com et nos.lol, puis
  nostr-relay.corb.net et nostr-01.yakihonne.com tant que moins de deux
  principaux répondent ;
- un relais qui refuse un message est écarté dix minutes, sur l'appareil ;
- ce qu'aucun relais n'a accepté se garde sur l'appareil (`envois`), et
  repart dès qu'un relais répond, même après un rechargement de la page ;
- un relais qui se connecte reçoit ce qui est parti pendant la session et
  qu'il n'a pas : la porte publiée avant l'ouverture du secours y arrive
  aussi ;
- une recherche attend chaque relais en service, six secondes au plus. Un
  relais qui répond vite sans rien ne fait plus conclure « aucune classe »
  avant celui qui a la porte. Si aucun ne répond, l'écran dit « Pas de
  réseau » au lieu d'un code faux, et la recherche reprend toute seule.

Le scénario donne à chaque appareil deux principaux, dont un qui refuse
toute écriture, et deux secours, dont un qui ne répond pas. Le principal qui
marche tombe juste après l'invitation : tout le reste passe par le secours.
Noah ouvre le lien sans réseau, puis le réseau revient. Inès recharge son
téléphone pendant qu'elle n'a pas de réseau, et sa présence part au retour.
À la fin, la liste par défaut se vérifie sans toucher au réseau : Playwright
tient le rôle des quatre relais publics, et nos.lol refuse.

Six défauts posés exprès dans le client font chacun échouer le scénario
(`site/tests/classe.mjs`) : un relais qui refuse et n'est pas écarté, rien de
renvoyé à la connexion, rien de gardé sur l'appareil, les secours toujours
ouverts, une recherche qui conclut trop tôt, un relais mort retenté en
boucle. Le dernier a été trouvé en relisant le code : un secours mort était
retenté sans délai.

Mesuré le même jour : l'interface pèse 12,4 Ko compressés, et le premier
chargement chez un apprenant 250 Ko, sous le plafond de 300 Ko.

Une limite reste : un message parti seulement par les secours n'arrive à un
appareil resté sur les principaux que si celui qui l'a envoyé retrouve un
principal pendant qu'il a l'app ouverte.

Fait ensuite le 17 novembre 2026, l'appel annoncé sur le fil de la classe :

- le cœur écrit et lit l'annonce de l'appel ([contrat.md](contrat.md),
  partie « L'annonce de l'appel ») : signée par le responsable, pour ce fil
  et cette séance. Six tests de plus, dont un vecteur ;
- le formateur l'envoie quand il lance l'appel, quand il le clôt, et quand
  il annule la clôture ;
- le téléphone de l'apprenant écoute le fil. Avant l'appel, il dit « Pas
  d'appel ouvert », sans touche. Quand l'appel s'ouvre, la barre passe en
  marine, l'écran dit « L'appel est ouvert », avec la demi-journée et qui
  l'a ouvert, et la touche « Signer ma présence » apparaît. Clos sans sa
  présence, il dit « Une absence » et qui a clos ;
- l'apprenant signe pour la séance annoncée : un appel lancé un peu avant
  l'heure de l'après-midi ne se trompe plus de séance ;
- sans réseau, le téléphone ne peut pas savoir si l'appel est ouvert : au
  bout de cinq secondes sans relais, l'écran dit « Ta présence » et garde la
  touche, pour signer quand même.

Le scénario le joue : Léa avant l'appel, puis l'appel ouvert sur les quatre
téléphones, Kevin qui ne voit rien, Noah sans réseau qui garde la touche,
puis absent. Yanis, qui a le secret du fil comme tout membre, annonce
l'appel clos avec sa propre clé : le téléphone de Noah n'en tient pas
compte. Sans la vérification du responsable dans le cœur, ce contrôle
échoue. Mesuré : le premier chargement chez un apprenant pèse 253 Ko.

Fait ensuite le 17 novembre 2026, la caméra :

- le cœur lit un QR dans une image en niveaux de gris, avec la
  bibliothèque quircs. rqrr, prévu par l'architecture, ajoutait 85 Ko
  compressés au cœur, et le premier chargement passait à 337 Ko, au-dessus
  du plafond. quircs en ajoute 11,5 : le premier chargement pèse 265 Ko
  ([mesures.md](mesures.md)) ;
- l'écran « Signer » montre la caméra arrière dans le viseur, et les six
  chiffres dessous, comme la maquette. Le site lit cinq images par seconde,
  réduites à 640 pixels de large. Un QR de l'appel lu, la présence part ;
- un autre QR, celui de la classe par exemple, se dit sous le viseur, sans
  marquer le code en rouge, et rien ne part ;
- sans caméra, refusée ou absente, le viseur dit « La caméra ne s'ouvre
  pas » et les chiffres restent.

Le scénario fait signer Léa avec la caméra simulée de Chromium : elle vise
d'abord le QR de la classe, puis celui que montre la salle.

Fait le 23 novembre 2026, la fin de l'appel complet :

- le scénario échouait depuis le 18 novembre : il simule le mardi 17, mais
  le relais local jugeait l'expiration avec la vraie date, et l'annonce de
  l'appel, qui dure un jour, était refusée. Le relais prend maintenant
  l'horloge du scénario ;
- « Lire son QR », chez le formateur, ouvre la caméra de son téléphone au
  lieu du texte qu'on collait. Un autre QR se dit sous le viseur, et rien
  n'entre. Sans caméra, l'apprenant signe sur le téléphone du formateur ;
- le cœur signe et relit le prochain cours ([contrat.md](contrat.md),
  partie « Le prochain cours »), avec son vecteur. 63 tests ;
- à la clôture, l'app propose le prochain cours et l'annonce sur le fil.
  « Changer » ouvre la liste des demi-journées des trois semaines qui
  viennent ;
- l'écran du jour de l'apprenant montre sa semaine en dix cases : ses
  présences avec l'heure, ses absences en rouge, l'appel ouvert en marine,
  et en trame les demi-journées sans cours jusqu'au prochain. Avec le texte
  agrandi, elle passe en rangs ;
- la réponse devient « En règle » quand rien n'est dû, avec « Prochain
  appel » ou, les jours sans cours, « Retour au centre ». La barre dit alors
  « En entreprise », en trame, ou « Centre fermé » le week-end ;
- un écran qui n'a pas changé n'est plus redessiné : une reconnexion de
  relais remplaçait la page sous le doigt.

Le scénario le joue : Awa lit le QR d'Inès avec sa caméra, après avoir visé
celui de la salle. Elle clôt, l'app propose mardi après-midi, Awa choisit
lundi 23 au matin. Léa voit sa présence, puis la trame jusqu'à lundi. Noah
voit sa case rouge. Yanis annonce un autre prochain cours avec sa propre
clé : personne n'en tient compte. Jeudi, Léa est en entreprise, puis son
écran se relit avec le texte à 200 %, à 360 pixels.

Trois défauts posés exprès font échouer le scénario : la clé lue dans le
texte du prochain cours au lieu de celles des responsables, les jours sans
cours oubliés, la semaine qui ne passe pas en rangs.

Le scénario échouait aussi une fois sur cinq environ : la caméra simulée
filmait une seule image fixe, et quircs rate une présence filmée à 250
pixels et de travers une fois sur quarante (mesuré). Une image ratée l'était
pour toujours. La caméra simulée filme maintenant cinq poses un peu
différentes, comme une main qui bouge.

Mesuré : l'interface pèse 16,3 Ko compressés, et le premier chargement chez
un apprenant 269 Ko, sous le plafond de 300 Ko.

Corrigé ensuite le 23 novembre 2026, en relisant [regles.md](regles.md) :
changer le prochain cours l'envoie à toute la classe et remplace le
précédent. La règle 6 demande « Annuler » pendant trente secondes. Le
prochain cours attend donc trente secondes avant de partir, avec
« Annuler ». Proposé à la clôture, il part avec la feuille, quand la clôture
ne s'annule plus. Le scénario le vérifie en comptant les événements du fil
sur le relais : un changement annulé n'envoie rien. Deux défauts posés exprès
le font échouer : un « Annuler » sans effet, et un envoi immédiat.

Fait ensuite le 23 novembre 2026, les responsables, la façon de faire choisie
par le mainteneur ([architecture.md](architecture.md), partie « Les
responsables ») :

- dans le cœur, la passation et la lettre entre responsables, avec leurs
  vecteurs. Pour choisir la porte, le cœur suit les passations depuis le chef
  qu'il connaît. 70 tests ;
- le chef nomme un adjoint, formateur ou centre, depuis « Membres » : une
  invitation, montrée en QR ou envoyée, avec un jeton tiré pour elle. L'invité
  demande au chef seul, et le chef l'accepte dans « À suivre ». Une demande
  sans le jeton d'une invitation ne s'affiche pas ;
- les responsables partagent l'état de la classe par des lettres signées. La
  fusion unit les listes, et ne retire rien ;
- le téléphone de l'apprenant écoute la porte sur les relais : il envoie sa
  présence à chaque responsable et reconnaît leurs annonces ;
- un responsable ne répond qu'aux présences de l'appel qu'il tient ;
- le chef passe la main à un adjoint : trente secondes pour annuler, puis la
  passation signée part, et le nouveau chef publie la porte où il est en
  premier. Les gestes du chef passent chez lui ;
- la salle montre encore « Appel clos » quand la lettre de clôture arrive en
  retard, tant que la clôture a moins d'une minute ;
- une nouvelle porte, ou une passation, date d'après la précédente, même si
  l'horloge de l'appareil retarde sur celle d'un autre responsable ;
- le cœur garde les secrets d'une classe le temps de la page : les tirer du
  code prend 210 ms, et l'écran du formateur les recalculait à chaque dessin
  ([mesures.md](mesures.md), partie « Le code de la classe, dans le
  navigateur »).

Le scénario le joue avec Julien Morel, formateur. Awa l'invite, Kevin
demande aussi à être adjoint sans jeton, et rien ne s'affiche. Julien voit
la classe et ses quatre apprenants, sans « Nommer un adjoint ». La porte qui
le compte arrive chez Léa. Yanis signe une porte où il est chef, puis une
lettre entre responsables : personne n'en tient compte. Sans réseau, Inès a
deux envois en attente, un par responsable. Après l'appel, Awa passe la main
à Julien et annule, puis recommence : trente secondes après, Julien est
chef, les gestes du chef quittent l'écran d'Awa, et le téléphone de Léa suit.

Sept défauts posés exprès font chacun échouer le scénario : un jeton
ignoré, une lettre entre responsables dont on ne vérifie pas l'auteur, une
porte que l'apprenant ne suit plus, une porte acceptée sans suivre le chef,
une passation sans délai, un « Annuler » sans effet, une passation que
l'apprenant ne suit pas.

Fait ensuite le 23 novembre 2026, les réglages du chef, avec ce qui marche
déjà : les horaires. « Réglages » s'ouvre depuis « Membres », chez le chef
seulement. Les horaires se tapent comme à la création, et remplacent ceux de
toute la classe : trente secondes pour annuler, puis la porte qui les porte
part, et les téléphones des apprenants la suivent. Le scénario le joue : Julien,
devenu chef, avance le matin à 8 h 30, et Léa lit « Retour au centre : lun.
30 nov., 8 h 30 ». Deux défauts posés exprès le font échouer : des horaires
sans délai, et « Réglages » chez un adjoint.

Fait ensuite le 23 novembre 2026, corriger son nom, chez l'apprenant :

- dans le cœur, le nom corrigé, signé par l'appareil de la personne, avec
  son vecteur. 72 tests ;
- « Moi » s'ouvre depuis les entrées de l'écran du jour. Il montre le nom
  que voient les responsables, avec « Corriger », et le thème : comme le
  téléphone, clair ou sombre. Mes appareils et la phrase de secours
  viendront à l'étape 8 ;
- la fenêtre « Nom » dit à qui part la correction. Elle part aux
  responsables trente secondes après, avec « Annuler » entre-temps ;
- chez les responsables, le nouveau nom s'affiche, et l'ancien à côté. Les
  appels suivants prennent le nouveau. Une feuille déjà ouverte garde le nom
  de son ouverture.

Le scénario le joue : Léa devient Léa Martin-Dupont, et Julien voit « avant :
Léa Martin ». Le thème « Sombre » s'applique tout de suite et reste au
rechargement. Deux défauts posés exprès le font échouer : un nom envoyé sans
délai, et un thème qui ne se garde pas.

Le scénario regardait « Appel clos » à la salle après la capture du
formateur, alors que la salle ne le montre que trois secondes : une machine
chargée le manquait. Il guette maintenant la salle avant de clore.

Fait ensuite le 23 novembre 2026, un morceau de « Rejoindre une classe » :
l'app redemande l'écran d'accueil une seule fois quand le prochain cours est
à plus de sept jours, avec la raison : « Ton prochain cours est le lun. 30
nov. : d'ici là, sans visite, l'iPhone peut effacer tes données après 7
jours. » Le scénario le joue : jeudi, le retour lundi 23 ne déclenche rien.
Awa repousse au lundi 30, Léa voit la demande, touche « Plus tard », et elle
ne revient plus. Deux défauts posés exprès le font échouer : la demande qui
revient après « Plus tard », et une demande faite à trois jours.

Fait le 24 novembre 2026, plusieurs classes et « Mes cours », la suite de
« Rejoindre une classe » :

- chaque classe du téléphone a son suivi : il lit ses lettres, ses annonces
  et sa porte même quand une autre classe est à l'écran. La boîte, les fils
  et les portes passent chacun par un seul abonnement aux relais, pour toutes
  les classes ;
- ce qui était gardé à part rejoint sa classe : l'appel du formateur, et les
  présences, les annonces et le prochain cours de l'apprenant. Les anciennes
  clés sont relues une fois ;
- l'app s'ouvre sur la classe du moment : celle d'un appel ouvert, puis celle
  d'un cours connu aujourd'hui qui n'est pas fini, puis celle du prochain
  cours le plus proche, puis la dernière classe montrée. Quand un appel
  s'ouvre dans une autre classe, l'app la montre, si l'écran est sur l'entrée
  d'une classe. Au milieu d'un geste, rien ne bouge ;
- « Mes cours » s'ouvre depuis les entrées du formateur : ses classes, rangées
  par l'heure du prochain cours, et « Créer une classe », qui a son
  « Retour ». Chez l'apprenant qui a plusieurs classes, le nom de la classe
  est un bouton dans la barre, sous le lieu : il ouvre « Mes classes » ;
- la salle garde chaque classe à part, et montre celle dont le téléphone
  lance l'appel ou qu'il montre à la salle ;
- un téléphone suit dix classes au plus. Au-delà, on ne crée ni ne rejoint
  une classe, et l'écran dit pourquoi ;
- les secrets d'une classe se gardent avec elle : les tirer du code prend
  140 ms par classe, à chaque ouverture ([mesures.md](mesures.md)). Dans le
  cœur, leur format, avec son vecteur. 74 tests.

Corrigé en passant : rouvrir le lien de sa classe redemandait d'y entrer, et
effaçait l'acceptation de l'apprenant. Au rechargement, le reçu d'une
présence déjà reçue ramenait l'apprenant à l'écran du jour, même depuis
« Moi ». Un responsable qui n'avait pas l'appel de la séance pouvait
répondre « appel clos » à une présence.

Corrigé aussi, parce que le scénario a échoué une fois : une recherche
concluait « Aucune classe n'a ce code » au bout de six secondes, sur la
réponse vide d'un relais, avant que le seul relais qui avait la porte ne
réponde. Après une série d'échecs de connexion, un relais mort dans la liste
par exemple, Chromium retarde lui-même chaque nouvelle connexion d'une à cinq
secondes. Sans rien trouvé, la recherche attend maintenant les relais encore
en route, vingt secondes au plus en tout.

Le scénario le joue, jeudi. Awa crée BTS SIO 1 depuis « Mes cours » et la
montre à la salle. Inès la rejoint : elle suit deux classes, et passe à BTS
SIO 2, où elle est en entreprise. Awa lance l'appel de BTS SIO 1 : le
téléphone d'Inès montre BTS SIO 1, la salle aussi, et Inès signe. L'appel
clos de BTS SIO 2, chez Awa, ne lui répond rien. Léa rouvre le lien de sa
classe, qui s'ouvre. Sandrine Robert, au centre, tient dix classes : elle
n'en crée ni n'en rejoint une onzième. Avec leurs secrets gardés, ses dix
classes s'ouvrent en 73 ms, contre 1 443 ms sans. Nadia ouvre le lien de BTS
SIO 1 sur un réseau où le seul relais qui a la porte répond sept secondes
après l'autre : la classe s'affiche. 104 vérifications.

Quatorze défauts posés exprès font chacun échouer le scénario : l'app qui ne
change plus d'elle-même de classe, la séance qu'on ne compare plus avant de
répondre, « Mes classes » rangé sans le prochain cours, le nom de la classe
absent de la barre, la salle qui ignore la classe qu'on lui montre, une
limite à onze classes, des secrets qu'on ne garde pas, ou qu'on ne reprend
pas, le lien d'une classe connue qui redemande d'y entrer, l'appel ouvert
qui ne passe plus devant dans « Mes cours », une ligne de « Mes classes » qui
ne change pas de classe, « Créer une classe » sans « Retour », « Créer une
classe » ouvert par son lien au-delà de dix classes, et la recherche qui
conclut au bout de six secondes.

Un téléphone qui ne suit qu'une classe ne voit rien changer : l'écran du
jour, le formateur après la clôture et « Membres » sont identiques, au pixel
près, à ceux du 23 novembre 2026 (`node outils/avant-apres.mjs jour e39a689`).

Fait ensuite le 24 novembre 2026, corriger son nom chez un responsable :

- sa ligne est dans la porte, que seul le chef signe. Le responsable signe
  donc lui-même son nom corrigé, avec son appareil, comme l'apprenant. La
  correction voyage avec la porte, que toute la classe lit, et les
  responsables la redonnent chaque jour aux relais avec elle. Les noms
  corrigés des apprenants n'y passent jamais : qui a le code de la classe les
  lirait ;
- « Moi » s'ouvre depuis les entrées du formateur, comme chez l'apprenant :
  le nom que voit la classe, avec « Corriger », et le thème. La correction
  part trente secondes après, avec « Annuler » entre-temps ;
- les autres responsables voient l'ancien nom à côté du nouveau, dans
  « Membres ». Les apprenants lisent le nouveau partout : l'appel, une
  absence, le formateur à qui montrer son QR. L'écran « Rejoindre » le lit
  aussi, avant d'entrer.

Le scénario le joue : Awa, adjoint, devient Awa Diallo-Sow. Noah lit « appel
clos par Awa Diallo-Sow », et Julien voit « avant : Awa Diallo ». Jeudi,
l'app d'Awa republie sa correction avec la porte, et pas celle de Léa.
108 vérifications.

Cinq défauts posés exprès font chacun échouer le scénario : une correction
sans délai, un apprenant qui ignore les noms venus avec la porte, une
correction qui ne part pas avec la porte, « Membres » sans l'ancien nom, et
une republication qui emporte aussi les noms des apprenants. « Moi » chez
l'apprenant reste identique au pixel près
(`node outils/avant-apres.mjs moi e39a689`).

Fait ensuite le 24 novembre 2026, les annonces de la classe, le début de
l'étape 3 :

- dans le cœur, l'annonce à la classe, signée, avec son vecteur. L'auteur
  la modifie en signant une nouvelle version, et n'importe quel responsable
  la retire. 79 tests ;
- chez le formateur, « Classe » s'ouvre sur ses onglets, ceux qui marchent
  déjà : Fil et Membres. Le fil montre les annonces en vigueur, avec
  « Modifier » pour les siennes et « Retirer » pour toutes, puis de quoi
  écrire la sienne. Une annonce part trente secondes après, avec
  « Annuler », qui rend son texte ;
- écrite en dehors des heures de la classe, une annonce arrive à
  l'ouverture suivante, une heure avant le début du matin. La touche le
  dit : « Publier · arrivera demain à 7 h 30 ». C'est le téléphone de
  l'apprenant qui attend pour la montrer ;
- chez l'apprenant, « Classe » montre les annonces, et l'écran du jour la
  dernière de la semaine, sous « À lire ». « Écouter » la lit avec une voix
  française de l'appareil, jamais avec une voix en ligne, qui enverrait le
  texte sur Internet ;
- les relais gardent une annonce trente jours : passé trois semaines, un
  responsable la leur redonne, pour qu'un apprenant qui arrive plus tard la
  reçoive encore ;
- la lettre qui tient l'ordinateur de la salle au courant ne porte plus que
  la porte, les membres et les demandes : avec les annonces, elle aurait pu
  dépasser les 60 Ko d'un relais.

Le scénario le joue, jeudi : Awa publie, annule, publie, puis modifie. Inès
lit l'annonce sous « À lire », l'écoute, puis voit « modifiée ». Noah, qui
n'a qu'une voix en ligne, n'a pas « Écouter ». Le soir, Awa écrit une
annonce qui n'arrive chez Inès que vendredi à 7 h 30. Julien, dont l'horloge
retarde de deux jours, retire la première : elle quitte la classe. Sur le
fil, rien de l'annonce annulée. 120 vérifications.

Sept défauts posés exprès font chacun échouer le scénario : une annonce qui
part sans délai, « Annuler » qui perd le texte, une annonce montrée avant
son heure, une voix en ligne prise pour lire, un retrait daté à l'heure de
l'appareil, des responsables qui n'écoutent pas le fil, et « À lire » sans
l'annonce. Les captures avant et après viennent de
`node outils/avant-apres.mjs classe` et `node outils/avant-apres.mjs fil`.

Fait ensuite le 24 novembre 2026, les messages privés, la fin de
l'étape 3 :

- dans le cœur, le message privé, signé par celui qui l'écrit, avec son
  vecteur. Il ne compte qu'entre les deux clés qu'il porte : un apprenant ne
  lit que ceux des responsables, un responsable ceux des responsables et des
  apprenants acceptés. 83 tests ;
- chez l'apprenant, « Messages » montre une ligne par responsable de la
  classe, puis la conversation. « Répondre », sous une annonce, ouvre celle
  de son auteur. Un message reçu s'annonce sous « À lire » jusqu'à ce qu'on
  l'ouvre ;
- chez le formateur, « À suivre » dit qui a écrit. « Messages » couvre
  toutes ses classes : ceux qui attendent une réponse, le plus ancien
  d'abord, puis ceux à qui il a répondu, et un champ pour chercher un nom ;
- un message part tout de suite, scellé dans la boîte de celui à qui il est
  écrit. Écrit en dehors des heures de la classe, il arrive à l'ouverture
  suivante, comme une annonce, et la touche le dit ;
- ouvrir un message n'envoie rien : il n'est marqué comme lu que sur le
  téléphone qui l'ouvre ;
- les relais gardent un message trente jours, et chaque appareil relit sa
  boîte sur trente jours.

Le scénario le joue, vendredi : Inès répond en privé à l'annonce d'Awa.
Awa le voit dans « À suivre », puis dans « Messages », et répond. Inès lit
la réponse, et rien ne part quand elle l'ouvre. Le soir, son message
n'arrive chez Awa que lundi à 7 h 30. Le message que Yanis, un apprenant,
écrit à Inès ne compte pas, celui de Julien, si. Noah rouvre l'app dix jours
après un message de Julien, et le reçoit. Un message ou une annonce de plus
de 8 Ko ne part pas. 139 vérifications.

Six défauts posés exprès dans le cœur font échouer ses tests : un message
lu sans regarder entre qui il est, sans vérifier sa signature, écrit à
soi-même, venu d'une autre classe, avec deux champs inversés, ou qui perd
son annonce. Onze défauts posés exprès dans le site font chacun échouer le
scénario : un message envoyé en clair, un apprenant qui croit l'auteur d'un
message, un message ouvert qui prévient l'autre, un message montré avant
son heure, un message reçu jamais marqué nouveau, ou jamais marqué lu,
« Répondre » qui oublie l'annonce, la boîte relue sur sept jours,
« Messages » réduit à une classe, « Retour » qui ramène au cours, et un
message du soir qui arrive tout de suite. Deux d'entre eux passaient
d'abord : une vérification regardait l'écran et pas ce que garde le
téléphone, l'autre envoyait le message de Julien à Noah l'app ouverte.
Elles sont renforcées. Les captures avant et après viennent de
`node outils/avant-apres.mjs messages` et
`node outils/avant-apres.mjs messages-formateur`.

Corrigé en passant : une annonce de plus de 8 Ko restait bloquée sur « part
à la classe », le cœur refusant de la signer. L'écran le dit maintenant
sous le champ, comme pour un message.

Le premier chargement de l'apprenant passe à 297 Ko compressés, pour un
plafond de 300 : une question ouverte, avec une recommandation, avant
l'étape 5 ([questions-ouvertes.md](questions-ouvertes.md)).

Fait ensuite le 25 novembre 2026, les feuilles closes chez chaque
responsable, le début de l'étape 4 :

- quand sa clôture ne s'annule plus, la feuille part aux autres
  responsables, dans une lettre que les relais gardent trente jours. Chacun
  vérifie le journal ligne à ligne, et garde huit semaines ce qu'il dit : les
  présents et l'heure de leur présence, les absents. Une feuille tenue par
  quelqu'un qui n'est pas responsable ne compte pas ;
- dans une conversation avec un apprenant, le formateur voit « Sa semaine »,
  d'après ces feuilles, comme dans la maquette ;
- les écrans des responsables et de la salle se chargent à part : un
  apprenant ne les télécharge pas. Son premier chargement redescend de 297 à
  289 Ko, et les absences peuvent s'ajouter.

Le scénario le joue : quand la clôture de mardi ne s'annule plus, Julien
reçoit la feuille d'Awa et la garde, trois présents et Noah absent. La
feuille du faux appel de Yanis, qui a le code, ne compte pas. Vendredi, la
conversation avec Noah montre son absence de mardi matin. Aucun script que
charge un apprenant ne contient les écrans des responsables. 143
vérifications.

Quatre défauts posés exprès font chacun échouer le scénario : une feuille
gardée sans partir aux autres, une feuille gardée quel que soit celui qui
l'a tenue, « Sa semaine » sans les feuilles, et les écrans des responsables
remis dans le chargement de l'apprenant. Ce dernier passait d'abord : il
pèse 299,2 Ko, sous le plafond. La vérification regarde maintenant ce que
l'apprenant télécharge. La capture avant et après vient de
`node outils/avant-apres.mjs sa-semaine`.

Fait ensuite le 25 novembre 2026, justifier une absence :

- dans le cœur, la justification, signée par l'apprenant, avec son vecteur.
  Elle ne compte que pour la séance de sa demi-journée. 86 tests ;
- « Ma semaine » mène à « Mes présences » : les semaines depuis l'entrée
  dans la classe, huit au plus, et sous chacune ses absences, avec
  « Justifier » et « C'est une erreur » ;
- quand une absence de la semaine n'est pas justifiée, la touche de l'écran
  du jour est « Justifier une absence ». La fenêtre « Absence » demande
  pourquoi, et nomme les responsables à qui part le motif ;
- « C'est une erreur » ouvre la conversation avec le responsable qui a clos
  l'appel, la phrase déjà écrite ;
- chez les responsables, « Sa semaine » et la ligne d'un absent après la
  clôture disent si l'absence est justifiée, et pourquoi ;
- l'annonce de l'appel reste trente jours sur les relais, au lieu d'un, et
  huit semaines sur le téléphone : un apprenant qui rouvre l'app plus tard
  apprend encore son absence.

Le scénario le joue : Noah retrouve dans « Mes présences » son absence de
mardi 17, et « C'est une erreur » prépare son message à Awa. Mercredi, la
touche du jour mène à « Justifier » ; sans motif, rien ne part. Il choisit
le transport : la justification arrive chez Awa et Julien, scellée, et la
semaine de Noah la montre chez Awa. La justification de quelqu'un qui n'est
pas dans la classe ne compte pas. Les annonces de l'appel restent trente
jours sur les relais. 153 vérifications.

Dans le cœur, quatre défauts posés exprès font échouer les tests : une
séance pas comparée, une signature pas vérifiée, un motif inconnu accepté,
et deux champs inversés. Retirer la vérification de la classe ne se voit
pas : celle de la séance refuse déjà une justification d'une autre classe.
Neuf défauts posés exprès dans le site font chacun échouer le scénario :
une annonce de l'appel gardée un jour, une justification envoyée en clair,
ou sans motif, une absence justifiée montrée comme les autres, une
justification gardée quel que soit l'apprenant, « C'est une erreur » qui
écrit au chef plutôt qu'à celui qui a clos l'appel, « Ma semaine » qui ne
mène plus à « Mes présences », la touche oubliée, et « Sa semaine » sans les
justifications. Les captures avant et après viennent de
`node outils/avant-apres.mjs absences`, et de `jour` pour la touche.

Fait le 22 décembre 2026, le justificatif en pièce jointe, la suite de
l'étape 4 :

- dans le cœur, le fichier en morceaux ([contrat.md](contrat.md), partie du
  même nom) : chiffré par une clé tirée pour lui seul, envoyé par morceaux
  de 45 000 octets, recollé et vérifié à l'arrivée. La justification qui
  porte un justificatif passe en version 2. 95 tests ;
- « Absence » joint une photo ou un PDF, et nomme les responsables qui le
  recevront. Le téléphone refait la photo : plus petite, droite, et sans le
  lieu où elle a été prise, que les téléphones écrivent dedans. Un PDF part
  tel quel, 1 Mo au plus. Un même justificatif couvre plusieurs absences,
  avec « Aussi pour » ;
- chaque relais reçoit un morceau à la fois. Si le réseau tombe, ou si la
  page se ferme, le fichier reste sur le téléphone et repart à l'ouverture
  suivante ;
- chez les responsables, « Sa semaine » mène à « Ses présences » : les
  absences de l'apprenant, et leur justificatif, qu'on ouvre ou qu'on
  enregistre. Rien ne part quand on l'ouvre ;
- quand un responsable l'a reçu, le téléphone de l'apprenant efface sa
  copie. Si personne ne l'a reçu en sept jours, l'écran du jour le dit, avec
  « Renvoyer » ;
- une absence justifiée se rouvre, pour changer de motif, remplacer le
  justificatif ou le retirer. Retiré, il s'efface chez les responsables ;
- ce qui a passé son délai s'efface maintenant à l'ouverture de l'app, chez
  l'apprenant et chez les responsables. Avant, ça attendait la prochaine
  écriture.

Un deuxième scénario le joue, `site/tests/justificatifs.mjs`, à trois
téléphones. Noah, qui a trois absences, en justifie deux avec la photo d'un
certificat prise de travers. Son réseau tombe après quelques morceaux, et la
page se recharge. Awa et Julien reçoivent la photo, droite et sans le lieu.
Le navigateur de Julien perd ses fichiers : l'app reprend la photo sur les
relais. Noah change de motif, remplace la photo par un PDF, puis retire tout.
Yanis joint une page web, qui ne compte pas, et envoie à Noah un faux reçu,
qui ne compte pas non plus. Huit jours après un envoi que personne n'a reçu,
Noah le renvoie. Neuf semaines plus tard, il ne reste rien sur son téléphone.
Le scénario fait 51 vérifications, en une demi-minute.

Les deux scénarios partagent leur banc d'essai, `site/tests/banc.mjs` : le
site servi sur la machine, les appareils, l'horloge, le réseau qu'on coupe.
Chacun est un processus à part, avec ses relais.

33 défauts posés exprès, chacun dans une copie du site, sont tous vus par le
contrôle qui les vise. Au premier passage, deux ne l'étaient pas. L'app qui
oubliait « reçu » quand le motif change se réparait seule dès qu'Awa
répondait : Noah change maintenant de motif sans réseau. Une photo plus large
que l'écran débordait dans la partie qui défile, et le contrôle ne regardait
que la page : il regarde maintenant les deux, dans les deux scénarios.

Le site s'est aussi allégé. Le JavaScript que wasm-bindgen écrit pour le cœur
gardait ses commentaires, et les styles se chargeaient en dix fichiers : ils
tiennent maintenant en un seul. Rien ne change à l'écran : 100 captures faites
avec l'ancienne construction sont les mêmes, au pixel près, avec la nouvelle.
Le premier chargement de l'apprenant pèse 287 Ko, polices comprises, au lieu
de 292 : 13 Ko de moins pour la construction, 8 de plus pour le justificatif.

Fait le 22 décembre 2026, le tuteur, la fin de l'étape 4 :

- dans le cœur, ce que lit un tuteur ([contrat.md](contrat.md), partie du
  même nom) : une clé par apprenant suivi, un lien de 22 caractères qui ouvre
  ses présences et rien d'autre, et la lettre signée qui dit à l'apprenant
  qu'un tuteur les voit. 100 tests ;
- chez un responsable, « Membres » mène à « Inviter un tuteur » : une ligne
  par apprenant. L'écran dit ce que verra le tuteur, et que l'apprenant le
  saura. Le mail part de la messagerie du responsable, avec le lien. Le lien
  se renvoie, et le partage s'arrête au même endroit, avec trente secondes
  pour annuler ;
- « Prévenir l'entreprise » est à côté de chaque absent qui a un tuteur, une
  fois que la clôture ne s'annule plus, et dans « Ses présences ». Il prépare
  un mail dont l'objet porte la réponse. Les autres responsables voient qu'il
  est préparé, et n'en écrivent pas un second ;
- la page du tuteur répond d'abord : « Une absence, mercredi matin. »
  Dessous, la semaine, puis celles d'avant, sur huit semaines au plus. Elle
  s'ouvre sans compte, ne garde rien sur son téléphone, et se met à jour
  toute seule. Un tuteur qui suit deux apprentis a une seule page ;
- l'apprenant lit dans « Mes présences » que son tuteur voit ces cases et
  rien d'autre, et dans « Absence » qu'il verra « justifiée », jamais le
  motif.

Un troisième scénario le joue, `site/tests/tuteur.mjs`, à sept téléphones.
Awa invite le tuteur de Karim, puis clôt un appel où Karim manque. Karim
justifie, et le tuteur ne voit pas le motif. Awa arrête le partage : plus rien
ne part ensuite, même du téléphone d'un adjoint resté fermé dix ou quarante
jours. Le scénario fait 48 vérifications, en une demi-minute.

Un quatrième, `site/tests/ouvertures.mjs`, rouvre les téléphones : 12
vérifications, en une demi-minute. Il est venu de quatre défauts qui étaient
déjà sur le site en ligne :

- à chaque ouverture, deux responsables se renvoyaient tout ce qu'ils
  savaient, une fois par lettre de la semaine. Ils ne se répondent plus que
  si l'un en sait moins que l'autre ;
- une présence comptée, relue après la clôture, valait un refus à
  l'apprenant. Elle ne reçoit plus de seconde réponse ;
- une demande d'entrée arrivée après la clôture ne se voyait qu'à la
  demi-journée suivante. Elle se montre tout de suite dans « À suivre » ;
- les relais rendent le plus récent d'abord. Un téléphone fermé pendant une
  passation recevait la porte du nouveau chef avant la passation, et la
  jetait, comme le message d'un apprenant accepté entre-temps. Ce qu'un
  téléphone ne peut pas encore juger attend maintenant, et se relit quand il
  en sait plus.

En corrigeant ce dernier, une faille est apparue : un apprenant qui attend
croyait l'admission de n'importe qui, à condition qu'elle vienne avec sa
propre porte. Elle doit maintenant suivre le chef que le lien a donné.

Le focus se perdait à chaque écran redessiné, et une fenêtre qui s'ouvrait ne
le donnait pas à son titre ([regles.md](regles.md), partie 3). Il va au titre,
et reste sinon sur ce qu'on touchait, ou passe au voisin. Le banc d'essai le
surveille sur chaque écran des quatre scénarios.

62 défauts posés exprès, chacun dans une copie du site, sont tous vus par le
contrôle qui les vise. Quatre ne l'étaient pas au premier passage : l'heure
d'une présence signée dans deux groupes, qui n'était vérifiée que dans un
sens, le nom corrigé, qui partait au tuteur avec la justification d'avant,
l'annonce arrivée avant la porte chez un responsable, et la place des semaines
d'avant quand un tuteur suit deux apprentis.

Le banc d'essai avance les horloges au lieu d'attendre les trente secondes
d'« Annuler » : le scénario de la classe passe de cinq minutes et demie à
moins de trois. Le premier chargement de l'apprenant pèse 292 Ko, pour un
plafond de 300.

## Étape 5 : les documents à signer, la feuille et l'identité

Avant d'ajouter les PDF, le site se sépare en deux, comme le recommandait
`questions-ouvertes.md` depuis le 24 novembre 2026. Fait le 22 décembre 2026 :

- le cœur se compile en deux versions. Celle d'un apprenant ou d'un tuteur n'a
  pas ce que seuls les responsables et l'écran de la salle appellent. Leur
  premier chargement passe de 292 à 266 Ko ;
- les types de l'interface suivent : un écran d'apprenant qui appelle une
  fonction de responsable ne se compile pas ;
- chaque appareil ne garde hors ligne que les écrans qu'il emploie : 359 Ko
  chez un apprenant, 196 de plus chez un responsable ;
- la première visite suffit : un formateur qui vient de créer sa classe lance
  son appel sans réseau ;
- quand le premier écran ne se charge pas, la page dit « Pas de réseau », et
  s'ouvre à son retour. Elle restait avant sur « Chargement… ».

Le scénario `site/tests/hors-ligne.mjs` le joue en moins de vingt secondes. Il
a montré un défaut du site en ligne : pendant dix minutes après une visite, une
mise à jour pouvait garder l'ancien `app.js` avec les nouveaux morceaux, et la
page ne s'ouvrait plus. 14 défauts posés exprès sont tous vus.

Le même jour, le cœur sait écrire et relire le document envoyé, son retrait, sa
signature, le contreseing d'un responsable et le reçu
([contrat.md](contrat.md)). 33 défauts posés exprès dans ce code sont tous vus
par ses tests.

Une partie à part, `papier/`, fabrique le PDF d'un document signé. Le site ne la
charge que pour un PDF. Elle garde les octets du centre et ajoute à la suite la
page de signature, le dessin dans la case du document, les textes signés en
pièces jointes et un sceau ([contrat.md](contrat.md), partie « Le document
signé, en PDF »).

- Ses 37 tests partent de PDF écrits objet par objet, dans les trois façons de
  ranger un PDF.
- `papier/outils/controler.py` signe 25 sortes de PDF sortis de vrais
  logiciels, puis les fait vérifier par poppler, OpenSSL, pyHanko et le
  programme joint au fichier. À relancer quand `papier/` change.
- 28 000 PDF abîmés au hasard : aucun ne fait tomber la fabrication. L'app
  essaie d'abord d'ajouter une page, et refuse le PDF où elle ne se retrouve
  pas.
- 76 défauts posés exprès sont tous vus par les tests.

Puis les écrans, le 22 décembre 2026 encore :

- chez un responsable, l'onglet « Suivi » de la classe. Il envoie un PDF à
  signer, ou un fichier à garder, à toute la classe ou à quelques apprenants. Il
  voit qui n'a pas signé et relance, contresigne d'un seul dessin, montre à la
  salle combien ont signé, et retire un document ;
- chez l'apprenant, « À signer » devient la réponse de l'écran du jour. Il lit
  jusqu'à la dernière page, puis un seul dessin signe tout ce qui est arrivé
  ensemble, même sans réseau. « Mes documents » garde ce qu'il a signé et ce
  qu'il a reçu. Le PDF signé se fait sur son téléphone ;
- un fichier ou un lien dans une annonce. Le PDF s'ouvre dans l'app, et le
  justificatif d'une absence aussi ;
- « Réserver au centre les documents à signer », dans les réglages du chef ;
- « Créer une classe » sur le premier écran, et « Viser le QR de ma classe » ;
- ce qui a été écrit le soir se montre à l'heure dite sur un écran resté ouvert.

`documents.mjs`, `suivi.mjs`, `centre.mjs` et `annonces.mjs` les jouent. Les
défauts posés exprès ont montré ce que ces scénarios ne voyaient pas : ils sont
renforcés, et tous sont vus.

Fait le 23 décembre 2026, la feuille de présence :

- le cœur écrit une feuille en version 2 : une correction y donne les heures
  d'arrivée et de départ. Il fabrique ce qu'on dépose au registre public, et
  vérifie la preuve qui en revient ([contrat.md](contrat.md)). 146 tests ;
- `papier/` écrit la feuille d'une demi-journée, ou celles d'un mois, en PDF/A.
  Les journaux et les preuves sont joints. 62 tests, et veraPDF confirme le
  format ;
- chaque responsable garde les feuilles entières, au-delà des huit semaines.
  L'appareil qui a clos l'appel dépose l'empreinte au registre trente secondes
  après, et demande la suite de la preuve plus tard ;
- l'onglet « Présences » de la classe montre un mois à la fois, une case par
  demi-journée. Une case ouvre la feuille, et chaque nom dit ce qui prouve sa
  présence. « Exporter » fait le PDF de la demi-journée ou du mois ;
- « Corriger » change ce qu'une feuille close dit d'une personne. L'écran montre
  ce qu'elle dira et à qui ça part, puis laisse trente secondes pour annuler.
  L'apprenant, les autres responsables et le tuteur l'apprennent ;
- « Noter un départ » est dans la liste de l'appel, chez ceux qui ont signé ;
- une classe en deux groupes fait deux appels en même temps. Le téléphone de
  l'apprenant nomme ceux qui les tiennent. Une absence attend la feuille de
  l'autre groupe avant de se dire.

`feuilles.mjs`, `presences.mjs`, `corrections.mjs` et `groupes.mjs` les jouent.
209 défauts posés exprès, dans le cœur, les PDF et le site, sont tous vus. Quand
un défaut passait, le contrôle qui le visait a été renforcé. Un responsable qui
revient après un mois reçoit ses quarante feuilles en 2 secondes
([mesures.md](mesures.md), partie « Un mois de feuilles »).

En relisant pour les deux groupes, quatre défauts du site en ligne sont apparus :

- le téléphone d'un apprenant nommait toujours le chef, même quand un adjoint
  tenait l'appel ;
- un appel du matin jamais clos cachait celui de l'après-midi ;
- un refus relu en rouvrant l'app pouvait effacer une présence signée depuis ;
- un accent tapé en deux caractères, comme le font certains claviers, donnait
  deux écritures au même nom. Le PDF signé aurait montré un « ? » à sa place.

Le 29 décembre 2026, deux cas de plus, où un tuteur pouvait lire une absence que
l'autre groupe allait démentir :

- un téléphone qui retrouve le réseau écrivait au tuteur avant d'avoir relu le fil
  de la classe, donc sans savoir que l'autre groupe faisait encore l'appel ;
- celui dont l'appel est encore ouvert ne le comptait pas, quand il écrivait au
  tuteur pour autre chose.

Le même jour, la vérification de l'identité, la fin de l'étape 5 :

- le cœur écrit le QR qu'un téléphone montre, et la vérification qu'un
  responsable signe après l'avoir lu ([contrat.md](contrat.md)). 152 tests ;
- « Vérifier l'identité des apprenants » est un réglage du chef, éteint par
  défaut. Tant qu'il est éteint, rien n'en parle ;
- allumé, « Moi » montre ce QR à l'apprenant, et dit à qui le montrer. Il change
  toutes les dix secondes, même sans réseau ;
- l'écran « Identité » donne un nom à la fois : regarder la pièce, viser le QR,
  passer au suivant. Il s'ouvre depuis un nom de la liste de l'appel, ou depuis
  « Membres ». Le QR d'une autre personne de la classe amène à son nom ;
- la vérification part trente secondes après, à l'apprenant et aux autres
  responsables ;
- le PDF d'un document signé et celui d'une feuille disent qui a vérifié
  l'identité, et quand. 65 tests dans `papier/`.

`identite.mjs` et `identite-preuves.mjs` les jouent. 77 défauts posés exprès,
dans le cœur, les PDF et le site, sont tous vus.

Ces scénarios ont montré deux défauts de l'app. « Moi », déjà ouvert, ne suivait
pas un réglage que le chef venait de changer. Une caméra pouvait rester allumée
quand on quittait un écran et qu'on le rouvrait aussitôt.

Le même jour encore, ce que dit l'app quand elle ne peut pas s'ouvrir. Le site en
ligne reste alors sur « Chargement… », sans rien expliquer :

- « Opn-Link ne s'ouvre pas » : le navigateur est trop ancien, un réglage le
  bloque, ou cette version ne sait pas relire ce que garde l'appareil. L'écran
  dit lequel des trois, et rien n'est effacé ;
- « Cette classe ne s'ouvre pas » : une seule classe est en cause, et les autres
  marchent. L'app demande la nouvelle version, et se recharge quand elle arrive ;
- l'écran de la salle le disait aussi quand le téléphone du formateur avait une version
  plus récente que lui. Depuis le 29 décembre 2026, c'est le cours qui le dit, sur
  l'appareil relié, avec « Recharger » ;
- « Ce navigateur ne garde rien », avant de créer une classe ou d'en rejoindre
  une : elle s'effacerait en fermant la page ;
- quand l'appareil n'a plus de place, la ligne de faits le dit. Ce qui n'a pas pu
  s'écrire reste dans la page, et s'écrit dès que la place revient.

`pannes.mjs` le joue en vingt secondes : 33 vérifications, et 30 défauts posés
exprès, tous vus.

## Étape 6 : les demandes et la documentation

Fait le 23 décembre 2026. Le cœur écrit et relit trois textes de plus : ce qu'un
responsable demande, ce qu'un apprenant répond, et le support déposé pour la
classe ([contrat.md](contrat.md)). 166 tests.

Les demandes :

- « Nouvelle demande », dans « Suivi » : ce qu'on demande, une précision, à qui,
  et avant quand. Elle part trente secondes après, à toute la classe ou à
  quelques apprenants ;
- chez l'apprenant, elle vient dans « Ensuite », comme un document. Il répond par
  un mot, une photo ou un PDF, ou dit « C'est fait ». L'écran dit à qui part sa
  réponse. Sans réseau, elle attend ;
- la page de la demande dit qui a répondu, quoi, et qui manque. « Relancer » écrit
  à ceux qui manquent. « Redemander » écrit à une seule personne, avec ce qui ne
  va pas dans sa réponse. La salle ne voit que le compte ;
- chaque responsable reçoit toutes les réponses. Son appareil en rend un reçu,
  qui ne dit pas si quelqu'un les a ouvertes ;
- « Envoyés », dans « Mes documents », garde ce que l'apprenant a répondu.

La documentation :

- « Documentation », dans la classe chez les responsables : un fichier de 1 Mo au
  plus, ou un lien, pour toute la classe ou pour les responsables seulement ;
- chez l'apprenant, une ligne dans « Classe ». Un PDF ou une photo s'ouvre dans
  l'app, un autre fichier s'enregistre. Le fichier vient quand on l'ouvre, et se
  relit ensuite sans réseau ;
- dès cinq supports, on cherche par mots, avec ou sans accents.

`demandes.mjs` et `documentation.mjs` les jouent sur une journée. `semaines.mjs`
les joue de novembre à janvier : un téléphone fermé sept semaines, une adjointe
qui arrive, et ce que les relais effacent entre-temps. En tout, 89 vérifications,
et 88 défauts posés exprès, tous vus.

Ces scénarios ont montré des défauts, dont deux dans le site en ligne :

- un relais rend 500 messages au plus. Un téléphone qui en avait davantage à lire
  ne voyait pas les plus anciens. Il demande maintenant la suite ;
- au bout de trente jours, les relais avaient effacé les retraits. Un téléphone
  resté fermé plus longtemps gardait l'annonce qu'un responsable avait retirée ;
- « Suivi », laissé ouvert, ne disait pas le lendemain qui était en retard.

## Étape 7 : le suivi de la recherche et le bureau du centre

Faite les 23 et 24 décembre 2026 : le suivi de la recherche, les fenêtres côte à
côte, les grilles de l'ordinateur et le bureau du centre.

Le suivi de la recherche de stage ou d'alternance
([contrat.md](contrat.md), 172 tests du cœur) :

- le chef l'allume dans « Réglages ». Un questionnaire tout prêt demande les
  candidatures, les réponses et les entretiens, et « où en es-tu ». Il change les
  questions, et le fait revenir chaque semaine, toutes les deux semaines ou toutes
  les quatre ;
- chez l'apprenant, le questionnaire vient dans « Ensuite » quand la classe ouvre,
  au début de la période. Il compte avec « moins » et « plus », dit si ça avance,
  s'il bloque ou s'il a trouvé, et joint une preuve s'il veut. Celui qui a trouvé ne
  le reçoit plus ;
- « Où en est chacun », dans « Suivi », ouvre le tableau de la classe : ceux dont on
  est sans nouvelles, ceux qui bloquent, puis les autres. Une ligne ouvre la page de
  l'apprenant : ses réponses, ses absences, ce qu'il lui reste à rendre ;
- la touche du tableau relance ceux qui n'ont pas répondu. « Exporter en tableur »
  en fait un fichier CSV ;
- « À suivre » dit combien sont sans nouvelles et combien bloquent.

Sans le suivi, le tableau existe aussi : il montre les absences et ce qu'il reste à
rendre.

`recherche.mjs` joue le premier jour, `recherche-semaines.mjs` les semaines
suivantes, jusqu'en janvier : 51 vérifications, et 56 défauts posés exprès, tous vus.

Ces scénarios ont montré un défaut de l'étape 6 : ce qu'un responsable envoyait à
l'instant ne s'affichait qu'à la minute suivante sur un téléphone en retard de
quelques secondes. Une minute de retard ne compte plus.

Les fenêtres côte à côte, chez les responsables ([regles.md](regles.md), partie 2) :

- sous 600 px de large, une fenêtre, comme avant. À partir de 600 px, le cours à
  gauche et la classe à droite. À partir de 901 px, « Mes cours » en plus, à gauche ;
- ce qu'on ouvre prend la place de la classe, à droite, et « Retour » la rend. La
  ligne d'où ça vient reste marquée ;
- pendant qu'on écrit à droite, l'appel continue à gauche. Un message ou un
  formulaire à moitié écrit revient quand on a fini autre chose ;
- une seule touche et une seule ligne de faits, en bas, pour toutes les fenêtres ;
- à l'ordinateur, tout se fait au clavier, et le focus se voit partout.

`fenetres.mjs` joue la tablette et l'ordinateur : 36 vérifications, et 33 défauts
posés exprès, tous vus.

À l'ordinateur, la classe se lit en grille, une ligne par apprenant :

- « Suivi » a une colonne par demande et par document à signer. Une case dit
  « signé », « reçue » ou « en retard », et reste vide tant qu'on attend. Ce qui
  manque vient d'abord ;
- « Présences » a une colonne par demi-journée du mois, avec « A » pour une absence
  et « J » pour une absence justifiée ;
- « Où en est chacun » devient un tableau, où chaque ligne porte son geste :
  « Relancer » ou « Lui écrire » ;
- les titres et les noms restent en vue quand la grille défile. Les flèches vont
  d'une case à l'autre, et Entrée ouvre.

`grilles.mjs` joue une classe de vingt-cinq apprenants, au clavier : 29
vérifications, et 47 défauts posés exprès, tous vus.

Le retour du téléphone ferme la fenêtre ouverte, comme « Retour ». À l'écran
d'entrée, il quitte l'app. `retour.mjs` ouvre chaque fenêtre et en revient, chez un
apprenant, chez un responsable, à la tablette et sans classe : 15 vérifications, et
17 défauts posés exprès, tous vus. Il a montré que « Inviter », ouvert depuis
« Membres », et « Lire son QR » rendaient le cours, et pas la fenêtre d'avant. La
page d'un apprenant et sa conversation avaient aussi le même titre : un lecteur
d'écran ne disait pas que l'une remplaçait l'autre. Il compte aussi les fenêtres
ouvertes l'une sur l'autre : trois au plus chez l'apprenant, cinq chez un
responsable, quand la règle en veut deux ([questions-ouvertes.md](questions-ouvertes.md),
« Deux niveaux au plus, au téléphone »).

« Retour » ramène là où on était : sur ce qu'on avait touché, et à la même hauteur.
Il rendait avant le haut de la liste, et il fallait y rechercher la ligne suivante.

Chez un responsable du centre, l'app s'ouvre sur « À compléter », pour toutes ses
classes ([conception.md](conception.md), « Le bureau, pour le centre ») :

- en haut, jusqu'à quel jour tout est complet, et jusqu'où c'est exporté. Dessous, ce
  qui manque, le plus ancien d'abord, et chaque ligne a son geste ;
- une feuille pas close ou pas arrivée se relance auprès de son formateur. Si elle ne
  vient toujours pas, « Ne plus l'attendre » ;
- une absence pas justifiée se règle en prévenant l'entreprise, ou en écrivant à
  l'apprenant qui n'a pas de tuteur ;
- un document pas signé et une demande sans réponse se relancent de là, sans faire
  reculer la date ;
- ce qu'une personne du centre règle est réglé pour les autres ;
- à gauche, ses classes, chacune avec sa date. À l'ordinateur, le chemin en haut dit
  où on est, et chaque morceau se clique. « Retour arr. » remonte, « / » cherche ;
- « Chercher un nom » trouve un apprenant dans toutes les classes, même mal écrit. Sa
  page tient sur un écran : ses présences semaine par semaine, ses documents, ses
  demandes, sa recherche, ses messages et son tuteur ;
- trois fenêtres à la tablette couchée, deux quand elle est debout, une au téléphone.

`bureau.mjs` joue la première journée, `bureau-suites.mjs` les jours d'après et
jusqu'en janvier, `bureau-apprenant.mjs` la recherche d'un nom et la page d'un
apprenant : 117 vérifications, et 164 défauts posés exprès, tous vus.

« Archives » n'est pas dans la colonne : une classe fermée viendra avec l'étape 9.

## Étape 8 : plusieurs appareils et la phrase de secours

Fait le 24 décembre 2026, avant les appareils eux-mêmes, la place et la vitesse. Deux
appareils d'une même personne se diront tout : il fallait d'abord que chacun puisse tout
garder, et s'ouvre vite avec ça.

- Les classes d'un responsable sont dans la base du navigateur, un champ par rangée. Un
  message qui arrive ne réécrit que les messages. La petite mémoire du navigateur n'en
  garde qu'une copie, avec de quoi rester responsable si le navigateur efface la base.
- Quand la place manque, l'écran le dit, et rien de ce qui était gardé ne se perd. Quand
  la base ne s'ouvre plus, l'app s'arrête et le dit, au lieu de repartir d'une classe
  vide.
- Un appareil suit vingt classes au lieu de dix. Vingt classes d'une année s'ouvrent plus
  vite que dix avant ([mesures.md](mesures.md), « Ouvrir l'app avec beaucoup de
  classes »).
- L'appareil retient les signatures qu'il a vérifiées, et ne les revérifie pas à chaque
  ouverture.
- Ce que les relais vont effacer repart par petits groupes, et l'écran se dessine une
  fois pour tout ce qui arrive ensemble.
- Un bouton redessiné pendant qu'on appuie dessus perdait le geste, à la souris et sur un
  iPhone. Ce qui arrive pendant ce temps s'écrit quand on relâche.
- Le premier chargement d'un apprenant fait 286 Ko au lieu de 298 : les lettres rares se
  chargent quand un nom en a besoin.

`place.mjs` joue la base : elle se ferme, se vide, se coupe, n'a plus de place, et le
téléphone tue l'app juste après un geste. 24 vérifications, et 28 défauts posés exprès,
tous vus. `beaucoup.mjs` joue ce qui arrive en nombre, et ce qui arrive pendant qu'on
appuie : 13 vérifications, et 21 défauts.
Cinq autres défauts, sur les envois, le dessin des écrans et les polices, sont vus par
les scénarios qui les gardaient déjà. Le cœur en a quinze sur les signatures retenues.

Corrigé en passant : un formateur qui relançait un appel à la seconde où l'ancien
devenait définitif perdait la feuille de l'ancien. Le scénario `place` a échoué une fois
là-dessus, et c'était l'app qui avait tort.

### La phrase de secours

Fait le 28 décembre 2026.

- Chacun a douze mots à écrire sur papier. L'écran d'entrée les demande une fois, et
  « Moi » les remontre. À « C'est noté », une copie chiffrée des classes part sur les
  relais, et les suit. « Secours » dit quand elle est partie, l'arrête et la refait.
- « J'ai une phrase de secours » est sur le premier écran, dans « Rejoindre » et sur
  « Opn-Link ne s'ouvre pas ». On tape ses mots, l'écran dit lequel est faux, puis montre
  ce qui revient. Trente secondes pour annuler, et la place change d'appareil.
- L'ancien téléphone s'arrête et le dit. On peut l'effacer, ou y reprendre sa place : ce
  qu'il gardait y est encore, complété par la copie.
- Les responsables voient qu'un apprenant a changé de téléphone, dans « Membres » et sur
  sa page. Il n'y a rien à accepter.
- Sans copie, les mots rendent quand même la clé. La classe la reconnaît, et la personne
  y entre avec le code.
- Celui dont le téléphone date d'avant la phrase garde ses clés : la copie les porte.

`secours.mjs` joue un apprenant, et `secours-responsables.mjs` les responsables. Les douze
mots y sont relus par une autre bibliothèque que la nôtre. 75 vérifications, et 59 défauts
posés exprès, tous vus. Quatre passaient inaperçus au premier essai : leur vérification a
été renforcée.

Ce qui n'est pas couvert, et qui reste écrit ici pour ne pas l'oublier :

- un responsable qui reprend sa place n'a ni ses feuilles, ni les messages qu'il a
  écrits, ni ceux de plus d'un mois. Les autres responsables lui rendront les feuilles et
  les documents avec la suite de l'étape. Ils ne savent pas qu'il a changé d'appareil ;
- un responsable sans copie, qui tape le code de sa classe, y entre comme un apprenant.
  C'est au chef de l'inviter de nouveau ;
- un fichier joint, pas encore envoyé quand le téléphone meurt, est perdu ;
- ce qu'un apprenant fait sans réseau sur l'ancien téléphone, après avoir pris sa place
  ailleurs, peut être remplacé par la copie quand il y revient. Ce qui était déjà parti
  aux responsables n'est pas touché ;
- un apprenant qui change de téléphone sans sa phrase a une clé neuve : il est accepté
  de nouveau, et il a deux lignes dans le mois.

### Relier un autre appareil

Fait les 28 et 29 décembre 2026.

- « Moi » montre les appareils de la personne, et « Relier un autre appareil ». Le
  téléphone montre un QR et un code, valables cinq minutes. Les deux écrans montrent le
  même nombre, et rien ne part sans un oui sur le téléphone. « Retirer » laisse trente
  secondes, puis l'autre appareil s'efface.
- L'appareil relié reçoit toutes les classes, puis les feuilles closes, les signatures et
  les fichiers, le mois le plus récent d'abord. « Présences » dit ce qui arrive encore.
- Il lit, écrit et signe les documents. La présence se signe sur le téléphone, et la
  phrase de secours reste sur lui.
- Ce qu'on fait sur l'un se retrouve sur l'autre, même s'il était éteint depuis des
  semaines : un message, une signature, un réglage, un adjoint accepté, un export.
- Un formateur tient l'appel sur les deux. Chacun compte, note, clôt ou annule, et la
  feuille ne part qu'une fois. Si celui qui a clos s'éteint, l'autre l'envoie.
- La salle est dans l'app. Un téléphone seul montre le QR, et « Liste » met les noms à la
  place. À l'ordinateur et à la tablette, le QR prend tout l'écran. Il va aussi sur un
  second écran, ou se réduit en une bande au-dessus des diapositives. « Montrer à la
  salle », sur le téléphone, agit sur l'ordinateur relié.
- Au réveil, l'app vérifie ses connexions. Un téléphone coupe celles d'une page qu'il
  endort, et le navigateur ne le dit pas toujours.

Onze scénarios jouent tout ça : 202 vérifications, et 188 défauts posés exprès, tous vus.
Une quinzaine passaient inaperçus au premier essai : leur vérification a été renforcée.
`unir.mjs` réunit deux copies d'une classe de quinze cents façons, tirées au hasard. Elles
arrivent toujours à la même classe, et rien ne s'y perd.

Ces scénarios ont fait corriger des défauts qui étaient déjà là :

- la feuille d'un appel clos moins de trente secondes avant d'en lancer un autre était
  perdue ;
- la page de l'écran de la salle croyait des lettres que personne ne signait. Un apprenant
  aurait pu les écrire. Cette page n'existe plus ;
- un vieux téléphone sans réseau pouvait vider la copie de secours d'un autre, au retour du
  réseau.

Ce qui n'est pas couvert :

- sans réseau, les deux appareils ne se voient pas. L'appel se tient alors sur un seul :
  lancé sur chacun, il fait deux feuilles, et les autres responsables ne gardent que la
  première reçue ;
- quelqu'un qui a lu le code pourrait répondre « oui » à la place du téléphone. Il
  n'aurait rien de la personne, mais l'appareil neuf s'ouvrirait sur les classes d'un
  autre. S'il gardait déjà des classes, il dit de qui viennent les nouvelles, et laisse
  trente secondes. S'il était vide, « Moi » montre le nom ;
- un appareil relié a les mêmes clés que le téléphone. Volé, il s'efface à sa prochaine
  ouverture si on le retire, mais quelqu'un qui sait lire sa mémoire les a déjà ;
- un ordinateur qui s'endort ne dit pas qu'il ne montre plus le QR. Le téléphone affiche
  encore « Ton ordinateur montre le QR à la salle » ;
- relier un troisième appareil fait reprendre au deuxième les mois passés qu'il a déjà ;
- un fichier qu'un apprenant a joint il y a plus d'un mois ne s'ouvre sur son autre
  appareil que si celui qui l'a envoyé se rouvre.

## La suite : la première version complète

Le mainteneur ne veut ni bêta ni essai avec une classe (17 novembre 2026) :
on construit directement la première version complète
([projet.md](projet.md), partie 5), dans cet ordre.

1. Rejoindre une classe et être accepté, les responsables et les réglages.
   Fait en partie le 17 novembre 2026 : créer, inviter, rejoindre, accepter,
   les membres, et le site installable qui marche sans réseau. L'écran
   d'accueil redemandé avant plus de sept jours sans cours est fait le 23
   novembre 2026. Nommer un adjoint, passer la main et les horaires dans les
   réglages du chef sont faits le même jour, et corriger son nom chez
   l'apprenant. Plusieurs classes, « Mes cours » et le nom corrigé d'un
   responsable sont faits le 24 novembre 2026. « Refaire l'invitation », qui
   donnerait un nouveau code à la classe, attend le mainteneur
   ([questions-ouvertes.md](questions-ouvertes.md)). Les
   interrupteurs des réglages viennent avec leurs fonctions : les documents
   sont faits le 22 décembre 2026, l'identité et le suivi de la recherche le 23. À
   l'ordinateur, « Mes cours », le cours et la classe sont côte à côte depuis le 23.
2. L'appel complet : la caméra, l'appel annoncé sur le fil de la classe, les
   relais publics, l'écran d'entrée de chacun. Il passe avant la fin du 1 :
   sans les relais publics, rien ne marchait hors des tests. Les relais
   publics, l'appel annoncé sur le fil et la caméra sont faits le 17
   novembre 2026. La caméra du formateur, la semaine de l'apprenant, « En
   règle » et le prochain cours sont faits le 23 novembre 2026. « À lire »
   montre les annonces depuis le 24 novembre 2026. La page du tuteur,
   « Ensuite » et les documents dans « À lire » sont faits le 22 décembre 2026.
   L'écran d'entrée du centre est fait le 24 : l'étape est finie.
3. Les annonces et les messages privés. Les annonces, puis les messages
   privés et « Répondre » à une annonce, sont faits le 24 novembre 2026, et
   « Joindre » le 22 décembre 2026.
4. Les absences, et la page du tuteur. Fait en partie le 25 novembre 2026 :
   chaque responsable garde les feuilles closes de la classe, et voit la
   semaine d'un apprenant dans sa conversation. L'apprenant voit « Mes
   présences », justifie une absence ou dit « C'est une erreur ». Le
   justificatif en pièce jointe et le tuteur sont faits le 22 décembre 2026 :
   l'étape est finie.
5. Les documents à signer, la feuille exportée en PDF et le registre
   public. Les documents sont faits le 22 décembre 2026. La feuille, le registre
   et la vérification de l'identité le sont le 23 : l'étape est finie
   (« Étape 5 », plus haut).
6. Les demandes suivies et la documentation partagée. Fait le 23 décembre 2026
   (« Étape 6 », plus haut).
7. Le suivi de la recherche, le tableau de la classe et le bureau du centre. Fait les
   23 et 24 décembre 2026 (« Étape 7 », plus haut).
8. Plusieurs appareils et la phrase de secours. La place et la vitesse sont faites le
   24 décembre 2026, la phrase de secours le 28, et relier un autre appareil le 29, avec
   l'écran de la salle (« Étape 8 », plus haut). Reste redemander aux autres responsables
   ce qui manque à un appareil.
9. Fermer la classe. C'est aussi ce qui rendra de la place sur un appareil plein,
   et la façon de se défaire d'une classe qui ne s'ouvre plus.

Chaque morceau se livre comme l'appel : le cœur et ses tests, puis les
écrans des maquettes, puis le scénario joué à plusieurs appareils et ses
captures, montrées au mainteneur avant `main`.

À chaque morceau : le texte agrandi à 200 %, la tablette et l'ordinateur, et
WebKit et Firefox dès qu'ils sont installés. La caméra s'essaie avec la
caméra simulée de Chromium.

## Lancer les tests

```sh
cd coeur
cargo test                                      # en Rust
cargo test --target wasm32-unknown-unknown      # compilés en WebAssembly, dans Chromium
```

Le second passe par `coeur/outils/navigateur.mjs` : le pilote Chrome de
l'environnement cloud n'a pas la même version que Chromium, alors le script
fait ouvrir la page des tests par Playwright. `NAVIGATEUR=firefox` ou
`NAVIGATEUR=webkit` choisit un autre moteur, une fois installé.

Les scénarios, joués de bout en bout par plusieurs appareils :

```sh
cd maquettes && npm install && npm run style    # le matériel, une fois
cd ../site && npm install
npm run construire                              # le cœur, l'interface, et leur poids
npm run verifier                                # les types de l'interface, après le cœur
npm run classe                                  # créer une classe, la rejoindre, faire l'appel, écrire
npm run annonces                                # un fichier ou un lien dans une annonce
npm run justificatifs                           # le justificatif d'une absence
npm run tuteur                                  # le tuteur et sa page
npm run documents                               # envoyer, lire, signer, et le PDF signé
npm run suivi                                   # les jours d'après : relancer, contresigner, retirer
npm run centre                                  # les documents réservés au centre
npm run demandes                                # demander, répondre, redemander, retirer
npm run documentation                           # déposer un support, l'ouvrir, le chercher, le retirer
npm run semaines                                # sept semaines : relancer, retirer, et ce que les relais effacent
npm run recherche                               # le suivi de la recherche, le premier jour
npm run recherche-semaines                      # les semaines d'après : sans nouvelles, relancer, un stage après
npm run fenetres                                # plusieurs fenêtres, à la tablette, à l'ordinateur et au clavier
npm run retour                                  # ouvrir chaque fenêtre, et en revenir avec le retour du téléphone
npm run grilles                                 # la classe en grille, à l'ordinateur et au clavier
npm run bureau                                  # le bureau du centre, le premier jour, sur trois écrans
npm run bureau-suites                           # les jours d'après : relancer, ne plus attendre, exporter, janvier
npm run bureau-apprenant                        # chercher un nom, et la page d'un apprenant
npm run feuilles                                # les feuilles closes, gardées et datées au registre
npm run presences                               # « Présences », une feuille, son PDF et celui du mois
npm run corrections                             # corriger une feuille close
npm run groupes                                 # deux appels en même temps
npm run identite                                # vérifier l'identité de chacun, face à face
npm run identite-preuves                        # l'identité dans les PDF, un nouvel adjoint, la caméra refusée
npm run ouvertures                              # rouvrir l'app : rien ne se redit, rien ne se perd
npm run hors-ligne                              # sans réseau, puis avec une nouvelle version
npm run pannes                                  # l'app, une classe ou un appel ne s'ouvre pas, rien ne se garde
npm run place                                   # la base des classes : reprise, fermée, vidée, pleine
npm run beaucoup                                # beaucoup de textes d'un coup, et les signatures retenues
npm run secours                                 # la phrase de secours et la copie, chez un apprenant
npm run secours-responsables                    # chez les responsables, et sur un appareil qui ne s'ouvre plus
npm run unir                                    # deux copies d'une classe réunies, au hasard (`npm run unir 42` rejoue le tirage 42)
npm run appareils                               # relier un ordinateur, s'en servir, le retirer
npm run appareils-appel                         # un appel tenu sur le téléphone et l'ordinateur
npm run appareils-coupures                      # le même, quand l'un des deux dort ou perd le réseau
npm run appareils-paquets                       # les feuilles et les fichiers que reçoit l'appareil relié
npm run reveil                                  # un téléphone se réveille, ses connexions coupées
npm run appareils-responsables                  # un chef règle sa classe depuis deux appareils
npm run appareils-envois                        # le centre envoie depuis l'ordinateur, le téléphone suit
npm run appareils-apprenant                     # un apprenant avec son ordinateur, puis un téléphone neuf
npm run salle                                   # l'écran de la salle, sur un téléphone ou un ordinateur seul
npm run appareils-salle                         # le même, avec le téléphone et l'ordinateur reliés
node outils/planches.mjs                        # les captures en planches
```

Les quarante-deux scénarios ont chacun leurs relais. Quatre se jouent en même temps sur
une machine à quatre cœurs. `classe` prend moins de quatre minutes, les autres
moins d'une.

## Le plan de départ : l'appel, de bout en bout

1. Le cœur en Rust, avec ses tests (`cargo test`) :
   - une clé P-256 par appareil ;
   - créer une classe et la rejoindre ;
   - le QR de l'appel qui change, avec son code de 6 chiffres ;
   - signer sa présence, depuis le seul appareil qu'un responsable a
     accepté ;
   - clore la feuille, dans un journal où l'on ne peut qu'ajouter.
2. Le même cœur compilé en WebAssembly, et ses tests rejoués dans un
   navigateur (`wasm-bindgen-test`).
3. Trois interfaces branchées sur le cœur, reprises des maquettes validées
   et de `maquettes/opn-link.css` :
   - l'écran de la salle : `salle-appel` ;
   - le téléphone de l'apprenant : `apprenant-jour-appel`,
     `apprenant-signer`, `apprenant-jour-signe`, `apprenant-sans-reseau` ;
   - le téléphone du formateur : `cours-avant`, `cours-liste`,
     `cours-apres`.
4. L'appel joué par Playwright avec l'ordinateur du formateur, son téléphone
   et deux apprenants, avec et sans réseau ([regles.md](regles.md),
   partie 4).

Les relais publics et l'app pour ordinateur viennent après. Pendant les
tests, les appareils se parlent par de petits relais Nostr lancés en local
(`site/outils/relais.mjs`). `mesures/relais.mjs`, lui, mesure les relais
publics.

## Les choix du prototype, à valider

Le cœur a demandé des choix que la doc ne fixait pas. Ils sont dans le code,
et attendent l'avis du mainteneur
([questions-ouvertes.md](questions-ouvertes.md)) :

- le QR de la salle change toutes les dix secondes, et un code tapé reste
  bon une minute ;
- le QR de la salle ne porte que la séance, la fenêtre et le code. La
  séance se calcule des deux côtés avec la clé de la classe, sans rien
  échanger ;
- le secret de l'appel n'est révélé qu'à la clôture, dans la feuille. Avant,
  la feuille n'en porte que l'empreinte. Ensuite, n'importe qui peut
  revérifier chaque code avec la feuille seule ;
- une présence lue en face à face dans le QR d'un apprenant sans réseau est
  acceptée même si son code a plus d'une minute ;
- la feuille s'écrit en texte, une ligne par événement, et chaque ligne
  porte l'empreinte de la précédente.

Pour rejoindre une classe (17 novembre 2026) :

- le code de la classe n'ouvre que sa porte : il permet de trouver la classe
  et de demander à entrer. Le fil a son propre secret, remis à l'apprenant
  accepté. Une photo du QR de la salle ne suffit pas pour lire les annonces ;
- une demande laissée dehors ne reçoit pas de réponse, comme dans
  OpenContact. L'apprenant peut dire « Ce n'est pas ma classe » ;
- « Créer une classe » demande aussi le prénom et le nom du formateur, la
  première fois : la maquette ne les avait pas ;
- « Créer une classe » est une ligne du premier écran, sous « Taper un code »,
  pour un formateur ou le centre (22 décembre 2026). La maquette de cet écran
  est celle d'un apprenant et ne la dessine pas. Avant, il fallait connaître le
  lien `#creer`, qui marche toujours ;
- « Viser le QR de ma classe », la touche du premier écran, ouvre une fenêtre
  « QR » comme celle de l'appel. Elle lit aussi l'invitation d'un adjoint. Un
  autre QR ne fait que le dire (22 décembre 2026) ;
- une classe sans apprenant a pour touche « Inviter des apprenants » ;
- les heures se tapent comme du texte, « 9 h 30 », plutôt qu'avec le champ
  d'heure du téléphone, dont l'affichage change d'un appareil à l'autre ;
- l'icône de l'app est le pictogramme « lien » du matériel, clair sur
  l'accent ;
- le service worker garde d'avance les polices que les écrans emploient, 167 Ko
  en tout (corrigé le 22 décembre 2026 : seules celles des premiers écrans
  l'étaient) ;
- l'écran de la salle est dans l'app depuis le 29 décembre 2026. Il avait sa page
  à part, `?ecran=salle`, en attendant « Relier ».

Pour les relais (17 novembre 2026) :

- les relais de secours ne servent que tant que moins de deux principaux
  répondent. Ils se referment quand deux principaux répondent de nouveau ;
- un relais qui refuse un message est écarté dix minutes, sur l'appareil
  seulement ;
- une connexion qui ne s'ouvre pas en huit secondes est abandonnée, et
  retentée trois secondes plus tard ;
- une recherche rend ce qu'elle a trouvé au bout de six secondes. Sans rien
  trouvé, elle attend encore les relais en route, vingt secondes au plus en
  tout (corrigé le 24 novembre 2026) ;
- l'appareil garde au plus 300 envois en mémoire pour les relais qui se
  connectent plus tard. Ce qu'aucun relais n'a accepté n'est jamais écarté
  avant son expiration.

Pour l'appel annoncé sur le fil (17 novembre 2026) :

- avant l'appel, l'écran dit « Pas d'appel ouvert » plutôt qu'« En règle » :
  sans « Ma semaine », le téléphone ne sait pas si une demi-journée
  d'avant manque ;
- clos sans présence, l'écran dit « Une absence », le mot de la conception,
  sans rouge et sans geste pour l'instant : « Justifier » viendra avec les
  absences ;
- sans réseau, la touche revient au bout de cinq secondes sans relais ;
- l'annonce reste un jour sur les relais.

Pour la caméra (17 novembre 2026) :

- quircs plutôt que rqrr pour lire les QR, à cause du poids mesuré ;
- cinq images lues par seconde, réduites à 640 pixels de large ;
- sans annonce de l'appel, un QR du matin ou de l'après-midi du jour est
  accepté : un appel se lance parfois un peu avant l'heure.

Pour l'écran d'entrée et le prochain cours (23 novembre 2026) :

- le prochain cours est sa propre annonce sur le fil, signée, plutôt qu'un
  champ de l'annonce de clôture : il reste sur les relais jusqu'au cours,
  alors que l'annonce de l'appel n'y reste qu'un jour ;
- l'app propose le prochain cours en reprenant l'écart de la dernière fois :
  la dernière fois que la classe a eu cours ce jour-là, à cette
  demi-journée, et le cours qui a suivi. Sans rien de tel, la demi-journée
  suivante. Une alternance revient ainsi d'elle-même ;
- « Changer » propose les demi-journées des trois semaines qui viennent,
  groupées par semaine. Le prochain cours part trente secondes après, avec
  « Annuler » entre-temps ;
- « Présence signée » reste à l'écran tant que l'appel n'est pas clos. Clos,
  la réponse devient « En règle », et la preuve reste dans la case de la
  semaine, comme dans les maquettes `apprenant-jour-signe` et
  `apprenant-jour-en-regle` ;
- une absence de la semaine passe avant « Pas d'appel ouvert » et « En
  règle » : « Une absence », avec le jour. « Justifier » viendra avec les
  absences ;
- une demi-journée passée dont le téléphone ne sait rien reste une case
  vide : ni présence, ni absence ;
- le week-end, la barre dit « Centre fermé » ;
- les présences signées restent huit semaines sur le téléphone, les
  annonces de l'appel sept jours, et les demi-journées de cours huit
  semaines chez le formateur. « Mes présences », avec les semaines d'avant,
  dira s'il faut garder les présences plus longtemps ;
- « Ma semaine » n'ouvre pas encore « Mes présences » : le chevron des
  maquettes viendra avec cette fenêtre ;
- dans « Membres », « des apprenants » reste une liste sous les
  responsables, comme le 17 novembre, plutôt que la ligne « 24 apprenants »
  de la maquette. « Fermer la classe » viendra avec son étape ;
- « accepté le » devient « depuis le », dans « Membres » : l'app ne connaît
  pas le genre de la personne ;
- « Réglages » s'ouvre depuis « Membres », chez le chef, en attendant
  l'écran « Classe » de la conception. Il ne montre que les horaires : un
  interrupteur qui ne fait encore rien ne s'affiche pas ;
- les nouveaux horaires attendent trente secondes, avec « Annuler » : ils
  remplacent ceux de toute la classe ;
- la fenêtre pour corriger son nom n'était pas dessinée : elle reprend les
  champs de « Rejoindre », et sa barre dit « Nom ». Le nom corrigé attend
  trente secondes, avec « Annuler » ;
- le thème choisi dans « Moi » se garde sur l'appareil (`theme`). Sans
  choix, l'app suit le téléphone ;
- l'écran d'accueil se redemande dès que le prochain cours est à plus de
  sept jours, et pas seulement à la dernière demi-journée avant : un
  apprenant qui ouvre l'app le lendemain court le même risque. Ailleurs que
  sur iPhone, la raison reste « tu le retrouves d'un geste », car seul
  Safari efface après sept jours.

Pour plusieurs classes (24 novembre 2026) :

- la classe du moment : un appel ouvert passe d'abord, puis un cours connu
  aujourd'hui qui n'est pas fini, puis le prochain cours le plus proche, puis
  la dernière classe montrée. L'app ne change d'elle-même de classe que pour
  une classe plus pressée, et seulement depuis l'écran d'entrée ;
- chez le formateur, le cours de maintenant se reconnaît à son appel clos,
  au prochain cours annoncé, ou, quand ce prochain cours est passé, à
  l'habitude : un cours le même jour de la semaine, à la même demi-journée,
  dans les huit semaines gardées ;
- chez l'apprenant, une classe dont il ne sait rien ne passe pas devant une
  classe dont il connaît le cours ;
- au téléphone, « Mes cours » est un écran à part, ouvert depuis l'entrée du
  même nom. La maquette ne le dessine qu'à l'ordinateur. Ses lignes ont un
  chevron, comme les autres lignes qui ouvrent un écran au téléphone. Chez
  l'apprenant, il s'appelle « Mes classes », et n'a pas « Créer une classe » ;
- le nom de la classe, dans la barre de l'apprenant, est un bouton toujours
  sous le lieu, quelle que soit la longueur de la date. Tant que la demande
  attend, la barre porte déjà le nom de la classe : le bouton dit alors
  « Mes classes » ;
- un appareil suit vingt classes au plus
  ([questions-ouvertes.md](questions-ouvertes.md)). C'était dix jusqu'au 24 décembre
  2026. Au-delà, l'écran dit « Une classe fermée libère sa place » ;
- un ordinateur relié passe à la classe dont le téléphone lance l'appel ou qu'il lui
  demande de montrer, sauf si on y écrit dans une autre ;
- les secrets d'une classe se gardent sur l'appareil, avec elle.

Pour le nom d'un responsable (24 novembre 2026) :

- le responsable signe lui-même son nom corrigé, plutôt que de demander au
  chef de signer une porte où il change. La porte garde l'ancien nom, que
  les autres responsables voient à côté du nouveau ;
- le nom se corrige classe par classe, comme chez l'apprenant. Le prénom et
  le nom de l'appareil, que reprend « Créer une classe », suivent la
  dernière correction ;
- « Moi » chez le formateur reprend celui de l'apprenant, sans maquette à
  lui : le nom et le thème.

Pour les annonces (24 novembre 2026) :

- « Classe » chez le formateur s'ouvre sur le fil. Ses onglets sont ceux de
  la maquette de l'ordinateur, à 44 px au téléphone : la maquette les
  dessine pour la souris ;
- « Modifier » et « Retirer » sont sous chaque annonce du fil : la maquette
  ne les dessine pas. Retirer attend aussi trente secondes ;
- « Annuler » rend le texte de l'annonce, pour la corriger ;
- « À lire » montre la dernière annonce arrivée dans la semaine ;
- une modification ou un retrait date d'après la version qu'il remplace,
  même si l'horloge de l'appareil retarde, comme pour la porte ;
- une annonce repart passé trois semaines, et vit sur les appareils jusqu'à
  son retrait ;
- « Écouter » ne se montre que si l'appareil a une voix française à lui.

Pour les absences justifiées (25 novembre 2026) :

- l'annonce de l'appel reste trente jours sur les relais, au lieu d'un ;
- la justification part sans « Annuler », comme un message : elle ne va
  qu'aux responsables ;
- une absence justifiée ne compte plus dans « Une absence » ;
- la case d'une absence justifiée dit « just. », pour ne pas tenir à la
  seule couleur ;
- « Ton tuteur voit ces cases et rien d'autre » ne s'affiche dans « Mes
  présences » que si un tuteur suit l'apprenant (22 décembre 2026).

Pour le justificatif (22 décembre 2026) :

- une photo est toujours refaite par le téléphone, même légère : c'est ce
  qui enlève le lieu où elle a été prise. Seuls une photo et un PDF
  comptent, chez celui qui envoie comme chez celui qui reçoit ;
- il suffit qu'un responsable l'ait reçu pour que le téléphone de
  l'apprenant efface sa copie. Un responsable qui n'ouvre pas l'app pendant
  sept jours peut donc ne jamais l'avoir : « Ses présences » lui dit alors
  « justificatif pas arrivé » ;
- « reçu » veut dire que l'appareil d'un responsable l'a en entier, pas que
  quelqu'un l'a ouvert (règle 3) ;
- retirer ou remplacer un justificatif l'efface chez les responsables.
  L'écran prévient avant l'envoi, sans « Annuler » après, comme pour la
  justification elle-même ;
- après sept jours sans réception, c'est l'apprenant qui choisit de
  renvoyer : l'app ne le fait pas seule ;
- chez les responsables, les justifications et leurs justificatifs vivent
  jusqu'à la fermeture de la classe, alors que les feuilles s'effacent après
  huit semaines. « Ses présences » les garde sous « Avant le … » ;
- « Ses présences » et « Justificatif » n'ont pas de maquette au téléphone.
  Ils reprennent « Mes présences » et la fiche d'un apprenant du bureau ;
- le justificatif s'ouvre dans l'app, comme un document : le texte du PDF, ou la
  page telle quelle.

Pour les documents à signer (22 décembre 2026) :

- un document envoyé ne change plus. Pour le corriger, un responsable le
  retire et en envoie un autre ;
- n'importe quel responsable retire un document, même celui d'un autre, comme
  une annonce ;
- l'appareil qui reçoit une signature en rend un reçu à l'apprenant, tout seul.
  Il dit « reçu », jamais « lu » ;
- un responsable contresigne avec son propre dessin, ou son nom tapé.

Pour le document signé, en PDF (22 décembre 2026) :

- chacun fabrique le fichier sur son appareil, avec le PDF et les textes signés
  qu'il garde. Le PDF signé ne voyage pas ;
- le dessin va aussi dans la case de signature du PDF, quand son nom dit qu'elle
  est à l'apprenant ou au centre. Celle de l'entreprise ou d'un parent reste
  vide. Quand il y a plusieurs cases et que leurs noms ne disent rien, elles
  restent toutes vides, et la page de signature suffit ;
- un PDF avec un mot de passe, ou certifié, se refuse à l'envoi. Un PDF que
  l'entreprise a déjà signé passe : sa signature reste bonne, et un lecteur de
  PDF dit que le fichier a changé depuis ;
- le sceau ne se voit pas sur la page. Il est au nom de celui qui fabrique le
  fichier ;
- la notice jointe porte un programme en Python qui vérifie tout sans
  Opn-Link ;
- un nom écrit dans un autre alphabet que le latin s'affiche en cases vides sur
  la page de signature. Les textes joints le gardent.

Pour « Suivi », « À signer » et « Mes documents » (22 décembre 2026) :

- la page d'un document porte tout : qui a signé, qui manque, le PDF signé de
  chacun, « Contresigner ». Aucun autre écran ne s'ouvre en dessous ;
- « Relancer » part tout de suite, une fois par jour et par document, pour tous
  les responsables. La date de la relance reste sur cette page, et l'apprenant
  lit « redemandé par Awa Diallo » ;
- « Montrer à la salle » ne vaut que pour un document à signer envoyé à toute la
  classe. La salle voit son titre et combien l'ont signé, et plus rien quand on
  quitte la page. Ce que montrait un téléphone qui s'est éteint, ce document ou
  le QR de la classe, ne passe pas la nuit ;
- un document à garder est un PDF ou une image ;
- tant qu'un envoi attend ses trente secondes, on n'en prépare pas un autre ;
- un document retiré que quelqu'un avait signé reste sous « Retirés », avec ses
  preuves ;
- une signature ne compte que d'un apprenant accepté, à qui le document est
  envoyé ;
- chez l'apprenant, l'appel ouvert passe d'abord, puis une absence à justifier,
  puis les documents, le dernier jour le plus proche d'abord ;
- celui qui entre dans la classe après le dernier jour d'un document ne lit ni
  cette date, ni « en retard » ;
- une ligne de « Mes documents » ouvre le document dans l'app, et
  « Enregistrer » y est. « Envoyés », que montre la maquette, est venu avec les
  demandes, le 23 décembre 2026 ;
- l'expéditeur est la personne, « Awa Diallo ». La maquette dit « Centre
  Exemple » ;
- une signature restée sans reçu repart toute seule après trois semaines, ou
  quand un responsable relance ;
- un nouvel adjoint reçoit les signatures des téléphones des apprenants, à
  mesure qu'ils ouvrent l'app, et non des autres responsables.

Pour un fichier ou un lien dans une annonce (22 décembre 2026) :

- un seul fichier par annonce, un PDF ou une image, et le texte reste
  obligatoire ;
- chaque téléphone garde le fichier sans qu'on le demande, pour l'ouvrir sans
  réseau ;
- « Enlever » ôte le fichier, « Retirer » retire l'annonce ;
- un lien est une adresse collée dans le texte d'une annonce ou d'un message. Il
  s'ouvre d'un toucher, et « Écouter » dit « un lien » ;
- une annonce à moitié écrite reste quand on quitte le fil. Une modification
  laissée en route s'oublie.

Pour « Réserver au centre les documents à signer » (22 décembre 2026) :

- la réserve est écrite dans chaque document. Ceux envoyés avant restent
  partagés, et un document réservé le reste quand le réglage s'éteint ;
- seuls les responsables du centre envoient ces documents et reçoivent les
  signatures. Un formateur, même chef, ne les voit pas ;
- tant que personne du centre n'est dans la classe, le réglage laisse sa place à
  « Inviter le centre » ;
- le réglage s'applique tout de suite, et le même geste le défait ;
- quelqu'un du centre qui arrive reçoit ces documents d'un autre du centre ;
- « et les archives », que dit aussi [projet.md](projet.md), viendra dans ce
  réglage avec les archives, à l'étape 9.

Pour la feuille de présence (23 décembre 2026) :

- l'onglet « Présences » vient après « Suivi » dans la classe. La maquette du
  bureau montre une grille des apprenants : elle est à l'ordinateur depuis le 24
  décembre 2026 ;
- l'export est une feuille par demi-journée, ou un fichier par mois. Il se fait
  sur l'appareil, et demande le réseau la première fois ;
- la durée d'une présence va du début à la fin du cours, moins le retard et le
  départ notés ;
- une absence justifiée le dit sur la feuille, sans le motif ;
- un caractère que la police n'a pas devient « ? » dans le PDF. Le journal joint
  garde le nom entier ;
- le registre public n'est nommé que sur la feuille et sous « Clos et signé ».
  Un serveur qui ne répond pas ne bloque rien : l'app réessaie ;
- l'app demande une fois au navigateur de garder ses données pour de bon.
  Firefox pose alors une question ;
- un responsable nommé plus tard n'a que les feuilles closes depuis son arrivée
  ([questions-ouvertes.md](questions-ouvertes.md)).

Pour corriger une feuille close (23 décembre 2026) :

- seul le formateur qui a signé la feuille la corrige, avec l'appareil qui l'a
  signée. S'il perd cet appareil, ses feuilles ne se corrigent plus ;
- une feuille close avant cette version se lit et s'exporte, mais ne se corrige
  plus ;
- il faut une heure ou un motif. Le motif fait 120 caractères au plus.
  L'apprenant le lit, et le PDF le montre : l'écran demande de n'y mettre rien de
  médical ;
- une heure corrigée reste dans sa demi-journée : à partir d'une heure avant le
  cours le matin, et de la fin du matin l'après-midi ;
- pendant le cours, l'arrivée d'une personne notée absente est déjà remplie avec
  l'heure du moment ;
- rien ne part si rien n'a changé ;
- si l'app se ferme pendant les trente secondes, la correction attend sur
  l'appareil, et s'écrit à la prochaine ouverture ;
- l'apprenant ne reçoit pas de lettre pour une feuille de plus de huit semaines :
  son téléphone ne la montre plus. Ni pour une absence quand l'autre groupe l'a
  vu ;
- une présence corrigée sans signature se dit « notée » partout, chez
  l'apprenant, les responsables et le tuteur ;
- le tuteur voit la présence ou l'absence corrigée, jamais l'heure ni le motif ;
- « Noter un départ » n'est proposé que pour ceux qui ont signé. Comme « Noter un
  retard », il s'écrit tout de suite, et recommencer remplace l'heure. Une erreur
  se corrige sur la feuille close.

Pour les demandes (23 décembre 2026) :

- elles se préparent dans « Suivi », où « Nouvelle demande » est la touche. Les
  documents y sont deux boutons au-dessus ;
- « C'est fait » est un choix à côté de « Joindre », « Photo » et « Écrire », et
  part avec « Envoyer » comme les autres ;
- l'écran dit « à faire », où la maquette dit « à envoyer » : une demande n'attend
  pas toujours un fichier ;
- « Avant le » compte à partir de l'arrivée de la demande, et propose le vendredi ;
- « Envoyés » montre toutes les réponses de l'apprenant, chacune sous le titre de
  la demande ;
- une réponse se change tant que la demande n'est pas retirée. La dernière compte,
  et remplace le fichier d'avant sur tous les appareils ;
- « Redemander » part tout de suite, sans « Annuler » : il ne va qu'à une
  personne. Il arrive aux heures de la classe. La réponse d'avant reste chez les
  responsables, mais l'apprenant repart d'un écran vide ;
- une demande retirée à laquelle quelqu'un a répondu reste sous « Retirés ». Sans
  réponse, elle disparaît ;
- « 5 en retard, depuis le ven. 20 nov. » vaut aussi pour un document à signer.

Pour la documentation (23 décembre 2026) :

- tous les types de fichiers sont acceptés jusqu'à 1 Mo. Au-delà, l'écran demande
  un lien ;
- rien ne s'affiche sur l'écran du jour quand un support arrive. On le trouve dans
  « Classe » ;
- un support pour toute la classe arrive aux heures de la classe. Réservé aux
  responsables, il arrive tout de suite ;
- le téléphone d'un apprenant ne prend un fichier que si on l'ouvre. L'appareil de
  chaque responsable les garde tous, pour pouvoir les redonner aux relais ;
- n'importe quel responsable retire un support, même celui d'un autre ;
- un support à la fois pendant les trente secondes.

Pour ce que les relais effacent (23 décembre 2026) :

- la porte de la classe repart une fois par jour, et chaque texte du fil toutes les
  trois semaines, depuis le premier responsable qui ouvre l'app ;
- un retrait reste sur le fil jusqu'à la fermeture de la classe. Celui d'un envoi à
  quelques personnes leur est redit toutes les trois semaines, par celui qui a
  retiré ;
- l'écran se redessine à chaque minute, sauf celui où l'on écrit.

Pour vérifier une identité (23 décembre 2026) :

- le QR du téléphone est dans « Moi », et non sur l'écran du jour : il ne sert
  qu'une fois. La maquette de « Moi » ne le dessine pas ;
- il vaut deux minutes. Quand un téléphone n'est pas à l'heure, l'écran du
  responsable dit les deux heures ;
- le QR de la personne dont l'écran montre le nom la vérifie tout de suite : le
  responsable vient de regarder sa pièce. Celui d'une autre personne amène à son
  nom, et attend « Valider son identité » ;
- un nom corrigé se vérifie de nouveau, et la fenêtre « Nom » prévient avant ;
- « Membres » ouvre aussi cet écran, en dehors d'un appel ;
- une identité pas encore vérifiée n'empêche ni de signer une présence, ni de
  signer un document ;
- tous les responsables vérifient, mais seul le chef a le réglage. L'éteindre
  n'efface rien ;
- l'apprenant lit quand il a été vérifié, et par qui. Le tuteur n'en sait rien ;
- un téléphone déjà vérifié qui montre encore son QR reçoit de nouveau sa
  vérification : la première a pu se perdre.

Pour deux groupes qui font l'appel en même temps (23 décembre 2026) :

- l'app ne demande pas qui est dans quel groupe. Une signature arrive aux deux
  formateurs, et celui dont la salle montrait ce code la compte ;
- un code refusé par l'un peut être celui de l'autre : l'erreur ne s'affiche que
  quand tous les appels ouverts l'ont refusé ;
- une absence attend la feuille de l'autre groupe, à l'écran comme chez le
  tuteur. Un appel que personne ne clôt ne la retient que jusqu'au lendemain ;
- une demi-journée à deux groupes a une seule case, une seule page dans l'app et
  un seul export. Le PDF y met une page par groupe, où ceux de l'autre sont
  écrits « Autre groupe » ;
- quand une partie de la classe n'a pas cours, elle est notée absente
  ([questions-ouvertes.md](questions-ouvertes.md)).

Quand l'app ne s'ouvre pas (23 décembre 2026) :

- l'app ne propose pas d'effacer ce qu'elle ne sait pas relire. Une version plus
  récente saura peut-être le lire (règle 10) ;
- une classe qui ne s'ouvre pas passe après les autres, et reste dans « Mes
  classes » ;
- un navigateur qui ne garde rien laisse quand même créer une classe ou en
  rejoindre une, le temps de la page. L'avis le dit avant ;
- le « mode Isolement » d'un iPhone bloque ce dont le cœur a besoin. L'écran le
  nomme, parce que rien d'autre ne le dit à la personne ;
- une page ouverte se recharge seule pour prendre une nouvelle version dans deux
  cas : une classe qui ne s'ouvre pas, et un appel lancé sur un autre appareil avec
  une version plus récente. Ailleurs, elle attend qu'on la rouvre, pour ne pas
  effacer ce qui s'écrit.

Pour le tuteur (22 décembre 2026) :

- un lien qui se lit, plutôt qu'une boîte aux lettres au tuteur : la page n'a
  pas à savoir qui est responsable de la classe pour croire ce qu'elle lit
  ([architecture.md](architecture.md)) ;
- « Inviter un tuteur » passe par la liste des apprenants, depuis « Membres ».
  Changer de tuteur, c'est arrêter le partage, puis inviter le nouveau : son
  lien est à lui ;
- « Prévenir l'entreprise » n'apparaît qu'une fois la clôture passée pour de
  bon. La maquette le montre pendant les trente secondes, mais un mail parti
  ne s'annule pas ;
- ensuite, « Copier le mail » prend sa place : une messagerie sur le web
  n'ouvre pas les liens de mail. L'app dit « mail préparé », jamais
  « envoyé », parce qu'elle n'en sait rien ;
- l'objet dit « Karim Benali : absence mardi 17 novembre, matin », et le
  texte « n'était pas en cours », sans mot qui s'accorde avec la personne ;
- l'e-mail du centre est facultatif, partagé entre responsables, et se retire.
  Sans lui, la page n'a pas « Écrire au centre » ;
- deux apprentis invités avec la même adresse, majuscules ou non, se suivent
  sur une seule page : les réponses d'abord, puis les semaines d'avant, et un
  « Écrire au centre » par centre ;
- quand deux formateurs ont vu le même apprenant dans la même demi-journée, la
  première heure compte ;
- la page prend 13 h 30 comme début de l'après-midi : les textes ne portent
  pas les horaires de la classe.

Pour les feuilles closes (25 novembre 2026) :

- la feuille part aux autres responsables quand sa clôture ne s'annule
  plus, et reste trente jours sur les relais ;
- chacun garde huit semaines ce qu'elle dit, à portée des écrans de tous les
  jours. La feuille entière va depuis le 23 décembre 2026 dans une base à part
  de l'appareil, pour des années ;
- les écrans des responsables, de la salle et de « Créer une classe » se
  chargent à part.

Pour les messages privés (24 novembre 2026) :

- un message part tout de suite, sans « Annuler » : il ne remplace rien et
  ne va qu'à une personne. La règle 6 vise les envois à toute la classe ;
- les relais gardent un message trente jours, et chaque appareil relit sa
  boîte sur trente jours, au lieu de sept : un apprenant en entreprise trois
  semaines le reçoit encore ;
- « Répondre » garde l'annonce à laquelle on répond. La conversation le
  dit sous le message : « en réponse à l'annonce du ven. 20 nov. » ;
- « Messages » chez le formateur couvre toutes ses classes, comme le veut
  la maquette. Chercher un nom trouve aussi ceux à qui il n'a pas encore
  écrit. Un responsable qui partage plusieurs classes avec lui a une ligne
  par classe, avec le nom de la classe ;
- « À lire » et « À suivre » montrent une ligne par personne qui a écrit,
  jusqu'à ce qu'on ouvre la conversation. « T'ont écrit » la garde jusqu'à
  la réponse ;
- dans une conversation, la date s'écrit quand le jour change. Chez celui
  qui l'a écrit, un message qui attend l'ouverture de la classe dit
  « arrivera lundi à 7 h 30 ».

Pour le suivi de la recherche (23 décembre 2026) :

- le questionnaire tout prêt demande « Candidatures envoyées », « Réponses reçues »
  et « Entretiens ». Le chef l'enlève, l'ajoute ou le remplace, dix questions au
  plus, un nombre ou quelques mots. « Où en es-tu » est toujours posé ;
- il revient chaque semaine, toutes les deux semaines ou toutes les quatre. Le contrat
  en permet d'autres, l'écran n'en propose que trois ;
- l'interrupteur agit tout de suite : il ne remplace rien. Le questionnaire changé,
  lui, attend trente secondes, avec « Annuler ». Éteint puis rallumé, le suivi
  reprend les mêmes questions et les mêmes dates ;
- allumé le week-end, il commence le lundi. Allumé un vendredi, il demande la semaine
  qui finit, puis celle d'après le lundi ;
- passer d'une alternance à un stage recommence tout : chacun répond, même celui qui
  avait trouvé. La fenêtre le dit avant ;
- rien ne part sur les relais quand une période commence. Chaque téléphone connaît
  les dates, et montre le questionnaire quand la classe ouvre ;
- rien n'est coché d'avance dans « où en es-tu » : l'apprenant le dit lui-même. Les
  nombres partent de zéro. Une réponse se change jusqu'à la période suivante ;
- une preuve est une photo ou un PDF. L'écran dit à qui tout part. Rien n'en va au
  tuteur ;
- « sans nouvelles » : une période entière sans réponse. Dans la période en cours, on
  dit « pas encore répondu », et « À suivre » n'en parle pas ;
- une relance par jour et par apprenant, pour tous les responsables ensemble. « À
  suivre » laisse ceux qu'on a relancés jusqu'à la période suivante, et ceux qui
  bloquent dès qu'on leur a écrit ;
- le tableau est au même endroit chez tous les responsables, « Où en est chacun », en
  haut de « Suivi ». Il existe aussi sans le suivi. Il compte les absences des huit
  semaines gardées, justifiées ou non. L'export dit combien le sont ;
- l'export est un CSV avec des points-virgules, que LibreOffice et Excel ouvrent en
  français. Une réponse qui commence comme une formule reste du texte ;
- un responsable qui arrive reçoit les réponses du mois, et la dernière de chacun,
  quel que soit son âge ;
- un questionnaire écrit par une version plus récente reste intact. Le chef lit
  « Mets à jour Opn-Link pour le lire ».

Pour les fenêtres côte à côte (23 décembre 2026) :

- les largeurs de 600 et 901 px restent. Elles se comptent en taille de texte :
  agrandi à 200 %, il y a moins de fenêtres ;
- un ordinateur, c'est une souris et 901 px au moins. Une tablette couchée a les
  trois fenêtres aussi, avec des gestes de 44 px ;
- la touche et la ligne de faits vont dans une barre commune, en bas. La maquette de
  l'ordinateur n'en montre pas ;
- la classe s'ouvre sur « Suivi », puis garde l'onglet choisi ;
- « Publier » est un bouton à côté de « Joindre » : la touche reste au cours ;
- un formulaire à moitié rempli revient quand ce qui l'a couvert se ferme. « Retour »
  l'abandonne. « Créer une classe », à moitié rempli, se perd si on le quitte ;
- le brouillon d'un message privé se garde par personne tant que l'app est ouverte,
  au téléphone aussi ;
- « Mes cours » se range par heure, puis par nom. L'app ne change pas de classe
  pendant qu'on écrit ;
- une classe où l'on est apprenant s'ouvre à côté de « Mes cours », sans la fenêtre
  du cours ;
- « Signer sur mon téléphone » dit « sur ma tablette » ou « sur mon ordinateur » ;
- un PDF montre sa page à partir de 480 px de large. En dessous, le texte vient
  d'abord.

Pour le retour du téléphone (24 décembre 2026) :

- il fait ce que fait « Retour », ni plus ni moins. Les onglets d'une classe sont une
  seule fenêtre : il les ferme ensemble ;
- une fenêtre ouverte par un lien rend la page d'où l'on vient ;
- « Avant », dans un navigateur, ne rouvre rien ;
- ouverte depuis la page d'un apprenant, sa conversation ne répète ni sa semaine ni
  sa recherche. Dans l'autre sens, sa page ne répète pas sa semaine ;
- « Identité » passe d'un apprenant au suivant : son « Retour » rend la liste ;
- « Retour » rend la fenêtre d'avant à la même hauteur, et le focus à ce qu'on y avait
  touché. Un envoi, lui, rend la fenêtre en haut, où « Annuler » attend.

Pour les grilles de l'ordinateur (24 décembre 2026) :

- elles existent à l'ordinateur seulement. La tablette et le téléphone gardent leurs
  listes ;
- une case fait 24 px de haut, pour que la classe tienne à l'écran. C'est moins que
  les 32 px de la règle, et c'est le minimum des WCAG 2.2. Elle ouvre la même chose
  que le titre de sa colonne, qui en fait 32 ;
- un nom n'y ouvre rien. La page d'un apprenant s'ouvre depuis « Où en est chacun » ;
- ce qui n'est demandé qu'à une personne n'a pas de colonne : il reste en liste, sous
  la grille. Ce qui se garde sans se signer aussi ;
- « Présences » n'a de colonnes que pour les demi-journées qui ont une feuille, et
  s'ouvre sur la dernière ;
- le tableau prend la place du cours et de la classe à partir de 1 270 px de large,
  quand la recherche est suivie. En dessous, c'est la liste du téléphone ;
- « flèches » et « Entrée » sont écrits dans le coin de chaque grille.

Pour le bureau du centre (24 décembre 2026) :

- il existe dès qu'on est du centre dans une classe au moins. Il montre alors toutes
  les classes de l'appareil. L'app s'ouvre dessus, sauf pendant un appel qu'on tient ;
- l'ordinateur a deux fenêtres, la colonne et ce qu'on lit. La tablette couchée en a
  trois, et « À compléter » y reste au milieu ;
- une classe s'ouvre sur « Présences », ou sur « Membres » tant qu'elle est vide. Le
  cours n'y vient que par « Faire l'appel » ;
- une feuille manque quand la demi-journée est finie, et une heure au moins après le
  début de l'appel. Celle d'un appel clos manque au bout d'une minute ;
- « Relancer » une fois par jour, puis « Ne plus l'attendre ». Une feuille relancée
  revient à tous les responsables ;
- une absence est réglée par une justification, un mail préparé pour l'entreprise ou
  un message à l'apprenant ;
- un document ou une demande en retard est dans la liste sans faire reculer
  « Complet jusqu'au ». La conception le dit des documents ;
- ce qu'on vient de régler reste dans la liste jusqu'à la visite suivante. Quand tout
  l'est, la liste s'appelle « Réglé » ;
- « Exporté jusqu'au » ne parle que de cet appareil. Une feuille corrigée, ou une
  absence justifiée après l'export, est de nouveau à exporter. La date s'arrête avant
  une feuille qui n'est pas arrivée ;
- quelqu'un du centre qui arrive dans une classe n'a à compléter que ce qui suit son
  arrivée ;
- « Chercher un nom » est en haut de l'écran à l'ordinateur, dans « À compléter » à la
  tablette, dans « Classes » au téléphone. Il ne trouve que des apprenants ;
- la page d'un apprenant a un seul « Relancer », pour tout ce qu'il doit, une fois par
  jour. Les documents à garder n'y sont pas ;
- sous ses absences, elle dit « son tuteur les voit, sans les motifs ». La maquette
  disait « ce que voit son tuteur », au-dessus des motifs ;
- une ligne de « Membres » ouvre la page de la personne, au bureau seulement ;
- « / » et « Retour arr. » n'existent qu'à l'ordinateur du centre ;
- « Créer une classe » demande si on est formateur ou du centre ;
- une classe que l'app ne sait pas lire vient en dernier, et le bureau dit qu'il ne la
  compte pas.

Pour la place et la vitesse (24 décembre 2026) :

- vingt classes au plus par appareil ;
- quand la base du navigateur ne s'ouvre pas, l'app s'arrête sur « Opn-Link ne s'ouvre
  pas », avec « Réessayer ». Repartir de la copie montrerait des classes sans leurs
  messages ni leurs feuilles, comme si tout s'était perdu ;
- quand le navigateur a effacé la base, l'app repart de la copie, sans encore le dire.
  Redemander aux autres responsables ce qu'ils gardent vient avec les appareils reliés ;
- Public Sans vient de Fontsource, en trois fichiers. Le kit et les maquettes gardent le
  leur : la même version, avec les mêmes formes.

Pour la phrase de secours (28 décembre 2026) :

- la copie part à « C'est noté », jamais avant. Il n'y a pas d'« Annuler » : « Arrêter »
  vide ce que les relais en ont, et « Refaire » la renvoie ;
- elle part dix secondes après un changement, cinq minutes au moins après l'envoi
  d'avant, et tout de suite quand l'app passe derrière. Elle reste six mois ;
- l'aperçu dit « tes messages et ce que tu as signé reviennent ». La maquette les faisait
  attendre un responsable : la copie les a déjà. Seul un fichier de plus d'un mois attend ;
- il ajoute « Tes responsables verront que tu as changé d'appareil » ;
- chez un responsable, la phrase est due quand la classe a au moins une personne, et une
  seule fois pour toutes ses classes ;
- les quatre premières lettres d'un mot suffisent. Les accents, les majuscules et les
  numéros ne comptent pas ;
- l'ancien téléphone garde tout tant qu'on ne l'efface pas, pour quelqu'un qui le
  retrouve. « Effacer ce téléphone » laisse trente secondes ;
- sans copie, sur un appareil vide, la clé revient tout de suite : il n'y a rien à
  annuler.

Pour relier un autre appareil (29 décembre 2026) :

- le téléphone relie et retire les autres. Un appareil relié ne voit que lui et le
  téléphone dans « Moi », et peut s'effacer de lui-même ;
- l'appareil qui se relie efface ce qu'il gardait. Il dit quelles classes s'effacent, de
  qui viennent les nouvelles, et laisse trente secondes. S'il était vide, il s'ouvre tout
  de suite ;
- un appareil retiré pendant qu'il est éteint s'efface quand on le rouvre ;
- un fichier qu'un apprenant a joint ne se charge sur son autre appareil que s'il
  l'ouvre ;
- pendant l'appel, celui qui l'a lancé répond aux apprenants. L'autre juge une présence
  restée cinq secondes sans réponse, et envoie la feuille si elle n'est pas partie deux
  minutes après la clôture ;
- un appel relancé sur l'un prend la place de celui d'avant sur l'autre, sauf si quelqu'un
  y a signé et qu'il n'est pas clos.

Pour l'écran de la salle (29 décembre 2026) :

- l'appel s'ouvre sur le QR là où on le lance, et sur l'ordinateur relié. Le téléphone
  passe alors aux noms de lui-même, dans les cinq premières secondes seulement. Ensuite,
  rien ne change sans un geste ;
- au bureau du centre, l'appel lancé sur le téléphone s'ouvre sur les noms : cet
  ordinateur-là n'est pas devant une salle ;
- un appel resté ouvert depuis une autre demi-journée s'ouvre sur les noms ;
- après la clôture, l'ordinateur garde « Appel clos », sans aucun nom. « Revenir au
  cours » les remontre ;
- « Montrer à la salle » n'est sur un téléphone que s'il a un ordinateur ou une tablette
  reliés. À l'ordinateur, il ouvre l'écran de la salle dans la même fenêtre ;
- « Sur l'autre écran » et « Réduire » n'existent qu'à l'ordinateur, quand le navigateur
  sait le faire. Safari ne sait pas faire la bande.

## Ce qu'il tranche

- Le poids réel du site, face au plafond de 300 Ko compressés
  ([regles.md](regles.md), partie 7). `mesures/taille-coeur` en donne déjà
  une idée : 186 Ko pour le cœur seul.
- Les largeurs de 600 et 901 px, où l'on passe à deux puis à trois
  fenêtres.
- L'interface en TypeScript, avec React ou sans. Sans, elle pèse 6 Ko
  compressés pour trois interfaces : React n'a pas été nécessaire.
- La durée de validité du code de 6 chiffres, vue à l'écran : une minute.

## Ce qui est venu avec le premier code

- Les fichiers de licence, MIT et Apache-2.0, à la racine.
- [contrat.md](contrat.md) : les formats, chacun avec ses vecteurs de test
  ([regles.md](regles.md), règle 10). Les clés de stockage viendront avec
  les écrans.

## Préparer un environnement neuf

- Rust 1.97 est installé dans l'environnement cloud. Il faut ajouter la
  cible et l'outil, à la version du crate `wasm-bindgen` :

  ```sh
  rustup target add wasm32-unknown-unknown
  cargo install wasm-bindgen-cli --version 0.2.130 --locked
  ```

- Seul Chromium est installé. WebKit et Firefox sont à ajouter pour les
  tests.
- Les maquettes se refont en suivant
  [../maquettes/README.md](../maquettes/README.md). Il faut le dépôt
  d'OpenContact posé à côté de celui-ci.

## Comment on livre

- Le travail se fait sur une branche. Il arrive sur `main` après les
  captures et avec l'accord du mainteneur ([regles.md](regles.md),
  partie 5).
- Le cœur et ses tests d'abord, puis l'écran.
- Les captures se montrent en planches, comme celles de `maquettes/` : avant
  et après, au téléphone et à l'ordinateur, en clair et en sombre.
- `node outils/avant-apres.mjs <cas> [référence]`, dans `site/`, après
  `npm run construire`, fait cette planche : il construit à part la version
  de la référence (`origin/main` par défaut, parce que la branche `main`
  d'un clone peut dater), pose la même classe inventée dans les deux, et
  écrit `captures/avant-apres-<cas>.png`. Les cas `jour`,
  `signer`, `semaine`, `lire`, `prochain`, `redemande`, `membres`,
  `adjoint`, `passer`, `reglages`, `moi`, `moi-formateur`, `mes-cours`,
  `deux-classes`, `classe`, `fil`, `messages`, `messages-formateur`,
  `sa-semaine`, `absences`, `justificatif`, `ses-presences`, `tuteurs`,
  `tuteur`, `suivi`, `sans-classe`, `documents`, `suivi-des-documents`,
  `demandes`, `documentation`, `joindre`, `reserver`, `presences`, `depart`,
  `identite`, `pannes`, `fenetres` et `bureau` existent. Un écran neuf ajoute le
  sien dans `CAS` : ses états, et le geste qui mène à l'écran. Un état marqué
  `neuf` n'a pas d'avant à montrer. Un cas qui se regarde aussi à la tablette
  donne ses `ecrans`.
- Un contrôle neuf se prouve en cassant exprès ce qu'il garde : le
  scénario doit échouer ([regles.md](regles.md), partie 4). On casse dans
  une copie du site hors du dépôt, faite comme le fait `avant-apres.mjs`
  (le cœur et les maquettes en liens), pour ne jamais laisser le dépôt dans
  un état cassé.
- Les scénarios se relancent après chaque morceau, et les planches se
  refont depuis leurs captures (`node outils/planches.mjs`).
