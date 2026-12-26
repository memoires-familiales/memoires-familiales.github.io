/* Corrections acceptées par la modération, appliquées à l'affichage des photos et des films.
   Les fichiers publiés (prive/photos.js, prive/films.js) ne changent pas : au chargement de la
   page, les corrections « confirmée » ou « appliquée » de la base (/api/corrections?acceptees=1)
   sont reportées sur les données avant que la page ne les utilise (filtres, fiches, recherche).
   Garde-fou : une information n'est changée que si elle vaut encore ce qu'elle valait au moment
   de la proposition. Si la source a été modifiée depuis, la source gagne (« conflit », signalé
   dans l'administration) ; si elle contient déjà la correction, rien à faire (« déjà »).
   Les corrections de l'arbre (texte libre) ne sont pas appliquées : elles restent sous la fiche.
   Utilisation : CorrectionsValidees.pret(window.PHOTOTHEQUE, "photo").then(démarrer). */
(function () {
  "use strict";
  var S = window.SITE || {};
  var ACCEPTEES = ["confirmée", "appliquée"];
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var PAYS = ["France", "Algérie", "Maroc", "Tunisie", "Espagne", "Allemagne", "Italie", "Belgique", "Suisse", "Portugal", "Royaume-Uni", "États-Unis", "Canada"];
  var DELAI = 4000; // au-delà, la page s'affiche sans les corrections plutôt que d'attendre

  function norm(s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  function deux(n) { return (n < 10 ? "0" : "") + n; }

  function texteDate(d) { return d && d.libelle || ""; }
  function texteLieu(l) {
    if (!l) return "";
    if (typeof l === "string") return l.trim();
    return [l.precis, l.ville, l.pays].filter(Boolean).join(", ");
  }

  // « 30/04/1948 », « 04/1948 », « 1948 », « 3 mars 1950 », « été 1958 », « vers 1950 »…
  function lireDate(texte) {
    var t = String(texte || "").trim().replace(/\s+/g, " ");
    var approx = /\b(vers|environ|env|circa|ca|annees?|debut|fin|avant|apres|ete|hiver|printemps|automne|noel|paques)\b|\?|~/.test(norm(t));
    var j = 0, mo = 0, a = 0, m, numerique = false;
    if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(t))) { j = +m[1]; mo = +m[2]; a = +m[3]; numerique = true; }
    else if ((m = /^(\d{1,2})[\/.\-](\d{4})$/.exec(t))) { mo = +m[1]; a = +m[2]; numerique = true; }
    else {
      var an = /\b(1[6-9]\d\d|20\d\d)\b/.exec(t);
      if (an) a = +an[1];
      var n = norm(t);
      MOIS.forEach(function (nom, i) { if (new RegExp("\\b" + norm(nom) + "\\b").test(n)) mo = i + 1; });
      var jour = mo && /^(?:le )?(1er|\d{1,2}) /i.exec(t);
      if (jour) j = parseInt(jour[1], 10);
    }
    if (mo < 1 || mo > 12) { mo = 0; j = 0; }
    if (j < 1 || j > 31) j = 0;
    var libelle = numerique && a
      ? (j ? (j === 1 ? "1er" : String(j)) + " " : "") + (mo ? MOIS[mo - 1] + " " : "") + a
      : t;
    return {
      libelle: libelle || "Date inconnue",
      annee: a || null,
      precision: !a ? "inconnue" : j ? "jour" : mo ? "mois" : "annee",
      approximative: approx,
      tri: a ? a + "-" + deux(mo || 1) + "-" + deux(j || 1) : null,
      source: "famille"
    };
  }

  // Un lieu écrit avec ou sans son pays reste le même lieu : « Fonsorbes », « Fonsorbes, France » et
  // « Fonsorbes France » donnent tous « fonsorbes » (minuscules, sans accents). Sert à comparer, jamais à afficher.
  function sansPays(texte, paysConnus) {
    var n = norm(texte).replace(/[\s,;.]+$/, "");
    var estPays = function (x) { return paysConnus.has(x.replace(/ \?$/, "")); };
    var parts = n.split(/\s*,\s*/).filter(Boolean);
    if (parts.length > 1 && estPays(parts[parts.length - 1])) parts.pop();
    else if (parts.length === 1) {
      var m = /^(.+) (\S+)$/.exec(parts[0]);
      if (m && estPays(m[2])) parts[0] = m[1];
    }
    return parts.join(", ");
  }

  // « Fonsorbes, France » → ville et pays ; « Rue X, Oran, Algérie » → précis, ville, pays
  function lireLieu(texte, paysConnus) {
    var parts = String(texte || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
    var estPays = function (x) { return paysConnus.has(norm(x).replace(/ \?$/, "")); };
    var l = { source: "famille" };
    if (!parts.length) return null;
    if (parts.length === 1) { if (estPays(parts[0])) l.pays = parts[0]; else l.ville = parts[0]; return l; }
    if (estPays(parts[parts.length - 1])) {
      l.pays = parts.pop();
      l.ville = parts.pop();
    } else {
      l.ville = parts.pop();
    }
    if (parts.length) l.precis = parts.join(", ");
    return l;
  }

  // ---------------------------------------------------------------- application

  function memeNom(a, b) {
    if (norm(a) === norm(b)) return true;
    var I = window.IDENTITES;
    return !!(I && I.nom && norm(I.nom(a)) === norm(I.nom(b)));
  }
  function present(liste, nom) { return liste.some(function (n) { return memeNom(n, nom); }); }

  // État d'un champ : "applique" (changé), "deja" (la source a déjà la valeur), "conflit" (la source a changé)
  function etatChamp(courant, avant, nouveau, nouveauNormal) {
    if (norm(courant) === norm(nouveau) || (nouveauNormal && norm(courant) === norm(nouveauNormal))) return "deja";
    if (norm(courant) === norm(avant)) return "applique";
    return "conflit";
  }

  // Applique une correction à l'objet (photo ou film) ; renvoie le détail par information
  function appliquerUne(o, c, sorte, paysConnus) {
    var v = c.valeur || {}, a = c.actuel || {}, details = [];
    function noter(champ, etat, courant) { details.push({ champ: champ, etat: etat, courant: courant }); }

    if (v.date) {
      var d = lireDate(v.date), courant = texteDate(o.date);
      var e = etatChamp(courant, a.date, v.date, d.libelle);
      if (c.verification === "date") {
        // Date approximative déjà affichée, jugée bonne : elle garde son texte, sans la mention « approximative »
        if (e !== "deja") e = "conflit";
        else if (o.date.approximative) { e = "applique"; o.date = Object.assign({}, o.date, { approximative: false }); }
      } else if (e === "applique") o.date = d;
      noter("Date", e, courant);
    }
    if (v.lieu) {
      // films : le lieu est un simple texte ; « Fonsorbes » contient déjà « Fonsorbes, France »
      var lc = texteLieu(o.lieu), el = sorte === "film"
        ? etatChamp(sansPays(lc, paysConnus), sansPays(a.lieu, paysConnus), sansPays(v.lieu, paysConnus))
        : etatChamp(lc, a.lieu, v.lieu);
      if (el === "applique") o.lieu = sorte === "film" ? v.lieu : lireLieu(v.lieu, paysConnus);
      noter("Lieu", el, lc);
    }
    if (v.evenement) {
      var ec = o.evenement || "", ee = etatChamp(ec, a.evenement, v.evenement);
      if (ee === "applique") o.evenement = v.evenement;
      noter("Événement", ee, ec);
    }
    var personnes = (o.personnes || []).slice(), touche = false;
    (v.remplacer || []).forEach(function (r) {
      var i = personnes.findIndex(function (n) { return memeNom(n, r.avant); });
      if (i >= 0) {
        if (present(personnes, r.apres)) personnes.splice(i, 1); else personnes[i] = r.apres;
        touche = true; noter("Personnes", "applique");
      } else noter("Personnes", present(personnes, r.apres) ? "deja" : "conflit", r.avant + " n'y figure plus");
    });
    (v.retirer || []).forEach(function (nom) {
      var i = personnes.findIndex(function (n) { return memeNom(n, nom); });
      if (i >= 0) { personnes.splice(i, 1); touche = true; noter("Personnes", "applique"); } else noter("Personnes", "deja");
    });
    (v.ajouter || []).forEach(function (x) {
      if (!x || !x.nom) return;
      if (present(personnes, x.nom)) { noter("Personnes", "deja"); return; }
      personnes.push(x.nom); touche = true; noter("Personnes", "applique");
    });
    if (touche) o.personnes = personnes;
    return details;
  }

  function bilan(details) {
    if (!details.length) return "rien";
    if (details.some(function (d) { return d.etat === "conflit"; })) return details.some(function (d) { return d.etat === "applique"; }) ? "partiel" : "conflit";
    if (details.every(function (d) { return d.etat === "deja"; })) return "deja";
    return "applique";
  }

  // Applique les corrections acceptées (dans l'ordre où elles ont été faites) à une liste d'objets.
  // Renvoie un Map id de correction → { bilan, details }.
  function appliquer(objets, corrections, sorte) {
    var resultats = new Map();
    var parCle = new Map();
    var paysConnus = new Set(PAYS.map(norm));
    (objets || []).forEach(function (o) {
      if (sorte === "film") { if (o.id) parCle.set("f:" + o.id, o); return; }
      if (o.id) parCle.set("i:" + o.id, o);
      if (o.numero) parCle.set("n:" + o.numero, o);
      if (o.lieu && o.lieu.pays) paysConnus.add(norm(o.lieu.pays).replace(/ \?$/, ""));
    });
    (corrections || []).filter(function (c) {
      return ACCEPTEES.indexOf(c.statut) >= 0 && !c.personne && (sorte === "film" ? !!c.film : !c.film);
    }).sort(function (a, b) { return a.id - b.id; }).forEach(function (c) {
      var o = sorte === "film" ? parCle.get("f:" + c.film.id)
        : (c.photo && c.photo.id && parCle.get("i:" + c.photo.id)) || (c.photo && c.photo.numero && parCle.get("n:" + c.photo.numero));
      if (!o) { resultats.set(c.id, { bilan: "introuvable", details: [] }); return; }
      var details = appliquerUne(o, c, sorte, paysConnus);
      resultats.set(c.id, { bilan: bilan(details), details: details });
    });
    return resultats;
  }

  // ---------------------------------------------------------------- chargement

  var liste = null;
  function acceptees() {
    if (liste) return liste;
    if (!S.espaceFamille || !window.fetch) return (liste = Promise.resolve([]));
    var delai = new Promise(function (fini) { setTimeout(function () { fini([]); }, DELAI); });
    liste = Promise.race([
      fetch((S.racine || "") + "api/corrections?acceptees=1", { credentials: "same-origin", headers: { Accept: "application/json" } })
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (j) { return j.corrections || []; })
        .catch(function () { return []; }),
      delai
    ]);
    return liste;
  }

  // Une seule application par jeu de données, même si plusieurs scripts de la page l'attendent
  var faits = new Map();
  function pret(donnees, sorte) {
    if (!donnees || donnees.mode === "demo") return Promise.resolve(null);
    if (faits.has(donnees)) return faits.get(donnees);
    var p = acceptees().then(function (corrections) {
      return appliquer(sorte === "film" ? donnees.films : donnees.photos, corrections, sorte);
    }).catch(function () { return null; });
    faits.set(donnees, p);
    return p;
  }

  window.CorrectionsValidees = {
    pret: pret,
    appliquer: appliquer,
    acceptees: acceptees,
    lireDate: lireDate,
    lireLieu: function (t) { return lireLieu(t, new Set(PAYS.map(norm))); },
    sansPays: function (t) { return sansPays(t, new Set(PAYS.map(norm))); }
  };
})();
