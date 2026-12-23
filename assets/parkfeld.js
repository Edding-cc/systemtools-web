/* edding – Parkfeld: Spielfeld von Parkplatzchaos (apps/parkplatz) und der Tagesaufgabe (apps/tagesaufgabe).
   Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1). Identische Kopie in systemtools-web und WP-web.apps. Braucht einzel.js.

   7×7-Parkplatz, Autos (2 Felder) und Transporter (3 Felder) fahren nur vor und zurück, das rote Auto muss rechts hinaus.
   Level-Kodierung: je Fahrzeug 2 Zeichen – Feld (0–48 als Zeichen aus ALPHA, links oben) + Art (a = Auto waagerecht,
   b = Transporter waagerecht, c = Auto senkrecht, d = Transporter senkrecht); das erste ist das rote Auto.
   Dieselben Regeln prüft der Server in api/_tag.php (tag_park).

     Parkfeld.parse(code)              Fahrzeuge V: [{h, len, fix, pos, face}]
     Parkfeld.grid(V, pos)             Belegung, 49 Felder: Nummer des Fahrzeugs oder -1
     Parkfeld.range(V, pos, v)         [kleinste, größte] freie Stelle für Fahrzeug v
     Parkfeld.won(pos)                 rotes Auto steht an der Ausfahrt
     Parkfeld.create(box, maxW, o)     Feld in box (mit <canvas>), liefert {draw, size, cancel}
         o.state()    Zustand {V, pos, hint: [v, Stelle] oder null, exit: {t} oder null} oder nichts
         o.down()     Tipp ins Feld; true = nicht ziehen
         o.move(v, p) Fahrzeug v wurde nach p geschoben
         o.after(ctx, G)  zeichnet nach dem Feld (optional) */
(function (w) {
  "use strict";
  var E = w.Einzel, N = 7, ROW = 3;
  var ALPHA = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  var RED = "#e53935";
  var COLORS = ["#1e88e5", "#43a047", "#fdd835", "#8e24aa", "#fb8c00", "#00acc1", "#ec407a", "#8d6e63", "#7cb342", "#3949ab", "#b0bec5", "#26a69a", "#f06292", "#ffb300"];

  /* ---------- Level lesen ---------- */
  function parse(code) {
    var V = [], k, cell, t;
    for (k = 0; k < code.length; k += 2) {
      cell = ALPHA.indexOf(code.charAt(k)); t = "abcd".indexOf(code.charAt(k + 1));
      var h = t < 2, len = t % 2 ? 3 : 2, r = Math.floor(cell / N), c = cell % N;
      V.push({ h: h, len: len, fix: h ? r : c, pos: h ? c : r, face: V.length === 0 ? 1 : ((cell * 7 + V.length * 3) % 5 < 2 ? -1 : 1) });
    }
    return V;
  }

  function grid(V, pos) {
    var g = [], k, v, j;
    for (k = 0; k < N * N; k++) { g.push(-1); }
    for (v = 0; v < V.length; v++) {
      for (j = 0; j < V[v].len; j++) { g[V[v].h ? V[v].fix * N + pos[v] + j : (pos[v] + j) * N + V[v].fix] = v; }
    }
    return g;
  }
  function cellAt(veh, p) { return veh.h ? veh.fix * N + p : p * N + veh.fix; }
  function range(V, pos, v) {
    var g = grid(V, pos), veh = V[v], lo = pos[v], hi = pos[v];
    while (lo > 0 && g[cellAt(veh, lo - 1)] < 0) { lo--; }
    while (hi + veh.len < N && g[cellAt(veh, hi + veh.len)] < 0) { hi++; }
    return [lo, hi];
  }
  function won(pos) { return pos[0] === N - 2; }

  function create(box, maxW, o) {
    var drag = null, st = null, G = E.canvas(box, maxW, 1, function () { draw(); }), ctx = G.ctx;

    function lay() { var m = G.W * 0.06; return { m: m, S: (G.W - 2 * m) / N }; }
    function vehRect(L, v, p) {
      var veh = st.V[v], x = veh.h ? p : veh.fix, y = veh.h ? veh.fix : p;
      return { x: L.m + x * L.S, y: L.m + y * L.S, w: (veh.h ? veh.len : 1) * L.S, h: (veh.h ? 1 : veh.len) * L.S };
    }
    function drawLot(L) {
      var W = G.W, H = G.H, k, S = L.S, m = L.m, ey = m + ROW * S;
      ctx.fillStyle = "#9aa0a6"; E.rr(ctx, 0, 0, W, H, W * 0.035); ctx.fill();                        // Bordstein
      ctx.fillStyle = "#c3c7cb"; E.rr(ctx, m * 0.3, m * 0.3, W - m * 0.6, H - m * 0.6, W * 0.03); ctx.fill();
      ctx.fillStyle = "#3d4248"; ctx.fillRect(m, m, S * N, S * N);                                       // Asphalt
      ctx.fillRect(m + S * N - 1, ey, m + 2, S);                                                          // Ausfahrt
      ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 1;
      for (k = 1; k < N; k++) {
        ctx.beginPath(); ctx.moveTo(m + k * S, m); ctx.lineTo(m + k * S, m + N * S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(m, m + k * S); ctx.lineTo(m + N * S, m + k * S); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = Math.max(1.5, S * 0.035);           // Parklinien-Ecken
      for (k = 0; k <= N; k++) {
        for (var j = 0; j <= N; j++) {
          var x = m + k * S, y = m + j * S, a = S * 0.12;
          ctx.beginPath(); ctx.moveTo(x - a, y); ctx.lineTo(x + a, y); ctx.moveTo(x, y - a); ctx.lineTo(x, y + a); ctx.stroke();
        }
      }
      /* Pfeile zur Ausfahrt */
      ctx.fillStyle = "rgba(255,255,255,.22)";
      ctx.beginPath(); ctx.moveTo(m + N * S - S * 0.15, ey + S / 2); ctx.lineTo(m + N * S - S * 0.4, ey + S * 0.3); ctx.lineTo(m + N * S - S * 0.4, ey + S * 0.7); ctx.closePath(); ctx.fill();
      /* Schranke */
      var open = st.exit ? Math.min(1, st.exit.t * 3) : 0, bx = m + N * S + m * 0.5, by = ey - S * 0.05;
      ctx.fillStyle = "#555"; ctx.beginPath(); ctx.arc(bx, by, m * 0.32, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(bx, by); ctx.rotate(-open * Math.PI / 2 * 0.95);
      var len = S * 1.08, bw = Math.max(3, S * 0.1), sg = len / 6;
      for (k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? "#ffffff" : "#e53935"; ctx.fillRect(-bw / 2, k * sg, bw, sg + 0.5); }
      ctx.restore();
    }
    /* Fahrzeug in eigenen Koordinaten: Spitze zeigt nach +x, Mitte im Ursprung */
    function car(veh, col, red, Lg, B) {
      var x0 = -Lg / 2, y0 = -B / 2, r = B * 0.26;
      ctx.fillStyle = "rgba(0,0,0,.35)"; E.rr(ctx, x0 + B * 0.04, y0 + B * 0.07, Lg, B, r); ctx.fill();    // Schatten
      ctx.fillStyle = col; E.rr(ctx, x0, y0, Lg, B, r); ctx.fill();
      if (veh.len === 2) {
        ctx.fillStyle = "rgba(255,255,255,.2)"; E.rr(ctx, -Lg * 0.24, y0 + B * 0.16, Lg * 0.36, B * 0.68, B * 0.14); ctx.fill();   // Dach
        ctx.fillStyle = "#1f2a35"; E.rr(ctx, Lg * 0.12, y0 + B * 0.14, Lg * 0.14, B * 0.72, B * 0.1); ctx.fill();                  // Frontscheibe
        E.rr(ctx, -Lg * 0.36, y0 + B * 0.18, Lg * 0.1, B * 0.64, B * 0.08); ctx.fill();                                             // Heckscheibe
      } else {
        ctx.fillStyle = "rgba(255,255,255,.28)"; E.rr(ctx, x0 + Lg * 0.04, y0 + B * 0.1, Lg * 0.6, B * 0.8, B * 0.08); ctx.fill(); // Laderaum
        ctx.strokeStyle = "rgba(0,0,0,.15)"; ctx.lineWidth = 1;
        for (var k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x0 + Lg * 0.04 + Lg * 0.15 * k, y0 + B * 0.14); ctx.lineTo(x0 + Lg * 0.04 + Lg * 0.15 * k, y0 + B * 0.86); ctx.stroke(); }
        ctx.fillStyle = "#1f2a35"; E.rr(ctx, Lg * 0.3, y0 + B * 0.14, Lg * 0.09, B * 0.72, B * 0.08); ctx.fill();                  // Frontscheibe
      }
      if (red) {                                                                                                                   // Rennstreifen
        ctx.fillStyle = "rgba(255,255,255,.9)";
        ctx.fillRect(x0 + Lg * 0.03, -B * 0.09, Lg * 0.94, B * 0.06); ctx.fillRect(x0 + Lg * 0.03, B * 0.03, Lg * 0.94, B * 0.06);
      }
      ctx.fillStyle = "#fff7c2";                                                                                                   // Scheinwerfer
      E.rr(ctx, Lg / 2 - B * 0.1, y0 + B * 0.1, B * 0.08, B * 0.18, B * 0.03); ctx.fill();
      E.rr(ctx, Lg / 2 - B * 0.1, B / 2 - B * 0.28, B * 0.08, B * 0.18, B * 0.03); ctx.fill();
      ctx.fillStyle = "#b71c1c";                                                                                                   // Rücklichter
      ctx.fillRect(x0 + B * 0.02, y0 + B * 0.1, B * 0.06, B * 0.16); ctx.fillRect(x0 + B * 0.02, B / 2 - B * 0.26, B * 0.06, B * 0.16);
    }
    function drawVeh(L, v, p, extraX, ghost) {
      var veh = st.V[v], R = vehRect(L, v, p), pad = L.S * 0.08, ang;
      var cx = R.x + R.w / 2 + (extraX || 0), cy = R.y + R.h / 2;
      ang = veh.h ? (veh.face > 0 ? 0 : Math.PI) : (veh.face > 0 ? Math.PI / 2 : -Math.PI / 2);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      var Lg = veh.len * L.S - 2 * pad, B = L.S - 2 * pad;
      if (ghost) {
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2, L.S * 0.05);
        if (ctx.setLineDash) { ctx.setLineDash([L.S * 0.12, L.S * 0.08]); }
        E.rr(ctx, -Lg / 2, -B / 2, Lg, B, B * 0.26); ctx.stroke();
        if (ctx.setLineDash) { ctx.setLineDash([]); }
      } else {
        car(veh, v === 0 ? RED : COLORS[(v - 1) % COLORS.length], v === 0, Lg, B);
      }
      ctx.restore();
    }
    function draw() {
      st = o.state();
      if (!st || !ctx) { return; }                                                 // ctx fehlt beim ersten Aufruf aus E.canvas
      var L = lay(), v, p;
      ctx.clearRect(0, 0, G.W, G.H);
      drawLot(L);
      if (st.hint) { drawVeh(L, st.hint[0], st.hint[1], 0, true); }
      for (v = 0; v < st.V.length; v++) {
        p = drag && drag.v === v ? drag.cur : st.pos[v];
        if (st.hint && st.hint[0] === v) {
          var R = vehRect(L, v, p);
          ctx.fillStyle = "rgba(255,235,59,.55)"; E.rr(ctx, R.x + L.S * 0.02, R.y + L.S * 0.02, R.w - L.S * 0.04, R.h - L.S * 0.04, L.S * 0.2); ctx.fill();
        }
        drawVeh(L, v, p, v === 0 && st.exit ? st.exit.t * st.exit.t * L.S * 4 : 0);
      }
      if (o.after) { o.after(ctx, G); }
    }

    function along(p, veh, L) { return ((veh.h ? p.x : p.y) - L.m) / L.S; }
    E.pointer(G.cv, {
      down: function (p) {
        st = o.state();
        if (!st || o.down()) { return; }
        var L = lay(), c = Math.floor((p.x - L.m) / L.S), r = Math.floor((p.y - L.m) / L.S);
        if (c < 0 || r < 0 || c >= N || r >= N) { return; }
        var v = grid(st.V, st.pos)[r * N + c];
        if (v < 0) { return; }
        var rg = range(st.V, st.pos, v);
        drag = { v: v, off: along(p, st.V[v], L) - st.pos[v], lo: rg[0], hi: rg[1], cur: st.pos[v] };
        draw();
      },
      move: function (p, down) {
        if (!drag || !down) { return; }
        var f = along(p, st.V[drag.v], lay()) - drag.off;
        drag.cur = Math.max(drag.lo, Math.min(drag.hi, f));
        draw();
      },
      up: function () {
        if (!drag) { return; }
        var v = drag.v, np = Math.round(drag.cur);
        drag = null;
        if (np !== st.pos[v]) { o.move(v, np); }
        draw();
      }
    });
    draw();
    return { draw: draw, size: G.size, cancel: function () { drag = null; } };
  }

  w.Parkfeld = { N: N, parse: parse, grid: grid, range: range, won: won, cellAt: cellAt, create: create };
})(window);
