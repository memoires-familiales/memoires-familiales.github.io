/* Page « Corrections proposées » : consultation et avis des proches, et suivi de ses propres
   propositions (« Mes propositions », adresse participer/corrections.html#miennes). */
(function () {
  "use strict";
  var C = window.CorrectionPhoto, SITE = window.SITE || {};
  var el = SITE.el;
  var liste = document.getElementById("liste"), avis = document.getElementById("avis-corrections");
  var filtre = document.getElementById("filtre"), bilan = document.getElementById("mes-propositions");
  var donnees = [];
  var films = null; // affiches des films (prive/films.js), chargées seulement s'il y a des propositions de films

  function message(texte) { avis.textContent = texte; avis.hidden = false; }
  function dateCourte(iso) { return iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : ""; }
  function pluriel(n, un, plusieurs) { return n + " " + (n > 1 ? plusieurs : un); }

  // Pour ses propres propositions : où en est la décision, et ce qui a été retenu si la modération a reformulé
  function suivi(c) {
    var etat = C.libelleStatut(c.statut || "proposée");
    var quand = c.statut && c.statut !== "proposée" && c.statut_le ? " le " + dateCourte(c.statut_le) : "";
    var lignes = [el("strong", { texte: etat + quand })];
    if (c.statut === "proposée") lignes.push(document.createTextNode(" — Samuel ne l'a pas encore examinée."));
    if (c.statut === "à vérifier") lignes.push(document.createTextNode(" — Samuel cherche à confirmer l'information."));
    if (c.statut === "confirmée" || c.statut === "appliquée") lignes.push(document.createTextNode(" — Samuel l'a validée, merci !"));
    var bloc = el("div", { classe: "proposition__suivi", "data-statut": c.statut || "proposée" }, [el("p", null, lignes)]);
    if (c.retenue && JSON.stringify(c.retenue) !== JSON.stringify(c.propose)) {
      var retenu = C.resume({ propose: c.retenue, actuel: {}, film: c.film, personne: c.personne });
      if (retenu.length) {
        bloc.appendChild(el("p", { classe: "petit", texte: "Version retenue :" }));
        bloc.appendChild(el("ul", { classe: "proposition__lignes" }, retenu.map(function (l) { return el("li", { texte: l }); })));
      }
    }
    return bloc;
  }

  // Vignette de la photo ou affiche du film concerné, pour reconnaître d'un coup d'œil sa proposition
  function chargerFilms() {
    if (films) return films;
    films = window.FILMS ? Promise.resolve() : new Promise(function (fini) {
      var script = document.createElement("script");
      script.src = (SITE.racine || "") + "prive/films.js";
      script.onload = script.onerror = function () { fini(); };
      document.body.appendChild(script);
    });
    return films;
  }
  function imageDe(c) {
    if (c.personne) return null;
    if (c.film) {
      var f = ((window.FILMS || {}).films || []).find(function (x) { return x.id === c.film.id; });
      return f && f.affiche ? (SITE.racine || "") + f.affiche : null;
    }
    // Les miniatures de la photothèque portent l'identifiant de la photo
    return c.photo && c.photo.id ? (SITE.racine || "") + "prive/images/miniatures/" + encodeURIComponent(c.photo.id) + ".jpg" : null;
  }
  function ajouterVignette(carte, c, lien) {
    var src = imageDe(c);
    if (!src) return;
    var img = el("img", { src: src, alt: "", loading: "lazy" });
    var vignette = el("a", { href: lien.getAttribute("href"), classe: "proposition__vignette", "aria-hidden": "true", tabindex: "-1" }, [img]);
    img.addEventListener("error", function () { vignette.remove(); carte.classList.remove("proposition--vignette"); });
    var corps = el("div", { classe: "proposition__corps" });
    while (carte.firstChild) corps.appendChild(carte.firstChild);
    carte.appendChild(vignette);
    carte.appendChild(corps);
    carte.classList.add("proposition--vignette");
  }

  function afficherBilan() {
    var miennes = donnees.filter(function (c) { return c.mien; });
    bilan.textContent = "";
    bilan.hidden = !miennes.length && filtre.value !== "miennes";
    if (!miennes.length) {
      bilan.appendChild(document.createTextNode("Vous n'avez encore proposé aucune correction. Ouvrez une photo, un film ou une fiche de l'arbre, puis « Proposer une correction »."));
      return;
    }
    var n = function (statuts) { return miennes.filter(function (c) { return statuts.indexOf(c.statut) >= 0; }).length; };
    var parties = [];
    var attente = n(["proposée", "à vérifier"]), acceptees = n(["confirmée", "appliquée"]), refusees = n(["rejetée"]);
    if (attente) parties.push(pluriel(attente, "en attente", "en attente"));
    if (acceptees) parties.push(pluriel(acceptees, "acceptée", "acceptées"));
    if (refusees) parties.push(pluriel(refusees, "non retenue", "non retenues"));
    bilan.appendChild(document.createTextNode("Vous avez fait " + pluriel(miennes.length, "proposition", "propositions") + " : " + parties.join(", ") + ". "));
    if (filtre.value !== "miennes") {
      var voir = el("button", { type: "button", classe: "lien-effacer", texte: "Voir mes propositions" });
      voir.addEventListener("click", function () { filtre.value = "miennes"; changer(); });
      bilan.appendChild(voir);
    }
  }

  function afficher() {
    var f = filtre.value;
    var choisies = donnees.filter(function (c) {
      if (f === "toutes") return true;
      if (f === "miennes") return c.mien;
      if (f === "a-valider") return c.certitude && c.certitude.indexOf("sûr(e)") === -1 && !(c.avis && c.avis.confirme) && c.statut === "proposée";
      if (f === "confirmée") return c.statut === "confirmée" || c.statut === "appliquée";
      return c.statut === f;
    });
    liste.textContent = "";
    choisies.forEach(function (c) {
      var carte = C.carteProposition(c, charger);
      var lien = c.personne ? el("a", { href: "../arbre/index.html#" + encodeURIComponent(c.personne.id), texte: "Arbre · " + c.personne.nom })
        : c.film ? el("a", { href: "../films/index.html#" + encodeURIComponent(c.film.id), texte: "Film · " + (c.film.titre || c.film.id) })
        : el("a", { href: "../phototheque/index.html#" + encodeURIComponent(c.photo.numero || c.photo.id), texte: "Photo " + (c.photo.numero || c.photo.id) });
      carte.insertBefore(el("p", { classe: "proposition__photo" }, [lien]), carte.firstChild);
      if (c.mien) carte.insertBefore(suivi(c), carte.querySelector(".proposition__actions"));
      ajouterVignette(carte, c, lien);
      liste.appendChild(carte);
    });
    document.getElementById("compte").textContent = pluriel(choisies.length, "proposition", "propositions") +
      (f === "toutes" ? "" : " sur " + donnees.length);
    afficherBilan();
  }

  function changer() {
    try { history.replaceState(null, "", filtre.value === "miennes" ? "#miennes" : location.pathname + location.search); } catch (e) { /* rien */ }
    if (SITE.marquerRubrique) SITE.marquerRubrique();
    afficher();
  }

  function charger(apres) {
    C.api("").then(function (j) {
      donnees = (j.corrections || []).filter(function (c) { return !c.verification; });
      return donnees.some(function (c) { return c.film; }) ? chargerFilms().then(function () { return j; }) : j;
    }).then(function (j) {
      document.getElementById("outils").hidden = false;
      document.getElementById("acces-administration").hidden = !j.responsable;
      // En vue « Mes propositions », le bilan dit déjà qu'il n'y en a pas
      if (!donnees.length && filtre.value !== "miennes") message("Aucune correction proposée pour l’instant. Ouvrez une fiche de la photothèque, d’un film ou de l’arbre pour en proposer une.");
      else avis.hidden = true;
      afficher();
      if (apres === "retiree") document.getElementById("compte").textContent = "Votre proposition a été retirée. " + document.getElementById("compte").textContent;
    }).catch(function (e) {
      message(/reliée/.test(e.message || "") ? e.message + " Les corrections arrivent pour l'instant par e-mail."
        : "Cette page fonctionne dans l'espace famille, une fois connecté.");
    });
  }

  if (location.hash === "#miennes") filtre.value = "miennes";
  filtre.addEventListener("change", changer);
  // Onglet « Mes propositions » du menu cliqué alors qu'on est déjà sur la page
  window.addEventListener("hashchange", function () {
    var voulu = location.hash === "#miennes" ? "miennes" : (filtre.value === "miennes" ? "toutes" : filtre.value);
    if (voulu === filtre.value) return;
    filtre.value = voulu;
    if (SITE.marquerRubrique) SITE.marquerRubrique();
    if (donnees.length || !avis.hidden) afficher();
  });
  charger();
})();
