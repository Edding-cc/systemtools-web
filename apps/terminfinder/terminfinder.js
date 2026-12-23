/* edding – Terminfinder. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/terminfinder/terminfinder.js). Braucht design.js, common.js ($) und
   assets/nacl-fast.min.js (TweetNaCl 1.0.3, unverändert).

   Terminabstimmung ohne Konto über /api/termin.php. Titel, Ort, Notiz, Namen und Kommentare verschlüsselt der Browser (nacl.secretbox),
   der Server bekommt nur Termine, Frist und Kreuze im Klartext. Die Adresse trägt alles hinter dem #, das schickt kein Browser mit:
     #KENNUNG.SCHLÜSSEL             Link für Teilnehmer
     #KENNUNG.SCHLÜSSEL.VERWALTUNG  geheimer Link für den, der die Umfrage angelegt hat (wird sofort aus der Adresszeile genommen)
   crypto.subtle geht hier nicht: es fehlt auf http://192.168.0.3 (kein sicherer Kontext) und im IE11 in dieser Form.
   localStorage „tf.polls“: eigene und besuchte Umfragen [{id, k, a, e, t, x}] (Schlüssel, Verwaltung, Antwort, Titel, Löschdatum). */
(function (w, d) {
  "use strict";
  var API = "/api/termin.php", PUBLIC = "https://edding.sytes.net", MAX = 40, AHEAD = 366, KEEP = 14;
  var WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var MO = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  var LEN = [[0, "ohne Angabe"], [30, "30 Minuten"], [60, "1 Stunde"], [90, "1,5 Stunden"], [120, "2 Stunden"], [180, "3 Stunden"], [240, "4 Stunden"], [300, "5 Stunden"], [360, "6 Stunden"], [480, "8 Stunden"]];
  var SICHT = [["alle", "Alle mit dem Link, sofort"], ["frist", "Bis zur Frist nur ich, danach alle"], ["ich", "Nur ich"]];
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest), nacl = w.nacl;
  var box = $("#tf"), cur = null, v = null, info = null, timer = 0, busy = false, turn = 0, form = null, voteOpen = false, touched = false, picks = [], edit = "", mem = [];

  /* ---------- Hilfen ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function trim(s) { return String(s == null ? "" : s).replace(/^\s+|\s+$/g, ""); }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function q(sel) { return box.querySelector(sel); }
  function on(sel, fn) { var e = q(sel); if (e) { e.onclick = fn; } }
  function val(sel) { var e = q(sel); return e ? trim(e.value) : ""; }
  function err(msg, sel) { var e = q(sel || "#tfErr"); if (e) { e.textContent = msg || ""; } else if (msg) { toastMsg(msg); } }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }
  function attr(e, name) { var t = e.target || e.srcElement; while (t && t !== box) { if (t.getAttribute && t.getAttribute(name) != null) { return t; } t = t.parentNode; } return null; }
  function opts(list, sel) { var h = "", i; for (i = 0; i < list.length; i++) { h += '<option value="' + list[i][0] + '"' + (String(list[i][0]) === String(sel) ? " selected" : "") + ">" + esc(list[i][1]) + "</option>"; } return h; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function post(a, params, cb) {
    var x = new XMLHttpRequest(), body = [], k;
    for (k in params) { if (Object.prototype.hasOwnProperty.call(params, k) && params[k] != null) { body.push(k + "=" + encodeURIComponent(params[k])); } }
    x.open("POST", API + "?a=" + a, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 12000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var data = null;
      try { data = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && data) { cb(null, data, 200); }
      else { cb((data && data.error) || (x.status === 429 ? "Zu viele Anfragen, bitte kurz warten." : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status); }
    };
    x.send(body.join("&"));
  }

  /* ---------- Verschlüsselung ---------- */
  function utf8(s) { var b = unescape(encodeURIComponent(s)), a = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) { a[i] = b.charCodeAt(i); } return a; }
  function bin(a) { var s = "", i; for (i = 0; i < a.length; i++) { s += String.fromCharCode(a[i]); } return s; }
  function secret() { return w.btoa(bin(nacl.randomBytes(16))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function boxKey(k) { return nacl.hash(utf8("terminfinder:" + k)).subarray(0, 32); }
  function seal(obj, k) {
    var n = nacl.randomBytes(24), c = nacl.secretbox(utf8(JSON.stringify(obj)), n, boxKey(k));
    return w.btoa(bin(n) + bin(c));
  }
  function open(b64, k) {
    try {
      var s = w.atob(b64), a = new Uint8Array(s.length), i, m;
      for (i = 0; i < s.length; i++) { a[i] = s.charCodeAt(i); }
      m = nacl.secretbox.open(a.subarray(24), a.subarray(0, 24), boxKey(k));
      return m ? JSON.parse(decodeURIComponent(escape(bin(m)))) : null;
    } catch (e) { return null; }
  }

  /* ---------- Gemerkte Umfragen (nur in diesem Browser) ---------- */
  function polls() {
    var a = mem, now = Date.now() / 1000;
    try { a = JSON.parse(w.localStorage.getItem("tf.polls")) || mem; } catch (e) {}
    return Array.isArray(a) ? a.filter(function (p) { return p && p.id && p.k && (!p.x || p.x > now); }) : [];
  }
  function savePolls(a) { mem = a; try { if (a.length) { w.localStorage.setItem("tf.polls", JSON.stringify(a)); } else { w.localStorage.removeItem("tf.polls"); } } catch (e) {} }
  function known(id) { var a = polls(), i; for (i = 0; i < a.length; i++) { if (a[i].id === id) { return a[i]; } } return null; }
  function remember(p) { var a = polls().filter(function (o) { return o.id !== p.id; }); a.unshift(p); savePolls(a.slice(0, 100)); }
  function forget(id) { savePolls(polls().filter(function (o) { return o.id !== id; })); }

  /* ---------- Datum: Tage als "2026-12-24", Uhrzeiten als "18:00", beides ohne Zeitzone ---------- */
  function iso(dt) { return dt.getFullYear() + "-" + p2(dt.getMonth() + 1) + "-" + p2(dt.getDate()); }
  function day(s) { return new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12); }
  function addDays(dt, n) { return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n, 12); }
  function fDay(dt) { return WD[dt.getDay()] + ", " + p2(dt.getDate()) + "." + p2(dt.getMonth() + 1) + "." + dt.getFullYear(); }
  function fStamp(ts) { var t = new Date(ts * 1000); return fDay(t) + ", " + p2(t.getHours()) + ":" + p2(t.getMinutes()) + " Uhr"; }
  function parseTime(s) {
    var m = /^(\d{1,2})(?:[:.h ]?(\d{2}))?(?:\s*uhr)?$/i.exec(trim(s));
    return m && +m[1] < 24 && +(m[2] || 0) < 60 ? p2(+m[1]) + ":" + (m[2] || "00") : "";
  }
  function parseDay(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s), g = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(s), dt;
    if (!m && !g) { return null; }
    dt = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(+g[3], +g[2] - 1, +g[1], 12);
    return dt.getDate() === +(m ? m[3] : g[1]) ? dt : null;
  }
  /* Beginn und Ende als Date in UTC gerechnet, damit die Zeitumstellung des Geräts nichts verschiebt */
  function span(o) {
    var y = +o.d.slice(0, 4), m = +o.d.slice(5, 7) - 1, t = +o.d.slice(8, 10);
    if (!o.t) { return [new Date(Date.UTC(y, m, t)), new Date(Date.UTC(y, m, t + 1))]; }
    var a = Date.UTC(y, m, t, +o.t.slice(0, 2), +o.t.slice(3, 5));
    return [new Date(a), new Date(a + ((info && info.len) || 60) * 60000)];
  }
  function fOpt(o) {
    if (!o.t) { return fDay(day(o.d)); }
    var e = span(o)[1];
    return fDay(day(o.d)) + ", " + o.t + (info && info.len ? " bis " + p2(e.getUTCHours()) + ":" + p2(e.getUTCMinutes()) : "") + " Uhr";
  }
  /* Datums- und Zeitfeld; der IE11 kennt type=date nicht und zeigt ein Textfeld, dort gilt TT.MM.JJJJ */
  function native(type) { var e = d.createElement("input"); e.setAttribute("type", type); return e.type === type; }
  function setStamp(dt, time) { var a = q("#tfUd"), b = q("#tfUt"); if (a) { a.value = native("date") ? iso(dt) : p2(dt.getDate()) + "." + p2(dt.getMonth() + 1) + "." + dt.getFullYear(); b.value = time; } }
  function getStamp() {
    var dt = parseDay(val("#tfUd")), t = parseTime(val("#tfUt"));
    return dt && t ? Math.floor(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), +t.slice(0, 2), +t.slice(3, 5)).getTime() / 1000) : 0;
  }
  function stampHtml() {
    return '<div class="two"><div><label class="fld" for="tfUd">Tag</label><input type="date" id="tfUd" placeholder="TT.MM.JJJJ"></div>' +
      '<div><label class="fld" for="tfUt">Uhrzeit</label><input type="time" id="tfUt" placeholder="HH:MM"></div></div>';
  }

  /* ---------- Aussehen ---------- */
  var CSS = ".tf h2{font-size:21px;margin:12px 0 4px;text-transform:none!important;overflow-wrap:anywhere;word-wrap:break-word}.tf h3{font-size:16px;margin:0 0 8px}.tf p{margin:0 0 8px}.tf .muted{font-size:14px}" +
    ".tf .card{margin:0 0 12px}.tf .btn{min-height:44px}.tf .big{display:block;width:100%;min-height:52px;font-size:17px;margin:0 0 8px}" +
    ".tf .row{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;margin:0 -4px}.tf .row>*{margin:0 4px 8px}" +
    ".tf input[type=text],.tf input[type=date],.tf input[type=time],.tf select,.tf textarea{display:block;width:100%;box-sizing:border-box;margin:0;padding:10px 12px;min-height:44px;font:inherit;font-size:16px;border-radius:12px;-webkit-appearance:none;appearance:none}" +
    ".tf select{-webkit-appearance:menulist;appearance:auto}.tf textarea{min-height:76px;resize:vertical}.tf .fld{margin-top:12px}" +
    ".tf .two{display:-ms-flexbox;display:flex;margin:0 -4px}.tf .two>div{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;margin:0 4px}" +
    ".tf .note{white-space:pre-wrap;overflow-wrap:anywhere;word-wrap:break-word}.tf .err{min-height:0;margin:8px 0;font-size:15px}.tf .err:empty{display:none}" +
    ".tf .cal{width:100%;table-layout:fixed;border-collapse:collapse;margin:0 0 4px}.tf .cal th{font-size:12px;font-weight:600;padding:4px 0;text-align:center}.tf .cal td{padding:2px;text-align:center}" +
    ".tf .cal button{display:block;width:100%;height:42px;padding:0;border:1px solid transparent;border-radius:12px;background:none;color:inherit;font:inherit;cursor:pointer}.tf .cal button[disabled]{opacity:.3;cursor:default}" +
    ".tf .cal button.we{font-weight:400}.tf .cal button[aria-pressed=true]{font-weight:700}" +
    ".tf .mon{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;margin:0 0 4px}.tf .mon b{-ms-flex:1 1 auto;flex:1 1 auto;text-align:center}.tf .mon .btn{min-width:48px;padding:8px 0;font-size:20px;line-height:1}" +
    ".tf .dy{padding:10px 0 4px}.tf .dy .hd{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;margin:0 0 6px}.tf .dy .hd b{-ms-flex:1 1 auto;flex:1 1 auto}" +
    ".tf .tm{display:inline-block;position:relative;width:150px;margin:0 8px 8px 0;vertical-align:top}.tf .tm input{padding-right:36px}.tf .x{border:0;background:none;color:inherit;font-size:20px;line-height:1;width:36px;height:44px;padding:0;cursor:pointer}.tf .tm .x{position:absolute;right:0;top:0}" +
    ".tf .opt{padding:12px 0}.tf .opt:first-child{padding-top:0}.tf .opt b.d{display:block}.tf .opt .nm{font-size:14px;overflow-wrap:anywhere;word-wrap:break-word}" +
    ".tf .cnt{display:inline-block;margin:4px 6px 2px 0;padding:2px 10px;border-radius:999px;font-size:14px;font-weight:600;color:#fff}" +
    ".tf .cnt.j{background:#2e7d32}.tf .cnt.z{background:#9a5b00}.tf .cnt.n{background:#b3352b}.tf .cnt.o{background:none;color:inherit;opacity:.65;padding:2px 4px;font-weight:400}" +
    ".tf .tf-top{display:inline-block;font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;margin:0 0 0 6px;vertical-align:1px}" +
    ".tf .tri{display:-ms-flexbox;display:flex;margin:6px -3px 0}.tf .tri button{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;min-height:44px;margin:0 3px;padding:6px 4px;border-radius:12px;font:inherit;font-weight:600;cursor:pointer}" +
    ".tf .tri button[aria-pressed=true]{color:#fff;border-color:transparent}.tf .tri .j[aria-pressed=true]{background:#2e7d32}.tf .tri .z[aria-pressed=true]{background:#9a5b00}.tf .tri .n[aria-pressed=true]{background:#b3352b}" +
    ".tf .fin{padding:18px 16px;border-radius:16px;margin:0 0 12px}.tf .fin .w{display:block;font-size:24px;font-weight:700;line-height:1.25;margin:2px 0 10px}" +
    ".tf .qr{display:block;width:176px;height:176px;background:#fff;padding:6px;border-radius:8px;margin:0 0 8px;image-rendering:pixelated;-ms-interpolation-mode:nearest-neighbor}" +
    ".tf .li{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:8px 0}.tf .li .g{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;overflow-wrap:anywhere;word-wrap:break-word}.tf .li .btn{-ms-flex:none;flex:none;min-height:38px;padding:6px 12px;margin-left:6px}" +
    ".tf a.btn{display:inline-block;text-decoration:none;line-height:24px;box-sizing:border-box}" +
    "html.d-metro .tf input,html.d-metro .tf select,html.d-metro .tf textarea,html.d-metro .tf .cal button,html.d-metro .tf .tri button,html.d-metro .tf .cnt,html.d-metro .tf .tf-top,html.d-metro .tf .fin,html.d-metro .tf .qr,html.d-metro .tf a.btn{border-radius:0}";
  function colors(c) {
    return ".tf.tf h2{color:" + c.tx + "}.tf input[type=text],.tf input[type=date],.tf input[type=time],.tf select,.tf textarea{background:" + c.sf2 + ";color:" + c.tx + ";border:1px solid " + c.bd + ";color-scheme:" + (c.dark ? "dark" : "light") + "}" +
      ".tf select option{background:" + c.sf + ";color:" + c.tx + "}.tf .fld{color:" + c.mu + "}.tf .cal th{color:" + c.mu + "}" +
      ".tf .cal button{background:" + c.sf2 + "}.tf .cal button.now{border-color:" + c.mu + "}.tf .cal button[aria-pressed=true]{background:" + c.ac + ";color:" + c.onac + "}" +
      ".tf .dy,.tf .opt,.tf .li{border-top:1px solid " + c.bd + "}.tf .dy:first-child,.tf .opt:first-child,.tf .li:first-child{border-top:0}" +
      ".tf .tri button{background:" + c.sf2 + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.tf .fin{background:" + c.acs + "}.tf .tf-top{background:" + c.ac + ";color:" + c.onac + "}.tf .err{color:" + c.err + "}html.d-neutral .tf .fin .btn.tonal{background:" + c.sf + "}";
  }
  (function () {
    var s = d.createElement("style");
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
    box.className = (box.className ? box.className + " " : "") + "tf";
  })();

  /* ---------- Start: gemerkte Umfragen ---------- */
  function stop() { clearInterval(timer); timer = 0; box.onclick = null; box.onchange = null; box.oninput = null; }
  function home(msg) {
    var a = polls(), h, i;
    stop(); busy = false; turn++; cur = v = info = form = null;
    h = '<p class="muted">Schlag ein paar Termine vor und schick den Link herum. Alle kreuzen an, wann sie können. Ohne Konto und ohne E-Mail-Adresse.</p>';
    if (msg) { h += '<div class="hint">' + esc(msg) + "</div>"; }
    if (!server) { box.innerHTML = h + '<div class="hint">Den Terminfinder gibt es nur auf dem edding-Server (edding.sytes.net).</div>'; return; }
    if (!nacl) { box.innerHTML = h + '<div class="hint">Die Verschlüsselung konnte nicht geladen werden. Bitte lade die Seite neu.</div>'; return; }
    h += '<button type="button" class="btn big" id="tfNew">Neue Umfrage</button>';
    if (a.length) {
      h += '<div class="card" style="margin-top:8px"><h3>Deine Umfragen</h3>';
      for (i = 0; i < a.length; i++) {
        h += '<div class="li"><span class="g"><a href="#' + esc(a[i].id + "." + a[i].k) + '">' + esc(a[i].t || "Ohne Titel") + '</a><br><span class="muted">' + (a[i].a ? "von dir angelegt" : "Einladung") + '</span></span>' +
          '<button type="button" class="x" data-forget="' + esc(a[i].id) + '" title="Aus der Liste nehmen" aria-label="' + esc(a[i].t || "Umfrage") + ' aus der Liste nehmen">×</button></div>';
      }
      h += '<p class="muted" style="margin:8px 0 0">Diese Liste gibt es nur in diesem Browser.</p></div>';
    }
    box.innerHTML = h;
    on("#tfNew", create);
    box.onclick = function (e) {
      var t = attr(e, "data-forget"), p;
      if (!t) { return; }
      p = known(t.getAttribute("data-forget"));
      if (p && p.a && !w.confirm("Nur aus der Liste nehmen? Ohne den Link zum Verwalten kannst du diese Umfrage dann nicht mehr ändern oder löschen.")) { return; }
      forget(t.getAttribute("data-forget")); home();
    };
  }

  /* ---------- Umfrage anlegen ---------- */
  function create() {
    var n = new Date();
    stop(); w.scrollTo(0, 0);
    form = { y: n.getFullYear(), m: n.getMonth(), days: {}, own: false };
    box.innerHTML = '<div class="card"><h3>Worum geht es?</h3>' + textHtml({}) + "</div>" +
      '<div class="card"><h3>Welche Tage kommen infrage?</h3><div id="tfCal"></div><div id="tfDays"></div>' +
      '<div id="tfLenBox" hidden><label class="fld" for="tfLen">Dauer</label><select id="tfLen">' + opts(LEN, 0) + "</select></div></div>" +
      '<div class="card"><h3>Bis wann wird abgestimmt?</h3><p class="muted">Danach sehen alle mit dem Link das Endergebnis.</p>' + stampHtml() +
      '<label class="fld" for="tfSicht">Wer sieht die einzelnen Antworten?</label><select id="tfSicht">' + opts(SICHT, "alle") + "</select></div>" +
      '<button type="button" class="btn big" id="tfGo">Umfrage anlegen</button><p class="err" id="tfErr" role="alert"></p>' +
      '<p class="muted">Titel, Ort, Notiz, Namen und Kommentare verschlüsselt dein Browser. Der Schlüssel steckt nur im Link: Wer ihn verliert, kommt nicht mehr an die Umfrage. Gelöscht wird sie ' + KEEP + ' Tage nach dem letzten Termin.</p>' +
      '<button type="button" class="btn text" id="tfBack">Abbrechen</button>';
    drawCal(); drawDays();
    on("#tfBack", function () { home(); });
    on("#tfGo", submit);
    box.oninput = function () { err(""); };
    box.onchange = function (e) { err(""); var id = (e.target || e.srcElement).id; if (id === "tfUd" || id === "tfUt") { form.own = true; } readTimes(); };
    box.onclick = function (e) {
      var t, k, i, a;
      if ((t = attr(e, "data-mon"))) { form.m += +t.getAttribute("data-mon"); a = new Date(form.y, form.m, 1); form.y = a.getFullYear(); form.m = a.getMonth(); drawCal(); return; }
      readTimes();
      if ((t = attr(e, "data-day"))) {
        k = t.getAttribute("data-day");
        if (form.days[k]) { delete form.days[k]; } else if (count() >= MAX) { toastMsg("Höchstens " + MAX + " Termine"); return; } else { form.days[k] = []; }
        drawCal(); drawDays();
      } else if ((t = attr(e, "data-add"))) {
        k = t.getAttribute("data-add");
        if (form.days[k].length && count() >= MAX) { toastMsg("Höchstens " + MAX + " Termine"); return; }
        form.days[k].push(""); drawDays();
        a = box.querySelectorAll('input[data-t="' + k + '"]'); if (a.length) { a[a.length - 1].focus(); }
      } else if ((t = attr(e, "data-del"))) {
        k = t.getAttribute("data-del"); form.days[k].splice(+t.getAttribute("data-i"), 1); drawDays();
      } else if (attr(e, "data-all")) {
        a = keys();
        if (form.days[a[0]].length * a.length > MAX) { toastMsg("Das wären mehr als " + MAX + " Termine"); return; }
        for (i = 1; i < a.length; i++) { form.days[a[i]] = form.days[a[0]].slice(); }
        drawDays();
      }
    };
  }
  function textHtml(o) {
    return '<label class="fld" for="tfTitle">Titel</label><input type="text" id="tfTitle" maxlength="100" value="' + esc(o.title) + '" placeholder="z. B. Grillen im Garten" autocomplete="off">' +
      '<label class="fld" for="tfPlace">Ort (freiwillig)</label><input type="text" id="tfPlace" maxlength="200" value="' + esc(o.place) + '" placeholder="Adresse oder Name des Ortes" autocomplete="off">' +
      '<label class="fld" for="tfNote">Notiz (freiwillig)</label><textarea id="tfNote" maxlength="1000">' + esc(o.note) + "</textarea>";
  }
  function keys() { var a = [], k; for (k in form.days) { if (Object.prototype.hasOwnProperty.call(form.days, k)) { a.push(k); } } return a.sort(); }
  function count() { var a = keys(), n = 0, i; for (i = 0; i < a.length; i++) { n += form.days[a[i]].length || 1; } return n; }
  function readTimes() { var a = box.querySelectorAll("input[data-t]"), i; for (i = 0; i < a.length; i++) { form.days[a[i].getAttribute("data-t")][+a[i].getAttribute("data-i")] = trim(a[i].value); } }
  function drawCal() {
    var today = iso(new Date()), last = iso(addDays(new Date(), AHEAD - 1)), first = new Date(form.y, form.m, 1, 12), n = new Date(form.y, form.m + 1, 0).getDate(), c = (first.getDay() + 6) % 7, h, i, k, off;
    h = '<div class="mon"><button type="button" class="btn tonal" data-mon="-1" aria-label="Voriger Monat"' + (iso(first).slice(0, 7) <= today.slice(0, 7) ? " disabled" : "") + '>‹</button><b aria-live="polite">' + MO[form.m] + " " + form.y + "</b>" +
      '<button type="button" class="btn tonal" data-mon="1" aria-label="Nächster Monat"' + (iso(first).slice(0, 7) >= last.slice(0, 7) ? " disabled" : "") + '>›</button></div><table class="cal"><tr>';
    for (i = 1; i <= 7; i++) { h += "<th>" + WD[i % 7] + "</th>"; }
    h += "</tr><tr>";
    for (i = 0; i < c; i++) { h += "<td></td>"; }
    for (i = 1; i <= n; i++) {
      if (c === 7) { h += "</tr><tr>"; c = 0; }
      k = form.y + "-" + p2(form.m + 1) + "-" + p2(i); off = k < today || k > last;
      h += '<td><button type="button" data-day="' + k + '" aria-label="' + fDay(day(k)) + '" aria-pressed="' + !!form.days[k] + '"' + (k === today ? ' class="now"' : "") + (off ? " disabled" : "") + ">" + i + "</button></td>"; c++;
    }
    for (; c < 7; c++) { h += "<td></td>"; }
    q("#tfCal").innerHTML = h + "</tr></table>";
  }
  function drawDays() {
    var a = keys(), h = "", times = false, i, j, t, dt, lim;
    for (i = 0; i < a.length; i++) {
      t = form.days[a[i]]; if (t.length) { times = true; }
      h += '<div class="dy"><div class="hd"><b>' + fDay(day(a[i])) + '</b><button type="button" class="x" data-day="' + a[i] + '" aria-label="' + fDay(day(a[i])) + ' entfernen">×</button></div>';
      for (j = 0; j < t.length; j++) {
        h += '<span class="tm"><input type="time" data-t="' + a[i] + '" data-i="' + j + '" value="' + esc(t[j]) + '" placeholder="HH:MM" aria-label="Uhrzeit am ' + fDay(day(a[i])) + '"><button type="button" class="x" data-del="' + a[i] + '" data-i="' + j + '" aria-label="Uhrzeit entfernen">×</button></span>';
      }
      h += '<div class="row">' + (t.length ? "" : '<span class="muted">ganztägig</span>') + '<button type="button" class="btn tonal" data-add="' + a[i] + '">+ Uhrzeit</button>' +
        (i === 0 && t.length && a.length > 1 ? '<button type="button" class="btn text" data-all="1">Für alle Tage übernehmen</button>' : "") + "</div></div>";
    }
    q("#tfDays").innerHTML = h || '<p class="muted" style="margin:8px 0 0">Tippe oben die Tage an. Uhrzeiten kannst du danach ergänzen.</p>';
    q("#tfLenBox").hidden = !times;
    /* Vorschlag für die Frist: in einer Woche, spätestens am Abend vor dem ersten Termin */
    if (!form.own) {
      dt = addDays(new Date(), 7);
      if (a.length) { lim = addDays(day(a[0]), -1); if (lim < dt) { dt = lim; } }
      t = new Date();
      if (iso(dt) < iso(t) || (iso(dt) === iso(t) && t.getHours() >= 19)) { setStamp(t, "23:59"); } else { setStamp(dt, "20:00"); }
    }
  }
  function submit() {
    var a = keys(), list = [], i, j, t, until = getStamp(), title = val("#tfTitle"), k, adm, inf, sicht, last;
    if (busy) { return; }
    readTimes();
    if (!title) { err("Gib der Umfrage bitte einen Titel."); q("#tfTitle").focus(); return; }
    if (!a.length) { err("Such bitte mindestens einen Tag aus."); return; }
    for (i = 0; i < a.length; i++) {
      if (!form.days[a[i]].length) { list.push({ d: a[i] }); }
      for (j = 0; j < form.days[a[i]].length; j++) {
        t = parseTime(form.days[a[i]][j]);
        if (!t) { err("Beim " + fDay(day(a[i])) + " fehlt eine gültige Uhrzeit. Trag sie ein oder entferne das Feld."); return; }
        list.push({ d: a[i], t: t });
      }
    }
    if (list.length > MAX) { err("Höchstens " + MAX + " Termine, das sind " + list.length + "."); return; }
    last = day(a[a.length - 1]);
    if (!until) { err("Die Frist ist kein gültiges Datum mit Uhrzeit."); return; }
    if (until < Date.now() / 1000 + 60) { err("Die Frist muss in der Zukunft liegen."); return; }
    if (until > new Date(last.getFullYear(), last.getMonth(), last.getDate(), 23, 59, 59).getTime() / 1000) { err("Die Frist darf nicht nach dem letzten Termin liegen."); return; }
    k = secret(); adm = secret(); sicht = val("#tfSicht");
    inf = { title: title, place: val("#tfPlace"), note: val("#tfNote"), len: q("#tfLenBox").hidden ? 0 : +val("#tfLen") };
    err(""); busy = true; q("#tfGo").disabled = true;
    post("neu", { admin: adm, body: seal(inf, k), opts: JSON.stringify(list), sicht: sicht, until: until }, function (e, r) {
      busy = false;
      if (e) { err(e); q("#tfGo").disabled = false; return; }
      remember({ id: r.id, k: k, a: adm, t: title });
      go(r.id + "." + k);
    });
  }

  /* ---------- Umfrage ansehen ---------- */
  function go(hash) { if (w.location.hash === "#" + hash) { route(); } else { w.location.hash = hash; } }
  function route() {
    var m = /^#([A-Za-z0-9]{12})\.([A-Za-z0-9_-]{22})(?:\.([A-Za-z0-9_-]{22}))?$/.exec(w.location.hash), p;
    if (!m || !server || !nacl) { home(w.location.hash.length > 1 && server ? "Der Link ist unvollständig. Bitte lass ihn dir noch einmal schicken." : ""); return; }
    p = known(m[1]); if (p && p.k !== m[2]) { p = null; }
    p = p || { id: m[1], k: m[2] };
    if (m[3]) {
      /* geheimen Teil merken und aus der Adresszeile nehmen, damit ihn niemand aus Versehen weiterschickt */
      p.a = m[3]; remember(p);
      if (w.history && w.history.replaceState) { w.history.replaceState(null, "", "#" + p.id + "." + p.k); }
    }
    stop(); busy = false; turn++; cur = p; v = info = form = null; voteOpen = touched = false; edit = "";
    box.innerHTML = '<p class="muted">Umfrage wird geladen …</p>';
    w.scrollTo(0, 0);
    call("lesen", {}, null, function (e, st) {
      if (st === 404) { forget(p.id); }
      home(e);
    });
  }
  function call(a, params, done, fail) {
    var p = cur, my = turn;
    if (busy) { return; }
    params.id = p.id; params.admin = p.a; params.edit = params.edit || p.e; busy = true;
    post(a, params, function (e, r, st) {
      if (my !== turn || p !== cur) { return; }
      busy = false;
      if (e) { (fail || function (m) { err(m); })(e, st); return; }
      if (a === "stimme" || a === "zurueck") { touched = false; }   // sonst behält take() die Kreuze von vorher
      if (r.id) { take(r); }
      if (done) { done(r); }
      if (r.id) { draw(); }
    });
  }
  function take(r) {
    var i, o;
    v = r; info = open(r.body, cur.k);
    if (!info) { return; }
    info.len = +info.len || 0;
    v.sum = [];
    for (i = 0; i < v.opts.length; i++) { v.sum.push({ j: [], z: [], n: [] }); }
    v.votes.forEach(function (x) {
      o = open(x.body, cur.k) || {}; x.name = o.name || "?"; x.txt = o.txt || "";
      for (i = 0; i < v.opts.length; i++) { v.sum[i][{ 2: "j", 1: "z" }[x.votes.charAt(i)] || "n"].push(x.name); }
    });
    if (v.mine) { o = open(v.mine.body, cur.k) || {}; v.mine.name = o.name || ""; v.mine.txt = o.txt || ""; }
    cur.t = info.title; cur.x = r.expires;
    if (cur.a && !r.admin) { delete cur.a; }
    remember(cur);
    if (!touched) { voteOpen = !v.mine; picks = v.mine ? v.mine.votes.split("") : v.opts.map(function () { return ""; }); }
    if (!timer) { timer = setInterval(refresh, 30000); }
  }
  function refresh() {
    var a = d.activeElement;
    if (d.hidden || busy || touched || edit || !cur || (a && box.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) { return; }
    call("lesen", {}, null, function (e, st) { if (st === 404) { forget(cur.id); home(e); } });
  }
  function link(admin) {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost";
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "#" + cur.id + "." + cur.k + (admin ? "." + cur.a : "");
  }
  function leading() {
    /* Zwischenstand, gleiche Regel wie tf_best() auf dem Server: wenigste Nein, dann meiste Ja */
    var best = [], bn = 0, bj = 0, i, s;
    if (!v.see || !v.votes.length) { return best; }
    for (i = 0; i < v.sum.length; i++) {
      s = v.sum[i];
      if (s.n.length === v.votes.length) { continue; }
      if (!best.length || s.n.length < bn || (s.n.length === bn && s.j.length > bj)) { best = [i]; bn = s.n.length; bj = s.j.length; }
      else if (s.n.length === bn && s.j.length === bj) { best.push(i); }
    }
    return best;
  }

  function draw() {
    var h, y = w.pageYOffset;
    if (!info) { stop(); home("Diese Umfrage lässt sich mit dem Link nicht entschlüsseln. Bitte lass ihn dir noch einmal vollständig schicken."); return; }
    h = "<h2>" + esc(info.title) + "</h2>";
    if (info.note) { h += '<p class="note">' + esc(info.note) + "</p>"; }
    h += placeHtml();
    h += v.done ? finalHtml() : '<p class="muted">Abstimmen bis ' + fStamp(v.until) + " · " + (v.n ? plural(v.n, "Antwort", "Antworten") : "noch keine Antwort") + "</p>";
    if (v.admin && !v.done) { h += shareHtml(); }
    if (!v.done) { h += voteHtml(); }
    h += resultHtml();
    if (v.admin) { h += adminHtml(); }
    else if (v.done && v.mine) { h += '<div class="card"><h3>Deine Antwort</h3><p class="muted">Du kannst deinen Eintrag weiterhin löschen.</p><button type="button" class="btn tonal" data-do="zurueck">Meine Antwort löschen</button></div>'; }
    h += '<p class="muted">Die Umfrage wird am ' + fDay(new Date(v.expires * 1000 - 1000)) + ' automatisch gelöscht.</p><p class="err" id="tfErr" role="alert"></p><button type="button" class="btn text" data-do="home">Zur Übersicht</button>';
    box.innerHTML = h;
    w.scrollTo(0, y);
    if (edit === "frist") { var t = new Date(v.until * 1000); setStamp(t, p2(t.getHours()) + ":" + p2(t.getMinutes())); }
    if (q("#tfQr")) { withQr(function () { try { var c = w.qrcode(0, "M"), e = q("#tfQr"); c.addData(link()); c.make(); if (e) { e.innerHTML = '<img class="qr" alt="QR-Code zur Umfrage" src="' + c.createDataURL(4, 2) + '">'; } } catch (x) {} }); }
    box.onclick = click;
    box.oninput = function (e) { var id = (e.target || e.srcElement).id; if (id === "tfName" || id === "tfTxt") { touched = true; err("", "#tfVErr"); } };
  }
  function withQr(cb) {
    if (w.qrcode) { cb(); return; }
    var s = d.createElement("script"); s.src = "../../assets/qrcode.js"; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }
  function placeHtml() {
    if (!info.place) { return ""; }
    var web = /^(https?:\/\/|www\.)/i.test(info.place);
    return '<p class="note"><b>Ort:</b> ' + esc(info.place) + "</p>" + (web ? "" : '<div class="row"><a class="btn tonal" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(info.place) + '">In Google Maps öffnen</a>' +
      '<span class="muted">Dabei geht der Ort an Google.</span></div>');
  }
  function finalHtml() {
    var h = '<div class="fin">';
    if (v.pick == null) { return h + "<b>Die Abstimmung ist beendet.</b><p style=\"margin:4px 0 0\">" + (v.n ? "Kein Termin passt, für jeden steht überall „Nein“." : "Niemand hat geantwortet.") + "</p></div>"; }
    h += v.fest ? "Der Termin steht fest:" : "Ergebnis der Abstimmung:";
    h += '<span class="w">' + fOpt(v.opts[v.pick]) + "</span>";
    if (v.tie) { h += '<p class="muted">Ein anderer Termin schnitt gleich gut ab, deshalb gilt der frühere' + (v.admin ? ". Unten kannst du einen anderen festlegen." : ".") + "</p>"; }
    return h + '<div class="row"><button type="button" class="btn" data-do="ics">In den Kalender eintragen</button><a class="btn tonal" target="_blank" rel="noopener noreferrer" href="' + esc(googleUrl()) + '">Google Kalender</a></div>' +
      '<p class="muted" style="margin:0">Bei „Google Kalender“ gehen Titel, Zeit, Ort und Notiz an Google.</p></div>';
  }
  function shareHtml() {
    return '<div class="card"><h3>Link für die Teilnehmer</h3><span id="tfQr"></span><div class="row"><button type="button" class="btn" data-do="copy">Link kopieren</button>' +
      (w.navigator.share ? '<button type="button" class="btn tonal" data-do="share">Teilen</button>' : "") + "</div></div>";
  }
  function voteHtml() {
    var h = '<div class="card"><h3>Deine Antwort</h3>', i, k, B = [["2", "j", "Ja"], ["1", "z", "Zur Not"], ["0", "n", "Nein"]];
    if (!voteOpen) {
      return h + "<p>Gespeichert als <b>" + esc(v.mine.name) + '</b>. Bis zur Frist kannst du sie an diesem Gerät ändern.</p><div class="row"><button type="button" class="btn tonal" data-do="open">Ändern</button>' +
        '<button type="button" class="btn text" data-do="zurueck">Löschen</button></div></div>';
    }
    h += '<label class="fld" for="tfName">Name</label><input type="text" id="tfName" maxlength="40" autocomplete="off" value="' + esc(v.mine ? v.mine.name : "") + '"><div style="margin-top:14px">';
    for (i = 0; i < v.opts.length; i++) {
      h += '<div class="opt"><b class="d">' + fOpt(v.opts[i]) + '</b><div class="tri" role="group" aria-label="' + fOpt(v.opts[i]) + '">';
      for (k = 0; k < 3; k++) { h += '<button type="button" class="' + B[k][1] + '" data-i="' + i + '" data-v="' + B[k][0] + '" aria-pressed="' + (picks[i] === B[k][0]) + '">' + B[k][2] + "</button>"; }
      h += "</div></div>";
    }
    return h + '</div><label class="fld" for="tfTxt">Kommentar (freiwillig)</label><input type="text" id="tfTxt" maxlength="300" autocomplete="off" value="' + esc(v.mine ? v.mine.txt : "") + '">' +
      '<p class="muted" style="margin-top:10px">Was du nicht ankreuzt, zählt als „Nein“. ' + (v.sicht === "alle" ? "Deine Antwort sehen alle mit dem Link." : v.sicht === "frist" ? "Bis zur Frist sieht deine Antwort nur, wer die Umfrage angelegt hat, danach alle mit dem Link." : "Deine Antwort sieht nur, wer die Umfrage angelegt hat.") + "</p>" +
      '<div class="row"><button type="button" class="btn" data-do="vote">Antwort speichern</button>' + (v.mine ? '<button type="button" class="btn text" data-do="close">Abbrechen</button>' : "") + '</div><p class="err" id="tfVErr" role="alert"></p></div>';
  }
  function resultHtml() {
    var h = '<div class="card"><h3>' + (v.done ? "Antworten" : "Zwischenstand") + "</h3>", best = v.done ? [] : leading(), i, s, x;
    if (!v.see) { return h + '<p class="muted" style="margin:0">' + (v.sicht === "frist" ? "Die Antworten siehst du nach der Frist." : "Die einzelnen Antworten sieht nur, wer die Umfrage angelegt hat.") + "</p></div>"; }
    if (!v.votes.length && !v.admin) { return h + '<p class="muted" style="margin:0">Noch hat niemand geantwortet.</p></div>'; }
    for (i = 0; i < v.opts.length; i++) {
      s = v.sum[i];
      h += '<div class="opt"><b class="d">' + fOpt(v.opts[i]) + (best.indexOf(i) >= 0 ? '<span class="tf-top">liegt vorn</span>' : v.done && v.pick === i ? '<span class="tf-top">' + (v.fest ? "festgelegt" : "Ergebnis") + "</span>" : "") + "</b>";
      if (v.votes.length) { h += cnt("j", s.j.length, "Ja") + cnt("z", s.z.length, "Zur Not") + cnt("n", s.n.length, "Nein") + '<div class="nm muted">' + who("Ja", s.j) + who("Zur Not", s.z) + who("Nein", s.n) + "</div>"; }
      if (v.admin && !(v.done && v.fest && v.pick === i)) { h += '<button type="button" class="btn tonal" data-pick="' + i + '" style="margin-top:8px">Diesen Termin festlegen</button>'; }
      h += "</div>";
    }
    h += "</div>";
    if (v.admin ? v.votes.length : v.votes.some(function (o) { return o.txt; })) {
      h += '<div class="card"><h3>' + (v.admin ? "Teilnehmer" : "Kommentare") + "</h3>";
      for (i = 0; i < v.votes.length; i++) {
        x = v.votes[i];
        if (v.admin || x.txt) { h += '<div class="li"><span class="g"><b>' + esc(x.name) + "</b>" + (x.me ? " (du)" : "") + (x.txt ? "<br>" + esc(x.txt) : "") + "</span>" + (v.admin ? '<button type="button" class="btn text" data-weg="' + x.id + '">Löschen</button>' : "") + "</div>"; }
      }
      h += "</div>";
    }
    return h;
  }
  function cnt(c, n, t) { return '<span class="cnt ' + (n ? c : "o") + '">' + n + " " + t + "</span>"; }
  function who(t, a) { return a.length ? "<div>" + t + ": " + esc(a.join(", ")) + "</div>" : ""; }
  function adminHtml() {
    var h = '<div class="card"><h3>Verwalten</h3>';
    if (edit === "frist") { return h + "<p>Bis wann soll abgestimmt werden?" + (v.done ? " Die Abstimmung öffnet damit wieder." : "") + "</p>" + stampHtml() + '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-do="fristok">Frist speichern</button><button type="button" class="btn text" data-do="cancel">Abbrechen</button></div><p class="err" id="tfAErr" role="alert"></p></div>'; }
    if (edit === "text") { return h + textHtml(info) + '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-do="textok">Speichern</button><button type="button" class="btn text" data-do="cancel">Abbrechen</button></div><p class="err" id="tfAErr" role="alert"></p></div>'; }
    return h + '<p class="muted">Verwalten kannst du an diesem Gerät oder über den geheimen Link. Gib ihn nicht weiter, sonst können andere die Umfrage ändern und löschen.</p>' +
      '<div class="row"><button type="button" class="btn tonal" data-do="copyadmin">Geheimen Link kopieren</button>' + (v.done ? '<button type="button" class="btn tonal" data-do="copy">Link für Teilnehmer kopieren</button>' : "") +
      '<button type="button" class="btn tonal" data-do="frist">Frist ändern</button><button type="button" class="btn tonal" data-do="text">Titel, Ort, Notiz ändern</button><button type="button" class="btn danger" data-do="loeschen">Umfrage löschen</button></div></div>';
  }

  function copyLink(u) {
    function done() { toastMsg("Link kopiert"); }
    function ask() { w.prompt("Link:", u); }
    if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(done, ask); } else { ask(); }
  }
  function click(e) {
    var t = attr(e, "data-v"), a, i, u, inf;
    if (t) {
      i = +t.getAttribute("data-i"); picks[i] = t.getAttribute("data-v"); touched = true; err("", "#tfVErr");
      a = t.parentNode.children; for (i = 0; i < a.length; i++) { a[i].setAttribute("aria-pressed", a[i] === t); }
      return;
    }
    if ((t = attr(e, "data-pick"))) {
      i = +t.getAttribute("data-pick");
      if (w.confirm(fOpt(v.opts[i]) + " festlegen?" + (v.done ? "" : " Die Abstimmung endet damit."))) { touched = false; call("fest", { pick: i }, function () { w.scrollTo(0, 0); }); }
      return;
    }
    if ((t = attr(e, "data-weg"))) { if (w.confirm("Diese Antwort löschen?")) { call("weg", { vote: t.getAttribute("data-weg") }); } return; }
    t = attr(e, "data-do"); if (!t) { return; }
    a = t.getAttribute("data-do");
    if (a === "home") { w.location.hash = ""; }
    else if (a === "copy") { copyLink(link()); }
    else if (a === "copyadmin") { copyLink(link(true)); }
    else if (a === "share") { w.navigator.share({ title: info.title, url: link() })["catch"](function () {}); }
    else if (a === "ics") { ics(); }
    else if (a === "open") { voteOpen = true; draw(); }
    else if (a === "close") { touched = false; voteOpen = false; picks = v.mine.votes.split(""); draw(); }
    else if (a === "vote") { vote(); }
    else if (a === "zurueck") { if (w.confirm("Deine Antwort löschen?")) { call("zurueck", {}, function () { toastMsg("Antwort gelöscht"); }); } }
    else if (a === "frist" || a === "text") { edit = a; draw(); }
    else if (a === "cancel") { edit = ""; draw(); }
    else if (a === "fristok") {
      u = getStamp();
      if (!u) { err("Bitte Tag und Uhrzeit angeben.", "#tfAErr"); return; }
      call("frist", { until: u }, function () { edit = ""; toastMsg("Frist gespeichert"); }, function (m) { err(m, "#tfAErr"); });
    } else if (a === "textok") {
      inf = { title: val("#tfTitle"), place: val("#tfPlace"), note: val("#tfNote"), len: info.len };
      if (!inf.title) { err("Der Titel fehlt.", "#tfAErr"); return; }
      call("text", { body: seal(inf, cur.k) }, function () { edit = ""; toastMsg("Gespeichert"); }, function (m) { err(m, "#tfAErr"); });
    } else if (a === "loeschen") {
      if (w.confirm("Die Umfrage mit allen Antworten endgültig löschen?")) { call("loeschen", {}, function () { forget(cur.id); w.location.hash = ""; toastMsg("Umfrage gelöscht"); }); }
    }
  }
  function vote() {
    var name = val("#tfName"), s = "", i, any = false;
    if (!name) { err("Trag bitte einen Namen ein.", "#tfVErr"); q("#tfName").focus(); return; }
    for (i = 0; i < v.opts.length; i++) { if (picks[i]) { any = true; } s += picks[i] || "0"; }
    if (!any) { err("Kreuz bitte mindestens einen Termin an.", "#tfVErr"); return; }
    if (!cur.e) { cur.e = secret(); remember(cur); }
    call("stimme", { edit: cur.e, votes: s, body: seal({ name: name, txt: val("#tfTxt") }, cur.k) }, function () { toastMsg("Antwort gespeichert"); }, function (m) { err(m, "#tfVErr"); });
  }

  /* ---------- Kalendereintrag (Uhrzeiten ohne Zeitzone: sie gelten so, wie sie dastehen) ---------- */
  function stamp(t, time) { return t.getUTCFullYear() + p2(t.getUTCMonth() + 1) + p2(t.getUTCDate()) + (time ? "T" + p2(t.getUTCHours()) + p2(t.getUTCMinutes()) + "00" : ""); }
  function googleUrl() {
    var o = v.opts[v.pick], s = span(o);
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(info.title) + "&dates=" + stamp(s[0], o.t) + "/" + stamp(s[1], o.t) +
      (info.place ? "&location=" + encodeURIComponent(info.place) : "") + (info.note ? "&details=" + encodeURIComponent(info.note) : "");
  }
  function icsText() {
    var o = v.opts[v.pick], s = span(o), now = new Date(), kind = o.t ? ":" : ";VALUE=DATE:", l;
    function t(x) { return x.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
    /* Zeilen höchstens 75 Byte lang, die Fortsetzung beginnt mit einem Leerzeichen (RFC 5545) */
    function fold(x) {
      var out = "", n = 0, i, c, b;
      for (i = 0; i < x.length; i++) {
        c = x.charAt(i); if (/[\uD800-\uDBFF]/.test(c)) { c += x.charAt(++i); }
        b = c.length > 1 ? 4 : c < "\u0080" ? 1 : c < "\u0800" ? 2 : 3;
        if (n + b > 74) { out += "\r\n "; n = 1; }
        out += c; n += b;
      }
      return out;
    }
    l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//edding//Terminfinder//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT", "UID:terminfinder-" + cur.id + "@edding.sytes.net",
      "DTSTAMP:" + stamp(now, true) + "Z", "DTSTART" + kind + stamp(s[0], o.t), "DTEND" + kind + stamp(s[1], o.t), "SUMMARY:" + t(info.title)];
    if (info.place) { l.push("LOCATION:" + t(info.place)); }
    if (info.note) { l.push("DESCRIPTION:" + t(info.note)); }
    l.push("END:VEVENT", "END:VCALENDAR");
    return l.map(fold).join("\r\n") + "\r\n";
  }
  function ics() {
    var txt = icsText(), name = "termin.ics", ua = w.navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && w.navigator.maxTouchPoints > 1), a, u;
    if (w.navigator.msSaveOrOpenBlob) { w.navigator.msSaveOrOpenBlob(new w.Blob([txt], { type: "text/calendar;charset=utf-8" }), name); return; }
    a = d.createElement("a");
    if (!("download" in a)) { toastMsg("Dieser Browser kann keine Kalenderdatei speichern"); return; }
    /* iPhone und iPad: als data:-Adresse, so macht es auch die Bibliothek add-to-calendar-button; sonst als Datei */
    u = ios ? "data:text/calendar;charset=utf-8," + encodeURIComponent(txt) : w.URL.createObjectURL(new w.Blob([txt], { type: "text/calendar;charset=utf-8" }));
    a.href = u; a.download = name; a.style.display = "none"; d.body.appendChild(a); a.click(); d.body.removeChild(a);
    if (!ios) { setTimeout(function () { w.URL.revokeObjectURL(u); }, 60000); }
  }

  w.addEventListener("hashchange", route, false);
  w.addEventListener("focus", refresh, false);
  if (w.location.search.indexOf("test=1") >= 0) { w.__tf = { ics: icsText, google: googleUrl, seal: seal, open: open, state: function () { return v; } }; }
  route();
})(window, document);
