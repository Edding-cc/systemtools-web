/* edding – Live-Quiz. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/quiz/). Braucht design.js und common.js.

   Fragen auf dem Beamer, alle antworten am eigenen Gerät. Server: /api/quiz.php, dort steht auch der Ablauf.
   Zwei Rollen, der Schlüssel entscheidet: Teilnehmer (Handy, .qz) und Moderation (Vollbild für den Beamer, .qz-beam).
   Der Moderationscode steht nie in der Adresse, weil die auf dem Beamer zu sehen ist. */
(function (w, d) {
  "use strict";
  var API = "/api/quiz.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", ABC = "ABCDEF", OHNE = { umfrage: 1, wolke: 1 };   // ohne richtige Antwort
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var box = d.getElementById("qz"), beam = null, code = "", key = "", host = false, v = null, sig = "", timer = 0, uhr = 0, laeuft = false, fehl = 0,
    tAuf = 0, tZu = 0, wahl = [], sendet = false, lastS = "", weg = 0, solo = null, ed = null, wegWort = "", wegZeit = 0, meldBox = d.createElement("div"), meldC = "";
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange ein Quiz läuft oder bearbeitet wird */
  w.WW = { busy: function () { return !!(code || solo || ed); } };

  /* ---------- Hilfen ---------- */
  function $id(id) { return d.getElementById(id); }
  function ls(k, val) {
    try {
      if (val === undefined) { return w.localStorage.getItem(k); }
      if (val === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, val); }
    } catch (e) {}
    return null;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function trim(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").replace(/^ | $/g, ""); }
  function now() { return +new Date(); }
  function num(x) { return String(Math.round(x * 1e6) / 1e6).replace(".", ","); }
  function tsd(n) { return String(n).replace(/(\d)(?=(\d{3})+$)/g, "$1."); }
  function on(id, fn) { var e = $id(id); if (e) { e.onclick = fn; } }
  function enter(id, fn) { var e = $id(id); if (e) { e.onkeydown = function (ev) { ev = ev || w.event; if (ev.keyCode === 13) { if (ev.preventDefault) { ev.preventDefault(); } fn(); } }; } }
  function ton(n) { if (w.SND) { w.SND.play(n); } }
  function lb(params, cb) { post(params, cb, LB); }
  function post(params, cb, url) {
    var x = new XMLHttpRequest(), body = [], k;
    for (k in params) { if (Object.prototype.hasOwnProperty.call(params, k) && params[k] != null) { body.push(k + "=" + encodeURIComponent(params[k])); } }
    x.open("POST", url || API, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 12000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && r) { cb(null, r, 200); }
      else { cb((r && r.error) || (x.status === 429 ? "Kurz warten …" : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), r, x.status); }
    };
    x.send(body.join("&"));
  }
  /* zweimal drücken statt nachfragen */
  function sicher(id, text, fn) {
    var e = $id(id), alt, t = 0;
    if (!e) { return; }
    e.onclick = function () {
      if (t) { clearTimeout(t); fn(); return; }
      alt = e.innerHTML; e.innerHTML = esc(text);
      t = setTimeout(function () { t = 0; e.innerHTML = alt; }, 4000);
    };
  }
  function colors(c) {
    var f = c.dark ? ["#ff9b94", "#8ec1ff", "#ffcf6b", "#8fe3a8", "#d3b3ff", "#7fe0ee"] : ["#b3261e", "#1f5fbf", "#8a5a00", "#1e6b3a", "#6b3fa0", "#0b6470"], wf = "", i;
    for (i = 0; i < 6; i++) { wf += ".qz-beam .wolke .w" + i + "{color:" + f[i] + "}"; }
    return wf + ".qz .err{color:" + c.err + "}.qz .warte,.qz .pl{background:" + c.sf2 + "}.qz .warte.gut{background:#1e6b3a;color:#fff}.qz .warte.teils{background:#7a5200;color:#fff}.qz .warte.schlecht{background:#8c2f2a;color:#fff}.qz .balken i,.qz-beam .balken i{background:" + c.act + "}" +
      ".qz input[type=text],.qz input[type=number],.qz select,.qz textarea{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}" +
      ".qz button.qz-aw.sel{box-shadow:0 0 0 3px " + c.tx + "}.qz-beam{background:" + c.bg + ";color:" + c.tx + "}.qz-beam .oben,.qz-beam .unten{background:" + c.sf2 + "}.qz-beam .cd{color:" + c.link + "}.qz-beam .erkl,.qz-beam .rg,.qz-beam .leute button{background:" + c.sf2 + "}" +
      ".qz-beam .leute .weg{background:" + c.err + ";color:" + (c.dark ? "#111" : "#fff") + "}.qz-beam .leute .fort{opacity:.45}.qz-beam button.k{background:" + c.ac + ";color:" + c.onac + "}.qz-beam button.k.leise{background:transparent;color:" + c.tx + ";box-shadow:inset 0 0 0 2px " + c.bd + "}";
  }
  if (w.UI && w.UI.css) { w.UI.css(colors); }
  box.className = meldBox.className = "qz"; box.parentNode.insertBefore(meldBox, box.nextSibling);

  /* ---------- Startseite ---------- */
  function home(msg, oben) {
    schluss();
    var h = '<h2>Live-Quiz</h2><p class="muted">Die Fragen stehen auf dem Beamer oder einem großen Bildschirm, alle antworten am eigenen Handy.</p>';
    if (!server) { box.innerHTML = h + '<p class="muted">Das Quiz läuft nur auf dem edding-Server (edding.sytes.net).</p>'; return; }
    if (msg && oben) { h += '<div class="card" role="alert"><b>' + esc(msg) + "</b></div>"; msg = ""; }
    h += '<div class="card"><h3 style="margin-top:0">Mitmachen</h3><label for="qCode" class="muted">Code vom Bildschirm oder zum Alleinspielen</label>' +
      '<div class="row"><input type="text" class="codein" id="qCode" maxlength="7" autocomplete="off"><button type="button" class="btn" id="qJoin" style="margin-bottom:14px">Los</button></div><p class="err" id="qErr" role="alert">' + esc(msg || "") + "</p></div>" +
      '<div class="card"><h3 style="margin-top:0">Eigene Quizze</h3><p class="muted">Schreib eigene Fragen. Dein Quiz steht in keiner Liste, mitmachen kann nur, wer den Code kennt.</p><button type="button" class="btn tonal" id="qEigen">Meine Quizze</button></div>' +
      '<div class="card"><h3 style="margin-top:0">Quiz auf diesem Gerät zeigen</h3><label for="qMod" class="muted">Moderationscode des Quiz</label>' +
      '<div class="row"><input type="text" class="codein" id="qMod" maxlength="9" autocomplete="off" style="max-width:200px"><button type="button" class="btn tonal" id="qStart" style="margin-bottom:14px">Starten</button></div><p class="err" id="qErr2" role="alert"></p>' +
      '<p class="muted" style="margin:0">Zum Beispiel am Rechner mit dem Beamer, ohne Nickname.</p></div>';
    box.innerHTML = h;
    function go() { mitmachen($id("qCode").value); }
    function start() { starten({ mod: $id("qMod").value }, "qErr2"); }
    on("qJoin", go); enter("qCode", go); on("qStart", start); enter("qMod", start); on("qEigen", function () { eigene(); });
  }
  function starten(p, err) {
    p.a = "start";
    post(p, function (e, r) {
      if (e) { if ($id(err)) { $id(err).innerHTML = esc(e); } return; }
      ls("qz.host", r.code + " " + r.key); rein(r.code, r.key, true);
    });
  }

  /* ---------- Eigene Quizze (brauchen den Nickname der Ranglisten) ---------- */
  var HIN = "Der Betreiber dieser Seite kann alle Quizze lesen, sperren und löschen. Schreib nichts Vertrauliches und keine Daten anderer Personen hinein.";
  function mein(p, cb) {
    p.token = ls("lb.token");
    post(p, function (e, r) { if (r && r.need === "nick") { nick(function () { mein(p, cb); }); return; } cb(e, r); });
  }
  function nick(next) {
    lb({ a: "me" }, function (e, r) {
      if (r && r.token && r.token !== ls("lb.token")) { got(null, r); return; }
      box.innerHTML = '<h2>Nickname</h2><p>Eigene Quizze gehören zu einem Nickname. Er gilt auch für die Ranglisten. Zum Mitmachen braucht niemand einen.</p>' +
        '<input type="text" id="nName" maxlength="15" placeholder="Nickname" aria-label="Nickname" autocomplete="nickname"><button type="button" class="btn big" id="nGo">Festlegen</button>' +
        '<p class="muted">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen:</p>' +
        '<div class="row"><input type="text" id="nLink" class="codein" maxlength="9" aria-label="Übertragungscode" autocomplete="off" style="max-width:200px"><button type="button" class="btn tonal" id="nLinkGo" style="margin-bottom:14px">Übernehmen</button></div>' +
        '<button type="button" class="btn text" id="qBack">Zurück</button><p class="err" id="qErr" role="alert"></p>';
      on("qBack", function () { home(); });
      on("nGo", function () { lb({ a: "register", name: trim($id("nName").value) }, got); });
      on("nLinkGo", function () { lb({ a: "claim", code: String($id("nLink").value).toUpperCase().replace(/[^A-Z0-9]/g, "") }, got); });
    });
    function got(e, r) { if (e) { $id("qErr").innerHTML = esc(e); return; } ls("lb.token", r.token); ls("lb.name", r.name); next(); }
  }
  function datum(t) { var x = new Date(t * 1000); return x.getDate() + "." + (x.getMonth() + 1) + "." + x.getFullYear(); }
  /* vom Betreiber gesperrt: nur noch bearbeiten und löschen, freigeben kann nur er */
  function gesperrt(s) {
    return "Der Betreiber dieser Seite hat dieses Quiz gesperrt. Niemand kann es spielen, du kannst es aber bearbeiten. " +
      (s.neu ? "Deine Änderung ist gespeichert, der Betreiber sieht sie sich an." : "Nach dem Speichern sieht er deine Änderung und kann das Quiz wieder freigeben.") +
      " Ohne Freigabe wird es am " + datum(s.bis) + " gelöscht, jede Änderung verlängert die Frist.";
  }
  function nachricht(s) { return s.at ? "<p><b>Nachricht des Betreibers vom " + datum(s.at) + ':</b></p><p class="nachr">' + esc(s.text) + "</p>" : ""; }
  function eigene(msg) {
    schluss();
    mein({ a: "meine" }, function (e, r) {
      if (e) { home(e, true); return; }
      var h = "<h2>Meine Quizze</h2>" + (msg ? '<p role="status"><b>' + esc(msg) + "</b></p>" : ""), i, x;
      for (i = 0; i < r.l.length; i++) {
        x = r.l[i];
        h += '<div class="card mq"><h3 style="margin-top:0">' + esc(x.title) + '</h3><p class="muted">' + x.n + (x.n === 1 ? " Frage" : " Fragen") + " · " + (x.mode === "schulung" ? "Schulung" : "Wettbewerb") + (x.sperre ? " · <b>Gesperrt</b>" : " · bleibt bis " + datum(x.bis)) + "</p>" +
          (x.sperre ? nachricht(x.sperre) + '<p class="muted">' + gesperrt(x.sperre) + "</p>" : "<p>Moderationscode <b>" + esc(x.mod.slice(0, 4) + "-" + x.mod.slice(4)) + "</b>" + (x.solo ? "<br>Code zum Alleinspielen <b>" + esc(x.solo) + "</b>" : "") + "</p>") +
          '<div class="row">' + (x.sperre ? "" : '<button type="button" class="btn" data-st="' + x.id + '">Starten</button>') + '<button type="button" class="btn tonal" data-be="' + x.id + '">Bearbeiten</button><button type="button" class="btn text" id="qWeg' + x.id + '">Löschen</button></div></div>';
      }
      box.innerHTML = h + (r.l.length ? "" : "<p>Du hast noch kein Quiz.</p>") + '<p class="err" id="qErr" role="alert"></p>' +
        (r.l.length < r.max ? '<button type="button" class="btn big' + (r.l.length ? " tonal" : "") + '" id="qNeu">Neues Quiz</button>' : '<p class="muted">Mehr als ' + r.max + " Quizze gehen nicht, lösche erst eins.</p>") +
        '<p class="muted">Mit dem Moderationscode startest du ein Quiz auch an einem anderen Gerät, gib ihn deshalb nicht den Mitspielern. Ein Quiz wird gelöscht, wenn es sechs Monate niemand benutzt oder wenn dein Nickname gelöscht wird. ' + HIN + "</p>" +
        '<button type="button" class="btn text" id="qBack">Zurück</button>';
      on("qBack", function () { home(); }); on("qNeu", function () { bearbeiten(0, {}); });
      var sp = {};
      for (i = 0; i < r.l.length; i++) { loeschKnopf(r.l[i]); sp[r.l[i].id] = r.l[i].sperre; }
      [].forEach.call(box.querySelectorAll("[data-st],[data-be]"), function (b) {
        var id = b.getAttribute("data-st") || b.getAttribute("data-be");
        b.onclick = function () {
          if (b.getAttribute("data-st")) { starten({ id: id, token: ls("lb.token") }, "qErr"); return; }
          mein({ a: "lies", id: id }, function (e2, q) { if (e2) { $id("qErr").innerHTML = esc(e2); } else { bearbeiten(+id, q, sp[id]); } });
        };
      });
    });
  }
  function loeschKnopf(x) { sicher("qWeg" + x.id, "Wirklich löschen?", function () { mein({ a: "loesche", id: x.id }, function (e) { eigene(e || "„" + x.title + "“ ist gelöscht."); }); }); }
  function bearbeiten(id, q, sperre) {
    var klick = box.onclick;
    ed = w.QZED.open(box, q, {
      hin: HIN, oben: sperre ? nachricht(sperre) + '<p class="muted">' + gesperrt(sperre) + "</p>" : "",
      save: function (z, cb) {
        post({ a: "sichern", token: ls("lb.token"), id: id, q: JSON.stringify(z) }, function (e, r) { if (!e) { id = r.id; } cb(e); });
      },
      back: function () { box.onclick = klick; eigene(); }
    });
  }

  /* ---------- Quiz melden (nur Quizze von Besuchern); eigener Kasten, damit er beim Neuzeichnen stehen bleibt ---------- */
  function melden(c) {
    if (c === meldC) { return; }
    meldC = c; meldBox.innerHTML = c ? '<button type="button" class="btn text" id="mAuf">Quiz melden</button>' : "";
    on("mAuf", function () {
      meldBox.innerHTML = '<div class="card"><label for="mText">Was ist nicht in Ordnung?</label><textarea id="mText" rows="3" maxlength="300"></textarea><p class="muted">Die Meldung geht ohne Absender an den Betreiber dieser Seite.</p>' +
        '<div class="row"><button type="button" class="btn tonal" id="mGo">Melden</button><button type="button" class="btn text" id="mZu">Abbrechen</button></div><p class="err" id="mErr" role="alert"></p></div>';
      on("mZu", function () { meldC = ""; melden(c); });
      on("mGo", function () {
        post({ a: "melde", code: c, text: $id("mText").value }, function (e) {
          if (e) { if ($id("mErr")) { $id("mErr").innerHTML = esc(e); } return; }
          meldBox.innerHTML = '<p class="muted" role="status">Danke, die Meldung ist angekommen.</p>';
        });
      });
    });
  }

  /* ---------- Allein spielen: der Server schickt das ganze Quiz, ausgewertet wird nur hier ---------- */
  function soloAuf(r) {
    schluss();
    solo = { title: r.solo.title, q: r.solo.q.filter(function (f) { return !OHNE[f.t]; }), i: 0, ok: 0, teil: 0 };
    melden(r.fremd ? r.code : ""); soloFrage();
  }
  function soloFuss(text) { box.innerHTML += (text ? '<button type="button" class="btn big" id="sWeiter">' + text + "</button>" : "") + '<button type="button" class="btn text" id="sEnde">' + (solo.i < solo.q.length ? "Aufhören" : "Zur Startseite des Quiz") + "</button>"; on("sEnde", function () { home(); }); }
  function soloFrage() {
    v = { s: "frage", n: solo.i, von: solo.q.length, title: solo.title, f: solo.q[solo.i], me: { v: null } }; wahl = []; sendet = false;
    box.innerHTML = (solo.i ? "" : "<h2>" + esc(solo.title) + "</h2>") + kopf() + frageHtml(v.f); soloFuss(""); eingabe();
  }
  function zahl(s) {               // wie qz_zahl() auf dem Server
    s = s.replace(/[\s\u00a0]/g, "");
    if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) { s = s.replace(/\./g, ""); }
    s = s.replace(",", "."); return /^[+-]?\d{1,12}(\.\d{1,6})?$/.test(s) ? +s : null;
  }
  function soloAntwort(x) {
    var f = v.f, m = { v: x }, g;
    if (f.t === "zahl") {
      if ((m.v = zahl(x)) === null) { $id("qErr").innerHTML = "Gib eine Zahl ein."; return; }
      g = Math.abs(m.v - f.r); m.ok = g <= Math.abs(f.r) * 0.1 + 1e-9; m.txt = g < 1e-9 ? "Genau richtig!" : m.ok ? "Gut geschätzt!" : "Zu weit daneben";
    } else { m.ok = x.slice(0).sort().join() === f.r.join(); m.teil = m.ok ? 0 : gute(f, x) / f.r.length; }   // wie qz_anteil() auf dem Server
    if (m.ok) { solo.ok++; } else if (m.teil) { solo.teil++; }
    ton(m.ok || m.teil ? "punkt" : "aus"); v.s = "loesung"; v.me = m; solo.i++;
    box.innerHTML = kopf() + '<p class="frage">' + esc(f.q) + "</p>" + loesHtml(f, m); soloFuss(solo.i < solo.q.length ? "Weiter" : "Zum Ergebnis");
    on("sWeiter", solo.i < solo.q.length ? soloFrage : soloErgebnis);
    try { $id("sWeiter").focus(); } catch (e) {}
  }
  function soloErgebnis() {
    var z = false, i;
    for (i = 0; i < solo.q.length; i++) { if (solo.q[i].t === "zahl") { z = true; } }
    box.innerHTML = "<h2>" + esc(solo.title) + '</h2><div class="warte"><span>Richtig beantwortet</span><b class="gross">' + solo.ok + "</b><span>von " + solo.q.length + (solo.teil ? ", dazu " + solo.teil + " teilweise" : "") + "</span></div>" +
      '<p class="muted">' + (z ? "Eine Schätzung zählt, wenn sie höchstens 10 % daneben liegt. " : "") + "Deine Antworten haben dieses Gerät nicht verlassen.</p>"; soloFuss("Noch einmal");
    on("sWeiter", function () { solo.i = solo.ok = solo.teil = 0; soloFrage(); });
  }
  function amAbend() { try { return !!w.sessionStorage.getItem("ab.nr"); } catch (e) { return false; } }   // siehe assets/abend.js
  function mitmachen(c, name) {
    c = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 6) { home("Der Code hat 6 Zeichen."); return; }
    var alt = (ls("qz.me") || "").split(" ");
    if (alt[0] === c && alt[1] && name === undefined) { rein(c, alt[1], false); return; }   // war schon drin (Seite neu geladen, QR-Code noch einmal gescannt)
    post({ a: "join", code: c, name: name }, function (e, r) {
      if (r && r.solo) { soloAuf(r); return; }
      if (r && r.need === "name" && name === undefined && amAbend() && ls("ab.name")) { mitmachen(c, ls("ab.name")); return; }   // am Spieleabend unter dem Nickname, sonst zählen die Punkte nicht
      if (r && r.need === "name") { fragName(c, r.title, name === undefined ? "" : e, name); return; }
      if (e) { home(e); return; }
      ls("qz.me", r.code + " " + r.key); rein(r.code, r.key, false);
    });
  }
  function fragName(c, titel, msg, name) {
    box.innerHTML = "<h2>" + esc(titel) + '</h2><div class="card"><label for="qName">Unter welchem Namen machst du mit?</label><input type="text" id="qName" maxlength="16" autocomplete="nickname" value="' + esc(name || ls("lb.name") || "") + '">' +
      '<button type="button" class="btn big" id="qGo">Mitmachen</button><p class="err" id="qErr" role="alert">' + esc(msg) + '</p><p class="muted" style="margin:0">Alle im Quiz können den Namen sehen, ein Spitzname reicht. Name und Antworten werden mit dem Quiz gelöscht.</p></div>' +
      '<button type="button" class="btn text" id="qBack">Zurück</button>';
    function go() { mitmachen(c, trim($id("qName").value)); }
    on("qGo", go); enter("qName", go); on("qBack", function () { home(); });
    try { $id("qName").focus(); } catch (e) {}
  }

  /* ---------- Verbindung ---------- */
  function rein(c, k, h) { schluss(); code = c; key = k; host = h; box.innerHTML = '<p class="muted">Verbinde …</p>'; if (host) { beamAuf(); } uhr = setInterval(ticken, 200); poll(); }
  function schluss() {
    clearTimeout(timer); clearInterval(uhr); code = key = sig = lastS = ""; v = null; wahl = []; sendet = false; weg = fehl = 0; laeuft = false; solo = null; melden("");
    if (ed) { ed.close(); ed = null; }
    if (beam) { d.body.removeChild(beam); beam = null; d.documentElement.className = d.documentElement.className.replace(/ ?\bqz-an\b/, ""); d.onkeydown = null; w.removeEventListener("resize", groesse); }
  }
  function poll() {
    clearTimeout(timer);
    if (!code) { return; }
    if (laeuft) { timer = setTimeout(poll, 300); return; }
    laeuft = true;
    send({ a: "s" }, function () { laeuft = false; clearTimeout(timer); timer = setTimeout(poll, fehl ? 3000 : d.hidden && !host ? 5000 : host ? 1000 : v && v.s === "ende" ? 6000 : 1500); });
  }
  function send(p, cb) {
    var c = p.code = code; p.key = key;
    post(p, function (e, r, st) {
      if (code !== c) { return; }
      if (e) {
        if (st === 404 || st === 403) {
          if (!host && v && v.s === "ende") { clearTimeout(timer); code = ""; ls("qz.me", null); return; }   // Ergebnis stehen lassen
          ls(host ? "qz.host" : "qz.me", null); home(e, true); return;
        }
        fehl++; if (cb) { cb(e); } netz(); return;
      }
      fehl = 0; netz();
      if (r.s) { update(r); }
      if (cb) { cb(null, r); }
    });
  }
  function netz() { var e = $id("qNetz"); if (e) { e.innerHTML = fehl > 1 ? "Keine Verbindung, ich versuche es weiter …" : ""; } }
  function update(r) {
    if (v && r.no < v.no) { return; }                  // ältere Antwort, die später kam
    var neu = !v || r.no !== v.no, s, t = now();
    if (r.s === "frage") { tAuf = t + r.vor; tZu = r.rest == null ? 0 : tAuf + r.rest; }
    if (neu) { wahl = []; sendet = false; }
    s = r.no + "|" + (host ? r.s === "lobby" ? JSON.stringify(r.p) : "" : (r.me.v ? 1 : 0) + "|" + r.da * (r.s === "lobby" ? 1 : 0)) + "|" + (r.s === "frage" && r.vor > 0 ? 0 : 1);
    v = r;
    if (neu && lastS && r.s === "loesung") { if (host) { ton("bonus"); } else if (r.me.ok !== null && r.me.v !== null) { ton(r.me.ok || r.me.teil ? "punkt" : "aus"); } }
    if (neu && lastS && r.s === "ende" && r.mode === "wettbewerb" && host) { ton("sieg"); }
    lastS = r.s;
    if (s !== sig) { sig = s; if (host) { malBeam(); } else { malHandy(neu); } }
    ticken(); melden(r.fremd && !host ? code : "");
    if (host && r.sum && r.s === "frage") { malLive(); }
    var e = $id("qHat"); if (e && r.s === "frage") { e.innerHTML = hatText(); }
    e = $id("qDa"); if (e) { e.innerHTML = r.da + " dabei"; }
  }
  function hatText() { return v.hat + " von " + v.da + (v.hat === 1 && v.da === 1 ? " hat" : " haben") + " geantwortet"; }
  /* Uhr und Balken zwischen zwei Abfragen selbst weiterzählen */
  function ticken() {
    if (!v || v.s !== "frage") { return; }
    var t = now(), e = $id("qVor"), z = $id("qZeit"), b = $id("qBalken"), r;
    if (e) { if (t >= tAuf) { sig = ""; v.vor = 0; if (host) { malBeam(); } else { malHandy(true); } sig = v.no + "|" + (host ? "" : (v.me.v ? 1 : 0) + "|0") + "|1"; return; } e.innerHTML = Math.ceil((tAuf - t) / 1000); }
    if (tZu && z) { r = Math.max(0, tZu - Math.max(t, tAuf)); z.innerHTML = Math.ceil(r / 1000); if (b) { b.style.width = 100 * r / (v.f.s * 1000) + "%"; } }
  }
  function bild(f) { return f.img ? '<img class="bild" alt="Bild zur Frage" src="/datei/' + esc(f.img) + '">' : ""; }

  /* ---------- Teilnehmer ---------- */
  function kopf() { return '<div class="kopf"><b>' + (v.n >= 0 ? "Frage " + (v.n + 1) + " von " + v.von : esc(v.title)) + '</b><span class="zeit" id="qZeit"></span></div>'; }
  function fuss() { return '<p class="err" id="qNetz" role="status"></p><button type="button" class="btn text" id="qLeave">Quiz verlassen</button>'; }
  function platz() { return v.me.platz ? '<div class="warte"><span>Platz</span><b class="gross">' + v.me.platz + "</b><span>von " + v.me.alle + " · " + tsd(v.me.pts) + " Punkte</span></div>" : ""; }
  function frageHtml(f) {
    var h = '<p class="frage">' + esc(f.q) + "</p>" + bild(f), i;
    if (f.t === "zahl") {
      h += '<label for="qZahl">Deine Schätzung' + (f.u ? " in " + esc(f.u) : "") + '</label><input type="text" inputmode="decimal" id="qZahl" autocomplete="off" maxlength="20"><button type="button" class="btn big" id="qSend">Abschicken</button>';
    } else if (f.t === "wolke") {
      h += '<p class="muted">' + (f.k > 1 ? "Bis zu " + f.k + " Antworten" : "Eine Antwort") + ", kurz und ohne Namen. Alle sehen sie auf dem Bildschirm.</p>";
      for (i = 0; i < f.k; i++) { h += '<input type="text" class="qz-wort" maxlength="25" autocomplete="off" aria-label="Antwort ' + (i + 1) + '">'; }
      h += '<button type="button" class="btn big" id="qSend">Abschicken</button>';
    } else {
      if (f.multi) { h += '<p class="muted">Mehrere Antworten möglich' + (f.t !== "wahl" || solo || (v.tp && v.mode !== "wettbewerb") ? "." : v.tp ? ". Jede richtige bringt Teilpunkte." : ", nur alle richtigen zusammen zählen.") + "</p>"; }
      for (i = 0; i < f.o.length; i++) { h += '<button type="button" class="qz-aw qz-f' + i + '" data-i="' + i + '"' + (f.multi ? ' aria-pressed="false"' : "") + '><span class="nr">' + ABC.charAt(i) + '</span><span class="tx">' + esc(f.o[i]) + "</span></button>"; }
      if (f.multi) { h += '<button type="button" class="btn big" id="qSend">Abschicken</button>'; }
    }
    return h + '<p class="err" id="qErr" role="alert"></p>';
  }
  /* Auswahl mit mehreren richtigen: wie viele Kreuze stimmen */
  function gute(f, x) { return x.filter(function (i) { return f.r.indexOf(i) >= 0; }).length; }
  function loesHtml(f, m) {
    var h = "", x, g;
    if (OHNE[f.t]) { h += '<div class="warte"><b>' + (m.v === null ? "Keine Antwort" : "Danke!") + "</b><span>" + (m.v === null ? "Diesmal warst du nicht dabei." : "Du: " + esc(meine(f, m.v))) + "</span></div>"; }
    else {
      g = f.multi && m.v !== null && !m.ok && m.teil !== undefined ? gute(f, m.v) : 0;
      x = m.txt || (m.v === null ? "Keine Antwort" : m.ok ? "Richtig!" : m.teil ? "Teilweise richtig" : f.t === "zahl" ? "Daneben" : "Leider falsch");
      h += '<div class="warte ' + (m.v === null || (f.t === "zahl" && !m.ok) ? "" : m.ok ? "gut" : m.teil ? "teils" : "schlecht") + '"><b>' + x + "</b>" +
        (g ? "<span>" + g + " von " + f.r.length + " richtig" + (m.v.length > g ? ", " + (m.v.length - g) + " falsch" : "") + "</span><br>" : "") + (m.v !== null ? "<span>Du: " + esc(meine(f, m.v)) + "</span>" : "") + (m.plus ? "<br><span>+" + tsd(m.plus) + " Punkte</span>" : "") + "</div>" +
        (m.ok ? "" : "<p>Richtig: <b>" + esc(meine(f, f.r)) + "</b></p>");
    }
    if (f.e) { h += '<div class="card" style="white-space:pre-line">' + esc(f.e) + "</div>"; }
    return h;
  }
  function malHandy(neu) {
    var h = "", f = v.f, i, m = v.me;
    if (v.s === "lobby") {
      h = kopf() + '<div class="warte"><b>' + (m.name ? "Du bist dabei, " + esc(m.name) + "!" : "Du bist dabei!") + "</b><span>Schau auf den Bildschirm, gleich geht es los. " + v.da + (v.da === 1 ? " Person ist" : " Leute sind") + " da.</span></div>" +
        '<p class="muted">' + (v.mode === "schulung" ? "Du machst ohne Namen mit, und niemand sieht, was du antwortest." : "Schnelle richtige Antworten bringen mehr Punkte.") + " Alles wird mit dem Ende des Quiz gelöscht.</p>";
    } else if (v.s === "frage") {
      h = kopf();
      if (v.vor > 0) { h += '<p class="frage">' + esc(f.q) + '</p><div class="warte"><span>Gleich antworten</span><b class="gross" id="qVor"></b></div>'; }
      else if (m.v !== null) { h += '<p class="frage">' + esc(f.q) + '</p><div class="warte"><b>Antwort ist da</b><span>' + esc(meine(f, m.v)) + "</span></div>"; }
      else {
        h += (tZu ? '<div class="balken"><i id="qBalken"></i></div>' : "") + frageHtml(f);
      }
    } else if (v.s === "loesung") {
      h = kopf();
      h += loesHtml(f, m);
      if (m.platz) { h += '<p class="muted">Platz ' + m.platz + " von " + m.alle + " mit " + tsd(m.pts) + " Punkten</p>"; }
    } else if (v.s === "rang") { h = kopf() + platz(); }
    else {
      h = "<h2>" + esc(v.title) + "</h2>";
      if (v.top) { h += platz(); for (i = 0; i < v.top.length; i++) { h += '<div class="pl"><span>' + v.top[i].platz + '.</span><b>' + esc(v.top[i].name) + "</b><span>" + tsd(v.top[i].pts) + "</span></div>"; } }
      else { h += '<div class="warte"><b>Das war’s!</b><span>Danke fürs Mitmachen.</span></div>'; }
    }
    var a = d.activeElement, halt = a && a.id === "qZahl" && !neu ? a.value : null;
    box.innerHTML = h + fuss(); netz();
    if (halt !== null && $id("qZahl")) { $id("qZahl").value = halt; }
    if (v.s === "ende") { $id("qLeave").innerHTML = "Zur Startseite des Quiz"; on("qLeave", function () { if (code) { post({ a: "leave", code: code, key: key }, function () {}); } ls("qz.me", null); home(); }); }
    else { sicher("qLeave", "Wirklich verlassen?", function () { post({ a: "leave", code: code, key: key }, function () {}); ls("qz.me", null); home(); }); }
    eingabe();
    if (neu && w.navigator.vibrate && v.s === "frage" && !v.vor) { try { w.navigator.vibrate(80); } catch (e) {} }
  }
  function eingabe() {
    var l = box.querySelectorAll(".qz-wort"), i;
    function worte() { var x = [], k; for (k = 0; k < l.length; k++) { if (trim(l[k].value)) { x.push(trim(l[k].value)); } } antworte(x); }
    on("qSend", function () { if (l.length) { worte(); } else { antworte($id("qZahl") ? $id("qZahl").value : wahl); } });
    function taste(e, n) { e.onkeydown = function (ev) { ev = ev || w.event; if (ev.keyCode === 13) { if (ev.preventDefault) { ev.preventDefault(); } if (n) { n.focus(); } else { worte(); } } }; }
    for (i = 0; i < l.length; i++) { taste(l[i], l[i + 1]); }
    enter("qZahl", function () { antworte($id("qZahl").value); });
  }
  function meine(f, x) { if (f.t === "wolke") { return x.join(", "); } if (f.t === "zahl") { return num(x) + (f.u ? " " + f.u : ""); } return x.map(function (i) { return f.o[i]; }).join(", "); }
  box.onclick = function (ev) {
    var t = (ev || w.event).target || w.event.srcElement, i, k, b;
    while (t && t !== box && !(t.getAttribute && t.getAttribute("data-i"))) { t = t.parentNode; }
    if (!t || t === box || !v || v.s !== "frage" || sendet) { return; }
    i = +t.getAttribute("data-i");
    if (!v.f.multi) { antworte([i], t); return; }
    k = wahl.indexOf(i); if (k < 0) { wahl.push(i); } else { wahl.splice(k, 1); }
    b = wahl.indexOf(i) >= 0; t.className = t.className.replace(/ sel\b/, "") + (b ? " sel" : ""); t.setAttribute("aria-pressed", b ? "true" : "false");
  };
  function antworte(x, knopf) {
    if (sendet) { return; }
    if (typeof x !== "string" && !x.length) { $id("qErr").innerHTML = v.f.t === "wolke" ? "Schreib mindestens ein Wort." : "Wähle eine Antwort."; return; }
    if (solo) { soloAntwort(x); return; }
    var l = box.querySelectorAll(".qz-aw"), i, no = v.no;
    sendet = true;
    for (i = 0; i < l.length; i++) { l[i].disabled = true; if (l[i] !== knopf && l[i].className.indexOf(" sel") < 0) { l[i].className += " zu"; } }
    send({ a: "ans", no: no, v: JSON.stringify(x) }, function (e) {
      if (!e || !v || v.no !== no) { return; }
      sendet = false;                                   // nicht angekommen: noch einmal versuchen lassen
      for (i = 0; i < l.length; i++) { l[i].disabled = false; l[i].className = l[i].className.replace(/ zu\b/, ""); }
      if ($id("qErr")) { $id("qErr").innerHTML = esc(e); }
    });
  }

  /* ---------- Moderation und Beamer ---------- */
  function joinUrl() {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost";
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "?raum=" + code;
  }
  function withQr(cb) {
    if (w.qrcode) { cb(); return; }
    var s = d.createElement("script"); s.src = "../../assets/qrcode.js"; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }
  function groesse() { if (beam) { beam.style.fontSize = Math.max(14, Math.min(w.innerWidth / 60, w.innerHeight / 34)) + "px"; if ($id("qWolke") && v && v.sum && v.sum.wo) { wolke($id("qWolke"), v.sum.wo); } } }
  function beamAuf() {
    beam = d.createElement("div"); beam.className = "qz-beam"; beam.innerHTML = '<div class="mitte"><p>Verbinde …</p></div>';
    d.body.appendChild(beam); d.documentElement.className += " qz-an"; box.innerHTML = "";
    groesse(); w.addEventListener("resize", groesse);
    /* Leertaste, Pfeil rechts und Bild ab: weiter (so senden auch Presenter) */
    d.onkeydown = function (ev) {
      ev = ev || w.event; var k = ev.keyCode, t = ev.target;
      if ((k === 32 && !(t && t.tagName === "BUTTON")) || k === 39 || k === 34) { ev.preventDefault(); weiter(); }
    };
    beam.onclick = function (ev) {
      var t = (ev || w.event).target, id = t.getAttribute && t.getAttribute("data-weg"), wort = t.getAttribute && t.getAttribute("data-w");
      if (wort !== null && v && v.sum && v.sum.wo) { wortWeg(wort); return; }
      if (!id) { return; }
      if (weg === +id) { weg = 0; send({ a: "kick", who: id }); return; }
      weg = +id; sig = ""; malBeam();
      setTimeout(function () { if (weg === +id && v && v.s === "lobby") { weg = 0; malBeam(); } }, 4000);
    };
  }
  function weiter() {
    if (sendet || !v || v.s === "ende" || (v.s === "lobby" && !v.p.length) || (v.s === "frage" && now() < tAuf)) { return; }
    sendet = true; ton("klick");
    send({ a: "next", no: v.no }, function (e) { sendet = false; if (e) { sag(e); } });
  }
  function sag(t) { var e = $id("qInfo"); if (e) { e.innerHTML = esc(t); } }
  function vollbild() {
    var e = d.documentElement, an = d.fullscreenElement || d.webkitFullscreenElement || d.msFullscreenElement, f = an ? d.exitFullscreen || d.webkitExitFullscreen || d.msExitFullscreen : e.requestFullscreen || e.webkitRequestFullscreen || e.msRequestFullscreen, p;
    if (f) { p = f.call(an ? d : e); if (p && p["catch"]) { p["catch"](function () {}); } }
  }
  function prozent(n, von) { return von ? Math.round(100 * n / von) : 0; }
  function antwortenHtml(f, sum) {
    var h = '<div class="aws">', i, r, p;
    for (i = 0; i < f.o.length; i++) {
      r = f.r && f.r.indexOf(i) >= 0; p = sum ? prozent(sum.c[i], sum.n) : 0;
      h += '<div><div class="qz-aw qz-f' + i + (sum && f.r ? (r ? " richtig" : " falsch") : "") + '"><span class="nr">' + (sum && r ? "✓" : ABC.charAt(i)) + '</span><span class="tx">' + esc(f.o[i]) + "</span>" +
        (sum ? '<span class="pz">' + p + " %<small>" + sum.c[i] + '</small></span><i class="fuell" style="width:' + p + '%"></i>' : "") + "</div></div>";
    }
    return h + "</div>";
  }
  /* Wortwolke: Wörter bleiben an ihrem Platz in der Reihe, nur die Größe wächst. Die Schrift wird so klein, dass alles auf den Bildschirm passt. */
  function wolke(e, wo) {
    var max = 1, alt = {}, i, x, b, k, n = e.children, m = beam.querySelector(".mitte"), g = 1.7, viele = wo.length > 100;
    if (viele) { x = wo.slice(0).sort(function (a, c) { return c[1] - a[1]; })[99][1]; k = 0; wo = wo.filter(function (y) { return y[1] >= x && k++ < 100; }); }
    for (i = n.length - 1; i >= 0; i--) { b = n[i].getAttribute("data-wort"); if (b === null) { e.removeChild(n[i]); } else { alt["$" + b] = n[i]; } }
    if (!wo.length) { e.innerHTML = '<p>' + (v.s === "frage" ? "Noch keine Antworten" : "Keine Antworten") + "</p>"; return; }
    for (i = 0; i < wo.length; i++) { max = Math.max(max, wo[i][1]); }
    for (i = 0; i < wo.length; i++) {
      x = wo[i]; k = "$" + x[0].toLowerCase(); b = alt[k];
      if (!b) { b = d.createElement("button"); b.type = "button"; b.setAttribute("data-wort", x[0].toLowerCase()); }
      delete alt[k];
      b.className = "w" + farbe(k); b.title = x[1] + "-mal, anklicken zum Entfernen"; b.setAttribute("data-w", x[0]);
      if (b.textContent !== x[0]) { b.textContent = x[0]; }
      b.style.fontSize = (max < 2 ? 1.4 : 1 + 1.8 * Math.sqrt((x[1] - 1) / (max - 1))) + "em";
      if (e.children[i] !== b) { e.insertBefore(b, e.children[i] || null); }
    }
    for (k in alt) { if (Object.prototype.hasOwnProperty.call(alt, k)) { e.removeChild(alt[k]); } }
    if (viele) { b = d.createElement("p"); b.innerHTML = "Die 100 häufigsten, alle stehen in der CSV-Datei."; e.appendChild(b); }
    do { e.style.fontSize = g + "em"; g -= 0.1; } while (g > 0.5 && m.scrollHeight > m.clientHeight + 1);
  }
  function farbe(s) { var n = 0, i; for (i = 0; i < s.length; i++) { n = (n * 31 + s.charCodeAt(i)) % 9973; } return n % 6; }
  /* Ergebnis während der Frage: Balken und Wolke an Ort und Stelle nachführen */
  function malLive() {
    var e = $id("qWolke"), i, p, a, b;
    if (e) { wolke(e, v.sum.wo); return; }
    a = beam.querySelectorAll(".fuell"); b = beam.querySelectorAll(".pz");
    for (i = 0; i < a.length && i < v.sum.c.length; i++) { p = prozent(v.sum.c[i], v.sum.n); a[i].style.width = p + "%"; b[i].innerHTML = p + " %<small>" + v.sum.c[i] + "</small>"; }
  }
  function wortWeg(wort, zu) {
    send({ a: "wort", n: v.n, w: wort, zu: zu ? 1 : null }, function (e) {
      clearTimeout(wegZeit);
      if (e || !v || !v.sum || !v.sum.wo) { return; }
      if ($id("qWolke")) { wolke($id("qWolke"), v.sum.wo); }
      wegWort = zu ? "" : wort; malWeg();
      wegZeit = setTimeout(function () { wegWort = ""; malWeg(); }, 8000);
    });
  }
  function malWeg() {
    var e = $id("qWeg"); if (!e) { return; }
    e.innerHTML = wegWort ? "· „" + esc(wegWort) + '“ entfernt <button type="button" class="k leise" id="qZu">Rückgängig</button>' : "";
    on("qZu", function () { wortWeg(wegWort, true); });
  }
  function rangHtml(l, plus) {
    var h = "", i, x;
    for (i = 0; i < l.length; i++) { x = l[i]; h += '<div class="rg' + (!plus && x.platz < 3 ? " p" + x.platz : "") + '"><span>' + x.platz + ".</span><b>" + esc(x.name) + "</b>" + (plus && x.plus ? "<small>+" + tsd(x.plus) + "</small>" : "") + "<span>" + tsd(x.pts) + "</span></div>"; }
    return h;
  }
  function ergText(x) {
    if (!x.n) { return "keine Antwort"; }
    if (OHNE[x.t]) { return x.n + (x.n === 1 ? " Antwort" : " Antworten"); }
    return prozent(x.ok, x.n) + " % richtig";
  }
  function mitte(l) { var m = Math.floor(l.length / 2); return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2; }
  function malBeam() {
    var f = v.f, h = "", knopf = "Weiter", info = "", i, x, l;
    if (v.s === "lobby") {
      h = '<p class="frage">' + esc(v.title) + '</p><div class="mit"><span id="qQr"></span><div><p>QR-Code scannen oder auf</p><p><b>' + esc(joinUrl().replace(/^https?:\/\//, "").replace(/\/.*$/, "")) + '</b></p><p>diesen Code eingeben:</p><p class="cd">' + esc(code) + "</p></div></div>";
      if (v.mode === "wettbewerb") {
        h += '<div class="leute">';
        for (i = 0; i < v.p.length; i++) { x = v.p[i]; h += '<button type="button" data-weg="' + x.id + '" class="' + (weg === x.id ? "weg" : x.on ? "" : "fort") + '" title="Entfernen">' + esc(x.name) + (weg === x.id ? " entfernen?" : "") + "</button>"; }
        h += "</div>";
      }
      knopf = "Quiz starten"; info = v.p.length ? v.p.length + (v.p.length === 1 ? " Person ist" : " Leute sind") + " dabei" : "Warte auf die Ersten …";
    } else if (v.s === "frage") {
      h = '<p class="frage' + (f.q.length > 120 ? " lang" : "") + '">' + esc(f.q) + "</p>" + bild(f);
      if (v.vor > 0) { h += '<p class="vor" id="qVor"></p>'; }
      else {
        h += f.t === "wolke" ? (f.live ? '<div class="wolke" id="qWolke"></div>' : '<p class="loes">Schreibt eure Antworten!</p>') : f.t === "umfrage" && f.live ? antwortenHtml(f, v.sum) + (f.multi ? "<p>Mehrere Antworten möglich.</p>" : "") : f.t === "zahl" ? '<p class="loes">Schätzt' + (f.u ? " in " + esc(f.u) : "") + "!</p>" : antwortenHtml(f) + (f.multi ? "<p>Mehrere Antworten möglich.</p>" : "");
      }
      knopf = "Auflösen"; info = '<span id="qHat">' + hatText() + "</span>";
    } else if (v.s === "loesung") {
      h = '<p class="frage' + (f.q.length > 120 ? " lang" : "") + '">' + esc(f.q) + "</p>" + bild(f);
      if (f.t === "zahl") {
        l = v.sum.w;
        h += '<p class="loes">' + esc(meine(f, f.r)) + "</p>" + (l.length ? '<p style="text-align:center;margin-bottom:.8em">Eure Schätzungen: ' + (l.length > 1 ? "von " + num(l[0]) + " bis " + num(l[l.length - 1]) + ", in der Mitte " + num(mitte(l)) : num(l[0])) + "</p>" : "");
      } else { h += f.t === "wolke" ? '<div class="wolke" id="qWolke"></div>' : antwortenHtml(f, v.sum); }
      if (f.e) { h += '<p class="erkl">' + esc(f.e) + "</p>"; }
      info = v.sum.n ? (OHNE[f.t] ? v.sum.n + (v.sum.n === 1 ? " Antwort" : " Antworten") : v.sum.ok + " von " + v.sum.n + " richtig" + (v.sum.teil ? ", " + v.sum.teil + " teilweise" : "")) : "Niemand hat geantwortet";
      if (v.n >= v.von - 1) { knopf = "Zum Ergebnis"; }
    } else if (v.s === "rang") { h = '<p class="frage">Zwischenstand</p>' + rangHtml(v.top, true); knopf = "Nächste Frage"; }
    else {
      h = '<p class="frage">' + esc(v.title) + "</p>" + (v.top ? rangHtml(v.top, false) : "");
      if (v.erg.length) {
        h += "<table><tr><th>Frage</th><th>Ergebnis</th></tr>";
        for (i = 0; i < v.erg.length; i++) { h += "<tr><td>" + (v.erg[i].i + 1) + ". " + esc(v.erg[i].q) + "</td><td>" + ergText(v.erg[i]) + "</td></tr>"; }
        h += "</table>";
      }
      info = "Beenden löscht Namen und Antworten.";
    }
    beam.innerHTML = '<div class="oben"><b class="ti">' + esc(v.title) + "</b>" + (v.n >= 0 && v.s !== "ende" ? "<span>Frage " + (v.n + 1) + " von " + v.von + "</span>" : "") + (v.s === "frage" && tZu ? '<span id="qZeit" style="font-weight:800;font-size:1.3em"></span>' : "") +
      (v.s === "lobby" || v.s === "ende" ? "" : '<span class="cd">' + esc(code) + "</span>") + '<span id="qDa">' + v.da + ' dabei</span></div>' + (v.s === "frage" && tZu ? '<div class="balken"><i id="qBalken"></i></div>' : "") + '<div class="mitte"><div class="innen">' + h + '</div></div><div class="unten"><span class="info"><span id="qInfo">' + info + '</span> <span id="qWeg" role="status"></span> <span id="qNetz" role="status"></span></span>' +
      '<button type="button" class="k leise" id="qVoll">Vollbild</button>' + (v.s === "ende" ? '<button type="button" class="k leise" id="qCsv">Ergebnis als CSV</button>' : "") + '<button type="button" class="k leise" id="qStop">Beenden</button>' +
      (v.s === "ende" ? "" : '<button type="button" class="k" id="qWeiter"' + ((v.s === "lobby" && !v.p.length) || (v.s === "frage" && v.vor > 0) ? " disabled" : "") + ">" + knopf + "</button>") + "</div>";
    if ($id("qWolke")) { wolke($id("qWolke"), (v.sum && v.sum.wo) || []); malWeg(); } else { wegWort = ""; }
    on("qWeiter", weiter); on("qVoll", vollbild); on("qCsv", csv);
    if (v.s === "ende") { sicher("qStop", "Alles löschen?", function () { send({ a: "close" }, function (e) { if (!e) { ls("qz.host", null); if (d.fullscreenElement) { vollbild(); } home(); } }); }); }
    else if (v.s === "lobby") { sicher("qStop", "Wirklich beenden?", function () { send({ a: "close" }, function (e) { if (!e) { ls("qz.host", null); home(); } }); }); }
    else { sicher("qStop", "Zum Ergebnis springen?", function () { send({ a: "stop" }); }); }
    if (v.s === "lobby") {
      withQr(function () { try { var q = w.qrcode(0, "M"); q.addData(joinUrl()); q.make(); $id("qQr").innerHTML = '<img class="qr" alt="QR-Code zum Mitmachen" src="' + q.createDataURL(6, 2) + '">'; } catch (e) {} });
    }
    ticken();
  }
  /* nur Summen, keine Namen; für Excel mit Semikolon und BOM */
  function csv() {
    var z = [["Nr.", "Frage", "Antwort", "Richtig", "Stimmen", "Prozent"]], i, k, l, x, t, a, b, n = "quiz-ergebnis.csv";
    for (i = 0; i < v.erg.length; i++) {
      x = v.erg[i];
      if (x.t === "zahl") { z.push([x.i + 1, x.q, num(x.r) + (x.u ? " " + x.u : ""), "ja", x.ok, prozent(x.ok, x.n)]); for (k = 0; k < x.w.length; k++) { z.push([x.i + 1, x.q, "Schätzung: " + num(x.w[k]), "", 1, ""]); } }
      else if (x.t === "wolke") { l = x.wo.slice(0).sort(function (p, q) { return q[1] - p[1]; }); for (k = 0; k < l.length; k++) { z.push([x.i + 1, x.q, l[k][0], "", l[k][1], prozent(l[k][1], x.n)]); } }
      else { for (k = 0; k < x.o.length; k++) { z.push([x.i + 1, x.q, x.o[k], x.r ? (x.r.indexOf(k) >= 0 ? "ja" : "nein") : "", x.c[k], prozent(x.c[k], x.n)]); } }
    }
    t = "\ufeff" + z.map(function (r) { return r.map(function (c) { c = String(c).replace(/\s+/g, " "); if (/^[=+\-@]/.test(c) && !/^-?[\d,]+$/.test(c)) { c = "'" + c; } return '"' + c.replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n");
    b = new w.Blob([t], { type: "text/csv;charset=utf-8" });
    if (w.navigator.msSaveBlob) { w.navigator.msSaveBlob(b, n); return; }
    a = d.createElement("a"); a.href = w.URL.createObjectURL(b); a.download = n; d.body.appendChild(a); a.click(); d.body.removeChild(a);
    setTimeout(function () { w.URL.revokeObjectURL(a.href); }, 2000);
  }

  /* ---------- Los ---------- */
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), a;
    if (!server) { home(); return; }
    if (m) {
      if (w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
      mitmachen(m[1]); return;
    }
    a = (ls("qz.host") || "").split(" "); if (a[1]) { rein(a[0], a[1], true); return; }
    a = (ls("qz.me") || "").split(" "); if (a[1]) { rein(a[0], a[1], false); return; }
    home();
  })();
})(window, document);
