/* Application Samsung (Tizen) : elle ouvre /tele/accueil?samsung. Ses touches et sa mise en veille, comme la coque Android.
   Samsung ne donne pas ses fonctions à cette page : quitter, c'est revenir à la page de l'application, qui se ferme. */
(function () {
  "use strict";
  if (!/[?&]samsung\b/.test(location.search)) return;
  window.SAMSUNG = true;
  // Les flèches et OK passent par le clavier habituel (tv.js, connexion.js).
  var TOUCHES = { 10009: "retour", 10252: "bascule", 415: "lecture", 19: "pause", 413: "pause", 417: "avance", 412: "recul", 10233: "suivant", 10232: "precedent" };
  function appeler(nom, valeur) { return window.TV && window.TV[nom] ? window.TV[nom](valeur) : false; }
  document.addEventListener("keydown", function (ev) {
    var t = TOUCHES[ev.keyCode];
    if (!t) return;
    ev.preventDefault();
    if (!appeler("touche", t) && t === "retour" && !ev.repeat) { appeler("veille"); history.back(); }
  });
  document.addEventListener("visibilitychange", function () { appeler(document.hidden ? "veille" : "reveil"); });
})();
