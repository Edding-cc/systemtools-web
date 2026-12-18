/* edding – Animal Tower. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js, einzel.js, rangliste.js und planck.min.js
   (Physik-Bibliothek Planck.js 0.3.0, zlib-Lizenz).

   Man bekommt immer ein zufälliges Tier. Es lässt sich seitlich verschieben (ziehen oder Pfeiltasten) und drehen
   (45°-Schritte), dann fallen lassen. Ziel: möglichst viele Tiere stapeln, ohne dass eines von der Plattform fällt.
   Allein: Jedes Tier, das liegen bleibt, ist ein Punkt (Rangliste). Zu zweit: abwechselnd; wer etwas herunterwirft,
   verliert. Spielwelt in Metern: 7,5 m breit, Plattform 6,2 m. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, pl = w.planck, V = pl.Vec2, WW = 7.5, PY = 1.0, PH = 0.3, PW = 6.2;
  /* Tiere aus konvexen Teilen (Meter, y nach oben); e = Auge, c = Farbe je Teil */
  var ANIMALS = [
    { n: "Fuchs", p: [[[-0.8, -0.15], [0.6, -0.15], [0.7, 0.25], [-0.7, 0.3]], [[0.55, 0.05], [1.05, 0.1], [0.75, 0.45], [0.55, 0.4]], [[-0.75, 0], [-1.25, 0.35], [-1, 0.45], [-0.65, 0.25]], [[-0.6, -0.45], [-0.45, -0.45], [-0.45, -0.15], [-0.6, -0.15]], [[0.3, -0.45], [0.45, -0.45], [0.45, -0.15], [0.3, -0.15]]], c: ["#ef6c00", "#ef6c00", "#ef6c00", "#6d3a14", "#6d3a14"], e: [0.8, 0.28] },
    { n: "Orca", p: [[[-0.95, -0.1], [-0.6, -0.32], [0.5, -0.32], [0.95, -0.05], [0.85, 0.2], [0.3, 0.32], [-0.6, 0.28], [-0.95, 0.1]], [[-0.1, 0.3], [0.15, 0.3], [-0.05, 0.72]], [[-0.9, -0.05], [-1.3, 0.28], [-1.32, -0.3]]], c: ["#263238", "#263238", "#263238"], e: [0.55, 0.08], belly: true },
    { n: "Roter Panda", p: [[[-0.55, -0.1], [0.5, -0.1], [0.5, 0.35], [-0.55, 0.35]], [[0.4, 0.15], [0.85, 0.15], [0.85, 0.6], [0.4, 0.6]], [[-0.55, 0.05], [-1, 0.25], [-0.95, 0.42], [-0.55, 0.3]], [[-0.5, -0.45], [-0.32, -0.45], [-0.32, -0.1], [-0.5, -0.1]], [[0.28, -0.45], [0.46, -0.45], [0.46, -0.1], [0.28, -0.1]]], c: ["#c0582a", "#c0582a", "#9a3f1a", "#4e2a1a", "#4e2a1a"], e: [0.72, 0.42] },
    { n: "Igel", p: [[[-0.7, -0.25], [0.55, -0.25], [0.6, 0.05], [0.35, 0.35], [-0.3, 0.42], [-0.65, 0.15]], [[0.5, -0.25], [0.95, -0.15], [0.55, 0.1]]], c: ["#9c5b43", "#f3d9b1"], e: [0.68, -0.08] },
    { n: "Möwe", p: [[[-0.5, -0.2], [0.4, -0.25], [0.6, 0], [0.35, 0.25], [-0.4, 0.2]], [[-0.3, 0.1], [0.2, 0.15], [-0.45, 0.62]], [[0.55, 0.05], [0.88, -0.02], [0.55, -0.1]]], c: ["#eceff1", "#37474f", "#ff9800"], e: [0.38, 0.08] },
    { n: "Reh", p: [[[-0.65, 0], [0.6, 0], [0.6, 0.4], [-0.65, 0.4]], [[0.45, 0.25], [0.8, 0.25], [0.95, 0.85], [0.6, 0.85]], [[-0.58, -0.55], [-0.46, -0.55], [-0.46, 0], [-0.58, 0]], [[-0.3, -0.55], [-0.18, -0.55], [-0.18, 0], [-0.3, 0]], [[0.22, -0.55], [0.34, -0.55], [0.34, 0], [0.22, 0]], [[0.46, -0.55], [0.58, -0.55], [0.58, 0], [0.46, 0]]], c: ["#c8773f", "#c8773f", "#8d4e25", "#8d4e25", "#8d4e25", "#8d4e25"], e: [0.8, 0.7] },
    { n: "Pinguin", p: [[[-0.3, -0.5], [0.3, -0.5], [0.38, 0.1], [0.2, 0.5], [-0.2, 0.5], [-0.38, 0.1]]], c: ["#212121"], e: [0.08, 0.3], belly: true },
    { n: "Schildkröte", p: [[[-0.6, 0], [0.6, 0], [0.4, 0.38], [-0.4, 0.38]], [[0.55, 0], [0.88, 0.05], [0.88, 0.25], [0.55, 0.2]], [[-0.5, -0.2], [-0.3, -0.2], [-0.3, 0], [-0.5, 0]], [[0.3, -0.2], [0.5, -0.2], [0.5, 0], [0.3, 0]]], c: ["#558b2f", "#9ccc65", "#9ccc65", "#9ccc65"], e: [0.76, 0.16] },
    { n: "Elefant", p: [[[-0.75, -0.1], [0.65, -0.1], [0.65, 0.6], [-0.75, 0.6]], [[0.5, 0.15], [1, 0.2], [1, 0.65], [0.5, 0.7]], [[0.85, -0.3], [1, -0.3], [1, 0.25], [0.85, 0.25]], [[-0.68, -0.45], [-0.46, -0.45], [-0.46, -0.1], [-0.68, -0.1]], [[0.38, -0.45], [0.6, -0.45], [0.6, -0.1], [0.38, -0.1]]], c: ["#90a4ae", "#90a4ae", "#78909c", "#78909c", "#78909c"], e: [0.75, 0.5] },
    { n: "Frosch", p: [[[-0.5, -0.2], [0.5, -0.2], [0.45, 0.15], [0.2, 0.3], [-0.2, 0.3], [-0.45, 0.15]]], c: ["#7cb342"], e: [0.15, 0.3], frog: true }
  ];
  var box = $("#atBoard"), G = E.canvas(box, 440, 1.45, function () { draw(); }), ctx = G.ctx;
  var mode = store.get("at.mode", 0) === 1 ? 1 : 0, world, bodies = [], hover = null, phase = "aim", settle = 0, wait = 0, score = 0, turn = 0, camY = 0;
  var wins = [0, 0], acc = 0, loser = -1, over = false, run = E.loop(step), drag = null;

  function S() { return G.W / WW; }
  function newGame() {
    world = pl.World({ gravity: V(0, -10) });
    var ground = world.createBody({ type: "static", position: V(WW / 2, PY) });
    ground.createFixture(pl.Box(PW / 2, PH / 2), { friction: 0.9 });
    bodies = []; score = 0; turn = 0; camY = 0; over = false; loser = -1; phase = "aim"; acc = 0;
    nextAnimal(); hud(); msg(mode === 1 ? "Blau beginnt" : "Verschieben, drehen, fallen lassen"); run();
    var bs = $("#atMode").getElementsByTagName("button"), k;
    for (k = 0; k < bs.length; k++) { bs[k].setAttribute("aria-pressed", +bs[k].getAttribute("data-m") === mode ? "true" : "false"); }
  }
  function towerTop() {
    var top = PY + PH / 2, i, b, f, k, v;
    for (i = 0; i < bodies.length; i++) {
      b = bodies[i];
      for (f = b.getFixtureList(); f; f = f.getNext()) {
        var sh = f.getShape(), vs = sh.m_vertices;
        for (k = 0; k < vs.length; k++) { v = b.getWorldPoint(vs[k]); if (v.y > top) { top = v.y; } }
      }
    }
    return top;
  }
  function nextAnimal() {
    var a = ANIMALS[rnd(ANIMALS.length)];
    hover = { a: a, x: WW / 2, ang: 0, y: Math.max(towerTop() + 2.4, PY + 4) };
    phase = "aim";
  }
  function hud() {
    $("#atScore").textContent = mode === 1 ? wins[0] + " : " + wins[1] : score;
    $("#atScoreL").textContent = mode === 1 ? "Blau : Rot" : "Tiere";
    $("#atBest").textContent = mode === 1 ? (turn === 0 ? "Blau" : "Rot") : store.get("at.best", 0);
    $("#atBestL").textContent = mode === 1 ? "am Zug" : "Rekord";
    $("#atDrop").disabled = $("#atRot").disabled = phase !== "aim" || over;
  }
  function msg(t) { $("#atMsg").textContent = t; }
  function drop() {
    if (phase !== "aim" || over) { return; }
    var a = hover.a, b = world.createDynamicBody({ position: V(hover.x, hover.y), angle: hover.ang }), k;
    for (k = 0; k < a.p.length; k++) {
      b.createFixture(pl.Polygon(a.p[k].map(function (q) { return V(q[0], q[1]); })), { density: 1, friction: 0.85, restitution: 0.02 });
    }
    b.setUserData(a);
    bodies.push(b);
    phase = "fall"; settle = 0; wait = 0; hover = null; hud(); msg(""); run();
  }
  function rotate() { if (phase === "aim" && !over) { hover.ang += Math.PI / 4; run(); } }
  function moveBy(dx) { if (phase === "aim" && !over) { hover.x = Math.max(0.6, Math.min(WW - 0.6, hover.x + dx)); run(); } }
  function lost() {
    over = true; phase = "over";
    if (mode === 0) {
      var rec = E.finish({ key: "at.best", score: score, board: "animaltower", game: "Animal Tower" });
      msg("Runtergefallen – " + score + (score === 1 ? " Tier" : " Tiere") + (rec && score > 0 ? " (Rekord)" : ""));
      SND.play(rec && score > 0 ? "sieg" : "aus");   // neuer Bestwert: Sieg-Ton
    } else {
      loser = turn; wins[1 - turn]++;
      msg((turn === 0 ? "Blau" : "Rot") + " hat etwas heruntergeworfen – " + (turn === 0 ? "Rot" : "Blau") + " gewinnt");
      SND.play("sieg");
    }
    hud();
  }
  function step(dt) {
    var i, b, calm = true;
    if (!world) { return false; }
    if (phase === "fall") {
      acc += dt;
      while (acc >= 1 / 60) { world.step(1 / 60, 8, 3); acc -= 1 / 60; }
      wait += dt;
      for (i = 0; i < bodies.length; i++) {
        b = bodies[i];
        if (b.getPosition().y < PY - 1.5) { lost(); break; }
        var lv = b.getLinearVelocity();
        if (Math.abs(lv.x) + Math.abs(lv.y) > 0.06 || Math.abs(b.getAngularVelocity()) > 0.08) { calm = false; }
      }
      if (phase === "fall") {
        settle = calm ? settle + dt : 0;
        if ((settle > 0.45 && wait > 0.6) || wait > 7) {
          if (mode === 0) { score++; } else { turn = 1 - turn; }
          SND.play("klick");                                   // Tier liegt
          nextAnimal(); hud();
          if (mode === 1) { msg((turn === 0 ? "Blau" : "Rot") + " ist dran"); }
        }
      }
    } else if (phase === "over") {
      acc += dt;
      while (acc >= 1 / 60) { world.step(1 / 60, 8, 3); acc -= 1 / 60; }
      wait += dt;
    }
    var want = Math.max(0, towerTop() - 5.2);                  // Kamera folgt dem Turm nach oben
    camY += (want - camY) * Math.min(1, dt * 3);
    draw();
    return phase !== "aim" || Math.abs(want - camY) > 0.01 || !!drag;
  }

  /* ---------- Zeichnen ---------- */
  function animal(a, x, y, ang, alpha) {
    var s = S(), k, j, pts, px = x * s, py = G.H - (y - camY) * s;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-ang); ctx.globalAlpha = alpha || 1;
    ctx.lineJoin = "round"; ctx.lineWidth = Math.max(2, s * 0.06); ctx.strokeStyle = "#111";
    for (k = 0; k < a.p.length; k++) {
      pts = a.p[k];
      ctx.fillStyle = a.c[k]; ctx.beginPath();
      for (j = 0; j < pts.length; j++) { if (j) { ctx.lineTo(pts[j][0] * s, -pts[j][1] * s); } else { ctx.moveTo(pts[j][0] * s, -pts[j][1] * s); } }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (a.belly) { ctx.fillStyle = "#fafafa"; ctx.beginPath(); ctx.arc(a.n === "Orca" ? 0.25 * s : 0, a.n === "Orca" ? 0.12 * s : 0.02 * s, s * (a.n === "Orca" ? 0.16 : 0.24), 0, Math.PI * 2); ctx.fill(); }
    if (a.frog) { ctx.fillStyle = "#7cb342"; ctx.beginPath(); ctx.arc(-0.15 * s, -0.32 * s, s * 0.12, 0, Math.PI * 2); ctx.arc(0.15 * s, -0.32 * s, s * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    if (a.e) { ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(a.e[0] * s, -a.e[1] * s, Math.max(1.8, s * 0.06), 0, Math.PI * 2); ctx.fill(); if (a.frog) { ctx.beginPath(); ctx.arc(-0.15 * s, -0.32 * s, Math.max(1.8, s * 0.05), 0, Math.PI * 2); ctx.fill(); } }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function draw() {
    if (!world) { return; }
    var s = S(), i, b, p;
    var sky = ctx.createLinearGradient(0, 0, 0, G.H); sky.addColorStop(0, "#4fc3f7"); sky.addColorStop(1, "#b3e5fc");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, G.W, G.H);
    var gy = G.H - (PY + PH / 2 - camY) * s;                    // Plattform
    ctx.fillStyle = "#8bc34a"; ctx.strokeStyle = "#111"; ctx.lineWidth = 3;
    E.rr(ctx, (WW / 2 - PW / 2) * s, gy, PW * s, PH * s, PH * s * 0.4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#689f38"; ctx.fillRect((WW / 2 - PW / 2) * s + 3, gy + PH * s * 0.55, PW * s - 6, PH * s * 0.3);
    for (i = 0; i < bodies.length; i++) { b = bodies[i]; p = b.getPosition(); animal(b.getUserData(), p.x, p.y, b.getAngle()); }
    if (hover) {
      ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.setLineDash && ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hover.x * s, G.H - (hover.y - camY) * s); ctx.lineTo(hover.x * s, G.H - (PY - camY) * s); ctx.stroke(); ctx.setLineDash && ctx.setLineDash([]);
      animal(hover.a, hover.x, hover.y, hover.ang, 0.95);
    }
    // Höhe
    ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.font = "800 " + Math.round(G.W * 0.09) + "px " + E.FONT; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(mode === 1 ? (turn === 0 ? "Blau" : "Rot") : String(score), G.W * 0.04, G.W * 0.03);
    if (over) { E.banner(ctx, G.W, G.H, mode === 1 ? (loser === 0 ? "Rot" : "Blau") + " gewinnt" : score + (score === 1 ? " Tier" : " Tiere"), "Tippe für ein neues Spiel"); }
  }

  /* ---------- Bedienung ---------- */
  E.pointer(G.cv, {
    down: function (p) { if (over) { if (wait > 0.8) { newGame(); } return; } if (phase === "aim") { drag = { x: p.x, hx: hover.x }; } },
    move: function (p) { if (drag && hover) { hover.x = Math.max(0.6, Math.min(WW - 0.6, drag.hx + (p.x - drag.x) / S())); run(); } },
    up: function () { drag = null; }
  });
  E.keys(function (k) {
    if (k === 37) { moveBy(-0.25); return true; } if (k === 39) { moveBy(0.25); return true; }
    if (k === 38 || k === 82) { rotate(); return true; } if (k === 32 || k === 40) { drop(); return true; }
    return false;
  });
  $("#atRot").onclick = rotate;
  $("#atDrop").onclick = drop;
  $("#atNew").onclick = function () { newGame(); };
  $("#atMode").onclick = function (e) {
    var b = e.target || e.srcElement;
    while (b && b.tagName !== "BUTTON") { b = b.parentNode; }
    if (!b || !b.getAttribute("data-m")) { return; }
    mode = +b.getAttribute("data-m"); store.set("at.mode", mode); wins = [0, 0]; newGame();
  };
  newGame();

  w.__at = { s: function () { return { phase: phase, score: score, turn: turn, over: over, n: bodies.length, hover: hover, top: towerTop(), wins: wins }; }, drop: drop, rotate: rotate, x: function (x) { if (hover) { hover.x = x; } } };
})(window, document);
