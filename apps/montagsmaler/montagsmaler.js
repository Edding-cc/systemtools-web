/* edding – Montagsmaler. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/montagsmaler/). Braucht design.js, common.js, blockieren.js sowie
   woerter.js, maler.js (Zeichenfläche) und geraet.js (Runde auf einem Gerät) aus diesem Ordner.

   Einer zeichnet, die anderen raten um die Wette. Online mit Chat oder am Tisch über /api/montagsmaler.php; dort steht auch, was in
   der Ansicht v steckt. Das Wort kennt nur der Zeichner und wer es schon erraten hat, der Server schickt es den anderen nicht. */
(function (w, d) {
  "use strict";
  var API = "/api/montagsmaler.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", SPIEL = "Montagsmaler";
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var box = d.getElementById("mm"), code = "", key = "", v = null, timer = 0, laeuft = false, chat = [], chatId = 0, cfgTimer = 0, sig = "";
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code || GERAET.busy(); } };
  var STUFE = ["leicht", "mittel", "schwer", "eigenes Wort"];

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
  function check(id, isOn, text) { return '<label class="ck"><input type="checkbox" id="' + id + '"' + (isOn ? " checked" : "") + ">" + text + "</label>"; }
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
        return ".mm .pl,.mm-geraete button{background:" + c.sf2 + "}.mm .mm-tg,.mm-kopf{background:" + c.acs + "}.mm .err{color:" + c.err + "}.mm .code{color:" + c.link + "}.mm .pl.dran,.mm-geraete button[aria-pressed=true]{border-color:" + c.act + "}" +
          ".mm .mm-tg.ok,.mm-kopf .zeit.eng{color:" + c.ok + "}.mm-kopf .zeit.eng{color:" + c.err + "}.mm-chat .sys{color:" + c.ok + "}.mm-chat .knapp{color:" + c.link + "}.mm-decke{background:" + c.sf + ";color:" + c.tx + "}" +
          ".mm input[type=text],.mm input[type=number],.mm select,.mm textarea{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
      });
    }
    box.className = "mm";
  })();
  function breit(ja) { var h = d.documentElement; h.className = h.className.replace(/ ?\bmm-an\b/g, "") + (ja ? " mm-an" : ""); }

  /* ---------- Teile für Online und ein Gerät ---------- */
  var I = function (p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  var ICON = { radierer: I('<path d="M8 19l-4.5-4.5a2 2 0 0 1 0-2.8l8.200-8.200a2 2 0 0 1 2.800 0l5 5a2 2 0 0 1 0 2.800L12 19H8zM20 19h-9M8 8l7.500 7.500"/>'), eimer: I('<path d="M10 3l9 9-7.500 7.500a2 2 0 0 1-2.800 0l-5.200-5.200a2 2 0 0 1 0-2.800L12 5M4 13h14"/><path d="M20.500 16.500c1 1.500 1.500 2.300 1.500 3a1.500 1.500 0 0 1-3 0c0-.7.5-1.500 1.500-3z" fill="currentColor"/>'),
    zurueck: I('<path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2"/>'), leeren: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>') };
  function werkHtml() {
    var h = '<div class="mm-farben" role="group" aria-label="Farbe">', i;
    for (i = 0; i < MALER.FARBE.length; i++) { h += '<button type="button" data-f="' + i + '" aria-label="' + MALER.FARBE[i][0] + '" title="' + MALER.FARBE[i][0] + '"><span style="background:' + MALER.FARBE[i][1] + '"></span></button>'; }
    h += '</div><div class="mm-geraete" role="group" aria-label="Werkzeug">';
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
  /* Striche und Buchstaben des gesuchten Worts. Ein Wort bricht nie um, sonst verzählt man sich: wortPasst() macht lange kleiner. */
  function maskeHtml(a) {
    var h = '<span class="ganz">', i, n = 0;
    for (i = 0; i < a.length; i++) { if (a[i] === " ") { h += '</span> &nbsp;<span class="ganz">'; } else if (a[i] === "_") { h += "<i>&nbsp;</i>"; n++; } else if (/[A-Za-zÄÖÜäöüß]/.test(a[i])) { h += "<i>" + esc(a[i]) + "</i>"; n++; } else { h += '<i class="leer">' + esc(a[i]) + "</i>"; } }
    return '<span role="img" aria-label="' + n + " Buchstaben: " + esc(a.join("").replace(/_/g, "·")) + '">' + h + "</span></span>";
  }
  function wortPasst(a) {
    var e = $id("mWort"), n = 0, t = a ? a.join("").split(" ") : [], i, g;
    if (!e) { return; }
    for (i = 0; i < t.length; i++) { n = Math.max(n, t[i].length); }
    g = n && e.clientWidth ? Math.max(9, Math.min(22, Math.floor(e.clientWidth / n / .98))) + "px" : "";
    if (e.style.fontSize !== g) { e.style.fontSize = g; }
  }
  /* Punkteliste: [{name, pts, plus, x (Zusatz am Namen), aus, dran, tg, d}] nach Punkten sortiert */
  function rangHtml(a) {
    var h = "", i, platz = 0, s = a.slice().sort(function (x, y) { return y.pts - x.pts; });
    for (i = 0; i < s.length; i++) {
      if (!i || s[i].pts !== s[i - 1].pts) { platz = i + 1; }
      h += '<div class="pl' + (s[i].dran ? " dran" : "") + (s[i].aus ? " aus" : "") + '"><span class="platz">' + platz + '.</span><span class="nm">' + esc(s[i].name) + (s[i].x || "") + "</span>" + (s[i].tg || "") +
        (s[i].plus ? '<span class="mm-tg ok">+' + s[i].plus + "</span>" : "") + '<span class="mm-tg">' + s[i].pts + "</span>" + (s[i].d || "") + "</div>";
    }
    return h;
  }
  function siegHtml(a) {
    var m = 0, s = [];
    a.forEach(function (p) { if (p.pts > m) { m = p.pts; s = []; } if (p.pts === m && m) { s.push(p.name); } });
    return !s.length ? "Diesmal hat niemand Punkte" : s.length === 1 ? s[0] + " gewinnt!" : s.slice(0, -1).join(", ") + " und " + s[s.length - 1] + " gewinnen!";
  }
  /* Galerie: bilder = [{w: Wort, von: Name, ok: Zahl, ops}] */
  function galerieHtml(b) {
    var h = '<div class="mm-gal">', i;
    for (i = 0; i < b.length; i++) { h += '<button type="button" data-bild="' + i + '" aria-label="' + esc(b[i].w + " von " + b[i].von) + ' groß zeigen"><canvas width="400" height="300"></canvas><b>' + esc(b[i].w) + "</b>von " + esc(b[i].von) + "<br>" + (b[i].ok ? b[i].ok + "-mal erraten" : "nicht erraten") + "</button>"; }
    return h + "</div>";
  }
  function galerieMalen(el, i, b) { var c = el.querySelector('[data-bild="' + i + '"] canvas'); if (c && b.ops) { MALER.klein(c, b.ops); } }
  function gross(b) {
    if (!b || !b.ops) { return; }
    var c = d.createElement("canvas"), o = d.createElement("div"), url, vor = d.activeElement, bs, datei = "montagsmaler-" + b.w.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-") + ".png";
    c.width = MALER.B; c.height = MALER.H; MALER.klein(c, b.ops); url = c.toDataURL("image/png");
    o.className = "mm-gross mm"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", b.w);
    o.innerHTML = "<p><b>" + esc(b.w) + "</b> von " + esc(b.von) + '</p><img alt="Zeichnung: ' + esc(b.w) + '"><p><a class="btn" style="text-decoration:none;display:inline-block;line-height:24px">Als PNG speichern</a><button type="button" class="btn text">Schließen</button></p><p style="font-size:14px">Klappt das Speichern nicht, drück lange auf das Bild.</p>';
    o.getElementsByTagName("img")[0].src = url;
    bs = o.getElementsByTagName("a")[0]; bs.href = url; bs.setAttribute("download", datei);
    bs.onclick = function (e) { if (c.msToBlob && w.navigator.msSaveBlob) { e.preventDefault(); try { w.navigator.msSaveBlob(c.msToBlob(), datei); } catch (x) {} } };
    function zu() { d.removeEventListener("keydown", taste, false); if (o.parentNode) { d.body.removeChild(o); } if (vor) { try { vor.focus(); } catch (x) {} } }
    function taste(e) { if (e.keyCode === 27) { zu(); } }
    o.onclick = function (e) { if (e.target === o || e.target === o.getElementsByTagName("button")[0]) { zu(); } };
    d.addEventListener("keydown", taste, false); d.body.appendChild(o); o.getElementsByTagName("button")[0].focus();
  }
  /* Bildgröße: so breit wie möglich, aber so, dass Wort, Bild und Bedienung auf den Schirm passen */
  function groesse(el, platz) {
    if (!el) { return; }
    var b = el.parentNode.clientWidth, h = Math.max(200, w.innerHeight - platz);
    el.style.width = Math.floor(Math.min(b, h * 4 / 3)) + "px";
  }
  /* Einstellungen für beide Arten; local = ein Gerät */
  function cfgHtml(c, local) {
    return '<div class="card">' + (local ? "" : '<label for="cMode">Spielart</label><select id="cMode">' + opt("online", c.mode, "Online – jeder, wo er will, geraten wird im Chat") + opt("tisch", c.mode, "Am Tisch – geraten wird laut") + "</select>") +
      '<div class="row nums"><label>Durchgänge<select id="cRounds">' + [1, 2, 3, 4, 5].map(function (x) { return opt(x, c.rounds, x); }).join("") + '</select></label><label>Zeit je Bild (Sekunden)<input type="number" id="cTime" min="30" max="180" value="' + c.time + '"></label></div>' +
      check("cHint", c.hint, "Hilfe: nach der Hälfte und nach drei Vierteln der Zeit einen Buchstaben aufdecken") +
      '<label for="cOwn">Eigene Wörter, eins je Zeile (freiwillig)</label><textarea id="cOwn" rows="3" placeholder="Kaffeeklatsch&#10;Oma Erna">' + esc(c.own.join("\n")) + "</textarea>" + check("cOnly", c.only, "Nur eigene Wörter nehmen") +
      '<p class="muted" style="margin:0">Solange noch eigene Wörter übrig sind, ist unter den drei Vorschlägen immer eins davon.' + (local ? "" : " Die anderen sehen deine Liste nicht, du kennst die Wörter beim Raten aber schon.") + "</p></div>";
  }
  function cfgBinden(c, save) {
    function b(id, k, art) { var e = $id(id); if (e) { e.onchange = function () { c[k] = art === "ck" ? !!e.checked : art === "n" ? parseInt(e.value, 10) || 0 : art === "l" ? woerter(e.value) : e.value; save(); }; } }
    b("cMode", "mode"); b("cRounds", "rounds", "n"); b("cTime", "time", "n"); b("cHint", "hint", "ck"); b("cOwn", "own", "l"); b("cOnly", "only", "ck");
  }
  function woerter(t) { var o = [], l = String(t).split(/[\r\n]+/), i, x; for (i = 0; i < l.length && o.length < 200; i++) { x = trim(l[i]).slice(0, 30); if (x) { o.push(x); } } return o; }

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); frageZu(); code = key = ""; v = null; sig = ""; m = null; breit(false); ls("mm.game", null); box.onclick = null;
    var h = '<canvas class="held" id="mHeld" width="800" height="300" aria-hidden="true"></canvas><h2>Einer zeichnet, alle raten um die Wette</h2>' +
      '<p class="muted">Wer dran ist, sucht sich eins von drei Wörtern aus und zeichnet es. Je schneller du es errätst, desto mehr Punkte bekommst du. Der Zeichner bekommt Punkte für jeden, der es errät.</p>';
    if (server) {
      h += '<p class="muted">3 bis 12 Leute, jeder am eigenen Gerät.</p><button type="button" class="btn big" id="bNew">Runde erstellen</button>' +
        '<div class="row"><input type="text" id="bCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="bJoin">Beitreten</button></div><div id="bOffen"></div>';
    } else { h += '<p class="muted">Mit eigenem Gerät je Mitspieler geht es nur auf dem edding-Server (edding.sytes.net).</p>'; }
    h += '<p class="err" id="bErr">' + esc(msg || "") + '</p><button type="button" class="btn tonal big" id="bLocal">Auf einem Gerät spielen</button><p class="muted">Zum Herumreichen, geht auch ohne Internet.</p>';
    box.innerHTML = h; held($id("mHeld"));
    on("bNew", function () { needName(function () { anmelden({ a: "create" }, function (e, r) { if (e) { home(e); return; } betreten(r); }); }); });
    on("bJoin", function () { join($id("bCode").value); });
    enterKey("bCode", function () { join($id("bCode").value); });
    if (w.OFFEN) { w.OFFEN.liste($id("bOffen"), "montagsmaler", offenJoin); }
    on("bLocal", function () { stop(); GERAET.auf(); });
  }
  /* Titelbild: mit den eigenen Stiften gemalt */
  function held(c) {
    var x = c.getContext("2d"), f = MALER.FARBE, i, a;
    function s(farbe, dick, p) { x.strokeStyle = f[farbe][1]; x.lineWidth = dick; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(p[0], p[1]); for (var k = 2; k < p.length; k += 2) { x.lineTo(p[k], p[k + 1]); } x.stroke(); }
    function r(farbe, dick, mx, my, rx, ry, voll) { x.beginPath(); for (var k = 0; k <= 40; k++) { x.lineTo(mx + Math.cos(k * Math.PI / 20) * rx * (1 + .02 * Math.sin(k)), my + Math.sin(k * Math.PI / 20) * ry); } if (voll !== undefined) { x.fillStyle = f[voll][1]; x.fill(); } x.strokeStyle = f[farbe][1]; x.lineWidth = dick; x.stroke(); }
    x.fillStyle = "#fff"; x.fillRect(0, 0, 800, 300);
    for (i = 0; i < 9; i++) { a = i * Math.PI / 4.5 + .2; s(3, 9, [120 + Math.cos(a) * 66, 110 + Math.sin(a) * 66, 120 + Math.cos(a) * 92, 110 + Math.sin(a) * 92]); }
    r(3, 8, 120, 110, 48, 48, 4);
    s(5, 9, [20, 262, 130, 254, 260, 264, 420, 252, 560, 262, 690, 254, 785, 262]);
    x.fillStyle = f[2][1]; x.beginPath(); x.moveTo(292, 158); x.lineTo(370, 92); x.lineTo(452, 158); x.fill();
    s(0, 8, [308, 158, 308, 254, 436, 252, 437, 158, 292, 158, 370, 92, 452, 158, 437, 158]); s(10, 8, [356, 252, 356, 200, 390, 200, 390, 252]);
    s(0, 6, [326, 178, 346, 178, 346, 196, 326, 196, 326, 178]); s(0, 6, [402, 178, 422, 178, 422, 196, 402, 196, 402, 178]);
    r(0, 8, 596, 196, 62, 40, 6); s(0, 8, [656, 190, 700, 160, 694, 200, 702, 232, 656, 204]); r(0, 5, 566, 186, 5, 5, 0); s(0, 6, [548, 212, 562, 218, 576, 212]);
    for (i = 0; i < 3; i++) { r(6, 5, 520 - i * 14, 150 - i * 34, 6 + i * 3, 6 + i * 3); }
    x.font = "800 84px 'Comic Sans MS','Segoe Print',sans-serif"; x.fillStyle = f[8][1]; x.fillText("?", 724, 110);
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
  function betreten(r) { stop(); chat = []; chatId = 0; sig = ""; v = null; m = null; bildLeer(); code = r.code; key = r.key; ls("mm.game", code); box.innerHTML = '<p class="muted">Verbinde …</p>'; poll(); }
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
     bildN = Nummer des Bildes auf der Zeichenfläche, bildO = so viele Bytes davon sind da. Der Zeichner schickt statt dessen seine Befehle:
     ab = so viele hat der Server schon, unterwegs = abgeschickt, aber noch nicht bestätigt (geht nach einem Fehler noch einmal hinaus). */
  var m = null, bildN = 0, bildO = 0, ab = 0, unterwegs = null, eigen = false, malT = 0;
  function bildLeer() { bildN = bildO = ab = 0; unterwegs = null; eigen = false; if (m) { m.leer(); m.an(false); } }
  function stop() { clearTimeout(timer); clearInterval(malT); timer = malT = 0; laeuft = false; }
  function anfrage(p, cb) {
    var my = code, n = bildN, o = eigen ? -1 : bildO;
    p.code = code; p.key = key; p.c = chatId; p.o = o; if (p.n === undefined) { p.n = n; }
    post(API, p, function (e, r, s) { if (code === my && code) { cb(e, r, s, n, o); } });
  }
  function poll() {
    clearTimeout(timer);
    if (laeuft || !code) { return; }
    laeuft = true;
    anfrage({ a: "s" }, function (e, r, status, n, o) {
      laeuft = false;
      if (e && (status === 404 || status === 403)) { if (v && v.status === "done" && status === 404) { stop(); code = ""; ls("mm.game", null); zeig("mSag", false); setz("mEndeInfo", "Der Server hat die Runde inzwischen gelöscht. Was hier noch steht, ist nur noch auf deinem Gerät."); zeig("mAgain", false); return; } home(e); return; }
      if (e) { setz("mNetz", "Keine Verbindung, ich versuche es weiter …"); timer = setTimeout(poll, 1500); return; }
      update(r, n, o); weiter();
    });
  }
  function weiter() { clearTimeout(timer); timer = setTimeout(poll, d.hidden ? 2000 : v.status === "done" ? 4000 : v.status === "lobby" ? 1500 : 900); }
  function senden(p, cb) { anfrage(p, function (e, r, s, n, o) { if (e) { err(e); } else { update(r, n, o); } if (cb) { cb(e, r); } }); }
  function malSenden() {
    if (!eigen || !m || unterwegs) { return; }
    var a = m.holen(), n = bildN;
    if (!a.length) { return; }
    unterwegs = a; los();
    function los() {
      anfrage({ a: "mal", n: n, ab: ab, ops: JSON.stringify(unterwegs) }, function (e, r, s, x, o) {
        if (bildN !== n || !eigen || !unterwegs) { return; }                        // schon das nächste Bild
        if (e && (s === 0 || s >= 500 || s === 429)) { setTimeout(function () { if (bildN === n && eigen && unterwegs) { los(); } }, 1000); return; }
        if (e) { unterwegs = null; m.an(false); toastMsg(e); return; }
        ab += unterwegs.length; unterwegs = null; update(r, x, o); weiter();
      });
    }
  }

  var ende = 0, sekunde = -1;
  function update(r, n, o) {
    var i, alt = v, news = false;
    if (r.chat) { for (i = 0; i < r.chat.length; i++) { if (r.chat[i].id > chatId) { if (r.chat[i].b === undefined) { r.chat[i].b = r.n || 0; } chat.push(r.chat[i]); chatId = r.chat[i].id; news = true; } } }
    if (r.knapp) { chat.push({ knapp: r.knapp, b: r.n }); news = true; ton("abprall"); }
    if (alt && r.now < alt.now) { if (news) { chatZeigen(); } return; }             // ältere Antwort, die später kam
    if (alt && alt.status === "done" && r.status !== "done") { chat = []; galerie = null; }
    v = r; setz("mNetz", ""); fragen(r);
    if (r.status === "lobby") { bildLeer(); m = null; breit(false); lobby(!alt || alt.status !== "lobby"); return; }
    if (!$id("mSpiel")) { spielBauen(); }
    bild(r, n, o);
    ende = r.left === null ? 0 : +new Date() + r.left * 1000;
    spiel(alt && alt.status !== "lobby" ? alt : null);
    if (news || !alt || alt.status === "lobby") { chatZeigen(); }
  }
  /* Zeichnung auf den Stand des Servers bringen */
  function bild(r, n, o) {
    if (r.phase === "ende") { if (m) { m.an(false); } return; }
    if (r.n !== bildN) {
      bildLeer(); bildN = r.n;
      if (n !== bildN) { o = 0; }
      if (r.maler && !r.opn) { eigen = true; }                                        // neues eigenes Bild; nach einem Neuladen kommt es erst vom Server
    }
    if (!eigen && r.ops && (n === r.n ? o : 0) === bildO) {
      if (r.maler || (!bildO && r.ops.length > 60)) { m.alle(r.ops); } else { m.spiel(r.ops); }
      bildO = r.o;
      if (r.maler) { eigen = true; ab = r.opn; }
    }
    m.an(eigen && r.maler && r.phase === "malen");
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
  function lobbyBauen() {
    var c = v.cfg, h, i, x, n = v.m.length;
    h = '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + '</h3><p class="muted">Mitspieler öffnen ' + SPIEL + ', tippen auf „Beitreten“ und geben den Code ein – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="bQr"></span><button type="button" class="btn tonal" id="bCopy" style="margin-top:8px">Link kopieren</button></div>';
    h += "<h3>Mitspieler (" + n + " von 12)</h3>";
    for (i = 0; i < n; i++) {
      x = v.m[i];
      h += '<div class="pl"><span class="nm">' + esc(x.name) + blTag(x.pid) + (w.OFFEN ? w.OFFEN.tag(v, x.pid) : "") + "</span>" + (x.on ? "" : '<span class="mm-tg">nicht da</span>') + (x.host ? '<span class="mm-tg">Gastgeber</span>' : "") +
        (v.host && !x.host ? '<button type="button" class="btn text" data-kick="' + x.pid + '" style="min-height:32px;padding:4px 10px">entfernen</button>' : "") + dots(x.pid, x.name) + "</div>";
    }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    h += "<h3>Einstellungen</h3>";
    if (!v.host) {
      h += '<div class="card"><p><b>' + (c.mode === "online" ? "Online, geraten wird im Chat" : "Am Tisch, geraten wird laut") + "</b></p><p>" + c.rounds + (c.rounds === 1 ? " Durchgang" : " Durchgänge") + " · " + c.time + " Sekunden je Bild · Hilfe " + (c.hint ? "an" : "aus") +
        (c.ownN ? " · " + (c.only ? "nur " : "") + c.ownN + (c.ownN === 1 ? " eigenes Wort" : " eigene Wörter") : "") + '</p><p class="muted">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>";
    } else {
      h += cfgHtml(c, false) + '<button type="button" class="btn big" id="bStart"' + (n < 3 ? " disabled" : "") + ">Spiel starten</button>" + (n < 3 ? '<p class="muted">Es braucht mindestens 3 Mitspieler.</p>' : "");
    }
    h += '<p class="err" id="bErr"></p><button type="button" class="btn text" id="bLeave">Runde verlassen</button>';
    box.innerHTML = h;
    withQr(function () {
      try { var qr = w.qrcode(0, "M"), el = $id("bQr"); qr.addData(joinUrl()); qr.make(); if (el) { el.innerHTML = '<img class="qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">'; } } catch (e) {}
    });
    on("bCopy", function () { var u = joinUrl(); if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(function () { toastMsg("Link kopiert"); }, function () { w.prompt("Link:", u); }); } else { w.prompt("Link:", u); } });
    if (w.OFFEN) { w.OFFEN.bind(box, function (an) { senden({ a: "offen", an: an }); }); }
    on("bLeave", function () { if (w.confirm("Runde verlassen?")) { verlassen(); } });
    box.onclick = function (e) {
      var kb = mitAttr(e, "data-kick", box), bl = mitAttr(e, "data-bl", box);
      if (bl) { blToggle(bl.getAttribute("data-bl")); } else if (kb) { senden({ a: "kick", who: kb.getAttribute("data-kick") }); }
    };
    if (!v.host) { return; }
    var nc = JSON.parse(JSON.stringify(c));
    function save(cb) { clearTimeout(cfgTimer); cfgTimer = 0; senden({ a: "cfg", cfg: JSON.stringify(nc) }, function (e) { if (cb && !e) { cb(); } }); }
    cfgBinden(nc, function () { clearTimeout(cfgTimer); cfgTimer = setTimeout(save, 300); });
    on("bStart", function () { save(function () { senden({ a: "start" }); }); });
  }

  /* ---------- Spiel ---------- */
  function spielBauen() {
    box.innerHTML = '<div id="mSpiel"><div class="mm-spalten"><div class="mm-links"><div id="mEnde"></div><div id="mFeld"><div class="mm-kopf"><div><small id="mInfo"></small><div class="mm-wort" id="mWort" aria-live="polite"></div></div><div class="zeit" id="mZeit"></div></div>' +
      '<div class="mm-bild" id="mBild"><canvas id="mCv" aria-label="Zeichnung"></canvas><div class="mm-decke" id="mDecke" style="display:none"></div></div>' +
      '<div id="mWerk" style="display:none">' + werkHtml() + '</div><div id="mTipp"></div></div>' +
      '<div id="mSag"><div class="row"><input type="text" class="grow" id="mMsg" maxlength="300" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-label="Tipp oder Nachricht"><button type="button" class="btn" id="mSend">Senden</button></div></div><p class="err" id="mNetz"></p></div>' +
      '<div class="mm-rechts"><div id="mChatW"><div class="mm-chat card" id="mChat" role="log" aria-label="Chat"></div></div><h3 id="mPT">Punkte</h3><div id="mLeute"></div><div id="mMenu"></div></div></div></div>';
    breit(true); bildLeer(); m = MALER.neu($id("mCv")); werkAn($id("mWerk"), m);
    clearInterval(malT); malT = setInterval(malSenden, 400);
    on("mSend", sagen); enterKey("mMsg", sagen);
    box.onclick = function (e) {
      var a;
      if ((a = mitAttr(e, "data-bl", box))) { blToggle(a.getAttribute("data-bl")); }
      else if ((a = mitAttr(e, "data-auf", box))) { a = chat[+a.getAttribute("data-auf")]; a.auf = !a.auf; chatZeigen(); }
      else if ((a = mitAttr(e, "data-wort", box))) { ton("klick"); senden({ a: "wort", k: a.getAttribute("data-wort") }); }
      else if ((a = mitAttr(e, "data-hat", box))) { senden({ a: "erraten", who: a.getAttribute("data-hat") }); }
      else if ((a = mitAttr(e, "data-bild", box))) { gross(galerie[+a.getAttribute("data-bild")]); }
      else if ((a = mitAttr(e, "id", box))) {
        a = a.id;
        if (a === "mFertig") { if (v.cfg.mode === "tisch" || w.confirm("Das Bild beenden? Dann kann es niemand mehr erraten.")) { senden({ a: "fertig" }); } }
        else if (a === "mAus") { if (w.confirm("Spiel für alle beenden?")) { senden({ a: "ende" }); } }
        else if (a === "mRaus") { if (v.status === "done" || w.confirm("Runde verlassen? Du kannst danach nicht zurück.")) { if (code) { verlassen(); } else { home(); } } }
        else if (a === "mAgain") { senden({ a: "again" }); }
      }
    };
  }
  function passt() {
    var g = $id("mBild"); if (!g || !v) { return; }
    var kopf = d.querySelector("header.top"), k = kopf && kopf.offsetHeight ? kopf.offsetHeight : 0;
    groesse(g, v.maler ? k + 84 + $id("mWerk").offsetHeight : k + 140);
  }
  function wortHtml() {
    if (v.word) { return esc(v.word); }
    return v.maske ? maskeHtml(v.maske) : "";
  }
  function spiel(alt) {
    var ph = v.phase, me = v.me, z = v.p[v.d], neu = !alt || alt.phase !== ph || alt.n !== v.n, h, tisch = v.cfg.mode === "tisch", weiss = v.ok.indexOf(me) >= 0, inp = $id("mMsg"), ichMale = v.d === me;
    var info = "Durchgang " + v.pass + " von " + v.cfg.rounds + " · ";
    zeig("mFeld", ph !== "ende"); zeig("mEnde", ph === "ende"); zeig("mSag", !tisch); zeig("mChatW", !tisch);
    if (ph === "ende") { schluss(neu); punkte(true); knoepfe(); if (inp) { inp.placeholder = "Nachricht"; inp.disabled = false; } return; }
    if (ph === "wahl") {
      setz("mInfo", info + (v.maler ? "du bist dran" : esc(z.name) + " ist dran")); setz("mWort", v.maler ? "Such dir ein Wort aus" : "Gleich geht es los");
      h = v.maler ? "<p><b>Welches Wort zeichnest du?</b></p>" + v.offers.map(function (o, i) { return '<button type="button" class="btn' + (i === 1 ? "" : " tonal") + '" data-wort="' + i + '">' + esc(o[0]) + "<small>" + STUFE[o[1]] + "</small></button>"; }).join("") : "<p><b>" + esc(z.name) + "</b> sucht sich ein Wort aus …</p>";
      setz("mDecke", "<div>" + h + "</div>");
    } else if (ph === "malen") {
      setz("mInfo", info + (v.maler ? "du zeichnest" + (v.lvl === 2 ? ", schwer zählt anderthalbfach" : "") : esc(z.name) + " zeichnet" + (weiss ? ", du hast es erraten" : v.lvl === 2 ? " etwas Schweres, das zählt anderthalbfach" : "")));
      setz("mWort", wortHtml());
    } else { setz("mInfo", (v.warum ? esc(v.warum) + " " : "") + (v.word ? "Das Wort war" : "")); setz("mWort", v.word ? wortHtml() : "Weiter geht’s"); }
    $id("mWort").className = "mm-wort" + ((v.word || "").length > 13 ? " lang" : ""); wortPasst(ph === "malen" && !v.word ? v.maske : null);
    zeig("mDecke", ph === "wahl"); zeig("mWerk", v.maler && ph === "malen");
    h = "";
    if (ph === "malen" && v.maler) {
      if (tisch) { h = '<p class="muted">Wer hat es zuerst gerufen?</p><div class="namen">' + v.p.map(function (p, i) { return i === me || p.weg ? "" : '<button type="button" class="btn" data-hat="' + p.pid + '">' + esc(p.name) + "</button>"; }).join("") + '<button type="button" class="btn text" id="mFertig">Niemand, weiter</button></div>'; }
      else if (!v.ok.length) { h = '<button type="button" class="btn text" id="mFertig">Aufgeben</button>'; }
    } else if (ph === "malen" && tisch) { h = '<p class="muted">Ruf laut, was du erkennst. ' + esc(z.name) + " tippt an, wer es zuerst errät.</p>"; }
    setz("mTipp", h);
    if (inp) {
      inp.placeholder = ph !== "malen" ? "Nachricht" : ichMale || weiss ? "Nachricht an alle, die das Wort kennen" : "Dein Tipp …";
      inp.disabled = !v.write; $id("mSend").disabled = !v.write;
    }
    punkte(false); knoepfe();
    if (neu) {
      sekunde = -1; passt();
      if (ph === "wahl" && v.maler) { ton("dran"); brumm([120, 80, 120]); if (w.scrollTo) { w.scrollTo(0, 0); } }
      else if (ph === "malen" && alt) { ton("los"); if (!v.maler && !tisch && inp && !("ontouchstart" in w)) { try { inp.focus(); } catch (e) {} } }
      else if (ph === "loesung" && alt) { ton(v.ok.length ? "bonus" : "aus"); }
    }
    if (alt && alt.n === v.n && v.ok.length > alt.ok.length) { ton(v.ok.indexOf(me) >= 0 && alt.ok.indexOf(me) < 0 ? "treffer" : "punkt"); if (v.ok.indexOf(me) >= 0 && alt.ok.indexOf(me) < 0) { brumm(80); } }
    uhr();
  }
  function punkte(schluss) {
    setz("mPT", schluss ? "Endstand" : "Punkte");
    setz("mLeute", rangHtml(v.p.map(function (p, i) {
      return { name: p.name, pts: p.pts, plus: v.phase === "loesung" ? p.plus : 0, aus: p.weg || (!p.on && !schluss), dran: !schluss && i === v.d, d: dots(p.pid, p.name),
        x: (i === v.me ? " (du)" : "") + blTag(p.pid) + (p.weg ? " <small>ist gegangen</small>" : ""), tg: schluss ? "" : i === v.d ? '<span class="mm-tg">zeichnet</span>' : v.ok.indexOf(i) >= 0 ? '<span class="mm-tg ok">erraten</span>' : "" };
    })));
  }
  function knoepfe() {
    var h = v.phase === "ende" ? "" : '<button type="button" class="btn text" id="mRaus">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" id="mAus">Spiel für alle beenden</button>' : "");
    setz("mMenu", h);
  }
  function uhr() {
    var e = $id("mZeit"), s; if (!e || !v || v.status !== "running") { return; }
    s = ende ? Math.max(0, Math.ceil((ende - new Date()) / 1000)) : 0;
    if (v.phase === "loesung") { e.innerHTML = ""; return; }
    e.innerHTML = s; e.className = "zeit" + (s <= 10 && v.phase === "malen" ? " eng" : "");
    if (v.phase === "malen" && s !== sekunde && s <= 5 && s > 0 && sekunde > 0) { ton("tick"); }
    sekunde = s;
  }
  setInterval(uhr, 250);

  /* ---------- Chat ---------- */
  function sagen() {
    var e = $id("mMsg"), t = trim(e.value);
    if (!t || !v.write) { return; }
    e.value = ""; try { e.focus(); } catch (x) {}
    senden({ a: "chat", txt: t }, function (er) { if (er && !e.value) { e.value = t; } });
  }
  /* neueste Nachricht oben: direkt unter Bild und Eingabe, auch wenn die Bildschirmtastatur offen ist */
  function chatZeigen() {
    var h = "", i, x, b, el = $id("mChat");
    if (!el) { return; }
    for (i = chat.length - 1; i >= Math.max(0, chat.length - 150); i--) {
      x = chat[i];
      if (i < chat.length - 1 && x.b < chat[i + 1].b) { h += "<hr>"; }                      // nächstes Bild
      if (x.knapp) { h += '<div class="knapp">„' + esc(x.knapp) + "“ ist knapp dran!</div>"; continue; }
      if (x.sys) { h += '<div class="sys">' + esc(x.x) + "</div>"; continue; }
      b = blocked(x.pid);
      if (b && !x.auf) { h += '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + esc(x.name) + " (blockiert) – anzeigen</button></div>"; continue; }
      h += "<div" + (x.w ? ' class="ge" title="Sehen nur die, die das Wort schon kennen"' : "") + "><b>" + esc(x.name) + (x.w ? " (geheim)" : "") + "</b>" + esc(x.x) + (b ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + "</div>";
    }
    setz("mChat", h || '<div class="muted">Noch keine Nachrichten.</div>');
  }

  /* ---------- Spielende ---------- */
  var galerie = null;
  function schluss(neu) {
    if (neu || !galerie) {
      galerie = v.gal.map(function (g) { return { n: g.n, w: g.w, von: v.p[g.d].name, ok: g.ok.length, ops: null }; });
      setz("mEnde", '<div class="mm-kopf" style="text-align:center"><div><div class="mm-wort">' + esc(siegHtml(v.p)) + "</div>" + (v.warum ? "<small>" + esc(v.warum) + "</small>" : "") + "</div></div>" +
        '<div id="mEndeK"></div>' + (galerie.length ? '<h3>Galerie</h3><p class="muted" id="mEndeInfo">Tippe ein Bild an, um es groß zu sehen und zu speichern. Der Server löscht alle Bilder eine Stunde nach dem Spiel.</p>' + galerieHtml(galerie) : '<p id="mEndeInfo"></p>'));
      if (neu) { var max = Math.max.apply(null, v.p.map(function (p) { return p.pts; })); if (w.SND && v.p[v.me]) { w.SND.end(max > 0 && v.p[v.me].pts === max); } if (w.scrollTo) { w.scrollTo(0, 0); } }
      bilderHolen(0, code);
    }
    setz("mEndeK", (v.host ? '<button type="button" class="btn big" id="mAgain">Neue Runde mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") kann eine neue Runde starten.</p>") + '<button type="button" class="btn tonal big" id="mRaus">Runde verlassen</button>');
  }
  function bilderHolen(i, my) {
    var g = galerie;
    if (!g || i >= g.length || code !== my) { return; }
    post(API, { a: "bild", code: code, key: key, n: g[i].n }, function (e, r, s) {
      if (galerie !== g || code !== my) { return; }
      if (e) { if (s === 0 || s === 429 || s >= 500) { setTimeout(function () { bilderHolen(i, my); }, 2000); } return; }
      g[i].ops = r.ops; galerieMalen($id("mEnde"), i, g[i]);
      setTimeout(function () { bilderHolen(i + 1, my); }, 30);
    });
  }

  /* ---------- Los ---------- */
  w.MMH = { box: box, id: $id, esc: esc, trim: trim, ls: ls, on: on, enterKey: enterKey, mitAttr: mitAttr, setz: setz, ton: ton, brumm: brumm, home: home, breit: breit, werkHtml: werkHtml, werkAn: werkAn, maskeHtml: maskeHtml, wortPasst: wortPasst, rangHtml: rangHtml,
    siegHtml: siegHtml, galerieHtml: galerieHtml, galerieMalen: galerieMalen, gross: gross, groesse: groesse, cfgHtml: cfgHtml, cfgBinden: cfgBinden, STUFE: STUFE, err: err };   // für geraet.js
  w.__mm = { v: function () { return v; }, m: function () { return m; }, chat: function () { return chat; }, galerie: function () { return galerie; } };                             // Testhaken
  w.addEventListener("resize", passt, false);
  var q = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), saved = ls("mm.game");
  if (q && server) {
    if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    join(q[1]);
  } else if (!w.OFFEN || !w.OFFEN.start("montagsmaler", offenJoin, normal)) { normal(); }
  function normal(msg) {
    if (!saved || !server || !ls("lb.token")) { home(msg); return; }
    box.innerHTML = '<p class="muted">Verbinde …</p>'; anmelden({ a: "enter", code: saved }, function (e, r) { if (e) { home(); } else { betreten(r); } });
  }
  if (typeof onLeave === "function") { onLeave(stop); }
})(window, document);
