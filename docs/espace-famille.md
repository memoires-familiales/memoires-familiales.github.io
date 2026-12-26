# L'espace famille : le site complet, réservé aux proches

Le site public (<https://memoires-familiales.github.io/>, adresse du QR code du livre) reste la porte d'entrée : accueil, présentation des rubriques et formulaire. Le sommaire du livre, les photos, les enregistrements et les documents de la famille sont dans une **copie du site** publiée par Cloudflare Pages et protégée par **Cloudflare Access** : seules les adresses e-mail inscrites peuvent l'ouvrir, avec un code reçu par e-mail (valable 10 minutes, utilisable une fois).

```
dépôt public  memoires-familiales.github.io  ──►  GitHub Pages      (tout le monde)
                     │
     code : automatisation horaire du dépôt privé (preparer_espace_famille.py --code-seulement)
     données : outils/preparer_espace_famille.py  (+ dossier prive/ de l'ordinateur)
                     ▼
dépôt PRIVÉ   memoires-familiales/espace-famille  ──►  Cloudflare Pages + Access  (famille)
```

Offres gratuites : Cloudflare Access jusqu'à 50 utilisateurs ; Cloudflare Pages jusqu'à 20 000 fichiers par site et 25 Mio par fichier. Cloudflare demande une carte bancaire à l'inscription de Zero Trust, même pour l'offre gratuite, sans la débiter.

## Mise en place (une fois)

**1. GitHub : le dépôt privé**
- Créer le dépôt `espace-famille` dans l'organisation memoires-familiales, en **Private**, sans README.
- Paramètres de l'organisation → GitHub Apps → Claude → Configure → Repository access : ajouter `espace-famille`.

**2. Premier envoi, sans données**
`python3 outils/preparer_espace_famille.py --sortie ../espace-famille --sans-donnees`, puis `git add -A`, `git commit`, `git push` dans `../espace-famille`. Rien de la famille n'est envoyé tant que la protection n'est pas vérifiée.

**3. Cloudflare Pages**
- Créer un compte sur dash.cloudflare.com (activer la double authentification).
- Workers & Pages → Create → Pages → Connect to Git : autoriser Cloudflare sur le seul dépôt `espace-famille`.
- Nom du projet (il donne l'adresse `<nom>.pages.dev`), Framework preset : None, Build command : vide, Build output directory : `/`. Save and Deploy.

**4. Cloudflare Access**
- Zero Trust : choisir un nom d'équipe et l'offre Free.
- Projet Pages → Settings → General → Access policy → Enable (protège les aperçus).
- Zero Trust → Access → Applications → l'application créée : ajouter le domaine de production `<nom>.pages.dev` ; règle « Famille » : Allow, Include → Emails (une adresse par proche) ; méthode de connexion One-time PIN ; durée de session : 1 mois.
- Vérifier en navigation privée : l'adresse doit afficher la page de connexion de Cloudflare.

**5. Données et lien**
- `python3 outils/preparer_espace_famille.py --sortie ../espace-famille`, puis commit et push. `--rubriques voix,photos` choisit les données publiées (par défaut celles de `prive/espace-famille.json`, sinon la voix seule) ; les autres rubriques reçoivent un jeu vide, pour que les exemples fictifs n'apparaissent pas. Garde-fou : si une rubrique déjà en ligne (la voix, par exemple) devait être remplacée par un jeu vide, parce qu'elle n'est pas choisie ou que `prive/` ne l'a pas sur cet ordinateur, le script s'arrête ; `--vider` confirme que c'est voulu.
- Dans `assets/js/site.js`, renseigner `ADRESSE_ESPACE_FAMILLE` : le site public affiche alors « Espace famille » dans le menu.

## Au quotidien

- **Code** : rien à faire. À chaque envoi sur `main`, l'automatisation « Tests » du dépôt public lance les contrôles (`tests/lancer.py` : confidentialité, fonctions Cloudflare, pages dans Chromium) et, s'ils passent tous, avance la branche `teste`. Toutes les heures, l'automatisation « Code du site public » du dépôt privé (`.github/workflows/code-public.yml`, copie de référence `outils/espace-famille-code-public.yml`) recopie le code de cette branche `teste` avec `preparer_espace_famille.py --code-seulement` : un code en échec n'arrive jamais à la famille. S'il y a une différence, elle pousse un commit ; Cloudflare Pages redéploie. Elle ne télécharge ni les photos ni les enregistrements, ne touche jamais à `prive/` (le script le vérifie, l'automatisation aussi) ni à `.github/`. Pour l'appliquer tout de suite : dépôt `espace-famille` → Actions → « Code du site public » → Run workflow. Coût : environ une minute par heure, dans les 2 000 minutes mensuelles gratuites de GitHub pour les dépôts privés (sans moyen de paiement, l'automatisation s'arrête simplement si le quota était dépassé).
- **Données** (photos, voix, arbre…) : refaire l'étape 5 (le script remet la copie à l'image du site et de `prive/`). Avant, faire `git pull` dans `../espace-famille` : l'automatisation y ajoute des commits.
- **Ajouter ou retirer un proche** : Zero Trust → Access → Applications → règle « Famille » → Emails.
- Ce que le script copie de `prive/` : le fichier de données de chaque rubrique choisie, `audio/` (voix) et `images/` (photothèque). Le catalogue de la voix (`prive/voix/`), les rapports d'import, l'historique, les tableaux de correspondance et les réglages restent sur l'ordinateur. Les photos d'exemple ne sont pas copiées.
- Le script reprend le sommaire depuis `prive/livre.js` et `prive/livre.json`. Pour retrouver ces fichiers sur un autre poste, les copier dans son dossier local `prive/` depuis le dépôt privé, ou laisser le script les reprendre du clone de sortie. (L’ancienne copie `data/livre.*` a été retirée le 30/11.)
- Les fichiers propres au dépôt privé sont conservés : `LISEZ-MOI.md`, `404.html`, `.github/`. `_headers` et `_routes.json` sont réécrits à chaque passage.
- **Mise en cache** (`_headers`, réglé le 30/11 avec Samuel) : tout est `private` (navigateur seulement, jamais de cache partagé). Pages, code et données : `no-cache`, gardés mais revérifiés à chaque visite (réponse 304 si rien n’a changé ; une session Access expirée renvoie donc à la connexion). Photos, miniatures, enregistrements, images des recettes et films : gardés 7 jours (`max-age=604800`). Contrepartie acceptée : sur un appareil partagé, les images déjà vues restent dans le cache du navigateur. L’API et l’administration (Pages Functions) gardent `no-store`.
- Le script refuse d'écrire dans le dépôt public. Le dépôt `espace-famille` ne doit jamais devenir public.
- Dans la copie, `window.ESPACE_FAMILLE = true` (ajouté en tête de `assets/js/site.js`) remplace l'avis « dossier prive de cet ordinateur » par un avis « réservé aux proches », ajoute « Au fil » (fil au hasard, voir docs/rubriques.md) et « Se déconnecter » au menu (le lien « Site public » a été retiré le 1/12/2026), affiche la recherche et masque le bouton de connexion sur l’accueil, et le nom du site porte la mention « Espace famille ».

## État au 24 novembre 2026

- Dépôt privé `memoires-familiales/espace-famille`, projet Cloudflare Pages `espace-famille` (production : `espace-famille.pages.dev`, déploiement automatique à chaque envoi sur `main`).
- Deux applications Access, règle réutilisable « Famille » (Allow, liste d'adresses e-mail, session d'un mois) : `espace-famille.pages.dev` et `*.espace-famille.pages.dev` (les adresses de chaque déploiement). Aucun chemin n'est précisé : tout le site est couvert.
- Contrôle du 24/11 : une requête sans cookie vers la page, `prive/voix.js`, `prive/photos.js`, un MP3, `data/livre.js` ou une page inexistante est redirigée vers la connexion Cloudflare, sur l'adresse de production comme sur une adresse de déploiement. `noindex` n'est qu'un complément.
- `prive/voix-provenance.js` (provenance des extraits de la voix) est réservé à l'administrateur : un autre membre connecté reçoit 403 (`functions/_middleware.js`).
- Pour refaire ce contrôle : ouvrir l'espace connecté, puis dans la console du navigateur `fetch("/prive/voix.js", {credentials: "omit", redirect: "manual"}).then(r => r.type)` doit répondre `opaqueredirect`.

## Application de l'écran d'accueil (iPhone, iPad, Android)

- **Déclaration** : `outils/preparer_espace_famille.py` ajoute à chaque page de l'espace famille `apple-mobile-web-app-capable`, l'icône et le lien vers
  `manifest.webmanifest`. Le site public ne se déclare pas application.
- **Avant iOS et iPadOS 26**, un site sans ces balises n'est qu'un raccourci vers Safari (c'était le cas jusqu'au 25/12/2026). Le réglage « Ouvrir comme app web »
  n'existe que depuis la version 26 ; avant, rien ne s'affiche, mais l'icône ouvre bien l'application.
- **Un raccourci déjà posé ne change pas** : le supprimer, puis refaire « Sur l'écran d'accueil » depuis l'espace famille.
- **Connexion** : l'application a ses propres cookies. Depuis iOS 17.2, ceux de Safari sont copiés au moment de l'ajout ; avant, un code est demandé à la
  première ouverture, puis une fois par mois. Taper le code reçu, sans toucher le lien du courriel (il ouvrirait Safari). Les réglages gardés sur l'appareil (taille du texte, lecture en cours) ne sont pas copiés.
- **Manifeste** : `crossorigin="use-credentials"` est indispensable derrière Access. Rien n'est gardé hors connexion.
- **Android** : dans Chrome, ⋮ → « Ajouter à l'écran d'accueil » → « Installer » (« Créer un raccourci » garde la barre d'adresse). Le navigateur de Samsung
  (« Ajouter la page à » → « Écran d'accueil ») n'installe un site que s'il a un service worker, d'après [son guide](https://developer.samsung.com/internet/android/web-developer-guide.html) :
  `service-worker.js`, écrit par le même script, ne garde et n'intercepte rien, et `site.js` ne l'enregistre que sur Android. Si le téléphone n'arrive pas à installer
  l'application, il pose un raccourci à la place, sans le dire.
- **Icônes d'Android** : `icone-application-192.png` et `icone-application-512.png`, propres au dépôt privé comme `apple-touch-icon.png`. Le manifeste les annonce si elles existent.
- **Appareils anciens** : voir `docs/ergonomie.md`, « iPhone et iPad anciens ».

## La base des corrections (Cloudflare D1)

**Sauvegarde** (depuis le 2/12/2026) : chaque lundi vers 4 h 17, l'automatisation du dépôt privé `memoires-familiales/sauvegardes-famille` exporte toute la base (`wrangler d1 export`), vérifie que l'export se recharge dans SQLite, le garde sous `sauvegardes/AAAA/AAAA-MM-JJ_HHMM.sql` (toutes les versions sont conservées) et note la date dans la table `sauvegardes` de la base. `/administration/membres` affiche la dernière sauvegarde, et une alerte si elle a plus de 9 jours ou si une table a perdu des lignes. Jeton : secret `CLOUDFLARE_API_TOKEN` de ce dépôt (« Sauvegarde D1 - espace famille », compte de Samuel, D1 → Modifier). Restauration : README du dépôt `sauvegardes-famille`. Sans elle, Cloudflare ne permet de revenir en arrière que sur 7 jours (Time Travel, offre gratuite).

Les corrections proposées depuis les photos, les films et les fiches de l’arbre sont enregistrées dans l’espace famille via Pages Functions et la base Cloudflare D1. Les proches continuent de proposer des corrections et de donner leur avis. L’adresse de connexion est enregistrée lorsqu’une assertion Access valide l’identifie.

**Nom de la personne connectée** (depuis le 1/12/2026) : `GET /api/corrections/etat` renvoie aussi `nom`, le prénom et le nom de la fiche de membre de l’adresse connectée (table `membres`). Quand il existe, il est affiché non modifiable dans les formulaires de correction (photos, films, arbre) et le serveur l’impose comme signature des propositions et des avis, quel que soit le nom envoyé. Sinon, le formulaire reprend le nom transmis par Google (`/cdn-cgi/access/get-identity`, connexion Google seulement), modifiable, puis le dernier nom saisi sur l’appareil. Un membre « repéré à sa connexion » n’a pas de nom tant qu’il n’est pas renseigné dans sa fiche.

Mise en place (une fois, dans le tableau de bord Cloudflare) :
1. **Storage & Databases → D1 → Create** : nom `corrections-famille` (emplacement : Europe de l'Ouest).
2. **Workers & Pages → espace-famille → Settings → Bindings → Add → D1 database** : nom de la variable `CORRECTIONS`, base `corrections-famille`, pour la production (et l'aperçu si proposé).
3. **Settings → Variables and Secrets** : configurer `ACCESS_TEAM_DOMAIN` (URL HTTPS de l’équipe Access), `ACCESS_AUDIENCE` (AUD de l’application de production) et une adresse unique dans `RESPONSABLES`. `ADMIN_CORRECTIONS_EMAIL` permet de définir explicitement le compte d’administration si nécessaire.
4. Redéployer (le prochain envoi sur le dépôt privé, ou « Retry deployment » sur le dernier déploiement) : les liaisons ne s'appliquent qu'aux nouveaux déploiements.

Les tables se créent au premier appel. Tant que la base n'est pas reliée, la fenêtre de correction envoie par e-mail (FormSubmit) et la page `participer/corrections.html` le dit.

L’[administration des corrections](https://espace-famille.pages.dev/administration/) compare la valeur sur la fiche ou à la date de la proposition avec la correction proposée. Elle permet d’accepter, de modifier puis accepter, de consigner une précision à obtenir ou de refuser. Le lot CSV ou JSON contient les corrections acceptées à reporter dans les sources. Après report et vérification, l’administrateur peut les marquer comme intégrées.

La page, la liste de modération, les exports et les décisions vérifient côté serveur la signature, l’émetteur, l’audience et la validité du jeton Access, ainsi que l’adresse de l’unique administrateur. L’historique D1 conserve les décisions, dates, motifs et versions retenues. La proposition familiale initiale reste consultable et le tableau n’écrit dans aucun fichier source.

Si la fonction n’atteint pas le service de clés Access, `ACCESS_JWKS` peut contenir une copie de secours des clés **publiques** du domaine d’équipe, sous la forme `{"keys":[…],"expire":…}`. `expire` est la date limite en millisecondes Unix. Actualiser cette copie après une rotation des clés si le service reste inaccessible.

**Corrections acceptées appliquées sur le site** (depuis le 1/12/2026) : une correction de photo ou de film « Acceptée » (`confirmée`) ou « Intégrée » (`appliquée`) s'affiche directement, sans réimport ni republication. `assets/js/corrections-validees.js` récupère `GET /api/corrections?acceptees=1` au chargement de la photothèque, des films, de la recherche et de l'arbre (nombre de photos par personne), et reporte sur les données publiées la valeur retenue (`valeur` = version retenue par la modération, sinon la proposition) : date (« 30/04/1948 » → 30 avril 1948, année, précision et tri recalculés), lieu (« ville, pays » ; précis, ville, pays), événement, personnes (remplacer, retirer, ajouter). Aucune mention n'est ajoutée sur les fiches (choix de Samuel). Garde-fou : une information n'est changée que si elle vaut encore ce qu'elle valait à la proposition (`actuel`) ; si la source a changé depuis, elle gagne. L'administration l'indique sur chaque correction acceptée (« Sur le site : correction appliquée », « la source contient déjà cette correction — elle peut être marquée intégrée », « non appliquée, la source a changé… (actuellement « … ») »), en calculant sur des copies des photos et des films. Les corrections de l'arbre (texte libre) ne sont pas appliquées : elles restent sous la fiche. Le lot CSV/JSON « à intégrer » reste là pour reporter les corrections dans Photos, le tableau ou `prive/films.js` (le livre et les prochains imports). Remettre une correction « à vérifier » ou « refusée » la retire du site. Sous les fiches, une proposition refusée n'est plus visible que par son auteur, et les boutons d'avis disparaissent une fois la proposition tranchée.

**Mes propositions** : onglet « Mes propositions » du menu, dans l'espace famille seulement (après « Participer », `assets/js/site.js`), qui ouvre `participer/corrections.html#miennes` (aussi : option « Mes propositions » de la page, lien « Suivre mes propositions » après un envoi). La page des corrections déclare `data-page="corrections"` : l'onglet en cours est « Mes propositions » quand elles sont affichées, sinon « Participer » liste les propositions de la personne connectée, avec un bilan (en attente, acceptées, non retenues), la date de décision et la version retenue quand la modération a reformulé ; jamais la note de modération. Côté API, chaque correction porte `mien` (adresse de connexion = auteur), et pour l'auteur seulement `statut_le` et `retenue` ; `?miennes=1` filtre les siennes.

Sur la page des corrections, chaque proposition est accompagnée de la **vignette** de la photo (`prive/images/miniatures/<id de la photo>.jpg`, d'après `photo.id`) ou de l'**affiche** du film (`prive/films.js`, chargé seulement s'il y a des propositions de films) ; la vignette ouvre la fiche. Pas d'image pour l'arbre.

**Retirer ma proposition** : son auteur (adresse de connexion = `auteur_email`) peut retirer une proposition « En attente » ou « En cours de vérification », avec une confirmation sur place, depuis « Mes propositions » ou sous la fiche (sur ses propres propositions, les boutons d'avis sont remplacés par ce retrait). `POST /api/corrections/<id>/retirer` ajoute à l'historique une décision « retirée » (révision suivante, note « Retirée par son auteur ») : rien n'est effacé. Une proposition déjà acceptée, intégrée ou refusée ne peut plus être retirée (409) ; une décision de l'administrateur préparée avant le retrait est refusée (révision dépassée), et une proposition retirée ne peut plus être acceptée ni recevoir d'avis. Elle disparaît des listes de la famille, y compris de « Mes propositions » ; l'administration l'affiche « Retirée par l'auteur », sans formulaire de décision, hors de « À examiner ».

Les appels utilisés par les proches sont `GET /api/corrections` (filtrable avec `?photo=…`, `?film=…`, `?personne=…`, `?acceptees=1` ou `?miennes=1`), `GET /api/corrections/etat`, `POST /api/corrections`, `POST /api/corrections/<id>/avis` et `POST /api/corrections/verifier` (avis sur une date approximative déjà affichée : `{photo, date, avis}` ; la ligne créée porte `verification: "date"` et n’a pas d’auteur). Leur liste exclut les coordonnées, notes et valeurs retenues pour la modération. Les exports réservés au compte d’administration sont disponibles en CSV ou JSON. `lot=1` sélectionne les corrections acceptées restant à intégrer.


La même base garde les questions à la famille (`questions`, `reponses_questions`) : voir `docs/rubriques.md`.

## Ce que la V2 réserve (décembre 2026)

Chaque règle est appliquée par le serveur ; les pages ne font que montrer ou cacher des boutons.

- **Propositions certaines** (`functions/_lib/confidentialite.js`) : une proposition dont l’auteur se dit certain (« J’en suis sûr(e) ») n’est visible que de lui et de l’administrateur. Pour les autres, elle n’existe pas : ni liste, ni nombre, ni avis, ni accès direct (404). Toute certitude inconnue est traitée comme privée. « Pas certain » (par défaut) reste ouverte aux avis, comme les anciennes réponses « Probable » et « À vérifier » (deux choix seulement depuis le 25/12/2026, demande de Samuel). Une fois acceptée, seule l’information retenue paraît sur la fiche. La règle vaut aussi pour les propositions déjà enregistrées ; leurs avis sont conservés, visibles de l’administrateur.
- **Auteurs cachés** (26/12/2026, demande de Samuel) : le nom de qui propose ou donne son avis n'est renvoyé que par la liste de modération (`?moderation`) et ses exports. Ailleurs, même pour l'administrateur, le serveur l'enlève ; chacun retrouve seulement ses propres propositions (`mien`) et son avis (`mon_avis`).
- **Informations déjà proposées** : le fil ne redemande pas une date, un lieu ou une personne qui a une proposition en attente. Pour ne pas trahir une proposition privée, le serveur n’envoie pas la liste, mais un tableau de cases (`attente`) partagées entre plusieurs informations, dont une partie est remplie au hasard.
- **Transcriptions des enregistrements** : dans `prive/voix-transcriptions.js`, remis à l’administrateur seulement (`functions/_middleware.js`, jamais mis en cache). `GET /api/voix/recherche?q=…` y cherche pour les membres et ne renvoie que des identifiants d’enregistrements. Les transcriptions des documents d’archives ne sont pas concernées.
- **Favoris** : `/api/favoris`, table `favoris` de la base D1 (adresse, genre, contenu, date), créée au premier appel. Chacun ne lit que les siens ; l’administrateur lit ceux de chaque membre (`?membres=1`, page Favoris). À ne pas confondre avec `favori` dans les données des photos, choix éditorial repris d’Apple Photos.
- **« Voir comme un membre »** : bouton des pages d’administration. Un cookie de session (`memoires-apercu`) fait retirer au serveur les droits d’administration et refuser tout envoi de proposition, d’avis ou de favori. Un bandeau ramène à l’administration. Le cookie ne peut que retirer des droits.
- **Appels au serveur** : au plus quatre à l’ouverture d’une page, aucun par carte ni à intervalle régulier ; le rôle est gardé 10 minutes et les favoris 15 minutes dans l’onglet. Seul le lien « télé » d’un film est demandé quand le film arrive à l’écran, sans lecture de la base.

**Mise en ligne de la V2** : `prive/voix.js` déjà publié contient encore les transcriptions. Il faut le séparer une fois, dans le même commit du dépôt privé que le code : `python3 outils/catalogue_voix.py --separer-transcriptions --prive ../espace-famille/prive`. Avant cela, la recherche fonctionne, mais les transcriptions restent dans le fichier envoyé aux membres.

## Les films dans Cloudflare R2 (depuis le 3/12/2026)

Les films de plus de 25 Mio (limite d'un fichier Cloudflare Pages) sont rangés dans Cloudflare R2, réservés à la
famille connectée. Accord de Samuel du 3/12 : R2 gratuit jusqu'à 10 Go stockés (environ 25 h de film à la qualité
du kit), sans frais de sortie ; au-delà, environ 0,015 $ par Go et par mois.

- **Compartiment** `films-famille` (privé, aucun accès public ni domaine), relié au projet Pages `espace-famille`
  sous le nom **`FILMS`** (Settings → Bindings → R2 bucket, en production). Sans cette liaison, la lecture répond
  503 et la page d'envoi l'indique.
- **Lecture** : `/prive/videos/<clé>` (`functions/prive/videos/[[chemin]].js`, ajouté à l'`include` de
  `_routes.json` par `outils/preparer_espace_famille.py`). La fonction revérifie la session Access, n'accepte
  qu'un nom de fichier simple (`functions/_lib/films.js`), sert les plages demandées (206, 416) et les
  revalidations (304), avec `Cache-Control: private, max-age=604800`.
- **Envoi** : page `/administration/films` (onglet « Films »), administrateur seulement. Choisir les films dans
  `04-Films-valides/<cassette>/<version>/` : chacun part sous son nom court (`VHS001-S001.mp4`), par morceaux de
  10 Mio (envoi en plusieurs parties de R2, 5 Mio au moins par morceau, sous la limite de 100 Mo par requête).
  Depuis le 6/12/2026, la barre avance en continu (Mo envoyés, débit, temps restant, pour chaque film et pour
  l'ensemble), un morceau qui échoue est renvoyé jusqu'à 3 fois (après 2, 5 puis 15 s), l'écran reste allumé
  pendant l'envoi (verrou d'écran du navigateur) et la page demande confirmation avant d'être quittée. Un film
  déjà en ligne est laissé tel quel : on peut donc envoyer d'abord des copies préparées (nom court), puis tout le
  dossier d'export. Contrôle `controler_envoi_films` (`tests/navigateur/test_pages.py`, API simulée). API
  `functions/api/films/[[chemin]].js` : `liste`, `debut`, `partie`, `fin`, `abandon`, écriture seulement depuis le
  site lui-même (en-tête `Origin`). Un film déjà en ligne n'est **jamais remplacé** (409) et l'API ne permet
  **aucune suppression** : pour retirer ou remplacer un film, passer par le tableau de bord Cloudflare (R2 →
  `films-famille`). Aucun secret R2 n'est nécessaire : l'envoi passe par la session Access de l'administrateur.
- **Publication** : ajouter le film dans `prive/films.js` du dépôt privé avec `"fichier": "prive/videos/VHS001-S001.mp4"`
  (voir `docs/rubriques.md`, « Les films »).
- **Sur la télévision** (demande de Samuel du 7/12/2026) : sous chaque film (page Films, cartes d'« Au fil »), un
  bouton « Regarder sur la télé » ouvre le choix AirPlay de Safari (Apple TV, télévision compatible AirPlay) ou le
  choix Chromecast de Chrome. Il n'apparaît que lorsqu'une télévision est disponible sur le réseau.
  - Pourquoi des liens signés : c'est la télévision qui lit le film, elle-même, sans le cookie de Cloudflare Access ;
    `/prive/videos/` lui serait refusé. `site.js` demande donc à `/api/tele` (famille connectée,
    `functions/api/tele.js`) un lien `/tele/<clé>?e=<expiration>&s=<signature>` pour chaque film de la page et le
    donne à la vidéo avant le début du film (le bouton AirPlay du lecteur s'en sert aussi). `functions/tele/[[chemin]].js`
    vérifie la signature (HMAC-SHA256 sur la clé du film et l'expiration, `functions/_lib/tele.js`), valable
    12 heures pour un seul film, puis lit le film dans R2 comme `/prive/videos/` (lecture commune `servirFilm`).
  - **Réglages Cloudflare nécessaires** (sans eux, aucun bouton n'apparaît et `/tele/` refuse tout) :
    1. variable chiffrée **`CLE_TELE`** du projet Pages `espace-famille` (Settings → Variables and Secrets, type
       « Secret », en production ; au moins 32 caractères tirés au hasard, jamais écrits ailleurs). La changer
       invalide tous les liens en cours ;
    2. dans Cloudflare Zero Trust → Access → Applications, une application pour le seul chemin
       **`espace-famille.pages.dev/tele`** avec une règle **Bypass** (tout le monde) : Access laisse passer la
       télévision, la signature fait foi. Le reste du site reste protégé par l'application principale.
  - Un film regardé sur la télévision n'est jamais mis en pause par « Au fil » (sortie de l'écran, iPad mis en veille)
    et aucun autre film n'y démarre seul pendant ce temps.
  - Contrôles : `tests/serveur/tele.test.mjs` (signature, expiration, film d'à côté, plages, R2 simulé) et
    `controler_tele` (`tests/navigateur/test_pages.py`, AirPlay et API simulés).

## Application télé (12/2026)

Une application Android minimale (`tv/memoires-tv.apk`, page d'installation `memoires-familiales.github.io/tv`) ouvre
`/tele/accueil` en plein écran et transmet les touches de la télécommande. Interface et souvenirs viennent du site : une photo
ajoutée ou une correction validée apparaît sur les télés sans nouvelle application.

- **Connexion** : la télé affiche un code (et son QR code) valable 10 minutes, une seule fois. Un membre connecté l'approuve sur
  `connecter/` (derrière Access, menu « Sur la télé »). La télé est rattachée à **son** compte. Règles : `functions/_lib/televiseurs.js`.
- **Icône** : celle de l'écran d'accueil de l'iPhone (`apple-touch-icon.png` du dépôt privé), publiée dans l'application par décision de Samuel (24/12/2026).
- **Clé de la télé** : tirée au hasard, dans un cookie `HttpOnly` limité à `/tele` ; la base D1 n'en garde que l'empreinte.
  Tables `televiseurs` et `codes_televiseurs`, créées à la première demande. Aucun secret dans l'application.
- **Déconnexion** : par le membre sur `connecter/`, par l'administrateur pour toutes les télés (lien depuis `/administration/membres`).
  Suspendre ou révoquer un membre coupe aussi ses télés. Effet au plus tard une minute après ; la télé efface alors ce qu'elle gardait.
- **Lecture seule** : `functions/tele/prive/` ne sert qu'une liste fermée (photos, voix, films, livre, points de cadrage, photos choisies). Ne pas y
  ajouter les transcriptions, la provenance des voix ni l'arbre.
- **Ne jamais placer un vrai dossier `tele/`** à la racine du site : l'adresse `/tele` est ouverte sans connexion (Access « Bypass »),
  seules les fonctions doivent y répondre.
- **Quota** : chaque photo et chaque morceau de son ou de film vu à la télé compte comme une requête (offre gratuite : 100 000 par jour).
- **Télés Samsung** (pas d'APK) : même interface dans leur navigateur, adresse courte `is.gd/mamili`. `anciennes.js` complète les navigateurs
  de 2019 à 2022 (Chromium 63 à 85) ; `souris.js` ajoute des flèches et un bouton Retour dès qu'un pointeur bouge. Ni `gap` dans une boîte `flex`,
  ni syntaxe récente dans `assets/tele/`, `recit.js` et `corrections-validees.js`.
- **Application Samsung** (Tizen, facultative) : une page de démarrage installée sur la télé, qui ouvre `/tele/accueil?samsung`. `samsung.js` y traduit les
  touches et la mise en veille. Samsung ne donne pas ses fonctions à une page d'Internet : Retour depuis l'accueil revient à la page de démarrage, qui ferme l'application.
- **Clé de lecture** : le lecteur vidéo d'une télé Samsung peut demander un son ou un film sans le cookie. Hors de l'application, l'adresse
  porte donc `?lecture=…` (donnée par `/tele/api/etat`, signée avec `CLE_TELE`, valable 12 h, pour les sons et les films seulement). Elle est
  liée à la télé, vérifiée à chaque demande : retirer la télé la rend inutile, au plus tard une minute après.
- Interface : `assets/tele/` (page de 960 × 540 points). Essai sur ordinateur : ouvrir `/tele/accueil`, flèches, Entrée et Échap.
- Contrôles : `tests/serveur/televiseurs.test.mjs`, `tests/serveur/catalogue-tele.test.mjs`, `controler_televiseurs` (`tests/navigateur/test_pages.py`).

## Gestion des membres et demandes d’accès (cadrage N01 du 30/11/2026)

Ce qui est en place dans le code :

- **Page publique** `demander-un-acces/` (site GitHub) : texte du cadrage, formulaire (prénom, nom, adresse, message, engagement de confidentialité ; le « lien avec la famille » n’est plus demandé depuis la V2, les réponses déjà reçues sont conservées et restent visibles de l’administrateur), information sur l’usage des données, champ piège et délai minimal contre les robots. La demande est enregistrée dans l’espace privé par `POST https://espace-famille.pages.dev/api/inscription`, puis un avis part vers l’administrateur par FormSubmit. Si l’espace privé ne répond pas, la demande complète part par FormSubmit (rien n’est perdu, elle est à saisir à la main). Limites : 3 demandes par heure et 6 par jour depuis une même connexion (adresse IP jamais stockée, seulement une empreinte), 60 par jour au total, 200 en attente au plus ; une demande déjà en attente pour la même adresse n’est pas dupliquée.
- **Bouton « Demander un accès »** sur l’accueil public et sous le bouton de connexion de chaque page de rubrique publique (élément `data-lien-inscription`) : masqué tant que `INSCRIPTIONS_OUVERTES` vaut `false` dans `assets/js/site.js`. La page reste joignable par son adresse pour les essais.
- **Page « Gestion des membres »** `/administration/membres` (onglet à côté de « Corrections », réservée à l’adresse `RESPONSABLES` / `ADMIN_CORRECTIONS_EMAIL`, contrôlée par le serveur) : compteurs (demandes en attente, comptes autorisés, comptes déjà connectés, places restantes sur 50, visiteurs sur 7 et 30 jours, inactifs depuis 60 jours, changements à reporter), demandes (accepter, refuser avec motif, prévenir par courriel), membres (inviter par un courriel prérempli, suspendre, révoquer, réactiver, ajouter à la main, export CSV), fiche de chaque membre (dates de demande, de validation et d’invitation, première et dernière authentification, nombre et historique des connexions et des visites), journal des décisions.
- **Journal des visites** : chaque page de l’espace famille envoie un signal (au plus un toutes les deux minutes) ; le serveur regroupe les pages d’une même visite (30 minutes sans activité la terminent) et note chaque nouvelle authentification Access (heure `iat` du jeton). Seules l’adresse et les dates sont gardées, pas les pages vues. Les événements de plus de 365 jours sont effacés automatiquement ; le journal des décisions est conservé. Une adresse autorisée dans Cloudflare mais inconnue de la liste est ajoutée aux membres à sa première visite ; une visite d’un compte suspendu ou révoqué déclenche une alerte.
- **Données** : tables `demandes_acces`, `membres`, `journal_membres`, `evenements_membres` de la base D1 `corrections-famille` (liaison `CORRECTIONS`), créées au premier appel. Aucun mot de passe n’est stocké.
- **Code** : `functions/_lib/membres.js`, `functions/api/inscription.js`, `functions/api/membres/[[chemin]].js`, `functions/administration/membres.js`, `assets/js/administration-membres.js`, `assets/js/demande-acces.js`.

### Réglages Cloudflare à faire par Samuel

1. **Rendre public le seul chemin du formulaire** (sans cela, les demandes arrivent seulement par courriel). Zero Trust → Access controls → Applications → *Add an application* → *Self-hosted* : nom « Demandes d’accès (public) », domaine `espace-famille.pages.dev`, chemin `api/inscription` ; règle « Public — demandes d’accès », action **Bypass**, Include **Everyone**. Vérifier ensuite, en navigation privée : `https://espace-famille.pages.dev/api/inscription` affiche `{"ouvert":true,…}` sans connexion, et `https://espace-famille.pages.dev/api/membres` ou `/administration/membres` demandent toujours la connexion.
2. **Synchronisation automatique avec la règle « Famille »** (facultatif ; sans elle, la page dit quoi reporter et « C’est fait dans Cloudflare » le note). Créer un jeton d’API (My Profile → API Tokens → Create Token → Custom token) limité au compte, avec les permissions *Access: Apps and Policies – Edit* et *Access: Organizations – Revoke*, et, pour afficher les places réellement consommées, *Access: Users – Read* (en français : « Accès : Utilisateurs → Lu » ; la liste des utilisateurs, `GET /accounts/{compte}/access/users`, n’est pas lisible avec *Organizations, Identity Providers, and Groups – Read*). Sans ce dernier droit, la page affiche une estimation d’après les comptes autorisés. Puis, dans le projet Pages `espace-famille` → Settings → Variables and Secrets (Production) : `CF_API_TOKEN` (secret), `CF_ACCOUNT_ID` (identifiant du compte, visible dans l’adresse du tableau de bord), `CF_ACCESS_POLICY_ID` (identifiant de la règle réutilisable « Famille », visible dans l’adresse de sa page) ; redéployer. Dans « Gestion des membres », « Importer les adresses déjà autorisées dans Cloudflare » fait alors l’inventaire des accès existants. Le code n’ajoute ou ne retire que l’adresse concernée : les autres adresses et les règles par adresse IP ne sont jamais touchées, et il refuse de laisser la règle vide. Attention aux places du plan gratuit (50) : révoquer ferme les sessions mais ne libère pas la place ; pour la libérer, Zero Trust → Utilisateurs → *Remove users*, ou activer l’expiration automatique des places inactives (réglages du compte Zero Trust).
3. **Turnstile** (facultatif, anti-robot) : créer un widget pour `memoires-familiales.github.io`, mettre la clé de site dans `CLE_TURNSTILE` (`assets/js/site.js`) et le secret dans `TURNSTILE_SECRET` (Pages).
4. **Ouvrir les demandes** : passer `INSCRIPTIONS_OUVERTES` à `true` dans `assets/js/site.js` (décision de Samuel).

**Méthodes de connexion** (réglées le 1/12 avec Samuel) : code à usage unique par courriel (One-time PIN) et **Google**. Pour Google : projet Google Cloud « Memoires familiales connexion » (compte Google de Samuel, gratuit, sans facturation), écran de connexion « Mémoires familiales » (type Externe, publié en production), client OAuth « Cloudflare Access - espace famille » (origine `https://long-limit-627f.cloudflareaccess.com`, retour `https://long-limit-627f.cloudflareaccess.com/cdn-cgi/access/callback`) ; fournisseur d'identité « Google » dans Zero Trust → Intégrations → Fournisseurs d'identité. Le secret du client n'est écrit nulle part ailleurs que dans Cloudflare : en cas de perte, en créer un nouveau dans Google Cloud et le recoller dans Cloudflare. Google exige une page de confidentialité publique : `confidentialite/`. La liste des personnes autorisées ne change pas (Access vérifie toujours l'adresse) ; le contrôle serveur du jeton (`functions/_lib/acces.js`) ne dépend pas de la méthode. La connexion Google ne fonctionne pas dans les navigateurs intégrés aux applications (lien ouvert depuis Gmail, Facebook…) : il faut alors utiliser le code.

**Durées de session** : un mois partout (application, règle « Famille », session globale « comme l'application »). Un code est donc demandé une fois par mois et par appareil ou navigateur (Mac, iPhone, icône sur l'écran d'accueil et navigation privée comptent à part).

Pas fait : connexion par adresse et mot de passe (demanderait un service tiers, par exemple Auth0, branché comme fournisseur OIDC).
