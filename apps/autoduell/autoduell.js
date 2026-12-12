/* edding – Auto-Duell. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Seitenansicht einer kleinen Arena (gedreht: das Handy liegt zwischen den Spielern, der Boden ist rechts).
   Jeder hat zwei Knöpfe: nach oben und nach unten fahren. In der Luft kippen dieselben Knöpfe das Auto (vor- oder zurück).
   Wer den Kopf des anderen Fahrers trifft, gewinnt die Runde. Wer auf dem Dach landet oder ins langsam steigende
   Wasser gerät, verliert. Mehrere Arenen, gegen das Gerät in drei Stufen. */
(function (w, d) {
  "use strict";
  /* Arenen in Welt-Anteilen: x 0..1 entlang der Arena (auf dem Bildschirm von unten nach oben), y 0..1 von oben nach unten */
  var ARENAS = {
    huegel: { name: "Hügel", ground: [[0, 0.62], [0.08, 0.66], [0.2, 0.74], [0.32, 0.66], [0.42, 0.72], [0.5, 0.68], [0.58, 0.72], [0.68, 0.66], [0.8, 0.74], [0.92, 0.66], [1, 0.62]],
      planks: [[[0.25, 0.28], [0.42, 0.33]], [[0.58, 0.33], [0.75, 0.28]]] },
    grube: { name: "Grube", ground: [[0, 0.30], [0.12, 0.34], [0.22, 0.62], [0.34, 0.76], [0.5, 0.79], [0.66, 0.76], [0.78, 0.62], [0.88, 0.34], [1, 0.30]],
      planks: [[[0.43, 0.42], [0.57, 0.42]]] },
    stufen: { name: "Stufen", ground: [[0, 0.56], [0.2, 0.56], [0.24, 0.7], [0.4, 0.7], [0.44, 0.78], [0.56, 0.78], [0.6, 0.7], [0.76, 0.7], [0.8, 0.56], [1, 0.56]],
      planks: [[[0.3, 0.38], [0.45, 0.46]], [[0.55, 0.46], [0.7, 0.38]]] }
  };
  var AI = { easy: { react: 0.35, aim: 0.5, air: 0.4 }, mid: { react: 0.18, aim: 0.8, air: 0.75 }, hard: { react: 0.07, aim: 1, air: 1 } };
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, WW = 1, WH = 1, segs = [], cars = [], btn = [[false, false], [false, false]], ptr = {}, loopId = 0, lastT = 0, playing = false;
  var water = 0, tRound = 0, arenaKey = "huegel", CL = 40, CH = 14, G = 900, dead = [false, false], ai = { t: 0, dir: 0 };
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  /* ---------- Welt ---------- */
  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    WW = H; WH = W;                                  // Welt liegt quer
    CL = WW * 0.082; CH = CL * 0.34; G = WH * 2.0;
    buildArena();
  }
  function buildArena() {
    var A = ARENAS[arenaKey], g = A.ground, i, k;
    segs = [];
    for (i = 0; i < g.length - 1; i++) { segs.push(seg(g[i][0] * WW, g[i][1] * WH, g[i + 1][0] * WW, g[i + 1][1] * WH)); }
    segs.push(seg(0, -WH, 0, WH * 2)); segs.push(seg(WW, WH * 2, WW, -WH));          // Wände
    segs.push(seg(WW, -2, 0, -2));                                                    // Decke
    for (k = 0; k < A.planks.length; k++) {
      var p = A.planks[k], ax = p[0][0] * WW, ay = p[0][1] * WH, bx = p[1][0] * WW, by = p[1][1] * WH;
      segs.push(seg(ax, ay, bx, by)); segs.push(seg(bx, by, ax, ay));
    }
  }
  function seg(ax, ay, bx, by) { return { ax: ax, ay: ay, bx: bx, by: by }; }
  function groundY(x) {
    var g = ARENAS[arenaKey].ground, i;
    for (i = 0; i < g.length - 1; i++) {
      if (x >= g[i][0] * WW && x <= g[i + 1][0] * WW) { var f = (x - g[i][0] * WW) / ((g[i + 1][0] - g[i][0]) * WW); return (g[i][1] + (g[i + 1][1] - g[i][1]) * f) * WH; }
    }
    return WH;
  }

  /* ---------- Auto: Starrkörper aus Kreisen (Räder, Karosserie, Kopf) ---------- */
  function makeCar(s) {
    var x = s === 0 ? WW * 0.16 : WW * 0.84, dir = s === 0 ? 1 : -1;
    return { x: x, y: groundY(x) - CH * 2.2, vx: 0, vy: 0, a: 0, va: 0, dir: dir, m: 1, I: CL * CL * 0.09, ground: 0 };
  }
  /* Kreise eines Autos in lokalen Koordinaten: [x, y, r, art] (art: 0 Rad, 1 Karosserie, 2 Kopf) */
  function parts(c) {
    var L = CL, h = CH, dr = c.dir;
    return [[0.34 * L * dr, 0.38 * h, h * 0.62, 0], [-0.34 * L * dr, 0.38 * h, h * 0.62, 0],
      [0.18 * L * dr, -0.1 * h, h * 0.55, 1], [-0.12 * L * dr, -0.1 * h, h * 0.55, 1], [0.42 * L * dr, -0.05 * h, h * 0.42, 1], [-0.42 * L * dr, -0.05 * h, h * 0.42, 1],
      [-0.06 * L * dr, -0.95 * h, h * 0.5, 2]];
  }
  function world(c, p) { var cs = Math.cos(c.a), sn = Math.sin(c.a); return [c.x + p[0] * cs - p[1] * sn, c.y + p[0] * sn + p[1] * cs]; }
  /* Stoß an einem Kontaktpunkt (rx, ry relativ zum Schwerpunkt) entlang n, mit Reibung */
  function impulse(c, rx, ry, nx, ny, e, mu, other) {
    var vpx = c.vx - c.va * ry, vpy = c.vy + c.va * rx, vn, rn, jn, tx = -ny, ty = nx, vt, rt, jt;
    if (other) { vpx -= other.v[0]; vpy -= other.v[1]; }
    vn = vpx * nx + vpy * ny;
    if (vn >= 0) { return 0; }
    rn = rx * ny - ry * nx;
    jn = -(1 + e) * vn / (1 / c.m + rn * rn / c.I + (other ? 1 / other.m : 0));
    c.vx += jn * nx / c.m; c.vy += jn * ny / c.m; c.va += rn * jn / c.I;
    vt = vpx * tx + vpy * ty; rt = rx * ty - ry * tx;
    jt = -vt / (1 / c.m + rt * rt / c.I);
    if (jt > mu * jn) { jt = mu * jn; } if (jt < -mu * jn) { jt = -mu * jn; }
    c.vx += jt * tx / c.m; c.vy += jt * ty / c.m; c.va += rt * jt / c.I;
    return jn;
  }
  function collideGround(c, s) {
    var ps = parts(c), i, k, p, q, sg, dx, dy, l, t, cx, cy, dd, dist, nx, ny, pen, wheels = 0;
    for (i = 0; i < ps.length; i++) {
      p = ps[i]; q = world(c, p);
      for (k = 0; k < segs.length; k++) {
        sg = segs[k]; dx = sg.bx - sg.ax; dy = sg.by - sg.ay; l = dx * dx + dy * dy;
        t = Math.max(0, Math.min(1, ((q[0] - sg.ax) * dx + (q[1] - sg.ay) * dy) / l));
        cx = sg.ax + dx * t; cy = sg.ay + dy * t; dd = (q[0] - cx) * (q[0] - cx) + (q[1] - cy) * (q[1] - cy);
        if (dd >= p[2] * p[2]) { continue; }
        dist = Math.sqrt(dd) || 0.001; nx = (q[0] - cx) / dist; ny = (q[1] - cy) / dist;
        // nur von der „Oberseite“ eines Segments (links der Richtung) abprallen
        if ((-dy) * nx + dx * ny > 0 && t > 0 && t < 1) { continue; }
        pen = p[2] - dist;
        c.x += nx * pen * 0.85; c.y += ny * pen * 0.85;
        impulse(c, q[0] - c.x, q[1] - c.y, nx, ny, p[3] === 0 ? 0.22 : 0.12, p[3] === 0 ? 0.04 : 0.5);   // Räder rollen und federn
        if (p[3] === 2 && playing && !dead[s] && tRound > 0.6) { kill(s, "Aufs Dach gefallen"); }
        if (p[3] === 0) { wheels++; c.gn = [nx, ny]; }
      }
    }
    c.ground = wheels;
  }
  function collideCars() {
    var A = cars[0], B = cars[1], pa = parts(A), pb = parts(B), i, j, qa, qb, dx, dy, dd, r, dist, nx, ny, pen;
    for (i = 0; i < pa.length; i++) {
      qa = world(A, pa[i]);
      for (j = 0; j < pb.length; j++) {
        qb = world(B, pb[j]); dx = qb[0] - qa[0]; dy = qb[1] - qa[1]; dd = dx * dx + dy * dy; r = pa[i][2] + pb[j][2];
        if (dd >= r * r) { continue; }
        // Kopftreffer: wer mit Rad oder Karosserie den Kopf des anderen berührt, gewinnt
        if (playing && tRound > 0.4) {
          if (pa[i][3] === 2 && pb[j][3] !== 2 && !dead[0]) { kill(0, "Kopftreffer!"); }
          if (pb[j][3] === 2 && pa[i][3] !== 2 && !dead[1]) { kill(1, "Kopftreffer!"); }
        }
        dist = Math.sqrt(dd) || 0.001; nx = dx / dist; ny = dy / dist; pen = r - dist;
        A.x -= nx * pen * 0.5; A.y -= ny * pen * 0.5; B.x += nx * pen * 0.5; B.y += ny * pen * 0.5;
        // Stoß zwischen beiden Autos (vereinfacht: Punktgeschwindigkeiten, gleiche Massen)
        var rax = qa[0] - A.x, ray = qa[1] - A.y, rbx = qb[0] - B.x, rby = qb[1] - B.y;
        var vax = A.vx - A.va * ray, vay = A.vy + A.va * rax, vbx = B.vx - B.va * rby, vby = B.vy + B.va * rbx;
        var vn = (vbx - vax) * nx + (vby - vay) * ny;
        if (vn < 0) {
          var rna = rax * ny - ray * nx, rnb = rbx * ny - rby * nx, jn = -1.3 * vn / (2 + rna * rna / A.I + rnb * rnb / B.I);
          A.vx -= jn * nx; A.vy -= jn * ny; A.va -= rna * jn / A.I; B.vx += jn * nx; B.vy += jn * ny; B.va += rnb * jn / B.I;
        }
      }
    }
  }
  function kill(s, why) {
    if (dead[s]) { return; }
    dead[s] = why;
    // kurz warten, ob der andere im selben Moment auch verliert
    setTimeout(function () {
      if (!playing) { return; }
      playing = false;
      if (dead[0] && dead[1]) { Duell.none("Beide erwischt"); }
      else { var l = dead[0] ? 0 : 1; Duell.point(1 - l, "Gewonnen!", dead[l]); }
    }, 120);
  }
  function drive(c, s, dt) {
    var up = btn[s][0], dn = btn[s][1], want = up ? 1 : dn ? -1 : 0;           // +1 = Richtung Bildschirm oben = Welt +x
    if (!want) { return; }
    if (c.ground) {
      var nx = c.gn[0], ny = c.gn[1], tx = -ny, ty = nx;
      if (tx * want < 0) { tx = -tx; ty = -ty; }
      var F = G * 1.9 * Math.min(2, c.ground) / 2;
      c.vx += tx * F * dt; c.vy += ty * F * dt;
      c.va += -want * CH * F / c.I * dt * 0.45;                         // Antrieb unten am Rad hebt die Front (Wheelie)
      var vmax = WW * 1.05, v = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
      if (v > vmax) { c.vx *= vmax / v; c.vy *= vmax / v; }
    } else {
      c.va += -want * 18 * dt;                                         // in der Luft mit den Pfeilen kippen
      if (c.va > 8) { c.va = 8; } if (c.va < -8) { c.va = -8; }
    }
  }
  /* ---------- Gerät ---------- */
  function cpu(dt) {
    var me = cars[1], op = cars[0], p = AI[cfg.level];
    ai.t -= dt;
    if (ai.t > 0) { return; }
    ai.t = p.react * (0.6 + Math.random() * 0.8);
    var b = [false, false], dx = op.x - me.x, ang = norm(me.a);
    if (!me.ground) {
      // in der Luft gerade ausrichten (Stufe bestimmt, wie gut)
      if (Math.random() < p.air && Math.abs(ang) > 0.25) { if (ang > 0) { b[0] = true; } else { b[1] = true; } }
    } else if (water < me.y + CL * 1.5 && Math.random() < 0.6) {
      // Wasser kommt: zur höheren Seite
      var lx = me.x - CL, rx = me.x + CL;
      if (groundY(rx) < groundY(lx)) { b[0] = true; } else { b[1] = true; }
    } else {
      var close = Math.abs(dx) < CL * 2.2;
      if (close && Math.random() > p.aim) { if (dx > 0) { b[1] = true; } else { b[0] = true; } }   // ausweichen
      else if (close && Math.random() < 0.25) { if (dx > 0) { b[1] = true; } else { b[0] = true; } }   // Anlauf nehmen
      else { if (dx > 0) { b[0] = true; } else { b[1] = true; } }
    }
    btn[1] = b;
  }
  function norm(a) { while (a > Math.PI) { a -= 2 * Math.PI; } while (a < -Math.PI) { a += 2 * Math.PI; } return a; }

  /* ---------- Ablauf ---------- */
  function step(dt) {
    var s, c;
    tRound += dt;
    if (tRound > 6) { water -= WH * 0.022 * dt; }                    // nach 6 s steigt das Wasser langsam
    if (Duell.cpu()) { cpu(dt); }
    for (s = 0; s < 2; s++) {
      c = cars[s];
      c.vy += G * dt;
      drive(c, s, dt);
      c.vx *= c.ground ? 0.9992 : 0.9998; c.va *= c.ground ? 0.995 : 0.9985;
      c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt;
      collideGround(c, s);
      if (c.y > water && playing) { kill(s, "Ins Wasser gefallen"); }
    }
    collideCars();
  }
  function reset() {
    var keys = cfg.opt.a === "zufall" ? ["huegel", "grube", "stufen"] : [cfg.opt.a];
    arenaKey = keys[rnd(keys.length)];
    buildArena();
    cars = [makeCar(0), makeCar(1)];
    water = WH * 1.08; tRound = 0; dead = [false, false]; ai = { t: 0.5, dir: 0 };
    btn = [[false, false], [false, false]];
  }

  /* ---------- Eingabe: je Spieler zwei Knöpfe am Bildschirmrand (Boden-Seite) ---------- */
  function buttons() {
    var r = Math.min(W * 0.1, H * 0.06), x = W - r * 1.35;
    return [[{ x: x, y: H * 0.77, r: r, s: 0, k: 0 }, { x: x, y: H * 0.9, r: r, s: 0, k: 1 }],
      [{ x: x, y: H * 0.1, r: r, s: 1, k: 0 }, { x: x, y: H * 0.23, r: r, s: 1, k: 1 }]];
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    function hit(e) {
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, B = buttons(), s, k, b;
      for (s = 0; s < 2; s++) { for (k = 0; k < 2; k++) { b = B[s][k]; if ((x - b.x) * (x - b.x) + (y - b.y) * (y - b.y) < b.r * b.r * 1.7) { return b; } } }
      return null;
    }
    function sync() { var s; if (!Duell.cpu()) { btn[1] = [false, false]; } btn[0] = [false, false]; for (s in ptr) { if (ptr.hasOwnProperty(s)) { btn[ptr[s].s][ptr[s].k] = true; } } }
    function down(id, e) { var b = hit(e); if (!b || (b.s === 1 && Duell.cpu())) { return; } ptr[id] = b; sync(); }
    function move(id, e) { if (ptr[id] === undefined) { return; } var b = hit(e); if (b && b.s === ptr[id].s) { ptr[id] = b; sync(); } }
    function up(id) { delete ptr[id]; sync(); }
    if (w.PointerEvent) {
      cv.addEventListener("pointerdown", function (e) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} down(e.pointerId, e); }, false);
      cv.addEventListener("pointermove", function (e) { move(e.pointerId, e); }, false);
      cv.addEventListener("pointerup", function (e) { up(e.pointerId); }, false);
      cv.addEventListener("pointercancel", function (e) { up(e.pointerId); }, false);
    } else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
      cv.addEventListener("touchend", function (e) { for (var i = 0; i < e.changedTouches.length; i++) { up(e.changedTouches[i].identifier); } }, false);
      cv.addEventListener("mousedown", function (e) { down("m", e); }, false);
      w.addEventListener("mouseup", function () { up("m"); }, false);
    }
  }
  var keys = {};
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas()) { return; }
    keys[e.keyCode] = true; keyBtn(); if (e.keyCode >= 37 && e.keyCode <= 40 && e.preventDefault) { e.preventDefault(); }
  }, false);
  d.addEventListener("keyup", function (e) { delete keys[e.keyCode]; keyBtn(); }, false);
  function keyBtn() {
    var any = false, k;
    for (k in ptr) { if (ptr.hasOwnProperty(k)) { any = true; } }
    if (any) { return; }
    btn[0] = [!!keys[38], !!keys[40]];
    if (!Duell.cpu()) { btn[1] = [!!keys[87], !!keys[83]]; }
  }

  /* ---------- Zeichnen ---------- */
  function draw() {
    var C = Duell.colors, i, A = ARENAS[arenaKey], g = A.ground;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#3d4250"; ctx.fillRect(0, 0, W, H);
    // Welt: x nach oben, y nach rechts
    ctx.save(); ctx.setTransform(0, -dpr, dpr, 0, 0, H * dpr);
    // Himmel und Stadt im Hintergrund
    var sky = ctx.createLinearGradient(0, 0, 0, WH); sky.addColorStop(0, "#f7c9c0"); sky.addColorStop(1, "#d79fb0");
    ctx.fillStyle = sky; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(WW, 0); ctx.lineTo(WW, WH); ctx.lineTo(0, WH); ctx.fill();
    ctx.fillStyle = "rgba(150,90,130,.35)";
    for (i = 0; i < 9; i++) { var bx = WW * (0.06 + i * 0.105), bh = WH * (0.18 + ((i * 37) % 23) / 100); ctx.fillRect(bx, WH * 0.75 - bh, WW * 0.07, bh); }
    ctx.fillStyle = "rgba(255,220,190,.5)"; ctx.fillRect(WW * 0.46, WH * 0.3, WW * 0.06, WH * 0.2);
    // Boden
    ctx.beginPath(); ctx.moveTo(-5, WH * 2);
    for (i = 0; i < g.length; i++) { ctx.lineTo(g[i][0] * WW, g[i][1] * WH); }
    ctx.lineTo(WW + 5, WH * 2); ctx.closePath();
    ctx.fillStyle = "#3d4250"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "#111"; ctx.stroke();
    // Bretter
    ctx.lineCap = "round";
    for (i = 0; i < A.planks.length; i++) {
      var p = A.planks[i];
      ctx.strokeStyle = "#111"; ctx.lineWidth = CH * 0.95; line(p);
      ctx.strokeStyle = "#a55c3e"; ctx.lineWidth = CH * 0.7; line(p);
    }
    // Autos
    for (i = 0; i < 2; i++) { if (cars[i]) { carDraw(cars[i], C[i], dead[i]); } }
    // Wasser
    if (water < WH * 1.05) {
      ctx.fillStyle = "rgba(20,120,230,.85)"; ctx.beginPath(); ctx.moveTo(0, WH * 2);
      for (i = 0; i <= 40; i++) { ctx.lineTo(WW * i / 40, water + Math.sin(i * 1.3 + tRound * 4) * 4); }
      ctx.lineTo(WW, WH * 2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Knöpfe (Bildschirm-Koordinaten)
    var B = buttons(), s, k;
    for (s = 0; s < 2; s++) {
      if (s === 1 && Duell.cpu()) { continue; }
      for (k = 0; k < 2; k++) {
        var b = B[s][k];
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fillStyle = "#111"; ctx.fill();
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.86, 0, 7); ctx.fillStyle = btn[s][k] ? "#fff" : C[s]; ctx.fill();
        ctx.strokeStyle = "#111"; ctx.lineWidth = b.r * 0.18; ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.beginPath();
        if (k === 0) { ctx.moveTo(b.x - b.r * 0.35, b.y + b.r * 0.15); ctx.lineTo(b.x, b.y - b.r * 0.2); ctx.lineTo(b.x + b.r * 0.35, b.y + b.r * 0.15); }
        else { ctx.moveTo(b.x - b.r * 0.35, b.y - b.r * 0.15); ctx.lineTo(b.x, b.y + b.r * 0.2); ctx.lineTo(b.x + b.r * 0.35, b.y - b.r * 0.15); }
        ctx.stroke();
      }
    }
    // Arena-Name kurz am Rundenanfang
    if (tRound < 1.5 && playing) {
      ctx.save(); ctx.translate(W * 0.35, H / 2); ctx.rotate(-Math.PI / 2);
      ctx.font = "800 22px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillText(A.name, 0, 0); ctx.restore();
    }
  }
  function line(p) { ctx.beginPath(); ctx.moveTo(p[0][0] * WW, p[0][1] * WH); ctx.lineTo(p[1][0] * WW, p[1][1] * WH); ctx.stroke(); }
  function carDraw(c, col, isDead) {
    var ps = parts(c), i;
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
    var L = CL, h = CH, dr = c.dir;
    // Karosserie
    ctx.fillStyle = "#111"; rr(-L * 0.52, -h * 0.62, L * 1.04, h * 1.0, h * 0.45); ctx.fill();
    ctx.fillStyle = col; rr(-L * 0.48, -h * 0.55, L * 0.96, h * 0.84, h * 0.38); ctx.fill();
    ctx.fillStyle = "#f2b822"; ctx.fillRect(-L * 0.4, -h * 0.18, L * 0.8, h * 0.12);
    // Fahrer
    var hd = ps[6];
    ctx.strokeStyle = "#111"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hd[0], hd[1] + hd[2]); ctx.lineTo(hd[0] + 0.04 * L * dr, -h * 0.45); ctx.stroke();
    ctx.beginPath(); ctx.arc(hd[0], hd[1], hd[2], 0, 7); ctx.fillStyle = isDead ? "#fff" : col; ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillRect(hd[0] + hd[2] * 0.1 * dr - (dr < 0 ? hd[2] * 0.8 : 0), hd[1] - hd[2] * 0.25, hd[2] * 0.8, hd[2] * 0.4);
    // Räder
    for (i = 0; i < 2; i++) {
      var p = ps[i];
      ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, 7); ctx.fillStyle = "#1b1b22"; ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1], p[2] * 0.5, 0, 7); ctx.fillStyle = col; ctx.fill();
    }
    ctx.restore();
  }
  function rr(x, y, w2, h2, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w2 - r, y); ctx.quadraticCurveTo(x + w2, y, x + w2, y + r); ctx.lineTo(x + w2, y + h2 - r);
    ctx.quadraticCurveTo(x + w2, y + h2, x + w2 - r, y + h2); ctx.lineTo(x + r, y + h2); ctx.quadraticCurveTo(x, y + h2, x, y + h2 - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live() && cars.length) { var n = Math.ceil(dt / 0.004), k; for (k = 0; k < n; k++) { step(dt / n); } }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  Duell.init({
    game: "autoduell", title: "Auto-Duell", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "a", label: "Arena", values: [["zufall", "Zufall"], ["huegel", "Hügel"], ["grube", "Grube"], ["stufen", "Stufen"]], def: "zufall" }],
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); reset(); playing = false; loop(); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__ad = { k: function (s, vx, vy) { cars[s].vx = vx; cars[s].vy = vy; }, s: function () { return { cars: cars.map(function (c) { return [Math.round(c.x), Math.round(c.y), +c.a.toFixed(2), c.ground]; }), water: Math.round(water), dead: dead, t: +tRound.toFixed(1) }; } };
})(window, document);
