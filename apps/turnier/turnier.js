/* edding – Turniere im K.-o.-System (Wunsch vom 23.12.2026). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js, blockieren.js und mehrspieler.js.

   4 bis 8 Leute treten per Code bei, der Server lost aus (api/_turnier.php, Aktionen a=tn_… an /api/mp.php) und legt für jede Paarung
   eine Partie an. Gespielt wird auf der Seite des Spiels (../SPIEL/?partie=RAUM), von dort geht es hierher zurück.
   Adresse: ?t=NUMMER = dieses Turnier zeigen, ?code=XXXXXX = beitreten (Link, QR-Code, Codeeingabe der Startseite). */
(function (w, d) {
  "use strict";
  var API = "/api/mp.php", PUBLIC = "https://edding.sytes.net";
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var box = d.getElementById("tn"), v = null, tid = 0, timer = 0, busy = false, view = "", readyRoom = 0, frage = null, frageId = 0;
  w.TN = { page: true };                       // für live.js: diese Seite meldet bereite Partien selbst

  /* ---------- Hilfen ---------- */
  function ls(k, x) { try { if (x === undefined) { return w.localStorage.getItem(k); } w.localStorage.setItem(k, x); } catch (e) {} return null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function q(s) { return box.querySelector(s); }
  function on(s, fn) { var e = q(s); if (e) { e.onclick = fn; } }
  function err(m) { var e = q("#tnErr"); if (e) { e.innerHTML = esc(m || ""); } }
  function setHtml(e, h) { if (e && e._h !== h) { e._h = h; e.innerHTML = h; } }
  function hidden() { return !!(d.hidden || d.msHidden); }
  function url(s) { if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname + s); } }
  function post(p, cb) {
    var x = new XMLHttpRequest(), b = [], k;
    p.token = ls("lb.token") || "";
    for (k in p) { if (Object.prototype.hasOwnProperty.call(p, k) && p[k] != null) { b.push(k + "=" + encodeURIComponent(p[k])); } }
    x.open("POST", API, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 12000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && r) { cb(null, r, 200); }
      else { cb((r && r.error) || (x.status === 429 ? "Zu viele Anfragen – kurz warten" : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status, r); }
    };
    x.send(b.join("&"));
  }
  function joinUrl(code) {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost" || /\.lan$/.test(h);
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "?code=" + code;
  }
  function member(id) { for (var i = 0; i < v.members.length; i++) { if (v.members[i].id === id) { return v.members[i]; } } return null; }
  function nameOf(id) { var m = member(id); return m ? m.name : "gelöschter Nickname"; }
  function tag(m) { return m && m.blk ? " <i>(blockiert)</i>" : ""; }

  /* ---------- Start: anlegen, beitreten, eigene Turniere ---------- */
  function home(msg) {
    clearTimeout(timer); frageZu(); tid = 0; v = null; view = "home"; url("");
    if (!server) { box.innerHTML = '<p class="tn-note">Turniere gibt es nur auf edding.sytes.net.</p>'; return; }
    MP.name(box, function () {
      post({ a: "tn_mine" }, function (e, r, st) {
        if (view !== "home") { return; }
        if (e) { box.innerHTML = '<div class="card"><p class="err">' + esc(st === 404 ? "Turniere sind auf dem Server noch nicht eingerichtet." : e) + '</p><button type="button" class="btn tonal" id="tnRe">Nochmal</button></div>'; on("#tnRe", function () { home(msg); }); return; }
        var h = '<div class="card"><h3>Turnier anlegen</h3><p class="tn-note">4 bis 8 Leute spielen im K.-o.-System: Wer verliert, ist raus. Alle Partien laufen im selben Spiel.</p><label class="fld" for="tnGame">Spiel</label><select id="tnGame">', k, a = [], i, last = ls("tn.game"), s;
        for (k in r.games) { if (Object.prototype.hasOwnProperty.call(r.games, k)) { a.push([k, r.games[k]]); } }
        a.sort(function (x, y) { return x[1].toLowerCase() < y[1].toLowerCase() ? -1 : 1; });
        for (i = 0; i < a.length; i++) { h += '<option value="' + esc(a[i][0]) + '"' + (a[i][0] === last ? " selected" : "") + ">" + esc(a[i][1]) + "</option>"; }
        h += '</select><div class="tn-row"><button type="button" class="btn" id="tnNew">Anlegen</button></div></div>' +
          '<div class="card"><h3>Mit Code beitreten</h3><div class="tn-row"><input type="text" id="tnCode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" aria-label="Turniercode">' +
          '<button type="button" class="btn tonal" id="tnJoin">Beitreten</button></div></div><p class="err" id="tnErr" role="status">' + esc(msg || "") + "</p>";
        if (r.list.length) {
          h += '<div class="card"><h3>Deine Turniere</h3><ul class="tn-list">';
          for (i = 0; i < r.list.length; i++) {
            s = r.list[i];
            h += '<li><span class="tn-g">' + esc(s.title) + "<small>" + s.n + (s.n === 1 ? " Person · " : " Leute · ") + (s.status === "lobby" ? "Anmeldung offen" : s.status === "running" ? "läuft" : "beendet") + '</small></span><button type="button" class="btn tonal" data-t="' + s.t + '">Öffnen</button></li>';
          }
          h += '</ul><p class="tn-note">Turniere werden einen Tag nach der letzten Aktivität gelöscht.</p></div>';
        }
        box.innerHTML = h;
        on("#tnNew", function () { var g = q("#tnGame").value; ls("tn.game", g); q("#tnNew").disabled = true; post({ a: "tn_create", game: g }, function (e2, r2) { if (e2) { q("#tnNew").disabled = false; err(e2); return; } open(r2); }); });
        on("#tnJoin", function () { join(q("#tnCode").value); });
        q("#tnCode").onkeydown = function (ev) { ev = ev || w.event; if (ev.keyCode === 13) { join(q("#tnCode").value); } };
        var bs = box.querySelectorAll("[data-t]");
        for (i = 0; i < bs.length; i++) { bs[i].onclick = function () { show(+this.getAttribute("data-t")); }; }
      });
    }, function () { w.location.href = ROOT; });
  }
  function join(code, ok) {
    code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 6) { err("Der Code hat 6 Zeichen."); return; }
    post({ a: "tn_join", code: code, ok: ok ? 1 : null }, function (e, r, s, x) {
      if (x && x.blocked) { w.BL.join(x.blocked, function (y) { if (y) { join(code, true); } else { home(); } }); return; }
      if (e) { if (q("#tnErr")) { err(e); } else { home(e); } return; }
      open(r);
    });
  }
  function show(id) { tid = id; view = ""; readyRoom = 0; url("?t=" + id); poll(); }
  function open(r) { tid = r.t; view = ""; readyRoom = 0; url("?t=" + tid); update(r); again(); }

  /* ---------- Abfrage ---------- */
  function again() { clearTimeout(timer); if (tid) { timer = setTimeout(poll, hidden() ? 10000 : v && v.status === "done" ? 10000 : 2000); } }
  function poll() {
    clearTimeout(timer);
    if (!tid || busy) { again(); return; }
    var my = tid; busy = true;
    post({ a: "tn_state", t: my }, function (e, r, s) {
      busy = false;
      if (my !== tid) { return; }
      if (e) { if (s === 401 || s === 403 || s === 404) { home(e); return; } err(e); timer = setTimeout(poll, 4000); return; }
      update(r); again();
    });
  }
  function act(p) { p.t = tid; var my = tid; post(p, function (e, r) { if (my !== tid) { return; } frageId = 0; if (e) { err(e); return; } if (r.t) { update(r); } else { home(); } }); }
  function update(r) {
    v = r; err("");
    ask();
    if (v.status === "lobby") { lobby(); } else { tree(); }
  }

  /* ---------- Blockierte Personen (wie in den Runden) ---------- */
  function frageZu() { if (frage) { frage.close(); } frage = null; frageId = 0; }
  function ask() {
    var x = v.ask && v.ask[0], host = v.host === v.me;
    if (!x) { frageZu(); return; }
    if (x.id === frageId) { return; }
    frageZu(); frageId = x.id;
    frage = w.BL.ask({ title: x.name + " ist blockiert", text: host ? x.name + " möchte deinem Turnier beitreten. Wirklich zusammen spielen?" : x.name + " ist auch in diesem Turnier. Möchtest du bleiben?",
      yes: host ? "Zulassen" : "Bleiben", no: host ? "Nein" : "Turnier verlassen",
      done: function (y) { frage = null; if (y) { act({ a: "tn_allow", who: x.id }); } else if (host) { act({ a: "tn_deny", who: x.id }); } else { act({ a: "tn_leave" }); } } });
  }

  /* ---------- Anmeldung ---------- */
  function lobby() {
    var host = v.host === v.me, n = v.members.length, i, m, h = "", link = joinUrl(v.code);
    if (view !== "lobby") {
      view = "lobby";
      box.innerHTML = '<div class="card"><h3>Turnier: ' + esc(v.title) + '</h3><p class="tn-note">Die anderen scannen den QR-Code, öffnen den Link oder geben den Code hier oder auf der Startseite ein:</p>' +
        '<div class="tn-code">' + esc(v.code) + '</div><span id="tnQr"></span><ul class="tn-list" id="tnMem"></ul><p class="tn-note" id="tnNote"></p><div class="tn-row">' +
        (host ? '<button type="button" class="btn" id="tnGo">Auslosen und starten</button>' : "") + '<button type="button" class="btn tonal" id="tnCopy">Link kopieren</button>' +
        '<button type="button" class="btn text" id="tnOut">' + (host ? "Absagen" : "Verlassen") + '</button></div><p class="err" id="tnErr" role="status"></p></div>';
      MP.qr(q("#tnQr"), link);
      on("#tnGo", function () { act({ a: "tn_start" }); });
      on("#tnOut", function () {
        if (!host) { act({ a: "tn_leave" }); return; }
        w.BL.ask({ title: "Turnier absagen?", text: "Die Anmeldung wird für alle geschlossen.", yes: "Absagen", no: "Zurück", done: function (y) { if (y) { act({ a: "tn_leave" }); } } });
      });
      on("#tnCopy", function () {
        var done = function () { q("#tnCopy").innerHTML = "Kopiert"; }, alt = function () { w.prompt("Link:", link); };
        if (w.navigator.clipboard && w.navigator.clipboard.writeText) { w.navigator.clipboard.writeText(link).then(done, alt); } else { alt(); }
      });
      q("#tnMem").onclick = dots;
    }
    for (i = 0; i < n; i++) {
      m = v.members[i];
      h += '<li><span class="tn-g">' + esc(m.name) + (m.id === v.me ? " – du" : "") + (m.id === v.host ? " (hat angelegt)" : "") + tag(m) + (m.away > 40 && m.id !== v.me ? "<small>gerade nicht auf dieser Seite</small>" : "") + "</span>" + (m.id !== v.me ? w.BL.btn("data-bl", m.id, m.name) : "") + "</li>";
    }
    setHtml(q("#tnMem"), h);
    setHtml(q("#tnNote"), n + " von höchstens " + v.max + " Leuten. " + (n < v.min ? "Es müssen mindestens " + v.min + " sein." : host ? "Du kannst starten." + (n === 4 || n === 8 ? "" : " Bei " + n + " Leuten gibt es Freilose, die der Zufall verteilt.") : "Warte, bis " + esc(nameOf(v.host)) + " startet …"));
    if (host) { q("#tnGo").disabled = n < v.min || !!(v.ask && v.ask.length); }
  }
  function dots(e) {
    var t = e ? e.target : w.event.srcElement, id = t && t.getAttribute && t.getAttribute("data-bl"), m = id && member(+id);
    if (m) { w.BL.toggle(m.id, m.name, m.blk, function () { poll(); }); }
  }

  /* ---------- Turnierbaum ---------- */
  var WHY = { aufgabe: "Aufgabe", nichtda: "nicht erschienen", verlassen: "Gegner weg", zugzeit: "nicht gezogen" };
  function pair(m, final) {
    var i, p, h = "", s, both = m.p[0] === 0 && m.p[1] === 0;
    for (i = 0; i < 2; i++) {
      p = m.p[i];
      s = m.w !== null && m.w === p && p ? " win" : m.w !== null && p ? " lost" : p ? "" : " open";
      h += '<div class="tn-p' + s + (p === v.me ? " me" : "") + '">' + (p ? "<b>" + esc(nameOf(p)) + (p === v.me ? " (du)" : "") + "</b>" + tag(member(p)) : p === 0 ? "Freilos" : "noch offen") + (s === " win" ? "<i>" + (final ? "Turniersieg" : "weiter") + "</i>" : "") + "</div>";
    }
    s = m.w === 0 ? (both ? "entfällt" : "beide raus") : m.st === "laeuft" ? "läuft gerade" : m.st === "bereit" ? "wartet auf die Spieler" : m.st === "fertig" ? WHY[m.why] || "" : "";
    if (m.part && m.w !== 0) { s = (m.part === "stechen" ? "Stechen" : "Wiederholung") + (s ? " · " + s : ""); }
    return '<div class="tn-m">' + h + (s ? "<small>" + s + "</small>" : "") + "</div>";
  }
  function tree() {
    var i, k, r, h = "", x = v.mine, t, done = v.status === "done";
    if (view !== "tree") {
      view = "tree";
      box.innerHTML = '<div class="card" id="tnTop"></div><div class="tn-tree" id="tnTree"></div><p class="err" id="tnErr" role="status"></p><div class="tn-row"><button type="button" class="btn text" id="tnOut"></button><button type="button" class="btn text" id="tnHome">Andere Turniere</button></div>';
      on("#tnHome", function () { home(); });
      on("#tnOut", function () {
        w.BL.ask({ title: "Turnier verlassen?", text: "Du scheidest aus und kannst nicht zurück. Wer gegen dich spielt, kommt weiter.", yes: "Verlassen", no: "Zurück", done: function (y) { if (y) { act({ a: "tn_leave" }); } } });
      });
    }
    for (i = 0; i < v.rounds.length; i++) {
      r = v.rounds[i];
      h += '<div class="tn-col"><h3>' + esc(r.name) + '</h3><div class="tn-ms">';
      for (k = 0; k < r.m.length; k++) { h += pair(r.m[k], i === v.rounds.length - 1); }
      h += "</div></div>";
    }
    setHtml(q("#tnTree"), h);
    if (!v.rounds.length) { t = "<h3>Turnier abgesagt</h3><p>Die Anmeldung ist geschlossen.</p>"; }
    else if (done) { t = v.win ? "<h3>" + (v.win === v.me ? "Du hast das Turnier gewonnen!" : esc(nameOf(v.win)) + " gewinnt das Turnier") + "</h3><p>" + esc(v.title) + ", " + v.members.length + " Leute</p>" : "<h3>Turnier ohne Sieger beendet</h3><p>Es war niemand mehr da.</p>"; }
    else if (x) {
      t = "<h3>" + (x.running ? "Deine Partie läuft" : "Dein Spiel ist bereit") + "</h3><p>" + esc(x.round) + " gegen <b>" + esc(x.opp) + "</b>" + (x.part === "stechen" ? ". Zweimal unentschieden, jetzt entscheidet ein Reflex-Rennen." : x.part === "wieder" ? ". Unentschieden, die Partie wird wiederholt." : ".") + (x.here && !x.running ? " " + esc(x.opp) + " wartet schon." : "") +
        '</p><a class="btn" href="../' + esc(x.game) + "/?partie=" + x.room + '">Zur Partie</a>' + (x.running ? "" : '<p class="tn-note tn-last">Wer 3 Minuten lang nicht erscheint, kann kampflos ausscheiden.</p>');
    }
    else if (v.in) { t = "<h3>Du bist weiter</h3><p>Dein nächster Gegner steht noch nicht fest. Sobald es losgeht, steht es hier.</p>"; }
    else { t = "<h3>Du bist ausgeschieden</h3><p>Hier siehst du, wie es weitergeht.</p>"; }
    setHtml(q("#tnTop"), '<p class="tn-kind">Turnier · ' + esc(v.title) + "</p>" + t);
    setHtml(q("#tnOut"), "Turnier verlassen"); q("#tnOut").style.display = v.in && !done ? "" : "none";
    if (x && !x.running && x.room !== readyRoom) { readyRoom = x.room; try { SND.play("dran"); } catch (e) {} }
  }

  /* ---------- Los ---------- */
  var mt = /[?&]t=(\d+)/.exec(w.location.search), mc = /[?&]code=([A-Za-z0-9]{6})/.exec(w.location.search);
  if (!server || !(mt || mc)) { home(); }
  else { MP.name(box, function () { if (mc) { join(mc[1]); } else { show(+mt[1]); } }, function () { home(); }); }
  if (typeof onLeave === "function") { onLeave(function () { clearTimeout(timer); }); }
  d.addEventListener("visibilitychange", function () { if (!hidden() && tid) { poll(); } }, false);
})(window, document);
