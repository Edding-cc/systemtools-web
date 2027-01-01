/* edding – Flunker-Lexikon. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/flunkern/flunkern.js). Braucht design.js, common.js ($, rnd), woerter.js,
   blockieren.js und offen.js. Aufbau wie apps/stadtland/stadtland.js.

   Je Runde ein seltenes, echtes Wort. Alle erfinden eine Erklärung, dann tippt jeder auf die, die er für echt hält.
   Drei Spielarten:
     online  – jeder an seinem Gerät, mit Chat (Server /api/flunkern.php)
     tisch   – jeder am eigenen Gerät am selben Tisch, ohne Chat, optional Sprachansage beim Gastgeber
     Lokal   – ein Gerät zum Herumreichen, ohne Server, auch ohne Internet. Liefert für Auflösung und Ende dieselbe Ansicht wie der Server */
(function (w, d) {
  "use strict";
  var API = "/api/flunkern.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", WOERTER = w.FLUNKERN_WOERTER, LANG = 120, EIGENE = 50, MIN = 3, MAX = 10;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var lokal = false;                                          // true = auf einem Gerät, v kommt dann von Lokal
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code || (lokal && Lokal.busy()); } };
  var box = $("#fl"), v = null, code = "", key = "", timer = 0, busy = false, chatId = 0, chat = [], lastNo = "", sig = "", cfgTimer = 0;
  var text = "", textNo = 0, endAt = 0, zu = false, piep = 99;

  /* ---------- Hilfen ---------- */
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
    x.timeout = 12000;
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
  function q(sel) { return box.querySelector(sel); }
  function all(sel) { return [].slice.call(box.querySelectorAll(sel)); }
  function on(sel, fn) { var e = q(sel); if (e) { e.onclick = fn; } }
  function enterKey(sel, fn) { var e = q(sel); if (e) { e.onkeydown = function (ev) { if ((ev || w.event).keyCode === 13) { fn(); } }; } }
  function closestAttr(e, attr) { var t = e.target || e.srcElement; while (t && t !== box && !(t.getAttribute && t.getAttribute(attr) != null)) { t = t.parentNode; } return t && t !== box ? t : null; }
  function fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }
  function say(text) {
    try {
      if (!w.speechSynthesis || !w.SpeechSynthesisUtterance) { return; }
      var u = new w.SpeechSynthesisUtterance(text); u.lang = "de-DE"; u.rate = 0.95;
      w.speechSynthesis.cancel(); w.speechSynthesis.speak(u);
    } catch (e) {}
  }
  function ton(n, o) { if (w.SND) { w.SND.play(n, o); } }
  function vib(p) { if (w.navigator.vibrate) { try { w.navigator.vibrate(p); } catch (e) {} } }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }
  function opt(val, cur, text) { return '<option value="' + val + '"' + (String(val) === String(cur) ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function check(id, isOn, text) { return '<label class="ck"><input type="checkbox" id="' + id + '"' + (isOn ? " checked" : "") + ">" + text + "</label>"; }
  function shuffle(a) { var i, j, t; for (i = a.length - 1; i > 0; i--) { j = rnd(i + 1); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pkt(n) { return n + (n === 1 ? " Punkt" : " Punkte"); }
  function namen(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " und " + a[a.length - 1]; }
  /* Zum Vergleichen: klein, ohne Artikel, Leer- und Satzzeichen. Gleich wie fl_norm auf dem Server */
  function norm(s) {
    s = String(s).toLowerCase().replace(/^[\s!-\/:-@\[-`{-~–—„“”‚‘’»«…]+/, "").replace(/^(?:der|die|das|ein|eine|einen) +(?=.*[^\s!-\/:-@\[-`{-~–—„“”‚‘’»«…])/, "");
    return s.replace(/[\s!-\/:-@\[-`{-~–—„“”‚‘’»«…]/g, "");
  }
  /* Groß am Anfang, ohne Punkt am Ende: sonst verriete die Schreibweise, welche echt ist. Gleich wie fl_form auf dem Server */
  function form(s) { s = s.replace(/([^.])[\s.]$/, "$1"); return s.charAt(0).toUpperCase() + s.slice(1); }

  var CSS = ".fl h2{font-size:19px;margin:16px 0 8px}.fl h3{font-size:16px;margin:12px 0 6px}.fl p{margin:0 0 8px}" +
    ".fl .row{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;margin:0 -3px}" +
    ".fl .row>*{margin:0 3px 6px}.fl .btn{min-height:42px}.fl .grow{-ms-flex:1 1 auto;flex:1 1 auto}" +
    ".fl .btn.big{border-radius:14px}.fl .big{display:block;width:100%;min-height:52px;margin:0 0 8px;font-size:17px}" +
    ".fl .card{padding:14px;margin:0 0 10px}.fl .muted{opacity:.75;font-size:14px}" +
    ".fl .pl{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:9px 10px;margin:0 0 6px;border-radius:12px}" +
    ".fl .pl .nm{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis}" +
    ".fl .fl-tg{display:inline-block;-ms-flex:none;flex:none;font-size:12px;margin-left:6px;padding:2px 7px;border-radius:999px;white-space:nowrap}" +
    ".fl .dot{display:inline-block;-ms-flex:none;flex:none;width:8px;height:8px;border-radius:50%;margin-right:8px}" +
    ".fl .phase{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:10px 14px;border-radius:16px;margin:0 0 10px}" +
    ".fl .phase.mitte{display:block;text-align:center;padding:16px 10px}.fl .phase .tx{-ms-flex:1 1 0px;flex:1 1 0;min-width:0}.fl .phase b{display:block;font-size:20px}.fl .phase span{font-size:15px}" +
    ".fl .left{-ms-flex:none;flex:none;font-size:28px;font-weight:700;margin-left:8px;font-variant-numeric:tabular-nums}.fl .mitte .left{margin:4px 0 0}" +
    ".fl .fest{position:-webkit-sticky;position:sticky;top:64px;z-index:5}" +
    ".fl input[type=text],.fl input[type=number],.fl select{width:100%;box-sizing:border-box;margin:0 0 8px;padding:9px 10px;font:inherit;font-size:16px}" +
    ".fl .mini{min-height:34px;padding:4px 10px;font-size:14px}" +
    ".fl .chat{max-height:300px;overflow:auto;font-size:15px;margin:0 0 8px}.fl .chat div{padding:3px 0;word-wrap:break-word;overflow-wrap:anywhere}.fl .chat b{margin-right:6px}" +
    ".fl .chat .bl-dots{height:24px;width:32px;line-height:20px;margin-right:4px}.fl .pl .bl-dots{-ms-flex:none;flex:none;margin:-6px -4px -6px 4px}" +
    ".fl .qr{display:block;width:160px;height:160px;background:#fff;padding:6px;border-radius:8px;image-rendering:pixelated;-ms-interpolation-mode:nearest-neighbor}" +
    ".fl .code{font-size:32px;font-weight:800;letter-spacing:.14em}.fl .err{min-height:18px;font-size:14px}.fl .err:empty{display:none}" +
    ".fl label.ck{display:block;padding:6px 0 6px 24px;text-indent:-24px;cursor:pointer}.fl .ck input,.fl .cats input{width:16px;height:16px;margin:0 8px 0 0;padding:0;vertical-align:-2px}.fl .nums>label{-ms-flex:1 1 120px;flex:1 1 120px;font-size:14px}" +
    ".fl textarea{display:block;width:100%;box-sizing:border-box;height:88px;margin:0 0 4px;padding:9px 10px;font:inherit;font-size:17px;resize:none}.fl .zahl{text-align:right;font-size:13px;margin:0 0 8px}" +
    ".fl .wort{font-size:32px!important;line-height:1.2;word-wrap:break-word;overflow-wrap:anywhere}" +
    ".fl .op{display:block;width:100%;box-sizing:border-box;padding:12px 14px;margin:0 0 8px;border-radius:14px;font:inherit;font-size:17px;line-height:1.4;text-align:left;word-wrap:break-word;overflow-wrap:anywhere}.fl button.op{cursor:pointer;min-height:52px}.fl button.op[disabled]{cursor:default;opacity:.7}.fl .op small{display:block;font-size:14px;opacity:.85;margin-top:4px}.fl .op .mini{margin-top:6px}" +
    ".fl .back{position:fixed;left:0;right:0;top:0;bottom:0;z-index:90;overflow:auto;-webkit-overflow-scrolling:touch;background:rgba(0,0,0,.55);padding:16px}.fl .dlg{max-width:560px;margin:0 auto;padding:16px;border-radius:16px}.fl .dlg h2{margin-top:0}.fl .dlg .pl .nm small{display:block;font-weight:400;font-size:14px}" +
    "html.d-metro .fl .pl,html.d-metro .fl .op,html.d-metro .fl .dlg,html.d-metro .fl textarea,html.d-metro .fl .phase,html.d-metro .fl .fl-tg,html.d-metro .fl .btn,html.d-metro .fl input,html.d-metro .fl select{border-radius:0}";
  function colors(c) {
    return ".fl .pl{background:" + c.sf2 + "}.fl .fl-tg{background:" + c.acs + "}.fl .fl-tg.p{background:none;border:2px solid " + c.ok + ";padding:1px 7px;font-weight:700}" +
      ".fl .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.fl .dot.off{background:" + c.mu + "}" +
      ".fl .phase{background:" + c.bg + ";background-image:linear-gradient(" + c.acs + "," + c.acs + ")}.fl .err,.fl .eng{color:" + c.err + "}.fl .code,.fl .wort{color:" + c.link + "}" +
      ".fl .op{background:" + c.sf + ";color:" + c.tx + ";border:2px solid " + c.bd + "}.fl .op.an{background:" + c.acs + ";border-color:" + c.link + "}.fl .op.gut{border-color:" + c.ok + "}.fl .dlg{background:" + c.bg + ";color:" + c.tx + "}" +
      ".fl input[type=text],.fl input[type=number],.fl select,.fl textarea{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
  }
  (function () {
    var s = d.createElement("style");
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
    box.className = (box.className ? box.className + " " : "") + "fl";
  })();

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); lokal = false; code = key = ""; v = null; ls("fl.game", null); box.onclick = null;
    var h = '<h2>Flunker-Lexikon</h2><p class="muted">Ein seltsames Wort, das es wirklich gibt: Alle erfinden eine Erklärung dazu. Dann steht die echte dazwischen, und jeder tippt, welche stimmt. Punkte gibt es fürs Erkennen und fürs Reinlegen.</p>';
    if (server) {
      h += '<button type="button" class="btn big" id="iNew">Runde erstellen</button>' +
        '<div class="row"><input type="text" class="grow" id="iCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="iJoin">Beitreten</button></div><div id="iOffen"></div>';
    } else {
      h += '<p class="muted">Mit mehreren Geräten geht es nur auf dem edding-Server (edding.sytes.net).</p>';
    }
    h += '<button type="button" class="btn tonal big" id="iLokal">Auf einem Gerät spielen</button><button type="button" class="btn text" id="iEigen">Eigene Wörter</button><p class="err" id="iErr">' + esc(msg || "") + "</p>";
    box.innerHTML = h;
    on("#iNew", function () { needName(function () { post(API, tok({ a: "create", cfg: cfgJson(cfgLesen()) }), function (e, r) { if (e) { home(e); return; } enter(r); }); }); });
    on("#iJoin", function () { join(q("#iCode").value); });
    enterKey("#iCode", function () { join(q("#iCode").value); });
    if (w.OFFEN) { w.OFFEN.liste(q("#iOffen"), "flunkern", offenJoin); }
    on("#iLokal", function () { Lokal.auf(); });
    on("#iEigen", function () { eigene(function () {}); });
  }
  function err(m) { var e = q("#iErr") || q(".err"); if (e) { e.innerHTML = esc(m); } else if (m) { toastMsg(m); } }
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
        '<input type="text" id="iName" maxlength="15" placeholder="Nickname" aria-label="Nickname" autocomplete="nickname"><button type="button" class="btn big" id="iNameGo">Festlegen</button>' +
        '<p class="muted">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen:</p>' +
        '<div class="row"><input type="text" id="iLink" maxlength="9" placeholder="Code" aria-label="Übertragungscode" style="max-width:160px;margin:0 3px 6px"><button type="button" class="btn tonal" id="iLinkGo">Übernehmen</button></div>' +
        '<button type="button" class="btn text" id="iBack">Zurück</button><p class="err" id="iErr"></p>';
      function got(e2, r2) { if (e2) { err(e2); return; } ls("lb.token", r2.token); ls("lb.name", r2.name); next(); }
      on("#iBack", function () { home(); });
      on("#iNameGo", function () { post(LB, tok({ a: "register", name: trim(q("#iName").value) }), got); });
      on("#iLinkGo", function () { post(LB, tok({ a: "claim", code: String(q("#iLink").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") }), got); });
    });
  }

  /* ---------- Blockierte Personen (wie beim Werwolf) ---------- */
  var frage = null, frageId = 0;
  function blocked(pid) { return !!(v && v.blk && v.blk.indexOf(pid) >= 0); }
  function dots(pid, name) { return w.BL && v.blk && pid && pid !== v.my ? w.BL.btn("data-bl", pid + "|" + name, name) : ""; }
  function blTag(pid) { return blocked(pid) ? ' <span class="muted">(blockiert)</span>' : ""; }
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
    code = r.code; key = r.key; ls("fl.game", code); v = null; chatId = 0; chat = []; lastNo = sig = ""; textNo = 0;
    box.innerHTML = '<p class="muted">Verbinde …</p>'; poll();
  }
  function leave() { post(API, { a: "leave", code: code, key: key }, function () { home(); }); }
  function stop() { clearTimeout(timer); timer = 0; }
  function schreibt() { return !!(v && v.status === "running" && v.phase === "schreiben" && textNo === v.no); }
  /* Beim Schreiben geht die Erklärung mit jeder Abfrage mit, dann ist nichts verloren, wenn die Zeit abläuft oder die Seite neu lädt */
  function paket(p) {
    p.code = code; p.key = key; p.c = chatId;
    if (schreibt()) { sammeln(); p.txt = text; if (p.no == null) { p.no = v.no; } }
    return p;
  }
  function poll() {
    stop();
    if (!code) { return; }
    if (busy) { timer = setTimeout(poll, 300); return; }
    busy = true;
    var my = code;
    post(API, paket({ a: "s" }), function (e, r, status) {
      busy = false;
      if (code !== my) { return; }
      if (e) {
        if (status === 404 || status === 403) { home(e); return; }
        timer = setTimeout(poll, 3000); return;
      }
      update(r);
      timer = setTimeout(poll, d.hidden ? 4000 : 1300);
    });
  }
  function send(params, cb) {
    var my = code;
    post(API, paket(params), function (e, r) {
      if (code !== my) { return; }
      if (e) { toastMsg(e); if (cb) { cb(e); } return; }
      update(r); if (cb) { cb(null, r); }
    });
  }
  function update(r) {
    if (v && r.ver < v.ver) { return; }                       // ältere Antwort, die später kam
    var k, no = r.status + (r.no || 0), neu = no !== lastNo, news = false, s, vor = v;
    if (r.chat) { for (k = 0; k < r.chat.length; k++) { if (r.chat[k].id > chatId) { chat.push(r.chat[k]); chatId = r.chat[k].id; news = true; } } }
    if (vor && vor.status !== "lobby" && r.status === "lobby") { chat = []; }
    s = no + "|" + r.ver + "|" + r.blk + "|" + (r.p || r.members).map(function (p) { return p.on ? 1 : 0; }).join("");
    var same = s === sig;
    v = r; sig = s; lastNo = no;
    endAt = r.left == null ? 0 : +new Date() + r.left * 1000;
    if (neu) { piep = 99; if (vor) { ansage(vor); } }
    fragen(r);
    if (r.status === "lobby") { if (!same && !(!neu && typing())) { draw(); } else if (!same) { sig = ""; } }
    else if (r.phase === "schreiben" && !neu) { patchForm(); drawFuss(); }
    else if (!same) { draw(); }
    if (news && r.status !== "lobby") { drawChat(); }
    uhr();
  }
  /* In der Lobby nichts neu zeichnen, während man in den Einstellungen tippt */
  function typing() { var a = d.activeElement; return a && box.contains(a) && a.id !== "iMsg" && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }
  function pname(i) { return v.p[i] ? v.p[i].name : "?"; }
  function redet() { return v.cfg.mode === "tisch" && v.cfg.voice && v.host; }
  function ansage(vor) {
    var i, m;
    if (v.phase === "schreiben") {
      ton("los"); vib(60);
      if (v.neu != null) { toastMsg((v.neu === v.i ? "Du kanntest" : pname(v.neu) + " kannte") + " das Wort. Hier ist ein neues."); }
      if (redet()) { say("Das Wort ist: " + v.wort + "."); }
    } else if (v.phase === "raten") { ton("dran"); vib([100, 60, 100]); if (redet()) { say("Welche Erklärung ist echt?"); } }
    else if (v.phase === "loesung") {
      if (v.i >= 0 && v.i !== v.aus) { ton(v.p[v.i].plus ? "punkt" : "aus"); }
      if (redet()) { say(v.wort + ": " + v.e); }
    } else if (v.status === "done" && vor.status === "running") {
      for (i = m = 0; i < v.p.length; i++) { m = Math.max(m, v.p[i].sum); }
      if (w.SND) { w.SND.end(v.i >= 0 && m > 0 && v.p[v.i].sum === m); }
      if (redet() && sieger().length) { say(sieger().join(" und ") + (sieger().length > 1 ? " haben" : " hat") + " gewonnen!"); }
    }
  }
  /* Uhr auf dem Gerät: läuft zwischen den Abfragen weiter; ist sie beim Schreiben abgelaufen, geht die Erklärung sofort ab */
  function uhr() {
    var t = q("#iLeft"), s = (endAt - new Date()) / 1000, eng;
    if (!v || !endAt || lokal) { return; }
    eng = v.phase === "schreiben" || v.phase === "raten";
    if (t) { t.innerHTML = fmt(s); t.className = "left" + (eng && s <= 10 ? " eng" : ""); }
    if (!eng) { return; }
    if (s > 0 && s <= 5.05 && Math.ceil(s) < piep) { piep = Math.ceil(s); ton("tick"); }
    if (v.phase === "schreiben" && s <= 0 && !zu) { fertig(); }
  }
  setInterval(uhr, 200);

  /* ---------- Einstellungen: {mode, rounds, secs, rat, voice, quelle}, gemerkt in „fl.cfg“; die eigenen Wörter liegen in „fl.own“ ---------- */
  function cfgLesen() {
    var c = lsJson("fl.cfg") || {};
    return { mode: c.mode === "tisch" ? "tisch" : "online", rounds: +c.rounds || 6, secs: +c.secs || 90, rat: +c.rat || 45, voice: c.voice !== false, quelle: c.quelle === "misch" || c.quelle === "nur" ? c.quelle : "fest" };
  }
  function ownLesen() {
    var o = lsJson("fl.own");
    return o instanceof Array ? o.filter(function (k) { return k instanceof Array && k[0] && k[1]; }).slice(0, EIGENE) : [];
  }
  function cfgJson(c) { return JSON.stringify({ mode: c.mode, rounds: c.rounds, secs: c.secs, rat: c.rat, voice: c.voice, eigen: c.quelle === "nur" ? "nur" : "misch", own: c.quelle === "fest" ? [] : ownLesen() }); }
  function wortZahl(n) { return n + (n === 1 ? " eigenes Wort" : " eigene Wörter"); }
  function cfgHtml(c, einGeraet) {
    var n = ownLesen().length, h = '<div class="card">';
    if (!einGeraet) {
      h += '<label for="cMode">Spielart</label><select id="cMode">' + opt("online", c.mode, "Online – jeder an seinem Gerät, mit Chat") + opt("tisch", c.mode, "Am Tisch – jeder mit eigenem Gerät, ohne Chat") + "</select>";
    }
    h += '<div class="row nums"><label>Runden<input type="number" id="cR" min="3" max="12" value="' + c.rounds + '"></label>' +
      (einGeraet ? "" : '<label>Zeit zum Schreiben (s)<input type="number" id="cS" min="45" max="180" value="' + c.secs + '"></label><label>Zeit zum Tippen (s)<input type="number" id="cT" min="20" max="180" value="' + c.rat + '"></label>') + "</div>" +
      '<label for="cQ">Wörter</label><select id="cQ">' + opt("fest", c.quelle, "Mitgelieferte Wörter") + opt("misch", c.quelle, "Gemischt mit eigenen Wörtern") + opt("nur", c.quelle, "Nur eigene Wörter") + "</select>";
    if (c.quelle !== "fest") {
      h += "<p>" + (n ? wortZahl(n) + "." : "<b>Du hast noch keine eigenen Wörter.</b>") + " " + (einGeraet ? "Bei ihnen setzt die erste Person der Liste aus" : "Bei ihnen setzt du aus") + " und bekommst den Durchschnitt der Runde.</p>".replace("bekommst", einGeraet ? "bekommt" : "bekommst") +
        (n && c.quelle === "nur" && n < c.rounds ? '<p class="muted">Gespielt werden dann nur ' + n + (n === 1 ? " Runde" : " Runden") + ".</p>" : "") + '<button type="button" class="btn tonal" id="cOwn">Eigene Wörter bearbeiten</button>';
    }
    if (!einGeraet && c.mode === "tisch") { h += check("cV", c.voice, "Mein Gerät sagt Wort und Auflösung an"); }
    return h + "</div>";
  }
  /* save(neu) nach jeder Änderung; neu = es ändern sich andere Felder, also gleich neu zeichnen */
  function bindCfg(c, save) {
    function merk(neu) { ls("fl.cfg", JSON.stringify(c)); save(neu); }
    function sel(id, k) { var e = q(id); if (e) { e.onchange = function () { c[k] = e.value; merk(true); }; } }
    function num(id, k, lo, hi, neu) { var e = q(id); if (e) { e.onchange = function () { var x = parseInt(e.value, 10); if (!isNaN(x)) { c[k] = Math.max(lo, Math.min(hi, x)); } e.value = c[k]; merk(neu); }; } }
    sel("#cMode", "mode"); sel("#cQ", "quelle"); num("#cR", "rounds", 3, 12, c.quelle === "nur"); num("#cS", "secs", 45, 180); num("#cT", "rat", 20, 180);
    var e = q("#cV");
    if (e) { e.onchange = function () { c.voice = !!e.checked; merk(false); }; }
    on("#cOwn", function () { eigene(function () { merk(true); }); });
  }
  function cfgSummary(c) {
    return "<p><b>" + (c.mode === "online" ? "Online mit Chat" : "Am Tisch") + "</b> · " + c.rounds + " Runden · " + c.secs + " s zum Schreiben, " + c.rat + " s zum Tippen</p>" +
      (c.ownN ? '<p class="muted">' + (c.eigen === "nur" ? "Nur " : "Mit bis zu ") + wortZahl(c.ownN).replace("eigene Wörter", c.eigen === "nur" ? "eigene Wörter" : "eigenen Wörtern").replace("eigenes Wort", c.eigen === "nur" ? "eigenes Wort" : "eigenen Wort") + " des Gastgebers.</p>" : "");
  }
  /* neu zeichnen und wieder auf das Feld von eben gehen */
  function refocus(fn) { var a = d.activeElement, id = a && box.contains(a) && a.id; fn(); if (id && (a = d.getElementById(id))) { try { a.focus(); } catch (e) {} } }

  /* ---------- Eigene Wörter: Dialog über der Seite, damit das Abfragen nichts wegwischt. fertigFn() nach dem Schließen ---------- */
  function eigene(fertigFn) {
    var l = ownLesen(), nr = -1, vorher = d.activeElement, b = d.createElement("div");
    b.className = "fl"; b.setAttribute("role", "dialog"); b.setAttribute("aria-modal", "true"); b.setAttribute("aria-label", "Eigene Wörter");
    d.body.appendChild(b);
    function $id(x) { return d.getElementById(x); }
    function merk() { ls("fl.own", JSON.stringify(l)); }
    function zeig(fokus) {
      var k = nr >= 0 ? l[nr] : ["", ""], i, h = '<div class="back"><div class="dlg"><h2>Eigene Wörter</h2><p class="muted">Bis zu ' + EIGENE + " seltsame Wörter mit der echten Erklärung. Sie bleiben in diesem Browser gespeichert. Mit einer Online-Runde gehen sie an den Server und verschwinden dort mit der Runde.</p>" +
        '<label for="eW">Wort</label><input type="text" id="eW" maxlength="40" autocomplete="off" value="' + esc(k[0]) + '"><label for="eE">Echte Erklärung</label><textarea id="eE" maxlength="' + LANG + '">' + esc(k[1]) + "</textarea>" +
        '<p class="err" id="eErr"></p><div class="row"><button type="button" class="btn" id="eOk">' + (nr >= 0 ? "Änderung speichern" : "Wort hinzufügen") + "</button>" + (nr >= 0 ? '<button type="button" class="btn text" id="eAb">Abbrechen</button>' : "") + "</div>";
      if (l.length) { h += "<h3>" + wortZahl(l.length) + "</h3>"; }
      for (i = l.length - 1; i >= 0; i--) {
        h += '<div class="pl"><span class="nm">' + esc(l[i][0]) + "<small>" + esc(l[i][1]) + '</small></span><button type="button" class="btn tonal mini" data-aend="' + i + '" aria-label="' + esc(l[i][0]) + ' ändern">Ändern</button><button type="button" class="btn text mini" data-weg="' + i + '" aria-label="' + esc(l[i][0]) + ' löschen">✕</button></div>';
      }
      b.innerHTML = h + '<button type="button" class="btn big" id="eZu" style="margin-top:12px">Fertig</button></div></div>';
      $id("eW").onkeydown = function (e) { if (e.keyCode === 13) { e.preventDefault(); $id("eE").focus(); } };
      $id("eE").onkeydown = function (e) { if (e.keyCode === 13) { e.preventDefault(); speichern(); } };
      if (fokus) { $id("eW").focus(); }
    }
    function speichern() {
      var t = trim($id("eW").value), x = trim($id("eE").value).slice(0, LANG), f = "";
      if (!norm(t)) { f = "Das Wort fehlt."; } else if (!norm(x)) { f = "Die Erklärung fehlt."; }
      else if (l.some(function (k, j) { return j !== nr && norm(k[0]) === norm(t); })) { f = "Dieses Wort gibt es schon."; }
      else if (nr < 0 && l.length >= EIGENE) { f = "Mehr als " + EIGENE + " Wörter gehen nicht."; }
      if (f) { $id("eErr").innerHTML = f; return; }
      if (nr >= 0) { l[nr] = [t, x]; } else { l.push([t, x]); }
      nr = -1; merk(); zeig(true);
    }
    function schliessen() {
      if (nr < 0 && (trim($id("eW").value) || trim($id("eE").value)) && !w.confirm("Das angefangene Wort ist noch nicht gespeichert. Trotzdem schließen?")) { return; }
      d.removeEventListener("keydown", taste, false); d.body.removeChild(b); if (vorher && vorher.focus) { try { vorher.focus(); } catch (e) {} } fertigFn();
    }
    function taste(e) {
      var f, a = d.activeElement;
      if (e.keyCode === 27) { schliessen(); return; }
      if (e.keyCode !== 9) { return; }
      f = b.querySelectorAll("button,input,textarea");           // Tab bleibt im Dialog
      if (e.shiftKey && a === f[0]) { f[f.length - 1].focus(); e.preventDefault(); } else if (!e.shiftKey && (a === f[f.length - 1] || !b.contains(a))) { f[0].focus(); e.preventDefault(); }
    }
    b.onclick = function (e) {
      var t = e.target || e.srcElement, i;
      while (t && t !== b && t.tagName !== "BUTTON") { t = t.parentNode; }
      if (!t || t === b) { return; }
      if (t.getAttribute("data-aend") != null) { nr = +t.getAttribute("data-aend"); zeig(true); }
      else if (t.getAttribute("data-weg") != null) { i = +t.getAttribute("data-weg"); if (w.confirm("„" + l[i][0] + "“ löschen?")) { l.splice(i, 1); nr = -1; merk(); zeig(true); } }
      else if (t.id === "eOk") { speichern(); } else if (t.id === "eAb") { nr = -1; zeig(true); } else if (t.id === "eZu") { schliessen(); }
    };
    d.addEventListener("keydown", taste, false);
    zeig(true);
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
    var c = v.cfg, h = "", i, m, n = v.members.length;
    h += '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + "</h3>" +
      '<p class="muted">Mitspieler öffnen das Flunker-Lexikon, tippen auf „Beitreten“ und geben den Code ein – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="iQr"></span><button type="button" class="btn tonal" id="iCopy" style="margin-top:8px">Link kopieren</button></div><h3>Mitspieler (' + n + ")</h3>";
    for (i = 0; i < n; i++) {
      m = v.members[i];
      h += '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + blTag(m.pid) + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" + (m.host ? '<span class="fl-tg">Gastgeber</span>' : "") +
        (v.host && !m.host ? '<button type="button" class="btn text mini" data-kick="' + m.pid + '">entfernen</button>' : "") + dots(m.pid, m.name) + "</div>";
    }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    h += "<h3>Einstellungen</h3>";
    if (!v.host) { h += '<div class="card">' + cfgSummary(c) + '<p class="muted" style="margin:0">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>"; }
    else { h += cfgHtml({ mode: c.mode, rounds: c.rounds, secs: c.secs, rat: c.rat, voice: c.voice, quelle: cfgLesen().quelle }, false) + '<button type="button" class="btn big" id="iStart"' + (n < MIN ? " disabled" : "") + ">Spiel starten</button>" + (n < MIN ? '<p class="muted">Es braucht mindestens " + MIN + " Mitspieler.</p>' : ""); }
    box.innerHTML = h + '<p class="err" id="iErr"></p><button type="button" class="btn text" id="iLeave">Runde verlassen</button>';
    withQr(function () {
      try { var qr = w.qrcode(0, "M"); qr.addData(joinUrl()); qr.make(); var el = q("#iQr"); if (el) { el.innerHTML = '<img class="qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">'; } } catch (e) {}
    });
    on("#iCopy", function () { var u = joinUrl(); if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(function () { toastMsg("Link kopiert"); }, function () { w.prompt("Link:", u); }); } else { w.prompt("Link:", u); } });
    if (w.OFFEN) { w.OFFEN.bind(box, function (an) { send({ a: "offen", an: an }); }); }
    on("#iLeave", function () { if (w.confirm("Runde verlassen?")) { leave(); } });
    box.onclick = function (e) {
      var kb = closestAttr(e, "data-kick"), bl = closestAttr(e, "data-bl");
      if (bl) { blToggle(bl.getAttribute("data-bl")); return; }
      if (kb) { send({ a: "kick", who: kb.getAttribute("data-kick") }); }
    };
    if (!v.host) { return; }
    var nc = { mode: c.mode, rounds: c.rounds, secs: c.secs, rat: c.rat, voice: c.voice, quelle: cfgLesen().quelle };
    function save(cb) {
      clearTimeout(cfgTimer); cfgTimer = 0;
      var my = code;
      post(API, { a: "cfg", code: code, key: key, c: chatId, cfg: cfgJson(nc) }, function (e, r) {
        if (code !== my) { return; }
        if (e) { err(e); return; }
        if (typeof cb === "function") { v = r; cb(); return; }
        if (cfgTimer) { return; }                              // schon wieder geändert: die nächste Antwort abwarten
        update(r);
      });
    }
    bindCfg(nc, function (neu) { clearTimeout(cfgTimer); cfgTimer = 0; if (neu) { v.cfg.mode = nc.mode; save(); refocus(draw); } else { cfgTimer = setTimeout(save, 500); } });
    on("#iStart", function () { save(function () { send({ a: "start" }); }); });
  }

  /* ---------- Laufendes Spiel ----------
     Feste Bereiche: #gTop (Spiel), #gChat, #gSay (Eingabe), #gBot. Chat-Eingabe und Textfeld bleiben beim Abfragen stehen, damit die
     Bildschirmtastatur nicht zugeht. */
  function draw() {
    if (!v) { return; }
    if (v.status === "lobby") { drawLobby(); return; }
    if (!q("#gTop")) { box.innerHTML = '<div id="gTop"></div><div id="gChat"></div><div id="gSay"></div><div id="gBot"></div>'; box.onclick = klick; }
    var t = q("#gTop"), f = { schreiben: formHtml, raten: ratenHtml, loesung: loesHtml, ende: endeHtml }[v.phase], neu = t.getAttribute("data-no") !== String(v.no), fo;
    if (v.phase === "schreiben" && textNo !== v.no) { textNo = v.no; text = v.mein; zu = v.fin.indexOf(v.i) >= 0; }
    fo = !neu && d.activeElement && t.contains(d.activeElement) ? d.activeElement.getAttribute("data-f") : null;
    t.setAttribute("data-no", v.no);
    t.innerHTML = f();
    if (fo && (fo = t.querySelector('[data-f="' + fo + '"]'))) { try { fo.focus(); } catch (e) {} }
    if (v.phase === "schreiben") { bindForm(); }
    drawChat(); drawFuss();
    if (neu) { w.scrollTo(0, 0); }
    uhr();
  }
  function drawFuss() {
    var e = q("#gBot"), h = v.status === "running" ? '<button type="button" class="btn text" data-los="leave">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" data-los="ende">Spiel für alle beenden</button>' : "") : "";
    if (e && e.getAttribute("data-h") !== h) { e.innerHTML = h; e.setAttribute("data-h", h); }
  }
  function kopf(titel, sub, mitte, wort) {
    return '<div class="phase' + (mitte ? " mitte" : " fest") + '"><div class="tx"><b' + (wort ? ' class="wort" lang="de"' : "") + ">" + titel + "</b><span>" + sub + "</span></div>" + (v.left != null ? '<div class="left" id="iLeft">' + fmt(v.left) + "</div>" : "") + "</div>";
  }
  function rundeText() { return "Runde " + v.r + " von " + v.runden; }

  /* Schreiben */
  function warten(offen) {
    var n = v.p.filter(function (p, i) { return p.on && i !== v.aus && offen.indexOf(i) < 0; }).length;
    return n ? "Warte auf " + n + (n === 1 ? " Person" : " Leute") + " …" : "Gleich geht es weiter …";
  }
  function formHtml() {
    if (v.i === v.aus) { return kopf(esc(v.wort), rundeText(), false, true) + '<div class="card"><p>Das ist dein eigenes Wort. Du setzt aus und bekommst den Durchschnitt der Runde.</p><p class="muted" id="iHin" style="margin:0"></p></div>'; }
    return kopf(esc(v.wort), rundeText(), false, true) + '<div class="card"><label for="iText"><b>Was könnte das sein?</b> Erfinde eine Erklärung, die echt klingt.</label><textarea id="iText" maxlength="' + LANG + '" autocomplete="off" enterkeyhint="done" style="margin-top:8px">' + esc(text) + '</textarea><p class="zahl muted" id="iZahl"></p>' +
      '<button type="button" class="btn big" id="iFertig">Fertig</button><p class="muted" id="iHin" style="margin:0"></p></div><button type="button" class="btn text" id="iKenne">Kenne ich, anderes Wort</button>';
  }
  function sammeln() { var e = q("#iText"); if (e) { text = e.value; } }
  function patchForm() {
    if (!schreibt()) { return; }
    var e = q("#iText"), h = q("#iHin"), k = q("#iKenne");
    if (v.fin.indexOf(v.i) >= 0) { zu = true; }
    if (e) {
      text = e.value; e.disabled = zu; q("#iZahl").innerHTML = text.length + " von " + LANG + " Zeichen";
      q("#iFertig").style.display = zu ? "none" : ""; q("#iFertig").disabled = !norm(text); k.style.display = v.kenn || zu ? "none" : "";
    }
    h.innerHTML = zu ? warten(v.fin) : "";
  }
  function bindForm() {
    var e = q("#iText");
    if (e) {
      e.oninput = patchForm;
      e.onkeydown = function (ev) { if (ev.keyCode === 13) { ev.preventDefault(); e.blur(); } };
      on("#iFertig", fertig);
      on("#iKenne", function () { if (w.confirm("Kennst du das Wort wirklich? Dann bekommen alle ein neues. Das geht nur einmal im Spiel.")) { send({ a: "kenne", no: v.no }); } });
      if (!zu && !("ontouchstart" in w)) { e.focus(); }
    }
    patchForm();
  }
  function fertig() { sammeln(); zu = true; send({ a: "fertig" }); patchForm(); }

  /* Raten */
  function ratenHtml() {
    var aus = v.i === v.aus, da = v.wahl != null, h = kopf(esc(v.wort), "Welche Erklärung ist echt?", false, true);
    if (aus) { h += '<p class="muted">Dein eigenes Wort, du setzt aus.</p>'; }
    h += v.opt.map(function (o, k) {
      return '<button type="button" class="op' + (v.wahl === k ? " an" : "") + '" data-f="o' + k + '" data-o="' + k + '" aria-pressed="' + (v.wahl === k) + '"' + (o.mein || aus ? " disabled" : "") + ">" + esc(o.t) + (o.mein ? "<small>Deine Erklärung</small>" : "") + "</button>";
    }).join("");
    return h + (da || aus ? '<p class="muted" style="text-align:center">' + (da ? "Du kannst dich noch umentscheiden. " : "") + warten(v.fin) + "</p>" : "");
  }

  /* Auflösung und Ende (auch für das Spiel auf einem Gerät) */
  function loesHtml() {
    var idx = v.opt.map(function (o, k) { return k; }), h = kopf(esc(v.wort), rundeText(), false, true);
    function gut(k) { return v.opt[k].art === "echt" || v.opt[k].auch; }
    function rangO(k) { return v.opt[k].art === "echt" ? 0 : v.opt[k].auch ? 1 : v.opt[k].art === "sp" ? 2 : 3; }
    idx.sort(function (a, b) { return rangO(a) - rangO(b) || v.opt[b].wer.length - v.opt[a].wer.length || a - b; });
    h += idx.map(function (k) {
      var o = v.opt[k], von = o.von.map(pname), wer = o.wer.map(pname), z = [];
      if (o.art === "echt") { z.push("<b>Das ist die echte Erklärung.</b>" + (von.length ? " Genauso geschrieben: " + esc(namen(von)) : "")); }
      else { z.push(o.art === "fuell" ? "Vom Spiel erfunden" : "Von <b>" + esc(namen(von)) + "</b>" + (o.auch ? ", zählt auch als richtig" : "")); }
      if (wer.length) { z.push((gut(k) ? "Richtig getippt: " : "Reingefallen: ") + esc(namen(wer))); }
      return '<div class="op' + (gut(k) ? " gut" : "") + '">' + esc(o.t) + "<small>" + z.join("<br>") + "</small>" +
        (o.art === "sp" && (v.host || lokal) ? '<button type="button" class="btn tonal mini" data-f="a' + k + '" data-auch="' + k + '" data-an="' + (o.auch ? 0 : 1) + '">' + (o.auch ? "Doch nicht richtig" : "War fast die echte") + "</button>" : "") + "</div>";
    }).join("");
    return h + "<h3>Punkte</h3>" + (v.aus >= 0 ? '<p class="muted">' + esc(pname(v.aus)) + " hat ausgesetzt und bekommt den Durchschnitt.</p>" : "") + rang(true) + bereitHtml(v.r >= v.runden ? "Zum Ergebnis" : "Nächstes Wort");
  }
  function bereitHtml(t) {
    if (lokal) { return '<button type="button" class="btn big" data-los="lWeiter">' + t + "</button>"; }
    var da = v.bereit.indexOf(v.i) >= 0, n = v.p.filter(function (p) { return p.on; }).length;
    return (da ? '<p class="muted" style="text-align:center">Warte auf die anderen (' + v.bereit.length + " von " + n + " bereit) …</p>" : '<button type="button" class="btn big" data-f="ber" data-ber="1">' + t + "</button>") +
      (v.host ? '<button type="button" class="btn text" data-f="wei" data-wei="1">Für alle weiter</button>' : "");
  }
  function rang(plus) {
    var a = v.p.map(function (p, i) { return { p: p, i: i }; }).sort(function (x, y) { return y.p.sum - x.p.sum || x.i - y.i; }), platz = 0, h = "";
    a.forEach(function (x, n) {
      if (!n || x.p.sum !== a[n - 1].p.sum) { platz = n + 1; }
      h += '<div class="pl"><span class="nm">' + platz + ". " + esc(x.p.name) + (!lokal && x.i === v.i ? " (du)" : "") + (x.p.weg ? ' <span class="muted">(gegangen)</span>' : "") + blTag(x.p.pid) + "</span>" +
        (plus ? '<span class="fl-tg">+' + x.p.plus + "</span>" : "") + '<span class="fl-tg">' + pkt(x.p.sum) + "</span>" + dots(x.p.pid, x.p.name) + "</div>";
    });
    return h;
  }
  function sieger() { var m = 0, o = []; v.p.forEach(function (p) { if (!p.weg) { m = Math.max(m, p.sum); } }); v.p.forEach(function (p) { if (m && !p.weg && p.sum === m) { o.push(p.name); } }); return o; }
  function endeHtml() {
    var s = sieger(), h = kopf(s.length ? esc(namen(s)) + (s.length > 1 ? " haben gewonnen!" : " hat gewonnen!") : "Das Spiel ist vorbei", esc(v.grund), true) + rang(false);
    if (v.best.length) {
      h += "<h3>Beste Flunkereien</h3>" + v.best.map(function (b) { return '<div class="op">' + esc(b.t) + "<small><b>" + esc(b.w) + "</b>, erfunden von " + esc(b.name) + ", " + b.n + (b.n === 1 ? " Person" : " Leute") + " reingelegt</small></div>"; }).join("");
    }
    if (v.rueck.length) { h += "<h3>Das bedeuten die Wörter wirklich</h3>" + v.rueck.map(function (b) { return '<div class="op"><b>' + esc(b.w) + "</b><small>" + esc(b.e) + "</small></div>"; }).join(""); }
    if (lokal) { return h + '<button type="button" class="btn big" data-los="lNeu">Neues Spiel mit denselben Leuten</button><button type="button" class="btn tonal big" data-los="home">Zurück</button>'; }
    return h + (v.host ? '<button type="button" class="btn big" data-los="again">Neues Spiel mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") kann ein neues Spiel starten.</p>") +
      '<button type="button" class="btn tonal big" data-los="home">Runde verlassen</button>';
  }
  function klick(ev) {
    var t = closestAttr(ev, "data-bl"), a, m;
    if (t) { blToggle(t.getAttribute("data-bl")); return; }
    if ((t = closestAttr(ev, "data-auf"))) { m = chat[+t.getAttribute("data-auf")]; m.auf = !m.auf; drawChat(true); return; }
    if ((t = closestAttr(ev, "data-o"))) { if (!t.disabled) { send({ a: "wahl", no: v.no, o: t.getAttribute("data-o") }); } return; }
    if ((t = closestAttr(ev, "data-auch"))) { a = { a: "auch", no: v.no, o: t.getAttribute("data-auch"), an: t.getAttribute("data-an") }; if (lokal) { Lokal.auch(+a.o, a.an === "1"); } else { send(a); } return; }
    if (closestAttr(ev, "data-ber")) { send({ a: "bereit", no: v.no }); return; }
    if (closestAttr(ev, "data-wei")) { send({ a: "weiter", no: v.no }); return; }
    if ((t = closestAttr(ev, "data-los"))) {
      a = t.getAttribute("data-los");
      if (a === "again") { send({ a: "again" }); }
      else if (a === "lWeiter") { Lokal.weiter(); }
      else if (a === "lNeu") { Lokal.neu(); }
      else if (a === "home") { if (lokal) { Lokal.zu(); } else { leave(); } }
      else if (a === "leave" && w.confirm("Runde verlassen? Du kannst dann nicht mehr zurück.")) { leave(); }
      else if (a === "ende" && w.confirm("Spiel für alle beenden?")) { send({ a: "ende" }); }
    }
  }

  /* ---------- Chat (nur online) ---------- */
  function chatLine(m, i) {
    var b = blocked(m.pid);
    if (b && !m.auf) { return '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + esc(m.name) + " (blockiert) – anzeigen</button></div>"; }
    return "<div><b>" + esc(m.name) + "</b>" + dots(m.pid, m.name) + esc(m.x) + (b ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + "</div>";
  }
  function drawChat(keep) {
    var el = q("#gChat"), sy = q("#gSay"), pos;
    if (!el) { return; }
    if (v.cfg.mode !== "online") { el.innerHTML = sy.innerHTML = ""; return; }
    pos = q(".chat") ? q(".chat").scrollTop : 0;
    el.innerHTML = '<h3>Chat</h3><div class="chat card">' + (chat.length ? chat.map(chatLine).join("") : '<p class="muted" style="margin:0">Noch keine Nachrichten.</p>') + "</div>";
    q(".chat").scrollTop = keep ? pos : 1e6;
    if (sy.innerHTML) { return; }
    sy.innerHTML = '<div class="row"><input type="text" class="grow" id="iMsg" maxlength="300" placeholder="Nachricht" aria-label="Nachricht" autocomplete="off" style="width:60%;margin:0 3px 6px"><button type="button" class="btn" id="iSay">Senden</button></div>';
    on("#iSay", sayChat); enterKey("#iMsg", sayChat);
  }
  function sayChat() {
    var e = q("#iMsg"), t = e ? trim(e.value) : "";
    if (!t) { return; }
    e.value = "";
    send({ a: "chat", msg: t }, function (er) { var f = q("#iMsg"); if (er && f && !f.value) { f.value = t; } });
  }

  /* ---------- Auf einem Gerät (ohne Server) ----------
     Das Gerät geht reihum, einmal zum Schreiben, einmal zum Tippen. Regeln wie in flunkern.php (fl_wort, fl_auswahl, fl_punkte), beide zusammen ändern.
     Stand S in localStorage („fl.lokal“): phase setup | gib | tun | loesung | ende, teil schreiben | raten, d = wer dran ist (Platz in S.reihe) */
  var Lokal = (function () {
    var S = null;
    function save() { ls("fl.lokal", JSON.stringify(S)); }
    function leer() { return { phase: "setup", namen: ["", "", ""], dran: [] }; }
    function auf() {
      stop(); code = key = ""; v = null; ls("fl.game", null); lokal = true;
      S = lsJson("fl.lokal");
      if (!S || !S.namen) { S = leer(); }
      zeig();
    }
    function schluss() { S.phase = "setup"; save(); home(); }
    /* Spiel */
    function start() {
      var n = S.namen.map(trim).filter(function (x) { return x; }), c = cfgLesen(), own = c.quelle === "fest" ? [] : ownLesen(), a = [], i, doppelt = n.some(function (x, k) { return n.some(function (y, j) { return j < k && y.toLowerCase() === x.toLowerCase(); }); });
      if (n.length < MIN) { err("Es braucht mindestens " + MIN + " Namen."); return; }
      if (doppelt) { err("Jeder Name darf nur einmal vorkommen."); return; }
      if (c.quelle === "nur" && !own.length) { err("Leg zuerst eigene Wörter an."); return; }
      S.namen = n; S.p = n.map(function (x) { return { name: x, sum: 0, plus: 0, kenn: false }; });
      S.runden = c.quelle === "nur" ? Math.min(c.rounds, own.length) : c.rounds; S.r = 1; S.no = 0; S.offen = shuffle(own.slice()); S.rueck = []; S.best = [];
      for (i = 1; i <= S.runden; i++) { a.push(i); }
      S.eigenIn = c.quelle === "nur" ? a : shuffle(a).slice(0, Math.min(own.length, Math.floor(S.runden / 2)));
      wort();
    }
    function wort() {
      var x, f, i;
      if (S.eigenIn.indexOf(S.r) >= 0 && S.offen.length) { x = S.offen.pop(); S.w = { w: x[0], e: x[1], f: [], aus: 0 }; }
      else {
        f = WOERTER.filter(function (y) { return S.dran.indexOf(y[0]) < 0; });
        if (!f.length) { f = WOERTER; S.dran = []; }
        x = f[rnd(f.length)]; S.dran.push(x[0]); S.w = { w: x[0], e: x[1], f: [x[2], x[3]], aus: -1 };
      }
      S.txt = []; S.wahl = []; S.auch = []; S.opt = []; S.reihe = [];
      for (i = 0; i < S.p.length; i++) { S.txt.push(""); S.wahl.push(null); if (i !== S.w.aus) { S.reihe.push(i); } }
      S.teil = "schreiben"; S.d = 0; S.phase = "gib"; S.no++;
      ton("los"); zeig();
    }
    function naechster() {
      S.d++;
      if (S.d < S.reihe.length) { S.phase = "gib"; }
      else if (S.teil === "schreiben") { auswahl(); S.teil = "raten"; S.d = 0; S.phase = "gib"; }
      else { S.phase = "loesung"; S.no++; S.rueck.push({ w: S.w.w, e: S.w.e }); ton("punkt"); }
      zeig();
    }
    function auswahl() {
      var o = [{ t: form(S.w.e), art: "echt", von: [] }];
      function finde(t) { return o.filter(function (x) { return norm(x.t) === norm(t); })[0]; }
      S.txt.forEach(function (t, i) { var x; if (!norm(t)) { return; } x = finde(t); if (!x) { x = { t: form(t), art: "sp", von: [] }; o.push(x); } x.von.push(i); });
      shuffle(S.w.f.slice()).forEach(function (t) { if (o.length < 5 && !finde(t)) { o.push({ t: t, art: "fuell", von: [] }); } });
      S.opt = shuffle(o);
    }
    function stimmen(k) { var o = []; S.wahl.forEach(function (x, i) { if (x === k) { o.push(i); } }); return o; }
    function punkte() {
      var plus = S.p.map(function () { return 0; }), gut = {}, i, su = 0;
      S.opt.forEach(function (x, k) {
        if (x.art === "echt" || S.auch.indexOf(k) >= 0) { x.von.concat(stimmen(k)).forEach(function (j) { gut[j] = true; }); }
        else { x.von.forEach(function (j) { plus[j] += stimmen(k).length; }); }
      });
      for (i in gut) { if (gut.hasOwnProperty(i)) { plus[i] += 2; } }
      if (S.w.aus >= 0) { S.reihe.forEach(function (j) { su += plus[j]; }); plus[S.w.aus] = Math.round(su / S.reihe.length); }
      return plus;
    }
    function weiter() {
      punkte().forEach(function (n, i) { S.p[i].sum += n; });
      S.opt.forEach(function (x, k) {
        var n = stimmen(k).length;
        if (n && x.art === "sp" && S.auch.indexOf(k) < 0) { x.von.forEach(function (i) { S.best.push({ w: S.w.w, t: x.t, name: S.p[i].name, n: n }); }); }
      });
      if (S.r >= S.runden) { S.best.sort(function (a, b) { return b.n - a.n; }); S.best = S.best.slice(0, 5); S.phase = "ende"; S.no++; if (w.SND) { w.SND.end(null); } zeig(); }
      else { S.r++; wort(); }
    }
    /* dieselbe Ansicht wie vom Server */
    function view() {
      var pl = S.phase === "loesung" ? punkte() : null;
      return { status: S.phase === "ende" ? "done" : "running", phase: S.phase, no: S.no, r: S.r, runden: S.runden, i: -1, aus: S.w.aus, left: null, host: false, cfg: { mode: "geraet" }, bereit: [], wort: S.w.w, e: S.w.e, grund: "", best: S.best, rueck: S.rueck,
        opt: S.opt.map(function (x, k) { return { t: x.t, art: x.art, von: x.von, auch: S.auch.indexOf(k) >= 0, wer: stimmen(k) }; }),
        p: S.p.map(function (p, i) { return { name: p.name, pid: 0, sum: p.sum + (pl ? pl[i] : 0), plus: pl ? pl[i] : 0, weg: false, on: true }; }) };
    }
    function zeig() {
      var h, i, wer;
      save(); box.onclick = null;
      if (S.phase === "setup") { setup(); return; }
      v = view();
      if (S.phase === "loesung" || S.phase === "ende") {
        i = q("#gTop"); i = i && i.getAttribute("data-no") === String(v.no);
        box.innerHTML = '<div id="gTop" data-no="' + v.no + '">' + (S.phase === "ende" ? endeHtml() : loesHtml()) + "</div>" + (S.phase === "ende" ? "" : ab());
        box.onclick = klick; bindAb(); if (!i) { w.scrollTo(0, 0); }
        return;
      }
      wer = S.p[S.reihe[S.d]];
      if (S.phase === "gib") {
        box.innerHTML = kopf(esc(S.w.w), rundeText() + (S.teil === "schreiben" ? " · Erklärungen erfinden" : " · Die echte finden"), true, true) + (S.d === 0 && S.teil === "schreiben" && S.w.aus >= 0 ? '<p class="muted">Ein eigenes Wort: ' + esc(S.p[S.w.aus].name) + " setzt aus.</p>" : "") +
          '<div class="card" style="text-align:center"><p style="font-size:20px">Gib das Gerät an <b>' + esc(wer.name) + '</b>.</p><p class="muted">Alle anderen schauen weg.</p><button type="button" class="btn big" id="lDa">Ich bin ' + esc(wer.name) + "</button></div>" + ab();
        on("#lDa", function () { S.phase = "tun"; zeig(); });
      } else if (S.teil === "schreiben") {
        box.innerHTML = kopf(esc(S.w.w), esc(wer.name) + " schreibt", false, true) + '<div class="card"><label for="iText"><b>Was könnte das sein?</b> Erfinde eine Erklärung, die echt klingt.</label><textarea id="iText" maxlength="' + LANG + '" autocomplete="off" style="margin-top:8px"></textarea><p class="zahl muted" id="iZahl"></p>' +
          '<button type="button" class="btn big" id="iFertig">Fertig</button></div>' + (wer.kenn ? "" : '<button type="button" class="btn text" id="iKenne">Kenne ich, anderes Wort</button>');
        h = q("#iText");
        h.oninput = function () { q("#iZahl").innerHTML = h.value.length + " von " + LANG + " Zeichen"; q("#iFertig").disabled = !norm(h.value); };
        h.onkeydown = function (ev) { if (ev.keyCode === 13) { ev.preventDefault(); h.blur(); } };
        h.oninput(); h.focus();
        on("#iFertig", function () { S.txt[S.reihe[S.d]] = trim(h.value); naechster(); });
        on("#iKenne", function () { if (w.confirm("Kennst du das Wort wirklich? Dann fängt die Runde mit einem neuen an. Das geht nur einmal im Spiel.")) { wer.kenn = true; wort(); } });
      } else {
        box.innerHTML = kopf(esc(S.w.w), esc(wer.name) + ": Welche Erklärung ist echt?", false, true) + S.opt.map(function (o, k) {
          var mein = o.von.indexOf(S.reihe[S.d]) >= 0;
          return '<button type="button" class="op" data-o="' + k + '"' + (mein ? " disabled" : "") + ">" + esc(o.t) + (mein ? "<small>Deine Erklärung</small>" : "") + "</button>";
        }).join("");
        box.onclick = function (e) { var t = closestAttr(e, "data-o"); if (t && !t.disabled) { S.wahl[S.reihe[S.d]] = +t.getAttribute("data-o"); ton("karte"); naechster(); } };
      }
      bindAb(); w.scrollTo(0, 0);
    }
    function ab() { return '<button type="button" class="btn text" id="lAb">Spiel abbrechen</button>'; }
    function bindAb() { on("#lAb", function () { if (w.confirm("Spiel abbrechen?")) { S.phase = "setup"; zeig(); } }); }
    function setup() {
      var c = cfgLesen();
      v = null;
      box.innerHTML = '<h2>Auf einem Gerät</h2><p class="muted">Das Gerät geht reihum: erst zum Erfinden, dann zum Tippen. Geht auch ohne Internet.</p><div class="card"><h3 style="margin-top:0">Wer spielt mit?</h3>' +
        S.namen.map(function (n, i) { return '<div class="row"><input type="text" class="grow" data-n="' + i + '" id="lN' + i + '" maxlength="15" autocomplete="off" placeholder="Name ' + (i + 1) + '" aria-label="Name ' + (i + 1) + '" value="' + esc(n) + '" style="width:60%;margin:0 3px 6px">' + (S.namen.length > MIN ? '<button type="button" class="btn text mini" data-nw="' + i + '" aria-label="Zeile ' + (i + 1) + ' entfernen">✕</button>' : "") + "</div>"; }).join("") +
        (S.namen.length < MAX ? '<button type="button" class="btn tonal" id="lPlus">Noch jemand</button>' : "") + "</div>" + cfgHtml(c, true) +
        '<p class="err" id="iErr"></p><button type="button" class="btn big" id="lGo">Los geht’s</button><button type="button" class="btn text" id="lZu">Zurück</button>';
      all("[data-n]").forEach(function (e, i, l) {
        e.oninput = function () { S.namen[i] = e.value; save(); };
        e.onkeydown = function (ev) { if (ev.keyCode === 13) { ev.preventDefault(); if (l[i + 1]) { l[i + 1].focus(); } else { e.blur(); } } };
      });
      all("[data-nw]").forEach(function (e, i) { e.onclick = function () { S.namen.splice(i, 1); zeig(); }; });
      on("#lPlus", function () { S.namen.push(""); zeig(); q("#lN" + (S.namen.length - 1)).focus(); });
      bindCfg(c, function (neu) { if (neu) { refocus(zeig); } });
      on("#lGo", start); on("#lZu", schluss);
    }
    return { auf: auf, zu: schluss, weiter: weiter, neu: start, st: function () { return S; }, busy: function () { return !!S && S.phase !== "setup"; },
      auch: function (k, an) { S.auch = S.auch.filter(function (x) { return x !== k; }); if (an) { S.auch.push(k); } zeig(); } };
  })();

  /* ---------- Los ---------- */
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), alt = ls("fl.game");
    if (m && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    if (!server) { home(); return; }
    if (m) { home(); if (alt === m[1].toUpperCase()) { joinGo(alt, false); } else { join(m[1]); } return; }
    function normal(msg) {
      if (!alt) { home(msg); return; }
      box.innerHTML = '<p class="muted">Verbinde …</p>';
      post(API, tok({ a: "enter", code: alt }), function (e, r) { if (e) { home(e); return; } enter(r); });
    }
    if (!w.OFFEN || !w.OFFEN.start("flunkern", offenJoin, normal)) { normal(); }
  })();
  if (typeof onLeave === "function") { onLeave(stop); }
  d.addEventListener("visibilitychange", function () { if (!d.hidden && code) { poll(); } });
  w.__fl = { view: function () { return v; }, lokal: function () { return Lokal.st(); }, norm: norm };
})(window, document);
