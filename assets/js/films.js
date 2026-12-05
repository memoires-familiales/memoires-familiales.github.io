/* Les films de famille : un écran par film, sa fiche (comme celle d'une photo) et ses séquences.
   La fiche donne la date, le lieu, l'événement et les personnes ; chacun peut proposer une
   correction (assets/js/correction-photo.js, partagé avec la photothèque). */
(function () {
  // Corrections acceptées par la modération appliquées aux données avant tout (corrections-validees.js)
  var V = window.CorrectionsValidees;
  (V ? V.pret(window.FILMS, "film") : Promise.resolve()).then(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var I = window.IDENTITES;
  var films = window.FILMS || { films: [] };
  var C = window.CorrectionPhoto;

  S.avis(films, "Ces films sont des exemples fictifs, sans image : ils montrent comment la page sera organisée. Les films de la famille seront réservés à la famille.");

  function secondes(t) {
    return String(t || "0").split(":").reduce(function (acc, x) { return acc * 60 + (parseInt(x, 10) || 0); }, 0);
  }

  function nomsAffiches(f) {
    return I ? I.noms(f.personnes) : (f.personnes || []).filter(Boolean);
  }

  // Une ligne de la fiche ; une information absente reste visible, « à compléter »
  function ligne(dl, titre, contenu, absent) {
    var vide = contenu == null || contenu === "" || (Array.isArray(contenu) && !contenu.length);
    if (vide && !absent) return;
    dl.appendChild(el("dt", { texte: titre }));
    dl.appendChild(vide ? el("dd", { classe: "a-completer", texte: absent })
      : typeof contenu === "string" ? el("dd", { texte: contenu }) : el("dd", null, [].concat(contenu)));
  }

  // Les photos servent aux suggestions de noms, de lieux et d'événements de la fenêtre de correction.
  // Elles ne sont chargées qu'à la première demande (le fichier est lourd).
  var photosPretes = null;
  function chargerPhotos() {
    if (photosPretes) return photosPretes;
    var sources = S.espaceFamille ? ["prive/photos.js"] : ["data/demo/photos.js", "prive/photos.js"];
    photosPretes = sources.reduce(function (suite, chemin) {
      return suite.then(function () {
        return new Promise(function (fini) {
          var script = document.createElement("script");
          script.src = S.racine + chemin;
          script.onload = script.onerror = function () { fini(); };
          document.body.appendChild(script);
        });
      });
    }, Promise.resolve()).then(function () {
      var photos = window.PHOTOTHEQUE && S.memeNature(window.PHOTOTHEQUE, films) ? window.PHOTOTHEQUE.photos || [] : [];
      return photos.concat(films.films || []);
    });
    return photosPretes;
  }

  function boutonCorriger(f) {
    var b = el("button", { type: "button", classe: "bouton bouton--discret bouton-corriger", texte: "Proposer une correction" });
    b.addEventListener("click", function () {
      b.disabled = true;
      chargerPhotos().then(function (collection) {
        b.disabled = false;
        C.ouvrir(f, collection, { type: "film" });
      });
    });
    return b;
  }

  var zone = document.getElementById("films");
  (films.films || []).forEach(function (f) {
    var video = f.fichier ? el("video", { controls: "", preload: "metadata", playsinline: "", src: S.racine + f.fichier, poster: f.affiche ? S.racine + f.affiche : null }) : null;
    var ecran = el("div", { classe: "ecran" }, video ? [video] : [
      el("span", { classe: "ecran__lecture", "aria-hidden": "true" }),
      el("span", { classe: "ecran__statut", texte: f.statut === "à numériser" ? "Bobine à numériser" : "Film à venir" })
    ]);

    var sequences = el("ol", { classe: "sequences", "aria-label": "Séquences du film" });
    (f.sequences || []).forEach(function (s) {
      var titre = video ? el("button", { type: "button", classe: "lien-effacer", texte: s.titre }) : el("span", { texte: s.titre });
      if (video) titre.addEventListener("click", function () { video.currentTime = secondes(s.debut); video.play(); });
      sequences.appendChild(el("li", null, [el("time", { texte: s.debut }), titre]));
    });

    // La fiche, comme pour une photo
    var dl = el("dl", { classe: "film__fiche" });
    ligne(dl, "Date", f.date && f.date.libelle, "Non renseignée");
    ligne(dl, "Lieu", f.lieu, "Non renseigné");
    ligne(dl, "Événement", f.evenement, "Non renseigné");
    var noms = nomsAffiches(f);
    var blocPersonnes = [];
    if (noms.length) blocPersonnes.push(el("div", { classe: "personnes" }, noms.map(function (n) {
      return el("a", { classe: "lien-filtre", href: S.lienPhotos({ p: n }), title: "Voir les photos de " + S.nomComplet(n), texte: S.nomComplet(n) });
    })));
    if (f.inconnus) blocPersonnes.push(el("span", { classe: "inconnus", texte: (noms.length ? "et " : "") + S.pluriel(f.inconnus, "personne à identifier", "personnes à identifier") }));
    ligne(dl, "Dans le film", blocPersonnes, "Personnes à identifier");
    if (f.chapitre) ligne(dl, "Dans le livre", el("a", { href: S.racine + "livre/index.html#chapitre-" + f.chapitre.numero, texte: "Chapitre " + f.chapitre.numero + ". " + f.chapitre.titre }));
    ligne(dl, "Support et durée", [f.support, f.duree].filter(Boolean).join(", "));

    var corrections = null;
    if (C && films.mode !== "demo") {
      corrections = el("dl", { classe: "film__fiche film__corrections" });
      ligne(corrections, "Vous reconnaissez quelqu'un ? Une date est fausse ?", boutonCorriger(f));
      if (C.propositions) C.propositions(f, corrections, "film");
    }

    zone.appendChild(el("article", { classe: "film", id: f.id }, [
      ecran,
      el("div", null, [
        el("h2", { texte: f.titre }),
        f.description ? el("p", { texte: f.description }) : null,
        dl,
        (f.sequences || []).length ? el("h3", { classe: "film__intertitre", texte: "Séquences" }) : null,
        (f.sequences || []).length ? sequences : null,
        corrections
      ])
    ]));
  });

  // après une correction enregistrée, la proposition apparaît aussitôt sous le film
  if (C && C.surEnvoi) C.surEnvoi(function (f) {
    var article = f && document.getElementById(f.id);
    var dl = article && article.querySelector(".film__corrections");
    if (dl && C.propositions) C.propositions(f, dl, "film");
  });

  if (!zone.children.length) zone.appendChild(el("p", { classe: "vide-rubrique", texte: "Aucun film n'est encore numérisé." }));
  var cible = S.ancre();
  if (cible && cible.parentElement === zone) cible.scrollIntoView();
  });
})();
