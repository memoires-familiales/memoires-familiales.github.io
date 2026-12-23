/* QR code d'une adresse courte, dessiné sur la télé sans aucun service extérieur (norme ISO/IEC 18004).
   Octets, correction d'erreurs M, versions 1 à 6 : 106 caractères au plus. QR.matrice(texte) → tableau de lignes de 0 et 1. */
(function () {
  "use strict";
  // [mots de données, mots de correction par bloc, nombre de blocs] par version
  var VERSIONS = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [64, 18, 2], [86, 24, 2], [108, 16, 4]];
  var EXP = [], LOG = [];
  for (var x = 1, i = 0; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x * 2 ^ (x > 127 ? 285 : 0); }
  function fois(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }

  function correction(bloc, n) {   // reste de la division polynomiale (Reed-Solomon)
    var g = [1], i, j;
    for (i = 0; i < n; i++) { g.push(0); for (j = g.length - 1; j > 0; j--) g[j] ^= fois(g[j - 1], EXP[i]); }
    var r = bloc.concat(new Array(n).fill(0));
    for (i = 0; i < bloc.length; i++) { var c = r[i]; if (c) for (j = 1; j <= n; j++) r[i + j] ^= fois(g[j], c); }
    return r.slice(bloc.length);
  }

  function mots(octets, v) {
    var d = VERSIONS[v], bits = "0100" + octets.length.toString(2).padStart(8, "0"), l = [], blocs = [], codes = [], sortie = [], i, k;
    octets.forEach(function (o) { bits += o.toString(2).padStart(8, "0"); });
    bits += "0000".slice(0, d[0] * 8 - bits.length);
    while (bits.length % 8) bits += "0";
    for (i = 0; i < bits.length; i += 8) l.push(parseInt(bits.slice(i, i + 8), 2));
    for (i = 0; l.length < d[0]; i++) l.push(i % 2 ? 17 : 236);
    var taille = d[0] / d[2];      // jusqu'à la version 6, tous les blocs ont la même taille
    for (k = 0; k < d[2]; k++) { blocs.push(l.slice(k * taille, (k + 1) * taille)); codes.push(correction(blocs[k], d[1])); }
    for (i = 0; i < taille; i++) for (k = 0; k < d[2]; k++) sortie.push(blocs[k][i]);
    for (i = 0; i < d[1]; i++) for (k = 0; k < d[2]; k++) sortie.push(codes[k][i]);
    return sortie;
  }

  var MASQUES = [function (l, c) { return (l + c) % 2; }, function (l) { return l % 2; }, function (l, c) { return c % 3; }, function (l, c) { return (l + c) % 3; },
    function (l, c) { return (Math.floor(l / 2) + Math.floor(c / 3)) % 2; }, function (l, c) { return l * c % 2 + l * c % 3; },
    function (l, c) { return (l * c % 2 + l * c % 3) % 2; }, function (l, c) { return ((l + c) % 2 + l * c % 3) % 2; }];

  function dessiner(donnees, v, masque) {
    var n = 17 + 4 * v, m = Array.from({ length: n }, function () { return new Array(n).fill(null); }), i, j;
    function repere(l0, c0) {
      for (var l = -1; l < 8; l++) for (var c = -1; c < 8; c++) if (m[l0 + l] && c0 + c >= 0 && c0 + c < n) {
        var bord = Math.max(Math.abs(l - 3), Math.abs(c - 3));
        m[l0 + l][c0 + c] = bord === 2 || bord === 4 ? 0 : 1;
      }
    }
    repere(0, 0); repere(0, n - 7); repere(n - 7, 0);
    if (v > 1) for (i = -2; i < 3; i++) for (j = -2; j < 3; j++) m[n - 7 + i][n - 7 + j] = Math.max(Math.abs(i), Math.abs(j)) === 1 ? 0 : 1;
    for (i = 8; i < n - 8; i++) m[6][i] = m[i][6] = 1 - i % 2;
    // Format : correction M (00) et masque, protégés par un code BCH
    var f = masque << 10;
    for (i = 14; i > 9; i--) if (f >> i & 1) f ^= 1335 << i - 10;
    f = (masque << 10 | f) ^ 21522;
    for (i = 0; i < 15; i++) {
      var b = f >> i & 1;
      m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = b;
      m[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = b;
    }
    m[n - 8][8] = 1;
    var bits = donnees.map(function (o) { return o.toString(2).padStart(8, "0"); }).join(""), k = 0;
    for (var c = n - 1, monte = true; c > 0; c -= 2, monte = !monte) {
      if (c === 6) c--;
      for (i = 0; i < n; i++) for (j = 0; j < 2; j++) {
        var l = monte ? n - 1 - i : i;
        if (m[l][c - j] === null) m[l][c - j] = (bits[k++] === "1" ? 1 : 0) ^ (MASQUES[masque](l, c - j) ? 0 : 1);
      }
    }
    return m;
  }

  // Un bon masque évite les grandes plages unies et les faux repères.
  function defauts(m) {
    var n = m.length, total = 0, noirs = 0;
    function suite(s) {
      (s.match(/0{5,}|1{5,}/g) || []).forEach(function (x) { total += x.length - 2; });
      ["10111010000", "00001011101"].forEach(function (p) { for (var i = s.indexOf(p); i >= 0; i = s.indexOf(p, i + 1)) total += 40; });
    }
    for (var l = 0; l < n; l++) {
      suite(m[l].join("")); suite(m.map(function (x) { return x[l]; }).join(""));
      for (var c = 0; c < n; c++) {
        noirs += m[l][c];
        if (l && c && m[l][c] === m[l - 1][c] && m[l][c] === m[l][c - 1] && m[l][c] === m[l - 1][c - 1]) total += 3;
      }
    }
    return total + Math.floor(Math.abs(noirs * 20 / (n * n) - 10)) * 10;
  }

  function matrice(texte) {
    var octets = Array.from(new TextEncoder().encode(texte)), v = 1;
    while (VERSIONS[v] && VERSIONS[v][0] < octets.length + 2) v++;
    if (!VERSIONS[v]) throw new Error("Texte trop long pour ce QR code");
    var d = mots(octets, v), meilleur = null, note = Infinity;
    MASQUES.forEach(function (_, k) { var m = dessiner(d, v, k), p = defauts(m); if (p < note) { note = p; meilleur = m; } });
    return meilleur;
  }

  // Noir sur blanc avec sa marge de 4 cases, en points entiers : net sur l'écran de la télé.
  function toile(texte, taille) {
    var m = matrice(texte), n = m.length + 8, pas = Math.floor(taille / n), t = document.createElement("canvas"), c = t.getContext("2d");
    t.width = t.height = n * pas;
    c.fillStyle = "#fff"; c.fillRect(0, 0, t.width, t.height); c.fillStyle = "#000";
    m.forEach(function (l, i) { l.forEach(function (x, j) { if (x) c.fillRect((j + 4) * pas, (i + 4) * pas, pas, pas); }); });
    return t;
  }
  (typeof window === "undefined" ? globalThis : window).QR = { matrice: matrice, toile: toile };
})();
