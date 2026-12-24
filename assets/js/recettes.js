/* Carnet de recettes. Les fiches et leurs images sont chargées depuis l’espace famille. */
(function () {
  "use strict";

  var S = window.SITE, el = S.el;
  var carnet = window.RECETTES || { categories: [], recettes: [] };
  var recherche = document.getElementById("q-recettes");
  var I = window.IDENTITES;
  var sansAttribution = "Recette de famille";
  var choix = { etat: "cuisiner", type: "", personne: "" };
  var compteur = document.getElementById("compte-recettes");
  var liste = document.getElementById("liste-recettes");
  var fiches = carnet.recettes.map(function (r) {
    var noms = I.noms(r.personnes || [r.personne]);
    return {
      noms: noms.length ? noms : [sansAttribution],
      recette: r,
      complete: !!(r.ingredients && r.ingredients.length && r.preparation && r.preparation.length),
      index: normaliser([r.titre, r.alias, noms.flatMap(I.variantes), r.origine, r.ingredients].flat().join(" "))
    };
  });

  function normaliser(texte) {
    return S.normaliser(texte).replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[^a-z0-9]+/g, " ").trim();
  }

  // Choix par boutons : ce qu'on peut cuisiner, la catégorie, de qui vient la recette
  function boutons(id, cle, valeurs) {
    var zone = document.getElementById(id);
    valeurs.forEach(function (v) {
      var b = el("button", { type: "button", "data-valeur": v[0], "aria-pressed": String(choix[cle] === v[0]) }, [v[1], v[2] ? el("small", { texte: " " + v[2] }) : null]);
      b.addEventListener("click", function () { choisir(cle, v[0]); });
      zone.appendChild(b);
    });
  }
  var ZONES = { etat: "etat-recettes", type: "type-recettes", personne: "personne-recettes" };
  function choisir(cle, valeur) {
    choix[cle] = valeur;
    Array.prototype.forEach.call(document.getElementById(ZONES[cle]).children, function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-valeur") === valeur)); });
    rendre();
  }
  function combien(test) { return fiches.filter(test).length; }
  var completes = combien(function (f) { return f.complete; });
  boutons("etat-recettes", "etat", [["cuisiner", "À cuisiner", completes], ["tout", "Toutes", fiches.length], ["completer", "À compléter", fiches.length - completes]]);
  boutons("type-recettes", "type", [["", "Toutes les catégories"]].concat(carnet.categories.map(function (c) { return [c, c]; })));
  var noms = Array.from(new Set(fiches.flatMap(function (f) { return f.noms; })))
    .filter(function (nom) { return nom !== sansAttribution; }).sort(function (a, b) { return a.localeCompare(b, "fr"); });
  boutons("personne-recettes", "personne", [["", "Tout le monde"]].concat(noms.concat(combien(function (f) { return f.noms.includes(sansAttribution); }) ? [sansAttribution] : []).map(function (n) {
    return [n, S.nomComplet(n), combien(function (f) { return f.noms.includes(n); })];
  })));
  I.suggestions(recherche, noms);

  function lienMedia(chemin) {
    return typeof chemin === "string" && /^prive\/recettes\/[a-z0-9-]+\.(jpg|webp)$/.test(chemin) ? S.racine + chemin : null;
  }

  function carte(fiche) {
    var r = fiche.recette;
    var photo = lienMedia(r.photo);
    var sousTitre = [r.portions, !fiche.complete ? "Fiche à compléter" : ""].filter(Boolean).join(" · ");
    var image = photo ? el("img", { src: photo, alt: "", loading: "lazy", decoding: "async", classe: "recette__image" }) : null;
    if (image) image.addEventListener("error", function () { image.remove(); }, { once: true });
    var b = el("button", { type: "button", classe: "recette__bouton" }, [
      image,
      el("span", null, [
        el("strong", { texte: r.titre, classe: "recette__titre" }),
        el("span", { classe: "recette__personnes", texte: fiche.noms.map(S.nomComplet).join(", ") }),
        sousTitre ? el("span", { texte: sousTitre, classe: "recette__meta" }) : null
      ])
    ]);
    b.addEventListener("click", function () { ouvrir(fiche); });
    return el("article", { id: r.id, classe: "recette" }, [b]);
  }

  /* ---------- La recette ouverte : ingrédients à cocher, mode cuisine ---------- */

  function $(id) { return document.getElementById(id); }
  var fenetre = $("fiche-recette"), courante = null, affichees = [];

  // Coches gardées le temps de la visite, sur cet appareil
  function coches(id, nouvelles) {
    var cle = "memoires-recette-" + id;
    try {
      if (nouvelles) sessionStorage.setItem(cle, JSON.stringify(nouvelles));
      return JSON.parse(sessionStorage.getItem(cle) || "[]");
    } catch (e) { return nouvelles || []; }
  }
  function aCocher(titre, tag, valeurs, prefixe, r) {
    if (!valeurs || !valeurs.length) return null;
    return el("section", { classe: "recette__liste" }, [
      el("h3", { texte: titre }),
      el(tag, null, valeurs.map(function (v, i) {
        var cle = prefixe + i, case_ = el("input", { type: "checkbox" });
        case_.checked = coches(r.id).indexOf(cle) >= 0;
        case_.addEventListener("change", function () {
          coches(r.id, coches(r.id).filter(function (x) { return x !== cle; }).concat(case_.checked ? [cle] : []));
        });
        return el("li", null, [el("label", null, [case_, el("span", { texte: v })])]);
      }))
    ]);
  }
  function ouvrir(fiche, directe) {
    courante = fiche;
    var r = fiche.recette, photo = lienMedia(r.photo), scan = lienMedia(r.scan);
    var corps = $("fiche-recette-corps"), image = photo ? el("img", { src: photo, alt: "Le plat : " + r.titre, classe: "recette__photo" }) : null;
    if (image) image.addEventListener("error", function () { image.remove(); }, { once: true });
    corps.replaceChildren(el("div", { classe: "recette__fiche" }, [
      image,
      el("div", { classe: "tete-info" }, [
        el("div", null, [el("p", { classe: "recette__categorie", texte: r.categorie }), el("h2", { id: "fiche-recette-titre", texte: r.titre })]),
        window.FAVORIS ? window.FAVORIS.bouton("recette", r.id, r.titre) : null
      ]),
      el("p", { classe: "recette__meta noms-cliquables" }, fiche.noms.flatMap(function (n, i) { return i ? [", ", S.personne(n)] : [S.personne(n)]; }).concat(r.portions ? [" · " + r.portions] : [])),
      r.infos ? el("p", { texte: r.infos, classe: "recette__origine" }) : null,
      el("div", { classe: "recette__colonnes" }, [
        aCocher("Ingrédients", "ul", r.ingredients, "i", r),
        aCocher("Préparation", "ol", r.preparation, "p", r)
      ]),
      r.note ? el("p", { texte: r.note }) : null,
      !fiche.complete && !r.note ? el("p", { texte: "Recette repérée dans le répertoire. La fiche détaillée reste à transcrire ou à retrouver." }) : null,
      scan ? el("section", { classe: "recette__scan" }, [el("h3", { texte: "La fiche manuscrite" }), el("a", { href: scan, target: "_blank", rel: "noopener", title: "Agrandir la fiche manuscrite" }, [el("img", { src: scan, alt: "Fiche manuscrite : " + r.titre, loading: "lazy" })])]) : null,
      !fiche.complete ? el("p", null, [el("a", { classe: "bouton bouton--discret", href: S.racine + "participer/index.html?type=recette", texte: "Compléter cette recette" })]) : null
    ]));
    corps.scrollTop = 0;
    $("recette-cuisine").hidden = !fiche.complete;
    if (!fiche.complete) cuisiner(false);
    var rang = affichees.indexOf(fiche);
    fenetre.querySelector(".fiche__position").textContent = rang >= 0 ? (rang + 1) + " sur " + affichees.length : "";
    $("recette-precedente").disabled = rang <= 0;
    $("recette-suivante").disabled = rang < 0 || rang >= affichees.length - 1;
    etapeRecette.ouvrir(location.pathname + location.search + "#" + encodeURIComponent(r.id), directe);
    if (!fenetre.open) fenetre.showModal();
  }
  // Retour referme la recette ; Suivant la rouvre (voir suivreAncre)
  var etapeRecette = S.fenetre("recette", { ouverte: function () { return fenetre.open; }, fermer: function () { fenetre.close(); }, bouton: $("recette-fermer") });

  // Mode cuisine : texte très grand, sans photo, et l'écran reste allumé quand l'appareil le permet
  var veille = null;
  function cuisiner(oui) {
    fenetre.classList.toggle("fiche-recette--cuisine", oui);
    $("recette-cuisine").setAttribute("aria-pressed", String(oui));
    if (veille) { veille.release().catch(function () { /* déjà rendue */ }); veille = null; }
    if (oui && navigator.wakeLock) navigator.wakeLock.request("screen").then(function (v) { veille = v; }, function () { /* refusé : rien de grave */ });
  }
  $("recette-cuisine").addEventListener("click", function () { cuisiner(this.getAttribute("aria-pressed") !== "true"); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && fenetre.classList.contains("fiche-recette--cuisine")) cuisiner(true); });
  $("recette-precedente").addEventListener("click", function () { ouvrir(affichees[affichees.indexOf(courante) - 1]); });
  $("recette-suivante").addEventListener("click", function () { ouvrir(affichees[affichees.indexOf(courante) + 1]); });
  $("recette-fermer").addEventListener("click", function () { fenetre.close(); });
  fenetre.addEventListener("close", function () {
    cuisiner(false);
    etapeRecette.fermee();
    var article = courante && $(courante.recette.id);
    if (article) article.querySelector("button").focus();
  });

  function rendre() {
    var mots = normaliser(recherche.value).split(" ").filter(Boolean);
    var groupes = new Map();
    var n = 0;
    fiches.forEach(function (f) {
      var r = f.recette;
      if (choix.type && r.categorie !== choix.type) return;
      if (choix.personne && !f.noms.includes(choix.personne)) return;
      if (choix.etat !== "tout" && f.complete !== (choix.etat === "cuisiner")) return;
      if (!mots.every(function (mot) { return f.index.includes(mot); })) return;
      if (!groupes.has(r.categorie)) groupes.set(r.categorie, []);
      groupes.get(r.categorie).push(f);
      n++;
    });
    liste.replaceChildren();
    affichees = [];
    carnet.categories.forEach(function (c) {
      var groupe = groupes.get(c);
      if (!groupe) return;
      var cartes = groupe.sort(function (a, b) {
        return Number(b.complete) - Number(a.complete) || a.recette.titre.localeCompare(b.recette.titre, "fr");
      });
      affichees = affichees.concat(cartes);
      cartes = cartes.map(carte);
      liste.appendChild(el("section", { classe: "categorie-recettes" }, [
        el("h2", { texte: c }),
        el("div", { classe: "grille-recettes" }, cartes)
      ]));
    });
    compteur.textContent = n ? S.pluriel(n, "recette", "recettes") : "Aucune recette ne correspond aux filtres.";
  }

  if (!fiches.length) {
    document.getElementById("filtres-recettes").hidden = true;
    compteur.textContent = "Le carnet de recettes n’est pas disponible ici.";
    return;
  }

  recherche.addEventListener("input", function () {
    // Une recherche porte sur tout le carnet, fiches à compléter comprises
    if (recherche.value.trim() && choix.etat === "cuisiner") choisir("etat", "tout"); else rendre();
  });
  // Filtres, recherche et position retrouvés (Retour, ou retour par le menu)
  var garde = S.repere();
  if (garde && garde.page) {
    recherche.value = garde.page.q;
    Object.keys(ZONES).forEach(function (cle) { choisir(cle, garde.page.choix[cle]); });
  } else rendre();
  S.suivrePage({ cartes: ".recette", lire: function () { return { q: recherche.value, choix: choix }; } });

  // Lien direct vers une recette : recettes/#identifiant
  function suivreAncre() {
    var id = "";
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* adresse illisible */ }
    var fiche = id && fiches.filter(function (f) { return f.recette.id === id; })[0];
    if (!fiche || (fenetre.open && courante === fiche)) return;
    if (affichees.indexOf(fiche) < 0) { choix.type = ""; choix.personne = ""; choisir("etat", "tout"); }
    if (!garde) $(id).scrollIntoView({ block: "center" });
    ouvrir(fiche, true);
  }
  suivreAncre();
  window.addEventListener("hashchange", suivreAncre);
})();
