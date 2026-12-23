/* Favoris personnels (V2) : le bouton cœur « Favoris » des photos, films, enregistrements, chapitres, recettes,
   archives et personnes. Gardés par le serveur au compte connecté (/api/favoris) : on les retrouve sur tous ses
   appareils, et seuls la personne et l'administrateur les voient. Rien n'en est tiré pour le fil des autres.
   À ne pas confondre avec « favori » dans les données des photos : choix éditorial, repris d'Apple Photos.
   Une seule demande par quart d'heure et par onglet, jamais une par carte. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var CLE = "memoires-favoris", DUREE = 15 * 60000;
  var actifs = S.espaceFamille && /^https?:$/.test(location.protocol) && !!window.fetch;
  var liste = null, demande = null;

  function garder() { try { sessionStorage.setItem(CLE, JSON.stringify({ le: Date.now(), favoris: liste })); } catch (e) { /* rien */ } }
  function charger() {
    if (demande) return demande;
    try {
      var g = JSON.parse(sessionStorage.getItem(CLE) || "null");
      if (g && Date.now() - g.le < DUREE && Array.isArray(g.favoris)) { liste = g.favoris; return (demande = Promise.resolve(liste)); }
    } catch (e) { /* mémoire illisible : on demande */ }
    return (demande = window.fetch(S.racine + "api/favoris", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (j) { liste = j.favoris || []; garder(); return liste; })
      .catch(function (e) { demande = null; throw e; }));
  }
  function est(type, id) { return (liste || []).some(function (f) { return f.type === type && f.id === id; }); }
  function changer(type, id, oui) {
    return window.fetch(S.racine + "api/favoris", { method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: type, id: id, favori: oui }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.message || ""); }); })
      .then(function () {
        liste = (liste || []).filter(function (f) { return !(f.type === type && f.id === id); });
        if (oui) liste.unshift({ type: type, id: id, le: new Date().toISOString() });
        garder();
        document.dispatchEvent(new CustomEvent("favoris", { detail: { type: type, id: id, favori: oui } }));
      });
  }

  // Bouton cœur, ou null hors de l'espace famille. titre : pour la lecture d'écran (« Favoris : Été 1958 »)
  function bouton(type, id, titre) {
    if (!actifs || !id) return null;
    id = String(id);
    var texte = el("span", { texte: "Favoris" });
    var b = el("button", { type: "button", classe: "bouton-favori", "aria-pressed": "false", "aria-label": "Favoris" + (titre ? " : " + titre : "") }, [S.icone("favori"), texte]);
    function maj() { b.setAttribute("aria-pressed", String(est(type, id))); b.title = est(type, id) ? "Retirer de mes favoris" : "Ajouter à mes favoris"; }
    maj();
    charger().then(maj, function () { /* base absente : le bouton le dira à l'appui */ });
    b.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      if (b.getAttribute("aria-busy") === "true") return;
      b.setAttribute("aria-busy", "true");
      charger().then(function () { return changer(type, id, !est(type, id)); }).then(function () { texte.textContent = "Favoris"; }, function (err) {
        // jamais de cœur plein si l'enregistrement a échoué
        texte.textContent = "Non enregistré";
        b.title = err.message || "Réessayez dans un instant.";
        setTimeout(function () { texte.textContent = "Favoris"; }, 4000);
      }).then(function () { b.removeAttribute("aria-busy"); maj(); });
    });
    document.addEventListener("favoris", maj);
    return b;
  }

  window.FAVORIS = { actifs: actifs, charger: charger, est: est, changer: changer, bouton: bouton };
})();
