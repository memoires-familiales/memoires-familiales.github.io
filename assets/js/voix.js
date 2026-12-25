/* La voix de Mamili : les enregistrements en liste, comme des morceaux de musique (Samuel, 25/12/2026). Une tuile par
   enregistrement, dans l'ordre du livre, sous le titre de chaque partie. Le lecteur est celui du bas (S.ecoute).
   Les transcriptions sont réservées à l'administrateur (prive/voix-transcriptions.js, que le serveur ne
   remet qu'à lui). La recherche des membres en profite sans les recevoir : /api/voix/recherche ne
   renvoie que les identifiants des extraits où un mot est prononcé.
   Données : window.VOIX (exemple fictif, puis prive/voix.js produit par outils/catalogue_voix.py).
   Le numéro de chapitre est la clé (0 = prologue, vide = témoignage hors livre). */
(function () {
  "use strict";
  var S = window.SITE, el = S.el, E = window.ENREGISTREMENTS;
  var voix = window.VOIX || { extraits: [] };
  var extraits = voix.extraits || [];
  var livre = window.LIVRE && S.memeNature(window.LIVRE, voix) ? window.LIVRE : null;

  S.avis(voix, "Ces extraits sont des exemples fictifs, sans son : ils montrent comment la page sera organisée. Les enregistrements de Mamili sont réservés à la famille.");

  var TYPES = {
    "livre": { titre: "Scènes du livre", etiquette: null },
    "complément": { titre: "Compléments", etiquette: "Complément au livre" },
    "version à vérifier": { titre: "Versions à vérifier", etiquette: "Version à vérifier" },
    "hors livre": { titre: "Hors livre", etiquette: "Hors livre" }
  };

  // Pages du livre imprimé, par numéro de chapitre
  var parties = E.parties, numero = E.numero;
  function typeDe(v) { return v.type || (numero(v) == null ? "hors livre" : "livre"); }

  extraits.forEach(function (v) {
    var e = v.enregistrement || {};
    v._type = typeDe(v);
    v._texte = S.normaliser([v.titre, v.resume, (v.personnes || []).join(" "), (v.lieux || []).join(" "),
      (v.divergences || []).join(" "), v.chapitre && v.chapitre.titre, e.par, e.titre, e.code].join(" "));
  });

  // Choix par boutons, construits à partir des données : la partie du livre, puis la nature de l'extrait
  // (filtres, recherche et position se retrouvent au retour sur la page)
  var garde = S.repere(), choix = garde && garde.page ? garde.page.choix : { partie: "", type: "" };
  function partieDe(v) { var n = numero(v); return n == null ? "hors" : parties[n] ? String(parties[n].numero) : n ? "autre" : "avant"; }
  function boutons(id, cle, tous, valeurs) {
    var zone = document.getElementById(id);
    valeurs = valeurs.filter(function (o) { return o.n; });
    zone.hidden = valeurs.length < 2;
    [{ valeur: "", titre: tous, n: extraits.length }].concat(valeurs).forEach(function (o) {
      var b = el("button", { type: "button", "aria-pressed": String(o.valeur === choix[cle]), "data-valeur": o.valeur }, [o.titre, el("small", { texte: " " + o.n })]);
      b.addEventListener("click", function () {
        choix[cle] = o.valeur;
        Array.prototype.forEach.call(zone.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        rendre();
      });
      zone.appendChild(b);
    });
  }
  function combien(cle, valeur) { return extraits.filter(function (v) { return (cle === "type" ? v._type : partieDe(v)) === valeur; }).length; }
  boutons("choix-partie", "partie", "Tout le livre", [{ valeur: "avant", titre: "Prologue", n: combien("partie", "avant") }]
    .concat((livre && livre.parties || []).map(function (p) { return { valeur: String(p.numero), titre: p.titre, n: combien("partie", String(p.numero)) }; }))
    .concat([{ valeur: "hors", titre: "Hors livre", n: combien("partie", "hors") }]));
  boutons("choix-type", "type", "Tous les extraits", Object.keys(TYPES).map(function (t) { return { valeur: t, titre: TYPES[t].titre, n: combien("type", t) }; }));

  function liste(etiquette, valeurs) {
    return valeurs && valeurs.length ? el("p", { classe: "meta" }, [el("strong", { texte: etiquette }), valeurs.join(", ")]) : null;
  }

  // « D'où vient cet extrait » : réservé à l'administrateur. La provenance (prive/voix-provenance.js)
  // n'est remise par le serveur qu'à lui ; l'exemple fictif du site public la garde dans ses données.
  function origine(v) {
    var p = voix.mode === "demo" ? v : (window.VOIX_PROVENANCE || {})[v.id];
    if (!p) return null;
    var e = Object.assign({}, v.enregistrement, voix.mode === "demo" ? null : p.enregistrement);
    v = Object.assign({}, v, voix.mode === "demo" ? null : p);
    var lignes = [];
    if (e.code || e.titre) lignes.push(["Enregistrement", [e.code, e.titre && e.titre !== e.code ? "« " + e.titre + " »" : ""].filter(Boolean).join(" ") + (e.par ? ", par " + e.par : "") + (e.date ? ", le " + e.date : "")]);
    if (e.fichier) lignes.push(["Fichier original", e.fichier]);
    if (v.coupes && v.coupes.length) lignes.push(["Passage retenu", v.coupes.join(", puis ")]);
    else if (v.debut) lignes.push(["Passage retenu", v.debut + (v.fin ? " – " + v.fin : "")]);
    if (v.fichier) lignes.push(["Extrait", v.fichier]);
    if (e.transcription) lignes.push(["Transcription d'origine", e.transcription]);
    if (v.note_montage) lignes.push(["Montage", v.note_montage]);
    if (e.note) lignes.push(["À savoir", e.note]);
    if (!lignes.length) return null;
    var dl = el("dl", { classe: "origine" });
    lignes.forEach(function (l) { dl.appendChild(el("dt", { texte: l[0] })); dl.appendChild(el("dd", { texte: l[1] })); });
    var liens = [];
    if (e.drive_id) liens.push(el("a", { href: "https://drive.google.com/file/d/" + e.drive_id + "/view", texte: "Original sur le Drive" }));
    if (v.drive_id) liens.push(el("a", { href: "https://drive.google.com/file/d/" + v.drive_id + "/view", texte: "Extrait sur le Drive" }));
    return el("details", { classe: "details-origine" }, [
      el("summary", { texte: "D'où vient cet extrait" }), dl,
      liens.length ? el("p", { classe: "meta" }, liens.reduce(function (a, l, i) { return i ? a.concat([" · ", l]) : [l]; }, [])) : null
    ]);
  }

  // La transcription et les notes de travail : à l'administrateur seulement (S.chargerReserve, plus bas)
  function reserve(v) {
    var t = (window.VOIX_TRANSCRIPTIONS || {})[v.id];
    if (!t) return null;
    return el("details", { classe: "extrait__reserve" }, [
      el("summary", { texte: "Transcription (administrateur)" }),
      t.transcription ? el("blockquote", { classe: "transcription", texte: t.transcription }) : null
    ].concat([t.note_transcription, t.notes].concat(t.divergences || []).filter(Boolean).map(function (n) { return el("p", { classe: "meta note-transcription", texte: n }); })));
  }

  // Tout ce qui n'est pas l'écoute : derrière les trois points de la tuile
  function details(v) {
    var e = v.enregistrement || {}, n = numero(v), c = n ? E.chapitres[n] : null;
    var meta = [v.duree, e.date ? "enregistré le " + e.date + (e.par ? " par " + e.par : "") : e.par ? "enregistré par " + e.par : ""].filter(Boolean).join(" · ");
    var etiquette = TYPES[v._type] && TYPES[v._type].etiquette;
    return [
      el("div", { classe: "tete-info" }, [el("h3", { texte: v.titre }), window.FAVORIS ? window.FAVORIS.bouton("voix", v.id, v.titre) : null]),
      el("p", { classe: "meta" }, [etiquette ? el("span", { classe: "etiquette etiquette--" + v._type.replace(/\s+/g, "-").replace("à", "a"), texte: etiquette }) : null, meta]),
      v.audio ? null : el("p", { classe: "meta", texte: voix.mode === "prive" ? "Fichier audio en cours de transfert" : "Extrait audio à venir" }),
      v.resume ? el("p", { classe: "resume-extrait", texte: v.resume }) : null,
      (v.divergences || []).length ? el("div", { classe: "divergence" }, [el("strong", { texte: "Écart avec le livre" })].concat(
        v.divergences.map(function (d) { return el("p", { texte: d }); }))) : null,
      (v.personnes || []).length ? el("p", { classe: "meta noms-cliquables" }, [el("strong", { texte: "Personnes évoquées : " })].concat(
        v.personnes.flatMap(function (n, i) { return i ? [", ", S.personne(n)] : [S.personne(n)]; }))) : null,
      liste("Lieux : ", v.lieux),
      // « Voir dans le livre » ouvre le chapitre lui-même, comme « Lire la suite » dans le fil (Samuel, 8/12/2026)
      n != null ? el("p", { classe: "liens-croises" }, [
        el("a", { href: S.racine + "livre/lire.html#chapitre-" + n, texte: "Voir dans le livre" }), n ? " Chapitre " + n + (c && c.page ? ", p. " + c.page : "") : null]) : null,
      reserve(v),
      origine(v)
    ];
  }

  var ouverts = {};   // tuiles dépliées, gardées quand la liste se refait
  function tuile(v, liste, ancre) {
    var m = E.morceau(v), id = "details-" + v.id;
    var ecouter = el("button", { type: "button", classe: "tuile__action", "data-ecoute": v.id, "data-nom": m.titre + (m.precision ? ", " + m.precision : ""), disabled: v.audio ? null : "" }, [
      E.pochette(m),
      el("span", { classe: "tuile__textes" }, [
        el("span", { classe: "tuile__titre" }, [el("span", { classe: "tuile__onde", "aria-hidden": "true" }, [el("i"), el("i"), el("i")]), m.titre]),
        el("span", { classe: "tuile__detail" }, [el("b", { texte: m.detail }), m.precision ? " · " + m.precision : null])
      ]),
      v.audio ? el("span", { classe: "tuile__duree", texte: v.duree }) : null
    ]);
    ecouter.addEventListener("click", function () { E.ecouter(v, liste); });
    S.ecoute.marquer(ecouter);
    var zone = el("div", { classe: "tuile__plus-zone", id: id, hidden: "" });
    var plus = el("button", { type: "button", classe: "tuile__plus", "aria-controls": id, "aria-label": "En savoir plus : " + v.titre }, [S.icone("plus")]);
    function deplier(oui) {
      if (oui && !zone.firstChild) details(v).forEach(function (n) { if (n) zone.appendChild(n); });
      zone.hidden = !oui;
      plus.setAttribute("aria-expanded", String(oui));
      ouverts[v.id] = oui;
    }
    plus.addEventListener("click", function () { deplier(zone.hidden); });
    deplier(!!ouverts[v.id]);
    return el("li", { classe: "tuile", id: v.id }, [ancre ? el("span", { classe: "tuile__ancre", id: ancre }) : null, ecouter, plus, zone]);
  }

  function entetePartie(cle) {
    if (cle === "hors") return el("h2", null, [el("small", { texte: "Ce que le livre ne raconte pas" }), "Témoignages hors livre"]);
    if (cle === "avant") return el("h2", null, [el("small", { texte: "Avant le premier chapitre" }), "Prologue"]);
    if (cle === "autre") return el("h2", { texte: "Autres chapitres" });   // chapitre absent du sommaire
    var p = livre.parties.filter(function (x) { return String(x.numero) === cle; })[0];
    return el("h2", null, [el("small", { texte: "Partie " + p.numero }), p.titre]);
  }

  function rendre() {
    var q = champ.value.trim(), mots = S.normaliser(q).split(/\s+/).filter(Boolean);
    var entendus = entendu.q === q ? entendu.ids : [];
    var choisis = extraits.filter(function (v) {
      return (!choix.type || v._type === choix.type) && (!choix.partie || partieDe(v) === choix.partie) &&
        (mots.every(function (m) { return v._texte.indexOf(m) !== -1; }) || entendus.indexOf(v.id) !== -1);
    });
    choisis = E.ranger(choisis);
    var zone = document.getElementById("extraits"), partie = null, tuiles = null, dernier = null;
    zone.textContent = "";
    choisis.forEach(function (v) {
      var cle = partieDe(v), n = numero(v);
      if (cle !== partie) {   // le titre de la partie, entre les tuiles
        partie = cle; dernier = null;
        tuiles = el("ul", { classe: "tuiles", role: "list" });
        zone.appendChild(el("section", { classe: "partie-tuiles", id: cle === "hors" ? "hors-livre" : null }, [entetePartie(cle), tuiles]));
      }
      // #chapitre-12, suivi depuis le livre et le fil : le premier enregistrement du chapitre
      tuiles.appendChild(tuile(v, choisis, n != null && n !== dernier ? "chapitre-" + n : null));
      dernier = n;
    });
    var audibles = choisis.filter(function (v) { return v.audio; }).length;
    document.getElementById("compte-voix").textContent = choisis.length
      ? S.pluriel(choisis.length, "extrait", "extraits") + (choisis.length < extraits.length ? " sur " + extraits.length : "") +
        (voix.mode === "prive" && audibles < choisis.length ? ", dont " + audibles + " à écouter dès maintenant" : "")
      : "Aucun extrait ne correspond à cette recherche.";
  }

  // Les mots prononcés : le serveur dit dans quels extraits ils se trouvent, sans jamais envoyer la
  // transcription. Une seule question par recherche, après une pause dans la frappe.
  var champ = document.getElementById("q-voix"), entendu = { q: "", ids: [] }, minuterie;
  champ.addEventListener("input", function () {
    clearTimeout(minuterie);
    minuterie = setTimeout(function () {
      rendre();
      var q = champ.value.trim();
      S.entendu(q).then(function (ids) { if (ids.length && q === champ.value.trim()) { entendu = { q: q, ids: ids }; rendre(); } });
    }, 350);
  });
  if (voix.mode === "prive") champ.placeholder = "Un mot prononcé, un lieu, un prénom…";
  if (garde && garde.page) { champ.value = garde.page.q; entendu = garde.page.entendu; }
  rendre();
  S.suivrePage({ cartes: ".tuile", lire: function () { return { q: champ.value, choix: choix, entendu: entendu }; } });

  function montrerCible() {
    var cible = S.ancre();
    if (cible) cible.scrollIntoView({ block: cible.id === "hors-livre" ? "start" : "center" });
  }
  if (!garde) montrerCible();
  window.addEventListener("hashchange", montrerCible);

  // Provenance et transcriptions : pour l'administrateur de l'espace famille (rôle vérifié par le serveur,
  // qui refuse ces fichiers à tous les autres), ou sur l'ordinateur de Samuel avec le dossier prive/.
  if (voix.mode === "prive") {
    var ajout = function () {
      rendre();
      montrerCible();
    };
    Promise.all(["prive/voix-provenance.js", "prive/voix-transcriptions.js"].map(function (f) {
      return S.chargerReserve(f).then(function () { return true; }, function () { return false; });
    })).then(function (r) { if (r.some(Boolean)) ajout(); });
  }
})();
