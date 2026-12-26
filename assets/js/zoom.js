/* Le zoom à deux doigts n'agrandit que les photos (demande de Samuel, 26/12/2026) : les boutons, les menus et les
   textes gardent leur taille (A− et A+ règlent celle des textes). Écarter deux doigts sur une photo l'agrandit
   par-dessus la page ; elle reste agrandie, un doigt la déplace, deux touchers rapides l'agrandissent ou la remettent
   entière. La pincer, « Fermer », Retour ou Échap la referment. Même geste au pavé tactile d'un ordinateur.
   Chargé par theme.js sur toutes les pages. Les touches Ctrl/Cmd avec + et −, et Ctrl avec la molette, restent au navigateur. */
(function () {
  "use strict";
  if (window.ZOOM_PHOTO) return;

  var v = null;            // la photo agrandie : { boite, img, largeur, hauteur, x, y, k, posee, … }
  var geste = null;        // le geste en cours : { pince, x, y, ecart, x0, y0, k0, bouge }
  var doigts = false;      // écran tactile : les événements « gesture… » de Safari y doublent les « touch… »
  var dernierToucher = null, finMolette = null, ctrl = false, etape = null;

  // ---------------------------------------------------------------- quelle photo sous les doigts ?

  function estPhoto(n) {
    return n.tagName === "IMG" && n.naturalWidth > 0 && n.getBoundingClientRect().width >= 40 && !n.classList.contains("raconte__fond")
      && getComputedStyle(n.parentElement).opacity !== "0";   // livre raconté : la photo d'avant reste là, invisible
  }
  // La photo peut être sous un voile, un titre ou un lien de la même carte, mais pas sous la barre ou un panneau posé dessus
  function photoA(x, y) {
    var pile = document.elementsFromPoint(x, y), n = pile[0];
    for (var i = 0; n && i < 6 && !/^(HTML|BODY|MAIN|DIALOG)$/.test(n.tagName); i++, n = n.parentElement) {
      for (var j = 0; j < pile.length; j++) if (n.contains(pile[j]) && estPhoto(pile[j])) return pile[j];
      if (n.classList.contains("fiche__image")) {   // les marges autour d'une photo ouverte comptent aussi
        var img = n.querySelector("img");
        return img && estPhoto(img) ? img : null;
      }
    }
    return null;
  }

  // Place de la photo entière à l'écran, même quand la page n'en montre qu'une partie (« object-fit: cover »)
  function placeEntiere(img) {
    var r = img.getBoundingClientRect(), s = getComputedStyle(img), nl = img.naturalWidth, nh = img.naturalHeight;
    if (s.objectFit !== "cover" && s.objectFit !== "contain") return { x: r.left, y: r.top, l: r.width, h: r.height };
    var e = Math[s.objectFit === "cover" ? "max" : "min"](r.width / nl, r.height / nh);
    var p = s.objectPosition.split(" ").map(function (t) { return /%$/.test(t) ? parseFloat(t) / 100 : 0.5; });
    return { x: r.left + (r.width - nl * e) * p[0], y: r.top + (r.height - nh * e) * (p.length > 1 ? p[1] : 0.5), l: nl * e, h: nh * e };
  }

  // Une miniature laisse place à la grande image dès qu'elle est chargée
  function grande(img) {
    var a = img.closest("a[href]"), src = img.currentSrc || img.src;
    if (a && a.origin === location.origin && /\.(jpe?g|png|webp)$/i.test(a.pathname)) return a.href;
    return src.replace("/images/miniatures/", "/images/web/");
  }

  // ---------------------------------------------------------------- la photo agrandie

  function ouvrir(img) {
    var place = placeEntiere(img), boite = document.createElement("div"), copie = document.createElement("img"), bouton = document.createElement("button");
    boite.className = "zoom-photo";
    boite.setAttribute("role", "dialog");
    boite.setAttribute("aria-modal", "true");
    boite.setAttribute("aria-label", "Photo agrandie");
    copie.src = img.currentSrc || img.src;
    copie.alt = img.alt;
    copie.draggable = false;
    copie.style.width = place.l + "px";
    copie.style.height = place.h + "px";
    bouton.type = "button";
    bouton.className = "bouton zoom-photo__fermer";
    bouton.textContent = "Fermer";
    bouton.addEventListener("click", fermer);
    boite.appendChild(copie);
    boite.appendChild(bouton);
    // Dans la fenêtre ouverte s'il y en a une : posée ailleurs, elle resterait dessous
    (document.fullscreenElement || img.closest("dialog") || document.body).appendChild(boite);
    v = { boite: boite, img: copie, bouton: bouton, largeur: place.l, hauteur: place.h, x: place.x, y: place.y, k: 1, depart: place, posee: false, focus: document.activeElement };
    placer();
    var src = grande(img);
    if (src !== copie.src) {
      var im = new Image();
      im.onload = function () { copie.src = src; };
      im.src = src;
    }
    boite.offsetWidth;   // eslint-disable-line no-unused-expressions -- le fond apparaît en fondu
    boite.classList.add("zoom-photo--visible");
  }

  function placer(doux) {
    v.img.classList.toggle("doux", !!doux);
    v.img.style.transform = "translate(" + v.x + "px," + v.y + "px) scale(" + v.k + ")";
  }
  function entiere() { return Math.min(window.innerWidth / v.largeur, window.innerHeight / v.hauteur); }
  function plafond() { return Math.max(entiere() * 5, 2 * v.img.naturalWidth / v.largeur); }

  // Agrandir en gardant sous (cx, cy) le point de la photo qui se trouvait en (dx, dy)
  function agrandir(k, cx, cy, d) {
    d = d || { x: cx, y: cy, x0: v.x, y0: v.y, k0: v.k };
    v.k = Math.min(k, plafond() * 1.2);
    v.x = cx - (d.x - d.x0) / d.k0 * v.k;
    v.y = cy - (d.y - d.y0) / d.k0 * v.k;
  }
  function borner(p, taille, ecran) { return taille <= ecran ? (ecran - taille) / 2 : Math.min(0, Math.max(ecran - taille, p)); }
  function recaler(doux) {
    var k = Math.min(plafond(), Math.max(entiere(), v.k));
    if (k !== v.k) agrandir(k, window.innerWidth / 2, window.innerHeight / 2);
    v.x = borner(v.x, v.largeur * v.k, window.innerWidth);
    v.y = borner(v.y, v.hauteur * v.k, window.innerHeight);
    placer(doux);
  }

  // Fin d'un geste : trop peu agrandie, la photo retourne à sa place ; sinon elle reste, et Retour la refermera
  function finir() {
    if (!v) return;
    if (v.k < (v.posee ? entiere() * 0.9 : 1.05)) { fermer(); return; }
    recaler(true);
    if (v.posee) return;
    v.posee = true;
    v.boite.classList.add("zoom-photo--posee");
    v.bouton.focus({ preventScroll: true });
    if (window.SITE && window.SITE.fenetre) {
      etape = etape || window.SITE.fenetre("zoom", { ouverte: function () { return !!v; }, fermer: fermer });
      etape.ouvrir();
    }
  }

  function fermer() {
    if (!v) return;
    var f = v;
    f.x = f.depart.x; f.y = f.depart.y; f.k = 1;
    placer(true);
    v = null;
    geste = null;
    f.boite.classList.remove("zoom-photo--visible", "zoom-photo--posee");
    f.boite.classList.add("zoom-photo--sortie");
    setTimeout(function () { f.boite.remove(); }, 220);
    if (f.focus && f.focus.focus) f.focus.focus({ preventScroll: true });
    if (f.posee && etape) etape.fermee();
  }

  // ---------------------------------------------------------------- les doigts

  function mesurer(t) {
    var a = t[0], b = t[1];
    return b ? { pince: true, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, ecart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 }
      : { pince: false, x: a.clientX, y: a.clientY };
  }
  function commencer(t) {
    geste = mesurer(t);
    geste.x0 = v.x; geste.y0 = v.y; geste.k0 = v.k;
  }
  function surFermer(e) { return !!(v && v.bouton.contains(e.target)); }
  // La page dessous ne reçoit rien : ni balayage vers la photo suivante, ni lien suivi
  function garder(e) {
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
  }

  document.addEventListener("touchstart", function (e) {
    doigts = true;
    if (surFermer(e) && e.touches.length === 1) return;
    if (!v) {
      if (e.touches.length !== 2) return;
      var m = mesurer(e.touches), a = e.touches[0], b = e.touches[1];
      var img = photoA(m.x, m.y) || photoA(a.clientX, a.clientY) || photoA(b.clientX, b.clientY);
      if (!img) return;
      ouvrir(img);
    }
    var bouge = !!geste || e.touches.length > 1;
    commencer(e.touches);
    geste.bouge = bouge;
    e.stopPropagation();
  }, { capture: true, passive: true });

  document.addEventListener("touchmove", function (e) {
    if (!v || !geste) {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();   // deux doigts ailleurs que sur une photo : rien ne s'agrandit
      return;
    }
    garder(e);
    var m = mesurer(e.touches);
    if (m.pince !== geste.pince) { commencer(e.touches); geste.bouge = true; return; }
    if (Math.abs(m.x - geste.x) + Math.abs(m.y - geste.y) > 8) geste.bouge = true;
    if (m.pince) agrandir(geste.k0 * m.ecart / geste.ecart, m.x, m.y, geste);
    else if (geste.bouge) { v.x = geste.x0 + m.x - geste.x; v.y = geste.y0 + m.y - geste.y; }
    placer();
  }, { capture: true, passive: false });

  function lever(e) {
    if (!v || !geste) return;
    garder(e);
    if (e.touches.length) { commencer(e.touches); geste.bouge = true; return; }
    var g = geste;
    geste = null;
    if (g.bouge || e.type === "touchcancel") { dernierToucher = null; finir(); return; }
    var t = Date.now();
    if (dernierToucher && t - dernierToucher.t < 320 && Math.abs(g.x - dernierToucher.x) + Math.abs(g.y - dernierToucher.y) < 50) {
      dernierToucher = null;
      basculer(g.x, g.y);
    } else dernierToucher = { t: t, x: g.x, y: g.y };
  }
  document.addEventListener("touchend", lever, { capture: true, passive: false });
  document.addEventListener("touchcancel", lever, { capture: true, passive: false });

  function basculer(x, y) {
    agrandir(v.k > entiere() * 1.2 ? entiere() : entiere() * 2.5, x, y);
    recaler(true);
  }

  // ---------------------------------------------------------------- Safari, pavé tactile et souris

  // Safari n'écoute pas « user-scalable=no » : seul ce refus y bloque le zoom de la page. Sur Mac, ce sont aussi les seuls signaux du pavé tactile.
  ["gesturestart", "gesturechange", "gestureend"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      e.preventDefault();
      if (doigts) return;
      if (type === "gesturestart") {
        var img = !v && photoA(e.clientX, e.clientY);
        if (img) ouvrir(img);
        if (v) geste = { x: e.clientX, y: e.clientY, x0: v.x, y0: v.y, k0: v.k };
      } else if (v && geste) {
        if (type === "gestureend") { geste = null; finir(); return; }
        agrandir(geste.k0 * e.scale, geste.x, geste.y, geste);
        placer();
      }
    }, { capture: true, passive: false });
  });

  // Ailleurs, le pavé tactile envoie une molette avec « Ctrl » sans que la touche soit enfoncée
  document.addEventListener("wheel", function (e) {
    if (!v) {
      if (!e.ctrlKey || ctrl) return;
      e.preventDefault();
      var img = e.deltaY < 0 && photoA(e.clientX, e.clientY);
      if (!img) return;
      ouvrir(img);
    }
    garder(e);
    var pas = e.deltaMode ? 16 : 1;
    if (e.ctrlKey) agrandir(v.k * Math.exp(-Math.max(-50, Math.min(50, e.deltaY * pas)) * 0.01), e.clientX, e.clientY);
    else { v.x -= e.deltaX * pas; v.y -= e.deltaY * pas; }
    placer();
    clearTimeout(finMolette);
    finMolette = setTimeout(finir, 180);
  }, { capture: true, passive: false });

  document.addEventListener("mousedown", function (e) {
    if (!v || e.button || surFermer(e)) return;
    garder(e);
    geste = { souris: true, x: e.clientX, y: e.clientY, x0: v.x, y0: v.y };
  }, true);
  document.addEventListener("mousemove", function (e) {
    if (!v || !geste || !geste.souris) return;
    v.x = geste.x0 + e.clientX - geste.x;
    v.y = geste.y0 + e.clientY - geste.y;
    placer();
  }, true);
  document.addEventListener("mouseup", function () {
    if (!v || !geste || !geste.souris) return;
    geste = null;
    finir();
  }, true);
  document.addEventListener("dblclick", function (e) { if (v && !surFermer(e)) { garder(e); basculer(e.clientX, e.clientY); } }, true);
  // Toucher la photo agrandie ne doit ni refermer ni changer la fiche qui est dessous
  document.addEventListener("click", function (e) { if (v && !surFermer(e) && v.boite.contains(e.target)) garder(e); }, true);

  window.addEventListener("keydown", function (e) {
    if (e.key === "Control") ctrl = true;
    if (!v) return;
    if (e.key === "Escape") { garder(e); fermer(); }
    else if (e.key === "Tab") garder(e);   // un seul bouton : « Fermer »
    else if (/^(Arrow|Page|Home|End)/.test(e.key)) garder(e);
  }, true);
  window.addEventListener("keyup", function (e) { if (e.key === "Control") ctrl = false; }, true);
  window.addEventListener("blur", function () { ctrl = false; });
  window.addEventListener("resize", function () { if (v && v.posee && !geste) recaler(); });

  window.ZOOM_PHOTO = { ouvert: function () { return !!v; } };
})();
