/* edding – Dame (deutsche Regeln). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js, einzel.js und mehrspieler.js.

   8×8, gespielt auf den dunklen Feldern, je 12 Steine; Weiß beginnt. Steine ziehen ein Feld schräg vorwärts und
   schlagen schräg vorwärts und rückwärts, indem sie über einen gegnerischen Stein auf das freie Feld dahinter springen.
   Es herrscht Schlagzwang (bei mehreren Möglichkeiten freie Wahl); ein Mehrfachschlag muss zu Ende geführt werden.
   Geschlagene Steine bleiben bis zum Ende des Zugs liegen und dürfen nicht zweimal übersprungen werden.
   Ein Stein, der seinen Zug auf der gegnerischen Grundlinie beendet, wird zur Dame. Die Dame zieht und schlägt über
   beliebig viele freie Felder (fliegende Dame). Wer keinen Zug mehr hat, verliert. Unentschieden nach 30 Zügen
   hintereinander, in denen nur Damen ziehen und nichts geschlagen wird.
   Felder 0–63 (Zeile*8+Spalte), Zeile 0 oben (Schwarz), Zeile 7 unten (Weiß). Online wird ein Zug als Feldfolge geschickt. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, EMPTY = 0, WM = 1, BM = 2, WK = 3, BK = 4, DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  var box = $("#dmBoard"), G = E.canvas(box, 480, 1.0, function () { draw(); }), ctx = G.ctx;
  var mode = "cpu", level = "mid", score = store.get("dm.score", { a: 0, b: 0, d: 0 });
  var b, turn, over = false, result = 0, quiet = 0, sel = -1, prefix = [], moves = [], last = null, cpuT = 0, anim = null;
  var run = E.loop(step);

  function owner(v) { return v === WM || v === WK ? 1 : v === BM || v === BK ? 2 : 0; }
  function king(v) { return v === WK || v === BK; }
  function rc(i) { return [i >> 3, i & 7]; }
  function sq(r, c) { return r < 0 || c < 0 || r > 7 || c > 7 ? -1 : r * 8 + c; }
  function fresh() {
    var a = [], i, r, c;
    for (i = 0; i < 64; i++) { r = i >> 3; c = i & 7; a.push((r + c) % 2 === 1 ? (r < 3 ? BM : r > 4 ? WM : EMPTY) : EMPTY); }
    return a;
  }

  /* ---------- Zuggenerator ---------- */
  /* Alle Schlagfolgen von Feld from: [{path:[…], caps:[…]}], jeweils bis zum Ende ausgeführt */
  function capturesFrom(a, from, p) {
    var out = [], v = a[from], isK = king(v);
    function dfs(pos, path, caps) {
      var any = false, k, r0 = pos >> 3, c0 = pos & 7;
      for (k = 0; k < 4; k++) {
        var dr = DIRS[k][0], dc = DIRS[k][1], r = r0 + dr, c = c0 + dc, s;
        if (isK) { while ((s = sq(r, c)) >= 0 && (a[s] === EMPTY || s === from)) { r += dr; c += dc; } }
        s = sq(r, c);
        if (s < 0 || owner(a[s]) !== 3 - p || caps.indexOf(s) >= 0) { continue; }
        var r2 = r + dr, c2 = c + dc, t;
        while ((t = sq(r2, c2)) >= 0 && (a[t] === EMPTY || t === from)) {
          any = true;
          dfs(t, path.concat([t]), caps.concat([s]));
          if (!isK) { break; }
          r2 += dr; c2 += dc;
        }
      }
      if (!any && caps.length) { out.push({ path: path, caps: caps }); }
    }
    dfs(from, [from], []);
    return out;
  }
  function legal(a, p) {
    var caps = [], simple = [], i, k, v;
    for (i = 0; i < 64; i++) { if (owner(a[i]) === p) { caps = caps.concat(capturesFrom(a, i, p)); } }
    if (caps.length) { return caps; }                          // Schlagzwang
    for (i = 0; i < 64; i++) {
      v = a[i];
      if (owner(v) !== p) { continue; }
      var r0 = i >> 3, c0 = i & 7;
      for (k = 0; k < 4; k++) {
        var dr = DIRS[k][0], dc = DIRS[k][1];
        if (!king(v) && dr !== (p === 1 ? -1 : 1)) { continue; }
        var r = r0 + dr, c = c0 + dc, s;
        while ((s = sq(r, c)) >= 0 && a[s] === EMPTY) { simple.push({ path: [i, s], caps: [] }); if (!king(v)) { break; } r += dr; c += dc; }
      }
    }
    return simple;
  }
  /* Zug ausführen (auf Kopie oder echtem Brett); gibt zurück, ob umgewandelt wurde */
  function apply(a, m) {
    var from = m.path[0], to = m.path[m.path.length - 1], v = a[from], k;
    a[from] = EMPTY;
    for (k = 0; k < m.caps.length; k++) { a[m.caps[k]] = EMPTY; }
    var r = to >> 3, prom = false;
    if (v === WM && r === 0) { v = WK; prom = true; } else if (v === BM && r === 7) { v = BK; prom = true; }
    a[to] = v;
    return prom;
  }

  /* ---------- Gerät: Alpha-Beta ---------- */
  function evalB(a, p) {
    var s = 0, i, v, r, c;
    for (i = 0; i < 64; i++) {
      v = a[i]; if (!v) { continue; }
      r = i >> 3; c = i & 7;
      var val = king(v) ? 330 : 100 + (owner(v) === 1 ? (6 - r) : (r - 1)) * 4 + (c > 1 && c < 6 ? 4 : 0) + ((owner(v) === 1 && r === 7) || (owner(v) === 2 && r === 0) ? 6 : 0);
      s += owner(v) === p ? val : -val;
    }
    return s;
  }
  function search(a, p, depth, alpha, beta) {
    var ms = legal(a, p), i, best = -1e9, v;
    if (!ms.length) { return -100000 - depth; }
    if (depth <= 0 && !ms[0].caps.length) { return evalB(a, p); }
    if (depth <= -4) { return evalB(a, p); }                     // Schlagketten etwas weiter rechnen
    for (i = 0; i < ms.length; i++) {
      var c = a.slice(); apply(c, ms[i]);
      v = -search(c, 3 - p, depth - 1, -beta, -alpha);
      if (v > best) { best = v; } if (best > alpha) { alpha = best; } if (alpha >= beta) { break; }
    }
    return best;
  }
  function cpuMove() {
    var ms = legal(b, turn), i, best = -1e10, pick = ms[0], depth = level === "hard" ? 6 : level === "mid" ? 4 : 2;
    if (level === "easy" && Math.random() < 0.35) { return ms[rnd(ms.length)]; }
    for (i = 0; i < ms.length; i++) {
      var c = b.slice(); apply(c, ms[i]);
      var v = -search(c, 3 - turn, depth - 1, -1e9, 1e9) + Math.random() * (level === "hard" ? 1 : 12);
      if (v > best) { best = v; pick = ms[i]; }
    }
    return pick;
  }

  /* ---------- Ablauf ---------- */
  var myP = function () { return MP.watching() ? 0 : MP.seat() === MP.first() ? 1 : 2; };   // 0 = schaut nur zu
  var seatOf = function (p) { return p === 1 ? MP.first() : 1 - MP.first(); };
  function bottom() { return mode === "online" ? myP() || 1 : 1; }
  function name(p) {
    var col = p === 1 ? "Weiß" : "Schwarz";
    if (mode === "local") { return col; }
    if (mode === "online") { return (p === myP() ? "Du" : MP.names()[seatOf(p)] || "Gegner") + " (" + col + ")"; }
    return (p === 1 ? "Du" : "Gerät") + " (" + col + ")";
  }
  function isCpu() { return mode === "cpu" && turn === 2 && !over; }
  function locked() { return over || !!anim || isCpu() || (mode === "online" && turn !== myP()); }
  function newGame() {
    clearTimeout(cpuT);
    b = fresh(); over = false; result = 0; quiet = 0; sel = -1; prefix = []; last = null; anim = null;
    turn = 1;
    moves = legal(b, turn);
    render();
    if (isCpu()) { cpuGo(); }
  }
  function finish(r) {                                         // r: 1/2 Sieger, 3 unentschieden
    over = true; result = r; sel = -1;
    if (r === 3) { score.d++; } else if ((MP.watching() ? seatOf(r) === 0 : mode === "online" ? r === myP() : r === 1)) { score.a++; } else { score.b++; }
    if (mode === "cpu") { store.set("dm.score", score); }
    if (mode === "online") { MP.end(r === 3 ? -1 : seatOf(r)); }
    setTimeout(function () { SND.end(r === 3 || MP.watching() ? null : mode === "local" || r === (mode === "online" ? myP() : 1)); }, 700);
    render();
  }
  function play(m, fromRemote, silent) {
    var onlyKings = king(b[m.path[0]]) && !m.caps.length;
    if (!silent) { anim = { m: m, t: 0, v: b[m.path[0]], h: 0 }; }
    apply(b, m);
    last = m; sel = -1; prefix = [];
    quiet = onlyKings ? quiet + 1 : 0;
    if (mode === "online" && !fromRemote && !silent) { MP.send({ p: m.path }); }
    turn = 3 - turn;
    moves = legal(b, turn);
    if (!moves.length) { if (!silent) { finish(3 - turn); } else { over = true; result = 3 - turn; } }
    else if (quiet >= 30) { if (!silent) { finish(3); } else { over = true; result = 3; } }
    if (!silent) { render(); run(); if (isCpu()) { cpuGo(); } }
  }
  function cpuGo() { cpuT = setTimeout(function () { if (isCpu() && !anim) { play(cpuMove()); } else if (isCpu()) { cpuGo(); } }, 450); }
  /* Feld angetippt: Stein wählen, dann Ziel bzw. bei Mehrfachschlag Feld für Feld */
  function tapSq(s) {
    if (over) { if (mode !== "online") { newGame(); } return; }
    if (locked() || s < 0) { return; }
    var k, cand;
    if (prefix.length) {
      var nextOk = [], full = null;
      for (k = 0; k < moves.length; k++) {
        var p = moves[k].path, ok = true, j;
        for (j = 0; j < prefix.length; j++) { if (p[j] !== prefix[j]) { ok = false; } }
        if (ok && p[prefix.length] === s) { nextOk.push(moves[k]); if (p.length === prefix.length + 1) { full = moves[k]; } }
      }
      if (full && nextOk.length === 1) { play(full); return; }
      if (nextOk.length) { prefix.push(s); render(); return; }
    }
    cand = [];
    for (k = 0; k < moves.length; k++) { if (moves[k].path[0] === s) { cand.push(moves[k]); } }
    if (cand.length) { prefix = [s]; sel = s; render(); return; }
    if (owner(b[s]) === turn) { render(moves.length && moves[0].caps.length ? "Schlagzwang: du musst schlagen" : "Dieser Stein kann nicht ziehen"); return; }
    prefix = []; sel = -1; render();
  }
  function targets() {                                         // nächste mögliche Felder der aktuellen Auswahl
    var out = [], k, j, p, ok;
    if (!prefix.length) { return out; }
    for (k = 0; k < moves.length; k++) {
      p = moves[k].path; ok = true;
      for (j = 0; j < prefix.length; j++) { if (p[j] !== prefix[j]) { ok = false; } }
      if (ok && p.length > prefix.length && out.indexOf(p[prefix.length]) < 0) { out.push(p[prefix.length]); }
    }
    return out;
  }

  /* ---------- Anzeige ---------- */
  function msg() {
    if (over) {
      if (result === 3) { return "Unentschieden – 30 Züge ohne Schlagen nur mit Damen"; }
      if (mode === "local" || MP.watching()) { return name(result) + " gewinnt"; }
      return result === (mode === "online" ? myP() : 1) ? "Gewonnen!" : (mode === "online" ? "Verloren" : "Das Gerät gewinnt");
    }
    if (isCpu()) { return "Das Gerät überlegt …"; }
    if (mode === "online" && turn !== myP()) { return name(turn) + " ist dran …"; }
    var who = mode === "local" ? name(turn) + ": " : "Du bist dran" + (moves.length && moves[0].caps.length ? " – Schlagzwang!" : "");
    if (mode === "local") { return who + (moves.length && moves[0].caps.length ? "Schlagzwang!" : "am Zug"); }
    return who;
  }
  function render(note) {
    if (!b) { return; }
    var cnt = [0, 0, 0], i;
    for (i = 0; i < 64; i++) { cnt[owner(b[i])]++; }
    $("#dmMsg").textContent = note || msg();
    $("#dmA").textContent = score.a; $("#dmB").textContent = score.b; $("#dmD").textContent = score.d;
    $("#dmAl").textContent = mode === "local" ? "Weiß" : MP.watching() ? MP.seatName(0) : mode === "online" ? "Siege" : "Du";
    $("#dmBl").textContent = mode === "local" ? "Schwarz" : MP.watching() ? MP.seatName(1) : mode === "online" ? "Niederlagen" : "Gerät";
    $("#dmCnt").textContent = "Steine: Weiß " + cnt[1] + " · Schwarz " + cnt[2];
    $("#dmNew").disabled = mode === "online";
    draw();
  }
  function scr(i) {                                            // Bildschirmposition eines Felds (Brett gedreht, wenn Schwarz unten)
    var r = i >> 3, c = i & 7, cs = G.W / 8;
    if (bottom() === 2) { r = 7 - r; c = 7 - c; }
    return [c * cs, r * cs, cs];
  }
  function piece(x, y, cs, v) {
    var white = owner(v) === 1, r = cs * 0.38;
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.arc(x + cs * 0.03, y + cs * 0.05, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = white ? "#f4efe6" : "#2a2420"; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = white ? "#b9ad98" : "#5a4f47"; ctx.lineWidth = cs * 0.04; ctx.beginPath(); ctx.arc(x, y, r * 0.68, 0, Math.PI * 2); ctx.stroke();
    if (king(v)) {
      ctx.fillStyle = "#e0a82e"; ctx.beginPath();
      ctx.moveTo(x - r * 0.5, y + r * 0.25); ctx.lineTo(x - r * 0.5, y - r * 0.25); ctx.lineTo(x - r * 0.25, y); ctx.lineTo(x, y - r * 0.38);
      ctx.lineTo(x + r * 0.25, y); ctx.lineTo(x + r * 0.5, y - r * 0.25); ctx.lineTo(x + r * 0.5, y + r * 0.25); ctx.closePath(); ctx.fill();
    }
  }
  function draw() {
    if (!b) { return; }
    var i, p, tg = targets(), cs = G.W / 8, movable = {};
    if (!locked()) { for (i = 0; i < moves.length; i++) { movable[moves[i].path[0]] = 1; } }
    for (i = 0; i < 64; i++) {
      p = scr(i);
      ctx.fillStyle = ((i >> 3) + (i & 7)) % 2 ? "#a8794e" : "#efdcb8"; ctx.fillRect(p[0], p[1], cs + 0.5, cs + 0.5);
      if (last && last.path.indexOf(i) >= 0) { ctx.fillStyle = "rgba(255,215,64,.28)"; ctx.fillRect(p[0], p[1], cs, cs); }
      if (prefix.indexOf(i) >= 0) { ctx.fillStyle = "rgba(33,150,243,.35)"; ctx.fillRect(p[0], p[1], cs, cs); }
      else if (movable[i] && !prefix.length) { ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 2; ctx.strokeRect(p[0] + 2, p[1] + 2, cs - 4, cs - 4); }
    }
    for (i = 0; i < 64; i++) {
      if (!b[i] || (anim && anim.m.path[anim.m.path.length - 1] === i)) { continue; }
      p = scr(i); piece(p[0] + cs / 2, p[1] + cs / 2, cs, b[i]);
    }
    if (anim) {                                                 // ziehender Stein gleitet die Feldfolge entlang
      var path = anim.m.path, seg = Math.min(path.length - 2, Math.floor(anim.t)), f = Math.min(1, anim.t - seg), a = scr(path[seg]), z = scr(path[seg + 1]);
      for (i = 0; i < anim.m.caps.length; i++) { if (i >= seg) { var q = scr(anim.m.caps[i]); ctx.globalAlpha = 0.5; piece(q[0] + cs / 2, q[1] + cs / 2, cs, owner(anim.v) === 1 ? BM : WM); ctx.globalAlpha = 1; } }
      piece(a[0] + (z[0] - a[0]) * f + cs / 2, a[1] + (z[1] - a[1]) * f + cs / 2, cs, b[path[path.length - 1]]);
    }
    for (i = 0; i < tg.length; i++) { p = scr(tg[i]); ctx.fillStyle = "rgba(76,175,80,.85)"; ctx.beginPath(); ctx.arc(p[0] + cs / 2, p[1] + cs / 2, cs * 0.14, 0, Math.PI * 2); ctx.fill(); }
  }
  function step(dt) {
    if (!anim) { return false; }
    anim.t += dt * 5.5;
    while (anim.h < Math.min(Math.floor(anim.t), anim.m.path.length - 1)) { anim.h++; SND.play(anim.m.caps.length ? "schlag" : "zug"); }   // Ton bei jeder Landung
    if (anim.t >= anim.m.path.length - 1) { anim = null; render(); if (isCpu()) { cpuGo(); } return false; }
    draw();
    return true;
  }

  E.pointer(G.cv, {
    down: function (p) {
      var cs = G.W / 8, c = Math.floor(p.x / cs), r = Math.floor(p.y / cs);
      if (bottom() === 2) { r = 7 - r; c = 7 - c; }
      tapSq(sq(r, c));
    }
  });
  $("#dmNew").onclick = function () { if (mode !== "online") { newGame(); } };
  $("#dmReset").onclick = function () { score = { a: 0, b: 0, d: 0 }; if (mode === "cpu") { store.set("dm.score", score); } render(); };

  MP.init({
    game: "dame", title: "Dame", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (cfg) {
      var k;
      if (cfg.mode !== mode || (cfg.watch && !cfg.again)) { score = cfg.mode === "cpu" ? store.get("dm.score", { a: 0, b: 0, d: 0 }) : { a: 0, b: 0, d: 0 }; }
      mode = cfg.mode; level = cfg.level || level;
      newGame();
      if (mode === "online" && cfg.moves) {
        for (k = 0; k < cfg.moves.length; k++) { var m = find(cfg.moves[k].d); if (m && !over) { play(m, true, true); } }
        render();
      }
    },
    idle: function () { return !anim; },
    remote: function (dd) {
      if (mode !== "online" || over || turn === myP()) { return; }
      var m = find(dd); if (m) { play(m, true); }
    }
  });
  function find(dd) {
    if (!dd || !dd.p) { return null; }
    for (var k = 0; k < moves.length; k++) { if (moves[k].path.join(",") === dd.p.join(",")) { return moves[k]; } }
    return null;
  }

  /* Testhaken */
  w.__dm = { s: function () { return { b: b, turn: turn, over: over, result: result, moves: moves, mode: mode, anim: !!anim, prefix: prefix }; }, legal: legal, apply: apply,
    play: function (m) { play(m); }, tap: tapSq, cpuMove: cpuMove, level: function (l) { level = l; }, set: function (a, t) { b = a; turn = t; moves = legal(b, turn); render(); } };
})(window, document);
