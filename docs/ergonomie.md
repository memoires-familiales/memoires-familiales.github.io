# Ergonomie : iPad, téléphone et ordinateur

Refonte décidée par Samuel le 4 décembre 2026, à partir des maquettes « Maquettes iPad et ordinateur - espace famille » (Drive, dossier « 01 - Suivi et passation »). Elle est développée sur la branche `refonte` et montrée sur l'aperçu privé `apercu.espace-famille.pages.dev` (branche `apercu` du dépôt privé) avant d'être publiée.

**V2 « Cinéma patrimonial » (décembre 2026)** : grandes images, rangées à faire défiler, thème sombre ou clair, sur les mêmes données et les mêmes adresses. Les règles ci-dessous tiennent compte de la V2 ; ce qui a changé est daté.

## Pour qui

- **Tablette et téléphone** (moins de 75 rem, soit 1 200 px) : d'abord Mamie Jo, sur un iPad 10,2 pouces (810 × 1 080 points). Grands boutons, peu de choix à la fois, rien de caché derrière un menu.
- **Ordinateur** (75 rem et plus) : les membres plus à l'aise. Plus d'éléments par écran, en plus petit, faits pour la souris.

## Règles

- Sur tablette, rien d'écrit sous 17 px (1,0625 rem) dans les pages refaites ; tout ce qui se touche fait au moins 48 points de haut (44 au minimum). Sur ordinateur, textes de 15 à 20 px et boutons de 40 px.
- Des boutons plutôt que des listes déroulantes quand les choix sont peu nombreux (V2). Une liste reste quand il y en a beaucoup (chapitres, personnes).
- Texte du livre aligné à gauche sur tablette (lot 3).
- L'avertissement « réservé à la famille » n'apparaît plus qu'en bas de l'accueil de l'espace famille (`SITE.avis` le masque ailleurs pour les données privées). Les avis d'exemples fictifs et de données locales restent.

## Thèmes sombre et clair (V2, `assets/js/theme.js`, `assets/css/site.css`)

- `html[data-theme]` vaut `sombre` (par défaut) ou `clair` ; toutes les couleurs viennent des variables de `site.css`. `theme.js` est chargé dans l'en-tête de chaque page avant les styles, pour qu'elle ne s'affiche jamais un instant dans l'autre thème.
- Le bouton soleil / lune du bandeau montre le thème où il mène. Le même choix est écrit en toutes lettres dans « Tout le site » (tablette et téléphone). Il est gardé sur l'appareil (`localStorage`, clé `memoires-theme`) et ne recharge pas la page.
- Contrastes contrôlés dans les deux thèmes : au moins 4,5 pour le texte courant, 3 pour les grands titres. La liseuse a son propre fond, indépendant du thème (voir plus bas).
- Les pages d'administration ont le même bandeau et les mêmes thèmes (gabarit `functions/_lib/page-admin.js`).

## Navigation (`assets/js/site.js`, `assets/css/site.css`)

- La liste `RUBRIQUES` donne l'ordre du menu. `barre: true` : entrée de la barre du bas ; `court` : intitulé sur téléphone ; `fil: true` : seulement là où les données sont lisibles (pas sur le site public).
- **Ordinateur** : ligne du haut (nom du site, recherche, soleil / lune, A− / A+, Favoris, Participer, Mes propositions, Se déconnecter ou Espace famille, Administration pour le responsable), puis le menu complet : Accueil, Photos de famille, Au fil des souvenirs, Films de famille, Le livre, La voix de Mamili, Recettes, L'arbre, Archives.
- **Tablette et téléphone** : en haut, le nom, soleil / lune, A− / A+ et « Chercher » (vers la page de recherche) ; en bas, une barre fixe : Accueil, Photos de famille, Au fil des souvenirs (au milieu, icône « Les fils tissés » : deux fils croisés, flèches vers le haut ; pas de cœur, réservé aux favoris), Films de famille, Tout le site. « Tout le site » ouvre un panneau plein écran avec toutes les rubriques, la recherche, Favoris, Participer, Mes propositions, la sortie et le choix du thème (Échap ou « Fermer » le referme).
- Le bas des pages est décalé de la hauteur de la barre (`body.avec-barre`).
- L'icône de l'écran d'accueil de l'iPad est `apple-touch-icon.png`, propre au dépôt privé. Depuis le 25/12/2026 (demande de Samuel), l'espace famille s'ouvre depuis cette icône comme une application, sans la barre de Safari (détails et limites : `docs/espace-famille.md`, « Application de l'écran d'accueil »). Il n'y a alors ni barre d'adresse ni bouton Retour : tout ce qui remplit l'écran doit avoir son bouton « Fermer ». `site.js` s'en charge pour les images et les PDF ouverts par un lien.

## iPhone et iPad anciens (iOS et iPadOS 12 à 15.3)

L'iPad de la famille est antérieur à la version 15 (25/12/2026) : les miniatures des films y manquaient, et aucune photo ne s'ouvrait.
- `assets/js/anciens.js` apporte `<dialog>`, `replaceChildren` et `matchAll`. `theme.js` ne le charge que s'il manque quelque chose : rien ne change pour les navigateurs récents.
- `aspect-ratio` (iOS 15) : tout cadre dont l'image est en `position: absolute` a une hauteur de secours, dans `@supports not (aspect-ratio: 1)` à la fin de `site.css`. Un nouveau cadre s'y ajoute.
- Un bouton en `display: flex` et en colonne doit dire `align-items: stretch` : ces Safari partent de `flex-start`.
- Pas de `inset`, ni de `?.` et `??` dans `assets/js/` (sauf l'administration) : `tests/lancer.py` le vérifie.
- Avant iOS 14.5, `gap` est ignoré entre les éléments d'une boîte `flex` : les boutons se touchent, sans autre gêne.
- Contrôles : `controler_anciens` (`tests/navigateur/test_pages.py`), qui retire ces fonctions à Chromium.

## Lecteur audio

Refait le 25/12/2026 à la demande de Samuel, sur le modèle de Spotify.

- **La voix de Mamili** est une liste de tuiles, dans l'ordre du livre : la photo de l'enregistrement en pochette, le titre du chapitre à la place du titre, l'année à la place du chanteur. Quand un chapitre a plusieurs enregistrements, leur propre titre suit l'année. Le prologue et les témoignages hors livre gardent leur titre. Le titre de chaque partie s'intercale entre les tuiles. Les trois points ouvrent le reste (résumé, favoris, personnes, lien vers le livre, provenance).
- **Un seul lecteur, en bas** (`SITE.ecoute`, `site.js`) : −10 s, lecture ou pause, +10 s, barre de position, « Fermer ». Aucune page n'a son propre lecteur : le fil et le livre ont un bouton « Écouter » (`ENREGISTREMENTS.bouton(v)`, `enregistrements.js`) qui le commande. Le livre raconté en images garde le sien et ferme celui du bas.
- **Les enregistrements s'enchaînent** : la liste affichée (filtres et recherche compris) depuis la page de la voix, l'ordre du livre depuis le fil ou un chapitre. Un seul `<audio>` sert à tous : un iPhone refuserait d'en lancer un second sans qu'on le touche.
- Tout bouton d'écoute porte `data-ecoute` (identifiant) et `data-nom` ; `SITE.ecoute.marquer` lui donne les classes `choisi` et `en-lecture`.
- Cloudflare Pages ne sert pas les MP3 par morceaux (pas d'en-tête `Accept-Ranges`). Au premier déplacement (−10 s, +10 s ou barre), le lecteur charge le fichier entier et le lit depuis la mémoire, où l'on peut aller partout.

## Accueil de l'espace famille (`index.html`, gabarit `data-rubrique-famille`, `assets/js/accueil.js`, `assets/css/accueil.css`)

- Le site public garde son accueil (connexion, demande d'accès, rubriques).
- En haut (V2) : une photo de famille tirée au hasard à chaque visite (favorites et photos datées avec des personnes d'abord), montrée entière, jamais recadrée, sur un fond flou tiré de la même photo. Boutons « Voir la photo » et « Au fil des souvenirs ».
- « Reprendre » : le chapitre du livre, le livre en images, le film et l'enregistrement laissés en cours. Cela reste sur l'appareil (`localStorage`, clés `memoires-lecture-livre`, `memoires-reprise`), rien n'est envoyé, et rien ne démarre seul au retour. Un bouton efface ces reprises. Une vidéo muette lancée par le fil n'est pas retenue.
- Puis une rangée par rubrique, et les tuiles de tout le site.
- **Photo d'un enregistrement ou d'une partie du livre** : celle choisie dans `prive/illustrations.js` (dépôt privé, `window.ILLUSTRATIONS`, « audio-012 » ou « partie-3 » → numéro de photo), sinon la première photo rattachée au chapitre, sinon le pictogramme. Jamais une photo au hasard : elle doit montrer les personnes, le lieu ou l'époque dont parle Mamili, et rester la même d'une visite à l'autre (demande de Samuel du 23/12/2026). Pour corriger, changer le numéro, ou retirer la ligne pour revenir au chapitre ou au pictogramme. Les enregistrements illustrés passent en premier dans la rangée.

## Noms des personnes

- Partout, une personne s'affiche « Prénom NOM (surnom) », jamais par son surnom seul (choix de Samuel du 5/12/2026) : albums de la page Photos, souvenirs de l'accueil, cartes d'« Au fil », fiches des photos et des films, voix, recettes, archives. Plusieurs surnoms séparés par « ; » dans les données s'affichent avec des virgules : « Marie-Josèphe LUQUE PIQUEMAL (Marie-Jo, Mami Jo) ».
- Fonction commune : `SITE.nomComplet(nom)` (`site.js`) ; `phototheque.js`, qui ne dépend pas de `SITE`, a la même fonction en local.

## Photos de famille (`phototheque/`)

- Cinq onglets : Par personne, Par lieu, Par année, Photos à préciser, Recherche détaillée.
- Par lieu : un album par pays. Un pays incertain sur la fiche (« Algérie ? ») est rangé avec ce pays, sans album ni choix à part ; la fiche garde son point d'interrogation (7/12/2026).
- Dans les quatre premiers, seulement les albums et, dessous, les photos ; quand un album est choisi, la liste porte son nom, avec « Voir toutes les photos » pour revenir à l'ensemble. La recherche, la frise des décennies, les filtres et les pastilles des critères n'y apparaissent pas (choix de Samuel du 4/12/2026, pour simplifier).
- « Recherche détaillée » : la recherche, la frise et tous les filtres, affichés directement (sans bouton « Filtres »). L'album choisi avant d'y passer devient le premier critère ; en revenant à un album, la recherche est mise de côté et retrouvée au retour dans l'onglet.
- Arrivée avec un filtre dans l'adresse (lien d'une autre page) ou lien d'une fiche (personne, événement, chapitre) : on ouvre l'onglet qui montre ce filtre (`?id=1` → Photos à préciser, `?p=…` → Par personne, `?chap=…` ou `?q=…` → Recherche détaillée). Dans la recherche détaillée, un lien de fiche y reste.

## Films de famille (`films/`, `assets/js/films.js`)

- La page s'ouvre toujours sur « Tous les films » (liste complète, sans albums ; demande de Samuel du 7/12/2026). Les autres onglets trient, avec les mêmes albums que la page Photos : Par personne, Par lieu, Par année, Par événement, Films à préciser (personnes à identifier, date à retrouver, lieu à retrouver). Couverture : l'affiche d'un film de l'album, différente d'un album à l'autre quand c'est possible.
- Un même lieu écrit avec ou sans son pays (« Fonsorbes », « Fonsorbes, France », « Fonsorbes France ») ne fait qu'un album, sous l'écriture la plus fréquente (à égalité, la plus courte). Une correction validée « Fonsorbes, France » sur un film déjà à « Fonsorbes » compte comme déjà faite, pas comme un conflit. Deux lieux différents (Toulouse et Fonsorbes) ne se fusionnent que dans les données (`prive/films.js`).
- Un album filtre la liste (les autres films sont seulement masqués, lecteurs et liens « télé » gardés) ; la liste porte son nom, « N sur M films » et « Voir tous les films ». Changer d'onglet repart de tous les films. L'adresse garde le filtre : `?p=`, `?lieu=`, `?annee=`, `?ev=`, `?preciser=personnes|date|lieu` ; un film visé par `#id` (lien d'« Au fil ») reste toujours visible.
- Les métadonnées s'ajoutent petit à petit : un onglet sans album le dit (« Les personnes ne sont pas encore indiquées… ») et, dans l'espace famille, renvoie à « Proposer une correction » ; les autres onglets disent combien de films manquent de l'information.
- Contrôle : `controler_films_albums` (`tests/navigateur/test_pages.py`, exemples).

## Lire le livre (`livre/lire.html`, `assets/js/lecture.js`, `assets/css/rubriques.css`)

- Tablette et téléphone : une colonne. En haut, « Sommaire » et « Page du livre », puis la liste des chapitres sur toute la largeur. Sous le titre du chapitre, la carte « Écouter Mamili raconter ce chapitre » avec le gros lecteur. Texte à 21 px, aligné à gauche. En bas, deux grands boutons « Chapitre précédent / Chapitre suivant ».
- Ordinateur (75rem et plus) : à gauche les chapitres de la partie (`#lecture-sommaire`, chapitre ouvert marqué), au milieu le texte (19 px), à droite la voix et les miniatures des photos du chapitre (`#lecture-annexe`). Les deux colonnes restent visibles en descendant. La voix change de place quand on passe d'une largeur à l'autre (`placerVoix`).
- **Liseuse** (V2, `assets/js/liseuse.js`) : bouton « Affichage » avec le fond (clair, sépia, nuit), la taille, l'interligne et la police ; marque-pages ; avancée dans le chapitre. Tout est gardé sur l'appareil. Changer la taille garde sous les yeux le paragraphe qu'on lisait. Les photos du chapitre viennent après le texte.
- À l'ouverture d'un chapitre sans position retenue, la page se place sur la barre « Sommaire » (juste sous le bandeau, d'après `scroll-padding-top`).
- Sommaire du livre (`livre/index.html`) : les mêmes tuiles que la voix (Samuel, 25/12/2026). Toucher une tuile ouvre le chapitre, sans lien « Lire ». Pochette : la photo du chapitre, sinon celle d'un de ses enregistrements, sinon son numéro. Les titres des parties s'intercalent, des boutons limitent la liste à une partie, le chapitre en cours est signalé. Les trois points, quand il y en a, mènent aux photos et à la voix.

## Autres pages (lot 4)

- Tailles : aucun texte sous 15 px sur ordinateur ; sur tablette, étiquettes et textes secondaires à 17 px, champs et listes de 52 px, boutons de 50 px, pastilles de filtre de 46 px, résumés « Lire la transcription » de 44 px avec leur petit triangle redessiné.
- Filtres en boutons (V2 ; voix, recettes, archives, fil) : affichés directement, avec leur nombre, à la place des listes repliées. Seul le choix d'une personne dans les recettes reste une liste, repliée sous « De qui ? ».
- Très grand texte : le bandeau d'ordinateur passe à la ligne au lieu de déborder.

## Lots

1. Socle et accueil (fait sur `refonte`).
2. Photos : albums par personne, par lieu, par année, et « Photos à préciser » (fait).
3. Lecture et sommaire du livre (page de la piste A ; sur ordinateur, sommaire à gauche, voix et photos à droite) (fait).
4. Autres pages mises au même style : voix, recettes, films, Au fil, arbre, archives, participer, recherche (fait).

## Retour et repères (lot 1 de la navigation, 24/12/2026)

Socle commun dans `assets/js/site.js` ; tout reste dans l'onglet (`sessionStorage`), au plus six heures après la dernière consultation. Rien n'est envoyé au serveur.

- **Retour referme d'abord ce qui est ouvert** : photo, film, recette, correction, « Tout le site ». `SITE.fenetre(id, { ouverte, fermer, bouton, rouvrir })` : appeler `ouvrir(adresse)` juste avant d'ouvrir et à chaque changement de contenu, `fermee()` dans l'événement `close`. Une fenêtre ouverte par un lien d'une autre page ne compte pas pour une étape : Retour ramène à cette autre page.
- **Position et filtres** : `SITE.repere()` donne ce qui avait été retenu, `SITE.suivrePage({ cartes, lire, revenir })` retient la suite. La position se retrouve par la carte qui était en haut de l'écran, pas par une hauteur. Utiliser `SITE.noterEtape({}, adresse)` et jamais `history.replaceState(null, …)`, qui effacerait la clé de l'étape.
- **Par le menu ou la barre du bas** : une rubrique se rouvre où on l'avait laissée ; toucher la rubrique où l'on est la reprend du début (le fil remonte seulement en haut). Les films s'ouvrent toujours sur « Tous les films ». Une photo ouverte depuis le fil ne remplace pas la place retenue dans la galerie.
- **Fil** : sur une page ouverte depuis le fil, « Retour au fil » remplace « Fermer » et flotte au-dessus de la barre. « Mélanger » est le seul moyen d'avoir un nouveau fil pendant la visite. Pas de bouton « Revenir en haut » (retiré le 26/12/2026 à la demande de Samuel : il chargeait l'écran et se touchait par erreur) ; toucher la rubrique où l'on est ramène au début.
- **Photos** : toucher un nom, un événement ou un chapitre ajoute une étape ; Retour rouvre la photo de départ. Deux photos par ligne sur téléphone.
- **Arbre** : une étape par personne ; Retour ramène à la précédente.
- Safari garde parfois la page entière en mémoire et la rend tout en haut : `pageshow` y remet la position. Contrôler tout changement dans WebKit.

## Personnes (lot 2 de la navigation, 24/12/2026)

- **Un nom ouvre la fiche de la personne** partout où il est écrit : photos, films, fil, voix, recettes, archives. Toujours passer par `SITE.personne(nom, versPhotos)`. Le rapprochement vient de l'arbre et de `prive/identites.js` (`IDENTITES.fiche`) : il n'y a pas d'autre référentiel.
- **Jamais de fausse fiche** : si le nom peut désigner plusieurs personnes, ou n'est pas dans l'arbre, il mène à ses photos (`versPhotos`) ou reste un simple texte.
- **Arbre** : les frères et sœurs sont un rang de l'arbre, avec les mêmes liens que la fiche ; « Revenir à… » ramène à la personne de départ et disparaît quand elle est déjà au centre.

## L'année dans les photos (lot 4, 24/12/2026)

- **L'année suit le défilement**, en haut à gauche, dès que la liste des photos passe sous le bandeau. Une photo sans année affiche « Sans date » : rien n'est deviné.
- **La toucher ouvre les décennies**, sans menu à part (choix de Samuel) : « Avant 1940 », années 1940 à 1970, « 1980 et après », « Sans date connue » en dernier, avec le nombre de photos de la liste en cours. On y va d'un coup ; ce n'est pas un filtre, les autres photos restent là.
- Retour referme d'abord ce choix. L'année n'apparaît pas quand les photos sont rangées par numéro.

## La voix continue d'une page à l'autre (lot 3, 24/12/2026)

- Tant que le lecteur du bas n'est pas fermé, même en pause, la page suivante s'ouvre dans un cadre posé sur la page qui joue le son (`SITE.ecoute` dans `site.js`). Retour enlève le cadre. Lecteur fermé, le lien suivant ouvre une page ordinaire.
- **Le lecteur reste** au-dessus de la barre du bas jusqu'à « Fermer », et les enregistrements s'enchaînent (Samuel, 25/12/2026 ; remplace « Extrait suivant »).
- **Une seule voix à la fois** : la page du cadre commande le lecteur de la page du dessous ; un film met la voix en pause ; le fil ne lance pas de film pendant une écoute.
- Un changement de page écrit en JavaScript passe par `SITE.ecoute.aller(adresse)` avant `location.href`, sinon la voix s'arrête.
- L'administration, la déconnexion et les fichiers prennent toujours toute la place : le son s'arrête. Recharger la page aussi.
- Ne pas ajouter d'en-tête interdisant les cadres (`X-Frame-Options`, `frame-ancestors`) aux pages de la famille : `'self'` est le plus strict possible.

## Répondre sous la photo (25/12/2026)

Demande de Samuel : « il faut que ce soit simple ».

- Dans « Date à retrouver », « Lieu à retrouver » et « Visages à reconnaître » (photos), et dans « Films à préciser », chaque photo ou film porte une tuile (`CorrectionPhoto.rapide`) : un champ, « Certain » ou « Pas certain », « Envoyer ». Rien ne s'ouvre. La même tuile est sous la photo ouverte en grand.
- Les premières lettres d'un lieu ou d'une personne proposent les noms déjà connus ; un nom inconnu part tel qu'il est écrit.
- Une fois l'envoi enregistré, la tuile devient verte avec une coche et reste verte tant que la proposition attend. Si l'envoi échoue, le texte reste et la tuile le dit. La retirer (fiche de la photo) rend la tuile à remplir.
- Partout, deux réponses seulement : « Certain » (privé, Samuel et l'auteur) et « Pas certain » (par défaut, ouvert aux avis). Ne pas en remettre une troisième. Le choix en cours est plein, avec une coche ; l'autre garde un rond vide (26/12/2026 : un simple fond un peu plus clair ne se voyait pas).
- Les propositions suivent le circuit habituel : rien ne change sur le site avant l'accord de Samuel.
- Sur téléphone, ces trois albums sont sur une colonne, pour écrire à l'aise ; le reste de la photothèque garde ses deux colonnes.
- **Tout ce qui manque, partout** (26/12/2026) : une photo ou un film ouvert en grand, une carte d'« Au fil » et une fiche de l'arbre portent la même saisie, quel que soit le chemin suivi (`CorrectionPhoto.completer`). S'il manque plusieurs informations, un bouton par information (« Date », « Lieu », « Personne ») et un seul champ dessous ; un texte commencé reste quand on change de bouton. Ne pas revenir à un bouton qui ouvre un formulaire.
- **Dates approximatives** (26/12/2026) : « Date à vérifier : … », avec les deux boutons d'avis, dans la fiche, « À confirmer » et « Au fil ». Le serveur ne crée la question qu'au premier avis, sans auteur. Samuel tranche dans l'administration : « Accepter » enlève la mention « Date approximative », « Refuser » la garde ; la question n'est plus posée.
- **Administration** (26/12/2026) : « Accepter » et « Refuser » directement sous chaque proposition ; modifier, demander une précision ou changer une décision restent dans le repli.
- **« À confirmer »** (26/12/2026) : quatrième album de « Photos à préciser » (et de « Films à préciser »), avec les propositions en attente des autres. Deux boutons, « Oui, c'est ça » et « Je ne pense pas », enregistrent l'avis dès qu'on les touche ; toucher l'autre le change. L'album ne garde, à la visite suivante, que ce qui attend encore un avis. Ni les propositions « Certain » (privées), ni les siennes, ni le nom de l'auteur n'y figurent. Il reste visible quand il est vide.

## Questions à la famille (26/12/2026)

- Une question n'est posée qu'après l'accord de l'administrateur (Administration, onglet « Questions » : « Poser à la famille » ou « Écarter »). Posée, ses mots ne changent plus : il faut la retirer pour la modifier.
- Même tuile sur la page `questions/` et dans « Au fil » (en deuxième place, puis toutes les huit cartes, dans « Tout » seulement) : une réponse proposée part au premier toucher ; sinon un champ et « Envoyer » ; « Je ne sais pas » toujours possible. La tuile devient verte, rien ne s'ouvre, « Changer ma réponse » reste sous la réponse.
- Une question déjà répondue ne revient pas dans le fil. Chacun ne voit que sa réponse ; l'administrateur les lit toutes, avec les noms. Aucune réponse ne modifie le site d'elle-même.

## Zoom à deux doigts (26/12/2026, `assets/js/zoom.js`)

Demande de Samuel : pincer l'interface n'agrandit rien ; pincer une photo n'agrandit que la photo.

- `theme.js` fixe l'échelle de la page et charge `zoom.js` partout, administration comprise. Safari ignore `user-scalable=no` : le blocage y passe par `gesturestart`. Pour les textes, il reste A− et A+ (jusqu'à 160 %).
- La photo s'agrandit par-dessus la page et y reste : un doigt la déplace, deux touchers rapides l'agrandissent ou la remettent entière. La pincer, « Fermer », Retour ou Échap la referment, sans refermer la fiche dessous. Le diaporama attend.
- Valable pour toute image d'au moins 40 px : fiche, miniatures (la grande version la remplace), fil, livre, recettes, archives. Rien à déclarer sur une nouvelle page.
- Pavé tactile d'un ordinateur : même règle. Ctrl ou Cmd avec + et −, et Ctrl avec la molette, restent au navigateur.
- Contrôles : `controler_zoom` (`tests/navigateur/test_pages.py`).
