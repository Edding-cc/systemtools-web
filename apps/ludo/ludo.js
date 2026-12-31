/* edding – Mensch ärgere dich nicht. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js ($, store, rnd, fitWidth), mehrspieler.js und wuerfelspiel.js (WS).

   Regeln: Mit einer 6 eine Figur aufs Startfeld setzen (Pflicht, solange das Startfeld frei ist), eigenes Startfeld räumen,
   nach einer 6 noch einmal würfeln, ohne Figur auf dem Feld bis zu dreimal würfeln. Schlagen auf dem Zielfeld,
   im Haus wird nicht übersprungen. Wer zuerst alle vier Figuren im Haus hat, gewinnt; ab drei Spielern spielen die anderen um die
   nächsten Plätze weiter, bis nur noch einer oder nur noch Computer übrig sind. Nach dem Zug (ohne 6) gibt man den Würfel
   mit „Würfel weitergeben“ ab, erst dann darf der Nächste würfeln (Computer-Plätze geben selbst weiter).
   Gegen das Gerät: 1–3 Gegner; gleiches Gerät: 2–4 Spieler, freie Plätze leer oder vom Gerät gespielt; online: 2–4 Spieler per Code
   (freie Plätze leer oder Computer) bzw. zu zweit gegen Zufall.
   Position einer Figur: -1 = Ausgangsfeld (B), 0–39 Schritte ab dem eigenen Startfeld, 40–43 = Haus.
   Online würfelt der Server ({r: [Wurf]}), gezogen wird mit {m: Figur, nx: eigener Platz} – die anderen sehen den Zug sofort –,
   weitergegeben mit {m: -2, nx: nächster Platz}; ging kein Zug, mit {m: -1, nx: nächster Platz}.
   Jede Figur trägt ein Emoji (neu ausgelost beim Öffnen und beim Wechsel der Spielart, bleibt bei „Neues Spiel“; online vom Server: cfg.emo = 16 Nummern in EMO, bleibt bei Revanche). */
(function (w, d) {
  "use strict";
  var NAMES = ["Rot", "Blau", "Grün", "Gelb"], COLORS = ["#e53935", "#1e88e5", "#43a047", "#fdd835"];
  var PATH = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0], [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [10, 5],
    [10, 6], [9, 6], [8, 6], [7, 6], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 10], [4, 10], [4, 9], [4, 8], [4, 7], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 5]];
  var GOAL = [[[1, 5], [2, 5], [3, 5], [4, 5]], [[5, 1], [5, 2], [5, 3], [5, 4]], [[9, 5], [8, 5], [7, 5], [6, 5]], [[5, 9], [5, 8], [5, 7], [5, 6]]];
  var HOME = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[9, 0], [10, 0], [9, 1], [10, 1]], [[9, 9], [10, 9], [9, 10], [10, 10]], [[0, 9], [1, 9], [0, 10], [1, 10]]];
  /* 64 Emojis aus Unicode 6.0, damit auch alte Geräte sie kennen. Anzahl = LUDO_EMO in mp.php */
  var EMO = ("🐶 🐱 🐭 🐹 🐰 🐻 🐼 🐨 🐯 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐢 🐍 🐙 🐠 🐬 🐳 🐌 🐝 🐞 🐘 🐴 🐑 🐺 🐗 🍎 🍌 " +
    "🍉 🍇 🍓 🍒 🍍 🍆 🌽 🍄 🍕 🍔 🍟 🍩 🍪 🎂 🍭 🍦 🚀 🚗 🚲 🏀 🎈 🎁 🎸 🎩 👑 💎 🔑 💡 🔔 👻 👽 👾").split(" ");
  var mode = "cpu", level = "mid", count = store.get("lu.count", 3);
  var pos, active, human, turn, die, tries, phase, over, winner, cpuT = 0, seq = [], lastMove = null, anim = false, fx = false, shown = 0, spinning = false, places = [], told = 0, heard = false, emo = [], gl = null, run = null, anT = 0, disp = {}, queue = [], wins = store.get("lu.wins", { w: 0, l: 0 });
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
    var t = target(p, i, dv), hit = null;
    if (t === null) { return false; }
    if (t < 40) { hit = who(abs(p, t)); if (hit && hit[0] === p) { hit = null; } }
    gl = { p: p, i: i, from: pos[p][i], to: t, hit: hit, hitFrom: hit ? pos[hit[0]][hit[1]] : 0 };   // für die Anzeige: gleiten
    if (hit) { pos[hit[0]][hit[1]] = -1; }
    lastMove = { p: p, i: i, hit: hit };
    pos[p][i] = t;
    return true;
  }
  function done(p) { for (var i = 0; i < 4; i++) { if (pos[p][i] < 40) { return false; } } return true; }

  /* Runde zu Ende? Ja, wenn höchstens einer noch spielt oder nur noch Computer übrig sind (die kommen nach Fortschritt auf die Plätze) */
  function roundOver() {
    var rest = [], man = false, k, p;
    function sum(q) { return pos[q][0] + pos[q][1] + pos[q][2] + pos[q][3]; }
    if (!places.length) { return false; }
    for (k = 0; k < active.length; k++) {
      p = active[k];
      if (places.indexOf(p) < 0) { rest.push(p); if (mode === "online" ? !onl.bots[k] : isHuman(p)) { man = true; } }
    }
    if (rest.length > 1 && man) { return false; }
    rest.sort(function (a, b) { return sum(b) - sum(a) || active.indexOf(a) - active.indexOf(b); });
    places = places.concat(rest); over = true; winner = places[0]; phase = "end";
    return true;
  }
  /* 16 verschiedene Emojis; mit seed (Raumnummer) auf allen Geräten gleich, falls der Server keine schickt */
  function drawEmo(seed) {
    var bag = [], out = [], k;
    for (k = 0; k < EMO.length; k++) { bag.push(k); }
    for (k = 0; k < 16; k++) {
      if (seed) { seed = (seed * 1103 + 12345) % 1000003 || 7; }
      out.push(bag.splice(seed ? seed % bag.length : rnd(bag.length), 1)[0]);
    }
    return out;
  }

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
  /* Farben je nach Spielerzahl: zu zweit gegenüber */
  function colorsFor(n) { return n <= 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3]; }
  var onl = { seats: 2, bots: [] }, lc = { humans: 2, fill: "cpu" }, bots = [], waiting = false;
  var myColor = function () { return active[MP.seat()]; };
  var seatOf = function (p) { return active.indexOf(p); };
  function isHuman(p) { return human.indexOf(p) >= 0; }
  /* Darf dieses Gerät gerade für Farbe p handeln? */
  function actorFor(p) {
    if (mode !== "online") { return true; }
    var s = seatOf(p);
    return s === MP.seat() || (!!onl.bots[s] && MP.controller());
  }
  function locked() { return over || anim || waiting || queue.length > 0 || !isHuman(turn) || (mode === "online" && turn !== myColor()); }
  function newGame() {
    clearTimeout(cpuT); clearTimeout(anT); if (run) { run.stop(); run = null; }
    waiting = false; spinning = false; shown = 0; fx = false; sfx = ""; gl = null; disp = {}; queue = []; places = []; told = 0; heard = false;
    emo = mode === "online" ? (onl.emo && onl.emo.length === 16 ? onl.emo : drawEmo(onl.room || 1)) : emo.length ? emo : drawEmo();
    pos = [[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]];
    var k;
    if (mode === "online") {
      active = colorsFor(onl.seats); human = [myColor()]; bots = [];
      for (k = 0; k < active.length; k++) { if (onl.bots[k]) { bots.push(active[k]); } }
    } else if (mode === "cpu") { active = colorsFor(count + 1); human = [0]; bots = active.slice(1); }
    else {
      human = colorsFor(lc.humans); active = lc.fill === "cpu" ? [0, 1, 2, 3] : human.slice(); bots = [];
      for (k = 0; k < active.length; k++) { if (human.indexOf(active[k]) < 0) { bots.push(active[k]); } }
    }
    turn = active[mode === "online" ? MP.first() % active.length : 0]; die = 0; tries = 0; phase = "roll"; over = false; winner = -1; seq = []; lastMove = null; anim = false;
    render(); step();
  }
  function nextColor() {                          // wer schon fertig ist, wird übersprungen
    var k = active.indexOf(turn), n = 0;
    do { k = (k + 1) % active.length; n++; } while (places.indexOf(active[k]) >= 0 && n < active.length);
    return active[k];
  }
  /* Wurf anwenden */
  function doRoll(v) {
    if (over || phase !== "roll") { return; }
    die = v; tries++; fx = true;
    if (!legal(turn, die).length) {
      if (stuckInGoal(turn) && tries < 3 && die !== 6) { phase = "roll"; }       // noch ein Versuch
      else if (die === 6) { phase = "roll"; tries = 0; }
      else { phase = "pass"; }
    } else { phase = "move"; }
  }
  /* Figur ziehen; danach muss der Würfel weitergegeben werden (außer nach einer 6) */
  function doPick(m) {
    if (over) { return; }
    if (m >= 0) {
      if (phase !== "move" || legal(turn, die).indexOf(m) < 0) { return; }
      move(turn, m, die); sfx = lastMove && lastMove.hit ? "schlag" : "zug";
      if (done(turn)) { places.push(turn); if (!roundOver()) { phase = "give"; } return; }
      if (die === 6) { phase = "roll"; tries = 0; return; }
      phase = "give"; return;
    }
    doGive();                                     // m = -1 (kein Zug möglich) oder -2 (weitergegeben)
  }
  /* Würfel weitergeben: der Nächste ist dran */
  function doGive() {
    if (over) { return; }
    turn = nextColor(); die = 0; tries = 0; phase = "roll";
  }
  function handing() { return phase === "give" || phase === "pass"; }
  /* Nach jeder Änderung: anzeigen, Gerät/Automatik weiterlaufen lassen */
  var sfx = "";                                    // Ton des letzten Zugs (wird in step gespielt)
  function step(quiet) {
    if (quiet) { fx = false; sfx = ""; gl = null; return; }
    if (anim) { return; }                         // Würfel rollt oder Figur gleitet noch; danach geht es von selbst weiter
    clearTimeout(cpuT);
    if (fx) {
      // neuer Wurf: der Würfel rollt kurz, bevor die Zahl stehen bleibt
      fx = false; spinning = true; anim = true; SND.play("wuerfel");
      var n = 0;
      (function spin() {
        if (n < 8) { shown = 1 + rnd(6); n++; render(); anT = setTimeout(spin, 70); return; }
        shown = 0; spinning = false; anim = false; step();
      })();
      return;
    }
    if (gl) { glide(); return; }
    if (sfx) { SND.play(sfx); sfx = ""; }
    if (!over) { roundOver(); }                   // z. B. weil der letzte Mitspieler die Runde verlassen hat
    render(); announce();
    if (queue.length) { pump(); return; }
    if (over) { if (mode === "online") { MP.end(seatOf(winner), MP.rang(places.map(seatOf))); } return; }
    if (mode === "online") { onlineStep(); return; }
    if (handing() && (!isHuman(turn) || done(turn))) { cpuT = setTimeout(function () { if (handing()) { doGive(); step(); } }, 700); return; }   // Computer und wer fertig ist: von selbst weiter
    if (handing()) { return; }                    // Mensch: wartet auf „Würfel weitergeben“
    if (!isHuman(turn)) {
      cpuT = setTimeout(function () {
        if (phase === "roll") { doRoll(1 + rnd(6)); } else if (phase === "move") { doPick(choose(turn, die, legal(turn, die))); }
        step();
      }, phase === "roll" ? 650 : 550);
      return;
    }
    if (phase === "move") { var op = legal(turn, die); if (op.length === 1) { cpuT = setTimeout(function () { if (phase === "move") { doPick(op[0]); step(); } }, 450); } }
  }
  /* Figur von Feld zu Feld gleiten lassen, eine geschlagene danach direkt nach Hause */
  function glide() {
    var g = gl, pts = [], k, h = g.hit;
    gl = null; anim = true;
    if (g.from === -1) { pts = [place(g.p, g.i, -1), place(g.p, g.i, 0)]; }
    else { for (k = g.from; k <= g.to; k++) { pts.push(place(g.p, g.i, k)); } }
    function show(p, i) { return function (x, y) { disp[p + "" + i] = [x, y]; putPiece(p, i); }; }
    function end() { disp = {}; run = null; anim = false; step(); }
    disp[g.p + "" + g.i] = pts[0];
    if (h) { disp[h[0] + "" + h[1]] = place(h[0], h[1], g.hitFrom); }
    render();
    run = WS.glide(WS.fields(pts), show(g.p, g.i), function () {
      if (!h) { end(); return; }
      SND.play(sfx); sfx = "";
      run = WS.glide([{ p: [place(h[0], h[1], g.hitFrom), place(h[0], h[1], -1)], ms: 450 }], show(h[0], h[1]), end);
    });
  }
  /* neue Plätze: Statistik (nur der 1. Platz ist ein Sieg) und Schlusston */
  function announce() {
    var p, me;
    while (told < places.length) {
      p = places[told++]; me = mode === "local" ? isHuman(p) : isMe(p);
      if (told === 1 && mode === "cpu") { if (me) { wins.w++; } else { wins.l++; } store.set("lu.wins", wins); render(); }
      if (me && told < active.length) { heard = true; endSound(told === 1); }
    }
    if (over && !heard) { heard = true; endSound(false, true); }
  }
  function endSound(first, lost) { setTimeout(function () { if (first || lost) { SND.end(MP.watching() ? null : !lost); } else { SND.play("bonus"); } }, 400); }
  /* Online: wer am Zug ist, würfelt über den Server; Computer-Plätze steuert der erste anwesende Mensch */
  function onlineStep() {
    if (waiting || anim || over || queue.length || !actorFor(turn)) { return; }
    var s = seatOf(turn), bot = !!onl.bots[s], as = bot ? s : null;
    if (handing()) { if (bot || done(turn)) { cpuT = setTimeout(function () { if (!waiting && handing() && actorFor(turn) && seatOf(turn) === s) { sendGive(as); } }, 700); } return; }
    if (bot) {
      cpuT = setTimeout(function () {
        if (waiting || over || !actorFor(turn) || seatOf(turn) !== s) { return; }
        if (phase === "roll") { waiting = true; MP.roll(as); } else if (phase === "move") { sendPick(choose(turn, die, legal(turn, die)), as); }
      }, 700);
      return;
    }
    if (phase === "move") { var op = legal(turn, die); if (op.length === 1) { cpuT = setTimeout(function () { if (phase === "move" && !waiting) { sendPick(op[0], null); } }, 450); } }
  }
  function sendPick(m, as) {
    waiting = true; render();
    MP.send({ m: m, nx: seatOf(turn) }, as);      // der Zug ist sofort für alle sichtbar, der Würfel bleibt noch hier
  }
  function sendGive(as) {
    waiting = true; render();
    MP.send({ m: phase === "pass" ? -1 : -2, nx: seatOf(nextColor()) }, as);
  }
  /* Zug vom Server (in Reihenfolge, auch die eigenen). Während Würfel oder Figur sich bewegen, warten weitere Züge */
  function serverMove(dd, quiet) {
    if (!dd) { return; }
    if (quiet) { apply(dd, true); return; }
    queue.push(dd); if (!anim) { pump(); }
  }
  function pump() {
    while (queue.length > 1 && (queue.length > 4 || d.hidden)) { apply(queue.shift(), true); }   // Rückstand (Seite lag im Hintergrund): aufholen
    if (queue.length) { apply(queue.shift(), false); }
  }
  function apply(dd, quiet) {
    waiting = false;
    if (dd.r) { if (handing()) { doGive(); } doRoll(dd.r[0]); }     // (ältere Spielstände ohne Weitergeben)
    else if (dd.m === -2 || dd.m === -1) { if (handing()) { doGive(); } }
    else if (dd.m != null) { doPick(dd.m); }
    step(quiet);
  }
  function userGive() {
    if (!handing() || locked()) { return; }
    if (mode === "online") { sendGive(null); return; }
    doGive(); step();
  }
  function userRoll() {
    if (handing()) { userGive(); return; }
    if (phase !== "roll" || locked()) { return; }
    if (mode === "online") { waiting = true; render(); MP.roll(); return; }
    doRoll(1 + rnd(6)); step();
  }
  function userPick(i) {
    if (phase !== "move" || locked() || legal(turn, die).indexOf(i) < 0) { return; }
    if (mode === "online") { sendPick(i, null); return; }
    doPick(i); step();
  }
  function isMe(p) { return mode === "online" ? p === myColor() : mode === "cpu" && p === 0; }
  function label(p) {
    if (mode === "online") { return p === myColor() ? "Du (" + NAMES[p] + ")" : (onl.bots[seatOf(p)] ? "Computer" : MP.names()[seatOf(p)] || "Gegner") + " (" + NAMES[p] + ")"; }
    if (mode === "cpu") { return p === 0 ? "Du (Rot)" : "Gerät " + NAMES[p]; }
    return NAMES[p] + (isHuman(p) ? "" : " (Gerät)");
  }
  function msg() {
    if (over) { return label(winner) + (winner === 0 && mode === "cpu" || mode === "online" && winner === myColor() ? " – gewonnen!" : " gewinnt!"); }
    var s = label(turn), me = isMe(turn);
    // wer zuschaut, sieht den letzten Wurf, bis der Würfel weitergegeben ist
    if (anim || !isHuman(turn)) { return s + (shown ? (me ? " würfelst …" : " würfelt …") : die ? (me ? " hast " : " hat ") + die + " gewürfelt" : me ? " bist dran …" : " ist dran …"); }
    if (waiting) { return s + " …"; }
    if (phase === "pass") { return (mode === "local" ? s + ": " : "") + "Leider " + die + " – kein Zug möglich. Würfel weitergeben"; }
    if (phase === "give") { return (mode === "local" ? s + ": " : "") + "Würfel weitergeben"; }
    if (phase === "roll") { return (mode === "local" ? s + ": " : "") + (tries && die ? "Leider " + die + ". " : "") + (die === 6 && tries === 0 ? "6! Noch einmal würfeln" : "Würfeln") + (tries && stuckInGoal(turn) ? " (Versuch " + (tries + 1) + " von 3)" : ""); }
    return (mode === "local" ? s + ": " : "") + "Eine " + die + " – tippe eine Figur an";
  }

  /* ---------- Anzeige ---------- */
  var FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
  /* Mitte einer Figur auf dem Feld q, in Feldern gemessen */
  function place(p, i, q) { return q === -1 ? HOME[p][i] : q >= 40 ? GOAL[p][q - 40] : PATH[abs(p, q)]; }
  var CS = 0;                                      // Feldgröße in Pixeln
  function putPiece(p, i) {
    var e = $("#luP" + p + i), xy = disp[p + "" + i];
    if (e) { e.style.left = (xy[0] + 0.08) * CS + "px"; e.style.top = (xy[1] + 0.08) * CS + "px"; e.style.zIndex = 3; }
  }
  function render() {
    var W = fitWidth(460, 1, el), cs = W / 11, h = "", i, k, p, xy, opts = phase === "move" && !locked() ? legal(turn, die) : [];
    CS = cs;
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
        xy = disp[p + "" + i] || place(p, i, pos[p][i]);
        var can = p === turn && opts.indexOf(i) >= 0, lm = lastMove && lastMove.p === p && lastMove.i === i;
        h += '<div id="luP' + p + i + '" class="lu-pc' + (can ? " can" : "") + (lm ? " lm" : "") + '"' + (can ? ' data-i="' + i + '"' : "") + ' style="left:' + (xy[0] + 0.08) * cs + "px;top:" + (xy[1] + 0.08) * cs + "px;width:" + cs * 0.84 + "px;height:" + cs * 0.84 + "px;line-height:" + cs * 0.84 + "px;font-size:" + Math.round(cs * 0.48) + "px;background:" + COLORS[p] + (disp[p + "" + i] ? ";z-index:3" : "") + '">' + EMO[emo[p * 4 + i]] + "</div>";
      }
    }
    // Würfel in der Mitte
    var canRoll = phase === "roll" && !locked(), canGive = handing() && !locked();
    h += '<div class="lu-die' + (canRoll ? " can" : "") + '" id="luDie" style="' + (shown ? "transform:rotate(" + (rnd(60) - 30) + "deg);" : "") + 'left:' + (5.02 * cs) + "px;top:" + (5.02 * cs) + "px;width:" + (0.96 * cs) + "px;height:" + (0.96 * cs) + "px;line-height:" + (0.96 * cs) + "px;font-size:" + Math.round(cs * 1.05) + "px;color:" + COLORS[turn] + '">' + (shown ? FACES[shown] : die ? FACES[die] : "?") + "</div>";
    el.style.width = el.style.height = W + "px";
    el.innerHTML = h;
    $("#luMsg").textContent = msg();
    var pl = [];
    if (active.length > 2) { for (k = 0; k < places.length; k++) { pl.push((k + 1) + ". " + label(places[k])); } }
    $("#luPlaces").textContent = pl.join(" · ");
    $("#luRoll").disabled = !canRoll && !canGive;
    $("#luRoll").textContent = handing() && isHuman(turn) && (mode !== "online" || turn === myColor()) ? "Würfel weitergeben" : "Würfeln";
    $("#luWins").textContent = mode === "cpu" ? "Gegen das Gerät: " + wins.w + " Siege, " + wins.l + " Niederlagen" : "";
    $("#luNew").disabled = mode === "online";
    $("#luCountRow").style.display = mode === "cpu" ? "" : "none";
  }
  el.onclick = function (e) {
    var t = e.target || e.srcElement;
    if (t && t.id === "luDie") { if (!handing()) { userRoll(); } return; }
    while (t && t !== el && !(t.getAttribute && t.getAttribute("data-i"))) { t = t.parentNode; }
    if (t && t !== el) { userPick(+t.getAttribute("data-i")); }
  };
  $("#luRoll").onclick = userRoll;
  $("#luNew").onclick = newGame;
  $("#luCount").onchange = function () { count = +$("#luCount").value; store.set("lu.count", count); newGame(); };
  d.addEventListener("keydown", function (e) { var tg = e.target || e.srcElement; if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) { return; } if (e.keyCode === 32) { userRoll(); if (e.preventDefault) { e.preventDefault(); } } }, false);
  w.addEventListener("resize", function () { if (pos) { render(); } }, false);
  if (w.UI && w.UI.css) {
    w.UI.css(function (c) {
      return ".lu-f{border-color:" + c.bd + "}.lu-f.path{background:" + c.sf + "}#luBoard{background:" + c.sf2 + "}.lu-die{background:" + c.sf + "}.lu-die.can{box-shadow:0 0 0 3px " + c.act + "}" +
        ".lu-pc.can{box-shadow:0 0 0 3px " + c.tx + "}";
    });
  }
  function syncCount() {
    var sel = $("#luCount"), h = "", lo = 1, hi = 3, i;
    count = Math.max(lo, Math.min(hi, count));
    for (i = lo; i <= hi; i++) { h += '<option value="' + i + '"' + (i === count ? " selected" : "") + ">" + i + "</option>"; }
    sel.innerHTML = h;
  }

  WS.shake({ can: function () { return !!pos && phase === "roll" && !locked(); }, roll: userRoll, after: [$("#luRoll").parentNode] });
  MP.init({
    game: "ludo", title: "Mensch ärgere dich nicht", el: $("#mp"), group: 4,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k;
      if (c.mode !== mode) { emo = []; }
      mode = c.mode; level = c.level || level;
      if (mode === "cpu") { count = store.get("lu.count", 3); syncCount(); }
      if (mode === "local") { lc = { humans: c.humans || 2, fill: c.fill || "none" }; }
      if (mode === "online") { onl = { seats: c.seats || 2, bots: c.bots || [], emo: c.emo, room: c.room }; }
      newGame();
      if (mode === "online" && c.moves) {
        for (k = 0; k < c.moves.length; k++) { serverMove(c.moves[k].d, true); }
        told = places.length; heard = over || places.indexOf(myColor()) >= 0;      // nach dem Neuladen keine Töne nachholen
        step();
      }
    },
    move: function (dd, p) { if (mode === "online") { serverMove(dd); } },
    state: function (r) {
      if (mode !== "online" || !r.bots) { return; }
      var ch = false, k;
      for (k = 0; k < r.bots.length; k++) { if (!!r.bots[k] !== !!onl.bots[k]) { ch = true; } }
      onl.bots = r.bots; bots = [];
      for (k = 0; k < active.length; k++) { if (onl.bots[k]) { bots.push(active[k]); } }
      if (ch && !anim && !queue.length) { step(); } else if (!waiting && actorFor(turn)) { onlineStep(); }
    }
  });
})(window, document);
