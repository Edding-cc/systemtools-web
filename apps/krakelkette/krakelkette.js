/* edding – Krakelkette. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/krakelkette/). Braucht design.js, common.js, blockieren.js, offen.js, die Zeichenfläche
   ../montagsmaler/maler.js sowie saetze.js und geraet.js (Runde auf einem Gerät) aus diesem Ordner.

   Stille Post mit Bildern: Satz, Bild, Beschreibung, Bild … Online mit Chat oder am Tisch über /api/krakelkette.php; dort steht auch, was in der
   Ansicht v steckt. Jeder bekommt vom Server nur, was direkt vor ihm kam. Eine Station heißt hier {a: Stelle in v.p, t: "text"|"bild", x: Text, s, aus, h}. */
(function (w, d) {
  "use strict";
  var API = "/api/krakelkette.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", SPIEL = "Krakelkette", MIN = 4, MAX = 10, LANG = 120;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var box = d.getElementById("kk"), code = "", key = "", v = null, timer = 0, laeuft = false, chat = [], chatId = 0, cfgTimer = 0, sig = "";
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code || GERAET.busy(); } };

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
  function brumm(m) { if (w.navigator.vibrate) { try { w.navigator.vibrate(m); } catch (e) {} } }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } }
  function opt(val, cur, text) { return '<option value="' + val + '"' + (String(val) === String(cur) ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function on(id, fn) { var e = $id(id); if (e) { e.onclick = fn; } }
  function enterKey(id, fn) { var e = $id(id); if (e) { e.onkeydown = function (ev) { if (ev.keyCode === 13) { ev.preventDefault(); fn(); } }; } }
  function mitAttr(e, attr, bis) { var t = e.target; while (t && t !== bis && !(t.getAttribute && t.getAttribute(attr) !== null)) { t = t.parentNode; } return t && t !== bis ? t : null; }
  /* nur schreiben, wenn sich etwas ändert: sonst verlieren Knöpfe beim Abfragen den Fokus */
  function setz(id, h) { var e = $id(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } }
  function zeig(id, ja) { var e = $id(id); if (e) { e.style.display = ja ? "" : "none"; } }
  function neuZeichnen(fn) { var a = d.activeElement, id = a && a.id; fn(); if (id && d.activeElement !== a && (a = $id(id))) { try { a.focus(); } catch (e) {} } }
  (function () {
    if (w.UI && w.UI.css) {
      w.UI.css(function (c) {
        return ".kk .pl,.kk-geraete button,.kk-st{background:" + c.sf2 + "}.kk .kk-tg,.kk-kopf{background:" + c.acs + "}.kk .err{color:" + c.err + "}.kk .code{color:" + c.link + "}.kk-geraete button[aria-pressed=true],.kk-st.gut{border-color:" + c.act + "}" +
          ".kk .kk-tg.ok{color:" + c.ok + "}.kk-kopf .zeit.eng{color:" + c.err + "}.kk-herz[aria-pressed=true]{color:" + c.err + "}" +
          ".kk input[type=text],.kk input[type=number],.kk select,.kk textarea{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
      });
    }
    box.className = "kk";
  })();
  function breit(ja) { var h = d.documentElement; h.className = h.className.replace(/ ?\bkk-an\b/g, "") + (ja ? " kk-an" : ""); }

  /* ---------- Teile für Online und ein Gerät ---------- */
  var I = function (p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  var ICON = { radierer: I('<path d="M8 19l-4.5-4.5a2 2 0 0 1 0-2.8l8.200-8.200a2 2 0 0 1 2.800 0l5 5a2 2 0 0 1 0 2.800L12 19H8zM20 19h-9M8 8l7.500 7.500"/>'), eimer: I('<path d="M10 3l9 9-7.500 7.500a2 2 0 0 1-2.800 0l-5.200-5.200a2 2 0 0 1 0-2.800L12 5M4 13h14"/><path d="M20.500 16.500c1 1.500 1.500 2.300 1.500 3a1.500 1.500 0 0 1-3 0c0-.7.5-1.500 1.500-3z" fill="currentColor"/>'),
    zurueck: I('<path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2"/>'), leeren: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>') };
  function werkHtml() {
    var h = '<div class="kk-farben" role="group" aria-label="Farbe">', i;
    for (i = 0; i < MALER.FARBE.length; i++) { h += '<button type="button" data-f="' + i + '" aria-label="' + MALER.FARBE[i][0] + '" title="' + MALER.FARBE[i][0] + '"><span style="background:' + MALER.FARBE[i][1] + '"></span></button>'; }
    h += '</div><div class="kk-geraete" role="group" aria-label="Werkzeug">';
    for (i = 0; i < MALER.DICKE.length; i++) { h += '<button type="button" data-d="' + i + '" aria-label="Stift ' + MALER.DICKE[i][0] + '" title="' + MALER.DICKE[i][0] + '"><em style="width:' + [5, 9, 15, 23][i] + "px;height:" + [5, 9, 15, 23][i] + 'px"></em></button>'; }
    return h + '<button type="button" data-a="radierer" aria-label="Radierer" title="Radierer">' + ICON.radierer + '</button><button type="button" data-a="eimer" aria-label="Fläche füllen" title="Fläche füllen">' + ICON.eimer +
      '</button><button type="button" data-t="zurueck" aria-label="Rückgängig" title="Rückgängig">' + ICON.zurueck + '</button><button type="button" data-t="leeren" aria-label="Leeren" title="Leeren">' + ICON.leeren + "</button></div>";
  }
  /* Werkzeugleiste an eine Zeichenfläche binden */
  function werkAn(el, m) {
    var s = m.stift({ farbe: 0, dicke: 1, art: "stift" });
    function zeigen() {
      var b = el.getElementsByTagName("button"), i, x;
      for (i = 0; i < b.length; i++) {
        x = b[i].getAttribute("data-f"); if (x !== null) { b[i].setAttribute("aria-pressed", +x === s.farbe && s.art !== "radierer" ? "true" : "false"); }
        x = b[i].getAttribute("data-d"); if (x !== null) { b[i].setAttribute("aria-pressed", +x === s.dicke && s.art !== "eimer" ? "true" : "false"); }
        x = b[i].getAttribute("data-a"); if (x !== null) { b[i].setAttribute("aria-pressed", x === s.art ? "true" : "false"); }
      }
    }
    el.onclick = function (e) {
      var b = mitAttr(e, "type", el), x;
      if (!b) { return; }
      if ((x = b.getAttribute("data-f")) !== null) { s.farbe = +x; if (s.art === "radierer") { s.art = "stift"; } }
      else if ((x = b.getAttribute("data-d")) !== null) { s.dicke = +x; if (s.art === "eimer") { s.art = "stift"; } }
      else if ((x = b.getAttribute("data-a")) !== null) { s.art = s.art === x ? "stift" : x; }
      else if (b.getAttribute("data-t") === "zurueck") { m.zurueck(); } else { m.wisch(); }
      zeigen();
    };
    zeigen();
  }
  /* Bildgröße: so breit wie möglich, aber so, dass Wort, Bild und Bedienung auf den Schirm passen */
  function groesse(el, platz) {
    if (!el) { return; }
    var b = el.parentNode.clientWidth, h = Math.max(200, w.innerHeight - platz);
    el.style.width = Math.floor(Math.min(b, h * 4 / 3)) + "px";
  }
  /* Befehle einer Zeichnung auf das kürzen, was am Ende noch zu sehen ist: so malt sie sich beim Auflösen ohne Umwege nach */
  function rein(ops) {
    var o = [], i, x;
    for (i = 0; i < ops.length; i++) {
      x = ops[i];
      if (x[0] === "u") { o.pop(); } else if (x[0] === "+") { if (o.length && o[o.length - 1][0] === "l") { o[o.length - 1][3] = o[o.length - 1][3].concat(x[1]); } } else { o.push(x[0] === "l" ? ["l", x[1], x[2], x[3].slice()] : x); }
    }
    for (i = o.length - 1; i >= 0; i--) { if (o[i][0] === "x") { return o.slice(i + 1); } }
    return o;
  }
  /* Eine Station der aufgelösten Kette. o = {name, kopf (Zusatz), fuss (Knöpfe), gut} */
  function stationHtml(x, i, o) {
    return '<div class="kk-st' + (o.gut ? " gut" : "") + '" data-i="' + i + '"><div class="kk-von"><span>' + esc(o.name) + (x.s === 0 ? " beginnt" : x.t === "bild" ? " malt" : " schreibt") + "</span>" + (o.kopf || "") + "</div>" +
      (x.aus ? '<p class="muted">Vom Gastgeber ausgeblendet</p>' : x.t === "bild" ? '<canvas width="800" height="600" aria-label="Zeichnung von ' + esc(o.name) + '"></canvas>' : '<p class="kk-satz">' + esc(x.x) + "</p>") + (o.fuss || "") + "</div>";
  }
  var HERZ = I('<path d="M12 20.500C5 15.500 2.500 12 2.500 8.500a4.700 4.700 0 0 1 9.500-1.300 4.700 4.700 0 0 1 9.500 1.300c0 3.500-2.500 7-9.500 12z"/>');
  function herzen(n) { return n + (n === 1 ? " Herz" : " Herzen"); }
  function rangHtml(a) {
    var h = "", i, platz = 0, s = a.slice().sort(function (x, y) { return y.pts - x.pts; });
    for (i = 0; i < s.length; i++) {
      if (!i || s[i].pts !== s[i - 1].pts) { platz = i + 1; }
      h += '<div class="pl' + (s[i].aus ? " aus" : "") + '"><span class="platz">' + platz + '.</span><span class="nm">' + esc(s[i].name) + (s[i].x || "") + "</span>" + (s[i].tg || "") + '<span class="kk-tg">' + herzen(s[i].pts) + "</span>" + (s[i].d || "") + "</div>";
    }
    return h;
  }
  function siegHtml(a) {
    var m = 0, s = [];
    a.forEach(function (p) { if (p.pts > m) { m = p.pts; s = []; } if (p.pts === m && m) { s.push(p.name); } });
    return !s.length ? "Diesmal gab es keine Herzen" : s.length === 1 ? s[0] + " gewinnt mit " + (m === 1 ? "einem Herz" : m + " Herzen") + "!" : s.slice(0, -1).join(", ") + " und " + s[s.length - 1] + " gewinnen mit je " + (m === 1 ? "einem Herz" : m + " Herzen") + "!";
  }
  /* Ganze Kette als ein Bild, ohne Namen. st = Stationen, ops(i) = Zeichenbefehle */
  function kettenBild(st, ops) {
    var B = 800, R = 40, teile = [], y = 96, c = d.createElement("canvas"), x = c.getContext("2d"), F = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif", k;
    function zeilen(t) {
      var o = [], z = "", l = t.split(" "), i, wort;
      for (i = 0; i < l.length; i++) {
        wort = l[i];
        while (x.measureText(wort).width > B - 2 * R - 40) { for (k = wort.length - 1; k > 1 && x.measureText(wort.slice(0, k)).width > B - 2 * R - 40; k--) {} if (z) { o.push(z); z = ""; } o.push(wort.slice(0, k)); wort = wort.slice(k); }
        if (z && x.measureText(z + " " + wort).width > B - 2 * R - 40) { o.push(z); z = wort; } else { z = z ? z + " " + wort : wort; }
      }
      if (z) { o.push(z); }
      return o;
    }
    x.font = "600 30px " + F;
    st.forEach(function (s, i) {
      if (s.aus || (s.t === "bild" && !ops(i))) { return; }
      var t = s.t === "bild" ? { b: ops(i), h: 540 } : { z: zeilen(s.x) };
      if (t.z) { t.h = t.z.length * 40 + 36; }
      t.y = y; y += t.h + 34; teile.push(t);
    });
    k = Math.min(1, 4000 / y);                                        // Windows Phone schafft keine höheren Bilder
    c.width = Math.round(B * k); c.height = Math.round(y * k); x.scale(k, k);
    x.fillStyle = "#f4efe6"; x.fillRect(0, 0, B, y); x.fillStyle = "#3b2f5c"; x.font = "800 38px " + F; x.textAlign = "center"; x.fillText(SPIEL, B / 2, 62);
    teile.forEach(function (t, n) {
      if (n) { x.strokeStyle = "#a99bc4"; x.lineWidth = 5; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(B / 2, t.y - 29); x.lineTo(B / 2, t.y - 8); x.moveTo(B / 2 - 8, t.y - 15); x.lineTo(B / 2, t.y - 7); x.lineTo(B / 2 + 8, t.y - 15); x.stroke(); }
      x.fillStyle = "#ffffff"; x.fillRect(R, t.y, B - 2 * R, t.h); x.strokeStyle = "#d8cfe6"; x.lineWidth = 2; x.strokeRect(R, t.y, B - 2 * R, t.h);
      if (t.z) { x.fillStyle = "#221a38"; x.font = "600 30px " + F; t.z.forEach(function (z, j) { x.fillText(z, B / 2, t.y + 48 + j * 40); }); return; }
      var b = d.createElement("canvas"); b.width = MALER.B; b.height = MALER.H; MALER.klein(b, t.b); x.drawImage(b, R + 1, t.y + 1, B - 2 * R - 2, t.h - 2);
    });
    return c;
  }
  function gross(c, titel) {
    var o = d.createElement("div"), url = c.toDataURL("image/png"), vor = d.activeElement, bs, datei = "krakelkette-" + titel.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "") + ".png";
    o.className = "kk-gross kk"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", "Kette als Bild");
    o.innerHTML = '<p><a class="btn" style="text-decoration:none;display:inline-block;line-height:24px">Als PNG speichern</a><button type="button" class="btn text">Schließen</button></p><p style="font-size:14px">Klappt das Speichern nicht, drück lange auf das Bild. Namen stehen nicht darauf.</p><img alt="Die ganze Kette als Bild">';
    o.getElementsByTagName("img")[0].src = url;
    bs = o.getElementsByTagName("a")[0]; bs.href = url; bs.setAttribute("download", datei);
    bs.onclick = function (e) { if (c.msToBlob && w.navigator.msSaveBlob) { e.preventDefault(); try { w.navigator.msSaveBlob(c.msToBlob(), datei); } catch (x) {} } };
    function zu() { d.removeEventListener("keydown", taste, false); if (o.parentNode) { d.body.removeChild(o); } if (vor) { try { vor.focus(); } catch (x) {} } }
    function taste(e) { if (e.keyCode === 27) { zu(); } }
    o.onclick = function (e) { if (e.target === o || e.target === o.getElementsByTagName("button")[0]) { zu(); } };
    d.addEventListener("keydown", taste, false); d.body.appendChild(o); o.getElementsByTagName("button")[0].focus();
  }
  /* Einstellungen für beide Arten; local = ein Gerät */
  function cfgHtml(c, local) {
    function zahl(id, t, x, lo, hi) { return "<label>" + t + '<input type="number" id="' + id + '" min="' + lo + '" max="' + hi + '" value="' + x + '"></label>'; }
    return '<div class="card">' + (local ? "" : '<label for="cMode">Spielart</label><select id="cMode">' + opt("online", c.mode, "Online – jeder, wo er will, mit Chat") + opt("tisch", c.mode, "Am Tisch – ohne Chat") + "</select>") +
      '<div class="row nums">' + zahl("cT1", "Satz (Sekunden)", c.t1, 20, 120) + zahl("cT2", "Malen (Sekunden)", c.t2, 30, 240) + zahl("cT3", "Beschreiben (Sekunden)", c.t3, 20, 120) + "</div>" +
      '<p class="muted" style="margin:0">' + (local ? "Die Zeit läuft erst, wenn der Nächste das Gerät hat." : "Sind alle früher fertig, geht es sofort weiter.") + "</p></div>";
  }
  function cfgBinden(c, save) {
    function b(id, k, lo, hi) { var e = $id(id); if (e) { e.onchange = function () { if (lo) { c[k] = Math.max(lo, Math.min(hi, parseInt(e.value, 10) || c[k])); e.value = c[k]; } else { c[k] = e.value; } save(); }; } }
    b("cMode", "mode"); b("cT1", "t1", 20, 120); b("cT2", "t2", 30, 240); b("cT3", "t3", 20, 120);
  }

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); code = key = ""; v = null; sig = ""; m = null; bilder = {}; breit(false); ls("kk.game", null); box.onclick = null;
    var h = '<canvas class="held" id="kHeld" width="800" height="300" aria-hidden="true"></canvas><h2>Stille Post mit Bildern</h2>' +
      '<p class="muted">Du schreibst einen Satz, der Nächste malt ihn, der Übernächste beschreibt nur das Bild, und so geht es weiter. Am Ende seht ihr gemeinsam, was aus den Sätzen geworden ist.</p>';
    if (server) {
      h += '<p class="muted">' + MIN + " bis " + MAX + ' Leute, jeder am eigenen Gerät.</p><button type="button" class="btn big" id="bNew">Runde erstellen</button>' +
        '<div class="row"><input type="text" id="bCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="bJoin">Beitreten</button></div><div id="bOffen"></div>';
    } else { h += '<p class="muted">Mit eigenem Gerät je Mitspieler geht es nur auf dem edding-Server (edding.sytes.net).</p>'; }
    h += '<p class="err" id="bErr">' + esc(msg || "") + '</p><button type="button" class="btn tonal big" id="bLocal">Auf einem Gerät spielen</button><p class="muted">Zum Herumreichen, geht auch ohne Internet.</p>';
    box.innerHTML = h; held($id("kHeld"));
    on("bNew", function () { needName(function () { anmelden({ a: "create" }, function (e, r) { if (e) { home(e); return; } betreten(r); }); }); });
    on("bJoin", function () { join($id("bCode").value); });
    enterKey("bCode", function () { join($id("bCode").value); });
    if (w.OFFEN) { w.OFFEN.liste($id("bOffen"), "krakelkette", offenJoin); }
    on("bLocal", function () { stop(); GERAET.auf(); });
  }
  /* Titelbild: drei Zettel, von Zettel zu Zettel geht etwas verloren */
  function held(c) {
    var x = c.getContext("2d"), f = MALER.FARBE, F = "'Comic Sans MS','Segoe Print',sans-serif";
    function s(farbe, dick, p) { x.strokeStyle = f[farbe][1]; x.lineWidth = dick; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(p[0], p[1]); for (var k = 2; k < p.length; k += 2) { x.lineTo(p[k], p[k + 1]); } x.stroke(); }
    function r(farbe, dick, mx, my, rx, ry, voll) { x.beginPath(); for (var k = 0; k <= 40; k++) { x.lineTo(mx + Math.cos(k * Math.PI / 20) * rx * (1 + .02 * Math.sin(k)), my + Math.sin(k * Math.PI / 20) * ry); } if (voll !== undefined) { x.fillStyle = f[voll][1]; x.fill(); } x.strokeStyle = f[farbe][1]; x.lineWidth = dick; x.stroke(); }
    function zettel(mx, wi, he, dreh, farbe) { x.save(); x.translate(mx, 150); x.rotate(dreh); x.fillStyle = "rgba(0,0,0,.14)"; x.fillRect(-wi / 2 + 5, -he / 2 + 7, wi, he); x.fillStyle = farbe; x.fillRect(-wi / 2, -he / 2, wi, he); }
    function text(z, farbe) { x.fillStyle = f[farbe][1]; x.font = "700 27px " + F; x.textAlign = "center"; for (var i = 0; i < z.length; i++) { x.fillText(z[i], 0, (i - (z.length - 1) / 2) * 38 + 9); } }
    x.fillStyle = "#efe7fb"; x.fillRect(0, 0, 800, 300);
    zettel(112, 178, 168, -.06, "#fff7c9"); text(["Eine Katze", "fährt Rad"], 0); x.restore();
    zettel(400, 270, 236, .025, "#ffffff");
    r(0, 6, -58, 62, 34, 34); r(0, 6, 62, 62, 34, 34); s(2, 7, [-58, 62, -22, 14, 40, 14, 62, 62, 8, 62, -22, 14]); s(0, 6, [40, 14, 48, -8, 66, -10]);
    r(0, 6, -16, -14, 34, 24, 3); r(0, 6, 26, -52, 25, 22, 3); s(0, 6, [8, -68, 6, -92, 24, -74]); s(0, 6, [34, -73, 50, -90, 48, -64]); r(0, 3, 19, -55, 3, 3, 0); r(0, 3, 35, -55, 3, 3, 0); s(0, 4, [22, -43, 27, -40, 32, -43]);
    s(0, 6, [-48, -20, -78, -34, -72, -66, -88, -80]); s(0, 6, [6, 2, 34, 2, 46, -2]); s(0, 6, [-20, 10, -4, 36, 6, 60]); s(5, 7, [-124, 100, -40, 96, 50, 101, 124, 97]);
    x.restore();
    zettel(688, 178, 168, .05, "#d5f3df"); text(["Ein Fuchs", "putzt eine", "Brille"], 0); x.restore();
    s(8, 8, [216, 158, 246, 150]); s(8, 8, [234, 138, 248, 150, 238, 164]); s(8, 8, [552, 150, 584, 156]); s(8, 8, [573, 142, 586, 156, 570, 168]);
  }
  function err(t) { var e = $id("bErr"); if (e) { e.innerHTML = esc(t); } else if (t) { toastMsg(t); } }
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
        '<div class="row"><input type="text" id="bLink" maxlength="9" placeholder="Code" aria-label="Übertragungscode" style="max-width:160px"><button type="button" class="btn tonal" id="bLinkGo">Übernehmen</button></div>' +
        '<button type="button" class="btn text" id="bBack">Zurück</button><p class="err" id="bErr"></p>';
      function got(e2, r2) { if (e2) { err(e2); return; } ls("lb.token", r2.token); ls("lb.name", r2.name); next(); }
      on("bBack", function () { home(); });
      on("bNameGo", function () { anmelden({ a: "register", name: trim($id("bName").value) }, got); }); enterKey("bName", function () { $id("bNameGo").onclick(); });
      on("bLinkGo", function () { anmelden({ a: "claim", code: String($id("bLink").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") }, got); });
    });
  }
  function betreten(r) { stop(); chat = []; chatId = 0; sig = ""; v = null; m = null; bilder = {}; code = r.code; key = r.key; ls("kk.game", code); box.innerHTML = '<p class="muted">Verbinde …</p>'; poll(); }
  function verlassen() { var p = { a: "leave", code: code, key: key }; home(); post(API, p, function () {}); }

  /* ---------- Blockierte Personen (wie beim Werwolf) ---------- */
  var frage = null, frageId = 0;
  function blocked(pid) { return !!(v && v.blk && v.blk.indexOf(pid) >= 0); }
  function dots(pid, name) { return w.BL && v.blk && pid && pid !== v.my ? w.BL.btn("data-bl", pid + "|" + name, name) : ""; }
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

  /* ---------- Verbindung ----------
     Eigene Zeichnung: ab = so viele Befehle hat der Server schon, unterwegs = abgeschickt, aber noch nicht bestätigt (geht nach einem Fehler noch einmal hinaus).
     brauche = nach dem Neuladen kommt die eigene Zeichnung vom Server (o = 1). bilder = geholte Zeichnungen der anderen, Schlüssel "k-i". */
  var m = null, ab = 0, unterwegs = null, brauche = false, malT = 0, bilder = {}, danach = null, gibtAb = false;
  function stop() { clearTimeout(timer); clearInterval(malT); timer = malT = 0; laeuft = false; }
  function anfrage(p, cb) {
    var my = code;
    p.code = code; p.key = key; p.c = chatId; if (brauche || !v) { p.o = 1; }
    post(API, p, function (e, r, s) { if (code === my && code) { cb(e, r, s); } });
  }
  function poll() {
    clearTimeout(timer);
    if (laeuft || !code) { return; }
    laeuft = true;
    anfrage({ a: "s" }, function (e, r, status) {
      laeuft = false;
      if (e && (status === 404 || status === 403)) {
        if (v && v.status === "done" && status === 404) { stop(); code = ""; ls("kk.game", null); zeig("kSag", false); setz("kEndeInfo", "Der Server hat die Runde inzwischen gelöscht. Was hier noch steht, ist nur noch auf deinem Gerät."); zeig("mAgain", false); return; }
        home(e); return;
      }
      if (e) { setz("kNetz", "Keine Verbindung, ich versuche es weiter …"); timer = setTimeout(poll, 1500); return; }
      update(r); weiter();
    });
  }
  function weiter() { clearTimeout(timer); timer = setTimeout(poll, d.hidden ? 2000 : v.status === "done" ? 4000 : v.status === "lobby" ? 1500 : 900); }
  function senden(p, cb) { anfrage(p, function (e, r) { if (e) { err(e); } else { update(r); } if (cb) { cb(e, r); } }); }
  function spielt() { return !!v && (v.phase === "satz" || v.phase === "runde"); }
  function malSenden() {
    if (!m || brauche || unterwegs || !v || !v.auf || v.auf.art !== "bild") { return; }
    var a = m.holen(), n = v.n;
    if (!a.length) { if (danach) { a = danach; danach = null; a(); } return; }
    unterwegs = a; err(""); los();
    function los() {
      anfrage({ a: "mal", n: n, ab: ab, ops: JSON.stringify(unterwegs) }, function (e, r, s) {
        if (!v || v.n !== n || !unterwegs) { return; }                                // schon die nächste Aufgabe
        if (e && (s === 0 || s >= 500 || s === 429)) { setTimeout(function () { if (v && v.n === n && unterwegs) { los(); } }, 1000); return; }
        if (e) { unterwegs = null; m.an(false); toastMsg(e); return; }
        ab += unterwegs.length; unterwegs = null; update(r); weiter(); if (danach) { malSenden(); }
      });
    }
  }
  /* Zeichnung an Stelle i der Kette k holen; cb bekommt nur, was am Ende zu sehen ist */
  function holeBild(k, i, cb) {
    var q = k + "-" + i, my = code;
    if (bilder[q]) { cb(bilder[q]); return; }
    post(API, { a: "bild", code: code, key: key, k: k, i: i }, function (e, r, s) {
      if (code !== my) { return; }
      if (e) { if (s === 0 || s === 429 || s >= 500) { setTimeout(function () { if (code === my) { holeBild(k, i, cb); } }, 1500); } return; }
      bilder[q] = rein(r.ops); cb(bilder[q]);
    });
  }

  var ende = 0, sekunde = -1;
  function update(r) {
    var i, alt = v, news = false;
    if (r.chat) { for (i = 0; i < r.chat.length; i++) { if (r.chat[i].id > chatId) { chat.push(r.chat[i]); chatId = r.chat[i].id; news = true; } } }
    if (alt && r.now < alt.now) { if (news) { chatZeigen(); } return; }             // ältere Antwort, die später kam
    v = r; setz("kNetz", ""); fragen(r);
    if (r.status === "lobby") { m = null; bilder = {}; breit(false); lobby(!alt || alt.status !== "lobby"); if (news) { chatZeigen(); } return; }
    if (!$id("kSpiel")) { alt = null; spielBauen(); }
    ende = r.left === null ? 0 : +new Date() + r.left * 1000;
    spiel(alt && alt.status !== "lobby" ? alt : null);
    if (news || !alt || alt.status === "lobby") { chatZeigen(); }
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
  function tippt() { var a = d.activeElement; return a && box.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "checkbox"; }
  function lobby(ganz) {
    var s = JSON.stringify([v.cfg, v.m, v.host, v.blk, v.offen, v.fremd]);
    if (!ganz && (s === sig || tippt() || cfgTimer)) { return; }
    sig = s; neuZeichnen(lobbyBauen);
  }
  var SAGEN = '<div class="row"><input type="text" class="grow" id="kMsg" maxlength="300" autocomplete="off" enterkeyhint="send" placeholder="Nachricht" aria-label="Nachricht"><button type="button" class="btn" id="kSend">Senden</button></div><div class="kk-chat card" id="kChat" role="log" aria-label="Chat"></div>';
  function lobbyBauen() {
    var c = v.cfg, h, i, x, n = v.m.length, halb = $id("kMsg") ? $id("kMsg").value : "";
    h = '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + '</h3><p class="muted">Mitspieler öffnen ' + SPIEL + ', tippen auf „Beitreten“ und geben den Code ein – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="bQr"></span><button type="button" class="btn tonal" id="bCopy" style="margin-top:8px">Link kopieren</button></div>';
    h += "<h3>Mitspieler (" + n + " von " + MAX + ")</h3>";
    for (i = 0; i < n; i++) {
      x = v.m[i];
      h += '<div class="pl"><span class="nm">' + esc(x.name) + blTag(x.pid) + (w.OFFEN ? w.OFFEN.tag(v, x.pid) : "") + "</span>" + (x.on ? "" : '<span class="kk-tg">nicht da</span>') + (x.host ? '<span class="kk-tg">Gastgeber</span>' : "") +
        (v.host && !x.host ? '<button type="button" class="btn text" data-kick="' + x.pid + '" style="min-height:32px;padding:4px 10px">entfernen</button>' : "") + dots(x.pid, x.name) + "</div>";
    }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    h += "<h3>Einstellungen</h3>";
    if (!v.host) {
      h += '<div class="card"><p><b>' + (c.mode === "online" ? "Online, mit Chat" : "Am Tisch, ohne Chat") + "</b></p><p>Satz " + c.t1 + " · Malen " + c.t2 + " · Beschreiben " + c.t3 + ' Sekunden</p><p class="muted">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>";
    } else {
      h += cfgHtml(c, false) + '<button type="button" class="btn big" id="bStart"' + (n < MIN ? " disabled" : "") + ">Spiel starten</button>" + (n < MIN ? '<p class="muted">Es braucht mindestens ' + MIN + " Mitspieler.</p>" : "");
    }
    h += '<p class="err" id="bErr"></p>' + (c.mode === "online" ? "<h3>Chat</h3>" + SAGEN + '<p class="muted">Beim Malen und Beschreiben ist der Chat zu, damit niemand etwas verrät.</p>' : "") + '<button type="button" class="btn text" id="bLeave">Runde verlassen</button>';
    box.innerHTML = h;
    if (c.mode === "online") { on("kSend", sagen); enterKey("kMsg", sagen); $id("kMsg").value = halb; chatZeigen(); }
    withQr(function () {
      try { var qr = w.qrcode(0, "M"), el = $id("bQr"); qr.addData(joinUrl()); qr.make(); if (el) { el.innerHTML = '<img class="qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">'; } } catch (e) {}
    });
    on("bCopy", function () { var u = joinUrl(); if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(function () { toastMsg("Link kopiert"); }, function () { w.prompt("Link:", u); }); } else { w.prompt("Link:", u); } });
    if (w.OFFEN) { w.OFFEN.bind(box, function (an) { senden({ a: "offen", an: an }); }); }
    on("bLeave", function () { if (w.confirm("Runde verlassen?")) { verlassen(); } });
    box.onclick = function (e) {
      var kb = mitAttr(e, "data-kick", box), bl = mitAttr(e, "data-bl", box), a = mitAttr(e, "data-auf", box);
      if (bl) { blToggle(bl.getAttribute("data-bl")); } else if (kb) { senden({ a: "kick", who: kb.getAttribute("data-kick") }); } else if (a) { aufklappen(a); }
    };
    if (!v.host) { return; }
    var nc = JSON.parse(JSON.stringify(c));
    function save(cb) { clearTimeout(cfgTimer); cfgTimer = 0; senden({ a: "cfg", cfg: JSON.stringify(nc) }, function (e) { if (cb && !e) { cb(); } }); }
    cfgBinden(nc, function () { clearTimeout(cfgTimer); cfgTimer = setTimeout(save, 300); });
    on("bStart", function () { save(function () { senden({ a: "start" }); }); });
  }

  /* ---------- Spiel ---------- */
  function spielBauen() {
    aufgabe = ""; kette = null; m = null;
    box.innerHTML = '<div id="kSpiel"><div class="kk-spalten"><div class="kk-links"><div id="kFeld"></div><p class="err" id="bErr"></p><p class="err" id="kNetz"></p></div>' +
      '<div class="kk-rechts"><h3 id="kPT"></h3><div id="kLeute"></div><div id="kSag"><h3>Chat</h3>' + SAGEN + '</div><div id="kMenu"></div></div></div></div>';
    breit(true);
    clearInterval(malT); malT = setInterval(malSenden, 400);
    on("kSend", sagen); enterKey("kMsg", sagen);
    box.onclick = klick;
  }
  function klick(e) {
    var a, x;
    if ((a = mitAttr(e, "data-bl", box))) { blToggle(a.getAttribute("data-bl")); }
    else if ((a = mitAttr(e, "data-auf", box))) { aufklappen(a); }
    else if ((a = mitAttr(e, "data-satz", box))) { x = $id("kText"); if (x && !x.disabled) { ton("klick"); x.value = v.auf.offers[+a.getAttribute("data-satz")]; zaehlen(); entwurf(); } }
    else if ((a = mitAttr(e, "data-herz", box))) { ton("klick"); senden({ a: "herz", k: v.kette.k, i: a.getAttribute("data-herz") }); }
    else if ((a = mitAttr(e, "data-aus", box))) { x = a.getAttribute("data-aus").split("-"); senden({ a: "aus", k: x[0], i: x[1], an: x[2] }); }
    else if ((a = mitAttr(e, "data-png", box))) { x = v.ketten[+a.getAttribute("data-png")]; gross(kettenBild(x.st, function (i) { return bilder[x.k + "-" + i]; }), x.st[0].aus ? "kette" : x.st[0].x); }
    else if ((a = mitAttr(e, "data-kette", box))) { ketteAuf(+a.getAttribute("data-kette")); }
    else if ((a = mitAttr(e, "id", box))) {
      a = a.id;
      if (a === "kFertig") { fertig(); }
      else if (a === "kDoch") { senden({ a: "doch", n: v.n }); }
      else if (a === "kWeiter") { senden({ a: "weiter", wo: v.wo }); }
      else if (a === "kAus") { if (w.confirm("Spiel für alle beenden?")) { senden({ a: "ende" }); } }
      else if (a === "kRaus") { if (v.status === "done" || w.confirm("Runde verlassen? Du kannst danach nicht zurück.")) { if (code) { verlassen(); } else { home(); } } }
      else if (a === "mAgain") { senden({ a: "again" }); }
    }
  }
  function spiel(alt) {
    var ph = v.phase, chatDa = v.cfg.mode === "online" && v.write;
    zeig("kSag", chatDa);
    if (spielt()) { aufgabeZeigen(); }
    else if (ph === "ende") { schluss(!alt || alt.phase !== "ende"); }
    else { ketteZeigen(alt); }
    leute(); knoepfe(); uhr();
  }
  function leute() {
    var ph = v.phase, s = spielt();
    setz("kPT", s ? "Mitspieler" : ph === "ende" ? "Endstand" : "Herzen");
    var l = v.p.map(function (p, i) {
      return { name: p.name, pts: p.pts || 0, aus: p.weg || (!p.on && ph !== "ende"), d: dots(p.pid, p.name), x: (i === v.me ? " (du)" : "") + blTag(p.pid) + (p.weg ? " <small>ist gegangen</small>" : !p.on && ph !== "ende" ? " <small>nicht da</small>" : ""),
        tg: p.fertig ? '<span class="kk-tg ok">' + (s ? "fertig" : "gewählt") + "</span>" : "" };
    });
    setz("kLeute", s ? l.map(function (p) { return '<div class="pl' + (p.aus ? " aus" : "") + '"><span class="nm">' + esc(p.name) + p.x + "</span>" + p.tg + p.d + "</div>"; }).join("") : rangHtml(l));
  }
  function knoepfe() { setz("kMenu", v.phase === "ende" ? "" : '<button type="button" class="btn text" id="kRaus">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" id="kAus">Spiel für alle beenden</button>' : "")); }
  function uhr() {
    var e = $id("kZeit"), s; if (!e || !v || v.status !== "running") { return; }
    s = ende ? Math.max(0, Math.ceil((ende - new Date()) / 1000)) : 0;
    if (!spielt()) { e.innerHTML = v.phase === "herz" ? s : ""; return; }
    e.innerHTML = s; e.className = "zeit" + (s <= 10 ? " eng" : "");
    if (v.auf && !v.auf.fertig) {
      if (s !== sekunde && s <= 5 && s > 0 && sekunde > 0) { ton("tick"); }
      if (!s && sekunde > 0) { ton("aus"); entwurf(true); if (m) { m.an(false); malSenden(); } if ($id("kText")) { $id("kText").disabled = true; } }   // der Server wartet noch einen Augenblick auf die letzten Striche
    }
    sekunde = s;
  }
  setInterval(uhr, 250);

  /* ---------- Schreiben und Malen ---------- */
  var aufgabe = "", entwurfT = 0, gemerkt = "";
  function kopfHtml(klein, gross) { return '<div class="kk-kopf" id="kKopf"><div><small>' + klein + '</small><div class="kk-gr' + (gross.length > 60 ? " lang" : "") + '">' + gross + '</div></div><div class="zeit" id="kZeit"></div></div>'; }
  function feldHtml(ph, x) { return '<textarea id="kText" rows="2" maxlength="' + LANG + '" placeholder="' + ph + '" aria-label="' + ph + '">' + esc(x) + '</textarea><div class="row"><button type="button" class="btn grow" id="kFertig">Fertig</button><span class="muted" id="kZahl"></span></div>'; }
  function aufgabeZeigen() {
    var a = v.auf, id = v.n + (a ? a.art : "-"), h, neu = id !== aufgabe, schritt = "Schritt " + (v.s + 1) + " von " + (v.last + 1), l;
    if (neu) {
      aufgabe = id; m = null; ab = 0; unterwegs = null; brauche = false; danach = null; gibtAb = false; sekunde = -1; gemerkt = a ? a.x : ""; clearTimeout(entwurfT); entwurfT = 0; err("");
      if (!a) { h = kopfHtml(schritt, "Du setzt diesmal aus"); }
      else if (v.phase === "satz") { h = kopfHtml(schritt, "Womit beginnt deine Kette?") + '<div id="kArbeit"><p class="muted">Such dir einen Satz aus oder schreib selbst einen, den man malen kann.</p>' + a.offers.map(function (o, i) { return '<button type="button" class="btn tonal kk-vor" data-satz="' + i + '">' + esc(o) + "</button>"; }).join("") + feldHtml("Dein Satz", a.x) + "</div>"; }
      else if (a.art === "bild") { h = kopfHtml(schritt + (a.eigen ? " · mal deinen eigenen Satz" : " · mal das"), esc(a.vor)) + '<div class="kk-bild" id="kBild"><canvas id="kCv" aria-label="Zeichenfläche"></canvas></div><div id="kArbeit"><div id="kWerk">' + werkHtml() + '</div><button type="button" class="btn big" id="kFertig">Fertig</button></div>'; }
      else { h = kopfHtml(schritt, "Was siehst du? Beschreib es in einem Satz.") + '<div class="kk-bild" id="kBild"><canvas id="kCv" aria-label="Zeichnung, die du beschreiben sollst"></canvas></div><div id="kArbeit">' + feldHtml("Was ist zu sehen?", a.x) + "</div>"; }
      setz("kFeld", h + '<div id="kWarte"></div>'); $id("kFeld")._h = null;
      if (a && a.art === "bild") { m = MALER.neu($id("kCv")); werkAn($id("kWerk"), m); brauche = a.opn > 0; }
      else if (a && v.phase === "runde") { var c = MALER.neu($id("kCv")), n = v.n; holeBild(a.k, a.i, function (ops) { if (v && v.n === n) { c.alle(ops); } }); }
      if ($id("kText")) { zaehlen(); $id("kText").oninput = function () { zaehlen(); clearTimeout(entwurfT); entwurfT = setTimeout(entwurf, 700); }; enterKey("kText", fertig); }
      passt(); ton(a ? "dran" : "klick"); if (a) { brumm([120, 80, 120]); }
      if (w.scrollTo) { w.scrollTo(0, 0); }
      if ($id("kText") && !("ontouchstart" in w)) { try { $id("kText").focus(); } catch (e) {} }
    }
    if (brauche && v.ops) { m.alle(v.ops); ab = a.opn; brauche = false; }
    if (!a) { return; }
    if (m) { m.an(!a.fertig && !gibtAb && !brauche && !(ende && ende <= +new Date())); }
    zeig("kArbeit", !a.fertig);
    l = v.p.filter(function (p) { return p.on && !p.weg && !p.fertig; }).map(function (p) { return esc(p.name); });
    setz("kWarte", a.fertig ? '<div class="card"><p><b>Abgegeben.</b> ' + (l.length ? "Es fehlt noch: " + l.join(", ") : "Gleich geht es weiter.") + "</p>" + (a.art === "text" ? '<p class="kk-satz">' + esc(a.x) + "</p>" : "") + '<button type="button" class="btn text" id="kDoch">Doch noch ändern</button></div>' : "");
  }
  function zaehlen() { var e = $id("kText"); if (e) { setz("kZahl", e.value.length + " von " + LANG); } }
  function entwurf(sofort) {
    var e = $id("kText"), x = e ? trim(e.value) : "";
    clearTimeout(entwurfT); entwurfT = 0;
    if (!e || !spielt() || !v.auf || v.auf.fertig || (x === gemerkt && sofort !== true)) { return; }
    gemerkt = x; anfrage({ a: "text", n: v.n, x: x }, function (er, r, s) { if (er && (s === 0 || s >= 500 || s === 429)) { gemerkt = null; entwurfT = setTimeout(entwurf, 1000); } });
  }
  function fertig() {
    var e = $id("kText"), n = v.n, x;
    if (!v.auf || v.auf.fertig) { return; }
    err("");
    if (e) {
      x = trim(e.value); if (!x) { err("Schreib zuerst etwas."); return; }
      clearTimeout(entwurfT); entwurfT = 0; gemerkt = x; ton("klick"); senden({ a: "text", n: n, x: x, fertig: 1 }); return;
    }
    if (!m || brauche) { return; }
    if (m.leere()) { err("Mal zuerst etwas."); return; }
    gibtAb = true; m.an(false); ton("klick");
    danach = function () { senden({ a: "fertig", n: n }, function (er) { if (v && v.n === n) { gibtAb = false; if (er && m) { m.an(true); } } }); };   // erst, wenn der letzte Strich angekommen ist
    malSenden();
  }
  function passt() {
    var g = $id("kBild"); if (!g || !v) { return; }
    var kopf = d.querySelector("header.top"), k = (kopf ? kopf.offsetHeight : 0) + $id("kKopf").offsetHeight;
    groesse(g, k + ($id("kWerk") ? $id("kArbeit").offsetHeight + 34 : 190));
  }

  /* ---------- Auflösen ---------- */
  var kette = null;      // was gerade auf der Seite steht: {k, n = Zahl der Stationen, sig = [je Station]}
  function name(i) { return v.p[i] ? v.p[i].name : "?"; }
  /* Station in el auf den neuesten Stand bringen; spielen = Zeichnung vor den Augen entstehen lassen */
  function station(el, k, x, i, o, spielen) {
    var s = JSON.stringify([x.aus, o.fuss, o.kopf, o.gut]), alt = el.querySelector('[data-i="' + i + '"]'), t, neu, c, mm;
    if (alt && alt._s === s) { return; }
    t = d.createElement("div"); t.innerHTML = stationHtml(x, i, o); neu = t.firstChild; neu._s = s; neu._aus = x.aus;
    c = neu.querySelector("canvas");
    if (alt && c && alt._aus === x.aus) { neu.replaceChild(alt.querySelector("canvas"), c); c = null; }          // schon gemalt: stehen lassen
    if (alt) { el.replaceChild(neu, alt); } else { el.appendChild(neu); }
    if (!c) { return; }
    mm = MALER.neu(c); holeBild(k, i, function (ops) { if (spielen) { mm.spiel(ops, 4200); } else { mm.alle(ops); } });
  }
  function ausKnopf(k, x, i) { return v.host ? '<button type="button" class="btn text kk-aus" data-aus="' + k + "-" + i + "-" + (x.aus ? 0 : 1) + '">' + (x.aus ? "wieder zeigen" : "ausblenden") + "</button>" : ""; }
  function ketteZeigen(alt) {
    var K = v.kette, ph = v.phase, el, i, x, o, neu = !kette || kette.k !== K.k, h;
    if (neu) {
      setz("kFeld", '<div class="kk-kopf"><div><small>Kette ' + (K.k + 1) + " von " + K.von + '</small><div class="kk-gr">' + esc(name(K.k)) + ' hat angefangen</div></div><div class="zeit" id="kZeit"></div></div><div class="kk-kette" id="kKette"></div><div id="kUnten"></div>'); $id("kFeld")._h = null;
      aufgabe = ""; m = null; if (!kette) { ton("los"); } if (w.scrollTo) { w.scrollTo(0, 0); }
    }
    el = $id("kKette");
    for (i = 0; i < K.st.length; i++) {
      x = K.st[i]; o = { name: name(x.a), kopf: ausKnopf(K.k, x, i), fuss: "", gut: ph === "stand" && x.h > 0 };
      if (ph === "herz" && x.s > 0 && x.a !== v.me && !x.aus) { o.fuss = '<button type="button" class="btn tonal kk-herz" data-herz="' + i + '" aria-pressed="' + (v.herz === i) + '">' + HERZ + (v.herz === i ? "Dein Herz" : "Herz geben") + "</button>"; }
      if (ph === "stand" && x.h) { o.fuss = '<p class="kk-hn">' + HERZ + herzen(x.h) + "</p>"; }
      station(el, K.k, x, i, o, i === K.st.length - 1 && !neu);
    }
    if (kette && !neu && K.st.length > kette.n) { ton(K.st[K.st.length - 1].t === "bild" ? "zisch" : "punkt"); }
    if (neu || K.st.length > kette.n) { hin(el.lastChild); }
    kette = { k: K.k, n: K.st.length };
    h = "";
    if (ph === "herz") { h = '<p id="kFrage"><b>' + (v.kann ? "Was war am besten? Gib einem Bild oder einer Beschreibung dein Herz." : "Hier gibt es für dich nichts zu wählen.") + "</b></p>" + (v.kann ? '<button type="button" class="btn text" data-herz="-1" aria-pressed="' + (v.herz === -1) + '">' + (v.herz === -1 ? "Kein Herz vergeben" : "Kein Herz") + "</button>" : ""); }
    if (v.host) { h += '<button type="button" class="btn big" id="kWeiter">' + (ph === "herz" ? "Abstimmung beenden" : ph === "stand" ? (K.k + 1 < K.von ? "Nächste Kette" : "Zum Endstand") : "Weiter") + "</button>"; }
    else if (ph !== "herz") { h += '<p class="muted">Es geht von selbst weiter, der Gastgeber kann vorblättern.</p>'; }
    setz("kUnten", h);
    if (alt && alt.phase !== ph) { if (ph === "herz") { ton("dran"); hin($id("kUnten")); } else if (ph === "stand") { ton("bonus"); } }
  }
  /* sanft dorthin rollen, aber nicht, während jemand tippt */
  function hin(e) {
    if (!e || !e.scrollIntoView || tippt()) { return; }
    setTimeout(function () { try { e.scrollIntoView({ behavior: "smooth", block: "end" }); } catch (x) { e.scrollIntoView(false); } }, 60);
  }

  /* ---------- Spielende ---------- */
  var auf = -1;
  function schluss(neu) {
    var h, i, K, el, a;
    if (neu) {
      kette = null; aufgabe = ""; m = null; auf = -1;
      setz("kFeld", '<div class="kk-kopf" style="text-align:center"><div><div class="kk-gr" id="kSieg"></div>' + (v.warum ? "<small>" + esc(v.warum) + "</small>" : "") + '</div></div><div id="kEndeK"></div><h3>Alle Ketten</h3><p class="muted" id="kEndeInfo">Tippe eine Kette an, um sie anzusehen und als Bild zu speichern. Der Server löscht alles eine Stunde nach dem Spiel.</p><div id="kAlle"></div>'); $id("kFeld")._h = null;
      h = ""; for (i = 0; i < v.ketten.length; i++) { h += '<div class="kk-zu"><button type="button" class="pl" data-kette="' + i + '" aria-expanded="false"></button><div class="kk-kette" id="kK' + i + '" style="display:none"></div></div>'; }
      $id("kAlle").innerHTML = h || '<p class="muted">Es ist noch keine Kette entstanden.</p>';
      a = v.p.map(function (p) { return p.pts; }); if (w.SND && v.p[v.me]) { w.SND.end(Math.max.apply(null, a) > 0 && v.p[v.me].pts === Math.max.apply(null, a)); }
      if (w.scrollTo) { w.scrollTo(0, 0); }
    }
    setz("kSieg", esc(siegHtml(v.p)));
    setz("kEndeK", (v.host ? '<button type="button" class="btn big" id="mAgain">Neue Runde mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") kann eine neue Runde starten.</p>") + '<button type="button" class="btn tonal big" id="kRaus">Runde verlassen</button>');
    for (i = 0; i < v.ketten.length; i++) {
      K = v.ketten[i]; el = $id("kAlle").children[i].firstChild; a = K.st[K.st.length - 1];
      h = '<span class="nm">' + esc(K.st[0].aus ? "ausgeblendet" : K.st[0].x) + "<small>" + (K.st.length < 2 || a.t !== "text" || a.aus ? "" : "wurde zu: " + esc(a.x)) + "</small></span>";
      if (el._h !== h) { el._h = h; el.innerHTML = h; }
    }
    if (auf >= 0) { offeneKette(); }
  }
  function offeneKette() {
    var K = v.ketten[auf], el = $id("kK" + auf), i, x;
    for (i = 0; i < K.st.length; i++) { x = K.st[i]; station(el, K.k, x, i, { name: name(x.a), kopf: ausKnopf(K.k, x, i), fuss: x.h ? '<p class="kk-hn">' + HERZ + herzen(x.h) + "</p>" : "", gut: x.h > 0 }, false); }
    if (!el.querySelector("[data-png]")) { x = d.createElement("div"); x.innerHTML = '<button type="button" class="btn big" data-png="' + auf + '">Kette als Bild speichern</button>'; el.appendChild(x.firstChild); }
  }
  function ketteAuf(i) {
    var alt = auf, b = $id("kAlle").querySelectorAll("[data-kette]");
    if (alt >= 0) { $id("kK" + alt).style.display = "none"; $id("kK" + alt).innerHTML = ""; b[alt].setAttribute("aria-expanded", "false"); }
    auf = alt === i ? -1 : i;
    if (auf < 0) { return; }
    b[i].setAttribute("aria-expanded", "true"); $id("kK" + i).style.display = ""; offeneKette();
    var y = b[i].getBoundingClientRect().top - 76; if (y < 0) { w.scrollBy(0, y); }
  }

  /* ---------- Chat ---------- */
  function sagen() {
    var e = $id("kMsg"), t = trim(e.value);
    if (!t || !v.write) { return; }
    e.value = ""; try { e.focus(); } catch (x) {}
    senden({ a: "chat", txt: t }, function (er) { if (er && !e.value) { e.value = t; } });
  }
  function aufklappen(a) { a = chat[+a.getAttribute("data-auf")]; a.auf = !a.auf; chatZeigen(); }
  /* neueste Nachricht oben: direkt unter der Eingabe, auch wenn die Bildschirmtastatur offen ist */
  function chatZeigen() {
    var h = "", i, x, b, el = $id("kChat");
    if (!el) { return; }
    for (i = chat.length - 1; i >= Math.max(0, chat.length - 150); i--) {
      x = chat[i];
      if (i < chat.length - 1 && x.b < chat[i + 1].b) { h += "<hr>"; }                      // Lobby und Auflösen getrennt
      b = blocked(x.pid);
      if (b && !x.auf) { h += '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + esc(x.name) + " (blockiert) – anzeigen</button></div>"; continue; }
      h += "<div><b>" + esc(x.name) + "</b>" + esc(x.x) + (b ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + "</div>";
    }
    setz("kChat", h || '<div class="muted">Noch keine Nachrichten.</div>');
  }

  /* ---------- Los ---------- */
  w.KKH = { box: box, id: $id, esc: esc, trim: trim, ls: ls, on: on, enterKey: enterKey, mitAttr: mitAttr, setz: setz, ton: ton, brumm: brumm, home: home, breit: breit, werkHtml: werkHtml, werkAn: werkAn, groesse: groesse, rein: rein, stationHtml: stationHtml, HERZ: HERZ, herzen: herzen,
    rangHtml: rangHtml, siegHtml: siegHtml, kettenBild: kettenBild, gross: gross, cfgHtml: cfgHtml, cfgBinden: cfgBinden, kopfHtml: kopfHtml, hin: hin, err: err, MIN: MIN, MAX: MAX, LANG: LANG };   // für geraet.js
  w.__kk = { v: function () { return v; }, m: function () { return m; }, chat: function () { return chat; }, bilder: function () { return bilder; } };                             // Testhaken
  w.addEventListener("resize", passt, false);
  var q = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), saved = ls("kk.game");
  if (q && server) {
    if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    join(q[1]);
  } else if (!w.OFFEN || !w.OFFEN.start("krakelkette", offenJoin, normal)) { normal(); }
  function normal(msg) {
    if (!saved || !server || !ls("lb.token")) { home(msg); return; }
    box.innerHTML = '<p class="muted">Verbinde …</p>'; anmelden({ a: "enter", code: saved }, function (e, r) { if (e) { home(); } else { betreten(r); } });
  }
  if (typeof onLeave === "function") { onLeave(stop); }
})(window, document);
