/* edding – Taxi-Rennen. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Geteilter Bildschirm, jeder fährt sein Taxi auf einer dreispurigen Straße. Wischen nach links/rechts wechselt die Spur,
   Wischen nach vorn springt über ein Auto. Ab 200 m kommen ab und zu drei Autos nebeneinander – da hilft nur Springen. Wer ein Auto rammt, steht kurz still. Wer zuerst die Strecke geschafft hat,
   gewinnt die Runde. Beide Seiten bekommen dieselben Hindernisse. */
(function (w, d) {
  "use strict";
  var AI = { easy: { look: 15, react: 0.42, err: 0.16 }, mid: { look: 23, react: 0.25, err: 0.06 }, hard: { look: 32, react: 0.12, err: 0.01 } };
  var JUMP = 0.55;                                     // Sekunden in der Luft (vorher 0,75)
  var V0 = 25, VPLUS = 21, ACC = 16;                   // Tempo: Start-Höchstwert, Zuwachs über die Strecke, Beschleunigung (vorher 22, 18, 14)
  var CARS = ["#f2b822", "#22b5a0", "#7a5ccf", "#e8803a", "#3fa34d", "#d94b8a"];
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, loopId = 0, lastT = 0, playing = false, goal = 1500, obs = [], pl = [], ptr = {}, seed = 1, cpuT = 0;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function rng() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  /* gleiche Hindernisse für beide: Abstand 12–30 m (später etwas weniger). Ab 200 m ist etwa jede 8. Reihe ganz zu
     (drei Autos nebeneinander, man muss springen); davor und danach bleiben mindestens FULL_GAP m frei */
  var FULL_FROM = 200, FULL_P = 0.125, FULL_GAP = 25;
  function makeObstacles() {
    obs = []; seed = (rnd(1e6) + 7) | 0;
    var z = 45, n, k, lanes, prev = -1e9, i;
    while (z < goal + 60) {
      if (z >= FULL_FROM && rng() < FULL_P) {
        z = Math.max(z, prev + FULL_GAP);
        for (k = 0; k < 3; k++) { obs.push({ z: z, lane: k, col: CARS[Math.floor(rng() * CARS.length)] }); }
        prev = z; z += FULL_GAP + rng() * 10;
        continue;
      }
      n = rng() < 0.28 ? 2 : 1; lanes = [0, 1, 2];
      for (k = 0; k < n; k++) { i = Math.floor(rng() * lanes.length); obs.push({ z: z, lane: lanes[i], col: CARS[Math.floor(rng() * CARS.length)] }); lanes.splice(i, 1); }
      prev = z; z += 12 + rng() * 18 - Math.min(6, z / 400);
    }
  }
  function reset() {
    goal = +cfg.opt.g; makeObstacles();
    pl = [0, 1].map(function () { return { z: 0, v: 0, lane: 1, x: 1, jump: 0, crash: 0, hit: -1 }; });
    ptr = {}; cpuT = 0;
  }

  /* ---------- Steuerung ---------- */
  function move(s, dir) { var p = pl[s]; if (!p || p.crash > 0) { return; } p.lane = Math.max(0, Math.min(2, p.lane + dir)); }
  function jump(s) { var p = pl[s]; if (p && p.jump <= 0 && p.crash <= 0) { p.jump = JUMP; } }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    function xy(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function down(id, e) { var q = xy(e), s = q[1] > H / 2 ? 0 : 1; if (s === 1 && Duell.cpu()) { return; } ptr[id] = { x: q[0], y: q[1], s: s, used: false }; }
    function mv(id, e) {
      var t = ptr[id]; if (!t || t.used) { return; }
      var q = xy(e), dx = q[0] - t.x, dy = q[1] - t.y, lim = Math.max(22, W * 0.06);
      if (Math.abs(dx) < lim && Math.abs(dy) < lim) { return; }
      t.used = true;
      var f = t.s === 0 ? 1 : -1;                                         // oben sitzt man gegenüber
      if (Math.abs(dx) > Math.abs(dy)) { move(t.s, dx * f > 0 ? 1 : -1); }
      else if (dy * f < 0) { jump(t.s); }
    }
    function up(id) { delete ptr[id]; }
    if (w.PointerEvent) {
      cv.addEventListener("pointerdown", function (e) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} down(e.pointerId, e); }, false);
      cv.addEventListener("pointermove", function (e) { mv(e.pointerId, e); }, false);
      cv.addEventListener("pointerup", function (e) { up(e.pointerId); }, false);
      cv.addEventListener("pointercancel", function (e) { up(e.pointerId); }, false);
    } else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
      cv.addEventListener("touchmove", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { mv(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
      cv.addEventListener("touchend", function (e) { for (var i = 0; i < e.changedTouches.length; i++) { up(e.changedTouches[i].identifier); } }, false);
      var md = false;
      cv.addEventListener("mousedown", function (e) { md = true; down("m", e); }, false);
      w.addEventListener("mousemove", function (e) { if (md) { mv("m", e); } }, false);
      w.addEventListener("mouseup", function () { md = false; up("m"); }, false);
    }
  }
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas() || !playing) { return; }
    var k = e.keyCode;
    if (k === 37) { move(0, -1); } else if (k === 39) { move(0, 1); } else if (k === 38) { jump(0); }
    else if (!Duell.cpu()) { if (k === 65) { move(1, -1); } else if (k === 68) { move(1, 1); } else if (k === 87) { jump(1); } }
    if (k >= 37 && k <= 40 && e.preventDefault) { e.preventDefault(); }
  }, false);

  /* ---------- Gerät ---------- */
  function cpu(dt) {
    var p = pl[1], a = AI[cfg.level], i, o, threat = null;
    cpuT -= dt;
    if (cpuT > 0 || p.crash > 0) { return; }
    cpuT = a.react * (0.7 + Math.random() * 0.6);
    for (i = 0; i < obs.length; i++) {
      o = obs[i];
      if (o.z - p.z > 1 && o.z - p.z < a.look && o.lane === p.lane) { threat = o; break; }
    }
    if (!threat || Math.random() < a.err) { return; }
    var opts = [p.lane - 1, p.lane + 1].filter(function (l) { return l >= 0 && l <= 2 && free(l, p.z - 1.5, threat.z + 9); });
    if (opts.length) { move(1, opts[rnd(opts.length)] - p.lane); }
    else if (threat.z - p.z < 2.4 + p.v * 0.275) { jump(1); }   // so springen, dass das Auto in die hohe Phase des Sprungs fällt
  }
  /* Spur l zwischen from und to frei? (auch Autos, die gerade neben einem stehen) */
  function free(l, from, to) { for (var i = 0; i < obs.length; i++) { if (obs[i].lane === l && obs[i].z > from && obs[i].z < to) { return false; } } return true; }

  /* ---------- Ablauf ---------- */
  function step(dt) {
    var s, p, i, o, maxV;
    if (Duell.cpu()) { cpu(dt); }
    for (s = 0; s < 2; s++) {
      p = pl[s];
      p.x += (p.lane - p.x) * Math.min(1, dt * 12);
      if (p.jump > 0) { p.jump -= dt; }
      if (p.crash > 0) { p.crash -= dt; p.v = 0; continue; }
      maxV = V0 + Math.min(VPLUS, p.z / 60);
      p.v = Math.min(maxV, p.v + ACC * dt);
      p.z += p.v * dt;
      for (i = 0; i < obs.length; i++) {
        o = obs[i];
        if (o.z - p.z > 4.2) { break; }
        if (i === p.hit || o.z - p.z < 0.6) { continue; }
        if (Math.abs(o.lane - p.x) < 0.55 && jumpH(p) < 0.45) { p.crash = 1.1; p.hit = i; p.v = 0; Duell.say(s, "Bumm!"); clearSay(s); break; }
      }
      if (p.z >= goal) { playing = false; Duell.point(s, "Erster im Ziel!", "Knapp verloren"); return; }
    }
  }
  function clearSay(s) { setTimeout(function () { if (Duell.live()) { Duell.say(s, ""); } }, 1100); }
  function jumpH(p) { if (p.jump <= 0) { return 0; } var t = 1 - p.jump / JUMP; return Math.sin(t * Math.PI); }

  /* ---------- Zeichnen ---------- */
  function view(s, top, hv) {
    var p = pl[s], C = Duell.colors, i, o, yh = hv * 0.36, D0 = 5.2;
    ctx.save();
    if (top) { ctx.translate(W, hv); ctx.rotate(Math.PI); } else { ctx.translate(0, H - hv); }
    ctx.beginPath(); ctx.rect(0, 0, W, hv); ctx.clip();
    // Himmel, Berge, Wolken
    var sky = ctx.createLinearGradient(0, 0, 0, yh); sky.addColorStop(0, "#9fd8ee"); sky.addColorStop(1, "#d7f3f0");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, yh + 1);
    var sh = (p ? p.z * 0.15 : 0) % W;
    ctx.fillStyle = "#8c9bc2"; ctx.beginPath(); ctx.moveTo(0, yh);
    for (i = 0; i <= 6; i++) { ctx.lineTo(((i * W / 4 - sh * 0.3) % (W * 1.5)) , yh - (i % 2 ? yh * 0.55 : yh * 0.2)); }
    ctx.lineTo(W, yh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (i = 0; i < 3; i++) { var cx = ((i * W * 0.45 + 40 - sh * 0.5) % (W + 80) + W + 80) % (W + 80) - 40, cy = yh * (0.25 + i * 0.18); ctx.beginPath(); ctx.arc(cx, cy, yh * 0.11, 0, 7); ctx.arc(cx + yh * 0.12, cy - yh * 0.04, yh * 0.13, 0, 7); ctx.arc(cx + yh * 0.25, cy, yh * 0.1, 0, 7); ctx.fill(); }
    // Wiese
    ctx.fillStyle = "#66b83f"; ctx.fillRect(0, yh, W, hv - yh);
    function Y(dz) { return yh + (hv - yh) * (D0 / (dz + D0)); }
    function S(dz) { return D0 / (dz + D0); }
    var RW = W * 0.62;                                               // halbe Straßenbreite vorn
    // Straße
    ctx.fillStyle = "#3d4250"; ctx.beginPath(); ctx.moveTo(W / 2 - 2, yh); ctx.lineTo(W / 2 + 2, yh); ctx.lineTo(W / 2 + RW, hv); ctx.lineTo(W / 2 - RW, hv); ctx.fill();
    ctx.strokeStyle = "#1b1d24"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2, yh); ctx.lineTo(W / 2 + RW * 1.02, hv); ctx.moveTo(W / 2, yh); ctx.lineTo(W / 2 - RW * 1.02, hv); ctx.stroke();
    // Spurlinien (bewegte Striche)
    var z0 = p ? p.z : 0, k, dz;
    ctx.fillStyle = "#fff";
    for (k = -1; k <= 1; k += 2) {
      for (dz = 6 - (z0 % 6); dz < 140; dz += 6) {
        var a = Y(dz), b = Y(dz + 3), sa = S(dz), sb = S(dz + 3), xa = W / 2 + k * RW / 3 * sa, xb = W / 2 + k * RW / 3 * sb, wa = Math.max(1, 5 * sa), wb = Math.max(1, 5 * sb);
        ctx.beginPath(); ctx.moveTo(xa - wa, a); ctx.lineTo(xa + wa, a); ctx.lineTo(xb + wb, b); ctx.lineTo(xb - wb, b); ctx.fill();
      }
    }
    // Bäume am Rand (alle 25 m, abwechselnd)
    var list = [];
    for (dz = 25 - (z0 % 25); dz < 140; dz += 25) { list.push({ dz: dz, tree: Math.floor((z0 + dz) / 25) % 2 }); }
    // Hindernisse und Ziel
    for (i = 0; i < obs.length; i++) { o = obs[i]; dz = o.z - z0; if (dz > -1 && dz < 140) { list.push({ dz: dz, car: o }); } }
    if (goal - z0 < 140) { list.push({ dz: goal - z0, finish: true }); }
    list.sort(function (q, r) { return r.dz - q.dz; });
    for (i = 0; i < list.length; i++) {
      var it = list[i], sc = S(it.dz), y = Y(it.dz);
      if (it.finish) { ctx.fillStyle = "#111"; ctx.fillRect(W / 2 - RW * sc, y - 8 * sc, RW * 2 * sc, 8 * sc); ctx.fillStyle = "#fff"; for (k = 0; k < 10; k++) { ctx.fillRect(W / 2 - RW * sc + k * RW * 0.2 * sc, y - (k % 2 ? 8 : 4) * sc, RW * 0.1 * sc, 4 * sc); } continue; }
      if (it.car) { carBack(W / 2 + (it.car.lane - 1) * RW * 2 / 3 * sc, y, sc * W * 0.34, it.car.col, false); continue; }
      tree(it.tree ? W / 2 + RW * 1.25 * sc : W / 2 - RW * 1.25 * sc, y, sc * W * 0.5);
    }
    // eigenes Taxi
    if (p) {
      var jh = jumpH(p), ps = S(2.2), px = W / 2 + (p.x - 1) * RW * 2 / 3 * ps, py = Y(2.2) - jh * hv * 0.22;
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse ? ctx.ellipse(px, Y(2.2) + 4, W * 0.14 * (1 - jh * 0.3), 8, 0, 0, 7) : ctx.rect(px - W * 0.14, Y(2.2), W * 0.28, 8); ctx.fill();
      if (!(p.crash > 0 && Math.floor(p.crash * 10) % 2)) { carBack(px, py, W * 0.34 * ps * 1.0, C[s], true); }
    }
    // Fortschritt: eigener Balken und Marke des Gegners
    if (p) {
      var o2 = pl[1 - s], bw = W * 0.5, bx = W * 0.25, by = hv - 14;
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(bx, by, bw, 6);
      ctx.fillStyle = C[s]; ctx.fillRect(bx, by, bw * Math.min(1, p.z / goal), 6);
      ctx.fillStyle = C[1 - s]; ctx.fillRect(bx + bw * Math.min(1, o2.z / goal) - 2, by - 3, 4, 12);
      ctx.font = "700 13px system-ui, sans-serif"; ctx.textAlign = "right"; ctx.fillStyle = "#fff"; ctx.fillText(Math.max(0, Math.round(goal - p.z)) + " m", bx - 6, by + 7);
    }
    ctx.restore();
  }
  function carBack(x, y, wd, col, taxi) {
    var h = wd * 0.62;
    ctx.fillStyle = "#111"; rr(x - wd / 2 - 2, y - h - 2, wd + 4, h + 4, wd * 0.16); ctx.fill();
    ctx.fillStyle = col; rr(x - wd / 2, y - h, wd, h, wd * 0.14); ctx.fill();
    ctx.fillStyle = "#cfeaf2"; rr(x - wd * 0.36, y - h * 0.9, wd * 0.72, h * 0.34, wd * 0.06); ctx.fill();
    ctx.fillStyle = "#e0303a"; ctx.fillRect(x - wd * 0.46, y - h * 0.42, wd * 0.16, h * 0.14); ctx.fillRect(x + wd * 0.3, y - h * 0.42, wd * 0.16, h * 0.14);
    ctx.fillStyle = "#fff"; ctx.fillRect(x - wd * 0.08, y - h * 0.32, wd * 0.16, h * 0.1);
    ctx.fillStyle = "#111"; ctx.fillRect(x - wd * 0.44, y - h * 0.08, wd * 0.18, h * 0.22); ctx.fillRect(x + wd * 0.26, y - h * 0.08, wd * 0.18, h * 0.22);
    if (taxi) {
      ctx.fillStyle = "#111"; rr(x - wd * 0.17, y - h * 1.2, wd * 0.34, h * 0.24, 3); ctx.fill();
      ctx.fillStyle = "#fff"; rr(x - wd * 0.15, y - h * 1.18, wd * 0.3, h * 0.2, 3); ctx.fill();
      ctx.fillStyle = "#111"; ctx.font = "800 " + Math.max(8, Math.round(h * 0.15)) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("TAXI", x, y - h * 1.08);
    }
  }
  function tree(x, y, s) {
    ctx.fillStyle = "#3a2a1a"; ctx.fillRect(x - s * 0.03, y - s * 0.35, s * 0.06, s * 0.35);
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(x, y - s * 0.5, s * 0.22, 0, 7); ctx.fill();
    ctx.fillStyle = "#4fae5a"; ctx.beginPath(); ctx.arc(x, y - s * 0.5, s * 0.2, 0, 7); ctx.fill();
  }
  function rr(x, y, w2, h2, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w2 - r, y); ctx.quadraticCurveTo(x + w2, y, x + w2, y + r); ctx.lineTo(x + w2, y + h2 - r);
    ctx.quadraticCurveTo(x + w2, y + h2, x + w2 - r, y + h2); ctx.lineTo(x + r, y + h2); ctx.quadraticCurveTo(x, y + h2, x, y + h2 - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#111"; ctx.fillRect(0, 0, W, H);
    var hv = H / 2 - 22;
    view(0, false, hv); view(1, true, hv);
    if (!playing && pl.length && pl[0].z === 0) {
      hint(H * 0.8, false); if (!Duell.cpu()) { hint(H * 0.2, true); }
    }
  }
  function hint(y, flip) {
    ctx.save(); ctx.translate(W / 2, y); if (flip) { ctx.rotate(Math.PI); }
    ctx.font = "700 15px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(0,0,0,.6)";
    ctx.fillText("Wischen: ← → Spur wechseln, ↑ springen", 0, 0); ctx.restore();
  }
  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live()) { step(dt); }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  Duell.init({
    game: "taxirennen", title: "Taxi-Rennen", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "g", label: "Strecke", values: [["800", "800 m"], ["1500", "1500 m"], ["2500", "2500 m"]], def: "1500" }],
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); reset(); playing = false; loop(); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__taxi = { s: function () { return pl.map(function (p) { return [Math.round(p.z), p.lane, p.crash > 0, Math.round(p.v)]; }); },
    next: function (s) { var p = pl[s]; for (var i = 0; i < obs.length; i++) { if (obs[i].z > p.z + 1) { return [obs[i].z - p.z, obs[i].lane, obs[i + 1] && obs[i + 1].z === obs[i].z ? obs[i + 1].lane : -1]; } } return null; } };
})(window, document);
