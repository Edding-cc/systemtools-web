/* edding – Stadt, Land, Fluss. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/stadtland/stadtland.js). Braucht design.js, common.js ($, rnd), kategorien.js und
   blockieren.js. Aufbau wie apps/imposter/imposter.js.

   Je Runde ein Buchstabe und 3 bis 8 Kategorien. Wer alles hat, drückt „Stopp“. Danach sehen alle die Antworten und stimmen über Strittiges ab.
   Drei Spielarten:
     online  – jeder an seinem Gerät, mit Chat (Server /api/stadtland.php)
     tisch   – jeder am eigenen Gerät am selben Tisch, ohne Chat, optional Sprachansage beim Gastgeber
     Papier  – ein Gerät zeigt Buchstabe, Kategorien und Uhr (Papier), ohne Server, auch ohne Internet */
(function (w, d) {
  "use strict";
  var API = "/api/stadtland.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", KAT = w.STADTLAND_KATEGORIEN, LANG = 60;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var papierBusy = function () { return false; };
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code || papierBusy(); } };
  var box = $("#sl"), v = null, code = "", key = "", timer = 0, busy = false, chatId = 0, chat = [], lastNo = "", sig = "", cfgTimer = 0;
  var ans = [], ansNo = 0, endAt = 0, zu = false, wahl = null, piep = 99, TITEL = {};
  (function () { var g, i; for (g in KAT) { if (KAT.hasOwnProperty(g)) { for (i = 0; i < KAT[g].length; i++) { TITEL[KAT[g][i][0]] = KAT[g][i][1]; } } } })();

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
  /* Beginnt die Antwort mit dem Buchstaben? Ein Artikel davor stört nicht. Gleich wie sl_passt auf dem Server. */
  function passt(s, b) {
    var m;
    s = String(s).toLowerCase().replace(/[äáàâ]/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/[éèê]/g, "e").replace(/^[\s!-\/:-@\[-`{-~–—„“”‚‘’»«…]+/, "");
    b = b.toLowerCase();
    if (s.charAt(0) === b) { return true; }
    m = /^(?:der|die|das|den|dem|ein|eine|einen|einem) +[\s!-\/:-@\[-`{-~–—„“”‚‘’»«…]*(.)/.exec(s);
    return !!m && m[1] === b;
  }

  var CSS = ".sl h2{font-size:19px;margin:16px 0 8px}.sl h3{font-size:16px;margin:12px 0 6px}.sl p{margin:0 0 8px}" +
    ".sl .row{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;margin:0 -3px}" +
    ".sl .row>*{margin:0 3px 6px}.sl .btn{min-height:42px}.sl .grow{-ms-flex:1 1 auto;flex:1 1 auto}" +
    ".sl .btn.big{border-radius:14px}.sl .big{display:block;width:100%;min-height:52px;margin:0 0 8px;font-size:17px}" +
    ".sl .card{padding:14px;margin:0 0 10px}.sl .muted{opacity:.75;font-size:14px}" +
    ".sl .pl{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:9px 10px;margin:0 0 6px;border-radius:12px}" +
    ".sl .pl .nm{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis}" +
    ".sl .sl-tg{display:inline-block;-ms-flex:none;flex:none;font-size:12px;margin-left:6px;padding:2px 7px;border-radius:999px;white-space:nowrap}" +
    ".sl .dot{display:inline-block;-ms-flex:none;flex:none;width:8px;height:8px;border-radius:50%;margin-right:8px}" +
    ".sl .phase{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:10px 14px;border-radius:16px;margin:0 0 10px}" +
    ".sl .phase.mitte{display:block;text-align:center;padding:16px 10px}.sl .phase .tx{-ms-flex:1 1 0px;flex:1 1 0;min-width:0}.sl .phase b{display:block;font-size:20px}.sl .phase span{font-size:15px}" +
    ".sl .phase .bu{-ms-flex:none;flex:none;font-size:52px;line-height:60px;min-width:60px;text-align:center;font-weight:800;margin-right:14px}.sl .phase .bu.xl{font-size:150px;line-height:1.1;margin:0}" +
    ".sl .left{-ms-flex:none;flex:none;font-size:28px;font-weight:700;margin-left:8px;font-variant-numeric:tabular-nums}.sl .mitte .left{margin:4px 0 0}" +
    ".sl .fest{position:-webkit-sticky;position:sticky;top:64px;z-index:5}" +
    ".sl input[type=text],.sl input[type=number],.sl select{width:100%;box-sizing:border-box;margin:0 0 8px;padding:9px 10px;font:inherit;font-size:16px}" +
    ".sl .feld{margin:0 0 4px}.sl .feld label{display:block;font-weight:600;margin:0 0 3px}.sl .feld small{display:block;min-height:18px;margin:-6px 0 0;font-size:13px}.sl .feld input[disabled]{opacity:.7}" +
    ".sl .cats{margin:0 0 8px}.sl .cats label{display:inline-block;width:49%;min-width:150px;box-sizing:border-box;padding:6px 6px 6px 24px;text-indent:-24px;vertical-align:top;cursor:pointer}@media(max-width:359px){.sl .cats label{width:100%}}.sl .cats.lang label{width:100%}@media(min-width:700px){.sl .cats.lang label{width:49%}}" +
    ".sl .kopf{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center}.sl .kopf h3{-ms-flex:1 1 0px;flex:1 1 0}.sl .kopf .btn,.sl .mini{min-height:34px;padding:4px 10px;font-size:14px}" +
    ".sl .an{padding:8px 0;border-top:1px solid rgba(128,128,128,.22)}.sl .an:first-child{border-top:0}.sl .an .o{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center}.sl .an .nm{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;font-size:14px}" +
    ".sl .an .nm b{display:block;font-size:17px;word-wrap:break-word;overflow-wrap:anywhere}.sl .an.null .nm b{text-decoration:line-through;opacity:.65}.sl .an.leer .nm b{text-decoration:none}" +
    ".sl .an .kn{margin:4px -3px 0}.sl .an .kn .btn{margin:0 3px 2px}.sl .an .st{font-size:14px;margin:2px 0 0}" +
    ".sl .stimm{position:fixed;left:0;right:0;bottom:0;z-index:60;padding:12px 16px 16px;box-shadow:0 -4px 18px rgba(0,0,0,.35)}.sl .stimm>div{max-width:640px;margin:0 auto}.sl .stimm p{font-size:17px;word-wrap:break-word;overflow-wrap:anywhere}.sl .stimm .btn{-ms-flex:1 1 0px;flex:1 1 0}.sl .platz{height:190px}" +
    ".sl .chat{max-height:300px;overflow:auto;font-size:15px;margin:0 0 8px}.sl .chat div{padding:3px 0;word-wrap:break-word;overflow-wrap:anywhere}.sl .chat b{margin-right:6px}" +
    ".sl .chat .bl-dots{height:24px;width:32px;line-height:20px;margin-right:4px}.sl .pl .bl-dots{-ms-flex:none;flex:none;margin:-6px -4px -6px 4px}" +
    ".sl .qr{display:block;width:160px;height:160px;background:#fff;padding:6px;border-radius:8px;image-rendering:pixelated;-ms-interpolation-mode:nearest-neighbor}" +
    ".sl .code{font-size:32px;font-weight:800;letter-spacing:.14em}.sl .err{min-height:18px;font-size:14px}.sl .err:empty{display:none}" +
    ".sl label.ck{display:block;padding:6px 0 6px 24px;text-indent:-24px;cursor:pointer}.sl .ck input,.sl .cats input{width:16px;height:16px;margin:0 8px 0 0;padding:0;vertical-align:-2px}.sl .nums>label{-ms-flex:1 1 120px;flex:1 1 120px;font-size:14px}" +
    ".sl .liste{padding:2px 14px;margin:0 0 10px;list-style:none}.sl .liste li{padding:8px 0;font-size:20px;border-bottom:1px solid rgba(128,128,128,.22);word-wrap:break-word;overflow-wrap:anywhere}.sl .liste li:last-child{border-bottom:0}" +
    "html.d-metro .sl .pl,html.d-metro .sl .phase,html.d-metro .sl .sl-tg,html.d-metro .sl .btn,html.d-metro .sl input,html.d-metro .sl select{border-radius:0}";
  function colors(c) {
    return ".sl .pl{background:" + c.sf2 + "}.sl .sl-tg{background:" + c.acs + "}.sl .sl-tg.p{background:none;border:2px solid " + c.ok + ";padding:1px 7px;font-weight:700}" +
      ".sl .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.sl .dot.off{background:" + c.mu + "}" +
      ".sl .phase{background:" + c.bg + ";background-image:linear-gradient(" + c.acs + "," + c.acs + ")}.sl .err,.sl .eng,.sl .feld small{color:" + c.err + "}.sl .code,.sl .bu{color:" + c.link + "}" +
      ".sl .stimm{background:" + c.bg + ";color:" + c.tx + ";border-top:2px solid " + c.act + "}" +
      ".sl input[type=text],.sl input[type=number],.sl select{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.sl .feld.falsch input{border-color:" + c.err + "}";
  }
  (function () {
    var s = d.createElement("style");
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
    box.className = (box.className ? box.className + " " : "") + "sl";
  })();

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); code = key = ""; v = null; ls("sl.game", null); box.onclick = null;
    var h = '<h2>Stadt, Land, Fluss</h2><p class="muted">Ein Buchstabe, mehrere Kategorien: Wer zuerst zu allem etwas hat, ruft „Stopp“. Danach stimmt ihr über strittige Antworten ab. Es gibt klassische und Quatsch-Kategorien, und du kannst eigene anlegen.</p>';
    if (server) {
      h += '<button type="button" class="btn big" id="iNew">Runde erstellen</button>' +
        '<div class="row"><input type="text" class="grow" id="iCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="iJoin">Beitreten</button></div><div id="iOffen"></div>';
    } else {
      h += '<p class="muted">Mit mehreren Geräten geht es nur auf dem edding-Server (edding.sytes.net).</p>';
    }
    h += '<button type="button" class="btn tonal big" id="iPapier">Auf Papier spielen (ein Gerät)</button><p class="err" id="iErr">' + esc(msg || "") + "</p>";
    box.innerHTML = h;
    on("#iNew", function () { needName(function () { var c = lsJson("sl.cfg"); post(API, tok({ a: "create", cfg: c ? JSON.stringify(c) : null }), function (e, r) { if (e) { home(e); return; } enter(r); }); }); });
    on("#iJoin", function () { join(q("#iCode").value); });
    enterKey("#iCode", function () { join(q("#iCode").value); });
    if (w.OFFEN) { w.OFFEN.liste(q("#iOffen"), "stadtland", offenJoin); }
    on("#iPapier", function () { Papier.open(); });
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
    code = r.code; key = r.key; ls("sl.game", code); v = null; chatId = 0; chat = []; lastNo = sig = ""; ansNo = 0; wahl = null;
    box.innerHTML = '<p class="muted">Verbinde …</p>'; poll();
  }
  function leave() { post(API, { a: "leave", code: code, key: key }, function () { home(); }); }
  function stop() { clearTimeout(timer); timer = 0; }
  function schreibt() { return !!(v && v.status === "running" && v.phase === "schreiben" && ansNo === v.no); }
  /* Beim Schreiben gehen die Antworten mit jeder Abfrage mit, dann ist nichts verloren, wenn die Zeit abläuft oder die Seite neu lädt */
  function paket(p) {
    p.code = code; p.key = key; p.c = chatId;
    if (schreibt()) { sammeln(); p.no = v.no; p.ans = JSON.stringify(ans); }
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
    if (neu) { wahl = null; piep = 99; if (vor) { ansage(vor); } }
    else if (vor && vor.phase === "schreiben" && vor.stop == null && r.stop != null) { stoppGerufen(); }
    fragen(r);
    if (r.status === "lobby") { if (!same && !(!neu && typing())) { draw(); } else if (!same) { sig = ""; } }
    else if (r.phase === "schreiben" && !neu) { patchForm(); }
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
    if (v.phase === "schreiben") { ton("los"); vib(60); if (redet()) { say("Der Buchstabe ist " + v.b + "."); } }
    else if (v.phase === "pruefen" && vor.phase === "schreiben") { ton("aus"); vib([120, 80, 120]); if (redet()) { say("Die Zeit ist um."); } }
    else if (v.phase === "stand") { ton("punkt"); }
    else if (v.status === "done" && vor.status === "running") {
      for (i = m = 0; i < v.p.length; i++) { m = Math.max(m, v.p[i].sum); }
      if (w.SND) { w.SND.end(v.i >= 0 && m > 0 && v.p[v.i].sum === m); }
      if (redet() && sieger().length) { say(sieger().join(" und ") + (sieger().length > 1 ? " haben" : " hat") + " gewonnen!"); }
    }
  }
  function stoppGerufen() {
    if (v.stop === v.i) { return; }
    ton("dran"); vib([120, 80, 120]);
    if (redet()) { say("Stopp! " + pname(v.stop) + " ist fertig."); }
  }
  /* Uhr auf dem Gerät: läuft zwischen den Abfragen weiter; ist sie beim Schreiben abgelaufen, gehen die Antworten sofort ab */
  function uhr() {
    var t = q("#iLeft"), s = (endAt - new Date()) / 1000;
    if (!v || !endAt) { return; }
    if (t) { t.innerHTML = fmt(s); t.className = "left" + (v.phase === "schreiben" && s <= 10 ? " eng" : ""); }
    if (v.phase !== "schreiben") { return; }
    if (s > 0 && s <= 5.05 && Math.ceil(s) < piep) { piep = Math.ceil(s); ton("tick"); }
    if (s <= 0 && !zu) { fertig(); }
  }
  setInterval(uhr, 200);

  /* ---------- Einstellungen (Lobby und auf Papier) ---------- */
  function ownList(c) {          // gemerkte eigene Kategorien, dazu die der Runde (wenn man sie von jemandem übernommen hat)
    var o = lsJson("sl.own"), i;
    if (!(o instanceof Array)) { o = []; }
    for (i = 0; i < c.own.length; i++) { if (o.indexOf(c.own[i]) < 0) { o.push(c.own[i]); } }
    return o;
  }
  function anzahl(c) { return c.cats.length + c.own.length; }
  function anzahlText(c) {
    var n = anzahl(c);
    return n < 3 ? "Wähle mindestens 3 Kategorien." : n <= c.n ? "Alle " + n + " gewählten Kategorien kommen in jeder Runde." : n + " gewählt, davon werden je Runde " + c.n + " gezogen.";
  }
  function cfgHtml(c, papier) {
    var h = '<div class="card">', i, g, own = ownList(c), GR = { klassisch: "Klassisch", quatsch: "Quatsch" };
    if (!papier) {
      h += '<label for="cMode">Spielart</label><select id="cMode">' + opt("online", c.mode, "Online – jeder an seinem Gerät, mit Chat") + opt("tisch", c.mode, "Am Tisch – jeder mit eigenem Gerät, ohne Chat") + "</select>";
    }
    h += '<div class="row nums">' + (papier ? "" : '<label>Runden<input type="number" id="cR" min="1" max="20" value="' + c.rounds + '"></label>') +
      '<label>Kategorien je Runde<select id="cN">';
    for (i = 3; i <= 8; i++) { h += opt(i, c.n, i); }
    h += '</select></label><label>Zeit je Runde (s)<input type="number" id="cS" min="30" max="600" value="' + c.secs + '"></label>' +
      '<label>Nach „Stopp“ (s)<input type="number" id="cP" min="0" max="60" value="' + c.stop + '"></label>' +
      '<label>Ohne Buchstaben<input type="text" id="cO" maxlength="26" autocomplete="off" value="' + esc(c.ohne) + '" style="text-transform:uppercase"></label></div>' +
      check("cW", c.wieder, "Buchstaben dürfen sich wiederholen");
    if (!papier) {
      h += '<label for="cL">Lieblingsantwort (5 Extrapunkte)</label><select id="cL">' + opt("quatsch", c.lieb, "Bei Quatsch-Kategorien") + opt("alle", c.lieb, "Bei allen Kategorien") + opt("aus", c.lieb, "Aus") + "</select>";
    }
    if (papier || c.mode === "tisch") { h += check("cV", c.voice, "Laut ansagen" + (papier ? "" : " (auf meinem Gerät)")); }
    h += '</div><div class="card"><p id="cInfo"><b>' + anzahlText(c) + "</b></p>";
    for (g in GR) {
      if (GR.hasOwnProperty(g)) {
        h += '<div class="kopf"><h3>' + GR[g] + '</h3><button type="button" class="btn text" data-alle="' + g + '">alle</button><button type="button" class="btn text" data-keine="' + g + '">keine</button></div><div class="cats' + (g === "quatsch" ? " lang" : "") + '">';
        for (i = 0; i < KAT[g].length; i++) { h += '<label><input type="checkbox" data-cat="' + KAT[g][i][0] + '"' + (c.cats.indexOf(KAT[g][i][0]) >= 0 ? " checked" : "") + ">" + esc(KAT[g][i][1]) + "</label>"; }
        h += "</div>";
      }
    }
    h += "<h3>Eigene</h3>";
    for (i = 0; i < own.length; i++) {
      h += '<div class="kopf"><label class="ck grow" style="min-width:0;word-wrap:break-word;overflow-wrap:anywhere"><input type="checkbox" data-own="' + esc(own[i]) + '"' + (c.own.indexOf(own[i]) >= 0 ? " checked" : "") + ">" + esc(own[i]) + '</label><button type="button" class="btn text" data-weg="' + esc(own[i]) + '" aria-label="' + esc(own[i]) + ' löschen">✕</button></div>';
    }
    return h + '<div class="row"><input type="text" class="grow" id="cNeu" maxlength="50" placeholder="Eigene Kategorie" aria-label="Eigene Kategorie" autocomplete="off" style="width:55%;margin:0 3px 6px"><button type="button" class="btn tonal" id="cAdd">Hinzufügen</button></div>' +
      '<p class="muted" style="margin:0">Deine Kategorien merkt sich dieser Browser.</p></div>';
  }
  /* save(neu) nach jeder Änderung; neu = es ändern sich andere Felder, also gleich neu zeichnen */
  function bindCfg(c, save) {
    function merk(neu) { ls("sl.cfg", JSON.stringify(c)); var e = q("#cInfo"); if (e) { e.innerHTML = "<b>" + anzahlText(c) + "</b>"; } save(neu); }
    function sel(id, k, neu) { var e = q(id); if (e) { e.onchange = function () { c[k] = e.value; merk(neu); }; } }
    function num(id, k, lo, hi) { var e = q(id); if (e) { e.onchange = function () { var x = parseInt(e.value, 10); if (!isNaN(x)) { c[k] = Math.max(lo, Math.min(hi, x)); } e.value = c[k]; merk(false); }; } }
    function chk(id, k) { var e = q(id); if (e) { e.onchange = function () { c[k] = !!e.checked; merk(false); }; } }
    function setzen(k, x, an) { var i = c[k].indexOf(x); if (an && i < 0) { c[k].push(x); } if (!an && i >= 0) { c[k].splice(i, 1); } }
    sel("#cMode", "mode", true); sel("#cL", "lieb"); num("#cR", "rounds", 1, 20); num("#cN", "n", 3, 8); num("#cS", "secs", 30, 600); num("#cP", "stop", 0, 60); chk("#cW", "wieder"); chk("#cV", "voice");
    var o = q("#cO");
    if (o) {
      o.onchange = function () {
        var i, s = "", t = o.value.toUpperCase();
        for (i = 65; i < 91; i++) { if (t.indexOf(String.fromCharCode(i)) >= 0) { s += String.fromCharCode(i); } }
        if (s.length > 25) { toastMsg("Ein Buchstabe muss übrig bleiben."); s = c.ohne; }
        c.ohne = o.value = s; merk(false);
      };
    }
    all("[data-cat]").forEach(function (e) { e.onchange = function () { setzen("cats", e.getAttribute("data-cat"), e.checked); merk(false); }; });
    all("[data-own]").forEach(function (e) { e.onchange = function () { setzen("own", e.getAttribute("data-own"), e.checked); merk(false); }; });
    all("[data-alle],[data-keine]").forEach(function (e) {
      e.onclick = function () {
        var an = e.getAttribute("data-alle") != null, g = e.getAttribute(an ? "data-alle" : "data-keine");
        KAT[g].forEach(function (x) { setzen("cats", x[0], an); });
        all("[data-cat]").forEach(function (b) { b.checked = c.cats.indexOf(b.getAttribute("data-cat")) >= 0; });
        merk(false);
      };
    });
    all("[data-weg]").forEach(function (e) {
      e.onclick = function () {
        var t = e.getAttribute("data-weg"), a = ownList(c);
        if (!w.confirm("„" + t + "“ löschen?")) { return; }
        a.splice(a.indexOf(t), 1); setzen("own", t, false); ls("sl.own", JSON.stringify(a)); merk(true);
      };
    });
    function add() {
      var e = q("#cNeu"), t = trim(e.value), a = ownList(c), i;
      if (!t) { e.focus(); return; }
      for (i = 0; i < a.length; i++) { if (a[i].toLowerCase() === t.toLowerCase()) { toastMsg("Diese Kategorie gibt es schon."); return; } }
      if (a.length >= 60) { toastMsg("Höchstens 60 eigene Kategorien."); return; }
      a.push(t); setzen("own", t, true); ls("sl.own", JSON.stringify(a)); e.value = ""; merk(true);
    }
    on("#cAdd", add); enterKey("#cNeu", add);
  }
  function cfgSummary(c) {
    var a = c.cats.map(function (k) { return TITEL[k] || k; }).concat(c.own), n = a.length;
    if (n > 14) { a = a.slice(0, 12); a.push("… und " + (n - 12) + " weitere"); }
    return "<p><b>" + (c.mode === "online" ? "Online mit Chat" : "Am Tisch") + "</b> · " + c.rounds + (c.rounds === 1 ? " Runde" : " Runden") + " · " + c.secs + " s je Runde</p><p>" + esc(a.join(", ")) + "</p>" +
      '<p class="muted">' + anzahlText(c) + (c.ohne ? " Ohne " + c.ohne.split("").join(", ") + "." : "") + "</p>";
  }
  /* neu zeichnen und wieder auf das Feld von eben gehen */
  function refocus(fn) { var a = d.activeElement, id = a && box.contains(a) && a.id; if (id === "cAdd") { id = "cNeu"; } fn(); if (id && (a = d.getElementById(id))) { try { a.focus(); } catch (e) {} } }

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
      '<p class="muted">Mitspieler öffnen Stadt, Land, Fluss, tippen auf „Beitreten“ und geben den Code ein – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="iQr"></span><button type="button" class="btn tonal" id="iCopy" style="margin-top:8px">Link kopieren</button></div><h3>Mitspieler (' + n + ")</h3>";
    for (i = 0; i < n; i++) {
      m = v.members[i];
      h += '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + blTag(m.pid) + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" + (m.host ? '<span class="sl-tg">Gastgeber</span>' : "") +
        (v.host && !m.host ? '<button type="button" class="btn text mini" data-kick="' + m.pid + '">entfernen</button>' : "") + dots(m.pid, m.name) + "</div>";
    }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    h += "<h3>Einstellungen</h3>";
    if (!v.host) { h += '<div class="card">' + cfgSummary(c) + '<p class="muted" style="margin:0">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>"; }
    else { h += cfgHtml(c, false) + '<button type="button" class="btn big" id="iStart"' + (n < 2 ? " disabled" : "") + ">Spiel starten</button>" + (n < 2 ? '<p class="muted">Es braucht mindestens 2 Mitspieler.</p>' : ""); }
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
    var nc = JSON.parse(JSON.stringify(c));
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
    bindCfg(nc, function (neu) { clearTimeout(cfgTimer); cfgTimer = 0; if (neu) { v.cfg = nc; save(); refocus(draw); } else { cfgTimer = setTimeout(save, 500); } });
    on("#iStart", function () { save(function () { send({ a: "start" }); }); });
  }

  /* ---------- Laufendes Spiel ----------
     Feste Bereiche: #gTop (Spiel), #gVote (Abstimmung, unten fest), #gChat, #gSay (Eingabe), #gBot. Chat-Eingabe und Antwortfelder bleiben beim
     Abfragen stehen, damit die Bildschirmtastatur nicht zugeht. */
  function draw() {
    if (!v) { return; }
    if (v.status === "lobby") { drawLobby(); return; }
    if (!q("#gTop")) { box.innerHTML = '<div id="gTop"></div><div id="gVote"></div><div id="gChat"></div><div id="gSay"></div><div id="gBot"></div>'; box.onclick = klick; }
    var t = q("#gTop"), f = { los: losHtml, schreiben: formHtml, pruefen: pruefHtml, stand: standHtml, ende: endeHtml }[v.phase], neu = t.getAttribute("data-no") !== String(v.no), fo;
    if (v.phase === "schreiben" && ansNo !== v.no) { ansNo = v.no; ans = v.mein.slice(); zu = v.fin.indexOf(v.i) >= 0; }
    fo = !neu && d.activeElement && t.contains(d.activeElement) ? d.activeElement.getAttribute("data-f") : null;
    t.setAttribute("data-no", v.no);
    t.innerHTML = f();
    if (fo && (fo = t.querySelector('[data-f="' + fo + '"]'))) { try { fo.focus(); } catch (e) {} }
    if (v.phase === "schreiben") { bindForm(); }
    drawVote(); drawChat();
    q("#gBot").innerHTML = v.status === "running" ? '<button type="button" class="btn text" data-los="leave">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" data-los="ende">Spiel für alle beenden</button>' : "") : "";
    if (neu) { w.scrollTo(0, 0); }
    uhr();
  }
  function kopf(titel, sub, mitte) {
    return '<div class="phase' + (mitte ? " mitte" : v.phase === "schreiben" ? " fest" : "") + '">' + (v.b && !mitte ? '<span class="bu" aria-label="Buchstabe ' + v.b + '">' + v.b + "</span>" : "") +
      '<div class="tx"><b id="iTitel">' + titel + '</b><span id="iSub">' + sub + "</span></div>" + (v.left != null ? '<div class="left" id="iLeft">' + fmt(v.left) + "</div>" : "") + "</div>";
  }
  function rundeText() { return "Runde " + v.r + " von " + v.cfg.rounds; }
  function losHtml() {
    return kopf(rundeText(), "Gleich kommt der Buchstabe", true) + '<ul class="liste card">' + v.kat.map(function (k) { return "<li>" + esc(k.t) + "</li>"; }).join("") + "</ul>";
  }

  /* Schreiben */
  function stoppText() { return v.stop == null ? rundeText() : (v.stop === v.i ? "Du bist fertig" : esc(pname(v.stop)) + " ist fertig"); }
  function wartet() {
    var n = v.p.filter(function (p, i) { return p.on && v.fin.indexOf(i) < 0; }).length;
    return n ? "Warte auf " + n + (n === 1 ? " Person" : " Leute") + " …" : "Gleich geht es weiter …";
  }
  function formHtml() {
    return kopf("Buchstabe " + v.b, stoppText()) + '<div class="card" id="iForm">' + v.kat.map(function (k, i) {
      return '<div class="feld"><label for="a' + i + '">' + esc(k.t) + '</label><input type="text" id="a' + i + '" data-a="' + i + '" maxlength="' + LANG + '" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="' + (i < v.kat.length - 1 ? "next" : "done") + '" value="' + esc(ans[i]) + '"><small></small></div>';
    }).join("") + '</div><button type="button" class="btn big" id="iStopp"></button><p class="muted" id="iHin"></p>';
  }
  function felder() { return all("[data-a]"); }
  function sammeln() { felder().forEach(function (e) { ans[+e.getAttribute("data-a")] = e.value; }); }
  function voll() { var i; for (i = 0; i < v.kat.length; i++) { if (!/[^\s!-\/:-@\[-`{-~–—„“”‚‘’»«…]/.test(ans[i] || "") || !passt(ans[i], v.b)) { return false; } } return true; }
  function patchForm() {
    if (!schreibt() || !q("#iStopp")) { return; }
    var s = q("#iSub"), b = q("#iStopp"), h = q("#iHin");
    if (v.fin.indexOf(v.i) >= 0) { zu = true; }
    s.innerHTML = stoppText();
    felder().forEach(function (e, i) {
      var x = trim(e.value) !== "" && !passt(e.value, v.b), f = e.parentNode;
      e.disabled = zu; f.className = "feld" + (x ? " falsch" : ""); f.lastChild.innerHTML = x ? "Beginnt nicht mit " + v.b : "";
      ans[i] = e.value;
    });
    b.style.display = zu ? "none" : ""; b.disabled = v.stop == null && !voll(); b.innerHTML = v.stop == null ? "Stopp!" : "Fertig";
    h.innerHTML = zu ? wartet() : v.stop == null && !voll() ? "„Stopp“ geht, sobald überall etwas Passendes steht." : "";
  }
  function bindForm() {
    var f = felder();
    f.forEach(function (e, i) {
      e.oninput = patchForm;
      e.onkeydown = function (ev) {
        if ((ev || w.event).keyCode !== 13) { return; }
        if (f[i + 1]) { f[i + 1].focus(); } else { e.blur(); }
      };
    });
    on("#iStopp", function () { if (v.stop == null) { send({ a: "stopp" }); } else { fertig(); } });
    patchForm();
    if (!zu && f[0] && !("ontouchstart" in w)) { f[0].focus(); }
  }
  function fertig() { sammeln(); zu = true; send({ a: "fertig" }); patchForm(); }

  /* Antworten prüfen und Zwischenstand */
  function knopf(f, attr, text, an) { return '<button type="button" class="btn mini ' + (an ? "" : "tonal") + '" data-f="' + f + '" ' + attr + (an == null ? "" : ' aria-pressed="' + !!an + '"') + ">" + text + "</button>"; }
  function einVon(k, i) { return v.ein.filter(function (e) { return e.k === k && (e.i === i || e.j === i || gleichText(k, e.i, i) || (e.j != null && gleichText(k, e.j, i))); }); }
  function gleichText(k, a, b) { return trim(v.z[k][a].t).toLowerCase() === trim(v.z[k][b].t).toLowerCase(); }
  function zitat(k, i) { return "„" + esc(v.z[k][i].t) + "“"; }
  function einText(e) {
    if (e.art === "zweifel") { return e.res == null ? "Abstimmung läuft (" + e.n + " von " + e.von_n + ")" : e.res ? "Angezweifelt, zählt aber" : "Abgelehnt"; }
    return zitat(e.k, e.i) + " und " + zitat(e.k, e.j) + (e.res == null ? ": Abstimmung läuft (" + e.n + " von " + e.von_n + ")" : e.res ? " bleiben verschieden" : " gelten als gleich");
  }
  function katHtml(k, pruefen) {
    var z = v.z[k], idx = z.map(function (x, i) { return i; }), h = '<div class="card"><h3 style="margin-top:0">' + esc(v.kat[k].t) + "</h3>", sucht = pruefen && wahl && wahl.k === k;
    // gleiche Antworten untereinander, ohne Wertung zuletzt
    idx.sort(function (a, b) { return (z[a].g == null ? 99 : z[a].g) - (z[b].g == null ? 99 : z[b].g) || a - b; });
    if (sucht) { h += "<p><b>Welche Antwort ist dasselbe wie " + zitat(k, wahl.i) + "?</b> " + knopf("ab", 'data-ab="1"', "Abbrechen") + "</p>"; }
    idx.forEach(function (i) {
      var x = z[i], p = v.p[i], ich = i === v.i, kn = "", st = [], zw;
      if (p.weg && x.warum === "leer") { return; }
      einVon(k, i).forEach(function (e) { if (e.art === "zweifel") { zw = true; } st.push(einText(e)); });
      if (x.warum === "buchstabe") { st.push("Falscher Buchstabe"); }
      if (x.extra) { st.push("Lieblingsantwort, " + x.lieb + (x.lieb === 1 ? " Stimme" : " Stimmen")); }
      if (pruefen && x.g != null) {
        if (sucht) { if (i !== wahl.i && x.g !== z[wahl.i].g) { kn += knopf("d" + k + "." + i, 'data-das="' + k + "." + i + '"', "Diese hier"); } }
        else {
          if (v.kat[k].lieb && !ich) { kn += knopf("l" + k + "." + i, 'data-lieb="' + k + "." + i + '"', "♥ Liebling", v.lieb[k] === i); }
          if (!ich && !zw && !(z[v.i] && gleichText(k, v.i, i))) { kn += knopf("z" + k + "." + i, 'data-zw="' + k + "." + i + '"', "Anzweifeln"); }
          if (z.some(function (y) { return y.g != null && y.g !== x.g; })) { kn += knopf("g" + k + "." + i, 'data-gl="' + k + "." + i + '"', "Dasselbe wie …"); }
        }
      }
      h += '<div class="an' + (x.g == null ? " null" : "") + (x.warum === "leer" ? " leer" : "") + '"><div class="o"><div class="nm">' + esc(p.name) + (ich ? " (du)" : "") + "<b>" + (x.warum === "leer" ? "–" : esc(x.t)) + "</b></div>" +
        '<span class="sl-tg' + (x.pts ? " p" : "") + '">' + x.pts + (x.extra ? " + " + x.extra : "") + "</span></div>" + (st.length ? '<p class="st muted">' + st.join("<br>") + "</p>" : "") + (kn ? '<div class="kn">' + kn + "</div>" : "") + "</div>";
    });
    return h + "</div>";
  }
  function bereitHtml(text, offen) {
    var da = v.bereit.indexOf(v.i) >= 0, n = v.p.filter(function (p) { return p.on; }).length;
    return (da ? '<p class="muted" style="text-align:center">' + (offen ? "Erst sind noch Abstimmungen offen." : "Warte auf die anderen (" + v.bereit.length + " von " + n + " bereit) …") + "</p>" : '<button type="button" class="btn big" data-f="ber" data-ber="1">' + text + "</button>") +
      (v.host ? '<button type="button" class="btn text" data-f="wei" data-wei="1">Für alle weiter</button>' : "");
  }
  function offene() { return v.ein.filter(function (e) { return e.res == null; }); }
  function pruefHtml() {
    return kopf("Antworten prüfen", rundeText() + " · Stimmt etwas nicht? Anzweifeln!") + v.kat.map(function (x, k) { return katHtml(k, true); }).join("") + bereitHtml("Passt, weiter", offene().length);
  }
  function rang(plus) {
    var a = v.p.map(function (p, i) { return { p: p, i: i }; }).sort(function (x, y) { return y.p.sum - x.p.sum || x.i - y.i; }), platz = 0, h = "";
    a.forEach(function (x, n) {
      if (!n || x.p.sum !== a[n - 1].p.sum) { platz = n + 1; }
      h += '<div class="pl"><span class="nm">' + platz + ". " + esc(x.p.name) + (x.i === v.i ? " (du)" : "") + (x.p.weg ? ' <span class="muted">(gegangen)</span>' : "") + blTag(x.p.pid) + "</span>" +
        (plus ? '<span class="sl-tg">+' + x.p.plus + "</span>" : "") + '<span class="sl-tg">' + pkt(x.p.sum) + "</span>" + dots(x.p.pid, x.p.name) + "</div>";
    });
    return h;
  }
  function standHtml() {
    var letzte = v.r >= v.cfg.rounds;
    return kopf("Zwischenstand", rundeText()) + rang(true) + bereitHtml(letzte ? "Zum Ergebnis" : "Nächste Runde") + "<h3>So wurde gewertet</h3>" + v.kat.map(function (x, k) { return katHtml(k, false); }).join("");
  }
  function sieger() { var m = 0, o = []; v.p.forEach(function (p) { m = Math.max(m, p.sum); }); v.p.forEach(function (p) { if (m && p.sum === m) { o.push(p.name); } }); return o; }
  function endeHtml() {
    var s = sieger(), h = kopf(s.length ? esc(s.join(" und ")) + (s.length > 1 ? " haben gewonnen!" : " hat gewonnen!") : "Das Spiel ist vorbei", esc(v.grund), true) + rang(false);
    if (v.best.length) {
      h += "<h3>Lieblingsantworten</h3><div class=\"card\">" + v.best.map(function (b) { return '<div class="an"><div class="nm">' + esc(b.k) + " mit " + b.b + "<b>" + esc(b.t) + "</b>" + esc(b.name) + "</div></div>"; }).join("") + "</div>";
    }
    return h + (v.host ? '<button type="button" class="btn big" data-los="again">Neues Spiel mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") kann ein neues Spiel starten.</p>") +
      '<button type="button" class="btn tonal big" data-los="home">Runde verlassen</button>';
  }
  /* Offene Abstimmung, bei der ich noch fehle: unten am Bildschirm, damit oben nichts verrutscht */
  function drawVote() {
    var el = q("#gVote"), e = v.phase === "pruefen" ? offene().filter(function (x) { return x.darf && x.mein == null; })[0] : null, s = e ? String(e.id) : "", z;
    if (el.getAttribute("data-id") === s) { return; }
    el.setAttribute("data-id", s);
    if (!e) { el.innerHTML = ""; return; }
    z = e.art === "zweifel";
    el.innerHTML = '<div class="platz"></div><div class="stimm" role="dialog" aria-label="Abstimmung"><div><p>' + esc(v.kat[e.k].t) + " mit " + v.b + ": <b>" + (z ? "Zählt " + zitat(e.k, e.i) : "Ist " + zitat(e.k, e.i) + " dasselbe wie " + zitat(e.k, e.j)) + "?</b></p>" +
      '<div class="row"><button type="button" class="btn" data-st="' + e.id + '" data-ja="' + (z ? 1 : 0) + '">Ja</button><button type="button" class="btn tonal" data-st="' + e.id + '" data-ja="' + (z ? 0 : 1) + '">Nein</button></div></div></div>';
    ton("dran");
  }
  function klick(ev) {
    var t = closestAttr(ev, "data-bl"), a, m;
    function ki(attr) { return t.getAttribute(attr).split(".").map(Number); }
    if (t) { blToggle(t.getAttribute("data-bl")); return; }
    if ((t = closestAttr(ev, "data-auf"))) { m = chat[+t.getAttribute("data-auf")]; m.auf = !m.auf; drawChat(true); return; }
    if ((t = closestAttr(ev, "data-lieb"))) { a = ki("data-lieb"); send({ a: "lieb", k: a[0], i: v.lieb[a[0]] === a[1] ? -1 : a[1] }); return; }
    if ((t = closestAttr(ev, "data-zw"))) { a = ki("data-zw"); send({ a: "zweifel", k: a[0], i: a[1] }); return; }
    if ((t = closestAttr(ev, "data-gl"))) { a = ki("data-gl"); wahl = { k: a[0], i: a[1] }; draw(); return; }
    if ((t = closestAttr(ev, "data-das"))) { a = ki("data-das"); m = wahl; wahl = null; if (m) { send({ a: "gleich", k: a[0], i: m.i, j: a[1] }); } return; }
    if (closestAttr(ev, "data-ab")) { wahl = null; draw(); return; }
    if ((t = closestAttr(ev, "data-st"))) { send({ a: "stimme", id: t.getAttribute("data-st"), ja: t.getAttribute("data-ja") }); return; }
    if (closestAttr(ev, "data-ber")) { send({ a: "bereit", no: v.no }); return; }
    if (closestAttr(ev, "data-wei")) { if (v.phase !== "pruefen" || !offene().length || w.confirm("Es läuft noch eine Abstimmung. Trotzdem weiter?")) { send({ a: "weiter", no: v.no }); } return; }
    if ((t = closestAttr(ev, "data-los"))) {
      a = t.getAttribute("data-los");
      if (a === "again") { send({ a: "again" }); }
      else if (a === "home") { leave(); }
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
    send({ a: "chat", txt: t }, function (er) { var f = q("#iMsg"); if (er && f && !f.value) { f.value = t; } });
  }

  /* ---------- Auf Papier (ein Gerät, ohne Server) ----------
     Zeigt Buchstabe, Kategorien und Uhr. Phasen: setup -> lauf -> stopp -> aus -> lauf … Stand in localStorage („sl.papier“). */
  var Papier = (function () {
    var S = null, tick = 0;
    papierBusy = function () { return !!(S && S.phase !== "setup" && q("#pRoot")); };
    function save() { ls("sl.papier", JSON.stringify(S)); }
    function open() {
      stop(); code = key = ""; v = null; ls("sl.game", null);
      S = lsJson("sl.papier");
      if (!S || !S.c || !S.c.cats) {
        S = { phase: "setup", weg: [], zuletzt: [], r: 0, c: lsJson("sl.cfg") || { mode: "online", rounds: 5, n: 5, secs: 90, stop: 10, ohne: "QXY", wieder: false, lieb: "quatsch", voice: true, cats: ["stadt", "land", "fluss", "vorname", "tier"], own: [] } };
      }
      zeig();
    }
    function runde() {
      var c = S.c, a = c.cats.filter(function (k) { return TITEL[k]; }).map(function (k) { return TITEL[k]; }).concat(c.own), f = [], i, x, neu, r;
      if (a.length < 3) { err("Wähle mindestens 3 Kategorien."); return; }
      if (a.length > c.n) {
        neu = a.filter(function (t) { return S.zuletzt.indexOf(t) < 0; });
        r = shuffle(neu).concat(shuffle(a.filter(function (t) { return S.zuletzt.indexOf(t) >= 0; }))).slice(0, c.n);
        a = a.filter(function (t) { return r.indexOf(t) >= 0; });
      }
      for (i = 65; i < 91; i++) { x = String.fromCharCode(i); if (c.ohne.indexOf(x) < 0) { f.push(x); } }
      r = c.wieder ? f : f.filter(function (y) { return S.weg.indexOf(y) < 0; });
      if (!r.length) { r = f; S.weg = []; }
      S.b = r[rnd(r.length)]; S.weg.push(S.b); S.kat = S.zuletzt = a; S.r++;
      S.phase = "lauf"; S.end = +new Date() + c.secs * 1000;
      ton("los"); if (c.voice) { say("Der Buchstabe ist " + S.b + "."); }
      zeig();
    }
    function schluss() { S.phase = "aus"; ton("aus"); vib([200, 100, 200]); if (S.c.voice) { say("Die Zeit ist um."); } zeig(); }
    function stopp() {
      if (!S.c.stop) { schluss(); return; }
      S.phase = "stopp"; S.end = Math.min(S.end, +new Date() + S.c.stop * 1000); ton("dran");
      if (S.c.voice) { say("Stopp!"); }
      zeig();
    }
    function lauf() {
      var e = q("#pT"), s = (S.end - new Date()) / 1000;
      if (!e) { clearInterval(tick); return; }
      e.innerHTML = fmt(s); e.className = "left" + (s <= 10 ? " eng" : "");
      if (s > 0 && s <= 5.05 && Math.ceil(s) < piep) { piep = Math.ceil(s); ton("tick"); }
      if (s <= 0) { clearInterval(tick); schluss(); }
    }
    function zeig() {
      clearInterval(tick); save(); piep = 99; box.onclick = null;
      var h = '<div id="pRoot">', an = S.phase === "lauf" || S.phase === "stopp";
      if (S.phase === "setup") {
        h += '<h2>Auf Papier</h2><p class="muted">Das Gerät zeigt Buchstabe, Kategorien und Uhr, geschrieben wird auf Papier. Geht auch ohne Internet.</p>' + cfgHtml(S.c, true) +
          '<p class="err" id="iErr"></p><button type="button" class="btn big" id="pGo">Buchstabe ziehen</button><button type="button" class="btn text" id="pBack">Zurück</button>';
      } else {
        h += '<div class="phase mitte"><span>Runde ' + S.r + '</span><div class="bu xl">' + S.b + "</div>" + (an ? (S.phase === "stopp" ? "<b>Stopp! Schnell noch fertig schreiben</b>" : "") + '<div class="left" id="pT"></div>' : "<b>Die Zeit ist um, Stifte weg!</b>") + "</div>" +
          '<ul class="liste card">' + S.kat.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
        if (S.phase === "lauf") { h += '<button type="button" class="btn big" id="pStopp">Stopp!</button>'; }
        if (S.phase === "aus") { h += '<div class="card"><p style="margin:0"><b>Punkte:</b> 20, wenn nur du etwas hast, 10 für eine eigene Antwort, 5 für eine doppelte. Bei Quatsch-Kategorien gibt es 5 extra für die Lieblingsantwort.</p></div><button type="button" class="btn big" id="pGo">Nächster Buchstabe</button>'; }
        h += '<button type="button" class="btn text" id="pSet">' + (an ? "Abbrechen" : "Einstellungen") + "</button>";
      }
      box.innerHTML = h + "</div>";
      on("#pGo", runde); on("#pStopp", stopp); on("#pBack", function () { home(); });
      on("#pSet", function () { S.phase = "setup"; S.r = 0; S.weg = []; zeig(); });
      if (S.phase === "setup") { bindCfg(S.c, function (neu) { save(); if (neu) { refocus(zeig); } }); }
      else { w.scrollTo(0, 0); }
      if (an) { lauf(); if (S.phase !== "aus") { tick = setInterval(lauf, 200); } }
    }
    return { open: open, st: function () { return S; } };
  })();

  /* ---------- Los ---------- */
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), alt = ls("sl.game");
    if (m && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    if (!server) { home(); return; }
    if (m) { home(); if (alt === m[1].toUpperCase()) { joinGo(alt, false); } else { join(m[1]); } return; }
    function normal(msg) {
      if (!alt) { home(msg); return; }
      box.innerHTML = '<p class="muted">Verbinde …</p>';
      post(API, tok({ a: "enter", code: alt }), function (e, r) { if (e) { home(e); return; } enter(r); });
    }
    if (!w.OFFEN || !w.OFFEN.start("stadtland", offenJoin, normal)) { normal(); }
  })();
  if (typeof onLeave === "function") { onLeave(stop); }
  d.addEventListener("visibilitychange", function () { if (!d.hidden && code) { poll(); } });
  w.__sl = { view: function () { return v; }, papier: function () { return Papier.st(); }, passt: passt };
})(window, document);
