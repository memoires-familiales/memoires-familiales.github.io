/* Le livre : sommaire, avec pour chaque chapitre ses photos et ses extraits audio. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var livre = window.LIVRE || { parties: [] };
  var phototheque = window.PHOTOTHEQUE || {};
  var voix = window.VOIX || {};
  var texte = window.LIVRE_TEXTE || {};
  var LECTURE = S.racine + "livre/lire.html";

  S.avis(livre, "Ce sommaire est un exemple fictif : il montre comment la page sera organisée. Le sommaire du livre de Mamili sera réservé à la famille.");
  document.getElementById("livre-titre").textContent = [livre.titre, livre.sous_titre].filter(Boolean).join(", ");

  function numero(ch) {
    if (!ch) return null;
    if (typeof ch === "object") return ch.numero;
    var m = String(ch).match(/chapitre\s+(\d+)/i);
    return m ? parseInt(m[1], 10) : null;
  }

  // On ne croise que des données de même nature (exemples avec exemples, famille avec famille)
  var photosParChapitre = {};
  if (S.memeNature(phototheque, livre)) {
    (phototheque.photos || []).forEach(function (p) {
      var n = numero(p.chapitre);
      if (p.retiree || n == null) return;
      photosParChapitre[n] = photosParChapitre[n] || { nb: 0, libelle: p.chapitre };
      photosParChapitre[n].nb++;
    });
  }
  // Extraits de la voix par numéro de chapitre (0 = prologue) ; les témoignages hors livre à part
  var extraitsParChapitre = {}, horsLivre = 0;
  if (S.memeNature(voix, livre)) {
    (voix.extraits || []).forEach(function (v) {
      var n = numero(v.chapitre);
      if (n != null && n !== "") extraitsParChapitre[n] = (extraitsParChapitre[n] || 0) + 1;
      else horsLivre++;
    });
  }
  // Chapitres dont le texte est en ligne (prive/livre-texte.js, outils/texte_livre.py)
  var lisible = {};
  if (S.memeNature(texte, livre)) (texte.chapitres || []).forEach(function (c) { if ((c.blocs || []).length) lisible[c.numero] = true; });
  function lienLire(n) {
    return lisible[n] ? el("a", { classe: "lien-lire", href: LECTURE + "#chapitre-" + n, texte: "Lire" }) : null;
  }

  // Commencer ou reprendre la lecture, et aller à une page du livre imprimé
  var acces = document.getElementById("lecture-acces");
  if (acces && Object.keys(lisible).length) {
    var retenue = null;
    try { retenue = JSON.parse(localStorage.getItem("memoires-lecture-livre") || "null"); } catch (e) { retenue = null; }
    var premier = Math.min.apply(null, Object.keys(lisible).map(Number));
    var titreDe = function (n) {
      if (n === 0) return "le prologue";
      var trouve = null;
      (livre.parties || []).forEach(function (p) { (p.chapitres || []).forEach(function (c) { if (c.numero === n) trouve = c; }); });
      return trouve ? "chapitre " + n + ", " + trouve.titre : "chapitre " + n;
    };
    acces.appendChild(el("a", { classe: "bouton", href: LECTURE + "#chapitre-" + premier, texte: "Lire le livre" }));
    if (retenue && lisible[retenue.chapitre] && (retenue.chapitre !== premier || retenue.position > 0.02)) {
      acces.appendChild(el("a", { classe: "bouton bouton--discret", href: LECTURE + "#reprendre", texte: "Reprendre : " + titreDe(retenue.chapitre) }));
    }
    // Le livre raconté en images (livre/raconte.html), dès qu'un chapitre a un enregistrement
    if (Object.keys(extraitsParChapitre).length) acces.appendChild(el("a", { classe: "bouton bouton--discret", href: S.racine + "livre/raconte.html", texte: "Écouter le livre en images" }));
    var champ = el("input", { type: "number", inputmode: "numeric", min: "1", max: "999", id: "page-livre", placeholder: "349" });
    var formulaire = el("form", null, [el("label", { "for": "page-livre", texte: "Aller à la page" }), champ, el("button", { type: "submit", texte: "Aller" })]);
    formulaire.addEventListener("submit", function (e) {
      e.preventDefault();
      var page = parseInt(champ.value, 10);
      if (page > 0) location.href = LECTURE + "#page-" + page;
    });
    acces.appendChild(formulaire);
    acces.hidden = false;
  }

  function lienVoix(n, ancre) {
    return el("a", { href: S.racine + "voix/index.html#" + ancre, texte: S.pluriel(n, "extrait de sa voix", "extraits de sa voix") });
  }

  // À droite des points de conduite : la page si elle est connue, sinon les années
  function ligne(numeroAffiche, titre, page, annees) {
    var droite = page ? "p. " + page : annees || "";
    return el("div", { classe: droite ? "ligne" : "ligne ligne--seule" }, [
      numeroAffiche != null ? el("span", { classe: "numero", texte: String(numeroAffiche) }) : null,
      el("span", { classe: "titre-chapitre", texte: titre }),
      droite ? el("span", { classe: "page-livre", texte: droite }) : null
    ]);
  }

  function chapitre(c) {
    var liens = [lienLire(c.numero)].filter(Boolean);
    var ph = photosParChapitre[c.numero];
    if (ph) liens.push(el("a", { href: S.lienPhotos({ chap: ph.libelle }), texte: S.pluriel(ph.nb, "photo", "photos") }));
    else if ((c.photos || []).length) liens.push(el("span", { texte: S.pluriel(c.photos.length, "photo dans le livre", "photos dans le livre") }));
    if (c.page && c.annees) liens.splice(liens.length && liens[0].className === "lien-lire" ? 1 : 0, 0, el("span", { texte: c.annees }));
    var nv = extraitsParChapitre[c.numero];
    if (nv) liens.push(lienVoix(nv, "chapitre-" + c.numero));
    return el("div", { classe: "chapitre", id: "chapitre-" + c.numero }, [
      ligne(c.numero, c.titre, c.page, c.annees),
      liens.length ? el("div", { classe: "liens-croises" }, liens) : null
    ]);
  }

  var sommaire = document.getElementById("sommaire");
  (livre.liminaires || []).forEach(function (l, i) {
    var prologue = S.normaliser(l.titre) === "prologue";
    var nv = prologue && extraitsParChapitre[0];
    var liensProl = [prologue ? lienLire(0) : null, nv ? lienVoix(nv, "chapitre-0") : null].filter(Boolean);
    sommaire.appendChild(el("div", { classe: "liminaire", id: prologue ? "chapitre-0" : "liminaire-" + (i + 1) }, [
      ligne(null, l.titre, l.page),
      liensProl.length ? el("div", { classe: "liens-croises" }, liensProl) : null
    ]));
  });
  (livre.parties || []).forEach(function (p) {
    var bloc = el("section", { classe: "partie", id: "partie-" + p.numero, "aria-label": "Partie " + p.numero + ", " + p.titre }, [
      el("h2", null, [
        el("small", { texte: "Partie " + p.numero + (p.annees ? ", " + p.annees : "") }),
        el("span", { classe: "titre-partie", texte: p.titre }),
        p.page ? el("span", { classe: "page-livre", texte: "p. " + p.page }) : null
      ])
    ]);
    (p.chapitres || []).forEach(function (c) { bloc.appendChild(chapitre(c)); });
    sommaire.appendChild(bloc);
  });
  if (horsLivre) {
    sommaire.appendChild(el("section", { classe: "partie partie--hors-livre", id: "hors-livre", "aria-label": "Témoignages hors livre" }, [
      el("h2", null, [el("small", { texte: "Ce que le livre ne raconte pas" }), el("span", { classe: "titre-partie", texte: "Témoignages hors livre" })]),
      el("div", { classe: "liens-croises" }, [lienVoix(horsLivre, "hors-livre")])
    ]));
  }
  if ((livre.annexes || []).length) {
    var annexes = el("section", { classe: "partie", "aria-label": "Annexes" }, [el("h2", { texte: "Annexes" })]);
    livre.annexes.forEach(function (a, i) {
      annexes.appendChild(el("div", { classe: "liminaire", id: "annexe-" + (i + 1) }, [ligne(null, a.titre, a.page)]));
    });
    sommaire.appendChild(annexes);
  }
  if (!sommaire.children.length) sommaire.appendChild(el("p", { classe: "vide-rubrique", texte: "Le sommaire n'est pas encore disponible." }));

  var cible = S.ancre();
  if (cible) cible.scrollIntoView();
})();
