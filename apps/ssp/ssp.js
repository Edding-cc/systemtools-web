/* edding – Schere, Stein, Papier. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js ($, store, rnd) und mehrspieler.js.

   Wer zuerst 3 Runden gewinnt. Gegen das Gerät: Leicht zufällig, Mittel kontert deine Lieblingswahl, Schwer lernt
   deine Muster (was du nach welcher Wahl gern nimmst). Gleiches Gerät: verdeckt nacheinander wählen.
   Online ohne Schummeln: Wer eine Runde beginnt, schickt erst eine versiegelte Wahl (Prüfsumme), der andere wählt
   offen, dann wird die erste Wahl mit ihrem Geheimwert aufgedeckt. Die Server-Reihenfolge wechselt dabei von selbst.
   Wer zuschaut, sieht die Wahl beider erst nach dem Aufdecken; links steht dann Sitz 0, rechts Sitz 1. */
(function (w, d) {
  "use strict";
  var ICON = ["✊", "✋", "✌️"], NAME = ["Stein", "Papier", "Schere"], GOAL = 3;
  var mode = "cpu", level = "mid", stats = store.get("ssp.stats", { w: 0, l: 0 });
  var pts, rounds, hist, pending, phase, over, lastRes = null, cover = false;
  var online = { seal: null, mine: null, salt: "", step: 0 };   // eigener versiegelter Wert
  var seen = null;                                // beim Zuschauen: laufende Runde {s: Sitz mit versiegelter Wahl, k: Siegel, p: offene Wahl}

  function beats(a, b) { return (a - b + 3) % 3 === 1; }
  function fnv(s) { var h = 2166136261, i; for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; } return ("0000000" + h.toString(16)).slice(-8); }
  function seal(c, salt) { return fnv(salt + ":" + c + ":" + salt.split("").reverse().join("")); }

  /* ---------- Gerät ---------- */
  function cpuPick() {
    var mine = hist.map(function (r) { return r[0]; }), c = [0, 0, 0], i, last;
    if (level === "easy" || mine.length < 2) { return rnd(3); }
    if (level === "mid") {
      for (i = 0; i < mine.length; i++) { c[mine[i]]++; }
    } else {
      last = mine[mine.length - 1];
      for (i = 1; i < mine.length; i++) { if (mine[i - 1] === last) { c[mine[i]] += 2; } }
      for (i = Math.max(0, mine.length - 4); i < mine.length; i++) { c[mine[i]] += 1; }
      if (rnd(100) < 20) { return rnd(3); }
    }
    var best = 0; for (i = 1; i < 3; i++) { if (c[i] > c[best] || (c[i] === c[best] && rnd(2))) { best = i; } }
    return (best + 1) % 3;          // schlägt die erwartete Wahl
  }

  /* ---------- Ablauf ---------- */
  var mySeat = function () { return MP.seat(); };
  function newGame() {
    pts = [0, 0]; rounds = 0; hist = []; pending = [null, null]; over = false; lastRes = null; cover = false;
    online = { seal: null, mine: null, salt: "", step: 0 }; seen = null;
    phase = mode === "local" ? "p1" : "pick";
    render();
  }
  function label(i) {
    if (mode === "local") { return "Spieler " + (i + 1); }
    if (MP.watching()) { return MP.seatName(i); }
    if (mode === "online") { return i === 0 ? "Du" : MP.names()[1 - mySeat()] || "Gegner"; }
    return i === 0 ? "Du" : "Gerät";
  }
  /* Runde auswerten: a = Wahl Spieler 1 (bzw. du), b = Wahl Spieler 2 (bzw. Gegner) */
  function resolve(a, b) {
    rounds++; hist.push([a, b]);
    var r = a === b ? 0 : beats(a, b) ? 1 : 2;
    if (r) { pts[r - 1]++; }
    lastRes = { a: a, b: b, r: r };
    if (pts[0] >= GOAL || pts[1] >= GOAL) {
      over = true;
      if (mode === "cpu") { if (pts[0] > pts[1]) { stats.w++; } else { stats.l++; } store.set("ssp.stats", stats); }
      if (mode === "online") { MP.end(pts[0] > pts[1] ? mySeat() : 1 - mySeat()); }
    }
  }
  function choose(c) {
    if (over) { return; }
    if (mode === "cpu") { resolve(c, cpuPick()); render(); return; }
    if (mode === "local") {
      if (phase === "p1") { pending[0] = c; phase = "hand"; cover = true; render(); return; }
      if (phase === "p2") { pending[1] = c; resolve(pending[0], pending[1]); pending = [null, null]; phase = "p1"; render(); return; }
      return;
    }
    // online
    if (!MP.myTurn()) { return; }
    if (online.step === 0) {           // ich beginne die Runde: versiegelt schicken
      online.salt = String(rnd(1e9)) + String(rnd(1e9)); online.mine = c; online.seal = seal(c, online.salt);
      store.set("ssp.seal", [online.seal, c, online.salt]);           // für Neuladen merken
      MP.send({ k: online.seal }); online.step = 1;
    } else if (online.step === 2) {    // Gegner hat versiegelt: offen wählen
      online.mine = c; MP.send({ p: c }); online.step = 3;
    }
    render();
  }
  /* Online: Züge der Reihe nach auswerten (aus Sicht von „mir“) */
  /* Zustände: 0 Rundenbeginn · 1 ich habe versiegelt · 2 Gegner hat versiegelt · 3 ich habe offen gewählt ·
     4 beide gewählt, ich muss aufdecken. Jeder Zug wird nur im passenden Zustand angenommen – doppelt
     zugestellte Züge (z. B. nach Neuladen oder Spielende) ändern so nichts. */
  function onMove(seat, dd, quiet) {
    var mine = seat === mySeat(), st = online.step, x, ok;
    if (over) { return; }
    if (dd.k) {
      if (mine && st === 0) { x = store.get("ssp.seal", null); online.seal = dd.k; if (x && x[0] === dd.k) { online.mine = x[1]; online.salt = x[2]; } online.step = 1; }
      else if (!mine && st === 0) { online.theirSeal = dd.k; online.step = 2; online.mine = null; }
    } else if (dd.p != null) {
      if (mine && st === 2) { online.mine = dd.p; online.step = 3; }
      else if (!mine && st === 1) { online.theirPlain = dd.p; online.step = 4; if (!quiet) { reveal(); } }
    } else if (dd.r != null) {
      if (mine && st === 4) { shown(dd.r, dd.s); }
      else if (!mine && st === 3) {
        ok = seal(dd.r, dd.s) === online.theirSeal;
        resolve(online.mine, ok ? dd.r : (online.mine + 2) % 3);      // falsches Siegel: Runde verloren
        if (!ok) { lastRes.cheat = true; }
        online.step = 0; online.mine = null;
      }
    }
    if (!quiet) { render(); }
  }
  function onWatch(seat, dd, quiet) {
    var c, ok;
    if (over) { return; }
    if (dd.k) { seen = { s: seat, k: dd.k, p: null }; }
    else if (seen && dd.p != null && seat !== seen.s) { seen.p = dd.p; }
    else if (seen && dd.r != null && seat === seen.s && seen.p != null) {
      ok = seal(dd.r, dd.s) === seen.k; c = ok ? dd.r : (seen.p + 2) % 3;      // falsches Siegel: Runde verloren
      if (seen.s === 0) { resolve(c, seen.p); } else { resolve(seen.p, c); }
      if (!ok) { lastRes.cheat = label(seen.s); }
      seen = null;
      if (!quiet) { SND.play("punkt"); if (over) { SND.end(null); } }
    }
    if (!quiet) { render(); }
  }
  /* Ich habe versiegelt, der Gegner hat offen gewählt: aufdecken */
  function reveal() {
    if (online.step !== 4) { return; }
    if (online.mine == null) { online.mine = rnd(3); online.salt = ""; }   // nach Verlust des Speichers
    MP.send({ r: online.mine, s: online.salt });
    shown(online.mine, online.salt);
  }
  /* Meine aufgedeckte Wahl werten: passt sie nicht zu meinem Siegel, zählt die Runde hier genauso wie beim Gegner als verloren */
  function shown(c, salt) {
    var ok = seal(c, salt) === online.seal;
    resolve(ok ? c : (online.theirPlain + 2) % 3, online.theirPlain);
    if (!ok) { lastRes.lost = true; }
    online.step = 0; online.mine = null;
  }

  /* ---------- Anzeige ---------- */
  function msg() {
    if (MP.watching()) { return over ? label(pts[0] > pts[1] ? 0 : 1) + " gewinnt!" : !seen ? "Nächste Runde – beide wählen" : seen.p == null ? label(seen.s) + " hat verdeckt gewählt, " + label(1 - seen.s) + " wählt …" : "Beide haben gewählt …"; }
    if (over) { return pts[0] > pts[1] ? (mode === "local" ? "Spieler 1 gewinnt!" : "Du gewinnst!") : (mode === "local" ? "Spieler 2 gewinnt!" : mode === "online" ? "Gegner gewinnt." : "Das Gerät gewinnt."); }
    if (mode === "local") { return phase === "p1" ? "Spieler 1 wählt (Spieler 2 schaut weg)" : phase === "p2" ? "Spieler 2 wählt" : ""; }
    if (mode === "online") {
      if (online.step === 1 || online.step === 3) { return "Gewählt – warte auf den Gegner …"; }
      return MP.myTurn() ? (online.step === 2 ? "Du bist dran – der Gegner hat schon versiegelt gewählt" : "Du bist dran – wähle!") : "Warte auf den Gegner …";
    }
    return "Du bist dran – wähle!";
  }
  function render() {
    var h = "", i, canPick = !over && !cover && (mode !== "online" || (MP.myTurn() && (online.step === 0 || online.step === 2)));
    $("#sspA").textContent = pts[0]; $("#sspB").textContent = pts[1];
    $("#sspAl").textContent = label(0); $("#sspBl").textContent = label(1);
    $("#sspMsg").textContent = msg();
    if (lastRes) {
      var la = label(0), lb = label(1);
      h = '<div class="ssp-vs"><div><span>' + ICON[lastRes.a] + "</span><small>" + la + "</small></div><b>" + (lastRes.r === 0 ? "=" : lastRes.r === 1 ? "&gt;" : "&lt;") +
        '</b><div><span>' + ICON[lastRes.b] + "</span><small>" + lb + "</small></div></div><p class=\"ssp-r\">" +
        (MP.watching() && lastRes.cheat ? "Die Wahl von " + lastRes.cheat + " passte nicht zum Siegel – Runde verloren." : lastRes.cheat ? "Die Wahl des Gegners passte nicht zum Siegel – Runde für dich." : lastRes.lost ? "Deine Wahl passte nicht zum Siegel – Runde verloren." : lastRes.r === 0 ? "Unentschieden – " + NAME[lastRes.a] + " gegen " + NAME[lastRes.b] :
          (lastRes.r === 1 ? la : lb) + " gewinnt die Runde: " + NAME[lastRes.r === 1 ? lastRes.a : lastRes.b] + " schlägt " + NAME[lastRes.r === 1 ? lastRes.b : lastRes.a]) + "</p>";
    }
    $("#sspLast").innerHTML = h;
    var bs = $("#sspPick").getElementsByTagName("button");
    for (i = 0; i < bs.length; i++) { bs[i].disabled = !canPick; }
    $("#sspPick").style.display = MP.watching() ? "none" : "";
    $("#sspCover").style.display = cover ? "" : "none";
    $("#sspNew").parentNode.style.display = mode === "online" ? "none" : "";
    $("#sspStat").textContent = mode === "cpu" ? "Gegen das Gerät: " + stats.w + " Siege, " + stats.l + " Niederlagen" : "";
  }
  $("#sspPick").onclick = function (e) {
    var t = e.target || e.srcElement;
    while (t && t !== this && !(t.getAttribute && t.getAttribute("data-c"))) { t = t.parentNode; }
    if (t && t !== this && !t.disabled) { choose(+t.getAttribute("data-c")); }
  };
  $("#sspCoverGo").onclick = function () { cover = false; phase = "p2"; render(); };
  $("#sspNew").onclick = newGame;

  MP.init({
    game: "ssp", title: "Schere, Stein, Papier", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k;
      mode = c.mode; level = c.level || level;
      newGame();
      if (mode === "online" && c.moves) {
        for (k = 0; k < c.moves.length; k++) { if (c.moves[k].d) { (c.watch ? onWatch : onMove)(c.moves[k].p, c.moves[k].d, true); } }
        if (online.step === 4 && !over) { reveal(); }
        render();
      }
    },
    remote: function (dd, p) { if (MP.watching()) { if (dd) { onWatch(p, dd); } } else if (mode === "online" && dd) { onMove(1 - mySeat(), dd); } },
    own: function (dd) { if (mode === "online" && dd) { onMove(mySeat(), dd); } }
  });
})(window, document);
