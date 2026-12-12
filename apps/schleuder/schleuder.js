/* edding – Schleuder-Puck. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Jede Seite hat Pucks. Zieh einen Puck auf deiner Seite nach hinten und lass los: er saust los, hoffentlich durch das
   Loch in der Mitte auf die andere Seite. Wer zuerst keinen Puck mehr auf seiner Seite hat, gewinnt die Runde. */
(function (w, d) {
  "use strict";
  var CPU = { easy: { wait: [1300, 2200], err: 0.30 }, mid: { wait: [850, 1500], err: 0.16 }, hard: { wait: [500, 950], err: 0.07 } };
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, M = 20, R = 14, GAP = 80, TH = 14, pucks = [], drag = {}, loopId = 0, lastT = 0, playing = false, cpuT = 0, emptySince = [0, 0];
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.max(11, Math.min(W, H * 0.6) * 0.042); GAP = R * 3.4; TH = Math.max(10, R * 0.8);
    M = Math.max(18, Math.round(Math.min(W, H) * 0.07));                     // Abstand des Spielfelds zum Bildschirmrand
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    function xy(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function down(id, e) {
      if (!playing) { return; }
      var p = xy(e), s = p[1] > H / 2 ? 0 : 1, i, best = -1, bd = (R * 2.2) * (R * 2.2), dx, dy;
      if (s === 1 && Duell.cpu()) { return; }
      for (i = 0; i < pucks.length; i++) {
        if (side(pucks[i]) !== s || busyPuck(i)) { continue; }
        dx = pucks[i].x - p[0]; dy = pucks[i].y - p[1];
        if (dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = i; }
      }
      if (best >= 0) { drag[id] = { i: best, s: s, x: p[0], y: p[1] }; pucks[best].vx = pucks[best].vy = 0; pucks[best].held = true; }
    }
    function move(id, e) { if (drag[id]) { var p = xy(e); drag[id].x = p[0]; drag[id].y = p[1]; } }
    function up(id) { var g = drag[id]; if (!g) { return; } delete drag[id]; shoot(g.i, g.s, g.x, g.y); }
    if (w.PointerEvent) {
      cv.addEventListener("pointerdown", function (e) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} down(e.pointerId, e); }, false);
      cv.addEventListener("pointermove", function (e) { move(e.pointerId, e); }, false);
      cv.addEventListener("pointerup", function (e) { up(e.pointerId); }, false);
      cv.addEventListener("pointercancel", function (e) { up(e.pointerId); }, false);
    } else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
      cv.addEventListener("touchmove", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { move(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
      cv.addEventListener("touchend", function (e) { for (var i = 0; i < e.changedTouches.length; i++) { up(e.changedTouches[i].identifier); } }, false);
      var md = false;
      cv.addEventListener("mousedown", function (e) { md = true; down("m", e); }, false);
      w.addEventListener("mousemove", function (e) { if (md) { move("m", e); } }, false);
      w.addEventListener("mouseup", function () { if (md) { md = false; up("m"); } }, false);
    }
  }
  function side(p) { return p.y > H / 2 ? 0 : 1; }
  function busyPuck(i) { for (var k in drag) { if (drag.hasOwnProperty(k) && drag[k].i === i) { return true; } } return false; }
  /* Loslassen: Zug nach hinten wird zum Schuss nach vorn */
  function shoot(i, s, px, py) {
    var p = pucks[i]; p.held = false;
    if (!p || side(p) !== s) { return; }
    var dx = p.x - px, dy = p.y - py, l = Math.sqrt(dx * dx + dy * dy);
    if ((s === 0 && dy > -R * 0.3) || (s === 1 && dy < R * 0.3) || l < R * 0.8) { return; }   // nicht nach hinten gezogen
    var pow = Math.min(l, H * 0.3) / (H * 0.3), v = H * (0.9 + pow * 2.6);
    p.vx = dx / l * v; p.vy = dy / l * v;
  }
  function reset() {
    pucks = []; drag = {};
    var n = +cfg.opt.n, k, row, x, y;
    for (var s = 0; s < 2; s++) {
      for (k = 0; k < n; k++) {
        row = Math.floor(k / 5); x = W * (0.16 + (k % 5) * 0.17); y = s === 0 ? H - M - R * 2.2 - row * R * 2.6 : M + R * 2.2 + row * R * 2.6;
        pucks.push({ x: x, y: y, vx: 0, vy: 0, held: false, own: s });
      }
    }
  }
  function cpuShoot() {
    clearTimeout(cpuT);
    if (!playing || !Duell.cpu()) { return; }
    var c = CPU[cfg.level], i, cand = [], p, tx, ty, dx, dy, l;
    for (i = 0; i < pucks.length; i++) {
      p = pucks[i];
      if (side(p) === 1 && Math.abs(p.vx) + Math.abs(p.vy) < H * 0.05 && p.y < H / 2 - TH - R) { cand.push(i); }
    }
    if (cand.length) {
      // am liebsten einen Puck nahe der Mitte
      cand.sort(function (a, b) { return Math.abs(pucks[a].x - W / 2) - Math.abs(pucks[b].x - W / 2); });
      i = cand[cfg.level === "easy" ? rnd(cand.length) : 0]; p = pucks[i];
      tx = W / 2 + (Math.random() - 0.5) * GAP * (0.3 + c.err * 6); ty = H / 2;
      dx = tx - p.x; dy = ty - p.y; l = Math.sqrt(dx * dx + dy * dy) || 1;
      var v = H * (1.9 + Math.random() * 0.9) * (1 - c.err * (Math.random() - 0.5));
      p.vx = dx / l * v; p.vy = dy / l * v;
    }
    cpuT = setTimeout(cpuShoot, c.wait[0] + rnd(c.wait[1] - c.wait[0]));
  }

  /* ---------- Physik ---------- */
  function wallHit(p) {
    var y0 = H / 2 - TH / 2, y1 = H / 2 + TH / 2, g0 = W / 2 - GAP / 2, g1 = W / 2 + GAP / 2, rects = [[0, g0], [g1, W]], k, cx, cy, dx, dy, dd;
    for (k = 0; k < 2; k++) {
      cx = Math.max(rects[k][0], Math.min(rects[k][1], p.x)); cy = Math.max(y0, Math.min(y1, p.y));
      dx = p.x - cx; dy = p.y - cy; dd = dx * dx + dy * dy;
      if (dd < R * R) {
        var dist = Math.sqrt(dd) || 0.001, nx = dd ? dx / dist : 0, ny = dd ? dy / dist : (p.y < H / 2 ? -1 : 1);
        p.x = cx + nx * R; p.y = cy + ny * R;
        var vn = p.vx * nx + p.vy * ny;
        if (vn < 0) { p.vx -= 1.7 * vn * nx; p.vy -= 1.7 * vn * ny; }
      }
    }
  }
  function physics(dt) {
    var i, j, p, q, f = Math.pow(0.986, dt * 60), dx, dy, dist, nx, ny, rv;
    for (i = 0; i < pucks.length; i++) {
      p = pucks[i]; if (p.held) { continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= f; p.vy *= f;
      if (Math.abs(p.vx) + Math.abs(p.vy) < 4) { p.vx = p.vy = 0; }
      if (p.x < M + R) { p.x = M + R; p.vx = Math.abs(p.vx) * 0.8; } if (p.x > W - M - R) { p.x = W - M - R; p.vx = -Math.abs(p.vx) * 0.8; }
      if (p.y < M + R) { p.y = M + R; p.vy = Math.abs(p.vy) * 0.8; } if (p.y > H - M - R) { p.y = H - M - R; p.vy = -Math.abs(p.vy) * 0.8; }
      wallHit(p);
    }
    for (i = 0; i < pucks.length; i++) {
      for (j = i + 1; j < pucks.length; j++) {
        p = pucks[i]; q = pucks[j]; dx = q.x - p.x; dy = q.y - p.y; dist = dx * dx + dy * dy;
        if (dist >= 4 * R * R || dist === 0) { continue; }
        dist = Math.sqrt(dist); nx = dx / dist; ny = dy / dist;
        var push = (2 * R - dist) / 2;
        if (!p.held) { p.x -= nx * push; p.y -= ny * push; } if (!q.held) { q.x += nx * push; q.y += ny * push; }
        rv = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (rv < 0) {
          var imp = -rv * 0.95;
          if (p.held) { q.vx += imp * 2 * nx; q.vy += imp * 2 * ny; }
          else if (q.held) { p.vx -= imp * 2 * nx; p.vy -= imp * 2 * ny; }
          else { p.vx -= imp * nx; p.vy -= imp * ny; q.vx += imp * nx; q.vy += imp * ny; }
        }
      }
    }
  }
  function check(now) {
    var cnt = [0, 0], i, s;
    for (i = 0; i < pucks.length; i++) { cnt[side(pucks[i])]++; }
    for (s = 0; s < 2; s++) {
      if (cnt[s] === 0) { if (!emptySince[s]) { emptySince[s] = now; } else if (now - emptySince[s] > 600) { playing = false; clearTimeout(cpuT); Duell.point(s, "Alle drüben!", "Zu langsam"); return; } }
      else { emptySince[s] = 0; }
    }
  }
  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live()) {
      var n = Math.ceil(dt / 0.005), k;
      for (k = 0; k < n; k++) { physics(dt / n); }
      check(t);
    }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  function draw() {
    var C = Duell.colors, i, p, k, g;
    ctx.fillStyle = "#3a2717"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#5a3d24"; ctx.fillRect(M * 0.45, M * 0.45, W - M * 0.9, H - M * 0.9);
    ctx.fillStyle = "#c99a62"; ctx.fillRect(M, M, W - 2 * M, H - 2 * M);
    ctx.fillStyle = "rgba(0,0,0,.06)"; for (k = M; k < H - M; k += 18) { ctx.fillRect(M, k, W - 2 * M, Math.min(8, H - M - k)); }
    ctx.fillStyle = "#5a3a1f";
    ctx.fillRect(0, H / 2 - TH / 2, W / 2 - GAP / 2, TH); ctx.fillRect(W / 2 + GAP / 2, H / 2 - TH / 2, W / 2 - GAP / 2, TH);
    // Gummibänder an den Enden
    ctx.strokeStyle = "rgba(40,25,10,.5)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(M, H - M - R * 1.2); ctx.lineTo(W - M, H - M - R * 1.2); ctx.moveTo(M, M + R * 1.2); ctx.lineTo(W - M, M + R * 1.2); ctx.stroke();
    for (k in drag) {
      if (!drag.hasOwnProperty(k)) { continue; }
      g = drag[k]; p = pucks[g.i];
      ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + (p.x - g.x) * 1.6, p.y + (p.y - g.y) * 1.6); ctx.stroke(); ctx.setLineDash([]);
    }
    for (i = 0; i < pucks.length; i++) {
      p = pucks[i];
      ctx.beginPath(); ctx.arc(p.x, p.y + 2, R, 0, Math.PI * 2); ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fillStyle = C[p.own]; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = p.held ? "#fff" : "rgba(255,255,255,.6)"; ctx.stroke();
    }
  }

  Duell.init({
    game: "schleuder", title: "Schleuder-Puck", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "n", label: "Pucks je Seite", values: [["3", "3"], ["5", "5"], ["7", "7"]], def: "5" }],
    goal: [1, 2, 3], goalDef: 2,
    start: function (c) { cfg = c; setup(); playing = false; reset(); loop(); },
    round: function () { reset(); emptySince = [0, 0]; playing = true; cpuT = setTimeout(cpuShoot, 900); },
    stop: function () { playing = false; clearTimeout(cpuT); loopId++; }
  });
})(window, document);
