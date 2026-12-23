#!/usr/bin/env python3
"""Repère l'élément important de chaque photo, pour que sa miniature soit bien cadrée.

    python3 outils/cadrer_photos.py --prive ../espace-famille/prive --modele yunet.onnx

Une miniature montre une partie de la photo (cadre 16/9 ou carré). Ce script cherche les visages
sur l'ordinateur même, sans rien envoyer, et note le point sur lequel centrer chaque image :
prive/cadrages.js. Les photos ne sont jamais modifiées, et les miniatures jamais agrandies : le site
(SITE.cadrer, assets/js/site.js) déplace seulement l'image dans son cadre.

À relancer après un import de photos ou de films. Seules les nouvelles images sont examinées ;
--tout recommence. Une photo sans visage repéré est absente du fichier et garde le cadrage habituel.
Pour corriger un cadrage à la main : --fixer NUMÉRO=x,y (en pourcentage de la largeur et de la hauteur,
par exemple --fixer P-0123=50,20). Un cadrage fixé à la main est gardé, même avec --tout.

Dépendance propre à ce script : opencv-python-headless. Modèle de détection : YuNet
(face_detection_yunet_2023mar.onnx, dépôt opencv_zoo d'OpenCV, licence MIT).
"""
import argparse
import json
import re
import sys
from multiprocessing import Pool
from pathlib import Path

PREFIXE = "window.CADRAGES = "
CONFIANCE = 0.7           # en dessous, trop de faux visages (tissus, feuillages, motifs)
CHEVEUX, MENTON = 0.35, 0.15   # marge souhaitée au-dessus et en dessous d'un visage, en hauteurs de visage
HAUT_SANS_BANDES = 1 / 1.36    # part visible d'une affiche agrandie pour cacher ses bandes noires (.sans-bandes)
IDENTIFIANT = re.compile(r"^[0-9A-F]{8}-[0-9A-F-]+$", re.I)


def cle(chemin):
    """Nom court d'une image : 8 premiers caractères de l'identifiant d'une photo, nom entier d'un film."""
    nom = Path(chemin).stem
    return nom[:8].upper() if IDENTIFIANT.match(nom) else nom


def lire_js(chemin):
    texte = chemin.read_text(encoding="utf-8")
    return json.loads(texte[texte.index("{"):texte.rindex("}") + 1])


def principaux(visages):
    """Écarte les détections douteuses et les visages lointains, bien plus petits que les autres."""
    surs = [v for v in visages if v[4] >= CONFIANCE]
    if not surs:
        return []
    plus_grand = max(v[3] for v in surs)
    return [v for v in surs if v[3] >= 0.3 * plus_grand]


def ensemble(visages, fenetre):
    """Centre du cadre qui garde tout le monde, quitte à couper un peu les visages des bords (jamais plus de
    40 %) : deux époux ou trois sœurs ne doivent pas perdre l'un des leurs. None si c'est impossible."""
    meilleur, resultat = 0.6, None
    for i in range(101):
        debut = (1 - fenetre) * i / 100
        moins_visible = min(max(0.0, min(v[1], debut + fenetre) - max(v[0], debut)) / (v[1] - v[0]) for v in visages)
        if moins_visible > meilleur + 1e-9:
            meilleur, resultat = moins_visible, debut + fenetre / 2
    return resultat if meilleur < 0.99 else None   # tous entiers : « centre » choisit mieux


def centre(visages, fenetre):
    """Centre de la fenêtre (longueur « fenetre », sur un axe de 0 à 1) qui montre le mieux les visages :
    le plus possible d'entiers, le moins possible de coupés, puis bien centrés.
    visages : (début, fin, marge avant, marge après, poids)."""
    if fenetre >= 1 or not visages:
        return 0.5
    total = sum(v[4] for v in visages)
    meilleur, resultat = None, 0.5
    for i in range(101):
        debut = (1 - fenetre) * i / 100
        fin, note, vus = debut + fenetre, 0.0, []
        for a, b, avant, apres, poids in visages:
            visible = max(0.0, min(b, fin) - max(a, debut)) / (b - a)
            if visible >= 0.99:                      # visage entier ; un peu mieux encore avec ses cheveux
                large_a, large_b = max(0.0, a - avant), min(1.0, b + apres)
                note += poids * (0.8 + 0.2 * (min(large_b, fin) - max(large_a, debut)) / (large_b - large_a))
                vus.append((large_a, large_b))
            elif visible > 0.05:                     # un front ou un menton seul est pire qu'un visage absent
                note += poids * (visible - 0.7)
        if vus:
            milieu = (min(a for a, _ in vus) + max(b for _, b in vus)) / 2
        else:                                        # visage plus grand que le cadre : centrer le plus important
            a, b = max(visages, key=lambda v: v[4])[:2]
            milieu = (a + b) / 2
        note = note / total - 0.25 * abs(milieu - (debut + fin) / 2) / fenetre
        if meilleur is None or note > meilleur + 1e-9:
            meilleur, resultat = note, (debut + fin) / 2
    return resultat


def point(largeur, hauteur, visages, bandes=False):
    """Point [x, y], en pourcentage, sur lequel centrer l'image ; None sans visage.
    visages : [x, y, largeur, hauteur, confiance], en fractions de l'image."""
    gardes = principaux(visages)
    if not gardes:
        return None
    poids = [v[3] ** 0.5 for v in gardes]
    verticaux = [(v[1], v[1] + v[3], CHEVEUX * v[3], MENTON * v[3], p) for v, p in zip(gardes, poids)]
    horizontaux = [(v[0], v[0] + v[2], 0.15 * v[2], 0.15 * v[2], p) for v, p in zip(gardes, poids)]
    # Largeur visible dans un cadre carré, hauteur visible dans une carte 16/9.
    carre = min(1.0, hauteur / largeur)
    return [round(100 * (ensemble(horizontaux, carre) or centre(horizontaux, carre))),
            round(100 * centre(verticaux, HAUT_SANS_BANDES if bandes else largeur * 9 / 16 / hauteur))]


# ---------- Détection (OpenCV) ----------

def fusionner(trouves):
    """Un même visage trouvé à plusieurs échelles ne compte qu'une fois."""
    gardes = []
    for v in sorted(trouves, key=lambda v: -v[4]):
        for g in gardes:
            large = max(0, min(v[0] + v[2], g[0] + g[2]) - max(v[0], g[0]))
            haut = max(0, min(v[1] + v[3], g[1] + g[3]) - max(v[1], g[1]))
            commun = large * haut
            if commun > 0.35 * (v[2] * v[3] + g[2] * g[3] - commun) or commun > 0.7 * min(v[2] * v[3], g[2] * g[3]):
                break
        else:
            gardes.append(v)
    return gardes


def examiner(tache):
    """(clé, largeur, hauteur, visages) d'une image ; la photo est lue à trois échelles."""
    import cv2
    chemin, modele = tache
    cv2.setNumThreads(1)
    image = cv2.imread(str(chemin))
    if image is None:
        return cle(chemin), None
    hauteur, largeur = image.shape[:2]
    grand, trouves, faites = max(largeur, hauteur), [], set()
    for cote in (480, 960, 1600):
        echelle = min(1.0, cote / grand)
        if echelle in faites:
            continue
        faites.add(echelle)
        reduite = cv2.resize(image, None, fx=echelle, fy=echelle, interpolation=cv2.INTER_AREA) if echelle < 1 else image
        h, l = reduite.shape[:2]
        lignes = cv2.FaceDetectorYN.create(str(modele), "", (l, h), 0.6, 0.3, 500).detect(reduite)[1]
        for v in lignes if lignes is not None else []:
            trouves.append([float(v[0]) / l, float(v[1]) / h, float(v[2]) / l, float(v[3]) / h, float(v[-1])])
    return cle(chemin), (largeur, hauteur, fusionner(trouves))


def a_des_bandes(chemin):
    """Affiche 16/9 d'un film 4/3 : bandes noires à gauche et à droite (même règle que SITE.sansBandes)."""
    from PIL import Image
    with Image.open(chemin) as image:
        if abs(image.width / image.height - 16 / 9) > 0.03:
            return False
        petite = image.convert("RGB").resize((32, 18))
    return all(max(petite.getpixel((x, y))) <= 40 for y in range(18) for x in (0, 1, 2, 29, 30, 31))


def images(prive):
    """{clé: fichier à examiner} pour les photos et les films publiés, et {numéro: clé}."""
    fichiers, numeros = {}, {}
    if (prive / "photos.js").is_file():
        for p in lire_js(prive / "photos.js").get("photos", []):
            adresses = p.get("images") or {}
            adresse = adresses.get("web") or adresses.get("miniature")
            if not adresse:
                continue
            k = cle(adresse)
            if k in fichiers:
                sys.exit(f"Deux images portent le même nom court : {k}. Allonger la clé (cle, et SITE.cadrer).")
            fichiers[k] = prive.parent / adresse
            if p.get("numero"):
                numeros[str(p["numero"])] = k
    if (prive / "films.js").is_file():
        for f in lire_js(prive / "films.js").get("films", []):
            if f.get("affiche"):
                fichiers[cle(f["affiche"])] = prive.parent / f["affiche"]
                numeros[str(f["id"])] = cle(f["affiche"])
    return fichiers, numeros


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--prive", type=Path, default=Path(__file__).resolve().parents[1] / "prive")
    p.add_argument("--modele", type=Path, help="modèle YuNet (.onnx)")
    p.add_argument("--tout", action="store_true", help="examiner de nouveau toutes les images")
    p.add_argument("--fixer", action="append", default=[], metavar="NUMÉRO=x,y", help="cadrage choisi à la main")
    args = p.parse_args()
    sortie = args.prive / "cadrages.js"
    ancien = lire_js(sortie) if sortie.is_file() else {}
    fichiers, numeros = images(args.prive)
    # « manuels » : cadrages fixés à la main. « sans » : images examinées où aucun visage n'a été repéré,
    # pour ne pas les reprendre à chaque fois.
    manuels = {k for k in ancien.get("manuels", []) if k in fichiers}
    points = {k: v for k, v in ancien.get("points", {}).items() if k in fichiers and (k in manuels or not args.tout)}
    sans = set() if args.tout else {k for k in ancien.get("sans", []) if k in fichiers}
    for reglage in args.fixer:
        nom, _, xy = reglage.rpartition("=")
        k = numeros.get(nom, cle(nom))
        valeurs = [int(v) for v in xy.split(",") if v.strip().isdigit()]
        if k not in fichiers or len(valeurs) != 2 or max(valeurs) > 100:
            sys.exit(f"Cadrage refusé : {reglage} (attendu : NUMÉRO=x,y, de 0 à 100, pour une image publiée)")
        points[k] = valeurs
        manuels.add(k)
        sans.discard(k)
    a_voir = [(f, args.modele) for k, f in fichiers.items() if k not in points and k not in sans]
    if a_voir and not (args.modele and args.modele.is_file()):
        sys.exit(f"{len(a_voir)} images à examiner : indiquer le modèle de détection avec --modele.")
    with Pool() as groupe:
        for k, r in groupe.imap_unordered(examiner, a_voir, 8):
            if r is None:
                print(f"Image illisible : {fichiers[k]}")
                continue
            trouve = point(*r, bandes=a_des_bandes(fichiers[k]))
            if trouve:
                points[k] = trouve
            else:
                sans.add(k)
    donnees = {"modele": 1, "points": dict(sorted(points.items())), "manuels": sorted(manuels), "sans": sorted(sans)}
    sortie.write_text(PREFIXE + json.dumps(donnees, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"{len(a_voir)} images examinées ; {len(points)} cadrages, {len(sans)} images sans visage repéré → {sortie}")


if __name__ == "__main__":
    main()
