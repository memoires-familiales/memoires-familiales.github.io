/* Au fil des souvenirs : un fil sans fin, tiré au hasard dans tout l'espace famille.
   Photos, films, recettes, extraits de la voix de Mamili, passages du livre et archives
   se suivent en alternant les genres ; de nouvelles cartes arrivent quand on approche du bas.
   Une photo utile à compléter passe parfois devant (UTILES), avec un bouton pour donner sur place
   l'information qui manque (contribution express, correction-photo.js).
   L'ordre dépend d'une graine gardée pour l'onglet : au retour d'une fiche (bouton Précédent),
   le même fil est reconstruit et la page revient où on l'avait laissée. */
(function () {
  "use strict";

  var S = window.SITE, el = S.el;
  var zone = document.getElementById("fil");
  if (!zone) return;
  var V = window.CorrectionsValidees;

  var PAR_LOT = 6;
  var CLE = "memoires-au-fil";
  var CLE_VIDEOS = "memoires-videos-auto";
  // Photos à compléter : quand c'est le tour d'une photo, une chance sur sept environ d'en choisir une à qui il
  // manque une information, et jamais plus d'une sur huit cartes (décision du cahier P15.1, réglable ici).
  var UTILES = { chance: 0.15, ecart: 8 };
  var GENRES = [
    { id: "photos", titre: "Photos", libelle: "Photo", icone: "phototheque", poids: 4 },
    { id: "films", titre: "Films", libelle: "Film", icone: "films", poids: 1 },
    { id: "recettes", titre: "Recettes", libelle: "Recette", icone: "recettes", poids: 2 },
    { id: "voix", titre: "La voix de Mamili", libelle: "La voix de Mamili", icone: "voix", poids: 2 },
    { id: "livre", titre: "Le livre", libelle: "Le livre", icone: "livre", poids: 2 },
    { id: "archives", titre: "Archives", libelle: "Archives", icone: "archives", poids: 1 }
  ];
  var PAR_ID = {};
  GENRES.forEach(function (g) { PAR_ID[g.id] = g; });

  (V ? Promise.all([V.pret(window.PHOTOTHEQUE, "photo"), V.pret(window.FILMS, "film")]) : Promise.resolve()).then(demarrer);

  function demarrer() {
  var photos = window.PHOTOTHEQUE || { photos: [] };
  var I = photos.mode === "demo" ? null : window.IDENTITES;
  S.avis(photos.photos.length ? photos : window.VOIX, "Exemples fictifs : les vraies photos, recettes et enregistrements sont dans l'espace famille.");

  /* ---------- Hasard reproductible ---------- */

  function generateur(graine) {
    var a = graine >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Mélange pondéré : un élément de poids 3 a trois fois plus de chances de passer devant
  function melanger(liste, hasard, poids) {
    return liste.map(function (x) {
      return { x: x, cle: Math.pow(hasard(), 1 / Math.max(0.05, poids ? poids(x) : 1)) };
    }).sort(function (a, b) { return b.cle - a.cle; }).map(function (o) { return o.x; });
  }

  /* ---------- Outils d'affichage ---------- */

  function couper(texte, n) {
    texte = String(texte || "").replace(/\s+/g, " ").trim();
    if (texte.length <= n) return texte;
    var t = texte.slice(0, n);
    var fin = Math.max(t.lastIndexOf(". "), t.lastIndexOf(" ; "), t.lastIndexOf(", "));
    t = fin > n * 0.6 ? t.slice(0, fin) : t.slice(0, t.lastIndexOf(" "));
    return t.replace(/[\s,;:.]+$/, "") + "…";
  }
  function lieuTexte(l) {
    if (!l) return "";
    return typeof l === "string" ? l : [l.precis, l.ville, l.pays].filter(Boolean).join(", ");
  }
  function personnes(noms, inconnus) {
    noms = noms || [];
    inconnus = inconnus || 0;
    if (!noms.length && !inconnus) return null;
    if (!noms.length) return el("p", { classe: "fil-carte__personnes", texte: S.pluriel(inconnus, "personne à identifier", "personnes à identifier") });
    var montres = noms.slice(0, 4);
    var autres = noms.length - montres.length + inconnus;
    var morceaux = ["Avec "];
    montres.forEach(function (n, i) {
      if (i) morceaux.push(i === montres.length - 1 && !autres ? " et " : ", ");
      morceaux.push(el("a", { href: S.lienPhotos({ p: n }), title: "Voir les photos de " + S.nomComplet(n), texte: S.nomComplet(n) }));
    });
    if (autres) morceaux.push(" et " + S.pluriel(autres, "autre personne", "autres personnes"));
    return el("p", { classe: "fil-carte__personnes" }, morceaux);
  }
  function infos(morceaux) {
    morceaux = morceaux.filter(Boolean);
    return morceaux.length ? el("p", { classe: "fil-carte__infos", texte: morceaux.join(" · ") }) : null;
  }
  function lien(href, texte) {
    return el("a", { href: href, texte: texte });
  }
  function liens(liste) {
    liste = liste.filter(Boolean);
    return liste.length ? el("p", { classe: "fil-carte__liens" }, liste) : null;
  }
  function image(src, alt, href) {
    if (!src) return null;
    var img = el("img", { src: src, alt: alt || "", loading: "lazy", decoding: "async" });
    var cadre = href ? el("a", { classe: "fil-carte__visuel", href: href, tabindex: "-1", "aria-hidden": alt ? null : "true" }, [img])
      : el("div", { classe: "fil-carte__visuel" }, [img]);
    // Une image absente (fichier pas encore transféré) ne laisse pas de cadre vide
    img.addEventListener("error", function () { cadre.remove(); });
    return cadre;
  }
  // Une carte : l'image d'abord, puis le genre, le titre et le cœur « Favoris », toujours en haut à droite
  // o : { visuel, suite, titre (texte ou nœud), favori: [type, id, nom], corps: [nœuds] }
  function carte(genre, o) {
    var g = PAR_ID[genre];
    var titre = o.titre ? el("h2", { classe: "fil-carte__titre" }, [o.titre]) : el("span");
    return el("article", { classe: "fil-carte fil-carte--" + genre }, [
      o.visuel,
      el("div", { classe: "fil-carte__corps" }, [
        el("div", { classe: "tete-info" }, [
          el("div", null, [
            el("p", { classe: "fil-carte__genre" }, [S.icone ? S.icone(g.icone) : null, o.suite ? g.libelle + " · " + o.suite : g.libelle]),
            titre
          ]),
          o.favori && window.FAVORIS ? window.FAVORIS.bouton(o.favori[0], o.favori[1], o.favori[2]) : null
        ])
      ].concat(o.corps))
    ]);
  }

  /* ---------- Les sources ---------- */

  var chapitres = {}; // numéro → { numero, titre, annees, page, partie, photos }
  var livre = window.LIVRE || {};
  (livre.liminaires || []).forEach(function (l) {
    if (/prologue/i.test(l.titre)) chapitres[0] = { numero: 0, titre: l.titre, page: l.page, photos: [] };
  });
  (livre.parties || []).forEach(function (p) {
    (p.chapitres || []).forEach(function (c) {
      chapitres[c.numero] = { numero: c.numero, titre: c.titre, annees: c.annees, page: c.page, partie: p, photos: c.photos || [] };
    });
  });
  function nomChapitre(c) {
    return c.numero === 0 ? c.titre : "Chapitre " + c.numero + ". " + c.titre;
  }
  function numeroChapitre(ch) {
    if (ch == null) return null;
    if (typeof ch === "object") return ch.numero;
    var m = /chapitre\s+(\d+)/i.exec(String(ch));
    return m ? +m[1] : (/prologue/i.test(ch) ? 0 : null);
  }

  var parNumero = {};
  var photosParChapitre = {};
  var voixParChapitre = {};
  var listePhotos = (photos.photos || []).filter(function (p) {
    if (p.numero) parNumero[p.numero] = p;
    var n = numeroChapitre(p.chapitre);
    if (n != null) (photosParChapitre[n] = photosParChapitre[n] || []).push(p);
    return p.images && (p.images.web || p.images.miniature);
  });
  var voix = (window.VOIX && window.VOIX.extraits) || [];
  voix.forEach(function (v) {
    var n = numeroChapitre(v.chapitre);
    if (n != null) voixParChapitre[n] = (voixParChapitre[n] || 0) + 1;
  });
  function imagePhoto(p) { return p && p.images ? S.racine + (p.images.web || p.images.miniature) : null; }
  function nomsPhoto(p) { return I ? I.noms(p.personnes || []) : (p.personnes || []); }

  var extraitsLivre = ((window.LIVRE_EXTRAITS || {}).extraits || []).filter(function (x) { return x.texte; });
  var sources = {
    photos: listePhotos,
    films: ((window.FILMS || {}).films || []).filter(function (f) { return f.fichier || f.affiche; }),
    recettes: ((window.RECETTES || {}).recettes || []),
    voix: voix.filter(function (v) { return v.audio || v.resume; }),
    // Des passages du livre quand ils sont publiés (prive/livre-extraits.js), sinon ses chapitres
    livre: extraitsLivre.length ? extraitsLivre : Object.keys(chapitres).map(function (k) { return chapitres[k]; }),
    archives: ((window.ARCHIVES || {}).documents || [])
  };
  // Les photos favorites et bien renseignées passent plus souvent devant
  function poidsPhoto(p) {
    var w = p.favori ? 3 : 1;
    if (p.legende || p.notes) w += 0.5;
    if ((p.personnes || []).length) w += 0.5;
    if (!p.date || !p.date.annee) w -= 0.4;
    return w;
  }

  /* ---------- Compléter une information ---------- */

  var C = window.CorrectionPhoto;
  var contributions = !!(C && C.express && photos.mode !== "demo");
  var CHAMPS = [
    { id: "date", bouton: "Préciser la date", manque: function (o) { return !(o.date && o.date.annee); } },
    { id: "lieu", bouton: "Préciser le lieu", manque: function (o) { return !lieuTexte(o.lieu); } },
    { id: "personnes", bouton: "Identifier une personne", manque: function (o) { return o.inconnus > 0; } }
  ];
  // Rien n'est redemandé quand une proposition attend déjà : le serveur le dit pour toute la famille sans
  // révéler les propositions privées (C.enAttente). Une seule lecture de la base pour toute la page.
  var propositions = null;
  if (contributions) C.toutes().then(function (liste) { propositions = liste; document.dispatchEvent(new Event("propositions-pretes")); }, function () { /* base absente */ });
  function manques(o) {
    return CHAMPS.filter(function (c) { return c.manque(o) && !(propositions && C.enAttente(o, c.id)); });
  }

  // Sous une photo ou un film : ce que la famille propose déjà, et les boutons de ce qui manque
  function participation(o, type) {
    if (!contributions) return null;
    var film = type === "film";
    var zoneProp = el("div", { classe: "fil-carte__propositions" }), zoneBoutons = el("div", { classe: "fil-carte__completer" });
    var message = el("p", { classe: "fil-carte__merci", role: "status", hidden: "" });
    var bloc = el("div", { classe: "fil-carte__participation" }, [zoneProp, zoneBoutons, message]);

    function rendreBoutons() {
      zoneBoutons.textContent = "";
      manques(o).forEach(function (c) {
        var b = el("button", { type: "button", classe: "bouton bouton--discret", texte: c.bouton });
        b.addEventListener("click", function () { ouvrir(c, b); });
        zoneBoutons.appendChild(b);
      });
    }
    function ouvrir(c) {
      message.hidden = true;
      zoneBoutons.textContent = "";
      var formulaire = C.express(o, c.id, {
        type: type, collection: (photos.photos || []).concat(film ? sources.films : []),
        auRetour: function () {
          rendreBoutons();
          var premier = zoneBoutons.querySelector("button");
          if (premier) premier.focus();
        },
        auSucces: function (privee) {
          message.textContent = privee ? "Merci ! Votre proposition est enregistrée. Seuls vous et Samuel la voyez." : "Merci ! Votre proposition est enregistrée : la famille peut donner son avis, et Samuel la validera.";
          message.hidden = false;
          zoneBoutons.textContent = "";
          C.toutes().then(function (liste) { propositions = liste; rendrePropositions(); rendreBoutons(); }, function () { /* relu à la prochaine visite */ });
        }
      });
      zoneBoutons.appendChild(formulaire);
      formulaire.entree.focus({ preventScroll: true });
    }
    // Une proposition visible, les autres à la demande
    function rendrePropositions(toutes) {
      if (!propositions) return;
      var liste = C.enCours(propositions, o, film);
      zoneProp.textContent = "";
      if (!liste.length) return;
      function rafraichir() { C.toutes().then(function (l) { propositions = l; rendrePropositions(true); }, function () { /* rien */ }); }
      zoneProp.appendChild(el("ul", { classe: "propositions" }, (toutes ? liste : liste.slice(0, 1)).map(function (c) { return C.carteProposition(c, rafraichir); })));
      if (!toutes && liste.length > 1) {
        var plus = el("button", { type: "button", classe: "lien-filtre", texte: "Voir " + S.pluriel(liste.length - 1, "autre proposition", "autres propositions") });
        plus.addEventListener("click", function () { rendrePropositions(true); });
        zoneProp.appendChild(plus);
      }
    }
    rendreBoutons();
    if (propositions) rendrePropositions();
    else document.addEventListener("propositions-pretes", function () { rendrePropositions(); if (!bloc.querySelector("form")) rendreBoutons(); }, { once: true });
    return bloc;
  }

  /* ---------- Les cartes ---------- */

  var FABRIQUES = {
    photos: function (p) {
      var fiche = S.racine + "phototheque/index.html#" + encodeURIComponent(p.numero || p.id);
      var noms = nomsPhoto(p), n = numeroChapitre(p.chapitre);
      var date = p.date && p.date.annee ? p.date.libelle : "";
      var titre = date || p.evenement || "Date inconnue";
      return carte("photos", {
        visuel: image(imagePhoto(p), "Photo " + (p.numero || "") + (noms.length ? " avec " + noms.join(", ") : ""), fiche),
        suite: p.numero, titre: titre, favori: ["photo", p.id, titre],
        corps: [
          infos([lieuTexte(p.lieu), date ? p.evenement : ""]),
          personnes(noms, p.inconnus),
          p.legende ? el("p", { classe: "fil-carte__texte", texte: couper(p.legende, 280) }) : null,
          p.notes && p.notes !== p.legende ? el("p", { classe: "fil-carte__au-dos", texte: "Au dos : " + (/^[«"“]/.test(p.notes.trim()) ? couper(p.notes, 200) : "« " + couper(p.notes, 200) + " »") }) : null,
          participation(p, "photo"),
          liens([lien(fiche, "Voir la photo"), n != null && chapitres[n] ? lien(S.racine + "livre/lire.html#chapitre-" + n, "Dans le livre") : null])
        ]
      });
    },
    films: function (f) {
      var fiche = S.racine + "films/index.html#" + encodeURIComponent(f.id);
      var lecteur = f.fichier ? el("video", { controls: "", preload: "none", playsinline: "", src: S.racine + f.fichier, poster: f.affiche ? S.racine + f.affiche : null }) : null;
      if (lecteur) lecture.suivre(lecteur);
      var noms = I ? I.noms(f.personnes || []) : (f.personnes || []);
      return carte("films", {
        visuel: lecteur ? el("div", { classe: "fil-carte__visuel fil-carte__visuel--film" }, [lecteur, lecture.boutonSon(lecteur)]) : image(S.racine + f.affiche, "", fiche),
        suite: f.duree, titre: f.titre, favori: ["film", f.id, f.titre],
        corps: [
          infos([f.date && f.date.libelle, lieuTexte(f.lieu), f.evenement]),
          personnes(noms, f.inconnus),
          participation(f, "film"),
          liens([lien(fiche, "Voir le film")])
        ]
      });
    },
    recettes: function (r) {
      var fiche = S.racine + "recettes/index.html#" + encodeURIComponent(r.id);
      var media = [r.photo, r.scan].filter(function (c) { return typeof c === "string" && /^prive\/recettes\/[a-z0-9-]+\.(jpg|webp)$/.test(c); })[0];
      var noms = I ? I.noms(r.personnes || (r.personne ? [r.personne] : [])) : [r.personne].filter(Boolean);
      var ingredients = r.ingredients || [];
      return carte("recettes", {
        visuel: media ? image(S.racine + media, r.photo ? "Le plat : " + r.titre : "Fiche manuscrite : " + r.titre, fiche) : null,
        suite: r.categorie, titre: lien(fiche, r.titre), favori: ["recette", r.id, r.titre],
        corps: [
          infos([noms.length ? "De " + noms.map(S.nomComplet).join(", ") : "", r.origine && r.origine !== "À confirmer" ? r.origine : "", r.portions]),
          ingredients.length ? el("p", { classe: "fil-carte__texte" }, [el("span", { classe: "fil-carte__mention", texte: "Ingrédients : " }), couper(ingredients.slice(0, 6).join(", ") + (ingredients.length > 6 ? "…" : ""), 220)]) : null,
          r.note ? el("p", { classe: "fil-carte__texte fil-carte__texte--discret", texte: couper(r.note, 200) }) : null,
          liens([lien(fiche, "Voir la recette")])
        ]
      });
    },
    voix: function (v) {
      var n = numeroChapitre(v.chapitre);
      var c = n != null ? chapitres[n] || (typeof v.chapitre === "object" ? v.chapitre : null) : null;
      var son = v.audio ? el("audio", { controls: "", preload: "none", src: S.racine + v.audio, "data-duree": v.duree || null }) : null;
      if (son) son.addEventListener("play", function () { S.reprise.suivre(son, "voix", { id: v.id, titre: v.titre }); }, { once: true });
      return carte("voix", {
        suite: v.duree, titre: v.titre, favori: ["voix", v.id, v.titre],
        corps: [
          son,
          infos([c ? nomChapitre(c) : "Témoignage hors livre"]),
          v.resume ? el("p", { classe: "fil-carte__texte", texte: couper(v.resume, 320) }) : null,
          // « Dans le livre » ouvre le chapitre lui-même (livre/lire.html), pas le sommaire (Samuel, 8/12/2026)
          liens([lien(S.racine + "voix/index.html#" + encodeURIComponent(v.id), "Voir l'enregistrement"), c && n != null ? lien(S.racine + "livre/lire.html#chapitre-" + n, "Dans le livre") : null])
        ]
      });
    },
    livre: function (x) {
      var n = x.chapitre != null ? numeroChapitre(x.chapitre) : x.numero;
      var c = chapitres[n] || (typeof x.chapitre === "object" ? x.chapitre : { numero: n, titre: "" });
      var nbPhotos = (photosParChapitre[n] || []).length;
      // Avec un passage, « Lire la suite » ouvre le chapitre à cet endroit (livre/lire.html)
      var debutPassage = x.texte ? String(x.texte).split(/\n/)[0].slice(0, 80) : "";
      var chapitre = S.racine + "livre/lire.html#chapitre-" + n;
      var renvois = liens([
        x.texte ? lien(chapitre + "&passage=" + encodeURIComponent(debutPassage), "Lire la suite") : lien(chapitre, "Lire le chapitre"),
        nbPhotos ? lien(S.lienPhotos({ chap: photosParChapitre[n][0].chapitre }), S.pluriel(nbPhotos, "photo", "photos")) : null,
        voixParChapitre[n] ? lien(S.racine + "voix/index.html#chapitre-" + n, S.pluriel(voixParChapitre[n], "extrait de sa voix", "extraits de sa voix")) : null
      ]);
      // Un passage n'a de page que si l'outil l'a relevée ; un chapitre a celle du sommaire
      var page = x.texte ? x.page : c.page;
      var favori = ["livre", n, nomChapitre(c)];
      if (x.texte) return carte("livre", { suite: page ? "p. " + page : "", titre: nomChapitre(c), favori: favori, corps: [
        el("blockquote", { classe: "fil-carte__citation" }, String(x.texte).split(/\n+/).map(function (para) { return el("p", { texte: para }); })),
        renvois
      ] });
      // Sans passage publié : le chapitre, avec une de ses photos
      var illustration = (c.photos || []).map(function (num) { return parNumero[num]; }).filter(Boolean)[0] || (photosParChapitre[n] || [])[0];
      return carte("livre", {
        visuel: illustration ? image(imagePhoto(illustration), "", chapitre) : null,
        suite: page ? "p. " + page : "", titre: lien(chapitre, nomChapitre(c)), favori: favori,
        corps: [infos([c.partie ? "Partie " + c.partie.numero + ", " + c.partie.titre : "", c.annees]), renvois]
      });
    },
    archives: function (d) {
      var archives = window.ARCHIVES || {};
      var collection = d.collection && archives.collections ? archives.collections[d.collection] : null;
      var fiche = S.racine + "archives/index.html" + (d.collection ? "?collection=" + encodeURIComponent(d.collection) : "") + "#" + encodeURIComponent(d.id);
      var type = archives.types && archives.types[d.type];
      return carte("archives", {
        visuel: d.apercu ? image(S.racine + d.apercu, "", fiche) : null,
        suite: collection ? collection.titre : type, titre: lien(fiche, d.titre), favori: ["archive", d.id, d.titre],
        corps: [
          infos([d.date && d.date.libelle, lieuTexte(d.lieu)]),
          personnes(I ? I.noms(d.personnes || []) : d.personnes, 0),
          d.synthese || d.description ? el("p", { classe: "fil-carte__texte", texte: couper(d.synthese || d.description, 360) }) : null,
          liens([lien(fiche, "Voir le document")])
        ]
      });
    }
  };

  /* ---------- Le fil ---------- */

  var choixGenre = document.getElementById("fil-genres");
  var boutonMelanger = document.getElementById("fil-melanger");
  var sentinelle = document.getElementById("fil-suite");
  var fin = document.getElementById("fil-fin");
  var parametre = "";
  try { parametre = new URLSearchParams(location.search).get("genre") || ""; } catch (e) { /* adresse sans paramètre */ }
  var genreChoisi = PAR_ID[parametre] && sources[parametre].length ? parametre : "";
  var etat; // { graine, files, precedent, montrees }

  function memoire() {
    try { return JSON.parse(sessionStorage.getItem(CLE) || "null"); } catch (e) { return null; }
  }
  function retenir(extra) {
    try {
      sessionStorage.setItem(CLE, JSON.stringify(Object.assign({ graine: etat.graine, genre: genreChoisi, montrees: etat.montrees, defilement: window.scrollY }, extra || {})));
    } catch (e) { /* stockage indisponible : le fil sera nouveau au retour */ }
  }

  function preparer(graine) {
    var hasard = generateur(graine);
    var files = {};
    GENRES.forEach(function (g) {
      if (genreChoisi && g.id !== genreChoisi) return;
      if (!sources[g.id].length) return;
      files[g.id] = melanger(sources[g.id], hasard, g.id === "photos" ? poidsPhoto : null);
    });
    etat = { graine: graine, hasard: hasard, files: files, precedent: "", montrees: 0, depuisUtile: 0 };
  }

  // Genre suivant : tiré selon les poids, jamais deux fois le même de suite s'il y a le choix
  function prochain() {
    var possibles = Object.keys(etat.files).filter(function (k) { return etat.files[k].length; });
    if (!possibles.length) return null;
    if (possibles.length > 1) possibles = possibles.filter(function (k) { return k !== etat.precedent; });
    var total = possibles.reduce(function (s, k) { return s + PAR_ID[k].poids; }, 0);
    var tirage = etat.hasard() * total, genre = possibles[possibles.length - 1];
    for (var i = 0; i < possibles.length; i++) {
      tirage -= PAR_ID[possibles[i]].poids;
      if (tirage < 0) { genre = possibles[i]; break; }
    }
    etat.precedent = genre;
    etat.depuisUtile++;
    var file = etat.files[genre];
    if (genre === "photos" && contributions && etat.hasard() < UTILES.chance && etat.depuisUtile >= UTILES.ecart) {
      var rang = file.findIndex(function (p) { return manques(p).length; });
      if (rang >= 0) { etat.depuisUtile = 0; return { genre: genre, element: file.splice(rang, 1)[0] }; }
    }
    return { genre: genre, element: file.shift() };
  }

  function ajouter(nombre) {
    for (var i = 0; i < nombre; i++) {
      var suivant = prochain();
      if (!suivant) break;
      var noeud;
      try { noeud = FABRIQUES[suivant.genre](suivant.element); }
      catch (e) { noeud = null; } // une fiche mal formée ne bloque pas le fil
      if (noeud) zone.appendChild(noeud);
      etat.montrees++;
    }
    var epuise = !Object.keys(etat.files).some(function (k) { return etat.files[k].length; });
    fin.hidden = !epuise || !etat.montrees;
    sentinelle.hidden = epuise;
  }

  function recommencer(graine, nombre) {
    zone.textContent = "";
    preparer(graine);
    ajouter(Math.max(PAR_LOT, nombre || 0));
    if (!etat.montrees) zone.appendChild(el("p", { classe: "vide-rubrique", texte: "Rien à montrer pour l'instant." }));
  }

  function nouvelleGraine() { return Math.floor(Math.random() * 4294967296); }

  // Boutons de genre
  var boutons = [];
  function boutonGenre(id, titre, nombre) {
    var b = el("button", { type: "button", classe: "fil-genre", "aria-pressed": String(id === genreChoisi) }, [titre, nombre != null ? " " : null, nombre != null ? el("span", { classe: "fil-genre__nombre", texte: nombre.toLocaleString("fr-FR") }) : null]);
    b.addEventListener("click", function () {
      if (id === genreChoisi) return;
      genreChoisi = id;
      boutons.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      try { history.replaceState(null, "", location.pathname + (id ? "?genre=" + id : "")); } catch (e) { /* adresse inchangée */ }
      recommencer(nouvelleGraine());
      retenir();
      remonter();
    });
    boutons.push(b);
    choixGenre.insertBefore(b, document.getElementById("fil-videos"));
  }
  boutonGenre("", "Tout", null);
  GENRES.forEach(function (g) { if (sources[g.id].length) boutonGenre(g.id, g.titre, sources[g.id].length); });

  function remonter() {
    var y = Math.max(0, zone.getBoundingClientRect().top + window.scrollY - 160);
    if (window.scrollY > y) window.scrollTo({ top: y, behavior: "smooth" });
  }
  boutonMelanger.addEventListener("click", function () {
    recommencer(nouvelleGraine());
    retenir();
    remonter();
  });
  document.getElementById("fil-recommencer").addEventListener("click", function () {
    recommencer(nouvelleGraine());
    retenir();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Films : lecture automatique quand la vidéo est bien à l'écran (aux trois cinquièmes), pause dès qu'elle en
  // sort ou que la page passe en arrière-plan (choix de Samuel, 6/12/2026 : plus vivant, et aucun film oublié
  // qui continuerait en fond). Le son est coupé au démarrage, seule façon que les navigateurs permettent ;
  // « Activer le son » le rétablit, et les films suivants démarrent alors avec le son quand le navigateur
  // l'accepte (sinon sans le son, et le bouton revient). Pas de démarrage automatique pendant l'écoute d'un
  // extrait de la voix, ni pour un film déjà vu jusqu'au bout, ni quand l'appareil demande moins d'animations
  // ou d'économiser les données : la pause en sortant de l'écran reste.
  var lecture = (function () {
    var vues = "IntersectionObserver" in window;
    var possible = vues && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      && !(navigator.connection && navigator.connection.saveData);
    var refusees = false;
    try { refusees = localStorage.getItem(CLE_VIDEOS) === "non"; } catch (e) { /* réglage par défaut */ }
    var auto = possible && !refusees;
    var avecSon = false;
    var observateur = vues ? new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) {
        var v = e.target;
        v._enVue = e.isIntersecting && e.intersectionRatio >= 0.6;
        if (!v.isConnected) { observateur.unobserve(v); v._enVue = false; }
        if (v._enVue) lancer(v);
        else { v._attend = false; if (!v.paused && !surLaTele(v)) v.pause(); }   // un film regardé sur la télévision continue
      });
      // le film qui jouait est sorti de l'écran : celui qui attendait prend la suite
      var suivant = tousLesFilms().filter(function (v) { return v._attend && v._enVue; })[0];
      if (suivant) lancer(suivant);
    }, { threshold: [0, 0.6] }) : null;

    function couper(v, oui) { v._muetPrevu = oui; v.muted = oui; }
    function ecouteEnCours() {
      return Array.prototype.some.call(zone.querySelectorAll("audio"), function (a) { return !a.paused; });
    }
    function surLaTele(v) { return !!(S.surLaTele && S.surLaTele(v)); }
    function tousLesFilms() { return Array.prototype.slice.call(zone.querySelectorAll("video")); }
    function lancer(v) {
      v._attend = false;
      if (!auto || !v.paused || v.ended || ecouteEnCours()) return;
      // deux films à l'écran : le premier garde la main, l'autre attend son tour
      if (tousLesFilms().some(function (x) { return x !== v && x._enVue && !x.paused; })) { v._attend = true; return; }
      if (Array.prototype.some.call(zone.querySelectorAll("video"), surLaTele)) return;   // un film passe sur la télévision
      couper(v, !avecSon);
      var essai = v.play();
      if (essai && essai.catch) essai.catch(function () {
        // refusé avec le son : on réessaie sans, si le film est toujours à l'écran
        if (v.muted || !v._enVue || !v.paused) return;
        couper(v, true);
        var muet = v.play();
        if (muet && muet.catch) muet.catch(function () { /* le bouton de lecture reste disponible */ });
      });
    }
    function suivre(v) {
      if (observateur) observateur.observe(v);
    }
    function boutonSon(v) {
      var b = el("button", { type: "button", classe: "fil-son", texte: "Activer le son", hidden: "" });
      function maj() { b.hidden = !v.muted; }
      b.addEventListener("click", function () {
        avecSon = true;
        couper(v, false);
        if (v.paused && !v.ended) { var p = v.play(); if (p && p.catch) p.catch(function () { /* lecture refusée */ }); }
        maj();
      });
      v.addEventListener("volumechange", function () {
        // son coupé ou remis avec les commandes du lecteur : le choix vaut pour les films suivants
        if (v.muted !== v._muetPrevu) { avecSon = !v.muted; v._muetPrevu = v.muted; }
        maj();
      });
      return b;
    }
    document.addEventListener("visibilitychange", function () {
      Array.prototype.forEach.call(zone.querySelectorAll("video"), function (v) {
        if (document.hidden && !v.paused && !surLaTele(v)) { v._pauseCachee = true; v.pause(); }
        else if (!document.hidden && v._pauseCachee) { v._pauseCachee = false; if (v._enVue) lancer(v); }
      });
    });
    // « Vidéos automatiques » : oui ou non, retenu sur cet appareil
    function reglage(b) {
      b.hidden = !possible || !sources.films.length;
      function maj() { b.setAttribute("aria-pressed", String(auto)); b.textContent = "Vidéos automatiques : " + (auto ? "oui" : "non"); }
      maj();
      b.addEventListener("click", function () {
        auto = !auto;
        try { localStorage.setItem(CLE_VIDEOS, auto ? "oui" : "non"); } catch (e) { /* valable pour cette page */ }
        maj();
        Array.prototype.forEach.call(zone.querySelectorAll("video"), function (v) {
          if (auto && v._enVue) lancer(v);
          else if (!auto && !v.paused && v.muted && !surLaTele(v)) v.pause();
        });
      });
    }
    reglage(document.getElementById("fil-videos"));
    return { suivre: suivre, boutonSon: boutonSon };
  })();

  // Une seule lecture à la fois (voix et films)
  zone.addEventListener("play", function (e) {
    Array.prototype.forEach.call(zone.querySelectorAll("audio, video"), function (m) { if (m !== e.target) m.pause(); });
  }, true);

  // Au retour d'une fiche, le même fil et la même position ; sinon un fil nouveau à chaque visite
  var navigation = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) || {};
  var avant = memoire();
  if (navigation.type === "back_forward" && avant && avant.genre === genreChoisi) {
    try { history.scrollRestoration = "manual"; } catch (e) { /* navigateur ancien */ }
    recommencer(avant.graine, avant.montrees);
    window.scrollTo(0, avant.defilement || 0);
    // Les images se chargent au fil de l'eau : on recale une fois la page stabilisée
    setTimeout(function () { window.scrollTo(0, avant.defilement || 0); }, 400);
  } else {
    recommencer(nouvelleGraine());
  }
  window.addEventListener("pagehide", function () { retenir(); });
  zone.addEventListener("click", function (e) { if (e.target.closest("a")) retenir(); });

  // La suite arrive en approchant du bas
  if ("IntersectionObserver" in window) {
    var observateur = new IntersectionObserver(function (entrees) {
      if (!entrees.some(function (x) { return x.isIntersecting; })) return;
      ajouter(PAR_LOT);
      // Toujours en vue après l'ajout (grand écran) : on redemande une mesure
      observateur.unobserve(sentinelle);
      observateur.observe(sentinelle);
    }, { rootMargin: "900px 0px" });
    observateur.observe(sentinelle);
  } else {
    var plus = el("button", { type: "button", classe: "bouton bouton--discret", texte: "Voir la suite" });
    plus.addEventListener("click", function () { ajouter(PAR_LOT); });
    sentinelle.appendChild(plus);
  }
  }
})();
