// Page /administration/films : envoi des films vers Cloudflare R2 par morceaux de 10 Mio.
// La barre avance en continu (octets envoyés), avec le débit et le temps restant, pour chaque film et pour
// l'ensemble ; un morceau qui échoue (connexion coupée, erreur passagère) est renvoyé jusqu'à 3 fois ;
// l'écran reste allumé pendant l'envoi quand le navigateur le permet (6/12/2026 : une connexion lente
// laissait la barre à 0 % plusieurs minutes, on croyait l'envoi bloqué).
(function () {
  "use strict";
  var PARTIE = 10 * 1024 * 1024;                 // R2 : 5 Mio au moins par morceau (sauf le dernier)
  var ESSAIS = [2000, 5000, 15000];              // attentes avant chaque nouvel essai d'un morceau
  var lot = { total: 0, envoye: 0, debut: 0, films: 0, fait: 0 };
  var resumeLot = null, verrouEcran = null;
  var message = document.getElementById("message-films");
  var liste = document.getElementById("liste-films-r2");
  var envois = document.getElementById("envois-films");
  var choix = document.getElementById("fichiers-films");
  var presents = new Set();

  function taille(o) {
    return o >= 1073741824 ? (o / 1073741824).toFixed(2).replace(".", ",") + " Go" : Math.round(o / 1048576) + " Mo";
  }
  function el(tag, attrs, texte) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (texte != null) n.textContent = texte;
    return n;
  }
  // Nom du kit (VHS001-M001-S001_00-00-00_00-03-49.mp4) → nom court (VHS001-S001.mp4)
  function cleDepuisNom(nom) {
    var m = /^((?:VHS|VHSC|DVD|CD|DV|NUM|8MM)\d{3}|(?:HI8|V8|D8|S8|8MM)-\d{3})-M\d{3}-(S\d{3})_[\d-]+_[\d-]+\.(mp4|jpg)$/i.exec(nom);
    return m ? m[1].toUpperCase() + "-" + m[2].toUpperCase() + "." + m[3].toLowerCase() : nom;
  }
  function api(chemin, options) {
    return fetch("/api/films/" + chemin, Object.assign({ credentials: "same-origin" }, options || {})).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.message || ("Erreur " + r.status));
        return j;
      });
    });
  }
  function postJSON(chemin, corps) {
    return api(chemin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  }
  function duree(s) {
    if (!isFinite(s) || s < 0) return "";
    if (s < 60) return "moins d’une minute";
    var m = Math.round(s / 60);
    return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0");
  }
  function debit(octets, depuis) {
    var s = (Date.now() - depuis) / 1000;
    return s > 2 ? octets / s : 0;
  }
  function ligneDebit(envoye, total, depuis) {
    var v = debit(envoye, depuis);
    var morceaux = [taille(envoye) + " sur " + taille(total)];
    if (v) morceaux.push((v / 1048576).toFixed(2).replace(".", ",") + " Mo/s", "reste " + duree((total - envoye) / v));
    return morceaux.join(" · ");
  }
  function majLot() {
    if (!resumeLot) return;
    resumeLot.textContent = "Film " + Math.min(lot.fait + 1, lot.films) + " sur " + lot.films + " · " + ligneDebit(lot.envoye, lot.total, lot.debut);
  }
  // Un morceau envoyé par XMLHttpRequest, pour suivre les octets partis (fetch ne le permet pas)
  function envoyerMorceau(chemin, morceau, surProgres) {
    return new Promise(function (ok, ko) {
      var x = new XMLHttpRequest();
      x.open("PUT", "/api/films/" + chemin);
      x.withCredentials = true;
      x.upload.onprogress = function (e) { surProgres(e.loaded); };
      x.onload = function () {
        var j = {};
        try { j = JSON.parse(x.responseText); } catch (e) { /* réponse vide */ }
        if (x.status >= 200 && x.status < 300) return ok(j);
        var err = new Error(j.message || ("Erreur " + x.status));
        err.definitif = x.status >= 400 && x.status < 500 && x.status !== 408 && x.status !== 429;
        ko(err);
      };
      x.onerror = x.ontimeout = function () { ko(new Error("Connexion interrompue")); };
      x.send(morceau);
    });
  }
  function attendre(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function garderEcranAllume(oui) {
    try {
      if (oui && !verrouEcran && navigator.wakeLock) {
        navigator.wakeLock.request("screen").then(function (v) { verrouEcran = v; v.addEventListener("release", function () { verrouEcran = null; }); }).catch(function () {});
      } else if (!oui && verrouEcran) { verrouEcran.release(); verrouEcran = null; }
    } catch (e) { /* navigateur sans verrou d'écran */ }
  }
  // Le verrou tombe quand l'onglet passe en arrière-plan : on le reprend au retour si l'envoi continue
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && lot.fait < lot.films) garderEcranAllume(true);
  });
  function charger() {
    return api("liste").then(function (j) {
      presents = new Set(j.films.map(function (f) { return f.cle; }));
      liste.textContent = "";
      message.textContent = "";
      if (!j.films.length) { liste.appendChild(el("p", {}, "Aucun film en ligne pour l’instant.")); return; }
      var table = el("table", { class: "table-membres" });
      var tete = el("tr");
      ["Fichier", "Taille", "Envoyé le", "Adresse à mettre dans prive/films.js"].forEach(function (t) { tete.appendChild(el("th", {}, t)); });
      table.appendChild(tete);
      var total = 0;
      j.films.sort(function (a, b) { return a.cle.localeCompare(b.cle); }).forEach(function (f) {
        total += f.taille;
        var tr = el("tr");
        var lien = el("td"); lien.appendChild(el("a", { href: "/prive/videos/" + f.cle, target: "_blank", rel: "noopener" }, f.cle));
        tr.appendChild(lien);
        tr.appendChild(el("td", {}, taille(f.taille)));
        tr.appendChild(el("td", {}, f.date ? new Date(f.date).toLocaleString("fr-FR") : "—"));
        tr.appendChild(el("td", {}, "prive/videos/" + f.cle));
        table.appendChild(tr);
      });
      var cadre = el("div", { class: "defilement-table" }); cadre.appendChild(table); liste.appendChild(cadre);
      liste.appendChild(el("p", { class: "resume" }, j.films.length + " fichier(s), " + taille(total) + " au total (gratuit jusqu’à 10 Go)."));
      message.textContent = "";
    }).catch(function (e) { message.textContent = e.message; });
  }
  function envoyer(fichier, ligne) {
    var cle = cleDepuisNom(fichier.name);
    var etat = el("span", { class: "etat-envoi" }, "En attente");
    var barre = el("progress", { max: "100", value: "0" });
    ligne.appendChild(el("b", {}, cle));
    ligne.appendChild(document.createTextNode(" (" + fichier.name + ", " + taille(fichier.size) + ") "));
    ligne.appendChild(barre);
    ligne.appendChild(document.createTextNode(" "));
    ligne.appendChild(etat);
    if (presents.has(cle)) { etat.textContent = "Déjà en ligne : laissé tel quel."; barre.value = 100; return Promise.resolve(); }
    var upload, parties = [], nombre = Math.max(1, Math.ceil(fichier.size / PARTIE));
    var acquis = 0, depuis = Date.now(), dejaLot = lot.envoye;
    barre.max = fichier.size;
    etat.textContent = "Envoi…";
    function montrer(enCours) {
      var envoye = acquis + enCours;
      barre.value = envoye;
      etat.textContent = "Envoi… " + Math.floor(100 * envoye / fichier.size) + " % · " + ligneDebit(envoye, fichier.size, depuis);
      lot.envoye = dejaLot + envoye;
      majLot();
    }
    return postJSON("debut", { cle: cle }).then(function (j) {
      upload = j.upload;
      var n = 0;
      function suivante() {
        if (n >= nombre) return Promise.resolve();
        var numero = ++n;
        var morceau = fichier.slice((numero - 1) * PARTIE, Math.min(fichier.size, numero * PARTIE));
        var chemin = "partie?cle=" + encodeURIComponent(cle) + "&upload=" + encodeURIComponent(upload) + "&n=" + numero;
        function essai(k) {
          return envoyerMorceau(chemin, morceau, montrer).catch(function (e) {
            if (e.definitif || k >= ESSAIS.length) throw e;
            montrer(0);
            etat.textContent = e.message + " : nouvel essai dans " + Math.round(ESSAIS[k] / 1000) + " s…";
            return attendre(ESSAIS[k]).then(function () { return essai(k + 1); });
          });
        }
        return essai(0).then(function (p) {
          parties.push({ partNumber: p.n, etag: p.etag });
          acquis += morceau.size;
          montrer(0);
          return suivante();
        });
      }
      return suivante();
    }).then(function () {
      return postJSON("fin", { cle: cle, upload: upload, parties: parties });
    }).then(function (r) {
      barre.value = barre.max;
      etat.textContent = "En ligne (" + taille(r.taille) + ").";
      presents.add(cle);
    }).catch(function (e) {
      lot.envoye = dejaLot + fichier.size;          // compté comme traité pour le temps restant
      etat.textContent = "Échec : " + e.message + ". Rechoisissez ce film pour réessayer.";
      if (upload) postJSON("abandon", { cle: cle, upload: upload }).catch(function () {});
    });
  }
  choix.addEventListener("change", function () {
    var fichiers = Array.prototype.slice.call(choix.files);
    choix.value = "";
    var nouveaux = fichiers.filter(function (f) { return !presents.has(cleDepuisNom(f.name)); });
    lot = { total: nouveaux.reduce(function (t, f) { return t + f.size; }, 0), envoye: 0, debut: Date.now(), films: fichiers.length, fait: 0 };
    if (!resumeLot) { resumeLot = el("p", { class: "resume", role: "status" }); envois.parentNode.insertBefore(resumeLot, envois); }
    majLot();
    garderEcranAllume(true);
    var chaine = Promise.resolve();
    fichiers.forEach(function (f) {
      var ligne = el("li");
      envois.appendChild(ligne);
      chaine = chaine.then(function () { return envoyer(f, ligne); }).then(function () { lot.fait++; majLot(); });
    });
    chaine.then(function () {
      garderEcranAllume(false);
      resumeLot.textContent = "Terminé : " + lot.films + " fichier(s) traité(s). Vérifiez les lignes ci-dessous (« En ligne » ou « Déjà en ligne »).";
      return charger();
    });
  });
  window.addEventListener("beforeunload", function (e) {
    if (lot.films && lot.fait < lot.films) { e.preventDefault(); e.returnValue = ""; }
  });
  charger();
})();
