/* Page « Connecter une télé » : approuver, depuis un compte de la famille, le code montré par la télé ;
   voir et déconnecter ses télés (toutes, pour l'administrateur). API : functions/api/televiseurs.js. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el, API = S.racine + "api/televiseurs";
  function id(n) { return document.getElementById(n); }
  var saisie = id("saisie-code"), demande = id("demande"), message = id("message-tele"), liste = id("liste-teles"), boutonToutes = id("toutes-les-teles");
  if (!saisie) return;
  var code = "", toutes = false;

  if (!S.espaceFamille || !/^https?:$/.test(location.protocol)) {
    message.textContent = "Les télés se connectent depuis l’espace famille.";
    return;
  }

  function appeler(suite, corps) {
    return window.fetch(API + suite, corps ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }
      : { credentials: "same-origin", cache: "no-store" })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(j.message || "L’espace famille ne répond pas. Réessayez dans un instant.");
          return j;
        });
      }, function () { throw new Error("L’espace famille ne répond pas. Vérifiez votre connexion."); });
  }
  function dire(t) { message.textContent = t; }
  function date(iso) { return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); }
  // Un bouton touché deux fois n'envoie qu'une demande
  function pendant(b, promesse) { b.disabled = true; return promesse.catch(function (e) { dire(e.message); }).then(function () { b.disabled = false; }); }

  function chercher(t) {
    dire("");
    return appeler("?code=" + encodeURIComponent(t)).then(function (c) {
      code = c.code;
      id("code-demande").textContent = code;
      saisie.hidden = true; demande.hidden = false;
      demande.parentNode.classList.add("connecter--demande");
    });
  }
  function fermerDemande() { code = ""; demande.hidden = true; saisie.hidden = false; demande.parentNode.classList.remove("connecter--demande"); id("code").value = ""; }

  saisie.addEventListener("submit", function (e) { e.preventDefault(); pendant(saisie.querySelector("button"), chercher(id("code").value)); });
  demande.addEventListener("submit", function (e) {
    e.preventDefault();
    var nom = id("nom-tele").value.trim();
    pendant(demande.querySelector("[type=submit]"), appeler("", { action: "approuver", code: code, nom: nom }).then(function () {
      fermerDemande(); id("nom-tele").value = "";
      dire("C’est fait. La télé affiche les souvenirs dans quelques secondes.");
      return charger();
    }, function (x) { fermerDemande(); throw x; }));
  });
  id("refuser").addEventListener("click", function () {
    pendant(this, appeler("", { action: "refuser", code: code }).then(function () { fermerDemande(); dire("La demande est refusée. Cette télé n’a accès à rien."); }));
  });

  id("demander-installation").addEventListener("click", function () {
    var b = this;
    dire("");
    pendant(b, appeler("", { action: "installation" }).then(function (j) {
      id("code-installation").textContent = j.code;
      id("duree-installation").textContent = "Valable " + j.minutes + " minutes, pour le téléchargement seulement. La télé montrera ensuite un autre code, à approuver en haut de cette page.";
      id("duree-installation").hidden = false;
      b.textContent = "Obtenir un autre code";
    }));
  });

  function ligne(t) {
    var b = el("button", { type: "button", classe: "bouton bouton--discret", texte: "Déconnecter", "aria-label": "Déconnecter la télé " + t.nom });
    b.addEventListener("click", function () {
      if (!b.dataset.sur) { b.dataset.sur = "1"; b.textContent = "Oui, déconnecter"; return; }
      pendant(b, appeler("", { action: "retirer", id: t.id }).then(function () { dire("La télé « " + t.nom + " » est déconnectée."); return charger(); }));
    });
    var details = [t.membre ? "Connectée par " + t.membre : "", t.modele, "depuis le " + date(t.connecte_le), t.vu_le ? "ouverte le " + date(t.vu_le) : "",
      t.active === false ? "accès fermé : compte non autorisé" : ""].filter(Boolean).join(", ");
    return el("li", {}, [el("div", {}, [el("p", {}, [el("strong", { texte: t.nom })]), el("p", { classe: "discret", texte: details })]), b]);
  }
  function charger() {
    return appeler(toutes ? "?toutes=1" : "").then(function (j) {
      boutonToutes.hidden = !j.admin || toutes;
      id("titre-teles").textContent = toutes ? "Les télés de la famille" : "Mes télés";
      liste.replaceChildren.apply(liste, j.teles.length ? j.teles.map(ligne) : [el("li", { classe: "discret", texte: "Aucune télé connectée pour le moment." })]);
    });
  }
  boutonToutes.addEventListener("click", function () { toutes = true; pendant(boutonToutes, charger()); });

  charger().catch(function (e) { dire(e.message); });
  var recu = new URLSearchParams(location.search).get("code");
  if (recu) {
    history.replaceState(null, "", location.pathname);   // le code ne reste ni dans l'adresse ni dans l'historique
    chercher(recu).catch(function (e) { dire(e.message); });
  }
})();
