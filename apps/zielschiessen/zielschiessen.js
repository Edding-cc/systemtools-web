/* edding – Zielschießen. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Bogenschießen zu zweit (Blick von oben, das Handy liegt zwischen euch). In der Mitte dreht sich eine Form aus kleinen
   Zielscheiben. Jeder hat drei Pfeile: In der eigenen Hälfte den Finger aufsetzen, nach hinten ziehen (der Bogen spannt
   sich und zielt in die Gegenrichtung) und loslassen. Pfeile fliegen durch die Scheiben hindurch und treffen alle auf
   ihrem Weg; jede getroffene Scheibe ist ein Punkt. Sind alle Scheiben weg
   oder alle Pfeile verschossen, kommt eine neue Form, und die Köcher werden wieder gefüllt. */
(function (w, d) {
  "use strict";
  var ARROWS = 3, SHAPES = ["kreis", "raute", "dreieck", "kreuz", "stern", "linie", "doppel"];
  var AI = { easy: { aim: 0.11, wait: [1600, 2600], lead: 0.6 }, mid: { aim: 0.05, wait: [1100, 1900], lead: 0.9 }, hard: { aim: 0.02, wait: [700, 1300], lead: 1 } };
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, loopId = 0, lastT = 0, playing = false, tNow = 0;
  var tg = [], rot = 0, spinV = 0.8, arrows = [], quiver = [3, 3], bow = [], ptr = {}, fx = [], cpu = null, shapeOver = false;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  function S() { return Math.min(W, H * 0.6); }
  function bowPos(s) { return s === 0 ? [W / 2, H - H * 0.16] : [W / 2, H * 0.16]; }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    w.addEventListener("resize", function () { if (Duell.canvas() === cv) { size(); } }, false);
    function xy(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function down(id, e) {
      var p = xy(e), s = p[1] > H / 2 ? 0 : 1;
      if (s === 1 && Duell.cpu()) { return; }
      if (!playing || quiver[s] <= 0 || bow[s].draw) { return; }
      ptr[id] = s; bow[s].draw = { x0: p[0], y0: p[1], x: p[0], y: p[1] };
    }
    function move(id, e) { var s = ptr[id]; if (s === undefined || !bow[s].draw) { return; } var p = xy(e); bow[s].draw.x = p[0]; bow[s].draw.y = p[1]; aimFrom(s); }
    function up(id) { var s = ptr[id]; if (s === undefined) { return; } delete ptr[id]; release(s); }
    if (w.PointerEvent) {
      cv.addEventListener("pointerdown", function (e) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} down(e.pointerId, e); }, false);
      cv.addEventListener("pointermove", function (e) { move(e.pointerId, e); }, false);
      cv.addEventListener("pointerup", function (e) { up(e.pointerId); }, false);
      cv.addEventListener("pointercancel", function (e) { var s = ptr[e.pointerId]; delete ptr[e.pointerId]; if (s !== undefined) { bow[s].draw = null; } }, false);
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
  /* Zielen: Zug nach hinten = Pfeil zeigt in die Gegenrichtung, nur nach vorn (zur Mitte) */
  function aimFrom(s) {
    var g = bow[s].draw, dx = g.x0 - g.x, dy = g.y0 - g.y, l = Math.sqrt(dx * dx + dy * dy), fwd = s === 0 ? -1 : 1;
    if (l < 4) { return; }
    var a = Math.atan2(dy, dx), base = s === 0 ? -Math.PI / 2 : Math.PI / 2, rel = norm(a - base);
    rel = Math.max(-1.25, Math.min(1.25, rel));
    if (dy * fwd < 0 && l > 4) { rel = rel > 0 ? 1.25 : -1.25; }
    bow[s].a = base + rel; bow[s].pull = Math.min(1, l / (H * 0.14));
  }
  function release(s) {
    var b = bow[s]; if (!b.draw) { return; }
    b.draw = null;
    if (!playing || quiver[s] <= 0 || b.pull < 0.18) { b.pull = 0; return; }
    shoot(s, b.a, b.pull);
    b.pull = 0;
  }
  function shoot(s, a, pull) {
    var p = bowPos(s), v = H * (0.8 + pull * 1.5);
    quiver[s]--;
    arrows.push({ s: s, x: p[0], y: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: a });
  }
  function norm(a) { while (a > Math.PI) { a -= 2 * Math.PI; } while (a < -Math.PI) { a += 2 * Math.PI; } return a; }

  /* ---------- Formen aus Zielscheiben (Koordinaten relativ zur Mitte, Einheit S) ---------- */
  function newShape() {
    var k = SHAPES[rnd(SHAPES.length)], i, R = 0.3, big = 0.06, small = 0.037, a, n;
    tg = [];
    function add(x, y, r) { tg.push({ x: x, y: y, r: r, on: true }); }
    if (k === "kreis") { n = 10; for (i = 0; i < n; i++) { a = i * Math.PI * 2 / n; add(Math.cos(a) * R, Math.sin(a) * R, big); } add(0, 0, small); }
    else if (k === "raute") { for (i = 0; i < 12; i++) { var side = Math.floor(i / 3), f = (i % 3) / 3, P = [[0, -R], [R, 0], [0, R], [-R, 0]], A = P[side], B = P[(side + 1) % 4]; add(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, big); } add(0.08, 0.05, small); add(-0.06, -0.08, small); }
    else if (k === "dreieck") { var T = [[0, -R], [R * 0.87, R * 0.5], [-R * 0.87, R * 0.5]]; for (i = 0; i < 12; i++) { var sd = Math.floor(i / 4), g = (i % 4) / 4, C = T[sd], D = T[(sd + 1) % 3]; add(C[0] + (D[0] - C[0]) * g, C[1] + (D[1] - C[1]) * g, i % 4 ? small : big); } }
    else if (k === "kreuz") { for (i = -3; i <= 3; i++) { if (i) { add(i * R / 3, 0, big); add(0, i * R / 3, small); } } add(0, 0, big); }
    else if (k === "stern") { for (i = 0; i < 10; i++) { a = i * Math.PI / 5 - Math.PI / 2; var rr = i % 2 ? R * 0.45 : R; add(Math.cos(a) * rr, Math.sin(a) * rr, i % 2 ? small : big); } }
    else if (k === "linie") { for (i = 0; i < 8; i++) { add(-R + i * R * 2 / 7, 0, i % 2 ? small : big); } }
    else { for (i = 0; i < 7; i++) { a = i * Math.PI * 2 / 7; add(Math.cos(a) * R, Math.sin(a) * R, big); add(Math.cos(a + 0.45) * R * 0.5, Math.sin(a + 0.45) * R * 0.5, small); } }
    rot = Math.random() * Math.PI * 2; spinV = (0.45 + Math.random() * 0.6) * (Math.random() < 0.5 ? 1 : -1);
    quiver = [ARROWS, ARROWS]; arrows = []; shapeOver = false;
  }
  function tpos(t, r0) { var c = Math.cos(r0), s = Math.sin(r0), sc = S(); return [W / 2 + (t.x * c - t.y * s) * sc, H / 2 + (t.x * s + t.y * c) * sc]; }

  /* ---------- Gerät ---------- */
  function cpuStep() {
    var a = AI[cfg.level], b = bow[1];
    if (quiver[1] <= 0) { return; }
    if (!cpu) { cpu = { at: tNow + (a.wait[0] + rnd(a.wait[1] - a.wait[0])) / 1000, aim: null }; return; }
    if (tNow < cpu.at) {
      // sichtbar zielen und spannen
      if (cpu.at - tNow < 0.7) {
        if (!cpu.aim) { cpu.aim = pick(a); }
        if (cpu.aim) { b.a += norm(cpu.aim.a - b.a) * 0.2; b.pull = Math.min(cpu.aim.p, b.pull + 0.05); }
      }
      return;
    }
    if (cpu.aim && !shapeOver) { shoot(1, cpu.aim.a + (Math.random() - 0.5) * 2 * a.aim, cpu.aim.p); }
    b.pull = 0; cpu = null;
  }
  /* Ziel wählen: nächste Scheibe, mit Vorhalt für die Drehung während des Flugs */
  function pick(a) {
    var p = bowPos(1), best = null, bd = 1e9, i, pw = 0.75, v = H * (0.8 + pw * 1.5);
    for (i = 0; i < tg.length; i++) {
      if (!tg[i].on) { continue; }
      var q = tpos(tg[i], rot), dist = Math.sqrt((q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1])), tt = dist / v;
      var f = tpos(tg[i], rot + spinV * tt * a.lead), ang = Math.atan2(f[1] - p[1], f[0] - p[0]);
      if (Math.abs(norm(ang - Math.PI / 2)) > 1.2) { continue; }
      var score = dist + (tg[i].r < 0.05 ? 40 : 0);
      if (score < bd) { bd = score; best = { a: ang, p: pw }; }
    }
    return best;
  }

  /* ---------- Ablauf ---------- */
  function step(dt) {
    var i, k;
    tNow += dt; rot += spinV * dt;
    if (Duell.cpu()) { cpuStep(); }
    for (i = arrows.length - 1; i >= 0; i--) {
      var ar = arrows[i];
      ar.x += ar.vx * dt; ar.y += ar.vy * dt;
      var tipx = ar.x + Math.cos(ar.a) * H * 0.03, tipy = ar.y + Math.sin(ar.a) * H * 0.03;
      for (k = 0; k < tg.length; k++) {
        if (!tg[k].on) { continue; }
        var q = tpos(tg[k], rot), rr = tg[k].r * S();
        if ((tipx - q[0]) * (tipx - q[0]) + (tipy - q[1]) * (tipy - q[1]) < rr * rr) {
          tg[k].on = false; fx.push({ x: q[0], y: q[1], r: rr, t: tNow, s: ar.s });   // Pfeil fliegt weiter
          Duell.add(ar.s, 1);
        }
      }
      if (ar.x < -40 || ar.x > W + 40 || ar.y < -40 || ar.y > H + 40) { arrows.splice(i, 1); }
      if (!playing || !Duell.live()) { return; }
    }
    var left = 0; for (k = 0; k < tg.length; k++) { if (tg[k].on) { left++; } }
    if (!shapeOver && (!left || (!quiver[0] && !quiver[1] && !arrows.length && !bow[0].draw))) {
      shapeOver = true; playing = false;
      Duell.none(left ? "Keine Pfeile mehr – neue Form!" : "Alle getroffen – neue Form!");
    }
  }
  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live()) { var n = Math.ceil(dt / 0.006), k; for (k = 0; k < n && playing; k++) { step(dt / n); } }
    else { tNow += dt; rot += spinV * dt * 0.3; }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  /* ---------- Zeichnen ---------- */
  function circ(x, y, r, f) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = f; ctx.fill(); }
  function draw() {
    var C = ["#3f7fb0", "#e0896b"], i, s;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#5c3131"; ctx.fillRect(0, 0, W, H);
    for (i = 0; i < tg.length; i++) {
      if (!tg[i].on) { continue; }
      var q = tpos(tg[i], rot), r = tg[i].r * S();
      circ(q[0], q[1], r, "#111"); circ(q[0], q[1], r * 0.8, "#e0896b"); circ(q[0], q[1], r * 0.58, "#fff"); circ(q[0], q[1], r * 0.36, "#e0896b"); circ(q[0], q[1], r * 0.12, "#fff");
    }
    for (i = fx.length - 1; i >= 0; i--) {                     // zerplatzende Scheiben
      var e = (tNow - fx[i].t) / 0.45; if (e > 1) { fx.splice(i, 1); continue; }
      ctx.fillStyle = "rgba(20,10,10," + (0.8 * (1 - e)) + ")";
      for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4, d0 = fx[i].r * (1 + e * 1.4); ctx.save(); ctx.translate(fx[i].x + Math.cos(a) * d0, fx[i].y + Math.sin(a) * d0); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-fx[i].r * 0.3, -fx[i].r * 0.2); ctx.lineTo(fx[i].r * 0.4, 0); ctx.lineTo(-fx[i].r * 0.3, fx[i].r * 0.2); ctx.fill(); ctx.restore(); }
    }
    for (i = 0; i < arrows.length; i++) { arrow(arrows[i].x, arrows[i].y, arrows[i].a, C[arrows[i].s]); }
    for (s = 0; s < 2; s++) { if (bow[s]) { bowDraw(s, C[s]); quiverDraw(s, C[s]); } }
  }
  function arrow(x, y, a, col) {
    var L = H * 0.07;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.strokeStyle = "#111"; ctx.lineWidth = Math.max(3, L * 0.09); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-L * 0.55, 0); ctx.lineTo(L * 0.4, 0); ctx.stroke();
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.moveTo(L * 0.62, 0); ctx.lineTo(L * 0.36, -L * 0.13); ctx.lineTo(L * 0.36, L * 0.13); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(L * 0.55, 0); ctx.lineTo(L * 0.41, -L * 0.07); ctx.lineTo(L * 0.41, L * 0.07); ctx.fill();
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.moveTo(-L * 0.4, 0); ctx.lineTo(-L * 0.62, -L * 0.13); ctx.lineTo(-L * 0.55, 0); ctx.lineTo(-L * 0.62, L * 0.13); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-L * 0.43, 0); ctx.lineTo(-L * 0.58, -L * 0.08); ctx.lineTo(-L * 0.53, 0); ctx.lineTo(-L * 0.58, L * 0.08); ctx.fill();
    ctx.restore();
  }
  function bowDraw(s, col) {
    var b = bow[s], p = bowPos(s), R = Math.min(W * 0.33, H * 0.16), pull = b.pull;
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(b.a);
    // Bogen: Halbkreis nach vorn gewölbt, Sehne hinten, beim Spannen nach hinten gezogen
    var tipX = -R * (0.12 + pull * 0.12), tipY = R * (0.95 - pull * 0.08), sx = -R * (0.2 + pull * 0.5);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "#111"; ctx.lineWidth = Math.max(3, R * 0.05);
    ctx.beginPath(); ctx.moveTo(tipX, -tipY); ctx.lineTo(sx, 0); ctx.lineTo(tipX, tipY); ctx.stroke();
    // Bogenarme: flach nach vorn gewölbt, an den Enden leicht zurückgebogen
    function limb() { ctx.beginPath(); ctx.moveTo(tipX - R * 0.1, -tipY - R * 0.08); ctx.quadraticCurveTo(tipX, -tipY + R * 0.05, tipX + R * 0.12, -tipY * 0.8); ctx.quadraticCurveTo(R * 0.55, 0, tipX + R * 0.12, tipY * 0.8); ctx.quadraticCurveTo(tipX, tipY - R * 0.05, tipX - R * 0.1, tipY + R * 0.08); ctx.stroke(); }
    ctx.lineWidth = R * 0.2; limb();
    ctx.strokeStyle = col; ctx.lineWidth = R * 0.1; limb();
    // eingelegter Pfeil
    if (quiver[s] > 0) { arrow(sx + H * 0.07 * 0.55, 0, 0, col); }
    ctx.restore();
  }
  function quiverDraw(s, col) {
    var x = s === 0 ? W * 0.1 : W * 0.9, y = s === 0 ? H - H * 0.05 : H * 0.05, k, wq = W * 0.12;
    ctx.save(); ctx.translate(x, y); if (s === 1) { ctx.rotate(Math.PI); }
    for (k = 0; k < quiver[s]; k++) { ctx.save(); ctx.translate(-wq * 0.3 + k * wq * 0.3, -H * 0.03); ctx.rotate(-Math.PI / 2 + (k - 1) * 0.15); arrow(0, 0, 0, col); ctx.restore(); }
    ctx.fillStyle = "#111"; ctx.fillRect(-wq * 0.55, -H * 0.012, wq * 1.1, H * 0.05);
    ctx.fillStyle = col; ctx.fillRect(-wq * 0.45, -H * 0.004, wq * 0.9, H * 0.04);
    ctx.restore();
  }

  Duell.init({
    game: "zielschiessen", title: "Zielschießen", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [10, 15, 20], goalDef: 15,
    start: function (c) { cfg = c; setup(); bow = [{ a: -Math.PI / 2, pull: 0, draw: null }, { a: Math.PI / 2, pull: 0, draw: null }]; ptr = {}; fx = []; cpu = null; newShape(); playing = false; loop(); },
    round: function () { bow[0].draw = bow[1].draw = null; bow[0].pull = bow[1].pull = 0; cpu = null; newShape(); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__zs = { s: function () { var n = 0, i; for (i = 0; i < tg.length; i++) { if (tg[i].on) { n++; } } return { left: n, quiver: quiver.slice(), arrows: arrows.length, playing: playing }; },
    shoot: function (s, a, p) { if (playing && quiver[s] > 0) { shoot(s, a, p); } },
    targets: function () { var r = [], i; for (i = 0; i < tg.length; i++) { if (tg[i].on) { r.push(tpos(tg[i], rot)); } } return r; } };
})(window, document);
