/* edding – Funkspruch. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/funkspruch/). Braucht design.js, common.js, blockieren.js, offen.js, woerter.js und stil.css.

   Zwei Teams suchen ihre Wörter auf einem Feld aus 24. Den Plan kennen nur die beiden Funker, sie geben Hinweise aus einem Wort und einer Zahl.
   Zwei Spielarten:
     jeder am eigenen Gerät – Server /api/funkspruch.php, dort steht auch, was in der Ansicht v steckt. Den Plan bekommen nur die Funker geschickt.
     ein Gerät zum Herumreichen – Lokal, ohne Server und ohne Internet. Lokal liefert dieselbe Ansicht (rolle „geraet“), gezeichnet wird mit demselben Code. */
(function (w, d) {
  "use strict";
  var API = "/api/funkspruch.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", WOERTER = w.FUNKSPRUCH_WOERTER, FELDER = 24, EIGENE = 200, LANG = 16;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var box = d.getElementById("fu"), v = null, lokal = false, code = "", key = "", timer = 0, busy = false, sig = "", cfgTimer = 0, endAt = 0, piep = 99;
  var wahl = -1, halt = false, frisch = false;                  // wahl = angetipptes Feld, das noch bestätigt werden muss; halt = Plan auf dem gemeinsamen Gerät gerade zu sehen; frisch = eben aufgedeckt
  var TEAM = ["Team Blau", "Team Orange"], ART = ["Blau", "Orange", "neutral", "Kurzschluss"];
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
        return ".fu .pl{background:" + c.sf2 + "}.fu .err{color:" + c.err + "}.fu .code{color:" + c.link + "}" +
          ".fu .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.fu .dot.off{background:" + c.mu + "}" +
          ".fu-f{background:" + c.sf + ";color:" + c.tx + ";border-color:" + c.bd + "}.fu-f.wahl{border-color:" + c.tx + "}.fu-f.p2{border-color:" + c.mu + "}" +
          ".fu-meld{background:" + c.acs + "}.fu-frage{background:" + c.sf2 + "}.fu-stand>.an{border-color:" + c.tx + "}.fu-dlg{background:" + c.sf + ";color:" + c.tx + "}" +
          ".fu input[type=text],.fu select,.fu textarea{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
      });
    }
    box.className = "fu";
  })();

  /* ---------- Start ---------- */
  var REGELN = "Zwei Teams suchen ihre Wörter auf dem Spielfeld. Nur der Funker sieht, welche es sind. Er gibt einen Hinweis aus einem Wort und einer Zahl, zum Beispiel „Zoo 3“ für drei Wörter, die dazu passen. Vorsicht vor dem Kurzschluss!";
  function home(msg) {
    stop(); frageZu(); wach(false); code = key = ""; v = null; lokal = false; halt = false; ls("fu.game", null); box.onclick = null;
    var h = '<h2>Funkspruch</h2><p class="muted">' + REGELN + "</p>";
    if (server) {
      h += '<button type="button" class="btn big" id="hNeu">Runde erstellen</button>' +
        '<div class="row"><input type="text" class="grow" id="hCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="hJoin">Beitreten</button></div><div id="hOffen"></div>';
    } else { h += '<p class="muted">Mit mehreren Geräten geht es nur auf dem edding-Server (edding.sytes.net).</p>'; }
    box.innerHTML = h + '<button type="button" class="btn tonal big" id="hLokal">Auf einem Gerät spielen</button><button type="button" class="btn text" id="hEigen">Eigene Wörter</button><p class="err" id="err">' + esc(msg || "") + "</p>";
    on("hNeu", function () { needName(function () { post(API, tok({ a: "create", cfg: cfgJson(cfgLesen()) }), function (e, r) { if (e) { home(e); return; } enter(r); }); }); });
    on("hJoin", function () { join($id("hCode").value); });
    enterKey("hCode", function () { join($id("hCode").value); });
    if (w.OFFEN) { w.OFFEN.liste($id("hOffen"), "funkspruch", offenJoin); }
    on("hLokal", function () { Lokal.auf(); });
    on("hEigen", function () { eigene(function () {}); });
  }
  function err(m) { var e = $id("err"); if (e) { e.innerHTML = esc(m); } else if (m) { toastMsg(m); } }
  function join(c) {
    c = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 6) { err("Der Code hat 6 Zeichen."); return; }
    needName(function () { joinGo(c, false); });
  }
  function offenJoin(id) { needName(function () { joinGo(null, false, id); }); }   // aus „Offene Runden“ (offen.js)
  function joinGo(c, ok, offen) {
    post(API, tok({ a: "join", code: c, offen: offen, ok: ok ? 1 : null }), function (e, r, status, x) {
      if (x && x.blocked && w.BL) { w.BL.join(x.blocked, function (y) { if (y) { joinGo(c, true, offen); } else { home(); } }); return; }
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
    code = r.code; key = r.key; lokal = false; ls("fu.game", code); v = null; sig = "";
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
      timer = setTimeout(poll, d.hidden ? 4000 : v.phase === "raten" ? 800 : 1200);
    });
  }
  /* Ein Zug im Spiel: an den Server oder an Lokal */
  function send(params, cb, still) {
    if (lokal) { Lokal.tu(params, cb); return; }
    var my = code;
    params.code = code; params.key = key;
    post(API, params, function (e, r) {
      if (code !== my) { return; }
      if (e) { if (!still) { toastMsg(e); } if (cb) { cb(e); } return; }
      update(r); if (cb) { cb(null, r); }
    });
  }
  function tu(a, p) { p = p || {}; p.a = a; p.no = v.no; send(p); }
  function update(r) {
    if (v && !lokal && r.ver < v.ver) { return; }               // ältere Antwort, die später kam
    var vor = v, neu = !vor || vor.status !== r.status || vor.no !== r.no, s = r.ver + "|" + r.blk + "|" + r.brauch + "|" + (r.p || r.members).map(function (p) { return p.on ? 1 : 0; }).join("");
    v = r;
    endAt = r.left == null ? 0 : +new Date() + r.left * 1000;
    frisch = !!(r.letzt && vor && vor.status !== "lobby" && (!vor.letzt || vor.letzt.nr !== r.letzt.nr));
    if (neu) { piep = 99; halt = false; }
    if (neu || (wahl >= 0 && r.f && r.f[wahl].auf)) { wahl = -1; }
    if (vor) { toene(vor, neu); }
    wach(r.status === "running");
    if (!lokal) { fragen(r); }
    if (r.status === "lobby") {
      if (s !== sig) { if (!neu && tippt()) { s = ""; } else { neuZeichnen(drawLobby); } }
    } else if (s !== sig || neu || lokal) { neuZeichnen(function () { draw(neu && !(vor && vor.phase === "hinweis" && r.phase === "raten")); }); }
    sig = s;
    uhr();
  }
  /* In der Lobby nichts neu zeichnen, während man in den Einstellungen tippt */
  function tippt() { var a = d.activeElement; return a && box.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }
  function toene(vor, neu) {
    var a = v.letzt && v.letzt.art;
    if (v.status === "done" && vor.status === "running") { if (a === "falle" && frisch) { vib([200, 80, 300]); } if (v.sieger != null && w.SND) { w.SND.end(lokal || v.p[v.i].t === v.sieger); } return; }
    if (v.status !== "running") { return; }
    if (frisch) {
      ton({ richtig: "bonus", neutral: "karte", gegner: "falsch", falle: "zisch", zeit: "aus" }[a] || "klick");
      vib(a === "falle" ? [200, 80, 300] : a === "richtig" ? 40 : 100);
    } else if (neu && v.phase === "raten") { ton("nachricht"); vib(60); }
    if (neu && v.phase === "hinweis" && v.rolle === "funkt") { ton("dran"); vib([100, 60, 100]); }
  }
  /* Uhr auf dem Gerät: läuft zwischen den Abfragen weiter */
  function uhr() {
    var t = $id("gZeit"), s = (endAt - new Date()) / 1000;
    if (!v || v.status !== "running" || !endAt) { return; }
    if (t) { t.innerHTML = fmt(s); t.className = "zeit" + (s <= 10 ? " eng" : ""); }
    if (s > 0 && s <= 5.05 && Math.ceil(s) < piep && (lokal || v.rolle === "raet" || v.rolle === "funkt")) { piep = Math.ceil(s); ton("tick"); }
    if (s <= 0 && lokal) { Lokal.um(); }
  }
  setInterval(uhr, 200);

  /* ---------- Einstellungen: {hin, rat, falle, quelle}, gemerkt in „fu.cfg“; die eigenen Wörter liegen in „fu.own“ ---------- */
  function zeitOk(x) { return x === 0 || (x > 0 && x <= 300 && x % 60 === 0); }
  function cfgLesen() {
    var c = lsJson("fu.cfg") || {};
    return { hin: zeitOk(c.hin) ? c.hin : 120, rat: zeitOk(c.rat) ? c.rat : 120, falle: c.falle === "aus" ? "aus" : "geschenk", quelle: c.quelle === "mix" || c.quelle === "eigen" ? c.quelle : "fest" };
  }
  /* Text oder Liste -> eigene Wörter ohne Doppelte */
  function ownPutzen(l) {
    var o = [], da = {};
    l.forEach(function (x) { var t = trim(x), n = norm(t); if (n && t.length <= LANG && !da["_" + n] && o.length < EIGENE) { da["_" + n] = 1; o.push(t); } });
    return o;
  }
  function ownLesen() { var o = lsJson("fu.own"); return o instanceof Array ? ownPutzen(o) : []; }
  function cfgJson(c) { return JSON.stringify({ hin: c.hin, rat: c.rat, falle: c.falle, quelle: c.quelle, own: c.quelle === "fest" ? [] : ownLesen() }); }
  function wortZahl(n) { return n + (n === 1 ? " eigenes Wort" : " eigene Wörter"); }
  function zeitText(s) { return s ? s / 60 + (s === 60 ? " Minute" : " Minuten") : "ohne Zeit"; }
  function zeitWahl(id, cur) { return '<select id="' + id + '">' + [60, 120, 180, 240, 300, 0].map(function (s) { return opt(s, cur, s ? zeitText(s) : "Ohne Zeit"); }).join("") + "</select>"; }
  function cfgHtml(c) {
    var n = ownLesen().length, h = '<div class="card"><div class="row nums"><label>Zeit für den Hinweis' + zeitWahl("cHin", c.hin) + "</label><label>Zeit zum Raten" + zeitWahl("cRat", c.rat) + "</label></div>" +
      '<label for="cFalle">Bei einem Kurzschluss</label><select id="cFalle">' + opt("geschenk", c.falle, "Das andere Team bekommt ein Wort geschenkt") + opt("aus", c.falle, "Das Team hat sofort verloren") + "</select>" +
      '<label for="cQuelle">Wörter</label><select id="cQuelle">' + opt("fest", c.quelle, "Mitgelieferte Wörter") + opt("mix", c.quelle, "Gemischt mit eigenen Wörtern") + opt("eigen", c.quelle, "Nur eigene Wörter") + "</select>";
    if (c.quelle !== "fest") {
      h += '<p style="margin:8px 0">' + (n ? wortZahl(n) + "." : "<b>Du hast noch keine eigenen Wörter.</b>") + (c.quelle === "mix" ? " Bis zu 8 davon kommen auf jedes Spielfeld." : n < FELDER ? " Du brauchst mindestens " + FELDER + "." : "") +
        '</p><button type="button" class="btn tonal" id="cEigen">Eigene Wörter bearbeiten</button>';
    }
    return h + "</div>";
  }
  /* save(neu) nach jeder Änderung; neu = es ändern sich andere Felder, also gleich neu zeichnen */
  function cfgBinden(c, save) {
    function merk(neu) { ls("fu.cfg", JSON.stringify(c)); save(neu); }
    $id("cHin").onchange = function () { c.hin = +this.value; merk(false); };
    $id("cRat").onchange = function () { c.rat = +this.value; merk(false); };
    $id("cFalle").onchange = function () { c.falle = this.value; merk(false); };
    $id("cQuelle").onchange = function () { c.quelle = this.value; merk(true); };
    on("cEigen", function () { eigene(function () { save(true); }); });
  }
  function cfgText(c) {
    return "<p><b>Hinweis: " + zeitText(c.hin) + "</b> · <b>Raten: " + zeitText(c.rat) + "</b></p><p>Kurzschluss: " + (c.falle === "aus" ? "sofort verloren" : "das andere Team bekommt ein Wort geschenkt") + "</p><p>" +
      (c.quelle === "eigen" ? "Nur eigene Wörter von " + esc(c.vonName) : c.quelle === "mix" ? "Gemischt mit eigenen Wörtern von " + esc(c.vonName) : "Mitgelieferte Wörter") + "</p>";
  }

  /* ---------- Eigene Wörter: Dialog über der Seite, damit das Abfragen nichts wegwischt. fertig() nach dem Schließen ---------- */
  function eigene(fertig) {
    var vorher = d.activeElement, b = d.createElement("div");
    b.className = "fu fu-back"; b.setAttribute("role", "dialog"); b.setAttribute("aria-modal", "true"); b.setAttribute("aria-label", "Eigene Wörter");
    b.innerHTML = '<div class="fu-dlg"><h2>Eigene Wörter</h2><p class="muted">Ein Wort je Zeile, höchstens ' + LANG + " Zeichen und " + EIGENE + ' Wörter. Sie bleiben in diesem Browser gespeichert. Mit einer Online-Runde gehen sie an den Server und verschwinden dort mit der Runde.</p>' +
      '<label for="eT">Wörter</label><textarea id="eT" rows="10" autocomplete="off" spellcheck="false"></textarea><p id="eN" class="muted" aria-live="polite"></p><p class="err" id="eErr"></p><button type="button" class="btn big" id="eZu">Fertig</button></div>';
    d.body.appendChild(b);
    var t = $id("eT");
    function teile() { return t.value.split(/[\n\r,;]+/).map(trim).filter(function (x) { return x; }); }
    function zaehl() { ls("fu.own", JSON.stringify(ownPutzen(teile()))); $id("eN").innerHTML = wortZahl(ownLesen().length); }
    function zu() {
      var lang = teile().filter(function (x) { return x.length > LANG; });
      if (lang.length) { $id("eErr").innerHTML = "Zu lang: " + esc(lang.slice(0, 3).join(", ")) + (lang.length > 3 ? " …" : ""); t.focus(); return; }
      zaehl(); d.removeEventListener("keydown", taste, false); d.body.removeChild(b); if (vorher && vorher.focus) { try { vorher.focus(); } catch (e) {} } fertig();
    }
    function taste(e) {
      if (e.keyCode === 27) { zu(); return; }
      if (e.keyCode === 9) { e.preventDefault(); (d.activeElement === t ? $id("eZu") : t).focus(); }   // Tab bleibt im Dialog
    }
    t.value = ownLesen().join("\n"); t.oninput = zaehl; zaehl();
    $id("eZu").onclick = zu;
    d.addEventListener("keydown", taste, false);
    t.focus();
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
    return '<div><div class="titel fu-t' + t + '">' + TEAM[t] + "</div>" + v.members.filter(function (m) { return m.t === t; }).map(function (m) {
      return '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + (m.host || blocked(m.pid) ? "<small>" + (m.host ? "Gastgeber" : "blockiert") + "</small>" : "") + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" + (m.pid === v.my ? "" : '<span class="kn">') +
        (v.host && m.pid !== v.my ? '<button type="button" class="btn text" data-zu="' + m.pid + '" data-t="' + (1 - t) + '" aria-label="' + esc(m.name) + " zu " + TEAM[1 - t] + '">' + (t ? "←" : "→") + '</button><button type="button" class="btn text" data-kick="' + m.pid + '" aria-label="' + esc(m.name) + ' entfernen">✕</button>' : "") + (m.pid === v.my ? "" : dots(m.pid, m.name) + "</span>") + "</div>";
    }).join("") + "</div>";
  }
  function drawLobby() {
    var c = v.cfg, n = v.members.length, je = [0, 0], mein = 0, fehlt, h, nc;
    v.members.forEach(function (m) { je[m.t]++; if (m.pid === v.my) { mein = m.t; } });
    fehlt = je[0] < 2 || je[1] < 2;
    h = '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + '</h3><p class="muted">Mitspieler öffnen Funkspruch, tippen auf „Beitreten“ und geben den Code ein. Oder sie scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="lQr"></span><button type="button" class="btn tonal" id="lCopy" style="margin-top:8px">Link kopieren</button></div>' +
      "<h3>Teams (" + n + (n === 1 ? " Person" : " Leute") + ')</h3><div class="fu-teams">' + teamHtml(0) + teamHtml(1) + '</div><div class="row"><button type="button" class="btn tonal" id="lWechsel">Zu ' + TEAM[1 - mein] + " wechseln</button>" +
      (v.host && n > 2 ? '<button type="button" class="btn tonal" id="lMisch">Teams auslosen</button>' : "") + "</div>" + (w.OFFEN ? w.OFFEN.schalter(v, v.host) : "") + "<h3>Einstellungen</h3>";
    if (v.host) {
      nc = { hin: c.hin, rat: c.rat, falle: c.falle, quelle: c.quelle };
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
    if (w.OFFEN) { w.OFFEN.bind(box, function (an) { send({ a: "offen", an: an }); }); }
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
      if (neu) { c.quelle = nc.quelle; c.hin = nc.hin; c.rat = nc.rat; c.falle = nc.falle; save(); neuZeichnen(drawLobby); } else { cfgTimer = setTimeout(save, 500); }
    });
    on("lStart", function () { save(function () { send({ a: "start" }); }); });   // vorher noch einmal sichern: gilt auch für Wörter, die es nur in diesem Browser gibt
  }

  /* ---------- Spiel, mit eigenem Gerät und auf einem Gerät ----------
     Feste Bereiche, jeder wird nur neu geschrieben, wenn er sich ändert (setz). */
  function draw(hoch) {
    if (!$id("gStand")) {
      box.innerHTML = '<div id="gStand"></div><div id="gFunk"></div><div id="gMeld" aria-live="polite"></div><div id="gFeld"></div><div id="gKnopf"></div><div id="gListe"></div><div id="gUnten"></div>'; box.onclick = klick;
    }
    setz("gStand", standHtml()); setz("gFunk", funkHtml()); setz("gMeld", meldHtml()); setz("gFeld", feldHtml()); setz("gKnopf", knopfHtml()); setz("gListe", logHtml() + leuteHtml());
    setz("gUnten", v.status !== "running" ? "" : lokal ? '<button type="button" class="btn text" data-los="ende">Spiel abbrechen</button>' :
      '<button type="button" class="btn text" data-los="leave">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" data-los="ende">Spiel für alle beenden</button>' : ""));
    planKnopf();
    if (hoch) { w.scrollTo(0, 0); }
  }
  function woerter(n) { return n + (n === 1 ? " Wort" : " Wörter"); }
  function standHtml() {
    return '<div class="fu-stand">' + [0, 1].map(function (t) {
      return '<div class="fu-t' + t + (v.status === "running" ? (t === v.t ? " an" : "") : v.sieger === t || v.sieger == null ? " an" : "") + '"><span>' + zeichen(t) + " " + esc(tname(t)) + "</span><b>" + (v.noch[t] ? "noch " + v.noch[t] : "fertig") + "</b></div>";
    }).join("") + "</div>";
  }
  /* Zeichen je Art, damit es nicht nur auf die Farbe ankommt */
  function zeichen(a) {
    return '<svg class="z" viewBox="0 0 12 12" aria-hidden="true" focusable="false">' + ['<circle cx="6" cy="6" r="4.500"/>', '<path d="M6 1l5.500 10H.5z"/>', '<path d="M1.500 5h9v2h-9z"/>', '<path d="M7.500 0L2 7h3.200L4 12l6-7.200H6.600z"/>'][a] + "</svg>";
  }
  function funker(t) { return lokal ? "" : esc(v.p[v.fu[t]].name); }
  /* Anzeige wie an einem Funkgerät: oben klein, wer dran ist, darunter groß der Hinweis */
  function funkHtml() {
    var t = esc(tname(v.t)), klein, gross, sub = "", ich = v.rolle === "funkt";
    if (v.status === "done") { klein = v.grund ? esc(v.grund) : v.letzt && v.letzt.art === "falle" && v.cfg.falle === "aus" ? "Kurzschluss bei „" + esc(v.f[v.letzt.f].w) + "“" : "Alle Wörter gefunden"; gross = v.sieger == null ? "Das Spiel ist vorbei" : esc(tname(v.sieger)) + " gewinnt!"; }
    else if (v.phase === "hinweis") {
      klein = t + " ist dran";
      gross = lokal ? "Hinweis geben" : ich ? "Du funkst!" : funker(v.t) + " funkt …";
      sub = lokal ? "Der Funker nimmt das Gerät." : ich ? "Welches Wort passt zu mehreren von euren?" : v.rolle === "raet" ? "Gleich ratet ihr." : "";
    } else {
      klein = (lokal ? t : funker(v.t) + " funkt an " + t); gross = "<span>" + esc(v.hin.w) + "</span> <em>" + v.hin.n + "</em>";
      sub = "Noch " + v.frei + (v.frei === 1 ? " Versuch" : " Versuche") + (v.rolle === "raet" && v.brauch > 1 ? ", aufgedeckt wird bei " + v.brauch + " Stimmen" : "");
    }
    return '<div class="fu-funk"><div class="t"><small>' + klein + "</small><b" + (v.phase === "raten" && v.hin.w.length > 12 ? ' class="lang"' : "") + ">" + gross + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</div>" + (v.status === "running" && v.left != null ? '<div class="zeit" id="gZeit"></div>' : "") + '<i class="skala"></i></div>';
  }
  /* Was ist zuletzt passiert? Während des Einspruchs die Frage dazu */
  function meldHtml() {
    var l = v.letzt, t, g, f, h;
    if (v.ein) {
      h = "<b>Einspruch" + (lokal ? "" : " von " + esc(v.p[v.ein.i].name)) + "</b><br>War „" + esc(v.hin.w) + " " + v.hin.n + "“ ein erlaubter Hinweis? ";
      return '<div class="fu-frage">' + h + (v.host ? '<div class="fu-knopf"><button type="button" class="btn tonal" data-urteil="0">Erlaubt, weiter</button><button type="button" class="btn" data-urteil="1">Nicht erlaubt</button></div>' : esc(v.hostName) + " entscheidet.") + "</div>";
    }
    if (!l || v.status === "done") { return ""; }
    t = esc(tname(l.t)); g = esc(tname(1 - l.t)); f = l.f == null ? "" : "„" + esc(v.f[l.f].w) + "“";
    h = { richtig: f + " war richtig!" + (l.voll ? " Alle Versuche sind verbraucht." : ""), neutral: f + " gehört niemandem. Der Zug ist vorbei.", gegner: f + " gehört " + g + ". Der Zug ist vorbei.",
      falle: "Kurzschluss bei " + f + "!" + (l.x == null ? "" : " " + g + " bekommt „" + esc(v.f[l.x].w) + "“ geschenkt."), zeit: "Die Zeit von " + t + " ist um.", fertig: t + " hat den Zug beendet.", einspruch: "Der Hinweis von " + t + " war nicht erlaubt. Der Zug ist vorbei." }[l.art];
    return '<div class="fu-meld m-' + l.art + '">' + h + "</div>";
  }
  function feldHtml() {
    var kann = v.phase === "raten" && !v.ein && (v.rolle === "raet" || lokal);
    return '<div class="fu-feld' + (v.plan || halt ? " plan" : "") + '">' + v.f.map(function (f, k) {
      var a = f.a != null ? f.a : halt ? Lokal.art(k) : null, wer = [], mein = false, c = "fu-f", neu = frisch && v.letzt && (v.letzt.f === k || v.letzt.x === k), sagt = f.w, i;
      for (i = 0; i < v.tipp.length; i++) { if (v.tipp[i][1] === k) { wer.push(v.p[v.tipp[i][0]].name); if (v.tipp[i][0] === v.i) { mein = true; } } }
      c += (f.auf ? " auf a" + a : a != null ? " p" + a : "") + (wahl === k || mein ? " wahl" : "") + (neu ? " neu" : "") + (f.w.length > 11 ? " l3" : f.w.length > 8 ? " l2" : "");
      if (a != null) { sagt += ", " + ART[a] + (f.auf ? ", aufgedeckt" : ""); }
      if (wer.length) { sagt += ", vorgeschlagen von " + wer.join(", "); }
      i = "<span>" + esc(f.w) + "</span>" + (a != null ? zeichen(a) : "") + (wer.length ? "<small>" + esc(wer.join(", ")) + "</small>" : "");
      return kann && !f.auf ? '<div><button type="button" class="' + c + '" id="f' + k + '" data-f="' + k + '" aria-pressed="' + (wahl === k || mein) + '" aria-label="' + esc(sagt) + '">' + i + "</button></div>" :
        '<div><div class="' + c + '" role="img" aria-label="' + esc(sagt) + '">' + i + "</div></div>";
    }).join("") + "</div>";
  }
  function funkForm() {
    var h = "", i;
    for (i = 1; i <= v.noch[v.t]; i++) { h += opt(i, 0, i); }
    return '<div class="fu-form"><label class="wort" for="fW">Ein Wort<input type="text" id="fW" maxlength="30" autocomplete="off" autocapitalize="words" spellcheck="false"></label><label for="fN">Für<select id="fN" aria-label="Für wie viele Wörter">' + h + '</select></label><button type="button" class="btn" id="fGo" data-funk="1">Funken</button></div><p class="err" id="fErr"></p>';
  }
  function knopfHtml() {
    var h = "", n = 0, mein = false, i;
    if (v.status === "done") {
      return (v.host ? '<button type="button" class="btn big" data-los="again">Noch ein Spiel</button>' : '<p class="muted" style="text-align:center">' + esc(v.hostName) + " kann ein neues Spiel starten.</p>") +
        '<button type="button" class="btn tonal big" data-los="home">' + (lokal ? "Einstellungen" : "Runde verlassen") + "</button>";
    }
    if (v.ein) { return ""; }
    if (v.phase === "hinweis") {
      if (lokal) { h = '<button type="button" class="btn tonal big" id="gPlan">Plan zeigen (gedrückt halten)</button>'; }
      if (lokal || v.rolle === "funkt") { h += funkForm(); }
      return h + (!lokal && v.host && v.p.filter(function (p) { return p.t === v.t && !p.weg && !p.plan; }).length > 1 ? '<button type="button" class="btn text" data-tu="anderer">Jemand anderes soll funken</button>' : "");
    }
    if (v.rolle === "raet" || lokal) {
      for (i = 0; i < v.tipp.length; i++) { if (v.tipp[i][1] === -1) { n++; if (v.tipp[i][0] === v.i) { mein = true; } } }
      return '<div class="fu-knopf"><button type="button" class="btn tonal" id="gFertig" data-tipp="-1" aria-pressed="' + mein + '">' + (mein ? "✓ " : "") + "Zug beenden" + (n ? "<small>" + n + " von " + v.brauch + " Stimmen</small>" : "") + "</button>" +
        (lokal || v.brauch < 2 ? '<button type="button" class="btn ja" id="gAuf"' + (wahl < 0 ? " disabled" : "") + ' data-tipp="wahl">' + (wahl < 0 ? "Wort antippen" : "„" + esc(v.f[wahl].w) + "“ aufdecken") + "</button>" : "") + "</div>";
    }
    return v.darfEin ? '<button type="button" class="btn text" data-tu="einspruch">Einspruch gegen den Hinweis</button>' : "";
  }
  function logHtml() {
    if (!v.log.length) { return ""; }
    return "<h3>Funkprotokoll</h3>" + v.log.slice().reverse().map(function (l) {
      return '<div class="fu-log"><span class="wer fu-t' + l.t + '">' + zeichen(l.t) + "</span><b>" + esc(l.w) + " " + l.n + "</b> " + l.k.map(function (k) { return '<span class="tg">' + zeichen(v.f[k].a) + esc(v.f[k].w) + "</span>"; }).join(" ") + (l.x == null ? "" : ' <span class="tg">geschenkt: ' + zeichen(v.f[l.x].a) + esc(v.f[l.x].w) + "</span>") + "</div>";
    }).join("");
  }
  function leuteHtml() {
    if (lokal) { return ""; }
    return '<h3>Teams</h3><div class="fu-teams">' + [0, 1].map(function (t) {
      return "<div>" + v.p.map(function (p, i) { return { p: p, i: i }; }).filter(function (x) { return x.p.t === t; }).map(function (x) {
        var p = x.p, s = v.fu[t] === x.i ? "Funker" : p.weg ? "gegangen" : p.plan ? "kennt den Plan" : "";
        return '<div class="pl"><span class="dot ' + (p.on ? "on" : "off") + '"></span><span class="nm">' + esc(p.name) + (s ? "<small>" + s + "</small>" : "") + "</span>" + dots(p.pid, p.name) + "</div>";
      }).join("") + "</div>";
    }).join("") + "</div>";
  }
  function funken() {
    var e = $id("fW"), x = trim(e.value), f = $id("fErr"), no = v.no;
    if (!x) { f.innerHTML = "Das Wort fehlt."; e.focus(); return; }
    f.innerHTML = "";
    send({ a: "hinweis", no: no, w: x, n: $id("fN").value }, function (m) { if (m && (f = $id("fErr"))) { f.innerHTML = esc(m); } }, true);
  }
  function klick(e) {
    var t = mitAttr(e, "data-bl", box), a;
    if (t) { blToggle(t.getAttribute("data-bl")); return; }
    if ((t = mitAttr(e, "data-f", box))) {
      a = +t.getAttribute("data-f");
      if (!lokal && v.brauch > 1) { tu("tipp", { f: a }); return; }
      wahl = wahl === a ? -1 : a; frisch = false;                // allein oder auf einem Gerät: erst auswählen, dann aufdecken
      neuZeichnen(function () { draw(false); }); return;
    }
    if ((t = mitAttr(e, "data-tipp", box))) {
      a = t.getAttribute("data-tipp");
      if (a !== "wahl") { tu("tipp", { f: -1 }); } else if (wahl >= 0) { a = wahl; wahl = -1; tu("tipp", { f: a }); }
      return;
    }
    if (mitAttr(e, "data-funk", box)) { funken(); return; }
    if ((t = mitAttr(e, "data-urteil", box))) { tu("urteil", { r: t.getAttribute("data-urteil") }); return; }
    if ((t = mitAttr(e, "data-tu", box))) { tu(t.getAttribute("data-tu")); return; }
    if ((t = mitAttr(e, "data-los", box))) {
      a = t.getAttribute("data-los");
      if (a === "again") { send({ a: "again" }); }
      else if (a === "home") { if (lokal) { send({ a: "setup" }); } else { leave(); } }
      else if (a === "leave" && w.confirm("Runde verlassen? Du kannst dann nicht mehr zurück.")) { leave(); }
      else if (a === "ende" && w.confirm(lokal ? "Spiel abbrechen?" : "Spiel für alle beenden?")) { send({ a: lokal ? "setup" : "ende" }); }
    }
  }
  box.addEventListener("keydown", function (e) { if (e.keyCode === 13 && e.target.id === "fW") { e.preventDefault(); funken(); } }, false);
  /* Ein Gerät: Der Plan ist nur zu sehen, solange der Knopf gedrückt ist */
  function plan(an) { if (halt === an || (an && (!lokal || !v || v.phase !== "hinweis"))) { return; } halt = an; frisch = false; if (v && v.f) { setz("gFeld", feldHtml()); } }
  function planKnopf() {
    var b = $id("gPlan");
    if (!b || b._da) { return; }
    b._da = true;
    function auf(e) { if (e.type !== "keydown" || e.keyCode === 32 || e.keyCode === 13) { if (e.type !== "touchstart" || e.cancelable) { e.preventDefault(); } plan(true); } }
    (w.PointerEvent ? ["pointerdown", "keydown"] : ["touchstart", "mousedown", "keydown"]).forEach(function (n) { b.addEventListener(n, auf, false); });
    b.oncontextmenu = function () { return false; };
    b.addEventListener("blur", function () { plan(false); }, false);
  }
  (w.PointerEvent ? ["pointerup", "pointercancel", "keyup"] : ["touchend", "touchcancel", "mouseup", "keyup"]).forEach(function (n) { d.addEventListener(n, function () { plan(false); }, false); });
  w.addEventListener("blur", function () { plan(false); }, false);

  /* ---------- Ein Gerät zum Herumreichen, ohne Server ----------
     Regeln wie in funkspruch.php. S liegt in „fu.local“: names, weg (gespielte Wörter) und das laufende Spiel. Nach dem Neuladen läuft die Uhr weiter. */
  var Lokal = (function () {
    var S = null, ver = 0;
    function save() { ls("fu.local", JSON.stringify(S)); }
    function name(t) { return (S && S.names[t]) || TEAM[t]; }
    function noch(t) { return S.f.filter(function (f) { return f.a === t && !f.auf; }).length; }
    function sicht() {
      return { ver: ++ver, status: S.phase === "ende" ? "done" : "running", phase: S.phase, no: S.no, host: true, rolle: "geraet", plan: S.phase === "ende", t: S.t, n: S.n, fu: [], p: [], blk: null, cfg: S.c, hin: S.hin, frei: S.frei, brauch: 1,
        noch: [noch(0), noch(1)], letzt: S.letzt, log: S.log, sieger: S.sieger, grund: "", tipp: [], ein: null, darfEin: false, left: S.phase !== "ende" && S.until ? Math.max(0, (S.until - new Date()) / 1000) : null,
        f: S.f.map(function (f) { return { w: f.w, a: f.auf || S.phase === "ende" ? f.a : null, auf: f.auf }; }) };
    }
    function zeig() { save(); update(sicht()); }
    function phase(p, secs) { S.phase = p; S.no++; S.until = secs ? +new Date() + secs * 1000 : 0; }
    function mischen(a) { var i, j, x; a = a.slice(); for (i = a.length - 1; i > 0; i--) { j = rnd(i + 1); x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
    function ziehen() {
      var c = S.c, own = ownLesen(), o = [], da = {};
      function zieh(alle, n) {
        for (var r = 0; r < 2 && n > 0; r++) {
          mischen(alle).forEach(function (x) { var k = norm(x); if (n < 1 || da["_" + k] || S.weg.indexOf(k) >= 0) { return; } o.push(x); da["_" + k] = 1; n--; });
          if (n > 0) { alle.forEach(function (x) { var i = S.weg.indexOf(norm(x)); if (i >= 0) { S.weg.splice(i, 1); } }); }   // alle gespielt: von vorn
        }
      }
      if (c.quelle === "eigen") { zieh(own, FELDER); } else { if (c.quelle === "mix") { zieh(own, Math.min(8, own.length)); } zieh(WOERTER, FELDER - o.length); }
      o.forEach(function (x) { if (S.weg.indexOf(norm(x)) < 0) { S.weg.push(norm(x)); } });
      return mischen(o);
    }
    function start() {
      var c = cfgLesen(), art = [], n = [8, 7, 7, 2], i;
      if (c.quelle === "eigen" && ownLesen().length < FELDER) { err("Für „Nur eigene Wörter“ brauchst du mindestens " + FELDER + "."); return; }
      S.c = c; S.no = S.no || 0; S.t = S.erst == null ? rnd(2) : 1 - S.erst; S.erst = S.t; S.n = 0; S.hin = null; S.frei = 0; S.log = []; S.letzt = null; S.sieger = null;
      [S.t, 1 - S.t, 2, 3].forEach(function (a, k) { for (i = 0; i < n[k]; i++) { art.push(a); } });
      art = mischen(art);
      S.f = ziehen().map(function (x, k) { return { w: x, a: art[k], auf: false }; });
      phase("hinweis", c.hin); zeig();
    }
    function pruef(x, n) {
      var k = norm(x), i, f;
      function am(a, b) { return b.length > 3 && (a.indexOf(b) === 0 || (a.length >= b.length && a.lastIndexOf(b) === a.length - b.length)); }
      if (!k || /\s/.test(x)) { return "Der Hinweis muss genau ein Wort sein."; }
      if (!(n >= 1 && n <= noch(S.t))) { return "Diese Zahl geht nicht."; }
      for (i = 0; i < S.f.length; i++) { f = norm(S.f[i].w); if (!S.f[i].auf && (f === k || am(k, f) || am(f, k))) { return "„" + S.f[i].w + "“ liegt auf dem Spielfeld."; } }
      return "";
    }
    function letzt(art, f, x) { S.letzt = { nr: (S.letzt ? S.letzt.nr : 0) + 1, art: art, t: S.t, f: f, x: x }; }
    function weiter() { S.t = 1 - S.t; S.n++; S.hin = null; S.frei = 0; phase("hinweis", S.c.hin); }
    function ende(t) { S.sieger = t; phase("ende"); }
    function auf(k) {
      var f = S.f[k], t = S.t, l = S.log[S.log.length - 1], x = null, r;
      f.auf = true; l.k.push(k);
      if (f.a === 3) {
        if (S.c.falle === "aus") { letzt("falle", k); ende(1 - t); return; }
        r = S.f.map(function (y, i) { return i; }).filter(function (i) { return S.f[i].a === 1 - t && !S.f[i].auf; });
        x = r[rnd(r.length)]; S.f[x].auf = true; l.x = x;
      }
      letzt(f.a === 3 ? "falle" : f.a === t ? "richtig" : f.a === 2 ? "neutral" : "gegner", k, x);
      if (!noch(t)) { ende(t); } else if (!noch(1 - t)) { ende(1 - t); } else if (f.a !== t) { weiter(); } else if (--S.frei < 1) { S.letzt.voll = true; weiter(); }
    }
    function tuWas(p, cb) {
      var a = p.a, x;
      if (a === "again") { start(); return; }
      if (a === "setup") { S.phase = "setup"; save(); setup(); return; }
      if (p.no !== S.no) { return; }
      if (a === "hinweis" && S.phase === "hinweis") {
        x = pruef(p.w, +p.n);
        if (x) { cb(x); return; }
        S.hin = { w: p.w, n: +p.n }; S.frei = +p.n + 1; S.letzt = null; S.log.push({ t: S.t, w: p.w, n: +p.n, k: [], x: null }); phase("raten", S.c.rat);
      } else if (a === "tipp" && S.phase === "raten") {
        if (p.f === -1) { letzt("fertig"); weiter(); } else if (S.f[p.f] && !S.f[p.f].auf) { auf(p.f); }
      }
      zeig();
    }
    function um() { if (S.until && S.phase !== "ende" && new Date() >= S.until) { letzt("zeit"); weiter(); zeig(); } }
    function setup() {
      var c = cfgLesen();
      v = null; halt = false; wach(false); box.onclick = null;
      box.innerHTML = '<h2>Auf einem Gerät</h2><p class="muted">Bildet zwei Teams mit je einem Funker und reicht das Gerät herum. Den Plan sieht nur, wer den Knopf „Plan zeigen“ gedrückt hält. Geht auch ohne Internet.</p><div class="row nums"><label>Team 1<input type="text" id="sN0" maxlength="15" autocomplete="off" value="' + esc(name(0)) + '"></label><label>Team 2<input type="text" id="sN1" maxlength="15" autocomplete="off" value="' + esc(name(1)) + '"></label></div>' +
        "<h3>Einstellungen</h3>" + cfgHtml(c) + '<p class="err" id="err"></p><button type="button" class="btn big" id="sStart">Spiel starten</button><button type="button" class="btn text" id="sBack">Zurück</button>';
      [0, 1].forEach(function (t) { var e = $id("sN" + t); e.onchange = function () { S.names[t] = trim(e.value); e.value = name(t); save(); }; });
      cfgBinden(c, function (neu) { if (neu) { neuZeichnen(setup); } });
      on("sStart", start); on("sBack", function () { home(); });
    }
    function auf1() {
      stop(); code = key = ""; ls("fu.game", null); lokal = true; v = null; sig = "";
      S = lsJson("fu.local");
      if (!S || !(S.names instanceof Array) || !(S.weg instanceof Array)) { S = { names: ["", ""], weg: [], phase: "setup" }; }
      if (!S.c || !S.f || S.phase === "setup" || S.phase === "ende") { setup(); return; }
      if (S.until && new Date() >= S.until) { letzt("zeit"); weiter(); }
      zeig();
    }
    return { auf: auf1, tu: tuWas, um: um, name: name, art: function (k) { return S.f[k].a; }, st: function () { return S; } };
  })();

  /* ---------- Los ---------- */
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), alt = ls("fu.game");
    function normal(msg) {
      if (!alt) { home(msg); return; }
      box.innerHTML = '<p class="muted">Verbinde …</p>';
      post(API, tok({ a: "enter", code: alt }), function (e, r) { if (e) { home(e); return; } enter(r); });
    }
    if (!server) { home(); return; }
    if (m) {
      if (w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
      home(); if (alt === m[1].toUpperCase()) { joinGo(alt, false); } else { join(m[1]); } return;
    }
    if (!w.OFFEN || !w.OFFEN.start("funkspruch", offenJoin, normal)) { normal(); }
  })();
  if (typeof onLeave === "function") { onLeave(stop); }
  d.addEventListener("visibilitychange", function () { if (d.hidden) { plan(false); } else { if (code) { poll(); } if (will) { wach(true); } } });
  w.__fu = { view: function () { return v; }, lokal: function () { return Lokal.st(); }, um: function (ms) { Lokal.st().until = endAt = +new Date() + ms; } };
})(window, document);
