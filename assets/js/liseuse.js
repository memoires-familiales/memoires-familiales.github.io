/* Affichage de la liseuse (livre/lire.html) : fond clair, sépia ou nuit, indépendant du thème du site ; taille
   du texte, interligne, police ; marque-pages. Tout est gardé sur cet appareil, rien n'est envoyé.
   lecture.js place les marque-pages et l'avancée par window.LISEUSE. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var CLE = "memoires-liseuse", CLE_SIGNETS = "memoires-signets" + (document.body.dataset.livre ? "-" + document.body.dataset.livre : ""), SIGNETS_MAX = 40;
  var page = document.querySelector(".lecture-page");
  var panneau = document.getElementById("lecture-reglages"), ouvrir = document.getElementById("ouvrir-reglages");
  if (!page || !panneau) return;

  function lire(cle, defaut) { try { return JSON.parse(localStorage.getItem(cle)) || defaut; } catch (e) { return defaut; } }
  function ecrire(cle, v) { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } }

  var TAILLES = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
  var CHOIX = [
    { cle: "fond", titre: "Fond", valeurs: [["clair", "Clair"], ["sepia", "Sépia"], ["nuit", "Nuit"]] },
    { cle: "interligne", titre: "Interligne", valeurs: [["serre", "Serré"], ["normal", "Normal"], ["aere", "Aéré"]] },
    { cle: "police", titre: "Police", valeurs: [["livre", "Du livre"], ["simple", "Simple"]] }
  ];
  var reglages = Object.assign({ fond: "sepia", taille: 1, interligne: "normal", police: "livre" }, lire(CLE, {}));
  if (!TAILLES[reglages.taille]) reglages.taille = 1;

  function appliquer() {
    CHOIX.forEach(function (c) { page.setAttribute("data-" + c.cle, reglages[c.cle]); });
    page.style.setProperty("--lecture-taille", TAILLES[reglages.taille]);
  }
  // Changer la taille déplace le texte : on garde sous les yeux le paragraphe qu'on lisait
  function regler(cle, valeur) {
    var repere = Array.prototype.filter.call(document.querySelectorAll(".lecture__texte > *"), function (n) { return n.getBoundingClientRect().bottom > 160; })[0];
    var avant = repere && repere.getBoundingClientRect().top;
    reglages[cle] = valeur;
    appliquer();
    ecrire(CLE, reglages);
    if (repere && window.scrollY > 200) window.scrollBy(0, repere.getBoundingClientRect().top - avant);
  }
  appliquer();

  function groupe(c) {
    return el("div", { classe: "lecture-reglages__groupe", role: "group", "aria-label": c.titre }, [el("span", { texte: c.titre })].concat(c.valeurs.map(function (v) {
      var b = el("button", { type: "button", "data-valeur": v[0], "aria-pressed": String(reglages[c.cle] === v[0]), texte: v[1] });
      b.addEventListener("click", function () {
        regler(c.cle, v[0]);
        Array.prototype.forEach.call(b.parentNode.querySelectorAll("button"), function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      });
      return b;
    })));
  }
  function groupeTaille() {
    var moins = el("button", { type: "button", "aria-label": "Texte du livre plus petit", texte: "A−" });
    var plus = el("button", { type: "button", "aria-label": "Texte du livre plus grand", texte: "A+" });
    function maj() { moins.disabled = reglages.taille === 0; plus.disabled = reglages.taille === TAILLES.length - 1; }
    [[moins, -1], [plus, 1]].forEach(function (x) { x[0].addEventListener("click", function () { regler("taille", reglages.taille + x[1]); maj(); }); });
    maj();
    return el("div", { classe: "lecture-reglages__groupe", role: "group", "aria-label": "Taille du texte" }, [el("span", { texte: "Taille" }), moins, plus]);
  }
  var zoneSignets = el("div", { classe: "lecture-signets" });
  var allerPage = document.getElementById("aller-page");
  [groupe(CHOIX[0]), groupeTaille(), groupe(CHOIX[1]), groupe(CHOIX[2])].forEach(function (n) { panneau.insertBefore(n, allerPage); });
  panneau.appendChild(zoneSignets);

  function basculer(oui) {
    panneau.hidden = !oui;
    ouvrir.setAttribute("aria-expanded", String(oui));
  }
  ouvrir.addEventListener("click", function () { basculer(panneau.hidden); });
  panneau.addEventListener("submit", function () { basculer(false); });
  panneau.addEventListener("click", function (e) { if (e.target.closest("a")) basculer(false); });

  // La barre reste sous le bandeau du site : sa place, et la marge des liens vers un passage
  var bandeau = document.querySelector(".bandeau"), barre = document.querySelector(".lecture-barre .lecture-outils");
  function placer() {
    page.style.setProperty("--bandeau-haut", bandeau.offsetHeight + "px");
    page.style.setProperty("--lecture-haut", bandeau.offsetHeight + barre.offsetHeight + "px");
    document.documentElement.style.scrollPaddingTop = bandeau.offsetHeight + barre.offsetHeight + 16 + "px";
  }
  if (window.ResizeObserver) [bandeau, barre].forEach(function (n) { new ResizeObserver(placer).observe(n); });
  placer();
  panneau.addEventListener("keydown", function (e) { if (e.key === "Escape") { basculer(false); ouvrir.focus(); } });

  /* ---------- Marque-pages : { chapitre, bloc (identifiant du paragraphe), titre } ---------- */

  function signets() { return lire(CLE_SIGNETS, []); }
  function rendreSignets() {
    var liste = signets();
    zoneSignets.textContent = "";
    zoneSignets.appendChild(el("span", { texte: "Mes marque-pages" }));
    if (!liste.length) zoneSignets.appendChild(el("p", { classe: "discret", texte: "Aucun pour le moment. « Marquer la page » en pose un là où vous lisez, sur cet appareil." }));
    else zoneSignets.appendChild(el("ul", null, liste.map(function (s) {
      var oter = el("button", { type: "button", "aria-label": "Retirer ce marque-page : " + s.titre, texte: "Retirer" });
      oter.addEventListener("click", function () {
        ecrire(CLE_SIGNETS, signets().filter(function (x) { return x.bloc !== s.bloc; }));
        rendreSignets();
        window.LISEUSE.surChangement();
      });
      return el("li", null, [el("a", { href: "#chapitre-" + s.chapitre + "&bloc=" + s.bloc }, [el("strong", { texte: s.titre }), s.debut ? el("small", { texte: s.debut + "…" }) : null]), oter]);
    })));
  }
  rendreSignets();

  window.LISEUSE = {
    surChangement: function () { /* posé par lecture.js */ },
    marque: function (blocs) { return signets().filter(function (s) { return blocs.indexOf(s.bloc) >= 0; })[0] || null; },
    poser: function (signet) {
      ecrire(CLE_SIGNETS, [signet].concat(signets().filter(function (s) { return s.bloc !== signet.bloc; })).slice(0, SIGNETS_MAX));
      rendreSignets();
    },
    oter: function (bloc) { ecrire(CLE_SIGNETS, signets().filter(function (s) { return s.bloc !== bloc; })); rendreSignets(); }
  };
})();
