/* edding – Shut the Box. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js.
   Klappen 1–9 (oder 1–12). Würfeln, dann Klappen mit genau dieser Summe umlegen. Geht nichts mehr, zählen die
   offenen Klappen als Punkte – wenig ist gut, alle zu („Box geschlossen“) ist das Beste.
   1–4 Spieler an einem Gerät, dazu bis zu 3 Gerät-Spieler. Gerät: Leicht zufällig, Mittel mit Faustregel,
   Schwer rechnet für jede Lage den besten Zug aus (Erwartungswert über alle Würfe). */
(function (w, d) {
  "use strict";
  var cfg = store.get("stb.cfg", { humans: 1, bots: 1, level: "mid", tiles: 9, one: "on", rounds: 1 });
  var stats = store.get("stb.stats", { best: null, shut: 0, games: 0 });
  var players, cur, round, open, dice, sel, phase, memo = {}, botTimer = null;

  if (w.UI && w.UI.css) { w.UI.css(function (c) { return "html.d-metro .mp-on,html.d-metro .mp-on:active{background:" + c.ac + ";border-color:" + c.ac + ";color:" + c.onac + "}"; }); }

  /* ---------- Hilfen ---------- */
  function sumMask(m) { var s = 0, i; for (i = 0; i < cfg.tiles; i++) { if (m & (1 << i)) { s += i + 1; } } return s; }
  function oneDie(m) { return cfg.one === "on" && sumMask(m) <= 6; }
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
      else { hi = 0; for (i = cfg.tiles - 1; i >= 0; i--) { if (cs[c] & (1 << i)) { hi = i; break; } } v = bits(cs[c]) * 100 - hi; }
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
    var h = chipRow("Spieler am Gerät", "humans", [[1, "1"], [2, "2"], [3, "3"], [4, "4"]]) +
      chipRow("Gerät spielt mit", "bots", [[0, "Nein"], [1, "1×"], [2, "2×"], [3, "3×"]]);
    if (cfg.bots > 0) { h += chipRow("Stärke Gerät", "level", [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]]); }
    h += chipRow("Klappen", "tiles", [[9, "1–9"], [10, "1–10"], [12, "1–12"]]) +
      chipRow("Ein Würfel, wenn nur noch ≤ 6 offen", "one", [["on", "Ja"], ["off", "Nein"]]) +
      chipRow("Runden", "rounds", [[1, "1"], [3, "3"], [5, "5"]]) +
      '<div class="ctl c1"><button type="button" class="ac" id="stbGo">Los geht’s</button></div>';
    if (cfg.humans + cfg.bots > 4) { h += '<p class="stb-warn">Höchstens 4 Spieler insgesamt.</p>'; }
    h += '<p class="muted center" style="font-size:14px;text-align:center">Allein gespielt: ' + stats.games + " Partien · beste Punktzahl " + (stats.best == null ? "–" : stats.best) + " · " + stats.shut + "× Box geschlossen</p>";
    $("#stbSetup").innerHTML = h;
    $("#stbSetup").style.display = ""; $("#stbGame").style.display = "none";
    var bs = $("#stbSetup").getElementsByTagName("button"), k;
    for (k = 0; k < bs.length; k++) {
      if (bs[k].getAttribute("data-k")) {
        bs[k].onclick = function () { var key = this.getAttribute("data-k"), v = this.getAttribute("data-v"); cfg[key] = /^\d+$/.test(v) ? +v : v; store.set("stb.cfg", cfg); drawSetup(); };
      }
    }
    $("#stbGo").disabled = cfg.humans + cfg.bots > 4;
    $("#stbGo").onclick = startGame;
  }

  /* ---------- Spiel ---------- */
  function startGame() {
    var k;
    players = [];
    for (k = 0; k < cfg.humans; k++) { players.push({ name: cfg.humans === 1 ? "Du" : "Spieler " + (k + 1), bot: false, total: 0, last: null }); }
    for (k = 0; k < cfg.bots; k++) { players.push({ name: cfg.bots === 1 ? "Gerät" : "Gerät " + (k + 1), bot: true, level: cfg.level, total: 0, last: null }); }
    memo = {}; round = 1; cur = 0;
    $("#stbSetup").style.display = "none"; $("#stbGame").style.display = "";
    beginTurn();
  }
  function beginTurn() {
    open = (1 << cfg.tiles) - 1; dice = null; sel = 0; phase = "roll";
    render(players[cur].name + (players[cur].bot ? " ist dran" : players.length > 1 ? " ist dran – würfeln!" : ": würfeln!"));
    if (players[cur].bot) { botStep(); }
  }
  function roll() {
    if (phase !== "roll") { return; }
    var n = oneDie(open) ? 1 : 2;
    dice = []; for (var k = 0; k < n; k++) { dice.push(1 + rnd(6)); }
    sel = 0;
    if (!combos(open, total()).length) { endTurn(); return; }
    phase = "pick";
    render(players[cur].bot ? players[cur].name + " überlegt …" : "Klappen mit der Summe " + total() + " wählen");
  }
  function total() { return dice ? dice[0] + (dice[1] || 0) : 0; }
  function flip() {
    if (phase !== "pick" || sumMask(sel) !== total()) { return; }
    open &= ~sel; sel = 0; dice = null;
    if (!open) { endTurn(); return; }
    phase = "roll";
    render(players[cur].bot ? players[cur].name + " würfelt …" : "Würfeln!");
  }
  function endTurn() {
    var p = players[cur], pts = sumMask(open);
    p.last = pts; p.total += pts; phase = "done";
    render(!open ? p.name + ": Box geschlossen! 0 Punkte" : (dice ? "Wurf " + total() + " passt nicht mehr – " : "") + p.name + ": " + pts + " Punkte");
  }
  function next() {
    if (phase !== "done") { return; }
    cur++;
    if (cur >= players.length) {
      cur = 0;
      if (round >= cfg.rounds) { finish(); return; }
      round++;
    }
    beginTurn();
  }
  function finish() {
    var best = Infinity, k, win = [];
    for (k = 0; k < players.length; k++) { if (players[k].total < best) { best = players[k].total; } }
    for (k = 0; k < players.length; k++) { if (players[k].total === best) { win.push(players[k].name); } }
    if (players.length === 1) {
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
      else if (phase === "pick") { sel = botChoice(open, total()); render(players[cur].name + " klappt " + list(sel)); botTimer = setTimeout(function () { flip(); botStep(); }, 700); }
      else if (phase === "done") { botTimer = setTimeout(next, 900); }
    }, 750);
  }
  function list(m) { var a = [], k; for (k = 0; k < cfg.tiles; k++) { if (m & (1 << k)) { a.push(k + 1); } } return a.join(" + "); }

  /* ---------- Anzeige ---------- */
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function die(v) { var h = '<span class="stb-die">', k; for (k = 0; k < 9; k++) { h += "<i" + (PIPS[v].indexOf(k) >= 0 ? ' class="p"' : "") + "></i>"; } return h + "</span>"; }
  function render(text) {
    var h = "", k, human = players && !players[cur].bot;
    for (k = 0; k < cfg.tiles; k++) {
      h += '<button type="button" data-t="' + k + '" class="' + (open & (1 << k) ? (sel & (1 << k) ? "sel" : "up") : "down") + '"' +
        (open & (1 << k) && phase === "pick" && human ? "" : " disabled") + ">" + (open & (1 << k) ? k + 1 : "") + "</button>";
    }
    $("#stbTiles").innerHTML = h;
    $("#stbTiles").className = cfg.tiles > 9 ? "many" : "";
    $("#stbDice").innerHTML = dice ? die(dice[0]) + (dice[1] ? die(dice[1]) : "") + '<b class="stb-sum">= ' + total() + "</b>" + (phase === "pick" && human ? ' <span class="stb-chosen">gewählt: ' + sumMask(sel) + "</span>" : "") : "";
    $("#stbMsg").textContent = text || "";
    $("#stbWho").textContent = players.length > 1 || cfg.rounds > 1 ? players[cur].name + (cfg.rounds > 1 ? " · Runde " + round + " von " + cfg.rounds : "") : "";
    $("#stbRoll").style.display = phase === "roll" && human ? "" : "none";
    $("#stbFlip").style.display = phase === "pick" && human ? "" : "none";
    $("#stbFlip").disabled = sumMask(sel) !== total();
    $("#stbNext").style.display = phase === "done" && human ? "" : "none";
    $("#stbNext").textContent = cur === players.length - 1 && round >= cfg.rounds ? "Ergebnis" : "Weiter";
    $("#stbAgain").style.display = phase === "end" ? "" : "none";
    var t = '<table class="stb-tab"><tr><th>Spieler</th>' + (cfg.rounds > 1 ? "<th class=\"r\">Runde</th>" : "") + "<th class=\"r\">Punkte</th></tr>";
    for (k = 0; k < players.length; k++) {
      t += "<tr" + (k === cur && phase !== "end" ? ' class="on"' : "") + "><td>" + esc(players[k].name) + "</td>" + (cfg.rounds > 1 ? '<td class="r">' + (players[k].last == null ? "–" : players[k].last) + "</td>" : "") + '<td class="r">' + (players[k].last == null && round === 1 ? "–" : players[k].total) + "</td></tr>";
    }
    $("#stbScores").innerHTML = players.length > 1 || cfg.rounds > 1 ? t + "</table>" : "";
  }

  $("#stbTiles").onclick = function (e) {
    var t = e.target || e.srcElement;
    if (!t || t.tagName !== "BUTTON" || t.disabled || phase !== "pick") { return; }
    sel ^= 1 << +t.getAttribute("data-t");
    render("Klappen mit der Summe " + total() + " wählen");
  };
  $("#stbRoll").onclick = roll;
  $("#stbFlip").onclick = flip;
  $("#stbNext").onclick = next;
  $("#stbAgain").onclick = function () { clearTimeout(botTimer); startGame(); };
  $("#stbSet").onclick = function () { clearTimeout(botTimer); players = null; drawSetup(); };
  drawSetup();
})(window, document);
