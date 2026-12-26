/* Administration des questions à la famille (page /administration/questions, réservée à l'administrateur).
   Une question se publie ou s'écarte en un toucher ; elle se modifie sur place tant qu'elle n'est pas posée. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el, $ = function (id) { return document.getElementById(id); };
  var liste = $("liste-questions"), message = $("message-questions"), indicateurs = $("indicateurs-questions");
  var questions = [], vue = "à valider";
  var VUES = [["à valider", "À valider"], ["publiée", "En ligne"], ["close", "Terminées"], ["écartée", "Écartées"]];
  var VIDES = { "à valider": "Aucune question à valider.", "publiée": "Aucune question en ligne.", close: "Aucune question terminée.", "écartée": "Aucune question écartée." };
  var personnes = ((window.ARBRE || {}).personnes || []).map(function (p) {
    return { id: p.id, titre: [p.prenoms, p.nom_usage || p.nom].filter(Boolean).join(" "), naissance: p.vivant === false && p.naissance && p.naissance.date };
  }).sort(function (a, b) { return a.titre.localeCompare(b.titre, "fr"); });
  var photos = ((window.PHOTOTHEQUE || {}).photos || []).filter(function (p) { return !p.retiree; });

  function api(chemin, corps) {
    return fetch("/api/questions" + chemin, {
      method: corps ? "POST" : "GET", credentials: "same-origin", cache: "no-store",
      headers: corps ? { "Content-Type": "application/json" } : {}, body: corps ? JSON.stringify(corps) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.message || "Session indisponible. Rechargez la page.");
        return j;
      });
    });
  }
  function photo(numero) { return photos.filter(function (p) { return String(p.numero).toUpperCase() === String(numero).trim().toUpperCase(); })[0]; }

  function champ(libelle, controle) { return el("label", null, [libelle, controle]); }
  // Le formulaire d'une question ; enregistrer(corps) renvoie une promesse
  function formulaire(q, texteBouton, enregistrer) {
    var s = q.sujet || {};
    var enonce = el("textarea", { rows: "2", maxlength: "500", required: "" }), precision = el("textarea", { rows: "2", maxlength: "1000" });
    var choix = el("textarea", { rows: "3", placeholder: "Une réponse par ligne" }), libre = el("input", { type: "checkbox" });
    var numero = el("input", { type: "text", placeholder: "Ex. : P0012", autocomplete: "off" });
    var personne = el("select", null, [el("option", { value: "", texte: "Aucune" })].concat(personnes.map(function (p) {
      return el("option", { value: p.id, texte: p.titre + (p.naissance ? " (" + p.naissance + ")" : "") });
    })));
    enonce.value = q.texte || ""; precision.value = q.precision || ""; choix.value = (q.choix || []).join("\n"); libre.checked = q.libre !== false;
    if (s.type === "photo") numero.value = s.id;
    if (s.type === "personne") personne.value = s.id;
    var retour = el("p", { classe: "meta-admin", role: "status" }), bouton = el("button", { type: "submit", classe: "bouton", texte: texteBouton });
    var form = el("form", { classe: "decision-admin" }, [champ("La question", enonce), champ("Une précision (facultatif)", precision),
      champ("Réponses proposées (facultatif)", choix), el("label", { classe: "question-admin__case" }, [libre, "On peut aussi écrire une réponse"]),
      champ("Photo montrée avec la question (facultatif)", numero), champ("Ou personne de l'arbre (facultatif)", personne), bouton, retour]);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (bouton.disabled) return;
      var p = numero.value.trim() && photo(numero.value);
      if (!enonce.value.trim()) { retour.textContent = "Écrivez la question."; enonce.focus(); return; }
      if (numero.value.trim() && !p) { retour.textContent = "Aucune photo ne porte ce numéro."; numero.focus(); return; }
      var sujet = p ? { type: "photo", id: p.numero } : personne.value ? { type: "personne", id: personne.value, titre: personnes.filter(function (x) { return x.id === personne.value; })[0].titre } : null;
      bouton.disabled = true;
      enregistrer({ texte: enonce.value, precision: precision.value, choix: choix.value.split("\n").filter(Boolean), libre: libre.checked, sujet: sujet }).then(function () {
        bouton.disabled = false;
      }, function (e) { bouton.disabled = false; retour.textContent = e.message; });
    });
    return form;
  }

  function decisions(q, choix) {
    var retour = el("p", { classe: "meta-admin", role: "status" });
    var boutons = choix.map(function (x) {
      return el("button", { type: "button", classe: "decision-directe__" + x.genre, texte: x.texte, onclick: function () {
        var b = this;
        if (b.disabled) return;
        boutons.forEach(function (n) { n.disabled = true; });
        b.classList.add("decision-directe--choisie");
        api("/" + q.id, { statut: x.statut }).then(function () {
          b.textContent = "✓ " + x.fait;
          setTimeout(function () { charger(x.fait + "."); }, 700);
        }, function (e) {
          boutons.forEach(function (n) { n.disabled = false; });
          b.classList.remove("decision-directe--choisie");
          retour.textContent = e.message;
        });
      } });
    });
    return el("div", { classe: "decision-directe" }, [el("div", { classe: "decision-directe__choix" }, boutons), retour]);
  }

  function reponses(q) {
    if (q.statut !== "publiée" && !q.reponses.length) return [];
    var sans = q.reponses.filter(function (r) { return r.inconnu; }).length, avec = q.reponses.length - sans;
    // Combien pour chaque réponse proposée, puis qui a dit quoi
    var bilan = q.choix.map(function (c) { return [c, q.reponses.filter(function (r) { return r.choix === c; }).length]; }).filter(function (x) { return x[1]; });
    return [
      el("h3", { classe: "question-admin__titre", texte: q.reponses.length ? window.SITE.pluriel(avec, "réponse", "réponses") + (sans ? ", " + sans + " « Je ne sais pas »" : "") : "Pas encore de réponse" }),
      bilan.length ? el("p", { classe: "meta-admin", texte: bilan.map(function (x) { return x[0] + " : " + x[1]; }).join(" · ") }) : null,
      el("ul", { classe: "question-admin__reponses" }, q.reponses.filter(function (r) { return !r.inconnu; }).map(function (r) {
        return el("li", null, [el("strong", { texte: r.nom + " : " }), r.choix || r.texte]);
      }))
    ];
  }

  function carte(q) {
    var s = q.sujet, p = s && s.type === "photo" && photo(s.id), src = p && p.images && p.images.miniature;
    var boutons = {
      "à valider": [{ statut: "publiée", texte: "Poser à la famille", fait: "En ligne", genre: "oui" }, { statut: "écartée", texte: "Écarter", fait: "Écartée", genre: "non" }],
      "publiée": [{ statut: "close", texte: "Terminer", fait: "Terminée", genre: "oui" }, { statut: "à valider", texte: "Retirer pour modifier", fait: "Retirée", genre: "non" }],
      close: [{ statut: "publiée", texte: "Poser à nouveau", fait: "En ligne", genre: "oui" }],
      "écartée": [{ statut: "à valider", texte: "Remettre à valider", fait: "À valider", genre: "oui" }]
    }[q.statut];
    if (q.statut === "publiée" && q.reponses.length) boutons.pop();   // des réponses s'y rapportent : elle ne change plus
    var modifiable = q.statut === "à valider" && !q.reponses.length;
    return el("article", { classe: "fiche-admin question-admin" }, [
      src ? el("img", { classe: "question-admin__photo", src: "/" + src, alt: "Photo " + s.id }) : null,
      el("h2", { texte: S.insecables(q.texte) }),
      q.precision ? el("p", { classe: "question-admin__precision", texte: S.insecables(q.precision) }) : null,
      el("p", { classe: "meta-admin", texte: q.choix.length ? "Réponses proposées : " + q.choix.join(" · ") + (q.libre ? " · ou réponse écrite" : "") : "Réponse écrite" }),
      s ? el("p", { classe: "meta-admin" }, [el("a", { href: s.type === "photo" ? "/phototheque/index.html#" + encodeURIComponent(s.id) : "/arbre/index.html#" + encodeURIComponent(s.id), texte: s.type === "photo" ? "Photo " + s.id : "Fiche de " + s.titre })]) : null
    ].concat(reponses(q), [
      decisions(q, boutons),
      modifiable ? el("details", { classe: "repli-admin" }, [el("summary", { texte: "Modifier" }), formulaire(q, "Enregistrer", function (corps) {
        return api("/" + q.id, corps).then(function () { return charger("Question modifiée."); });
      })]) : null
    ]));
  }

  function rendre(texte) {
    var visibles = questions.filter(function (q) { return q.statut === vue; });
    indicateurs.textContent = "";
    VUES.forEach(function (v) {
      indicateurs.appendChild(el("button", { type: "button", "aria-pressed": String(v[0] === vue), onclick: function () { vue = v[0]; rendre(); } },
        [el("strong", { texte: String(questions.filter(function (q) { return q.statut === v[0]; }).length) }), v[1]]));
    });
    liste.textContent = "";
    visibles.forEach(function (q) { liste.appendChild(carte(q)); });
    message.textContent = [texte, visibles.length ? "" : VIDES[vue]].filter(Boolean).join(" ");
    message.hidden = !message.textContent;
  }
  function charger(texte) {
    return api("?administration=1").then(function (j) { questions = j.questions || []; rendre(texte); }, function (e) { message.hidden = false; message.textContent = e.message; });
  }
  function nouvelle() {
    $("nouvelle-question").textContent = "";
    $("nouvelle-question").appendChild(formulaire({}, "Ajouter aux questions à valider", function (corps) {
      return api("", corps).then(function () { vue = "à valider"; nouvelle(); return charger("Question ajoutée, à valider."); });
    }));
  }
  nouvelle();
  charger();
})();
