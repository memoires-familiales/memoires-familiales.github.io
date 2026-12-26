/* Le livre « Sur le chemin de Compostelle » (Samuel, 26/12/2026).
   - livre/compostelle.html : le sommaire, un jour de marche par tuile, et la carte du chemin ;
   - livre/compostelle-lire.html : prépare window.LIVRE_OUVERT, que lecture.js affiche comme le livre de Mamili.
   Données : window.COMPOSTELLE (étapes, noms des photos) et window.COMPOSTELLE_TEXTE (texte), dans prive/.
   Ses photos sont propres au livre (prive/compostelle/) : elles n'entrent pas dans la photothèque. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var C = window.COMPOSTELLE || {}, NOM = S.livres[1].nom;
  var CLE = "memoires-lecture-compostelle", LECTURE = S.racine + "livre/compostelle-lire.html";
  var etapes = C.chapitres || [], dossier = C.images || "";

  function image(n, mini) { return n && dossier ? S.racine + dossier + n + (mini ? "-mini" : "") + ".jpg" : null; }
  function carte() {
    return el("a", { href: S.racine + dossier + C.carte, target: "_blank", rel: "noopener", title: "Agrandir la carte" }, [
      el("img", { src: S.racine + dossier + C.carte, alt: "Carte du chemin, des Pyrénées à Santiago", loading: "lazy", decoding: "async" })]);
  }

  /* ---------- Lecture ---------- */

  if (document.getElementById("lecture")) {
    var photos = {};
    Object.keys(C.tailles || {}).forEach(function (n) {
      photos[n] = { numero: n, images: { web: dossier + n + ".jpg", miniature: dossier + n + "-mini.jpg" }, largeur: C.tailles[n][0], hauteur: C.tailles[n][1] };
    });
    window.LIVRE_OUVERT = {
      id: "compostelle", nom: NOM, cle: CLE, sommaire: "compostelle.html", livre: { mode: C.mode }, texte: window.COMPOSTELLE_TEXTE || {}, ordre: etapes, photos: photos,
      carte: C.carte ? function () { return el("section", { classe: "carte-chemin" }, [el("h2", { texte: "La carte du chemin" }), carte()]); } : null
    };
    return;
  }

  /* ---------- Sommaire ---------- */

  var sommaire = document.getElementById("sommaire-compostelle");
  if (!sommaire) return;
  S.avis(C, "Ce sommaire est un exemple fictif : il montre comment la page sera organisée. Le vrai sommaire est réservé à la famille.");
  document.getElementById("livre-titre").textContent = C.sous_titre || "";
  if (!etapes.length) { sommaire.appendChild(el("p", { classe: "vide-rubrique", texte: "Ce livre n'est pas encore disponible." })); return; }

  var retenue = null;
  try { retenue = JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { retenue = null; }
  var enCours = retenue && etapes.filter(function (c) { return c.numero === retenue.chapitre; })[0];
  var commence = enCours && (enCours !== etapes[0] || retenue.position > 0.02);

  var tete = document.querySelector("main .tete"), acces = document.getElementById("lecture-acces");
  var couverture = C.affiche || etapes.reduce(function (t, c) { return t.concat(c.photos || []); }, [])[0];
  acces.appendChild(S.affiche({
    niveau: "h1", surtitre: "Livre", titre: tete.querySelector("h1").textContent, detail: tete.querySelector(".resume").textContent,
    image: image(couverture), fond: image(couverture, true), alt: couverture ? "Photo du livre" : "",
    actions: [
      commence ? el("a", { classe: "bouton", href: LECTURE + "#reprendre", texte: "Reprendre : " + (enCours.nom ? enCours.nom + ", " : "") + enCours.titre }) : null,
      el("a", { classe: "bouton" + (commence ? " bouton--discret" : ""), href: LECTURE + "#chapitre-" + etapes[0].numero, texte: commence ? "Lire depuis le début" : "Lire le livre" })
    ].filter(Boolean)
  }));
  tete.remove();
  acces.hidden = false;

  if (C.carte) {
    var zone = document.getElementById("carte-chemin");
    zone.appendChild(carte());
    zone.hidden = false;
  }

  function tuile(c) {
    var photo = image((c.photos || [])[0], true), courant = enCours === c;
    return el("li", { classe: "tuile", id: "chapitre-" + c.numero }, [
      el("a", { classe: "tuile__action" + (courant ? " choisi" : ""), href: LECTURE + "#chapitre-" + c.numero }, [
        el("span", { classe: "pochette" }, [photo ? el("img", { src: photo, alt: "", loading: "lazy", decoding: "async" })
          : c.nom ? el("span", { classe: "pochette__numero", "aria-hidden": "true", texte: String(c.numero) }) : S.icone("livre")]),
        el("span", { classe: "tuile__textes" }, [
          el("span", { classe: "tuile__titre", texte: c.titre }),
          el("span", { classe: "tuile__detail", texte: [c.nom, c.date, c.distance, courant ? "lecture en cours" : ""].filter(Boolean).join(" · ") })
        ])
      ])
    ]);
  }
  // Avant de partir, les jours de marche, puis l'après : l'ordre du livre
  var premier = etapes.findIndex(function (c) { return c.nom; }), dernier = etapes.length - 1;
  while (dernier > premier && !etapes[dernier].nom) dernier--;
  [["Avant de partir", etapes.slice(0, premier)], ["Les jours de marche", etapes.slice(premier, dernier + 1)], ["Après le chemin", etapes.slice(dernier + 1)]].forEach(function (p) {
    if (p[1].length) sommaire.appendChild(el("section", { classe: "partie-tuiles" }, [el("h2", { texte: p[0] }), el("ul", { classe: "tuiles", role: "list" }, p[1].map(tuile))]));
  });
  S.suivrePage({ cartes: ".tuile" });
})();
