/* edding – Leiterspiel (Leitern und Rutschen). Reines ES5. Identische Kopie in systemtools-web und WP-web.apps.
   Braucht design.js, common.js und mehrspieler.js. Feld 1 bis 100: Leitern führen hinauf, Rutschen hinunter.
   Gegen 1–3 Gerät-Spieler, 2–4 Spieler am selben Gerät oder online zu zweit (der Würfelnde schickt seine Würfe). */
(function (w, d) {
  "use strict";
  var LADDERS = { 3: 22, 8: 30, 20: 41, 28: 76, 37: 58, 50: 69, 63: 81, 71: 92 };
  var SLIDES = { 17: 7, 34: 12, 47: 26, 54: 35, 66: 45, 79: 59, 86: 52, 88: 67, 95: 74, 99: 80 };
  var COLORS = ["#e8455a", "#2f7df6", "#22b573", "#f2b822"], NAMES = ["Rot", "Blau", "Grün", "Gelb"];
  var mode = "cpu", bots = 1, count = store.get("lt.count", 2), rules = store.get("lt.rules", { six: "on", over: "bounce" });
  var wins = store.get("lt.wins", { w: 0, l: 0 });
  var pos, players, turn, die, phase, over, winner, seq, anim = false, timer = null, lastNote = "";

  /* ---------- Brett ---------- */
  function xy(n) {
    var r = Math.floor((n - 1) / 10), c = (n - 1) % 10;
    if (r % 2) { c = 9 - c; }
    return [c * 10 + 5, (9 - r) * 10 + 5];
  }
  function svgBoard() {
    var s = '<svg viewBox="0 0 100 100" class="lt-svg" aria-hidden="true">', k, a, b, dx, dy, len, nx, ny, i, t, px, py, path;
    for (k in SLIDES) {
      if (!SLIDES.hasOwnProperty(k)) { continue; }
      a = xy(+k); b = xy(SLIDES[k]);
      dx = b[0] - a[0]; dy = b[1] - a[1]; len = Math.sqrt(dx * dx + dy * dy); nx = -dy / len; ny = dx / len;
      path = "M" + a[0] + " " + a[1];
      for (i = 1; i <= 12; i++) {
        t = i / 12; px = a[0] + dx * t + nx * Math.sin(t * Math.PI * 3) * 2.2; py = a[1] + dy * t + ny * Math.sin(t * Math.PI * 3) * 2.2;
        path += " L" + px.toFixed(2) + " " + py.toFixed(2);
      }
      s += '<path d="' + path + '" class="lt-sl-o"/><path d="' + path + '" class="lt-sl"/>' +
        '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="2.4" class="lt-sl-h"/>';
    }
    for (k in LADDERS) {
      if (!LADDERS.hasOwnProperty(k)) { continue; }
      a = xy(+k); b = xy(LADDERS[k]);
      dx = b[0] - a[0]; dy = b[1] - a[1]; len = Math.sqrt(dx * dx + dy * dy); nx = -dy / len * 1.9; ny = dx / len * 1.9;
      s += '<line x1="' + (a[0] + nx) + '" y1="' + (a[1] + ny) + '" x2="' + (b[0] + nx) + '" y2="' + (b[1] + ny) + '" class="lt-ld"/>' +
        '<line x1="' + (a[0] - nx) + '" y1="' + (a[1] - ny) + '" x2="' + (b[0] - nx) + '" y2="' + (b[1] - ny) + '" class="lt-ld"/>';
      for (i = 1; i < Math.round(len / 3.2); i++) {
        t = i / Math.round(len / 3.2); px = a[0] + dx * t; py = a[1] + dy * t;
        s += '<line x1="' + (px + nx) + '" y1="' + (py + ny) + '" x2="' + (px - nx) + '" y2="' + (py - ny) + '" class="lt-rg"/>';
      }
    }
    return s + "</svg>";
  }
  function drawBoard() {
    var h = "", n, r, c;
    for (r = 9; r >= 0; r--) {
      for (c = 0; c < 10; c++) {
        n = r * 10 + (r % 2 ? 10 - c : c + 1);
        h += '<div class="lt-c' + ((r + c) % 2 ? " alt" : "") + (n === 100 ? " goal" : "") + '"><span>' + n + "</span></div>";
      }
    }
    $("#ltBoard").innerHTML = '<div class="lt-grid">' + h + "</div>" + svgBoard() + '<div id="ltPcs"></div>';
  }

  /* ---------- Ablauf ---------- */
  var myIdx = function () { return MP.seat() === MP.first() ? 0 : 1; };
  var seatOf = function (p) { return p === 0 ? MP.first() : 1 - MP.first(); };
  function isHuman(p) { return mode === "local" || (mode === "cpu" && p === 0) || (mode === "online" && p === myIdx()); }
  function newGame() {
    clearTimeout(timer); clearTimeout(rTimer); queue = []; anim = false;
    var n = mode === "online" ? 2 : mode === "cpu" ? bots + 1 : count, k;
    players = []; pos = [];
    for (k = 0; k < n; k++) { players.push(k); pos.push(0); }
    turn = 0; die = 0; phase = "roll"; over = false; winner = -1; seq = []; lastNote = "";
    render(); auto();
  }
  function curRules() { return mode === "online" ? { six: "on", over: "bounce" } : rules; }
  /* Zug mit Wurf dv; quiet = Nachspielen ohne Animation */
  function roll(dv, quiet) {
    if (over || phase !== "roll" || anim) { return; }
    die = dv || (1 + rnd(6));
    if (mode === "online" && !quiet && turn === myIdx()) { seq.push(die); }
    var from = pos[turn], to = from + die, R = curRules(), steps = [], k;
    if (to > 100) { to = R.over === "bounce" ? 200 - to : from; }
    if (to !== from) {
      if (from + die <= 100 || R.over !== "bounce") { for (k = from + 1; k <= to; k++) { steps.push(k); } }
      else { for (k = from + 1; k <= 100; k++) { steps.push(k); } for (k = 99; k >= to; k--) { steps.push(k); } }
    }
    var jump = LADDERS[to] || SLIDES[to] || 0;
    lastNote = to === from && from + die > 100 ? "Zu weit – " + who(turn) + " bleibt stehen" : LADDERS[to] ? who(turn) + " klettert auf " + jump + "!" : SLIDES[to] ? who(turn) + " rutscht auf " + jump + " hinunter" : "";
    if (quiet) { pos[turn] = jump || to; after(true); return; }
    anim = true; phase = "anim"; render();
    (function step() {
      if (steps.length) { pos[turn] = steps.shift(); renderPieces(); timer = setTimeout(step, 140); return; }
      if (jump) { timer = setTimeout(function () { pos[turn] = jump; renderPieces(); timer = setTimeout(function () { anim = false; after(false); }, 420); }, 260); return; }
      anim = false; after(false);
    })();
  }
  function after(quiet) {
    var me = mode === "online" && turn === myIdx() && !quiet;
    if (pos[turn] === 100) {
      over = true; winner = turn; phase = "end";
      if (mode === "cpu" && !quiet) { if (winner === 0) { wins.w++; } else { wins.l++; } store.set("lt.wins", wins); }
      if (mode === "online") { if (me) { MP.send({ s: seq }); seq = []; } MP.end(seatOf(winner)); }
      if (!quiet) { render(); }
      return;
    }
    if (die === 6 && curRules().six === "on") { phase = "roll"; if (!quiet) { lastNote = (lastNote ? lastNote + " · " : "") + "6 – nochmal würfeln"; } }
    else {
      phase = "roll"; turn = (turn + 1) % players.length;
      if (me) { MP.send({ s: seq }); seq = []; }
    }
    if (!quiet) { render(); auto(); }
  }
  function auto() {
    clearTimeout(timer);
    if (over || mode === "online" || isHuman(turn)) { return; }
    timer = setTimeout(function () { roll(); }, 700);
  }
  /* Würfe des Gegners der Reihe nach abspielen (eigene Warteschlange, damit nichts verloren geht) */
  var queue = [], rTimer = null;
  function remoteSeq(list, quiet) {
    var k;
    if (quiet) { for (k = 0; k < list.length; k++) { roll(list[k], true); } return; }
    for (k = 0; k < list.length; k++) { queue.push(list[k]); }
    pump();
  }
  function pump() {
    clearTimeout(rTimer);
    if (!queue.length) { return; }
    if (anim || phase !== "roll") { rTimer = setTimeout(pump, 150); return; }
    roll(queue.shift()); rTimer = setTimeout(pump, 200);
  }
  /* ---------- Anzeige ---------- */
  function who(p) {
    if (mode === "online") { return p === myIdx() ? "Du" : MP.names()[seatOf(p)] || "Gegner"; }
    if (mode === "cpu") { return p === 0 ? "Du" : (bots === 1 ? "Gerät" : "Gerät " + p); }
    return NAMES[p];
  }
  function renderPieces() {
    var h = "", k, c, here, idx, j, off;
    for (k = 0; k < players.length; k++) {
      if (!pos[k]) { continue; }
      c = xy(pos[k]); here = []; for (j = 0; j < players.length; j++) { if (pos[j] === pos[k]) { here.push(j); } }
      idx = here.indexOf(k); off = here.length > 1 ? [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]][idx] : [0, 0];
      h += '<i class="lt-p' + (k === turn && !over ? " on" : "") + '" style="left:' + (c[0] + off[0]) + "%;top:" + (c[1] + off[1]) + "%;background:" + COLORS[k] + '"></i>';
    }
    $("#ltPcs").innerHTML = h;
  }
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function render() {
    var k, h = "", can = !over && phase === "roll" && !anim && isHuman(turn);
    renderPieces();
    for (k = 0; k < players.length; k++) {
      h += '<span class="lt-who' + (k === turn && !over ? " on" : "") + '"><i style="background:' + COLORS[k] + '"></i>' + esc(who(k)) + " · " + (pos[k] || "Start") + "</span>";
    }
    $("#ltPlayers").innerHTML = h;
    var dh = "";
    if (die) { dh = '<span class="lt-die">'; for (k = 0; k < 9; k++) { dh += "<i" + (PIPS[die].indexOf(k) >= 0 ? ' class="p"' : "") + "></i>"; } dh += "</span>"; }
    $("#ltDie").innerHTML = dh;
    $("#ltMsg").textContent = over ? (mode === "local" ? NAMES[winner] + " gewinnt!" : winner === (mode === "online" ? myIdx() : 0) ? "Du gewinnst!" : who(winner) + " gewinnt.") :
      (isHuman(turn) ? (mode === "local" ? NAMES[turn] + " ist dran" : "Du bist dran") : mode === "online" ? "Warte auf den Gegner …" : who(turn) + " ist dran");
    $("#ltNote").textContent = lastNote;
    $("#ltRoll").disabled = !can;
    $("#ltNew").style.display = mode === "online" ? "none" : ""; $("#ltNew").parentNode.className = mode === "online" ? "ctl c1" : "ctl c2";
    $("#ltOpt").style.display = mode === "online" ? "none" : "";
    $("#ltCountRow").style.display = mode === "local" ? "" : "none";
    $("#ltWins").textContent = mode === "cpu" ? "Gegen das Gerät: " + wins.w + " Siege, " + wins.l + " Niederlagen" : "";
  }
  function syncOpts() {
    var h = "", i;
    for (i = 2; i <= 4; i++) { h += '<option value="' + i + '"' + (i === count ? " selected" : "") + ">" + i + "</option>"; }
    $("#ltCount").innerHTML = h;
    $("#ltSix").value = rules.six; $("#ltOver").value = rules.over;
  }

  $("#ltRoll").onclick = function () { if (!over && phase === "roll" && !anim && isHuman(turn)) { roll(); } };
  $("#ltNew").onclick = newGame;
  $("#ltCount").onchange = function () { count = +$("#ltCount").value; store.set("lt.count", count); newGame(); };
  $("#ltSix").onchange = function () { rules.six = $("#ltSix").value; store.set("lt.rules", rules); };
  $("#ltOver").onchange = function () { rules.over = $("#ltOver").value; store.set("lt.rules", rules); };
  d.addEventListener("keydown", function (e) { var tg = e.target || e.srcElement; if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) { return; } if (e.keyCode === 32) { $("#ltRoll").onclick(); if (e.preventDefault) { e.preventDefault(); } } }, false);
  if (w.UI && w.UI.css) {
    w.UI.css(function (c) { return ".lt-who.on{border-color:" + c.ac + "}.lt-die{background:#fff}"; });
  }

  drawBoard(); syncOpts();
  MP.init({
    game: "leiter", title: "Leiterspiel", el: $("#mp"),
    levels: [["1", "1 Gerät"], ["2", "2 Geräte"], ["3", "3 Geräte"]], level: "1",
    start: function (c) {
      var k;
      mode = c.mode; if (mode === "cpu") { bots = +(c.level || 1) || 1; }
      newGame();
      if (mode === "online" && c.moves) { for (k = 0; k < c.moves.length; k++) { if (c.moves[k].d && c.moves[k].d.s) { remoteSeq(c.moves[k].d.s, true); } } lastNote = ""; render(); }
    },
    remote: function (dd) { if (mode === "online" && dd && dd.s && turn !== myIdx()) { remoteSeq(dd.s); } }
  });
})(window, document);
