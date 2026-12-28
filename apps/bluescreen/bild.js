/* edding – Bluescreen: Zeichnen. Boden, Wände, Möbel, Türen, Figuren. Alles auf Canvas, reines ES5 (auch IE11). s = Pixel je Feld.
   Identische Kopie in systemtools-web und WP-web.apps. */
var BILD = (function (K) {
  "use strict";
  var FARBE = [["Rot", "#d8423c"], ["Blau", "#3f74d8"], ["Grün", "#3f9a4c"], ["Gelb", "#e9bd35"], ["Orange", "#e88032"], ["Lila", "#9058c4"], ["Türkis", "#35b3ab"], ["Rosa", "#e983ac"], ["Weiß", "#e6e3dc"], ["Braun", "#94653f"]];
  var FONT = "Sora,'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif";

  function hell(hex, f) {                          // f < 0 dunkler, f > 0 heller
    var n = parseInt(hex.slice(1), 16), a = [n >> 16, n >> 8 & 255, n & 255], i, o = "#", v;
    for (i = 0; i < 3; i++) { v = Math.round(f < 0 ? a[i] * (1 + f) : a[i] + (255 - a[i]) * f); o += (v < 16 ? "0" : "") + v.toString(16); }
    return o;
  }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function box(c, f, x, y, w, h, r) { c.fillStyle = f; if (r) { rr(c, x, y, w, h, r); c.fill(); } else { c.fillRect(x, y, w, h); } }
  function ell(c, f, x, y, a, b) { c.save(); c.translate(x, y); c.scale(1, b / a); c.beginPath(); c.arc(0, 0, a, 0, Math.PI * 2); c.restore(); c.fillStyle = f; c.fill(); }
  function strich(c, f, b, p) { var i; c.strokeStyle = f; c.lineWidth = b; c.beginPath(); c.moveTo(p[0], p[1]); for (i = 2; i < p.length; i += 2) { c.lineTo(p[i], p[i + 1]); } c.stroke(); }
  function rnd(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }   // fester „Zufall“

  /* ---------- Boden und Wände (einmal gezeichnet) ---------- */
  var WAND = { oben: "#2a2338", kante: "#4a3f60", front: "#6a5b86", front2: "#584a72", sockel: "#352c47" };
  function boden(s) {
    var cv = document.createElement("canvas"), c, i, j, r, q, x, y, g;
    cv.width = Math.ceil(K.W * s); cv.height = Math.ceil(K.H * s); c = cv.getContext("2d"); c.scale(s, s);
    box(c, "#171221", 0, 0, K.W, K.H);
    for (j = 0; j < K.H; j++) { for (i = 0; i < K.W; i++) {              // Wände rund um begehbare Felder
      if (K.boden(i, j)) { continue; }
      if (K.boden(i, j + 1) || K.boden(i, j - 1) || K.boden(i + 1, j) || K.boden(i - 1, j) || K.boden(i + 1, j + 1) || K.boden(i - 1, j + 1) || K.boden(i + 1, j - 1) || K.boden(i - 1, j - 1)) { box(c, WAND.oben, i, j, 1.01, 1.01); }
    } }
    for (r = 0; r < K.GANG.length; r++) { q = K.GANG[r];
      for (j = q[1]; j < q[1] + q[3]; j++) { for (i = q[0]; i < q[0] + q[2]; i++) { box(c, (i + j) % 2 ? "#57506a" : "#524b64", i, j, 1.01, 1.01); } }
    }
    for (r = 0; r < K.RAUM.length; r++) { q = K.RAUM[r]; raumboden(c, q); }
    for (j = 0; j < K.H; j++) { for (i = 0; i < K.W; i++) {              // Wandfronten und Schatten
      if (!K.boden(i, j)) { continue; }
      if (!K.boden(i, j - 1)) {
        g = c.createLinearGradient(0, j - 1, 0, j); g.addColorStop(0, WAND.front); g.addColorStop(1, WAND.front2);
        c.fillStyle = g; c.fillRect(i, j - .98, 1.01, .98); box(c, WAND.kante, i, j - 1.02, 1.01, .08); box(c, WAND.sockel, i, j - .1, 1.01, .1);
        g = c.createLinearGradient(0, j, 0, j + .5); g.addColorStop(0, "rgba(16,8,28,.42)"); g.addColorStop(1, "rgba(16,8,28,0)"); c.fillStyle = g; c.fillRect(i, j, 1.01, .5);
      }
      if (!K.boden(i - 1, j)) { box(c, "rgba(16,8,28,.22)", i, j, .16, 1.01); box(c, WAND.kante, i - .06, j, .06, 1.01); }
      if (!K.boden(i + 1, j)) { box(c, WAND.kante, i + 1, j, .06, 1.01); }
      if (!K.boden(i, j + 1)) { box(c, WAND.kante, i, j + 1, 1.01, .06); }
    } }
    wandschmuck(c);
    for (i = 0; i < K.SCHACHT.length; i++) { schacht(c, K.SCHACHT[i][0], K.SCHACHT[i][1]); }
    ventil(c, K.REP.kuehlung[1].x, K.REP.kuehlung[1].y);
    for (r = 0; r < K.RAUM.length; r++) { q = K.RAUM[r];                 // Raumname als Bodenbeschriftung
      c.save(); c.translate(q.x + q.w / 2, q.y + q.h - .62); c.scale(.02, .02); c.font = "700 32px " + FONT; c.textAlign = "center"; c.fillStyle = q.id === "kueche" ? "rgba(30,45,35,.6)" : "rgba(255,255,255,.34)"; c.fillText(q.name, 0, 12); c.restore();
    }
    return cv;
  }
  function raumboden(c, q) {
    var i, j, g;
    for (j = q.y; j < q.y + q.h; j++) { for (i = q.x; i < q.x + q.w; i++) {
      if (q.id === "leit") { box(c, q.f[0], i, j, 1.01, 1.01); }
      else if (q.id === "archiv") { box(c, q.f[j % 2], i, j, 1.01, 1.01); box(c, "rgba(0,0,0,.14)", i + ((j * 3 + i) % 2 ? .3 : .8), j, .03, 1); box(c, "rgba(0,0,0,.12)", i, j, 1.01, .03); }
      else {
        box(c, q.f[(i + j) % 2], i, j, 1.01, 1.01);
        if (q.id === "server" || q.id === "kuehl") { if (rnd(i * 7 + j * 13) > .78) { for (g = 0; g < 9; g++) { box(c, "rgba(10,20,34,.35)", i + .2 + g % 3 * .25, j + .2 + Math.floor(g / 3) * .25, .1, .1); } } box(c, "rgba(255,255,255,.05)", i, j, 1, .04); }
        if (q.id === "lager" && rnd(i * 3 + j * 17) > .86) { ell(c, "rgba(0,0,0,.09)", i + .5, j + .5, .42, .26); }
      }
    } }
    if (q.id === "leit") {                                              // Teppich mit Rand
      c.strokeStyle = "#d59a56"; c.lineWidth = .1; rr(c, q.x + .7, q.y + 1.6, q.w - 1.4, q.h - 2.4, .4); c.stroke();
      c.fillStyle = "rgba(213,154,86,.14)"; c.fill();
    }
    if (q.id === "strom" || q.id === "lager") {                          // Warnstreifen
      j = q.id === "strom" ? 15.75 : 27.6; i = q.id === "strom" ? [1.6, 4.2] : [8.7, 2.2];
      for (g = 0; g < i[1] / .4; g++) { c.fillStyle = g % 2 ? "#2c2620" : "#e2b53a"; c.fillRect(i[0] + g * .4, j, .4, .16); }
    }
    g = c.createRadialGradient(q.x + q.w / 2, q.y + q.h * .42, .5, q.x + q.w / 2, q.y + q.h * .42, q.w * .62);   // Lampe
    g.addColorStop(0, "rgba(255,240,205,.26)"); g.addColorStop(1, "rgba(20,8,40,.24)"); c.fillStyle = g; c.fillRect(q.x, q.y, q.w, q.h);
  }
  function schacht(c, x, y) {
    var k; box(c, "#1b1626", x - .55, y - .36, 1.1, .72, .1); c.strokeStyle = "#8f87a3"; c.lineWidth = .07; rr(c, x - .55, y - .36, 1.1, .72, .1); c.stroke();
    for (k = 0; k < 5; k++) { box(c, "#6f6785", x - .4 + k * .18, y - .26, .07, .52); }
  }
  function ventil(c, x, y) {                         // Kühlventil im Boden der Serverhalle
    var k; ell(c, "rgba(14,6,26,.35)", x, y + .06, .5, .34); ell(c, "#4d9db0", x, y, .46, .3); ell(c, "#2c5f6d", x, y, .36, .23); ell(c, "#e8443c", x, y - .06, .3, .19); ell(c, "#2c5f6d", x, y - .06, .2, .12);
    for (k = -1; k <= 1; k++) { strich(c, "#e8443c", .05, [x - .26, y - .06 + k * .001, x + .26, y - .06]); } strich(c, "#e8443c", .05, [x, y - .23, x, y + .11]);
  }
  /* Geschlossene Tür auf einem Feld, Ursprung = linke obere Ecke */
  function tuer(c) {
    var k; box(c, "rgba(14,6,26,.4)", 0, .9, 1, .2); box(c, "#8f98ad", 0, -.62, 1.01, 1.56); box(c, "#c3cad8", 0, -.62, 1.01, .34); box(c, "#6f788e", .485, -.28, .04, 1.22); box(c, "#2c2620", 0, .22, 1.01, .22);
    for (k = 0; k < 4; k++) { c.fillStyle = "#e2b53a"; c.beginPath(); c.moveTo(k * .25, .44); c.lineTo(k * .25 + .12, .44); c.lineTo(k * .25 + .22, .22); c.lineTo(k * .25 + .1, .22); c.closePath(); c.fill(); } box(c, "#ff5a4c", .42, -.16, .17, .1, .03);
  }
  function wandschmuck(c) {                          // nur auf Wände, nie in den Durchgang einer Tür
    var k, i;
    box(c, "#17202b", 20.6, .1, 4.8, .78, .08); box(c, "#214b5c", 20.7, .18, 2.2, .62, .05); box(c, "#214b5c", 23.1, .18, 2.2, .62, .05);   // Leitstand-Schirme
    strich(c, "#7fe0c8", .05, [20.8, .6, 21.2, .5, 21.5, .62, 21.9, .32, 22.3, .5, 22.8, .3]);
    for (k = 0; k < 7; k++) { box(c, k === 5 ? "#e88032" : "#f1d27a", 23.25 + k * .28, .72 - (.15 + rnd(k) * .32), .17, .15 + rnd(k) * .32); }
    c.lineCap = "round";
    for (k = 0; k < 2; k++) { strich(c, k ? "#c7d9dc" : "#8fb0b6", .13, [1, .25 + k * .26, 12, .25 + k * .26]); }                             // Rohre Kühlung
    for (k = 0; k < 4; k++) { box(c, "#5f7f86", 2 + k * 2.9, .12, .14, .56); }
    c.lineCap = "butt";
    c.save(); c.translate(1, 0); c.fillStyle = "#e2b53a"; c.beginPath(); c.moveTo(5.55, 11.12); c.lineTo(6, 11.85); c.lineTo(5.1, 11.85); c.closePath(); c.fill();          // Hochspannung
    c.fillStyle = "#2c2620"; c.beginPath(); c.moveTo(5.62, 11.32); c.lineTo(5.38, 11.63); c.lineTo(5.55, 11.63); c.lineTo(5.48, 11.8); c.lineTo(5.74, 11.53); c.lineTo(5.57, 11.53); c.closePath(); c.fill(); c.restore();
    box(c, "#f1ead9", 27.1, 22.12, .84, .76, .06); box(c, "#1d2c4e", 27.18, 22.2, .68, .6); ell(c, "#f4e6b8", 27.6, 22.42, .14, .14);   // Fenster Teeküche
    for (k = 0; k < 5; k++) { box(c, "#f4e6b8", 27.24 + rnd(k + 9) * .54, 22.26 + rnd(k + 3) * .4, .035, .035); }
    ell(c, "#efe7d6", 39.5, 22.45, .3, .3); strich(c, "#33263a", .05, [39.5, 22.45, 39.5, 22.25]); strich(c, "#33263a", .05, [39.5, 22.45, 39.64, 22.52]);                          // Uhr
    for (i = 0; i < 3; i++) { box(c, ["#e8c26a", "#79b7a6", "#d97b6a"][i], 9.4 + i * .8, 22.2 + (i % 2) * .08, .6, .55); box(c, "rgba(0,0,0,.25)", 9.5 + i * .8, 22.36 + (i % 2) * .08, .4, .05); box(c, "rgba(0,0,0,.25)", 9.5 + i * .8, 22.5 + (i % 2) * .08, .3, .05); }
    for (i = 0; i < 4; i++) { box(c, "#33506b", 16.2 + i * 4, 11.2, 1.7, .5, .06); for (k = 0; k < 6; k++) { box(c, "#1f3348", 16.35 + i * 4 + k * .24, 11.28, .12, .34); } }            // Lüftungsgitter
    c.save(); c.translate(39.14, 11.2); c.scale(.72, .8);                // Aushang Archiv
    box(c, "#f1ead9", 0, 0, 1.1, .7, .04); box(c, "#7a4957", .12, .13, .86, .07); box(c, "#b9a68f", .12, .29, .7, .05); box(c, "#b9a68f", .12, .43, .8, .05); c.restore();
  }

  /* ---------- Möbel ---------- */
  function kasten(c, m, front, top) {               // Körper mit Front und Deckel, Ursprung = linke obere Ecke der Grundfläche
    box(c, "rgba(14,6,26,.34)", .06, m.h - .06, m.w + .1, .2, .08);
    box(c, front, 0, m.h - m.z, m.w, m.z, .05); box(c, top, 0, -m.z, m.w, m.h, .05); box(c, "rgba(255,255,255,.16)", 0, m.h - m.z, m.w, .04);
    box(c, "rgba(14,6,26,.2)", m.w - .1, m.h - m.z, .1, m.z);
  }
  var ZEICHNE = {
    rack: function (c, m) {
      var i, k; kasten(c, m, "#1d2433", "#55637d");
      for (i = 0; i < m.w; i++) {
        box(c, "#2f3a50", i + .06, m.h - m.z + .08, .88, m.z - .2, .04); box(c, "#121826", i + .12, m.h - m.z + .14, .76, m.z - .32);
        for (k = 0; k < 6; k++) { box(c, "#3c4963", i + .15, m.h - m.z + .18 + k * .2, .7, .14); box(c, "#1a2233", i + .5, m.h - m.z + .22 + k * .2, .3, .06); }
        box(c, "#6d7d99", i + .2, -m.z + .16, .6, .1); box(c, "#6d7d99", i + .2, -m.z + .36, .6, .1);
      }
    },
    kuehler: function (c, m) {
      kasten(c, m, "#d5dfdf", "#f0f5f3"); box(c, "#aebfc1", .1, m.h - .22, m.w - .2, .1);
      ell(c, "#24383e", .8, m.h - .82, .56, .56); ell(c, "#24383e", 2.2, m.h - .82, .56, .56);
      box(c, "#e88032", 1.42, m.h - 1.36, .16, .16, .04); box(c, "#3f9a4c", 1.42, m.h - 1.12, .16, .16, .04);
    },
    tank: function (c, m) {
      ell(c, "rgba(14,6,26,.34)", m.w / 2 + .08, m.h - .3, m.w / 2, .36); box(c, "#4d9db0", .05, m.h - m.z - .3, m.w - .1, m.z, .1); ell(c, "#4d9db0", m.w / 2, m.h - .32, m.w / 2 - .05, .32);
      box(c, "rgba(255,255,255,.28)", .22, m.h - m.z - .1, .14, m.z - .2, .07); box(c, "#35788a", .05, m.h - .9, m.w - .1, .1); ell(c, "#8fd0dc", m.w / 2, m.h - m.z - .3, m.w / 2 - .05, .32); ell(c, "#35788a", m.w / 2, m.h - m.z - .3, .22, .1);
    },
    pult: function (c, m) {
      kasten(c, m, "#8a5a3c", "#c08a58"); box(c, "#6f452d", .12, m.h - m.z + .1, m.w * .36, m.z - .2); box(c, "#6f452d", m.w * .56, m.h - m.z + .1, m.w * .36, m.z - .2);
      var x = m.w / 2 - .48; box(c, "#d9d2c0", x, -m.z - .42, .96, .72, .1); box(c, "#1b3440", x + .1, -m.z - .33, .76, .5, .06); box(c, "#7fe0c8", x + .18, -m.z - .22, .4, .05); box(c, "#7fe0c8", x + .18, -m.z - .1, .54, .05); box(c, "#7fe0c8", x + .18, -m.z + .02, .28, .05);
      box(c, "#b5ad99", x + .33, -m.z + .3, .3, .08); box(c, "#ece5d3", x - .02, -m.z + .46, 1, .2, .05); box(c, "#efe7d6", .16, -m.z + .2, .34, .42);
    },
    tisch: function (c, m) {
      ell(c, "rgba(14,6,26,.36)", m.w / 2 + .1, m.h - .5, m.w / 2, .75); box(c, "#4a2a30", m.w / 2 - .5, m.h - 1, 1, .7); ell(c, "#6d3b2c", m.w / 2, m.h - 1.1, m.w / 2, .82); ell(c, "#a8663f", m.w / 2, m.h - 1.25, m.w / 2, .82); ell(c, "#bd7a4c", m.w / 2, m.h - 1.28, m.w / 2 - .22, .66);
      ell(c, "#2f2a35", m.w / 2, m.h - 1.24, .56, .32); ell(c, "#e2b53a", m.w / 2, m.h - 1.3, .5, .28); ell(c, "#8f221f", m.w / 2, m.h - 1.34, .34, .19); box(c, "#8f221f", m.w / 2 - .34, m.h - 1.5, .68, .16); ell(c, "#e8443c", m.w / 2, m.h - 1.5, .34, .19); ell(c, "rgba(255,255,255,.5)", m.w / 2 - .1, m.h - 1.55, .11, .05);
      box(c, "#efe7d6", .7, m.h - 1.5, .36, .26); box(c, "#efe7d6", 2.7, m.h - 1.3, .3, .22);
    },
    pflanze: function (c, m) {
      var k, a; ell(c, "rgba(14,6,26,.34)", .46, m.h - .08, .4, .16); box(c, "#b9603f", .14, m.h - .5, .52, .46, .08); box(c, "#cf7a55", .1, m.h - .56, .6, .14, .04);
      for (k = 0; k < 7; k++) { a = -Math.PI * (.12 + k * .127); c.save(); c.translate(.4, m.h - .55); c.rotate(a); ell(c, k % 2 ? "#4f9a55" : "#3a7d47", .4, 0, .42, .12); c.restore(); }
    },
    patch: function (c, m) {
      var i, k, f = ["#d8423c", "#3f74d8", "#e9bd35", "#3f9a4c", "#e88032"]; kasten(c, m, "#2f2947", "#6b61a0");
      for (k = 0; k < 4; k++) { box(c, "#c9c4d8", .12, m.h - m.z + .14 + k * .36, m.w - .24, .2, .03); for (i = 0; i < 12; i++) { box(c, "#2a2440", .2 + i * .255, m.h - m.z + .19 + k * .36, .14, .1); } }
      for (i = 0; i < 8; i++) { c.strokeStyle = f[i % 5]; c.lineWidth = .055; c.beginPath(); c.moveTo(.28 + i * .38, m.h - m.z + .24 + (i % 2) * .36); c.quadraticCurveTo(.5 + i * .34, m.h - m.z + .9 + rnd(i) * .3, .4 + ((i * 5) % 8) * .36, m.h - m.z + .6 + (i % 3) * .36); c.stroke(); }
    },
    trommel: function (c, m) {
      ell(c, "rgba(14,6,26,.34)", m.w / 2 + .08, m.h - .3, m.w / 2, .32); ell(c, "#a87646", m.w / 2, m.h - .34, m.w / 2, .34); box(c, "#e88032", .22, m.h - .86, m.w - .44, .5); for (var k = 0; k < 4; k++) { box(c, "#b85f20", .22, m.h - .78 + k * .12, m.w - .44, .035); }
      ell(c, "#c99359", m.w / 2, m.h - .9, m.w / 2, .34); ell(c, "#7d5530", m.w / 2, m.h - .9, .16, .08);
    },
    akku: function (c, m) {
      kasten(c, m, "#e2b53a", "#f3d272"); box(c, "#3a3024", .14, m.h - m.z + .16, m.w - .28, .42, .05); box(c, "#7be07b", .24, m.h - m.z + .26, .18, .22); box(c, "#7be07b", .48, m.h - m.z + .26, .18, .22); box(c, "#57503f", .72, m.h - m.z + .26, .18, .22);
      c.fillStyle = "#3a3024"; c.beginPath(); c.moveTo(.74, m.h - .86); c.lineTo(.42, m.h - .46); c.lineTo(.62, m.h - .46); c.lineTo(.54, m.h - .16); c.lineTo(.88, m.h - .58); c.lineTo(.68, m.h - .58); c.closePath(); c.fill();
    },
    generator: function (c, m) {
      kasten(c, m, "#a8322d", "#d8524b"); var k; for (k = 0; k < 6; k++) { box(c, "#6f1e1b", .2 + k * .2, m.h - m.z + .18, .1, m.z - .4); } box(c, "#2f2a35", 1.7, m.h - m.z + .16, 1.2, .62, .06); ell(c, "#f1ead9", 2, m.h - m.z + .47, .2, .2); strich(c, "#a8322d", .05, [2, m.h - m.z + .47, 2.12, m.h - m.z + .34]);
      box(c, "#7be07b", 2.36, m.h - m.z + .3, .14, .14); box(c, "#e9bd35", 2.6, m.h - m.z + .3, .14, .14); box(c, "#8f221f", .3, -m.z + .3, 1.1, .6, .1); box(c, "#3a3024", 2.2, -m.z - .3, .34, .8, .08); box(c, "#57503f", 2.16, -m.z - .34, .42, .14, .05);
    },
    regal: function (c, m) {
      var k, i, f = ["#e8c26a", "#79b7a6", "#d97b6a", "#8d9fd0", "#efe7d6"]; kasten(c, m, "#5a3527", "#99694a");
      for (k = 0; k < 3; k++) { box(c, "#33201b", .1, m.h - m.z + .12 + k * .48, m.w - .2, .4); for (i = 0; i < 13; i++) { if (rnd(i + k * 20 + m.x) > .14) { box(c, f[Math.floor(rnd(i * 3 + k * 11 + m.x) * 5)], .16 + i * .205, m.h - m.z + .2 + k * .48, .17, .32); box(c, "rgba(0,0,0,.3)", .2 + i * .205, m.h - m.z + .28 + k * .48, .09, .05); } } }
    },
    kiste: function (c, m) { kasten(c, m, "#b58850", "#d3a86d"); box(c, "#e6cfa0", m.w / 2 - .09, -m.z, .18, m.h); box(c, "#e6cfa0", m.w / 2 - .09, m.h - m.z, .18, .26); box(c, "#8a6233", .14, m.h - .28, .3, .1); },
    kisten: function (c, m) {
      box(c, "rgba(14,6,26,.34)", .06, m.h - .06, m.w + .1, .2, .08); c.save(); c.translate(0, m.h - .9); ZEICHNE.kiste(c, { w: 1, h: .9, z: .7 }); c.translate(1, 0); ZEICHNE.kiste(c, { w: 1, h: .9, z: .85 }); c.translate(-.75, -.74); ZEICHNE.kiste(c, { w: .9, h: .6, z: .5 }); c.restore();
    },
    zeile: function (c, m) {
      kasten(c, m, "#5f8f86", "#efe7d6"); var k; for (k = 0; k < 5; k++) { box(c, "#4d7a72", .08 + k, m.h - m.z + .12, .84, m.z - .24, .04); box(c, "#efe7d6", .7 + k, m.h - m.z + .3, .06, .24); }
      box(c, "#2f2a35", .7, -m.z - .62, .8, .92, .08); box(c, "#1b1622", .82, -m.z - .3, .56, .46); box(c, "#e8443c", .84, -m.z - .52, .1, .1); box(c, "#7be07b", 1, -m.z - .52, .1, .1); box(c, "#efe7d6", .98, -m.z - .06, .24, .22, .04);   // Kaffeemaschine
      box(c, "#9fb1b3", 2.5, -m.z + .16, 1.1, .56, .08); box(c, "#6f8386", 2.6, -m.z + .24, .9, .4, .06); strich(c, "#dfe8e8", .08, [3.05, -m.z + .2, 3.05, -m.z - .14, 3.25, -m.z - .14]);
      box(c, "#d8423c", 4.2, -m.z + .2, .22, .24, .05); box(c, "#3f74d8", 4.5, -m.z + .26, .22, .24, .05);
    },
    kuehlschrank: function (c, m) { kasten(c, m, "#dfe3de", "#f6f8f4"); box(c, "#a9b1ad", 0, m.h - m.z + .6, m.w, .04); box(c, "#8a928e", .12, m.h - m.z + .2, .08, .3); box(c, "#8a928e", .12, m.h - m.z + .76, .08, .5); box(c, "#e9bd35", .6, m.h - m.z + .8, .26, .26); box(c, "#e983ac", .9, m.h - m.z + .98, .2, .2); },
    rund: function (c, m) { ell(c, "rgba(14,6,26,.34)", m.w / 2 + .08, m.h - .3, m.w / 2, .45); box(c, "#4a4038", m.w / 2 - .1, m.h - .8, .2, .55); ell(c, "#a56b43", m.w / 2, m.h - .85, m.w / 2, .5); ell(c, "#d9a873", m.w / 2, m.h - .93, m.w / 2, .5); ell(c, "#efe7d6", m.w / 2 - .3, m.h - 1, .16, .09); ell(c, "#5a3527", m.w / 2 - .3, m.h - 1.01, .1, .05); }
  };
  function moebel(s) {                              // je Möbelstück ein kleines Bild
    var out = [], i, m, cv, c, ob;
    for (i = 0; i < K.MOEBEL.length; i++) {
      m = K.MOEBEL[i]; ob = m.z + 1.1; cv = document.createElement("canvas"); cv.width = Math.ceil((m.w + 1) * s); cv.height = Math.ceil((ob + m.h + .5) * s);
      c = cv.getContext("2d"); c.scale(s, s); c.translate(.5, ob); ZEICHNE[m.t](c, m); out.push({ cv: cv, x: m.x - .5, y: m.y - ob, w: cv.width / s, h: cv.height / s, fuss: m.y + m.h, m: m });
    }
    return out;
  }

  /* ---------- Figur: kleiner Röhrenmonitor auf Beinen ----------
     f = {x, y, dir: 0 vorn 1 links 2 rechts 3 hinten, geht: Schrittphase oder -1, col: Nummer, zu: Blinzeln, tot, geist} */
  function figur(c, f, t) {
    var col = f.schatten ? "#15101f" : FARBE[f.col][1], dk = f.schatten ? "#0b0812" : hell(col, -.34), lt = f.schatten ? "#1d162b" : hell(col, .32), g = f.geht >= 0, p = g ? f.geht : 0, sw = g ? Math.sin(p) * (f.liegt ? f.zappel : 1) : 0, hop = f.liegt ? 0 : g ? Math.abs(Math.cos(p)) * .06 : Math.sin(t * 2.4 + f.col) * .012, i, k, x;
    if (f.tot) {                                                        // abgestürzt; fall 0..1: zuckt, kippt um, Funken
      k = f.fall < 1 ? f.fall : 1; p = k < .3 ? 1 : 0;
      c.save(); c.translate(p * Math.sin(k * 110) * .05, 0); kippt(c, { col: f.col, schirm: p ? flackern(k) : tot }, k, t, f.seite || -1, f.fall === undefined ? 1 : f.eng ? .8 : .3); c.restore();
      if (k < 1) { for (i = 0; i < 9; i++) { x = i / 9 * 6.283; p = .5 + k * (.5 + rnd(i) * .4); c.globalAlpha = 1 - k; strich(c, i % 2 ? "#ffe08a" : "#fff", .05, [Math.cos(x) * p, -.65 + Math.sin(x) * p, Math.cos(x) * (p + .16), -.65 + Math.sin(x) * (p + .16)]); } c.globalAlpha = 1; }
      return;
    }
    if (f.engel) { fluegel(c, t); }
    if (!f.liegt) { ell(c, "rgba(14,6,26,.4)", 0, .02, .4, .15); }
    for (k = -1; k <= 1; k += 2) {                                      // Beine
      x = f.dir === 1 || f.dir === 2 ? sw * k * .16 : k * .17; var hoch = Math.max(0, sw * k) * .1;
      box(c, dk, x - .06, -.3, .12, .24 - hoch); box(c, "#2b2533", x - .11 + (f.dir === 1 ? -.05 : f.dir === 2 ? .05 : 0), -.1 - hoch, .22, .12, .05);
    }
    c.save(); c.translate(0, -hop); if (g) { c.rotate(sw * .035); }
    var bx = -.43, by = -1.06, bw = .86, bh = .8;
    if (f.dir === 1 || f.dir === 2) {                                    // Seite: Bildröhre steht nach hinten über
      x = f.dir === 1 ? 1 : -1; c.fillStyle = dk; c.beginPath(); c.moveTo(x * .2, by + .08); c.lineTo(x * .54, by + .2); c.lineTo(x * .54, by + .62); c.lineTo(x * .2, by + .74); c.closePath(); c.fill(); bx = f.dir === 1 ? -.43 : -.27; bw = .7;
    }
    box(c, dk, bx, by + .05, bw, bh - .02, .16); box(c, col, bx, by, bw, bh - .04, .16); box(c, lt, bx + .1, by + .035, bw - .2, .06, .03);
    x = .1 + (f.antenne || 0); strich(c, "#2b2533", .035, [bx + bw * .5, by, bx + bw * .5 + x, by - .2]); ell(c, "#f1d27a", bx + bw * .5 + x, by - .22, .05, .05);
    if (f.dir === 3) {                                                  // Rückseite: Lüftungsschlitze
      box(c, dk, bx + .15, by + .15, bw - .3, .44, .08); for (k = 0; k < 4; k++) { box(c, col, bx + .22, by + .21 + k * .09, bw - .44, .035); }
    } else {
      x = f.dir === 1 ? -.05 : f.dir === 2 ? .05 : 0; box(c, "#efe7d6", bx + .08 + x, by + .12, bw - .16, .5, .1); box(c, "#182430", bx + .12 + x, by + .16, bw - .24, .42, .08);
      box(c, "rgba(255,255,255,.1)", bx + .16 + x, by + .19, .16, .06, .03);
      var ex = bx + bw / 2 + x * 1.8, ez = f.zu ? .03 : .17, m;
      if (f.schirm) { f.schirm(c, bx + .12 + x, by + .16, bw - .24, .42); }
      else if (f.boese) {                                                // Trojaner in der Todesszene: rote, schräge Augen und ein Grinsen
        for (m = -1; m <= 1; m += 2) { c.fillStyle = "#ff6a5c"; c.beginPath(); c.moveTo(ex + m * .04, by + .33); c.lineTo(ex + m * .19, by + .23); c.lineTo(ex + m * .19, by + .37); c.lineTo(ex + m * .06, by + .4); c.closePath(); c.fill(); }
        strich(c, "#ff6a5c", .035, [ex - .12, by + .46, ex - .04, by + .5, ex + .06, by + .49, ex + .15, by + .43]);
      }
      else { box(c, "#9df5df", ex - .15, by + .36 - ez / 2, .09, ez, .04); box(c, "#9df5df", ex + .06, by + .36 - ez / 2, .09, ez, .04);
      if (!f.zu) { box(c, "#9df5df", ex - .05, by + .49, .1, .03); } }
    }
    box(c, lt, bx + bw - .2, by + bh - .14, .05, .05); box(c, "#7be07b", bx + bw - .12, by + bh - .14, .05, .05);
    for (k = -1; k <= 1; k += 2) {                                      // Hände
      if ((f.dir === 1 || f.dir === 2) && k === (f.dir === 1 ? 1 : -1)) { continue; }
      ell(c, dk, f.dir === 1 || f.dir === 2 ? sw * .2 : k * .47, by + .56 + (f.dir === 0 || f.dir === 3 ? sw * k * .07 : 0), .09, .09);
    }
    if (f.engel) { ring(c, bx + bw / 2, by - .4 + Math.sin(t * 2.4) * .02); }
    c.restore();
  }
  /* Schutzengel: Flügel hinter der Figur, Heiligenschein darüber */
  function fluegel(c, t) {
    var k, i, w = Math.sin(t * 5) * .12;
    for (k = -1; k <= 1; k += 2) { c.save(); c.translate(k * .34, -.72); c.scale(k, 1); c.rotate(-.35 + w); for (i = 2; i >= 0; i--) { c.save(); c.rotate(i * .42); ell(c, i % 2 ? "#dfe6f5" : "#f7f9ff", .3 - i * .04, 0, .3 - i * .05, .1); c.restore(); } c.restore(); }
  }
  function ring(c, x, y) { c.save(); c.translate(x, y); c.scale(1, .34); c.beginPath(); c.arc(0, 0, .27, 0, Math.PI * 2); c.restore(); c.strokeStyle = "rgba(255,224,138,.35)"; c.lineWidth = .13; c.stroke(); c.strokeStyle = "#ffe08a"; c.lineWidth = .055; c.stroke(); }
  /* Schutzschild um eine Figur; bruch 0 = heil, bis 1 = zersprungen und weg */
  function schild(c, t, bruch) {
    var i, a, b = bruch || 0, p = 1 + Math.sin(t * 4) * .02, g;
    c.save(); c.translate(0, -.6);
    if (!b) {
      g = c.createRadialGradient(0, 0, .3, 0, 0, .86); g.addColorStop(0, "rgba(140,220,255,.04)"); g.addColorStop(.8, "rgba(140,220,255,.16)"); g.addColorStop(1, "rgba(190,240,255,.5)");
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, .86 * p, 0, Math.PI * 2); c.fill(); c.strokeStyle = "#c9f2ff"; c.lineWidth = .035; c.stroke();
      c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = .05; c.lineCap = "round"; c.beginPath(); c.arc(0, 0, .72, -2.5 + Math.sin(t) * .1, -1.9 + Math.sin(t) * .1); c.stroke(); c.lineCap = "butt";
    } else {
      c.globalAlpha = 1 - b;
      for (i = 0; i < 12; i++) { a = i / 12 * Math.PI * 2 + .2; c.save(); c.rotate(a); c.translate(.8 + b * (.5 + rnd(i) * .7), 0); c.rotate(b * (3 + rnd(i + 5) * 5)); c.fillStyle = i % 2 ? "#c9f2ff" : "#8fdcff"; c.beginPath(); c.moveTo(-.1, -.13); c.lineTo(.09, -.03); c.lineTo(-.05, .15); c.closePath(); c.fill(); c.restore(); }
      c.globalAlpha = 1;
    }
    c.restore();
  }
  /* Bildschirme für figur({schirm}): Störung und Absturzbild */
  function flackern(z) { return function (c, x, y, b, h) { var i, r = Math.floor(z * 30); for (i = 0; i < 6; i++) { box(c, ["#ff5a7a", "#5adfff", "#ffe08a", "#efe7d6", "#8cff9a"][Math.floor(rnd(i + r) * 5)], x + b * rnd(i * 3 + r) * .5, y + h * i / 6, b * .5, h / 7); } }; }
  function tot(c, x, y, b, h) { var i, z; box(c, "#2c62c9", x, y, b, h); for (i = -1; i <= 1; i += 2) { z = x + b / 2 + i * .13; strich(c, "#fff", .045, [z - .05, y + .12, z + .05, y + .22]); strich(c, "#fff", .045, [z + .05, y + .12, z - .05, y + .22]); } strich(c, "#fff", .04, [x + b / 2 - .08, y + .34, x + b / 2, y + .3, x + b / 2 + .08, y + .34]); }
  /* Umkippen, k = 0..1: holt Schwung (bis .3), fällt immer schneller (Aufschlag bei .68), federt zweimal nach und bleibt liegen.
     winkel(k) = Neigung in Fallrichtung. lage() = Kippen über die äußere Fußkante, ab KANTE über die Gehäuseecke, sodass die Füße abheben. r = 1 nach rechts, -1 nach links,
     weg = so viele Felder rutschen die Füße dabei zurück. Jeder Wert von k ergibt eine Lage ohne Sprung, k = 1 ist die Liegeposition. */
  var AUF = .68, LIEGT = 1.46, KANTE = 1.08;
  function winkel(k) { return k <= .3 ? -.13 * Math.sin(k / .3 * Math.PI / 2) : k < AUF ? -.13 + (LIEGT + .13) * Math.pow((k - .3) / (AUF - .3), 2.2) : k < .86 ? LIEGT - .2 * Math.sin((k - AUF) / .18 * Math.PI) : k < 1 ? LIEGT - .07 * Math.sin((k - .86) / .14 * Math.PI) : LIEGT; }
  function lage(k, r, weg) {
    var a = winkel(k), s = Math.sin(a), q = Math.cos(a), px = a < 0 ? -.28 : .28, py = .02, wx = px, wy = py, x, y;
    if (a > KANTE) { px = .43; py = -.26; wx = .28 + .15 * Math.cos(KANTE) + .28 * Math.sin(KANTE); wy = .02 + .15 * Math.sin(KANTE) - .28 * Math.cos(KANTE); }
    x = r * (wx - px * q + py * s - weg * Math.max(0, a / LIEGT)); y = wy - px * s - py * q;
    return { a: r * a, x: x, y: y, punkt: function (u, v) { return [x + u * q - v * r * s, y + u * r * s + v * q]; } };
  }
  function kippt(c, f, k, t, r, weg) {
    var l = lage(k, r, weg), m = l.punkt(0, -.66), i, a, u = Math.max(0, Math.min(1, (k - .3) / (AUF - .3))), n = Math.max(0, (k - AUF) / (1 - AUF)), x = Math.max(0, l.a * r / LIEGT);
    ell(c, "rgba(14,6,26,.4)", m[0] * x, .02 + .02 * x, .4 + .22 * x, .15 + .05 * x);
    f.liegt = true; f.dir = 0; f.geht = k * 46; f.zappel = k >= 1 || k < .3 ? 0 : n ? (1 - n) * 1.5 : u * 1.5;              // Arme und Beine rudern, zucken nach
    f.antenne = -r * u * (1 - n) * Math.cos(n * 16) * .2;                                                       // Antenne hinkt hinterher und peitscht beim Aufschlag durch
    c.save(); c.translate(l.x, l.y); c.rotate(l.a); figur(c, f, t); c.restore();
    if (n > 0 && n < 1) {                                               // Aufschlag: Staub, Schrauben und Tasten springen weg
      c.globalAlpha = (1 - n) * .5; for (i = -1; i <= 1; i += 2) { ell(c, "#e8dff2", m[0] + i * (.5 + n * .45), .02, .12 + n * .2, .08 + n * .07); }
      for (i = 0; i < 7; i++) { a = r * (i / 6 - .3) * (.7 + 1.5 * n); c.save(); c.globalAlpha = Math.min(1, (1 - n) * 2.5); c.translate(m[0] + r * .2 + a, -.08 - (1.3 + rnd(i + 7) * 1.5) * n + 3 * n * n * (.65 + rnd(i) * .35)); c.rotate(n * (6 + i * 3)); if (i % 2) { box(c, "#c9cfda", -.05, -.05, .1, .1, .05); box(c, "#59627a", -.035, -.01, .07, .02); } else { box(c, "#efe7d6", -.06, -.06, .12, .12, .03); } c.restore(); }
      c.globalAlpha = 1;
    }
    if (n > 0) { for (i = 0; i < 3; i++) { a = (t * .35 + i / 3) % 1; c.globalAlpha = (1 - a) * .4 * n; ell(c, "#cfc8da", m[0] + Math.sin(a * 5 + i) * .14, -.75 - a * .9, .08 + a * .13, .08 + a * .13); } c.globalAlpha = 1; }
  }
  return { FARBE: FARBE, FONT: FONT, boden: boden, moebel: moebel, figur: figur, box: box, tuer: tuer, ell: ell, rr: rr, strich: strich, rnd: rnd, hell: hell, schild: schild, tot: tot, lage: lage, kippt: kippt };
})(KARTE);
