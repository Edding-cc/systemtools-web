/* edding – Schlangen-Duell. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Zwei Schlangen gleiten frei übers Feld (wie bei slither.io) und werden mit der Zeit langsam länger. Jeder lenkt mit
   seinem eigenen Joystick: Finger in die eigene Hälfte setzen und in die gewünschte Richtung ziehen. Wer mit dem Kopf
   gegen den Rand oder den Körper der anderen Schlange stößt, verliert die Runde. */
(function (w, d) {
  "use strict";
  var SPEED = { slow: 0.13, mid: 0.17, fast: 0.22 };                 // Feldhöhen pro Sekunde
  var AI = { easy: { look: 0.4, think: 0.28, hunt: 0.2 }, mid: { look: 0.7, think: 0.14, hunt: 0.55 }, hard: { look: 1.0, think: 0.07, hunt: 0.85 } };
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, M = 10, BR = 8, V = 100, TURN = 4.2, loopId = 0, lastT = 0, playing = false, tRound = 0;
  var sn = [], joy = [null, null], ptr = {}, keys = {}, dead = [false, false], cpuT = 0;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    M = Math.max(10, Math.round(Math.min(W, H) * 0.03)); BR = Math.max(6, Math.min(W, H) * 0.022);
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    w.addEventListener("resize", function () { if (Duell.canvas() === cv) { size(); } }, false);
    function xy(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function down(id, e) {
      var p = xy(e), s = p[1] > H / 2 ? 0 : 1;
      if (s === 1 && Duell.cpu()) { return; }
      ptr[id] = s; joy[s] = { x0: p[0], y0: p[1], x: p[0], y: p[1] };
    }
    function move(id, e) { var s = ptr[id]; if (s === undefined || !joy[s]) { return; } var p = xy(e); joy[s].x = p[0]; joy[s].y = p[1]; }
    function up(id) { var s = ptr[id]; if (s === undefined) { return; } delete ptr[id]; joy[s] = null; }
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
  d.addEventListener("keydown", function (e) { if (!Duell.canvas()) { return; } keys[e.keyCode] = true; if (e.keyCode >= 37 && e.keyCode <= 40 && e.preventDefault) { e.preventDefault(); } }, false);
  d.addEventListener("keyup", function (e) { delete keys[e.keyCode]; }, false);

  function snake(x, y, a) {
    var s = { x: x, y: y, a: a, want: a, len: H * 0.12, pts: [] }, k;
    for (k = 0; k < 30; k++) { s.pts.push([x - Math.cos(a) * k * 3, y - Math.sin(a) * k * 3]); }
    return s;
  }
  function reset() {
    V = SPEED[cfg.opt.t || "mid"] * H; tRound = 0; dead = [false, false]; joy = [null, null]; ptr = {}; cpuT = 0;
    sn = [snake(W * 0.3, H * 0.78, -Math.PI / 2 + 0.25), snake(W * 0.7, H * 0.22, Math.PI / 2 + 0.25)];
  }
  function norm(a) { while (a > Math.PI) { a -= 2 * Math.PI; } while (a < -Math.PI) { a += 2 * Math.PI; } return a; }

  /* ---------- Gerät: vorausschauen, Wänden und Körpern ausweichen, dem anderen den Weg abschneiden ---------- */
  function danger(s, x, y) {
    if (x < M + BR || x > W - M - BR || y < M + BR || y > H - M - BR) { return true; }
    var o = sn[1 - s], i, rr = BR * 2.2 * BR * 2.2;
    for (i = 0; i < o.pts.length; i += 2) { var dx = o.pts[i][0] - x, dy = o.pts[i][1] - y; if (dx * dx + dy * dy < rr) { return true; } }
    return false;
  }
  function safeDist(s, a, look) {
    var q = sn[s], t, st = look / 8;
    for (t = st; t <= look; t += st) { if (danger(s, q.x + Math.cos(a) * V * t, q.y + Math.sin(a) * V * t)) { return t; } }
    return look + 1;
  }
  function cpu(dt) {
    var k = AI[cfg.level], me = sn[1], op = sn[0];
    cpuT -= dt; if (cpuT > 0) { return; }
    cpuT = k.think;
    // Wunsch: vor den Kopf des anderen (abschneiden) oder einfach in die freie Mitte
    var lead = 0.8, tx = op.x + Math.cos(op.a) * V * lead, ty = op.y + Math.sin(op.a) * V * lead;
    if (Math.random() > k.hunt) { tx = W / 2 + (Math.random() - 0.5) * W * 0.5; ty = H / 2 + (Math.random() - 0.5) * H * 0.5; }
    var want = Math.atan2(ty - me.y, tx - me.x), best = me.a, bs = -1e9, i;
    for (i = -6; i <= 6; i++) {
      var a = me.a + i * 0.3, sd = safeDist(1, a, k.look), sc = sd * 10 - Math.abs(norm(a - want)) * 1.5 - Math.abs(i) * 0.1;
      if (sc > bs) { bs = sc; best = a; }
    }
    me.want = best;
  }

  function step(dt) {
    var s, q, i;
    tRound += dt;
    if (Duell.cpu()) { cpu(dt); }
    // Tastatur: links/rechts drehen
    if (keys[37]) { sn[0].want = sn[0].a - 3; } else if (keys[39]) { sn[0].want = sn[0].a + 3; }
    if (!Duell.cpu()) { if (keys[65]) { sn[1].want = sn[1].a + 3; } else if (keys[68]) { sn[1].want = sn[1].a - 3; } }
    for (s = 0; s < 2; s++) {
      q = sn[s];
      var j = joy[s];
      if (j) { var dx = j.x - j.x0, dy = j.y - j.y0; if (dx * dx + dy * dy > 64) { q.want = Math.atan2(dy, dx); } }
      var diff = norm(q.want - q.a), mx = TURN * dt;
      q.a += Math.max(-mx, Math.min(mx, diff));
      if ((keys[37] || keys[39]) && s === 0) { q.want = q.a; }
      q.x += Math.cos(q.a) * V * dt; q.y += Math.sin(q.a) * V * dt;
      q.len += H * 0.012 * dt;                                              // wächst langsam
      var last = q.pts[0];
      if ((last[0] - q.x) * (last[0] - q.x) + (last[1] - q.y) * (last[1] - q.y) > 9) { q.pts.unshift([q.x, q.y]); }
      // Schwanz kürzen, bis die Länge stimmt
      var L = 0;
      for (i = 1; i < q.pts.length; i++) { L += Math.sqrt((q.pts[i][0] - q.pts[i - 1][0]) * (q.pts[i][0] - q.pts[i - 1][0]) + (q.pts[i][1] - q.pts[i - 1][1]) * (q.pts[i][1] - q.pts[i - 1][1])); if (L > q.len) { q.pts.length = i + 1; break; } }
    }
    // Zusammenstöße: Rand oder Körper des anderen (der eigene Körper ist harmlos)
    for (s = 0; s < 2; s++) {
      q = sn[s];
      if (q.x < M + BR || q.x > W - M - BR || q.y < M + BR || q.y > H - M - BR) { dead[s] = "An den Rand gestoßen"; continue; }
      var o = sn[1 - s], rr = (BR * 1.75) * (BR * 1.75);
      for (i = 0; i < o.pts.length; i++) {
        var ex = o.pts[i][0] - q.x, ey = o.pts[i][1] - q.y;
        if (ex * ex + ey * ey < rr) { dead[s] = i < 3 ? "Kopf an Kopf" : "In die andere Schlange gefahren"; break; }
      }
    }
    if (dead[0] || dead[1]) {
      playing = false;
      if (dead[0] && dead[1]) { Duell.none("Beide erwischt"); }
      else { var l = dead[0] ? 0 : 1; Duell.point(1 - l, "Erwischt!", dead[l]); }
    }
  }
  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live() && sn.length) { var n = Math.ceil(dt / 0.008), k; for (k = 0; k < n && playing; k++) { step(dt / n); } }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  /* ---------- Zeichnen ---------- */
  function circ(x, y, r, f) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = f; ctx.fill(); }
  function draw() {
    var C = Duell.colors, s, i, x, y, g = Math.max(22, Math.min(W, H) * 0.07);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0b1020"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#141b33"; ctx.fillRect(M, M, W - 2 * M, H - 2 * M);
    ctx.fillStyle = "rgba(255,255,255,.04)";                              // Wabenmuster
    for (y = M; y < H - M; y += g * 0.87) { for (x = M + ((Math.round((y - M) / (g * 0.87)) % 2) ? g / 2 : 0); x < W - M; x += g) { circ(x, y, g * 0.38, "rgba(255,255,255,.035)"); } }
    ctx.strokeStyle = "#ff4d6d"; ctx.lineWidth = 3; ctx.strokeRect(M - 1.5, M - 1.5, W - 2 * M + 3, H - 2 * M + 3);
    for (s = 0; s < 2; s++) { if (sn[s]) { body(sn[s], C[s], dead[s]); } }
    for (s = 0; s < 2; s++) { if (joy[s]) { stick(joy[s], C[s]); } }
  }
  function body(q, col, isDead) {
    var p = q.pts, i;
    if (p.length < 2) { return; }
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "#000"; ctx.lineWidth = BR * 2 + 4; path(p); ctx.stroke();
    ctx.strokeStyle = isDead ? "#666" : col; ctx.lineWidth = BR * 2; path(p); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.22)";                              // Schuppen
    for (i = 6; i < p.length; i += 6) { circ(p[i][0], p[i][1], BR * 0.45, "rgba(255,255,255,.22)"); }
    // Kopf mit Augen in Fahrtrichtung
    var hx = q.x, hy = q.y, ca = Math.cos(q.a), sa = Math.sin(q.a);
    circ(hx, hy, BR * 1.35, "#000"); circ(hx, hy, BR * 1.2, isDead ? "#666" : col);
    for (i = -1; i <= 1; i += 2) {
      var ex = hx + ca * BR * 0.45 - sa * BR * 0.55 * i, ey = hy + sa * BR * 0.45 + ca * BR * 0.55 * i;
      circ(ex, ey, BR * 0.42, "#fff"); circ(ex + ca * BR * 0.15, ey + sa * BR * 0.15, BR * 0.22, "#111");
    }
  }
  function path(p) { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) { ctx.lineTo(p[i][0], p[i][1]); } }
  function stick(j, col) {
    var r = Math.min(W, H) * 0.11, dx = j.x - j.x0, dy = j.y - j.y0, l = Math.sqrt(dx * dx + dy * dy), k = l > r ? r / l : 1;
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(j.x0, j.y0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.75; circ(j.x0 + dx * k, j.y0 + dy * k, r * 0.42, col); ctx.globalAlpha = 1;
  }

  Duell.init({
    game: "schlangen", title: "Schlangen-Duell", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "t", label: "Tempo", values: [["slow", "Gemütlich"], ["mid", "Normal"], ["fast", "Schnell"]], def: "mid" }],
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); reset(); playing = false; loop(); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__sn = { s: function () { return { p: sn.map(function (q) { return [Math.round(q.x), Math.round(q.y), +q.a.toFixed(2), Math.round(q.len), q.pts.length]; }), dead: dead, playing: playing, t: +tRound.toFixed(1) }; },
    steer: function (s, a) { if (sn[s]) { sn[s].want = a; } } };
})(window, document);
