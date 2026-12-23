#!/usr/bin/env python3
"""Essais de outils/cadrer_photos.py : le point de centrage des miniatures, à partir de visages donnés.
La détection (OpenCV) n'est pas essayée ici.

    python3 tests/outils/test_cadrer_photos.py
"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE / "outils"))
import cadrer_photos as outil  # noqa: E402


def fenetre(point, longueur):
    """Partie visible (début, fin) sur un axe, pour un centre en pourcentage."""
    debut = min(max(point / 100 - longueur / 2, 0), 1 - longueur)
    return debut, debut + longueur


class Cadrage(unittest.TestCase):
    def test_portrait_en_pied(self):
        # Photo en hauteur, visage tout en haut : la carte 16/9 montre le visage entier.
        x, y = outil.point(1000, 1500, [[0.4, 0.06, 0.12, 0.08, 0.95]])
        debut, fin = fenetre(y, 0.375)
        self.assertLessEqual(debut, 0.06)
        self.assertGreaterEqual(fin, 0.14)
        self.assertEqual(x, 50)          # toute la largeur est visible

    def test_groupe_en_largeur(self):
        # Photo en largeur, visages à droite : le cadre carré va vers eux.
        x, _ = outil.point(1500, 1000, [[0.62, 0.3, 0.08, 0.12, 0.9], [0.8, 0.3, 0.08, 0.12, 0.9]])
        debut, fin = fenetre(x, 2 / 3)
        self.assertLessEqual(debut, 0.62)
        self.assertGreaterEqual(fin, 0.88)

    def test_personne_n_est_oublie(self):
        # Couple trop écarté pour deux visages entiers dans un carré : on garde les deux, un peu coupés.
        x, _ = outil.point(1500, 1000, [[0.08, 0.3, 0.2, 0.3, 0.95], [0.66, 0.3, 0.2, 0.3, 0.95]])
        debut, fin = fenetre(x, 2 / 3)
        self.assertGreater((0.28 - debut) / 0.2, 0.6)
        self.assertGreater((fin - 0.66) / 0.2, 0.6)
        # Vraiment trop loin : un visage entier plutôt que deux moitiés.
        x, _ = outil.point(2000, 1000, [[0.05, 0.3, 0.15, 0.3, 0.95], [0.75, 0.3, 0.15, 0.3, 0.95]])
        debut, fin = fenetre(x, 0.5)
        self.assertTrue(debut <= 0.05 or fin >= 0.9)

    def test_visage_plus_grand_que_le_cadre(self):
        _, y = outil.point(1000, 1500, [[0.1, 0.2, 0.8, 0.6, 0.95]])
        self.assertAlmostEqual(y, 50, delta=2)

    def test_visages_douteux_ou_lointains(self):
        self.assertIsNone(outil.point(1000, 1500, []))
        self.assertIsNone(outil.point(1000, 1500, [[0.4, 0.8, 0.1, 0.1, 0.4]]))
        seul = outil.point(1000, 1500, [[0.4, 0.1, 0.3, 0.2, 0.95]])
        self.assertEqual(seul, outil.point(1000, 1500, [[0.4, 0.1, 0.3, 0.2, 0.95], [0.1, 0.9, 0.03, 0.02, 0.95]]))

    def test_cle(self):
        self.assertEqual(outil.cle("prive/images/web/0a1b2c3d-0000-4000-8000-000000000000.jpg"), "0A1B2C3D")
        self.assertEqual(outil.cle("prive/films/DVD009-S001.jpg"), "DVD009-S001")

    def test_cadrage_fixe_a_la_main(self):
        with tempfile.TemporaryDirectory() as dossier:
            prive = Path(dossier) / "prive"
            prive.mkdir()
            photos = {"photos": [{"numero": "P-1", "images": {"web": "prive/images/web/0a1b2c3d-0000.jpg"}}]}
            (prive / "photos.js").write_text("window.PHOTOTHEQUE = " + json.dumps(photos) + ";", encoding="utf-8")
            commande = [sys.executable, str(RACINE / "outils/cadrer_photos.py"), "--prive", str(prive)]
            subprocess.run(commande + ["--fixer", "P-1=50,20"], check=True, capture_output=True)
            subprocess.run(commande + ["--tout"], check=True, capture_output=True)   # gardé, rien à examiner
            self.assertEqual(outil.lire_js(prive / "cadrages.js"),
                             {"modele": 1, "points": {"0A1B2C3D": [50, 20]}, "manuels": ["0A1B2C3D"], "sans": []})
            refus = subprocess.run(commande + ["--fixer", "P-9=50,20"], capture_output=True, text=True)
            self.assertNotEqual(refus.returncode, 0)


if __name__ == "__main__":
    unittest.main()
