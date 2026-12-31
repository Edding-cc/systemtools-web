/* edding – Mancala (Kalaha). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js ($, store, rnd, fitWidth) und mehrspieler.js.

   Je 6 Mulden mit 4 Steinen und ein Speicher. Eine Mulde leeren und die Steine gegen den Uhrzeigersinn je einzeln
   verteilen (den gegnerischen Speicher überspringen). Letzter Stein im eigenen Speicher: noch einmal ziehen.
   Letzter Stein in eine eigene leere Mulde: er und die Steine gegenüber kommen in den eigenen Speicher.
   Ist eine Seite leer, endet das Spiel; jeder bekommt die Steine seiner Seite. Wer mehr hat, gewinnt.
   Felder: 0–5 Mulden von Spieler 1, 6 sein Speicher, 7–12 Mulden von Spieler 2, 13 sein Speicher.
   Online wird ein ganzer Zug (auch mit Extrazügen) als Folge von Mulden geschickt. */
(function (w, d) {
  "use strict";
  var mode = "cpu", level = "mid", score = store.get("mc.score", { a: 0, b: 0, d: 0 }), num = !!store.get("mc.num", false);
  var b, turn, over, starter = 1, cpuT = 0, seq = [], lastPit = -1, anim = false;
  var el = $("#mcBoard");

  function fresh() { var a = [], i; for (i = 0; i < 14; i++) { a.push(i === 6 || i === 13 ? 0 : 4); } return a; }
  function pits(p) { return p === 1 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]; }
  function storeOf(p) { return p === 1 ? 6 : 13; }
  function legal(a, p) { var o = [], ps = pits(p), i; for (i = 0; i < 6; i++) { if (a[ps[i]]) { o.push(ps[i]); } } return o; }
  /* Zug ausführen; gibt zurück, wer als Nächstes dran ist (0 = Spielende) */
  function sow(a, p, pit) {
    var n = a[pit], i = pit, opp = storeOf(3 - p), own = storeOf(p), side, k, s1 = 0, s2 = 0;
    a[pit] = 0;
    while (n > 0) { i = (i + 1) % 14; if (i === opp) { continue; } a[i]++; n--; }
    if (i !== own && a[i] === 1 && pits(p).indexOf(i) >= 0 && a[12 - i] > 0) {   // Fang
      a[own] += a[12 - i] + 1; a[12 - i] = 0; a[i] = 0;
    }
    for (k = 0; k < 6; k++) { s1 += a[k]; s2 += a[7 + k]; }
    if (!s1 || !s2) {
      for (k = 0; k < 6; k++) { a[6] += a[k]; a[k] = 0; a[13] += a[7 + k]; a[7 + k] = 0; }
      return 0;
    }
    side = i === own ? p : 3 - p;
    return side;
  }

  /* ---------- Gegner Gerät: Alpha-Beta ---------- */
  function evalB(a, p) { return (a[storeOf(p)] - a[storeOf(3 - p)]) * 4 + (sideSum(a, p) - sideSum(a, 3 - p)); }
  function sideSum(a, p) { var s = 0, ps = pits(p), i; for (i = 0; i < 6; i++) { s += a[ps[i]]; } return s; }
  function search(a, p, me, depth, alpha, beta) {
    var ms = legal(a, p), i, c, nx, v, best;
    if (!depth || !ms.length) { return evalB(a, me); }
    best = p === me ? -1e9 : 1e9;
    for (i = 0; i < ms.length; i++) {
      c = a.slice(); nx = sow(c, p, ms[i]);
      v = nx === 0 ? (c[storeOf(me)] - c[storeOf(3 - me)]) * 1000 : search(c, nx, me, depth - 1, alpha, beta);
      if (p === me) { if (v > best) { best = v; } if (best > alpha) { alpha = best; } }
      else { if (v < best) { best = v; } if (best < beta) { beta = best; } }
      if (alpha >= beta) { break; }
    }
    return best;
  }
  function cpuMove() {
    var ms = legal(b, 2), i, c, nx, v, best = -1e10, pick = ms[0], depth = level === "hard" ? 9 : level === "mid" ? 5 : 2;
    if (level === "easy" && rnd(100) < 40) { return ms[rnd(ms.length)]; }
    for (i = 0; i < ms.length; i++) {
      c = b.slice(); nx = sow(c, 2, ms[i]);
      v = nx === 0 ? (c[13] - c[6]) * 1000 : search(c, nx, 2, depth, -1e9, 1e9);
      v += Math.random();
      if (v > best) { best = v; pick = ms[i]; }
    }
    return pick;
  }

  /* ---------- Ablauf ---------- */
  var myP = function () { return MP.watching() ? 0 : MP.seat() === MP.first() ? 1 : 2; };   // 0 = schaut nur zu
  var seatOf = function (p) { return p === 1 ? MP.first() : 1 - MP.first(); };
  function bottom() { return mode === "online" ? myP() || 1 : 1; }
  function name(p) {
    if (mode === "local") { return "Spieler " + p; }
    if (mode === "online") { return p === myP() ? "Du" : MP.names()[seatOf(p)] || "Gegner"; }
    return p === 1 ? "Du" : "Gerät";
  }
  function isCpu() { return mode === "cpu" && turn === 2 && !over; }
  function locked() { return over || anim || isCpu() || (mode === "online" && turn !== myP()); }
  function newGame() {
    clearTimeout(cpuT);
    b = fresh(); over = false; seq = []; lastPit = -1; anim = false;
    if (mode === "online") { turn = 1; } else { turn = starter; starter = 3 - starter; }
    render();
    if (isCpu()) { cpuGo(); }
  }
  /* eine Mulde spielen; quiet = ohne Anzeige (Nachspielen) */
  function play(pit, quiet) {
    if (over || legal(b, turn).indexOf(pit) < 0) { return -1; }
    var p = turn, seeds = b[pit], nx = sow(b, p, pit), k;
    lastPit = pit;
    if (!quiet) { for (k = 0; k < Math.min(seeds, 12); k++) { SND.play("stein", { delay: k * .075 }); } }
    if (nx === 0) { finish(quiet); } else { turn = nx; }
    if (!quiet) { render(); }
    return nx === p ? 1 : 0;   // 1 = noch einmal dran
  }
  function finish(quiet) {
    over = true;
    var r = b[6] === b[13] ? 3 : b[6] > b[13] ? 1 : 2;
    if (mode !== "online") { if (r === 3) { score.d++; } else if (r === 1) { score.a++; } else { score.b++; } if (!quiet) { store.set("mc.score", score); } }
    if (!quiet) { setTimeout(function () { SND.end(r === 3 || MP.watching() ? null : mode === "local" || r === (mode === "online" ? myP() : 1)); }, 900); }
  }
  function result() { return b[6] === b[13] ? 3 : b[6] > b[13] ? 1 : 2; }
  function cpuGo() {
    render();
    cpuT = setTimeout(function () { if (isCpu()) { play(cpuMove()); if (isCpu()) { cpuGo(); } } }, 650);
  }
  /* Online: eigene Züge sammeln, bis der Gegner dran ist, dann als Folge schicken */
  function userPlay(pit) {
    if (locked()) { return; }
    var p = turn, again = play(pit);
    if (again < 0) { return; }
    if (mode === "online") {
      seq.push(pit);
      if (over || turn !== p) {
        MP.send({ s: seq }); seq = [];
        if (over) { var r = result(); MP.end(r === 3 ? -1 : seatOf(r)); }
      }
    }
    if (isCpu()) { cpuGo(); }
  }
  function remoteSeq(list, quiet) {
    var k;
    if (quiet) { for (k = 0; k < list.length; k++) { play(list[k], true); } return; }
    anim = true; k = 0;
    (function step() {
      if (k >= list.length) { anim = false; render(); if (over) { var r = result(); MP.end(r === 3 ? -1 : seatOf(r)); } return; }
      play(list[k++]); setTimeout(step, 550);
    })();
  }
  function opp() { return MP.watching() ? name(turn) : "Gegner"; }
  function msg() {
    if (over) {
      var r = result();
      if (r === 3) { return "Unentschieden – " + b[6] + " zu " + b[13]; }
      var my = mode === "online" ? myP() : 1, mine = b[storeOf(my)], theirs = b[storeOf(3 - my)];
      if (mode === "local" || MP.watching()) { return name(r) + " gewinnt " + Math.max(b[6], b[13]) + " zu " + Math.min(b[6], b[13]); }
      return (r === my ? "Du gewinnst " : (mode === "online" ? "Gegner gewinnt " : "Das Gerät gewinnt ")) + Math.max(mine, theirs) + " zu " + Math.min(mine, theirs);
    }
    if (isCpu() || anim) { return mode === "online" ? opp() + " zieht …" : "Das Gerät zieht …"; }
    if (mode === "online") { return turn === myP() ? "Du bist dran" : opp() + " ist dran …"; }
    return mode === "cpu" ? "Du bist dran" : "Spieler " + turn + " ist dran";
  }

  /* ---------- Anzeige ---------- */
  function pitHtml(i, cs, mine, can) {
    var n = b[i], dots = "", k;
    if (num) {   // „Zahl anzeigen“: nur die Zahl, groß in der Mitte
      return '<div class="mc-p' + (can ? " can" : "") + (i === lastPit ? " last" : "") + '" data-p="' + i + '" style="width:' + cs + "px;height:" + cs + 'px">' +
        '<b class="mc-n" style="font-size:' + Math.round(cs * 0.46) + "px;line-height:" + cs + 'px">' + n + "</b></div>";
    }
    // nur Punkte: jeder Stein ein Punkt, spiralförmig verteilt; bei vielen Steinen werden sie kleiner
    var sz = n > 10 ? Math.max(6, 12 * Math.sqrt(10 / n)) : 12;
    for (k = 0; k < n; k++) {
      var rr = n === 1 ? 0 : (40 - sz / 2) * Math.sqrt((k + 0.5) / n), an = k * 2.39996;
      dots += '<i style="width:' + sz.toFixed(1) + "%;height:" + sz.toFixed(1) + "%;left:" + (50 + rr * Math.cos(an) - sz / 2).toFixed(1) + "%;top:" + (50 + rr * Math.sin(an) - sz / 2).toFixed(1) + '%"></i>';
    }
    return '<div class="mc-p' + (can ? " can" : "") + (i === lastPit ? " last" : "") + '" data-p="' + i + '" style="width:' + cs + "px;height:" + cs + 'px">' + dots + "</div>";
  }
  function render() {
    var W = fitWidth(520, 0.45, el), cs = Math.floor(W / 8.4), me = bottom(), top = 3 - me, h = "", i, can = locked() ? [] : legal(b, turn);
    var tp = pits(top).slice().reverse(), bp = pits(me);
    h += '<div class="mc-st" style="width:' + cs + "px;height:" + (cs * 2 + 8) + 'px"><b style="font-size:' + Math.round(cs * 0.4) + 'px">' + b[storeOf(top)] + "</b><span>" + esc(name(top)) + "</span></div>";
    h += '<div class="mc-mid" style="width:' + (cs * 6 + 24) + 'px">';
    for (i = 0; i < 6; i++) { h += pitHtml(tp[i], cs, false, can.indexOf(tp[i]) >= 0); }
    h += '<div style="height:8px"></div>';
    for (i = 0; i < 6; i++) { h += pitHtml(bp[i], cs, true, can.indexOf(bp[i]) >= 0); }
    h += "</div>";
    h += '<div class="mc-st" style="width:' + cs + "px;height:" + (cs * 2 + 8) + 'px"><b style="font-size:' + Math.round(cs * 0.4) + 'px">' + b[storeOf(me)] + "</b><span>" + esc(name(me)) + "</span></div>";
    el.innerHTML = h;
    $("#mcMsg").textContent = msg();
    $("#mcA").textContent = score.a; $("#mcB").textContent = score.b; $("#mcD").textContent = score.d;
    $("#mcAl").textContent = name(1); $("#mcBl").textContent = name(2);
    $("#mcNew").disabled = mode === "online";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  el.onclick = function (e) {
    var t = e.target || e.srcElement;
    while (t && t !== el && !(t.getAttribute && t.getAttribute("data-p"))) { t = t.parentNode; }
    if (t && t !== el) { userPlay(+t.getAttribute("data-p")); }
  };
  $("#mcNew").onclick = newGame;
  function numLabel() { $("#mcNum").textContent = num ? "Punkte anzeigen" : "Zahl anzeigen"; }
  $("#mcNum").onclick = function () { num = !num; store.set("mc.num", num); numLabel(); if (b) { render(); } };
  numLabel();
  $("#mcReset").onclick = function () { score = { a: 0, b: 0, d: 0 }; store.set("mc.score", score); render(); };
  w.addEventListener("resize", function () { if (b) { render(); } }, false);
  if (w.UI && w.UI.css) {
    w.UI.css(function (c) {
      return ".mc-p,.mc-st{background:" + c.sf2 + ";color:" + c.tx + "}.mc-p.can{box-shadow:inset 0 0 0 2px " + c.act + ";cursor:pointer}.mc-p.last{background:" + c.acs + "}" +
        ".mc-p i{background:" + c.mu + "}.mc-st span{color:" + c.mu + "}";
    });
  }

  MP.init({
    game: "mancala", title: "Mancala", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k;
      if (c.mode !== mode) { score = c.mode === "online" ? { a: 0, b: 0, d: 0 } : store.get("mc.score", { a: 0, b: 0, d: 0 }); }
      mode = c.mode; level = c.level || level; starter = 1;
      newGame();
      if (mode === "online" && c.moves) {
        for (k = 0; k < c.moves.length; k++) { if (c.moves[k].d && c.moves[k].d.s) { remoteSeq(c.moves[k].d.s, true); } }
        render();
      }
    },
    idle: function () { return !anim; },
    remote: function (dd) { if (mode === "online" && dd && dd.s && turn !== myP()) { remoteSeq(dd.s); } }
  });
})(window, document);
