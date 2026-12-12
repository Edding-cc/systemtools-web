/* edding – Slot Cars. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Zwei Autos auf einer Carrera-Bahn. Wer seine Bildschirmhälfte gedrückt hält, gibt Gas; loslassen bremst.
   Ist man in einer Kurve zu schnell, fliegt das Auto aus der Spur und verliert Zeit. Wer zuerst die Runden schafft,
   gewinnt das Rennen. Die Spuren wechseln jedes Rennen, damit es fair bleibt. */
(function (w, d) {
  "use strict";
  var CPU = { easy: 0.86, mid: 0.97, hard: 1.04 };
  /* Bahn in Bildschirm-Anteilen (Hochformat), geschlossene Kurve durch diese Punkte */
  var TRACK = [[0.14, 0.62], [0.16, 0.40], [0.20, 0.16], [0.50, 0.11], [0.80, 0.17], [0.84, 0.33], [0.62, 0.43], [0.42, 0.50], [0.40, 0.60],
    [0.62, 0.66], [0.84, 0.74], [0.80, 0.88], [0.50, 0.91], [0.20, 0.86]];
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, lanes = [], half = 0, cars = [], hold = [false, false], ptr = {}, loopId = 0, lastT = 0, playing = false, race = 0;
  var VTOP = 1, ACC = 1, DEC = 1, ALAT = 1, startS = 0;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  /* ---------- Bahn ---------- */
  function catmull(p, n) {
    var out = [], i, t, k, a, b, c, e, tt, ttt, m = p.length;
    for (i = 0; i < m; i++) {
      a = p[(i - 1 + m) % m]; b = p[i]; c = p[(i + 1) % m]; e = p[(i + 2) % m];
      for (k = 0; k < n; k++) {
        t = k / n; tt = t * t; ttt = tt * t;
        out.push([
          0.5 * (2 * b[0] + (-a[0] + c[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - e[0]) * tt + (-a[0] + 3 * b[0] - 3 * c[0] + e[0]) * ttt),
          0.5 * (2 * b[1] + (-a[1] + c[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - e[1]) * tt + (-a[1] + 3 * b[1] - 3 * c[1] + e[1]) * ttt)
        ]);
      }
    }
    return out;
  }
  /* Spur als Polylinie mit Länge, Richtung und Krümmung je Punkt */
  function lane(pts) {
    var L = { p: pts, s: [0], ang: [], k: [], len: 0 }, i, n = pts.length, a, b, dx, dy;
    for (i = 0; i < n; i++) {
      a = pts[i]; b = pts[(i + 1) % n]; dx = b[0] - a[0]; dy = b[1] - a[1];
      L.ang.push(Math.atan2(dy, dx));
      L.len += Math.sqrt(dx * dx + dy * dy); L.s.push(L.len);
    }
    for (i = 0; i < n; i++) {
      var da = L.ang[(i + 1) % n] - L.ang[(i - 1 + n) % n], ds = L.s[i + 1] - (i ? L.s[i - 1] : L.s[n - 1] - L.len) || 1;
      while (da > Math.PI) { da -= 2 * Math.PI; } while (da < -Math.PI) { da += 2 * Math.PI; }
      L.k.push(Math.abs(da) / Math.max(1, ds)); L.sg = L.sg || []; L.sg.push(da < 0 ? -1 : 1);
    }
    // Krümmung glätten, damit die Kurvengeschwindigkeit nicht springt
    var sm = [], j, sum;
    for (i = 0; i < n; i++) { sum = 0; for (j = -4; j <= 4; j++) { sum += L.k[(i + j + n) % n]; } sm.push(sum / 9); }
    L.k = sm;
    return L;
  }
  function build() {
    var c = catmull(TRACK.map(function (q) { return [q[0] * W, q[1] * H]; }), 40), n = c.length, i, a, b, nx, ny, l, off = Math.min(W, H) * 0.028;
    half = off;
    var p0 = [], p1 = [];
    for (i = 0; i < n; i++) {
      a = c[(i - 1 + n) % n]; b = c[(i + 1) % n]; nx = -(b[1] - a[1]); ny = b[0] - a[0]; l = Math.sqrt(nx * nx + ny * ny) || 1;
      p0.push([c[i][0] + nx / l * off, c[i][1] + ny / l * off]); p1.push([c[i][0] - nx / l * off, c[i][1] - ny / l * off]);
    }
    lanes = [lane(c), lane(p0), lane(p1)];      // 0 = Mitte (nur zum Zeichnen), 1 und 2 = Spuren
    var m = lanes[0].len;
    VTOP = m / 4.2; ACC = VTOP / 1.6; DEC = VTOP / 1.1; ALAT = VTOP * VTOP * 0.0045 * (720 / Math.max(500, H));
    startS = 0;
  }
  /* Position auf Spur L bei Weg s */
  function at(L, s) {
    s = ((s % L.len) + L.len) % L.len;
    var lo = 0, hi = L.p.length - 1, mid;
    while (lo < hi) { mid = (lo + hi + 1) >> 1; if (L.s[mid] <= s) { lo = mid; } else { hi = mid - 1; } }
    var a = L.p[lo], b = L.p[(lo + 1) % L.p.length], f = (s - L.s[lo]) / Math.max(0.0001, L.s[lo + 1] - L.s[lo]);
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, ang: L.ang[lo], k: L.k[lo], i: lo };
  }
  function vmax(k) { return k < 1e-5 ? VTOP * 2 : Math.sqrt(ALAT / k); }

  /* ---------- Eingabe ---------- */
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    function seatAt(e) { var r = cv.getBoundingClientRect(); return e.clientY - r.top > H / 2 ? 0 : 1; }
    function sync() { hold = [false, false]; for (var k in ptr) { if (ptr.hasOwnProperty(k)) { hold[ptr[k]] = true; } } }
    function down(id, e) { var s = seatAt(e); if (s === 1 && Duell.cpu()) { return; } ptr[id] = s; sync(); }
    function up(id) { delete ptr[id]; sync(); }
    if (w.PointerEvent) {
      cv.addEventListener("pointerdown", function (e) { e.preventDefault(); down(e.pointerId, e); }, false);
      cv.addEventListener("pointerup", function (e) { up(e.pointerId); }, false);
      cv.addEventListener("pointercancel", function (e) { up(e.pointerId); }, false);
      cv.addEventListener("pointerleave", function (e) { up(e.pointerId); }, false);
    } else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
      cv.addEventListener("touchend", function (e) { for (var i = 0; i < e.changedTouches.length; i++) { up(e.changedTouches[i].identifier); } }, false);
      cv.addEventListener("mousedown", function (e) { down("m", e); }, false);
      w.addEventListener("mouseup", function () { up("m"); }, false);
    }
  }
  d.addEventListener("keydown", function (e) { if (Duell.canvas() && e.keyCode === 32) { ptr.k = 0; hold[0] = true; if (e.preventDefault) { e.preventDefault(); } } }, false);
  d.addEventListener("keyup", function (e) { if (e.keyCode === 32) { delete ptr.k; hold[0] = false; for (var k in ptr) { if (ptr.hasOwnProperty(k) && ptr[k] === 0) { hold[0] = true; } } } }, false);
  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var keep = cars.length ? cars.map(function (c) { return c.dist / (lanes[c.lane] ? lanes[c.lane].len : 1); }) : null;
    build();
    if (keep) { for (var i = 0; i < cars.length; i++) { cars[i].dist = keep[i] * lanes[cars[i].lane].len; } }
  }

  /* ---------- Rennen ---------- */
  function reset() {
    // Spuren wechseln jedes Rennen
    var a = race % 2 === 0 ? 1 : 2;
    cars = [
      { lane: a, dist: 0, v: 0, lap: 0, crash: 0, cx: 0, cy: 0, ca: 0, cvx: 0, cvy: 0, rot: 0, done: false },
      { lane: 3 - a, dist: 0, v: 0, lap: 0, crash: 0, cx: 0, cy: 0, ca: 0, cvx: 0, cvy: 0, rot: 0, done: false }
    ];
    ptr = {}; hold = [false, false];
  }
  function cpuHold() {
    var c = cars[1], L = lanes[c.lane], f = CPU[cfg.level], look, minV = VTOP * 2, s;
    if (c.crash) { return false; }
    // vorausschauen: die engste Stelle der nächsten Strecke bestimmt das Wunschtempo
    var brakeDist = c.v * c.v / (2 * DEC) + VTOP * 0.12;
    for (look = 0; look <= brakeDist; look += 6) {
      s = at(L, c.dist + look);
      var need = vmax(s.k) * f, reach = Math.sqrt(need * need + 2 * DEC * look);
      if (reach < minV) { minV = reach; }
    }
    if (cfg.level === "easy" && Math.random() < 0.02) { return true; }     // manchmal unvorsichtig
    return c.v < Math.min(minV, VTOP) - 2;
  }
  function step(dt) {
    var k, c, L, p, lim;
    for (k = 0; k < 2; k++) {
      c = cars[k]; L = lanes[c.lane];
      if (c.done) { continue; }
      if (c.crash > 0) {
        c.crash -= dt;
        if (c.crash > 0.55) { c.cx += c.cvx * dt; c.cy += c.cvy * dt; c.cvx *= 0.93; c.cvy *= 0.93; c.rot += 9 * dt; }
        if (c.crash <= 0) { c.crash = 0; c.v = 0; }
        continue;
      }
      var gas = k === 1 && Duell.cpu() ? cpuHold() : hold[k];
      c.v += (gas ? ACC : -DEC) * dt;
      c.v = Math.max(0, Math.min(VTOP, c.v));
      p = at(L, c.dist);
      lim = vmax(p.k);
      if (c.v > lim * 1.12) {                                                       // etwas Spielraum in den Kurven
        // aus der Kurve geflogen: in Fahrtrichtung weiterrutschen, dann zurück auf die Spur
        c.crash = 1.3; c.cx = p.x; c.cy = p.y; c.ca = p.ang;
        c.cvx = Math.cos(p.ang) * c.v * 0.8; c.cvy = Math.sin(p.ang) * c.v * 0.8; c.rot = 0;
        Duell.say(k, "Abgeflogen!");
        later(k);
        continue;
      }
      var before = Math.floor(c.dist / L.len);
      c.dist += c.v * dt;
      if (Math.floor(c.dist / L.len) > before) {
        c.lap++;
        if (c.lap >= +cfg.opt.r) { c.done = true; finish(k); return; }
      }
    }
  }
  function later(k) { setTimeout(function () { if (Duell.live()) { Duell.say(k, ""); } }, 1200); }
  function finish(k) {
    playing = false; race++;
    Duell.point(k, "Erster im Ziel!", "Knapp dahinter");
  }

  /* ---------- Zeichnen ---------- */
  function poly(L, close) {
    ctx.beginPath();
    for (var i = 0; i < L.p.length; i++) { if (i) { ctx.lineTo(L.p[i][0], L.p[i][1]); } else { ctx.moveTo(L.p[i][0], L.p[i][1]); } }
    if (close) { ctx.closePath(); }
  }
  function draw() {
    var C = Duell.colors, i, L0 = lanes[0];
    ctx.fillStyle = "#131a26"; ctx.fillRect(0, 0, W, H);
    // dezente Flecken im Hintergrund
    ctx.fillStyle = "#172030";
    ctx.beginPath(); ctx.arc(W * 0.9, H * 0.05, W * 0.3, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(W * 0.05, H * 0.55, W * 0.25, 0, 7); ctx.fill();
    // Randsteine in den Kurven (außen)
    ctx.lineJoin = "round"; ctx.lineCap = "butt";
    var kmin = 1 / (Math.min(W, H) * 0.45), off = half * 2.45;
    for (i = 0; i < L0.p.length; i += 1) {
      if (L0.k[i] < kmin) { continue; }
      var a = L0.p[i], b = L0.p[(i + 1) % L0.p.length], nx = -Math.sin(L0.ang[i]) * -L0.sg[i] * off, ny = Math.cos(L0.ang[i]) * -L0.sg[i] * off;
      ctx.strokeStyle = Math.floor(i / 2) % 2 ? "#e8323c" : "#f4f4f4"; ctx.lineWidth = half * 0.9;
      ctx.beginPath(); ctx.moveTo(a[0] + nx, a[1] + ny); ctx.lineTo(b[0] + nx, b[1] + ny); ctx.stroke();
    }
    ctx.lineCap = "round";
    // Fahrbahn
    poly(L0, true); ctx.strokeStyle = "#3c4452"; ctx.lineWidth = half * 4.2; ctx.stroke();
    // Spurrillen
    for (i = 1; i <= 2; i++) { poly(lanes[i], true); ctx.strokeStyle = "#6d7a7f"; ctx.lineWidth = 2; ctx.stroke(); }
    // Start/Ziel
    var st = at(L0, startS), nx = -Math.sin(st.ang), ny = Math.cos(st.ang), q, sq = half * 0.5;
    ctx.save(); ctx.translate(st.x, st.y); ctx.rotate(st.ang);
    for (q = -4; q < 4; q++) { for (var r = 0; r < 2; r++) { ctx.fillStyle = (q + r) % 2 ? "#111" : "#fff"; ctx.fillRect(r * sq - sq, q * sq, sq, sq); } }
    ctx.restore();
    // Autos
    for (i = 0; i < 2; i++) { if (cars[i]) { car(i, C[i]); } }
    // Rundenanzeige je Seite
    if (cars.length) {
      label("Runde " + Math.min(+cfg.opt.r, cars[0].lap + 1) + " / " + cfg.opt.r + (hold[0] ? "  ·  Gas" : "  ·  halten = Gas"), H - 18, false, C[0]);
      if (!Duell.cpu()) { label("Runde " + Math.min(+cfg.opt.r, cars[1].lap + 1) + " / " + cfg.opt.r + (hold[1] ? "  ·  Gas" : "  ·  halten = Gas"), 18, true, C[1]); }
      else { label("Gerät: Runde " + Math.min(+cfg.opt.r, cars[1].lap + 1) + " / " + cfg.opt.r, 18, false, C[1]); }
    }
  }
  function car(k, col) {
    var c = cars[k], p, x, y, a, l = half * 2.3, b = half * 1.25;
    if (c.crash > 0.55) { x = c.cx; y = c.cy; a = c.ca + c.rot; }
    else { p = at(lanes[c.lane], c.dist); x = p.x; y = p.y; a = p.ang; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    if (c.crash > 0 && c.crash <= 0.55) { ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(c.crash * 20)); }
    ctx.fillStyle = "rgba(0,0,0,.35)"; rr(-l / 2 + 2, -b / 2 + 3, l, b, b * 0.35); ctx.fill();
    ctx.fillStyle = "#111"; rr(-l / 2, -b / 2, l, b, b * 0.35); ctx.fill();
    ctx.fillStyle = col; rr(-l / 2 + 2, -b / 2 + 2, l - 4, b - 4, b * 0.3); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillRect(-l / 2 + 3, -b * 0.09, l - 6, b * 0.18);
    ctx.fillStyle = "rgba(255,255,255,.75)"; rr(l * 0.02, -b / 2 + 4, l * 0.22, b - 8, 3); ctx.fill();
    ctx.restore();
  }
  function rr(x, y, w2, h2, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w2 - r, y); ctx.quadraticCurveTo(x + w2, y, x + w2, y + r); ctx.lineTo(x + w2, y + h2 - r);
    ctx.quadraticCurveTo(x + w2, y + h2, x + w2 - r, y + h2); ctx.lineTo(x + r, y + h2); ctx.quadraticCurveTo(x, y + h2, x, y + h2 - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function label(t, y, flip, col) {
    ctx.save(); ctx.translate(W / 2, y); if (flip) { ctx.rotate(Math.PI); }
    ctx.font = "700 14px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = col; ctx.fillText(t, 0, 0); ctx.restore();
  }

  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live()) { var n = Math.ceil(dt / 0.008), k; for (k = 0; k < n && playing; k++) { step(dt / n); } }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  Duell.init({
    game: "slotcars", title: "Slot Cars", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "r", label: "Runden pro Rennen", values: [["2", "2"], ["3", "3"], ["5", "5"]], def: "3" }],
    goal: [1, 2, 3], goalDef: 2,
    start: function (c) { cfg = c; race = 0; cars = []; setup(); reset(); playing = false; loop(); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__slot = { s: function () { return cars.map(function (c) { return [c.lap, Math.round(c.dist), Math.round(c.v), c.crash > 0]; }); }, vtop: function () { return VTOP; } };
})(window, document);
