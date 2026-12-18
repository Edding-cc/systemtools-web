/* edding – Ringe sortieren. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/ringsort/ringsort.js). Braucht common.js, einzel.js, rangliste.js.

   Stab antippen hebt den obersten Ring an, ein zweiter Stab legt ihn dort ab – auf einen leeren Stab oder auf einen
   Ring gleicher Farbe, höchstens 4 pro Stab. Ziel: jede Farbe auf einem eigenen Stab.
   Jedes Level wird beim Erzeugen vom eingebauten Löser geprüft, es ist also immer lösbar.
   Modus „Level“: ohne Zeit, der Fortschritt bleibt gespeichert. Modus „Zeitrennen“: 3 Minuten, jedes gelöste Level
   bringt so viele Punkte, wie es Farben hat (Rangliste). */
(function (w, d) {
  "use strict";
  var E = w.Einzel, CAP = 4, RACE = 180;
  var COLORS = ["#e53935", "#1e88e5", "#43a047", "#fdd835", "#8e24aa", "#fb8c00", "#00acc1", "#ec407a"];
  var box = $("#rsBoard"), G = E.canvas(box, 440, 0.95, function () { draw(); });
  var ctx = G.ctx;
  var mode = store.get("rs.mode", 0) === 1 ? 1 : 0, st, run = E.loop(step), timer = 0;

  /* ---------- Löser (Tiefensuche mit Merkliste, begrenzte Knotenzahl) ---------- */
  function key(pegs) { return pegs.map(function (p) { return p.join(""); }).sort().join("|"); }
  function done(pegs) {
    for (var i = 0; i < pegs.length; i++) {
      var p = pegs[i];
      if (p.length === 0) { continue; }
      if (p.length !== CAP) { return false; }
      for (var k = 1; k < CAP; k++) { if (p[k] !== p[0]) { return false; } }
    }
    return true;
  }
  function legal(pegs, a, b) {
    var A = pegs[a], B = pegs[b];
    return a !== b && A.length > 0 && B.length < CAP && (B.length === 0 || B[B.length - 1] === A[A.length - 1]);
  }
  function uniform(p) { for (var k = 1; k < p.length; k++) { if (p[k] !== p[0]) { return false; } } return true; }
  function solve(start, limit) {
    var seen = {}, nodes = 0, path = [];
    function dfs(pegs) {
      if (done(pegs)) { return true; }
      if (++nodes > limit) { return false; }
      var k = key(pegs);
      if (seen[k]) { return false; }
      seen[k] = 1;
      var a, b, moves = [];
      for (a = 0; a < pegs.length; a++) {
        if (!pegs[a].length || (pegs[a].length === CAP && uniform(pegs[a]))) { continue; }
        for (b = 0; b < pegs.length; b++) {
          if (!legal(pegs, a, b)) { continue; }
          if (pegs[b].length === 0 && uniform(pegs[a])) { continue; }        // einfarbigen Stab nur umstapeln: sinnlos
          // gute Züge zuerst: auf gleiche Farbe vor leerem Stab
          moves.push([a, b, pegs[b].length ? (uniform(pegs[b]) ? 0 : 1) : 2]);
        }
      }
      moves.sort(function (x, y) { return x[2] - y[2]; });
      for (var i = 0; i < moves.length; i++) {
        var nx = pegs.map(function (p) { return p.slice(); });
        nx[moves[i][1]].push(nx[moves[i][0]].pop());
        path.push([moves[i][0], moves[i][1]]);
        if (dfs(nx)) { return true; }
        path.pop();
        if (nodes > limit) { return false; }
      }
      return false;
    }
    return dfs(start.map(function (p) { return p.slice(); })) ? path : null;
  }

  /* ---------- Level ---------- */
  function colorsFor(lv) { return Math.min(8, 3 + Math.floor((lv - 1) / 2)); }
  function makeLevel(lv) {
    var n = colorsFor(lv), P = n + 2, tries, rings, pegs, k;
    for (tries = 0; tries < 40; tries++) {
      rings = [];
      for (k = 0; k < n; k++) { rings.push(k, k, k, k); }
      shuffle(rings);
      pegs = [];
      for (k = 0; k < P; k++) { pegs.push(k < n ? rings.slice(k * CAP, k * CAP + CAP) : []); }
      if (done(pegs)) { continue; }
      var bad = false;
      for (k = 0; k < n; k++) { if (uniform(pegs[k])) { bad = true; } }
      if (bad) { continue; }
      if (solve(pegs, 40000)) { return pegs; }
    }
    return pegs;
  }
  function startLevel() {
    st.pegs = makeLevel(st.level); st.start = st.pegs.map(function (p) { return p.slice(); });
    st.sel = -1; st.hist = []; st.moves = 0; st.hint = null; st.plan = null; st.solved = false; st.drop = null; st.shake = null;
    hud(); draw();
  }
  function newGame() {
    timerStop();
    st = { level: mode === 0 ? store.get("rs.level", 1) : 1, score: 0, left: RACE, over: false, started: false, t: 0 };
    startLevel();
    msg(mode === 0 ? "Tippe einen Stab an, dann das Ziel" : "Die Zeit läuft ab dem ersten Zug");
    var bs = $("#rsMode").getElementsByTagName("button"), k;
    for (k = 0; k < bs.length; k++) { bs[k].setAttribute("aria-pressed", +bs[k].getAttribute("data-m") === mode ? "true" : "false"); }
  }
  function hud() {
    $("#rsLevel").textContent = mode === 0 ? st.level : st.score;
    $("#rsLevelL").textContent = mode === 0 ? "Level" : "Punkte";
    $("#rsTime").textContent = mode === 0 ? st.moves : fmtDur(Math.max(0, st.left) * 1000);
    $("#rsTimeL").textContent = mode === 0 ? "Züge" : "Zeit";
    $("#rsBest").textContent = mode === 0 ? store.get("rs.maxlevel", 1) : store.get("rs.best", 0);
    $("#rsBestL").textContent = mode === 0 ? "Höchstes Level" : "Rekord";
    $("#rsUndo").disabled = !st.hist.length || st.over;
  }
  function msg(t) { $("#rsMsg").textContent = t; }

  function timerStop() { if (timer) { clearInterval(timer); timer = 0; } }
  function timerStart() {
    if (timer || mode !== 1) { return; }
    var last = +new Date();
    timer = setInterval(function () {
      var now = +new Date();
      st.left -= (now - last) / 1000; last = now;
      if (st.left <= 0) { st.left = 0; raceOver(); }
      hud();
    }, 250);
  }
  function raceOver() {
    timerStop(); st.over = true; st.t = 0; st.sel = -1;
    var rec = E.finish({ key: "rs.best", score: st.score, board: "ringsort", game: "Ringe sortieren", variant: "Zeitrennen 3 Minuten" });
    msg("Zeit um – " + E.pts(st.score) + (rec && st.score > 0 ? " (Rekord)" : ""));
    hud(); draw();
  }

  /* ---------- Züge ---------- */
  function tap(i) {
    if (st.over) { if (st.t > 0.5 || mode === 1) { newGame(); } return; }
    if (st.solved) { return; }
    st.hint = null;
    if (st.sel < 0) { if (st.pegs[i].length) { st.sel = i; } draw(); return; }
    if (st.sel === i) { st.sel = -1; draw(); return; }
    if (legal(st.pegs, st.sel, i)) { move(st.sel, i); return; }
    if (st.pegs[i].length) { st.sel = i; } else { st.shake = { i: st.sel, t: 0 }; st.sel = -1; run(); }
    draw();
  }
  function move(a, b) {
    /* folgt der Zug dem gemerkten Lösungsweg, bleibt der Rest gültig, sonst verwerfen */
    if (st.plan && st.plan.length && st.plan[0][0] === a && st.plan[0][1] === b) { st.plan.shift(); } else { st.plan = null; }
    st.hist.push([a, b]);
    st.pegs[b].push(st.pegs[a].pop());
    st.moves++; st.sel = -1; st.drop = { i: b, t: 0 }; SND.play("stein");
    if (mode === 1 && !st.started) { st.started = true; timerStart(); msg(""); }
    if (done(st.pegs)) { solvedLevel(); }
    hud(); run();
  }
  function solvedLevel() {
    st.solved = true; SND.play("bonus", { delay: .2 });
    if (mode === 0) {
      msg("Level " + st.level + " gelöst!");
      store.set("rs.level", st.level + 1);
      if (st.level + 1 > store.get("rs.maxlevel", 1)) { store.set("rs.maxlevel", st.level + 1); }
    } else {
      st.score += colorsFor(st.level);
      msg("+" + colorsFor(st.level) + " Punkte");
    }
    setTimeout(function () { if (!st.over && st.solved) { st.level++; startLevel(); } }, 700);
  }
  function undo() {
    if (!st.hist.length || st.over || st.solved) { return; }
    var m = st.hist.pop();
    st.pegs[m[0]].push(st.pegs[m[1]].pop());
    st.moves = Math.max(0, st.moves - 1); st.sel = -1; st.hint = null; st.plan = null;
    hud(); draw();
  }
  function restart() {
    if (st.over || st.solved) { return; }
    st.pegs = st.start.map(function (p) { return p.slice(); });
    st.hist = []; st.moves = 0; st.sel = -1; st.hint = null; st.plan = null; hud(); draw();
  }
  function hint() {
    if (st.over || st.solved) { return; }
    var p = st.plan && st.plan.length ? st.plan : solve(st.pegs, 60000);
    if (!p) { msg("Von hier aus finde ich keinen Weg – mach ein paar Züge rückgängig"); return; }
    st.plan = p; st.hint = p[0]; st.sel = -1;
    msg("Tipp: vom markierten Stab auf den grün markierten");
    draw();
  }

  /* ---------- Darstellung ---------- */
  function lay() {
    var W = G.W, H = G.H, P = st.pegs.length, rows = P >= 5 ? 2 : 1, per = Math.ceil(P / rows);
    var pw = W / per, rowH = H / rows, rw = Math.min(pw * 0.82, W * 0.24), rh = Math.min(rw * 0.34, rowH / 6.4);
    var out = [], k, row, col, inRow;
    for (k = 0; k < P; k++) {
      row = rows === 2 && k >= per ? 1 : 0; col = row ? k - per : k; inRow = row ? P - per : per;
      out.push({ x: (W - inRow * pw) / 2 + pw * (col + 0.5), base: rowH * (row + 1) - rh * 0.9, top: rowH * (row + 1) - rh * 0.9 - rh * 4.7 });
    }
    return { pegs: out, rw: rw, rh: rh, pw: pw, rowH: rowH };
  }
  function ring(x, y, rw, rh, col, a) {
    ctx.globalAlpha = a == null ? 1 : a;
    ctx.fillStyle = COLORS[col]; E.rr(ctx, x - rw / 2, y - rh, rw, rh * 0.94, rh * 0.45); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.3)"; E.rr(ctx, x - rw * 0.42, y - rh * 0.88, rw * 0.84, rh * 0.28, rh * 0.14); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.18)"; E.rr(ctx, x - rw / 2, y - rh * 0.3, rw, rh * 0.24, rh * 0.12); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function draw() {
    if (!st) { return; }
    var W = G.W, H = G.H, C = E.c(), L = lay(), k, j, p, P, x, sx, y;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = C.sf2; E.rr(ctx, 0, 0, W, H, W * 0.03); ctx.fill();
    for (k = 0; k < st.pegs.length; k++) {
      P = L.pegs[k]; p = st.pegs[k];
      sx = st.shake && st.shake.i === k ? Math.sin(st.shake.t * 50) * L.rw * 0.06 * (1 - st.shake.t / 0.35) : 0;
      x = P.x + sx;
      if (st.hint) {
        if (st.hint[0] === k || st.hint[1] === k) {
          ctx.fillStyle = st.hint[1] === k ? "rgba(67,160,71,.25)" : "rgba(30,136,229,.22)";
          E.rr(ctx, P.x - L.pw * 0.46, P.top - L.rh * 0.6, L.pw * 0.92, P.base - P.top + L.rh * 0.9, L.rh * 0.4); ctx.fill();
        }
      }
      var full = p.length === CAP && uniform(p);
      ctx.fillStyle = full ? COLORS[p[0]] : C.dark ? "#6d7682" : "#9aa3ae";
      E.rr(ctx, x - L.rw * 0.06, P.top, L.rw * 0.12, P.base - P.top, L.rw * 0.06); ctx.fill();               // Stab
      ctx.fillStyle = C.dark ? "#4b535e" : "#7c8591"; E.rr(ctx, x - L.rw * 0.58, P.base - L.rh * 0.05, L.rw * 1.16, L.rh * 0.45, L.rh * 0.2); ctx.fill();   // Sockel
      for (j = 0; j < p.length; j++) {
        y = P.base - j * L.rh;
        if (k === st.sel && j === p.length - 1) { y = P.top - L.rh * 0.15; }                                 // angehoben
        if (st.drop && st.drop.i === k && j === p.length - 1) { y -= (1 - st.drop.t) * L.rh * 1.2; }
        ring(x, y, L.rw, L.rh, p[j]);
      }
      if (full) { ctx.fillStyle = "#ffffff"; ctx.font = "700 " + Math.round(L.rh * 0.6) + "px " + E.FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("✓", x, P.top - L.rh * 0.5); }
    }
    if (st.over && mode === 1) { E.banner(ctx, W, H, "Zeit um: " + E.pts(st.score), "Tippe für ein neues Rennen"); }
  }
  function step(dt) {
    var busy = false;
    if (st.drop) { st.drop.t += dt * 7; if (st.drop.t >= 1) { st.drop = null; } else { busy = true; } }
    if (st.shake) { st.shake.t += dt; if (st.shake.t >= 0.35) { st.shake = null; } else { busy = true; } }
    if (st.over) { st.t += dt; busy = busy || st.t < 0.6; }
    draw();
    return busy;
  }

  /* ---------- Bedienung ---------- */
  E.pointer(G.cv, {
    down: function (p) {
      var L = lay(), k, best = -1, bd = 1e9, P, dd;
      for (k = 0; k < L.pegs.length; k++) {
        P = L.pegs[k];
        if (p.y < P.top - L.rh * 1.5 || p.y > P.base + L.rh) { continue; }
        dd = Math.abs(p.x - P.x);
        if (dd < L.pw / 2 && dd < bd) { bd = dd; best = k; }
      }
      if (best >= 0) { tap(best); } else if (st.over) { tap(0); }
    }
  });
  E.keys(function (k) {
    if (k >= 49 && k <= 57 && st && k - 49 < st.pegs.length) { tap(k - 49); return true; }
    if (k === 90 || k === 8) { undo(); return true; }
    return false;
  });
  $("#rsMode").onclick = function (e) {
    var b = e.target || e.srcElement;
    while (b && b.tagName !== "BUTTON") { b = b.parentNode; }
    if (!b || !b.getAttribute("data-m")) { return; }
    if (mode === 1 && st.started && !st.over && !w.confirm("Laufendes Zeitrennen abbrechen?")) { return; }
    mode = +b.getAttribute("data-m"); store.set("rs.mode", mode); newGame();
  };
  $("#rsUndo").onclick = undo;
  $("#rsRestart").onclick = restart;
  $("#rsHint").onclick = hint;
  $("#rsNew").onclick = function () {
    if (mode === 1 && st.started && !st.over && !w.confirm("Laufendes Zeitrennen abbrechen?")) { return; }
    if (mode === 0) { startLevel(); msg("Neues Level " + st.level); } else { newGame(); }
  };
  if (w.onLeave) { w.onLeave(timerStop); }
  newGame();

  w.__rs = { s: function () { return st; }, tap: tap, solve: solve, makeLevel: makeLevel, raceOver: raceOver, mode: function () { return mode; } };
})(window, document);
