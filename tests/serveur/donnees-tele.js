// Données fictives, au format des catalogues du site (prive/photos.js, voix.js, films.js, livre.js) et avec leur volume réel.
(function () {
  "use strict";
  function serie(n, f) { return Array.from({ length: n }, function (_, i) { return f(i); }); }
  // Suite toujours identique : les essais doivent donner les mêmes données à chaque ouverture.
  var graine = 7; function alea(n) { graine = (graine * 16807) % 2147483647; return graine % n; }
  var GENS = ["Rose ESSAI (Mamili)", "Basile ESSAI", "Clarisse MODÈLE (Clary)", "Octave MODÈLE", "Philomène FICTIF ESSAI", "Anatole FICTIF"]
    .concat(serie(54, function (i) { return "Prénom " + (i + 1) + " ESSAI"; }));
  var LIEUX = ["Valclair", "Port-Exemple", "Mont-Modèle", "Rive-Fictive", "Bourg-Essai", "Sainte-Maquette"];
  var FETES = ["Repas du dimanche", "Vacances à la mer", "Mariage d’essai", "Fête du village", "Promenade", "Noël d’essai", "Rentrée des classes", "Anniversaire"];
  var PARTIES = ["Les racines", "L’enfance", "L’école", "Les années difficiles", "La rencontre", "La maison", "Les enfants", "Le grand départ", "La famille", "Les années calmes", "Le temps qui passe", "Un rêve", "Les petits-enfants", "Aujourd’hui"];
  var TITRES = ["Le village", "Les premiers souvenirs", "La maison de mes parents, au bout du chemin", "Les jeux dehors", "Une journée au marché"];

  window.PHOTOTHEQUE = { mode: "essai", photos: serie(1600, function (i) {
    var annee = i % 9 < 5 ? 1900 + 10 * (2 + alea(7)) + alea(10) : null, n = alea(4), gens = [];
    for (var j = 0; j < n; j++) { var g = GENS[Math.min(alea(GENS.length), alea(GENS.length), alea(GENS.length))]; if (gens.indexOf(g) < 0) gens.push(g); }
    var p = { id: "essai-" + i, numero: "E" + i, titre: "Photo d’essai " + (i + 1), date: annee ? { annee: annee, tri: annee + "-07-01", libelle: "Été " + annee, precision: "saison" } : { annee: null, tri: null },
      favori: i % 14 === 0, images: { web: "photo" + i % 12 + ".jpg", miniature: "mini" + i % 12 + ".jpg" } };
    if (n) p.personnes = gens;                                  // une photo sur quatre n'a pas ce champ, comme dans le vrai catalogue
    if (i % 3 === 0) p.lieu = { ville: LIEUX[alea(6)] };
    if (i % 11 === 0) p.evenement = FETES[alea(8)];
    return p;
  }) };

  // 56 chapitres racontés sur 112 ; un sur trois a ses photos dans le livre. Les durées sont celles des trois sons.
  var DUREES = ["0:06", "0:06", "0:08"], extraits = [], numero = 0;
  window.LIVRE = { mode: "essai", liminaires: [{ titre: "Prologue" }], parties: PARTIES.map(function (t, k) {
    return { numero: k + 1, titre: t, annees: 1920 + 5 * k + " – " + (1925 + 5 * k), chapitres: serie(8, function (i) {
      numero++;
      return { numero: numero, titre: TITRES[i % 5], annees: 1920 + 5 * k + " – " + (1925 + 5 * k), photos: i % 3 === 0 ? serie(6, function (j) { return "E" + (numero * 7 + j); }) : [] };
    }) };
  }) };
  function sons(chapitre, combien, type) {
    for (var i = 0; i < combien; i++) extraits.push({ id: "son-" + extraits.length, titre: "Récit d’essai " + (extraits.length + 1), type: type, chapitre: chapitre, duree: DUREES[i % 3], audio: "son" + i % 3 + ".mp3" });
  }
  sons({ numero: 0, titre: "Prologue" }, 1, "livre");
  window.LIVRE.parties.forEach(function (p) { p.chapitres.forEach(function (c, i) { if (i % 2 === 0) sons({ numero: c.numero, titre: c.titre }, 1 + (c.numero + 1) % 4, i ? "complément" : "livre"); }); });
  sons(null, 1, "hors livre");
  sons({ numero: 2, titre: TITRES[1] }, 1, "version à vérifier");
  window.VOIX = { mode: "essai", extraits: extraits };

  var NOMS = ["Promenade au bord de l’eau", "Une fête de famille", "Un après-midi au jardin", "Les vacances", "Le chien dans la neige", "Au marché"];
  window.FILMS = { mode: "essai", films: serie(40, function (i) {
    return { id: "court-" + i, titre: NOMS[i % 6] + (i > 5 ? " (" + (Math.floor(i / 6) + 1) + ")" : ""), date: null, evenement: i % 8 === 0 ? "Noël d’essai" : i % 8 === 1 ? "Premiers pas" : null, lieu: "Valclair",
      duree: ["10 s", "12 s", "14 s"][i % 3], fichier: "court" + (i % 3 + 1) + ".mp4", affiche: ["mini2.jpg", "mini6.jpg", "mini8.jpg"][i % 3] };
  }).concat(serie(6, function (i) {
    return { id: "long-" + i, titre: "Film d’essai " + (i + 1), date: { libelle: "Été " + (1980 + i) }, evenement: null, lieu: "Valclair", duree: "5 min", fichier: "film-long.mp4", affiche: "mini4.jpg" };
  })) };
})();
