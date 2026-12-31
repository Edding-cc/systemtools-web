/* edding – Leiterspiel (Leitern und Rutschen). Reines ES5. Identische Kopie in systemtools-web und WP-web.apps.
   Braucht design.js, common.js, mehrspieler.js und wuerfelspiel.js (WS). Feld 1 bis 100: Leitern führen hinauf, Rutschen hinunter.
   Gegen 1–3 Gerät-Spieler, 2–4 Spieler am selben Gerät oder online zu zweit (der Würfelnde schickt seine Würfe).
   Ab drei Spielern spielen die anderen um die nächsten Plätze weiter, bis nur noch einer oder nur noch Computer übrig sind. */
(function (w, d) {
  "use strict";
  var LADDERS = { 3: 22, 8: 30, 20: 41, 28: 76, 37: 58, 50: 69, 63: 81, 71: 92 };
  var SLIDES = { 17: 7, 34: 12, 47: 26, 54: 35, 66: 45, 79: 59, 86: 52, 88: 67, 95: 74, 99: 80 };
  var COLORS = ["#e8455a", "#2f7df6", "#22b573", "#f2b822"], NAMES = ["Rot", "Blau", "Grün", "Gelb"];
  var mode = "cpu", bots = 1, rules = store.get("lt.rules", { six: "on", over: "bounce" });
  var wins = store.get("lt.wins", { w: 0, l: 0 });
  var pos, players, turn, die, phase, over, winner, seq, anim = false, timer = null, lastNote = "", rolling = false, places = [], told = 0, heard = false, run = null;

  /* ---------- Brett ---------- */
  function xy(n) {
    var r = Math.floor((n - 1) / 10), c = (n - 1) % 10;
    if (r % 2) { c = 9 - c; }
    return [c * 10 + 5, (9 - r) * 10 + 5];
  }
  /* geschwungener Verlauf der Rutsche, die auf Feld k beginnt (zum Zeichnen und zum Hinunterrutschen) */
  function slidePts(k) {
    var a = xy(+k), b = xy(SLIDES[k]), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy), nx = -dy / len, ny = dx / len, out = [a], i, t;
    for (i = 1; i <= 12; i++) {
      t = i / 12; out.push([a[0] + dx * t + nx * Math.sin(t * Math.PI * 3) * 2.2, a[1] + dy * t + ny * Math.sin(t * Math.PI * 3) * 2.2]);
    }
    return out;
  }
  function svgBoard() {
    var s = '<svg viewBox="0 0 100 100" class="lt-svg" aria-hidden="true">', k, a, b, dx, dy, len, nx, ny, i, t, px, py, path;
    for (k in SLIDES) {
      if (!SLIDES.hasOwnProperty(k)) { continue; }
      a = slidePts(k); path = "M" + a[0][0] + " " + a[0][1];
      for (i = 1; i < a.length; i++) { path += " L" + a[i][0].toFixed(2) + " " + a[i][1].toFixed(2); }
      a = a[0];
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
  var onl = { seats: 2, bots: [] }, lc = { humans: 2, fill: "none" }, waiting = false;
  var myIdx = function () { return MP.seat(); };
  var seatOf = function (p) { return p; };              // online: Platz = Farbe
  function isBot(p) {
    if (mode === "online") { return !!onl.bots[p]; }
    if (mode === "cpu") { return p > 0; }
    return p >= lc.humans;
  }
  function isHuman(p) { return mode === "online" ? p === myIdx() : !isBot(p); }
  function actorFor(p) { return mode !== "online" || p === myIdx() || (isBot(p) && MP.controller()); }
  function newGame() {
    clearTimeout(timer); clearTimeout(rTimer); if (run) { run.stop(); run = null; }
    queue = []; anim = false; rolling = false; waiting = false; places = []; told = 0; heard = false;
    var n = mode === "online" ? onl.seats : mode === "cpu" ? bots + 1 : (lc.fill === "cpu" ? 4 : lc.humans), k;
    players = []; pos = [];
    for (k = 0; k < n; k++) { players.push(k); pos.push(0); }
    turn = mode === "online" ? MP.first() % n : 0; die = 0; phase = "roll"; over = false; winner = -1; lastNote = "";
    var h = ""; for (k = 0; k < n; k++) { h += '<i style="background:' + COLORS[k] + '"></i>'; }
    $("#ltPcs").innerHTML = h;
    render(); auto();
  }
  function nextTurn() {                            // wer schon im Ziel ist, wird übersprungen
    var t = turn, n = 0;
    do { t = (t + 1) % players.length; n++; } while (places.indexOf(t) >= 0 && n < players.length);
    return t;
  }
  /* Runde zu Ende? Ja, wenn höchstens einer noch spielt oder nur noch Computer übrig sind (die kommen nach Fortschritt auf die Plätze) */
  function roundOver() {
    var rest = [], man = false, k;
    if (!places.length) { return false; }
    for (k = 0; k < players.length; k++) { if (places.indexOf(k) < 0) { rest.push(k); if (!isBot(k)) { man = true; } } }
    if (rest.length > 1 && man) { return false; }
    rest.sort(function (a, b) { return pos[b] - pos[a] || a - b; });
    places = places.concat(rest); over = true; winner = places[0]; phase = "end";
    return true;
  }
  /* neue Plätze: Statistik (nur der 1. Platz ist ein Sieg) und Schlusston */
  function announce() {
    var p, me;
    while (told < places.length) {
      p = places[told++]; me = mode === "local" ? !isBot(p) : p === (mode === "online" ? myIdx() : 0);
      if (told === 1 && mode === "cpu") { if (me) { wins.w++; } else { wins.l++; } store.set("lt.wins", wins); }
      if (me && told < players.length) { heard = true; if (told === 1) { SND.end(true); } else { SND.play("bonus"); } }
    }
    if (over && !heard) { heard = true; SND.end(MP.watching() ? null : false); }
  }
  function curRules() { return mode === "online" ? { six: "on", over: "bounce" } : rules; }
  /* Zug mit Wurf dv; quiet = Nachspielen ohne Animation */
  function roll(dv, quiet) {
    if (over || phase !== "roll" || anim) { return; }
    die = dv || (1 + rnd(6));
    var from = pos[turn], to = from + die, R = curRules(), steps = [], k, me = turn;
    if (to > 100) { to = R.over === "bounce" ? 200 - to : from; }
    if (to !== from) {
      if (from + die <= 100 || R.over !== "bounce") { for (k = from + 1; k <= to; k++) { steps.push(k); } }
      else { for (k = from + 1; k <= 100; k++) { steps.push(k); } for (k = 99; k >= to; k--) { steps.push(k); } }
    }
    var jump = LADDERS[to] || SLIDES[to] || 0;
    lastNote = to === from && from + die > 100 ? "Zu weit – " + who(turn) + " bleibt stehen" : LADDERS[to] ? who(turn) + " klettert auf " + jump + "!" : SLIDES[to] ? who(turn) + " rutscht auf " + jump + " hinunter" : "";
    if (quiet) { pos[turn] = jump || to; after(true); return; }
    anim = true; phase = "anim";
    // erst rollt der Würfel kurz, dann läuft die Figur
    var fin = die, note = lastNote, spins = 0;
    lastNote = ""; SND.play("wuerfel");
    (function spin() {
      if (spins < 8) { die = 1 + rnd(6); rolling = true; render(); spins++; timer = setTimeout(spin, 70); return; }
      die = fin; rolling = false; render();
      timer = setTimeout(walk, 260);
    })();
    // von Feld zu Feld mit Minipause, dann die Leiter hinauf oder die Rutsche entlang
    function walk() {
      var pts = [from ? xy(from) : [-4, 95]], legs, j = 0, e = $("#ltPcs").childNodes[me];
      function set(x, y) { e.style.left = x + "%"; e.style.top = y + "%"; }
      function end() { e.className = ""; run = null; lastNote = note; render(); timer = setTimeout(function () { anim = false; after(false); }, 250); }
      if (!steps.length) { end(); return; }
      for (j = 0; j < steps.length; j++) { pts.push(xy(steps[j])); }
      legs = WS.fields(pts);
      if (jump) {
        j = LADDERS[to] ? [xy(to), xy(jump)] : slidePts(to);
        legs.push({ p: j, ms: 400 + 9 * Math.sqrt(Math.pow(j[0][0] - xy(jump)[0], 2) + Math.pow(j[0][1] - xy(jump)[1], 2)) });
      }
      e.className = "mv" + (e.className ? " " + e.className : ""); e.style.display = "";
      run = WS.glide(legs, set, end, function (n) {
        if (n < steps.length) { pos[me] = steps[n]; SND.play("klick"); }
        if (jump && n === steps.length - 1) { lastNote = note; $("#ltNote").textContent = note; SND.play(jump > to ? "bonus" : "zisch"); }
        if (n === steps.length) { pos[me] = jump; }
        drawPlayers(); renderPieces();
      });
    }
  }
  function after(quiet) {
    if (pos[turn] === 100) {
      places.push(turn);
      if (roundOver()) { if (!quiet) { finish(); } return; }
      phase = mode === "online" ? "pass" : "roll"; if (mode !== "online") { turn = nextTurn(); }
    }
    else if (die === 6 && curRules().six === "on") { phase = "roll"; if (!quiet) { lastNote = (lastNote ? lastNote + " · " : "") + "6 – nochmal würfeln"; } }
    else if (mode === "online") { phase = "pass"; }          // Weitergeben schickt der Würfelnde an den Server
    else { phase = "roll"; turn = nextTurn(); }
    if (!quiet) { if (roundOver()) { finish(); return; } announce(); render(); auto(); pump(); }
  }
  function finish() { if (mode === "online") { MP.end(winner, MP.rang(places)); } announce(); render(); }
  /* Gerät, Weitergeben und Computer-Plätze laufen automatisch */
  function auto() {
    clearTimeout(timer);
    if (over || anim || queue.length) { return; }
    if (mode === "online") {
      if (waiting || !actorFor(turn)) { return; }
      var as = isBot(turn) ? turn : null;
      if (phase === "pass") { waiting = true; MP.send({ e: 1, nx: nextTurn() }, as); return; }
      if (as !== null && phase === "roll") { timer = setTimeout(function () { if (!waiting && phase === "roll" && actorFor(turn)) { waiting = true; MP.roll(as); } }, 700); }
      return;
    }
    if (isHuman(turn)) { return; }
    timer = setTimeout(function () { roll(); }, 700);
  }
  /* Züge vom Server der Reihe nach abspielen (während einer Animation warten sie) */
  var queue = [], rTimer = null;
  function serverMove(dd, quiet) {
    if (!dd) { return; }
    if (quiet) { apply(dd, true); return; }
    queue.push(dd); pump();
  }
  function apply(dd, quiet) {
    waiting = false;
    if (dd.r) { roll(dd.r[0], quiet); }
    else if (dd.e) { if (phase === "pass") { phase = "roll"; turn = nextTurn(); } if (!quiet) { render(); auto(); } }
  }
  function pump() {
    clearTimeout(rTimer);
    if (!queue.length) { return; }
    if (anim) { rTimer = setTimeout(pump, 150); return; }
    while (queue.length > 1 && (queue.length > 4 || d.hidden)) { apply(queue.shift(), true); }   // Rückstand (Seite lag im Hintergrund): aufholen
    apply(queue.shift(), false);
    if (queue.length) { rTimer = setTimeout(pump, 50); }
  }
  /* ---------- Anzeige ---------- */
  function who(p) {
    if (mode === "online") { return p === myIdx() ? "Du" : isBot(p) ? "Computer" : MP.names()[p] || "Gegner"; }
    if (mode === "cpu") { return p === 0 ? "Du" : (bots === 1 ? "Gerät" : "Gerät " + p); }
    return NAMES[p] + (isBot(p) ? " (Gerät)" : "");
  }
  function renderPieces() {
    var es = $("#ltPcs").childNodes, k, c, here, j, off, mv;
    for (k = 0; k < players.length; k++) {
      mv = /\bmv\b/.test(es[k].className);           // gleitet gerade: die Lage setzt WS.glide
      es[k].className = (mv ? "mv" : "") + (k === turn && !over ? " on" : "");
      if (mv) { continue; }
      es[k].style.display = pos[k] ? "" : "none";
      if (!pos[k]) { continue; }
      c = xy(pos[k]); here = []; for (j = 0; j < players.length; j++) { if (pos[j] === pos[k] && !/\bmv\b/.test(es[j].className)) { here.push(j); } }
      off = here.length > 1 ? [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]][here.indexOf(k)] : [0, 0];
      es[k].style.left = c[0] + off[0] + "%"; es[k].style.top = c[1] + off[1] + "%";
    }
  }
  function drawPlayers() {
    var h = "", k, pl;
    for (k = 0; k < players.length; k++) {
      pl = players.length > 2 ? places.indexOf(k) : -1;
      h += '<span class="lt-who' + (k === turn && !over ? " on" : "") + '"><i style="background:' + COLORS[k] + '"></i>' + esc(who(k)) + " · " + (pl >= 0 ? pl + 1 + ". Platz" : pos[k] || "Start") + "</span>";
    }
    $("#ltPlayers").innerHTML = h;
  }
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function render() {
    var k, can = canRoll(), me = who(turn) === "Du";
    renderPieces(); drawPlayers();
    var dh = "";
    if (die) { dh = '<span class="lt-die' + (rolling ? " roll" : "") + '"' + (rolling ? ' style="transform:rotate(' + (rnd(60) - 30) + 'deg)"' : "") + ">"; for (k = 0; k < 9; k++) { dh += "<i" + (PIPS[die].indexOf(k) >= 0 ? ' class="p"' : "") + "></i>"; } dh += "</span>"; }
    $("#ltDie").innerHTML = dh;
    $("#ltMsg").textContent = over ? (mode === "local" ? NAMES[winner] + " gewinnt!" : winner === (mode === "online" ? myIdx() : 0) ? "Du gewinnst!" : who(winner) + " gewinnt.") :
      rolling ? who(turn) + (me ? " würfelst …" : " würfelt …") : anim || phase === "pass" ? who(turn) + (me ? " hast " : " hat ") + die + " gewürfelt" :
      (isHuman(turn) ? (mode === "local" ? NAMES[turn] + " ist dran" : "Du bist dran") : who(turn) + " ist dran …");
    $("#ltNote").textContent = lastNote;
    $("#ltRoll").disabled = !can;
    $("#ltNew").style.display = mode === "online" ? "none" : ""; $("#ltNew").parentNode.className = mode === "online" ? "ctl c1" : "ctl c2";
    $("#ltOpt").style.display = mode === "online" ? "none" : "";
    $("#ltWins").textContent = mode === "cpu" ? "Gegen das Gerät: " + wins.w + " Siege, " + wins.l + " Niederlagen" : "";
  }
  function syncOpts() {
    var h = "", i;
    $("#ltSix").value = rules.six; $("#ltOver").value = rules.over;
  }

  function canRoll() { return !!pos && !over && phase === "roll" && !anim && !waiting && !queue.length && isHuman(turn); }
  $("#ltRoll").onclick = function () {
    if (!canRoll()) { return; }
    if (mode === "online") { if (turn === myIdx()) { waiting = true; render(); MP.roll(); } return; }
    roll();
  };
  $("#ltNew").onclick = newGame;
  $("#ltSix").onchange = function () { rules.six = $("#ltSix").value; store.set("lt.rules", rules); };
  $("#ltOver").onchange = function () { rules.over = $("#ltOver").value; store.set("lt.rules", rules); };
  d.addEventListener("keydown", function (e) { var tg = e.target || e.srcElement; if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) { return; } if (e.keyCode === 32) { $("#ltRoll").onclick(); if (e.preventDefault) { e.preventDefault(); } } }, false);
  if (w.UI && w.UI.css) {
    w.UI.css(function (c) { return ".lt-who.on{border-color:" + c.act + "}.lt-die{background:#fff}"; });
  }

  WS.shake({ can: canRoll, roll: function () { $("#ltRoll").onclick(); }, after: [$("#ltRoll").parentNode] });
  drawBoard(); syncOpts();
  MP.init({
    game: "leiter", title: "Leiterspiel", el: $("#mp"), group: 4,
    levels: [["1", "1 Gerät"], ["2", "2 Geräte"], ["3", "3 Geräte"]], level: "1",
    start: function (c) {
      var k;
      mode = c.mode; if (mode === "cpu") { bots = +(c.level || 1) || 1; }
      if (mode === "local") { lc = { humans: c.humans || 2, fill: c.fill || "none" }; }
      if (mode === "online") { onl = { seats: c.seats || 2, bots: c.bots || [] }; }
      newGame();
      if (mode === "online" && c.moves) { for (k = 0; k < c.moves.length; k++) { serverMove(c.moves[k].d, true); } told = places.length; heard = over || places.indexOf(myIdx()) >= 0; lastNote = ""; if (over) { MP.end(winner, MP.rang(places)); } render(); auto(); }
    },
    move: function (dd) { if (mode === "online") { serverMove(dd); } },
    state: function (r) {
      if (mode !== "online" || !r.bots) { return; }
      var ch = false, k;
      for (k = 0; k < r.bots.length; k++) { if (!!r.bots[k] !== !!onl.bots[k]) { ch = true; } }
      onl.bots = r.bots;
      if (ch && !anim && !over && roundOver()) { finish(); return; }       // der letzte Mitspieler hat die Runde verlassen
      if (ch && !waiting && !anim) { render(); auto(); }
    }
  });
})(window, document);
