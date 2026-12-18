/* edding – Asteroiden. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/asteroiden/asteroiden.js). Braucht design.js,
   common.js ($, store, rnd, fitWidth) und rangliste.js (LBC).

   Drehen, Schub, Schießen; große Brocken zerfallen in mittlere und kleine. Jede Welle bringt einen Brocken mehr.
   3 Leben, alle 10 000 Punkte ein weiteres. Steuerung: Tasten unter dem Spielfeld oder Pfeiltasten + Leertaste. */
(function (w, d) {
  "use strict";
  var cv = $("#asCv"), ctx = cv.getContext("2d"), box = $("#asBoard");
  var W, H, U, ship, rocks, shots, parts, score, lives, wave, over, paused, best = store.get("as.best", 0), nextLife, cool, raf = 0, last = 0, keys = {};
  var rafFn = w.requestAnimationFrame || w.msRequestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };
  var SIZE = [0, 0.032, 0.06, 0.11], PTS = [0, 100, 50, 20];   // Radius (Anteil der Breite) und Punkte je Größe 1–3

  function rand(a, b) { return a + Math.random() * (b - a); }
  function wrap(o) { if (o.x < 0) { o.x += W; } if (o.x > W) { o.x -= W; } if (o.y < 0) { o.y += H; } if (o.y > H) { o.y -= H; } }
  function rock(x, y, s) {
    var n = 9 + rnd(4), pts = [], i, a = rand(0, Math.PI * 2), sp = U * rand(0.06, 0.13) * (4 - s) * (1 + wave * 0.04);
    for (i = 0; i < n; i++) { pts.push(rand(0.72, 1.12)); }
    return { x: x, y: y, s: s, r: SIZE[s] * W, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a: 0, va: rand(-1, 1), p: pts };
  }
  function newShip() { return { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, safe: 2.5, dead: 0 }; }
  function newWave() {
    var i, x, y, n = 3 + wave;
    for (i = 0; i < n; i++) {
      do { x = rand(0, W); y = rand(0, H); } while (Math.abs(x - ship.x) < W * 0.25 && Math.abs(y - ship.y) < H * 0.25);
      rocks.push(rock(x, y, 3));
    }
    msg("Welle " + (wave + 1));
  }
  function newGame() {
    score = 0; lives = 3; wave = 0; over = false; paused = false; nextLife = 10000; cool = 0;
    rocks = []; shots = []; parts = []; ship = newShip();
    newWave(); stats(); loop();
  }
  function msg(s) { $("#asMsg").textContent = s; }
  function stats() { $("#asScore").textContent = score; $("#asLives").textContent = lives; $("#asBest").textContent = best; }
  function boom(x, y, n, col) {
    for (var i = 0; i < n; i++) { var a = rand(0, Math.PI * 2), sp = U * rand(0.05, 0.4); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.4, 1), c: col }); }
  }
  function hitRock(i) {
    var r = rocks[i];
    rocks.splice(i, 1);
    score += PTS[r.s];
    SND.play("treffer", { vol: .5 + r.s * .15 });
    if (score >= nextLife) { lives++; nextLife += 10000; msg("Extraleben!"); SND.play("bonus"); }
    boom(r.x, r.y, 6 + r.s * 4, null);
    if (r.s > 1) { rocks.push(rock(r.x, r.y, r.s - 1)); rocks.push(rock(r.x, r.y, r.s - 1)); }
    stats();
  }
  function crash() {
    boom(ship.x, ship.y, 30, "#ff8a65");
    lives--; stats(); SND.play("treffer");
    if (lives <= 0) { gameOver(); return; }
    ship.dead = 1.6; msg("Noch " + lives + " Leben");
  }
  function gameOver() {
    over = true; ship.dead = 99;
    msg("Spiel vorbei – " + score + " Punkte");
    SND.play(score > best && score > 0 ? "sieg" : "aus", { delay: .6 });   // neuer Bestwert: Sieg-Ton
    if (score > best) { best = score; store.set("as.best", best); }
    stats();
    if (score > 0 && w.LBC) { w.LBC.submit("asteroiden", score, null, "Asteroiden", ""); }
  }

  /* ---------- Ablauf ---------- */
  function update(dt) {
    var i, j, s, r, dx, dy, th;
    if (ship.dead > 0) {
      ship.dead -= dt;
      if (ship.dead <= 0 && !over) {
        // erst wieder erscheinen, wenn die Mitte frei ist
        var free = true;
        for (i = 0; i < rocks.length; i++) { dx = rocks[i].x - W / 2; dy = rocks[i].y - H / 2; if (dx * dx + dy * dy < Math.pow(W * 0.18, 2)) { free = false; } }
        if (free) { ship = newShip(); msg(""); } else { ship.dead = 0.2; }
      }
    } else {
      if (keys.l) { ship.a -= 4.2 * dt; }
      if (keys.r) { ship.a += 4.2 * dt; }
      th = keys.u ? U * 0.55 : 0;
      ship.vx += Math.cos(ship.a) * th * dt; ship.vy += Math.sin(ship.a) * th * dt;
      ship.vx *= Math.pow(0.55, dt); ship.vy *= Math.pow(0.55, dt);
      ship.x += ship.vx * dt; ship.y += ship.vy * dt; wrap(ship);
      if (ship.safe > 0) { ship.safe -= dt; }
      cool -= dt;
      if (keys.f && cool <= 0 && shots.length < 6) {
        shots.push({ x: ship.x + Math.cos(ship.a) * U * 0.04, y: ship.y + Math.sin(ship.a) * U * 0.04, vx: Math.cos(ship.a) * U * 0.9 + ship.vx, vy: Math.sin(ship.a) * U * 0.9 + ship.vy, t: 0.9 }); SND.play("schuss");
        cool = 0.22;
      }
    }
    for (i = shots.length - 1; i >= 0; i--) {
      s = shots[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt; wrap(s);
      if (s.t <= 0) { shots.splice(i, 1); continue; }
      for (j = rocks.length - 1; j >= 0; j--) {
        r = rocks[j]; dx = r.x - s.x; dy = r.y - s.y;
        if (dx * dx + dy * dy < r.r * r.r) { shots.splice(i, 1); hitRock(j); break; }
      }
    }
    for (i = 0; i < rocks.length; i++) {
      r = rocks[i]; r.x += r.vx * dt; r.y += r.vy * dt; r.a += r.va * dt; wrap(r);
      if (ship.dead <= 0 && ship.safe <= 0) {
        dx = r.x - ship.x; dy = r.y - ship.y;
        if (dx * dx + dy * dy < Math.pow(r.r * 0.85 + U * 0.022, 2)) { crash(); }
      }
    }
    for (i = parts.length - 1; i >= 0; i--) { s = parts[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt; if (s.t <= 0) { parts.splice(i, 1); } }
    if (!rocks.length && !over) { wave++; newWave(); }
  }

  /* ---------- Zeichnen ---------- */
  function size() {
    W = fitWidth(520, 1.2, box); H = Math.round(W * 1.2); U = W;
    var r = w.devicePixelRatio || 1;
    cv.style.width = W + "px"; cv.style.height = H + "px"; box.style.width = W + "px";
    cv.width = Math.round(W * r); cv.height = Math.round(H * r);
    ctx.setTransform(r, 0, 0, r, 0, 0);
  }
  function draw() {
    var c = (w.UI && w.UI.c) || { ac: "#4fc3f7" }, i, k, r, s, line = c.link || "#9fe3ff";
    ctx.fillStyle = "#070a14"; ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = Math.max(1.5, W / 260); ctx.lineJoin = "round";
    ctx.strokeStyle = "#cfd8e3";
    for (i = 0; i < rocks.length; i++) {
      r = rocks[i]; ctx.beginPath();
      for (k = 0; k < r.p.length; k++) {
        var a = r.a + k / r.p.length * Math.PI * 2, x = r.x + Math.cos(a) * r.r * r.p[k], y = r.y + Math.sin(a) * r.r * r.p[k];
        if (k) { ctx.lineTo(x, y); } else { ctx.moveTo(x, y); }
      }
      ctx.closePath(); ctx.stroke();
    }
    ctx.fillStyle = "#fff59d";
    for (i = 0; i < shots.length; i++) { ctx.beginPath(); ctx.arc(shots[i].x, shots[i].y, U * 0.006, 0, Math.PI * 2); ctx.fill(); }
    for (i = 0; i < parts.length; i++) { s = parts[i]; ctx.globalAlpha = Math.min(1, s.t * 1.5); ctx.fillStyle = s.c || "#cfd8e3"; ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3); }
    ctx.globalAlpha = 1;
    if (ship.dead <= 0 && !(ship.safe > 0 && Math.floor(ship.safe * 8) % 2)) {
      var z = U * 0.03, ca = Math.cos(ship.a), sa = Math.sin(ship.a);
      var p = function (fx, fy) { return [ship.x + (fx * ca - fy * sa) * z, ship.y + (fx * sa + fy * ca) * z]; };
      var A = p(1.3, 0), B = p(-0.9, 0.8), C = p(-0.5, 0), D = p(-0.9, -0.8);
      ctx.strokeStyle = line; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(C[0], C[1]); ctx.lineTo(D[0], D[1]); ctx.closePath(); ctx.stroke();
      if (keys.u && Math.random() < 0.8) {
        var E = p(-0.7, 0.35), F = p(-1.5 - Math.random() * 0.5, 0), G = p(-0.7, -0.35);
        ctx.strokeStyle = "#ffb74d"; ctx.beginPath(); ctx.moveTo(E[0], E[1]); ctx.lineTo(F[0], F[1]); ctx.lineTo(G[0], G[1]); ctx.stroke();
      }
    }
    if (paused && !over) { ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(0, 0, W, H); ctx.fillStyle = "#fff"; ctx.font = "600 " + Math.round(W / 14) + "px sans-serif"; ctx.textAlign = "center"; ctx.fillText("Pause", W / 2, H / 2); }
  }
  function loop() {
    if (raf) { return; }
    raf = 1;
    rafFn(function tick(t) {
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
      last = t;
      if (!paused) { update(dt); }
      draw();
      if (!over || parts.length) { rafFn(tick); } else { raf = 0; last = 0; }
    });
  }

  /* ---------- Bedienung ---------- */
  var KEYMAP = { 37: "l", 39: "r", 38: "u", 32: "f", 65: "l", 68: "r", 87: "u" };
  d.addEventListener("keydown", function (e) {
    var k = KEYMAP[e.keyCode], tg = e.target || e.srcElement;
    if (tg && /^(INPUT|TEXTAREA)$/.test(tg.tagName)) { return; }
    if (e.keyCode === 80 || e.keyCode === 27) { togglePause(); return; }
    if (!k) { return; }
    keys[k] = true; if (e.preventDefault) { e.preventDefault(); }
  }, false);
  d.addEventListener("keyup", function (e) { var k = KEYMAP[e.keyCode]; if (k) { keys[k] = false; } }, false);
  /* Tasten unter dem Spielfeld: gedrückt halten */
  function hold(el, k) {
    function on(e) { keys[k] = true; el.className = el.className.replace(/ down|$/, " down"); if (e && e.preventDefault) { e.preventDefault(); } }
    function off() { keys[k] = false; el.className = el.className.replace(/ down/g, ""); }
    if (w.PointerEvent) {
      el.addEventListener("pointerdown", function (e) { try { el.setPointerCapture(e.pointerId); } catch (x) {} on(e); }, false);
      el.addEventListener("pointerup", off, false); el.addEventListener("pointercancel", off, false); el.addEventListener("lostpointercapture", off, false);
    } else {
      el.addEventListener("touchstart", on, false); el.addEventListener("touchend", off, false); el.addEventListener("touchcancel", off, false);
      el.addEventListener("mousedown", on, false); el.addEventListener("mouseup", off, false); el.addEventListener("mouseleave", off, false);
    }
    el.oncontextmenu = function () { return false; };
  }
  hold($("#asL"), "l"); hold($("#asR"), "r"); hold($("#asU"), "u"); hold($("#asF"), "f");
  function togglePause() { if (over) { return; } paused = !paused; msg(paused ? "Pause" : ""); }
  d.addEventListener("visibilitychange", function () { if (d.hidden && !over) { paused = true; msg("Pause"); keys = {}; } }, false);
  cv.onclick = function () { if (paused) { togglePause(); } };
  $("#asNew").onclick = function () { newGame(); };
  $("#asPause").onclick = togglePause;
  w.addEventListener("resize", function () {
    var oW = W, oH = H, i, f;
    size(); f = W / oW;
    if (!ship) { return; }
    ship.x *= f; ship.y *= H / oH;
    for (i = 0; i < rocks.length; i++) { rocks[i].x *= f; rocks[i].y *= H / oH; rocks[i].r = SIZE[rocks[i].s] * W; }
    draw();
  }, false);
  size(); newGame();
})(window, document);
