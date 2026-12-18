/* edding – Carrom. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Brett von oben, das Handy liegt zwischen euch: Blau spielt unten die hellen Steine, Rot oben die dunklen.
   Striker an der eigenen Grundlinie verschieben (irgendwo in deine Hälfte tippen und ziehen), dann am Striker
   anfassen, zurückziehen wie eine Schleuder und loslassen. Eigener Stein versenkt: nochmal. Striker versenkt: Foul,
   ein eigener Stein kommt zurück. Die rote Königin muss mit dem nächsten eigenen Stein „abgedeckt“ werden, und
   vor dem letzten Stein muss sie vom Brett sein. Wer zuerst alle neun Steine versenkt hat, gewinnt das Brett. */
(function (w, d) {
  "use strict";
  var CR = 0.025, SR = 0.033, PR = 0.047, PC = 0.042, BASE = [0.835, 0.165], BX0 = 0.22, BX1 = 0.78, VMAX = 2.7;
  var AI = { easy: { share: 0.2, noise: 0.1, pnoise: 0.3 }, mid: { share: 0.55, noise: 0.04, pnoise: 0.14 }, hard: { share: 1, noise: 0.007, pnoise: 0.04 } };
  var POCKETS = [[PC, PC], [1 - PC, PC], [PC, 1 - PC], [1 - PC, 1 - PC]];
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, S = 0, BX = 0, BY = 0, loopId = 0, lastT = 0;
  var bodies = [], st = null, aimP = null, ptr = null, think = null, flash = null;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };
  function own(s) { return s === 0 ? "w" : "b"; }

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    S = Math.min(W - 28, (H - 150) * 0.98); BX = (W - S) / 2; BY = (H - S) / 2;
  }
  function sx(x) { return BX + x * S; }
  function sy(y) { return BY + y * S; }

  /* ---------- Aufbau ---------- */
  function rack() {
    var b = [{ k: "q", x: 0.5, y: 0.5 }], d1 = CR * 2.06, i, a;
    for (i = 0; i < 6; i++) { a = i * Math.PI / 3; b.push({ k: i % 2 ? "b" : "w", x: 0.5 + Math.cos(a) * d1, y: 0.5 + Math.sin(a) * d1 }); }
    for (i = 0; i < 6; i++) { a = i * Math.PI / 3; b.push({ k: i % 2 ? "b" : "w", x: 0.5 + Math.cos(a) * d1 * 2, y: 0.5 + Math.sin(a) * d1 * 2 }); }
    for (i = 0; i < 6; i++) { a = Math.PI / 6 + i * Math.PI / 3; b.push({ k: i % 2 ? "w" : "b", x: 0.5 + Math.cos(a) * d1 * 1.732, y: 0.5 + Math.sin(a) * d1 * 1.732 }); }
    var rot = Math.random() * Math.PI * 2;
    for (i = 0; i < b.length; i++) {
      var dx = b[i].x - 0.5, dy = b[i].y - 0.5;
      b[i].x = 0.5 + dx * Math.cos(rot) - dy * Math.sin(rot); b[i].y = 0.5 + dx * Math.sin(rot) + dy * Math.cos(rot);
      b[i].vx = b[i].vy = 0; b[i].r = CR; b[i].m = 1; b[i].on = true;
    }
    b.push({ k: "s", x: 0.5, y: BASE[0], vx: 0, vy: 0, r: SR, m: 1.6, on: true });
    return b;
  }
  function striker(arr) { return arr[arr.length - 1]; }
  function free(arr, x, y, r, skip) {
    for (var i = 0; i < arr.length; i++) { var o = arr[i]; if (o === skip || !o.on) { continue; } if ((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) < (o.r + r) * (o.r + r)) { return false; } }
    return true;
  }
  function backToCenter(o) {
    var a, rr, k;
    for (k = 0; k < 400; k++) { rr = k === 0 ? 0 : CR * (1 + k * 0.08); a = k * 2.4; if (free(bodies, 0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, o.r, o)) { o.x = 0.5 + Math.cos(a) * rr; o.y = 0.5 + Math.sin(a) * rr; break; } }
    o.vx = o.vy = 0; o.on = true;
  }
  function placeStriker(s, x) {
    var t = striker(bodies); t.on = true; t.vx = t.vy = 0; t.y = BASE[s];
    t.x = Math.max(BX0, Math.min(BX1, x === undefined ? 0.5 : x));
  }

  /* ---------- Physik (auch für die Probeschüsse des Geräts) ---------- */
  var sndT = 0;
  function clack(v, k) {   // Ton bei Zusammenstoß (nur auf dem echten Brett, höchstens alle 40 ms)
    var t = +new Date(); if (t - sndT < 40 || v < 0.05) { return; } sndT = t;
    SND.play(k, { vol: Math.min(1, v / 1.2) });
  }
  function phys(arr, dt, potted) {
    var i, j, a, b, n = arr.length, fr = Math.exp(-0.5 * dt), dec = 0.5 * dt, moving = false, real = arr === bodies;
    for (i = 0; i < n; i++) {
      a = arr[i]; if (!a.on) { continue; }
      var v = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
      if (v > 0) { var nv = Math.max(0, v * fr - dec); a.vx *= nv / v; a.vy *= nv / v; if (nv > 0.002) { moving = true; } else { a.vx = a.vy = 0; } }
      a.x += a.vx * dt; a.y += a.vy * dt;
      if (real && (a.x < a.r || a.x > 1 - a.r || a.y < a.r || a.y > 1 - a.r)) { clack(v * .6, "stein"); }
      if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx) * 0.7; } if (a.x > 1 - a.r) { a.x = 1 - a.r; a.vx = -Math.abs(a.vx) * 0.7; }
      if (a.y < a.r) { a.y = a.r; a.vy = Math.abs(a.vy) * 0.7; } if (a.y > 1 - a.r) { a.y = 1 - a.r; a.vy = -Math.abs(a.vy) * 0.7; }
      for (j = 0; j < 4; j++) {
        var px = POCKETS[j][0] - a.x, py = POCKETS[j][1] - a.y;
        if (px * px + py * py < PR * PR) { a.on = false; a.vx = a.vy = 0; potted.push(a); if (real) { SND.play("schlag", { vol: .7 }); } break; }
      }
    }
    for (i = 0; i < n; i++) {
      a = arr[i]; if (!a.on) { continue; }
      for (j = i + 1; j < n; j++) {
        b = arr[j]; if (!b.on) { continue; }
        var dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, dd = dx * dx + dy * dy;
        if (dd >= rr * rr) { continue; }
        var dist = Math.sqrt(dd) || 1e-6, nx = dx / dist, ny = dy / dist, pen = rr - dist, im = 1 / a.m + 1 / b.m;
        a.x -= nx * pen * (1 / a.m) / im; a.y -= ny * pen * (1 / a.m) / im; b.x += nx * pen * (1 / b.m) / im; b.y += ny * pen * (1 / b.m) / im;
        var vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0 && real) { clack(-vn, "zug"); }
        if (vn < 0) { var jj = -(1 + 0.9) * vn / im; a.vx -= jj * nx / a.m; a.vy -= jj * ny / a.m; b.vx += jj * nx / b.m; b.vy += jj * ny / b.m; moving = true; }
      }
    }
    return moving;
  }

  /* ---------- Spielablauf ---------- */
  function newBoard() {
    bodies = rack();
    st = { turn: rnd(2), phase: "place", cnt: [0, 0], queen: -1, pend: -1, shotPot: [], t0: 0 };
    placeStriker(st.turn); think = null; aimP = null;
    turnText();
  }
  function turnText() {
    var s = st.turn;
    if (Duell.cpu()) { Duell.say(0, s === 0 ? "Du bist dran" : ""); Duell.say(1, s === 1 ? "Das Gerät überlegt …" : ""); }
    else { Duell.say(s, "Du bist dran"); Duell.say(1 - s, ""); }
  }
  function shoot(dx, dy, power) {
    var t = striker(bodies), l = Math.sqrt(dx * dx + dy * dy) || 1;
    if (!free(bodies, t.x, t.y, t.r, t)) { Duell.say(st.turn, "Platz belegt – Striker verschieben"); return; }
    t.vx = dx / l * VMAX * power; t.vy = dy / l * VMAX * power;
    st.phase = "move"; st.shotPot = []; st.t0 = 0; aimP = null;
    Duell.say(0, ""); Duell.say(1, "");
  }
  function endShot() {
    var s = st.turn, o = own(s), x = own(1 - s), pot = st.shotPot, i, nOwn = 0, nQ = 0, foul = false, msg = [], msgO = [];
    for (i = 0; i < pot.length; i++) {
      if (pot[i].k === "s") { foul = true; }
      else if (pot[i].k === "q") { nQ++; }
      else if (pot[i].k === o) { nOwn++; st.cnt[s]++; }
      else { st.cnt[1 - s]++; }
    }
    var strk = striker(bodies);
    if (foul) { msg.push("Foul: Striker versenkt"); }
    // Königin
    if (nQ) {
      var q = queenBody();
      if (foul) { backToCenter(q); msg.push("Königin zurück"); }
      else if (nOwn) { st.queen = s; st.pend = -1; msg.push("Königin gesichert!"); msgO.push("Königin ist weg"); }
      else { st.pend = s; msg.push("Königin! Jetzt abdecken"); }
    } else if (st.pend === s) {
      if (nOwn && !foul) { st.queen = s; msg.push("Königin gesichert!"); }
      else { backToCenter(queenBody()); msg.push("Königin zurück in die Mitte"); }
      st.pend = -1;
    }
    // Foul: ein eigener Stein kommt zurück
    if (foul && st.cnt[s] > 0) { returnCoin(o); st.cnt[s]--; }
    // letzter Stein, solange die Königin noch nicht gesichert ist: zurück
    var lastFoul = false;
    for (i = 0; i < 2; i++) {
      if (st.cnt[i] === 9 && st.queen < 0) { returnCoin(own(i)); st.cnt[i]--; if (i === s) { lastFoul = true; msg.push("Erst die Königin!"); } }
    }
    for (i = 0; i < 2; i++) { if (st.cnt[i] === 9) { st.phase = "over"; Duell.point(i, "Brett gewonnen!", "Brett verloren"); return; } }
    var again = !foul && !lastFoul && (nOwn > 0 || st.pend === s);
    if (!again && !nOwn && !nQ && !foul && !msg.length) { msg.push(""); }
    if (again && !msg.length) { msg.push("Eingelocht! Nochmal"); }
    st.turn = again ? s : 1 - s;
    var keepX = again ? strk.x : 0.5;
    placeStriker(st.turn, keepX);
    if (!free(bodies, strk.x, strk.y, strk.r, strk)) { for (i = 0; i < 40; i++) { var tx = 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.02; if (tx >= BX0 && tx <= BX1 && free(bodies, tx, strk.y, strk.r, strk)) { strk.x = tx; break; } } }
    st.phase = "place"; think = null;
    turnText();
    if (msg[0]) { Duell.say(s, msg.join(" · ")); flash = { t: +new Date(), s: s }; }
    if (msgO[0] && !(1 - s === 1 && Duell.cpu())) { Duell.say(1 - s, msgO.join(" · ")); }
    if (st.turn !== s && msg[0]) { setTimeout(function () { if (st && st.phase === "place") { turnText(); } }, 1600); }
  }
  function queenBody() { for (var i = 0; i < bodies.length; i++) { if (bodies[i].k === "q") { return bodies[i]; } } return null; }
  function returnCoin(k) { for (var i = 0; i < bodies.length; i++) { if (bodies[i].k === k && !bodies[i].on) { backToCenter(bodies[i]); return; } } }

  /* ---------- Gerät: Probeschüsse durchrechnen, den besten nehmen ---------- */
  function clone(arr) { var r = [], i, o; for (i = 0; i < arr.length; i++) { o = arr[i]; r.push({ k: o.k, x: o.x, y: o.y, vx: 0, vy: 0, r: o.r, m: o.m, on: o.on }); } return r; }
  function plan() {
    var a = AI[cfg.level], c = [], i, j, s = st.turn, o = own(s), base = BASE[s];
    var targets = [];
    for (i = 0; i < bodies.length; i++) { var b = bodies[i]; if (b.on && (b.k === o || (b.k === "q" && st.queen < 0 && st.cnt[s] >= 1))) { targets.push(b); } }
    if (st.pend === s) { targets = targets.filter(function (b) { return b.k === o; }); }
    else if (st.queen < 0 && st.cnt[s] >= 8) { targets = targets.filter(function (b) { return b.k === "q"; }); }   // erst die Königin
    for (i = 0; i < targets.length; i++) {
      for (j = 0; j < 4; j++) {
        var b2 = targets[i], px = POCKETS[j][0], py = POCKETS[j][1], dx = px - b2.x, dy = py - b2.y, l = Math.sqrt(dx * dx + dy * dy);
        if (l < 0.01) { continue; }
        var gx = b2.x - dx / l * (CR + SR), gy = b2.y - dy / l * (CR + SR);
        // Grundlinien-Punkt auf der Geraden Tasche → Stein (gerader Stoß), dazu zwei Ausweichpunkte
        var lineX = Math.abs(dy) > 1e-3 ? b2.x + (base - b2.y) * dx / dy : 0.5, xs = [lineX, lineX - 0.12, lineX + 0.12, 0.5], k;
        for (k = 0; k < xs.length; k++) {
          var x = Math.max(BX0, Math.min(BX1, xs[k])), ax = gx - x, ay = gy - base, al = Math.sqrt(ax * ax + ay * ay);
          var cut = (ax * dx + ay * dy) / (al * l);
          if (cut < 0.35) { continue; }                                          // zu dünn geschnitten
          var pw = Math.min(1, 0.32 + (al + l) * 0.42);
          c.push({ x: x, dx: ax, dy: ay, p: pw });
          if (pw < 0.95) { c.push({ x: x, dx: ax, dy: ay, p: Math.min(1, pw + 0.22) }); }
        }
      }
    }
    // Notlösung: kräftig ins Getümmel
    c.push({ x: 0.5, dx: 0.5 - 0.5 + 0.0001, dy: 0.5 - base, p: 0.85 });
    c.sort(function () { return Math.random() - 0.5; });
    c = c.slice(0, Math.max(st.cnt[s] >= 8 ? 40 : 6, Math.round(c.length * a.share)));
    think = { list: c, i: 0, best: null, bs: -1e9, t: +new Date() };
  }
  function trial(cand) {
    var arr = clone(bodies), t = striker(arr), s = st.turn, o = own(s), pot = [], k, l = Math.sqrt(cand.dx * cand.dx + cand.dy * cand.dy) || 1;
    t.x = cand.x; t.y = BASE[s];
    if (!free(arr, t.x, t.y, t.r, t)) { return -1e9; }
    t.vx = cand.dx / l * VMAX * cand.p; t.vy = cand.dy / l * VMAX * cand.p;
    for (k = 0; k < 900; k++) { if (!phys(arr, 1 / 200, pot) && k > 5) { break; } }
    var sc = 0, nO = 0, nQ = 0;
    for (k = 0; k < pot.length; k++) {
      if (pot[k].k === "s") { sc -= 25; } else if (pot[k].k === o) { sc += 10; nO++; } else if (pot[k].k === "q") { sc += 8; nQ++; } else { sc -= 9; }
    }
    if (st.queen < 0 && st.cnt[s] + nO >= 9 && !(nQ && nO)) { sc -= 30; }   // letzter Stein vor der Königin wäre ein Foul
    // Lage danach: eigene Steine nah an Taschen sind gut
    for (k = 0; k < arr.length; k++) {
      if (!arr[k].on || arr[k].k !== o) { continue; }
      var m = 9, j; for (j = 0; j < 4; j++) { m = Math.min(m, Math.sqrt((arr[k].x - POCKETS[j][0]) * (arr[k].x - POCKETS[j][0]) + (arr[k].y - POCKETS[j][1]) * (arr[k].y - POCKETS[j][1]))); }
      sc += (0.3 - Math.min(0.3, m)) * 3;
    }
    return sc + Math.random() * 0.5;
  }
  function cpuTick() {
    if (!think) { plan(); return; }
    var n = 0;
    while (think.i < think.list.length && n < 6) { var c = think.list[think.i++], v = trial(c); if (v > think.bs) { think.bs = v; think.best = c; } n++; }
    var t = striker(bodies);
    if (think.i >= think.list.length) {
      var b = think.best, a = AI[cfg.level];
      t.x += (b.x - t.x) * 0.12;                                                // Striker sichtbar hinschieben
      if (Math.abs(t.x - b.x) < 0.004 && +new Date() - think.t > 1100) {
        t.x = b.x;
        var ang = Math.atan2(b.dy, b.dx) + (Math.random() - 0.5) * 2 * a.noise;
        shoot(Math.cos(ang), Math.sin(ang), Math.max(0.15, Math.min(1, b.p * (1 + (Math.random() - 0.5) * a.pnoise))));
      }
    }
  }

  /* ---------- Eingabe ---------- */
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    w.addEventListener("resize", function () { if (Duell.canvas() === cv) { size(); } }, false);
    function xy(e) { return Duell.pos(e, cv); }
    function down(id, e) {
      if (!st || st.phase !== "place" || !Duell.live() || ptr) { return; }
      var p = xy(e), s = p[1] > H / 2 ? 0 : 1, t = striker(bodies);
      if (s !== st.turn || (s === 1 && Duell.cpu())) { return; }
      var dx = p[0] - sx(t.x), dy = p[1] - sy(t.y), near = Math.max(30, SR * S * 2.6);
      ptr = { id: id, mode: dx * dx + dy * dy < near * near ? "aim" : "move" };
      if (ptr.mode === "move") { t.x = Math.max(BX0, Math.min(BX1, (p[0] - BX) / S)); } else { aimP = null; }
    }
    function move(id, e) {
      if (!ptr || ptr.id !== id || !st || st.phase !== "place") { return; }
      var p = xy(e), t = striker(bodies);
      if (ptr.mode === "move") { t.x = Math.max(BX0, Math.min(BX1, (p[0] - BX) / S)); }
      else { aimP = [(p[0] - BX) / S, (p[1] - BY) / S]; }
    }
    function up(id) {
      if (!ptr || ptr.id !== id) { return; }
      var m = ptr.mode; ptr = null;
      if (m === "aim" && aimP && st.phase === "place") {
        var t = striker(bodies), dx = t.x - aimP[0], dy = t.y - aimP[1], l = Math.sqrt(dx * dx + dy * dy);
        if (l > 0.03) { shoot(dx, dy, Math.min(1, l / 0.32)); } else { aimP = null; }
      }
    }
    if (w.PointerEvent) {
      cv.addEventListener("pointerdown", function (e) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} down(e.pointerId, e); }, false);
      cv.addEventListener("pointermove", function (e) { move(e.pointerId, e); }, false);
      cv.addEventListener("pointerup", function (e) { up(e.pointerId); }, false);
      cv.addEventListener("pointercancel", function (e) { if (ptr && ptr.id === e.pointerId) { ptr = null; aimP = null; } }, false);
    } else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); var t = e.changedTouches[0]; down(t.identifier, t); }, false);
      cv.addEventListener("touchmove", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { move(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
      cv.addEventListener("touchend", function (e) { for (var i = 0; i < e.changedTouches.length; i++) { up(e.changedTouches[i].identifier); } }, false);
      var md = false;
      cv.addEventListener("mousedown", function (e) { md = true; down("m", e); }, false);
      w.addEventListener("mousemove", function (e) { if (md) { move("m", e); } }, false);
      w.addEventListener("mouseup", function () { md = false; up("m"); }, false);
    }
  }

  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (st && Duell.live()) {
      if (st.phase === "move") {
        var n = Math.ceil(dt / 0.004), k, mv = false;
        for (k = 0; k < n; k++) { mv = phys(bodies, dt / n, st.shotPot) || mv; }
        st.t0 += dt;
        if (!mv && st.t0 > 0.15) { endShot(); }
      } else if (st.phase === "place" && st.turn === 1 && Duell.cpu()) { cpuTick(); }
    }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  /* ---------- Zeichnen ---------- */
  function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
  function draw() {
    var C = Duell.colors, i, f = S * 0.07;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#1a1410"; ctx.fillRect(0, 0, W, H);
    // Rahmen und Spielfläche
    ctx.fillStyle = "#4a2a14"; ctx.fillRect(BX - f, BY - f, S + 2 * f, S + 2 * f);
    ctx.fillStyle = "#6b3d1d"; ctx.fillRect(BX - f * 0.8, BY - f * 0.8, S + 1.6 * f, S + 1.6 * f);
    var g = ctx.createRadialGradient(sx(0.5), sy(0.5), S * 0.1, sx(0.5), sy(0.5), S * 0.75);
    g.addColorStop(0, "#f3dcae"); g.addColorStop(1, "#e2c086"); ctx.fillStyle = g; ctx.fillRect(BX, BY, S, S);
    ctx.strokeStyle = "#7a2a1a"; ctx.lineWidth = 1.5;
    // Grundlinien beider Seiten (doppelt, mit Kreisen an den Enden)
    var sides = [[BASE[0], 1], [BASE[1], -1]], k;
    for (k = 0; k < 2; k++) {
      var y0 = sy(sides[k][0]);
      ctx.beginPath(); ctx.moveTo(sx(BX0), y0 - SR * S); ctx.lineTo(sx(BX1), y0 - SR * S); ctx.moveTo(sx(BX0), y0 + SR * S); ctx.lineTo(sx(BX1), y0 + SR * S); ctx.stroke();
      circle(sx(BX0), y0, SR * S, "#b5321f"); circle(sx(BX1), y0, SR * S, "#b5321f");
      ctx.strokeStyle = k === 0 ? C[0] : C[1]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx(BX0) + SR * S, y0); ctx.lineTo(sx(BX1) - SR * S, y0); ctx.stroke();
      ctx.strokeStyle = "#7a2a1a"; ctx.lineWidth = 1.5;
    }
    // seitliche Linien (nur Zierde)
    ctx.beginPath(); ctx.moveTo(sx(0.165), sy(BX0)); ctx.lineTo(sx(0.165), sy(BX1)); ctx.moveTo(sx(0.835), sy(BX0)); ctx.lineTo(sx(0.835), sy(BX1)); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx(0.5), sy(0.5), S * 0.13, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx(0.5), sy(0.5), S * 0.03, 0, 7); ctx.stroke();
    // Diagonalen zu den Taschen
    for (i = 0; i < 4; i++) { var px = POCKETS[i][0], py = POCKETS[i][1]; ctx.beginPath(); ctx.moveTo(sx(px + (0.5 - px) * 0.18), sy(py + (0.5 - py) * 0.18)); ctx.lineTo(sx(px + (0.5 - px) * 0.42), sy(py + (0.5 - py) * 0.42)); ctx.stroke(); }
    for (i = 0; i < 4; i++) { circle(sx(POCKETS[i][0]), sy(POCKETS[i][1]), PR * S, "#120c08"); }
    if (!bodies.length) { return; }
    // Steine
    for (i = 0; i < bodies.length; i++) {
      var o = bodies[i]; if (!o.on) { continue; }
      var X = sx(o.x), Y = sy(o.y), R = o.r * S;
      circle(X + 1.5, Y + 2, R, "rgba(0,0,0,.28)");
      if (o.k === "s") {
        var bad = st && st.phase === "place" && !free(bodies, o.x, o.y, o.r, o);
        circle(X, Y, R, "#111"); circle(X, Y, R * 0.9, bad ? "#888" : C[st ? st.turn : 0]); circle(X, Y, R * 0.55, "rgba(255,255,255,.85)"); circle(X, Y, R * 0.3, bad ? "#888" : C[st ? st.turn : 0]);
      } else {
        var col = o.k === "w" ? "#f4ead4" : o.k === "b" ? "#3a2418" : "#d8262e", ring = o.k === "w" ? "#c9b48a" : o.k === "b" ? "#6a4532" : "#ff8a8f";
        circle(X, Y, R, "#111"); circle(X, Y, R * 0.9, col);
        ctx.strokeStyle = ring; ctx.lineWidth = Math.max(1, R * 0.14); ctx.beginPath(); ctx.arc(X, Y, R * 0.55, 0, 7); ctx.stroke();
      }
    }
    // Zielhilfe: Schleuder
    if (aimP && st && st.phase === "place") {
      var t = striker(bodies), dx = t.x - aimP[0], dy = t.y - aimP[1], l = Math.sqrt(dx * dx + dy * dy), pw = Math.min(1, l / 0.32);
      if (l > 0.01) {
        ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx(t.x), sy(t.y)); ctx.lineTo(sx(aimP[0]), sy(aimP[1])); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.setLineDash ? ctx.setLineDash([6, 6]) : 0; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(sx(t.x), sy(t.y)); ctx.lineTo(sx(t.x + dx / l * (0.25 + pw * 0.45)), sy(t.y + dy / l * (0.25 + pw * 0.45))); ctx.stroke();
        if (ctx.setLineDash) { ctx.setLineDash([]); }
        ctx.fillStyle = pw > 0.85 ? "#ff5a5a" : pw > 0.5 ? "#ffd23d" : "#7cf0ff";
        ctx.fillRect(sx(t.x) - 22, sy(t.y) + (st.turn === 0 ? 1 : -1) * SR * S * 1.8 - 3, 44 * pw, 6);
      }
    }
    // Stand je Seite: versenkte Steine und Königin
    for (k = 0; k < 2; k++) { tally(k, C[k]); }
  }
  function tally(s, col) {
    if (!st) { return; }
    var y = s === 0 ? BY + S + S * 0.07 + 24 : BY - S * 0.07 - 24, x0 = W / 2 - 9 * 9, i, r = 7;
    ctx.save();
    if (s === 1 && !Duell.cpu()) { ctx.translate(W, H); ctx.rotate(Math.PI); y = H - y; }
    for (i = 0; i < 9; i++) {
      if (i < st.cnt[s]) { circle(x0 + i * 18, y, r + 1.5, "#c9b48a"); circle(x0 + i * 18, y, r, s === 0 ? "#f4ead4" : "#3a2418"); }
      else { ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x0 + i * 18, y, r - 1, 0, 7); ctx.stroke(); }
    }
    if (st.queen === s) { circle(x0 + 9 * 18 + 8, y, r, "#d8262e"); }
    ctx.fillStyle = col; ctx.font = "700 13px system-ui, sans-serif"; ctx.textAlign = "right";
    ctx.fillText(s === 0 ? "Hell" : "Dunkel", x0 - 12, y + 4);
    ctx.restore();
  }

  Duell.init({
    game: "carrom", title: "Carrom", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [1, 2, 3], goalDef: 1,
    start: function (c) { cfg = c; setup(); bodies = rack(); st = null; loop(); },
    round: function () { newBoard(); },
    stop: function () { loopId++; st = null; }
  });
  w.__cr = { s: function () { return st ? { turn: st.turn, phase: st.phase, cnt: st.cnt.slice(), queen: st.queen, pend: st.pend, on: bodies.filter(function (b) { return b.on; }).length } : null; },
    shoot: function (dx, dy, p) { if (st && st.phase === "place") { shoot(dx, dy, p); } },
    bodies: function () { return bodies.map(function (b) { return [b.k, +b.x.toFixed(3), +b.y.toFixed(3), b.on]; }); },
    setX: function (x) { striker(bodies).x = x; } };
})(window, document);
