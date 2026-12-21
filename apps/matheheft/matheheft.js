/* edding – Matheheft-Jagd. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/matheheft/matheheft.js). Braucht common.js, einzel.js, rangliste.js.

   Du bist ein Tintenklecks und sammelst alle Tintentropfen im Labyrinth auf dem Karopapier eines Mathehefts. Vier Radiergummis jagen dich:
     Rubbel  jagt dich direkt.
     Krümel  läuft Streife und jagt dich nur, wenn er dich im selben Gang sieht (dann ein paar Sekunden lang).
     Fussel  wählt an Kreuzungen meist zufällig, wird aber mit jedem Level zielstrebiger.
     Schmier kommt erst aus dem Federmäppchen, wenn ein Drittel der Tropfen eingesammelt ist.
   Tintenfass: die Radierer sind eine Weile verschmiert und fliehen; wer erwischt wird, fliegt zurück ins
   Federmäppchen (200, 400, 800, 1600 Punkte). Zweimal pro Level gibt es eine Büroklammer als Bonus.
   3 Leben, ein Extraleben bei 10.000 Punkten, endlos über die Level; 4 Labyrinthe reihum.

   Labyrinth: linke Hälfte (Spalten 0–9), die rechte wird gespiegelt. # Wand, . Tropfen, o Tintenfass,
   Leerzeichen = Weg ohne Tropfen, P = Start des Kleckses, - = Tür, H = Federmäppchen innen.
   Eine Zeile, die am Rand offen ist, ist ein Tunnel auf die andere Seite. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, COLS = 19, ROWS = 21;
  var MAZES = [
    ["##########", "#....#....", "#o##.#.##.", "#.........", "#.##.###.#", "#....#...#", "####.#.#.#", "####......", "####.#.##-", "####.#.#HH", "    ...#HH", "####.#.#HH", "####.#.###", "#.........", "#.##.###.#", "#o.#.....P", "##.#.#.###", "#....#...#", "#.######.#", "#.........", "##########"],
    ["##########", "#.........", "#.###.###.", "#o###.###.", "#.........", "##.##.#.##", "  ........", "##.##.### ", "#......##-", "#.####.#HH", "#.#....#HH", "#.#.##.#HH", "#...##.###", "###......P", "#...####.#", "#o#......#", "#.#.####.#", "#........#", "#.#####.##", "#.........", "##########"],
    ["##########", "#...#.....", "#.#.#.###.", "#o#...#...", "#.###.#.##", "#.....#...", "###.#.###.", "#...#.....", "#.###.###-", "#...#.##HH", "###.#.##HH", "#.....##HH", "#.###.####", "#...#....P", "###.#.##.#", "##.o..#...", "  .##.#.##", "#.#.......", "#.#.###.#.", "#.........", "##########"],
    ["##########", "#o.......#", "#.##.###.#", "  ##.....#", "#.##.#.#.#", "#....#.#..", "#.####.#.#", "#......#..", "###.#.###-", "#...#.##HH", "#.###.##HH", "#.....##HH", "#.#.#.####", "#.#.#....P", "#...#.##.#", "###.#..#..", "#...##.#.#", "#.#....#.#", "#.#.##.#.#", "#o.......#", "##########"]
  ];
  /* Stiftfarbe der Wände je Labyrinth: [hell, dunkel] */
  var PEN = [["#1e5fc4", "#6fa8ff"], ["#1f8a55", "#5fd39a"], ["#7a3db5", "#c39bff"], ["#d0471b", "#ff9a6b"]];
  var NAMES = ["Rubbel", "Krümel", "Fussel", "Schmier"];
  var ECOL = ["#ec407a", "#42a5f5", "#66bb6a", "#ffa726"];
  var SLOT = [9, 8, 10, 9];                                   // Platz im Federmäppchen (Spalte)
  var DIRS = [[0, -1], [-1, 0], [0, 1], [1, 0]];               // hoch, links, runter, rechts
  var DOOR_X = 9, OUT_Y = 7, HOME_Y = 10;
  var CLIP = [100, 200, 300, 500, 700, 1000, 1500, 2000];
  var EXTRA = 10000;

  var box = $("#mhBoard"), G = E.canvas(box, 440, ROWS / COLS, function () { bg = null; draw(); });
  var ctx = G.ctx, run = E.loop(step);
  var st = null, bg = null, bgKey = "", clock = 0, swipe = null;

  /* ---------- Labyrinth ---------- */
  function build(i) {
    var half = MAZES[i], g = [], y, x, row;
    for (y = 0; y < ROWS; y++) {
      row = [];
      for (x = 0; x < COLS; x++) { row.push(half[y].charAt(x < 10 ? x : 18 - x)); }
      g.push(row);
    }
    return g;
  }
  function wx(x) { return (x % COLS + COLS) % COLS; }
  function ch(x, y) { return y < 0 || y >= ROWS ? "#" : st.g[y][wx(x)]; }
  function walk(x, y) { var c = ch(x, y); return c !== "#" && c !== "-" && c !== "H"; }
  function wallAt(g, x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && g[y][x] === "#"; }
  /* Entfernung jedes Feldes zu (tx, ty) über die Wege (Breitensuche, Tunnel eingeschlossen) */
  function bfs(tx, ty) {
    var D = [], q = [], k, i, x, y, nx, ny, n;
    for (k = 0; k < COLS * ROWS; k++) { D.push(-1); }
    D[ty * COLS + tx] = 0; q.push(ty * COLS + tx);
    for (i = 0; i < q.length; i++) {
      x = q[i] % COLS; y = Math.floor(q[i] / COLS);
      for (k = 0; k < 4; k++) {
        nx = wx(x + DIRS[k][0]); ny = y + DIRS[k][1];
        if (!walk(nx, ny)) { continue; }
        n = ny * COLS + nx;
        if (D[n] < 0) { D[n] = D[q[i]] + 1; q.push(n); }
      }
    }
    return D;
  }

  /* ---------- Werte je Level ---------- */
  function pSpeed() { return Math.min(7.6, 5.6 + 0.2 * (st.level - 1)); }                 // Felder pro Sekunde
  function eSpeed() { return pSpeed() * Math.min(0.97, 0.84 + 0.025 * (st.level - 1)); }
  function frTime() { return Math.max(2, 7 - 0.5 * (st.level - 1)); }
  function fusselAim() { return Math.min(0.75, 0.2 + 0.1 * (st.level - 1)); }

  /* ---------- Ablauf ---------- */
  function newGame() {
    st = { level: 1, score: 0, lives: 3, extra: false, phase: "idle", paused: false, t: 0, pt: 0, fx: [], pops: [], crumbs: [] };
    loadLevel();
    st.phase = "idle";
    msg("Tippe auf Start oder wische übers Feld");
    $("#mhStart").textContent = "Start";
    hud(); draw();
  }
  function loadLevel() {
    var y, x, c;
    st.maze = (st.level - 1) % MAZES.length;
    st.g = build(st.maze); st.left = 0; st.total = 0; st.eaten = 0; st.clips = 0; st.clip = null;
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        c = st.g[y][x];
        if (c === "P") { st.px = x; st.py = y; }
        if (c === "." || c === "o") { st.left++; }
      }
    }
    st.total = st.left;
    st.home = bfs(DOOR_X, OUT_Y);
    bg = null;
    resetActors(true);
  }
  function resetActors(fresh) {
    st.p = { x: st.px, y: st.py, tx: st.px, ty: st.py, dx: 0, dy: 0, fx: -1, fy: 0, want: null, moving: false };
    st.e = [];
    for (var k = 0; k < 4; k++) {
      var out = k === 0;
      st.e.push({ id: k, x: out ? DOOR_X : SLOT[k], y: out ? OUT_Y : HOME_Y, tx: DOOR_X, ty: OUT_Y, dx: 0, dy: 0, mode: out ? "out" : "home", fr: false, see: 0, wait: 0 });
    }
    st.crumbs = []; st.t = 0; st.frT = 0; st.combo = 0; st.freeze = 0; st.fresh = fresh; st.dist = null; st.distAt = -1;
  }
  function startPlay() {
    if (st.phase === "over") { newGame(); }
    if (st.phase !== "idle") { return; }
    st.phase = "ready"; st.pt = 0; st.paused = false;
    msg("Bereit?");
    $("#mhStart").textContent = "Pause";
    run();
  }
  function pause() {
    if (!st || st.paused || (st.phase !== "play" && st.phase !== "ready")) { return; }
    st.paused = true; msg("Pause – tippe auf Weiter"); $("#mhStart").textContent = "Weiter"; draw();
  }
  function resume() {
    if (!st.paused) { return; }
    st.paused = false; msg(st.phase === "ready" ? "Bereit?" : ""); $("#mhStart").textContent = "Pause"; run();
  }
  function toggle() {
    if (st.phase === "idle" || st.phase === "over") { startPlay(); return; }
    if (st.paused) { resume(); } else { pause(); }
  }
  function hud() {
    $("#mhScore").textContent = fmt(st.score);
    $("#mhLevel").textContent = st.level;
    $("#mhLives").textContent = st.lives;
    $("#mhBest").textContent = fmt(store.get("mh.best", 0));
  }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function msg(t) { $("#mhMsg").textContent = t; }
  function addScore(n, x, y) {
    st.score += n;
    if (x != null) { st.pops.push({ x: x, y: y, t: 0, txt: String(n) }); }
    if (!st.extra && st.score >= EXTRA) {
      st.extra = true; st.lives++;
      if (w.SND) { SND.play("bonus", { delay: 0.1 }); }
      msg("Extraleben!");
    }
    hud();
  }

  /* ---------- Bewegung ---------- */
  function atCenter(e) { return e.x === e.tx && e.y === e.ty; }
  /* e läuft dist Felder weit; an jeder Feldmitte entscheidet decide(e) die neue Richtung (dx, dy; 0/0 = stehen) */
  function move(e, dist, decide) {
    var guard = 0, rem;
    while (dist > 1e-6 && guard++ < 6) {
      if (atCenter(e)) {
        if (e.x < 0 || e.x >= COLS) { e.x = e.tx = wx(e.x); }
        decide(e);
        if (!e.dx && !e.dy) { return; }
        e.tx = e.x + e.dx; e.ty = e.y + e.dy;
      }
      rem = Math.abs(e.tx - e.x) + Math.abs(e.ty - e.y);
      if (dist < rem) { e.x += e.dx * dist; e.y += e.dy * dist; return; }
      e.x = e.tx; e.y = e.ty; dist -= rem;
    }
  }
  function decideP(p) {
    eat(p.x, p.y);
    if (p.want && walk(p.x + p.want[0], p.y + p.want[1])) { p.dx = p.want[0]; p.dy = p.want[1]; }
    if (!walk(p.x + p.dx, p.y + p.dy)) { p.dx = 0; p.dy = 0; }
    if (p.dx || p.dy) { p.fx = p.dx; p.fy = p.dy; }
    p.moving = !!(p.dx || p.dy);
  }
  function steer(k) {
    if (!st) { return; }
    if (st.phase === "idle" || st.phase === "over") { startPlay(); }
    if (st.paused) { resume(); }
    var p = st.p, D = DIRS[k];
    p.want = D;
    /* Umkehren geht sofort, auch mitten zwischen zwei Feldern */
    if ((p.dx || p.dy) && D[0] === -p.dx && D[1] === -p.dy) {
      p.tx -= p.dx; p.ty -= p.dy; p.dx = D[0]; p.dy = D[1]; p.fx = p.dx; p.fy = p.dy;
    }
  }
  function eat(x, y) {
    var c = ch(x, y), xx = wx(x);
    if (c !== "." && c !== "o") { return; }
    st.g[y][xx] = " "; st.left--; st.eaten++;
    if (c === ".") {
      addScore(10);
      if (w.SND) { SND.play("tropfen"); }
    } else {
      addScore(50);
      if (w.SND) { SND.play("bonus"); }
      smear();
    }
    if (st.eaten === 60 || st.eaten === 130) { st.clip = { t: 9 }; }
    if (st.left <= 0) { levelDone(); }
  }
  function smear() {
    st.frT = frTime(); st.combo = 0;
    for (var k = 0; k < 4; k++) {
      var e = st.e[k];
      if (e.mode === "eyes" || e.mode === "enter") { continue; }
      if (e.mode === "out" && (e.dx || e.dy)) { e.tx -= e.dx; e.ty -= e.dy; e.dx = -e.dx; e.dy = -e.dy; }
      e.fr = true;
    }
  }
  /* Richtungen ohne Umkehr; ist keine frei, dann umkehren */
  function options(e) {
    var r = [], k;
    for (k = 0; k < 4; k++) {
      if ((e.dx || e.dy) && DIRS[k][0] === -e.dx && DIRS[k][1] === -e.dy) { continue; }
      if (walk(e.x + DIRS[k][0], e.y + DIRS[k][1])) { r.push(k); }
    }
    if (!r.length) { for (k = 0; k < 4; k++) { if (walk(e.x + DIRS[k][0], e.y + DIRS[k][1])) { r.push(k); } } }
    return r;
  }
  function toward(r, e, D) {
    var best = r[0], bd = 1e9, k, n, v;
    for (k = 0; k < r.length; k++) {
      n = (e.y + DIRS[r[k]][1]) * COLS + wx(e.x + DIRS[r[k]][0]); v = D[n];
      if (v >= 0 && v < bd) { bd = v; best = r[k]; }
    }
    return best;
  }
  function away(r, e, D) {
    var best = r[0], bd = -1, k, n, v;
    for (k = 0; k < r.length; k++) {
      n = (e.y + DIRS[r[k]][1]) * COLS + wx(e.x + DIRS[r[k]][0]); v = D[n];
      if (v > bd) { bd = v; best = r[k]; }
    }
    return best;
  }
  function pick(r) { return r[Math.floor(Math.random() * r.length)]; }
  function straight(r, e) {
    for (var k = 0; k < r.length; k++) { if (DIRS[r[k]][0] === e.dx && DIRS[r[k]][1] === e.dy) { return r[k]; } }
    return pick(r);
  }
  /* Sieht Krümel den Klecks? gleiche Zeile oder Spalte, keine Wand dazwischen, höchstens 9 Felder */
  function sees(e) {
    var px = Math.round(st.p.x), py = Math.round(st.p.y), ex = Math.round(e.x), ey = Math.round(e.y), s, i;
    if (px === ex && Math.abs(py - ey) <= 9) {
      s = py > ey ? 1 : -1;
      for (i = ey; i !== py; i += s) { if (!walk(ex, i)) { return false; } }
      return true;
    }
    if (py === ey && Math.abs(px - ex) <= 9) {
      s = px > ex ? 1 : -1;
      for (i = ex; i !== px; i += s) { if (!walk(i, ey)) { return false; } }
      return true;
    }
    return false;
  }
  function decideE(e) {
    var r = options(e), k;
    if (e.mode === "eyes") {
      if (e.x === DOOR_X && e.y === OUT_Y) { e.mode = "enter"; e.dx = 0; e.dy = 0; return; }
      k = toward(r, e, st.home);
    } else if (e.fr) {
      k = Math.random() < 0.7 ? away(r, e, dist()) : pick(r);
    } else if (e.id === 0) {
      k = toward(r, e, dist());
    } else if (e.id === 1) {
      if (sees(e)) { e.see = 3; }
      k = e.see > 0 ? toward(r, e, dist()) : (Math.random() < 0.6 ? straight(r, e) : pick(r));
    } else if (e.id === 2) {
      k = Math.random() < fusselAim() ? toward(r, e, dist()) : pick(r);
    } else {
      k = Math.random() < 0.75 ? toward(r, e, dist()) : pick(r);
    }
    e.dx = DIRS[k][0]; e.dy = DIRS[k][1];
  }
  /* Entfernungen zum Klecks, neu nur wenn er ein neues Feld erreicht hat */
  function dist() {
    var px = wx(Math.round(st.p.x)), py = Math.round(st.p.y), at = py * COLS + px;
    if (!walk(px, py)) { px = wx(st.p.tx); py = st.p.ty; at = py * COLS + px; }
    if (at !== st.distAt) { st.dist = bfs(px, py); st.distAt = at; }
    return st.dist;
  }
  function released(k) {
    if (k === 1) { return st.t >= (st.fresh ? 1.5 : 1); }
    if (k === 2) { return st.t >= (st.fresh ? 5 : 3); }
    if (k === 3) { return st.eaten >= st.total / 3 && st.t >= 2; }
    return true;
  }
  /* Bewegung im und am Federmäppchen ohne Wegeregeln */
  function slide(e, tx, ty, dist) {
    var ddx = tx - e.x, ddy = ty - e.y, len = Math.abs(ddx) + Math.abs(ddy);
    if (len <= dist) { e.x = tx; e.y = ty; return dist - len; }
    if (Math.abs(ddx) > 1e-6) { e.x += (ddx > 0 ? 1 : -1) * Math.min(dist, Math.abs(ddx)); }
    else { e.y += (ddy > 0 ? 1 : -1) * dist; }
    return 0;
  }
  function stepEnemy(e, dt) {
    var sp = eSpeed(), k = e.id;
    if (e.see > 0) { e.see -= dt; }
    if (e.mode === "home") {
      e.wait += dt;
      e.y = HOME_Y + Math.sin(e.wait * 5 + k) * 0.22;
      if (released(k) && e.wait > 0.4) { e.mode = "leave"; }
      return;
    }
    if (e.mode === "leave") {
      var rest = e.x !== DOOR_X ? slide(e, DOOR_X, HOME_Y, sp * 0.5 * dt) : slide(e, DOOR_X, OUT_Y, sp * 0.5 * dt);
      if (e.x === DOOR_X && e.y === OUT_Y) {
        e.mode = "out"; e.tx = DOOR_X; e.ty = OUT_Y; e.dx = 0; e.dy = 0;
        move(e, rest, decideE);
      }
      return;
    }
    if (e.mode === "enter") {
      if (e.y < HOME_Y) { slide(e, DOOR_X, HOME_Y, sp * 1.4 * dt); }
      else if (e.x !== SLOT[k]) { slide(e, SLOT[k], HOME_Y, sp * 1.4 * dt); }
      else { e.mode = "home"; e.wait = 0; e.fr = false; }
      return;
    }
    if (e.mode === "eyes") { move(e, sp * 2.2 * dt, decideE); return; }
    move(e, sp * (e.fr ? 0.55 : 1) * dt, decideE);
    e.cr = (e.cr || 0) + dt;
    if (e.cr > 0.12 && !e.fr && st.crumbs.length < 40) {
      e.cr = 0;
      st.crumbs.push({ x: e.x - e.dx * 0.45 + (Math.random() - 0.5) * 0.3, y: e.y - e.dy * 0.45 + 0.15 + (Math.random() - 0.5) * 0.2, t: 0 });
    }
  }
  function near(a, b, r) {
    var dx = Math.abs(a.x - b.x);
    if (dx > COLS / 2) { dx = COLS - dx; }
    return dx + Math.abs(a.y - b.y) < r;
  }
  function collide() {
    for (var k = 0; k < 4; k++) {
      var e = st.e[k];
      if (e.mode !== "out" || !near(e, st.p, 0.7)) { continue; }
      if (e.fr) {
        var pts = 200 * Math.pow(2, Math.min(3, st.combo)); st.combo++;
        e.fr = false; e.mode = "eyes"; e.x = Math.round(e.x); e.y = Math.round(e.y); e.tx = e.x; e.ty = e.y;
        if (e.x < 0 || e.x >= COLS) { e.x = e.tx = wx(e.x); }
        addScore(pts, e.x, e.y);
        st.freeze = 0.45;
        if (w.SND) { SND.play("treffer"); }
      } else {
        die(); return;
      }
    }
    if (st.clip && near({ x: st.px, y: st.py }, st.p, 0.7)) {
      var v = CLIP[Math.min(CLIP.length - 1, st.level - 1)];
      st.clip = null; st.clips++;
      addScore(v, st.px, st.py);
      if (w.SND) { SND.play("bonus"); }
    }
  }
  function die() {
    st.phase = "dying"; st.pt = 0;
    st.fx = [];
    for (var k = 0; k < 10; k++) {
      var a = k / 10 * Math.PI * 2 + Math.random() * 0.4;
      st.fx.push({ a: a, v: 2.2 + Math.random() * 1.6, r: 0.12 + Math.random() * 0.1 });
    }
    if (w.SND) { SND.play("aus"); }
  }
  function levelDone() {
    st.phase = "clear"; st.pt = 0;
    msg("Level " + st.level + " geschafft!");
    if (w.SND) { SND.play("sieg", { delay: 0.15 }); }
  }
  function gameOver() {
    st.phase = "over"; st.pt = 0;
    var rec = E.finish({ key: "mh.best", score: st.score, board: "matheheft", game: "Matheheft-Jagd", variant: "", tb: st.level });
    if (w.SND) { SND.play(rec && st.score > 0 ? "sieg" : "aus"); }
    msg("Vorbei! " + fmt(st.score) + " Punkte in Level " + st.level + (rec && st.score > 0 ? " – neuer Rekord!" : ""));
    $("#mhStart").textContent = "Start";
    hud();
  }

  /* ---------- Spielschleife ---------- */
  function step(dt) {
    if (!st) { return false; }
    clock += dt;
    var k;
    for (k = st.pops.length - 1; k >= 0; k--) { st.pops[k].t += dt; if (st.pops[k].t > 1) { st.pops.splice(k, 1); } }
    for (k = st.crumbs.length - 1; k >= 0; k--) { st.crumbs[k].t += dt; if (st.crumbs[k].t > 0.7) { st.crumbs.splice(k, 1); } }
    if (st.paused) { draw(); return false; }
    st.pt += dt;
    if (st.phase === "ready") {
      if (st.pt >= 1.4) { st.phase = "play"; st.pt = 0; msg(""); if (w.SND) { SND.play("los"); } }
    } else if (st.phase === "play") {
      if (st.freeze > 0) { st.freeze -= dt; draw(); return true; }
      st.t += dt;
      if (st.frT > 0) { st.frT -= dt; if (st.frT <= 0) { for (k = 0; k < 4; k++) { st.e[k].fr = false; } } }
      if (st.clip) { st.clip.t -= dt; if (st.clip.t <= 0) { st.clip = null; } }
      var ps = pSpeed() * (st.frT > 0 ? 1.06 : 1);
      move(st.p, ps * dt, decideP);
      if (st.phase === "play") { if (!st.p.dx && !st.p.dy) { st.p.moving = false; } collide(); }
      if (st.phase === "play") {
        for (k = 0; k < 4; k++) { stepEnemy(st.e[k], dt); }
        collide();
      }
    } else if (st.phase === "dying") {
      if (st.pt >= 1.4) {
        st.lives--; hud();
        if (st.lives <= 0) { gameOver(); }
        else { resetActors(false); st.phase = "ready"; st.pt = 0; msg("Bereit?"); }
      }
    } else if (st.phase === "clear") {
      if (st.pt >= 1.8) { st.level++; loadLevel(); st.phase = "ready"; st.pt = 0; msg("Level " + st.level + " – bereit?"); hud(); }
    } else if (st.phase === "over") {
      draw(); return st.pt < 0.6;
    } else {
      draw(); return false;
    }
    draw();
    return true;
  }

  /* ---------- Zeichnen ---------- */
  function dark() { return !!E.c().dark; }
  function background() {
    var S = G.W / COLS, key = G.W + "|" + st.maze + "|" + dark();
    if (bg && bgKey === key) { return bg; }
    var r = w.devicePixelRatio || 1, cv = d.createElement("canvas"), c, x, y, g = st.g, dk = dark(), h = S / 2;
    cv.width = Math.round(G.W * r); cv.height = Math.round(G.H * r);
    c = cv.getContext("2d"); c.setTransform(r, 0, 0, r, 0, 0);
    /* Karopapier: ein Feld = 2 × 2 Kästchen */
    c.fillStyle = dk ? "#1d222a" : "#fffefa"; c.fillRect(0, 0, G.W, G.H);
    c.strokeStyle = dk ? "rgba(160,190,230,.13)" : "rgba(95,140,200,.28)"; c.lineWidth = 1;
    c.beginPath();
    for (x = 0; x <= COLS * 2; x++) { c.moveTo(x * h, 0); c.lineTo(x * h, G.H); }
    for (y = 0; y <= ROWS * 2; y++) { c.moveTo(0, y * h); c.lineTo(G.W, y * h); }
    c.stroke();
    /* Wände: die Karolinien an den Wandkanten mit Filzstift nachgezogen */
    var pen = PEN[st.maze][dk ? 1 : 0];
    function W(xx, yy) { return wallAt(g, xx, yy); }
    c.strokeStyle = pen; c.lineWidth = Math.max(2, S * 0.13); c.lineCap = "square"; c.lineJoin = "miter";
    c.beginPath();
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        if (!W(x, y)) { continue; }
        var L = x * S, R = (x + 1) * S, T = y * S, B = (y + 1) * S;
        if (y > 0 && !W(x, y - 1)) { c.moveTo(L, T); c.lineTo(R, T); }
        if (y < ROWS - 1 && !W(x, y + 1)) { c.moveTo(L, B); c.lineTo(R, B); }
        if (x > 0 && !W(x - 1, y)) { c.moveTo(L, T); c.lineTo(L, B); }
        if (x < COLS - 1 && !W(x + 1, y)) { c.moveTo(R, T); c.lineTo(R, B); }
      }
    }
    c.stroke();
    /* Federmäppchen: gestrichelte Tür */
    c.strokeStyle = dk ? "rgba(255,255,255,.6)" : "rgba(60,60,60,.55)"; c.lineWidth = Math.max(1.5, S * 0.08); c.lineCap = "butt";
    if (c.setLineDash) { c.setLineDash([S * 0.14, S * 0.1]); }
    c.beginPath(); c.moveTo(DOOR_X * S, 8.5 * S); c.lineTo((DOOR_X + 1) * S, 8.5 * S); c.stroke();
    if (c.setLineDash) { c.setLineDash([]); }
    bg = cv; bgKey = key;
    return cv;
  }
  /* Tintentropfen mit Glanzpunkt */
  function drop(c, x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x, y - r * 2.1);
    c.bezierCurveTo(x + r * 0.5, y - r * 1.2, x + r, y - r * 0.6, x + r, y);
    c.arc(x, y, r, 0, Math.PI, false);
    c.bezierCurveTo(x - r, y - r * 0.6, x - r * 0.5, y - r * 1.2, x, y - r * 2.1);
    c.fill();
    c.fillStyle = "rgba(255,255,255,.7)";
    c.beginPath(); c.arc(x - r * 0.35, y - r * 0.15, r * 0.28, 0, Math.PI * 2); c.fill();
  }
  /* Tintenfass: dunkles Glas voller Tinte, schwarze Kappe, weißes Etikett mit Tropfen */
  function bottle(c, x, y, S, col) {
    var s = 1 + Math.sin(clock * 6) * 0.07, bw = S * 0.74 * s, bh = S * 0.5 * s, by = y + S * 0.4 * s - bh;
    c.fillStyle = "rgba(0,0,0,.18)"; c.fillRect(x - bw / 2 + S * 0.05, by + bh - S * 0.02, bw, S * 0.06);
    c.fillStyle = col;
    E.rr(c, x - bw / 2, by, bw, bh, S * 0.13); c.fill();                                   // Glas mit Tinte
    c.fillRect(x - bw * 0.2, by - S * 0.08 * s, bw * 0.4, S * 0.12 * s);                   // Hals
    c.fillStyle = dark() ? "#e0e0e0" : "#111111";                                            // Kappe
    E.rr(c, x - bw * 0.27, by - S * 0.22 * s, bw * 0.54, S * 0.15 * s, S * 0.03); c.fill();
    c.fillStyle = "#ffffff"; E.rr(c, x - bw * 0.3, by + bh * 0.22, bw * 0.6, bh * 0.56, S * 0.03); c.fill();   // Etikett
    drop(c, x, by + bh * 0.58, S * 0.055, col);
    c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(x + bw * 0.34, by + bh * 0.15, S * 0.04, bh * 0.6);       // Glanz
  }
  function clipShape(c, x, y, S) {
    /* Büroklammer, senkrecht */
    var a = S * 0.17, top = y - S * 0.36, bot = y + S * 0.36;
    c.strokeStyle = dark() ? "#cfd8e3" : "#7d8a99"; c.lineWidth = Math.max(1.5, S * 0.07); c.lineCap = "round";
    c.beginPath();
    c.moveTo(x + a * 0.45, y - S * 0.08);
    c.lineTo(x + a * 0.45, bot - a * 0.55); c.arc(x, bot - a * 0.55, a * 0.45, 0, Math.PI, false);
    c.lineTo(x - a * 0.45, top + a); c.arc(x + a * 0.05, top + a, a * 0.5, Math.PI, 0, false);
    c.lineTo(x + a * 0.55, bot - a * 0.2); c.arc(x - a * 0.05, bot - a * 0.2, a * 0.6, 0, Math.PI, false);
    c.lineTo(x - a * 0.65, y - S * 0.12);
    c.stroke();
  }
  function blob(c, x, y, S, p) {
    var R = S * 0.43, n = 7, k, a, rr, ph = clock * 6, sq = p && p.moving ? Math.sin(clock * 16) * 0.06 : 0;
    var fx = p ? p.fx : 1, fy = p ? p.fy : 0;
    c.save(); c.translate(x, y);
    if (fx) { c.scale(1 + sq, 1 - sq); } else { c.scale(1 - sq, 1 + sq); }
    c.fillStyle = dark() ? "#4f7dff" : "#1b3fa8";
    c.beginPath();
    for (k = 0; k <= 48; k++) {
      a = k / 48 * Math.PI * 2;
      rr = R * (1 + 0.08 * Math.sin(a * n + ph) + 0.04 * Math.sin(a * 3 - ph * 0.7));
      if (k === 0) { c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } else { c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    }
    c.closePath(); c.fill();
    c.fillStyle = "rgba(255,255,255,.22)"; c.beginPath(); c.arc(-R * 0.35, -R * 0.4, R * 0.22, 0, Math.PI * 2); c.fill();
    /* Augen in Laufrichtung */
    var ex = fx * R * 0.25, ey = fy * R * 0.25 - R * 0.12;
    for (k = -1; k <= 1; k += 2) {
      var ox = fy ? k * R * 0.3 : k * R * 0.3, oy = 0;
      c.fillStyle = "#ffffff"; c.beginPath(); c.arc(ex + ox, ey + oy, R * 0.22, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#0b1533"; c.beginPath(); c.arc(ex + ox + fx * R * 0.08, ey + oy + fy * R * 0.08, R * 0.11, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  /* Radiergummi, leicht schräg: Gummi-Ende links (abgenutzt), Papierhülle rechts mit Gesicht; verschmiert = voller Tinte */
  function eraser(c, x, y, S, e) {
    var wd = S * 0.94, h = S * 0.56, x0 = -wd / 2, y0 = -h / 2, k, bev = S * 0.14, r = S * 0.06;
    var look = e.dx || e.dy ? [e.dx, e.dy] : [0, 0], dk = dark(), bare = e.mode === "eyes" || e.mode === "enter";
    var blink = e.fr && st.frT < 1.5 && Math.floor(clock * 6) % 2 === 0;
    c.save(); c.translate(x, y + S * 0.03);
    if (!bare) {
      c.rotate(-0.3);
      var rub = e.fr ? (blink ? "#e9edf3" : "#2c3f66") : ECOL[e.id];
      var slv = e.fr ? (blink ? "#ffffff" : "#3d5486") : "#ffffff";
      c.fillStyle = "rgba(0,0,0,.2)"; E.rr(c, x0 + S * 0.05, y0 + S * 0.07, wd, h, r); c.fill();
      /* Gummi mit abgerundeter, abgenutzter Ecke links */
      c.fillStyle = rub;
      c.beginPath();
      c.moveTo(x0 + bev, y0); c.lineTo(x0 + wd - r, y0); c.quadraticCurveTo(x0 + wd, y0, x0 + wd, y0 + r);
      c.lineTo(x0 + wd, y0 + h - r); c.quadraticCurveTo(x0 + wd, y0 + h, x0 + wd - r, y0 + h);
      c.lineTo(x0 + r, y0 + h); c.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); c.lineTo(x0, y0 + bev);
      c.quadraticCurveTo(x0, y0, x0 + bev, y0); c.closePath(); c.fill();
      c.fillStyle = "rgba(255,255,255,.4)"; c.fillRect(x0 + bev, y0 + S * 0.03, wd * 0.3, S * 0.05);           // Glanzkante
      /* Papierhülle */
      var sx = x0 + wd * 0.38, sw = wd * 0.62 - r;
      c.fillStyle = slv; c.fillRect(sx, y0 - S * 0.025, sw, h + S * 0.05);
      c.fillStyle = e.fr ? "rgba(0,0,0,.25)" : ECOL[e.id];
      c.fillRect(sx, y0 + h * 0.8, sw, h * 0.1);
      c.strokeStyle = "rgba(0,0,0,.3)"; c.lineWidth = 1; c.strokeRect(sx + 0.5, y0 - S * 0.025 + 0.5, sw - 1, h + S * 0.05 - 1);
      if (e.fr) {
        c.fillStyle = blink ? "#2c3f66" : "rgba(15,25,60,.75)";                            // Tintenflecken
        for (k = 0; k < 5; k++) { c.beginPath(); c.arc(x0 + wd * (0.1 + k * 0.2), y0 + h * (0.25 + (k % 2) * 0.45), S * (0.05 + (k % 3) * 0.015), 0, Math.PI * 2); c.fill(); }
      }
      c.rotate(0.3);
    }
    /* Augen (auf der Hülle) */
    var ex = bare ? 0 : S * 0.15, eyY = bare ? 0 : -S * 0.1;
    for (k = -1; k <= 1; k += 2) {
      var cx = ex + k * S * 0.1;
      if (bare) {
        c.fillStyle = "#ffffff"; c.beginPath(); c.arc(cx, eyY, S * 0.1, 0, Math.PI * 2); c.fill();
        c.strokeStyle = dk ? "#9ec1ff" : "#22345e"; c.lineWidth = Math.max(1, S * 0.04); c.stroke();
      }
      c.fillStyle = e.fr && !bare ? "#ffffff" : "#1a1a1a";
      c.beginPath(); c.arc(cx + look[0] * S * 0.03, eyY + look[1] * S * 0.03, S * 0.055, 0, Math.PI * 2); c.fill();
      if (!e.fr && !bare) {
        c.strokeStyle = "#1a1a1a"; c.lineWidth = Math.max(1, S * 0.045);
        c.beginPath(); c.moveTo(cx - k * S * 0.08, eyY - S * 0.13); c.lineTo(cx + k * S * 0.03, eyY - S * 0.08); c.stroke();
      }
    }
    if (e.fr && !bare) {                                                                     // Zickzack-Mund
      c.strokeStyle = "#ffffff"; c.lineWidth = Math.max(1, S * 0.04);
      c.beginPath(); c.moveTo(ex - S * 0.12, S * 0.06);
      for (k = 1; k <= 4; k++) { c.lineTo(ex - S * 0.12 + k * S * 0.06, k % 2 ? 0 : S * 0.06); }
      c.stroke();
    }
    c.restore();
  }
  /* Radierkrümel hinter laufenden Radierern */
  function crumbs(c, S) {
    c.fillStyle = dark() ? "rgba(220,220,230,.6)" : "rgba(120,110,110,.55)";
    for (var k = 0; k < st.crumbs.length; k++) {
      var q = st.crumbs[k], a = 1 - q.t / 0.7;
      c.globalAlpha = Math.max(0, a);
      c.fillRect((q.x + 0.5) * S - S * 0.05, (q.y + 0.5) * S - S * 0.04, S * 0.1, S * 0.08);
    }
    c.globalAlpha = 1;
  }
  function each(x, fn) {
    /* Figuren im Tunnel auf beiden Seiten zeichnen */
    fn(x);
    if (x < 0.5) { fn(x + COLS); }
    if (x > COLS - 1.5) { fn(x - COLS); }
  }
  function draw() {
    if (!st || !G.W) { return; }
    var S = G.W / COLS, x, y, c = ctx, dk = dark(), ink = dk ? "#9ec1ff" : "#22345e", k;
    c.clearRect(0, 0, G.W, G.H);
    var flash = st.phase === "clear" && Math.floor(st.pt * 5) % 2 === 1;
    if (!flash) { c.drawImage(background(), 0, 0, G.W, G.H); }
    else { c.fillStyle = dk ? "#2a3140" : "#eef3ff"; c.fillRect(0, 0, G.W, G.H); }
    /* Tropfen und Tintenfässer */
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        var ch0 = st.g[y][x];
        if (ch0 === ".") { drop(c, (x + 0.5) * S, (y + 0.58) * S, S * 0.1, ink); }
        else if (ch0 === "o") { bottle(c, (x + 0.5) * S, (y + 0.5) * S, S, ink); }
      }
    }
    if (st.clip) { clipShape(c, (st.px + 0.5) * S, (st.py + 0.5) * S, S); }
    c.save(); c.beginPath(); c.rect(0, 0, G.W, G.H); c.clip();
    crumbs(c, S);
    /* Radierer */
    if (st.phase !== "clear" && !(st.phase === "dying" && st.pt > 0.3)) {
      for (k = 0; k < 4; k++) {
        (function (e) { each(e.x, function (ex) { eraser(c, (ex + 0.5) * S, (e.y + 0.5) * S, S, e); }); })(st.e[k]);
      }
    }
    /* Klecks */
    if (st.phase === "dying") {
      var t = Math.min(1, st.pt / 1.1), px = (st.p.x + 0.5) * S, py = (st.p.y + 0.5) * S;
      c.globalAlpha = 1 - t * 0.6;
      if (t < 0.3) { blob(c, px, py, S * (1 - t), st.p); }
      c.fillStyle = dk ? "#4f7dff" : "#1b3fa8";
      for (k = 0; k < st.fx.length; k++) {
        var f = st.fx[k], dd = f.v * t * S;
        c.beginPath(); c.arc(px + Math.cos(f.a) * dd, py + Math.sin(f.a) * dd, f.r * S * (1 - t * 0.4), 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    } else {
      each(st.p.x, function (px2) { blob(c, (px2 + 0.5) * S, (st.p.y + 0.5) * S, S, st.p); });
    }
    c.restore();
    /* Punkte-Einblendungen */
    c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 " + Math.round(S * 0.6) + "px " + E.FONT;
    for (k = 0; k < st.pops.length; k++) {
      var pp = st.pops[k];
      c.globalAlpha = 1 - pp.t; c.fillStyle = dk ? "#ffe082" : "#c2185b";
      c.fillText(pp.txt, (pp.x + 0.5) * S, (pp.y + 0.5 - pp.t * 0.8) * S);
    }
    c.globalAlpha = 1;
    if (st.phase === "ready" && !st.paused) { E.banner(c, G.W, G.H, st.level > 1 && st.fresh ? "Level " + st.level : "Bereit?", "", 10.5 * S); }
    if (st.paused) { E.banner(c, G.W, G.H, "Pause", "Tippe auf Weiter"); }
    if (st.phase === "over") { E.banner(c, G.W, G.H, "Vorbei: " + fmt(st.score) + " Punkte", "Tippe für ein neues Spiel"); }
  }

  /* ---------- Bedienung ---------- */
  var KEYS = { 38: 0, 87: 0, 37: 1, 65: 1, 40: 2, 83: 2, 39: 3, 68: 3 };
  E.keys(function (k) {
    if (k < 0) { return KEYS[-k] != null || -k === 32; }
    if (KEYS[k] != null) { steer(KEYS[k]); return true; }
    if (k === 32 || k === 80) { toggle(); return true; }
    return false;
  });
  E.pointer(G.cv, {
    down: function (p) { swipe = { x: p.x, y: p.y, used: false }; },
    move: function (p, down) {
      if (!down || !swipe) { return; }
      var dx = p.x - swipe.x, dy = p.y - swipe.y, ax = Math.abs(dx), ay = Math.abs(dy);
      if (Math.max(ax, ay) < 16) { return; }
      steer(ax > ay ? (dx > 0 ? 3 : 1) : (dy > 0 ? 2 : 0));
      swipe = { x: p.x, y: p.y, used: true };
    },
    up: function () {
      if (swipe && !swipe.used) {
        if (st.phase === "over") { if (st.pt > 0.5) { newGame(); startPlay(); } }
        else if (st.phase === "idle" || st.paused) { toggle(); }
      }
      swipe = null;
    }
  });
  function press(el, fn) {
    var h = function (e) { if (e.button > 0) { return; } if (e.preventDefault) { e.preventDefault(); } fn(); };
    if (w.PointerEvent) { el.addEventListener("pointerdown", h, false); }
    else { el.addEventListener("touchstart", h, false); el.addEventListener("mousedown", h, false); }
    el.addEventListener("click", function (e) { if (e.detail === 0) { fn(); } }, false);
  }
  var pad = $("#mhPad").getElementsByTagName("button"), i;
  for (i = 0; i < pad.length; i++) {
    (function (b) {
      var dd = b.getAttribute("data-d");
      if (dd != null) { press(b, function () { steer(+dd); }); }
    })(pad[i]);
  }
  press($("#mhStart"), toggle);
  press($("#mhNew"), function () {
    if (st.phase !== "idle" && st.phase !== "over" && !w.confirm("Laufendes Spiel abbrechen?")) { return; }
    newGame();
  });
  d.addEventListener("visibilitychange", function () { if (d.hidden) { pause(); } }, false);
  w.addEventListener("blur", pause, false);
  if (w.onLeave) { w.onLeave(pause); }
  newGame();

  w.__mh = { s: function () { return st; }, steer: steer, start: startPlay, mazes: MAZES, build: build, bfs: bfs, step: step, draw: draw, die: die, eatAll: function () { var y, x; for (y = 0; y < ROWS; y++) { for (x = 0; x < COLS; x++) { if (st.g[y][x] === "." || st.g[y][x] === "o") { st.g[y][x] = " "; } } } st.left = 1; st.g[st.py][st.px + 1] = "."; } };
})(window, document);
