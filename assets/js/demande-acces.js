/* Page publique « Demander un accès ».
   1. La demande est enregistrée dans l'espace privé (/api/inscription de l'espace famille).
   2. Un avis part vers l'administrateur par FormSubmit (le même service que « Participer »).
   Si l'espace privé ne répond pas, la demande complète part par FormSubmit : rien n'est perdu. */
(function () {
  "use strict";

  var SITE = window.SITE;
  var R = SITE.inscription;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("formulaire-acces");
  var debut = Date.now();
  var jetonVerification = "";

  if (SITE.espaceFamille) {
    form.hidden = true;
    $("deja-membre").hidden = false;
    return;
  }

  // Vérification anti-robot Cloudflare Turnstile, seulement si une clé de site est réglée.
  if (R.turnstile) {
    var zone = $("verification");
    zone.hidden = false;
    window.surVerification = function (jeton) { jetonVerification = jeton; };
    var s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    s.async = true;
    document.head.appendChild(s);
    var w = document.createElement("div");
    w.className = "cf-turnstile";
    w.setAttribute("data-sitekey", R.turnstile);
    w.setAttribute("data-callback", "surVerification");
    w.setAttribute("data-language", "fr");
    zone.appendChild(w);
  }

  function erreur(texte) {
    var p = $("erreur-acces");
    p.textContent = texte || "";
    p.hidden = !texte;
    if (texte) p.scrollIntoView({ block: "center" });
  }

  function lire() {
    return {
      prenom: $("prenom").value.trim(), nom: $("nom").value.trim(), email: $("email").value.trim(),
      lien: $("lien").value.trim(), message: $("message").value.trim(), engagement: $("engagement").checked,
      site_web: $("site-web").value, duree: Date.now() - debut, turnstile: jetonVerification
    };
  }

  function verifier(d) {
    if (!d.prenom || !d.nom) return "Indiquez votre prénom et votre nom.";
    if (!/^[^\s@,;<>()]+@[^\s@,;<>()]+\.[^\s@,;<>()]{2,}$/.test(d.email)) return "L’adresse électronique semble incomplète.";
    if (!d.lien) return "Précisez votre lien avec la famille.";
    if (!d.engagement) return "Cochez l’engagement de confidentialité pour envoyer la demande.";
    if (R.turnstile && !d.turnstile) return "Merci de patienter pendant la vérification anti-robot, puis de réessayer.";
    return "";
  }

  // Envoi classique vers FormSubmit dans un cadre caché (pas de navigation, pas d'appel bloqué par le navigateur).
  function formSubmit(champs, sujet) {
    var nom = "envoi-acces-" + Date.now();
    var cadre = document.createElement("iframe");
    cadre.name = nom;
    cadre.hidden = true;
    cadre.setAttribute("aria-hidden", "true");
    document.body.appendChild(cadre);
    var f = document.createElement("form");
    f.method = "POST";
    f.action = SITE.contributions.service + SITE.contributions.destinataire;
    f.target = nom;
    f.hidden = true;
    var base = { _subject: sujet, _template: "table", _captcha: "false", _next: new URL("../participer/merci.html", location.href).href };
    Object.keys(base).concat(Object.keys(champs)).forEach(function (k) {
      var i = document.createElement("input");
      i.type = "hidden";
      i.name = k;
      i.value = k in base ? base[k] : champs[k];
      f.appendChild(i);
    });
    document.body.appendChild(f);
    return new Promise(function (resolu) {
      var fini = false;
      function fin(ok) {
        if (fini) return;
        fini = true;
        window.removeEventListener("message", ecoute);
        resolu(ok);
      }
      function ecoute(ev) {
        if (ev.origin === location.origin && ev.data && ev.data.type === "memoires-envoi-confirme") fin(true);
      }
      window.addEventListener("message", ecoute);
      setTimeout(function () { fin(false); }, 45000);
      f.submit();
    });
  }

  function champsCourriel(d) {
    return {
      "Prénom": d.prenom, "Nom": d.nom, "email": d.email, "Lien avec la famille": d.lien,
      "Message": d.message || "—", "Engagement de confidentialité": "accepté"
    };
  }

  function enregistrer(d) {
    var controle = window.AbortController ? new AbortController() : null;
    var minuterie = setTimeout(function () { if (controle) controle.abort(); }, 12000);
    // text/plain : requête « simple », sans vérification préalable du navigateur.
    return fetch(R.api, {
      method: "POST", mode: "cors", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify(d),
      signal: controle ? controle.signal : undefined
    }).then(function (r) {
      clearTimeout(minuterie);
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok && j.ok) return { enregistree: true };
        if (r.status >= 400 && r.status < 500 && j.message) return { refusee: j.message };
        return { enregistree: false };
      });
    }).catch(function () {
      clearTimeout(minuterie);
      return { enregistree: false };
    });
  }

  function remercier(texte) {
    form.hidden = true;
    if (texte) $("texte-merci").textContent = texte;
    var m = $("merci-acces");
    m.hidden = false;
    m.focus();
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var d = lire();
    var probleme = verifier(d);
    if (probleme) { erreur(probleme); return; }
    erreur("");
    var bouton = $("envoyer-acces");
    bouton.disabled = true;
    bouton.textContent = "Envoi en cours…";
    enregistrer(d).then(function (r) {
      if (r.refusee) {
        bouton.disabled = false;
        bouton.textContent = "Envoyer ma demande";
        erreur(r.refusee);
        return;
      }
      if (r.enregistree) {
        // Avis à l'administrateur ; la demande est déjà enregistrée, l'issue de l'avis n'y change rien.
        formSubmit({ "Demande de": d.prenom + " " + d.nom, "email": d.email, "Lien avec la famille": d.lien,
          "À traiter": "Espace famille → Administration → Membres" }, "Mémoires familiales : nouvelle demande d’accès");
        remercier();
        return;
      }
      // Secours : l'espace privé ne répond pas, la demande complète part par courriel.
      formSubmit(champsCourriel(d), "Mémoires familiales : demande d’accès (à saisir dans l’administration)").then(function (ok) {
        if (ok) {
          remercier("Votre demande a bien été transmise. Elle sera examinée personnellement ; vous recevrez un courriel pour vous indiquer la suite qui lui est donnée.");
        } else {
          bouton.disabled = false;
          bouton.textContent = "Envoyer ma demande";
          erreur("L’envoi n’a pas pu être confirmé. Vérifiez votre connexion et réessayez dans un moment.");
        }
      });
    });
  });
})();
