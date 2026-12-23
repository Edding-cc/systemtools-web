/* edding – Zuschauen bei Online-Spielen (Wunsch vom 23.12.2026). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js und blockieren.js (Fenster); benutzt von mehrspieler.js und den
   Einstellungen. Die Runde selbst (mitlesen, anzeigen) steckt in mehrspieler.js, die Regeln im Server (api/_zuschauen.php).

   Zwei Schalter je Spieler, gespeichert auf dem Server am Nickname:
     watch  andere dürfen bei meinen Partien zuschauen (vor der ersten Online-Partie einmal gefragt, bis dahin aus)
     chat   Zuschauer dürfen den Chat mitlesen (beim ersten Zuschauer einmal gefragt, bis dahin aus)
     ZS.intro(next)         Fenster vor der ersten Online-Partie, falls noch nicht beantwortet; danach next()
     ZS.askChat(names)      „Chat für Zuschauer sichtbar?“
     ZS.settings(el)        die beiden Schalter für die Einstellungen
     ZS.list([Namen])       „Cem schaut zu“ / „2 schauen zu: Cem, Dana“ */
(function (w) {
  "use strict";
  var API = "/api/mp.php", asking = false;
  function ls(k) { try { return w.localStorage.getItem(k); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /* p = {} liest nur, {watch: 0/1} oder {chat: 0/1} setzt; cb(Fehler, {watch, chat}) */
  function prefs(p, cb) {
    var x = new XMLHttpRequest(), body = "a=watchset&token=" + encodeURIComponent(ls("lb.token") || ""), k;
    for (k in p) { if (Object.prototype.hasOwnProperty.call(p, k)) { body += "&" + k + "=" + (p[k] ? 1 : 0); } }
    x.open("POST", API, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 10000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && r && r.watch !== undefined) { cb(null, r); }
      else { cb((r && r.error) || (x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null); }
    };
    x.send(body);
  }

  /* Bei einem Server ohne diese Funktion oder einem Fehler geht es ohne Fenster weiter; Zuschauen bleibt dann aus */
  function intro(next) {
    if (!w.BL) { next(); return; }
    prefs({}, function (e, r) {
      if (e || r.watch !== null) { next(); return; }
      w.BL.ask({
        title: "Andere können zuschauen",
        html: "<p>Bei deinen Online-Partien können andere zuschauen, mit dem Code oder bei einer zufällig ausgewählten Partie. Sie sehen eure Nicknames und das Spiel, und ihr seht, wer zuschaut. Schaltet es einer von euch aus, geht es in dieser Partie nicht.</p>" +
          '<p><label class="zs-l"><input type="checkbox" checked> Andere dürfen zuschauen</label></p><p>Ändern kannst du das jederzeit in den Einstellungen.</p>',
        yes: "Weiter", no: false,
        done: function (y, box) { prefs({ watch: box.querySelector("input").checked }, function () { next(); }); }
      });
    });
  }

  function askChat(names) {
    if (asking || !w.BL) { return; }
    asking = true;
    w.BL.ask({
      title: "Chat für Zuschauer sichtbar?",
      text: list(names) + ". Mit „Ja“ können Zuschauer bei deinen Partien den Chat mitlesen, sobald alle Mitspieler zugestimmt haben. Sie sehen nur Nachrichten, die geschrieben werden, während sie zuschauen. " +
        "In den Einstellungen kannst du das ändern und auch das Zuschauen selbst ausschalten.",
      yes: "Ja", no: "Nein",
      done: function (y) { prefs({ chat: y }, function (e) { asking = !e; }); }      // bei einem Fehler fragt der nächste Stand noch einmal
    });
  }

  function list(n) { return n.length === 1 ? n[0] + " schaut zu" : n.length + " schauen zu: " + n.join(", "); }

  function settings(el) {
    if (!el) { return; }
    var card = el.parentNode;
    card.style.display = "none";
    if (!(w.UI && w.UI.onServer && w.XMLHttpRequest)) { return; }
    function sw(k, label, v) {
      return '<p style="margin:0 0 6px">' + label + '</p><div class="seg" data-k="' + k + '" role="group" aria-label="' + label + '" style="margin:0 0 12px"><button type="button" data-v="1" aria-pressed="' + (v === 1) + '">An</button>' +
        '<button type="button" data-v="0" aria-pressed="' + (v !== 1) + '">Aus</button></div>';
    }
    function draw(r, msg) {
      card.style.display = "";
      el.innerHTML = '<p class="muted" style="font-size:14px;margin:0 0 10px">Beides klappt nur, wenn es alle Mitspieler einer Partie erlauben, und gilt auf allen Geräten mit deinem Nickname. Eine Änderung wirkt sofort, auch in laufenden Partien.</p>' +
        sw("watch", "Andere dürfen zuschauen", r.watch) + (r.watch === null ? '<p class="muted" style="font-size:14px;margin:-6px 0 12px">Vor deiner nächsten Online-Partie wirst du dazu einmal gefragt.</p>' : "") +
        sw("chat", "Zuschauer dürfen den Chat mitlesen", r.chat) + (msg ? '<p role="status" style="font-size:14px;margin:0">' + esc(msg) + "</p>" : "");
      el.onclick = function (e) {
        var b = e ? e.target : w.event.srcElement, v = b && b.getAttribute && b.getAttribute("data-v"), p = {}, k;
        if (v == null) { return; }
        k = b.parentNode.getAttribute("data-k"); p[k] = v === "1";
        prefs(p, function (er, z) {
          draw(z || r, er);
          var f = el.querySelector('[data-k="' + k + '"] [data-v="' + v + '"]'); if (f) { f.focus(); }
        });
      };
    }
    /* Ohne Nickname oder bei einem Server ohne diese Funktion bleibt der Abschnitt ausgeblendet */
    if (ls("lb.token")) { prefs({}, function (e, r) { if (r) { draw(r); } }); }
  }

  w.ZS = { intro: intro, askChat: askChat, settings: settings, list: list };
})(window);
