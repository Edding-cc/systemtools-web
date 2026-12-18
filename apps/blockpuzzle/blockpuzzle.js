/* edding – Block-Puzzle. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/blockpuzzle/blockpuzzle.js). Braucht common.js, einzel.js, rangliste.js.

   Drei Teile liegen unten bereit. Teil aufs 8×8-Feld ziehen; volle Reihen und Spalten verschwinden. Sind alle drei
   gesetzt, kommen drei neue. Passt keins der übrigen Teile mehr, ist das Spiel vorbei.
   Punkte: 1 je Feld, für Reihen/Spalten 10, 30, 60, 100 … (mehrere auf einmal lohnen sich), Serie: +10 je weiterem Zug
   in Folge, der etwas abräumt. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, N = 8;
  var COLORS = ["#ef476f", "#f78c3b", "#ffd166", "#06d6a0", "#118ab2", "#9b5de5", "#e85d75", "#2ec4b6"];
  /* Formen als Liste [Zeile, Spalte]; w = Gewicht beim Ziehen */
  var SHAPES = [], DEFS = [
    { c: [[0, 0]], w: 2 },
    { c: [[0, 0], [0, 1]], w: 3, rot: 2 }, { c: [[0, 0], [0, 1], [0, 2]], w: 3, rot: 2 },
    { c: [[0, 0], [0, 1], [0, 2], [0, 3]], w: 2, rot: 2 }, { c: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], w: 1.4, rot: 2 },
    { c: [[0, 0], [0, 1], [1, 0], [1, 1]], w: 3 },
    { c: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]], w: 1 },
    { c: [[0, 0], [1, 0], [1, 1]], w: 3, rot: 4 },
    { c: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], w: 1.2, rot: 4 },
    { c: [[0, 0], [0, 1], [0, 2], [1, 1]], w: 1.5, rot: 4 },
    { c: [[0, 0], [1, 0], [2, 0], [2, 1]], w: 1.5, rot: 4 },
    { c: [[0, 1], [0, 2], [1, 0], [1, 1]], w: 1, rot: 2 }
  ];
  function norm(cells) {
    var mr = 99, mc = 99, out = [], k;
    for (k = 0; k < cells.length; k++) { mr = Math.min(mr, cells[k][0]); mc = Math.min(mc, cells[k][1]); }
    for (k = 0; k < cells.length; k++) { out.push([cells[k][0] - mr, cells[k][1] - mc]); }
    return out;
  }
  (function build() {
    var i, r, k, cells, ci = 0;
    for (i = 0; i < DEFS.length; i++) {
      cells = DEFS[i].c;
      for (r = 0; r < (DEFS[i].rot || 1); r++) {
        var h = 0, wd = 0, n = norm(cells);
        for (k = 0; k < n.length; k++) { h = Math.max(h, n[k][0] + 1); wd = Math.max(wd, n[k][1] + 1); }
        SHAPES.push({ cells: n, h: h, w: wd, wt: DEFS[i].w / (DEFS[i].rot || 1), col: ci % COLORS.length });
        cells = cells.map(function (p) { return [p[1], -p[0]]; });             // 90° drehen
      }
      ci++;
    }
  })();

  var box = $("#bpBoard"), G = E.canvas(box, 440, 1.42, function () { draw(); });
  var ctx = G.ctx;
  var st, drag = null, run = E.loop(step);

  function lay() {
    var W = G.W, m = W * 0.035, cs = (W - 2 * m) / N;
    return { m: m, cs: cs, gx: m, gy: m, ty: m + N * cs + W * 0.05, th: G.H - (m + N * cs + W * 0.05) - m };
  }
  function pickShape() {
    var tot = 0, k, r;
    for (k = 0; k < SHAPES.length; k++) { tot += SHAPES[k].wt; }
    r = Math.random() * tot;
    for (k = 0; k < SHAPES.length; k++) { r -= SHAPES[k].wt; if (r <= 0) { return SHAPES[k]; } }
    return SHAPES[0];
  }
  function fits(sh, r0, c0) {
    for (var k = 0; k < sh.cells.length; k++) {
      var r = r0 + sh.cells[k][0], c = c0 + sh.cells[k][1];
      if (r < 0 || c < 0 || r >= N || c >= N || st.grid[r][c] !== null) { return false; }
    }
    return true;
  }
  function fitsAnywhere(sh) {
    for (var r = 0; r <= N - sh.h; r++) { for (var c = 0; c <= N - sh.w; c++) { if (fits(sh, r, c)) { return true; } } }
    return false;
  }
  function refill() {
    var tries, k, ok;
    for (tries = 0; tries < 12; tries++) {
      st.tray = [pickShape(), pickShape(), pickShape()];
      for (ok = false, k = 0; k < 3; k++) { if (fitsAnywhere(st.tray[k])) { ok = true; } }
      if (ok) { break; }
    }
  }
  function newGame() {
    var r, c;
    st = { grid: [], score: 0, streak: 0, over: false, fx: [], t: 0, pop: [] };
    for (r = 0; r < N; r++) { st.grid.push([]); for (c = 0; c < N; c++) { st.grid[r].push(null); } }
    drag = null; refill(); hud(); msg("Teil aufs Feld ziehen"); draw(); run();
  }
  function hud() { $("#bpScore").textContent = st.score; $("#bpBest").textContent = store.get("bp.best", 0); }
  function msg(t) { $("#bpMsg").textContent = t; }

  /* Teil i an (r0, c0) setzen, Reihen/Spalten abräumen, Punkte zählen */
  function place(i, r0, c0) {
    var sh = st.tray[i], k, r, c, full, rows = [], cols = [], n;
    if (!sh || st.over || !fits(sh, r0, c0)) { return false; }
    for (k = 0; k < sh.cells.length; k++) { st.grid[r0 + sh.cells[k][0]][c0 + sh.cells[k][1]] = sh.col; st.pop.push({ r: r0 + sh.cells[k][0], c: c0 + sh.cells[k][1], t: 0 }); }
    st.score += sh.cells.length;
    st.tray[i] = null;
    for (r = 0; r < N; r++) { for (full = true, c = 0; c < N; c++) { if (st.grid[r][c] === null) { full = false; } } if (full) { rows.push(r); } }
    for (c = 0; c < N; c++) { for (full = true, r = 0; r < N; r++) { if (st.grid[r][c] === null) { full = false; } } if (full) { cols.push(c); } }
    n = rows.length + cols.length;
    SND.play(n ? "reihe" : "klick");
    if (n) {
      st.streak++;
      var pts = 10 * n * (n + 1) / 2 + 10 * (st.streak - 1);
      st.score += pts;
      for (k = 0; k < rows.length; k++) { for (c = 0; c < N; c++) { if (st.grid[rows[k]][c] !== null) { st.fx.push({ r: rows[k], c: c, col: st.grid[rows[k]][c], t: 0 }); st.grid[rows[k]][c] = null; } } }
      for (k = 0; k < cols.length; k++) { for (r = 0; r < N; r++) { if (st.grid[r][cols[k]] !== null) { st.fx.push({ r: r, c: cols[k], col: st.grid[r][cols[k]], t: 0 }); st.grid[r][cols[k]] = null; } } }
      msg((n > 1 ? n + " auf einmal! " : "") + "+" + pts + (st.streak > 1 ? " (Serie " + st.streak + ")" : ""));
    } else { st.streak = 0; msg(""); }
    if (!st.tray[0] && !st.tray[1] && !st.tray[2]) { refill(); }
    for (full = false, k = 0; k < 3; k++) { if (st.tray[k] && fitsAnywhere(st.tray[k])) { full = true; } }
    if (!full) {
      st.over = true; st.t = 0;
      var rec = E.finish({ key: "bp.best", score: st.score, board: "blockpuzzle", game: "Block-Puzzle" });
      msg("Kein Teil passt mehr – " + E.pts(st.score) + (rec ? " (Rekord)" : ""));
      SND.play(rec && st.score > 0 ? "sieg" : "aus", { delay: .3 });   // neuer Bestwert: Sieg-Ton
    }
    hud(); run();
    return true;
  }

  /* ---------- Ziehen ---------- */
  function slotAt(p) {
    var L = lay(), i = Math.floor(p.x / (G.W / 3));
    return p.y > L.ty - L.m && i >= 0 && i < 3 && st.tray[i] ? i : -1;
  }
  function target(p) {                                        // Zelle oben links unter dem gezogenen Teil
    var L = lay(), sh = st.tray[drag.i], lift = L.cs * 1.7;
    var x = p.x - sh.w * L.cs / 2, y = p.y - lift - sh.h * L.cs / 2;
    return { r: Math.round((y - L.gy) / L.cs), c: Math.round((x - L.gx) / L.cs), x: x, y: y };
  }
  E.pointer(G.cv, {
    down: function (p) {
      if (st.over) { if (st.t > 0.6) { newGame(); } return; }
      var i = slotAt(p);
      if (i >= 0) { drag = { i: i, p: p }; run(); }
    },
    move: function (p) { if (drag) { drag.p = p; run(); } },
    up: function (p) {
      if (!drag) { return; }
      var tg = target(p), i = drag.i;
      drag = null;
      if (!place(i, tg.r, tg.c)) { run(); }
    }
  });

  function step(dt) {
    var k;
    st.t += dt;
    for (k = st.fx.length - 1; k >= 0; k--) { st.fx[k].t += dt * 2.6; if (st.fx[k].t >= 1) { st.fx.splice(k, 1); } }
    for (k = st.pop.length - 1; k >= 0; k--) { st.pop[k].t += dt * 6; if (st.pop[k].t >= 1) { st.pop.splice(k, 1); } }
    draw();
    return !!drag || st.fx.length > 0 || st.pop.length > 0 || (st.over && st.t < 0.7);
  }

  /* ---------- Zeichnen ---------- */
  function block(x, y, s, col, a) {
    var g = s * 0.06;
    ctx.globalAlpha = a == null ? 1 : a;
    ctx.fillStyle = COLORS[col]; E.rr(ctx, x + g, y + g, s - 2 * g, s - 2 * g, s * 0.16); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.28)"; E.rr(ctx, x + g * 2, y + g * 2, s - 4 * g, (s - 4 * g) * 0.38, s * 0.12); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function piece(sh, x, y, s, a) { for (var k = 0; k < sh.cells.length; k++) { block(x + sh.cells[k][1] * s, y + sh.cells[k][0] * s, s, sh.col, a); } }
  function draw() {
    if (!st) { return; }
    var W = G.W, H = G.H, C = E.c(), L = lay(), r, c, k, f, tg = null, sh, okFit = false, rowsHi = {}, colsHi = {};
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = C.sf2; E.rr(ctx, 0, 0, W, H, W * 0.03); ctx.fill();
    if (drag) {
      sh = st.tray[drag.i]; tg = target(drag.p); okFit = fits(sh, tg.r, tg.c);
      if (okFit) {                                            // Vorschau: was würde abgeräumt?
        var tmp = {}, full;
        for (k = 0; k < sh.cells.length; k++) { tmp[(tg.r + sh.cells[k][0]) + "," + (tg.c + sh.cells[k][1])] = 1; }
        for (r = 0; r < N; r++) { for (full = true, c = 0; c < N; c++) { if (st.grid[r][c] === null && !tmp[r + "," + c]) { full = false; } } if (full) { rowsHi[r] = 1; } }
        for (c = 0; c < N; c++) { for (full = true, r = 0; r < N; r++) { if (st.grid[r][c] === null && !tmp[r + "," + c]) { full = false; } } if (full) { colsHi[c] = 1; } }
      }
    }
    for (r = 0; r < N; r++) {
      for (c = 0; c < N; c++) {
        var x = L.gx + c * L.cs, y = L.gy + r * L.cs;
        ctx.fillStyle = C.dark ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.07)"; E.rr(ctx, x + L.cs * 0.06, y + L.cs * 0.06, L.cs * 0.88, L.cs * 0.88, L.cs * 0.14); ctx.fill();
        if (st.grid[r][c] !== null) {
          var sc = 1;
          for (k = 0; k < st.pop.length; k++) { if (st.pop[k].r === r && st.pop[k].c === c) { sc = 0.8 + 0.2 * st.pop[k].t; } }
          block(x + L.cs * (1 - sc) / 2, y + L.cs * (1 - sc) / 2, L.cs * sc, st.grid[r][c], rowsHi[r] || colsHi[c] ? 0.55 : 1);
        }
      }
    }
    if (okFit) { for (k = 0; k < sh.cells.length; k++) { block(L.gx + (tg.c + sh.cells[k][1]) * L.cs, L.gy + (tg.r + sh.cells[k][0]) * L.cs, L.cs, sh.col, 0.35); } }
    for (k = 0; k < st.fx.length; k++) {
      f = st.fx[k];
      var s2 = L.cs * (1 + f.t * 0.5);
      block(L.gx + f.c * L.cs - (s2 - L.cs) / 2, L.gy + f.r * L.cs - (s2 - L.cs) / 2, s2, f.col, 1 - f.t);
    }
    // Ablage
    var ss = Math.min(L.cs * 0.55, L.th / 5.4);
    for (k = 0; k < 3; k++) {
      sh = st.tray[k];
      if (!sh || (drag && drag.i === k)) { continue; }
      piece(sh, W / 6 + k * W / 3 - sh.w * ss / 2, L.ty + L.th / 2 - sh.h * ss / 2, ss, fitsAnywhere(sh) ? 1 : 0.3);
    }
    if (drag) { sh = st.tray[drag.i]; piece(sh, tg.x, tg.y, L.cs, 0.92); }
    if (st.over && st.t > 0.3) { E.banner(ctx, W, H, E.pts(st.score), "Tippe für ein neues Spiel", L.gy + N * L.cs / 2); }
  }

  $("#bpNew").onclick = function () { newGame(); };
  newGame();

  w.__bp = { s: function () { return st; }, place: place, fitsAnywhere: fitsAnywhere, fits: fits, SHAPES: SHAPES };
})(window, document);
