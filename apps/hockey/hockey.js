/* edding – Luft-Hockey. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Jeder steuert seinen Schläger mit dem Finger in seiner Hälfte (mehrere Finger gleichzeitig gehen) und versucht,
   den Puck ins gegnerische Tor zu schießen. Gegen das Gerät verteidigt und greift es je nach Stufe schneller an. */
(function (w, d) {
  "use strict";
  var SPEED = { easy: 0.55, mid: 0.95, hard: 1.45 };          // Gerät: Schlägertempo in Feldhöhen pro Sekunde
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, R = 0, PR = 0, GW = 0;
  var puck, pad = [], ptr = {}, loopId = 0, lastT = 0, playing = false;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var m = Math.min(W, H * 0.6);
    R = Math.max(12, m * 0.045); PR = Math.max(22, m * 0.085); GW = W * 0.4;
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    w.addEventListener("resize", function () { if (Duell.canvas() === cv) { size(); } }, false);
    function xy(e) { return Duell.pos(e, cv); }
    function down(id, e) { var p = xy(e), s = p[1] > H / 2 ? 0 : 1; if (s === 1 && Duell.cpu()) { return; } ptr[id] = s; aim(s, p); }
    function move(id, e) { if (ptr[id] === undefined) { return; } aim(ptr[id], xy(e)); }
    function up(id) { delete ptr[id]; }
    if (w.PointerEvent) {
      cv.addEventListener("pointerdown", function (e) { e.preventDefault(); if (cv.setPointerCapture) { try { cv.setPointerCapture(e.pointerId); } catch (x) {} } down(e.pointerId, e); }, false);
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
      w.addEventListener("mouseup", function () { md = false; up("m"); }, false);
    }
  }
  /* Ziel für einen Schläger setzen, auf die eigene Hälfte begrenzt */
  function aim(s, p) {
    var x = Math.max(PR, Math.min(W - PR, p[0])), y = p[1];
    y = s === 0 ? Math.max(H / 2 + PR, Math.min(H - PR, y)) : Math.max(PR, Math.min(H / 2 - PR, y));
    pad[s].tx = x; pad[s].ty = y;
  }
  function reset(toward) {
    puck = { x: W / 2, y: toward === 0 ? H * 0.62 : toward === 1 ? H * 0.38 : H / 2, vx: 0, vy: 0 };
    pad[0] = { x: W / 2, y: H - PR * 1.6, vx: 0, vy: 0, tx: W / 2, ty: H - PR * 1.6 };
    pad[1] = { x: W / 2, y: PR * 1.6, vx: 0, vy: 0, tx: W / 2, ty: PR * 1.6 };
  }

  function cpu(dt) {
    var p = pad[1], maxV = SPEED[cfg.level] * H, tx, ty;
    if (puck.y < H / 2 + R) {
      // angreifen: von oberhalb des Pucks in Richtung unteres Tor stoßen
      var gx = W / 2, gy = H, dx = puck.x - gx, dy = puck.y - gy, l = Math.sqrt(dx * dx + dy * dy) || 1;
      tx = puck.x + dx / l * (PR + R) * 0.6; ty = puck.y + dy / l * (PR + R) * 0.6;
      if (p.y > puck.y - 4) { tx = puck.x + (p.x < puck.x ? -1 : 1) * (PR + R); ty = puck.y - (PR + R); }   // erst hinter den Puck
      if (cfg.level === "hard" && puck.vy < 0 && Math.abs(p.x - puck.x) < PR * 2) { tx = puck.x; ty = puck.y; }
    } else {
      // verteidigen: vor dem eigenen Tor auf Höhe des Pucks
      tx = W / 2 + (puck.x - W / 2) * 0.55; ty = PR * 1.8;
    }
    var ddx = tx - p.x, ddy = ty - p.y, dist = Math.sqrt(ddx * ddx + ddy * ddy), step = maxV * dt;
    if (cfg.level === "easy") { step *= 0.7 + Math.random() * 0.3; }
    if (dist > step) { ddx = ddx / dist * step; ddy = ddy / dist * step; }
    p.tx = Math.max(PR, Math.min(W - PR, p.x + ddx)); p.ty = Math.max(PR, Math.min(H / 2 - PR, p.y + ddy));
  }
  function stepPads(dt) {
    for (var s = 0; s < 2; s++) {
      var p = pad[s], nx = p.tx, ny = p.ty;
      p.vx = (nx - p.x) / dt; p.vy = (ny - p.y) / dt;
      var vmax = H * 6, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (v > vmax) { p.vx *= vmax / v; p.vy *= vmax / v; }
      p.x = nx; p.y = ny;
    }
  }
  function collide(p) {
    var dx = puck.x - p.x, dy = puck.y - p.y, dist = Math.sqrt(dx * dx + dy * dy), min = R + PR;
    if (dist >= min || dist === 0) { return; }
    var nx = dx / dist, ny = dy / dist;
    puck.x = p.x + nx * min; puck.y = p.y + ny * min;
    var rvx = puck.vx - p.vx, rvy = puck.vy - p.vy, vn = rvx * nx + rvy * ny;
    if (vn < 0) { puck.vx -= 1.9 * vn * nx; puck.vy -= 1.9 * vn * ny; SND.play("abprall"); }
  }
  function physics(dt) {
    var maxV = H * 3.2, v, g0 = W / 2 - GW / 2, g1 = W / 2 + GW / 2;
    puck.x += puck.vx * dt; puck.y += puck.vy * dt;
    var f = Math.pow(0.992, dt * 60); puck.vx *= f; puck.vy *= f;
    if (puck.x < R) { puck.x = R; puck.vx = Math.abs(puck.vx) * 0.9; SND.play("abprall", { vol: .5 }); }
    if (puck.x > W - R) { puck.x = W - R; puck.vx = -Math.abs(puck.vx) * 0.9; SND.play("abprall", { vol: .5 }); }
    var inGoal = puck.x > g0 + R * 0.3 && puck.x < g1 - R * 0.3;
    if (puck.y < R && !inGoal) { puck.y = R; puck.vy = Math.abs(puck.vy) * 0.9; SND.play("abprall", { vol: .5 }); }
    if (puck.y > H - R && !inGoal) { puck.y = H - R; puck.vy = -Math.abs(puck.vy) * 0.9; SND.play("abprall", { vol: .5 }); }
    collide(pad[0]); collide(pad[1]);
    v = Math.sqrt(puck.vx * puck.vx + puck.vy * puck.vy);
    if (v > maxV) { puck.vx *= maxV / v; puck.vy *= maxV / v; }
    if (puck.y < -R) { goal(0); } else if (puck.y > H + R) { goal(1); }
  }
  function goal(scorer) {
    playing = false;
    Duell.point(scorer, "Tor!", "Gegentor");
  }

  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live()) {
      var n = Math.ceil(dt / 0.006), k, h = dt / n;
      for (k = 0; k < n && playing; k++) { if (Duell.cpu()) { cpu(h); } stepPads(h); physics(h); }
    }
    draw();
  }
  function loop() {
    var id = ++loopId; lastT = 0;
    (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })();
  }

  function circle(x, y, r, fill, stroke, lw) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw || 2; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function draw() {
    var C = Duell.colors;
    ctx.fillStyle = "#0f2a3d"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(160,220,255,.35)"; ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, W - 6, H - 6);
    ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
    circle(W / 2, H / 2, Math.min(W, H) * 0.14, null, "rgba(160,220,255,.35)", 3);
    ctx.beginPath(); ctx.arc(W / 2, 0, GW * 0.6, 0, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H, GW * 0.6, Math.PI, Math.PI * 2); ctx.stroke();
    // Tore
    ctx.fillStyle = C[1]; ctx.fillRect(W / 2 - GW / 2, 0, GW, 6);
    ctx.fillStyle = C[0]; ctx.fillRect(W / 2 - GW / 2, H - 6, GW, 6);
    if (!puck) { return; }
    circle(puck.x, puck.y, R, "#f4f7fb", "#9fb3c8", 3);
    for (var s = 0; s < 2; s++) {
      circle(pad[s].x, pad[s].y, PR, C[s], "rgba(255,255,255,.85)", 4);
      circle(pad[s].x, pad[s].y, PR * 0.42, "rgba(255,255,255,.35)");
    }
  }

  Duell.init({
    game: "hockey", title: "Luft-Hockey", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); ptr = {}; reset(-1); playing = false; loop(); },
    round: function () { var last = puck ? (puck.y < 0 ? 1 : puck.y > H ? 0 : rnd(2)) : rnd(2); reset(last); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
})(window, document);
