#!/usr/bin/env python3
"""Texte intégral du livre pour la lecture, à partir du PDF imprimé (variante de outils/texte_livre.py).

Le PDF final donne le texte exact du livre imprimé, avec ses pages. Chaque chapitre est pris de sa
page de début (sommaire publié, prive/livre.json) jusqu'à la page qui précède l'élément suivant
(chapitre ou page de partie). Sur chaque page, seul le texte courant est gardé (Century Schoolbook
autour de 12,5 pt) : ni titre courant, ni folio, ni texte reconnu dans les photos. Les paragraphes
se reconstituent par l'alinéa de leur première ligne ; les italiques viennent de la police ; les
photos, de leur légende (« P0123 ») ; les vers et citations en retrait gardent leurs retours à la
ligne ; les lignes centrées deviennent des intertitres, les lignes calées à droite (signature) un bloc « r ». Le début de chaque page
imprimée est noté dans le texte ({"p": 352}) : la page de lecture peut ouvrir une page précise.

    python3 outils/texte_livre_pdf.py "Livre final - VERSION FINALE.pdf"
    python3 outils/texte_livre_pdf.py livre.pdf --controle   # lignes inhabituelles, sans rien écrire

Exception aux conventions du dépôt : il faut le module pdfplumber (pip install pdfplumber).
Même format de sortie que outils/texte_livre.py : prive/livre-texte.js (window.LIVRE_TEXTE).
"""
import argparse
import collections
import datetime
import json
import re
import sys
from pathlib import Path

try:
    import pdfplumber
except ImportError:
    sys.exit("Il faut le module pdfplumber : pip install pdfplumber")

sys.path.insert(0, str(Path(__file__).resolve().parent))
from texte_livre import LEGENDE, SEPARATEUR, numeros, photos_de_la_phototheque  # noqa: E402
from extraits_livre import chapitres_du_sommaire  # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
POLICE_TEXTE = "CenturySchoolbook"
TAILLE_MIN, TAILLE_MAX = 11.5, 13.4
FOLIO = re.compile(r"^[—–-]\s*\d+\s*[—–-]$")
CHAPITRE = re.compile(r"^C\s?H\s?A\s?P\s?I\s?T\s?R\s?E\b", re.I)


def police(mot):
    return mot["fontname"].split("+")[-1]


def lignes_de(page):
    """Lignes du texte courant de la page : [{haut, x0, x1, mots}], de haut en bas."""
    tous = [m for m in page.extract_words(extra_attrs=["fontname", "size"], keep_blank_chars=False)
            if POLICE_TEXTE in police(m)]
    mots = sorted((m for m in tous if TAILLE_MIN <= m["size"] <= TAILLE_MAX), key=lambda m: (m["top"], m["x0"]))
    lignes = []
    for m in mots:
        if lignes and abs(m["top"] - lignes[-1]["haut"]) <= 3:
            lignes[-1]["mots"].append(m)
        else:
            lignes.append({"haut": m["top"], "mots": [m]})
    # Exposants (« 1er », « XIXe ») : plus petits et un peu plus haut, rattachés à leur ligne
    for m in tous:
        if 5 <= m["size"] < TAILLE_MIN:
            proches = [l for l in lignes if -2 <= m["top"] - l["haut"] + 2 <= 8]
            if proches:
                proches[0]["mots"].append(m)
    for l in lignes:
        l["mots"].sort(key=lambda m: m["x0"])
        l["x0"], l["x1"] = l["mots"][0]["x0"], l["mots"][-1]["x1"]
        l["texte"] = " ".join(m["text"] for m in l["mots"])
    return lignes


def segments(ligne):
    """[[texte, italique]] de la ligne ; espace entre deux mots s'il y a un blanc entre eux."""
    resultat = []
    precedent = None
    for m in ligne["mots"]:
        italique = "Italic" in police(m)
        espace = precedent is not None and m["x0"] - precedent["x1"] > 0.8
        if espace:
            # l'espace reste hors de l'italique quand le style change
            if resultat and resultat[-1][1] == italique:
                resultat[-1][0] += " "
            elif resultat and not resultat[-1][1]:
                resultat[-1][0] += " "
            else:
                resultat.append([" ", False])
        if resultat and resultat[-1][1] == italique:
            resultat[-1][0] += m["text"]
        else:
            resultat.append([m["text"], italique])
        precedent = m
    return resultat


def vers_contenu(morceaux):
    """[[texte, italique] | {"p": n}] → contenu LIVRE_TEXTE (chaîne, ou liste avec {"i": …} et {"p": n})."""
    fusion = []
    for m in morceaux:
        if isinstance(m, dict):
            fusion.append(m)
        elif fusion and isinstance(fusion[-1], list) and fusion[-1][1] == m[1]:
            fusion[-1][0] += m[0]
        else:
            fusion.append([m[0], m[1]])
    sortie = []
    for m in fusion:
        if isinstance(m, dict):
            sortie.append(m)
            continue
        texte = re.sub(r"[ \t]+", " ", m[0])
        if not texte:
            continue
        if m[1] and texte.strip():
            avant, coeur, apres = re.match(r"^( *)(.*?)( *)$", texte, re.S).groups()
            if avant:
                sortie.append(avant)
            sortie.append({"i": coeur})
            if apres:
                sortie.append(apres)
        else:
            sortie.append(texte)
    # bords et chaînes voisines
    while sortie and isinstance(sortie[0], str) and not sortie[0].strip():
        sortie.pop(0)
    while sortie and isinstance(sortie[-1], str) and not sortie[-1].strip():
        sortie.pop()
    propre = []
    for m in sortie:
        if isinstance(m, str) and propre and isinstance(propre[-1], str):
            propre[-1] += m
        else:
            propre.append(m)
    if propre and isinstance(propre[0], str):
        propre[0] = propre[0].lstrip()
    if propre and isinstance(propre[-1], str):
        propre[-1] = propre[-1].rstrip()
    if len(propre) == 1 and isinstance(propre[0], str):
        return propre[0]
    return propre


def fin_par_trait(bloc):
    """Le bloc finit-il par un trait d'union (mot composé coupé en fin de ligne) ?"""
    for m in reversed(bloc["morceaux"]):
        if isinstance(m, dict):
            continue
        return m[0].endswith("-") and len(m[0]) > 1 and m[0][-2].isalpha()
    return False


def mesures(pdf, pages):
    """Marges du texte courant, pages impaires et paires (marges en miroir) : gauche, droite."""
    gauches, droites = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    for n in pages:
        for l in lignes_de(pdf.pages[n - 1]):
            if len(l["mots"]) >= 7:
                gauches[n % 2][round(l["x0"])] += 1
                droites[n % 2][round(l["x1"])] += 1
    return {p: (gauches[p].most_common(1)[0][0], droites[p].most_common(1)[0][0]) for p in (0, 1)}


def main():
    analyseur = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    analyseur.add_argument("pdf", type=Path, help="le livre imprimé, au format PDF")
    analyseur.add_argument("--sommaire", type=Path, default=RACINE / "prive" / "livre.json")
    analyseur.add_argument("--sortie", type=Path, default=RACINE / "prive" / "livre-texte.js")
    analyseur.add_argument("--controle", action="store_true", help="lister les lignes inhabituelles, sans rien écrire")
    args = analyseur.parse_args()

    texte_sommaire = args.sommaire.read_text(encoding="utf-8")
    if args.sommaire.suffix == ".js":
        texte_sommaire = texte_sommaire[texte_sommaire.index("{"):texte_sommaire.rindex(";")]
    sommaire = json.loads(texte_sommaire)
    chapitres = chapitres_du_sommaire(sommaire)
    debuts_parties = [p["page"] for p in sommaire.get("parties", []) if p.get("page")]

    pdf = pdfplumber.open(str(args.pdf))
    nb_pages = len(pdf.pages)
    # Correspondance page imprimée → page du PDF, d'après les folios « — 21 — »
    decalages = collections.Counter()
    for i in range(nb_pages):
        for l in lignes_de(pdf.pages[i])[-2:]:
            if FOLIO.match(l["texte"]):
                decalages[int(re.sub(r"\D", "", l["texte"])) - (i + 1)] += 1
    decalage = decalages.most_common(1)[0][0] if decalages else 0
    pdf_de = lambda imprimee: imprimee - decalage

    debuts = sorted({c["page"] for c in chapitres if c.get("page")} | set(debuts_parties))
    fin_du_livre = nb_pages + decalage
    marges = mesures(pdf, range(1, nb_pages + 1))
    connues = photos_de_la_phototheque()

    sortie, inhabituelles, manquantes = [], [], []
    for c in chapitres:
        debut = c.get("page")
        if not debut:
            continue
        suivants = [p for p in debuts if p > debut]
        fin = (suivants[0] - 1) if suivants else fin_du_livre
        blocs = []
        courant = None               # bloc en cours : {"type": "p" ou "l", "morceaux": [...], "fini": ligne courte}

        def clore():
            nonlocal courant
            if courant:
                blocs.append([courant["type"], vers_contenu(courant["morceaux"])])
            courant = None

        for imprimee in range(debut, fin + 1):
            n = pdf_de(imprimee)
            if not 1 <= n <= nb_pages:
                continue
            gauche, droite = marges[n % 2]
            centre = (gauche + droite) / 2
            lignes = [l for l in lignes_de(pdf.pages[n - 1]) if not FOLIO.match(l["texte"])]
            if imprimee == debut:
                # Habillage du début de chapitre : « CHAPITRE 12 », années (centrés), avant la première ligne de texte
                k = 0
                while k < len(lignes) and (CHAPITRE.match(lignes[k]["texte"]) or not -3 <= lignes[k]["x0"] - gauche <= 25):
                    k += 1
                lignes = lignes[k:]
            page_en_attente = imprimee
            haut_precedent = None
            for l in lignes:
                decal = l["x0"] - gauche
                largeur = l["x1"] - l["x0"]
                centree = decal > 25 and abs((l["x0"] + l["x1"]) / 2 - centre) < 14 and largeur < (droite - gauche) * 0.8
                t = l["texte"]
                if LEGENDE.match(t) or SEPARATEUR.match(t):
                    clore()
                    if page_en_attente:
                        blocs.append(["page", page_en_attente])
                        page_en_attente = None
                    if LEGENDE.match(t):
                        liste = numeros(t)
                        blocs.append(["photo", liste])
                        manquantes += [x for x in liste if connues is not None and x not in connues]
                    elif blocs and blocs[-1][0] != "s":
                        blocs.append(["s"])
                    haut_precedent = l["haut"]
                    continue
                marque = [{"p": page_en_attente}] if page_en_attente else []
                page_en_attente = None
                if 40 <= decal < 90 and not centree:
                    # vers, chanson, citation en retrait : un bloc, retours à la ligne gardés
                    if courant and courant["type"] == "l":
                        strophe = haut_precedent is not None and l["haut"] - haut_precedent > 30
                        courant["morceaux"].append(["\n\n" if strophe else "\n", False])
                    else:
                        clore()
                        courant = {"type": "l", "morceaux": [], "fini": False}
                    courant["morceaux"] += marque + segments(l)
                elif centree and courant and courant["type"] == "p" and re.match(r"^[a-zà-ÿ]", t):
                    # ligne centrée qui commence par une minuscule : suite de la phrase (note finale du prologue)
                    courant["morceaux"] += [[" ", False]] + marque + segments(l)
                    courant["fini"] = True
                elif centree:
                    clore()
                    blocs.append(["h", vers_contenu(marque + segments(l))])
                elif decal > 100 and l["x1"] > droite - 6:
                    # ligne calée à droite (signature)
                    clore()
                    blocs.append(["r", vers_contenu(marque + segments(l))])
                else:
                    atypique = decal >= 30 or decal < -3
                    if atypique:
                        inhabituelles.append((imprimee, round(decal), t[:70]))
                    alinea = 10 <= decal < 30
                    if alinea or atypique or not courant or courant["type"] != "p" or courant["fini"]:
                        clore()
                        courant = {"type": "p", "morceaux": marque + segments(l), "fini": False}
                    else:
                        courant["morceaux"] += [[" " if not fin_par_trait(courant) else "", False]] + marque + segments(l)
                    # ligne courte : le paragraphe se termine (le suivant commence même sans alinéa)
                    courant["fini"] = atypique or l["x1"] < droite - 20
                haut_precedent = l["haut"]
            # fin de page : le paragraphe en cours peut continuer à la page suivante
        clore()
        while blocs and blocs[-1][0] in ("s", "page"):
            blocs.pop()
        sortie.append({"numero": c["numero"], "titre": c["titre"], "page": debut, "blocs": blocs})

    if args.controle:
        for page, d, t in inhabituelles:
            print(f"p. {page:3d}  décalage {d:4d}  {t}")
        return

    donnees = {
        "modele": 1, "mode": "prive", "source": args.pdf.name, "pages": True,
        "genere_le": datetime.datetime.now().isoformat(timespec="seconds"),
        "chapitres": sortie,
    }
    args.sortie.parent.mkdir(parents=True, exist_ok=True)
    args.sortie.write_text(
        "/* Texte intégral du livre (page livre/lire.html) : données privées, ne pas publier.\n"
        "   Généré par outils/texte_livre_pdf.py depuis le PDF imprimé. */\n"
        "window.LIVRE_TEXTE = " + json.dumps(donnees, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    nb_par = sum(1 for c in sortie for b in c["blocs"] if b[0] in ("p", "l"))
    nb_photos = sum(len(b[1]) for c in sortie for b in c["blocs"] if b[0] == "photo")
    print(f"{len(sortie)} chapitres, {nb_par} paragraphes, {nb_photos} photos, décalage des folios {decalage}, "
          f"{len(inhabituelles)} lignes inhabituelles → {args.sortie} ({args.sortie.stat().st_size // 1024} Ko)")
    for c in sortie:
        if not any(b[0] == "p" for b in c["blocs"]):
            print(f"  chapitre sans paragraphe : {c['numero']}. {c['titre']}")
    if manquantes:
        print(f"  photos citées absentes de la photothèque : {', '.join(sorted(set(manquantes)))}")


if __name__ == "__main__":
    main()
