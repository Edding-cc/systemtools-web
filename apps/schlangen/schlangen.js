/* edding – Schlangen-Duell. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Zwei Schlangen ziehen eine Spur hinter sich her. Tippe links oder rechts auf deine Hälfte, um nach links oder rechts
   abzubiegen. Wer gegen eine Wand oder eine Spur fährt, verliert die Runde. */
(function (w, d) {
  "use strict";
  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];               // 0 hoch, 1 rechts, 2 runter, 3 links
  var TICK = { slow: 150, mid: 115, fast: 85 };
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, cell = 14, cols = 0, rows = 0, grid, sn = [], timer = 0, loopId = 0, playing = false;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(f, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = 24; cell = Math.floor(W / cols); rows = Math.floor(H / cell);
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    var h = function (x, y) {
      var s = y > H / 2 ? 0 : 1;
      if (s === 1 && Duell.cpu()) { return; }
      var left = s === 0 ? x < W / 2 : x > W / 2;          // oben sitzt man gegenüber: links ist rechts
      turn(s, left ? 3 : 1);
    };
    function xy(e) { var r = cv.getBoundingClientRect(); h(e.clientX - r.left, e.clientY - r.top); }
    if (w.PointerEvent) { cv.addEventListener("pointerdown", function (e) { e.preventDefault(); xy(e); }, false); }
    else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { xy(e.changedTouches[i]); } }, false);
      cv.addEventListener("mousedown", xy, false);
    }
  }
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas() || !playing) { return; }
    var k = e.keyCode;
    if (k === 37) { turn(0, 3); } else if (k === 39) { turn(0, 1); }
    else if (!Duell.cpu() && k === 65) { turn(1, 1); } else if (!Duell.cpu() && k === 68) { turn(1, 3); }
  }, false);
  /* Abbiegen relativ zur Fahrtrichtung: rel 3 = links, 1 = rechts; bis zu zwei Wünsche vormerken */
  function turn(s, rel) {
    if (!playing || !sn[s]) { return; }
    var q = sn[s].q, base = q.length ? q[q.length - 1] : sn[s].dir;
    if (q.length < 2) { q.push((base + rel) % 4); }
  }
  function free(x, y) { return x >= 0 && y >= 0 && x < cols && y < rows && !grid[y * cols + x]; }
  var moved = false;
  function reset() {
    moved = false; grid = []; for (var i = 0; i < cols * rows; i++) { grid.push(0); }
    sn[0] = { x: Math.floor(cols / 2) - 1, y: rows - 3, dir: 0, q: [], dead: false };
    sn[1] = { x: Math.floor(cols / 2), y: 2, dir: 2, q: [], dead: false };
    grid[sn[0].y * cols + sn[0].x] = 1; grid[sn[1].y * cols + sn[1].x] = 2;
  }

  /* ---------- Gerät ---------- */
  function flood(sx, sy, limit, extra) {
    var seen = {}, st = [[sx, sy]], n = 0, p, k, nx, ny, key;
    seen[sx + "," + sy] = 1;
    while (st.length && n < limit) {
      p = st.pop(); n++;
      for (k = 0; k < 4; k++) {
        nx = p[0] + DX[k]; ny = p[1] + DY[k]; key = nx + "," + ny;
        if (!seen[key] && free(nx, ny) && key !== extra) { seen[key] = 1; st.push([nx, ny]); }
      }
    }
    return n;
  }
  function cpuThink() {
    var s = sn[1], o = sn[0], opts = [s.dir, (s.dir + 3) % 4, (s.dir + 1) % 4], best = s.dir, bv = -1, i, dir, nx, ny, v;
    for (i = 0; i < 3; i++) {
      dir = opts[i]; nx = s.x + DX[dir]; ny = s.y + DY[dir];
      if (!free(nx, ny)) { continue; }
      if (cfg.level === "easy") { v = 10 + (i === 0 ? 5 : 0) + rnd(8); }
      else {
        v = flood(nx, ny, cfg.level === "hard" ? 600 : 250, (o.x + DX[o.dir]) + "," + (o.y + DY[o.dir])) * 10 + (i === 0 ? 4 : 0);
        if (cfg.level === "hard") { v -= (Math.abs(nx - o.x) + Math.abs(ny - o.y)) * 0.5; }
      }
      if (v > bv) { bv = v; best = dir; }
    }
    if (cfg.level === "easy" && rnd(100) < 12) { best = opts[rnd(3)]; }
    s.q = [best];
  }

  function tick() {
    if (!playing || !Duell.live()) { return; }
    var k, s, nx = [], ny = [];
    if (Duell.cpu()) { cpuThink(); }
    moved = true;
    for (k = 0; k < 2; k++) {
      s = sn[k];
      if (s.q.length) { var nd = s.q.shift(); if ((nd + 2) % 4 !== s.dir) { s.dir = nd; } }
      nx[k] = s.x + DX[s.dir]; ny[k] = s.y + DY[s.dir];
    }
    var dead0 = !free(nx[0], ny[0]), dead1 = !free(nx[1], ny[1]);
    if (nx[0] === nx[1] && ny[0] === ny[1]) { dead0 = dead1 = true; }
    for (k = 0; k < 2; k++) { sn[k].x = nx[k]; sn[k].y = ny[k]; if (free(nx[k], ny[k])) { grid[ny[k] * cols + nx[k]] = k + 1; } }
    if (dead0 || dead1) {
      playing = false; sn[0].dead = dead0; sn[1].dead = dead1;
      if (dead0 && dead1) { Duell.none("Beide gecrasht"); }
      else { Duell.point(dead0 ? 1 : 0, "Gewonnen!", "Gecrasht"); }
      return;
    }
    timer = setTimeout(tick, TICK[cfg.opt.t]);
  }

  function draw() {
    var C = Duell.colors, ox = Math.floor((W - cols * cell) / 2), oy = Math.floor((H - rows * cell) / 2), i, x, y, v;
    ctx.fillStyle = "#0d0f1a"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#151a2c"; ctx.fillRect(ox, oy, cols * cell, rows * cell);
    ctx.strokeStyle = "rgba(255,255,255,.04)"; ctx.lineWidth = 1; ctx.beginPath();
    for (x = 0; x <= cols; x++) { ctx.moveTo(ox + x * cell + 0.5, oy); ctx.lineTo(ox + x * cell + 0.5, oy + rows * cell); }
    for (y = 0; y <= rows; y++) { ctx.moveTo(ox, oy + y * cell + 0.5); ctx.lineTo(ox + cols * cell, oy + y * cell + 0.5); }
    ctx.stroke();
    if (grid) {
      for (i = 0; i < grid.length; i++) {
        v = grid[i]; if (!v) { continue; }
        ctx.fillStyle = C[v - 1]; ctx.globalAlpha = 0.75;
        ctx.fillRect(ox + (i % cols) * cell + 1, oy + Math.floor(i / cols) * cell + 1, cell - 2, cell - 2);
      }
      ctx.globalAlpha = 1;
      for (i = 0; i < 2; i++) {
        if (!sn[i]) { continue; }
        ctx.fillStyle = sn[i].dead ? "#fff" : C[i];
        ctx.beginPath(); ctx.arc(ox + sn[i].x * cell + cell / 2, oy + sn[i].y * cell + cell / 2, cell * 0.62, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (!playing && !moved) {
      hint(H * 0.78, false);
      if (!Duell.cpu()) { hint(H * 0.22, true); }
    }
  }
  function hint(y, flip) {
    ctx.save(); ctx.translate(W / 2, y); if (flip) { ctx.rotate(Math.PI); }
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.font = "700 18px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("◀ links tippen      rechts tippen ▶", 0, 0);
    ctx.restore();
  }
  function loop() { var id = ++loopId; (function f() { if (id !== loopId || !Duell.canvas()) { return; } draw(); rAF(f); })(); }

  Duell.init({
    game: "schlangen", title: "Schlangen-Duell", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "t", label: "Tempo", values: [["slow", "Gemütlich"], ["mid", "Normal"], ["fast", "Schnell"]], def: "mid" }],
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; clearTimeout(timer); setup(); reset(); playing = false; loop(); },
    round: function () { clearTimeout(timer); reset(); playing = true; timer = setTimeout(tick, 400); },
    stop: function () { playing = false; clearTimeout(timer); loopId++; }
  });
})(window, document);
