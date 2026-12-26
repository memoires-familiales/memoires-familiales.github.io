# Rubriques : structure des pages et format des données

Sur le site public, chaque rubrique présente son contenu et renvoie vers l’espace famille. En local :

- la page ouverte depuis le disque charge d'abord le **jeu d'exemple fictif** (`data/demo/<rubrique>.js`), généré localement ;
- puis, s'il existe sur l'ordinateur, le **fichier privé** (`prive/<rubrique>.js`), qui le remplace. Ce dossier n’est publié que dans l’espace famille protégé ;
- un avis en haut de page dit lequel des deux est affiché.

Un fichier de données est un script d'une ligne qui définit une variable globale :

```js
window.ARBRE = { "modele": 1, "mode": "prive", "personnes": [ … ] };
```

`mode` vaut `"demo"` pour les exemples, `"prive"` pour les données réelles de la famille, consultables dans l’espace protégé. Le mode historique `"public"` est encore lu comme un jeu réel pour assurer la compatibilité avec l’ancien sommaire dans l’espace famille.

Le jeu d'exemple se régénère avec `python3 outils/creer_demo_rubriques.py`. Le plus simple pour créer un fichier privé est de partir du `.json` d'exemple correspondant, de le remplir, puis de l'envelopper dans `window.<VARIABLE> = …;`.

| Rubrique | Page | Variable | Fichier privé |
|---|---|---|---|
| Le livre | `livre/` | `window.LIVRE` | `prive/livre.js` |
| L'arbre | `arbre/` | `window.ARBRE` | `prive/arbre.js` |
| La voix de Mamili | `voix/` | `window.VOIX` | `prive/voix.js`, produit par `outils/catalogue_voix.py` |
| Les archives | `archives/` | `window.ARCHIVES` | `prive/archives.js` |
| Les films | `films/` | `window.FILMS` | `prive/films.js` |
| Participer | `participer/` | — | — (rien n'est enregistré) |

Liens entre rubriques : un chapitre est toujours désigné par son **numéro** (`chapitre-12`), une personne par son **appellation dans la photothèque** (`Antoinette Ferrer (Mamie Toinette)`).

## Le livre — `window.LIVRE`

Le sommaire est chargé uniquement dans l’espace famille ou en local depuis `prive/livre.js`.

Il est produit par `outils/extraire_sommaire.py` à partir du texte du manuscrit (titres `#` pour les parties, `##` pour les chapitres, ligne de dates sous chaque titre, numéros des photos imprimées dans chaque chapitre) :

```bash
python3 outils/extraire_sommaire.py manuscrit.txt --sans-annexes \
  --titre "Les Mémoires de Mamili" --sous-titre "Rosalie Luque, 1923 – 2018" \
  --pages-imprimees sommaire-pdf.txt
```

`sommaire-pdf.txt` est le sommaire copié depuis le PDF du livre imprimé, une entrée par ligne (« Titre……… 123 »). Le script reprend les pages dans l'ordre (prologue, puis chaque partie suivie de ses chapitres), recolle les titres coupés sur deux lignes et ignore les folios « — 6 — ». Le livre imprimé fait référence : un titre qui diffère de celui du manuscrit est remplacé par le titre imprimé, et le changement est affiché (c'est le cas de la partie 9, « La famille », décision de Samuel du 24/11/2026). Un titre très différent laisse penser à un décalage : il est seulement signalé.

```json
{
  "mode": "prive",
  "titre": "…", "sous_titre": "…",
  "liminaires": [{ "titre": "Prologue" }],
  "parties": [
    { "numero": 1, "titre": "…", "annees": "1895 – 1922",
      "chapitres": [{ "numero": 1, "titre": "…", "annees": "1895 – 1922", "photos": ["P0123"], "page": 13 }] }
  ],
  "annexes": []
}
```

- Les chapitres sont numérotés à la suite d'un bout à l'autre du livre, comme dans l'édition imprimée.
- `photos` liste les photos imprimées dans le chapitre. L'import de la photothèque s'en sert pour donner à chaque photo son chapitre (le livre l'emporte sur la colonne « chapitre » du tableau).
- `page` est la page du livre imprimé, reprise du sommaire du PDF final (option `--pages-imprimees`), pour le prologue, les parties et les chapitres. Sans `page`, la ligne affiche les années à droite.
- Sur le site en ligne, chaque chapitre indique « N photos dans le livre » ; sur l'ordinateur où la photothèque privée est présente, c'est un lien vers ces photos.

## Le livre « Sur le chemin de Compostelle » — `window.COMPOSTELLE`

Second livre du site (Samuel, 26/12/2026). Les deux livres s'appellent « Livre - Les mémoires de Mamili » et « Livre - Sur le chemin de Compostelle » (`LIVRES` dans `assets/js/site.js`) ; le menu de l'ordinateur les réunit sous « Les livres ».

- `livre/compostelle.html` est le sommaire, `livre/compostelle-lire.html` la lecture, avec le même script que l'autre livre (`lecture.js`, préparé par `compostelle.js`). Place de lecture, marque-pages et favoris (`compostelle-5`) sont séparés.
- `prive/compostelle.js` : `titre`, `sous_titre`, `images` (dossier des photos), `carte`, `affiche` (photo de la bannière), `tailles` ({nom: [largeur, hauteur]}) et `chapitres`, dans l'ordre du livre : `numero`, `titre`, `photos`, et pour un jour de marche `nom` (« Jour 5 »), `date`, `distance`. Une étape sans `nom` (prologue, veille, épilogue) s'affiche par son seul titre.
- `prive/compostelle-texte.js` : même format que `prive/livre-texte.js`, sans repères de page.
- `prive/compostelle/` : `<nom>.jpg` et `<nom>-mini.jpg`. Ces photos ne sont pas dans la photothèque. Elles restent sept jours dans le navigateur : pour en remplacer, changer de dossier (`images`).

## L'arbre — `window.ARBRE`

```json
{
  "racine": "antoinette-ferrer",
  "personnes": [
    {
      "id": "antoinette-ferrer",
      "prenoms": "Antoinette", "nom": "Soler", "nom_usage": "Ferrer", "surnom": "Mamie Toinette", "sexe": "F",
      "naissance": { "date": "12 mars 1923", "lieu": "Oran, Algérie" },
      "deces": { "date": "2015", "lieu": "Perpignan, France" },
      "vivant": false,
      "parents": ["marcel-soler", "rose-soler"],
      "conjoints": ["joseph-ferrer"],
      "photos": ["Antoinette Ferrer (Mamie Toinette)"],
      "bio": "…",
      "sources": ["Livret de famille"],
      "certitude": "confirmé"
    }
  ]
}
```

- `id` est permanent : ne jamais le changer une fois utilisé.
- Les enfants, les frères et sœurs se déduisent des `parents` ; il suffit d'écrire chaque lien une fois.
- `vivant: true` masque les dates de la personne.
- `photos` contient l'appellation utilisée dans la photothèque, pour le lien « Voir ses photos ».
- `certitude` : `confirmé` (un document le prouve) ou `à vérifier`. Le référentiel des identités (`REFERENTIEL - IDENTITES PERSONNES PHOTOS ANCIENNES.xlsx`) et la feuille « Noms arbre généalogique » du tableau des photos sont les points de départ naturels.

Dans l’espace famille, chaque fiche porte « Compléter ou corriger sa fiche » (`correctionsPersonne` de `assets/js/arbre.js`, avec `CorrectionPhoto.completer`) : un bouton par information (naissance, décès, famille, autre chose), un champ, « Certain » ou « Pas certain », « Envoyer ». Aucune date n’est demandée pour une personne vivante. La proposition est enregistrée dans la base des corrections avec `personne` {id, nom} et `propose` {champ, remarque}, par exemple « Naissance » et « Lieu : Oran » (voir `docs/espace-famille.md`) ; elle s’affiche sous la saisie (« Propositions de la famille ») et se tranche dans l’administration (rubrique « Arbre »). Une proposition acceptée se reporte à la main dans `prive/arbre.js`. Il n’y a pas d’envoi par e-mail de secours : si la base ne répond pas, la saisie reste.

## La voix de Mamili — `window.VOIX`

Les vraies données ne s'écrivent pas à la main : elles sont produites par `outils/catalogue_voix.py` à partir du **catalogue privé** (`prive/voix/`, jamais dans ce dépôt) :

```
prive/voix/catalogue.csv        une ligne par extrait (séparateur « ; », s'ouvre dans un tableur)
prive/voix/enregistrements.csv  une ligne par enregistrement original (A01, A02…)
prive/voix/transcriptions/      une transcription par extrait : <id>.txt
prive/audio/                    les MP3, sous le nom exact de la colonne « fichier »
```

```bash
python3 outils/catalogue_voix.py              # contrôle le catalogue, écrit prive/voix.js et prive/voix-provenance.js
python3 outils/catalogue_voix.py --verifier   # contrôle seulement
python3 outils/catalogue_voix.py --index Index_enregistrements_audio.docx              # compare avec l'index Word
python3 outils/catalogue_voix.py --index Index_enregistrements_audio.docx --appliquer  # et reporte les changements
```

- **Le numéro de chapitre est la clé** : `0` pour le prologue, `1` à `108`, vide pour un témoignage hors livre. Le titre du chapitre n'est jamais saisi : il vient de `prive/livre.json`, comme les pages du livre imprimé. Les pages de l'index Word ne sont pas reprises. Version de référence de l'index (décision du 24/11/2026) : celle qui cite les pages du livre imprimé, « Index_enregistrements_audio_Memoires_Mamili - référence (pages du livre imprimé).docx » ; la version d'origine citait les pages du PDF du 22/11 (2 à 12 pages d'écart) et reste sur le Drive sans modification. C'est la version de référence qu'on complète et qu'on passe à `--index`.
- `type` : `livre` (la scène est dans le livre), `complément` (détail ou rapprochement oral), `version à vérifier` (divergence à garder), `hors livre`. On ne transforme pas un complément en concordance certaine.
- `statut` : `monté` ou `exclu` (avec `motif_exclusion`). Les extraits exclus restent dans le catalogue pour la traçabilité mais ne s'affichent pas.
- `coupes` : les portions conservées dans l'original, séparées par « + ». `note_montage` signale une retouche (raccourci…) ; ces extraits ne sont jamais modifiés par la reprise de l'index.
- `personnes`, `lieux`, `divergences` : valeurs séparées par « | ».
- Contrôles : identifiants, fichiers et identifiants Drive uniques ; chapitre présent dans le sommaire et cohérent avec le type ; coupes lisibles ; enregistrement connu ; transcription et résumé présents ; MP3 présent, décodable, de durée conforme (± 1,5 s), sans doublon, sous 25 Mio ; MP3 non référencés. Rapport : `prive/voix/rapport-controles.md`. En cas d'erreur, `prive/voix.js` n'est pas modifié. Deux lancements identiques donnent le même fichier.
- La reprise de l'index se fait par l'identifiant Drive du MP3 : nouveaux extraits ajoutés (type, fichier, résumé et transcription à compléter), titres, chapitres et coupes changés listés, extraits disparus signalés sans être supprimés.

Format produit (modèle 2) :

```json
{
  "modele": 2, "mode": "prive",
  "extraits": [
    {
      "id": "audio-006", "titre": "…",
      "chapitre": { "numero": 1, "titre": "titre repris du sommaire" },
      "type": "livre",
      "enregistrement": { "code": "A13", "titre": "…", "fichier": "….m4a", "par": "…", "drive_id": "…", "transcription": "…", "note": "…" },
      "coupes": ["00:29,55–03:28,08"], "debut": "00:29,55", "fin": "03:28,08", "duree": "2:59",
      "fichier": "Chapitre_001_….mp3", "drive_id": "…",
      "resume": "…", "transcription": "Mamili : …\nCathy : …", "note_transcription": "…",
      "personnes": ["…"], "lieux": ["…"], "divergences": ["…"], "notes": "…", "note_montage": "…",
      "statut": "monté",
      "audio": "prive/audio/Chapitre_001_….mp3"
    }
  ],
  "exclusions": [{ "id": "…", "titre": "…", "source": "A21", "motif": "…" }]
}
```

La page range les extraits dans l'ordre du livre (prologue, chapitres, puis « Témoignages hors livre »), affiche la page imprimée de chaque chapitre, un lien « Voir dans le livre » qui ouvre le chapitre dans la lecture (`livre/lire.html#chapitre-N`, comme « Dans le livre » sur les cartes de voix d'« Au fil » ; demande de Samuel du 8/12/2026), des boutons par type, la recherche dans les titres, résumés et personnes, l'écart avec le livre, et, pour l'administrateur seulement, la transcription et un volet « D'où vient cet extrait » (enregistrement, fichier original, passage retenu, transcription d'origine, liens Drive). Depuis le 30/11/2026, ces renseignements ne sont plus dans `prive/voix.js` : `catalogue_voix.py` (et l'assemblage, quelle que soit la version de `voix.js`) les écrit dans `prive/voix-provenance.js` (`window.VOIX_PROVENANCE`, par identifiant d'extrait), que l'espace famille ne remet qu'à l'administrateur (`functions/_middleware.js`, route ajoutée à `_routes.json` ; jamais mis en cache) ; la page ne le demande que si `/api/corrections/etat` confirme le rôle. Sur l'ordinateur de Samuel, le volet s'affiche si le fichier est présent ; l'exemple fictif du site public garde le volet. Sans `audio`, elle affiche « Fichier audio en cours de transfert ». Le sommaire du livre renvoie vers les extraits de chaque chapitre, du prologue et des témoignages hors livre. L'ancien format (modèle 1, sans `type` ni `coupes`) reste lisible.

**Transcriptions réservées à l'administrateur** (décision de Samuel, V2 du 23/12/2026). `transcription`, `note_transcription`, `notes` et les écarts qui discutent la transcription ne sont plus dans `prive/voix.js` : `catalogue_voix.py` et l'assemblage les écrivent dans `prive/voix-transcriptions.js` (`window.VOIX_TRANSCRIPTIONS`, par identifiant), que le serveur ne remet qu'à l'administrateur. La liste `exclusions` est publiée vide : titres et motifs des enregistrements écartés restent dans le catalogue. La recherche des membres trouve quand même un mot prononcé, par `/api/voix/recherche`, qui ne renvoie que des identifiants. Pour des données déjà publiées : `python3 outils/catalogue_voix.py --separer-transcriptions --prive <dossier>` (une seule fois).

On garde toujours trois choses distinctes : l'original intact, le montage de consultation (`audio`) et la transcription.

## Les archives — `window.ARCHIVES`

```json
{
  "types": { "acte": "Actes d'état civil", "lettre": "Lettres", "papier": "Papiers de famille",
             "article": "Articles de presse", "carte": "Cartes et plans" },
  "documents": [
    {
      "id": "…", "type": "acte", "titre": "…",
      "date": { "libelle": "11 mai 1946", "annee": 1946 }, "lieu": "…",
      "personnes": ["…"], "chapitre": { "numero": 5, "titre": "…" },
      "source": "…", "description": "…", "droits": "Usage familial",
      "apercu": "prive/archives/apercus/….jpg", "fichier": "prive/archives/….pdf"
    }
  ]
}
```

`droits` rappelle ce qui peut être montré (un article de presse n'appartient pas à la famille).

**Collections** (depuis le 30/11/2026) : `collections` regroupe les documents d'une même série, par exemple
`"echo-oran": { "titre": "L'Écho d'Oran", "description": "…", "source": "…" }`. Un document s'y rattache par
`"collection": "echo-oran"` et peut ajouter : `date.iso` (`"1948-12-12"`, pour ranger par jour), `rubrique` et `page`,
`synthese` (affichée sur la fiche), `lien` (`{ "url": "https://gallica.bnf.fr/ark:/…", "libelle": "Lire sur Gallica" }`,
l'original en ligne), `fichier` et `fichier_libelle` (le numéro téléchargé, dans `prive/archives/<collection>/`),
`transcription` et `note_transcription`. La page affiche un bouton par collection ; `archives/index.html?collection=echo-oran`
ouvre directement la collection, rangée par date. La recherche de la rubrique et la recherche générale lisent aussi la
synthèse et la transcription. Pour L'Écho d'Oran : transcrire l'article seul (pas toute la page), signaler les lectures
incertaines dans `note_transcription`, garder la mention « Source gallica.bnf.fr / BnF ».

## Les films — `window.FILMS`

```json
{
  "films": [
    {
      "id": "…", "titre": "…", "date": { "libelle": "été 1956", "annee": 1956 }, "lieu": "…",
      "evenement": "Mariage de …", "inconnus": 2,
      "support": "Super 8", "duree": "3 min 40", "statut": "à numériser | numérisé",
      "personnes": ["…"], "chapitre": { "numero": 7, "titre": "…" },
      "fichier": "prive/films/….mp4", "affiche": "prive/films/….jpg"
    }
  ]
}
```

Format de consultation conseillé : MP4 (H.264/AAC).
`affiche` (facultatif) : image montrée avant la lecture (sans elle, l'écran reste noir sur iPhone).

**Description et séquences : données internes** (choix de Samuel, 6/12/2026). Les films sont des extraits courts,
regardés surtout sur téléphone : la page ne montre ni description ni séquences, la recherche ne les lit pas et
« Au fil » non plus, même si `description` ou `sequences` se trouvent encore dans les données. Elles se rangent
dans le référentiel Excel de la vidéothèque (colonne « Description »), pas dans `prive/films.js`.
Contrôlé par `controler_films` (`tests/navigateur/test_pages.py`) : les films d'exemple gardent exprès une
description et des séquences, qui ne doivent jamais apparaître.

**Fiche d'un film** (depuis le 1/12/2026, allégée le 6/12/2026), sur le modèle de celle d'une photo : sous le
titre, Date, Lieu, Événement, « Dans le film » (personnes, écrites comme dans la photothèque et affichées sous
leur nom retenu par `assets/js/identites.js`, chaque nom ouvrant ses photos ; `inconnus` = nombre de personnes
à identifier) et, s'il y a lieu, Dans le livre. Support et durée ne s'affichent plus (le lecteur donne la durée).
Date, lieu, événement et personnes restent affichés quand ils manquent (« Non renseigné », « Personnes à
identifier ») pour inviter à compléter. Puis **« Proposer une correction »** : la même fenêtre que pour les photos (`assets/js/correction-photo.js`,
`ouvrir(film, photosEtFilms, { type: "film" })`), qui charge `prive/photos.js` à la première ouverture
pour suggérer noms, lieux et événements ; la proposition est enregistrée avec `film` {id, titre}
(`GET /api/corrections?film=<id>`), s'affiche sous le film, sur `participer/corrections.html` et dans
l'administration (rubrique « Films »). Les corrections retenues se reportent à la main dans
`prive/films.js`.

**Films longs hébergés dans Cloudflare R2** (depuis le 3/12/2026, choix de Samuel) : Cloudflare Pages refuse
les fichiers de plus de 25 Mio, soit environ 1 min 15 de vidéo de caméscope. Les films exportés par la vidéothèque
(kit, dossier `04-Films-valides`) sont donc rangés dans le compartiment R2 `films-famille`, relié au projet Pages
sous le nom `FILMS`, et lus à l'adresse `prive/videos/<clé>` : `"fichier": "prive/videos/VHS001-S001.mp4"`. La clé
est le nom court donné par le kit (`VHS001-M001-S001_00-00-00_00-03-49.mp4` → `VHS001-S001.mp4`, colonne « Clé R2 »
du référentiel). La lecture passe par `functions/prive/videos/[[chemin]].js` : session Access revérifiée, requêtes
partielles (`Range`, indispensables sur iPhone et pour avancer dans le film), cache navigateur de 7 jours. Envoi
depuis `/administration/films` (administrateur seulement, voir `docs/espace-famille.md`). Les affiches restent de
petites images JPEG dans `prive/films/` (ou dans R2 sous `VHS001-S001.jpg`). Les films déjà publiés gardent leur identifiant
et leur fichier.

Préparer une vidéo courte (sans R2) : moins de 25 Mio, réglages employés pour « 1997-08-23 - Toulouse.mov »  (MPEG-2 352×576 entrelacé, VHS) :
désentrelacement, bords et bas de l'image recadrés, léger débruitage, H.264 704×532 à 25 images/s en deux
passes à 2,6 Mbit/s, AAC 128 kbit/s, `+faststart` (lecture avant la fin du téléchargement).

```sh
VF="crop=344:568:4:0,bwdif=mode=send_frame:parity=tff,hqdn3d=3:2:4:3,scale=704:532:flags=lanczos,setsar=1"
X="-c:v libx264 -preset slow -b:v 2600k -maxrate 4000k -bufsize 6000k -profile:v high -pix_fmt yuv420p -g 50"
ffmpeg -i source.mov -map 0:v:0 -vf "$VF" $X -pass 1 -an -f null /dev/null
ffmpeg -i source.mov -map 0:v:0 -map 0:a:0 -vf "$VF" $X -pass 2 -c:a aac -b:a 128k -movflags +faststart prive/films/AAAA-MM-JJ-lieu.mp4
ffmpeg -ss 9 -i prive/films/AAAA-MM-JJ-lieu.mp4 -frames:v 1 -q:v 4 prive/films/AAAA-MM-JJ-lieu.jpg
```

Vérifier d'abord l'entrelacement (`-vf idet`) et les bords à recadrer (`cropdetect`). Les films sont mis en
cache sept jours par le navigateur, comme les photos et les enregistrements.

## Au fil des souvenirs — page `au-fil/`

Fil sans fin, tiré au hasard dans tout l'espace famille (onglet « Au fil », entre Films et Participer, et première rubrique de l'accueil ; absent du site public, qui n'a qu'une page de présentation). Ajouté le 1/12/2026, en même temps que le lien « Site public » quittait le menu de l'espace famille.

- **Contenus** : photos (avec image), films, recettes, extraits de la voix de Mamili, passages du livre, documents des archives. L'arbre n'y figure pas (choix de Samuel).
- **Mélange** : chaque genre a sa file mélangée ; le genre de la carte suivante est tiré selon un poids (photos 4, recettes 2, voix 2, livre 2, films 1, archives 1), jamais deux fois le même de suite tant qu'il reste d'autres genres. Les photos favorites (×3) et celles qui ont une légende, des notes ou des personnes passent plus souvent devant ; celles sans date un peu moins. Chaque élément n'apparaît qu'une fois par fil ; à la fin, « Vous avez tout parcouru » et « Recommencer au hasard ».
- **Défilement** : 6 cartes, puis 6 autres à l'approche du bas (IntersectionObserver ; bouton « Voir la suite » sinon). Images en `loading="lazy"`, voix et films en `preload="none"`, une seule lecture à la fois.
- **Films qui démarrent seuls** (choix de Samuel, 6/12/2026, surtout pour le téléphone) : un film se lance quand sa vidéo est aux trois cinquièmes à l'écran et se met en pause dès qu'elle en sort, ou quand la page passe en arrière-plan (reprise au retour). Son coupé au démarrage, seule façon que les navigateurs autorisent ; un grand bouton « Activer le son » sur la vidéo le rétablit, et les films suivants démarrent alors avec le son quand le navigateur l'accepte (sinon sans, et le bouton revient). Couper le son avec les commandes du lecteur vaut aussi pour la suite. Pas de démarrage automatique pendant l'écoute d'un extrait de la voix, pour un film déjà vu jusqu'au bout, ni quand l'appareil demande moins d'animations (`prefers-reduced-motion`) ou d'économiser les données (`saveData`) ; la pause en sortant de l'écran reste. Contrôlé par `controler_lecture_auto` (`tests/navigateur/test_pages.py`, lecteur simulé).
- **Photos à compléter** (V2) : quand c'est le tour d'une photo, 15 % de chances d'en choisir une à qui il manque une date, un lieu ou un nom, et jamais plus d'une sur huit cartes (`UTILES`, en tête de `au-fil.js`). La saisie est dans la carte (`CorrectionPhoto.completer`), avec les avis attendus sur les propositions et les dates approximatives ; rien ne s’ouvre. Une information déjà proposée n’est pas redemandée.
- **Boutons** : Tout, ou un seul genre (avec leur nombre) ; `?genre=photos|films|recettes|voix|livre|archives` ouvre directement un genre. « Mélanger » tire un nouveau fil.
- **Retour** : l'ordre dépend d'une graine gardée pour l'onglet (`SITE.suivrePage`, clé `memoires-reperes`) ; au retour d'une fiche, ou par la barre du bas, le même fil est reconstruit à la même hauteur. « Mélanger » donne un nouveau fil ; une nouvelle visite aussi (voir docs/ergonomie.md, « Retour et repères »).
- **Cartes** : photo (date, lieu, événement, personnes en nom court — « Mamili », « Marie-Jo » — avec le nom complet au survol et le lien vers leurs photos, légende, « Au dos », lien vers la fiche et vers le chapitre) ; film (lecteur avec affiche) ; recette (photo du plat ou fiche manuscrite, de qui, tradition, six premiers ingrédients, note) ; voix (résumé, lecteur, chapitre) ; livre ; archives (collection, synthèse, transcription). Les corrections acceptées par la modération sont appliquées aux photos et aux films (`corrections-validees.js`).
- **Livre** : tant que `prive/livre-extraits.js` est vide, une carte par chapitre (partie, titre, années, page, une photo du chapitre, liens vers ses photos et ses extraits de voix). Avec des passages, une carte par passage (citation, chapitre, renvois).

### Passages du livre — `window.LIVRE_EXTRAITS` (`prive/livre-extraits.js`, privé)

```js
window.LIVRE_EXTRAITS = {
  "modele": 1, "mode": "prive", "source": "Livre final - VERSION FINALE.docx", "genere_le": "2026-12-01T16:00:00",
  "extraits": [
    { "id": "livre-ch007-1", "chapitre": { "numero": 7, "titre": "Mes parents, je les ai beaucoup aimés" }, "texte": "…", "page": 38 }
  ]
};
```

- Générés depuis le fichier Word du livre : `python3 outils/extraits_livre.py "Livre final - VERSION FINALE.docx"` (options `--par-chapitre 3`, `--sommaire`, `--sortie`). L'outil repère le titre de chaque chapitre d'après `prive/livre.json` (le sommaire du début du Word est ignoré), écarte titres, légendes et paragraphes trop courts, s'arrête aux annexes ou remerciements, puis retient dans chaque chapitre deux passages de 280 à 750 caractères (paragraphes entiers ou phrases entières), répartis du début à la fin, en préférant les passages à la première personne. Il signale les chapitres introuvables ou sans passage. Le Word n'est pas modifié.
- `page` est facultatif : avec `--texte prive/livre-texte.js` (texte de lecture portant les pages, voir plus bas), l'outil note la page imprimée où commence chaque passage. `texte` peut contenir des sauts de ligne entre paragraphes.
- Dans le fil, « Lire la suite » ouvre le chapitre à l'endroit du passage (`livre/lire.html#chapitre-7&passage=…`).
- Le fichier est copié dans l'espace famille par `preparer_espace_famille.py` (comme `livre.js`, il reste en ligne si l'ordinateur n'en a pas) ; sans fichier, un jeu vide est publié. Relire les passages avant de publier : on peut supprimer ceux qu'on ne veut pas voir dans le fil.

## Le livre raconté en images — page `livre/raconte.html`

Demande de Samuel du 23/12/2026. Les extraits audio s'enchaînent dans l'ordre des chapitres, avec les photos en diaporama (`assets/js/raconte.js`). Aucune donnée supplémentaire : la page lit `window.LIVRE`, `LIVRE_TEXTE`, `VOIX` et `PHOTOTHEQUE`, avec les corrections acceptées. Les règles sont dans `assets/js/recit.js`, sans affichage, pour servir aussi à l'application télé :

- extraits de type « livre » et « complément » qui ont un fichier audio ;
- photos rattachées au chapitre par le livre (texte, sommaire, titre de chapitre écrit sur la photo), même sans date ;
- autres photos **seulement si elles sont datées** dans les années du chapitre : même événement, ou même mois avec une même personne ; puis, si le chapitre en manque, photos de l'époque où l'on voit la narratrice ou une de ces personnes ;
- de 9 à 25 secondes par photo selon la durée du son ; tirage au sort à chaque écoute, les photos pas encore vues d'abord (mémoire dans le navigateur) ;
- pour un chapitre sans aucune de ces photos (le prologue, par exemple), des photos datées de Mamili, jamais celles que le livre rattache à un autre chapitre ;
- le titre du chapitre reste affiché tant qu'aucune photo n'est prête. On ouvre la page depuis l'accueil, « Le livre » et « La voix de Mamili ». L'écoute reprend où elle s'était arrêtée.

## Lire le livre — page `livre/lire.html`, `window.LIVRE_TEXTE` (`prive/livre-texte.js`, privé)

Le texte intégral du livre, chapitre par chapitre (`assets/js/lecture.js`). Sur le site public, la page présente seulement la lecture.

- **Chapitre** : partie, numéro, titre, années, page du livre ; encadré « Mamili raconte ce chapitre » avec les extraits de sa voix (lecteurs) ; texte (alinéas, italiques, vers et lettres, signature, intertitres) ; puis, après le texte (V2), les photos du chapitre avec numéro, date et lieu, et lien vers leur fiche ; chapitres précédent et suivant ; liste de tous les chapitres et champ « Page du livre ».
- **Adresses** : `#chapitre-12` ; `#chapitre-12&q=mot` (mots surlignés, depuis la recherche générale) ; `#chapitre-12&passage=…` (depuis « Au fil ») ; `#page-352` (page du livre imprimé : le repère exact quand le texte porte les débuts de page, sinon le chapitre qui la contient) ; `#reprendre`.
- **Affichage** (V2) : fond clair, sépia ou nuit, taille, interligne, police et marque-pages, gardés sur l'appareil (`assets/js/liseuse.js`, voir `docs/ergonomie.md`).
- **Reprise** : le chapitre et la position de lecture sont gardés sur l'appareil (`localStorage`, clé `memoires-lecture-livre`). Le sommaire (`livre/index.html`) propose « Lire le livre », « Reprendre : chapitre … », « Aller à la page » et un lien « Lire » par chapitre.
- **Recherche générale** : le texte intégral de chaque chapitre est indexé ; le résultat ouvre la lecture avec les mots trouvés surlignés.

```js
window.LIVRE_TEXTE = {
  "modele": 1, "mode": "prive", "source": "Livre final … Mise en forme finale 3.docx", "pages": true,
  "chapitres": [
    { "numero": 1, "titre": "…", "page": 21, "blocs": [
      ["p", [{ "p": 21 }, "L’histoire commence avec ", { "i": "Papaito" }, "…"]],
      ["photo", ["P0657"]],
      ["page", 24],
      ["l", "« Je suis chrétien,\nVoilà ma gloire… »"]
    ] }
  ]
};
```

- Blocs : `p` paragraphe ; `l` vers, lettre ou citation en retrait (retours à la ligne gardés) ; `h` intertitre ; `r` ligne calée à droite (signature, date) ; `c` ligne centrée (légende d'une photo hors photothèque) ; `s` séparateur ; `photo` numéros de la photothèque ; `page` début d'une page imprimée qui commence par une photo. Contenu : une chaîne, ou une liste de chaînes, `{"i": "…"}` (italique) et `{"p": 352}` (début de la page 352).
- **Fabrication** (le Word donne la structure exacte, le PDF imprimé les pages) :
  ```
  pip install pdfplumber                       # seulement pour lire le PDF
  python3 outils/texte_livre_pdf.py "Livre final - VERSION FINALE.pdf" --sortie /tmp/texte-pdf.js
  python3 outils/texte_livre.py "Livre final -v2026_11_15 - Mise en forme finale 3.docx" --pages /tmp/texte-pdf.js
  python3 outils/extraits_livre.py "Livre final -v2026_11_15 - Mise en forme finale 3.docx" --texte prive/livre-texte.js
  ```
  `texte_livre.py` (bibliothèque standard) découpe le Word par chapitre d'après `prive/livre.json`, retire numéros, années et pages de partie, garde italiques et retours à la ligne, classe les paragraphes par style (vers, lettre, légende) et alignement, repère les photos par leur légende (« P0123 », « P0832 P0035 »), ignore les révisions supprimées et le sommaire du Word. `texte_livre_pdf.py` (exception : module pdfplumber) reconstitue le même texte depuis le PDF : chapitres d'après leur page de début, texte courant seul (police Century Schoolbook), paragraphes par l'alinéa, exposants rattachés, mots composés coupés en fin de ligne recollés. Avec `--pages`, les débuts de page du PDF sont reportés dans le texte du Word (comparaison caractère par caractère). Le 2/12/2026 : textes identiques pour 108 chapitres sur 109 (le 109ᵉ diffère d'une date que le PDF place dans l'en-tête), 353 débuts de page reportés sur 354.
- Le fichier est copié dans l'espace famille par `preparer_espace_famille.py` (il reste en ligne si l'ordinateur n'en a pas ; sans fichier, un jeu vide est publié).

## Questions à la famille — page `questions/`

Aucun fichier de données : tout est dans la base (tables `questions` et `reponses_questions`, créées par `functions/api/questions/`). Une question : `texte`, `precision`, `sujet` (`{type: "photo" | "personne", id, titre}` ou rien), `choix` (réponses proposées), `libre` (réponse écrite permise), `statut` (`à valider`, `publiée`, `close`, `écartée`). Les vraies questions ne sont jamais écrites dans ce dépôt, ni dans `prive/` : une question non validée ne doit être lue par personne. Règles d'usage : `docs/ergonomie.md`.

## Favoris — page `favoris/` (V2)

Le bouton cœur « Favoris » est en haut à droite des informations de chaque photo, film, enregistrement, chapitre, recette, archive et personne (`assets/js/favoris.js`). La page réunit les favoris de la personne connectée, avec des boutons par genre et le retrait direct. Ils suivent le compte d'un appareil à l'autre et ne sont visibles que de leur auteur et de l'administrateur (voir `docs/espace-famille.md`). Rien n'en est tiré pour le fil des autres.

## Arbre, recettes et archives : ce que la V2 ajoute

- **Arbre** : une fiche par personne avec ses photos, films, enregistrements et recettes, seulement quand le lien est établi dans les données ; les dates des personnes vivantes restent masquées.
- **Recettes** : une fiche qui n'a ni ingrédients ni préparation n'est montrée nulle part (page Recettes, « Au fil », accueil, recherche, arbre, favoris : `SITE.recettesRemplies`, demande de Samuel du 26/12/2026) ; elle reste dans `prive/recettes.js` et paraît dès qu'elle est remplie. Boutons « À cuisiner », « Toutes », « À compléter » et par catégorie ; ingrédients à cocher ; mode cuisine (très grand texte, écran gardé allumé quand l'appareil le permet).
- **Archives** : le visuel ouvre le document d'origine, où l'on agrandit avec les gestes de l'appareil.

## Participer

Le formulaire envoie la contribution **par e-mail à Samuel**, avec ses pièces jointes, grâce à FormSubmit (service gratuit, sans compte, qui relaie le formulaire vers une adresse e-mail et ne conserve pas les fichiers).

- Types proposés : mettre un nom sur un visage, corriger une date ou un lieu, raconter un souvenir, envoyer des photos, envoyer un document.
- Types (depuis le 1/12/2026) : raconter un souvenir, envoyer des photos, envoyer un document, **proposer une recette**. « Mettre un nom sur un visage » et « Corriger une date ou un lieu » ont été retirés : les corrections se font avec « Proposer une correction » sur la fiche de chaque photo, film ou personne de l'arbre. `?type=recette` ouvre directement la recette (lien « Proposer une recette » de la page Recettes) ; `?photo=P0123` pré-remplit encore la référence.
- Champs : photo ou document concerné (sauf recette), message, « Certain » ou « Pas certain » (souvenir), prénom et nom, **e-mail ou téléphone** (au moins l'un des deux).
- Recette : les champs du carnet (`prive/recettes.js`) — nom (obligatoire), autres noms, catégorie (les 11 catégories du carnet, ou « Je ne sais pas » → « Recettes à identifier »), tradition (« Je ne sais pas » → « À confirmer »), transmise par, portions, ingrédients et préparation (une ligne chacun ; au moins l'un des deux, ou une photo), d'où elle vient et précision, souvenir ou astuce (le message), photo de la fiche manuscrite ou du plat. L'e-mail contient ces champs et « Recette : données pour le site », la même chose en JSON (`titre`, `alias`, `categorie`, `origine`, `personne`, `portions`, `ingredients`, `preparation`, `note`, `source`, `detailSource`, `proposee_par`) à reporter dans `prive/recettes.js`.
- Pièces jointes : jusqu'à 10 fichiers (photos ou PDF), **10 Mo au total** (limite de FormSubmit). Les photos de plus de 2,5 Mo sont réduites à 3 000 pixels de côté (JPEG) dans le navigateur avant l'envoi ; chaque fichier part dans son propre champ.
- Après l'envoi : retour direct sur `participer/merci.html`. La vérification anti-robot de FormSubmit (reCAPTCHA) est **désactivée** (`<input type="hidden" name="_captcha" value="false">` dans `participer/index.html`), à la demande de Samuel, le lien circulant peu. Le champ piège `_honey` reste en place. En cas de messages indésirables ou d'envois perdus, supprimer cette ligne pour réactiver la vérification.
- Repli : « Préférer copier le message » prépare le texte à envoyer soi-même (sans les fichiers).
- Les coordonnées saisies sont gardées sur l'appareil de la personne (stockage local du navigateur) pour la prochaine fois ; rien n'est enregistré sur le site.

**Réglages** (en tête de `assets/js/participer.js`, objet `ENVOI`) : l'adresse de destination, la limite de taille, le seuil de réduction des photos.

**Mise en service (une fois)** : au tout premier envoi, FormSubmit écrit à l'adresse de destination pour demander une confirmation. Il faut cliquer sur le lien d'activation ; les messages arrivent ensuite directement. FormSubmit fournit alors une chaîne aléatoire : la mettre à la place de l'adresse dans `ENVOI.destinataire` masque l'adresse e-mail dans le code du site.

Les contributions en ligne avec comptes et modération viendront plus tard ; elles seront stockées à part des imports.

## Recherche générale

Le bandeau des pages privées ouvre `recherche/index.html`. La page cherche dans les catalogues déjà consultables par toute la famille : sommaire et texte du livre, photos, enregistrements, arbre, recettes, archives et films. Elle écarte les photos retirées, les audios exclus et les dates masquées par l’arbre. Les termes sont traités dans le navigateur et conservés dans le fragment de l’adresse, après `#`, pour revenir à la recherche. Seule exception (V2) : les mots d’au moins trois lettres sont aussi envoyés à `/api/voix/recherche`, sur le site lui-même, pour retrouver un enregistrement où ils sont prononcés ; le résultat le dit sans montrer de texte. Les résultats ouvrent la fiche, le chapitre, la transcription ou le film correspondant.

La recherche rapproche les accents, les variantes courantes de pluriels et les noms de l’arbre lorsque le nom de naissance, le nom d’usage ou le surnom identifient une seule fiche. En l’absence de résultat, elle essaie aussi les orthographes proches. Les fiches de l’arbre et leurs appellations photographiques alimentent le référentiel commun. Le fichier privé facultatif `prive/identites.js` définit `window.NOMS_FAMILLE`. Les clés sont les identifiants de l’arbre, ou un identifiant `ref-…` pour une personne absente de l’arbre. Chaque entrée peut définir un `nom` d’affichage et une liste `alias` de variantes confirmées. La recherche générale, la photothèque, l’arbre et les recettes utilisent ce référentiel.

Règles (N03, 30/11/2026) :
- le `nom` affiché est le nom de la personne dans Photos (export en ligne), décision de Samuel ; les autres formes (livre, MyHeritage, arbre, tableau, surnoms, anciennes formes de Photos) vont dans `alias` ;
- une variante n’est utilisée que si elle désigne une seule personne : une variante partagée (homonymes, « Jojo »…) ne rattache rien ; ne jamais ajouter une variante qui rendrait ambiguë une correspondance existante ;
- le prénom seul d’une fiche sans nom de famille (« Marie ») ne rattache rien ; ses surnoms et ses alias confirmés comptent ;
- sur la fiche de l’arbre, les surnoms déjà présents dans le nom affiché ne sont pas répétés, et le lien « Voir ses photos » utilise le nom confirmé quand la fiche n’a pas d’appellation photographique (`IDENTITES.nomConfirme`) ;
- les rapprochements que le référentiel du Drive signale « à vérifier » ne sont pas ajoutés tant que Samuel ne les a pas confirmés.

Le fichier est construit hors du dépôt public (il contient des noms) ; sa version de référence est celle du dépôt privé `espace-famille`. Avant un assemblage complet sur le Mac, s’assurer que `prive/identites.js` du Mac est cette version (le script prend d’abord celui de l’ordinateur). Le classeur d’identités et les alias utilisés par l’import restent les sources des données photographiques. Un groupe de synonymes supplémentaire (p. ex. anciennes appellations de lieux) peut être fourni en JSON.

Pour ajouter le texte intégral, partir du PDF définitif approuvé pour l’espace famille. Placer une copie dans `prive/livre.pdf` et extraire son texte en conservant les séparateurs de pages. Le fichier `prive/recherche-complements.js` qui en résulte reste privé :

```bash
pdftotext -enc UTF-8 prive/livre.pdf prive/livre-pages.txt
python3 outils/indexer_livre.py prive/livre-pages.txt
```

Le résultat ouvre la bonne page du PDF. Si les folios imprimés suivent un décalage constant **vérifié**, `--decalage D` indique `folio imprimé − numéro de page PDF`. L’option `--alias prive/alias-recherche.json` ajoute les groupes de synonymes. Elle peut aussi être utilisée seule, sans texte de PDF. Vérifier les limites Cloudflare Pages avant d’ajouter le PDF.

La recherche porte sur les catalogues du tronc commun. Les corrections, enquêtes et futurs contenus réservés à certains groupes nécessiteront un filtrage côté serveur avant de pouvoir être recherchés.
