#!/usr/bin/env python3
"""Lance tous les contrôles automatiques du site.

    python3 tests/lancer.py                    # tout
    python3 tests/lancer.py --sans-navigateur  # sans les essais dans Chromium (plus rapide)

1. Confidentialité du dépôt public : aucun fichier de prive/ ni data/, aucun fichier qui ne soit
   pas du code ou de la documentation (photo, son, film, tableur, PDF…).
2. Syntaxe : scripts Python (outils/, tests/) et JavaScript des pages (assets/js/).
   Pas d'écriture inconnue des iPhone et iPad anciens.
3. Pages : chaque fichier de code appelé par une page existe.
4. Fonctions Cloudflare (functions/) : essais avec Node (tests/serveur/*.test.mjs).
5. Outils Python : tests/outils/test_*.py (texte du livre et passages pour « Au fil »).
6. Navigateur : tests/navigateur/test_pages.py (Playwright et Chromium).

Sur GitHub, l'automatisation « Tests » (.github/workflows/tests.yml) lance ce fichier à chaque envoi
sur main. Si tout passe, elle avance la branche « teste », la seule que l'espace famille recopie.
"""
import argparse
import hashlib
import re
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]
# Seuls du code et de la documentation vont dans le dépôt public. Ajouter une extension ici
# seulement après avoir vérifié que le fichier ne contient rien de la famille.
EXTENSIONS_PERMISES = {".html", ".js", ".mjs", ".css", ".py", ".md", ".yml", ".svg", ".command"}
FICHIERS_PERMIS = {".gitignore", ".nojekyll"}
# Application télé (aucun secret ; seule image de la famille : son icône, celle de l'écran d'accueil de l'iPhone,
# rendue publique par décision de Samuel le 24/12/2026) : ce fichier précis, reconnu à son empreinte SHA-256.
# Changer l'empreinte seulement après avoir vérifié que la nouvelle version ne contient rien d'autre de la famille.
APPLICATION_TELE = {"tv/memoires-tv.apk": "b7cd15f600afc0b0e0b74d369c3752f8ccb4cda64050eaf2554ed254c1c408bd"}

echecs = []


def titre(texte):
    print("\n— " + texte)


def echec(message):
    echecs.append(message)
    print("  ÉCHEC : " + message)


def fichiers_suivis():
    sortie = subprocess.run(["git", "-C", str(RACINE), "ls-files", "-co", "--exclude-standard"],
                            capture_output=True, text=True, check=True).stdout
    return [n for n in sortie.splitlines() if n and (RACINE / n).is_file()]


def confidentialite(noms):
    titre("Confidentialité du dépôt public")
    for nom in noms:
        if nom.startswith(("prive/", "data/")):
            echec(f"{nom} : les données de la famille ne vont jamais dans le dépôt public")
        elif nom in APPLICATION_TELE:
            if hashlib.sha256((RACINE / nom).read_bytes()).hexdigest() != APPLICATION_TELE[nom]:
                echec(f"{nom} : contenu différent de la version vérifiée (voir APPLICATION_TELE)")
        elif Path(nom).name not in FICHIERS_PERMIS and Path(nom).suffix.lower() not in EXTENSIONS_PERMISES:
            echec(f"{nom} : type de fichier inattendu dans le dépôt public (voir EXTENSIONS_PERMISES)")
    print(f"  {len(noms)} fichiers examinés")


def syntaxe(noms):
    titre("Syntaxe Python et JavaScript")
    for nom in noms:
        if nom.endswith(".py"):
            try:
                compile((RACINE / nom).read_text(encoding="utf-8"), nom, "exec")
            except SyntaxError as e:
                echec(f"{nom}, ligne {e.lineno} : {e.msg}")
    scripts = [n for n in noms if n.startswith("assets/js/") and n.endswith(".js")]
    for nom in scripts:
        r = subprocess.run(["node", "--check", str(RACINE / nom)], capture_output=True, text=True)
        if r.returncode:
            echec(f"{nom} : {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else 'erreur de syntaxe'}")
    print(f"  {sum(n.endswith('.py') for n in noms)} scripts Python, {len(scripts)} scripts des pages")


def appareils_anciens(noms):
    """iPhone et iPad anciens : une seule écriture trop récente empêche tout le script de se lancer (docs/ergonomie.md)."""
    titre("Écritures lisibles par les iPhone et iPad anciens")
    for nom in noms:
        if nom.startswith("assets/js/") and nom.endswith(".js") and "/administration" not in nom:
            motif, remede = r"\?\.[A-Za-z_$(\[]|\?\?|\|\|=|&&=|\(\?<[=!]", "?. et ?? : iOS 13.4, assertions arrière : iOS 16.4"
        elif nom.startswith("assets/css/") and "/administration" not in nom:
            motif, remede = r"(?<![-\w])inset\s*:", "inset : iOS 14.5, écrire top, right, bottom, left"
        else:
            continue
        for i, ligne in enumerate((RACINE / nom).read_text(encoding="utf-8").splitlines(), 1):
            if re.search(motif, ligne.split("//")[0] if nom.endswith(".js") else ligne):
                echec(f"{nom}, ligne {i} : {remede}")


def liens_des_pages(noms):
    titre("Fichiers appelés par les pages")
    motif = re.compile(r'(?:src|href|data-src)="([^"#?]+\.(?:js|css|svg))"')
    total = 0
    for nom in [n for n in noms if n.endswith(".html")]:
        page = RACINE / nom
        for cible in motif.findall(page.read_text(encoding="utf-8")):
            if "://" in cible or "/prive/" in "/" + cible or "/data/" in "/" + cible:
                continue   # données privées ou exemples locaux : absents du dépôt, c'est voulu
            chemin = (RACINE / cible.lstrip("/")) if cible.startswith("/") else (page.parent / cible)
            total += 1
            if not chemin.resolve().is_file():
                echec(f"{nom} appelle {cible}, introuvable")
    print(f"  {total} renvois vérifiés")


def lancer(commande, nom):
    titre(nom)
    r = subprocess.run(commande, cwd=RACINE)
    if r.returncode:
        echec(f"{nom} : en échec (voir ci-dessus)")


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--sans-navigateur", action="store_true", help="ne pas lancer les essais dans Chromium")
    args = p.parse_args()
    noms = fichiers_suivis()
    confidentialite(noms)
    syntaxe(noms)
    appareils_anciens(noms)
    liens_des_pages(noms)
    essais = sorted(str(f.relative_to(RACINE)) for f in (RACINE / "tests" / "serveur").glob("*.test.mjs"))
    lancer(["node", "--no-warnings", "--test", "--test-reporter=spec", *essais], "Fonctions Cloudflare (Node)")
    lancer([sys.executable, "-m", "unittest", "discover", "-s", "tests/outils", "-p", "test_*.py"], "Outils Python (texte du livre)")
    if not args.sans_navigateur:
        lancer([sys.executable, "tests/navigateur/test_pages.py"], "Pages dans le navigateur (Chromium)")
    print()
    if echecs:
        print(f"{len(echecs)} problème(s) : rien ne doit être publié avant correction.")
        return 1
    print("Tous les contrôles sont passés.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
