# Carnet

Les décisions dans l'ordre où elles ont été prises. Si ce carnet ne dit pas
la même chose que [projet.md](projet.md) ou
[architecture.md](architecture.md), ce sont eux qui ont raison.

Les premières entrées disent « école », « prof » et « élève ». Ces mots ont
été remplacés le 15 novembre 2026 par « centre », « formateur » et
« apprenant ».

## Du 12 au 15 novembre 2026 : l'idée

Repris du carnet d'une première discussion (dépôt `Opn...`, branche
`claude/sweet-hypatia-p4qlsl`, fichier `docs/projets/carnet-de-discussion.md`),
pour la partie qui concerne Opn-Link. Le projet s'appelait alors « projet 1,
l'espace de vie ».

- L'idée a évolué : une app d'émargement avec une boîte de documents à
  signer, puis un pont entre l'élève et sa formation, puis un espace commun
  au centre de formation, aux profs et aux élèves.
- Ce que veut le mainteneur :
  - une messagerie entre élèves, profs et école ;
  - le suivi de la recherche de stage ou d'alternance de chaque élève (pas
    d'emploi), en connectant OpenContact, ou par des questions régulières et
    des preuves si l'élève ne veut pas ;
  - les appels et les visios ;
  - une documentation comme sur Classroom : celle de la formation pour tous,
    celle du prof pour ses élèves, celle de l'école pour les profs ;
  - l'émargement et les documents signés, l'idée de départ.
- Ce qui a été établi :
  - c'est faisable sans serveur avec le moteur d'OpenContact ;
  - le lien avec OpenContact : l'élève scanne le QR de l'école dans
    OpenContact, choisit ce qu'il partage, et OpenContact envoie un résumé
    chiffré par sa boîte aux lettres. C'est une exception à la promesse
    d'OpenContact (« le suivi privé ne sort jamais ») : des chiffres
    seulement, jamais les notes, un aperçu avant l'envoi, révocable et
    facultatif ;
  - deux apps sur `mahi010110.github.io` partageraient le même stockage du
    navigateur, il faut une autre adresse ;
  - les limites : pas de notification quand l'app est fermée (l'appel
    quotidien fera ouvrir l'app), seuls les petits fichiers passent par les
    relais, les appels à deux peuvent échouer sans serveur relais, et une
    visio de classe en direct ne marche pas au-delà de 4 ou 5 personnes (on
    passera par un lien Jitsi) ;
  - l'ordre conseillé : messagerie et suivi de recherche, puis émargement et
    documents, puis documentation, puis appels ;
  - la phrase pour le présenter : « le Pronote des centres de formation,
    libre et sans serveur » ;
  - les noms proposés : Préau, Liaison, Relais, OpenPromo, Le Fil. À éviter :
    trop proche d'OpenClassrooms, des Cordées de la réussite ou de
    « campus ».
- La recherche sur l'émargement
  ([recherche/emargement/rapport.md](recherche/emargement/rapport.md)). Ce
  qui compte encore, le volet argent mis à part :
  - aucune règle n'oblige à passer par un serveur, sauf pour le DPC santé.
    L'Île-de-France et l'Auvergne-Rhône-Alpes imposent SoWeSign ;
  - seule la signature qualifiée est présumée fiable (Cour de cassation,
    5 mars 2026). D'où le contreseing du formateur, le QR qui change,
    l'export au modèle du financeur, l'archive de 5 à 10 ans et l'horodatage
    qualifié de l'empreinte ;
  - les applis élèves actuelles ont de mauvaises notes (Edusign autour de
    3,8 sur 5 sur Android, SoWeSign demande le Bluetooth et la
    localisation) ;
  - Qualiopi demande le suivi des absences et des relances, et pour
    l'alternance le lien avec l'entreprise. Aider à trouver un employeur fait
    partie des missions légales des CFA.
- Le but de tous les projets : s'amuser, faire des outils utiles et open
  source, se faire connaître. Pas gagner de l'argent. Pas de budget, pas de
  serveur à payer.
- La priorité à ce moment-là : le lab IA d'abord, parce que c'est le projet
  de l'examen de juillet 2027, et Opn-Link ensuite.

## 15 novembre 2026 : le démarrage

- La doc des deux projets était sur une branche du dépôt `Opn...`, qui est
  public. Celle d'Opn-Link est copiée ici, dans un dépôt privé, sur `main`.
- Le mainteneur choisit le nom opn-link. Il dit « le lien », et range le
  projet avec les autres (OpenContact, Opn…).
- Opn-Link démarre dans cette discussion. Le mainteneur : « avec toi on va
  commencer opn-link ».
- La messagerie reste dans la première version, même si le rapport sur
  l'émargement déconseillait un chat comme Discord. Le mainteneur : « il
  fallait quand même avoir la possibilité de discuter ». Plus tard dans la
  journée, il a écarté le fil où toute la classe discute (voir plus bas).
- Le mainteneur demande une app en Rust qui marche aussi sur le web, et de
  faire attention à la compatibilité et à l'évolutivité. La proposition
  d'architecture est dans [architecture.md](architecture.md).
- Tous les projets prennent le style d'OpenContact, à une seule source, pour
  qu'ils ne divergent pas.
- La méthode : poser la doc dans ce dépôt, trancher les questions ouvertes,
  faire les maquettes et les regarder, puis coder.
- Le mainteneur demande que la doc et le code ne ressemblent pas à ce
  qu'écrit une IA : pas de tournures bizarres, pas de commentaires partout.
  La règle est dans `CLAUDE.md`, partie « Comment on écrit ».

### Les premières décisions

- Création d'une classe : un prof ou l'école peut créer une classe. Celui qui
  la crée en est le chef.
- Public : d'abord les centres de formation et le post-bac. Les élèves y ont
  presque tous 15 ans ou plus, donc l'accord des parents n'est pas
  nécessaire.
- Le lien avec OpenContact arrive juste après la première version. La
  première version a le questionnaire.
- La première version sort sur le web et en app pour ordinateur. Les apps de
  store pour téléphone viendront plus tard.
- Le site est publié par une organisation GitHub, à une autre adresse
  qu'OpenContact. Son nom : `opn-link`.
- À l'écran, le nom s'écrit « Opn-Link ».
- L'interface est en HTML, CSS et TypeScript. Le mainteneur a laissé le
  choix (« je ne sais pas, à toi de voir »). Les raisons : le site en a
  besoin de toute façon, le style d'OpenContact est du CSS, et ces outils
  sont plus mûrs que les interfaces écrites en Rust (Dioxus, Leptos). Avec ou
  sans React : au prototype.
- La licence : MIT ou Apache-2.0, comme Rust et Tauri. Le mainteneur avait
  d'abord demandé « comme OpenContact ? », mais la licence d'OpenContact est
  propriétaire à source visible, donc pas libre. Il a choisi la licence
  libre, qui permet aussi de signer gratuitement l'app Windows.

### Les décisions suivantes

- Les mêmes exigences qu'OpenContact. Le mainteneur : « Je souhaite les
  mêmes exigences que OpenContact ! ». Elles étaient résumées dans
  `exigences.md`, remplacé le 16 novembre par [regles.md](regles.md).
- Si le chef s'en va, il passe la main à un autre responsable par un geste
  signé. Sa phrase de secours sauve sa clé si son téléphone est perdu.
- On peut être dans plusieurs classes dès la première version, avec une
  limite à fixer.
- Chacun apparaît avec son prénom et son nom.
- Les apprenants ne s'écrivent pas en privé entre eux dans Opn-Link. Le
  mainteneur ajoute une idée : les apprenants d'une classe qui connectent
  OpenContact deviennent amis dans OpenContact, automatiquement. Elle fait
  partie du lien avec OpenContact.
- Pas de « vu », comme dans OpenContact. Une demande est envoyée, puis faite.
- Une demande vise un apprenant, plusieurs, ou toute la classe. Le mainteneur
  trouvait les deux options proposées bien ; on garde celle qui couvre les
  deux.
- Le moins de données possible. Le mainteneur : « Le but c'est d'avoir le
  moins de données possible. Le plus important reste. Ce qui serait cool
  c'est de faire une app légère. »
- Pas de fil où toute la classe discute. Le mainteneur : « faire un groupe où
  toute la classe peut discuter, je pense pas que ce soit une bonne idée ».
  Avis de Claude, du même côté : les apprenants ont déjà leurs groupes, un fil
  ouvert demanderait de la modération alors que le signalement vient plus
  tard, et il garderait beaucoup de données. La classe devient un fil
  d'annonces où seuls les responsables écrivent, et un apprenant répond à une
  annonce en privé, à son auteur. Le mainteneur avait d'abord trouvé les
  trois formes proposées pour les annonces intéressantes.
- Les messages privés restent tant que la classe existe.
- Une annonce reste jusqu'à ce qu'un responsable la retire.
- Signaler un message : plus tard.
- On retrouve ses classes sur plusieurs appareils dès la première version.
- Les mots à l'écran : formateur, apprenant, centre.

### L'UX, et ce qui était à la base

- Le mainteneur veut des exigences d'UX et de design comme dans
  OpenContact, « afin de rendre l'app intuitive, simple, et efficace sans
  trop en faire ». Elles font partie de la maquette. Elles sont dans
  [ux.md](ux.md).
- Il veut aussi que tout ce qui était à la base soit fait : « la signature
  des docs et l'envoi, la présence etc. ». La première version contient donc
  aussi la présence, les documents à signer, l'envoi de documents et la
  documentation partagée. Il ne reste en version 2 que les appels et les
  visios.
- Il demande de regarder comment font les concurrents. La recherche sur
  Edusign, SoWeSign, Google Classroom, Pronote, Yousign et WhatsApp est
  résumée dans [ux.md](ux.md), partie « Ce que font les autres ».
- La présence se signe d'un geste, avec la clé de l'appareil. Les documents
  se signent d'un geste et d'un dessin au doigt.
- À la fin de la formation, le chef ferme la classe. Tout s'efface chez les
  apprenants et les formateurs, et le centre garde ce que la loi lui demande
  (les feuilles de présence et les documents signés, de 5 à 10 ans).

### Les zones d'ombre, éclaircies avant les maquettes

Le mainteneur : « Je préfère qu'on sache tout dès maintenant ! On fait la
maquette quand toutes les zones d'ombre sont élucidées. » Claude a relu toute
la doc et la recherche, et a posé une vingtaine de questions.

- Les rôles : le mainteneur voulait « les deux » (responsables à égalité, et
  selon la fonction). Par défaut, tous les responsables peuvent tout faire.
  Le chef peut réserver au centre les documents à signer et les archives,
  par un réglage.
- La vérification d'identité : « Si l'école le demande, sinon non. C'est un
  paramètre comme beaucoup d'autres choses. » C'est un réglage, éteint par
  défaut. Allumé, le formateur vérifie une fois chaque apprenant, en face à
  face.
- La règle des réglages : un réglage existe seulement quand les centres font
  vraiment différemment. Il a une valeur par défaut, et seul le chef le voit.
  Le suivi de recherche est aussi un réglage, éteint par défaut.
- Une signature de présence qui arrive après la clôture ne compte pas. Un
  apprenant sans réseau montre au formateur un QR qui contient sa signature,
  avant la clôture.
- La date d'une feuille est prouvée par un registre public gratuit
  (OpenTimestamps), qui ne reçoit que son empreinte.
- Les justificatifs médicaux : la recherche conseillait de ne pas les faire
  passer par les relais. Le mainteneur : « le passer quand même ». Avec des
  protections : chiffré pour les seuls responsables, 7 jours au plus sur les
  relais, l'apprenant prévenu avant l'envoi, effacé de son téléphone une fois
  reçu.
- L'export de présence est une feuille commune, avec tout ce que demandent
  les OPCO et France Travail. Les modèles propres à un financeur viendront à
  la demande.
- La présence se fait en salle. Les cours à distance viendront plus tard.
- Les horaires des demi-journées sont réglés une fois par classe.
- Un retard ou un départ : la feuille montre l'heure de chaque signature, et
  le formateur peut noter un retard ou un départ avant de clore.
- Les documents à signer sont ceux du centre. Opn-Link ne fabrique aucun
  document.
- La signature d'un document : « les deux ». Une page de signature s'ajoute
  toujours à la fin, et le dessin se pose aussi dans la case du PDF quand il
  y en a une.
- La documentation : « les deux ». Chaque classe a sa documentation, et la
  documentation du centre pour ses formateurs vit dans une classe pour son
  équipe.
- Le questionnaire de suivi est prêt à l'emploi et modifiable, chaque
  semaine par défaut.
- Quand une classe est fermée, chacun a 30 jours pour télécharger ses
  propres documents. Une classe sans activité pendant 6 mois se ferme toute
  seule.
- Les gros fichiers passent par des serveurs publics gratuits (Blossom),
  mesurés comme les relais. À défaut, un lien.
- Les clés : le mainteneur a laissé le choix (« les meilleurs »). P-256 comme
  OpenContact, pour la compatibilité, pour les lecteurs de PDF signés, pour
  les futurs portefeuilles d'identité européens, et parce que le navigateur
  sait protéger ces clés. Les raisons sont dans
  [architecture.md](architecture.md), partie « Les clés ».
- Prévenir l'employeur d'un apprenti dès la première version, de deux
  façons : un mail déjà écrit à son tuteur, et le tuteur qui suit son
  apprenti dans l'app, où il ne voit que ses présences et ses absences. Le
  mot à l'écran est « tuteur ».
- Les petits choix par défaut, acceptés en bloc : on peut corriger son nom ;
  une annonce peut être modifiée et joindre un document ou un lien ; un
  apprenant écrit à n'importe quel responsable, et les responsables entre
  eux ; une demande se répond par un texte, un fichier ou « C'est fait », et
  peut avoir une date limite ; le centre contresigne un document s'il le
  veut, et l'entreprise signe en dehors ; qui ne peut pas dessiner tape son
  nom ; une classe donne son nom et celui du centre ; le suivi s'exporte en
  tableur ; l'app est en français, prête à être traduite ; les relais en
  Europe passent d'abord ; pas de lien direct avec EDOF, Kairos ou Chorus
  Pro ; le style vient du dépôt d'OpenContact par un script.

### Les mesures, avant les maquettes

Le mainteneur : « Mesure d'abord, je veux tout savoir avant les maquettes. »
Un environnement « OpenContact et Opn-Link » a été créé pour ouvrir seulement
les adresses à mesurer. Les sondes sont dans `mesures/`, les résultats dans
[mesures.md](mesures.md).

- Les relais par défaut : nostr.sathoarder.com (France) et nos.lol
  (Allemagne), puis nostr-relay.corb.net (États-Unis) et
  nostr-01.yakihonne.com (Singapour) en secours. Choisi par le mainteneur,
  sur les mesures.
- Les gros fichiers : les serveurs Blossom gratuits refusent tous un fichier
  chiffré. Le mainteneur a demandé s'il existait autre chose, puis a laissé le
  choix. Choisi : jusqu'à 1 Mo par les relais en morceaux (mesuré), en direct
  quand les deux appareils sont connectés, au-delà un lien. Les hébergeurs
  gratuits sans compte (0x0.st, catbox) sont écartés : ils sont tenus par des
  particuliers.
- L'iPhone : la caméra d'un site ajouté à l'écran d'accueil a des bugs
  connus, et sans cet ajout Safari efface les données après 7 jours sans
  visite. Le mainteneur a laissé le choix (« honnêtement je sais pas »).
  Choisi : proposer l'ajout à l'écran d'accueil, et un code de 6 chiffres
  sous le QR comme secours.
- Nostr est écrit à la main avec k256, parce que rust-nostr ajoute 1,2 Mo au
  site (mesuré). C'est un choix technique, dans la ligne de « les meilleurs ».
- OpenTimestamps : le navigateur dépose l'empreinte, l'app pour ordinateur
  complète la preuve. La première preuve d'essai était complète en moins de
  1 h 10. Corrigé le 23 décembre 2026 : un navigateur la complète aussi, la
  sonde s'était trompée ([mesures.md](mesures.md)).
- Le sceau PAdES marche avec underskrift et notre propre signataire. La
  version 0.1.4 d'underskrift signe mal en ECDSA (vérifié avec pyHanko et
  OpenSSL).

### Le design, après les premières maquettes

Le 15 novembre 2026, six écrans de la présence ont été dessinés avec
l'interface d'OpenContact, sur la branche de travail. Le mainteneur les a
refusés.

- OpenContact est en pleine refonte : son interface d'aujourd'hui ne vaut
  plus.
- « Chaque concept a son design et sa navigation et son ux/ui. Donc veille à
  être original et à penser au bien des users, rendre simple et efficace
  l'appli, sans oublier les différents types d'interfaces car tout le monde
  n'a pas la même. Renseigne-toi. »
- Puis : « Juste que opn link utilise le même matériel design 98
  utilitaire. »
- Décidé : Opn-Link garde le matériel de design « Utilitaire 98 » (les
  jetons, les polices, les icônes et les règles du kit `design/`
  d'OpenContact). Ses écrans, sa navigation et son UX sont pensés pour lui,
  sans rien reprendre de l'interface d'OpenContact.
- Le mainteneur veut choisir la direction sur images : l'écran de la
  présence sera dessiné dans les trois directions, au téléphone et sur
  l'écran de la salle.
- Décidé : une interface par personne et par écran (l'apprenant, le
  formateur et l'écran de la salle, le centre, le tuteur).
- Décidé : d'OpenContact, on ne garde que le matériel de design
  (« Non, seulement le matériel »). Les règles sur les données,
  l'accessibilité, les tests et la façon de livrer sont à repenser pour
  Opn-Link.
- La recherche sur les usagers et leurs écrans est dans
  [recherche/usagers-et-ecrans.md](recherche/usagers-et-ecrans.md).
- Devant les trois directions dessinées : « Je sais pas du tout. Mais toutes
  sont bien, à toi de décider. » Puis : « Ce que je veux, c'est plus un
  concept UX qu'une maquette déjà existante. J'aimerais être surpris par des
  démarches audacieuses et une manière de faire intelligente et
  perspicace. » Il veut laisser sa part de créativité à Fable 5, et lui
  préparer tout le travail en amont.
- Décidé par Claude, le choix lui étant laissé : le concept directeur « une
  chose à la fois, au bon moment », qui réunit les trois directions.
- Le brief de conception pour Fable 5 est dans
  [brief-conception.md](brief-conception.md). Les explorations restent sur la
  branche de travail, comme essais.

### La conception de Fable 5

- Fable 5 propose d'élargir le concept directeur : « la réponse d'abord ».
  Chaque interface s'ouvre sur la réponse à la question de sa personne. Le
  détail, la navigation et les pistes écartées sont dans
  [conception.md](conception.md).
- Le mainteneur : « Ok pour le concept. » Les autres questions de
  [conception.md](conception.md), partie 10, restent ouvertes.
- Il donne son feu vert pour copier le matériel, dessiner et faire les
  captures sur la branche de travail : « Rien sur main sans mon accord. »
- Les maquettes des moments clés sont faites les 15 et 16 novembre, dans
  `maquettes/`, sur la branche `claude/design-navigation-concept-4c4fzs`.
  Elles attendent l'avis du mainteneur.

## 16 novembre 2026 : les maquettes

- Devant les premières maquettes et les six recommandations de
  [conception.md](conception.md), partie 10, le mainteneur : « Go. »
- Retenu : les noms sur le téléphone du formateur et le QR sur l'ordinateur ;
  les jours au centre appris des appels, avec « Prochain cours » à la
  clôture ; le soir, tout arrive à l'ouverture suivante ; « Ensemble » sur
  l'écran de la salle ; « Écouter » sur les annonces ; les entrées de
  l'apprenant en haut de l'écran.
- Les écrans qui restaient sont dessinés : 52 écrans en tout, dans
  `maquettes/`, sur la branche `claude/design-navigation-concept-4c4fzs`.
  Rien n'est sur `main`.
- En dessinant : l'app ne connaît pas le genre de la personne, donc aucun mot
  ne s'accorde avec elle (« Présence signée », « une absence »,
  « formateur »).
- Devant les 52 écrans, le mainteneur : « Tout est bon pour moi. » Les
  maquettes sont validées. Les choix retenus sont reportés dans
  [projet.md](projet.md), partie 5.

## 16 novembre 2026 : les règles

- Fable 5 propose les règles d'Opn-Link dans [regles.md](regles.md), chacune
  avec la façon de la vérifier. Le mainteneur : « Tout est bon pour moi. »
- Décidé : elles remplacent `exigences.md`, retiré du dépôt, et les six
  règles du `CLAUDE.md`. Les règles à ne jamais casser passent de six à dix.
  S'y ajoutent : chacun ne reçoit que ce qui est pour lui, rien ne dit à
  l'autre quand on a ouvert quelque chose, la salle ne voit jamais un nom,
  une feuille close ne change plus, chaque donnée a une durée de vie.
- « Un écran sert à une seule chose » quitte les règles à ne jamais casser.
  Elle devient une règle de l'interface, dans les mots du concept : une
  fenêtre sert à une seule chose.
- Décidé : aucun message qui passe et disparaît. La ligne de faits remplace
  le toast d'OpenContact.
- Retenu, à confirmer au prototype : 300 Ko compressés au plus pour le site
  de l'apprenant, et les largeurs de 600 et 901 px pour passer à deux puis à
  trois fenêtres.
- En reportant les règles, sept lignes des anciennes règles ont été reprises
  parce que la proposition les avait oubliées. La liste est dans
  [regles.md](regles.md), partie 8.

## 16 novembre 2026 : la suite des maquettes

- Devant ce qui restait ouvert, le ton et les écrans pas encore dessinés,
  le mainteneur : « Ok super, go. »
- Retenu : l'app tutoie l'apprenant, le formateur et le centre, et vouvoie
  le tuteur. C'était la recommandation, et les maquettes validées parlent
  déjà ainsi.
- Fable 5 dessine les écrans qui restaient : 19 de plus, soit 71, dans
  `maquettes/`, sur la branche `claude/design-navigation-concept-4c4fzs`.
  Relier un appareil, la phrase de secours, les messages et les supports du
  formateur, nommer un adjoint, passer la main, les états d'attente et
  d'erreur, la tablette.
- Ce que ce dessin a changé est dans [conception.md](conception.md),
  partie 11.
- Une question s'ouvre : quel appareil signe la présence, quand un apprenant
  en a relié plusieurs. Elle est dans
  [questions-ouvertes.md](questions-ouvertes.md), avec une recommandation.
- Dans un écran validé, « invité le 9 sept. » s'accordait avec le tuteur.
  Corrigé en « lien envoyé le 9 sept. » : aucun mot ne s'accorde avec la
  personne.
- Devant ces 19 écrans et la question de l'appareil qui signe, le
  mainteneur : « Totalement d'accord avec toi sur tout, tout est bon. » Les
  71 écrans sont validés.
- Décidé : un seul appareil signe la présence, le téléphone qu'un
  responsable a accepté. Un appareil relié lit, écrit et signe les
  documents, mais pas la présence. Reprendre sa place avec la phrase de
  secours retire l'ancien téléphone. Le code pour relier un appareil vaut
  cinq minutes. Reporté dans [projet.md](projet.md), partie 5, et dans
  [architecture.md](architecture.md).
- La règle des captures, dans [regles.md](regles.md), partie 4, compte
  maintenant la tablette, debout et couchée.

## 16 novembre 2026 : la suite

- Fable 5 propose la prochaine étape : le prototype de l'appel, de bout en
  bout. Le plan est dans [prototype.md](prototype.md). Il attend le feu vert
  du mainteneur.
- Le mainteneur passe à une nouvelle discussion. Le `CLAUDE.md` dit
  maintenant où on en est, pour qu'elle reprenne à partir de là.
- Le mainteneur, avant de changer de discussion : « En attendant tu peux
  commencer toi même. » Le prototype commence, sur la branche de travail.
- Fable 5 écrit le cœur de l'appel dans `coeur/`, avec 35 tests qui
  tournent en Rust et, compilés en WebAssembly, dans Chromium. Le contrat
  des formats est dans [contrat.md](contrat.md), en brouillon. Les fichiers
  de licence sont ajoutés.
- Le cœur a demandé des choix que la doc ne fixait pas : le QR qui change
  toutes les dix secondes, le code tapé bon une minute, le secret révélé à
  la clôture. Ils attendent l'avis du mainteneur
  ([questions-ouvertes.md](questions-ouvertes.md)).
- Le site du prototype est dans `site/` : l'écran de la salle, le
  téléphone de l'apprenant et celui du formateur, en TypeScript, sans
  React. L'appel s'y joue de bout en bout, par Playwright, avec six
  appareils et un relais local. Le premier chargement fait 230 Ko
  compressés, polices comprises.
- Les captures ont montré deux défauts, corrigés : les lignes de la liste
  du formateur dessinées comme des boutons, et « Après-midi » affiché à
  9 h.
- Le mainteneur continue dans une autre discussion. Le prototype est mis sur
  `main` avec son accord, et [prototype.md](prototype.md) dit comment le
  reprendre dans un conteneur neuf.

## 17 novembre 2026 : la première version, sans bêta

- Fable 5 propose de rendre le prototype utilisable par une vraie classe,
  pour l'essayer avec un formateur volontaire. Le mainteneur : « Non non je
  veux pas de bêta ou je sais pas quoi ou de teste. »
- Décidé : ni bêta, ni essai avec une classe ou des usagers avant la sortie.
  On construit directement la première version complète, dans l'ordre de
  [prototype.md](prototype.md), partie « La suite ».
- Les tests automatiques restent : ils vérifient le code, sans personne
  ([regles.md](regles.md), partie 4).
- Ce qui ne se mesure que sur place se découvrira à la première vraie
  utilisation. Les règles qui demandaient un essai sur place, et le test
  des cinq secondes, sont remplacées par des vérifications sur les captures
  et par les chemins de secours.
- Le mainteneur : « Continue pour l'instant et oublie pas de faire en sorte
  que ce soit à jour. » Le travail continue sur la branche, et la doc suit
  chaque morceau.
- Rejoindre une classe est fait en partie : créer, inviter, rejoindre par le
  lien ou par le code, accepter, les membres. Le scénario de la classe se
  joue de bout en bout à huit appareils, l'appel compris. Le détail est dans
  [prototype.md](prototype.md).
- Choisi par Fable 5, à valider : le code de la classe n'ouvre que sa porte,
  et le fil a son propre secret, remis à l'apprenant accepté. C'est le choix
  d'OpenContact pour ses groupes « sur demande ». Les autres choix sont dans
  [prototype.md](prototype.md), partie « Les choix du prototype, à
  valider ».
- Le site devient installable et marche sans réseau une fois ouvert : un
  service worker, un manifeste et une icône tirée du matériel. Après la
  première présence signée, l'app propose une fois de la garder sur l'écran
  d'accueil, comme le dit la conception. L'icône est un choix de Fable 5, à
  valider.
- L'appel complet passe avant la fin de « Rejoindre une classe » : sans les
  relais publics, rien ne marchait hors des tests. Les relais sont faits :
  l'app passe par nostr.sathoarder.com et nos.lol, et par les deux relais de
  secours tant que moins de deux principaux répondent. Un relais qui refuse
  est écarté dix minutes. Ce qu'aucun relais n'a accepté se garde sur
  l'appareil et repart au retour du réseau. Ce sens donné à « en secours »
  est un choix de Fable 5, à valider ([prototype.md](prototype.md), partie
  « Les choix du prototype, à valider »).
- L'appel s'annonce sur le fil de la classe : le formateur dit qu'il est
  ouvert, puis clos, dans une annonce signée. Le téléphone de l'apprenant
  ne montre la touche « Signer ma présence » que quand l'appel est ouvert,
  ou quand il n'a pas de réseau et ne peut pas le savoir. Les mots « Pas
  d'appel ouvert » et « Une absence » sont des choix de Fable 5, à valider
  ([prototype.md](prototype.md), partie « Les choix du prototype, à
  valider »).
- L'apprenant signe en visant le QR de la salle avec la caméra. Pour lire
  les QR, le prototype prend quircs au lieu de rqrr : rqrr ajoutait 85 Ko et
  faisait passer le premier chargement au-dessus du plafond de 300 Ko
  (mesuré). C'est un choix de Fable 5, à valider.

## 23 novembre 2026 : la fin de l'appel complet

- Le mainteneur : « J'aimerais que tu continues le projet. » Le travail
  reprend dans l'ordre de [prototype.md](prototype.md), partie « La suite » :
  la fin de l'appel complet.
- Le scénario de la classe échouait depuis le 18 novembre : il vit le
  17 novembre, mais le relais local lisait la vraie date, et l'annonce de
  l'appel, qui dure un jour, lui semblait expirée. Corrigé dans le relais
  des tests.
- Le formateur lit le QR d'un apprenant sans réseau avec la caméra de son
  téléphone.
- L'écran du jour de l'apprenant montre sa semaine en dix cases, et répond
  « En règle » quand rien n'est dû. À la clôture, l'app propose le prochain
  cours, que le formateur peut changer, et l'annonce à la classe. Les jours
  sans cours s'apprennent ainsi, comme le prévoit la conception.
- Choisis en codant, à valider : le prochain cours comme annonce à part sur
  le fil, la façon de le proposer (reprendre l'écart de la dernière fois),
  « En règle » une fois l'appel clos, « Centre fermé » le week-end, et les
  durées de vie sur le téléphone. Le détail est dans
  [prototype.md](prototype.md), partie « Les choix du prototype, à
  valider ».
- L'app redemande l'écran d'accueil une seule fois, quand le prochain cours
  est à plus de sept jours, comme le prévoit la conception. Choisi en
  codant, à valider : la demande vaut dès que le cours est loin, pas
  seulement à la dernière demi-journée avant.
- En relisant les règles : changer le prochain cours envoie à toute la
  classe et remplace le précédent. Il attend maintenant trente secondes,
  avec « Annuler », comme le demande la règle 6.
- Le mainteneur, après le compte rendu : « Ok go, continue. » Pris comme un
  oui à la recommandation pour l'adjoint : on étend la porte d'Opn-Link
  plutôt que de reprendre les adjoints d'OpenContact. Reporté dans
  [architecture.md](architecture.md), partie « Les responsables ».
- Nommer un adjoint et passer la main sont faits. Choisis en codant, à
  valider : l'invitation porte un jeton valable sept jours, et la fusion de
  l'état partagé entre responsables ne retire jamais rien.
- Les réglages du chef sont faits avec les horaires. Choisi en codant, à
  valider : « Réglages » ne montre que ce qui marche déjà, et s'ouvre depuis
  « Membres » en attendant l'écran « Classe ».
- Corriger son nom est fait chez l'apprenant, depuis « Moi ». Choisi en
  codant, à valider : la fenêtre « Nom », qui n'était pas dessinée, et le
  thème dans « Moi », gardé sur l'appareil.

## 24 novembre 2026 : plusieurs classes

- Le mainteneur : « Comme tu veux, mais je veux du travail propre et soigné.
  Donc let's go. » Le travail suit l'ordre de [prototype.md](prototype.md) :
  la fin de « Rejoindre une classe », avec plusieurs classes et « Mes
  cours ».
- Un téléphone suit plusieurs classes, comme décidé le 15 novembre 2026.
  L'app s'ouvre sur la classe du moment, « Mes cours » range les classes du
  formateur par l'heure du prochain cours, et l'apprenant change de classe
  depuis la barre. Choisis en codant, à valider : la façon de choisir la
  classe du moment, le nom de la classe dans la barre de l'apprenant, et
  « Mes cours » au téléphone, que la maquette ne dessine qu'à l'ordinateur
  ([prototype.md](prototype.md), partie « Les choix du prototype, à
  valider »).
- La limite, qui restait à fixer au prototype : dix classes par téléphone,
  à valider ([questions-ouvertes.md](questions-ouvertes.md)).
- Tirer les secrets d'une classe de son code prend 140 ms dans Chromium
  (mesuré) : avec dix classes, l'app attendrait 1,4 s à chaque ouverture.
  L'appareil garde maintenant ces secrets avec la classe, dans un format du
  contrat ([contrat.md](contrat.md), partie « Les secrets gardés »).
- Corrigé en passant : rouvrir le lien de sa classe effaçait l'acceptation
  de l'apprenant.
- Une question ouverte, avec une recommandation : rejoindre une autre classe
  en tapant son code ([questions-ouvertes.md](questions-ouvertes.md)).
- Le mainteneur, sur GitHub Pages : « bref continue on verra plus tard ».
  Noté dans [questions-ouvertes.md](questions-ouvertes.md), partie « À
  faire », avec une recommandation.
- Corriger son nom est fait chez un responsable. Choisi en codant, à
  valider : le responsable signe lui-même sa correction, qui voyage avec la
  porte, et le nom se corrige classe par classe
  ([prototype.md](prototype.md), partie « Les choix du prototype, à
  valider »).
- « Refaire l'invitation » donnerait un nouveau code à la classe, d'après le
  contrat. Aucune maquette ne la dessine, et le code sert d'identité à la
  classe : une question ouverte, avec une recommandation
  ([questions-ouvertes.md](questions-ouvertes.md)).
- Le mainteneur : « continue enchaine ». Le travail passe à l'étape 3 de
  [prototype.md](prototype.md) : les annonces de la classe, puis les
  messages privés.
- Les annonces de la classe sont faites. L'auteur modifie la sienne, et
  n'importe quel responsable en retire une ([contrat.md](contrat.md),
  partie « L'annonce à la classe »). Écrite en dehors des heures de la
  classe, elle arrive à l'ouverture suivante, comme le prévoit la
  conception.
- « Écouter » ne prend qu'une voix française de l'appareil : une voix en
  ligne enverrait le texte de l'annonce sur Internet, contre la règle 1.
- Un apprenant qui arrive en cours d'année reçoit les annonces en vigueur :
  chaque responsable republie celles qui ont plus de trois semaines.
  C'était à régler au prototype ([architecture.md](architecture.md)).
  Choisi en codant, à valider, avec « Classe » qui s'ouvre sur ses onglets
  Fil et Membres, « Modifier » et « Retirer » sous chaque annonce, et la
  dernière annonce de la semaine sous « À lire »
  ([prototype.md](prototype.md), partie « Les choix du prototype, à
  valider »).
- La lettre qui tient l'ordinateur de la salle au courant ne porte plus que
  ce que la salle utilise : avec les annonces, elle aurait pu dépasser les
  60 Ko qu'un relais accepte ([mesures.md](mesures.md)).
- Les messages privés sont faits. L'apprenant écrit aux responsables de sa
  classe, un responsable à un apprenant ou à un autre responsable. Le
  message est signé et part scellé dans la boîte de celui à qui il est
  écrit ([contrat.md](contrat.md), partie « Le message privé »). Écrit en
  dehors des heures de la classe, il arrive à l'ouverture suivante.
- Les relais gardent un message trente jours, au lieu de sept pour les
  autres lettres : un apprenant en entreprise trois semaines le reçoit
  encore. Choisi en codant, à valider, avec le message qui part sans
  « Annuler » et « Messages » qui couvre toutes les classes du formateur
  ([prototype.md](prototype.md), partie « Les choix du prototype, à
  valider »).
- Corrigé en passant : une annonce de plus de 8 Ko restait bloquée sur
  « part à la classe », le cœur refusant de la signer. L'écran le dit
  maintenant sous le champ.
- Le premier chargement de l'apprenant passe à 297 Ko compressés, pour un
  plafond de 300. Une question ouverte, avec une recommandation : séparer ce
  que charge l'apprenant de ce que chargent les responsables, avant l'étape
  5 ([questions-ouvertes.md](questions-ouvertes.md)).

## 25 novembre 2026 : les absences

- Le mainteneur : « Vas-y continue, mais dis-moi aussi à combien de
  pourcentage le projet est terminé. » Réponse : la conception est finie, et
  la première version complète l'est à 35 % environ, compté au travail que
  demande chaque étape. Le travail passe à l'étape 4 de
  [prototype.md](prototype.md), découpée en quatre morceaux.
- Chaque responsable garde les feuilles closes de la classe, envoyées par
  celui qui a tenu l'appel quand la clôture ne s'annule plus. Il ne garde que
  ce qu'elles disent, huit semaines : le journal entier viendra avec l'export
  de l'étape 5. Choisi en codant, à valider ([prototype.md](prototype.md),
  partie « Les choix du prototype, à valider »).
- Les écrans des responsables se chargent à part : sans ça, le premier
  chargement de l'apprenant passait à 300 Ko. C'est la moitié de la
  recommandation de [questions-ouvertes.md](questions-ouvertes.md), partie
  « Le poids du site de l'apprenant » ; l'autre moitié, le cœur, attend le
  mainteneur.
- Justifier une absence est fait, sans le justificatif, qui viendra avec le
  fichier en morceaux. L'apprenant choisit le motif ; il part aux seuls
  responsables, signé ([contrat.md](contrat.md), partie « La justification
  d'une absence »). Choisis en codant, à valider : l'annonce de l'appel
  gardée trente jours sur les relais, et la touche « Justifier une absence »
  sur l'écran du jour ([prototype.md](prototype.md), partie « Les choix du
  prototype, à valider »).

## 30 novembre 2026 : sur `main`

- Le mainteneur : « tu peux pousser tout sur main et faire le readme ». La
  branche `claude/quirky-fermat-tgb4d4` arrive sur `main`, avec un README
  qui présente le projet, ses choix techniques et ses tests, et deux
  captures faites avec des données inventées (`docs/images/`).

## 21 décembre 2026 : le site en ligne

- Le dépôt est public. Le mainteneur : « oui mets le site en ligne sur
  GitHub Pages ». Le workflow `.github/workflows/site.yml` construit le site
  et le publie à chaque arrivée sur `main`, après les tests du cœur et la
  vérification des types. Le site vit à
  https://mahi010110.github.io/Opn-Link/, depuis le compte du mainteneur :
  l'organisation `opn-link`, décidée le 15 novembre 2026, n'existe pas
  encore, et le site la rejoindra quand elle sera créée.
- Le site construit depuis zéro, comme sur GitHub, puis servi sous
  `/opn-link/` : rien ne manque, et le service worker s'installe sous ce
  chemin.
- La première construction sur GitHub échoue : OpenContact, d'où vient le
  matériel de design, ne s'y lit plus, il est privé. Le mainteneur choisit de
  garder dans ce dépôt ce que sort le script, `maquettes/kit/` : les jetons,
  les polices avec leurs licences, et les icônes. Le site en ligne les sert
  de toute façon. Le script reste le seul à l'écrire, quand la version
  d'OpenContact change.

## 22 décembre 2026 : le site répond

- Le mainteneur active GitHub Pages, et la publication passe. GitHub reprend
  le nom du dépôt avec ses majuscules : l'adresse est
  https://mahi010110.github.io/Opn-Link/, et la même en minuscules répond
  404. Elle est corrigée dans le README, dans `CLAUDE.md` et ci-dessus.
- L'essai du README, joué sur le site en ligne avec les relais publics :
  la classe se crée, Léa entre avec le code, la salle montre le QR, Léa
  signe avec les six chiffres et le formateur compte 1 sur 1. Aucun fichier
  ne manque.

## 22 décembre 2026 : le justificatif

- Le mainteneur : « Oui vas-y, commence par le justificatif en pièce
  jointe », puis « en route pour terminer cette app ! ». Les étapes qui
  restent se codent à la suite, dans l'ordre de
  [prototype.md](prototype.md), sur la branche. `main` attend toujours son
  accord, captures à l'appui.
- L'apprenant joint une photo ou un PDF à une absence, et les responsables
  l'ouvrent depuis « Ses présences ». Le fichier passe par les relais en
  morceaux chiffrés ([contrat.md](contrat.md), partie « Le fichier en
  morceaux »). La justification passe en version 2, et l'app lit toujours la
  première.
- Choisis en codant, à valider : la photo toujours refaite par le téléphone,
  un seul responsable qui suffit pour effacer la copie, et ce que montre
  « Ses présences » ([prototype.md](prototype.md), partie « Les choix du
  prototype, à valider »).
- Le site s'allège de 13 Ko, sans rien changer à l'écran. Avec le
  justificatif, le premier chargement de l'apprenant pèse 287 Ko.

## 22 décembre 2026 : le tuteur

- La suite de l'étape 4, dans l'ordre de [prototype.md](prototype.md). Un
  responsable invite le tuteur d'un apprenant par un mail, « Prévenir
  l'entreprise » en prépare un autre après la clôture, et le lien ouvre une
  page qui dit d'abord s'il y a eu une absence. L'apprenant sait qu'un tuteur
  le suit, et un responsable arrête le partage quand il veut.
- Le tuteur lit par un lien, sans boîte aux lettres
  ([contrat.md](contrat.md), partie « Ce que lit un tuteur »). Choisi en
  codant, à valider, avec « Prévenir l'entreprise » qui attend la fin des
  trente secondes, « Copier le mail », et une seule page pour un tuteur qui
  suit plusieurs apprentis ([prototype.md](prototype.md), partie « Les choix
  du prototype, à valider »).
- Un scénario qui rouvre les téléphones montre quatre défauts qui étaient déjà
  en ligne : des lettres en double entre responsables, un refus envoyé à un
  apprenant déjà compté, une demande d'entrée cachée après la clôture, et ce
  qui se perdait quand une lettre arrivait avant celle qui présente son
  auteur. Une admission inventée passait aussi. Les cinq sont corrigés, et
  l'app remet le focus à sa place à chaque écran.
- Le premier chargement de l'apprenant pèse 292 Ko.
- L'étape 5 commence par le poids du site, comme recommandé le 24 novembre
  2026. Le cœur se compile en deux versions : un apprenant charge la sienne, 26
  Ko de moins, et son premier chargement pèse 266 Ko. La question sort de
  [questions-ouvertes.md](questions-ouvertes.md).
- Chaque appareil garde hors ligne les écrans qu'il emploie, dès la première
  visite. Un cinquième scénario coupe le réseau et publie une nouvelle version.
  Il a montré qu'une mise à jour, dans les dix minutes après une visite,
  pouvait casser le site en ligne : corrigé.

## 22 décembre 2026 : les documents à signer, le cœur et le PDF

- Le cœur écrit et relit le document envoyé, sa signature, le reçu et le
  contreseing d'un responsable ([contrat.md](contrat.md)).
- Le PDF signé garde les octets du PDF du centre, et tout s'ajoute à la suite :
  la page de signature, les textes signés en pièces jointes, un sceau. Chacun le
  fabrique sur son appareil.
- Changé en codant, à valider : `hayro-syntax` lit les PDF, à la place de
  `lopdf` et `underskrift` prévus le 15 novembre 2026. La partie des PDF passe
  de 300 à 235 Ko, et le sceau est écrit dans Opn-Link, après le défaut trouvé
  dans `underskrift` ([mesures.md](mesures.md)).
- Puis les écrans : envoyer, lire, signer, relancer, contresigner, retirer,
  « Mes documents », et le PDF signé fait sur chaque appareil. Une annonce porte
  un fichier ou un lien.
- Le réglage « Réserver au centre les documents à signer », décidé le 15 novembre
  2026, existe chez le chef, éteint par défaut. Allumé, seul le centre les envoie
  et voit qui a signé.
- Les défauts posés exprès en ont montré trois dans l'app, corrigés : ce qui
  devait arriver à l'ouverture de la classe ne se montrait pas sur un écran resté
  ouvert, le document montré à la salle y restait le lendemain, et le téléphone
  d'un apprenant renvoyait ses signatures sans avoir lu les reçus qui
  l'attendaient.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ».

## 22 décembre 2026 : le premier écran

- Le mainteneur a ouvert le site en ligne et n'a trouvé qu'un champ pour un
  code : « je vois juste, pour pouvoir mettre un code et c'est tout ». Rien n'y
  disait comment créer une classe.
- Le premier écran a maintenant « Créer une classe », et la touche « Viser le
  QR de ma classe » de la maquette, qui manquait depuis que la caméra marche.

## 23 décembre 2026 : la feuille de présence

- La feuille d'une demi-journée, ou celles d'un mois, s'exportent en PDF/A. Le
  registre public date chaque feuille close. Les responsables les retrouvent
  toutes dans l'onglet « Présences » de la classe.
- Le registre a été essayé pour de vrai, depuis un navigateur : les trois serveurs
  répondent, et la preuve d'une feuille inventée mène au bloc 981 247 de la chaîne
  Bitcoin en vingt-cinq minutes ([contrat.md](contrat.md), partie « Le registre
  public »).
- Une feuille close se corrige : la correction s'ajoute, et l'ancienne ligne reste
  visible (règle 5). Elle donne une heure d'arrivée ou de départ, ou un motif. Il
  a fallu une version 2 du format. L'app lit toujours la première.
- « Noter un départ », promis par [projet.md](projet.md), manquait dans la liste de
  l'appel. Il y est.
- Une classe en deux groupes fait deux appels en même temps. Avant, chaque
  formateur notait absents ceux de l'autre, et leurs tuteurs le lisaient. Une
  absence attend maintenant la feuille de l'autre groupe.
- Un responsable garde les feuilles entières des années dans une base à part de
  son appareil, et non plus ce qu'elles disent seulement.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ». Deux questions attendent le
  mainteneur dans [questions-ouvertes.md](questions-ouvertes.md) : les feuilles
  d'avant chez un nouvel adjoint, et l'appel d'une partie de la classe.

## 23 décembre 2026 : l'identité, et la fin de l'étape 5

- Le réglage « Vérifier l'identité des apprenants », décidé le 15 novembre 2026,
  existe chez le chef, éteint par défaut. Un responsable regarde la pièce
  d'identité de chacun, une fois, puis vise le QR de son téléphone.
- Rien n'est gardé de la pièce : ni photo, ni numéro, ni date de naissance. La
  vérification signée dit qui a vérifié qui, et quand.
- Elle ne bloque rien : une présence compte avant comme après.
- Les PDF d'un document signé et d'une feuille le disent, pour un contrôle.
- L'étape 5 est finie. La suite est l'étape 6, les demandes et la documentation.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ».

## 23 décembre 2026 : quand l'app ne s'ouvre pas

- Un navigateur trop ancien, un réglage qui bloque ou des données illisibles
  laissaient la page sur « Chargement… ». L'app dit maintenant ce qui ne va pas
  et quoi faire, et n'efface rien (règles 6 et 10).
- Un navigateur qui n'écrit rien sur l'appareil, ou un appareil plein, se
  taisaient aussi : la classe disparaissait en fermant la page. L'app le dit.
- Une seule classe illisible bloquait toutes les autres. Elle est maintenant
  seule à ne pas s'ouvrir.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ».

## 23 décembre 2026 : les demandes et la documentation

- Un responsable demande quelque chose à la classe ou à quelques apprenants : une
  attestation, une photo, une taille de blouse. Chacun répond depuis son
  téléphone, et les responsables voient qui manque.
- La classe a sa documentation : des fichiers et des liens, pour tous ou pour les
  responsables seulement.
- Les relais rendent 500 messages au plus à la fois. Un téléphone qui en avait plus
  à lire perdait les plus anciens, sans le dire. Il demande la suite, page par
  page.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ».

## 23 décembre 2026 : ce que les relais effacent

- Les relais effacent tout au bout de trente jours. Un retrait n'y repartait
  pas : un téléphone resté fermé plus longtemps gardait l'annonce ou le document
  qu'un responsable avait retiré. Il l'apprend maintenant en se rouvrant.
- Chaque responsable redonnait chaque jour la porte et tout ce qui avait plus de
  trois semaines, et chaque téléphone relisait toutes ces copies. L'appareil
  regarde d'abord ce qu'un autre a déjà redonné : chaque texte repart une seule
  fois ([contrat.md](contrat.md), partie « Ce que les relais gardent »).
- Un écran laissé ouvert ne suivait pas l'heure, sauf l'écran d'entrée : ouvert
  le jeudi, « Suivi » ne disait pas le lundi qui était en retard. Tous les écrans
  se redessinent à chaque minute, sauf ceux où l'on écrit.
- L'étape 6 est finie. La suite est l'étape 7, le suivi de la recherche et le
  bureau du centre.

## 23 décembre 2026 : le suivi de la recherche

- Le réglage « Suivre la recherche de stage ou d'alternance », décidé le 15 novembre
  2026, existe chez le chef, éteint par défaut. L'apprenant répond à un
  questionnaire court, chaque semaine ou plus rarement.
- Le tableau de la classe dit où en est chacun : sa recherche, ses absences, ce qu'il
  lui reste à rendre. Il se relance d'un geste et s'exporte en tableur.
- Rien de la recherche ne va au tuteur. Ça part aux seuls responsables.
- Le cœur est passé de 166 à 172 tests. Le premier chargement d'un apprenant pèse
  295 Ko, polices comprises, pour un plafond de 300. Alléger les polices, qui en
  pèsent 88, est prévu à l'étape 8.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ».

## 23 décembre 2026 : les fenêtres côte à côte

- À la tablette et à l'ordinateur, un responsable voit plusieurs fenêtres : le cours et
  la classe à partir de 600 px de large, « Mes cours » en plus à partir de 901 px. Les
  deux largeurs, à confirmer depuis le 16 novembre, sont gardées.
- L'appel continue à gauche pendant qu'on écrit ou qu'on lit à droite. Rien de ce qui
  est tapé ne se perd.
- À l'ordinateur, tout se fait au clavier.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ».

## 24 décembre 2026 : le retour du téléphone

- Le retour du téléphone quittait l'app, où qu'on soit. Il ferme maintenant la fenêtre
  ouverte, comme le veut [regles.md](regles.md), et ne quitte l'app qu'à l'écran
  d'entrée.
- « Retour » ramène à la ligne qu'on avait ouverte. Il rendait avant le haut de la
  liste.

## 24 décembre 2026 : la classe en grille

- À l'ordinateur, « Suivi » et « Présences » sont des grilles, une ligne par
  apprenant, et « Où en est chacun » un tableau. Le formateur voit toute la classe
  d'un coup, et tout s'ouvre au clavier. Au téléphone et à la tablette, rien ne change.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ».

## 24 décembre 2026 : le bureau du centre

- L'app d'un responsable du centre s'ouvre sur « À compléter » : jusqu'à quel jour tout
  est complet dans ses classes, puis ce qui manque, le plus ancien d'abord. Chaque ligne
  porte son geste : relancer, prévenir l'entreprise, écrire.
- Ce qu'une personne du centre règle est réglé pour les autres. « Exporté jusqu'au » ne
  parle que de l'appareil qui a exporté.
- Un nom se cherche dans toutes les classes, même mal écrit, et la page d'un apprenant
  tient sur un écran.
- L'étape 7 est finie. La suite est l'étape 8, plusieurs appareils et la phrase de
  secours. Elle commence par sortir l'état des classes de localStorage : mesuré ce jour,
  huit classes ordinaires d'une année le remplissent.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ». Deux questions attendent le mainteneur
  dans [questions-ouvertes.md](questions-ouvertes.md) : le cours annoncé dont personne n'a
  lancé l'appel, et le nombre de classes.

## 24 décembre 2026 : l'app s'ouvre vite, même avec vingt classes

- Le mainteneur a demandé de mettre tout le travail sur `main`, pour l'essayer en entier.
  Le site en ligne est cette version. Il est essayé avec les vrais relais : créer une
  classe, y entrer, accepter, lancer l'appel, signer et clore.
- Les classes d'un responsable sont dans la base du navigateur. Un appareil en suit vingt,
  au lieu de dix, à valider.
- Dix classes d'une année s'ouvrent en 0,24 seconde au lieu de 0,85, et en moins de 5 au
  lieu de 31 après trois semaines d'absence ([mesures.md](mesures.md)). L'appareil
  retient les signatures qu'il a vérifiées, dans un format du contrat.
- Le premier chargement d'un apprenant fait 286 Ko au lieu de 298 : Public Sans vient en
  trois fichiers. IBM Plex Mono reste entière, à cause de sa licence.
- Corrigé : relancer un appel à la seconde où l'ancien devenait définitif perdait la
  feuille de l'ancien.
- Corrigé : appuyer sur un bouton au moment où un message arrivait pouvait ne rien faire,
  à la souris et sur un iPhone.
- La suite de l'étape 8 est la phrase de secours et les appareils reliés.

## 28 décembre 2026 : la phrase de secours

- Douze mots écrits sur papier rendent sa place à qui a perdu son téléphone. À « C'est
  noté », une copie chiffrée de ses classes part sur les relais, et y reste six mois. Le
  nouveau téléphone la retrouve et l'ouvre avec les mots.
- Un seul appareil tient la place. L'ancien s'arrête dès qu'il l'apprend. On peut
  l'effacer, ou y revenir.
- Les responsables voient qu'un apprenant a changé de téléphone. Sinon, il pourrait
  prêter ses douze mots le temps d'une signature.
- La copie d'un responsable n'a que sa place. Ses feuilles et ses messages sont trop gros
  pour un relais.
- Les clés d'un appareil neuf sortent de ses mots. Un téléphone d'avant garde les siennes.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ». Une question attend le mainteneur dans
  [questions-ouvertes.md](questions-ouvertes.md) : l'identité, après une place reprise.
- La suite est de relier un autre appareil.

## 28 et 29 décembre 2026 : relier un autre appareil

- « Moi » relie un ordinateur ou une tablette au téléphone. Il montre un code, les deux
  écrans le même nombre, et rien ne part sans un oui. L'appareil relié reçoit toutes les
  classes, et ce qu'on fait sur l'un se retrouve sur l'autre.
- Le téléphone reste le seul à signer la présence et à montrer la phrase de secours, comme
  le veut [projet.md](projet.md).
- Un formateur tient l'appel sur les deux. La feuille ne part qu'une fois.
- L'écran de la salle est dans l'app. Il avait une page à part, qui croyait des lettres
  non signées : un apprenant aurait pu les écrire. Un téléphone seul montre le QR, et
  « Liste » met les noms à la place. À l'ordinateur, le QR prend tout l'écran, un second
  écran, ou une bande au-dessus des diapositives.
- Au réveil, l'app vérifie ses connexions. Un téléphone les coupe quand la page dort, et le
  navigateur ne le dit pas toujours. La question posée aux relais a été mesurée le 28
  ([mesures.md](mesures.md)).
- Corrigé : la feuille d'un appel clos moins de trente secondes avant d'en lancer un autre
  était perdue.
- Choisis en codant, à valider : la liste est dans [prototype.md](prototype.md),
  partie « Les choix du prototype, à valider ». Deux questions attendent le mainteneur dans
  [questions-ouvertes.md](questions-ouvertes.md) : l'ordinateur d'une salle, et le téléphone
  perdu sans avoir noté sa phrase.
