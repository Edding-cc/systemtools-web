/* edding – Ultimate Tic-Tac-Toe. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js ($, store, rnd, fitWidth) und mehrspieler.js.

   Neun kleine Felder in einem großen. Wohin du im kleinen Feld setzt, bestimmt, in welchem kleinen Feld der Gegner
   als Nächstes spielen muss. Ist dieses schon entschieden oder voll, darf er überall setzen. Wer drei kleine Felder
   in einer Reihe gewinnt, gewinnt das Spiel. Gegner Gerät: Monte-Carlo-Baumsuche. */
(function (w, d) {
  "use strict";
  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  var mode = "cpu", level = "mid", score = store.get("ut.score", { a: 0, b: 0, d: 0 });
  var S, starter = 1, cpuT = 0, over = false, last = null;
  /* gegen das Gerät: Form wechselt bei jedem Laden der Seite (✕, dann ○, …) und bleibt bis zum nächsten Laden */
  var side = store.get("ut.side", 0); store.set("ut.side", 1 - side);
  var human = side ? 2 : 1, cpuP = 3 - human;
  var el = $("#utBoard");

  /* Zustand: c[81] (Feld = Brett*9 + Zelle), small[9] (0 offen, 1/2 Sieger, 3 voll), next (Pflichtbrett oder -1), turn */
  function fresh(first) { var c = [], i; for (i = 0; i < 81; i++) { c.push(0); } return { c: c, small: [0, 0, 0, 0, 0, 0, 0, 0, 0], next: -1, turn: first }; }
  function copy(s) { return { c: s.c.slice(), small: s.small.slice(), next: s.next, turn: s.turn }; }
  function line3(a, p) { for (var i = 0; i < 8; i++) { var l = LINES[i]; if (a[l[0]] === p && a[l[1]] === p && a[l[2]] === p) { return true; } } return false; }
  function moves(s) {
    var out = [], b, c, boards = s.next >= 0 && !s.small[s.next] ? [s.next] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (b = 0; b < boards.length; b++) {
      if (s.small[boards[b]]) { continue; }
      for (c = 0; c < 9; c++) { if (!s.c[boards[b] * 9 + c]) { out.push(boards[b] * 9 + c); } }
    }
    return out;
  }
  function apply(s, m) {
    var b = (m - m % 9) / 9, cell = m % 9, sub = s.c.slice(b * 9, b * 9 + 9), i, full = true;
    s.c[m] = s.turn; sub[cell] = s.turn;
    if (line3(sub, s.turn)) { s.small[b] = s.turn; }
    else { for (i = 0; i < 9; i++) { if (!sub[i]) { full = false; } } if (full) { s.small[b] = 3; } }
    s.next = s.small[cell] ? -1 : cell;
    s.turn = 3 - s.turn;
  }
  /* 0 läuft, 1/2 Sieger, 3 unentschieden */
  function result(s) {
    if (line3(s.small, 1)) { return 1; }
    if (line3(s.small, 2)) { return 2; }
    for (var i = 0; i < 9; i++) { if (!s.small[i]) { return moves(s).length ? 0 : 3; } }
    return 3;
  }

  /* ---------- Gegner Gerät: Monte-Carlo-Baumsuche ---------- */
  function rollout(s) {
    var r = result(s), ms, n = 0;
    while (!r && n < 90) { ms = moves(s); if (!ms.length) { return 3; } apply(s, ms[Math.floor(Math.random() * ms.length)]); r = result(s); n++; }
    return r || 3;
  }
  function mcts(root, iters, ms) {
    var me = root.turn, tree = { n: 0, w: 0, kids: null, s: root, m: -1, untried: moves(root) }, end = +new Date() + ms, it, node, path, s, k, best, ucb, v, r, i;
    for (it = 0; it < iters; it++) {
      if ((it & 63) === 0 && +new Date() > end) { break; }
      node = tree; path = [tree]; s = copy(root);
      while (!node.untried.length && node.kids && node.kids.length) {
        best = null; ucb = -1;
        for (k = 0; k < node.kids.length; k++) {
          var ch = node.kids[k];
          v = ch.w / ch.n + 1.25 * Math.sqrt(Math.log(node.n) / ch.n);
          if (v > ucb) { ucb = v; best = ch; }
        }
        node = best; apply(s, node.m); path.push(node);
      }
      if (node.untried.length && !result(s)) {
        i = Math.floor(Math.random() * node.untried.length);
        var m = node.untried.splice(i, 1)[0];
        apply(s, m);
        var child = { n: 0, w: 0, kids: null, m: m, untried: moves(s), mover: 3 - s.turn };
        node.kids = node.kids || []; node.kids.push(child); node = child; path.push(child);
      }
      r = rollout(s);
      for (k = 0; k < path.length; k++) {
        path[k].n++;
        var mover = path[k].mover || 3 - root.turn;
        path[k].w += r === 3 ? 0.5 : r === mover ? 1 : 0;
      }
    }
    best = null; v = -1;
    for (k = 0; k < (tree.kids || []).length; k++) { if (tree.kids[k].n > v) { v = tree.kids[k].n; best = tree.kids[k]; } }
    return best ? best.m : moves(root)[0];
  }
  function cpuMove() {
    var ms = moves(S), i, t;
    if (level === "easy" && rnd(100) < 40) { return ms[rnd(ms.length)]; }
    // sofortiger Gesamtsieg?
    for (i = 0; i < ms.length; i++) { t = copy(S); apply(t, ms[i]); if (result(t) === S.turn) { return ms[i]; } }
    return mcts(S, level === "hard" ? 12000 : level === "mid" ? 2500 : 500, level === "hard" ? 2500 : 1200);
  }

  /* ---------- Ablauf ---------- */
  /* online: ✕ gehört dem Sitz, der die erste Partie der Revanche-Folge begonnen hat – die Form bleibt bei der Revanche */
  var myP = function () { return MP.watching() ? 0 : MP.seat() === MP.origin() ? 1 : 2; };   // 0 = schaut nur zu
  var seatOf = function (p) { return p === 1 ? MP.origin() : 1 - MP.origin(); };
  function name(p) {
    var sym = p === 1 ? "✕" : "○";
    if (mode === "local") { return "Spieler " + sym; }
    if (mode === "online") { return p === myP() ? "Du (" + sym + ")" : (MP.names()[seatOf(p)] || "Gegner") + " (" + sym + ")"; }
    return p === human ? "Du (" + sym + ")" : "Gerät (" + sym + ")";
  }
  function isCpu() { return mode === "cpu" && S.turn === cpuP && !over; }
  function locked() { return over || isCpu() || (mode === "online" && S.turn !== myP()); }
  function newGame() {
    clearTimeout(cpuT);
    if (mode === "online") { S = fresh(MP.first() === MP.origin() ? 1 : 2); } else { S = fresh(starter); starter = 3 - starter; }
    over = false; last = null; render();
    if (isCpu()) { cpuGo(); }
  }
  function play(m, quiet) {
    if (over || moves(S).indexOf(m) < 0) { return false; }
    var won = S.small.join("");
    apply(S, m); last = m;
    var r = result(S);
    if (!quiet) { SND.play(S.small.join("") !== won && !r ? "punkt" : "linie"); }   // kleines Feld gewonnen: kurzes Signal
    if (r) {
      over = true;
      if (mode !== "online") { if (r === 3) { score.d++; } else if (r === (mode === "cpu" ? human : 1)) { score.a++; } else { score.b++; } store.set("ut.score", score); }
      if (mode === "online") { MP.end(r === 3 ? -1 : seatOf(r)); }
      if (!quiet) { setTimeout(function () { SND.end(r === 3 || MP.watching() ? null : mode === "local" || r === (mode === "cpu" ? human : myP())); }, 300); }
    }
    if (!quiet) { render(); if (isCpu()) { cpuGo(); } }
    return true;
  }
  function cpuGo() { render(); cpuT = setTimeout(function () { if (isCpu()) { play(cpuMove()); } }, 120); }
  function msg() {
    var r = result(S);
    if (r === 3) { return "Unentschieden"; }
    if (r) { return MP.watching() ? name(r) + " gewinnt" : mode === "online" ? (r === myP() ? "Du gewinnst!" : "Gegner gewinnt.") : mode === "cpu" ? (r === human ? "Du gewinnst!" : "Das Gerät gewinnt.") : name(r) + " gewinnt!"; }
    if (isCpu()) { return "Das Gerät denkt …"; }
    if (mode === "online" && !MP.watching()) { return S.turn === myP() ? "Du bist dran" + (S.next >= 0 ? " – im markierten Feld" : " – frei wählbar") : "Gegner ist dran …"; }
    var where = S.next >= 0 ? " – im markierten Feld" : " – frei wählbar";
    return (mode === "cpu" ? "Du bist dran" : name(S.turn) + " ist dran") + where;
  }

  /* ---------- Anzeige ---------- */
  /* Symbole als kleine Grafik statt Schrift: sitzen auf jedem Gerät genau mittig (Größe z, Kasten k) */
  function sym(p, z, k) {
    var m = Math.round((k - z) / 2);
    return '<svg viewBox="0 0 100 100" width="' + z + '" height="' + z + '" style="display:block;margin:' + m + 'px auto 0" aria-hidden="true">' +
      (p === 1 ? '<path d="M24 24L76 76M76 24L24 76" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/>' : '<circle cx="50" cy="50" r="27" fill="none" stroke="currentColor" stroke-width="10"/>') + "</svg>";
  }
  function render() {
    var W = fitWidth(480, 1, el), gap = Math.max(4, Math.round(W / 70)), sb = Math.floor((W - gap * 2) / 3), cs = Math.floor(sb / 3), h = "", b, c, m, allowed = {}, ms = locked() ? [] : moves(S), i;
    for (i = 0; i < ms.length; i++) { allowed[(ms[i] - ms[i] % 9) / 9] = 1; }
    for (b = 0; b < 9; b++) {
      var won = S.small[b];
      h += '<div class="ut-sb' + (allowed[b] ? " act" : "") + (won ? " w" + won : "") + '" style="width:' + cs * 3 + "px;height:" + cs * 3 + "px;margin:" +
        (b > 2 ? gap : 0) + "px " + (b % 3 < 2 ? gap : 0) + 'px 0 0">';
      for (c = 0; c < 9; c++) {
        m = b * 9 + c;
        h += '<div class="ut-c' + (S.c[m] ? " p" + S.c[m] : "") + (m === last ? " last" : "") + '" data-m="' + m + '" style="width:' + cs + "px;height:" + cs + 'px">' +
          (S.c[m] ? sym(S.c[m], Math.round(cs * 0.62), cs - 2) : "") + "</div>";
      }
      if (won === 1 || won === 2) { h += '<div class="ut-big">' + sym(won, Math.round(cs * 2.4), cs * 3) + "</div>"; }
      h += "</div>";
    }
    el.style.width = cs * 9 + gap * 2 + "px";
    el.innerHTML = h;
    $("#utMsg").textContent = msg();
    $("#utA").textContent = score.a; $("#utB").textContent = score.b; $("#utD").textContent = score.d;
    $("#utAl").textContent = name(mode === "cpu" ? human : 1); $("#utBl").textContent = name(mode === "cpu" ? cpuP : 2);   // gegen das Gerät: links du
    $("#utNew").disabled = mode === "online";
  }
  el.onclick = function (e) {
    var t = e.target || e.srcElement;
    while (t && t !== el && !(t.getAttribute && t.getAttribute("data-m"))) { t = t.parentNode; }
    if (!t || t === el || locked()) { return; }
    var m = +t.getAttribute("data-m");
    if (play(m) && mode === "online") { MP.send({ m: m }); }
  };
  $("#utNew").onclick = newGame;
  $("#utReset").onclick = function () { score = { a: 0, b: 0, d: 0 }; store.set("ut.score", score); render(); };
  w.addEventListener("resize", function () { if (S) { render(); } }, false);
  if (w.UI && w.UI.css) {
    w.UI.css(function (c) {
      return ".ut-c{background:" + c.sf2 + ";color:" + c.tx + "}.ut-c.p1,.ut-big.x{color:" + c.link + "}.ut-c.p2{color:" + c.err + "}" +
        ".ut-sb.act{box-shadow:0 0 0 3px " + c.act + "}.ut-sb.act .ut-c{background:" + c.acs + "}.ut-c.last{box-shadow:inset 0 0 0 2px " + c.act + "}" +
        ".ut-sb.w1 .ut-big{color:" + c.link + "}.ut-sb.w2 .ut-big{color:" + c.err + "}.ut-sb.w1 .ut-c,.ut-sb.w2 .ut-c,.ut-sb.w3 .ut-c{opacity:.35}";
    });
  }

  MP.init({
    game: "ultimate", title: "Ultimate Tic-Tac-Toe", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k;
      if (c.mode !== mode && c.mode === "online") { score = { a: 0, b: 0, d: 0 }; } else if (c.mode !== mode) { score = store.get("ut.score", { a: 0, b: 0, d: 0 }); }
      mode = c.mode; level = c.level || level; starter = 1;
      newGame();
      if (mode === "online" && c.moves) { for (k = 0; k < c.moves.length; k++) { play(c.moves[k].d && c.moves[k].d.m, true); } render(); }
    },
    remote: function (dd) { if (mode === "online" && dd && S.turn !== myP()) { play(dd.m); } }
  });
})(window, document);
