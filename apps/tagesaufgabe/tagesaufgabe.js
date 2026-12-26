/* edding – Tagesaufgabe. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/tagesaufgabe/tagesaufgabe.js).
   Braucht common.js, einzel.js, rangliste.js, parkfeld.js und den edding-Server (api/lb.php, a=tag und a=tagliste, siehe api/_tag.php).

   Jeden Tag bekommen alle dieselbe Aufgabe: Mo, Mi, Fr, So Parkplatzchaos (wenigste Züge, dann Zeit), Di, Do, Sa Sudoku (Zeit).
   Wechsel um Mitternacht deutscher Zeit, der Server gibt Tag und Aufgabe vor. Die Uhr läuft ab „Starten“ durch, auch nach
   „Neu starten“ oder Verlassen der Seite. Nur die erste Lösung zählt; danach kann man ohne Eintrag weiter üben. Tipps gibt es nicht,
   im Sudoku werden nur doppelte Zahlen markiert, die man auch selbst sehen kann.
   Speicher: tag.st = {day, t0 (Start), hist (Züge), v, n (Sudoku), done, value, secs, sol, sent} */
(function (w, d) {
  "use strict";
  var E = w.Einzel, P = w.Parkfeld, API = "/api/lb.php";
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var DAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  var MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  var info = null, S = null, g = null, endAt = 0, loading = false, late = false, lists = null, tab = 0, run = E.loop(step);
  var F = P.create($("#taPark"), 440, {
    state: function () { return g && g.park ? g : null; },
    down: function () { return g.solved; },
    move: moveCar
  });

  function get(q, cb) {
    var x = new XMLHttpRequest();
    x.open("GET", API + "?a=" + q, true); x.timeout = 10000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      cb(x.status === 200 ? r : null);
    };
    x.send();
  }
  function show(id, on) { $(id).style.display = on ? "block" : "none"; }
  function msg(t) { $("#taMsg").textContent = t; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function dur(s) {
    var m = Math.floor(s / 60), r = s % 60;
    return s < 60 ? s + " s" : m < 60 ? m + ":" + (r < 10 ? "0" : "") + r + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min";
  }
  function zuege(n) { return n === 1 ? "1 Zug" : n + " Züge"; }
  function isPark() { return info.game === "parkplatz"; }
  function save() { store.set("tag.st", S); }

  /* ---------- Aufgabe holen ---------- */
  function load() {
    if (loading) { return; }
    loading = true;
    get("tag", function (r) {
      loading = false;
      if (!r || !r.puzzle) {
        if (info) { endAt = +new Date() + 60000; return; }                                           // später noch einmal, die laufende Aufgabe bleibt
        show("#taIntro", true); show("#taStart", false); show("#taRetry", true);
        $("#taText").textContent = "Die Tagesaufgabe kommt vom edding-Server, und der ist gerade nicht erreichbar.";
        return;
      }
      endAt = +new Date() + r.next * 1000;
      if (info && info.day === r.day) { return; }
      if (info && g) {                                                                              // Mitternacht mitten im Spiel oder beim Ergebnis: nichts wegnehmen
        late = true; doneBox(); loadLists();
        if (!g.solved && !g.practice) { msg("Es ist Mitternacht vorbei. Deine Lösung zählt noch, wenn du sie bis 3 Uhr schaffst."); }
        return;
      }
      info = r; begin(); loadLists();
    });
  }
  function begin() {
    var dt = info.day.split("-"), day = new Date(+dt[0], dt[1] - 1, +dt[2]);
    late = false; g = null;
    $("#taDay").textContent = DAYS[day.getDay()] + ", " + day.getDate() + ". " + MONTHS[day.getMonth()];
    $("#taName").textContent = (isPark() ? "Parkplatzchaos" : "Sudoku") + ", " + info.tier;
    $("#taText").textContent = isPark()
      ? "Bring das rote Auto durch die Ausfahrt rechts. Es zählen die wenigsten Züge, bei Gleichstand die Zeit."
      : "Fülle das Feld so, dass jede Zahl in jeder Zeile, jeder Spalte und jedem Kasten einmal vorkommt. Es zählt die Zeit.";
    show("#taRetry", false); show("#taStart", true); show("#taIntro", true); show("#taPlay", false); show("#taDone", false);
    S = store.get("tag.st", null);
    if (!S || S.day !== info.day) { S = null; return; }
    start(false);
  }

  /* ---------- Spielen ---------- */
  function fresh() {
    if (isPark()) {
      var V = P.parse(info.puzzle), pos = [], k;
      for (k = 0; k < V.length; k++) { pos.push(V[k].pos); }
      return { park: true, V: V, pos: pos, start: pos.slice(), hist: [], hint: null, exit: null, solved: false };
    }
    var p = [], n = [], i, c;
    for (i = 0; i < 81; i++) { c = info.puzzle.charAt(i); p.push(c === "." ? 0 : +c); n.push(0); }
    return { park: false, p: p, v: p.slice(), n: n, sel: -1, notes: false, solved: false };
  }
  /* practice = Übung nach dem gewerteten Ergebnis; sonst weiter im gespeicherten Stand oder neu anfangen */
  function start(practice) {
    var k;
    g = fresh(); g.practice = practice; g.t0 = +new Date();
    if (!practice) {
      if (!S) { S = { day: info.day, t0: g.t0, hist: [], done: false }; if (!g.park) { S.v = g.v; S.n = g.n; } save(); }
      g.t0 = S.t0;
      if (g.park) { g.hist = S.hist; for (k = 0; k < g.hist.length; k++) { g.pos[g.hist[k][0]] = g.hist[k][2]; } }
      else { g.v = S.v; g.n = S.n; }
      if (S.done) { g.solved = true; g.secs = S.secs; }
    }
    show("#taIntro", false); show("#taPlay", true);
    show("#taPark", g.park); show("#taSud", !g.park);
    $("#taPad").style.display = $("#taNotes").style.display = g.park ? "none" : ""; $("#taUndo").style.display = g.park ? "" : "none";
    $("#taMinBox").style.display = g.park ? "" : "none";
    $("#taMovesL").textContent = g.park ? "Züge" : "Offen"; $("#taMin").textContent = info.need;
    msg(practice ? "Übung, zählt nicht für die Rangliste" : S.done ? resultText() : "");
    if (g.park) { F.cancel(); F.size(); } else { build(); }
    hud(); doneBox();
  }
  function secs() { return Math.max(1, Math.round((+new Date() - g.t0) / 1000)); }
  function resultText() { return "Geschafft: " + (isPark() ? zuege(S.value) + " in " + dur(S.secs) : dur(S.secs)); }
  function hud() {
    if (!g) { return; }
    var i, open = 0;
    $("#taTime").textContent = fmtDur((g.solved ? g.secs : secs()) * 1000);
    if (!g.park) { for (i = 0; i < 81; i++) { if (!g.v[i]) { open++; } } }
    $("#taMoves").textContent = g.park ? g.hist.length : open;
    $("#taUndo").disabled = g.solved || !g.park || !g.hist.length;
    $("#taRestart").disabled = $("#taNotes").disabled = g.solved;
    $("#taNotes").textContent = "Notizen: " + (g.notes ? "an" : "aus"); $("#taNotes").className = g.notes ? "ac" : "";
  }
  function doneBox() {
    show("#taDone", !!g && (g.solved || late));
    $("#taAgain").style.display = g && g.solved ? "" : "none"; $("#taNew").style.display = late ? "" : "none";
    $("#taSend").style.display = S && S.done && !S.sent ? "" : "none";
  }
  function solved(sol) {
    g.solved = true; g.secs = secs();
    if (w.SND) { SND.play(g.park ? "bonus" : "sieg", { delay: .15 }); }
    if (g.practice) { msg("Übung geschafft: " + (g.park ? zuege(g.hist.length) + " in " : "") + dur(g.secs)); }
    else {
      S.done = true; S.secs = g.secs; S.value = g.park ? g.hist.length : g.secs; S.sol = sol; save();
      msg(resultText() + (g.park && S.value <= info.need ? " – perfekt!" : ""));
      send(false);
    }
    hud(); doneBox();
  }
  /* force: Knopf „Eintragen“, fragt auch dann nach dem Nickname, wenn die Nachfrage abgeschaltet ist */
  function send(force) {
    if (!w.LBC) { return; }
    var s = S;
    w.LBC.submit("tagesaufgabe", s.value, s.secs, "Tagesaufgabe", "", {
      post: { day: s.day, loesung: s.sol }, force: force,
      text: function (r) {
        return r.improved ? "Für " + r.name + " eingetragen." : "Heute zählt schon deine erste Lösung (" + r.name + ": " + (isPark() ? zuege(r.best) + ", " + dur(r.tiebreak) : dur(r.best)) + ").";
      },
      kurz: "Eingetragen",
      done: function () {
        s.sent = true;
        if (s === S) { save(); doneBox(); }
        loadLists();
      }
    });
  }

  /* ---------- Parkplatz ---------- */
  function moveCar(v, p) {
    g.hist.push([v, g.pos[v], p]); g.pos[v] = p;
    if (w.SND) { SND.play("stein"); }
    if (P.won(g.pos)) {
      var k, sol = [];
      for (k = 0; k < g.hist.length; k++) { sol.push(g.hist[k][0] + "." + g.hist[k][2]); }
      g.exit = { t: 0 }; run(); solved(sol.join(","));
      return;
    }
    if (!g.practice) { save(); }
    hud();
  }
  function undo() {
    if (!g || !g.park || g.solved || !g.hist.length) { return; }
    var m = g.hist.pop();
    g.pos[m[0]] = m[1]; F.cancel();
    if (!g.practice) { save(); }
    hud(); F.draw();
  }
  function step(dt) {
    if (!g || !g.exit) { return false; }
    g.exit.t += dt * 1.6;
    F.draw();
    return g.exit.t < 1.6;
  }

  /* ---------- Sudoku ---------- */
  function box(i) { return Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor(i % 9 / 3); }
  function peer(a, b) { return Math.floor(a / 9) === Math.floor(b / 9) || a % 9 === b % 9 || box(a) === box(b); }
  function clash(i) {
    for (var k = 0; k < 81; k++) { if (k !== i && g.v[k] === g.v[i] && peer(i, k)) { return true; } }
    return false;
  }
  function build() {
    var h = "", r, c, cs = Math.floor((fitWidth(440, 1, $("#taSud")) - 6) / 9);
    for (r = 0; r < 9; r++) {
      h += "<tr>";
      for (c = 0; c < 9; c++) { h += '<td data-i="' + (r * 9 + c) + '" style="width:' + cs + "px;height:" + cs + "px;font-size:" + Math.round(cs * 0.58) + 'px"></td>'; }
      h += "</tr>";
    }
    $("#taGrid").innerHTML = h; $("#taGrid").setAttribute("data-cs", cs);
    render();
  }
  function render() {
    var td = $("#taGrid").getElementsByTagName("td"), cs = +$("#taGrid").getAttribute("data-cs"), i, k, v, h, cls, sv = g.sel >= 0 ? g.v[g.sel] : 0;
    for (i = 0; i < 81; i++) {
      v = g.v[i];
      cls = (i % 9 % 3 === 2 && i % 9 < 8 ? "b3 " : "") + (Math.floor(i / 9) % 3 === 2 && i < 72 ? "r3 " : "") + (g.p[i] ? "g " : "");
      if (i === g.sel) { cls += "sel "; } else if (g.sel >= 0 && (sv ? v === sv : peer(i, g.sel))) { cls += "same "; }
      if (v && !g.p[i] && clash(i)) { cls += "bad"; }
      td[i].className = cls;
      if (v || !g.n[i]) { td[i].innerHTML = v || ""; }
      else {
        h = '<div class="nt">';
        for (k = 1; k < 10; k++) { h += '<i style="font-size:' + Math.max(8, Math.round(cs * 0.26)) + "px;line-height:" + Math.floor((cs - 2) / 3) + 'px">' + (g.n[i] & (1 << k) ? k : "&nbsp;") + "</i>"; }
        td[i].innerHTML = h + "</div>";
      }
    }
  }
  function input(n) {
    var i, k = g ? g.sel : -1, full = true;
    if (!g || g.park || g.solved || k < 0 || g.p[k]) { return; }
    if (!n) { g.v[k] = 0; g.n[k] = 0; }
    else if (g.notes) { if (!g.v[k]) { g.n[k] ^= 1 << n; } }
    else {
      g.v[k] = g.v[k] === n ? 0 : n;
      if (g.v[k]) { for (i = 0; i < 81; i++) { if (peer(i, k)) { g.n[i] &= ~(1 << n); } } }
      if (w.SND) { SND.play(g.v[k] && clash(k) ? "wand" : "klick"); }
    }
    if (!g.practice) { save(); }
    for (i = 0; i < 81; i++) { if (!g.v[i]) { full = false; } }
    if (!late) { msg(g.practice ? "Übung, zählt nicht für die Rangliste" : ""); }
    if (full) {
      for (i = 0; i < 81 && full; i++) { full = !clash(i); }
      if (full) { g.sel = -1; solved(g.v.join("")); } else { msg("Da stimmt noch etwas nicht: Eine Zahl kommt doppelt vor."); }
    }
    hud(); render();
  }
  function cell(e) {
    var t = e.target || e.srcElement;
    while (t && t.tagName !== "TD") { t = t.parentNode; }
    if (!t || !g || g.solved) { return; }
    g.sel = +t.getAttribute("data-i"); render();
  }

  /* ---------- Tagesrangliste ---------- */
  function loadLists() { get("tagliste", function (r) { if (r && r.days) { lists = r.days; drawList(); } }); }
  function drawList() {
    if (!lists) { return; }
    var t = lists[tab], me = null, h = "", i, e, b = $("#taTabs").getElementsByTagName("button");
    try { me = w.localStorage.getItem("lb.name"); } catch (x) {}
    for (i = 0; i < b.length; i++) { b[i].setAttribute("aria-pressed", i === tab ? "true" : "false"); }
    for (i = 0; i < t.entries.length; i++) {
      e = t.entries[i];
      h += "<tr" + (me && me.toLowerCase() === e.name.toLowerCase() ? ' class="me"' : "") + "><td>" + e.rank + "</td><td>" + esc(e.name) + "</td><td>" +
        (t.unit === "moves" ? zuege(e.value) + ", " + dur(e.tiebreak) : dur(e.value)) + "</td></tr>";
    }
    $("#taSub").textContent = t.game + ", " + t.tier + (h ? "" : tab ? ": keine Einträge" : ": noch keine Einträge");
    $("#taList").innerHTML = h;
  }

  /* ---------- Bedienung ---------- */
  function tick() {
    if (!info) { return; }
    var left = Math.max(0, endAt - new Date()), m = Math.ceil(left / 60000);
    $("#taNext").textContent = "Nächste Aufgabe in " + (m >= 60 ? Math.floor(m / 60) + " Std. " + (m % 60) + " Min." : m + " Min.");
    if (left <= 0) { load(); }
    if (g && !g.solved) { hud(); }
  }
  var k, h = "", pad = $("#taPad"), old = w.onresize;
  for (k = 1; k < 10; k++) { h += '<button type="button" data-n="' + k + '">' + k + "</button>"; }
  pad.innerHTML = h + '<button type="button" data-n="0" aria-label="Löschen">⌫</button>';
  var pb = pad.getElementsByTagName("button");
  function padBtn(b) { onPress(b, function () { input(+b.getAttribute("data-n")); }); }
  for (k = 0; k < pb.length; k++) { padBtn(pb[k]); }
  $("#taGrid").onclick = cell;
  $("#taStart").onclick = function () { S = null; start(false); };
  $("#taRetry").onclick = function () { load(); loadLists(); };
  $("#taAgain").onclick = function () { start(true); };
  $("#taNew").onclick = function () {
    if (g && !g.solved && !g.practice && !w.confirm("Die alte Aufgabe abbrechen?")) { return; }
    info = null; load();
  };
  $("#taSend").onclick = function () { send(true); };
  $("#taUndo").onclick = undo;
  $("#taNotes").onclick = function () { g.notes = !g.notes; hud(); };
  $("#taRestart").onclick = function () {
    if (!g || g.solved || !w.confirm(g.practice ? "Von vorn anfangen?" : "Von vorn anfangen? Die Uhr läuft weiter.")) { return; }
    var f = fresh(), i;
    if (g.park) { g.hist.length = 0; g.pos = f.pos; F.cancel(); F.draw(); }
    else { for (i = 0; i < 81; i++) { g.v[i] = f.v[i]; g.n[i] = 0; } g.sel = -1; render(); }
    if (!g.practice) { save(); }
    hud();
  };
  $("#taTabs").onclick = function (e) {
    var b = e.target || e.srcElement;
    if (b.tagName === "BUTTON") { tab = +b.getAttribute("data-t"); drawList(); }
  };
  E.keys(function (k) {
    if (!g || g.solved) { return false; }
    if (g.park) { if (k === 90 || k === 8) { undo(); return true; } return false; }
    if (k >= 49 && k <= 57) { input(k - 48); return true; }
    if (k >= 97 && k <= 105) { input(k - 96); return true; }
    if (k === 8 || k === 46 || k === 48 || k === 96) { input(0); return true; }
    if (k === 78) { g.notes = !g.notes; hud(); return true; }
    if (k >= 37 && k <= 40) {
      if (g.sel < 0) { g.sel = 40; }
      else if (k === 37) { g.sel -= g.sel % 9 ? 1 : 0; } else if (k === 39) { g.sel += g.sel % 9 < 8 ? 1 : 0; }
      else if (k === 38) { g.sel -= g.sel >= 9 ? 9 : 0; } else { g.sel += g.sel < 72 ? 9 : 0; }
      render(); return true;
    }
    return false;
  });
  w.onresize = function () { if (typeof old === "function") { old(); } if (g && !g.park) { build(); } };
  w.UI.css(function (c) {
    return "#taGrid{border:2px solid " + c.mu + "}#taGrid td{border:1px solid " + c.bd + ";background:" + c.sf + ";color:" + c.link + "}#taGrid td.g{color:" + c.tx + "}" +
      "#taGrid td.b3{border-right:2px solid " + c.mu + "}#taGrid td.r3{border-bottom:2px solid " + c.mu + "}#taGrid td.same{background:" + c.sf2 + "}#taGrid td.sel{background:" + c.acs + "}" +
      "#taGrid td.bad{color:" + c.err + "}#taGrid .nt i{color:" + c.mu + "}#taList td{border-bottom:1px solid " + c.bd + "}#taList tr.me td{background:" + c.acs + "}";
  });

  if (!server) {
    show("#taRank", false); show("#taIntro", true);
    $("#taStart").style.display = "none";
    $("#taText").textContent = "Die Tagesaufgabe gibt es nur, wenn die Apps vom edding-Server geladen werden.";
  } else {
    load(); loadLists();
    var timer = setInterval(tick, 500);
    if (w.onLeave) { w.onLeave(function () { clearInterval(timer); }); }
  }
  w.__ta = { info: function () { return info; }, g: function () { return g; }, s: function () { return S; }, move: moveCar, draw: F.draw, input: input, midnight: function () { endAt = 0; } };
})(window, document);
