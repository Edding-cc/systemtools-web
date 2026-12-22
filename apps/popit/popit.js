/* edding – Pop-It. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/popit/popit.js). Braucht common.js, einzel.js, rangliste.js.

   Modus „Jagd“ (Rangliste): Blasen leuchten auf – drück sie, bevor das Leuchten ausgeht. Verpasst oder eine dunkle
   Blase gedrückt kostet ein Leben (3 Leben). Sind alle Blasen gedrückt, dreht sich das Pop-It um, alle Blasen sind
   wieder oben. Mit jeder Blase wird es etwas schneller. Jede Blase = 1 Punkt, jedes Umdrehen = 5 Punkte.
   Modus „Frei“: einfach drücken oder darüberwischen, ohne Zeit und Punkte (bei „Jagd“ zählt nur Antippen). „Zu zweit“ führt zur Seite apps/popitduell/. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, COLS = 7, ROWS = 8, TAU = Math.PI * 2;
  var RAINBOW = ["#ef476f", "#f78c3b", "#ffd166", "#06d6a0", "#2ec4b6", "#118ab2", "#5e60ce", "#9b5de5"];
  var SHAPES = [
    function (x, y) { return x * x + y * y <= 1.02; },                                                    // Kreis
    function (x, y) { y = -y + 0.15; var a = x * x + y * y - 0.62; return a * a * a - x * x * y * y * y * 1.6 <= 0.02; },   // Herz
    function (x, y) { return Math.abs(x) <= 0.92 && Math.abs(y) <= 0.92; },                               // Quadrat
    function (x, y) { var ax = Math.abs(x), ay = Math.abs(y); return ay <= 0.9 && ax * 0.866 + ay * 0.5 <= 0.92; }   // Sechseck
  ];
  var box = $("#piBoard"), G = E.canvas(box, 440, 1.0, function () { layout(); draw(); });
  var ctx = G.ctx;
  var mode = store.get("pi.mode", 0) === 1 ? 1 : 0, st, bubbles = [], gaps = [], R = 10, run = E.loop(step);

  function layout() {
    if (!st) { return; }
    var W = G.W, H = G.H, sp = W * 0.92 / (COLS + 0.5), r, c, k = 0, x, y, nx, ny, top = H * 0.12;
    R = sp * 0.42;
    bubbles = bubbles.length ? bubbles : [];
    var cells = [];
    for (r = 0; r < ROWS; r++) {
      for (c = 0; c < COLS; c++) {
        x = W * 0.04 + sp * (c + 0.5 + (r % 2 ? 0.5 : 0)); y = top + sp * 0.5 + r * sp * 0.87;
        nx = (x - W / 2) / (W * 0.46); ny = (y - (top + sp * 0.5 + (ROWS - 1) * sp * 0.87 / 2)) / ((ROWS - 1) * sp * 0.87 / 2 + sp * 0.3);
        if (SHAPES[st.shape](nx, ny)) { cells.push({ x: x, y: y, row: r }); }
      }
    }
    if (bubbles.length !== cells.length) {
      bubbles = cells.map(function (q) { return { x: q.x, y: q.y, row: q.row, down: false, lit: 0, life: 0, pop: 0, bad: 0 }; });
    } else {
      for (k = 0; k < cells.length; k++) { bubbles[k].x = cells[k].x; bubbles[k].y = cells[k].y; }
    }
    findGaps();
  }
  /* Zwischen je drei Nachbarblasen bliebe ein kleines Dreieck frei, durch das der Hintergrund scheint: diese Dreiecke
     merken, draw() füllt sie in Reihenfarbe (Nachbarabstand ≈ 2,4 R) */
  function findGaps() {
    var k, j, i, a, b, c, lim = R * R * 6.5;
    function near(p, q) { return (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y) < lim; }
    gaps = [];
    for (k = 0; k < bubbles.length; k++) {
      for (j = k + 1; j < bubbles.length; j++) {
        a = bubbles[k]; b = bubbles[j];
        if (!near(a, b)) { continue; }
        for (i = j + 1; i < bubbles.length; i++) { c = bubbles[i]; if (near(a, c) && near(b, c)) { gaps.push([a, b, c]); } }
      }
    }
  }
  function newGame() {
    st = { shape: rnd(SHAPES.length), score: 0, lives: 3, round: 1, over: false, started: false, t: 0, spawnT: 0.6, flip: 0, hue: rnd(RAINBOW.length) };
    bubbles = []; layout(); hud();
    msg(mode === 0 ? "Drück die leuchtenden Blasen" : "Einfach drücken");
    var bs = $("#piMode").getElementsByTagName("button"), k;
    for (k = 0; k < bs.length; k++) { bs[k].setAttribute("aria-pressed", +bs[k].getAttribute("data-m") === mode ? "true" : "false"); }
    draw(); run();
  }
  function speed() { var n = st.score; return { life: Math.max(0.6, 2.0 * Math.pow(0.992, n)), gap: Math.max(0.2, 0.62 * Math.pow(0.988, n)), max: Math.min(5, 1 + Math.floor(n / 18)) }; }
  function hud() {
    $("#piScore").textContent = mode === 0 ? st.score : popped();
    $("#piScoreL").textContent = mode === 0 ? "Punkte" : "Gedrückt";
    $("#piLives").textContent = mode === 0 ? (st.lives > 0 ? new Array(st.lives + 1).join("♥") : "–") : st.round - 1;
    $("#piLivesL").textContent = mode === 0 ? "Leben" : "Umgedreht";
    $("#piBest").textContent = store.get("pi.best", 0);
  }
  function msg(t) { $("#piMsg").textContent = t; }
  function popped() { var n = 0; for (var k = 0; k < bubbles.length; k++) { if (bubbles[k].down) { n++; } } return n; }
  function litCount() { var n = 0; for (var k = 0; k < bubbles.length; k++) { if (bubbles[k].lit > 0) { n++; } } return n; }

  function loseLife(b) {
    st.lives--; if (b) { b.bad = 1; }
    if (w.navigator.vibrate) { try { w.navigator.vibrate(60); } catch (e) {} }
    if (st.lives <= 0) {
      st.over = true; st.t = 0;
      for (var k = 0; k < bubbles.length; k++) { bubbles[k].lit = 0; }
      var rec = E.finish({ key: "pi.best", score: st.score, board: "popit", game: "Pop-It", variant: "Jagd" });
      msg("Vorbei – " + E.pts(st.score) + (rec && st.score > 0 ? " (Rekord)" : ""));
    }
    hud();
  }
  function press(b) {
    if (st.over) { if (st.t > 0.6) { newGame(); } return; }
    if (st.flip > 0 || !b || b.down) { return; }
    if (mode === 0) {
      if (!st.started) { st.started = true; msg(""); }
      if (b.lit <= 0) { loseLife(b); run(); return; }
      b.lit = 0; st.score++;
    }
    b.down = true; b.pop = 1; SND.play("plop");
    if (popped() === bubbles.length) {                                  // alles gedrückt → umdrehen
      st.flip = 1; st.round++;
      if (mode === 0) { st.score += 5; msg("Umgedreht! +5 – jetzt schneller"); }
    }
    hud(); run();
  }
  function step(dt) {
    var k, b, sp, cand;
    st.t += dt;
    for (k = 0; k < bubbles.length; k++) {
      b = bubbles[k];
      if (b.pop > 0) { b.pop = Math.max(0, b.pop - dt * 5); }
      if (b.bad > 0) { b.bad = Math.max(0, b.bad - dt * 2.5); }
    }
    if (st.flip > 0) {
      st.flip -= dt * 1.8;
      if (st.flip <= 0.5 && bubbles[0] && bubbles[0].down) {       // in der Mitte der Drehung: neue Form, alles wieder oben
        st.shape = (st.shape + 1 + rnd(SHAPES.length - 1)) % SHAPES.length; st.hue = (st.hue + 3) % RAINBOW.length;
        bubbles = []; layout(); hud();
      }
      if (st.flip <= 0) { st.flip = 0; st.spawnT = 0.5; }
    } else if (mode === 0 && st.started && !st.over) {
      sp = speed();
      for (k = 0; k < bubbles.length; k++) {
        b = bubbles[k];
        if (b.lit > 0) { b.lit -= dt / b.life; if (b.lit <= 0) { b.lit = 0; loseLife(b); if (st.over) { break; } } }
      }
      st.spawnT -= dt;
      if (!st.over && st.spawnT <= 0 && litCount() < sp.max) {
        cand = [];
        for (k = 0; k < bubbles.length; k++) { if (!bubbles[k].down && bubbles[k].lit <= 0) { cand.push(bubbles[k]); } }
        if (cand.length) { b = cand[rnd(cand.length)]; b.lit = 1; b.life = sp.life; }
        st.spawnT = sp.gap * (0.7 + Math.random() * 0.6);
      }
    }
    draw();
    if (mode === 1) { return st.flip > 0 || anyAnim(); }
    return !st.over || st.t < 0.7 || anyAnim();
  }
  function anyAnim() { for (var k = 0; k < bubbles.length; k++) { if (bubbles[k].pop > 0 || bubbles[k].bad > 0) { return true; } } return false; }

  /* ---------- Zeichnen ---------- */
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(f < 0 ? r * (1 + f) : r + (255 - r) * f); g = Math.round(f < 0 ? g * (1 + f) : g + (255 - g) * f); b = Math.round(f < 0 ? b * (1 + f) : b + (255 - b) * f);
    return "rgb(" + r + "," + g + "," + b + ")";
  }
  function draw() {
    if (!st) { return; }
    var W = G.W, H = G.H, C = E.c(), k, b, col, sx = 1, base;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = C.sf2; E.rr(ctx, 0, 0, W, H, W * 0.03); ctx.fill();
    if (st.flip > 0) { sx = Math.abs(Math.cos((1 - st.flip) * Math.PI)); }
    ctx.save(); ctx.translate(W / 2, 0); ctx.scale(Math.max(0.03, sx), 1); ctx.translate(-W / 2, 0);
    for (k = 0; k < gaps.length; k++) {                                   // Lücken zwischen den Blasen
      b = gaps[k]; ctx.fillStyle = shade(RAINBOW[(b[0].row + st.hue) % RAINBOW.length], -0.18);
      ctx.beginPath(); ctx.moveTo(b[0].x, b[0].y); ctx.lineTo(b[1].x, b[1].y); ctx.lineTo(b[2].x, b[2].y); ctx.closePath(); ctx.fill();
    }
    for (k = 0; k < bubbles.length; k++) {                                // Silikonplatte als zusammenhängende Form
      b = bubbles[k]; col = RAINBOW[(b.row + st.hue) % RAINBOW.length];
      ctx.fillStyle = shade(col, -0.18); ctx.beginPath(); ctx.arc(b.x, b.y + R * 0.08, R * 1.32, 0, TAU); ctx.fill();
    }
    for (k = 0; k < bubbles.length; k++) {
      b = bubbles[k]; col = RAINBOW[(b.row + st.hue) % RAINBOW.length];
      ctx.fillStyle = shade(col, -0.05); ctx.beginPath(); ctx.arc(b.x, b.y, R * 1.3, 0, TAU); ctx.fill();
    }
    for (k = 0; k < bubbles.length; k++) {
      b = bubbles[k]; col = RAINBOW[(b.row + st.hue) % RAINBOW.length];
      var r = R * (1 + (b.lit > 0 ? 0.08 : 0) - b.pop * 0.1);
      var bx = b.x + (b.bad > 0 ? Math.sin(b.bad * 40) * R * 0.12 : 0);
      if (b.lit > 0) {                                                  // Leuchtring mit Restzeit
        ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = R * 0.22;
        ctx.beginPath(); ctx.arc(bx, b.y, R * 1.12, -Math.PI / 2, -Math.PI / 2 + TAU * b.lit); ctx.stroke();
      }
      if (b.down) {                                                     // gedrückt: Mulde
        ctx.fillStyle = shade(col, -0.32); ctx.beginPath(); ctx.arc(bx, b.y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = shade(col, -0.12); ctx.beginPath(); ctx.arc(bx, b.y + r * 0.18, r * 0.8, 0, TAU); ctx.fill();
      } else {                                                          // oben: Kuppel
        base = b.lit > 0 ? shade(col, 0.35) : b.bad > 0 ? "#5a5a5a" : col;
        ctx.fillStyle = shade(col, -0.25); ctx.beginPath(); ctx.arc(bx, b.y + r * 0.12, r, 0, TAU); ctx.fill();
        ctx.fillStyle = base; ctx.beginPath(); ctx.arc(bx, b.y, r * 0.96, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.beginPath(); ctx.arc(bx - r * 0.32, b.y - r * 0.34, r * 0.3, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
    if (mode === 0) {
      ctx.fillStyle = C.mu; ctx.font = "600 " + Math.round(W * 0.042) + "px " + E.FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("Runde " + st.round, W / 2, H * 0.05);
    }
    if (mode === 0 && !st.started && !st.over) { E.banner(ctx, W, H, "Pop-It-Jagd", "Tippe zum Start"); }
    if (st.over && st.t > 0.3) { E.banner(ctx, W, H, E.pts(st.score), "Tippe für ein neues Spiel"); }
  }

  /* ---------- Bedienung ---------- */
  var swipe = E.swipe(function () { return R * 0.5; }, function (p) {    // Wischen: nur im Modus „Frei“
    var b = mode === 1 ? nearest(p, 1) : null;
    if (b) { press(b); }
  });
  function nearest(p, lim) {                                              // nächste Blase höchstens √lim Radien entfernt
    var k, dx, dy, best = null, bd = R * R * lim;
    for (k = 0; k < bubbles.length; k++) {
      dx = bubbles[k].x - p.x; dy = bubbles[k].y - p.y;
      if (dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = bubbles[k]; }
    }
    return best;
  }
  E.pointer(G.cv, {
    down: function (p, e) {
      swipe.start(p, e);
      if (mode === 0 && !st.started && !st.over) { st.started = true; msg(""); st.spawnT = 0.4; run(); return; }
      var best = nearest(p, 1.7);
      if (best || st.over) { press(best); }
    },
    move: function (p, down, e) { swipe.move(p, e); },
    up: function (p, e) { swipe.end(e); }
  });
  $("#piMode").onclick = function (e) {
    var b = e.target || e.srcElement;
    while (b && b.tagName !== "BUTTON") { b = b.parentNode; }
    if (b && b.getAttribute("data-href")) { w.location.href = b.getAttribute("data-href"); return; }   // „Zu zweit“ → eigene Seite
    if (!b || !b.getAttribute("data-m")) { return; }
    mode = +b.getAttribute("data-m"); store.set("pi.mode", mode); newGame();
  };
  $("#piNew").onclick = function () { newGame(); };
  newGame();

  w.__pi = { s: function () { return st; }, b: function () { return bubbles; }, press: press, mode: function () { return mode; } };
})(window, document);
