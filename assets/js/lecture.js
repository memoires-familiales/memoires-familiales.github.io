/* Lire le livre : le texte d'un chapitre (window.LIVRE_TEXTE, outils/texte_livre.py), avec ses photos
   (photothèque) et les extraits de la voix de Mamili qui s'y rattachent.
   Adresses : lire.html#chapitre-12, #chapitre-12&q=mot (mots surlignés, depuis la recherche),
   #chapitre-12&passage=début du passage (depuis « Au fil »), #page-352 (page du livre imprimé : le repère
   exact quand le texte porte les débuts de page {"p": 352}, sinon le chapitre qui la contient),
   #chapitre-12&bloc=c12-8 (marque-page), #reprendre (là où la lecture s'était arrêtée sur cet appareil).
   Fond, taille du texte et marque-pages : liseuse.js.
   La page livre/compostelle-lire.html lit l'autre livre avec ce même script : compostelle.js lui donne ses étapes,
   ses photos et ses mots par window.LIVRE_OUVERT. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el, I = window.IDENTITES;
  var V = window.CorrectionsValidees;
  var livre = window.LIVRE || {};
  var texte = window.LIVRE_TEXTE || {};
  var phototheque = window.PHOTOTHEQUE || {};
  var voix = window.VOIX || {};
  var O = window.LIVRE_OUVERT || null;   // un autre livre que celui de Mamili
  if (O) { livre = O.livre; texte = O.texte; phototheque = { mode: livre.mode }; voix = {}; }
  var CLE = O ? O.cle : "memoires-lecture-livre";
  var SOMMAIRE = O ? O.sommaire : "index.html", NOM_LIVRE = O ? O.nom : "Les mémoires de Mamili";

  var zone = document.getElementById("lecture");
  var suite = document.getElementById("lecture-suite");
  var choix = document.getElementById("choix-chapitre");
  var note = document.getElementById("lecture-note");
  if (!zone) return;
  S.avis(texte.chapitres ? texte : livre, "Ce livre est un exemple fictif : il montre comment se lira le vrai livre.");

  /* ---------- Les chapitres, dans l'ordre du livre ---------- */

  var textes = {};
  if (S.memeNature(texte, livre)) (texte.chapitres || []).forEach(function (c) { textes[c.numero] = c; });
  var ordre = [];
  (livre.liminaires || []).forEach(function (l) {
    if (S.normaliser(l.titre) === "prologue") ordre.push({ numero: 0, titre: l.titre, page: l.page, prologue: true });
  });
  (livre.parties || []).forEach(function (p) {
    (p.chapitres || []).forEach(function (c, i) {
      ordre.push({ numero: c.numero, titre: c.titre, page: c.page, annees: c.annees, partie: p, premierDeLaPartie: i === 0 });
    });
  });
  if (O) ordre = O.ordre;
  // Chapitres présents dans le texte mais pas dans le sommaire (ne devrait pas arriver)
  Object.keys(textes).forEach(function (n) {
    if (!ordre.some(function (c) { return String(c.numero) === n; })) ordre.push({ numero: Number(n), titre: textes[n].titre, page: textes[n].page });
  });
  var lisibles = ordre.filter(function (c) { return textes[c.numero]; });

  var photos = {};
  if (S.memeNature(phototheque, texte)) (phototheque.photos || []).forEach(function (p) { if (p.numero && !p.retiree) photos[p.numero] = p; });
  if (O) photos = O.photos;
  var voixParChapitre = {};
  if (S.memeNature(voix, texte)) (voix.extraits || []).forEach(function (v) {
    var n = v.chapitre && typeof v.chapitre === "object" ? v.chapitre.numero : null;
    if (n != null && v.statut !== "exclu") (voixParChapitre[n] = voixParChapitre[n] || []).push(v);
  });

  // Une étape du chemin porte son propre nom (« Jour 5 ») ; prologue, veille et épilogue n'ont que leur titre
  function sansNumero(c) { return c.prologue || O && !c.nom; }
  function nomChapitre(c) { return sansNumero(c) ? c.titre : c.nom || "Chapitre " + c.numero; }
  function intitule(c) { return sansNumero(c) ? c.titre : c.nom ? c.nom + ". " + c.titre : c.numero + ". " + c.titre; }

  /* ---------- Mémoire de la lecture, sur cet appareil ---------- */

  function memoire() {
    try { return JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { return null; }
  }
  function retenir(numero, position) {
    try { localStorage.setItem(CLE, JSON.stringify({ chapitre: numero, position: Math.max(0, Math.min(1, position || 0)), le: new Date().toISOString() })); }
    catch (e) { /* stockage indisponible */ }
  }
  function positionActuelle() {
    var rect = zone.getBoundingClientRect();
    var parcouru = -rect.top + window.innerHeight * 0.25;
    return rect.height > 0 ? parcouru / rect.height : 0;
  }

  /* ---------- Contenu d'un paragraphe ---------- */

  // Mots à surligner (venus de la recherche) : comparés sans accents ni majuscules
  var surligner = [];
  function morceauTexte(t) {
    if (!surligner.length) return [document.createTextNode(t)];
    var norm = Array.from(t).map(function (car) { return S.normaliser(car) || car; });
    var plat = norm.join("");
    var repere = [];
    surligner.forEach(function (mot) {
      var i = plat.indexOf(mot);
      while (mot && i >= 0) {
        // seulement en début de mot : « mer » ne surligne pas le milieu d’« amertume »
        if (i === 0 || !/[\p{L}\p{N}]/u.test(plat[i - 1])) repere.push([i, i + mot.length]);
        i = plat.indexOf(mot, i + mot.length);
      }
    });
    if (!repere.length) return [document.createTextNode(t)];
    repere.sort(function (a, b) { return a[0] - b[0]; });
    // positions dans plat = positions dans t (un caractère normalisé par caractère, sauf rares ligatures)
    if (plat.length !== t.length) return [document.createTextNode(t)];
    var noeuds = [], curseur = 0;
    repere.forEach(function (r) {
      if (r[0] < curseur) return;
      if (r[0] > curseur) noeuds.push(document.createTextNode(t.slice(curseur, r[0])));
      noeuds.push(el("mark", { texte: t.slice(r[0], r[1]) }));
      curseur = r[1];
    });
    if (curseur < t.length) noeuds.push(document.createTextNode(t.slice(curseur)));
    return noeuds;
  }
  // Début d'une page du livre imprimé ({"p": 352}) : repère discret dans le texte
  function folio(page) {
    return el("span", { classe: "lecture__folio", id: "page-" + page, title: "Page " + page + " du livre", "aria-label": "page " + page, texte: String(page) });
  }
  function contenu(c) {
    var liste = Array.isArray(c) ? c : [c];
    var noeuds = [];
    liste.forEach(function (m) {
      if (typeof m === "string") noeuds = noeuds.concat(morceauTexte(m));
      else if (m && typeof m.i === "string") noeuds.push(el("em", null, morceauTexte(m.i)));
      else if (m && m.p) noeuds.push(folio(m.p));
    });
    return noeuds;
  }

  function lieuTexte(l) {
    if (!l) return "";
    return [l.precis, l.ville, l.pays].filter(Boolean).filter(function (v, i, t) { return t.indexOf(v) === i; }).join(", ");
  }
  function figure(numeros) {
    var trouvees = numeros.map(function (n) { return [n, photos[n]]; });
    var visibles = trouvees.filter(function (np) { return np[1] && np[1].images && (np[1].images.web || np[1].images.miniature); });
    if (!visibles.length) return null;
    return el("figure", { classe: "lecture__photos lecture__photos--" + Math.min(visibles.length, 3) }, visibles.map(function (np) {
      var p = np[1];
      // Photos d'un livre hors photothèque : ni fiche ni légende
      if (O) return el("div", { classe: "lecture__photo" }, [el("img", { src: S.racine + p.images.web, alt: "Photo du livre", width: p.largeur, height: p.hauteur, decoding: "async" })]);
      var fiche = S.racine + "phototheque/index.html#" + encodeURIComponent(p.numero);
      var noms = I ? I.noms(p.personnes || []) : (p.personnes || []);
      var legende = [p.numero, p.date && p.date.annee ? p.date.libelle : "", lieuTexte(p.lieu)].filter(Boolean).join(" · ");
      return el("div", { classe: "lecture__photo" }, [
        el("a", { href: fiche, title: "Voir la fiche de la photo " + p.numero }, [
          el("img", { src: S.racine + (p.images.web || p.images.miniature), alt: "Photo " + p.numero + (noms.length ? " : " + noms.join(", ") : ""), decoding: "async" })
        ]),
        el("figcaption", null, [el("a", { href: fiche, texte: legende })])
      ]);
    }));
  }

  function encadreVoix(liste) {
    if (!liste || !liste.length) return null;
    return el("section", { classe: "lecture__voix", "aria-label": "La voix de Mamili dans ce chapitre" }, [
      el("p", { classe: "lecture__voix-titre", texte: "Écouter Mamili raconter ce chapitre" }),
      liste.length > 1 ? el("p", { classe: "lecture__voix-nombre", texte: liste.length + " extraits de sa voix" }) : null,
      el("ul", null, liste.map(function (v) {
        return el("li", null, [
          el("a", { href: S.racine + "voix/index.html#" + encodeURIComponent(v.id), texte: v.titre }),
          v.audio ? window.ENREGISTREMENTS.bouton(v) : v.duree ? el("span", { classe: "discret", texte: " (" + v.duree + ")" }) : null
        ]);
      }))
    ]);
  }

  /* ---------- Sur ordinateur : chapitres de la partie à gauche, voix et photos à droite ---------- */

  var colonneSommaire = document.getElementById("lecture-sommaire");
  var colonneAnnexe = document.getElementById("lecture-annexe");
  var ecranLarge = window.matchMedia ? window.matchMedia("(min-width: 75rem)") : { matches: false };
  var voixCourante = null;

  function rendreSommaire(c) {
    if (!colonneSommaire) return;
    colonneSommaire.textContent = "";
    var voisins = O ? ordre : c.partie ? ordre.filter(function (x) { return x.partie === c.partie; }) : ordre.filter(function (x) { return x.prologue; });
    colonneSommaire.appendChild(el("a", { classe: "lecture-sommaire__tout", href: SOMMAIRE, texte: "Sommaire complet" }));
    colonneSommaire.appendChild(el("p", { classe: "lecture-sommaire__partie", texte: O ? O.nom : c.partie ? "Partie " + c.partie.numero + ", " + c.partie.titre : "Avant le premier chapitre" }));
    colonneSommaire.appendChild(el("ol", null, voisins.map(function (x) {
      var contenuLien = [el("span", { classe: "lecture-sommaire__numero", texte: sansNumero(x) ? "" : String(x.numero) }), el("span", { texte: x.titre })];
      return el("li", null, [textes[x.numero]
        ? el("a", { href: "#chapitre-" + x.numero, "aria-current": x === c ? "page" : null }, contenuLien)
        : el("span", { classe: "lecture-sommaire__absent" }, contenuLien)]);
    })));
    // Colonne plus haute que l'écran : on la fait défiler (elle seule) jusqu'au chapitre ouvert
    var courant = colonneSommaire.querySelector('[aria-current="page"]');
    if (courant && colonneSommaire.scrollHeight > colonneSommaire.clientHeight) {
      var ecart = courant.getBoundingClientRect().top - colonneSommaire.getBoundingClientRect().top + colonneSommaire.scrollTop;
      colonneSommaire.scrollTop = Math.max(0, ecart - colonneSommaire.clientHeight / 3);
    }
  }

  function rendreAnnexe(c, t) {
    if (!colonneAnnexe) return;
    colonneAnnexe.textContent = "";
    if (O) { if (O.carte) colonneAnnexe.appendChild(O.carte()); return; }
    var numeros = [];
    (t.blocs || []).forEach(function (b) { if (b[0] === "photo") (b[1] || []).forEach(function (n) { if (photos[n] && numeros.indexOf(n) < 0) numeros.push(n); }); });
    if (numeros.length) {
      var avecImage = numeros.map(function (n) { return photos[n]; }).filter(function (p) { return p.images && p.images.miniature; });
      var chapitrePhotos = (avecImage[0] || photos[numeros[0]]).chapitre;
      colonneAnnexe.appendChild(el("section", { classe: "lecture-annexe__photos" }, [
        el("h2", { texte: numeros.length > 1 ? "Les " + numeros.length + " photos du chapitre" : "La photo du chapitre" }),
        el("div", { classe: "lecture-annexe__vignettes" }, avecImage.slice(0, 9).map(function (p) {
          var img = el("img", { src: S.racine + p.images.miniature, alt: "Photo " + p.numero, loading: "lazy", decoding: "async" });
          var a = el("a", { href: S.racine + "phototheque/index.html#" + encodeURIComponent(p.numero), title: "Photo " + p.numero }, [img]);
          img.addEventListener("error", function () { a.hidden = true; });   // miniature absente : on n'affiche pas de case vide
          return a;
        })),
        chapitrePhotos ? el("a", { classe: "lecture-annexe__lien", href: S.lienPhotos({ chap: chapitrePhotos }), texte: "Les voir dans la photothèque" }) : null
      ]));
    }
    placerVoix();
  }

  // La voix va dans la colonne de droite sur ordinateur, sous le titre du chapitre sur tablette
  function placerVoix() {
    if (!voixCourante) return;
    if (ecranLarge.matches && colonneAnnexe) colonneAnnexe.insertBefore(voixCourante, colonneAnnexe.firstChild);
    else {
      var tete = zone.querySelector(".lecture__tete");
      if (tete && tete.nextSibling !== voixCourante) zone.insertBefore(voixCourante, tete.nextSibling);
    }
  }
  if (ecranLarge.addEventListener) ecranLarge.addEventListener("change", placerVoix);

  /* ---------- Afficher un chapitre ---------- */

  // Les photos arrivent après le placement de la lecture et poussent le texte vers le bas : à chaque
  // photo chargée, on replace la lecture sur la page ou le passage demandé, tant que le lecteur
  // n'a pas bougé lui-même (molette, doigt, clavier, clic), et 8 secondes au plus.
  var GESTES = ["wheel", "touchstart", "keydown", "mousedown"];
  var finMaintien = null;
  function maintenir(placer) {
    if (finMaintien) finMaintien();
    var minuterie;
    function recaler(e) { if (e.target && e.target.tagName === "IMG") placer(); }
    function arreter() {
      clearTimeout(minuterie);
      zone.removeEventListener("load", recaler, true);
      GESTES.forEach(function (g) { window.removeEventListener(g, arreter, true); });
      finMaintien = null;
    }
    zone.addEventListener("load", recaler, true);
    GESTES.forEach(function (g) { window.addEventListener(g, arreter, { capture: true, passive: true }); });
    minuterie = setTimeout(arreter, 8000);
    finMaintien = arreter;
  }

  var courant = null;
  function lien(c, sens) {
    return el("a", { classe: "lecture-suite__" + sens, href: "#chapitre-" + c.numero }, [
      el("small", { texte: O ? (sens === "precedent" ? "‹ Étape précédente" : "Étape suivante ›") : sens === "precedent" ? "‹ Chapitre précédent" : "Chapitre suivant ›" }),
      el("span", { texte: intitule(c) })
    ]);
  }

  function afficher(numero, options) {
    options = options || {};
    var c = ordre.filter(function (x) { return x.numero === numero; })[0];
    var t = textes[numero];
    zone.textContent = "";
    suite.textContent = "";
    if (!c || !t) {
      if (colonneSommaire) colonneSommaire.textContent = "";
      if (colonneAnnexe) colonneAnnexe.textContent = "";
      voixCourante = null;
      zone.appendChild(el("p", { classe: "vide-rubrique", texte: lisibles.length ? "Ce chapitre n'est pas dans le texte en ligne." : "Le texte du livre n'est pas encore en ligne. Le sommaire, les photos et les extraits de voix sont déjà disponibles." }));
      zone.appendChild(el("p", null, [el("a", { classe: "bouton bouton--discret", href: SOMMAIRE, texte: "Revenir au sommaire" })]));
      document.title = NOM_LIVRE + " — Mémoires familiales";
      return;
    }
    courant = c;
    choix.value = String(numero);
    document.title = intitule(c) + " — " + NOM_LIVRE + " — Mémoires familiales";

    var tete = el("header", { classe: "lecture__tete" }, [
      c.partie ? el("p", { classe: "lecture__partie", texte: "Partie " + c.partie.numero + ", " + c.partie.titre }) : null,
      sansNumero(c) ? null : el("p", { classe: "lecture__numero", texte: nomChapitre(c) + (lisibles.length ? " sur " + lisibles.filter(function (x) { return !sansNumero(x); }).length : "") }),
      el("h1", { classe: "lecture__titre", texte: c.titre }),
      el("p", { classe: "lecture__infos", texte: [c.date, c.distance, c.annees, c.page ? "page " + c.page + " du livre" : ""].filter(Boolean).join(", ") }),
      window.FAVORIS ? window.FAVORIS.bouton("livre", (O ? O.id + "-" : "") + numero, c.titre) : null
    ]);
    zone.appendChild(tete);
    voixCourante = encadreVoix(voixParChapitre[numero]);
    if (voixCourante) zone.appendChild(voixCourante);

    var corps = el("div", { classe: "lecture__texte" });
    var alinea = false;   // pas d'alinéa au premier paragraphe, ni après un intertitre, une photo ou un séparateur
    (t.blocs || []).forEach(function (b, i) {
      var noeud = null;
      if (b[0] === "p") {
        noeud = el("p", { classe: alinea ? null : "sans-alinea" }, contenu(b[1]));
        alinea = true;
      } else if (b[0] === "l") {
        noeud = el("p", { classe: "lecture__encadre" }, contenu(b[1]));
        alinea = false;
      } else if (b[0] === "r" || b[0] === "c") {
        noeud = el("p", { classe: b[0] === "r" ? "lecture__droite" : "lecture__centre" }, contenu(b[1]));
        alinea = false;
      } else if (b[0] === "page") {
        noeud = el("p", { classe: "lecture__page" }, [folio(b[1])]);
      } else if (b[0] === "h") {
        noeud = el("h2", { classe: "lecture__intertitre" }, contenu(b[1]));
        alinea = false;
      } else if (b[0] === "s") {
        noeud = el("p", { classe: "lecture__separateur", "aria-hidden": "true", texte: "* * *" });
        alinea = false;
      } else if (b[0] === "photo") {
        noeud = figure(b[1] || []);
        if (noeud) alinea = false;
      }
      if (noeud) {
        noeud.id = "c" + numero + "-" + i;
        corps.appendChild(noeud);
      }
    });
    // Photos rattachées au chapitre mais sans place dans le texte : à la suite, pour n'en manquer aucune
    var placees = {};
    (t.blocs || []).forEach(function (b) { if (b[0] === "photo") (b[1] || []).forEach(function (n) { placees[n] = true; }); });
    var autres = Object.keys(photos).filter(function (n) {
      var m = String(photos[n].chapitre || "").match(/chapitre\s+(\d+)/i);
      return !placees[n] && m && Number(m[1]) === numero;
    });
    zone.appendChild(corps);
    var album = autres.length ? figure(autres) : null;
    if (album) zone.appendChild(el("section", { classe: "lecture__autres-photos", "aria-label": "Autres photos de ce chapitre" }, [el("h2", { classe: "lecture__intertitre", texte: autres.length > 1 ? "D'autres photos de ce chapitre" : "Une autre photo de ce chapitre" }), album]));
    rendreSommaire(c);
    rendreAnnexe(c, t);

    var position = lisibles.indexOf(c);
    var avant = lisibles[position - 1], apres = lisibles[position + 1];
    if (avant) suite.appendChild(lien(avant, "precedent"));
    if (apres) suite.appendChild(lien(apres, "suivant"));
    else suite.appendChild(el("p", { classe: "lecture-suite__fin" }, ["Fin du livre. ", el("a", { href: SOMMAIRE, texte: "Revenir au sommaire" })]));

    // Où placer la lecture : passage choisi, mot surligné, position retenue, ou début du chapitre
    var cible = null;
    if (options.passage) {
      cible = Array.prototype.filter.call(corps.children, function (n) {
        return S.normaliser(n.textContent).replace(/\s+/g, " ").indexOf(options.passage) >= 0;
      })[0] || null;
      if (cible) cible.classList.add("lecture__repere");
    }
    if (!cible && options.bloc) {
      cible = document.getElementById(options.bloc);
      if (cible) cible.classList.add("lecture__repere");
    }
    if (!cible && options.page) {
      cible = document.getElementById("page-" + options.page);
      if (cible) cible.classList.add("lecture__folio--cible");
    }
    if (!cible && surligner.length) cible = zone.querySelector("mark");
    function placer() {
      if (cible) cible.scrollIntoView({ block: "center" });
      else if (options.position) window.scrollTo(0, zone.getBoundingClientRect().top + window.scrollY + options.position * zone.getBoundingClientRect().height - window.innerHeight * 0.25);
      else {
        // Début du chapitre : la page de lecture juste sous le bandeau
        window.scrollTo(0, Math.max(0, document.querySelector(".lecture-page").getBoundingClientRect().top + window.scrollY - document.querySelector(".bandeau").offsetHeight));
      }
    }
    placer();
    if (cible || options.position) maintenir(placer);
    retenir(numero, options.position || 0);
    suivreLecture();
  }

  /* ---------- Avancée et marque-pages ---------- */

  var progres = document.getElementById("lecture-progres"), signet = document.getElementById("poser-signet"), L = window.LISEUSE;
  // Les paragraphes à l'écran : c'est là que se pose (ou se retrouve) un marque-page
  function blocsVisibles() {
    return Array.prototype.filter.call(zone.querySelectorAll(".lecture__texte > [id]"), function (n) {
      var r = n.getBoundingClientRect();
      return r.bottom > 150 && r.top < window.innerHeight - 90;
    });
  }
  function suivreLecture() {
    if (!courant) return;
    var total = lisibles.length, rang = lisibles.indexOf(courant);
    var pourcent = Math.round((rang + Math.max(0, Math.min(1, positionActuelle()))) / total * 100);
    progres.firstElementChild.style.width = pourcent + "%";
    progres.setAttribute("aria-valuenow", pourcent);
    progres.title = pourcent + " % du livre";
    if (!L) return;
    var pose = L.marque(blocsVisibles().map(function (n) { return n.id; }));
    signet.setAttribute("aria-pressed", String(!!pose));
    signet.replaceChildren(pose ? "Page marquée" : "Marquer", pose ? "" : el("span", { texte: "\u00a0la page" }));
  }
  if (L) {
    L.surChangement = suivreLecture;
    signet.addEventListener("click", function () {
      var visibles = blocsVisibles(), pose = L.marque(visibles.map(function (n) { return n.id; }));
      var bloc = visibles.filter(function (n) { return n.tagName === "P" && n.textContent.trim().length > 20; })[0] || visibles[0];
      if (pose) L.oter(pose.bloc);
      else if (bloc) L.poser({ chapitre: courant.numero, bloc: bloc.id, titre: nomChapitre(courant) + (sansNumero(courant) ? "" : ". " + courant.titre), debut: bloc.textContent.replace(/^\s*\d+\s+/, "").trim().slice(0, 60) });
      suivreLecture();
    });
  }

  /* ---------- Navigation ---------- */

  ordre.forEach(function (c) {
    var o = el("option", { value: String(c.numero), texte: intitule(c) + (c.page ? " (p. " + c.page + ")" : "") });
    if (!textes[c.numero]) o.disabled = true;
    choix.appendChild(o);
  });
  choix.addEventListener("change", function () { location.hash = "chapitre-" + choix.value; });

  // Page du livre imprimé → chapitre qui la contient. Avec les repères de page (texte tiré du Word et
  // du PDF imprimé), la page exacte ; sinon le chapitre qui commence avant, d'après le sommaire.
  var pages = {};
  Object.keys(textes).forEach(function (n) {
    (textes[n].blocs || []).forEach(function (b) {
      if (b[0] === "page") pages[b[1]] = Number(n);
      else if (Array.isArray(b[1])) b[1].forEach(function (m) { if (m && m.p) pages[m.p] = Number(n); });
    });
  });
  function chapitrePourPage(page) {
    var connues = Object.keys(pages).map(Number).filter(function (p) { return p <= page; });
    if (connues.length) {
      var numero = pages[Math.max.apply(null, connues)];
      return ordre.filter(function (c) { return c.numero === numero; })[0];
    }
    var candidats = lisibles.filter(function (c) { return c.page && c.page <= page; });
    if (!candidats.length) return lisibles[0];
    return candidats.reduce(function (a, b) { return b.page >= a.page ? b : a; });
  }
  var allerPage = document.getElementById("aller-page");   // absent d'un livre sans pages imprimées connues
  if (allerPage) allerPage.addEventListener("submit", function (e) {
    e.preventDefault();
    var page = parseInt(document.getElementById("numero-page").value, 10);
    if (page > 0) location.hash = "page-" + page;
  });

  function decoder(t) { try { return decodeURIComponent(t); } catch (e) { return t; } }
  function suivreAdresse() {
    var morceaux = location.hash.slice(1).split("&").map(decoder);
    var cle = morceaux[0], passage = "", bloc = "";
    surligner = [];
    morceaux.slice(1).forEach(function (m) {
      if (m.indexOf("q=") === 0) surligner = m.slice(2).split(/\s+/).map(S.normaliser).filter(function (w) { return w.length > 2; });
      if (m.indexOf("passage=") === 0) passage = S.normaliser(m.slice(8)).replace(/\s+/g, " ").trim().slice(0, 60);
      if (/^bloc=c\d+-\d+$/.test(m)) bloc = m.slice(5);
    });
    note.hidden = true;
    var m;
    if ((m = cle.match(/^chapitre-(\d+)$/))) return afficher(parseInt(m[1], 10), { passage: passage, bloc: bloc });
    if ((m = cle.match(/^page-(\d+)$/))) {
      var page = parseInt(m[1], 10), c = chapitrePourPage(page);
      if (!c) return afficher(-1);
      var exacte = pages[page] === c.numero;
      note.textContent = c.page === page ? "Page " + page + " du livre : le début de ce chapitre."
        : exacte ? "Page " + page + " du livre, dans ce chapitre qui commence page " + c.page + ". Le repère « " + page + " » marque le début de la page."
        : "Page " + page + " du livre : elle est dans ce chapitre, qui commence page " + c.page + ".";
      note.hidden = false;
      return afficher(c.numero, { page: exacte && c.page !== page ? page : null });
    }
    var retenue = memoire();
    if (retenue && textes[retenue.chapitre] != null && (cle === "reprendre" || !cle)) return afficher(retenue.chapitre, { position: retenue.position });
    afficher(lisibles.length ? lisibles[0].numero : -1);
  }
  window.addEventListener("hashchange", suivreAdresse);

  // Retenir la position pendant la lecture (au plus deux fois par seconde)
  var attente = null;
  window.addEventListener("scroll", function () {
    if (attente || !courant) return;
    attente = setTimeout(function () { attente = null; if (courant) { retenir(courant.numero, positionActuelle()); suivreLecture(); } }, 500);
  }, { passive: true });

  // Les corrections de photos acceptées (date, lieu) avant d'afficher les légendes
  (V ? V.pret(window.PHOTOTHEQUE, "photo") : Promise.resolve()).then(suivreAdresse, suivreAdresse);
})();
