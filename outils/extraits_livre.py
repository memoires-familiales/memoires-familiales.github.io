#!/usr/bin/env python3
"""Passages choisis du livre pour la page « Au fil » de l'espace famille.

Lit le texte du livre dans son fichier Word (.docx) et le découpe par chapitre d'après le
sommaire publié (prive/livre.json). Dans chaque chapitre, quelques passages courts
(par défaut deux, de 280 à 750 caractères, faits de paragraphes entiers ou de phrases
entières) sont retenus, répartis du début à la fin du chapitre. Résultat, privé :
prive/livre-extraits.js (window.LIVRE_EXTRAITS), copié dans l'espace famille par
outils/preparer_espace_famille.py.

    python3 outils/extraits_livre.py "Livre final - VERSION FINALE.docx"
    python3 outils/extraits_livre.py livre.docx --par-chapitre 3 --sortie prive/livre-extraits.js

Bibliothèque standard seulement. Le fichier Word n'est pas modifié.
"""
import argparse
import datetime
import difflib
import json
import re
import sys
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree

RACINE = Path(__file__).resolve().parent.parent
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
LONGUEUR_MIN, LONGUEUR_MAX, LONGUEUR_VISEE = 280, 750, 520
# Paragraphes qui ne sont pas du récit : sommaire, légendes, titres, en-têtes
STYLES_ECARTES = re.compile(r"^(toc|tm\s?\d|table|sommaire|caption|l[ée]?gende|citation-photo|titre|heading|title|subtitle|sous-titre|en-t[êe]te|header|footer|pied)", re.I)
PREMIERE_PERSONNE = re.compile(r"\b(je|j'|j’|nous|mon|ma|mes|notre|nos|moi)\b", re.I)


def normaliser(texte):
    t = unicodedata.normalize("NFD", texte or "")
    t = "".join(c for c in t if unicodedata.category(c) != "Mn").lower()
    t = t.replace("’", "'").replace("œ", "oe")
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


def paragraphes_word(chemin):
    """(texte, style) de chaque paragraphe non vide du corps du document, dans l'ordre."""
    with zipfile.ZipFile(chemin) as z:
        racine = ElementTree.fromstring(z.read("word/document.xml"))
    corps = racine.find(W + "body")
    resultat = []
    for p in corps.iter(W + "p"):
        morceaux = []
        for n in p.iter():
            if n.tag == W + "t" and n.text:
                morceaux.append(n.text)
            elif n.tag in (W + "tab",):
                morceaux.append("\t")
            elif n.tag in (W + "br", W + "cr"):
                morceaux.append(" ")
        texte = re.sub(r"[  ]+", " ", "".join(morceaux)).strip()
        if not texte:
            continue
        style = p.find(W + "pPr/" + W + "pStyle")
        resultat.append((texte, style.get(W + "val") if style is not None else ""))
    return resultat


def chapitres_du_sommaire(sommaire):
    liste = []
    for l in sommaire.get("liminaires", []):
        if "prologue" in normaliser(l.get("titre")):
            liste.append({"numero": 0, "titre": l["titre"], "page": l.get("page")})
    for partie in sommaire.get("parties", []):
        for c in partie.get("chapitres", []):
            liste.append({"numero": c["numero"], "titre": c["titre"], "page": c.get("page")})
    return liste


def ressemble(texte, titre):
    a, b = normaliser(texte), normaliser(titre)
    if not a or not b:
        return False
    # « Chapitre 7 — Mes parents… » ou « 7. Mes parents… » avant le titre
    a = re.sub(r"^(chapitre )?\d+ ", "", a)
    return a == b or (len(a) < len(b) * 1.3 and difflib.SequenceMatcher(None, a, b).ratio() >= 0.92)


FIN_DU_RECIT = re.compile(r"^(annexes?|index|remerciements|table des matieres|sommaire|bibliographie|sources|credits)\b")


def reperer(paragraphes, chapitres, autres_titres=()):
    """Position du titre de chaque chapitre, dans l'ordre du livre (le sommaire du début est ignoré)."""
    tous = [c["titre"] for c in chapitres] + list(autres_titres)
    positions, i = {}, 0
    for c in chapitres:
        for j in range(i, len(paragraphes)):
            texte, style = paragraphes[j]
            if len(texte) > 220 or re.search(r"\t\s*\d+\s*$", texte) or re.match(r"^(toc|tm\s?\d)", style or "", re.I):
                continue
            if ressemble(texte, c["titre"]):
                # Un titre suivi aussitôt d'un autre titre du sommaire, c'est le sommaire
                suivant = paragraphes[j + 1][0] if j + 1 < len(paragraphes) else ""
                if any(ressemble(suivant, autre) for autre in tous if autre != c["titre"]):
                    continue
                positions[c["numero"]] = j
                i = j + 1
                break
    return positions


def recit(texte, style):
    if len(texte) < 80 or STYLES_ECARTES.match(style or ""):
        return False
    if not re.search(r"[a-zà-ÿ]{3}", texte) or texte.upper() == texte:
        return False
    if re.match(r"^(photo|p\d{4}|légende|source ?:)", texte, re.I):
        return False
    # références de documents (« L’Écho d’Oran, 12 décembre 1948, p. 5, Gallica ») : pas un récit
    if re.search(r"gallica|biblioth[eè]que nationale|archives (nationales|d[ée]partementales)|\bisbn\b", texte, re.I):
        return False
    return True


def phrases_jusqua(texte, limite):
    """Début du paragraphe coupé à la fin d'une phrase, sans dépasser la limite."""
    coupes = [m.end() for m in re.finditer(r"[.!?…»](?=\s+[A-ZÀ-Ý«—–-])", texte)]
    bonnes = [c for c in coupes if LONGUEUR_MIN <= c <= limite]
    return texte[:bonnes[-1]].strip() if bonnes else None


def candidats(corps):
    """Passages possibles : paragraphe entier, début coupé à une phrase, ou paragraphes courts réunis."""
    resultat = []
    for k, texte in enumerate(corps):
        if LONGUEUR_MIN <= len(texte) <= LONGUEUR_MAX:
            resultat.append((k, texte))
        elif len(texte) > LONGUEUR_MAX:
            debut = phrases_jusqua(texte, LONGUEUR_MAX - 50)
            if debut:
                resultat.append((k, debut))
        else:
            bloc, m = [texte], k + 1
            while m < len(corps) and sum(map(len, bloc)) + len(corps[m]) <= LONGUEUR_MAX and len(corps[m]) < LONGUEUR_MIN:
                bloc.append(corps[m])
                m += 1
                if sum(map(len, bloc)) >= LONGUEUR_MIN:
                    resultat.append((k, "\n".join(bloc)))
                    break
    return resultat


def note(passage):
    longueur = len(passage)
    score = 1 - abs(longueur - LONGUEUR_VISEE) / LONGUEUR_VISEE
    score += 0.4 * min(3, len(PREMIERE_PERSONNE.findall(passage))) / 3
    score -= 0.5 * passage.count("http")
    return score


def choisir(corps, nombre):
    possibles = candidats(corps)
    if not possibles:
        # Chapitre très court : son plus long paragraphe, s'il fait au moins quelques lignes
        plus_long = max(corps, key=len, default="")
        return [plus_long] if len(plus_long) >= 150 and len(plus_long) <= LONGUEUR_MAX else []
    # Le chapitre est partagé en tranches égales ; le meilleur passage de chaque tranche
    choisis, utilises = [], set()
    for t in range(nombre):
        debut, fin = len(corps) * t / nombre, len(corps) * (t + 1) / nombre
        tranche = [(k, p) for k, p in possibles if debut <= k < fin and k not in utilises]
        if not tranche:
            continue
        k, p = max(tranche, key=lambda kp: note(kp[1]))
        utilises.update(range(k, k + p.count("\n") + 1))
        choisis.append(p)
    return choisis


def noter_pages(extraits, chemin):
    """Page du livre imprimé où commence chaque passage, d'après les repères {"p": n} du texte de lecture."""
    brut = chemin.read_text(encoding="utf-8")
    texte = json.loads(brut[brut.index("{"):brut.rindex(";")])
    par_chapitre = {}
    for c in texte.get("chapitres", []):
        plat, reperes = "", [(0, c.get("page"))]
        for b in c.get("blocs", []):
            if b[0] == "page":
                reperes.append((len(plat), b[1]))
            elif b[0] in ("p", "l", "h", "r", "c"):
                for m in (b[1] if isinstance(b[1], list) else [b[1]]):
                    if isinstance(m, dict) and "p" in m:
                        reperes.append((len(plat), m["p"]))
                    else:
                        plat += normaliser(m if isinstance(m, str) else m.get("i", "")) + " "
        par_chapitre[c["numero"]] = (plat, reperes)
    for x in extraits:
        plat, reperes = par_chapitre.get(x["chapitre"]["numero"], ("", []))
        debut = normaliser(x["texte"].split("\n")[0])[:60]
        i = plat.find(debut) if debut else -1
        if i >= 0:
            pages = [page for pos, page in reperes if pos <= i and page]
            if pages:
                x["page"] = pages[-1]


def main():
    parseur = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parseur.add_argument("word", type=Path, help="le livre au format Word (.docx)")
    parseur.add_argument("--sommaire", type=Path, default=RACINE / "prive" / "livre.json")
    parseur.add_argument("--sortie", type=Path, default=RACINE / "prive" / "livre-extraits.js")
    parseur.add_argument("--par-chapitre", type=int, default=2, help="passages par chapitre (défaut : 2)")
    parseur.add_argument("--texte", type=Path, help="texte du livre avec ses pages (prive/livre-texte.js, outils/texte_livre.py "
                         "--pages) : la page imprimée de chaque passage est notée")
    args = parseur.parse_args()

    if args.word.suffix.lower() != ".docx":
        sys.exit("Donnez le fichier Word (.docx) du livre.")
    sommaire = json.loads(args.sommaire.read_text(encoding="utf-8"))
    chapitres = chapitres_du_sommaire(sommaire)
    if not chapitres:
        sys.exit(f"Aucun chapitre dans {args.sommaire}.")
    paragraphes = paragraphes_word(args.word)
    parties = [p.get("titre", "") for p in sommaire.get("parties", [])]
    positions = reperer(paragraphes, chapitres, parties)
    manquants = [c for c in chapitres if c["numero"] not in positions]

    ordre = sorted(positions.items(), key=lambda np: np[1])
    fins = {n: (ordre[i + 1][1] if i + 1 < len(ordre) else len(paragraphes)) for i, (n, _) in enumerate(ordre)}
    # Après le dernier chapitre : s'arrêter aux annexes, à l'index ou aux remerciements
    if ordre:
        dernier, debut = ordre[-1]
        for j in range(debut + 1, len(paragraphes)):
            texte, style = paragraphes[j]
            if len(texte) < 80 and FIN_DU_RECIT.match(normaliser(texte)):
                fins[dernier] = j
                break
    extraits, sans = [], []
    for c in chapitres:
        n = c["numero"]
        if n not in positions:
            continue
        corps = [t for t, s in paragraphes[positions[n] + 1:fins[n]] if recit(t, s)]
        passages = choisir(corps, args.par_chapitre)
        if not passages:
            sans.append(c)
        for k, texte in enumerate(passages, 1):
            extraits.append({
                "id": f"livre-ch{n:03d}-{k}",
                "chapitre": {"numero": n, "titre": c["titre"]},
                "texte": texte,
            })

    if args.texte:
        noter_pages(extraits, args.texte)

    donnees = {
        "modele": 1, "mode": "prive",
        "source": args.word.name,
        "genere_le": datetime.datetime.now().isoformat(timespec="seconds"),
        "extraits": extraits,
    }
    args.sortie.parent.mkdir(parents=True, exist_ok=True)
    args.sortie.write_text(
        "/* Passages choisis du livre (page « Au fil ») : données privées, ne pas publier.\n"
        "   Générés par outils/extraits_livre.py. */\n"
        "window.LIVRE_EXTRAITS = " + json.dumps(donnees, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")

    print(f"{len(extraits)} passages pour {len(positions)} chapitres sur {len(chapitres)} → {args.sortie}")
    for c in manquants:
        print(f"  titre introuvable dans le Word : {c['numero']}. {c['titre']}")
    for c in sans:
        print(f"  aucun passage retenu : {c['numero']}. {c['titre']}")


if __name__ == "__main__":
    main()
