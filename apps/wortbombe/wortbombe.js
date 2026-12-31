/* edding – Wortbombe (Wunsch vom 31.12.2026). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/wortbombe/). Braucht design.js, common.js, blockieren.js, offen.js, folgen.js und stil.css.

   Eine Buchstabenfolge steht auf der Bombe. Wer sie hat, nennt ein Wort, in dem die Folge vorkommt, und gibt sie damit weiter. Bei wem sie hochgeht, der verliert ein Leben.
   Zwei Spielarten:
     jeder am eigenen Gerät – Server /api/wortbombe.php, er prüft die Wörter und verrät nie, wie lange die Zündschnur noch brennt.
     ein Gerät zum Herumreichen – Lokal, ohne Server und ohne Internet: Das Wort wird laut gesagt, geprüft wird nichts. Lokal liefert dieselbe Ansicht v. */
(function (w, d) {
  "use strict";
  var API = "/api/wortbombe.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", FOLGEN = w.WORTBOMBE_FOLGEN, MAX = 10;
  var ZUNDER = { kurz: [10, 25], mittel: [15, 45], lang: [30, 75] }, REST = 5;                      // Sekunden, wie in wortbombe.php
  var STUFE = { leicht: "Leicht", mittel: "Mittel", schwer: "Schwer" };
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var box = d.getElementById("wb"), v = null, lokal = false, code = "", key = "", timer = 0, busy = false, sig = "", cfgTimer = 0, chatId = 0, chat = [], neues = false, sendet = false, meldung = "", tickt = 0;
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code || !!(lokal && v && v.status === "running"); } };

  /* ---------- Hilfen ---------- */
  function $id(id) { return d.getElementById(id); }
  function ls(k, val) {
    try {
      if (val === undefined) { return w.localStorage.getItem(k); }
      if (val === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, val); }
    } catch (e) {}
    return null;
  }
  function lsJson(k) { try { return JSON.parse(ls(k) || "null"); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function trim(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").replace(/^ | $/g, ""); }
  function post(url, params, cb) {
    var x = new XMLHttpRequest(), body = [], k;
    for (k in params) { if (Object.prototype.hasOwnProperty.call(params, k) && params[k] != null) { body.push(k + "=" + encodeURIComponent(params[k])); } }
    x.open("POST", url, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 8000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var data = null;
      try { data = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && data) { cb(null, data, 200); }
      else { cb((data && data.error) || (x.status === 429 ? "Kurz warten …" : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status, data); }
    };
    x.send(body.join("&"));
  }
  function tok(p) { p.token = ls("lb.token") || ""; return p; }
  function on(id, fn) { var e = $id(id); if (e) { e.onclick = fn; } }
  function enterKey(id, fn) { var e = $id(id); if (e) { e.onkeydown = function (ev) { if (ev.keyCode === 13) { ev.preventDefault(); fn(); } }; } }
  function mitAttr(e, attr, bis) { var t = e.target; while (t && t !== bis && !(t.getAttribute && t.getAttribute(attr) !== null)) { t = t.parentNode; } return t && t !== bis ? t : null; }
  /* nur schreiben, wenn sich etwas ändert: sonst geht beim Abfragen der Fokus oder ein gerade gedrückter Knopf verloren */
  function setz(id, h) { var e = $id(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } }
  function ton(n) { if (w.SND) { w.SND.play(n); } }
  function vib(p) { if (w.navigator.vibrate) { try { w.navigator.vibrate(p); } catch (e) {} } }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }
  function opt(val, cur, text) { return '<option value="' + val + '"' + (String(val) === String(cur) ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function neuZeichnen(fn) { var a = d.activeElement, id = a && a.id; fn(); if (id && d.activeElement !== a && (a = $id(id))) { try { a.focus(); } catch (e) {} } }
  /* Bildschirm während des Spiels anlassen, wo der Browser es kann */
  var schloss = null, will = false;
  function wach(an) {
    will = an;
    if (!an) { if (schloss) { try { schloss.release(); } catch (e) {} } schloss = null; return; }
    if (schloss || !w.navigator.wakeLock || d.hidden) { return; }
    schloss = "wartet";
    w.navigator.wakeLock.request("screen").then(function (s) {
      if (!will) { s.release(); schloss = null; return; }
      schloss = s; s.addEventListener("release", function () { if (schloss === s) { schloss = null; } });
    }, function () { schloss = "nein"; });
  }
  (function () {
    if (w.UI && w.UI.css) {
      w.UI.css(function (c) {
        return ".wb .pl{background:" + c.sf2 + "}.wb-tg,.wb-satz,.wb-sp{background:" + c.acs + "}.wb .err{color:" + c.err + "}.wb .code{color:" + c.link + "}" +
          ".wb .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.wb .dot.off{background:" + c.mu + "}" +
          ".wb-satz.ich{background:" + c.ac + ";color:" + c.onac + "}.wb-sp.an{outline:3px solid " + c.act + "}.wb-letzt mark{color:" + c.act + "}" +
          ".wb input[type=text],.wb select{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.wb #gWort{border:2px solid " + c.act + "}";
      });
    }
    box.className = "wb";
  })();

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); wach(false); code = key = ""; v = null; lokal = false; ls("wb.game", null); box.onclick = null;
    var h = '<h2>Wortbombe</h2><p class="muted">Auf der Bombe steht eine Buchstabenfolge, zum Beispiel „SCH“. Nenn ein Wort, in dem sie vorkommt, dann geht die Bombe weiter. Bei wem sie hochgeht, der verliert ein Leben. Wer zuletzt übrig ist, gewinnt.</p>';
    if (server) {
      h += '<button type="button" class="btn big" id="hNeu">Runde erstellen</button>' +
        '<div class="row"><input type="text" class="grow" id="hCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="hJoin">Beitreten</button></div><div id="hOffen"></div>';
    } else { h += '<p class="muted">Mit mehreren Geräten geht es nur auf dem edding-Server (edding.sytes.net).</p>'; }
    box.innerHTML = h + '<button type="button" class="btn tonal big" id="hLokal">Auf einem Gerät spielen</button><p class="err" id="err">' + esc(msg || "") + "</p>";
    on("hNeu", function () { needName(function () { post(API, tok({ a: "create", cfg: JSON.stringify(cfgLesen()) }), function (e, r) { if (e) { home(e); return; } enter(r); }); }); });
    on("hJoin", function () { join($id("hCode").value); });
    enterKey("hCode", function () { join($id("hCode").value); });
    on("hLokal", function () { Lokal.auf(); });
    if (w.OFFEN && server) { w.OFFEN.liste($id("hOffen"), "wortbombe", offenJoin); }
  }
  function err(m) { var e = $id("err"); if (e) { e.innerHTML = esc(m); } else if (m) { toastMsg(m); } }
  function join(c) {
    c = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 6) { err("Der Code hat 6 Zeichen."); return; }
    needName(function () { joinGo(c, false); });
  }
  function offenJoin(id) { needName(function () { joinGo(null, false, id); }); }   // aus „Offene Runden“ (offen.js)
  function joinGo(c, ok, offen) {
    post(API, tok({ a: "join", code: c, offen: offen, ok: ok ? 1 : null }), function (e, r, status, x) {
      if (x && x.blocked && w.BL) { w.BL.join(x.blocked, function (y) { if (y) { joinGo(c, true); } else { home(); } }); return; }
      if (e) { home(e); return; }
      enter(r);
    });
  }
  function needName(next) {
    if (ls("lb.token")) { next(); return; }
    post(LB, tok({ a: "me" }), function (e, r) {
      if (r && r.token) { ls("lb.token", r.token); ls("lb.name", r.name); next(); return; }
      box.innerHTML = '<h2>Nickname</h2><p>Unter diesem Namen spielst du. Er gilt auch für die Ranglisten.</p>' +
        '<input type="text" id="nName" maxlength="15" placeholder="Nickname" aria-label="Nickname" autocomplete="nickname"><button type="button" class="btn big" id="nGo">Festlegen</button>' +
        '<p class="muted">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen:</p>' +
        '<div class="row"><input type="text" id="nLink" maxlength="9" placeholder="Code" aria-label="Übertragungscode" style="max-width:160px;margin:0 3px 6px"><button type="button" class="btn tonal" id="nLinkGo">Übernehmen</button></div>' +
        '<button type="button" class="btn text" id="nBack">Zurück</button><p class="err" id="err"></p>';
      function got(e2, r2) { if (e2) { err(e2); return; } ls("lb.token", r2.token); ls("lb.name", r2.name); next(); }
      function neu() { post(LB, tok({ a: "register", name: trim($id("nName").value) }), got); }
      on("nBack", function () { home(); }); on("nGo", neu); enterKey("nName", neu);
      on("nLinkGo", function () { post(LB, tok({ a: "claim", code: String($id("nLink").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") }), got); });
    });
  }

  /* ---------- Blockierte Personen (wie beim Werwolf) ---------- */
  var frage = null, frageId = 0;
  function blocked(pid) { return !!(v && v.blk && v.blk.indexOf(pid) >= 0); }
  function dots(pid, name) { return w.BL && v.blk && pid && pid !== v.my ? w.BL.btn("data-bl", pid + "|" + name, name) : ""; }
  function blToggle(val) {
    var i = val.indexOf("|"), pid = +val.slice(0, i);
    w.BL.toggle(pid, val.slice(i + 1), blocked(pid), function () { if (v) { send({ a: "blk" }); } });
  }
  function frageZu() { if (frage) { frage.close(); } frage = null; frageId = 0; }
  function fragen(r) {
    var x = w.BL && r.status === "lobby" && r.ask ? r.ask[0] : null, my = code;
    if (!x) { frageZu(); return; }
    if (x.id === frageId) { return; }
    frageZu(); frageId = x.id;
    frage = w.BL.ask({
      title: x.name + " ist blockiert", text: x.name + (r.host ? " möchte deiner Runde beitreten. Wirklich zusammen spielen?" : " ist auch in dieser Runde. Möchtest du bleiben?"),
      yes: r.host ? "Zulassen" : "Bleiben", no: r.host ? "Nein" : "Runde verlassen",
      done: function (y) {
        frage = null;
        if (code !== my) { return; }
        if (!y && !r.host) { leave(); return; }
        send({ a: y ? "allow" : "deny", who: x.id }, function () { frageId = 0; });
      }
    });
  }

  /* ---------- Verbindung ---------- */
  function enter(r) {
    code = r.code; key = r.key; lokal = false; ls("wb.game", code); v = null; sig = meldung = ""; chatId = 0; chat = []; sendet = false;
    box.innerHTML = '<p class="muted">Verbinde …</p>'; poll();
  }
  function leave() { post(API, { a: "leave", code: code, key: key }, function () { home(); }); }
  function stop() { clearTimeout(timer); timer = 0; }
  function poll() {
    stop();
    if (!code) { return; }
    if (busy) { timer = setTimeout(poll, 300); return; }
    busy = true;
    var my = code;
    post(API, { a: "s", code: code, key: key, c: chatId }, function (e, r, status) {
      busy = false;
      if (code !== my) { return; }
      if (e) {
        if (status === 404 || status === 403) { home(e); return; }
        timer = setTimeout(poll, 3000); return;
      }
      update(r);
      timer = setTimeout(poll, d.hidden ? 4000 : v.phase === "lauf" || v.phase === "los" ? 800 : 1300);
    });
  }
  /* Ein Zug im Spiel: an den Server oder an Lokal */
  function send(params, cb) {
    if (lokal) { Lokal.tu(params); return; }
    var my = code;
    params.code = code; params.key = key; params.c = chatId;
    post(API, params, function (e, r) {
      if (code !== my) { return; }
      if (e) { toastMsg(e); if (cb) { cb(e); } return; }
      update(r); if (cb) { cb(null, r); }
    });
  }
  function update(r) {
    if (r.chat && !lokal) { r.chat.forEach(function (m) { if (m.id > chatId) { chat.push(m); chatId = m.id; neues = true; } }); }
    if (v && !lokal && r.ver < v.ver) { return; }               // ältere Antwort, die später kam
    var vor = v, neu = !vor || vor.status !== r.status || vor.no !== r.no, s = r.ver + "|" + r.blk + "|" + chatId + "|" + (r.p || r.members).map(function (p) { return p.on ? 1 : 0; }).join("");
    if (vor && vor.status !== "lobby" && r.status === "lobby") { chat = []; neues = false; }
    v = r;
    if (neu) { meldung = ""; }
    if (vor && neu) { toene(vor); }
    wach(r.status === "running");
    if (!lokal) { fragen(r); }
    if (r.status === "lobby") {
      if (s !== sig) { if (!neu && tippt()) { s = ""; } else { neuZeichnen(drawLobby); } }
    } else if (s !== sig || neu || lokal) { draw(neu, !vor || vor.status !== r.status); }
    sig = s;
  }
  /* In der Lobby nichts neu zeichnen, während man in den Einstellungen tippt */
  function tippt() { var a = d.activeElement; return a && box.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }
  function ichDran() { return !!v && !lokal && v.phase === "lauf" && v.dran === v.i; }
  function toene(vor) {
    if (v.phase === "knall") { tickt = 0; ton("explosion"); vib(lokal || v.knall.i === v.i ? [400, 100, 400] : 80); return; }
    if (v.phase === "lauf") { if (ichDran()) { ton("dran"); vib([100, 60, 100]); } else if (vor.phase === "lauf") { ton("klick"); } tickt = +new Date() + 900; }
    if (v.status === "done" && vor.status === "running" && v.sieger != null && w.SND) { w.SND.end(lokal || v.i === v.sieger); }
  }
  /* Ticken: immer gleich schnell, sonst verriete es, wie lange noch bleibt */
  setInterval(function () {
    if (!v || v.phase !== "lauf") { return; }
    if (lokal) { Lokal.um(); if (!v || v.phase !== "lauf") { return; } }
    if (+new Date() >= tickt) { tickt = +new Date() + 900; ton("sekunde"); }
  }, 100);

  /* ---------- Einstellungen: {leben, zunder, stufe, zus}, gemerkt in „wb.cfg“ ---------- */
  function cfgLesen() {
    var c = lsJson("wb.cfg") || {};
    return { leben: Math.max(1, Math.min(5, +c.leben || 3)), zunder: ZUNDER.hasOwnProperty(c.zunder) ? c.zunder : "mittel", stufe: STUFE.hasOwnProperty(c.stufe) ? c.stufe : "leicht", zus: c.zus !== false };
  }
  function lebenText(n) { return n + " Leben"; }
  function cfgHtml(c) {
    var i, h = '<div class="card"><label for="cStufe">Buchstabenfolgen</label><select id="cStufe">' + opt("leicht", c.stufe, "Leicht – häufige wie SCH oder EIN") + opt("mittel", c.stufe, "Mittel – zum Beispiel ACK oder QU") + opt("schwer", c.stufe, "Schwer – zum Beispiel APF oder HZ") +
      '</select><label for="cZunder">Zündschnur</label><select id="cZunder">' + opt("kurz", c.zunder, "Kurz – 10 bis 25 Sekunden") + opt("mittel", c.zunder, "Mittel – 15 bis 45 Sekunden") + opt("lang", c.zunder, "Lang – 30 bis 75 Sekunden") + '</select><label for="cLeben">Leben</label><select id="cLeben">';
    for (i = 1; i <= 5; i++) { h += opt(i, c.leben, String(i)); }
    return h + "</select>" + (lokal ? "" : '<label class="ck"><input type="checkbox" id="cZus"' + (c.zus ? " checked" : "") + ">Zusammengesetzte Wörter erlauben</label><p class=\"muted\" style=\"margin:0\">Dann zählen auch zwei bekannte Hauptwörter hintereinander, zum Beispiel „Lampenpizza“.</p>") + "</div>";
  }
  function cfgBinden(c, save) {
    function wahl(id, k) { var e = $id(id); if (e) { e.onchange = function () { c[k] = e.type === "checkbox" ? e.checked : k === "leben" ? +e.value : e.value; ls("wb.cfg", JSON.stringify({ leben: c.leben, zunder: c.zunder, stufe: c.stufe, zus: c.zus })); save(); }; } }
    wahl("cStufe", "stufe"); wahl("cZunder", "zunder"); wahl("cLeben", "leben"); wahl("cZus", "zus");
  }
  function cfgText(c) {
    return "<p><b>" + STUFE[c.stufe] + "e Buchstabenfolgen</b> · " + lebenText(c.leben) + "</p><p>Zündschnur " + ZUNDER[c.zunder][0] + " bis " + ZUNDER[c.zunder][1] + " Sekunden · Zusammengesetzte Wörter " + (c.zus ? "zählen" : "nur, wenn sie in der Liste stehen") + "</p>";
  }

  /* ---------- Lobby ---------- */
  function joinUrl() {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost";
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "?raum=" + v.code;
  }
  function withQr(cb) {
    if (w.qrcode) { cb(); return; }
    var s = d.createElement("script"); s.src = "../../assets/qrcode.js"; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }
  function drawLobby() {
    var c = v.cfg, n = v.members.length, h, nc;
    h = '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + '</h3><p class="muted">Mitspieler öffnen Wortbombe, tippen auf „Beitreten“ und geben den Code ein. Oder sie scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="lQr"></span><button type="button" class="btn tonal" id="lCopy" style="margin-top:8px">Link kopieren</button></div><h3>Mitspieler (' + n + ")</h3>" +
      v.members.map(function (m) {
        return '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + (blocked(m.pid) ? '<span class="wb-tg">blockiert</span>' : "") + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" + (m.host ? '<span class="wb-tg">Gastgeber</span>' : "") +
          (v.host && !m.host ? '<button type="button" class="btn text" data-kick="' + m.pid + '" aria-label="' + esc(m.name) + ' entfernen">entfernen</button>' : "") + dots(m.pid, m.name) + "</div>";
      }).join("") + (w.OFFEN ? w.OFFEN.schalter(v, v.host, c.mode) : "") + "<h3>Einstellungen</h3>";
    if (v.host) {
      nc = { leben: c.leben, zunder: c.zunder, stufe: c.stufe, zus: c.zus };
      h += cfgHtml(nc) + '<button type="button" class="btn big" id="lStart"' + (n < 2 ? " disabled" : "") + ">Spiel starten</button>" + (n < 2 ? '<p class="muted">Es braucht mindestens 2 Mitspieler.</p>' : "");
    } else { h += '<div class="card">' + cfgText(c) + '<p class="muted" style="margin:0">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>"; }
    box.innerHTML = h + '<p class="err" id="err"></p><button type="button" class="btn text" id="lWeg">Runde verlassen</button>';
    withQr(function () {
      try { var qr = w.qrcode(0, "M"), el = $id("lQr"); qr.addData(joinUrl()); qr.make(); if (el) { el.innerHTML = '<img class="qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">'; } } catch (e) {}
    });
    on("lCopy", function () { var u = joinUrl(); if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(function () { toastMsg("Link kopiert"); }, function () { w.prompt("Link:", u); }); } else { w.prompt("Link:", u); } });
    on("lWeg", function () { if (w.confirm("Runde verlassen?")) { leave(); } });
    if (w.OFFEN) { w.OFFEN.bind(box, function (an) { send({ a: "offen", an: an }); }); }
    box.onclick = function (e) {
      var t = mitAttr(e, "data-bl", box);
      if (t) { blToggle(t.getAttribute("data-bl")); return; }
      if ((t = mitAttr(e, "data-kick", box))) { send({ a: "kick", who: t.getAttribute("data-kick") }); }
    };
    if (!v.host) { return; }
    function save(cb) {
      clearTimeout(cfgTimer); cfgTimer = 0;
      var my = code;
      post(API, { a: "cfg", code: code, key: key, c: chatId, cfg: JSON.stringify(nc) }, function (e, r) {
        if (code !== my) { return; }
        if (e) { err(e); return; }
        if (typeof cb === "function") { v = r; cb(); return; }
        if (cfgTimer) { return; }                              // schon wieder geändert: die nächste Antwort abwarten
        update(r);
      });
    }
    cfgBinden(nc, function () { clearTimeout(cfgTimer); cfgTimer = setTimeout(save, 400); });
    on("lStart", function () { save(function () { send({ a: "start" }); }); });
  }

  /* ---------- Spiel, mit eigenem Gerät und auf einem Gerät ----------
     Feste Bereiche, jeder wird nur neu geschrieben, wenn er sich ändert (setz). Das Eingabefeld bleibt die ganze Zeit stehen, auch wenn andere dran sind:
     So bleibt die Tastatur am Handy offen, und man kann sofort lostippen. Deshalb steht es auch oben, gleich unter der Bombe. */
  var KNALL = '<svg viewBox="0 0 200 200" aria-hidden="true"><path fill="#f59e0b" d="M100 6l17 41 38-26-9 45 46-1-32 33 34 29-46 4 14 44-40-24-15 43-21-41-37 28 9-46-46 4 31-35L9 74l46-5-15-44 40 24z"/><path fill="#dc2626" d="M100 48l10 27 25-14-7 28 28 3-21 18 19 20-28 1 5 28-23-17-12 26-11-26-24 17 6-28-28 0 20-20-20-18 28-4-6-27 24 14z"/><path fill="#fde047" d="M100 80l7 14 15-4-6 14 12 9-15 3-1 16-12-10-12 10-1-16-15-3 12-9-6-14 15 4z"/></svg>';
  function bombe(text, an) {
    return '<div class="wb-bombe' + (an ? " an" : "") + '"><svg viewBox="0 0 200 200" aria-hidden="true"><path d="M132 52q8-26 30-22t22-16" fill="none" stroke="#a16207" stroke-width="6" stroke-linecap="round"/><rect x="112" y="42" width="36" height="24" rx="5" transform="rotate(32 130 54)" fill="#4b5563"/>' +
      '<circle cx="92" cy="116" r="76" fill="#1f2937" stroke="#6b7280" stroke-width="3"/><path d="M42 92q10-28 38-36" fill="none" stroke="#9ca3af" stroke-width="8" stroke-linecap="round" opacity=".6"/>' +
      (an ? '<g class="funke"><path fill="#f59e0b" d="M184-6l5 13 13-5-7 12 11 8-14 1 2 14-10-10-10 10 2-14-14-1 11-8-7-12 13 5z"/><circle cx="184" cy="15" r="5" fill="#fef08a"/></g>' : "") + '</svg><b class="l' + text.length + '">' + esc(text) + "</b></div>";
  }
  function pname(i) { return esc(v.p[i].name); }
  function draw(neu, oben) {
    var f, e, ich = ichDran(), spielt = !lokal && v.status === "running" && v.i >= 0 && !v.p[v.i].weg && v.p[v.i].leben > 0;
    if (!$id("gSatz")) {
      box.innerHTML = '<div id="gSatz" aria-live="polite"></div><div id="gMitte"></div><div id="gEin"></div><p class="err" id="gMeld" role="status"></p><div id="gLetzt"></div><div id="gLeute"></div><div id="gKnopf"></div><div id="gChat"></div><div id="gSay"></div><div id="gUnten"></div>'; box.onclick = klick;
    }
    f = { bereit: bereit, los: los, lauf: lauf, knall: knall, ende: ende }[v.phase]();
    setz("gSatz", f.satz); setz("gMitte", f.mitte || ""); setz("gLetzt", f.letzt || ""); setz("gLeute", f.leute || leute()); setz("gKnopf", f.knopf || ""); setz("gMeld", esc(meldung));
    setz("gEin", spielt ? '<form class="wb-ein" id="gForm" action="#"><input type="text" id="gWort" maxlength="40" aria-label="Dein Wort" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button type="submit" class="btn" id="gLeg">Weiter</button></form>' : "");
    e = $id("gWort");
    if (e) {
      e.placeholder = ich ? "Wort mit " + v.folge : "Gleich wieder du";
      $id("gLeg").disabled = !ich;
      $id("gForm").onsubmit = legen;
      if (neu && ich) { e.value = ""; if (!($id("gMsg") && d.activeElement === $id("gMsg") && $id("gMsg").value)) { try { e.focus({ preventScroll: true }); } catch (x) {} } }
    }
    drawChat();
    setz("gUnten", v.status !== "running" ? "" : lokal ? '<button type="button" class="btn text" data-los="ende">Spiel abbrechen</button>' :
      '<button type="button" class="btn text" data-los="leave">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" data-los="ende">Spiel für alle beenden</button>' : ""));
    if (oben) { w.scrollTo(0, 0); }
  }
  function satz(t, sub, ich) { return '<div class="wb-satz' + (ich ? " ich" : "") + '"><b>' + t + "</b>" + (sub ? "<span>" + sub + "</span>" : "") + "</div>"; }
  function herzen(p) { var i, h = ""; for (i = 0; i < p.leben; i++) { h += "♥"; } return h; }
  function leute() {
    var an = v.phase === "lauf" || v.phase === "los" || v.phase === "bereit" ? v.dran : -1;
    return '<div class="wb-leute">' + v.p.map(function (p, i) {
      var raus = p.weg || !p.leben;
      return '<div class="wb-sp' + (i === an ? " an" : "") + (raus ? " raus" : "") + '"><span>' + esc(p.name) + '</span><i aria-label="' + (p.weg ? "gegangen" : raus ? "ausgeschieden" : lebenText(p.leben)) + '">' + (p.weg ? "gegangen" : raus ? "raus" : herzen(p)) + (!lokal && !raus && !p.on ? " · abwesend" : "") + "</i></div>";
    }).join("") + "</div>";
  }
  function los() { return { satz: satz("Gleich geht es los", (v.dran === v.i ? "Du fängst" : pname(v.dran) + " fängt") + " an."), mitte: bombe("?", false) }; }
  function bereit() { return { satz: satz(pname(v.dran) + " fängt an", "Nimm das Gerät. Sag ein Wort mit der Buchstabenfolge laut, tipp auf „Weiter“ und gib es weiter."), mitte: bombe("?", false), knopf: '<button type="button" class="btn big" data-tu="los">Bombe anzünden</button>' }; }
  function lauf() {
    var l = v.last, ich = ichDran(), i, t = "";
    if (l) {
      i = l.wort.toLowerCase().indexOf(l.folge.toLowerCase());
      t = '<p class="wb-letzt">' + pname(l.i) + ": <b>" + (i < 0 ? esc(l.wort) : esc(l.wort.slice(0, i)) + "<mark>" + esc(l.wort.slice(i, i + l.folge.length)) + "</mark>" + esc(l.wort.slice(i + l.folge.length))) + "</b></p>";
    }
    return { satz: satz(ich ? "Du bist dran!" : pname(v.dran) + (lokal ? " ist dran" : " hat die Bombe"), lokal ? "Sag ein Wort mit " + esc(v.folge) + "." : "", ich), mitte: bombe(v.folge, true), letzt: t, knopf: lokal ? '<button type="button" class="btn big wb-weiter" data-tu="weiter">Weiter</button>' : "" };
  }
  function knall() {
    var k = v.knall, p = v.p[k.i], ich = !lokal && k.i === v.i;
    return { satz: satz("Peng! " + (ich ? "Du " + (p.leben ? "verlierst ein Leben" : "bist raus") : pname(k.i) + (p.leben ? " verliert ein Leben" : " ist raus")), "", ich), mitte: '<div class="wb-bombe wb-knall">' + KNALL + "</div>",
      letzt: '<p class="wb-letzt">Gepasst hätte zum Beispiel: <b>' + esc(k.bsp) + "</b> (" + esc(k.folge) + ")</p>", knopf: lokal ? '<button type="button" class="btn big" data-tu="bombe">' + (v.fertig ? "Zum Ergebnis" : "Nächste Bombe anzünden") + "</button>" : "" };
  }
  function ende() {
    var s = v.sieger, l = v.p.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) { return (a.p.platz || 99) - (b.p.platz || 99) || b.p.leben - a.p.leben; });
    return { satz: satz(s == null ? "Das Spiel ist vorbei" : s === v.i ? "Du gewinnst!" : pname(s) + " gewinnt!", esc(v.grund), s != null && s === v.i),
      leute: l.map(function (x) {
        var p = x.p, t = [];
        if (!lokal) { t.push(p.n + (p.n === 1 ? " Wort" : " Wörter")); if (p.lang) { t.push("längstes: " + esc(p.lang)); } }
        if (p.weg) { t.push("gegangen"); }
        return '<div class="pl"><b class="platz">' + (s != null && p.platz ? p.platz + "." : "–") + '</b><span class="nm">' + esc(p.name) + (t.length ? "<small>" + t.join(" · ") + "</small>" : "") + "</span>" + dots(p.pid, p.name) + "</div>";
      }).join(""),
      knopf: (v.host ? '<button type="button" class="btn big" data-los="again">Noch ein Spiel</button>' : '<p class="muted" style="text-align:center">' + esc(v.hostName) + " kann ein neues Spiel starten.</p>") +
        '<button type="button" class="btn tonal big" data-los="home">' + (lokal ? "Einstellungen" : "Runde verlassen") + "</button>" };
  }
  function legen(ev) {
    var e = $id("gWort"), t = trim(e.value), no = v.no;
    if (ev) { ev.preventDefault(); }
    try { e.focus({ preventScroll: true }); } catch (x) {}
    if (!ichDran() || sendet || !t) { return false; }
    sendet = true;
    send({ a: "wort", no: no, wort: t }, function (er, r) {
      sendet = false;
      if (er || !v || v.status === "lobby" || !(e = $id("gWort"))) { return; }
      if (r.nein) { if (v.no === no) { meldung = r.nein; setz("gMeld", esc(meldung)); ton("falsch"); try { e.select(); } catch (x) {} } }
      else { e.value = ""; }
    });
    return false;
  }
  function klick(e) {
    var t = mitAttr(e, "data-bl", box), a;
    if (t) { blToggle(t.getAttribute("data-bl")); return; }
    if ((t = mitAttr(e, "data-auf", box))) { a = chat[+t.getAttribute("data-auf")]; a.auf = !a.auf; drawChat(true); return; }
    if ((t = mitAttr(e, "data-tu", box))) { send({ a: t.getAttribute("data-tu"), no: v.no }); return; }
    if ((t = mitAttr(e, "data-los", box))) {
      a = t.getAttribute("data-los");
      if (a === "again") { send({ a: "again" }); }
      else if (a === "home") { if (lokal) { send({ a: "setup" }); } else { leave(); } }
      else if (a === "leave" && w.confirm("Runde verlassen? Du kannst dann nicht mehr zurück.")) { leave(); }
      else if (a === "ende" && w.confirm(lokal ? "Spiel abbrechen?" : "Spiel für alle beenden?")) { send({ a: lokal ? "setup" : "ende" }); }
    }
  }

  /* ---------- Chat ---------- */
  function chatLine(m, i) {
    var b = blocked(m.pid);
    if (b && !m.auf) { return '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + esc(m.name) + " (blockiert) – anzeigen</button></div>"; }
    return "<div><b>" + esc(m.name) + "</b>" + dots(m.pid, m.name) + esc(m.x) + (b ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + "</div>";
  }
  function drawChat(bleib) {
    var c, pos;
    if (lokal) { return; }
    c = $id("gLog"); pos = c ? c.scrollTop : 0;
    setz("gChat", '<h3>Chat</h3><div class="chat card" id="gLog">' + (chat.length ? chat.map(chatLine).join("") : '<p class="muted" style="margin:0">Noch keine Nachrichten.</p>') + "</div>");
    c = $id("gLog");
    if (neues && !bleib) { c.scrollTop = 1e6; neues = false; } else { c.scrollTop = pos; }
    if ($id("gMsg")) { return; }
    setz("gSay", '<div class="row"><input type="text" class="grow" id="gMsg" maxlength="300" placeholder="Nachricht" aria-label="Nachricht" autocomplete="off" style="width:60%;margin:0 3px 6px"><button type="button" class="btn" id="gSend">Senden</button></div>');
    on("gSend", sagen); enterKey("gMsg", sagen);
  }
  function sagen() {
    var e = $id("gMsg"), t = trim(e.value);
    if (!t) { return; }
    e.value = "";
    send({ a: "chat", txt: t }, function (er) { var f = $id("gMsg"); if (er && f && !f.value) { f.value = t; } });
  }

  /* ---------- Ein Gerät zum Herumreichen, ohne Server ----------
     Regeln wie in wortbombe.php, nur ohne Wortprüfung. S liegt in „wb.local“: namen und das laufende Spiel. Nach dem Neuladen mitten in einer Bombe wird sie neu angezündet. */
  var Lokal = (function () {
    var S = null, ver = 0, ab = 0;
    function save() { ls("wb.local", JSON.stringify(S)); }
    function rnd(n) { return Math.floor(Math.random() * n); }
    function da() { return S.p.filter(function (p) { return p.leben > 0; }).length; }
    function sicht() {
      var x = S.phase === "ende";
      return { ver: ++ver, status: x ? "done" : "running", phase: S.phase, no: S.no, r: S.r, i: -1, host: true, cfg: S.c, dran: S.dran, folge: S.phase === "lauf" ? S.f[0] : "", last: null, knall: S.phase === "knall" ? { i: S.dran, folge: S.f[0], bsp: S.f[1] } : null,
        fertig: da() < 2, sieger: x ? S.sieger : null, grund: "", blk: null, p: JSON.parse(JSON.stringify(S.p)) };
    }
    function zeig() { save(); update(sicht()); }
    function phase(p) { S.phase = p; S.no++; }
    function naechster(i) { var n = S.p.length, k; for (k = 1; k <= n; k++) { if (S.p[(i + k) % n].leben > 0) { return (i + k) % n; } } return i; }
    function folge() {
      var alle = FOLGEN[{ leicht: 0, mittel: 1, schwer: 2 }[S.c.stufe]], frei = alle.filter(function (f) { return S.weg.indexOf(f[0]) < 0; });
      if (!frei.length) { S.weg = []; frei = alle; }
      S.f = frei[rnd(frei.length)]; S.weg.push(S.f[0]);
    }
    function anzuenden() { var z = ZUNDER[S.c.zunder]; S.until = +new Date() + 1000 * (z[0] + Math.random() * (z[1] - z[0])); ab = +new Date(); folge(); phase("lauf"); }
    function start() {
      var n = S.namen.map(trim).filter(function (x) { return x; });
      if (n.length < 2) { err("Trag mindestens 2 Namen ein."); return; }
      S.c = cfgLesen(); S.no = S.no || 0; S.r = 1; S.weg = S.weg || []; S.sieger = null; S.f = ["", ""];
      S.p = n.map(function (x) { return { name: x, leben: S.c.leben, platz: 0, on: true }; }); S.dran = rnd(n.length);
      phase("bereit"); zeig();
    }
    function tuWas(p) {
      if (p.a === "again") { start(); return; }
      if (p.a === "setup") { S.phase = "setup"; save(); setup(); return; }
      if (p.no !== S.no) { return; }
      if (p.a === "los" && S.phase === "bereit") { anzuenden(); }
      else if (p.a === "weiter" && S.phase === "lauf") {
        if (new Date() - ab < 600) { return; }                   // Doppeltipp: Die Bombe ist gerade erst angekommen
        S.dran = naechster(S.dran); ab = +new Date(); S.until = Math.max(S.until, ab + REST * 1000); folge(); phase("lauf");
      } else if (p.a === "bombe" && S.phase === "knall") {
        if (da() < 2) { S.p.forEach(function (x, i) { if (x.leben > 0) { x.platz = 1; S.sieger = i; } }); phase("ende"); }
        else { S.r++; if (!S.p[S.dran].leben) { S.dran = naechster(S.dran); } anzuenden(); }
      } else { return; }
      zeig();
    }
    function um() {
      if (S.phase !== "lauf" || new Date() < S.until) { return; }
      var p = S.p[S.dran];
      if (p.leben === 1) { p.platz = da(); }
      p.leben--; phase("knall"); zeig();
    }
    function setup() {
      var c = cfgLesen(), i, h = "";
      v = null; wach(false); box.onclick = null;
      for (i = 0; i < S.namen.length; i++) { h += '<div class="wb-name"><input type="text" id="sN' + i + '" maxlength="15" autocomplete="off" placeholder="Name" aria-label="Name von Person ' + (i + 1) + '" value="' + esc(S.namen[i]) + '">' + (S.namen.length > 2 ? '<button type="button" class="btn text" data-ohne="' + i + '" aria-label="Person ' + (i + 1) + ' entfernen">✕</button>' : "") + "</div>"; }
      box.innerHTML = '<h2>Auf einem Gerät</h2><p class="muted">Setzt euch im Kreis und reicht das Gerät herum. Das Wort sagt ihr laut, ihr passt selbst auf, ob es zählt. Geht auch ohne Internet.</p><h3>Wer spielt mit?</h3><p class="muted">In der Reihenfolge, in der ihr sitzt.</p>' + h +
        (S.namen.length < MAX ? '<button type="button" class="btn tonal" id="sPlus">Person hinzufügen</button>' : "") + "<h3>Einstellungen</h3>" + cfgHtml(c) + '<p class="err" id="err"></p><button type="button" class="btn big" id="sStart">Spiel starten</button><button type="button" class="btn text" id="sBack">Zurück</button>';
      function lesen() { S.namen = S.namen.map(function (x, k) { var e = $id("sN" + k); return e ? trim(e.value) : x; }); save(); }
      S.namen.forEach(function (x, k) { $id("sN" + k).onchange = lesen; enterKey("sN" + k, function () { lesen(); var n = $id("sN" + (k + 1)); if (n) { n.focus(); } else if (S.namen[k] && $id("sPlus")) { $id("sPlus").onclick(); } }); });
      on("sPlus", function () { lesen(); S.namen.push(""); save(); setup(); $id("sN" + (S.namen.length - 1)).focus(); });
      box.onclick = function (e) { var t = mitAttr(e, "data-ohne", box); if (t) { lesen(); S.namen.splice(+t.getAttribute("data-ohne"), 1); save(); setup(); } };
      cfgBinden(c, function () {}); on("sStart", function () { lesen(); start(); }); on("sBack", function () { lesen(); home(); });
    }
    function auf() {
      stop(); code = key = ""; ls("wb.game", null); lokal = true; v = null; sig = ""; chat = [];
      S = lsJson("wb.local");
      if (!S || !(S.namen instanceof Array) || S.namen.length < 2) { S = { namen: ["", ""], phase: "setup" }; }
      if (!S.p || S.phase === "setup" || S.phase === "ende") { S.phase = "setup"; setup(); return; }
      if (S.phase === "lauf") { phase("bereit"); }
      box.innerHTML = ""; zeig();
    }
    return { auf: auf, tu: tuWas, um: um, st: function () { return S; } };
  })();

  /* ---------- Los ---------- */
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), alt = ls("wb.game");
    if (m && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    if (!server) { home(); return; }
    if (m) { home(); if (alt === m[1].toUpperCase()) { joinGo(alt, false); } else { join(m[1]); } return; }
    function normal(msg) {
      if (!alt) { home(msg); return; }
      box.innerHTML = '<p class="muted">Verbinde …</p>';
      post(API, tok({ a: "enter", code: alt }), function (e, r) { if (e) { home(e); return; } enter(r); });
    }
    if (!w.OFFEN || !w.OFFEN.start("wortbombe", offenJoin, normal)) { normal(); }
  })();
  if (typeof onLeave === "function") { onLeave(stop); }
  d.addEventListener("visibilitychange", function () { if (!d.hidden) { if (code) { poll(); } if (will) { wach(true); } } });
  w.__wb = { view: function () { return v; }, lokal: function () { return Lokal.st(); }, um: function (ms) { Lokal.st().until = +new Date() + ms; } };
})(window, document);
