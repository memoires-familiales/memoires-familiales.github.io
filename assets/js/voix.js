/* La voix de Mamili : extraits audio rangés par chapitre du livre.
   Les transcriptions sont réservées à l'administrateur (prive/voix-transcriptions.js, que le serveur ne
   remet qu'à lui). La recherche des membres en profite sans les recevoir : /api/voix/recherche ne
   renvoie que les identifiants des extraits où un mot est prononcé.
   Données : window.VOIX (exemple fictif, puis prive/voix.js produit par outils/catalogue_voix.py).
   Le numéro de chapitre est la clé (0 = prologue, vide = témoignage hors livre). */
(function () {
  "use strict";
  var S = window.SITE, el = S.el;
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

  // Pages du livre imprimé, par numéro de chapitre (0 = prologue)
  var pages = {}, parties = {};
  if (livre) {
    (livre.liminaires || []).forEach(function (l) { if (S.normaliser(l.titre) === "prologue" && l.page) pages[0] = l.page; });
    (livre.parties || []).forEach(function (p) { (p.chapitres || []).forEach(function (c) { if (c.page) pages[c.numero] = c.page; parties[c.numero] = p; }); });
  }

  function numero(v) {
    var c = v.chapitre;
    return c && c.numero != null && c.numero !== "" ? Number(c.numero) : null;
  }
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
  function partieDe(v) { var n = numero(v); return n == null ? "hors" : parties[n] ? String(parties[n].numero) : "avant"; }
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

  function carteExtrait(v) {
    var e = v.enregistrement || {};
    var meta = [v.duree, e.date ? "enregistré le " + e.date + (e.par ? " par " + e.par : "") : e.par ? "enregistré par " + e.par : ""].filter(Boolean).join(" · ");
    var etiquette = TYPES[v._type] && TYPES[v._type].etiquette;
    var lecteur = v.audio ? el("audio", { controls: "", preload: "none", src: S.racine + v.audio, "data-titre": v.titre, "data-duree": v.duree || null })
      : el("div", { classe: "audio-absent", texte: voix.mode === "prive" ? "Fichier audio en cours de transfert" : "Extrait audio à venir" });
    if (v.audio) {
      // On reprend un extrait là où on l'avait laissé (gardé sur cet appareil)
      lecteur.addEventListener("loadedmetadata", function () { var t = S.reprise.position("voix", v.id); if (t) lecteur.currentTime = t; }, { once: true });
      lecteur.addEventListener("play", function () { S.reprise.suivre(lecteur, "voix", { id: v.id, titre: v.titre }); }, { once: true });
    }
    return el("article", { classe: "extrait", id: v.id }, [
      el("div", { classe: "tete-info" }, [el("h3", { texte: v.titre }), window.FAVORIS ? window.FAVORIS.bouton("voix", v.id, v.titre) : null]),
      el("p", { classe: "meta" }, [etiquette ? el("span", { classe: "etiquette etiquette--" + v._type.replace(/\s+/g, "-").replace("à", "a"), texte: etiquette }) : null, meta]),
      lecteur,
      v.resume ? el("p", { classe: "resume-extrait", texte: v.resume }) : null,
      (v.divergences || []).length ? el("div", { classe: "divergence" }, [el("strong", { texte: "Écart avec le livre" })].concat(
        v.divergences.map(function (d) { return el("p", { texte: d }); }))) : null,
      (v.personnes || []).length ? el("p", { classe: "meta noms-cliquables" }, [el("strong", { texte: "Personnes évoquées : " })].concat(
        v.personnes.flatMap(function (n, i) { return i ? [", ", S.personne(n)] : [S.personne(n)]; }))) : null,
      liste("Lieux : ", v.lieux),
      reserve(v),
      origine(v)
    ]);
  }

  function enteteGroupe(n, g) {
    if (n === "hors") return el("h2", null, [el("small", { texte: "Ce que le livre ne raconte pas" }), "Témoignages hors livre"]);
    if (n === 0) return el("h2", null, [el("small", { texte: pages[0] ? "Avant le premier chapitre, p. " + pages[0] : "Avant le premier chapitre" }), "Prologue"]);
    return el("h2", null, [el("small", { texte: "Chapitre " + n + (pages[n] ? ", p. " + pages[n] : "") }), g.chapitre.titre]);
  }

  function rendre() {
    var q = champ.value.trim(), mots = S.normaliser(q).split(/\s+/).filter(Boolean);
    var entendus = entendu.q === q ? entendu.ids : [];
    var choisis = extraits.filter(function (v) {
      return (!choix.type || v._type === choix.type) && (!choix.partie || partieDe(v) === choix.partie) &&
        (mots.every(function (m) { return v._texte.indexOf(m) !== -1; }) || entendus.indexOf(v.id) !== -1);
    });
    var groupes = {}, ordre = [];
    choisis.forEach(function (v) {
      var n = numero(v); if (n == null) n = "hors";
      if (!groupes[n]) { groupes[n] = { chapitre: v.chapitre, extraits: [] }; ordre.push(n); }
      groupes[n].extraits.push(v);
    });
    ordre.sort(function (a, b) { return a === "hors" ? 1 : b === "hors" ? -1 : a - b; });

    var zone = document.getElementById("extraits");
    zone.textContent = "";
    ordre.forEach(function (n) {
      var g = groupes[n];
      var section = el("section", { classe: "groupe-chapitre" + (n === "hors" ? " groupe-hors-livre" : ""), id: n === "hors" ? "hors-livre" : "chapitre-" + n }, [enteteGroupe(n, g)]);
      if (n === "hors") section.appendChild(el("p", { classe: "discret", texte: "Des souvenirs et des conversations qui ne correspondent à aucun chapitre." }));
      // « Voir dans le livre » ouvre le chapitre lui-même, comme « Lire la suite » dans le fil (Samuel, 8/12/2026)
      else section.appendChild(el("p", { classe: "liens-croises" }, [el("a", { href: S.racine + "livre/lire.html#chapitre-" + n, texte: "Voir dans le livre" })]));
      section.appendChild(el("div", { classe: "grille-extraits" }, g.extraits.map(carteExtrait)));
      zone.appendChild(section);
    });
    var audibles = choisis.filter(function (v) { return v.audio; }).length;
    document.getElementById("compte-voix").textContent = choisis.length
      ? S.pluriel(choisis.length, "extrait", "extraits") + (choisis.length < extraits.length ? " sur " + extraits.length : "") +
        (voix.mode === "prive" && audibles < choisis.length ? ", dont " + audibles + " à écouter dès maintenant" : "")
      : "Aucun extrait ne correspond à cette recherche.";
  }

  // Un seul extrait joue à la fois
  document.addEventListener("play", function (e) {
    if (e.target.tagName !== "AUDIO") return;
    Array.prototype.forEach.call(document.querySelectorAll("audio"), function (a) { if (a !== e.target) a.pause(); });
  }, true);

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
  S.suivrePage({ cartes: ".extrait", lire: function () { return { q: champ.value, choix: choix, entendu: entendu }; } });

  function montrerCible() {
    var cible = S.ancre();
    if (cible) cible.scrollIntoView({ block: cible.classList.contains("extrait") ? "center" : "start" });
  }
  if (!garde) montrerCible();
  window.addEventListener("hashchange", montrerCible);

  // Provenance et transcriptions : pour l'administrateur de l'espace famille (rôle vérifié par le serveur,
  // qui refuse ces fichiers à tous les autres), ou sur l'ordinateur de Samuel avec le dossier prive/.
  if (voix.mode === "prive") {
    var ajout = function () {
      if (Array.prototype.some.call(document.querySelectorAll("audio"), function (a) { return !a.paused; })) return void setTimeout(ajout, 3000);
      rendre();
      montrerCible();
    };
    Promise.all(["prive/voix-provenance.js", "prive/voix-transcriptions.js"].map(function (f) {
      return S.chargerReserve(f).then(function () { return true; }, function () { return false; });
    })).then(function (r) { if (r.some(Boolean)) ajout(); });
  }
})();
