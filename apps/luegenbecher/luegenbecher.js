/* edding – Lügenbecher. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/luegenbecher/luegenbecher.js). Braucht design.js, common.js ($), blockieren.js, offen.js, wuerfelspiel.js, bilder.js und regeln.js.

   Zwei Spielarten mit derselben Anzeige:
     online – 2 bis 8 Leute, jeder am eigenen Gerät, dazu Bots (Server /api/luegenbecher.php)
     allein – gegen 1 bis 7 Bots, ohne Server (regeln.js); ansicht() baut dieselbe Ansicht, die sonst der Server schickt
   Gewürfelt wird zu Beginn jeder Runde für alle auf einmal; der eigene Wurf bleibt auf dem Gerät verdeckt, bis man tippt oder schüttelt (wurf = Runde, die man gesehen hat).
   Die Verbindung, die Lobby und der Chat sind aufgebaut wie in apps/maumau/maumau.js. */
(function (w, d) {
  "use strict";
  var API = "/api/luegenbecher.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", M = w.LUE, B = w.BILD;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code; } };
  var box = $("#lue"), v = null, code = "", key = "", timer = 0, busy = false, wart = false, sig = "", cfgTimer = 0, endAt = 0, piep = 99;
  var letztEv = 0, log = [], wurf = 0, rollt = 0, wn = 0, wz = 0, S = null, botUhr = 0, verlassen = "", titel = d.title;
  /* gleiche Vorgaben wie LUE_CFG auf dem Server */
  var CFG = { wuerfel: 0, secs: 30, voll: 0, stark: "normal", joker: true, genau: false, abstand: false };
  var REGELN = [
    ["joker", "Einsen sind Joker: Sie zählen bei jeder Zahl mit und werden selbst nicht angesagt"],
    ["genau", "„Genau!“: Stimmt die Ansage exakt, bekommst du einen Würfel zurück, sonst verlierst du einen"],
    ["abstand", "Verlust nach Abstand: 3 daneben kostet 3 Würfel"]
  ];
  var EINS = ["", "eine Eins", "eine Zwei", "eine Drei", "eine Vier", "eine Fünf", "eine Sechs"], VIELE = ["", "Einsen", "Zweien", "Dreien", "Vieren", "Fünfen", "Sechsen"];
  var BAND = ["#e0a526", "#3f8fd2", "#4caf6d", "#d9534f", "#a56cc1", "#2fb5b0", "#e07b39", "#c9c3b8"];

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
  function setHtml(e, h) { if (e && e._h !== h) { e._h = h; e.innerHTML = h; } }
  function ton(n, o) { if (w.SND) { w.SND.play(n, o); } }
  function vib(p) { if (w.navigator.vibrate) { try { w.navigator.vibrate(p); } catch (e) {} } }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }
  function opt(val, cur, text) { return '<option value="' + val + '"' + (String(val) === String(cur) ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function was(n, z) { return n === 1 ? EINS[z] : n + " " + VIELE[z]; }              // „5 Vieren“
  function stueck(n) { return n === 1 ? "einen Würfel" : n + " Würfel"; }
  function wf(n, extra) { return '<span class="wf' + (extra || "") + '">' + B.wuerfel(n, v ? v.cfg.joker : true) + "</span>"; }
  function kopie(x) { return JSON.parse(JSON.stringify(x)); }
  function vorgabe() {
    var c = kopie(CFG), a = lsJson("lue.cfg"), k;
    for (k in c) { if (c.hasOwnProperty(k) && a && typeof a[k] === typeof c[k]) { c[k] = a[k]; } }
    return c;
  }

  function colors(c) {
    return ".lue .pl{background:" + c.sf2 + "}.lue-tg{background:" + c.acs + "}.lue .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.lue .dot.off{background:" + c.mu + "}" +
      ".lue .phase{background:" + c.acs + "}.lue .err{color:" + c.err + "}.lue .code{color:" + c.link + "}.lue .ch-n{background:" + c.ac + ";color:" + c.onac + "}" +
      ".lue input[type=text],.lue select{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
  }
  if (w.UI && w.UI.css) { w.UI.css(colors); }
  box.className = (box.className ? box.className + " " : "") + "lue";

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); alleinAus(); frageZu(); code = key = ""; v = null; schuettelt(false); ls("lue.game", null); box.onclick = null; d.title = titel;
    var alt = lsJson("lue.solo"), h = '<div class="szene" aria-hidden="true"><span class="bc">' + B.becher(BAND[0]) + "</span>" + wf(1) + wf(4) + wf(4) + wf(6) + "</div>";
    h += '<h2 style="margin-top:0">Lügenbecher</h2><p class="muted">Alle würfeln verdeckt. Sag an, was unter allen Bechern zusammen liegt, oder zweifle die Ansage an. Wer als Letzter noch Würfel hat, gewinnt.</p>';
    if (server) {
      h += '<button type="button" class="btn big" id="iNew">Online-Runde erstellen</button>' + (verlassen ? '<button type="button" class="btn tonal big" id="iAlt">Zurück in die Runde ' + esc(verlassen) + "</button>" : "") +
        '<div class="row"><input type="text" class="grow" id="iCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="iJoin">Beitreten</button></div><div id="iOffen"></div>';
    }
    h += '<button type="button" class="btn ' + (server ? "tonal " : "") + 'big" id="iSolo">Allein gegen Bots' + (alt && alt.s ? " weiterspielen" : "") + "</button>";
    if (!server) { h += '<p class="muted">Mit mehreren Leuten geht es nur auf dem edding-Server (edding.sytes.net).</p>'; }
    h += '<p class="err" id="iErr">' + esc(msg || "") + '</p><div class="card help"><h3 style="margin-top:0">So geht es</h3><ul>' +
      "<li>Du siehst nur deine eigenen Würfel.</li><li>Reihum sagt jeder an, wie viele Würfel einer Zahl unter allen Bechern liegen, zum Beispiel „5 Vieren“. Einsen sind Joker und zählen immer mit.</li>" +
      "<li>Der Nächste sagt höher an: mehr Würfel mit beliebiger Zahl, oder gleich viele mit höherer Zahl.</li><li>Oder er zweifelt an. Dann gehen alle Becher hoch: Liegen genug da, verliert der Zweifler einen Würfel, sonst der Ansager.</li></ul>" +
      '<p style="margin:0">Jeder beginnt mit 5 Würfeln, ab 6 Leuten mit 3. Das und die Zusatzregeln kannst du einstellen.</p></div>';
    box.innerHTML = h;
    on("#iNew", function () { needName(function () { post(API, tok({ a: "create", cfg: JSON.stringify(vorgabe()) }), function (e, r) { if (e) { home(e); return; } enter(r); }); }); });
    on("#iAlt", function () { join(verlassen); });
    on("#iJoin", function () { join(q("#iCode").value); });
    enterKey("#iCode", function () { join(q("#iCode").value); });
    if (w.OFFEN) { w.OFFEN.liste(q("#iOffen"), "luegenbecher", offenJoin); }
    on("#iSolo", allein);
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
      if (e) { if (verlassen === c && status) { verlassen = ""; } home(e); return; }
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
  function dots(pid, name) { return w.BL && !S && v.blk && pid > 0 && pid !== v.my ? w.BL.btn("data-bl", pid + "|" + name, name) : ""; }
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
    alleinAus(); code = r.code; key = r.key; ls("lue.game", code); v = null; verlassen = ""; neuAnfang(); chatNeu();
    box.innerHTML = '<p class="muted">Verbinde …</p>'; poll();
  }
  function neuAnfang() { sig = ""; letztEv = 0; log = []; wurf = rollt = wn = wz = 0; wart = false; }
  function leave(merken) { var c = code; post(API, { a: "leave", code: code, key: key }, function () { verlassen = merken ? c : ""; home(); }); }
  function stop() { clearTimeout(timer); timer = 0; }
  function paket(p) { p.code = code; p.key = key; p.c = ch.id; p.e = letztEv; p.chaton = chatOn() ? 1 : 0; return p; }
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
      timer = setTimeout(poll, d.hidden ? 4000 : 1000);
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
  /* Neue Ansicht vom Server oder aus dem Spiel gegen Bots */
  function update(r) {
    if (v && r.ver < v.ver) { return; }                       // ältere Antwort, die später kam
    var vor = v, s, neu, evs;
    if (r.status === "lobby") {
      if (vor && vor.status !== "lobby") { neuAnfang(); chatNeu(); }
      v = r; fragen(r); d.title = titel; schuettelt(false);
      s = "l|" + r.ver + "|" + r.blk + "|" + r.members.map(function (p) { return p.on ? 1 : 0; }).join("");
      if (s === sig) { return; }
      if (vor && vor.status === "lobby" && typing()) { return; }
      sig = s; draw(); return;
    }
    neu = !vor || vor.status === "lobby";
    if (neu) { neuAnfang(); if (r.ev.length > 3) { r.ev = r.ev.slice(-3); } }   // nach dem Neuladen nicht alles noch einmal vorspielen
    evs = r.ev.filter(function (x) { return x.id > letztEv; });
    letztEv = Math.max(letztEv, r.evn);
    chatTake(r);
    v = r; fragen(r);
    endAt = r.left == null ? 0 : +new Date() + r.left * 1000;
    if (neu || vor.akt !== r.akt || vor.no !== r.no) { piep = 99; wn = wz = 0; }
    if (neu && (r.ansage || r.auf)) { wurf = r.r; }                                // mitten in der Runde neu geladen: der Wurf ist schon bekannt
    evs.forEach(function (x) { var t = evText(x); if (x.t === "wurf") { log = []; } if (t) { log.push(t); } });
    log = log.slice(-3);
    s = [r.status, r.ver, r.no, r.akt, r.evn, String(r.blk), r.p.map(function (p) { return p.on ? 1 : 0; }).join("")].join("|");
    if (s !== sig) {
      sig = s;
      draw();
      toene(evs, vor, neu);
    }
    chatDraw(); uhr();
  }
  /* In der Lobby nichts neu zeichnen, während man in den Einstellungen tippt */
  function typing() { var a = d.activeElement; return a && box.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }

  /* ---------- Was ist passiert? ---------- */
  function evText(x) {
    var ich = x.i === v.i, n = x.i >= 0 && v.p[x.i] ? esc(v.p[x.i].name) : "";
    switch (x.t) {
      case "wurf": return "Runde " + v.r + ": " + (ich ? "Du beginnst" : n + " beginnt") + ".";
      case "sag": return (ich ? "Du sagst " : n + " sagt ") + was(x.n, x.z) + " an.";
      case "zweifel": return ich ? "Du zweifelst an." : n + " zweifelt an.";
      case "genau": return (ich ? "Du" : n) + ": „Genau!“";
      case "raus": return ich ? "Du bist raus." : n + " ist raus.";
      case "zeit": return ich ? "Deine Zeit ist um, der Zug wurde für dich gemacht." : "Die Zeit von " + n + " ist um.";
      case "geht": return n + " ist weg, ein Bot übernimmt.";
      case "kommt": return ich ? "Du bist wieder da." : n + " ist wieder da.";
    }
    return "";
  }
  function toene(evs, vor, neu) {
    var a = v.auf, frisch = false;
    evs.forEach(function (x) {
      if (x.t === "sag" && !neu) { ton(x.i === v.i ? "zug" : "stein"); }
      if (x.t === "zweifel" || x.t === "genau") { frisch = true; }
    });
    if (frisch && a && !neu) {
      ton("wuerfel", { n: 2 });
      if (v.phase !== "ende") { ton(a.opfer === v.i ? "wand" : a.plus && a.i === v.i ? "bonus" : "punkt", { delay: 0.7 }); }
      if (a.opfer === v.i) { vib([80, 60, 80]); }
    }
    if (v.phase === "ende" && !v.grund && (!vor || vor.phase !== "ende") && !neu && w.SND) { w.SND.end(v.p[v.i] ? v.p[v.i].platz === 1 : null); }
    if (amZug() && (neu || !vor || vor.dran !== v.i || vor.phase !== "spiel")) { ton("dran", { delay: 0.2 }); vib(50); }
    d.title = amZug() && !S ? "● Du bist dran" : titel;
  }
  function amZug() { return !!(v && v.phase === "spiel" && v.dran === v.i); }

  /* ---------- Würfeln: tippen oder schütteln. Der Wurf steht schon fest, hier geht nur der eigene Becher auf ---------- */
  var ruhig = !!(w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches), schuettelDa = false;
  function kannWuerfeln() { return !!(v && v.phase === "spiel" && v.status !== "lobby" && v.w.length && wurf !== v.r && !rollt); }
  function wuerfeln() {
    var my = v.r;
    if (!kannWuerfeln()) { return; }
    ton("wuerfel", { n: Math.min(4, v.w.length) }); vib([30, 40, 30, 40, 30]);
    rollt = 1; ich();
    setTimeout(function () { rollt = 0; if (v && v.r === my && v.status !== "lobby") { wurf = my; if (v.phase === "spiel") { draw(); uhr(); } } }, ruhig ? 50 : 700);
  }
  function schuettelt(an) {
    var e = d.getElementById("lueS");
    if (!e) { return; }
    if (an && !schuettelDa && w.WS) { schuettelDa = true; w.WS.shake({ can: kannWuerfeln, roll: wuerfeln, after: [e.firstChild] }); }
    e.style.display = an ? "" : "none";
  }

  /* ---------- Uhr auf dem Gerät: läuft zwischen den Abfragen weiter ---------- */
  function uhr() {
    var t = q("#iLeft"), s = Math.max(0, Math.ceil((endAt - new Date()) / 1000)), eng;
    if (!v || !endAt || !t) { return; }
    eng = amZug() && s <= 5;
    setHtml(t, " · " + s);
    if (t.parentNode.className.indexOf("dran") >= 0) { t.parentNode.className = "dran" + (eng ? " eng" : ""); }
    if (eng && s > 0 && s < piep) { piep = s; ton("tick"); }
  }
  setInterval(uhr, 250);

  /* ---------- Einstellungen (Lobby und allein) ---------- */
  function wahl(id, text, optionen) { return "<label>" + text + '<select id="' + id + '">' + optionen + "</select></label>"; }
  function reihe(von, bis, cur, text) { var h = "", i; for (i = von; i <= bis; i++) { h += opt(i, cur, text ? text(i) : i); } return h; }
  function cfgHtml(c, solo) {
    var h = '<div class="card"><div class="row nums">';
    if (solo) { h += wahl("cGegner", "Gegner", reihe(1, 7, solo.gegner, function (i) { return i + (i === 1 ? " Bot" : " Bots"); })); }
    else { h += wahl("cVoll", "Mit Bots auffüllen", opt(0, c.voll, "Nein") + reihe(2, 8, c.voll, function (i) { return "auf " + i + " Spieler"; })); }
    h += wahl("cStark", "Stärke der Bots", opt("leicht", c.stark, "Leicht") + opt("normal", c.stark, "Normal")) + wahl("cWuerfel", "Würfel für jeden", opt(0, c.wuerfel, "5, ab 6 Leuten 3") + reihe(2, 6, c.wuerfel));
    if (!solo) {
      h += wahl("cSecs", "Bedenkzeit", opt(0, c.secs, "Ohne") + [15, 30, 45, 60, 90, 120].concat([0, 15, 30, 45, 60, 90, 120].indexOf(c.secs) < 0 ? [c.secs] : []).map(function (x) { return opt(x, c.secs, x + " Sekunden"); }).join(""));
    }
    return h + '</div><h3>Regeln</h3>' + REGELN.map(function (r) { return '<label class="ck"><input type="checkbox" data-r="' + r[0] + '"' + (c[r[0]] ? " checked" : "") + ">" + esc(r[1]) + "</label>"; }).join("") + "</div>";
  }
  function bindCfg(c, save, solo) {
    function merk() { ls("lue.cfg", JSON.stringify(c)); save(); }
    function sel(id, k, zahl, ziel) { var e = q(id); if (e) { e.onchange = function () { (ziel || c)[k] = zahl ? +e.value : e.value; merk(); }; } }
    sel("#cVoll", "voll", true); sel("#cStark", "stark"); sel("#cWuerfel", "wuerfel", true); sel("#cSecs", "secs", true);
    if (solo) { sel("#cGegner", "gegner", true, solo); }
    all("[data-r]").forEach(function (e) { e.onchange = function () { c[e.getAttribute("data-r")] = !!e.checked; merk(); }; });
  }
  function cfgSummary(c) {
    var an = REGELN.filter(function (r) { return c[r[0]]; });
    return "<p>" + (c.voll ? "Bots füllen auf " + c.voll + " Spieler auf (" + (c.stark === "leicht" ? "leicht" : "normal") + ")" : "Ohne Bots zum Auffüllen") + " · " + (c.wuerfel ? c.wuerfel + " Würfel für jeden" : "5 Würfel für jeden, ab 6 Leuten 3") + " · " + (c.secs ? c.secs + " s Bedenkzeit" : "ohne Bedenkzeit") + "</p>" +
      (an.length ? "<ul>" + an.map(function (r) { return "<li>" + esc(r[1]) + "</li>"; }).join("") + "</ul>" : "<p>Ohne Zusatzregeln, Einsen sind eine gewöhnliche Zahl.</p>");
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
    var c = v.cfg, h, i, m, n = v.members.length, nc;
    h = '<div class="card"><h3 style="margin-top:0">Runde ' + esc(v.code) + "</h3>" +
      '<p class="muted">Mitspieler öffnen Lügenbecher, geben den Code ein und tippen auf „Beitreten“ – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="iQr"></span><button type="button" class="btn tonal" id="iCopy" style="margin-top:8px">Link kopieren</button></div><h3>Mitspieler (' + n + " von 8)</h3>";
    for (i = 0; i < n; i++) {
      m = v.members[i];
      h += '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + blTag(m.pid) + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" + (m.host ? '<span class="lue-tg">Gastgeber</span>' : "") +
        (v.host && !m.host ? '<button type="button" class="btn text" data-kick="' + m.pid + '">entfernen</button>' : "") + dots(m.pid, m.name) + "</div>";
    }
    if (w.OFFEN) { h += w.OFFEN.schalter(v, v.host, c.mode); }
    h += "<h3>Einstellungen</h3>";
    if (!v.host) { h += '<div class="card">' + cfgSummary(c) + '<p class="muted" style="margin:0">Der Gastgeber (' + esc(v.hostName) + ") stellt ein und startet.</p></div>"; }
    else { h += cfgHtml(c) + '<button type="button" class="btn big" id="iStart">Spiel starten</button>' + (n < 2 ? '<p class="muted">Es braucht mindestens 2 Mitspieler. Du kannst auch mit Bots auffüllen.</p>' : ""); }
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
    nc = kopie(c);
    function save(cb) {
      clearTimeout(cfgTimer); cfgTimer = 0;
      var my = code;
      post(API, paket({ a: "cfg", cfg: JSON.stringify(nc) }), function (e, r) {
        if (code !== my) { return; }
        if (e) { err(e); return; }
        if (typeof cb === "function") { v = r; cb(); return; }
        if (!cfgTimer) { update(r); }                          // schon wieder geändert: die nächste Antwort abwarten
      });
    }
    bindCfg(nc, function () { clearTimeout(cfgTimer); cfgTimer = setTimeout(save, 400); });
    on("#iStart", function () { save(function () { post(API, paket({ a: "start" }), function (e, r) { if (e) { err(e); } else { update(r); } }); }); });
  }

  /* ---------- Allein gegen Bots: S = {s: Spielstand, cfg, gegner, wurf}; gemerkt in diesem Browser, damit es nach dem Neuladen weitergeht ---------- */
  var BOTS = ["Schummel", "Flunker", "Pinocchio", "Baron", "Schwindel", "Knobel", "Schlitzohr", "Pokerface", "Augenzahl"];
  function alleinAus() { clearTimeout(botUhr); botUhr = 0; S = null; }
  function allein() {
    var a = lsJson("lue.solo") || {};
    S = { cfg: vorgabe(), gegner: a.gegner >= 1 && a.gegner <= 7 ? a.gegner : 3, s: null }; code = ""; v = null; neuAnfang();
    if (a.s && a.s.p && a.s.phase && a.cfg) { S.s = a.s; S.cfg = a.cfg; soloZeig(); return; }
    alleinSetup();
  }
  function alleinSetup() {
    S.s = null; v = null; clearTimeout(botUhr); S.cfg = vorgabe(); schuettelt(false);
    box.innerHTML = "<h2>Allein gegen Bots</h2>" + cfgHtml(S.cfg, S) + '<button type="button" class="btn big" id="iGo">Spiel starten</button><button type="button" class="btn text" id="iBack">Zurück</button>';
    box.onclick = null; w.scrollTo(0, 0);
    bindCfg(S.cfg, soloMerk, S);
    on("#iBack", function () { home(); });
    on("#iGo", soloStart);
  }
  function soloMerk() { ls("lue.solo", JSON.stringify({ gegner: S.gegner, cfg: S.cfg, s: S.s })); }
  function soloStart() {
    var name = ls("lb.name") || "Du", p = [{ pid: 1, name: name, bot: 0 }], b = BOTS.filter(function (x) { return x.toLowerCase() !== name.toLowerCase(); }), i;
    for (i = 1; i <= S.gegner; i++) { p.push({ pid: -i, name: b.splice(rnd(b.length), 1)[0], bot: 1 }); }
    v = null; neuAnfang(); S.s = M.neu(p, S.cfg);
    soloZeig();
  }
  /* dieselbe Ansicht wie lue_view() auf dem Server */
  function ansicht() {
    var s = S.s, auf = !!s.auf;
    return {
      code: "", status: s.phase === "ende" ? "done" : "running", ver: (v ? v.ver : 0) + 1, cfg: S.cfg, host: true, my: 1, blk: null, ask: [], chat: [], phase: s.phase, no: s.r * 2 + (s.phase === "spiel" ? 0 : 1), akt: s.akt, r: s.r, i: 0, left: null,
      dran: s.dran, start: s.start, ansage: s.ansage, auf: s.auf, erster: s.erster, w: s.p[0].w.slice(), nurbots: !s.p[0].n, bereit: [], grund: "", ev: s.ev.slice(), evn: s.evn,
      p: s.p.map(function (p) { return { name: p.name, pid: p.pid, bot: p.bot, n: p.n, sagt: p.sagt, platz: p.platz, on: true, w: auf ? p.w.slice() : null }; })
    };
  }
  function soloZeig() {
    clearTimeout(botUhr);
    soloMerk(); update(ansicht());
    if (S.s.phase !== "spiel" || S.s.dran === 0) { return; }
    /* die Bots warten, bis man seinen Wurf gesehen hat */
    botUhr = setTimeout(function bot() {
      if (!S || !S.s) { return; }
      if (S.s.p[0].n && wurf !== S.s.r) { botUhr = setTimeout(bot, 400); return; }
      M.botZug(S.s, S.cfg, S.s.dran, S.cfg.stark === "leicht"); soloZeig();
    }, S.s.p[0].n ? 1400 + rnd(1100) : 800);
  }

  /* ---------- Spielzug ---------- */
  function zug(a, n, z) {
    var e;
    if (S) { e = M.zug(S.s, S.cfg, 0, a, n, z); if (e) { toastMsg(e); return; } soloZeig(); return; }
    if (wart) { return; }
    wart = true;
    send({ a: a, n: n, z: z, akt: v.akt }, function () { wart = false; });
    setTimeout(function () { wart = false; }, 4000);           // Antwort verloren: wieder tippen lassen
  }
  /* Vorschlag für die eigene Ansage: die kleinste, die geht, am Anfang eine eigene Zahl */
  function vorschlag() {
    var z, best = 0, t, zmin = v.cfg.joker ? 2 : 1;
    if (v.ansage) {
      wn = v.ansage.n; wz = v.ansage.z + 1;
      if (wz > 6) { wn++; wz = v.ansage.z; }
      if (wn > M.alle(v)) { wn = wz = 0; }
      return;
    }
    wn = 1; wz = zmin;
    for (z = zmin; z <= 6; z++) { t = M.treffer(v.cfg, v.w, z); if (t >= best) { best = t; wz = z; } }
    wn = Math.max(1, best);
  }
  function anzahl(plus) {
    var n = wn + plus;
    if (n < 1 || n > M.alle(v) || (v.ansage && n < v.ansage.n)) { return; }
    wn = n;
    if (!M.geht(v, v.cfg, wn, wz)) { wz = v.ansage.z < 6 ? v.ansage.z + 1 : wz; if (!M.geht(v, v.cfg, wn, wz)) { wn = v.ansage.n + 1; } }
    ton("klick"); ansagen();
  }
  function zahl(z) {
    wz = z;
    if (!M.geht(v, v.cfg, wn, wz)) { wn = v.ansage.n + 1; }     // gleiche oder kleinere Zahl: dann einer mehr
    ton("klick"); ansagen();
  }

  /* ---------- Laufendes Spiel ----------
     Feste Bereiche: #gTop (Spiel), #gChat (bleibt stehen, damit die Bildschirmtastatur nicht zugeht), #gBot. */
  function draw() {
    if (!v) { return; }
    if (v.status === "lobby") { drawLobby(); return; }
    if (!q("#gTop")) { box.innerHTML = '<div id="gTop"></div><div id="gChat"></div><div id="gBot"></div>'; box.onclick = klick; }
    var t = q("#gTop"), wo = t.getAttribute("data-no"), fo = d.activeElement && t.contains(d.activeElement) ? d.activeElement.getAttribute("data-f") : null;
    t.setAttribute("data-no", v.no);
    if (v.phase === "spiel") { tisch(t); } else { t.innerHTML = aufHtml(); }
    schuettelt(v.phase === "spiel" && v.w.length > 0);
    if (fo && (fo = t.querySelector('[data-f="' + fo + '"]')) && !fo.disabled) { try { fo.focus(); } catch (e) {} }
    setHtml(q("#gBot"), S ? '<button type="button" class="btn text" data-los="home">Pause, zurück zur Auswahl</button>' + (v.status === "running" ? '<button type="button" class="btn text" data-los="neu">Neues Spiel</button>' : "") :
      v.status === "running" ? '<button type="button" class="btn text" data-los="leave">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" data-los="ende">Spiel für alle beenden</button>' : "") : "");
    if (wo !== String(v.no)) { w.scrollTo(0, 0); }
  }
  function band(i) { return BAND[i % BAND.length]; }
  function gegnerHtml() {
    var h = "", n = v.p.length, x, i, p, k, von = Math.max(0, v.i), ab = v.i < 0 ? 0 : 1;
    for (x = ab; x < n; x++) {
      i = (von + x) % n; p = v.p[i];
      h += '<div class="sp' + (v.dran === i ? " dran" : "") + (p.on ? "" : " weg") + (p.n ? "" : " raus") + '"><div class="nm">' + esc(p.name) + '</div><div class="bz"><span class="bc">' + B.becher(band(i)) + '</span><span class="nw" aria-label="' + p.n + ' Würfel">' + p.n + "</span></div>";
      h += p.n ? '<div class="sg' + (v.ansage && v.ansage.i === i ? " jetzt" : "") + '">' + (p.sagt ? "<b>" + p.sagt[0] + " ×</b>" + wf(p.sagt[1]) : v.dran === i ? "überlegt …" : "&nbsp;") + "</div>" : '<div class="sg">Platz ' + p.platz + "</div>";
      h += (p.bot || !p.on ? '<i class="lue-wer">' + (p.bot ? "Bot" : "weg") + "</i>" : "") + "</div>";
    }
    return h;
  }
  function tisch(t) {
    var a = v.ansage, l, eigene;
    if (!t.firstChild || t.firstChild.className !== "tisch") {
      t.innerHTML = '<div class="tisch"><div class="kopf"><span></span><span></span></div><div class="gegner"></div><div class="mitte"></div><div class="log" role="log" aria-live="polite"></div><div class="ich"></div><div class="mein"></div><div class="tasten"></div></div>';
    }
    setHtml(q(".kopf").firstChild, "Runde " + v.r); setHtml(q(".kopf").lastChild, M.alle(v) + " Würfel im Spiel");
    q(".gegner").className = "gegner" + (v.p.length > 4 ? " viele" : ""); setHtml(q(".gegner"), gegnerHtml());
    eigene = a && wurf === v.r && v.w.length ? M.treffer(v.cfg, v.w, a.z) : -1;
    setHtml(q(".mitte"), a ? '<div class="gilt" role="img" aria-label="Angesagt: ' + was(a.n, a.z) + '"><b>' + a.n + " ×</b>" + wf(a.z) + "</div><p>" + (a.i === v.i ? "von dir" : "sagt " + esc(v.p[a.i].name)) + (eigene >= 0 ? " · du hast " + (eigene || "keine") : "") + "</p>" :
      '<div class="gilt leer">' + (v.dran === v.i ? "Du sagst als Erster an" : esc(v.p[v.dran].name) + " sagt als Erstes an") + "</div>");
    l = log.slice(-2);
    setHtml(q(".log"), l.map(function (x, y) { return "<div" + (y < l.length - 1 ? ' class="alt"' : "") + ">" + x + "</div>"; }).join(""));
    ich(); ansagen();
  }
  /* Wer dran ist, und der eigene Becher */
  function ich() {
    var e = q(".ich"), dran = amZug(), offen = wurf === v.r, h;
    if (!e) { return; }
    e.innerHTML = '<span class="' + (dran ? "dran" : "") + '">' + (dran ? "Du bist dran" : esc(v.p[v.dran].name) + " ist dran") + '<i id="iLeft" style="font-style:normal"></i></span>';
    if (!v.w.length) { h = '<p class="draus">' + (v.i < 0 ? "" : "Du bist raus, Platz " + v.p[v.i].platz + ".") + (v.nurbots ? " Es spielen nur noch Bots." : " Du siehst zu.") + "</p>" + (v.nurbots && v.host ? '<button type="button" class="wb" data-f="schnell" data-los="schnell">Gleich zum Ergebnis</button>' : ""); }
    else if (offen) { h = '<div class="wuerfe" role="img" aria-label="Dein Wurf: ' + v.w.join(", ") + '">' + v.w.map(function (x) { return wf(x, v.ansage && M.zaehlt(v.cfg, x, v.ansage.z) ? " an" : ""); }).join("") + "</div>"; }
    else { h = '<div class="zu' + (rollt ? " rollt" : "") + '"><span class="bc">' + B.becher(band(Math.max(0, v.i))) + '</span></div><button type="button" class="wb" data-f="wurf" data-los="wurf"' + (rollt ? " disabled" : "") + ">Würfeln</button>"; }
    setHtml(q(".mein"), h);
  }
  /* Ansage zusammenstellen, anzweifeln */
  function ansagen() {
    var e = q(".tasten"), h = "", z, max = M.alle(v), geht;
    if (!e) { return; }
    if (!amZug() || wurf !== v.r) { setHtml(e, ""); return; }
    if (!wn) { vorschlag(); }
    geht = wn > 0;
    if (geht) {
      h = '<div class="wz"><button type="button" class="pm" data-f="minus" data-n="-1" aria-label="Weniger"' + (wn <= (v.ansage ? v.ansage.n : 1) || (v.ansage && wn - 1 === v.ansage.n && v.ansage.z > 5) ? " disabled" : "") + '>−</button><b aria-live="polite">' + wn + '</b><button type="button" class="pm" data-f="plus" data-n="1" aria-label="Mehr"' + (wn >= max ? " disabled" : "") + '>+</button></div><div class="za">';
      for (z = v.cfg.joker ? 2 : 1; z <= 6; z++) { h += '<button type="button" data-f="z' + z + '" data-z="' + z + '" aria-label="' + VIELE[z] + '" aria-pressed="' + (z === wz) + '"' + (M.geht(v, v.cfg, wn, z) || wn < max ? "" : " disabled") + ">" + B.wuerfel(z, v.cfg.joker) + "</button>"; }
      h += '</div><button type="button" class="sag" data-f="sag" data-a="sag">' + was(wn, wz).replace(/^e/, "E") + " ansagen</button>";
    } else { h = '<p class="draus">Höher geht es nicht mehr.</p>'; }
    if (v.ansage) { h += '<div class="zw"><button type="button" class="zf" data-f="zweifel" data-a="zweifel">Glaub ich nicht!</button>' + (v.cfg.genau ? '<button type="button" class="ge" data-f="genau" data-a="genau">Genau!</button>' : "") + "</div>"; }
    setHtml(e, h);
  }

  /* ---------- Aufgedeckt und Ende ---------- */
  function name(i, gross) { return i === v.i ? (gross ? "Du" : "du") : esc(v.p[i].name); }
  function aufText() {
    var a = v.auf, o = a.opfer, da = a.da ? was(a.da, a.z) : "keine einzige " + EINS[a.z].slice(5), t = "Es " + (a.da > 1 ? "sind " : "ist ") + da, s;
    s = (a.von === v.i ? "Du hast " : name(a.von) + " hat ") + was(a.n, a.z) + " angesagt, " + (a.i === v.i ? (a.art === "genau" ? "du hast „Genau!“ gesagt" : "du hast gezweifelt") : name(a.i) + (a.art === "genau" ? " hat „Genau!“ gesagt" : " hat gezweifelt")) + ".";
    if (o >= 0) { s += " <b>" + (o === v.i ? "Du verlierst " : name(o) + " verliert ") + stueck(a.weg) + (v.p[o].n ? "" : " und " + (o === v.i ? "bist" : "ist") + " raus") + ".</b>"; }
    else { s += " <b>Das stimmt" + (a.plus ? ", " + (a.i === v.i ? "du bekommst" : name(a.i) + " bekommt") + " einen Würfel zurück" : "") + ".</b>"; }
    return [t, s];
  }
  function sieger() { return v.p.filter(function (p) { return p.platz === 1; }).map(function (p) { return p.name; }); }
  function aufHtml() {
    var ende = v.phase === "ende", a = v.auf, x = a ? aufText() : ["", ""], h = "", s, reihen, da;
    if (ende) {
      s = sieger();
      h = '<div class="phase"><b>' + (v.grund ? "Das Spiel ist vorbei" : v.p[v.i] && v.p[v.i].platz === 1 ? "Du hast gewonnen!" : esc(s[0]) + " hat gewonnen!") + "</b><span>" + (v.grund ? esc(v.grund) : "nach " + v.r + (v.r === 1 ? " Runde" : " Runden")) + "</span></div>";
      if (!v.grund) {
        v.p.map(function (p, i) { return { p: p, i: i }; }).sort(function (y, z) { return y.p.platz - z.p.platz || y.i - z.i; }).forEach(function (y) {
          h += '<div class="pl"><span class="nm">' + y.p.platz + ". " + esc(y.p.name) + (y.i === v.i && y.p.name !== "Du" ? " (du)" : "") + (y.p.bot ? ' <span class="muted">Bot</span>' : "") + blTag(y.p.pid) + "</span>" + (y.p.n ? '<span class="lue-tg">' + y.p.n + " Würfel übrig</span>" : "") + dots(y.p.pid, y.p.name) + "</div>";
        });
        h += "<h3>Letzte Runde</h3>";
      }
    }
    if (a) {
      h += '<div class="tisch auf' + (ruhig ? "" : " neu") + '"><div class="gilt" aria-hidden="true"><b>' + a.da + " ×</b>" + wf(a.z) + "</div><h3>" + x[0] + "</h3><p>" + x[1] + "</p>";
      reihen = v.p.map(function (p, i) { return { p: p, i: i }; }).filter(function (y) { return y.p.w && y.p.w.length; });
      reihen.forEach(function (y, k) {
        h += '<div class="re' + (a.opfer === y.i ? " opfer" : "") + '"><span class="nm">' + (y.i === v.i ? "Du" : esc(y.p.name)) + '</span><span class="rw" role="img" aria-label="' + y.p.w.join(", ") + '"' + (ruhig ? "" : ' style="-webkit-animation-delay:' + k * 0.09 + "s;animation-delay:" + k * 0.09 + 's"') + ">" + y.p.w.map(function (z) { return wf(z, M.zaehlt(v.cfg, z, a.z) ? " an" : " nicht"); }).join("") + '</span><span class="dz">' + (a.opfer === y.i ? "−" + a.weg : a.plus && a.i === y.i ? "+1" : "") + "</span></div>";
      });
      h += "</div>";
    }
    if (ende) {
      if (S) { return h + '<button type="button" class="btn big" data-f="wei" data-los="nochmal">Noch einmal</button><button type="button" class="btn tonal" data-los="neu">Regeln und Gegner ändern</button>'; }
      return h + (v.host ? '<button type="button" class="btn big" data-f="wei" data-los="again">Neues Spiel mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") kann ein neues Spiel starten.</p>") + '<button type="button" class="btn text" data-los="raus">Runde verlassen</button>';
    }
    if (S) { return h + '<button type="button" class="btn big" data-f="wei" data-los="runde">Nächste Runde</button>' + (v.nurbots ? '<button type="button" class="btn tonal" data-los="schnell">Gleich zum Ergebnis</button>' : ""); }
    da = v.p.filter(function (p) { return !p.bot && p.on && p.n; }).length;
    if (v.i < 0 || !v.p[v.i].n) { h += '<p class="muted" style="text-align:center">Gleich geht es weiter<i id="iLeft" style="font-style:normal"></i></p>' + (v.nurbots && v.host ? '<button type="button" class="btn tonal" data-los="schnell">Gleich zum Ergebnis</button>' : ""); }
    else if (v.bereit.indexOf(v.i) >= 0) { h += '<p class="muted" style="text-align:center">Warte auf die anderen (' + v.bereit.length + " von " + da + " bereit) …</p>"; }
    else { h += '<button type="button" class="btn big" data-f="wei" data-los="bereit">Nächste Runde<i id="iLeft" style="font-style:normal"></i></button>'; }
    return h + (v.host && da > 1 ? '<button type="button" class="btn text" data-los="los">Für alle weiter</button>' : "");
  }

  function klick(ev) {
    var t, a;
    if ((t = closestAttr(ev, "data-bl"))) { blToggle(t.getAttribute("data-bl")); return; }
    if ((t = closestAttr(ev, "data-n"))) { if (!t.disabled) { anzahl(+t.getAttribute("data-n")); } return; }
    if ((t = closestAttr(ev, "data-z"))) { if (!t.disabled) { zahl(+t.getAttribute("data-z")); } return; }
    if ((t = closestAttr(ev, "data-a"))) { a = t.getAttribute("data-a"); if (a === "sag") { zug(a, wn, wz); } else { zug(a); } return; }
    if (!(t = closestAttr(ev, "data-los"))) { return; }
    a = t.getAttribute("data-los");
    if (a === "wurf") { wuerfeln(); }
    else if (a === "bereit" || a === "los") { send({ a: a, no: v.no }); }
    else if (a === "again") { send({ a: "again" }); }
    else if (a === "raus") { leave(); }
    else if (a === "leave") { if (w.confirm(v.p[v.i] && !v.p[v.i].n ? "Runde verlassen?" : "Runde verlassen? Ein Bot spielt für dich weiter. Mit dem Code kannst du zurückkommen.")) { leave(true); } }
    else if (a === "ende") { if (w.confirm("Spiel für alle beenden?")) { send({ a: "ende" }); } }
    else if (a === "home") { home(); }
    else if (a === "schnell") { if (S) { M.schnell(S.s, S.cfg, S.cfg.stark === "leicht"); soloZeig(); } else { send({ a: "schnell" }); } }
    else if (a === "runde") { M.geben(S.s); soloZeig(); }
    else if (a === "nochmal") { soloStart(); }
    else if (a === "neu") { if (v.phase === "ende" || w.confirm("Dieses Spiel abbrechen?")) { alleinSetup(); soloMerk(); } }
  }

  /* ---------- Chat: anfangs aus, nichts wird gespeichert (gleiches Verhalten wie in assets/mehrspieler.js) ---------- */
  var ch = { id: 0, list: [], open: false, neu: 0, wait: false };
  function chatNeu() { ch.id = 0; ch.list = []; ch.neu = 0; ch.wait = false; }
  function chatOn() { return ls("mp.luegenbecher.chat") === "1"; }
  function cq(sel) { return q("#gChat " + sel); }
  function andere() { return v.p.filter(function (p) { return p.pid > 0 && p.pid !== v.my && v.da.indexOf(p.pid) >= 0; }); }
  function namen(l) { return esc(l.map(function (p) { return p.name; }).join(", ").replace(/, ([^,]*)$/, " und $1")); }
  function chatTake(r) {
    var n = 0;
    (r.chat || []).forEach(function (m) {
      if (m.id <= ch.id) { return; }
      ch.id = m.id;
      if (!chatOn()) { return; }
      ch.list.push({ pid: m.pid, name: m.name, x: m.x });
      if (!(r.blk && r.blk.indexOf(m.pid) >= 0)) { n++; }
    });
    if (ch.list.length > 200) { ch.list = ch.list.slice(-200); }
    if (n) { if (!ch.open) { ch.neu += n; } ton("plop"); }
  }
  function chatBau() {
    q("#gChat").innerHTML = '<div class="ch"><button type="button" class="ch-t"><b>Chat</b><i class="ch-n"></i><span class="ch-s"></span></button><div class="ch-k"><p class="ch-i"></p><div class="ch-an"><div class="ch-l" role="log" aria-live="polite" tabindex="0" aria-label="Nachrichten"></div>' +
      '<div class="ch-r"><input type="text" maxlength="300" autocomplete="off" placeholder="Nachricht" aria-label="Nachricht"><button type="button" class="btn ch-g">Senden</button></div><p class="err" role="status"></p></div><button type="button" class="btn ch-w"></button></div></div>';
    cq(".ch-t").onclick = function () { ch.open = !ch.open; if (ch.open) { ch.neu = 0; } chatDraw(); unten(); };
    cq(".ch-w").onclick = function () {
      var an = !chatOn();
      ls("mp.luegenbecher.chat", an ? "1" : null);
      if (!an) { ch.list = []; ch.neu = 0; cq("input").value = ""; }
      chatDraw(); send({ a: "s" });
      if (an) { try { cq("input").focus(); } catch (e) {} }
    };
    cq(".ch-g").onclick = chatSend;
    cq("input").onkeydown = function (ev) { if ((ev || w.event).keyCode === 13) { chatSend(); } };
    cq(".ch-l").onclick = function (ev) { var t = closestAttr(ev, "data-auf"), m; if (t) { m = ch.list[+t.getAttribute("data-auf")]; m.auf = !m.auf; chatDraw(); } };
  }
  function unten() { var l = cq(".ch-l"); if (l) { l.scrollTop = l.scrollHeight; } }
  function chatDraw() {
    var el = q("#gChat"), an = chatOn(), l, on2, off, t, s, h, end;
    if (!el || !v || v.status === "lobby") { return; }
    if (S || !andere().length) { el.style.display = "none"; return; }
    el.style.display = "";
    if (!el.firstChild) { chatBau(); }
    on2 = andere().filter(function (p) { return v.chatan.indexOf(p.pid) >= 0; }); off = andere().filter(function (p) { return v.chatan.indexOf(p.pid) < 0; });
    s = off.length ? namen(off) + (off.length > 1 ? " haben" : " hat") + " den Chat aus" : ""; t = on2.length ? namen(on2) + (on2.length > 1 ? " haben" : " hat") + " den Chat an" : "";
    setHtml(cq(".ch-s"), an ? s || t : "bei dir aus" + (t ? " · " + t : ""));
    cq(".ch-t").setAttribute("aria-expanded", ch.open ? "true" : "false"); cq(".ch-k").style.display = ch.open ? "" : "none";
    cq(".ch-n").style.display = ch.neu ? "" : "none"; setHtml(cq(".ch-n"), String(ch.neu));
    setHtml(cq(".ch-i"), an ? (s ? s + " und " + (off.length > 1 ? "bekommen" : "bekommt") + " deine Nachrichten nicht, auch nicht später." : t + ".") : "Solange der Chat bei dir aus ist, kannst du weder lesen noch schreiben." + (s || t ? " " + [t, s].join(t && s ? ", " : "") + "." : ""));
    cq(".ch-an").style.display = an ? "" : "none";
    setHtml(cq(".ch-w"), an ? "Chat ausschalten" : "Chat für Lügenbecher einschalten"); cq(".ch-w").className = "btn ch-w " + (an ? "text" : "tonal");
    h = ch.list.map(function (m, i) {
      if (!m.me && blocked(m.pid) && !m.auf) { return '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + esc(m.name) + " (blockiert) – anzeigen</button></div>"; }
      return "<div><b>" + esc(m.name) + "</b>" + (m.me ? "" : dots(m.pid, m.name)) + esc(m.x) + (!m.me && blocked(m.pid) ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + (m.fehlt ? "<small>" + m.fehlt + "</small>" : "") + "</div>";
    }).join("") || '<p class="muted" style="margin:0">Noch keine Nachrichten. Sie werden nicht gespeichert und sind nach dem Neuladen der Seite weg.</p>';
    l = cq(".ch-l"); end = l.scrollTop + l.clientHeight >= l.scrollHeight - 30;
    if (l._h !== h) { setHtml(l, h); if (end) { unten(); } }
  }
  function chatSend() {
    var e = cq("input"), t = trim(e.value), my = code;
    if (!t || ch.wait) { return; }
    ch.wait = true; setHtml(cq(".err"), "");
    post(API, paket({ a: "chat", txt: t }), function (f, r) {
      ch.wait = false;
      if (code !== my || !cq("input")) { return; }
      if (f) { setHtml(cq(".err"), esc(f)); return; }
      if (trim(cq("input").value) === t) { cq("input").value = ""; }
      update(r);
      var off = andere().filter(function (p) { return r.chatan.indexOf(p.pid) < 0; });
      ch.list.push({ me: true, name: "Du", x: r.sent.x, fehlt: off.length ? namen(off) + (off.length > 1 ? " haben" : " hat") + " das nicht bekommen (Chat aus)" : "" });
      chatDraw(); unten();
    });
  }

  /* ---------- Los ---------- */
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), alt = ls("lue.game");
    if (m && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    if (server && m) { home(); if (alt === m[1].toUpperCase()) { joinGo(alt, false); } else { join(m[1]); } return; }
    function normal(msg) {
      if (!server || !alt) { home(msg); return; }
      box.innerHTML = '<p class="muted">Verbinde …</p>';
      post(API, tok({ a: "enter", code: alt }), function (e, r) { if (e) { home(e); return; } enter(r); });
    }
    if (!w.OFFEN || !w.OFFEN.start("luegenbecher", offenJoin, normal)) { normal(); }
  })();
  if (typeof onLeave === "function") { onLeave(function () { stop(); clearTimeout(botUhr); }); }
  d.addEventListener("visibilitychange", function () { if (!d.hidden && code) { poll(); } });
  w.__lue = { view: function () { return v; }, solo: function () { return S; }, zeig: soloZeig };
})(window, document);
