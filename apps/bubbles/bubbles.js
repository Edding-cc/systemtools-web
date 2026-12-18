/* edding – Bubble Shooter. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/bubbles/bubbles.js). Braucht design.js, common.js
   ($, store, rnd, fitWidth) und rangliste.js (LBC).

   Zielen durch Ziehen oder Tippen, loslassen schießt. Drei gleiche Farben platzen, was danach nicht mehr an
   der Decke hängt, fällt herunter (doppelte Punkte). Nach 8 Schüssen rückt eine neue Reihe nach; alle 5000 Punkte ein Schuss weniger,
   aber nie weniger als 4.
   Erreicht eine Kugel die Linie unten, ist das Spiel vorbei. */
(function (w, d) {
  "use strict";
  var COLS = 9, ROWS = 14, SQ3 = Math.sqrt(3), COLORS = ["#ef476f", "#ffd166", "#06d6a0", "#118ab2", "#9b5de5", "#f78c3b"];
  var cv = $("#bbCv"), ctx = cv.getContext("2d"), box = $("#bbBoard");
  var R, W, H, grid, shift, shot, cur, nxt, aim, score, best = store.get("bb.best", 0), left, over, fx, raf = 0, last = 0, nColors, combo;
  var rafFn = w.requestAnimationFrame || w.msRequestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  var SHOTS = 8, SHOTS_MIN = 4, STEP = 5000;                  // Schüsse bis zur neuen Reihe: 8, alle 5000 Punkte einer weniger, mindestens 4
  function maxShots() { return Math.max(SHOTS_MIN, SHOTS - Math.floor(score / STEP)); }

  /* ---------- Raster (versetzte Reihen) ---------- */
  function shifted(r) { return (r + shift) % 2 === 1; }
  function cols(r) { return shifted(r) ? COLS - 1 : COLS; }
  function cx(r, c) { return R + c * 2 * R + (shifted(r) ? R : 0); }
  function cy(r) { return R + r * R * SQ3; }
  function nbs(r, c) {
    var s = shifted(r), out = [[r, c - 1], [r, c + 1]], dc = s ? [0, 1] : [-1, 0], i;
    for (i = 0; i < 2; i++) { out.push([r - 1, c + dc[i]]); out.push([r + 1, c + dc[i]]); }
    return out.filter(function (p) { return p[0] >= 0 && p[0] < ROWS && p[1] >= 0 && p[1] < cols(p[0]); });
  }
  function get(r, c) { return grid[r] ? grid[r][c] : null; }
  function newRow() { var row = [], c; for (c = 0; c < COLS; c++) { row.push(rnd(nColors)); } return row; }
  /* oben eine neue Reihe einschieben */
  function pushRow() {
    shift = 1 - shift;
    grid.unshift(newRow()); grid.pop();
    var r, c;
    for (r = 0; r < ROWS; r++) { if (!grid[r]) { grid[r] = []; } for (c = cols(r); c < COLS; c++) { grid[r][c] = null; } }
    checkOver();
  }
  function present() {
    var seen = {}, out = [], r, c;
    for (r = 0; r < ROWS; r++) { for (c = 0; c < cols(r); c++) { if (grid[r][c] != null && !seen[grid[r][c]]) { seen[grid[r][c]] = 1; out.push(grid[r][c]); } } }
    return out;
  }
  function pick() { var p = present(); return p.length ? p[rnd(p.length)] : rnd(nColors); }

  /* ---------- Spielablauf ---------- */
  function newGame() {
    var r, c;
    grid = []; shift = 0; score = 0; left = SHOTS; over = false; shot = null; fx = []; combo = 0;
    nColors = 5;
    for (r = 0; r < ROWS; r++) { grid.push([]); for (c = 0; c < COLS; c++) { grid[r].push(r < 5 && c < cols(r) ? rnd(nColors) : null); } }
    cur = pick(); nxt = pick(); aim = -Math.PI / 2;
    $("#bbMsg").textContent = "Zielen und loslassen";
    stats(); loop();
  }
  function stats() { $("#bbScore").textContent = score; $("#bbBest").textContent = best; left = Math.min(left, maxShots()); $("#bbLeft").textContent = left; }
  function fire() {
    if (over || shot) { return; }
    var sp = R * 0.55;
    shot = { x: W / 2, y: H - 2 * R, vx: Math.cos(aim) * sp, vy: Math.sin(aim) * sp, c: cur };
    cur = nxt; nxt = pick(); SND.play("zisch");
  }
  function stepShot() {
    var k, r, c, dx, dy, hit = false, n = 4;
    for (k = 0; k < n && shot; k++) {
      shot.x += shot.vx / n * 2; shot.y += shot.vy / n * 2;
      if (shot.x < R) { shot.x = R; shot.vx = -shot.vx; }
      if (shot.x > W - R) { shot.x = W - R; shot.vx = -shot.vx; }
      if (shot.y <= R) { hit = true; }
      for (r = 0; r < ROWS && !hit; r++) {
        for (c = 0; c < cols(r); c++) {
          if (grid[r][c] == null) { continue; }
          dx = cx(r, c) - shot.x; dy = cy(r) - shot.y;
          if (dx * dx + dy * dy < 3.1 * R * R) { hit = true; break; }
        }
      }
      if (hit) { land(); }
    }
  }
  /* Kugel auf das nächste freie Feld setzen */
  function land() {
    var best_ = null, bd = 1e9, r, c, dx, dy, dd, ok, nb, i;
    for (r = 0; r < ROWS; r++) {
      for (c = 0; c < cols(r); c++) {
        if (grid[r][c] != null) { continue; }
        dx = cx(r, c) - shot.x; dy = cy(r) - shot.y; dd = dx * dx + dy * dy;
        if (dd > bd) { continue; }
        ok = r === 0; nb = nbs(r, c);
        for (i = 0; i < nb.length && !ok; i++) { if (get(nb[i][0], nb[i][1]) != null) { ok = true; } }
        if (ok) { bd = dd; best_ = [r, c]; }
      }
    }
    var color = shot.c; shot = null;
    if (!best_) { return; }
    grid[best_[0]][best_[1]] = color;
    resolve(best_[0], best_[1]);
  }
  function resolve(r0, c0) {
    var color = grid[r0][c0], group = flood(r0, c0, function (r, c) { return grid[r][c] === color; }), i, k, conn, r, c, dropped = 0;
    if (group.length >= 3) {
      for (i = 0; i < group.length; i++) { pop(group[i][0], group[i][1], false); if (i < 8) { SND.play("pop", { delay: i * .05 }); } }
      // alles, was nicht mehr an der Decke hängt, fällt
      conn = {};
      for (c = 0; c < cols(0); c++) {
        if (grid[0][c] != null && !conn["0," + c]) {
          var part = flood(0, c, function (rr, cc) { return grid[rr][cc] != null; });
          for (k = 0; k < part.length; k++) { conn[part[k][0] + "," + part[k][1]] = 1; }
        }
      }
      for (r = 0; r < ROWS; r++) { for (c = 0; c < cols(r); c++) { if (grid[r][c] != null && !conn[r + "," + c]) { pop(r, c, true); dropped++; } } }
      combo++;
      score += group.length * 10 * combo + dropped * 20 * combo;
      if (combo > 1) { $("#bbMsg").textContent = combo + "er-Serie!"; } else if (dropped) { $("#bbMsg").textContent = dropped + " abgeworfen"; } else { $("#bbMsg").textContent = ""; }
      if (!present().length) {                                 // Feld leer: Bonus und neue Reihen
        score += 500; $("#bbMsg").textContent = "Feld geräumt! +500"; SND.play("bonus", { delay: .3 });
        if (nColors < COLORS.length) { nColors++; }
        pushRow(); pushRow(); pushRow();
        cur = pick(); nxt = pick();
        left = maxShots();                                     // Zähler beginnt mit den neuen Reihen von vorn
      } else {
        shotDone();
      }
    } else {
      combo = 0;                                               // daneben: Serie vorbei
      shotDone();
    }
    if (present().indexOf(cur) < 0) { cur = pick(); }
    if (present().indexOf(nxt) < 0) { nxt = pick(); }
    checkOver(); stats();
  }
  /* jeder Schuss zählt; sinkt der Höchstwert, wird der Zähler sofort gekürzt */
  function shotDone() { left = Math.min(left, maxShots()) - 1; if (left <= 0) { pushRow(); left = maxShots(); SND.play("wand", { delay: .15 }); } }
  function flood(r0, c0, same) {
    var seen = {}, out = [], st = [[r0, c0]], p, nb, i;
    seen[r0 + "," + c0] = 1;
    while (st.length) {
      p = st.pop(); out.push(p); nb = nbs(p[0], p[1]);
      for (i = 0; i < nb.length; i++) {
        var key = nb[i][0] + "," + nb[i][1];
        if (!seen[key] && get(nb[i][0], nb[i][1]) != null && same(nb[i][0], nb[i][1])) { seen[key] = 1; st.push(nb[i]); }
      }
    }
    return out;
  }
  function pop(r, c, fall) {
    fx.push({ x: cx(r, c), y: cy(r), c: grid[r][c], t: 0, fall: fall, vy: -R * 0.1 * rnd(3), vx: (rnd(7) - 3) * R * 0.03 });
    grid[r][c] = null;
  }
  function checkOver() {
    var r = ROWS - 1, c;
    for (c = 0; c < cols(r); c++) { if (grid[r][c] != null) { gameOver(); return; } }
  }
  function gameOver() {
    if (over) { return; }
    over = true;
    $("#bbMsg").textContent = "Spiel vorbei – " + score + " Punkte";
    SND.play(score > best && score > 0 ? "sieg" : "aus", { delay: .3 });   // neuer Bestwert: Sieg-Ton
    if (score > best) { best = score; store.set("bb.best", best); }
    stats();
    if (score > 0 && w.LBC) { w.LBC.submit("bubbles", score, null, "Bubble Shooter", ""); }
  }

  /* ---------- Zeichnen ---------- */
  function size() {
    W = fitWidth(440, (2 * R0() + (ROWS - 1) * SQ3 + 4) / (COLS * 2), box);
    R = W / (COLS * 2);
    H = Math.round(R * (2 + (ROWS - 1) * SQ3 + 4));
    var r = w.devicePixelRatio || 1;
    cv.style.width = W + "px"; cv.style.height = H + "px"; box.style.width = W + "px";
    cv.width = Math.round(W * r); cv.height = Math.round(H * r);
    ctx.setTransform(r, 0, 0, r, 0, 0);
  }
  function R0() { return 1; }
  function ball(x, y, col, rad, a) {
    ctx.globalAlpha = a == null ? 1 : a;
    ctx.fillStyle = COLORS[col]; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(x - rad * 0.3, y - rad * 0.32, rad * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function draw() {
    var c = (w.UI && w.UI.c) || { sf2: "#eef0f3", bd: "#ccc", mu: "#888", err: "#c0362c", tx: "#111" }, r, k, line = cy(ROWS - 1) - R;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = c.sf2; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = c.err; ctx.globalAlpha = 0.5; ctx.setLineDash && ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(0, line); ctx.lineTo(W, line); ctx.stroke(); ctx.setLineDash && ctx.setLineDash([]); ctx.globalAlpha = 1;
    for (r = 0; r < ROWS; r++) { for (k = 0; k < cols(r); k++) { if (grid[r][k] != null) { ball(cx(r, k), cy(r), grid[r][k], R * 0.94); } } }
    for (k = 0; k < fx.length; k++) { ball(fx[k].x, fx[k].y, fx[k].c, R * 0.94 * (fx[k].fall ? 1 : 1 + fx[k].t * 0.6), fx[k].fall ? 1 - fx[k].t * 0.5 : 1 - fx[k].t); }
    // Zielhilfe (mit einer Abprallung)
    var sx = W / 2, sy = H - 2 * R;
    if (!over) {
      var x = sx, y = sy, vx = Math.cos(aim), vy = Math.sin(aim), n;
      ctx.fillStyle = c.mu;
      for (n = 1; n < 26; n++) {
        x += vx * R * 0.9; y += vy * R * 0.9;
        if (x < R) { x = 2 * R - x; vx = -vx; } if (x > W - R) { x = 2 * (W - R) - x; vx = -vx; }
        if (y < R) { break; }
        ctx.globalAlpha = 1 - n / 30; ctx.beginPath(); ctx.arc(x, y, R * 0.12, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (shot) { ball(shot.x, shot.y, shot.c, R * 0.94); }
    else if (!over) { ball(sx, sy, cur, R * 0.94); }
    ball(R * 2, H - R * 1.3, nxt, R * 0.7);
    ctx.fillStyle = c.mu; ctx.font = Math.round(R * 0.55) + "px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText("nächste", R * 3, H - R * 1.3);
  }
  function loop() {
    if (raf) { return; }
    raf = 1;
    rafFn(function tick(t) {
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016, k;
      last = t;
      if (shot) { stepShot(); }
      for (k = fx.length - 1; k >= 0; k--) {
        fx[k].t += dt * (fx[k].fall ? 1.2 : 4);
        if (fx[k].fall) { fx[k].vy += R * 1.8 * dt; fx[k].y += fx[k].vy; fx[k].x += fx[k].vx; }
        if (fx[k].t >= 1) { fx.splice(k, 1); }
      }
      draw();
      if (!over || fx.length || shot) { rafFn(tick); } else { raf = 0; last = 0; }
    });
  }

  /* ---------- Bedienung ---------- */
  var down = false;
  function setAim(e) {
    var rc = cv.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top, a = Math.atan2(y - (H - 2 * R), x - W / 2);
    if (a > -0.08) { a = x < W / 2 ? -Math.PI + 0.08 : -0.08; }   // nicht nach unten zielen
    aim = Math.max(-Math.PI + 0.08, Math.min(-0.08, a));
  }
  function swapNext(e) {
    var rc = cv.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
    if (x < R * 5 && y > H - R * 2.6) { var t = cur; cur = nxt; nxt = t; return true; }   // auf „nächste“ tippen = tauschen
    return false;
  }
  function onDown(e) { if (over) { return; } if (swapNext(e)) { return; } down = true; setAim(e); if (e.preventDefault) { e.preventDefault(); } }
  function onMove(e) { if (down) { setAim(e); if (e.preventDefault) { e.preventDefault(); } } }
  function onUp(e) { if (!down) { return; } down = false; setAim(e); fire(); }
  if (w.PointerEvent) {
    cv.addEventListener("pointerdown", function (e) { try { cv.setPointerCapture(e.pointerId); } catch (x) {} onDown(e); }, false);
    cv.addEventListener("pointermove", onMove, false);
    cv.addEventListener("pointerup", onUp, false);
  } else {
    cv.addEventListener("mousedown", onDown, false); w.addEventListener("mousemove", onMove, false); w.addEventListener("mouseup", onUp, false);
    cv.addEventListener("touchstart", function (e) { onDown(e.touches[0]); e.preventDefault(); }, false);
    cv.addEventListener("touchmove", function (e) { onMove(e.touches[0]); e.preventDefault(); }, false);
    cv.addEventListener("touchend", function (e) { onUp(e.changedTouches[0]); }, false);
  }
  d.addEventListener("keydown", function (e) {
    var k = e.keyCode, tg = e.target || e.srcElement;
    if (tg && /^(INPUT|TEXTAREA)$/.test(tg.tagName)) { return; }
    if (k === 37) { aim = Math.max(-Math.PI + 0.08, aim - 0.05); }
    else if (k === 39) { aim = Math.min(-0.08, aim + 0.05); }
    else if (k === 32 || k === 38) { fire(); }
    else { return; }
    if (e.preventDefault) { e.preventDefault(); }
    loop();
  }, false);
  $("#bbNew").onclick = function () { newGame(); };
  w.addEventListener("resize", function () { size(); draw(); }, false);
  size(); newGame();
})(window, document);
