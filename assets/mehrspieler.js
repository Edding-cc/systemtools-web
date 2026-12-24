/* edding – Mehrspieler für Zweierspiele. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js (UI.onServer).

   Vor jedem Spiel wählt man:  Gegen das Gerät (Stufe) · Gegen Zufall (online) · Gegen Freund (gleiches Gerät
   oder mit Code + QR-Code). Online-Spiele laufen über /api/mp.php, Wertung (Elo) pro Spiel am Ranglisten-Namen.

   Einbindung im Spiel:
     MP.init({
       game: "tictactoe", title: "Tic-Tac-Toe", el: document.getElementById("mp"),
       levels: [["easy", "Leicht"], ["hard", "Unschlagbar"]], level: "hard",
       start: function (cfg) {},   // neues Spiel. cfg.mode: "cpu" (cfg.level) | "local" | "online"
                                   // online: cfg.me (0/1), cfg.first (wer beginnt), cfg.names, cfg.moves (bisherige Züge [{p, d}]), cfg.emo (Ludo: Emojis)
       remote: function (d) {},    // Zug des Gegners (online)
       own: function (d) {},       // optional: eigener Zug, wie ihn der Server bestätigt hat (Schiffe: mit Ergebnis)
       state: function (st) {}     // optional: jeder neue Stand vom Server (z. B. st.ready bei Schiffe versenken)
     });
     MP.send(d)       eigenen Zug senden (nur online, nur wenn man dran ist)
     MP.end(w)        Spielende melden: Sitz des Gewinners (0/1) oder -1 für unentschieden
     MP.setup(f, cb)  Schiffe versenken: eigene Flotte an den Server (cb(fehler))
     MP.online()      true während eines Online-Spiels
     Optionen onlineOnly (nur Gegen Zufall / Code, ohne Gerät und gleiches Gerät) und simul (beide spielen gleichzeitig,
     der Server wertet jede Runde aus – Reflex-Rennen, Mathe-Duell); MP.resign() gibt auf
     MP.myTurn()      online: bin ich dran?   MP.seat() eigener Sitz   MP.first() wer begonnen hat
                     MP.origin() wer die erste Partie der Revanche-Folge begonnen hat (feste Farbe/Form)
     Töne: „Du bist dran“, wenn ein Gegner gefunden wurde oder der Gegner gezogen hat (nicht bei simul).
     MP.away()        1 gegen 1: {s: Sekunden ohne Lebenszeichen des Gegners, bg: er ist in einer anderen App, quit: darf beenden,
                      claim: darf Sieg einfordern, name} oder null;  MP.quit() beenden ohne eigene Wertung;  MP.claim() Sieg einfordern

   Lebenszeichen (Wunsch vom 17.12.2026): Jede Abfrage meldet „ich bin da“ (sichtbar jede Sekunde, im Hintergrund alle 5 s, dann mit
   bg=1). Beim Wechsel in eine andere App/einen anderen Tab geht sofort eine Meldung bg=1 raus, beim Schließen der Seite bg=0.
   Ohne Lebenszeichen seit 7 s (nach bg=1: 30 s) darf der Gegner die Partie beenden: er verliert nichts, wer weg ist, verliert Elo.
   Nach 60 s kann er wie bisher stattdessen den Sieg einfordern. Runden mit mehr als zwei Spielern bleiben wie bisher.

   Abzeichen (Wunsch vom 23.12.2026, Server api/_erfolge.php): Nach einer gewerteten Partie liefert die Abfrage mit erf=1 neue Abzeichen
   unter „erfolge“ genau einmal, gezeigt von erfolge.js (wird erst dann geladen).

   Chat (Wunsch vom 22.12.2026): in jeder Online-Runde ab Spielstart, von jedem pro Spiel einzuschalten (Browser-Speicher
   mp.<spiel>.chat, anfangs aus). Wer ihn aus hat, liest und schreibt nicht, auch nicht nachträglich; die anderen sehen das.
   Nachrichten werden nirgends gespeichert: der Server hält sie nur bis zum Abholen (höchstens 60 s) im Arbeitsspeicher, hier stehen
   sie nur in der geöffneten Seite. Bei einer Revanche bleiben sie stehen. Vollbild-Spiele (onlineduell.js) nutzen
     MP.chat.mount(el)  Chat-Feld in el zeigen (null: zurück unter die Spielernamen)
     MP.chat.show(an)   auf-/zuklappen;  MP.chat.unread() Zahl ungelesener;  MP.chat.on(fn) fn() bei jeder Änderung

   Blockierte Personen (Wunsch vom 22.12.2026, assets/blockieren.js, Server api/_block.php): „⋯“ neben jedem Namen in der Runde und im Chat.
   Der Server nennt je Sitz blk (von mir blockiert), in wartenden Runden ask (Blockierte, über die ich noch entscheiden muss) und bei der
   Suche „Gegen Zufall“ offer (Blockierte, die auch suchen). Nachrichten Blockierter sind zugeklappt, ohne Ton und ohne Zähler.

   Zuschauen (Wunsch vom 23.12.2026, assets/zuschauen.js, Server api/_zuschauen.php): per Code einer laufenden Runde, per Link
   (?zuschauen=CODE, ?zusehen=RAUM) oder „Zufällige Partie ansehen“. Der Zuschauer hat keinen Sitz: cfg.me und MP.seat() sind -1,
   cfg.watch ist true (cfg.again: Revanche derselben beiden), MP.myTurn() immer false, und senden, würfeln, setzen, beenden tun nichts. Alle Züge kommen über
   remote(d, p) bzw. move(d, p) mit p = Sitz, einer nach dem
   anderen; idle() (optional) sagt, ob das Spiel den vorigen fertig bewegt hat. Eine Revanche wird automatisch weiter angesehen.
     MP.watching()    true, solange man zuschaut
     MP.seatName(s)       Name des Sitzes s
     MP.guests        für Vollbild-Spiele: label() Text für den Knopf („Zuschauer einladen“, „2 schauen zu: …“ oder leer),
                      mount(el) zeigt das Einladen-Feld in el (null: zurück unter den Chat)

   Turniere (Wunsch vom 23.12.2026, Seite apps/turnier, Server api/_turnier.php): Eine Turnierpartie wird mit ?partie=RAUM geöffnet und wartet,
   bis beide da sind. Der Server liefert dann st.tn: {id, round, final, part: ""|"wieder"|"stechen", next: {room, game, kind}|null,
   claim: ""|"nichtda"|"weg"|"zug", left: Sekunden bis zum kampflosen Sieg, here: Gegner ist da}. Kein Beenden nach 7 s, keine Revanche.
   Für die Turnierseite: MP.seatName(el, weiter, zurück) Nickname sicherstellen, MP.qr(el, url) QR-Code,
   MP.room() Nummer des offenen Raums (0 = keiner) */
(function (w, d) {
  "use strict";
  var API = "/api/mp.php", LB = "/api/lb.php", PUBLIC = "https://edding.sytes.net";
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  var bound = false, o = null, box = null, st = null, room = 0, seq = 0, timer = 0, busy = false, ended = false, searchStart = 0, sent = 0;
  var view = "pick", tab = "cpu", sending = 0, delivered = 0, AWAY = 7;
  var zs = false, zp = { host: null, open: false }, wq = [], wqT = 0;        // zs: ich schaue nur zu; zp: Feld „Zuschauer einladen“ der Spieler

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
      else { cb((data && data.error) || (x.status === 429 ? "Zu viele Anfragen – kurz warten" : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status, data); }
    };
    x.ontimeout = function () { cb("Zeitüberschreitung", null, 0); };
    x.send(body.join("&"));
  }
  /* Lebenszeichen auch beim Verlassen der Seite: sendBeacon kommt noch an, wenn die Seite gleich eingefroren oder geschlossen wird */
  function beacon(bg) {
    if (!room || (zs ? bg : !st || st.status !== "playing")) { return; }
    var p = zs ? { a: "wleave", room: room } : { a: "state", room: room, since: 999999, bg: bg }, k, f;
    p.token = ls("lb.token") || "";
    try {
      if (w.navigator.sendBeacon && w.FormData) {
        f = new w.FormData();
        for (k in p) { if (Object.prototype.hasOwnProperty.call(p, k)) { f.append(k, String(p[k])); } }
        if (w.navigator.sendBeacon(API, f)) { return; }
      }
    } catch (e) {}
    post(API, p, function () {});
  }
  function hiddenNow() { return !!(d.hidden || d.msHidden || d.webkitHidden); }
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
    ".mp-vs b{display:block;margin:-10px 0 -10px -10px;padding:10px 0 10px 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mp-vs span{font-size:13px;opacity:.8}.mp-vs i{font-style:normal;padding:0 8px;opacity:.6}" +
    ".mp-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;vertical-align:middle}" +
    ".mp-res{font-size:20px;font-weight:700;margin:0 0 4px}.mp-err{font-size:14px;margin:2px 0}.mp-err:empty{display:none}" +
    ".mp-opt>span{display:block;font-size:13px;opacity:.75;margin:6px 0 4px}.mp-list{list-style:none;margin:8px 0;padding:0}.mp-list li{padding:6px 10px;margin:0 0 4px;border-radius:10px;border:1px solid rgba(128,128,128,.25)}" +
    ".mp-list .mp-kick{min-height:32px;padding:2px 8px;margin:-4px 0}.mp-list li.mp-free{opacity:.55;font-style:italic}.mp-plist li.on{font-weight:700;border-color:currentColor}" +
    ".mp-chat{margin:0 0 10px;border:1px solid rgba(128,128,128,.3);border-radius:12px;text-align:left}" +
    ".mp-ctog{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;width:100%;min-height:44px;padding:6px 12px;margin:0;border:0;background:none;color:inherit;font:inherit;font-size:15px;text-align:left;cursor:pointer}" +
    ".mp-cst{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;margin:0 8px;font-size:13px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".mp-cnum{font-style:normal;font-size:13px;font-weight:700;min-width:20px;line-height:20px;padding:0 6px;margin-left:8px;border-radius:10px;text-align:center;box-sizing:border-box}" +
    ".mp-car{width:8px;height:8px;margin:-4px 4px 0 0;border:solid currentColor;border-width:0 2px 2px 0;-ms-transform:rotate(45deg);transform:rotate(45deg)}.mp-chat.open .mp-car{margin-top:4px;-ms-transform:rotate(225deg);transform:rotate(225deg)}" +
    ".mp-chat.open .mp-cst{opacity:0}.mp-cbody{padding:0 12px 6px}.mp-cinfo:empty{display:none}.mp-clist{height:150px;overflow:auto;-webkit-overflow-scrolling:touch;font-size:15px;line-height:1.35;margin:0 0 8px;padding:6px 8px;border-radius:8px;background:rgba(128,128,128,.12)}" +
    ".mp-clist div{padding:3px 0;word-wrap:break-word;overflow-wrap:break-word}.mp-clist b{margin-right:6px}.mp-clist .me b{opacity:.7}.mp-clist small{display:block;font-size:12px;opacity:.75}" +
    ".mp-crow{display:-ms-flexbox;display:flex;margin:0 0 8px}.mp-crow .mp-cin{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;width:auto;margin:0 6px 0 0;font-size:16px}.mp-crow .btn{margin:0;padding:8px 14px}" +
    ".mp-chat.full{border:0;margin:0}.mp-chat.full .mp-ctog{display:none}.mp-chat.full .mp-cbody{padding:0}" +
    ".mp-vs>div{position:relative}.mp-vs .bl-dots{position:absolute;right:2px;top:50%;margin-top:-18px}.mp-vs .mp-has{padding-right:42px}.mp-has i,.mp-list i{font-style:normal;padding:0;font-weight:400;font-size:13px}" +
    ".mp-list li.mp-has{position:relative;padding-right:46px}.mp-list .bl-dots{position:absolute;right:4px;top:50%;margin-top:-18px}.mp-clist .bl-dots{height:24px;width:32px;line-height:20px;margin-right:4px}";
  function colors(c) {
    return "html.d-metro .mp-on,html.d-metro .mp-on:active{background:" + c.ac + ";border-color:" + c.ac + ";color:" + c.onac + "}" +
      ".mp-vs .on{background:" + c.acs + "}.mp-dot.ok{background:" + c.ok + ";box-shadow:0 0 8px 1px " + c.ok + "}.mp-dot.away{background:" + c.err + ";box-shadow:0 0 8px 1px " + c.err + "}.mp-err{color:" + c.err + "}" +
      ".mp-cnum{background:" + c.ac + ";color:" + c.onac + "}.mp-up{color:" + c.ok + "}.mp-down{color:" + c.err + "}.mp-code{color:" + c.link + "}";
  }
  function ensureCss() {
    if (d.getElementById("mpcss")) { return; }
    var s = d.createElement("style"); s.id = "mpcss";
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
  }

  /* QR-Code-Bibliothek und Abzeichen erst bei Bedarf laden (liegen neben dieser Datei) */
  function withQr(cb) { withFile(w.qrcode, "qrcode.js", cb); }
  function withErf(cb) { withFile(w.ERF, "erfolge.js", cb); }
  function withFile(da, name, cb) {
    if (da) { cb(); return; }
    var ss2 = d.getElementsByTagName("script"), src = "", i;
    for (i = 0; i < ss2.length; i++) { if (/mehrspieler\.js/.test(ss2[i].src)) { src = ss2[i].src.replace(/mehrspieler\.js.*$/, name); } }
    var s = d.createElement("script"); s.src = src; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }
  /* Bild mit QR-Code; ist die Bibliothek noch nicht da, erst laden und dann again() */
  function qrImg(url, alt, again) {
    if (!w.qrcode) { withQr(again); return ""; }
    try { var qr = w.qrcode(0, "M"); qr.addData(url); qr.make(); return '<img class="mp-qr" alt="' + alt + '" src="' + qr.createDataURL(4, 2) + '">'; } catch (e) { return ""; }
  }
  function drawQr(url) { var e = q("#mpQr"); if (e) { e.innerHTML = qrImg(url, "QR-Code zum Beitreten", function () { drawQr(url); }); } }
  function copyLink(b, url) {
    var done = function () { b.innerHTML = "Kopiert"; };
    if (w.navigator.clipboard && w.navigator.clipboard.writeText) { w.navigator.clipboard.writeText(url).then(done, function () { w.prompt("Link:", url); }); }
    else { w.prompt("Link:", url); }
  }
  function joinUrl(code, key) {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost" || /\.lan$/.test(h);
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "?" + (key || "raum") + "=" + code;
  }

  /* ---------- Ansicht: Auswahl ---------- */
  function seg(id, label, active) { return '<button type="button" class="btn' + (active ? " mp-on" : " tonal") + '" aria-pressed="' + !!active + '" data-t="' + id + '">' + label + "</button>"; }
  function drawPick(msg) {
    view = "pick";
    if (o.onlineOnly && !server) { box.innerHTML = '<p class="mp-note">Online spielen geht nur auf edding.sytes.net.</p>'; return; }
    var h = '<div class="mp-seg" id="mpTabs">' + (o.onlineOnly ? "" : seg("cpu", "Gegen Gerät", tab === "cpu")) +
      (server ? seg("random", "Gegen Zufall", tab === "random") : "") + seg("friend", o.onlineOnly ? "Gegen Freund (Code)" : "Gegen Freund", tab === "friend") + "</div>";
    if (tab === "cpu") {
      h += '<div class="mp-sub" id="mpLv">';
      for (var i = 0; i < o.levels.length; i++) { h += '<button type="button" class="btn' + (o.level === o.levels[i][0] && o.active === "cpu" ? " mp-on" : " tonal") + '" data-l="' + o.levels[i][0] + '">' + esc(o.levels[i][1]) + "</button>"; }
      h += "</div>";
    } else if (tab === "random") {
      h += '<p class="mp-note">Ein zufälliger Gegner, der gerade auch sucht. Gewertet mit Elo-Punkten.</p><div class="mp-sub"><button type="button" class="btn" id="mpSearch">Gegner suchen</button></div>' + (o.group && w.OFFEN ? '<div id="mpOffen"></div>' : "");
    } else {
      if (o.group) {
        var fill = ls("mp." + o.game + ".fill") || "cpu", hum = +(ls("mp." + o.game + ".local") || 2), k;
        h += '<div class="mp-opt"><span>Spieler am selben Gerät</span><div class="mp-sub" id="mpHum">';
        for (k = 2; k <= o.group; k++) { h += '<button type="button" class="btn' + (hum === k ? " mp-on" : " tonal") + '" data-h="' + k + '">' + k + "</button>"; }
        h += '</div><span>Freie Plätze (bis ' + o.group + ')</span><div class="mp-sub" id="mpFill">' +
          '<button type="button" class="btn' + (fill === "none" ? " mp-on" : " tonal") + '" data-f="none">leer lassen</button>' +
          '<button type="button" class="btn' + (fill === "cpu" ? " mp-on" : " tonal") + '" data-f="cpu">Computer spielt mit</button></div></div>';
      }
      h += '<div class="mp-sub">' + (o.onlineOnly ? "" : '<button type="button" class="btn' + (o.active === "local" ? " mp-on" : " tonal") + '" id="mpLocal">Gleiches Gerät</button>') +
        (server ? '<button type="button" class="btn tonal" id="mpCreate">Code erstellen</button><button type="button" class="btn tonal" id="mpJoinShow">Code eingeben</button>' : "") + "</div>" +
        '<div id="mpJoin" style="display:none"><input type="text" class="mp-in" id="mpCode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" aria-label="Spielcode">' +
        '<button type="button" class="btn" id="mpJoinGo">Beitreten</button></div>';
    }
    if (server && tab !== "cpu") { h += '<div class="mp-sub"><button type="button" class="btn text" id="mpWatch">Zufällige Partie ansehen</button></div>'; }
    h += '<p class="mp-err" id="mpErr" role="status">' + esc(msg || "") + "</p>";
    box.innerHTML = h;
    on("#mpWatch", function () { needName(function () { watch({ game: o.game }); }); });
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
    if (q("#mpHum")) {
      q("#mpHum").onclick = function (e) { var b = e.target || e.srcElement, v = b && b.getAttribute && b.getAttribute("data-h"); if (v) { ls("mp." + o.game + ".local", v); startLocal("local"); } };
      q("#mpFill").onclick = function (e) { var b = e.target || e.srcElement, v = b && b.getAttribute && b.getAttribute("data-f"); if (v) { ls("mp." + o.game + ".fill", v); if (o.active === "local") { startLocal("local"); } else { drawPick(); } } };
    }
    on("#mpSearch", function () { ready(function () { search(); }); });
    if (q("#mpOffen")) { w.OFFEN.liste(q("#mpOffen"), o.game, offenJoin); }
    on("#mpCreate", function () { ready(create); });
    on("#mpJoinShow", function () { q("#mpJoin").style.display = ""; q("#mpCode").focus(); });
    on("#mpJoinGo", function () { needName(function () { join(q("#mpCode").value); }); });
    if (q("#mpCode")) { q("#mpCode").onkeydown = function (e) { e = e || w.event; if (e.stopPropagation) { e.stopPropagation(); } if (e.keyCode === 13) { needName(function () { join(q("#mpCode").value); }); } }; }
  }
  var again = false, zsErr = "";                                       // bleibt beim Zuschauen stehen, obwohl die Karte immer neu geschrieben wird
  function err(m) { var e = q("#mpErr"); zsErr = m; if (e) { e.innerHTML = esc(m); } }

  function groupOpts() { return { humans: +(ls("mp." + o.game + ".local") || 2), fill: ls("mp." + o.game + ".fill") || "cpu", max: o.group || 2 }; }
  function startLocal(mode) {
    leave(); o.active = mode; drawPick();
    var c = { mode: mode, level: o.level };
    if (o.group && mode === "local") { var g = groupOpts(); c.humans = g.humans; c.fill = g.fill; c.max = g.max; }
    o.start(c);
  }

  /* ---------- Nickname sicherstellen (wie in den Ranglisten) ---------- */
  function needName(next, back) {
    if (ls("lb.token")) { next(); return; }
    post(LB, { a: "me" }, function (e, r) {
      if (r && r.token) { ls("lb.token", r.token); ls("lb.name", r.name); next(); return; }
      view = "name";
      box.innerHTML = '<div class="card mp-card"><h3>Nickname für Online-Spiele</h3><p>Unter diesem Namen spielst du online und erscheinst in der Wertung. Er gilt auch für die Ranglisten.</p>' +
        '<input type="text" id="mpName" maxlength="15" autocomplete="nickname" placeholder="Nickname" style="margin:0 0 8px">' +
        '<div class="mp-sub"><button type="button" class="btn" id="mpNameGo">Festlegen</button><button type="button" class="btn text" id="mpBack">Zurück</button></div>' +
        '<p class="mp-note" style="margin-top:6px">Schon einen Nickname auf einem anderen Gerät? Dort unter Einstellungen → Rangliste einen Code erzeugen und hier eingeben:</p>' +
        '<input type="text" class="mp-in" id="mpLink" maxlength="9" placeholder="Code" autocomplete="off"><button type="button" class="btn tonal" id="mpLinkGo">Übernehmen</button>' +
        '<p class="mp-err" id="mpErr"></p></div>';
      on("#mpBack", back || function () { drawPick(); });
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

  /* Vor der ersten Online-Partie einmal sagen, dass andere zuschauen können (beim Beitreten per Code fragt join danach) */
  function ready(next) { needName(function () { if (w.ZS) { w.ZS.intro(next); } else { next(); } }); }

  /* ---------- Chat ---------- */
  var ch = { el: null, host: null, room: 0, id: 0, list: [], on: null, open: false, unread: 0, fn: null, wait: false };
  function chatOn() { return ls("mp." + o.game + ".chat") === "1"; }
  function chatDetach() { if (ch.el && ch.el.parentNode) { ch.el.parentNode.removeChild(ch.el); } }
  function chatReset(id) { chatDetach(); ch.el = null; ch.room = id; ch.id = 0; ch.list = []; ch.on = null; ch.open = false; ch.unread = 0; ch.wait = false; }
  function chatParams(p) { p.chaton = chatOn() ? 1 : 0; p.chat = ch.id; return p; }
  /* die anderen Menschen der Runde (Sitze) */
  function chatOthers() {
    var a = [], i;
    if (st) { for (i = 0; i < st.names.length; i++) { if (i !== st.me && st.names[i] != null && !(st.bots && st.bots[i])) { a.push(i); } } }
    return a;
  }
  function chatNames(seats) {
    var a = [], i;
    for (i = 0; i < seats.length; i++) { a.push(esc(st.names[seats[i]] || "?")); }
    return a.length > 1 ? a.slice(0, -1).join(", ") + " und " + a[a.length - 1] : a[0] || "";
  }
  /* ---------- Blockierte Personen ---------- */
  var frage = null, frageKey = "", nein = [];             // offene Frage über der Seite; nein = in dieser Suche abgelehnte Namen
  function blocked(s) { return !!(st && st.blk && st.blk[s]); }
  function dots(s) { return w.BL && st.blk && st.pids && s !== st.me && st.pids[s] != null ? w.BL.btn("data-bl", s, st.names[s] || "?") : ""; }
  function blTag(s) { return blocked(s) ? " <i>(blockiert)</i>" : ""; }
  function blToggle(s) {
    var id = st.pids[s], my = room;
    w.BL.toggle(id, st.names[s] || "?", blocked(s), function (an) {
      if (!st || room !== my || !st.pids) { return; }
      for (var i = 0; i < st.pids.length; i++) { if (st.pids[i] === id) { st.blk[i] = an; } }
      if (st.status === "waiting") { drawWait(); if (!busy) { poll(); } } else { drawGame(); }
    });
  }
  function blClick(e) {
    var t = e ? e.target : w.event.srcElement;
    if (t && t.getAttribute && t.getAttribute("data-bl") != null) { blToggle(+t.getAttribute("data-bl")); }
  }
  function frageZu() { if (frage) { frage.close(); } frage = null; frageKey = ""; }
  /* Fragen des Servers während des Wartens: genau ein Fenster, verschwindet von selbst, wenn sie sich erledigt hat */
  function fragen(r) {
    var x = null, i, key, my = room;
    if (w.BL && r.status === "waiting") {
      if (r.ask && r.ask.length) { x = r.ask[0]; key = "a" + x.id; }
      else if (r.offer) { for (i = 0; i < r.offer.length && !x; i++) { if (nein.indexOf(r.offer[i].name) < 0) { x = r.offer[i]; key = "o" + x.id; } } }
    }
    if (!x) { frageZu(); return; }
    if (key === frageKey) { return; }
    frageZu(); frageKey = key;
    function reply(p, after) { post(API, p, function (e, z) { if (room !== my) { return; } frageKey = ""; if (e) { err(e); return; } after(z); }); }
    if (r.offer) {
      frage = w.BL.ask({ title: x.name + " ist blockiert", text: x.name + " sucht auch gerade einen Gegner. Wirklich gegen " + x.name + " spielen?", yes: "Spielen", no: "Nein, weiter suchen", done: function (y) {
        frage = null;
        if (!y) { nein.push(x.name); frageKey = ""; return; }
        reply({ a: "random", game: o.game, want: x.id, ok: 1, room: my }, function (z) { if (z.room !== my) { enter(z.room); } });
      } });
    } else if (r.me === 0) {
      frage = w.BL.ask({ title: x.name + " ist blockiert", text: x.name + " möchte deiner Runde beitreten. Wirklich zusammen spielen?", yes: "Zulassen", no: "Nein", done: function (y) {
        frage = null; reply({ a: y ? "allow" : "deny", room: my, who: x.id }, update);
      } });
    } else {
      frage = w.BL.ask({ title: x.name + " ist blockiert", text: x.name + " ist auch in dieser Runde. Möchtest du bleiben?", yes: "Bleiben", no: "Runde verlassen", done: function (y) {
        frage = null;
        if (y) { reply({ a: "allow", room: my, who: x.id }, update); } else { post(API, { a: "leave", room: my }, function () {}); leave(); drawPick(); }
      } });
    }
  }
  function chatStop(e) { e = e || w.event; if (e.stopPropagation) { e.stopPropagation(); } return e; }   // Tasten der Spiele (Leertaste = würfeln) nicht auslösen
  function chatBuild() {
    var e = d.createElement("div"); e.className = "mp-chat";
    e.innerHTML = '<button type="button" class="mp-ctog" aria-expanded="false"><b>Chat</b><i class="mp-cnum" style="display:none"></i><span class="mp-cst"></span><i class="mp-car" aria-hidden="true"></i></button>' +
      '<div class="mp-cbody" style="display:none"><p class="mp-note mp-cinfo"></p>' +
      '<div class="mp-con"><div class="mp-clist" role="log" aria-live="polite" tabindex="0" aria-label="Nachrichten"></div>' +
      '<div class="mp-crow"><input type="text" class="mp-cin" maxlength="300" autocomplete="off" placeholder="Nachricht" aria-label="Nachricht"><button type="button" class="btn mp-csend">Senden</button></div>' +
      '<p class="mp-err mp-cerr" role="status"></p></div>' +
      '<div class="mp-sub"><button type="button" class="btn tonal mp-csw"></button></div></div>';
    ch.el = e;
    cq(".mp-ctog").onclick = function () { chatShow(!ch.open); };
    cq(".mp-csw").onclick = function () {
      var an = !chatOn();
      ls("mp." + o.game + ".chat", an ? "1" : null);
      if (!an) { ch.list = []; ch.unread = 0; cq(".mp-cin").value = ""; }
      chatDraw(); chatLayout();
      if (!busy) { poll(); }                       // Schalter sofort melden
      if (an) { try { cq(".mp-cin").focus(); } catch (x) {} }
    };
    cq(".mp-csend").onclick = chatSend;
    cq(".mp-clist").onclick = function (e) {
      var t = e ? e.target : w.event.srcElement, k = t && t.getAttribute && t.getAttribute("data-auf");
      if (k != null) { ch.list[+k].auf = !ch.list[+k].auf; chatDraw(); } else { blClick(e); }
    };
    var i = cq(".mp-cin");
    i.onkeydown = function (ev) { ev = chatStop(ev); if (ev.keyCode === 13) { if (ev.preventDefault) { ev.preventDefault(); } chatSend(); } };
    i.onkeyup = i.onkeypress = function (ev) { chatStop(ev); };
  }
  function cq(sel) { return ch.el.querySelector(sel); }
  function chatLayout() {   // Spielfelder im Vollbild neu einpassen
    try { var ev = d.createEvent("Event"); ev.initEvent("resize", true, false); w.dispatchEvent(ev); } catch (e) {}
  }
  function chatShow(an) {
    ch.open = an; if (an) { ch.unread = 0; }
    chatDraw(); chatLayout();
    if (an && ch.el) { chatBottom(); }
  }
  function chatBottom() { var l = cq(".mp-clist"); l.scrollTop = l.scrollHeight; }
  /* Feld in die Karte unter die Spielernamen setzen (oder in das Vollbild-Spiel) und Beschriftungen auffrischen */
  function chatPlace() {
    var slot = ch.host || q("#mpSlot"), others = chatOthers();
    if (!slot) { return; }
    if (!ch.el) { chatBuild(); }
    if (ch.el.parentNode !== slot) { chatDetach(); slot.appendChild(ch.el); chatBottom(); }
    ch.el.style.display = zs || (others.length && ch.on) ? "" : "none";   // ch.on fehlt: Server ohne Chat (Update noch nicht eingespielt)
    chatDraw();
  }
  function setHtml(e, h) { if (e._h !== h) { e._h = h; e.innerHTML = h; } }
  function chatDraw() {
    if (!ch.el || !st) { return; }
    var an = zs ? !!ch.on : chatOn(), off = [], onn = [], others = chatOthers(), i, h = "", m, s, l;
    for (i = 0; i < others.length; i++) { if (ch.on && ch.on.indexOf(others[i]) >= 0) { onn.push(others[i]); } else if (ch.on) { off.push(others[i]); } }
    s = (off.length ? chatNames(off) + (off.length > 1 ? " haben" : " hat") + " den Chat aus" : "");
    var t = onn.length ? chatNames(onn) + (onn.length > 1 ? " haben" : " hat") + " den Chat an" : "";
    setHtml(cq(".mp-cst"), zs ? (an ? "zum Mitlesen" : "für Zuschauer nicht sichtbar") : an ? (s || t) : "bei dir aus" + (t ? " · " + t : ""));
    cq(".mp-ctog").setAttribute("aria-expanded", ch.open ? "true" : "false");
    ch.el.className = "mp-chat" + (ch.open ? " open" : "") + (ch.host ? " full" : "");
    cq(".mp-cbody").style.display = ch.open ? "" : "none";
    cq(".mp-cnum").style.display = ch.unread ? "" : "none"; setHtml(cq(".mp-cnum"), String(ch.unread));
    setHtml(cq(".mp-cinfo"), zs ? (an ? "" : "Den Chat siehst du nur, wenn ihn alle Mitspieler für Zuschauer freigegeben haben.") : an ? (st.zuchat ? "Zuschauer lesen gerade mit. " : "") + (s ? s + " und " + (off.length > 1 ? "bekommen" : "bekommt") + " deine Nachrichten nicht, auch nicht später." : t ? t + "." : "") :
      "Solange der Chat bei dir aus ist, kannst du weder lesen noch schreiben." + (s || t ? " " + [t, s].join(t && s ? ", " : "") + "." : ""));
    cq(".mp-con").style.display = an ? "" : "none";
    cq(".mp-crow").style.display = cq(".mp-csw").style.display = zs ? "none" : "";
    setHtml(cq(".mp-csw"), an ? "Chat ausschalten" : "Chat für " + esc(o.title || "dieses Spiel") + " einschalten");
    cq(".mp-csw").className = "btn mp-csw " + (an ? "text" : "tonal");
    for (i = 0; i < ch.list.length; i++) {
      m = ch.list[i];
      if (!m.me && blocked(m.s) && !m.auf) { h += '<div><button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="false">Nachricht von ' + m.name + " (blockiert) – anzeigen</button></div>"; continue; }
      h += '<div class="' + (m.me ? "me" : "") + '"><b>' + m.name + "</b>" + (m.me ? "" : dots(m.s)) + esc(m.x) + (!m.me && blocked(m.s) ? ' <button type="button" class="bl-show" data-auf="' + i + '" aria-expanded="true">zuklappen</button>' : "") + (m.miss && m.miss.length ? "<small>" + m.missName + (m.miss.length > 1 ? " haben" : " hat") + " das nicht bekommen</small>" : "") + "</div>";
    }
    l = cq(".mp-clist");
    if (l._h !== (h || "-")) {
      var end = l.scrollTop + l.clientHeight >= l.scrollHeight - 30;
      l._h = h || "-"; l.innerHTML = h || '<p class="mp-note">' + (zs ? "Hier steht, was die Spieler ab jetzt schreiben." : "Noch keine Nachrichten. Sie werden nicht gespeichert und sind nach dem Neuladen der Seite weg.") + "</p>";
      if (end) { chatBottom(); }
    }
    if (ch.fn) { ch.fn(); }
  }
  function chatMiss(m, seats) {
    for (var i = 0; i < seats.length; i++) { if (m.miss.indexOf(seats[i]) < 0) { m.miss.push(seats[i]); } }
    m.missName = chatNames(m.miss);
  }
  /* Chat-Teil einer Server-Antwort */
  function chatTake(r) {
    var c = r.chat;
    if (zs && !c && ch.on) { ch.on = null; ch.list = []; ch.unread = 0; }      // nicht mehr freigegeben
    if (!c || r.status === "waiting") { return; }
    var i, k, neu = 0;
    ch.on = c.on;
    for (i = 0; i < c.m.length; i++) {
      if (c.m[i].id <= ch.id) { continue; }
      ch.id = c.m[i].id;
      if (!zs && !chatOn()) { continue; }
      ch.list.push({ id: c.m[i].id, s: c.m[i].s, name: esc(r.names[c.m[i].s] || "?"), x: c.m[i].x });
      if (!(r.blk && r.blk[c.m[i].s])) { neu++; }
    }
    for (i = 0; i < c.lost.length; i++) { for (k = 0; k < ch.list.length; k++) { if (ch.list[k].me && ch.list[k].id === c.lost[i].id) { chatMiss(ch.list[k], c.lost[i].to); } } }
    if (ch.list.length > 200) { ch.list = ch.list.slice(-200); }
    if (neu) {
      if (!ch.open) { ch.unread += neu; }
      try { if (!zs && typeof SND !== "undefined") { SND.play("plop"); } } catch (e) {}
    }
    chatDraw();
  }
  function chatSend() {
    var i = cq(".mp-cin"), t = String(i.value || "").replace(/^\s+|\s+$/g, ""), my = room;
    if (!t || ch.wait || !room) { return; }
    ch.wait = true; cq(".mp-csend").disabled = true; setHtml(cq(".mp-cerr"), "");
    post(API, chatParams({ a: "chat", room: room, since: 999999, txt: t }), function (e, r) {
      ch.wait = false;
      if (!ch.el) { return; }
      cq(".mp-csend").disabled = false;
      if (e) { setHtml(cq(".mp-cerr"), esc(e)); return; }
      if (ch.room !== my && ch.room !== r.next) { return; }      // inzwischen in einer anderen Runde
      if (String(i.value || "").replace(/^\s+|\s+$/g, "") === t) { i.value = ""; }
      var m = { id: r.sent.id, name: "Du", x: r.sent.x, me: true, miss: [] }, o2 = chatOthers(), k, miss = [];
      for (k = 0; k < o2.length; k++) { if (r.sent.to.indexOf(o2[k]) < 0) { miss.push(o2[k]); } }
      chatMiss(m, miss);
      chatTake(r);
      ch.list.push(m); chatDraw(); chatBottom();
    });
  }
  /* Karte des laufenden Spiels: Kopf und Rest werden bei jeder Abfrage neu geschrieben, das Chat-Feld dazwischen bleibt stehen
     (sonst verlöre man beim Tippen jede Sekunde den Cursor) */
  function drawCard(head, rest) {
    if (!q("#mpSlot")) {
      if (!ch.host) { chatDetach(); }
      box.innerHTML = '<div class="card mp-card"><div id="mpHead"></div><div id="mpSlot"></div><div id="mpZs"></div><div id="mpRest"></div></div>';
    }
    setHtml(q("#mpHead"), head); q("#mpHead").onclick = blClick; q("#mpRest").innerHTML = rest;
    chatPlace(); zsPlace();
  }

  /* ---------- Zuschauen ---------- */
  /* Bei den Spielern: wer zuschaut und das Feld zum Einladen (Code, Link, QR) */
  function zsLabel() { return zs || !st || !w.ZS ? "" : st.zu && st.zu.length ? w.ZS.list(st.zu) : st.zuan && st.status === "playing" ? "Zuschauer einladen" : ""; }
  function zsPlace() {
    var el = zp.host || q("#mpZs"), h = "", an = st && st.zuan && st.status === "playing" && st.code, url;
    if (!el) { return; }
    if (zsLabel()) {
      if (st.zu.length) { h += '<p class="mp-note">' + esc(w.ZS.list(st.zu)) + "</p>"; }
      if (an && !zp.host) { h += '<div class="mp-sub"><button type="button" class="btn text" data-zs="auf" aria-expanded="' + zp.open + '">Zuschauer einladen</button></div>'; }
      if (an && (zp.open || zp.host)) {
        url = joinUrl(st.code, "zuschauen");
        h += '<p>Zum Zuschauen den Code eingeben oder den QR-Code scannen:</p><div class="mp-code">' + esc(st.code) + "</div>" + qrImg(url, "QR-Code zum Zuschauen", zsPlace) +
          '<div class="mp-sub"><button type="button" class="btn tonal" data-zs="link">Link kopieren</button></div>';
      }
    }
    setHtml(el, h);
    el.onclick = function (e) {
      var b = e ? e.target : w.event.srcElement, z = b && b.getAttribute && b.getAttribute("data-zs");
      if (z === "auf") { zp.open = !zp.open; zsPlace(); b = el.querySelector("[data-zs=auf]"); if (b) { b.focus(); } }
      else if (z === "link") { copyLink(b, url); }
    };
  }
  /* p: {code} | {room} | {game, not} = zufällige Runde dieses Spiels */
  function watch(p, ok) {
    post(API, { a: "watch", code: p.code, room: p.room, game: p.game, not: p.not, ok: ok ? 1 : null }, function (e, r, status, x) {
      if (x && x.blocked && w.BL) {
        w.BL.ask({ title: w.BL.names(x.blocked) + (x.blocked.length > 1 ? " sind" : " ist") + " blockiert", text: "Wirklich zuschauen?", yes: "Zuschauen", no: "Nein", done: function (y) { if (y) { watch(p, true); } } });
        return;
      }
      if (e) { if (view === "pick" || view === "game") { err(e); } else { drawPick(e); } return; }
      if (r.game !== o.game) { drawPick("Dieser Code gehört zu einem anderen Spiel."); return; }
      if (room) { leave(); }
      enter(r.room, false, !r.own);
    });
  }
  function askWatch(code, x) {
    var n = x.names;
    if (x.game !== o.game) { drawPick("Dieser Code gehört zu einem anderen Spiel."); return; }
    w.BL.ask({ title: (n.length === 2 ? n.join(" gegen ") : "Die Runde mit " + w.BL.names(n)) + " läuft gerade", text: "Möchtest du zuschauen?", yes: "Zuschauen", no: "Nein", done: function (y) { if (y) { watch({ code: code }); } } });
  }
  function drawWatch() {
    var done = st.status === "done", h, head, i, l, turn = !done && !o.simul && st.phase !== "setup" ? st.turn : -1, r = st.result;
    if (st.group) {
      head = '<ul class="mp-list mp-plist">';
      for (i = 0; i < st.seats; i++) {
        head += '<li class="' + (turn === i ? "on" : "") + '">' + (st.bots[i] ? "" : '<span class="mp-dot ' + (st.aways[i] != null && st.aways[i] > 15 ? "away" : "ok") + '"></span>') + seatName(i) + blTag(i) + "</li>";
      }
      head += "</ul>";
    } else {
      l = [];
      for (i = 0; i < 2; i++) { l.push('<div class="' + (turn === i ? "on" : "") + '"><b>' + esc(st.names[i] || "?") + "</b><span>" + (st.elo[i] != null ? st.elo[i] + " Elo" : "") + "</span>" + blTag(i) + "</div>"); }
      head = '<div class="mp-vs">' + l.join("<i>gegen</i>") + "</div>";
    }
    h = '<p class="mp-note">Du schaust zu' + (st.zun > 1 ? " (" + st.zun + " Zuschauer)" : "") + "." + (done ? "" : o.simul ? " Beide spielen gleichzeitig." : st.phase === "setup" ? " Die Schiffe werden noch gesetzt." : " " + seatName(st.turn) + " ist dran …") + "</p>";
    if (done) {
      h += '<p class="mp-res">' + (st.reason === "abbruch" ? "Spiel abgebrochen" : r === "d" ? "Unentschieden" : r === "0" || r === "1" || r === "2" || r === "3" ?
        seatName(+r) + " gewinnt" + (st.group ? "" : st.reason === "aufgabe" ? " – " + seatName(1 - r) + " hat aufgegeben" : st.reason === "verlassen" ? " – " + seatName(1 - r) + " hat das Spiel verlassen" : "") : "Spiel beendet") + "</p>" +
        (st.group || st.reason === "abbruch" ? "" : '<p class="mp-note">Spielen sie eine Revanche, geht es hier automatisch weiter.</p>');
    }
    drawCard(head, h + '<div class="mp-sub">' + (done ? '<button type="button" class="btn" id="mpWNext">Nächste zufällige Partie</button>' : "") + '<button type="button" class="btn text" id="mpWEnd">Zuschauen beenden</button></div><p class="mp-err" id="mpErr" role="status">' + esc(zsErr) + "</p>");
    view = "game";
    on("#mpWNext", function () { zsErr = ""; watch({ game: o.game, not: room }); });
    on("#mpWEnd", function () { startLocal("cpu"); });
  }

  /* ---------- Online: Raum anlegen, beitreten, suchen ---------- */
  function enter(id, same, guest) {
    zs = !!guest; zsErr = ""; again = !!same;
    wq = []; clearTimeout(wqT); wqT = 0;
    if (same) { ch.room = id; } else if (id !== ch.room) { chatReset(id); }
    room = id; seq = 0; st = null; ended = false; sent = 0; delivered = 0;
    ss("mp." + o.game + (zs ? ".watch" : ".room"), String(id));
    poll();
  }
  function create() {
    var p = { a: "create", game: o.game };
    if (o.group) { p.seats = o.group; p.fill = groupOpts().fill; }
    post(API, p, function (e, r) { if (e) { drawPick(e); return; } enter(r.room); });
  }
  /* aus „Offene Runden“ (offen.js), nur Runden für 3 bis 4 */
  function offenJoin(id) { ready(function () { post(API, { a: "join", offen: id }, function (e, r) { if (e) { drawPick(e); return; } enter(r.room); }); }); }
  function join(code, ok, asked) {
    code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 6) { err("Der Code hat 6 Zeichen."); return; }
    post(API, { a: "join", code: code, ok: ok ? 1 : null, zs: w.ZS && !asked ? 1 : null }, function (e, r, status, x) {
      if (x && x.intro) { w.ZS.intro(function () { join(code, ok, true); }); return; }
      if (x && x.watch && w.BL) { askWatch(code, x); return; }
      if (x && x.blocked && w.BL) { w.BL.join(x.blocked, function (y) { if (y) { join(code, true, asked); } }); return; }
      if (e) { if (view === "pick") { err(e); } else { drawPick(e); } return; }
      if (r.game && r.game !== o.game) { drawPick("Dieser Code gehört zu einem anderen Spiel."); return; }
      enter(r.room);
    });
  }
  function search(want) {
    searchStart = +new Date(); nein = [];
    var p = { a: "random", game: o.game };
    if (typeof want === "number" && want > 0) { p.want = want; }      // aus einem Hinweis: genau dieser Suche beitreten
    post(API, p, function (e, r) { if (e) { drawPick(e); return; } enter(r.room); });
  }

  /* Sucht dort noch jemand? Im Zweifel ja, dann sucht man eben selbst */
  function nochOffen(id, cb) {
    var x = new XMLHttpRequest();
    x.open("GET", "/api/da.php?s=1&_=" + (+new Date()), true);
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null, i, ja = false;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (!r || !r.search) { cb(true); return; }
      for (i = 0; i < r.search.length; i++) { if (r.search[i].id === id) { ja = true; } }
      cb(ja);
    };
    x.send();
  }
  function drawVorbei() {
    view = "vorbei";
    box.innerHTML = '<div class="card mp-card"><h3>Diese Suche ist schon vorbei</h3><p>Jemand anderes war schneller, oder die Suche wurde beendet. Du kannst selbst einen Gegner suchen.</p>' +
      '<div class="mp-sub"><button type="button" class="btn" id="mpAgain">Selbst suchen</button><button type="button" class="btn text" id="mpNo">Schließen</button></div></div>';
    on("#mpAgain", function () { search(); });
    on("#mpNo", function () { drawPick(); });
  }

  function stateParams(since) { return zs ? { a: "wstate", room: room, since: since, chat: ch.id } : chatParams({ a: "state", room: room, since: since, bg: hiddenNow() ? 1 : 0, erf: hiddenNow() ? null : 1 }); }
  function poll() {
    clearTimeout(timer);
    if (!room || busy) { timer = setTimeout(poll, 500); return; }
    busy = true;
    var since = o.move ? delivered : seq, my = room;
    post(API, stateParams(since), function (e, r, status) {
      busy = false;
      r && (r._since = since);
      if (r && r.erfolge && r.erfolge.neu.length) { withErf(function () { w.ERF.show(r.erfolge); }); }   // kommt nur einmal, darum auch nach dem Verlassen
      if (room !== my) { if (room) { poll(); } return; }                      // inzwischen verlassen oder in einer anderen Runde
      if (r && r.own) { enter(r.room); return; }                              // auf einem anderen Gerät selbst Mitspieler
      if (e) {
        if (zs && (status === 404 || status === 403 || status === 409)) { startLocal("cpu"); err(e); return; }
        if (status === 404 || status === 403) { leave(); drawPick(e); return; }
        timer = setTimeout(poll, 3000); return;
      }
      chatTake(r);
      update(r);
      if (room) { timer = setTimeout(poll, hiddenNow() ? 5000 : zs ? 2000 : (st && st.status === "done" && !(st.rematch[st.me]) ? 3000 : 1000)); }
    });
  }

  // Ton (Paket 6, SND aus common.js): „Du bist dran“, kurz nach dem Zug-Ton des Spiels
  function dran() { setTimeout(function () { try { if (typeof SND !== "undefined") { SND.play("dran"); } } catch (e) {} }, 400); }
  function update(r) {
    var was = st, i;
    st = r;
    fragen(r);
    if (r.status === "waiting") { drawWait(); return; }
    if (r.tn && r.status === "done" && !r.seq && (!was || was.status === "waiting")) { drawGame(); return; }   // Turnierpartie, die nie begonnen hat
    if (r.status === "playing" && was && was.room === r.room &&
        (was.status === "waiting" || (!o.simul && was.status === "playing" && was.turn !== was.me && r.turn === r.me))) { dran(); }   // Gegner gefunden / Gegner hat gezogen
    if (!was || was.status === "waiting" || was.room !== r.room) {
      // Spiel beginnt (oder wird nach Neuladen fortgesetzt): alle bisherigen Züge übergeben
      if (o.move && r._since) {          // Züge fehlen in dieser Antwort: einmal vollständig holen
        busy = true;
        post(API, stateParams(0), function (e2, r2) { busy = false; if (r2) { r2._since = 0; st = was; update(r2); } });
        return;
      }
      seq = r.seq; delivered = r.moves.length; o.active = "online"; ended = false;
      o.start({ mode: "online", me: r.me, first: r.first, names: r.names, moves: r.moves, kind: r.kind, seats: r.seats, bots: r.bots, group: r.group, room: r.room, emo: r.emo, watch: zs, again: again });
    } else if (o.move) {
      deliver(r);
    } else {
      for (i = 0; i < r.moves.length; i++) { if (zs) { wq.push(r.moves[i]); } else if (r.moves[i].p !== r.me) { o.remote(r.moves[i].d, r.moves[i].p); } }
      seq = Math.max(seq, r.seq);
      if (zs) { pump(); }
    }
    if (o.state) { o.state(r); }
    if (r.next && r.next !== r.room) { enter(r.next, true, zs); return; }   // Revanche angenommen
    if (zs && r.status === "done") { ss("mp." + o.game + ".watch", null); }     // nach dem Ende nicht wieder aufrufen
    drawGame();
    if (r.zufrage && w.ZS && !(o.simul && r.status !== "done")) { w.ZS.askChat(r.zu); }   // bei Spielen auf Zeit erst nach der Partie
  }

  /* Spiele mit o.move bekommen jeden Zug genau einmal in Reihenfolge, auch die eigenen und die des Computers */
  function deliver(r) {
    var base = r._since || 0, i;
    for (i = 0; i < r.moves.length; i++) {
      if (base + i < delivered) { continue; }
      delivered = base + i + 1;
      if (zs) { wq.push(r.moves[i]); } else { o.move(r.moves[i].d, r.moves[i].p); }
    }
    seq = Math.max(seq, r.seq);
    if (zs) { pump(); }
  }
  /* Beim Zuschauen kommen oft mehrere Züge auf einmal: nacheinander zeigen, und erst wenn das Spiel fertig bewegt hat (o.idle).
     Bei großem Rückstand (Seite lag im Hintergrund) ohne Pause */
  function pump() {
    var m;
    if (wqT || !zs || !wq.length) { return; }
    if (!o.idle || o.idle()) { m = wq.shift(); if (o.move) { o.move(m.d, m.p); } else { o.remote(m.d, m.p); } }
    if (wq.length) { wqT = setTimeout(function () { wqT = 0; pump(); }, wq.length > 6 ? 0 : 500); }
  }
  /* Wer steuert die Computer-Plätze? Der erste anwesende Mensch der Runde */
  function controller() {
    if (!st || !st.bots || zs) { return false; }
    for (var i = 0; i < st.seats; i++) {
      if (st.bots[i] || st.names[i] == null) { continue; }
      if (i === st.me) { return true; }
      if (st.aways[i] != null && st.aways[i] < 20) { return false; }
    }
    return false;
  }
  function seatName(s) { return st.bots && st.bots[s] ? (st.names[s] ? esc(st.names[s]) + " (Computer)" : "Computer") : esc(st.names[s] || "?"); }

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
    if (st.tn) { drawTnWait(); return; }
    if (st.kind === "abend") {                             // Spieleabend (abend.js): beide kommen von selbst hierher
      if (view !== "abend") { view = "abend"; box.innerHTML = '<div class="card mp-card"><h3>Gleich geht es los</h3><p>Warte auf ' + esc(st.names[1 - st.me]) + " …</p></div>"; }
      return;
    }
    if (st.group || st.kind === "group") { drawLobby(); return; }
    if (st.me > 0) {                                      // der Gastgeber muss noch zustimmen
      if (view !== "wait1") {
        view = "wait1";
        box.innerHTML = '<div class="card mp-card"><h3>Spiel mit Code</h3><p>Warte auf ' + esc(st.names[0]) + ' …</p><div class="mp-sub"><button type="button" class="btn text" id="mpCancel">Abbrechen</button></div></div>';
        on("#mpCancel", cancel);
      }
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
    on("#mpCopy", function () { copyLink(this, url); });
    drawQr(url);
  }
  /* ---------- Turnierpartien ---------- */
  function tnTitle() { return "Turnier · " + esc(st.tn.round) + (st.tn.part === "stechen" ? " · Stechen" : st.tn.part === "wieder" ? " · Wiederholung" : ""); }
  function tnGo(url) { ss("mp." + o.game + ".room", null); w.location.href = url; }
  function tnTree() { tnGo("../turnier/?t=" + st.tn.id); }
  function drawTnWait() {
    var op = esc(st.names[1 - st.me] || "?");
    if (view !== "tnwait") {
      view = "tnwait";
      box.innerHTML = '<div class="card mp-card"><h3>' + tnTitle() + "</h3><p>Warte auf " + op + ' …</p><p class="mp-note" id="mpTn"></p>' +
        '<div class="mp-sub"><button type="button" class="btn" id="mpClaim" style="display:none">Kampflos weiterkommen</button><button type="button" class="btn tonal" id="mpTree">Zum Turnierbaum</button></div><p class="mp-err" id="mpErr"></p></div>';
      on("#mpClaim", claim); on("#mpTree", tnTree);
    }
    setHtml(q("#mpTn"), st.tn.claim ? op + " ist seit 3 Minuten nicht erschienen." : "Bleib hier, bis es losgeht. Erscheint " + op + " nicht, kannst du in " + fmt(st.tn.left) + " Minuten kampflos weiterkommen.");
    q("#mpClaim").style.display = st.tn.claim ? "" : "none";
  }
  /* Ende einer Turnierpartie: weiter geht es im Turnier statt mit einer Revanche */
  function tnEnd() {
    var n = st.tn.next, win = st.result === String(st.me), t;
    if (n) { t = n.kind === "stechen" ? "Wieder kein Sieger. Jetzt entscheidet ein Reflex-Rennen, ohne Elo." : "Die Partie wird einmal wiederholt, dabei beginnt der andere."; }
    else if (win) { t = st.tn.final ? "Du hast das Turnier gewonnen!" : "Du bist eine Runde weiter."; }
    else { t = "Du bist ausgeschieden."; }
    return '<p style="margin:0 0 8px;font-weight:600">' + t + '</p><div class="mp-sub">' + (n ? '<button type="button" class="btn" id="mpNext">' + (n.kind === "stechen" ? "Zum Reflex-Rennen" : "Zur Wiederholung") + "</button>" : "") +
      '<button type="button" class="btn' + (n ? " tonal" : "") + '" id="mpTree">Zum Turnierbaum</button></div>';
  }
  /* Lobby einer Runde mit bis zu vier Spielern: Gastgeber startet, wenn genug da sind */
  function drawLobby() {
    var url = joinUrl(st.code), host = st.me === 0, n = 0, i, bd, list = "";
    for (i = 0; i < st.seats; i++) {
      if (st.names[i]) { n++; bd = dots(i); list += "<li" + (bd ? ' class="mp-has"' : "") + ">" + esc(st.names[i]) + (i === 0 ? " (Gastgeber)" : "") + (i === st.me ? " – du" : "") + blTag(i) + (w.OFFEN ? w.OFFEN.tag(st, st.pids[i]) : "") +
        (host && i ? ' <button type="button" class="btn text mp-kick" data-kick="' + st.pids[i] + '">entfernen</button>' : "") + bd + "</li>"; }
      else { list += '<li class="mp-free">frei' + (st.fill === "cpu" ? " – sonst spielt der Computer" : "") + "</li>"; }
    }
    if (view !== "lobby") {
      view = "lobby";
      box.innerHTML = '<div class="card mp-card"><h3>Runde mit Code</h3><p>Freunde wählen „Gegen Freund → Code eingeben“, scannen den QR-Code oder geben den Code auf der Startseite ein:</p>' +
        '<div class="mp-code">' + esc(st.code) + '</div><span id="mpQr"></span><ul class="mp-list" id="mpList"></ul><p class="mp-note" id="mpLobbyNote"></p><div id="mpLobbyOffen"></div>' +
        '<div class="mp-sub">' + (host ? '<button type="button" class="btn" id="mpGo">Starten</button>' : "") +
        '<button type="button" class="btn tonal" id="mpCopy">Link kopieren</button><button type="button" class="btn text" id="mpCancel">' + (host ? "Abbrechen" : "Verlassen") + "</button></div>" +
        '<p class="mp-err" id="mpErr"></p></div>';
      on("#mpCancel", function () { post(API, { a: "leave", room: room }, function () {}); leave(); drawPick(); });
      on("#mpGo", function () { post(API, { a: "go", room: room }, function (e, r) { if (e) { err(e); return; } update(r); }); });
      on("#mpCopy", function () { copyLink(this, url); });
      drawQr(url);
    }
    setHtml(q("#mpList"), list);
    q("#mpList").onclick = function (e) {
      var t = (e || w.event).target || (e || w.event).srcElement, k = t.getAttribute && t.getAttribute("data-kick");
      if (k) { t.disabled = true; lobbySend({ a: "kick", who: k }); } else { blClick(e); }
    };
    if (w.OFFEN) { setHtml(q("#mpLobbyOffen"), w.OFFEN.schalter(st, host, "")); w.OFFEN.bind(q("#mpLobbyOffen"), function (an) { q("#mpLobbyOffen")._h = null; lobbySend({ a: "offen", an: an }); }); }
    q("#mpLobbyNote").innerHTML = host ? (n < 2 ? "Warte auf Mitspieler …" : n + " Spieler sind da. Du kannst starten" + (st.fill === "cpu" && n < st.seats ? " – freie Plätze spielt der Computer." : ".")) : "Warte, bis " + esc(st.names[0]) + " die Runde startet …";
    if (q("#mpGo")) { q("#mpGo").disabled = n < 2; }
  }
  function lobbySend(p) { var my = room; p.room = room; post(API, p, function (e, r) { if (room !== my) { return; } if (e) { err(e); q("#mpList")._h = null; return; } err(""); update(r); }); }
  function cancel() {
    if (room) { post(API, { a: "cancel", room: room }, function () {}); }
    leave(); drawPick();
  }

  /* ---------- Ansicht: laufendes / beendetes Spiel ---------- */
  function drawGroup() {
    var done = st.status === "done", h = '<ul class="mp-list mp-plist">', head, i, bd, away = false;
    for (i = 0; i < st.seats; i++) {
      bd = st.bots[i] ? "" : dots(i);
      h += '<li class="' + (st.turn === i && !done ? "on" : "") + (bd ? " mp-has" : "") + '">' + (st.bots[i] ? "" : '<span class="mp-dot ' + (i !== st.me && st.aways[i] != null && st.aways[i] > 15 ? "away" : "ok") + '"></span>') +
        seatName(i) + (i === st.me ? " – du" : "") + (st.bots[i] ? "" : blTag(i)) + bd + "</li>";
      if (!st.bots[i] && i !== st.me && st.aways[i] != null && st.aways[i] > 60) { away = true; }
    }
    head = h + "</ul>"; h = "";
    if (!done) {
      h += '<p class="mp-note">' + (st.turn === st.me ? "Du bist dran." : seatName(st.turn) + " ist dran …") + "</p>";
      if (away) { h += '<p class="mp-err">Jemand ist seit über einer Minute weg.</p><div class="mp-sub"><button type="button" class="btn" id="mpClaim">Computer übernimmt</button></div>'; }
      h += '<div class="mp-sub"><button type="button" class="btn text" id="mpResign">Runde verlassen</button></div>';
    } else {
      var res = st.result === "x" ? "Runde beendet" : st.result === "d" ? "Unentschieden" : st.result === String(st.me) ? "Gewonnen!" : st.result != null ? seatName(+st.result) + " gewinnt" : "Runde beendet";
      if (st.reason === "abbruch") { res = "Runde abgebrochen"; }
      h += '<p class="mp-res">' + res + '</p><div class="mp-sub"><button type="button" class="btn" id="mpNew">Neue Runde</button></div>';
    }
    drawCard(head, h + '<p class="mp-err" id="mpErr"></p>');
    view = "game";
    on("#mpResign", function () { if (w.confirm("Runde verlassen? Der Computer spielt für dich weiter.")) { post(API, { a: "resign", room: room }, function () { leave(); drawPick(); startLocal("cpu"); }); } });
    on("#mpClaim", function () { post(API, { a: "timeout", room: room }, function (e, r) { if (r) { r._since = delivered; st = r; deliver(r); drawGroup(); if (o.state) { o.state(r); } } }); });
    on("#mpNew", function () { leave(); drawPick(); });
  }
  function drawGame() {
    if (zs) { drawWatch(); return; }
    if (st.group) { drawGroup(); return; }
    var me = st.me, op = 1 - me, done = st.status === "done", h, head, res = "", turnMe = st.turn === me && !done && st.phase !== "setup" && !o.simul;
    var name = function (s) { return esc(st.names[s] || "?") + "</b><span>" + (st.elo[s] != null ? st.elo[s] + " Elo" : "") + "</span>" + blTag(s) + dots(s); };
    head = '<div class="mp-vs"><div class="' + (turnMe ? "on" : "") + '"><b>' + name(me) + '</div><i>gegen</i><div class="' + (!turnMe && !done ? "on" : "") + (dots(op) ? " mp-has" : "") + '">' +
      '<b><span class="mp-dot ' + (st.away != null && st.away > AWAY ? "away" : "ok") + '"></span>' + name(op) + "</div></div>";
    if (st.tn) { head = '<h3>' + tnTitle() + "</h3>" + head; }
    h = "";
    if (!done) {
      h += '<p class="mp-note">' + (o.simul ? "Ihr spielt gleichzeitig, jeder auf seinem Gerät." : st.phase === "setup" ? (st.ready[me] ? "Warte, bis " + esc(st.names[op]) + " die Schiffe gesetzt hat …" : "Setze deine Schiffe.") :
        turnMe ? "Du bist dran." : esc(st.names[op]) + " ist dran …") + "</p>";
      if (st.away != null && st.away > AWAY) {
        h += '<p class="mp-err">' + esc(st.names[op]) + (st.away > 60 ? " ist seit über einer Minute weg." : st.awaybg ? " ist gerade in einer anderen App." : " reagiert nicht mehr.") + "</p>";
        if (st.quit || st.away > 60) {
          h += '<div class="mp-sub">' + (st.quit ? '<button type="button" class="btn tonal" id="mpQuit">Spiel beenden (ohne Elo-Verlust)</button>' : "") +
            (st.away > 60 ? '<button type="button" class="btn" id="mpClaim">Sieg einfordern</button>' : "") + "</div>";
        } else {
          h += '<p class="mp-note">Wenn ' + esc(st.names[op]) + " nicht zurückkommt, kannst du " + (st.tn || st.kind === "abend" ? "nach einer Minute den Sieg einfordern.</p>" : "das Spiel gleich ohne Elo-Verlust beenden.</p>");
        }
      } else if (st.tn && st.tn.claim === "zug") {
        h += '<p class="mp-err">' + esc(st.names[op]) + ' hat seit 5 Minuten nicht gezogen.</p><div class="mp-sub"><button type="button" class="btn" id="mpClaim">Sieg einfordern</button></div>';
      }
      h += '<div class="mp-sub"><button type="button" class="btn text" id="mpResign">Aufgeben</button></div>';
    } else {
      var win = st.result === String(me), lose = st.result === String(op), dl = st.delta ? st.delta[me] : null;
      res = st.result === "x" ? "Ergebnis unklar – ohne Wertung" : win ? "Gewonnen!" : lose ? "Verloren" : st.result === "d" ? "Unentschieden" : "Spiel beendet";
      if (st.reason === "aufgabe") { res += win ? " – " + esc(st.names[op]) + " hat aufgegeben" : " – aufgegeben"; }
      if (st.reason === "verlassen") { res += win ? " – Gegner hat das Spiel verlassen" : " – zu lange weg"; }
      if (st.reason === "beendet") {
        res = st.result === "q" + me ? "Spiel beendet – du warst zu lange weg" : "Spiel beendet – " + esc(st.names[op]) + " war nicht mehr da (ohne Wertung für dich)";
      }
      if (st.reason === "abbruch") { res = "Spiel abgebrochen"; }
      if (st.reason === "nichtda") { res += win ? " – " + esc(st.names[op]) + " ist nicht erschienen" : " – nicht erschienen"; }
      if (st.reason === "zugzeit") { res += win ? " – " + esc(st.names[op]) + " hat nicht mehr gezogen" : " – zu lange nicht gezogen"; }
      if (st.tn && st.result === "x" && st.reason === "verlassen") { res = "Beide waren zu lange weg"; }
      h += '<p class="mp-res">' + res + "</p>";
      if (dl != null) { h += '<p class="' + (dl > 0 ? "mp-up" : dl < 0 ? "mp-down" : "") + '" style="margin:0 0 8px;font-weight:600">' + (dl > 0 ? "+" : dl < 0 ? "−" : "±") + Math.abs(dl) + " Elo · jetzt " + st.elo[me] + "</p>"; }
      h += st.tn ? tnEnd() : '<div class="mp-sub">' + (st.reason !== "abbruch" ? '<button type="button" class="btn" id="mpRematch"' + (st.rematch[me] ? " disabled" : "") + ">" +
        (st.rematch[me] ? "Warte auf " + esc(st.names[op]) + " …" : st.rematch[op] ? "Revanche annehmen" : "Revanche") + "</button>" : "") +
        '<button type="button" class="btn tonal" id="mpNew">Neues Spiel</button></div>';
    }
    h += '<p class="mp-err" id="mpErr"></p>';
    drawCard(head, h);
    view = "game";
    on("#mpTree", tnTree);
    on("#mpNext", function () { tnGo("../" + st.tn.next.game + "/?partie=" + st.tn.next.room); });
    on("#mpResign", function () { if (w.confirm(st.tn ? "Wirklich aufgeben? Du scheidest damit aus dem Turnier aus." : "Wirklich aufgeben?")) { post(API, { a: "resign", room: room }, function (e, r) { if (r) { update(r); } }); } });
    on("#mpClaim", claim);
    on("#mpQuit", quit);
    on("#mpRematch", function () {
      var my = room, go = function () { post(API, { a: "rematch", room: my }, function (e, r) { if (r && room === my) { update(r); } }); };
      if (!blocked(op) || !w.BL) { go(); return; }
      w.BL.ask({ title: st.names[op] + " ist blockiert", text: "Wirklich noch einmal gegen " + st.names[op] + " spielen?", yes: "Revanche", no: "Nein", done: function (y) { if (y && room === my) { go(); } } });
    });
    on("#mpNew", function () { leave(); drawPick(); });
  }

  /* Zug oder Wurf an den Server, Antwort sofort ausliefern */
  function act(p, as) {
    p.room = room; p.seq = delivered; p.since = delivered;
    if (as != null && as !== st.me) { p.as = as; }
    sending++;
    var since = delivered;
    post(API, p, function (e, r) {
      sending--;
      if (e) { err(e + " – Spiel wird neu geladen"); var id = room; leave(); enter(id); return; }
      r._since = since; st = r;
      deliver(r);
      if (o.state) { o.state(r); }
      drawGame();
    });
  }

  function claim() { post(API, { a: "timeout", room: room }, function (e, r) { if (r) { update(r); } }); }
  function quit() { post(API, { a: "quit", room: room }, function (e, r) { if (r) { update(r); } }); }

  function leave() {
    if (zs && room) { post(API, { a: "wleave", room: room }, function () {}); }
    clearTimeout(timer); zs = false; zp.open = false; chatDetach(); frageZu(); room = 0; st = null; o.active = o.active === "online" ? null : o.active;
    ss("mp." + o.game + ".room", null); ss("mp." + o.game + ".watch", null);
  }

  /* ---------- Schnittstelle für die Spiele ---------- */
  w.MP = {
    /* läuft gerade eine Online-Runde, Suche oder Wartezeit? (für die Hinweise in live.js) */
    busy: function () { return !!room && !zs && !(st && st.status === "done"); },
    room: function () { return room; },
    name: function (el, next, back) { box = el; ensureCss(); needName(next, back); },
    qr: function (el, url) { ensureCss(); (function f() { el.innerHTML = qrImg(url, "QR-Code zum Beitreten", f); })(); },
    init: function (opts) {
      o = opts; box = opts.el; ensureCss();
      box.className = (box.className ? box.className + " " : "") + "mp";
      o.level = ls("mp." + o.game + ".level") || o.level || o.levels[o.levels.length - 1][0];
      tab = ls("mp." + o.game + ".tab") || "cpu";
      if (tab !== "cpu" && tab !== "friend" && !(tab === "random" && server)) { tab = "cpu"; }
      if (o.onlineOnly && tab === "cpu") { tab = server ? "random" : "friend"; }
      var m = /[?&]raum=([A-Za-z0-9]{6})/.exec(w.location.search), saved = ss("mp." + o.game + ".room"), seen = ss("mp." + o.game + ".watch");
      var g = /[?&](zuschauen|zusehen)=([A-Za-z0-9]+)/.exec(w.location.search);
      var z = /[?&]zufall=(\d+)/.exec(w.location.search);
      var part = /[?&]partie=(\d+)/.exec(w.location.search);
      if (g && server) {
        // Einladung zum Zuschauen oder zufällige Partie von der Startseite
        if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
        startLocal("cpu"); needName(function () { watch(g[1] === "zusehen" ? { room: g[2] } : { code: g[2] }); });
      } else if (part && server) {
        // aus dem Turnier oder dem Spieleabend: genau diese Partie
        if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
        drawPick(); o.start({ mode: "cpu", level: o.level }); ready(function () { enter(parseInt(part[1], 10)); });
      } else if (z && server && !saved) {
        // aus dem Hinweis „… sucht einen Gegner“: direkt dieser Suche beitreten
        var zu = /[?&]push=1/.test(w.location.search);         // aus einer Benachrichtigung bei geschlossener Seite: die Suche kann längst vorbei sein
        if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
        tab = "random"; drawPick(); startLocal("cpu");
        ready(function () { var id = parseInt(z[1], 10); if (zu) { nochOffen(id, function (ja) { if (ja) { search(id); } else { drawVorbei(); } }); } else { search(id); } });
      } else if (server && !saved && o.group && w.OFFEN && /[?&]offen=/.test(w.location.search)) {
        tab = "random"; drawPick(); startLocal("cpu");         // aus dem Hinweis „… sucht Mitspieler“
        w.OFFEN.start(o.game, offenJoin, function (msg) { drawPick(msg); });
      } else if (m && server) {
        if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
        tab = "friend"; drawPick(); startLocal("cpu"); needName(function () { join(m[1]); });
      } else if (saved && server && ls("lb.token")) {
        drawPick(); o.start({ mode: "cpu", level: o.level }); enter(parseInt(saved, 10));   // laufendes Spiel fortsetzen
      } else if (seen && server && ls("lb.token")) {
        drawPick(); o.start({ mode: "cpu", level: o.level }); enter(parseInt(seen, 10), false, true);
      } else {
        o.active = tab === "friend" ? "local" : "cpu";
        drawPick(); o.start({ mode: o.active, level: o.level });
      }
      if (typeof onLeave === "function") { onLeave(function () { clearTimeout(timer); }); }   // systemtools common.js
      if (!bound && d.addEventListener) {
        bound = true;
        var vis = d.hidden !== undefined ? "visibilitychange" : d.msHidden !== undefined ? "msvisibilitychange" : "webkitvisibilitychange";
        d.addEventListener(vis, function () {
          if (hiddenNow()) { beacon(1); }                 // „bin kurz in einer anderen App“
          else if (room && !busy) { poll(); }             // zurück: sofort melden
        }, false);
        w.addEventListener("pagehide", function () { beacon(0); }, false);   // Seite wird geschlossen/verlassen: wie Verbindung weg
      }
    },
    send: function (data, as) {
      if (zs || !room || !st || st.status !== "playing") { return; }
      if (o.move) { act({ a: "move", data: JSON.stringify(data) }, as); return; }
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
    /* Würfeln übernimmt der Server; der Wurf kommt als Zug {r: [..]} über o.move zurück. n = Anzahl Würfel (nur wo erlaubt) */
    roll: function (as, n) { if (!zs && room && st && st.status === "playing") { act({ a: "roll", n: n }, as); } },
    /* Steuert dieses Gerät die Computer-Plätze der Runde? */
    controller: controller,
    seats: function () { return st ? st.seats : 2; },
    bots: function () { return st ? st.bots : []; },
    turn: function () { return st ? st.turn : 0; },
    pending: function () { return sending > 0; },
    setup: function (fleet, cb) {
      if (!room || zs) { return; }
      post(API, { a: "setup", room: room, data: JSON.stringify(fleet) }, function (e, r) {
        if (r) { st = r; if (o.state) { o.state(r); } drawGame(); }
        if (cb) { cb(e); }
      });
    },
    /* pl (nur Runden mit mehreren): Platz je Sitz, für die Punkte am Spieleabend */
    rang: function (folge) { var pl = [], i; for (i = 0; i < folge.length; i++) { pl[folge[i]] = i + 1; } return pl; },
    end: function (winner, pl) {
      if (!room || ended || zs) { return; }
      if (sending) { setTimeout(function () { w.MP.end(winner, pl); }, 150); return; }   // erst den letzten Zug abliefern
      ended = true;
      post(API, { a: "end", room: room, winner: winner, pl: pl ? JSON.stringify(pl) : null }, function (e, r) { if (r) { update(r); } });
    },
    online: function () { return !!room && !!st && st.status !== "waiting"; },
    resign: function () { if (!zs && room && st && st.status === "playing") { post(API, { a: "resign", room: room }, function (e, r) { if (r) { update(r); } }); } },
    myTurn: function () { return !!st && st.status === "playing" && st.turn === st.me && st.phase !== "setup" && !sending; },
    seat: function () { return st ? st.me : 0; },
    first: function () { return st ? st.first : 0; },
    origin: function () { return st ? (st.origin != null ? st.origin : st.first) : 0; },   // wer die erste Partie einer Revanche-Folge begonnen hat
    names: function () { return st ? st.names : []; },
    seatName: function (s) { return st && st.names[s] ? st.names[s] : "Spieler " + (s + 1); },
    watching: function () { return zs; },
    guests: { label: zsLabel, mount: function (el) { zp.host = el; if (st && st.status !== "waiting") { zsPlace(); } } },
    chat: {
      mount: function (el) { ch.host = el; if (room && st && st.status !== "waiting") { chatPlace(); } else { chatDetach(); } },
      show: chatShow,
      unread: function () { return ch.unread; },
      on: function (fn) { ch.fn = fn; }
    },
    away: function () {
      if (zs || !room || !st || st.status !== "playing" || st.group || st.away == null) { return null; }
      return { s: st.away, bg: !!st.awaybg, quit: !!st.quit, claim: st.away > 60, name: st.names[1 - st.me] || "?" };
    },
    quit: function () { if (room && st && st.quit) { quit(); } },
    claim: function () { if (room && st && st.away > 60) { claim(); } }
  };
})(window, document);
