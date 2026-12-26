# Consignes pour les assistants de code (Codex, Claude…)

Site familial publié par GitHub Pages depuis la branche principale, sans étape de construction.

## À respecter absolument

- **Ne jamais ajouter au dépôt de données de la famille** : photos, noms, dates, lieux, transcriptions, exports d'Apple Photos. Elles vivent dans `prive/` (exclu par `.gitignore`). Le dépôt est public.
- Les données de la famille vont en ligne **uniquement** dans l'espace famille : dépôt privé `memoires-familiales/espace-famille`, assemblé par `outils/preparer_espace_famille.py`, publié par Cloudflare Pages derrière Cloudflare Access (voir `docs/espace-famille.md`). Ne jamais pousser `prive/` ailleurs.
- La voix de Mamili : le catalogue (`prive/voix/catalogue.csv`, `enregistrements.csv`, `transcriptions/`) et les MP3 (`prive/audio/`) sont privés. `prive/voix.js` se régénère avec `python3 outils/catalogue_voix.py` ; ne pas l'éditer à la main. Les transcriptions sont réservées à l'administrateur (`prive/voix-transcriptions.js`) : ne jamais les remettre dans `prive/voix.js`, dans une réponse d'API ou dans la recherche des membres. Le numéro de chapitre est la clé. Index Word de référence : la version aux pages du livre imprimé (voir `docs/rubriques.md`).
- **Toute modification du code (HTML, CSS, JS, `functions/`) se fait dans ce dépôt public**, jamais directement dans `espace-famille` : l'assemblage repart du code public et effacerait une retouche faite seulement dans le dépôt privé. Après une mise à jour de l'espace famille, ses fichiers de code doivent être identiques à ceux d'ici (différences attendues : la ligne `window.ESPACE_FAMILLE = true;` en tête de `assets/js/site.js`, les balises d'application de chaque page et `manifest.webmanifest`, ajoutés par l'assemblage, plus les fichiers propres au dépôt privé).
- Le code poussé sur `main` arrive seul dans l'espace famille dans l'heure (automatisation « Code du site public » du dépôt privé, `preparer_espace_famille.py --code-seulement`, accord de Samuel du 30/11), **à condition que les contrôles automatiques passent** : l'automatisation « Tests » de ce dépôt (`.github/workflows/tests.yml`) lance `python3 tests/lancer.py` et n'avance la branche `teste`, la seule que l'espace famille recopie, que si tout est vert (depuis le 2/12/2026). Lancer `python3 tests/lancer.py` avant de pousser ; ajouter un essai pour toute fonction nouvelle (voir `tests/LISEZ-MOI.md`) et toute page nouvelle à la liste `PAGES` de `tests/navigateur/test_pages.py`. Ne pas modifier `.github/` du dépôt privé sans mettre à jour `outils/espace-famille-code-public.yml`.
- La base D1 `corrections-famille` est sauvegardée chaque lundi dans le dépôt privé `memoires-familiales/sauvegardes-famille` (export SQL, restauration décrite dans son README) ; la date de la dernière sauvegarde s'affiche dans `/administration/membres`.
- Import complet de la photothèque (sur le Mac de Samuel) : suivre `docs/import-photos.md`. Ne pas lancer `outils/preparer_espace_famille.py` sans accord de Samuel ; il refuse de vider une rubrique déjà en ligne (la voix) sans `--vider`.
- Les exemples locaux (exclus de Git) (`data/demo/`) sont fictifs. Les régénérer avec `python3 outils/creer_demo.py` et `python3 outils/creer_demo_rubriques.py`.
- Ne créer aucun abonnement ni service payant sans accord explicite.

## Conventions

- Français partout : textes, noms de variables, commentaires, messages.
- HTML, CSS et JavaScript sans dépendance ni framework ; le site doit marcher en ouvrant les fichiers directement (`file://`) comme sur GitHub Pages. Liens internes vers `…/index.html`.
- Les données de chaque rubrique sont chargées dans l’espace famille et en local par des balises `<script>` qui définissent une variable globale (`window.PHOTOTHEQUE`, `window.LIVRE`, `window.LIVRE_TEXTE`, `window.COMPOSTELLE`, `window.ARBRE`, `window.VOIX`, `window.ARCHIVES`, `window.FILMS`) : sur disque seulement, d'abord `data/demo/<rubrique>.js`, puis `prive/<rubrique>.js` s'il existe. L’espace famille charge directement `prive/<rubrique>.js`. Pas de `fetch`, pour le mode `file://`.
- Le menu est construit par `assets/js/site.js` à partir de la liste `RUBRIQUES` : une nouvelle page s'y ajoute en une ligne. Chaque page déclare `<body data-racine="../" data-page="<id>">` et `<nav data-nav>`. Sur tablette et téléphone, une barre du bas et le panneau « Tout le site » remplacent le menu (voir `docs/ergonomie.md`) : ne pas réintroduire de menu caché derrière un bouton. Une personne s'affiche toujours « Prénom NOM (surnom) », jamais par son surnom seul (`SITE.nomComplet`).
- Python 3.9+, bibliothèque standard, plus `openpyxl` et `Pillow` seulement (exceptions : `outils/texte_livre_pdf.py`, qui lit le PDF imprimé du livre avec `pdfplumber` ; `outils/cadrer_photos.py`, qui repère les visages avec `opencv-python-headless`, sur l'ordinateur, sans envoyer aucune photo).
- L'import doit rester idempotent : deux imports identiques ne changent rien. Le tester après toute modification de `outils/importer_photos.py`.
- V2 « Cinéma patrimonial » (12/2026) : thème sombre par défaut et thème clair, par les variables de `assets/css/site.css` (`html[data-theme]`, voir `docs/ergonomie.md`) ; ne pas écrire de couleur en dur dans une page. Identité du thème clair : papier `#f6f0e4`, encre `#45372a`, café au lait `#7a5a3c`, bleu stylo `#34506e` pour ce qui est écrit au dos des photos ; serif de livre pour les textes, police système pour les commandes. Voir `assets/css/site.css`.

## Documentation

- `README.md` : vue d'ensemble et règle de confidentialité.
- `docs/phototheque.md` : import, règles de fusion, modèle de données.
- `docs/import-photos.md` : méthode pas à pas de l'import complet sur le Mac (fichiers d'entrée, contrôles, interdits).
- `docs/rubriques.md` : format des données du livre (sommaire et texte de lecture), de l'arbre, de la voix, des archives et des films.
- `docs/espace-famille.md` : l'espace famille protégé (dépôt privé, Cloudflare Pages et Access).
- `docs/ergonomie.md` : refonte iPad / ordinateur (barre du bas, panneau « Tout le site », lecteur audio, accueil de la famille, règles de taille).
