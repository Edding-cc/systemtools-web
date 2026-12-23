/* edding – Pop-It zu zweit. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/popitduell/popitduell.js).
   Braucht design.js, common.js ($, store, rnd, fitWidth), einzel.js (Canvas, Zeiger) und mehrspieler.js.

   7×7 Blasen. Wer dran ist, wählt eine waagerechte Reihe und drückt dort beliebig viele Blasen, die direkt
   nebeneinander liegen (mindestens eine), dann „Fertig“. Wer die letzte Blase drückt, verliert.
   Wischen drückt nur Blasen, die zum Zug passen, und nie die allerletzte (die muss man antippen).
   Jede zusammenhängende Gruppe erhabener Blasen in einer Reihe wirkt wie ein Nim-Haufen; die Stellung ist für den
   Ziehenden gewonnen nach der Misère-Nim-Regel (alle Gruppen höchstens 1 groß: gerade Anzahl; sonst XOR ≠ 0).
   Per Durchrechnung aller Stellungen bis 7 Gruppen geprüft (auch die Startstellung). Darauf spielt das Gerät.
   Online wird ein Zug als {r: Reihe, a: erste Spalte, n: Anzahl} geschickt. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, N = 7, TAU = Math.PI * 2;
  var RAINBOW = ["#ef476f", "#f78c3b", "#ffd166", "#06d6a0", "#2ec4b6", "#118ab2", "#9b5de5"];
  var box = $("#pdBoard"), G = E.canvas(box, 440, 1.0, function () { draw(); });
  var ctx = G.ctx;
  var mode = "cpu", level = "mid", score = store.get("pd.score", { a: 0, b: 0 });
  var b, turn, over, starter = 1, cur = null, anim = false, cpuT = 0, shake = null, loser = 0, fx = [], live = false, upCell = null;
  var run = E.loop(step);

  /* ---------- Regeln ---------- */
  function fresh() { var a = [], r, c; for (r = 0; r < N; r++) { a.push([]); for (c = 0; c < N; c++) { a[r].push(true); } } return a; }
  function left(a) { var n = 0, r, c; for (r = 0; r < N; r++) { for (c = 0; c < N; c++) { if (a[r][c]) { n++; } } } return n; }
  function runs(a) {                                         // zusammenhängende Gruppen: {r, a: erste Spalte, n}
    var out = [], r, c, s;
    for (r = 0; r < N; r++) {
      for (c = 0; c < N; c++) {
        if (a[r][c] && (c === 0 || !a[r][c - 1])) { s = c; while (c + 1 < N && a[r][c + 1]) { c++; } out.push({ r: r, a: s, n: c - s + 1 }); }
      }
    }
    return out;
  }
  function moverWins(heaps) {                                // Misère-Nim: gewinnt, wer jetzt zieht?
    var big = false, x = 0, k;
    if (!heaps.length) { return true; }                      // Gegner hat die letzte gedrückt
    for (k = 0; k < heaps.length; k++) { if (heaps[k] > 1) { big = true; } x ^= heaps[k]; }
    return big ? x !== 0 : heaps.length % 2 === 0;
  }
  function legalMove(a, m) {
    if (!m || m.r < 0 || m.r >= N || m.a < 0 || m.n < 1 || m.a + m.n > N) { return false; }
    for (var c = m.a; c < m.a + m.n; c++) { if (!a[m.r][c]) { return false; } }
    return true;
  }
  function allMoves(a) {                                     // jeder Zug mit den Gruppen danach
    var rs = runs(a), out = [], i, j, s, n, rest;
    for (i = 0; i < rs.length; i++) {
      rest = [];
      for (j = 0; j < rs.length; j++) { if (j !== i) { rest.push(rs[j].n); } }
      for (s = rs[i].a; s < rs[i].a + rs[i].n; s++) {
        for (n = 1; s + n <= rs[i].a + rs[i].n; n++) {
          var h = rest.slice(), l = s - rs[i].a, rr = rs[i].a + rs[i].n - (s + n);
          if (l) { h.push(l); } if (rr) { h.push(rr); }
          out.push({ r: rs[i].r, a: s, n: n, heaps: h });
        }
      }
    }
    return out;
  }

  /* ---------- Gerät ---------- */
  function cpuMove() {
    var ms = allMoves(b), good = [], safe = [], k, total = left(b);
    for (k = 0; k < ms.length; k++) {
      if (!moverWins(ms[k].heaps)) { good.push(ms[k]); }
      if (ms[k].heaps.length) { safe.push(ms[k]); }          // drückt nicht die letzte Blase
    }
    var smart = level === "hard" ? 1 : level === "mid" ? (total <= 10 ? 1 : 0.6) : 0.25;
    if (good.length && Math.random() < smart) { return good[rnd(good.length)]; }
    var pool = safe.length ? safe : ms, small = [];
    if (level === "hard") {                                  // verloren: möglichst wenig drücken, auf Fehler hoffen
      for (k = 0; k < pool.length; k++) { if (pool[k].n === 1) { small.push(pool[k]); } }
      if (small.length) { return small[rnd(small.length)]; }
    }
    for (k = 0; k < pool.length; k++) { if (pool[k].n <= 3) { small.push(pool[k]); } }
    pool = small.length && Math.random() < 0.75 ? small : pool;
    return pool[rnd(pool.length)];
  }

  /* ---------- Ablauf ---------- */
  var myP = function () { return MP.watching() ? 0 : MP.seat() === MP.first() ? 1 : 2; };   // 0 = schaut nur zu
  var seatOf = function (p) { return p === 1 ? MP.first() : 1 - MP.first(); };
  function name(p) {
    if (mode === "local") { return "Spieler " + p; }
    if (mode === "online") { return p === myP() ? "Du" : MP.names()[seatOf(p)] || "Gegner"; }
    return p === 1 ? "Du" : "Gerät";
  }
  function isCpu() { return mode === "cpu" && turn === 2 && !over; }
  function locked() { return over || anim || isCpu() || (mode === "online" && turn !== myP()); }
  function newGame() {
    clearTimeout(cpuT);
    b = fresh(); over = false; cur = null; anim = false; loser = 0; fx = [];
    if (mode === "online") { turn = 1; } else { turn = starter; starter = 3 - starter; }
    render();
    if (isCpu()) { cpuGo(); }
  }
  function finish(p) {                                       // p hat die letzte Blase gedrückt → verliert
    over = true; loser = p; cur = null;
    var win = 3 - p;
    if ((MP.watching() ? seatOf(win) === 0 : mode === "online" ? win === myP() : win === 1)) { score.a++; } else { score.b++; }   // online: Siege / Niederlagen, beim Zuschauen Siege je Sitz
    if (mode === "cpu") { store.set("pd.score", score); }
    if (mode === "online") { MP.end(seatOf(win)); }
    setTimeout(function () { SND.end(MP.watching() ? null : mode === "local" || win === (mode === "online" ? myP() : 1)); }, 300);   // zu zweit am Gerät: immer Sieg-Ton
    render();
  }
  /* Zug abschließen (Blasen sind schon gedrückt) */
  function commit(m, fromRemote) {
    var p = turn;
    cur = null;
    if (mode === "online" && !fromRemote) { MP.send({ r: m.r, a: m.a, n: m.n }); }
    if (!left(b)) { finish(p); return; }
    turn = 3 - p;
    render();
    if (isCpu()) { cpuGo(); }
  }
  function popAt(r, c, on) {
    b[r][c] = !on;
    if (on) { SND.play("plop"); }
    fx.push({ r: r, c: c, t: 0 });
    run();
  }
  /* Zug des Geräts oder Gegners sichtbar Blase für Blase ausführen */
  function playOut(m, fromRemote, quiet) {
    var k = 0;
    if (quiet) { for (k = 0; k < m.n; k++) { b[m.r][m.a + k] = false; } if (!left(b)) { over = true; loser = turn; } else { turn = 3 - turn; } return; }
    anim = true; render();
    (function stepPop() {
      if (k >= m.n) { anim = false; commit(m, fromRemote); return; }
      popAt(m.r, m.a + k, true); k++; render();
      setTimeout(stepPop, 260);
    })();
  }
  function cpuGo() {
    render();
    cpuT = setTimeout(function () { if (isCpu()) { playOut(cpuMove(), true); } }, 700);
  }
  function tap(r, c) {
    if (over) { if (mode !== "online") { newGame(); } return; }
    if (locked()) { return; }
    if (b[r][c]) {
      if (!cur) { cur = { r: r, a: c, n: 1 }; popAt(r, c, true); }
      else if (r === cur.r && (c === cur.a - 1 || c === cur.a + cur.n)) { if (c < cur.a) { cur.a = c; } cur.n++; popAt(r, c, true); }
      else { shake = { r: r, c: c, t: 0 }; run(); render(r !== cur.r ? "Nur in derselben Reihe wie deine erste Blase" : "Nur Blasen direkt neben den gedrückten"); return; }
      if (!left(b)) { commit(cur); return; }              // letzte Blase gedrückt: sofort verloren
    } else if (cur && r === cur.r && (c === cur.a || c === cur.a + cur.n - 1)) {
      b[r][c] = true; cur.n--; if (c === cur.a) { cur.a++; }   // Ende der eigenen Auswahl wieder hochdrücken
      if (!cur.n) { cur = null; }
      run();
    }
    render();
  }
  function fits(r, c) { return b[r][c] && (!cur || (r === cur.r && (c === cur.a - 1 || c === cur.a + cur.n))); }
  function own(r, c) { return !b[r][c] && !!cur && r === cur.r && (c === cur.a || c === cur.a + cur.n - 1); }   // Ende der eigenen Auswahl
  function done() {
    if (locked() || !cur) { return; }
    commit(cur);
  }

  /* ---------- Anzeige ---------- */
  function msg() {
    if (over) {
      var win = 3 - loser;
      if (mode === "local") { return "Spieler " + loser + " hat die letzte Blase gedrückt – Spieler " + win + " gewinnt"; }
      if (MP.watching()) { return name(win) + " gewinnt – " + name(loser) + " hat die letzte Blase gedrückt"; }
      var me = mode === "online" ? myP() : 1;
      return win === me ? "Gewonnen! " + name(loser) + " musste die letzte Blase drücken" : "Verloren – du hast die letzte Blase gedrückt";
    }
    if (anim || isCpu()) { return mode === "online" ? name(turn) + " drückt …" : "Das Gerät drückt …"; }
    if (mode === "online" && turn !== myP()) { return name(turn) + " ist dran …"; }
    var who = mode === "local" ? "Spieler " + turn + ": " : "";
    if (!cur) { return who + "Wähle eine Reihe und drück Blasen am Stück"; }
    return who + cur.n + (cur.n === 1 ? " Blase" : " Blasen") + " gedrückt – weitere daneben oder „Fertig“";
  }
  function render(note) {
    if (!b) { return; }
    $("#pdMsg").textContent = note || msg();
    $("#pdA").textContent = score.a; $("#pdB").textContent = score.b;
    $("#pdAl").textContent = MP.watching() ? MP.seatName(0) : mode === "online" ? "Siege" : name(1); $("#pdBl").textContent = MP.watching() ? MP.seatName(1) : mode === "online" ? "Niederlagen" : name(2);
    $("#pdLeft").textContent = left(b);
    $("#pdDone").disabled = locked() || !cur;
    $("#pdNew").disabled = mode === "online";
    $("#pdReset").disabled = $("#pdSolo").disabled = mode === "online" && live;      // laufende Online-Partie
    draw();
  }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, bl = n & 255;
    r = Math.round(f < 0 ? r * (1 + f) : r + (255 - r) * f); g = Math.round(f < 0 ? g * (1 + f) : g + (255 - g) * f); bl = Math.round(f < 0 ? bl * (1 + f) : bl + (255 - bl) * f);
    return "rgb(" + r + "," + g + "," + bl + ")";
  }
  function lay() { var W = G.W, sp = W * 0.88 / N; return { sp: sp, R: sp * 0.4, x0: (W - sp * N) / 2 + sp / 2, y0: (G.H - sp * N) / 2 + sp / 2 }; }
  function draw() {
    if (!b) { return; }
    var W = G.W, H = G.H, C = E.c(), L = lay(), r, c, k, x, y, col, rad, pop, sx;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = C.sf2; E.rr(ctx, 0, 0, W, H, W * 0.03); ctx.fill();
    ctx.fillStyle = shade("#9b5de5", -0.45); E.rr(ctx, W * 0.025, H * 0.035, W * 0.95, H * 0.95, W * 0.09); ctx.fill();
    ctx.fillStyle = shade("#9b5de5", -0.25); E.rr(ctx, W * 0.025, H * 0.02, W * 0.95, H * 0.95, W * 0.09); ctx.fill();
    for (r = 0; r < N; r++) {
      col = RAINBOW[r];
      ctx.fillStyle = shade(col, -0.08); E.rr(ctx, L.x0 - L.sp * 0.48, L.y0 + r * L.sp - L.sp * 0.48, L.sp * N - L.sp * 0.04, L.sp * 0.96, L.sp * 0.3); ctx.fill();
      for (c = 0; c < N; c++) {
        x = L.x0 + c * L.sp; y = L.y0 + r * L.sp; pop = 0; sx = 0;
        for (k = 0; k < fx.length; k++) { if (fx[k].r === r && fx[k].c === c) { pop = 1 - fx[k].t; } }
        if (shake && shake.r === r && shake.c === c) { sx = Math.sin(shake.t * 50) * L.R * 0.15; }
        rad = L.R * (1 - pop * 0.12);
        var mine = cur && r === cur.r && c >= cur.a && c < cur.a + cur.n;
        if (!b[r][c]) {
          ctx.fillStyle = shade(col, -0.35); ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
          ctx.fillStyle = shade(col, -0.14); ctx.beginPath(); ctx.arc(x, y + rad * 0.16, rad * 0.8, 0, TAU); ctx.fill();
          if (mine) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = L.R * 0.16; ctx.beginPath(); ctx.arc(x, y, L.R * 1.08, 0, TAU); ctx.stroke(); }
        } else {
          ctx.fillStyle = shade(col, -0.28); ctx.beginPath(); ctx.arc(x + sx, y + rad * 0.12, rad, 0, TAU); ctx.fill();
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + sx, y, rad * 0.96, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.beginPath(); ctx.arc(x + sx - rad * 0.32, y - rad * 0.34, rad * 0.3, 0, TAU); ctx.fill();
        }
      }
    }
    if (over) { E.banner(ctx, W, H, msgShort(), mode === "online" ? "" : "Tippe für ein neues Spiel"); }
  }
  function msgShort() {
    var win = 3 - loser;
    if (mode === "local" || MP.watching()) { return name(win) + " gewinnt"; }
    return win === (mode === "online" ? myP() : 1) ? "Gewonnen!" : "Verloren";
  }
  function step(dt) {
    var k, busy = false;
    for (k = fx.length - 1; k >= 0; k--) { fx[k].t += dt * 5; if (fx[k].t >= 1) { fx.splice(k, 1); } else { busy = true; } }
    if (shake) { shake.t += dt; if (shake.t > 0.35) { shake = null; } else { busy = true; } }
    draw();
    return busy;
  }

  /* ---------- Bedienung ---------- */
  function cellAt(p, lim) {                                  // Blase höchstens lim Rasterschritte entfernt
    var L = lay(), c = Math.round((p.x - L.x0) / L.sp), r = Math.round((p.y - L.y0) / L.sp);
    if (r < 0 || r >= N || c < 0 || c >= N) { return null; }
    var dx = p.x - (L.x0 + c * L.sp), dy = p.y - (L.y0 + r * L.sp);
    return dx * dx + dy * dy > L.sp * L.sp * lim * lim ? null : { r: r, c: c };
  }
  var swipe = E.swipe(function () { return lay().R * 0.5; }, function (p) {
    var q = cellAt(p, 0.4);
    if (!q || over || locked()) { return; }
    if (upCell && (q.r !== upCell.r || q.c !== upCell.c)) { upCell = null; }   // weitergewischt: nicht wieder hochdrücken
    if (fits(q.r, q.c) && left(b) > 1) { tap(q.r, q.c); }
  });
  E.pointer(G.cv, {
    down: function (p, e) {
      upCell = null;
      if (over) { tap(0, 0); return; }
      swipe.start(p, e);
      var q = cellAt(p, 0.6);
      if (!q) { return; }
      if (!locked() && own(q.r, q.c)) { upCell = q; return; }                 // erst beim Loslassen, sonst ließe sich die Auswahl nicht weiterwischen
      tap(q.r, q.c);
    },
    move: function (p, down, e) { swipe.move(p, e); },
    up: function (p, e) {
      var q = upCell;
      swipe.end(e); upCell = null;
      if (q && e.type !== "pointercancel" && !over && !locked() && own(q.r, q.c)) { tap(q.r, q.c); }
    }
  });
  E.keys(function (k) { if (k === 13 || k === 32) { done(); return true; } return false; });
  $("#pdDone").onclick = done;
  $("#pdNew").onclick = function () { if (mode !== "online") { newGame(); } };
  $("#pdSolo").onclick = function () { w.location.href = "../popit/"; };
  $("#pdReset").onclick = function () { score = { a: 0, b: 0 }; if (mode === "cpu") { store.set("pd.score", score); } render(); };

  MP.init({
    game: "popitduell", title: "Pop-It zu zweit", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (cfg) {
      var k;
      if (cfg.mode !== mode || (cfg.watch && !cfg.again)) { score = cfg.mode === "cpu" ? store.get("pd.score", { a: 0, b: 0 }) : { a: 0, b: 0 }; }
      mode = cfg.mode; level = cfg.level || level; starter = 1;
      newGame();
      if (mode === "online" && cfg.moves) {
        for (k = 0; k < cfg.moves.length; k++) {
          var m = cfg.moves[k].d;
          if (m && legalMove(b, m) && !over) { playOut(m, true, true); }
        }
        render();
      }
    },
    idle: function () { return !anim; },
    remote: function (m) {
      if (mode !== "online" || over || anim || turn === myP() || !legalMove(b, m)) { return; }
      playOut(m, true);
    },
    state: function (s) {                                    // läuft die Online-Partie noch (auch Aufgabe/Abbruch)?
      var on = s.status === "playing";
      if (on !== live) { live = on; render(); }
    }
  });

  /* Testhaken */
  w.__pd = { s: function () { return { b: b, turn: turn, over: over, loser: loser, cur: cur, mode: mode, anim: anim }; }, tap: tap, done: done,
    moverWins: moverWins, allMoves: allMoves, runs: runs, cpuMove: cpuMove, level: function (l) { level = l; } };
})(window, document);
