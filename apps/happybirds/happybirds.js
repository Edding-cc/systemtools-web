/* edding – Happy Birds. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js, duell.js und arena.js.

   Beide Vögel fliegen im selben Feld waagerecht hin und her und prallen von den Seitenwänden ab. Tippen in die eigene
   Hälfte lässt den eigenen Vogel flattern (wie Flappy Bird). Oben und unten sind immer Zacken; an den Seitenwänden
   ändern sich die Zacken nach jedem Abprall auf der Gegenseite. Wer einen Zacken berührt, verliert die Runde.
   Zu zweit fliegt der rote Vogel (oben) kopfüber mit umgekehrter Schwerkraft: er fällt nach oben und flattert nach unten,
   damit es für den gegenüber sitzenden Spieler richtig herum ist. */
(function (w, d) {
  "use strict";
  var NS = 9;                                                   // Plätze für Zacken je Seitenwand
  var AI = { easy: { think: 0.22, noise: 0.55, late: 0.25 }, mid: { think: 0.12, noise: 0.28, late: 0.1 }, hard: { think: 0.05, noise: 0.1, late: 0 } };
  var cfg, W = 0, H = 0, SH = 20, SD = 24, BR = 16, top = 0, bot = 0, slotH = 10, G = 1000, FLAP = 500, VX = 200;
  var birds = [], walls = [[], []], pend = [false, false], grow = [1, 1], bounces = 0, playing = false, tRound = 0, cpuT = 0, deadMsg = ["", ""];
  var A = Arena.make({ tap: function (s) { flap(s); }, key: function (k) { if (k === 32 || k === 38) { flap(0); } else if (k === 87 && !Duell.cpu()) { flap(1); } }, size: function (w2, h2) { W = w2; H = h2; geo(); } });

  function geo() {
    var m = Math.min(W, H);
    SH = m * 0.055; SD = W * 0.075; BR = m * 0.042;
    top = SH * 1.5; bot = H - SH * 1.5; slotH = (bot - top) / NS;
    G = H * 1.45; FLAP = H * 0.52; VX = W * 0.48;
  }
  function newWall() {
    var k = Math.min(6, 2 + Math.floor(bounces / 4)), set, tries, i, run, ok;
    for (tries = 0; tries < 50; tries++) {
      set = [];
      for (i = 0; i < NS; i++) { set.push(false); }
      for (i = 0; i < k; i++) { var j = rnd(NS); if (set[j]) { i--; continue; } set[j] = true; }
      for (ok = false, run = 0, i = 0; i < NS; i++) { run = set[i] ? 0 : run + 1; if (run >= 2) { ok = true; } }
      if (ok) { return set; }
    }
    return set;
  }
  function reset() {
    var i;
    bounces = 0; tRound = 0; cpuT = 0; deadMsg = ["", ""];
    walls = [newWall(), newWall()]; pend = [false, false]; grow = [1, 1];
    birds = [
      { x: W * 0.3, y: H * 0.62, vx: VX, vy: 0, dead: false, flapT: 0 },
      { x: W * 0.7, y: H * 0.38, vx: -VX, vy: 0, dead: false, flapT: 0 }
    ];
    for (i = 0; i < 2; i++) { birds[i].wantT = 0; }
  }
  function grav(s) { return s === 1 && !Duell.cpu() ? -1 : 1; }   // Schwerkraft-Richtung je Vogel
  function flap(s) {
    var b = birds[s];
    if (!playing || !b || b.dead) { return; }
    if (s === 1 && Duell.cpu() && !b.byCpu) { return; }
    b.vy = -FLAP * grav(s); b.flapT = 0.18; SND.play("flattern", { vol: b.byCpu ? .5 : 1 });
  }

  /* ---------- Treffer ---------- */
  function spikeHit(b) {
    var i, wall, sx, cy;
    if (b.y - BR * 0.8 < top - SH * 0.5 || b.y + BR * 0.8 > bot + SH * 0.5) { return true; }    // obere/untere Zacken
    for (wall = 0; wall < 2; wall++) {
      if (grow[wall] < 0.6) { continue; }
      sx = wall === 0 ? b.x - BR : W - b.x - BR;                 // Abstand zur Wand
      if (sx > SD * grow[wall] * 0.85) { continue; }
      for (i = 0; i < NS; i++) {
        if (!walls[wall][i]) { continue; }
        cy = top + slotH * (i + 0.5);
        // Zacken als Dreieck: an der Wand halb so hoch wie der Platz, Spitze SD weit im Feld
        var depth = SD * grow[wall], half = slotH * 0.42 * (1 - Math.max(0, sx) / depth);
        if (Math.abs(b.y - cy) < half + BR * 0.55) { return true; }
      }
    }
    return false;
  }
  function step(dt) {
    if (!playing || !Duell.live()) { return false; }
    var s, b, wall;
    tRound += dt;
    if (Duell.cpu()) { cpu(dt); }
    for (s = 0; s < 2; s++) {
      b = birds[s];
      if (b.dead) { continue; }
      b.vy += G * grav(s) * dt; b.y += b.vy * dt;
      var sp = VX * (1 + Math.min(0.35, tRound * 0.008));
      b.vx = b.vx > 0 ? sp : -sp;
      b.x += b.vx * dt;
      if (b.flapT > 0) { b.flapT -= dt; }
      if (spikeHit(b)) { b.dead = true; deadMsg[s] = "Zacken berührt!"; continue; }
      if (b.x < BR && b.vx < 0) { b.x = BR; b.vx = sp; bounced(0); }
      if (b.x > W - BR && b.vx > 0) { b.x = W - BR; b.vx = -sp; bounced(1); }
    }
    for (wall = 0; wall < 2; wall++) {
      if (pend[wall] && clear(wall)) { pend[wall] = false; walls[wall] = newWall(); grow[wall] = 0; }
      if (grow[wall] < 1) { grow[wall] = Math.min(1, grow[wall] + dt * 4); }
    }
    if (birds[0].dead || birds[1].dead) {
      playing = false;
      if (birds[0].dead && birds[1].dead) { Duell.none("Beide erwischt"); }
      else { var l = birds[0].dead ? 0 : 1; Duell.point(1 - l, "Geschafft!", deadMsg[l]); }
      return false;
    }
  }
  function bounced(wall) { bounces++; pend[1 - wall] = true; }
  /* Gegenwand erst neu bestücken, wenn kein Vogel gerade darauf zufliegt und nah dran ist */
  function clear(wall) {
    for (var s = 0; s < 2; s++) {
      var b = birds[s], dist = wall === 0 ? b.x : W - b.x, toward = wall === 0 ? b.vx < 0 : b.vx > 0;
      if (!b.dead && toward && dist < W * 0.45) { return false; }
    }
    return true;
  }

  /* ---------- Gerät ---------- */
  function cpu(dt) {
    var b = birds[1], L = AI[cfg.level] || AI.mid;
    if (b.dead) { return; }
    cpuT -= dt;
    if (cpuT > 0) { return; }
    cpuT = L.think * (0.6 + Math.random() * 0.8);
    var wall = b.vx > 0 ? 1 : 0, dist = wall === 1 ? W - BR - b.x : b.x - BR, tHit = dist / Math.abs(b.vx), target;
    if (pend[wall] || tHit > 1.4) { target = (top + bot) / 2; }
    else {
      var best = -1, bd = 1e9, i, run = 0;
      for (i = 0; i < NS; i++) {                                 // Mitte jeder freien Doppellücke
        run = walls[wall][i] ? 0 : run + 1;
        if (run >= 2) { var c = top + slotH * (i), dd = Math.abs(c - b.y); if (dd < bd) { bd = dd; best = c; } }
      }
      if (best < 0) { for (i = 0; i < NS; i++) { if (!walls[wall][i]) { best = top + slotH * (i + 0.5); break; } } }
      target = best;
    }
    if (!b.noise || Math.random() < 0.08) { b.noise = (Math.random() - 0.5) * 2 * L.noise * slotH; }
    target += b.noise;
    var hJ = FLAP * FLAP / (2 * G);                             // Sprunghöhe eines Flatterns
    target = Math.max(top + hJ * 0.5 + BR * 1.6, Math.min(bot - hJ * 0.5 - BR * 1.6, target));
    b.tgt = target;
    // flattern, wenn der Vogel (kurz vorausberechnet) eine halbe Sprunghöhe unter dem Ziel ist: pendelt um das Ziel
    var look = 0.06 + L.late, yF = b.y + b.vy * look + G * look * look / 2;
    if (b.vy > -FLAP * 0.2 && yF > target + hJ * 0.5) { b.byCpu = true; flap(1); b.byCpu = false; }
  }

  /* ---------- Zeichnen ---------- */
  function tri(x1, y1, x2, y2, x3, y3, col) { var c = A.ctx; c.fillStyle = col; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.closePath(); c.fill(); }
  function bird(b, col, s) {
    var c = A.ctx, r = BR, g = grav(s), dir = b.vx >= 0 ? 1 : -1, tilt = Math.max(-0.5, Math.min(0.6, b.vy * g / FLAP * 0.5));
    c.save(); c.translate(b.x, b.y); c.scale(dir, g); c.rotate(tilt);
    c.lineWidth = r * 0.16; c.strokeStyle = "#111"; c.lineJoin = "round";
    c.fillStyle = b.dead ? "#333" : col;
    c.beginPath(); c.ellipse ? c.ellipse(0, 0, r * 1.05, r * 0.85, 0, 0, Math.PI * 2) : c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = "#f4b400"; c.beginPath(); c.moveTo(r * 0.95, -r * 0.1); c.lineTo(r * 1.5, r * 0.08); c.lineTo(r * 0.95, r * 0.3); c.closePath(); c.fill(); c.stroke();
    var wy = b.flapT > 0 ? -r * 0.9 : -r * 0.15;               // Flügel
    c.fillStyle = b.dead ? "#555" : "rgba(255,255,255,.55)";
    c.beginPath(); c.moveTo(-r * 0.5, 0); c.lineTo(-r * 0.05, wy); c.lineTo(r * 0.35, 0); c.closePath(); c.fill(); c.stroke();
    if (b.dead) { c.strokeStyle = "#fff"; c.lineWidth = r * 0.14; c.beginPath(); c.moveTo(r * 0.3, -r * 0.45); c.lineTo(r * 0.65, -r * 0.1); c.moveTo(r * 0.65, -r * 0.45); c.lineTo(r * 0.3, -r * 0.1); c.stroke(); }
    else { c.fillStyle = "#111"; c.beginPath(); c.arc(r * 0.45, -r * 0.3, r * 0.14, 0, Math.PI * 2); c.fill(); }
    c.restore();
    if (s === 1 && !Duell.cpu() && !b.dead) {                   // kleiner Ring zur Unterscheidung
      c.strokeStyle = col; c.globalAlpha = 0.3; c.lineWidth = 3; c.beginPath(); c.arc(b.x, b.y, r * 1.6, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
    }
  }
  function draw() {
    var c = A.ctx, i, n, wall, x, cy, sw, SPK = "#563d64";
    if (!c) { return; }
    c.fillStyle = "#bdf0fc"; c.fillRect(0, 0, W, H);
    n = Math.ceil(W / (SH * 1.8)); sw = W / n;                  // feste Zacken oben und unten
    c.fillStyle = SPK; c.fillRect(0, 0, W, SH * 0.35); c.fillRect(0, H - SH * 0.35, W, SH * 0.35);
    for (i = 0; i < n; i++) {
      x = i * sw;
      tri(x, SH * 0.3, x + sw, SH * 0.3, x + sw / 2, SH * 1.5, SPK);
      tri(x, H - SH * 0.3, x + sw, H - SH * 0.3, x + sw / 2, H - SH * 1.5, SPK);
    }
    for (wall = 0; wall < 2; wall++) {
      for (i = 0; i < NS; i++) {
        if (!walls[wall][i]) { continue; }
        cy = top + slotH * (i + 0.5);
        var dp = SD * grow[wall], hh = slotH * 0.42;
        if (wall === 0) { tri(0, cy - hh, 0, cy + hh, dp, cy, SPK); } else { tri(W, cy - hh, W, cy + hh, W - dp, cy, SPK); }
      }
    }
    for (i = 0; i < birds.length; i++) { bird(birds[i], Duell.colors[i], i); }
    if (!playing && birds.length && !birds[0].dead && !birds[1].dead) {
      c.fillStyle = "rgba(0,0,0,.35)"; c.font = "600 " + Math.round(Math.min(W, H) * 0.045) + "px sans-serif"; c.textAlign = "center";
      c.fillText(Duell.cpu() ? "Tippen = flattern" : "Tippt in eure Hälfte zum Flattern", W / 2, H * 0.75);
      if (!Duell.cpu()) { c.save(); c.translate(W / 2, H * 0.25); c.rotate(Math.PI); c.fillText("Tippt in eure Hälfte zum Flattern", 0, 0); c.restore(); }
    }
  }

  Duell.init({
    game: "happybirds", title: "Happy Birds", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; A.bind(); reset(); playing = false; A.loop(step, draw); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; A.halt(); }
  });
  w.__hb = { s: function () { return { birds: birds, walls: walls, pend: pend, playing: playing, t: tRound, W: W, H: H, top: top, bot: bot, slotH: slotH, BR: BR, SD: SD }; }, flap: flap };
})(window, document);
