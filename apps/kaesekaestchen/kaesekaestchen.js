/* edding – Käsekästchen (Dots and Boxes). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js ($, store, rnd, fitWidth) und mehrspieler.js.

   Abwechselnd eine Linie zwischen zwei benachbarten Punkten ziehen. Wer ein Kästchen schließt, bekommt es und zieht
   noch einmal. Ab dem zweiten Kästchen im selben Zug darf man nur ein Kästchen schließen, das an das zuletzt geschlossene
   grenzt (gemeinsame Seite, nicht schräg); Linien, die ein anderes Kästchen schließen würden, sind gesperrt. Geht dann
   keine Linie mehr, ist der andere dran. Wer am Ende mehr Kästchen hat, gewinnt. Online wird ein ganzer Zug (mit Extrazügen) als Folge geschickt.
   Linien: waagerecht r*C+c (r = 0…R), senkrecht HN + r*(C+1)+c. */
(function (w, d) {
  "use strict";
  var R = 5, C = 5, HN = (R + 1) * C, N = HN + R * (C + 1);
  var mode = "cpu", level = "mid", score = store.get("kk.score", { a: 0, b: 0, d: 0 });
  var lines, owner, turn, over, starter = 1, cpuT = 0, seq = [], lastLine = -1, anim = false;
  var chain = [];                                  // Kästchen, die die letzte Linie dieses Zugs geschlossen hat
  var el = $("#kkBoard");

  /* Kanten eines Kästchens und Kästchen an einer Kante */
  function edges(r, c) { return [r * C + c, (r + 1) * C + c, HN + r * (C + 1) + c, HN + r * (C + 1) + c + 1]; }
  function boxesOf(e) {
    var o = [], r, c;
    if (e < HN) { r = Math.floor(e / C); c = e % C; if (r > 0) { o.push((r - 1) * C + c); } if (r < R) { o.push(r * C + c); } }
    else { e -= HN; r = Math.floor(e / (C + 1)); c = e % (C + 1); if (c > 0) { o.push(r * C + c - 1); } if (c < C) { o.push(r * C + c); } }
    return o;
  }
  function sides(L, box) { var es = edges(Math.floor(box / C), box % C), n = 0, i; for (i = 0; i < 4; i++) { if (L[es[i]]) { n++; } } return n; }
  function free(L) { var o = [], i; for (i = 0; i < N; i++) { if (!L[i]) { o.push(i); } } return o; }
  /* Linie ziehen -> Anzahl geschlossener Kästchen */
  function draw1(L, O, e, p) {
    var bs = boxesOf(e), k = 0, i;
    L[e] = p;
    for (i = 0; i < bs.length; i++) { if (sides(L, bs[i]) === 4) { if (O) { O[bs[i]] = p; } k++; } }
    return k;
  }

  /* Kästchen, die die Linie e schließen würde */
  function closes(L, e) { var bs = boxesOf(e), o = [], i; if (L[e]) { return o; } for (i = 0; i < bs.length; i++) { if (sides(L, bs[i]) === 3) { o.push(bs[i]); } } return o; }
  function adj(a, b) { return Math.abs(Math.floor(a / C) - Math.floor(b / C)) + Math.abs(a % C - b % C) === 1; }
  /* Darf die Linie gezogen werden? Nach einem geschlossenen Kästchen nur noch angrenzende schließen */
  function allowed(e) {
    if (lines[e]) { return false; }
    if (!chain.length) { return true; }
    var cl = closes(lines, e), i, j;
    if (!cl.length) { return true; }
    for (i = 0; i < cl.length; i++) { for (j = 0; j < chain.length; j++) { if (adj(cl[i], chain[j])) { return true; } } }
    return false;
  }
  function anyAllowed() { for (var e = 0; e < N; e++) { if (allowed(e)) { return true; } } return false; }
  function only(list) { var o = [], i; for (i = 0; i < list.length; i++) { if (allowed(list[i])) { o.push(list[i]); } } return o; }

  /* ---------- Gegner Gerät ---------- */
  function closing(L) { var o = [], f = free(L), i, bs, j; for (i = 0; i < f.length; i++) { bs = boxesOf(f[i]); for (j = 0; j < bs.length; j++) { if (sides(L, bs[j]) === 3) { o.push(f[i]); break; } } } return o; }
  function safe(L) { var o = [], f = free(L), i, bs, j, ok; for (i = 0; i < f.length; i++) { bs = boxesOf(f[i]); ok = true; for (j = 0; j < bs.length; j++) { if (sides(L, bs[j]) === 2) { ok = false; } } if (ok) { o.push(f[i]); } } return o; }
  /* Wie viele Kästchen kann der Gegner nach dieser Linie nacheinander nehmen? */
  function giveaway(L, e) {
    var t = L.slice(), n = 0, c;
    draw1(t, null, e, 2);
    for (;;) { c = closing(t); if (!c.length) { break; } n += draw1(t, null, c[0], 1); }
    return n;
  }
  function cpuMove() {
    var c = only(closing(lines)), s, f, i, best, bv, g;
    if (level === "easy" && rnd(100) < 50) { f = only(free(lines)); return f[rnd(f.length)]; }
    if (c.length) { return c[rnd(c.length)]; }
    s = only(safe(lines));
    if (s.length) { return s[rnd(s.length)]; }
    f = only(free(lines));
    if (level === "mid") { return f[rnd(f.length)]; }
    best = f[0]; bv = 1e9;
    for (i = 0; i < f.length; i++) { g = giveaway(lines, f[i]); if (g < bv) { bv = g; best = f[i]; } }
    return best;
  }

  /* ---------- Ablauf ---------- */
  var myP = function () { return MP.watching() ? 0 : MP.seat() === MP.first() ? 1 : 2; };   // 0 = schaut nur zu
  var seatOf = function (p) { return p === 1 ? MP.first() : 1 - MP.first(); };
  function name(p) {
    if (mode === "local") { return "Spieler " + p; }
    if (mode === "online") { return p === myP() ? "Du" : MP.names()[seatOf(p)] || "Gegner"; }
    return p === 1 ? "Du" : "Gerät";
  }
  function count(p) { var n = 0, i; for (i = 0; i < R * C; i++) { if (owner[i] === p) { n++; } } return n; }
  function isCpu() { return mode === "cpu" && turn === 2 && !over; }
  function locked() { return over || anim || isCpu() || (mode === "online" && turn !== myP()); }
  function newGame() {
    var i;
    clearTimeout(cpuT); lines = []; owner = [];
    for (i = 0; i < N; i++) { lines.push(0); } for (i = 0; i < R * C; i++) { owner.push(0); }
    over = false; seq = []; lastLine = -1; anim = false; chain = [];
    if (mode === "online") { turn = 1; } else { turn = starter; starter = 3 - starter; }
    render(); if (isCpu()) { cpuGo(); }
  }
  function play(e, quiet) {
    if (over || e < 0 || e >= N || !allowed(e)) { return -1; }
    var p = turn, cl = closes(lines, e), k = draw1(lines, owner, e, p);
    lastLine = e; chain = cl;
    if (count(1) + count(2) === R * C) {
      over = true;
      var a = count(1), bb = count(2);
      if (mode !== "online") { if (a === bb) { score.d++; } else if (a > bb) { score.a++; } else { score.b++; } if (!quiet) { store.set("kk.score", score); } }
    } else if (!k) { turn = 3 - p; }
    else if (!anyAllowed()) { turn = 3 - p; chain = []; }   // keine erlaubte Linie mehr: der andere ist dran
    if (!quiet) {
      SND.play(k ? "punkt" : "linie");   // Kästchen geschlossen: kurzes Signal
      if (over) { var rr = result(); setTimeout(function () { SND.end(rr === 3 || MP.watching() ? null : mode === "local" || rr === (mode === "online" ? myP() : 1)); }, 300); }
      render();
    }
    return k ? 1 : 0;
  }
  function result() { var a = count(1), bb = count(2); return a === bb ? 3 : a > bb ? 1 : 2; }
  function cpuGo() { render(); cpuT = setTimeout(function () { if (isCpu()) { play(cpuMove()); if (isCpu()) { cpuGo(); } } }, 450); }
  function userPlay(e) {
    if (locked()) { return; }
    var p = turn;
    if (play(e) < 0) { return; }
    if (mode === "online") {
      seq.push(e);
      if (over || turn !== p) { MP.send({ s: seq }); seq = []; if (over) { var r = result(); MP.end(r === 3 ? -1 : seatOf(r)); } }
    }
    if (isCpu()) { cpuGo(); }
  }
  function remoteSeq(list, quiet) {
    var k = 0;
    if (quiet) { for (; k < list.length; k++) { play(list[k], true); } return; }
    anim = true;
    (function step() {
      if (k >= list.length) { anim = false; render(); if (over) { var r = result(); MP.end(r === 3 ? -1 : seatOf(r)); } return; }
      play(list[k++]); setTimeout(step, 350);
    })();
  }
  function opp() { return MP.watching() ? name(turn) : "Gegner"; }
  function msg() {
    var a = count(1), bb = count(2);
    if (over) {
      var r = result(), my = mode === "online" ? myP() : 1;
      if (r === 3) { return "Unentschieden – " + a + " zu " + bb; }
      if (mode === "local" || MP.watching()) { return name(r) + " gewinnt " + Math.max(a, bb) + " zu " + Math.min(a, bb); }
      return (r === my ? "Du gewinnst " : mode === "online" ? "Gegner gewinnt " : "Das Gerät gewinnt ") + Math.max(a, bb) + " zu " + Math.min(a, bb);
    }
    if (isCpu() || anim) { return mode === "online" ? opp() + " zieht …" : "Das Gerät zieht …"; }
    var hint = chain.length ? " – nur ein angrenzendes Kästchen schließen" : "";
    if (mode === "online") { return turn === myP() ? "Du bist dran" + hint : opp() + " ist dran …"; }
    return (mode === "cpu" ? "Du bist dran" : "Spieler " + turn + " ist dran") + hint;
  }

  /* ---------- Anzeige (SVG) ---------- */
  var COL = ["", "", ""];
  function render() {
    var W = fitWidth(440, 1, el), g = W / (C + 1), o = g / 2, h = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + (g * (R + 1)) + '" viewBox="0 0 ' + W + " " + (g * (R + 1)) + '">', i, r, c, x1, y1, x2, y2, e, can = !locked();
    var cc = (w.UI && w.UI.c) || { link: "#1F3A5F", err: "#C0362C", tx: "#111", mu: "#999", bd: "#ccc", acs: "#dde" };
    COL = ["", cc.link, cc.err];
    for (i = 0; i < R * C; i++) {
      if (!owner[i]) { continue; }
      r = Math.floor(i / C); c = i % C;
      h += '<rect x="' + (o + c * g + 3) + '" y="' + (o + r * g + 3) + '" width="' + (g - 6) + '" height="' + (g - 6) + '" rx="6" fill="' + COL[owner[i]] + '" fill-opacity=".28"/>';
      h += '<text x="' + (o + c * g + g / 2) + '" y="' + (o + r * g + g / 2 + g * 0.12) + '" text-anchor="middle" font-size="' + Math.round(g * 0.36) + '" font-weight="700" fill="' + COL[owner[i]] + '">' + (owner[i] === 1 ? "1" : "2") + "</text>";
    }
    for (e = 0; e < N; e++) {
      if (e < HN) { r = Math.floor(e / C); c = e % C; x1 = o + c * g; y1 = o + r * g; x2 = x1 + g; y2 = y1; }
      else { r = Math.floor((e - HN) / (C + 1)); c = (e - HN) % (C + 1); x1 = o + c * g; y1 = o + r * g; x2 = x1; y2 = y1 + g; }
      if (lines[e]) { h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + COL[lines[e]] + '" stroke-width="' + Math.max(3, g * 0.09) + '" stroke-linecap="round"' + (e === lastLine ? ' stroke-dasharray="' + g * 0.18 + " " + g * 0.08 + '"' : "") + "/>"; }
      else {
        h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + cc.bd + '" stroke-width="2" stroke-dasharray="2 6"/>';
        if (can && allowed(e)) { h += '<line class="kk-hit" data-e="' + e + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="transparent" stroke-width="' + g * 0.42 + '"/>'; }
      }
    }
    for (r = 0; r <= R; r++) { for (c = 0; c <= C; c++) { h += '<circle cx="' + (o + c * g) + '" cy="' + (o + r * g) + '" r="' + Math.max(3, g * 0.07) + '" fill="' + cc.tx + '"/>'; } }
    el.innerHTML = h + "</svg>";
    el.style.width = W + "px";
    $("#kkMsg").textContent = msg();
    $("#kkA").textContent = count(1); $("#kkB").textContent = count(2);
    $("#kkAl").textContent = name(1); $("#kkBl").textContent = name(2);
    $("#kkW").textContent = mode === "online" ? "–" : score.a + " : " + score.b;
    $("#kkNew").disabled = mode === "online";
  }
  el.onclick = function (e) {
    var t = e.target || e.srcElement, a = t && t.getAttribute && t.getAttribute("data-e");
    if (a != null && a !== "") { userPlay(+a); }
  };
  $("#kkNew").onclick = newGame;
  $("#kkSize").onchange = function () { var s = +$("#kkSize").value; R = C = s; HN = (R + 1) * C; N = HN + R * (C + 1); store.set("kk.size", s); newGame(); };
  w.addEventListener("resize", function () { if (lines) { render(); } }, false);
  if (w.UI && w.UI.css) { w.UI.css(function () { setTimeout(function () { if (lines) { render(); } }, 0); return ""; }); }
  var sz = store.get("kk.size", 5); R = C = sz; HN = (R + 1) * C; N = HN + R * (C + 1); $("#kkSize").value = String(sz);

  MP.init({
    game: "kaesekaestchen", title: "Käsekästchen", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k;
      mode = c.mode; level = c.level || level; starter = 1;
      $("#kkSize").disabled = mode === "online";
      R = C = mode === "online" ? 5 : store.get("kk.size", 5);   // online immer 5 × 5
      HN = (R + 1) * C; N = HN + R * (C + 1);
      newGame();
      if (mode === "online" && c.moves) { for (k = 0; k < c.moves.length; k++) { if (c.moves[k].d && c.moves[k].d.s) { remoteSeq(c.moves[k].d.s, true); } } render(); }
    },
    idle: function () { return !anim; },
    remote: function (dd) { if (mode === "online" && dd && dd.s && turn !== myP()) { remoteSeq(dd.s); } }
  });
})(window, document);
