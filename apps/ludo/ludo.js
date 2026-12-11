/* edding – Mensch ärgere dich nicht. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js ($, store, rnd, fitWidth) und mehrspieler.js.

   Regeln: Mit einer 6 eine Figur aufs Startfeld setzen (Pflicht, solange das Startfeld frei ist), eigenes Startfeld räumen,
   nach einer 6 noch einmal würfeln, ohne Figur auf dem Feld bis zu dreimal würfeln. Schlagen auf dem Zielfeld,
   im Haus wird nicht übersprungen. Wer zuerst alle vier Figuren im Haus hat, gewinnt.
   Gegen das Gerät: 1–3 Gegner; gleiches Gerät: 2–4 Spieler; online: zwei Spieler (Rot gegen Grün).
   Position einer Figur: -1 = Ausgangsfeld (B), 0–39 Schritte ab dem eigenen Startfeld, 40–43 = Haus.
   Online wird ein ganzer Zug als Folge {d: Würfel, m: Figur oder -1} geschickt. */
(function (w, d) {
  "use strict";
  var NAMES = ["Rot", "Blau", "Grün", "Gelb"], COLORS = ["#e53935", "#1e88e5", "#43a047", "#fdd835"];
  var PATH = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0], [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [10, 5],
    [10, 6], [9, 6], [8, 6], [7, 6], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 10], [4, 10], [4, 9], [4, 8], [4, 7], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 5]];
  var GOAL = [[[1, 5], [2, 5], [3, 5], [4, 5]], [[5, 1], [5, 2], [5, 3], [5, 4]], [[9, 5], [8, 5], [7, 5], [6, 5]], [[5, 9], [5, 8], [5, 7], [5, 6]]];
  var HOME = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[9, 0], [10, 0], [9, 1], [10, 1]], [[9, 9], [10, 9], [9, 10], [10, 10]], [[0, 9], [1, 9], [0, 10], [1, 10]]];
  var mode = "cpu", level = "mid", count = store.get("lu.count", 3);
  var pos, active, human, turn, die, tries, phase, over, winner, cpuT = 0, seq = [], lastMove = null, anim = false, wins = store.get("lu.wins", { w: 0, l: 0 });
  var el = $("#luBoard");

  function abs(p, k) { return (p * 10 + k) % 40; }                     // Schritt k von Spieler p -> Feld 0–39
  function onBoard(p) { for (var i = 0; i < 4; i++) { if (pos[p][i] >= 0 && pos[p][i] < 40) { return true; } } return false; }
  function athome(p) { for (var i = 0; i < 4; i++) { if (pos[p][i] === -1) { return true; } } return false; }
  function ownAt(p, f) { for (var i = 0; i < 4; i++) { if (pos[p][i] >= 0 && pos[p][i] < 40 && abs(p, pos[p][i]) === f) { return i; } } return -1; }
  function who(f) { var k, i; for (k = 0; k < active.length; k++) { i = ownAt(active[k], f); if (i >= 0) { return [active[k], i]; } } return null; }
  /* Kann Spieler p mit Würfel d noch etwas im Haus bewegen? (für die drei Versuche) */
  function stuckInGoal(p) {
    // keine Figur auf der Runde und im Haus kann sich keine mehr bewegen -> drei Versuche für eine 6
    if (onBoard(p)) { return false; }
    for (var i = 0; i < 4; i++) { if (pos[p][i] >= 40) { for (var dv = 1; dv <= 3; dv++) { if (target(p, i, dv) !== null) { return false; } } } }
    return true;
  }
  function target(p, i, dv) {
    var c = pos[p][i], n, k, own;
    if (c === -1) { return dv === 6 && ownAt(p, abs(p, 0)) < 0 ? 0 : null; }
    if (c >= 40) { n = c + dv; if (n > 43) { return null; } for (k = c + 1; k <= n; k++) { if (pos[p].indexOf(k) >= 0) { return null; } } return n; }
    n = c + dv;
    if (n > 43) { return null; }
    if (n >= 40) { for (k = 40; k <= n; k++) { if (pos[p].indexOf(k) >= 0) { return null; } } return n; }
    own = ownAt(p, abs(p, n));
    return own >= 0 ? null : n;
  }
  /* erlaubte Figuren für den Wurf (mit Pflichten: Rauskommen, Startfeld räumen) */
  function legal(p, dv) {
    var all = [], i, t, start = ownAt(p, abs(p, 0)), out = [];
    for (i = 0; i < 4; i++) { t = target(p, i, dv); if (t !== null) { all.push(i); } }
    if (dv === 6 && athome(p) && start < 0) { for (i = 0; i < all.length; i++) { if (pos[p][all[i]] === -1) { out.push(all[i]); } } if (out.length) { return out; } }
    if (start >= 0 && athome(p) && all.indexOf(start) >= 0) { return [start]; }
    return all;
  }
  function move(p, i, dv) {
    var t = target(p, i, dv), hit;
    if (t === null) { return false; }
    if (t < 40) { hit = who(abs(p, t)); if (hit && hit[0] !== p) { pos[hit[0]][hit[1]] = -1; lastMove = { p: p, i: i, hit: hit }; } else { lastMove = { p: p, i: i }; } }
    else { lastMove = { p: p, i: i }; }
    pos[p][i] = t;
    return true;
  }
  function done(p) { for (var i = 0; i < 4; i++) { if (pos[p][i] < 40) { return false; } } return true; }

  /* ---------- Gegner Gerät ---------- */
  function danger(p, f) {   // wie viele gegnerische Figuren stehen 1–6 Felder hinter f
    var n = 0, k, q, i, from;
    for (k = 0; k < active.length; k++) {
      q = active[k]; if (q === p) { continue; }
      for (i = 0; i < 4; i++) { if (pos[q][i] >= 0 && pos[q][i] < 40) { from = abs(q, pos[q][i]); var dist = (f - from + 40) % 40; if (dist >= 1 && dist <= 6) { n++; } } }
    }
    return n;
  }
  function choose(p, dv, opts) {
    if (opts.length === 1 || level === "easy") { return opts[rnd(opts.length)]; }
    var best = opts[0], bv = -1e9, k, i, c, t, v, hit, f;
    for (k = 0; k < opts.length; k++) {
      i = opts[k]; c = pos[p][i]; t = target(p, i, dv); v = 0;
      if (c === -1) { v += 50; }
      if (t >= 40) { v += 60 + t; }
      else {
        f = abs(p, t); hit = who(f);
        if (hit && hit[0] !== p) { v += 80 + pos[hit[0]][hit[1]]; }
        v += t * 0.5;
        if (level === "hard") { v -= danger(p, f) * 25; if (c >= 0 && c < 40) { v += danger(p, abs(p, c)) * 18; } }
        if (t === 0) { v -= 5; }
      }
      v += Math.random() * 3;
      if (v > bv) { bv = v; best = i; }
    }
    return best;
  }

  /* ---------- Ablauf ---------- */
  var myColor = function () { return MP.seat() === MP.first() ? 0 : 2; };
  var seatOf = function (p) { return p === 0 ? MP.first() : 1 - MP.first(); };
  function isHuman(p) { return human.indexOf(p) >= 0; }
  function locked() { return over || anim || !isHuman(turn) || (mode === "online" && turn !== myColor()); }
  function newGame() {
    clearTimeout(cpuT);
    pos = [[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]];
    if (mode === "online") { active = [0, 2]; human = [myColor()]; }
    else if (mode === "cpu") { active = count === 1 ? [0, 2] : count === 2 ? [0, 1, 2] : [0, 1, 2, 3]; human = [0]; }
    else { active = count <= 2 ? [0, 2] : count === 3 ? [0, 1, 2] : [0, 1, 2, 3]; human = active.slice(); }
    turn = active[0]; die = 0; tries = 0; phase = "roll"; over = false; winner = -1; seq = []; lastMove = null; anim = false;
    render(); auto();
  }
  function nextPlayer() {
    var k = active.indexOf(turn);
    turn = active[(k + 1) % active.length]; die = 0; tries = 0; phase = "roll";
  }
  /* würfeln (dv vorgegeben beim Nachspielen) */
  function roll(dv, quiet) {
    if (over || phase !== "roll") { return; }
    die = dv || (1 + rnd(6)); tries++;
    var opts = legal(turn, die);
    if (!opts.length) {
      if (mode === "online" && !quiet && turn === myColor()) { seq.push({ d: die, m: -1 }); }
      if (stuckInGoal(turn) && tries < 3 && die !== 6) { phase = "roll"; }       // noch ein Versuch
      else if (die === 6) { phase = "roll"; tries = 0; }
      else { endTurn(quiet); return; }
      if (!quiet) { render(); auto(); }
      return;
    }
    phase = "move";
    if (!quiet) { render(); auto(); }
    if (opts.length === 1 && isHuman(turn) && !quiet && !(mode === "online" && turn !== myColor())) {
      setTimeout(function () { if (phase === "move") { pick(opts[0]); } }, 450);
    }
  }
  function pick(i, quiet) {
    if (phase !== "move" || legal(turn, die).indexOf(i) < 0) { return; }
    if (mode === "online" && !quiet && turn === myColor()) { seq.push({ d: die, m: i }); }
    move(turn, i, die);
    if (done(turn)) { over = true; winner = turn; finish(quiet); if (!quiet) { render(); } return; }
    if (die === 6) { phase = "roll"; tries = 0; } else { endTurn(quiet); return; }
    if (!quiet) { render(); auto(); }
  }
  function endTurn(quiet) {
    var me = mode === "online" && turn === myColor() && !quiet;
    nextPlayer();
    if (me) { MP.send({ s: seq }); seq = []; }
    if (!quiet) { render(); auto(); }
  }
  function finish(quiet) {
    if (mode === "cpu" && !quiet) { if (winner === 0) { wins.w++; } else { wins.l++; } store.set("lu.wins", wins); }
    if (mode === "online") {
      if (!quiet && turn === myColor()) { MP.send({ s: seq }); seq = []; }
      MP.end(seatOf(winner));
    }
  }
  /* Gerät und Nachspielen laufen automatisch */
  function auto() {
    clearTimeout(cpuT);
    if (over || isHuman(turn) || mode === "online") { return; }
    cpuT = setTimeout(function () {
      if (phase === "roll") { roll(); }
      else if (phase === "move") { pick(choose(turn, die, legal(turn, die))); }
    }, phase === "roll" ? 650 : 550);
  }
  function remoteSeq(list, quiet) {
    var k = 0;
    if (quiet) { for (; k < list.length; k++) { roll(list[k].d, true); if (list[k].m >= 0) { pick(list[k].m, true); } } return; }
    anim = true;
    (function step() {
      if (k >= list.length || over) { anim = false; render(); return; }
      var s = list[k++]; anim = true;
      roll(s.d, true); render();
      setTimeout(function () { if (s.m >= 0) { pick(s.m, true); } render(); setTimeout(step, 450); }, 600);
    })();
  }
  function label(p) {
    if (mode === "online") { return p === myColor() ? "Du (" + NAMES[p] + ")" : (MP.names()[seatOf(p)] || "Gegner") + " (" + NAMES[p] + ")"; }
    if (mode === "cpu") { return p === 0 ? "Du (Rot)" : "Gerät " + NAMES[p]; }
    return NAMES[p];
  }
  function msg() {
    if (over) { return label(winner) + (winner === 0 && mode === "cpu" || mode === "online" && winner === myColor() ? " – gewonnen!" : " gewinnt!"); }
    var s = label(turn);
    if (anim || (!isHuman(turn) && mode !== "online")) { return s + (die ? " würfelt " + die : " ist dran …"); }
    if (mode === "online" && turn !== myColor()) { return s + " ist dran …"; }
    if (phase === "roll") { return (mode === "local" ? s + ": " : "") + (tries && die ? "Leider " + die + ". " : "") + (die === 6 && tries === 0 ? "6! Noch einmal würfeln" : "Würfeln") + (tries && stuckInGoal(turn) ? " (Versuch " + (tries + 1) + " von 3)" : ""); }
    return (mode === "local" ? s + ": " : "") + "Eine " + die + " – tippe eine Figur an";
  }

  /* ---------- Anzeige ---------- */
  var FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
  function render() {
    var W = fitWidth(460, 1, el), cs = W / 11, h = "", i, k, p, f, x, y, opts = phase === "move" && !locked() ? legal(turn, die) : [];
    function cell(cx, cy, cls, style, inner) {
      return '<div class="lu-f ' + cls + '" style="left:' + (cx * cs + cs * 0.08) + "px;top:" + (cy * cs + cs * 0.08) + "px;width:" + cs * 0.84 + "px;height:" + cs * 0.84 + "px;" + (style || "") + '">' + (inner || "") + "</div>";
    }
    for (i = 0; i < 40; i++) {
      var sc = -1; for (k = 0; k < 4; k++) { if (i === k * 10) { sc = k; } }
      h += cell(PATH[i][0], PATH[i][1], "path", sc >= 0 ? "background:" + COLORS[sc] + ";opacity:.85" : "");
    }
    for (k = 0; k < 4; k++) {
      for (i = 0; i < 4; i++) {
        h += cell(GOAL[k][i][0], GOAL[k][i][1], "goal", "border-color:" + COLORS[k] + ";background:" + COLORS[k] + "33");
        h += cell(HOME[k][i][0], HOME[k][i][1], "home", "border-color:" + COLORS[k]);
      }
    }
    // Figuren
    for (k = 0; k < active.length; k++) {
      p = active[k];
      for (i = 0; i < 4; i++) {
        var q = pos[p][i];
        if (q === -1) { x = HOME[p][i][0]; y = HOME[p][i][1]; }
        else if (q >= 40) { x = GOAL[p][q - 40][0]; y = GOAL[p][q - 40][1]; }
        else { f = abs(p, q); x = PATH[f][0]; y = PATH[f][1]; }
        var can = p === turn && opts.indexOf(i) >= 0, lm = lastMove && lastMove.p === p && lastMove.i === i;
        h += '<div class="lu-pc' + (can ? " can" : "") + (lm ? " lm" : "") + '"' + (can ? ' data-i="' + i + '"' : "") + ' style="left:' + (x * cs + cs * 0.16) + "px;top:" + (y * cs + cs * 0.16) + "px;width:" + cs * 0.68 + "px;height:" + cs * 0.68 + "px;line-height:" + cs * 0.68 + "px;font-size:" + Math.round(cs * 0.34) + "px;background:" + COLORS[p] + (p === 3 ? ";color:#333" : "") + '">' + (i + 1) + "</div>";
      }
    }
    // Würfel in der Mitte
    var canRoll = phase === "roll" && !locked();
    h += '<div class="lu-die' + (canRoll ? " can" : "") + '" id="luDie" style="left:' + (5.02 * cs) + "px;top:" + (5.02 * cs) + "px;width:" + (0.96 * cs) + "px;height:" + (0.96 * cs) + "px;line-height:" + (0.96 * cs) + "px;font-size:" + Math.round(cs * 1.05) + "px;color:" + COLORS[turn] + '">' + (die ? FACES[die] : "?") + "</div>";
    el.style.width = el.style.height = W + "px";
    el.innerHTML = h;
    $("#luMsg").textContent = msg();
    $("#luRoll").disabled = !canRoll;
    $("#luWins").textContent = mode === "cpu" ? "Gegen das Gerät: " + wins.w + " Siege, " + wins.l + " Niederlagen" : "";
    $("#luNew").disabled = mode === "online";
    $("#luCountRow").style.display = mode === "online" ? "none" : "";
    $("#luCountLbl").textContent = mode === "cpu" ? "Gegner" : "Spieler";
  }
  el.onclick = function (e) {
    var t = e.target || e.srcElement;
    if (t && t.id === "luDie") { if (phase === "roll" && !locked()) { roll(); } return; }
    while (t && t !== el && !(t.getAttribute && t.getAttribute("data-i"))) { t = t.parentNode; }
    if (t && t !== el && !locked()) { pick(+t.getAttribute("data-i")); }
  };
  $("#luRoll").onclick = function () { if (phase === "roll" && !locked()) { roll(); } };
  $("#luNew").onclick = newGame;
  $("#luCount").onchange = function () { count = +$("#luCount").value; store.set("lu.count", count); newGame(); };
  d.addEventListener("keydown", function (e) { var tg = e.target || e.srcElement; if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) { return; } if (e.keyCode === 32 && phase === "roll" && !locked()) { roll(); if (e.preventDefault) { e.preventDefault(); } } }, false);
  w.addEventListener("resize", function () { if (pos) { render(); } }, false);
  if (w.UI && w.UI.css) {
    w.UI.css(function (c) {
      return ".lu-f{border-color:" + c.bd + "}.lu-f.path{background:" + c.sf + "}#luBoard{background:" + c.sf2 + "}.lu-die{background:" + c.sf + "}.lu-die.can{box-shadow:0 0 0 3px " + c.ac + "}" +
        ".lu-pc.can{box-shadow:0 0 0 3px " + c.tx + "}";
    });
  }
  function syncCount() {
    var sel = $("#luCount"), h = "", lo = mode === "cpu" ? 1 : 2, hi = mode === "cpu" ? 3 : 4, i;
    count = Math.max(lo, Math.min(hi, count));
    for (i = lo; i <= hi; i++) { h += '<option value="' + i + '"' + (i === count ? " selected" : "") + ">" + i + "</option>"; }
    sel.innerHTML = h;
  }

  MP.init({
    game: "ludo", title: "Mensch ärgere dich nicht", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k;
      mode = c.mode; level = c.level || level;
      if (mode !== "online") { count = store.get("lu.count", mode === "cpu" ? 3 : 4); syncCount(); }
      newGame();
      if (mode === "online" && c.moves) { for (k = 0; k < c.moves.length; k++) { if (c.moves[k].d && c.moves[k].d.s) { remoteSeq(c.moves[k].d.s, true); } } render(); }
    },
    remote: function (dd) { if (mode === "online" && dd && dd.s && turn !== myColor()) { remoteSeq(dd.s); } }
  });
})(window, document);
