/* edding – Montagsmaler, Zeichenfläche. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/montagsmaler/). Auch Krakelkette lädt diese Datei.

   Alle Geräte zeichnen auf 800 × 600 Punkten, angezeigt wird in jeder Größe. So trifft der Fülleimer überall dieselbe Fläche.
   Eine Zeichnung ist eine Liste von Befehlen (gleich in api/montagsmaler.php, mm_ops):
     ["l", Farbe, Dicke, [x, y, …]] neuer Strich   ["+", [x, y, …]] Strich geht weiter   ["f", Farbe, x, y] füllen
     ["u"] letzten Schritt zurücknehmen            ["x"] leeren (lässt sich auch zurücknehmen)

   var m = MALER.neu(canvas);  m.alle(befehle) sofort zeichnen;  m.spiel(befehle[, ms]) nachzeichnen, als sähe man zu;  m.leer()
   m.stift({farbe, dicke, art}) + m.an(true): selbst zeichnen;  m.holen() -> neue Befehle seit dem letzten Aufruf;  m.png() */
var MALER = (function (w, d) {
  "use strict";
  var B = 800, H = 600, TAKT = 900;      // in etwa dieser Zeit (ms) werden angekommene Striche nachgezeichnet: so lange dauert es bis zur nächsten Abfrage
  var FARBE = [["Schwarz", "#111111"], ["Weiß", "#ffffff"], ["Rot", "#e0483e"], ["Orange", "#ee7a22"], ["Gelb", "#f4c430"], ["Grün", "#43b047"],
    ["Hellblau", "#29a0c6"], ["Blau", "#3a6fe0"], ["Lila", "#8e5bd1"], ["Pink", "#d14f9c"], ["Braun", "#795548"], ["Grau", "#9e9e9e"]];
  var DICKE = [["Fein", 4], ["Mittel", 9], ["Dick", 18], ["Marker", 36]];
  var RGB = FARBE.map(function (f) { return [parseInt(f[1].substr(1, 2), 16), parseInt(f[1].substr(3, 2), 16), parseInt(f[1].substr(5, 2), 16)]; });
  var raf = w.requestAnimationFrame || function (f) { return setTimeout(f, 16); };

  function flaeche() { var c = d.createElement("canvas"); c.width = B; c.height = H; return c; }
  function stiftAn(x, s) { x.strokeStyle = x.fillStyle = FARBE[s.c][1]; x.lineWidth = s.w; x.lineCap = x.lineJoin = "round"; }
  /* Strich zeichnen: von Anfang an (k = -1) oder nur ab Punkt k (Stelle in p). Jedes Stück für sich: dann ist das Bild bis auf den Punkt gleich, egal ob der Strich
     live, nachgezeichnet oder nach „Rückgängig“ in einem Rutsch entsteht (sonst liefe der Fülleimer womöglich woanders hin). */
  function strich(x, s, k) {
    var p = s.p, i;
    stiftAn(x, s);
    if (k < 0) { k = 0; x.beginPath(); x.arc(p[0], p[1], s.w / 2, 0, Math.PI * 2); x.fill(); }
    for (i = k + 2; i < p.length; i += 2) { x.beginPath(); x.moveTo(p[i - 2], p[i - 1]); x.lineTo(p[i], p[i + 1]); x.stroke(); }
  }
  /* Fläche füllen: alles, was mit (px, py) zusammenhängt und dieselbe Farbe hat, dazu die geglätteten Ränder der Striche */
  function fuellen(x, c, px, py) {
    var im = x.getImageData(0, 0, B, H), a = im.data, m = new Uint8Array(B * H), f = RGB[c], s = py * B + px, r = a[s * 4], g = a[s * 4 + 1], b = a[s * 4 + 2], st = [px, py], T = 28, i, j, l, e, y, o, u, k, rand, n;
    if (Math.abs(r - f[0]) + Math.abs(g - f[1]) + Math.abs(b - f[2]) < 6) { return false; }
    function gleich(q) { q *= 4; return Math.abs(a[q] - r) <= T && Math.abs(a[q + 1] - g) <= T && Math.abs(a[q + 2] - b) <= T; }
    while (st.length) {
      y = st.pop(); i = st.pop(); o = y * B;
      if (m[o + i]) { continue; }
      l = i; while (l > 0 && !m[o + l - 1] && gleich(o + l - 1)) { l--; }
      e = i; while (e < B - 1 && !m[o + e + 1] && gleich(o + e + 1)) { e++; }
      for (j = l; j <= e; j++) { m[o + j] = 1; }
      for (k = -1; k <= 1; k += 2) {
        if (y + k < 0 || y + k >= H) { continue; }
        u = o + k * B; n = false;
        for (j = l; j <= e; j++) { if (!m[u + j] && gleich(u + j)) { if (!n) { st.push(j, y + k); n = true; } } else { n = false; } }
      }
    }
    /* Zwei Punkte weit in die weichen Ränder hinein, aber nie in eine gemalte Farbe. Ein Randpunkt zwischen Schwarz und Weiß kann zufällig genau
       Grau sein: deshalb zählt eine Farbe erst, wenn mindestens zwei Nachbarpunkte sie auch haben. */
    function wie(q, z) { q *= 4; return Math.abs(a[q] - RGB[z][0]) + Math.abs(a[q + 1] - RGB[z][1]) + Math.abs(a[q + 2] - RGB[z][2]) < 10; }
    function rein(q) {
      for (var z = 0; z < 12; z++) {
        if (wie(q, z)) { return (q % B > 0 && wie(q - 1, z) ? 1 : 0) + (q % B < B - 1 && wie(q + 1, z) ? 1 : 0) + (q >= B && wie(q - B, z) ? 1 : 0) + (q < B * (H - 1) && wie(q + B, z) ? 1 : 0) > 1; }
      }
      return false;
    }
    for (k = 0; k < 2; k++) {
      rand = [];
      for (y = 0; y < H; y++) {
        for (i = 0, o = y * B; i < B; i++, o++) {
          if (!m[o] && ((i > 0 && m[o - 1] === 1) || (i < B - 1 && m[o + 1] === 1) || (y > 0 && m[o - B] === 1) || (y < H - 1 && m[o + B] === 1)) && !rein(o)) { rand.push(o); }
        }
      }
      for (j = 0; j < rand.length; j++) { m[rand[j]] = 1; }
    }
    for (i = 0; i < m.length; i++) { if (m[i]) { o = i * 4; a[o] = f[0]; a[o + 1] = f[1]; a[o + 2] = f[2]; a[o + 3] = 255; } }
    x.putImageData(im, 0, 0);
    return true;
  }

  function neu(cv) {
    cv.width = B; cv.height = H;
    var x = cv.getContext("2d", { willReadFrequently: true }) || cv.getContext("2d");
    var schritte = [], cur = null;            // Schritt = {t: "l", c, w, p} | {t: "f", c, x, y} | {t: "x"}
    var halt = null, haltN = 0;               // Zwischenbild nach haltN Schritten, damit „Rückgängig“ nicht alles neu zeichnen muss
    var warte = [], rest = 0, tempo = 0, laeuft = false, zuletzt = 0;
    var aktiv = false, stift = { farbe: 0, dicke: 1, art: "stift" }, neue = [], zieht = null, ton = null, M = {};

    function weiss() { x.fillStyle = "#ffffff"; x.fillRect(0, 0, B, H); }
    function mal(s) { if (s.t === "x") { weiss(); } else if (s.t === "f") { fuellen(x, s.c, s.x, s.y); } else { strich(x, s, -1); } }
    function merken() {
      if (schritte.length - haltN < 12) { return; }
      if (!halt) { halt = flaeche(); }
      halt.getContext("2d").drawImage(cv, 0, 0); haltN = schritte.length;
    }
    function dazu(s) { merken(); schritte.push(s); }
    function zurueck() {
      if (!schritte.length) { return; }
      schritte.pop(); cur = null;
      if (haltN > schritte.length) { haltN = 0; }
      weiss(); if (haltN) { x.drawImage(halt, 0, 0); }
      for (var i = haltN; i < schritte.length; i++) { mal(schritte[i]); }
    }
    /* einen Befehl ausführen */
    function tu(o) {
      var n;
      if (o[0] === "l") { cur = { t: "l", c: o[1], w: o[2], p: o[3].slice() }; if (!cur.p.length) { cur = null; return; } dazu(cur); strich(x, cur, -1); }
      else if (o[0] === "+") { if (cur && o[1].length) { n = cur.p.length; cur.p = cur.p.concat(o[1]); strich(x, cur, n - 2); } }
      else if (o[0] === "f") { cur = null; dazu({ t: "f", c: o[1], x: o[2], y: o[3] }); fuellen(x, o[1], o[2], o[3]); }
      else if (o[0] === "u") { zurueck(); }
      else if (o[0] === "x") { cur = null; dazu({ t: "x" }); weiss(); }
    }
    /* Nachzeichnen: lange Striche in Stücke teilen und gleichmäßig über die Zeit bis zur nächsten Abfrage verteilen */
    function lauf() {
      var t = +new Date(), dt = Math.min(200, t - zuletzt), n;
      zuletzt = t;
      if (!warte.length) { laeuft = false; if (M.ruhe) { M.ruhe(); } return; }
      rest += tempo * dt; n = Math.floor(rest); rest -= n;
      while (n-- > 0 && warte.length) { tu(warte.shift()); }
      raf(lauf);
    }
    function stuecke(ops) {
      var o = [], i, k, p;
      for (i = 0; i < ops.length; i++) {
        p = ops[i][0] === "l" ? ops[i][3] : ops[i][0] === "+" ? ops[i][1] : null;
        if (!p) { o.push(ops[i]); continue; }
        k = 0; if (ops[i][0] === "l") { o.push(["l", ops[i][1], ops[i][2], p.slice(0, 2)]); k = 2; }
        for (; k < p.length; k += 2) { o.push(["+", [p[k], p[k + 1]]]); }
      }
      return o;
    }
    M.leer = function () { schritte = []; cur = null; haltN = 0; warte = []; neue = []; zieht = null; if (ton) { ton.stop(); ton = null; } weiss(); };
    M.alle = function (ops) { for (var i = 0; i < ops.length; i++) { tu(ops[i]); } };
    M.fertig = function () { var a = warte; warte = []; M.alle(a); };
    M.spiel = function (ops, ms) {
      if (!ops.length) { return; }
      if (d.hidden) { M.fertig(); M.alle(ops); return; }                 // im Hintergrund läuft kein Bildtakt
      warte = warte.concat(stuecke(ops)); tempo = warte.length / (ms || TAKT);
      if (!laeuft) { laeuft = true; zuletzt = +new Date(); rest = 1; raf(lauf); }
    };
    M.png = function () { return cv.toDataURL("image/png"); };
    M.leere = function () { return !schritte.length || schritte[schritte.length - 1].t === "x"; };

    /* ---------- selbst zeichnen ---------- */
    function ort(e) { var r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * B), Math.round((e.clientY - r.top) / r.height * H)]; }
    function melde(o) { neue.push(o); tu(o); if (M.gemalt) { M.gemalt(); } }
    function ab(e) {
      var p = ort(e);
      if (stift.art === "eimer") { if (p[0] >= 0 && p[1] >= 0 && p[0] < B && p[1] < H) { melde(["f", stift.farbe, p[0], p[1]]); if (w.SND) { w.SND.play("tropfen"); } } return; }
      zieht = p; ruhe();
      if (w.SND && w.SND.pen) { ton = w.SND.pen(stift.art === "radierer" ? "radierer" : ["fein", "mittel", "dick", "marker"][stift.dicke]); ton.x = e.clientX; ton.y = e.clientY; ton.t = +new Date(); }
      melde(["l", stift.art === "radierer" ? 1 : stift.farbe, stift.art === "radierer" ? DICKE[stift.dicke][1] * 2 + 8 : DICKE[stift.dicke][1], p]);
    }
    function zu(e) {
      if (!zieht) { return; }
      var p = ort(e), dx = p[0] - zieht[0], dy = p[1] - zieht[1], o = neue[neue.length - 1], n, t;
      if (dx * dx + dy * dy < 9) { return; }
      zieht = p; n = cur ? cur.p.length : 0;
      /* an den letzten, noch nicht abgeholten Befehl anhängen */
      if (o && (o[0] === "l" || o[0] === "+") && (t = o[0] === "l" ? o[3] : o[1]).length < 1000) { t.push(p[0], p[1]); } else { neue.push(["+", [p[0], p[1]]]); }
      if (cur) { cur.p.push(p[0], p[1]); strich(x, cur, n - 2); }
      if (M.gemalt) { M.gemalt(); }
    }
    function geraeusch(e) { if (!ton) { return; } var t = +new Date(), dt = Math.max(1, t - ton.t); ton.move(Math.sqrt(Math.pow(e.clientX - ton.x, 2) + Math.pow(e.clientY - ton.y, 2)) / dt); ton.x = e.clientX; ton.y = e.clientY; ton.t = t; }
    function ruhe() { if (ton) { ton.stop(); ton = null; } }
    function los() { zieht = null; ruhe(); }
    function lauscht(namen) {
      cv.addEventListener(namen[0], function (e) {
        if (!aktiv || e.button > 0 || zieht) { return; }
        e.preventDefault();
        try { if (cv.setPointerCapture) { cv.setPointerCapture(e.pointerId); } else if (cv.msSetPointerCapture) { cv.msSetPointerCapture(e.pointerId); } } catch (z) {}
        cv._finger = e.pointerId; ab(e);
      }, false);
      cv.addEventListener(namen[1], function (e) {
        if (!zieht || e.pointerId !== cv._finger) { return; }
        e.preventDefault();
        var a = e.getCoalescedEvents ? e.getCoalescedEvents() : [], i;
        if (!a.length) { a = [e]; }
        for (i = 0; i < a.length; i++) { zu(a[i]); }
        geraeusch(e);
      }, false);
      cv.addEventListener(namen[2], function (e) { if (e.pointerId === cv._finger) { los(); } }, false);
      cv.addEventListener(namen[3], function (e) { if (e.pointerId === cv._finger) { los(); } }, false);
    }
    if (w.PointerEvent) { lauscht(["pointerdown", "pointermove", "pointerup", "pointercancel"]); }
    else if (w.MSPointerEvent) { lauscht(["MSPointerDown", "MSPointerMove", "MSPointerUp", "MSPointerCancel"]); }
    else {
      cv.addEventListener("touchstart", function (e) { if (aktiv) { e.preventDefault(); ab(e.touches[0]); } }, false);
      cv.addEventListener("touchmove", function (e) { if (zieht) { e.preventDefault(); zu(e.touches[0]); } }, false);
      cv.addEventListener("touchend", los, false);
      cv.addEventListener("mousedown", function (e) { if (aktiv) { e.preventDefault(); ab(e); } }, false);
      cv.addEventListener("mousemove", function (e) { zu(e); }, false);
      d.addEventListener("mouseup", los, false);
    }
    M.an = function (ja) { aktiv = !!ja; if (!ja) { los(); } cv.style.touchAction = cv.style.msTouchAction = ja ? "none" : ""; cv.style.cursor = ja ? "crosshair" : ""; };
    M.stift = function (s) { for (var k in s) { if (Object.prototype.hasOwnProperty.call(s, k)) { stift[k] = s[k]; } } return stift; };
    M.zurueck = function () { if (schritte.length) { los(); melde(["u"]); } };
    M.wisch = function () { if (!M.leere()) { los(); melde(["x"]); } };
    M.holen = function () { var a = neue; neue = []; return a; };
    M.offen = function () { return neue.length; };
    M.schritte = function () { return schritte; };
    M.wartet = function () { return warte.length; };
    M.stopp = function () { M.an(false); warte = []; };
    weiss();
    return M;
  }
  /* Zeichnung einmal in ein beliebig großes Canvas malen (Galerie) */
  function klein(cv, ops) { var c = flaeche(), m = neu(c); m.alle(ops); cv.getContext("2d").drawImage(c, 0, 0, cv.width, cv.height); return c; }

  return { neu: neu, klein: klein, FARBE: FARBE, DICKE: DICKE, B: B, H: H };
})(window, document);
