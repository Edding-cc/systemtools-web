/* edding – Spikes. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js, duell.js und arena.js.

   Ein 4×4-Feld mit drei zufällig gestellten Steinen. Jeder steuert seine Figur mit einem eigenen Joystick (Finger in die
   eigene Hälfte setzen und ziehen). Alle paar Sekunden leuchtet eine Seite rot auf, kurz danach schießen von dort Spieße
   über das Feld – sie halten nur vor den Steinen an. Wer getroffen wird, verliert ein Leben: Die andere Seite bekommt
   einen Punkt. Danach ist man kurz geschützt (blinkt). Man kann den Gegner wegschubsen: Wer sich auf den anderen zubewegt,
   schiebt ihn weg und gibt ihm einen Stoß mit – auch in die Bahn der Spieße. Wer zuerst die eingestellten Punkte hat, gewinnt. */
(function (w, d) {
  "use strict";
  var N = 4, SIDES = ["top", "right", "bottom", "left"];
  var AI = { easy: { react: 0.6, speed: 0.78, think: 0.35 }, mid: { react: 0.32, speed: 0.9, think: 0.18 }, hard: { react: 0.12, speed: 1, think: 0.08 } };
  var cfg, W = 0, H = 0, F = 0, C = 0, X0 = 0, Y0 = 0, PR = 10, SPD = 100, playing = false, tRound = 0;
  var rocks = [], pl = [], evs = [], nextT = 0, cpuT = 0, cpuPath = null;
  var A = Arena.make({ joy: true, size: function (w2, h2) { W = w2; H = h2; geo(); } });

  function geo() {
    F = Math.min(W * 0.84, H * 0.52); C = F / N; X0 = (W - F) / 2; Y0 = (H - F) / 2; PR = C * 0.27; SPD = C * 2.7;
  }
  function cx(c) { return X0 + C * (c + 0.5); }
  function cy(r) { return Y0 + C * (r + 0.5); }
  function isRock(r, c) { for (var i = 0; i < rocks.length; i++) { if (rocks[i][0] === r && rocks[i][1] === c) { return true; } } return false; }
  function cellOf(p) { return [Math.max(0, Math.min(N - 1, Math.floor((p.y - Y0) / C))), Math.max(0, Math.min(N - 1, Math.floor((p.x - X0) / C)))]; }

  function reset() {
    var i, r, c;
    rocks = [];
    while (rocks.length < 3) {
      r = rnd(N); c = rnd(N);
      if ((r === N - 1 && c === 0) || (r === 0 && c === N - 1) || isRock(r, c)) { continue; }
      rocks.push([r, c]);
    }
    pl = [{ x: cx(0), y: cy(N - 1), inv: 0, hitT: 0, kx: 0, ky: 0, mx: 0, my: 0 }, { x: cx(N - 1), y: cy(0), inv: 0, hitT: 0, kx: 0, ky: 0, mx: 0, my: 0 }];
    evs = []; nextT = 1.6; tRound = 0; cpuT = 0; cpuPath = null;
    for (i = 0; i < 2; i++) { pl[i].vx = 0; pl[i].vy = 0; }
  }

  /* ---------- Spieße ---------- */
  /* Reichweite der Spieße in Bahn l von Seite s: Anzahl Felder bis zum ersten Stein */
  function reach(s, l) {
    var k, r, c;
    for (k = 0; k < N; k++) {
      if (s === "top") { r = k; c = l; } else if (s === "bottom") { r = N - 1 - k; c = l; } else if (s === "left") { r = l; c = k; } else { r = l; c = N - 1 - k; }
      if (isRock(r, c)) { return k; }
    }
    return N;
  }
  function newEvent() {
    var many = tRound > 18 && Math.random() < 0.3, first = SIDES[rnd(4)], warn = Math.max(1.25, 1.9 - tRound * 0.012);
    evs.push({ s: first, t: -warn, w: warn });
    if (many) { var other = SIDES[(SIDES.indexOf(first) + 1 + rnd(3)) % 4]; evs.push({ s: other, t: -warn, w: warn }); }
    nextT = Math.max(1.9, 3.2 - tRound * 0.04) + Math.random() * 0.6;
  }
  /* Ausfahrgrad 0…1: t < 0 Warnung, 0…0.12 ausfahren, bis 0.5 halten, bis 0.75 einfahren */
  function ext(e) { if (e.t < 0) { return 0; } if (e.t < 0.12) { return e.t / 0.12; } if (e.t < 0.5) { return 1; } return Math.max(0, 1 - (e.t - 0.5) / 0.25); }
  /* Rechteck eines Spießes (Bahn l) im Feld bei Ausfahrgrad k */
  function spearRect(s, l, k) {
    var len = reach(s, l) * C * k, sw = C * 0.66, a = (C - sw) / 2;
    if (s === "top") { return [X0 + l * C + a, Y0, sw, len]; }
    if (s === "bottom") { return [X0 + l * C + a, Y0 + F - len, sw, len]; }
    if (s === "left") { return [X0, Y0 + l * C + a, len, sw]; }
    return [X0 + F - len, Y0 + l * C + a, len, sw];
  }
  function circRect(p, r, rc) {
    var nx = Math.max(rc[0], Math.min(p.x, rc[0] + rc[2])), ny = Math.max(rc[1], Math.min(p.y, rc[1] + rc[3]));
    return (nx - p.x) * (nx - p.x) + (ny - p.y) * (ny - p.y) < r * r;
  }

  /* ---------- Bewegung ---------- */
  function moveP(p, dx, dy, dt, f) {
    var sp = SPD * f, i, rc, k;
    p.x += dx * sp * dt; p.y += dy * sp * dt;
    p.x = Math.max(X0 + PR, Math.min(X0 + F - PR, p.x)); p.y = Math.max(Y0 + PR, Math.min(Y0 + F - PR, p.y));
    for (i = 0; i < rocks.length; i++) {                         // aus den Steinen herausschieben
      rc = [X0 + rocks[i][1] * C + C * 0.06, Y0 + rocks[i][0] * C + C * 0.06, C * 0.88, C * 0.88];
      var nx = Math.max(rc[0], Math.min(p.x, rc[0] + rc[2])), ny = Math.max(rc[1], Math.min(p.y, rc[1] + rc[3])), ex = p.x - nx, ey = p.y - ny, dd = Math.sqrt(ex * ex + ey * ey);
      if (dd < PR) {
        if (dd < 0.001) { k = [p.x - rc[0], rc[0] + rc[2] - p.x, p.y - rc[1], rc[1] + rc[3] - p.y]; var m = Math.min.apply(null, k); if (m === k[0]) { p.x = rc[0] - PR; } else if (m === k[1]) { p.x = rc[0] + rc[2] + PR; } else if (m === k[2]) { p.y = rc[1] - PR; } else { p.y = rc[1] + rc[3] + PR; } }
        else { p.x = nx + ex / dd * PR; p.y = ny + ey / dd * PR; }
      }
    }
  }
  function step(dt) {
    if (!playing || !Duell.live()) { return false; }
    var s, i, e, l, dir;
    tRound += dt;
    nextT -= dt;
    if (nextT <= 0) { newEvent(); }
    for (i = evs.length - 1; i >= 0; i--) { evs[i].t += dt; if (evs[i].t > 0.8) { evs.splice(i, 1); } }
    if (Duell.cpu()) { cpu(dt); }
    for (s = 0; s < 2; s++) {
      var q = pl[s], f = s === 1 && Duell.cpu() ? (AI[cfg.level] || AI.mid).speed : 1;
      dir = s === 1 && Duell.cpu() ? q.want : A.dir(s);
      q.mx = dir ? dir.x * (dir.m === undefined ? 1 : dir.m) * f : 0; q.my = dir ? dir.y * (dir.m === undefined ? 1 : dir.m) * f : 0;   // gewollte Bewegung (für das Schubsen)
      moveP(q, q.mx + q.kx, q.my + q.ky, dt, 1);
      var dec = Math.exp(-5 * dt); q.kx *= dec; q.ky *= dec;   // Stoß klingt ab
      if (q.inv > 0) { q.inv -= dt; }
    }
    // Schubsen: Wer sich auf den anderen zubewegt, schiebt ihn weg und gibt ihm einen Stoß mit
    var ex = pl[1].x - pl[0].x, ey = pl[1].y - pl[0].y, dd = Math.sqrt(ex * ex + ey * ey);
    if (dd < PR * 2 && dd > 0.01) {
      var nx = ex / dd, ny = ey / dd, a0 = Math.max(0, pl[0].mx * nx + pl[0].my * ny), a1 = Math.max(0, -(pl[1].mx * nx + pl[1].my * ny));
      var over = PR * 2 - dd, tot = a0 + a1 + 0.0001, s0 = a1 / tot, s1 = a0 / tot;
      if (a0 + a1 < 0.05) { s0 = s1 = 0.5; }
      moveP(pl[0], -nx, -ny, over * s0 / SPD, 1); moveP(pl[1], nx, ny, over * s1 / SPD, 1);
      pl[1].kx += nx * a0 * 1.6 * dt * 8; pl[1].ky += ny * a0 * 1.6 * dt * 8;
      pl[0].kx -= nx * a1 * 1.6 * dt * 8; pl[0].ky -= ny * a1 * 1.6 * dt * 8;
      for (var z = 0; z < 2; z++) { var kl = Math.sqrt(pl[z].kx * pl[z].kx + pl[z].ky * pl[z].ky); if (kl > 1.6) { pl[z].kx *= 1.6 / kl; pl[z].ky *= 1.6 / kl; } }
    }
    // Treffer
    var hit = [false, false];
    for (i = 0; i < evs.length; i++) {
      e = evs[i];
      var k = ext(e);
      if (k < 0.5) { continue; }
      for (l = 0; l < N; l++) {
        var rc = spearRect(e.s, l, k);
        for (s = 0; s < 2; s++) { if (pl[s].inv <= 0 && circRect(pl[s], PR * 0.85, rc)) { hit[s] = true; } }
      }
    }
    for (s = 0; s < 2; s++) {
      if (hit[s]) {
        pl[s].inv = 1.4; pl[s].hitT = 0.4;
        Duell.say(s, "Getroffen!"); Duell.say(1 - s, "+1");
        Duell.add(1 - s, 1);
        if (!Duell.live()) { playing = false; return false; }
      }
    }
  }

  /* ---------- Gerät ---------- */
  /* Gefahr einer Zelle bei Spießen von Seite s: Zelle liegt zwischen Seite und erstem Stein */
  function exposed(r, c, s) {
    if (s === "top") { return r < reach(s, c); } if (s === "bottom") { return N - 1 - r < reach(s, c); }
    if (s === "left") { return c < reach(s, r); } return N - 1 - c < reach(s, r);
  }
  function path(from, goalFn) {                                 // Breitensuche über freie Zellen
    var q = [[from[0], from[1]]], prev = {}, seen = {}, k, cur, dr = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    seen[from[0] + "," + from[1]] = 1;
    while (q.length) {
      cur = q.shift();
      if (goalFn(cur[0], cur[1])) { var out = [cur]; while (prev[cur[0] + "," + cur[1]]) { cur = prev[cur[0] + "," + cur[1]]; out.unshift(cur); } return out; }
      for (k = 0; k < 4; k++) {
        var r = cur[0] + dr[k][0], c = cur[1] + dr[k][1], key = r + "," + c;
        if (r < 0 || c < 0 || r >= N || c >= N || seen[key] || isRock(r, c)) { continue; }
        seen[key] = 1; prev[key] = cur; q.push([r, c]);
      }
    }
    return null;
  }
  function cpu(dt) {
    var L = AI[cfg.level] || AI.mid, p = pl[1], me = cellOf(p), i;
    cpuT -= dt;
    if (cpuT <= 0) {
      cpuT = L.think;
      var seen = [];
      for (i = 0; i < evs.length; i++) { if (evs[i].t + evs[i].w >= L.react) { seen.push(evs[i].s); } }   // erst nach der Reaktionszeit bemerkt
      var goal = function (r, c) {
        for (var j = 0; j < seen.length; j++) { if (exposed(r, c, seen[j])) { return false; } }
        if (seen.length) { return true; }
        // ohne Warnung: Zelle neben einem Stein, die vor möglichst vielen Seiten geschützt ist
        var safe = 0; for (var k = 0; k < 4; k++) { if (!exposed(r, c, SIDES[k])) { safe++; } }
        return safe >= 2;
      };
      cpuPath = path(me, goal) || path(me, function (r, c) { var safe = 0; for (var k = 0; k < 4; k++) { if (!exposed(r, c, SIDES[k])) { safe++; } } return safe >= 1; });
    }
    var tgt = cpuPath && cpuPath.length > 1 ? cpuPath[1] : cpuPath ? cpuPath[0] : me;
    if (cpuPath && cpuPath.length > 1 && cellOf(p)[0] === tgt[0] && cellOf(p)[1] === tgt[1]) { cpuPath.shift(); }
    var tx = cx(tgt[1]), ty = cy(tgt[0]), dx = tx - p.x, dy = ty - p.y, dl = Math.sqrt(dx * dx + dy * dy);
    p.want = dl > C * 0.08 ? { x: dx / dl, y: dy / dl, m: Math.min(1, dl / (C * 0.3)) } : null;
  }

  /* ---------- Zeichnen ---------- */
  function rr(x, y, ww, hh, r) { var c = A.ctx; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + hh, r); c.arcTo(x + ww, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath(); }
  function spear(rc, s) {
    var c = A.ctx, tip = C * 0.3;
    c.fillStyle = "#b8662a"; c.strokeStyle = "#111"; c.lineWidth = 2.5;
    var x = rc[0], y = rc[1], ww = rc[2], hh = rc[3];
    c.beginPath();
    if (s === "top") { c.rect(x, -4, ww, y + hh - tip * 0.6 + 4); } else if (s === "bottom") { c.rect(x, y + tip * 0.6, ww, H); } else if (s === "left") { c.rect(-4, y, x + ww - tip * 0.6 + 4, hh); } else { c.rect(x + tip * 0.6, y, W, hh); }
    c.fill(); c.stroke();
    c.fillStyle = "#cfd8dc"; c.beginPath();
    if (s === "top") { c.moveTo(x, y + hh - tip * 0.6); c.lineTo(x + ww, y + hh - tip * 0.6); c.lineTo(x + ww / 2, y + hh + tip * 0.4); }
    else if (s === "bottom") { c.moveTo(x, y + tip * 0.6); c.lineTo(x + ww, y + tip * 0.6); c.lineTo(x + ww / 2, y - tip * 0.4); }
    else if (s === "left") { c.moveTo(x + ww - tip * 0.6, y); c.lineTo(x + ww - tip * 0.6, y + hh); c.lineTo(x + ww + tip * 0.4, y + hh / 2); }
    else { c.moveTo(x + tip * 0.6, y); c.lineTo(x + tip * 0.6, y + hh); c.lineTo(x - tip * 0.4, y + hh / 2); }
    c.closePath(); c.fill(); c.stroke();
  }
  function figure(p, col, s) {
    var c = A.ctx;
    if (p.inv > 0 && Math.floor(p.inv * 10) % 2 === 0) { return; }
    c.fillStyle = "rgba(0,0,0,.18)"; c.beginPath(); c.arc(p.x + PR * 0.15, p.y + PR * 0.2, PR * 1.1, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#1f1f24"; c.strokeStyle = "#111"; c.lineWidth = 2;
    c.beginPath(); c.arc(p.x, p.y, PR, 0, Math.PI * 2); c.fill();
    c.fillStyle = col; c.beginPath(); c.arc(p.x, p.y, PR * 0.62, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#f6c69a";
    for (var k = 0; k < 4; k++) { var a = k * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(p.x + Math.cos(a) * PR * 0.95, p.y + Math.sin(a) * PR * 0.95, PR * 0.26, 0, Math.PI * 2); c.fill(); c.stroke(); }
    if (s === 1) { c.fillStyle = "#e8c547"; c.beginPath(); c.moveTo(p.x - PR * 0.5, p.y - PR * 0.15); c.lineTo(p.x - PR * 0.25, p.y - PR * 0.55); c.lineTo(p.x, p.y - PR * 0.2); c.lineTo(p.x + PR * 0.25, p.y - PR * 0.55); c.lineTo(p.x + PR * 0.5, p.y - PR * 0.15); c.fill(); }
  }
  function draw() {
    var c = A.ctx, r, k, i, e;
    if (!c) { return; }
    c.fillStyle = "#33526e"; c.fillRect(0, 0, W, H);
    for (k = 0; k < 4; k++) {                                     // eingefahrene Spieße als Rahmen
      for (i = 0; i < N; i++) {
        var any = false; for (e = 0; e < evs.length; e++) { if (evs[e].s === SIDES[k] && ext(evs[e]) > 0) { any = true; } }
        if (!any) { spear(spearRect(SIDES[k], i, 0), SIDES[k]); }
      }
    }
    c.fillStyle = "#111"; c.fillRect(X0 - C * 0.12, Y0 - C * 0.12, F + C * 0.24, F + C * 0.24);
    for (r = 0; r < N; r++) { for (k = 0; k < N; k++) { c.fillStyle = (r + k) % 2 ? "#e0907e" : "#fcab7c"; c.fillRect(X0 + k * C, Y0 + r * C, C, C); } }
    for (e = 0; e < evs.length; e++) {                           // Warnung: rote Streifen an der Seite
      if (evs[e].t >= 0) { continue; }
      var blink = Math.floor(evs[e].t * 8) % 2 === 0 ? 0.95 : 0.6, s = evs[e].s, bw = C * 0.12;
      c.fillStyle = "rgba(229,57,53," + blink + ")";
      if (s === "top") { c.fillRect(X0 - bw, Y0 - bw, F + 2 * bw, bw); } else if (s === "bottom") { c.fillRect(X0 - bw, Y0 + F, F + 2 * bw, bw); }
      else if (s === "left") { c.fillRect(X0 - bw, Y0 - bw, bw, F + 2 * bw); } else { c.fillRect(X0 + F, Y0 - bw, bw, F + 2 * bw); }
    }
    for (i = 0; i < rocks.length; i++) {
      var rx = X0 + rocks[i][1] * C + C * 0.06, ry = Y0 + rocks[i][0] * C + C * 0.06, rs = C * 0.88;
      c.fillStyle = "#3f2f3f"; rr(rx, ry + C * 0.07, rs, rs, C * 0.18); c.fill();
      c.fillStyle = "#735c73"; rr(rx, ry, rs, rs * 0.94, C * 0.18); c.fill(); c.strokeStyle = "#111"; c.lineWidth = 2.5; c.stroke();
    }
    for (i = 0; i < 2 && pl.length; i++) { figure(pl[i], Duell.colors[i], i); }
    for (e = 0; e < evs.length; e++) { var k2 = ext(evs[e]); if (k2 > 0) { for (i = 0; i < N; i++) { spear(spearRect(evs[e].s, i, k2), evs[e].s); } } }
    for (i = 0; i < 2; i++) { A.stick(i, Duell.colors[i]); }
  }

  Duell.init({
    game: "spikes", title: "Spikes", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 3,
    start: function (c) { cfg = c; A.bind(); reset(); playing = false; A.loop(step, draw); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; A.halt(); }
  });
  w.__sp = { s: function () { return { pl: pl, rocks: rocks, evs: evs, playing: playing, t: tRound, C: C, X0: X0, Y0: Y0, N: N }; }, exposed: exposed, reach: reach };
})(window, document);
