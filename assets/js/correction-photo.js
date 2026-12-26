/* Proposer une correction sur une photo ou un film, sans quitter la page.
   Une fenêtre s'ouvre par-dessus la fiche : date, lieu, événement et personnes (remplacer,
   retirer, ajouter, avec les noms écrits comme dans la photothèque). La proposition est
   enregistrée dans la base de l'espace famille (/api/corrections) ; si elle ne répond pas,
   elle part par e-mail à Samuel (FormSubmit), avec un résumé lisible et les données en JSON.
   Dans l'espace famille, le nom de la personne connectée est repris de sa fiche de membre.
   Utilisé par assets/js/phototheque.js : window.CorrectionPhoto.ouvrir(photo, toutesLesPhotos)
   et par assets/js/films.js : window.CorrectionPhoto.ouvrir(film, photosEtFilms, { type: "film" }). */
(function () {
  "use strict";

  var SITE = window.SITE || {};
  var I = window.IDENTITES;
  var normaliser = SITE.normaliser || function (s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  };
  var MEMOIRE = "correction-photo-auteur";
  var PAGE_MERCI = "https://memoires-familiales.github.io/participer/merci.html";
  var ORIGINE_MERCI = "https://memoires-familiales.github.io";
  var DELAI_CONFIRMATION = 45000; // FormSubmit répond parfois lentement
  // Deux réponses, en boutons (Samuel, 25/12/2026). Les valeurs enregistrées restent celles d'avant : les propositions
  // déjà faites gardent leur sens, et tout ce qui n'est pas « sûr » se lit « Pas certain ». « Certain » rend la proposition privée : c'est le serveur qui
  // l'assure (functions/_lib/confidentialite.js), la page ne fait que l'expliquer.
  var CERTITUDES = [
    { valeur: "J'en suis sûr(e)", titre: "Certain", note: "Privé : seuls vous et Samuel verrez cette proposition." },
    { valeur: "Je crois, à vérifier", titre: "Pas certain", note: "La famille verra cette proposition et pourra donner son avis." }
  ];

  // Case d'une information dans le tableau « attente » du serveur (functions/_lib/confidentialite.js)
  function place(id, champ) {
    var h = 2166136261;
    Array.from(id + "|" + champ).forEach(function (c) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); });
    return (h >>> 0) % 1024;
  }

  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "texte") n.textContent = attrs[k];
      else if (k === "classe") n.className = attrs[k];
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (enfants || []).forEach(function (e) {
      if (e != null) n.appendChild(typeof e === "string" ? document.createTextNode(e) : e);
    });
    return n;
  }

  // « Êtes-vous sûr(e) ? » : deux boutons (des boutons radio), « Pas certain » par défaut. .value donne la réponse.
  // bref : les deux boutons seuls, sans la question ni l'explication (tuile sous une photo).
  var groupes = 0;
  function choixCertitude(bref) {
    var nom = "certitude-" + (++groupes);
    var note = el("p", { classe: "certitude__note petit", role: "status" });
    var radios = CERTITUDES.map(function (c, i) {
      var r = el("input", { type: "radio", name: nom, value: c.valeur, onchange: maj });
      r.checked = i === CERTITUDES.length - 1;
      return r;
    });
    function choisie() { return CERTITUDES[Math.max(0, radios.findIndex(function (r) { return r.checked; }))]; }
    function maj() { note.textContent = choisie().note; }
    var bloc = el("fieldset", { classe: "certitude" }, [
      el("legend", { classe: bref ? "visuellement-cache" : "petit", texte: "Êtes-vous sûr(e) ?" }),
      el("div", { classe: "certitude__choix" }, radios.map(function (r, i) {
        return el("label", null, [r, el("span", { texte: CERTITUDES[i].titre })]);
      })),
      bref ? null : note
    ]);
    Object.defineProperty(bloc, "value", { get: function () { return choisie().valeur; } });
    Object.defineProperty(bloc, "privee", { get: function () { return choisie() === CERTITUDES[0]; } });
    maj();
    return bloc;
  }

  function texteLieu(p) {
    if (typeof p.lieu === "string") return p.lieu.trim();
    var l = p.lieu || {};
    return [l.precis, l.ville, l.pays].filter(Boolean).join(", ");
  }

  // ---------------------------------------------------------------- listes de suggestions

  var listes = null;
  function construireListes(photos) {
    var personnes = {}, lieux = {}, evenements = {};
    photos.forEach(function (p) {
      ((I && I.noms(p.personnes)) || p.personnes || []).forEach(function (n) { personnes[n] = (personnes[n] || 0) + 1; });
      var l = texteLieu(p);
      if (l) lieux[l] = (lieux[l] || 0) + 1;
      if (p.lieu && p.lieu.ville) {
        var v = [p.lieu.ville, p.lieu.pays].filter(Boolean).join(", ");
        lieux[v] = (lieux[v] || 0) + 1;
      }
      if (p.evenement) evenements[p.evenement] = (evenements[p.evenement] || 0) + 1;
    });
    function enListe(o) {
      return Object.keys(o).map(function (k) { return { texte: k, nb: o[k], cle: normaliser(k) }; });
    }
    var noms = enListe(personnes).map(function (entree) {
      entree.variantes = I ? I.variantes(entree.texte).map(normaliser) : undefined;
      return entree;
    });
    listes = { personnes: noms, lieux: enListe(lieux), evenements: enListe(evenements) };
  }

  // Chaque mot tapé doit commencer un mot du nom (« jo luq » trouve « Joséphine … LUQUE »).
  function chercher(liste, saisie) {
    var mots = normaliser(saisie).split(/[^a-z0-9]+/).filter(Boolean);
    if (!mots.length) return [];
    return liste.filter(function (e) {
      return (e.variantes || [e.cle]).some(function (variante) {
        var morceaux = variante.split(/[^a-z0-9]+/).filter(Boolean);
        return mots.every(function (m) { return morceaux.some(function (x) { return x.indexOf(m) === 0; }); });
      });
    }).sort(function (a, b) {
      var pa = a.cle.indexOf(mots[0]) === 0 ? 0 : 1, pb = b.cle.indexOf(mots[0]) === 0 ? 0 : 1;
      return pa - pb || b.nb - a.nb || a.texte.localeCompare(b.texte, "fr");
    }).slice(0, 8);
  }

  // ---------------------------------------------------------------- champ avec suggestions

  var compteur = 0;
  function champSuggestions(options) {
    var id = "corr-" + (++compteur);
    var entree = el("input", {
      type: "text", id: id, autocomplete: "off", spellcheck: "false", role: "combobox",
      "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": id + "-liste",
      placeholder: options.exemple || ""
    });
    var liste = el("ul", { id: id + "-liste", role: "listbox", classe: "suggestions", hidden: "" });
    var choix = [], actif = -1;
    var bloc = el("div", { classe: "champ-suggestions" }, [entree, liste]);
    bloc.entree = entree;
    bloc.estConnu = function () {
      var v = normaliser(entree.value.trim());
      return options.liste().some(function (e) { return e.cle === v; });
    };

    function fermer() { liste.hidden = true; entree.setAttribute("aria-expanded", "false"); actif = -1; }
    function choisir(texte) { entree.value = texte; fermer(); if (options.auChoix) options.auChoix(texte); }
    function surligner(i) {
      actif = i;
      Array.prototype.forEach.call(liste.children, function (li, j) { li.setAttribute("aria-selected", j === i ? "true" : "false"); });
      if (i >= 0) entree.setAttribute("aria-activedescendant", id + "-o" + i); else entree.removeAttribute("aria-activedescendant");
    }
    function proposer() {
      var saisie = entree.value.trim();
      choix = chercher(options.liste(), saisie).slice(0, options.nombre || 8);
      liste.textContent = "";
      choix.forEach(function (e, i) {
        liste.appendChild(el("li", { id: id + "-o" + i, role: "option", "aria-selected": "false", onmousedown: function (ev) { ev.preventDefault(); choisir(e.texte); } }, [
          el("span", { texte: e.texte }),
          options.unite ? el("small", { texte: e.nb + " " + (e.nb > 1 ? options.unite[1] : options.unite[0]) }) : null
        ]));
      });
      var exacte = normaliser(saisie);
      var exact = choix.some(function (e) { return (e.variantes || [e.cle]).includes(exacte); });
      if (saisie && !exact && options.libre) {
        var i = choix.length;
        choix.push({ texte: saisie, nouveau: true });
        liste.appendChild(el("li", { id: id + "-o" + i, role: "option", "aria-selected": "false", classe: "nouveau", onmousedown: function (ev) { ev.preventDefault(); choisir(saisie); } }, [
          el("span", { texte: "« " + saisie + " »" }), el("small", { texte: options.libre })
        ]));
      }
      liste.hidden = !choix.length;
      entree.setAttribute("aria-expanded", choix.length ? "true" : "false");
      surligner(-1);
    }
    entree.addEventListener("input", proposer);
    entree.addEventListener("blur", function () { setTimeout(fermer, 120); });
    entree.addEventListener("keydown", function (e) {
      if (liste.hidden) { if (e.key === "ArrowDown" && entree.value) { proposer(); e.preventDefault(); } return; }
      if (e.key === "ArrowDown") { e.preventDefault(); surligner(Math.min(actif + 1, choix.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); surligner(Math.max(actif - 1, 0)); }
      else if (e.key === "Enter" && actif >= 0) { e.preventDefault(); choisir(choix[actif].texte); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fermer(); }
    });
    return bloc;
  }

  // ---------------------------------------------------------------- la fenêtre

  // « photo » désigne l'élément corrigé : une photo, ou un film quand type vaut "film".
  var fenetre = null, photo = null, etat = null, identite = null, type = "photo";
  var MOTS = {
    photo: { la: "la photo", sous: "sous la photo", aucun: "Personne n'est encore nommé sur cette photo.",
      maj: "Samuel mettra la photothèque à jour", retour: "Revenir à la photo", dans: "Sur la photo : ",
      position: "Où sur la photo ? (facultatif) — ex. : 2e rang, à gauche" },
    film: { la: "le film", sous: "sous le film", aucun: "Personne n'est encore nommé dans ce film.",
      maj: "Samuel mettra la fiche du film à jour", retour: "Revenir au film", dans: "Dans le film : ",
      position: "À quel moment ? (facultatif) — ex. : vers 0:20, à gauche" }
  };
  function mots() { return MOTS[type] || MOTS.photo; }
  function nomCible() {
    return type === "film" ? "le film « " + (photo.titre || photo.id) + " »" : "la photo " + (photo.numero || "");
  }

  // ---------------------------------------------------------------- la personne connectée

  // Dans l'espace famille, Cloudflare Access sait qui est connecté. /api/corrections/etat renvoie
  // son adresse et, si elle figure parmi les membres, le prénom et le nom de sa fiche : c'est ce nom
  // qui signe ses propositions et ses avis (le serveur l'impose). À défaut, le nom transmis par
  // Google à la connexion, puis le dernier nom saisi sur cet appareil.
  var session = null;
  function auteurConnecte() {
    if (session) return session;
    if (!SITE.espaceFamille || !window.fetch) return (session = Promise.resolve({ email: "", nom: "", verrouille: false }));
    session = api("/etat").catch(function () { return {}; }).then(function (j) {
      var a = { email: j.email || "", nom: j.nom || "", verrouille: !!j.nom };
      if (a.nom) return a;
      return fetch("/cdn-cgi/access/get-identity", { credentials: "same-origin" })
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (g) {
          a.email = a.email || g.email || "";
          a.nom = typeof g.name === "string" ? g.name.trim().slice(0, 120) : "";
          return a;
        })
        .catch(function () { return a; });
    });
    return session;
  }
  function appliquerAuteur(a, saisieInitiale) {
    if (!etat || !etat.auteur || !fenetre) return;
    identite = a.email || null;
    var champ = etat.auteur, note = fenetre.querySelector(".identite");
    if (a.nom && (a.verrouille || champ.value === saisieInitiale)) champ.value = a.nom;
    champ.readOnly = !!a.verrouille;
    champ.classList.toggle("champ-verrouille", !!a.verrouille);
    // Nom de la fiche de membre : rien à saisir, la proposition part à son nom
    champ.hidden = !!a.verrouille;
    var etiquette = fenetre.querySelector('label[for="corr-auteur"]');
    if (etiquette) etiquette.hidden = champ.hidden;
    if (note && a.email) {
      note.textContent = a.verrouille ? "Proposition envoyée en votre nom : " + a.nom : "Connecté(e) avec " + a.email;
      note.hidden = false;
    }
  }

  function ligneCorrection(titre, actuel, champ, cle) {
    var bouton = el("button", { type: "button", classe: "bouton bouton--discret", "aria-expanded": "false", texte: actuel ? "Corriger" : "Ajouter" });
    var zone = el("div", { classe: "correction__saisie", hidden: "" }, [champ]);
    bouton.addEventListener("click", function () {
      var ouvert = zone.hidden;
      zone.hidden = !ouvert;
      bouton.setAttribute("aria-expanded", ouvert ? "true" : "false");
      bouton.textContent = ouvert ? "Annuler" : (actuel ? "Corriger" : "Ajouter");
      etat.actifs[cle] = ouvert;
      if (ouvert) (champ.entree || champ.querySelector("input,textarea")).focus();
      majEnvoi();
    });
    return el("div", { classe: "correction__ligne" }, [
      el("div", { classe: "correction__tete" }, [
        el("div", null, [el("span", { classe: "correction__titre", texte: titre }), el("span", { classe: "correction__actuel", texte: actuel || "non renseigné" })]),
        bouton
      ]),
      zone
    ]);
  }

  function blocPersonnes() {
    var bloc = el("div", { classe: "correction__ligne" });
    bloc.appendChild(el("div", { classe: "correction__tete" }, [
      el("div", null, [el("span", { classe: "correction__titre", texte: "Personnes" }),
        el("span", { classe: "correction__actuel", texte: (photo.personnes || []).length ? "Touchez un nom mal reconnu pour le corriger." : mots().aucun })])
    ]));

    var puces = el("div", { classe: "correction__personnes" });
    (photo.personnes || []).forEach(function (nom) {
      var saisie = null;
      var puce = el("button", { type: "button", classe: "puce-personne", "aria-pressed": "false", texte: nom });
      var detail = el("div", { classe: "correction__remplacement", hidden: "" });
      puce.addEventListener("click", function () {
        var ouvert = detail.hidden;
        detail.hidden = !ouvert;
        puce.setAttribute("aria-pressed", ouvert ? "true" : "false");
        if (ouvert && !saisie) {
          saisie = champSuggestions({ liste: function () { return listes.personnes; }, exemple: "Tapez le début du nom…", unite: ["photo", "photos"], libre: "nouveau nom", auChoix: majEnvoi });
          var retirer = el("label", { classe: "case" }, [el("input", { type: "checkbox" }), el("span", { texte: "Ce n'est pas " + nom + ", et je ne sais pas qui c'est" })]);
          retirer.querySelector("input").addEventListener("change", function () { saisie.entree.disabled = this.checked; majEnvoi(); });
          saisie.entree.addEventListener("input", majEnvoi);
          detail.appendChild(el("label", { classe: "petit", "for": saisie.entree.id, texte: "Ce n'est pas " + nom + ", c'est :" }));
          detail.appendChild(saisie);
          detail.appendChild(retirer);
          etat.remplacements.push({ nom: nom, saisie: saisie, retirer: retirer.querySelector("input"), detail: detail });
        }
        if (ouvert) saisie.entree.focus();
        majEnvoi();
      });
      puces.appendChild(el("div", { classe: "personne-a-corriger" }, [puce, detail]));
    });
    bloc.appendChild(puces);

    var ajouts = el("div", { classe: "correction__ajouts" });
    var boutonAjout = el("button", { type: "button", classe: "bouton bouton--discret", texte: "+ Ajouter une personne" });
    boutonAjout.addEventListener("click", function () {
      var saisie = champSuggestions({ liste: function () { return listes.personnes; }, exemple: "Tapez le début du nom…", unite: ["photo", "photos"], libre: "nouveau nom", auChoix: majEnvoi });
      var position = el("input", { type: "text", placeholder: mots().position });
      var retirer = el("button", { type: "button", classe: "lien-retirer", "aria-label": "Retirer cette ligne", texte: "Retirer" });
      var ligne = el("div", { classe: "ajout-personne" }, [saisie, position, retirer]);
      var entree = { saisie: saisie, position: position, ligne: ligne };
      retirer.addEventListener("click", function () { ligne.remove(); etat.ajouts.splice(etat.ajouts.indexOf(entree), 1); majEnvoi(); });
      saisie.entree.addEventListener("input", majEnvoi);
      etat.ajouts.push(entree);
      ajouts.appendChild(ligne);
      saisie.entree.focus();
      majEnvoi();
    });
    bloc.appendChild(ajouts);
    var pied = [boutonAjout];
    if (photo.inconnus) pied.push(el("span", { classe: "petit", texte: photo.inconnus + (photo.inconnus > 1 ? " visages restent à identifier" : " visage reste à identifier") }));
    bloc.appendChild(el("div", { classe: "correction__pied-personnes" }, pied));
    return bloc;
  }

  function construire() {
    etat = { actifs: {}, remplacements: [], ajouts: [] };
    var p = photo, date = p.date || {};
    var vignette = type === "film" ? p.affiche : p.images && (p.images.miniature || p.images.web);
    if (vignette && !/^(https?:|\/)/.test(vignette)) vignette = (SITE.racine || document.body.getAttribute("data-racine") || "") + vignette;

    var champDate = el("div", null, [
      el("input", { type: "text", "aria-label": "Date proposée", placeholder: "ex. : été 1958, 12 avril 1947, vers 1950", oninput: majEnvoi })
    ]);
    var champLieu = champSuggestions({ liste: function () { return listes.lieux; }, exemple: "ex. : Casablanca, Maroc", unite: ["photo", "photos"], libre: "nouveau lieu", auChoix: majEnvoi });
    champLieu.entree.setAttribute("aria-label", "Lieu proposé");
    champLieu.entree.addEventListener("input", majEnvoi);
    var champEvenement = champSuggestions({ liste: function () { return listes.evenements; }, exemple: "ex. : Mariage de Colette et Josian", unite: ["photo", "photos"], libre: "nouvel événement", auChoix: majEnvoi });
    champEvenement.entree.setAttribute("aria-label", "Événement proposé");
    champEvenement.entree.addEventListener("input", majEnvoi);
    etat.champs = { date: champDate.querySelector("input"), lieu: champLieu.entree, evenement: champEvenement.entree };

    var memo = {};
    try { memo = JSON.parse(localStorage.getItem(MEMOIRE) || "{}"); } catch (e) { /* pas de mémoire locale */ }

    var certitude = choixCertitude();
    var remarque = el("textarea", { id: "corr-remarque", rows: "2", placeholder: "Un détail, un souvenir, une source… (facultatif)", oninput: majEnvoi });
    var auteur = el("input", { type: "text", id: "corr-auteur", autocomplete: "name", value: memo.nom || "", placeholder: "Votre prénom et votre nom" });
    var pot = el("input", { type: "text", name: "_honey", tabindex: "-1", autocomplete: "off", classe: "pot-de-miel", "aria-hidden": "true" });
    etat.certitude = certitude; etat.remarque = remarque; etat.auteur = auteur; etat.pot = pot;

    var formulaire = el("form", { classe: "correction__formulaire", novalidate: "" }, [
      ligneCorrection("Date", date.precision === "inconnue" ? "" : date.libelle, champDate, "date"),
      ligneCorrection("Lieu", texteLieu(p), champLieu, "lieu"),
      ligneCorrection("Événement", p.evenement || "", champEvenement, "evenement"),
      blocPersonnes(),
      el("div", { classe: "correction__ligne correction__ligne--libre" }, [
        el("label", { "for": "corr-remarque", classe: "correction__titre", texte: "Autre chose à signaler" }), remarque
      ]),
      el("div", { classe: "correction__envoi" }, [
        certitude,
        el("label", { "for": "corr-auteur", classe: "petit", texte: "De la part de" }), auteur,
        el("p", { classe: "identite petit", hidden: "" }),
        pot,
        el("p", { classe: "correction__erreur", role: "alert", hidden: "" }),
        el("div", { classe: "correction__boutons" }, [
          el("button", { type: "submit", classe: "bouton", id: "corr-envoyer", texte: "Envoyer à Samuel" }),
          el("button", { type: "button", classe: "bouton bouton--discret", texte: "Annuler", onclick: fermer })
        ])
      ])
    ]);
    formulaire.addEventListener("submit", envoyer);

    fenetre.textContent = "";
    fenetre.appendChild(el("div", { classe: "correction__barre" }, [
      el("h2", { id: "corr-titre", texte: "Proposer une correction" }),
      el("button", { type: "button", classe: "fiche__fermer", "aria-label": "Fermer sans envoyer", texte: "Fermer", onclick: fermer })
    ]));
    fenetre.appendChild(el("div", { classe: "correction__corps" }, [
      el("div", { classe: "correction__photo" }, [
        vignette ? el("img", { src: vignette, alt: "" }) : null,
        el("p", null, [el("strong", { texte: type === "film" ? p.titre || "Film" : p.numero || "Photo" }), el("br"), document.createTextNode([date.libelle, texteLieu(p)].filter(Boolean).join(" · "))])
      ]),
      el("p", { classe: "petit", texte: "Choisissez ce qui est à corriger ou à compléter. Rien ne change avant la validation de Samuel." }),
      formulaire
    ]));
    var saisieInitiale = auteur.value;
    auteurConnecte().then(function (a) { appliquerAuteur(a, saisieInitiale); });
  }

  // ---------------------------------------------------------------- ce qui est proposé

  function propositions() {
    var c = { date: null, lieu: null, evenement: null, remplacer: [], retirer: [], ajouter: [] };
    ["date", "lieu", "evenement"].forEach(function (k) {
      var v = etat.champs[k].value.trim();
      if (etat.actifs[k] && v) c[k] = v;
    });
    etat.remplacements.forEach(function (r) {
      if (r.detail.hidden) return;
      if (r.retirer.checked) c.retirer.push(r.nom);
      else if (r.saisie.entree.value.trim()) c.remplacer.push({ avant: r.nom, apres: r.saisie.entree.value.trim(), nouveau: !r.saisie.estConnu() });
    });
    etat.ajouts.forEach(function (a) {
      var nom = a.saisie.entree.value.trim();
      if (nom) c.ajouter.push({ nom: nom, position: a.position.value.trim(), nouveau: !a.saisie.estConnu() });
    });
    c.remarque = etat.remarque.value.trim();
    c.vide = !(c.date || c.lieu || c.evenement || c.remplacer.length || c.retirer.length || c.ajouter.length || c.remarque);
    return c;
  }

  function majEnvoi() {
    // le bouton reste actif ; on efface seulement l'éventuel message « choisissez quelque chose »
    var n = fenetre && fenetre.querySelector(".correction__erreur");
    if (n && !n.hidden && !propositions().vide && /Choisissez/.test(n.textContent)) { n.hidden = true; n.textContent = ""; }
  }

  function lienPhoto() {
    var page = type === "film" ? "films/index.html" : "phototheque/index.html";
    var base = SITE.espaceFamille ? location.origin + location.pathname : (SITE.adresseEspaceFamille || "") + page;
    return base + "#" + encodeURIComponent(type === "film" ? photo.id : photo.numero || photo.id);
  }

  function contenu(c, nom) {
    var p = photo, date = p.date || {};
    var champs = {};
    if (type === "film") champs["Film"] = (p.titre || p.id) + " (" + p.id + ")";
    else champs["Photo"] = (p.numero || p.id) + (p.titre && p.titre !== p.numero ? " — " + p.titre : "");
    champs["Lien"] = lienPhoto();
    if (c.date) champs["Date"] = (date.libelle || "inconnue") + " → " + c.date;
    if (c.lieu) champs["Lieu"] = (texteLieu(p) || "non renseigné") + " → " + c.lieu;
    if (c.evenement) champs["Événement"] = (p.evenement || "non renseigné") + " → " + c.evenement;
    if (c.remplacer.length) champs["Personnes mal reconnues"] = c.remplacer.map(function (r) { return r.avant + " → " + r.apres + (r.nouveau ? " (nom absent de la photothèque)" : ""); }).join(" ; ");
    if (c.retirer.length) champs["Personnes à retirer"] = c.retirer.join(" ; ");
    if (c.ajouter.length) champs["Personnes à ajouter"] = c.ajouter.map(function (a) { return a.nom + (a.position ? " (" + a.position + ")" : "") + (a.nouveau ? " (nom absent de la photothèque)" : ""); }).join(" ; ");
    if (c.remarque) champs["Remarque"] = c.remarque;
    champs["Certitude"] = etat.certitude.value;
    champs["De la part de"] = nom + (identite ? " (connecté(e) avec " + identite + ")" : "");
    champs["Données pour la mise à jour"] = JSON.stringify({
      version: 1, photo: type === "film" ? undefined : { numero: p.numero || "", id: p.id },
      film: type === "film" ? { id: p.id, titre: p.titre || "" } : undefined,
      actuel: { date: date.libelle || "", lieu: texteLieu(p), evenement: p.evenement || "", personnes: p.personnes || [] },
      propose: { date: c.date, lieu: c.lieu, evenement: c.evenement, remplacer: c.remplacer, retirer: c.retirer, ajouter: c.ajouter, remarque: c.remarque },
      certitude: etat.certitude.value, auteur: { nom: nom, email: identite || "" }, envoye_le: new Date().toISOString()
    });
    return champs;
  }

  function texteACopier(champs) {
    return Object.keys(champs).map(function (k) { return k + " : " + champs[k]; }).join("\n");
  }

  function erreur(message, cible) {
    var n = fenetre.querySelector(".correction__erreur");
    n.textContent = message;
    n.hidden = !message;
    if (cible) cible.focus();
  }

  function envoyer(e) {
    e.preventDefault();
    var c = propositions();
    if (c.vide) { erreur("Choisissez au moins une chose à corriger ou à compléter."); return; }
    var nom = etat.auteur.value.trim();
    if (!nom) { erreur("Indiquez votre prénom et votre nom, pour que Samuel sache qui propose la correction.", etat.auteur); return; }
    if (etat.pot.value) return; // robot
    erreur("");
    if (!etat.auteur.readOnly) try { localStorage.setItem(MEMOIRE, JSON.stringify({ nom: nom })); } catch (err) { /* pas de mémoire locale */ }

    var champs = contenu(c, nom);
    var corps = Object.assign({
      _subject: (type === "film" ? "Correction film « " + (photo.titre || photo.id) + " »" : "Correction photo " + (photo.numero || "")) + " (" + nom + ")",
      _template: "table",
      _captcha: "false"
    }, champs);
    var bouton = fenetre.querySelector("#corr-envoyer");
    bouton.disabled = true;
    bouton.textContent = "Envoi en cours…";
    var donnees = JSON.parse(champs["Données pour la mise à jour"]);
    var photoEnvoyee = photo;
    // 1. La base des corrections de l'espace famille (même site : pas de service extérieur)
    var privee = etat.certitude.privee;
    var cible = type === "film" ? { film: donnees.film } : { photo: donnees.photo };
    api("", { method: "POST", body: Object.assign(cible, { actuel: donnees.actuel, propose: donnees.propose,
      certitude: donnees.certitude, auteur: { nom: nom } }) })
      .then(function () {
        console.info("[correction] enregistrée dans la base de l'espace famille");
        cache = null;
        merci(corps, true, privee);
        if (rafraichir) rafraichir(photoEnvoyee);
      })
      .catch(function (err) {
        // 2. Base absente ou injoignable : e-mail par FormSubmit
        console.warn("[correction] base indisponible (" + (err && err.message) + "), envoi par e-mail");
        envoyerParFormSubmit(corps);
      });
  }

  function envoyerParFormSubmit(corps) {
    // Formulaire classique de FormSubmit, envoyé dans un cadre caché : pas de nouvel onglet.
    // FormSubmit renvoie vers la page merci du site public, qui confirme l'envoi par un message ;
    // sans confirmation dans le délai, la fenêtre propose la messagerie ou le texte à copier.
    // (L'envoi ajax restait sans réponse chez Samuel le 24/11 ; le formulaire classique passe.)
    var envoi = SITE.contributions || {};
    var nomCadre = "envoi-correction-" + Date.now();
    var cadre = el("iframe", { name: nomCadre, title: "Envoi de la correction", classe: "cadre-envoi", "aria-hidden": "true", tabindex: "-1" });
    var formulaire = el("form", { method: "POST", action: envoi.service + envoi.destinataire, target: nomCadre, hidden: "" });
    Object.keys(corps).forEach(function (k) { formulaire.appendChild(el("input", { type: "hidden", name: k, value: corps[k] })); });
    formulaire.appendChild(el("input", { type: "hidden", name: "_next", value: PAGE_MERCI }));
    document.body.appendChild(cadre);
    document.body.appendChild(formulaire);

    var bouton = fenetre.querySelector("#corr-envoyer");
    erreur("");
    var fini = false;
    function terminer() {
      fini = true;
      window.removeEventListener("message", ecouter);
      clearTimeout(minuterie);
      setTimeout(function () { cadre.remove(); formulaire.remove(); }, 2000);
    }
    function ecouter(ev) {
      if (fini || ev.origin !== ORIGINE_MERCI || !ev.data || ev.data.type !== "memoires-envoi-confirme") return;
      console.info("[correction] envoi confirmé par FormSubmit");
      terminer();
      merci(corps);
    }
    window.addEventListener("message", ecouter);
    var minuterie = setTimeout(function () {
      if (fini) return;
      console.warn("[correction] pas de confirmation de FormSubmit après " + DELAI_CONFIRMATION / 1000 + " s");
      terminer();
      bouton.disabled = false;
      bouton.textContent = "Réessayer";
      erreur("L'envoi n'a pas été confirmé : le service d'envoi ne répond pas pour le moment. Réessayez dans un instant, ou envoyez-la autrement :");
      var ancien = fenetre.querySelector(".correction__envoi .correction__copie");
      if (ancien) ancien.remove();
      var secours = autresMoyens(corps);
      secours.open = true;
      fenetre.querySelector(".correction__envoi").appendChild(secours);
    }, DELAI_CONFIRMATION);
    console.info("[correction] envoi par le formulaire FormSubmit (cadre caché)");
    formulaire.submit();
  }

  // ---------------------------------------------------------------- base des corrections

  var cache = null, rafraichir = null, attente = "";
  function api(chemin, options) {
    options = options || {};
    if (!/^https?:$/.test(location.protocol) || !window.fetch) return Promise.reject(new Error("hors ligne"));
    var arret = window.AbortController ? new AbortController() : null;
    var minuterie = setTimeout(function () { if (arret) arret.abort(); }, 12000);
    return fetch((SITE.racine || "") + "api/corrections" + chemin, {
      method: options.method || "GET",
      credentials: "same-origin",
      headers: options.body ? { "Content-Type": "application/json" } : {},
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: arret ? arret.signal : undefined
    }).then(function (r) {
      clearTimeout(minuterie);
      var type = r.headers.get("content-type") || "";
      if (type.indexOf("application/json") === -1) throw new Error("réponse inattendue " + r.status);
      return r.json().then(function (j) { 
        if (r.ok) return j;
        var e = new Error(j.message || ("erreur " + r.status));
        e.refus = !!j.message && r.status < 500;   // refus expliqué par le serveur, à montrer tel quel
        throw e;
       });
    }, function (e) { clearTimeout(minuterie); throw e; });
  }
  function toutes() {
    if (!cache) cache = api("").then(function (j) { attente = j.attente || ""; return j.corrections || []; }).catch(function (e) { cache = null; throw e; });
    return cache;
  }

  // Une information (« date », « lieu », « personnes ») a-t-elle déjà une proposition en attente ? Le tableau du
  // serveur mélange exprès quelques cases au hasard : « oui » ne dit pas qu'une proposition existe.
  function enAttente(o, champ) {
    if (!attente) return false;
    return [o.id, o.numero].filter(Boolean).some(function (id) {
      var n = place(id, champ);
      return !!(parseInt(attente.substr((n >> 3) * 2, 2), 16) & (1 << (n & 7)));
    });
  }

  function resume(c) {
    var p = c.propose || c.valeur || {}, a = c.actuel || {}, lignes = [];
    if (c.verification) return ["Date à vérifier : " + p.date];
    if (c.personne) return [p.champ + " : " + p.remarque, p.source ? "Source : " + p.source : ""].filter(Boolean);
    if (p.date) lignes.push("Date : " + p.date + (a.date ? " (au lieu de « " + a.date + " »)" : ""));
    if (p.lieu) lignes.push("Lieu : " + p.lieu);
    if (p.evenement) lignes.push("Événement : " + p.evenement);
    (p.remplacer || []).forEach(function (r) { lignes.push("Ce n'est pas " + r.avant + ", c'est " + r.apres); });
    (p.retirer || []).forEach(function (n) { lignes.push("Ce n'est pas " + n); });
    (p.ajouter || []).forEach(function (x) { lignes.push((c.film ? "Dans le film : " : "Sur la photo : ") + x.nom + (x.position ? " (" + x.position + ")" : "")); });
    if (p.remarque) lignes.push("« " + p.remarque + " »");
    return lignes;
  }

  // Libellés des statuts pour la famille (les statuts techniques restent ceux de la base)
  var LIBELLES = { "proposée": "En attente", "à vérifier": "En cours de vérification", "confirmée": "Acceptée",
    "appliquée": "Acceptée", "rejetée": "Non retenue" };
  function libelleStatut(s) { return LIBELLES[s] || s || ""; }
  // Sous les fiches : les propositions non retenues ne restent visibles que pour leur auteur
  function visible(c) { return c.statut !== "rejetée" || !!c.mien; }
  var EN_COURS = ["proposée", "à vérifier"];

  function nomMemorise() {
    try { return (JSON.parse(localStorage.getItem(MEMOIRE) || "{}").nom || ""); } catch (e) { return ""; }
  }

  // ---------------------------------------------------------------- avis en un toucher

  // « Oui, c'est ça » ou « Je ne pense pas » : l'avis part aussitôt, sans « Envoyer ». Toucher l'autre bouton le change.
  // La même proposition peut être à l'écran deux fois (liste et fiche) : les deux suivent.
  var AVIS = [["confirme", "Oui, c'est ça"], ["doute", "Je ne pense pas"]];
  var mesAvis = {};   // proposition (ou date à vérifier) → avis donné pendant cette visite
  function cleAvis(c) { return c.verification ? "date|" + (c.photo.id || c.photo.numero) : c.id; }
  function avisDe(c) { return mesAvis[cleAvis(c)] || c.mon_avis || ""; }
  function avisPossible(c) { return EN_COURS.indexOf(c.statut || "proposée") >= 0 && !c.mien && !c.privee && !c.validee; }
  function boutonsAvis(c, auChangement) {
    var etatAvis = el("p", { classe: "avis-direct__etat", role: "status" });
    var boutons = AVIS.map(function (x) {
      return el("button", { type: "button", classe: "avis-direct__" + x[0], "aria-pressed": "false", onclick: function () { donner(x[0]); } },
        [el("span", { classe: "avis-direct__coche" }, [coche()]), el("span", { texte: x[1] })]);
    });
    var bloc = el("div", { classe: "avis-direct" }, [el("div", { classe: "avis-direct__choix", role: "group", "aria-label": "Votre avis" }, boutons), etatAvis]);
    var enCours = false;
    bloc.relire = function () {
      var avis = avisDe(c);
      boutons.forEach(function (b, i) { b.setAttribute("aria-pressed", String(AVIS[i][0] === avis)); });
      bloc.classList.toggle("avis-direct--donne", !!avis);
      if (!enCours) etatAvis.textContent = avis ? "Merci, c'est noté." : "";
    };
    function relireAvis() { Array.prototype.forEach.call(document.querySelectorAll(".avis-direct"), function (n) { n.relire(); }); }
    function donner(avis) {
      var avant = avisDe(c);
      if (enCours || avis === avant) return;
      auteurConnecte().then(function (a) {
        var nom = a.nom || nomMemorise() || (a.email ? "" : (window.prompt("Votre prénom et votre nom :") || "").trim());
        if (!nom && !a.email) return;
        enCours = true;
        mesAvis[cleAvis(c)] = avis;
        etatAvis.textContent = "";
        relireAvis();   // le bouton répond tout de suite ; il revient en arrière si l'envoi échoue
        (c.verification ? api("/verifier", { method: "POST", body: { photo: c.photo, date: c.propose.date, avis: avis, nom: nom } })
          : api("/" + c.id + "/avis", { method: "POST", body: { avis: avis, nom: nom } })).then(function () {
          cache = null;
          enCours = false;
          if (!a.verrouille && nom) try { localStorage.setItem(MEMOIRE, JSON.stringify({ nom: nom })); } catch (e) { /* rien */ }
          relireAvis();
          if (auChangement) auChangement(avis, avant);
        }, function (e) {
          enCours = false;
          if (avant) mesAvis[cleAvis(c)] = avant; else delete mesAvis[cleAvis(c)];
          relireAvis();
          etatAvis.textContent = e && e.refus ? e.message : "Pas enregistré. Réessayez dans un instant.";
        });
      });
    }
    bloc.relire();
    return bloc;
  }

  // Propositions sur lesquelles la personne connectée n'a pas encore donné son avis (album « À confirmer »)
  function aConfirmer(liste, p, film) {
    return window.CorrectionPhoto.enCours(liste, p, film).concat(film ? [] : dateAVerifier(liste, p) || [])
      .filter(function (c) { return avisPossible(c) && !c.mon_avis; });
  }
  // Date approximative d'une photo : « est-ce bien ça ? », sans que personne n'ait rien proposé. Le serveur ne garde
  // la question qu'au premier avis. Rien quand Samuel a déjà tranché.
  function dateAVerifier(liste, p) {
    var d = p.date || {};
    if (!d.approximative || !d.annee || !d.libelle) return null;
    var posee = liste.filter(function (c) {
      return c.verification === "date" && c.propose && c.propose.date === d.libelle && c.photo && (p.id ? c.photo.id === p.id : c.photo.numero === p.numero);
    })[0];
    if (posee) return avisPossible(posee) ? posee : null;
    return { verification: "date", statut: "proposée", photo: { numero: p.numero || "", id: p.id || "" }, propose: { date: d.libelle } };
  }
  // Une tuile par proposition, sous la photo ou le film
  function confirmations(propositions) {
    return propositions.map(function (c) {
      return el("div", { classe: "rapide rapide--avis" }, resume(c).map(function (l) { return el("p", { classe: "rapide__question", texte: l }); }).concat(boutonsAvis(c)));
    });
  }

  function carteProposition(c, apres) {
    var douteuse = c.certitude && c.certitude !== CERTITUDES[0].valeur;
    var date = c.cree_le ? new Date(c.cree_le).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";
    var compte = el("span", { classe: "proposition__avis petit" });
    function majCompte() {
      var n = c.avis || { confirme: 0, doute: 0 };
      compte.textContent = [n.confirme ? n.confirme + " confirmation" + (n.confirme > 1 ? "s" : "") : "",
        n.doute ? n.doute + " doute" + (n.doute > 1 ? "s" : "") : ""].filter(Boolean).join(" · ");
    }
    majCompte();
    var message = el("span", { classe: "petit", role: "status" });
    var statut = c.statut && c.statut !== "proposée" ? el("span", { classe: "etiquette", "data-statut": c.statut, texte: libelleStatut(c.statut) }) : null;
    // Les avis n'ont de sens que tant que la proposition n'est pas tranchée, et pas sur ses propres propositions
    var enCours = !c.statut || EN_COURS.indexOf(c.statut) >= 0;
    // … ni sur une proposition privée, que seuls son auteur et l'administrateur voient
    var avisPossibles = avisPossible(c);
    // Son auteur peut la retirer tant que Samuel ne l'a pas tranchée (le serveur le vérifie aussi)
    var retrait = null;
    if (enCours && c.mien) {
      retrait = el("span", { classe: "proposition__retrait" });
      var demander = el("button", { type: "button", classe: "lien-filtre", texte: "Retirer ma proposition" });
      var confirmer = el("button", { type: "button", classe: "lien-filtre lien-filtre--fort", texte: "Oui, la retirer" });
      var renoncer = el("button", { type: "button", classe: "lien-effacer", texte: "Annuler" });
      var question = el("span", { classe: "proposition__question", hidden: "" }, [el("span", { classe: "petit", texte: "Retirer cette proposition ? " }), confirmer, renoncer]);
      demander.addEventListener("click", function () { demander.hidden = true; question.hidden = false; confirmer.focus(); });
      renoncer.addEventListener("click", function () { question.hidden = true; demander.hidden = false; demander.focus(); });
      confirmer.addEventListener("click", function () {
        confirmer.disabled = true;
        message.textContent = "Retrait…";
        api("/" + c.id + "/retirer", { method: "POST", body: {} }).then(function () {
          cache = null;
          oublierEnvoi(c);
          message.textContent = "Proposition retirée.";
          if (apres) apres("retiree");
        }).catch(function (e) {
          confirmer.disabled = false;
          question.hidden = true; demander.hidden = false;
          message.textContent = e.message || "La proposition n'a pas pu être retirée.";
        });
      });
      retrait.appendChild(demander);
      retrait.appendChild(question);
    }
    return el("li", { classe: "proposition" + (douteuse ? " proposition--douteuse" : "") }, [
      el("p", { classe: "proposition__tete petit" }, [
        // Information validée, proposée à titre privé : ni l'auteur ni la date de la proposition ne sont donnés
        document.createTextNode(c.validee ? "Information validée par Samuel" : (c.mien ? "Vous" : "Un proche") + (date ? ", le " + date : "")),
        douteuse ? el("span", { classe: "proposition__doute", texte: " — pas certain" }) : null,
        c.privee ? el("span", { classe: "etiquette proposition__privee", texte: c.mien ? "Privé : vous et Samuel" : "Privé : son auteur et vous" }) : null,
        statut ? document.createTextNode(" ") : null, statut
      ]),
      el("ul", { classe: "proposition__lignes" }, resume(c).map(function (l) { return el("li", { texte: l }); })),
      el("div", { classe: "proposition__actions" }, [
        avisPossibles ? boutonsAvis(c, function (avis, avant) {
          c.avis = c.avis || { confirme: 0, doute: 0 };
          c.avis[avis]++;
          if (avant) c.avis[avant]--;
          majCompte();
        }) : null,
        retrait, compte, message
      ])
    ]);
  }

  // Propositions déjà faites pour cette photo (ou ce film), sous la fiche (seulement si la base répond).
  function afficherPropositions(p, dl, sorte) {
    var film = sorte === "film";
    var marque = (film ? "film:" : "") + (p.id || p.numero);
    dl.setAttribute("data-photo-propositions", marque);
    toutes().then(function (liste) {
      if (dl.getAttribute("data-photo-propositions") !== marque) return; // on a changé de photo entre-temps
      var anciennes = dl.querySelectorAll(".bloc-propositions");
      Array.prototype.forEach.call(anciennes, function (n) { n.remove(); });
      var siennes = liste.filter(function (c) {
        if (!visible(c) || c.verification) return false;
        if (film) return c.film && c.film.id === p.id;
        if (c.film || c.personne) return false;
        return (p.numero && c.photo.numero === p.numero) || (p.id && c.photo.id === p.id);
      });
      if (!siennes.length) return;
      var ul = el("ul", { classe: "propositions" }, siennes.map(function (c) {
        return carteProposition(c, function () { afficherPropositions(p, dl, sorte); });
      }));
      dl.appendChild(el("dt", { classe: "bloc-propositions", texte: "Propositions de la famille" }));
      dl.appendChild(el("dd", { classe: "bloc-propositions" }, [ul,
        el("a", { href: (SITE.racine || "") + "participer/corrections.html", classe: "petit", texte: "Voir toutes les propositions" })]));
    }).catch(function () { /* base absente : rien à montrer */ });
  }

  // Autres moyens d'envoyer : la messagerie de la personne (e-mail prérempli) ou le texte à copier.
  function autresMoyens(corps) {
    var champs = {};
    Object.keys(corps).forEach(function (k) { if (k.charAt(0) !== "_") champs[k] = corps[k]; });
    var texte = texteACopier(champs);
    var envoi = SITE.contributions || {};
    var courriel = "mailto:" + envoi.destinataire + "?subject=" + encodeURIComponent(corps._subject) + "&body=" + encodeURIComponent(texte);
    var aire = el("textarea", { rows: "6", readonly: "", "aria-label": "Texte de la correction à copier" });
    aire.value = texte;
    return el("details", { classe: "correction__copie" }, [
      el("summary", { classe: "petit", texte: "Envoyer autrement" }),
      el("div", { classe: "correction__boutons" }, [
        el("a", { classe: "bouton bouton--discret", href: courriel, texte: "Envoyer avec ma messagerie" }),
        el("button", { type: "button", classe: "bouton bouton--discret", texte: "Copier le texte", onclick: function () {
          aire.select();
          try { navigator.clipboard.writeText(aire.value); } catch (err) { document.execCommand("copy"); }
          this.textContent = "Copié";
        } })
      ]),
      aire
    ]);
  }

  function merci(envoye, dansLaBase, privee) {
    var corps = fenetre.querySelector(".correction__corps");
    corps.textContent = "";
    var m = mots();
    var retour = el("button", { type: "button", classe: "bouton", texte: m.retour, onclick: fermer });
    corps.appendChild(el("div", { classe: "correction__merci", role: "status" }, [
      el("p", { classe: "grand", texte: "Merci !" }),
      el("p", { texte: dansLaBase && privee
        ? "Votre proposition pour " + nomCible() + " est enregistrée. Elle est privée : seuls vous et Samuel la voyez. S'il la valide, " + m.maj + "."
        : dansLaBase ? "Votre proposition pour " + nomCible() + " est enregistrée. Elle apparaît " + m.sous + " : les autres membres de la famille peuvent la confirmer, et " + m.maj + "."
        : "Votre proposition pour " + nomCible() + " est partie : Samuel la reçoit par e-mail et " + m.maj.replace("Samuel ", "") + "." }),
      dansLaBase ? el("p", { classe: "petit" }, [el("a", { href: (SITE.racine || "") + "participer/corrections.html#miennes", texte: "Suivre mes propositions" })]) : null,
      retour
    ]));
    retour.focus();
  }

  // ---------------------------------------------------------------- une seule information

  // Envoie une seule information (un champ de RAPIDES) ; o : { sorte, certitude, nom, verrouille }
  function envoyerUne(p, champ, valeur, o) {
    var propose = { date: null, lieu: null, evenement: null, remplacer: [], retirer: [], ajouter: [], remarque: "" }, film = o.sorte === "film";
    if (champ === "personnes") {
      var connue = ((listes && listes.personnes) || []).some(function (x) { return x.cle === normaliser(valeur); });
      propose.ajouter.push({ nom: valeur, position: "", nouveau: !connue });
    } else propose[champ] = valeur;
    var corps = { propose: propose, certitude: o.certitude, auteur: { nom: o.nom },
      actuel: { date: p.date && p.date.libelle || "", lieu: texteLieu(p), evenement: p.evenement || "", personnes: p.personnes || [] } };
    if (o.sorte === "personne") {
      corps = { propose: { champ: RAPIDES[champ].fiche, remarque: (RAPIDES[champ].debut || "") + valeur }, certitude: o.certitude,
        auteur: { nom: o.nom }, personne: { id: p.id, nom: p.nom } };
    } else corps[film ? "film" : "photo"] = film ? { id: p.id, titre: p.titre || "" } : { numero: p.numero || "", id: p.id };
    return api("", { method: "POST", body: corps }).then(function () {
      if (!o.verrouille) try { localStorage.setItem(MEMOIRE, JSON.stringify({ nom: o.nom })); } catch (err) { /* rien */ }
      cache = null;
    });
  }

  // ---------------------------------------------------------------- saisie sous une photo ou un film

  // La tuile posée sous chaque photo d'un album « à préciser » : un champ, « Certain » ou « Pas certain »,
  // « Envoyer ». Rien ne s'ouvre ; une fois l'envoi enregistré, la tuile devient verte avec une coche.
  // o : { type, collection } ou { type, charger() → promesse de la collection }, auSucces() facultatif.
  var RAPIDES = {
    date: { etiquette: "Date", exemple: "Quand ? Ex. : été 1958", manque: "Écrivez une date, même approximative." },
    lieu: { etiquette: "Lieu", exemple: "Où ? Tapez un lieu", liste: "lieux", manque: "Écrivez un lieu." },
    personnes: { etiquette: "Personne", exemple: "Qui ? Tapez un nom", liste: "personnes", manque: "Écrivez un nom.", autre: "Ajouter une autre personne" },
    // Fiche de l'arbre : « fiche » est l'information corrigée, « debut » ce qui précède la réponse dans la proposition
    "naissance-date": { etiquette: "Date de naissance", bouton: "Né(e) le", exemple: "Ex. : 12 avril 1910", manque: "Écrivez une date, même approximative.", fiche: "Naissance", debut: "Date : " },
    "naissance-lieu": { etiquette: "Lieu de naissance", bouton: "Né(e) à", exemple: "Tapez un lieu", liste: "lieux", manque: "Écrivez un lieu.", fiche: "Naissance", debut: "Lieu : " },
    "deces-date": { etiquette: "Date de décès", bouton: "Mort(e) le", exemple: "Ex. : mars 1985", manque: "Écrivez une date, même approximative.", fiche: "Décès", debut: "Date : " },
    "deces-lieu": { etiquette: "Lieu de décès", bouton: "Mort(e) à", exemple: "Tapez un lieu", liste: "lieux", manque: "Écrivez un lieu.", fiche: "Décès", debut: "Lieu : " },
    parente: { etiquette: "Famille", exemple: "Ex. : sœur de Rose", manque: "Écrivez le lien de famille.", fiche: "Lien de parenté", long: true, autre: "Ajouter un autre lien" },
    autre: { etiquette: "Autre chose", exemple: "Son métier, un souvenir, un nom à corriger…", manque: "Écrivez votre précision.", fiche: "Autre précision", long: true, autre: "Ajouter autre chose" }
  };
  var envoyes = {};           // « photo:identifiant:date » → { textes, privee } : ce que la personne a déjà proposé
  var envoisLus = false;

  function cles(sorte, x, champ) {
    return [x.id, x.numero].filter(Boolean).map(function (id) { return sorte + ":" + id + ":" + champ; });
  }
  function noterEnvoi(sorte, x, champ, texte, privee) {
    cles(sorte, x, champ).forEach(function (k) {
      var deja = RAPIDES[champ].autre && envoyes[k] ? envoyes[k].textes : [];
      envoyes[k] = { textes: deja.indexOf(texte) < 0 ? deja.concat(texte) : deja, privee: privee };
    });
  }
  function champsDe(c) {
    var p = c.propose || {};
    if (c.personne) return Object.keys(RAPIDES).filter(function (k) {
      return RAPIDES[k].fiche === p.champ && String(p.remarque || "").indexOf(RAPIDES[k].debut || "") === 0;
    }).map(function (k) { return [k, p.remarque.slice((RAPIDES[k].debut || "").length)]; });
    return [["date", p.date], ["lieu", p.lieu]].concat((p.ajouter || []).map(function (x) { return ["personnes", x.nom]; }))
      .filter(function (x) { return x[1]; });
  }
  function sorteDe(c) { return c.personne ? "personne" : c.film ? "film" : "photo"; }
  function relireTuiles() {
    Array.prototype.forEach.call(document.querySelectorAll(".rapide, .rapide-choix"), function (n) { if (n.relire) n.relire(); });
  }
  // Ses propositions encore en attente : leurs tuiles sont vertes dès l'arrivée sur la page
  function lireEnvois() {
    if (envoisLus) return;
    envoisLus = true;
    toutes().then(function (liste) {
      liste.slice().reverse().forEach(function (c) {
        if (!c.mien || c.validee || EN_COURS.indexOf(c.statut || "proposée") < 0) return;
        champsDe(c).forEach(function (x) { noterEnvoi(sorteDe(c), c.personne || c.film || c.photo, x[0], x[1], !!c.privee); });
      });
      relireTuiles();
    }, function () { envoisLus = false; });
  }
  // Proposition retirée depuis la fiche : la tuile redevient à remplir
  function oublierEnvoi(c) {
    champsDe(c).forEach(function (x) {
      cles(sorteDe(c), c.personne || c.film || c.photo || {}, x[0]).forEach(function (k) { delete envoyes[k]; });
    });
    envoisLus = false;
    lireEnvois();
    relireTuiles();
  }

  function coche() {
    var espace = "http://www.w3.org/2000/svg", svg = document.createElementNS(espace, "svg"), trait = document.createElementNS(espace, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    trait.setAttribute("d", "M5 12.5l4.5 4.5L19 7.5");
    svg.appendChild(trait);
    return svg;
  }

  function rapide(p, champ, o) {
    var sorte = o.type || "photo", R = RAPIDES[champ];
    var bloc = el("div", { classe: "rapide", tabindex: "-1" });
    var entree = null, vert = false;
    if (o.collection && !listes) construireListes(o.collection);

    function envoi() { return cles(sorte, p, champ).map(function (k) { return envoyes[k]; }).filter(Boolean)[0]; }

    function montrerEnvoye(e, anime) {
      vert = true;
      entree = null;
      bloc.textContent = "";
      bloc.className = "rapide rapide--envoye" + (anime ? " rapide--anime" : "");
      bloc.appendChild(el("p", { classe: "rapide__envoye" }, [
        el("span", { classe: "rapide__coche" }, [coche()]),
        el("span", null, [el("strong", { texte: "Envoyé" }), el("span", { classe: "rapide__valeur", texte: e.textes.join(", ") })])
      ]));
      if (R.autre) bloc.appendChild(el("button", { type: "button", classe: "rapide__autre", texte: R.autre, onclick: function () {
        montrerSaisie();
        entree.focus({ preventScroll: true });
      } }));
    }

    function montrerSaisie() {
      vert = false;
      bloc.textContent = "";
      bloc.className = "rapide";
      var saisie = R.liste
        ? champSuggestions({ liste: function () { return listes ? listes[R.liste] : []; }, exemple: R.exemple, nombre: 4 })
        : el("div", null, [R.long ? el("textarea", { rows: "3", maxlength: "2900", placeholder: R.exemple })
          : el("input", { type: "text", autocomplete: "off", placeholder: R.exemple })]);
      var champSaisi = entree = saisie.querySelector("input, textarea");
      entree.setAttribute("aria-label", R.etiquette);
      entree.setAttribute("enterkeyhint", "send");
      if (o.charger && R.liste && !listes) entree.addEventListener("focus", function () {
        o.charger().then(function (collection) {
          if (!listes) construireListes(collection);
          if (document.activeElement === champSaisi && champSaisi.value) champSaisi.dispatchEvent(new Event("input"));
        });
      }, { once: true });
      var certitude = choixCertitude(true);
      var nom = el("input", { type: "text", "aria-label": "Votre prénom et votre nom", placeholder: "Votre prénom et votre nom", value: nomMemorise(), hidden: "" });
      var probleme = el("p", { classe: "correction__erreur", role: "alert", hidden: "" });
      var bouton = el("button", { type: "submit", classe: "bouton", texte: "Envoyer" });
      function dire(message, cible) {
        probleme.textContent = message;
        probleme.hidden = !message;
        if (cible) cible.focus();
      }
      // Toucher un bouton ne quitte pas le champ : sinon la liste de noms se replierait, et le bouton bougerait sous le doigt
      bloc.appendChild(el("form", { novalidate: "", onmousedown: function (e) { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }, onsubmit: function (e) {
        e.preventDefault();
        if (bouton.disabled) return;
        var valeur = champSaisi.value.trim();
        if (!valeur) return dire(R.manque, champSaisi);
        dire("");
        bouton.disabled = true;
        bouton.textContent = "Envoi…";
        auteurConnecte().then(function (a) {
          var signature = a.verrouille ? a.nom : nom.value.trim() || a.nom;
          if (!signature) {
            nom.hidden = false;
            bouton.disabled = false;
            bouton.textContent = "Envoyer";
            return dire("Indiquez votre prénom et votre nom.", nom);
          }
          var privee = certitude.privee;
          return envoyerUne(p, champ, valeur, { sorte: sorte, certitude: certitude.value, nom: signature, verrouille: a.verrouille }).then(function () {
            var tenait = bloc.contains(document.activeElement);
            noterEnvoi(sorte, p, champ, valeur, privee);
            relireTuiles();
            montrerEnvoye(envoi(), true);
            if (tenait || document.activeElement === document.body) bloc.focus({ preventScroll: true });
            annoncer("Envoyé : " + valeur + (privee ? ". Seuls vous et Samuel le voyez." : ". La famille peut donner son avis."));
            if (o.auSucces) o.auSucces();
          }, function (e) {
            // Rien n'est annoncé comme fait : le texte reste là
            bouton.disabled = false;
            bouton.textContent = "Réessayer";
            dire(e && e.refus ? e.message : "Pas envoyé. Réessayez dans un instant.");
          });
        });
      } }, [saisie, certitude, nom, probleme, bouton]));
    }

    // Même information affichée ailleurs (liste et fiche) : les deux tuiles restent d'accord
    bloc.relire = function () {
      var e = envoi();
      if (e && !vert && !(entree && (entree.value || document.activeElement === entree))) montrerEnvoye(e);
      else if (e && vert) bloc.querySelector(".rapide__valeur").textContent = e.textes.join(", ");
      else if (!e && vert) montrerSaisie();
    };
    if (envoi()) montrerEnvoye(envoi()); else montrerSaisie();
    lireEnvois();
    return bloc;
  }

  // Plusieurs informations possibles, une seule tuile : on touche celle que l'on connaît (« Date », « Lieu »…), le champ
  // suit au même endroit. Une seule information : la tuile seule. o : comme « rapide », et choisi (information montrée d'abord).
  function completer(p, champs, o) {
    if (!champs.length) return null;
    if (champs.length === 1) return rapide(p, champs[0], o);
    var sorte = o.type || "photo", tuilesFaites = {}, courant = null;
    function fait(champ) { return cles(sorte, p, champ).some(function (k) { return envoyes[k]; }); }
    var boutons = champs.map(function (champ) {
      return el("button", { type: "button", "data-champ": champ, "aria-pressed": "false", onclick: function () { montrer(champ); } },
        [el("span", { classe: "rapide-choix__coche" }, [coche()]), el("span", { texte: RAPIDES[champ].bouton || RAPIDES[champ].etiquette })]);
    });
    var bloc = el("div", { classe: "rapide-choix" }, [el("div", { classe: "rapide-choix__boutons", role: "group", "aria-label": "Que savez-vous ?" }, boutons)]);
    function montrer(champ) {
      if (courant) tuilesFaites[courant].remove();
      courant = champ;
      if (!tuilesFaites[champ]) tuilesFaites[champ] = rapide(p, champ, o);   // un texte commencé reste quand on change de bouton
      bloc.appendChild(tuilesFaites[champ]);
      tuilesFaites[champ].relire();
      bloc.relire();
    }
    bloc.relire = function () {
      boutons.forEach(function (b, i) {
        b.setAttribute("aria-pressed", String(champs[i] === courant));
        b.classList.toggle("rapide-choix__fait", fait(champs[i]));
      });
    };
    montrer(o.choisi && champs.indexOf(o.choisi) >= 0 ? o.choisi : champs.filter(function (c) { return !fait(c); })[0] || champs[0]);
    return bloc;
  }

  // Annonce pour les lecteurs d'écran
  var annonce = null;
  function annoncer(texte) {
    if (!annonce) {
      annonce = el("p", { classe: "visuellement-cache", role: "status" });
      document.body.appendChild(annonce);
    }
    annonce.textContent = "";
    setTimeout(function () { annonce.textContent = texte; }, 60);
  }

  function fermer() { if (fenetre && fenetre.open) fenetre.close(); }
  var etape = null;   // Retour referme cette fenêtre, puis seulement la photo ou le film dessous

  window.CorrectionPhoto = {
    choixCertitude: choixCertitude,
    enAttente: enAttente,
    toutes: toutes,
    rapide: rapide,
    completer: completer,
    dateAVerifier: dateAVerifier,
    aConfirmer: aConfirmer,
    confirmations: confirmations,
    // Propositions en cours pour une photo ou un film, dans la liste de « toutes » (déjà filtrée par le serveur)
    enCours: function (liste, p, film) {
      return liste.filter(function (c) {
        if (c.validee || c.personne || c.verification || EN_COURS.indexOf(c.statut || "proposée") < 0) return false;
        if (film) return c.film && c.film.id === p.id;
        return !c.film && c.photo && ((p.numero && c.photo.numero === p.numero) || (p.id && c.photo.id === p.id));
      });
    },
    champSuggestions: function (options, collection) { if (!listes) construireListes(collection || []); options.liste = function () { return listes[options.de]; }; return champSuggestions(options); },
    // phototheque.js indique comment remettre à jour la fiche après un envoi
    surEnvoi: function (fn) { rafraichir = fn; },
    propositions: afficherPropositions,
    carteProposition: carteProposition,
    resume: resume,
    libelleStatut: libelleStatut,
    visible: visible,
    nomMemorise: nomMemorise,
    // { email, nom, verrouille } de la personne connectée (verrouille : nom de sa fiche de membre)
    auteur: auteurConnecte,
    api: api,
    ouvrir: function (p, collection, options) {
      photo = p;
      type = options && options.type === "film" ? "film" : "photo";
      if (!listes) construireListes(collection || []);
      if (!fenetre) {
        fenetre = el("dialog", { classe: "correction", "aria-labelledby": "corr-titre" });
        fenetre.addEventListener("click", function (e) { if (e.target === fenetre) fermer(); });
        document.body.appendChild(fenetre);
        if (window.SITE && window.SITE.fenetre) {
          etape = window.SITE.fenetre("correction", { ouverte: function () { return fenetre.open; }, fermer: fermer });
          fenetre.addEventListener("close", etape.fermee);
        }
      }
      construire();
      if (etape) etape.ouvrir();
      fenetre.showModal();
      var premier = fenetre.querySelector(".correction__formulaire button");
      if (premier) premier.focus();
    }
  };
})();
