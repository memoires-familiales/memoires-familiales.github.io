/* Les films de famille : une affiche par film, et la visionneuse (le film en grand, sa fiche dessous,
   comme pour une photo). La vidéo n'est demandée au serveur qu'à l'ouverture du film.
   La fiche donne le titre, la date, le lieu, l'événement et les personnes ; chacun peut proposer une
   correction (assets/js/correction-photo.js, partagé avec la photothèque).
   Description et séquences sont des données internes (référentiel de la vidéothèque) : jamais
   affichées, même si elles se trouvent dans les données (choix de Samuel, 6/12/2026 : des films
   courts, regardés surtout sur téléphone). */
(function () {
  // Corrections acceptées par la modération appliquées aux données avant tout (corrections-validees.js)
  var V = window.CorrectionsValidees;
  (V ? V.pret(window.FILMS, "film") : Promise.resolve()).then(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var I = window.IDENTITES;
  var films = window.FILMS || { films: [] };
  var C = window.CorrectionPhoto;

  S.avis(films, "Ces films sont des exemples fictifs, sans image : ils montrent comment la page sera organisée. Les films de la famille seront réservés à la famille.");

  function nomsAffiches(f) {
    return I ? I.noms(f.personnes) : (f.personnes || []).filter(Boolean);
  }

  // Une ligne de la fiche ; une information absente reste visible, « à compléter »
  function ligne(dl, titre, contenu, absent) {
    var vide = contenu == null || contenu === "" || (Array.isArray(contenu) && !contenu.length);
    if (vide && !absent) return;
    dl.appendChild(el("dt", { texte: titre }));
    dl.appendChild(vide ? el("dd", { classe: "a-completer", texte: absent })
      : typeof contenu === "string" ? el("dd", { texte: contenu }) : el("dd", null, [].concat(contenu)));
  }

  // Les photos servent aux suggestions de noms, de lieux et d'événements de la fenêtre de correction.
  // Elles ne sont chargées qu'à la première demande (le fichier est lourd).
  var photosPretes = null;
  function chargerPhotos() {
    if (photosPretes) return photosPretes;
    var sources = S.espaceFamille ? ["prive/photos.js"] : ["data/demo/photos.js", "prive/photos.js"];
    photosPretes = sources.reduce(function (suite, chemin) {
      return suite.then(function () {
        return new Promise(function (fini) {
          var script = document.createElement("script");
          script.src = S.racine + chemin;
          script.onload = script.onerror = function () { fini(); };
          document.body.appendChild(script);
        });
      });
    }, Promise.resolve()).then(function () {
      var photos = window.PHOTOTHEQUE && S.memeNature(window.PHOTOTHEQUE, films) ? window.PHOTOTHEQUE.photos || [] : [];
      return photos.concat(films.films || []);
    });
    return photosPretes;
  }

  function boutonCorriger(f) {
    var b = el("button", { type: "button", classe: "bouton bouton--discret bouton-corriger", texte: "Proposer une correction" });
    b.addEventListener("click", function () {
      b.disabled = true;
      chargerPhotos().then(function (collection) {
        b.disabled = false;
        C.ouvrir(f, collection, { type: "film" });
      });
    });
    return b;
  }

  var zone = document.getElementById("films");
  var fiches = [];   // { f, article, noms } : pour les albums
  (films.films || []).forEach(function (f) {
    var noms = nomsAffiches(f);
    var lieu = String(f.lieu || "").split(",")[0];
    var carte = S.carteMedia({
      image: f.affiche ? S.racine + f.affiche : null, icone: "films", lire: !!f.fichier,
      etiquette: f.fichier ? f.duree : f.statut === "à numériser" ? "Bobine à numériser" : "Film à venir",
      titre: f.titre, detail: [f.date && f.date.libelle, lieu].filter(Boolean).join(" · "),
      action: function () { ouvrirFilm(f, false); }
    });
    var article = el("article", { classe: "film", id: f.id }, [carte]);
    zone.appendChild(article);
    fiches.push({ f: f, article: article, noms: noms });
  });

  // Dans « Films à préciser », la réponse s'écrit sous le film ; dans la visionneuse, tout ce qui manque se complète
  var saisieDirecte = !!(C && C.rapide && films.mode !== "demo");
  function tuileFiche(f, auSucces) {
    if (!saisieDirecte) return null;
    var manque = [!(f.date && f.date.annee) && "date", !f.lieu && "lieu", (!nomsAffiches(f).length || f.inconnus > 0) && "personnes"].filter(Boolean);
    return C.completer(f, manque, { type: "film", charger: chargerPhotos, choisi: filtre && filtre.type === "preciser" ? filtre.valeur : null, auSucces: auSucces });
  }
  function tuile(f) {
    if (saisieDirecte && filtre && filtre.type === "preciser" && filtre.valeur === "confirmer") {
      return el("div", { classe: "a-confirmer" }, C.confirmations(f._aConfirmer || []));
    }
    return saisieDirecte && filtre && filtre.type === "preciser" && A_PRECISER[filtre.valeur]
      ? C.rapide(f, filtre.valeur, { type: "film", charger: chargerPhotos }) : null;
  }

  // ---------------------------------------------------------------- la visionneuse

  function $(id) { return document.getElementById(id); }
  var visionneuse = $("fiche-film"), courant = null, enchainer = false;
  function visibles() { return fiches.filter(function (x) { return !x.article.hidden; }).map(function (x) { return x.f; }); }

  function ouvrirFilm(f, lancer, directe) {
    arreterVideo();
    courant = f;
    var video = f.fichier ? el("video", { controls: "", preload: "metadata", playsinline: "", src: S.racine + f.fichier, poster: f.affiche ? S.racine + f.affiche : null }) : null;
    var ecran = el("div", { classe: "ecran" }, video ? [video] : [
      el("span", { classe: "ecran__lecture", "aria-hidden": "true" }),
      el("span", { classe: "ecran__statut", texte: f.statut === "à numériser" ? "Bobine à numériser" : "Film à venir" })
    ]);
    if (video) {
      var depart = S.reprise.position("film", f.id);
      if (depart) video.addEventListener("loadedmetadata", function () { video.currentTime = depart; }, { once: true });
      S.reprise.suivre(video, "film", { id: f.id, titre: f.titre });
      video.addEventListener("ended", function () { if (enchainer) changerFilm(1, true); });
    }
    // La fiche, comme pour une photo
    var dl = el("dl", { classe: "film__fiche" });
    ligne(dl, "Date", f.date && f.date.libelle, "Non renseignée");
    ligne(dl, "Lieu", f.lieu, "Non renseigné");
    ligne(dl, "Événement", f.evenement, "Non renseigné");
    var noms = nomsAffiches(f);
    var blocPersonnes = [];
    if (noms.length) blocPersonnes.push(el("div", { classe: "personnes" }, noms.map(function (n) {
      return S.personne(n, true, "lien-filtre");
    })));
    if (f.inconnus) blocPersonnes.push(el("span", { classe: "inconnus", texte: (noms.length ? "et " : "") + S.pluriel(f.inconnus, "personne à identifier", "personnes à identifier") }));
    ligne(dl, "Dans le film", blocPersonnes, "Personnes à identifier");
    if (f.chapitre) ligne(dl, "Dans le livre", el("a", { href: S.racine + "livre/index.html#chapitre-" + f.chapitre.numero, texte: "Chapitre " + f.chapitre.numero + ". " + f.chapitre.titre }));
    var corrections = null;
    if (C && films.mode !== "demo") {
      corrections = el("dl", { classe: "film__fiche film__corrections" });
      ligne(corrections, "Vous reconnaissez quelqu'un ? Une date est fausse ?", boutonCorriger(f));
      if (C.propositions) C.propositions(f, corrections, "film");
    }
    var corps = $("fiche-film-corps");
    corps.textContent = "";
    corps.appendChild(el("div", { classe: "film__media" }, [ecran]));   // « Regarder sur la télé » se place sous l'écran
    corps.appendChild(el("div", { classe: "fiche__texte" }, [
      el("div", { classe: "tete-info" }, [el("h2", { id: "fiche-film-titre", texte: f.titre }), window.FAVORIS ? window.FAVORIS.bouton("film", f.id, f.titre) : null]),
      tuileFiche(f, function () { C.propositions(f, corrections, "film"); }),
      dl, corrections
    ]));
    var liste = visibles(), rang = liste.indexOf(f);
    $("film-position").textContent = rang >= 0 ? "Film " + (rang + 1) + " sur " + liste.length : "";
    $("film-precedent").disabled = rang <= 0;
    $("film-suivant").disabled = rang < 0 || rang >= liste.length - 1;
    etapeFilm.ouvrir(location.pathname + location.search + "#" + encodeURIComponent(f.id), directe);
    if (!visionneuse.open) visionneuse.showModal();
    corps.scrollTop = 0;
    if (video && lancer) { var p = video.play(); if (p && p.catch) p.catch(function () { /* le bouton de lecture reste là */ }); }
  }
  function changerFilm(pas, lancer) {
    var liste = visibles(), i = liste.indexOf(courant) + pas;
    if (i >= 0 && i < liste.length) ouvrirFilm(liste[i], lancer); else enchainer = false;
  }
  function arreterVideo() {
    var v = visionneuse.querySelector("video");
    if (v && !v.paused && !(S.surLaTele && S.surLaTele(v))) v.pause();   // un film regardé sur la télévision continue
  }
  // Retour referme le film ; Suivant le rouvre (voir suivreAncre)
  var etapeFilm = S.fenetre("film", { ouverte: function () { return visionneuse.open; }, fermer: function () { visionneuse.close(); }, bouton: $("film-fermer") });
  $("film-precedent").addEventListener("click", function () { enchainer = false; changerFilm(-1); });
  $("film-suivant").addEventListener("click", function () { changerFilm(1, enchainer); });
  $("film-fermer").addEventListener("click", function () { visionneuse.close(); });
  visionneuse.addEventListener("close", function () {
    arreterVideo();
    enchainer = false;
    etapeFilm.fermee();
    var x = fiches.filter(function (y) { return y.f === courant; })[0];
    if (x) x.article.querySelector("button").focus();
  });
  $("films-enchainer").addEventListener("click", function () {
    var liste = visibles().filter(function (f) { return f.fichier; });
    if (!liste.length) return;
    enchainer = true;
    ouvrirFilm(liste[0], true);
  });

  // ---------------------------------------------------------------- albums (comme pour les photos)
  // Onglet « Tous les films » d'abord (la page s'ouvre toujours dessus), puis les tris.
  // Un filtre à la fois : { type: "personne" | "lieu" | "annee" | "evenement" | "preciser", valeur }.
  // Il se lit et s'écrit dans l'adresse (?p=, ?lieu=, ?annee=, ?ev=, ?preciser=) ; un lien qui en porte un
  // ouvre l'onglet correspondant. Les films hors du filtre sont seulement masqués (lecteurs et liens « télé » gardés).
  var ONGLETS_FILMS = ["personne", "lieu", "annee", "evenement", "preciser"];
  var PARAMETRES = { personne: "p", lieu: "lieu", annee: "annee", evenement: "ev", preciser: "preciser" };
  var A_PRECISER = {
    personnes: { titre: "Personnes à identifier", question: "Qui est dans le film ?", test: function (x) { return !x.noms.length; } },
    date: { titre: "Date à retrouver", question: "Quand a-t-il été tourné ?", test: function (x) { return !(x.f.date && x.f.date.annee); } },
    lieu: { titre: "Lieu à retrouver", question: "Où a-t-il été tourné ?", test: function (x) { return !x.f.lieu; } },
    confirmer: { titre: "À confirmer", question: "Un proche a proposé une réponse", test: function (x) { return !!(x.f._aConfirmer && x.f._aConfirmer.length); } }
  };
  // Un même lieu écrit avec ou sans son pays (« Fonsorbes », « Fonsorbes, France ») ne fait qu'un album ;
  // l'album prend l'écriture la plus fréquente (à égalité, la plus courte).
  var cleLieu = V && V.sansPays ? V.sansPays : function (t) { return String(t || "").toLowerCase().trim(); };
  var nf = new Intl.NumberFormat("fr-FR");
  var albumsSection = document.getElementById("albums-films");
  var filtre = null;
  var ongletFilms = "tous";

  function correspond(x, flt) {
    if (!flt) return true;
    if (flt.type === "personne") return x.noms.indexOf(flt.valeur) >= 0;
    if (flt.type === "lieu") return !!x.f.lieu && cleLieu(x.f.lieu) === cleLieu(flt.valeur);
    if (flt.type === "annee") return !!(x.f.date && String(x.f.date.annee) === String(flt.valeur));
    if (flt.type === "evenement") return x.f.evenement === flt.valeur;
    if (flt.type === "preciser") return !!(A_PRECISER[flt.valeur] && A_PRECISER[flt.valeur].test(x));
    return true;
  }
  function memeFiltre(a, b) { return !!(a && b && a.type === b.type && String(a.valeur) === String(b.valeur)); }
  function trier(groupes, ordre) {
    return Object.keys(groupes).map(function (k) { return { valeur: k, fiches: groupes[k] }; }).sort(ordre);
  }
  function grouper(cle) {
    var g = {};
    fiches.forEach(function (x) {
      [].concat(cle(x) || []).forEach(function (v) { if (v != null && v !== "") (g[v] = g[v] || []).push(x); });
    });
    return g;
  }
  function parNombre(a, b) { return b.fiches.length - a.fiches.length || a.valeur.localeCompare(b.valeur, "fr", { sensitivity: "base" }); }
  function datation(x) { return (x.f.date && (x.f.date.iso || String(x.f.date.annee))) || "9999"; }

  function albumsDe(onglet) {
    if (onglet === "personne") return trier(grouper(function (x) { return x.noms; }), parNombre)
      .map(function (g) { return { titre: S.nomComplet(g.valeur), fiches: g.fiches, filtre: { type: "personne", valeur: g.valeur } }; });
    if (onglet === "lieu") {
      var ecritures = {};
      fiches.forEach(function (x) {
        if (!x.f.lieu) return;
        var e = ecritures[cleLieu(x.f.lieu)] = ecritures[cleLieu(x.f.lieu)] || {};
        e[x.f.lieu] = (e[x.f.lieu] || 0) + 1;
      });
      var libelle = function (cle) {
        var e = ecritures[cle];
        return Object.keys(e).sort(function (a, b) { return e[b] - e[a] || a.length - b.length || a.localeCompare(b, "fr"); })[0];
      };
      return trier(grouper(function (x) { return x.f.lieu ? cleLieu(x.f.lieu) : null; }), parNombre)
        .map(function (g) { var t = libelle(g.valeur); return { titre: t, fiches: g.fiches, filtre: { type: "lieu", valeur: t } }; });
    }
    if (onglet === "annee") return trier(grouper(function (x) { return x.f.date && x.f.date.annee; }), function (a, b) { return Number(a.valeur) - Number(b.valeur); })
      .map(function (g) { return { titre: g.valeur, fiches: g.fiches, filtre: { type: "annee", valeur: g.valeur } }; });
    if (onglet === "evenement") return trier(grouper(function (x) { return x.f.evenement; }), function (a, b) { return datation(a.fiches[0]) < datation(b.fiches[0]) ? -1 : 1; })
      .map(function (g) { return { titre: g.valeur, fiches: g.fiches, filtre: { type: "evenement", valeur: g.valeur } }; });
    return Object.keys(A_PRECISER).map(function (k) {
      return { titre: A_PRECISER[k].titre, question: A_PRECISER[k].question, fiches: fiches.filter(A_PRECISER[k].test), filtre: { type: "preciser", valeur: k } };
    }).filter(function (a) { return a.fiches.length; });
  }

  var MANQUE = {
    personne: "Les personnes ne sont pas encore indiquées dans les films.",
    lieu: "Aucun lieu n'est encore indiqué pour les films.",
    annee: "Aucune date n'est encore indiquée pour les films.",
    evenement: "Aucun événement n'est encore indiqué pour les films.",
    preciser: "Chaque film a ses personnes, sa date et son lieu : rien à préciser pour l'instant."
  };
  var SANS = { personne: "de personnes indiquées", lieu: "de lieu", annee: "de date" };
  function introduction(onglet, albums) {
    var aider = C && films.mode !== "demo" ? " Vous savez ? Sur la fiche du film, « Proposer une correction »." : "";
    if (onglet === "preciser") return !albums.length ? MANQUE.preciser : "Ces films attendent encore un renseignement." + (saisieDirecte
      ? " Ouvrez un album, puis répondez sous le film. « Certain » : seuls vous et Samuel voyez la réponse. « Pas certain » : la famille peut donner son avis." : aider);
    if (!albums.length) return MANQUE[onglet] + aider;
    var sans = fiches.filter(function (x) {
      return onglet === "personne" ? !x.noms.length : onglet === "lieu" ? !x.f.lieu : onglet === "annee" ? !(x.f.date && x.f.date.annee) : !x.f.evenement;
    }).length;
    if (!sans) return "";
    if (onglet === "evenement") return "Les autres films (" + nf.format(sans) + ") ne sont rattachés à aucun événement.";
    return (sans > 1 ? nf.format(sans) + " films n'ont" : "1 film n'a") + " pas encore " + SANS[onglet] + " : voir « Films à préciser ».";
  }

  function ecrireAdresse() {
    if (!window.history || !history.replaceState) return;
    var u = new URL(location.href);
    Object.keys(PARAMETRES).forEach(function (k) { u.searchParams.delete(PARAMETRES[k]); });
    if (filtre) u.searchParams.set(PARAMETRES[filtre.type], filtre.valeur);
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  }
  function lireAdresse() {
    var q = new URLSearchParams(location.search);
    for (var i = 0; i < ONGLETS_FILMS.length; i++) {
      var t = ONGLETS_FILMS[i], v = q.get(PARAMETRES[t]);
      if (v) return { type: t, valeur: v };
    }
    return null;
  }

  function appliquer() {
    var visibles = 0;
    zone.classList.toggle("grille-cartes--preciser", saisieDirecte && !!filtre && filtre.type === "preciser");
    fiches.forEach(function (x) {
      var ok = correspond(x, filtre);
      x.article.hidden = !ok;
      var ancienne = x.article.querySelector(".a-confirmer, .rapide"), nouvelle = ok ? tuile(x.f) : null;
      if (ancienne) ancienne.remove();
      if (nouvelle) x.article.appendChild(nouvelle);
      if (ok) visibles++;
    });
    $("films-enchainer").hidden = !fiches.some(function (x) { return !x.article.hidden && x.f.fichier; });
    var album = filtre ? albumsDe(filtre.type).filter(function (a) { return memeFiltre(a.filtre, filtre); })[0] : null;
    document.getElementById("films-titre").textContent = album ? album.titre : filtre ? "Films choisis" : "Tous les films";
    document.getElementById("films-tout").hidden = !filtre;
    var compte = document.getElementById("films-compte");
    compte.textContent = filtre ? nf.format(visibles) + " sur " + S.pluriel(fiches.length, "film", "films") : S.pluriel(fiches.length, "film", "films");
    compte.hidden = false;
    ecrireAdresse();
    rendreAlbums();
  }

  function rendreAlbums() {
    Array.prototype.forEach.call(albumsSection.querySelectorAll("[data-tri-films]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-tri-films") === ongletFilms));
    });
    var tous = ongletFilms === "tous";
    var liste = document.getElementById("albums-films-liste");
    liste.hidden = tous;
    var albums = tous ? [] : albumsDe(ongletFilms);
    var intro = document.getElementById("albums-films-intro");
    intro.textContent = tous ? "" : introduction(ongletFilms, albums);
    intro.hidden = !intro.textContent;
    liste.textContent = "";
    var dejaPrises = {};   // une image différente pour chaque album quand c'est possible
    albums.forEach(function (a) {
      var actif = memeFiltre(a.filtre, filtre);
      var avecImage = a.fiches.filter(function (x) { return x.f.affiche; });
      var couverture = avecImage.filter(function (x) { return !dejaPrises[x.f.affiche]; })[0] || avecImage[0];
      if (couverture) dejaPrises[couverture.f.affiche] = true;
      var bouton = el("button", { type: "button", classe: "album", "aria-pressed": String(actif) }, [
        couverture ? S.sansBandes(el("img", { src: S.racine + couverture.f.affiche, alt: "", loading: "lazy", decoding: "async" })) : el("span", { classe: "album__sans-image" }),
        el("strong", { texte: a.titre }),
        el("small", null, [S.pluriel(a.fiches.length, "film", "films"), a.question ? el("b", { texte: a.question }) : null])
      ]);
      bouton.addEventListener("click", function () {
        filtre = actif ? null : a.filtre;
        appliquer();
        if (!actif) {
          var titre = document.getElementById("films-titre");
          titre.scrollIntoView({ block: "start", behavior: "smooth" });
          titre.focus({ preventScroll: true });
        }
      });
      liste.appendChild(el("li", null, [bouton]));
    });
  }

  if (fiches.length && albumsSection) {
    albumsSection.hidden = false;
    document.getElementById("films-tete").hidden = false;
    Array.prototype.forEach.call(albumsSection.querySelectorAll("[data-tri-films]"), function (b) {
      b.addEventListener("click", function () {
        var onglet = b.getAttribute("data-tri-films");
        if (onglet === ongletFilms) return;
        ongletFilms = onglet;
        // un album d'un autre onglet ne se voit plus (et « Tous les films » n'en garde aucun) : on repart de tous les films
        if (filtre && filtre.type !== onglet) filtre = null;
        appliquer();
      });
    });
    document.getElementById("films-tout").addEventListener("click", function () {
      filtre = null;
      appliquer();
      document.getElementById("films-titre").focus({ preventScroll: true });
    });
    if (saisieDirecte) C.toutes().then(function (liste) {
      fiches.forEach(function (x) { x.f._aConfirmer = C.aConfirmer(liste, x.f, true); });
      if (filtre && filtre.valeur === "confirmer") appliquer(); else rendreAlbums();
    }, function () { /* base absente */ });
    filtre = lireAdresse();
    if (filtre) ongletFilms = filtre.type;
    appliquer();
  }

  // après une correction enregistrée, la proposition apparaît aussitôt sous le film
  if (C && C.surEnvoi) C.surEnvoi(function (f) {
    var dl = f && f === courant && visionneuse.querySelector(".film__corrections");
    if (dl && C.propositions) C.propositions(f, dl, "film");
  });

  if (!zone.children.length) zone.appendChild(el("p", { classe: "vide-rubrique", texte: "Aucun film n'est encore numérisé." }));
  // Lien direct vers un film : films/#identifiant
  function suivreAncre() {
    var cible = S.ancre();
    var x = cible && fiches.filter(function (y) { return y.article === cible; })[0];
    if (!x) return;
    if (cible.hidden) { filtre = null; appliquer(); }
    if (visionneuse.open && courant === x.f) return;
    if (!S.repere()) cible.scrollIntoView({ block: "center" });
    ouvrirFilm(x.f, false, true);
  }
  if (fiches.length) {
    var garde = S.repere();
    if (garde && garde.page && !filtre && (garde.page.onglet === "tous" || ONGLETS_FILMS.indexOf(garde.page.onglet) >= 0)) { ongletFilms = garde.page.onglet; appliquer(); }
    S.suivrePage({ cartes: "article.film", lire: function () { return { onglet: ongletFilms }; } });
  }
  suivreAncre();
  window.addEventListener("hashchange", suivreAncre);
  });
})();
