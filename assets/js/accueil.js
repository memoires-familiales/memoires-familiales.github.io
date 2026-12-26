/* Accueil de l'espace famille, V2 « Cinéma patrimonial » (décembre 2026).
   Une photo de la famille tirée au hasard à chaque visite, « Reprendre » (ce que cet appareil a laissé en
   cours), puis une rangée par rubrique et les tuiles de tout le site. Les données sont celles des rubriques. */
(function () {
  "use strict";

  var S = window.SITE, el = S.el;
  var rangees = document.getElementById("accueil-rangees");
  if (!rangees) return;

  var PHOTOS = window.PHOTOTHEQUE || { photos: [] };
  var photos = (PHOTOS.photos || []).filter(function (p) { return !p.retiree; });
  var I = PHOTOS.mode === "demo" ? null : window.IDENTITES;
  var voix = ((window.VOIX && window.VOIX.extraits) || []).filter(function (v) { return v.statut !== "exclu"; });
  var livre = window.LIVRE || {};
  var compostelle = window.COMPOSTELLE && S.memeNature(window.COMPOSTELLE, livre) ? window.COMPOSTELLE : {};
  var recettes = S.recettesRemplies((window.RECETTES || {}).recettes);
  var films = ((window.FILMS || {}).films || []).filter(function (f) { return f.fichier || f.affiche; });
  var racine = S.racine;

  /* ---------- Outils ---------- */

  function melanger(liste) {
    var l = liste.slice();
    for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; }
    return l;
  }
  function listeNoms(noms) {
    noms = noms.map(S.nomComplet);   // « Prénom NOM (surnom) », jamais le surnom seul
    if (noms.length > 4) return noms.slice(0, 4).join(", ") + " et " + S.pluriel(noms.length - 4, "autre personne", "autres personnes");
    return noms.length < 2 ? (noms[0] || "") : noms.slice(0, -1).join(", ") + " et " + noms[noms.length - 1];
  }
  function image(p, grande) { return p && p.images ? racine + ((grande && p.images.web) || p.images.miniature || p.images.web) : ""; }
  function aLieu(p) { return !!(p.lieu && [p.lieu.pays, p.lieu.ville, p.lieu.precis].some(function (v) { return String(v || "").trim(); })); }
  function lieuCourt(l) { return !l ? "" : typeof l === "string" ? l.split(",")[0] : l.ville || l.pays || ""; }
  function page(rubrique, id) { return racine + rubrique + "/index.html" + (id ? "#" + encodeURIComponent(id) : ""); }

  var chapitres = {}, parNumero = {};
  photos.forEach(function (p) { if (p.numero) parNumero[p.numero] = p; });
  (livre.liminaires || []).forEach(function (l) { if (/prologue/i.test(l.titre)) chapitres[0] = { numero: 0, titre: l.titre, photos: [] }; });
  (livre.parties || []).forEach(function (p) { (p.chapitres || []).forEach(function (c) { chapitres[c.numero] = c; }); });
  function illustration(n) {
    var c = chapitres[n];
    return c ? (c.photos || []).map(function (num) { return parNumero[num]; }).filter(Boolean)[0] : null;
  }
  function nomChapitre(n) { return n === 0 ? "Prologue" : "Chapitre " + n; }

  // Photo d'une partie du livre : celle choisie dans prive/illustrations.js (« partie-3 » → numéro de photo), sinon
  // celle d'un chapitre. Celle d'un enregistrement vient d'enregistrements.js, comme dans le lecteur du bas.
  var choisies = window.ILLUSTRATIONS || {};
  function numeroChapitre(v) { return v.chapitre && v.chapitre.numero != null ? Number(v.chapitre.numero) : null; }
  var photoVoix = window.ENREGISTREMENTS.photo;
  function photoDuChapitre(n) {
    return illustration(n) || voix.filter(function (v) { return numeroChapitre(v) === n; }).map(photoVoix).filter(Boolean)[0];
  }

  function carteEtape(c) {
    var n = (c.photos || [])[0];
    return { href: racine + "livre/compostelle-lire.html#chapitre-" + c.numero, image: n && compostelle.images ? racine + compostelle.images + n + "-mini.jpg" : null, icone: "livre", titre: c.titre, detail: [c.nom, c.date].filter(Boolean).join(" · ") };
  }

  /* ---------- La photo du jour ---------- */

  var avecImage = photos.filter(function (p) { return p.images && (p.images.web || p.images.miniature); });
  var belles = avecImage.filter(function (p) { return p.date && p.date.annee && (p.personnes || []).length; });
  var choix = belles.filter(function (p) { return p.favori; });
  var une = melanger(choix.length ? choix : belles.length ? belles : avecImage)[0];
  var boutonFil = el("a", { classe: "bouton" + (une ? " bouton--discret" : ""), href: racine + "au-fil/index.html" }, [S.icone("au-fil"), "Au fil des souvenirs"]);
  if (une) {
    var noms = I ? I.noms(une.personnes || []) : (une.personnes || []);
    var lieu = lieuCourt(une.lieu);
    var fiche = page("phototheque", une.numero || une.id);
    document.getElementById("accueil-affiche").appendChild(S.affiche({
      surtitre: "Un souvenir au hasard",
      titre: (une.date && une.date.annee ? une.date.libelle : "Une photo de famille") + (lieu ? ", " + lieu : ""),
      detail: noms.length ? listeNoms(noms) : une.inconnus ? S.pluriel(une.inconnus, "personne à reconnaître", "personnes à reconnaître") : une.evenement,
      image: image(une, true), fond: image(une), alt: "Photo " + (une.numero || "") + (noms.length ? " : " + listeNoms(noms) : ""), href: fiche,
      actions: [el("a", { classe: "bouton", href: fiche }, [S.icone("phototheque"), "Voir la photo"]), boutonFil]
    }));
  } else {
    document.getElementById("accueil-affiche").appendChild(S.affiche({
      surtitre: "Espace famille", titre: "Retrouver les souvenirs",
      detail: "Les souvenirs arriveront avec les photos et les enregistrements.", actions: [boutonFil]
    }));
  }

  /* ---------- Rangées ---------- */

  function ajouter(titre, cartes, lien, lienTexte) {
    if (cartes.length) rangees.appendChild(S.rail({ titre: titre, cartes: cartes, lien: lien, lienTexte: lienTexte }));
  }

  // Reprendre : le chapitre du livre, le livre en images, le film et l'enregistrement laissés en cours ici
  var retenue = null, encours = S.reprise.lire(), aReprendre = [];
  try { retenue = JSON.parse(localStorage.getItem("memoires-lecture-livre") || "null"); } catch (e) { retenue = null; }
  if (retenue && chapitres[retenue.chapitre]) {
    // Chapitre lu jusqu'au bout : on propose le suivant, plutôt que de rouvrir une page finie
    var lu = retenue.position >= 0.95, n = lu ? retenue.chapitre + 1 : retenue.chapitre;
    if (chapitres[n]) aReprendre.push({ genre: "livre", le: Date.parse(retenue.le) || 0, carte: {
      href: racine + "livre/lire.html#" + (lu ? "chapitre-" + n : "reprendre"), image: image(photoDuChapitre(n)), icone: "livre", etiquette: lu ? "À suivre" : "Lire",
      avance: lu ? null : retenue.position || 0, titre: chapitres[n].titre,
      detail: n === 0 ? "Les mémoires de Mamili" : nomChapitre(n) } });
  }
  // L'autre livre : la même règle, dans l'ordre de ses étapes
  var etapes = compostelle.chapitres || [], marche = null;
  try { marche = JSON.parse(localStorage.getItem("memoires-lecture-compostelle") || "null"); } catch (e) { marche = null; }
  var rang = marche ? etapes.map(function (c) { return c.numero; }).indexOf(marche.chapitre) : -1;
  if (rang >= 0) {
    var finie = marche.position >= 0.95, etape = etapes[finie ? rang + 1 : rang];
    if (etape) aReprendre.push({ genre: "compostelle", le: Date.parse(marche.le) || 0, carte: Object.assign(carteEtape(etape), {
      href: racine + "livre/compostelle-lire.html#" + (finie ? "chapitre-" + etape.numero : "reprendre"), etiquette: finie ? "À suivre" : "Lire", avance: finie ? null : marche.position || 0 }) });
  }
  [["film", "films", films, "affiche"], ["voix", "voix", voix, null]].forEach(function (g) {
    var r = encours[g[0]], x = r && g[2].filter(function (o) { return o.id === r.id; })[0];
    if (x) aReprendre.push({ genre: g[0], le: r.le, carte: { href: page(g[1], x.id), image: g[3] ? (x[g[3]] ? racine + x[g[3]] : null) : image(photoVoix(x)), icone: g[1], lire: true, avance: r.t / r.d, titre: x.titre, detail: "à " + S.temps(r.t) + " sur " + S.temps(r.d) } });
  });
  if (aReprendre.length) {
    aReprendre.sort(function (a, b) { return b.le - a.le; });
    ajouter("Reprendre", aReprendre.map(function (r) { return S.carteMedia(r.carte); }));
    var oublier = el("button", { type: "button", classe: "lien-effacer", texte: "Effacer cette liste" });
    var rangee = rangees.lastChild;
    rangee.id = "accueil-reprendre";
    oublier.addEventListener("click", function () {
      S.reprise.ecrire({});
      try { localStorage.removeItem("memoires-lecture-livre"); localStorage.removeItem("memoires-lecture-compostelle"); } catch (e) { /* rien */ }
      rangee.remove();
    });
    rangee.querySelector(".rail__tete").appendChild(oublier);
  }

  // Photos par époque : les mêmes albums que la photothèque
  var parDecennie = {};
  photos.forEach(function (p) { if (p.date && p.date.annee) { var d = Math.floor(p.date.annee / 10) * 10; (parDecennie[d] = parDecennie[d] || []).push(p); } });
  ajouter("Photos par époque", Object.keys(parDecennie).sort().map(function (d) {
    var liste = parDecennie[d], couverture = melanger(liste.filter(function (p) { return p.favori && p.images; }))[0] || melanger(liste.filter(function (p) { return p.images; }))[0];
    return S.carteMedia({ href: S.lienPhotos({ dec: d }), image: image(couverture), titre: "Années " + d, detail: S.pluriel(liste.length, "photo", "photos") });
  }), page("phototheque"));

  ajouter("Films de famille", melanger(films).slice(0, 12).map(function (f) {
    return S.carteMedia({ href: page("films", f.id), image: f.affiche ? racine + f.affiche : null, icone: "films", lire: !!f.fichier, etiquette: f.duree, titre: f.titre, detail: [f.date && f.date.libelle, lieuCourt(f.lieu)].filter(Boolean).join(" · ") });
  }), page("films"));

  ajouter("La voix de Mamili", melanger(voix.filter(function (v) { return v.audio; }).concat(voix.some(function (v) { return v.audio; }) ? [] : voix)).slice(0, 12)
    .sort(function (a, b) { return (photoVoix(a) ? 0 : 1) - (photoVoix(b) ? 0 : 1); }).map(function (v) {
      var n = numeroChapitre(v);
      return S.carteMedia({ href: page("voix", v.id), image: image(photoVoix(v)), icone: "voix", lire: !!v.audio, etiquette: v.duree, titre: v.titre, detail: n != null ? nomChapitre(n) : "Hors du livre" });
    }), page("voix"));

  ajouter(S.livres[0].titre, (livre.parties || []).map(function (p) {
    var premier = (p.chapitres || [])[0];
    var avecPhoto = (p.chapitres || []).map(function (c) { return illustration(c.numero); }).filter(Boolean)[0];
    return S.carteMedia({ href: page("livre", "partie-" + p.numero), image: image(parNumero[choisies["partie-" + p.numero]] || avecPhoto), icone: "livre", titre: p.titre, detail: "Partie " + p.numero + (premier ? " · " + S.pluriel(p.chapitres.length, "chapitre", "chapitres") : "") });
  }), racine + "livre/index.html");

  ajouter(S.livres[1].titre, (compostelle.chapitres || []).map(function (c) { return S.carteMedia(carteEtape(c)); }), racine + S.livres[1].chemin);

  ajouter("Recettes de famille", melanger(recettes.filter(function (r) { return r.photo; })).concat(melanger(recettes.filter(function (r) { return !r.photo && (r.ingredients || []).length; }))).slice(0, 12).map(function (r) {
    return S.carteMedia({ href: page("recettes", r.id), image: r.photo ? racine + r.photo : null, icone: "recettes", titre: r.titre, detail: r.categorie });
  }), page("recettes"));

  // Photos à préciser : mêmes règles que les filtres de la photothèque
  ajouter("Vous pouvez aider", [
    ["Visages à reconnaître", function (p) { return p.a_identifier; }, "id"],
    ["Dates à retrouver", function (p) { return !(p.date && p.date.annee); }, "sans-date"],
    ["Lieux à retrouver", function (p) { return !aLieu(p); }, "sans-lieu"]
  ].map(function (l) {
    var liste = photos.filter(l[1]), param = {};
    if (!liste.length) return null;
    param[l[2]] = "1";
    return S.carteMedia({ href: S.lienPhotos(param), image: image(melanger(liste.filter(function (p) { return p.images; }))[0]), icone: "visage", titre: l[0], detail: S.pluriel(liste.length, "photo", "photos") });
  }).filter(Boolean));

  /* ---------- Tout le site, avec le nombre d'éléments de chaque rubrique ---------- */

  var nbChapitres = Object.keys(chapitres).filter(function (k) { return +k > 0; }).length;
  function compte(n, un, des, defaut) { return n ? n.toLocaleString("fr-FR") + " " + (n > 1 ? des : un) : defaut; }
  [
    ["au-fil/index.html", "au-fil", "Au fil des souvenirs", "Un souvenir après l’autre"],
    ["phototheque/index.html", "phototheque", "Photos de famille", compte(photos.length, "photo", "photos", "La photothèque")],
    ["films/index.html", "films", "Films de famille", compte(films.length, "film", "films", "Les films numérisés")],
    ["voix/index.html", "voix", "La voix de Mamili", compte(voix.length, "enregistrement", "enregistrements", "Ses enregistrements")],
    [S.livres[0].chemin, "livre", S.livres[0].titre, compte(nbChapitres, "chapitre", "chapitres", "Le texte, chapitre par chapitre")],
    ["livre/raconte.html", "diaporama", "Les mémoires en images", "Mamili raconte, les photos défilent"],
    [S.livres[1].chemin, "livre", S.livres[1].titre, compte((compostelle.chapitres || []).filter(function (c) { return c.nom; }).length, "jour de marche", "jours de marche", "Le récit, jour après jour")],
    ["recettes/index.html", "recettes", "Recettes de famille", compte(recettes.length, "recette", "recettes", "Les carnets de recettes")],
    ["arbre/index.html", "arbre", "Arbre généalogique", "Toute la famille"],
    ["archives/index.html", "archives", "Archives familiales", "Documents et lettres"],
    ["questions/index.html", "question", "Questions à la famille", "Vos réponses nous aident"],
    ["favoris/index.html", "favori", "Mes favoris", "Vos contenus préférés"],
    ["participer/index.html", "participer", "Participer", "Envoyer un souvenir, une photo"]
  ].forEach(function (t) {
    document.getElementById("accueil-tuiles").appendChild(el("li", null, [
      el("a", { classe: "accueil-tuile", href: racine + t[0] }, [S.icone(t[1]), el("span", null, [el("strong", { texte: t[2] }), el("small", { texte: t[3] })])])
    ]));
  });
})();
