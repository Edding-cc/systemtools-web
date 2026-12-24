/* edding – Drumherum. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/drumherum/). Braucht design.js, common.js, blockieren.js, karten.js und stil.css.

   Zwei Teams sind abwechselnd dran: Einer erklärt ein Wort, ohne die verbotenen Wörter der Karte zu sagen, sein Team rät, das andere passt auf.
   Zwei Spielarten:
     jeder am eigenen Gerät – Server /api/drumherum.php, dort steht auch, was in der Ansicht v steckt. Wer rät, bekommt die Karte nicht geschickt.
     ein Gerät zum Herumreichen – Lokal, ohne Server und ohne Internet. Lokal liefert dieselbe Ansicht (rolle „geraet“), gezeichnet wird mit demselben Code. */
(function (w, d) {
  "use strict";
  var API = "/api/drumherum.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", KARTEN = w.DRUMHERUM_KARTEN, PASSEN = 3, EIGENE = 100;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var box = d.getElementById("dh"), v = null, lokal = false, code = "", key = "", timer = 0, busy = false, sig = "", cfgTimer = 0, endAt = 0, piep = 99, karteAb = 0;
  var STUFE = ["leicht", "mittel", "schwer"], TEAM = ["Team Blau", "Team Orange"];
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code || !!(lokal && v && v.status === "running"); } };

  /* ---------- Hilfen ---------- */
  function $id(id) { return d.getElementById(id); }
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
  /* zum Vergleichen: klein, ohne Leer- und Satzzeichen */
  function norm(s) { return String(s).toLowerCase().replace(/[\s!-\/:-@\[-`{-~–—„“”‚‘’»«…]/g, ""); }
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
  function tok(p) { p.token = ls("lb.token") || ""; return p; }
  function on(id, fn) { var e = $id(id); if (e) { e.onclick = fn; } }
  function enterKey(id, fn) { var e = $id(id); if (e) { e.onkeydown = function (ev) { if (ev.keyCode === 13) { ev.preventDefault(); fn(); } }; } }
  function mitAttr(e, attr, bis) { var t = e.target; while (t && t !== bis && !(t.getAttribute && t.getAttribute(attr) !== null)) { t = t.parentNode; } return t && t !== bis ? t : null; }
  /* nur schreiben, wenn sich etwas ändert: sonst geht beim Abfragen der Fokus oder ein gerade gedrückter Knopf verloren */
  function setz(id, h) { var e = $id(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } }
  function fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }
  function ton(n) { if (w.SND) { w.SND.play(n); } }
  function vib(p) { if (w.navigator.vibrate) { try { w.navigator.vibrate(p); } catch (e) {} } }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }
  function opt(val, cur, text) { return '<option value="' + val + '"' + (String(val) === String(cur) ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function zahl(n) { return n < 0 ? "−" + -n : String(n); }
  function mitPlus(n) { return n > 0 ? "+" + n : zahl(n); }
  function zeichen(r) { return r === 1 ? "✓" : r === -1 ? "✕" : "–"; }
  function neuZeichnen(fn) { var a = d.activeElement, id = a && a.id; fn(); if (id && d.activeElement !== a && (a = $id(id))) { try { a.focus(); } catch (e) {} } }
  function tname(t) { return lokal ? Lokal.name(t) : TEAM[t]; }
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
  (function () {
    if (w.UI && w.UI.css) {
      w.UI.css(function (c) {
        return ".dh .pl{background:" + c.sf2 + "}.dh-tg,.dh-kopf,.dh-rat{background:" + c.acs + "}.dh .err,.dh-kopf .eng{color:" + c.err + "}.dh .code{color:" + c.link + "}" +
          ".dh .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.dh .dot.off{background:" + c.mu + "}" +
          ".dh-tg.r1,.dh-tg.rm{background:" + c.bg + ";border:2px solid " + c.ok + ";padding:1px 8px}.dh-tg.rm{border-color:" + c.err + "}" +
          "html .dh .pl .drei .btn[aria-pressed=true]{background:" + c.ac + ";color:" + c.onac + ";border-color:" + c.ac + "}html .dh .pl .drei .btn[aria-pressed=true][data-r=\"-1\"]{background:#b91c1c;color:#fff;border-color:#b91c1c}" +
          ".dh-karte,.dh-dlg{background:" + c.sf + ";color:" + c.tx + "}.dh-stand>.an{border-color:" + c.tx + "}" +
          ".dh input[type=text],.dh input[type=number],.dh select{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
      });
    }
    box.className = "dh";
  })();

  /* ---------- Start ---------- */
  var REGELN = "Zwei Teams sind abwechselnd dran. Einer erklärt seinem Team ein Wort, ohne die verbotenen Wörter auf der Karte zu sagen. Teile des Wortes, Übersetzungen und Buchstabieren gelten auch nicht. Das andere Team passt auf.";
  function home(msg) {
    stop(); frageZu(); wach(false); code = key = ""; v = null; lokal = false; ls("dh.game", null); box.onclick = null;
    var h = '<h2>Drumherum</h2><p class="muted">' + REGELN + "</p>";
    if (server) {
      h += '<button type="button" class="btn big" id="hNeu">Runde erstellen</button>' +
        '<div class="row"><input type="text" class="grow" id="hCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="hJoin">Beitreten</button></div>';
    } else { h += '<p class="muted">Mit mehreren Geräten geht es nur auf dem edding-Server (edding.sytes.net).</p>'; }
    box.innerHTML = h + '<button type="button" class="btn tonal big" id="hLokal">Auf einem Gerät spielen</button><button type="button" class="btn text" id="hEigen">Eigene Karten</button><p class="err" id="err">' + esc(msg || "") + "</p>";
    on("hNeu", function () { needName(function () { post(API, tok({ a: "create", cfg: cfgJson(cfgLesen()) }), function (e, r) { if (e) { home(e); return; } enter(r); }); }); });
    on("hJoin", function () { join($id("hCode").value); });
    enterKey("hCode", function () { join($id("hCode").value); });
    on("hLokal", function () { Lokal.auf(); });
    on("hEigen", function () { eigene(function () {}); });
  }
  function err(m) { var e = $id("err"); if (e) { e.innerHTML = esc(m); } else if (m) { toastMsg(m); } }
  function join(c) {
    c = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 6) { err("Der Code hat 6 Zeichen."); return; }
    needName(function () { joinGo(c, false); });
  }
  function joinGo(c, ok) {
    post(API, tok({ a: "join", code: c, ok: ok ? 1 : null }), function (e, r, status, x) {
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
        '<input type="text" id="nName" maxlength="15" placeholder="Nickname" aria-label="Nickname" autocomplete="nickname"><button type="button" class="btn big" id="nGo">Festlegen</button>' +
        '<p class="muted">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen:</p>' +
        '<div class="row"><input type="text" id="nLink" maxlength="9" placeholder="Code" aria-label="Übertragungscode" style="max-width:160px;margin:0 3px 6px"><button type="button" class="btn tonal" id="nLinkGo">Übernehmen</button></div>' +
        '<button type="button" class="btn text" id="nBack">Zurück</button><p class="err" id="err"></p>';
      function got(e2, r2) { if (e2) { err(e2); return; } ls("lb.token", r2.token); ls("lb.name", r2.name); next(); }
      function neu() { post(LB, tok({ a: "register", name: trim($id("nName").value) }), got); }
      on("nBack", function () { home(); }); on("nGo", neu); enterKey("nName", neu);
      on("nLinkGo", function () { post(LB, tok({ a: "claim", code: String($id("nLink").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") }), got); });
    });
  }

  /* ---------- Blockierte Personen (wie beim Werwolf) ---------- */
  var frage = null, frageId = 0;
  function blocked(pid) { return !!(v && v.blk && v.blk.indexOf(pid) >= 0); }
  function dots(pid, name) { return w.BL && v.blk && pid && pid !== v.my ? w.BL.btn("data-bl", pid + "|" + name, name) : ""; }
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
    code = r.code; key = r.key; lokal = false; ls("dh.game", code); v = null; sig = "";
    box.innerHTML = '<p class="muted">Verbinde …</p>'; poll();
  }
  function leave() { post(API, { a: "leave", code: code, key: key }, function () { home(); }); }
  function stop() { clearTimeout(timer); timer = 0; }
  function poll() {
    stop();
    if (!code) { return; }
    if (busy) { timer = setTimeout(poll, 300); return; }
    busy = true;
    var my = code;
    post(API, { a: "s", code: code, key: key }, function (e, r, status) {
      busy = false;
      if (code !== my) { return; }
      if (e) {
        if (status === 404 || status === 403) { home(e); return; }
        timer = setTimeout(poll, 3000); return;
      }
      update(r);
      timer = setTimeout(poll, d.hidden ? 4000 : v.phase === "zug" ? 800 : 1300);
    });
  }
  /* Ein Zug im Spiel: an den Server oder an Lokal */
  function send(params, cb) {
    if (lokal) { Lokal.tu(params); return; }
    var my = code;
    params.code = code; params.key = key;
    post(API, params, function (e, r) {
      if (code !== my) { return; }
      if (e) { toastMsg(e); if (cb) { cb(e); } return; }
      update(r); if (cb) { cb(null, r); }
    });
  }
  function tu(a, p) { p = p || {}; p.a = a; p.no = v.no; send(p); }
  function update(r) {
    if (v && !lokal && r.ver < v.ver) { return; }               // ältere Antwort, die später kam
    var vor = v, neu = !vor || vor.status !== r.status || vor.no !== r.no, s = r.ver + "|" + r.blk + "|" + (r.p || r.members).map(function (p) { return p.on ? 1 : 0; }).join("");
    v = r;
    endAt = r.left == null ? 0 : +new Date() + r.left * 1000;
    if (r.phase === "zug" && (neu || r.k.length !== vor.k.length)) { karteAb = +new Date(); }
    if (neu) { piep = 99; }
    if (vor) { toene(vor, neu); }
    wach(r.status === "running");
    if (!lokal) { fragen(r); }
    if (r.status === "lobby") {
      if (s !== sig) { if (!neu && tippt()) { s = ""; } else { neuZeichnen(drawLobby); } }
    } else if (s !== sig || neu || lokal) { neuZeichnen(function () { draw(neu); }); }
    sig = s;
    uhr();
  }
  /* In der Lobby nichts neu zeichnen, während man in den Einstellungen tippt */
  function tippt() { var a = d.activeElement; return a && box.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }
  function toene(vor, neu) {
    var i, r, letzte = null;
    if (v.phase === "zug" && neu) { ton("los"); vib(60); return; }
    if (v.k && vor.phase === "zug") {
      for (i = 0; i < v.k.length; i++) { r = v.k[i].r; if (r != null && (!vor.k[i] || vor.k[i].r == null)) { letzte = r; } }
      if (letzte === 1) { ton("bonus"); } else if (letzte === -1) { ton("treffer"); vib([150, 60, 150]); } else if (letzte === 0) { ton("karte"); }
    }
    if (v.phase === "pruefen" && vor.phase === "zug") { ton("aus"); vib([200, 100, 200]); }
    if (v.phase === "bereit" && neu && v.rolle === "erklaert") { ton("dran"); vib([100, 60, 100]); }
    if (v.status === "done" && vor.status === "running" && v.sieger != null && w.SND) { w.SND.end(v.sieger < 0 ? null : lokal || v.p[v.i].t === v.sieger); }
  }
  /* Uhr auf dem Gerät: läuft zwischen den Abfragen weiter */
  function uhr() {
    var t = $id("gZeit"), s = (endAt - new Date()) / 1000;
    if (!v || v.phase !== "zug") { return; }
    if (t) { t.innerHTML = fmt(s); t.className = "zeit" + (s <= 10 ? " eng" : ""); }
    if (s > 0 && s <= 5.05 && Math.ceil(s) < piep) { piep = Math.ceil(s); ton("tick"); }
    if (s <= 0 && lokal) { Lokal.um(); }
  }
  setInterval(uhr, 200);

  /* ---------- Einstellungen: {secs, zuege, stufen, quelle}, gemerkt in „dh.cfg“; die eigenen Karten liegen in „dh.own“ ---------- */
  function cfgLesen() {
    var c = lsJson("dh.cfg") || {}, s = c.stufen instanceof Array ? c.stufen.filter(function (x) { return x === 0 || x === 1 || x === 2; }) : [];
    return { secs: +c.secs || 60, zuege: +c.zuege || 4, stufen: s.length ? s : [0, 1], quelle: c.quelle === "mix" || c.quelle === "eigen" ? c.quelle : "fest" };
  }
  function ownLesen() {
    var o = lsJson("dh.own");
    return o instanceof Array ? o.filter(function (k) { return k instanceof Array && k[0] && k[1] instanceof Array && k[1].length; }).slice(0, EIGENE) : [];
  }
  function cfgJson(c) { return JSON.stringify({ secs: c.secs, zuege: c.zuege, stufen: c.stufen, quelle: c.quelle, own: c.quelle === "fest" ? [] : ownLesen() }); }
  function kartenZahl(n) { return n + (n === 1 ? " eigene Karte" : " eigene Karten"); }
  function cfgHtml(c) {
    var i, n = ownLesen().length, h = '<div class="card"><div class="row nums"><label>Zeit je Zug (Sekunden)<input type="number" id="cSecs" min="30" max="180" value="' + c.secs + '"></label>' +
      '<label>Züge je Team<input type="number" id="cZuege" min="2" max="10" value="' + c.zuege + '"></label></div>' +
      '<label for="cQuelle">Karten</label><select id="cQuelle">' + opt("fest", c.quelle, "Mitgelieferte Karten") + opt("mix", c.quelle, "Gemischt mit eigenen Karten") + opt("eigen", c.quelle, "Nur eigene Karten") + "</select>";
    if (c.quelle !== "eigen") {
      h += "<div>";
      for (i = 0; i < 3; i++) { h += '<label class="ck"><input type="checkbox" id="cStufe' + i + '" data-stufe="' + i + '"' + (c.stufen.indexOf(i) >= 0 ? " checked" : "") + ">" + STUFE[i] + "</label>"; }
      h += "</div>";
    }
    if (c.quelle !== "fest") { h += '<p style="margin:8px 0">' + (n ? kartenZahl(n) + "." : "<b>Du hast noch keine eigenen Karten.</b>") + (c.quelle === "mix" && !lokal ? " Sie kommen nur, wenn du nicht selbst rätst." : "") + '</p><button type="button" class="btn tonal" id="cEigen">Eigene Karten bearbeiten</button>'; }
    return h + "</div>";
  }
  /* save(neu) nach jeder Änderung; neu = es ändern sich andere Felder, also gleich neu zeichnen */
  function cfgBinden(c, save) {
    function merk(neu) { ls("dh.cfg", JSON.stringify(c)); save(neu); }
    function num(id, k, lo, hi) { var e = $id(id); e.onchange = function () { var x = parseInt(e.value, 10); if (!isNaN(x)) { c[k] = Math.max(lo, Math.min(hi, x)); } e.value = c[k]; merk(false); }; }
    num("cSecs", "secs", 30, 180); num("cZuege", "zuege", 2, 10);
    $id("cQuelle").onchange = function () { c.quelle = this.value; merk(true); };
    [0, 1, 2].forEach(function (i) {
      var e = $id("cStufe" + i);
      if (!e) { return; }
      e.onchange = function () {
        var s = [0, 1, 2].filter(function (k) { return $id("cStufe" + k).checked; });
        if (!s.length) { e.checked = true; toastMsg("Eine Stufe muss dabei sein."); return; }
        c.stufen = s; merk(false);
      };
    });
    on("cEigen", function () { eigene(function () { save(true); }); });
  }
  function cfgText(c) {
    return "<p><b>" + c.secs + " Sekunden je Zug</b> · " + c.zuege + " Züge je Team</p><p>" + (c.quelle === "eigen" ? "Nur eigene Karten von " + esc(c.vonName) : "Karten: " + c.stufen.map(function (i) { return STUFE[i]; }).join(", ") + (c.quelle === "mix" ? ", gemischt mit " + c.eigene + (c.eigene === 1 ? " eigenen Karte" : " eigenen Karten") + " von " + esc(c.vonName) : "")) + "</p>";
  }

  /* ---------- Eigene Karten: Dialog über der Seite, damit das Abfragen nichts wegwischt. fertig() nach dem Schließen ---------- */
  function eigene(fertig) {
    var l = ownLesen(), nr = -1, vorher = d.activeElement, b = d.createElement("div");
    b.className = "dh dh-back"; b.setAttribute("role", "dialog"); b.setAttribute("aria-modal", "true"); b.setAttribute("aria-label", "Eigene Karten");
    d.body.appendChild(b);
    function merk() { ls("dh.own", JSON.stringify(l)); }
    function zeig(wohin) {
      var k = nr >= 0 ? l[nr] : ["", []], i, h = '<div class="dh-dlg"><h2>Eigene Karten</h2><p class="muted">Bis zu ' + EIGENE + ' Karten. Sie bleiben in diesem Browser gespeichert. Mit einer Online-Runde gehen sie an den Server und verschwinden dort mit der Runde.</p>' +
        '<label for="eW">Wort</label><input type="text" id="eW" maxlength="40" autocomplete="off" value="' + esc(k[0]) + '"><label for="eV0">Verbotene Wörter (1 bis 5)</label>';
      for (i = 0; i < 5; i++) { h += '<input type="text" id="eV' + i + '" maxlength="30" autocomplete="off" aria-label="Verbotenes Wort ' + (i + 1) + '" value="' + esc(k[1][i] || "") + '">'; }
      h += '<p class="err" id="eErr"></p><div class="row"><button type="button" class="btn" id="eOk">' + (nr >= 0 ? "Änderung speichern" : "Karte hinzufügen") + "</button>" + (nr >= 0 ? '<button type="button" class="btn text" id="eAb">Abbrechen</button>' : "") + "</div>";
      if (l.length) { h += "<h3>" + kartenZahl(l.length) + "</h3>"; }
      for (i = l.length - 1; i >= 0; i--) {
        h += '<div class="pl"><span class="nm">' + esc(l[i][0]) + "<small>" + esc(l[i][1].join(", ")) + '</small></span><button type="button" class="btn tonal" data-aend="' + i + '" aria-label="' + esc(l[i][0]) + ' ändern">Ändern</button><button type="button" class="btn text" data-weg="' + i + '" aria-label="' + esc(l[i][0]) + ' löschen">✕</button></div>';
      }
      b.innerHTML = h + '<button type="button" class="btn big" id="eZu" style="margin-top:12px">Fertig</button></div>';
      for (i = 0; i < 6; i++) { (function (n) { enterKey(n ? "eV" + (n - 1) : "eW", function () { if (n < 5) { $id("eV" + n).focus(); } else { speichern(); } }); })(i); }
      if (wohin) { b.scrollTop = 0; $id(wohin).focus(); }
    }
    function speichern() {
      var t = trim($id("eW").value), n = norm(t), x = [], i, y, f = "";
      for (i = 0; i < 5; i++) { y = trim($id("eV" + i).value); if (y && !x.some(function (z) { return norm(z) === norm(y); })) { x.push(y); } }
      if (!n) { f = "Das Wort fehlt."; } else if (!x.length) { f = "Trag mindestens ein verbotenes Wort ein."; }
      else if (l.some(function (k, j) { return j !== nr && norm(k[0]) === n; })) { f = "Diese Karte gibt es schon."; }
      else if (nr < 0 && l.length >= EIGENE) { f = "Mehr als " + EIGENE + " Karten gehen nicht."; }
      if (f) { $id("eErr").innerHTML = f; return false; }
      if (nr >= 0) { l[nr] = [t, x]; } else { l.push([t, x]); }
      nr = -1; merk(); zeig("eW"); return true;
    }
    function halb() { var i; for (i = 0; i < 6; i++) { if (trim($id(i ? "eV" + (i - 1) : "eW").value)) { return true; } } return false; }
    function zu() {
      if (nr < 0 && halb() && !w.confirm("Die angefangene Karte ist noch nicht gespeichert. Trotzdem schließen?")) { return; }
      d.removeEventListener("keydown", taste, false); d.body.removeChild(b); if (vorher && vorher.focus) { try { vorher.focus(); } catch (e) {} } fertig();
    }
    function taste(e) {
      var f, a = d.activeElement;
      if (e.keyCode === 27) { zu(); return; }
      if (e.keyCode !== 9) { return; }
      f = b.querySelectorAll("button,input");                    // Tab bleibt im Dialog
      if (e.shiftKey && a === f[0]) { f[f.length - 1].focus(); e.preventDefault(); } else if (!e.shiftKey && (a === f[f.length - 1] || !b.contains(a))) { f[0].focus(); e.preventDefault(); }
    }
    b.onclick = function (e) {
      var t = mitAttr(e, "data-aend", b), i;
      if (t) { nr = +t.getAttribute("data-aend"); zeig("eW"); return; }
      if ((t = mitAttr(e, "data-weg", b))) {
        i = +t.getAttribute("data-weg");
        if (w.confirm("„" + l[i][0] + "“ löschen?")) { l.splice(i, 1); nr = -1; merk(); zeig("eW"); }
        return;
      }
      t = mitAttr(e, "id", b); t = t && t.id;
      if (t === "eOk") { speichern(); } else if (t === "eAb") { nr = -1; zeig("eW"); } else if (t === "eZu") { zu(); }
    };
    d.addEventListener("keydown", taste, false);
    zeig("eW");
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
  function teamHtml(t) {
    return '<div><div class="titel dh-t' + t + '">' + TEAM[t] + "</div>" + v.members.filter(function (m) { return m.t === t; }).map(function (m) {
      return '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + (m.host || blocked(m.pid) ? "<small>" + (m.host ? "Gastgeber" : "blockiert") + "</small>" : "") + "</span>" + (m.pid === v.my ? "" : '<span class="kn">') +
        (v.host && m.pid !== v.my ? '<button type="button" class="btn text" data-zu="' + m.pid + '" data-t="' + (1 - t) + '" aria-label="' + esc(m.name) + " zu " + TEAM[1 - t] + '">' + (t ? "←" : "→") + '</button><button type="button" class="btn text" data-kick="' + m.pid + '" aria-label="' + esc(m.name) + ' entfernen">✕</button>' : "") + (m.pid === v.my ? "" : dots(m.pid, m.name) + "</span>") + "</div>";
    }).join("") + "</div>";
  }
  function drawLobby() {
    var c = v.cfg, n = v.members.length, je = [0, 0], mein = 0, fehlt, h, nc;
    v.members.forEach(function (m) { je[m.t]++; if (m.pid === v.my) { mein = m.t; } });
    fehlt = je[0] < 2 || je[1] < 2;
    h = '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + '</h3><p class="muted">Mitspieler öffnen Drumherum, tippen auf „Beitreten“ und geben den Code ein. Oder sie scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="lQr"></span><button type="button" class="btn tonal" id="lCopy" style="margin-top:8px">Link kopieren</button></div>' +
      "<h3>Teams (" + n + (n === 1 ? " Person" : " Leute") + ')</h3><div class="dh-teams">' + teamHtml(0) + teamHtml(1) + '</div><div class="row"><button type="button" class="btn tonal" id="lWechsel">Zu ' + TEAM[1 - mein] + " wechseln</button>" +
      (v.host && n > 2 ? '<button type="button" class="btn tonal" id="lMisch">Teams auslosen</button>' : "") + "</div><h3>Einstellungen</h3>";
    if (v.host) {
      nc = { secs: c.secs, zuege: c.zuege, stufen: c.stufen.slice(), quelle: c.quelle };
      h += cfgHtml(nc) + '<button type="button" class="btn big" id="lStart"' + (fehlt ? " disabled" : "") + ">Spiel starten</button>" + (fehlt ? '<p class="muted">Jedes Team braucht mindestens 2 Leute.</p>' : "");
    } else { h += '<div class="card">' + cfgText(c) + '<p class="muted" style="margin:0">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>"; }
    box.innerHTML = h + '<p class="err" id="err"></p><button type="button" class="btn text" id="lWeg">Runde verlassen</button>';
    withQr(function () {
      try { var qr = w.qrcode(0, "M"), el = $id("lQr"); qr.addData(joinUrl()); qr.make(); if (el) { el.innerHTML = '<img class="qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">'; } } catch (e) {}
    });
    on("lCopy", function () { var u = joinUrl(); if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(function () { toastMsg("Link kopiert"); }, function () { w.prompt("Link:", u); }); } else { w.prompt("Link:", u); } });
    on("lWeg", function () { if (w.confirm("Runde verlassen?")) { leave(); } });
    on("lWechsel", function () { send({ a: "team", t: 1 - mein }); });
    on("lMisch", function () { send({ a: "mischen" }); });
    box.onclick = function (e) {
      var t = mitAttr(e, "data-bl", box);
      if (t) { blToggle(t.getAttribute("data-bl")); return; }
      if ((t = mitAttr(e, "data-kick", box))) { send({ a: "kick", who: t.getAttribute("data-kick") }); return; }
      if ((t = mitAttr(e, "data-zu", box))) { send({ a: "team", who: t.getAttribute("data-zu"), t: t.getAttribute("data-t") }); }
    };
    if (!v.host) { return; }
    function save(cb) {
      clearTimeout(cfgTimer); cfgTimer = 0;
      var my = code;
      post(API, { a: "cfg", code: code, key: key, cfg: cfgJson(nc) }, function (e, r) {
        if (code !== my) { return; }
        if (e) { err(e); return; }
        if (typeof cb === "function") { v = r; cb(); return; }
        if (cfgTimer) { return; }                              // schon wieder geändert: die nächste Antwort abwarten
        update(r);
      });
    }
    cfgBinden(nc, function (neu) {
      clearTimeout(cfgTimer); cfgTimer = 0;
      if (neu) { c.quelle = nc.quelle; c.secs = nc.secs; c.zuege = nc.zuege; c.stufen = nc.stufen; save(); neuZeichnen(drawLobby); } else { cfgTimer = setTimeout(save, 500); }
    });
    on("lStart", function () { save(function () { send({ a: "start" }); }); });   // vorher noch einmal sichern: gilt auch für Karten, die es nur in diesem Browser gibt
  }

  /* ---------- Spiel, mit eigenem Gerät und auf einem Gerät ----------
     Feste Bereiche, jeder wird nur neu geschrieben, wenn er sich ändert (setz). */
  function draw(neu) {
    if (!$id("gStand")) {
      box.innerHTML = '<div id="gStand"></div><div id="gKopf" aria-live="polite"></div><div id="gMitte"></div><div id="gKnopf"></div><div id="gListe"></div><div id="gUnten"></div>'; box.onclick = klick;
    }
    var f = { bereit: bereit, zug: zug, pruefen: pruefen, ende: ende }[v.phase]();
    setz("gStand", v.phase === "ende" ? "" : standHtml());
    setz("gKopf", f.kopf || ""); setz("gMitte", f.mitte || ""); setz("gKnopf", f.knopf || ""); setz("gListe", f.liste || "");
    setz("gUnten", v.status !== "running" || (lokal && v.phase === "zug") ? "" : lokal ? '<button type="button" class="btn text" data-los="ende">Spiel abbrechen</button>' :
      '<button type="button" class="btn text" data-los="leave">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" data-los="ende">Spiel für alle beenden</button>' : ""));
    if (neu) { w.scrollTo(0, 0); }
  }
  function standHtml() {
    return '<div class="dh-stand">' + [0, 1].map(function (t) {
      return '<div class="dh-t' + t + (t === v.t ? " an" : "") + '"><span>' + esc(tname(t)) + "</span><b>" + zahl(v.pkt[t]) + (t === v.t && v.phase !== "bereit" && v.plus ? "<i>" + mitPlus(v.plus) + "</i>" : "") + "</b></div>";
    }).join("") + "</div>";
  }
  function kopf(titel, sub, zeit) {
    return '<div class="dh-kopf"><div><b>' + titel + "</b>" + (sub ? "<span>" + sub + "</span>" : "") + "</div>" + (zeit ? '<div class="zeit" id="gZeit"></div>' : "") + "</div>";
  }
  function zugText() { return v.extra ? "Gleichstand: ein Zug extra für jedes Team" : "Zug " + (Math.floor(v.n / 2) + 1) + " von " + v.max / 2; }
  function erklaerer() { return lokal ? "" : esc(v.p[v.er].name); }
  function bereit() {
    var ich = v.rolle === "erklaert", g = esc(tname(1 - v.t)), t = esc(tname(v.t)), h;
    if (lokal) {
      h = "<b>" + t + " ist dran</b><p style=\"margin:10px 0 0\">Wer erklärt, nimmt das Gerät. Jemand aus " + g + " schaut mit und tippt bei einem verbotenen Wort auf „Verboten!“.</p>";
    } else if (ich) { h = "<b>Du erklärst!</b><p style=\"margin:10px 0 0\">Dein Team rät. " + g + " sieht die Karte mit und passt auf.</p>"; }
    else { h = "<b>" + erklaerer() + " erklärt gleich</b><p style=\"margin:10px 0 0\">" + (v.rolle === "raet" ? "Rate laut mit, sobald es losgeht." : "Ihr seht gleich die Karte mit. Fällt ein verbotenes Wort, tippt auf „Verboten!“.") + "</p>"; }
    return { kopf: kopf(zugText(), t + " ist dran"), mitte: '<div class="dh-rat">' + h + "</div>",
      knopf: (ich || lokal ? '<button type="button" class="btn big" data-tu="los">Los geht’s</button>' : "") + (!lokal && v.host ? '<button type="button" class="btn text" data-tu="anderer">Jemand anderes soll erklären</button>' : "") };
  }
  function karteHtml(k) {
    return '<div class="dh-karte k' + v.t + '"><div class="wort dh-t' + v.t + (k.w.length > 14 ? " lang" : "") + '">' + esc(k.w) + "</div><ul>" + k.v.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>";
  }
  function fertigHtml() {
    var a = v.k.filter(function (k) { return k.r != null; });
    return a.length ? '<div class="dh-fertig">' + a.map(function (k) { return '<span class="dh-tg' + (k.r === 1 ? " r1" : k.r ? " rm" : "") + '">' + zeichen(k.r) + " " + esc(k.w) + "</span> "; }).join("") + "</div>" : "";
  }
  function zug() {
    var k = v.k[v.k.length - 1], verb = '<button type="button" class="btn dh-nein" data-tu="verboten">Verboten!</button>',
      passen = '<button type="button" class="btn tonal" data-tu="passen"' + (v.passen > 0 ? "" : " disabled") + ">Weiter<small>noch " + v.passen + "-mal</small></button>", ja = '<button type="button" class="btn ja" data-tu="richtig">Richtig</button>';
    if (v.rolle === "raet") { return { kopf: kopf(erklaerer() + " erklärt", "", true), mitte: '<div class="dh-rat"><b>Rate mit!</b></div>', liste: fertigHtml() }; }
    if (v.rolle === "passt") { return { kopf: kopf(erklaerer() + " erklärt", "Pass auf verbotene Wörter auf", true), mitte: karteHtml(k), knopf: '<div class="dh-knopf">' + verb + "</div>", liste: fertigHtml() }; }
    return { kopf: kopf(lokal ? esc(tname(v.t)) + " rät" : "Du erklärst", lokal ? "" : "Dein Team rät", true), mitte: karteHtml(k), knopf: '<div class="dh-knopf">' + passen + (lokal ? verb : "") + ja + "</div>", liste: fertigHtml() };
  }
  function pruefen() {
    var h = v.k.map(function (k, i) {
      var t = '<span class="dh-tg' + (k.r === 1 ? " r1" : k.r ? " rm" : "") + '">' + (k.r === 1 ? "Richtig" : k.r === -1 ? "Verboten" : k.r === 0 ? "Übersprungen" : "Offen") + "</span>";
      if (v.host) {
        t = '<span class="drei" role="group" aria-label="' + esc(k.w) + '">' + [[1, "Richtig"], [0, "Zählt nicht"], [-1, "Verboten"]].map(function (x) {
          var an = (k.r || 0) === x[0];
          return '<button type="button" class="btn' + (an ? "" : " tonal") + '" id="w' + i + "_" + (x[0] + 1) + '" data-wert="' + i + '" data-r="' + x[0] + '" aria-pressed="' + an + '" aria-label="' + x[1] + '" title="' + x[1] + '">' + zeichen(x[0]) + "</button>";
        }).join("") + "</span>";
      }
      return '<div class="pl"><span class="nm">' + esc(k.w) + "<small>" + esc(k.v.join(", ")) + "</small></span>" + t + "</div>";
    }).join("");
    return { kopf: kopf("Die Zeit ist um", mitPlus(v.plus) + (Math.abs(v.plus) === 1 ? " Punkt" : " Punkte") + " für " + esc(tname(v.t))), liste: h + (v.host ? '<p class="muted">Stimmt etwas nicht? Dann ändere es hier: ✓ ist +1, – ist 0, ✕ ist −1.</p>' : ""),
      knopf: v.host ? '<button type="button" class="btn big" data-tu="weiter">Werten und weiter</button>' : '<p class="muted" style="text-align:center">' + esc(v.hostName) + " prüft und macht weiter.</p>" };
  }
  function ende() {
    var s = v.sieger, titel = v.grund ? "Das Spiel ist vorbei" : s < 0 ? "Unentschieden!" : esc(tname(s)) + " gewinnt!", h = "";
    if (!lokal) {
      h = '<div class="dh-teams">' + [0, 1].map(function (t) {
        return "<div>" + v.p.filter(function (p) { return p.t === t; }).sort(function (a, b) { return b.ok - a.ok; }).map(function (p) {
          return '<div class="pl"><span class="nm">' + esc(p.name) + "<small>" + p.ok + " erklärt" + (p.weg ? ", gegangen" : "") + "</small></span>" + dots(p.pid, p.name) + "</div>";
        }).join("") + "</div>";
      }).join("") + "</div>";
    }
    return { kopf: kopf(titel, esc(v.grund)), mitte: '<div class="dh-stand">' + [0, 1].map(function (t) { return '<div class="dh-t' + t + (s < 0 || s === t || s == null ? " an" : "") + '" style="padding:14px 10px"><span>' + esc(tname(t)) + '</span><b style="font-size:40px">' + zahl(v.pkt[t]) + "</b></div>"; }).join("") + "</div>",
      liste: h, knopf: (v.host ? '<button type="button" class="btn big" data-los="again">Noch ein Spiel</button>' : '<p class="muted" style="text-align:center">' + esc(v.hostName) + " kann ein neues Spiel starten.</p>") +
        '<button type="button" class="btn tonal big" data-los="home">' + (lokal ? "Einstellungen" : "Runde verlassen") + "</button>" };
  }
  function klick(e) {
    var t = mitAttr(e, "data-bl", box), a;
    if (t) { blToggle(t.getAttribute("data-bl")); return; }
    if ((t = mitAttr(e, "data-tu", box))) {
      a = t.getAttribute("data-tu");
      if (a === "richtig" || a === "passen" || a === "verboten") {
        // Die Karte hat gerade gewechselt: Der Tipp galt sicher noch der vorigen
        if (v.phase !== "zug" || new Date() - karteAb < (v.rolle === "passt" ? 700 : 350)) { return; }
        tu(a, { k: v.k.length - 1 }); return;
      }
      tu(a); return;
    }
    if ((t = mitAttr(e, "data-wert", box))) { tu("wert", { k: +t.getAttribute("data-wert"), r: +t.getAttribute("data-r") }); return; }
    if ((t = mitAttr(e, "data-los", box))) {
      a = t.getAttribute("data-los");
      if (a === "again") { send({ a: "again" }); }
      else if (a === "home") { if (lokal) { send({ a: "setup" }); } else { leave(); } }
      else if (a === "leave" && w.confirm("Runde verlassen? Du kannst dann nicht mehr zurück.")) { leave(); }
      else if (a === "ende" && w.confirm(lokal ? "Spiel abbrechen?" : "Spiel für alle beenden?")) { send({ a: lokal ? "setup" : "ende" }); }
    }
  }

  /* ---------- Ein Gerät zum Herumreichen, ohne Server ----------
     Regeln wie in drumherum.php. S liegt in „dh.local“: names, weg (gespielte Wörter) und das laufende Spiel. Nach dem Neuladen läuft die Uhr weiter. */
  var Lokal = (function () {
    var S = null, ver = 0;
    function save() { ls("dh.local", JSON.stringify(S)); }
    function name(t) { return (S && S.names[t]) || TEAM[t]; }
    function plus() { return S.k.reduce(function (s, k) { return s + (k.r || 0); }, 0); }
    function sicht() {
      return { ver: ++ver, status: S.phase === "ende" ? "done" : "running", phase: S.phase, no: S.no, host: true, rolle: "geraet", t: S.t, n: S.n, max: S.max, extra: S.extra, pkt: S.pkt, plus: plus(), p: [], blk: null,
        left: S.phase === "zug" ? Math.max(0, (S.until - new Date()) / 1000) : null, k: JSON.parse(JSON.stringify(S.k)), passen: PASSEN - S.k.filter(function (k) { return k.r === 0; }).length, sieger: S.sieger, grund: "" };
    }
    function zeig() { save(); update(sicht()); }
    function phase(p) { S.phase = p; S.no++; }
    function karte() {
      var c = S.c, own = ownLesen(), fest = [], alle, l, k;
      function neu(a) { return a.filter(function (x) { return S.weg.indexOf(norm(x[0])) < 0; }); }
      c.stufen.forEach(function (s) { fest = fest.concat(KARTEN[s]); });
      alle = c.quelle === "eigen" || (c.quelle === "mix" && !rnd(3) && neu(own).length) ? own : fest;
      l = neu(alle);
      if (!l.length) {                                           // alles gespielt: von vorn, nur nicht die Karten dieses Zugs
        k = alle.map(function (x) { return norm(x[0]); });
        S.weg = S.weg.filter(function (x) { return k.indexOf(x) < 0; });
        l = alle.filter(function (x) { return !S.k.some(function (y) { return norm(y.w) === norm(x[0]); }); });
        if (!l.length) { phase("pruefen"); return; }
      }
      k = l[rnd(l.length)]; S.weg.push(norm(k[0])); S.k.push({ w: k[0], v: k[1], r: null });
    }
    function start() {
      var c = cfgLesen();
      if (c.quelle === "eigen" && !ownLesen().length) { err("Leg zuerst eigene Karten an."); return; }
      S.c = c; S.no = S.no || 0; S.pkt = [0, 0]; S.t = rnd(2); S.n = 0; S.max = c.zuege * 2; S.extra = false; S.sieger = null; S.k = [];
      phase("bereit"); zeig();
    }
    function tuWas(p) {
      var a = p.a, k = S.k[p.k], z = { richtig: 1, passen: 0, verboten: -1 };
      if (a === "again") { start(); return; }
      if (a === "setup") { S.phase = "setup"; save(); setup(); return; }
      if (p.no !== S.no) { return; }
      if (a === "los" && S.phase === "bereit") { S.k = []; S.until = +new Date() + S.c.secs * 1000; phase("zug"); karte(); }
      else if (z.hasOwnProperty(a) && S.phase === "zug" && k && k.r === null) { k.r = z[a]; if (new Date() >= S.until) { phase("pruefen"); } else { karte(); } }
      else if (a === "wert" && S.phase === "pruefen" && k) { k.r = p.r; }
      else if (a === "weiter" && S.phase === "pruefen") { werten(); }
      zeig();
    }
    function werten() {
      S.pkt[S.t] += plus(); S.n++; S.k = [];
      if (S.n >= S.max) {
        if (S.pkt[0] !== S.pkt[1] || S.extra) { S.sieger = S.pkt[0] === S.pkt[1] ? -1 : S.pkt[0] > S.pkt[1] ? 0 : 1; phase("ende"); return; }
        S.extra = true; S.max += 2;
      }
      S.t = 1 - S.t; phase("bereit");
    }
    function um() { if (S.phase === "zug" && new Date() >= S.until) { phase("pruefen"); zeig(); } }
    function setup() {
      var c = cfgLesen();
      v = null; wach(false); box.onclick = null;
      box.innerHTML = '<h2>Auf einem Gerät</h2><p class="muted">Bildet zwei Teams und reicht das Gerät herum. Geht auch ohne Internet.</p><div class="row nums"><label>Team 1<input type="text" id="sN0" maxlength="15" autocomplete="off" value="' + esc(name(0)) + '"></label><label>Team 2<input type="text" id="sN1" maxlength="15" autocomplete="off" value="' + esc(name(1)) + '"></label></div>' +
        "<h3>Einstellungen</h3>" + cfgHtml(c) + '<p class="err" id="err"></p><button type="button" class="btn big" id="sStart">Spiel starten</button><button type="button" class="btn text" id="sBack">Zurück</button>';
      [0, 1].forEach(function (t) { var e = $id("sN" + t); e.onchange = function () { S.names[t] = trim(e.value); e.value = name(t); save(); }; });
      cfgBinden(c, function (neu) { if (neu) { neuZeichnen(setup); } });
      on("sStart", start); on("sBack", function () { home(); });
    }
    function auf() {
      stop(); code = key = ""; ls("dh.game", null); lokal = true; v = null; sig = "";
      S = lsJson("dh.local");
      if (!S || !(S.names instanceof Array) || !(S.weg instanceof Array)) { S = { names: ["", ""], weg: [], phase: "setup" }; }
      if (!S.c || S.phase === "setup" || S.phase === "ende") { setup(); return; }
      if (S.phase === "zug" && new Date() >= S.until) { phase("pruefen"); }
      zeig();
    }
    return { auf: auf, tu: tuWas, um: um, name: name, st: function () { return S; } };
  })();

  /* ---------- Los ---------- */
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), alt = ls("dh.game");
    if (m && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    if (!server) { home(); return; }
    if (m) { home(); if (alt === m[1].toUpperCase()) { joinGo(alt, false); } else { join(m[1]); } return; }
    if (!alt) { home(); return; }
    box.innerHTML = '<p class="muted">Verbinde …</p>';
    post(API, tok({ a: "enter", code: alt }), function (e, r) { if (e) { home(e); return; } enter(r); });
  })();
  if (typeof onLeave === "function") { onLeave(stop); }
  d.addEventListener("visibilitychange", function () { if (!d.hidden) { if (code) { poll(); } if (will) { wach(true); } } });
  w.__dh = { view: function () { return v; }, lokal: function () { return Lokal.st(); }, um: function (ms) { Lokal.st().until = endAt = +new Date() + ms; } };
})(window, document);
