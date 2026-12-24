/* Les archives : documents classés par type et par collection (par exemple « L'Écho d'Oran »), avec recherche.
   Une collection regroupe des documents d'une même série, rangés par date, avec synthèse, lien vers
   l'original en ligne, fichier téléchargé et transcription. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var archives = window.ARCHIVES || { documents: [], types: {} };
  var documents = archives.documents || [];
  var types = archives.types || {};
  var collections = archives.collections || {};
  var typeChoisi = "";
  var collectionChoisie = "";
  try { collectionChoisie = new URLSearchParams(location.search).get("collection") || ""; } catch (e) { /* adresse sans paramètre */ }
  if (!collections[collectionChoisie]) collectionChoisie = "";

  S.avis(archives, "Ces documents sont des exemples fictifs : ils montrent comment la page sera organisée. Les archives de la famille seront réservées à la famille.");

  // Pictogrammes dessinés (pas de données dedans)
  var PICTOS = {
    acte: '<rect x="14" y="8" width="36" height="48" rx="2"/><path d="M21 20h22M21 27h22M21 34h22M21 41h14"/><circle cx="41" cy="46" r="4"/>',
    lettre: '<rect x="8" y="16" width="48" height="32" rx="2"/><path d="M8 18l24 18 24-18"/>',
    papier: '<rect x="16" y="8" width="32" height="48" rx="3"/><path d="M16 16h32M24 28h16M24 34h16"/>',
    article: '<rect x="8" y="10" width="48" height="44" rx="2"/><path d="M14 18h36M14 26h16M14 32h16M14 38h16M14 44h16M36 26h14v18H36z"/>',
    carte: '<path d="M8 16l14-6 20 6 14-6v38l-14 6-20-6-14 6z"/><path d="M22 10v38M42 16v38"/>'
  };
  function picto(type) {
    var svg = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PICTOS[type] || PICTOS.papier) + "</svg>";
    var d = el("div", { classe: "document__visuel" });
    d.innerHTML = svg;
    return d;
  }

  documents.forEach(function (d) {
    d._texte = S.normaliser([d.titre, d.date && d.date.libelle, d.lieu, (d.personnes || []).join(" "), d.source, d.description,
      types[d.type], d.chapitre && d.chapitre.titre, d.synthese, d.rubrique, d.transcription,
      collections[d.collection] && collections[d.collection].titre].join(" "));
  });

  function carte(d) {
    var visuel = d.apercu ? el("div", { classe: "document__visuel" }, [el("img", { src: S.racine + d.apercu, alt: "", loading: "lazy" })]) : picto(d.type);
    // Toucher le visuel ouvre l'original, que le navigateur sait agrandir (image ou PDF)
    if (d.fichier) visuel = el("a", { classe: "document__ouvrir", href: S.racine + d.fichier, "aria-label": "Ouvrir le document : " + d.titre }, [visuel]);
    var details = [
      d.description ? el("p", { texte: d.description }) : null,
      (d.personnes || []).length ? el("p", { classe: "noms-cliquables" }, ["Personnes : "].concat(d.personnes.flatMap(function (n, i) { return i ? [", ", S.personne(n)] : [S.personne(n)]; }))) : null,
      d.source ? el("p", { texte: "Source : " + d.source }) : null,
      d.chapitre ? el("p", null, ["Dans le livre : ", el("a", { href: S.racine + "livre/index.html#chapitre-" + d.chapitre.numero, texte: "Chapitre " + d.chapitre.numero + ". " + d.chapitre.titre })]) : null,
      d.droits ? el("p", { classe: "discret", texte: "Diffusion : " + d.droits }) : null,
      d.fichier && !d.collection ? el("p", null, [el("a", { href: S.racine + d.fichier, texte: "Ouvrir le document" })]) : null
    ];
    // Documents d'une collection : synthèse, liens et transcription visibles sans ouvrir les détails.
    var liens = [];
    if (d.lien && d.lien.url) liens.push(el("a", { href: d.lien.url, target: "_blank", rel: "noopener", classe: "bouton bouton--discret", texte: d.lien.libelle || "Voir en ligne" }));
    if (d.fichier && d.collection) liens.push(el("a", { href: S.racine + d.fichier, classe: "bouton bouton--discret", texte: d.fichier_libelle || "Ouvrir le numéro téléchargé" }));
    var enCollection = d.collection ? [
      d.synthese ? el("p", { classe: "synthese-document", texte: d.synthese }) : null,
      liens.length ? el("p", { classe: "liens-document" }, liens) : null,
      d.transcription ? el("details", { classe: "transcription-document" }, [
        el("summary", { texte: "Lire la transcription" }),
        el("blockquote", { classe: "transcription", texte: d.transcription }),
        d.note_transcription ? el("p", { classe: "discret", texte: d.note_transcription }) : null
      ]) : null
    ] : [];
    return el("li", null, [el("article", { classe: "document", id: d.id }, [
      visuel,
      el("div", { classe: "document__texte" }, [
        el("div", { classe: "tete-info" }, [el("span", { classe: "etiquette", texte: (collections[d.collection] && collections[d.collection].titre) || types[d.type] || "Document" }),
          window.FAVORIS ? window.FAVORIS.bouton("archive", d.id, d.titre) : null]),
        el("h3", { texte: d.titre }),
        el("p", { classe: "meta", texte: [d.date && d.date.libelle, d.lieu, d.rubrique, d.page ? "page " + d.page : ""].filter(Boolean).join(", ") })
      ].concat(enCollection, [el("details", null, [el("summary", { texte: "Détails" })].concat(details))]))
    ])]);
  }

  function rendreTypes(compte) {
    var zone = document.getElementById("choix-type");
    zone.textContent = "";
    [["", "Tous"]].concat(Object.keys(types).map(function (k) { return [k, types[k]]; })).forEach(function (t) {
      var n = t[0] ? (compte[t[0]] || 0) : documents.length;
      if (t[0] && !n) return;
      var b = el("button", { type: "button", "aria-pressed": String(typeChoisi === t[0]), texte: t[1] + " (" + n + ")" });
      b.addEventListener("click", function () { typeChoisi = t[0]; rendre(); });
      zone.appendChild(b);
    });
  }

  function rendreCollections() {
    var zone = document.getElementById("choix-collection");
    var cles = Object.keys(collections).filter(function (k) { return documents.some(function (d) { return d.collection === k; }); });
    zone.hidden = !cles.length;
    zone.textContent = "";
    if (!cles.length) return;
    [["", "Toutes les archives"]].concat(cles.map(function (k) { return [k, collections[k].titre]; })).forEach(function (c) {
      var n = c[0] ? documents.filter(function (d) { return d.collection === c[0]; }).length : documents.length;
      var b = el("button", { type: "button", "aria-pressed": String(collectionChoisie === c[0]), texte: c[1] + " (" + n + ")" });
      b.addEventListener("click", function () {
        collectionChoisie = c[0]; typeChoisi = "";
        try { history.replaceState(history.state, "", c[0] ? "?collection=" + encodeURIComponent(c[0]) : location.pathname); } catch (e) { /* sans historique */ }
        rendre();
      });
      zone.appendChild(b);
    });
    var tete = document.getElementById("tete-collection");
    var c = collections[collectionChoisie];
    tete.hidden = !c;
    tete.textContent = "";
    if (c) {
      tete.appendChild(el("h2", { texte: c.titre }));
      if (c.description) tete.appendChild(el("p", { texte: c.description }));
      if (c.source) tete.appendChild(el("p", { classe: "discret", texte: c.source }));
    }
  }

  function cleDate(d) {
    var x = d.date || {};
    return x.iso || (x.annee ? String(x.annee) : "9999");
  }

  function rendre() {
    rendreCollections();
    var mots = S.normaliser(document.getElementById("q-archives").value).split(/\s+/).filter(Boolean);
    var parMots = documents.filter(function (d) {
      return (!collectionChoisie || d.collection === collectionChoisie) && mots.every(function (m) { return d._texte.indexOf(m) !== -1; });
    });
    var compte = {};
    parMots.forEach(function (d) { compte[d.type] = (compte[d.type] || 0) + 1; });
    var choisis = parMots.filter(function (d) { return !typeChoisi || d.type === typeChoisi; })
      .sort(function (a, b) { return cleDate(a) < cleDate(b) ? -1 : cleDate(a) > cleDate(b) ? 1 : 0; });
    rendreTypes(compte);
    var grille = document.getElementById("documents");
    grille.textContent = "";
    choisis.forEach(function (d) { grille.appendChild(carte(d)); });
    document.getElementById("compte-archives").textContent = choisis.length
      ? S.pluriel(choisis.length, "document", "documents")
      : "Aucun document ne correspond.";
  }

  var minuterie;
  document.getElementById("q-archives").addEventListener("input", function () {
    clearTimeout(minuterie);
    minuterie = setTimeout(rendre, 150);
  });
  var garde = S.repere();   // filtres, recherche et position retrouvés
  if (garde && garde.page) { typeChoisi = garde.page.type; document.getElementById("q-archives").value = garde.page.q; }
  rendre();
  S.suivrePage({ cartes: ".document", lire: function () { return { type: typeChoisi, q: document.getElementById("q-archives").value }; } });
  var cible = garde ? null : S.ancre();   // la position laissée l'emporte sur le document du lien d'arrivée
  if (cible && cible.classList.contains("document")) {
    cible.querySelector("details").open = true;
    cible.scrollIntoView();
  }
})();
