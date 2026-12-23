/* Du catalogue du site aux rangées de la télé. Aucun affichage ici, aucune donnée : tout vient de
   window.PHOTOTHEQUE, VOIX, FILMS, LIVRE et LIVRE_TEXTE, les fichiers que le site utilise déjà. */
(function () {
  "use strict";
  var COURTE = 240;                                         // jusqu'à 4 minutes, une vidéo est « courte »
  var MIN = { personne: 3, lieu: 3, evenement: 3 };         // en dessous, une collection n'a pas sa carte
  var R = window.RECIT;

  function annee(p) { return p.date && p.date.annee ? p.date.annee : null; }
  function tri(p) { return annee(p) ? String(p.date.tri || p.date.annee) : "9999"; }
  function chronologique(l) {
    return l.map(function (p, i) { return [tri(p), i, p]; })
      .sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]; }).map(function (x) { return x[2]; });
  }
  function melanger(l) {
    l = l.slice();
    for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; }
    return l;
  }
  function compte(n, un, plusieurs) { return n + " " + (n > 1 ? plusieurs : un); }

  // « 1 min 32 », « 29 s », « 1 h 02 » en secondes.
  function secondes(t) {
    var h = /(\d+)\s*h/.exec(t || ""), m = /(\d+)\s*min/.exec(t || ""), s = /(?:min\s*|^\s*)(\d+)\s*(?:s|$)/.exec(t || "");
    var mh = /h\s*(\d+)\s*$/.exec(t || "");
    return (h ? h[1] * 3600 : 0) + (mh ? mh[1] * 60 : 0) + (m ? m[1] * 60 : 0) + (s ? +s[1] : 0);
  }

  // « Marie Anne DUPONT DURAND (Mia) » : le prénom en grand sur la carte, le nom dessous.
  function nom(n) {
    var surnom = (/\(([^)]*)\)/.exec(n) || [])[1] || "", mots = n.replace(/\([^)]*\)/g, " ").trim().split(/\s+/);
    var famille = mots.filter(function (m) { return m.length > 1 && m === m.toUpperCase() && m !== m.toLowerCase(); });
    var prenom = mots.filter(function (m) { return famille.indexOf(m) < 0; }).join(" ");
    return { titre: prenom || famille.join(" "), famille: prenom ? famille.join(" ") : "", surnom: surnom.replace(/\s*;\s*/g, ", ") };
  }
  function legende(p) {
    return [(p.personnes || []).map(function (n) { return n.replace(/\s*;\s*/g, ", "); }).join(", "),
      [annee(p) ? p.date.libelle : "", p.lieu && p.lieu.ville].filter(Boolean).join(", ")].filter(Boolean).join("\n");
  }

  // La photo d'une carte : une favorite d'abord ; pour une personne, une photo où elle est seule.
  function couverture(liste, seule) {
    function note(p) { return (seule && (p.personnes || []).length === 1 && !p.inconnus ? 2 : 0) + (p.favori ? 1 : 0); }
    return liste.reduce(function (a, b) { return note(b) > note(a) ? b : a; });
  }

  function groupes(photos, cles, min, ordre) {
    var g = new Map();
    photos.forEach(function (p) { cles(p).forEach(function (c) { if (c) { if (!g.has(c)) g.set(c, []); g.get(c).push(p); } }); });
    return Array.from(g, function (x) { return { cle: x[0], photos: chronologique(x[1]) }; })
      .filter(function (x) { return x.photos.length >= min; })
      .sort(ordre || function (a, b) { return b.photos.length - a.photos.length; });
  }
  function decennie(p) { return annee(p) ? Math.floor(annee(p) / 10) * 10 : null; }

  function creer(d) {
    var photos = ((d.photos || {}).photos || []).filter(function (p) { return !p.retiree && p.images && p.images.web; });
    var voix = d.voix || {}, livre = d.livre || {};
    var chapitres = R.chapitres({ livre: livre, texte: d.texte, voix: voix, photos: photos });
    var raconte = R.narratrice(photos), rattachees = {}, couvertures = {};
    chapitres.forEach(function (c) { c.photos.forEach(function (n) { rattachees[n] = true; }); });

    // En complément d'époque, jamais une photo que le livre réserve à un autre chapitre.
    function composer(c, vues) {
      if (c.numero === null) return R.composer(c, [], raconte, vues);   // témoignage hors du livre : aucune photo ne lui est rattachée
      var autres = R.photosDuChapitre(c, photos, raconte).epoque.filter(function (p) { return rattachees[p.numero]; });
      return R.composer(c, photos.filter(function (p) { return autres.indexOf(p) < 0; }), raconte, vues);
    }
    // Même règle que l'accueil du site (assets/js/accueil.js) : la photo du livre, sinon celle choisie pour un de ses
    // enregistrements (prive/illustrations.js), sinon une photo du chapitre. Jamais au hasard.
    var choisies = d.illustrations || {}, parNumero = {};
    photos.forEach(function (p) { if (p.numero) parNumero[p.numero] = p; });
    function photoChoisie(sons) { return sons.map(function (s) { return parNumero[choisies[s.id]]; }).filter(Boolean)[0] || null; }
    function photoDuChapitre(c) {
      var cle = String(c.numero);
      if (!(cle in couvertures)) {
        var l = R.photosDuChapitre(c, photos, raconte);
        couvertures[cle] = l.livre[0] || photoChoisie(c.sons) || l.chapitre[0] || null;   // jamais une photo d'époque ou de remplacement
      }
      return couvertures[cle];
    }
    var parties = (livre.parties || []).map(function (p) {
      var numeros = (p.chapitres || []).map(function (c) { return c.numero; });
      return { numero: p.numero, titre: p.titre, annees: p.annees || "", chapitres: chapitres.filter(function (c) { return numeros.indexOf(c.numero) >= 0; }) };
    }).filter(function (p) { return p.chapitres.length; });
    var horsLivre = (voix.extraits || []).filter(function (v) { return v.type === "hors livre" && v.audio; }).map(function (v) {
      return { numero: null, id: v.id, titre: v.titre, annees: "", photos: [], sons: [{ id: v.id, titre: v.titre, audio: v.audio, duree: secondesVoix(v.duree) }] };
    });

    var films = ((d.films || {}).films || []).filter(function (f) { return f.fichier; }).map(function (f) {
      var s = secondes(f.duree);
      return { id: f.id, titre: f.titre, evenement: f.evenement || "", fichier: f.fichier, affiche: f.affiche || "", duree: f.duree || "", secondes: s, courte: s > 0 && s <= COURTE,
        date: f.date && f.date.libelle || "", lieu: f.lieu || "" };
    });
    var evenementsFilms = {};
    films.forEach(function (f) { if (f.evenement) (evenementsFilms[f.evenement] = evenementsFilms[f.evenement] || []).push(f); });

    return {
      photos: photos, chapitres: chapitres, parties: parties, horsLivre: horsLivre,
      composer: composer, photoDuChapitre: photoDuChapitre, photoChoisie: photoChoisie,
      prologue: chapitres.filter(function (c) { return c.numero === 0; })[0] || null,
      courtes: films.filter(function (f) { return f.courte; }), longues: films.filter(function (f) { return !f.courte; }), films: films,
      filmsParEvenement: Object.keys(evenementsFilms).filter(function (e) { return evenementsFilms[e].length > 1; }).map(function (e) { return { titre: e, films: evenementsFilms[e] }; }),
      periodes: groupes(photos, function (p) { return [decennie(p)]; }, 1, function (a, b) { return a.cle - b.cle; }),
      personnes: groupes(photos, function (p) { return p.personnes || []; }, MIN.personne),
      lieux: groupes(photos, function (p) { return [p.lieu && p.lieu.ville]; }, MIN.lieu),
      evenements: groupes(photos, function (p) { return [p.evenement]; }, MIN.evenement)
    };
  }
  function secondesVoix(t) { return String(t || "0").split(":").reduce(function (s, x) { return s * 60 + (parseInt(x, 10) || 0); }, 0); }

  // Une collection rangée par décennies, les photos sans date à la fin.
  function parDecennie(liste) {
    var l = groupes(liste, function (p) { return [decennie(p) ? periode(decennie(p)) : "Sans date"]; }, 1, function (a, b) { return a.cle < b.cle ? -1 : 1; });
    return l;
  }
  function periode(d) { return d + " – " + (d + 9); }

  window.CATALOGUE = { creer: creer, chronologique: chronologique, melanger: melanger, compte: compte, secondes: secondes, nom: nom, legende: legende,
    couverture: couverture, parDecennie: parDecennie, periode: periode };
})();
