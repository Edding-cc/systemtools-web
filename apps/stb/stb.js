/* edding – Shut the Box. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js, mehrspieler.js und wuerfelspiel.js (WS).
   Klappen 1–9 (oder 1–12). Würfeln, dann Klappen mit genau dieser Summe umlegen. Geht nichts mehr, zählen die
   offenen Klappen als Punkte – wenig ist gut, alle zu („Box geschlossen“) ist das Beste.
   Allein oder mit 1–3 Gerät-Spielern, 2–4 Spieler an einem Gerät (Rest leer oder Gerät), online 2–4 Spieler (der Server würfelt). Gerät: Leicht zufällig, Mittel mit Faustregel,
   Schwer rechnet für jede Lage den besten Zug aus (Erwartungswert über alle Würfe). */
(function (w, d) {
  "use strict";
  var cfg = store.get("stb.cfg", { humans: 1, bots: 1, level: "mid", tiles: 9, one: "on", rounds: 1 });
  var stats = store.get("stb.stats", { best: null, shut: 0, games: 0 });
  var players, cur, round, open, dice, sel, phase, memo = {}, botTimer = null;
  var R = cfg, mode = "cpu", ONLINE_RULES = { tiles: 9, one: "on", rounds: 1 }, waiting = false, turnsDone = 0, note = "", thrown = "";

  if (w.UI && w.UI.css) { w.UI.css(function (c) { return "html.d-metro .mp-on,html.d-metro .mp-on:active{background:" + c.ac + ";border-color:" + c.ac + ";color:" + c.onac + "}"; }); }

  /* ---------- Hilfen ---------- */
  function sumMask(m) { var s = 0, i; for (i = 0; i < R.tiles; i++) { if (m & (1 << i)) { s += i + 1; } } return s; }
  function oneDie(m) { return R.one === "on" && sumMask(m) <= 6; }
  /* alle Teilmengen der offenen Klappen mit Summe t */
  function combos(m, t) {
    var out = [], sub = m;
    while (sub) { if (sumMask(sub) === t) { out.push(sub); } sub = (sub - 1) & m; }
    return out;
  }
  /* Wahrscheinlichkeiten der Würfe */
  var P1 = [], P2 = [], i;
  for (i = 1; i <= 6; i++) { P1.push([i, 1 / 6]); }
  for (i = 2; i <= 12; i++) { P2.push([i, (6 - Math.abs(7 - i)) / 36]); }
  /* erwartete Endpunktzahl bei bester Spielweise */
  function value(m) {
    if (memo[m] !== undefined) { return memo[m]; }
    if (!m) { return (memo[m] = 0); }
    var dist = oneDie(m) ? P1 : P2, ev = 0, k, cs, best, c, v;
    for (k = 0; k < dist.length; k++) {
      cs = combos(m, dist[k][0]); best = sumMask(m);
      for (c = 0; c < cs.length; c++) { v = value(m & ~cs[c]); if (v < best) { best = v; } }
      ev += dist[k][1] * best;
    }
    return (memo[m] = ev);
  }
  function bits(m) { var n = 0; while (m) { n += m & 1; m >>>= 1; } return n; }
  function botChoice(m, t) {
    var cs = combos(m, t), best = null, bv = Infinity, c, v, hi, i;
    if (!cs.length) { return 0; }
    if (players[cur].level === "easy") { return cs[rnd(cs.length)]; }
    for (c = 0; c < cs.length; c++) {
      if (players[cur].level === "hard") { v = value(m & ~cs[c]); }
      else { hi = 0; for (i = R.tiles - 1; i >= 0; i--) { if (cs[c] & (1 << i)) { hi = i; break; } } v = bits(cs[c]) * 100 - hi; }
      if (v < bv) { bv = v; best = cs[c]; }
    }
    return best;
  }

  /* ---------- Einstellungen ---------- */
  function chipRow(label, key, list) {
    var h = '<div class="stb-row"><span>' + label + "</span>", k;
    for (k = 0; k < list.length; k++) {
      h += '<button type="button" class="btn stb-ch' + (String(cfg[key]) === String(list[k][0]) ? " mp-on" : " tonal") + '" data-k="' + key + '" data-v="' + list[k][0] + '">' + list[k][1] + "</button>";
    }
    return h + "</div>";
  }
  function drawSetup() {
    if (mode === "online") { $("#stbSetup").style.display = "none"; return; }
    var h = mode === "cpu" ? chipRow("Gerät spielt mit", "bots", [[0, "Nein (allein)"], [1, "1×"], [2, "2×"], [3, "3×"]]) : "";
    h += chipRow("Klappen", "tiles", [[9, "1–9"], [10, "1–10"], [12, "1–12"]]) +
      chipRow("Ein Würfel, wenn nur noch ≤ 6 offen", "one", [["on", "Ja"], ["off", "Nein"]]) +
      chipRow("Runden", "rounds", [[1, "1"], [3, "3"], [5, "5"]]) +
      '<div class="ctl c1"><button type="button" class="ac" id="stbGo">Los geht’s</button></div>';
    h += '<p class="muted center" style="font-size:14px;text-align:center">Allein gespielt: ' + stats.games + " Partien · beste Punktzahl " + (stats.best == null ? "–" : stats.best) + " · " + stats.shut + "× Box geschlossen</p>";
    $("#stbSetup").innerHTML = h;
    $("#stbSetup").style.display = ""; $("#stbGame").style.display = "none";
    var bs = $("#stbSetup").getElementsByTagName("button"), k;
    for (k = 0; k < bs.length; k++) {
      if (bs[k].getAttribute("data-k")) {
        bs[k].onclick = function () { var key = this.getAttribute("data-k"), v = this.getAttribute("data-v"); cfg[key] = /^\d+$/.test(v) ? +v : v; store.set("stb.cfg", cfg); drawSetup(); };
      }
    }
    $("#stbGo").onclick = startGame;
  }

  /* ---------- Spiel ---------- */
  function startGame() {
    var k, hum = mode === "cpu" ? 1 : local.humans, nb = mode === "cpu" ? cfg.bots : local.fill === "cpu" ? 4 - local.humans : 0;
    R = cfg; players = []; waiting = false; note = "";
    for (k = 0; k < hum; k++) { players.push({ name: hum === 1 ? "Du" : "Spieler " + (k + 1), bot: false, total: 0, last: null }); }
    for (k = 0; k < nb; k++) { players.push({ name: nb === 1 ? "Gerät" : "Gerät " + (k + 1), bot: true, level: cfg.level, total: 0, last: null }); }
    memo = {}; round = 1; cur = 0;
    $("#stbSetup").style.display = "none"; $("#stbGame").style.display = "";
    beginTurn();
  }
  /* ---------- Online: der Server würfelt, Computer-Plätze steuert der erste anwesende Mensch ---------- */
  var local = { humans: 2, fill: "none" };
  function startOnline(c) {
    var k, n = c.seats || 2, nm = MP.names();
    R = ONLINE_RULES; mode = "online"; players = []; waiting = false; note = ""; memo = {};
    for (k = 0; k < n; k++) { players.push({ name: k === MP.seat() ? "Du" : c.bots && c.bots[k] ? "Computer" : nm[k] || "Spieler " + (k + 1), bot: !!(c.bots && c.bots[k]), level: "hard", total: 0, last: null }); }
    round = 1; cur = MP.first() % n; turnsDone = 0; thrown = "";
    $("#stbSetup").style.display = "none"; $("#stbGame").style.display = "";
    open = (1 << R.tiles) - 1; dice = null; sel = 0; phase = "roll";
    for (k = 0; c.moves && k < c.moves.length; k++) { onlMove(c.moves[k].d, true); }
    render(msgTurn()); act();
  }
  function actorHere() { return mode === "online" && players && phase !== "end" && (cur === MP.seat() && !players[cur].bot || players[cur].bot && MP.controller()); }
  /* wer zuschaut, sieht den letzten Wurf, bis der Nächste dran ist */
  function threw() { return players[cur].name + (players[cur].name === "Du" ? " hast " : " hat ") + thrown + " gewürfelt"; }
  function msgTurn() { return thrown && (players[cur].bot || cur !== MP.seat()) ? threw() : (note ? note + " · " : "") + (players[cur].bot ? players[cur].name + " ist dran" : cur === MP.seat() ? "Du bist dran – würfeln!" : players[cur].name + " ist dran"); }
  function onlMove(dd, quiet) {
    waiting = false;
    if (!dd || phase === "end") { return; }
    if (dd.r) { dice = dd.r; thrown = dice.join(" und "); sel = 0; if (!quiet) { spin(); } phase = combos(open, total()).length ? "pick" : "stuck"; }
    else if (dd.f) { if (!quiet) { klapp(dd.f); } open &= ~dd.f; sel = 0; dice = null; phase = open ? "roll" : "stuck"; }
    else if (dd.x) {
      var p = players[cur], pts = sumMask(open);
      p.last = pts; p.total += pts; note = p.name + ": " + (pts ? pts + " Punkte" : "Box geschlossen!");
      turnsDone++; thrown = "";
      if (turnsDone >= players.length) { finish(quiet); if (!quiet) { var best = Infinity, k, ws = []; for (k = 0; k < players.length; k++) { if (players[k].total < best) { best = players[k].total; } } for (k = 0; k < players.length; k++) { if (players[k].total === best) { ws.push(k); } } MP.end(ws.length === 1 ? ws[0] : -1, players.map(function (p) { return 1 + players.filter(function (x) { return x.total < p.total; }).length; })); } return; }
      cur = (cur + 1) % players.length; open = (1 << R.tiles) - 1; dice = null; sel = 0; phase = "roll";
    }
    if (!quiet) { render(phase === "pick" && !players[cur].bot && cur === MP.seat() ? "Klappen mit der Summe " + total() + " wählen" : phase === "stuck" ? (open ? threw() + " – passt nicht mehr" : "Box geschlossen!") : msgTurn()); act(); }
  }
  var actKey = "";
  function act() {
    if (!actorHere() || waiting) { return; }
    var key = cur + "/" + phase + "/" + open + "/" + (dice ? dice.join(",") : "");
    if (key === actKey) { return; }               // für diese Lage läuft schon ein Zeitgeber
    actKey = key; clearTimeout(botTimer);
    var as = players[cur].bot ? cur : null;
    if (phase === "stuck") { botTimer = setTimeout(function () { actKey = ""; if (phase === "stuck" && !waiting && actorHere()) { waiting = true; MP.send({ x: 1, nx: (cur + 1) % players.length }, as); } }, 1300); return; }
    if (as === null) { actKey = ""; return; }
    botTimer = setTimeout(function () {
      actKey = "";
      if (waiting || !actorHere()) { return; }
      if (phase === "roll") { waiting = true; MP.roll(as, oneDie(open) ? 1 : 2); }
      else if (phase === "pick") { var m = botChoice(open, total()); waiting = true; MP.send({ f: m, nx: cur }, as); }
    }, 800);
  }

  function beginTurn() {
    thrown = "";
    open = (1 << R.tiles) - 1; dice = null; sel = 0; phase = "roll";
    render(players[cur].name + (players[cur].bot ? " ist dran" : players.length > 1 ? " ist dran – würfeln!" : ": würfeln!"));
    if (players[cur].bot) { botStep(); }
  }
  function roll() {
    if (phase !== "roll") { return; }
    if (mode === "online") { if (cur === MP.seat() && !waiting) { waiting = true; render(msgTurn()); MP.roll(null, oneDie(open) ? 1 : 2); } return; }
    var n = oneDie(open) ? 1 : 2;
    dice = []; for (var k = 0; k < n; k++) { dice.push(1 + rnd(6)); }
    sel = 0; thrown = dice.join(" und "); spin();
    if (!combos(open, total()).length) { endTurn(); return; }
    phase = "pick";
    render(players[cur].bot ? threw() : "Klappen mit der Summe " + total() + " wählen");
  }
  function total() { return dice ? dice[0] + (dice[1] || 0) : 0; }
  function flip() {
    if (phase !== "pick" || sumMask(sel) !== total()) { return; }
    if (mode === "online") { if (cur === MP.seat() && !waiting) { waiting = true; render("…"); MP.send({ f: sel, nx: cur }); } return; }
    klapp(sel); open &= ~sel; sel = 0; dice = null;
    if (!open) { endTurn(); return; }
    phase = "roll";
    render(players[cur].bot ? threw() : "Würfeln!");
  }
  function klapp(m) { for (var k = 0, n = bits(m); k < n; k++) { SND.play("zug", { delay: k * .09 }); } }   // jede Klappe ein Klack
  function endTurn() {
    var p = players[cur], pts = sumMask(open);
    if (!open) { SND.play("bonus", { delay: .25 }); }
    p.last = pts; p.total += pts; phase = "done";
    render(!open ? p.name + ": Box geschlossen! 0 Punkte" : (dice ? threw() + " – passt nicht mehr. " : "") + p.name + ": " + pts + " Punkte");
  }
  function next() {
    if (phase !== "done") { return; }
    cur++;
    if (cur >= players.length) {
      cur = 0;
      if (round >= R.rounds) { finish(); return; }
      round++;
    }
    beginTurn();
  }
  function finish(quiet) {
    var best = Infinity, k, win = [], wi = [];
    for (k = 0; k < players.length; k++) { if (players[k].total < best) { best = players[k].total; } }
    for (k = 0; k < players.length; k++) { if (players[k].total === best) { win.push(players[k].name); wi.push(k); } }
    if (!quiet) {   // allein: nur „perfekt“ (0 Punkte) ist ein Sieg; sonst gewinnt ein Mensch an diesem Gerät bzw. man selbst (online)
      if (players.length === 1) { SND.end(best === 0 ? true : null); }
      else if (wi.length > 1 || MP.watching()) { SND.end(null); }
      else { SND.end(!players[wi[0]].bot && (mode !== "online" || wi[0] === MP.seat())); }
    }
    if (players.length === 1 && mode !== "online") {
      stats.games++; if (stats.best == null || best < stats.best) { stats.best = best; } if (best === 0) { stats.shut++; }
      store.set("stb.stats", stats);
    }
    phase = "end";
    render(players.length === 1 ? "Ergebnis: " + best + " Punkte" + (best === 0 ? " – perfekt!" : "") : (win.length > 1 ? "Unentschieden: " + win.join(" & ") : win[0] + " gewinnt") + " mit " + best + " Punkten");
  }
  function botStep() {
    clearTimeout(botTimer);
    botTimer = setTimeout(function () {
      if (!players || !players[cur] || !players[cur].bot) { return; }
      if (phase === "roll") { roll(); botStep(); }
      else if (phase === "pick") { sel = botChoice(open, total()); render(threw() + " – klappt " + list(sel)); botTimer = setTimeout(function () { flip(); botStep(); }, 700); }
      else if (phase === "done") { botTimer = setTimeout(next, 900); }
    }, 750);
  }
  function list(m) { var a = [], k; for (k = 0; k < R.tiles; k++) { if (m & (1 << k)) { a.push(k + 1); } } return a.join(" + "); }

  /* ---------- Anzeige ---------- */
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function spinDie() { return die(1 + rnd(6)).replace('class="stb-die"', 'class="stb-die" style="transform:rotate(' + (rnd(60) - 30) + 'deg)"'); }
  function die(v) { var h = '<span class="stb-die">', k; for (k = 0; k < 9; k++) { h += "<i" + (PIPS[v].indexOf(k) >= 0 ? ' class="p"' : "") + "></i>"; } return h + "</span>"; }
  /* Würfel kurz rollen lassen, bevor die Augen stehen bleiben */
  var spinUntil = 0, lastText = "";
  function spin() {
    var first = +new Date() >= spinUntil;
    spinUntil = +new Date() + 560;
    if (first) { SND.play("wuerfel", { n: dice && dice.length > 1 ? 2 : 1 }); }
    if (first) { (function t() { if (!players) { return; } render(lastText); if (+new Date() < spinUntil) { setTimeout(t, 70); } else { render(lastText); } })(); }
  }
  function render(text) {
    lastText = text;
    var h = "", k, human = players && !players[cur].bot && (mode !== "online" || (cur === MP.seat() && !waiting));
    for (k = 0; k < R.tiles; k++) {
      h += '<button type="button" data-t="' + k + '" class="' + (open & (1 << k) ? (sel & (1 << k) ? "sel" : "up") : "down") + '"' +
        (open & (1 << k) && phase === "pick" && human ? "" : " disabled") + ">" + (open & (1 << k) ? k + 1 : "") + "</button>";
    }
    $("#stbTiles").innerHTML = h;
    $("#stbTiles").className = R.tiles > 9 ? "many" : "";
    var sp = dice && +new Date() < spinUntil;
    if (sp) { human = false; }
    $("#stbDice").innerHTML = sp ? spinDie() + (dice[1] ? spinDie() : "") : dice ? die(dice[0]) + (dice[1] ? die(dice[1]) : "") + '<b class="stb-sum">= ' + total() + "</b>" + (phase === "pick" && human ? ' <span class="stb-chosen">gewählt: ' + sumMask(sel) + "</span>" : "") : "";
    $("#stbMsg").textContent = sp ? players[cur].name + (players[cur].name === "Du" ? " würfelst …" : " würfelt …") : text || "";
    $("#stbWho").textContent = players.length > 1 || R.rounds > 1 ? players[cur].name + (R.rounds > 1 ? " · Runde " + round + " von " + R.rounds : "") : "";
    $("#stbRoll").style.display = phase === "roll" && human ? "" : "none";
    $("#stbFlip").style.display = phase === "pick" && human ? "" : "none";
    $("#stbFlip").disabled = sumMask(sel) !== total();
    $("#stbNext").style.display = phase === "done" && human && mode !== "online" ? "" : "none";
    $("#stbNext").textContent = cur === players.length - 1 && round >= R.rounds ? "Ergebnis" : "Weiter";
    $("#stbAgain").style.display = phase === "end" && mode !== "online" ? "" : "none";
    $("#stbSet").style.display = mode === "online" ? "none" : "";
    var t = '<table class="stb-tab"><tr><th>Spieler</th>' + (R.rounds > 1 ? "<th class=\"r\">Runde</th>" : "") + "<th class=\"r\">Punkte</th></tr>";
    for (k = 0; k < players.length; k++) {
      t += "<tr" + (k === cur && phase !== "end" ? ' class="on"' : "") + "><td>" + esc(players[k].name) + "</td>" + (R.rounds > 1 ? '<td class="r">' + (players[k].last == null ? "–" : players[k].last) + "</td>" : "") + '<td class="r">' + (players[k].last == null && round === 1 ? "–" : players[k].total) + "</td></tr>";
    }
    $("#stbScores").innerHTML = players.length > 1 || R.rounds > 1 ? t + "</table>" : "";
  }

  $("#stbTiles").onclick = function (e) {
    var t = e.target || e.srcElement;
    if (!t || t.tagName !== "BUTTON" || t.disabled || phase !== "pick") { return; }
    sel ^= 1 << +t.getAttribute("data-t");
    render("Klappen mit der Summe " + total() + " wählen");
  };
  $("#stbRoll").onclick = roll;
  WS.shake({ can: function () { return !!players && phase === "roll" && !waiting && !players[cur].bot && (mode !== "online" || cur === MP.seat()) && +new Date() >= spinUntil; }, roll: roll, after: [$("#stbRoll").parentNode] });
  $("#stbFlip").onclick = flip;
  $("#stbNext").onclick = next;
  $("#stbAgain").onclick = function () { clearTimeout(botTimer); startGame(); };
  $("#stbSet").onclick = function () { clearTimeout(botTimer); players = null; drawSetup(); };
  MP.init({
    game: "stb", title: "Shut the Box", el: $("#mp"), group: 4,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      clearTimeout(botTimer);
      if (c.mode === "online") { startOnline(c); return; }
      mode = c.mode; R = cfg; players = null;
      if (c.mode === "cpu") { cfg.level = c.level || cfg.level; store.set("stb.cfg", cfg); }
      if (c.mode === "local") { local = { humans: c.humans || 2, fill: c.fill || "none" }; }
      drawSetup();
    },
    idle: function () { return +new Date() >= spinUntil; },
    move: function (dd) { if (mode === "online") { onlMove(dd); } },
    state: function (r) {
      if (mode !== "online" || !players || !r.bots) { return; }
      var ch = false;
      for (var k = 0; k < players.length; k++) { if (r.bots[k] && !players[k].bot) { players[k].bot = true; players[k].name = "Computer"; players[k].level = "hard"; ch = true; } }
      if (ch) { actKey = ""; } act();
    }
  });
})(window, document);
