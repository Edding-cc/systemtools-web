/* edding – Tischfußball. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Kicker von oben, das Handy liegt zwischen euch: Blau spielt unten und schießt nach oben, Rot umgekehrt.
   Mit einem Finger in der eigenen Hälfte schiebst du alle deine Stangen seitlich; jedes Antippen lässt die Figuren
   kurz schießen. Ohne Schuss prallt der Ball nur ab. Gegen das Gerät in drei Stufen. */
(function (w, d) {
  "use strict";
  /* Stangen von oben nach unten: Team (0 blau, 1 rot), Höhe als Anteil des Felds, Anzahl Figuren */
  var RODS = [[1, 0.055, 1], [1, 0.17, 2], [0, 0.3, 3], [1, 0.435, 4], [0, 0.565, 4], [1, 0.7, 3], [0, 0.83, 2], [0, 0.945, 1]];
  var AI = { easy: { speed: 0.8, react: 0.32, kick: 0.4, err: 0.6 }, mid: { speed: 2.5, react: 0.11, kick: 0.88, err: 0.15 }, hard: { speed: 3.4, react: 0.06, kick: 0.97, err: 0.08 } };
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, FX = 0, FY = 0, FW = 0, FH = 0, GW = 0, BR = 6, FWD = 20, FHT = 16;
  var ball = null, anc = [0, 0], lift = [0, 0], u = [0, 0], ut = [0, 0], uv = [0, 0], kick = [0, 0], ptr = {}, keys = {}, loopId = 0, lastT = 0, playing = false, slow = 0, cpuT = 0, cpuAim = 0;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    FX = 12; FW = W - 24; FY = 18; FH = H - 36; GW = FW * 0.4;
    BR = Math.max(5, Math.min(FW, FH * 0.55) * 0.024); FWD = FW * 0.075; FHT = Math.min(FH * 0.03, FWD * 0.9);
  }
  /* Figuren einer Stange: x-Positionen bei Verschiebung u (-1 … 1) */
  function figs(i, uu) {
    var r = RODS[i], n = r[2], gap = n === 1 ? 0 : FW / (n + (n === 4 ? 0.2 : 0.6)), span = gap * (n - 1), cx = FX + FW / 2, max, xs = [], k;
    max = n === 1 ? GW / 2 - FWD * 0.2 : (FW - span) / 2 - FWD * 0.7;
    for (k = 0; k < n; k++) { xs.push(cx - span / 2 + k * gap + uu * max); }
    return xs;
  }
  function rodY(i) { return FY + RODS[i][1] * FH; }

  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    w.addEventListener("resize", function () { if (Duell.canvas() === cv) { size(); } }, false);
    function xy(e) { return Duell.pos(e, cv); }
    function aim(s, p) { ut[s] = Math.max(-1, Math.min(1, (p[0] - W / 2) / (W * 0.4))); }      // die Figuren folgen dem Finger
    function down(id, e) { var p = xy(e), s = p[1] > H / 2 ? 0 : 1; if (s === 1 && Duell.cpu()) { return; } ptr[id] = s; aim(s, p); shoot(s); }
    function move(id, e) { if (ptr[id] === undefined) { return; } aim(ptr[id], xy(e)); }
    function up(id) { delete ptr[id]; }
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
      w.addEventListener("mouseup", function () { md = false; up("m"); }, false);
    }
  }
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas()) { return; }
    var k = e.keyCode, first = !keys[k]; keys[k] = true;
    if (first && (k === 38 || k === 32)) { shoot(0); }
    if (first && k === 87 && !Duell.cpu()) { shoot(1); }
    if (k >= 32 && k <= 40 && e.preventDefault) { e.preventDefault(); }
  }, false);
  d.addEventListener("keyup", function (e) { delete keys[e.keyCode]; }, false);

  function shoot(s) { if (kick[s] <= -0.12) { kick[s] = 0.2; } }
  function serve(toward) {
    ball = { x: FX + FW / 2 + (Math.random() - 0.5) * FW * 0.2, y: FY + FH / 2, vx: (Math.random() - 0.5) * FW * 0.5, vy: (toward === 0 ? 1 : -1) * FH * 0.18 };
    slow = 0; anc = [ball.x, ball.y];
  }

  /* ---------- Gerät (Rot, oben) ---------- */
  function cpu(dt) {
    var a = AI[cfg.level], i, best = -1, bd = 1e9, ry;
    cpuT -= dt;
    if (cpuT <= 0) {
      cpuT = a.react;
      // zuständig: die rote Stange knapp oberhalb des Balls (von dort schießt Rot nach unten)
      for (i = 0; i < RODS.length; i++) { if (RODS[i][0] !== 1) { continue; } ry = rodY(i); if (ry < ball.y + FHT && ball.y - ry < bd) { bd = ball.y - ry; best = i; } }
      if (best < 0) { best = 0; }
      // Verschiebung suchen, bei der eine Figur dieser Stange genau über dem Ball steht
      var n = RODS[best][2], k, cand = 0, cd = 1e9, xs0 = figs(best, 0), xs1 = figs(best, 1), tx = ball.x + ball.vx * 0.12 + (Math.random() - 0.5) * FWD * a.err * 2;
      for (k = 0; k < n; k++) {
        var per = xs1[k] - xs0[k], uu = per ? (tx - xs0[k]) / per : 0;
        uu = Math.max(-1, Math.min(1, uu));
        var miss = Math.abs(xs0[k] + per * uu - tx);
        if (miss + Math.abs(uu - u[1]) * FWD * 0.5 < cd) { cd = miss + Math.abs(uu - u[1]) * FWD * 0.5; cand = uu; }
      }
      cpuAim = cand;
    }
    var du = cpuAim - u[1], st = a.speed * dt;
    ut[1] = u[1] + Math.max(-st, Math.min(st, du));
    // schießen, wenn der Ball direkt unter einer roten Figur liegt
    if (kick[1] <= -0.12) {
      for (i = 0; i < RODS.length; i++) {
        if (RODS[i][0] !== 1) { continue; }
        ry = rodY(i);
        var dy = ball.y - ry;
        if (dy > 0 && dy < FHT * 2.4) {
          var xs = figs(i, u[1]);
          for (k = 0; k < xs.length; k++) { if (Math.abs(xs[k] - ball.x) < FWD * 0.75 && Math.random() < a.kick) { shoot(1); return; } }
        }
      }
    }
  }

  /* ---------- Physik ---------- */
  function step(dt) {
    var s, i, k;
    if (Duell.cpu()) { cpu(dt); }
    // Tastatur
    if (keys[37]) { ut[0] = Math.max(-1, ut[0] - 2.2 * dt); } if (keys[39]) { ut[0] = Math.min(1, ut[0] + 2.2 * dt); }
    if (!Duell.cpu()) { if (keys[65]) { ut[1] = Math.min(1, ut[1] + 2.2 * dt); } if (keys[68]) { ut[1] = Math.max(-1, ut[1] - 2.2 * dt); } }
    for (s = 0; s < 2; s++) {
      var nu = u[s] + Math.max(-6 * dt, Math.min(6 * dt, ut[s] - u[s]));      // Stangen folgen dem Finger schnell, aber nicht sofort
      uv[s] = (nu - u[s]) / dt; u[s] = nu; kick[s] = Math.max(-1, kick[s] - dt); lift[s] = Math.max(0, lift[s] - dt);
    }
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    var fr = Math.exp(-0.45 * dt); ball.vx *= fr; ball.vy *= fr;
    // Banden
    if (ball.x < FX + BR) { ball.x = FX + BR; ball.vx = Math.abs(ball.vx) * 0.8; SND.play("abprall", { vol: .5 }); }
    if (ball.x > FX + FW - BR) { ball.x = FX + FW - BR; ball.vx = -Math.abs(ball.vx) * 0.8; SND.play("abprall", { vol: .5 }); }
    var inGoal = Math.abs(ball.x - (FX + FW / 2)) < GW / 2 - BR * 0.5;
    if (ball.y < FY + BR && !inGoal) { ball.y = FY + BR; ball.vy = Math.abs(ball.vy) * 0.8; SND.play("abprall", { vol: .5 }); }
    if (ball.y > FY + FH - BR && !inGoal) { ball.y = FY + FH - BR; ball.vy = -Math.abs(ball.vy) * 0.8; SND.play("abprall", { vol: .5 }); }
    if (ball.y < FY - BR * 1.5) { playing = false; Duell.point(0, "Tor!", "Gegentor"); return; }
    if (ball.y > FY + FH + BR * 1.5) { playing = false; Duell.point(1, "Tor!", "Gegentor"); return; }
    // Figuren
    for (i = 0; i < RODS.length; i++) {
      var t = RODS[i][0], ry = rodY(i), dir = t === 0 ? -1 : 1, xs = figs(i, u[t]), kk = kick[t] > 0, max = figs(i, 1)[0] - figs(i, 0)[0];
      if (Math.abs(ball.y - ry) > FHT * 3 || lift[t] > 0) { continue; }      // nach einem Schuss klappen die eigenen Figuren kurz hoch
      for (k = 0; k < xs.length; k++) {
        var hw = FWD / 2, hh = FHT / 2, cy = ry, ext = kk ? FHT * 1.1 : 0;
        // beim Schuss reicht der Fuß weiter in Schussrichtung
        var top = cy - hh + (dir < 0 ? -ext : 0), bot = cy + hh + (dir > 0 ? ext : 0);
        var nx = Math.max(xs[k] - hw, Math.min(ball.x, xs[k] + hw)), ny = Math.max(top, Math.min(ball.y, bot));
        var dx = ball.x - nx, dy = ball.y - ny, dd = dx * dx + dy * dy;
        if (dd >= BR * BR) { continue; }
        var dist = Math.sqrt(dd), px, py;
        if (dist > 0.001) { px = dx / dist; py = dy / dist; } else { px = 0; py = ball.y < cy ? -1 : 1; }
        ball.x = nx + px * BR * 1.01; ball.y = ny + py * BR * 1.01;
        var rodV = uv[t] * max;
        if (kk && py * dir > 0.2) {
          // Schuss: kräftig in Richtung gegnerisches Tor, seitlich je nach Trefferpunkt und Stangenbewegung
          var off = (ball.x - xs[k]) / hw, sp = FH * (1.6 + Math.random() * 0.25), gx = FX + FW / 2 - ball.x, gy = (dir < 0 ? FY : FY + FH) - ball.y;
          ball.vy = dir * sp; ball.vx = gx / Math.abs(gy || 1) * sp * 0.85 + off * sp * 0.2 + rodV * 0.3;
          kick[t] = 0; lift[t] = 0.3; SND.play("abprall");
        } else {
          var vn = ball.vx * px + ball.vy * py;
          if (vn < 0) { ball.vx -= 1.55 * vn * px; ball.vy -= 1.55 * vn * py; if (vn < -FH * 0.1) { SND.play("abprall", { vol: .6 }); } }
          ball.vx += rodV * 0.25 * Math.abs(px);
        }
      }
    }
    var v = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy), vmax = FH * 2.4;
    if (v > vmax) { ball.vx *= vmax / v; ball.vy *= vmax / v; }
    // kommt der Ball nicht vom Fleck (liegt tot oder klemmt zwischen Figur und Bande), rollt er zur nächsten
    // Stange bzw. zur Mitte (wie die Mulden echter Tische); hilft das nicht, gibt es einen Einwurf
    if ((ball.x - anc[0]) * (ball.x - anc[0]) + (ball.y - anc[1]) * (ball.y - anc[1]) > BR * BR * 9) { anc = [ball.x, ball.y]; slow = 0; }
    else {
      slow += dt;
      if (slow > 1.6) {
        var near = 0, nd = 1e9;
        for (i = 0; i < RODS.length; i++) { if (Math.abs(rodY(i) - ball.y) < nd) { nd = Math.abs(rodY(i) - ball.y); near = i; } }
        ball.vy += (rodY(near) - ball.y > 0 ? 1 : -1) * FH * 0.4 * dt;
        ball.vx += (FX + FW / 2 - ball.x > 0 ? 1 : -1) * FH * 0.4 * dt;
        if (slow > 4.5) { serve(rnd(2)); }
      }
    }
  }

  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live() && ball) { var n = Math.ceil(dt / 0.004), k; for (k = 0; k < n && playing; k++) { step(dt / n); } }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  /* ---------- Zeichnen ---------- */
  function draw() {
    var C = Duell.colors, i, k;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#2b1d14"; ctx.fillRect(0, 0, W, H);                                     // Holzrahmen
    ctx.fillStyle = "#3f2a1c"; ctx.fillRect(4, 4, W - 8, H - 8);
    for (i = 0; i < 10; i++) { ctx.fillStyle = i % 2 ? "#2f8f4e" : "#329853"; ctx.fillRect(FX, FY + FH * i / 10, FW, FH / 10 + 1); }
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2;
    ctx.strokeRect(FX + 1, FY + 1, FW - 2, FH - 2);
    ctx.beginPath(); ctx.moveTo(FX, FY + FH / 2); ctx.lineTo(FX + FW, FY + FH / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(FX + FW / 2, FY + FH / 2, FW * 0.15, 0, 7); ctx.stroke();
    ctx.strokeRect(FX + FW / 2 - GW * 0.8, FY, GW * 1.6, FH * 0.09); ctx.strokeRect(FX + FW / 2 - GW * 0.8, FY + FH - FH * 0.09, GW * 1.6, FH * 0.09);
    ctx.fillStyle = "#111"; ctx.fillRect(FX + FW / 2 - GW / 2, FY - 14, GW, 14); ctx.fillRect(FX + FW / 2 - GW / 2, FY + FH, GW, 14);
    ctx.fillStyle = C[1]; ctx.fillRect(FX + FW / 2 - GW / 2, FY - 4, GW, 4);
    ctx.fillStyle = C[0]; ctx.fillRect(FX + FW / 2 - GW / 2, FY + FH, GW, 4);
    // Stangen und Figuren
    for (i = 0; i < RODS.length; i++) {
      var t = RODS[i][0], ry = rodY(i), xs = figs(i, u[t]), dir = t === 0 ? -1 : 1, kk = kick[t] > 0;
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, ry + 3, W, 4);
      ctx.fillStyle = "#c7ced8"; ctx.fillRect(0, ry - 2, W, 4);
      for (k = 0; k < xs.length; k++) {
        var x = xs[k], hw = FWD / 2, hh = FHT / 2;
        ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(x - hw + 3, ry - hh + 4, FWD, FHT);
        if (kk) { ctx.fillStyle = "#111"; ctx.fillRect(x - hw * 0.45, dir < 0 ? ry - hh - FHT * 1.1 : ry + hh, hw * 0.9, FHT * 1.1); }   // Bein beim Schuss
        ctx.fillStyle = "#111"; box(x - hw - 1, ry - hh - 1, FWD + 2, FHT + 2, 4); ctx.fill();
        ctx.fillStyle = C[t]; box(x - hw, ry - hh, FWD, FHT, 4); ctx.fill();
        ctx.fillStyle = "#f2c9a0"; ctx.beginPath(); ctx.arc(x, ry, Math.min(hw, hh) * 0.55, 0, 7); ctx.fill();
        ctx.fillStyle = "#3a2516"; ctx.beginPath(); ctx.arc(x, ry + dir * -Math.min(hw, hh) * 0.12, Math.min(hw, hh) * 0.36, 0, 7); ctx.fill();
      }
    }
    if (ball) {
      ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.arc(ball.x + 2, ball.y + 3, BR, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ball.x, ball.y, BR, 0, 7); ctx.fill();
      ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(ball.x, ball.y, BR * 0.38, 0, 7); ctx.fill();
    }
  }
  function box(x, y, w2, h2, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w2 - r, y); ctx.quadraticCurveTo(x + w2, y, x + w2, y + r); ctx.lineTo(x + w2, y + h2 - r);
    ctx.quadraticCurveTo(x + w2, y + h2, x + w2 - r, y + h2); ctx.lineTo(x + r, y + h2); ctx.quadraticCurveTo(x, y + h2, x, y + h2 - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  Duell.init({
    game: "kicker", title: "Tischfußball", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); ptr = {}; u = [0, 0]; ut = [0, 0]; kick = [-1, -1]; lift = [0, 0]; ball = null; serve(rnd(2)); ball.vx = ball.vy = 0; playing = false; loop(); },
    round: function () { var last = ball && ball.y < FY ? 1 : ball && ball.y > FY + FH ? 0 : rnd(2); u = [0, 0]; ut = [0, 0]; serve(last); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__ki = { s: function () { return { ball: ball ? [Math.round(ball.x), Math.round(ball.y), Math.round(ball.vx), Math.round(ball.vy)] : null, u: [+u[0].toFixed(2), +u[1].toFixed(2)], playing: playing }; },
    figs: function (t) { var r = [], i; for (i = 0; i < RODS.length; i++) { if (RODS[i][0] === t) { r.push([rodY(i), figs(i, u[t]), figs(i, 1)[0] - figs(i, 0)[0], figs(i, 0)]); } } return r; },
    aim: function (s, v) { ut[s] = v; }, shoot: function (s) { shoot(s); } };
})(window, document);
