#!/usr/bin/env python3
"""Essais de outils/catalogue_voix.py : les transcriptions des enregistrements, réservées à l'administrateur
(décision de Samuel, V2), ne restent jamais dans les données envoyées aux membres.

    python3 tests/outils/test_catalogue_voix.py
"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE / "outils"))
import catalogue_voix  # noqa: E402

DONNEES = {"modele": 2, "extraits": [
    {"id": "v01", "titre": "Le port", "resume": "Un souvenir du port.", "transcription": "MOTSECRET un",
     "note_transcription": "MOTSECRET deux", "notes": "MOTSECRET trois",
     "divergences": ["Le livre dit 1932.", "La transcription hésite : MOTSECRET quatre."]},
    {"id": "v02", "titre": "La cuisine", "resume": "Une recette."}],
    "exclusions": [{"id": "v03", "titre": "MOTSECRET écarté", "source": "", "motif": "MOTSECRET cinq"}]}


class Transcriptions(unittest.TestCase):
    def verifier(self, public, reserve):
        self.assertNotIn("MOTSECRET", public)
        self.assertIn("Un souvenir du port.", public)
        self.assertIn("Le livre dit 1932.", public)
        for mot in ("un", "deux", "trois", "quatre"):
            self.assertIn("MOTSECRET " + mot, reserve)
        self.assertNotIn("v02", reserve)

    def test_separer(self):
        public, reserve = catalogue_voix.separer_transcriptions(DONNEES)
        self.verifier(json.dumps(public, ensure_ascii=False), json.dumps(reserve, ensure_ascii=False))
        self.assertIn("transcription", DONNEES["extraits"][0], "les données d'origine ne changent pas")

    def test_ecrire_voix(self):
        with tempfile.TemporaryDirectory() as d:
            prive = Path(d)
            catalogue_voix.ecrire_voix(prive, DONNEES)
            self.verifier((prive / "voix.js").read_text(encoding="utf-8"), (prive / "voix-transcriptions.js").read_text(encoding="utf-8"))

    def test_fichier_deja_publie(self):
        with tempfile.TemporaryDirectory() as d:
            prive = Path(d)
            (prive / "voix.js").write_text("/* essai */\nwindow.VOIX = " + json.dumps(DONNEES, ensure_ascii=False) + ";\n", encoding="utf-8")
            commande = [sys.executable, str(RACINE / "outils/catalogue_voix.py"), "--separer-transcriptions", "--prive", d]
            subprocess.run(commande, check=True, capture_output=True)
            self.verifier((prive / "voix.js").read_text(encoding="utf-8"), (prive / "voix-transcriptions.js").read_text(encoding="utf-8"))
            # relancé par erreur : refus, et les transcriptions ne sont pas effacées
            self.assertNotEqual(subprocess.run(commande, capture_output=True).returncode, 0)
            self.assertIn("MOTSECRET un", (prive / "voix-transcriptions.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
