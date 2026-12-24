/* iPhone et iPad anciens (iOS et iPadOS 12 à 15.3) : ce qui manque à leur Safari. Chargé par theme.js, dans
   l'en-tête, seulement quand quelque chose manque : les navigateurs récents ne le téléchargent jamais.
   Les cadres d'images sans « aspect-ratio » sont traités dans les feuilles de style (@supports not). */
(function () {
  "use strict";
  if (!Element.prototype.replaceChildren) {
    Element.prototype.replaceChildren = function () {
      while (this.firstChild) this.removeChild(this.firstChild);
      this.append.apply(this, arguments);
    };
  }
  if (!String.prototype.matchAll) {
    String.prototype.matchAll = function (motif) {   // un tableau suffit au site, qui le parcourt une fois
      var copie = new RegExp(motif.source, motif.flags), trouves = [], m;
      while ((m = copie.exec(this))) { trouves.push(m); if (!m[0]) copie.lastIndex++; }
      return trouves;
    };
  }

  // Les fenêtres des photos, des films, des recettes et des corrections sont des <dialog>, inconnus avant 15.4
  if (document.createElement("dialog").showModal) return;
  var style = document.createElement("style");
  style.textContent =
    "dialog{position:fixed;top:0;right:0;bottom:0;left:0;box-sizing:border-box;margin:auto;width:-webkit-fit-content;height:-webkit-fit-content;padding:1rem;border:1px solid;overflow:auto;background:#fff}" +
    "dialog:not([open]){display:none!important}" +
    // toute la hauteur visible : « 100vh » passe sous les barres de Safari, « 100dvh » n'existe pas encore
    "dialog.fiche[open],dialog.document-ouvert[open]{height:auto;max-height:none}" +
    ".fond-dialogue{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(20,18,15,.65)}";
  document.head.appendChild(style);   // avant les feuilles du site, qui gardent donc le dernier mot

  var ouverts = [], dernierBouton = null, P = Object.getPrototypeOf(document.createElement("dialog"));   // là-bas, un élément inconnu
  function fermer() {
    if (!this.open) return;
    var rang = ouverts.indexOf(this), etat = ouverts.splice(rang, 1)[0], d = this;
    this.removeAttribute("open");
    if (etat && etat._fond) { etat._fond.remove(); etat._fond = null; }
    if (d._avant && d._avant.focus) d._avant.focus();
    setTimeout(function () { d.dispatchEvent(new Event("close")); });
  }
  Object.defineProperty(P, "open", {
    configurable: true,
    get: function () { return this.hasAttribute("open"); },
    set: function (oui) { this.toggleAttribute("open", !!oui); }
  });
  P.close = fermer;
  P.showModal = function () {
    if (this.open) return;
    var d = this, rang = 1100 + 2 * ouverts.length;
    d._avant = document.activeElement;
    d._fond = document.createElement("div");
    d._fond.className = "fond-dialogue";
    d._fond.style.zIndex = rang;
    d._fond.addEventListener("click", function () { d.dispatchEvent(new MouseEvent("click")); });   // toucher à côté
    d.parentNode.insertBefore(d._fond, d);
    d.style.zIndex = rang + 1;
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-modal", "true");
    d.setAttribute("open", "");
    ouverts.push(d);
    var premier = d.querySelector("[autofocus]") || d.querySelector("button:not([disabled]), a[href], input, select, textarea");
    if (premier) premier.focus();
  };
  document.addEventListener("click", function (e) { dernierBouton = e.target.closest ? e.target.closest("button") : null; }, true);
  document.addEventListener("submit", function (e) {
    if (e.defaultPrevented || e.target.getAttribute("method") !== "dialog") return;
    e.preventDefault();
    var d = e.target.closest("dialog");
    d.returnValue = dernierBouton ? dernierBouton.value : "";
    d.close();
  });
  document.addEventListener("keydown", function (e) {
    var d = ouverts[ouverts.length - 1];
    if (e.key !== "Escape" || !d) return;
    e.preventDefault();
    e.stopPropagation();
    d.close();
  }, true);
})();
