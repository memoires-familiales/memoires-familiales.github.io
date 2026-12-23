/* « Le livre raconté en images » : quels extraits, quelles photos et à quel rythme, chapitre par chapitre.
   Aucun affichage ici : ces règles servent à la page livre/raconte.html et serviront à l'application télé.

   Photos d'un chapitre (choix de Samuel du 23/12/2026) :
   - celles que le livre rattache au chapitre, même sans date ;
   - les autres seulement si elles sont datées dans les années du chapitre : même événement, ou même mois avec
     une même personne ; puis, si le chapitre en manque, celles où l'on voit la narratrice ou une de ces personnes ;
   - pour un chapitre qui n'a rien de tout cela, des photos datées de la narratrice, prises à d'autres époques.
   Tout est recalculé à chaque ouverture : une photo que la famille vient de dater entre d'elle-même dans le récit.
   Tirage au sort à chaque écoute, calé sur la durée du son, en commençant par les photos pas encore vues. */
(function () {
  "use strict";
  var PAUSE_MIN = 9, PAUSE_VOULUE = 14, PAUSE_MAX = 25;   // secondes par photo
  var TYPES = ["livre", "complément"];                    // ni « version à vérifier », ni « hors livre »

  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function secondes(t) { return String(t || "0").split(":").reduce(function (s, x) { return s * 60 + (parseInt(x, 10) || 0); }, 0); }
  function datee(p) { return !!(p.date && p.date.annee); }
  function mois(p) { return datee(p) && /^(jour|mois)$/.test(p.date.precision || "") ? String(p.date.tri).slice(0, 7) : ""; }
  function commun(a, b) { return (a || []).some(function (x) { return b.indexOf(x) >= 0; }); }
  function duree(c) { return c.sons.reduce(function (t, x) { return t + x.duree; }, 0); }

  function melanger(l) {
    l = l.slice();
    for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; }
    return l;
  }

  /* Chapitres racontés, dans l'ordre du livre : { numero, titre, annees, debut, fin, photos: [numéros], sons: [{ id, titre, audio, duree }] }.
     d = { livre, texte, voix, photos } : window.LIVRE, LIVRE_TEXTE, VOIX et la liste des photos. */
  function chapitres(d) {
    var liste = [], sommaire = d.livre || {}, textes = {};
    ((d.texte || {}).chapitres || []).forEach(function (t) { textes[t.numero] = t; });
    if ((sommaire.liminaires || []).some(function (l) { return norm(l.titre) === "prologue"; })) liste.push({ numero: 0, titre: "Prologue" });
    (sommaire.parties || []).forEach(function (p) { liste = liste.concat(p.chapitres || []); });
    var rattachees = [];
    var racontes = liste.map(function (c) {
      var numeros = (c.photos || []).slice(), annees = String(c.annees || "").match(/\d{4}/g);
      ((textes[c.numero] || {}).blocs || []).forEach(function (b) { if (b[0] === "photo") numeros = numeros.concat(b[1] || []); });
      // Le numéro écrit sur la photo peut dater d'une version précédente du livre : c'est le titre qui fait foi.
      (d.photos || []).forEach(function (p) {
        if (p.chapitre && p.numero && norm(String(p.chapitre).replace(/^chapitre\s+\d+\s*[.:]?\s*/i, "")) === norm(c.titre)) numeros.push(p.numero);
      });
      rattachees = rattachees.concat(numeros);
      return {
        numero: c.numero, titre: c.titre, annees: c.annees || "",
        debut: annees ? +annees[0] : null, fin: annees ? +annees[annees.length - 1] : null,
        photos: numeros.filter(function (n, i) { return numeros.indexOf(n) === i; }),
        sons: ((d.voix || {}).extraits || []).filter(function (v) {
          return v.chapitre && v.chapitre.numero === c.numero && TYPES.indexOf(v.type || "livre") >= 0 && (v.audio || d.voix.mode === "demo");
        }).map(function (v) { return { id: v.id, titre: v.titre, audio: v.audio || "", duree: secondes(v.duree) }; })
      };
    }).filter(function (c) { return c.sons.length; });
    racontes.forEach(function (c) { c.rattachees = rattachees; });
    return racontes;
  }

  // La personne qui raconte : Mamili, sinon (exemples fictifs) la personne la plus photographiée.
  function narratrice(photos) {
    var nb = {}, noms;
    photos.forEach(function (p) { (p.personnes || []).forEach(function (n) { nb[n] = (nb[n] || 0) + 1; }); });
    noms = Object.keys(nb).sort(function (a, b) { return nb[b] - nb[a]; });
    return noms.filter(function (n) { return /\(.*\bmamili\b.*\)/i.test(n); })[0] || noms[0] || "";
  }

  function photosDuChapitre(c, photos, raconte) {
    var visibles = photos.filter(function (p) { return !p.retiree && p.images && p.images.web; });
    var livre = c.photos.map(function (n) { return visibles.filter(function (p) { return p.numero === n; })[0]; }).filter(Boolean);
    var gens = [], evenements = [], lesMois = [], proches = [], epoque = [], repli = [];
    livre.forEach(function (p) {
      gens = gens.concat(p.personnes || []);
      if (p.evenement) evenements.push(p.evenement);
      if (mois(p)) lesMois.push(mois(p));
    });
    visibles.forEach(function (p) {
      if (!datee(p) || livre.indexOf(p) >= 0 || !c.debut || p.date.annee < c.debut || p.date.annee > c.fin) return;
      if (evenements.indexOf(p.evenement) >= 0 || (lesMois.indexOf(mois(p)) >= 0 && commun(p.personnes, gens))) proches.push(p);
      else if (commun(p.personnes, gens.concat(raconte))) epoque.push(p);
    });
    // Le livre peut rattacher une photo sans que la photo le dise : « rattachees » vient de chapitres().
    if (!livre.length && !proches.length && !epoque.length) repli = visibles.filter(function (p) {
      return datee(p) && !p.chapitre && (c.rattachees || []).indexOf(p.numero) < 0 && commun(p.personnes, [raconte]);
    });
    return { livre: livre, chapitre: livre.concat(proches), epoque: epoque, repli: repli };
  }

  // Les photos pas encore vues d'abord : au fil des écoutes, toutes passent.
  function tirer(liste, n, vues) {
    var choix = melanger(liste.filter(function (p) { return vues.indexOf(p.id) < 0; })).slice(0, n);
    if (choix.length < n) {
      var deja = liste.filter(function (p) { return vues.indexOf(p.id) >= 0; });
      deja.forEach(function (p) { vues.splice(vues.indexOf(p.id), 1); });
      choix = choix.concat(melanger(deja).slice(0, n - choix.length));
    }
    choix.forEach(function (p) { vues.push(p.id); });
    return choix;
  }

  // { photos, pas } : pas = secondes par photo. « vues » (identifiants déjà montrés) est mis à jour.
  function composer(c, photos, raconte, vues) {
    var d = duree(c), dispo = photosDuChapitre(c, photos, raconte);
    var max = Math.max(1, Math.floor(d / PAUSE_MIN)), voulu = Math.min(max, Math.ceil(d / PAUSE_VOULUE));
    var choix = tirer(dispo.chapitre, Math.min(max, dispo.chapitre.length), vues);
    if (choix.length < voulu) choix = choix.concat(tirer(dispo.epoque, Math.min(voulu - choix.length, dispo.epoque.length), vues));
    if (!choix.length) choix = tirer(dispo.repli, Math.min(voulu, dispo.repli.length), vues);
    // Ordre des dates ; une photo du livre sans date reste après celle qui la précède dans le livre.
    var rang = {}, repere = c.debut ? c.debut + "-00" : "";
    dispo.livre.forEach(function (p) { if (datee(p)) repere = p.date.tri; rang[p.id] = repere; });
    function cle(p) { return datee(p) ? p.date.tri : rang[p.id]; }
    choix.sort(function (a, b) { return cle(a) < cle(b) ? -1 : cle(a) > cle(b) ? 1 : dispo.livre.indexOf(a) - dispo.livre.indexOf(b); });
    return { photos: choix, pas: Math.min(PAUSE_MAX, d / Math.max(1, choix.length)) };
  }

  window.RECIT = { chapitres: chapitres, narratrice: narratrice, photosDuChapitre: photosDuChapitre, composer: composer, duree: duree };
})();
