#!/usr/bin/env python3
"""Essais de outils/texte_livre.py (texte du livre pour la lecture) et outils/extraits_livre.py
(passages pour « Au fil ») sur un petit fichier Word fabriqué ici, avec le sommaire fictif
de la famille Ferrer : sommaire du Word ignoré, prologue, pages de partie, numéros et années
des chapitres retirés, italiques, révisions, zones de texte, photos par leur légende,
séparateurs, annexes laissées de côté.

    python3 tests/outils/test_texte_livre.py
"""
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE / "outils"))
import creer_demo_rubriques  # noqa: E402

STYLES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Premierparagraphe"><w:name w:val="Premier paragraphe"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Titre2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Numrochapitre"><w:name w:val="Numéro chapitre"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Lettre"><w:name w:val="Lettre"/><w:basedOn w:val="Normal"/><w:rPr><w:i/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Lgende1"><w:name w:val="Légende1"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="TM2"><w:name w:val="toc 2"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="character" w:styleId="Accentuation"><w:name w:val="Emphasis"/><w:rPr><w:i/></w:rPr></w:style>
</w:styles>"""


def run(texte, italique=False, style_car=None):
    rpr = ""
    if italique or style_car:
        rpr = "<w:rPr>" + (f'<w:rStyle w:val="{style_car}"/>' if style_car else "") + ("<w:i/>" if italique else "") + "</w:rPr>"
    return f'<w:r>{rpr}<w:t xml:space="preserve">{escape(texte)}</w:t></w:r>'


def para(contenu, style=None):
    if not contenu.startswith("<w:"):
        contenu = run(contenu)
    ppr = f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>' if style else ""
    return f"<w:p>{ppr}{contenu}</w:p>"


IMAGE = '<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"/></w:drawing></w:r></w:p>'


def fabriquer_word(chemin):
    livre = creer_demo_rubriques.LIVRE
    corps = [para("Sommaire", "Titre1")]
    for p in livre["parties"]:
        for c in p["chapitres"]:
            corps.append(para(f"{c['titre']}\t{c['page']}", "TM2"))
    corps += [para("Prologue", "Titre1"),
              para("J'écris ces pages pour mes petits-enfants, qui me demandent souvent comment c'était avant.", "Premierparagraphe")]
    for p in livre["parties"]:
        corps += [para(f"Partie {p['numero']}", "Titre1"), para(p["titre"], "Titre1"), para(p["annees"], "Numrochapitre")]
        for c in p["chapitres"]:
            n = c["numero"]
            corps += [para(str(n), "Numrochapitre"), para(c["titre"], "Titre2"), para(c.get("annees", ""), "Numrochapitre")]
            corps.append(para(run(f"Premier paragraphe du chapitre {n}, avec ") + run("un mot en italique", True)
                              + run(" et ") + run("une accentuation", style_car="Accentuation") + run(".")))
            if n == 2:
                corps += [IMAGE, para("P0002", "Lgende1"),
                          para("* * *"),
                          para(run("Texte conservé ") + '<w:del><w:r><w:delText>texte supprimé </w:delText></w:r></w:del>'
                               + '<w:ins><w:r><w:t>texte ajouté</w:t></w:r></w:ins>'),
                          para(run("Ma chère maman,") + '<w:r><w:br/></w:r>' + run("je t'écris de la caserne."), "Lettre"),
                          '<w:p><w:pPr><w:jc w:val="right"/></w:pPr>' + run("Joseph, ton fils", True) + '</w:p>',
                          '<w:p><w:pPr><w:jc w:val="center"/></w:pPr>' + run("Photo prise devant la caserne, en 1943.", True) + '</w:p>',
                          IMAGE, para("P0003 et P0004", "Lgende1")]
            if n == 3:
                corps.append('<w:p><w:r><w:t>Paragraphe avec une zone de texte</w:t></w:r><w:r><w:drawing><w:txbxContent>'
                             + para("Contenu de la zone") + '</w:txbxContent></w:drawing></w:r></w:p>')
            corps.append(para(f"Dernier paragraphe du chapitre {n}, assez long pour être un passage du récit, "
                              "avec des souvenirs de la rue, des voisins, des odeurs de pain le matin et des cris des enfants "
                              "qui couraient jusqu'au port avant l'école, quand nous étions encore tous ensemble à la maison."))
    corps += [para("Annexes", "Titre1"), para("Généalogie", "Titre1"), para("Tableau des familles Ferrer et Soler, à ne pas reprendre.")]
    document = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
                + "".join(corps) + "</w:body></w:document>")
    with zipfile.ZipFile(chemin, "w") as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
        z.writestr("word/document.xml", document)
        z.writestr("word/styles.xml", STYLES)


def lire_js(chemin, variable):
    texte = chemin.read_text(encoding="utf-8")
    debut = texte.index("window." + variable + " = ") + len("window." + variable + " = ")
    return json.loads(texte[debut:texte.rindex(";")])


class TexteDuLivre(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dossier = Path(tempfile.mkdtemp())
        cls.word = cls.dossier / "livre.docx"
        fabriquer_word(cls.word)
        cls.sommaire = cls.dossier / "livre.json"
        cls.sommaire.write_text(json.dumps({"modele": 1, "mode": "prive", **creer_demo_rubriques.LIVRE}), encoding="utf-8")
        sortie = cls.dossier / "livre-texte.js"
        r = subprocess.run([sys.executable, str(RACINE / "outils" / "texte_livre.py"), str(cls.word),
                            "--sommaire", str(cls.sommaire), "--sortie", str(sortie)], capture_output=True, text=True)
        cls.journal = r.stdout + r.stderr
        assert r.returncode == 0, cls.journal
        cls.donnees = lire_js(sortie, "LIVRE_TEXTE")
        cls.chapitres = {c["numero"]: c for c in cls.donnees["chapitres"]}

    def test_tous_les_chapitres_et_le_prologue(self):
        self.assertEqual(sorted(self.chapitres), list(range(0, 13)), self.journal)
        self.assertEqual(self.donnees["mode"], "prive")
        self.assertEqual(self.chapitres[0]["blocs"][0][0], "p")
        self.assertIn("petits-enfants", self.chapitres[0]["blocs"][0][1])

    def test_habillage_retire(self):
        # Ni numéro, ni années, ni « Partie 2 » ou titre de partie dans le texte d'un chapitre
        for c in self.donnees["chapitres"]:
            textes = [json.dumps(b, ensure_ascii=False) for b in c["blocs"]]
            self.assertTrue(textes, c["numero"])
            self.assertFalse(any("Partie " in t or "1923 – 1934" in t for t in textes), c["numero"])
            if c["numero"]:
                self.assertTrue(textes[-1].startswith('["p", "Dernier paragraphe'), (c["numero"], textes[-1]))
        self.assertEqual(self.chapitres[1]["blocs"][0][0], "p")

    def test_italiques(self):
        premier = self.chapitres[1]["blocs"][0][1]
        self.assertIsInstance(premier, list)
        self.assertIn({"i": "un mot en italique"}, premier)
        self.assertIn({"i": "une accentuation"}, premier)

    def test_photos_separateur_lettre_revisions(self):
        blocs = self.chapitres[2]["blocs"]
        types = [b[0] for b in blocs]
        self.assertIn(["photo", ["P0002"]], blocs)
        self.assertIn(["photo", ["P0003", "P0004"]], blocs)
        self.assertIn("s", types)
        self.assertIn("l", types)
        textes = json.dumps(blocs, ensure_ascii=False)
        self.assertIn("Texte conservé texte ajouté", textes)
        self.assertNotIn("supprimé", textes)
        lettre = [b for b in blocs if b[0] == "l"][0]
        self.assertEqual(lettre[1], [{"i": "Ma chère maman,\nje t'écris de la caserne."}])
        self.assertIn(["r", [{"i": "Joseph, ton fils"}]], blocs)
        self.assertIn(["c", [{"i": "Photo prise devant la caserne, en 1943."}]], blocs)

    def test_zone_de_texte_sans_doublon(self):
        textes = json.dumps(self.chapitres[3]["blocs"], ensure_ascii=False)
        self.assertEqual(textes.count("Contenu de la zone"), 1)
        self.assertNotIn("zone de texteContenu", textes)

    def test_annexes_laissees_de_cote(self):
        self.assertNotIn("Tableau des familles", json.dumps(self.chapitres[12]["blocs"], ensure_ascii=False))

    def test_pages_reprises_du_pdf(self):
        # Texte « tiré du PDF » : mêmes caractères, découpage différent, avec les débuts de page
        pdf = json.loads(json.dumps(self.donnees))
        for c in pdf["chapitres"]:
            c["blocs"] = [b for b in c["blocs"] if b[0] != "l"]   # le PDF a perdu la lettre : le reste doit suivre
            premier = c["blocs"][0]
            premier[1] = [{"p": 100 + c["numero"]}] + ([premier[1]] if isinstance(premier[1], str) else premier[1])
            dernier = c["blocs"][-1]
            texte = dernier[1] if isinstance(dernier[1], str) else None
            if texte:
                coupe = texte.index("des odeurs")
                dernier[1] = [texte[:coupe], {"p": 200 + c["numero"]}, texte[coupe:]]
        photo = next(i for i, b in enumerate(pdf["chapitres"][2]["blocs"]) if b == ["photo", ["P0002"]])
        pdf["chapitres"][2]["blocs"].insert(photo, ["page", 300])
        texte_pdf = self.dossier / "texte-pdf.js"
        texte_pdf.write_text("window.LIVRE_TEXTE = " + json.dumps(pdf, ensure_ascii=False) + ";", encoding="utf-8")
        sortie = self.dossier / "livre-texte-pages.js"
        r = subprocess.run([sys.executable, str(RACINE / "outils" / "texte_livre.py"), str(self.word), "--sommaire",
                            str(self.sommaire), "--sortie", str(sortie), "--pages", str(texte_pdf)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("débuts de page reportés", r.stdout)
        donnees = lire_js(sortie, "LIVRE_TEXTE")
        self.assertTrue(donnees.get("pages"))
        ch2 = {c["numero"]: c for c in donnees["chapitres"]}[2]["blocs"]
        self.assertEqual(ch2[0][1][0], {"p": 102})
        self.assertIn(["page", 300], ch2)
        self.assertEqual(ch2[ch2.index(["page", 300]) + 1], ["photo", ["P0002"]])
        self.assertTrue(any(b[0] == "l" for b in ch2), "la structure du Word est gardée")
        dernier = ch2[-1][1]
        self.assertEqual(dernier[1], {"p": 202})
        self.assertTrue(dernier[2].startswith("des odeurs"))

    def test_passages_pour_au_fil(self):
        sortie = self.dossier / "livre-extraits.js"
        r = subprocess.run([sys.executable, str(RACINE / "outils" / "extraits_livre.py"), str(self.word),
                            "--sommaire", str(self.sommaire), "--sortie", str(sortie)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        extraits = lire_js(sortie, "LIVRE_EXTRAITS")["extraits"]
        self.assertGreaterEqual(len(extraits), 12)
        # avec --texte, chaque passage reçoit la page imprimée où il commence
        texte = self.dossier / "texte-pages.js"
        donnees = json.loads(json.dumps(self.donnees))
        for c in donnees["chapitres"]:
            c["blocs"].insert(0, ["page", 500 + c["numero"]])
        texte.write_text("window.LIVRE_TEXTE = " + json.dumps(donnees, ensure_ascii=False) + ";", encoding="utf-8")
        r = subprocess.run([sys.executable, str(RACINE / "outils" / "extraits_livre.py"), str(self.word), "--sommaire",
                            str(self.sommaire), "--sortie", str(sortie), "--texte", str(texte)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        avec_pages = lire_js(sortie, "LIVRE_EXTRAITS")["extraits"]
        self.assertTrue(all(x.get("page") == 500 + x["chapitre"]["numero"] for x in avec_pages), avec_pages[:2])
        self.assertFalse(any("Tableau des familles" in x["texte"] or "\t" in x["texte"] for x in extraits))


if __name__ == "__main__":
    unittest.main(verbosity=2)
