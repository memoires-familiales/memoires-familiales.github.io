/* Menu commun à toutes les pages. La liste des rubriques est écrite ici une seule fois.
   Chaque page déclare <body data-racine="../" data-page="livre"> et <nav data-nav>. */
(function () {
  "use strict";

  // Adresse de l'espace famille (copie du site avec les données de la famille, protégée par
  // Cloudflare Access). Tant qu'elle est vide, le site public n'affiche aucun lien vers lui.
  var ADRESSE_ESPACE_FAMILLE = "https://espace-famille.pages.dev/";
  // Vrai dans la copie de l'espace famille : outils/preparer_espace_famille.py l'y déclare.
  var ESPACE_FAMILLE = window.ESPACE_FAMILLE === true;
  var RECHERCHE_DISPONIBLE = ESPACE_FAMILLE || location.protocol === "file:";
  // « Au fil » (fil au hasard dans tout le site) : seulement là où les données sont lisibles
  var FIL_DISPONIBLE = RECHERCHE_DISPONIBLE;
  // Demandes d'accès (page demander-un-acces/) : le bouton public n'apparaît que lorsque
  // INSCRIPTIONS_OUVERTES vaut true. La page reste joignable par son adresse pour les essais.
  var INSCRIPTIONS_OUVERTES = true;
  // Clé de site Cloudflare Turnstile (anti-robot), facultative ; le secret va dans Cloudflare Pages.
  var CLE_TURNSTILE = "";

  // Confort de lecture : les boutons A− / A+ du bandeau règlent la taille de base de la page.
  // Tout le site est mesuré en rem : textes, boutons et marges suivent. Au-dessus de la taille
  // normale, les couleurs sont un peu plus foncées (contraste renforcé). Le réglage est gardé
  // sur l'appareil (localStorage) et appliqué dès le chargement de chaque page.
  var TAILLES = [90, 100, 112.5, 125, 140, 160];
  var TAILLE_NORMALE = 1;
  var CLE_LECTURE = "memoires-taille-texte";
  var tailleTexte = TAILLE_NORMALE;
  try {
    var tailleGardee = TAILLES.indexOf(Number(localStorage.getItem(CLE_LECTURE)));
    if (tailleGardee >= 0) tailleTexte = tailleGardee;
  } catch (e) { /* stockage indisponible : taille normale */ }
  function appliquerTaille() {
    var racineHTML = document.documentElement;
    racineHTML.style.fontSize = tailleTexte === TAILLE_NORMALE ? "" : TAILLES[tailleTexte] + "%";
    racineHTML.classList.toggle("lecture-contraste", tailleTexte > TAILLE_NORMALE);
  }
  appliquerTaille();

  // Rubriques du site, dans l'ordre du menu sur ordinateur. Sur tablette et téléphone, les quatre
  // premières (« barre ») forment la barre du bas avec « Tout le site » ; les autres sont dans le panneau.
  // Choix de Samuel du 4/12/2026 : Accueil, Photos de famille, Au fil des souvenirs (au milieu),
  // Films de famille, Tout le site.
  var RUBRIQUES = [
    { id: "accueil", titre: "Accueil", chemin: "index.html", barre: true },
    { id: "phototheque", titre: "Photos de famille", court: "Photos", chemin: "phototheque/index.html", barre: true },
    { id: "au-fil", titre: "Au fil des souvenirs", court: "Au fil", chemin: "au-fil/index.html", barre: true, fil: true },
    { id: "films", titre: "Films de famille", court: "Films", chemin: "films/index.html", barre: true },
    { id: "livre", titre: "Les livres", chemin: "livre/index.html" },
    { id: "voix", titre: "La voix de Mamili", chemin: "voix/index.html" },
    { id: "recettes", titre: "Recettes", chemin: "recettes/index.html" },
    { id: "arbre", titre: "L'arbre", chemin: "arbre/index.html" },
    { id: "archives", titre: "Archives", chemin: "archives/index.html" }
  ].filter(function (r) { return !r.fil || FIL_DISPONIBLE; });

  // Les livres, sous le nom choisi par Samuel (26/12/2026). Le menu de l'ordinateur les réunit sous « Les livres » ;
  // « Tout le site », l'accueil et la recherche les distinguent.
  var LIVRES = [
    { id: "memoires", titre: "Livre - Les mémoires de Mamili", nom: "Les mémoires de Mamili", chemin: "livre/index.html" },
    { id: "compostelle", titre: "Livre - Sur le chemin de Compostelle", nom: "Sur le chemin de Compostelle", chemin: "livre/compostelle.html" }
  ];
  var livreOuvert = document.body.getAttribute("data-livre") || "memoires";

  // Pictogrammes au trait (24 × 24), dessinés pour le site
  var ICONES = {
    accueil: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9.5h11V10"/><path d="M10.5 19.5v-5h3v5"/>',
    phototheque: '<rect x="3.5" y="6.5" width="14" height="11" rx="1"/><path d="M6.5 4h14v11"/><path d="m3.5 15 4-4 3.5 3.5 2-2 4.5 4"/><circle cx="13.2" cy="9.8" r="1.2"/>',
    livre: '<path d="M12 7.2C10 5.7 7.5 5 4 5v13c3.5 0 6 .7 8 2.2 2-1.5 4.5-2.2 8-2.2V5c-3.5 0-6 .7-8 2.2Z"/><path d="M12 7.2v13"/>',
    recettes: '<path d="M5.5 4v4c0 1.2.9 2 2 2s2-.8 2-2V4M7.5 4v16m9-16c-2 1.2-3 4.4-3 7v1h3m0-8v16"/>',
    arbre: '<path d="M12 21v-7.5"/><path d="m12 16-3-2.2M12 15l2.6-2"/><path d="M7.8 13.8a3.6 3.6 0 0 1-.9-6.9 5.2 5.2 0 0 1 10.2 0 3.6 3.6 0 0 1-.9 6.9Z"/>',
    voix: '<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M5.8 11.2a6.2 6.2 0 0 0 12.4 0"/><path d="M12 17.4V20.5M9.2 20.5h5.6"/>',
    archives: '<rect x="3.5" y="4.5" width="17" height="4.5" rx="1"/><path d="M5 9v10.5h14V9"/><path d="M10 13h4"/>',
    films: '<rect x="4.5" y="3.5" width="15" height="17" rx="1.5"/><path d="M8.5 3.5v17M15.5 3.5v17M4.5 8h4M4.5 12h4M4.5 16h4M15.5 8h4M15.5 12h4M15.5 16h4"/>',
    recherche: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m14.5 14.5 4.5 4.5"/>',
    administration: '<path d="M12 3.5c-2 1.5-4.4 2.5-7 3v5c0 4.4 2.7 7.7 7 9.5 4.3-1.8 7-5.1 7-9.5v-5c-2.6-.5-5-1.5-7-3Z"/><path d="m9 12 2 2 4-4"/>',
    famille: '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/><path d="M12 14.5v2.5"/>',
    participer: '<path d="M4.5 19.5 5.6 15 15.8 4.8a2 2 0 0 1 2.9 2.9L8.5 17.9Z"/><path d="m14.2 6.4 2.9 2.9"/><path d="M12 19.5h7.5"/>',
    question: '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-6l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5Z"/><path d="M10 9.2a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.3M12 14.3v.1"/>',
    propositions: '<path d="M6.5 3.5h7.5l4 4v13h-11.5Z"/><path d="M14 3.5v4h4"/><path d="m9.5 14.2 2 2 3.6-4"/>',
    // « Les fils tissés », choisie par Samuel (23/12/2026) : deux fils croisés, flèches vers le haut. Pas de cœur, réservé aux favoris.
    "au-fil": { boite: "0 0 24 24", trait: 1.6, dessin: '<g transform="rotate(-90 12 12)"><path d="M3 7h2c6 0 6 10 12 10h4M3 17h2c2.3 0 3.6-1.2 4.6-2.7M12.4 9.7c1-1.5 2.3-2.7 4.6-2.7h4M18 4l3 3-3 3M18 14l3 3-3 3"/></g>' },
    favori: '<path d="M12 20s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 8.8 5.5c1.4 0 2.6.8 3.2 2 .6-1.2 1.8-2 3.2-2a4.2 4.2 0 0 1 4.3 4.2C19.5 15.4 12 20 12 20Z"/>',
    soleil: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
    lune: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7Z"/>',
    melanger: '<path d="M4 7h3c4 0 5 10 9.5 10H20M4 17h3c1.7 0 2.8-1.7 3.8-3.7M13 9.2C14 7.9 15 7 16.5 7H20"/><path d="m17.5 4.5 2.5 2.5-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
    diaporama: '<rect x="3.5" y="5" width="17" height="12" rx="1.5"/><path d="m10.5 8.3 4 2.7-4 2.7ZM9 20h6"/>',
    oeil: '<path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.6"/>',
    tout: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    fermer: '<path d="m6 6 12 12M18 6 6 18"/>',
    tele: '<path d="M6.5 17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-1.5"/><path d="m12 14 5 6H7z"/>',
    calendrier: '<rect x="4" y="5.5" width="16" height="14" rx="1.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    lieu: '<path d="M12 20.5s-6-5.6-6-10.5a6 6 0 0 1 12 0c0 4.9-6 10.5-6 10.5Z"/><circle cx="12" cy="10" r="2.2"/>',
    visage: '<circle cx="12" cy="9" r="3.5"/><path d="M5.5 19.5c1-3.3 3.6-5 6.5-5s5.5 1.7 6.5 5"/>',
    lecture: '<path d="M8 5.5v13l10.5-6.5z"/>',
    "recule-10": '<path d="M8.2 5.2A8 8 0 1 1 4 12.5"/><path d="M8.6 2.4 8 5.4l3 .8"/><text x="12.2" y="15.6" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor" stroke="none">10</text>',
    "avance-10": '<path d="M15.8 5.2A8 8 0 1 0 20 12.5"/><path d="m15.4 2.4.6 3-3 .8"/><text x="11.8" y="15.6" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor" stroke="none">10</text>',
    plus: '<path d="M5.5 12h.01M12 12h.01M18.5 12h.01" stroke-width="3"/>',
    pause: '<path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z"/>',
    filtres: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
  };

  function icone(id) {
    var span = document.createElement("span");
    span.className = "icone";
    span.setAttribute("aria-hidden", "true");
    var i = typeof ICONES[id] === "string" ? { boite: "0 0 24 24", trait: 1.5, dessin: ICONES[id] } : ICONES[id];
    span.innerHTML = '<svg viewBox="' + i.boite + '" fill="none" stroke="currentColor" stroke-width="' + i.trait + '" stroke-linecap="round" stroke-linejoin="round">' + i.dessin + "</svg>";
    return span;
  }

  var racine = document.body.getAttribute("data-racine") || "";
  var page = document.body.getAttribute("data-page") || "";
  // La page des corrections compte pour « Mes propositions » quand elle les affiche, sinon pour « Participer »
  function pageActive() {
    return page === "corrections" ? (location.hash === "#miennes" ? "propositions" : "participer") : page;
  }
  var nav = document.querySelector("[data-nav]");
  if (!nav) return;
  var bandeau = nav.closest(".bandeau");

  if (page === "accueil") {
    var lienRecherche = document.querySelector("[data-lien-recherche]");
    if (lienRecherche && RECHERCHE_DISPONIBLE) lienRecherche.hidden = false;
    var lienFil = document.querySelector("[data-lien-au-fil]");
    if (lienFil && FIL_DISPONIBLE) lienFil.hidden = false;
    document.querySelectorAll(".accueil [data-icone]").forEach(function (lien) {
      lien.prepend(icone(lien.getAttribute("data-icone")));
    });
  }

  // ---------- Retour et repères (T-00060 et T-00069) : un socle commun à toutes les rubriques
  // 1. Une fenêtre ouverte (photo, film, recette, « Tout le site ») ajoute une étape à l'historique : la touche
  //    Retour, ou le glissement du doigt, la referme au lieu de quitter la rubrique.
  // 2. Chaque étape de l'historique a sa clé ; sous cette clé, la page garde ses filtres et sa position.
  // 3. Le menu rouvre une rubrique où on l'avait laissée ; toucher la rubrique où l'on est la reprend du début.
  // Tout reste dans cet onglet (sessionStorage), au plus DUREE_REPERES après la dernière consultation.
  var CLE_REPERES = "memoires-reperes", CLE_ARRIVEE = "memoires-arrivee";
  var DUREE_REPERES = 6 * 3600 * 1000, MAX_REPERES = 40;
  var fenetres = {}, memoirePage = null, retourEnCours = false, apresRetour = null;

  function lireSession(cle) { try { return JSON.parse(sessionStorage.getItem(cle) || "null"); } catch (e) { return null; } }
  function ecrireSession(cle, valeur) { try { sessionStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) { /* sans mémoire */ } }
  // Cloudflare sert « films/index.html » à l'adresse « films/ » : les deux désignent la même page
  function chemin(adresse) { return adresse.replace(/index\.html$/, "").replace(/\.html$/, ""); }
  function etape() { var e = history.state; return e && typeof e === "object" ? e : {}; }
  function nouvelleCle() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  // Change l'étape en cours, ou en ajoute une ; l'adresse ne change que si elle est donnée
  function noterEtape(ajouts, adresse, nouvelle) {
    try {
      history[nouvelle ? "pushState" : "replaceState"](Object.assign({}, etape(), ajouts), "", adresse == null ? location.href : adresse || location.pathname);
      return true;
    } catch (e) { return false; /* cadre restreint : la page marche sans historique */ }
  }
  function avancer(adresse, ajouts) {
    retenirPage(cleEtape);
    var cle = nouvelleCle(), e = etape();
    if (!noterEtape(Object.assign({ cle: cle, fil: e.fil ? e.fil + 1 : 0, fenetres: [], directe: false }, ajouts), adresse, true)) return false;
    cleEtape = cle;
    return true;
  }

  // D'où vient-on ? Le menu et le fil laissent un mot, lu une seule fois par la page suivante
  var arrivee = lireSession(CLE_ARRIVEE) || {};
  try { sessionStorage.removeItem(CLE_ARRIVEE); } catch (e) { /* rien */ }
  if (Date.now() - arrivee.le > 60000 || arrivee.chemin !== chemin(location.pathname)) arrivee = {};
  function annoncer(lienSuivi, genre) { ecrireSession(CLE_ARRIVEE, { le: Date.now(), chemin: chemin(lienSuivi.pathname), genre: genre }); }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
    if (page === "au-fil" && a.closest("#fil")) annoncer(a, "fil");
    else if (a.matches(".barre-onglets a, .bandeau__menu a, .tout-le-site a, .accueil [data-icone], [data-lien-au-fil]")) {
      if (a.getAttribute("aria-current") !== "page") annoncer(a, "menu");
      else if (page === "au-fil") { e.preventDefault(); window.scrollTo(0, 0); }   // « Mélanger » donne un nouveau fil
    }
  }, true);

  function reperes() { var r = lireSession(CLE_REPERES) || {}; return { etapes: r.etapes || {}, pages: r.pages || {} }; }
  function valable(g) { return g && Date.now() - g.le < DUREE_REPERES ? g : null; }
  var cleEtape = etape().cle, repereArrivee = null;
  if (cleEtape) repereArrivee = valable(reperes().etapes[cleEtape]);   // Retour, Suivant ou page rechargée
  else {
    cleEtape = nouvelleCle();
    var adresseReprise = null;
    if (arrivee.genre === "menu" && !location.search && !location.hash) {
      repereArrivee = valable(reperes().pages[chemin(location.pathname)]);
      // Les films s'ouvrent toujours sur « Tous les films » (demande de Samuel du 7/12/2026) : pas d'album retrouvé
      if (repereArrivee && page === "films" && repereArrivee.recherche) repereArrivee = null;
      if (repereArrivee && repereArrivee.recherche) adresseReprise = location.pathname + repereArrivee.recherche;
    }
    noterEtape({ cle: cleEtape, fil: arrivee.genre === "fil" ? 1 : 0 }, adresseReprise);
  }

  // Une page qui retient sa place : { cartes: sélecteur, lire: fonction, revenir: fonction(repère) }.
  // La position se retrouve par la carte qui était en haut de l'écran : les images pas encore chargées ne la décalent pas.
  function retenirPage(cle) {
    if (!memoirePage) return;
    var r = reperes(), rang = -1, ecart = 0;
    if (window.scrollY > 0) Array.prototype.some.call(document.querySelectorAll(memoirePage.cartes), function (c, i) {
      var b = c.getBoundingClientRect();
      if (!b.height || b.bottom <= 0) return false;
      rang = i; ecart = b.top;
      return true;
    });
    var g = { le: Date.now(), y: window.scrollY, rang: rang, ecart: ecart, page: memoirePage.lire ? memoirePage.lire() : null };
    r.etapes[cle] = g;
    if (!etape().fil && cle === etape().cle) r.pages[chemin(location.pathname)] = Object.assign({ recherche: location.search }, g);
    var cles = Object.keys(r.etapes).sort(function (a, b) { return r.etapes[b].le - r.etapes[a].le; });
    cles.slice(MAX_REPERES).forEach(function (c) { delete r.etapes[c]; });
    ecrireSession(CLE_REPERES, r);
  }
  var arreterReplacement = null;
  function replacer(g) {
    if (arreterReplacement) arreterReplacement();
    if (!g) return;
    function viser() {
      var c = g.rang >= 0 && document.querySelectorAll(memoirePage.cartes)[g.rang];
      var y = Math.max(0, c ? window.scrollY + c.getBoundingClientRect().top - g.ecart : g.y);
      if (Math.abs(y - window.scrollY) > 1) window.scrollTo(0, y);
    }
    // Les images arrivent au fil de l'eau : on recale pendant deux secondes, sauf si la personne prend la main
    var gestes = ["touchstart", "wheel", "keydown", "pointerdown"], minuterie = setInterval(viser, 120), fin = setTimeout(arreter, 2000);
    function arreter() {
      clearInterval(minuterie); clearTimeout(fin);
      gestes.forEach(function (t) { window.removeEventListener(t, arreter, true); });
      arreterReplacement = null;
    }
    arreterReplacement = arreter;
    gestes.forEach(function (t) { window.addEventListener(t, arreter, true); });
    viser();
  }
  function suivrePage(o) {
    memoirePage = o;
    try { history.scrollRestoration = "manual"; } catch (e) { /* navigateur ancien */ }
    replacer(repereArrivee);
    window.addEventListener("pagehide", function () { retenirPage(cleEtape); });
    // Safari garde la page entière en mémoire mais, position « manuelle », la rend tout en haut
    window.addEventListener("pageshow", function (e) { if (e.persisted) replacer(valable(reperes().etapes[cleEtape])); });
    document.addEventListener("visibilitychange", function () { if (document.hidden) retenirPage(cleEtape); });
  }

  // Une fenêtre refermée par Retour. o : { ouverte, fermer, bouton (« Fermer »), rouvrir (facultatif) }
  function fenetre(id, o) {
    var titre = o.bouton && { texte: o.bouton.textContent, aria: o.bouton.getAttribute("aria-label") };
    function versLeFil() { var e = etape(); return e.directe && e.fil === 1 && (e.fenetres || []).length === 1; }
    if (o.bouton) o.bouton.addEventListener("click", function (e) {
      if (!versLeFil()) return;
      e.stopImmediatePropagation();
      retourAuFil();
    }, true);
    var f = {
      ouverte: o.ouverte, fermer: o.fermer, rouvrir: o.rouvrir,
      // À appeler juste avant d'ouvrir, et à chaque changement de contenu. « directe » : la page vient de s'ouvrir
      // sur ce contenu (lien d'une autre page), Retour doit donc ramener à cette autre page.
      ouvrir: function (adresse, directe) {
        if (retourEnCours) { apresRetour = function () { f.ouvrir(adresse, directe); }; return; }
        var pile = etape().fenetres || [];
        if (pile.indexOf(id) >= 0) noterEtape({}, adresse);
        else if (directe && !pile.length) noterEtape({ fenetres: [id], directe: true }, adresse);
        else avancer(adresse, { fenetres: pile.concat(id), directe: etape().directe && pile.length > 0 });
        if (o.bouton) {
          var fil = versLeFil();
          o.bouton.parentNode.parentNode.classList.toggle("depuis-fil", fil);
          o.bouton.textContent = fil ? "Retour au fil" : titre.texte;
          if (fil) o.bouton.removeAttribute("aria-label"); else if (titre.aria) o.bouton.setAttribute("aria-label", titre.aria);
        }
      },
      // À appeler quand elle vient d'être refermée, quelle qu'en soit la façon
      fermee: function () {
        apresRetour = null;
        var pile = etape().fenetres || [];
        if (retourEnCours || pile[pile.length - 1] !== id) return;
        if (pile.length === 1 && etape().directe) { noterEtape({ fenetres: [], directe: false }, location.pathname + location.search); return; }
        retourEnCours = true;
        setTimeout(function () { retourEnCours = false; }, 1000);
        history.back();
      }
    };
    fenetres[id] = f;
    return f;
  }
  window.addEventListener("popstate", function () {
    retourEnCours = false;
    var e = etape();
    if (e.cle !== cleEtape) retenirPage(cleEtape);
    if (!e.cle) noterEtape({ cle: nouvelleCle() });   // ancre suivie dans la page
    cleEtape = etape().cle;
    var pile = e.fenetres || [];
    var g = valable(reperes().etapes[cleEtape]);
    if (memoirePage && memoirePage.revenir && memoirePage.revenir(g)) replacer(g);
    Object.keys(fenetres).forEach(function (id) {
      if (pile.indexOf(id) < 0) { if (fenetres[id].ouverte()) fenetres[id].fermer(); }
      else if (!fenetres[id].ouverte() && fenetres[id].rouvrir) fenetres[id].rouvrir();
    });
    if (apresRetour) { var suite = apresRetour; apresRetour = null; suite(); }
  });

  // « Retour au fil » : présent tant qu'on n'a pas quitté la page ouverte depuis le fil
  function retourAuFil() {
    if (etape().fil) history.go(-etape().fil); else location.href = racine + "au-fil/index.html";
  }
  if (etape().fil) {
    var boutonFil = document.createElement("button");
    boutonFil.type = "button";
    boutonFil.className = "repere repere--fil";
    boutonFil.appendChild(icone("au-fil"));
    boutonFil.appendChild(document.createTextNode("Retour au fil"));
    boutonFil.addEventListener("click", retourAuFil);
    document.body.appendChild(boutonFil);
    document.body.classList.add("avec-repere");
  }
  // « Revenir en haut », après trois hauteurs d'écran (pages qui le demandent)
  function revenirEnHaut() {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "repere repere--haut";
    b.textContent = "Revenir en haut";
    b.hidden = true;
    b.addEventListener("click", function () {
      if (arreterReplacement) arreterReplacement();
      window.scrollTo(0, 0);   // d'un coup : un défilement animé sur des centaines de photos les chargerait toutes
      var titre = document.querySelector("h1");
      if (titre) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
    });
    document.body.appendChild(b);
    window.addEventListener("scroll", function () { b.hidden = window.scrollY < 3 * window.innerHeight; }, { passive: true });
  }

  function lien(r, classe) {
    var a = document.createElement("a");
    a.href = /^(https?:)?\//.test(r.chemin) ? r.chemin : racine + r.chemin;
    if (classe) a.className = classe;
    a.appendChild(icone(r.icone || r.id));
    var titre = document.createElement("span");
    titre.className = "titre-long";
    titre.textContent = r.titre;
    a.appendChild(titre);
    if (r.court) {
      var court = document.createElement("span");
      court.className = "titre-court";
      court.textContent = r.court;
      a.appendChild(court);
    }
    a.setAttribute("data-rubrique", r.id);
    if (r.id === pageActive()) a.setAttribute("aria-current", "page");
    return a;
  }
  function entree(r, classe) {
    var li = document.createElement("li");
    if (classe) li.className = classe;
    li.appendChild(lien(r));
    return li;
  }

  // Outils : participer, ses propositions, la recherche, puis la sortie (déconnexion ou espace famille)
  var OUTILS = [{ id: "participer", titre: "Participer", chemin: "participer/index.html" }];
  if (RECHERCHE_DISPONIBLE) OUTILS.unshift({ id: "favoris", icone: "favori", titre: "Favoris", chemin: "favoris/index.html" });
  if (ESPACE_FAMILLE) OUTILS.push({ id: "questions", icone: "question", titre: "Questions à la famille", chemin: "questions/index.html" });
  if (ESPACE_FAMILLE) OUTILS.push({ id: "propositions", titre: "Mes propositions", chemin: "participer/corrections.html#miennes" });
  if (ESPACE_FAMILLE) OUTILS.push({ id: "connecter", icone: "tele", titre: "Sur la télé", chemin: "connecter/index.html" });
  var SORTIE = ESPACE_FAMILLE ? { id: "deconnexion", icone: "famille", titre: "Se déconnecter", chemin: "/cdn-cgi/access/logout" }
    : ADRESSE_ESPACE_FAMILLE ? { id: "espace", icone: "famille", titre: "Espace famille", chemin: ADRESSE_ESPACE_FAMILLE } : null;

  // 1. Menu complet (ordinateur) : les rubriques sur une ligne, sous le nom du site
  var liste = document.createElement("ul");
  liste.id = "menu-principal";
  RUBRIQUES.forEach(function (r) { liste.appendChild(entree(r, r.fil ? "menu-fil" : "")); });
  nav.textContent = "";
  nav.classList.add("bandeau__menu");
  nav.appendChild(liste);

  // 2. Outils du haut (ordinateur) : participer, propositions, sortie
  var outils = document.createElement("div");
  outils.className = "bandeau__outils";
  var listeOutils = document.createElement("ul");
  listeOutils.className = "bandeau__liens";
  OUTILS.concat(SORTIE ? [SORTIE] : []).forEach(function (o) { listeOutils.appendChild(entree(o, o === SORTIE ? "lien-espace" : "")); });
  outils.appendChild(listeOutils);

  // 3. Barre du bas (tablette et téléphone) et panneau « Tout le site »
  var barre = document.createElement("nav");
  barre.className = "barre-onglets";
  barre.setAttribute("aria-label", "Rubriques principales");
  var listeBarre = document.createElement("ul");
  RUBRIQUES.filter(function (r) { return r.barre; }).forEach(function (r) {
    listeBarre.appendChild(entree(r, ""));
  });
  var liTout = document.createElement("li");
  var boutonTout = document.createElement("button");
  boutonTout.type = "button";
  boutonTout.setAttribute("aria-expanded", "false");
  boutonTout.setAttribute("aria-controls", "tout-le-site");
  boutonTout.appendChild(icone("tout"));
  var titreTout = document.createElement("span");
  titreTout.className = "titre-long";
  titreTout.textContent = "Tout le site";
  boutonTout.appendChild(titreTout);
  liTout.appendChild(boutonTout);
  listeBarre.appendChild(liTout);
  barre.appendChild(listeBarre);

  var panneau = document.createElement("div");
  panneau.className = "tout-le-site";
  panneau.id = "tout-le-site";
  panneau.setAttribute("role", "dialog");
  panneau.setAttribute("aria-modal", "true");
  panneau.setAttribute("aria-labelledby", "tout-le-site-titre");
  panneau.hidden = true;
  var tetePanneau = document.createElement("div");
  tetePanneau.className = "tout-le-site__tete";
  var titrePanneau = document.createElement("h2");
  titrePanneau.id = "tout-le-site-titre";
  titrePanneau.textContent = "Tout le site";
  var fermerPanneau = document.createElement("button");
  fermerPanneau.type = "button";
  fermerPanneau.className = "tout-le-site__fermer";
  fermerPanneau.appendChild(icone("fermer"));
  fermerPanneau.appendChild(document.createTextNode("Fermer"));
  tetePanneau.appendChild(titrePanneau);
  tetePanneau.appendChild(fermerPanneau);
  panneau.appendChild(tetePanneau);
  var listePanneau = document.createElement("ul");
  listePanneau.className = "tout-le-site__liste";
  RUBRIQUES.forEach(function (r) {
    if (r.id !== "livre") { listePanneau.appendChild(entree({ id: r.id, titre: r.titre, chemin: r.chemin })); return; }
    LIVRES.forEach(function (l) {
      var li = entree({ id: "livre", titre: l.titre, chemin: l.chemin });
      if (l.id !== livreOuvert) li.firstChild.removeAttribute("aria-current");
      listePanneau.appendChild(li);
    });
  });
  if (RECHERCHE_DISPONIBLE) listePanneau.appendChild(entree({ id: "recherche", titre: "Rechercher dans le site", chemin: "recherche/index.html" }));
  panneau.appendChild(listePanneau);
  var titreOutils = document.createElement("h3");
  titreOutils.textContent = "Participer et compte";
  panneau.appendChild(titreOutils);
  var listePanneauOutils = document.createElement("ul");
  listePanneauOutils.className = "tout-le-site__liste tout-le-site__liste--outils";
  OUTILS.concat(SORTIE ? [SORTIE] : []).forEach(function (o) { listePanneauOutils.appendChild(entree(o, o === SORTIE ? "lien-espace" : "")); });
  panneau.appendChild(listePanneauOutils);
  // Affichage : le même choix que le bouton soleil / lune, écrit en toutes lettres
  if (window.THEME) {
    var titreAffichage = document.createElement("h3"), choixTheme = document.createElement("div");
    titreAffichage.id = "tout-le-site-affichage";
    titreAffichage.textContent = "Affichage";
    choixTheme.className = "tout-le-site__themes";
    choixTheme.setAttribute("role", "group");
    choixTheme.setAttribute("aria-labelledby", titreAffichage.id);
    var boutonsTheme = [["sombre", "Thème sombre", "lune"], ["clair", "Thème clair", "soleil"]].map(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.appendChild(icone(t[2]));
      b.appendChild(document.createTextNode(t[1]));
      b.addEventListener("click", function () { window.THEME.changer(t[0]); });
      choixTheme.appendChild(b);
      return { theme: t[0], bouton: b };
    });
    var majThemes = function () {
      boutonsTheme.forEach(function (x) { x.bouton.setAttribute("aria-pressed", String(x.theme === window.THEME.actuel())); });
    };
    majThemes();
    document.addEventListener("memoires-theme", majThemes);
    panneau.appendChild(titreAffichage);
    panneau.appendChild(choixTheme);
  }

  document.body.appendChild(barre);
  document.body.appendChild(panneau);
  document.body.classList.add("avec-barre");

  var dernierFocus = null;
  var etapePanneau = fenetre("tout-le-site", { ouverte: function () { return !panneau.hidden; }, fermer: fermer });
  function ouvrirPanneau() {
    etapePanneau.ouvrir();
    dernierFocus = document.activeElement;
    panneau.hidden = false;
    boutonTout.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("panneau-ouvert");
    fermerPanneau.focus();
  }
  function cacherPanneau() {
    panneau.hidden = true;
    boutonTout.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("panneau-ouvert");
  }
  function fermer() {
    if (panneau.hidden) return;
    cacherPanneau();
    if (dernierFocus && dernierFocus.focus) dernierFocus.focus();
    etapePanneau.fermee();
  }
  // La page choisie prend la place du panneau dans l'historique : Retour ramène à la page d'avant, panneau fermé
  panneau.addEventListener("click", function (e) {
    var a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || (etape().fenetres || []).indexOf("tout-le-site") < 0) return;
    e.preventDefault();
    if (a.href.split("#")[0] === location.href.split("#")[0] && a.hash) fermer();
    if (ecoute.aller(a.href, true)) { cacherPanneau(); return; }
    location.replace(a.href);
  });
  boutonTout.addEventListener("click", function () { if (panneau.hidden) ouvrirPanneau(); else fermer(); });
  fermerPanneau.addEventListener("click", fermer);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fermer(); });
  // Un panneau resté ouvert ne doit pas réapparaître au retour sur la page (bouton Précédent)
  window.addEventListener("pageshow", function (e) { if (e.persisted) fermer(); });

  // Rubrique en cours après un changement d'affichage sans rechargement (page des corrections)
  function marquerRubrique() {
    Array.prototype.forEach.call(document.querySelectorAll("a[data-rubrique]"), function (a) {
      if (a.getAttribute("data-rubrique") === pageActive()) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  // Bouton « Demander un accès » de l’accueil et des pages de rubrique publiques
  if (INSCRIPTIONS_OUVERTES && !ESPACE_FAMILLE) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-lien-inscription]"), function (n) { n.hidden = false; });
  }
  if (ESPACE_FAMILLE) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-lien-public]"), function (n) { n.remove(); });
  }

  // Le navigateur de Samsung n'installe un site comme application, sans barre d'adresse, que s'il a un service worker.
  // Celui-ci ne garde rien (outils/preparer_espace_famille.py). iPhone, iPad et ordinateur n'en ont pas besoin.
  if (ESPACE_FAMILLE && "serviceWorker" in navigator && /Android/.test(navigator.userAgent)) {
    navigator.serviceWorker.register("/service-worker.js").catch(function () { /* le site marche sans */ });
  }

  // Journal des visites (dates et heures seulement, conservées douze mois) : au plus un signal
  // toutes les deux minutes par onglet ; le serveur regroupe les pages d'une même visite.
  if (ESPACE_FAMILLE && location.protocol === "https:" && navigator.sendBeacon) {
    try {
      var dernierSignal = Number(sessionStorage.getItem("memoires-visite") || 0);
      if (Date.now() - dernierSignal > 120000) {
        navigator.sendBeacon("/api/membres/visite", new Blob([""], { type: "text/plain" }));
        sessionStorage.setItem("memoires-visite", String(Date.now()));
      }
    } catch (e) { /* stockage indisponible : pas de signal */ }
  }

  // Rôle de la personne connectée, dit par le serveur (/api/corrections/etat). Il ne change presque jamais :
  // la réponse est gardée dix minutes pour l'onglet, au lieu d'une demande à chaque page. Il ne sert qu'à
  // montrer ou cacher des boutons : chaque donnée réservée reste vérifiée par le serveur.
  var CLE_ETAT = "memoires-etat", etatEnCours = null;
  function etatMembre() {
    if (etatEnCours) return etatEnCours;
    if (!ESPACE_FAMILLE || !/^https?:$/.test(location.protocol) || !window.fetch) return (etatEnCours = Promise.resolve({}));
    try {
      var garde = JSON.parse(sessionStorage.getItem(CLE_ETAT) || "null");
      if (garde && Date.now() - garde.le < 600000) return (etatEnCours = Promise.resolve(garde.etat));
    } catch (e) { /* pas de mémoire : on demande */ }
    return (etatEnCours = window.fetch("/api/corrections/etat", { credentials: "same-origin", cache: "no-store", redirect: "error" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (e) {
        var etat = { responsable: e.responsable === true, apercu: e.apercu === true };
        if (e.email) try { sessionStorage.setItem(CLE_ETAT, JSON.stringify({ le: Date.now(), etat: etat })); } catch (x) { /* rien */ }
        return etat;
      }).catch(function () { etatEnCours = null; return {}; }));
  }
  function oublierSession() {
    try { [CLE_ETAT, "memoires-favoris"].forEach(function (c) { sessionStorage.removeItem(c); }); } catch (e) { /* rien */ }
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[data-rubrique="deconnexion"]');
    if (a) { oublierSession(); document.cookie = "memoires-apercu=; Path=/; Max-Age=0; Secure; SameSite=Lax"; }
  });
  // « Voir comme un membre » (administration) : un cookie de session que le serveur lit pour retirer les droits
  // d'administration et refuser tout envoi. Le bandeau ramène à l'administration, sans se déconnecter.
  function apercu(oui) {
    oublierSession();
    document.cookie = "memoires-apercu=" + (oui ? "1; Path=/; Secure; SameSite=Lax" : "; Path=/; Max-Age=0; Secure; SameSite=Lax");
    window.top.location.href = new URL(racine + (oui ? "index.html" : "administration/"), location.href).href;
  }
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-voir-comme-membre]")) apercu(true); });
  if (/(?:^|;\s*)memoires-apercu=1(?:;|$)/.test(document.cookie)) etatMembre().then(function (etat) {
    if (!etat.apercu) return;
    var bande = document.createElement("div"), retour = document.createElement("button"), texte = document.createElement("span");
    bande.className = "apercu-membre";
    bande.setAttribute("role", "status");
    texte.textContent = "Vous voyez le site comme un membre, en consultation seulement.";
    retour.type = "button";
    retour.textContent = "Revenir à l’administration";
    retour.addEventListener("click", function () { apercu(false); });
    bande.appendChild(texte); bande.appendChild(retour);
    document.body.insertBefore(bande, document.body.firstChild);
  });

  // Administration : seulement pour le responsable (vérifié par le serveur), dans les outils et le panneau
  if (ESPACE_FAMILLE) {
    var admin = { id: "administration", titre: "Administration", chemin: "administration/" };
    var entreesAdmin = [entree(admin), entree(admin)];
    var pageCachee = false;
    var verifierMenuAdmin = function () {
      etatMembre().then(function (etat) {
        if (!pageCachee && etat.responsable === true) {
          listeOutils.insertBefore(entreesAdmin[0], listeOutils.querySelector(".lien-espace"));
          listePanneauOutils.insertBefore(entreesAdmin[1], listePanneauOutils.querySelector(".lien-espace"));
        }
      });
    };
    verifierMenuAdmin();
    window.addEventListener("pagehide", function () {
      pageCachee = true;
      entreesAdmin.forEach(function (n) { n.remove(); });
    });
    window.addEventListener("pageshow", function (e) {
      pageCachee = false;
      if (e.persisted) { etatEnCours = null; verifierMenuAdmin(); }
    });
  }

  // Ligne du haut : le nom du site, puis la recherche, A− / A+ et les outils
  var nomSite = document.querySelector(".bandeau__nom");
  var haut = document.createElement("div");
  haut.className = "bandeau__haut";
  if (bandeau) {
    bandeau.insertBefore(haut, bandeau.firstChild);
    if (nomSite) haut.appendChild(nomSite);
    haut.appendChild(outils);
  }

  // Recherche : champ complet sur ordinateur, bouton « Chercher » sur tablette et téléphone
  if (bandeau && RECHERCHE_DISPONIBLE && page !== "recherche") {
    var recherche = document.createElement("form");
    var champ = document.createElement("input");
    var lancer = document.createElement("button");
    var adresseRecherche = racine + "recherche/index.html";
    recherche.className = "recherche-bandeau";
    recherche.action = adresseRecherche;
    recherche.setAttribute("role", "search");
    recherche.setAttribute("aria-label", "Recherche dans l’espace famille");
    champ.type = "search";
    champ.placeholder = "Rechercher dans le site";
    champ.maxLength = 160;
    champ.autocomplete = "off";
    champ.spellcheck = false;
    champ.setAttribute("aria-label", champ.placeholder);
    lancer.type = "submit";
    lancer.setAttribute("aria-label", "Ouvrir la recherche générale");
    lancer.appendChild(icone("recherche"));
    recherche.appendChild(champ);
    recherche.appendChild(lancer);
    recherche.addEventListener("submit", function (evenement) {
      evenement.preventDefault();
      var termes = champ.value.trim();
      var adresse = adresseRecherche + (termes ? "#" + new URLSearchParams({ q: termes }) : "");
      if (!ecoute.aller(adresse, false)) location.href = adresse;
    });
    bandeau.classList.add("bandeau--recherche");
    outils.insertBefore(recherche, outils.firstChild);
    var chercher = document.createElement("a");
    chercher.className = "bandeau__chercher";
    chercher.href = adresseRecherche;
    chercher.appendChild(icone("recherche"));
    var motChercher = document.createElement("span");
    motChercher.className = "titre-long";
    motChercher.textContent = "Chercher";
    chercher.appendChild(motChercher);
    haut.appendChild(chercher);
  }

  // Dans l'espace famille, le nom du site porte la mention « Espace famille »
  if (ESPACE_FAMILLE && nomSite && !nomSite.querySelector(".mention-espace")) {
    var mention = document.createElement("span");
    mention.className = "mention-espace";
    mention.textContent = "Espace famille";
    nomSite.appendChild(mention);
  }

  // Boutons A− / A+ : dans les outils du haut sur ordinateur, à côté de « Chercher » sur tablette
  if (bandeau && !bandeau.querySelector(".lecture")) {
    var groupeLecture = document.createElement("div");
    groupeLecture.className = "lecture";
    groupeLecture.setAttribute("role", "group");
    groupeLecture.setAttribute("aria-label", "Taille du texte");
    var boutonsLecture = [["A−", "Réduire la taille du texte", -1], ["A+", "Agrandir la taille du texte", 1]].map(function (b) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = b[0];
      btn.title = b[1];
      btn.setAttribute("aria-label", b[1]);
      btn.setAttribute("data-taille", String(b[2]));
      btn.addEventListener("click", function () {
        tailleTexte = Math.min(TAILLES.length - 1, Math.max(0, tailleTexte + b[2]));
        appliquerTaille();
        etatBoutonsLecture();
        try {
          if (tailleTexte === TAILLE_NORMALE) localStorage.removeItem(CLE_LECTURE);
          else localStorage.setItem(CLE_LECTURE, String(TAILLES[tailleTexte]));
        } catch (e) { /* réglage valable pour cette page seulement */ }
      });
      groupeLecture.appendChild(btn);
      return btn;
    });
    var etatBoutonsLecture = function () {
      boutonsLecture[0].disabled = tailleTexte === 0;
      boutonsLecture[1].disabled = tailleTexte === TAILLES.length - 1;
      groupeLecture.setAttribute("data-taille", String(TAILLES[tailleTexte]));
    };
    etatBoutonsLecture();
    outils.insertBefore(groupeLecture, listeOutils);

    // Soleil / lune : le bouton montre le thème où il mène
    if (window.THEME) {
      var boutonTheme = document.createElement("button");
      boutonTheme.type = "button";
      boutonTheme.className = "bandeau__theme";
      var majTheme = function () {
        var clair = window.THEME.actuel() === "clair";
        boutonTheme.replaceChildren(icone(clair ? "lune" : "soleil"));
        boutonTheme.title = clair ? "Passer au thème sombre" : "Passer au thème clair";
        boutonTheme.setAttribute("aria-label", boutonTheme.title);
      };
      boutonTheme.addEventListener("click", function () {
        window.THEME.changer(window.THEME.actuel() === "clair" ? "sombre" : "clair");
      });
      document.addEventListener("memoires-theme", majTheme);
      majTheme();
      outils.insertBefore(boutonTheme, groupeLecture);
    }
  }

  // Une ombre légère sous la barre quand la page défile
  function ombre() { if (bandeau) bandeau.classList.toggle("defile", window.scrollY > 4); }
  window.addEventListener("scroll", ombre, { passive: true });
  ombre();

  function temps(s) {
    if (!isFinite(s) || s < 0) return "0:00";
    s = Math.floor(s);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  // Regarder un film sur la télévision (7/12/2026) : AirPlay (Apple TV, télévision compatible) avec Safari,
  // Chromecast avec Chrome. C'est la télévision qui lit le film, sans la session de la famille : la page
  // demande donc à /api/tele un lien daté et signé pour chaque film (functions/_lib/tele.js) et le donne
  // à la vidéo avant que le film commence (le bouton AirPlay du lecteur s'en sert aussi). Le bouton
  // « Regarder sur la télé » n'apparaît que si une télévision est disponible sur le réseau et que ce lien
  // existe : espace famille seulement, secret CLE_TELE réglé dans Cloudflare.
  var TELE = { liens: {}, expire: 0, attente: [], minuterie: 0 };
  function surLaTele(v) {
    return v.webkitCurrentPlaybackTargetIsWireless === true || !!(v.remote && v.remote.state === "connected");
  }
  // Clé du film dans R2 : prive/videos/<clé> ; le film de Toulouse (prive/films/1997-08-23-toulouse.mp4,
  // fichier de l'espace famille) a aussi sa copie dans R2 sous le même nom.
  function cleFilm(v) {
    var m = /(?:^|\/)prive\/(?:videos|films)\/([^?#\/]+\.(?:mp4|m4v))$/.exec(v.getAttribute("src") || "");
    return m ? decodeURIComponent(m[1]) : "";
  }
  // Donne à la vidéo son lien « télé », en gardant l'endroit où l'on en était
  function donnerLien(v) {
    var lien = TELE.liens[v._cleTele];
    if (!lien || v.getAttribute("src") === lien) return;
    var temps = v.currentTime, enCours = !v.paused;
    v.setAttribute("src", lien);
    if (temps || enCours) v.addEventListener("loadedmetadata", function () {
      if (temps) v.currentTime = temps;
      if (enCours) { var p = v.play(); if (p && p.catch) p.catch(function () { /* lecture refusée */ }); }
    }, { once: true });
  }
  function chargerLiensTele(tous) {
    var videos = tous ? Array.prototype.slice.call(document.querySelectorAll("video[data-film]")) : TELE.attente.splice(0);
    var cles = [];
    videos.forEach(function (v) { if (v._cleTele && cles.indexOf(v._cleTele) < 0 && (tous || !TELE.liens[v._cleTele])) cles.push(v._cleTele); });
    function appliquer() {
      videos.forEach(function (v) {
        if (v.paused && !v.currentTime && !surLaTele(v)) donnerLien(v);
        if (v._majTele) v._majTele();
      });
    }
    if (!cles.length) { appliquer(); return; }
    fetch("/api/tele?" + cles.slice(0, 200).map(function (c) { return "f=" + encodeURIComponent(c); }).join("&"), { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.liens) return;
        Object.keys(d.liens).forEach(function (c) { TELE.liens[c] = d.liens[c]; });
        TELE.expire = d.expire || 0;
        appliquer();
      })
      .catch(function () { /* pas de lien : le bouton reste caché */ });
  }
  function preparerTele(v) {
    if (v._tele || !ESPACE_FAMILLE || !window.fetch) return;
    var cle = cleFilm(v);
    if (!cle) return;
    v._tele = true;
    v._cleTele = cle;
    v.setAttribute("data-film", cle);
    v.setAttribute("x-webkit-airplay", "allow");
    var bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "bouton-tele";
    bouton.hidden = true;
    var texte = document.createElement("span");
    bouton.appendChild(icone("tele"));
    bouton.appendChild(texte);
    (v.closest(".ecran, .fil-carte__visuel") || v).insertAdjacentElement("afterend", bouton);
    var disponible = false;
    function maj() {
      var tele = surLaTele(v);
      bouton.hidden = !(disponible || tele) || !TELE.liens[cle];
      bouton.setAttribute("aria-pressed", String(tele));
      texte.textContent = tele ? "Sur la télé : changer ou arrêter" : "Regarder sur la télé";
    }
    v._majTele = maj;
    if (window.WebKitPlaybackTargetAvailabilityEvent) {
      v.addEventListener("webkitplaybacktargetavailabilitychanged", function (e) { disponible = e.availability === "available"; maj(); });
      v.addEventListener("webkitcurrentplaybacktargetiswirelesschanged", maj);
    } else if (v.remote && v.remote.watchAvailability) {
      v.remote.watchAvailability(function (oui) { disponible = oui; maj(); }).catch(function () { /* aucune télévision détectable ici */ });
      ["connecting", "connect", "disconnect"].forEach(function (t) { v.remote.addEventListener(t, maj); });
    }
    bouton.addEventListener("click", function () {
      donnerLien(v);   // dans le même geste : le choix de la télévision doit suivre l'appui
      if (v.webkitShowPlaybackTargetPicker) v.webkitShowPlaybackTargetPicker();
      else if (v.remote && v.remote.prompt) v.remote.prompt().catch(function () { /* choix annulé */ });
    });
    maj();
    TELE.attente.push(v);
    clearTimeout(TELE.minuterie);
    TELE.minuterie = setTimeout(function () { chargerLiensTele(false); }, 30);
  }
  // Liens valables 12 heures : au retour sur une page restée ouverte, on les renouvelle à temps
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && TELE.expire && TELE.expire * 1000 - Date.now() < 3600 * 1000) chargerLiensTele(true);
  });

  function ameliorerDans(noeud) {
    if (!noeud || noeud.nodeType !== 1) return;
    if (noeud.tagName === "VIDEO") preparerTele(noeud);
    else Array.prototype.forEach.call(noeud.querySelectorAll("video"), preparerTele);
  }
  ameliorerDans(document.body);
  if ("MutationObserver" in window) {
    new MutationObserver(function (mutations) {
      mutations.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, ameliorerDans); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  // Une seule lecture à la fois dans toute la page (voix et films)
  document.addEventListener("play", function (e) {
    Array.prototype.forEach.call(document.querySelectorAll("audio, video"), function (m) { if (m !== e.target && !m.paused) m.pause(); });
  }, true);

  // ---------- Le lecteur du bas, seul lecteur des enregistrements (Samuel, 25/12/2026 ; docs/ergonomie.md)
  // Une seule liste et un seul <audio>, dans la page du dessus : les enregistrements s'enchaînent, même écran verrouillé
  // (un iPhone refuserait de lancer seul un second <audio>). Chaque rubrique est une page à part : la quitter arrêterait
  // le son. Tant que le lecteur n'est pas fermé, la page suivante s'ouvre donc dans un cadre posé sur celle-ci. Retour
  // enlève le cadre. Lecteur fermé, le lien suivant remplace toute la page, comme d'habitude.
  function pochette(cadre, image) {   // photo de l'enregistrement, ou pictogramme
    cadre.replaceChildren(icone("voix"));
    if (!image) return;
    var img = document.createElement("img");
    img.alt = ""; img.loading = "lazy"; img.decoding = "async"; img.src = image;
    img.addEventListener("error", function () { img.remove(); });
    cadre.appendChild(img);
  }
  var ecoute = (function () {
    var PAS = 10;
    var liste = [], rang = -1, morceau = null, fini = false, erreur = false;
    var jeton = 0, copie = "", complet = false, cible = null, relance = false, dureeLue = 0, suivi = null, dernierEtat = "";
    var cadre = null, titreDePage = document.title, hauteur = 0;
    var parent_ = null;
    try { if (window.parent !== window && window.parent.SITE) parent_ = window.parent.SITE.ecoute || null; } catch (e) { /* cadre d'un autre site */ }

    function noeud(tag, classe, contenu) {
      var n = document.createElement(tag);
      n.className = "mini-lecteur" + classe;
      (contenu || []).forEach(function (c) { n.appendChild(c); });
      return n;
    }
    function bouton(classe, dessin, nom, action) {
      var b = noeud("button", "__bouton mini-lecteur__" + classe, [icone(dessin)]);
      b.type = "button";
      b.setAttribute("aria-label", nom);
      b.addEventListener("click", action);
      return b;
    }
    var son = document.createElement("audio"), image = noeud("span", "__pochette pochette");
    var titre = noeud("strong", "__titre"), detail = noeud("span", "__detail");
    var ecoulee = noeud("span", "__temps"), totale = noeud("span", "__temps mini-lecteur__temps--fin"), piste = noeud("input", "__piste");
    var jouer = bouton("jouer", "lecture", "Écouter", basculer);
    son.preload = "none";
    piste.type = "range"; piste.min = "0"; piste.max = "1000"; piste.step = "1"; piste.value = "0";
    piste.setAttribute("aria-label", "Position dans l’enregistrement");
    var boite = noeud("section", "", [
      image, noeud("div", "__textes", [titre, detail]),
      noeud("div", "__commandes", [
        ecoulee,
        bouton("recule", "recule-10", "Reculer de 10 secondes", function () { decaler(-PAS); }),
        jouer,
        bouton("avance", "avance-10", "Avancer de 10 secondes", function () { decaler(PAS); }),
        totale
      ]),
      bouton("fermer", "fermer", "Fermer le lecteur", fermerLecteur), piste, son
    ]);
    boite.hidden = true;
    boite.setAttribute("aria-label", "Lecteur audio");
    document.body.appendChild(boite);

    function marche() { return !!morceau && (!son.paused || relance); }
    function enCours() { return parent_ ? parent_.enCours() : marche(); }
    function actif() { return parent_ ? parent_.actif() : !!morceau; }   // en pause aussi, tant qu'on n'a pas fermé
    function etat() { return parent_ ? parent_.etat() : { id: morceau ? morceau.id : "", marche: marche() }; }

    // Durée du fichier, ou celle du catalogue (« 2:09 ») tant qu'il se charge : aucun appui sur ±10 s n'est perdu
    function dureeTotale() {
      if (isFinite(son.duration) && son.duration > 0) return son.duration;
      return morceau.duree.split(":").reduce(function (t, x) { return t * 60 + Number(x); }, 0) || dureeLue;
    }
    function majTemps() {
      if (!morceau) return;
      if (isFinite(son.duration) && son.duration > 0) dureeLue = son.duration;
      var d = dureeTotale(), ok = d > 0, t = cible != null ? cible : son.currentTime, p = ok ? Math.min(1, t / d) : 0;
      ecoulee.textContent = temps(t);
      totale.textContent = ok ? temps(d) : morceau.duree;
      piste.value = String(Math.round(p * 1000));
      piste.style.setProperty("--avance", (p * 100).toFixed(1) + "%");
      piste.setAttribute("aria-valuetext", ecoulee.textContent + " sur " + totale.textContent);
    }
    function maj() {
      boite.hidden = !morceau;
      if (morceau) {
        var m = marche();
        jouer.replaceChildren(icone(m ? "pause" : "lecture"));
        jouer.setAttribute("aria-label", m ? "Mettre en pause" : fini ? "Réécouter" : "Écouter");
        detail.textContent = erreur ? "Enregistrement indisponible pour le moment" : [morceau.detail, morceau.precision].filter(Boolean).join(" · ");
        majTemps();
      }
      var e = etat(), cle = e.id + " " + e.marche;
      if (cle !== dernierEtat) { dernierEtat = cle; propager(); }
    }
    // Les boutons d'écoute de la page ([data-ecoute]) disent ce qui joue, et le bas de page laisse la place du lecteur
    function marquer(b) {
      var e = etat(), ici = !!e.id && b.getAttribute("data-ecoute") === e.id;
      b.classList.toggle("choisi", ici);
      b.classList.toggle("en-lecture", ici && e.marche);
      if (ici) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
      b.setAttribute("aria-label", (ici && e.marche ? "Mettre en pause : " : "Écouter : ") + b.getAttribute("data-nom"));
    }
    function propager() {
      document.body.classList.toggle("avec-ecoute", actif());
      Array.prototype.forEach.call(document.querySelectorAll("[data-ecoute]"), marquer);
      try { if (cadre && cadre.contentWindow.SITE && cadre.contentWindow.SITE.ecoute) cadre.contentWindow.SITE.ecoute.propager(); } catch (e) { /* page en chargement */ }
    }

    function lire() {
      erreur = false;
      var p = son.play();
      if (p && p.catch) p.catch(maj);   // lecture refusée : le bouton reste sur « Écouter »
    }
    function charger(r, depuis) {
      var j = ++jeton;
      rang = r; morceau = liste[r]; fini = erreur = complet = relance = false; cible = null; dureeLue = 0;
      if (copie) { URL.revokeObjectURL(copie); copie = ""; }
      if (!suivi) { suivi = {}; reprise.suivre(son, "voix", suivi); }   // retenu sur cet appareil (« Reprendre » de l'accueil)
      suivi.id = morceau.id; suivi.titre = morceau.precision || morceau.titre;
      titre.textContent = morceau.titre;
      pochette(image, morceau.image);
      son.src = morceau.son;
      if (depuis) son.addEventListener("loadedmetadata", function () { if (j === jeton) sauter(depuis); }, { once: true });
      if (navigator.mediaSession && window.MediaMetadata) try {   // écran verrouillé
        navigator.mediaSession.metadata = new window.MediaMetadata({ title: morceau.titre, artist: [morceau.detail, morceau.precision].filter(Boolean).join(" · "),
          album: "La voix de Mamili", artwork: morceau.image ? [{ src: morceau.image }] : [] });
      } catch (e) { /* facultatif */ }
      lire();
      maj();
    }
    // Écouter un enregistrement (id) de cette liste ; les suivants s'enchaînent. Celui qui est déjà là : pause ou suite.
    function lancer(l, id) {
      l = l.map(function (m) {   // adresses complètes, et copie : la page qui demande peut disparaître
        return Object.assign({}, m, { son: new URL(m.son, location.href).href, image: m.image ? new URL(m.image, location.href).href : "" });
      });
      if (parent_) return parent_.lancer(l, id);
      if (morceau && morceau.id === id) return basculer();
      var r = l.map(function (m) { return m.id; }).indexOf(id);
      if (r < 0) return;
      liste = l;
      taireDessus();
      charger(r, reprise.position("voix", id));
    }
    function basculer() {
      if (!morceau) return;
      if (marche()) { relance = false; son.pause(); maj(); return; }
      if (erreur) return charger(rang);
      fini = false;
      taireDessus();
      lire();
    }
    function fermerLecteur() {
      relance = false; jeton++;
      son.pause();
      morceau = null; cible = null; liste = []; rang = -1;
      if (navigator.mediaSession) try { navigator.mediaSession.metadata = null; } catch (e) { /* facultatif */ }
      maj();
    }

    // Se déplacer dans l'enregistrement. Le serveur de l'espace famille ne sert pas les fichiers par morceaux : un MP3
    // n'y est donc pas « sautable ». Au premier déplacement, le fichier entier est chargé (un ou deux Mo) et lu depuis
    // la mémoire, où l'on peut aller partout.
    function sautable(t) {
      for (var i = 0; i < son.seekable.length; i++) if (t >= son.seekable.start(i) && t <= son.seekable.end(i)) return true;
      return false;
    }
    function decaler(s) { sauter((cible != null ? cible : son.currentTime) + s); }
    function sauter(t) {
      if (!morceau) return;
      var d = dureeTotale(), j = jeton;
      if (!(d > 0)) return;
      t = Math.min(d - 0.05, Math.max(0, t));
      fini = false;
      if (complet && cible != null) { cible = t; majTemps(); return; }   // fichier encore en chargement
      if (complet || sautable(t) || !window.fetch || !window.URL) { son.currentTime = t; majTemps(); return; }
      cible = t; complet = true;
      majTemps();
      window.fetch(morceau.son, { credentials: "same-origin" }).then(function (r) {
        return r.ok ? r.blob() : Promise.reject(new Error(String(r.status)));
      }).then(function (fichier) {
        if (j !== jeton) return;
        relance = !son.paused;
        copie = URL.createObjectURL(fichier);
        son.addEventListener("loadedmetadata", function () {
          if (j !== jeton) return;
          son.currentTime = cible;
          cible = null;
          if (relance) lire();
          maj();
        }, { once: true });
        son.preload = "auto";
        son.src = copie;
        if (!relance) son.load();
      }).catch(function () { if (j === jeton) { complet = false; son.currentTime = cible; cible = null; maj(); } });
    }
    piste.addEventListener("input", function () { sauter(Number(piste.value) / 1000 * dureeTotale()); });
    ["timeupdate", "loadedmetadata", "durationchange", "seeked"].forEach(function (t) { son.addEventListener(t, majTemps); });
    son.addEventListener("play", function () { relance = false; maj(); });
    son.addEventListener("pause", maj);
    son.addEventListener("error", function () { if (morceau) { erreur = true; relance = false; cible = null; maj(); } });
    son.addEventListener("ended", function () {
      if (!morceau) return;
      if (rang + 1 < liste.length) charger(rang + 1);
      else { fini = true; maj(); }
    });
    if (navigator.mediaSession && navigator.mediaSession.setActionHandler && !parent_) {   // mêmes commandes sur l'écran verrouillé
      [["play", function () { if (!marche()) basculer(); }], ["pause", function () { if (marche()) basculer(); }],
        ["seekbackward", function () { decaler(-PAS); }], ["seekforward", function () { decaler(PAS); }]].forEach(function (a) {
        try { navigator.mediaSession.setActionHandler(a[0], a[1]); } catch (e) { /* commande inconnue de ce navigateur */ }
      });
    }

    // Un film démarre : l'enregistrement se met en pause. Le livre raconté le remplace.
    function ceder(remplace) {
      if (parent_) return parent_.ceder(remplace);
      if (remplace) fermerLecteur(); else if (marche()) { relance = false; son.pause(); maj(); }
    }
    function taireDessus() {
      try {
        if (cadre) Array.prototype.forEach.call(cadre.contentWindow.document.querySelectorAll("video"), function (m) { m.pause(); });
      } catch (e) { /* page en chargement */ }
    }
    document.addEventListener("play", function (e) { if (e.target.tagName === "VIDEO") ceder(false); }, true);

    // ---------- Le cadre
    function inerte(oui) {
      Array.prototype.forEach.call(document.body.children, function (n) { if (n !== cadre && n !== boite && n.tagName !== "SCRIPT") n.inert = oui; });
      document.documentElement.classList.toggle("sous-cadre", oui);
    }
    function mesurerBas(doc) {   // marge du bas de l'iPhone : certains navigateurs la donnent à zéro dans un cadre
      var n = doc.createElement("div");
      n.style.cssText = "position:fixed;visibility:hidden;height:env(safe-area-inset-bottom)";
      doc.body.appendChild(n);
      var h = n.offsetHeight;
      n.remove();
      return h;
    }
    function poser(adresse) {
      titreDePage = document.title;
      hauteur = window.scrollY;
      cadre = document.createElement("iframe");
      cadre.className = "cadre-ecoute";
      cadre.title = "Page ouverte pendant l’écoute";
      cadre.setAttribute("allow", "autoplay; fullscreen; picture-in-picture; screen-wake-lock");
      cadre.setAttribute("allowfullscreen", "");
      cadre.src = adresse;
      cadre.addEventListener("load", function () {
        var w;
        try {
          w = cadre.contentWindow;
          if (!/^(https?|file):$/.test(w.location.protocol)) return;
          document.title = w.document.title;
          noterEtape({ ecoute: w.location.href });
          w.document.documentElement.style.setProperty("--bas-cadre", Math.max(0, mesurerBas(document) - mesurerBas(w.document)) + "px");
          w.focus();
        } catch (e) {   // page refusée dans un cadre (connexion expirée…) : elle prend toute la place
          if (cadre) location.replace(etape().ecoute || adresse);
          return;
        }
        propager();
      });
      document.body.appendChild(cadre);
      inerte(true);
      maj();
    }
    function enlever() {
      if (!cadre) return;
      inerte(false);
      cadre.remove();
      cadre = null;
      document.title = titreDePage;
      // Safari déplace la page du dessous quand une fenêtre s'ouvre dans le cadre : on la remet à sa place
      window.scrollTo(0, hauteur);
      requestAnimationFrame(function () { window.scrollTo(0, hauteur); });
      maj();
    }

    // Où mène un lien de cette page ? Tant que le lecteur n'est pas fermé, même en pause, la page suivante s'ouvre
    // dans le cadre. Rend vrai si le changement de page est pris en charge ici.
    // « remplacer » : l'étape en cours (panneau « Tout le site ») laisse sa place dans l'historique.
    function aller(adresse, remplacer) {
      var u = new URL(adresse, location.href);
      var page_ = /\.html$|\/$/.test(u.pathname) && u.origin === location.origin && !/\/(administration|cdn-cgi|tele|tv)\//.test(u.pathname);
      if (u.origin === location.origin && u.pathname === location.pathname && u.search === location.search && u.hash) return false;   // ancre de la page
      if (parent_) {   // déjà dans le cadre : il suit le lien ; lecteur fermé, ou page qui prend toute la place, on en sort
        if (page_ && parent_.actif()) return false;
        window.top.location.href = u.href;
        return true;
      }
      if (!actif()) return false;
      if (u.origin === location.origin && !u.hash && !u.search && chemin(u.pathname) === chemin(location.pathname)) {   // la rubrique où l'on est : remonter, sans couper le son
        if (remplacer) history.back(); else window.scrollTo(0, 0);
        return true;
      }
      if (page_ && !document.querySelector("dialog[open]")) {
        if (remplacer) noterEtape({ fenetres: [], ecoute: u.href });
        else if (!avancer(null, { ecoute: u.href })) return false;
        poser(u.href);
        return true;
      }
      return false;
    }
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.hasAttribute("download")) return;
      if (aller(a.href, false)) e.preventDefault();
    });
    window.addEventListener("popstate", function () {
      var u = etape().ecoute;
      if (!u) enlever(); else if (!cadre) poser(u);
    });
    // Page rechargée, ou retrouvée par Retour, alors qu'un cadre la couvrait : on montre directement la page du cadre
    if (etape().ecoute) location.replace(etape().ecoute);
    // Taille du texte et thème changés dans une page du cadre : la page du dessous suit
    window.addEventListener("storage", function (e) {
      if (e.key === CLE_LECTURE) {
        var i = TAILLES.indexOf(Number(e.newValue));
        tailleTexte = i >= 0 ? i : TAILLE_NORMALE;
        appliquerTaille();
      } else if (e.key === "memoires-theme" && window.THEME && window.THEME.actuel() !== e.newValue && e.newValue) window.THEME.changer(e.newValue);
    });
    propager();
    return { lancer: lancer, enCours: enCours, actif: actif, etat: etat, propager: propager, marquer: marquer, ceder: ceder, aller: aller };
  })();

  // Filtres repliés sur tablette et téléphone (refonte, lot 4). Dans un bloc [data-filtres-repliables],
  // le champ marqué [data-toujours] (la recherche) reste visible ; les listes s'ouvrent avec le bouton
  // « Filtres », qui dit combien sont choisies. Sur ordinateur, tout reste affiché et le bouton est masqué.
  function replierFiltres() {
   Array.prototype.forEach.call(document.querySelectorAll("[data-filtres-repliables]:not([data-replis-prets])"), function (boite, i) {
    boite.setAttribute("data-replis-prets", "");
    if (!boite.id) boite.id = "filtres-repliables-" + i;
    var bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "bascule-replis";
    bouton.setAttribute("aria-expanded", "false");
    bouton.setAttribute("aria-controls", boite.id);
    var garde = boite.querySelector(":scope > [data-toujours]");
    if (garde) garde.insertAdjacentElement("afterend", bouton);
    else boite.insertBefore(bouton, boite.firstChild);
    function compter() {
      var n = Array.prototype.filter.call(boite.querySelectorAll("select"), function (choix) {
        return !choix.closest("[data-toujours]") && choix.selectedIndex > 0;
      }).length;
      var texte = document.createElement("span");
      texte.textContent = n ? "Filtres (" + n + ")" : "Filtres";
      bouton.replaceChildren(icone("filtres"), texte);
    }
    bouton.addEventListener("click", function () {
      var ouvrir = bouton.getAttribute("aria-expanded") !== "true";
      bouton.setAttribute("aria-expanded", String(ouvrir));
      boite.classList.toggle("ouverts", ouvrir);
    });
    boite.addEventListener("change", compter);
    compter();
    setTimeout(compter, 800);   // les pages remplissent leurs listes (et l'adresse peut en choisir une) après le chargement
   });
  }

  // « né ? » : le signe ne passe jamais seul à la ligne
  function insecables(t) { return String(t || "").replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0"); }

  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] == null || attrs[k] === false) return;
      if (k === "texte") n.textContent = attrs[k];
      else if (k === "classe") n.className = attrs[k];
      else if (typeof attrs[k] === "function") n.addEventListener(k.slice(2), attrs[k]);   // onclick, onsubmit…
      else n.setAttribute(k, attrs[k]);
    });
    (enfants || []).forEach(function (e) {
      if (e == null || e === "") return;
      n.appendChild(typeof e === "string" ? document.createTextNode(e) : e);
    });
    return n;
  }

  // Vieux films 4/3 enregistrés dans une image 16/9 : l'affiche porte deux bandes noires à gauche et à droite.
  // On les repère sur une copie minuscule de l'image ; la classe « sans-bandes » agrandit alors l'affiche.
  function sansBandes(img) {
    function verifier() {
      if (!img.naturalWidth || Math.abs(img.naturalWidth / img.naturalHeight - 16 / 9) > 0.03) return;
      try {
        var c = document.createElement("canvas"), l = 32, h = 18;
        c.width = l; c.height = h;
        var t = c.getContext("2d");
        t.drawImage(img, 0, 0, l, h);
        var d = t.getImageData(0, 0, l, h).data;
        for (var y = 0; y < h; y++) for (var x = 0; x < l; x++) {
          var i = (y * l + x) * 4;
          if ((x < 3 || x >= l - 3) && Math.max(d[i], d[i + 1], d[i + 2]) > 40) return;
        }
        img.classList.add("sans-bandes");
      } catch (e) { /* image illisible par la page : elle reste entière */ }
    }
    img.addEventListener("load", verifier);
    if (img.complete) verifier();
    return img;
  }

  // Miniatures centrées sur l'élément important de la photo (les visages) : prive/cadrages.js donne, pour chaque
  // image, un point en pourcentage (outils/cadrer_photos.py). L'image n'est ni agrandie ni modifiée, seulement
  // déplacée dans son cadre. Sans point connu, le cadrage de la feuille de style s'applique.
  function positionCadrage(taille, cadre, point) {   // valeur d'object-position (0 à 1) sur un axe
    var depasse = taille - cadre;
    return depasse < 0.5 ? 0.5 : Math.max(0, Math.min(1, (point * taille - cadre / 2) / depasse));
  }
  function cadrer(img) {
    var points = (window.CADRAGES || {}).points, nom = /([^\/]+)\.\w+(?:[?#].*)?$/.exec(img.getAttribute("src") || "");
    if (!points || !nom || !img.naturalWidth) return;
    nom = decodeURIComponent(nom[1]);
    var p = points[/^[0-9a-f]{8}-[0-9a-f-]+$/i.test(nom) ? nom.slice(0, 8).toUpperCase() : nom];
    if (!p || window.getComputedStyle(img).objectFit !== "cover") return;
    var l = img.clientWidth || 16, h = img.clientHeight || 9;
    var e = Math.max(l / img.naturalWidth, h / img.naturalHeight);
    img.style.objectPosition = (100 * positionCadrage(img.naturalWidth * e, l, p[0] / 100)).toFixed(1) + "% "
      + (100 * positionCadrage(img.naturalHeight * e, h, p[1] / 100)).toFixed(1) + "%";
    img.style.setProperty("--recadrage", positionCadrage(1.36, 1, p[1] / 100).toFixed(3));   // affiches « sans-bandes »
  }
  // « load » ne remonte pas dans la page, mais se capte à la descente : une seule écoute pour toutes les miniatures
  document.addEventListener("load", function (e) { if (e.target && e.target.tagName === "IMG") cadrer(e.target); }, true);

  // Une carte des rangées : image 16/9 (ou pictogramme), titre, détail. o.href → lien, o.action → bouton.
  // { image, icone, etiquette, lire, avance (0 à 1), titre, detail, accent }
  function carteMedia(o) {
    var cadre = el("span", { classe: "carte-media__image" });
    var secours = function () { cadre.insertBefore(icone(o.icone || "phototheque"), cadre.firstChild); };
    if (o.image) {
      var img = el("img", { src: o.image, alt: "", loading: "lazy", decoding: "async" });
      img.addEventListener("error", function () { img.remove(); secours(); });
      if (o.icone === "films") sansBandes(img);
      cadre.appendChild(img);
    } else secours();
    if (o.lire) { var rond = icone("lecture"); rond.className = "carte-media__lire"; cadre.appendChild(rond); }
    if (o.etiquette) cadre.appendChild(el("span", { classe: "carte-media__etiquette", texte: o.etiquette }));
    if (o.avance != null) cadre.appendChild(el("span", { classe: "carte-media__avance", style: "--avance:" + Math.round(Math.max(0.03, Math.min(1, o.avance)) * 100) + "%" }));
    var carte = el(o.href ? "a" : "button", { classe: "carte-media", href: o.href, type: o.href ? null : "button", "aria-pressed": o.presse == null ? null : String(o.presse) }, [
      cadre,
      el("span", { classe: "carte-media__texte" }, [
        el("strong", { texte: o.titre }),
        o.detail || o.accent ? el("small", null, [o.detail, o.accent ? el("b", { texte: (o.detail ? " " : "") + o.accent }) : null]) : null
      ])
    ]);
    if (o.action) carte.addEventListener("click", o.action);
    return carte;
  }

  // Une rangée : titre, « Tout voir », cartes qui défilent. Les flèches (ordinateur) ne se montrent que
  // si la rangée dépasse, et disparaissent aux extrémités.
  var rangees = 0;
  function rail(o) {
    var id = "rail-" + (++rangees);
    var piste = el("ul", { classe: "rail__piste", role: "list" }, o.cartes.map(function (c) { return el("li", null, [c]); }));
    function fleche(sens) {
      var b = el("button", { type: "button", classe: "rail__fleche rail__fleche--" + (sens < 0 ? "avant" : "apres"), tabindex: "-1", "aria-hidden": "true", texte: sens < 0 ? "‹" : "›" });
      b.addEventListener("click", function () { piste.scrollBy({ left: sens * piste.clientWidth * 0.8, behavior: "smooth" }); });
      return b;
    }
    var avant = fleche(-1), apres = fleche(1);
    function maj() {
      avant.hidden = piste.scrollLeft < 8;
      apres.hidden = piste.scrollLeft + piste.clientWidth > piste.scrollWidth - 8;
    }
    piste.addEventListener("scroll", maj, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(maj).observe(piste); else maj();
    return el("section", { classe: "rail", "aria-labelledby": id }, [
      el("div", { classe: "rail__tete" }, [
        el("h2", { id: id, texte: o.titre }),
        o.lien ? el("a", { classe: "rail__lien", href: o.lien, "aria-label": (o.lienTexte || "Tout voir") + " : " + o.titre, texte: o.lienTexte || "Tout voir" }) : null
      ]),
      el("div", { classe: "rail__cadre" }, [avant, piste, apres])
    ]);
  }

  // Bannière d'une page : une vraie photo entière, son fond flouté, un titre et des boutons
  function affiche(o) {
    var fond = el("div", { classe: "affiche__fond", "aria-hidden": "true" });
    if (o.fond || o.image) fond.style.backgroundImage = 'url("' + (o.fond || o.image) + '")';
    var img = o.image ? el("img", { src: o.image, alt: o.alt || "", decoding: "async" }) : null;
    var cadre = img ? el(o.href ? "a" : "div", { classe: "affiche__image", href: o.href, tabindex: o.href ? "-1" : null }, [img]) : null;
    if (img) img.addEventListener("error", function () { cadre.remove(); fond.remove(); });
    return el("section", { classe: "affiche", "aria-label": o.titre }, [
      fond,
      el("div", { classe: "affiche__texte" }, [
        o.surtitre ? el("p", { classe: "affiche__surtitre", texte: o.surtitre }) : null,
        el(o.niveau || "h2", { texte: o.titre }),
        o.detail ? el("p", { classe: "affiche__detail", texte: o.detail }) : null,
        el("div", { classe: "affiche__actions" }, o.actions)
      ]),
      cadre
    ]);
  }

  // « Reprendre » : ce qu'on a laissé en cours, gardé sur cet appareil seulement (jamais envoyé), au plus un
  // contenu par genre, sans historique. Le livre a sa propre mémoire (memoires-lecture-livre).
  var CLE_REPRISE = "memoires-reprise";
  var reprise = {
    lire: function () { try { return JSON.parse(localStorage.getItem(CLE_REPRISE) || "{}") || {}; } catch (e) { return {}; } },
    ecrire: function (r) { try { localStorage.setItem(CLE_REPRISE, JSON.stringify(r)); } catch (e) { /* rien */ } },
    // Suit une vidéo ou un son lancé par la personne : retenu après 15 s, oublié près de la fin
    suivre: function (media, genre, infos) {
      var dernier = 0;
      function noter() {
        var d = media.duration, t = media.currentTime;
        if (media.muted || !isFinite(d) || d < 60) return;   // ni lecture automatique muette, ni extrait très court
        var tout = reprise.lire();
        if (t > 15 && t < d - 15) tout[genre] = Object.assign({ t: Math.round(t), d: Math.round(d), le: Date.now() }, infos);
        else if (tout[genre] && tout[genre].id === infos.id) delete tout[genre];
        else return;
        reprise.ecrire(tout);
      }
      media.addEventListener("timeupdate", function () { if (Math.abs(media.currentTime - dernier) > 10) { dernier = media.currentTime; noter(); } });
      ["pause", "ended"].forEach(function (e) { media.addEventListener(e, noter); });
      window.addEventListener("pagehide", noter);
    },
    position: function (genre, id) { var r = reprise.lire()[genre]; return r && r.id === id ? r.t : 0; },
    oublier: function (genre) { var r = reprise.lire(); delete r[genre]; reprise.ecrire(r); }
  };

  // Charge un fichier de données après coup (provenance et transcriptions, pour l'administrateur)
  function charger(chemin) {
    return new Promise(function (ok, ko) {
      var script = document.createElement("script");
      script.src = racine + chemin;
      script.onload = ok;
      script.onerror = function () { script.remove(); ko(new Error("absent")); };
      document.body.appendChild(script);
    });
  }
  // Fichiers réservés : le serveur les refuse aux membres ; on ne les demande donc que pour l'administrateur
  // (ou sur l'ordinateur de Samuel, quand le dossier prive/ est présent).
  function chargerReserve(chemin) {
    return (ESPACE_FAMILLE ? etatMembre() : Promise.resolve({ responsable: true })).then(function (e) {
      if (!e.responsable) throw new Error("réservé");
      return charger(chemin);
    });
  }

  // Enregistrements où les mots sont prononcés : des identifiants, jamais la transcription (/api/voix/recherche)
  function entendu(q) {
    if (!ESPACE_FAMILLE || !window.fetch || !/\S{3}/.test(q)) return Promise.resolve([]);
    return window.fetch("/api/voix/recherche?q=" + encodeURIComponent(q.slice(0, 160)), { credentials: "same-origin", redirect: "error" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (d) { return Array.isArray(d.ids) ? d.ids : []; })
      .catch(function () { return []; });
  }

  // Site ouvert depuis son icône sur iPhone ou iPad : ni barre d'adresse ni bouton Retour. Un document du site (image,
  // PDF) y remplirait l'écran sans moyen évident d'en sortir : l'image s'ouvre dans une fenêtre avec « Fermer », et le
  // PDF est précédé du geste qui en fait revenir (Safari n'affiche parfois que la première page d'un PDF mis dans un cadre).
  (function () {
    var haut = window;
    try { if (window.top.navigator.standalone !== undefined) haut = window.top; } catch (e) { /* cadre d'un autre site */ }
    if (haut.navigator.standalone !== true || !document.createElement("dialog").showModal) return;
    var fermer = el("button", { type: "button", classe: "bouton", texte: "Fermer" }), corps = el("div", { classe: "document-ouvert__corps" });
    var boite = el("dialog", { classe: "document-ouvert", "aria-label": "Document" }, [el("div", { classe: "document-ouvert__tete" }, [fermer]), corps]);
    document.body.appendChild(boite);
    var etapeDocument = fenetre("document", { ouverte: function () { return boite.open; }, fermer: function () { boite.close(); } });
    fermer.addEventListener("click", function () { boite.close(); });
    boite.addEventListener("close", function () { corps.textContent = ""; etapeDocument.fermee(); });
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || a.origin !== location.origin || !/\.(pdf|jpe?g|png|webp|gif)$/i.test(a.pathname)) return;
      e.preventDefault();
      e.stopPropagation();
      var pdf = /\.pdf$/i.test(a.pathname), image = a.querySelector("img"), ouvrir = el("button", { type: "button", classe: "bouton", texte: "Ouvrir le document" });
      ouvrir.addEventListener("click", function () { if (haut === window) location.replace(a.href); else haut.location.href = a.href; });
      corps.textContent = "";
      (pdf ? [el("p", { texte: "Le document va remplir l’écran. Pour revenir ici, faites glisser votre doigt depuis le bord gauche de l’écran vers la droite." }), ouvrir]
        : [el("img", { src: a.href, alt: image ? image.alt : "" })]).forEach(function (n) { corps.appendChild(n); });
      etapeDocument.ouvrir();
      boite.showModal();
    }, true);
  })();

  // Outils partagés par les pages de rubrique
  window.SITE = {
    entendu: entendu,
    ecoute: ecoute,
    pochette: pochette,
    // Un nom relié sans doute possible à l'arbre ouvre la fiche de la personne. Sinon, le lien vers ses photos
    // s'il est demandé, ou le nom seul : jamais de fausse fiche.
    personne: function (nom, versPhotos, classe) {
      var id = window.IDENTITES && window.IDENTITES.fiche ? window.IDENTITES.fiche(nom) : null, complet = this.nomComplet(nom);
      if (id) return el("a", { classe: classe, href: racine + "arbre/index.html#" + encodeURIComponent(id), title: "Voir la fiche de " + complet, texte: complet });
      if (versPhotos) return el("a", { classe: classe, href: this.lienPhotos({ p: nom }), title: "Voir les photos de " + complet, texte: complet });
      return el("span", { texte: complet });
    },
    fenetre: fenetre,
    avancer: avancer,
    noterEtape: noterEtape,
    repere: function () { return repereArrivee; },
    suivrePage: suivrePage,
    revenirEnHaut: revenirEnHaut,
    rail: rail,
    carteMedia: carteMedia,
    sansBandes: sansBandes,
    cadrer: cadrer,
    affiche: affiche,
    reprise: reprise,
    etat: etatMembre,
    apercu: apercu,
    charger: charger,
    chargerReserve: chargerReserve,
    surLaTele: surLaTele,
    racine: racine,
    livres: LIVRES,
    marquerRubrique: marquerRubrique,
    icone: icone,
    temps: temps,
    ancre: function () {
      try { return document.getElementById(decodeURIComponent(location.hash.slice(1))); }
      catch (e) { return null; }
    },
    // Réception des contributions (formulaire « Participer », corrections des photos) par FormSubmit.
    // Après activation, FormSubmit fournit une chaîne aléatoire à mettre à la place de l'adresse.
    contributions: {
      destinataire: ["samuel.rodriguez.1295", "gmail.com"].join("@"),
      service: "https://formsubmit.co/"
    },
    espaceFamille: ESPACE_FAMILLE,
    adresseEspaceFamille: ADRESSE_ESPACE_FAMILLE,
    inscription: {
      ouverte: INSCRIPTIONS_OUVERTES,
      api: ADRESSE_ESPACE_FAMILLE + "api/inscription",
      turnstile: CLE_TURNSTILE
    },
    texteDonneesFamille: ESPACE_FAMILLE
      ? "Espace famille : ces photos, enregistrements et documents sont réservés aux proches invités. Merci de ne pas les diffuser en dehors de la famille."
      : "Vous consultez les données de la famille, chargées depuis le dossier « prive » de cet ordinateur. Elles ne sont pas publiées.",
    normaliser: function (s) {
      return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    },
    el: el, insecables: insecables,
    // Avis en tête de page : exemples fictifs en ligne, données privées en local
    avis: function (donnees, texteDemo) {
      var avis = document.getElementById("avis");
      if (!avis) return;
      if (donnees && donnees.mode === "public") { avis.hidden = true; return; }
      if (ESPACE_FAMILLE && donnees && donnees.mode === "prive") { avis.hidden = true; return; }
      avis.textContent = donnees && donnees.mode === "prive" ? window.SITE.texteDonneesFamille : texteDemo;
      avis.hidden = false;
    },
    // Lien vers la photothèque filtrée
    lienPhotos: function (params) {
      var u = new URLSearchParams();
      Object.keys(params).forEach(function (k) {
        [].concat(params[k]).forEach(function (v) { if (v) u.append(k, v); });
      });
      return racine + "phototheque/index.html?" + u.toString();
    },
    // Recettes dont on a au moins les ingrédients ou la préparation ; un titre seul n'est montré nulle part (Samuel, 26/12/2026)
    recettesRemplies: function (liste) {
      return (liste || []).filter(function (r) { return (r.ingredients || []).length || (r.preparation || []).length; });
    },
    pluriel: function (n, sing, plur) { return n.toLocaleString("fr-FR") + " " + (n > 1 ? plur : sing); },
    // Nom d'une personne tel qu'on l'affiche : « Prénom NOM (surnom) », jamais le surnom seul
    // (choix de Samuel du 5/12/2026). Plusieurs surnoms séparés par « ; » dans les données → virgules.
    nomComplet: function (nom) { return String(nom || "").replace(/\s*;\s*/g, ", ").replace(/\s+/g, " ").trim(); },
    // Deux jeux de données se croisent s'ils sont tous deux réels (publics ou privés) ou tous deux d'exemple
    memeNature: function (a, b) {
      function reel(d) { return !!d && (d.mode === "prive" || d.mode === "public"); }
      return reel(a) === reel(b);
    }
  };
  // Le site public présente la rubrique. La vue complète est utilisée dans
  // la copie protégée et quand les pages sont ouvertes depuis le disque.
  var rubriqueFamille = document.querySelector("template[data-rubrique-famille]");
  if (rubriqueFamille && (ESPACE_FAMILLE || location.protocol === "file:")) {
    var vue = rubriqueFamille.content.cloneNode(true);
    var sources = vue.querySelectorAll("script[data-src]");
    Array.prototype.forEach.call(sources, function (source) { source.remove(); });
    document.querySelector("main").replaceWith(vue);
    Array.prototype.forEach.call(sources, function (source) {
      var chemin = source.getAttribute("data-src");
      if (ESPACE_FAMILLE && /(^|\/)data\/demo\//.test(chemin)) return;
      var script = document.createElement("script");
      script.async = false;
      script.src = chemin;
      document.body.appendChild(script);
    });
  }
  // Passer d'un livre à l'autre, en haut de chaque sommaire
  var choixLivre = document.querySelector("[data-choix-livre]");
  if (choixLivre) LIVRES.forEach(function (l) {
    var a = document.createElement("a");
    a.href = racine + l.chemin;
    a.textContent = l.nom;
    if (l.id === livreOuvert) a.setAttribute("aria-current", "page");
    choixLivre.appendChild(a);
  });
  replierFiltres();   // après la vue famille, qui remplace le contenu de la page
})();
