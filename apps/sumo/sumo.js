/* edding – Sumo. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Zwei Ringer im Dohyo (Blick von oben). Um jeden Ringer dreht sich ein Pfeil; ein Tipp in die eigene Hälfte lässt ihn
   in Pfeilrichtung vorstoßen. Wer zuerst aus dem Ring geschoben wird, verliert die Runde. Nach einer Weile wird der
   Ring kleiner. Gegen das Gerät in drei Stufen. */
(function (w, d) {
  "use strict";
  var AI = { easy: { tol: 0.6, think: 0.3, risk: 0.4, lazy: 0.55 }, mid: { tol: 0.32, think: 0.14, risk: 0.15, lazy: 0.2 }, hard: { tol: 0.18, think: 0.06, risk: 0.04, lazy: 0 } };
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, CX = 0, CY = 0, R0 = 0, R = 0, PR = 0, OMEGA = 2.6, DASH = 0, FR = 2.6, CD = 0.38;
  var p = [], loopId = 0, lastT = 0, playing = false, tRound = 0, out = [false, false], cpuT = 0;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    CX = W / 2; CY = H / 2; R0 = Math.min(W * 0.46, H * 0.3); PR = R0 * 0.19; DASH = R0 * 1.75;
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    function down(e) {
      var r = cv.getBoundingClientRect(), s = e.clientY - r.top > H / 2 ? 0 : 1;
      if (s === 1 && Duell.cpu()) { return; }
      dash(s);
    }
    if (w.PointerEvent) { cv.addEventListener("pointerdown", function (e) { e.preventDefault(); down(e); }, false); }
    else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i]); } }, false);
      cv.addEventListener("mousedown", down, false);
    }
  }
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas() || e.repeat) { return; }
    if (e.keyCode === 32 || e.keyCode === 38) { dash(0); if (e.preventDefault) { e.preventDefault(); } }
    if (e.keyCode === 87 && !Duell.cpu()) { dash(1); }
  }, false);

  function reset() {
    var sp = Math.random() < 0.5 ? 1 : -1;
    OMEGA = (2.3 + Math.random() * 0.7) * sp;
    R = R0; tRound = 0; out = [false, false]; cpuT = 0.6;
    p = [{ x: CX, y: CY + R0 * 0.48, vx: 0, vy: 0, a: -Math.PI / 2 + 1.2, cd: 0, hit: 0 },
         { x: CX, y: CY - R0 * 0.48, vx: 0, vy: 0, a: Math.PI / 2 + 1.2, cd: 0, hit: 0 }];
  }
  function dash(s) {
    if (!playing || !Duell.live() || out[s]) { return; }
    var q = p[s];
    if (q.cd > 0) { return; }
    q.vx += Math.cos(q.a) * DASH; q.vy += Math.sin(q.a) * DASH; q.cd = CD;
  }
  function cpu(dt) {
    var me = p[1], op = p[0], k = AI[cfg.level];
    cpuT -= dt;
    if (cpuT > 0 || me.cd > 0) { return; }
    cpuT = k.think * (0.6 + Math.random() * 0.8);
    var dx = op.x - me.x, dy = op.y - me.y, toOp = Math.atan2(dy, dx), dc = Math.sqrt((me.x - CX) * (me.x - CX) + (me.y - CY) * (me.y - CY));
    var want = toOp;
    if (dc > R * 0.62) { want = Math.atan2(CY - me.y, CX - me.x); }        // zu nah am Rand: zurück zur Mitte
    var diff = Math.abs(norm(me.a - want));
    // landet der Stoß außerhalb? (Bremsweg = DASH / Reibung)
    var reach = DASH / FR, ex = me.x + Math.cos(me.a) * reach, ey = me.y + Math.sin(me.a) * reach;
    var safe = Math.sqrt((ex - CX) * (ex - CX) + (ey - CY) * (ey - CY)) < R * 0.85 || diff < 0.3 && want === toOp;
    if (diff < k.tol && (safe || Math.random() < k.risk) && Math.random() >= k.lazy) { dash(1); }
  }
  function norm(a) { while (a > Math.PI) { a -= 2 * Math.PI; } while (a < -Math.PI) { a += 2 * Math.PI; } return a; }

  function step(dt) {
    var s, q, f = Math.exp(-FR * dt);
    tRound += dt;
    if (tRound > 12) { R = Math.max(R0 * 0.55, R - R0 * 0.035 * dt); }             // Ring wird langsam kleiner
    if (Duell.cpu()) { cpu(dt); }
    for (s = 0; s < 2; s++) {
      q = p[s]; q.a += OMEGA * dt * (s === 0 ? 1 : -1); q.cd = Math.max(0, q.cd - dt); q.hit = Math.max(0, q.hit - dt);
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= f; q.vy *= f;
    }
    // Zusammenstoß: gleiche Massen, fast elastisch – der Angreifer überträgt seinen Schwung
    var A = p[0], B = p[1], dx = B.x - A.x, dy = B.y - A.y, dist = Math.sqrt(dx * dx + dy * dy) || 0.01, min = PR * 2;
    if (dist < min) {
      var nx = dx / dist, ny = dy / dist, pen = min - dist;
      A.x -= nx * pen / 2; A.y -= ny * pen / 2; B.x += nx * pen / 2; B.y += ny * pen / 2;
      var vn = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
      if (vn < 0) {
        var j = -(1 + 0.92) * vn / 2;
        A.vx -= j * nx; A.vy -= j * ny; B.vx += j * nx; B.vy += j * ny;
        if (-vn > DASH * 0.3) { A.hit = B.hit = 0.18; }
      }
    }
    for (s = 0; s < 2; s++) {
      q = p[s];
      if (!out[s] && Math.sqrt((q.x - CX) * (q.x - CX) + (q.y - CY) * (q.y - CY)) > R) { out[s] = true; }
    }
    if (out[0] || out[1]) {
      playing = false;
      if (out[0] && out[1]) { Duell.none("Beide draußen"); }
      else { var l = out[0] ? 0 : 1; Duell.point(1 - l, "Oshidashi!", "Aus dem Ring"); }
    }
  }

  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live() && p.length) { var n = Math.ceil(dt / 0.005), k; for (k = 0; k < n && playing; k++) { step(dt / n); } }
    else if (p.length) { var f = Math.exp(-FR * dt), s; for (s = 0; s < 2; s++) { p[s].x += p[s].vx * dt; p[s].y += p[s].vy * dt; p[s].vx *= f; p[s].vy *= f; } }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
  function draw() {
    var C = Duell.colors, s, i;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Halle: dunkle Holzbohlen
    ctx.fillStyle = "#3b2618"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 2;
    for (i = 0; i < W; i += 34) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, H); ctx.stroke(); }
    // Plattform und Ring
    circle(CX, CY, R0 * 1.2, "#c9a46a");
    circle(CX, CY, R0 * 1.12, "#d9b77c");
    ctx.lineWidth = Math.max(4, R0 * 0.06); ctx.strokeStyle = "#e9dfb0";
    for (i = 0; i < 24; i++) { ctx.beginPath(); ctx.arc(CX, CY, R, i * Math.PI / 12 + 0.04, (i + 1) * Math.PI / 12 - 0.04); ctx.stroke(); }    // Strohballen
    if (R < R0 - 1) { ctx.lineWidth = 2; ctx.strokeStyle = "rgba(120,60,20,.35)"; ctx.beginPath(); ctx.arc(CX, CY, R0, 0, 7); ctx.stroke(); }
    // Startlinien (Shikiri-sen)
    ctx.fillStyle = "#fff"; ctx.fillRect(CX - R0 * 0.14, CY - R0 * 0.2, R0 * 0.28, 4); ctx.fillRect(CX - R0 * 0.14, CY + R0 * 0.2 - 4, R0 * 0.28, 4);
    if (!p.length) { return; }
    for (s = 0; s < 2; s++) { wrestler(p[s], C[s], out[s]); }
  }
  function wrestler(q, col, isOut) {
    var r = PR, ready = q.cd <= 0;
    ctx.save(); ctx.translate(q.x, q.y);
    // Pfeil, der sich dreht
    ctx.save(); ctx.rotate(q.a); ctx.globalAlpha = ready ? 1 : 0.3;
    ctx.fillStyle = col; ctx.strokeStyle = "#111"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(r * 2.35, 0); ctx.lineTo(r * 1.6, -r * 0.42); ctx.lineTo(r * 1.72, 0); ctx.lineTo(r * 1.6, r * 0.42); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1; ctx.restore();
    // Schatten, Körper mit Mawashi, Kopf mit Haarknoten (schaut in Pfeilrichtung)
    circle(r * 0.12, r * 0.18, r * 1.05, "rgba(0,0,0,.25)");
    ctx.rotate(q.a);
    var sk = q.hit > 0 ? "#ffd2c2" : "#f0b58f";
    circle(0, 0, r * 1.02, "#111"); circle(0, 0, r * 0.95, sk);
    circle(-r * 0.15, -r * 0.62, r * 0.36, sk); circle(-r * 0.15, r * 0.62, r * 0.36, sk);      // Schultern
    ctx.lineWidth = r * 0.34; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, 7); ctx.stroke();
    circle(r * 0.32, 0, r * 0.42, "#111"); circle(r * 0.32, 0, r * 0.37, sk);
    circle(r * 0.12, 0, r * 0.2, "#1b1b22");                                                   // Haarknoten
    if (isOut) { ctx.rotate(-q.a); ctx.fillStyle = "#fff"; ctx.font = "800 " + Math.round(r * 0.7) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("✕", 0, r * 0.25); }
    ctx.restore();
  }

  Duell.init({
    game: "sumo", title: "Sumo", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); reset(); playing = false; loop(); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__su = { s: function () { return { p: p.map(function (q) { return [Math.round(q.x), Math.round(q.y), +q.a.toFixed(2), q.cd > 0]; }), R: Math.round(R), out: out, t: +tRound.toFixed(1) }; } };
})(window, document);
