/* edding – Offene Runden (Wunsch vom 24.12.2026): „Fremde dürfen mitspielen“ in Spielen mit eigener Lobby. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js und blockieren.js, vor dem Spiel laden. Server: api/_offen.php.

     OFFEN.liste(el, game, beitreten)   Liste „Offene Runden“ in el, frischt sich auf, solange el auf der Seite steht; Tipp -> beitreten(Kennung)
     OFFEN.schalter(v, host, mode)      HTML für die Lobby: Schalter für den Gastgeber, sonst der Hinweis, wenn er an ist. „Am Tisch“ und am Spieleabend nichts
     OFFEN.bind(el, fn)                 Schalter in el anschließen: fn(1 oder 0)
     OFFEN.tag(v, pid)                  Schildchen hinter dem Namen von Leuten, die über die Liste kamen
     OFFEN.start(game, beitreten, weiter)  Aufruf mit ?offen=KENNUNG (Hinweis von live.js oder Benachrichtigung): true = kümmert sich darum.
                                        weiter(Meldung) = doch nicht beitreten, Seite normal öffnen
   Der Stand v vom Server enthält offen (an?) und fremd (Spieler-Nummern).

   NEUES SPIEL ANBINDEN: siehe apps/maumau/maumau.js (Suche nach OFFEN) und den Kopf von api/_offen.php; offen.js in beiden index.html laden. */
(function (w, d) {
  "use strict";
  var FREMD = "Du spielst mit Leuten, die du vielleicht nicht kennst. Schreib nichts Persönliches.", cssDone = false, lauf = 0, server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function css() {
    if (cssDone) { return; }
    cssDone = true;
    var s = d.createElement("style"), t = ".of h3{font-size:16px;margin:12px 0 6px}.of p{margin:0 0 8px;font-size:14px;opacity:.8}" +
      ".of button{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;width:100%;min-height:48px;padding:8px 14px;margin:0 0 6px;border-radius:12px;font:inherit;font-size:16px;text-align:left;cursor:pointer;box-sizing:border-box}" +
      ".of button b{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.of button span{font-size:14px;margin:0 12px;white-space:nowrap}.of button i{font-style:normal;font-weight:700;font-size:15px}.of button:disabled{opacity:.5}" +
      ".of-s{margin:12px 0;padding:12px 14px;border-radius:12px;text-align:left}.of-s label{display:block;font-weight:700;font-size:16px;padding:4px 0;cursor:pointer}.of-s input{width:20px;height:20px;margin:0 10px 0 0;vertical-align:-4px}" +
      ".of-s p{margin:4px 0 0;font-size:14px;opacity:.85}.of-t{display:inline-block;font-size:12px;font-weight:400;font-style:normal;margin-left:6px;padding:1px 7px;border-radius:999px;white-space:nowrap}" +
      "html.d-metro .of button,html.d-metro .of-s,html.d-metro .of-t{border-radius:0}";
    if (s.styleSheet) { s.styleSheet.cssText = t; } else { s.appendChild(d.createTextNode(t)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) {
      w.UI.css(function (c) { return ".of button{background:" + c.sf2 + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.of button i{color:" + c.link + "}.of-s,.of-t{background:" + c.acs + "}"; });
    }
  }
  function hidden() { return !!(d.hidden || d.msHidden || d.webkitHidden); }
  /* Spieleabend (abend.js): dort legt der Server die Runden an */
  function abend() { try { return !!(w.localStorage.getItem("ab.id") && +w.sessionStorage.getItem("ab.nr")); } catch (e) { return false; } }
  function holen(game, cb) {
    var x = new XMLHttpRequest();
    x.open("GET", "/api/mp.php?a=runden&game=" + game + "&_=" + (+new Date()), true);
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      cb(x.status === 200 && r && r.runden ? r.runden : null);
    };
    x.send();
  }

  function liste(el, game, beitreten) {
    var ich = ++lauf, alt = null, weg = false;
    if (!el || !server || abend()) { return; }
    css();
    el.className = "of";
    el.onclick = function (e) {
      var t = (e || w.event).target || (e || w.event).srcElement;
      while (t && t !== el && !t.getAttribute("data-r")) { t = t.parentNode; }
      if (!t || t === el || weg) { return; }
      weg = true; t.disabled = true;
      setTimeout(function () { weg = false; t.disabled = false; }, 3000);   // falls der Beitritt nicht klappt und die Liste stehen bleibt
      beitreten(t.getAttribute("data-r"));
    };
    function zeigen(l) {
      var h = "<h3>Offene Runden</h3>", i;
      if (l.length) {
        h += "<p>" + FREMD + "</p>";
        for (i = 0; i < l.length; i++) { h += '<button type="button" data-r="' + esc(l[i].id) + '"><b>' + esc(l[i].name) + "</b><span>" + l[i].n + " von " + l[i].max + "</span><i>Mitspielen</i></button>"; }
      } else { h += "<p>Gerade sucht niemand Mitspieler. Du kannst selbst eine Runde erstellen und dort „Fremde dürfen mitspielen“ einschalten.</p>"; }
      if (h !== alt) { alt = h; el.innerHTML = h; }
    }
    function los() {
      if (ich !== lauf || !d.body.contains(el)) { return; }
      if (hidden()) { setTimeout(los, 2000); return; }
      holen(game, function (l) {
        if (ich !== lauf) { return; }
        if (l && !weg) { zeigen(l); }
        setTimeout(los, 5000);
      });
    }
    los();
  }

  function schalter(v, host, mode) {
    if (!server || mode === "tisch" || abend()) { return ""; }
    css();
    if (!host) { return v.offen ? '<div class="of-s"><b>Fremde dürfen mitspielen</b><p>Bis zum Start kann hier jeder ohne Code beitreten. Schreib nichts Persönliches.</p></div>' : ""; }
    return '<div class="of-s"><label><input type="checkbox" data-offen="1"' + (v.offen ? " checked" : "") + ">Fremde dürfen mitspielen</label><p>" +
      (v.offen ? "Deine Runde steht jetzt bei „Offene Runden“. Bis zum Start kann jeder ohne Code beitreten. Wen du entfernst, der kommt nicht wieder herein." :
        "Dann steht deine Runde bei „Offene Runden“, und bis zum Start kann jeder ohne Code beitreten.") + "</p></div>";
  }
  function bind(el, fn) {
    var e = el.querySelector("[data-offen]");
    if (e) { e.onchange = function () { try { e.blur(); } catch (x) {} fn(e.checked ? 1 : 0); }; }   // ohne Fokus, sonst halten manche Spiele die Lobby für „man tippt gerade“
  }
  function tag(v, pid) {
    var i;
    for (i = 0; v.fremd && i < v.fremd.length; i++) { if (v.fremd[i] === pid) { css(); return '<em class="of-t">zufällig dabei</em>'; } }
    return "";
  }

  function start(game, beitreten, weiter) {
    var m = /[?&]offen=([0-9a-f]{16})/.exec(w.location.search), push = /[?&]push=1/.test(w.location.search);
    if (!m || !server) { return false; }
    if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname); }
    if (!push || !w.BL) { beitreten(m[1]); return true; }                  // der Hinweis auf der Seite hat es schon gesagt
    holen(game, function (l) {                                              // die Benachrichtigung kann alt sein
      var i, r = null;
      for (i = 0; l && i < l.length; i++) { if (l[i].id === m[1]) { r = l[i]; } }
      if (!r) { weiter(l ? "Diese Runde ist nicht mehr offen." : ""); return; }
      w.BL.ask({ title: r.name + " sucht Mitspieler", text: r.title + ", " + r.n + " von " + r.max + ". " + FREMD, yes: "Mitspielen", no: "Nein", done: function (y) { if (y) { beitreten(m[1]); } else { weiter(""); } } });
    });
    return true;
  }
  w.OFFEN = { liste: liste, schalter: schalter, bind: bind, tag: tag, start: start };
})(window, document);
