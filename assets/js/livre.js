/* Le livre : le sommaire en tuiles, comme la voix de Mamili (Samuel, 25/12/2026). Toucher une tuile ouvre le chapitre ;
   les trois points mènent à ses photos et à ses extraits audio. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el, E = window.ENREGISTREMENTS;
  var livre = window.LIVRE || { parties: [] };
  var phototheque = window.PHOTOTHEQUE || {};
  var voix = window.VOIX || {};
  var texte = window.LIVRE_TEXTE || {};
  var LECTURE = S.racine + "livre/lire.html";

  S.avis(livre, "Ce sommaire est un exemple fictif : il montre comment la page sera organisée. Le vrai sommaire est réservé à la famille.");
  document.getElementById("livre-titre").textContent = [livre.titre, livre.sous_titre].filter(Boolean).join(", ");

  // Chapitre où la lecture s'était arrêtée sur cet appareil (lecture.js)
  var retenue = null;
  try { retenue = JSON.parse(localStorage.getItem("memoires-lecture-livre") || "null"); } catch (e) { retenue = null; }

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
  // Une photo pour la bannière et pour chaque partie, prise dans ses chapitres (les préférées d'abord)
  var parNumero = {};
  if (S.memeNature(phototheque, livre)) (phototheque.photos || []).forEach(function (p) {
    if (p.numero && !p.retiree && p.images && p.images.miniature) parNumero[p.numero] = p;
  });
  function photoDe(p) {
    var choix = (p.chapitres || []).reduce(function (t, c) { return t.concat(c.photos || []); }, []).map(function (n) { return parNumero[n]; }).filter(Boolean);
    return choix.filter(function (x) { return x.favori; })[0] || choix[0] || null;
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

  // Commencer ou reprendre la lecture, et aller à une page du livre imprimé
  var acces = document.getElementById("lecture-acces");
  if (acces && Object.keys(lisible).length) {
    var premier = Math.min.apply(null, Object.keys(lisible).map(Number));
    var titreDe = function (n) {
      if (n === 0) return "le prologue";
      var trouve = null;
      (livre.parties || []).forEach(function (p) { (p.chapitres || []).forEach(function (c) { if (c.numero === n) trouve = c; }); });
      return trouve ? "chapitre " + n + ", " + trouve.titre : "chapitre " + n;
    };
    var reprendre = retenue && lisible[retenue.chapitre] && (retenue.chapitre !== premier || retenue.position > 0.02);
    var actions = [];
    if (reprendre) actions.push(el("a", { classe: "bouton", href: LECTURE + "#reprendre", texte: "Reprendre : " + titreDe(retenue.chapitre) }));
    actions.push(el("a", { classe: "bouton" + (reprendre ? " bouton--discret" : ""), href: LECTURE + "#chapitre-" + premier, texte: reprendre ? "Lire depuis le début" : "Lire le livre" }));
    // Le livre raconté en images (livre/raconte.html), dès qu'un chapitre a un enregistrement
    if (Object.keys(extraitsParChapitre).length) actions.push(el("a", { classe: "bouton bouton--discret", href: S.racine + "livre/raconte.html", texte: "Écouter le livre en images" }));
    var parties = livre.parties || [];
    var ouverte = parties.filter(function (p) { return (p.chapitres || []).some(function (c) { return retenue && c.numero === retenue.chapitre; }); })[0];
    var couverture = [ouverte].concat(parties).filter(Boolean).map(photoDe).filter(Boolean)[0];
    var tete = document.querySelector("main .tete");
    acces.appendChild(S.affiche({
      niveau: "h1", surtitre: "Livre", titre: tete.querySelector("h1").textContent, detail: tete.querySelector(".resume").textContent, actions: actions,
      image: couverture && S.racine + (couverture.images.web || couverture.images.miniature), fond: couverture && S.racine + couverture.images.miniature,
      alt: couverture ? "Photo " + couverture.numero + " du livre" : ""
    }));
    tete.remove();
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

  // Photo d'un chapitre : la sienne, sinon celle d'un de ses enregistrements, sinon son numéro dans la pochette
  function photoDuChapitre(c) {
    var sienne = photoDe({ chapitres: [c] });
    if (sienne || !S.memeNature(voix, livre)) return sienne;
    return (voix.extraits || []).filter(function (v) { return v.statut !== "exclu" && E.numero(v) === c.numero; }).map(E.photo)
      .filter(function (p) { return p && p.images && p.images.miniature; })[0] || null;
  }

  // o : { id, titre, detail, page, href, photo, numero, liens }
  function tuile(o) {
    var pochette = el("span", { classe: "pochette" }, [
      o.photo ? el("img", { src: S.racine + o.photo.images.miniature, alt: "", loading: "lazy", decoding: "async" })
        : o.numero ? el("span", { classe: "pochette__numero", "aria-hidden": "true", texte: String(o.numero) }) : S.icone("livre")]);
    var ouvrir = el(o.href ? "a" : "span", { classe: "tuile__action" + (o.enCours ? " choisi" : ""), href: o.href }, [
      pochette,
      el("span", { classe: "tuile__textes" }, [
        el("span", { classe: "tuile__titre", texte: o.titre }),
        o.detail ? el("span", { classe: "tuile__detail", texte: o.detail }) : null
      ]),
      o.page ? el("span", { classe: "tuile__duree", texte: "p. " + o.page }) : null
    ]);
    var plus = null, zone = null;
    if (o.liens && o.liens.length) {
      var id = "details-" + o.id;
      zone = el("div", { classe: "tuile__plus-zone", id: id, hidden: "" }, [
        o.page ? el("p", { classe: "meta", texte: "Page " + o.page + " du livre imprimé" }) : null, el("div", { classe: "liens-croises" }, o.liens)]);
      plus = el("button", { type: "button", classe: "tuile__plus", "aria-controls": id, "aria-expanded": "false", "aria-label": "Photos et voix : " + o.titre }, [S.icone("plus")]);
      plus.addEventListener("click", function () { zone.hidden = !zone.hidden; plus.setAttribute("aria-expanded", String(!zone.hidden)); });
    }
    return el("li", { classe: "tuile", id: o.id }, [ouvrir, plus, zone]);
  }
  function lire(n) { return lisible[n] ? LECTURE + "#chapitre-" + n : null; }
  function chapitre(c) {
    var liens = [], ph = photosParChapitre[c.numero], nv = extraitsParChapitre[c.numero];
    if (ph) liens.push(el("a", { href: S.lienPhotos({ chap: ph.libelle }), texte: S.pluriel(ph.nb, "photo", "photos") }));
    if (nv) liens.push(lienVoix(nv, "chapitre-" + c.numero));
    var enCours = !!retenue && retenue.chapitre === c.numero;
    return tuile({ id: "chapitre-" + c.numero, titre: c.titre, page: c.page, href: lire(c.numero), photo: photoDuChapitre(c), numero: c.numero, liens: liens, enCours: enCours,
      detail: ["Chapitre " + c.numero, c.annees, enCours ? "lecture en cours" : ""].filter(Boolean).join(" · ") });
  }

  var sommaire = document.getElementById("sommaire"), sections = [];
  function section(cle, court, id, petit, titre, tuiles) {
    var n = el("section", { classe: "partie-tuiles", id: id }, [
      el("h2", null, [petit ? el("small", { texte: petit }) : null, titre]), el("ul", { classe: "tuiles", role: "list" }, tuiles)]);
    sections.push({ cle: cle, titre: court, n: tuiles.length, noeud: n });
    sommaire.appendChild(n);
  }
  if ((livre.liminaires || []).length) section("avant", "Prologue", null, null, "Avant le premier chapitre", livre.liminaires.map(function (l, i) {
    var prologue = S.normaliser(l.titre) === "prologue", nv = prologue && extraitsParChapitre[0];
    return tuile({ id: prologue ? "chapitre-0" : "liminaire-" + (i + 1), titre: l.titre, page: l.page, href: prologue ? lire(0) : null,
      liens: nv ? [lienVoix(nv, "chapitre-0")] : [] });
  }));
  (livre.parties || []).forEach(function (p) {
    section(String(p.numero), p.titre, "partie-" + p.numero, "Partie " + p.numero + (p.annees ? ", " + p.annees : ""), p.titre, (p.chapitres || []).map(chapitre));
  });
  if (horsLivre) section("hors", "Hors livre", "hors-livre", "Ce que le livre ne raconte pas", "Témoignages hors livre", [
    tuile({ id: "ecouter-hors-livre", titre: "La voix de Mamili", detail: S.pluriel(horsLivre, "extrait de sa voix", "extraits de sa voix"), href: S.racine + "voix/index.html#hors-livre" })
  ]);
  if ((livre.annexes || []).length) section("annexes", "Annexes", null, null, "Annexes", livre.annexes.map(function (a, i) {
    return tuile({ id: "annexe-" + (i + 1), titre: a.titre, page: a.page });
  }));
  if (!sections.length) sommaire.appendChild(el("p", { classe: "vide-rubrique", texte: "Le sommaire n'est pas encore disponible." }));

  // Une partie du livre à la fois, comme pour la voix. Choix et place retrouvés au retour d'un chapitre.
  var garde = S.repere(), choix = garde && garde.page ? garde.page.partie : "", zoneChoix = document.getElementById("choix-partie");
  function choisir(cle) {
    choix = cle;
    sections.forEach(function (s) { s.noeud.hidden = !!cle && s.cle !== cle; });
    Array.prototype.forEach.call(zoneChoix.children, function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-valeur") === cle)); });
  }
  [{ cle: "", titre: "Tout le livre", n: (livre.parties || []).reduce(function (n, p) { return n + (p.chapitres || []).length; }, 0) }].concat(sections).forEach(function (s) {
    var b = el("button", { type: "button", "data-valeur": s.cle }, [s.titre, el("small", { texte: " " + s.n })]);
    b.addEventListener("click", function () { choisir(s.cle); });
    zoneChoix.appendChild(b);
  });
  zoneChoix.hidden = sections.length < 2;
  choisir(sections.some(function (s) { return s.cle === choix; }) ? choix : "");
  S.suivrePage({ cartes: ".tuile", lire: function () { return { partie: choix }; } });

  function montrerCible() {
    var cible = S.ancre();
    if (!cible) return;
    if (cible.closest("[hidden]")) choisir("");
    cible.scrollIntoView({ block: cible.classList.contains("tuile") ? "center" : "start" });
  }
  if (!garde) montrerCible();
  window.addEventListener("hashchange", montrerCible);
})();
