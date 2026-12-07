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
    { id: "livre", titre: "Le livre", chemin: "livre/index.html" },
    { id: "voix", titre: "La voix de Mamili", chemin: "voix/index.html" },
    { id: "recettes", titre: "Recettes", chemin: "recettes/index.html" },
    { id: "arbre", titre: "L'arbre", chemin: "arbre/index.html" },
    { id: "archives", titre: "Archives", chemin: "archives/index.html" }
  ].filter(function (r) { return !r.fil || FIL_DISPONIBLE; });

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
    "au-fil": '<path d="M3.5 7.5h3c4.5 0 6.5 9 11 9h3"/><path d="M3.5 16.5h3c1.7 0 3-1.3 4-3M13.5 10.5c1-1.7 2.3-3 4-3h3"/><path d="m18 5 2.5 2.5L18 10M18 14l2.5 2.5L18 19"/>',
    tout: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    fermer: '<path d="m6 6 12 12M18 6 6 18"/>',
    tele: '<path d="M6.5 17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-1.5"/><path d="m12 14 5 6H7z"/>',
    calendrier: '<rect x="4" y="5.5" width="16" height="14" rx="1.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    lieu: '<path d="M12 20.5s-6-5.6-6-10.5a6 6 0 0 1 12 0c0 4.9-6 10.5-6 10.5Z"/><circle cx="12" cy="10" r="2.2"/>',
    visage: '<circle cx="12" cy="9" r="3.5"/><path d="M5.5 19.5c1-3.3 3.6-5 6.5-5s5.5 1.7 6.5 5"/>',
    lecture: '<path d="M8 5.5v13l10.5-6.5z"/>',
    pause: '<path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z"/>',
    filtres: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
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
  if (ESPACE_FAMILLE) OUTILS.push({ id: "propositions", titre: "Mes propositions", chemin: "participer/corrections.html#miennes" });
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
    listeBarre.appendChild(entree(r, r.fil ? "barre-onglets__fil" : ""));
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
  RUBRIQUES.forEach(function (r) { listePanneau.appendChild(entree({ id: r.id, titre: r.titre, chemin: r.chemin })); });
  if (RECHERCHE_DISPONIBLE) listePanneau.appendChild(entree({ id: "recherche", titre: "Rechercher dans le site", chemin: "recherche/index.html" }));
  panneau.appendChild(listePanneau);
  var titreOutils = document.createElement("h3");
  titreOutils.textContent = "Participer et compte";
  panneau.appendChild(titreOutils);
  var listePanneauOutils = document.createElement("ul");
  listePanneauOutils.className = "tout-le-site__liste tout-le-site__liste--outils";
  OUTILS.concat(SORTIE ? [SORTIE] : []).forEach(function (o) { listePanneauOutils.appendChild(entree(o, o === SORTIE ? "lien-espace" : "")); });
  panneau.appendChild(listePanneauOutils);

  document.body.appendChild(barre);
  document.body.appendChild(panneau);
  document.body.classList.add("avec-barre");

  var dernierFocus = null;
  function ouvrirPanneau() {
    dernierFocus = document.activeElement;
    panneau.hidden = false;
    boutonTout.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("panneau-ouvert");
    fermerPanneau.focus();
  }
  function fermer() {
    if (panneau.hidden) return;
    panneau.hidden = true;
    boutonTout.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("panneau-ouvert");
    if (dernierFocus && dernierFocus.focus) dernierFocus.focus();
  }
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

  // Administration : seulement pour le responsable (vérifié par le serveur), dans les outils et le panneau
  if (ESPACE_FAMILLE && location.protocol === "https:" && window.fetch) {
    var admin = { id: "administration", titre: "Administration", chemin: "administration/" };
    var entreesAdmin = [entree(admin), entree(admin)];
    var verificationAdmin;
    var verifierMenuAdmin = function () {
      verificationAdmin = new AbortController();
      var signal = verificationAdmin.signal;
      window.fetch("/api/corrections/etat", {
        credentials: "same-origin", cache: "no-store", redirect: "error", signal: signal
      }).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (etat) {
        if (!signal.aborted && etat?.responsable === true) {
          listeOutils.insertBefore(entreesAdmin[0], listeOutils.querySelector(".lien-espace"));
          listePanneauOutils.insertBefore(entreesAdmin[1], listePanneauOutils.querySelector(".lien-espace"));
        }
      }).catch(function () { /* L’entrée reste masquée si le rôle n’est pas vérifiable. */ });
    };
    verifierMenuAdmin();
    window.addEventListener("pagehide", function () {
      verificationAdmin.abort();
      entreesAdmin.forEach(function (n) { n.remove(); });
    });
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) verifierMenuAdmin();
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
      location.href = adresseRecherche + (termes ? "#" + new URLSearchParams({ q: termes }) : "");
    });
    bandeau.classList.add("bandeau--recherche");
    outils.insertBefore(recherche, outils.firstChild);
    var chercher = document.createElement("a");
    chercher.className = "bandeau__chercher";
    chercher.href = adresseRecherche;
    chercher.appendChild(icone("recherche"));
    chercher.appendChild(document.createTextNode("Chercher"));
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
  }

  // Une ombre légère sous la barre quand la page défile
  function ombre() { if (bandeau) bandeau.classList.toggle("defile", window.scrollY > 4); }
  window.addEventListener("scroll", ombre, { passive: true });
  ombre();

  // Lecteur audio fait pour le doigt : gros bouton, barre épaisse, temps lisible. Il remplace les
  // commandes du navigateur sur tous les enregistrements, y compris ceux ajoutés après coup.
  function temps(s) {
    if (!isFinite(s) || s < 0) return "0:00";
    s = Math.floor(s);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function ameliorerAudio(audio) {
    if (audio.getAttribute("data-lecteur") || !audio.hasAttribute("controls")) return;
    audio.setAttribute("data-lecteur", "1");
    audio.removeAttribute("controls");
    var boite = document.createElement("div");
    boite.className = "lecteur-audio";
    var jouer = document.createElement("button");
    jouer.type = "button";
    jouer.className = "lecteur-audio__jouer";
    jouer.setAttribute("aria-label", "Écouter");
    jouer.appendChild(icone("lecture"));
    var piste = document.createElement("input");
    piste.type = "range";
    piste.className = "lecteur-audio__piste";
    piste.min = "0"; piste.max = "1000"; piste.step = "1"; piste.value = "0";
    piste.setAttribute("aria-label", "Position dans l’enregistrement");
    var affichage = document.createElement("span");
    affichage.className = "lecteur-audio__temps";
    var dureeConnue = audio.getAttribute("data-duree") || "";
    affichage.textContent = dureeConnue ? "0:00 / " + dureeConnue : "0:00";
    boite.appendChild(jouer);
    boite.appendChild(piste);
    boite.appendChild(affichage);
    audio.insertAdjacentElement("afterend", boite);
    function maj() {
      var d = audio.duration;
      var p = isFinite(d) && d > 0 ? audio.currentTime / d : 0;
      piste.value = String(Math.round(p * 1000));
      piste.style.setProperty("--avance", (p * 100).toFixed(1) + "%");
      affichage.textContent = temps(audio.currentTime) + (isFinite(d) && d > 0 ? " / " + temps(d) : dureeConnue ? " / " + dureeConnue : "");
      piste.setAttribute("aria-valuetext", affichage.textContent);
    }
    function etat() {
      var enCours = !audio.paused && !audio.ended;
      boite.classList.toggle("en-cours", enCours);
      jouer.setAttribute("aria-label", enCours ? "Mettre en pause" : "Écouter");
      jouer.replaceChild(icone(enCours ? "pause" : "lecture"), jouer.firstChild);
    }
    jouer.addEventListener("click", function () {
      if (audio.paused) { var essai = audio.play(); if (essai && essai.catch) essai.catch(function () { etat(); }); }
      else audio.pause();
    });
    // Se déplacer dans l'enregistrement. Le serveur de l'espace famille ne sert pas les fichiers par
    // morceaux : un MP3 n'y est donc pas « sautable ». Au premier déplacement, le fichier entier est
    // chargé (quelques centaines de Ko) et lu depuis la mémoire, où l'on peut aller partout.
    var complet = false, cible = null;
    function sautable(t) {
      for (var i = 0; i < audio.seekable.length; i++) if (t >= audio.seekable.start(i) && t <= audio.seekable.end(i)) return true;
      return false;
    }
    function sauter(fraction) {
      var d = audio.duration;
      if (!isFinite(d) || d <= 0) return;
      var t = Math.min(d - 0.05, Math.max(0, d * fraction));
      if (sautable(t) || !window.fetch || !window.URL) { audio.currentTime = t; return; }
      cible = t;
      if (complet) return;
      complet = true;
      var enLecture = !audio.paused;
      window.fetch(audio.currentSrc || audio.src, { credentials: "same-origin" }).then(function (r) {
        return r.ok ? r.blob() : Promise.reject(new Error(String(r.status)));
      }).then(function (fichier) {
        audio.addEventListener("loadedmetadata", function reprise() {
          audio.removeEventListener("loadedmetadata", reprise);
          if (cible != null) audio.currentTime = cible;
          cible = null;
          if (enLecture) audio.play();
        });
        audio.src = URL.createObjectURL(fichier);
      }).catch(function () { complet = false; audio.currentTime = t; });
    }
    piste.addEventListener("input", function () { sauter(Number(piste.value) / 1000); });
    ["timeupdate", "loadedmetadata", "durationchange", "seeked"].forEach(function (t) { audio.addEventListener(t, maj); });
    ["play", "pause", "ended"].forEach(function (t) { audio.addEventListener(t, etat); });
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
    if (noeud.tagName === "AUDIO") ameliorerAudio(noeud);
    else Array.prototype.forEach.call(noeud.querySelectorAll("audio[controls]"), ameliorerAudio);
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

  // Outils partagés par les pages de rubrique
  window.SITE = {
    surLaTele: surLaTele,
    racine: racine,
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
    pluriel: function (n, sing, plur) { return n + " " + (n > 1 ? plur : sing); },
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
  replierFiltres();   // après la vue famille, qui remplace le contenu de la page
})();
