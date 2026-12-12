/* edding – Broken Tiles. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js, duell.js und arena.js.

   Zwei Pinguine auf einer Eisfläche aus 6×10 Schollen, jeder mit eigenem Joystick (Finger in die eigene Hälfte setzen
   und ziehen). Eine Scholle hat vier Zustände: heil, angebrochen, stark beschädigt, weg. Je länger jemand darauf steht,
   desto schneller bricht sie. Man muss also in Bewegung bleiben. Pinguine schubsen sich gegenseitig. Wer ins Wasser
   fällt, verliert die Runde (die andere Seite bekommt den Punkt), dann ist das Eis für die nächste Runde wieder heil. */
(function (w, d) {
  "use strict";
  var COLS = 6, ROWS = 10, BREAK = 0.55;                         // Sekunden Stehen je Zustand
  var AI = { easy: { think: 0.75, speed: 0.74, greed: 0.35 }, mid: { think: 0.28, speed: 0.92, greed: 0.8 }, hard: { think: 0.1, speed: 1, greed: 1 } };
  var cfg, W = 0, H = 0, C = 0, X0 = 0, Y0 = 0, PR = 10, SPD = 100, playing = false, tRound = 0;
  var hp = [], wear = [], pg = [], cpuT = 0, cpuTgt = null, fx = [];
  var A = Arena.make({ joy: true, size: function (w2, h2) { W = w2; H = h2; geo(); } });

  function geo() { C = Math.min(W * 0.92 / COLS, H * 0.86 / ROWS); X0 = (W - C * COLS) / 2; Y0 = (H - C * ROWS) / 2; PR = C * 0.3; SPD = C * 3.1; }
  function idx(r, c) { return r * COLS + c; }
  function cellOf(p) { return [Math.floor((p.y - Y0) / C), Math.floor((p.x - X0) / C)]; }
  function solidAt(p) { var rc = cellOf(p); return rc[0] >= 0 && rc[1] >= 0 && rc[0] < ROWS && rc[1] < COLS && hp[idx(rc[0], rc[1])] > 0; }
  function reset() {
    var i;
    hp = []; wear = []; fx = [];
    for (i = 0; i < ROWS * COLS; i++) { hp.push(3); wear.push(0); }
    pg = [{ x: X0 + C * 2.5, y: Y0 + C * 7.5, fall: 0, face: 0 }, { x: X0 + C * 3.5, y: Y0 + C * 2.5, fall: 0, face: Math.PI }];
    tRound = 0; cpuT = 0; cpuTgt = null;
  }
  function step(dt) {
    if (!playing || !Duell.live()) { return false; }
    var s, p, dir, rc, k;
    tRound += dt;
    if (Duell.cpu()) { cpu(dt); }
    for (s = 0; s < 2; s++) {
      p = pg[s];
      if (p.fall > 0) { continue; }
      dir = s === 1 && Duell.cpu() ? p.want : A.dir(s);
      if (dir) {
        var f = (s === 1 && Duell.cpu() ? (AI[cfg.level] || AI.mid).speed : 1) * (dir.m === undefined ? 1 : dir.m);
        p.x += dir.x * SPD * f * dt; p.y += dir.y * SPD * f * dt; p.face = Math.atan2(dir.y, dir.x);
        p.x = Math.max(X0 - C * 0.4, Math.min(X0 + C * COLS + C * 0.4, p.x)); p.y = Math.max(Y0 - C * 0.4, Math.min(Y0 + C * ROWS + C * 0.4, p.y));
      }
    }
    // gegenseitig schubsen
    var ex = pg[1].x - pg[0].x, ey = pg[1].y - pg[0].y, dd = Math.sqrt(ex * ex + ey * ey);
    if (dd < PR * 2 && dd > 0.01 && !pg[0].fall && !pg[1].fall) { var push = (PR * 2 - dd) / 2; pg[0].x -= ex / dd * push; pg[0].y -= ey / dd * push; pg[1].x += ex / dd * push; pg[1].y += ey / dd * push; }
    // Eis bricht unter den Füßen
    var rate = 1 + Math.min(1.2, tRound * 0.025);
    for (s = 0; s < 2; s++) {
      p = pg[s];
      if (p.fall > 0) { continue; }
      rc = cellOf(p);
      if (rc[0] >= 0 && rc[1] >= 0 && rc[0] < ROWS && rc[1] < COLS) {
        k = idx(rc[0], rc[1]);
        if (hp[k] > 0) {
          wear[k] += dt * rate;
          if (wear[k] >= BREAK) { wear[k] = 0; hp[k]--; fx.push({ k: k, t: 0 }); }
        }
      }
      if (!solidAt(p)) { p.fall = 0.001; }
    }
    for (k = fx.length - 1; k >= 0; k--) { fx[k].t += dt; if (fx[k].t > 0.5) { fx.splice(k, 1); } }
    if (pg[0].fall || pg[1].fall) {
      playing = false;
      if (pg[0].fall && pg[1].fall) { Duell.none("Beide ins Wasser gefallen"); }
      else { var l = pg[0].fall ? 0 : 1; Duell.point(1 - l, "Trocken geblieben!", "Ins Wasser gefallen"); }
      return false;
    }
  }
  function anim(dt) { for (var s = 0; s < 2; s++) { if (pg[s] && pg[s].fall > 0 && pg[s].fall < 1) { pg[s].fall = Math.min(1, pg[s].fall + dt * 2.2); } } }

  /* ---------- Gerät: zur besten erreichbaren Scholle in der Nähe ---------- */
  function cpu(dt) {
    var L = AI[cfg.level] || AI.mid, p = pg[1], me = cellOf(p), r, c, k;
    cpuT -= dt;
    var here = me[0] >= 0 && me[0] < ROWS && me[1] >= 0 && me[1] < COLS ? idx(me[0], me[1]) : -1;
    // Notfall nur, wenn das Ziel die eigene, fast kaputte Scholle ist (sonst läuft der Pinguin schon weg)
    var urgent = here >= 0 && hp[here] === 1 && wear[here] > BREAK * 0.25 && cpuTgt && idx(cpuTgt[0], cpuTgt[1]) === here;
    if (cpuT <= 0 || urgent || !cpuTgt) {
      cpuT = L.think * (0.7 + Math.random() * 0.6);
      // Breitensuche über tragfähige Schollen; Bewertung: Zustand, Abstand, Abstand zum Gegner
      var dist = {}, q = [], best = null, bs = -1e9, cur, key;
      if (here >= 0 && hp[here] > 0) { dist[here] = 0; q.push(me); }
      while (q.length) {
        cur = q.shift(); k = idx(cur[0], cur[1]);
        var o = pg[0], od = Math.abs(o.x - (X0 + C * (cur[1] + 0.5))) + Math.abs(o.y - (Y0 + C * (cur[0] + 0.5)));
        var sc = (hp[k] * 3 - wear[k] / BREAK * 1.5) * L.greed - dist[k] * 0.55 + Math.min(od / C, 3) * 0.3 + (Math.random() - 0.5) * (1 - L.greed) * 3;
        if (k === here) { sc -= 1.5; }
        if (sc > bs) { bs = sc; best = cur; }
        var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var j = 0; j < 4; j++) {
          r = cur[0] + nb[j][0]; c = cur[1] + nb[j][1];
          if (r < 0 || c < 0 || r >= ROWS || c >= COLS) { continue; }
          key = idx(r, c);
          if (hp[key] <= 0 || dist[key] !== undefined) { continue; }
          dist[key] = dist[k] + 1; if (dist[key] <= 5) { q.push([r, c]); }
        }
      }
      cpuTgt = best;
      p.path = best ? pathTo(me, best) : null;
    }
    if (!cpuTgt) { p.want = null; return; }
    var nxt = p.path && p.path.length > 1 ? p.path[1] : cpuTgt;
    if (p.path && p.path.length > 1 && me[0] === nxt[0] && me[1] === nxt[1]) { p.path.shift(); nxt = p.path.length > 1 ? p.path[1] : cpuTgt; }
    var tx = X0 + C * (nxt[1] + 0.5), ty = Y0 + C * (nxt[0] + 0.5), dx = tx - p.x, dy = ty - p.y, dl = Math.sqrt(dx * dx + dy * dy);
    p.want = dl > C * 0.1 ? { x: dx / dl, y: dy / dl, m: Math.min(1, dl / (C * 0.35)) } : null;
  }
  function pathTo(a, b) {
    var q = [a], prev = {}, seen = {}, cur, k;
    seen[a[0] + "," + a[1]] = 1;
    while (q.length) {
      cur = q.shift();
      if (cur[0] === b[0] && cur[1] === b[1]) { var out = [cur]; while (prev[cur[0] + "," + cur[1]]) { cur = prev[cur[0] + "," + cur[1]]; out.unshift(cur); } return out; }
      var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (k = 0; k < 4; k++) {
        var r = cur[0] + nb[k][0], c = cur[1] + nb[k][1], key = r + "," + c;
        if (r < 0 || c < 0 || r >= ROWS || c >= COLS || seen[key] || hp[idx(r, c)] <= 0) { continue; }
        seen[key] = 1; prev[key] = cur; q.push([r, c]);
      }
    }
    return null;
  }

  /* ---------- Zeichnen ---------- */
  function rr(x, y, ww, hh, r) { var c = A.ctx; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + hh, r); c.arcTo(x + ww, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath(); }
  function tile(r, c) {
    var g = A.ctx, k = idx(r, c), x = X0 + c * C + C * 0.04, y = Y0 + r * C + C * 0.04, s = C * 0.92, h = hp[k];
    if (h <= 0) { return; }
    var shake = 0;
    for (var i = 0; i < fx.length; i++) { if (fx[i].k === k) { shake = Math.sin(fx[i].t * 60) * C * 0.03 * (1 - fx[i].t * 2); } }
    x += shake;
    g.fillStyle = h === 3 ? "#bcdcea" : h === 2 ? "#9fd3e6" : "#7cc7dc"; rr(x, y + s * 0.08, s, s * 0.95, s * 0.14); g.fill();
    g.fillStyle = h === 3 ? "#ffffff" : h === 2 ? "#d4f3fb" : "#a7e7f3"; rr(x, y, s, s * 0.9, s * 0.14); g.fill();
    g.strokeStyle = h === 2 ? "rgba(84,170,200,.6)" : "rgba(60,150,185,.85)"; g.lineWidth = Math.max(1.5, C * 0.03);
    if (h <= 2) { g.beginPath(); g.moveTo(x + s * 0.12, y + s * 0.2); g.lineTo(x + s * 0.45, y + s * 0.5); g.lineTo(x + s * 0.3, y + s * 0.82); g.stroke(); }
    if (h === 1) { g.beginPath(); g.moveTo(x + s * 0.88, y + s * 0.12); g.lineTo(x + s * 0.5, y + s * 0.45); g.lineTo(x + s * 0.78, y + s * 0.85); g.moveTo(x + s * 0.45, y + s * 0.5); g.lineTo(x + s * 0.15, y + s * 0.7); g.stroke(); }
    if (hp[k] > 0 && wear[k] > 0) { g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x + s * 0.1, y + s * 0.78, s * 0.8 * (1 - wear[k] / BREAK), s * 0.05); }
  }
  function penguin(p, col) {
    var g = A.ctx, sc = 1 - (p.fall || 0) * 0.7;
    if (sc <= 0.32) { return; }
    g.save(); g.translate(p.x, p.y); g.rotate(p.face - Math.PI / 2); g.scale(sc, sc); g.globalAlpha = 1 - (p.fall || 0) * 0.6;
    g.fillStyle = "rgba(0,0,0,.18)"; g.beginPath(); g.arc(PR * 0.15, PR * 0.15, PR * 1.1, 0, Math.PI * 2); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(-PR * 0.85, -PR * 0.2, PR * 0.35, 0, Math.PI * 2); g.arc(PR * 0.85, -PR * 0.2, PR * 0.35, 0, Math.PI * 2); g.fill();   // Flossen
    g.fillStyle = "#3a3d44"; g.strokeStyle = "#111"; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, PR, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(0, PR * 0.35, PR * 0.55, 0, Math.PI * 2); g.fill();
    g.fillStyle = col; g.beginPath(); g.moveTo(-PR * 0.25, PR * 0.85); g.lineTo(PR * 0.25, PR * 0.85); g.lineTo(0, PR * 1.25); g.closePath(); g.fill(); g.stroke();   // Schnabel
    g.restore(); g.globalAlpha = 1;
  }
  function draw() {
    var g = A.ctx, r, c;
    if (!g) { return; }
    g.fillStyle = "#1565c0"; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,255,255,.07)";
    for (r = 0; r < 6; r++) { var yy = (r * H / 6 + tRound * 12) % H; rr(W * (0.1 + (r * 0.37) % 0.7), yy, W * 0.2, C * 0.3, C * 0.15); g.fill(); }
    for (r = 0; r < ROWS; r++) { for (c = 0; c < COLS; c++) { tile(r, c); } }
    for (r = 0; r < 2 && pg.length; r++) { penguin(pg[r], Duell.colors[r]); }
    for (r = 0; r < 2; r++) { A.stick(r, Duell.colors[r]); }
  }

  Duell.init({
    game: "brokentiles", title: "Broken Tiles", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 3,
    start: function (c) { cfg = c; A.bind(); reset(); playing = false; A.loop(function (dt) { anim(dt); return step(dt); }, draw); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; A.halt(); }
  });
  w.__bt = { s: function () { return { pg: pg, hp: hp, wear: wear, playing: playing, t: tRound, C: C, X0: X0, Y0: Y0 }; } };
})(window, document);
