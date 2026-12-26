/* L'arbre généalogique : une personne au centre, ses parents, son conjoint, ses enfants ; et sa fiche, avec les
   photos, films, enregistrements et recettes où elle est nommée (liens établis seulement, jamais supposés). */
(function () {
  // Corrections acceptées par la modération appliquées aux données avant tout (corrections-validees.js)
  var V = window.CorrectionsValidees;
  (V ? V.pret(window.PHOTOTHEQUE, "photo") : Promise.resolve()).then(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var arbre = window.ARBRE || { personnes: [] };
  var I = window.IDENTITES;
  var personnes = arbre.personnes || [];
  var parId = {};
  personnes.forEach(function (p) { parId[p.id] = p; });

  S.avis(arbre, "Cet arbre est un exemple fictif : il montre comment la page sera organisée. L'arbre de la famille sera réservé à la famille.");
  if (!personnes.length && arbre.mode === "prive") {
    var avisVide = document.getElementById("avis");
    if (avisVide) { avisVide.hidden = false; avisVide.textContent = "L'arbre de la famille est en cours d'intégration."; }
    return;
  }

  // Nombre de photos par personne (seulement si l'arbre et la phototheque sont de même nature)
  var phototheque = window.PHOTOTHEQUE || {};
  var nbPhotos = {};
  if (S.memeNature(phototheque, arbre)) {
    (phototheque.photos || []).forEach(function (ph) {
      if (ph.retiree) return;
      ((I && I.noms(ph.personnes)) || ph.personnes || []).forEach(function (n) { nbPhotos[n] = (nbPhotos[n] || 0) + 1; });
    });
  }

  function nom(p) { return (I && I.nomDe(p)) || [p.prenoms, p.nom_usage || p.nom].filter(Boolean).join(" "); }
  function nomAffiche(p) { return S.nomComplet(nom(p)); }   // « ; » entre deux surnoms : une virgule à l'écran
  // Surnoms de la fiche que le nom affiché ne contient pas déjà (le nom de Photos les inclut souvent).
  function surnoms(p) {
    var affiche = S.normaliser(nom(p));
    return (p.surnom || "").split("/").map(function (s) { return s.trim(); })
      .filter(function (s) { return s && affiche.indexOf(S.normaliser(s)) === -1; }).join(" / ");
  }
  function naissanceNom(p) {
    if (!p.nom_usage || p.nom_usage === p.nom) return "";
    return (p.sexe === "M" ? "né " : p.sexe === "F" ? "née " : "né(e) ") + p.nom;
  }
  function annee(evt) {
    if (!evt || !evt.date) return "";
    var m = String(evt.date).match(/(vers\s+)?(\d{4})/i);
    return m ? (m[1] ? "vers " : "") + m[2] : "";
  }
  function dates(p) {
    if (p.vivant !== false) return "";
    var n = annee(p.naissance), d = annee(p.deces);
    if (!n && !d) return "";
    return (n || "?") + (d ? " – " + d : "");
  }
  function enfants(p) {
    return personnes.filter(function (q) { return (q.parents || []).indexOf(p.id) !== -1; });
  }
  function conjoints(p) {
    var ids = (p.conjoints || []).slice();
    personnes.forEach(function (q) { if ((q.conjoints || []).indexOf(p.id) !== -1 && ids.indexOf(q.id) === -1) ids.push(q.id); });
    return ids.map(function (id) { return parId[id]; }).filter(Boolean);
  }
  function fratrie(p) {
    var parents = p.parents || [];
    var declares = p.fratrie_declaree || [];
    return personnes.filter(function (q) {
      return q.id !== p.id && (declares.indexOf(q.id) !== -1 ||
        (q.fratrie_declaree || []).indexOf(p.id) !== -1 ||
        (q.parents || []).some(function (x) { return parents.indexOf(x) !== -1; }));
    });
  }

  function carte(p, centre) {
    var contenu = [nomAffiche(p), el("small", { texte: [naissanceNom(p), dates(p)].filter(Boolean).join(", ") || " " })];
    if (centre) return el("div", { classe: "carte-personne carte-personne--centre", "aria-current": "true" }, contenu);
    var b = el("button", { type: "button", classe: "carte-personne", "aria-label": "Voir la fiche de " + nomAffiche(p) }, contenu);
    b.addEventListener("click", function () { afficher(p.id, true, true); });
    return b;
  }

  function rang(titre, cartes, vide) {
    var r = el("div", { classe: "rang" }, titre ? [el("span", { classe: "rang__titre", texte: titre })] : []);
    if (!cartes.length && vide) r.appendChild(el("div", { classe: "carte-personne carte-personne--vide", texte: vide }));
    cartes.forEach(function (c) { r.appendChild(c); });
    return r;
  }

  function ligneFiche(dl, titre, contenu) {
    if (contenu == null || contenu === "" || (Array.isArray(contenu) && !contenu.length)) return;
    dl.appendChild(el("dt", { texte: titre }));
    dl.appendChild(typeof contenu === "string" ? el("dd", { texte: contenu }) : el("dd", null, [].concat(contenu)));
  }

  function evenement(e) {
    if (!e) return "";
    return [e.date, e.lieu ? (e.date ? "à " : "") + e.lieu : ""].filter(Boolean).join(" ");
  }

  /* ---------- Les contenus où la personne est nommée ---------- */

  // Un nom ne compte que s'il désigne cette personne sans ambiguïté (identites.js) : deux homonymes n'ont rien en commun ici
  function nommee(p) {
    var sien = nom(p), appellations = p.photos || [];
    return function (noms) {
      return (noms || []).some(function (n) { return n && ((I ? I.nom(n) : n) === sien || appellations.indexOf(n) !== -1); });
    };
  }
  var complements = null;   // films, voix et recettes : chargés à la première fiche ouverte, une seule fois
  function chargerComplements() {
    if (!complements) complements = Promise.all(arbre.mode === "prive" ? ["films", "voix", "recettes"].map(function (f) {
      return S.charger("prive/" + f + ".js").catch(function () { /* rubrique absente */ });
    }) : []);
    return complements;
  }
  function contenus(p, zone) {
    var oui = nommee(p), courante = p.id;
    var siennes = S.memeNature(phototheque, arbre) ? (phototheque.photos || []).filter(function (x) { return !x.retiree && x.images && x.images.miniature && oui(x.personnes); }) : [];
    if (siennes.length) {
      siennes.sort(function (a, b) { return Number(!!b.favori) - Number(!!a.favori); });
      zone.appendChild(S.rail({ titre: "Photos", lien: S.lienPhotos({ p: (p.photos || [])[0] || nom(p) }), lienTexte: "Voir les " + siennes.length, cartes: siennes.slice(0, 14).map(function (x) {
        return S.carteMedia({ href: S.racine + "phototheque/index.html#" + encodeURIComponent(x.numero || x.id), image: S.racine + x.images.miniature, titre: x.date && x.date.annee ? x.date.libelle : "Date inconnue", detail: x.evenement || "" });
      }) }));
    }
    chargerComplements().then(function () {
      if (zone.getAttribute("data-personne") !== courante) return;   // on est passé à une autre personne
      [
        ["Films", ((window.FILMS || {}).films || []).filter(function (f) { return oui(f.personnes); }), function (f) {
          return S.carteMedia({ href: S.racine + "films/index.html#" + encodeURIComponent(f.id), image: f.affiche ? S.racine + f.affiche : null, icone: "films", lire: true, etiquette: f.duree, titre: f.titre, detail: f.date && f.date.libelle });
        }],
        ["Mamili en parle", ((window.VOIX || {}).extraits || []).filter(function (v) { return v.statut !== "exclu" && oui(v.personnes); }), function (v) {
          return S.carteMedia({ href: S.racine + "voix/index.html#" + encodeURIComponent(v.id), icone: "voix", etiquette: v.duree, titre: v.titre, detail: v.chapitre && v.chapitre.numero ? "Chapitre " + v.chapitre.numero : "" });
        }],
        ["Recettes", S.recettesRemplies((window.RECETTES || {}).recettes).filter(function (r) { return oui(r.personnes || [r.personne]); }), function (r) {
          return S.carteMedia({ href: S.racine + "recettes/index.html#" + encodeURIComponent(r.id), image: r.photo ? S.racine + r.photo : null, icone: "recettes", titre: r.titre, detail: r.categorie });
        }]
      ].forEach(function (g) { if (g[1].length) zone.appendChild(S.rail({ titre: g[0] + " (" + g[1].length + ")", cartes: g[1].slice(0, 20).map(g[2]) })); });
      if (!zone.children.length) zone.appendChild(el("p", { classe: "discret", texte: "Aucune photo, aucun film ni enregistrement n'est encore relié à cette personne." }));
    });
  }

  /* ---------- Deux vues : l'arbre, la fiche ---------- */

  var vue = "arbre", enCours = null;
  function montrer(v) {
    vue = v;
    [["arbre", "famille"], ["fiche", "fiche-personne"]].forEach(function (x) {
      var actif = x[0] === v, b = document.getElementById("onglet-" + x[0]);
      b.setAttribute("aria-selected", String(actif));
      b.tabIndex = actif ? 0 : -1;
      document.getElementById(x[1]).hidden = !actif;
    });
    // Les contenus associés et les propositions ne se chargent qu'avec la fiche
    var zone = document.getElementById("contenus-personne");
    if (v === "fiche" && enCours && zone && !zone.hasAttribute("data-personne")) {
      zone.setAttribute("data-personne", enCours.id);
      contenus(enCours, zone);
      correctionsPersonne(enCours, document.getElementById("fiche-personne"));
    }
  }
  ["arbre", "fiche"].forEach(function (v) {
    var b = document.getElementById("onglet-" + v);
    b.addEventListener("click", function () { montrer(v); });
    b.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      montrer(vue === "arbre" ? "fiche" : "arbre");
      document.getElementById("onglet-" + vue).focus();
    });
  });

  function correctionsPersonne(p, fiche) {
    var C = window.CorrectionPhoto;
    var section = document.getElementById("corr-arbre").content.firstElementChild.cloneNode(true);
    fiche.appendChild(section);
    var form = section.querySelector("form"), champs = form.elements;
    var message = section.querySelector("[role=status]"), avis = section.querySelector(".avis-famille");
    var certitude = C.choixCertitude();
    section.querySelector("[data-certitude]").replaceWith(certitude);
    champs.auteur.value = C.nomMemorise();
    // Dans l'espace famille : nom de la fiche de membre (imposé), sinon celui donné par Google.
    if (C.auteur) C.auteur().then(function (a) {
      if (a.nom && (a.verrouille || !champs.auteur.value)) champs.auteur.value = a.nom;
      champs.auteur.readOnly = !!a.verrouille;
      champs.auteur.closest("label").hidden = !!a.verrouille;
      var identite = section.querySelector(".identite");
      identite.hidden = !a.verrouille;
      identite.textContent = "Proposition envoyée en votre nom : " + a.nom;
    });
    var version = 0;
    function charger() {
      var appel = ++version;
      C.api("?personne=" + encodeURIComponent(p.id)).then(function (r) {
        if (appel !== version) return;
        avis.textContent = "";
        var visibles = r.corrections.filter(C.visible || Boolean);
        if (!visibles.length) return;
        avis.appendChild(el("h3", { texte: "Propositions de la famille" }));
        var liste = el("ul", { classe: "propositions" });
        visibles.forEach(function (c) { liste.appendChild(C.carteProposition(c, charger)); });
        avis.appendChild(liste);
      }).catch(function () { if (appel === version) avis.textContent = "Les propositions ne peuvent pas être affichées pour le moment."; });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var bouton = form.querySelector("button");
      if (bouton.disabled) return;
      var auteur = champs.auteur.value.trim(), remarque = champs.remarque.value.trim();
      if (!auteur || !remarque) { message.textContent = "Indiquez votre nom et votre proposition."; return; }
      bouton.disabled = true;
      var privee = certitude.privee;
      message.textContent = "Envoi en cours…";
      C.api("", { method: "POST", body: {
        personne: { id: p.id, nom: nom(p) }, auteur: { nom: auteur }, certitude: certitude.value,
        propose: { champ: champs.champ.value, remarque: remarque, source: champs.source.value.trim() }
      } }).then(function () {
        form.reset();
        champs.auteur.value = auteur;
        section.querySelector("details").open = false;
        message.textContent = "Votre proposition a été enregistrée." + (privee ? " Elle est privée : seuls vous et Samuel la voyez." : "");
        charger();
      }).catch(function () { message.textContent = "Envoi non confirmé. Votre saisie est conservée."; })
        .then(function () { bouton.disabled = false; });
    });
    charger();
  }

  // « Revenir à Mamili » : toujours au même endroit, à côté des onglets, dans l'arbre comme dans la fiche
  var racineArbre = parId[arbre.racine];
  var retourRacine = el("button", { type: "button", classe: "bouton bouton--discret arbre-racine", hidden: "",
    texte: "Revenir à " + (racineArbre ? (racineArbre.surnom || "").split("/")[0].trim() || nomAffiche(racineArbre) : "") });
  retourRacine.addEventListener("click", function () { afficher(arbre.racine, true, true); });
  document.querySelector(".arbre-onglets").insertAdjacentElement("afterend", retourRacine);

  function afficher(id, deplacer, choisie) {
    var p = parId[id] || parId[arbre.racine] || personnes[0];
    if (!p) {
      document.getElementById("famille").appendChild(el("p", { classe: "vide-rubrique", texte: "L'arbre n'est pas encore disponible." }));
      return;
    }

    var famille = document.getElementById("famille");
    famille.textContent = "";
    var parents = (p.parents || []).map(function (x) { return parId[x]; }).filter(Boolean);
    famille.appendChild(rang("Parents", parents.map(function (q) { return carte(q); }), "Parents à compléter"));
    var centre = [carte(p, true)];
    conjoints(p).forEach(function (c) { centre.push(el("span", { classe: "lien-union", texte: "avec" })); centre.push(carte(c)); });
    famille.appendChild(rang("", centre));
    var versFiche = el("button", { type: "button", classe: "bouton", texte: "Sa fiche, ses photos, ses souvenirs" });
    versFiche.addEventListener("click", function () { montrer("fiche"); document.getElementById("fiche-personne").scrollIntoView({ block: "nearest" }); });
    famille.appendChild(el("div", { classe: "rang rang--fiche" }, [versFiche]));
    var enf = enfants(p);
    if (enf.length) famille.appendChild(rang("Enfants", enf.map(function (q) { return carte(q); })));
    var freres = fratrie(p);   // mêmes liens que dans la fiche : un parent commun, ou une fratrie déclarée
    if (freres.length) {
      var rangFratrie = rang(freres.length > 1 ? "Frères et sœurs" : freres[0].sexe === "M" ? "Frère" : freres[0].sexe === "F" ? "Sœur" : "Frère ou sœur", freres.map(function (q) { return carte(q); }));
      rangFratrie.classList.add("rang--fratrie");
      famille.appendChild(rangFratrie);
    }
    retourRacine.hidden = !parId[arbre.racine] || p.id === arbre.racine;

    var fiche = document.getElementById("fiche-personne");
    fiche.textContent = "";
    fiche.appendChild(el("div", { classe: "tete-info" }, [el("h2", { texte: nomAffiche(p) + (surnoms(p) ? " (" + surnoms(p) + ")" : "") }), window.FAVORIS ? window.FAVORIS.bouton("personne", p.id, nom(p)) : null]));
    var sous = [naissanceNom(p), dates(p)].filter(Boolean).join(", ");
    if (sous) fiche.appendChild(el("p", { classe: "sous-nom", texte: sous }));
    var dl = el("dl");
    if (p.vivant !== false) {
      ligneFiche(dl, "Dates", p.vivant === true ? "Personne vivante : ses dates ne sont pas affichées." : "Dates non affichées : statut à confirmer.");
      if (p.naissance && p.naissance.lieu) ligneFiche(dl, "Naissance", "à " + p.naissance.lieu);
    } else {
      ligneFiche(dl, "Naissance", evenement(p.naissance));
      ligneFiche(dl, "Décès", evenement(p.deces));
    }
    var fr = fratrie(p);
    ligneFiche(dl, fr.length > 1 ? "Frères et sœurs" : "Frère ou sœur", fr.map(function (q, i) {
      var b = el("button", { type: "button", classe: "lien-effacer", texte: nomAffiche(q) });
      b.addEventListener("click", function () { afficher(q.id, true, true); });
      return b;
    }));
    if ((p.fratrie_declaree || []).length) ligneFiche(dl, "Fratrie déclarée", "Les liens de fratrie rapportés par la famille ne supposent pas que les deux parents soient communs.");
    ligneFiche(dl, "Sa vie", p.bio);
    ligneFiche(dl, "Sources", (p.sources || []).join(" ; "));
    if (p.certitude) ligneFiche(dl, "Fiabilité", el("span", { classe: "etiquette" + (p.certitude === "confirmé" ? " etiquette--prete" : ""), texte: p.certitude === "confirmé" ? "Confirmé par des documents" : "À vérifier" }));
    // Appellation de l’arbre, sinon le nom confirmé par le référentiel des noms s’il figure sur des photos.
    var confirme = I && I.nomConfirme ? I.nomConfirme(p) : null;
    var appellation = (p.photos || [])[0] || (confirme && nbPhotos[confirme] ? confirme : null);
    if (appellation) {
      var n = nbPhotos[(I && I.nom(appellation)) || appellation] || 0;
      ligneFiche(dl, "Photos", el("a", { href: S.lienPhotos({ p: appellation }), texte: n ? "Voir ses " + S.pluriel(n, "photo", "photos") : "Chercher ses photos" }));
    }
    fiche.appendChild(dl);
    fiche.appendChild(el("div", { classe: "contenus-personne", id: "contenus-personne" }));
    enCours = p;
    montrer(vue);

    document.querySelectorAll("#liste-personnes button").forEach(function (b) {
      if (b.getAttribute("data-id") === p.id) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    // Une étape par personne choisie : Retour ramène à la précédente
    var ici = "#" + encodeURIComponent(p.id);
    if (choisie && location.hash !== ici) S.avancer(location.pathname + location.search + ici);
    else S.noterEtape({}, location.pathname + location.search + ici);
    if (deplacer) document.querySelector(".arbre-onglets").scrollIntoView({ block: "nearest" });
  }

  // Liste de toutes les personnes
  var liste = document.getElementById("liste-personnes");
  var tri = personnes.slice().sort(function (a, b) {
    return (a.nom_usage || a.nom).localeCompare(b.nom_usage || b.nom, "fr") || a.prenoms.localeCompare(b.prenoms, "fr");
  });
  tri.forEach(function (p) {
    p._texte = S.normaliser([p.prenoms, p.nom, p.nom_usage, p.surnom, ...(p.photos || []), ...((I && I.variantes(nom(p))) || [])].join(" "));
    var b = el("button", { type: "button", "data-id": p.id }, [nomAffiche(p), el("small", { texte: [surnoms(p), dates(p)].filter(Boolean).join(", ") || " " })]);
    b.addEventListener("click", function () {
      afficher(p.id, true, true);
      if (window.matchMedia("(max-width: 52rem)").matches) document.getElementById("index-personnes").open = false;
    });
    liste.appendChild(el("li", { "data-texte": p._texte }, [b]));
  });

  if (I) I.suggestions(document.getElementById("q-personne"));
  document.getElementById("q-personne").addEventListener("input", function () {
    var mots = S.normaliser(this.value).split(/\s+/).filter(Boolean);
    liste.querySelectorAll("li").forEach(function (li) {
      var t = li.getAttribute("data-texte");
      li.hidden = !mots.every(function (m) { return t.indexOf(m) !== -1; });
    });
  });

  if (window.matchMedia("(max-width: 52rem)").matches) document.getElementById("index-personnes").open = false;
  // Un lien vers une personne (recherche, favoris) ouvre sa fiche ; sinon l'arbre
  if (location.hash.length > 1 && parId[decodeURIComponent(location.hash.slice(1))]) vue = "fiche";
  var garde = S.repere();
  if (garde && garde.page) vue = garde.page.vue;
  afficher(location.hash.length > 1 ? decodeURIComponent(location.hash.slice(1)) : garde && garde.page && parId[garde.page.id] ? garde.page.id : arbre.racine, false);
  S.suivrePage({ cartes: "main > *", lire: function () { return { vue: vue, id: enCours && enCours.id }; } });
  window.addEventListener("hashchange", function () {
    if (location.hash.length > 1) afficher(decodeURIComponent(location.hash.slice(1)), true);
  });
  });
})();
