/* edding – Ausgaben teilen. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/ausgaben/ausgaben.js). Braucht design.js, common.js ($) und
   assets/nacl-fast.min.js (TweetNaCl 1.0.3, unverändert).

   Wer hat was bezahlt, wer schuldet wem wie viel? Ohne Konto über /api/ausgaben.php. Titel, Namen, Beträge und Notizen verschlüsselt der
   Browser (nacl.secretbox), der Server sieht nur Anzahl und Zeit der Einträge. Gerechnet wird deshalb hier. Die Adresse trägt alles hinter dem #:
     #KENNUNG.SCHLÜSSEL             Link für alle in der Gruppe
     #KENNUNG.SCHLÜSSEL.VERWALTUNG  geheimer Link für den, der die Gruppe angelegt hat (wird sofort aus der Adresszeile genommen)
   Beträge sind immer ganze Zahlen in der kleinsten Einheit (Cent). Jedes Gerät muss auf denselben Cent kommen, darum hängt nichts
   an Reihenfolge oder Zufall: übrige Cent verteilt split() nach der Kennung des Eintrags.

   Gruppe:  {t: Titel, c: Hauptwährung, p: [{i: Kennung, n: Name}]}
   Eintrag: {t: "a" Ausgabe | "r" Rückzahlung, w: wofür, n: Notiz, d: "2026-12-24", p: wer bezahlt hat, a: Betrag in Cent, c: Währung,
             r: Kurs, q: 0 = 1 fremde sind r eigene, 1 = 1 eigene sind r fremde, m: "g" gleichmäßig | "s" Anteile (x 100) | "x" genaue Beträge,
             s: {Kennung: Gewicht}, by: zuletzt geändert von, at: wann (Unix-Zeit)}
   localStorage „ag.groups“: [{id, k, a, me, t, x}] (Schlüssel, Verwaltung, „das bin ich“, Titel, Löschdatum). */
(function (w, d) {
  "use strict";
  var API = "/api/ausgaben.php", PUBLIC = "https://edding.sytes.net", KEEP = 90, PEOPLE = 30, BIG = 1e10, FIRST = 30;
  var CUR = [["EUR", "Euro", 2], ["CHF", "Schweizer Franken", 2], ["GBP", "Britisches Pfund", 2], ["USD", "US-Dollar", 2], ["DKK", "Dänische Krone", 2], ["SEK", "Schwedische Krone", 2], ["NOK", "Norwegische Krone", 2],
    ["ISK", "Isländische Krone", 0], ["PLN", "Polnischer Zloty", 2], ["CZK", "Tschechische Krone", 2], ["HUF", "Ungarischer Forint", 2], ["RON", "Rumänischer Leu", 2], ["RSD", "Serbischer Dinar", 2], ["ALL", "Albanischer Lek", 2],
    ["BAM", "Konvertible Mark (Bosnien)", 2], ["TRY", "Türkische Lira", 2], ["MAD", "Marokkanischer Dirham", 2], ["TND", "Tunesischer Dinar", 3], ["EGP", "Ägyptisches Pfund", 2], ["AED", "VAE-Dirham", 2], ["ZAR", "Südafrikanischer Rand", 2],
    ["THB", "Thailändischer Baht", 2], ["VND", "Vietnamesischer Dong", 0], ["IDR", "Indonesische Rupiah", 2], ["INR", "Indische Rupie", 2], ["JPY", "Japanischer Yen", 0], ["CNY", "Chinesischer Yuan", 2], ["KRW", "Südkoreanischer Won", 0],
    ["AUD", "Australischer Dollar", 2], ["NZD", "Neuseeland-Dollar", 2], ["CAD", "Kanadischer Dollar", 2], ["MXN", "Mexikanischer Peso", 2], ["BRL", "Brasilianischer Real", 2]];
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest), nacl = w.nacl;
  var box = $("#ag"), cur = null, v = null, info = null, items = [], bal = {}, f = null, edit = "", all = false, msg = "";
  var timer = 0, busy = false, turn = 0, seq = 0, mem = [], cache = {}, keyFor = "", keyBytes = null, listY = 0;

  /* ---------- Hilfen ---------- */
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function trim(s) { return String(s == null ? "" : s).replace(/^\s+|\s+$/g, ""); }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function q(sel) { return box.querySelector(sel); }
  function on(sel, fn) { var e = q(sel); if (e) { e.onclick = fn; } }
  function val(sel) { var e = q(sel); return e ? trim(e.value) : ""; }
  function err(m) { var e = q("#agErr"); if (e) { e.textContent = m || ""; } else if (m) { toastMsg(m); } }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }
  function attr(e, name) { var t = e.target || e.srcElement; while (t && t !== box) { if (t.getAttribute && t.getAttribute(name) != null) { return t; } t = t.parentNode; } return null; }
  function opts(list, sel) { var h = "", i; for (i = 0; i < list.length; i++) { h += '<option value="' + esc(list[i][0]) + '"' + (list[i][0] === sel ? " selected" : "") + ">" + esc(list[i][1]) + "</option>"; } return h; }
  function curOpts(sel) { return opts(CUR.map(function (c) { return [c[0], c[0] === "EUR" ? "€ Euro" : c[0] + " " + c[1]]; }), sel); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function rnd(n, abc) { var b = nacl.randomBytes(n), s = "", i; for (i = 0; i < n; i++) { s += abc.charAt(b[i] % abc.length); } return s; }
  function post(a, params, cb) {
    var x = new XMLHttpRequest(), body = [], k;
    for (k in params) { if (has(params, k) && params[k] != null) { body.push(k + "=" + encodeURIComponent(params[k])); } }
    x.open("POST", API + "?a=" + a, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 12000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var data = null;
      try { data = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && data) { cb(null, data, 200); }
      else { cb((data && data.error) || (x.status === 429 ? "Zu viele Anfragen, bitte kurz warten." : x.status ? "Fehler " + x.status : "Der Server ist nicht erreichbar. Bitte versuch es gleich noch einmal."), null, x.status); }
    };
    x.send(body.join("&"));
  }

  /* ---------- Verschlüsselung ---------- */
  function utf8(s) { var b = unescape(encodeURIComponent(s)), a = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) { a[i] = b.charCodeAt(i); } return a; }
  function bin(a) { var s = "", i; for (i = 0; i < a.length; i++) { s += String.fromCharCode(a[i]); } return s; }
  function secret() { return w.btoa(bin(nacl.randomBytes(16))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function boxKey(k) { if (keyFor !== k) { keyBytes = nacl.hash(utf8("ausgaben:" + k)).subarray(0, 32); keyFor = k; } return keyBytes; }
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

  /* ---------- Gemerkte Gruppen (nur in diesem Browser) ---------- */
  function groups() {
    var a = mem, now = Date.now() / 1000;
    try { a = JSON.parse(w.localStorage.getItem("ag.groups")) || mem; } catch (e) {}
    return Array.isArray(a) ? a.filter(function (g) { return g && g.id && g.k && (!g.x || g.x > now); }) : [];
  }
  function saveGroups(a) { mem = a; try { if (a.length) { w.localStorage.setItem("ag.groups", JSON.stringify(a)); } else { w.localStorage.removeItem("ag.groups"); } } catch (e) {} }
  function known(id) { var a = groups(), i; for (i = 0; i < a.length; i++) { if (a[i].id === id) { return a[i]; } } return null; }
  function remember(g) { var a = groups().filter(function (o) { return o.id !== g.id; }); a.unshift(g); saveGroups(a.slice(0, 100)); }
  function forget(id) { saveGroups(groups().filter(function (o) { return o.id !== id; })); }

  /* ---------- Datum ---------- */
  function iso(t) { return t.getFullYear() + "-" + p2(t.getMonth() + 1) + "-" + p2(t.getDate()); }
  function fDay(s) { return s.slice(8, 10) + "." + s.slice(5, 7) + "." + s.slice(0, 4); }
  function fStamp(ts) { var t = new Date(ts * 1000); return fDay(iso(t)).slice(0, 6) + ", " + p2(t.getHours()) + ":" + p2(t.getMinutes()) + " Uhr"; }
  function parseDay(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s), g = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(s), t;
    if (!m && !g) { return ""; }
    t = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(+g[3], +g[2] - 1, +g[1], 12);
    return t.getDate() === +(m ? m[3] : g[1]) && t.getFullYear() >= 2000 && t.getFullYear() < 2100 ? iso(t) : "";
  }
  function native(type) { var e = d.createElement("input"); e.setAttribute("type", type); return e.type === type; }   // der IE11 kennt type=date nicht

  /* ---------- Geld ---------- */
  function dec(c) { var i; for (i = 0; i < CUR.length; i++) { if (CUR[i][0] === c) { return CUR[i][2]; } } return -1; }
  function plain(n, c) {
    /* 123450 -> "1234,50" */
    var k = dec(c), s = String(Math.abs(n));
    while (s.length <= k) { s = "0" + s; }
    return (n < 0 ? "-" : "") + (k ? s.slice(0, -k) + "," + s.slice(-k) : s);
  }
  function money(n, c) { var a = plain(Math.abs(n), c).split(","); a[0] = a[0].replace(/\B(?=(\d{3})+$)/g, "."); return (n < 0 ? "−" : "") + a.join(",") + "\u00a0" + (c === "EUR" ? "€" : c); }
  /* "12,50", "1.234,56" oder "12.5" -> ganze Zahl mit k Nachkommastellen; null = keine gültige Zahl */
  function parseNum(s, k) {
    var a;
    s = trim(s).replace(/[\s\u00a0€]/g, "");
    if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(s)) { s = s.replace(/\./g, ""); }
    a = s.replace(",", ".").split(".");
    if (a.length > 2 || !/^\d*$/.test(a[0]) || !/^\d*$/.test(a[1] || "") || !/\d/.test(s) || (a[1] || "").replace(/0+$/, "").length > k) { return null; }
    return Math.round(+((a[0] || "0") + ((a[1] || "") + "000000").slice(0, k)));
  }
  function parseRate(s) { s = trim(s).replace(/\s/g, ""); s = s.indexOf(",") >= 0 ? s.replace(/\./g, "").replace(",", ".") : s; return /^\d*\.?\d*$/.test(s) && +s > 0 && +s < 1e9 ? +s : 0; }
  function toMain(o, main) {
    var x;
    if (o.c === main) { return o.a; }
    if (!o.r) { return 0; }
    x = o.a / Math.pow(10, dec(o.c));
    return Math.round((o.q ? x / o.r : x * o.r) * Math.pow(10, dec(main)));
  }
  /* Betrag nach Gewichten aufteilen. Die Summe stimmt immer auf den Cent; übrige Cent bekommen die mit dem größten Rest, bei Gleichstand
     entscheidet seed (Kennung des Eintrags), damit nicht immer dieselbe Person den Cent mehr zahlt. */
  function split(total, s, seed) {
    var ids = Object.keys(s).sort(), sum = 0, out = {}, rest = total, turnBy = 0, a, i, x;
    for (i = 0; i < seed.length; i++) { turnBy = (turnBy * 31 + seed.charCodeAt(i)) % 9973; }
    ids.forEach(function (id) { sum += s[id]; });
    a = ids.map(function (id, n) {
      x = sum === total ? s[id] : total * s[id] / sum;
      out[id] = Math.floor(x); rest -= out[id];
      return { id: id, f: Math.round((x - out[id]) * 1e6), o: (n + turnBy) % ids.length };
    });
    a.sort(function (m, n) { return n.f - m.f || m.o - n.o; });
    for (i = 0; rest > 0; i++, rest--) { out[a[i % a.length].id]++; }
    for (i = a.length - 1; rest < 0; i--, rest++) { out[a[(i + a.length) % a.length].id]--; }   // nur bei Rundungsfehlern sehr großer Zahlen
    return out;
  }
  /* Wer zahlt wem? So wenige Zahlungen wie möglich: Wer sich untereinander genau ausgleicht, bildet eine eigene Gruppe, jede Gruppe mit n Leuten
     braucht n - 1 Zahlungen. Bis 14 Leute mit offenem Stand wird die beste Einteilung durchgerechnet, darüber nur schrittweise verrechnet. */
  function settle(b) {
    var a = Object.keys(b).sort().filter(function (i) { return b[i] !== 0; }).map(function (i) { return { i: i, v: b[i] }; }), n = a.length, sets = [], out = [];
    if (n > 1 && n <= 14) {
      var size = 1 << n, sum = new Float64Array(size), best = new Uint8Array(size), last = new Uint8Array(size), m, i, set;
      for (m = 1; m < size; m++) {
        for (i = 0; !(m & (1 << i)); i++) {}
        sum[m] = sum[m ^ (1 << i)] + a[i].v;
        last[m] = i; best[m] = best[m ^ (1 << i)];
        for (i++; i < n; i++) { if ((m & (1 << i)) && best[m ^ (1 << i)] > best[m]) { best[m] = best[m ^ (1 << i)]; last[m] = i; } }
        if (sum[m] === 0) { best[m]++; }
      }
      for (m = size - 1; m; m ^= 1 << last[m]) { if (sum[m] === 0) { set = []; sets.push(set); } set.push(a[last[m]]); }
    } else if (n) { sets.push(a); }
    sets.forEach(function (l) {
      var x, y;
      function order(p, r) { return p.v - r.v || (p.i < r.i ? -1 : 1); }
      l = l.map(function (o) { return { i: o.i, v: o.v }; });
      while (l.length > 1) {
        l.sort(order); x = l[0]; y = l[l.length - 1];
        m = Math.min(-x.v, y.v); if (m <= 0) { break; }
        out.push({ von: x.i, an: y.i, a: m });
        x.v += m; y.v -= m;
        l = l.filter(function (o) { return o.v !== 0; });
      }
    });
    out.sort(function (p, r) { return r.a - p.a || (p.von + p.an < r.von + r.an ? -1 : 1); });
    return out;
  }

  /* ---------- Entschlüsseltes prüfen (jeder mit dem Link kann etwas Kaputtes hineinschreiben) ---------- */
  var PID = /^[a-z0-9]{4}$/;
  function str(s, n) { return typeof s === "string" ? s.slice(0, n) : ""; }
  function normInfo(o) {
    var seen = {};
    if (!o || typeof o !== "object" || dec(o.c) < 0 || !Array.isArray(o.p)) { return null; }
    return { t: str(o.t, 100), c: o.c, p: o.p.filter(function (p) { if (!p || !PID.test(p.i) || seen[p.i] || !str(p.n, 30)) { return false; } seen[p.i] = 1; return true; }).map(function (p) { return { i: p.i, n: str(p.n, 30) }; }) };
  }
  function whole(n) { return typeof n === "number" && n > 0 && n <= BIG && Math.floor(n) === n; }
  function normItem(o, id, rev) {
    var r, k;
    if (!o || typeof o !== "object" || !whole(o.a) || dec(o.c) < 0 || !PID.test(o.p) || !o.s || typeof o.s !== "object" || !parseDay(String(o.d))) { return null; }
    r = { id: id, rev: rev, t: o.t === "r" ? "r" : "a", w: str(o.w, 100), n: str(o.n, 300), d: parseDay(String(o.d)), p: o.p, a: o.a, c: o.c, r: typeof o.r === "number" && o.r > 0 && isFinite(o.r) ? o.r : 0, q: o.q ? 1 : 0,
      m: o.m === "s" || o.m === "x" ? o.m : "g", s: {}, by: PID.test(o.by) ? o.by : "", at: typeof o.at === "number" && o.at > 0 && o.at < 4e9 ? o.at : 0 };
    for (k in o.s) { if (has(o.s, k)) { if (!PID.test(k) || !whole(o.s[k])) { return null; } r.s[k] = o.s[k]; } }
    r.main = toMain(r, info.c);
    if (!Object.keys(r.s).length || !whole(r.main)) { return null; }
    r.parts = split(r.main, r.s, id);
    return r;
  }
  function name(i) { var k; for (k = 0; k < info.p.length; k++) { if (info.p[k].i === i) { return info.p[k].n; } } return "Unbekannt"; }
  function inGroup(i) { return info.p.some(function (p) { return p.i === i; }); }
  function used(i) { return items.some(function (o) { return o.p === i || has(o.s, i); }); }

  /* ---------- Aussehen ---------- */
  var CSS = ".ag h2{font-size:21px;margin:12px 0 4px;text-transform:none!important;overflow-wrap:anywhere;word-wrap:break-word}.ag h3{font-size:16px;margin:0 0 8px}.ag p{margin:0 0 8px;overflow-wrap:anywhere;word-wrap:break-word}.ag .muted{font-size:14px}" +
    ".ag .card{margin:0 0 12px}.ag .btn{min-height:44px}.ag .big{display:block;width:100%;min-height:52px;font-size:17px;font-weight:600;line-height:1.3;margin:0 0 12px}" +
    ".ag .row{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;margin:0 -4px}.ag .row>*{margin:0 4px 8px}" +
    ".ag input[type=text],.ag input[type=date],.ag select,.ag textarea{display:block;width:100%;box-sizing:border-box;margin:0;padding:10px 12px;min-height:44px;font:inherit;font-size:16px;border-radius:12px;-webkit-appearance:none;appearance:none}" +
    ".ag select{-webkit-appearance:menulist;appearance:auto}.ag textarea{min-height:76px;resize:vertical}.ag .fld{margin-top:12px}.ag .fld:first-child{margin-top:0}" +
    ".ag #agRate .fld{margin-top:12px}.ag .two{display:-ms-flexbox;display:flex;-ms-flex-align:start;align-items:flex-start;margin:0 -4px}.ag .two>div{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;margin:0 4px}" +
    ".ag .err{min-height:0;margin:8px 0;font-size:15px}.ag .err:empty{display:none}" +
    ".ag .li{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;padding:9px 0}.ag .li .g{-ms-flex:1 1 130px;flex:1 1 130px;min-width:0;overflow-wrap:anywhere;word-wrap:break-word}.ag .li .btn{-ms-flex:none;flex:none;min-height:40px;padding:6px 14px;margin-left:10px}" +
    ".ag .num{-ms-flex:none;flex:none;margin-left:auto;padding-left:10px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.ag .num b{display:block}" +
    ".ag button.li{width:100%;border-width:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:0}.ag button.li b{display:block}" +
    ".ag .x{border:0;background:none;color:inherit;font-size:20px;line-height:1;width:44px;height:44px;padding:0;cursor:pointer;-ms-flex:none;flex:none}" +
    ".ag .tri{display:-ms-flexbox;display:flex;margin:4px -3px 8px}.ag .tri button{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;min-height:44px;margin:0 3px;padding:6px 4px;border-radius:12px;font:inherit;font-size:15px;font-weight:600;cursor:pointer}" +
    ".ag .pp{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;min-height:52px}.ag .pp label{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;-ms-flex:1 1 0px;flex:1 1 0;min-width:0;min-height:44px;cursor:pointer;overflow-wrap:anywhere;word-wrap:break-word}" +
    ".ag .pp input[type=checkbox]{width:22px;height:22px;margin:0 12px 0 0;-ms-flex:none;flex:none}.ag .pp label span{-ms-flex:1 1 0px;flex:1 1 0;min-width:0}.ag .pp input[type=text]{width:104px;-ms-flex:none;flex:none;text-align:right;margin-left:8px}.ag .pp .num{min-width:84px}" +
    ".ag .me{display:inline-block;font-size:12px;font-weight:700;padding:1px 8px;border-radius:999px;margin-left:6px}.ag .plus{font-weight:600}.ag .minus{font-weight:600}" +
    ".ag .qr{display:block;width:176px;height:176px;background:#fff;padding:6px;border-radius:8px;margin:0 0 8px;image-rendering:pixelated;-ms-interpolation-mode:nearest-neighbor}" +
    "html.d-metro .ag input,html.d-metro .ag select,html.d-metro .ag textarea,html.d-metro .ag .tri button,html.d-metro .ag .me,html.d-metro .ag .qr{border-radius:0}";
  function colors(c) {
    return ".ag.ag h2{color:" + c.tx + "}.ag input[type=text],.ag input[type=date],.ag select,.ag textarea{background:" + c.sf2 + ";color:" + c.tx + ";border:1px solid " + c.bd + ";color-scheme:" + (c.dark ? "dark" : "light") + "}" +
      ".ag select option{background:" + c.sf + ";color:" + c.tx + "}.ag .fld{color:" + c.mu + "}.ag .li,.ag .pp{border-top:1px solid " + c.bd + "}.ag .li:first-child,.ag .pp:first-child,.ag h3+.li{border-top:0}.ag button.li{border-top:1px solid " + c.bd + "}.ag button.li:first-child{border-top:0}" +
      ".ag .tri button{background:" + c.sf2 + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.ag .tri button[aria-pressed=true]{background:" + c.ac + ";color:" + c.onac + ";border-color:transparent}" +
      ".ag .pp input[type=checkbox]{accent-color:" + c.act + "}.ag .me{background:" + c.ac + ";color:" + c.onac + "}.ag .plus{color:" + c.ok + "}.ag .minus,.ag .err{color:" + c.err + "}";
  }
  (function () {
    var s = d.createElement("style");
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
    box.className = (box.className ? box.className + " " : "") + "ag";
  })();

  /* ---------- Start: gemerkte Gruppen ---------- */
  function stop() { clearInterval(timer); timer = 0; box.onclick = null; box.onchange = null; box.oninput = null; }
  function home(m) {
    var a = groups(), h, i;
    stop(); busy = false; turn++; cur = v = info = f = null; items = []; cache = {}; edit = "";
    h = '<p class="muted">Im Urlaub oder auf einer Feier zahlt mal der eine, mal die andere. Tragt alles hier ein, am Ende steht da, wer wem wie viel gibt. Ohne Konto und ohne E-Mail-Adresse.</p>';
    if (m) { h += '<div class="hint">' + esc(m) + "</div>"; }
    if (!server) { box.innerHTML = h + '<div class="hint">„Ausgaben teilen“ gibt es nur auf dem edding-Server (edding.sytes.net).</div>'; return; }
    if (!nacl) { box.innerHTML = h + '<div class="hint">Die Verschlüsselung konnte nicht geladen werden. Bitte lade die Seite neu.</div>'; return; }
    h += '<button type="button" class="btn big" id="agNew">Neue Gruppe</button>';
    if (a.length) {
      h += '<div class="card"><h3>Deine Gruppen</h3>';
      for (i = 0; i < a.length; i++) {
        h += '<div class="li"><span class="g"><a href="#' + esc(a[i].id + "." + a[i].k) + '">' + esc(a[i].t || "Ohne Titel") + '</a><br><span class="muted">' + (a[i].a ? "von dir angelegt" : "über einen Link geöffnet") + '</span></span>' +
          '<button type="button" class="x" data-forget="' + esc(a[i].id) + '" title="Aus der Liste nehmen" aria-label="' + esc(a[i].t || "Gruppe") + ' aus der Liste nehmen">×</button></div>';
      }
      h += '<p class="muted" style="margin:8px 0 0">Diese Liste gibt es nur in diesem Browser.</p></div>';
    }
    box.innerHTML = h;
    on("#agNew", create);
    box.onclick = function (e) {
      var t = attr(e, "data-forget"), g;
      if (!t) { return; }
      g = known(t.getAttribute("data-forget"));
      if (!w.confirm(g && g.a ? "Nur aus der Liste nehmen? Ohne den geheimen Link kannst du diese Gruppe dann nicht mehr löschen." : "Aus der Liste nehmen? Ohne den Link kommst du nicht mehr an diese Gruppe.")) { return; }
      forget(t.getAttribute("data-forget")); home();
    };
  }

  /* ---------- Gruppe anlegen ---------- */
  function newId(list) { var i; do { i = rnd(4, "abcdefghijkmnpqrstuvwxyz23456789"); } while (list.some(function (p) { return p.i === i; })); return i; }
  function addName(list, n) {
    n = trim(n).replace(/\s+/g, " ").slice(0, 30);
    if (!n) { return ""; }
    if (list.some(function (p) { return p.n.toLowerCase() === n.toLowerCase(); })) { return "„" + n + "“ gibt es schon. Nimm zum Beispiel einen Anfangsbuchstaben dazu."; }
    if (list.length >= PEOPLE) { return "Höchstens " + PEOPLE + " Leute."; }
    list.push({ i: newId(list), n: n });
    return "";
  }
  function create() {
    stop(); w.scrollTo(0, 0);
    box.innerHTML = '<div class="card"><label class="fld" for="agTitle">Titel</label><input type="text" id="agTitle" maxlength="100" placeholder="z. B. Urlaub in Dänemark" autocomplete="off">' +
      '<label class="fld" for="agMe">Dein Name</label><input type="text" id="agMe" maxlength="30" autocomplete="off">' +
      '<label class="fld" for="agNames">Wer ist noch dabei? Ein Name je Zeile</label><textarea id="agNames" rows="4"></textarea>' +
      '<p class="muted" style="margin-top:8px">Auch wer kein Handy dabeihat, kann mit auf die Liste. Weitere Namen kannst du später ergänzen.</p>' +
      '<label class="fld" for="agCur">Hauptwährung</label><select id="agCur">' + curOpts("EUR") + '</select><p class="muted" style="margin:8px 0 0">Darin wird abgerechnet, das lässt sich später nicht ändern. Einzelne Ausgaben gehen auch in anderen Währungen.</p></div>' +
      '<button type="button" class="btn big" id="agGo">Gruppe anlegen</button><p class="err" id="agErr" role="alert"></p>' +
      '<p class="muted">Titel, Namen, Beträge und Notizen verschlüsselt dein Browser. Der Schlüssel steckt nur im Link: Wer ihn hat, sieht alles und darf alles ändern. Ohne ihn kommt niemand mehr an die Gruppe. Gelöscht wird sie ' + KEEP + ' Tage nach der letzten Änderung.</p>' +
      '<button type="button" class="btn text" id="agBack">Abbrechen</button>';
    on("#agBack", function () { home(); });
    on("#agGo", submit);
    box.oninput = function () { err(""); };
  }
  function submit() {
    var g = { t: val("#agTitle"), c: q("#agCur").value, p: [] }, l = q("#agNames").value.split(/[\n,;]/), k, adm, m, i;
    if (busy) { return; }
    if (!g.t) { err("Gib der Gruppe bitte einen Titel."); q("#agTitle").focus(); return; }
    if (!val("#agMe")) { err("Trag bitte deinen Namen ein."); q("#agMe").focus(); return; }
    m = addName(g.p, val("#agMe"));
    for (i = 0; i < l.length && !m; i++) { m = addName(g.p, l[i]); }
    if (m) { err(m); return; }
    k = secret(); adm = secret(); err(""); busy = true; q("#agGo").disabled = true;
    post("neu", { admin: adm, body: seal(g, k) }, function (e, r) {
      busy = false;
      if (e) { err(e); q("#agGo").disabled = false; return; }
      remember({ id: r.id, k: k, a: adm, me: g.p[0].i, t: g.t });
      go(r.id + "." + k);
    });
  }

  /* ---------- Gruppe öffnen und auf dem Stand halten ---------- */
  function go(hash) { if (w.location.hash === "#" + hash) { route(); } else { w.location.hash = hash; } }
  function route() {
    var m = /^#([A-Za-z0-9]{12})\.([A-Za-z0-9_-]{22})(?:\.([A-Za-z0-9_-]{22}))?$/.exec(w.location.hash), g;
    if (!m || !server || !nacl) { home(w.location.hash.length > 1 && server ? "Der Link ist unvollständig. Bitte lass ihn dir noch einmal schicken." : ""); return; }
    g = known(m[1]); if (g && g.k !== m[2]) { g = null; }
    g = g || { id: m[1], k: m[2] };
    if (m[3]) {
      /* geheimen Teil merken und aus der Adresszeile nehmen, damit ihn niemand aus Versehen weiterschickt */
      g.a = m[3]; remember(g);
      if (w.history && w.history.replaceState) { w.history.replaceState(null, "", "#" + g.id + "." + g.k); }
    }
    stop(); busy = false; turn++; cur = g; v = info = f = null; items = []; cache = {}; edit = ""; all = false;
    box.innerHTML = '<p class="muted">Gruppe wird geladen …</p>';
    w.scrollTo(0, 0);
    read(function (e, st) { if (st === 404) { forget(g.id); } home(e); });
  }
  /* Stand holen. Kommt die Antwort erst, wenn inzwischen selbst etwas geschrieben wurde (seq), ist sie veraltet und wird verworfen. */
  function read(fail, done, poll) {
    var g = cur, my = turn, s = seq;
    post("lesen", { id: g.id, admin: g.a, rev: v ? v.rev : null }, function (e, r, st) {
      if (my !== turn || s !== seq || (poll && (f || edit))) { return; }   // nicht unter einem offenen Formular austauschen
      if (e) { if (fail) { fail(e, st); } return; }
      if (!r.same) { take(r); }
      if (done) { done(); } else if (!r.same) { draw(); }
    });
  }
  function write(a, params, done, fail) {
    var g = cur, my = turn;
    if (busy) { return; }
    busy = true; seq++; params.id = g.id; params.admin = g.a;
    post(a, params, function (e, r, st) {
      if (my !== turn) { return; }
      busy = false; seq++;
      if (e) { (fail || err)(e, st); return; }
      if (r.id) { take(r); }
      done();
    });
  }
  /* Titel und Namen ändern: fn ändert eine Kopie. War jemand schneller, wird der neue Stand geholt und dieselbe Änderung noch einmal angewendet. */
  function change(fn, done, fail, n) {
    var c = JSON.parse(JSON.stringify(info)), m = fn(c);
    if (m) { fail(m); return; }
    write("text", { brev: v.brev, body: seal(c, cur.k) }, done, function (e, st) {
      if (st === 409 && (n || 0) < 3) { read(fail, function () { change(fn, done, fail, (n || 0) + 1); }); } else { fail(e); }
    });
  }
  function take(r) {
    var c = {};
    v = r; info = normInfo(open(r.body, cur.k)); items = []; bal = {}; v.kaputt = 0;
    if (!info) { return; }
    info.p.forEach(function (p) { bal[p.i] = 0; });
    r.items.forEach(function (x) {
      var o = cache[x.id], k;
      if (!o || o.rev !== x.rev) { o = { rev: x.rev, o: normItem(open(x.body, cur.k), x.id, x.rev) }; }
      c[x.id] = o;
      if (!o.o) { v.kaputt++; return; }
      o = o.o; items.push(o);
      bal[o.p] = (bal[o.p] || 0) + o.main;
      for (k in o.parts) { if (has(o.parts, k)) { bal[k] = (bal[k] || 0) - o.parts[k]; } }
    });
    cache = c;
    items.sort(function (x, y) { return x.d !== y.d ? (x.d < y.d ? 1 : -1) : y.at - x.at || (x.id < y.id ? -1 : 1); });
    cur.t = info.t; cur.x = r.expires;
    if (cur.a && !r.admin) { delete cur.a; }
    if (cur.me && cur.me !== "-" && !inGroup(cur.me)) { delete cur.me; }
    remember(cur);
    if (!timer) { timer = setInterval(refresh, 10000); }
  }
  function refresh() {
    var a = d.activeElement;
    if (d.hidden || busy || f || edit || !v || (a && box.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) { return; }
    read(function (e, st) { if (st === 404) { forget(cur.id); home(e); } }, null, true);
  }
  function link(admin) {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost";
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "#" + cur.id + "." + cur.k + (admin ? "." + cur.a : "");
  }
  function me() { return cur.me && cur.me !== "-" ? cur.me : ""; }
  function youTag(i) { return i === me() ? '<span class="me">du</span>' : ""; }

  /* ---------- Übersicht ---------- */
  function draw() {
    var h, y = w.pageYOffset;
    if (!info) { stop(); home("Diese Gruppe lässt sich mit dem Link nicht entschlüsseln. Bitte lass ihn dir noch einmal vollständig schicken."); return; }
    if (f) { return; }
    h = "<h2>" + esc(info.t) + "</h2>";
    if (msg) { h += '<div class="hint" role="alert">' + esc(msg) + "</div>"; msg = ""; }
    if (!cur.me || edit === "wer") { h += whoHtml(); }
    h += '<button type="button" class="btn big" data-do="neu">Ausgabe eintragen</button>' + settleHtml() + listHtml() + peopleHtml() + shareHtml();
    if (v.admin) {
      h += '<div class="card"><h3>Verwalten</h3><p class="muted">Löschen kannst du die Gruppe an diesem Gerät oder über den geheimen Link. Gib ihn nicht weiter.</p>' +
        '<div class="row"><button type="button" class="btn tonal" data-do="copyadmin">Geheimen Link kopieren</button><button type="button" class="btn danger" data-do="loeschen">Gruppe löschen</button></div></div>';
    }
    h += '<p class="muted">Ohne weitere Änderung wird die Gruppe am ' + fDay(iso(new Date(v.expires * 1000))) + ' automatisch gelöscht.</p><p class="err" id="agErr" role="alert"></p><button type="button" class="btn text" data-do="home">Zur Übersicht</button>';
    box.innerHTML = h;
    w.scrollTo(0, y);
    withQr(function () { try { var c = w.qrcode(0, "M"), e = q("#agQr"); c.addData(link()); c.make(); if (e) { e.innerHTML = '<img class="qr" alt="QR-Code zur Gruppe" src="' + c.createDataURL(4, 2) + '">'; } } catch (x) {} });
    box.onclick = click; box.onchange = null; box.oninput = function () { err(""); };
  }
  function withQr(cb) {
    if (w.qrcode) { cb(); return; }
    var s = d.createElement("script"); s.src = "../../assets/qrcode.js"; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }
  function whoHtml() {
    var h = '<div class="card" id="agWho"><h3>Wer bist du?</h3><p class="muted">Dann steht dein Name an dem, was du einträgst, und du siehst deinen Anteil. Das merkt sich nur dieser Browser.</p><div class="row">';
    info.p.forEach(function (p) { h += '<button type="button" class="btn tonal" data-who="' + p.i + '">' + esc(p.n) + "</button>"; });
    h += "</div>";
    if (info.p.length < PEOPLE) { h += '<label class="fld" for="agJoin">Du stehst nicht dabei?</label><div class="two"><div><input type="text" id="agJoin" maxlength="30" placeholder="Dein Name" autocomplete="off"></div><button type="button" class="btn" data-do="join" style="margin:0 4px">Dazu</button></div>'; }
    return h + '<div style="margin-top:8px"><button type="button" class="btn text" data-do="look">Ich will nur schauen</button></div></div>';
  }
  function settleHtml() {
    var l = settle(bal), h = '<div class="card"><h3>Abrechnung</h3>', ids = Object.keys(bal);
    if (!items.length) { return h + '<p class="muted" style="margin:0">Sobald etwas eingetragen ist, steht hier, wer wem wie viel gibt.</p></div>'; }
    if (!l.length) { h += '<p style="margin:0 0 12px"><b>Alles ausgeglichen.</b> Niemand schuldet jemandem etwas.</p>'; }
    l.forEach(function (x) {
      h += '<div class="li"><span class="g"><b>' + esc(name(x.von)) + "</b>" + youTag(x.von) + ' zahlt <b style="white-space:nowrap">' + money(x.a, info.c) + "</b> an <b>" + esc(name(x.an)) + "</b>" + youTag(x.an) + "</span>" +
        '<button type="button" class="btn tonal" data-paid="' + x.von + "|" + x.an + "|" + x.a + '">Bezahlt</button></div>';
    });
    h += '<h3 style="margin-top:16px">Stand je Person</h3>';
    ids.sort(function (a, b) { return bal[b] - bal[a] || (name(a) < name(b) ? -1 : 1); }).forEach(function (i) {
      h += '<div class="li"><span class="g">' + esc(name(i)) + youTag(i) + '</span><span class="num ' + (bal[i] > 0 ? "plus" : bal[i] < 0 ? "minus" : "muted") + '">' + (bal[i] > 0 ? "bekommt " : bal[i] < 0 ? "schuldet " : "") + money(Math.abs(bal[i]), info.c) + "</span></div>";
    });
    return h + '<div class="row" style="margin-top:12px"><button type="button" class="btn tonal" data-do="copytext">Abrechnung kopieren</button><button type="button" class="btn tonal" data-do="csv">Als CSV speichern</button></div></div>';
  }
  function listHtml() {
    var h = '<div class="card"><h3>Ausgaben</h3>', sum = 0, mine = 0, i = me(), l = all ? items : items.slice(0, FIRST);
    if (v.kaputt) { h += '<p class="err">' + plural(v.kaputt, "Eintrag lässt", "Einträge lassen") + " sich nicht lesen und " + (v.kaputt === 1 ? "fehlt" : "fehlen") + " in der Rechnung.</p>"; }
    if (!items.length) { h += '<p class="muted">Noch nichts eingetragen.</p>'; }
    else {
      items.forEach(function (o) { if (o.t === "a") { sum += o.main; mine += (i && o.parts[i]) || 0; } });
      h += '<p class="muted">Zusammen ' + money(sum, info.c) + (i ? ", dein Anteil " + money(mine, info.c) : "") + ". Zum Ändern antippen.</p><div>";
      l.forEach(function (o) {
        var to = Object.keys(o.s)[0], back = o.t === "r";
        h += '<button type="button" class="li" data-item="' + esc(o.id) + '"><span class="g"><b>' + esc(back ? "Rückzahlung" : o.w || "Ohne Angabe") + '</b><span class="muted">' + fDay(o.d) + " · " +
          (back ? esc(name(o.p)) + " an " + esc(name(to)) : esc(name(o.p)) + " hat bezahlt") + (o.n ? "<br>" + esc(o.n) : "") + (o.by ? "<br>zuletzt: " + esc(name(o.by)) + (o.at ? ", " + fStamp(o.at) : "") : "") + "</span></span>" +
          '<span class="num"><b>' + money(o.main, info.c) + "</b>" + '<span class="muted">' + (o.c !== info.c ? money(o.a, o.c) + "<br>" : "") + (back || !i ? "" : o.parts[i] ? "du " + money(o.parts[i], info.c) : "ohne dich") + "</span></span></button>";
      });
      h += "</div>";
      if (l.length < items.length) { h += '<button type="button" class="btn text" data-do="all">Alle ' + items.length + " anzeigen</button>"; }
    }
    return h + '<div style="margin-top:8px"><button type="button" class="btn tonal" data-do="zurueck">Rückzahlung eintragen</button></div></div>';
  }
  function peopleHtml() {
    var h = '<div class="card"><h3>Leute</h3>';
    if (edit === "leute") {
      h = '<div class="card" id="agEdit"><h3>Titel und Namen</h3><label class="fld" for="agTitle">Titel</label><input type="text" id="agTitle" maxlength="100" autocomplete="off" value="' + esc(info.t) + '"><label class="fld">Namen</label>';
      info.p.forEach(function (p) {
        h += '<div class="pp" style="border:0"><div style="-ms-flex:1 1 0px;flex:1 1 0;min-width:0"><input type="text" style="width:100%;margin:0;text-align:left" data-name="' + p.i + '" maxlength="30" autocomplete="off" aria-label="Name" value="' + esc(p.n) + '"></div>' +
          (used(p.i) ? '<span style="width:44px"></span>' : '<button type="button" class="x" data-out="' + p.i + '" aria-label="' + esc(p.n) + ' entfernen" title="Entfernen">×</button>') + "</div>";
      });
      return h + '<label class="fld" for="agMore">Neue Namen, einer je Zeile</label><textarea id="agMore" rows="2"></textarea><p class="muted" style="margin-top:8px">Wer in einem Eintrag vorkommt, lässt sich nicht entfernen.</p>' +
        '<p class="err" id="agErr" role="alert"></p><div class="row"><button type="button" class="btn" data-do="leuteok">Speichern</button><button type="button" class="btn text" data-do="cancel">Abbrechen</button></div></div>';
    }
    h += "<p>" + info.p.map(function (p) { return esc(p.n) + youTag(p.i); }).join(", ") + '</p><div class="row"><button type="button" class="btn tonal" data-do="leute">Titel und Namen ändern</button>';
    if (cur.me && edit !== "wer") { h += '<button type="button" class="btn text" data-do="wer">' + (me() ? "Ich bin jemand anders" : "Sagen, wer ich bin") + "</button>"; }
    return h + "</div></div>";
  }
  function shareHtml() {
    return '<div class="card"><h3>Link für alle in der Gruppe</h3><p class="muted">Wer ihn hat, sieht alles und darf alles eintragen, ändern und löschen.</p><span id="agQr"></span><div class="row"><button type="button" class="btn" data-do="copy">Link kopieren</button>' +
      (w.navigator.share ? '<button type="button" class="btn tonal" data-do="share">Teilen</button>' : "") + "</div></div>";
  }
  function show(sel) { var e = q(sel); if (e && e.scrollIntoView) { e.scrollIntoView(); w.scrollBy(0, -70); } }   // unter der festen Kopfzeile
  function needMe() {
    if (me()) { return false; }
    edit = "wer"; draw(); show("#agWho"); toastMsg("Sag zuerst, wer du bist.");
    return true;
  }

  function copyText(t, ok) {
    var a, done = false;
    function old() {
      /* ohne https gibt es navigator.clipboard nicht (Heimnetz), im IE11 auch nicht */
      a = d.createElement("textarea"); a.value = t; a.style.position = "fixed"; a.style.left = "-999px"; d.body.appendChild(a); a.select();
      try { done = d.execCommand("copy"); } catch (e) {}
      d.body.removeChild(a);
      if (done) { toastMsg(ok); } else { w.prompt("Zum Kopieren:", t); }
    }
    if (w.navigator.clipboard) { w.navigator.clipboard.writeText(t).then(function () { toastMsg(ok); }, old); } else { old(); }
  }
  function click(e) {
    var t, a, o;
    if ((t = attr(e, "data-who"))) { cur.me = t.getAttribute("data-who"); remember(cur); edit = ""; draw(); return; }
    if ((t = attr(e, "data-paid"))) { paid(t.getAttribute("data-paid").split("|")); return; }
    if ((t = attr(e, "data-item"))) { o = cache[t.getAttribute("data-item")]; if (o && o.o && !needMe()) { form(o.o.t, o.o); } return; }
    if ((t = attr(e, "data-out"))) { a = t.parentNode; a.parentNode.removeChild(a); return; }
    t = attr(e, "data-do"); if (!t || busy) { return; }
    a = t.getAttribute("data-do");
    if (a === "home") { w.location.hash = ""; }
    else if (a === "neu") { if (!needMe()) { form("a"); } }
    else if (a === "zurueck") { if (!needMe()) { form("r"); } }
    else if (a === "all") { all = true; draw(); }
    else if (a === "copy") { copyText(link(), "Link kopiert"); }
    else if (a === "copyadmin") { copyText(link(true), "Geheimer Link kopiert"); }
    else if (a === "share") { w.navigator.share({ title: info.t, url: link() })["catch"](function () {}); }
    else if (a === "copytext") { copyText(asText(), "Abrechnung kopiert"); }
    else if (a === "csv") { csv(); }
    else if (a === "wer") { edit = a; draw(); show("#agWho"); }
    else if (a === "leute") { edit = a; draw(); show("#agEdit"); }
    else if (a === "cancel") { edit = ""; draw(); }
    else if (a === "look") { cur.me = "-"; remember(cur); edit = ""; draw(); }
    else if (a === "join") { join(); }
    else if (a === "leuteok") { savePeople(); }
    else if (a === "loeschen") {
      if (w.confirm("Die Gruppe mit allen Einträgen für alle endgültig löschen?")) { write("loeschen", {}, function () { forget(cur.id); w.location.hash = ""; toastMsg("Gruppe gelöscht"); }); }
    }
  }
  function join() {
    var n = val("#agJoin"), id = "";
    if (!n) { q("#agJoin").focus(); return; }
    change(function (c) { var m = addName(c.p, n); if (!m) { id = c.p[c.p.length - 1].i; } return m; },
      function () { cur.me = id; remember(cur); edit = ""; draw(); }, toastMsg);
  }
  function savePeople() {
    var title = val("#agTitle"), names = {}, was = {}, old = info.t, l = box.querySelectorAll("input[data-name]"), more = q("#agMore").value.split(/[\n,;]/), i;
    if (!title) { err("Der Titel fehlt."); return; }
    for (i = 0; i < l.length; i++) { names[l[i].getAttribute("data-name")] = trim(l[i].value).replace(/\s+/g, " "); }
    info.p.forEach(function (p) { was[p.i] = p.n; });
    /* Nur das eigene Geänderte anwenden: Namen, die jemand anders inzwischen ergänzt oder umbenannt hat, bleiben stehen */
    change(function (c) {
      var m = "", seen = {};
      if (title !== old) { c.t = title; }
      c.p = c.p.filter(function (p) { return !has(was, p.i) || has(names, p.i) || used(p.i); });
      c.p.forEach(function (p) {
        if (has(names, p.i) && names[p.i] !== was[p.i]) { p.n = names[p.i]; }
        if (!p.n) { m = "Ein Name ist leer."; } else if (has(seen, p.n.toLowerCase())) { m = "„" + p.n + "“ gibt es doppelt."; }
        seen[p.n.toLowerCase()] = 1;
      });
      if (!c.p.length && !trim(more.join(""))) { m = "Mindestens eine Person muss bleiben."; }
      for (i = 0; i < more.length && !m; i++) { m = addName(c.p, more[i]); }
      return m;
    }, function () { edit = ""; draw(); toastMsg("Gespeichert"); }, err);
  }
  function paid(x) {
    var s = {}, a = +x[2];
    if (busy || needMe()) { return; }
    if (!w.confirm(name(x[0]) + " hat " + money(a, info.c) + " an " + name(x[1]) + " gezahlt? Das wird als Rückzahlung eingetragen.")) { return; }
    s[x[1]] = 1;
    write("eintrag", { item: rnd(12, "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"), irev: 0, stand: v.rev, body: seal(stamped({ t: "r", w: "", n: "", d: iso(new Date()), p: x[0], a: a, c: info.c, m: "g", s: s }), cur.k) },
      function () { draw(); toastMsg("Rückzahlung eingetragen"); },
      function (m, st) { if (st === 409) { again(m + " Bitte schau noch einmal auf die Abrechnung."); } else { err(m); toastMsg(m); } });
  }
  function stamped(o) { o.by = me(); o.at = Math.floor(Date.now() / 1000); return o; }
  /* neuen Stand holen und oben sagen, warum nichts gespeichert wurde */
  function again(m) { msg = m; read(function (e) { msg = ""; toastMsg(e); }, function () { draw(); w.scrollTo(0, 0); }); }

  /* ---------- Ausgabe oder Rückzahlung eintragen und ändern ---------- */
  function form(type, o) {
    var last, i;
    if (type === "r" && info.p.length < 2) { toastMsg("Dafür braucht es mindestens zwei Leute."); return; }
    listY = w.pageYOffset;
    f = { id: o ? o.id : rnd(12, "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"), rev: o ? o.rev : 0, t: type, m: o ? o.m : "g", c: o ? o.c : info.c, q: o ? o.q : 0, on: {}, sh: {}, ex: {} };
    if (!o) { for (i = 0; i < items.length; i++) { if (items[i].at > (last ? last.at : 0) && items[i].t === "a") { last = items[i]; } } f.c = type === "a" && last ? last.c : info.c; }   // im Ausland meist wieder dieselbe Währung
    info.p.forEach(function (p) {
      var x = o && o.s[p.i];
      f.on[p.i] = o ? !!x : true; f.sh[p.i] = o && o.m === "s" ? (x ? plain(x, "EUR").replace(/,?0+$/, "") : "0") : "1"; f.ex[p.i] = o && o.m === "x" && x ? plain(x, o.c) : "";
    });
    var ppl = info.p.map(function (p) { return [p.i, p.n]; }), back = type === "r", to = o ? Object.keys(o.s)[0] : "", from = o ? o.p : me();
    if (back && !o) { info.p.forEach(function (p) { if (p.i !== from && (!to || bal[p.i] > bal[to])) { to = p.i; } }); }
    box.innerHTML = "<h2>" + (back ? "Rückzahlung" : "Ausgabe") + (o ? " ändern" : " eintragen") + '</h2><div class="card">' +
      (back ? "" : '<label class="fld" for="agW">Wofür?</label><input type="text" id="agW" maxlength="100" autocomplete="off" placeholder="z. B. Einkauf" value="' + esc(o ? o.w : "") + '">') +
      '<div class="two" style="margin-top:12px"><div><label class="fld" for="agA">Betrag</label><input type="text" id="agA" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + (o ? plain(o.a, o.c) : "") + '"></div>' +
      '<div><label class="fld" for="agC">Währung</label><select id="agC">' + curOpts(f.c) + "</select></div></div>" + '<div id="agRate"></div>' +
      '<div class="two" style="margin-top:12px"><div><label class="fld" for="agP">' + (back ? "Von" : "Wer hat bezahlt?") + '</label><select id="agP">' + opts(ppl, from) + "</select></div>" +
      (back ? '<div><label class="fld" for="agTo">An</label><select id="agTo">' + opts(ppl, to) + "</select></div></div>" : "") +
      (back ? '<label class="fld" for="agD">Tag</label>' : '<div><label class="fld" for="agD">Tag</label>') + '<input type="date" id="agD" placeholder="TT.MM.JJJJ">' + (back ? "" : "</div></div>") + "</div>" +
      (back ? "" : '<div class="card"><h3>Für wen?</h3><div class="tri" role="group" aria-label="Aufteilen"><button type="button" data-m="g">Gleich</button><button type="button" data-m="s">Anteile</button><button type="button" data-m="x">Beträge</button></div><p class="muted" id="agHow"></p><div id="agS"></div><p id="agLeft" class="muted" style="margin:8px 0 0" aria-live="polite"></p></div>') +
      '<div class="card"><label class="fld" for="agN">Notiz (freiwillig)</label><input type="text" id="agN" maxlength="300" autocomplete="off" value="' + esc(o ? o.n : "") + '"></div>' +
      '<p class="err" id="agErr" role="alert"></p><div class="row"><button type="button" class="btn" id="agSave">Speichern</button><button type="button" class="btn text" id="agBack">Abbrechen</button>' + (o ? '<button type="button" class="btn danger" id="agDel">Löschen</button>' : "") + "</div>";
    var day = o ? o.d : iso(new Date()); q("#agD").value = native("date") ? day : fDay(day);
    drawRate(o); drawSplit(); w.scrollTo(0, 0);
    if (!o) { q(back ? "#agA" : "#agW").focus(); }
    on("#agBack", leave); on("#agSave", save);
    on("#agDel", function () {
      if (!w.confirm("Diesen Eintrag für alle löschen?")) { return; }
      write("weg", { item: f.id, irev: f.rev }, function () { leave(); toastMsg("Eintrag gelöscht"); }, conflict);
    });
    box.oninput = function () { err(""); preview(); };
    box.onchange = function (e) {
      var t = e.target || e.srcElement, k;
      err("");
      if (t.id === "agC") { f.c = t.value; drawRate(); drawSplit(); }
      else if (t.id === "agQ") { f.q = +t.value; preview(); }
      else if ((k = t.getAttribute("data-on"))) { f.on[k] = t.checked; preview(); }
      else { preview(); }
    };
    box.onclick = function (e) {
      var t = attr(e, "data-m"), k;
      if (t) { readSplit(); f.m = t.getAttribute("data-m"); err(""); drawSplit(); return; }
      if (attr(e, "data-every")) { k = info.p.some(function (p) { return !f.on[p.i]; }); info.p.forEach(function (p) { f.on[p.i] = k; }); drawSplit(); }
    };
  }
  function leave() { f = null; draw(); w.scrollTo(0, listY); refresh(); }
  function conflict(m, st) { if (st === 409) { f = null; again(m + " Deine Änderung wurde nicht gespeichert."); } else { err(m); } }
  function drawRate(o) {
    var e = q("#agRate"), r = o && o.c === f.c ? o.r : 0, i;
    if (f.c === info.c) { e.innerHTML = ""; return; }
    /* Kurs der letzten Ausgabe in dieser Währung vorschlagen */
    if (!r) { for (i = 0; i < items.length; i++) { if (items[i].c === f.c) { r = items[i].r; f.q = items[i].q; break; } } }
    e.innerHTML = '<label class="fld" for="agR">Kurs</label><div class="two"><div><select id="agQ" aria-label="Richtung">' + opts([["0", "1 " + f.c + " in " + info.c], ["1", "1 " + info.c + " in " + f.c]], String(f.q)) + '</select></div><div><input type="text" id="agR" inputmode="decimal" autocomplete="off" placeholder="z. B. 0,95" value="' + (r ? String(r).replace(".", ",") : "") + '"></div></div>' +
      '<p class="muted" id="agConv" style="margin:8px 0 0" aria-live="polite"></p>';
  }
  function readSplit() { [].forEach.call(box.querySelectorAll("input[data-sh]"), function (e) { f[f.m === "s" ? "sh" : "ex"][e.getAttribute("data-sh")] = e.value; }); }
  function drawSplit() {
    var h = "", e = q("#agS");
    if (!e) { preview(); return; }
    [].forEach.call(box.querySelectorAll("[data-m]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-m") === f.m); });
    q("#agHow").textContent = f.m === "g" ? "Alle mit Haken zahlen gleich viel." : f.m === "s" ? "Zum Beispiel 2 für ein Paar und 1 für einzelne. 0 heißt: nicht dabei." : "Trag ein, was auf wen entfällt. Leer heißt: nicht dabei.";
    info.p.forEach(function (p) {
      h += '<div class="pp">' + (f.m === "g" ? '<label><input type="checkbox" data-on="' + p.i + '"' + (f.on[p.i] ? " checked" : "") + "><span>" + esc(p.n) + youTag(p.i) + "</span></label>"
        : '<label for="agX' + p.i + '"><span>' + esc(p.n) + youTag(p.i) + '</span></label><input type="text" id="agX' + p.i + '" inputmode="decimal" autocomplete="off" data-sh="' + p.i + '" value="' + esc(f[f.m === "s" ? "sh" : "ex"][p.i]) + '">') +
        (f.m === "x" && f.c === info.c ? "" : '<span class="num muted" data-part="' + p.i + '"></span>') + "</div>";
    });
    e.innerHTML = h + (f.m === "g" && info.p.length > 2 ? '<button type="button" class="btn text" data-every="1">Alle / keiner</button>' : "");
    preview();
  }
  /* Formular lesen: {o: Eintrag} oder {e: was fehlt}; left = noch zu verteilen */
  function collect() {
    var o = { t: f.t, w: val("#agW"), n: val("#agN"), d: parseDay(val("#agD")), p: q("#agP").value, a: parseNum(val("#agA"), dec(f.c)), c: f.c, m: f.m, s: {} }, bad = "", sum = 0, left = 0;
    if (f.c !== info.c) { o.r = parseRate(val("#agR")); o.q = f.q; }
    if (f.t === "r") { o.m = "g"; o.s[q("#agTo").value] = 1; if (q("#agTo").value === o.p) { bad = "„Von“ und „An“ sind dieselbe Person."; } }
    else {
      readSplit();
      info.p.forEach(function (p) {
        var x = f.m === "g" ? (f.on[p.i] ? 1 : 0) : trim(f[f.m === "s" ? "sh" : "ex"][p.i]) ? parseNum(f[f.m === "s" ? "sh" : "ex"][p.i], f.m === "s" ? 2 : dec(f.c)) : 0;
        if (x === null || x > BIG) { bad = bad || "Bei " + p.n + " steht keine gültige Zahl."; } else if (x) { o.s[p.i] = x; sum += x; }
      });
      if (!bad && !sum) { bad = f.m === "g" ? "Wähle mindestens eine Person aus." : "Trag bei mindestens einer Person etwas ein."; }
      if (f.m === "x" && o.a) { left = o.a - sum; if (!bad && left) { bad = left > 0 ? "Es sind noch " + money(left, f.c) + " zu verteilen." : "Verteilt sind " + money(-left, f.c) + " zu viel."; } }
    }
    if (!o.d) { bad = "Der Tag ist kein gültiges Datum."; }
    if (f.c !== info.c && !o.r) { bad = "Trag bitte den Kurs ein."; }
    if (!whole(o.a)) { bad = o.a > BIG ? "Der Betrag ist zu groß." : "Trag bitte einen gültigen Betrag ein, zum Beispiel 12,50."; }
    else if (!bad) { o.main = toMain(o, info.c); if (!whole(o.main)) { bad = "Umgerechnet ergibt das keinen sinnvollen Betrag. Stimmt der Kurs?"; } }
    if (f.t === "a" && !o.w) { bad = "Trag bitte ein, wofür das war."; }
    return { o: o, e: bad, left: left };
  }
  function preview() {
    var c, o, m, e, parts = {};
    if (!f) { return; }
    c = collect(); o = c.o; m = whole(o.a) ? toMain(o, info.c) : 0;
    e = q("#agConv"); if (e) { e.textContent = whole(m) ? "Das sind " + money(m, info.c) + "." : "Den Kurs trägst du selbst ein, zum Beispiel von deiner Kartenabrechnung."; }
    if (whole(m) && Object.keys(o.s).length && !c.left) { parts = split(m, o.s, f.id); }
    [].forEach.call(box.querySelectorAll("[data-part]"), function (x) { var k = x.getAttribute("data-part"); x.textContent = has(parts, k) ? money(parts[k], info.c) : "–"; });
    e = q("#agLeft"); if (e) { e.textContent = c.left ? (c.left > 0 ? "Noch " + money(c.left, f.c) + " zu verteilen." : money(-c.left, f.c) + " zu viel verteilt.") : ""; }
  }
  function save() {
    var c = collect(), was = f.rev;
    if (busy) { return; }
    if (c.e) { err(c.e); return; }
    delete c.o.main;
    q("#agSave").disabled = true;
    write("eintrag", { item: f.id, irev: f.rev, body: seal(stamped(c.o), cur.k) }, function () { if (!was) { listY = 0; } leave(); toastMsg("Gespeichert"); },
      function (m, st) { q("#agSave").disabled = false; conflict(m, st); });
  }

  /* ---------- Mitnehmen ---------- */
  function asText() {
    var l = settle(bal), sum = 0, h = info.t + " – Abrechnung vom " + fDay(iso(new Date())) + "\n\n";
    items.forEach(function (o) { if (o.t === "a") { sum += o.main; } });
    l.forEach(function (x) { h += name(x.von) + " zahlt " + money(x.a, info.c) + " an " + name(x.an) + "\n"; });
    return (h + (l.length ? "" : "Alles ausgeglichen.\n") + "\nZusammen ausgegeben: " + money(sum, info.c)).replace(/\u00a0/g, " ");
  }
  function csvText() {
    /* Semikolon und Komma wie im deutschen Excel. Ein Apostroph vor = + - @, sonst würde eine Tabelle den Text als Formel ausführen. */
    function c(s) { s = String(s == null ? "" : s); if (/^[=+\-@\t\r]/.test(s)) { s = "'" + s; } return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
    var ids = Object.keys(bal), h = [["Tag", "Art", "Wofür", "Bezahlt von", "Betrag", "Währung", "Kurs", "Betrag in " + info.c].concat(ids.map(function (i) { return "Anteil " + name(i); }), ["Notiz", "Zuletzt geändert von"])];
    items.slice().reverse().forEach(function (o) {
      h.push([fDay(o.d), o.t === "r" ? "Rückzahlung" : "Ausgabe", o.w, name(o.p), plain(o.a, o.c), o.c, o.c === info.c ? "" : String(o.r).replace(".", ",") + (o.q ? " " + o.c + " je " + info.c : " " + info.c + " je " + o.c), plain(o.main, info.c)]
        .concat(ids.map(function (i) { return has(o.parts, i) ? plain(o.parts[i], info.c) : ""; }), [o.n, o.by ? name(o.by) : ""]));
    });
    return "\ufeff" + h.map(function (r) { return r.map(c).join(";"); }).join("\r\n") + "\r\n";
  }
  function csv() {
    var b = new w.Blob([csvText()], { type: "text/csv;charset=utf-8" }), n = "ausgaben.csv", a, u;
    if (w.navigator.msSaveOrOpenBlob) { w.navigator.msSaveOrOpenBlob(b, n); return; }
    a = d.createElement("a");
    if (!("download" in a)) { toastMsg("Dieser Browser kann keine Dateien speichern"); return; }
    u = w.URL.createObjectURL(b); a.href = u; a.download = n; a.style.display = "none"; d.body.appendChild(a); a.click(); d.body.removeChild(a);
    setTimeout(function () { w.URL.revokeObjectURL(u); }, 60000);
  }

  w.addEventListener("hashchange", route, false);
  w.addEventListener("focus", refresh, false);
  if (w.location.search.indexOf("test=1") >= 0) { w.__ag = { split: split, settle: settle, parseNum: parseNum, parseRate: parseRate, money: money, seal: seal, open: open, csv: csvText, text: asText, state: function () { return { v: v, info: info, items: items, bal: bal, cur: cur }; } }; }
  route();
})(window, document);
