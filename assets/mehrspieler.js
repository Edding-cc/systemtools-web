/* edding – Mehrspieler für Zweierspiele. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js (UI.onServer).

   Vor jedem Spiel wählt man:  Gegen das Gerät (Stufe) · Gegen Zufall (online) · Gegen Freund (gleiches Gerät
   oder mit Code + QR-Code). Online-Spiele laufen über /api/mp.php, Wertung (Elo) pro Spiel am Ranglisten-Namen.

   Einbindung im Spiel:
     MP.init({
       game: "tictactoe", title: "Tic-Tac-Toe", el: document.getElementById("mp"),
       levels: [["easy", "Leicht"], ["hard", "Unschlagbar"]], level: "hard",
       start: function (cfg) {},   // neues Spiel. cfg.mode: "cpu" (cfg.level) | "local" | "online"
                                   // online: cfg.me (0/1), cfg.first (wer beginnt), cfg.names, cfg.moves (bisherige Züge [{p, d}])
       remote: function (d) {},    // Zug des Gegners (online)
       own: function (d) {},       // optional: eigener Zug, wie ihn der Server bestätigt hat (Schiffe: mit Ergebnis)
       state: function (st) {}     // optional: jeder neue Stand vom Server (z. B. st.ready bei Schiffe versenken)
     });
     MP.send(d)       eigenen Zug senden (nur online, nur wenn man dran ist)
     MP.end(w)        Spielende melden: Sitz des Gewinners (0/1) oder -1 für unentschieden
     MP.setup(f, cb)  Schiffe versenken: eigene Flotte an den Server (cb(fehler))
     MP.online()      true während eines Online-Spiels
     MP.myTurn()      online: bin ich dran?   MP.seat() eigener Sitz   MP.first() wer begonnen hat */
(function (w, d) {
  "use strict";
  var API = "/api/mp.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net";
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var o = null, box = null, st = null, room = 0, seq = 0, timer = 0, busy = false, ended = false, searchStart = 0, sent = 0;
  var view = "pick", tab = "cpu", sending = 0;

  /* ---------- Hilfen ---------- */
  function ls(k, v) {
    try {
      if (v === undefined) { return w.localStorage.getItem(k); }
      if (v === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, v); }
    } catch (e) {}
    return null;
  }
  function ss(k, v) {
    try {
      if (v === undefined) { return w.sessionStorage.getItem(k); }
      if (v === null) { w.sessionStorage.removeItem(k); } else { w.sessionStorage.setItem(k, v); }
    } catch (e) {}
    return null;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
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
      else { cb((data && data.error) || (x.status === 429 ? "Zu viele Anfragen – kurz warten" : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status); }
    };
    x.ontimeout = function () { cb("Zeitüberschreitung", null, 0); };
    x.send(body.join("&"));
  }
  function q(sel) { return box.querySelector(sel); }
  function on(sel, fn) { var e = q(sel); if (e) { e.onclick = fn; } }
  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }

  var CSS = ".mp{margin:0 0 12px}.mp-seg{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;margin:0 -3px 8px}" +
    ".mp-seg .btn{-ms-flex:1 1 0px;flex:1 1 0;margin:0 3px 6px;min-width:0;padding:6px 4px;font-size:14px;line-height:1.15;white-space:normal}" +
    ".mp-sub{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;margin:0 -3px}" +
    ".mp-sub .btn{margin:0 3px 6px;padding:8px 14px;min-height:40px}.mp-note{font-size:14px;margin:2px 0 8px;opacity:.8}" +
    ".mp-card{padding:12px 14px;margin:0 0 8px}.mp-card h3{margin:0 0 6px;font-size:16px}.mp-card p{margin:0 0 8px;font-size:15px}" +
    ".mp-code{font-size:34px;font-weight:800;letter-spacing:.14em;line-height:1.1;margin:2px 0 6px}" +
    ".mp-qr{display:block;width:168px;height:168px;margin:4px 0 8px;background:#fff;padding:6px;border-radius:8px;-ms-interpolation-mode:nearest-neighbor;image-rendering:pixelated}" +
    ".mp-in{width:150px;max-width:60%;font-size:20px;letter-spacing:.12em;text-transform:uppercase;margin:0 6px 6px 0}" +
    ".mp-vs{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;margin:0 0 8px}.mp-vs>div{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;padding:6px 8px;border-radius:10px}" +
    ".mp-vs b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mp-vs span{font-size:13px;opacity:.8}.mp-vs i{font-style:normal;padding:0 8px;opacity:.6}" +
    ".mp-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;vertical-align:middle}" +
    ".mp-res{font-size:20px;font-weight:700;margin:0 0 4px}.mp-err{font-size:14px;margin:2px 0}.mp-err:empty{display:none}";
  function colors(c) {
    return "html.d-metro .mp-on,html.d-metro .mp-on:active{background:" + c.ac + ";border-color:" + c.ac + ";color:" + c.onac + "}" +
      ".mp-vs .on{background:" + c.acs + "}.mp-dot.ok{background:" + c.ok + "}.mp-dot.away{background:" + c.err + "}.mp-err{color:" + c.err + "}" +
      ".mp-up{color:" + c.ok + "}.mp-down{color:" + c.err + "}.mp-code{color:" + c.link + "}";
  }
  function ensureCss() {
    if (d.getElementById("mpcss")) { return; }
    var s = d.createElement("style"); s.id = "mpcss";
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
  }

  /* QR-Code-Bibliothek erst bei Bedarf laden (liegt neben dieser Datei) */
  function withQr(cb) {
    if (w.qrcode) { cb(); return; }
    var ss2 = d.getElementsByTagName("script"), src = "", i;
    for (i = 0; i < ss2.length; i++) { if (/mehrspieler\.js/.test(ss2[i].src)) { src = ss2[i].src.replace(/mehrspieler\.js.*$/, "qrcode.js"); } }
    var s = d.createElement("script"); s.src = src; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }
  function joinUrl(code) {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost" || /\.lan$/.test(h);
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "?raum=" + code;
  }

  /* ---------- Ansicht: Auswahl ---------- */
  function seg(id, label, active) { return '<button type="button" class="btn' + (active ? " mp-on" : " tonal") + '" aria-pressed="' + !!active + '" data-t="' + id + '">' + label + "</button>"; }
  function drawPick(msg) {
    view = "pick";
    var h = '<div class="mp-seg" id="mpTabs">' + seg("cpu", "Gegen Gerät", tab === "cpu") +
      (server ? seg("random", "Gegen Zufall", tab === "random") : "") + seg("friend", "Gegen Freund", tab === "friend") + "</div>";
    if (tab === "cpu") {
      h += '<div class="mp-sub" id="mpLv">';
      for (var i = 0; i < o.levels.length; i++) { h += '<button type="button" class="btn' + (o.level === o.levels[i][0] && o.active === "cpu" ? " mp-on" : " tonal") + '" data-l="' + o.levels[i][0] + '">' + esc(o.levels[i][1]) + "</button>"; }
      h += "</div>";
    } else if (tab === "random") {
      h += '<p class="mp-note">Ein zufälliger Gegner, der gerade auch sucht. Gewertet mit Elo-Punkten.</p><div class="mp-sub"><button type="button" class="btn" id="mpSearch">Gegner suchen</button></div>';
    } else {
      h += '<div class="mp-sub"><button type="button" class="btn' + (o.active === "local" ? " mp-on" : " tonal") + '" id="mpLocal">Gleiches Gerät</button>' +
        (server ? '<button type="button" class="btn tonal" id="mpCreate">Code erstellen</button><button type="button" class="btn tonal" id="mpJoinShow">Code eingeben</button>' : "") + "</div>" +
        '<div id="mpJoin" style="display:none"><input type="text" class="mp-in" id="mpCode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" aria-label="Spielcode">' +
        '<button type="button" class="btn" id="mpJoinGo">Beitreten</button></div>';
    }
    h += '<p class="mp-err" id="mpErr">' + esc(msg || "") + "</p>";
    box.innerHTML = h;
    q("#mpTabs").onclick = function (e) {
      var b = e.target || e.srcElement; while (b && !b.getAttribute("data-t")) { b = b.parentNode === box ? null : b.parentNode; }
      if (b) { tab = b.getAttribute("data-t"); ls("mp." + o.game + ".tab", tab); drawPick(); }
    };
    if (q("#mpLv")) {
      q("#mpLv").onclick = function (e) {
        var b = e.target || e.srcElement, l = b && b.getAttribute && b.getAttribute("data-l");
        if (l) { o.level = l; ls("mp." + o.game + ".level", l); startLocal("cpu"); }
      };
    }
    on("#mpLocal", function () { startLocal("local"); });
    on("#mpSearch", function () { needName(function () { search(); }); });
    on("#mpCreate", function () { needName(create); });
    on("#mpJoinShow", function () { q("#mpJoin").style.display = ""; q("#mpCode").focus(); });
    on("#mpJoinGo", function () { needName(function () { join(q("#mpCode").value); }); });
    if (q("#mpCode")) { q("#mpCode").onkeydown = function (e) { e = e || w.event; if (e.stopPropagation) { e.stopPropagation(); } if (e.keyCode === 13) { needName(function () { join(q("#mpCode").value); }); } }; }
  }
  function err(m) { var e = q("#mpErr"); if (e) { e.innerHTML = esc(m); } }

  function startLocal(mode) {
    leave(); o.active = mode; drawPick();
    o.start({ mode: mode, level: o.level });
  }

  /* ---------- Nickname sicherstellen (wie in den Ranglisten) ---------- */
  function needName(next) {
    if (ls("lb.token")) { next(); return; }
    post(LB, { a: "me" }, function (e, r) {
      if (r && r.token) { ls("lb.token", r.token); ls("lb.name", r.name); next(); return; }
      view = "name";
      box.innerHTML = '<div class="card mp-card"><h3>Nickname für Online-Spiele</h3><p>Unter diesem Namen spielst du online und erscheinst in der Wertung. Er gilt auch für die Ranglisten.</p>' +
        '<input type="text" id="mpName" maxlength="16" autocomplete="nickname" placeholder="Nickname" style="margin:0 0 8px">' +
        '<div class="mp-sub"><button type="button" class="btn" id="mpNameGo">Festlegen</button><button type="button" class="btn text" id="mpBack">Zurück</button></div>' +
        '<p class="mp-note" style="margin-top:6px">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen und hier eingeben:</p>' +
        '<input type="text" class="mp-in" id="mpLink" maxlength="9" placeholder="Code" autocomplete="off"><button type="button" class="btn tonal" id="mpLinkGo">Übernehmen</button>' +
        '<p class="mp-err" id="mpErr"></p></div>';
      on("#mpBack", function () { drawPick(); });
      on("#mpNameGo", function () {
        var n = String(q("#mpName").value || "").replace(/^\s+|\s+$/g, "");
        post(LB, { a: "register", name: n }, function (e2, r2) {
          if (e2) { err(e2); return; }
          ls("lb.token", r2.token); ls("lb.name", r2.name); ls("lb.ask", null); next();
        });
      });
      on("#mpLinkGo", function () {
        post(LB, { a: "claim", code: String(q("#mpLink").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") }, function (e2, r2) {
          if (e2) { err(e2); return; }
          ls("lb.token", r2.token); ls("lb.name", r2.name); next();
        });
      });
    });
  }

  /* ---------- Online: Raum anlegen, beitreten, suchen ---------- */
  function enter(id) {
    room = id; seq = 0; st = null; ended = false; sent = 0;
    ss("mp." + o.game + ".room", String(id));
    poll();
  }
  function create() {
    post(API, { a: "create", game: o.game }, function (e, r) { if (e) { drawPick(e); return; } enter(r.room); });
  }
  function join(code) {
    code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 6) { err("Der Code hat 6 Zeichen."); return; }
    post(API, { a: "join", code: code }, function (e, r) {
      if (e) { if (view === "pick") { err(e); } else { drawPick(e); } return; }
      if (r.game && r.game !== o.game) { drawPick("Dieser Code gehört zu einem anderen Spiel."); return; }
      enter(r.room);
    });
  }
  function search(want) {
    searchStart = +new Date();
    var p = { a: "random", game: o.game };
    if (typeof want === "number" && want > 0) { p.want = want; }      // aus einem Hinweis: genau dieser Suche beitreten
    post(API, p, function (e, r) { if (e) { drawPick(e); return; } enter(r.room); });
  }

  function poll() {
    clearTimeout(timer);
    if (!room || busy) { timer = setTimeout(poll, 500); return; }
    busy = true;
    post(API, { a: "state", room: room, since: seq }, function (e, r, status) {
      busy = false;
      if (e) {
        if (status === 404 || status === 403) { leave(); drawPick(e); return; }
        timer = setTimeout(poll, 3000); return;
      }
      update(r);
      if (room) { timer = setTimeout(poll, d.hidden ? 5000 : (st && st.status === "done" && !(st.rematch[st.me]) ? 3000 : 1000)); }
    });
  }

  function update(r) {
    var was = st, i;
    st = r;
    if (r.status === "waiting") { drawWait(); return; }
    if (!was || was.status === "waiting" || was.room !== r.room) {
      // Spiel beginnt (oder wird nach Neuladen fortgesetzt): alle bisherigen Züge übergeben
      seq = r.seq; o.active = "online"; ended = false;
      o.start({ mode: "online", me: r.me, first: r.first, names: r.names, moves: r.moves, kind: r.kind });
    } else {
      for (i = 0; i < r.moves.length; i++) { if (r.moves[i].p !== r.me) { o.remote(r.moves[i].d); } }
      seq = Math.max(seq, r.seq);
    }
    if (o.state) { o.state(r); }
    if (r.next && r.next !== r.room) { enter(r.next); return; }   // Revanche angenommen
    drawGame();
  }

  /* ---------- Ansicht: warten ---------- */
  function drawWait() {
    if (st.kind === "random") {
      var secs = (+new Date() - (searchStart || +new Date())) / 1000;
      if (view !== "search") {
        view = "search";
        box.innerHTML = '<div class="card mp-card"><h3>Suche Gegner …</h3><p id="mpTime">0:00</p><p class="mp-note" id="mpHint">Sobald jemand anderes „Gegen Zufall“ wählt, geht es los.</p>' +
          '<div class="mp-sub"><button type="button" class="btn tonal" id="mpCancel">Abbrechen</button><button type="button" class="btn text" id="mpCpu" style="display:none">Gegen das Gerät spielen</button></div></div>';
        on("#mpCancel", cancel);
        on("#mpCpu", function () { cancel(); tab = "cpu"; startLocal("cpu"); });
      }
      q("#mpTime").innerHTML = fmt(secs);
      if (secs > 45) { q("#mpCpu").style.display = ""; q("#mpHint").innerHTML = "Gerade sucht niemand. Du kannst weiter warten oder gegen das Gerät spielen."; }
      return;
    }
    if (view === "wait") { return; }
    view = "wait";
    var url = joinUrl(st.code);
    box.innerHTML = '<div class="card mp-card"><h3>Spiel mit Code</h3><p>Dein Freund wählt „Gegen Freund → Code eingeben“ oder scannt den QR-Code:</p>' +
      '<div class="mp-code">' + esc(st.code) + '</div><span id="mpQr"></span>' +
      '<div class="mp-sub"><button type="button" class="btn tonal" id="mpCopy">Link kopieren</button><button type="button" class="btn text" id="mpCancel">Abbrechen</button></div>' +
      '<p class="mp-note">Warte auf Mitspieler …</p></div>';
    on("#mpCancel", cancel);
    on("#mpCopy", function () {
      var done = function () { q("#mpCopy").innerHTML = "Kopiert"; };
      if (w.navigator.clipboard && w.navigator.clipboard.writeText) { w.navigator.clipboard.writeText(url).then(done, function () { w.prompt("Link:", url); }); }
      else { w.prompt("Link:", url); }
    });
    withQr(function () {
      try {
        var qr = w.qrcode(0, "M"); qr.addData(url); qr.make();
        q("#mpQr").innerHTML = '<img class="mp-qr" alt="QR-Code zum Beitreten" src="' + qr.createDataURL(4, 2) + '">';
      } catch (e) {}
    });
  }
  function cancel() {
    if (room) { post(API, { a: "cancel", room: room }, function () {}); }
    leave(); drawPick();
  }

  /* ---------- Ansicht: laufendes / beendetes Spiel ---------- */
  function drawGame() {
    var me = st.me, op = 1 - me, done = st.status === "done", h, res = "", turnMe = st.turn === me && !done && st.phase !== "setup";
    var name = function (s) { return esc(st.names[s] || "?") + "</b><span>" + (st.elo[s] != null ? st.elo[s] + " Elo" : "") + "</span>"; };
    h = '<div class="mp-vs"><div class="' + (turnMe ? "on" : "") + '"><b>' + name(me) + '</div><i>gegen</i><div class="' + (!turnMe && !done ? "on" : "") + '">' +
      '<b><span class="mp-dot ' + (st.away != null && st.away > 15 ? "away" : "ok") + '"></span>' + name(op) + "</div></div>";
    if (!done) {
      h += '<p class="mp-note">' + (st.phase === "setup" ? (st.ready[me] ? "Warte, bis " + esc(st.names[op]) + " die Schiffe gesetzt hat …" : "Setze deine Schiffe.") :
        turnMe ? "Du bist dran." : esc(st.names[op]) + " ist dran …") + "</p>";
      if (st.away != null && st.away > 60) {
        h += '<p class="mp-err">' + esc(st.names[op]) + ' ist seit über einer Minute weg.</p><div class="mp-sub"><button type="button" class="btn" id="mpClaim">Sieg einfordern</button></div>';
      }
      h += '<div class="mp-sub"><button type="button" class="btn text" id="mpResign">Aufgeben</button></div>';
    } else {
      var win = st.result === String(me), lose = st.result === String(op), dl = st.delta ? st.delta[me] : null;
      res = st.result === "x" ? "Ergebnis unklar – ohne Wertung" : win ? "Gewonnen!" : lose ? "Verloren" : st.result === "d" ? "Unentschieden" : "Spiel beendet";
      if (st.reason === "aufgabe") { res += win ? " – " + esc(st.names[op]) + " hat aufgegeben" : " – aufgegeben"; }
      if (st.reason === "verlassen") { res += win ? " – Gegner hat das Spiel verlassen" : " – zu lange weg"; }
      if (st.reason === "abbruch") { res = "Spiel abgebrochen"; }
      h += '<p class="mp-res">' + res + "</p>";
      if (dl != null) { h += '<p class="' + (dl > 0 ? "mp-up" : dl < 0 ? "mp-down" : "") + '" style="margin:0 0 8px;font-weight:600">' + (dl > 0 ? "+" : dl < 0 ? "−" : "±") + Math.abs(dl) + " Elo · jetzt " + st.elo[me] + "</p>"; }
      h += '<div class="mp-sub">' + (st.reason !== "abbruch" ? '<button type="button" class="btn" id="mpRematch"' + (st.rematch[me] ? " disabled" : "") + ">" +
        (st.rematch[me] ? "Warte auf " + esc(st.names[op]) + " …" : st.rematch[op] ? "Revanche annehmen" : "Revanche") + "</button>" : "") +
        '<button type="button" class="btn tonal" id="mpNew">Neues Spiel</button></div>';
    }
    h += '<p class="mp-err" id="mpErr"></p>';
    box.innerHTML = '<div class="card mp-card">' + h + "</div>";
    view = "game";
    on("#mpResign", function () { if (w.confirm("Wirklich aufgeben?")) { post(API, { a: "resign", room: room }, function (e, r) { if (r) { update(r); } }); } });
    on("#mpClaim", function () { post(API, { a: "timeout", room: room }, function (e, r) { if (r) { update(r); } }); });
    on("#mpRematch", function () { post(API, { a: "rematch", room: room }, function (e, r) { if (r) { update(r); } }); });
    on("#mpNew", function () { leave(); drawPick(); });
  }

  function leave() {
    clearTimeout(timer); room = 0; st = null; o.active = o.active === "online" ? null : o.active;
    ss("mp." + o.game + ".room", null);
  }

  /* ---------- Schnittstelle für die Spiele ---------- */
  w.MP = {
    /* läuft gerade eine Online-Runde, Suche oder Wartezeit? (für die Hinweise in live.js) */
    busy: function () { return !!room && !(st && st.status === "done"); },
    init: function (opts) {
      o = opts; box = opts.el; ensureCss();
      box.className = (box.className ? box.className + " " : "") + "mp";
      o.level = ls("mp." + o.game + ".level") || o.level || o.levels[o.levels.length - 1][0];
      tab = ls("mp." + o.game + ".tab") || "cpu";
      if (tab !== "cpu" && tab !== "friend" && !(tab === "random" && server)) { tab = "cpu"; }
      var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), saved = ss("mp." + o.game + ".room");
      var z = /[?&]zufall=(\d+)/.exec(w.location.search);
      if (z && server && !saved) {
        // aus dem Hinweis „… sucht einen Gegner“: direkt dieser Suche beitreten
        if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
        tab = "random"; drawPick(); startLocal("cpu"); needName(function () { search(parseInt(z[1], 10)); });
      } else if (m && server) {
        if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
        tab = "friend"; drawPick(); startLocal("cpu"); needName(function () { join(m[1]); });
      } else if (saved && server && ls("lb.token")) {
        drawPick(); o.start({ mode: "cpu", level: o.level }); enter(parseInt(saved, 10));   // laufendes Spiel fortsetzen
      } else {
        o.active = tab === "friend" ? "local" : "cpu";
        drawPick(); o.start({ mode: o.active, level: o.level });
      }
      if (typeof onLeave === "function") { onLeave(function () { clearTimeout(timer); }); }   // systemtools common.js
    },
    send: function (data) {
      if (!room || !st || st.status !== "playing") { return; }
      var mySeq = seq; seq++; sending++;
      post(API, { a: "move", room: room, seq: mySeq, since: mySeq, data: JSON.stringify(data) }, function (e, r) {
        var i;
        sending--;
        if (e) { err(e + " – Spiel wird neu geladen"); var id = room; leave(); enter(id); return; }
        if (o.own) { for (i = 0; i < r.moves.length; i++) { if (r.moves[i].p === r.me) { o.own(r.moves[i].d); } } }
        seq = Math.max(seq, r.seq); st = r;
        if (o.state) { o.state(r); }
        drawGame();
      });
    },
    setup: function (fleet, cb) {
      if (!room) { return; }
      post(API, { a: "setup", room: room, data: JSON.stringify(fleet) }, function (e, r) {
        if (r) { st = r; if (o.state) { o.state(r); } drawGame(); }
        if (cb) { cb(e); }
      });
    },
    end: function (winner) {
      if (!room || ended) { return; }
      if (sending) { setTimeout(function () { w.MP.end(winner); }, 150); return; }   // erst den letzten Zug abliefern
      ended = true;
      post(API, { a: "end", room: room, winner: winner }, function (e, r) { if (r) { update(r); } });
    },
    online: function () { return !!room && !!st && st.status !== "waiting"; },
    myTurn: function () { return !!st && st.status === "playing" && st.turn === st.me && st.phase !== "setup"; },
    seat: function () { return st ? st.me : 0; },
    first: function () { return st ? st.first : 0; },
    names: function () { return st ? st.names : []; }
  };
})(window, document);
