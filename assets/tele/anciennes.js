/* Navigateurs de télévision un peu anciens (Samsung de 2019 à 2022 : Chromium 63 à 85) : ce qui leur manque. */
(function () {
  "use strict";
  if (!Element.prototype.replaceChildren) {
    Element.prototype.replaceChildren = function () {
      while (this.firstChild) this.removeChild(this.firstChild);
      for (var i = 0; i < arguments.length; i++) this.appendChild(arguments[i]);
    };
  }
  if (!HTMLImageElement.prototype.decode) HTMLImageElement.prototype.decode = function () { return Promise.resolve(); };
})();
