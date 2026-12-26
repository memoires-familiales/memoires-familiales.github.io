/* Questions à la famille : la tuile d'une question (page « Questions » et « Au fil »), et la page.
   Une réponse proposée part dès qu'on la touche ; sinon on écrit et on envoie. Rien ne s'ouvre, la tuile devient verte.
   Seules les questions validées par Samuel arrivent ici ; chacun ne voit que sa propre réponse (functions/api/questions/). */
(function () {
  "use strict";
  var S = window.SITE, el = S.el, demande = null;

  function api(chemin, corps) {
    return fetch(S.racine + "api/questions" + chemin, {
      method: corps ? "POST" : "GET", credentials: "same-origin", cache: "no-store",
      headers: corps ? { "Content-Type": "application/json" } : {}, body: corps ? JSON.stringify(corps) : undefined
    }).then(function (r) {
      return r.json().then(function (j) {
        if (r.ok) return j;
        var e = new Error(j.message || "Erreur " + r.status);
        e.refus = !!j.message && r.status < 500;
        throw e;
      });
    });
  }
  function charger() {
    if (!S.espaceFamille || !window.fetch) return Promise.resolve([]);
    if (!demande) demande = api("").then(function (j) { return j.questions || []; }, function (e) { demande = null; throw e; });
    return demande;
  }

  // Ce dont parle la question : la photo elle-même, ou un lien vers la fiche de la personne
  function sujet(q) {
    var s = q.sujet;
    if (!s) return null;
    if (s.type === "personne") return el("p", { classe: "question__lien" }, [el("a", { href: S.racine + "arbre/index.html#" + encodeURIComponent(s.id), texte: "Voir la fiche de " + (s.titre || "cette personne") })]);
    var p = ((window.PHOTOTHEQUE || {}).photos || []).filter(function (x) { return !x.retiree && (x.numero === s.id || x.id === s.id); })[0];
    var src = p && p.images && (p.images.web || p.images.miniature);
    var lien = el("a", { classe: src ? "question__photo" : "", href: S.racine + "phototheque/index.html#" + encodeURIComponent(s.id) },
      [src ? el("img", { src: S.racine + src, alt: "Voir la photo " + s.id, loading: "lazy" }) : "Voir la photo " + s.id]);
    return src ? lien : el("p", { classe: "question__lien" }, [lien]);
  }

  function coche() {
    var n = "http://www.w3.org/2000/svg", svg = document.createElementNS(n, "svg"), trait = document.createElementNS(n, "path");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
    trait.setAttribute("d", "M5 12.5l4.5 4.5L19 7.5");
    svg.appendChild(trait);
    return svg;
  }

  // titre : niveau du titre (« h2 » par défaut) ; auSucces() après une réponse enregistrée
  function tuile(q, o) {
    o = o || {};
    var zone = el("div", { classe: "question__reponse", tabindex: "-1" }), etat = el("p", { classe: "question__etat", role: "status" });
    var enCours = false;
    function envoyer(corps, bouton) {
      if (enCours) return;
      enCours = true;
      etat.textContent = "";
      if (bouton) bouton.classList.add("question__choix--envoi");
      api("/" + q.id + "/reponse", corps).then(function () {
        enCours = false;
        q.ma_reponse = { choix: corps.choix || "", texte: corps.texte || "", inconnu: !!corps.inconnu };
        montrerReponse(true);
        zone.focus({ preventScroll: true });
        if (o.auSucces) o.auSucces();
      }, function (e) {
        enCours = false;
        if (bouton) bouton.classList.remove("question__choix--envoi");
        etat.textContent = e && e.refus ? e.message : "Pas envoyé. Réessayez dans un instant.";
      });
    }
    function montrerReponse(anime) {
      var r = q.ma_reponse;
      zone.textContent = "";
      zone.appendChild(el("div", { classe: "rapide rapide--envoye" + (anime ? " rapide--anime" : "") }, [
        el("p", { classe: "rapide__envoye" }, [el("span", { classe: "rapide__coche" }, [coche()]),
          el("span", null, [el("strong", { texte: r.inconnu ? "C'est noté" : "Merci, c'est envoyé" }),
            el("span", { classe: "rapide__valeur", texte: r.inconnu ? "Vous ne savez pas" : r.choix || r.texte })])]),
        el("button", { type: "button", classe: "rapide__autre", texte: "Changer ma réponse", onclick: function () { montrerSaisie(); zone.focus({ preventScroll: true }); } })
      ]));
    }
    function montrerSaisie() {
      zone.textContent = "";
      (q.choix || []).forEach(function (c) {
        zone.appendChild(el("button", { type: "button", classe: "question__choix", texte: c, onclick: function () { envoyer({ choix: c }, this); } }));
      });
      if (q.libre) {
        var champ = el("textarea", { rows: "2", maxlength: "3000", "aria-label": "Votre réponse", placeholder: (q.choix || []).length ? "Ou écrivez votre réponse" : "Écrivez votre réponse" });
        if (q.ma_reponse) champ.value = q.ma_reponse.texte;
        zone.appendChild(el("form", { classe: "question__libre", novalidate: "", onsubmit: function (e) {
          e.preventDefault();
          var valeur = champ.value.trim();
          if (!valeur) { etat.textContent = "Écrivez une réponse."; champ.focus(); return; }
          envoyer({ texte: valeur });
        } }, [champ, el("button", { type: "submit", classe: "bouton", texte: "Envoyer" })]));
      }
      zone.appendChild(el("button", { type: "button", classe: "question__choix question__choix--sans", texte: "Je ne sais pas", onclick: function () { envoyer({ inconnu: true }, this); } }));
      zone.appendChild(etat);
      etat.textContent = "";
    }
    if (q.ma_reponse) montrerReponse(); else montrerSaisie();
    return el("div", { classe: "question" }, [
      sujet(q),
      el(o.titre || "h2", { classe: "question__texte", texte: S.insecables(q.texte) }),
      q.precision ? el("p", { classe: "question__precision", texte: S.insecables(q.precision) }) : null,
      zone
    ]);
  }

  window.QUESTIONS = { charger: charger, tuile: tuile, sansReponse: function (liste) { return liste.filter(function (q) { return !q.ma_reponse; }); } };

  // ---------------------------------------------------------------- la page

  var attente = document.getElementById("questions-attente"), faites = document.getElementById("questions-faites"), message = document.getElementById("questions-etat");
  if (!attente) return;
  charger().then(function (liste) {
    var restantes = window.QUESTIONS.sansReponse(liste);
    function compter() {
      var n = window.QUESTIONS.sansReponse(liste).length;
      message.textContent = !liste.length ? "Aucune question pour l'instant. Revenez bientôt." : n ? S.pluriel(n, "question attend votre réponse", "questions attendent votre réponse") + "." : "Vous avez répondu à tout, merci !";
    }
    function carte(q) { return el("li", null, [tuile(q, { auSucces: compter })]); }
    restantes.forEach(function (q) { attente.appendChild(carte(q)); });
    var dejaFaites = liste.filter(function (q) { return restantes.indexOf(q) < 0; });
    dejaFaites.forEach(function (q) { faites.appendChild(carte(q)); });
    document.getElementById("questions-faites-titre").hidden = !dejaFaites.length;
    compter();
  }, function () { message.textContent = "Les questions ne peuvent pas être affichées pour le moment. Rechargez la page dans un instant."; });
})();
