/* edding – Bluescreen: Karte. Räume, Gänge, Möbel, Plätze, Laufen und Sehen. Einheit = 1 Feld. Reines ES5, ohne Zeichencode.
   Identische Kopie in systemtools-web und WP-web.apps. Der Server braucht dieselben Tabellen: Nach jeder Änderung hier
   tools/bluescreen/mk_karte.js laufen lassen (schreibt api/_bluescreenkarte.php) und ein Server-Update ausliefern. */
var KARTE = (function () {
  "use strict";
  var W = 46, H = 32, k, x, y;
  var RAUM = [
    { id: "kuehl",  name: "Kühlung",     x: 1,  y: 1,  w: 11, h: 8, f: ["#3b7480", "#366a76"] },
    { id: "leit",   name: "Leitstand",   x: 17, y: 1,  w: 12, h: 8, f: ["#83434d", "#7a3d47"] },
    { id: "netz",   name: "Netzwerk",    x: 34, y: 1,  w: 11, h: 8, f: ["#5c5196", "#544a8a"] },
    { id: "strom",  name: "Strom",       x: 1,  y: 12, w: 9,  h: 8, f: ["#8a6d34", "#80642f"] },
    { id: "server", name: "Serverhalle", x: 15, y: 12, w: 16, h: 9, f: ["#46627c", "#405a73"] },
    { id: "archiv", name: "Archiv",      x: 36, y: 12, w: 9,  h: 8, f: ["#84505f", "#7a4957"] },
    { id: "lager",  name: "Lager",       x: 6,  y: 23, w: 13, h: 8, f: ["#706a60", "#686258"] },
    { id: "kueche", name: "Teeküche",    x: 27, y: 23, w: 13, h: 8, f: ["#a9b49a", "#6f8372"] }
  ];
  var GANG = [[12, 4, 5, 2], [29, 4, 5, 2], [4, 9, 2, 3], [22, 9, 2, 3], [40, 9, 2, 3], [10, 15, 5, 2], [31, 15, 5, 2],
              [7, 20, 2, 3], [16, 21, 2, 2], [28, 21, 2, 2], [37, 20, 2, 3], [19, 26, 8, 2]];
  /* Möbel: t Art, x/y/w/h Grundfläche (dort stößt man an), z Höhe. Vor Türen bleiben 1,5 Felder frei, das prüft mk_karte.js */
  var MOEBEL = [
    { t: "kuehler", x: 1.6, y: 1, w: 3, h: 1, z: 1.5 }, { t: "kuehler", x: 7.6, y: 1, w: 3, h: 1, z: 1.5 },
    { t: "tank", x: 1.3, y: 6.6, w: 1.7, h: 1.2, z: 1.3 }, { t: "tank", x: 10, y: 6.8, w: 1.7, h: 1.2, z: 1.3 },
    { t: "pult", x: 17.6, y: 1.2, w: 2.6, h: .9, z: .6 }, { t: "pult", x: 25.8, y: 1.2, w: 2.6, h: .9, z: .6 },
    { t: "tisch", x: 21.2, y: 4.3, w: 3.6, h: 1.5, z: .5 }, { t: "pflanze", x: 17.3, y: 7.6, w: .8, h: .7, z: 1.1 }, { t: "pflanze", x: 27.9, y: 7.6, w: .8, h: .7, z: 1.1 },
    { t: "patch", x: 34.8, y: 1, w: 3.4, h: .9, z: 1.7 }, { t: "patch", x: 40.6, y: 1, w: 3.4, h: .9, z: 1.7 },
    { t: "trommel", x: 34.4, y: 7.1, w: 1.4, h: 1, z: .7 }, { t: "trommel", x: 43, y: 5.2, w: 1.4, h: 1, z: .7 }, { t: "pult", x: 37.6, y: 5.2, w: 2.6, h: .9, z: .6 },
    { t: "akku", x: 1.2, y: 12, w: 1.3, h: .9, z: 1.6 }, { t: "akku", x: 2.6, y: 12, w: 1.3, h: .9, z: 1.6 }, { t: "akku", x: 7.1, y: 12, w: 1.3, h: .9, z: 1.6 }, { t: "akku", x: 8.55, y: 12, w: 1.3, h: .9, z: 1.6 },
    { t: "generator", x: 2, y: 16.4, w: 3.2, h: 1.5, z: 1.1 },
    { t: "rack", x: 17, y: 14, w: 4, h: .8, z: 1.6 }, { t: "rack", x: 25, y: 14, w: 4, h: .8, z: 1.6 },
    { t: "rack", x: 17, y: 18, w: 4, h: .8, z: 1.6 }, { t: "rack", x: 25, y: 18, w: 4, h: .8, z: 1.6 },
    { t: "regal", x: 36.1, y: 12, w: 3, h: .8, z: 1.6 }, { t: "regal", x: 42, y: 12, w: 3, h: .8, z: 1.6 },
    { t: "regal", x: 42, y: 17.2, w: 3, h: .8, z: 1.6 }, { t: "pult", x: 39.6, y: 17.15, w: 2.2, h: .9, z: .6 },
    { t: "kisten", x: 6.2, y: 26.2, w: 2, h: 1, z: 1.2 }, { t: "kisten", x: 12.2, y: 23.2, w: 2, h: 1, z: 1.2 }, { t: "kiste", x: 9.2, y: 28.2, w: 1.1, h: .9, z: .8 },
    { t: "kisten", x: 14.4, y: 28.4, w: 2, h: 1, z: 1.2 }, { t: "kiste", x: 6.4, y: 29.2, w: 1.1, h: .9, z: .8 }, { t: "trommel", x: 14.5, y: 23.3, w: 1.4, h: 1, z: .7 },
    { t: "zeile", x: 30.6, y: 23, w: 5, h: .9, z: .9 }, { t: "kuehlschrank", x: 35.65, y: 23.05, w: 1.3, h: .9, z: 1.7 },
    { t: "rund", x: 31.2, y: 27, w: 1.9, h: 1.1, z: .5 }, { t: "rund", x: 35.4, y: 28.4, w: 1.9, h: 1.1, z: .5 }, { t: "pflanze", x: 27.4, y: 29.8, w: .8, h: .7, z: 1.1 }
  ];
  /* Kabelschächte, nur für Trojaner. Zwei getrennte Netze: links Kühlung – Strom – Lager, rechts Netzwerk – Archiv – Serverhalle */
  var SCHACHT = [[10.4, 2.9], [30, 19.6], [43.2, 3], [17.6, 29.8], [43.6, 15.2], [8.6, 18.4]], NETZ = [[0, 5, 3], [2, 4, 1]];
  /* Reparaturen: Generator gegen „Licht aus“, zwei Ventile gegen „Kühlung kaputt“ */
  var REP = { licht: [{ x: 3.6, y: 18.35, raum: "Strom" }], kuehlung: [{ x: 3.5, y: 7.4, raum: "Kühlung" }, { x: 23, y: 19.9, raum: "Serverhalle" }] };
  var AUFGABE = [
    { id: "kabel",     name: "Kabel stecken",      raum: "Netzwerk",    x: 36.5, y: 2.35 },
    { id: "luefter",   name: "Lüfter reinigen",    raum: "Kühlung",     x: 3.1,  y: 2.45 },
    { id: "platte",    name: "Festplatte tauschen", raum: "Serverhalle", x: 27,   y: 15.2 },
    { id: "sicherung", name: "Sicherung umlegen",  raum: "Strom",       x: 5.6,  y: 12.5 },
    { id: "band",      name: "Bänder sortieren",   raum: "Archiv",      x: 43,   y: 13.2 },
    { id: "kaffee",    name: "Kaffee kochen",      raum: "Teeküche",    x: 31.6, y: 24.3 }
  ];
  var KNOPF = { x: 23, y: 5.05 };

  var frei = [];                                  // frei[y][x] = Boden
  for (y = 0; y < H; y++) { frei.push([]); for (x = 0; x < W; x++) { frei[y].push(0); } }
  function graben(a, b, c, d) { var i, j; for (j = b; j < b + d; j++) { for (i = a; i < a + c; i++) { frei[j][i] = 1; } } }
  for (k = 0; k < RAUM.length; k++) { graben(RAUM[k].x, RAUM[k].y, RAUM[k].w, RAUM[k].h); }
  for (k = 0; k < GANG.length; k++) { graben(GANG[k][0], GANG[k][1], GANG[k][2], GANG[k][3]); }

  /* Türen: Gangfelder, die an einen Raum grenzen. tueren(id) schließt sie (sperrt Weg und Sicht), tueren(null) öffnet alle. */
  function tuerFelder(id) {
    var o = [], q, g, i, j;
    for (k = 0; k < RAUM.length; k++) { if (RAUM[k].id === id) { q = RAUM[k]; } }
    for (k = 0; q && k < GANG.length; k++) { g = GANG[k]; for (j = g[1]; j < g[1] + g[3]; j++) { for (i = g[0]; i < g[0] + g[2]; i++) {
      if ((i >= q.x && i < q.x + q.w && (j === q.y - 1 || j === q.y + q.h)) || (j >= q.y && j < q.y + q.h && (i === q.x - 1 || i === q.x + q.w))) { o.push([i, j]); }
    } } }
    return o;
  }
  var zu = [];
  function tueren(id) { var i; for (i = 0; i < zu.length; i++) { frei[zu[i][1]][zu[i][0]] = 1; } zu = id ? tuerFelder(id) : []; for (i = 0; i < zu.length; i++) { frei[zu[i][1]][zu[i][0]] = 0; } eckenNeu(); }
  function boden(a, b) { a = Math.floor(a); b = Math.floor(b); return a >= 0 && b >= 0 && a < W && b < H && frei[b][a] === 1; }
  var RX = .32, RY = .2;                           // Fußabdruck einer Figur
  function steht(a, b) {
    var i, m;
    if (!boden(a - RX, b - RY) || !boden(a + RX, b - RY) || !boden(a - RX, b + RY) || !boden(a + RX, b + RY)) { return false; }
    for (i = 0; i < MOEBEL.length; i++) { m = MOEBEL[i]; if (a + RX > m.x && a - RX < m.x + m.w && b + RY > m.y && b - RY < m.y + m.h) { return false; } }
    return true;
  }
  /* Schritt mit Entlanggleiten an Wänden */
  function schritt(p, dx, dy) {
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / .08)), i;
    for (i = 0; i < n; i++) {
      if (steht(p.x + dx / n, p.y)) { p.x += dx / n; }
      if (steht(p.x, p.y + dy / n)) { p.y += dy / n; }
    }
  }
  /* Strahl bis zur nächsten Wand, höchstens r Felder */
  function strahl(ox, oy, a, r) {
    var dx = Math.cos(a), dy = Math.sin(a), i = Math.floor(ox), j = Math.floor(oy),
      sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, ex = dx ? Math.abs(1 / dx) : 1e9, ey = dy ? Math.abs(1 / dy) : 1e9,
      tx = dx ? (dx < 0 ? ox - i : i + 1 - ox) * ex : 1e9, ty = dy ? (dy < 0 ? oy - j : j + 1 - oy) * ey : 1e9, t = 0;
    while (t < r) {
      if (tx < ty) { t = tx; tx += ex; i += sx; } else { t = ty; ty += ey; j += sy; }
      if (!boden(i, j)) { return Math.min(t, r); }
    }
    return r;
  }
  function sieht(ax, ay, bx, by, r) {
    var dx = bx - ax, dy = by - ay, l = Math.sqrt(dx * dx + dy * dy);
    return l <= r && (l < .05 || strahl(ax, ay, Math.atan2(dy, dx), l) >= l - .02);
  }
  var ecken;
  function eckenNeu() {
    var i, j, n; ecken = [];
    for (j = 1; j < H; j++) { for (i = 1; i < W; i++) {
      n = frei[j - 1][i - 1] + frei[j - 1][i] + frei[j][i - 1] + frei[j][i];
      if (n === 3 || n === 1) { ecken.push([i, j]); }
    } }
  }
  eckenNeu();
  /* Nächster freier Punkt, wenn man in einer schließenden Tür oder (nach der Runde als Geist) in einer Wand steht */
  function heraus(p) {
    var r, a, i, qx, qy;
    if (steht(p.x, p.y)) { return false; }
    for (r = .1; r < 6; r += .1) { for (i = 0; i < 16; i++) { a = i * Math.PI / 8; qx = p.x + Math.cos(a) * r; qy = p.y + Math.sin(a) * r; if (steht(qx, qy)) { p.x = qx; p.y = qy; return true; } } }
    return false;
  }
  /* Sichtfeld als Vieleck; Strahlen laufen etwas in die Wand hinein, damit die Wand selbst hell ist */
  function sichtfeld(ox, oy, r) {
    var as = [], i, a, dx, dy, t, out = [];
    for (i = 0; i < 72; i++) { as.push(-Math.PI + i * Math.PI / 36); }
    for (i = 0; i < ecken.length; i++) {
      dx = ecken[i][0] - ox; dy = ecken[i][1] - oy;
      if (dx * dx + dy * dy < r * r) { a = Math.atan2(dy, dx); as.push(a - .0008, a, a + .0008); }
    }
    as.sort(function (p, q) { return p - q; });
    for (i = 0; i < as.length; i++) { t = strahl(ox, oy, as[i], r); t = Math.min(r, t + .95); out.push([ox + Math.cos(as[i]) * t, oy + Math.sin(as[i]) * t]); }
    return out;
  }
  function raumBei(a, b) { var i, q; for (i = 0; i < RAUM.length; i++) { q = RAUM[i]; if (a >= q.x && b >= q.y && a < q.x + q.w && b < q.y + q.h) { return q; } } return null; }
  /* Startplätze rund um den Tisch */
  function platz(i, n) { var a = Math.PI / 2 + i * Math.PI * 2 / n; return { x: 23 + Math.cos(a) * 3.2, y: 5.05 + Math.sin(a) * 2.2 }; }
  /* Weg über freie Felder (Breitensuche): für die Statisten beim Üben und für Tests */
  function weg(ax, ay, bx, by) {
    function key(i, j) { return j * W + i; }
    function ok(i, j) { return i >= 0 && j >= 0 && i < W && j < H && steht(i + .5, j + .5); }
    function nah(px, py) { var b = null, bd = 1e9, i, j, q; for (j = Math.floor(py) - 2; j <= py + 2; j++) { for (i = Math.floor(px) - 2; i <= px + 2; i++) { if (ok(i, j)) { q = (i + .5 - px) * (i + .5 - px) + (j + .5 - py) * (j + .5 - py); if (q < bd) { bd = q; b = [i, j]; } } } } return b; }
    var s = nah(ax, ay), z = nah(bx, by), von = {}, q, c, i, n, d = [[1, 0], [-1, 0], [0, 1], [0, -1]], out = [];
    if (!s || !z) { return []; }
    q = [s]; von[key(s[0], s[1])] = -1;
    while (q.length) {
      c = q.shift(); if (c[0] === z[0] && c[1] === z[1]) { break; }
      for (i = 0; i < 4; i++) { n = [c[0] + d[i][0], c[1] + d[i][1]]; if (ok(n[0], n[1]) && von[key(n[0], n[1])] === undefined) { von[key(n[0], n[1])] = c; q.push(n); } }
    }
    c = z; if (von[key(z[0], z[1])] === undefined) { return []; }
    while (c !== -1) { out.unshift([c[0] + .5, c[1] + .5]); c = von[key(c[0], c[1])]; }
    return out;
  }
  return { W: W, H: H, RAUM: RAUM, GANG: GANG, MOEBEL: MOEBEL, SCHACHT: SCHACHT, NETZ: NETZ, REP: REP, tuerFelder: tuerFelder, tueren: tueren, zu: function () { return zu; }, heraus: heraus, AUFGABE: AUFGABE, KNOPF: KNOPF, boden: boden, steht: steht, schritt: schritt, sieht: sieht, sichtfeld: sichtfeld, raumBei: raumBei, weg: weg, platz: platz };
})();
