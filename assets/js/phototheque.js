/* Photothèque — recherche, filtres, galerie et fiche de chaque photo.
   Les données arrivent dans window.PHOTOTHEQUE (data/demo/photos.js ou prive/photos.js). */
(function () {
  // Corrections acceptées par la modération appliquées aux données avant tout (corrections-validees.js)
  var V = window.CorrectionsValidees;
  (V ? V.pret(window.PHOTOTHEQUE, "photo") : Promise.resolve()).then(function () {
  "use strict";

  var PAR_PAGE = 48;
  var S = window.SITE;
  // « Prénom NOM (surnom) », jamais le surnom seul (voir SITE.nomComplet dans site.js)
  function nomComplet(nom) { return String(nom || "").replace(/\s*;\s*/g, ", ").replace(/\s+/g, " ").trim(); }
  var racine = document.body.getAttribute("data-racine") || "";
  var donnees = window.PHOTOTHEQUE || { photos: [], mode: "demo" };
  var I = donnees.mode === "demo" ? null : window.IDENTITES;
  var photos = (donnees.photos || []).filter(function (p) { return !p.retiree; });

  // ---------------------------------------------------------------- outils

  function $(id) { return document.getElementById(id); }

  // L'adresse garde les filtres et la photo ouverte (quand le navigateur le permet).
  function remplacerAdresse(url) {
    S.noterEtape({}, url);
  }

  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "texte") n.textContent = attrs[k];
        else if (k === "classe") n.className = attrs[k];
        else n.setAttribute(k, attrs[k]);
      });
    }
    (enfants || []).forEach(function (e) {
      if (e == null) return;
      n.appendChild(typeof e === "string" ? document.createTextNode(e) : e);
    });
    return n;
  }

  function normaliser(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  var nf = new Intl.NumberFormat("fr-FR");
  function nb(n, sing, plur) { return nf.format(n) + " " + (n > 1 ? plur : sing); }

  // Repère de l'année : regroupements choisis par Samuel (24/12/2026)
  function periode(p) {
    var a = p.date && p.date.annee;
    if (!a) return "Sans date connue";
    return a < 1940 ? "Avant 1940" : a >= 1980 ? "1980 et après" : "Années " + Math.floor(a / 10) * 10;
  }

  function decennie(p) {
    return p.date && p.date.annee ? String(Math.floor(p.date.annee / 10) * 10) : "sans";
  }

  // « Algérie ? » (pays incertain sur la fiche) se range avec « Algérie » : pas d'album ni de choix à part.
  // La fiche garde son point d'interrogation.
  function paysDe(p) { return p.lieu && p.lieu.pays ? String(p.lieu.pays).replace(/\s*\?\s*$/, "") : ""; }
  function cleLieuPays(p) { return paysDe(p) ? "pays:" + paysDe(p) : null; }
  function cleLieuVille(p) {
    return p.lieu && p.lieu.ville ? "ville:" + paysDe(p) + "|" + p.lieu.ville : null;
  }

  function texteLieu(p, court) {
    if (!p.lieu) return "";
    var l = p.lieu, morceaux = [];
    if (l.precis && !court) morceaux.push(l.precis);
    if (l.ville) morceaux.push(l.ville);
    if (l.pays && (!court || !l.ville)) morceaux.push(l.pays);
    return morceaux.join(", ");
  }

  function image(p, taille) {
    return p.images && p.images[taille] ? racine + p.images[taille] : null;
  }

  // Texte de recherche de chaque photo, calculé une seule fois
  photos.forEach(function (p, i) {
    p._ordre = i;
    p._dec = decennie(p);
    p._personnes = (I && I.noms(p.personnes)) || p.personnes || [];
    p._texte = normaliser([
      p.numero, p.titre, p.date && p.date.libelle, p.date && p.date.annee,
      p.lieu && p.lieu.pays, p.lieu && p.lieu.ville, p.lieu && p.lieu.precis,
      (I ? p._personnes.flatMap(I.variantes) : p._personnes).join(" "), p.autres_mentions, p.evenement, p.chapitre,
      p.notes, p.legende, (p.mots_cles || []).join(" "), p.provenance, p.type
    ].join(" "));
  });

  // ---------------------------------------------------------------- état

  var etat = lireEtat();
  var albumsPrets = false;
  var resultats = [];
  var affichees = 0;
  var periodes = [], reperePret = false;

  function etatVide() {
    return { q: "", personnes: [], lieu: "", evenement: "", chapitre: "", dec: "", identifier: false, sansDate: false, sansLieu: false, aConfirmer: false, tri: "chrono" };
  }

  function lireEtat() {
    var e = etatVide();
    var u = new URLSearchParams(location.search);
    e.q = u.get("q") || "";
    e.personnes = (I && I.noms(u.getAll("p"))) || u.getAll("p");
    e.lieu = u.get("lieu") || "";
    e.evenement = u.get("evt") || "";
    e.chapitre = u.get("chap") || "";
    e.dec = u.get("dec") || "";
    e.identifier = u.get("id") === "1";
    e.sansDate = u.get("sans-date") === "1";
    e.sansLieu = u.get("sans-lieu") === "1";
    e.aConfirmer = u.get("a-confirmer") === "1";
    e.tri = u.get("tri") === "numero" ? "numero" : "chrono";
    return e;
  }

  function ecrireEtat() {
    var u = new URLSearchParams();
    if (etat.q) u.set("q", etat.q);
    etat.personnes.forEach(function (p) { u.append("p", p); });
    if (etat.lieu) u.set("lieu", etat.lieu);
    if (etat.evenement) u.set("evt", etat.evenement);
    if (etat.chapitre) u.set("chap", etat.chapitre);
    if (etat.dec) u.set("dec", etat.dec);
    if (etat.identifier) u.set("id", "1");
    if (etat.sansDate) u.set("sans-date", "1");
    if (etat.sansLieu) u.set("sans-lieu", "1");
    if (etat.aConfirmer) u.set("a-confirmer", "1");
    if (etat.tri !== "chrono") u.set("tri", etat.tri);
    var s = u.toString();
    remplacerAdresse(location.pathname + (s ? "?" + s : "") + location.hash);
  }

  // ---------------------------------------------------------------- filtrage

  function correspond(p, sauf) {
    if (sauf !== "q" && etat.q) {
      var mots = normaliser(etat.q).split(/\s+/).filter(Boolean);
      for (var i = 0; i < mots.length; i++) if (p._texte.indexOf(mots[i]) === -1) return false;
    }
    if (sauf !== "personne" && etat.personnes.length) {
      var pp = p._personnes;
      for (var j = 0; j < etat.personnes.length; j++) if (pp.indexOf(etat.personnes[j]) === -1) return false;
    }
    if (sauf !== "lieu" && etat.lieu) {
      if (etat.lieu !== cleLieuPays(p) && etat.lieu !== cleLieuVille(p)) return false;
    }
    if (sauf !== "evenement" && etat.evenement && p.evenement !== etat.evenement) return false;
    if (sauf !== "chapitre" && etat.chapitre && p.chapitre !== etat.chapitre) return false;
    if (sauf !== "dec" && etat.dec && p._dec !== etat.dec) return false;
    if (sauf !== "identifier" && etat.identifier && !p.a_identifier) return false;
    if (etat.sansDate && p._dec !== "sans") return false;
    if (etat.aConfirmer && !(p._aConfirmer && p._aConfirmer.length)) return false;
    if (etat.sansLieu && p.lieu && [p.lieu.pays, p.lieu.ville, p.lieu.precis].some(function (v) { return String(v || "").trim(); })) return false;
    return true;
  }

  function trier(liste) {
    return liste.sort(function (a, b) {
      if (etat.tri === "chrono") {
        var ta = a.date && a.date.tri, tb = b.date && b.date.tri;
        if (ta && !tb) return -1;
        if (!ta && tb) return 1;
        if (ta && tb && ta !== tb) return ta < tb ? -1 : 1;
      }
      var na = a.numero || "~", nb2 = b.numero || "~";
      return na < nb2 ? -1 : na > nb2 ? 1 : a._ordre - b._ordre;
    });
  }

  function compter(sauf, cleFn) {
    var c = {};
    photos.forEach(function (p) {
      if (!correspond(p, sauf)) return;
      [].concat(cleFn(p)).forEach(function (k) { if (k) c[k] = (c[k] || 0) + 1; });
    });
    return c;
  }

  // ---------------------------------------------------------------- rendu des filtres

  function option(valeur, libelle, choisie) {
    var o = el("option", { value: valeur, texte: libelle });
    if (choisie) o.selected = true;
    return o;
  }

  function remplirSelect(select, titreVide, groupes, valeur) {
    select.textContent = "";
    select.appendChild(option("", titreVide, !valeur));
    groupes.forEach(function (g) {
      var parent = select;
      if (g.titre) { parent = el("optgroup", { label: g.titre }); select.appendChild(parent); }
      g.options.forEach(function (o) { parent.appendChild(option(o.valeur, o.libelle, o.valeur === valeur)); });
    });
  }

  function triAlpha(a, b) { return a.localeCompare(b, "fr", { sensitivity: "base" }); }

  function rendreFiltres() {
    // Personnes : les plus présentes, puis toutes par ordre alphabétique
    var cp = compter("personne", function (p) { return p._personnes; });
    etat.personnes.forEach(function (n) { delete cp[n]; });
    var noms = Object.keys(cp);
    var frequents = noms.slice().sort(function (a, b) { return cp[b] - cp[a] || triAlpha(a, b); }).slice(0, 8);
    var groupes = [];
    if (noms.length > 12) {
      groupes.push({ titre: "Les plus présentes", options: frequents.map(function (n) { return { valeur: n, libelle: nomComplet(n) + " — " + cp[n] }; }) });
    }
    groupes.push({ titre: noms.length > 12 ? "Toutes, par ordre alphabétique" : "", options: noms.sort(triAlpha).map(function (n) { return { valeur: n, libelle: nomComplet(n) + " — " + cp[n] }; }) });
    remplirSelect($("f-personne"), etat.personnes.length ? "Ajouter une personne…" : "Toutes les personnes", groupes, "");

    // Lieux : par pays, puis par ville
    var cl = compter("lieu", function (p) { return [cleLieuPays(p), cleLieuVille(p)]; });
    var pays = Object.keys(cl).filter(function (k) { return k.indexOf("pays:") === 0; }).map(function (k) { return k.slice(5); }).sort(triAlpha);
    remplirSelect($("f-lieu"), "Tous les lieux", pays.map(function (py) {
      var villes = Object.keys(cl).filter(function (k) { return k.indexOf("ville:" + py + "|") === 0; })
        .sort(function (a, b) { return triAlpha(a, b); });
      return {
        titre: py,
        options: [{ valeur: "pays:" + py, libelle: py + " (tout le pays) — " + cl["pays:" + py] }].concat(
          villes.map(function (v) { return { valeur: v, libelle: v.split("|")[1] + " — " + cl[v] }; }))
      };
    }), etat.lieu);

    var ce = compter("evenement", function (p) { return p.evenement; });
    remplirSelect($("f-evenement"), "Tous les événements", [{ options: Object.keys(ce).sort(triAlpha).map(function (k) { return { valeur: k, libelle: k + " — " + ce[k] }; }) }], etat.evenement);

    var cc = compter("chapitre", function (p) { return p.chapitre; });
    var chapitres = Object.keys(cc).sort(function (a, b) {
      var na = parseInt((a.match(/\d+/) || [9999])[0], 10), nb3 = parseInt((b.match(/\d+/) || [9999])[0], 10);
      var pa = /^partie/i.test(a) ? 0 : 1, pb = /^partie/i.test(b) ? 0 : 1;
      return pa - pb || na - nb3 || triAlpha(a, b);
    });
    remplirSelect($("f-chapitre"), "Tous les chapitres", [{ options: chapitres.map(function (k) { return { valeur: k, libelle: k + " — " + cc[k] }; }) }], etat.chapitre);
    $("f-chapitre").closest(".champ").hidden = chapitres.length === 0 && !etat.chapitre;
    $("f-evenement").closest(".champ").hidden = Object.keys(ce).length === 0 && !etat.evenement;

    $("f-identifier").checked = etat.identifier;
    $("f-sans-date").checked = etat.sansDate;
    $("f-sans-lieu").checked = etat.sansLieu;
    $("tri").value = etat.tri;
    if (document.activeElement !== $("q")) $("q").value = etat.q;

    rendreFrise();
    rendreActifs();
  }

  function rendreFrise() {
    var frise = $("frise");
    var toutes = {};
    photos.forEach(function (p) { toutes[p._dec] = true; });
    var decs = Object.keys(toutes).filter(function (d) { return d !== "sans"; }).sort();
    var c = compter("dec", function (p) { return p._dec; });
    var max = 1;
    decs.concat("sans").forEach(function (d) { if ((c[d] || 0) > max) max = c[d]; });
    frise.textContent = "";
    decs.concat(toutes.sans ? ["sans"] : []).forEach(function (d) {
      var n = c[d] || 0;
      var b = el("button", {
        type: "button",
        "aria-pressed": String(etat.dec === d),
        "aria-label": (d === "sans" ? "Photos sans date" : "Années " + d) + ", " + nb(n, "photo", "photos"),
        title: nb(n, "photo", "photos")
      }, [
        el("span", { classe: "barre", style: "height:" + Math.max(n ? 6 : 2, Math.round(n / max * 100)) + "%" }),
        el("span", { classe: "annee", texte: d === "sans" ? "Sans date" : d })
      ]);
      if (d === "sans") b.className = "sans-date";
      if (!n && etat.dec !== d) b.disabled = true;
      b.addEventListener("click", function () {
        etat.dec = etat.dec === d ? "" : d;
        miseAJour();
      });
      frise.appendChild(b);
    });
  }

  function libelleLieu(v) {
    return v.indexOf("pays:") === 0 ? v.slice(5) : v.split("|")[1];
  }

  function rendreActifs() {
    var zone = $("actifs");
    zone.textContent = "";
    var filtres = [];
    if (etat.q) filtres.push(["« " + etat.q + " »", function () { etat.q = ""; $("q").value = ""; }]);
    etat.personnes.forEach(function (n) {
      filtres.push([nomComplet(n), function () { etat.personnes = etat.personnes.filter(function (x) { return x !== n; }); }]);
    });
    if (etat.lieu) filtres.push([libelleLieu(etat.lieu), function () { etat.lieu = ""; }]);
    if (etat.dec) filtres.push([etat.dec === "sans" ? "Sans date" : "Années " + etat.dec, function () { etat.dec = ""; }]);
    if (etat.evenement) filtres.push([etat.evenement, function () { etat.evenement = ""; }]);
    if (etat.chapitre) filtres.push([etat.chapitre, function () { etat.chapitre = ""; }]);
    if (etat.identifier) filtres.push(["Visages à identifier", function () { etat.identifier = false; }]);
    if (etat.sansDate) filtres.push(["Date manquante", function () { etat.sansDate = false; }]);
    if (etat.sansLieu) filtres.push(["Lieu manquant", function () { etat.sansLieu = false; }]);
    if (etat.aConfirmer) filtres.push(["À confirmer", function () { etat.aConfirmer = false; }]);

    filtres.forEach(function (f) {
      var b = el("button", { type: "button", classe: "pastille", "aria-label": "Retirer le filtre " + f[0], texte: f[0] });
      b.addEventListener("click", function () { f[1](); miseAJour(); });
      zone.appendChild(b);
    });
    if (filtres.length > 1) {
      var tout = el("button", { type: "button", classe: "lien-effacer", texte: "Tout effacer" });
      tout.addEventListener("click", effacer);
      zone.appendChild(tout);
    }
    var nbAutres = filtres.length - (etat.q ? 1 : 0) - (etat.dec ? 1 : 0);
    $("nb-filtres").textContent = nbAutres > 0 ? "(" + nbAutres + ")" : "";
  }

  // ---------------------------------------------------------------- rendu de la grille

  // Dans « Date à retrouver », « Lieu à retrouver » et « Visages à reconnaître », la réponse s'écrit sous la photo
  var saisieDirecte = !!(window.CorrectionPhoto && window.CorrectionPhoto.rapide && donnees.mode !== "demo");
  function aDemander() {
    if (!saisieDirecte) return [];
    return [etat.sansDate && "date", etat.sansLieu && "lieu", etat.identifier && "personnes"].filter(Boolean);
  }
  function tuiles(p) {
    return aDemander().map(function (champ) { return window.CorrectionPhoto.rapide(p, champ, { type: "photo", collection: photos }); })
      .concat(etat.aConfirmer ? window.CorrectionPhoto.confirmations(p._aConfirmer || []) : []);
  }

  // La fiche demande tout ce qui manque, d'où que l'on vienne ; une date approximative s'y confirme aussi
  function tuilesFiche(p, zone, dl) {
    zone.textContent = "";
    if (!saisieDirecte) return;
    var C = window.CorrectionPhoto;
    var manque = [!(p.date && p.date.annee) && "date", !aLieu(p) && "lieu", (p.a_identifier || p.inconnus > 0) && "personnes"].filter(Boolean);
    var tuile = C.completer(p, manque, { type: "photo", collection: photos, choisi: aDemander()[0], auSucces: function () { C.propositions(p, dl); } });
    if (tuile) zone.appendChild(tuile);
    C.toutes().then(function (liste) {
      var question = p === resultats[courante] && !zone.querySelector(".rapide--avis") && C.dateAVerifier(liste, p);
      if (question) zone.insertBefore(C.confirmations([question])[0], zone.firstChild);
    }, function () { /* base absente */ });
  }

  function vignette(p, index) {
    var lieu = texteLieu(p, true);
    var date = p.date || {};
    var mini = image(p, "miniature");
    var tirage = mini
      ? el("span", { classe: "tirage" }, [el("img", { src: mini, alt: "", loading: "lazy", decoding: "async" })])
      : el("span", { classe: "tirage tirage--absent" }, [el("span", { texte: p.numero || "Photo" })]);
    var noms = p._personnes.slice(0, 4).join(", ");
    var a = el("a", {
      classe: "vignette",
      href: "#" + encodeURIComponent(p.numero || p.id),
      "data-index": String(index),
      title: noms || null,
      "aria-label": [p.numero, date.libelle, lieu, noms ? "avec " + noms : ""].filter(Boolean).join(", ")
    }, [
      tirage,
      el("span", { classe: "legende-v" }, [
        el("span", { classe: date.precision === "inconnue" ? "v-incertaine" : "v-date", texte: date.libelle || "Date inconnue" }),
        lieu ? el("span", { classe: "v-lieu", texte: lieu }) : null
      ])
    ]);
    return el("li", null, [a].concat(tuiles(p)));
  }

  // Périodes présentes dans la liste, dans l'ordre : { nom, debut (rang de la première photo), nombre }
  function calculerPeriodes() {
    periodes = [];
    if (etat.tri !== "chrono") return;
    resultats.forEach(function (p, i) {
      var nom = periode(p), d = periodes[periodes.length - 1];
      if (d && d.nom === nom) d.nombre++; else periodes.push({ nom: nom, debut: i, nombre: 1 });
    });
  }
  function titrePeriode(nom) {
    var g = periodes.filter(function (x) { return x.nom === nom; })[0];
    return el("li", { classe: "grille__periode" }, [el("h3", null, [nom + " ", el("small", { texte: nb(g.nombre, "photo", "photos") })])]);
  }

  function afficherSuite() {
    var grille = $("grille");
    var fin = Math.min(resultats.length, affichees + PAR_PAGE);
    var frag = document.createDocumentFragment();
    for (var i = affichees; i < fin; i++) {
      if (periodes.length > 1 && i && periode(resultats[i]) !== periode(resultats[i - 1])) frag.appendChild(titrePeriode(periode(resultats[i])));
      frag.appendChild(vignette(resultats[i], i));
    }
    grille.appendChild(frag);
    affichees = fin;
    $("suite").hidden = affichees >= resultats.length;
    $("plus").textContent = "Afficher plus de photos (" + nf.format(resultats.length - affichees) + " restantes)";
  }

  function miseAJour() {
    resultats = trier(photos.filter(function (p) { return correspond(p); }));
    affichees = 0;
    calculerPeriodes();
    $("grille").textContent = "";
    $("grille").classList.toggle("grille--preciser", aDemander().length > 0 || etat.aConfirmer);
    afficherSuite();
    var filtre = resultats.length !== photos.length;
    $("compte").textContent = filtre
      ? nb(resultats.length, "photo", "photos") + " sur " + nf.format(photos.length)
      : nb(photos.length, "photo", "photos");
    $("vide").hidden = resultats.length > 0;
    rendreFiltres();
    ecrireEtat();
    if (albumsPrets) rendreAlbums();
    if (reperePret) suivreAnnee();
  }

  function effacer() {
    var tri = etat.tri;
    etat = etatVide();
    etat.tri = tri;
    $("q").value = "";
    miseAJour();
  }

  // ---------------------------------------------------------------- la fiche

  var fiche = $("fiche");
  var courante = -1;
  var declencheur = null;

  function ligne(dl, titre, contenu) {
    if (contenu == null || contenu === "" || (Array.isArray(contenu) && !contenu.length)) return;
    dl.appendChild(el("dt", { texte: titre }));
    dl.appendChild(typeof contenu === "string" ? el("dd", { texte: contenu }) : el("dd", null, [].concat(contenu)));
  }

  function boutonFiltre(libelle, action) {
    var b = el("button", { type: "button", classe: "lien-filtre", texte: libelle, title: "Voir toutes les photos : " + libelle });
    b.addEventListener("click", function () {
      // Une étape de plus dans l'historique : Retour rouvre cette photo, dans la liste d'où l'on vient
      S.avancer(location.pathname + location.search);
      action(); suivreEtat();
      courante = -1; declencheur = null;
      fermerFiche(); miseAJour();
      $("compte").focus({ preventScroll: true });
      $("photos-titre").scrollIntoView({ block: "start" });
    });
    return b;
  }

  function remplirFiche() {
    var p = resultats[courante];
    if (!p) return;
    var date = p.date || {};

    var fig = $("fiche-image");
    fig.textContent = "";
    var web = image(p, "web") || image(p, "miniature");
    fig.appendChild(web
      ? el("img", { src: web, alt: "Photo " + (p.numero || "") + (p._personnes.length ? " avec " + p._personnes.join(", ") : "") })
      : el("div", { classe: "tirage tirage--absent" }, [el("span", { texte: "Image non disponible" })]));

    var titre = $("fiche-titre");
    titre.textContent = date.libelle || "Date inconnue";
    if (date.approximative && date.precision !== "inconnue") titre.appendChild(el("span", { classe: "approx", texte: "Date approximative" }));
    $("fiche-lieu").textContent = texteLieu(p, false);
    var ancienCoeur = $("fiche-tete").querySelector(".bouton-favori"), coeur = window.FAVORIS && window.FAVORIS.bouton("photo", p.id, titre.textContent);
    if (ancienCoeur) ancienCoeur.remove();
    if (coeur) $("fiche-tete").appendChild(coeur);

    var dl = $("fiche-details"), rapides = $("fiche-rapide");
    dl.textContent = "";
    tuilesFiche(p, rapides, dl);

    var personnes = p._personnes.map(function (n) {
      if (I && I.fiche(n)) return S.personne(n, true, "lien-filtre");   // sa fiche, qui donne aussi toutes ses photos
      return boutonFiltre(nomComplet(n), function () { etat = etatVide(); etat.personnes = [n]; });
    });
    var blocPersonnes = [];
    if (personnes.length) blocPersonnes.push(el("div", { classe: "personnes" }, personnes));
    if (p.inconnus) blocPersonnes.push(el("span", { classe: "inconnus", texte: (personnes.length ? "et " : "") + nb(p.inconnus, "personne à identifier", "personnes à identifier") }));
    ligne(dl, "Sur la photo", blocPersonnes);
    ligne(dl, "Autres personnes mentionnées", p.autres_mentions);
    if (p.evenement) ligne(dl, "Événement", boutonFiltre(p.evenement, function () { etat = etatVide(); etat.evenement = p.evenement; }));
    if (p.chapitre) ligne(dl, "Dans le livre", boutonFiltre(p.chapitre, function () { etat = etatVide(); etat.chapitre = p.chapitre; }));
    if (p.notes) ligne(dl, "Notes et mentions au dos", el("span", { classe: "au-dos", texte: p.notes }));
    if (p.legende && p.legende !== p.notes) ligne(dl, "Légende", p.legende);
    ligne(dl, "Mots-clés", (p.mots_cles || []).join(", "));
    ligne(dl, "Provenance", p.provenance);
    if (p.lieu && p.lieu.lat != null && p.lieu.lon != null) {
      ligne(dl, "Carte", el("a", {
        href: "https://www.openstreetmap.org/?mlat=" + p.lieu.lat + "&mlon=" + p.lieu.lon + "#map=13/" + p.lieu.lat + "/" + p.lieu.lon,
        target: "_blank", rel: "noopener", texte: "Voir le lieu sur une carte"
      }));
    }
    var tech = p.titre && p.numero && p.titre.indexOf(p.numero) === 0 ? p.titre
      : [p.numero, p.titre ? "« " + p.titre + " »" : ""].filter(Boolean).join(" ");
    if (date.enregistree) tech += (tech ? ". " : "") + "Date enregistrée dans Photos : " + date.enregistree + ", sans doute celle de la numérisation";
    ligne(dl, "Référence", el("span", { classe: "technique", texte: tech }));
    var corriger;
    if (window.CorrectionPhoto) {
      // fenêtre par-dessus la fiche : on ne perd pas le fil des photos
      corriger = el("button", { type: "button", classe: "bouton bouton--discret bouton-corriger", texte: "Proposer une correction" });
      corriger.addEventListener("click", function () { window.CorrectionPhoto.ouvrir(p, photos); });
    } else {
      corriger = el("a", { href: racine + "participer/index.html?photo=" + encodeURIComponent(p.numero || p.id), texte: "Proposer une correction" });
    }
    ligne(dl, "Vous reconnaissez quelqu'un ? Une date est fausse ?", corriger);
    if (window.CorrectionPhoto && window.CorrectionPhoto.propositions) window.CorrectionPhoto.propositions(p, dl);

    $("fiche-position").textContent = "Photo " + nf.format(courante + 1) + " sur " + nf.format(resultats.length);
    $("precedente").disabled = courante <= 0;
    $("suivante").disabled = courante >= resultats.length - 1;
    // précharger la suivante
    var s = resultats[courante + 1];
    if (s && image(s, "web")) { var im = new Image(); im.src = image(s, "web"); }
  }

  // Retour referme la fiche ; Suivant, ou Retour depuis les photos d'un nom touché sur la fiche, la rouvre
  var etapeFiche = S.fenetre("photo", { ouverte: function () { return fiche.open; }, fermer: fermerFiche, bouton: $("fermer"), rouvrir: ouvrirDepuisAdresse });
  function noterFiche(directe) {
    var p = resultats[courante];
    etapeFiche.ouvrir(location.pathname + location.search + "#" + encodeURIComponent(p.numero || p.id), directe);
  }

  function ouvrirFiche(index, source, directe) {
    if (index < 0 || index >= resultats.length) return;
    courante = index;
    declencheur = source || null;
    noterFiche(directe);
    remplirFiche();
    if (!fiche.open) fiche.showModal();
    fiche.querySelector(".fiche__corps").scrollTop = 0;
  }

  function naviguer(pas) {
    var i = courante + pas;
    if (i < 0 || i >= resultats.length) { if (defilement) diaporama(false); return; }
    if (defilement) relancer();
    courante = i;
    noterFiche();
    remplirFiche();
    fiche.querySelector(".fiche__corps").scrollTop = 0;
  }

  // Diaporama : les photos de la liste en cours (album, recherche…) défilent, en grand, sans la fiche.
  // Rien d'automatique : il commence et s'arrête à la demande, et s'arrête à la fin ou à la fermeture.
  var PAUSE = 6000, defilement = null;
  function relancer() { clearTimeout(defilement); defilement = setTimeout(function () {
    if (window.ZOOM_PHOTO && window.ZOOM_PHOTO.ouvert()) relancer(); else naviguer(1);   // on ne change pas la photo qu'on regarde de près
  }, PAUSE); }
  function diaporama(oui) {
    clearTimeout(defilement);
    defilement = null;
    fiche.classList.toggle("fiche--diaporama", oui);
    $("diaporama").setAttribute("aria-pressed", String(oui));
    $("diaporama").textContent = oui ? "Arrêter" : "Diaporama";
    if (oui) relancer();
  }
  $("diaporama").addEventListener("click", function () { diaporama(!defilement); });

  function fermerFiche() { if (fiche.open) fiche.close(); }

  // après une correction enregistrée, la fiche ouverte montre aussitôt la nouvelle proposition
  if (window.CorrectionPhoto && window.CorrectionPhoto.surEnvoi) {
    window.CorrectionPhoto.surEnvoi(function (p) { if (fiche.open && resultats[courante] === p) remplirFiche(); });
  }

  fiche.addEventListener("close", function () {
    diaporama(false);
    etapeFiche.fermee();
    if (courante >= affichees) { while (affichees <= courante && affichees < resultats.length) afficherSuite(); }
    var cible = $("grille").querySelector('[data-index="' + courante + '"]') || declencheur;
    if (cible) cible.focus();
  });

  fiche.addEventListener("click", function (e) { if (e.target === fiche) fermerFiche(); });
  fiche.addEventListener("keydown", function (e) {
    if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    if (e.key === "ArrowLeft") { e.preventDefault(); naviguer(-1); }
    if (e.key === "ArrowRight") { e.preventDefault(); naviguer(1); }
  });
  $("precedente").addEventListener("click", function () { naviguer(-1); });
  $("suivante").addEventListener("click", function () { naviguer(1); });
  $("fermer").addEventListener("click", fermerFiche);

  // balayage sur téléphone
  var x0 = null, y0 = null;
  $("fiche-image").addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  $("fiche-image").addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) naviguer(dx < 0 ? 1 : -1);
    x0 = null;
  });

  // ---------------------------------------------------------------- événements

  $("grille").addEventListener("click", function (e) {
    var a = e.target.closest(".vignette");
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    ouvrirFiche(parseInt(a.getAttribute("data-index"), 10), a);
  });

  if (I) I.suggestions($("q"), photos.flatMap(function (p) { return p._personnes; }));
  var minuterie;
  $("q").addEventListener("input", function () {
    clearTimeout(minuterie);
    minuterie = setTimeout(function () { etat.q = $("q").value.trim(); miseAJour(); }, 180);
  });

  $("f-personne").addEventListener("change", function () {
    var v = this.value;
    if (v && etat.personnes.indexOf(v) === -1) etat.personnes.push(v);
    miseAJour();
  });
  $("f-lieu").addEventListener("change", function () { etat.lieu = this.value; miseAJour(); });
  $("f-evenement").addEventListener("change", function () { etat.evenement = this.value; miseAJour(); });
  $("f-chapitre").addEventListener("change", function () { etat.chapitre = this.value; miseAJour(); });
  $("f-identifier").addEventListener("change", function () { etat.identifier = this.checked; miseAJour(); });
  $("f-sans-date").addEventListener("change", function () { etat.sansDate = this.checked; miseAJour(); });
  $("f-sans-lieu").addEventListener("change", function () { etat.sansLieu = this.checked; miseAJour(); });
  $("tri").addEventListener("change", function () { etat.tri = this.value; miseAJour(); });
  $("plus").addEventListener("click", afficherSuite);
  document.querySelector('[data-action="effacer"]').addEventListener("click", effacer);

  $("bascule-filtres").addEventListener("click", function () {
    var ouvert = this.getAttribute("aria-expanded") === "true";
    this.setAttribute("aria-expanded", String(!ouvert));
    $("filtres").classList.toggle("ouverts", !ouvert);
  });

  // ---------------------------------------------------------------- albums

  // Quatre façons de ranger : par personne, par lieu, par année, et les photos à préciser.
  // Chaque album applique un filtre de la photothèque ; il reste marqué tant que ce filtre est le seul actif.
  // Cinquième onglet, « Recherche détaillée » : la recherche, la frise et tous les filtres n'apparaissent que là.
  var ONGLETS = ["personne", "lieu", "annee", "preciser", "recherche"];
  var triAlbums = "personne";
  try { triAlbums = sessionStorage.getItem("memoires-tri-albums") || "personne"; } catch (e) { /* par défaut */ }
  if (ONGLETS.indexOf(triAlbums) < 0) triAlbums = "personne";
  var albumsEtendus = false;
  var etatRecherche = null;   // la recherche détaillée en cours, retrouvée quand on revient sur son onglet

  // Quel onglet montre ce filtre ? null s'il n'y a aucun filtre ; « recherche » s'il ne correspond à aucun album.
  function typeEtat(e) {
    var parts = [];
    if (e.q) parts.push("recherche");
    if (e.evenement || e.chapitre) parts.push("recherche");
    if (e.personnes.length) parts.push(e.personnes.length === 1 ? "personne" : "recherche");
    if (e.lieu) parts.push(e.lieu.indexOf("pays:") === 0 ? "lieu" : "recherche");
    if (e.dec) parts.push(e.dec === "sans" ? "recherche" : "annee");
    var aPreciser = (e.identifier ? 1 : 0) + (e.sansDate ? 1 : 0) + (e.sansLieu ? 1 : 0) + (e.aConfirmer ? 1 : 0);
    if (aPreciser) parts.push(aPreciser === 1 ? "preciser" : "recherche");
    if (!parts.length) return null;
    return parts.length === 1 ? parts[0] : "recherche";
  }
  function changerOnglet(onglet) {
    triAlbums = onglet;
    try { sessionStorage.setItem("memoires-tri-albums", onglet); } catch (e) { /* sans mémoire */ }
  }
  // Filtre posé hors des onglets (lien d'une fiche) : on passe à l'onglet qui le montre,
  // sauf si l'on est déjà dans la recherche détaillée, où tous les critères sont visibles.
  function suivreEtat() {
    if (triAlbums === "recherche") return;
    var t = typeEtat(etat);
    if (t) changerOnglet(t);
  }
  function viderEtat() {
    var tri = etat.tri;
    etat = etatVide();
    etat.tri = tri;
    $("q").value = "";
  }
  var ecranLarge = window.matchMedia ? window.matchMedia("(min-width: 75rem)") : { matches: true };

  function aLieu(p) { return !!(p.lieu && [p.lieu.pays, p.lieu.ville, p.lieu.precis].some(function (v) { return String(v || "").trim(); })); }
  function couverture(liste, note) {
    var avecImage = liste.filter(function (p) { return p.images && p.images.miniature; });
    if (!avecImage.length) return null;
    return avecImage.slice().sort(function (a, b) { return note(b) - note(a) || a._ordre - b._ordre; })[0];
  }
  function noteDefaut(p) { return (p.favori ? 4 : 0) + (p.date && p.date.annee ? 2 : 0) + (p._personnes.length ? 1 : 0); }
  function etatSeul(modif) { var e = etatVide(); modif(e); return e; }
  function memeFiltre(a, b) {
    return a.q === b.q && a.personnes.join("|") === b.personnes.join("|") && a.lieu === b.lieu && a.evenement === b.evenement
      && a.chapitre === b.chapitre && a.dec === b.dec && a.identifier === b.identifier && a.sansDate === b.sansDate && a.sansLieu === b.sansLieu && a.aConfirmer === b.aConfirmer;
  }

  function albumsDuTri() {
    var albums = [];
    if (triAlbums === "personne") {
      var parNom = {};
      photos.forEach(function (p) { p._personnes.forEach(function (n) { (parNom[n] = parNom[n] || []).push(p); }); });
      Object.keys(parNom).sort(function (a, b) { return parNom[b].length - parNom[a].length || triAlpha(a, b); }).forEach(function (n) {
        var liste = parNom[n];
        albums.push({
          titre: nomComplet(n), detail: nb(liste.length, "photo", "photos"), long: "",
          photo: couverture(liste, function (p) { return noteDefaut(p) + (p._personnes.length === 1 ? 6 : p._personnes.length === 2 ? 3 : 0); }),
          etat: etatSeul(function (e) { e.personnes = [n]; })
        });
      });
    } else if (triAlbums === "lieu") {
      var parPays = {};
      photos.forEach(function (p) { if (paysDe(p)) (parPays[paysDe(p)] = parPays[paysDe(p)] || []).push(p); });
      Object.keys(parPays).sort(function (a, b) { return parPays[b].length - parPays[a].length || triAlpha(a, b); }).forEach(function (py) {
        var liste = parPays[py], villes = {};
        liste.forEach(function (p) { if (p.lieu.ville) villes[p.lieu.ville] = (villes[p.lieu.ville] || 0) + 1; });
        var principales = Object.keys(villes).sort(function (a, b) { return villes[b] - villes[a]; }).slice(0, 3)
          .map(function (v) { return v.replace(/\s*\(auj\..*\)$/, ""); });
        albums.push({
          titre: py, detail: nb(liste.length, "photo", "photos"), question: principales.length ? "dont " + principales.join(", ") : "",
          photo: couverture(liste, noteDefaut), etat: etatSeul(function (e) { e.lieu = "pays:" + py; })
        });
      });
    } else if (triAlbums === "annee") {
      var parDec = {};
      photos.forEach(function (p) { if (p._dec !== "sans") (parDec[p._dec] = parDec[p._dec] || []).push(p); });
      Object.keys(parDec).sort().forEach(function (d) {
        albums.push({
          titre: "Années " + d, detail: nb(parDec[d].length, "photo", "photos"),
          photo: couverture(parDec[d], noteDefaut), etat: etatSeul(function (e) { e.dec = d; })
        });
      });
    } else {
      [["Visages à reconnaître", photos.filter(function (p) { return p.a_identifier; }), "Qui est sur la photo ?", function (e) { e.identifier = true; }],
       ["Date à retrouver", photos.filter(function (p) { return !(p.date && p.date.annee); }), "Quand a-t-elle été prise ?", function (e) { e.sansDate = true; }],
       ["Lieu à retrouver", photos.filter(function (p) { return !aLieu(p); }), "Où a-t-elle été prise ?", function (e) { e.sansLieu = true; }]].forEach(function (a) {
        if (a[1].length) albums.push({ titre: a[0], detail: nb(a[1].length, "photo", "photos"), question: a[2], photo: couverture(a[1], noteDefaut), etat: etatSeul(a[3]) });
      });
      // Toujours là, même vide : on sait ainsi où regarder quand la famille propose quelque chose
      if (saisieDirecte) {
        var proposees = photos.filter(function (p) { return p._aConfirmer && p._aConfirmer.length; });
        albums.push({ titre: "À confirmer", detail: proposees.length ? nb(proposees.length, "photo", "photos") : "Rien pour l'instant", question: "Est-ce bien ça ?",
          photo: couverture(proposees, noteDefaut), vide: !proposees.length, etat: etatSeul(function (e) { e.aConfirmer = true; }) });
      }
    }
    return albums;
  }

  function rendreAlbums() {
    var section = $("albums");
    if (!section) return;
    Array.prototype.forEach.call(section.querySelectorAll("[data-tri-albums]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-tri-albums") === triAlbums));
    });
    var recherche = triAlbums === "recherche";
    var page = section.closest("main");
    if (page) page.classList.toggle("phototheque--recherche", recherche);
    $("outils").hidden = !recherche;
    $("albums-liste").hidden = recherche;
    var filtreActif = typeEtat(etat) !== null;
    if (recherche) {
      $("albums-intro").hidden = true;
      $("albums-suite").hidden = true;
      $("photos-titre").textContent = "Toutes les photos";
      $("photos-tout").hidden = true;
      section.hidden = !photos.length;
      return;
    }
    var albums = albumsDuTri();
    // Titre de la liste : l'album choisi, ou toutes les photos
    var choisi = albums.filter(function (a) { return memeFiltre(etat, a.etat); })[0];
    $("photos-titre").textContent = choisi ? choisi.titre : filtreActif ? "Photos choisies" : "Toutes les photos";
    $("photos-tout").hidden = !filtreActif;
    var normal = 14;
    var limite = triAlbums === "personne" && !albumsEtendus ? normal : albums.length;
    var intro = $("albums-intro");
    if (triAlbums === "preciser") {
      var aCompleter = photos.filter(function (p) { return p.a_identifier || !(p.date && p.date.annee) || !aLieu(p); }).length;
      intro.textContent = nb(aCompleter, "photo a", "photos ont") + " encore quelque chose à compléter. Ouvrez un album, " + (saisieDirecte
        ? "puis répondez sous la photo. « Certain » : seuls vous et Samuel voyez la réponse. « Pas certain » : la famille peut donner son avis."
        : "choisissez une photo, puis « Proposer une correction ».");
      intro.hidden = false;
    } else {
      intro.hidden = true;
    }
    var liste = $("albums-liste");
    liste.textContent = "";
    liste.classList.toggle("albums__liste--tout", albumsEtendus || triAlbums === "preciser");
    albums.slice(0, limite).forEach(function (a) {
      var actif = memeFiltre(etat, a.etat);
      var bouton = el("button", { type: "button", classe: "album", "aria-pressed": String(actif), title: a.long || null }, [
        a.photo ? el("img", { src: image(a.photo, "miniature"), alt: "", loading: "lazy", decoding: "async" }) : el("span", { classe: "album__sans-image" }),
        el("strong", { texte: a.titre }),
        el("small", null, [a.detail, a.question ? el("b", { texte: a.question }) : null])
      ]);
      if (a.vide && !actif) bouton.disabled = true;
      bouton.addEventListener("click", function () {
        var tri = etat.tri;
        etat = actif ? etatVide() : JSON.parse(JSON.stringify(a.etat));
        etat.tri = tri;
        $("q").value = "";
        etatRecherche = null;
        miseAJour();
        if (!actif) {
          $("photos-titre").scrollIntoView({ block: "start", behavior: "smooth" });
          $("photos-titre").focus({ preventScroll: true });
        }
      });
      liste.appendChild(el("li", null, [bouton]));
    });
    var suite = $("albums-suite");
    if (triAlbums === "personne" && albums.length > normal) {
      $("albums-plus").textContent = albumsEtendus ? "Montrer moins de personnes" : "Voir les " + nf.format(albums.length - normal) + " autres personnes";
      suite.hidden = false;
    } else {
      suite.hidden = true;
    }
    section.hidden = !photos.length;
  }

  if ($("albums")) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-tri-albums]"), function (b) {
      b.addEventListener("click", function () {
        var onglet = b.getAttribute("data-tri-albums");
        if (onglet === triAlbums) return;
        var t = typeEtat(etat);
        if (onglet === "recherche") {
          // on reprend la recherche détaillée laissée en cours (sinon, l'album choisi devient le premier critère)
          if (!t && etatRecherche) { etat = etatRecherche; $("q").value = etat.q; }
        } else if (t && t !== onglet) {
          // un filtre que cet onglet ne sait pas montrer : on le met de côté et on repart de toutes les photos
          if (triAlbums === "recherche") etatRecherche = JSON.parse(JSON.stringify(etat));
          viderEtat();
        }
        albumsEtendus = false;
        changerOnglet(onglet);
        miseAJour();
      });
    });
    $("photos-tout").addEventListener("click", function () {
      viderEtat();
      etatRecherche = null;
      miseAJour();
      $("photos-titre").focus({ preventScroll: true });
    });
    // Arrivée avec un filtre dans l'adresse (lien d'une autre page) : l'onglet qui le montre
    var typeDepart = typeEtat(etat);
    if (typeDepart) changerOnglet(typeDepart);
    $("albums-plus").addEventListener("click", function () { albumsEtendus = !albumsEtendus; rendreAlbums(); });
    if (ecranLarge.addEventListener) ecranLarge.addEventListener("change", rendreAlbums);
    albumsPrets = true;
    rendreAlbums();
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entrees) {
      if (entrees[0].isIntersecting && affichees < resultats.length) afficherSuite();
    }, { rootMargin: "600px" }).observe($("suite"));
  }

  // ---------------------------------------------------------------- démarrage

  (function presenter() {
    var total = photos.length;
    var datees = photos.filter(function (p) { return p.date && p.date.annee; }).length;
    var nommees = photos.filter(function (p) { return p.personnes && p.personnes.length; }).length;
    $("resume").textContent = donnees.mode === "demo"
      ? "Un aperçu de la photothèque avec " + nb(total, "photo d'exemple", "photos d'exemple") + ". Cherchez par personne, par lieu, par année ou par chapitre du livre, puis ouvrez une photo pour lire sa fiche."
      : nb(total, "photographie numérisée", "photographies numérisées") + ", dont " + nf.format(datees) + " datées et " + nf.format(nommees) + " où au moins une personne est reconnue.";
    var avis = $("avis");
    if (donnees.mode === "demo") {
      avis.textContent = "Les photos et les personnes de cet aperçu sont fictives. Les photographies de la famille seront réservées à la famille.";
      avis.hidden = false;
    } else if (window.SITE && window.SITE.espaceFamille) {
      // Dans l'espace famille, l'avertissement « réservé à la famille » est en bas de l'accueil seulement
      avis.hidden = true;
    } else {
      avis.textContent = "Vous consultez la photothèque complète, chargée depuis le dossier « prive » de cet ordinateur. Ces données ne sont pas publiées.";
      avis.hidden = false;
    }
    $("compte").setAttribute("tabindex", "-1");
  })();

  // Propositions de la famille : lues une fois, sans retarder la page
  if (saisieDirecte) window.CorrectionPhoto.toutes().then(function (liste) {
    photos.forEach(function (p) { p._aConfirmer = window.CorrectionPhoto.aConfirmer(liste, p, false); });
    if (etat.aConfirmer) miseAJour(); else rendreAlbums();
  }, function () { /* base absente : l'album reste vide */ });

  // Position et filtres retrouvés (Retour, ou retour par le menu) ; les filtres, eux, sont dans l'adresse
  var garde = S.repere();
  if (garde && garde.page) {
    albumsEtendus = garde.page.etendus;
    etatRecherche = garde.page.recherche;
    if (!typeEtat(etat) && garde.page.onglet) changerOnglet(garde.page.onglet);
  }
  miseAJour();
  if (garde && garde.page) while (affichees < garde.page.affichees && affichees < resultats.length) afficherSuite();
  S.suivrePage({
    cartes: "#grille > li",
    lire: function () { return { affichees: affichees, onglet: triAlbums, etendus: albumsEtendus, recherche: etatRecherche }; },
    // Retour vers une étape dont les filtres diffèrent : la liste d'alors est refaite, à la même place
    revenir: function (g) {
      var avant = lireEtat();
      if (memeFiltre(avant, etat) && avant.tri === etat.tri) return false;
      etat = avant;
      courante = -1; declencheur = null;
      if (g && g.page) { albumsEtendus = g.page.etendus; etatRecherche = g.page.recherche; if (ONGLETS.indexOf(g.page.onglet) >= 0) changerOnglet(g.page.onglet); }
      else suivreEtat();
      miseAJour();
      if (g && g.page) while (affichees < g.page.affichees && affichees < resultats.length) afficherSuite();
      return true;
    }
  });

  // ---------------------------------------------------------------- l'année en haut à gauche

  // Elle suit la première rangée visible. La toucher ouvre les décennies présentes dans la liste.
  var bandeau = document.querySelector(".bandeau");
  var repereAnnee = el("div", { classe: "repere-annee", hidden: "" });
  var boutonAnnee = el("button", { type: "button", classe: "repere-annee__bouton", "aria-expanded": "false", "aria-controls": "choix-periode" });
  var choixPeriode = el("div", { classe: "repere-annee__choix", id: "choix-periode", role: "group", "aria-label": "Aller à une décennie", hidden: "" });
  repereAnnee.appendChild(boutonAnnee);
  repereAnnee.appendChild(choixPeriode);
  document.body.appendChild(repereAnnee);
  var etapePeriode = S.fenetre("periode", { ouverte: function () { return !choixPeriode.hidden; }, fermer: fermerPeriodes });

  function bas() { return bandeau ? Math.max(0, bandeau.getBoundingClientRect().bottom) : 0; }
  function photoEnHaut() {
    var cartes = $("grille").children, ligne = bas() + 64, a = 0, b = cartes.length - 1;
    if (!cartes.length || cartes[0].getBoundingClientRect().top > ligne + 16 || cartes[b].getBoundingClientRect().bottom < ligne) return null;
    while (a < b) {   // les rangées se suivent : quelques mesures suffisent, même avec toutes les photos affichées
      var m = (a + b) >> 1;
      if (cartes[m].getBoundingClientRect().bottom > ligne) b = m; else a = m + 1;
    }
    var v = cartes[a].querySelector(".vignette") || (cartes[a + 1] && cartes[a + 1].querySelector(".vignette"));
    return v ? resultats[Number(v.getAttribute("data-index"))] : null;
  }
  function suivreAnnee() {
    var p = etat.tri === "chrono" && resultats.length ? photoEnHaut() : null;
    if (!p) { if (!choixPeriode.hidden) fermerPeriodes(); repereAnnee.hidden = true; return; }
    var texte = p.date && p.date.annee ? String(p.date.annee) : "Sans date";
    repereAnnee.hidden = false;
    repereAnnee.style.setProperty("--sous-bandeau", bas() + "px");
    boutonAnnee.disabled = periodes.length < 2;
    if (boutonAnnee.textContent !== texte) {
      boutonAnnee.textContent = texte;
      boutonAnnee.setAttribute("aria-label", texte + (periodes.length > 1 ? ", aller à une autre décennie" : ""));
    }
    boutonAnnee.setAttribute("data-periode", periode(p));
  }
  function ouvrirPeriodes() {
    choixPeriode.textContent = "";
    periodes.forEach(function (g) {
      var ici = g.nom === boutonAnnee.getAttribute("data-periode");
      var b = el("button", { type: "button" }, [el("span", { texte: g.nom }), el("span", { texte: nf.format(g.nombre), "aria-label": nb(g.nombre, "photo", "photos") })]);
      if (ici) b.setAttribute("aria-current", "true");
      b.addEventListener("click", function () { fermerPeriodes(); allerA(g); });
      choixPeriode.appendChild(b);
    });
    etapePeriode.ouvrir(null);
    choixPeriode.hidden = false;
    boutonAnnee.setAttribute("aria-expanded", "true");
  }
  function fermerPeriodes() {
    if (choixPeriode.hidden) return;
    choixPeriode.hidden = true;
    boutonAnnee.setAttribute("aria-expanded", "false");
    etapePeriode.fermee();
  }
  function allerA(g) {
    while (affichees <= g.debut) afficherSuite();
    var carte = $("grille").querySelector('[data-index="' + g.debut + '"]').parentNode, titre = carte.previousElementSibling;
    var cible = titre && titre.classList.contains("grille__periode") ? titre : carte;
    window.scrollTo(0, window.scrollY + cible.getBoundingClientRect().top - bas() - 72);   // d'un coup, sans charger les photos sautées
    boutonAnnee.focus({ preventScroll: true });
    suivreAnnee();
  }
  boutonAnnee.addEventListener("click", function () { if (choixPeriode.hidden) ouvrirPeriodes(); else fermerPeriodes(); });
  document.addEventListener("click", function (e) { if (!repereAnnee.contains(e.target)) fermerPeriodes(); });
  repereAnnee.addEventListener("keydown", function (e) { if (e.key === "Escape") { fermerPeriodes(); boutonAnnee.focus(); } });
  var mesurePrevue = false;
  function prevoirMesure() {
    if (mesurePrevue) return;
    mesurePrevue = true;
    requestAnimationFrame(function () { mesurePrevue = false; suivreAnnee(); });
  }
  window.addEventListener("scroll", prevoirMesure, { passive: true });
  window.addEventListener("resize", prevoirMesure);
  reperePret = true;
  suivreAnnee();

  // Lien direct vers une photo : …/phototheque/#P0001
  function ouvrirDepuisAdresse() {
    if (location.hash.length < 2) return;
    var cible = decodeURIComponent(location.hash.slice(1));
    var i = resultats.findIndex(function (p) { return p.numero === cible || p.id === cible; });
    if (i === -1 && etat !== null) {
      etat = etatVide();
      miseAJour();
      i = resultats.findIndex(function (p) { return p.numero === cible || p.id === cible; });
    }
    if (i >= 0) ouvrirFiche(i, null, true);
  }
  ouvrirDepuisAdresse();
  });
})();
