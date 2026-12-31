/* edding – Imposter. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/imposter/imposter.js). Braucht design.js, common.js ($, rnd), woerter.js und
   blockieren.js. Aufbau wie apps/werwolf/werwolf.js.

   Alle bekommen dasselbe geheime Wort, nur die Imposter nicht. Reihum ein Hinweiswort, dann Beratung und Abstimmung.
   Drei Spielarten:
     online  – jeder an seinem Handy, Hinweise eintippen, mit Chat (Server /api/imposter.php)
     tisch   – jeder mit Handy am selben Tisch, Hinweise mündlich, optional Sprachansage beim Gastgeber
     Gerät   – ein Gerät zum Herumreichen (Local), ohne Server, auch ohne Internet
   Spielleitung: die App oder ein Mensch (spielt nicht mit, legt das Wort fest, sieht alles).
   Bei „ähnliches Wort“ weiß der Imposter nicht, dass er es ist (v.me.imp = null): dann darf auch hier nichts anders aussehen. */
(function (w, d) {
  "use strict";
  var API = "/api/imposter.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", WORDS = w.IMPOSTER_WOERTER;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var localBusy = function () { return false; };
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!gid || localBusy(); } };
  var box = $("#im"), v = null, gid = 0, timer = 0, busy = false, chatId = 0, chat = [], chatCh = "alle", lastStep = "", lastName = "", sig = "", reveal = false, seen = false, cfgTimer = 0;
  var SEES = { kategorie: "die Kategorie", nichts: "gar nichts", aehnlich: "ein ähnliches Wort" };
  var STEPS = { wort: "Die Spielleitung sucht das Wort aus", karte: "Karten ansehen", hinweis: "Hinweise", rede: "Beratung", wahl: "Abstimmung", stich: "Stichwahl", raten: "Letzte Chance" };

  /* ---------- Hilfen ---------- */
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
    x.send(body.join("&"));
  }
  function q(sel) { return box.querySelector(sel); }
  function on(sel, fn) { var e = q(sel); if (e) { e.onclick = fn; } }
  function enterKey(sel, fn) { var e = q(sel); if (e) { e.onkeydown = function (ev) { if ((ev || w.event).keyCode === 13) { fn(); } }; } }
  function closestAttr(e, attr) { var t = e.target || e.srcElement; while (t && t !== box && !(t.getAttribute && t.getAttribute(attr) != null)) { t = t.parentNode; } return t && t !== box ? t : null; }
  function fmt(s) { s = Math.max(0, s | 0); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }
  function say(text) {
    try {
      if (!w.speechSynthesis || !w.SpeechSynthesisUtterance) { return; }
      var u = new w.SpeechSynthesisUtterance(text); u.lang = "de-DE"; u.rate = 0.95;
      w.speechSynthesis.cancel(); w.speechSynthesis.speak(u);
    } catch (e) {}
  }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }
  function opt(val, cur, text) { return '<option value="' + val + '"' + (String(val) === String(cur) ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function check(id, isOn, text) { return '<label class="ck"><input type="checkbox" id="' + id + '"' + (isOn ? " checked" : "") + ">" + text + "</label>"; }
  function shuffle(a) { var i, j, t; for (i = a.length - 1; i > 0; i--) { j = rnd(i + 1); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function names(a) { return a.length > 1 ? a.slice(0, -1).join(", ") + " und " + a[a.length - 1] : a[0] || ""; }
  /* 1 Imposter, ab 7 Leuten 2, ab 12 Leuten 3 (wie im_suggest auf dem Server) */
  function suggest(n) { return n >= 12 ? 3 : n >= 7 ? 2 : 1; }
  /* Vergleich geratener Wörter, gleich wie im_norm und im_hit auf dem Server */
  function norm(s) {
    return String(s).toLowerCase().replace(/^\s+|\s+$/g, "").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[éèê]/g, "e").replace(/[áà]/g, "a")
      .replace(/^(der|die|das|ein|eine) +/, "").replace(/[\s!-\/:-@\[-`{-~–—„“”‚‘’»«…]/g, "");
  }
  function lev(a, b) {
    var p = [], c, i, j;
    for (j = 0; j <= b.length; j++) { p[j] = j; }
    for (i = 1; i <= a.length; i++) { c = [i]; for (j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)); } p = c; }
    return p[b.length];
  }
  function hit(guess, word) {
    var g = norm(guess), x = norm(word), l = x.length, i, k;
    if (!g) { return false; }
    if (g === x) { return true; }
    for (i = 0; i < WORDS.length; i++) { for (k = 0; k < WORDS[i][2].length; k++) { if (g === norm(WORDS[i][2][k][0]) || g === norm(WORDS[i][2][k][1])) { return false; } } }
    if (l >= 4 && g.indexOf(x) === 0 && g.length - l <= 2) { return true; }
    return lev(g, x) <= (l >= 9 ? 2 : l >= 5 ? 1 : 0);
  }

  var CSS = ".im h2{font-size:19px;margin:16px 0 8px}.im h3{font-size:16px;margin:12px 0 6px}.im p{margin:0 0 8px}" +
    ".im .row{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;margin:0 -3px}" +
    ".im .row>*{margin:0 3px 6px}.im .btn{min-height:42px}.im .grow{-ms-flex:1 1 auto;flex:1 1 auto}" +
    ".im .btn.big{border-radius:14px}.im .big{display:block;width:100%;min-height:52px;margin:0 0 8px;font-size:17px}" +
    ".im .card{padding:14px;margin:0 0 10px}.im .muted{opacity:.75;font-size:14px}" +
    ".im .pl{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:9px 10px;margin:0 0 6px;border-radius:12px;border:2px solid transparent}" +
    ".im .pl[data-pick]{cursor:pointer}.im .pl .nm{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis}" +
    ".im .pl .nm small{display:block;font-weight:400;font-size:15px;word-wrap:break-word;overflow-wrap:anywhere}" +
    ".im .pl .im-tg{font-size:12px;margin-left:6px;padding:2px 7px;border-radius:999px;white-space:nowrap}" +
    ".im .pl.out .nm{opacity:.6}.im .pl.out .nm b{text-decoration:line-through}.im .pl .nm b{font-weight:600}" +
    ".im .dot{display:inline-block;-ms-flex:none;flex:none;width:8px;height:8px;border-radius:50%;margin-right:8px}" +
    ".im .phase{text-align:center;padding:16px 10px;border-radius:16px;margin:0 0 10px}.im .phase b{display:block;font-size:22px}.im .phase span{font-size:15px}" +
    ".im .left{font-size:26px;font-weight:700;margin-top:4px}" +
    ".im .rcard{display:block;width:100%;box-sizing:border-box;border:0;color:inherit;font:inherit;text-align:center;padding:18px;border-radius:16px;margin:0 0 10px;cursor:pointer}" +
    ".im .rcard b{display:block;font-size:24px;margin:4px 0;word-wrap:break-word;overflow-wrap:anywhere}.im .rcard span{display:block}" +
    ".im input[type=text],.im input[type=number],.im select,.im textarea{width:100%;box-sizing:border-box;margin:0 0 8px;padding:9px 10px;font:inherit;font-size:16px}" +
    ".im .cats{margin:0 0 8px}.im .cats label{display:inline-block;width:49%;min-width:150px;box-sizing:border-box;padding:6px 6px 6px 24px;text-indent:-24px;vertical-align:top;cursor:pointer}@media(max-width:359px){.im .cats label{width:100%}}" +
    ".im .log{max-height:260px;overflow:auto;font-size:14px}.im .log div{padding:4px 0;border-bottom:1px solid rgba(128,128,128,.15)}" +
    ".im .chat{max-height:300px;overflow:auto;font-size:15px;margin:0 0 8px}.im .chat div{padding:3px 0;word-wrap:break-word;overflow-wrap:anywhere}.im .chat b{margin-right:6px}" +
    ".im .chat .bl-dots{height:24px;width:32px;line-height:20px;margin-right:4px}.im .pl .bl-dots{-ms-flex:none;flex:none;margin:-6px -4px -6px 4px}" +
    ".im .tabs{margin:0 -3px 8px}.im .tabs .btn{min-height:36px;padding:6px 12px;margin:0 3px}" +
    ".im .qr{display:block;width:160px;height:160px;background:#fff;padding:6px;border-radius:8px;image-rendering:pixelated;-ms-interpolation-mode:nearest-neighbor}" +
    ".im .code{font-size:32px;font-weight:800;letter-spacing:.14em}.im .err{min-height:18px;font-size:14px}.im .err:empty{display:none}" +
    ".im label.ck{display:block;padding:6px 0 6px 24px;text-indent:-24px;cursor:pointer}.im .ck input,.im .cats input{width:16px;height:16px;margin:0 8px 0 0;padding:0;vertical-align:-2px}.im .nums>label{-ms-flex:1 1 90px;flex:1 1 90px;font-size:14px}" +
    ".im .vt{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;margin:0 0 6px}.im .vt b{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;padding-right:8px}" +
    ".im .vt select{-ms-flex:0 0 55%;flex:0 0 55%;width:55%;margin:0}" +
    ".im .cover{position:fixed;left:0;top:0;right:0;bottom:0;z-index:70;overflow:auto;padding:18vh 20px 20px;text-align:center;font-size:17px}.im .cover span{display:block}.im .cover b.wd{display:block;margin:6px 0}.im .cover .wd{font-size:34px;font-weight:800;line-height:1.2;word-wrap:break-word;overflow-wrap:anywhere}" +
    "html.d-metro .im .pl,html.d-metro .im .phase,html.d-metro .im .rcard,html.d-metro .im .pl .im-tg,html.d-metro .im .btn,html.d-metro .im input,html.d-metro .im select,html.d-metro .im textarea{border-radius:0}";
  function colors(c) {
    return ".im .pl,.im .rcard{background:" + c.sf2 + "}.im .pl.sel,.im .pl.turn{border-color:" + c.act + "}.im .pl .im-tg{background:" + c.acs + "}" +
      ".im .pl .im-tg.w{background:" + c.err + ";color:#fff}.im .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.im .dot.off{background:" + c.mu + "}" +
      ".im .phase{background:" + c.acs + "}.im .err{color:" + c.err + "}.im .code,.im .mine{color:" + c.link + "}.im .cover{background:" + c.bg + ";color:" + c.tx + "}" +
      ".im input[type=text],.im input[type=number],.im select,.im textarea{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
  }
  (function () {
    var s = d.createElement("style");
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
    box.className = (box.className ? box.className + " " : "") + "im";
  })();

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); gid = 0; v = null; ls("im.game", null); box.onclick = null;
    var h = '<h2>Imposter</h2><p class="muted">Alle kennen das geheime Wort, nur der Imposter nicht. Reihum gibt jeder ein Hinweiswort: deutlich genug, damit dir die anderen glauben, aber nicht so deutlich, dass der Imposter das Wort errät. Danach stimmt ihr ab, wer es ist.</p>';
    if (server) {
      h += '<button type="button" class="btn big" id="iNew">Runde erstellen</button>' +
        '<div class="row"><input type="text" class="grow" id="iCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="iJoin">Beitreten</button></div><div id="iOffen"></div>';
    } else {
      h += '<p class="muted">Online und am Tisch mit eigenem Handy geht nur auf dem edding-Server (edding.sytes.net).</p>';
    }
    h += '<button type="button" class="btn tonal big" id="iLocal">Auf einem Gerät spielen</button><p class="err" id="iErr">' + esc(msg || "") + "</p>";
    box.innerHTML = h;
    on("#iNew", function () { needName(function () { post(API, { a: "create" }, function (e, r) { if (e) { home(e); return; } enter(r.game); }); }); });
    on("#iJoin", function () { join(q("#iCode").value); });
    if (w.OFFEN) { w.OFFEN.liste(q("#iOffen"), "imposter", offenJoin); }
    enterKey("#iCode", function () { join(q("#iCode").value); });
    on("#iLocal", function () { Local.open(); });
  }
  function err(m) { var e = q("#iErr") || q(".err"); if (e) { e.innerHTML = esc(m); } else if (m) { toastMsg(m); } }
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
        '<input type="text" id="iName" maxlength="15" placeholder="Nickname" aria-label="Nickname" autocomplete="nickname"><button type="button" class="btn big" id="iNameGo">Festlegen</button>' +
        '<p class="muted">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen:</p>' +
        '<div class="row"><input type="text" id="iLink" maxlength="9" placeholder="Code" aria-label="Übertragungscode" style="max-width:160px;margin:0 3px 6px"><button type="button" class="btn tonal" id="iLinkGo">Übernehmen</button></div>' +
        '<button type="button" class="btn text" id="iBack">Zurück</button><p class="err" id="iErr"></p>';
      function got(e2, r2) { if (e2) { err(e2); return; } ls("lb.token", r2.token); ls("lb.name", r2.name); next(); }
      on("#iBack", function () { home(); });
      on("#iNameGo", function () { post(LB, { a: "register", name: trim(q("#iName").value) }, got); });
      on("#iLinkGo", function () { post(LB, { a: "claim", code: String(q("#iLink").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") }, got); });
    });
  }

  /* ---------- Blockierte Personen (wie beim Werwolf) ---------- */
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
        if (!y && !r.host) { leave(); return; }
        send({ a: y ? "allow" : "deny", who: x.id }, function () { frageId = 0; });
      }
    });
  }

  /* ---------- Verbindung ---------- */
  function enter(id) { gid = id; ls("im.game", String(id)); chatId = 0; chat = []; chatCh = "alle"; lastStep = lastName = sig = ""; reveal = seen = false; box.innerHTML = '<p class="muted">Verbinde …</p>'; poll(); }
  function leave() { post(API, { a: "leave", game: gid }, function () { home(); }); }
  function stop() { clearTimeout(timer); timer = 0; }
  function poll() {
    stop();
    if (!gid) { return; }
    if (busy) { timer = setTimeout(poll, 400); return; }
    busy = true;
    var my = gid;
    post(API, { a: "state", game: gid, chat: chatId }, function (e, r, status) {
      busy = false;
      if (gid !== my) { return; }
      if (e) {
        if (status === 404 || status === 403 || status === 401) { home(e); return; }
        timer = setTimeout(poll, 3000); return;
      }
      update(r);
      timer = setTimeout(poll, d.hidden ? 5000 : 1500);
    });
  }
  function send(params, cb) {
    var my = params.game = gid; params.chat = chatId;
    post(API, params, function (e, r) {
      if (gid !== my) { return; }
      if (e) { toastMsg(e); if (cb) { cb(e); } return; }
      update(r); if (cb) { cb(null, r); }
    });
  }
  function act(step, data) { send({ a: "act", step: step, data: JSON.stringify(data || {}) }); }
  function mod(op, data) { send({ a: "mod", op: op, data: JSON.stringify(data || {}) }); }
  function update(r) {
    if (v && r.ver < v.ver) { return; }                       // ältere Antwort, die später kam
    var k, key = r.status + (r.no || 0), nm = r.status + (r.step || ""), news = false, s;
    if (r.chat) { for (k = 0; k < r.chat.length; k++) { if (r.chat[k].id > chatId) { chat.push(r.chat[k]); chatId = r.chat[k].id; news = true; } } }
    if (key !== lastStep) {
      if (r.status === "lobby" || r.step === "wort" || (r.step === "karte" && nm !== lastName)) { reveal = seen = false; }
      if (r.status !== "done" && lastName.indexOf("done") === 0) { chat = []; }      // neue Runde, auch wenn die Lobby zwischen zwei Abfragen lag
      if (lastStep && r.status !== "lobby") {
        if (r.cfg.mode === "tisch" && r.cfg.voice && r.host) { narrate(r); }
        if (w.navigator.vibrate) { try { if (r.act) { w.navigator.vibrate([120, 80, 120]); } else if (nm !== lastName) { w.navigator.vibrate(60); } } catch (x) {} }
      }
    }
    s = key + "|" + r.ver + "|" + r.skip + "|" + r.blk + "|" + (r.players || r.members).map(function (p) { return p.on ? 1 : 0; }).join("");
    var same = s === sig, step = key === lastStep;
    v = r; sig = s; lastStep = key; lastName = nm;
    fragen(r);
    if (!same && !(step && typing())) { draw(); } else { if (same) { patchLive(); } else { sig = ""; patchLive(); } if (news) { drawChat(); } }
  }
  /* Tippt man gerade (Hinweis, Einstellungen …), im selben Abschnitt nichts neu zeichnen. Das Chat-Feld zählt nicht, es bleibt immer stehen. */
  function typing() { var a = d.activeElement; return a && box.contains(a) && a.id !== "iMsg" && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }
  function pname(i) { return v.players[i] ? v.players[i].name : "?"; }
  function narrate(r) {
    var t = { karte: "Schaut euch eure Karte an.", rede: "Beratung. Wer kennt das Wort nicht?", wahl: "Abstimmung!", stich: "Stichwahl!" }[r.step];
    if (r.step === "hinweis") { t = r.players[r.turn].name + " ist dran."; }
    if (r.step === "raten") { t = r.players[r.caught].name + " ist Imposter und darf das Wort raten."; }
    if (r.status === "done") { t = r.log[r.log.length - 1].t; }
    if (t) { say(t); }
  }
  function patchLive() { var t = q("#iLeft"); if (t && v && v.left != null) { t.innerHTML = fmt(v.left); } }

  /* ---------- Einstellungen (Lobby und ein Gerät) ----------
     local = Runde auf einem Gerät: ohne Spielart, ohne Zeitlimit je Hinweis und Stimme */
  function cfgHtml(c, n, local) {
    var h = '<div class="card">', i, auto = suggest(n), own = c.own.map(function (o) { return o[0] + (o[1] ? " / " + o[1] : ""); }).join("\n");
    if (!local) {
      h += '<label for="cMode">Spielart</label><select id="cMode">' + opt("online", c.mode, "Online – jeder an seinem Handy, mit Chat") + opt("tisch", c.mode, "Am Tisch – jeder mit Handy, Hinweise mündlich") + "</select>";
    }
    h += '<label for="cLeader">Spielleitung</label><select id="cLeader">' + opt("app", c.leader, local ? "Die App (alle spielen mit)" : "Die App (Gastgeber spielt mit)") +
      opt("mensch", c.leader, "Ich als Spielleiter (spiele nicht mit, lege das Wort fest)") + "</select>" +
      '<label for="cImp">Imposter</label><select id="cImp">' + opt(0, c.imp, "Automatisch" + (n >= 3 ? " (bei " + n + " Leuten " + auto + ")" : ""));
    for (i = 1; i <= Math.max(c.imp, Math.min(8, Math.max(1, Math.floor((n - 1) / 2)))); i++) { h += opt(i, c.imp, i); }
    h += '</select><label for="cSees">Der Imposter sieht</label><select id="cSees">' + opt("kategorie", c.sees, "Nur die Kategorie") + opt("nichts", c.sees, "Gar nichts") +
      opt("aehnlich", c.sees, "Ein ähnliches Wort (weiß nicht, dass er es ist)") + "</select>" +
      (c.sees === "aehnlich" ? "" : check("cKnow", c.know, "Mehrere Imposter kennen sich")) +
      check("cGuess", c.guess, "Letzte Chance: Ein erwischter Imposter darf das Wort raten");
    if (local) { h += check("cPoints", c.points, "Punkte zählen (dafür trägst du alle Stimmen ein)"); } else { h += check("cSecret", c.secret, "Geheim abstimmen (niemand sieht, wer wen wählt)"); }
    if (local || c.mode === "tisch") { h += check("cVoice", c.voice, "Abschnitte laut ansagen" + (local ? "" : " (auf meinem Gerät)")); }
    h += '<div class="row nums"><label>Durchgänge<select id="cRounds">' + opt(1, c.rounds, "1") + opt(2, c.rounds, "2") + opt(3, c.rounds, "3") + "</select></label>" +
      (local ? "" : '<label>Je Hinweis (s)<input type="number" id="cTC" min="15" max="180" value="' + c.tClue + '"></label>') +
      '<label>Beratung (s)<input type="number" id="cTT" min="0" max="1200" value="' + c.tTalk + '"></label>' +
      (local ? "" : '<label>Abstimmung (s)<input type="number" id="cTV" min="15" max="300" value="' + c.tVote + '"></label>') + "</div>";
    if (c.leader === "app" || !local) {
      h += '<h3>Wörter</h3><div class="cats">';
      for (i = 0; i < WORDS.length; i++) { h += '<label><input type="checkbox" data-cat="' + WORDS[i][0] + '"' + (c.cats.indexOf(WORDS[i][0]) >= 0 ? " checked" : "") + ">" + esc(WORDS[i][1]) + "</label>"; }
      h += '</div><label for="cOwn">Eigene Wörter, eins je Zeile</label><textarea id="cOwn" rows="3" placeholder="Leuchtturm&#10;Hund / Wolf">' + esc(own) + "</textarea>" +
        '<p class="muted">Hinter „/“ kannst du ein ähnliches Wort für den Imposter angeben. Nur eigene Wörter: alle Kategorien abwählen.' + (local ? "" : " Die anderen sehen deine Liste nicht.") + "</p>";
    }
    return h + "</div>";
  }
  function parseOwn(t) {
    var o = [], l = String(t).split(/[\r\n]+/), i, p;
    for (i = 0; i < l.length && o.length < 100; i++) { p = l[i].split("/"); p[0] = trim(p[0]).slice(0, 30); if (p[0]) { o.push([p[0], trim(p[1] || "").slice(0, 30)]); } }
    return o;
  }
  /* save(neu) nach jeder Änderung; neu = es ändern sich andere Felder, also gleich neu zeichnen */
  function bindCfg(c, save) {
    function sel(id, key, num) { var e = q(id); if (e) { e.onchange = function () { c[key] = num ? parseInt(e.value, 10) || 0 : e.value; save(!num); }; } }
    function chk(id, key) { var e = q(id); if (e) { e.onchange = function () { c[key] = !!e.checked; save(false); }; } }
    sel("#cMode", "mode"); sel("#cLeader", "leader"); sel("#cSees", "sees"); sel("#cImp", "imp", 1); sel("#cRounds", "rounds", 1);
    sel("#cTC", "tClue", 1); sel("#cTT", "tTalk", 1); sel("#cTV", "tVote", 1);
    chk("#cKnow", "know"); chk("#cGuess", "guess"); chk("#cSecret", "secret"); chk("#cVoice", "voice"); chk("#cPoints", "points");
    var ct = q(".cats"), ow = q("#cOwn");
    if (ct) {
      ct.onchange = function () {
        var a = ct.getElementsByTagName("input"), i; c.cats = [];
        for (i = 0; i < a.length; i++) { if (a[i].checked) { c.cats.push(a[i].getAttribute("data-cat")); } }
        save(false);
      };
    }
    if (ow) { ow.onchange = function () { c.own = parseOwn(ow.value); save(false); }; }
  }
  function cfgSummary(c) {
    var ca = [], i;
    for (i = 0; i < WORDS.length; i++) { if (c.cats.indexOf(WORDS[i][0]) >= 0) { ca.push(WORDS[i][1]); } }
    ca = ca.length === WORDS.length ? "alle Kategorien" : ca.join(", ");
    if (c.ownN) { ca += (ca ? " und " : "") + c.ownN + (c.ownN === 1 ? " eigenes Wort" : " eigene Wörter"); }
    return "<p><b>" + (c.mode === "online" ? "Online mit Chat" : "Am Tisch") + "</b> · Spielleitung: " + (c.leader === "app" ? "App" : "Mensch") + "</p>" +
      "<p>Imposter: " + (c.imp || "automatisch") + " · sieht " + SEES[c.sees] + "</p>" + (c.leader === "app" ? "<p>Wörter: " + esc(ca || "–") + "</p>" : "") +
      '<p class="muted">' + c.rounds + (c.rounds === 1 ? " Durchgang" : " Durchgänge") + " · Abstimmung " + (c.secret ? "geheim" : "offen") + (c.guess ? " · mit letzter Chance" : "") + "</p>";
  }

  /* neu zeichnen und wieder auf das Feld von eben gehen */
  function refocus(fn) { var a = d.activeElement, id = a && box.contains(a) && a.id; fn(); if (id && (a = d.getElementById(id))) { try { a.focus(); } catch (e) {} } }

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
    var c = v.cfg, h = "", i, m, n = v.members.length, players = c.leader === "mensch" ? n - 1 : n, pts = false;
    for (i = 0; i < n; i++) { if (v.members[i].pts) { pts = true; } }
    h += '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + "</h3>" +
      '<p class="muted">Mitspieler öffnen Imposter, tippen auf „Beitreten“ und geben den Code ein – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="iQr"></span>' +
      '<button type="button" class="btn tonal" id="iCopy" style="margin-top:8px">Link kopieren</button></div>';
    h += "<h3>Mitspieler (" + n + ")</h3>";
    for (i = 0; i < n; i++) {
      m = v.members[i];
      h += '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + blTag(m.pid) + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" +
        (m.host ? '<span class="im-tg">' + (c.leader === "mensch" ? "Spielleiter" : "Gastgeber") + "</span>" : "") + (pts ? '<span class="im-tg">' + m.pts + (m.pts === 1 ? " Punkt" : " Punkte") + "</span>" : "") +
        (v.host && !m.host ? '<button type="button" class="btn text" data-kick="' + m.pid + '" style="min-height:32px;padding:4px 10px">entfernen</button>' : "") + dots(m.pid, m.name) + "</div>";
    }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    h += "<h3>Einstellungen</h3>";
    if (!v.host) {
      h += '<div class="card">' + cfgSummary(c) + '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>";
    } else {
      h += cfgHtml(c, players, false) + '<button type="button" class="btn big" id="iStart"' + (players < 3 ? " disabled" : "") + ">Spiel starten</button>" +
        (players < 3 ? '<p class="muted">Es braucht mindestens 3 Mitspieler' + (c.leader === "mensch" ? " (ohne dich)" : "") + ".</p>" : "");
    }
    h += '<p class="err" id="iErr"></p><button type="button" class="btn text" id="iLeave">Runde verlassen</button>';
    box.innerHTML = h;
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
    function save(cb, neu) {
      clearTimeout(cfgTimer); cfgTimer = 0;
      post(API, { a: "cfg", game: gid, cfg: JSON.stringify(nc) }, function (e, r) {
        if (e) { err(e); return; }
        if (cb) { v = r; cb(); return; }
        if (cfgTimer) { return; }                              // schon wieder geändert: die nächste Antwort abwarten
        if (neu) { v = r; refocus(draw); } else { update(r); }
      });
    }
    bindCfg(nc, function (neu) { clearTimeout(cfgTimer); cfgTimer = setTimeout(function () { save(null, neu); }, neu ? 0 : 500); });
    on("#iStart", function () { save(function () { post(API, { a: "start", game: gid }, function (e, r) { if (e) { err(e); } else { update(r); } }); }); });
  }

  /* ---------- Laufendes Spiel ----------
     Vier feste Bereiche: #gTop (Spiel), #gChat (Nachrichten), #gSay (Eingabe), #gBot (Ereignisse). Der Chat-Bereich bleibt beim Neuzeichnen
     stehen, damit beim Tippen die Bildschirmtastatur nicht zugeht. */
  function draw() {
    if (!v) { return; }
    if (v.status === "lobby") { drawLobby(); return; }
    if (!q("#gTop")) { box.innerHTML = '<div id="gTop"></div><div id="gChat"></div><div id="gSay"></div><div id="gBot"></div>'; bindClicks(); }
    var done = v.status === "done", h = "", i;
    q("#gTop").innerHTML = done ? endHtml() : gameHtml();
    drawChat();
    h = "<h3>Ereignisse</h3><div class=\"log card\">";
    for (i = v.log.length - 1; i >= 0; i--) { h += "<div>" + esc(v.log[i].t) + "</div>"; }
    h += "</div>" + (v.host && !v.mod && !done ? '<button type="button" class="btn text" id="iAbort">Spiel abbrechen</button>' : "");
    q("#gBot").innerHTML = h;
    on("#iAbort", function () { if (w.confirm("Spiel für alle abbrechen?")) { mod("ende"); } });
    if (done) { bindEnd(); } else { bindGame(); }
  }
  function cardHtml(me, step) {
    if (step === "wort") { return ""; }
    if (!reveal) { return '<button type="button" class="rcard" id="iCard"><b>Karte ansehen</b><span class="muted">Antippen – niemand soll mitlesen</span></button>'; }
    return '<button type="button" class="rcard" id="iCard">' + cardText(me.word, me.imp, me.cat, v.cfg.sees) + '<span class="muted">Antippen zum Verstecken</span></button>';
  }
  /* Inhalt der Karte, auch für das eine Gerät. Bei „ähnliches Wort“ für alle gleich aufgebaut. */
  function cardText(word, imp, cat, sees) {
    if (word) { return "<span>" + (sees === "aehnlich" ? "Dein Wort" : "Das geheime Wort") + '</span><b class="wd">' + esc(word) + "</b>" + (sees === "aehnlich" ? '<span class="muted">Vielleicht bist du der Imposter, dann haben die anderen ein ähnliches Wort.</span>' : ""); }
    return '<span>Du bist</span><b class="wd">Imposter</b><span>' + (cat ? "Kategorie: <strong>" + esc(cat) + "</strong>" : "Du kennst das Wort nicht.") + "</span>";
  }
  function cluesOf(i) {
    var a = [], k, c, n = 0;
    for (k = 0; k < v.clues.length; k++) { c = v.clues[k]; if (c.i === i) { if (n && c.n !== n) { a.push("|"); } n = c.n; a.push(v.cfg.mode === "online" ? (c.t === null ? "–" : esc(c.t)) : "✓"); } }
    return a.join(" · ").replace(/ · \| · /g, " | ");
  }
  /* pick = anklickbar (Abstimmung); in der Reihenfolge der Hinweise, Ausgeschiedene zuletzt */
  function playerList(ids, pick) {
    var h = "", vt = {}, i, k, p, t, cl, mine = v.act && v.act.mine;
    if (v.votes) { for (k = 0; k < v.votes.length; k++) { t = v.votes[k][1]; if (t != null) { (vt[t] = vt[t] || []).push(pname(v.votes[k][0])); } } }
    for (k = 0; k < ids.length; k++) {
      i = ids[k]; p = v.players[i]; cl = cluesOf(i);
      h += '<div class="pl' + (p.out ? " out" : "") + (pick && mine === i ? " sel" : "") + (v.turn === i ? " turn" : "") + '"' + (pick ? ' data-pick="' + i + '" role="button" tabindex="0" aria-pressed="' + (mine === i) + '"' : "") + ">" +
        '<span class="dot ' + (p.on ? "on" : "off") + '"></span><span class="nm"><b>' + esc(p.name) + "</b>" + (v.me && v.me.i === i ? " (du)" : "") + blTag(p.pid) + (cl ? "<small>" + cl + "</small>" : "") +
        (vt[i] ? '<small class="muted">Stimmen: ' + esc(vt[i].join(", ")) + "</small>" : "") + "</span>" +
        (v.turn === i ? '<span class="im-tg">ist dran</span>' : "") + (p.imp && !(v.me && v.me.i === i && !p.out && !reveal) ? '<span class="im-tg w">Imposter</span>' : "") + (p.out ? '<span class="im-tg">raus</span>' : "") + (pick ? "" : dots(p.pid, p.name)) + "</div>";
    }
    return h;
  }
  function allIds() { var o = v.order.slice(), i; for (i = 0; i < v.players.length; i++) { if (o.indexOf(i) < 0) { o.push(i); } } return o; }
  function gameHtml() {
    var s = v.step, a = v.act, me = v.me, sub = "", h;
    if (s === "hinweis") { sub = v.turn === (me && me.i) ? "Du bist dran" : pname(v.turn) + " ist dran"; if (v.cfg.rounds > 1) { sub += " · Durchgang " + v.pass + " von " + v.cfg.rounds; } }
    else if (s === "raten") { sub = v.caught === (me && me.i) ? "Rate das Wort, dann gewinnst du doch noch" : pname(v.caught) + " darf das Wort raten"; }
    else if (v.acting > 1) { sub = v.doneCount + " von " + v.acting + (s === "wahl" || s === "stich" ? " haben gewählt" : " fertig"); }
    h = '<div class="phase"><b>' + STEPS[s] + "</b>" + (sub ? "<span>" + esc(sub) + "</span>" : "") + (v.left != null ? '<div class="left" id="iLeft">' + fmt(v.left) + "</div>" : "") + "</div>";
    if (v.mod) { h += modHtml(); }
    if (me && !me.out) { h += cardHtml(me, s); }
    if (me && me.out && s !== "raten") { h += '<div class="card"><p style="margin:0"><b>Du bist raus.</b> Bitte nichts verraten.</p></div>'; }
    if (a) { h += actionHtml(a); }
    if (v.skip) { h += '<button type="button" class="btn tonal big" id="iSkip">' + ({ karte: "Weiter zu den Hinweisen", hinweis: pname(v.turn) + " überspringen", rede: "Zur Abstimmung", raten: "Raten beenden" }[s] || "Abstimmung beenden") + "</button>"; }
    if (s !== "wort" && !(a && (s === "wahl" || s === "stich"))) { h += "<h3>" + (v.cfg.mode === "online" && v.clues.length ? "Hinweise" : "Reihenfolge") + "</h3>" + playerList(allIds(), false); }
    return h;
  }
  function actionHtml(a) {
    var s = a.step, h = '<div class="card">';
    if (s === "karte") {
      if (a.done) { return h + '<p style="margin:0">Warte auf die anderen …</p></div>'; }
      return h + '<button type="button" class="btn big" id="iGo" style="margin:0"' + (seen ? "" : " disabled") + ">Ich habe meine Karte gesehen</button></div>";
    }
    if (s === "hinweis") {
      if (v.cfg.mode === "tisch") { return h + '<p>Sag laut ein Wort, das zum geheimen Wort passt.</p><button type="button" class="btn big" id="iGo" style="margin:0">Fertig, der Nächste</button></div>'; }
      return h + '<label for="iClue">Dein Hinweis (ein Wort)</label><div class="row"><input type="text" class="grow" id="iClue" maxlength="30" autocomplete="off" style="width:60%;margin:0 3px 6px"><button type="button" class="btn" id="iGo">Senden</button></div></div>';
    }
    if (s === "rede") { return h + (a.done ? '<p style="margin:0">Du bist bereit. Warte auf die anderen …</p>' : '<button type="button" class="btn big" id="iGo" style="margin:0">Bereit zur Abstimmung</button>') + "</div>"; }
    if (s === "raten") {
      return h + '<p>Du bist erwischt. Wie lautet das geheime Wort? Du hast einen Versuch.</p><div class="row"><input type="text" class="grow" id="iGuess" maxlength="30" autocomplete="off" aria-label="Geheimes Wort" style="width:60%;margin:0 3px 6px"><button type="button" class="btn" id="iGo">Raten</button></div></div>';
    }
    return h + '<h3 style="margin-top:0">Wer ist der Imposter?</h3><p class="muted">' + (a.mine != null ? "Deine Stimme: " + esc(pname(a.mine)) + ". " : a.done ? "Du enthältst dich. " : "") + "Antippen. Ändern geht, bis alle gewählt haben.</p>" +
      playerList(v.order.filter(function (i) { return v.cands.indexOf(i) >= 0 && i !== v.me.i; }), true) + '<button type="button" class="btn tonal" id="iNone">Enthalten</button></div>';
  }
  function modHtml() {
    var h = '<div class="card"><h3 style="margin-top:0">Spielleitung</h3>', im = [], i;
    if (v.step === "wort") {
      return h + '<p>Lege das geheime Wort fest. Tust du nichts, nimmt die App nach Ablauf der Zeit eins.</p><input type="text" id="mW" maxlength="30" placeholder="Geheimes Wort" aria-label="Geheimes Wort" autocomplete="off">' +
        (v.cfg.sees === "aehnlich" ? '<input type="text" id="mO" maxlength="30" placeholder="Ähnliches Wort für den Imposter" aria-label="Ähnliches Wort für den Imposter" autocomplete="off">' : "") +
        (v.cfg.sees === "kategorie" ? '<input type="text" id="mC" maxlength="40" placeholder="Kategorie für den Imposter (freiwillig)" aria-label="Kategorie für den Imposter" autocomplete="off">' : "") +
        '<div class="row"><button type="button" class="btn grow" id="mSet">Karten verteilen</button><button type="button" class="btn tonal" id="mRnd">Zufälliges Wort</button></div></div>';
    }
    for (i = 0; i < v.players.length; i++) { if (v.players[i].imp) { im.push(v.players[i].name); } }
    h += "<p>Wort: <b>" + esc(v.secret.word) + "</b>" + (v.secret.other ? " · Imposter hat: <b>" + esc(v.secret.other) + "</b>" : "") + (v.secret.cat ? ' <span class="muted">(' + esc(v.secret.cat) + ")</span>" : "") + "</p><p>Imposter: <b>" + esc(names(im)) + "</b></p>";
    return h + '<div class="row"><button type="button" class="btn tonal" id="mMsg">Nachricht an alle</button><button type="button" class="btn text" id="mEnd">Spiel beenden</button></div></div>';
  }
  function bindGame() {
    var s = v.step, no = v.no;
    on("#iCard", function () { reveal = !reveal; seen = true; draw(); });
    function go() {
      var e = q("#iClue") || q("#iGuess"), t = e ? trim(e.value) : "";
      if (e && !t) { e.focus(); return; }
      if (s === "karte" && v.cfg.mode === "tisch") { reveal = false; }      // am Tisch schauen andere mit
      act(s, e ? { t: t } : {});
    }
    on("#iGo", go); enterKey("#iClue", go); enterKey("#iGuess", go);
    on("#iNone", function () { act(s, { t: null }); });
    on("#iSkip", function () { mod("weiter", { no: no }); });
    on("#mSet", function () { mod("wort", { w: q("#mW").value, o: q("#mO") ? q("#mO").value : "", c: q("#mC") ? q("#mC").value : "" }); });
    on("#mRnd", function () { mod("wort", { zufall: 1 }); });
    on("#mMsg", function () { var t = w.prompt("Nachricht an alle:"); if (t) { mod("msg", { txt: t }); } });
    on("#mEnd", function () { if (w.confirm("Spiel für alle beenden?")) { mod("ende"); } });
  }
  function bindClicks() {
    box.onclick = function (e) {
      var p = closestAttr(e, "data-pick"), ch = closestAttr(e, "data-ch"), bl = closestAttr(e, "data-bl"), auf = closestAttr(e, "data-auf"), m;
      if (bl) { blToggle(bl.getAttribute("data-bl")); return; }
      if (auf) { m = chat[+auf.getAttribute("data-auf")]; m.auf = !m.auf; drawChat(true); return; }
      if (ch) { chatCh = ch.getAttribute("data-ch"); drawChat(); return; }
      if (p && v.act) { act(v.act.step, { t: +p.getAttribute("data-pick") }); }
    };
    box.onkeydown = function (e) { var p = closestAttr(e, "data-pick"); if (p && v && v.act && (e.keyCode === 13 || e.keyCode === 32)) { e.preventDefault(); act(v.act.step, { t: +p.getAttribute("data-pick") }); } };
  }

  /* ---------- Chat (nur online) ---------- */
  function chatLine(m, i) {
    var b = blocked(m.pid);
    if (b && !m.auf) { return '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + esc(m.name) + " (blockiert) – anzeigen</button></div>"; }
    return "<div><b>" + esc(m.name) + "</b>" + dots(m.pid, m.name) + esc(m.txt) + (b ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + "</div>";
  }
  function drawChat(keep) {
    var el = q("#gChat"), sy = q("#gSay"), ch = v.chans, h, i, any = false, pos, key;
    if (!el) { return; }
    if (v.cfg.mode !== "online" || !ch) { el.innerHTML = sy.innerHTML = ""; return; }
    if (ch.read.indexOf(chatCh) < 0) { chatCh = ch.read[0]; }
    h = "<h3>Chat</h3>";
    if (ch.read.length > 1) {
      h += '<div class="row tabs">';
      for (i = 0; i < ch.read.length; i++) { h += '<button type="button" class="btn ' + (chatCh === ch.read[i] ? "" : "tonal") + '" data-ch="' + ch.read[i] + '">' + { alle: "Alle", raus: "Ausgeschiedene" }[ch.read[i]] + "</button>"; }
      h += "</div>";
    }
    h += '<div class="chat card">';
    for (i = 0; i < chat.length; i++) { if (chat[i].ch === chatCh) { any = true; h += chatLine(chat[i], i); } }
    h += (any ? "" : '<p class="muted" style="margin:0">Noch keine Nachrichten.</p>') + "</div>";
    pos = q(".chat") ? q(".chat").scrollTop : 0;
    el.innerHTML = h;
    q(".chat").scrollTop = keep ? pos : 1e6;
    key = chatCh + (ch.write.indexOf(chatCh) >= 0 ? 1 : 0);
    if (sy.getAttribute("data-k") === key) { return; }
    sy.setAttribute("data-k", key);
    if (key.slice(-1) === "1") {
      sy.innerHTML = '<div class="row"><input type="text" class="grow" id="iMsg" maxlength="300" placeholder="Nachricht" aria-label="Nachricht" autocomplete="off" style="width:60%;margin:0 3px 6px"><button type="button" class="btn" id="iSay">Senden</button></div>';
      on("#iSay", sayChat); enterKey("#iMsg", sayChat);
    } else { sy.innerHTML = '<p class="muted">' + (v.me && v.me.out ? "Hier kannst du nicht mehr schreiben." : "Der Chat öffnet zur Beratung.") + "</p>"; }
  }
  function sayChat() {
    var e = q("#iMsg"), t = e ? trim(e.value) : "";
    if (!t) { return; }
    e.value = "";
    send({ a: "chat", ch: chatCh, txt: t }, function (er) { var f = q("#iMsg"); if (er && f && !f.value) { f.value = t; } });
  }

  /* ---------- Spielende ---------- */
  function scoreHtml(p) {          // [{name, pts, plus, imp, x: Zusatz}]
    var h = "", i, a = p.slice().sort(function (x, y) { return y.pts - x.pts || y.plus - x.plus; });
    for (i = 0; i < a.length; i++) {
      h += '<div class="pl"><span class="nm">' + esc(a[i].name) + (a[i].x || "") + (a[i].c ? "<small>" + a[i].c + "</small>" : "") + "</span>" + (a[i].imp ? '<span class="im-tg w">Imposter</span>' : "") +
        (a[i].plus ? '<span class="im-tg">+' + a[i].plus + "</span>" : "") + '<span class="im-tg">' + a[i].pts + (a[i].pts === 1 ? " Punkt" : " Punkte") + "</span>" + (a[i].d || "") + "</div>";
    }
    return h;
  }
  function endHtml() {
    var s = v.secret || {}, h = '<div class="phase"><b>' + esc(v.log[v.log.length - 1].t) + "</b>" + (s.word ? "<span>Das Wort war <strong>" + esc(s.word) + "</strong>" + (s.other ? ", der Imposter hatte <strong>" + esc(s.other) + "</strong>" : "") + "</span>" : "") + "</div>";
    h += "<h3>Punkte</h3>" + scoreHtml(v.players.map(function (p, i) { return { name: p.name, pts: p.pts, plus: p.plus, imp: p.imp, c: v.cfg.mode === "online" ? cluesOf(i) : "", x: (v.me && v.me.i === i ? " (du)" : "") + blTag(p.pid), d: dots(p.pid, p.name) }; }));
    return h + (v.host ? '<button type="button" class="btn big" id="iAgain">Neue Runde mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") kann eine neue Runde starten.</p>") +
      '<button type="button" class="btn tonal big" id="iHome">Runde verlassen</button>';
  }
  function bindEnd() { on("#iAgain", function () { send({ a: "again" }); }); on("#iHome", leave); }

  /* ---------- Auf einem Gerät (ohne Server) ----------
     Ablauf: setup -> wort (nur mit Spielleiter) -> karten (reihum) -> hinweis -> rede -> wahl/stich -> raten -> hinweis … oder ende.
     Regeln wie in imposter.php. Der Stand liegt in localStorage („im.local“), ein Neuladen verliert nichts. */
  var Local = (function () {
    var S = null, tick = 0;
    localBusy = function () { return !!(S && S.phase !== "setup" && S.phase !== "ende" && q("#lRoot")); };
    function save() { ls("im.local", JSON.stringify(S)); }
    function fresh() {
      return { names: [], phase: "setup", score: {}, used: [], p: [], log: [],
        c: { leader: "app", imp: 0, know: false, sees: "kategorie", rounds: 2, tTalk: 120, guess: true, points: true, voice: false, cats: WORDS.map(function (x) { return x[0]; }), own: [] } };
    }
    function open() {
      stop(); gid = 0; ls("im.game", null);
      try { S = JSON.parse(ls("im.local") || "null"); } catch (e) { S = null; }
      if (!S || !S.c) { S = fresh(); }
      drawL();
    }
    function inside() { var o = [], i; for (i = 0; i < S.order.length; i++) { if (!S.p[S.order[i]].out) { o.push(S.order[i]); } } return o; }
    function nm(i) { return S.p[i].name; }
    function phase(p) { S.phase = p; S.end = 0; clearInterval(tick); save(); drawL(); w.scrollTo(0, 0); }
    function speak(t) { if (S.c.voice) { say(t); } }

    function pool() {
      var o = [], i, k, x;
      for (i = 0; i < WORDS.length; i++) { if (S.c.cats.indexOf(WORDS[i][0]) >= 0) { for (k = 0; k < WORDS[i][2].length; k++) { x = WORDS[i][2][k]; o.push([x[0], x[1], WORDS[i][1]], [x[1], x[0], WORDS[i][1]]); } } }
      for (i = 0; i < S.c.own.length; i++) { x = S.c.own[i]; if (S.c.sees !== "aehnlich" || x[1]) { o.push([x[0], x[1], "Eigene Wörter"]); } }
      return o;
    }
    function randomWord() {
      var a = pool(), f = a.filter(function (x) { return S.used.indexOf(norm(x[0])) < 0; });
      if (!f.length) { S.used = []; f = a; }
      return f[rnd(f.length)];
    }
    function start() {
      var n = S.names.length, k = S.c.imp || suggest(n), i, o = [];
      if (k * 2 >= n) { err("Bei " + n + " Mitspielern " + (Math.floor((n - 1) / 2) === 1 ? "geht nur 1 Imposter." : "gehen höchstens " + Math.floor((n - 1) / 2) + " Imposter.")); return; }
      if (S.c.leader === "app" && !pool().length) { err(S.c.own.length ? "Für „ähnliches Wort“ brauchen eigene Wörter ein zweites Wort („Hund / Wolf“)." : "Wähle mindestens eine Kategorie oder trag eigene Wörter ein."); return; }
      S.p = []; S.log = []; S.pts = {}; S.n = 1; S.dry = 0; S.imps = k; S.votes = {}; S.cands = null; S.winner = null;
      for (i = 0; i < n; i++) { S.p.push({ name: S.names[i], imp: false, out: false }); o.push(i); }
      shuffle(o); for (i = 0; i < k; i++) { S.p[o[i]].imp = true; }
      S.order = shuffle(o.slice());
      if (S.c.leader === "mensch") { phase("wort"); } else { deal(randomWord()); }
    }
    function deal(x) { S.word = x[0]; S.other = x[1]; S.cat = x[2]; S.used.push(norm(x[0])); S.at = 0; phase("karten"); }

    function count() {
      var c = {}, i, t, max = 0, best = [], k, line = [];
      for (i in S.votes) { if (S.votes.hasOwnProperty(i) && S.votes[i] >= 0) { t = S.votes[i]; c[t] = (c[t] || 0) + 1; } }
      for (t in c) { if (c.hasOwnProperty(t)) { line.push([c[t], +t]); if (c[t] > max) { max = c[t]; } } }
      line.sort(function (a, b) { return b[0] - a[0]; });
      for (k = 0; k < line.length; k++) { if (line[k][0] === max) { best.push(line[k][1]); } }
      S.log.push(line.length ? "Stimmen: " + line.map(function (x) { return nm(x[1]) + " " + x[0]; }).join(", ") + "." : "Niemand hat abgestimmt.");
      if (best.length > 1 && S.phase === "wahl") { runoff(best); return; }
      for (i in S.votes) { if (S.votes.hasOwnProperty(i) && S.votes[i] >= 0 && !S.p[i].imp && S.p[S.votes[i]].imp) { S.pts[i] = (S.pts[i] || 0) + 1; } }
      result(best.length === 1 ? best[0] : -1);
    }
    function runoff(best) { S.cands = best; S.votes = {}; S.log.push("Stichwahl zwischen " + names(best.map(nm)) + "."); phase("stich"); speak("Stichwahl!"); }
    function result(x) {
      if (x < 0) {
        S.dry++; S.log.push("Kein Ergebnis, niemand muss gehen.");
        if (S.imps === 1 || S.dry >= 2) { end("imposter"); } else { again(); }
        return;
      }
      S.dry = 0; S.p[x].out = true;
      if (!S.p[x].imp) { S.log.push(nm(x) + " muss gehen und war kein Imposter."); if (S.imps === 1) { end("imposter"); } else { after(); } return; }
      S.log.push(nm(x) + " muss gehen und war " + (S.imps === 1 ? "der" : "ein") + " Imposter!");
      if (S.c.guess) { S.caught = x; phase("raten"); speak(nm(x) + " war Imposter und darf das Wort raten."); } else { after(); }
    }
    function after() {
      var a = inside(), k = a.filter(function (i) { return S.p[i].imp; }).length;
      if (!k) { end("alle"); return; }
      if (k * 2 >= a.length) { end("imposter"); return; }
      S.log.push(k === 1 ? "Es ist noch ein Imposter dabei." : "Es sind noch " + k + " Imposter dabei.");
      again();
    }
    function again() { S.n++; S.votes = {}; S.cands = null; shuffle(S.order); phase("hinweis"); speak(S.log[S.log.length - 1] + " " + nm(inside()[0]) + " beginnt."); }
    function end(win) {
      var i;
      S.winner = win;
      if (win === "imposter") { for (i = 0; i < S.p.length; i++) { if (S.p[i].imp) { S.pts[i] = (S.pts[i] || 0) + 2; } } }
      if (S.c.points) { for (i in S.pts) { if (S.pts.hasOwnProperty(i)) { S.score["n" + nm(i)] = (S.score["n" + nm(i)] || 0) + S.pts[i]; } } }
      S.log.push(win === "alle" ? "Alle anderen haben gewonnen!" : S.imps === 1 ? "Der Imposter hat gewonnen!" : "Die Imposter haben gewonnen!");
      phase("ende"); speak(S.log[S.log.length - 1]);
    }

    /* Karte ganzseitig zeigen, damit beim Weitergeben nichts stehen bleibt */
    function cover(i, done) {
      var p = S.p[i], c = d.createElement("div"), o = [], k;
      if (p.imp && S.c.know && S.c.sees !== "aehnlich") { for (k = 0; k < S.p.length; k++) { if (S.p[k].imp && k !== i) { o.push(nm(k)); } } }
      c.className = "cover"; c.setAttribute("role", "dialog"); c.setAttribute("aria-modal", "true");
      c.innerHTML = "<p><b>" + esc(p.name) + "</b></p>" + cardText(p.imp ? (S.c.sees === "aehnlich" ? S.other : "") : S.word, p.imp, S.c.sees === "kategorie" ? S.cat : "", S.c.sees) +
        (o.length ? "<p>Mit dir: <b>" + esc(names(o)) + "</b></p>" : "") + '<button type="button" class="btn big" style="margin-top:28px">Verstecken</button>';
      show(c, done);
    }
    function show(c, done) { box.appendChild(c); var b = c.getElementsByTagName("button")[0]; b.onclick = function () { box.removeChild(c); if (done) { done(); } }; try { b.focus(); } catch (e) {} }
    function hud(t, sub) { return '<div class="phase"><b>' + esc(t) + "</b>" + (sub ? "<span>" + esc(sub) + "</span>" : "") + "</div>"; }

    function drawL() {
      clearInterval(tick); box.onkeydown = null;
      var h = '<div id="lRoot">', a = S.phase === "setup" || !S.order ? [] : inside(), i, k, ph = S.phase, human = S.c.leader === "mensch", ca;
      if (ph === "setup") {
        h += '<h2>Auf einem Gerät</h2><p class="muted">Namen eintragen, Karten reihum ansehen, Hinweise laut sagen. Geht auch ohne Internet.</p>' +
          '<div class="row"><input type="text" class="grow" id="lName" maxlength="20" placeholder="Name" aria-label="Name" autocomplete="off" style="width:55%;margin:0 3px 6px"><button type="button" class="btn" id="lAdd">Hinzufügen</button></div>';
        for (i = 0; i < S.names.length; i++) {
          k = S.score["n" + S.names[i]] || 0;
          h += '<div class="pl"><span class="nm">' + esc(S.names[i]) + "</span>" + (k ? '<span class="im-tg">' + k + (k === 1 ? " Punkt" : " Punkte") + "</span>" : "") + '<button type="button" class="btn text" data-ldel="' + i + '" aria-label="' + esc(S.names[i]) + ' entfernen" style="min-height:32px">✕</button></div>';
        }
        for (k in S.score) { if (S.score.hasOwnProperty(k)) { h += '<button type="button" class="btn text" id="lZero">Punkte auf null setzen</button>'; break; } }
        h += "<h3>Einstellungen</h3>" + cfgHtml(S.c, S.names.length, true) + '<p class="err" id="iErr"></p><button type="button" class="btn big" id="lStart"' + (S.names.length < 3 ? " disabled" : "") + ">Karten verteilen</button>" +
          (S.names.length < 3 ? '<p class="muted">Es braucht mindestens 3 Mitspieler' + (human ? " (ohne den Spielleiter)" : "") + ".</p>" : "") + '<button type="button" class="btn text" id="lBack">Zurück</button>';
      } else if (ph === "wort") {
        h += hud("Geheimes Wort", "Nur für die Spielleitung") + '<div class="card"><input type="text" id="lW" maxlength="30" placeholder="Geheimes Wort" aria-label="Geheimes Wort" autocomplete="off">' +
          (S.c.sees === "aehnlich" ? '<input type="text" id="lO" maxlength="30" placeholder="Ähnliches Wort für den Imposter" aria-label="Ähnliches Wort für den Imposter" autocomplete="off">' : "") +
          (S.c.sees === "kategorie" ? '<input type="text" id="lC" maxlength="40" placeholder="Kategorie für den Imposter (freiwillig)" aria-label="Kategorie für den Imposter" autocomplete="off">' : "") +
          '<p class="err" id="iErr"></p><div class="row"><button type="button" class="btn grow" id="lSet">Weiter</button><button type="button" class="btn tonal" id="lRnd">Zufälliges Wort</button></div></div>';
      } else if (ph === "karten") {
        h += hud("Karten ansehen", (S.at + 1) + " von " + S.p.length) + '<div class="card" style="text-align:center"><p>Gib das Gerät an</p><p style="font-size:28px;font-weight:800">' + esc(nm(S.at)) + '</p><button type="button" class="btn big" id="lShow">Ich bin ' + esc(nm(S.at)) + " – Karte zeigen</button></div>";
      } else if (ph === "hinweis") {
        h += hud("Hinweise", nm(a[0]) + " beginnt") + '<div class="card"><p style="margin:0">Jeder sagt reihum ein Wort, das zum geheimen Wort passt' + (S.c.rounds > 1 ? ", " + S.c.rounds + " Durchgänge" : "") + ".</p></div><h3>Reihenfolge</h3>";
        for (i = 0; i < a.length; i++) { h += '<div class="pl"><span class="nm">' + (i + 1) + ". " + esc(nm(a[i])) + "</span></div>"; }
        h += '<button type="button" class="btn big" id="lTalk">Weiter zur Beratung</button>';
      } else if (ph === "rede") {
        h += '<div class="phase"><b>Beratung</b><span>Wer kennt das Wort nicht?</span>' + (S.c.tTalk ? '<div class="left" id="lT"></div>' : "") + '</div><button type="button" class="btn big" id="lVote">Zur Abstimmung</button>';
      } else if (ph === "wahl" || ph === "stich") {
        ca = S.cands || a;
        h += hud(STEPS[ph], "Zeigt auf drei gleichzeitig auf euren Verdacht") + '<div class="card">';
        if (S.c.points) {
          h += "<p>Wer hat für wen gestimmt?</p>";
          for (i = 0; i < a.length; i++) {
            h += '<div class="vt"><b>' + esc(nm(a[i])) + '</b><select data-v="' + a[i] + '" aria-label="Stimme von ' + esc(nm(a[i])) + '">' + opt(-1, S.votes[a[i]] == null ? -1 : S.votes[a[i]], "Enthaltung");
            for (k = 0; k < ca.length; k++) { if (ca[k] !== a[i]) { h += opt(ca[k], S.votes[a[i]], nm(ca[k])); } }
            h += "</select></div>";
          }
          h += '<button type="button" class="btn big" id="lCount" style="margin:8px 0 0">Auswerten</button>';
        } else {
          h += "<p>Wer hat die meisten Stimmen?</p>";
          for (k = 0; k < ca.length; k++) { h += '<div class="pl" data-pick="' + ca[k] + '" role="button" tabindex="0"><span class="nm">' + esc(nm(ca[k])) + "</span></div>"; }
          h += '<button type="button" class="btn tonal" id="lTie">Gleichstand</button>';
        }
        h += "</div>";
      } else if (ph === "raten") {
        h += hud("Letzte Chance", nm(S.caught) + " war Imposter und darf das Wort raten") + '<div class="card"><p>Tippt ein, was ' + esc(nm(S.caught)) + ' sagt. Es gibt einen Versuch.</p><input type="text" id="lG" maxlength="30" aria-label="Geratenes Wort" autocomplete="off">' +
          '<div class="row"><button type="button" class="btn grow" id="lGuess">Prüfen</button><button type="button" class="btn tonal" id="lPass">Weiß es nicht</button></div></div>';
      } else {
        h += '<div class="phase"><b>' + esc(S.log[S.log.length - 1]) + "</b><span>Das Wort war <strong>" + esc(S.word) + "</strong>" + (S.c.sees === "aehnlich" ? ", der Imposter hatte <strong>" + esc(S.other) + "</strong>" : "") + "</span></div>";
        if (S.c.points) { h += "<h3>Punkte</h3>" + scoreHtml(S.p.map(function (p, j) { return { name: p.name, imp: p.imp, plus: S.pts[j] || 0, pts: S.score["n" + p.name] || 0 }; })); }
        else { h += "<h3>Imposter</h3><p>" + esc(names(S.p.filter(function (p) { return p.imp; }).map(function (p) { return p.name; }))) + "</p>"; }
        h += '<button type="button" class="btn big" id="lNew">Noch mal mit denselben Leuten</button><button type="button" class="btn tonal big" id="lSetup">Namen und Einstellungen</button>';
      }
      if (ph === "hinweis" || ph === "rede" || ph === "wahl" || ph === "stich") {
        if (human) { h += '<button type="button" class="btn tonal" id="lAll">Wort und Imposter ansehen (Spielleitung)</button>'; }
        h += '<details style="margin:10px 0"><summary style="cursor:pointer;padding:6px 0">Karte noch mal ansehen</summary><div class="row">';
        for (i = 0; i < a.length; i++) { h += '<button type="button" class="btn tonal" data-again="' + a[i] + '">' + esc(nm(a[i])) + "</button>"; }
        h += "</div></details>";
      }
      if (ph !== "setup" && ph !== "wort" && S.log.length) {
        h += '<h3>Ereignisse</h3><div class="log card">';
        for (i = S.log.length - 1; i >= 0; i--) { h += "<div>" + esc(S.log[i]) + "</div>"; }
        h += "</div>";
      }
      if (ph !== "setup" && ph !== "ende") { h += '<button type="button" class="btn text" id="lQuit">Spiel abbrechen</button>'; }
      box.innerHTML = h + "</div>";
      bindL();
    }
    function add() {
      var e = q("#lName"), t = trim(e.value), i;
      if (!t) { return; }
      for (i = 0; i < S.names.length; i++) { if (S.names[i].toLowerCase() === t.toLowerCase()) { err("Diesen Namen gibt es schon."); return; } }
      if (S.names.length >= 24) { err("Höchstens 24 Mitspieler."); return; }
      S.names.push(t); save(); drawL(); q("#lName").focus();
    }
    function pick(t) { var i = +t.getAttribute("data-pick"); if (w.confirm(nm(i) + " muss gehen?")) { result(i); } }
    function guess(t) {
      if (t !== null && !trim(t)) { return; }
      if (t !== null && hit(t, S.word)) { S.log.push(nm(S.caught) + " rät „" + trim(t) + "“. Das ist richtig!"); end("imposter"); return; }
      S.log.push(nm(S.caught) + (t === null ? " hat nicht geraten." : " rät „" + trim(t) + "“. Das ist falsch."));
      after();
    }
    function runTimer() {
      if (!S.end) { S.end = +new Date() + S.c.tTalk * 1000; save(); }
      function step() {
        var e = q("#lT"), l = Math.ceil((S.end - new Date()) / 1000);
        if (!e) { clearInterval(tick); return; }
        e.innerHTML = l > 0 ? fmt(l) : "Zeit um";
        if (l <= 0) { clearInterval(tick); if (l > -2) { speak("Die Zeit ist um."); if (w.navigator.vibrate) { try { w.navigator.vibrate([200, 100, 200]); } catch (x) {} } } }
      }
      step(); tick = setInterval(step, 500);
    }
    function bindL() {
      on("#lAdd", add); enterKey("#lName", add);
      on("#lBack", function () { home(); });
      on("#lZero", function () { if (w.confirm("Alle Punkte auf null setzen?")) { S.score = {}; save(); drawL(); } });
      if (S.phase === "setup") { bindCfg(S.c, function (neu) { S.c.tTalk = Math.max(0, Math.min(1200, S.c.tTalk)); save(); if (neu) { refocus(drawL); } }); }
      on("#lStart", start); on("#lNew", start);
      on("#lSetup", function () { phase("setup"); });
      on("#lSet", function () {
        var a = trim(q("#lW").value), o = q("#lO") ? trim(q("#lO").value) : "";
        if (!norm(a)) { err("Gib das geheime Wort ein."); return; }
        if (S.c.sees === "aehnlich" && (!norm(o) || norm(o) === norm(a))) { err("Gib ein ähnliches, aber anderes Wort für den Imposter ein."); return; }
        deal([a, o, q("#lC") ? trim(q("#lC").value) : ""]);
      });
      on("#lRnd", function () { if (!pool().length) { S.c.cats = WORDS.map(function (x) { return x[0]; }); } deal(randomWord()); });
      on("#lShow", function () {
        cover(S.at, function () { S.at++; if (S.at < S.p.length) { save(); drawL(); } else { phase("hinweis"); speak(nm(inside()[0]) + " beginnt."); } });
      });
      on("#lTalk", function () { if (S.c.tTalk) { phase("rede"); speak("Beratung."); } else { phase("wahl"); } });
      on("#lVote", function () { S.votes = {}; phase("wahl"); speak("Abstimmung!"); });
      on("#lCount", function () {
        var n = 0, i; for (i in S.votes) { if (S.votes.hasOwnProperty(i) && S.votes[i] >= 0) { n++; } }
        if (n || w.confirm("Es ist keine Stimme eingetragen. Trotzdem auswerten?")) { count(); }
      });
      on("#lTie", function () {
        if (S.phase === "stich") { result(-1); return; }
        var t = w.prompt("Zwischen wem? Nummern mit Komma, leer = niemand muss gehen:\n" + inside().map(function (i, k) { return (k + 1) + ". " + nm(i); }).join("\n")), b = [], a = inside();
        if (t === null) { return; }
        t.split(/[^0-9]+/).forEach(function (x) { var i = a[x - 1]; if (x && i != null && b.indexOf(i) < 0) { b.push(i); } });
        if (b.length > 1) { runoff(b); } else { result(-1); }
      });
      on("#lGuess", function () { guess(q("#lG").value); }); enterKey("#lG", function () { guess(q("#lG").value); });
      on("#lPass", function () { guess(null); });
      on("#lQuit", function () { if (w.confirm("Spiel abbrechen? Namen und Punkte bleiben.")) { phase("setup"); } });
      on("#lAll", function () {
        var c = d.createElement("div"); c.className = "cover";
        c.innerHTML = "<p>Das geheime Wort</p><p class=\"wd\">" + esc(S.word) + "</p>" + (S.c.sees === "aehnlich" ? "<p>Der Imposter hat <b>" + esc(S.other) + "</b></p>" : "") + "<p>Imposter: <b>" + esc(names(S.p.filter(function (p) { return p.imp; }).map(function (p) { return p.name; }))) + '</b></p><button type="button" class="btn big" style="margin-top:28px">Verstecken</button>';
        show(c);
      });
      if (S.phase === "rede" && S.c.tTalk) { runTimer(); }
      var sel = box.querySelectorAll("select[data-v]"), i;
      for (i = 0; i < sel.length; i++) { sel[i].onchange = function () { S.votes[this.getAttribute("data-v")] = +this.value; save(); }; }
      box.onclick = function (e) {
        var t;
        if ((t = closestAttr(e, "data-ldel"))) { S.names.splice(+t.getAttribute("data-ldel"), 1); save(); drawL(); return; }
        if ((t = closestAttr(e, "data-again"))) { i = +t.getAttribute("data-again"); if (w.confirm("Bist du " + nm(i) + "? Niemand sonst darf hinschauen.")) { cover(i); } return; }
        if ((t = closestAttr(e, "data-pick"))) { pick(t); }
      };
      box.onkeydown = function (e) { var t = closestAttr(e, "data-pick"); if (t && (e.keyCode === 13 || e.keyCode === 32)) { e.preventDefault(); pick(t); } };
    }
    return { open: open, hit: hit, state: function () { return S; } };
  })();
  w.__im = { local: Local, view: function () { return v; } };   // Testhaken

  /* ---------- Los ---------- */
  var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), saved = ls("im.game");
  function normal(msg) { if (saved && server && ls("lb.token")) { enter(parseInt(saved, 10)); } else { home(msg); } }
  if (m && server) {
    if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    join(m[1]);
  } else if (!w.OFFEN || !w.OFFEN.start("imposter", offenJoin, normal)) { normal(); }
  setInterval(function () { if (v && v.left != null && v.left > 0 && !d.hidden) { v.left--; patchLive(); } }, 1000);
  if (typeof onLeave === "function") { onLeave(stop); }
})(window, document);
