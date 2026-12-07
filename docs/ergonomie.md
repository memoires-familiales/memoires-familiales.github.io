# Ergonomie : iPad, téléphone et ordinateur

Refonte décidée par Samuel le 4 décembre 2026, à partir des maquettes « Maquettes iPad et ordinateur - espace famille » (Drive, dossier « 01 - Suivi et passation »). Elle est développée sur la branche `refonte` et montrée sur l'aperçu privé `apercu.espace-famille.pages.dev` (branche `apercu` du dépôt privé) avant d'être publiée.

## Pour qui

- **Tablette et téléphone** (moins de 75 rem, soit 1 200 px) : d'abord Mamie Jo, sur un iPad 10,2 pouces (810 × 1 080 points). Grands boutons, peu de choix à la fois, rien de caché derrière un menu.
- **Ordinateur** (75 rem et plus) : les membres plus à l'aise. Plus d'éléments par écran, en plus petit, faits pour la souris.

## Règles

- Sur tablette, rien d'écrit sous 17 px (1,0625 rem) dans les pages refaites ; tout ce qui se touche fait au moins 48 points de haut (44 au minimum). Sur ordinateur, textes de 15 à 20 px et boutons de 40 px.
- Texte du livre aligné à gauche sur tablette (lot 3).
- L'avertissement « réservé à la famille » n'apparaît plus qu'en bas de l'accueil de l'espace famille (`SITE.avis` le masque ailleurs pour les données privées). Les avis d'exemples fictifs et de données locales restent.

## Navigation (`assets/js/site.js`, `assets/css/site.css`)

- La liste `RUBRIQUES` donne l'ordre du menu. `barre: true` : entrée de la barre du bas ; `court` : intitulé sur téléphone ; `fil: true` : seulement là où les données sont lisibles (pas sur le site public).
- **Ordinateur** : ligne du haut (nom du site, recherche, A− / A+, Participer, Mes propositions, Se déconnecter ou Espace famille, Administration pour le responsable), puis le menu complet : Accueil, Photos de famille, Au fil des souvenirs, Films de famille, Le livre, La voix de Mamili, Recettes, L'arbre, Archives.
- **Tablette et téléphone** : en haut, le nom, A− / A+ et « Chercher » (vers la page de recherche) ; en bas, une barre fixe : Accueil, Photos de famille, Au fil des souvenirs (au milieu, pastille de couleur), Films de famille, Tout le site. « Tout le site » ouvre un panneau plein écran avec toutes les rubriques, la recherche, Participer, Mes propositions et la sortie (Échap ou « Fermer » le referme).
- Le bas des pages est décalé de la hauteur de la barre (`body.avec-barre`).
- L'icône de l'écran d'accueil de l'iPad est `apple-touch-icon.png`, propre au dépôt privé. Le mode « application plein écran » n'est pas activé : sur iOS, il aurait ses propres cookies, et la connexion Cloudflare Access (code reçu par courriel) y serait pénible. Le site s'ouvre donc dans Safari, qui garde son bouton Retour.

## Lecteur audio

`site.js` remplace les commandes du navigateur de tout `<audio controls>`, y compris ceux ajoutés après le chargement : bouton rond (3,25 rem), barre épaisse qu'on peut déplacer, temps écoulé et durée (attribut `data-duree` facultatif, affiché avant le chargement). Une seule lecture à la fois dans la page. Cloudflare Pages ne sert pas les MP3 par morceaux (pas d'en-tête `Accept-Ranges`) : on ne pouvait donc pas se déplacer dans un enregistrement, même avec le lecteur de Safari. Au premier déplacement, le lecteur charge le fichier entier et le lit depuis la mémoire, où l'on peut aller partout.

## Accueil de l'espace famille (`index.html`, gabarit `data-rubrique-famille`, `assets/js/accueil.js`, `assets/css/accueil.css`)

- Le site public garde son accueil (connexion, demande d'accès, rubriques).
- « Au fil des souvenirs » : une photo (favorites et photos datées avec des personnes d'abord), un extrait de la voix de Mamili et un passage du livre, tirés au hasard à chaque visite.
- Tablette : le premier souvenir en grand, avec « Voir d'autres souvenirs » ; la tuile du livre, élargie, porte « Reprendre au chapitre N » (`localStorage` « memoires-lecture-livre », écrit par la page de lecture) ; puis Photos, La voix, Recettes, Films ; « Aussi dans le site » : Arbre, Archives, Participer, Mes propositions.
- Ordinateur : les trois souvenirs côte à côte ; sur le côté, « Reprendre la lecture » et « Photos à préciser » (mêmes règles que les filtres de la photothèque : `?id=1`, `?sans-date=1`, `?sans-lieu=1`) ; huit tuiles.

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
- À l'ouverture d'un chapitre sans position retenue, la page se place sur la barre « Sommaire » (juste sous le bandeau, d'après `scroll-padding-top`).
- Sommaire du livre (`livre/index.html`) : sur tablette, titres de 20 px, liens « Lire », dates, photos et voix sur des lignes de 44 px, boutons « Lire le livre » et « Reprendre » de 54 px.

## Autres pages (lot 4)

- Tailles : aucun texte sous 15 px sur ordinateur ; sur tablette, étiquettes et textes secondaires à 17 px, champs et listes de 52 px, boutons de 50 px, pastilles de filtre de 46 px, résumés « Lire la transcription » de 44 px avec leur petit triangle redessiné.
- Filtres repliés (voix, recettes) : le bloc porte `data-filtres-repliables`, le champ de recherche `data-toujours`. Sur tablette et téléphone, `site.js` ajoute à côté de la recherche un bouton « Filtres » qui déplie les listes et dit combien sont choisies (« Filtres (1) ») ; sur ordinateur, tout reste affiché. Le bouton est posé après l'insertion de la vue famille (`replierFiltres()` en fin de `site.js`).
- Très grand texte : le lecteur audio passe le temps sous la barre sur téléphone ; le bandeau d'ordinateur passe à la ligne au lieu de déborder.

## Lots

1. Socle et accueil (fait sur `refonte`).
2. Photos : albums par personne, par lieu, par année, et « Photos à préciser » (fait).
3. Lecture et sommaire du livre (page de la piste A ; sur ordinateur, sommaire à gauche, voix et photos à droite) (fait).
4. Autres pages mises au même style : voix, recettes, films, Au fil, arbre, archives, participer, recherche (fait).
