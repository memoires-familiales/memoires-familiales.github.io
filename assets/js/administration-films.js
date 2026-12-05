// Page /administration/films : envoi des films vers Cloudflare R2 par morceaux de 50 Mio.
(function () {
  "use strict";
  var PARTIE = 50 * 1024 * 1024;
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
    etat.textContent = "Envoi…";
    return postJSON("debut", { cle: cle }).then(function (j) {
      upload = j.upload;
      var n = 0;
      function suivante() {
        if (n >= nombre) return Promise.resolve();
        var numero = ++n;
        var morceau = fichier.slice((numero - 1) * PARTIE, Math.min(fichier.size, numero * PARTIE));
        return api("partie?cle=" + encodeURIComponent(cle) + "&upload=" + encodeURIComponent(upload) + "&n=" + numero,
          { method: "PUT", body: morceau }).then(function (p) {
          parties.push({ partNumber: p.n, etag: p.etag });
          barre.value = Math.round(100 * numero / nombre);
          etat.textContent = "Envoi… " + barre.value + " %";
          return suivante();
        });
      }
      return suivante();
    }).then(function () {
      return postJSON("fin", { cle: cle, upload: upload, parties: parties });
    }).then(function (r) {
      etat.textContent = "En ligne (" + taille(r.taille) + ").";
      presents.add(cle);
    }).catch(function (e) {
      etat.textContent = "Échec : " + e.message;
      if (upload) postJSON("abandon", { cle: cle, upload: upload }).catch(function () {});
    });
  }
  choix.addEventListener("change", function () {
    var fichiers = Array.prototype.slice.call(choix.files);
    choix.value = "";
    var chaine = Promise.resolve();
    fichiers.forEach(function (f) {
      var ligne = el("li");
      envois.appendChild(ligne);
      chaine = chaine.then(function () { return envoyer(f, ligne); });
    });
    chaine.then(charger);
  });
  window.addEventListener("beforeunload", function (e) {
    if (envois.querySelector(".etat-envoi") && /Envoi…/.test(envois.textContent)) { e.preventDefault(); e.returnValue = ""; }
  });
  charger();
})();
