/* edding – Live: Besucherzahl („x online“) und Hinweise, wenn jemand einen Gegner oder Mitspieler sucht. Reines ES5.
   Identische Kopie in server/www/assets, systemtools-web/assets und WP-web.apps/assets.
   Wird von design.js nachgeladen, aber nur auf dem eigenen Server (nicht auf GitHub Pages) und nicht in der Verwaltung.

   - Meldet sich bei /api/da.php: sichtbare Seite alle 10 s, im Hintergrund alle 60 s (mit Systembenachrichtigung alle 15 s).
     Im Browser wird dafür nichts gespeichert. Liegt die Seite im Hintergrund, steht v=0 dabei: Das zählt für die
     Besucherstatistik nicht als Aktivität (Paket 5, 17.12.2026).
   - Element #sOnline (Startseiten) bekommt die Zahl der Besucher der letzten 75 s.
   - Element #sWatch (Startseiten, enthält einen Knopf mit <b> für die Zahl) erscheint, solange Online-Partien laufen, bei denen man
     zuschauen darf; der Knopf öffnet eine zufällige davon (Wunsch vom 23.12.2026).
   - Sucht jemand „Gegen Zufall“, erscheint oben ein Hinweis für 8 s; ein Tipp darauf tritt genau dieser Partie bei.
     Wird die Seite gerade nicht bedient (Hintergrund-Tab, anderes Fenster vorne), kommt zusätzlich eine Systembenachrichtigung –
     nur wenn sie eingeschaltet ist (localStorage live.sys = on, Schalter in den Design-Einstellungen oder Knopf im Hinweis) und
     der Browser sie erlaubt. Das geht nur, solange irgendeine Seite des Servers offen ist (Wunsch vom 17.12.2026).
     Für die geschlossene Seite gibt es Web-Push, siehe unten.
   - Offene Runden (24.12.2026, api/_offen.php): Genauso kommt der Hinweis „… sucht Mitspieler“, wenn in einer Runde Fremde mitspielen dürfen.
     Kein Hinweis, solange man selbst in einer Runde ist (Online-Partie, Suche, Werwolf, Duell-Arena) oder die Hinweise
     abgeschaltet hat (localStorage live.notify = off; umschalten in den Design-Einstellungen oder im Hinweis selbst).
     Schon gezeigte Suchen merkt sich nur die aktuelle Seite (im Speicher), damit der Hinweis dort nicht alle 10 s neu kommt.
     Nach einem Seitenwechsel erscheint eine noch laufende Suche wieder (Wunsch vom 13.12.2026).
   - Turniere (23.12.2026): Wartet eine eigene Turnierpartie, kommt „Dein Spiel ist bereit“, auch während einer anderen Runde und alle
     30 s wieder, solange man fehlt (nach 3 Minuten darf der Gegner kampflos weiter). Die Turnierseite (window.TN) zeigt das selbst;
     dort kommt nur die Systembenachrichtigung.
   - Steht ein Neustart an (23.12.2026, api/_wartung.php), zeigt jede Seite unten einen Hinweis mit Countdown, auch in einer Runde und
     auch bei abgeschalteten Hinweisen. Schließen gilt bis zur letzten Minute.
   - Benachrichtigungen bei geschlossener Seite (24.12.2026): Meldet da.php „push“ (1 oder 2), erscheint alles mit data-nur="push", und /assets/push.js wird
     nachgeladen (nicht in der WP 8.1 Version und nicht in alten Browsern). Ohne „push“ sieht man davon nichts.
   - Element #sAn (ganz unten auf den Startseiten) bekommt „An seit 3 Tagen und 4 Stunden“. */
(function (w, d) {
  "use strict";
  if (w.EddingLive) { return; }
  var API = "/api/da.php", timer = 0, hideT = 0, ban = null, shown = {}, shownTn = {}, cssDone = false, SHOW = 8000,
    wEl = null, wEnd = 0, wT = 0, wAb = 1e9, pushSt = 0, pushLd = false;   // wAb: ab so vielen Restsekunden zeigen (geschlossen: 60, danach nie mehr)

  function ls(k, v) {
    try {
      if (v === undefined) { return w.localStorage.getItem(k); }
      if (v === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, v); }
    } catch (e) {}
    return null;
  }
  function enabled() { return ls("live.notify") !== "off"; }
  function hidden() { return !!(d.hidden || d.msHidden || d.webkitHidden); }
  /* Wird die Seite gerade bedient? Sichtbar und (soweit der Browser es sagt) das Fenster vorne */
  function attended() {
    if (hidden()) { return false; }
    try { if (d.hasFocus && !d.hasFocus()) { return false; } } catch (e) {}
    return true;
  }

  /* ---------- Systembenachrichtigung ---------- */
  /* "na" = geht hier nicht (kein HTTPS, alter Browser), "blocked" = im Browser verboten, "on", "off" */
  function sysState() {
    var N = w.Notification;
    if (!N || w.isSecureContext === false) { return "na"; }
    if (N.permission === "denied") { return "blocked"; }
    return ls("live.sys") === "on" && N.permission === "granted" ? "on" : "off";
  }
  function sysOn() { return enabled() && sysState() === "on"; }
  /* einschalten (fragt den Browser um Erlaubnis; nur nach einem Tipp/Klick) oder ausschalten; cb(neuer Zustand) */
  function sysSet(on, cb) {
    var N = w.Notification, done = false;
    function fin() {
      if (done) { return; }
      done = true;
      if (N && N.permission === "granted") { ls("live.sys", "on"); } else { ls("live.sys", null); }
      if (cb) { cb(sysState()); }
      tick();
    }
    if (!on || !N) { ls("live.sys", null); if (cb) { cb(sysState()); } return; }
    if (N.permission === "granted") { fin(); return; }
    try {
      var pr = N.requestPermission(fin);        // ältere Safari: Rückruf, neuere Browser: Promise
      if (pr && pr.then) { pr.then(fin, fin); }
    } catch (e) { fin(); }
  }
  function sysShow(s) {
    var url = w.location.protocol + "//" + w.location.host + target(s) + (s.max ? "&push=1" : "");   // s.max = offene Runde: dort erst der Satz zu Fremden
    var title = s.tn ? "Dein Spiel ist bereit" : s.name + (s.max ? " sucht Mitspieler" : " sucht einen Gegner"), opt = {
      body: s.tn ? tnText(s) : s.title + " – tippen zum Mitspielen", tag: "live-" + (s.tn ? "tn" + s.room : s.id), data: { url: url },
      icon: "/systemtools-web/assets/icons/icon-192.png"
    };
    function plain() {
      try {
        var n = new w.Notification(title, opt);
        n.onclick = function () { try { w.focus(); } catch (e) {} n.close(); w.location.href = url; };
        setTimeout(function () { try { n.close(); } catch (e) {} }, 60000);
      } catch (e) {}                            // z. B. Android ohne Service Worker: dann eben nur der Hinweis auf der Seite
    }
    try {
      var sw = w.navigator.serviceWorker;
      if (sw && sw.getRegistration) {
        sw.getRegistration().then(function (reg) {
          if (reg && reg.showNotification) { reg.showNotification(title, opt).then(null, plain); } else { plain(); }
        }, plain);
        return;
      }
    } catch (e) {}
    plain();
  }
  /* Ist man gerade selbst in einer Runde? */
  function busy() {
    try {
      if (w.MP && w.MP.busy && w.MP.busy()) { return true; }
      if (w.WW && w.WW.busy && w.WW.busy()) { return true; }
      if (d.querySelector && d.querySelector(".du-arena")) { return true; }
    } catch (e) {}
    return false;
  }
  function get(url, cb) {
    var x;
    try { x = new XMLHttpRequest(); } catch (e) { cb(null); return; }
    x.open("GET", url, true);
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null;
      if (x.status === 200) { try { r = JSON.parse(x.responseText); } catch (e) {} }
      cb(r);
    };
    try { x.send(); } catch (e) { cb(null); }
  }

  function tick() {
    clearTimeout(timer);
    var hid = hidden(), want = enabled() && (!hid || sysOn()) && !busy(), we = d.getElementById("sWatch"), an = d.getElementById("sAn");
    get(API + "?s=" + (want ? 1 : 0) + (enabled() && (!hid || sysOn()) ? "&t=1" : "") + (we ? "&w=1" : "") + (an ? "&u=1" : "") + (hidden() ? "&v=0" : "") + "&_=" + (+new Date()), function (r) {
      if (r) {
        var el = d.getElementById("sOnline");
        if (el && typeof r.online === "number") { el.textContent = String(Math.max(1, r.online)); }
        if (we) {
          we.style.display = r.watch ? "" : "none";
          we.getElementsByTagName("b")[0].textContent = String(r.watch || 0);
          we.getElementsByTagName("button")[0].onclick = watch;
        }
        if (an && r.an) { an.textContent = "An seit " + dauer(r.an); an.style.display = ""; }
        push(r.push || 0);
        wartung(typeof r.wartung === "number" ? r.wartung : -1);
        if (r.tn && r.tn.length && enabled() && pickTn(r.tn)) { r.search = r.offen = null; }
        r.search = (r.search || []).concat(r.offen || []);
        if (want && r.search.length && enabled() && !busy()) { pick(r.search); }
      }
      timer = setTimeout(tick, hidden() ? (sysOn() ? 15000 : 60000) : 10000);
    });
  }
  /* n: 1 = an, 2 = aus, aber es sind noch Geräte gespeichert (nur der Datenschutz-Abschnitt bleibt),
     3 = aus, nur noch Nachweise früherer Einwilligungen (data-nur="nachweis" in der Datenschutzerklärung), 0 = gibt es nicht */
  function push(n) {
    if (d.readyState === "loading") { d.addEventListener("DOMContentLoaded", function () { push(n); }, false); return; }
    var i, l, s, da;
    if (n !== pushSt && d.querySelectorAll) {
      l = d.querySelectorAll('[data-nur="push"],[data-nur="nachweis"]');
      for (i = 0; i < l.length; i++) { da = l[i].getAttribute("data-nur") === "push" ? n === 1 || n === 2 : n === 3; l[i].style.display = da ? "" : "none"; l[i].hidden = !da; }
      if (n && !pushSt && w.location.hash === "#push" && d.getElementById("push")) { d.getElementById("push").scrollIntoView(); }
    }
    if (w.EddingPush) { if (n !== pushSt) { w.EddingPush.status(n); } }
    else if (pushLd !== true && (n === 1 || ls("live.push")) && "serviceWorker" in w.navigator && /^https?:/.test(w.location.protocol) && !/^\/wp-web\.apps\//i.test(w.location.pathname)) {
      pushLd = true;
      s = d.createElement("script"); s.src = "/assets/push.js"; s.async = true;
      s.onload = function () { if (w.EddingPush) { w.EddingPush.status(pushSt); } };
      d.getElementsByTagName("head")[0].appendChild(s);
    }
    pushSt = n;
  }
  function watch() {
    var b = this;
    b.disabled = true;
    get("/api/mp.php?a=watchpick&_=" + (+new Date()), function (r) {
      b.disabled = false;
      if (r && r.game) { w.location.href = base() + "/apps/" + encodeURIComponent(r.game) + "/?zusehen=" + r.room; } else { tick(); }   // inzwischen vorbei: Zahl auffrischen
    });
  }
  function tnText(t) { return (t.tie ? "Stechen im Reflex-Rennen" : t.title) + " gegen " + t.name + " (Turnier)"; }
  function pickTn(list) {
    var i, t, now = +new Date();
    for (i = 0; i < list.length; i++) {
      t = list[i]; t.tn = true;
      if ((w.MP && w.MP.room && w.MP.room() === t.room) || (shownTn[t.room] && now - shownTn[t.room] < 30000)) { continue; }
      if (!shownTn[t.room] && !attended() && sysOn()) { sysShow(t); }
      shownTn[t.room] = now;
      if (!w.TN) { show(t); }
      return true;
    }
    return false;
  }
  function pick(list) {
    var me = (ls("lb.name") || "").toLowerCase(), i, s;
    for (i = 0; i < list.length; i++) {
      s = list[i];
      if (shown[s.id] || (me && String(s.name).toLowerCase() === me)) { continue; }
      shown[s.id] = 1;
      show(s);
      if (!attended() && sysOn()) { sysShow(s); }
      return;                                  // immer nur ein Hinweis auf einmal
    }
  }

  /* ---------- Laufzeit und angekündigter Neustart ---------- */
  function zahl(n, eins, viele) { return n + " " + (n === 1 ? eins : viele); }
  function dauer(s) {
    var t = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), a = [];
    if (t) { a.push(zahl(t, "Tag", "Tagen")); }
    if (h) { a.push(zahl(h, "Stunde", "Stunden")); }
    if (!t && (m || !h)) { a.push(zahl(Math.max(1, m), "Minute", "Minuten")); }
    return a.join(" und ");
  }
  /* rest = Sekunden bis zum Neustart, 0 = es geht los, -1 = es steht keiner an */
  function wartung(rest) {
    if (rest < 0) { wAb = 1e9; wWeg(); return; }
    wEnd = +new Date() + rest * 1000;
    if (!wT) { wT = setInterval(wZeig, 1000); }
    wZeig();
  }
  function wWeg() { clearInterval(wT); wT = 0; wLeer(); }
  function wLeer() { if (wEl && wEl.parentNode) { wEl.parentNode.removeChild(wEl); } wEl = null; }
  function wZeig() {
    var s = Math.max(0, Math.round((wEnd - new Date()) / 1000)), p, t;
    if (s > wAb) { return; }
    if (!wEl) {
      css();
      wEl = d.createElement("div");
      wEl.className = "live-wart"; wEl.setAttribute("role", "timer");
      wEl.innerHTML = '<p></p><button type="button" class="live-x" aria-label="Hinweis schließen">×</button>';
      wEl.getElementsByTagName("button")[0].onclick = function () { wAb = wEnd - new Date() > 61000 ? 60 : -1; wLeer(); };
      d.body.appendChild(wEl);
    }
    p = wEl.getElementsByTagName("p")[0];
    t = s ? "<b>Neustart in " + (s >= 60 ? Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2) + " Minuten" : zahl(s, "Sekunde", "Sekunden")) + "</b> für eine Wartung. Laufende Runden könnt ihr noch spielen, neue gehen erst danach wieder."
      : "<b>Der Server startet jetzt neu</b>, für eine Wartung. In ein paar Minuten ist er wieder da.";
    if (p.innerHTML !== t) { p.innerHTML = t; }
  }

  /* ---------- Hinweis ---------- */
  function css() {
    if (cssDone) { return; }
    cssDone = true;
    var t = ".live-ban{position:fixed;left:50%;top:10px;z-index:10000;width:92%;max-width:440px;margin-left:-46%;box-sizing:border-box;" +
      "padding:12px 44px 10px 14px;border-radius:14px;background:#1d2236;color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.35);cursor:pointer;" +
      "font-size:15px;line-height:1.35;text-align:left;overflow:hidden;opacity:0;-webkit-transform:translateY(-130%);transform:translateY(-130%);" +
      "-webkit-transition:transform .3s,opacity .3s;transition:transform .3s,opacity .3s}" +
      "@media (min-width:478px){.live-ban{margin-left:-220px}}" +
      ".live-ban.in{opacity:1;-webkit-transform:translateY(0);transform:translateY(0)}" +
      ".live-ban p{margin:0 0 8px}.live-ban b{font-weight:700}" +
      ".live-go{display:inline-block;border:0;border-radius:18px;padding:7px 16px;margin:0 10px 0 0;font:inherit;font-weight:700;cursor:pointer;background:#7cf0ff;color:#0d1020}" +
      ".live-off{display:inline-block;border:0;background:none;color:inherit;opacity:.7;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer;padding:4px 0}" +
      ".live-x{position:absolute;right:6px;top:6px;width:34px;height:34px;border:0;background:none;color:inherit;font-size:22px;line-height:34px;cursor:pointer;opacity:.75;padding:0}" +
      ".live-t{position:absolute;left:0;bottom:0;height:3px;width:100%;background:#7cf0ff;-webkit-transition:width 8s linear;transition:width 8s linear}" +
      ".live-sys{display:block;border:0;background:none;color:inherit;opacity:.7;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer;padding:4px 0}" +
      ".live-wart{position:fixed;left:0;right:0;bottom:0;z-index:10001;box-sizing:border-box;padding:10px 48px 10px 14px;background:#7a3b00;color:#fff;" +
      "font-size:15px;line-height:1.35;text-align:center;box-shadow:0 -4px 16px rgba(0,0,0,.35)}.live-wart p{margin:0}.live-wart .live-x{top:3px}" +
      "html.d-metro .live-ban{border-radius:0}html.d-metro .live-go{border-radius:0}";
    var s = d.createElement("style"); s.id = "liveCss";
    if (s.styleSheet) { s.styleSheet.cssText = t; } else { s.appendChild(d.createTextNode(t)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) {
      w.UI.css(function (c) {
        return ".live-ban{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.live-go,.live-t{background:" + c.ac + ";color:" + c.onac + "}";
      });
    }
  }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /* Startseite auf älteren Geräten: ebenfalls die WP 8.1 Version */
  function base() { return /^\/wp-web\.apps\//i.test(w.location.pathname) || (!/^\/systemtools-web\//i.test(w.location.pathname) && w.UI && w.UI.device === "legacy") ? "/WP-web.apps" : "/systemtools-web"; }
  function target(s) {
    return base() + "/apps/" + encodeURIComponent(s.game) + (s.tn ? "/?partie=" + s.room : (s.max ? "/?offen=" : "/?zufall=") + s.id);
  }
  function hide() {
    clearTimeout(hideT);
    if (!ban) { return; }
    var b = ban; ban = null;
    b.className = "live-ban";
    setTimeout(function () { if (b.parentNode) { b.parentNode.removeChild(b); } }, 350);
  }
  function show(s) {
    css(); hide();
    var b = d.createElement("div");
    b.className = "live-ban"; b.setAttribute("role", "status");
    b.innerHTML = (s.tn ? "<p><b>Dein Spiel ist bereit:</b> " + esc(tnText(s)) + "</p>" : s.max ? "<p><b>" + esc(s.name) + "</b> sucht Mitspieler für <b>" + esc(s.title) + "</b> (" + s.n + " von " + s.max + "). Vielleicht kennt ihr euch nicht, also schreib nichts Persönliches.</p>" :
      "<p><b>" + esc(s.name) + "</b> sucht einen Gegner für <b>" + esc(s.title) + "</b>.</p>") +
      '<button type="button" class="live-go">' + (s.tn ? "Zur Partie" : "Mitspielen") + '</button><button type="button" class="live-off">Hinweise abschalten</button>' +
      '<button type="button" class="live-x" aria-label="Hinweis schließen">×</button>' +
      (sysState() === "off" ? '<button type="button" class="live-sys">Auch als Systembenachrichtigung</button>' : "") + '<i class="live-t"></i>';
    d.body.appendChild(b); ban = b;
    var bs = b.getElementsByTagName("button");
    bs[1].onclick = function (e) { stop(e); ls("live.notify", "off"); hide(); };
    bs[2].onclick = function (e) { stop(e); hide(); };
    if (bs[3]) {
      bs[3].onclick = function (e) {
        stop(e);
        var me = this;
        clearTimeout(hideT);                   // während der Browser fragt, bleibt der Hinweis stehen
        sysSet(true, function (st) {
          me.textContent = st === "on" ? "Systembenachrichtigung ist an" : st === "blocked" ? "Im Browser blockiert – dort erlauben" : "Nicht eingeschaltet";
          me.disabled = true;
          hideT = setTimeout(hide, 3000);
        });
      };
    }
    b.onclick = function () { hide(); w.location.href = target(s); };
    setTimeout(function () {
      if (ban !== b) { return; }
      b.className = "live-ban in";
      var t = b.getElementsByTagName("i")[0]; if (t) { t.style.width = "0"; }
    }, 30);
    hideT = setTimeout(hide, SHOW);
  }
  function stop(e) { e = e || w.event; if (e && e.stopPropagation) { e.stopPropagation(); } else if (e) { e.cancelBubble = true; } }

  w.EddingLive = {
    enabled: enabled,
    set: function (on) { ls("live.notify", on ? null : "off"); if (!on) { hide(); } },
    sys: sysState,                             // "na" | "blocked" | "on" | "off"
    sysSet: sysSet,                            // (an?, Rückruf(neuer Zustand))
    test: function (s) { css(); show(s || { id: 0, game: "schach", title: "Schach", name: "Testspieler" }); }
  };
  try { w.sessionStorage.removeItem("live.shown"); } catch (e) {}   // Rest der früheren Merkliste aufräumen
  var vis = d.hidden !== undefined ? "visibilitychange" : d.msHidden !== undefined ? "msvisibilitychange" : "webkitvisibilitychange";
  if (d.addEventListener) { d.addEventListener(vis, function () { if (!hidden()) { tick(); } }, false); }
  tick();
})(window, document);
