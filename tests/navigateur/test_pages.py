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
Sur tablette (iPad 10,2 pouces) : barre du bas, panneau « Tout le site », accueil de la famille
et lecteur audio.
"""
import contextlib
import functools
import http.server
import json
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import wave
from pathlib import Path

from playwright.sync_api import sync_playwright

RACINE = Path(__file__).resolve().parents[2]
PAGES = [
    "index.html", "phototheque/index.html", "livre/index.html", "livre/lire.html", "livre/raconte.html", "livre/compostelle.html", "livre/compostelle-lire.html", "recettes/index.html", "arbre/index.html",
    "voix/index.html", "archives/index.html", "films/index.html", "au-fil/index.html", "recherche/index.html", "favoris/index.html", "questions/index.html",
    "participer/index.html", "participer/corrections.html", "participer/merci.html",
    "demander-un-acces/index.html", "confidentialite/index.html", "connecter/index.html", "tv/index.html",
]
SEULEMENT_PUBLIC = {"tv/index.html"}   # pages absentes de l'espace famille (EXCLUS_SITE)
# Ce que doivent montrer les pages avec les exemples fictifs (famille Ferrer, photos prises à Oran)
ATTENDU = {"phototheque/index.html": "Oran", "arbre/index.html": "Ferrer", "voix/index.html": "L'enfance à Oran",
           "archives/index.html": "Ferrer", "films/index.html": "Vacances à la plage", "livre/lire.html": "Ferrer", "livre/compostelle.html": "Oran – Arzew", "livre/compostelle-lire.html": "Ferrer"}
ECRANS = {"ordinateur": {"width": 1280, "height": 800}, "telephone": {"width": 390, "height": 844}}
# iPad 10,2 pouces (celui de Mamie Jo) : barre du bas, grands boutons
TABLETTE = {"width": 810, "height": 1080}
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


def pages_de(mode):
    return [c for c in PAGES if mode != "espace" or c not in SEULEMENT_PUBLIC]


def controler_pages(navigateur, base, mode):
    for ecran, taille in ECRANS.items():
        contexte = navigateur.new_context(viewport=taille)
        for chemin in pages_de(mode):
            page, erreurs, requetes = ouvrir(contexte, base + chemin)
            nom = f"[{mode}, {ecran}] {chemin}"
            verifier(not erreurs, f"{nom} : erreurs JavaScript {erreurs}")
            # Au fil (9e rubrique) n'existe que là où les données sont lisibles : pas sur le site public
            verifier(page.locator("#menu-principal > li").count() >= (8 if mode == "public" else 9), f"{nom} : menu incomplet")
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


def controler_films(navigateur, base):
    """Films (exemples) : la fiche montre titre, date, lieu, événement et personnes ; la description et les
    séquences sont des données internes, jamais affichées ni cherchées (choix de Samuel, 6/12/2026)."""
    internes = ["Une journée à la plage", "L'arrivée à la plage", "Le pique-nique", "La sortie de la mairie, puis"]
    for ecran, taille in ECRANS.items():
        contexte = navigateur.new_context(viewport=taille)
        page, erreurs, _ = ouvrir(contexte, base + "films/index.html")
        nom = f"[films, {ecran}]"
        texte = page.inner_text("main")
        verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
        verifier(page.locator("article.film").count() == 2, f"{nom} les deux films d'exemple doivent s'afficher")
        for attendu in ("Vacances à la plage", "été 1956"):
            verifier(attendu in texte, f"{nom} « {attendu} » absent de la carte")
        page.locator("article.film").first.locator("button").first.click()
        verifier(page.locator("#fiche-film[open]").count() == 1, f"{nom} toucher un film doit ouvrir sa fiche")
        fiche = page.inner_text("#fiche-film")
        for attendu in ("Vacances à la plage", "été 1956", "Mohammédia, Maroc", "Congés payés", "Lieu", "Événement"):
            verifier(attendu in fiche, f"{nom} « {attendu} » absent de la fiche")
        texte += fiche
        verifier(debordement(page) <= 1, f"{nom} la fiche déborde")
        for interne in internes + ["Séquences", "Support et durée", "Super 8"]:
            verifier(interne not in texte, f"{nom} « {interne} » ne doit pas s'afficher")
        page.keyboard.press("Escape")
        verifier(page.locator("#fiche-film[open]").count() == 0, f"{nom} Échap doit refermer la fiche")
        verifier(page.locator(".film ol, .film h3").count() == 0, f"{nom} plus de liste de séquences")
        contexte.close()
    contexte = navigateur.new_context(viewport=ECRANS["telephone"])
    page, erreurs, _ = ouvrir(contexte, base + "au-fil/index.html?genre=films", attente=600)
    texte = page.inner_text("main")
    verifier(not erreurs and "Vacances à la plage" in texte, "[au fil, films] les cartes des films doivent s'afficher")
    verifier(not [i for i in internes if i in texte], "[au fil, films] la description ne doit pas s'afficher")
    page, erreurs, _ = ouvrir(contexte, base + "recherche/index.html#q=pique-nique", attente=800)
    verifier(not page.locator('.resultat-recherche a[href*="films/"]').count(),
             "[recherche] une séquence de film ne doit pas être cherchée")
    page, erreurs, _ = ouvrir(contexte, base + "recherche/index.html#q=Congés", attente=800)
    verifier(page.locator('.resultat-recherche a[href*="films/"]').count() >= 1,
             "[recherche] l'événement d'un film doit être cherché")
    contexte.close()


# Lecteur vidéo simulé : les films d'exemple reçoivent un fichier, play()/pause() ne font que changer l'état
LECTEUR_SIMULE = """(() => {
  let films;
  Object.defineProperty(window, 'FILMS', { configurable: true, get() { return films; },
    set(v) { ((v && v.films) || []).forEach(f => { f.fichier = 'essai-film.mp4'; }); films = v; } });
  const P = HTMLMediaElement.prototype;
  Object.defineProperty(P, 'paused', { configurable: true, get() { return this._lit !== true; } });
  Object.defineProperty(P, 'ended', { configurable: true, get() { return false; } });
  P.load = function () {};
  P.play = function () { if (!this._lit) { this._lit = true; this.dispatchEvent(new Event('play')); } return Promise.resolve(); };
  P.pause = function () { if (this._lit) { this._lit = false; this.dispatchEvent(new Event('pause')); } };
})();"""


def controler_lecture_auto(navigateur, base):
    """Au fil, films (choix de Samuel, 6/12/2026) : un film démarre seul, son coupé, quand il est à l'écran ;
    « Activer le son » ; pause quand il sort de l'écran ou que la page passe en arrière-plan, reprise au retour."""
    nom = "[au fil, lecture automatique]"
    contexte = navigateur.new_context(viewport=ECRANS["telephone"])
    contexte.add_init_script(LECTEUR_SIMULE)
    page, erreurs, _ = ouvrir(contexte, base + "au-fil/index.html?genre=films", attente=600)
    etat = "() => [...document.querySelectorAll('.fil-carte video')].map(v => ({ lit: !v.paused, muet: v.muted, bouton: !(v.parentElement.querySelector('.fil-son') || { hidden: true }).hidden }))"
    verifier(page.locator(".fil-carte video").count() == 2, f"{nom} les deux films doivent avoir un lecteur")
    page.evaluate("document.body.appendChild(Object.assign(document.createElement('div'), { style: 'height:3000px' }))")
    page.evaluate("document.querySelectorAll('.fil-carte video')[0].scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(400)
    v = page.evaluate(etat)
    verifier(v[0]["lit"] and v[0]["muet"] and v[0]["bouton"], f"{nom} le film à l'écran doit démarrer seul, son coupé, avec « Activer le son » : {v}")
    verifier(sum(x["lit"] for x in v) == 1, f"{nom} un seul film à la fois : {v}")
    page.locator(".fil-son:visible").first.click()
    page.wait_for_timeout(150)
    v = page.evaluate(etat)
    verifier(v[0]["lit"] and not v[0]["muet"] and not v[0]["bouton"], f"{nom} « Activer le son » doit rétablir le son : {v}")
    page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(400)
    v = page.evaluate(etat)
    verifier(not any(x["lit"] for x in v), f"{nom} un film sorti de l'écran doit se mettre en pause : {v}")
    page.evaluate("document.querySelectorAll('.fil-carte video')[1].scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(400)
    v = page.evaluate(etat)
    verifier(v[1]["lit"] and not v[1]["muet"], f"{nom} le film suivant démarre avec le son une fois le son activé : {v}")
    page.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
    v = page.evaluate(etat)
    verifier(not any(x["lit"] for x in v), f"{nom} pause quand la page passe en arrière-plan : {v}")
    page.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_timeout(150)
    v = page.evaluate(etat)
    verifier(v[1]["lit"], f"{nom} reprise au retour sur la page : {v}")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    # Film regardé sur la télévision (AirPlay) : il continue quand on fait défiler ou qu'on quitte la page,
    # et aucun autre film ne démarre seul par-dessus (7/12/2026)
    page.evaluate("document.querySelectorAll('.fil-carte video')[1].pause(); document.querySelectorAll('.fil-carte video')[0].scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(400)
    page.evaluate("const v = document.querySelectorAll('.fil-carte video')[0]; Object.defineProperty(v, 'webkitCurrentPlaybackTargetIsWireless', { configurable: true, get: () => true }); if (v.paused) v.play()")
    page.evaluate("document.querySelectorAll('.fil-carte video')[1].scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(400)
    v = page.evaluate(etat)
    verifier(v[0]["lit"] and not v[1]["lit"], f"{nom} un film sur la télévision continue et aucun autre ne démarre seul : {v}")
    page.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
    v = page.evaluate(etat)
    verifier(v[0]["lit"], f"{nom} un film sur la télévision continue quand l'iPad passe à autre chose : {v}")
    contexte.close()
    # Moins d'animations demandées : pas de démarrage automatique
    contexte = navigateur.new_context(viewport=ECRANS["telephone"], reduced_motion="reduce")
    contexte.add_init_script(LECTEUR_SIMULE)
    page, erreurs, _ = ouvrir(contexte, base + "au-fil/index.html?genre=films", attente=600)
    page.evaluate("document.querySelectorAll('.fil-carte video')[0].scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(400)
    verifier(not any(x["lit"] for x in page.evaluate(etat)), f"{nom} pas de démarrage seul quand l'appareil demande moins d'animations")
    contexte.close()


PAGE_ENVOI_FILMS = """<!doctype html><html lang="fr"><meta charset="utf-8"><title>Films</title>
<p><input id="fichiers-films" type="file" multiple></p><ol id="envois-films"></ol><div id="liste-films-r2"></div>
<p id="message-films">Chargement…</p>
<script>window.__textes = []; new MutationObserver(() => document.querySelectorAll('.etat-envoi').forEach(e => window.__textes.push(e.textContent)))
  .observe(document.documentElement, { subtree: true, childList: true, characterData: true });</script>
<script src="assets/js/administration-films.js"></script></html>"""


PAGE_TELE = """<!doctype html><html lang="fr"><meta charset="utf-8"><title>Films</title>
<link rel="stylesheet" href="assets/css/site.css"><body data-racine="" data-page="films"><nav data-nav></nav><main class="page">
<article class="film"><div class="film__media"><div class="ecran"><video controls preload="none" playsinline src="prive/videos/VHS001-S001.mp4"></video></div></div><div>Fiche</div></article>
<article class="film"><div class="film__media"><div class="ecran"><video controls preload="none" playsinline src="prive/videos/VHS001-S002.mp4"></video></div></div><div>Fiche</div></article>
</main><script src="assets/js/site.js"></script></body></html>"""

AIRPLAY_SIMULE = """window.WebKitPlaybackTargetAvailabilityEvent = function () {};
HTMLMediaElement.prototype.webkitShowPlaybackTargetPicker = function () {
  window.__choix = (window.__choix || []).concat([this.getAttribute('src')]);
};"""


def controler_tele(navigateur):
    """Films : bouton « Regarder sur la télé » (AirPlay), seulement dans l'espace famille, quand une télévision
    est disponible et que le lien signé existe ; la vidéo reçoit ce lien avant l'ouverture du choix (7/12/2026)."""
    nom = "[films, télévision]"
    with tempfile.TemporaryDirectory() as tmp:
        d = Path(tmp)
        (d / "assets/js").mkdir(parents=True)
        (d / "assets/css").mkdir(parents=True)
        (d / "assets/js/site.js").write_text("window.ESPACE_FAMILLE = true;\n" + (RACINE / "assets/js/site.js").read_text(encoding="utf-8"), encoding="utf-8")
        shutil.copy2(RACINE / "assets/css/site.css", d / "assets/css/site.css")
        (d / "index.html").write_text(PAGE_TELE, encoding="utf-8")
        with serveur(d) as base:
            for reponse_api in ("liens", "non réglé"):
                contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
                contexte.add_init_script(AIRPLAY_SIMULE)
                demandes = []

                def api(mode, route):
                    demandes.append(route.request.url)
                    if mode != "liens":
                        return route.fulfill(status=503, json={"erreur": "non réglé"})
                    cles = [c.split("=", 1)[1] for c in route.request.url.split("?", 1)[1].split("&")]
                    return route.fulfill(json={"expire": 2000000000, "liens": {c: "/tele/" + c + "?e=2000000000&s=essai" for c in cles}})
                contexte.route("**/api/tele?*", functools.partial(api, reponse_api))
                contexte.route("**/tele/**", lambda route: route.fulfill(status=404, body=""))
                contexte.route("**/prive/videos/**", lambda route: route.fulfill(status=404, body=""))
                page = contexte.new_page()
                erreurs = []
                page.on("pageerror", lambda e: erreurs.append(str(e)))
                page.goto(base + "index.html")
                if reponse_api == "liens":
                    try:
                        page.wait_for_function("document.querySelector('video').getAttribute('src').startsWith('/tele/')", timeout=5000)
                    except Exception:
                        pass   # le contrôle ci-dessous le signale
                page.wait_for_timeout(400)
                bouton = page.locator(".bouton-tele").first
                verifier(page.locator(".bouton-tele").count() == 2 and not bouton.is_visible(),
                         f"{nom} [{reponse_api}] un bouton par film, caché tant qu'aucune télévision n'est disponible")
                verifier(len(demandes) == 1 and "f=VHS001-S001.mp4" in demandes[0] and "f=VHS001-S002.mp4" in demandes[0],
                         f"{nom} [{reponse_api}] une seule demande de liens pour les films de la page : {demandes}")
                page.evaluate("""document.querySelectorAll('video').forEach(v => {
                  const e = new Event('webkitplaybacktargetavailabilitychanged'); e.availability = 'available'; v.dispatchEvent(e); })""")
                if reponse_api == "non réglé":
                    verifier(not bouton.is_visible() and page.get_attribute("video", "src") == "prive/videos/VHS001-S001.mp4",
                             f"{nom} sans lien signé (secret non réglé), pas de bouton et la vidéo garde son adresse")
                else:
                    verifier(bouton.is_visible() and bouton.inner_text().strip() == "Regarder sur la télé",
                             f"{nom} télévision disponible : le bouton « Regarder sur la télé » apparaît")
                    verifier(page.get_attribute("video", "src").startswith("/tele/VHS001-S001.mp4?e="),
                             f"{nom} la vidéo doit recevoir son lien « télé » avant le début du film")
                    hauteur = bouton.bounding_box()["height"]
                    verifier(hauteur >= 48, f"{nom} bouton trop petit pour l'iPad ({hauteur} px)")
                    bouton.click()
                    choix = page.evaluate("window.__choix || []")
                    verifier(choix == ["/tele/VHS001-S001.mp4?e=2000000000&s=essai"],
                             f"{nom} l'appui doit ouvrir le choix de la télévision avec le lien signé : {choix}")
                    page.evaluate("""(() => { const v = document.querySelector('video');
                      Object.defineProperty(v, 'webkitCurrentPlaybackTargetIsWireless', { configurable: true, get: () => true });
                      v.dispatchEvent(new Event('webkitcurrentplaybacktargetiswirelesschanged')); })()""")
                    verifier(bouton.get_attribute("aria-pressed") == "true" and "Sur la télé" in bouton.inner_text(),
                             f"{nom} pendant la lecture sur la télévision, le bouton le dit et permet de changer ou d'arrêter")
                    est_sous_ecran = page.evaluate("(() => { const b = document.querySelector('.bouton-tele'); return b.previousElementSibling.classList.contains('ecran') && b.parentElement.classList.contains('film__media'); })()")
                    verifier(est_sous_ecran, f"{nom} le bouton doit se placer sous l'écran du film")
                verifier(not erreurs, f"{nom} [{reponse_api}] erreurs JavaScript {erreurs}")
                contexte.close()
            # Hors de l'espace famille (site public, fichiers sur disque) : jamais de bouton ni de demande
            (d / "assets/js/site.js").write_text((RACINE / "assets/js/site.js").read_text(encoding="utf-8"), encoding="utf-8")
            contexte = navigateur.new_context(viewport=TABLETTE)
            contexte.add_init_script(AIRPLAY_SIMULE)
            demandes = []
            contexte.route("**/api/tele?*", lambda route: (demandes.append(1), route.fulfill(json={}))[1])
            contexte.route("**/prive/videos/**", lambda route: route.fulfill(status=404, body=""))
            page = contexte.new_page()
            page.goto(base + "index.html")
            page.wait_for_timeout(300)
            verifier(page.locator(".bouton-tele").count() == 0 and not demandes, f"{nom} site public : ni bouton ni demande de lien")
            contexte.close()


def controler_envoi_films(navigateur):
    """Administration des films (6/12/2026) : morceaux de 10 Mio, avancée en octets et temps restant, nouvel
    essai d'un morceau après une coupure, film déjà en ligne laissé tel quel. API R2 simulée."""
    nom = "[administration, envoi des films]"
    with tempfile.TemporaryDirectory() as tmp:
        d = Path(tmp)
        (d / "assets/js").mkdir(parents=True)
        shutil.copy2(RACINE / "assets/js/administration-films.js", d / "assets/js/administration-films.js")
        (d / "index.html").write_text(PAGE_ENVOI_FILMS, encoding="utf-8")
        with serveur(d) as base:
            contexte = navigateur.new_context(viewport=ECRANS["ordinateur"])
            page = contexte.new_page()
            erreurs, morceaux, appels = [], [], []
            page.on("pageerror", lambda e: erreurs.append(str(e)))
            coupure = {"faite": False}

            def api(route):
                action = route.request.url.split("/api/films/")[1].split("?")[0]
                appels.append(action)
                if action == "liste":
                    return route.fulfill(json={"films": [{"cle": "DVD001-S003.mp4", "taille": 100, "date": None}]})
                if action == "debut":
                    return route.fulfill(json={"cle": "DVD001-S005.mp4", "upload": "u1"})
                if action == "partie":
                    n = int(route.request.url.split("&n=")[1])
                    if n == 2 and not coupure["faite"]:
                        coupure["faite"] = True
                        return route.abort("connectionreset")
                    morceaux.append((n, len(route.request.post_data_buffer or b"")))
                    return route.fulfill(json={"n": n, "etag": f"e{n}"})
                if action == "fin":
                    return route.fulfill(json={"cle": "DVD001-S005.mp4", "taille": 25 * 1048576})
                return route.fulfill(json={})
            page.route("**/api/films/**", api)
            page.goto(base + "index.html")
            page.wait_for_timeout(300)
            page.set_input_files("#fichiers-films", [
                {"name": "DVD001-M001-S003_00-01-40_00-04-35.mp4", "mimeType": "video/mp4", "buffer": b"x" * 1000},
                {"name": "DVD001-S005.mp4", "mimeType": "video/mp4", "buffer": b"\0" * (25 * 1048576)},
            ])
            page.wait_for_function("document.body.textContent.includes('Terminé')", timeout=30000)
            texte = page.inner_text("body")
            textes = page.evaluate("window.__textes")
            verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
            verifier("Déjà en ligne" in texte, f"{nom} un film déjà en ligne doit être laissé tel quel")
            verifier("En ligne (25 Mo)" in texte, f"{nom} le film doit finir « En ligne » : {texte[-300:]}")
            verifier(sorted(morceaux) == [(1, 10485760), (2, 10485760), (3, 5242880)], f"{nom} morceaux de 10 Mio attendus : {morceaux}")
            verifier(any("nouvel essai" in t for t in textes), f"{nom} la coupure doit annoncer un nouvel essai")
            verifier(any("Mo sur 25 Mo" in t for t in textes), f"{nom} l'avancée doit se lire en Mo envoyés : {textes[-3:]}")
            verifier(appels.count("debut") == 1 and appels.count("fin") == 1 and "abandon" not in appels, f"{nom} appels : {appels}")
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
    tuiles = page.locator("#sommaire a.tuile__action[href*='lire.html#chapitre-']")
    verifier(tuiles.count() >= 13 and page.locator("#sommaire").get_by_text("Lire", exact=True).count() == 0,
             "[lecture] chaque tuile du sommaire doit ouvrir son chapitre, sans lien « Lire »")
    verifier(page.locator("#sommaire .partie-tuiles h2").count() >= 3 and debordement(page) <= 0, "[lecture] titres des parties entre les tuiles")
    page.locator("#choix-partie button").nth(2).click()
    verifier(0 < page.locator("#sommaire .tuile:visible").count() < tuiles.count(), "[lecture] une partie choisie masque les autres")
    vue = tuiles.locator("visible=true").first
    titre = vue.locator(".tuile__titre").inner_text()
    vue.click()
    page.wait_for_timeout(500)
    verifier(page.inner_text(".lecture__titre") == titre, f"[lecture] toucher la tuile ouvre « {titre} »")
    page.evaluate("history.back()")
    page.wait_for_timeout(600)
    verifier(page.locator("#choix-partie button").nth(2).get_attribute("aria-pressed") == "true" and page.locator("#sommaire .choisi").count() == 1,
             "[lecture] au retour, la partie choisie est retrouvée et le chapitre en cours signalé")
    page.locator("#page-livre").fill("40")
    page.locator("#lecture-acces form button").click()
    page.wait_for_timeout(500)
    verifier(page.inner_text(".lecture__titre") == "L'école" and "commence page 34" in page.inner_text("#lecture-note"),
             "[lecture] la page 40 du livre doit ouvrir le chapitre 3, qui commence page 34")
    verifier(page.locator(".lecture__texte em").count() >= 1, "[lecture] italiques absentes")
    verifier(page.locator(".lecture__folio").count() >= 2, "[lecture] repères de page absents")
    verifier(not page.locator("#numero-page").is_visible(), "[lecture] les options doivent être repliées à l'ouverture")
    page.locator("#ouvrir-reglages").click()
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
    page.locator("#lecture-acces a[href$='#reprendre']").click()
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


def controler_mise_en_page_lecture(navigateur, base):
    """Lire le livre (exemples), refonte : trois colonnes sur ordinateur, une colonne en grand sur tablette."""
    contexte = navigateur.new_context(viewport=ECRANS["ordinateur"])
    page, erreurs, _ = ouvrir(contexte, base + "livre/lire.html#chapitre-2", attente=600)
    verifier(page.locator("#lecture-sommaire").is_visible() and page.locator("#lecture-annexe").is_visible(),
             "[lecture ordinateur] les colonnes « chapitres » et « autour du chapitre » doivent être visibles")
    courant = page.locator('#lecture-sommaire a[aria-current="page"]')
    verifier(courant.count() == 1 and "L'enfance à Oran" in courant.inner_text(),
             "[lecture ordinateur] le chapitre ouvert doit être marqué dans la colonne de gauche")
    verifier(page.locator("#lecture-annexe .lecture__voix").count() == 1,
             "[lecture ordinateur] la voix du chapitre 2 doit être dans la colonne de droite")
    verifier(page.locator("#lecture-annexe .lecture-annexe__photos img").count() >= 1,
             "[lecture ordinateur] les photos du chapitre 2 doivent être dans la colonne de droite")
    verifier(not page.locator(".lecture-outils__sommaire").is_visible(),
             "[lecture ordinateur] le lien « Sommaire » de la barre fait doublon avec la colonne de gauche")
    verifier(page.evaluate("() => { const a = document.getElementById('lecture-annexe'); return a.scrollWidth <= a.clientWidth; }"),
             "[lecture ordinateur] la colonne de droite déborde")
    verifier(debordement(page) <= 0, "[lecture ordinateur] la page déborde en largeur")
    page.locator('#lecture-sommaire a:has-text("L\'école")').click()
    page.wait_for_timeout(500)
    verifier(page.inner_text(".lecture__titre") == "L'école" and page.locator("#lecture-annexe .lecture__voix").count() == 0,
             "[lecture ordinateur] la colonne de gauche doit ouvrir le chapitre 3, sans la voix du chapitre 2")
    verifier(not erreurs, f"[lecture ordinateur] erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()

    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    page, erreurs, _ = ouvrir(contexte, base + "livre/lire.html#chapitre-2", attente=600)
    verifier(not page.locator("#lecture-sommaire").is_visible() and not page.locator(".lecture-annexe__photos").is_visible(),
             "[lecture tablette] une seule colonne : pas de colonnes latérales")
    mesures = page.evaluate("""() => ({
      texte: parseFloat(getComputedStyle(document.querySelector('.lecture__texte')).fontSize),
      voixApresTitre: document.querySelector('.lecture__tete').nextElementSibling === document.querySelector('.lecture__voix'),
      bouton: (document.querySelector('.lecture__voix .ecouter') || {getBoundingClientRect: () => ({height: 99})}).getBoundingClientRect().height,
      suite: Math.min(...[...document.querySelectorAll('.lecture-suite a')].map(a => a.getBoundingClientRect().height)),
      choix: document.querySelector('.lecture-outils select').getBoundingClientRect().height,
      haut: document.querySelector('.lecture-outils').getBoundingClientRect().top })""")
    verifier(mesures["texte"] >= 20, f"[lecture tablette] texte trop petit ({mesures['texte']} px)")
    verifier(mesures["voixApresTitre"], "[lecture tablette] la voix doit être juste sous le titre du chapitre")
    # (les exemples n'ont pas de fichier audio : le bouton n'est mesuré que s'il existe)
    verifier(mesures["bouton"] >= 56, f"[lecture tablette] bouton « écouter » trop petit ({mesures['bouton']} px)")
    verifier(mesures["suite"] >= 64, f"[lecture tablette] boutons « chapitre précédent / suivant » trop petits ({mesures['suite']} px)")
    verifier(mesures["choix"] >= 48, f"[lecture tablette] liste des chapitres trop petite ({mesures['choix']} px)")
    verifier(mesures["haut"] >= 0, "[lecture tablette] à l'ouverture d'un chapitre, la barre « Sommaire » doit rester visible")
    verifier(debordement(page) <= 0, "[lecture tablette] la page déborde en largeur")
    verifier(not erreurs, f"[lecture tablette] erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()


def controler_filtres_boutons(navigateur, base):
    """V2 : les filtres de « La voix de Mamili » sont des boutons, plus des listes déroulantes."""
    for ecran, taille in (("tablette", TABLETTE), ("ordinateur", ECRANS["ordinateur"])):
        contexte = navigateur.new_context(viewport=taille, has_touch=ecran == "tablette")
        page, erreurs, _ = ouvrir(contexte, base + "voix/index.html", attente=600)
        nom = f"[filtres, {ecran}]"
        verifier(page.locator("main select").count() == 0, f"{nom} plus de liste déroulante")
        verifier(page.locator(".champ-recherche input").first.is_visible(), f"{nom} la recherche doit rester visible")
        total = page.locator(".tuile:visible").count()
        boutons = page.locator("#choix-type button")
        verifier(boutons.count() >= 2 and boutons.first.get_attribute("aria-pressed") == "true", f"{nom} boutons de tri absents")
        verifier(min(b.bounding_box()["height"] for b in boutons.all()) >= (44 if ecran == "tablette" else 32), f"{nom} boutons trop petits")
        boutons.nth(1).click()
        page.wait_for_timeout(200)
        verifier(0 < page.locator(".tuile:visible").count() < total, f"{nom} un bouton doit filtrer les extraits")
        verifier(debordement(page) <= 0, f"{nom} la page déborde")
        verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
        contexte.close()


def controler_films_albums(navigateur, base):
    """Films (exemples) : albums par personne, lieu, année, événement et à préciser, comme les photos
    (demande de Samuel du 7/12/2026) ; un album filtre la liste, l'adresse garde le filtre."""
    for ecran, taille in (("tablette", TABLETTE), ("ordinateur", ECRANS["ordinateur"])):
        nom = f"[films, albums, {ecran}]"
        contexte = navigateur.new_context(viewport=taille, has_touch=ecran == "tablette")
        page, erreurs, _ = ouvrir(contexte, base + "films/index.html", attente=500)
        onglets = page.locator("[data-tri-films]").all_inner_texts()
        verifier(onglets == ["Tous les films", "Par personne", "Par lieu", "Par année", "Par événement", "Films à préciser"], f"{nom} onglets : {onglets}")
        verifier(page.get_attribute('[data-tri-films="tous"]', "aria-pressed") == "true" and not page.locator("#albums-films-liste").is_visible()
                 and page.locator("article.film:visible").count() == 2, f"{nom} la page s'ouvre sur « Tous les films », sans albums")
        page.click('[data-tri-films="annee"]')
        annees = page.locator("#albums-films-liste .album strong").all_inner_texts()
        verifier(annees == ["1956", "1968"], f"{nom} albums par année : {annees}")
        verifier(page.inner_text("#films-titre") == "Tous les films" and page.locator("article.film:visible").count() == 2,
                 f"{nom} sans album choisi, tous les films")
        page.locator("#albums-films-liste .album").first.click()
        page.wait_for_timeout(300)
        verifier(page.locator("article.film:visible").count() == 1 and page.inner_text("#films-titre") == "1956"
                 and page.locator("#films-tout").is_visible() and "annee=1956" in page.evaluate("location.search"),
                 f"{nom} l'album 1956 ne garde que son film, porte son nom et se note dans l'adresse")
        verifier("1 sur 2 films" in page.inner_text("#films-compte"), f"{nom} nombre de films : {page.inner_text('#films-compte')}")
        page.click("#films-tout")
        page.wait_for_timeout(200)
        verifier(page.locator("article.film:visible").count() == 2 and "annee" not in page.evaluate("location.search"),
                 f"{nom} « Voir tous les films » remet tous les films")
        page.click('[data-tri-films="personne"]')
        personnes = page.locator("#albums-films-liste .album strong").all_inner_texts()
        verifier("Antoinette Ferrer (Mamie Toinette)" in personnes and "Lucienne Ferrer" in personnes,
                 f"{nom} albums par personne, noms complets : {personnes}")
        page.locator('#albums-films-liste .album:has-text("Antoinette Ferrer")').click()
        page.wait_for_timeout(200)
        verifier(page.locator("article.film:visible").count() == 1, f"{nom} l'album d'une personne ne garde que ses films")
        page.click('[data-tri-films="lieu"]')
        page.wait_for_timeout(200)
        verifier(page.locator("article.film:visible").count() == 2 and page.locator("#albums-films-liste .album").count() == 2,
                 f"{nom} changer d'onglet repart de tous les films ; deux lieux")
        page.click('[data-tri-films="evenement"]')
        evenements = page.locator("#albums-films-liste .album strong").all_inner_texts()
        verifier(evenements == ["Congés payés", "Mariage de Lucienne et Pierre"], f"{nom} albums par événement, dans l'ordre des dates : {evenements}")
        page.click('[data-tri-films="preciser"]')
        verifier("rien à préciser" in page.inner_text("#albums-films-intro"), f"{nom} films complets : rien à préciser")
        page.click('[data-tri-films="lieu"]')
        page.locator("#albums-films-liste .album").first.click()
        page.wait_for_timeout(200)
        page.click('[data-tri-films="tous"]')
        page.wait_for_timeout(200)
        verifier(page.locator("article.film:visible").count() == 2 and page.inner_text("#films-titre") == "Tous les films"
                 and not page.locator("#albums-films-liste").is_visible(), f"{nom} « Tous les films » retire l'album choisi")
        page.close()
        page, erreurs, _ = ouvrir(contexte, base + "films/index.html", attente=400)
        verifier(page.get_attribute('[data-tri-films="tous"]', "aria-pressed") == "true", f"{nom} à chaque visite, la page s'ouvre sur « Tous les films »")
        verifier(debordement(page) <= 1, f"{nom} la page déborde")
        verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
        page.close()
        # lien d'une autre page
        page, erreurs, _ = ouvrir(contexte, base + "films/index.html?lieu=Montpellier%2C%20France", attente=500)
        verifier(page.get_attribute('[data-tri-films="lieu"]', "aria-pressed") == "true" and page.locator("article.film:visible").count() == 1
                 and page.inner_text("#films-titre") == "Montpellier, France", f"{nom} ?lieu= ouvre l'onglet et l'album du lieu")
        page.close()
        page, erreurs, _ = ouvrir(contexte, base + "films/index.html?lieu=Montpellier%2C%20France#f01", attente=500)
        verifier(page.locator("#fiche-film[open]").count() == 1 and "Vacances à la plage" in page.inner_text("#fiche-film"), f"{nom} un film visé par l'adresse (#f01) doit s'ouvrir")
        verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
        page.close()
        contexte.close()
    # Un même lieu écrit avec ou sans son pays ne fait qu'un album (Samuel, 7/12/2026 : « Fonsorbes »,
    # « Fonsorbes, France » et « Toulouse » apparaissaient séparément ; les deux premiers auraient dû être reconnus).
    nom = "[films, lieu avec ou sans pays]"
    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    contexte.add_init_script("""Object.defineProperty(window, "FILMS", { configurable: true, get() { return undefined; },
      set(v) { (v.films || []).forEach(f => { if (f.lieu === "Mohammédia, Maroc") f.lieu = "Montpellier"; });
               Object.defineProperty(window, "FILMS", { value: v, writable: true, configurable: true }); } });""")
    page, erreurs, _ = ouvrir(contexte, base + "films/index.html", attente=500)
    page.click('[data-tri-films="lieu"]')
    lieux = page.locator("#albums-films-liste .album strong").all_inner_texts()
    verifier(lieux == ["Montpellier"], f"{nom} « Montpellier » et « Montpellier, France » : un seul album, écriture courte : {lieux}")
    page.locator("#albums-films-liste .album").first.click()
    page.wait_for_timeout(200)
    verifier(page.locator("article.film:visible").count() == 2, f"{nom} l'album garde les deux films")
    page.close()
    page, erreurs2, _ = ouvrir(contexte, base + "films/index.html?lieu=Montpellier%2C%20France", attente=500)
    verifier(page.locator("article.film:visible").count() == 2, f"{nom} un ancien lien avec le pays montre aussi les deux films")
    verifier(not erreurs and not erreurs2, f"{nom} erreurs JavaScript {erreurs + erreurs2}")
    page.close()
    contexte.close()


def controler_navigation(navigateur, base, mode):
    """Barre du bas et panneau « Tout le site » sur tablette, menu complet et outils sur ordinateur."""
    barre_attendue = ["Accueil", "Photos de famille", "Films de famille", "Tout le site"] if mode == "public" \
        else ["Accueil", "Photos de famille", "Au fil des souvenirs", "Films de famille", "Tout le site"]
    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    page, erreurs, _ = ouvrir(contexte, base + "voix/index.html")
    nom = f"[{mode}, tablette]"
    verifier(page.locator(".barre-onglets").is_visible(), f"{nom} barre du bas absente")
    textes = [" ".join(t.split()) for t in page.locator(".barre-onglets > ul > li").all_inner_texts()]
    verifier(textes == barre_attendue, f"{nom} barre du bas : {textes}")
    verifier(not page.locator("#menu-principal").is_visible(), f"{nom} le menu complet ne doit pas s'afficher sur tablette")
    hauteurs = page.evaluate("[...document.querySelectorAll('.barre-onglets a, .barre-onglets button, .lecture button, .bandeau__chercher')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)")
    verifier(hauteurs and min(hauteurs) >= 44, f"{nom} boutons du haut et du bas trop petits pour le doigt : {hauteurs}")
    page.locator(".barre-onglets button").click()
    verifier(page.locator("#tout-le-site").is_visible() and page.locator("#tout-le-site a").count() >= (9 if mode == "public" else 12),
             f"{nom} « Tout le site » doit ouvrir la liste complète")
    page.keyboard.press("Escape")
    verifier(page.locator("#tout-le-site").is_hidden(), f"{nom} Échap doit refermer « Tout le site »")
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(200)
    bas = page.evaluate("[document.querySelector('.pied').getBoundingClientRect().bottom, document.querySelector('.barre-onglets').getBoundingClientRect().top]")
    verifier(bas[0] <= bas[1] + 1, f"{nom} le bas de page est caché par la barre : {bas}")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()
    contexte = navigateur.new_context(viewport=ECRANS["ordinateur"])
    page, erreurs, _ = ouvrir(contexte, base + "voix/index.html")
    nom = f"[{mode}, ordinateur]"
    verifier(page.locator("#menu-principal").is_visible() and not page.locator(".barre-onglets").is_visible(),
             f"{nom} menu complet attendu, sans barre du bas")
    menu = [" ".join(t.split()) for t in page.locator("#menu-principal > li").all_inner_texts()]
    verifier(menu[:2] == ["Accueil", "Photos de famille"] and "Les livres" in menu and "La voix de Mamili" in menu, f"{nom} menu : {menu}")
    verifier(page.locator(".bandeau__liens a", has_text="Participer").is_visible(), f"{nom} « Participer » absent du haut de page")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()


def controler_accueil(navigateur, base, mode):
    """Accueil de l'espace famille : une photo au hasard, reprise, rangées par rubrique, tout le site."""
    contexte = navigateur.new_context(viewport=ECRANS["ordinateur"])
    page, erreurs, _ = ouvrir(contexte, base + "index.html", attente=600)
    nom = f"[{mode}, accueil]"
    if mode == "public":
        verifier(page.locator(".accueil--famille").count() == 0, f"{nom} le site public ne doit pas montrer l'accueil de la famille")
        page.close()
        contexte.close()
        return
    verifier(page.locator(".accueil--famille").count() == 1, f"{nom} accueil de la famille absent")
    verifier(page.locator(".accueil-note").is_visible(), f"{nom} avertissement « réservé à la famille » absent")
    if mode == "exemples":
        verifier(page.locator(".affiche img").count() >= 1 and page.locator(".affiche a", has_text="Voir la photo").is_visible(), f"{nom} la photo du jour manque")
        titres = page.locator("#accueil-rangees h2").all_inner_texts()
        for t in ("Photos par époque", "Films de famille", "La voix de Mamili", "Livre - Les mémoires de Mamili", "Livre - Sur le chemin de Compostelle", "Vous pouvez aider"):
            verifier(t in titres, f"{nom} rangée « {t} » absente : {titres}")
        verifier(page.locator("#accueil-tuiles a").count() >= 9, f"{nom} « Tout le site » incomplet")
        verifier(page.locator("#accueil-reprendre").count() == 0, f"{nom} rien à reprendre à la première visite")
        page.evaluate("localStorage.setItem('memoires-lecture-livre', JSON.stringify({chapitre: 3, position: 0.4, le: new Date().toISOString()}))")
        page.reload()
        page.wait_for_timeout(500)
        verifier("Chapitre 3" in page.inner_text("#accueil-reprendre"), f"{nom} « Reprendre » doit proposer le chapitre 3")
        # Chapitre lu jusqu'au bout : le suivant est proposé. Le prologue n'est pas annoncé deux fois.
        for chapitre, position, attendu, adresse in ((3, 0.98, "À suivre", "#chapitre-4"), (0, 0.4, "Les mémoires de Mamili", "#reprendre")):
            page.evaluate("([c, p]) => localStorage.setItem('memoires-lecture-livre', JSON.stringify({chapitre: c, position: p, le: new Date().toISOString()}))", [chapitre, position])
            page.reload()
            page.wait_for_timeout(500)
            carte = page.locator("#accueil-reprendre .carte-media")
            verifier(attendu in carte.inner_text() and carte.get_attribute("href").endswith(adresse) and carte.inner_text().count("Prologue") <= 1,
                     f"{nom} « Reprendre » du chapitre {chapitre} à {position} : {carte.inner_text()!r} vers {carte.get_attribute('href')}")
        # Une photo choisie pour un enregistrement ou une partie l'emporte ; sans photo qui corresponde, le pictogramme
        choix = page.evaluate("({ voix: VOIX.extraits[0].id, partie: 'partie-' + LIVRE.parties[0].numero, photo: PHOTOTHEQUE.photos.filter(p => p.numero && p.images)[0] })")
        page.route("**/prive/illustrations.js", lambda r: r.fulfill(content_type="text/javascript",
                   body="window.ILLUSTRATIONS = " + json.dumps({choix["voix"]: choix["photo"]["numero"], choix["partie"]: choix["photo"]["numero"]})))
        page.reload()
        page.wait_for_timeout(500)
        for lien in ("voix/index.html#" + choix["voix"], "livre/index.html#" + choix["partie"]):
            source = page.locator(f'#accueil-rangees a[href$="{lien}"] img').first.get_attribute("src")
            verifier(source.endswith(choix["photo"]["images"].get("miniature") or choix["photo"]["images"]["web"]), f"{nom} photo choisie pour {lien} non affichée : {source}")
        page.unroute("**/prive/illustrations.js")
        page.locator("#accueil-reprendre .lien-effacer").click()
        verifier(page.locator("#accueil-reprendre").count() == 0 and page.evaluate("localStorage.getItem('memoires-lecture-livre')") is None,
                 f"{nom} « Effacer cette liste » doit oublier les reprises")
        page.close()
        contexte.close()
        contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
        page, erreurs2, _ = ouvrir(contexte, base + "index.html", attente=600)
        erreurs += erreurs2
        verifier(page.locator(".affiche").is_visible() and debordement(page) <= 1, f"{nom} la page déborde sur tablette")
    else:
        verifier("arriveront" in page.inner_text(".affiche"), f"{nom} sans données, un message doit remplacer la photo du jour")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()


DONNER_DU_SON = """Object.defineProperty(window, "VOIX", { configurable: true, get() { return undefined; },
  set(v) { (v.extraits || []).forEach(x => { x.audio = "prive/audio/" + x.id + ".mp3"; });
           Object.defineProperty(window, "VOIX", { value: v, writable: true, configurable: true }); } });"""


def controler_lecteur_audio(navigateur, base):
    """La voix en tuiles (titre du chapitre, année, parties entre les tuiles) ; un seul lecteur, en bas."""
    for ecran, taille in (("telephone", ECRANS["telephone"]), ("tablette", TABLETTE), ("ordinateur", ECRANS["ordinateur"])):
        nom = f"[lecteur audio, {ecran}]"
        contexte = navigateur.new_context(viewport=taille, has_touch=ecran != "ordinateur")
        contexte.add_init_script(DONNER_DU_SON)
        page, erreurs, _ = ouvrir(contexte, base + "voix/index.html")
        lecteur = page.locator(".mini-lecteur")
        verifier(not lecteur.is_visible() and page.locator("audio").count() == 1, f"{nom} un seul <audio>, lecteur absent avant la première écoute")
        ecarts = page.evaluate("""() => { const chapitres = {}; LIVRE.parties.forEach(p => p.chapitres.forEach(c => chapitres[c.numero] = [c, p]));
          return VOIX.extraits.filter(v => v.chapitre && chapitres[v.chapitre.numero]).filter(v => {
            const [c, p] = chapitres[v.chapitre.numero], t = document.getElementById(v.id);
            return t.querySelector('.tuile__titre').textContent !== c.titre || !t.querySelector('.tuile__detail').textContent.startsWith(c.annees || 'Chapitre')
              || !t.closest('.partie-tuiles').querySelector('h2').textContent.includes(p.titre); }).map(v => v.id); }""")
        verifier(ecarts == [], f"{nom} titre du chapitre, année et partie : {ecarts}")
        verifier(page.locator(".partie-tuiles h2").count() >= 2, f"{nom} titres des parties entre les tuiles")
        tuile = page.locator(".tuile__action").first
        attendu = tuile.locator(".tuile__titre").inner_text().strip()
        tuile.click()
        page.wait_for_timeout(200)
        verifier(lecteur.is_visible() and page.inner_text(".mini-lecteur__titre").strip() == attendu, f"{nom} le lecteur du bas porte le titre de la tuile")
        verifier(page.locator(".choisi").count() == 1 and tuile.get_attribute("aria-current") == "true", f"{nom} la tuile choisie est signalée")
        for zoom in ("", "160%"):
            page.evaluate("z => { document.documentElement.style.fontSize = z; }", zoom)
            mesures = page.evaluate("""() => { const r = n => n.getBoundingClientRect(), b = r(document.querySelector('.mini-lecteur'));
              const boutons = [...document.querySelectorAll('.mini-lecteur button')].map(r);
              return { petit: Math.min(...boutons.map(x => Math.min(x.width, x.height))), dehors: boutons.some(x => x.left < b.left || x.right > b.right || x.bottom > b.bottom), n: boutons.length }; }""")
            verifier(mesures["n"] == 4 and mesures["petit"] >= 44 and not mesures["dehors"], f"{nom} boutons du lecteur, texte {zoom or 'normal'} : {mesures}")
            verifier(debordement(page) <= 0, f"{nom} la page déborde, texte {zoom or 'normal'}")
        verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
        contexte.close()


def controler_livre_raconte(navigateur, base, dossier):
    """Le livre raconté en images : les sons s'enchaînent, les photos suivent, pause, plein écran, reprise."""
    with wave.open(str(dossier / "essai-son.wav"), "wb") as w:   # 3 secondes de silence
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(8000)
        w.writeframes(b"\0\0" * 8000 * 3)
    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    # Les exemples fictifs n'ont pas de son : on en donne un, avec une durée courte
    contexte.add_init_script("""let voix; Object.defineProperty(window, 'VOIX', { configurable: true, get: () => voix, set: v => {
      voix = v; (v.extraits || []).forEach(e => { e.audio = 'essai-son.wav'; e.duree = '0:03'; }); } });
      HTMLImageElement.prototype.decode = () => Promise.reject(new DOMException('refus', 'EncodingError'));""")
    page, erreurs, _ = ouvrir(contexte, base + "livre/index.html")
    nom = "[livre raconté]"
    page.get_by_role("link", name="Écouter le livre en images").click()
    page.wait_for_selector(".raconte-liste__chapitre")
    nb = page.locator(".raconte-liste__chapitre").count()
    verifier(nb >= 2, f"{nom} chapitres racontés absents de la liste ({nb})")
    page.get_by_role("button", name="Écouter depuis le début").click()
    page.wait_for_timeout(500)
    verifier(page.locator(".raconte__titre").is_visible() and page.locator(".raconte__lecture").inner_text() == "Pause", f"{nom} le titre et la lecture doivent démarrer")
    verifier(page.locator("[aria-current]").filter(has=page.locator(".raconte-liste__titre")).count() == 1, f"{nom} chapitre en cours non signalé")
    hauteur = page.evaluate("Math.min(...[...document.querySelectorAll('.raconte__commandes button')].map(b => b.getBoundingClientRect().height))")
    verifier(hauteur >= 48, f"{nom} boutons trop petits ({hauteur} px)")
    page.wait_for_function("document.querySelectorAll('.raconte__couche.visible').length === 1", timeout=5000)   # decode() est refusé ici
    verifier(page.locator(".raconte__legende a").count() == 1, f"{nom} lien vers la fiche de la photo absent")
    page.wait_for_function("!document.querySelector('.raconte__etat').textContent.startsWith('Chapitre 2,')", timeout=8000)
    verifier("Chapitre 5" in page.inner_text(".raconte__etat"), f"{nom} le chapitre suivant doit s'enchaîner : {page.inner_text('.raconte__etat')}")
    page.locator(".raconte__lecture").click()
    page.wait_for_timeout(200)
    verifier(page.locator(".raconte__lecture").inner_text() == "Écouter", f"{nom} la pause ne marche pas")
    page.get_by_role("button", name="Plein écran", exact=True).click()
    page.wait_for_timeout(400)
    cadre = page.locator("#raconte").bounding_box()
    verifier(cadre["width"] >= TABLETTE["width"] and page.get_by_role("button", name="Quitter le plein écran").is_visible(), f"{nom} plein écran : {cadre}")
    page.get_by_role("button", name="Quitter le plein écran").click()
    page.wait_for_timeout(300)
    verifier(page.locator(".raconte--plein").count() == 0, f"{nom} le plein écran ne se ferme pas")
    page.reload()
    page.wait_for_selector(".raconte__depart")
    verifier(page.locator(".raconte__depart").inner_text() == "Reprendre : chapitre 5", f"{nom} reprise : {page.locator('.raconte__depart').inner_text()}")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()


def controler_compostelle(navigateur, base):
    """Le second livre (exemples) : sommaire par jour, lecture, reprise et marque-pages séparés de ceux du premier, recherche."""
    nom = "[compostelle]"
    contexte = navigateur.new_context(viewport=ECRANS["telephone"])
    page, erreurs, _ = ouvrir(contexte, base + "livre/lire.html#chapitre-2")
    page.locator("#poser-signet").click()
    page.goto(base + "livre/index.html")
    page.locator(".choix-livre a", has_text="Compostelle").click()
    page.wait_for_timeout(400)
    verifier(page.locator("#sommaire-compostelle .tuile").count() == 4 and "Jour 1 · 1er avril 1950 · 18 km" in page.inner_text("#chapitre-1"), f"{nom} une tuile par étape")
    verifier(page.locator(".choix-livre [aria-current]").inner_text() == "Sur le chemin de Compostelle" and "Reprendre" not in page.inner_text("#lecture-acces"),
             f"{nom} livre ouvert signalé, et rien à reprendre du premier livre")
    page.locator("#chapitre-2 a").click()
    page.wait_for_timeout(400)
    verifier(page.inner_text(".lecture__titre") == "Arzew – Mostaganem" and "Jour 2 sur 2" in page.inner_text(".lecture__tete") and "2 avril 1950, 21 km" in page.inner_text(".lecture__infos"),
             f"{nom} en-tête du jour : {page.inner_text('.lecture__tete')!r}")
    page.locator("#ouvrir-reglages").click()
    verifier("Aucun pour le moment" in page.inner_text(".lecture-signets") and page.locator("#aller-page").count() == 0, f"{nom} marque-pages mêlés à ceux du premier livre")
    page.locator("#ouvrir-reglages").click()
    page.locator("#poser-signet").click()
    verifier(page.locator("#poser-signet").get_attribute("aria-pressed") == "true", f"{nom} marque-page non posé")
    page.locator(".lecture-suite__suivant").click()
    page.wait_for_timeout(400)
    verifier(page.inner_text(".lecture__titre") == "Épilogue" and page.locator(".lecture__numero").count() == 0 and page.locator(".lecture-suite__fin a").get_attribute("href") == "compostelle.html",
             f"{nom} l'épilogue suit le dernier jour et ramène au sommaire du même livre")
    memoires = page.evaluate("[JSON.parse(localStorage.getItem('memoires-lecture-livre')).chapitre, JSON.parse(localStorage.getItem('memoires-lecture-compostelle')).chapitre]")
    verifier(memoires == [2, 101], f"{nom} chaque livre garde sa place : {memoires}")
    page.goto(base + "livre/compostelle-lire.html#chapitre-1")
    page.wait_for_timeout(300)
    page.goto(base + "index.html")
    page.wait_for_timeout(500)
    reprises = page.inner_text("#accueil-reprendre")
    verifier("Oran – Arzew" in reprises and "Chapitre 2" in reprises, f"{nom} l'accueil doit proposer de reprendre les deux livres : {reprises!r}")
    page.goto(base + "recherche/index.html#q=boussole")
    page.wait_for_timeout(800)
    liens = [a.get_attribute("href") for a in page.locator(".resultat-recherche h3 a").all()]
    vers = [l for l in liens if "livre/compostelle-lire.html#chapitre-2&q=" in l]
    verifier(len(vers) == 1, f"{nom} la recherche doit trouver le texte du second livre : {liens}")
    if vers:
        page.goto(base + "recherche/" + vers[0])
        page.wait_for_timeout(400)
        verifier(page.locator(".lecture__texte mark").count() == 1, f"{nom} mot cherché non surligné")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()


def controler_liens_voix_livre(navigateur, base):
    """Voix de Mamili : « Voir dans le livre » (page Voix) et « Dans le livre » (Au fil) ouvrent le chapitre
    dans la lecture du livre, plus le sommaire (demande de Samuel du 8/12/2026)."""
    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    page, erreurs, _ = ouvrir(contexte, base + "voix/index.html", attente=500)
    nom = "[voix, lien vers le livre]"
    page.evaluate("document.querySelectorAll('.tuile__plus').forEach(b => b.click())")   # les trois points ouvrent les détails
    liens = page.locator(".tuile .liens-croises a")
    textes, cibles = liens.all_inner_texts(), [liens.nth(i).get_attribute("href") for i in range(liens.count())]
    verifier(liens.count() >= 1 and set(textes) == {"Voir dans le livre"}, f"{nom} libellé « Voir dans le livre » : {set(textes)}")
    verifier(all(re.search(r"livre/lire\.html#chapitre-\d+$", c or "") for c in cibles), f"{nom} les liens doivent ouvrir le chapitre : {cibles[:3]}")
    verifier("sommaire du livre" not in page.inner_text("main"), f"{nom} plus de « Voir dans le sommaire du livre »")
    numero = cibles[0].split("-")[-1]
    verifier(page.locator(f"#chapitre-{numero}").count() == 1, f"{nom} ancre du chapitre {numero}, suivie depuis le livre")
    liens.first.click()
    page.wait_for_timeout(800)
    verifier(page.url.split("/")[-1] == "lire.html#chapitre-" + numero and page.locator(".lecture__numero, h1").count() >= 1,
             f"{nom} le clic ouvre le chapitre {numero} : {page.url.split('/')[-1]}")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    page, erreurs, _ = ouvrir(contexte, base + "au-fil/index.html?genre=voix", attente=800)
    nom = "[au fil, voix, lien vers le livre]"
    dans_livre = page.locator(".fil-carte--voix a", has_text="Dans le livre")
    cibles = [dans_livre.nth(i).get_attribute("href") for i in range(dans_livre.count())]
    verifier(cibles and all(re.search(r"livre/lire\.html#chapitre-\d+$", c or "") for c in cibles), f"{nom} « Dans le livre » ouvre le chapitre : {cibles[:3]}")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()


def controler_albums(navigateur, base):
    """Page Photos : albums par personne, par lieu, par année et photos à préciser ; la recherche, la frise
    et les filtres n'apparaissent que dans l'onglet « Recherche détaillée »."""
    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html", attente=500)
    nom = "[albums, tablette]"
    verifier(page.locator("#albums").is_visible() and page.locator(".album").count() >= 2, f"{nom} albums par personne absents")
    titres = page.locator(".album strong").all_inner_texts()
    verifier("Antoinette Ferrer (Mamie Toinette)" in titres and "Mamie Toinette" not in titres,
             f"{nom} les albums doivent porter « Prénom NOM (surnom) », jamais le surnom seul : {titres[:6]}")
    verifier(not page.locator("#outils").is_visible(), f"{nom} dans les albums, ni recherche ni filtres")
    for tri in ("lieu", "annee", "preciser"):
        page.click(f'[data-tri-albums="{tri}"]')
        verifier(page.locator(".album").count() >= 1, f"{nom} aucun album « {tri} »")
        verifier(not page.locator("#outils").is_visible(), f"{nom} onglet « {tri} » : ni recherche ni filtres")
    verifier(page.locator("#albums-intro").is_visible(), f"{nom} l'explication des photos à préciser manque")
    page.click('[data-tri-albums="personne"]')
    total = page.inner_text("#compte")
    titre_album = page.locator(".album strong").first.inner_text()
    page.locator(".album").first.click()
    page.wait_for_timeout(300)
    verifier(" sur " in page.inner_text("#compte") and page.get_attribute(".album >> nth=0", "aria-pressed") == "true" and "p=" in page.evaluate("location.search"),
             f"{nom} un album doit filtrer la liste et rester marqué")
    verifier(page.inner_text("#photos-titre") == titre_album and page.locator("#photos-tout").is_visible(),
             f"{nom} la liste doit porter le nom de l'album, avec « Voir toutes les photos »")
    page.click("#photos-tout")
    page.wait_for_timeout(300)
    verifier(page.inner_text("#compte") == total and page.inner_text("#photos-titre") == "Toutes les photos",
             f"{nom} « Voir toutes les photos » doit retirer l'album choisi")
    page.locator(".album").first.click()
    page.wait_for_timeout(300)
    page.locator(".album").first.click()
    page.wait_for_timeout(300)
    verifier(page.inner_text("#compte") == total, f"{nom} un second appui sur l'album doit retirer le filtre")
    # Recherche détaillée : tous les critères, sans bouton « Filtres »
    page.locator(".album").first.click()
    page.wait_for_timeout(300)
    page.click('[data-tri-albums="recherche"]')
    page.wait_for_timeout(300)
    verifier(page.locator("#q").is_visible() and page.locator("#frise").is_visible() and page.locator("#filtres").is_visible()
             and not page.locator("#bascule-filtres").is_visible() and not page.locator("#albums-liste").is_visible(),
             f"{nom} « Recherche détaillée » : recherche, frise et filtres visibles, sans albums")
    verifier(page.locator("#actifs .pastille").count() == 1, f"{nom} l'album choisi doit devenir le premier critère de la recherche")
    page.fill("#q", "Oran")
    page.wait_for_timeout(400)
    page.click('[data-tri-albums="lieu"]')
    page.wait_for_timeout(300)
    verifier(page.inner_text("#compte") == total and not page.locator("#outils").is_visible(),
             f"{nom} en revenant aux albums, toutes les photos (la recherche est mise de côté)")
    page.click('[data-tri-albums="recherche"]')
    page.wait_for_timeout(300)
    verifier(page.input_value("#q") == "Oran" and " sur " in page.inner_text("#compte"),
             f"{nom} la recherche détaillée doit être retrouvée telle qu'on l'avait laissée")
    verifier(debordement(page) <= 1, f"{nom} la page déborde")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    # Lien d'une autre page : l'onglet qui montre le filtre
    page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html?id=1", attente=500)
    verifier(page.get_attribute('[data-tri-albums="preciser"]', "aria-pressed") == "true" and page.inner_text("#photos-titre") == "Visages à reconnaître",
             f"{nom} ?id=1 doit ouvrir « Photos à préciser », album « Visages à reconnaître »")
    page.close()
    page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html?q=Oran", attente=500)
    verifier(page.get_attribute('[data-tri-albums="recherche"]', "aria-pressed") == "true" and page.input_value("#q") == "Oran",
             f"{nom} ?q=Oran doit ouvrir la recherche détaillée")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    page.close()
    contexte.close()
    # Pays incertain (« Algérie ? ») : rangé avec « Algérie », pas d'album à part (Samuel, 7/12/2026)
    nom = "[albums, pays incertain]"
    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    contexte.add_init_script("""Object.defineProperty(window, "PHOTOTHEQUE", { configurable: true, get() { return undefined; },
      set(v) { (v.photos || []).forEach(p => { if (p.numero === "D0023") p.lieu = { pays: "Algérie ?" }; });
               Object.defineProperty(window, "PHOTOTHEQUE", { value: v, writable: true, configurable: true }); } });""")
    page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html", attente=500)
    page.click('[data-tri-albums="lieu"]')
    page.wait_for_timeout(200)
    pays = [" ".join(t.split()) for t in page.locator(".album strong").all_inner_texts()]
    verifier("Algérie" in pays and not any("?" in t for t in pays), f"{nom} un seul album « Algérie » : {pays}")
    page.locator('.album:has(strong:text-is("Algérie"))').click()
    page.wait_for_timeout(300)
    verifier(page.inner_text("#compte").startswith("9 photos sur"), f"{nom} l'album Algérie compte la photo incertaine : {page.inner_text('#compte')}")
    page.click('[data-tri-albums="recherche"]')
    page.wait_for_timeout(300)
    choix = page.locator("#f-lieu option").all_inner_texts()
    verifier(not any("Algérie ?" in c for c in choix), f"{nom} pas de choix « Algérie ? » dans la recherche détaillée")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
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
    for chemin in pages_de(mode):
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


# API de l'espace famille simulée : ce que répondent les fonctions Cloudflare (contrôlées, elles, par tests/serveur)
RECETTES_ESSAI = {"categories": ["Plats", "Desserts"], "recettes": [
    {"id": "r1", "titre": "Riz du dimanche", "categorie": "Plats", "personnes": ["Lucienne Ferrer"],
     "ingredients": ["400 g de riz", "1 oignon"], "preparation": ["Faire revenir l'oignon.", "Ajouter le riz."]},
    {"id": "r2", "titre": "Oreillettes", "categorie": "Desserts", "personnes": ["Lucienne Ferrer"], "ingredients": ["500 g de farine"], "preparation": ["Pétrir."]},
    {"id": "r3", "titre": "Recette sans contenu", "categorie": "Desserts", "personnes": ["Lucienne Ferrer"], "note": "Reste à retrouver."}]}


PAGES_TELE = """
import { environnement, appeler } from "./tests/serveur/outils.mjs";
const accueil = (await import("./functions/tele/accueil.js")).onRequest, env = environnement(), url = "https://essai/tele/accueil";
const inconnue = (await appeler(accueil, { url, env })).texte;
env.CORRECTIONS.prepare = () => ({ bind: () => ({ first: async () => ({ id: 1, nom: "Salon" }), run: async () => ({}) }) });
const connue = (await appeler(accueil, { url, env, cookie: "__Secure-tele=" + "A".repeat(43) })).texte;
console.log(JSON.stringify([inconnue, connue]));
"""


def controler_televiseurs(navigateur, base, site):
    """Application télé : le code à approuver, puis l'accueil avec les exemples, à la télécommande ; et, sur un
    téléphone, la page qui approuve et déconnecte une télé. Pages produites par functions/tele/accueil.js, API simulée."""
    inconnue, connue = json.loads(subprocess.run(["node", "--no-warnings", "--input-type=module", "-e", PAGES_TELE],
                                                 cwd=RACINE, capture_output=True, text=True, check=True).stdout)
    etat = {"connectee": False, "refusee": False}

    def tele(route):
        chemin = route.request.url.split("/tele/")[1].split("?")[0]
        def rendre(corps, statut=200):
            route.fulfill(status=statut, content_type="application/json", body=json.dumps(corps))
        if chemin == "accueil":
            return route.fulfill(content_type="text/html; charset=utf-8", body=connue if etat["connectee"] else inconnue)
        if chemin == "api/code":
            return rendre({"code": "BCDF-GHJK", "expire_le": ""}, 201)
        if chemin == "api/attente":
            return rendre({"etat": "connectee" if etat["connectee"] else "expire" if etat["refusee"] else "attente"})
        if chemin == "api/etat":
            return rendre({"nom": "Salon", "lecture": "1.2.abc"}, 200 if etat["connectee"] else 401)
        if chemin == "api/corrections":
            photo = json.loads(re.search(r"=\s*(\{.*\});?\s*$", (site / "data/demo/photos.js").read_text(encoding="utf-8"), re.S).group(1))["photos"][0]
            return rendre({"corrections": [{"id": 1, "statut": "confirmée", "photo": {"id": photo["id"], "numero": photo["numero"]}, "actuel": {"evenement": photo.get("evenement") or ""},
                                            "valeur": {"evenement": "Corrigé par la famille"}}]})
        fichier = {"app/recit.js": "assets/js/recit.js", "app/corrections-validees.js": "assets/js/corrections-validees.js"}.get(
            chemin, chemin.replace("app/", "assets/tele/").replace("prive/", "data/demo/"))
        if chemin == "prive/films/essai.mp4":
            return route.fulfill(content_type="video/mp4", body="")
        if not (site / fichier).is_file():
            return route.fulfill(status=404, body="")
        contenu = (site / fichier).read_bytes()
        if chemin.startswith("prive/") and chemin.endswith(".js"):
            contenu = contenu.replace(b'"mode":"demo"', b'"mode":"prive"')
        if chemin == "prive/films.js":
            contenu = re.sub(rb'("id":\s*"f01")', rb'\1,"fichier":"prive/films/essai.mp4"', contenu, count=1)
        route.fulfill(content_type={"js": "text/javascript", "css": "text/css"}.get(chemin.split(".")[-1], "application/octet-stream"), body=contenu)

    contexte = navigateur.new_context(viewport={"width": 960, "height": 540})
    contexte.route("**/tele/**", tele)
    page, erreurs, requetes = ouvrir(contexte, base + "tele/accueil", attente=600)
    nom = "[télé]"
    verifier(page.inner_text(".code") == "BCDF-GHJK" and page.locator("canvas").count() == 1, f"{nom} code et QR code attendus")
    verifier(page.evaluate("document.querySelector('canvas').getBoundingClientRect().left >= 45 && document.querySelector('.secours').getBoundingClientRect().bottom <= 515"),
             f"{nom} l'écran de connexion sort de la zone visible d'une télé")
    verifier(not [u for u in requetes if "/prive/" in u], f"{nom} une télé inconnue ne doit demander aucune donnée")
    verifier(page.evaluate("TV.touche('retour')") is False, f"{nom} Retour doit quitter l'application")
    etat["refusee"] = True
    page.wait_for_selector(".connexion.message button", timeout=9000)
    verifier("plus valable" in page.inner_text(".connexion"), f"{nom} code périmé : à dire")
    etat["refusee"] = False
    page.evaluate("TV.touche('ok')")
    page.wait_for_selector(".code")
    etat["connectee"] = True
    page.wait_for_selector(".accroche", timeout=9000)
    verifier(page.evaluate("document.activeElement.textContent") == "▶ Lancer le diaporama", f"{nom} le diaporama doit être choisi d'office")
    verifier(page.evaluate("TV.catalogue.photos.some(p => p.evenement === 'Corrigé par la famille')"), f"{nom} les corrections validées doivent s'appliquer")
    page.evaluate("TV.touche('ok')")
    verifier(page.evaluate("TV.ecran().etat().enMarche"), f"{nom} OK doit lancer le diaporama")
    verifier(page.evaluate("TV.touche('retour')") is True, f"{nom} Retour doit rendre l'accueil")
    # Au pointeur, comme dans le navigateur d'une télé Samsung
    verifier(page.locator(".pointeur").count() == 0, f"{nom} aucune flèche tant que rien ne bouge")
    page.mouse.move(300, 90); page.mouse.move(700, 120)
    page.click(".pointeur .bas")
    verifier(page.evaluate("TV.ecran().ligne()") == 2, f"{nom} la flèche du bas doit descendre d'une rangée")
    page.click(".tete button:has-text('Photos')")
    page.click(".accroche button")
    page.click(".pointeur .retour")
    verifier(page.evaluate("TV.profondeur()") == 1, f"{nom} le bouton Retour doit rendre la page")
    page.click(".tete button:has-text('Diaporamas')")
    page.click(".accroche button")
    page.mouse.move(400, 200); page.mouse.move(420, 220)
    verifier(page.evaluate("TV.ecran().etat().barre"), f"{nom} le pointeur doit montrer les commandes")
    page.mouse.click(450, 200)
    verifier(not page.evaluate("TV.ecran().etat().enMarche"), f"{nom} toucher la photo doit mettre en pause")
    page.go_back()
    page.wait_for_function("TV.profondeur() === 1")
    # Un film : clé de lecture dans l'adresse (le lecteur Samsung demande sans cookie), et posé hors de la page agrandie
    page.set_viewport_size({"width": 1920, "height": 1080})
    page.click(".tete button:has-text('Films')")
    page.locator(".rangee .carte").first.click()
    page.wait_for_selector("body > video", state="attached", timeout=9000)
    verifier(page.evaluate("document.querySelector('video').src").endswith("?lecture=1.2.abc"), f"{nom} le film doit porter la clé de lecture")
    verifier(page.evaluate("document.querySelector('video').getBoundingClientRect().width") == 1920, f"{nom} le film doit remplir l'écran")
    page.evaluate("TV.touche('retour')")
    verifier(page.locator("video").count() == 0, f"{nom} Retour doit retirer le film")
    verifier(page.url.endswith("/tele/accueil"), f"{nom} la touche Retour du navigateur doit rester dans l'interface")
    # Application Samsung : ses touches, par leur numéro ; Retour depuis l'accueil rend la page de l'application
    page.goto(base + "tele/app/tv.css")
    page.goto(base + "tele/accueil?samsung")
    page.wait_for_selector(".accroche", timeout=9000)
    touche = """c => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'keyCode', { get: () => c }); document.activeElement.dispatchEvent(e); }"""
    page.keyboard.press("Enter")
    page.evaluate(touche, 19)
    verifier(not page.evaluate("TV.ecran().etat().enMarche"), f"{nom} Samsung : la touche Pause doit agir")
    page.evaluate(touche, 10009)
    verifier(page.evaluate("TV.profondeur()") == 1, f"{nom} Samsung : Retour doit rendre l'accueil")
    page.evaluate(touche, 10009)
    page.wait_for_url("**/tele/app/tv.css")
    page.goto(base + "tele/accueil")
    page.wait_for_selector(".accroche", timeout=9000)
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    etat["connectee"] = False
    page.evaluate("Date.now = (d => () => d() + 120000)(Date.now); TV.reveil()")
    page.wait_for_selector(".code", timeout=9000)
    contexte.close()

    contexte = navigateur.new_context(viewport=ECRANS["telephone"])
    teles, envois = [], []

    def api(route):
        requete = route.request
        def rendre(corps, statut=200):
            route.fulfill(status=statut, content_type="application/json", body=json.dumps(corps))
        if "/api/televiseurs" not in requete.url:
            return rendre({})
        if requete.method == "GET":
            if "code=" in requete.url:
                return rendre({"code": "BCDF-GHJK", "modele": "Essai"}) if "BCDF" in requete.url else rendre({"message": "Ce code n’est plus valable."}, 404)
            return rendre({"admin": False, "teles": teles})
        c = requete.post_data_json
        envois.append(c)
        teles[:] = [{"id": 1, "nom": c["nom"], "modele": "Essai", "connecte_le": "2026-12-23T10:00:00Z", "vu_le": None}] if c["action"] == "approuver" else []
        rendre({"ok": True})
    contexte.route("**/api/**", api)
    nom = "[connecter une télé]"
    page, erreurs, _ = ouvrir(contexte, base + "connecter/index.html?code=BCDFGHJK")
    verifier(page.inner_text("#code-demande") == "BCDF-GHJK" and "code" not in page.url, f"{nom} code à comparer, retiré de l'adresse")
    verifier(page.evaluate("document.querySelector('#demande [type=submit]').getBoundingClientRect().bottom < document.querySelector('.barre-onglets').getBoundingClientRect().top"),
             f"{nom} le bouton doit être visible sans défiler")
    verifier(not envois, f"{nom} rien ne doit être approuvé sans toucher le bouton")
    page.fill("#nom-tele", "Salon")
    page.click("#demande [type=submit]")
    page.wait_for_selector("#liste-teles button")
    verifier(envois == [{"action": "approuver", "code": "BCDF-GHJK", "nom": "Salon"}] and "C’est fait" in page.inner_text("#message-tele"), f"{nom} approbation : {envois}")
    page.click("#liste-teles button")
    verifier(len(envois) == 1, f"{nom} déconnecter doit demander confirmation")
    page.click("#liste-teles button")
    page.wait_for_selector("#liste-teles .discret:has-text('Aucune')")
    verifier(envois[-1] == {"action": "retirer", "id": 1}, f"{nom} déconnexion : {envois[-1]}")
    page.fill("#code", "XXXX-XXXX")
    page.click("#saisie-code button")
    page.wait_for_function("document.getElementById('message-tele').textContent.includes('plus valable')")
    verifier(not erreurs and debordement(page) <= 1, f"{nom} erreurs {erreurs} ou débordement")
    contexte.close()


def simuler_api(contexte, envois, responsable=False, corrections=None, attente="", panne=False):
    favoris = []

    def repondre(route, corps, statut=200):
        route.fulfill(status=statut, content_type="application/json", body=json.dumps(corps))

    def api(route):
        requete, chemin = route.request, route.request.url.split("/api/")[1]
        envois.append((requete.method, chemin, requete.post_data_json if requete.method == "POST" else None))
        if panne and requete.method == "POST":
            return repondre(route, {"message": "Base indisponible."}, 503)
        if chemin.startswith("favoris"):
            if requete.method == "POST":
                c = requete.post_data_json
                favoris[:] = [f for f in favoris if (f["type"], f["id"]) != (c["type"], c["id"])]
                if c["favori"]:
                    favoris.insert(0, {"type": c["type"], "id": c["id"], "le": "2026-12-23T10:00:00Z"})
                return repondre(route, {"ok": True, "favori": c["favori"]})
            if "membres=1" in chemin:
                return repondre(route, {"favoris": [{"type": "film", "id": "f01", "le": "", "email": "marie@example.org", "membre": "Marie ESSAI"}]})
            return repondre(route, {"favoris": favoris})
        if chemin.startswith("corrections/etat"):
            return repondre(route, {"base": True, "email": "essai@example.org", "nom": "Alice ESSAI", "responsable": responsable, "apercu": False})
        if chemin.startswith("corrections"):
            if requete.method == "POST":
                return repondre(route, {"ok": True, "id": 1}, 201)
            return repondre(route, {"corrections": corrections or [], "email": "essai@example.org", "responsable": responsable, "attente": attente})
        if chemin.startswith("voix/recherche"):
            return repondre(route, {"ids": ["v02"]})
        return repondre(route, {})
    contexte.route("**/api/**", api)


def controler_v2(navigateur, base):
    """V2 « Cinéma patrimonial », espace famille avec les exemples fictifs et une API simulée : thème, favoris,
    contribution depuis le fil, certitude, recherche dans la voix, liseuse, recette, arbre, transcriptions réservées."""
    nom, envois = "[V2]", []
    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    simuler_api(contexte, envois)

    # Thème : sombre d'abord, choix gardé d'une page à l'autre
    page, erreurs, _ = ouvrir(contexte, base + "index.html", attente=500)
    theme = "document.documentElement.getAttribute('data-theme')"
    verifier(page.evaluate(theme) == "sombre", f"{nom} thème sombre attendu à la première visite")
    page.locator(".bandeau__theme:visible").first.click()
    verifier(page.evaluate(theme) == "clair", f"{nom} le bouton soleil doit passer au thème clair")
    page.goto(base + "films/index.html")
    page.wait_for_timeout(400)
    verifier(page.evaluate(theme) == "clair", f"{nom} le thème doit suivre d'une page à l'autre")
    # le même choix, en toutes lettres, dans « Tout le site » ; le bouton du bandeau suit
    page.locator(".barre-onglets button").click()
    sombre = page.locator(".tout-le-site__themes button", has_text="Thème sombre")
    sombre.click()
    verifier(page.evaluate(theme) == "sombre" and sombre.get_attribute("aria-pressed") == "true", f"{nom} thème sombre choisi dans « Tout le site »")
    verifier(page.locator(".bandeau__theme").get_attribute("aria-label") == "Passer au thème clair", f"{nom} le bouton du bandeau doit suivre le choix fait dans « Tout le site »")
    page.locator(".tout-le-site__themes button", has_text="Thème clair").click()
    page.locator(".tout-le-site__fermer").click()

    # Images qui remplissent un cadre à proportions fixes : hors du flux. Sinon Safari (iPhone, iPad)
    # calcule la ligne de grille sur la hauteur de la photo entière, et l'image descend dans son cadre.
    page.set_viewport_size(TABLETTE)
    cadres = page.evaluate("""() => ['carte-media__image img', 'tirage img', 'partie__image img', 'document__visuel img', 'ecran video'].map(c => {
        const [classe, balise] = c.split(' '), cadre = document.createElement('div'), media = document.createElement(balise);
        cadre.className = classe; cadre.appendChild(media); document.body.appendChild(cadre);
        const r = [c, getComputedStyle(media).position, getComputedStyle(cadre).position, getComputedStyle(cadre).aspectRatio]; cadre.remove(); return r;
    })""")
    for nom_cadre, media, cadre, proportions in cadres:
        if proportions != "auto":  # la feuille de style de ce cadre est chargée sur cette page
            verifier(media == "absolute" and cadre == "relative", f"{nom} {nom_cadre} : image dans le flux de la grille (décalée dans Safari)")

    # Affiches des films 4/3 bordées de noir : agrandies pour remplir la carte ; les autres restent entières
    bandes = page.evaluate("""async () => {
        const affiche = (l, h, bande, fond) => new Promise(fini => {
            const c = document.createElement('canvas'); c.width = l; c.height = h;
            const t = c.getContext('2d'); t.fillStyle = '#000'; t.fillRect(0, 0, l, h); t.fillStyle = fond; t.fillRect(bande, 0, l - 2 * bande, h);
            const i = SITE.sansBandes(new Image());
            i.addEventListener('load', () => setTimeout(() => fini(i.classList.contains('sans-bandes')), 0)); i.src = c.toDataURL('image/png');
        });
        return [await affiche(640, 360, 80, '#a67'), await affiche(640, 360, 0, '#a67'), await affiche(640, 480, 0, '#a67'), await affiche(640, 480, 80, '#a67')];
    }""")
    verifier(bandes == [True, False, False, False], f"{nom} bandes noires des affiches de films mal repérées : {bandes}")

    # Miniatures centrées sur le point important (visages), sans agrandir l'image ni sortir du cadre
    cadrages = page.evaluate("""async () => {
        window.CADRAGES = { points: { '0A1B2C3D': [50, 10], 'FILM-1': [90, 50] } };
        const essai = (nom, l, h, cl, ch, ajustement) => new Promise(fini => {
            const cadre = document.createElement('div'), i = new Image();
            i.style.cssText = `display:block;width:${cl}px;height:${ch}px;object-fit:${ajustement}`;
            cadre.appendChild(i); document.body.appendChild(cadre);
            i.addEventListener('load', () => setTimeout(() => { const p = i.style.objectPosition; cadre.remove(); fini(p); }, 0));
            i.src = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}"/>`], { type: 'image/svg+xml' })) + '#/' + nom + '.jpg';
        });
        const portrait = '0a1b2c3d-0000-4000-8000-000000000000';
        return [await essai(portrait, 100, 200, 100, 100, 'cover'), await essai('FILM-1', 200, 100, 100, 100, 'cover'),
                await essai('FILM-1', 160, 90, 160, 90, 'cover'), await essai(portrait, 100, 200, 100, 100, 'contain'), await essai('inconnue', 100, 200, 100, 100, 'cover')];
    }""")
    verifier(cadrages == ["50% 0%", "100% 50%", "50% 50%", "", ""], f"{nom} miniatures mal centrées sur leur point important : {cadrages}")

    # Téléphone étroit : le bandeau tient sur une ligne, même avec une police plus large (iPhone : Georgia)
    for largeur in (360, 375, 390):
        page.set_viewport_size({"width": largeur, "height": 740})
        page.add_style_tag(content=".bandeau__nom { letter-spacing: 0.045em; }")
        haut = page.evaluate("document.querySelector('.bandeau__haut').getBoundingClientRect().height")
        verifier(haut < 72, f"{nom} bandeau sur plusieurs lignes à {largeur} px ({haut:.0f} px de haut)")
    page.set_viewport_size(TABLETTE)

    # Favoris : le cœur de la fiche, puis la page « Mes favoris » et le retrait direct
    page.locator("article.film button").first.click()
    coeur = page.locator("#fiche-film .bouton-favori")
    verifier(coeur.get_attribute("aria-pressed") == "false" and "Favoris" in coeur.inner_text(), f"{nom} cœur « Favoris » absent de la fiche du film")
    coeur.click()
    page.wait_for_timeout(200)
    verifier(coeur.get_attribute("aria-pressed") == "true", f"{nom} le cœur doit se remplir une fois enregistré")
    page.goto(base + "favoris/index.html")
    page.wait_for_timeout(600)
    verifier("Vacances à la plage" in page.inner_text("#favoris-liste"), f"{nom} le film doit être dans « Mes favoris »")
    verifier(not page.locator("#favoris-voir-membres").is_visible(), f"{nom} un membre ne doit pas se voir proposer les favoris des autres")
    page.locator("#favoris-liste .bouton-favori").first.click()
    page.wait_for_timeout(200)
    verifier(envois[-1][2] == {"type": "film", "id": "f01", "favori": False}, f"{nom} retrait direct du favori : {envois[-1]}")
    verifier(sum(e[0] == "GET" and e[1].startswith("favoris") for e in envois) <= 1, f"{nom} une seule demande de favoris par visite")

    # Fil : une information manquante se propose dans la carte, par le circuit des corrections
    page.goto(base + "au-fil/index.html?genre=photos")
    page.wait_for_timeout(700)
    saisies = page.locator(".fil-carte__participation form")
    for _ in range(6):   # l'ordre est tiré au hasard : on descend jusqu'à une photo à compléter
        if saisies.count():
            break
        page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
        page.wait_for_timeout(200)
    verifier(saisies.count() >= 1, f"{nom} le fil doit proposer de compléter une photo, sans rien ouvrir")
    if saisies.count():
        carte = page.locator(".fil-carte__participation", has=page.locator("form")).first
        verifier(carte.locator("form input[type=text]:visible").count() == 1, f"{nom} la tuile ne demande qu'une information")
        carte.locator("form input[type=text]:visible").fill("essai")
        carte.get_by_text("Certain", exact=True).click()
        carte.get_by_role("button", name="Envoyer").click()
        page.wait_for_timeout(400)
        envoi = [e for e in envois if e[0] == "POST" and e[1] == "corrections"][-1][2]
        verifier(envoi["certitude"] == "J'en suis sûr(e)" and envoi["auteur"]["nom"] == "Alice ESSAI", f"{nom} proposition envoyée : {envoi}")
        remplis = [k for k, v in envoi["propose"].items() if v]
        verifier(len(remplis) == 1, f"{nom} une seule information proposée : {remplis}")
        verifier("Envoyé" in page.locator(".fil-carte .rapide--envoye").first.inner_text(), f"{nom} la tuile du fil devient verte")

    # Voix : jamais de transcription pour un membre, mais la recherche en tient compte
    page.goto(base + "voix/index.html")
    page.wait_for_timeout(500)
    page.evaluate("document.querySelectorAll('.tuile__plus').forEach(b => b.click())")
    verifier("transcription" not in page.inner_text("main").lower(), f"{nom} un membre ne doit voir aucune transcription")
    page.locator(".champ-recherche input").first.fill("motjamaisecrit")
    page.wait_for_timeout(900)
    verifier(page.locator(".tuile:visible").count() == 1, f"{nom} la recherche doit garder l'extrait trouvé par le serveur")

    # Liseuse : fond indépendant du thème du site, marque-page
    page.goto(base + "livre/lire.html#chapitre-3")
    page.wait_for_timeout(500)
    verifier(page.get_attribute(".lecture-page", "data-fond") == "sepia", f"{nom} liseuse en sépia au départ")
    page.click("#poser-signet")
    page.click("#ouvrir-reglages")
    page.click('#lecture-reglages [data-valeur="nuit"]')
    verifier(page.get_attribute(".lecture-page", "data-fond") == "nuit" and page.evaluate(theme) == "clair", f"{nom} le fond nuit ne change pas le thème du site")
    verifier("Chapitre 3" in page.inner_text(".lecture-signets"), f"{nom} le marque-page doit être dans la liste")

    # Recette : cadre, cases à cocher, mode cuisine ; arbre : arbre puis fiche
    page.goto(base + "recettes/index.html")
    page.wait_for_timeout(500)
    page.locator("#etat-recettes button", has_text="Toutes").click()
    verifier(page.locator(".recette").count() == 2, f"{nom} une recette sans ingrédients ni préparation ne doit pas être montrée")
    page.goto(base + "au-fil/index.html?genre=recettes")
    page.wait_for_timeout(500)
    verifier(page.locator("#fil > *").count() == 2 and "sans contenu" not in page.inner_text("main"), f"{nom} « Au fil » : seulement les recettes remplies")
    page.goto(base + "recettes/index.html")
    page.wait_for_timeout(400)
    page.locator(".recette__bouton").first.click()
    case = page.locator("#fiche-recette input[type=checkbox]").first
    case.check()
    page.click("#recette-cuisine")
    verifier(page.get_attribute("#recette-cuisine", "aria-pressed") == "true" and case.is_checked(), f"{nom} mode cuisine et cases cochées")
    page.click("#recette-fermer")
    page.wait_for_function("!location.hash")   # la fermeture revient d'une étape dans l'historique
    page.goto(base + "arbre/index.html")
    page.wait_for_timeout(500)
    verifier(page.locator("#famille").is_visible() and not page.locator("#fiche-personne").is_visible(), f"{nom} l'arbre s'ouvre d'abord")
    page.click("#onglet-fiche")
    verifier(page.locator("#fiche-personne").is_visible() and not page.locator("#famille").is_visible(), f"{nom} l'onglet « Fiche et contenus » remplace l'arbre")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    contexte.close()

    # Envoi refusé : rien n'est annoncé comme enregistré
    contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
    simuler_api(contexte, [], panne=True)
    page, _, _ = ouvrir(contexte, base + "films/index.html#f01", attente=600)
    coeur = page.locator("#fiche-film .bouton-favori")
    coeur.click()
    page.wait_for_timeout(200)
    verifier(coeur.get_attribute("aria-pressed") == "false" and "Non enregistré" in coeur.inner_text(), f"{nom} un favori refusé ne doit pas paraître enregistré")
    contexte.close()

    # Administrateur : favoris des membres, sans pouvoir les changer
    contexte = navigateur.new_context(viewport=ECRANS["ordinateur"])
    simuler_api(contexte, [], responsable=True)
    page, erreurs, _ = ouvrir(contexte, base + "favoris/index.html#membres", attente=700)
    page.locator("#favoris-membres button", has_text="Marie ESSAI").click()
    page.wait_for_timeout(500)
    verifier("Vacances à la plage" in page.inner_text("#favoris-liste") and page.locator("#favoris-liste .bouton-favori").count() == 0,
             f"{nom} l'administrateur voit les favoris d'un membre, sans bouton pour les changer")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    contexte.close()


def controler_retour(navigateur, base, ecran):
    """Retour et repères : Retour referme ce qui est ouvert, chaque page retrouve ses filtres et sa position,
    et le fil se retrouve tel quel (T-00060, T-00068, T-00069)."""
    nom = f"[retour, {ecran}]"
    contexte = navigateur.new_context(viewport={"telephone": ECRANS["telephone"], "tablette": TABLETTE}.get(ecran, ECRANS["ordinateur"]), has_touch=ecran != "ordinateur")
    simuler_api(contexte, [])
    # Une galerie assez longue pour plusieurs chargements : les photos fictives, répétées
    contexte.add_init_script("""Object.defineProperty(window, "PHOTOTHEQUE", { configurable: true, get() { return undefined; },
      set(v) { const p = v.photos || []; v.photos = [].concat(...[...Array(8).keys()].map(i => p.map(x => i ? { ...x, id: x.id + "-" + i, numero: x.numero + "-" + i } : x)));
               Object.defineProperty(window, "PHOTOTHEQUE", { value: v, writable: true, configurable: true }); } });""")
    page, erreurs, _ = ouvrir(contexte, base + "index.html")

    def aller(chemin):
        page.goto(base + chemin)
        page.wait_for_timeout(350)

    def menu(rubrique):
        page.locator(f'a[data-rubrique="{rubrique}"]:visible').first.click()
        page.wait_for_load_state("load")
        page.wait_for_timeout(500)

    def retour():
        page.go_back()
        page.wait_for_timeout(500)

    def hauteur():
        return page.evaluate("Math.round(window.scrollY)")

    def ouverte(ident):
        return page.evaluate("i => document.getElementById(i).open", ident)

    # Photos : Retour referme la photo ; « Fermer » n'ajoute pas d'étape morte
    aller("phototheque/index.html")
    if ecran == "telephone":
        verifier(page.evaluate("getComputedStyle(document.getElementById('grille')).gridTemplateColumns.split(' ').length") == 2, f"{nom} deux photos par ligne sur téléphone")
    page.evaluate("document.getElementById('suite').scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(700)
    page.evaluate("document.querySelector('.vignette[data-index=\"70\"]').scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(300)
    avant = hauteur()
    page.locator('.vignette[data-index="70"]').click()
    page.wait_for_timeout(200)
    verifier(ouverte("fiche") and "#" in page.url, f"{nom} la photo s'ouvre, l'adresse la désigne")
    page.click("#suivante")
    page.click("#precedente")
    retour()
    verifier(not ouverte("fiche") and "phototheque" in page.url and "#" not in page.url and abs(hauteur() - avant) < 40,
             f"{nom} Retour referme la photo et garde la place : {page.url.split('/')[-1]}, {avant} puis {hauteur()}")
    page.locator('.vignette[data-index="70"]').click()
    page.wait_for_timeout(200)
    page.click("#fermer")
    page.wait_for_timeout(300)
    verifier(not ouverte("fiche") and "#" not in page.url, f"{nom} « Fermer » referme la photo")
    page.locator('.vignette[data-index="71"]').click()
    page.wait_for_timeout(200)
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    verifier(not ouverte("fiche") and "#" not in page.url, f"{nom} Échap referme la photo")

    # La fenêtre de correction posée sur la photo : Retour referme d'abord la correction
    page.locator('.vignette[data-index="70"]').click()
    page.locator("#fiche .bouton-corriger").click()
    page.wait_for_timeout(200)
    retour()
    verifier(ouverte("fiche") and not page.locator("dialog.correction").is_visible(), f"{nom} Retour referme la correction, la photo reste")
    retour()
    verifier(not ouverte("fiche") and "phototheque" in page.url, f"{nom} puis la photo")

    # Un nom touché sur la fiche : ses photos ; Retour rouvre la photo, puis la galerie à la même place
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(200)
    numero = page.evaluate("""async () => {
      while (!document.getElementById('suite').hidden) { document.getElementById('plus').click(); await new Promise(r => setTimeout(r, 20)); }
      const nommees = new Set(PHOTOTHEQUE.photos.filter(p => p.evenement && (p.personnes || []).some(n => IDENTITES.fiche(n))).map(p => '#' + p.numero));
      const v = [...document.querySelectorAll('.vignette')].filter(a => nommees.has(a.getAttribute('href'))).pop();
      v.scrollIntoView({ block: 'center' });
      return v.getAttribute('href').slice(1);
    }""")
    page.wait_for_timeout(300)
    avant, total = hauteur(), page.inner_text("#compte")
    verifier(avant > 2000, f"{nom} essai fait loin dans la galerie : {avant}")
    page.locator(f"[href='#{numero}']").click()
    page.wait_for_timeout(200)
    page.locator("#fiche button.lien-filtre").first.click()   # événement, chapitre, ou nom sans fiche
    page.wait_for_timeout(400)
    verifier(not ouverte("fiche") and "?" in page.url and "#" not in page.url and page.inner_text("#compte") != total, f"{nom} un filtre touché sur la fiche montre ses photos")
    retour()
    verifier(ouverte("fiche") and page.url.endswith("#" + numero) and page.inner_text("#compte") == total, f"{nom} Retour rouvre la photo d'où l'on vient : {page.url.split('/')[-1]}")
    retour()
    verifier(not ouverte("fiche") and abs(hauteur() - avant) < 60, f"{nom} puis la galerie, à la même place : {avant} puis {hauteur()}")

    # Une autre rubrique, puis Retour ; et par le menu
    menu("films")
    retour()
    verifier("phototheque" in page.url and abs(hauteur() - avant) < 60, f"{nom} galerie retrouvée au retour des films : {avant} puis {hauteur()}")
    menu("films")
    menu("phototheque")
    verifier(abs(hauteur() - avant) < 60, f"{nom} galerie retrouvée par le menu : {avant} puis {hauteur()}")
    verifier(page.get_by_role("button", name="Revenir en haut").count() == 0, f"{nom} pas de bouton « Revenir en haut »")
    menu("phototheque")
    verifier(hauteur() < 5, f"{nom} toucher la rubrique où l'on est remonte au début : {hauteur()}")
    # Une adresse ouverte directement reste une visite nouvelle
    page.evaluate("window.scrollTo(0, 3000)")
    aller("index.html")
    aller("phototheque/index.html")
    verifier(hauteur() < 5, f"{nom} une adresse ouverte directement commence en haut")

    # Films : le film se referme, l'album choisi se retrouve par Retour ; par le menu, « Tous les films »
    aller("films/index.html")
    page.click('[data-tri-films="lieu"]')
    page.locator("#albums-films-liste .album").first.click()
    page.wait_for_timeout(300)
    page.locator("article.film:visible button").first.click()
    page.wait_for_timeout(300)
    verifier(ouverte("fiche-film"), f"{nom} le film s'ouvre")
    retour()
    verifier(not ouverte("fiche-film") and "films" in page.url and "lieu=" in page.url, f"{nom} Retour referme le film, l'album reste choisi")
    menu("phototheque")
    retour()
    verifier("lieu=" in page.url and page.get_attribute('[data-tri-films="lieu"]', "aria-pressed") == "true", f"{nom} album retrouvé au retour")
    menu("phototheque")
    menu("films")
    verifier(page.get_attribute('[data-tri-films="tous"]', "aria-pressed") == "true" and "lieu=" not in page.url, f"{nom} par le menu, « Tous les films »")

    # Voix et archives : filtres et recherche retrouvés
    for chemin, choix, champ in (("voix/index.html", "#choix-type", "#q-voix"), ("archives/index.html", "#choix-type", "#q-archives")):
        aller(chemin)
        if page.locator(f"{choix} button").count() > 1:
            page.locator(f"{choix} button").nth(1).click()
        page.fill(champ, "a")
        page.wait_for_timeout(500)
        choisi = page.locator(f"{choix} button[aria-pressed=true]").inner_text()
        for facon in ("Retour", "menu"):
            rubrique = chemin.split("/")[0]
            if facon == "Retour":
                menu("films")
                retour()
            else:
                menu("films")
                if ecran != "ordinateur":
                    page.click(".barre-onglets button")
                menu(rubrique)
            verifier(rubrique in page.url and page.input_value(champ) == "a" and page.locator(f"{choix} button[aria-pressed=true]").inner_text() == choisi,
                     f"{nom} {rubrique} : filtres et recherche retrouvés ({facon})")

    # Arbre : Retour ramène à la personne précédente
    aller("arbre/index.html")
    premiere = page.evaluate("location.hash")
    page.locator("#famille button:visible").nth(1).click()
    page.wait_for_timeout(300)
    seconde = page.evaluate("location.hash")
    verifier(seconde != premiere, f"{nom} arbre : une autre personne au centre")
    retour()
    verifier("arbre" in page.url and page.evaluate("location.hash") == premiere, f"{nom} arbre : Retour ramène à la personne précédente")

    # « Tout le site » : Retour le referme ; la page choisie prend sa place dans l'historique
    if ecran != "ordinateur":
        page.click(".barre-onglets button")
        verifier(page.locator("#tout-le-site").is_visible(), f"{nom} panneau ouvert")
        retour()
        verifier(not page.locator("#tout-le-site").is_visible() and "arbre" in page.url, f"{nom} Retour referme « Tout le site »")
        page.click(".barre-onglets button")
        page.locator('#tout-le-site a[data-rubrique="archives"]').click()
        page.wait_for_load_state("load")
        page.wait_for_timeout(300)
        verifier("archives" in page.url, f"{nom} le panneau mène à la rubrique")
        retour()
        verifier("arbre" in page.url and not page.locator("#tout-le-site").is_visible(), f"{nom} un seul Retour ramène à la page d'avant, panneau fermé")

    # Fil : une photo ouverte depuis le fil, « Retour au fil » ; le menu rouvre le même fil
    aller("au-fil/index.html")
    # Le tirage est au hasard : on descend jusqu'à avoir assez de liens vers des photos
    for _ in range(40):
        if page.locator("#fil a[href*='phototheque/index.html#']").count() > 3:
            break
        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(150)
    lien = page.locator("#fil a[href*='phototheque/index.html#']").nth(3)
    # La place se juge sur la carte à l'écran, pas sur la hauteur de défilement : au retour, une image du haut du fil
    # pas encore rechargée raccourcit la page sans que la carte bouge. Images chargées d'abord, pour partir d'une page stable.
    page.evaluate("""() => Promise.race([new Promise(r => setTimeout(r, 5000)), Promise.all([...document.querySelectorAll('#fil img')].map(i => {
      i.loading = 'eager'; return i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }); }))])""")
    lien.evaluate("n => n.scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(400)

    def place():
        return lien.evaluate("n => Math.round(n.getBoundingClientRect().top)")
    cartes, avant = page.locator("#fil").inner_text()[:300], place()
    lien.click()
    page.wait_for_load_state("load")
    page.wait_for_timeout(500)
    verifier(ouverte("fiche") and page.inner_text("#fermer") == "Retour au fil", f"{nom} depuis le fil, le bouton dit « Retour au fil »")
    page.click("#suivante")
    page.click("#fermer")
    page.wait_for_load_state("load")
    page.wait_for_timeout(600)
    verifier("au-fil" in page.url and page.locator("#fil").inner_text()[:300] == cartes and abs(place() - avant) < 60,
             f"{nom} le même fil, à la même place : {avant} puis {place()}")
    menu("films")
    verifier(not page.locator(".repere--fil").count(), f"{nom} pas de « Retour au fil » quand on vient du menu")
    menu("au-fil")
    verifier(page.locator("#fil").inner_text()[:300] == cartes and abs(place() - avant) < 60, f"{nom} la barre rouvre le même fil : {avant} puis {place()}")
    page.evaluate("document.getElementById('fil-melanger').click()")
    page.wait_for_timeout(300)
    verifier(page.locator("#fil").inner_text()[:300] != cartes, f"{nom} « Mélanger » donne un nouveau fil")
    verifier(debordement(page) <= 1, f"{nom} la page déborde")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    contexte.close()


def controler_personnes(navigateur, base):
    """Un nom relié à l'arbre ouvre la fiche de la personne ; un nom non relié n'invente rien ; fratrie et retour à la racine."""
    nom = "[personnes]"
    contexte = navigateur.new_context(viewport=ECRANS["telephone"], has_touch=True)
    simuler_api(contexte, [])
    page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html")
    numero = page.evaluate("(PHOTOTHEQUE.photos.find(p => (p.personnes || []).some(n => IDENTITES.fiche(n))) || {}).numero")
    page.locator(f"[href='#{numero}']").first.click()
    lien = page.locator("#fiche a.lien-filtre").first
    texte = lien.inner_text()
    lien.click()
    page.wait_for_load_state("load")
    page.wait_for_timeout(500)
    verifier("arbre" in page.url and page.locator("#fiche-personne").is_visible() and texte in page.inner_text("#fiche-personne h2"), f"{nom} le nom ouvre la fiche : {texte}")
    verifier(page.locator("#fiche-personne a[href*='phototheque/index.html?p=']").count() >= 1, f"{nom} la fiche mène à ses photos")
    page.go_back()
    page.wait_for_timeout(600)
    verifier(page.url.endswith("#" + numero) and page.evaluate("document.getElementById('fiche').open"), f"{nom} Retour rouvre la photo")
    verifier(page.evaluate("IDENTITES.fiche('Personne Inconnue')") is None and page.evaluate("SITE.personne('Personne Inconnue').tagName") == "SPAN",
             f"{nom} un nom inconnu de l'arbre n'a pas de lien")
    page.goto(base + "arbre/index.html")
    page.wait_for_timeout(400)
    verifier(not page.locator(".arbre-racine").is_visible(), f"{nom} rien à « revenir » quand la racine est au centre")
    fratrie = page.evaluate("""() => { const P = ARBRE.personnes; const f = P.find(p => P.some(q => q.id !== p.id && (q.parents || []).some(x => (p.parents || []).includes(x)))); return f && f.id; }""")
    page.goto(base + "index.html")
    page.goto(base + "arbre/index.html#" + fratrie)
    page.wait_for_timeout(400)
    page.click("#onglet-arbre")
    verifier(page.locator(".rang--fratrie button").count() >= 1, f"{nom} frères et sœurs dans l'arbre")
    if page.evaluate("ARBRE.racine") != fratrie:
        verifier(page.locator(".arbre-racine").is_visible(), f"{nom} bouton pour revenir à la racine")
        page.click(".arbre-racine")
        verifier(page.evaluate("location.hash.slice(1) === ARBRE.racine") and not page.locator(".arbre-racine").is_visible(), f"{nom} il ramène à la racine")
    for chemin in ("voix/index.html", "archives/index.html", "films/index.html", "au-fil/index.html"):
        page.goto(base + chemin)
        page.wait_for_timeout(500)
        verifier(debordement(page) <= 1, f"{nom} {chemin} déborde")
        if chemin.startswith("voix"):
            page.evaluate("document.querySelectorAll('.tuile__plus').forEach(b => b.click())")
            verifier(page.locator(".noms-cliquables a[href*='arbre/index.html#']").count() >= 1, f"{nom} noms reliés dans la voix")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    contexte.close()


def controler_annee(navigateur, base):
    """L'année en haut à gauche suit le défilement ; la toucher mène à une décennie."""
    for ecran, taille in (("telephone", ECRANS["telephone"]), ("tablette", TABLETTE), ("ordinateur", ECRANS["ordinateur"])):
        nom = f"[année, {ecran}]"
        contexte = navigateur.new_context(viewport=taille, has_touch=ecran != "ordinateur")
        simuler_api(contexte, [])
        # Assez de photos pour défiler : les exemples, plus 300 photos de 1900 à 1999 et 60 sans date
        contexte.add_init_script("""Object.defineProperty(window, "PHOTOTHEQUE", { configurable: true, get() { return undefined; }, set(v) {
            for (let i = 0; i < 360; i++) { const a = i < 300 ? 1900 + Math.floor(i / 3) : null;
              v.photos.push({ id: "T" + i, numero: "T" + String(i).padStart(4, "0"), images: {}, date: a ? { annee: a, tri: a + "-00-00", libelle: String(a), precision: "annee" } : { libelle: "Date inconnue", precision: "inconnue" } }); }
            Object.defineProperty(window, "PHOTOTHEQUE", { value: v, writable: true, configurable: true }); } });""")
        page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html")
        bouton = page.locator(".repere-annee__bouton")
        verifier(not bouton.is_visible(), f"{nom} pas d'année tant que la liste n'est pas en haut")
        page.locator(".vignette").nth(30).wait_for(state="attached")
        page.evaluate("document.querySelectorAll('.vignette')[30].scrollIntoView({ block: 'start' })")
        page.wait_for_timeout(300)
        verifier(bouton.is_visible() and re.fullmatch(r"\d{4}", bouton.inner_text()) is not None, f"{nom} année visible")
        premiere = bouton.inner_text()
        page.mouse.wheel(0, 1500)
        page.wait_for_timeout(500)
        verifier(bouton.inner_text() > premiere, f"{nom} l'année avance avec le défilement")
        b = bouton.bounding_box()
        verifier(b["height"] >= 47 and b["x"] < 100 and b["y"] >= page.evaluate("document.querySelector('.bandeau').getBoundingClientRect().bottom"), f"{nom} en haut à gauche, assez grande")
        bouton.click()
        noms = page.locator(".repere-annee__choix button span:first-child").all_inner_texts()
        verifier(noms == ["Avant 1940", "Années 1940", "Années 1950", "Années 1960", "Années 1970", "1980 et après", "Sans date connue"], f"{nom} décennies : {noms}")
        nombres = page.locator(".repere-annee__choix button span:last-child").all_inner_texts()
        verifier(sum(int(re.sub(r"\D", "", n)) for n in nombres) == page.evaluate("PHOTOTHEQUE.photos.length"), f"{nom} nombres : {nombres}")
        y = page.evaluate("scrollY")
        page.evaluate("history.back()")
        page.wait_for_timeout(400)
        verifier("phototheque" in page.url and not page.locator(".repere-annee__choix").is_visible() and abs(page.evaluate("scrollY") - y) < 5, f"{nom} Retour referme le choix, sans bouger")
        for choix, attendu in (("Années 1970", "1970"), ("Avant 1940", None), ("Sans date connue", "Sans date"), ("Années 1950", "1950")):
            bouton.click()
            page.locator(".repere-annee__choix button", has_text=choix).click()
            page.wait_for_timeout(500)
            verifier(bouton.inner_text() == attendu if attendu else bouton.inner_text() < "1940", f"{nom} {choix} : {bouton.inner_text()}")
        verifier(page.locator(".grille__periode", has_text="Années 1950").is_visible(), f"{nom} titre de la décennie visible")
        verifier(debordement(page) <= 1, f"{nom} déborde")
        y = page.evaluate("scrollY")
        page.evaluate("[...document.querySelectorAll('.vignette')].find(v => v.getBoundingClientRect().top > 150).click()")
        page.wait_for_timeout(300)
        page.evaluate("history.back()")
        page.wait_for_timeout(500)
        verifier(abs(page.evaluate("scrollY") - y) < 5 and bouton.inner_text() == "1950", f"{nom} photo ouverte puis Retour : même place")
        page.goto(base + "phototheque/index.html?tri=numero")
        page.locator(".vignette").nth(30).wait_for(state="attached")
        page.evaluate("document.querySelectorAll('.vignette')[30].scrollIntoView({ block: 'start' })")
        page.wait_for_timeout(300)
        verifier(not bouton.is_visible(), f"{nom} pas d'année par numéro de photo")
        verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
        contexte.close()


def controler_ecoute(navigateur, base, dossier):
    """Le lecteur du bas reste d'une page à l'autre, même en pause, jusqu'à « Fermer » ; −10 s, +10 s ; enchaînement."""
    nom = "[écoute]"
    for fichier, secondes in (("long.wav", 60), ("court.wav", 3)):
        with wave.open(str(dossier / fichier), "wb") as f:
            f.setnchannels(1), f.setsampwidth(2), f.setframerate(8000), f.writeframes(b"\0\0" * 8000 * secondes)
    duree = {"son": "long.wav"}
    contexte = navigateur.new_context(viewport=ECRANS["telephone"], has_touch=True)
    simuler_api(contexte, [])
    contexte.route("**/*.mp3", lambda r: r.fulfill(path=str(dossier / duree["son"]), content_type="audio/wav"))
    contexte.add_init_script(DONNER_DU_SON)   # les extraits fictifs n'ont pas de fichier
    page, erreurs, _ = ouvrir(contexte, base + "voix/index.html")

    def cadre():
        return next((f for f in page.frames if f.parent_frame == page.main_frame), None)

    def joue():
        return page.evaluate("[...document.querySelectorAll('audio')].some(a => !a.paused)")

    def position():
        return page.evaluate("document.querySelector('.mini-lecteur audio').currentTime")

    def lecteur():
        return page.locator(".mini-lecteur").is_visible()

    def retour(attente=700):
        page.evaluate("history.back()")   # go_back() attend la page du dessus, or c'est parfois le cadre qui recule
        page.wait_for_timeout(attente)

    page.evaluate("document.querySelectorAll('.tuile__action')[1].scrollIntoView({ block: 'center' })")
    page.locator(".tuile__action").nth(1).click()
    page.wait_for_timeout(500)
    verifier(joue() and lecteur(), f"{nom} toucher une tuile lance le lecteur du bas")
    # Le deuxième appui tombe pendant que le lecteur passe au fichier complet, quand la durée est inconnue un instant
    page.evaluate("""document.querySelector('.mini-lecteur audio').addEventListener('emptied', () => document.querySelector('.mini-lecteur__avance').click(), { once: true })""")
    page.click(".mini-lecteur__avance")
    page.wait_for_function("document.querySelector('.mini-lecteur audio').src.startsWith('blob:') && document.querySelector('.mini-lecteur audio').currentTime > 5")
    page.click(".mini-lecteur__avance")
    page.wait_for_timeout(300)
    verifier(joue() and 30 <= position() < 36, f"{nom} trois fois +10 s, aucun appui perdu : {position()}")
    page.click(".mini-lecteur__recule")
    page.wait_for_timeout(300)
    verifier(joue() and 20 <= position() < 27, f"{nom} −10 s : {position()}")
    haut = page.evaluate("Math.round(scrollY)")
    page.locator('.barre-onglets a[data-rubrique="phototheque"]').click()
    page.wait_for_timeout(1200)
    verifier(joue() and cadre() and "phototheque" in cadre().url and cadre().locator(".vignette").count() > 3, f"{nom} les photos s'ouvrent, la voix continue")
    verifier(lecteur() and page.inner_text(".mini-lecteur__titre") != "", f"{nom} le lecteur reste, avec le titre")
    cadre().locator(".vignette").first.click()
    page.wait_for_timeout(300)
    retour(500)
    verifier(joue() and cadre() and not cadre().evaluate("document.getElementById('fiche').open"), f"{nom} Retour referme la photo, la voix continue")
    cadre().locator('.barre-onglets a[data-rubrique="films"]').click()
    page.wait_for_timeout(1000)
    verifier(joue() and "films" in cadre().url, f"{nom} deuxième page, la voix continue")
    retour(900)
    verifier(joue() and "phototheque" in cadre().url, f"{nom} Retour aux photos, la voix continue")
    retour()
    verifier(joue() and cadre() is None and "voix" in page.url and abs(page.evaluate("Math.round(scrollY)") - haut) < 5, f"{nom} Retour à la voix, à la même place, sans coupure")
    page.locator('.barre-onglets button').click()
    page.locator('#tout-le-site a[data-rubrique="voix"]').first.click()
    page.wait_for_timeout(500)
    verifier(joue() and not page.locator("#tout-le-site").is_visible(), f"{nom} toucher la rubrique où l'on est ne coupe pas la voix")
    page.locator('.barre-onglets button').click()
    page.locator('#tout-le-site a[data-rubrique="arbre"]').first.click()
    page.wait_for_timeout(900)
    verifier(joue() and cadre() and "arbre" in cadre().url and not page.locator("#tout-le-site").is_visible(), f"{nom} par « Tout le site », la voix continue")
    cadre().evaluate("(() => { const v = document.createElement('video'); document.body.append(v); v.dispatchEvent(new Event('play')); v.remove(); })()")
    verifier(not joue() and lecteur(), f"{nom} un film lancé dans l'autre page met la voix en pause, le lecteur reste")
    page.click(".mini-lecteur__jouer")
    page.wait_for_timeout(200)
    retour()
    verifier(joue() and cadre() is None and not page.locator("#tout-le-site").is_visible(), f"{nom} Retour après « Tout le site »")
    # En pause, le lecteur reste aussi quand on change de page, au même endroit de l'enregistrement
    page.click(".mini-lecteur__jouer")
    avant = position()
    page.locator('.barre-onglets a[data-rubrique="films"]').click()
    page.wait_for_timeout(1000)
    verifier(not joue() and lecteur() and "films" in cadre().url and abs(position() - avant) < 0.5, f"{nom} en pause, le lecteur reste sur la page suivante")
    cadre().locator('.barre-onglets a[data-rubrique="phototheque"]').click()
    page.wait_for_timeout(1000)
    verifier(lecteur() and cadre() and "phototheque" in cadre().url, f"{nom} en pause, il reste encore une page plus loin")
    page.click(".mini-lecteur__jouer")
    page.wait_for_timeout(200)
    verifier(joue(), f"{nom} reprise")
    # Un enregistrement lancé depuis la page du cadre passe par le même lecteur, et reste signalé dans sa liste
    cadre().goto(base + "voix/index.html")
    page.wait_for_timeout(600)
    verifier(cadre().locator(".choisi.en-lecture").count() == 1, f"{nom} la liste rouverte signale ce qui joue")
    cadre().locator(".tuile__action").nth(2).click()
    page.wait_for_timeout(400)
    verifier(joue() and cadre().evaluate("SITE.ecoute.enCours() && document.querySelector('.mini-lecteur').hidden")
             and page.evaluate("SITE.ecoute.etat().id") == cadre().locator(".tuile").nth(2).get_attribute("id"), f"{nom} un seul lecteur, même depuis le cadre")
    # « Fermer » : le lecteur disparaît, la page consultée reste, le lien suivant ouvre une page ordinaire
    page.click(".mini-lecteur__fermer")
    verifier(not joue() and not lecteur() and cadre() is not None and cadre().locator(".choisi").count() == 0, f"{nom} fermer : la page consultée reste")
    cadre().locator('.barre-onglets a[data-rubrique="phototheque"]').click()
    page.wait_for_load_state("load")
    page.wait_for_timeout(700)
    verifier("phototheque" in page.url and cadre() is None and not lecteur(), f"{nom} lecteur fermé : page ordinaire")
    # Enchaînement, dans l'ordre de la liste, même depuis une autre page ; le dernier s'arrête, le lecteur reste
    duree["son"] = "court.wav"
    page.goto(base + "voix/index.html")
    page.wait_for_timeout(400)
    ids = page.evaluate("[...document.querySelectorAll('.tuile')].map(t => t.id)")
    page.locator(".tuile__action").nth(len(ids) - 2).click()
    page.wait_for_timeout(200)
    page.locator('.barre-onglets a[data-rubrique="phototheque"]').click()
    page.wait_for_function("id => SITE.ecoute.etat().id === id && SITE.ecoute.enCours()", arg=ids[-1], timeout=15000)
    verifier(joue() and lecteur(), f"{nom} l'enregistrement suivant s'enchaîne tout seul")
    page.wait_for_function("!SITE.ecoute.enCours()", timeout=15000)
    verifier(lecteur() and page.get_attribute(".mini-lecteur__jouer", "aria-label") == "Réécouter", f"{nom} fin de la liste : le lecteur reste")
    # Le fil et le livre passent par le même lecteur
    duree["son"] = "long.wav"
    for chemin in ("au-fil/index.html?genre=voix", "livre/lire.html#chapitre-2"):
        page.goto(base + chemin)
        page.wait_for_timeout(900)
        page.locator(".ecouter").first.click()
        page.wait_for_timeout(400)
        verifier(joue() and lecteur() and page.locator(".ecouter.en-lecture").count() == 1, f"{nom} {chemin} : bouton « Écouter »")
    verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
    contexte.close()


def controler_application_android(navigateur, base):
    """Android : un service worker qui ne garde rien, exigé par le navigateur de Samsung ; aucun ailleurs."""
    actif = """() => Promise.race([navigator.serviceWorker.ready.then(r => r.scope), new Promise(f => setTimeout(f, 1500, null))])"""
    for nom, agent in (("Samsung", "Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36"),
                       ("iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1"),
                       ("ordinateur", None)):
        contexte = navigateur.new_context(viewport=ECRANS["telephone"], user_agent=agent)
        page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html")
        portee = page.evaluate(actif)
        verifier(portee == (base if nom == "Samsung" else None), f"[application, {nom}] service worker : {portee}")
        if nom == "Samsung":
            page.goto(base + "films/index.html")   # une page passée par lui
            verifier(page.evaluate("!!navigator.serviceWorker.controller") and page.locator(".film").count() > 0, "[application, Samsung] la page suivante doit s'afficher")
            verifier(page.evaluate("caches.keys()") == [], "[application, Samsung] rien ne doit être gardé sur le téléphone")
        verifier(not erreurs, f"[application, {nom}] erreurs JavaScript {erreurs}")
        contexte.close()


def controler_application(navigateur, espace, site, base):
    """Application de l'écran d'accueil (iPhone, iPad) : déclarée par chaque page de l'espace famille, jamais par le site public."""
    pages = [espace / c for c in pages_de("espace")] + [espace / "functions/_lib/page-admin.js"]
    for f in pages:
        texte, nom = f.read_text(encoding="utf-8"), f"[application] {f.relative_to(espace)}"
        for balise in ('<meta name="apple-mobile-web-app-capable" content="yes">', '<meta name="apple-mobile-web-app-title" content="Mamili">',
                       '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
                       '<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">'):
            verifier(texte.count(balise) == 1, f"{nom} : {balise} attendu une fois")
    for c in PAGES:
        texte = (site / c).read_text(encoding="utf-8")
        verifier("web-app-capable" not in texte and "manifest" not in texte, f"[application] {c} : le site public ne doit pas se déclarer application")
    contexte = navigateur.new_context(viewport=TABLETTE)
    page, erreurs, _ = ouvrir(contexte, base + "films/index.html")
    lu = contexte.new_cdp_session(page).send("Page.getAppManifest")
    manifeste = json.loads(lu.get("data") or "{}")
    verifier(not lu["errors"] and [manifeste.get(k) for k in ("display", "start_url", "scope", "id")] == ["standalone", "/", "/", "/"],
             f"[application] manifeste refusé par le navigateur : {lu}")
    verifier("orientation" not in manifeste, "[application] portrait et paysage doivent rester possibles")
    contexte.close()
    controler_application_android(navigateur, base)

    # Ouvert depuis l'icône : une image ou un PDF du site ne doit pas enfermer la personne
    for icone in (True, False):
        nom = f"[application, {'icône' if icone else 'Safari'}]"
        contexte = navigateur.new_context(viewport=TABLETTE, has_touch=True)
        simuler_api(contexte, [])
        contexte.add_init_script(f"Object.defineProperty(Navigator.prototype, 'standalone', {{ get: () => {str(icone).lower()} }});")
        # Chromium sans fenêtre télécharge les PDF au lieu de les montrer : une page tient sa place
        contexte.route("**/essai.pdf", lambda r: r.fulfill(content_type="text/html", body="essai"))
        page, erreurs, _ = ouvrir(contexte, base + "recettes/index.html")
        page.evaluate("""() => { for (const [id, u] of [['essai-image', '/assets/img/favicon.png'], ['essai-pdf', '/essai.pdf']]) {
            const a = document.createElement('a'); a.id = id; a.href = u; a.textContent = id; document.querySelector('main').prepend(a);
            a.addEventListener('click', e => { window.suivi = true; e.preventDefault(); }); } }""")
        page.locator("#essai-image").click()
        ouverte = page.locator(".document-ouvert[open]")
        if not icone:
            verifier(page.evaluate("window.suivi") and not ouverte.count(), f"{nom} les liens doivent rester ceux du navigateur")
            contexte.close()
            continue
        verifier(ouverte.locator("img").count() == 1 and not page.evaluate("window.suivi"), f"{nom} l'image doit s'ouvrir dans la page")
        verifier(ouverte.locator("button", has_text="Fermer").bounding_box()["height"] >= 40, f"{nom} « Fermer » trop petit")
        ouverte.locator("button", has_text="Fermer").click()
        page.wait_for_timeout(300)
        verifier(not ouverte.count(), f"{nom} « Fermer » doit refermer l'image")
        page.locator("#essai-image").click()
        page.go_back()
        page.wait_for_timeout(300)
        verifier(not ouverte.count() and page.url.endswith("/recettes/index.html"), f"{nom} Retour doit refermer l'image sans quitter la page")
        page.locator("#essai-pdf").click()
        verifier("bord gauche" in ouverte.inner_text(), f"{nom} le geste de retour doit être expliqué avant un PDF")
        ouverte.locator("button", has_text="Ouvrir").click()
        page.wait_for_url("**/essai.pdf")
        page.go_back()
        page.wait_for_timeout(500)
        verifier(page.url.endswith("/recettes/index.html") and not ouverte.count(), f"{nom} Retour depuis le PDF doit ramener à la page")
        verifier(not erreurs, f"{nom} erreurs JavaScript {erreurs}")
        contexte.close()


# iPhone et iPad anciens (iOS 12 à 15.3) : ni <dialog>, ni replaceChildren, ni matchAll, ni aspect-ratio, ni inset
ANCIEN = """['showModal', 'close', 'show', 'open'].forEach(c => delete HTMLDialogElement.prototype[c]);
delete Element.prototype.replaceChildren; delete String.prototype.matchAll;"""


def css_ancien(route):
    reponse = route.fetch()
    css = re.sub(r"(?<![-\w(])(aspect-ratio|inset):[^;}]*;?", "", reponse.text()).replace("@supports not (aspect-ratio: 1)", "@supports (display: grid)")
    if route.request.url.endswith("/site.css"):
        css = "button { align-items: flex-start; }" + css   # réglage d'origine des boutons dans ces Safari
    route.fulfill(response=reponse, body=css)


def controler_anciens(navigateur, base):
    """Appareils anciens : les miniatures ont une hauteur, et photos, films, recettes et corrections s'ouvrent."""
    for ecran, taille in (("tablette", TABLETTE), ("telephone", ECRANS["telephone"])):
        contexte = navigateur.new_context(viewport=taille, has_touch=True)
        simuler_api(contexte, [])
        contexte.add_init_script(ANCIEN)
        contexte.route("**/*.css", css_ancien)
        for chemin in pages_de("espace"):
            page, erreurs, requetes = ouvrir(contexte, base + chemin)
            nom = f"[ancien, {ecran}] {chemin}"
            verifier(not erreurs, f"{nom} : erreurs JavaScript {erreurs}")
            verifier(any("anciens.js" in u for u in requetes), f"{nom} : compléments non chargés")
            verifier(debordement(page) <= 1, f"{nom} : la page déborde")
            plats = page.evaluate("""[...document.querySelectorAll('.carte-media__image, .tirage, .document__visuel, .partie__image, .album img')]
                .filter(e => e.offsetParent && (e.offsetWidth < 40 || e.offsetHeight < e.offsetWidth * 0.3)).map(e => e.className + ' ' + e.offsetWidth + 'x' + e.offsetHeight)""")
            verifier(not plats, f"{nom} : cadres d'image sans hauteur {plats[:3]}")
            page.close()
        for chemin, carte, fiche, fermer in (("films/index.html", ".film .carte-media", "#fiche-film", "#film-fermer"),
                                             ("phototheque/index.html", ".vignette", "#fiche", "#fermer"),
                                             ("recettes/index.html", ".recette__bouton", "#fiche-recette", "#recette-fermer")):
            page, erreurs, _ = ouvrir(contexte, base + chemin)
            nom = f"[ancien, {ecran}] {chemin}"
            page.locator(carte).first.click()
            page.wait_for_timeout(300)
            cadre = page.locator(fiche).bounding_box()
            verifier(cadre and cadre["y"] <= 1 and cadre["height"] >= taille["height"] - 2 and cadre["width"] >= taille["width"] - 2,
                     f"{nom} : la fiche doit remplir l'écran ({cadre})")
            dessus = page.evaluate("f => { const b = document.querySelector(f).getBoundingClientRect(); return document.querySelector(f).contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }", fermer)
            verifier(dessus, f"{nom} : « Fermer » doit être au premier plan")
            if chemin.startswith("phototheque"):
                page.locator(".bouton-corriger").click()
                page.wait_for_timeout(300)
                verifier(page.locator(".correction").is_visible(), f"{nom} : la fenêtre de correction doit s'ouvrir")
                page.keyboard.press("Escape")
                page.wait_for_timeout(300)
                verifier(not page.locator(".correction").is_visible() and page.locator(fiche).is_visible(), f"{nom} : Échap ne referme que la correction")
            page.locator(fermer).click()
            page.wait_for_timeout(400)
            verifier(not page.locator(fiche).is_visible() and page.locator(".fond-dialogue").count() == 0, f"{nom} : « Fermer » doit refermer la fiche")
            page.locator(carte).first.click()
            page.wait_for_timeout(300)
            page.go_back()
            page.wait_for_timeout(400)
            verifier(not page.locator(fiche).is_visible() and page.url.split("#")[0].endswith(chemin), f"{nom} : Retour doit refermer la fiche")
            verifier(not erreurs, f"{nom} : erreurs JavaScript {erreurs}")
            page.close()
        contexte.close()
    contexte = navigateur.new_context(viewport=TABLETTE)
    page, _, requetes = ouvrir(contexte, base + "films/index.html")
    verifier(not any("anciens.js" in u for u in requetes), "[récent] les compléments ne doivent pas être chargés")
    contexte.close()


def controler_zoom(navigateur, base):
    """Deux doigts : la page garde sa taille, la photo touchée s'agrandit seule et se referme."""
    echelle = "() => visualViewport.scale"
    photo = "() => { const i = document.querySelector('.zoom-photo > img'); if (!i) return null; const r = i.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }"
    for ecran, taille in (("telephone", ECRANS["telephone"]), ("tablette", TABLETTE)):
        contexte = navigateur.new_context(viewport=taille, has_touch=True, is_mobile=True)
        simuler_api(contexte, [])
        page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html")
        cdp = contexte.new_cdp_session(page)
        nom = f"[zoom, {ecran}]"

        def toucher(type_, *points):
            cdp.send("Input.dispatchTouchEvent", {"type": type_, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(points)]})

        def pincer(x, y, de, a):
            toucher("touchStart", (x - de, y))
            toucher("touchStart", (x - de, y), (x + de, y))
            for i in range(1, 9):
                e = de + (a - de) * i / 8
                toucher("touchMove", (x - e, y), (x + e, y))
            toucher("touchEnd")
            page.wait_for_timeout(450)

        def milieu(selecteur):
            b = page.locator(selecteur).first.bounding_box()
            return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2

        # L'interface : le bandeau, la barre du bas, un titre
        for selecteur in ("header.bandeau", ".albums__tris", "h1"):
            pincer(*milieu(selecteur), 20, 120)
            verifier(page.evaluate(echelle) == 1 and page.locator(".zoom-photo").count() == 0, f"{nom} deux doigts sur « {selecteur} » ne doivent rien agrandir")

        # Une photo ouverte : elle s'agrandit, la fiche dessous ne bouge pas
        page.locator(".vignette").nth(1).click()
        page.wait_for_timeout(300)
        avant, position = page.locator("#fiche-image img").bounding_box(), page.inner_text("#fiche-position")
        x, y = milieu("#fiche-image img")
        pincer(x, y, 40, 130)
        r = page.evaluate(photo)
        verifier(r and r[2] > avant["width"] * 1.8, f"{nom} la photo pincée doit s'agrandir ({avant} -> {r})")
        verifier(page.evaluate(echelle) == 1 and page.locator("#fiche-image img").bounding_box() == avant and page.inner_text("#fiche-position") == position,
                 f"{nom} la fiche ne doit ni grandir ni changer de photo")
        toucher("touchStart", (x, y)); toucher("touchMove", (x - 40, y)); toucher("touchMove", (x - 60, y)); toucher("touchEnd")
        page.wait_for_timeout(350)
        apres = page.evaluate(photo)
        verifier(apres and apres[0] < r[0] - 20 and page.inner_text("#fiche-position") == position, f"{nom} un doigt déplace la photo agrandie ({r} -> {apres})")
        page.locator(".zoom-photo__fermer").tap()
        page.wait_for_timeout(500)
        verifier(page.locator(".zoom-photo").count() == 0 and page.locator("#fiche").is_visible(), f"{nom} « Fermer » ne referme que la photo agrandie")
        pincer(x, y, 40, 130)
        page.go_back()
        page.wait_for_timeout(500)
        verifier(page.locator(".zoom-photo").count() == 0 and page.locator("#fiche").is_visible() and page.inner_text("#fiche-position") == position, f"{nom} Retour ne referme que la photo agrandie")
        pincer(x, y, 40, 130)
        pincer(x, y, 150, 20)
        verifier(page.locator(".zoom-photo").count() == 0 and page.locator("#fiche").is_visible(), f"{nom} pincer la photo la referme")
        page.locator("#fermer").tap()
        page.wait_for_timeout(500)
        verifier(not page.locator("#fiche").is_visible(), f"{nom} la fiche se referme ensuite normalement")

        # Une miniature de la page : la photo entière, sans suivre son lien
        page.locator(".vignette img").first.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        pincer(*milieu(".vignette img"), 25, 150)
        r = page.evaluate(photo)
        verifier(r and r[2] <= taille["width"] * 5 and r[2] >= taille["width"] * 0.5 and not page.locator("#fiche").is_visible(), f"{nom} une miniature s'agrandit sans ouvrir sa fiche ({r})")
        verifier(not erreurs, f"{nom} erreurs JavaScript : {erreurs}")
        contexte.close()

    # Ordinateur : le pavé tactile envoie une molette « Ctrl » sans que la touche soit enfoncée
    contexte = navigateur.new_context(viewport=ECRANS["ordinateur"])
    simuler_api(contexte, [])
    page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html")
    page.locator(".vignette").first.click()
    page.wait_for_timeout(300)
    pave = """([s, d]) => { const n = document.querySelector(s), r = n.getBoundingClientRect(); let refus = 0;
        for (let i = 0; i < 6; i++) { const e = new WheelEvent('wheel', { deltaY: d, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }); n.dispatchEvent(e); refus += e.defaultPrevented; }
        return refus; }"""
    verifier(page.evaluate(pave, [".fiche__barre", -20]) == 6 and page.locator(".zoom-photo").count() == 0, "[zoom, ordinateur] le pavé tactile n'agrandit pas l'interface")
    page.evaluate(pave, ["#fiche-image img", -20])
    page.wait_for_timeout(500)
    verifier(page.locator(".zoom-photo--posee").count() == 1, "[zoom, ordinateur] le pavé tactile agrandit la photo")
    page.keyboard.press("Escape")
    page.wait_for_timeout(500)
    verifier(page.locator(".zoom-photo").count() == 0 and page.locator("#fiche").is_visible(), "[zoom, ordinateur] Échap ne referme que la photo agrandie")
    page.keyboard.down("Control")
    verifier(page.evaluate(pave, [".fiche__barre", -20]) == 0, "[zoom, ordinateur] Ctrl et la molette restent au navigateur")
    page.keyboard.up("Control")
    verifier(not erreurs, f"[zoom, ordinateur] erreurs JavaScript : {erreurs}")
    contexte.close()


def controler_saisie_directe(navigateur, base):
    """Date, lieu et personne écrits sous la photo ou le film, dans les albums « à préciser » : un champ, deux choix,
    « Envoyer », puis une tuile verte. Rien ne s'ouvre."""
    for ecran, taille in (("téléphone", {"width": 390, "height": 844}), ("tablette", TABLETTE), ("ordinateur", {"width": 1440, "height": 900})):
        nom, envois = f"[saisie directe, {ecran}]", []
        contexte = navigateur.new_context(viewport=taille)
        simuler_api(contexte, envois)

        def dernier():
            return [e for e in envois if e[0] == "POST"][-1][2]

        page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html", attente=500)
        verifier(page.locator(".rapide").count() == 0, f"{nom} aucune tuile hors des albums à préciser")
        page.goto(base + "phototheque/index.html?sans-date=1")
        page.wait_for_timeout(500)
        cartes, tuiles = page.locator("#grille > li:not(.grille__periode)"), page.locator("#grille .rapide")
        verifier(cartes.count() > 0 and tuiles.count() == cartes.count(), f"{nom} une tuile sous chaque photo sans date")
        tuile = tuiles.first
        verifier(tuile.locator("input[type=radio]").count() == 2, f"{nom} deux choix, pas trois")
        verifier(debordement(page) <= 1, f"{nom} la page déborde")
        tuile.get_by_role("button", name="Envoyer").click()
        verifier("Écrivez une date" in tuile.inner_text() and not [e for e in envois if e[0] == "POST"], f"{nom} rien ne part sans date")
        tuile.locator("input[type=text]").first.fill("été 1958")
        tuile.get_by_text("Certain", exact=True).click()
        tuile.get_by_role("button", name="Envoyer").click()
        page.wait_for_timeout(300)
        envoi = dernier()
        verifier(envoi["propose"]["date"] == "été 1958" and envoi["certitude"] == "J'en suis sûr(e)" and envoi["auteur"]["nom"] == "Alice ESSAI", f"{nom} date envoyée : {envoi}")
        verifier("rapide--envoye" in tuile.get_attribute("class") and "Envoyé" in tuile.inner_text() and "été 1958" in tuile.inner_text(), f"{nom} la tuile doit devenir verte")
        verifier(page.locator("dialog[open]").count() == 0, f"{nom} aucune fenêtre ne doit s'ouvrir")
        # la photo ouverte en grand garde la même tuile, déjà verte ; la suivante reste à remplir
        page.locator("#grille .vignette").first.click()
        verifier(page.locator("#fiche-rapide .rapide--envoye").count() == 1, f"{nom} la fiche doit montrer la date envoyée")
        if page.locator("#suivante").is_enabled():
            page.click("#suivante")
            page.locator("#fiche-rapide input[type=text]").first.fill("1950")
            page.locator("#fiche-rapide .bouton").click()
            page.wait_for_timeout(300)
            verifier(dernier()["certitude"] == "Je crois, à vérifier", f"{nom} « Pas certain » par défaut")
            page.click("#fermer")
            page.wait_for_timeout(400)   # la fermeture fait un « Retour » : le laisser finir avant de changer de page
            verifier(page.locator("#grille .rapide--envoye").count() == 2, f"{nom} la liste doit suivre l'envoi fait dans la fiche")

        for parametre, liste, champ in (("sans-lieu=1", "lieux", "lieu"), ("id=1", "personnes", "personnes")):
            page.goto(base + "phototheque/index.html?" + parametre)
            page.wait_for_timeout(500)
            tuile = page.locator("#grille .rapide").first
            verifier(page.locator("#grille .rapide").count() > 0, f"{nom} tuiles attendues pour {champ}")
            connu = page.evaluate("""l => { const p = window.PHOTOTHEQUE.photos; return l === 'lieux'
                ? p.find(x => x.lieu && x.lieu.ville).lieu.ville : p.find(x => (x.personnes || []).length).personnes[0]; }""", liste)
            tuile.locator("input[type=text]").first.press_sequentially(connu[:3])
            propositions = tuile.locator(".suggestions li")
            verifier(propositions.count() > 0, f"{nom} {champ} : les premières lettres doivent proposer un nom")
            choisi = propositions.first.locator("span").inner_text()
            propositions.first.click()
            verifier(tuile.locator("input[type=text]").first.input_value() == choisi, f"{nom} {champ} : le nom touché remplit le champ")
            # appui long, liste encore ouverte : le bouton ne doit pas bouger sous le doigt
            tuile.locator("input[type=text]").first.press("End")
            tuile.locator("input[type=text]").first.dispatch_event("input")
            tuile.get_by_role("button", name="Envoyer").click(delay=300)
            page.wait_for_timeout(300)
            propose = dernier()["propose"]
            verifier((propose["lieu"] if champ == "lieu" else propose["ajouter"][0]["nom"]) == choisi, f"{nom} {champ} envoyé : {propose}")
            verifier(choisi in tuile.inner_text() and "Envoyé" in tuile.inner_text(), f"{nom} {champ} : tuile verte")
            if champ == "personnes":
                tuile.get_by_role("button", name="Ajouter une autre personne").click()
                tuile.locator("input[type=text]").first.fill("Prénom ESSAI")
                tuile.get_by_role("button", name="Envoyer").click()
                page.wait_for_timeout(300)
                verifier(choisi in tuile.inner_text() and "Prénom ESSAI" in tuile.inner_text(), f"{nom} une seconde personne s'ajoute à la première")

        # Films : même tuile, dans la liste ; les suggestions arrivent à la première saisie
        contexte.route("**/prive/films.js", lambda route: route.fulfill(content_type="text/javascript",
                       body=re.sub(r'"lieu":\s*"Montpellier, France"', '"lieu":""', route.fetch().text())))
        page.goto(base + "films/index.html?preciser=lieu")
        page.wait_for_timeout(500)
        tuile = page.locator("article.film:not([hidden]) .rapide").first
        verifier(tuile.count() > 0, f"{nom} tuile attendue sous un film sans lieu")
        if tuile.count():
            largeurs = page.evaluate("[...document.querySelector('article.film:not([hidden])').children].map(n => Math.round(n.getBoundingClientRect().width))")
            verifier(len(largeurs) == 2 and abs(largeurs[0] - largeurs[1]) <= 2 and largeurs[0] >= 220, f"{nom} films : la tuile est sous le film, à sa largeur : {largeurs}")
            tuile.locator("input[type=text]").first.press_sequentially("mos")
            page.wait_for_timeout(400)
            verifier(tuile.locator(".suggestions li").count() > 0, f"{nom} films : suggestions de lieux")
            tuile.locator("input[type=text]").first.press("Enter")
            page.wait_for_timeout(300)
            verifier(dernier()["film"]["id"] and dernier()["propose"]["lieu"] == "mos", f"{nom} films : lieu envoyé avec la touche Entrée")
            verifier(debordement(page) <= 1, f"{nom} la page des films déborde")
        verifier(not erreurs, f"{nom} erreurs JavaScript : {erreurs}")
        contexte.close()

    # Envoi refusé : le texte reste, rien n'est annoncé comme fait. Proposition déjà faite : verte dès l'arrivée.
    nom, envois = "[saisie directe, reprise]", []
    contexte = navigateur.new_context(viewport=TABLETTE)
    simuler_api(contexte, envois, panne=True)
    page, _, _ = ouvrir(contexte, base + "phototheque/index.html?sans-date=1", attente=500)
    tuile = page.locator("#grille .rapide").first
    tuile.locator("input[type=text]").first.fill("1949")
    tuile.get_by_role("button", name="Envoyer").click()
    page.wait_for_timeout(300)
    verifier("Pas envoyé" in tuile.inner_text() and tuile.locator("input[type=text]").first.input_value() == "1949", f"{nom} panne : le texte doit rester")
    photo = page.evaluate("(() => { const p = window.PHOTOTHEQUE.photos.find(x => !(x.date && x.date.annee)); return { id: p.id, numero: p.numero || '' }; })()")
    contexte.close()
    contexte = navigateur.new_context(viewport=TABLETTE)
    simuler_api(contexte, envois, corrections=[{"id": 7, "photo": photo, "actuel": {}, "propose": {"date": "vers 1950"}, "certitude": "Je ne sais pas trop",
                                                "auteur": {"nom": "Alice ESSAI"}, "statut": "proposée", "mien": True, "privee": False}])
    page, _, _ = ouvrir(contexte, base + "phototheque/index.html?sans-date=1", attente=700)
    verte = page.locator("#grille .rapide--envoye")
    verifier(verte.count() == 1 and "vers 1950" in verte.inner_text(), f"{nom} sa proposition en attente doit être verte dès l'arrivée")
    page.locator("#grille .vignette").first.click()
    page.wait_for_timeout(300)
    verifier("pas certain" in page.locator("#fiche .proposition").first.inner_text(), f"{nom} les anciennes réponses se lisent « pas certain »")
    contexte.close()


def controler_a_confirmer(navigateur, base):
    """Album « À confirmer » : deux boutons sous la proposition d'un proche, sans « Envoyer » ni nom d'auteur."""
    for ecran, taille in (("téléphone", {"width": 390, "height": 844}), ("ordinateur", {"width": 1440, "height": 900})):
        nom, envois = f"[à confirmer, {ecran}]", []
        def sans_approximation(contexte):   # les propositions seules ; les dates approximatives ont leur essai
            contexte.route("**/prive/photos.js", lambda route: route.fulfill(content_type="text/javascript",
                           body=re.sub(r'"approximative":\s*true', '"approximative":false', route.fetch().text())))
        contexte = navigateur.new_context(viewport=taille)
        simuler_api(contexte, envois)
        sans_approximation(contexte)
        page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html", attente=500)
        page.click("[data-tri-albums=preciser]")
        carre = page.locator(".album", has_text="À confirmer")
        verifier(carre.count() == 1 and carre.is_disabled() and "Rien pour l'instant" in carre.inner_text(), f"{nom} le carré reste visible quand il est vide")
        photos = page.evaluate("window.PHOTOTHEQUE.photos.slice(0, 4).map(p => ({ id: p.id, numero: p.numero || '' }))")
        film = page.evaluate("fetch('../prive/films.js').then(r => r.text()).then(t => /\"id\":\\s*\"([^\"]+)\"/.exec(t)[1])")
        contexte.close()

        def fiche(i, cible, propose, **plus):
            return {"id": i, "photo": {"numero": "", "id": ""}, "actuel": {}, "propose": propose, "certitude": "Je crois, à vérifier", "statut": "proposée",
                    "auteur": {"nom": "", "email": "connecté(e)"}, "mien": False, "privee": False, "avis": {"confirme": 0, "doute": 0}, "mon_avis": "", **cible, **plus}
        corrections = [fiche(1, {"photo": photos[0]}, {"date": "été 1958"}), fiche(2, {"photo": photos[1]}, {"lieu": "Oran"}, mon_avis="confirme"),
                       fiche(3, {"photo": photos[2]}, {"date": "1950"}, mien=True), fiche(4, {"photo": photos[3]}, {"date": "1951"}, statut="confirmée"),
                       fiche(5, {"film": {"id": film}}, {"lieu": "Oran"})]
        contexte = navigateur.new_context(viewport=taille)
        simuler_api(contexte, envois, corrections=corrections)
        sans_approximation(contexte)
        page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html", attente=500)
        page.click("[data-tri-albums=preciser]")
        carre = page.locator(".album", has_text="À confirmer")
        verifier("1 photo" in carre.inner_text(), f"{nom} seulement ce qui attend un avis : {carre.inner_text()}")
        carre.click()
        page.wait_for_timeout(300)
        tuile = page.locator("#grille .rapide--avis")
        verifier(tuile.count() == 1 and "été 1958" in tuile.inner_text() and tuile.locator("button").count() == 2, f"{nom} une proposition, deux boutons")
        tuile.get_by_role("button", name="Oui, c'est ça").click()
        page.wait_for_timeout(300)
        dernier = [e for e in envois if e[0] == "POST"][-1]
        verifier(dernier[1] == "corrections/1/avis" and dernier[2]["avis"] == "confirme", f"{nom} l'avis part au premier toucher : {dernier}")
        verifier(tuile.locator("[aria-pressed=true]").inner_text().strip() == "Oui, c'est ça" and "Merci" in tuile.inner_text(), f"{nom} le bouton touché doit s'allumer")
        tuile.get_by_role("button", name="Je ne pense pas").click()
        page.wait_for_timeout(300)
        verifier([e for e in envois if e[0] == "POST"][-1][2]["avis"] == "doute" and tuile.locator("[aria-pressed=true]").count() == 1, f"{nom} toucher l'autre bouton change l'avis")
        # la même proposition dans la fiche garde l'avis donné
        page.locator("#grille .vignette").first.click()
        page.wait_for_timeout(300)
        verifier(page.locator("#fiche .avis-direct__doute[aria-pressed=true]").count() == 1, f"{nom} la fiche garde l'avis donné dans la liste")
        verifier(debordement(page) <= 1, f"{nom} la page déborde")
        page.goto(base + "films/index.html?preciser=confirmer")
        page.wait_for_timeout(600)
        verifier(page.locator("article.film:not([hidden]) .rapide--avis").count() == 1, f"{nom} films : la proposition est sous le film")
        verifier(not erreurs, f"{nom} erreurs JavaScript : {erreurs}")
        contexte.close()
    # Avis refusé : le bouton revient comme avant
    contexte = navigateur.new_context(viewport=TABLETTE)
    simuler_api(contexte, envois, corrections=corrections, panne=True)
    sans_approximation(contexte)
    page, _, _ = ouvrir(contexte, base + "phototheque/index.html?a-confirmer=1", attente=600)
    page.get_by_role("button", name="Oui, c'est ça").click()
    page.wait_for_timeout(300)
    verifier(page.locator("#grille [aria-pressed=true]").count() == 0 and "Pas enregistré" in page.inner_text("#grille"), "[à confirmer] panne : l'avis ne doit pas paraître donné")
    contexte.close()


def controler_sans_panneau(navigateur, base):
    """Rien ne s'ouvre non plus pour une date approximative, dans une fiche ouverte hors des albums, au fil et dans l'arbre."""
    for ecran, taille in (("téléphone", {"width": 390, "height": 844}), ("tablette", TABLETTE)):
        nom, envois = f"[sans panneau, {ecran}]", []
        contexte = navigateur.new_context(viewport=taille)
        simuler_api(contexte, envois)

        def dernier():
            return [e for e in envois if e[0] == "POST"][-1]

        # Date approximative : question dans l'album « À confirmer », dans la fiche ; un seul toucher
        page, erreurs, _ = ouvrir(contexte, base + "phototheque/index.html?a-confirmer=1", attente=700)
        approx = page.evaluate("PHOTOTHEQUE.photos.filter(p => p.date.approximative && p.date.annee).map(p => ({ id: p.id, numero: p.numero, date: p.date.libelle }))")
        tuiles = page.locator("#grille .rapide--avis")
        verifier(approx and tuiles.count() == len(approx), f"{nom} une question par date approximative : {tuiles.count()} sur {len(approx)}")
        tuiles.first.get_by_role("button", name="Je ne pense pas").click()
        page.wait_for_timeout(300)
        envoi = dernier()
        verifier(envoi[1] == "corrections/verifier" and envoi[2]["avis"] == "doute" and envoi[2]["date"] in [a["date"] for a in approx], f"{nom} avis sur la date : {envoi}")
        page.locator("#grille .vignette").first.click()
        page.wait_for_timeout(300)
        verifier(page.locator("#fiche-rapide .avis-direct__doute[aria-pressed=true]").count() == 1, f"{nom} la fiche garde l'avis sur la date")
        page.click("#fermer")
        page.wait_for_timeout(400)

        # Fiche ouverte depuis toutes les photos : ce qui manque se complète, un bouton par information
        manque = page.evaluate("(PHOTOTHEQUE.photos.find(p => !p.retiree && !p.date.annee && !(p.lieu && p.lieu.ville)) || {}).numero")
        verifier(bool(manque), f"{nom} il faut un exemple sans date ni lieu")
        page.goto(base + "phototheque/index.html?tout#" + manque)
        page.wait_for_timeout(600)
        choix = page.locator("#fiche-rapide .rapide-choix")
        verifier(choix.locator("[data-champ]").count() >= 2 and choix.locator("form").count() == 1, f"{nom} plusieurs informations, un seul champ")
        choix.locator("[data-champ=date]").click()
        choix.locator("input[type=text]").first.fill("été 1958")
        choix.locator("[data-champ=lieu]").click()
        choix.locator("input[type=text]").first.fill("Oran")
        choix.get_by_role("button", name="Envoyer").click()
        page.wait_for_timeout(300)
        verifier(dernier()[2]["propose"]["lieu"] == "Oran" and not dernier()[2]["propose"]["date"], f"{nom} seule l'information choisie part : {dernier()}")
        verifier("rapide-choix__fait" in choix.locator("[data-champ=lieu]").get_attribute("class"), f"{nom} l'information envoyée est cochée")
        choix.locator("[data-champ=date]").click()
        verifier(choix.locator("input[type=text]").first.input_value() == "été 1958", f"{nom} le texte commencé reste en changeant de bouton")
        verifier(debordement(page) <= 1, f"{nom} la fiche déborde")

        # Arbre : l'information se touche, s'écrit, s'envoie ; jamais de date demandée pour une personne vivante
        page.goto(base + "arbre/index.html")
        page.wait_for_timeout(400)
        page.click("#onglet-fiche")
        page.wait_for_timeout(300)
        zone = page.locator("#completer-personne")
        verifier(zone.locator("details, dialog").count() == 0 and zone.locator("form:visible").count() == 1, f"{nom} arbre : le champ est là, sans rien ouvrir")
        zone.locator("[data-champ=naissance-lieu]").click()
        zone.locator("input[type=text]").first.fill("Oran")
        zone.get_by_role("button", name="Envoyer").click()
        page.wait_for_timeout(300)
        envoi = dernier()[2]
        verifier(envoi["propose"] == {"champ": "Naissance", "remarque": "Lieu : Oran"} and envoi["personne"]["id"] and "photo" not in envoi, f"{nom} arbre : {envoi}")
        verifier("Envoyé" in zone.inner_text() and "Oran" in zone.inner_text(), f"{nom} arbre : tuile verte")
        zone.locator("[data-champ=autre]").click()
        verifier(zone.locator("textarea:visible").count() == 1, f"{nom} arbre : place pour écrire plus long")
        verifier(debordement(page) <= 1, f"{nom} l'arbre déborde")
        vivante = page.evaluate("(ARBRE.personnes.find(p => p.vivant === true) || {}).id")
        if vivante:
            page.goto(base + "arbre/index.html?v#" + vivante)
            page.wait_for_timeout(500)
            verifier(page.locator("#completer-personne [data-champ$=-date]").count() == 0, f"{nom} arbre : pas de date demandée pour une personne vivante")
        verifier(not erreurs, f"{nom} erreurs JavaScript : {erreurs}")
        contexte.close()


def controler_administration(navigateur, base):
    """Administration : « Accepter » et « Refuser » sous chaque proposition, le reste dans un repli."""
    nom, envois = "[administration, corrections]", []
    html = subprocess.run(["node", "--input-type=module", "-e",
        "import { page } from './functions/_lib/page-admin.js'; import { readFileSync } from 'node:fs';"
        "const t = readFileSync('functions/administration/index.js', 'utf8');"
        "const c = /const contenu = `([\\s\\S]*?)`;/.exec(t)[1].replace(/\\$\\{.*?\\}/g, ''), s = /const scripts = `([\\s\\S]*?)`;/.exec(t)[1];"
        "console.log(page('Administration', c, s));"], cwd=RACINE, capture_output=True, text=True, check=True).stdout
    for ecran, taille in (("téléphone", {"width": 390, "height": 844}), ("ordinateur", {"width": 1440, "height": 900})):
        contexte = navigateur.new_context(viewport=taille)

        def fiche(i, **plus):
            return {"id": i, "cree_le": "2026-12-26T08:00:00Z", "photo": {"numero": "P0001", "id": ""}, "actuel": {"date": ""}, "propose": {"date": "été 1958"}, "certitude": "Je crois, à vérifier",
                    "auteur": {"nom": "Alice ESSAI", "email": ""}, "statut": "proposée", "revision": 0, "avis": {"confirme": 1, "doute": 0}, "historique": [], **plus}
        corrections = [fiche(1), fiche(2, statut="à vérifier", revision=1), fiche(3, verification="date", auteur={"nom": "", "email": ""}), fiche(4, statut="confirmée", revision=1)]

        def api(route):
            r = route.request
            if r.method == "POST":
                i, corps = int(r.url.split("/corrections/")[1].split("/")[0]), r.post_data_json
                envois.append((i, corps))
                if i == 2:
                    return route.fulfill(status=409, json={"message": "La décision a changé."})
                next(c for c in corrections if c["id"] == i).update(statut=corps["statut"], revision=corps["revision"] + 1)
                return route.fulfill(json={"ok": True})
            route.fulfill(json={"corrections": corrections})
        contexte.route("**/api/**", api)
        contexte.route("**/administration/", lambda route: route.fulfill(content_type="text/html", body=html))
        page, erreurs, _ = ouvrir(contexte, base + "administration/", attente=500)
        cartes = page.locator(".fiche-admin")
        verifier(cartes.count() == 3 and page.locator(".decision-directe").count() == 3, f"{nom} deux boutons par proposition à examiner")
        verifier("soumise à la famille" in cartes.nth(2).inner_text() and "Date approximative" in cartes.nth(2).inner_text(), f"{nom} date soumise à la famille : dite comme telle")
        verifier(debordement(page) <= 1, f"{nom} {ecran} : la page déborde")
        cartes.nth(1).get_by_role("button", name="Refuser").click()
        page.wait_for_timeout(300)
        verifier("La décision a changé" in cartes.nth(1).inner_text() and cartes.nth(1).get_by_role("button", name="Accepter").is_enabled(), f"{nom} refus du serveur montré, boutons rendus")
        cartes.nth(0).get_by_role("button", name="Accepter").click()
        page.wait_for_timeout(200)
        verifier("Acceptée" in cartes.nth(0).inner_text() and envois[-1] == (1, {"statut": "confirmée", "revision": 0, "note": ""}), f"{nom} accepté en un toucher : {envois[-1]}")
        page.wait_for_timeout(1000)
        verifier(cartes.count() == 2, f"{nom} la proposition acceptée quitte « À examiner »")
        page.select_option("#etat-admin", "confirmée")
        verifier(page.locator(".decision-directe").count() == 0 and "Changer la décision" in cartes.first.inner_text(), f"{nom} une décision prise se change dans le repli")
        verifier(not erreurs, f"{nom} erreurs JavaScript : {erreurs}")
        contexte.close()


def controler_questions(navigateur, base):
    """Questions à la famille : validées dans l'administration, puis posées sur leur page et dans « Au fil »."""
    modele = (RACINE / "functions/administration/questions.js").read_text(encoding="utf-8")
    contenu = re.sub(r"\$\{.*?\}", "", re.search(r"const contenu = `(.*?)`;", modele, re.S).group(1))
    scripts = re.search(r"const scripts = `(.*?)`;", modele, re.S).group(1)
    html = f"""<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Questions</title>
<link rel="stylesheet" href="/assets/css/site.css"><link rel="stylesheet" href="/assets/css/administration.css"></head><body data-racine="/" data-page="administration">
<header class="bandeau"><a class="bandeau__nom" href="/">Mémoires familiales</a><nav data-nav></nav></header><main class="page page-administration">{contenu}</main>{scripts}</body></html>"""
    page, _, _ = ouvrir(navigateur, base + "phototheque/index.html", attente=300)
    numero = page.evaluate("PHOTOTHEQUE.photos.find(p => !p.retiree && p.numero).numero")
    page.close()
    for ecran, taille in (("téléphone", {"width": 390, "height": 844}), ("tablette", TABLETTE)):
        nom, envois = f"[questions, {ecran}]", []
        contexte = navigateur.new_context(viewport=taille)
        questions = [
            {"id": 1, "texte": "Où est née Rose Ferrer ?", "precision": "Deux sources ne sont pas d'accord.", "sujet": None, "choix": ["À Oran", "À Alger"], "libre": True},
            {"id": 2, "texte": "Qui a pris cette photo ?", "precision": "", "sujet": {"type": "photo", "id": numero}, "choix": [], "libre": True}]
        for q in questions:
            q.update(statut="à valider", reponses=[], ma_reponse=None)
        panne = {"oui": False}

        def api(route):
            r = route.request
            if "/api/questions" not in r.url:
                return route.fulfill(json={"base": True, "email": "essai@example.org", "nom": "Alice ESSAI", "corrections": [], "favoris": [], "attente": ""})
            if r.method == "POST":
                chemin, corps = r.url.split("/api/questions")[1].strip("/"), r.post_data_json
                envois.append((chemin, corps))
                if panne["oui"]:
                    return route.fulfill(status=503, json={"message": "Base indisponible."})
                if not chemin:
                    questions.append({**corps, "id": 3, "statut": "à valider", "reponses": [], "ma_reponse": None})
                elif chemin.endswith("/reponse"):
                    q = next(x for x in questions if x["id"] == int(chemin.split("/")[0]))
                    q["ma_reponse"] = {"choix": corps.get("choix", ""), "texte": corps.get("texte", ""), "inconnu": corps.get("inconnu", False)}
                    q["reponses"] = [{**q["ma_reponse"], "nom": "Alice ESSAI"}]
                else:
                    next(x for x in questions if x["id"] == int(chemin)).update(corps)
                return route.fulfill(json={"ok": True})
            admin = "administration=1" in r.url
            route.fulfill(json={"questions": [q for q in questions if admin or q["statut"] == "publiée"]})
        contexte.route("**/api/**", api)
        contexte.route("**/administration/questions", lambda route: route.fulfill(content_type="text/html", body=html))

        # Rien de validé : rien n'est posé
        page, erreurs, _ = ouvrir(contexte, base + "questions/index.html", attente=400)
        verifier("Aucune question" in page.inner_text("#questions-etat") and page.locator(".question").count() == 0, f"{nom} rien avant la validation")

        # Administration : publier en un toucher, modifier, écrire une question
        page.goto(base + "administration/questions")
        page.wait_for_timeout(400)
        cartes = page.locator("#liste-questions .fiche-admin")
        verifier(cartes.count() == 2 and cartes.first.get_by_role("button", name="Poser à la famille").count() == 1, f"{nom} questions à valider")
        verifier(debordement(page) <= 1, f"{nom} l'administration déborde")
        cartes.nth(1).get_by_text("Modifier", exact=True).click()
        cartes.nth(1).locator("textarea").first.fill("Qui tenait l'appareil ?")
        cartes.nth(1).get_by_role("button", name="Enregistrer").click()
        page.wait_for_timeout(300)
        verifier(envois[-1][0] == "2" and envois[-1][1]["texte"] == "Qui tenait l'appareil ?" and "Qui tenait" in cartes.nth(1).inner_text(), f"{nom} question modifiée : {envois[-1]}")
        for _ in range(2):
            cartes.first.get_by_role("button", name="Poser à la famille").click()
            page.wait_for_timeout(1100)
        verifier([q["statut"] for q in questions] == ["publiée"] * 2 and cartes.count() == 0, f"{nom} publiées en un toucher : {[q["statut"] for q in questions]}, {envois[-2:]}, {page.inner_text("#message-questions")}")
        page.locator("#nouvelle-question textarea").first.fill("Quel était son métier ?")
        page.locator("#nouvelle-question textarea").nth(2).fill("Boulanger\nMaçon")
        page.locator("#nouvelle-question button[type=submit]").click()
        page.wait_for_timeout(300)
        verifier(envois[-1][1]["choix"] == ["Boulanger", "Maçon"] and cartes.count() == 1, f"{nom} question écrite, à valider : {envois[-1]}")

        # Au fil : la question est dans une carte, la réponse part au premier toucher
        page.goto(base + "au-fil/index.html")
        page.wait_for_timeout(700)
        carte = page.locator(".fil-carte--question")
        verifier(carte.count() >= 1 and "métier" not in page.inner_text("#fil"), f"{nom} au fil : une question validée")
        panne["oui"] = True
        carte.first.get_by_role("button", name="À Oran").click()
        page.wait_for_timeout(200)
        verifier("Pas envoyé" in carte.first.inner_text() and carte.first.locator(".rapide--envoye").count() == 0, f"{nom} panne : rien n'est annoncé comme fait")
        panne["oui"] = False
        carte.first.get_by_role("button", name="À Oran").click()
        page.wait_for_timeout(200)
        verifier(envois[-1] == ("1/reponse", {"choix": "À Oran"}) and "Merci" in carte.first.inner_text() and "À Oran" in carte.first.inner_text(), f"{nom} réponse en un toucher : {envois[-1]}")
        verifier(debordement(page) <= 1, f"{nom} le fil déborde")

        # La page : ce qui attend d'abord, puis ses réponses
        page.goto(base + "questions/index.html")
        page.wait_for_timeout(400)
        verifier(page.locator("#questions-attente .question").count() == 1 and page.locator("#questions-faites .question").count() == 1, f"{nom} questions en attente, puis réponses données")
        attente = page.locator("#questions-attente .question")
        attente.get_by_role("button", name="Envoyer").click()
        verifier("Écrivez une réponse" in attente.inner_text(), f"{nom} rien ne part vide")
        attente.locator("textarea").fill("Mon père")
        attente.get_by_role("button", name="Envoyer").click()
        page.wait_for_timeout(200)
        verifier(envois[-1] == ("2/reponse", {"texte": "Mon père"}) and "répondu à tout" in page.inner_text("#questions-etat"), f"{nom} réponse écrite : {envois[-1]}")
        verifier(page.locator("dialog[open]").count() == 0 and debordement(page) <= 1, f"{nom} rien ne s'ouvre, rien ne déborde")
        page.goto(base + "administration/questions")
        page.wait_for_timeout(400)
        page.locator("#indicateurs-questions button", has_text="En ligne").click()
        verifier("Alice ESSAI" in page.inner_text("#liste-questions") and "Mon père" in page.inner_text("#liste-questions"), f"{nom} l'administrateur lit qui a répondu quoi")
        verifier(not erreurs, f"{nom} erreurs JavaScript : {erreurs}")
        contexte.close()


def espace_avec_exemples(dossier, espace, site):
    """L'espace famille avec les exemples fictifs à la place des données : transcriptions sorties comme en ligne."""
    sortie = dossier / "espace-exemples"
    shutil.copytree(espace, sortie)
    shutil.copytree(site / "data", sortie / "data")
    shutil.copytree(site / "data" / "demo", sortie / "prive", ignore=shutil.ignore_patterns("*.json", "images"), dirs_exist_ok=True)
    subprocess.run([sys.executable, str(RACINE / "outils/catalogue_voix.py"), "--separer-transcriptions", "--prive", str(sortie / "prive")],
                   check=True, capture_output=True, text=True)
    for f in (sortie / "prive").glob("*.js"):   # comme en ligne : les contributions n'existent pas en mode « demo »
        f.write_text(f.read_text(encoding="utf-8").replace('"mode":"demo"', '"mode":"prive"'), encoding="utf-8")
    (sortie / "prive/recettes.js").write_text("window.RECETTES = " + json.dumps(RECETTES_ESSAI) + ";", encoding="utf-8")
    return sortie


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
        controler_films(navigateur, site.as_uri() + "/")
        controler_lecture_auto(navigateur, site.as_uri() + "/")
        controler_envoi_films(navigateur)
        controler_tele(navigateur)
        print("Lecture du livre…")
        controler_lecture(navigateur, site.as_uri() + "/")
        controler_mise_en_page_lecture(navigateur, site.as_uri() + "/")
        controler_compostelle(navigateur, site.as_uri() + "/")
        controler_taille_texte(navigateur, site.as_uri() + "/", "exemples")
        print("Navigation, accueil, lecteur audio…")
        controler_navigation(navigateur, site.as_uri() + "/", "exemples")
        controler_accueil(navigateur, site.as_uri() + "/", "exemples")
        controler_lecteur_audio(navigateur, site.as_uri() + "/")
        controler_albums(navigateur, site.as_uri() + "/")
        controler_livre_raconte(navigateur, site.as_uri() + "/", site)
        controler_liens_voix_livre(navigateur, site.as_uri() + "/")
        controler_films_albums(navigateur, site.as_uri() + "/")
        controler_filtres_boutons(navigateur, site.as_uri() + "/")
        with serveur(espace) as base:
            print("Espace famille sans données…")
            controler_pages(navigateur, base, "espace")
            print("Taille du texte (A− / A+)…")
            controler_taille_texte(navigateur, base, "espace")
            controler_navigation(navigateur, base, "espace")
            controler_accueil(navigateur, base, "espace")
        with serveur(espace_avec_exemples(tmp, espace, site)) as base:
            print("Application de l'écran d'accueil…")
            controler_application(navigateur, espace, site, base)
            print("Appareils anciens…")
            controler_anciens(navigateur, base)
            print("Nouveautés de la V2, API simulée…")
            controler_v2(navigateur, base)
            print("Zoom à deux doigts sur les photos seulement…")
            controler_zoom(navigateur, base)
            print("Date, lieu et personne sous chaque photo…")
            controler_saisie_directe(navigateur, base)
            controler_a_confirmer(navigateur, base)
            controler_sans_panneau(navigateur, base)
            controler_administration(navigateur, base)
            controler_questions(navigateur, base)
            print("Retour et repères…")
            for ecran in ("telephone", "tablette", "ordinateur"):
                controler_retour(navigateur, base, ecran)
            print("Personnes, année des photos, voix continue…")
            controler_personnes(navigateur, base)
            controler_annee(navigateur, base)
            controler_ecoute(navigateur, base, tmp)
            print("Application télé et connexion d'une télé…")
            controler_televiseurs(navigateur, base, site)
        with serveur(site) as base:
            print("Site public…")
            controler_pages(navigateur, base, "public")
            page, erreurs, _ = ouvrir(navigateur.new_context(), base + "index.html")
            verifier(page.locator("[data-lien-inscription]").first.is_visible(), "site public : bouton « Demander un accès » absent")
            controler_navigation(navigateur, base, "public")
            controler_accueil(navigateur, base, "public")
        navigateur.close()
    print(f"{nb_controles} contrôles dans le navigateur, {len(echecs)} échec(s).")
    return 1 if echecs else 0


if __name__ == "__main__":
    sys.exit(main())
