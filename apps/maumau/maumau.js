/* edding – Mau-Mau. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/maumau/maumau.js). Braucht design.js, common.js ($), blockieren.js, karten.js und regeln.js.

   Zwei Spielarten mit derselben Anzeige:
     online – 2 bis 6 Leute, jeder am eigenen Gerät, dazu Bots (Server /api/maumau.php)
     allein – gegen 1 bis 5 Bots, ohne Server (regeln.js); ansicht() baut dieselbe Ansicht, die sonst der Server schickt */
(function (w, d) {
  "use strict";
  var API = "/api/maumau.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net", M = w.MAU, K = w.KARTE;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche, solange man in einer Runde ist */
  w.WW = { busy: function () { return !!code; } };
  var box = $("#mau"), v = null, code = "", key = "", timer = 0, busy = false, wart = false, sig = "", cfgTimer = 0, endAt = 0, piep = 99;
  var letztEv = 0, log = [], bube = -1, S = null, botUhr = 0, verlassen = "", titel = d.title;
  /* gleiche Vorgaben wie MAU_CFG auf dem Server */
  var CFG = { karten: 5, runden: 3, secs: 30, voll: 0, stark: "normal", sieben: true, acht: true, bube: true, mau: true, ass: false, neun: false, bis: false, letzter: false, weiter: false };
  var REGELN = [
    ["sieben", "7: Der Nächste zieht 2 Karten oder gibt sie mit einer 7 weiter"], ["acht", "8: Der Nächste setzt aus"], ["bube", "Bube: passt auf alles außer auf Buben, du wünschst dir eine Farbe"],
    ["mau", "„Mau“ sagen bei der vorletzten Karte, sonst 2 Strafkarten"], ["ass", "Ass: Du bist noch einmal dran"], ["neun", "9: Die Richtung dreht sich um"],
    ["bis", "Ziehen, bis eine Karte passt"], ["letzter", "Ein Bube darf nicht die letzte Karte sein"], ["weiter", "Nach den Strafkarten gleich weiterspielen"]
  ];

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
  function karten(n) { return n + (n === 1 ? " Karte" : " Karten"); }
  function punkte(n) { return n + (n === 1 ? " Minuspunkt" : " Minuspunkte"); }
  function kopie(x) { return JSON.parse(JSON.stringify(x)); }
  function vorgabe() {
    var c = kopie(CFG), a = lsJson("mau.cfg"), k;
    for (k in c) { if (c.hasOwnProperty(k) && a && typeof a[k] === typeof c[k]) { c[k] = a[k]; } }
    return c;
  }

  function colors(c) {
    return ".mau .pl{background:" + c.sf2 + "}.mau-tg{background:" + c.acs + "}.mau .dot.on{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.mau .dot.off{background:" + c.mu + "}" +
      ".mau .phase{background:" + c.acs + "}.mau .err{color:" + c.err + "}.mau .code{color:" + c.link + "}.mau .ch-n{background:" + c.ac + ";color:" + c.onac + "}" +
      ".mau input[type=text],.mau select{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}";
  }
  if (w.UI && w.UI.css) { w.UI.css(colors); }
  box.className = (box.className ? box.className + " " : "") + "mau";

  /* ---------- Start ---------- */
  function home(msg) {
    stop(); alleinAus(); frageZu(); code = key = ""; v = null; ls("mau.game", null); box.onclick = null; d.title = titel;
    var alt = lsJson("mau.solo"), h = '<div class="faecher" aria-hidden="true">', i, ZEIG = [12, 20, 31, 5, 24];
    for (i = 0; i < 5; i++) { h += '<span style="-ms-transform:rotate(' + (i * 13 - 26) + "deg);transform:rotate(" + (i * 13 - 26) + 'deg)">' + K.vorn(ZEIG[i]) + "</span>"; }
    h += '</div><h2 style="margin-top:0">Mau-Mau</h2><p class="muted">Leg eine Karte mit gleicher Farbe oder gleichem Wert. Wer zuerst keine mehr hat, gewinnt die Runde.</p>';
    if (server) {
      h += '<button type="button" class="btn big" id="iNew">Online-Runde erstellen</button>' + (verlassen ? '<button type="button" class="btn tonal big" id="iAlt">Zurück in die Runde ' + esc(verlassen) + "</button>" : "") +
        '<div class="row"><input type="text" class="grow" id="iCode" maxlength="6" placeholder="Code" aria-label="Code der Runde" autocomplete="off" style="max-width:160px;margin:0 3px 6px;text-transform:uppercase;letter-spacing:.12em">' +
        '<button type="button" class="btn tonal" id="iJoin">Beitreten</button></div><div id="iOffen"></div>';
    }
    h += '<button type="button" class="btn ' + (server ? "tonal " : "") + 'big" id="iSolo">Allein gegen Bots' + (alt && alt.s ? " weiterspielen" : "") + "</button>";
    if (!server) { h += '<p class="muted">Mit mehreren Leuten geht es nur auf dem edding-Server (edding.sytes.net).</p>'; }
    h += '<p class="err" id="iErr">' + esc(msg || "") + '</p><div class="card help"><h3 style="margin-top:0">Die Regeln</h3><ul>' + REGELN.map(function (r) { return "<li>" + esc(r[1]) + (CFG[r[0]] ? "" : ' <span class="muted">(anfangs aus)</span>') + "</li>"; }).join("") + "</ul>" +
      '<p style="margin:0">Du kannst jede Regel an- und abschalten. Wer nicht legen kann oder will, zieht eine Karte. Passt sie, darf er sie sofort legen. Übrige Karten geben Minuspunkte: 7 bis 10 nach Zahl, Dame 3, König 4, Ass 11, Bube 20.</p></div>';
    box.innerHTML = h;
    on("#iNew", function () { needName(function () { post(API, tok({ a: "create", cfg: JSON.stringify(vorgabe()) }), function (e, r) { if (e) { home(e); return; } enter(r); }); }); });
    on("#iAlt", function () { join(verlassen); });
    on("#iJoin", function () { join(q("#iCode").value); });
    enterKey("#iCode", function () { join(q("#iCode").value); });
    if (w.OFFEN) { w.OFFEN.liste(q("#iOffen"), "maumau", offenJoin); }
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
    alleinAus(); code = r.code; key = r.key; ls("mau.game", code); v = null; verlassen = ""; neuAnfang(); chatNeu();
    box.innerHTML = '<p class="muted">Verbinde …</p>'; poll();
  }
  function neuAnfang() { sig = ""; letztEv = 0; log = []; bube = -1; wart = false; }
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
      v = r; fragen(r); d.title = titel;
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
    if (neu || vor.akt !== r.akt || vor.no !== r.no) { bube = -1; piep = 99; }
    evs.forEach(function (x) { var t = evText(x); if (x.t === "geben") { log = []; } if (t) { log.push(t); } });
    log = log.slice(-3);
    s = [r.status, r.ver, r.no, r.akt, r.evn, String(r.blk), r.p.map(function (p) { return p.on ? 1 : 0; }).join("")].join("|");
    if (s !== sig) {
      sig = s;
      var wo = !neu && r.phase === "spiel" ? merkeOrte() : null;
      draw();
      if (wo) { bewegen(evs, wo, vor); }
      toene(evs, vor, neu);
    }
    chatDraw(); uhr();
  }
  /* In der Lobby nichts neu zeichnen, während man in den Einstellungen tippt */
  function typing() { var a = d.activeElement; return a && box.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "checkbox"; }

  /* ---------- Was ist passiert? ---------- */
  function evText(x) {
    var ich = x.i === v.i, n = x.i >= 0 && v.p[x.i] ? esc(v.p[x.i].name) : "", F = M.FARBEN;
    function wer(du, er) { return ich ? "Du " + du : n + " " + er; }
    switch (x.t) {
      case "geben": return "Runde " + v.r + ": " + wer("beginnst", "beginnt") + ".";
      case "leg": return wer("legst ", "legt ") + K.name(x.k) + (x.f >= 0 ? (ich ? " und wünschst dir " : " und wünscht sich ") + F[x.f] : "") + ".";
      case "zieh": return x.n ? wer("ziehst ", "zieht ") + (x.n === 1 ? "eine Karte" : x.n + " Karten") + "." : wer("kannst", "kann") + " nicht ziehen, der Stapel ist leer.";
      case "straf": return wer("ziehst ", "zieht ") + x.n + " Strafkarten.";
      case "aus": return wer("setzt aus", "setzt aus") + ".";
      case "mau": return (ich ? "Du" : n) + ": „Mau!“";
      case "vergessen": return wer("hast", "hat") + " „Mau“ vergessen und " + (ich ? "ziehst " : "zieht ") + karten(x.n) + ".";
      case "misch": return "Die abgelegten Karten werden neu gemischt.";
      case "zeit": return ich ? "Deine Zeit ist um." : "Die Zeit von " + n + " ist um.";
      case "geht": return n + " ist weg, ein Bot übernimmt.";
      case "kommt": return ich ? "Du bist wieder da." : n + " ist wieder da.";
    }
    return "";
  }
  function toene(evs, vor, neu) {
    var z = 0;
    evs.forEach(function (x) {
      if (x.t === "leg" || x.t === "zieh" || x.t === "straf") { ton("karte", { delay: z * 0.12 }); z++; }
      if (x.t === "mau") { ton("plop"); }
      if (x.t === "vergessen" && x.i === v.i) { ton("wand", { delay: 0.1 }); vib([80, 60, 80]); }
      if (x.t === "straf" && x.i === v.i) { vib(80); }
      if (x.t === "runde" && v.phase === "stand") { ton(x.i === v.i ? "bonus" : "punkt"); }
      if (x.t === "runde" && v.phase === "ende" && w.SND) { w.SND.end(v.p[v.i] ? v.p[v.i].platz === 1 : null); }
    });
    if (amZug() && (neu || !vor || vor.dran !== v.i || vor.phase !== "spiel")) { ton("dran", { delay: 0.2 }); vib(50); }
    d.title = amZug() && !S ? "● Du bist dran" : titel;
  }
  function amZug() { return !!(v && v.phase === "spiel" && v.dran === v.i); }

  /* ---------- Bewegungen: Karten fliegen vom alten zum neuen Ort ---------- */
  var ruhig = !!(w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function merkeOrte() {
    var o = { sp: {}, h: {}, hand: v ? all(".kt").map(function (e) { return +e.getAttribute("data-k"); }) : [] };
    all(".sp").forEach(function (e) { o.sp[e.getAttribute("data-i")] = e.getBoundingClientRect(); });
    all(".kt").forEach(function (e) { o.h[e.getAttribute("data-k")] = e.getBoundingClientRect(); });
    return o;
  }
  function flieg(e, von, delay) {
    var r = e.getBoundingClientRect(), t;
    if (!von || !r.width) { return; }
    t = "translate(" + (von.left + von.width / 2 - r.left - r.width / 2) + "px," + (von.top + von.height / 2 - r.top - r.height / 2) + "px) scale(" + Math.min(1.2, Math.max(0.3, von.height / r.height)) + ")";
    e.style.transition = "none"; e.style.msTransform = t; e.style.transform = t;
    r = e.offsetWidth;                                        // Anfangslage übernehmen, bevor die Bewegung beginnt
    e.style.transition = "transform .3s ease-out " + (delay || 0) + "s"; e.style.msTransform = ""; e.style.transform = "";
  }
  function bewegen(evs, wo, vor) {
    var st = q(".stapel"), leg = null, n = 0, alt;
    if (ruhig || !st || d.hidden) { return; }
    st = st.getBoundingClientRect();
    evs.forEach(function (x) {
      var i, ziel;
      if (x.t === "leg") { leg = x; }
      if ((x.t === "zieh" || x.t === "straf" || x.t === "vergessen") && x.i !== v.i) {
        ziel = q('.sp[data-i="' + x.i + '"] .rk');
        for (i = 0; ziel && i < Math.min(4, x.n); i++) { rueck(st, ziel.getBoundingClientRect(), i * 0.1); }
      }
    });
    if (leg && q(".abl.neu")) { flieg(q(".abl.neu"), leg.i === v.i ? wo.h[leg.k] : wo.sp[leg.i], 0); }
    if (vor.phase !== "spiel") { return; }
    alt = wo.hand.slice();                                     // neu auf der Hand = gezogen
    all(".kt").forEach(function (e) {
      var i = alt.indexOf(+e.getAttribute("data-k"));
      if (i >= 0) { alt.splice(i, 1); } else { flieg(e, st, Math.min(6, n++) * 0.08); }
    });
  }
  function rueck(von, nach, delay) {
    var e = d.createElement("div"), t = "translate(" + (nach.left + nach.width / 2 - von.left - von.width / 2) + "px," + (nach.top + nach.height / 2 - von.top - von.height / 2) + "px) scale(.4)";
    e.className = "mau-flug"; e.innerHTML = K.hinten();
    e.style.left = von.left + "px"; e.style.top = von.top + "px"; e.style.width = von.width + "px"; e.style.height = von.height + "px";
    d.body.appendChild(e);
    e.offsetWidth;                                             // siehe flieg()
    e.style.transition = "transform .35s ease-in " + delay + "s,opacity .1s linear " + (delay + 0.3) + "s";
    e.style.msTransform = t; e.style.transform = t; e.style.opacity = 0;
    setTimeout(function () { if (e.parentNode) { e.parentNode.removeChild(e); } }, 500 + delay * 1000);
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
    if (solo) { h += wahl("cGegner", "Gegner", reihe(1, 5, solo.gegner, function (i) { return i + (i === 1 ? " Bot" : " Bots"); })); }
    else { h += wahl("cVoll", "Mit Bots auffüllen", opt(0, c.voll, "Nein") + reihe(2, 6, c.voll, function (i) { return "auf " + i + " Spieler"; })); }
    h += wahl("cStark", "Stärke der Bots", opt("leicht", c.stark, "Leicht") + opt("normal", c.stark, "Normal")) + wahl("cKarten", "Karten für jeden", reihe(3, 7, c.karten)) + wahl("cRunden", "Runden", reihe(1, 10, c.runden));
    if (!solo) {
      h += wahl("cSecs", "Bedenkzeit", opt(0, c.secs, "Ohne") + [15, 30, 45, 60, 90, 120].concat([0, 15, 30, 45, 60, 90, 120].indexOf(c.secs) < 0 ? [c.secs] : []).map(function (x) { return opt(x, c.secs, x + " Sekunden"); }).join(""));
    }
    return h + '</div><h3>Regeln</h3>' + REGELN.map(function (r) { return '<label class="ck"><input type="checkbox" data-r="' + r[0] + '"' + (c[r[0]] ? " checked" : "") + ">" + esc(r[1]) + "</label>"; }).join("") + "</div>";
  }
  function bindCfg(c, save, solo) {
    function merk() { ls("mau.cfg", JSON.stringify(c)); save(); }
    function sel(id, k, zahl, ziel) { var e = q(id); if (e) { e.onchange = function () { (ziel || c)[k] = zahl ? +e.value : e.value; merk(); }; } }
    sel("#cVoll", "voll", true); sel("#cStark", "stark"); sel("#cKarten", "karten", true); sel("#cRunden", "runden", true); sel("#cSecs", "secs", true);
    if (solo) { sel("#cGegner", "gegner", true, solo); }
    all("[data-r]").forEach(function (e) { e.onchange = function () { c[e.getAttribute("data-r")] = !!e.checked; merk(); }; });
  }
  function cfgSummary(c) {
    var an = REGELN.filter(function (r) { return c[r[0]]; });
    return "<p>" + (c.voll ? "Bots füllen auf " + c.voll + " Spieler auf (" + (c.stark === "leicht" ? "leicht" : "normal") + ")" : "Ohne Bots zum Auffüllen") + " · " + c.karten + " Karten für jeden · " + c.runden + (c.runden === 1 ? " Runde" : " Runden") + " · " + (c.secs ? c.secs + " s Bedenkzeit" : "ohne Bedenkzeit") + "</p>" +
      (an.length ? "<ul>" + an.map(function (r) { return "<li>" + esc(r[1]) + "</li>"; }).join("") + "</ul>" : "<p>Keine Sonderkarten.</p>");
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
      '<p class="muted">Mitspieler öffnen Mau-Mau, geben den Code ein und tippen auf „Beitreten“ – oder scannen den QR-Code.</p>' +
      '<div class="code">' + esc(v.code) + '</div><span id="iQr"></span><button type="button" class="btn tonal" id="iCopy" style="margin-top:8px">Link kopieren</button></div><h3>Mitspieler (' + n + " von 6)</h3>";
    for (i = 0; i < n; i++) {
      m = v.members[i];
      h += '<div class="pl"><span class="dot ' + (m.on ? "on" : "off") + '"></span><span class="nm">' + esc(m.name) + blTag(m.pid) + (w.OFFEN ? w.OFFEN.tag(v, m.pid) : "") + "</span>" + (m.host ? '<span class="mau-tg">Gastgeber</span>' : "") +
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

  /* ---------- Allein gegen Bots: S = {s: Spielstand, cfg, gegner}; gemerkt in diesem Browser, damit es nach dem Neuladen weitergeht ---------- */
  var BOTS = ["Joker", "Trumpf", "Pikus", "Karolo", "Zinker", "Stich", "Asso", "Mischa"];
  function alleinAus() { clearTimeout(botUhr); botUhr = 0; S = null; }
  function allein() {
    var a = lsJson("mau.solo") || {};
    S = { cfg: vorgabe(), gegner: a.gegner >= 1 && a.gegner <= 5 ? a.gegner : 3, s: null }; code = ""; v = null; neuAnfang();
    if (a.s && a.s.p && a.s.phase && a.cfg) { S.s = a.s; S.cfg = a.cfg; soloZeig(); return; }
    alleinSetup();
  }
  function alleinSetup() {
    S.s = null; v = null; clearTimeout(botUhr); S.cfg = vorgabe();
    box.innerHTML = "<h2>Allein gegen Bots</h2>" + cfgHtml(S.cfg, S) + '<button type="button" class="btn big" id="iGo">Spiel starten</button><button type="button" class="btn text" id="iBack">Zurück</button>';
    box.onclick = null; w.scrollTo(0, 0);
    bindCfg(S.cfg, soloMerk, S);
    on("#iBack", function () { home(); });
    on("#iGo", soloStart);
  }
  function soloMerk() { ls("mau.solo", JSON.stringify({ gegner: S.gegner, cfg: S.cfg, s: S.s })); }
  function soloStart() {
    var name = ls("lb.name") || "Du", p = [{ pid: 1, name: name, bot: 0 }], b = BOTS.filter(function (x) { return x.toLowerCase() !== name.toLowerCase(); }), i;
    for (i = 1; i <= S.gegner; i++) { p.push({ pid: -i, name: b.splice(rnd(b.length), 1)[0], bot: 1 }); }
    v = null; neuAnfang(); S.s = M.neu(p, S.cfg);
    soloZeig();
  }
  /* dieselbe Ansicht wie mau_view() auf dem Server */
  function ansicht() {
    var s = S.s, auf = s.phase !== "spiel";
    return {
      code: "", status: auf && s.phase === "ende" ? "done" : "running", ver: (v ? v.ver : 0) + 1, cfg: S.cfg, host: true, my: 1, blk: null, ask: [], chat: [], phase: s.phase, no: s.r * 2 + (auf ? 1 : 0), akt: s.akt, r: s.r, i: 0, left: null,
      dran: s.dran, dir: s.dir, straf: s.straf, farbe: s.farbe, ab: s.ab.slice(-3), zieh: s.zieh.length, h: s.p[0].h.slice(), gez: s.dran === 0 ? s.gez : -1, leg: !auf && s.dran === 0 ? M.legbar(s, S.cfg, 0) : [], muss: s.p[0].muss,
      sieg: s.sieg, bereit: [], grund: "", ev: s.ev.slice(), evn: s.evn,
      p: s.p.map(function (p) { return { name: p.name, pid: p.pid, bot: p.bot, n: p.h.length, sum: p.sum, plus: p.plus, mau: p.mau, platz: p.platz, on: true, h: auf ? p.h.slice() : null }; })
    };
  }
  function soloZeig() {
    clearTimeout(botUhr);
    soloMerk(); update(ansicht());
    if (S.s.phase !== "spiel" || S.s.dran === 0) { return; }
    botUhr = setTimeout(function () {
      M.botZug(S.s, S.cfg, S.s.dran, S.cfg.stark === "leicht"); soloZeig();
    }, S.s.p[0].muss ? 3500 : 1000 + rnd(700));                // Zeit lassen, an „Mau“ zu denken
  }

  /* ---------- Spielzug ---------- */
  function zug(a, k, f) {
    var e;
    if (S) { e = M.zug(S.s, S.cfg, 0, a, k, f); if (e) { toastMsg(e); return; } soloZeig(); return; }
    if (wart) { return; }
    wart = true;
    send({ a: a, k: k, f: f, akt: v.akt }, function () { wart = false; });
    setTimeout(function () { wart = false; }, 4000);           // Antwort verloren: wieder tippen lassen
  }
  function oben() { return v.ab[v.ab.length - 1]; }
  function warum(k) {
    if (!amZug()) { return "Du bist nicht dran."; }
    if (v.gez >= 0) { return "Leg die gezogene Karte oder behalte sie."; }
    if (v.straf) { return "Leg eine 7 oder zieh " + v.straf + " Karten."; }
    if (v.cfg.bube && k % 8 === 4) { return oben() % 8 === 4 ? "Bube auf Bube geht nicht." : "Ein Bube darf nicht deine letzte Karte sein."; }
    if (v.farbe >= 0) { return "Gewünscht ist " + M.FARBEN[v.farbe] + "."; }
    return K.name(k) + " passt nicht auf " + K.name(oben()) + ".";
  }
  function tippKarte(k, e) {
    if (!amZug() || v.leg.indexOf(k) < 0) {
      if (amZug()) { e.className = e.className.replace(" zuck", ""); e.offsetWidth; e.className += " zuck"; }
      toastMsg(warum(k)); return;
    }
    if (v.cfg.bube && k % 8 === 4 && v.h.length > 1) { bube = bube === k ? -1 : k; farbwahl(); return; }
    zug("leg", k);
  }
  function tippMau() {
    if (v.p[v.i].mau) { return; }
    if (v.muss || (amZug() && v.h.length === 2)) { zug("mau"); return; }
    toastMsg("„Mau“ sagst du, wenn du deine vorletzte Karte legst.");
  }

  /* ---------- Laufendes Spiel ----------
     Feste Bereiche: #gTop (Spiel), #gChat (bleibt stehen, damit die Bildschirmtastatur nicht zugeht), #gBot. */
  function draw() {
    if (!v) { return; }
    if (v.status === "lobby") { drawLobby(); return; }
    if (!q("#gTop")) { box.innerHTML = '<div id="gTop"></div><div id="gChat"></div><div id="gBot"></div>'; box.onclick = klick; }
    var t = q("#gTop"), wo = t.getAttribute("data-no"), fo = d.activeElement && t.contains(d.activeElement) ? d.activeElement.getAttribute("data-f") : null;
    t.setAttribute("data-no", v.no);
    if (v.phase === "spiel") { tisch(t); } else { t.innerHTML = standHtml(); }
    if (fo && (fo = t.querySelector('[data-f="' + fo + '"]')) && !fo.disabled) { try { fo.focus(); } catch (e) {} }
    setHtml(q("#gBot"), S ? '<button type="button" class="btn text" data-los="home">Pause, zurück zur Auswahl</button>' + (v.status === "running" ? '<button type="button" class="btn text" data-los="neu">Neues Spiel</button>' : "") :
      v.status === "running" ? '<button type="button" class="btn text" data-los="leave">Runde verlassen</button>' + (v.host ? '<button type="button" class="btn text" data-los="ende">Spiel für alle beenden</button>' : "") : "");
    if (wo !== String(v.no)) { w.scrollTo(0, 0); }
  }
  function gegnerHtml() {
    var h = "", n = v.p.length, x, i, p, k, m, b;
    for (x = 1; x < n; x++) {
      i = (Math.max(0, v.i) + x) % n; p = v.p[i]; m = Math.min(9, p.n); b = m > 1 ? Math.min(11, 60 / (m - 1)) : 0;
      h += '<div class="sp' + (v.dran === i ? " dran" : "") + (p.on ? "" : " weg") + '" data-i="' + i + '"><div class="nm">' + esc(p.name) + "</div>" + (p.mau ? '<span class="rf">Mau!</span>' : "") +
        '<div class="rk" style="width:' + (22 + b * Math.max(0, m - 1)) + 'px" aria-hidden="true">';
      for (k = 0; k < m; k++) { h += '<span style="left:' + b * k + 'px">' + K.hinten() + "</span>"; }
      h += "</div><small>" + karten(p.n) + (p.bot ? " · Bot" : p.on ? "" : " · weg") + "</small></div>";
    }
    return h;
  }
  function tisch(t) {
    var W, kw, kh, h, i, k, a = v.ab, dran = amZug(), zieht = dran && v.gez < 0, dreh, l;
    if (!t.firstChild || t.firstChild.className !== "tisch") {
      t.innerHTML = '<div class="tisch"><div class="kopf"><span></span><span></span></div><div class="gegner"></div><div class="mitte"></div><div class="log" role="log" aria-live="polite"></div><div class="ich"></div><div class="hand"></div><div class="wahl"></div><div class="tasten"></div></div>';
    }
    W = q(".hand").parentNode.clientWidth - (w.innerWidth >= 600 ? 32 : 16);
    kw = Math.round(Math.max(56, Math.min(88, W / 5))); kh = Math.round(kw * 1.5);
    setHtml(q(".kopf").firstChild, "Runde " + v.r + " von " + v.cfg.runden);
    setHtml(q(".kopf").lastChild, v.cfg.neun && v.p.length > 2 ? "Reihenfolge " + (v.dir > 0 ? "→" : "←") : v.p[v.i] ? punkte(v.p[v.i].sum) : "");
    setHtml(q(".gegner"), gegnerHtml());
    h = '<button type="button" class="haufen stapel' + (zieht ? " an" : "") + '" data-f="stapel" data-a="zieh" style="width:' + kw + "px;height:" + kh + 'px" aria-label="Stapel, ' + karten(v.zieh) + '"' + (zieht ? "" : " disabled") + ">" + (v.zieh ? K.hinten() : '<span class="leer"></span>') +
      '<span class="zahl"><i>' + v.zieh + "</i></span>" + (v.straf ? '<span class="straf" aria-label="' + v.straf + ' Strafkarten">+' + v.straf + "</span>" : "") + "</button>" +
      '<div class="haufen" role="img" aria-label="Oben liegt ' + K.name(oben()) + '" style="width:' + kw + "px;height:" + kh + 'px">';
    for (i = 0; i < a.length; i++) {
      dreh = i === a.length - 1 && a.length === 1 ? 0 : (a[i] * 37) % 15 - 7;
      h += '<div class="abl' + (i === a.length - 1 ? " neu" : "") + '"><span style="-ms-transform:rotate(' + dreh + "deg);transform:rotate(" + dreh + 'deg)">' + K.vorn(a[i]) + "</span></div>";
    }
    h += "</div>" + (v.farbe >= 0 ? '<div class="wunsch"><b>' + K.zeichen(v.farbe) + "</b>" + M.FARBEN[v.farbe] + " gewünscht</div>" : "");
    q(".mitte").innerHTML = h; q(".mitte")._h = null;
    l = log.slice(w.innerWidth < 600 ? -2 : -3);
    setHtml(q(".log"), l.map(function (x, y) { return "<div" + (y < l.length - 1 ? ' class="alt"' : "") + ">" + x + "</div>"; }).join(""));
    q(".ich").innerHTML = '<span class="' + (dran ? "dran" : "") + '">' + (dran ? (v.gez >= 0 ? "Passt! Legen oder behalten?" : v.straf ? "Leg eine 7 oder zieh " + v.straf : "Du bist dran") : esc(v.p[v.dran].name) + " ist dran") + '<i id="iLeft" style="font-style:normal"></i></span>';
    hand(q(".hand"), W, kw, kh);
    farbwahl();
    h = (dran && v.gez >= 0 ? '<button type="button" data-f="weiter" data-a="weiter">Behalten</button>' :
      '<button type="button" data-f="zieh" data-a="zieh"' + (zieht ? "" : " disabled") + ">" + (dran && v.straf ? v.straf + " Karten ziehen" : v.cfg.bis ? "Ziehen, bis es passt" : "Karte ziehen") + "</button>") +
      (v.cfg.mau ? '<button type="button" class="mu" data-f="mau" data-a="mau"' + (v.p[v.i] && v.p[v.i].mau ? " disabled" : "") + ">" + (v.p[v.i] && v.p[v.i].mau ? "Mau gesagt" : "Mau!") + "</button>" : "");
    k = q(".tasten"); setHtml(k, h);
  }
  /* Eigene Karten nach Farbe geordnet, überlappend; wird es zu eng, in mehreren Reihen */
  function hand(el, W, kw, kh) {
    var c = v.h.slice().sort(function (a, b) { return a - b; }), n = c.length, min = Math.max(25, kw * 0.36), je = Math.max(1, Math.floor((W - kw) / min) + 1), R = Math.max(1, Math.ceil(n / je)), pro = Math.ceil(n / R), h = "", x, r, i, m, s, links, dran = amZug();
    var hoch = Math.round(kh * 0.52);
    for (r = 0; r < R; r++) {
      m = Math.min(pro, n - r * pro); s = m > 1 ? Math.min(kw + 6, (W - kw) / (m - 1)) : 0; links = (W - kw - s * (m - 1)) / 2;
      for (i = 0; i < m; i++) {
        x = c[r * pro + i];
        h += '<button type="button" class="kt' + (dran ? (v.leg.indexOf(x) >= 0 ? " geht" : " nicht") : "") + '" data-f="k' + x + '" data-k="' + x + '" aria-label="' + K.name(x) + (dran && v.leg.indexOf(x) < 0 ? ", passt nicht" : "") + '" style="left:' + Math.round(links + s * i) + "px;top:" + (12 + r * hoch) + "px;width:" + kw + "px;height:" + kh + 'px"><i>' + K.vorn(x) + "</i></button>";
      }
    }
    el.style.width = W + "px"; el.style.height = 12 + kh + (R - 1) * hoch + "px"; el.innerHTML = h;
  }
  function farbwahl() {
    var i, h = "";
    if (bube >= 0) {
      h = '<div class="farbwahl"><p>Welche Farbe wünschst du dir?</p>';
      for (i = 0; i < 4; i++) { h += '<button type="button" data-f="f' + i + '" data-farbe="' + i + '"><b>' + K.zeichen(i) + "</b>" + M.FARBEN[i] + "</button>"; }
      h += '<button type="button" class="ab" data-farbe="-1">Doch nicht</button></div>';
    }
    setHtml(q(".wahl"), h);
    if (h && q(".farbwahl").scrollIntoView && q(".farbwahl").getBoundingClientRect().bottom > w.innerHeight) { q(".farbwahl").scrollIntoView(false); }
  }

  /* ---------- Zwischenstand und Ende ---------- */
  function sieger() { return v.p.filter(function (p) { return p.platz === 1; }).map(function (p) { return p.name; }); }
  function standHtml() {
    var ende = v.phase === "ende", s = ende ? sieger() : [], a, h, t, sub, ich = v.sieg === v.i && v.sieg >= 0, letzte = v.r >= v.cfg.runden;
    if (ende && !v.r) { t = "Das Spiel ist vorbei"; }
    else if (ende) { t = s.length > 1 ? esc(s.join(" und ")) + " haben gewonnen!" : v.p[v.i] && v.p[v.i].platz === 1 ? "Du hast gewonnen!" : esc(s[0]) + " hat gewonnen!"; }
    else { t = v.sieg < 0 ? "Der Stapel ist leer, niemand gewinnt die Runde" : ich ? "Mau-Mau! Du gewinnst die Runde" : "Mau-Mau! " + esc(v.p[v.sieg].name) + " gewinnt die Runde"; }
    sub = v.grund ? esc(v.grund) : (ende && v.sieg >= 0 ? "Letzte Runde: " + (ich ? "du" : esc(v.p[v.sieg].name)) + " · " : "") + "Runde " + v.r + " von " + v.cfg.runden;
    h = '<div class="phase"><b>' + t + "</b><span>" + sub + "</span></div>";
    a = v.p.map(function (p, i) { return { p: p, i: i }; }).sort(function (x, y) { return x.p.sum - y.p.sum || x.i - y.i; });
    if (v.r) {
      a.forEach(function (x, n) {
        x.pl = n && a[n - 1].p.sum === x.p.sum ? a[n - 1].pl : n + 1;
        h += '<div class="pl"><span class="nm">' + x.pl + ". " + esc(x.p.name) + (x.i === v.i && x.p.name !== "Du" ? " (du)" : "") + (x.p.bot ? ' <span class="muted">Bot</span>' : "") + blTag(x.p.pid) + "</span>" +
          (v.grund ? "" : '<span class="mau-tg">+' + x.p.plus + "</span>") + '<span class="mau-tg"><b>' + punkte(x.p.sum) + "</b></span>" + dots(x.p.pid, x.p.name) + "</div>";
        if (x.p.h && x.p.h.length) { h += '<div class="rest' + (x.p.h.length > 8 ? " viel" : "") + '" aria-label="Übrig: ' + x.p.h.map(K.name).join(", ") + '">' + x.p.h.slice().sort(function (c, e) { return c - e; }).map(function (k) { return "<span>" + K.vorn(k) + "</span>"; }).join("") + "</div>"; }
      });
      h += '<p class="muted">Wenige Minuspunkte sind gut.</p>';
    }
    if (S) { return h + '<button type="button" class="btn big" data-f="wei" data-los="' + (ende ? "nochmal" : "runde") + '">' + (ende ? "Noch einmal" : letzte ? "Zum Ergebnis" : "Nächste Runde") + "</button>" + (ende ? '<button type="button" class="btn tonal" data-los="neu">Regeln und Gegner ändern</button>' : ""); }
    if (ende) {
      return h + (v.host ? '<button type="button" class="btn big" data-f="wei" data-los="again">Neues Spiel mit denselben Leuten</button>' : '<p class="muted">Der Gastgeber (' + esc(v.hostName) + ") kann ein neues Spiel starten.</p>") +
        '<button type="button" class="btn text" data-los="raus">Runde verlassen</button>';
    }
    var da = v.p.filter(function (p) { return !p.bot && p.on; }).length;
    return h + (v.bereit.indexOf(v.i) >= 0 ? '<p class="muted" style="text-align:center">Warte auf die anderen (' + v.bereit.length + " von " + da + " bereit) …</p>" : '<button type="button" class="btn big" data-f="wei" data-los="bereit">Nächste Runde<i id="iLeft" style="font-style:normal"></i></button>') +
      (v.host && da > 1 ? '<button type="button" class="btn text" data-los="los">Für alle weiter</button>' : "");
  }

  function klick(ev) {
    var t, a;
    if ((t = closestAttr(ev, "data-bl"))) { blToggle(t.getAttribute("data-bl")); return; }
    if ((t = closestAttr(ev, "data-k"))) { tippKarte(+t.getAttribute("data-k"), t); return; }
    if ((t = closestAttr(ev, "data-farbe"))) { a = +t.getAttribute("data-farbe"); if (a >= 0) { zug("leg", bube, a); } bube = -1; farbwahl(); return; }
    if ((t = closestAttr(ev, "data-a"))) { a = t.getAttribute("data-a"); if (a === "mau") { tippMau(); } else if (!t.disabled) { zug(a); } return; }
    if (!(t = closestAttr(ev, "data-los"))) { return; }
    a = t.getAttribute("data-los");
    if (a === "bereit" || a === "los") { send({ a: a, no: v.no }); }
    else if (a === "again") { send({ a: "again" }); }
    else if (a === "raus") { leave(); }
    else if (a === "leave") { if (w.confirm("Runde verlassen? Ein Bot spielt für dich weiter. Mit dem Code kannst du zurückkommen.")) { leave(true); } }
    else if (a === "ende") { if (w.confirm("Spiel für alle beenden?")) { send({ a: "ende" }); } }
    else if (a === "home") { home(); }
    else if (a === "runde") { M.geben(S.s, S.cfg); soloZeig(); }
    else if (a === "nochmal") { soloStart(); }
    else if (a === "neu") { if (v.phase === "ende" || w.confirm("Dieses Spiel abbrechen?")) { alleinSetup(); soloMerk(); } }
  }

  /* ---------- Chat: anfangs aus, nichts wird gespeichert (gleiches Verhalten wie in assets/mehrspieler.js) ---------- */
  var ch = { id: 0, list: [], open: false, neu: 0, wait: false };
  function chatNeu() { ch.id = 0; ch.list = []; ch.neu = 0; ch.wait = false; }
  function chatOn() { return ls("mp.maumau.chat") === "1"; }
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
      ls("mp.maumau.chat", an ? "1" : null);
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
    setHtml(cq(".ch-w"), an ? "Chat ausschalten" : "Chat für Mau-Mau einschalten"); cq(".ch-w").className = "btn ch-w " + (an ? "text" : "tonal");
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
  var breite = 0;
  function neuZeichnen() { if (v && v.phase === "spiel" && v.status !== "lobby" && q(".tisch") && q("#gTop").clientWidth !== breite) { breite = q("#gTop").clientWidth; draw(); uhr(); } }
  w.addEventListener("resize", neuZeichnen);
  (function () {
    var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), alt = ls("mau.game");
    if (m && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    if (server && m) { home(); if (alt === m[1].toUpperCase()) { joinGo(alt, false); } else { join(m[1]); } return; }
    function normal(msg) {
      if (!server || !alt) { home(msg); return; }
      box.innerHTML = '<p class="muted">Verbinde …</p>';
      post(API, tok({ a: "enter", code: alt }), function (e, r) { if (e) { home(e); return; } enter(r); });
    }
    if (!w.OFFEN || !w.OFFEN.start("maumau", offenJoin, normal)) { normal(); }
  })();
  if (typeof onLeave === "function") { onLeave(function () { stop(); clearTimeout(botUhr); }); }
  d.addEventListener("visibilitychange", function () { if (!d.hidden && code) { poll(); } });
  w.__mau = { view: function () { return v; }, solo: function () { return S; }, zeig: soloZeig };
})(window, document);
