#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Assemble l'espace famille : le site + les données de la famille (dossier prive/),
dans le clone du dépôt PRIVÉ que Cloudflare Pages publie derrière Cloudflare Access.

  python3 outils/preparer_espace_famille.py --sortie ../espace-famille
  python3 outils/preparer_espace_famille.py --sortie ../espace-famille --sans-donnees
  python3 outils/preparer_espace_famille.py --sortie ../espace-famille --code-seulement

--sans-donnees ne copie que le code : c'est le premier envoi, pour vérifier que la
protection Cloudflare Access est bien en place avant d'y mettre quoi que ce soit de la famille.

--code-seulement met à jour le code d'un clone existant de l'espace famille sans rien toucher
à ses données (prive/, icône iOS) : c'est ce que fait l'automatisation GitHub du dépôt privé
(.github/workflows/code-public.yml, copie de référence : outils/espace-famille-code-public.yml).
Le script vérifie à la fin que prive/ n'a pas changé.

--rubriques choisit les données privées publiées (par défaut celles de prive/espace-famille.json,
sinon « voix ») : voix, photos, arbre, archives, films. Le livre est inclus dès qu’il est disponible.
Les autres rubriques non choisies reçoivent
un jeu vide, pour que les exemples fictifs n'apparaissent pas dans l'espace famille.

Le dossier de sortie est remis à l'image du site (les fichiers qui n'en font plus partie sont
supprimés, sauf .git). Ensuite, dans ce dossier : git add -A ; git commit ; git push.

Ce que le script copie :
  - les fichiers du site suivis par Git (pages, styles, scripts), sans les outils,
    la documentation ni les jeux d'exemple ;
  - de prive/ : le fichier de données de chaque rubrique choisie, prive/audio/ avec la voix et
    prive/images/ avec la photothèque. Le catalogue de la voix (prive/voix/), les rapports,
    l'historique et les réglages d'import restent sur l'ordinateur.
  - l’icône iOS, si disponible, est placée à la racine du site privé pour Safari.
Les fichiers propres au dépôt privé (LISEZ-MOI.md, 404.html, .github/) sont conservés ;
_headers (en-têtes, dont la mise en cache) et _routes.json sont réécrits à chaque fois.
Il déclare enfin le mode « espace famille » en tête de assets/js/site.js, et chaque page comme application
de l'écran d'accueil (balises et manifest.webmanifest).
"""
import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

from catalogue_voix import separer_provenance, separer_transcriptions, texte_transcriptions

RACINE = Path(__file__).resolve().parent.parent
DEPOT_PUBLIC = "memoires-familiales.github.io"
# tests/ et .github/ (contrôles automatiques du dépôt public) ne vont jamais dans l'espace famille :
# l'automatisation du dépôt privé refuse toute modification de son propre dossier .github/.
# tv/ (installation de l'application télé) ne sert que sur le site public, sans connexion.
EXCLUS_SITE = ("tv/", "outils/", "docs/", "tests/", ".github/", "README.md", "AGENTS.md", ".gitignore", ".nojekyll", "data/")
CONSERVES = ("_headers", ".gitignore", "LISEZ-MOI.md", "404.html", "_routes.json")
# Jamais touchés par la remise à l'image : l'historique Git et l'automatisation du dépôt privé.
PROTEGES = (".git", ".github")
# livre-extraits.js : passages choisis du livre pour la page « Au fil » (outils/extraits_livre.py), facultatif
# livre-texte.js : texte intégral pour la lecture (livre/lire.html, outils/texte_livre.py), facultatif
FICHIERS_LIVRE = ("livre.js", "livre.json", "livre-extraits.js", "livre-texte.js")
EXTRAITS_LIVRE = "prive/livre-extraits.js"
TEXTE_LIVRE = "prive/livre-texte.js"
COMPLEMENTS_RECHERCHE = "prive/recherche-complements.js"
PDF_LIVRE = "prive/livre.pdf"
ICONE_IOS = "apple-touch-icon.png"
# La même icône en plus grand, pour Android. Propres au dépôt privé, comme elle (photo de famille).
ICONES_ANDROID = {"icone-application-192.png": "192x192", "icone-application-512.png": "512x512"}
CATALOGUE_RECETTES = "prive/recettes.js"
MEDIAS_RECETTES = "prive/recettes"
LIVRE_COMPOSTELLE = ("compostelle.js", "compostelle-texte.js")   # second livre ; ses photos sont dans prive/compostelle/
IDENTITES = "prive/identites.js"
ILLUSTRATIONS = "prive/illustrations.js"   # photo choisie pour un enregistrement ou une partie du livre (accueil)
CADRAGES = "prive/cadrages.js"   # points de centrage des miniatures (outils/cadrer_photos.py)
RETRAITS_VOIX = "prive/retraits-voix.json"
INDEX_VOIX = "prive/voix.js"
# « D'où vient cet extrait » : jamais dans prive/voix.js, remis au seul administrateur
# (functions/_middleware.js, route ajoutée à _routes.json).
PROVENANCE_VOIX = "prive/voix-provenance.js"
TRANSCRIPTIONS_VOIX = "prive/voix-transcriptions.js"   # même protection (V2, 23/12/2026)
# rubrique : (fichier de prive/, dossier de médias, jeu vide quand la rubrique n'est pas publiée)
RUBRIQUES = {
    "voix": ("voix.js", "audio", 'window.VOIX = {"modele":2,"mode":"prive","extraits":[],"exclusions":[]};'),
    "photos": ("photos.js", "images", 'window.PHOTOTHEQUE = {"modele":1,"mode":"prive","photos":[],"titre":"Photothèque familiale"};'),
    "arbre": ("arbre.js", None, 'window.ARBRE = {"modele":1,"mode":"prive","personnes":[],"racine":null};'),
    "archives": ("archives.js", None, 'window.ARCHIVES = {"modele":1,"mode":"prive","documents":[],"types":{}};'),
    "films": ("films.js", None, 'window.FILMS = {"modele":1,"mode":"prive","films":[]};'),
}
LIMITE_FICHIERS = 20000          # Cloudflare Pages, offre gratuite
LIMITE_TAILLE = 25 * 1024 * 1024  # 25 Mio par fichier

# Mise en cache (navigateur seulement : « private ») :
#  - pages, code et données : gardés mais revérifiés à chaque visite (no-cache → réponse 304
#    si rien n'a changé ; une session Access expirée renvoie donc à la connexion) ;
#  - photos, miniatures, enregistrements et images des recettes : gardés 7 jours.
# Les réponses de l'API et de l'administration (Pages Functions) fixent leurs propres en-têtes (no-store).
ENTETES = """/*
  X-Robots-Tag: noindex, nofollow
  Referrer-Policy: same-origin
  X-Content-Type-Options: nosniff
  Cache-Control: private, no-cache

/prive/images/*
  ! Cache-Control
  Cache-Control: private, max-age=604800

/prive/audio/*
  ! Cache-Control
  Cache-Control: private, max-age=604800

/prive/recettes/*
  ! Cache-Control
  Cache-Control: private, max-age=604800

/prive/compostelle/*
  ! Cache-Control
  Cache-Control: private, max-age=604800

/prive/films/*
  ! Cache-Control
  Cache-Control: private, max-age=604800
"""

# Application sur l'écran d'accueil (iPhone, iPad, Android), dans l'espace famille seulement : sur le site public,
# elle enfermerait la personne devant une page de présentation.
#  - Avant iOS et iPadOS 26, un site s'ouvre sans la barre de Safari seulement s'il le demande : par la balise
#    apple-mobile-web-app-capable (toutes les versions) ou par le manifeste (depuis 11.3).
#  - crossorigin="use-credentials" : sans lui, le manifeste est demandé sans le cookie de connexion et Cloudflare
#    Access le renvoie vers sa page de connexion.
#  - Pas de clé « orientation » : portrait et paysage.
#  - Service worker : le navigateur de Samsung en exige un pour installer le site, sinon l'icône n'est qu'un raccourci qui
#    garde la barre d'adresse. Il ne garde et n'intercepte rien. site.js ne l'enregistre que sur Android.
MANIFESTE = "manifest.webmanifest"
CONTENU_MANIFESTE = {
    "id": "/", "start_url": "/", "scope": "/", "display": "standalone",
    "name": "Mémoires de Mamili", "short_name": "Mamili", "lang": "fr", "dir": "ltr",
    "background_color": "#101311", "theme_color": "#101311",
    "icons": [{"src": "/" + ICONE_IOS, "sizes": "180x180", "type": "image/png"}],
}
SERVICE_WORKER = "service-worker.js"
CONTENU_SERVICE_WORKER = """/* Demandé par le navigateur de Samsung pour ouvrir le site comme une application, sans barre d'adresse.
   Ne garde rien sur l'appareil et laisse passer toutes les demandes : la connexion se fait comme d'habitude. */
self.addEventListener("fetch", function () {});
"""
BALISE_ECRAN = '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
BALISE_TITRE = '<meta name="apple-mobile-web-app-title" content="Mamili">\n'
BALISES_APPLICATION = (
    '<meta name="apple-mobile-web-app-capable" content="yes">\n'
    '<meta name="mobile-web-app-capable" content="yes">\n'
    f'<link rel="apple-touch-icon" href="/{ICONE_IOS}">\n'
    f'<link rel="manifest" href="/{MANIFESTE}" crossorigin="use-credentials">\n')
GABARIT_ADMINISTRATION = "functions/_lib/page-admin.js"

LISEZ_MOI = """# Espace famille — Mémoires de Mamili

Dépôt PRIVÉ, généré par `outils/preparer_espace_famille.py` depuis le dépôt du site public.
Ne pas modifier à la main : refaire la copie depuis le site, puis `git add -A`, `git commit`, `git push`.

Publié par Cloudflare Pages et protégé par Cloudflare Access : seules les adresses e-mail
inscrites dans la règle d'accès peuvent l'ouvrir, avec un code reçu par e-mail.
Ne jamais rendre ce dépôt public.
"""


def fichiers_du_site():
    try:
        sortie = subprocess.run(["git", "-C", str(RACINE), "ls-files"], capture_output=True, text=True, check=True).stdout
        noms = [n for n in sortie.splitlines() if n]
    except (subprocess.CalledProcessError, FileNotFoundError):
        sys.exit("Impossible de lister les fichiers du site : lancer le script depuis le dépôt Git du site.")
    return [n for n in noms if not n.startswith(EXCLUS_SITE) and not n.startswith("prive/")]


def protege(rel, code_seulement):
    """Fichier que la remise à l'image ne supprime jamais."""
    if rel.split("/")[0] in PROTEGES:
        return True
    return code_seulement and (rel == "prive" or rel.startswith("prive/") or rel in (ICONE_IOS, *ICONES_ANDROID))


def etat_prive(sortie):
    """Taille et date de chaque fichier de prive/ (contrôle du mode --code-seulement)."""
    dossier = sortie / "prive"
    if not dossier.is_dir():
        return {}
    etat = {}
    for f in dossier.rglob("*"):
        if f.is_file():
            s = f.stat()
            etat[f.relative_to(sortie).as_posix()] = (s.st_size, s.st_mtime_ns)
    return etat


def verifier_sortie(sortie):
    sortie = sortie.resolve()
    if sortie == RACINE or RACINE in sortie.parents:
        sys.exit("Le dossier de sortie ne doit pas être à l'intérieur du site public.")
    if (sortie / ".git").exists():
        r = subprocess.run(["git", "-C", str(sortie), "remote", "-v"], capture_output=True, text=True)
        if DEPOT_PUBLIC in r.stdout:
            sys.exit("Le dossier de sortie pointe vers le dépôt PUBLIC du site : copie refusée.")
    return sortie


def filtrer_voix(contenu, retraits):
    """Filtre la copie destinée au site sans modifier le catalogue source."""
    entete, marque, texte = contenu.partition("window.VOIX = ")
    texte = texte.strip()
    if not marque or not texte.endswith(";"):
        raise ValueError("Format inattendu pour prive/voix.js.")
    donnees = json.loads(texte[:-1])
    extraits = donnees["extraits"]

    def nom_audio(extrait):
        return Path(extrait.get("audio") or extrait.get("fichier") or "").name

    fichiers = set(retraits.values())
    fichiers.update(nom_audio(e) for e in extraits if e["id"] in retraits and nom_audio(e))
    donnees["extraits"] = [
        e for e in extraits if e["id"] not in retraits and nom_audio(e) not in fichiers
    ]
    donnees["exclusions"] = [
        extrait for extrait in donnees.get("exclusions", []) if extrait["id"] not in retraits
    ]
    return entete + marque + json.dumps(donnees, ensure_ascii=False, separators=(",", ":")) + ";", fichiers


def appliquer_retraits_voix(prive, sortie, a_copier, a_ecrire):
    source = sortie / RETRAITS_VOIX
    if not source.is_file():
        source = prive / Path(RETRAITS_VOIX).name
    if not source.is_file():
        return
    a_copier[RETRAITS_VOIX] = source
    if INDEX_VOIX not in a_copier:
        return
    retraits = json.loads(source.read_text(encoding="utf-8"))
    contenu = a_copier[INDEX_VOIX].read_text(encoding="utf-8")
    a_ecrire[INDEX_VOIX], fichiers = filtrer_voix(contenu, retraits)
    del a_copier[INDEX_VOIX]
    for fichier in list(a_copier):
        if fichier.startswith("prive/audio/") and Path(fichier).name in fichiers:
            del a_copier[fichier]


def lire_variable_js(contenu, variable):
    entete, marque, texte = contenu.partition("window." + variable + " = ")
    texte = texte.strip()
    if not marque or not texte.endswith(";"):
        raise ValueError(f"Format inattendu : window.{variable} introuvable.")
    return entete, json.loads(texte[:-1])


def separer_provenance_voix(prive, sortie, a_copier, a_ecrire):
    """Retire la provenance des extraits de prive/voix.js et l'écrit dans prive/voix-provenance.js."""
    if INDEX_VOIX in a_ecrire:
        contenu = a_ecrire[INDEX_VOIX]
    elif INDEX_VOIX in a_copier:
        contenu = a_copier.pop(INDEX_VOIX).read_text(encoding="utf-8")
    else:
        return
    entete, donnees = lire_variable_js(contenu, "VOIX")
    public, provenance = separer_provenance(donnees)
    # Provenance déjà séparée par catalogue_voix.py (ordinateur), sinon celle déjà en ligne.
    for source in (prive / Path(PROVENANCE_VOIX).name, sortie / PROVENANCE_VOIX):
        if source.is_file():
            provenance = {**lire_variable_js(source.read_text(encoding="utf-8"), "VOIX_PROVENANCE")[1], **provenance}
            break
    gardes = {e["id"] for e in public["extraits"]}
    provenance = {k: v for k, v in provenance.items() if k in gardes}
    a_copier.pop(PROVENANCE_VOIX, None)
    a_ecrire[INDEX_VOIX] = entete + "window.VOIX = " + json.dumps(public, ensure_ascii=False, separators=(",", ":")) + ";"
    a_ecrire[PROVENANCE_VOIX] = ("/* Provenance des extraits de la voix (« D'où vient cet extrait ») : "
                                 "réservée à l'administrateur. */\nwindow.VOIX_PROVENANCE = "
                                 + json.dumps(provenance, ensure_ascii=False, separators=(",", ":")) + ";")


def separer_transcriptions_voix(prive, sortie, a_copier, a_ecrire):
    """Sort les transcriptions de prive/voix.js vers prive/voix-transcriptions.js (administrateur)."""
    if INDEX_VOIX not in a_ecrire:
        return
    entete, donnees = lire_variable_js(a_ecrire[INDEX_VOIX], "VOIX")
    public, transcriptions = separer_transcriptions(donnees)
    for source in (prive / Path(TRANSCRIPTIONS_VOIX).name, sortie / TRANSCRIPTIONS_VOIX):
        if source.is_file():
            transcriptions = {**lire_variable_js(source.read_text(encoding="utf-8"), "VOIX_TRANSCRIPTIONS")[1], **transcriptions}
            break
    gardes = {e["id"] for e in public["extraits"]}
    a_copier.pop(TRANSCRIPTIONS_VOIX, None)
    a_ecrire[INDEX_VOIX] = entete + "window.VOIX = " + json.dumps(public, ensure_ascii=False, separators=(",", ":")) + ";"
    a_ecrire[TRANSCRIPTIONS_VOIX] = texte_transcriptions({k: v for k, v in transcriptions.items() if k in gardes}).rstrip()


def declarer_application(sortie, noms):
    """Chaque page se déclare application : on peut l'ajouter à l'écran d'accueil depuis n'importe laquelle."""
    for nom in noms:
        if not nom.endswith(".html") and nom != GABARIT_ADMINISTRATION:
            continue
        page = (sortie / nom).read_text(encoding="utf-8")
        if page.count(BALISE_ECRAN) != 1:
            sys.exit(f"{nom} : balise « viewport » habituelle introuvable, la page ne serait pas déclarée comme application.")
        titre = "" if BALISE_TITRE in page else BALISE_TITRE
        (sortie / nom).write_text(page.replace(BALISE_ECRAN, BALISE_ECRAN + titre + BALISES_APPLICATION), encoding="utf-8")
    grandes = [{"src": "/" + nom, "sizes": taille, "type": "image/png"} for nom, taille in ICONES_ANDROID.items() if (sortie / nom).is_file()]
    manifeste = {**CONTENU_MANIFESTE, "icons": CONTENU_MANIFESTE["icons"] + grandes}
    (sortie / MANIFESTE).write_text(json.dumps(manifeste, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (sortie / SERVICE_WORKER).write_text(CONTENU_SERVICE_WORKER, encoding="utf-8")


def ecrire_site(sortie, a_copier, vides, code_seulement):
    """Remet le dossier de sortie à l'image du site, puis écrit les fichiers propres à l'espace famille.
    Renvoie la liste des fichiers trop gros pour Cloudflare Pages."""
    # Remise à l'image : on retire ce qui n'est plus dans le site (sauf .git, .github et,
    # en mode --code-seulement, les données).
    for f in sorted(sortie.rglob("*"), reverse=True):
        rel = f.relative_to(sortie).as_posix()
        if protege(rel, code_seulement):
            continue
        if f.is_file() and rel not in a_copier and rel not in vides and rel not in CONSERVES:
            f.unlink()
        elif f.is_dir() and not any(f.iterdir()):
            f.rmdir()

    trop_gros = []
    for rel, src in a_copier.items():
        dest = sortie / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        if src.resolve() != dest.resolve():
            shutil.copy2(src, dest)
        if src.stat().st_size > LIMITE_TAILLE:
            trop_gros.append(rel)

    for rel, contenu in vides.items():
        (sortie / rel).parent.mkdir(parents=True, exist_ok=True)
        (sortie / rel).write_text(contenu + "\n", encoding="utf-8")
    site_js = sortie / "assets/js/site.js"
    site_js.write_text("window.ESPACE_FAMILLE = true;\n" + site_js.read_text(encoding="utf-8"), encoding="utf-8")
    declarer_application(sortie, a_copier)
    # Les en-têtes suivent toujours ce script (mise en cache comprise).
    (sortie / "_headers").write_text(ENTETES, encoding="utf-8")
    for nom, contenu in ((".gitignore", ".DS_Store\n"), ("LISEZ-MOI.md", LISEZ_MOI)):
        if not (sortie / nom).exists():
            (sortie / nom).write_text(contenu, encoding="utf-8")
    # Seules l’API, l’administration, la provenance et les transcriptions de la voix, et les films rangés dans R2
    # (/prive/videos/*, et /tele/* pour la lecture sur la télévision) passent par Pages Functions.
    if any(r.startswith("functions/") for r in a_copier):
        (sortie / "_routes.json").write_text(json.dumps({
            "version": 1, "include": ["/api/*", "/administration", "/administration/*", "/" + PROVENANCE_VOIX, "/" + TRANSCRIPTIONS_VOIX,
                        "/prive/videos/*", "/tele/*"],
            "exclude": []
        }, separators=(",", ":")) + "\n", encoding="utf-8")
    return trop_gros


def code_seulement(args):
    """Met à jour le code d'un clone existant de l'espace famille, sans toucher à ses données."""
    if args.sans_donnees or args.rubriques or args.vider:
        sys.exit("--code-seulement ne se combine pas avec --sans-donnees, --rubriques ou --vider.")
    sortie = verifier_sortie(args.sortie)
    if not (sortie / ".git").exists() or not (sortie / "assets/js/site.js").is_file():
        sys.exit("--code-seulement met à jour un clone existant de l'espace famille : dossier inattendu.")
    a_copier = {n: RACINE / n for n in fichiers_du_site()}
    if any(r.startswith("prive/") for r in a_copier):
        sys.exit("Des fichiers prive/ figurent dans le dépôt public : copie refusée.")
    avant = etat_prive(sortie)
    trop_gros = ecrire_site(sortie, a_copier, {}, code_seulement=True)
    if etat_prive(sortie) != avant:
        sys.exit("ERREUR : les données de prive/ ont changé pendant la mise à jour du code. Ne rien publier.")
    print(f"Code de l'espace famille mis à jour dans {sortie} : {len(a_copier)} fichiers du site ; "
          f"{len(avant)} fichiers de données présents, inchangés.")
    if trop_gros:
        sys.exit("Fichiers de plus de 25 Mio, refusés par Cloudflare Pages : " + ", ".join(trop_gros))


def main():
    p = argparse.ArgumentParser(description="Assemble l'espace famille (site + données privées).")
    p.add_argument("--sortie", type=Path, required=True, help="clone du dépôt privé de l'espace famille")
    p.add_argument("--prive", type=Path, default=RACINE / "prive", help="dossier des données de la famille")
    p.add_argument("--sans-donnees", action="store_true", help="ne copier que le code (premier envoi)")
    p.add_argument("--rubriques", help="rubriques privées à publier, séparées par des virgules (voix,photos,arbre…)")
    p.add_argument("--vider", action="store_true",
                   help="autoriser le remplacement de données déjà en ligne par un jeu vide")
    p.add_argument("--code-seulement", action="store_true",
                   help="mettre à jour le seul code d'un clone existant, sans toucher aux données")
    args = p.parse_args()
    if args.code_seulement:
        return code_seulement(args)
    reglages = args.prive / "espace-famille.json"
    if args.rubriques:
        choisies = [r.strip() for r in args.rubriques.split(",") if r.strip()]
    elif reglages.exists():
        choisies = json.loads(reglages.read_text(encoding="utf-8")).get("rubriques", ["voix"])
    else:
        choisies = ["voix"]
    inconnues = [r for r in choisies if r not in RUBRIQUES and r != "livre"]
    if inconnues:
        sys.exit("Rubriques inconnues : " + ", ".join(inconnues) + " (possibles : " + ", ".join(RUBRIQUES) + ")")

    sortie = verifier_sortie(args.sortie)
    sortie.mkdir(parents=True, exist_ok=True)

    a_copier = {n: RACINE / n for n in fichiers_du_site()}
    vides = {}
    if args.sans_donnees:
        if any((sortie / nom).is_file() for nom in (ICONE_IOS, *ICONES_ANDROID)):
            sys.exit("Le dossier de sortie contient déjà l’icône privée. Utilisez un dossier vide pour --sans-donnees.")
    else:
        for icone in (ICONE_IOS, *ICONES_ANDROID):
            for source_icone in (args.prive / icone, sortie / icone):
                if source_icone.is_file():
                    a_copier[icone] = source_icone
                    break

    # Les appellations confirmées complètent l’arbre dans la recherche et les fiches ; les cadrages centrent
    # les miniatures sur les visages, les illustrations donnent leur photo aux enregistrements. La version déjà en ligne est gardée si cet ordinateur n’en a pas.
    if args.sans_donnees:
        if (sortie / IDENTITES).is_file():
            sys.exit("Le dossier de sortie contient déjà des identités privées. Utilisez un dossier vide pour --sans-donnees.")
    else:
        for annexe in (IDENTITES, CADRAGES, ILLUSTRATIONS):
            for dossier in (args.prive, sortie / "prive"):
                source = dossier / Path(annexe).name
                if source.is_file():
                    a_copier[annexe] = source
                    break

    # Le carnet est indépendant de la sélection des rubriques importées.
    if args.sans_donnees:
        if (sortie / CATALOGUE_RECETTES).is_file():
            sys.exit("Le dossier de sortie contient déjà le carnet privé. Utilisez un dossier vide pour --sans-donnees.")
    else:
        for dossier in (args.prive, sortie / "prive"):
            index_recettes = dossier / "recettes.js"
            if not index_recettes.is_file():
                continue
            a_copier[CATALOGUE_RECETTES] = index_recettes
            for fichier in (dossier / "recettes").glob("*"):
                if fichier.is_file() and fichier.suffix in (".jpg", ".webp"):
                    a_copier[f"{MEDIAS_RECETTES}/{fichier.name}"] = fichier
            break

    # Le livre de Compostelle : la version de cet ordinateur, sinon celle déjà en ligne.
    if args.sans_donnees:
        if (sortie / "prive" / LIVRE_COMPOSTELLE[0]).is_file():
            sys.exit("Le dossier de sortie contient déjà le livre de Compostelle. Utilisez un dossier vide pour --sans-donnees.")
    else:
        for dossier in (args.prive, sortie / "prive"):
            if not all((dossier / f).is_file() for f in LIVRE_COMPOSTELLE):
                continue
            for fichier in [dossier / f for f in LIVRE_COMPOSTELLE] + sorted((dossier / "compostelle").glob("*.jpg")):
                a_copier["prive/" + fichier.relative_to(dossier).as_posix()] = fichier
            break

    # Le sommaire déjà en ligne sert de source si le dossier local n’en a pas.
    for fichier in FICHIERS_LIVRE:
        rel = "prive/" + fichier
        deja_en_ligne = (sortie / rel,)
        if args.sans_donnees:
            if any(src.is_file() for src in deja_en_ligne):
                sys.exit("Le dossier de sortie contient déjà le sommaire du livre. Utilisez un dossier vide pour --sans-donnees.")
            continue
        for src in (args.prive / fichier, *deja_en_ligne):
            if src.is_file():
                a_copier[rel] = src
                break
    if not args.sans_donnees and "prive/livre.js" not in a_copier:
        vides["prive/livre.js"] = 'window.LIVRE = {"modele":1,"mode":"prive","parties":[]};'
    if not args.sans_donnees and EXTRAITS_LIVRE not in a_copier:
        vides[EXTRAITS_LIVRE] = 'window.LIVRE_EXTRAITS = {"modele":1,"mode":"prive","extraits":[]};'
    if not args.sans_donnees and TEXTE_LIVRE not in a_copier:
        vides[TEXTE_LIVRE] = 'window.LIVRE_TEXTE = {"modele":1,"mode":"prive","chapitres":[]};'
    # Le plein texte est facultatif. On conserve la version publiée si aucun
    # nouveau fichier de compléments n’est présent sur cet ordinateur.
    vides[COMPLEMENTS_RECHERCHE] = 'window.RECHERCHE_COMPLEMENTS = {"mode":"prive"};'
    if not args.sans_donnees:
        for dossier in (args.prive, sortie / "prive"):
            complements = dossier / Path(COMPLEMENTS_RECHERCHE).name
            if complements.is_file():
                contenu = complements.read_text(encoding="utf-8").strip()
                prefixe = "window.RECHERCHE_COMPLEMENTS = "
                if not contenu.startswith(prefixe) or not contenu.endswith(";"):
                    sys.exit(f"Format inattendu : {complements}. Régénérez le fichier avec outils/indexer_livre.py.")
                index = json.loads(contenu[len(prefixe):-1])
                pdf = dossier / Path(PDF_LIVRE).name
                if index.get("pages") and not pdf.is_file():
                    sys.exit(f"Le fichier {complements} indexe un PDF absent : {pdf}.")
                a_copier[COMPLEMENTS_RECHERCHE] = complements
                del vides[COMPLEMENTS_RECHERCHE]
                if index.get("pages"):
                    a_copier[PDF_LIVRE] = pdf
                break
        if (sortie / PDF_LIVRE).is_file() and PDF_LIVRE not in a_copier and not args.vider:
            sys.exit("Le PDF du livre serait retiré de l’espace famille. Vérifiez les fichiers privés de la recherche.")
    elif (sortie / PDF_LIVRE).is_file():
        sys.exit("Le dossier de sortie contient déjà le PDF du livre. Utilisez un dossier vide pour --sans-donnees.")
    if not args.sans_donnees:
        if not args.prive.is_dir():
            sys.exit(f"Dossier des données introuvable : {args.prive}")
        for nom, (fichier, medias, vide) in RUBRIQUES.items():
            src = args.prive / fichier
            if nom in choisies and src.is_file():
                a_copier["prive/" + fichier] = src
                if medias and (args.prive / medias).is_dir():
                    for f in sorted((args.prive / medias).rglob("*")):
                        if f.is_file() and not f.name.startswith("."):
                            a_copier["prive/" + f.relative_to(args.prive).as_posix()] = f
            elif vide:
                vides["prive/" + fichier] = vide
                if nom in choisies:
                    print(f"Rubrique « {nom} » choisie mais {src} est absent : jeu vide publié.")

    # Garde-fou : ne jamais vider en silence une rubrique déjà publiée (par exemple la voix,
    # quand le script est lancé depuis un ordinateur dont le dossier prive/ ne l'a pas).
    menacees = []
    for nom, (fichier, _medias, vide) in RUBRIQUES.items():
        en_ligne = sortie / "prive" / fichier
        if not vide or not en_ligne.is_file() or en_ligne.stat().st_size <= len(vide.encode("utf-8")) + 50:
            continue
        if "prive/" + fichier not in a_copier:
            raison = ("rubrique non choisie" if nom not in choisies
                      else f"{args.prive / fichier} absent" if not args.sans_donnees else "--sans-donnees")
            menacees.append(f"{nom} (prive/{fichier} : {raison})")
    if menacees and not args.vider:
        sys.exit("L'espace famille contient déjà des données qui seraient remplacées par un jeu vide : "
                 + " ; ".join(menacees) + ".\nVérifiez --rubriques et le dossier prive/ (la voix n'existe que "
                 "là où le catalogue a été construit), ou relancez avec --vider pour confirmer.")

    # Une publication complète doit aussi respecter les retraits déjà appliqués au site.
    retraits = {}
    if not args.sans_donnees:
        appliquer_retraits_voix(args.prive, sortie, a_copier, retraits)
        separer_provenance_voix(args.prive, sortie, a_copier, retraits)
        separer_transcriptions_voix(args.prive, sortie, a_copier, retraits)
    elif (sortie / RETRAITS_VOIX).is_file():
        sys.exit("Le dossier de sortie contient déjà des retraits audio. Utilisez un dossier vide pour --sans-donnees.")

    trop_gros = ecrire_site(sortie, a_copier, {**vides, **retraits}, code_seulement=False)

    nb = len(a_copier) + len(vides) + len(retraits)
    taille = sum(f.stat().st_size for f in sortie.rglob("*") if f.is_file() and ".git" not in f.relative_to(sortie).parts)
    nb_prive = sum(1 for r in a_copier if r.startswith("prive/") or r in (ICONE_IOS, *ICONES_ANDROID)) + len(retraits)
    print(f"Espace famille assemblé dans {sortie} : {nb} fichiers dont {nb_prive} de données, {taille / 1e6:.1f} Mo")
    if not args.sans_donnees:
        publiees = [r for r in choisies if r in RUBRIQUES]
        if "prive/livre.js" in a_copier:
            publiees.append("livre")
        print("Rubriques publiées : " + (", ".join(publiees) or "aucune")
              + (" ; jeux vides : " + ", ".join(v.split("/")[-1] for v in vides) if vides else ""))
    if nb > LIMITE_FICHIERS:
        print(f"ATTENTION : plus de {LIMITE_FICHIERS} fichiers, limite de Cloudflare Pages (offre gratuite).")
    if trop_gros:
        print("ATTENTION : fichiers de plus de 25 Mio, refusés par Cloudflare Pages : " + ", ".join(trop_gros))
    print("Ensuite, dans ce dossier : git add -A && git commit -m \"Mise à jour\" && git push")


if __name__ == "__main__":
    main()
