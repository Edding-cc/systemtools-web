/* edding – Live: Besucherzahl („x online“) und Hinweise, wenn jemand einen Gegner sucht. Reines ES5.
   Identische Kopie in server/www/assets, systemtools-web/assets und WP-web.apps/assets.
   Wird von design.js nachgeladen, aber nur auf dem eigenen Server (nicht auf GitHub Pages) und nicht in der Verwaltung.

   - Meldet sich bei /api/da.php: sichtbare Seite alle 10 s, im Hintergrund alle 60 s. Im Browser wird dafür nichts gespeichert.
   - Element #sOnline (Startseiten) bekommt die Zahl der Besucher der letzten 75 s.
   - Sucht jemand „Gegen Zufall“, erscheint oben ein Hinweis für 5 s; ein Tipp darauf tritt genau dieser Partie bei.
     Kein Hinweis, solange man selbst in einer Runde ist (Online-Partie, Suche, Werwolf, Duell-Arena) oder die Hinweise
     abgeschaltet hat (localStorage live.notify = off; umschalten in den Design-Einstellungen oder im Hinweis selbst).
     Schon gezeigte Suchen merkt sich nur der aktuelle Tab (sessionStorage), damit beim Seitenwechsel nichts doppelt kommt. */
(function (w, d) {
  "use strict";
  if (w.EddingLive) { return; }
  var API = "/api/da.php", timer = 0, hideT = 0, ban = null, shown = {}, cssDone = false;

  function ls(k, v) {
    try {
      if (v === undefined) { return w.localStorage.getItem(k); }
      if (v === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, v); }
    } catch (e) {}
    return null;
  }
  function loadShown() { try { shown = JSON.parse(w.sessionStorage.getItem("live.shown") || "{}") || {}; } catch (e) { shown = {}; } }
  function saveShown() {
    var keys = [], k;
    for (k in shown) { if (shown.hasOwnProperty(k)) { keys.push(+k); } }
    keys.sort(function (a, b) { return b - a; });
    var keep = {}; for (k = 0; k < Math.min(keys.length, 40); k++) { keep[keys[k]] = 1; }
    shown = keep;
    try { w.sessionStorage.setItem("live.shown", JSON.stringify(shown)); } catch (e) {}
  }
  function enabled() { return ls("live.notify") !== "off"; }
  function hidden() { return !!(d.hidden || d.msHidden || d.webkitHidden); }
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
    var hid = hidden(), want = enabled() && !hid && !busy();
    get(API + "?s=" + (want ? 1 : 0) + "&_=" + (+new Date()), function (r) {
      if (r) {
        var el = d.getElementById("sOnline");
        if (el && typeof r.online === "number") { el.textContent = String(Math.max(1, r.online)); }
        if (want && r.search && r.search.length && enabled() && !busy()) { pick(r.search); }
      }
      timer = setTimeout(tick, hidden() ? 60000 : 10000);
    });
  }
  function pick(list) {
    var me = (ls("lb.name") || "").toLowerCase(), i, s;
    for (i = 0; i < list.length; i++) {
      s = list[i];
      if (shown[s.id] || (me && String(s.name).toLowerCase() === me)) { continue; }
      shown[s.id] = 1; saveShown();
      show(s);
      return;                                  // immer nur ein Hinweis auf einmal
    }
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
      ".live-t{position:absolute;left:0;bottom:0;height:3px;width:100%;background:#7cf0ff;-webkit-transition:width 5s linear;transition:width 5s linear}" +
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
  function target(s) {
    var wp = /^\/wp-web\.apps\//i.test(w.location.pathname);
    return (wp ? "/WP-web.apps" : "/systemtools-web") + "/apps/" + encodeURIComponent(s.game) + "/?zufall=" + s.id;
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
    b.innerHTML = "<p><b>" + esc(s.name) + "</b> sucht einen Gegner für <b>" + esc(s.title) + "</b>.</p>" +
      '<button type="button" class="live-go">Mitspielen</button><button type="button" class="live-off">Hinweise abschalten</button>' +
      '<button type="button" class="live-x" aria-label="Hinweis schließen">×</button><i class="live-t"></i>';
    d.body.appendChild(b); ban = b;
    var bs = b.getElementsByTagName("button");
    bs[1].onclick = function (e) { stop(e); ls("live.notify", "off"); hide(); };
    bs[2].onclick = function (e) { stop(e); hide(); };
    b.onclick = function () { hide(); w.location.href = target(s); };
    setTimeout(function () {
      if (ban !== b) { return; }
      b.className = "live-ban in";
      var t = b.getElementsByTagName("i")[0]; if (t) { t.style.width = "0"; }
    }, 30);
    hideT = setTimeout(hide, 5000);
  }
  function stop(e) { e = e || w.event; if (e && e.stopPropagation) { e.stopPropagation(); } else if (e) { e.cancelBubble = true; } }

  w.EddingLive = {
    enabled: enabled,
    set: function (on) { ls("live.notify", on ? null : "off"); if (!on) { hide(); } },
    test: function (s) { css(); show(s || { id: 0, game: "schach", title: "Schach", name: "Testspieler" }); }
  };
  loadShown();
  var vis = d.hidden !== undefined ? "visibilitychange" : d.msHidden !== undefined ? "msvisibilitychange" : "webkitvisibilitychange";
  if (d.addEventListener) { d.addEventListener(vis, function () { if (!hidden()) { tick(); } }, false); }
  tick();
})(window, document);
