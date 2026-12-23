/* edding – Backgammon. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js ($, store, rnd, fitWidth), mehrspieler.js und wuerfelspiel.js (WS).

   Regeln: Zwei Würfel, Pasch zählt viermal. Möglichst viele Augen müssen gesetzt werden; geht nur ein Würfel, dann
   wenn möglich der höhere. Einzelne Steine (Blots) können geschlagen werden und müssen von der Bar wieder einsteigen.
   Sind alle 15 Steine im Heimfeld, wird ausgewürfelt. Gammon (Gegner hat noch keinen Stein draußen) zählt doppelt,
   Backgammon (zusätzlich ein Stein auf der Bar oder in deinem Heimfeld) dreifach. Ohne Dopplerwürfel.
   Brett: Punkt 1–24. Spieler 1 zieht von 24 nach 1 (Heimfeld 1–6), Spieler 2 von 1 nach 24 (Heimfeld 19–24).
   Bar: von 25 (Spieler 1) bzw. 0 (Spieler 2); Auswürfeln: nach 0 (Spieler 1) bzw. 25 (Spieler 2).
   Online wird ein ganzer Zug als {d: [Würfel], m: [[von, nach], …]} geschickt. */
(function (w, d) {
  "use strict";
  var mode = "cpu", level = "mid", score = store.get("bg.score", { a: 0, b: 0 });
  var S, turn, dice, left, seqs, played, start, phase, over, winner, pts, starter = 1, cpuT = 0, sel = -1, anim = false, spinUntil = 0, fly = null, run = null;
  var cv = $("#bgCv"), ctx = cv.getContext("2d"), box = $("#bgBoard"), W = 0, H = 0;

  /* ---------- Regeln ---------- */
  function fresh() {
    var b = [], i;
    for (i = 0; i < 26; i++) { b.push(0); }
    b[24] = 2; b[13] = 5; b[8] = 3; b[6] = 5;          // Spieler 1 (positiv)
    b[1] = -2; b[12] = -5; b[17] = -3; b[19] = -5;     // Spieler 2 (negativ)
    return { b: b, bar: [0, 0, 0], off: [0, 0, 0] };
  }
  function copy(s) { return { b: s.b.slice(), bar: s.bar.slice(), off: s.off.slice() }; }
  function own(s, p, i) { return p === 1 ? s.b[i] > 0 : s.b[i] < 0; }
  function cnt(s, p, i) { return p === 1 ? Math.max(0, s.b[i]) : Math.max(0, -s.b[i]); }
  function allHome(s, p) {
    if (s.bar[p]) { return false; }
    for (var i = 1; i <= 24; i++) { if (cnt(s, p, i) && (p === 1 ? i > 6 : i < 19)) { return false; } }
    return true;
  }
  /* einzelne Teilzüge für einen Würfel */
  function singles(s, p, dv) {
    var out = [], i, to, dir = p === 1 ? -1 : 1, barFrom = p === 1 ? 25 : 0, home = allHome(s, p), far, k;
    function open(t) { return p === 1 ? s.b[t] >= -1 : s.b[t] <= 1; }
    if (s.bar[p]) { to = barFrom + dir * dv; if (open(to)) { out.push([barFrom, to]); } return out; }
    for (i = 1; i <= 24; i++) {
      if (!own(s, p, i)) { continue; }
      to = i + dir * dv;
      if (to >= 1 && to <= 24) { if (open(to)) { out.push([i, to]); } }
      else if (home) {
        // genau raus oder mit höherem Wurf vom höchsten Punkt
        var exact = p === 1 ? i === dv : 25 - i === dv;
        if (exact) { out.push([i, p === 1 ? 0 : 25]); continue; }
        far = true;
        for (k = 1; k <= 24; k++) { if (own(s, p, k) && (p === 1 ? k > i : k < i)) { far = false; } }
        if (far) { out.push([i, p === 1 ? 0 : 25]); }
      }
    }
    return out;
  }
  function apply(s, p, m) {
    var from = m[0], to = m[1], sign = p === 1 ? 1 : -1;
    if (from === 25 || from === 0) { s.bar[p]--; } else { s.b[from] -= sign; }
    if (to === 0 || to === 25) { s.off[p]++; return; }
    if (s.b[to] === -sign) { s.b[to] = 0; s.bar[3 - p]++; }   // schlagen
    s.b[to] += sign;
  }
  /* alle vollständigen Züge (Listen von Teilzügen), mit der Pflicht, möglichst viele / den höheren Würfel zu nutzen */
  function allSeqs(s, p, ds) {
    var res = [], seen = {}, max = 0;
    function rec(st, rest, path) {
      var tried = {}, i, ms, j, ns, key;
      if (!rest.length) { res.push(path); return; }
      var any = false;
      for (i = 0; i < rest.length; i++) {
        if (tried[rest[i]]) { continue; } tried[rest[i]] = 1;
        ms = singles(st, p, rest[i]);
        for (j = 0; j < ms.length; j++) {
          any = true;
          ns = copy(st); apply(ns, p, ms[j]);
          rec(ns, rest.slice(0, i).concat(rest.slice(i + 1)), path.concat([[ms[j][0], ms[j][1], rest[i]]]));
        }
      }
      if (!any) { res.push(path); }
    }
    rec(s, ds, []);
    var i, out = [];
    for (i = 0; i < res.length; i++) { if (res[i].length > max) { max = res[i].length; } }
    for (i = 0; i < res.length; i++) {
      if (res[i].length !== max) { continue; }
      var key = res[i].map(function (m) { return m[0] + ">" + m[1]; }).join(",");
      if (!seen[key]) { seen[key] = 1; out.push(res[i]); }
    }
    if (max === 1 && ds.length === 2 && ds[0] !== ds[1]) {      // nur ein Würfel nutzbar: den höheren, wenn möglich
      var hi = Math.max(ds[0], ds[1]), withHi = out.filter(function (q) { return q[0][2] === hi; });
      if (withHi.length) { out = withHi; }
    }
    return max ? out : [];
  }
  function pip(s, p) { var n = 0, i; for (i = 1; i <= 24; i++) { n += cnt(s, p, i) * (p === 1 ? i : 25 - i); } return n + s.bar[p] * 25; }

  /* ---------- Gegner Gerät ---------- */
  function evalS(s, p) {
    var q = 3 - p, v = (pip(s, q) - pip(s, p)) * 1.0, i, c, k, run = 0, threat, j, dist;
    v += s.off[p] * 3 - s.off[q] * 3 + s.bar[q] * (level === "hard" ? 9 : 6) - s.bar[p] * 6;
    for (i = 1; i <= 24; i++) {
      c = cnt(s, p, i);
      if (c >= 2) {
        v += 2; run++; if (run >= 3) { v += run; }
        if (p === 1 ? i <= 6 : i >= 19) { v += 3; }
        if (level === "hard" && (p === 1 ? i >= 19 : i <= 6)) { v += 1.5; }      // Anker im gegnerischen Heimfeld
      } else { run = 0; }
      if (c === 1) {
        threat = 0;
        for (j = 1; j <= 24; j++) {
          if (!cnt(s, q, j)) { continue; }
          dist = q === 1 ? j - i : i - j;
          if (dist >= 1 && dist <= 6) { threat += 2; } else if (dist >= 7 && dist <= 12) { threat += 1; }
        }
        if (s.bar[q]) { dist = q === 1 ? 25 - i : i; if (dist >= 1 && dist <= 6) { threat += 2; } }
        v -= threat * (level === "hard" ? 1.6 : 1.1) * (allHome(s, q) && !s.bar[q] ? 0.2 : 1);
      }
    }
    return v;
  }
  function cpuSeq(p) {
    if (!seqs.length) { return []; }
    if (level === "easy" && rnd(100) < 50) { return seqs[rnd(seqs.length)]; }
    var best = seqs[0], bv = -1e9, i, j, s, v;
    for (i = 0; i < seqs.length; i++) {
      s = copy(S); for (j = 0; j < seqs[i].length; j++) { apply(s, p, seqs[i][j]); }
      v = evalS(s, p) + Math.random() * 0.5;
      if (s.off[p] === 15) { v = 1e6; }
      if (v > bv) { bv = v; best = seqs[i]; }
    }
    return best;
  }

  /* ---------- Ablauf ---------- */
  var myP = function () { return MP.watching() ? 0 : MP.seat() === MP.first() ? 1 : 2; };   // 0 = schaut nur zu
  var seatOf = function (p) { return p === 1 ? MP.first() : 1 - MP.first(); };
  function me() { return mode === "online" ? myP() || 1 : 1; }
  function isCpu() { return mode === "cpu" && turn === 2 && !over; }
  function locked() { return over || anim || !!fly || +new Date() < spinUntil || isCpu() || (mode === "online" && turn !== myP()); }
  function name(p) {
    if (mode === "local") { return p === 1 ? "Weiß" : "Schwarz"; }
    if (mode === "online") { return p === myP() ? "Du" : MP.names()[seatOf(p)] || "Gegner"; }
    return p === 1 ? "Du" : "Gerät";
  }
  function newGame() {
    clearTimeout(cpuT); if (run) { run.stop(); run = null; } fly = null;
    S = fresh(); over = false; winner = 0; pts = 0; dice = []; left = []; seqs = []; played = []; sel = -1; anim = false;
    if (mode === "online") { turn = 1; } else { turn = starter; starter = 3 - starter; }
    phase = "roll"; render(); auto();
  }
  function roll(given) {
    if (phase !== "roll" || over) { return; }
    var a = given ? given[0] : 1 + rnd(6), b = given ? given[1] : 1 + rnd(6);
    dice = [a, b]; left = a === b ? [a, a, a, a] : [a, b];
    start = copy(S); played = []; sel = -1;
    seqs = allSeqs(S, turn, left);
    phase = "move";
    if (!quietRoll) {
      SND.play("wuerfel", { n: 2 });
      // die Würfel rollen kurz, bevor die Augen stehen bleiben
      spinUntil = +new Date() + 560;
      (function spin() { render(); if (+new Date() < spinUntil) { setTimeout(spin, 70); } else { render(); } })();
    } else { render(); }
    if (!seqs.length && (!given || (mode === "online" && turn === myP() && !quietRoll))) {
      setTimeout(function () { if (phase === "move" && !seqs.length) { commit(); } }, 1400);
    }
  }
  var quietRoll = false, waiting = false;
  /* nächste mögliche Teilzüge: Präfix eines erlaubten Zuges */
  function nextMoves() {
    var out = [], seen = {}, i, j, ok, m;
    for (i = 0; i < seqs.length; i++) {
      if (seqs[i].length <= played.length) { continue; }
      ok = true;
      for (j = 0; j < played.length; j++) { if (seqs[i][j][0] !== played[j][0] || seqs[i][j][1] !== played[j][1]) { ok = false; break; } }
      if (!ok) { continue; }
      m = seqs[i][played.length];
      if (!seen[m[0] + ">" + m[1]]) { seen[m[0] + ">" + m[1]] = 1; out.push(m); }
    }
    return out;
  }
  /* Teilzug setzen; der Stein gleitet zum Ziel, ein geschlagener danach auf die Bar. then() läuft, wenn alles liegt */
  function doMove(m, silent, then) {
    var to = m[1], p = turn, q = 3 - p, hit = to > 0 && to < 25 && S.b[to] === (p === 1 ? -1 : 1), before = copy(S), mid, k, a, b;
    apply(S, turn, m); played.push(m);
    k = left.indexOf(m[2]); if (k >= 0) { left.splice(k, 1); }
    sel = -1;
    function end() {
      fly = null; run = null;
      if (S.off[turn] === 15) { finish(); return; }
      render(); if (then) { then(); }
    }
    if (silent) { end(); return; }
    // before: Brett ohne den gleitenden Stein, mid: Brett ohne den geschlagenen
    a = spot(before, p, m[0]); take(before, p, m[0]); mid = copy(S); b = spot(S, p, to);
    fly = { v: before, p: p, x: a[0], y: a[1] };
    render();
    run = WS.glide([{ p: [a, b], ms: 320, pause: 60 }], moveFly, function () {
      if (!hit) { end(); return; }
      a = spot(mid, q, q === 1 ? 25 : 0); mid.bar[q]--;
      fly = { v: mid, p: q, x: b[0], y: b[1] };
      run = WS.glide([{ p: [b, a], ms: 320, pause: 60 }], moveFly, end);
    }, function () { if (fly.v === before) { SND.play(to === 0 || to === 25 ? "stein" : hit ? "schlag" : "zug"); } });
  }
  function moveFly(x, y) { fly.x = x; fly.y = y; draw(); }
  function take(s, p, i) { if (i === 0 || i === 25) { s.bar[p]--; } else { s.b[i] -= p === 1 ? 1 : -1; } }
  function undo() {
    if (!played.length || locked()) { return; }
    S = copy(start); var p = played.slice(0, -1); played = []; left = dice[0] === dice[1] ? [dice[0], dice[0], dice[0], dice[0]] : dice.slice();
    for (var i = 0; i < p.length; i++) { doMove(p[i], true); }
    sel = -1; render();
  }
  function commit() {
    if (mode === "online" && turn === myP()) { MP.send({ m: played.map(function (x) { return [x[0], x[1]]; }), nx: seatOf(3 - turn) }); }
    turn = 3 - turn; phase = "roll"; dice = []; left = []; seqs = []; played = []; sel = -1;
    render(); auto();
  }
  function finish() {
    over = true; winner = turn; phase = "end"; anim = false;
    var q = 3 - turn, i, back = false;
    pts = 1;
    if (!S.off[q]) {
      pts = 2;
      if (S.bar[q]) { back = true; }
      for (i = 1; i <= 24; i++) { if (cnt(S, q, i) && (turn === 1 ? i <= 6 : i >= 19)) { back = true; } }
      if (back) { pts = 3; }
    }
    if (mode !== "online") { if (winner === 1) { score.a += pts; } else { score.b += pts; } store.set("bg.score", score); }
    if (mode === "online") {
      if (turn === myP()) { MP.send({ m: played.map(function (x) { return [x[0], x[1]]; }), nx: seatOf(3 - turn) }); }
      MP.end(seatOf(winner));
    }
    setTimeout(function () { SND.end(MP.watching() ? null : mode === "local" || winner === me()); }, 400);
    render();
  }
  function auto() {
    clearTimeout(cpuT);
    if (!isCpu()) { return; }
    cpuT = setTimeout(function () {
      roll();
      var sq = cpuSeq(2), k = 0;
      anim = true;
      function step() {
        if (k >= sq.length) { anim = false; cpuT = setTimeout(commit, 500); return; }
        doMove(sq[k++], false, function () { cpuT = setTimeout(step, 200); });
      }
      cpuT = setTimeout(step, 750);                  // erst die Würfel ausrollen lassen
    }, 700);
  }
  function remote(dd) {
    var k = 0;
    anim = true;
    (function step() {
      if (over) { anim = false; render(); return; }
      if (k >= dd.m.length) { anim = false; turn = 3 - turn; phase = "roll"; dice = []; left = []; seqs = []; played = []; render(); return; }
      var m = dd.m[k++], opts = nextMoves(), i, mm = null;
      for (i = 0; i < opts.length; i++) { if (opts[i][0] === m[0] && opts[i][1] === m[1]) { mm = opts[i]; } }
      if (!mm) { mm = [m[0], m[1], Math.abs(m[1] - m[0])]; }
      doMove(mm, false, function () { cpuT = setTimeout(step, 200); });
    })();
  }
  function replay(dd) {
    if (dd.r) { quietRoll = true; roll(dd.r); quietRoll = false; return; }
    if (!dd.m || phase !== "move") { return; }
    for (var k = 0; k < dd.m.length && !over; k++) {
      var opts = nextMoves(), mm = null, i;
      for (i = 0; i < opts.length; i++) { if (opts[i][0] === dd.m[k][0] && opts[i][1] === dd.m[k][1]) { mm = opts[i]; } }
      apply(S, turn, mm || [dd.m[k][0], dd.m[k][1], 0]); played.push(mm || dd.m[k]);
      if (S.off[turn] === 15) { over = true; winner = turn; phase = "end"; }
    }
    if (!over) { turn = 3 - turn; phase = "roll"; dice = []; left = []; seqs = []; played = []; }
  }
  function msg() {
    if (over) {
      var w2 = pts === 3 ? " (Backgammon, 3 Punkte)" : pts === 2 ? " (Gammon, 2 Punkte)" : "";
      if (mode === "local" || MP.watching()) { return name(winner) + " gewinnt" + w2 + "!"; }
      return (winner === me() ? "Du gewinnst" : mode === "online" ? "Gegner gewinnt" : "Das Gerät gewinnt") + w2 + (winner === me() ? "!" : ".");
    }
    if (isCpu() || anim || (mode === "online" && turn !== myP())) {      // wer zuschaut, sieht den Wurf, bis der Nächste dran ist
      return name(turn) + (!dice.length ? " ist dran …" : +new Date() < spinUntil ? " würfelt …" : " hat " + dice.join(" und ") + " gewürfelt");
    }
    var who = mode === "local" ? name(turn) + ": " : "";
    if (phase === "roll") { return who + "Würfeln"; }
    if (!seqs.length) { return who + dice.join(" und ") + " – kein Zug möglich"; }
    if (!nextMoves().length) { return who + "Zug fertig – bestätigen oder zurücknehmen"; }
    return who + "Noch zu setzen: " + left.join(", ") + (S.bar[turn] ? " – erst von der Bar" : "");
  }

  /* ---------- Zeichnen ---------- */
  var geo = {};
  function dispPt(i) { return me() === 1 ? i : 25 - i; }     // eigenes Heimfeld immer unten rechts
  function ptX(dp) {   // Mitte des Punktes (Anzeige-Nummer 1–24)
    var colW = geo.cw, x;
    if (dp <= 12) { x = dp <= 6 ? geo.R - (dp - 0.5) * colW : geo.L + (12 - dp + 0.5) * colW; }
    else { x = dp <= 18 ? geo.L + (dp - 13 + 0.5) * colW : geo.R - (24 - dp + 0.5) * colW; }
    return x;
  }
  function size() {
    W = fitWidth(560, 0.78, box); H = Math.round(W * 0.78);
    var r = w.devicePixelRatio || 1;
    cv.style.width = W + "px"; cv.style.height = H + "px"; box.style.width = W + "px";
    cv.width = Math.round(W * r); cv.height = Math.round(H * r); ctx.setTransform(r, 0, 0, r, 0, 0);
    var tray = W * 0.09, bar = W * 0.07, inner = W - tray - 8;
    geo = { tray: tray, bar: bar, cw: (inner - bar) / 12, top: 6, bot: H - 6 };
    geo.L = 4; geo.midL = geo.L + geo.cw * 6; geo.midR = geo.midL + bar; geo.R = geo.midR + geo.cw * 6;
    // rechter Block beginnt nach der Bar: ptX für dp 1–6 rechnet von geo.R rückwärts
  }
  function C() { return (w.UI && w.UI.c) || { sf: "#fff", sf2: "#eee", tx: "#111", mu: "#888", ac: "#1F3A5F", acs: "#dde", bd: "#ccc", err: "#c00" }; }
  /* Mitte des obersten Steins von Spieler p auf Punkt i; 0/25 = Ablage oder Bar, je nachdem, wohin p zieht */
  function stackStep(n, r) { return Math.min(2 * r, ((geo.bot - geo.top) * 0.42 - r) / Math.max(1, n - 1)); }
  function spot(s, p, i) {
    var r = geo.cw * 0.46, mine = p === me(), dp, n, off;
    if (i === (p === 1 ? 25 : 0)) { return [geo.midL + geo.bar / 2, H / 2 + (mine ? 1 : -1) * (r * 1.3 + Math.max(0, s.bar[p] - 1) * r * 1.2)]; }
    if (i === 0 || i === 25) { off = s.off[p] * H * 0.026; return [(geo.R + W) / 2, mine ? geo.bot - 4 - off : geo.top + 4 + off]; }
    dp = dispPt(i); n = cnt(s, p, i); off = r + Math.max(0, n - 1) * stackStep(n, r);
    return [ptX(dp), dp > 12 ? geo.top + off : geo.bot - off];
  }
  function draw() {
    if (!S) { return; }
    var S0 = fly ? fly.v : S;                      // während ein Stein gleitet, das Brett ohne ihn
    var c = C(), i, dp, x, top, n, k, r = geo.cw * 0.46, pk = [], col1 = "#f4efe6", col2 = "#2b2b2b", hl = {}, ms = locked() ? [] : nextMoves();
    for (i = 0; i < ms.length; i++) { if (sel === ms[i][0]) { hl[ms[i][1]] = 1; } }
    var from = {}; for (i = 0; i < ms.length; i++) { from[ms[i][0]] = 1; }
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#6d4c2f"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#c9a46a"; ctx.fillRect(geo.L, geo.top, geo.R - geo.L, geo.bot - geo.top);
    ctx.fillStyle = "#6d4c2f"; ctx.fillRect(geo.midL, 0, geo.bar, H);
    var ph = (geo.bot - geo.top) * 0.42;
    for (dp = 1; dp <= 24; dp++) {
      x = ptX(dp); top = dp > 12;
      ctx.fillStyle = dp % 2 ? "#8e2f2f" : "#efe2c4";
      ctx.beginPath();
      if (top) { ctx.moveTo(x - geo.cw / 2, geo.top); ctx.lineTo(x + geo.cw / 2, geo.top); ctx.lineTo(x, geo.top + ph); }
      else { ctx.moveTo(x - geo.cw / 2, geo.bot); ctx.lineTo(x + geo.cw / 2, geo.bot); ctx.lineTo(x, geo.bot - ph); }
      ctx.fill();
      i = me() === 1 ? dp : 25 - dp;
      if (hl[i] || (hl[0] && false)) { ctx.fillStyle = "rgba(80,200,255,.45)"; ctx.fill(); }
      if (sel === i) { ctx.strokeStyle = "#4fc3f7"; ctx.lineWidth = 3; ctx.stroke(); }
      else if (from[i] && sel < 0) { ctx.strokeStyle = "rgba(79,195,247,.8)"; ctx.lineWidth = 2; ctx.stroke(); }
      n = Math.abs(S0.b[i]);
      for (k = 0; k < n; k++) {
        var step = stackStep(n, r), cy = top ? geo.top + r + k * step : geo.bot - r - k * step;
        checker(x, cy, r, S0.b[i] > 0 ? col1 : col2);
        if (k === n - 1 && n > 5) { ctx.fillStyle = S0.b[i] > 0 ? "#333" : "#eee"; ctx.font = "700 " + Math.round(r) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(n), x, cy); }
      }
    }
    // Bar
    var bx = geo.midL + geo.bar / 2;
    for (k = 0; k < S0.bar[1]; k++) { checker(bx, (me() === 1 ? H / 2 + r * 1.3 : H / 2 - r * 1.3) + (me() === 1 ? 1 : -1) * k * r * 1.2, r, col1); }
    for (k = 0; k < S0.bar[2]; k++) { checker(bx, (me() === 2 ? H / 2 + r * 1.3 : H / 2 - r * 1.3) + (me() === 2 ? 1 : -1) * k * r * 1.2, r, col2); }
    var barI = turn === 1 ? 25 : 0;
    if (S0.bar[turn] && (from[barI] || sel === barI) && turn === me()) { ctx.strokeStyle = "#4fc3f7"; ctx.lineWidth = 3; ctx.strokeRect(geo.midL + 2, H / 2, geo.bar - 4, H / 2 - 8); }
    // Ablage (auswürfeln)
    var tx = geo.R + 4, tw = W - tx - 4;
    ctx.fillStyle = "#5a3e26"; ctx.fillRect(tx, geo.top, tw, geo.bot - geo.top);
    var offI = turn === 1 ? 0 : 25;
    if (hl[offI]) { ctx.fillStyle = "rgba(80,200,255,.45)"; ctx.fillRect(tx, H / 2, tw, H / 2 - 6); }
    for (k = 0; k < S0.off[me()]; k++) { ctx.fillStyle = me() === 1 ? col1 : col2; ctx.fillRect(tx + 3, geo.bot - 4 - (k + 1) * (H * 0.026), tw - 6, H * 0.022); }
    for (k = 0; k < S0.off[3 - me()]; k++) { ctx.fillStyle = me() === 1 ? col2 : col1; ctx.fillRect(tx + 3, geo.top + 4 + k * (H * 0.026), tw - 6, H * 0.022); }
    if (fly) { checker(fly.x, fly.y, r, fly.p === 1 ? col1 : col2); }
    // Würfel
    if (dice.length) {
      var ds = geo.cw * 0.9, dx = (geo.midR + geo.R) / 2 - ds - 4, dy = H / 2 - ds / 2;
      var sp = +new Date() < spinUntil;
      for (k = 0; k < 2; k++) {
        if (sp) { ctx.save(); ctx.translate(dx + k * (ds + 8) + ds / 2, dy + ds / 2); ctx.rotate((Math.random() - 0.5) * 0.9); die(-ds / 2, -ds / 2, ds, 1 + rnd(6), false); ctx.restore(); continue; }
        die(dx + k * (ds + 8), dy, ds, dice[k], left.indexOf(dice[k]) < 0 || (dice[0] === dice[1] && left.length < 3 - k));
      }
      if (dice[0] === dice[1] && !sp) { ctx.fillStyle = "#fff"; ctx.font = "700 " + Math.round(ds * 0.4) + "px sans-serif"; ctx.textAlign = "left"; ctx.fillText("× " + left.length, dx + 2 * ds + 12, H / 2); }
    }
    $("#bgMsg").textContent = msg();
  }
  function checker(x, y, r, col) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = col === "#2b2b2b" ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.15)"; ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  }
  function die(x, y, s, v, used) {
    ctx.globalAlpha = used ? 0.35 : 1;
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, s, s); ctx.fillStyle = "#222";
    var P = { 1: [[.5, .5]], 2: [[.25, .25], [.75, .75]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.25, .25], [.75, .25], [.25, .75], [.75, .75]],
      5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.25, .22], [.75, .22], [.25, .5], [.75, .5], [.25, .78], [.75, .78]] }[v], k;
    for (k = 0; k < P.length; k++) { ctx.beginPath(); ctx.arc(x + P[k][0] * s, y + P[k][1] * s, s * 0.09, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  function render() {
    draw();
    $("#bgRoll").disabled = locked() || phase !== "roll";
    $("#bgUndo").disabled = locked() || phase !== "move" || !played.length;
    $("#bgDone").disabled = locked() || phase !== "move" || nextMoves().length > 0 || !seqs.length;
    $("#bgA").textContent = score.a; $("#bgB").textContent = score.b;
    $("#bgAl").textContent = mode === "online" && !MP.watching() ? "Du" : name(1); $("#bgBl").textContent = mode === "online" && !MP.watching() ? "Gegner" : name(2);
    $("#bgNew").disabled = mode === "online";
  }
  /* Klick: Punkt bestimmen */
  cv.onclick = function (e) {
    if (locked() || phase !== "move") { return; }
    var rc = cv.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top, i, dp, hit = -1, ms = nextMoves(), k;
    if (x >= geo.midL && x <= geo.midR) { hit = turn === 1 ? 25 : 0; }
    else if (x > geo.R) { hit = turn === 1 ? 0 : 25; }
    else {
      for (dp = 1; dp <= 24; dp++) { if (Math.abs(ptX(dp) - x) <= geo.cw / 2 && ((dp > 12) === (y < H / 2))) { hit = me() === 1 ? dp : 25 - dp; } }
    }
    if (hit < 0) { return; }
    if (sel >= 0) {
      for (k = 0; k < ms.length; k++) { if (ms[k][0] === sel && ms[k][1] === hit) { doMove(ms[k]); return; } }
    }
    var can = false; for (k = 0; k < ms.length; k++) { if (ms[k][0] === hit) { can = true; } }
    sel = can ? hit : -1;
    // nur ein Ziel: gleich ziehen
    if (can) { var tg = ms.filter(function (m) { return m[0] === hit; }); var uniq = {}; tg.forEach(function (m) { uniq[m[1]] = m; }); var keys = Object.keys(uniq); if (keys.length === 1) { doMove(uniq[keys[0]]); return; } }
    render();
  };
  WS.shake({ can: function () { return !!S && !locked() && phase === "roll"; }, roll: function () { $("#bgRoll").onclick(); }, after: [$("#bgRoll").parentNode] });
  $("#bgRoll").onclick = function () {
    if (locked() || phase !== "roll") { return; }
    if (mode === "online") { if (!waiting) { waiting = true; MP.roll(); } return; }
    roll();
  };
  $("#bgUndo").onclick = undo;
  $("#bgDone").onclick = function () { if (!locked() && phase === "move" && !nextMoves().length) { commit(); } };
  $("#bgNew").onclick = newGame;
  $("#bgReset").onclick = function () { score = { a: 0, b: 0 }; store.set("bg.score", score); render(); };
  w.addEventListener("resize", function () { size(); render(); }, false);

  /* für automatische Tests */
  w.__bg = { s: function () { return JSON.stringify([S.b, S.bar, S.off, turn]); }, moves: function () { return locked() ? [] : nextMoves(); },
    play: function (i) { var ms = nextMoves(); if (!locked() && ms[i]) { doMove(ms[i]); } } };

  MP.init({
    game: "backgammon", title: "Backgammon", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k;
      if (c.mode !== mode) { score = c.mode === "online" ? { a: 0, b: 0 } : store.get("bg.score", { a: 0, b: 0 }); }
      mode = c.mode; level = c.level || level; starter = 1;
      size(); newGame();
      waiting = false;
      if (mode === "online" && c.moves) { for (k = 0; k < c.moves.length && !over; k++) { if (c.moves[k].d) { replay(c.moves[k].d); } } render(); }
    },
    /* Online würfelt der Server ({r: [a, b]}); Züge kommen als {m: [[von, nach], …], nx} */
    idle: function () { return !anim && !fly && +new Date() >= spinUntil; },
    move: function (dd, p) {
      if (mode !== "online" || !dd) { return; }
      if (dd.r) { waiting = false; if (phase === "roll") { roll(dd.r); } return; }
      if (dd.m && p !== MP.seat() && turn !== myP()) { remote(dd); }
    }
  });
})(window, document);
