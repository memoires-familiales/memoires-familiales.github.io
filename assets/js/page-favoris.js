/* Page « Mes favoris » : les contenus gardés par la personne connectée, par genre, avec retrait direct.
   Seuls les catalogues des genres présents sont chargés. Un contenu retiré du site n'est pas montré. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el, F = window.FAVORIS;
  var zone = document.getElementById("favoris-liste"), etat = document.getElementById("favoris-etat"), choix = document.getElementById("favoris-genres");
  if (!zone) return;
  function lieu(l) { return !l ? "" : typeof l === "string" ? l : [l.ville || l.precis, l.ville ? "" : l.pays].filter(Boolean).join(", "); }
  function lien(page, id) { return S.racine + page + "/index.html#" + encodeURIComponent(id); }
  function joindre(t) { return t.filter(Boolean).join(" · "); }
  var parNumero = null;
  function photoDe(numeros) {
    if (!parNumero) { parNumero = {}; ((window.PHOTOTHEQUE || {}).photos || []).forEach(function (p) { parNumero[p.numero] = p; }); }
    var p = (numeros || []).map(function (n) { return parNumero[n]; }).filter(Boolean)[0];
    return p && p.images && p.images.miniature ? S.racine + p.images.miniature : null;
  }

  // Étapes du livre de Compostelle, avec leur carte toute prête
  function etapes() {
    var C = window.COMPOSTELLE || {};
    return (C.chapitres || []).map(function (c) {
      return { numero: c.numero, marche: { image: (c.photos || [])[0] ? S.racine + C.images + c.photos[0] + "-mini.jpg" : null, titre: c.titre,
        detail: joindre([S.livres[1].nom, c.nom]), href: S.racine + "livre/compostelle-lire.html#chapitre-" + c.numero } };
    });
  }

  // genre → fichiers à charger, liste des contenus, et leur carte
  var GENRES = {
    photo: { titre: "Photos", icone: "phototheque", fichiers: ["prive/photos.js"], liste: function () { return (window.PHOTOTHEQUE || {}).photos; }, cle: function (p) { return p.id; },
      carte: function (p) { return { image: p.images && p.images.miniature ? S.racine + p.images.miniature : null, titre: p.date && p.date.annee ? p.date.libelle : "Date inconnue", detail: joindre([lieu(p.lieu), p.evenement]), href: lien("phototheque", p.numero || p.id) }; } },
    film: { titre: "Films", icone: "films", fichiers: ["prive/films.js"], liste: function () { return (window.FILMS || {}).films; }, cle: function (f) { return f.id; },
      carte: function (f) { return { image: f.affiche ? S.racine + f.affiche : null, lire: true, etiquette: f.duree, titre: f.titre, detail: joindre([f.date && f.date.libelle, lieu(f.lieu)]), href: lien("films", f.id) }; } },
    voix: { titre: "La voix de Mamili", icone: "voix", fichiers: ["prive/voix.js"], liste: function () { return (window.VOIX || {}).extraits; }, cle: function (v) { return v.id; },
      carte: function (v) { return { etiquette: v.duree, titre: v.titre, detail: v.chapitre ? "Chapitre " + v.chapitre.numero : "Hors du livre", href: lien("voix", v.id) }; } },
    livre: { titre: "Les livres", icone: "livre", fichiers: ["prive/livre.js", "prive/photos.js", "prive/compostelle.js"], cle: function (c) { return (c.marche ? "compostelle-" : "") + c.numero; },
      liste: function () { return etapes().concat(((window.LIVRE || {}).parties || []).reduce(function (t, p) { return t.concat(p.chapitres || []); }, [{ numero: 0, titre: "Prologue" }])); },
      carte: function (c) { return c.marche || { image: photoDe(c.photos), titre: c.titre, detail: c.numero ? "Chapitre " + c.numero : "", href: S.racine + "livre/lire.html#chapitre-" + c.numero }; } },
    recette: { titre: "Recettes", icone: "recettes", fichiers: ["prive/recettes.js"], liste: function () { return S.recettesRemplies((window.RECETTES || {}).recettes); }, cle: function (r) { return r.id; },
      carte: function (r) { return { image: r.photo || r.scan ? S.racine + (r.photo || r.scan) : null, titre: r.titre, detail: r.categorie, href: lien("recettes", r.id) }; } },
    archive: { titre: "Archives", icone: "archives", fichiers: ["prive/archives.js"], liste: function () { return (window.ARCHIVES || {}).documents; }, cle: function (d) { return d.id; },
      carte: function (d) { return { image: d.apercu ? S.racine + d.apercu : null, titre: d.titre, detail: d.date && d.date.libelle, href: S.racine + "archives/index.html" + (d.collection ? "?collection=" + encodeURIComponent(d.collection) : "") + "#" + encodeURIComponent(d.id) }; } },
    personne: { titre: "Personnes", icone: "arbre", fichiers: ["prive/arbre.js"], liste: function () { return (window.ARBRE || {}).personnes; }, cle: function (p) { return p.id; },
      carte: function (p) { return { titre: (window.IDENTITES && window.IDENTITES.nomDe(p)) || [p.prenoms, p.nom_usage || p.nom].filter(Boolean).join(" "), detail: "Arbre généalogique", href: lien("arbre", p.id) }; } }
  };

  if (!F.actifs) { etat.textContent = "Les favoris fonctionnent dans l’espace famille, une fois connecté."; return; }

  var charges = {}, genre = "", lecture = false;   // lecture : favoris d'un autre membre, vus par l'administrateur
  function chargerCatalogues(favoris) {
    var fichiers = [];
    favoris.forEach(function (f) { (GENRES[f.type] ? GENRES[f.type].fichiers : []).forEach(function (x) { if (fichiers.indexOf(x) < 0) fichiers.push(x); }); });
    return Promise.all(fichiers.map(function (x) { return (charges[x] = charges[x] || S.charger(x).catch(function () { /* rubrique absente */ })); })).then(function () {
      var V = window.CorrectionsValidees;
      return V ? Promise.all([V.pret(window.PHOTOTHEQUE, "photo"), V.pret(window.FILMS, "film")]) : null;
    });
  }
  function rendre(favoris) {
    var trouves = favoris.map(function (f) {
      var g = GENRES[f.type];
      var x = g && (g.liste() || []).filter(function (c) { return String(g.cle(c)) === f.id && !c.retiree; })[0];
      return x ? { f: f, g: g, carte: g.carte(x) } : null;
    }).filter(Boolean);
    var presents = Object.keys(GENRES).filter(function (k) { return trouves.some(function (t) { return t.f.type === k; }); });
    if (genre && presents.indexOf(genre) < 0) genre = "";
    choix.textContent = "";
    if (presents.length > 1) [""].concat(presents).forEach(function (k) {
      var n = k ? trouves.filter(function (t) { return t.f.type === k; }).length : trouves.length;
      var b = el("button", { type: "button", "aria-pressed": String(k === genre), texte: (k ? GENRES[k].titre : "Tout") + " (" + n + ")" });
      b.addEventListener("click", function () { genre = k; rendre(favoris); });
      choix.appendChild(b);
    });
    zone.textContent = "";
    trouves.filter(function (t) { return !genre || t.f.type === genre; }).forEach(function (t) {
      zone.appendChild(el("li", { classe: "carte-favori" }, [
        S.carteMedia(Object.assign({ icone: t.g.icone }, t.carte)),
        lecture ? null : F.bouton(t.f.type, t.f.id, t.carte.titre)
      ]));
    });
    etat.textContent = trouves.length ? S.pluriel(trouves.length, "favori", "favoris") : lecture ? "Aucun favori." : "Vous n’avez pas encore de favori. Ouvrez une photo ou un film, puis touchez le cœur.";
  }
  function actualiser() {
    F.charger().then(function (favoris) { return chargerCatalogues(favoris).then(function () { rendre(favoris); }); })
      .catch(function () { etat.textContent = "Vos favoris ne sont pas accessibles pour le moment. Réessayez dans un instant."; });
  }
  // Administrateur : les favoris de chaque membre, demandés seulement quand il ouvre cette partie
  function ouvrirMembres() {
    var choixMembre = document.getElementById("favoris-membres");
    if (!choixMembre.hidden) return;
    choixMembre.hidden = false;
    choixMembre.textContent = "Chargement…";
    window.fetch(S.racine + "api/favoris?membres=1", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (j) {
        var parMembre = {}, noms = {};
        (j.favoris || []).forEach(function (f) { (parMembre[f.email] = parMembre[f.email] || []).push(f); noms[f.email] = f.membre; });
        choixMembre.textContent = "";
        var boutons = [["", "Mes favoris"]].concat(Object.keys(parMembre).map(function (m) { return [m, noms[m] + " (" + parMembre[m].length + ")"]; })).map(function (x) {
          var b = el("button", { type: "button", "aria-pressed": String(!x[0]), texte: x[1] });
          b.addEventListener("click", function () {
            boutons.forEach(function (y) { y.setAttribute("aria-pressed", String(y === b)); });
            lecture = !!x[0]; genre = "";
            if (!lecture) return actualiser();
            chargerCatalogues(parMembre[x[0]]).then(function () { rendre(parMembre[x[0]]); });
          });
          choixMembre.appendChild(b);
          return b;
        });
        if (boutons.length === 1) choixMembre.appendChild(el("span", { classe: "discret", texte: "Aucun membre n’a encore de favori." }));
      }).catch(function () { choixMembre.textContent = "Les favoris des membres ne sont pas accessibles pour le moment."; });
  }
  S.etat().then(function (e) {
    if (!e.responsable) return;
    var b = document.getElementById("favoris-voir-membres");
    b.hidden = false;
    b.addEventListener("click", function () { b.hidden = true; ouvrirMembres(); });
    if (location.hash === "#membres") b.click();
  });
  actualiser();
  // Le cœur retiré reste affiché, vide, jusqu'à la prochaine visite : on peut le remettre aussitôt
  document.addEventListener("favoris", function (e) {
    etat.textContent = e.detail.favori ? "Remis dans vos favoris." : "Retiré de vos favoris. Touchez de nouveau le cœur pour le remettre.";
  });
})();
