# Contrôles automatiques

Ces essais vérifient le code du site avant qu'il n'arrive dans l'espace famille. Ils n'utilisent aucune
donnée de la famille : seulement les exemples fictifs (famille « Ferrer ») et des bases de données
fabriquées pour l'occasion.

## Lancer

```
python3 tests/lancer.py                    # tout (environ 1 min)
python3 tests/lancer.py --sans-navigateur  # sans Chromium (quelques secondes)
```

Il faut Node.js 22 (module `node:sqlite`), Python 3 avec `pillow`, et pour le navigateur
`pip install playwright` puis `python3 -m playwright install chromium`.

## Ce qui est vérifié

| Fichier | Contenu |
| --- | --- |
| `lancer.py` | Confidentialité du dépôt (rien de `prive/` ni `data/`, aucun fichier qui ne soit pas du code ou de la documentation), syntaxe Python et JavaScript, fichiers appelés par les pages. |
| `serveur/acces.test.mjs` | Jetons Cloudflare Access : adresse reconnue, jetons expirés, falsifiés ou d'un autre site refusés, administrateur, clés de secours. |
| `serveur/corrections.test.mjs` | Propositions de corrections : envoi, nom de membre imposé, avis, retrait par l'auteur, décisions et révisions, exports réservés, ce que voit la famille. |
| `serveur/films.test.mjs` | Films dans R2 (simulé en mémoire) : lecture réservée à la famille, plages (`Range`), 304, 416, noms refusés ; envoi en plusieurs morceaux réservé à l'administrateur, depuis le site seulement, sans jamais remplacer ni supprimer ; page `/administration/films`. |
| `serveur/membres.test.mjs` | Demandes d'accès (limites, robots, CORS), membres et visites, décisions, synchronisation avec la règle Cloudflare (sans jamais la vider), purge à un an, sauvegarde affichée, provenance des voix et pages d'administration réservées. |
| `serveur/televiseurs.test.mjs` | Application télé : code à usage unique, approbation, contenus en lecture seule, déconnexion par télé et par membre. |
| `serveur/catalogue-tele.test.mjs` | Rangées de la télé tirées des catalogues du site, QR code. |
| `serveur/recit.test.mjs` | Livre raconté en images : photos retenues par chapitre (datées ou rattachées par le livre), rythme, tirage. |
| `navigateur/test_pages.py` | Les 15 pages sur ordinateur et téléphone, sur disque avec les exemples, dans l'espace famille assemblé sans données, et sur le site public : aucune erreur JavaScript, menu complet, pas de défilement horizontal, recherche, boutons A− / A+ (taille gardée, rien ne déborde à 160 %) ; application de l'écran d'accueil (balises, manifeste, documents refermables) ; iPhone et iPad anciens (miniatures, fiches qui s'ouvrent) ; zoom à deux doigts limité aux photos. |

`serveur/outils.mjs` fournit la base D1 simulée (SQLite), les jetons Access signés avec une clé d'essai
et un faux réseau : aucun appel réel à Cloudflare.

## Sur GitHub

L'automatisation **Tests** (`.github/workflows/tests.yml`) lance `tests/lancer.py` à chaque envoi sur
`main`. Si tout passe, elle avance la branche **`teste`** jusqu'à ce commit. L'automatisation horaire du
dépôt privé (« Code du site public ») ne recopie que `teste` dans l'espace famille : un code en échec n'y
arrive jamais, la famille garde la dernière version qui passait. Un échec se voit dans l'onglet Actions
du dépôt public (croix rouge) et GitHub prévient aussi par courriel la personne qui a envoyé le code (selon ses réglages de notification).

Pour ajouter un essai : un fichier `serveur/<sujet>.test.mjs` (module `node:test`) est repris
automatiquement ; une page nouvelle s'ajoute à la liste `PAGES` de `navigateur/test_pages.py`.
