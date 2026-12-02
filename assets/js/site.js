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

  var RUBRIQUES = [
    { id: "accueil", titre: "Accueil", chemin: "index.html" },
    { id: "phototheque", titre: "Photothèque", chemin: "phototheque/index.html" },
    { id: "livre", titre: "Le livre", chemin: "livre/index.html" },
    { id: "recettes", titre: "Recettes", chemin: "recettes/index.html" },
    { id: "arbre", titre: "L'arbre", chemin: "arbre/index.html" },
    { id: "voix", titre: "La voix de Mamili", chemin: "voix/index.html" },
    { id: "archives", titre: "Archives", chemin: "archives/index.html" },
    { id: "films", titre: "Films", chemin: "films/index.html" },
    { id: "participer", titre: "Participer", chemin: "participer/index.html" }
  ];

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
    propositions: '<path d="M6.5 3.5h7.5l4 4v13h-11.5Z"/><path d="M14 3.5v4h4"/><path d="m9.5 14.2 2 2 3.6-4"/>',
    "au-fil": '<path d="M3.5 7.5h3c4.5 0 6.5 9 11 9h3"/><path d="M3.5 16.5h3c1.7 0 3-1.3 4-3M13.5 10.5c1-1.7 2.3-3 4-3h3"/><path d="m18 5 2.5 2.5L18 10M18 14l2.5 2.5L18 19"/>'
  };

  function icone(id) {
    var span = document.createElement("span");
    span.className = "icone";
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + ICONES[id] + "</svg>";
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

  if (page === "accueil") {
    var lienRecherche = document.querySelector("[data-lien-recherche]");
    if (lienRecherche && RECHERCHE_DISPONIBLE) lienRecherche.hidden = false;
    var lienFil = document.querySelector("[data-lien-au-fil]");
    if (lienFil && FIL_DISPONIBLE) lienFil.hidden = false;
    document.querySelectorAll(".accueil [data-icone]").forEach(function (lien) {
      lien.prepend(icone(lien.getAttribute("data-icone")));
    });
  }

  var bouton = document.createElement("button");
  bouton.type = "button";
  bouton.className = "menu-bouton";
  bouton.setAttribute("aria-expanded", "false");
  bouton.setAttribute("aria-controls", "menu-principal");
  bouton.textContent = "Menu";

  var liste = document.createElement("ul");
  liste.id = "menu-principal";
  function entreeMenu(r) {
    var li = document.createElement("li");
    var a = document.createElement("a");
    a.href = racine + r.chemin;
    a.appendChild(icone(r.id));
    a.appendChild(document.createTextNode(r.titre));
    a.setAttribute("data-rubrique", r.id);
    if (r.id === pageActive()) a.setAttribute("aria-current", "page");
    li.appendChild(a);
    return li;
  }
  RUBRIQUES.forEach(function (r) {
    liste.appendChild(entreeMenu(r));
    // Dans l'espace famille : le fil au hasard, après les rubriques (le menu tient ainsi sur deux lignes)
    if (r.id === "films" && FIL_DISPONIBLE) {
      liste.appendChild(entreeMenu({ id: "au-fil", titre: "Au fil", chemin: "au-fil/index.html" }));
    }
    // Dans l'espace famille : suivi de ses propositions de correction (participer/corrections.html#miennes)
    if (r.id === "participer" && ESPACE_FAMILLE) {
      liste.appendChild(entreeMenu({ id: "propositions", titre: "Mes propositions", chemin: "participer/corrections.html#miennes" }));
    }
  });
  // Rubrique en cours après un changement d'affichage sans rechargement (page des corrections)
  function marquerRubrique() {
    Array.prototype.forEach.call(liste.querySelectorAll("a[data-rubrique]"), function (a) {
      if (a.getAttribute("data-rubrique") === pageActive()) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  // Bouton « Demander un accès » de l’accueil et des pages de rubrique publiques
  if (INSCRIPTIONS_OUVERTES && !ESPACE_FAMILLE) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-lien-inscription]"), function (n) { n.hidden = false; });
  }

  if (ADRESSE_ESPACE_FAMILLE && !ESPACE_FAMILLE) {
    var liFamille = document.createElement("li");
    liFamille.className = "lien-espace";
    var aFamille = document.createElement("a");
    aFamille.href = ADRESSE_ESPACE_FAMILLE;
    aFamille.appendChild(icone("famille"));
    aFamille.appendChild(document.createTextNode("Espace famille"));
    liFamille.appendChild(aFamille);
    liste.appendChild(liFamille);
  }

  // Dans l'espace famille : déconnexion de Cloudflare Access (le lien « Site public » a été
  // retiré le 1/12/2026 pour faire de la place à « Au fil »)
  if (ESPACE_FAMILLE) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-lien-public]"), function (n) { n.remove(); });
    [["/cdn-cgi/access/logout", "Se déconnecter", "famille"]].forEach(function (l) {
      var li = document.createElement("li");
      li.className = "lien-espace";
      var a = document.createElement("a");
      a.href = l[0];
      a.appendChild(icone(l[2]));
      a.appendChild(document.createTextNode(l[1]));
      li.appendChild(a);
      liste.appendChild(li);
    });
  }

  nav.textContent = "";
  nav.appendChild(bouton);
  nav.appendChild(liste);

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

  if (ESPACE_FAMILLE && location.protocol === "https:" && window.fetch) {
    var entreeAdmin = entreeMenu({ id: "administration", titre: "Administration", chemin: "administration/" });
    var verificationAdmin;
    function verifierMenuAdmin() {
      verificationAdmin = new AbortController();
      var signal = verificationAdmin.signal;
      window.fetch("/api/corrections/etat", {
        credentials: "same-origin", cache: "no-store", redirect: "error", signal: signal
      }).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (etat) {
        if (!signal.aborted && etat?.responsable === true) {
          liste.insertBefore(entreeAdmin, liste.querySelector(".lien-espace"));
        }
      }).catch(function () { /* L’entrée reste masquée si le rôle n’est pas vérifiable. */ });
    }
    verifierMenuAdmin();
    window.addEventListener("pagehide", function () {
      verificationAdmin.abort();
      entreeAdmin.remove();
    });
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) verifierMenuAdmin();
    });
  }

  var bandeau = nav.closest(".bandeau");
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
      location.href = adresseRecherche + (termes ? "#" + new URLSearchParams({ q: termes }) : "");
    });
    bandeau.classList.add("bandeau--recherche");
    bandeau.appendChild(recherche);
  }

  // Dans l'espace famille, le nom du site porte la mention « Espace famille »
  var nomSite = document.querySelector(".bandeau__nom");
  if (ESPACE_FAMILLE && nomSite && !nomSite.querySelector(".mention-espace")) {
    var mention = document.createElement("span");
    mention.className = "mention-espace";
    mention.textContent = "Espace famille";
    nomSite.appendChild(mention);
  }

  // Boutons A− / A+ : sous le nom du site sur ordinateur, à côté sur tablette, à côté de la
  // recherche sur téléphone (assets/css/site.css, « Confort de lecture »)
  if (bandeau && nomSite && !bandeau.querySelector(".lecture")) {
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
    // Sur ordinateur, les boutons se rangent sous le nom du site, pour laisser toute la place au menu
    var identite = document.createElement("div");
    identite.className = "bandeau__identite";
    nomSite.parentNode.insertBefore(identite, nomSite);
    identite.appendChild(nomSite);
    identite.appendChild(groupeLecture);
  }

  function fermer() {
    bouton.setAttribute("aria-expanded", "false");
    liste.classList.remove("ouvert");
  }

  bouton.addEventListener("click", function () {
    var ouvert = bouton.getAttribute("aria-expanded") === "true";
    bouton.setAttribute("aria-expanded", String(!ouvert));
    liste.classList.toggle("ouvert", !ouvert);
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fermer(); });
  document.addEventListener("click", function (e) { if (!nav.contains(e.target)) fermer(); });

  // Une ombre légère sous la barre quand la page défile
  function ombre() { if (bandeau) bandeau.classList.toggle("defile", window.scrollY > 4); }
  window.addEventListener("scroll", ombre, { passive: true });
  ombre();

  // Outils partagés par les pages de rubrique
  window.SITE = {
    racine: racine,
    marquerRubrique: marquerRubrique,
    icone: icone,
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
    el: function (tag, attrs, enfants) {
      var n = document.createElement(tag);
      Object.keys(attrs || {}).forEach(function (k) {
        if (attrs[k] == null || attrs[k] === false) return;
        if (k === "texte") n.textContent = attrs[k];
        else if (k === "classe") n.className = attrs[k];
        else n.setAttribute(k, attrs[k]);
      });
      (enfants || []).forEach(function (e) {
        if (e == null || e === "") return;
        n.appendChild(typeof e === "string" ? document.createTextNode(e) : e);
      });
      return n;
    },
    // Avis en tête de page : exemples fictifs en ligne, données privées en local
    avis: function (donnees, texteDemo) {
      var avis = document.getElementById("avis");
      if (!avis) return;
      if (donnees && donnees.mode === "public") { avis.hidden = true; return; }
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
    pluriel: function (n, sing, plur) { return n + " " + (n > 1 ? plur : sing); },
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
      if (ESPACE_FAMILLE && chemin.indexOf("../data/demo/") === 0) return;
      var script = document.createElement("script");
      script.async = false;
      script.src = chemin;
      document.body.appendChild(script);
    });
  }
})();
