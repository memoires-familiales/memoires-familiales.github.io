/* Les enregistrements de Mamili, tels que le lecteur du bas les présente (docs/ergonomie.md, « Lecteur audio ») :
   le titre du chapitre à la place du titre, l'année à la place du chanteur, la photo de l'enregistrement en pochette.
   Données : window.VOIX, et s'ils sont chargés window.LIVRE, window.PHOTOTHEQUE et window.ILLUSTRATIONS. */
(function () {
  "use strict";
  var S = window.SITE, el = S.el;
  var voix = window.VOIX || { extraits: [] };
  var livre = window.LIVRE && S.memeNature(window.LIVRE, voix) ? window.LIVRE : {};
  var photos = window.PHOTOTHEQUE && S.memeNature(window.PHOTOTHEQUE, voix) ? window.PHOTOTHEQUE.photos || [] : [];
  var choisies = window.ILLUSTRATIONS || {};

  var chapitres = {}, parties = {}, parNumero = {};
  photos.forEach(function (p) { if (p.numero) parNumero[p.numero] = p; });
  (livre.parties || []).forEach(function (p) { (p.chapitres || []).forEach(function (c) { chapitres[c.numero] = c; parties[c.numero] = p; }); });

  function numero(v) {   // 0 = prologue, null = hors livre
    var c = v.chapitre;
    return c && c.numero != null && c.numero !== "" ? Number(c.numero) : null;
  }
  // Photo d'un enregistrement : celle choisie dans prive/illustrations.js (« audio-012 » → numéro de photo), sinon la
  // première du chapitre. Rien qui corresponde : le pictogramme, jamais une photo au hasard (Samuel, 23/12/2026).
  function photo(v) {
    var c = chapitres[numero(v)];
    return parNumero[choisies[v.id]] || (c && c.photos || []).map(function (n) { return parNumero[n]; }).filter(Boolean)[0] || null;
  }
  function simple(t) { return S.normaliser(t || "").replace(/[^a-z0-9]+/g, " ").trim(); }

  // Ce que montrent la tuile et le lecteur. Plusieurs enregistrements partagent parfois un chapitre : leur propre
  // titre suit alors l'année. Le prologue et les témoignages hors livre n'ont pas de chapitre : ils gardent leur titre.
  function morceau(v) {
    var n = numero(v), c = n ? chapitres[n] || v.chapitre : null, p = photo(v);
    var titre = c && c.titre || v.titre, image = p && p.images && (p.images.miniature || p.images.web);
    return {
      id: v.id, titre: titre,
      detail: c ? c.annees || "Chapitre " + n : n === 0 ? "Prologue" : "Hors livre",
      precision: simple(titre) === simple(v.titre) ? "" : v.titre,
      image: image ? S.racine + image : "", son: v.audio ? S.racine + v.audio : "", duree: v.duree || ""
    };
  }

  // Dans l'ordre du livre, puis les témoignages hors livre : l'ordre dans lequel les enregistrements s'enchaînent
  function ranger(liste) {
    return liste.map(function (v, i) { var n = numero(v); return { v: v, n: n == null ? Infinity : n, i: i }; })
      .sort(function (a, b) { return a.n === b.n ? a.i - b.i : a.n - b.n; }).map(function (o) { return o.v; });
  }
  function ecouter(v, liste) {
    S.ecoute.lancer(ranger(liste || voix.extraits || []).filter(function (x) { return x.audio && x.statut !== "exclu"; }).map(morceau), v.id);
  }

  function pochette(m) {
    var cadre = el("span", { classe: "pochette" });
    S.pochette(cadre, m.image);
    return cadre;
  }
  // Bouton « Écouter » du fil et du livre : le son est joué par le lecteur du bas
  function bouton(v) {
    if (!v.audio) return null;
    var b = el("button", { type: "button", classe: "ecouter", "data-ecoute": v.id, "data-nom": v.titre }, [
      el("span", { classe: "ecouter__rond" }, [S.icone("lecture"), S.icone("pause")]),
      el("span", { classe: "ecouter__texte", texte: "Écouter" }), v.duree ? el("small", { texte: v.duree }) : null
    ]);
    b.addEventListener("click", function () { ecouter(v); });
    S.ecoute.marquer(b);
    return b;
  }

  window.ENREGISTREMENTS = { numero: numero, chapitres: chapitres, parties: parties, photo: photo, morceau: morceau, ranger: ranger, ecouter: ecouter, pochette: pochette, bouton: bouton };
})();
