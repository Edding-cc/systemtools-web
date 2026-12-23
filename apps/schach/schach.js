/* edding – Schach. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/schach/schach.js). Braucht design.js, common.js
   ($, store, rnd, toast, fitWidth) und mehrspieler.js.

   Vollständige Regeln: Rochade, en passant, Umwandlung, Schach/Matt/Patt, Remis durch dreifache Wiederholung,
   50-Züge-Regel und zu wenig Material. Gegner Gerät: Alpha-Beta-Suche mit Ruhesuche, drei Stufen.
   Felder: Index = Reihe * 8 + Linie, Reihe 0 = 8. Reihe (oben), Linie 0 = a. Weiße Figuren groß (PNBRQK). */
(function (w, d) {
  "use strict";
  var VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  var DE = { n: "S", b: "L", r: "T", q: "D", k: "K" };            // deutsche Figurenbuchstaben
  var GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
  var NAMES = { q: "Dame", r: "Turm", b: "Läufer", n: "Springer" };
  /* Feldwerte aus Sicht von Weiß (oben = 8. Reihe), nach der „Simplified Evaluation Function“ */
  var PST = {
    p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
        0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
        -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
        -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
        0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
        -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    ke: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
         -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]
  };
  var KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  var DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = DIAG.concat(ORTH);

  /* ---------- Regeln ---------- */
  function startPos() {
    var b = [], i, back = "rnbqkbnr";
    for (i = 0; i < 64; i++) { b.push(""); }
    for (i = 0; i < 8; i++) { b[i] = back.charAt(i); b[8 + i] = "p"; b[48 + i] = "P"; b[56 + i] = back.charAt(i).toUpperCase(); }
    return { b: b, s: "w", c: "KQkq", e: -1, h: 0, n: 1 };
  }
  function white(p) { return p !== "" && p === p.toUpperCase(); }
  function colorOf(p) { return p === "" ? "" : white(p) ? "w" : "b"; }
  function at(x, y) { return x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1; }
  /* Wird Feld sq von Seite by angegriffen? */
  function attacked(b, sq, by) {
    var x = sq % 8, y = (sq - x) / 8, i, j, t, p, k, dir = by === "w" ? 1 : -1, nx, ny;
    // Bauern (ein weißer Bauer greift von unten = y+1 an)
    for (i = -1; i <= 1; i += 2) { t = at(x + i, y + dir); if (t >= 0 && b[t] === (by === "w" ? "P" : "p")) { return true; } }
    for (i = 0; i < 8; i++) { t = at(x + KN[i][0], y + KN[i][1]); if (t >= 0 && b[t] === (by === "w" ? "N" : "n")) { return true; } }
    for (i = 0; i < 8; i++) { t = at(x + ALL[i][0], y + ALL[i][1]); if (t >= 0 && b[t] === (by === "w" ? "K" : "k")) { return true; } }
    for (i = 0; i < 8; i++) {
      nx = x; ny = y;
      for (j = 0; j < 8; j++) {
        nx += ALL[i][0]; ny += ALL[i][1]; t = at(nx, ny);
        if (t < 0) { break; }
        p = b[t]; if (p === "") { continue; }
        if (colorOf(p) === by) {
          k = p.toLowerCase();
          if (k === "q" || (i < 4 && k === "b") || (i >= 4 && k === "r")) { return true; }
        }
        break;
      }
    }
    return false;
  }
  function kingSq(b, s) { var k = s === "w" ? "K" : "k", i; for (i = 0; i < 64; i++) { if (b[i] === k) { return i; } } return -1; }
  function inCheck(st, s) { return attacked(st.b, kingSq(st.b, s || st.s), (s || st.s) === "w" ? "b" : "w"); }
  /* Pseudolegale Züge {f, t, p (Umwandlung), k (Art: c Schlag, e en passant, o Rochade, d Doppelschritt)} */
  function pseudo(st, capsOnly) {
    var b = st.b, s = st.s, out = [], i, x, y, p, k, j, n, t, nx, ny, dirs, dir = s === "w" ? -1 : 1, start = s === "w" ? 6 : 1, last = s === "w" ? 0 : 7;
    function add(f, to, kind) {
      if (b[f].toLowerCase() === "p" && (to - to % 8) / 8 === last) {
        var pr = ["q", "n", "r", "b"], q;
        for (q = 0; q < 4; q++) { out.push({ f: f, t: to, p: pr[q], k: kind }); }
      } else { out.push({ f: f, t: to, k: kind }); }
    }
    for (i = 0; i < 64; i++) {
      p = b[i]; if (p === "" || colorOf(p) !== s) { continue; }
      x = i % 8; y = (i - x) / 8; k = p.toLowerCase();
      if (k === "p") {
        t = at(x, y + dir);
        if (!capsOnly && t >= 0 && b[t] === "") {
          add(i, t, "");
          n = at(x, y + 2 * dir);
          if (y === start && b[n] === "") { out.push({ f: i, t: n, k: "d" }); }
        } else if (capsOnly && t >= 0 && b[t] === "" && (t - t % 8) / 8 === last) { add(i, t, ""); }
        for (j = -1; j <= 1; j += 2) {
          t = at(x + j, y + dir); if (t < 0) { continue; }
          if (b[t] !== "" && colorOf(b[t]) !== s) { add(i, t, "c"); }
          else if (t === st.e) { out.push({ f: i, t: t, k: "e" }); }
        }
        continue;
      }
      if (k === "n" || k === "k") {
        dirs = k === "n" ? KN : ALL;
        for (j = 0; j < 8; j++) {
          t = at(x + dirs[j][0], y + dirs[j][1]); if (t < 0) { continue; }
          if (b[t] === "") { if (!capsOnly) { out.push({ f: i, t: t, k: "" }); } }
          else if (colorOf(b[t]) !== s) { out.push({ f: i, t: t, k: "c" }); }
        }
        if (k === "k" && !capsOnly) { castles(st, i, out); }
        continue;
      }
      dirs = k === "b" ? DIAG : k === "r" ? ORTH : ALL;
      for (j = 0; j < dirs.length; j++) {
        nx = x; ny = y;
        for (n = 0; n < 7; n++) {
          nx += dirs[j][0]; ny += dirs[j][1]; t = at(nx, ny);
          if (t < 0) { break; }
          if (b[t] === "") { if (!capsOnly) { out.push({ f: i, t: t, k: "" }); } continue; }
          if (colorOf(b[t]) !== s) { out.push({ f: i, t: t, k: "c" }); }
          break;
        }
      }
    }
    return out;
  }
  function castles(st, ksq, out) {
    var b = st.b, s = st.s, o = s === "w" ? "b" : "w", r = s === "w" ? 56 : 0;
    if (ksq !== r + 4 || attacked(b, ksq, o)) { return; }
    if (st.c.indexOf(s === "w" ? "K" : "k") >= 0 && b[r + 5] === "" && b[r + 6] === "" && b[r + 7] === (s === "w" ? "R" : "r") &&
        !attacked(b, r + 5, o) && !attacked(b, r + 6, o)) { out.push({ f: ksq, t: r + 6, k: "o" }); }
    if (st.c.indexOf(s === "w" ? "Q" : "q") >= 0 && b[r + 3] === "" && b[r + 2] === "" && b[r + 1] === "" && b[r] === (s === "w" ? "R" : "r") &&
        !attacked(b, r + 3, o) && !attacked(b, r + 2, o)) { out.push({ f: ksq, t: r + 2, k: "o" }); }
  }
  /* Zug ausführen -> neue Stellung (die alte bleibt unverändert) */
  function make(st, m) {
    var b = st.b.slice(), p = b[m.f], k = p.toLowerCase(), cap = b[m.t], c = st.c, s = st.s;
    b[m.t] = m.p ? (s === "w" ? m.p.toUpperCase() : m.p) : p; b[m.f] = "";
    if (m.k === "e") { b[m.t + (s === "w" ? 8 : -8)] = ""; cap = "p"; }
    if (m.k === "o") {
      if (m.t % 8 === 6) { b[m.t - 1] = b[m.t + 1]; b[m.t + 1] = ""; } else { b[m.t + 1] = b[m.t - 2]; b[m.t - 2] = ""; }
    }
    if (k === "k") { c = c.replace(s === "w" ? /[KQ]/g : /[kq]/g, ""); }
    if (m.f === 63 || m.t === 63) { c = c.replace("K", ""); } if (m.f === 56 || m.t === 56) { c = c.replace("Q", ""); }
    if (m.f === 7 || m.t === 7) { c = c.replace("k", ""); } if (m.f === 0 || m.t === 0) { c = c.replace("q", ""); }
    return { b: b, s: s === "w" ? "b" : "w", c: c, e: m.k === "d" ? (m.f + m.t) / 2 : -1, h: k === "p" || cap ? 0 : st.h + 1, n: st.n + (s === "b" ? 1 : 0) };
  }
  function legal(st, capsOnly) {
    var ms = pseudo(st, capsOnly), out = [], i, ns;
    for (i = 0; i < ms.length; i++) { ns = make(st, ms[i]); if (!inCheck(ns, st.s)) { out.push(ms[i]); } }
    return out;
  }
  function key(st) { return st.b.join(",") + st.s + st.c + st.e; }
  /* zu wenig Material für ein Matt */
  function noMaterial(b) {
    var minors = [], i, k;
    for (i = 0; i < 64; i++) {
      if (!b[i]) { continue; }
      k = b[i].toLowerCase();
      if (k === "p" || k === "r" || k === "q") { return false; }
      if (k === "b" || k === "n") { minors.push({ k: k, sq: (i % 8 + (i - i % 8) / 8) % 2 }); }
    }
    if (minors.length <= 1) { return true; }
    for (i = 0; i < minors.length; i++) { if (minors[i].k !== "b" || minors[i].sq !== minors[0].sq) { return false; } }
    return true;   // nur Läufer, alle auf gleichfarbigen Feldern
  }
  /* Ergebnis der aktuellen Stellung: null = läuft; sonst {w: "w"|"b"|"d", why} */
  function outcome() {
    var ms = legal(pos), k = key(pos), n = 0, i;
    if (!ms.length) { return inCheck(pos) ? { w: pos.s === "w" ? "b" : "w", why: "Schachmatt" } : { w: "d", why: "Patt" }; }
    if (pos.h >= 100) { return { w: "d", why: "50-Züge-Regel" }; }
    if (noMaterial(pos.b)) { return { w: "d", why: "zu wenig Material" }; }
    for (i = 0; i < hist.length; i++) { if (hist[i].k === k) { n++; } }
    if (n >= 3) { return { w: "d", why: "dreifache Wiederholung" }; }
    return null;
  }
  /* Zug in deutscher Kurzschreibweise (z. B. Sf3, exd5, O-O, e8=D+) */
  function san(st, m) {
    var p = st.b[m.f].toLowerCase(), s = "", all, i, o, same = false, sameF = false, sameR = false, ns = make(st, m);
    if (m.k === "o") { s = m.t % 8 === 6 ? "O-O" : "O-O-O"; }
    else {
      if (p === "p") { if (m.k === "c" || m.k === "e") { s = "abcdefgh".charAt(m.f % 8) + "x"; } }
      else {
        s = DE[p]; all = legal(st);
        for (i = 0; i < all.length; i++) {
          o = all[i];
          if (o.t === m.t && o.f !== m.f && st.b[o.f] === st.b[m.f]) { same = true; if (o.f % 8 === m.f % 8) { sameF = true; } if ((o.f - o.f % 8) === (m.f - m.f % 8)) { sameR = true; } }
        }
        if (same) { s += !sameF ? "abcdefgh".charAt(m.f % 8) : !sameR ? String(8 - (m.f - m.f % 8) / 8) : sq(m.f); }
        if (m.k === "c") { s += "x"; }
      }
      s += sq(m.t);
      if (m.p) { s += "=" + DE[m.p]; }
    }
    if (inCheck(ns)) { s += legal(ns).length ? "+" : "#"; }
    return s;
  }
  function sq(i) { return "abcdefgh".charAt(i % 8) + (8 - (i - i % 8) / 8); }

  /* ---------- Gegner Gerät ---------- */
  function evaluate(st) {
    var b = st.b, s = 0, i, p, k, wq = 0, mat = 0, sign, idx;
    for (i = 0; i < 64; i++) { p = b[i]; if (p && p.toLowerCase() !== "k" && p.toLowerCase() !== "p") { mat += VAL[p.toLowerCase()]; } if (p === "Q" || p === "q") { wq++; } }
    var endgame = mat <= 2600 || (wq === 0 && mat <= 3200);
    for (i = 0; i < 64; i++) {
      p = b[i]; if (!p) { continue; }
      k = p.toLowerCase(); sign = white(p) ? 1 : -1;
      idx = white(p) ? i : (7 - (i - i % 8) / 8) * 8 + i % 8;
      s += sign * (VAL[k] + (k === "k" && endgame ? PST.ke[idx] : PST[k][idx]));
    }
    return st.s === "w" ? s : -s;
  }
  function order(st, ms) {
    var i, m;
    for (i = 0; i < ms.length; i++) {
      m = ms[i];
      m.o = (m.k === "c" ? 10 * VAL[st.b[m.t].toLowerCase()] - VAL[st.b[m.f].toLowerCase()] + 1000 : m.k === "e" ? 1100 : 0) + (m.p ? VAL[m.p] : 0);
    }
    ms.sort(function (a, b2) { return b2.o - a.o; });
    return ms;
  }
  var nodes = 0, deadline = 0, stopped = false;
  function quiesce(st, alpha, beta, qd) {
    var stand = evaluate(st), ms, i, v;
    if (stand >= beta) { return beta; }
    if (stand > alpha) { alpha = stand; }
    if (qd > 6) { return alpha; }
    ms = order(st, legal(st, true));
    for (i = 0; i < ms.length; i++) {
      v = -quiesce(make(st, ms[i]), -beta, -alpha, qd + 1);
      if (v >= beta) { return beta; }
      if (v > alpha) { alpha = v; }
    }
    return alpha;
  }
  function search(st, depth, alpha, beta, ply) {
    var ms, i, v, best = -100000;
    if ((++nodes & 1023) === 0 && +new Date() > deadline) { stopped = true; }
    if (stopped) { return 0; }
    if (depth <= 0) { return quiesce(st, alpha, beta, 0); }
    ms = order(st, legal(st));
    if (!ms.length) { return inCheck(st) ? -30000 + ply : 0; }
    if (st.h >= 100) { return 0; }
    for (i = 0; i < ms.length; i++) {
      v = -search(make(st, ms[i]), depth - 1, -beta, -alpha, ply + 1);
      if (v > best) { best = v; }
      if (v > alpha) { alpha = v; }
      if (alpha >= beta) { break; }
    }
    return best;
  }
  function cpuMove() {
    var ms = order(pos, legal(pos)), depth = level === "hard" ? 3 : level === "mid" ? 2 : 1, i, v, best = null, bestV = -1e9, scored = [], dd, bm;
    if (level === "easy" && rnd(100) < 25) { return ms[rnd(ms.length)]; }
    deadline = +new Date() + (level === "hard" ? 6000 : 3000);
    // iterative Vertiefung: bei Zeitnot zählt das Ergebnis der letzten vollständigen Tiefe
    for (dd = 1; dd <= depth; dd++) {
      stopped = false; nodes = 0; bm = null; v = -1e9; scored = [];
      for (i = 0; i < ms.length; i++) {
        var s = -search(make(pos, ms[i]), dd - 1, -100000, 100000, 1);
        if (stopped) { break; }
        if (level === "easy") { s += rnd(120); }
        scored.push({ m: ms[i], v: s });
        if (s > v) { v = s; bm = ms[i]; }
      }
      if (stopped) { break; }
      best = bm; bestV = v;
      // besten Zug nach vorn für die nächste Tiefe
      scored.sort(function (a, b2) { return b2.v - a.v; });
      for (i = 0; i < scored.length; i++) { ms[i] = scored[i].m; }
    }
    return best || ms[0];
  }

  /* ---------- Spiel ---------- */
  var mode = "cpu", level = "mid", pos, hist, sel = -1, targets = [], last = null, over = null, flip = false, my = "w", busy = false, cpuT = 0;
  var startCol = store.get("ch.color", "w"), score = store.get("ch.score", { w: 0, d: 0, l: 0 }), pending = null;
  var boardEl = $("#chBoard");
  function newGame() {
    clearTimeout(cpuT);
    pos = startPos(); hist = [{ k: key(pos), pos: pos, m: null, san: "" }]; sel = -1; targets = []; last = null; over = null; busy = false; pending = null;
    if (mode === "online") { my = MP.watching() ? "" : MP.seat() === MP.first() ? "w" : "b"; }      // "" = schaut nur zu
    else if (mode === "cpu") { my = startCol; }
    else { my = "w"; }
    flip = my === "b";
    $("#chPromo").style.display = "none";
    render();
    if (mode === "cpu" && pos.s !== my) { cpuGo(); }
  }
  function canMove() {
    if (over || busy) { return false; }
    if (mode === "cpu") { return pos.s === my; }
    if (mode === "online") { return pos.s === my && MP.myTurn(); }
    return true;
  }
  /* Zug anwenden (von Hand, Gerät oder Gegner) */
  function play(m, quiet) {
    var s = san(pos, m), res, cap = pos.b[m.t] !== "" || m.k === "e";
    pos = make(pos, m); last = m; sel = -1; targets = [];
    hist.push({ k: key(pos), pos: pos, m: m, san: s });
    res = outcome();
    if (res) { finish(res, quiet); }
    if (quiet) { return; }
    SND.play(!res && inCheck(pos) ? "schach" : m.k === "o" ? "rochade" : cap ? "schlag" : "zug");
    render();
    if (!over && mode === "cpu" && pos.s !== my) { cpuGo(); }
  }
  function finish(res, quiet) {
    over = res;
    if (!quiet) { setTimeout(function () { SND.end(res.w === "d" || MP.watching() ? null : mode === "local" || res.w === my); }, 350); }
    if (mode === "cpu" && !quiet) {
      if (res.w === "d") { score.d++; } else if (res.w === my) { score.w++; } else { score.l++; }
      store.set("ch.score", score);
    }
    if (mode === "online") { MP.end(res.w === "d" ? -1 : res.w === "w" ? MP.first() : 1 - MP.first()); }
  }
  function cpuGo() {
    busy = true; render();
    cpuT = setTimeout(function () {
      var m = cpuMove();
      busy = false;
      if (m && !over && mode === "cpu") { play(m); }
    }, 60);
  }
  function find(f, t, p) {
    var ms = legal(pos), i;
    for (i = 0; i < ms.length; i++) { if (ms[i].f === f && ms[i].t === t && (!ms[i].p || ms[i].p === (p || "q"))) { return ms[i]; } }
    return null;
  }
  function tap(i) {
    var k, m;
    if (!canMove()) { return; }
    if (sel >= 0 && targets.indexOf(i) >= 0) {
      m = find(sel, i);
      if (m && m.p) { askPromo(sel, i); return; }
      if (m) { userMove(m); }
      return;
    }
    if (pos.b[i] && colorOf(pos.b[i]) === pos.s) {
      sel = i; targets = [];
      var ms = legal(pos);
      for (k = 0; k < ms.length; k++) { if (ms[k].f === i && targets.indexOf(ms[k].t) < 0) { targets.push(ms[k].t); } }
    } else { sel = -1; targets = []; }
    render();
  }
  function userMove(m) {
    if (mode === "online") { MP.send({ f: m.f, t: m.t, p: m.p || null }); }
    play(m);
  }
  function askPromo(f, t) {
    var h = "", ks = ["q", "r", "b", "n"], i, white_ = pos.s === "w";
    for (i = 0; i < 4; i++) { h += '<button type="button" class="btn tonal ch-pc ' + (white_ ? "W" : "B") + '" data-p="' + ks[i] + '" aria-label="' + NAMES[ks[i]] + '">' + GLYPH[ks[i]] + "︎</button>"; }
    $("#chPromoRow").innerHTML = h; $("#chPromo").style.display = "";
    $("#chPromoRow").onclick = function (e) {
      var b = e.target || e.srcElement; while (b && b.getAttribute && !b.getAttribute("data-p")) { b = b.parentNode; }
      if (!b || !b.getAttribute) { return; }
      $("#chPromo").style.display = "none";
      var m = find(f, t, b.getAttribute("data-p")); if (m) { userMove(m); }
    };
  }
  function undo() {
    if (mode === "online" || busy || hist.length < 2) { return; }
    clearTimeout(cpuT);
    var n = mode === "cpu" ? (pos.s === my ? 2 : 1) : 1;
    if (hist.length - n < 1) { n = hist.length - 1; }
    hist.length -= n; pos = hist[hist.length - 1].pos; last = hist[hist.length - 1].m; over = null; sel = -1; targets = [];
    render();
    if (mode === "cpu" && pos.s !== my) { cpuGo(); }
  }

  /* ---------- Anzeige ---------- */
  function player(s) { return MP.seatName(s === "w" ? MP.first() : 1 - MP.first()); }
  function status() {
    var side = pos.s === "w" ? "Weiß" : "Schwarz", who;
    if (over) {
      if (over.w === "d") { return "Remis – " + over.why; }
      who = over.w === "w" ? "Weiß" : "Schwarz";
      if (mode === "cpu") { return over.why + " – " + (over.w === my ? "du gewinnst!" : "das Gerät gewinnt."); }
      if (MP.watching()) { return over.why + " – " + player(over.w) + " (" + who + ") gewinnt"; }
      if (mode === "online") { return over.why + " – " + (over.w === my ? "du gewinnst!" : "der Gegner gewinnt."); }
      return over.why + " – " + who + " gewinnt!";
    }
    if (busy) { return "Das Gerät denkt …"; }
    who = MP.watching() ? player(pos.s) + " (" + side + ") ist am Zug" : mode === "local" ? side + " ist am Zug" : pos.s === my ? "Du bist am Zug (" + side + ")" : (mode === "online" ? "Gegner" : "Gerät") + " ist am Zug";
    return (inCheck(pos) ? "Schach! " : "") + who;
  }
  function render() {
    var W = fitWidth(480, 1, boardEl), cs = Math.floor(W / 8), h = "", r, f, i, p, cls, chk = inCheck(pos) ? kingSq(pos.b, pos.s) : -1;
    // Zu zweit am gleichen Gerät: Figuren der Seite, die gerade oben sitzt, stehen kopfüber (folgt „Brett drehen“)
    var top = mode === "local" ? (flip ? "w" : "b") : "";
    for (r = 0; r < 8; r++) {
      for (f = 0; f < 8; f++) {
        i = flip ? (7 - r) * 8 + (7 - f) : r * 8 + f;
        p = pos.b[i];
        cls = "sq " + (((i % 8) + (i - i % 8) / 8) % 2 ? "dk" : "lt");
        if (last && (i === last.f || i === last.t)) { cls += " lm"; }
        if (i === sel) { cls += " se"; }
        if (i === chk) { cls += " ck"; }
        h += '<div class="' + cls + '" data-i="' + i + '" style="width:' + cs + "px;height:" + cs + "px;line-height:" + cs + "px;font-size:" + Math.round(cs * 0.78) + 'px">';
        if (p) { h += '<span class="pc ' + (white(p) ? "W" : "B") + (colorOf(p) === top ? " ud" : "") + '">' + GLYPH[p.toLowerCase()] + "︎</span>"; }
        if (targets.indexOf(i) >= 0) { h += '<i class="' + (p || (last && false) ? "cap" : "dot") + '"></i>'; }
        if (f === 0) { h += '<b class="rk">' + (8 - (i - i % 8) / 8) + "</b>"; }
        if (r === 7) { h += '<b class="fl">' + "abcdefgh".charAt(i % 8) + "</b>"; }
        h += "</div>";
      }
    }
    boardEl.style.width = cs * 8 + "px"; boardEl.innerHTML = h;
    $("#chMsg").textContent = status();
    // Ist die obere Seite am Zug, stehen Statuszeile und Umwandlungs-Auswahl für sie kopfüber
    var ud = !over && pos.s === top ? "add" : "remove";
    $("#chMsg").classList[ud]("ud"); $("#chPromo").classList[ud]("ud");
    // Am Spielende steht das Ergebnis zusätzlich kopfüber für die obere Seite darüber
    if (over && top) {
      var res = d.createElement("span");
      res.className = "ud"; res.setAttribute("aria-hidden", "true"); res.textContent = status();
      $("#chMsg").insertBefore(res, $("#chMsg").firstChild);
    }
    var t = "", k;
    for (k = 1; k < hist.length; k++) { t += (k % 2 ? ((k + 1) / 2) + ". " : "") + hist[k].san + " "; }
    $("#chMoves").textContent = t || "Noch keine Züge.";
    $("#chMoves").scrollTop = 1e6;
    $("#chUndo").disabled = mode === "online" || hist.length < 2 || busy;
    $("#chNew").disabled = mode === "online";
    $("#chStat").textContent = mode === "cpu" ? "Gegen das Gerät: " + score.w + " Siege, " + score.d + " Remis, " + score.l + " Niederlagen" : "";
  }

  boardEl.onclick = function (e) {
    var t = e.target || e.srcElement;
    while (t && t !== boardEl && !(t.getAttribute && t.getAttribute("data-i"))) { t = t.parentNode; }
    if (t && t !== boardEl) { tap(+t.getAttribute("data-i")); }
  };
  $("#chNew").onclick = function () {
    if (mode === "online") { return; }
    if (mode === "cpu") { startCol = startCol === "w" ? "b" : "w"; store.set("ch.color", startCol); }
    newGame();
  };
  $("#chUndo").onclick = undo;
  $("#chFlip").onclick = function () { flip = !flip; render(); };
  w.addEventListener("resize", function () { if (pos) { render(); } }, false);

  MP.init({
    game: "schach", title: "Schach", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k, m;
      mode = c.mode; level = c.level || level;
      newGame();
      if (mode === "online" && c.moves && c.moves.length) {
        for (k = 0; k < c.moves.length && !over; k++) { m = c.moves[k].d; m = m && find(m.f, m.t, m.p); if (m) { play(m, true); } }
        render();
      }
    },
    remote: function (dd) {
      if (mode !== "online" || !dd || pos.s === my) { return; }
      var m = find(dd.f, dd.t, dd.p);
      if (m) { play(m); }
    },
    state: function () { if (mode === "online" && pos) { $("#chMsg").textContent = status(); } }
  });
})(window, document);
