/* Lien entre l'interface télé et l'espace famille : applique les corrections validées aux catalogues du site,
   puis ouvre l'interface (tv.js). Vérifie de temps en temps que la télé est toujours autorisée. */
(function () {
  "use strict";
  // Ce qu'attend assets/js/corrections-validees.js : la même adresse relative que sur le site, sous /tele/.
  window.SITE = { espaceFamille: true, racine: "" };
  var PERIODE = 15 * 60000, FRAIS = 6 * 3600000, ouverte = Date.now(), derniere = Date.now();

  var lecture = "";
  function interroger() {
    derniere = Date.now();
    return fetch("api/etat", { cache: "no-store" }).then(function (r) {
      if (r.status === 401) location.reload();
      return r.ok ? r.json() : {};
    }).then(function (j) { if (j.lecture) lecture = j.lecture; }).catch(function () { /* coupure : on garde l'écran */ });
  }
  window.LIEN = {
    // Adresse d'un son ou d'un film. Le lecteur des télés Samsung n'envoie pas toujours le cookie : la clé de lecture est dans l'adresse.
    media: function (u) { return lecture && !window.Coque ? u + "?lecture=" + encodeURIComponent(lecture) : u; },
    // Une photo ou un son refusé : la télé a peut-être été déconnectée. Une question par minute au plus.
    echec: function () { if (Date.now() - derniere > 60000) interroger(); },
    // Au retour sur l'application : après quelques heures, on recharge pour montrer les nouveautés du site.
    reveil: function () { if (Date.now() - ouverte > FRAIS) location.reload(); else if (Date.now() - derniere > 60000) interroger(); }
  };
  setInterval(function () { if (!document.hidden && Date.now() - derniere >= PERIODE) interroger(); }, 60000);

  function panne() {
    var ecran = document.getElementById("ecran"), s = document.createElement("section"), b = document.createElement("button");
    s.className = "page connexion message";
    [["h1", "Les souvenirs n’arrivent pas"], ["p", "Vérifiez que la télé est bien reliée à Internet, puis appuyez sur OK."]].forEach(function (x) {
      var n = document.createElement(x[0]); n.textContent = x[1]; s.appendChild(n);
    });
    b.className = "or"; b.textContent = "Réessayer"; b.addEventListener("click", function () { location.reload(); });
    s.appendChild(b); ecran.replaceChildren(s); b.focus();
    window.TV = { touche: function (t) { if (t === "ok") b.click(); return t !== "retour"; }, veille: function () {}, reveil: function () { location.reload(); } };
  }

  document.addEventListener("DOMContentLoaded", function () {
    var V = window.CorrectionsValidees;
    if (!window.PHOTOTHEQUE || !window.CATALOGUE || !V) { panne(); return; }
    Promise.all([V.pret(window.PHOTOTHEQUE, "photo"), V.pret(window.FILMS, "film"), window.Coque ? null : interroger()]).then(function () {
      var s = document.createElement("script");
      s.src = "app/tv.js"; s.onerror = panne;
      s.onload = function () { var p = document.createElement("script"); p.src = "app/souris.js"; document.body.appendChild(p); };
      document.body.appendChild(s);
    });
  });
})();
