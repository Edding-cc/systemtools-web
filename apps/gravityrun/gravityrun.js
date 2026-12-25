/* edding – Gravity Run. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js, duell.js und arena.js.

   Zwei Läufer rennen einen senkrechten Schacht hinauf und kleben an den Wänden. Tippen in die eigene Hälfte dreht die
   Schwerkraft des eigenen Läufers um: Er fliegt zur anderen Wand. Umdrehen geht nur mit festem Halt
   (Wand, Pfeiler oder Seite einer Kiste), nicht im Flug – sonst könnte man durch schnelles Tippen in der Mitte schweben.
   Lücken in den Wänden sind gefährlich: Dort fällt man hinaus. Kisten (und Pfeilerenden) halten einen nur auf – man fällt
   im Bild zurück, bis man die Schwerkraft umdreht, und holt danach wieder auf. Wer so weit zurückgedrängt wird, dass er
   aus dem Bild geschoben wird, verliert. Blau läuft etwas tiefer als Rot, damit sich beide nicht verdecken.
   Es wird immer schneller; wer zuerst verunglückt, verliert die Runde. */
(function (w, d) {
  "use strict";
  var AI = { easy: { think: 0.16, lead: [-0.05, 0.4], err: 0.45 }, mid: { think: 0.1, lead: [-0.03, 0.4], err: 0.32 }, hard: { think: 0.02, lead: [0.16, 0.38], err: 0.03 } };
  var HOME = [0.62, 0.38], BACK = 0.38;                         // Bildschirmhöhe der Läufer (Anteil), erlaubtes Zurückfallen
  var cfg, W = 0, H = 0, XL = 0, XR = 0, PW = 0, RR = 12, CS = 30, GX = 3000, RY = 0, playing = false, tRound = 0;
  var scroll = 0, v = 0, built = 0, walls = { L: [], R: [] }, pillars = [], crates = [], runners = [], cpuT = 0, why = ["", ""];
  var A = Arena.make({ tap: function (s) { flip(s); }, key: function (k) { if (k === 32 || k === 38) { flip(0); } else if (k === 87 && !Duell.cpu()) { flip(1); } }, size: function (w2, h2) { W = w2; H = h2; geo(); } });

  function geo() {
    XL = W * 0.09; XR = W * 0.91; PW = W * 0.07; RR = Math.min(W, H) * 0.035; CS = W * 0.11; GX = W * 9; RY = H * 0.62;
  }
  /* ---------- Strecke (Weltkoordinate y wächst nach oben) ---------- */
  function addGap(side, y0, y1) { walls[side].push([y0, y1]); }
  function inGap(side, y) { var g = walls[side], i; for (i = 0; i < g.length; i++) { if (y > g[i][0] && y < g[i][1]) { return true; } } return false; }
  function pillarAt(y) { for (var i = 0; i < pillars.length; i++) { if (y > pillars[i][0] && y < pillars[i][1]) { return pillars[i]; } } return null; }
  /* Flächen: "L" linke Wand, "R" rechte Wand, "PL"/"PR" linke/rechte Seite des Pfeilers */
  function build(upTo) {
    var sp = v || H * 0.45, gapMin = sp * 0.8, y = built, kind, len, side, n, k;
    while (y < upTo) {
      if (y < H * 1.2) { y = H * 1.2; built = y; continue; }      // Anfang ohne Hindernisse
      kind = rnd(100);
      side = rnd(2) ? "L" : "R";
      if (kind >= 72 && kind < 86 && tRound < 8) { kind = 40; }  // Durchgänge erst nach ein paar Sekunden
      if (kind < 30) {                                         // Lücke in einer Wand
        len = sp * (0.5 + Math.random() * 0.5);
        addGap(side, y, y + len); y += len + gapMin;
      } else if (kind < 44) {                                  // eine oder mehrere Kisten im Wechsel (halten nur auf)
        n = 1 + rnd(3);
        for (k = 0; k < n; k++) { crates.push({ s: side, y: y }); side = side === "L" ? "R" : "L"; y += gapMin * (1.05 + Math.random() * 0.4); }
      } else if (kind < 58) {                                  // Pfeiler in der Mitte
        len = sp * (1.6 + Math.random() * 1.2);
        pillars.push([y, y + len]);
        var cy = y + sp * 0.55;
        while (cy < y + len - CS * 2) {
          crates.push({ s: ["L", "R", "PL", "PR"][rnd(4)], y: cy });
          cy += gapMin * (1.1 + Math.random() * 0.6);
        }
        y += len + gapMin;
      } else if (kind < 72) {                                  // Lücke, direkt danach gegenüber eine Kiste: genaues Timing
        len = sp * (0.4 + Math.random() * 0.3);
        addGap(side, y, y + len);
        crates.push({ s: side === "L" ? "R" : "L", y: y + len + sp * Math.random() * 0.2 });
        y += len + gapMin * 1.8;
      } else if (kind < 86) {                                  // Durchgang: Kisten an beiden Wänden – im Flug passieren
        crates.push({ s: "L", y: y }); crates.push({ s: "R", y: y });
        y += gapMin * 1.5;
      } else { y += gapMin; }                                  // kurze Pause
    }
    built = y;
  }
  function surfaceX(s) { return s === "L" ? XL : s === "R" ? XR : s === "PL" ? W / 2 - PW / 2 : W / 2 + PW / 2; }
  function solid(s, y) {
    if (s === "L" || s === "R") { return !inGap(s, y); }
    return !!pillarAt(y);
  }

  function reset() {
    scroll = 0; built = 0; v = H * 0.45; tRound = 0; cpuT = 0; why = ["", ""];
    walls = { L: [], R: [] }; pillars = []; crates = [];
    build(H * 3);
    runners = [{ x: XL + RR, g: -1, vx: 0, on: "L", dead: false, spin: 0, wy: home(0) }, { x: XR - RR, g: 1, vx: 0, on: "R", dead: false, spin: 0, wy: home(1) }];
  }
  function flip(s) {
    var r = runners[s];
    if (!playing || !r || r.dead) { return; }
    if (s === 1 && Duell.cpu() && !r.byCpu) { return; }
    if (!r.on && !r.hold) { return; }                            // in der Luft: kein Wechsel
    r.g = -r.g; r.on = null; r.hold = false; r.vx = r.g * W * 0.6; SND.play("sprung", { vol: r.byCpu ? .5 : 1 });
  }
  function worldY() { return scroll + (H - RY); }               // Weltposition von Blaus Stammplatz
  function home(s) { return scroll + H * (1 - HOME[s]); }         // Stammplatz eines Läufers in der Welt
  /* Läufer aus einem festen Rechteck (Welt) herausschieben */
  function block(r, x0, x1, y0, y1) {
    var nx = Math.max(x0, Math.min(r.x, x1)), ny = Math.max(y0, Math.min(r.wy, y1)), dx = r.x - nx, dy = r.wy - ny;
    if (dx * dx + dy * dy >= RR * RR) { return; }
    if (r.wy < y0 && r.x > x0 - RR * 0.4 && r.x < x1 + RR * 0.4) { r.wy = y0 - RR; r.blocked = 0.15; return; }   // von unten: aufgehalten
    r.hold = (r.x < (x0 + x1) / 2) === (r.g > 0);               // liegt seitlich an: hat Halt
    if (r.x < (x0 + x1) / 2) { r.x = x0 - RR; if (r.vx > 0) { r.vx = 0; } } else { r.x = x1 + RR; if (r.vx < 0) { r.vx = 0; } }
  }
  function step(dt) {
    if (!playing || !Duell.live()) { return false; }
    var s, r, y, k;
    tRound += dt;
    v = H * (0.45 + Math.min(0.85, tRound * 0.02));
    scroll += v * dt;
    if (built < scroll + H * 2.5) { build(scroll + H * 3); }
    if (Duell.cpu()) { cpu(dt); }
    for (s = 0; s < 2; s++) {
      r = runners[s];
      if (r.dead) { continue; }
      // vorwärts: mit dem Bild, und wer zurückgefallen ist, holt etwas schneller wieder auf
      var hy = home(s), behind = hy - r.wy;
      r.wy += v * (1 + Math.min(0.6, Math.max(0, behind) / (H * 0.25))) * dt;
      if (r.wy > hy) { r.wy = hy; }
      y = r.wy;
      if (r.on && !solid(r.on, y)) { r.on = null; }           // Wand hört auf: weiter in Schwerkraftrichtung
      if (!r.on) {
        var x0 = r.x;
        r.vx += r.g * GX * dt; r.x += r.vx * dt; r.spin += dt * 10 * r.g;
        // Landung auf der ersten festen Fläche in Flugrichtung
        var cand = r.g > 0 ? ["PL", "R"] : ["PR", "L"], i;
        for (i = 0; i < cand.length; i++) {
          var sx = surfaceX(cand[i]), edge = r.g > 0 ? sx - RR : sx + RR;
          if (!solid(cand[i], y)) { continue; }
          if (r.g > 0 ? (x0 <= edge + 0.01 && r.x >= edge) : (x0 >= edge - 0.01 && r.x <= edge)) { r.x = edge; r.vx = 0; r.on = cand[i]; r.spin = 0; break; }
        }
        if (r.x < -RR * 2 || r.x > W + RR * 2) { r.dead = true; why[s] = "Durch die Lücke gefallen"; continue; }
      }
      // Kisten und Pfeilerenden sind fest: von unten halten sie auf, von der Seite stoppen sie den Flug
      r.hold = false;
      for (k = 0; k < crates.length; k++) {
        var c = crates[k];
        if (c.y > r.wy + CS * 2 || c.y + CS < r.wy - CS * 2) { continue; }
        if (c.s.charAt(0) === "P" && !pillarAt(c.y)) { continue; }
        var cx0 = c.s === "L" || c.s === "PR" ? surfaceX(c.s) : surfaceX(c.s) - CS;
        block(r, cx0, cx0 + CS, c.y, c.y + CS);
      }
      var p = pillarAt(r.wy + RR) || pillarAt(r.wy - RR);
      if (p && !(r.on === "PL" || r.on === "PR")) { block(r, W / 2 - PW / 2, W / 2 + PW / 2, p[0], p[1]); }
      if (home(s) - r.wy > H * BACK) { r.dead = true; why[s] = "Aus dem Bild geschoben"; }
    }
    if (crates.length && crates[0].y < scroll - CS * 2) { crates.shift(); }
    if (runners[0].dead || runners[1].dead) {
      playing = false;
      if (runners[0].dead && runners[1].dead) { Duell.none("Beide verunglückt"); }
      else { var l = runners[0].dead ? 0 : 1; Duell.point(1 - l, "Überlebt!", why[l]); }
      return false;
    }
  }

  /* ---------- Gerät ---------- */
  /* Gefahr auf Fläche s zwischen Welt-y a und b? */
  function danger(s, a, b) {
    var k, c, sy;
    for (sy = a; sy <= b; sy += RR) { if (!solid(s, sy)) { return true; } }
    for (k = 0; k < crates.length; k++) { c = crates[k]; if (c.s === s && c.y + CS > a - RR && c.y < b + RR) { return true; } }
    return false;
  }
  function opposite(r) {                                       // Fläche, auf der ein Umdrehen landen würde
    if (r.g < 0) { return pillarAt(r.wy) && r.x > W / 2 ? "PL" : "R"; }
    return pillarAt(r.wy) && r.x < W / 2 ? "PR" : "L";
  }
  /* erste gefährliche Stelle auf Fläche s zwischen Welt-y a und b (Lücke oder Kiste), sonst -1 */
  function hazardY(s, a, b) {
    var k, c, sy, best = -1;
    for (sy = a; sy <= b; sy += RR * 0.5) { if (!solid(s, sy)) { best = sy; break; } }
    for (k = 0; k < crates.length; k++) {
      c = crates[k];
      if (c.s === s && c.y + CS > a && c.y < b && (best < 0 || c.y < best)) { best = Math.max(a, c.y - RR); }
    }
    return best;
  }
  /* Je Hindernis wählt das Gerät einmal, wie knapp es reagiert; zu knapp heißt: zu spät. */
  function cpu(dt) {
    var r = runners[1], L = AI[cfg.level] || AI.mid, y = r.wy;
    if (r.dead || !r.on) { return; }
    cpuT -= dt;
    if (cpuT > 0) { return; }
    cpuT = L.think;
    var hy = hazardY(r.on, y, y + v * 0.9);
    if (hy < 0) { r.plan = null; return; }
    if (!r.plan || Math.abs(r.plan.hy - hy) > CS) { r.plan = { hy: hy, lead: L.lead[0] + Math.random() * (L.lead[1] - L.lead[0]) }; }
    if ((hy - y) / v > r.plan.lead) { return; }
    var cross = Math.sqrt(2 * Math.abs(XR - XL) / GX), there = opposite(r);
    // drüben gefährlich, wenn dort beim Ankommen (nicht schon im Flug) eine Lücke oder Kiste ist: lieber noch warten
    if (danger(there, y + v * (cross - 0.1), y + v * (cross + 0.3)) && Math.random() > L.err) { return; }
    r.byCpu = true; flip(1); r.byCpu = false; r.plan = null;
  }

  /* ---------- Zeichnen ---------- */
  function sy(wy) { return H - (wy - scroll); }                // Welt → Bildschirm
  function wallRects(side) {
    var c = A.ctx, x = side === "L" ? 0 : XR, wd = side === "L" ? XL : W - XR, top = scroll + H, a = scroll, g = walls[side], i, segs = [[a, top]];
    for (i = 0; i < g.length; i++) {
      var out = [], j;
      for (j = 0; j < segs.length; j++) {
        var s0 = segs[j][0], s1 = segs[j][1];
        if (g[i][1] <= s0 || g[i][0] >= s1) { out.push(segs[j]); continue; }
        if (g[i][0] > s0) { out.push([s0, g[i][0]]); }
        if (g[i][1] < s1) { out.push([g[i][1], s1]); }
      }
      segs = out;
    }
    for (i = 0; i < segs.length; i++) {
      var y0 = sy(segs[i][1]), y1 = sy(segs[i][0]);
      c.fillStyle = "#475073"; c.fillRect(x, y0, wd, y1 - y0);
      c.fillStyle = "#6a75a3"; c.fillRect(side === "L" ? XL - wd * 0.28 : XR, y0, wd * 0.28, y1 - y0);
      c.strokeStyle = "#111"; c.lineWidth = 3; c.beginPath(); c.moveTo(side === "L" ? XL : XR, y0); c.lineTo(side === "L" ? XL : XR, y1); c.stroke();
    }
  }
  function runner(r, col) {
    var c = A.ctx, y = sy(r.wy);
    c.save(); c.translate(r.x, y);
    c.rotate(r.on || r.hold ? (r.g < 0 ? Math.PI / 2 : -Math.PI / 2) : r.spin);
    c.fillStyle = r.dead ? "#666" : "#2b2f3a"; c.strokeStyle = "#111"; c.lineWidth = RR * 0.15;
    c.beginPath(); c.arc(0, 0, RR, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = col; c.fillRect(-RR * 1.05, -RR * 0.35, RR * 2.1, RR * 0.32);          // Stirnband
    c.fillRect(-RR * 1.5, -RR * 0.5, RR * 0.6, RR * 0.22);
    c.fillStyle = "#fff"; c.beginPath(); c.arc(RR * 0.35, -RR * 0.05, RR * 0.22, 0, Math.PI * 2); c.arc(-RR * 0.2, -RR * 0.05, RR * 0.22, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#111"; c.beginPath(); c.arc(RR * 0.38, -RR * 0.02, RR * 0.1, 0, Math.PI * 2); c.arc(-RR * 0.17, -RR * 0.02, RR * 0.1, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#f4b400"; c.beginPath(); c.moveTo(-RR * 0.5, RR * 0.85); c.lineTo(0, RR * 1.25); c.lineTo(RR * 0.5, RR * 0.85); c.fill();   // Füße zur Wand
    c.restore();
  }
  function draw() {
    var c = A.ctx, i, k;
    if (!c) { return; }
    var gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#6fb8f6"); gr.addColorStop(1, "#a9d6fb"); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.fillStyle = "rgba(255,255,255,.18)";                       // Sterne/Planeten im Hintergrund (Parallaxe)
    for (i = 0; i < 6; i++) { var py = ((i * 0.37 * H + scroll * 0.25) % (H * 1.3)) - H * 0.15; c.beginPath(); c.arc(W * (0.2 + 0.13 * i), py, W * 0.02 * (1 + i % 3), 0, Math.PI * 2); c.fill(); }
    wallRects("L"); wallRects("R");
    for (i = 0; i < pillars.length; i++) {
      var p0 = sy(pillars[i][1]), p1 = sy(pillars[i][0]);
      if (p1 < 0 || p0 > H) { continue; }
      c.fillStyle = "#475073"; c.fillRect(W / 2 - PW / 2, p0, PW, p1 - p0); c.strokeStyle = "#111"; c.lineWidth = 3; c.strokeRect(W / 2 - PW / 2, p0, PW, p1 - p0);
    }
    for (k = 0; k < crates.length; k++) {
      var cr = crates[k], yy = sy(cr.y + CS);
      if (yy > H || yy < -CS) { continue; }
      if (cr.s.charAt(0) === "P" && !pillarAt(cr.y)) { continue; }
      var cx = cr.s === "L" || cr.s === "PR" ? surfaceX(cr.s) : surfaceX(cr.s) - CS;
      c.fillStyle = "#a6574a"; c.fillRect(cx, yy, CS, CS); c.strokeStyle = "#111"; c.lineWidth = 3; c.strokeRect(cx, yy, CS, CS);
      c.strokeStyle = "#7d3d33"; c.lineWidth = 2; c.beginPath(); c.moveTo(cx + CS * 0.15, yy + CS * 0.85); c.lineTo(cx + CS * 0.85, yy + CS * 0.15); c.stroke();
    }
    for (i = 0; i < runners.length; i++) { runner(runners[i], Duell.colors[i]); }
    if (!playing && runners.length && !runners[0].dead && !runners[1].dead) {
      c.fillStyle = "rgba(0,0,0,.45)"; c.font = "600 " + Math.round(Math.min(W, H) * 0.042) + "px sans-serif"; c.textAlign = "center";
      c.fillText("Tippen = Schwerkraft umdrehen", W / 2, H * 0.82);
    }
  }

  Duell.init({
    game: "gravityrun", title: "Gravity Run", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; A.bind(); reset(); playing = false; A.loop(step, draw); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; A.halt(); }
  });
  w.__gr = { hazardY: hazardY, home: home, opposite: function (s) { return opposite(runners[s]); }, s: function () { return { runners: runners, playing: playing, t: tRound, y: worldY(), v: v, W: W, XL: XL, XR: XR }; }, flip: flip, danger: danger, solid: solid };
})(window, document);
