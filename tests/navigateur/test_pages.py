#!/usr/bin/env python3
"""Contrôle des pages du site dans un vrai navigateur (Chromium piloté par Playwright).

    python3 tests/navigateur/test_pages.py

Trois façons d'ouvrir le site, sans aucune donnée de la famille :
  1. sur disque (file://) avec les exemples fictifs de la famille « Ferrer » (outils/creer_demo*.py) :
     les vues complètes des rubriques, comme dans l'espace famille ;
  2. l'espace famille assemblé par outils/preparer_espace_famille.py --sans-donnees (jeux vides),
     servi en local : menu et pages propres à l'espace famille ;
  3. le site public servi en local : aucune donnée chargée, bouton « Demander un accès ».
Sur ordinateur et sur téléphone : aucune erreur JavaScript, menu complet, pas de défilement
horizontal, et les boutons A− / A+ (taille gardée d'une page à l'autre, rien ne déborde).
"""
import contextlib
import functools
import http.server
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

RACINE = Path(__file__).resolve().parents[2]
PAGES = [
    "index.html", "phototheque/index.html", "livre/index.html", "livre/lire.html", "recettes/index.html", "arbre/index.html",
    "voix/index.html", "archives/index.html", "films/index.html", "au-fil/index.html", "recherche/index.html",
    "participer/index.html", "participer/corrections.html", "participer/merci.html",
    "demander-un-acces/index.html", "confidentialite/index.html",
]
# Ce que doivent montrer les pages avec les exemples fictifs (famille Ferrer, photos prises à Oran)
ATTENDU = {"phototheque/index.html": "Oran", "arbre/index.html": "Ferrer", "voix/index.html": "Ferrer",
           "archives/index.html": "Ferrer", "films/index.html": "Ferrer", "livre/lire.html": "Ferrer"}
ECRANS = {"ordinateur": {"width": 1280, "height": 800}, "telephone": {"width": 390, "height": 844}}
# Grand texte : sur un téléphone un peu plus étroit, pour garder une marge (les polices diffèrent
# d'un système à l'autre : ce qui tient de justesse ici peut déborder ailleurs)
PETIT_TELEPHONE = {"width": 360, "height": 780}

echecs = []
nb_controles = 0


def verifier(condition, message):
    global nb_controles
    nb_controles += 1
    if not condition:
        echecs.append(message)
        print("  ÉCHEC : " + message)


def copie_avec_exemples(dossier):
    """Copie du site (fichiers suivis et nouveaux, sans prive/ ni data/) puis exemples fictifs."""
    noms = subprocess.run(["git", "-C", str(RACINE), "ls-files", "-co", "--exclude-standard"],
                          capture_output=True, text=True, check=True).stdout.splitlines()
    for nom in noms:
        if nom.startswith(("prive/", "data/", ".git/")) or not (RACINE / nom).is_file():
            continue
        (dossier / nom).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(RACINE / nom, dossier / nom)
    for script in ("creer_demo.py", "creer_demo_rubriques.py"):
        subprocess.run([sys.executable, str(dossier / "outils" / script)], check=True, capture_output=True)


def espace_sans_donnees(dossier):
    vide = dossier / "prive-vide"
    vide.mkdir()
    sortie = dossier / "espace"
    subprocess.run([sys.executable, str(RACINE / "outils" / "preparer_espace_famille.py"),
                    "--sortie", str(sortie), "--prive", str(vide), "--sans-donnees"],
                   check=True, capture_output=True, text=True)
    return sortie


@contextlib.contextmanager
def serveur(dossier):
    class Discret(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Discret, directory=str(dossier)))
    fil = threading.Thread(target=httpd.serve_forever, daemon=True)
    fil.start()
    try:
        yield f"http://127.0.0.1:{httpd.server_address[1]}/"
    finally:
        httpd.shutdown()


def ouvrir(contexte, adresse, attente=350):
    """Ouvre une page ; renvoie (page, erreurs JavaScript, requêtes)."""
    page = contexte.new_page()
    erreurs, requetes = [], []
    page.on("pageerror", lambda e: erreurs.append(str(e)))
    # Les ressources absentes (données privées sur disque, API hors Cloudflare) ne sont pas des erreurs
    page.on("console", lambda m: erreurs.append(m.text) if m.type == "error"
            and "Failed to load resource" not in m.text else None)
    page.on("request", lambda r: requetes.append(r.url))
    page.goto(adresse)
    page.wait_for_load_state("load")
    page.wait_for_timeout(attente)
    return page, erreurs, requetes


def debordement(page):
    return page.evaluate("document.documentElement.scrollWidth - window.innerWidth")


def controler_pages(navigateur, base, mode):
    for ecran, taille in ECRANS.items():
        contexte = navigateur.new_context(viewport=taille)
        for chemin in PAGES:
            page, erreurs, requetes = ouvrir(contexte, base + chemin)
            nom = f"[{mode}, {ecran}] {chemin}"
            verifier(not erreurs, f"{nom} : erreurs JavaScript {erreurs}")
            verifier(page.locator("#menu-principal > li").count() >= 9, f"{nom} : menu incomplet")
            verifier(page.locator(".lecture button").count() == 2, f"{nom} : boutons A− / A+ absents")
            verifier(debordement(page) <= 1, f"{nom} : la page déborde de {debordement(page)} px")
            texte = page.inner_text("main") if page.locator("main").count() else ""
            verifier(len(texte.strip()) > 100, f"{nom} : page presque vide")
            if mode == "exemples" and chemin in ATTENDU:
                verifier(ATTENDU[chemin] in texte, f"{nom} : les exemples fictifs ne s'affichent pas")
            if mode == "exemples" and chemin == "au-fil/index.html":   # fil tiré au hasard : on compte les cartes
                verifier(page.locator("article.fil-carte").count() >= 6, f"{nom} : le fil ne montre pas ses premières cartes")
            if mode == "public":
                verifier(not [u for u in requetes if "/prive/" in u or "/data/" in u],
                         f"{nom} : le site public charge des données")
            if mode == "espace":
                verifier(page.locator(".mention-espace").count() == 1, f"{nom} : mention « Espace famille » absente")
                verifier(not [u for u in requetes if "/data/demo/" in u], f"{nom} : exemples fictifs chargés dans l'espace famille")
            page.close()
        contexte.close()


def controler_recherche(navigateur, base):
    contexte = navigateur.new_context(viewport=ECRANS["ordinateur"])
    page, erreurs, _ = ouvrir(contexte, base + "recherche/index.html#q=Ferrer", attente=800)
    texte = page.inner_text("main")
    verifier(not erreurs and texte.count("Ferrer") >= 3, "[exemples] la recherche générale ne trouve pas « Ferrer »")
    contexte.close()


def controler_lecture(navigateur, base):
    """Lire le livre (exemples) : sommaire, chapitre, page du livre, chapitre suivant, recherche, reprise."""
    contexte = navigateur.new_context(viewport=ECRANS["telephone"])
    page, erreurs, _ = ouvrir(contexte, base + "livre/index.html")
    verifier(page.locator(".lien-lire").count() >= 13, "[lecture] le sommaire n'a pas ses liens « Lire »")
    page.locator("#page-livre").fill("40")
    page.locator("#lecture-acces form button").click()
    page.wait_for_timeout(500)
    verifier(page.inner_text(".lecture__titre") == "L'école" and "commence page 34" in page.inner_text("#lecture-note"),
             "[lecture] la page 40 du livre doit ouvrir le chapitre 3, qui commence page 34")
    verifier(page.locator(".lecture__texte em").count() >= 1, "[lecture] italiques absentes")
    verifier(page.locator(".lecture__folio").count() >= 2, "[lecture] repères de page absents")
    page.locator("#numero-page").fill("36")
    page.locator("#aller-page button").click()
    page.wait_for_timeout(500)
    verifier(page.locator("#page-36.lecture__folio--cible").count() == 1 and "Le repère « 36 »" in page.inner_text("#lecture-note"),
             "[lecture] la page 36 doit ouvrir le repère exact du chapitre 3")
    # une photo qui finit de se charger au-dessus ne doit pas faire perdre la page demandée
    page.evaluate("""() => {
      document.documentElement.style.overflowAnchor = 'none';   // comme Safari, sans ancrage du défilement
      const d = document.createElement('div'); d.style.height = '1500px';
      document.querySelector('#lecture .lecture__texte').prepend(d);
      const i = document.createElement('img'); d.appendChild(i); i.dispatchEvent(new Event('load'));
    }""")
    haut = page.evaluate("() => { const r = document.getElementById('page-36').getBoundingClientRect(); return [r.top, innerHeight]; }")
    verifier(0 <= haut[0] <= haut[1], "[lecture] après le chargement d'une photo, le repère de la page 36 doit rester à l'écran")
    page.locator(".lecture-suite__suivant").click()
    page.wait_for_timeout(400)
    verifier(page.inner_text(".lecture__titre") == "La guerre", "[lecture] « Chapitre suivant » doit ouvrir le chapitre 4")
    verifier(page.locator(".lecture__photo img").count() == 1, "[lecture] la photo du chapitre 4 manque")
    page.evaluate("window.scrollTo(0, document.body.scrollHeight / 2)")
    page.wait_for_timeout(700)
    page.close()
    page, _, _ = ouvrir(contexte, base + "livre/index.html")
    verifier("La guerre" in page.inner_text("#lecture-acces"), "[lecture] « Reprendre » doit proposer le dernier chapitre lu")
    page.locator("#lecture-acces a.bouton--discret").click()
    page.wait_for_timeout(500)
    verifier(page.inner_text(".lecture__titre") == "La guerre" and page.evaluate("window.scrollY") > 50,
             "[lecture] la reprise doit rouvrir le chapitre là où on s'était arrêté")
    page.close()
    page, erreurs, _ = ouvrir(contexte, base + "recherche/index.html#q=valise", attente=800)
    liens = [a.get_attribute("href") for a in page.locator(".resultat-recherche h3 a").all()]
    vers_lecture = [l for l in liens if "livre/lire.html#chapitre-" in l and "&q=" in l]
    verifier(bool(vers_lecture), "[lecture] la recherche doit trouver le texte du livre et ouvrir la lecture")
    if vers_lecture:
        page.goto(base + "recherche/" + vers_lecture[0])
        page.wait_for_timeout(500)
        verifier(page.locator(".lecture__texte mark").count() >= 1, "[lecture] le mot cherché doit être surligné")
    verifier(not erreurs, f"[lecture] erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()


def controler_taille_texte(navigateur, base, mode):
    contexte = navigateur.new_context(viewport=PETIT_TELEPHONE)
    page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html")
    taille = lambda p: p.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
    normale = taille(page)
    moins = page.locator(".lecture button[data-taille='-1']")
    plus = page.locator(".lecture button[data-taille='1']")
    plus.click()
    plus.click()
    verifier(abs(taille(page) - normale * 1.25) < 0.2, "A+ deux fois : le texte devrait passer à 125 %")
    verifier(page.evaluate("document.documentElement.classList.contains('lecture-contraste')"), "A+ : contraste renforcé attendu")
    page.close()
    page, _, _ = ouvrir(contexte, base + "voix/index.html")
    verifier(abs(taille(page) - normale * 1.25) < 0.2, "la taille choisie doit suivre d'une page à l'autre")
    plus = page.locator(".lecture button[data-taille='1']")
    while plus.is_enabled():
        plus.click()
    verifier(abs(taille(page) - normale * 1.6) < 0.2, "A+ au plus : 160 %")
    page.close()
    for chemin in PAGES:
        page, erreurs, _ = ouvrir(contexte, base + chemin)
        verifier(debordement(page) <= 1, f"[{mode}, texte à 160 %, téléphone de 360 px] {chemin} : la page déborde de {debordement(page)} px")
        page.close()
    page, _, _ = ouvrir(contexte, base + "index.html")
    moins = page.locator(".lecture button[data-taille='-1']")
    while moins.is_enabled():
        moins.click()
    verifier(abs(taille(page) - normale * 0.9) < 0.2, "A− au plus : 90 %")
    page.locator(".lecture button[data-taille='1']").click()
    verifier(abs(taille(page) - normale) < 0.2 and page.evaluate("localStorage.getItem('memoires-taille-texte')") is None,
             "retour à la taille normale : réglage effacé de l'appareil")
    page.close()
    contexte.close()


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        tmp = Path(tmp)
        site = tmp / "site"
        copie_avec_exemples(site)
        espace = espace_sans_donnees(tmp)
        verifier((espace / "assets/js/site.js").read_text(encoding="utf-8").startswith("window.ESPACE_FAMILLE = true;"),
                 "espace famille : mode non déclaré en tête de site.js")
        verifier(not (espace / "tests").exists() and not (espace / ".github").exists() and not (espace / "outils").exists(),
                 "espace famille : tests/, .github/ ou outils/ ne doivent pas être copiés")
        navigateur = p.chromium.launch()
        print("Site sur disque avec les exemples fictifs…")
        controler_pages(navigateur, site.as_uri() + "/", "exemples")
        controler_recherche(navigateur, site.as_uri() + "/")
        print("Lecture du livre…")
        controler_lecture(navigateur, site.as_uri() + "/")
        controler_taille_texte(navigateur, site.as_uri() + "/", "exemples")
        with serveur(espace) as base:
            print("Espace famille sans données…")
            controler_pages(navigateur, base, "espace")
            print("Taille du texte (A− / A+)…")
            controler_taille_texte(navigateur, base, "espace")
        with serveur(site) as base:
            print("Site public…")
            controler_pages(navigateur, base, "public")
            page, erreurs, _ = ouvrir(navigateur.new_context(), base + "index.html")
            verifier(page.locator("[data-lien-inscription]").first.is_visible(), "site public : bouton « Demander un accès » absent")
        navigateur.close()
    print(f"{nb_controles} contrôles dans le navigateur, {len(echecs)} échec(s).")
    return 1 if echecs else 0


if __name__ == "__main__":
    sys.exit(main())
