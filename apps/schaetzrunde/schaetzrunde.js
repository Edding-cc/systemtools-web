/* edding – Schätzrunde. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/schaetzrunde/). Braucht design.js, common.js ($, rnd), blockieren.js, offen.js, fragen.js und stil.css.

   Alle schätzen verdeckt eine Zahl, dann zeigt ein Zahlenstrahl alle Schätzungen und die Lösung. Je näher dran, desto mehr Punkte.
   Drei Spielarten:
     online  – jeder an seinem Gerät, mit Chat (Server /api/schaetzrunde.php, dort steht auch, was in der Ansicht v steckt)
     tisch   – jeder am eigenen Gerät am selben Tisch, ohne Chat, optional Sprachansage beim Gastgeber
     Gerät   – ein Gerät zum Herumreichen, ohne Server, auch ohne Internet: „Lokal“ liefert dieselbe Ansicht wie der Server */
(function (w, d) {
  "use strict";
  var API = "/api/schaetzrunde.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", THEMEN = w.SCHAETZ_THEMEN, FRAGEN = w.SCHAETZ_FRAGEN;
  var EIGENE = 3, MAX = 16, PLATZ = [10, 7, 5, 3, 2, 1], GENAU = 5;      // wie in schaetzrunde.php
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest), lokal = false;
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code || (lokal && !!v); } };
  var box = $("#sz"), v = null, code = "", key = "", timer = 0, busy = false, chatId = 0, chat = [], lastNo = "", sig = "", cfgTimer = 0;
  var endAt = 0, piep = 99, zu = false, entwurf = { q: "", a: "", u: "", von: 0 };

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
  function ruhig() { try { return ls("ui.gleiten") === "0" || w.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return true; } }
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
  /* Zahl aus einer Eingabe mit Komma oder Punkt, null = keine. 1.000 und 1.000,5 = Tausenderpunkte. Gleich in schaetzrunde.php (sz_zahl). */
  function zahl(s) {
    s = String(s == null ? "" : s).replace(/[\s\u00a0\u202f']+/g, "").replace(/^[\u2212\u2013]/, "-");
    if (/^[+-]?\d{1,3}(\.\d{3})+(,\d*)?$/.test(s)) { s = s.replace(/\./g, ""); }
    s = s.replace(",", ".");
    return /^[+-]?\d{1,15}(\.\d{0,6})?$/.test(s) ? parseFloat(s) : null;
  }
  /* 1234567.5 -> 1.234.567,5; Jahreszahlen ohne Punkt */
  function zeigZahl(n, u) {
    var t = String(+Math.abs(n).toFixed(6)).split("."), g = t[0];
    if (u !== "Jahr") { g = g.replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
    return (n < 0 ? "−" : "") + g + (t[1] ? "," + t[1] : "");
  }
  function mitE(n, u) { return zeigZahl(n, u) + (!u || u === "Jahr" ? "" : u === "mal" ? "-mal" : "\u00a0" + u); }
  function daneben(x, u) { return x === 0 ? "genau getroffen" : u === "Jahr" ? zeigZahl(x) + (x === 1 ? " Jahr" : " Jahre") + " daneben" : zeigZahl(x) + (u && u !== "mal" ? "\u00a0" + u : "") + " daneben"; }
  /* Kennungen der Fragen, die dieses Gerät als Gastgeber schon gezeigt hat: Sie kommen erst wieder dran, wenn alle durch sind */
  function wegLesen() { var a = lsJson("sz.weg"); return a instanceof Array ? a : []; }
  function merk(id) { var a = wegLesen(); if (id && a.indexOf(id) < 0) { a.push(id); ls("sz.weg", JSON.stringify(a)); } }
  function wegStart(c) {          // vor dem Spiel: bisherige Liste zurückgeben; reichen die neuen Fragen nicht mehr, fängt die Zählung für diese Themen neu an
    var a = wegLesen(), k, neu = 0;
    for (k in FRAGEN) { if (FRAGEN.hasOwnProperty(k) && c.themen.indexOf(FRAGEN[k][0]) >= 0 && a.indexOf(k) < 0) { neu++; } }
    if (neu < c.n) { ls("sz.weg", JSON.stringify(a.filter(function (x) { return FRAGEN[x] && c.themen.indexOf(FRAGEN[x][0]) < 0; }))); }
    return a;
  }

  function colors(c) {
    return ".sz .pl,.sz .sz-ein{background:" + c.sf2 + "}.sz .sz-tg,.sz .sz-namen span{background:" + c.acs + "}.sz .sz-tg.p{background:none;border:2px solid " + c.ok + ";padding:1px 7px;font-weight:700}" +
      ".sz .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.sz .dot.off{background:" + c.mu + "}" +
      ".sz .phase{background:" + c.bg + ";background-image:linear-gradient(" + c.acs + "," + c.acs + ")}.sz .err,.sz .eng,.sz .sz-vor.falsch{color:" + c.err + "}.sz .code,.sz .sz-loes{color:" + c.link + "}" +
      ".sz input[type=text],.sz input[type=number],.sz select{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.sz .sz-ein input{border:2px solid " + c.act + "}" +
      ".sz .sz-chip{background:" + c.sf2 + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.sz .sz-chip.ich{background:" + c.ac + ";color:" + c.onac + ";border-color:" + c.ac + "}" +
      ".sz .sz-achse,.sz .sz-stiel{background:" + c.mu + "}.sz .sz-punkt{background:" + c.tx + "}.sz .sz-ziel{background:" + c.ok + "}.sz .sz-ziel b{background:" + c.bg + ";border:2px solid " + c.ok + ";color:" + c.tx + "}" +
      ".sz .sz-joker[aria-pressed=true]{background:" + c.ac + ";color:" + c.onac + "}";
  }
  if (w.UI && w.UI.css) { w.UI.css(colors); }
  box.className = (box.className ? box.className + " " : "") + "sz";

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); wach(false); code = key = ""; v = null; lokal = false; ls("sz.game", null); box.onclick = null;
    var h = '<h2>Schätzrunde</h2><p class="muted">Wie viele Stufen hat der Kölner Dom? Alle schätzen verdeckt, dann kommt die Lösung. Wer am nächsten liegt, bekommt die meisten Punkte.</p>';
    if (server) {
      h += '<button type="button" class="btn big" id="iNew">Runde erstellen</button>' +
        '<div class="row"><input type="text" class="grow" id="iCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="iJoin">Beitreten</button></div><div id="iOffen"></div>';
    } else {
      h += '<p class="muted">Mit mehreren Geräten geht es nur auf dem edding-Server (edding.sytes.net).</p>';
    }
    h += '<button type="button" class="btn tonal big" id="iLokal">Auf einem Gerät spielen</button><p class="err" id="iErr">' + esc(msg || "") + "</p>";
    box.innerHTML = h;
    on("#iNew", function () { needName(function () { var c = lsJson("sz.cfg"); post(API, tok({ a: "create", cfg: c ? JSON.stringify(c) : null }), function (e, r) { if (e) { home(e); return; } enter(r); }); }); });
    on("#iJoin", function () { join(q("#iCode").value); });
    enterKey("#iCode", function () { join(q("#iCode").value); });
    if (w.OFFEN) { w.OFFEN.liste(q("#iOffen"), "schaetzrunde", offenJoin); }
    on("#iLokal", function () { Lokal.auf(); });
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
    code = r.code; key = r.key; lokal = false; ls("sz.game", code); v = null; chatId = 0; chat = []; lastNo = sig = ""; entwurf = { q: "", a: "", u: "", von: 0 };
    box.innerHTML = '<p class="muted">Verbinde …</p>'; poll();
  }
  function leave() { post(API, { a: "leave", code: code, key: key }, function () { home(); }); }
  function stop() { clearTimeout(timer); timer = 0; }
  function schaetzt() { return !!(v && v.status === "running" && v.phase === "frage" && q("#iW") && q("#gTop").getAttribute("data-no") === String(v.no)); }
  /* Beim Schätzen geht die getippte Zahl mit jeder Abfrage mit, dann ist sie nicht verloren, wenn die Zeit abläuft oder die Seite neu lädt */
  function paket(p) {
    p.code = code; p.key = key; p.c = chatId;
    if (schaetzt() && p.w === undefined) { p.no = v.no; p.w = q("#iW").value; }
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
  function anServer(params, cb) {
    var my = code;
    post(API, paket(params), function (e, r) {
      if (code !== my) { return; }
      if (e) { toastMsg(e); if (cb) { cb(e); } return; }
      update(r); if (cb) { cb(null, r); }
    });
  }
  function send(params, cb) { if (lokal) { Lokal.tu(params); } else { anServer(params, cb); } }
  function update(r) {
    if (v && r.ver < v.ver) { return; }                       // ältere Antwort, die später kam
    var k, no = r.status + (r.no || 0), neu = no !== lastNo, news = false, s, vor = v;
    if (r.chat) { for (k = 0; k < r.chat.length; k++) { if (r.chat[k].id > chatId) { chat.push(r.chat[k]); chatId = r.chat[k].id; news = true; } } }
    if (vor && vor.status !== "lobby" && r.status === "lobby") { chat = []; }
    s = no + "|" + r.ver + "|" + r.blk + "|" + (r.p || r.members).map(function (p) { return p.on ? 1 : 0; }).join("");
    var same = s === sig;
    v = r; sig = s; lastNo = no;
    endAt = r.left == null ? 0 : +new Date() + r.left * 1000;
    wach(r.status === "running");
    if (neu) { piep = 99; zu = false; if (vor || lokal) { ansage(vor); } }
    if (r.f && r.f.id && r.phase === "frage") { merk(r.f.id); }
    fragen(r);
    if (r.status === "lobby") { if (!same && !(!neu && typing())) { draw(); } else if (!same) { sig = ""; } }
    else if (!neu && r.phase === "frage") { patchFrage(); }
    else if (!neu && r.phase === "loesung") { if (!same) { patchLoesung(); } }
    else if (!same) { draw(); }
    if (news && r.status !== "lobby") { drawChat(); }
    uhr();
  }
  /* In der Lobby nichts neu zeichnen, während man in den Einstellungen tippt */
  function typing() { var a = d.activeElement; return a && box.contains(a) && a.id !== "iMsg" && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }
  function pname(i) { return v.p[i] ? v.p[i].name : "?"; }
  function redet() { return v.cfg.mode === "tisch" && v.cfg.voice && v.host; }
  function ansage(vor) {
    var no = v.no;
    if (v.phase === "frage") { ton("los"); if (!lokal) { vib(60); } if (redet()) { say(v.f.q); } }
    else if (v.phase === "loesung") {
      setTimeout(function () {
        if (!v || v.no !== no) { return; }
        var z = v.i >= 0 ? v.z[v.i] : null;
        ton(z && z.genau ? "sieg" : "punkt");
        if (redet()) { say("Die Lösung ist " + mitE(v.f.a, v.f.u) + "."); }
      }, ruhig() ? 0 : 1100);
    }
    else if (v.status === "done" && vor && vor.status === "running") {
      if (w.SND) { w.SND.end(lokal || sieger().some(function (p) { return p.pid === v.my; })); }
      if (redet() && sieger().length) { say(siegerText().replace(/&[^;]+;/g, " ")); }
    }
  }
  /* Uhr auf dem Gerät: läuft zwischen den Abfragen weiter; ist sie beim Schätzen abgelaufen, geht die Zahl sofort ab */
  function uhr() {
    var t = q("#iLeft"), s = (endAt - new Date()) / 1000;
    if (!v || !endAt) { return; }
    if (t) { t.innerHTML = fmt(s); t.className = "left" + (v.phase === "frage" && s <= 5 ? " eng" : ""); }
    if (v.phase !== "frage") { return; }
    if (s > 0 && s <= 5.05 && Math.ceil(s) < piep) { piep = Math.ceil(s); ton("tick"); }
    if (s <= 0 && !zu) {
      zu = true;
      if (lokal) { Lokal.um(); } else if (schaetzt() && zahl(q("#iW").value) !== null) { abgeben(true); } else { patchFrage(); poll(); }
    }
  }
  setInterval(uhr, 200);

  /* ---------- Einstellungen (Lobby und auf einem Gerät) ---------- */
  function cfgStandard() { var t = [], k; for (k in THEMEN) { if (THEMEN.hasOwnProperty(k)) { t.push(k); } } return { mode: "online", n: 10, secs: 30, joker: true, eigene: true, voice: true, themen: t }; }
  function anzahlText(c) {
    var n = 0, k;
    for (k in FRAGEN) { if (FRAGEN.hasOwnProperty(k) && c.themen.indexOf(FRAGEN[k][0]) >= 0) { n++; } }
    return n ? n + " Fragen in den gewählten Themen" : "Wähle mindestens ein Thema.";
  }
  function cfgHtml(c, geraet) {
    var h = '<div class="card">', k;
    if (!geraet) {
      h += '<label for="cMode">Spielart</label><select id="cMode">' + opt("online", c.mode, "Online – jeder an seinem Gerät, mit Chat") + opt("tisch", c.mode, "Am Tisch – jeder mit eigenem Gerät, ohne Chat") + "</select>";
    }
    h += '<div class="row nums"><label>Fragen<input type="number" id="cN" min="5" max="20" value="' + c.n + '"></label><label>Sekunden je Frage<input type="number" id="cS" min="15" max="90" value="' + c.secs + '"></label></div>' +
      check("cJ", c.joker, "Joker: jeder darf einmal seine Punkte verdoppeln") + (geraet ? "" : check("cE", c.eigene, "Eigene Fragen der Mitspieler"));
    if (!geraet && c.mode === "tisch") { h += check("cV", c.voice, "Laut vorlesen (auf meinem Gerät)"); }
    h += '<h3>Themen</h3><div class="sz-themen">';
    for (k in THEMEN) { if (THEMEN.hasOwnProperty(k)) { h += '<label class="ck"><input type="checkbox" data-thema="' + k + '"' + (c.themen.indexOf(k) >= 0 ? " checked" : "") + ">" + esc(THEMEN[k]) + "</label>"; } }
    return h + '</div><p class="muted" id="cInfo" style="margin:0">' + anzahlText(c) + "</p></div>";
  }
  /* save(neu) nach jeder Änderung; neu = es ändern sich andere Felder, also gleich neu zeichnen */
  function bindCfg(c, save) {
    function merken(neu) { ls("sz.cfg", JSON.stringify(c)); var e = q("#cInfo"); if (e) { e.innerHTML = anzahlText(c); } save(neu); }
    function num(id, k, lo, hi) { var e = q(id); if (e) { e.onchange = function () { var x = parseInt(e.value, 10); if (!isNaN(x)) { c[k] = Math.max(lo, Math.min(hi, x)); } e.value = c[k]; merken(false); }; } }
    function chk(id, k, neu) { var e = q(id); if (e) { e.onchange = function () { c[k] = !!e.checked; merken(neu); }; } }
    var m = q("#cMode");
    if (m) { m.onchange = function () { c.mode = m.value; merken(true); }; }
    num("#cN", "n", 5, 20); num("#cS", "secs", 15, 90); chk("#cJ", "joker"); chk("#cE", "eigene", true); chk("#cV", "voice");
    all("[data-thema]").forEach(function (e) {
      e.onchange = function () {
        var k = e.getAttribute("data-thema"), i = c.themen.indexOf(k);
        if (e.checked && i < 0) { c.themen.push(k); } if (!e.checked && i >= 0) { c.themen.splice(i, 1); }
        merken(false);
      };
    });
  }
  function cfgSummary(c) {
    var t = c.themen.map(function (k) { return THEMEN[k] || k; });
    return "<p><b>" + (c.mode === "online" ? "Online mit Chat" : "Am Tisch") + "</b> · " + c.n + " Fragen · " + c.secs + " s je Frage" + (c.joker ? " · mit Joker" : "") + "</p><p>" + esc(t.join(", ")) + "</p>";
  }
  /* neu zeichnen und wieder auf das Feld von eben gehen */
  function refocus(fn) { var a = d.activeElement, id = a && box.contains(a) && a.id; fn(); if (id && (a = d.getElementById(id))) { try { a.focus(); } catch (e) {} } }

  /* ---------- Eigene Fragen (Lobby und auf einem Gerät) ---------- */
  function eigenHtml(liste, namen) {
    var h = '<div class="card"><p class="muted">Zum Beispiel „Wie viele Schuhe hat Anna?“. ' + (namen ? "Jeder bis zu " + EIGENE + " Fragen. " : "Bis zu " + EIGENE + " Fragen. ") + "Wer die Frage stellt, setzt dabei aus und bekommt den Durchschnitt der anderen.</p>";
    liste.forEach(function (f, i) {
      h += '<div class="pl"><span class="nm">' + esc(f.q) + "<small" + (namen ? ' data-von="' + f.von + '"' : "") + ">" + (namen ? esc(namen[f.von]) : "Lösung: " + esc(mitE(f.a, f.u))) + '</small></span><button type="button" class="btn text mini" data-eweg="' + i + '" aria-label="Frage löschen: ' + esc(f.q) + '">✕</button></div>';
    });
    if (!namen && liste.length >= EIGENE) { return h + "</div>"; }
    if (namen) { h += '<label for="eV">Frage von</label><select id="eV">' + namen.map(function (n, i) { return opt(i, entwurf.von, n); }).join("") + "</select>"; }
    return h + '<label for="eQ">Frage</label><input type="text" id="eQ" maxlength="160" autocomplete="off" value="' + esc(entwurf.q) + '"><div class="row nums"><label>Lösung (Zahl)<input type="text" id="eA" inputmode="decimal" maxlength="20" autocomplete="off" value="' + esc(entwurf.a) +
      '"></label><label>Einheit (wenn nötig)<input type="text" id="eU" maxlength="20" autocomplete="off" placeholder="z. B. Paar" value="' + esc(entwurf.u) + '"></label></div><button type="button" class="btn tonal" id="eAdd">Frage hinzufügen</button></div>';
  }
  /* fertig(neue Frage | null, zu löschende Nummer) */
  function bindEigen(fertig) {
    [["#eQ", "q"], ["#eA", "a"], ["#eU", "u"], ["#eV", "von"]].forEach(function (x) { var e = q(x[0]); if (e) { e.oninput = e.onchange = function () { entwurf[x[1]] = x[1] === "von" ? +e.value : e.value; }; } });
    on("#eAdd", function () {
      var f = { q: trim(q("#eQ").value), a: zahl(q("#eA").value), u: trim(q("#eU").value), von: entwurf.von };
      if (!f.q) { toastMsg("Der Fragetext fehlt."); q("#eQ").focus(); return; }
      if (f.a === null) { toastMsg("Die Lösung muss eine Zahl sein."); q("#eA").focus(); return; }
      if (fertig(f, -1)) { entwurf = { q: "", a: "", u: "", von: f.von }; }
    });
    all("[data-eweg]").forEach(function (e) { e.onclick = function () { fertig(null, +e.getAttribute("data-eweg")); }; });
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
  function eigenSenden(l) {
    var t = l.map(function (f) { return [f.q, String(f.a).replace(".", ","), f.u]; });
    if (d.activeElement && d.activeElement.blur) { d.activeElement.blur(); }
    sig = ""; send({ a: "eigene", l: JSON.stringify(t) });
  }
  function drawLobby() {
    var c = v.cfg, h = "", i, m, n = v.members.length;
    h += '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + "</h3>" +
      '<p class="muted">Mitspieler öffnen die Schätzrunde, tippen auf „Beitreten“ und geben den Code ein – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="iQr"></span><button type="button" class="btn tonal" id="iCopy" style="margin-top:8px">Link kopieren</button></div><h3>Mitspieler (' + n + ")</h3>";
    for (i = 0; i < n; i++) {
      m = v.members[i];
      h += '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + blTag(m.pid) + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + (m.eig && v.eigen ? "<small>" + m.eig + (m.eig === 1 ? " eigene Frage" : " eigene Fragen") + "</small>" : "") + "</span>" + (m.host ? '<span class="sz-tg">Gastgeber</span>' : "") +
        (v.host && !m.host ? '<button type="button" class="btn text mini" data-kick="' + m.pid + '">entfernen</button>' : "") + dots(m.pid, m.name) + "</div>";
    }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    if (c.eigene) { h += "<h3>Eigene Fragen</h3>" + (v.eigen ? eigenHtml(v.eig) : '<p class="muted">Eigene Fragen gibt es nur, wenn keine Fremden mitspielen.</p>'); }
    h += "<h3>Einstellungen</h3>";
    if (!v.host) { h += '<div class="card">' + cfgSummary(c) + '<p class="muted" style="margin:0">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>"; }
    else { h += cfgHtml(c, false) + '<button type="button" class="btn big" id="iStart"' + (n < 2 ? " disabled" : "") + ">Spiel starten</button>" + (n < 2 ? '<p class="muted">Es braucht mindestens 2 Mitspieler.</p>' : ""); }
    box.innerHTML = h + '<p class="err" id="iErr"></p><button type="button" class="btn text" id="iLeave">Runde verlassen</button>';
    withQr(function () {
      try { var qr = w.qrcode(0, "M"); qr.addData(joinUrl()); qr.make(); var el = q("#iQr"); if (el) { el.innerHTML = '<img class="qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">'; } } catch (e) {}
    });
    on("#iCopy", function () { var u = joinUrl(); if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(function () { toastMsg("Link kopiert"); }, function () { w.prompt("Link:", u); }); } else { w.prompt("Link:", u); } });
    if (w.OFFEN) { w.OFFEN.bind(box, function (an) { send({ a: "offen", an: an }); }); }
    if (c.eigene && v.eigen) {
      bindEigen(function (f, weg) { var l = v.eig.slice(); if (f) { l.push(f); } else { l.splice(weg, 1); } eigenSenden(l); return true; });
    }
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
    on("#iStart", function () { save(function () { send({ a: "start", weg: wegStart(nc).join(",") }); }); });
  }

  /* ---------- Laufendes Spiel ----------
     Feste Bereiche: #gTop (Spiel), #gChat, #gSay (Eingabe), #gBot. Das Zahlenfeld und die Chat-Eingabe bleiben beim Abfragen stehen,
     damit die Bildschirmtastatur nicht zugeht. */
  function draw() {
    if (!v) { return; }
    if (v.status === "lobby") { drawLobby(); return; }
    if (!q("#gTop")) { box.innerHTML = '<div id="gTop"></div><div id="gChat"></div><div id="gSay"></div><div id="gBot"></div>'; box.onclick = klick; }
    var t = q("#gTop");
    t.setAttribute("data-no", v.no);
    t.innerHTML = { los: losHtml, gib: gibHtml, frage: frageHtml, loesung: loesungHtml, ende: endeHtml }[v.phase]();
    if (v.phase === "frage") { bindFrage(); }
    if (v.phase === "loesung") { strahlLegen(); patchLoesung(); }
    drawChat();
    q("#gBot").innerHTML = v.status === "running" ? (lokal ? '<button type="button" class="btn text" data-los="ende">Spiel abbrechen</button>' : '<button type="button" class="btn text" data-los="leave">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" data-los="ende">Spiel für alle beenden</button>' : "")) : "";
    w.scrollTo(0, 0);
    uhr();
  }
  function kopf(titel, sub, mitte) {
    return '<div class="phase' + (mitte ? " mitte" : v.phase === "frage" ? " fest" : "") + '"><div class="tx"><b>' + titel + "</b><span>" + sub + "</span></div>" + (v.left != null ? '<div class="left" id="iLeft">' + fmt(v.left) + "</div>" : "") + "</div>";
  }
  function frageText() { return "Frage " + v.r + " von " + v.n; }
  function thema() { return v.f.von != null ? "Frage von " + esc(pname(v.f.von)) : esc(THEMEN[v.f.t] || ""); }
  function losHtml() { return kopf("Gleich geht es los", v.n + " Fragen, " + v.cfg.secs + " Sekunden je Frage", true) + '<ul class="card sz-regeln"><li>Tippe deine Schätzung ein. Ändern geht, bis alle fertig sind.</li><li>Je näher dran, desto mehr Punkte. Genau getroffen gibt 5 extra.</li>' + (v.cfg.joker ? "<li>Der Joker verdoppelt einmal deine Punkte. Setz ihn, bevor du abgibst.</li>" : "") + "</ul>"; }
  function gibHtml() {
    return kopf(frageText(), thema(), false) + '<div class="card sz-gib"><p>Gerät an</p><p class="sz-wer">' + esc(pname(v.i)) + '</p><p class="muted">Die anderen schauen weg. Die Uhr läuft, sobald du auf „Los“ tippst.</p><button type="button" class="btn big" data-losgeht="1">Los</button></div>';
  }

  /* Schätzen */
  function setztAus() { return v.f.von != null && v.f.von === v.i; }
  function frageHtml() {
    var h = kopf(frageText(), thema() + (lokal ? " · " + esc(pname(v.i)) + " schätzt" : ""), false) + '<p class="sz-frage" role="heading" aria-level="2">' + esc(v.f.q) + "</p>";
    if (setztAus()) { return h + '<div class="card"><p style="margin:0">Das ist deine Frage. Du setzt aus und bekommst den Durchschnitt der anderen.</p></div><div id="iStand"></div>'; }
    return h + '<div class="sz-ein"><input type="text" id="iW" inputmode="decimal" maxlength="22" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Deine Schätzung' + (v.f.u ? " in " + esc(v.f.u) : "") + '" placeholder="?" value="' + (v.mein == null ? "" : esc(zeigZahl(v.mein, v.f.u))) + '">' +
      (v.f.u && v.f.u !== "Jahr" ? "<span>" + esc(v.f.u) + "</span>" : "") + '</div><p class="sz-vor" id="iVor" aria-live="polite"></p>' +
      (v.cfg.joker ? '<button type="button" class="btn tonal sz-joker" id="iJo"></button>' : "") + '<button type="button" class="btn big" id="iAb"></button><div id="iStand"></div>';
  }
  function abgegeben() { return v.fin.indexOf(v.i) >= 0; }
  function patchFrage() {
    var e = q("#iW"), b = q("#iAb"), j = q("#iJo"), p = q("#iVor"), s = q("#iStand"), x, da, n, h;
    if (e) {
      x = zahl(e.value); e.disabled = zu;
      p.className = "sz-vor" + (trim(e.value) && x === null ? " falsch" : "");
      h = !trim(e.value) ? (v.f.u === "Jahr" ? "Gib eine Jahreszahl ein." : "Gib eine Zahl ein.") : x === null ? "Bitte nur eine Zahl, zum Beispiel 1500 oder 2,5." : abgegeben() && x === v.mein ? "Abgegeben: " + esc(mitE(x, v.f.u)) + (lokal ? "" : " (noch änderbar)") : esc(mitE(x, v.f.u));
      if (p.innerHTML !== h) { p.innerHTML = h; }
      b.disabled = zu || x === null || (abgegeben() && x === v.mein);
      b.innerHTML = abgegeben() ? (x === v.mein || x === null ? "Abgegeben" : "Schätzung ändern") : "Schätzung abgeben";
      if (j) {
        j.setAttribute("aria-pressed", v.joker === "an" ? "true" : "false"); j.disabled = zu || abgegeben() || v.joker === "weg";
        j.innerHTML = v.joker === "an" ? "Joker gesetzt: doppelte Punkte" : v.joker === "weg" ? "Joker schon benutzt" : "Joker setzen: doppelte Punkte";
      }
    }
    if (lokal) { return; }
    da = v.p.map(function (y, i) { return i; }).filter(function (i) { return v.p[i].on && i !== v.f.von; });
    n = da.filter(function (i) { return v.fin.indexOf(i) >= 0; }).length;
    h = '<p class="muted sz-mitte">' + n + " von " + da.length + ' fertig</p><div class="sz-namen">' + da.map(function (i) { return "<span" + (v.fin.indexOf(i) >= 0 ? ' class="ja"' : "") + ">" + (v.fin.indexOf(i) >= 0 ? "✓ " : "") + esc(v.p[i].name) + "</span>"; }).join("") + "</div>";
    if (s.getAttribute("data-h") !== h) { s.setAttribute("data-h", h); s.innerHTML = h; }
  }
  function abgeben(um) {
    var e = q("#iW"), x = e ? zahl(e.value) : null;
    if (x === null) { patchFrage(); return; }
    if (!um && !lokal && "ontouchstart" in w) { e.blur(); }
    send({ a: "schaetz", no: v.no, w: e.value });
  }
  function bindFrage() {
    var e = q("#iW");
    if (e) {
      e.oninput = patchFrage;
      e.onkeydown = function (ev) { if ((ev || w.event).keyCode === 13 && !q("#iAb").disabled) { abgeben(); } };
      on("#iAb", function () { abgeben(); });
      on("#iJo", function () { send({ a: "joker", no: v.no, an: v.joker === "an" ? 0 : 1 }); });
      try { e.focus(); } catch (x) {}
    }
    patchFrage();
  }

  /* Lösung mit Zahlenstrahl */
  function quelle(f) { return f.l ? '<a href="' + esc(f.l) + '" target="_blank" rel="noopener noreferrer">' + esc(f.s) + "</a>" : ""; }
  function wertung() {          // Schätzer nach Punkten und Abstand, zuletzt wer nichts abgegeben hat
    var l = [], i;
    for (i = 0; i < v.p.length; i++) { if (v.z[i]) { l.push({ i: i, z: v.z[i], w: v.w[i] }); } }
    return l.sort(function (a, b) { var x = a.z.d == null ? (a.z.aus ? 1e16 : 1e17) : a.z.d, y = b.z.d == null ? (b.z.aus ? 1e16 : 1e17) : b.z.d; return x - y || a.i - b.i; });
  }
  function loesungHtml() {
    var f = v.f, h = kopf(frageText(), thema(), false) + '<p class="sz-frage klein" role="heading" aria-level="2">' + esc(f.q) + '</p><div id="iErg"' + (ruhig() ? "" : ' class="sz-neu"') + '><div id="iStrahl" class="sz-strahl" aria-hidden="true"></div><div class="sz-spaet"><p class="sz-loes">' + esc(mitE(f.a, f.u)) + "</p>" +
      (f.e || f.l ? '<p class="sz-mitte">' + esc(f.e) + (f.l ? ' <span class="muted">Quelle: ' + quelle(f) + "</span>" : "") + "</p>" : "");
    wertung().forEach(function (x) {
      var p = v.p[x.i], u = x.z.aus ? "hat die Frage gestellt, Durchschnitt" : x.z.d == null ? "nichts abgegeben" : esc(mitE(x.w, f.u)) + ", " + esc(daneben(x.z.d, f.u));
      h += '<div class="pl"><span class="nm">' + esc(p.name) + (!lokal && x.i === v.i ? " (du)" : "") + "<small>" + u + "</small></span>" + (x.z.x2 ? '<span class="sz-tg">Joker ×2</span>' : "") + '<span class="sz-tg' + (x.z.pts ? " p" : "") + '">+' + x.z.pts + "</span></div>";
    });
    return h + '<div id="iBer"></div><h3>Zwischenstand</h3>' + rang() + "</div></div>";
  }
  function patchLoesung() {
    var e = q("#iBer"), da = v.bereit.indexOf(v.i) >= 0, n = v.p.filter(function (p) { return p.on; }).length, h, t = v.r >= v.n ? "Zum Ergebnis" : "Nächste Frage";
    if (!e) { return; }
    h = lokal ? '<button type="button" class="btn big" data-wei="1">' + t + "</button>" : (da ? '<p class="muted sz-mitte">Warte auf die anderen (' + v.bereit.length + " von " + n + " bereit) …</p>" : '<button type="button" class="btn big" data-ber="1">' + t + "</button>") + (v.host ? '<button type="button" class="btn text" data-wei="1">Für alle weiter</button>' : "");
    if (e.getAttribute("data-h") !== h) { e.setAttribute("data-h", h); e.innerHTML = h; }
  }
  /* Achse: gleichmäßig, solange die Zahlen beieinander liegen. Gibt es weite Ausreißer, wird sie von der Lösung nach außen hin gestaucht, sonst klebte alles an einem Rand. */
  function achse(werte, a) {
    var ab = werte.map(function (x) { return Math.abs(x - a); }).filter(function (x) { return x > 0; }).sort(function (x, y) { return x - y; }), c = ab.length ? ab[Math.floor((ab.length - 1) / 2)] : 1, eng = ab.length > 0 && ab[ab.length - 1] > 25 * c;
    function f(x) { x -= a; return eng ? (x < 0 ? -1 : 1) * Math.log(1 + Math.abs(x) / c) : x; }
    var alle = werte.concat([a]).map(f), l = Math.min.apply(null, alle), s = Math.max.apply(null, alle) - l;
    return { x: function (y) { return s ? 0.06 + 0.88 * (f(y) - l) / s : 0.5; }, eng: eng };
  }
  function strahlLegen() {
    var el = q("#iStrahl"), f = v.f, l, ax, W, zeilen = [], hoehe, h = "", chips;
    if (!el) { return; }
    l = wertung().filter(function (x) { return x.z.d != null; });
    if (!l.length) { el.style.display = "none"; return; }
    ax = achse(l.map(function (x) { return x.w; }), f.a);
    l.forEach(function (x) { x.x = ax.x(x.w); });
    l.sort(function (a, b) { return a.x - b.x; });
    l.forEach(function (x) { h += '<span class="sz-chip' + (!lokal && x.i === v.i ? " ich" : "") + '">' + esc(v.p[x.i].name) + "</span>"; });
    el.innerHTML = h; W = el.clientWidth; chips = [].slice.call(el.children); h = "";
    l.forEach(function (x, k) {
      var c = chips[k], b = c.offsetWidth, li = Math.max(0, Math.min(W - b, x.x * W - b / 2)), z = 0;
      while (zeilen[z] != null && zeilen[z] > li - 4) { z++; }
      zeilen[z] = li + b; x.li = li; x.ze = z;
    });
    hoehe = zeilen.length * 30 + 16;
    l.forEach(function (x, k) {
      var c = chips[k], o = (zeilen.length - 1 - x.ze) * 30;
      c.style.left = x.li + "px"; c.style.top = o + "px"; c.style.visibility = "visible";
      h += '<i class="sz-stiel" style="left:' + (x.x * W - 1) + "px;top:" + (o + 24) + "px;height:" + (hoehe - o - 24) + 'px"></i><i class="sz-punkt" style="left:' + (x.x * W - 5) + "px;top:" + (hoehe - 5) + 'px"></i>';
    });
    l = d.createElement("div");
    l.innerHTML = h + '<i class="sz-achse" style="top:' + (hoehe - 1) + 'px"></i><i class="sz-ziel" style="left:' + (ax.x(f.a) * W - 2) + "px;height:" + (hoehe + 14) + 'px"><b></b></i>';
    el.appendChild(l);
    el.style.height = hoehe + 46 + "px";
    /* das Schild der Lösung unter der Achse, am Rand nach innen geschoben */
    l = el.querySelector(".sz-ziel b"); l.innerHTML = esc(mitE(f.a, f.u));
    l.style.left = Math.max(-ax.x(f.a) * W + 2, Math.min(W - ax.x(f.a) * W - l.offsetWidth + 2, -l.offsetWidth / 2 + 2)) + "px";
    if (ax.eng) { l = d.createElement("p"); l.className = "muted sz-eng"; l.innerHTML = "Weit auseinander, Achse gestaucht"; el.appendChild(l); el.style.height = hoehe + 66 + "px"; }
  }

  /* Rangliste und Ende */
  function rang() {
    var a = v.p.map(function (p, i) { return { p: p, i: i }; }).sort(function (x, y) { return y.p.sum - x.p.sum || x.i - y.i; }), platz = 0, h = "";
    a.forEach(function (x, n) {
      if (!n || x.p.sum !== a[n - 1].p.sum) { platz = n + 1; }
      h += '<div class="pl"><span class="nm">' + platz + ". " + esc(x.p.name) + (!lokal && x.i === v.i ? " (du)" : "") + (x.p.weg ? ' <span class="muted">(gegangen)</span>' : "") + blTag(x.p.pid) + (v.phase === "ende" && x.p.genau ? "<small>" + x.p.genau + "-mal genau getroffen</small>" : "") + "</span>" +
        '<span class="sz-tg">' + pkt(x.p.sum) + "</span>" + dots(x.p.pid, x.p.name) + "</div>";
    });
    return h;
  }
  function sieger() { var m = 0; v.p.forEach(function (p) { if (!p.weg) { m = Math.max(m, p.sum); } }); return v.p.filter(function (p) { return m && !p.weg && p.sum === m; }); }
  function siegerText() { var s = sieger().map(function (p) { return esc(p.name); }); return !s.length ? "Das Spiel ist vorbei" : (s.length > 1 ? s.slice(0, -1).join(", ") + " und " + s[s.length - 1] + " haben" : s[0] + " hat") + " gewonnen!"; }
  function endeHtml() {
    var h = kopf(siegerText(), esc(v.grund), true) + rang(), b = v.nah, f;
    if (b && (f = v.fr[b.r - 1])) { h += '<div class="card"><h3 style="margin-top:0">Beste Schätzung</h3><p style="margin:0">' + esc(b.name) + ": " + esc(mitE(b.w, f.u)) + ", " + esc(daneben(Math.abs(+(b.w - f.a).toFixed(6)), f.u)) + '.<br><span class="muted">' + esc(f.q) + "</span></p></div>"; }
    h += v.host ? '<button type="button" class="btn big" data-los="again">Neues Spiel mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") kann ein neues Spiel starten.</p>";
    h += lokal ? '<button type="button" class="btn tonal big" data-los="setup">Einstellungen</button>' : '<button type="button" class="btn tonal big" data-los="home">Runde verlassen</button>';
    if (v.fr.length) {
      h += '<h3>Alle Lösungen</h3><div class="card">' + v.fr.map(function (x) { return '<div class="sz-alle"><span>' + esc(x.q) + "</span><b>" + esc(mitE(x.a, x.u)) + "</b>" + (x.l ? '<span class="muted">Quelle: ' + quelle(x) + "</span>" : x.von != null ? '<span class="muted">Frage von ' + esc(pname(x.von)) + "</span>" : "") + "</div>"; }).join("") + "</div>";
    }
    return h;
  }
  function klick(ev) {
    var t = closestAttr(ev, "data-bl"), a, m;
    if (t) { blToggle(t.getAttribute("data-bl")); return; }
    if ((t = closestAttr(ev, "data-auf"))) { m = chat[+t.getAttribute("data-auf")]; m.auf = !m.auf; drawChat(true); return; }
    if (closestAttr(ev, "data-losgeht")) { send({ a: "losgeht", no: v.no }); return; }
    if (closestAttr(ev, "data-ber")) { send({ a: "bereit", no: v.no }); return; }
    if (closestAttr(ev, "data-wei")) { send({ a: "weiter", no: v.no }); return; }
    if ((t = closestAttr(ev, "data-los"))) {
      a = t.getAttribute("data-los");
      if (a === "again" || a === "setup") { send({ a: a }); }
      else if (a === "home") { leave(); }
      else if (a === "leave" && w.confirm("Runde verlassen? Du kannst dann nicht mehr zurück.")) { leave(); }
      else if (a === "ende" && w.confirm(lokal ? "Spiel abbrechen?" : "Spiel für alle beenden?")) { send({ a: lokal ? "setup" : "ende" }); }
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


  /* ---------- Ein Gerät zum Herumreichen, ohne Server ----------
     Regeln wie in schaetzrunde.php. S liegt in „sz.lokal“: names, eig (eigene Fragen {von, q, a, u}) und das laufende Spiel.
     Phasen: gib (Gerät an den Nächsten) -> frage -> gib … -> loesung -> gib … -> ende. Nach dem Neuladen läuft die Uhr weiter. */
  function werten(w1, a, schaetzer, leute, joker, von) {       // gleich wie sz_punkte
    var dd = {}, z = {}, s = 0;
    schaetzer.forEach(function (i) { if (w1[i] != null) { dd[i] = +Math.abs(w1[i] - a).toFixed(6); } });
    schaetzer.forEach(function (i) {
      var platz = 0, k;
      z[i] = { d: dd[i] == null ? null : dd[i], pts: 0, genau: false, x2: joker.indexOf(i) >= 0, aus: false };
      if (dd[i] == null) { return; }
      for (k in dd) { if (dd.hasOwnProperty(k) && dd[k] < dd[i]) { platz++; } }
      z[i].pts = leute === 2 && platz ? 0 : PLATZ[platz] || 0;
      if (dd[i] === 0) { z[i].pts += GENAU; z[i].genau = true; }
      if (z[i].x2) { z[i].pts *= 2; }
      s += z[i].pts;
    });
    if (von != null) { z[von] = { d: null, pts: schaetzer.length ? Math.round(s / schaetzer.length) : 0, genau: false, x2: false, aus: true }; }
    return z;
  }
  var Lokal = (function () {
    var S = null, ver = 0;
    function save() { ls("sz.lokal", JSON.stringify(S)); }
    function f() { return S.fr[S.r - 1]; }
    function namen() { return S.names.map(function (n, i) { return trim(n) || "Spieler " + (i + 1); }); }
    function sicht() {
      var x = S.r && S.phase !== "ende" ? f() : null, jo = S.d >= 0 ? S.p[S.d].joker : 0;
      return { ver: ++ver, status: S.phase === "ende" ? "done" : "running", phase: S.phase, no: S.no, host: true, cfg: { mode: "geraet", secs: S.c.secs, joker: S.c.joker }, i: S.d, r: S.r, n: S.fr.length, left: S.phase === "frage" ? Math.max(0, (S.until - new Date()) / 1000) : null, bereit: [], fin: [],
        p: S.p.map(function (p, i) { return { name: p.name, sum: p.sum, genau: p.genau, plus: S.z && S.z[i] ? S.z[i].pts : 0, weg: false, on: true }; }), f: x, mein: S.d >= 0 ? S.w[S.d] : null, joker: jo === S.r ? "an" : jo ? "weg" : "frei",
        w: S.w, z: S.z, nah: S.nah, grund: "", fr: S.fr };
    }
    function zeig() { save(); update(sicht()); }
    function phase(p) { S.phase = p; S.no++; }
    function start() {
      var c = S.c, n = namen(), eig, neu = [], alt = [], weg, k;
      if (n.length < 2) { err("Es braucht mindestens 2 Mitspieler."); return; }
      eig = shuffle(S.eig.slice()).slice(0, c.n).map(function (x) { return { id: "", t: "", q: x.q, a: x.a, u: x.u, e: "", s: "", l: "", von: x.von }; });
      weg = wegStart(c);
      for (k in FRAGEN) { if (FRAGEN.hasOwnProperty(k) && c.themen.indexOf(FRAGEN[k][0]) >= 0) { (weg.indexOf(k) >= 0 ? alt : neu).push(k); } }
      k = shuffle(neu).concat(shuffle(alt)).slice(0, c.n - eig.length);
      if (!k.length && !eig.length) { err("Wähle mindestens ein Thema."); return; }
      S.fr = shuffle(eig.concat(k.map(function (id) { var x = FRAGEN[id]; return { id: id, t: x[0], q: x[1], a: x[2], u: x[3], e: x[4], s: x[5], l: x[6], von: null }; })));
      S.p = n.map(function (x) { return { name: x, sum: 0, genau: 0, joker: 0 }; }); S.eig = []; S.r = 0; S.nah = null; S.no = S.no || 0;
      frageNeu(); zeig();
    }
    function frageNeu() {
      var i, n = S.p.length;
      S.r++; S.w = []; S.z = null; S.reihe = [];
      for (i = 0; i < n; i++) { S.w.push(null); if ((i + S.r - 1) % n !== f().von) { S.reihe.push((i + S.r - 1) % n); } }     // jedes Mal fängt ein anderer an
      naechster();
    }
    function naechster() { if (S.reihe.length) { S.d = S.reihe.shift(); phase("gib"); } else { S.d = -1; loesen(); } }
    function loesen() {
      var x = f(), sch = S.p.map(function (p, i) { return i; }).filter(function (i) { return i !== x.von; });
      S.z = werten(S.w, x.a, sch, S.p.length, sch.filter(function (i) { return S.p[i].joker === S.r; }), x.von);
      S.p.forEach(function (p, i) {
        var z = S.z[i], y;
        p.sum += z.pts; if (z.genau) { p.genau++; }
        if (z.d != null && x.von == null && x.u !== "Jahr" && x.a) { y = z.d / Math.abs(x.a); if (!S.nah || y < S.nah.x) { S.nah = { x: y, name: p.name, w: S.w[i], r: S.r }; } }
      });
      phase("loesung");
    }
    function tu(p) {
      if (p.a === "again") { start(); return; }
      if (p.a === "setup") { S.phase = "setup"; save(); setup(); return; }
      if (p.no !== S.no) { return; }
      if (p.a === "losgeht" && S.phase === "gib") { S.until = +new Date() + S.c.secs * 1000; phase("frage"); }
      else if (p.a === "schaetz" && S.phase === "frage") { S.w[S.d] = zahl(p.w); naechster(); }
      else if (p.a === "joker" && S.phase === "frage" && (!S.p[S.d].joker || S.p[S.d].joker === S.r)) { S.p[S.d].joker = p.an ? S.r : 0; }
      else if (p.a === "weiter" && S.phase === "loesung") { if (S.r >= S.fr.length) { phase("ende"); } else { frageNeu(); } }
      zeig();
    }
    function um() { var e = q("#iW"); if (S && S.phase === "frage") { S.w[S.d] = e ? zahl(e.value) : null; naechster(); zeig(); } }
    /* Namen an den eigenen Fragen nachziehen, ohne die Felder neu zu zeichnen: sonst ginge ein Tipp ins nächste Feld verloren */
    function namenZeigen() {
      var n = namen(), o = q("#eV").options, i;
      for (i = 0; i < o.length; i++) { o[i].text = n[i]; }
      all("[data-von]").forEach(function (e) { e.innerHTML = esc(n[+e.getAttribute("data-von")]); });
    }
    function setup() {
      v = null; wach(false); box.onclick = null; sig = lastNo = "";
      entwurf.von = Math.min(entwurf.von, S.names.length - 1);
      box.innerHTML = '<h2>Auf einem Gerät</h2><p class="muted">Ihr reicht das Gerät herum, jeder schätzt verdeckt. Geht auch ohne Internet.</p><h3>Mitspieler (' + S.names.length + ')</h3>' + S.names.map(function (n, i) {
        return '<div class="row"><input type="text" class="grow" data-name="' + i + '" id="sN' + i + '" maxlength="15" autocomplete="off" placeholder="Spieler ' + (i + 1) + '" aria-label="Name von Spieler ' + (i + 1) + '" value="' + esc(n) + '" style="width:60%;margin:0 3px 6px">' + (S.names.length > 2 ? '<button type="button" class="btn text mini" data-nweg="' + i + '" aria-label="Spieler ' + (i + 1) + ' entfernen">✕</button>' : "") + "</div>";
      }).join("") + (S.names.length < MAX ? '<button type="button" class="btn tonal" id="sPlus">Mitspieler hinzufügen</button>' : "") + "<h3>Eigene Fragen</h3>" + eigenHtml(S.eig, namen()) + "<h3>Einstellungen</h3>" + cfgHtml(S.c, true) +
        '<p class="err" id="iErr"></p><button type="button" class="btn big" id="sStart">Spiel starten</button><button type="button" class="btn text" id="sBack">Zurück</button>';
      all("[data-name]").forEach(function (e) { e.oninput = function () { S.names[+e.getAttribute("data-name")] = e.value; save(); namenZeigen(); }; });
      all("[data-nweg]").forEach(function (e) {
        e.onclick = function () {
          var i = +e.getAttribute("data-nweg");
          S.names.splice(i, 1); S.eig = S.eig.filter(function (x) { return x.von !== i; }); S.eig.forEach(function (x) { if (x.von > i) { x.von--; } }); save(); setup();
        };
      });
      on("#sPlus", function () { S.names.push(""); save(); setup(); q("#sN" + (S.names.length - 1)).focus(); });
      bindEigen(function (x, weg) {
        if (x && S.eig.filter(function (y) { return y.von === x.von; }).length >= EIGENE) { toastMsg("Höchstens " + EIGENE + " Fragen je Person."); return false; }
        if (x) { S.eig.push(x); } else { S.eig.splice(weg, 1); }
        save(); setTimeout(setup, 0); return true;
      });
      bindCfg(S.c, function () { save(); });
      on("#sStart", start); on("#sBack", function () { home(); });
    }
    function auf() {
      stop(); code = key = ""; ls("sz.game", null); lokal = true; v = null; sig = lastNo = ""; entwurf = { q: "", a: "", u: "", von: 0 };
      S = lsJson("sz.lokal");
      if (!S || !(S.names instanceof Array) || !(S.eig instanceof Array) || !S.c) { S = { names: ["", ""], eig: [], phase: "setup", no: 0, c: cfgLesen() }; }
      if (S.phase === "setup" || S.phase === "ende") { S.phase = "setup"; setup(); return; }
      zeig();
    }
    return { auf: auf, tu: tu, um: um, st: function () { return S; } };
  })();
  function cfgLesen() { var c = lsJson("sz.cfg"), s = cfgStandard(), k; if (c && c.themen instanceof Array) { for (k in s) { if (s.hasOwnProperty(k) && c[k] != null) { s[k] = c[k]; } } } return s; }

  /* ---------- Los ---------- */
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), alt = ls("sz.game");
    if (m && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    if (!server) { home(); return; }
    if (m) { home(); if (alt === m[1].toUpperCase()) { joinGo(alt, false); } else { join(m[1]); } return; }
    function normal(msg) {
      if (!alt) { home(msg); return; }
      box.innerHTML = '<p class="muted">Verbinde …</p>';
      post(API, tok({ a: "enter", code: alt }), function (e, r) { if (e) { home(e); return; } enter(r); });
    }
    if (!w.OFFEN || !w.OFFEN.start("schaetzrunde", offenJoin, normal)) { normal(); }
  })();
  if (typeof onLeave === "function") { onLeave(stop); }
  d.addEventListener("visibilitychange", function () { if (!d.hidden) { if (code) { poll(); } if (will) { wach(true); } } });
  var breite = w.innerWidth;                                  // auf dem Handy meldet schon die Adressleiste eine neue Größe
  w.addEventListener("resize", function () { if (w.innerWidth === breite) { return; } breite = w.innerWidth; if (v && v.phase === "loesung" && q("#iStrahl")) { q("#iErg").className = ""; q("#iStrahl").innerHTML = ""; strahlLegen(); } });
  w.__sz = { view: function () { return v; }, lokal: function () { return Lokal.st(); }, zahl: zahl, zeig: zeigZahl, werten: werten, um: function (ms) { Lokal.st().until = endAt = +new Date() + ms; } };
})(window, document);
