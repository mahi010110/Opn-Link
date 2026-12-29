# Questions ouvertes

Le 15 novembre 2026, toutes les questions de produit ont été tranchées, et ce
qui pouvait se mesurer à distance a été mesuré ([mesures.md](mesures.md)). Les
décisions sont dans [carnet.md](carnet.md) et reportées dans
[projet.md](projet.md), [ux.md](ux.md) et [architecture.md](architecture.md).

## Le prototype

Le cadrage, la conception, les maquettes et les règles sont validés. Le
prototype de l'appel a commencé le 16 novembre 2026, avec le feu vert du
mainteneur. Le plan et l'avancée sont dans [prototype.md](prototype.md).

### Les choix du cœur et des écrans

Le cœur et les écrans ont demandé des choix que la doc ne fixait pas. Ils
sont listés dans [prototype.md](prototype.md), partie « Les choix du
prototype, à valider », et décrits dans [contrat.md](contrat.md). Ceux du
17 novembre 2026 concernent l'entrée dans une classe : le code qui n'ouvre
que la porte, la demande laissée dehors sans réponse, le nom du formateur
demandé à la création. Puis les relais : ceux de secours ne servent que tant
que moins de deux principaux répondent, et un relais qui refuse est écarté
dix minutes. Puis l'appel annoncé sur le fil : « Pas d'appel ouvert » avant
l'appel, « Une absence » après, et la touche gardée sans réseau. Puis la
caméra : quircs au lieu de rqrr pour lire les QR, à cause du poids. Puis,
le 23 novembre 2026, l'écran d'entrée : le prochain cours annoncé à part
sur le fil, proposé en reprenant l'écart de la dernière fois, « En règle »
une fois l'appel clos, et les durées de vie sur le téléphone. Puis les
responsables : le jeton de l'invitation d'adjoint, sept jours, et la fusion
de l'état partagé entre responsables, où rien ne se retire. Puis, le 24
novembre 2026, plusieurs classes : la façon de choisir la classe du moment,
le nom de la classe dans la barre de l'apprenant, et les secrets de chaque
classe gardés sur l'appareil. Puis les annonces : « Classe » qui s'ouvre sur
ses onglets, la republication après trois semaines, « Écouter » avec une
voix de l'appareil. Puis les messages : partis sans « Annuler », gardés
trente jours sur les relais, et « Messages » pour toutes les classes du
formateur. Puis, le 22 décembre 2026, le justificatif : la photo refaite par
le téléphone, et la copie effacée dès qu'un responsable l'a reçu. Puis le
tuteur : le lien qui se lit sans compte, « Prévenir l'entreprise » une fois la
clôture passée, et une seule page pour plusieurs apprentis. Puis le document
signé : la case du PDF remplie d'après son nom, le sceau qui ne se voit pas, et
la notice avec son programme. Puis « Suivi » et les documents chez l'apprenant :
la relance une fois par jour, ce que voit la salle, et l'ordre de ce qu'on lui
demande. Puis le fichier d'une annonce, un seul par annonce, et le réglage du
chef qui réserve au centre les documents à signer. Puis, le 23 décembre 2026, la
feuille de présence : ce que montre « Présences », qui peut corriger une feuille
et jusqu'à quand, et l'appel en deux groupes. Puis les demandes et la
documentation : ce qui fait une réponse, « Redemander » sans « Annuler », les
fichiers acceptés, et ce que les responsables redonnent aux relais. Puis le suivi
de la recherche : quand on est « sans nouvelles », et l'ordre du tableau. Puis les
fenêtres côte à côte, et, le 24 décembre 2026, le retour du téléphone, les grilles de
l'ordinateur et le bureau du centre : quand une feuille manque, ce qui règle une
absence, et jusqu'où c'est complet. Puis, le 28 décembre 2026, la phrase de secours : ce
que la copie contient, quand elle part, et ce que les responsables en savent. Puis, le 29
décembre 2026, les appareils reliés : qui relie et qui retire, ce qui s'efface, et lequel
des deux répond pendant l'appel. Enfin l'écran de la salle : quand l'app montre le QR
d'elle-même, et quand elle montre les noms.

### Rejoindre une autre classe

Un apprenant qui a déjà une classe en rejoint une autre par le lien ou le
QR de la classe. Il ne peut pas taper son code : « Taper un code » n'est
que sur l'écran sans classe, comme dans la conception.

Recommandation : ajouter « Rejoindre une classe » en bas de « Mes
classes », qui mène à « Taper un code ». Le formateur montre le QR à la
salle, mais un apprenant au fond de la salle, ou absent ce jour-là, n'a que
le code.

### Refaire l'invitation

[contrat.md](contrat.md), partie « Le secret du fil », dit déjà : retirer un
membre change le secret du fil, et le code de la classe ne change que si le
chef refait l'invitation. [projet.md](projet.md), partie 5, dit encore
« Retirer un membre change le code de la classe », comme dans OpenContact.
Aucune maquette ne dessine « refaire l'invitation ».

Le code ne fait qu'ouvrir la porte : il permet de demander à entrer. Il sert
aussi d'identité à la classe : ses séances, son étiquette sur les relais et
ce que garde le téléphone en sont tirés. Le changer, c'est presque refaire la
classe.

Recommandation : suivre le contrat, et corriger projet.md. Retirer un membre
change le secret du fil, que les autres membres reçoivent par une lettre.
Refaire l'invitation ne sert que si une photo du QR circule et que des
inconnus demandent à entrer : « Laisser dehors » y répond déjà, et le
prototype ne refait pas le code.

### Les feuilles d'avant, chez un nouvel adjoint

Un responsable nommé en cours d'année ne reçoit que les feuilles closes depuis
son arrivée. Avant cette date, « Présences » est vide chez lui, et l'export du
mois aussi. Le centre invité en novembre n'a pas les feuilles d'octobre.

Recommandation : l'appareil du chef envoie au nouveau responsable les feuilles
des huit dernières semaines, avec leurs preuves, une par une. Les plus anciennes
restent chez le chef, qui les exporte. Le format ne change pas : ce sont les
lettres qui partent déjà à chaque clôture.

### Vérifier un document signé

Un document signé porte de quoi se vérifier sans Opn-Link : les textes signés
en pièces jointes, et un programme en Python. Celui qui contrôle n'a pas
toujours Python, et un lecteur de PDF lui dit seulement que le fichier n'a pas
changé.

Recommandation : une page « Vérifier un document » sur le site. On y dépose le
PDF, elle dit qui a signé, quand, et si tout va ensemble. Le fichier ne quitte
pas l'appareil. Elle n'est pas commencée.

### Quand une partie seulement de la classe a cours

L'appel attend toute la classe. Si une moitié a cours pendant que l'autre est
en entreprise, l'autre moitié est notée absente, et les tuteurs le lisent.

Deux groupes qui ont cours en même temps, chacun avec son formateur, ne posent
pas ce problème depuis le 23 décembre 2026 : une absence attend la feuille de
l'autre groupe.

Recommandation : au moment de lancer l'appel, une ligne « Toute la classe »,
avec « Choisir » pour cocher ceux qui ont cours. L'app propose les mêmes au
prochain appel de cette demi-journée de la semaine. La feuille porte déjà la
liste de ceux qu'elle attend, son format ne change pas. Un formateur qui n'a
jamais de groupe ne touche à rien.

### Un cours annoncé, et l'appel jamais lancé

« Complet jusqu'au » part des appels lancés. Un cours annoncé dont personne n'a
lancé l'appel ne laisse aucune trace au bureau : le centre lit que tout est complet,
et il n'y a pas de feuille.

Recommandation : garder les cours annoncés, et montrer au bureau celui dont l'appel
n'a pas été lancé ce jour-là, comme une feuille qui manque. Il aurait « Relancer », et
« Pas de cours ce jour-là » quand le cours a sauté. Le format ne change pas : le
prochain cours s'annonce déjà sur le fil de la classe.

### Le nombre de classes

L'app s'arrêtait à dix classes. La personne du centre décrite dans
[brief-conception.md](brief-conception.md) en suit douze. Depuis le 24 décembre 2026,
les classes d'un responsable sont dans la base du navigateur, qui a de la place, et
vingt classes d'une année s'ouvrent en 1,3 seconde sur un processeur ralenti quatre fois
([mesures.md](mesures.md)).

La limite est à vingt, à valider par le mainteneur. Elle sert surtout à ce qu'un appareil
ne grossisse pas sans fin : une classe fermée libère sa place.

### L'identité, après une place reprise

Quand le centre vérifie l'identité, un responsable regarde la pièce de chacun et vise le
QR de son téléphone. La vérification porte sur la clé. Quelqu'un qui reprend sa place
avec ses douze mots garde la même clé : il reste vérifié, sur un téléphone que personne
n'a vu.

Les responsables voient « a changé de téléphone le… » sous son nom. Ils ne peuvent pas
encore vérifier de nouveau quelqu'un qui l'est déjà.

Recommandation : ne rien redemander d'office, car la clé et la pièce n'ont pas changé.
Ajouter « Vérifier de nouveau » sous le nom de qui a changé de téléphone, pour le centre
qui a un doute. Le format le permet déjà : la vérification la plus récente compte.

### L'ordinateur d'une salle

Un formateur projette souvent depuis l'ordinateur du centre, qui n'est pas à lui. Le
relier lui donne toutes ses classes, ses messages et ses clés. Il peut l'effacer en
partant, et il peut l'oublier. Avant le 29 décembre 2026, l'écran de la salle était une
page où on tapait le code de la classe. Elle ne recevait rien d'autre que le QR et le
compte, mais rien ne prouvait que ça venait du formateur.

Recommandation : relier cet ordinateur « pour la salle seulement ». Le geste est le même,
le code puis le nombre, et le téléphone dit « Montrer seulement ». L'ordinateur reçoit ce
que la salle voit, jamais un nom ni une clé, et s'arrête à la fin de la journée. En
attendant, le téléphone montre le QR, et les six chiffres s'écrivent au tableau.

### Un téléphone perdu, sans avoir noté sa phrase

La phrase de secours est sur le téléphone seulement. Quelqu'un qui le perd sans l'avoir
notée peut avoir un ordinateur relié, avec ses clés et ses classes. Cet ordinateur ne peut
pas relier un téléphone neuf : seul celui qui tient la place le peut. Un apprenant est
donc accepté de nouveau, et un responsable invité de nouveau.

Recommandation : laisser l'ordinateur d'un responsable donner la place à un téléphone
neuf, avec une nouvelle phrase. Pas celui d'un apprenant : un ordinateur prêté servirait à
faire signer un camarade à sa place. Un responsable le connaît, et l'accepte de nouveau.

### Deux niveaux au plus, au téléphone

La règle dit deux niveaux au plus sous l'écran d'entrée ([regles.md](regles.md),
partie 2). `retour.mjs` les compte depuis le 24 décembre 2026, et la règle n'est pas
tenue partout. Ce qui est dû à l'apprenant s'ouvre en deux niveaux depuis la touche.
Depuis « Mes documents », il y en a trois : la liste, le document, puis « Signer ».
Chez un responsable, le plus long en a cinq : la classe, « Où en est chacun », un
apprenant, « Ses présences », son tuteur. « Retour » ferme toujours une fenêtre à la
fois.

Recommandation : garder deux niveaux pour ce qui est dû, en accepter trois chez
l'apprenant et quatre chez un responsable pour ce qu'on va chercher. À l'ordinateur
du centre, la page d'un apprenant porte déjà ses présences. Au téléphone, elles
peuvent y entrer aussi, et le chemin le plus long perd un niveau.

## La conception

Le 15 novembre 2026, le mainteneur a laissé le choix de la direction, et veut
un concept d'UX plutôt qu'une maquette finie, pour laisser sa part de
créativité à Fable 5. Retenu : « une chose à la fois, au bon moment ». Tout ce
que Fable 5 doit savoir pour concevoir l'app est dans
[brief-conception.md](brief-conception.md). Les trois directions explorées
avant ce choix y sont résumées, partie 10.

### La conception de Fable 5

Le concept, « la réponse d'abord », est accepté (15 novembre 2026). Il est
dans [conception.md](conception.md), avec la navigation. Les six
recommandations de sa partie 10 sont retenues (« Go », 16 novembre 2026).
Les maquettes de [../maquettes/](../maquettes/) sont validées (« Tout est
bon pour moi », 16 novembre 2026). Ce qui reste à essayer avant de coder
ces écrans est en partie 11 de [conception.md](conception.md).

Les écrans qui restaient sont dessinés et validés depuis : 71 écrans en
tout (16 novembre 2026).

### Le ton

Retenu le 16 novembre 2026 (« Ok super, go ») : l'app tutoie l'apprenant,
le formateur et le centre, et vouvoie le tuteur. Les maquettes validées
parlent déjà ainsi.

### Quel appareil signe la présence

Tranché le 16 novembre 2026, comme recommandé : un seul appareil signe la
présence, le téléphone qu'un responsable a accepté. Le détail est dans
[projet.md](projet.md), partie 5, et [architecture.md](architecture.md),
partie « La preuve d'une présence ou d'une signature ».

### Les règles d'Opn-Link

Tranché le 16 novembre 2026 : les règles de [regles.md](regles.md) sont
validées (« Tout est bon pour moi »). Elles remplacent `exigences.md` et les
six règles du `CLAUDE.md`.

## Ce qui ne se saura qu'à l'usage

Il n'y a ni bêta ni essai avec une classe avant la sortie (décision du
17 novembre 2026). Ces points se découvriront à la première vraie
utilisation. L'app a déjà ses chemins de secours : le code de six chiffres
quand la caméra ne marche pas, le QR quand il n'y a pas de réseau.

- Le Wi-Fi d'un vrai centre : ce qu'il bloque, et si deux appareils peuvent se
  parler en direct.
- Trente vrais téléphones dans une salle, derrière la box du centre.
- La caméra de vrais iPhone et de vieux Android, avec le site ajouté à
  l'écran d'accueil ou non.
- La vitesse de lecture d'un QR sur un vieux téléphone.

## À fixer au prototype

- Le nombre maximum de classes : vingt pour l'instant (« Le nombre de classes »,
  plus haut). Les relais ne limitent pas : ils acceptent de 20 à 200 abonnements par
  connexion, et un seul peut suivre plusieurs classes.
- Le plafond de poids du site de l'apprenant : 300 Ko compressés au premier
  chargement sont retenus. Mesuré le 29 décembre 2026 : 295 Ko, dont 171 pour
  le cœur et 73 pour les polices. S'il manque de la place, IBM Plex Mono réduite aux
  lettres du français en rendrait 24. Sa licence veut alors qu'elle change de nom dans
  les styles, ou l'accord d'IBM. Recommandation : ne pas y toucher tant que ça tient.
- Les largeurs où l'écran passe à deux puis à trois fenêtres : 600 et 901 px
  sont retenus, et gardés après essai le 23 décembre 2026.

## À faire

- Créer l'organisation GitHub `opn-link`. C'est gratuit, et c'est au
  mainteneur de le faire depuis son compte. Le nom avait l'air libre le
  15 novembre 2026. L'adresse exacte du site (`opn-link.github.io`, avec ou
  sans chemin) se réglera au premier déploiement.
- Vérifier que le nom est libre ailleurs : nom de domaine, INPI. Des noms
  proches comme « OpenLink » existent déjà.
- Faire valider la feuille de présence exportée par deux ou trois OPCO et un
  certificateur Qualiopi avant qu'un centre compte dessus pour être payé.
- Signaler aux auteurs d'underskrift le bug de la signature ECDSA, si le
  mainteneur le veut.
- Remesurer les relais de temps en temps avec `mesures/sonde-relais.mjs`.
- Quand on fera le lien avec OpenContact, écrire dans son `CLAUDE.md` et son
  `CONTRAT.md` les deux nouveautés : le résumé envoyé aux responsables, et
  l'amitié automatique entre apprenants d'une même classe.
