#!/usr/bin/env python3
"""Texte intégral du livre pour la lecture dans l'espace famille (page livre/lire.html).

Lit le livre dans son fichier Word (.docx), le découpe par chapitre d'après le sommaire publié
(prive/livre.json, mêmes règles que outils/extraits_livre.py) et garde, pour chaque chapitre :
les paragraphes (italiques compris), les intertitres, les séparateurs et l'emplacement des
photos, repérées par leur légende (numéro de la photothèque, « P0123 »). Résultat, privé :
prive/livre-texte.js (window.LIVRE_TEXTE), copié dans l'espace famille par
outils/preparer_espace_famille.py. Les images ne sont pas reprises : la page de lecture montre
celles de la photothèque.

    python3 outils/texte_livre.py "Livre final -v2026_11_15 - Mise en forme finale 3.docx"
    python3 outils/texte_livre.py livre.docx --rapport     # styles rencontrés, sans rien écrire
    python3 outils/texte_livre.py livre.docx --pages /tmp/texte-pdf.js   # avec les pages du PDF imprimé

Le Word donne la structure exacte (paragraphes, vers, lettres) ; le PDF imprimé, les pages. Avec
--pages, les débuts de page relevés par outils/texte_livre_pdf.py dans le PDF sont reportés dans le
texte du Word (comparaison caractère par caractère) : la lecture peut alors ouvrir une page précise.

Bibliothèque standard seulement. Le fichier Word n'est pas modifié.
"""
import argparse
import collections
import datetime
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extraits_livre import FIN_DU_RECIT, chapitres_du_sommaire, normaliser, reperer  # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
# Légende de photo : un ou plusieurs numéros de la photothèque (« P0123 », « P0233 b », « P0010 et P0011 »)
# « P0233 b » : la lettre est en minuscule et seule (pas le début de « P0035 » ni de « et »)
NUMERO = r"P\d{4}(?:\s?[a-z](?![a-zà-ÿA-Z0-9]))?"
LEGENDE = re.compile(rf"^\s*{NUMERO}(?:(?:\s*(?:,|;|/|et|&|-|–)\s*|\s+){NUMERO})*\s*\.?\s*$")
SEPARATEUR = re.compile(r"^[\s*•·◆◇⁂~—–-]{1,12}$")
# Lignes de titre autour des chapitres et des parties : numéros, années, « Chapitre 12 », « Partie 3 »
HABILLAGE = re.compile(r"^((chapitre|partie)\s+\d+|\d{1,3}|\(?\s*(vers\s+)?\d{4}(\s*[-–—à]\s*\d{2,4})?\s*\)?)$", re.I)
STYLE_TITRE = re.compile(r"^(heading|titre|title|subtitle|sous-titre|toc|tm\s?\d)", re.I)
STYLE_ENCADRE = re.compile(r"(lettre|citation|quote|po[eè]me|chanson|extrait|\bvers\b)", re.I)
STYLE_LEGENDE = re.compile(r"(l[ée]gende|caption)", re.I)


def vrai(element):
    """w:i, w:b… : présent et sans val, ou val vraie."""
    if element is None:
        return None
    return element.get(W + "val", "true").lower() not in ("0", "false", "off", "none")


def lire_styles(z):
    """styleId → {nom, base, italique, titre} avec l'héritage (basedOn) résolu."""
    try:
        racine = ElementTree.fromstring(z.read("word/styles.xml"))
    except KeyError:
        return {}
    bruts = {}
    for s in racine.iter(W + "style"):
        sid = s.get(W + "styleId")
        nom = s.find(W + "name")
        base = s.find(W + "basedOn")
        rpr = s.find(W + "rPr")
        niveau = s.find(W + "pPr/" + W + "outlineLvl")
        jc = s.find(W + "pPr/" + W + "jc")
        bruts[sid] = {
            "nom": nom.get(W + "val") if nom is not None else sid,
            "base": base.get(W + "val") if base is not None else None,
            "italique": vrai(rpr.find(W + "i")) if rpr is not None else None,
            "niveau": int(niveau.get(W + "val")) if niveau is not None else None,
            "alignement": jc.get(W + "val") if jc is not None else None,
            "type": s.get(W + "type"),
        }

    def resoudre(sid, cle, vus=()):
        s = bruts.get(sid)
        if not s or sid in vus:
            return None
        if s[cle] is not None:
            return s[cle]
        return resoudre(s["base"], cle, vus + (sid,))

    styles = {}
    for sid, s in bruts.items():
        styles[sid] = {"nom": s["nom"], "italique": bool(resoudre(sid, "italique")),
                       "alignement": resoudre(sid, "alignement"),
                       "titre": bool(STYLE_TITRE.match(s["nom"] or "") or STYLE_TITRE.match(sid or "")
                                     or resoudre(sid, "niveau") is not None)}
    return styles


def paragraphes(chemin):
    """Paragraphes du corps du document, dans l'ordre : texte, segments (texte, italique), style, image."""
    with zipfile.ZipFile(chemin) as z:
        styles = lire_styles(z)
        corps = ElementTree.fromstring(z.read("word/document.xml")).find(W + "body")
    resultat = []

    def segments_de(p, italique_paragraphe):
        segments = []

        def parcourir(noeud):
            for enfant in noeud:
                tag = enfant.tag
                if tag in (W + "del", W + "moveFrom", W + "txbxContent"):
                    continue          # texte supprimé (révisions) ou zone de texte, traitée à part
                if tag == W + "r":
                    rpr = enfant.find(W + "rPr")
                    italique = italique_paragraphe
                    if rpr is not None:
                        rstyle = rpr.find(W + "rStyle")
                        if rstyle is not None and styles.get(rstyle.get(W + "val"), {}).get("italique"):
                            italique = True
                        direct = vrai(rpr.find(W + "i"))
                        if direct is not None:
                            italique = direct
                    for n in enfant:
                        if n.tag == W + "t" and n.text:
                            segments.append([n.text, italique])
                        elif n.tag == W + "tab":
                            segments.append([" ", italique])
                        elif n.tag in (W + "br", W + "cr") and n.get(W + "type") != "page":
                            segments.append(["\n", italique])   # retour à la ligne (vers, lettres)
                elif tag in (W + "hyperlink", W + "ins", W + "smartTag", W + "sdt", W + "sdtContent",
                             W + "fldSimple", W + "moveTo", W + "customXml"):
                    parcourir(enfant)
        parcourir(p)
        # Fusion des segments voisins de même style, espaces normalisés
        fusion = []
        for texte, italique in segments:
            if fusion and fusion[-1][1] == italique:
                fusion[-1][0] += texte
            else:
                fusion.append([texte, italique])
        return fusion

    for p in corps.iter(W + "p"):
        ppr = p.find(W + "pPr")
        sid = ""
        if ppr is not None and ppr.find(W + "pStyle") is not None:
            sid = ppr.find(W + "pStyle").get(W + "val")
        style = styles.get(sid, {"nom": sid, "italique": False, "titre": False, "alignement": None})
        jc = ppr.find(W + "jc") if ppr is not None else None
        alignement = jc.get(W + "val") if jc is not None else style.get("alignement")
        image = any(n.tag in (W + "drawing", W + "pict") for n in p.iter()) and p.find(".//" + W + "txbxContent") is None
        segments = segments_de(p, style["italique"])
        texte = re.sub(r"\s+", " ", "".join(s[0] for s in segments)).strip()
        if not texte and not image:
            continue
        resultat.append({"texte": texte, "segments": segments, "style": sid, "nom_style": style["nom"] or sid,
                         "titre": style["titre"], "image": image, "alignement": alignement or ""})
    return resultat


def contenu(segments):
    """Texte du paragraphe : une chaîne, ou une liste où les passages en italique sont {"i": "…"}."""
    morceaux = []
    for texte, italique in segments:
        texte = re.sub(r"[^\S\n]+", " ", texte)
        texte = re.sub(r" *\n *", "\n", texte)
        if not texte:
            continue
        if italique and texte.strip():
            # les espaces restent hors de l'italique
            avant, coeur, apres = re.match(r"^( *)(.*?)( *)$", texte, re.S).groups()
            if avant:
                morceaux.append(avant)
            morceaux.append({"i": coeur})
            if apres:
                morceaux.append(apres)
        else:
            morceaux.append(texte)
    # bords du paragraphe
    if morceaux and isinstance(morceaux[0], str):
        morceaux[0] = morceaux[0].lstrip(" \n")
    if morceaux and isinstance(morceaux[-1], str):
        morceaux[-1] = morceaux[-1].rstrip(" \n")
    morceaux = [m for m in morceaux if m != ""]
    fusion = []
    for m in morceaux:
        if fusion and isinstance(m, str) and isinstance(fusion[-1], str):
            fusion[-1] += m
        else:
            fusion.append(m)
    if len(fusion) == 1 and isinstance(fusion[0], str):
        return fusion[0]
    return fusion


def numeros(legende):
    """« P0010 et P0011 », « P0832 P0035 », « P0233b » → ["P0010", "P0011"], …, ["P0233 b"] (forme de la photothèque)."""
    resultat = []
    for n in re.findall(NUMERO, legende):
        m = re.match(r"P(\d{4})\s?([a-z])?", n)
        resultat.append("P" + m.group(1) + (" " + m.group(2).lower() if m.group(2) else ""))
    return resultat


def habillage(par, intitules):
    """Ligne de titre (numéro, années, titre de partie…) à retirer en début ou fin de chapitre."""
    t = par["texte"]
    if par["image"] and not t:
        return False
    if not t:
        return True
    if par["titre"] and not LEGENDE.match(t):
        return True
    return len(t) < 90 and (HABILLAGE.match(t) is not None or normaliser(t) in intitules)


def blocs_du_chapitre(pars, intitules, photos_connues):
    blocs, manquantes = [], []
    # Habillage du titre (numéro, années) au début et de la page suivante (partie, numéro) à la fin
    debut, fin = 0, len(pars)
    while debut < fin and habillage(pars[debut], intitules):
        debut += 1
    while fin > debut and habillage(pars[fin - 1], intitules):
        fin -= 1
    for par in pars[debut:fin]:
        t = par["texte"]
        if not t:
            continue                       # image sans légende (photo non numérotée) : pas reprise
        if LEGENDE.match(t):
            liste = numeros(t)
            blocs.append(["photo", liste])
            manquantes += [n for n in liste if photos_connues is not None and n not in photos_connues]
        elif SEPARATEUR.match(t):
            if blocs and blocs[-1][0] != "s":
                blocs.append(["s"])
        elif par["titre"]:
            blocs.append(["h", contenu(par["segments"])])
        elif STYLE_ENCADRE.search(par["nom_style"] or ""):
            blocs.append(["l", contenu(par["segments"])])
        elif STYLE_LEGENDE.search(par["nom_style"] or ""):
            blocs.append(["c", contenu(par["segments"])])     # légende d'une photo hors photothèque
        elif par["alignement"] in ("right", "end"):
            blocs.append(["r", contenu(par["segments"])])     # calé à droite : signature, date
        elif par["alignement"] == "center":
            blocs.append(["c", contenu(par["segments"])])     # centré : légende ou note
        else:
            blocs.append(["p", contenu(par["segments"])])
    while blocs and blocs[-1][0] == "s":
        blocs.pop()
    return blocs, manquantes


# ——— Pages du livre imprimé, reprises du texte tiré du PDF (outils/texte_livre_pdf.py) ———

def jetons(blocs, avec_positions=False):
    """Suite comparable des deux versions : caractères visibles du texte et numéros des photos.
    Renvoie (jetons, positions, marques) : positions[k] = où se trouve le jeton k dans les blocs ;
    marques = [(indice du jeton qui commence la page, page)] trouvées dans ces blocs."""
    suite, positions, marques = [], [], []
    for b, bloc in enumerate(blocs):
        if bloc[0] == "page":
            marques.append((len(suite), bloc[1]))
        elif bloc[0] == "photo":
            for n in bloc[1]:
                suite.append("§" + n)
                positions.append((b, None, None))
        elif bloc[0] == "s":
            suite.append("§*")
            positions.append((b, None, None))
        elif len(bloc) > 1:
            morceaux = bloc[1] if isinstance(bloc[1], list) else [bloc[1]]
            for m_i, m in enumerate(morceaux):
                if isinstance(m, dict) and "p" in m:
                    marques.append((len(suite), m["p"]))
                    continue
                texte = m if isinstance(m, str) else m.get("i", "")
                for c_i, car in enumerate(texte):
                    if not car.isspace():
                        suite.append(car.replace("’", "'"))
                        positions.append((b, m_i, c_i))
    return suite, positions, marques


def reporter_pages(blocs, blocs_pdf):
    """Insère dans les blocs (tirés du Word) les débuts de page notés dans ceux tirés du PDF."""
    import difflib
    suite, positions, _ = jetons(blocs)
    suite_pdf, _, marques = jetons(blocs_pdf)
    if suite == suite_pdf:
        correspondance = lambda k: k
    else:
        paires = difflib.SequenceMatcher(None, suite_pdf, suite, autojunk=False).get_matching_blocks()

        def correspondance(k):
            for a, b, taille in paires:
                if a <= k < a + taille:
                    return b + (k - a)
                if a > k:
                    return b          # début du passage commun suivant
            return None
    insertions = {}
    for k_pdf, page in marques:
        k = correspondance(k_pdf)
        if k is None or k >= len(positions):
            continue
        insertions.setdefault(positions[k], page)
    # De la fin vers le début, pour que les positions restent justes
    for (b, m_i, c_i), page in sorted(insertions.items(), key=lambda kv: (kv[0][0], kv[0][1] or -1, kv[0][2] or -1), reverse=True):
        bloc = blocs[b]
        if m_i is None:
            blocs.insert(b, ["page", page])
            continue
        morceaux = bloc[1] if isinstance(bloc[1], list) else [bloc[1]]
        m = morceaux[m_i]
        texte = m if isinstance(m, str) else m["i"]
        avant, apres = texte[:c_i], texte[c_i:]
        nouveaux = []
        if avant:
            nouveaux.append(avant if isinstance(m, str) else {"i": avant})
        nouveaux.append({"p": page})
        nouveaux.append(apres if isinstance(m, str) else {"i": apres})
        morceaux = morceaux[:m_i] + nouveaux + morceaux[m_i + 1:]
        bloc[1] = morceaux
    return len(insertions), len(marques)


def photos_de_la_phototheque():
    chemin = RACINE / "prive" / "photos.json"
    if not chemin.is_file():
        return None
    try:
        donnees = json.loads(chemin.read_text(encoding="utf-8"))
    except ValueError:
        return None
    return {p.get("numero") for p in donnees.get("photos", []) if p.get("numero")}


def main():
    analyseur = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    analyseur.add_argument("word", type=Path, help="le livre au format Word (.docx)")
    analyseur.add_argument("--sommaire", type=Path, default=RACINE / "prive" / "livre.json")
    analyseur.add_argument("--sortie", type=Path, default=RACINE / "prive" / "livre-texte.js")
    analyseur.add_argument("--rapport", action="store_true", help="afficher les styles rencontrés sans rien écrire")
    analyseur.add_argument("--pages", type=Path, help="texte tiré du PDF imprimé (outils/texte_livre_pdf.py) : "
                           "ses débuts de page sont reportés dans le texte du Word")
    args = analyseur.parse_args()
    if args.word.suffix.lower() != ".docx":
        sys.exit("Donnez le fichier Word (.docx) du livre.")

    pars = paragraphes(args.word)
    if args.rapport:
        compte = collections.Counter((p["nom_style"], p["titre"]) for p in pars)
        for (nom, titre), n in compte.most_common():
            print(f"{n:6d}  {nom}{'  (titre)' if titre else ''}")
        print(f"{sum(1 for p in pars if LEGENDE.match(p['texte']))} légendes de photo, "
              f"{sum(1 for p in pars if p['image'])} paragraphes avec une image")
        return

    sommaire = json.loads(args.sommaire.read_text(encoding="utf-8"))
    chapitres = chapitres_du_sommaire(sommaire)
    parties = sommaire.get("parties", [])
    intitules = {normaliser(p.get("titre", "")) for p in parties} | {normaliser(p.get("annees", "")) for p in parties}
    intitules |= {normaliser(c.get("annees", "")) for p in parties for c in p.get("chapitres", [])}
    intitules |= {normaliser(t) for t in ("Prologue", "Sommaire")}
    intitules.discard("")

    simples = [(p["texte"], p["style"]) for p in pars]
    positions = reperer(simples, chapitres, [p.get("titre", "") for p in parties])
    ordre = sorted(positions.items(), key=lambda np: np[1])
    fins = {n: (ordre[i + 1][1] if i + 1 < len(ordre) else len(pars)) for i, (n, _) in enumerate(ordre)}
    if ordre:
        dernier, debut = ordre[-1]
        for j in range(debut + 1, len(pars)):
            if len(pars[j]["texte"]) < 80 and FIN_DU_RECIT.match(normaliser(pars[j]["texte"])):
                fins[dernier] = j
                break

    connues = photos_de_la_phototheque()
    sortie, toutes_manquantes, nb_paragraphes, nb_photos = [], [], 0, 0
    for c in chapitres:
        n = c["numero"]
        if n not in positions:
            continue
        blocs, manquantes = blocs_du_chapitre(pars[positions[n] + 1:fins[n]], intitules, connues)
        toutes_manquantes += manquantes
        nb_paragraphes += sum(1 for b in blocs if b[0] in ("p", "l"))
        nb_photos += sum(len(b[1]) for b in blocs if b[0] == "photo")
        sortie.append({"numero": n, "titre": c["titre"], "page": c.get("page"), "blocs": blocs})

    pages = None
    if args.pages:
        brut = args.pages.read_text(encoding="utf-8")
        texte_pdf = json.loads(brut[brut.index("{"):brut.rindex(";")])
        par_numero = {c["numero"]: c for c in texte_pdf.get("chapitres", [])}
        reportees = attendues = 0
        for c in sortie:
            if c["numero"] in par_numero:
                r, a = reporter_pages(c["blocs"], par_numero[c["numero"]]["blocs"])
                reportees += r
                attendues += a
        pages = f"{reportees} débuts de page reportés sur {attendues} (depuis {args.pages.name})"

    donnees = {
        "modele": 1, "mode": "prive", "source": args.word.name,
        "genere_le": datetime.datetime.now().isoformat(timespec="seconds"),
        "chapitres": sortie,
    }
    if pages:
        donnees["pages"] = True
    args.sortie.parent.mkdir(parents=True, exist_ok=True)
    args.sortie.write_text(
        "/* Texte intégral du livre (page livre/lire.html) : données privées, ne pas publier.\n"
        "   Généré par outils/texte_livre.py. */\n"
        "window.LIVRE_TEXTE = " + json.dumps(donnees, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    signes = sum(len(json.dumps(c["blocs"], ensure_ascii=False)) for c in sortie)
    print(f"{len(sortie)} chapitres sur {len(chapitres)}, {nb_paragraphes} paragraphes, {nb_photos} photos, "
          f"{signes // 1000} k signes → {args.sortie} ({args.sortie.stat().st_size // 1024} Ko)")
    if pages:
        print("  " + pages)
    for c in chapitres:
        if c["numero"] not in positions:
            print(f"  titre introuvable dans le Word : {c['numero']}. {c['titre']}")
    for c in sortie:
        if sum(1 for b in c["blocs"] if b[0] == "p") == 0:
            print(f"  chapitre sans paragraphe : {c['numero']}. {c['titre']}")
    if toutes_manquantes:
        print(f"  photos citées absentes de la photothèque : {', '.join(sorted(set(toutes_manquantes)))}")


if __name__ == "__main__":
    main()
