/* Accueil de l'espace famille (choix de Samuel du 4/12/2026).
   En tête, « Au fil des souvenirs » : une photo, un extrait de la voix de Mamili et un passage du
   livre tirés au hasard à chaque visite. Sur tablette et téléphone, seul le premier souvenir est
   montré, en grand ; sur ordinateur, les trois côte à côte, avec « Reprendre la lecture » et
   « Photos à préciser » sur le côté. Puis les rubriques, avec leur nombre d'éléments. */
(function () {
  "use strict";

  var S = window.SITE, el = S.el;
  var zone = document.getElementById("accueil-fil");
  if (!zone) return;

  var PHOTOS = window.PHOTOTHEQUE || { photos: [] };
  var photos = PHOTOS.photos || [];
  var I = PHOTOS.mode === "demo" ? null : window.IDENTITES;
  var voix = (window.VOIX && window.VOIX.extraits) || [];
  var livre = window.LIVRE || {};
  var extraits = ((window.LIVRE_EXTRAITS || {}).extraits || []).filter(function (x) { return x.texte; });
  var recettes = (window.RECETTES || {}).recettes || [];
  var films = (window.FILMS || {}).films || [];
  var racine = S.racine;

  // Pictogrammes des tuiles et des liens
  Array.prototype.forEach.call(document.querySelectorAll(".accueil--famille [data-icone]"), function (n) {
    n.insertBefore(S.icone(n.getAttribute("data-icone")), n.firstChild);
  });

  /* ---------- Outils ---------- */

  function nombre(n) { return n.toLocaleString("fr-FR"); }
  function couper(texte, n) {
    texte = String(texte || "").replace(/\s+/g, " ").trim();
    if (texte.length <= n) return texte;
    var t = texte.slice(0, n);
    var fin = Math.max(t.lastIndexOf(". "), t.lastIndexOf(" ; "), t.lastIndexOf(", "));
    t = fin > n * 0.6 ? t.slice(0, fin) : t.slice(0, t.lastIndexOf(" "));
    return t.replace(/[\s,;:.]+$/, "") + "…";
  }
  function nomCourt(nom) {
    var m = /\(([^)]+)\)\s*$/.exec(nom);
    return m ? m[1].split(/\s*;\s*/)[0] : nom;
  }
  function listeNoms(noms) {
    noms = noms.map(nomCourt);
    if (noms.length > 4) return noms.slice(0, 4).join(", ") + " et " + S.pluriel(noms.length - 4, "autre personne", "autres personnes");
    return noms.length < 2 ? (noms[0] || "") : noms.slice(0, -1).join(", ") + " et " + noms[noms.length - 1];
  }
  function auHasard(liste) { return liste.length ? liste[Math.floor(Math.random() * liste.length)] : null; }
  function numeroChapitre(ch) {
    if (ch == null) return null;
    if (typeof ch === "object") return ch.numero;
    var m = /chapitre\s+(\d+)/i.exec(String(ch));
    return m ? +m[1] : (/prologue/i.test(ch) ? 0 : null);
  }

  var chapitres = {};
  (livre.liminaires || []).forEach(function (l) {
    if (/prologue/i.test(l.titre)) chapitres[0] = { numero: 0, titre: l.titre, page: l.page, photos: [] };
  });
  (livre.parties || []).forEach(function (p) {
    (p.chapitres || []).forEach(function (c) { chapitres[c.numero] = { numero: c.numero, titre: c.titre, page: c.page, photos: c.photos || [] }; });
  });
  var nbChapitres = Object.keys(chapitres).filter(function (k) { return +k > 0; }).length;
  var parNumero = {};
  photos.forEach(function (p) { if (p.numero) parNumero[p.numero] = p; });
  function image(p, grande) { return p && p.images ? racine + ((grande && p.images.web) || p.images.miniature || p.images.web) : ""; }
  function fichePhoto(p) { return racine + "phototheque/index.html#" + encodeURIComponent(p.numero || p.id); }

  /* ---------- Les souvenirs du jour ---------- */

  function genre(icone, texte) { return el("p", { classe: "souvenir__genre" }, [S.icone(icone), texte]); }
  function actions(liste) { return el("p", { classe: "souvenir__actions" }, liste.filter(Boolean)); }
  // Sur tablette, le premier souvenir porte le titre de la rubrique et l'invitation à continuer
  function une() {
    return [
      el("p", { classe: "souvenir__une", texte: "Au fil des souvenirs" }),
      el("p", { classe: "souvenir__explication", texte: "Une photo, la voix de Mamili, une recette, un passage du livre : un souvenir pris au hasard, différent à chaque visite." })
    ];
  }
  var autresSouvenirs = el("a", { classe: "bouton souvenir__suite", href: racine + "au-fil/index.html", texte: "Voir d’autres souvenirs" });

  function souvenirPhoto(premier) {
    var avecImage = photos.filter(function (p) { return p.images && (p.images.web || p.images.miniature); });
    var belles = avecImage.filter(function (p) { return p.date && p.date.annee && (p.personnes || []).length; });
    var p = auHasard(belles.filter(function (x) { return x.favori; })) || auHasard(belles) || auHasard(avecImage);
    if (!p) return null;
    var noms = I ? I.noms(p.personnes || []) : (p.personnes || []);
    var ville = p.lieu && (p.lieu.ville || p.lieu.pays) ? (p.lieu.ville || p.lieu.pays) : "";
    var titre = (p.date && p.date.annee ? p.date.libelle : "Une photo de famille") + (ville ? ", " + ville : "");
    var img = el("img", { src: image(p, true), alt: "Photo " + (p.numero || "") + (noms.length ? " : " + listeNoms(noms) : ""), decoding: "async" });
    var visuel = el("a", { classe: "souvenir__visuel", href: fichePhoto(p), tabindex: "-1", "aria-hidden": "true" }, [img]);
    var article;
    img.addEventListener("error", function () { visuel.remove(); if (article) article.classList.add("sans-visuel"); });
    return article = el("article", { classe: "souvenir souvenir--photo" }, [
      visuel,
      el("div", { classe: "souvenir__corps" }, (premier ? une() : []).concat([
        genre("phototheque", "Photo"),
        el("h3", { classe: "souvenir__titre", texte: titre }),
        noms.length ? el("p", { classe: "souvenir__texte", texte: listeNoms(noms) }) : (p.inconnus ? el("p", { classe: "souvenir__texte", texte: S.pluriel(p.inconnus, "personne à reconnaître", "personnes à reconnaître") }) : null),
        actions([el("a", { classe: "bouton bouton--discret", href: fichePhoto(p), texte: "Voir la photo" }), premier ? autresSouvenirs : null])
      ]))
    ]);
  }

  function souvenirVoix(premier) {
    var v = auHasard(voix.filter(function (x) { return x.audio && x.resume; })) || auHasard(voix.filter(function (x) { return x.resume; }));
    if (!v) return null;
    var n = numeroChapitre(v.chapitre);
    var c = n != null ? chapitres[n] : null;
    return el("article", { classe: "souvenir souvenir--voix" }, [
      el("div", { classe: "souvenir__corps" }, (premier ? une() : []).concat([
        genre("voix", "La voix de Mamili"),
        el("h3", { classe: "souvenir__titre", texte: v.titre }),
        el("p", { classe: "souvenir__texte", texte: couper(v.resume, 170) }),
        v.audio ? el("audio", { controls: "", preload: "none", src: racine + v.audio, "data-duree": v.duree || null }) : null,
        el("p", { classe: "souvenir__infos", texte: [c ? (n === 0 ? c.titre : "Chapitre " + n) : "Hors du livre", v.duree].filter(Boolean).join(", ") }),
        actions([el("a", { classe: "bouton bouton--discret", href: racine + "voix/index.html#" + encodeURIComponent(v.id), texte: "Lire la transcription" }), premier ? autresSouvenirs : null])
      ]))
    ]);
  }

  function souvenirLivre(premier) {
    var x = auHasard(extraits);
    var n, c, citation, lienLire;
    if (x) {
      n = numeroChapitre(x.chapitre);
      c = chapitres[n] || (typeof x.chapitre === "object" ? x.chapitre : { numero: n, titre: "" });
      citation = el("blockquote", { classe: "souvenir__citation", texte: couper(x.texte, 190) });
      var debut = String(x.texte).split(/\n/)[0].slice(0, 80);
      lienLire = el("a", { classe: "bouton bouton--discret", href: racine + "livre/lire.html#chapitre-" + n + "&passage=" + encodeURIComponent(debut), texte: "Lire la suite" });
    } else {
      c = auHasard(Object.keys(chapitres).map(function (k) { return chapitres[k]; }));
      if (!c) return null;
      n = c.numero;
      lienLire = el("a", { classe: "bouton bouton--discret", href: racine + "livre/index.html#chapitre-" + n, texte: "Voir le chapitre" });
    }
    return el("article", { classe: "souvenir souvenir--livre" }, [
      el("div", { classe: "souvenir__corps" }, (premier ? une() : []).concat([
        genre("livre", n === 0 ? "Le livre, prologue" : "Le livre, chapitre " + n),
        el("h3", { classe: "souvenir__titre", texte: c.titre || "Le livre de Mamili" }),
        citation || null,
        actions([lienLire, premier ? autresSouvenirs : null])
      ]))
    ]);
  }

  // Une photo d'abord (le souvenir mis en avant sur tablette), puis la voix et le livre
  var fabriques = [souvenirPhoto, souvenirVoix, souvenirLivre];
  var montres = 0;
  fabriques.forEach(function (f) {
    var carte = null;
    try { carte = f(montres === 0); } catch (e) { carte = null; }
    if (carte) { zone.appendChild(carte); montres++; }
  });
  if (!montres) {
    zone.appendChild(el("p", { classe: "vide-rubrique" }, ["Les souvenirs arriveront avec les photos et les enregistrements. ",
      el("a", { href: racine + "au-fil/index.html", texte: "Ouvrir le fil" })]));
  }

  /* ---------- Reprendre la lecture ---------- */

  var retenue = null;
  try { retenue = JSON.parse(localStorage.getItem("memoires-lecture-livre") || "null"); } catch (e) { retenue = null; }
  var chapitreRetenu = retenue && chapitres[retenue.chapitre] ? chapitres[retenue.chapitre] : null;
  var boutonLivre = document.getElementById("accueil-reprendre-livre");
  if (chapitreRetenu && boutonLivre) {
    boutonLivre.textContent = chapitreRetenu.numero === 0 ? "Reprendre au prologue" : "Reprendre au chapitre " + chapitreRetenu.numero;
    boutonLivre.href = racine + "livre/lire.html#reprendre";
  }
  var carteReprendre = document.getElementById("accueil-reprendre");
  if (carteReprendre && nbChapitres) {
    var illustration = chapitreRetenu ? (chapitreRetenu.photos || []).map(function (num) { return parNumero[num]; }).filter(Boolean)[0] : null;
    carteReprendre.appendChild(genre("livre", chapitreRetenu ? "Reprendre la lecture" : "Le livre de Mamili"));
    carteReprendre.appendChild(el("div", { classe: "accueil-reprendre" }, [
      illustration ? el("img", { src: image(illustration), alt: "" }) : null,
      el("div", null, chapitreRetenu ? [
        el("small", { texte: (chapitreRetenu.numero === 0 ? "Prologue" : "Chapitre " + chapitreRetenu.numero) + (chapitreRetenu.page ? ", page " + chapitreRetenu.page : "") }),
        el("b", { texte: chapitreRetenu.titre })
      ] : [el("b", { texte: S.pluriel(nbChapitres, "chapitre", "chapitres") + " à lire en ligne, avec les photos et la voix de Mamili" })])
    ]));
    carteReprendre.appendChild(el("p", { classe: "souvenir__actions" }, [
      el("a", { classe: "bouton", href: racine + (chapitreRetenu ? "livre/lire.html#reprendre" : "livre/lire.html"), texte: chapitreRetenu ? "Reprendre" : "Lire le livre" })
    ]));
    carteReprendre.hidden = false;
  }

  /* ---------- Photos à préciser (mêmes règles que les filtres de la photothèque) ---------- */

  var carte = document.getElementById("accueil-preciser");
  if (carte && photos.length) {
    var visages = photos.filter(function (p) { return p.a_identifier; }).length;
    var sansDate = photos.filter(function (p) { return !(p.date && p.date.annee); }).length;
    var sansLieu = photos.filter(function (p) { return !(p.lieu && [p.lieu.pays, p.lieu.ville, p.lieu.precis].some(function (v) { return String(v || "").trim(); })); }).length;
    var lignes = [["visage", "Visages à reconnaître", visages, "id"], ["calendrier", "Dates à retrouver", sansDate, "sans-date"], ["lieu", "Lieux à retrouver", sansLieu, "sans-lieu"]]
      .filter(function (l) { return l[2] > 0; });
    if (lignes.length) {
      carte.appendChild(genre("visage", "Photos à préciser"));
      carte.appendChild(el("p", { classe: "souvenir__texte", texte: "Vous pouvez aider à les compléter :" }));
      carte.appendChild(el("ul", { classe: "accueil-preciser", role: "list" }, lignes.map(function (l) {
        var param = {}; param[l[3]] = "1";
        return el("li", null, [el("a", { href: S.lienPhotos(param) }, [S.icone(l[0]), el("span", { texte: l[1] }), el("span", { classe: "accueil-preciser__nombre", texte: nombre(l[2]) })])]);
      })));
      carte.hidden = false;
    }
  }

  /* ---------- Nombre d'éléments de chaque rubrique ---------- */

  var comptes = {
    chapitres: nbChapitres ? S.pluriel(nbChapitres, "chapitre", "chapitres") : "",
    photos: photos.length ? nombre(photos.length) + (photos.length > 1 ? " photos" : " photo") : "",
    voix: voix.length ? S.pluriel(voix.length, "extrait", "extraits") : "",
    recettes: recettes.length ? S.pluriel(recettes.length, "recette", "recettes") : "",
    films: films.length ? S.pluriel(films.length, "film", "films") : ""
  };
  Array.prototype.forEach.call(document.querySelectorAll(".accueil--famille [data-compte]"), function (n) {
    var texte = comptes[n.getAttribute("data-compte")];
    if (texte) n.textContent = texte;
  });
})();
