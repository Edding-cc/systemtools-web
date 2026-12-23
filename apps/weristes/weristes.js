/* edding – Wer ist es? Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js ($, store, rnd) und mehrspieler.js.

   Jeder hat eine geheime Figur aus 24. Wer dran ist, stellt eine Frage aus der Liste (die App antwortet) oder rät.
   Nach jeder Antwort drehen sich die Figuren um, die nicht mehr passen. Richtig geraten gewinnt, falsch geraten verliert.
   Gegen das Gerät (drei Stufen), zu zweit an einem Gerät (mit Sichtschutz beim Weitergeben) oder online – dann kennt
   nur der Server die geheimen Figuren und beantwortet die Fragen (api/mp.php, gleiche Figurentabelle).
   Wer zuschaut, sieht Fragen und Antworten und das Brett dessen, der zuletzt gefragt hat (umschaltbar); die Figuren erst am Ende. */
(function (w, d) {
  "use strict";
  /* Haar (0 schwarz, 1 braun, 2 blond, 3 rot, 4 grau, 5 kahl), lang, Brille, Hut, Bart, Ohrringe, Lächeln, Oberteil (0 rot, 1 blau, 2 grün, 3 gelb),
     Haut (0 hell, 1 mittel, 2 dunkel; je 8 Figuren), Frau (1 = ja; ergibt sich aus dem Namen, je 12) */
  var CH = [
    [2, 1, 0, 0, 0, 1, 1, 0, 0, 1], [1, 0, 1, 0, 0, 0, 0, 1, 1, 0], [3, 1, 0, 1, 0, 0, 1, 2, 1, 1], [0, 0, 0, 0, 1, 0, 1, 3, 0, 0], [5, 0, 1, 0, 1, 0, 0, 0, 0, 0], [4, 1, 1, 0, 0, 1, 1, 1, 1, 1],
    [4, 0, 0, 1, 1, 0, 0, 2, 2, 0], [0, 1, 0, 0, 0, 1, 0, 3, 2, 1], [1, 1, 1, 1, 0, 0, 1, 0, 0, 1], [2, 0, 0, 0, 0, 0, 1, 2, 1, 0], [5, 0, 0, 1, 0, 1, 1, 1, 1, 0], [3, 1, 1, 0, 0, 1, 0, 3, 0, 1],
    [1, 0, 0, 1, 1, 0, 1, 3, 0, 0], [0, 1, 1, 0, 0, 0, 1, 2, 1, 1], [4, 0, 1, 0, 0, 0, 1, 0, 2, 0], [2, 1, 0, 1, 0, 1, 0, 1, 2, 1], [3, 0, 0, 0, 1, 0, 0, 1, 0, 0], [1, 1, 0, 0, 0, 1, 1, 2, 1, 1],
    [0, 0, 1, 1, 0, 1, 0, 0, 1, 0], [2, 1, 1, 0, 0, 0, 0, 3, 0, 1], [5, 0, 0, 0, 1, 0, 1, 2, 2, 0], [4, 1, 0, 1, 0, 1, 1, 0, 2, 1], [1, 0, 0, 0, 1, 1, 0, 2, 2, 0], [3, 1, 0, 0, 0, 0, 1, 1, 2, 1]
  ];
  var NAMES = ["Anna", "Ben", "Clara", "David", "Emil", "Frida", "Georg", "Hanna", "Ida", "Jonas", "Karl", "Lena",
    "Max", "Nora", "Otto", "Paula", "Quentin", "Rosa", "Sam", "Tina", "Udo", "Vera", "Willi", "Zoe"];
  var SKIN = ["#f6d2b4", "#cf9463", "#8d5a36"];                // hell, mittel, dunkel – gut unterscheidbar
  var HAIR = ["#1f1f24", "#6b4226", "#e6c25c", "#c8501e", "#b5b5b5"];
  var SHIRT = ["#e8455a", "#2f7df6", "#2fb36b", "#f2c230"];
  var HAT = ["#4a3b6b", "#2d3a46", "#7a3b2e", "#3b5e3a"];
  /* Fragen: [Schlüssel, Text, kurz, Gruppe, ganze Frage (sonst „Hat die Figur …?“)] */
  var Q = [
    ["frau", "eine Frau", "Frau", "Person", "Ist es eine Frau?"],
    ["h_hell", "helle Haut", "hell", "Haut"], ["h_mittel", "mittlere Haut", "mittel", "Haut"], ["h_dunkel", "dunkle Haut", "dunkel", "Haut"],
    ["schwarz", "schwarze Haare", "schwarz", "Haare"], ["braun", "braune Haare", "braun", "Haare"], ["blond", "blonde Haare", "blond", "Haare"],
    ["rot", "rote Haare", "rot", "Haare"], ["grau", "graue Haare", "grau", "Haare"], ["kahl", "eine Glatze", "Glatze", "Haare"], ["lang", "lange Haare", "lang", "Haare"],
    ["brille", "eine Brille", "Brille", "Gesicht"], ["bart", "einen Bart", "Bart", "Gesicht"], ["laecheln", "ein Lächeln mit Zähnen", "lächelt", "Gesicht"],
    ["hut", "einen Hut", "Hut", "Dazu"], ["ohrringe", "Ohrringe", "Ohrringe", "Dazu"],
    ["o_rot", "ein rotes Oberteil", "rot", "Oberteil"], ["o_blau", "ein blaues Oberteil", "blau", "Oberteil"], ["o_gruen", "ein grünes Oberteil", "grün", "Oberteil"], ["o_gelb", "ein gelbes Oberteil", "gelb", "Oberteil"]
  ];
  function ans(c, q) {
    var a = CH[c];
    switch (q) {
      case "schwarz": return a[0] === 0; case "braun": return a[0] === 1; case "blond": return a[0] === 2; case "rot": return a[0] === 3;
      case "grau": return a[0] === 4; case "kahl": return a[0] === 5; case "lang": return a[1] === 1; case "brille": return a[2] === 1;
      case "hut": return a[3] === 1; case "bart": return a[4] === 1; case "ohrringe": return a[5] === 1; case "laecheln": return a[6] === 1;
      case "o_rot": return a[7] === 0; case "o_blau": return a[7] === 1; case "o_gruen": return a[7] === 2; case "o_gelb": return a[7] === 3;
      case "h_hell": return a[8] === 0; case "h_mittel": return a[8] === 1; case "h_dunkel": return a[8] === 2; case "frau": return a[9] === 1;
    }
    return false;
  }
  function qText(q) { for (var i = 0; i < Q.length; i++) { if (Q[i][0] === q) { return Q[i][4] || "Hat die Figur " + Q[i][1] + "?"; } } return q; }

  var mode = "cpu", level = "mid", me = 0, turn = 0, secret = [null, null], elim = [[], []], asked = [[], []], log = [], over = false, winner = -1;
  var sel = null, guessing = false, cover = -1, cpuT = 0, wins = store.get("wi.wins", { w: 0, l: 0 }), cells = [], seen = 0;   // seen: beim Zuschauen gezeigtes Brett
  var dpr = Math.min(w.devicePixelRatio || 1, 2);

  /* ---------- Spielstand ---------- */
  function fresh() { var a = [], i; for (i = 0; i < 24; i++) { a.push(false); } return a; }
  function newGame(c) {
    clearTimeout(cpuT);
    mode = c.mode; level = c.level || level; over = false; winner = -1; sel = null; guessing = false; log = [];
    elim = [fresh(), fresh()]; asked = [[], []];
    if (mode === "online") { me = c.me; turn = seen = c.first; secret = [null, null]; }
    else { me = 0; turn = rnd(2); secret = [rnd(24), rnd(24)]; }
    cover = mode === "local" ? turn : -1;
    render(); auto();
  }
  function viewer() { return MP.watching() ? seen : mode === "local" ? turn : me; }                        // wessen Brett gerade zu sehen ist
  function who(s) { return mode === "online" ? (s === me ? "Du" : (MP.names()[s] || "Gegner")) : mode === "cpu" ? (s === 0 ? "Du" : "Das Gerät") : "Spieler " + (s + 1); }
  function left(s) { var n = 0, i; for (i = 0; i < 24; i++) { if (!elim[s][i]) { n++; } } return n; }
  /* Frage von s mit Antwort a: nicht passende Figuren auf dem Brett von s umdrehen */
  function applyQ(s, q, a, quiet) {
    var i, n = 0;
    asked[s].push(q); seen = s;
    for (i = 0; i < 24; i++) { if (!elim[s][i] && ans(i, q) !== a) { elim[s][i] = true; n++; } }
    if (!quiet) { for (i = 0; i < Math.min(n, 8); i++) { SND.play("karte", { delay: i * .06 }); } }   // Figuren klappen um
    log.unshift({ s: s, t: who(s) + (s === me && mode !== "local" ? " fragst" : " fragt") + ": „" + qText(q) + "“ – " + (a ? "Ja" : "Nein") });
    turn = 1 - s; sel = null; guessing = false;
    if (!quiet) { if (mode === "local") { cover = turn; } render(); auto(); }
  }
  function applyGuess(s, g, ok, quiet) {
    over = true; winner = ok ? s : 1 - s;
    var du = s === me && mode !== "local";
    log.unshift({ s: s, t: who(s) + (du ? " rätst " : " rät ") + (ok ? "richtig: " : "falsch: ") + NAMES[g] });
    if (mode === "cpu" && !quiet) { if (winner === 0) { wins.w++; } else { wins.l++; } store.set("wi.wins", wins); }
    cover = -1; guessing = false;
    if (!quiet) { SND.end(MP.watching() ? null : mode === "local" || winner === me); render(); }
  }
  function myTurn() { return !over && (mode === "online" ? MP.myTurn() && secret[me] != null : mode === "cpu" ? turn === 0 : cover < 0); }
  function ask() {
    if (!sel || !myTurn()) { return; }
    var s = mode === "local" ? turn : me;
    if (mode === "online") { MP.send({ q: sel }); sel = null; render(); return; }
    applyQ(s, sel, ans(secret[1 - s], sel));
  }
  function guess(g) {
    if (!myTurn()) { return; }
    if (!w.confirm("Tippst du auf " + NAMES[g] + "? Falsch geraten heißt verloren.")) { return; }
    var s = mode === "local" ? turn : me;
    if (mode === "online") { MP.send({ g: g }); guessing = false; render(); return; }
    applyGuess(s, g, secret[1 - s] === g);
  }

  /* ---------- Gerät ---------- */
  function auto() {
    clearTimeout(cpuT);
    if (mode !== "cpu" || over || turn !== 1) { return; }
    cpuT = setTimeout(cpuMove, 1100);
  }
  function cpuMove() {
    var cand = [], i, k, best = -1, opts = [];
    for (i = 0; i < 24; i++) { if (!elim[1][i]) { cand.push(i); } }
    var n = cand.length;
    if (n === 1 || (level === "mid" && n === 2 && Math.random() < 0.4) || (level === "easy" && n <= 3 && Math.random() < 0.5)) {
      var g = cand[rnd(n)]; applyGuess(1, g, secret[0] === g); return;
    }
    for (k = 0; k < Q.length; k++) {
      if (asked[1].indexOf(Q[k][0]) >= 0) { continue; }
      var t = 0; for (i = 0; i < n; i++) { if (ans(cand[i], Q[k][0])) { t++; } }
      var split = Math.min(t, n - t); if (split > best) { best = split; }
      opts.push([Q[k][0], split]);
    }
    if (!opts.length || best <= 0) { var g2 = cand[rnd(n)]; applyGuess(1, g2, secret[0] === g2); return; }
    var pool = [];
    for (k = 0; k < opts.length; k++) {
      if (level === "hard" ? opts[k][1] === best : level === "mid" ? opts[k][1] >= Math.max(1, best * 0.6) : (Math.random() < 0.5 || opts[k][1] > 0)) { pool.push(opts[k][0]); }
    }
    if (!pool.length) { pool = [opts[0][0]]; }
    var q = pool[rnd(pool.length)];
    applyQ(1, q, ans(secret[0], q));
  }

  /* ---------- Figuren zeichnen ---------- */
  function rr(c, x, y, wd, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + wd - r, y); c.quadraticCurveTo(x + wd, y, x + wd, y + r); c.lineTo(x + wd, y + h - r);
    c.quadraticCurveTo(x + wd, y + h, x + wd - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function face(cv, i, W, H) {
    var c = cv.getContext("2d"), a = CH[i], x = W / 2, y = H * 0.44, r = W * 0.25, hair = a[0] < 5 ? HAIR[a[0]] : null, skin = SKIN[a[8]];
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px";
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "#f3ede2"; rr(c, 0, 0, W, H, W * 0.12); c.fill();
    c.fillStyle = "#e4dccd"; c.fillRect(W * 0.08, H * 0.08, W * 0.84, H * 0.84);
    // lange Haare hinter dem Kopf
    if (hair && a[1]) { c.fillStyle = hair; rr(c, x - r * 1.18, y - r * 0.5, r * 2.36, r * 2.2, r * 0.7); c.fill(); }
    // Oberteil und Hals
    c.fillStyle = SHIRT[a[7]]; c.beginPath(); c.moveTo(x - r * 1.6, H); c.quadraticCurveTo(x - r * 1.5, y + r * 1.25, x, y + r * 1.2); c.quadraticCurveTo(x + r * 1.5, y + r * 1.25, x + r * 1.6, H); c.closePath(); c.fill();
    c.fillStyle = skin; c.fillRect(x - r * 0.32, y + r * 0.6, r * 0.64, r * 0.7);
    // Kopf
    c.fillStyle = skin; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x - r, y + r * 0.05, r * 0.2, 0, Math.PI * 2); c.arc(x + r, y + r * 0.05, r * 0.2, 0, Math.PI * 2); c.fill();   // Ohren
    // Haare oben
    if (hair) {
      c.fillStyle = hair; c.beginPath(); c.arc(x, y - r * 0.05, r * 1.04, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x - r * 1.0, y - r * 0.15); c.quadraticCurveTo(x - r * 0.3, y - r * 0.15, x + r * 0.2, y - r * 0.55); c.quadraticCurveTo(x + r * 0.6, y - r * 0.2, x + r * 1.0, y - r * 0.15); c.lineTo(x + r * 1.0, y - r * 0.4); c.lineTo(x - r * 1.0, y - r * 0.4); c.fill();
    } else { c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.6, r * 0.18, 0, Math.PI * 2); c.fill(); }
    // Bart
    if (a[4]) {
      c.fillStyle = hair || "#4a3326"; c.beginPath(); c.arc(x, y + r * 0.1, r * 0.98, Math.PI * 0.08, Math.PI * 0.92); c.quadraticCurveTo(x, y + r * 0.55, x + r * 0.97, y + r * 0.35); c.fill();
    }
    // Augen
    c.fillStyle = "#1f1f24"; c.beginPath(); c.arc(x - r * 0.38, y - r * 0.02, r * 0.1, 0, Math.PI * 2); c.arc(x + r * 0.38, y - r * 0.02, r * 0.1, 0, Math.PI * 2); c.fill();
    // Mund
    c.lineCap = "round"; c.strokeStyle = "#6b2a2a"; c.lineWidth = Math.max(1.2, r * 0.09);
    if (a[6]) { c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y + r * 0.38, r * 0.3, 0.1, Math.PI - 0.1); c.closePath(); c.fill(); c.stroke(); }
    else { c.beginPath(); c.moveTo(x - r * 0.25, y + r * 0.48); c.lineTo(x + r * 0.25, y + r * 0.48); c.stroke(); }
    // Brille
    if (a[2]) {
      c.strokeStyle = "#1f1f24"; c.lineWidth = Math.max(1.2, r * 0.08);
      c.beginPath(); c.arc(x - r * 0.38, y - r * 0.02, r * 0.26, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(x + r * 0.38, y - r * 0.02, r * 0.26, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(x - r * 0.12, y - r * 0.04); c.lineTo(x + r * 0.12, y - r * 0.04); c.stroke();
    }
    // Ohrringe
    if (a[5]) { c.fillStyle = "#f2c230"; c.beginPath(); c.arc(x - r * 1.02, y + r * 0.32, r * 0.13, 0, Math.PI * 2); c.arc(x + r * 1.02, y + r * 0.32, r * 0.13, 0, Math.PI * 2); c.fill(); }
    // Hut
    if (a[3]) {
      c.fillStyle = HAT[i % HAT.length];
      rr(c, x - r * 1.45, y - r * 0.82, r * 2.9, r * 0.32, r * 0.14); c.fill();
      rr(c, x - r * 0.85, y - r * 1.55, r * 1.7, r * 0.85, r * 0.25); c.fill();
      c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(x - r * 0.85, y - r * 0.95, r * 1.7, r * 0.14);
    }
  }

  /* ---------- Anzeige ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function build() {
    var b = $("#wiBoard"), i, cell, cv, nm;
    if (cells.length) { return; }
    for (i = 0; i < 24; i++) {
      cell = d.createElement("button"); cell.type = "button"; cell.className = "wi-c"; cell.setAttribute("data-i", i);
      cv = d.createElement("canvas"); nm = d.createElement("span"); nm.textContent = NAMES[i];
      cell.appendChild(cv); cell.appendChild(nm); b.appendChild(cell); cells.push(cell);
    }
    b.onclick = function (e) {
      var t = e.target || e.srcElement;
      while (t && t !== b && !(t.getAttribute && t.getAttribute("data-i"))) { t = t.parentNode; }
      if (!t || t === b) { return; }
      var k = +t.getAttribute("data-i");
      if (guessing) { guess(k); return; }
      if (cover < 0 && !over && !MP.watching()) { var v = viewer(); elim[v][k] = !elim[v][k]; render(); }   // von Hand umdrehen geht auch
    };
    sizeCards();
  }
  function sizeCards() {
    var b = $("#wiBoard"), W = Math.min(b.clientWidth > 40 ? b.clientWidth : 360, 560), cw = Math.floor((W - 6 * 6) / 6), i;
    for (i = 0; i < 24; i++) { face(cells[i].firstChild, i, cw, Math.round(cw * 1.12)); cells[i].style.width = cw + "px"; }
    var m = $("#wiMineCv"); if (m) { m.setAttribute("data-k", ""); }
  }
  function render() {
    var v = viewer(), i, h = "", g = "", k, can = myTurn();
    build();
    for (i = 0; i < 24; i++) { cells[i].className = "wi-c" + (elim[v][i] ? " off" : "") + (guessing && !elim[v][i] ? " pick" : ""); }
    // eigene Figur
    var mine = secret[v], mc = $("#wiMineCv");
    if (mine != null && cover < 0 && !MP.watching()) {
      if (mc.getAttribute("data-k") !== String(mine)) { face(mc, mine, 64, 72); mc.setAttribute("data-k", String(mine)); }
      $("#wiMine").style.display = ""; $("#wiMineName").textContent = NAMES[mine];
    } else { $("#wiMine").style.display = "none"; }
    // Fragen
    for (i = 0; i < Q.length; i++) {
      if (Q[i][3] !== g) { if (g) { h += "</div>"; } g = Q[i][3]; h += '<div class="wi-g"><span>' + g + "</span>"; }
      k = asked[v].indexOf(Q[i][0]) >= 0;
      h += '<button type="button" class="btn ' + (sel === Q[i][0] ? "mp-on" : "tonal") + '" data-q="' + Q[i][0] + '"' + (k || !can ? " disabled" : "") + ">" + Q[i][2] + "</button>";
    }
    $("#wiQs").innerHTML = h + "</div>";
    $("#wiAsk").disabled = !can || !sel; $("#wiAsk").textContent = sel ? "Frage stellen" : "Frage wählen";
    $("#wiGuess").disabled = !can; $("#wiGuess").textContent = guessing ? "Raten abbrechen" : "Figur raten";
    if (MP.watching()) { $("#wiAsk").disabled = false; $("#wiAsk").textContent = "Brett von " + who(1 - v) + " zeigen"; }
    $("#wiQs").style.display = $("#wiGuess").style.display = MP.watching() ? "none" : ""; $("#wiAsk").parentNode.className = MP.watching() ? "ctl c1" : "ctl c2";
    // Stand und Verlauf
    $("#wiMsg").textContent = msg();
    $("#wiLeft").textContent = MP.watching() ? "Brett von " + who(v) + ": noch " + left(v) + " möglich · " + who(1 - v) + ": noch " + left(1 - v) : "Bei dir noch " + left(v) + " möglich · " + (mode === "online" ? (MP.names()[1 - me] || "Gegner") : mode === "cpu" ? "Gerät" : "Spieler " + (2 - v)) + ": noch " + left(1 - v);
    var lh = ""; for (i = 0; i < Math.min(6, log.length); i++) { lh += "<li>" + esc(log[i].t) + "</li>"; }
    $("#wiLog").innerHTML = lh;
    $("#wiNew").style.display = mode === "online" ? "none" : "";
    $("#wiWins").textContent = mode === "cpu" ? "Gegen das Gerät: " + wins.w + " Siege, " + wins.l + " Niederlagen" : "";
    // Sichtschutz beim Weitergeben
    var cv = $("#wiCover");
    if (cover >= 0 && !over) { cv.style.display = ""; $("#wiCoverT").textContent = "Spieler " + (cover + 1) + " ist dran"; } else { cv.style.display = "none"; }
  }
  function msg() {
    if (MP.watching()) {
      if (!over) { return who(turn) + " ist dran …"; }
      return (winner < 0 ? "Spiel beendet" : who(winner) + " gewinnt") + (secret[0] != null && secret[1] != null ? " – Figur von " + who(0) + ": " + NAMES[secret[0]] + ", von " + who(1) + ": " + NAMES[secret[1]] : "");
    }
    if (over) {
      var reveal = "";
      if (secret[0] != null && secret[1] != null) {
        reveal = mode === "online" ? " – deine Figur: " + NAMES[secret[me]] + ", " + (MP.names()[1 - me] || "Gegner") + ": " + NAMES[secret[1 - me]] : " – Figuren: " + NAMES[secret[0]] + " und " + NAMES[secret[1]];
      }
      if (mode === "local") { return "Spieler " + (winner + 1) + " gewinnt" + reveal; }
      return (winner === me ? "Du gewinnst" : mode === "online" ? (MP.names()[1 - me] || "Gegner") + " gewinnt" : "Das Gerät gewinnt") + reveal;
    }
    if (mode === "online" && secret[me] == null) { return "Die Figuren werden verteilt …"; }
    if (guessing) { return "Tippe die Figur an, die du rätst"; }
    if (mode === "cpu") { return turn === 0 ? "Du bist dran: Frage stellen oder raten" : "Das Gerät überlegt …"; }
    if (mode === "online") { return MP.myTurn() ? "Du bist dran: Frage stellen oder raten" : MP.pending() ? "…" : (MP.names()[1 - me] || "Gegner") + " ist dran …"; }
    return "Spieler " + (turn + 1) + ": Frage stellen oder raten";
  }

  $("#wiQs").onclick = function (e) {
    var t = e.target || e.srcElement, q = t && t.getAttribute && t.getAttribute("data-q");
    if (q && !t.disabled) { sel = sel === q ? null : q; guessing = false; render(); }
  };
  $("#wiAsk").onclick = function () { if (MP.watching()) { seen = 1 - seen; render(); } else { ask(); } };
  $("#wiGuess").onclick = function () { if (myTurn()) { guessing = !guessing; sel = null; render(); } };
  $("#wiNew").onclick = function () { if (mode !== "online") { newGame({ mode: mode, level: level }); } };
  $("#wiCover").onclick = function () { cover = -1; render(); };
  w.addEventListener("resize", function () { if (cells.length) { sizeCards(); render(); } }, false);

  MP.init({
    game: "weristes", title: "Wer ist es?", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      newGame(c);
      if (c.mode === "online" && c.moves) {
        for (var k = 0; k < c.moves.length; k++) { var m = c.moves[k]; if (m.d && m.d.q) { applyQ(m.p, m.d.q, m.d.a, true); } else if (m.d && m.d.g != null) { applyGuess(m.p, m.d.g, m.d.ok, true); } }
        render();
      }
    },
    move: function (dd, p) {
      if (mode !== "online" || !dd) { return; }
      if (dd.q) { applyQ(p, dd.q, dd.a); } else if (dd.g != null) { applyGuess(p, dd.g, dd.ok); }
    },
    state: function (st) {
      if (mode !== "online") { return; }
      if (st.mine != null) { secret[me] = st.mine; }
      if (st.reveal) { secret = [st.reveal[0], st.reveal[1]]; }
      if (st.status === "done" && !over) { over = true; winner = st.result === "0" ? 0 : st.result === "1" ? 1 : -1; }
      render();
    }
  });
  w.__wi = { s: function () { return { mode: mode, turn: turn, me: me, over: over, winner: winner, secret: secret.slice(), left: [left(0), left(1)], cover: cover, my: myTurn(), asked: asked.map(function (a) { return a.length; }) }; },
    ask: function (q) { sel = q; ask(); }, guess: function (g) { var c = w.confirm; w.confirm = function () { return true; }; guess(g); w.confirm = c; },
    cand: function (s) { var r = [], i; for (i = 0; i < 24; i++) { if (!elim[s][i]) { r.push(i); } } return r; }, ans: ans };
})(window, document);
