/* edding – Werwolf. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/werwolf/werwolf.js). Braucht design.js und common.js ($, store, rnd).

   Drei Spielarten:
     online  – jeder an seinem Handy, mit Chat (Server /api/ww.php)
     tisch   – jeder mit Handy am selben Tisch, Diskussion mündlich, optional Sprachansage beim Gastgeber
     hilfe   – Spielleiter-Hilfe auf einem Gerät, ohne Server (auch auf GitHub Pages)
   Spielleitung online/am Tisch: die App oder ein Mensch (spielt nicht mit, sieht alles).
   Blockierte Personen (assets/blockieren.js): v.blk = Spieler-Nummern der von mir Blockierten, v.ask = über die ich in der Lobby noch
   entscheiden muss. Ihre Chat-Nachrichten sind zugeklappt. */
(function (w, d) {
  "use strict";
  var API = "/api/ww.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net";
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var helperBusy = function () { return false; };
  /* für live.js: keine Hinweise auf Spielersuche, solange man in einer Werwolf-Runde ist */
  w.WW = { busy: function () { return !!gid || helperBusy(); } };
  var box = $("#ww"), v = null, gid = 0, timer = 0, busy = false, chatId = 0, chat = [], chatCh = "dorf", lastStep = "", reveal = false, pickSel = [], cfgTimer = 0;
  var ROLES = [
    ["wolf", "Werwolf", "Wacht nachts mit dem Rudel auf und sucht ein Opfer aus."],
    ["dorf", "Dorfbewohner", "Keine besondere Fähigkeit."],
    ["seherin", "Seherin", "Sieht jede Nacht die Rolle eines Spielers."],
    ["hexe", "Hexe", "Ein Heil- und ein Gifttrank, jeder einmal."],
    ["jaeger", "Jäger", "Nimmt beim Tod jemanden mit."],
    ["amor", "Amor", "Macht in der ersten Nacht zwei Spieler zum Liebespaar."],
    ["maedchen", "Mädchen", "Kann blinzeln, während die Wölfe wählen – mit Risiko."],
    ["schutz", "Beschützer", "Schützt jede Nacht einen Spieler, nicht zweimal denselben hintereinander."],
    ["alter", "Dorfältester", "Überlebt den ersten Wolfsangriff."],
    ["weiss", "Weißer Werwolf", "Jagt mit dem Rudel, will allein gewinnen."],
    ["kind", "Wildes Kind", "Wird zum Werwolf, wenn sein Vorbild stirbt."]
  ];
  var TEAMS = { dorf: "Dorf", wolf: "Werwölfe", allein: "Allein" };
  var WAKE = { nie: "Wird nicht geweckt", erste: "Nur in der ersten Nacht", jede: "Jede Nacht" };
  var TIE = { niemand: "Niemand stirbt", stich: "Stichwahl", hauptmann: "Hauptmann entscheidet", zufall: "Zufall" };

  /* ---------- Hilfen ---------- */
  function ls(k, val) {
    try {
      if (val === undefined) { return w.localStorage.getItem(k); }
      if (val === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, val); }
    } catch (e) {}
    return null;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function post(url, params, cb) {
    var x = new XMLHttpRequest(), body = [], k;
    params.token = ls("lb.token") || "";
    for (k in params) { if (Object.prototype.hasOwnProperty.call(params, k) && params[k] != null) { body.push(k + "=" + encodeURIComponent(params[k])); } }
    x.open("POST", url, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 12000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var data = null;
      try { data = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && data) { cb(null, data, 200); }
      else { cb((data && data.error) || (x.status === 429 ? "Kurz warten …" : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status, data); }
    };
    x.ontimeout = function () { cb("Zeitüberschreitung", null, 0); };
    x.send(body.join("&"));
  }
  function q(sel) { return box.querySelector(sel); }
  function on(sel, fn) { var e = q(sel); if (e) { e.onclick = fn; } }
  function closestAttr(e, attr) { var t = e.target || e.srcElement; while (t && t !== box && !(t.getAttribute && t.getAttribute(attr) != null)) { t = t.parentNode; } return t && t !== box ? t : null; }
  function fmt(s) { s = Math.max(0, s | 0); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }
  function roleName(k) { for (var i = 0; i < ROLES.length; i++) { if (ROLES[i][0] === k) { return ROLES[i][1]; } } return k; }
  function say(text) {
    try {
      if (!w.speechSynthesis || !w.SpeechSynthesisUtterance) { return; }
      var u = new w.SpeechSynthesisUtterance(text); u.lang = "de-DE"; u.rate = 0.95;
      w.speechSynthesis.cancel(); w.speechSynthesis.speak(u);
    } catch (e) {}
  }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }

  var CSS = ".ww h2{font-size:19px;margin:16px 0 8px}.ww h3{font-size:16px;margin:12px 0 6px}.ww p{margin:0 0 8px}" +
    ".ww .row{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;margin:0 -3px}" +
    ".ww .row>*{margin:0 3px 6px}.ww .btn{min-height:42px}.ww .grow{-ms-flex:1 1 auto;flex:1 1 auto}" +
    ".ww .big{display:block;width:100%;min-height:52px;margin:0 0 8px;font-size:17px}" +
    ".ww .card{padding:14px;margin:0 0 10px}.ww .muted{opacity:.75;font-size:14px}" +
    ".ww .pl{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:9px 10px;margin:0 0 6px;border-radius:12px;cursor:pointer;border:2px solid transparent}" +
    ".ww .pl .nm{-ms-flex:1 1 auto;flex:1 1 auto;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".ww .pl .ww-tg{font-size:12px;margin-left:6px;padding:2px 7px;border-radius:999px;white-space:nowrap}" +
    ".ww .pl.dead .nm{text-decoration:line-through;opacity:.6}.ww .pl.dis{cursor:default}" +
    ".ww .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px}" +
    ".ww .phase{text-align:center;padding:16px 10px;border-radius:16px;margin:0 0 10px}.ww .phase b{display:block;font-size:22px}.ww .phase span{font-size:15px}" +
    ".ww .rcard{text-align:center;padding:18px;border-radius:16px;margin:0 0 10px;cursor:pointer}.ww .rcard b{display:block;font-size:24px;margin:4px 0}" +
    ".ww .cnt{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:6px 0;border-bottom:1px solid rgba(128,128,128,.2)}" +
    ".ww .cnt .t{-ms-flex:1 1 auto;flex:1 1 auto;min-width:0}.ww .cnt .t small{display:block;opacity:.7;font-size:13px}" +
    ".ww .cnt button{width:40px;height:40px;min-height:40px;padding:0;font-size:20px;margin-left:6px}.ww .cnt .n{width:30px;text-align:center;font-weight:700}" +
    ".ww input[type=text],.ww input[type=number],.ww select,.ww textarea{width:100%;box-sizing:border-box;margin:0 0 8px;padding:9px 10px;font:inherit;font-size:16px}" +
    ".ww .log{max-height:260px;overflow:auto;font-size:14px}.ww .log div{padding:4px 0;border-bottom:1px solid rgba(128,128,128,.15)}" +
    ".ww .chat{max-height:300px;overflow:auto;font-size:15px;margin:0 0 8px}.ww .chat div{padding:3px 0}.ww .chat b{margin-right:6px}" +
    ".ww .chat .bl-dots{height:24px;width:32px;line-height:20px;margin-right:4px}.ww .pl .bl-dots{-ms-flex:none;flex:none;margin:-6px -4px -6px 4px}" +
    ".ww .tabs{margin:0 -3px 8px}.ww .tabs .btn{min-height:36px;padding:6px 12px;margin:0 3px}" +
    ".ww .qr{display:block;width:160px;height:160px;background:#fff;padding:6px;border-radius:8px;image-rendering:pixelated;-ms-interpolation-mode:nearest-neighbor}" +
    ".ww .code{font-size:32px;font-weight:800;letter-spacing:.14em}.ww .err{min-height:18px;font-size:14px}.ww .err:empty{display:none}" +
    ".ww label.ck{display:block;padding:6px 0;cursor:pointer}.ww label.ck input{margin-right:8px;width:auto}" +
    ".ww .cover{position:fixed;left:0;top:0;right:0;bottom:0;z-index:70;padding:20% 20px 0;text-align:center}";
  function colors(c) {
    return ".ww .pl{background:" + c.sf2 + "}.ww .pl.sel{border-color:" + c.act + "}.ww .pl .ww-tg{background:" + c.acs + "}" +
      ".ww .pl .ww-tg.w{background:" + c.err + ";color:#fff}.ww .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.ww .dot.off{background:" + c.mu + "}" +
      ".ww .phase{background:" + c.acs + "}.ww .phase.night{background:#1b2240;color:#e8ecff}.ww .rcard{background:" + c.sf2 + "}" +
      ".ww .err{color:" + c.err + "}.ww .code{color:" + c.link + "}.ww .cover{background:" + c.bg + ";color:" + c.tx + "}" +
      ".ww input[type=text],.ww input[type=number],.ww select,.ww textarea{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}" +
      ".ww .mine{color:" + c.link + "}";
  }
  (function () {
    var s = d.createElement("style");
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
    box.className = (box.className ? box.className + " " : "") + "ww";
  })();

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); gid = 0; v = null; ls("ww.game", null);
    var h = '<h2>Werwolf</h2><p class="muted">Das Dorf gegen die Werwölfe – mit eigenem Handy online oder am Tisch, oder als Hilfe für den Spielleiter auf einem Gerät.</p>';
    if (server) {
      h += '<button type="button" class="btn big" id="wNew">Runde erstellen</button>' +
        '<div class="row"><input type="text" class="grow" id="wCode" maxlength="6" placeholder="Code" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="wJoin">Beitreten</button></div><div id="wOffen"></div>';
    } else {
      h += '<p class="muted">Online und am Tisch mit eigenem Handy geht nur auf dem edding-Server (edding.sytes.net).</p>';
    }
    h += '<button type="button" class="btn tonal big" id="wHelp">Spielleiter-Hilfe (ein Gerät)</button><p class="err" id="wErr">' + esc(msg || "") + "</p>";
    box.innerHTML = h;
    on("#wNew", function () { needName(function () { post(API, { a: "create" }, function (e, r) { if (e) { err(e); return; } enter(r.game); }); }); });
    on("#wJoin", function () { join(q("#wCode").value); });
    if (w.OFFEN) { w.OFFEN.liste(q("#wOffen"), "werwolf", offenJoin); }
    on("#wHelp", function () { Helper.open(); });
  }
  function err(m) { var e = q("#wErr") || q(".err"); if (e) { e.innerHTML = esc(m); } else if (m) { toastMsg(m); } }
  function join(code) {
    code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 6) { err("Der Code hat 6 Zeichen."); return; }
    needName(function () { joinGo(code, false); });
  }
  function offenJoin(id) { needName(function () { joinGo(null, false, id); }); }   // aus „Offene Runden“ (offen.js)
  function joinGo(code, ok, offen) {
    post(API, { a: "join", code: code, offen: offen, ok: ok ? 1 : null }, function (e, r, status, x) {
      if (x && x.blocked && w.BL) { w.BL.join(x.blocked, function (y) { if (y) { joinGo(code, true); } else { home(); } }); return; }
      if (e) { home(e); return; }
      enter(r.game);
    });
  }
  function needName(next) {
    if (ls("lb.token")) { next(); return; }
    post(LB, { a: "me" }, function (e, r) {
      if (r && r.token) { ls("lb.token", r.token); ls("lb.name", r.name); next(); return; }
      box.innerHTML = '<h2>Nickname</h2><p>Unter diesem Namen spielst du. Er gilt auch für die Ranglisten.</p>' +
        '<input type="text" id="wName" maxlength="15" placeholder="Nickname" autocomplete="nickname"><button type="button" class="btn big" id="wNameGo">Festlegen</button>' +
        '<p class="muted">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen:</p>' +
        '<div class="row"><input type="text" id="wLink" maxlength="9" placeholder="Code" style="max-width:160px;margin:0 3px 6px"><button type="button" class="btn tonal" id="wLinkGo">Übernehmen</button></div>' +
        '<button type="button" class="btn text" id="wBack">Zurück</button><p class="err" id="wErr"></p>';
      on("#wBack", function () { home(); });
      on("#wNameGo", function () {
        post(LB, { a: "register", name: String(q("#wName").value || "").replace(/^\s+|\s+$/g, "") }, function (e2, r2) {
          if (e2) { err(e2); return; } ls("lb.token", r2.token); ls("lb.name", r2.name); next();
        });
      });
      on("#wLinkGo", function () {
        post(LB, { a: "claim", code: String(q("#wLink").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") }, function (e2, r2) {
          if (e2) { err(e2); return; } ls("lb.token", r2.token); ls("lb.name", r2.name); next();
        });
      });
    });
  }

  /* ---------- Verbindung ---------- */
  /* ---------- Blockierte Personen ---------- */
  var frage = null, frageId = 0;
  function blocked(pid) { return !!(v && v.blk && v.blk.indexOf(pid) >= 0); }
  function dots(pid, name) { return w.BL && v.blk && pid && pid !== v.my ? w.BL.btn("data-bl", pid + "|" + name, name) : ""; }
  function blTag(pid) { return blocked(pid) ? ' <span class="muted">(blockiert)</span>' : ""; }
  function blToggle(val) {
    var i = val.indexOf("|"), pid = +val.slice(0, i), my = gid;
    w.BL.toggle(pid, val.slice(i + 1), blocked(pid), function (an) {
      if (!v || gid !== my) { return; }
      v.blk = v.blk.filter(function (p) { return p !== pid; }).concat(an ? [pid] : []);
      draw(); poll();
    });
  }
  function frageZu() { if (frage) { frage.close(); } frage = null; frageId = 0; }
  function fragen(r) {
    var x = w.BL && r.status === "lobby" && r.ask ? r.ask[0] : null, my = gid;
    if (!x) { frageZu(); return; }
    if (x.id === frageId) { return; }
    frageZu(); frageId = x.id;
    frage = w.BL.ask({
      title: x.name + " ist blockiert", text: x.name + (r.host ? " möchte deiner Runde beitreten. Wirklich zusammen spielen?" : " ist auch in dieser Runde. Möchtest du bleiben?"),
      yes: r.host ? "Zulassen" : "Bleiben", no: r.host ? "Nein" : "Runde verlassen",
      done: function (y) {
        frage = null;
        if (gid !== my) { return; }
        if (!y && !r.host) { post(API, { a: "leave", game: gid }, function () { home(); }); return; }
        send({ a: y ? "allow" : "deny", who: x.id }, function () { frageId = 0; });
      }
    });
  }

  function enter(id) { gid = id; ls("ww.game", String(id)); chatId = 0; chat = []; lastStep = ""; reveal = false; pickSel = []; poll(); }
  function stop() { clearTimeout(timer); timer = 0; }
  function poll() {
    stop();
    if (!gid) { return; }
    if (busy) { timer = setTimeout(poll, 400); return; }
    busy = true;
    post(API, { a: "state", game: gid, chat: chatId }, function (e, r, status) {
      busy = false;
      if (e) {
        if (status === 404 || status === 403) { home(e); return; }
        timer = setTimeout(poll, 3000); return;
      }
      update(r);
      timer = setTimeout(poll, d.hidden ? 5000 : 1500);
    });
  }
  function send(params, cb) {
    params.game = gid; params.chat = chatId;
    post(API, params, function (e, r) {
      if (e) { toastMsg(e); if (cb) { cb(e); } return; }
      update(r); if (cb) { cb(null, r); }
    });
  }
  function update(r) {
    var k;
    if (r.chat) { for (k = 0; k < r.chat.length; k++) { if (r.chat[k].id > chatId) { chat.push(r.chat[k]); chatId = r.chat[k].id; } } }
    var stepKey = r.status + r.step + r.n;
    if (stepKey !== lastStep) {
      pickSel = [];
      if (lastStep && r.status === "running" && r.cfg.mode === "tisch" && r.cfg.voice && r.host) { narrate(r); }
      if (lastStep && r.status !== "lobby" && w.navigator.vibrate) { try { w.navigator.vibrate(r.act ? [120, 80, 120] : 60); } catch (x) {} }
      lastStep = stepKey;
    }
    var same = v && v.ver === r.ver && v.status === r.status && !(r.chat && r.chat.length) && String(v.blk) === String(r.blk);
    v = r;
    fragen(r);
    if (same || focusField()) { patchLive(); return; }   // nichts Neues oder man tippt gerade: nicht alles neu zeichnen
    draw();
  }
  function focusField() { var a = d.activeElement; return a && box.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); }
  function narrate(r) {
    var t = { night: "Es wird Nacht. Alle schließen die Augen.", woelfe: "Die Werwölfe erwachen und suchen sich ein Opfer.", seherin: "Die Seherin erwacht.",
      hexe: "Die Hexe erwacht.", amor: "Amor erwacht und wählt das Liebespaar.", schutz: "Der Beschützer erwacht.", kind: "Das Wilde Kind erwacht.",
      weiss: "Der Weiße Werwolf erwacht.", rede: "Das Dorf erwacht und berät.", wahl: "Abstimmung!", stich: "Stichwahl!", hauptmann: "Wählt einen Hauptmann.",
      jaeger: "Der Jäger legt an.", ende: "Das Spiel ist vorbei." }[r.step];
    say(t || r.stepName);
  }
  function patchLive() { var t = q("#wLeft"); if (t && v && v.left != null) { t.innerHTML = fmt(v.left); } }

  /* ---------- Zeichnen ---------- */
  function draw() {
    if (!v) { return; }
    var i = q("#wMsg"), t = i ? i.value : "";
    if (v.status === "lobby") { drawLobby(); } else { drawGame(); }
    if (t && (i = q("#wMsg"))) { i.value = t; }          // angefangene Nachricht behalten
  }
  function joinUrl() {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost";
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "?raum=" + v.code;
  }
  function withQr(cb) {
    if (w.qrcode) { cb(); return; }
    var s = d.createElement("script"); s.src = "../../assets/qrcode.js"; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }

  /* Lobby: Mitspieler und Einstellungen */
  function drawLobby() {
    var c = v.cfg, h = "", i, n = v.members.length, players = c.leader === "mensch" ? n - 1 : n, roleSum = 0, k;
    for (k in c.roles) { if (c.roles.hasOwnProperty(k)) { roleSum += c.roles[k]; } }
    for (i = 0; i < c.custom.length; i++) { roleSum += c.custom[i].count; }
    h += '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + "</h3>" +
      '<p class="muted">Mitspieler öffnen Werwolf, tippen auf „Beitreten“ und geben den Code ein – oder scannen den QR-Code.</p>' +
      '<div class="row"><div><div class="code">' + esc(v.code) + '</div><span id="wQr"></span></div></div>' +
      '<button type="button" class="btn tonal" id="wCopy">Link kopieren</button></div>';
    h += "<h3>Mitspieler (" + n + ")</h3>";
    for (i = 0; i < v.members.length; i++) {
      var m = v.members[i];
      h += '<div class="pl dis"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + blTag(m.pid) + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" +
        (m.host ? '<span class="ww-tg">' + (c.leader === "mensch" ? "Spielleiter" : "Gastgeber") + "</span>" : "") +
        (v.host && !m.host ? '<button type="button" class="btn text" data-kick="' + m.pid + '" style="min-height:32px;padding:4px 10px">entfernen</button>' : "") + dots(m.pid, m.name) + "</div>";
    }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    h += "<h3>Einstellungen</h3>";
    if (!v.host) {
      h += '<div class="card">' + cfgSummary(c) + '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>";
    } else {
      h += cfgEditor(c, players, roleSum);
      h += '<button type="button" class="btn big" id="wStart"' + (players < 3 ? " disabled" : "") + '>Spiel starten</button>' +
        (players < 3 ? '<p class="muted">Es braucht mindestens 3 Mitspieler.</p>' : "");
    }
    h += '<button type="button" class="btn text" id="wLeave">Runde verlassen</button><p class="err" id="wErr"></p>';
    box.innerHTML = h;
    var dt = q("details");
    if (dt) { if (detOpen) { dt.open = true; } dt.ontoggle = function () { detOpen = dt.open; }; dt.onclick = function () { setTimeout(function () { detOpen = dt.open; }, 0); }; }
    withQr(function () {
      try { var qr = w.qrcode(0, "M"); qr.addData(joinUrl()); qr.make(); var el = q("#wQr"); if (el) { el.innerHTML = '<img class="qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">'; } } catch (e) {}
    });
    on("#wCopy", function () { var u = joinUrl(); if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(function () { toastMsg("Link kopiert"); }, function () { w.prompt("Link:", u); }); } else { w.prompt("Link:", u); } });
    if (w.OFFEN) { w.OFFEN.bind(box, function (an) { send({ a: "offen", an: an }); }); }
    on("#wLeave", function () { if (w.confirm("Runde verlassen?")) { post(API, { a: "leave", game: gid }, function () { home(); }); } });
    on("#wStart", function () { saveCfg(true, function () { send({ a: "start" }); }); });
    box.onclick = function (e) {
      var kb = closestAttr(e, "data-kick"), bl = closestAttr(e, "data-bl");
      if (bl) { blToggle(bl.getAttribute("data-bl")); return; }
      if (kb) { send({ a: "kick", who: kb.getAttribute("data-kick") }); }
    };
    if (v.host) { bindCfg(c); }
  }
  function cfgSummary(c) {
    var parts = [], k, i;
    for (i = 0; i < ROLES.length; i++) { k = ROLES[i][0]; if (c.roles[k]) { parts.push(c.roles[k] + "× " + ROLES[i][1]); } }
    for (i = 0; i < c.custom.length; i++) { parts.push(c.custom[i].count + "× " + c.custom[i].name); }
    return "<p><b>" + (c.mode === "online" ? "Online mit Chat" : "Am Tisch") + "</b> · Spielleitung: " + (c.leader === "app" ? "App" : "Mensch") + "</p>" +
      "<p>Rollen: " + esc(parts.join(", ") || "–") + " (Rest Dorfbewohner)</p>" +
      "<p class=\"muted\">Abstimmung " + (c.vote === "handy" ? "am Handy" + (c.secret ? ", geheim" : ", offen") : "mündlich") + " · Gleichstand: " + TIE[c.tie] +
      (c.captain ? " · mit Hauptmann" : "") + (c.reveal ? " · Rollen der Toten werden gezeigt" : "") + "</p>";
  }
  function cfgEditor(c, players, roleSum) {
    var h = '<div class="card">', i, r;
    h += '<label>Spielart</label><select id="cMode"><option value="online"' + (c.mode === "online" ? " selected" : "") + '>Online – jeder an seinem Handy, mit Chat</option>' +
      '<option value="tisch"' + (c.mode === "tisch" ? " selected" : "") + ">Am Tisch – jeder mit Handy, mündlich reden</option></select>" +
      '<label>Spielleitung</label><select id="cLeader"><option value="app"' + (c.leader === "app" ? " selected" : "") + ">Die App (Gastgeber spielt mit)</option>" +
      '<option value="mensch"' + (c.leader === "mensch" ? " selected" : "") + ">Ich als Spielleiter (spiele nicht mit, sehe alles)</option></select>";
    h += '<h3>Rollen <span class="muted">(' + roleSum + " von " + players + " verteilt, Rest Dorfbewohner)</span></h3>" +
      '<button type="button" class="btn tonal" id="cSuggest">Vorschlag für ' + players + " Spieler</button>";
    for (i = 0; i < ROLES.length; i++) {
      r = ROLES[i]; if (r[0] === "dorf") { continue; }
      h += '<div class="cnt"><div class="t">' + r[1] + "<small>" + r[2] + '</small></div><button type="button" class="btn tonal" data-rm="' + r[0] + '">−</button><span class="n">' + (c.roles[r[0]] || 0) +
        '</span><button type="button" class="btn tonal" data-rp="' + r[0] + '">+</button></div>';
    }
    h += "<h3>Eigene Rollen</h3>";
    for (i = 0; i < c.custom.length; i++) {
      r = c.custom[i];
      h += '<div class="cnt"><div class="t">' + esc(r.name) + "<small>" + esc(TEAMS[r.team]) + " · " + WAKE[r.wake] + (r.text ? " · " + esc(r.text) : "") + '</small></div>' +
        '<span class="n">' + r.count + '×</span><button type="button" class="btn tonal" data-cdel="' + i + '">✕</button></div>';
    }
    h += '<details><summary style="cursor:pointer;padding:6px 0">Eigene Rolle hinzufügen</summary>' +
      '<input type="text" id="nName" maxlength="30" placeholder="Name der Rolle"><textarea id="nText" maxlength="300" rows="2" placeholder="Was kann die Rolle?"></textarea>' +
      '<select id="nTeam"><option value="dorf">Team Dorf</option><option value="wolf">Team Werwölfe (wacht mit dem Rudel auf)</option><option value="allein">Spielt allein</option></select>' +
      '<select id="nWake"><option value="nie">Wird nicht geweckt</option><option value="erste">Nur in der ersten Nacht geweckt</option><option value="jede">Jede Nacht geweckt</option></select>' +
      '<div class="row"><label style="margin:0 3px 6px">Anzahl</label><input type="number" id="nCount" min="1" max="6" value="1" style="width:80px;margin:0 3px 6px"><button type="button" class="btn tonal" id="nAdd">Hinzufügen</button></div>' +
      '<p class="muted">Die App weckt eigene Rollen und fragt nach einem Ziel – was passiert, entscheidet der Spielleiter. Rollen, die geweckt werden, brauchen deshalb „Ich als Spielleiter“.</p></details>';
    h += "<h3>Tag und Abstimmung</h3>" +
      '<label class="ck"><input type="checkbox" id="cCaptain"' + (c.captain ? " checked" : "") + "> Hauptmann wählen (doppelte Stimme)</label>" +
      '<label>Abstimmung</label><select id="cVote"><option value="handy"' + (c.vote === "handy" ? " selected" : "") + '>Am Handy mit Zeitlimit</option><option value="muendlich"' + (c.vote === "muendlich" ? " selected" : "") + ">Mündlich, Spielleitung trägt ein</option></select>" +
      '<label class="ck"><input type="checkbox" id="cSecret"' + (c.secret ? " checked" : "") + "> Geheim abstimmen (niemand sieht, wer wen wählt)</label>" +
      '<label>Bei Gleichstand</label><select id="cTie">';
    for (i in TIE) { if (TIE.hasOwnProperty(i)) { h += '<option value="' + i + '"' + (c.tie === i ? " selected" : "") + ">" + TIE[i] + "</option>"; } }
    h += "</select>" +
      '<label class="ck"><input type="checkbox" id="cReveal"' + (c.reveal ? " checked" : "") + "> Rollen der Toten aufdecken</label>" +
      '<label class="ck"><input type="checkbox" id="cElder"' + (c.elderPowers ? " checked" : "") + "> Stirbt der Dorfälteste durchs Dorf, verlieren alle Dorfbewohner ihre Fähigkeiten</label>" +
      (c.mode === "tisch" ? '<label class="ck"><input type="checkbox" id="cVoice"' + (c.voice ? " checked" : "") + "> Phasen auf meinem Gerät laut ansagen</label>" : "") +
      '<div class="row"><label class="grow">Nacht je Rolle (s)<input type="number" id="cTN" min="15" max="180" value="' + c.tNight + '"></label>' +
      '<label class="grow">Beratung (s)<input type="number" id="cTT" min="0" max="1200" value="' + c.tTalk + '"></label>' +
      '<label class="grow">Abstimmung (s)<input type="number" id="cTV" min="15" max="300" value="' + c.tVote + '"></label></div>' +
      '<label>Risiko beim Blinzeln des Mädchens (%)<input type="number" id="cGirl" min="0" max="100" value="' + c.girlRisk + '"></label></div>';
    return h;
  }
  var pendingCfg = null, detOpen = false;
  function bindCfg(c) {
    var nc = JSON.parse(JSON.stringify(c));
    pendingCfg = nc;
    function ch() { clearTimeout(cfgTimer); cfgTimer = setTimeout(function () { saveCfg(false); }, 500); }
    function val(id) { var e = q(id); return e ? e.value : null; }
    function chk(id) { var e = q(id); return e ? !!e.checked : null; }
    var map = { "#cMode": function () { nc.mode = val("#cMode"); saveCfg(true); }, "#cLeader": function () { nc.leader = val("#cLeader"); saveCfg(true); },
      "#cVote": function () { nc.vote = val("#cVote"); ch(); }, "#cTie": function () { nc.tie = val("#cTie"); ch(); } };
    var k;
    for (k in map) { if (map.hasOwnProperty(k) && q(k)) { q(k).onchange = map[k]; } }
    var cks = { "#cCaptain": "captain", "#cSecret": "secret", "#cReveal": "reveal", "#cElder": "elderPowers", "#cVoice": "voice" };
    for (k in cks) { if (cks.hasOwnProperty(k) && q(k)) { (function (id, key) { q(id).onchange = function () { nc[key] = chk(id); ch(); }; })(k, cks[k]); } }
    var nums = { "#cTN": "tNight", "#cTT": "tTalk", "#cTV": "tVote", "#cGirl": "girlRisk" };
    for (k in nums) { if (nums.hasOwnProperty(k) && q(k)) { (function (id, key) { q(id).onchange = function () { nc[key] = parseInt(val(id), 10) || 0; saveCfg(true); }; })(k, nums[k]); } }
    box.onclick = function (e) {
      var b = closestAttr(e, "data-rp") || closestAttr(e, "data-rm") || closestAttr(e, "data-cdel") || closestAttr(e, "data-kick");
      var bl = closestAttr(e, "data-bl");
      if (bl) { blToggle(bl.getAttribute("data-bl")); return; }
      if (!b) { return; }
      if (b.getAttribute("data-kick")) { send({ a: "kick", who: b.getAttribute("data-kick") }); return; }
      if (b.getAttribute("data-cdel") != null) { nc.custom.splice(+b.getAttribute("data-cdel"), 1); saveCfg(true); return; }
      var key = b.getAttribute("data-rp") || b.getAttribute("data-rm"), plus = !!b.getAttribute("data-rp");
      nc.roles[key] = Math.max(0, (nc.roles[key] || 0) + (plus ? 1 : -1));
      if (!nc.roles[key]) { delete nc.roles[key]; }
      saveCfg(true);
    };
    on("#cSuggest", function () { nc.roles = suggest(v.cfg.leader === "mensch" ? v.members.length - 1 : v.members.length); saveCfg(true); });
    on("#nAdd", function () {
      var name = String(val("#nName") || "").replace(/^\s+|\s+$/g, "");
      if (!name) { err("Gib der Rolle einen Namen."); return; }
      if (nc.custom.length >= 8) { err("Höchstens 8 eigene Rollen."); return; }
      nc.custom.push({ name: name, text: val("#nText"), team: val("#nTeam"), wake: val("#nWake"), count: parseInt(val("#nCount"), 10) || 1 });
      if (val("#nWake") !== "nie" && nc.leader === "app") { nc.leader = "mensch"; toastMsg("Spielleitung auf „Mensch“ umgestellt – die Rolle wird nachts geweckt."); }
      saveCfg(true);
    });
  }
  function saveCfg(now, cb) {
    clearTimeout(cfgTimer);
    if (!pendingCfg) { if (cb) { cb(); } return; }
    var data = JSON.stringify(pendingCfg);
    post(API, { a: "cfg", game: gid, cfg: data }, function (e, r) {
      if (e) { err(e); return; }
      v = r; if (!cb || now) { draw(); } if (cb) { cb(); }
    });
  }
  /* Rollenvorschlag nach Spielerzahl */
  function suggest(n) {
    var r = {};
    r.wolf = n >= 16 ? 4 : n >= 12 ? 3 : n >= 7 ? 2 : 1;
    if (n >= 4) { r.seherin = 1; }
    if (n >= 6) { r.hexe = 1; }
    if (n >= 7) { r.jaeger = 1; }
    if (n >= 8) { r.amor = 1; }
    if (n >= 9) { r.schutz = 1; }
    if (n >= 10) { r.maedchen = 1; }
    if (n >= 11) { r.alter = 1; }
    if (n >= 13) { r.kind = 1; }
    if (n >= 14) { r.weiss = 1; r.wolf = Math.max(2, r.wolf - 1); }
    return r;
  }

  /* Laufendes Spiel */
  function pname(i) { return v.players[i] ? v.players[i].name : "?"; }
  function drawGame() {
    var h = "", me = v.me, c = v.cfg, night = v.phase === "night", i;
    if (v.status === "done") { drawEnd(); return; }
    h += '<div class="phase' + (night ? " night" : "") + '"><b>' + (night ? "Nacht " : "Tag ") + v.n + "</b><span>" + esc(v.stepName) + "</span>" +
      (v.left != null ? '<div style="font-size:26px;font-weight:700;margin-top:4px" id="wLeft">' + fmt(v.left) + "</div>" : "") +
      (v.acting > 1 && !night ? '<div class="muted">' + v.doneCount + " von " + v.acting + " fertig</div>" : "") + "</div>";
    if (me) {
      h += '<div class="rcard" id="wRole">' + (reveal ? '<span class="muted">Deine Rolle</span><b>' + esc(me.roleName) + "</b><p>" + esc(me.roleText) + "</p>" +
        '<p class="muted">Team: ' + esc(me.team) + (me.lover != null ? " · verliebt in " + esc(pname(me.lover)) : "") + (me.turned ? " · jetzt Werwolf" : "") +
        (!me.power ? " · Fähigkeit verloren" : "") + "</p>" : '<b>Rolle ansehen</b><span class="muted">Antippen – niemand soll mitlesen</span>') +
        (!me.alive ? '<p><b>Du bist tot.</b> Bitte nichts verraten.</p>' : "") + "</div>";
    }
    h += actionHtml();
    if (v.mod || (v.host && (v.step === "rede" || v.waitMod))) { h += modHtml(); }
    if (v.wolfVotes && v.wolfVotes.length) {
      h += '<div class="card"><h3 style="margin-top:0">Rudel</h3>';
      for (i = 0; i < v.wolfVotes.length; i++) { h += "<div>" + esc(v.wolfVotes[i][0]) + " → " + esc(v.wolfVotes[i][1]) + "</div>"; }
      h += "</div>";
    }
    h += "<h3>Dorf</h3>" + playerList(false);
    if (c.mode === "online") { h += chatHtml(); }
    h += "<h3>Ereignisse</h3><div class=\"log card\">";
    var lg = [], k;
    for (k = 0; k < v.priv.length; k++) { lg.push('<div class="mine">' + esc(v.priv[k].t) + "</div>"); }
    for (k = v.log.length - 1; k >= 0 && k >= v.log.length - 30; k--) { lg.push("<div>" + esc(v.log[k].t) + "</div>"); }
    h += (v.priv.length ? "<p class=\"muted\" style=\"margin:0\">Nur für dich:</p>" : "") + lg.join("") + "</div>";
    if (v.host && !v.mod) { h += '<button type="button" class="btn text" id="wAbort">Spiel abbrechen</button>'; }
    box.innerHTML = h;
    bindGame();
    var cl = q(".chat"); if (cl) { cl.scrollTop = 1e6; }
  }
  function playerList(pick, filter, multi) {
    var h = "", i, p, sel, cls, vt = {};
    if (v.votes) { for (i = 0; i < v.votes.length; i++) { var t = v.votes[i][1]; if (t != null) { vt[t] = (vt[t] || []).concat([pname(v.votes[i][0])]); } } }
    for (i = 0; i < v.players.length; i++) {
      p = v.players[i];
      if (filter && !filter(i)) { continue; }
      sel = pick && pickSel.indexOf(i) >= 0;
      cls = "pl" + (p.alive ? "" : " dead") + (pick ? "" : " dis") + (sel ? " sel" : "");
      h += '<div class="' + cls + '"' + (pick ? ' data-pick="' + i + '"' : "") + '><span class="dot ' + (p.on ? "on" : "off") + '"></span><span class="nm">' + esc(p.name) +
        (v.me && v.me.i === i ? " (du)" : "") + blTag(p.pid) + "</span>" + (p.cap ? '<span class="ww-tg">Hauptmann</span>' : "") + (p.wolf ? '<span class="ww-tg w">Wolf</span>' : "") +
        (p.lover ? '<span class="ww-tg">♥</span>' : "") + (p.role && !pick ? '<span class="ww-tg">' + esc(p.role) + "</span>" : "") +
        (!pick && vt[i] ? '<span class="ww-tg">' + vt[i].length + " Stimme" + (vt[i].length > 1 ? "n" : "") + "</span>" : "") + (pick ? "" : dots(p.pid, p.name)) + "</div>";
    }
    return h || '<p class="muted">Niemand zur Auswahl.</p>';
  }
  function alive(i) { return v.players[i] && v.players[i].alive; }
  function notMe(i) { return !v.me || v.me.i !== i; }
  /* Aktion je nach Phase */
  function actionHtml() {
    var a = v.act, me = v.me, h = '<div class="card" id="wAct">', s = a && a.step;
    if (!a) {
      if (me && !me.alive) { return ""; }
      if (v.phase === "night") { return '<div class="card"><p>Die Nacht ist still. Halte die Augen geschlossen …</p></div>'; }
      if (v.waitMod) { return '<div class="card"><p>Die Spielleitung trägt das Ergebnis ein …</p></div>'; }
      return "";
    }
    if (a.blink !== undefined) {
      return h + "<p>Die Werwölfe wählen gerade.</p>" + (a.blink ? '<button type="button" class="btn big" id="wBlink">Blinzeln</button><p class="muted">Du erfährst einen Werwolf – aber sie könnten dich erwischen.</p>' : "<p>Du hast heute schon geblinzelt.</p>") + "</div>";
    }
    if (a.done && s !== "wahl" && s !== "stich" && s !== "hauptmann" && s !== "woelfe") { return h + "<p>Erledigt – warte auf die anderen …</p></div>"; }
    var title = { amor: "Wähle zwei Verliebte", kind: "Wähle dein Vorbild", schutz: "Wen beschützt du heute Nacht?", seherin: "Wessen Rolle willst du sehen?",
      woelfe: "Wählt euer Opfer", weiss: "Willst du einen Werwolf töten?", hauptmann: "Wähle den Hauptmann", wahl: "Wer soll hingerichtet werden?",
      stich: "Stichwahl", jaeger: "Dein letzter Schuss", nachfolger: "Bestimme deinen Nachfolger", entscheid: "Du entscheidest den Gleichstand", rede: "Beratung" }[s] || (v.stepName + ": wähle ein Ziel");
    h += '<h3 style="margin-top:0">' + esc(title) + "</h3>";
    if (s === "rede") { return h + (a.done ? "<p>Du bist bereit. Warte auf die anderen …</p>" : '<button type="button" class="btn big" id="wReady">Bereit zur Abstimmung</button>') + "</div>"; }
    if (s === "hexe") {
      h += a.victim != null ? "<p>Die Werwölfe haben <b>" + esc(pname(a.victim)) + "</b> gewählt.</p>" : "<p>Heute Nacht gibt es kein Opfer.</p>";
      if (a.heal && a.victim != null) { h += '<label class="ck"><input type="checkbox" id="wHeal"> Heiltrank: ' + esc(pname(a.victim)) + " retten</label>"; }
      if (a.poison) { h += "<p>Gifttrank – wen vergiften? (optional)</p>" + playerList(true, function (i) { return alive(i); }); }
      if (!a.heal && !a.poison) { h += "<p>Deine Tränke sind aufgebraucht.</p>"; }
      return h + '<button type="button" class="btn big" id="wSend">Fertig</button></div>';
    }
    var filter = function (i) { return alive(i) && notMe(i); };
    if (s === "amor" || s === "schutz" || s === "hauptmann") { filter = function (i) { return alive(i); }; }
    if (s === "schutz" && a.not != null) { filter = function (i) { return alive(i) && i !== a.not; }; }
    if (s === "woelfe") { filter = function (i) { return alive(i) && !v.players[i].wolf; }; }
    if (s === "weiss") { filter = function (i) { return alive(i) && notMe(i) && v.players[i].wolf; }; }
    if ((s === "wahl" || s === "stich" || s === "entscheid") && v.cands) { filter = function (i) { return v.cands.indexOf(i) >= 0; }; }
    if (s === "wahl" || s === "stich" || s === "hauptmann" || s === "woelfe") {
      if (a.mine != null && !pickSel.length) { pickSel = [a.mine]; }
      h += (a.mine != null ? '<p class="muted">Deine Wahl: ' + esc(pname(a.mine)) + " – du kannst sie bis zum Ende ändern.</p>" : "");
    }
    h += playerList(true, filter);
    if (s === "amor") { h += '<p class="muted">' + pickSel.length + " von 2 gewählt</p>"; }
    h += '<div class="row"><button type="button" class="btn grow" id="wSend"' + (pickSel.length < (s === "amor" ? 2 : 1) ? " disabled" : "") + ">Bestätigen</button>" +
      (s === "weiss" || s === "jaeger" || s === "wahl" || s === "stich" ? '<button type="button" class="btn tonal" id="wNone">' + (s === "wahl" || s === "stich" ? "Enthalten" : "Niemand") + "</button>" : "") + "</div>";
    return h + "</div>";
  }
  function modHtml() {
    var h = '<div class="card"><h3 style="margin-top:0">' + (v.mod ? "Spielleitung" : "Gastgeber") + "</h3>", mi = v.modInfo, i;
    if (v.mod && mi) {
      h += '<p class="muted">' + (mi.actors.length ? "Handelnde: " + mi.actors.map(function (k) { return pname(k) + (mi.done.indexOf(k) >= 0 ? " ✓" : ""); }).join(", ") : "Niemand handelt (Rolle tot oder nicht dabei)") + "</p>";
      var a = mi.a || {}, bits = [];
      if (a.protect != null) { bits.push("geschützt: " + pname(a.protect)); }
      if (a.victim != null) { bits.push("Opfer der Wölfe: " + pname(a.victim)); }
      if (a.healed) { bits.push("geheilt"); }
      if (a.poison != null) { bits.push("vergiftet: " + pname(a.poison)); }
      if (a.white != null) { bits.push("Weißer Werwolf tötet: " + pname(a.white)); }
      h += bits.length ? "<p>" + esc(bits.join(" · ")) + "</p>" : "";
      h += "<p class=\"muted\">Tränke: Heilen " + (mi.heal ? "✓" : "–") + ", Gift " + (mi.poison ? "✓" : "–") + "</p>";
      for (i = mi.notes.length - 1; i >= 0 && i >= mi.notes.length - 5; i--) { h += '<p class="mine">' + esc(mi.notes[i].t) + "</p>"; }
    }
    if ((v.step === "wahl" || v.step === "stich") && v.waitMod) {
      h += "<p>Ergebnis der Abstimmung per Handzeichen:</p>" + playerList(true, function (k) { return v.cands.indexOf(k) >= 0; }) +
        '<div class="row"><button type="button" class="btn grow" id="mVote"' + (pickSel.length ? "" : " disabled") + '>Hinrichten</button><button type="button" class="btn tonal" id="mNone">Niemand</button></div>';
    }
    h += '<div class="row">' + (v.mod || v.step === "rede" ? '<button type="button" class="btn tonal" id="mNext">' + (v.step === "rede" ? "Zur Abstimmung" : "Weiter") + "</button>" : "") +
      (v.mod ? '<button type="button" class="btn tonal" id="mKill">Spieler töten</button><button type="button" class="btn tonal" id="mMsg">Nachricht</button><button type="button" class="btn text" id="mEnd">Spiel beenden</button>' : "") + "</div></div>";
    return h;
  }
  function chatLine(m, i) {
    var b = blocked(m.pid);
    if (b && !m.auf) { return '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + esc(m.name) + " (blockiert) – anzeigen</button></div>"; }
    return "<div><b>" + esc(m.name) + "</b>" + dots(m.pid, m.name) + esc(m.txt) + (b ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + "</div>";
  }
  function chatHtml() {
    var ch = v.chans || { read: ["dorf"], write: [] }, h = '<h3>Chat</h3><div class="row tabs">', i, n = { dorf: "Dorf", woelfe: "Werwölfe", tote: "Tote" };
    if (ch.read.indexOf(chatCh) < 0) { chatCh = ch.read[0]; }
    for (i = 0; i < ch.read.length; i++) { h += '<button type="button" class="btn ' + (chatCh === ch.read[i] ? "" : "tonal") + '" data-ch="' + ch.read[i] + '">' + n[ch.read[i]] + "</button>"; }
    h += '</div><div class="chat card">';
    var any = false;
    for (i = 0; i < chat.length; i++) { if (chat[i].ch === chatCh) { any = true; h += chatLine(chat[i], i); } }
    h += (any ? "" : '<p class="muted">Noch keine Nachrichten.</p>') + "</div>";
    if (ch.write.indexOf(chatCh) >= 0) { h += '<div class="row"><input type="text" class="grow" id="wMsg" maxlength="300" placeholder="Nachricht" style="margin:0 3px 6px"><button type="button" class="btn" id="wSay">Senden</button></div>'; }
    else { h += '<p class="muted">' + (chatCh === "dorf" ? "Das Dorf redet nur tagsüber – und nur die Lebenden." : "Hier kannst du gerade nicht schreiben.") + "</p>"; }
    return h;
  }
  function bindGame() {
    on("#wRole", function () { reveal = !reveal; draw(); });
    on("#wBlink", function () { send({ a: "act", step: "woelfe", data: JSON.stringify({ blink: 1 }) }); });
    on("#wReady", function () { send({ a: "act", step: "rede", data: "{}" }); });
    on("#wNone", function () { send({ a: "act", step: v.act.step, data: JSON.stringify({ t: null }) }); });
    on("#wSend", function () {
      var s = v.act.step, data;
      if (s === "hexe") { data = { heal: q("#wHeal") ? !!q("#wHeal").checked : false, poison: pickSel.length ? pickSel[0] : null }; }
      else if (s === "amor") { data = { t2: pickSel.slice(0, 2) }; }
      else { data = { t: pickSel[0] }; }
      send({ a: "act", step: s, data: JSON.stringify(data) });
    });
    on("#wAbort", function () { if (w.confirm("Spiel für alle abbrechen?")) { send({ a: "mod", op: "ende", data: "{}" }); } });
    on("#mNext", function () { send({ a: "mod", op: "weiter", data: "{}" }); });
    on("#mVote", function () { send({ a: "mod", op: "mvote", data: JSON.stringify({ t: pickSel[0] }) }); });
    on("#mNone", function () { send({ a: "mod", op: "mvote", data: JSON.stringify({ t: null }) }); });
    on("#mKill", function () {
      var n = w.prompt("Wen töten? Nummer aus der Liste:\n" + v.players.map(function (p, i) { return p.alive ? (i + 1) + ". " + p.name : ""; }).filter(Boolean).join("\n"));
      if (n) { send({ a: "mod", op: "kill", data: JSON.stringify({ t: parseInt(n, 10) - 1 }) }); }
    });
    on("#mMsg", function () {
      var n = w.prompt("An wen? Nummer (leer = an alle):\n" + v.players.map(function (p, i) { return (i + 1) + ". " + p.name; }).join("\n"));
      if (n === null) { return; }
      var t = w.prompt("Nachricht:"); if (!t) { return; }
      send({ a: "mod", op: "msg", data: JSON.stringify({ t: n ? parseInt(n, 10) - 1 : null, txt: t }) });
    });
    on("#mEnd", function () {
      var wn = w.prompt("Wer hat gewonnen? dorf, wolf, weiss, liebe (leer = Abbruch)");
      if (wn === null) { return; }
      send({ a: "mod", op: "ende", data: JSON.stringify({ w: wn }) });
    });
    on("#wSay", sayChat);
    var mi = q("#wMsg"); if (mi) { mi.onkeydown = function (e) { e = e || w.event; if (e.keyCode === 13) { sayChat(); } }; }
    box.onclick = function (e) {
      var p = closestAttr(e, "data-pick"), ch = closestAttr(e, "data-ch"), bl = closestAttr(e, "data-bl"), auf = closestAttr(e, "data-auf");
      if (bl) { blToggle(bl.getAttribute("data-bl")); return; }
      if (auf) { var cm = chat[+auf.getAttribute("data-auf")]; cm.auf = !cm.auf; var pos = q(".chat").scrollTop; draw(); q(".chat").scrollTop = pos; return; }
      if (ch) { chatCh = ch.getAttribute("data-ch"); draw(); return; }
      if (!p) { return; }
      var i = +p.getAttribute("data-pick"), s = v.act && v.act.step;
      if (s === "amor") { var k = pickSel.indexOf(i); if (k >= 0) { pickSel.splice(k, 1); } else { pickSel.push(i); if (pickSel.length > 2) { pickSel.shift(); } } }
      else { pickSel = pickSel[0] === i ? [] : [i]; }
      // Stimmen und Wolfswahl gleich abschicken (änderbar bis zum Ende)
      if ((s === "wahl" || s === "stich" || s === "hauptmann" || s === "woelfe") && pickSel.length) { send({ a: "act", step: s, data: JSON.stringify({ t: i }) }); return; }
      draw();
    };
  }
  function sayChat() {
    var e = q("#wMsg"), t = e ? String(e.value).replace(/^\s+|\s+$/g, "") : "";
    if (!t) { return; }
    e.value = "";
    send({ a: "chat", ch: chatCh, txt: t });
  }
  function drawEnd() {
    var h = '<div class="phase"><b>' + esc(v.log.length ? v.log[v.log.length - 1].t : "Spielende") + "</b></div><h3>Rollen</h3>", i;
    for (i = 0; i < v.summary.length; i++) {
      var p = v.summary[i];
      h += '<div class="pl dis' + (p.alive ? "" : " dead") + '"><span class="nm">' + esc(p.name) + blTag(v.players[i].pid) + '</span><span class="ww-tg' + (v.players[i].wolf ? " w" : "") + '">' + esc(p.role) + "</span>" + (v.players[i].lover ? '<span class="ww-tg">♥</span>' : "") + dots(v.players[i].pid, p.name) + "</div>";
    }
    h += '<h3>Rückblick</h3><div class="log card">';
    var all = v.log.map(function (e) { return { n: e.n, t: e.t }; }).concat((v.allPriv || []).map(function (e) { return { n: e.n, t: "🔒 " + e.who + ": " + e.t }; }));
    all.sort(function (a, b) { return a.n - b.n; });
    for (i = 0; i < all.length; i++) { h += "<div>" + esc(all[i].t) + "</div>"; }
    h += "</div>";
    if (v.cfg.mode === "online") { h += chatHtml(); }
    h += (v.host ? '<button type="button" class="btn big" id="wAgain">Neue Runde mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber kann eine neue Runde starten.</p>') +
      '<button type="button" class="btn tonal big" id="wHome">Zur Übersicht</button>';
    box.innerHTML = h;
    on("#wAgain", function () { send({ a: "again" }); });
    on("#wHome", function () { home(); });
    bindGame();
  }

  /* ---------- Spielleiter-Hilfe auf einem Gerät (ohne Server) ---------- */
  var Helper = (function () {
    var S = null;
    helperBusy = function () { var h = box.getElementsByTagName("h2")[0]; return !!(S && S.phase && S.phase !== "setup" && h && h.textContent === "Spielleiter-Hilfe"); };
    function load() { try { S = JSON.parse(ls("ww.helper") || "null"); } catch (e) { S = null; } }
    function save() { ls("ww.helper", JSON.stringify(S)); }
    function fresh() { return { names: [], roles: suggest(8), custom: [], phase: "setup", p: [], n: 1, step: 0, heal: true, poison: true, seen: {}, voice: true, lastProtect: null }; }
    function open() { stop(); gid = 0; ls("ww.game", null); load(); if (!S) { S = fresh(); } drawH(); }
    function nightSteps() {
      var has = function (r) { for (var i = 0; i < S.p.length; i++) { if (S.p[i].role === r) { return true; } } return false; }, st = [], i;
      if (S.n === 1 && has("amor")) { st.push(["amor", "Amor erwacht und zeigt auf zwei Spieler, die sich verlieben. Tippe sie danach unten mit ♥ an. Amor schläft wieder ein."]); }
      if (S.n === 1 && has("kind")) { st.push(["kind", "Das Wilde Kind erwacht und zeigt auf sein Vorbild. Merke es dir. Das Wilde Kind schläft wieder ein."]); }
      if (has("schutz")) { st.push(["schutz", "Der Beschützer erwacht und zeigt, wen er schützt" + (S.lastProtect ? " – nicht wieder " + S.lastProtect : "") + ". Er schläft wieder ein."]); }
      if (has("seherin")) { st.push(["seherin", "Die Seherin erwacht und zeigt auf einen Spieler. Zeige ihr dessen Rolle (unten „Zeigen“). Sie schläft wieder ein."]); }
      for (i = 0; i < S.custom.length; i++) { if (S.custom[i].wake === "jede" || (S.custom[i].wake === "erste" && S.n === 1)) { st.push(["c" + i, S.custom[i].name + " erwacht. " + (S.custom[i].text || "") + " Dann schläft die Rolle wieder ein."]); } }
      st.push(["woelfe", "Die Werwölfe erwachen, erkennen sich und einigen sich lautlos auf ein Opfer. Sie schlafen wieder ein." + (has("maedchen") ? " (Das Mädchen darf blinzeln.)" : "")]);
      if (has("weiss") && S.n % 2 === 0) { st.push(["weiss", "Der Weiße Werwolf erwacht und darf einen Werwolf töten. Er schläft wieder ein."]); }
      if (has("hexe")) { st.push(["hexe", "Die Hexe erwacht. Zeige ihr das Opfer. Heiltrank " + (S.heal ? "noch da" : "verbraucht") + ", Gifttrank " + (S.poison ? "noch da" : "verbraucht") + ". Sie schläft wieder ein."]); }
      st.push(["morgen", "Alle erwachen. Verkünde, wer in der Nacht gestorben ist, und tippe die Toten unten an."]);
      return st;
    }
    function drawH() {
      var h = '<h2>Spielleiter-Hilfe</h2>', i, k;
      if (S.phase === "setup") {
        h += '<p class="muted">Ein Gerät für den Erzähler. Namen eintragen, Rollen einstellen, verteilen – dann reihum ansehen lassen.</p>' +
          '<div class="row"><input type="text" class="grow" id="hName" maxlength="20" placeholder="Name" style="margin:0 3px 6px"><button type="button" class="btn" id="hAdd">Hinzufügen</button></div>';
        for (i = 0; i < S.names.length; i++) { h += '<div class="pl dis"><span class="nm">' + esc(S.names[i]) + '</span><button type="button" class="btn text" data-hdel="' + i + '" style="min-height:32px">✕</button></div>'; }
        var sum = 0; for (k in S.roles) { if (S.roles.hasOwnProperty(k)) { sum += S.roles[k]; } }
        for (i = 0; i < S.custom.length; i++) { sum += S.custom[i].count; }
        h += '<h3>Rollen <span class="muted">(' + sum + " von " + S.names.length + ', Rest Dorfbewohner)</span></h3><button type="button" class="btn tonal" id="hSug">Vorschlag</button>';
        for (i = 0; i < ROLES.length; i++) {
          if (ROLES[i][0] === "dorf") { continue; }
          h += '<div class="cnt"><div class="t">' + ROLES[i][1] + '</div><button type="button" class="btn tonal" data-hm="' + ROLES[i][0] + '">−</button><span class="n">' + (S.roles[ROLES[i][0]] || 0) + '</span><button type="button" class="btn tonal" data-hp="' + ROLES[i][0] + '">+</button></div>';
        }
        for (i = 0; i < S.custom.length; i++) { h += '<div class="cnt"><div class="t">' + esc(S.custom[i].name) + "<small>" + WAKE[S.custom[i].wake] + '</small></div><span class="n">' + S.custom[i].count + '×</span><button type="button" class="btn tonal" data-hcdel="' + i + '">✕</button></div>'; }
        h += '<details><summary style="cursor:pointer;padding:6px 0">Eigene Rolle</summary><input type="text" id="hcName" maxlength="30" placeholder="Name"><textarea id="hcText" rows="2" maxlength="300" placeholder="Was kann die Rolle? (wird nachts vorgelesen)"></textarea>' +
          '<select id="hcWake"><option value="nie">Wird nicht geweckt</option><option value="erste">Nur in der ersten Nacht</option><option value="jede">Jede Nacht</option></select>' +
          '<input type="number" id="hcCount" min="1" max="6" value="1"><button type="button" class="btn tonal" id="hcAdd">Hinzufügen</button></details>' +
          '<label class="ck"><input type="checkbox" id="hVoice"' + (S.voice ? " checked" : "") + "> Ansagen laut vorlesen</label>" +
          '<button type="button" class="btn big" id="hDeal"' + (S.names.length < 3 ? " disabled" : "") + ">Rollen verteilen</button>";
      } else if (S.phase === "show") {
        h += "<p>Gib das Gerät reihum. Jeder tippt auf seinen Namen, schaut seine Rolle an und tippt auf „Verstecken“.</p>";
        for (i = 0; i < S.p.length; i++) { h += '<div class="pl" data-hshow="' + i + '"><span class="nm">' + esc(S.p[i].name) + "</span>" + (S.seen[i] ? '<span class="ww-tg">angesehen</span>' : "") + "</div>"; }
        h += '<button type="button" class="btn big" id="hGo">Alle haben ihre Rolle – Spiel beginnen</button>';
      } else {
        var steps = nightSteps(), night = S.phase === "night";
        if (night) {
          var s = steps[Math.min(S.step, steps.length - 1)];
          h += '<div class="phase night"><b>Nacht ' + S.n + "</b><span>Schritt " + (S.step + 1) + " von " + steps.length + '</span></div><div class="card"><p style="font-size:18px">' + esc(s[1]) + "</p>" +
            (s[0] === "hexe" ? '<label class="ck"><input type="checkbox" id="hHeal"' + (S.heal ? "" : " checked") + '> Heiltrank verbraucht</label><label class="ck"><input type="checkbox" id="hPoison"' + (S.poison ? "" : " checked") + "> Gifttrank verbraucht</label>" : "") +
            (s[0] === "schutz" ? '<input type="text" id="hProt" placeholder="Wen schützt er? (Name, für die nächste Nacht)" value="">' : "") +
            '<div class="row"><button type="button" class="btn grow" id="hNext">' + (S.step + 1 < steps.length ? "Weiter" : "Tag beginnt") + '</button><button type="button" class="btn tonal" id="hSay">Vorlesen</button></div></div>';
        } else {
          h += '<div class="phase"><b>Tag ' + S.n + '</b><span>Beratung und Abstimmung</span></div><div class="card"><p>Das Dorf berät und stimmt ab. Tippe den Hingerichteten unten an (Rolle wird angezeigt). Denk an Jäger, Liebespaar und Hauptmann.</p>' +
            '<div class="row"><button type="button" class="btn tonal" id="hTimer">Timer 3 Minuten</button><span id="hT" style="font-size:22px;font-weight:700"></span></div><button type="button" class="btn big" id="hNight">Es wird Nacht</button></div>';
        }
        h += "<h3>Spieler (antippen = tot/lebendig)</h3><p class=\"muted\">„Zeigen“ öffnet nur die Rolle dieses Spielers im Vollbild – z. B. für die Seherin.</p>";
        for (i = 0; i < S.p.length; i++) {
          var p = S.p[i];
          h += '<div class="pl' + (p.alive ? "" : " dead") + '" data-hdead="' + i + '"><span class="nm">' + esc(p.name) + '</span><span class="ww-tg' + (p.role === "wolf" || p.role === "weiss" ? " w" : "") + '">' + esc(p.rn) + "</span>" +
            '<span class="ww-tg" data-hlove="' + i + '">' + (p.lover ? "♥" : "♡") + '</span><button type="button" class="btn text" data-hview="' + i + '" style="min-height:32px">Zeigen</button></div>';
        }
        var wolves = 0, others = 0;
        for (i = 0; i < S.p.length; i++) { if (S.p[i].alive) { if (S.p[i].role === "wolf" || S.p[i].role === "weiss") { wolves++; } else { others++; } } }
        h += '<p class="muted">Lebend: ' + others + " Dorf, " + wolves + " Wölfe" + (wolves === 0 ? " – das Dorf hat gewonnen!" : wolves >= others ? " – die Werwölfe haben gewonnen!" : "") + "</p>";
        h += '<button type="button" class="btn text" id="hReset">Neues Spiel</button>';
      }
      h += '<button type="button" class="btn text" id="hBack">Zurück zur Übersicht</button>';
      box.innerHTML = h;
      bindH();
    }
    function bindH() {
      on("#hBack", function () { save(); home(); });
      on("#hAdd", function () { var n = String(q("#hName").value || "").replace(/^\s+|\s+$/g, ""); if (n) { S.names.push(n); save(); drawH(); q("#hName").focus(); } });
      var hn = q("#hName"); if (hn) { hn.onkeydown = function (e) { e = e || w.event; if (e.keyCode === 13) { q("#hAdd").click(); } }; }
      on("#hSug", function () { S.roles = suggest(S.names.length); save(); drawH(); });
      on("#hcAdd", function () { var n = String(q("#hcName").value || "").replace(/^\s+|\s+$/g, ""); if (!n) { return; } S.custom.push({ name: n, text: q("#hcText").value, wake: q("#hcWake").value, count: parseInt(q("#hcCount").value, 10) || 1 }); save(); drawH(); });
      if (q("#hVoice")) { q("#hVoice").onchange = function () { S.voice = !!q("#hVoice").checked; save(); }; }
      on("#hDeal", deal);
      on("#hGo", function () { S.phase = "night"; S.step = 0; save(); drawH(); speak(); });
      on("#hSay", function () { speak(true); });
      on("#hNext", function () {
        var steps = nightSteps(), s = steps[S.step][0];
        if (s === "hexe") { S.heal = !q("#hHeal").checked; S.poison = !q("#hPoison").checked; }
        if (s === "schutz") { S.lastProtect = q("#hProt").value || null; }
        if (S.step + 1 < steps.length) { S.step++; } else { S.phase = "day"; }
        save(); drawH(); speak();
      });
      on("#hNight", function () { S.n++; S.phase = "night"; S.step = 0; save(); drawH(); speak(); });
      on("#hReset", function () { if (w.confirm("Neues Spiel? Namen bleiben.")) { var names = S.names, roles = S.roles, custom = S.custom; S = fresh(); S.names = names; S.roles = roles; S.custom = custom; save(); drawH(); } });
      on("#hTimer", function () {
        var end = +new Date() + 180000;
        clearInterval(Helper.t); Helper.t = setInterval(function () { var l = Math.round((end - new Date()) / 1000), e = q("#hT"); if (!e) { clearInterval(Helper.t); return; } e.innerHTML = fmt(l); if (l <= 0) { clearInterval(Helper.t); say("Die Zeit ist um."); } }, 500);
      });
      box.onclick = function (e) {
        var t;
        if ((t = closestAttr(e, "data-hdel"))) { S.names.splice(+t.getAttribute("data-hdel"), 1); save(); drawH(); return; }
        if ((t = closestAttr(e, "data-hcdel"))) { S.custom.splice(+t.getAttribute("data-hcdel"), 1); save(); drawH(); return; }
        if ((t = closestAttr(e, "data-hp")) || (t = closestAttr(e, "data-hm"))) {
          var k = t.getAttribute("data-hp") || t.getAttribute("data-hm"); S.roles[k] = Math.max(0, (S.roles[k] || 0) + (t.getAttribute("data-hp") ? 1 : -1)); save(); drawH(); return;
        }
        if ((t = closestAttr(e, "data-hshow"))) { showRole(+t.getAttribute("data-hshow")); return; }
        if ((t = closestAttr(e, "data-hview"))) { showRole(+t.getAttribute("data-hview"), true); return; }
        if ((t = closestAttr(e, "data-hlove"))) { var li = +t.getAttribute("data-hlove"); S.p[li].lover = !S.p[li].lover; save(); drawH(); return; }
        if ((t = closestAttr(e, "data-hdead"))) { var di = +t.getAttribute("data-hdead"); S.p[di].alive = !S.p[di].alive; save(); drawH(); }
      };
    }
    function deal() {
      var roles = [], k, i, j, t;
      for (k in S.roles) { if (S.roles.hasOwnProperty(k)) { for (i = 0; i < S.roles[k]; i++) { roles.push([k, roleName(k)]); } } }
      for (i = 0; i < S.custom.length; i++) { for (j = 0; j < S.custom[i].count; j++) { roles.push(["c" + i, S.custom[i].name]); } }
      if (roles.length > S.names.length) { toastMsg("Mehr Rollen als Spieler."); return; }
      while (roles.length < S.names.length) { roles.push(["dorf", "Dorfbewohner"]); }
      for (i = roles.length - 1; i > 0; i--) { j = rnd(i + 1); t = roles[i]; roles[i] = roles[j]; roles[j] = t; }
      S.p = [];
      for (i = 0; i < S.names.length; i++) { S.p.push({ name: S.names[i], role: roles[i][0], rn: roles[i][1], alive: true, lover: false }); }
      S.phase = "show"; S.seen = {}; S.n = 1; S.heal = true; S.poison = true; S.lastProtect = null; save(); drawH();
    }
    function showRole(i, peek) {
      var p = S.p[i], text = "", k;
      for (k = 0; k < ROLES.length; k++) { if (ROLES[k][0] === p.role) { text = ROLES[k][2]; } }
      if (p.role.charAt(0) === "c") { text = S.custom[+p.role.slice(1)].text || ""; }
      var c = d.createElement("div"); c.className = "cover";
      c.innerHTML = "<p>" + esc(p.name) + (peek ? " ist" : ", du bist") + "</p><p style=\"font-size:32px;font-weight:800\">" + esc(p.rn) + "</p><p>" + esc(text) + '</p><button type="button" class="btn big">Verstecken</button>';
      box.appendChild(c);
      c.getElementsByTagName("button")[0].onclick = function () { box.removeChild(c); if (!peek) { S.seen[i] = 1; save(); drawH(); } };
    }
    function speak(force) {
      if (!S.voice && !force) { return; }
      if (S.phase === "night") { var steps = nightSteps(); say((S.step === 0 ? "Es wird Nacht. Alle schließen die Augen. " : "") + steps[S.step][1]); }
      else if (S.phase === "day") { say("Das Dorf erwacht."); }
    }
    return { open: open, t: 0 };
  })();

  /* ---------- Start ---------- */
  var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), saved = ls("ww.game");
  function normal(msg) { if (saved && server && ls("lb.token")) { enter(parseInt(saved, 10)); } else { home(msg); } }
  if (m && server) {
    if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    join(m[1]);
  } else if (!w.OFFEN || !w.OFFEN.start("werwolf", offenJoin, normal)) { normal(); }
  setInterval(function () { if (v && v.left != null && v.left > 0 && !d.hidden) { v.left--; patchLive(); } }, 1000);
  if (typeof onLeave === "function") { onLeave(stop); }
})(window, document);
