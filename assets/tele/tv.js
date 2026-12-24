/* Interface télé : rangées, lecteurs plein écran et télécommande. Aucune dépendance. */
(function () {
  "use strict";
  var K = window.CATALOGUE, VERSION = "1.0";
  var cat = K.creer({ photos: window.PHOTOTHEQUE, voix: window.VOIX, films: window.FILMS, livre: window.LIVRE, texte: window.LIVRE_TEXTE, illustrations: window.ILLUSTRATIONS });
  var ecran = document.getElementById("ecran"), pile = [];     // écrans ouverts ; le dernier est affiché
  var VITESSES = [4, 6, 8, 12, 20, 30];
  var DELAI_BARRE = 6000, DUREE_TITRE = 4000;
  var reglages = Object.assign({ vitesse: 2, textes: true, grand: false, enchainer: true }, relire("tv-reglages"));

  function relire(cle) { try { return JSON.parse(localStorage.getItem(cle) || "{}") || {}; } catch (e) { return {}; } }
  function ecrire(cle, v) { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* stockage plein ou refusé */ } }
  function noter() { ecrire("tv-reglages", reglages); }
  function garderAllume(oui) { if (window.Coque) window.Coque.garderAllume(oui); }
  function media(u) { return window.LIEN && window.LIEN.media ? window.LIEN.media(u) : u; }
  function borner(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function echec() { if (window.LIEN) window.LIEN.echec(); }
  function temps(s) { s = Math.floor(s || 0); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }

  function el(nom, attributs, enfants) {
    var n = document.createElement(nom);
    Object.keys(attributs || {}).forEach(function (k) {
      if (k === "texte") n.textContent = attributs[k];
      else if (k === "ok") n.addEventListener("click", attributs[k]);
      else if (k === "classe") n.className = attributs[k];
      else n.setAttribute(k, attributs[k]);
    });
    (enfants || []).forEach(function (e) { if (e) n.appendChild(e); });
    return n;
  }
  function bouton(texte, ok, classe) { return el("button", { texte: texte, ok: ok, classe: classe || "" }); }

  // Décor flou sans filtre : la photo dessinée en tout petit puis agrandie, bien plus léger qu'un flou calculé à chaque image.
  function decor(toile, image) {
    var l = image.naturalWidth, h = image.naturalHeight, c = toile.getContext("2d");
    if (!l || !c) return;
    var e = Math.max(toile.width / l, toile.height / h);
    c.imageSmoothingQuality = "high";
    c.drawImage(image, (toile.width - l * e) / 2, (toile.height - h * e) / 3, l * e, h * e);
  }
  function toile() { return el("canvas", { classe: "fond", width: 16, height: 9 }); }

  // Miniature centrée sur les visages : les points de prive/cadrages.js, comme sur le site (cadrer, assets/js/site.js).
  function cadrer(ev) {
    var img = ev.target, points = (window.CADRAGES || {}).points || {}, nom = (/([^\/]+)\.\w+$/.exec(img.getAttribute("src")) || [])[1] || "";
    var p = points[/^[0-9a-f]{8}-[0-9a-f-]+$/i.test(nom) ? nom.slice(0, 8).toUpperCase() : nom], l = img.clientWidth, h = img.clientHeight;
    if (!p || !l || !img.naturalWidth) return;
    var e = Math.max(l / img.naturalWidth, h / img.naturalHeight);
    function place(taille, cadre, point) { return taille - cadre < .5 ? 50 : 100 * borner((point / 100 * taille - cadre / 2) / (taille - cadre), 0, 1); }
    img.style.objectPosition = place(img.naturalWidth * e, l, p[0]).toFixed(1) + "% " + place(img.naturalHeight * e, h, p[1]).toFixed(1) + "%";
  }

  // ——— Écrans : { noeud, ouvrir, fermer, touche, veille, reveil } ———
  function montrer(e) { ecran.replaceChildren(e.noeud); if (e.ouvrir) e.ouvrir(); }
  function quitter(e) { if (e && e.fermer) e.fermer(); }
  function aller(e) { quitter(pile[pile.length - 1]); pile.push(e); montrer(e); }
  function retour() {
    if (pile.length < 2) return false;
    quitter(pile.pop());
    montrer(pile[pile.length - 1]);
    return true;
  }
  function rubrique(nom) { quitter(pile[pile.length - 1]); pile = [RUBRIQUES[nom].page()]; montrer(pile[0]); }

  // ——— Lignes d'une page : boutons ou rangée de cartes. Chacune se souvient de son choix. ———
  function ligne(noeud, boutons, depart) {
    var k = depart || 0;
    function voisin(d) { for (var i = k + d; i >= 0 && i < boutons.length; i += d) if (!boutons[i].hidden) return i; return k; }
    return {
      noeud: noeud, vide: function () { return !boutons.length; },
      choisir: function () { if (boutons[k].hidden) k = voisin(1); boutons[k].focus({ preventScroll: true }); },
      bouger: function (d) { k = voisin(d); boutons[k].focus({ preventScroll: true }); },
      viser: function (b) { k = Math.max(0, boutons.indexOf(b)); }
    };
  }

  /* Une rangée ne garde à l'écran que les cartes voisines : 60 personnes ou 900 photos ne coûtent pas plus que dix.
     lister() rend les cartes à chaque ouverture : { cle, titre, sous, image, badge, neutre, avancee, ok }. */
  function rangee(titre, lister) {
    var l = [], k = 0, premier = 0, cartes = {}, active = false, garnie = false;
    var nombre = el("small"), bande = el("div", { classe: "bande" });
    var noeud = el("section", { classe: "rangee", "aria-label": titre }, [el("h2", {}, [el("span", { texte: titre }), nombre]), bande]);
    function pas() { return reglages.grand ? 292 : 219; }
    function tiennent() { return reglages.grand ? 3 : 4; }

    function carte(x, i) {
      var img = x.image ? el("img", { alt: "", decoding: "async" }) : null;
      if (img) { img.addEventListener("load", cadrer); img.src = x.image; }
      var vue = el("span", { classe: "vue" }, [
        img || el("span", { classe: "neutre", texte: x.neutre || "" }),
        x.badge ? el("span", { classe: "badge", texte: x.badge }) : null
      ]);
      if (x.avancee) { var i1 = el("i"); i1.style.transform = "scaleX(" + x.avancee + ")"; vue.appendChild(el("span", { classe: "avancee" }, [i1])); }
      var n = el("button", { classe: "carte", "data-cle": x.cle, "aria-label": x.titre + (x.sous ? ", " + x.sous : ""), ok: x.ok },
        [vue, el("b", { texte: x.titre }), x.sous ? el("em", { texte: x.sous }) : null]);
      n.style.left = i * pas() + "px";
      return n;
    }
    function dessiner() {
      if (k < premier) premier = k;
      if (k > premier + tiennent() - 1) premier = k - tiennent() + 1;
      Object.keys(cartes).forEach(function (i) { if (i < premier - 3 || i > premier + tiennent() + 3) { cartes[i].remove(); delete cartes[i]; } });
      for (var i = Math.max(0, premier - 2); i < Math.min(l.length, premier + tiennent() + 2); i++) {
        if (!cartes[i]) { cartes[i] = carte(l[i], i); bande.appendChild(cartes[i]); }
      }
      bande.style.transform = "translateX(" + -premier * pas() + "px)";
      nombre.textContent = active ? k + 1 + " sur " + l.length : l.length > tiennent() ? String(l.length) : "";
      garnie = true;
    }
    function vider() { bande.replaceChildren(); cartes = {}; garnie = false; }
    return {
      noeud: noeud, vide: function () { return !l.length; },
      actualiser: function () {
        var avant = l[k] && l[k].cle;
        l = lister(); vider();
        var i = l.findIndex(function (x) { return x.cle === avant; });
        k = borner(i < 0 ? k : i, 0, Math.max(0, l.length - 1)); premier = borner(premier, 0, Math.max(0, l.length - tiennent()));
        noeud.hidden = !l.length;
      },
      garnir: function (oui) { active = false; if (!oui) { if (garnie) vider(); } else dessiner(); },
      choisir: function () { active = true; dessiner(); cartes[k].focus({ preventScroll: true }); },
      bouger: function (d) { k = borner(k + d, 0, l.length - 1); dessiner(); cartes[k].focus({ preventScroll: true }); },
      viser: function (b) { Object.keys(cartes).forEach(function (i) { if (cartes[i] === b) k = Number(i); }); },
      feuilleter: function (d) { k = borner(premier + (d > 0 ? 2 * tiennent() - 1 : -tiennent()), 0, l.length - 1); active = true; dessiner(); cartes[k].focus({ preventScroll: true }); }
    };
  }

  // Bandeau d'une rubrique : photo, titre et une action évidente.
  function accroche(o) {
    var img = el("img", { alt: "" }), fond = toile(), boutons = o.boutons.filter(Boolean);
    if (o.photo) {
      img.addEventListener("load", function () { decor(fond, img); if (img.naturalWidth < img.naturalHeight * 1.25) img.className = "entiere"; });
      img.src = o.photo;
    } else img.hidden = true;
    return ligne(el("section", { classe: "accroche" }, [fond, img, el("div", { classe: "voile" }), el("div", { classe: "texte" }, [
      el("small", { texte: o.surtitre }), el("h1", { texte: o.titre }), el("p", { texte: o.texte || "" }), el("div", { classe: "boutons" }, boutons)])]), boutons);
  }
  function groupe(titre, boutons, depart) {
    return ligne(el("section", { classe: "groupe" }, [el("h2", { texte: titre }), el("div", { classe: "boutons" }, boutons)]), boutons, depart);
  }

  function page(nom, lignes, avant) {
    var noms = Object.keys(RUBRIQUES), n = 1, montree = 1, contenu = el("div", { classe: "contenu" }, lignes.map(function (l) { return l.noeud; }));
    var onglets = noms.map(function (r) {
      var b = bouton(RUBRIQUES[r].titre, function () { if (r === nom && pile.length === 1) choisir(1); else rubrique(r); });
      if (r === nom) b.setAttribute("aria-current", "page");
      return b;
    });
    var nav = el("nav", {}, onglets);
    var toutes = [ligne(nav, onglets, noms.indexOf(nom))].concat(lignes);
    var noeud = el("section", { classe: "page" }, [el("header", { classe: "tete" }, [el("div", { classe: "marque", texte: "Mémoires" }, [el("span", { texte: "familiales" })]), nav]), contenu]);
    noeud.querySelector(".marque").setAttribute("aria-hidden", "true");

    function choisir(i) {
      n = montree = i;
      toutes.forEach(function (l, j) { if (l.garnir && !l.vide()) l.garnir(Math.abs(j - n) <= 3); });
      var haut = n < 2 ? 0 : toutes[n].noeud.offsetTop;
      contenu.style.transform = "translateY(" + -haut + "px)";
      toutes[n].choisir();
    }
    function voisine(d) { for (var i = n + d; i >= 0 && i < toutes.length; i += d) if (!toutes[i].vide()) return i; return n; }
    return {
      noeud: noeud, ligne: function () { return n; },
      ouvrir: function () {
        if (avant) avant();
        toutes.forEach(function (l) { if (l.actualiser) l.actualiser(); });
        if (toutes[n].vide()) { var i = voisine(1); n = i === n ? voisine(-1) : i; }
        choisir(n);
      },
      // Au pointeur (souris.js) : le bouton survolé devient le choix ; une flèche du bord fait défiler la rangée à sa hauteur.
      viser: function (b) { toutes.forEach(function (l, j) { if (l.noeud.contains(b)) { n = j; l.viser(b); } }); },
      defiler: function (d) { n = montree; var i = voisine(d); if (i !== n) choisir(i); },   // depuis la rangée du haut, pas la rangée survolée
      feuilleter: function (d, y) {
        toutes.some(function (l, j) {
          var r = l.noeud.getBoundingClientRect();
          if (!l.feuilleter || l.vide() || y < r.top || y > r.bottom) return false;
          n = j; l.feuilleter(d); return true;
        });
      },
      touche: function (t) {
        if (t === "haut" || t === "bas") { var i = voisine(t === "bas" ? 1 : -1); if (i !== n) choisir(i); }
        else if (t === "gauche" || t === "droite") toutes[n].bouger(t === "droite" ? 1 : -1);
        else if (t === "ok") document.activeElement.click();
        else if (t === "bascule" || t === "lecture") { if (document.activeElement.classList.contains("carte")) document.activeElement.click(); }
        else if (t === "retour") {
          if (pile.length > 1) return false;
          if (n > 1) choisir(1); else if (nom !== "accueil") rubrique("accueil"); else return false;
        } else return false;
        return true;
      }
    };
  }

  // ——— Cartes ———
  function mini(p) { return p ? p.images.miniature || p.images.web : ""; }
  function lancer(liste, options) { return function () { aller(diaporama(liste(), 0, options)); }; }
  function modes() {
    var f = cat.photos.filter(function (p) { return p.favori; }), v = f.length > 3 ? f : cat.photos;
    if (!cat.photos.length) return [];
    return [["Au hasard", "Redécouvrir", function () { return K.melanger(cat.photos); }],
      ["Dans l’ordre des années", "Photos datées", function () { return K.chronologique(cat.photos.filter(function (p) { return p.date && p.date.annee; })); }],
      ["Toutes les photos", K.compte(cat.photos.length, "photo", "photos"), function () { return cat.photos; }],
      ["Cadre photo", "Sans texte, en continu", function () { return K.melanger(cat.photos); }, { cadre: true }],
      f.length > 3 ? ["Les photos préférées", K.compte(f.length, "photo", "photos"), function () { return K.melanger(f); }] : null
    ].filter(Boolean).filter(function (m) { return m[2]().length; }).map(function (m, i) {
      return { cle: "mode-" + i, titre: m[0], sous: m[1], badge: "▶", image: mini(v[i * 7 % v.length]), ok: lancer(m[2], m[3]) };
    });
  }
  function collections(genre, liste, direct) {
    return liste.map(function (g) {
      var n = genre === "personne" ? K.nom(g.cle) : { titre: genre === "periode" ? K.periode(g.cle) : g.cle, famille: "" }, nb = K.compte(g.photos.length, "photo", "photos");
      var titre = n.titre + (n.famille ? " " + n.famille : "");
      return { cle: genre + g.cle, titre: n.titre, sous: n.famille ? nb + ", " + n.famille : nb, badge: direct ? "▶" : "", image: mini(K.couverture(g.photos, genre === "personne")),
        ok: direct ? lancer(function () { return g.photos; }) : function () { aller(collection(titre, g.photos)); } };
    });
  }
  function cartesChapitres(liste) {
    return liste.map(function (c) {
      return { cle: "ch" + c.numero, titre: c.titre, sous: temps(window.RECIT.duree(c)), badge: c.numero ? "Ch. " + c.numero : "Prologue", image: mini(cat.photoDuChapitre(c)),
        neutre: c.annees || "La voix de Mamili", ok: function () { aller(recit(cat.chapitres, cat.chapitres.indexOf(c), null, false)); } };
    });
  }
  function cartesHorsLivre() {
    return cat.horsLivre.map(function (c, i) {
      return { cle: c.id, titre: c.titre, sous: temps(window.RECIT.duree(c)), image: mini(cat.photoChoisie(c.sons)), neutre: "Témoignage", ok: function () { aller(recit(cat.horsLivre, i, null, false)); } };
    });
  }
  function marqueFilm(f) { var m = relire("tv-films")[f.id]; return m && !f.courte ? m : 0; }
  function carteFilm(f, file) {
    var m = marqueFilm(f);
    return { cle: f.id, titre: f.titre, sous: m ? "Reprendre à " + temps(m) : [f.duree, f.date || f.evenement].filter(Boolean).join(", "), badge: f.courte ? "" : "Film", image: f.affiche, neutre: "Film",
      avancee: m && f.secondes ? borner(m / f.secondes, .02, 1) : 0,
      ok: function () { aller(video(file || [f], file ? file.indexOf(f) : 0)); } };
  }
  function cartesCourtes() {
    var l = cat.courtes;
    return (l.length > 1 ? [{ cle: "toutes", titre: "Tout regarder", sous: "Les vidéos s’enchaînent", badge: "▶", image: l[0].affiche, ok: function () { aller(video(l, 0)); } }] : [])
      .concat(l.map(function (f) { return carteFilm(f, l); }));
  }
  function cartesLongues() { return cat.longues.map(function (f) { return carteFilm(f); }); }
  function marqueLivre() {
    var m = relire("tv-livre"), k = cat.chapitres.findIndex(function (c) { return c.numero === m.numero; });
    return k < 0 ? null : { k: k, son: m.son || 0, t: m.t || 0, continu: !!m.continu };
  }
  function reprendreLivre() { var m = marqueLivre(); aller(m ? recit(cat.chapitres, m.k, m, m.continu) : recit(cat.chapitres, 0, null, true)); }
  function cartesReprises() {
    var m = marqueLivre(), l = [];
    if (m) { var c = cat.chapitres[m.k]; l.push(Object.assign(cartesChapitres([c])[0], { cle: "livre", sous: "Reprendre le récit", ok: reprendreLivre })); }
    return l.concat(cat.longues.filter(marqueFilm).map(function (f) { return carteFilm(f); }));
  }

  // ——— Rubriques ———
  var RUBRIQUES = {
    accueil: { titre: "Accueil", page: accueil }, diaporamas: { titre: "Diaporamas", page: diaporamas }, photos: { titre: "Photos", page: photos },
    voix: { titre: "La voix de Mamili", page: voix }, films: { titre: "Films", page: films }, reglages: { titre: "Réglages", page: pageReglages }
  };
  var vedettes = K.melanger(cat.photos.filter(function (p) { return p.favori; }));
  if (!vedettes.length) vedettes = cat.photos;
  function vedette(i) { return vedettes.length ? vedettes[i % vedettes.length].images.web : ""; }
  function hasard() { return bouton("▶ Lancer le diaporama", lancer(function () { return K.melanger(cat.photos); }), "or"); }

  function accueil() {
    return page("accueil", [
      accroche({ surtitre: "NOTRE FAMILLE", titre: "Les souvenirs se partagent", photo: vedette(0), texte: "Appuyez sur OK pour voir les photos, ou descendez pour choisir.",
        boutons: [hasard(), bouton("Écouter Mamili", function () { rubrique("voix"); })] }),
      rangee("Diaporamas", modes),
      rangee("Vidéos courtes", cartesCourtes),
      rangee("Films de famille", cartesLongues),
      rangee("La voix de Mamili", function () { return cartesChapitres(cat.chapitres); }),
      rangee("Reprendre", cartesReprises),
      rangee("Photos par période", function () { return collections("periode", cat.periodes); }),
      rangee("Photos par événement", function () { return collections("evenement", cat.evenements); }),
      rangee("Diaporamas par personne", function () { return collections("personne", cat.personnes, true); }),
      rangee("Photos par lieu", function () { return collections("lieu", cat.lieux); })
    ]);
  }
  function diaporamas() {
    return page("diaporamas", [
      accroche({ surtitre: "DIAPORAMAS", titre: "Les photos défilent toutes seules", photo: vedette(1), texte: "Choisissez une carte : le diaporama commence aussitôt.", boutons: [hasard()] }),
      rangee("Façons de regarder", modes),
      rangee("Par personne", function () { return collections("personne", cat.personnes, true); }),
      rangee("Par période", function () { return collections("periode", cat.periodes, true); }),
      rangee("Par événement", function () { return collections("evenement", cat.evenements, true); }),
      rangee("Par lieu", function () { return collections("lieu", cat.lieux, true); })
    ]);
  }
  function photos() {
    return page("photos", [
      accroche({ surtitre: "PHOTOS", titre: "Photos de famille", photo: vedette(2), texte: "Choisissez une collection, puis regardez les photos une à une.",
        boutons: [bouton("Toutes les photos", function () { aller(collection("Toutes les photos", cat.photos)); }, "or")] }),
      rangee("Par période", function () { return collections("periode", cat.periodes); }),
      rangee("Par personne", function () { return collections("personne", cat.personnes); }),
      rangee("Par événement", function () { return collections("evenement", cat.evenements); }),
      rangee("Par lieu", function () { return collections("lieu", cat.lieux); })
    ]);
  }
  function collection(titre, liste) {
    return page("photos", [accroche({ surtitre: "COLLECTION", titre: titre, photo: K.couverture(liste).images.web, texte: K.compte(liste.length, "photo", "photos"),
      boutons: [bouton("▶ Lancer le diaporama", lancer(function () { return liste; }), "or")] })
    ].concat(K.parDecennie(liste).map(function (g) {
      return rangee(g.cle, function () {
        return g.photos.map(function (p, i) {
          var gens = (p.personnes || []).map(function (n) { return K.nom(n).titre; }).join(", ");
          return { cle: p.id, titre: gens || p.evenement || "Photo de famille", sous: [p.date && p.date.annee ? p.date.libelle : "", p.lieu && p.lieu.ville].filter(Boolean).join(", "), image: mini(p),
            ok: function () { aller(diaporama(g.photos, i, { arret: true })); } };
        });
      });
    })));
  }
  function voix() {
    var c = cat.chapitres, avec = c.filter(cat.photoDuChapitre);
    var p = avec.length ? cat.photoDuChapitre(avec[Math.floor(Math.random() * avec.length)]) : null;
    var reprise = bouton("▶ Reprendre", reprendreLivre), tout = bouton("▶ Tout écouter", function () { aller(recit(c, 0, null, true)); });
    return page("voix", [
      accroche({ surtitre: "LA VOIX DE MAMILI", titre: "Écouter ses souvenirs", photo: p ? p.images.web : "", texte: c.length ? "Choisissez un chapitre : Mamili raconte, les photos défilent." : "Les récits ne sont pas encore disponibles.",
        boutons: c.length ? [reprise, tout,
          bouton("Au hasard", function () { aller(recit(c, Math.floor(Math.random() * c.length), null, false)); }),
          cat.prologue ? bouton("Prologue", function () { aller(recit(c, c.indexOf(cat.prologue), null, false)); }) : null] : [bouton("Accueil", function () { rubrique("accueil"); })] })
    ].concat(cat.parties.map(function (x) { return rangee(x.numero + ". " + x.titre, function () { return cartesChapitres(x.chapitres); }); }),
      [rangee("Témoignages hors du livre", cartesHorsLivre)]),
    function () { var m = marqueLivre(); reprise.hidden = !m; reprise.className = m ? "or" : ""; tout.className = m ? "" : "or"; });
  }
  function films() {
    var l = cat.courtes, tete = cat.films.filter(function (f) { return f.affiche; })[0];
    return page("films", [
      accroche({ surtitre: "FILMS", titre: "Films de famille", photo: tete ? tete.affiche : "", texte: "Des vidéos courtes qui s’enchaînent, et des films à regarder tranquillement.",
        boutons: [l.length ? bouton("▶ Enchaîner les vidéos courtes", function () { aller(video(l, 0)); }, "or") : bouton("Accueil", function () { rubrique("accueil"); })] }),
      rangee("Vidéos courtes", cartesCourtes),
      rangee("Films de famille", cartesLongues),
      rangee("Reprendre", function () { return cat.longues.filter(marqueFilm).map(function (f) { return carteFilm(f); }); })
    ].concat(cat.filmsParEvenement.map(function (g) {
      return rangee(g.titre, function () { return g.films.map(function (f) { return carteFilm(f, f.courte ? g.films.filter(function (x) { return x.courte; }) : null); }); });
    })));
  }
  function pageReglages() {
    function choix(titre, valeurs, lire, poser) {
      var b = valeurs.map(function (v) { return bouton(v[0], function () { poser(v[1]); noter(); taille(); marquer(); }); });
      function marquer() { b.forEach(function (x, i) { x.setAttribute("aria-pressed", String(valeurs[i][1] === lire())); }); }
      marquer();
      return groupe(titre, b, Math.max(0, valeurs.findIndex(function (v) { return v[1] === lire(); })));
    }
    return page("reglages", [
      choix("Durée de chaque photo", VITESSES.map(function (v, i) { return [v + " s", i]; }), function () { return reglages.vitesse; }, function (v) { reglages.vitesse = v; }),
      choix("Taille des cartes et des textes", [["Normale", false], ["Grande", true]], function () { return reglages.grand; }, function (v) { reglages.grand = v; }),
      choix("Noms et dates sur les photos", [["Affichés", true], ["Masqués", false]], function () { return reglages.textes; }, function (v) { reglages.textes = v; }),
      groupe("Application", [bouton("Cet appareil", function () { aller(diagnostic()); })])
    ]);
  }
  function taille() { document.documentElement.classList.toggle("grand", reglages.grand); }

  // ——— Lecteurs plein écran ———
  /* Barre de commandes masquée pendant la lecture. La première touche la montre sans rien déclencher d'autre ;
     elle disparaît après 6 secondes sans appui, et reste affichée en pause. */
  function barre(boutons, enLecture, change) {
    var k = 0, minuteur = 0, titre = el("h2"), plein = el("i"), jauge = el("div", { classe: "progres" }, [plein]), gauche = el("span"), droite = el("span");
    var noeud = el("div", { classe: "barre", hidden: "" }, [titre, jauge, el("div", { classe: "infos" }, [gauche, droite]), el("div", { classe: "boutons" }, boutons)]);
    function relancer() { clearTimeout(minuteur); if (enLecture()) minuteur = setTimeout(cacher, DELAI_BARRE); }
    function cacher() { clearTimeout(minuteur); noeud.hidden = true; if (change) change(); }
    function prendre(i) { k = i; boutons[k].focus({ preventScroll: true }); }
    return {
      noeud: noeud, cacher: cacher, relancer: function () { if (!noeud.hidden) relancer(); }, visible: function () { return !noeud.hidden; },
      voir: function (b) { var avant = noeud.hidden; noeud.hidden = false; if (change) change(); if (avant || b) prendre(Math.max(0, boutons.indexOf(b || boutons.filter(function (x) { return !x.hidden; })[0]))); relancer(); },
      ecrire: function (o) {
        if ("titre" in o) titre.textContent = o.titre;
        if ("part" in o) { jauge.hidden = o.part === null; plein.style.transform = "scaleX(" + borner(o.part || 0, 0, 1) + ")"; }
        if ("gauche" in o) gauche.textContent = o.gauche;
        if ("droite" in o) droite.textContent = o.droite;
      },
      touche: function (t) {
        if (t === "ok") boutons[k].click();
        else if (t === "gauche" || t === "droite") { for (var d = t === "droite" ? 1 : -1, i = k + d; boutons[i]; i += d) if (!boutons[i].hidden) { prendre(i); break; } }
        if (!noeud.hidden) relancer();
        return true;
      }
    };
  }
  var FLECHES = ["gauche", "droite", "haut", "bas", "ok"];
  function versBarre(b, defaut, t) {
    if (FLECHES.indexOf(t) < 0) return false;
    if (b.visible()) return b.touche(t);
    b.voir(defaut);
    return true;
  }

  // Vrai si l'image s'est chargée, même si le navigateur refuse de la décoder d'avance (decode() échoue parfois).
  function chargee(image) {
    return new Promise(function (fini) {
      function pret() {
        if (!image.naturalWidth) { fini(false); return; }
        var secours = setTimeout(function () { fini(true); }, 1500);
        image.decode().catch(function () {}).then(function () { clearTimeout(secours); fini(true); });
      }
      if (image.complete) pret(); else { image.onload = pret; image.onerror = function () { fini(false); }; }
    });
  }

  // Deux couches superposées : une photo n'apparaît qu'une fois décodée, en fondu sur la précédente.
  function scene() {
    var demande = 0, couches = [0, 1].map(function () { return el("div", { classe: "couche" }, [toile(), el("img", { classe: "photo", alt: "" })]); });
    return {
      couches: couches,
      annuler: function () { demande++; },
      vider: function () { demande++; couches.forEach(function (c) { c.classList.remove("visible"); }); },
      montrer: function (p, suite) {
        var moi = ++demande, n = couches[0].classList.contains("visible") ? 1 : 0;
        var nouvelle = couches[n], ancienne = couches[1 - n], image = nouvelle.lastChild;
        image.src = p.images.web;
        chargee(image).then(function (lisible) {
          if (moi !== demande) return;
          if (lisible) { decor(nouvelle.firstChild, image); nouvelle.classList.add("visible"); ancienne.classList.remove("visible"); }
          else echec();
          suite(lisible);
        });
      }
    };
  }

  // options : arret (photo regardée à l'unité), cadre (sans texte).
  function diaporama(liste, debut, options) {
    options = options || {};
    var i = debut, enMarche = !options.arret, minuteur = 0, echecs = 0, vue = scene(), texte = el("div", { classe: "legende" });
    var bascule = bouton("Pause", function () { marche(!enMarche); });
    var cacher = bouton("", function () { reglages.textes = !reglages.textes; noter(); textes(); });
    var b = barre([bouton("← Avant", function () { bouger(-1); }), bascule, bouton("Après →", function () { bouger(1); }), bouton("Plus lent", function () { vitesse(1); }),
      bouton("Plus vite", function () { vitesse(-1); }), cacher, bouton("Retour", retour)], function () { return enMarche || options.arret; }, textes);

    function textes() {
      var l = K.legende(liste[i]);
      texte.textContent = l;
      texte.hidden = !l || !reglages.textes || !!options.cadre || b.visible();
      cacher.textContent = reglages.textes ? "Masquer le texte" : "Afficher le texte"; cacher.hidden = !!options.cadre;
      bascule.textContent = enMarche ? "Pause" : "▶ Diaporama";
      b.ecrire({ titre: l.split("\n")[0] || "Photo de famille", part: null, gauche: l.split("\n")[1] || "", droite: (i + 1) + " sur " + liste.length + (enMarche ? ", " + VITESSES[reglages.vitesse] + " s par photo" : "") });
    }
    function vitesse(d) { reglages.vitesse = borner(reglages.vitesse + d, 0, VITESSES.length - 1); noter(); textes(); programmer(VITESSES[reglages.vitesse] * 1000); }
    function programmer(ms) { clearTimeout(minuteur); if (enMarche) minuteur = setTimeout(function () { bouger(1); }, ms); }
    function bouger(d) { i = (i + d + liste.length) % liste.length; afficher(); }
    function afficher() {
      clearTimeout(minuteur);
      vue.montrer(liste[i], function (lisible) {
        echecs = lisible ? 0 : echecs + 1;
        textes();
        programmer(lisible ? VITESSES[reglages.vitesse] * 1000 : Math.min(30000, 1000 * echecs));   // une image illisible est passée ; coupure : on ralentit
        if (lisible) new Image().src = liste[(i + 1) % liste.length].images.web;
      });
    }
    function marche(oui) { enMarche = oui; options.arret = false; garderAllume(oui); textes(); if (oui) programmer(VITESSES[reglages.vitesse] * 1000); else clearTimeout(minuteur); b.relancer(); }
    return {
      noeud: el("section", { classe: "page lecteur" }, vue.couches.concat([texte, b.noeud])),
      ouvrir: function () { garderAllume(enMarche); afficher(); textes(); },
      fermer: function () { b.cacher(); vue.annuler(); clearTimeout(minuteur); enMarche = false; garderAllume(false); },
      veille: function () { clearTimeout(minuteur); garderAllume(false); },
      reveil: function () { if (enMarche) { garderAllume(true); programmer(1500); } },
      commandes: function () { if (b.visible()) b.relancer(); else b.voir(bascule); },
      etat: function () { return { position: i, id: liste[i].id, total: liste.length, enMarche: enMarche, barre: b.visible() }; },
      touche: function (t) {
        if (t === "retour") return false;
        if (t === "bascule" || t === "lecture" || t === "pause") { marche(t === "lecture" || (t === "bascule" && !enMarche)); b.voir(bascule); return true; }
        if (t === "suivant" || t === "avance") { bouger(1); return true; }
        if (t === "precedent" || t === "recul") { bouger(-1); return true; }
        if (!b.visible() && (t === "gauche" || t === "droite")) { bouger(t === "droite" ? 1 : -1); return true; }
        return versBarre(b, bascule, t);
      }
    };
  }

  function lire(m, echec) { var p = m.play(); if (p) p.catch(function (e) { if (e.name !== "AbortError") echec(); }); }

  // Le récit d'un chapitre en images. continu : les chapitres suivants s'enchaînent (« Tout écouter »).
  function recit(liste, k, marque, continu) {
    var c, plan, rang, affichee, n = 0, minuteur = 0, note = 0, ferme = false, fini = false, titreVisible = true, vue = scene(), son = new Audio();
    var duree = window.RECIT.duree, livre = liste === cat.chapitres;
    var carton = el("div", { classe: "carton" }), texte = el("div", { classe: "legende" });
    var suivant = bouton("Chapitre suivant →", function () { chapitre(k + 1); }), encore = bouton("Réécouter", function () { chapitre(k); });
    var bascule = bouton("Pause", function () { marche(son.paused); }), avant = bouton("← Chapitre", function () { chapitre(k - 1); }), apres = bouton("Chapitre →", function () { chapitre(k + 1); });
    var moins = bouton("− 15 s", function () { chercher(position() - 15); }), plus = bouton("+ 15 s", function () { chercher(position() + 15); });
    var b = barre([suivant, encore, avant, bascule, apres, moins, plus, bouton("Retour", retour)], function () { return !son.paused && !fini; }, textes);

    function position() { var t = son.currentTime || 0; for (var i = 0; i < n; i++) t += c.sons[i].duree; return t; }
    function nomDe(x) { return x.numero ? "Chapitre " + x.numero : x.numero === 0 ? "Prologue" : "Témoignage"; }
    function textes() {
      if (!c) return;
      var l = affichee ? K.legende(affichee) : "";
      texte.textContent = l;
      texte.hidden = !l || !reglages.textes || titreVisible || b.visible();
      suivant.hidden = !fini || k >= liste.length - 1; encore.hidden = !fini;
      avant.hidden = fini || k === 0; apres.hidden = fini || k >= liste.length - 1; bascule.hidden = moins.hidden = plus.hidden = fini;
      bascule.textContent = son.paused ? "▶ Reprendre" : "Pause";
      b.ecrire({ titre: (livre ? nomDe(c) + ". " : "") + c.titre, part: fini ? 1 : position() / duree(c), gauche: fini ? "Terminé" : temps(position()) + " sur " + temps(duree(c)),
        droite: continu && k < liste.length - 1 ? "À suivre : " + liste[k + 1].titre : "" });
    }
    function suivre() {
      if (plan.photos.length) {
        var r = Math.floor(position() / plan.pas) % plan.photos.length;
        if (r !== rang) {
          rang = r;
          vue.montrer(plan.photos[r], function (lisible) { if (lisible) { affichee = plan.photos[r]; textes(); } });
          if (plan.photos.length > 1) new Image().src = plan.photos[(r + 1) % plan.photos.length].images.web;
        }
      }
      if (b.visible()) textes();
    }
    function impossible() { if (ferme) return; echec(); b.voir(bascule); textes(); b.ecrire({ gauche: "Cet enregistrement ne peut pas être lu pour le moment." }); }
    function lancerSon(i, t, arrete) {
      n = i; son.src = media(c.sons[i].audio);
      if (t) son.addEventListener("loadedmetadata", function () { son.currentTime = Math.min(t, Math.max(0, son.duration - 1)); }, { once: true });
      if (!arrete) lire(son, impossible);
    }
    function chercher(t) {
      t = borner(t, 0, duree(c) - 1);
      var i = 0; while (i < c.sons.length - 1 && t >= c.sons[i].duree) t -= c.sons[i++].duree;
      if (i === n) son.currentTime = t; else lancerSon(i, t, son.paused);
      suivre();
    }
    function titrer(oui) { clearTimeout(minuteur); titreVisible = oui; carton.hidden = !oui; textes(); }
    function chapitre(i, m) {
      if (!liste[i]) return;
      var memoire = relire("tv-livre-vues"), vues = memoire[liste[i].numero] || [];
      son.pause(); vue.vider();
      k = i; c = liste[k]; plan = cat.composer(c, vues); rang = -1; affichee = null; n = 0; fini = false;
      if (livre) { memoire[c.numero] = vues; ecrire("tv-livre-vues", memoire); }
      carton.replaceChildren(el("p", { texte: nomDe(c) }), el("h1", { texte: c.titre }), el("p", { texte: c.annees || "" }));
      b.cacher(); garderAllume(true);
      lancerSon(m && c.sons[m.son] ? m.son : 0, m ? m.t : 0);
      titrer(true);
      // Sans photo du chapitre, son titre reste à l'écran pendant que Mamili raconte.
      if (plan.photos.length) minuteur = setTimeout(function () { titrer(false); }, DUREE_TITRE);
      suivre();
    }
    function terminer() {
      fini = true; garderAllume(false);
      if (livre) ecrire("tv-livre", k < liste.length - 1 ? { numero: liste[k + 1].numero, son: 0, t: 0, continu: continu } : {});
      carton.replaceChildren(el("p", { texte: livre ? "Fin : " + nomDe(c).toLowerCase() : "Fin" }), el("h1", { texte: c.titre }));
      titrer(true); b.voir(suivant.hidden ? encore : suivant);
    }
    function marche(oui) { if (fini) { if (oui) chapitre(k); return; } if (oui) lire(son, impossible); else son.pause(); }
    function retenir() { if (livre && !fini && c) ecrire("tv-livre", { numero: c.numero, son: n, t: Math.max(0, Math.floor(son.currentTime) - 3), continu: continu }); }
    son.addEventListener("timeupdate", function () { if (ferme) return; suivre(); if (Math.abs(son.currentTime - note) > 5) { note = son.currentTime; retenir(); } });
    son.addEventListener("play", function () { if (ferme) return; garderAllume(true); textes(); b.relancer(); });
    son.addEventListener("pause", function () { if (ferme || fini || son.ended) return; garderAllume(false); textes(); });
    son.addEventListener("ended", function () {
      if (ferme) return;
      if (n < c.sons.length - 1) lancerSon(n + 1);
      else if (continu && k < liste.length - 1) chapitre(k + 1);
      else terminer();
    });
    return {
      noeud: el("section", { classe: "page lecteur" }, vue.couches.concat([carton, texte, b.noeud])), media: son,
      ouvrir: function () { chapitre(k, marque); },
      fermer: function () { retenir(); ferme = true; b.cacher(); clearTimeout(minuteur); vue.annuler(); son.pause(); son.removeAttribute("src"); garderAllume(false); },
      veille: function () { retenir(); if (!fini) { son.pause(); b.voir(bascule); } },
      commandes: function () { if (b.visible()) b.relancer(); else b.voir(bascule); },
      etat: function () { return { numero: c.numero, photos: plan.photos.map(function (p) { return p.id; }), pas: plan.pas, extrait: n, position: position(), pause: son.paused, fini: fini, barre: b.visible(), titre: titreVisible }; },
      touche: function (t) {
        if (t === "retour") return false;
        if (t === "bascule" || t === "lecture" || t === "pause") { marche(t === "lecture" || (t === "bascule" && son.paused)); if (!fini) b.voir(bascule); return true; }
        if (t === "suivant" || t === "precedent") { chapitre(k + (t === "suivant" ? 1 : -1)); return true; }
        if (t === "avance" || t === "recul") { if (!fini) { chercher(position() + (t === "avance" ? 15 : -15)); b.voir(bascule); } return true; }
        return versBarre(b, bascule, t);
      }
    };
  }

  // file : les vidéos courtes s'enchaînent dans leur sélection ; un film long est seul et reprend où on l'avait laissé.
  function video(file, k) {
    var f, fini = false, ferme = false, note = 0, erreur = "", v = el("video", { playsinline: "" }), plusieurs = file.length > 1;
    var encore = bouton("Revoir", function () { ouvrir(k, true); }), debut = bouton("Depuis le début", function () { v.currentTime = 0; lire(v, impossible); });
    var bascule = bouton("Pause", function () { if (v.paused) lire(v, impossible); else v.pause(); });
    var avant = bouton("← Précédent", function () { ouvrir(k - 1); }), apres = bouton("Suivant →", function () { ouvrir(k + 1); });
    var moins = bouton("− 15 s", function () { avancer(-15); }), plus = bouton("+ 15 s", function () { avancer(15); });
    var suite = bouton("", function () { reglages.enchainer = !reglages.enchainer; noter(); textes(); });
    var b = barre([encore, avant, bascule, apres, moins, plus, suite, debut, bouton("Retour", retour)], function () { return !v.paused && !fini; }, textes);

    function textes() {
      if (!f) return;
      var d = isFinite(v.duration) && v.duration ? v.duration : f.secondes;
      encore.hidden = !fini; bascule.hidden = moins.hidden = plus.hidden = fini;
      avant.hidden = !plusieurs || k === 0; apres.hidden = !plusieurs || k >= file.length - 1;
      suite.hidden = !plusieurs || fini; debut.hidden = plusieurs || fini || v.currentTime < 30;
      bascule.textContent = v.paused ? "▶ Lecture" : "Pause"; suite.textContent = "Enchaîner : " + (reglages.enchainer ? "oui" : "non");
      b.ecrire({ titre: f.titre, part: fini ? 1 : v.currentTime / (d || 1), gauche: erreur || (fini ? "Terminé" : temps(v.currentTime) + " sur " + temps(d)),
        droite: plusieurs && k < file.length - 1 && reglages.enchainer ? "À suivre : " + file[k + 1].titre : [f.date, f.lieu].filter(Boolean).join(", ") });
    }
    function impossible() { if (ferme) return; echec(); erreur = "Cette vidéo ne peut pas être lue pour le moment" + (v.error ? " (" + v.error.code + ")" : "") + "."; garderAllume(false); b.voir(apres.hidden ? bascule : apres); textes(); }
    function avancer(s) { v.currentTime = borner(v.currentTime + s, 0, Math.max(0, (v.duration || 0) - 1)); textes(); }
    function ouvrir(i, zero) {
      if (!file[i]) return;
      retenir();
      k = i; f = file[k]; fini = false; erreur = ""; note = 0;
      var m = zero ? 0 : marqueFilm(f);
      b.cacher();
      if (f.affiche) v.poster = f.affiche; else v.removeAttribute("poster");
      v.src = media(f.fichier);
      if (m) v.addEventListener("loadedmetadata", function () { v.currentTime = Math.min(m, Math.max(0, v.duration - 5)); }, { once: true });
      lire(v, impossible); textes();
    }
    // Position gardée pour un film long, sauf tout au début et tout à la fin.
    function retenir() {
      if (!f || f.courte || !v.duration) return;
      var l = relire("tv-films");
      if (!fini && v.currentTime > 20 && v.currentTime < v.duration - 15) l[f.id] = Math.floor(v.currentTime) - 3; else delete l[f.id];
      ecrire("tv-films", l);
    }
    v.addEventListener("timeupdate", function () { if (ferme) return; if (b.visible()) textes(); if (Math.abs(v.currentTime - note) > 5) { note = v.currentTime; retenir(); } });
    v.addEventListener("play", function () { if (ferme) return; erreur = ""; garderAllume(true); textes(); b.relancer(); });
    v.addEventListener("pause", function () { if (ferme || fini || v.ended) return; garderAllume(false); textes(); });
    v.addEventListener("ended", function () {
      if (ferme) return;
      if (plusieurs && reglages.enchainer && k < file.length - 1) { ouvrir(k + 1); return; }
      fini = true; garderAllume(false); retenir(); textes(); b.voir(!apres.hidden ? apres : encore);
    });
    return {
      noeud: el("section", { classe: "page lecteur film" }, [b.noeud]), media: v,
      // Le film est posé sur la page, sous l'interface : une télé Samsung n'affiche pas bien une vidéo agrandie avec elle (echelle).
      ouvrir: function () { document.body.insertBefore(v, ecran); ouvrir(k); },
      fermer: function () { retenir(); ferme = true; b.cacher(); v.pause(); v.removeAttribute("src"); v.load(); if (v.parentNode) v.parentNode.removeChild(v); garderAllume(false); },
      veille: function () { retenir(); if (!fini) { v.pause(); b.voir(bascule); } },
      commandes: function () { if (b.visible()) b.relancer(); else b.voir(bascule); },
      etat: function () { return { id: f.id, rang: k, fini: fini, barre: b.visible(), pause: v.paused, t: v.currentTime }; },
      touche: function (t) {
        if (t === "retour") return false;
        if (t === "bascule" || t === "lecture" || t === "pause") {
          if (fini) { if (t !== "pause") ouvrir(k, true); return true; }
          if (t === "lecture" || (t === "bascule" && v.paused)) lire(v, impossible); else v.pause();
          b.voir(bascule); return true;
        }
        if (t === "suivant" || t === "precedent") { ouvrir(k + (t === "suivant" ? 1 : -1)); return true; }
        if (t === "avance" || t === "recul") { if (!fini) { avancer(t === "avance" ? 15 : -15); b.voir(bascule); } return true; }
        return versBarre(b, bascule, t);
      }
    };
  }

  // À photographier pendant l'essai : ce que vaut l'appareil, et la fluidité mesurée.
  function diagnostic() {
    var infos = {}, ouvert = true;
    try { infos = JSON.parse(window.Coque ? window.Coque.appareil() : "{}"); } catch (e) { /* hors application */ }
    var fluidite = el("div", { texte: "Fluidité : mesure en cours…" }), derniere = el("div", { texte: "Dernière touche : aucune" });
    function info(nom, v) { return el("div", {}, [el("b", { texte: nom + " : " }), document.createTextNode(v || "inconnu")]); }
    var noeud = el("section", { classe: "page" }, [el("div", { classe: "contenu" }, [el("h1", { texte: "Cet appareil" }), el("div", { classe: "info" }, [
      info("Appareil", infos.modele), info("Android", infos.android), info("Moteur web", infos.moteur), info("Mémoire", infos.memoire),
      info("Écran", innerWidth + " × " + innerHeight + " points, densité " + devicePixelRatio), info("Version", VERSION), fluidite, derniere])])]);
    return {
      noeud: noeud,
      ouvrir: function () {
        var n = 0, t0 = performance.now(), contenu = noeud.firstChild;
        // La page glisse pendant la mesure, comme quand on passe d'une rangée à l'autre.
        requestAnimationFrame(function pas(t) {
          if (!ouvert) return;
          n++;
          contenu.style.transition = "none"; contenu.style.transform = "translateY(" + Math.sin((t - t0) / 200) * 12 + "px)";
          if (t - t0 > 2000) { contenu.style.transform = ""; fluidite.textContent = "Fluidité : " + Math.round(n * 1000 / (t - t0)) + " images par seconde"; } else requestAnimationFrame(pas);
        });
      },
      fermer: function () { ouvert = false; },
      touche: function (t) { if (t === "retour") return false; derniere.textContent = "Dernière touche : " + t; return true; }
    };
  }

  // ——— Télécommande ———
  function touche(t) {
    var e = pile[pile.length - 1];
    if (e.touche && e.touche(t)) return true;
    return t === "retour" ? retour() : false;
  }
  function appeler(nom) { var e = pile[pile.length - 1]; if (e && e[nom]) e[nom](); }
  window.TV = { touche: touche, veille: function () { appeler("veille"); }, reveil: function () { if (window.LIEN) window.LIEN.reveil(); appeler("reveil"); }, ecran: function () { return pile[pile.length - 1]; }, profondeur: function () { return pile.length; }, echelle: echelle, catalogue: cat };

  // Clavier : pour l'essai sur ordinateur. Sur la télé, la coque appelle TV.touche directement.
  var CLAVIER = { ArrowLeft: "gauche", ArrowRight: "droite", ArrowUp: "haut", ArrowDown: "bas", Enter: "ok", Escape: "retour", Backspace: "retour", " ": "bascule" };
  document.addEventListener("keydown", function (ev) { if (CLAVIER[ev.key]) { ev.preventDefault(); touche(CLAVIER[ev.key]); } });

  // La page fait 960 × 540 points. Un écran qui en annonce davantage (navigateur d'ordinateur, téléviseur 4K) l'agrandit.
  function echelle() {
    var e = Math.min(innerWidth / 960, innerHeight / 540);
    [ecran, document.querySelector(".pointeur")].forEach(function (n) {
      if (n) n.style.transform = Math.abs(e - 1) > .02 ? "translate(" + (innerWidth - 960 * e) / 2 + "px, " + (innerHeight - 540 * e) / 2 + "px) scale(" + e + ")" : "";
    });
  }
  addEventListener("resize", echelle);
  echelle();
  taille();
  rubrique("accueil");
})();
