/* edding – Bluescreen. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/bluescreen/). Braucht design.js, common.js, blockieren.js sowie
   karte.js, bild.js, aufgaben.js, absturz.js, feld.js und uebung.js aus diesem Ordner.

   Programme erledigen Aufgaben im Rechenzentrum, Trojaner bringen sie zum Absturz. Besprechung mit Abstimmung, Sabotagen, Kabelschächte.
   Bots füllen die Runde auf und springen ein, wenn jemand geht; gesteuert vom Server. Dann gibt es für Lebende nur fertige Sätze (Quick Chat).
   Online über /api/bluescreen.php (dort steht auch die Beschreibung der Ansicht v), allein zum Üben über uebung.js. Beide beantworten dieselben Anfragen. */
(function (w, d) {
  "use strict";
  var API = "/api/bluescreen.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", K = KARTE, B = BILD, F = FELD;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var schluss = null, szene = null, engelBis = 0, engelGesagt = false, bruchNr = 0;    // Todesszene, Schutzengel
  var summ = null, gang = { x: 0, y: 0, l: 0, n: 0 }, countT = -1, blubT = 0;                    // Töne
  var box = d.getElementById("bs"), feld = null, code = "", key = "", ueb = null, uebTro = false, v = null, timer = 0, laeuft = false, chat = [], chatId = 0, neueNachrichten = 0, evId = 0, jn = 0, cfgTimer = 0, sig = "", tsig = "";
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!(code || ueb); } };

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
  function anmelden(params, cb) { params.token = ls("lb.token") || ""; post(params.a === "create" || params.a === "join" || params.a === "enter" ? API : LB, params, cb); }
  function ton(n) { if (w.SND) { w.SND.play(n); } }
  /* Summen der Server: nur in Serverhalle und Kühlung, solange man herumläuft */
  function summt(an) { if (an && !summ && w.SND && w.SND.loop) { summ = w.SND.loop("summen"); } else if (!an && summ) { summ.stop(); summ = null; } }
  function summen() { var o = F.S.ich, q = K.raumBei(o.x, o.y); summt(v.phase === "lauf" && v.status === "running" && !absturzT && !!q && (q.id === "server" || q.id === "kuehl")); }
  /* eigene Schritte: etwa alle 1,1 Felder einer, Geister schweben */
  function schritte(o, leise) {
    var l = Math.sqrt((o.x - gang.x) * (o.x - gang.x) + (o.y - gang.y) * (o.y - gang.y)); gang.x = o.x; gang.y = o.y;
    if (leise || l > .6) { gang.l = .6; return; } gang.l += l; if (gang.l > 1.1) { gang.l = 0; gang.n = 1 - gang.n; ton(gang.n ? "schritt1" : "schritt2"); }
  }
  function brumm(m) { if (w.navigator.vibrate) { try { w.navigator.vibrate(m); } catch (e) {} } }
  function toastMsg(m) { if (feld) { hinweis(m); } else if (typeof toast === "function") { toast(m); } }
  function opt(val, cur, text) { return '<option value="' + val + '"' + (String(val) === String(cur) ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function check(id, isOn, text) { return '<label class="ck"><input type="checkbox" id="' + id + '"' + (isOn ? " checked" : "") + ">" + text + "</label>"; }
  function on(id, fn) { var e = $id(id); if (e) { e.onclick = fn; } }
  function enterKey(id, fn) { var e = $id(id); if (e) { e.onkeydown = function (ev) { if (ev.keyCode === 13) { ev.preventDefault(); fn(); } }; } }
  function mitAttr(e, attr, bis) { var t = e.target; while (t && t !== bis && !(t.getAttribute && t.getAttribute(attr) !== null)) { t = t.parentNode; } return t && t !== bis ? t : null; }
  function zeit(s) { return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + s % 60; }
  function koepfe(el) { var c = el.querySelectorAll("canvas[data-col]"), i; for (i = 0; i < c.length; i++) { F.kopf(c[i], +c[i].getAttribute("data-col"), { tot: c[i].getAttribute("data-tot") === "1" }); } }
  function kopf(col, tot) { return '<canvas width="96" height="110" data-col="' + col + '"' + (tot ? ' data-tot="1"' : "") + "></canvas>"; }
  function neuZeichnen(fn) { var a = d.activeElement, id = a && a.id; fn(); if (id && d.activeElement !== a && (a = $id(id))) { try { a.focus(); } catch (e) {} } }
  (function () {
    if (w.UI && w.UI.css) {
      w.UI.css(function (c) {
        return ".bs .pl{background:" + c.sf2 + "}.bs .bs-tg{background:" + c.acs + "}.bs .err{color:" + c.err + "}.bs .code{color:" + c.link + "}.bs .farben button.wahl{border-color:" + c.act + "}" +
          ".bs input[type=text],.bs input[type=number],.bs select{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
      });
    }
    box.className = "bs";
  })();

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); feldZu(); code = key = ""; ueb = null; v = null; sig = ""; ls("bs.game", null); box.onclick = null;
    var h = '<canvas class="held" id="bHeld" width="1100" height="520" aria-hidden="true"></canvas><h2>Finde den Trojaner, bevor er eure Rechner infiziert</h2>' +
      '<p class="muted">Ihr seid Programme in einem Rechenzentrum und erledigt Aufgaben. Einer von euch ist aber ein Trojaner: Er bringt andere zum Absturz, schaltet das Licht aus und kriecht durch Kabelschächte. Wer etwas Verdächtiges sieht, ruft alle zusammen, dann stimmt ihr ab.</p>';
    if (server) {
      h += '<p class="muted">4 bis 10 Leute, jeder am eigenen Gerät. Seid ihr zu wenige, spielen Bots mit.</p><button type="button" class="btn big" id="bNew">Runde erstellen</button>' +
        '<div class="row"><input type="text" id="bCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="bJoin">Beitreten</button></div><div id="bOffen"></div>';
    } else { h += '<p class="muted">Zusammen spielen geht nur auf dem edding-Server (edding.sytes.net).</p>'; }
    h += '<p class="err" id="bErr">' + esc(msg || "") + '</p><h3>Allein üben</h3><p class="muted">Lern die Karte und die Aufgaben kennen. Die anderen Figuren sind nur Statisten.</p>' +
      '<div class="row"><button type="button" class="btn tonal" id="bUeb0">Als Programm</button><button type="button" class="btn tonal" id="bUeb1">Als Trojaner</button></div>';
    box.innerHTML = h;
    F.held($id("bHeld"));
    on("bNew", function () { needName(function () { anmelden({ a: "create" }, function (e, r) { if (e) { home(e); return; } betreten(r); }); }); });
    on("bJoin", function () { join($id("bCode").value); });
    enterKey("bCode", function () { join($id("bCode").value); });
    if (w.OFFEN) { w.OFFEN.liste($id("bOffen"), "bluescreen", offenJoin); }
    on("bUeb0", function () { ueben(false); }); on("bUeb1", function () { ueben(true); });
  }
  function err(m) { var e = $id("bErr"); if (e && !feld) { e.innerHTML = esc(m); } else if (m) { toastMsg(m); } }
  function join(c) {
    c = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 6) { if (!$id("bErr")) { home(); } err("Der Code hat 6 Zeichen."); return; }
    needName(function () { joinGo(c, false); });
  }
  function offenJoin(id) { needName(function () { joinGo(null, false, id); }); }   // aus „Offene Runden“ (offen.js)
  function joinGo(c, ok, offen) {
    anmelden({ a: "join", code: c, offen: offen, ok: ok ? 1 : null }, function (e, r, status, x) {
      if (x && x.blocked && w.BL) { w.BL.join(x.blocked, function (y) { if (y) { joinGo(c, true); } else { home(); } }); return; }
      if (e) { home(e); return; }
      betreten(r);
    });
  }
  function needName(next) {
    if (ls("lb.token")) { next(); return; }
    anmelden({ a: "me" }, function (e, r) {
      if (r && r.token) { ls("lb.token", r.token); ls("lb.name", r.name); next(); return; }
      box.innerHTML = '<h2>Nickname</h2><p>Unter diesem Namen spielst du. Er gilt auch für die Ranglisten.</p>' +
        '<input type="text" id="bName" maxlength="15" placeholder="Nickname" aria-label="Nickname" autocomplete="nickname"><button type="button" class="btn big" id="bNameGo">Festlegen</button>' +
        '<p class="muted">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen:</p>' +
        '<div class="row"><input type="text" id="bLink" maxlength="9" placeholder="Code" aria-label="Übertragungscode" style="max-width:160px;margin:0 3px 6px"><button type="button" class="btn tonal" id="bLinkGo">Übernehmen</button></div>' +
        '<button type="button" class="btn text" id="bBack">Zurück</button><p class="err" id="bErr"></p>';
      function got(e2, r2) { if (e2) { err(e2); return; } ls("lb.token", r2.token); ls("lb.name", r2.name); next(); }
      on("bBack", function () { home(); });
      on("bNameGo", function () { anmelden({ a: "register", name: trim($id("bName").value) }, got); }); enterKey("bName", function () { $id("bNameGo").onclick(); });
      on("bLinkGo", function () { anmelden({ a: "claim", code: String($id("bLink").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") }, got); });
    });
  }
  function zurueck() { chat = []; chatId = evId = jn = neueNachrichten = 0; sig = tsig = ""; v = null; frisch = true; voll = false; }
  function betreten(r) { zurueck(); code = r.code; key = r.key; ls("bs.game", code); box.innerHTML = '<p class="muted">Verbinde …</p>'; poll(); }
  function ueben(tro) {
    stop(); feldZu(); zurueck(); code = key = ""; uebTro = tro; ueb = UEBUNG(tro, trim(ls("lb.name")) || "Du", tro ? 5 : 6); poll();
    setTimeout(function () { if (ueb) { hinweis(tro ? "Komm einem Statisten nahe und drück „Absturz“. An den roten Ringen kommst du in die Schächte." : "Lauf zu einem gelben Pfeil und löse die Aufgabe. Finger aufs Feld legen und ziehen, oder Pfeiltasten und E.", 7000); } }, 500);
  }
  function verlassen() { if (ueb) { home(); return; } var p = { a: "leave", code: code, key: key }; home(); post(API, p, function () {}); }

  /* ---------- Blockierte Personen (wie beim Werwolf) ---------- */
  var frage = null, frageId = 0;
  function blocked(pid) { return !!(v && v.blk && v.blk.indexOf(pid) >= 0); }
  function dots(pid, name) { return w.BL && v.blk && pid > 0 && pid !== v.my && !ueb ? w.BL.btn("data-bl", pid + "|" + name, name) : ""; }
  function blTag(pid) { return blocked(pid) ? ' <span class="muted">(blockiert)</span>' : ""; }
  function blToggle(val) { var i = val.indexOf("|"), pid = +val.slice(0, i); w.BL.toggle(pid, val.slice(i + 1), blocked(pid), function () { if (code) { senden({ a: "blk" }); } }); }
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
        if (!y && !v.host) { verlassen(); return; }
        senden({ a: y ? "allow" : "deny", who: x.id }, function () { frageId = 0; });
      }
    });
  }

  /* ---------- Verbindung ---------- */
  function stop() { clearTimeout(timer); timer = 0; laeuft = false; }
  /* Angaben zu jeder Anfrage: was schon bekannt ist, und im Spiel der eigene Standort */
  function basis(p) {
    var o = F.S.ich; p.code = code; p.key = key; p.c = chatId; p.e = evId; p.jn = jn; p.v = v && !voll ? v.ver : -1; if (saetze) { p.q = 1; }
    if (feld && v && v.status === "running" && v.phase === "lauf" && v.me && v.me.duct === null) { p.x = o.x.toFixed(2); p.y = o.y.toFixed(2); p.d = o.dir; p.sq = +new Date(); }
    return p;
  }
  function anfrage(p, cb) { var my = code, u = ueb; (u ? u : function (q, f) { post(API, q, f); })(basis(p), function (e, r, s) { if (code === my && ueb === u && (code || u)) { cb(e, r, s); } }); }
  function poll() {
    clearTimeout(timer);
    if (laeuft || !(code || ueb)) { return; }
    laeuft = true;
    var t0 = +new Date();
    anfrage({ a: "s" }, function (e, r, status) {
      laeuft = false;
      if (e && (status === 404 || status === 403)) { home(e); return; }
      if (e) { timer = setTimeout(poll, status === 429 ? 1500 : 1000); if (feld && !status) { hinweis("Keine Verbindung, ich versuche es weiter …"); } return; }
      nimm(r);
      var takt = d.hidden ? 2000 : v.status !== "running" ? 1500 : v.phase === "lauf" || (v.left !== null && v.left < 7) ? 250 : 700;
      timer = setTimeout(poll, Math.max(20, takt - (+new Date() - t0)));
    });
  }
  function senden(p, cb) { anfrage(p, function (e, r) { if (e) { err(e); } else { nimm(r); } if (cb) { cb(e); } }); }
  function act(op, p) { p = p || {}; p.a = "act"; p.op = op; senden(p); }

  /* Lässt sich eine Antwort nicht anzeigen, geht es trotzdem weiter: Die nächste Anfrage holt alles neu */
  function nimm(r) { try { update(r); voll = false; } catch (e) { voll = true; tsig = ""; if (w.console && w.console.warn) { w.console.warn("Bluescreen: " + e.message); } } }
  var frisch = true, voll = false, SELTEN = ["cfg", "host", "my", "hostName", "write", "read", "blk", "p", "stand", "log", "imps", "treff", "win", "grund", "offen", "fremd"];
  function update(r) {
    var i, alt = voll ? null : v, neu;
    if (v && r.now < v.now && v.now - r.now < 9000) { return; }   // ältere Antwort, die später kam; größerer Sprung = Uhr des Servers wurde gestellt
    if (alt && r.ver === alt.ver) { for (i = 0; i < SELTEN.length; i++) { if (r[SELTEN[i]] === undefined) { r[SELTEN[i]] = alt[SELTEN[i]]; } } }
    if (alt && alt.status === "done" && r.status !== "done") { chat = []; }
    if (r.chat) { for (i = 0; i < r.chat.length; i++) { if (r.chat[i].id > chatId) { chat.push(r.chat[i]); chatId = r.chat[i].id; neueNachrichten++; } } }
    if (r.saetze) { saetze = r.saetze; }
    v = r; neu = frisch; frisch = false;
    if (r.e !== undefined) { if (r.ev && !neu) { for (i = 0; i < r.ev.length; i++) { F.klappe(r.ev[i]); ton("ratsche"); } } evId = r.e; }
    fragen(r); if (r.status === "lobby" && alt && alt.status === "lobby" && r.m.length > alt.m.length) { ton("kommt"); }
    if (r.status === "lobby" || !r.me) { feldZu(); lobby(neu || !alt || alt.status !== "lobby"); return; }
    if (!feld) { feldAuf(); }
    spiel(alt && alt.me && !neu ? alt : null);
    if (r.hinweis) { hinweis(r.hinweis, 5000); }
    if (r.chat) { chatZeigen(); }
    if (r.chat && alt && !neu) { for (i = 0; i < r.chat.length; i++) { if (r.chat[i].pid !== r.my) { if (+new Date() - blubT > 400) { blubT = +new Date(); ton("nachricht"); } break; } } }
    summen();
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
  function tippt() { var a = d.activeElement; return a && box.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }
  function lobby(ganz) {
    var s = v.ver + "|" + v.m.map(function (m) { return m.on ? 1 : 0; }).join("");
    if (!ganz && (s === sig || tippt())) { return; }
    sig = s; neuZeichnen(lobbyBauen);
  }
  function lobbyBauen() {
    var c = v.cfg, h, i, m, n = v.m.length, mein = 0, weg = []; c.bots = c.bots || 0;
    for (i = 0; i < n; i++) { if (v.m[i].pid === v.my) { mein = v.m[i].col; } else { weg.push(v.m[i].col); } }
    h = '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + '</h3><p class="muted">Mitspieler öffnen Bluescreen, tippen auf „Beitreten“ und geben den Code ein – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="bQr"></span><button type="button" class="btn tonal" id="bCopy" style="margin-top:8px">Link kopieren</button></div>';
    h += "<h3>Mitspieler (" + n + " von 10)</h3>";
    for (i = 0; i < n; i++) {
      m = v.m[i];
      h += '<div class="pl">' + kopf(m.col) + '<span class="nm">' + esc(m.name) + blTag(m.pid) + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" + (m.on ? "" : '<span class="bs-tg">nicht da</span>') + (m.host ? '<span class="bs-tg">Gastgeber</span>' : "") +
        (v.host && !m.host ? '<button type="button" class="btn text" data-kick="' + m.pid + '" style="padding:4px 10px">entfernen</button>' : "") + dots(m.pid, m.name) + "</div>";
    }
    if (c.bots > n) { h += '<p class="muted">Beim Start ' + (c.bots - n === 1 ? "kommt 1 Bot" : "kommen " + (c.bots - n) + " Bots") + " dazu.</p>"; }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    h += '<h3>Deine Farbe</h3><div class="farben">';
    for (i = 0; i < B.FARBE.length; i++) { h += '<button type="button" id="bF' + i + '" data-f="' + i + '" aria-label="' + B.FARBE[i][0] + '" aria-pressed="' + (i === mein) + '" class="' + (i === mein ? "wahl" : "") + '"' + (weg.indexOf(i) >= 0 ? " disabled" : "") + ">" + kopf(i) + "</button>"; }
    h += "</div><h3>Einstellungen</h3>";
    if (!v.host) {
      h += '<div class="card"><p><b>' + (c.mode === "chat" ? "Mit Chat in der Besprechung" : "Am Tisch, geredet wird mündlich") + "</b></p><p>Trojaner: " + (c.imp || "automatisch") + " · Aufgaben je Programm: " + c.tasks + " · Pause zwischen Abstürzen: " + c.cool + " s</p><p>" + (c.bots ? "Bots füllen auf " + c.bots + " Spieler auf und springen ein, wenn jemand geht (" + (c.stark === "leicht" ? "leicht" : "normal") + ")." : "Ohne Bots.") + "</p><p>" +
        (c.reveal ? "Nach dem Rauswurf seht ihr die Rolle." : "Die Rolle bleibt nach dem Rauswurf geheim.") + " Abstimmung " + (c.secret ? "geheim" : "offen") + ". " + (c.engel === false ? "Ohne" : "Mit") + ' Schutzengel.</p><p class="muted">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>";
    } else {
      h += '<div class="card"><label for="cMode">Besprechung</label><select id="cMode">' + opt("chat", c.mode, "Mit Chat – jeder, wo er will") + opt("tisch", c.mode, "Am Tisch – ihr redet miteinander") + "</select>" +
        '<div class="row nums"><label>Mit Bots auffüllen<select id="cBots">' + opt(0, c.bots, "Ohne Bots") + [4, 5, 6, 7, 8, 9, 10].map(function (x) { return opt(x, c.bots, "auf " + x + " Spieler"); }).join("") + '</select></label><label>Stärke der Bots<select id="cStark">' + opt("normal", c.stark, "Normal") + opt("leicht", c.stark, "Leicht") + '</select></label></div>' +
        (c.bots ? '<p class="muted">Sie springen auch ein, wenn jemand geht. Spielt ein Bot mit, gibt es in der Besprechung nur fertige Sätze, damit er euch versteht.</p>' : "") +
        '<label for="cImp">Trojaner</label><select id="cImp">' + opt(0, c.imp, "Automatisch (1, ab 7 Leuten 2)") + opt(1, c.imp, "1") + opt(2, c.imp, "2 (ab 6 Leuten)") + "</select>" +
        '<div class="row nums"><label>Aufgaben je Programm<select id="cTasks">' + [3, 4, 5, 6, 8, 10, 12].map(function (x) { return opt(x, c.tasks, x); }).join("") + '</select></label>' +
        '<label>Pause zwischen Abstürzen (s)<input type="number" id="cCool" min="10" max="60" value="' + c.cool + '"></label>' +
        '<label>Beratung (s)<input type="number" id="cTT" min="0" max="300" value="' + c.tTalk + '"></label><label>Abstimmung (s)<input type="number" id="cTV" min="15" max="180" value="' + c.tVote + '"></label></div>' +
        check("cReveal", c.reveal, "Nach dem Rauswurf die Rolle zeigen") + check("cSecret", c.secret, "Geheim abstimmen (niemand sieht, wer wen wählt)") + check("cEngel", c.engel !== false, "Mit Schutzengel (das erste Programm, das ausscheidet, kann andere kurz schützen)") + "</div>" +
        '<button type="button" class="btn big" id="bStart"' + (Math.max(n, c.bots) < 4 ? " disabled" : "") + ">Spiel starten</button>" + (Math.max(n, c.bots) < 4 ? '<p class="muted">Es braucht mindestens 4 Mitspieler oder Bots.</p>' : "");
    }
    h += '<p class="err" id="bErr"></p><button type="button" class="btn text" id="bLeave">Runde verlassen</button>';
    box.innerHTML = h; koepfe(box);
    withQr(function () {
      try { var qr = w.qrcode(0, "M"), el = $id("bQr"); qr.addData(joinUrl()); qr.make(); if (el) { el.innerHTML = '<img class="qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">'; } } catch (e) {}
    });
    on("bCopy", function () { var u = joinUrl(); if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(function () { toastMsg("Link kopiert"); }, function () { w.prompt("Link:", u); }); } else { w.prompt("Link:", u); } });
    if (w.OFFEN) { w.OFFEN.bind(box, function (an) { senden({ a: "offen", an: an }); }); }
    on("bLeave", function () { if (w.confirm("Runde verlassen?")) { verlassen(); } });
    box.onclick = function (e) {
      var kb = mitAttr(e, "data-kick", box), bl = mitAttr(e, "data-bl", box), f = mitAttr(e, "data-f", box);
      if (bl) { blToggle(bl.getAttribute("data-bl")); }
      else if (kb) { senden({ a: "kick", who: kb.getAttribute("data-kick") }); }
      else if (f && !f.disabled) { senden({ a: "farbe", n: f.getAttribute("data-f") }); }
    };
    if (!v.host) { return; }
    var nc = JSON.parse(JSON.stringify(c));
    function save(cb) { clearTimeout(cfgTimer); cfgTimer = 0; senden({ a: "cfg", cfg: JSON.stringify(nc) }, function (e) { if (cb && !e) { cb(); } }); }
    function bind(id, k, art) { var e = $id(id); e.onchange = function () { nc[k] = art === "ck" ? !!e.checked : art === "n" ? parseInt(e.value, 10) || 0 : e.value; clearTimeout(cfgTimer); cfgTimer = setTimeout(save, 300); }; }
    bind("cMode", "mode"); bind("cBots", "bots", "n"); bind("cStark", "stark"); bind("cImp", "imp", "n"); bind("cTasks", "tasks", "n"); bind("cCool", "cool", "n"); bind("cTT", "tTalk", "n"); bind("cTV", "tVote", "n"); bind("cReveal", "reveal", "ck"); bind("cSecret", "secret", "ck"); bind("cEngel", "engel", "ck");
    on("bStart", function () { save(function () { senden({ a: "start" }); }); });
  }

  /* ---------- Spielfeld ---------- */
  var offen = "", mini = null, nah = null, ziel = -1, coolBis = 0, listeAuf = true, tot = false, absturzT = 0, hinweisT = 0, letztesLog = "", sekunde = -1, tuer = "", saetze = null, qc = { gr: "", satz: null, wer: -1 };
  function feldAuf() {
    box.innerHTML = ""; box.onclick = null;
    feld = d.createElement("div"); feld.className = "bs-feld";
    feld.innerHTML = '<canvas id="bsCv" tabindex="0" aria-label="Spielfeld"></canvas><div class="bs-hud" id="bsHud"><div class="bs-liste"><button type="button" id="bsListe"></button><div class="bs-leiste"><i id="bsBalken"></i></div><ul id="bsAufgaben"></ul></div>' +
      '<div class="bs-alarm" id="bsAlarm" role="status" style="display:none"></div><div class="bs-oben"><button type="button" id="bsKarte">Karte</button><button type="button" id="bsChatAuf" style="display:none">Chat</button><button type="button" id="bsMenu">Menü</button></div>' +
      '<div class="bs-ort" id="bsOrt"></div><div class="bs-schacht" id="bsSchacht" style="display:none"></div><div class="bs-tu"><button type="button" class="rund2" id="bsKill" style="display:none">Absturz</button><button type="button" id="bsTu" disabled>Benutzen</button></div></div>' +
      '<p class="bs-hinweis" id="bsHinweis" role="status"></p>' +
      '<div class="bs-dunkel" id="bsFenster" style="display:none"><div class="bs-fenster" role="dialog" aria-labelledby="bsFT"><h2 id="bsFT"></h2><p id="bsFH"></p><canvas id="bsMini" width="320" height="280"></canvas><button type="button" id="bsFZu">Schließen</button></div></div>' +
      '<div class="bs-dunkel" id="bsPlanW" style="display:none"><div class="bs-fenster breit" role="dialog" aria-labelledby="bsPT"><h2 id="bsPT">Karte</h2><canvas id="bsPlan"></canvas><div id="bsSab" class="bs-sab"></div><p id="bsPH"></p><button type="button" id="bsPZu">Schließen</button></div></div>' +
      '<div class="bs-dunkel" id="bsMenueW" style="display:none"><div class="bs-fenster bs-menue" role="dialog" aria-labelledby="bsMT"><h2 id="bsMT">Menü</h2><p id="bsMI"></p><button type="button" id="bsWeiter">Weiterspielen</button><button type="button" class="still" id="bsTon"></button><button type="button" class="still" id="bsRaus">Runde verlassen</button><button type="button" class="still" id="bsEndeB">Spiel für alle abbrechen</button></div></div>' +
      '<div class="bs-dunkel" id="bsGeistW" style="display:none"><div class="bs-fenster" role="dialog" aria-labelledby="bsGT"><h2 id="bsGT">Chat der Geister</h2><p>Nur wer raus ist, liest hier mit.</p><div class="bs-chat" style="text-align:left"></div><div class="bs-sag"><input type="text" maxlength="300" autocomplete="off" aria-label="Nachricht an die Geister"><button type="button">Senden</button></div><button type="button" class="still" id="bsGZu" style="margin-top:10px">Schließen</button></div></div>' +
      '<div class="bs-voll" id="bsTreff" style="display:none"><div class="bs-innen"><div id="tKopf"></div><div id="tLeute" class="bs-leute"></div><div id="tKnopf" class="bs-reihe"></div><div id="tChat"><h3>Chat</h3><div class="bs-chat"></div><div class="bs-quick" id="tQuick" style="display:none"></div><div class="bs-sag"><input type="text" maxlength="300" autocomplete="off" aria-label="Nachricht"><button type="button">Senden</button></div></div></div></div>' +
      '<div class="bs-voll bs-rolle bs-mitte" id="bsRolle" style="display:none"></div>' +
      '<div class="bs-ende" id="bsEnde" style="display:none"><canvas aria-hidden="true"></canvas><p class="bs-vorlesen" role="status" id="eText"></p><div class="bs-endk" id="eKnopf"></div></div>' +
      '<canvas class="bs-szene" id="bsSzene" style="display:none"></canvas>' +
      '<div class="absturz" id="bsAbsturz" style="display:none"><div class="inhalt"></div><footer><b></b><button type="button" id="bsGeist">Als Geist weiter</button></footer></div>';
    d.body.appendChild(feld); d.documentElement.className += " bs-an";
    F.sturz = function (i) { if (i !== v.me.i) { ton("rechneraus"); } };      // das Opfer hört es in seiner Szene
    F.neu(); F.takt = takt; offen = ""; tot = false; letztesLog = ""; tsig = ""; nah = null; ziel = -1; engelGesagt = false; bruchNr = 0; listeAuf = w.innerWidth > 600 && w.innerHeight > 480; jn = -1;
    on("bsListe", function () { listeAuf = !listeAuf; liste(); }); on("bsKarte", planAuf); on("bsMenu", menue); on("bsTu", benutzen); on("bsKill", toeten); on("bsFZu", zu); on("bsPZu", zu); on("bsGZu", zu); on("bsWeiter", zu);
    on("bsChatAuf", function () { neueNachrichten = 0; auf("bsGeistW"); chatZeigen(); feld.querySelector("#bsGeistW input").focus(); });
    on("bsGeist", geistWerden); on("bsSzene", absturzbild);
    on("bsTon", function () { var an = !w.SND.on(); w.SND.set({ on: an }); if (an) { ton("klick"); } summt(false); summen(); tonText(); });
    on("bsRaus", function () { if (ueb || this.getAttribute("data-ja")) { verlassen(); return; } this.setAttribute("data-ja", 1); this.innerHTML = v.cfg.bots ? "Wirklich verlassen? Ein Bot spielt für dich weiter" : "Wirklich verlassen? Du bist dann raus"; this.className = "rot"; });
    on("bsEndeB", function () { if (this.getAttribute("data-ja")) { zu(); senden({ a: "ende" }); return; } this.setAttribute("data-ja", 1); this.innerHTML = "Wirklich für alle abbrechen?"; this.className = "rot"; });
    $id("bsPlan").onclick = function (e) { var r = this.getBoundingClientRect(), q = K.raumBei((e.clientX - r.left) / r.width * K.W, (e.clientY - r.top) / r.height * K.H); if (q && v.me.tro) { act("sabotage", { art: "tuer", raum: q.id }); } };
    $id("bsSab").onclick = function (e) { var a = mitAttr(e, "data-s", this), r = mitAttr(e, "data-r", this); if (a) { act("sabotage", { art: a.getAttribute("data-s") }); zu(); } else if (r) { act("sabotage", { art: "tuer", raum: r.getAttribute("data-r") }); } };
    $id("bsSchacht").onclick = function (e) { var k = mitAttr(e, "data-k", this); if (k) { act("schacht", { k: k.getAttribute("data-k") }); ton("ratsche"); } };
    $id("bsTreff").onclick = treffKlick; $id("eKnopf").onclick = endeKlick;
    var sag = feld.querySelectorAll(".bs-sag"), i; for (i = 0; i < sag.length; i++) { sagen(sag[i]); }
    d.addEventListener("keydown", tasten, false);
    F.start($id("bsCv"));
  }
  function feldZu() {
    if (!feld) { return; }
    zu(); summt(false); szeneWeg(); endeWeg(); clearTimeout(absturzT); clearTimeout(hinweisT); F.stop(); F.takt = F.sturz = null; tuer = ""; ABSTURZ.weg($id("bsAbsturz")); d.removeEventListener("keydown", tasten, false);
    d.body.removeChild(feld); feld = null; d.documentElement.className = d.documentElement.className.replace(/ ?\bbs-an\b/g, "");
  }
  function sagen(el) {
    var inp = el.getElementsByTagName("input")[0];
    function go() { var t = trim(inp.value); if (!t) { return; } inp.value = ""; senden({ a: "chat", ch: v.write, txt: t }, function (e) { if (e && !inp.value) { inp.value = t; } }); }
    el.getElementsByTagName("button")[0].onclick = function () { go(); inp.focus(); };
    inp.onkeydown = function (e) { e.stopPropagation(); if (e.keyCode === 13) { e.preventDefault(); go(); } if (e.keyCode === 27) { zu(); } };
  }
  function tasten(e) {
    var k = e.keyCode, t = e.target && e.target.tagName;
    if (e.ctrlKey || e.altKey || e.metaKey || !v || !v.me) { return; }
    if (k === 27) { zu(); return; }
    if (t === "INPUT" || offen || v.phase !== "lauf" || absturzT) { return; }
    if (k === 69 || ((k === 32 || k === 13) && t !== "BUTTON")) { e.preventDefault(); benutzen(); }
    else if (k === 81) { toeten(); }
    else if (k === 77) { planAuf(); }
  }
  function hinweis(t, ms) { var h = $id("bsHinweis"); if (!h) { return; } h.innerHTML = esc(t); h.style.opacity = 1; clearTimeout(hinweisT); hinweisT = setTimeout(function () { h.style.opacity = 0; }, ms || 3600); }
  function klasse() { feld.className = "bs-feld" + (offen ? " offen" : "") + (v.me && v.me.duct !== null ? " im-schacht" : ""); }
  function auf(id) { zu(); offen = id; klasse(); F.los(); $id(id).style.display = ""; }
  function zu() {
    if (mini) { mini.halt(); mini = null; }
    if (offen) { $id(offen).style.display = "none"; offen = ""; klasse(); var b = $id("bsRaus"); b.removeAttribute("data-ja"); b.innerHTML = ueb ? "Übung beenden" : "Runde verlassen"; b.className = "still"; b = $id("bsEndeB"); b.removeAttribute("data-ja"); b.innerHTML = "Spiel für alle abbrechen"; b.className = "still"; $id("bsCv").focus(); }
  }
  function tonText() { $id("bsTon").style.display = w.SND ? "" : "none"; if (w.SND) { $id("bsTon").innerHTML = w.SND.on() ? "Ton ausschalten" : "Ton einschalten"; } }
  function menue() {
    auf("bsMenueW"); tonText(); $id("bsRaus").innerHTML = ueb ? "Übung beenden" : "Runde verlassen"; $id("bsEndeB").style.display = v.host && !ueb ? "" : "none";
    $id("bsMI").innerHTML = "Laufen: Finger aufs Feld legen und ziehen, oder Pfeiltasten/WASD. E benutzt, M öffnet die Karte" + (v.me.engel !== undefined ? ", Q schützt." : v.me.tro && !v.me.tot ? ", Q lässt abstürzen." : "."); $id("bsWeiter").focus();
  }

  /* neue Ansicht vom Server; alt = die davor oder null, wenn die Seite gerade erst dazukommt */
  function spiel(alt) {
    var me = v.me, S = F.S, i, a, k, wechsel = !alt || alt.phase !== v.phase || alt.status !== v.status, sab = v.sab;
    F.uhr(v.now);
    S.spieler = v.p; S.tro = me.tro; S.ich.col = v.p[me.i].col; S.ich.name = v.p[me.i].name; S.ich.geist = me.tot;
    if (me.x !== undefined && me.jn !== jn) { F.setz(me.x, me.y); }
    jn = me.jn; S.duct = me.duct; if (me.cool !== undefined) { coolBis = +new Date() + me.cool * 1000; }
    if (tuer !== (v.tuer || "")) {
      tuer = v.tuer || ""; K.tueren(tuer); if (alt) { ton(v.tuer ? "schlag" : "karte"); } if (v.tuer && !me.tot && me.duct === null) { K.heraus(S.ich); }
    }
    if (v.phase === "lauf") { F.bilder(v.pos); } else { F.bilder([]); }
    if (me.engel !== undefined) { engelBis = +new Date() + me.engel * 1000; } S.ich.engel = !!v.p[me.i].engel; S.ich.nr = me.i; S.schild = v.schild ? v.schild[0] : -1;
    if (v.bruch && v.bruch[0] !== bruchNr) { bruchNr = v.bruch[0]; if (alt) { F.splittern(v.bruch[1]); ton("abprall"); if (me.engel !== undefined) { hinweis("Dein Schild hat " + v.p[v.bruch[1]].name + " gerettet!"); } else if (!me.tot) { hinweis("Ein Schutzengel war schneller. Der Schild ist hin, " + v.p[v.bruch[1]].name + " läuft weiter."); } } }
    S.leichen = v.leichen || []; S.dunkel = !!(sab && sab.art === "licht"); S.steht = !!(sab && sab.art === "kuehlung"); S.plaetze = []; S.alarm = [];
    if (!me.tro) { for (i = 0; i < me.todo.length; i++) { if (me.ok.indexOf(i) < 0) { a = platz(me.todo[i]); if (S.plaetze.indexOf(a) < 0) { S.plaetze.push(a); } } } }
    if (sab && !me.tot) { a = K.REP[sab.art]; for (i = 0; i < a.length; i++) { if (sab.ok.indexOf(i) < 0) { S.alarm.push(a[i]); } } }
    if (alt && sab && !alt.sab) { if (sab.art === "licht") { ton("lichtaus"); } brumm(120); hinweis(sab.art === "licht" ? (me.tro ? "Das Licht ist aus. Du siehst weiter normal." : "Das Licht ist aus! Der Generator im Raum Strom muss neu gestartet werden.") : "Die Kühlung ist kaputt! Zwei Ventile öffnen: Kühlung und Serverhalle."); }
    if (alt && !sab && alt.sab && v.phase === "lauf") { ton(alt.sab.art === "licht" ? "lichtan" : "aus"); hinweis(alt.sab.art === "licht" ? "Das Licht ist wieder an." : "Die Kühlung läuft wieder."); }
    if (S.steht && sab.left !== sekunde) { sekunde = sab.left; ton("hitze"); }
    if (v.status === "running" && (v.phase === "rede" || v.phase === "wahl") && v.left !== countT) { countT = v.left; if (v.left > 0 && v.left < 6) { ton(v.left > 1 ? "sekunde" : "letzte"); } }
    if (alt && alt.phase === "wahl" && v.phase === "wahl" && andere(v) > andere(alt)) { ton("stimme"); }
    if (me.tot && !tot) { if (alt && me.wie === "absturz" && v.status === "running") { erwischt(); } }
    tot = me.tot;
    if (v.phase !== "lauf" || (alt && me.tot !== alt.me.tot) || (mini && mini.art && !(sab && sab.art === mini.art && sab.ok.indexOf(mini.k) < 0))) { if (offen !== "bsMenueW" && offen) { zu(); } }
    if (wechsel) { phase(alt); }
    a = v.log.length ? v.log[v.log.length - 1] : ""; if (a !== letztesLog && alt && v.phase === "lauf" && !wechsel) { hinweis(a); } letztesLog = a;
    k = v.phase === "lauf"; $id("bsHud").style.display = k ? "" : "none";
    if (k) { hud(); } else if (v.phase === "rolle") { rolle(); } else { treff(wechsel); }
    if (me.engel !== undefined && !engelGesagt && !absturzT) { engelGesagt = true; if (alt) { hinweis(ENGEL, 9000); } }
    if (offen === "bsPlanW") { planMalen(); }
    if (v.uebung && v.status === "done" && wechsel) { treff(true); }
  }
  function andere(x) { var n = 0, i, t = x.treff; if (t) { for (i = 0; i < t.fertig.length; i++) { if (t.fertig[i] !== x.me.i) { n++; } } } return n; }
  function phase(alt) {
    var p = v.phase;
    $id("bsTreff").style.display = p === "lauf" || p === "rolle" ? "none" : ""; $id("bsRolle").style.display = p === "rolle" ? "" : "none";
    if (p === "rede" || p === "urteil" || p === "ende" || (p === "wahl" && alt && alt.phase === "lauf")) { $id("bsTreff").scrollTop = 0; }
    if (p !== "lauf") { $id("bsHinweis").style.opacity = 0; }
    if (p !== "ende") { endeWeg(); }
    if (!alt) { return; }
    if ((p === "rede" || p === "wahl") && alt.phase === "lauf") { ton("alarm"); brumm([120, 80, 120]); }
    else if (p === "wahl") { ton("reihe"); brumm(60); }
    else if (p === "urteil") { ton(v.treff && v.treff.raus !== null ? "platsch" : "remis"); }
    else if (p === "rolle") { ton("los"); }
    else if (p === "ende") { if (gewonnen() === null) { if (w.SND) { w.SND.end(null); } } else { endeAuf(); } }
  }
  /* Gewonnen-/Verloren-Bildschirm: mein Team in einer Reihe, ich in der Mitte. Darunter liegt schon die Übersicht mit Rollen und Chat.
     Nur wer das Ende miterlebt, sieht ihn; nach dem Neuladen und bei Abbruch kommt gleich die Übersicht. */
  function ausgang() { return v.win === "abbruch" ? "Spiel abgebrochen" : v.win === "trojaner" ? (v.imps > 1 ? "Die Trojaner gewinnen" : "Der Trojaner gewinnt") : "Die Programme gewinnen"; }
  function endeAuf() {
    var el = $id("bsEnde"), sieg = gewonnen(), l = [], i, p, wort = sieg ? "Gewonnen" : "Verloren";
    if (!w.ENDE) { if (w.SND) { w.SND.end(sieg); } return; }
    clearTimeout(absturzT); absturzT = 0; szeneWeg(); ABSTURZ.weg($id("bsAbsturz"));
    for (i = 0; i < v.p.length; i++) { p = v.p[i]; if (!!p.tro === !!v.me.tro) { l.push({ col: p.col, name: p.name, tro: !!p.tro, tot: p.tot, wie: p.wie, engel: p.engel, ich: i === v.me.i }); } }
    $id("eText").innerHTML = wort + ". " + ausgang() + ". " + esc(v.grund);
    $id("eKnopf").innerHTML = '<button type="button" id="eRaus"><i aria-hidden="true">✕</i> ' + (ueb ? "Zurück" : "Verlassen") + "</button>" + (v.host || ueb ? '<button type="button" id="eNoch"><i aria-hidden="true">↻</i> Noch einmal</button>' : '<span>Warten auf ' + esc(v.hostName) + "</span>") + (ueb ? "" : '<button type="button" id="eMehr">Rollen und Chat</button>');
    el.style.display = "";
    if (schluss) { schluss.halt(); }
    schluss = w.ENDE.spielen(el.getElementsByTagName("canvas")[0], { sieg: sieg, titel: wort, satz: ausgang(), grund: v.grund, farbe: (w.UI && w.UI.accent) || "#1F3A5F", reihe: l,
      ruhig: !!(w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches), ton: function (n) { if (n === "sieg" || n === "niederlage") { if (w.SND) { w.SND.end(sieg); } } else { ton(n); } } });
    $id(ueb || v.host ? "eNoch" : "eMehr").focus();
  }
  function endeWeg() { if (schluss) { schluss.halt(); schluss = null; } if ($id("bsEnde")) { $id("bsEnde").style.display = "none"; } }
  function endeKlick(e) {
    var t = e.target; while (t && t !== this && t.nodeName !== "BUTTON") { t = t.parentNode; } if (!t || t === this) { return; }
    if (t.id === "eRaus") { verlassen(); } else if (t.id === "eNoch") { nochmal(); } else { endeWeg(); $id("bsTreff").scrollTop = 0; }
  }
  function nochmal() { if (ueb) { ueben(uebTro); } else { senden({ a: "again" }); } }
  function gewonnen() { return v.win === "abbruch" ? null : (v.win === "trojaner") === v.me.tro; }
  function platz(id) { var i; for (i = 0; i < K.AUFGABE.length; i++) { if (K.AUFGABE[i].id === id) { return K.AUFGABE[i]; } } return null; }

  function hud() {
    var me = v.me, sab = v.sab, el = $id("bsAlarm"), h = "", i, n, s;
    liste();
    if (sab) { h = sab.art === "licht" ? "Licht aus: Generator im Raum Strom starten" : "Überhitzung in " + sab.left + " s · " + sab.ok.length + " von 2 Ventilen offen"; }
    if (el.innerHTML !== h) { el.innerHTML = h; } el.style.display = h ? "" : "none";
    $id("bsKarte").innerHTML = me.tro ? "Sabotage" : "Karte";
    el = $id("bsChatAuf"); el.style.display = v.write === "geist" ? "" : "none"; el.innerHTML = "Chat" + (neueNachrichten && offen !== "bsGeistW" ? " (" + neueNachrichten + ")" : "");
    el = $id("bsSchacht"); h = "";
    if (me.duct !== null) { for (n = 0; n < K.NETZ.length; n++) { if (K.NETZ[n].indexOf(me.duct) >= 0) { for (i = 0; i < K.NETZ[n].length; i++) { s = K.NETZ[n][i]; if (s !== me.duct) { h += '<button type="button" id="bsS' + s + '" data-k="' + s + '">' + K.raumBei(K.SCHACHT[s][0], K.SCHACHT[s][1]).name + "</button>"; } } } } h += '<button type="button" class="gelb" id="bsS" data-k="-1">Heraus</button>'; }
    if (el.getAttribute("data-h") !== String(me.duct)) { el.setAttribute("data-h", me.duct); el.innerHTML = h; el.style.display = h ? "" : "none"; klasse(); }
    el = $id("bsKill"); el.style.display = (me.tro && !me.tot) || me.engel !== undefined ? "" : "none"; el.className = el.className.replace(/ ?\bengel\b/, "") + (me.engel !== undefined ? " engel" : ""); $id("bsTu").style.display = me.duct === null ? "" : "none";
  }
  function liste() {
    var me = v.me, i, a, h = "", st = v.stand, mehr = {};
    if (me.tot) { h += "<li>Du bist ein Geist: " + (me.tro ? "Sabotieren geht noch." : "Deine Aufgaben zählen weiter.") + "</li>"; }
    if (me.engel !== undefined) { h += '<li class="t">Du bist der Schutzengel: Geh zu jemandem hin und drück „Schutz“.</li>'; }
    if (me.tro) { h += '<li class="t">Du bist der Trojaner. Die Aufgaben sind nur Tarnung:</li>'; }
    for (i = 0; i < me.todo.length; i++) { a = platz(me.todo[i]); mehr[a.id] = (mehr[a.id] || 0) + 1; h += '<li class="' + (me.ok.indexOf(i) >= 0 ? "ok" : "") + '">' + a.name + (mehr[a.id] > 1 ? " (noch einmal)" : "") + " <span>" + a.raum + "</span></li>"; }
    if ($id("bsAufgaben").getAttribute("data-h") !== h) { $id("bsAufgaben").setAttribute("data-h", h); $id("bsAufgaben").innerHTML = h; }
    $id("bsAufgaben").style.display = listeAuf ? "" : "none"; h = "Aufgaben <span>" + (me.tro ? "" : me.ok.length + " von " + me.todo.length) + (listeAuf ? " ▴" : " ▾") + "</span>"; if ($id("bsListe").getAttribute("data-h") !== h) { $id("bsListe").setAttribute("data-h", h); $id("bsListe").innerHTML = h; }
    $id("bsListe").setAttribute("aria-expanded", listeAuf); $id("bsBalken").style.width = (st[1] ? st[0] / st[1] * 100 : 0) + "%";
  }

  /* vor jedem Bild: was ist in der Nähe? */
  function takt() {
    if (!v || !v.me || !feld) { return; }
    var me = v.me, S = F.S, o = S.ich, b = null, i, a, l, bd = 1.35, t, lauf = v.phase === "lauf" && v.status === "running", q, off;
    S.frei = lauf && !offen && !absturzT && me.duct === null; schritte(o, me.tot || !S.frei);
    if (!lauf) { return; }
    function weit(x, y) { return Math.sqrt((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y)); }
    if (!me.tot && me.duct === null) { for (i = 0; i < S.leichen.length && !b; i++) { a = S.leichen[i]; if (weit(a[1], a[2]) < 2.3 && K.sieht(o.x, o.y, a[1], a[2], 2.6)) { b = { art: "melden", k: a[0], t: "Melden" }; } } }
    if (!b && v.sab && !me.tot) { a = K.REP[v.sab.art]; for (i = 0; i < a.length; i++) { if (v.sab.ok.indexOf(i) < 0 && weit(a[i].x, a[i].y) < 1.5) { b = { art: "reparatur", s: v.sab.art, k: i, t: "Reparieren" }; } } }
    if (!b && me.tro && !me.tot) { for (i = 0; i < K.SCHACHT.length; i++) { if (weit(K.SCHACHT[i][0], K.SCHACHT[i][1]) < 1.2) { b = { art: "schacht", k: i, t: "In den Schacht" }; } } }
    if (!b) { for (i = 0; i < me.todo.length; i++) { a = platz(me.todo[i]); l = weit(a.x, a.y); if (l < bd && me.ok.indexOf(i) < 0) { bd = l; b = { art: "aufgabe", id: a.id, k: i, t: a.name }; } } }
    if (!b && !me.tot && Math.abs(o.x - K.KNOPF.x) < 2.6 && Math.abs(o.y - K.KNOPF.y) < 1.7) { b = { art: "knopf", t: me.knopf ? "Notfall" : "Notfall (benutzt)" }; }
    t = b ? b.t : "Benutzen"; off = !b || (b.art === "knopf" && !me.knopf);
    q = t + off; if (!nah || nah.q !== q) { $id("bsTu").innerHTML = t; $id("bsTu").disabled = off; $id("bsTu").className = b && (b.art === "melden" || b.art === "knopf" || b.art === "reparatur") ? "alarm" : ""; }
    nah = { q: q, b: b };
    if (me.tro && !me.tot) {
      l = Math.ceil((coolBis - (+new Date())) / 1000); ziel = l > 0 || me.duct !== null ? -1 : F.naechster(1.6, function (k) { return v.p[k] && !v.p[k].tro && !v.p[k].tot; });
      t = "Absturz" + (l > 0 ? " " + l : ""); a = $id("bsKill"); if (a.innerHTML !== t) { a.innerHTML = t; } if (a.disabled !== (ziel < 0)) { a.disabled = ziel < 0; }
    }
    S.ziel = -1;
    if (me.engel !== undefined) {
      l = Math.ceil((engelBis - (+new Date())) / 1000); ziel = l > 0 ? -1 : F.naechster(2.5, function (k) { return v.p[k] && !v.p[k].tot; }, true); S.ziel = ziel;
      t = v.schild ? "Schutz an" : "Schutz" + (l > 0 ? " " + l : ""); a = $id("bsKill"); if (a.innerHTML !== t) { a.innerHTML = t; } if (a.disabled !== (ziel < 0)) { a.disabled = ziel < 0; }
    }
    a = me.duct !== null ? "Im Schacht" : (a = K.raumBei(o.x, o.y)) ? a.name : "Gang"; if ($id("bsOrt").innerHTML !== a) { $id("bsOrt").innerHTML = a; summen(); }
  }
  function toeten() { if (ziel < 0 || absturzT) { return; } if (v.me.engel !== undefined) { ton("lichtan"); act("schutz", { k: ziel }); } else if (v.me.tro && !v.me.tot) { ton("zisch"); act("absturz", { k: ziel }); } }
  function benutzen() {
    var b = nah && nah.b; if (!b || offen || absturzT || v.phase !== "lauf") { return; }
    if (b.art === "aufgabe") { aufgabe(b.id, b.k, ""); }
    else if (b.art === "reparatur") { aufgabe(b.s, b.k, b.s); }
    else if (b.art === "schacht") { ton("ratsche"); act("schacht", { k: b.k }); }
    else if (b.art === "melden") { act("melden", { k: b.k }); }
    else if (v.me.knopf) { act("knopf"); }
  }
  function aufgabe(id, k, art) {
    var g = AUFGABEN[id]; auf("bsFenster"); $id("bsFT").innerHTML = g.titel; $id("bsFH").innerHTML = g.hilfe + (v.me.tro && !art ? " (Tarnung, zählt nicht)" : "");
    var m = mini = g.start($id("bsMini"), function () {
      if (mini !== m) { return; } zu(); ton("bonus");
      if (art) { act("reparatur", { art: art, k: k }); } else if (v.me.tro) { hinweis("Gut getarnt. Für die Programme zählt das nicht."); } else { hinweis(g.titel + ": erledigt."); act("aufgabe", { k: k }); }
    });
    m.art = art; m.k = k; $id("bsFZu").focus();
  }

  /* ---------- Karte und Sabotage ---------- */
  function planAuf() { if (v.phase !== "lauf") { return; } auf("bsPlanW"); $id("bsSab").setAttribute("data-h", ""); planMalen(); $id("bsPZu").focus(); }
  function planMalen() {
    var me = v.me, h = "", i, aus = me.sabAb > 0 || v.sab, tz = me.tuerAb > 0 || v.tuer; F.plan($id("bsPlan"));
    $id("bsPT").innerHTML = me.tro ? "Karte und Sabotage" : "Karte";
    if (me.tro) {
      h = '<button type="button" class="rot" id="bsA1" data-s="licht"' + (aus ? " disabled" : "") + '>Licht aus</button><button type="button" class="rot" id="bsA2" data-s="kuehlung"' + (aus ? " disabled" : "") + ">Kühlung kaputt</button><p>" + (v.sab ? "Eine Sabotage läuft gerade." : me.sabAb > 0 ? "Wieder bereit in " + me.sabAb + " s." : "Bereit.") +
        "</p><p>Türen eines Raums zuschlagen" + (v.tuer ? ", gerade zu." : me.tuerAb > 0 ? ", bereit in " + me.tuerAb + " s:" : ":") + "</p>";
      for (i = 0; i < K.RAUM.length; i++) { h += '<button type="button" class="still" id="bsR' + i + '" data-r="' + K.RAUM[i].id + '"' + (tz ? " disabled" : "") + ">" + K.RAUM[i].name + "</button>"; }
    }
    if ($id("bsSab").getAttribute("data-h") !== h) { $id("bsSab").setAttribute("data-h", h); neuZeichnen(function () { $id("bsSab").innerHTML = h; }); }
    $id("bsPH").innerHTML = me.tro ? "Rot: Schächte und ihre Verbindungen. Der Punkt mit weißem Rand bist du." : "Gelb: offene Aufgaben" + (v.sab ? ", rot: hier wird repariert" : "") + ". Der Punkt mit weißem Rand bist du.";
  }

  /* ---------- Erwischt ---------- */
  var ENGEL = "Du bist der Schutzengel! Geh zu einem Mitspieler und drück „Schutz“: 10 Sekunden lang kann ihn niemand abstürzen lassen. Deine Aufgaben zählen weiter.";
  /* Erst die kurze Todesszene, dann der Absturzbildschirm passend zum System. Antippen überspringt. */
  function erwischt() {
    zu(); clearTimeout(absturzT); summt(false); brumm([200, 100, 300]); var cv = $id("bsSzene");
    if (!w.SZENE || (w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches)) { ton("rechneraus"); absturzbild(); return; }
    cv.style.display = ""; absturzT = setTimeout(absturzbild, 3600);      // falls der Browser gerade nicht zeichnet
    szene = w.SZENE.spielen(cv, { art: Math.floor(Math.random() * 3), opfer: v.p[v.me.i].col, ton: ton }, absturzbild);
  }
  function szeneWeg() { if (szene) { szene.halt(); szene = null; } if ($id("bsSzene")) { $id("bsSzene").style.display = "none"; } }
  function absturzbild() { clearTimeout(absturzT); absturzT = 0; if (!feld) { return; } szeneWeg(); ABSTURZ.zeigen($id("bsAbsturz"), ABSTURZ.system(), "Bluescreen"); absturzT = setTimeout(geistWerden, 6500); $id("bsGeist").focus(); }
  function geistWerden() { clearTimeout(absturzT); absturzT = 0; if (!feld) { return; } ABSTURZ.weg($id("bsAbsturz")); if (v.phase === "lauf") { if (v.me.engel !== undefined) { engelGesagt = true; hinweis(ENGEL, 9000); } else { hinweis("Du bist jetzt ein Geist: Du kommst durch Wände und siehst alles. Deine Aufgaben zählen weiter.", 6000); } $id("bsCv").focus(); } }

  /* ---------- Rolle, Besprechung, Ende ---------- */
  function leute(namen) { return namen.length > 1 ? namen.slice(0, -1).join(", ") + " und " + namen[namen.length - 1] : namen[0] || ""; }
  function rolle() {
    var el = $id("bsRolle"), me = v.me, h = "", i, mit = []; if (el.getAttribute("data-v") === v.code + me.tro + v.log[0] && el.innerHTML) { $id("bsRZ").innerHTML = v.left; return; }
    el.setAttribute("data-v", v.code + me.tro + v.log[0]);
    for (i = 0; i < v.p.length; i++) { if (i !== me.i && v.p[i].tro) { mit.push(v.p[i]); } }
    h = '<div class="bs-innen"><p>Du bist</p><h2>' + (me.tro ? (v.imps > 1 ? "ein" : "der") + " Trojaner" : "ein Programm") + "</h2>" + kopf(v.p[me.i].col) + mit.map(function (p) { return kopf(p.col); }).join("") +
      "<p>" + (me.tro ? (mit.length ? "Zusammen mit " + esc(leute(mit.map(function (p) { return p.name; }))) + ". " : "") + "Bring die Programme zum Absturz, ohne dass es jemand sieht. Durch die Schächte bist du schnell woanders." : "Erledige deine Aufgaben und achte darauf, wer sich seltsam benimmt.") + "</p><p>" + esc(v.log[0]) + '</p><p>Los geht es in <b id="bsRZ">' + v.left + "</b> s</p></div>";
    el.innerHTML = h; koepfe(el);
  }
  function treff(ganz) {
    var done = v.status === "done", t = v.treff, me = v.me, h, i, k, p, st = {}, titel, unter = "", uhr = v.left !== null ? '<div class="bs-uhr" id="tUhr">' + zeit(v.left) + "</div>" : "", s = v.ver + "|" + v.phase + "|" + v.blk, waehlt = v.phase === "wahl" && !me.tot;
    if (!ganz && s === tsig) { if ($id("tUhr") && v.left !== null) { $id("tUhr").innerHTML = zeit(v.left); } return; }
    tsig = s;
    if (done) {
      titel = ausgang(); unter = v.grund;
    } else if (v.phase === "urteil") { titel = v.log[v.log.length - 1]; unter = "Gleich geht es weiter."; }
    else {
      titel = t.leiche !== null ? esc(v.p[t.leiche].name) + " ist abgestürzt" : "Notfall-Besprechung";
      titel = v.phase === "wahl" ? "Wer ist der Trojaner?" : titel; unter = (t.leiche !== null ? "Gefunden von " : "Gerufen von ") + v.p[t.von].name + ". " + (v.phase === "wahl" ? (me.tot ? "Geister stimmen nicht ab." : (t.mein === null ? "Tipp eine Figur an oder enthalte dich." : t.mein < 0 ? "Du enthältst dich." : "Du hast " + v.p[t.mein].name + " gewählt.") + " Ändern geht, bis alle gewählt haben.") : v.cfg.mode === "tisch" ? "Redet miteinander, dann stimmt ihr ab." : v.write === "quick" ? "Beratet euch mit den fertigen Sätzen, dann stimmt ihr ab." : "Schreibt im Chat, dann stimmt ihr ab.");
    }
    if (v.phase === "wahl" || v.phase === "rede" || v.phase === "urteil" || done) { if (titel.indexOf("&") < 0) { titel = esc(titel); } }
    $id("tKopf").innerHTML = '<div class="bs-kopf"><div class="bs-wer"><h2>' + titel + "</h2><p>" + esc(unter) + "</p></div>" + uhr + "</div>";
    if (t && t.votes) { for (i = 0; i < t.votes.length; i++) { k = t.votes[i][1]; (st[k] = st[k] || []).push(v.p[t.votes[i][0]].name); } }
    h = "";
    for (i = 0; i < v.p.length; i++) {
      p = v.p[i]; if (ueb && i) { break; }
      k = done ? (p.tro ? "Trojaner" : "Programm") + (p.wie === "absturz" ? ", abgestürzt" : p.wie === "quarantaene" ? ", in Quarantäne" : p.wie === "weg" ? ", gegangen" : "") + (p.engel ? ", Schutzengel" : "")
        : p.tot ? { absturz: "abgestürzt", quarantaene: "in Quarantäne", weg: "gegangen" }[p.wie] || "raus" : t && t.fertig.indexOf(i) >= 0 && v.phase !== "urteil" ? (v.phase === "wahl" ? "hat gewählt" : "bereit") : "";
      if (!done && p.tro && (me.tro || p.tot)) { k = "Trojaner" + (k ? ", " + k : ""); }
      if (st[i]) { k += (k ? " · " : "") + "Stimmen: " + st[i].join(", "); }
      s = kopf(p.col, p.tot) + "<b>" + esc(p.name) + (i === me.i ? " (du)" : "") + "</b><small>" + (p.bot === 1 ? '<span class="bs-bot">Bot</span> ' : "") + esc(k) + (blocked(p.pid) ? " (blockiert)" : "") + "</small>" + (waehlt && t.mein === i ? '<span class="bs-meine">✓ Deine Wahl</span>' : "");
      h += waehlt && !p.tot ? '<button type="button" id="bsP' + i + '" data-i="' + i + '" class="' + (t.mein === i ? "wahl" : "") + '" aria-pressed="' + (t.mein === i) + '">' + s + "</button>" : '<div class="p' + (p.tot ? " tot" : "") + (t && t.raus === i ? " wahl" : "") + '">' + s + dots(p.pid, p.name) + "</div>";
    }
    neuZeichnen(function () { $id("tLeute").innerHTML = h; }); koepfe($id("tLeute"));
    h = "";
    if (v.phase === "rede" && !me.tot) { h = t.fertig.indexOf(me.i) < 0 ? '<button type="button" class="gelb" id="tBereit">Bereit zur Abstimmung</button>' : "<p>Du bist bereit. Sobald alle bereit sind, stimmt ihr ab.</p>"; }
    if (waehlt) { h = '<button type="button" id="tNiemand" class="' + (t.mein === -1 ? "gelb" : "still") + '" aria-pressed="' + (t.mein === -1) + '">' + (t.mein === -1 ? "✓ Du enthältst dich" : "Enthalten") + "</button><p>Enthalten sich die meisten oder steht es unentschieden, muss niemand gehen.</p>"; }
    if (v.phase === "urteil" && st[-1]) { h = "<p>Enthalten: " + esc(st[-1].join(", ")) + "</p>"; }
    if (done) { h = (v.host ? '<button type="button" class="gelb" id="tNochmal">Noch einmal</button>' : "<p>" + esc(v.hostName) + " kann eine neue Runde starten.</p>") + '<button type="button" class="still" id="tRaus">' + (ueb ? "Zurück" : "Runde verlassen") + "</button>"; if (ueb) { $id("tLeute").innerHTML = ""; } }
    neuZeichnen(function () { $id("tKnopf").innerHTML = h; });
    k = v.write === "quick"; $id("tChat").style.display = v.cfg.mode === "chat" || k || chat.length ? "" : "none"; feld.querySelector("#tChat .bs-sag").style.display = v.write && !k ? "" : "none";
    feld.querySelector("#tChat h3").innerHTML = v.write === "geist" ? "Chat (du schreibst nur an die Geister)" : k ? (v.cfg.mode === "chat" ? "Quick Chat" : "Quick Chat mit den Bots") : "Chat";
    $id("tQuick").style.display = k ? "" : "none"; if (k) { quick(); }
    if (ganz) { chatZeigen(); }
  }
  /* Quick Chat: Gruppe → Satz → Person → Raum. Die Sätze kommen vom Server (BOT_SATZ in _bluescreenbot.php) */
  function quick() {
    var h = "", i, x, gr = [], el = $id("tQuick"), t; if (!saetze) { return; }
    for (i = 0; i < saetze.length; i++) { if (gr.indexOf(saetze[i][1]) < 0) { gr.push(saetze[i][1]); } }
    if (!qc.gr) { qc.gr = gr[0]; }
    if (!qc.satz) {
      h = '<div class="bs-gr" role="tablist">'; for (i = 0; i < gr.length; i++) { h += '<button type="button" role="tab" id="qG' + i + '" data-g="' + gr[i] + '" aria-selected="' + (gr[i] === qc.gr) + '" class="' + (gr[i] === qc.gr ? "gelb" : "still") + '">' + gr[i] + "</button>"; } h += "</div>";
      for (i = 0; i < saetze.length; i++) { x = saetze[i]; if (x[1] === qc.gr) { h += '<button type="button" id="qS' + i + '" data-q="' + i + '">' + x[2].replace("{p}", "…").replace("{r}", "in …").replace("….", "…") + "</button>"; } }
    } else {
      t = qc.satz[2].replace("{p}", qc.wer >= 0 ? v.p[qc.wer].name : "…").replace("{r}", "in …").replace("….", "…");
      h = "<p><b>" + esc(t) + "</b> " + (qc.wer < 0 && qc.satz[2].indexOf("{p}") >= 0 ? "Wer?" : "Wo?") + "</p>";
      if (qc.wer < 0 && qc.satz[2].indexOf("{p}") >= 0) { for (i = 0; i < v.p.length; i++) { if (i !== v.me.i) { h += '<button type="button" id="qP' + i + '" data-p="' + i + '"' + (v.p[i].tot ? ' class="still"' : "") + ">" + esc(v.p[i].name) + "</button>"; } } }
      else { for (i = 0; i < K.RAUM.length; i++) { h += '<button type="button" id="qR' + i + '" data-r="' + K.RAUM[i].id + '">' + K.RAUM[i].name + "</button>"; } h += '<button type="button" id="qR9" data-r="gang">Gang</button>'; }
      h += '<button type="button" class="still" id="qZ" data-z="1">Zurück</button>';
    }
    if (el.getAttribute("data-h") !== h) { el.setAttribute("data-h", h); neuZeichnen(function () { el.innerHTML = h; }); }
  }
  function quickKlick(b) {
    var a = function (n) { return b.getAttribute(n); }, r = "", x;
    if (a("data-g")) { qc.gr = a("data-g"); quick(); return; }
    if (a("data-z")) { qc.satz = null; qc.wer = -1; quick(); return; }
    if (a("data-q")) { qc.satz = saetze[+a("data-q")]; qc.wer = -1; } else if (a("data-p")) { qc.wer = +a("data-p"); } else if (a("data-r")) { r = a("data-r"); }
    x = qc.satz; ton("klick");
    if ((x[2].indexOf("{p}") >= 0 && qc.wer < 0) || (x[2].indexOf("{r}") >= 0 && !r)) { quick(); return; }
    senden({ a: "satz", s: x[0], w: qc.wer, r: r }); qc.satz = null; qc.wer = -1; quick(); $id("tChat").scrollIntoView(false);
  }
  function treffKlick(e) {
    var wurzel = $id("bsTreff"), i = mitAttr(e, "data-i", wurzel), bl = mitAttr(e, "data-bl", wurzel), a = mitAttr(e, "data-auf", wurzel), q = e.target, t = q.id;
    while (q && q !== wurzel && q.tagName !== "BUTTON") { q = q.parentNode; }
    if (q && q.parentNode && /^q[GSPRZ]/.test(q.id)) { quickKlick(q); return; }
    if (bl) { blToggle(bl.getAttribute("data-bl")); }
    else if (a) { a = chat[+a.getAttribute("data-auf")]; a.auf = !a.auf; chatZeigen(true); }
    else if (i) { ton("klick"); act("stimme", { k: i.getAttribute("data-i") }); }
    else if (t === "tNiemand") { ton("klick"); act("stimme", { k: -1 }); }
    else if (t === "tBereit") { act("bereit"); }
    else if (t === "tNochmal") { nochmal(); }
    else if (t === "tRaus") { verlassen(); }
  }
  function chatZeigen(bleib) {
    var el = feld.querySelectorAll(".bs-chat"), h = "", i, m, b, k, unten;
    for (i = 0; i < chat.length; i++) {
      m = chat[i]; b = blocked(m.pid); if (i && m.b > chat[i - 1].b) { h += "<hr>"; }          // neue Besprechung
      if (b && !m.auf) { h += '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + esc(m.name) + " (blockiert) – anzeigen</button></div>"; continue; }
      h += "<div" + (m.ch === "geist" ? ' class="g"' : "") + "><b>" + esc(m.name) + (m.ch === "geist" ? " (Geist)" : "") + "</b>" + esc(m.x) + (b ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + "</div>";
    }
    for (k = 0; k < el.length; k++) { unten = el[k].scrollHeight - el[k].scrollTop - el[k].clientHeight < 60; el[k].innerHTML = h || '<div class="g">Noch keine Nachrichten.</div>'; if (!bleib || unten) { el[k].scrollTop = 1e6; } }
    if (v.phase !== "lauf" || offen === "bsGeistW") { neueNachrichten = 0; }
  }

  w.__bs = { v: function () { return v; }, feld: F, mini: function () { return mini; }, offen: function () { return offen; }, nah: function () { return nah; }, act: act };   // Testhaken

  /* ---------- Los ---------- */
  var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), saved = ls("bs.game");
  if (m && server) {
    if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    join(m[1]);
  } else if (!w.OFFEN || !w.OFFEN.start("bluescreen", offenJoin, normal)) { normal(); }
  function normal(msg) {
    if (!saved || !server || !ls("lb.token")) { home(msg); return; }
    box.innerHTML = '<p class="muted">Verbinde …</p>'; anmelden({ a: "enter", code: saved }, function (e, r) { if (e) { home(msg); } else { betreten(r); } });
  }
  if (typeof onLeave === "function") { onLeave(stop); }
})(window, document);
