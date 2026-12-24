/* Écran de connexion de la télé : un QR code et un code à approuver depuis le téléphone d'un membre.
   La clé de la télé reste dans un cookie que cette page ne voit pas (functions/_lib/televiseurs.js). */
(function () {
  "use strict";
  var ecran = document.getElementById("ecran"), INTERVALLE = 5000;
  var minuteur = 0, fin = 0, bouton = null, demande = 0;

  function el(nom, classe, texte) { var n = document.createElement(nom); if (classe) n.className = classe; if (texte) n.textContent = texte; return n; }
  function modele() {
    try { return JSON.parse(window.Coque.appareil()).modele || ""; } catch (e) { return window.SAMSUNG ? "Télé Samsung" : "Navigateur"; }
  }
  function arreter() { clearTimeout(minuteur); minuteur = 0; }
  function montrer(classe, enfants) {
    var s = el("section", "page connexion " + classe);
    enfants.forEach(function (e) { s.appendChild(e); });
    ecran.replaceChildren(s);
    if (bouton) bouton.focus();
  }

  function message(titre, texte, action) {
    arreter(); fin = 0;
    bouton = el("button", "or", action);
    bouton.addEventListener("click", commencer);
    montrer("message", [el("h1", "", titre), el("p", "", texte), bouton]);
  }
  function panne() { message("La télé n’arrive pas à joindre l’espace famille", "Vérifiez que la télé est bien reliée à Internet, puis appuyez sur OK.", "Réessayer"); }

  function etape(n, texte) { var l = el("li"); l.appendChild(el("b", "", String(n))); l.appendChild(el("span", "", texte)); return l; }
  function afficher(code) {
    var adresse = location.origin + "/connecter/", qr = window.QR.toile(adresse + "?code=" + code.replace("-", ""), 300);
    qr.setAttribute("role", "img"); qr.setAttribute("aria-label", "QR code à photographier avec le téléphone");
    var texte = el("div"), liste = el("ol");
    liste.appendChild(etape(1, "Avec l’appareil photo du téléphone, visez le carré."));
    liste.appendChild(etape(2, "Connectez-vous à l’espace famille, comme d’habitude."));
    liste.appendChild(etape(3, "Vérifiez que le téléphone montre ce code, puis touchez « Connecter cette télé »."));
    bouton = null;
    [el("h1", "", "Connecter cette télé"), liste, el("p", "code", code), el("p", "secours", "Sans appareil photo, ouvrez " + adresse.replace(/^https?:\/\//, "").replace(/\/$/, "") + " et tapez ce code.")]
      .forEach(function (e) { texte.appendChild(e); });
    montrer("", [qr, texte]);
  }

  function commencer() {
    var moi = ++demande;
    arreter();
    fetch("api/code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modele: modele() }) })
      .then(function (r) { return r.json().then(function (j) { return { statut: r.status, j: j }; }); })
      .then(function (r) {
        if (moi !== demande) return;
        if (r.statut === 429) { message("Un peu de patience", r.j.message, "Réessayer"); return; }
        if (r.statut !== 201) { panne(); return; }
        fin = Date.now() + 10 * 60000;
        afficher(r.j.code); attendre();
      }).catch(function () { if (moi === demande) panne(); });
  }

  // Une question toutes les cinq secondes, dix minutes au plus : ensuite, c'est à la personne de redemander un code.
  function attendre() { arreter(); minuteur = setTimeout(verifier, INTERVALLE); }
  function verifier() {
    var moi = demande;
    fetch("api/attente", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (j) {
      if (moi !== demande || !fin) return;
      if (j.etat === "connectee") { arreter(); ecran.replaceChildren(el("p", "attente", "C’est fait. Les souvenirs arrivent…")); location.reload(); }
      else if (j.etat === "expire" || Date.now() > fin) message("Ce code n’est plus valable", "Appuyez sur OK pour en afficher un nouveau.", "Nouveau code");
      else attendre();
    });
  }

  function touche(t) {
    if (t === "ok" && bouton) { bouton.click(); return true; }
    return t !== "retour";
  }
  window.TV = { touche: touche, veille: arreter, reveil: function () { if (fin) verifier(); } };
  document.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); touche("ok"); } });
  function echelle() { var e = Math.min(innerWidth / 960, innerHeight / 540); ecran.style.transform = Math.abs(e - 1) > .02 ? "translate(" + (innerWidth - 960 * e) / 2 + "px, " + (innerHeight - 540 * e) / 2 + "px) scale(" + e + ")" : ""; }
  addEventListener("resize", echelle);
  echelle();
  commencer();
})();
