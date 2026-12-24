/* Interface télé au pointeur : le navigateur des télés Samsung déplace souvent une flèche au lieu d'envoyer les touches.
   Rien n'apparaît tant qu'aucun pointeur ne bouge ; la télécommande garde son fonctionnement (tv.js). */
(function () {
  "use strict";
  var T = window.TV, zone = null, x = null, y = null, molette = 0;
  if (!T || !T.ecran) return;

  function bouton(classe, texte, nom, action) {
    var b = document.createElement("button");
    b.className = classe; b.textContent = texte; b.tabIndex = -1; b.setAttribute("aria-label", nom);
    b.addEventListener("click", function (ev) { action(ev); placer(); });
    zone.appendChild(b);
    return b;
  }
  function feuilleter(d) { return function (ev) { var e = T.ecran(); if (e.feuilleter) e.feuilleter(d, ev.clientY); }; }
  function creer() {
    zone = document.createElement("div"); zone.className = "pointeur";
    bouton("haut", "▲", "Monter", function () { T.ecran().defiler(-1); });
    bouton("bas", "▼", "Descendre", function () { T.ecran().defiler(1); });
    bouton("gauche", "◀", "Cartes précédentes", feuilleter(-1));
    bouton("droite", "▶", "Cartes suivantes", feuilleter(1));
    bouton("retour", "← Retour", "Retour", function () { T.touche("retour"); });
    document.body.appendChild(zone);
    T.echelle();
  }
  // Pages : des flèches au bord. Lecteurs : leur propre barre, qui a déjà un bouton Retour.
  function placer() {
    if (!zone) return;
    var e = T.ecran(), page = !!e.feuilleter;
    ["haut", "bas", "gauche", "droite"].forEach(function (c) { zone.querySelector("." + c).hidden = !page; });
    zone.querySelector(".retour").hidden = !!e.commandes || T.profondeur() < 2;
  }

  document.addEventListener("mousemove", function (ev) {
    if (x === ev.clientX && y === ev.clientY) return;   // événement sans mouvement : la page a bougé sous le pointeur
    var premier = x === null;
    x = ev.clientX; y = ev.clientY;
    if (premier) return;
    if (!zone) creer();
    placer();
    if (T.ecran().commandes) T.ecran().commandes();
  });
  document.addEventListener("mouseover", function (ev) {
    var b = ev.target.closest && ev.target.closest("#ecran button"), e = T.ecran();
    if (!zone || !b || !e.viser) return;
    e.viser(b); b.focus({ preventScroll: true });
  });
  document.addEventListener("click", function (ev) {
    var e = T.ecran();
    if (zone && e.commandes && !ev.target.closest("button, .barre")) T.touche("bascule");   // toucher l'image : pause ou reprise
    placer();
  });
  document.addEventListener("wheel", function (ev) {
    if (Date.now() - molette < 250 || !ev.deltaY || !T.ecran().feuilleter) return;
    molette = Date.now();
    T.ecran().defiler(ev.deltaY > 0 ? 1 : -1);
  }, { passive: true });

  // Touche Retour d'un navigateur (l'application, elle, transmet la touche) : revenir à l'écran précédent, pas quitter la page.
  if (!window.Coque && !window.SAMSUNG && history.pushState) {
    if (!(history.state && history.state.tele)) history.pushState({ tele: 1 }, "");
    addEventListener("popstate", function () {
      if (T.touche("retour")) { history.pushState({ tele: 1 }, ""); placer(); } else history.back();
    });
  }
})();
