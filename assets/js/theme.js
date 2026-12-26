/* Thème clair ou sombre du site (V2 « Cinéma patrimonial »). Chargé dans l'en-tête de chaque page, avant
   les styles, pour que la page ne s'affiche jamais un instant dans l'autre thème. Sombre par défaut ; le
   bouton soleil / lune du bandeau et les boutons de « Tout le site » (assets/js/site.js) changent le choix, gardé sur l'appareil. */
(function () {
  "use strict";
  // iPhone et iPad anciens (avant iOS 15.4) : compléments chargés tout de suite, avant les styles et les autres scripts
  if (document.currentScript && (!document.createElement("dialog").showModal || !Element.prototype.replaceChildren || !String.prototype.matchAll)) {
    document.write('<script src="' + document.currentScript.src.replace(/theme\.js.*$/, "anciens.js") + '"><\/script>');
  }
  // Zoom à deux doigts : la page garde sa taille, seules les photos s'agrandissent (zoom.js)
  var vue = document.querySelector('meta[name="viewport"]');
  if (vue) vue.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no";
  if (document.currentScript) {
    var zoom = document.createElement("script");
    zoom.src = document.currentScript.src.replace(/theme\.js.*$/, "zoom.js");
    document.head.appendChild(zoom);
  }
  var CLE = "memoires-theme", racine = document.documentElement;
  function appliquer(theme) {
    racine.setAttribute("data-theme", theme);
    var couleur = document.querySelector('meta[name="theme-color"]');
    if (!couleur) {
      couleur = document.createElement("meta");
      couleur.name = "theme-color";
      document.head.appendChild(couleur);
    }
    couleur.content = theme === "clair" ? "#f6f0e4" : "#101311";
  }
  var choix = null;
  try { choix = localStorage.getItem(CLE); } catch (e) { /* stockage indisponible : thème par défaut */ }
  appliquer(choix === "clair" ? "clair" : "sombre");
  window.THEME = {
    actuel: function () { return racine.getAttribute("data-theme"); },
    changer: function (theme) {
      appliquer(theme);
      try { localStorage.setItem(CLE, theme); } catch (e) { /* valable pour cette page seulement */ }
      document.dispatchEvent(new CustomEvent("memoires-theme"));   // met à jour les boutons déjà affichés
    }
  };
})();
