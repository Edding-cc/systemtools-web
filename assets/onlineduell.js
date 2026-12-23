/* edding – Online-Duell für gleichzeitige Spiele (Reflex-Rennen, Mathe-Duell). Reines ES5 (läuft auch im IE11 auf
   Windows Phone 8.1). Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und mehrspieler.js.

   Beide spielen jede Runde gleichzeitig, jeder auf seinem eigenen Gerät. Die Runde (Signal, Aufgabe) ist auf beiden Geräten
   gleich, weil sie aus Raum und Rundennummer erzeugt wird. Jedes Gerät misst die eigene Zeit und meldet sie dem Server;
   der Server wertet aus (unter 150 ms ist ungültig) und beendet das Spiel bei 5 Punkten.

   OnlineDuell.init({
     game: "reflex", title: "Reflex-Rennen", el: Element für die Auswahl (Gegen Zufall / Gegen Freund),
     play: function (n, rand, box, done) {},   // Runde n spielen; rand() = gemeinsamer Zufall 0…1; box = Spielfläche;
                                               // done(ms): gemessene Zeit, -1 zu früh, -2 nichts getippt, -3 falsch
     stop: function () {}                      // laufende Runde abbrechen (Timer aufräumen)
   });
   Ist der Gegner ohne Lebenszeichen (siehe mehrspieler.js), erscheint oben ein Streifen mit „Spiel beenden (ohne Elo-Verlust)“
   und nach 60 s „Sieg einfordern“. Oben neben „Aufgeben“ öffnet ein Knopf den Chat (MP.chat); die Runde läuft dabei weiter.
   Unter dem Spielstand steht „Zuschauer einladen“ oder wer gerade zuschaut (MP.guests). Wer selbst zuschaut, bekommt keine
   Vollbild-Fläche, sondern unter der Auswahl eine Tafel mit Spielstand und Runden-Ergebnissen, nicht das Tippen selbst.
   OnlineDuell.tap(el, fn) – schnelle Berührung (Zeiger, Touch oder Maus)
   OnlineDuell.now()       – Zeit in ms, so genau wie möglich */
(function (w, d) {
  "use strict";
  var o = null, arena = null, box = null, statusEl = null, chatEl = null, guestEl = null, board = null, rounds = [], scoreEl = null, cfg = null, n = 0, pts = [0, 0], sent = false, playing = false, wait = 0, closed = false;
  var WHY = { early: "zu früh", none: "nicht getippt", wrong: "falsch", fast: "unter 150 ms – ungültig" };
  var perf = w.performance && w.performance.now ? w.performance : null;
  function now() { return perf ? perf.now() : +new Date(); }

  function css() {
    if (d.getElementById("odCss")) { return; }
    var s = d.createElement("style"); s.id = "odCss";
    var t = ".od-arena{position:fixed;left:0;top:0;right:0;bottom:0;z-index:200;background:#0d0f1a;color:#fff;overflow:hidden;font-family:inherit;" +
      "-webkit-user-select:none;-ms-user-select:none;user-select:none;touch-action:manipulation;-ms-touch-action:manipulation}" +
      ".od-top{position:absolute;left:0;right:0;top:0;height:56px;background:#161a2b;padding:0 10px;box-sizing:border-box}" +
      ".od-sc{position:absolute;left:12px;right:168px;top:0;line-height:56px;font-size:18px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".od-sc b{font-size:26px;margin:0 6px}.od-sc .me{color:#2f7df6}.od-sc .op{color:#e8455a}" +
      ".od-x{position:absolute;right:10px;top:9px;width:96px;height:38px;border:0;border-radius:19px;background:#2a3048;color:#fff;font-size:15px;font-weight:600;cursor:pointer}" +
      ".od-ch{position:absolute;right:114px;top:9px;width:46px;height:38px;padding:0;border:0;border-radius:19px;background:#2a3048;color:#fff;cursor:pointer}.od-ch svg{display:block;width:22px;height:22px;margin:0 auto}" +
      ".od-ch i{position:absolute;right:-4px;top:-5px;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:10px;background:#e8455a;color:#fff;font-style:normal;font-size:13px;font-weight:700;line-height:20px;text-align:center}" +
      ".od-chat{position:absolute;left:12px;right:12px;top:62px;max-width:520px;margin:0 auto;z-index:5;padding:12px;border-radius:16px;border:1px solid rgba(128,128,128,.4);max-height:80%;overflow:auto;box-sizing:border-box}" +
      ".od-fin .od-top{z-index:4;background:none}.od-fin .od-x{display:none}.od-fin .od-ch{right:12px}.od-fin .od-sc{display:none}" +
      ".od-box{position:absolute;left:12px;right:12px;top:68px;bottom:92px;border-radius:22px;background:#1a1e30;overflow:hidden}" +
      ".od-st{position:absolute;left:0;right:0;bottom:0;height:86px;padding:6px 16px;box-sizing:border-box;text-align:center;font-size:18px;font-weight:700;line-height:1.3}" +
      ".od-gu{position:absolute;left:12px;right:12px;bottom:2px;height:30px;padding:0;border:0;background:none;color:#fff;font:inherit;font-size:14px;opacity:.8;text-decoration:underline;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}" +
      ".od-fin .od-gu{z-index:4}.od-board{padding:14px;margin:0 0 12px}.od-board p{margin:0;font-size:14px;opacity:.8}" +
      ".od-board .od-bs{display:-ms-flexbox;display:flex;-ms-flex-pack:center;justify-content:center;-ms-flex-align:center;align-items:center;margin:0 0 8px;font-size:18px;font-weight:700;opacity:1}" +
      ".od-bs span{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.od-bs span:first-child{text-align:right}.od-bs b{margin:0 12px;font-size:32px;white-space:nowrap}" +
      ".od-board ul{list-style:none;margin:10px 0 0;padding:0}.od-board li{padding:8px 0;border-top:1px solid rgba(128,128,128,.25);font-size:15px;line-height:1.4}.od-board li small{display:block;font-size:14px;opacity:.8}" +
      ".od-st small{display:block;font-size:14px;font-weight:500;opacity:.8}" +
      ".od-away{position:absolute;left:12px;right:12px;top:62px;z-index:4;padding:10px 12px;border-radius:14px;background:#3a1d26;color:#fff;font-size:15px;line-height:1.3;text-align:center}" +
      ".od-away button{margin:8px 4px 0;height:36px;padding:0 14px;border:0;border-radius:18px;font-size:14px;font-weight:700;background:#7cf0ff;color:#0d0f1a;cursor:pointer}" +
      ".od-end{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(13,15,26,.94);text-align:center;padding-top:28vh;z-index:3}" +
      ".od-end p{font-size:28px;font-weight:800;margin:0 0 18px}.od-end button{min-width:160px;height:46px;border:0;border-radius:23px;font-size:17px;font-weight:700;background:#7cf0ff;color:#0d0f1a;cursor:pointer}";
    if (s.styleSheet) { s.styleSheet.cssText = t; } else { s.appendChild(d.createTextNode(t)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(function (c) { return ".od-chat{background:" + c.bg + ";color:" + c.tx + "}"; }); }
  }
  /* gemeinsamer Zufall: aus Raum und Runde (mulberry32) */
  function seeded(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul ? Math.imul(a ^ (a >>> 15), 1 | a) : mul(a ^ (a >>> 15), 1 | a);
      t = (t + (Math.imul ? Math.imul(t ^ (t >>> 7), 61 | t) : mul(t ^ (t >>> 7), 61 | t))) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mul(a, b) { var ah = (a >>> 16) & 0xffff, al = a & 0xffff, bh = (b >>> 16) & 0xffff, bl = b & 0xffff; return ((al * bl) + (((ah * bl + al * bh) << 16) >>> 0)) | 0; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function opName() { return (cfg && cfg.names && cfg.names[1 - cfg.me]) || "Gegner"; }
  function fmt(ms) { return (ms / 1000).toFixed(3).replace(".", ",") + " s"; }

  function open() {
    css(); closed = false;
    if (arena) { var e = arena.querySelector(".od-end"); if (e) { arena.removeChild(e); } arena.className = "od-arena"; return; }
    arena = d.createElement("div"); arena.className = "od-arena";
    arena.innerHTML = '<div class="od-top"><div class="od-sc"></div><button type="button" class="od-ch" aria-label="Chat" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H11l-5 4v-4H4z"/></svg><i style="display:none"></i></button><button type="button" class="od-x">Aufgeben</button></div><div class="od-box"></div><div class="od-st"></div><div class="od-chat" style="display:none"></div><button type="button" class="od-gu" aria-expanded="false" style="display:none"></button><div class="od-chat" style="display:none"></div>';
    d.body.appendChild(arena);
    scoreEl = arena.firstChild.firstChild; box = arena.childNodes[1]; statusEl = arena.childNodes[2];
    chatEl = arena.childNodes[3]; guestEl = arena.childNodes[5];
    arena.childNodes[4].onclick = function () { panel(guestEl.style.display === "none"); };
    arena.querySelector(".od-ch").onclick = function () { chat(chatEl.style.display === "none"); };
    MP.chat.on(badge); MP.chat.mount(chatEl); chat(false);
    arena.firstChild.lastChild.onclick = function () { if (w.confirm("Wirklich aufgeben?")) { stopRound(); MP.resign(); } };
  }
  /* Chat-Feld über dem Spiel auf- und zuklappen, Zahl der ungelesenen Nachrichten am Knopf */
  function chat(an) {
    if (!arena) { return; }
    if (an) { panel(false); }
    chatEl.style.display = an ? "" : "none";
    arena.querySelector(".od-ch").setAttribute("aria-expanded", an ? "true" : "false");
    MP.chat.show(an);
  }
  /* Zuschauer: Feld mit Code, Link und QR über dem Spiel */
  function panel(an) {
    if (an) { chat(false); }
    guestEl.style.display = an ? "" : "none";
    arena.childNodes[4].setAttribute("aria-expanded", an ? "true" : "false");
    MP.guests.mount(an ? guestEl : null);
  }
  function guests() {
    var b = arena.childNodes[4], t = MP.guests.label();
    b.style.display = t ? "" : "none";
    if (b._t !== t) { b._t = t; b.innerHTML = esc(t); }
    if (!t && guestEl.style.display !== "none") { panel(false); }
  }
  function badge() {
    var b = arena && arena.querySelector(".od-ch i"), n = MP.chat.unread();
    if (b) { b.style.display = n ? "" : "none"; b.innerHTML = String(n); }
  }
  function close() {
    stopRound(); closed = true;
    MP.chat.on(null); MP.chat.mount(null); MP.chat.show(false); MP.guests.mount(null);
    if (arena && arena.parentNode) { arena.parentNode.removeChild(arena); }
    arena = null; box = null;
  }
  function score() { if (scoreEl) { scoreEl.innerHTML = '<span class="me">Du</span><b class="me">' + pts[cfg.me] + '</b>:<b class="op">' + pts[1 - cfg.me] + '</b><span class="op">' + esc(opName()) + "</span>"; } }
  function say(t, small) { if (statusEl) { statusEl.innerHTML = esc(t) + (small ? "<small>" + esc(small) + "</small>" : ""); } }
  function stopRound() { clearTimeout(wait); playing = false; if (o && o.stop) { o.stop(); } }

  /* Runde n auf diesem Gerät beginnen */
  function begin() {
    if (!arena || closed) { return; }
    stopRound(); sent = false;
    box.innerHTML = ""; box.style.background = "";
    say("Runde " + (n + 1), "Gleich geht es los …"); score();
    var my = n;
    wait = setTimeout(function () {
      if (my !== n || !arena) { return; }
      playing = true; say("Runde " + (n + 1));
      o.play(n, seeded((cfg.room | 0) * 7919 + n * 104729 + 17), box, function (ms) {
        if (!playing || my !== n || sent) { return; }
        sent = true; playing = false;
        MP.send({ n: my, ms: Math.round(ms) });
        say(ms >= 0 ? "Deine Zeit: " + fmt(ms) : ms === -1 ? "Zu früh getippt!" : ms === -3 ? "Falsche Antwort" : "Nichts getippt", "Warte auf " + opName() + " …");
      });
    }, 1300);
  }
  /* Auswertung einer Runde vom Server */
  function result(dd, quiet) {
    if (!dd || typeof dd.n !== "number") { return; }
    pts = dd.pts || pts; n = dd.n + 1;
    if (quiet) { return; }
    stopRound(); score();
    var me = cfg.me, op = 1 - me;
    say(dd.w === me ? "Punkt für dich!" : dd.w === op ? "Punkt für " + opName() : "Kein Punkt", "Du: " + times(dd, me) + " · " + opName() + ": " + times(dd, op));
    wait = setTimeout(begin, 2200);
  }
  function finish(st) {
    stopRound();
    if (!arena) { return; }
    var me = cfg.me, win = st.result === String(me), lose = st.result === String(1 - me);
    var e = d.createElement("div"); e.className = "od-end";
    e.innerHTML = "<p>" + (win ? "Du gewinnst!" : lose ? opName() + " gewinnt" : "Spiel beendet") + '</p><p style="font-size:20px;font-weight:600">' + pts[me] + " : " + pts[1 - me] +
      (st.reason === "aufgabe" ? (win ? " – " + esc(opName()) + " hat aufgegeben" : " – aufgegeben") : st.reason === "verlassen" ? " – Spiel verlassen" :
        st.reason === "beendet" ? (st.result === "q" + me ? " – du warst zu lange weg" : " – " + esc(opName()) + " war nicht mehr da (ohne Wertung für dich)") : "") +
      '</p><button type="button">Zurück</button>';
    arena.appendChild(e); arena.className = "od-arena od-fin";
    e.getElementsByTagName("button")[0].onclick = close;
  }

  /* ---------- Zuschauen ---------- */
  function times(dd, i) { return dd.why[i] === "ok" ? fmt(dd.ms[i]) : WHY[dd.why[i]] || "–"; }
  function round(dd) {
    if (dd && typeof dd.n === "number") { pts = dd.pts || pts; rounds.unshift(dd); }
  }
  function drawBoard() {
    var a = esc(MP.seatName(0)), b = esc(MP.seatName(1)), h, i, r;
    if (!board) { css(); board = d.createElement("div"); board.className = "card od-board"; o.el.parentNode.insertBefore(board, o.el.nextSibling); }
    h = '<p class="od-bs"><span>' + a + "</span><b>" + pts[0] + " : " + pts[1] + "</b><span>" + b + "</span></p>" +
      (rounds.length ? "" : "<p>Hier stehen gleich die Ergebnisse jeder Runde. Wer zuerst 5 Punkte hat, gewinnt.</p>") + "<ul>";
    for (i = 0; i < rounds.length; i++) {
      r = rounds[i];
      h += "<li><b>Runde " + (r.n + 1) + ":</b> " + (r.w === 0 || r.w === 1 ? "Punkt für " + (r.w ? b : a) : "kein Punkt") + "<small>" + a + ": " + times(r, 0) + " · " + b + ": " + times(r, 1) + "</small></li>";
    }
    board.innerHTML = h + "</ul>";
  }
  function noBoard() { if (board) { board.parentNode.removeChild(board); board = null; } rounds = []; }

  /* Streifen „Gegner ist weg“ */
  var awayKey = "";
  function away() {
    if (!arena) { return; }
    var a = MP.away(), el = arena.querySelector(".od-away"), key, t;
    if (!a || a.s <= 7) { if (el) { arena.removeChild(el); } awayKey = ""; return; }
    key = [a.bg, a.quit, a.claim].join();
    if (el && key === awayKey) { return; }
    awayKey = key;
    if (!el) { el = d.createElement("div"); el.className = "od-away"; arena.appendChild(el); }
    t = esc(a.name) + (a.claim ? " ist seit über einer Minute weg." : a.bg ? " ist gerade in einer anderen App." : " reagiert nicht mehr.");
    el.innerHTML = t + (a.quit ? '<br><button type="button" data-q="1">Spiel beenden (ohne Elo-Verlust)</button>' : "") +
      (a.claim ? '<button type="button" data-c="1">Sieg einfordern</button>' : "");
    var bs = el.getElementsByTagName("button"), i;
    for (i = 0; i < bs.length; i++) {
      bs[i].onclick = function () { if (this.getAttribute("data-q")) { MP.quit(); } else { MP.claim(); } };
    }
  }

  w.OnlineDuell = {
    init: function (opts) {
      o = opts;
      MP.init({
        game: o.game, title: o.title, el: o.el, levels: [["x", "–"]], level: "x", onlineOnly: true, simul: true,
        start: function (c) {
          noBoard();
          if (c.watch) {
            if (cfg) { close(); } cfg = null; pts = [0, 0];
            for (var k = 0; k < (c.moves || []).length; k++) { round(c.moves[k].d); }
            drawBoard(); return;
          }
          if (c.mode !== "online") { if (cfg) { close(); } cfg = null; return; }
          cfg = c; pts = [0, 0]; n = 0;
          for (var i = 0; i < (c.moves || []).length; i++) { result(c.moves[i].d, true); }
          open(); score(); begin();
        },
        move: function (dd) { if (MP.watching()) { round(dd); drawBoard(); } else if (cfg && arena) { result(dd, false); } },
        state: function (st) {
          if (cfg && arena) { away(); guests(); }
          if (cfg && st.status === "done" && arena && !arena.querySelector(".od-end")) { finish(st); }
        }
      });
    },
    tap: function (el, fn) {
      var last = 0;
      function h(e) {
        var t = +new Date();
        if (e.type === "mousedown" && t - last < 600) { return; }
        if (e.type !== "mousedown") { last = t; }
        if (e.preventDefault && e.cancelable !== false) { e.preventDefault(); }
        fn(e);
      }
      if (w.PointerEvent) { el.addEventListener("pointerdown", h, false); }
      else if (w.navigator.msPointerEnabled) { el.addEventListener("MSPointerDown", h, false); }
      else { el.addEventListener("touchstart", h, false); el.addEventListener("mousedown", h, false); }
    },
    now: now
  };
})(window, document);
