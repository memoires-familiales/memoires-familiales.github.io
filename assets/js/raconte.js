/* Le livre raconté en images : les extraits de la voix de Mamili s'enchaînent chapitre par chapitre, avec les
   photos en diaporama. Le choix des photos et le rythme viennent de assets/js/recit.js. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el, R = window.RECIT, V = window.CorrectionsValidees;
  var livre = window.LIVRE || {}, voix = window.VOIX || {}, texte = window.LIVRE_TEXTE || {}, phototheque = window.PHOTOTHEQUE || {};
  var TITRE = 4000;   // le titre du chapitre reste affiché pendant les premières secondes du récit
  var MARQUE = "memoires-livre-raconte", VUES = "memoires-livre-raconte-vues";

  S.avis(voix, "Ces chapitres sont des exemples fictifs, sans son : ils montrent comment la page est organisée. Les enregistrements de Mamili sont réservés à la famille.");

  function relire(cle) { try { return JSON.parse(localStorage.getItem(cle) || "{}") || {}; } catch (e) { return {}; } }
  function ecrire(cle, v) { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* stockage refusé */ } }
  function nomDe(c) { return c.numero ? "Chapitre " + c.numero : "Avant le premier chapitre"; }

  function demarrer() {
    var photos = S.memeNature(phototheque, voix) ? (phototheque.photos || []) : [];
    var chapitres = S.memeNature(livre, voix) ? R.chapitres({ livre: livre, texte: S.memeNature(texte, livre) ? texte : null, voix: voix, photos: photos }) : [];
    var raconte = R.narratrice(photos);
    var cadre = document.getElementById("raconte"), scene = document.getElementById("raconte-scene"), etat = document.getElementById("raconte-etat");
    var liste = document.getElementById("raconte-liste"), depart = document.getElementById("raconte-depart");
    if (!chapitres.length) {
      liste.appendChild(el("li", { classe: "vide-rubrique", texte: "Les chapitres racontés ne sont pas encore disponibles." }));
      return;
    }

    // ---------- La scène : deux couches en fondu, la légende, le titre du chapitre
    var couches = [0, 1].map(function () {
      return el("div", { classe: "raconte__couche" }, [el("img", { classe: "raconte__fond", alt: "" }), el("img", { classe: "raconte__photo", alt: "" })]);
    });
    var legende = el("p", { classe: "raconte__legende", hidden: "" }), titre = el("div", { classe: "raconte__titre" });
    couches.concat([legende, titre]).forEach(function (n) { scene.appendChild(n); });
    var son = new Audio(), titreLu = false, k = -1, n = 0, c = null, plan = null, rang = -1, demande = 0, minuteur = 0, note = 0, verrou = null;
    son.preload = "auto";

    function bouton(texteBouton, action, classe) {
      var b = el("button", { type: "button", classe: "bouton " + (classe || "bouton--discret"), texte: texteBouton });
      b.addEventListener("click", action);
      return b;
    }
    var lecture = bouton("Pause", function () { if (son.paused) jouer(); else son.pause(); }, "raconte__lecture");
    var avant = bouton("Chapitre précédent", function () { ouvrir(k - 1); }), apres = bouton("Chapitre suivant", function () { ouvrir(k + 1); });
    var grand = bouton("Plein écran", function () { agrandir(!cadre.classList.contains("raconte--plein")); });
    [lecture, avant, apres, grand].forEach(function (b) { document.getElementById("raconte-commandes").appendChild(b); });

    // Safari sur iPhone n'a pas de plein écran pour une page : le cadre recouvre alors la fenêtre.
    function agrandir(oui) {
      cadre.classList.toggle("raconte--plein", oui);
      document.documentElement.classList.toggle("raconte-ouvert", oui);
      grand.textContent = oui ? "Quitter le plein écran" : "Plein écran";
      if (oui && cadre.requestFullscreen) cadre.requestFullscreen().catch(function () {});
      else if (!oui && document.fullscreenElement) document.exitFullscreen().catch(function () {});
    }
    document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement) agrandir(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && cadre.classList.contains("raconte--plein")) agrandir(false); });

    // L'écran ne s'éteint pas pendant le récit, quand le navigateur le permet
    function garderAllume(oui) {
      if (verrou) { verrou.then(function (v) { if (v) v.release(); }); verrou = null; }
      if (oui && navigator.wakeLock) verrou = navigator.wakeLock.request("screen").catch(function () { return null; });
    }

    function position() {
      var t = son.currentTime || 0;
      for (var i = 0; i < n; i++) t += c.sons[i].duree;
      return t;
    }
    // Une image chargée est montrée même si le navigateur refuse de la décoder d'avance (decode() échoue parfois).
    function chargee(image) {
      return new Promise(function (oui, non) {
        function pret() {
          if (!image.naturalWidth) { non(); return; }
          var secours = setTimeout(oui, 1500);
          Promise.resolve(image.decode ? image.decode() : null).catch(function () {}).then(function () { clearTimeout(secours); oui(); });
        }
        if (image.complete) pret(); else { image.onload = pret; image.onerror = non; }
      });
    }
    // Le titre ne s'efface que devant une photo : jamais d'écran vide.
    function effacerTitre() { if (titreLu && couches.some(function (x) { return x.classList.contains("visible"); })) titre.classList.add("efface"); }
    function montrer(p) {
      var moi = ++demande, j = couches[0].classList.contains("visible") ? 1 : 0;
      var nouvelle = couches[j], image = nouvelle.lastChild;
      var noms = (p.personnes || []).map(S.nomComplet);
      nouvelle.firstChild.src = S.racine + (p.images.miniature || p.images.web);
      image.src = S.racine + p.images.web;
      image.alt = noms.length ? "Photo de " + noms.join(", ") : "Photo de famille";
      chargee(image).then(function () {
        if (moi !== demande) return;
        nouvelle.classList.add("visible");
        effacerTitre();
        couches[1 - j].classList.remove("visible");
        couches[1 - j].lastChild.alt = "";
        legende.replaceChildren(
          el("span", { texte: noms.join(", ") }),
          el("span", { texte: [p.date && p.date.annee ? p.date.libelle : "", p.lieu && p.lieu.ville].filter(Boolean).join(", ") }),
          p.numero ? el("a", { href: S.racine + "phototheque/index.html#" + encodeURIComponent(p.numero), texte: "Voir la fiche" }) : "");
        legende.hidden = false;
      }, function () { /* image illisible : la précédente reste */ });
    }
    function suivre() {
      if (!c) return;
      etat.textContent = nomDe(c) + ", " + S.temps(position()) + " sur " + S.temps(R.duree(c));
      if (!plan.photos.length) return;
      var r = Math.floor(position() / plan.pas) % plan.photos.length;
      if (r === rang) return;
      rang = r;
      montrer(plan.photos[r]);
      if (plan.photos.length > 1) new Image().src = S.racine + plan.photos[(r + 1) % plan.photos.length].images.web;
    }
    function jouer() {
      if (!son.getAttribute("src")) return;
      var p = son.play();
      if (p) p.catch(function (e) { if (e.name !== "AbortError") indisponible(); });
    }
    function indisponible() {
      lecture.textContent = "Écouter";
      etat.textContent = voix.mode === "demo" ? "Exemple fictif, sans son." : "Cet enregistrement n’a pas pu être lu. Vérifiez la connexion, puis touchez « Écouter ».";
    }
    function lancer(i, t) {
      n = i;
      if (!c.sons[i].audio) { son.removeAttribute("src"); suivre(); indisponible(); return; }
      son.src = S.racine + c.sons[i].audio;
      if (t) son.addEventListener("loadedmetadata", function () { son.currentTime = Math.min(t, Math.max(0, son.duration - 1)); }, { once: true });
      jouer();
      suivre();
    }
    function ouvrir(i, marque) {
      if (!chapitres[i]) return;
      var vues = relire(VUES);
      k = i; c = chapitres[k];
      vues[c.numero] = vues[c.numero] || [];
      plan = R.composer(c, photos, raconte, vues[c.numero]);
      ecrire(VUES, vues);
      rang = -1; demande++;
      couches.forEach(function (x) { x.classList.remove("visible"); });
      legende.hidden = true;
      titre.replaceChildren(el("p", { texte: nomDe(c) }), el("h2", { texte: c.titre }), c.annees ? el("p", { texte: c.annees }) : "");
      titre.classList.remove("efface"); titreLu = false;
      clearTimeout(minuteur);
      // Sans photo, le titre reste à l'écran pendant tout le chapitre
      if (plan.photos.length) minuteur = setTimeout(function () { titreLu = true; effacerTitre(); }, TITRE);
      avant.disabled = k === 0; apres.disabled = k === chapitres.length - 1;
      Array.prototype.forEach.call(liste.querySelectorAll("button"), function (b, j) { if (j === k) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
      depart.hidden = true;
      cadre.hidden = false;
      var m = marque && c.sons[marque.son] ? marque : { son: 0, t: 0 };
      lancer(m.son, m.t);
    }
    function retenir() { if (c && son.getAttribute("src")) ecrire(MARQUE, { numero: c.numero, son: n, t: Math.max(0, Math.floor(son.currentTime) - 3) }); }

    son.addEventListener("timeupdate", function () { suivre(); if (Math.abs(son.currentTime - note) > 5) { note = son.currentTime; retenir(); } });
    son.addEventListener("play", function () { S.ecoute.ceder(true); lecture.textContent = "Pause"; garderAllume(true); });
    son.addEventListener("pause", function () { lecture.textContent = "Écouter"; retenir(); garderAllume(false); });
    son.addEventListener("ended", function () {
      if (n < c.sons.length - 1) lancer(n + 1);
      else if (k < chapitres.length - 1) ouvrir(k + 1);
      else { ecrire(MARQUE, {}); agrandir(false); etat.textContent = "Le récit est terminé."; }
    });
    // Une seule lecture à la fois : ce lecteur n'est pas dans la page, site.js ne le voit pas
    document.addEventListener("play", function (e) { if (e.target !== son) son.pause(); }, true);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && !son.paused) garderAllume(true); });

    // ---------- Départ et liste des chapitres
    function atteindre(i, marque) {
      ouvrir(i, marque);
      cadre.scrollIntoView({ block: "start" });
      lecture.focus({ preventScroll: true });
    }
    var m = relire(MARQUE), reprise = chapitres.map(function (x) { return x.numero; }).indexOf(m.numero);
    if (reprise >= 0) depart.appendChild(bouton("Reprendre : " + (chapitres[reprise].numero ? "chapitre " + chapitres[reprise].numero : "prologue"), function () { atteindre(reprise, m); }, "raconte__depart"));
    depart.appendChild(bouton(reprise >= 0 ? "Depuis le début" : "Écouter depuis le début", function () { atteindre(0); }, reprise >= 0 ? "" : "raconte__depart"));
    depart.hidden = false;

    chapitres.forEach(function (x, i) {
      var nb = R.photosDuChapitre(x, photos, raconte).chapitre.length;
      var b = el("button", { type: "button", classe: "raconte-liste__chapitre" }, [
        el("span", { classe: "numero", texte: x.numero ? String(x.numero) : "" }),
        el("span", { classe: "raconte-liste__titre", texte: x.titre }),
        el("span", { classe: "raconte-liste__meta", texte: [S.temps(R.duree(x)), nb ? S.pluriel(nb, "photo", "photos") : ""].filter(Boolean).join(", ") })
      ]);
      b.addEventListener("click", function () { atteindre(i); });
      liste.appendChild(el("li", { id: "chapitre-" + x.numero }, [b]));
    });
    var cible = S.ancre();
    if (cible) cible.scrollIntoView({ block: "center" });
  }

  // Les corrections de photos acceptées (date, lieu) comptent dans le choix des photos
  (V ? V.pret(window.PHOTOTHEQUE, "photo") : Promise.resolve()).then(demarrer, demarrer);
})();
