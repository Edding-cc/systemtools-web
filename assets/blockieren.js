/* edding – Personen blockieren (Wunsch vom 22.12.2026). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js; benutzt von mehrspieler.js, werwolf.js und den Einstellungen.

   Jeder blockiert nur für sich. Gespeichert ist das auf dem Server am Spieler (api/_block.php), im Browser steht nichts davon.
     BL.ask({title, text, yes, no, done})   Frage über der Seite; done(true/false). Gibt {close} zurück (schließt ohne Antwort).
                                            html statt text = fertiges HTML; no: false = nur ein Knopf; done bekommt als zweites das Fenster.
                                            Eigenes Fenster statt confirm(), damit eine laufende Partie weiter „ich bin da“ meldet.
     BL.toggle(id, name, blocked, done)     nachfragen und blockieren bzw. aufheben; done(jetzt blockiert?) nur bei Erfolg
     BL.btn(attr, value, name)              HTML des Knopfs „⋯“ neben einem Namen
     BL.names([…])                          „Ben“, „Ben und Cem“
     BL.join(names, done)                   „… ist blockiert. Wirklich beitreten?“
     BL.settings(el)                        Liste „Blockierte Personen“ für die Einstellungen */
(function (w, d) {
  "use strict";
  var API = "/api/lb.php", cssDone = false;
  function ls(k) { try { return w.localStorage.getItem(k); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function post(params, cb) {
    var x = new XMLHttpRequest(), body = [], k;
    params.token = ls("lb.token") || "";
    for (k in params) { if (Object.prototype.hasOwnProperty.call(params, k) && params[k] != null) { body.push(k + "=" + encodeURIComponent(params[k])); } }
    x.open("POST", API, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 10000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && r) { cb(null, r, 200); }
      else { cb((r && r.error) || (x.status === 429 ? "Zu viele Anfragen – kurz warten" : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status); }
    };
    x.send(body.join("&"));
  }
  function css() {
    if (cssDone) { return; }
    cssDone = true;
    var s = d.createElement("style"), t = ".bl-bg{position:fixed;left:0;top:0;right:0;bottom:0;z-index:400;background:rgba(0,0,0,.6);overflow:auto;padding:16px}" +
      ".bl-box{max-width:400px;margin:18vh auto 0;padding:18px;border-radius:16px;font-size:16px;line-height:1.4;text-align:left;box-sizing:border-box}" +
      ".bl-box h3{margin:0 0 8px;font-size:18px}.bl-box p{margin:0 0 14px}.bl-box .btn{margin:0 8px 6px 0}.bl-err:empty{display:none}" +
      ".zs-l{display:block;padding:8px 0;font-weight:600;cursor:pointer}.zs-l input{width:20px;height:20px;margin:0 8px 0 0;vertical-align:-4px}" +
      ".bl-dots{display:inline-block;width:40px;height:36px;padding:0;margin:0;border:0;border-radius:10px;background:none;color:inherit;font:inherit;font-size:20px;font-weight:700;line-height:32px;text-align:center;cursor:pointer;vertical-align:middle;opacity:.8}" +
      ".bl-dots:hover,.bl-dots:focus{opacity:1;background:rgba(128,128,128,.2)}" +
      ".bl-show{display:inline-block;min-height:32px;padding:4px 0;margin:0;border:0;background:none;color:inherit;font:inherit;font-size:14px;text-align:left;text-decoration:underline;cursor:pointer;opacity:.85}" +
      ".bl-list{list-style:none;margin:0 0 10px;padding:0}.bl-list li{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:4px 0;border-bottom:1px solid rgba(128,128,128,.2)}" +
      ".bl-list b{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      "html.d-metro .bl-box,html.d-metro .bl-dots{border-radius:0}";
    if (s.styleSheet) { s.styleSheet.cssText = t; } else { s.appendChild(d.createTextNode(t)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(function (c) { return ".bl-box{background:" + c.bg + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.bl-err{color:" + c.err + "}"; }); }
  }
  function names(a) { return a.length > 1 ? a.slice(0, -1).join(", ") + " und " + a[a.length - 1] : a[0] || ""; }

  function ask(o) {
    css();
    var bg = d.createElement("div"), back = d.activeElement, open = true, bs;
    bg.className = "bl-bg";
    bg.innerHTML = '<div class="bl-box" role="alertdialog" aria-modal="true" aria-label="' + esc(o.title) + '"><h3>' + esc(o.title) + "</h3>" + (o.html || (o.text ? "<p>" + esc(o.text) + "</p>" : "")) +
      '<div><button type="button" class="btn">' + esc(o.yes) + '</button>' + (o.no === false ? "" : '<button type="button" class="btn tonal">' + esc(o.no || "Nein") + "</button>") + "</div></div>";
    d.body.appendChild(bg);
    bs = bg.getElementsByTagName("button");
    function close() {
      if (!open) { return; }
      open = false; bg.parentNode.removeChild(bg);
      try { if (back && back.focus && d.body.contains(back)) { back.focus(); } } catch (e) {}
    }
    function answer(v) { if (open) { close(); o.done(v, bg); } }
    bs[0].onclick = function () { answer(true); };
    if (bs[1]) { bs[1].onclick = function () { answer(false); }; }
    /* Tasten gehören der Frage, nicht dem Spiel dahinter; Tab bleibt im Fenster */
    bg.onkeydown = bg.onkeyup = bg.onkeypress = function (e) {
      e = e || w.event;
      if (e.stopPropagation) { e.stopPropagation(); }
      if (e.type !== "keydown") { return; }
      if (e.keyCode === 27 && bs[1]) { answer(false); }
      if (e.keyCode === 9) {
        var f = bg.querySelectorAll("input,button"), i = 0, k;
        for (k = 0; k < f.length; k++) { if (f[k] === d.activeElement) { i = k; } }
        e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
    };
    try { (bs[1] || bs[0]).focus(); } catch (e) {}
    return { close: close };
  }

  function toggle(id, name, blocked, done) {
    ask({
      title: blocked ? "Blockierung von " + name + " aufheben?" : name + " blockieren?",
      text: blocked ? "Nachrichten von " + name + " stehen dann wieder offen im Chat, und du wirst vor gemeinsamen Spielen nicht mehr gewarnt."
        : "Nachrichten von " + name + " sind dann im Chat zugeklappt, und vor gemeinsamen Spielen wirst du gefragt. " + name + " bekommt keinen Hinweis. Aufheben kannst du das hier oder in den Einstellungen.",
      yes: blocked ? "Aufheben" : "Blockieren", no: "Abbrechen",
      done: function (y) {
        if (!y) { return; }
        post({ a: blocked ? "unblock" : "block", id: id }, function (e) {
          if (e) { ask({ title: "Das hat nicht geklappt", text: e, yes: "Nochmal", no: "Schließen", done: function (n) { if (n) { toggle(id, name, blocked, done); } } }); return; }
          done(!blocked);
        });
      }
    });
  }

  function settings(el) {
    if (!el) { return; }
    var card = el.parentNode;
    card.style.display = "none";
    if (!(w.UI && w.UI.onServer && w.XMLHttpRequest)) { return; }
    css();
    function draw(list, msg, val) {
      var h = "", i;
      card.style.display = "";
      for (i = 0; i < list.length; i++) { h += "<li><b>" + esc(list[i]) + '</b><button type="button" class="btn text" data-i="' + i + '" aria-label="Blockierung von ' + esc(list[i]) + ' aufheben">Aufheben</button></li>'; }
      el.innerHTML = '<p class="muted" style="font-size:14px;margin:0 0 10px">Nachrichten dieser Personen sind im Chat zugeklappt, und vor gemeinsamen Online-Spielen wirst du gefragt. Sie bekommen keinen Hinweis. Die Liste gilt auf allen Geräten mit deinem Nickname.</p>' +
        (h ? '<ul class="bl-list">' + h + "</ul>" : "<p>Du hast niemanden blockiert.</p>") +
        '<input type="text" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nickname" aria-label="Nickname der Person"><p class="bl-err" role="status" style="font-size:14px;margin:6px 0">' + esc(msg || "") + "</p>" +
        '<div class="row" style="margin-top:8px"><button type="button" class="btn tonal">Blockieren</button></div>';
      var inp = el.getElementsByTagName("input")[0], bs = el.getElementsByTagName("button"), go = bs[bs.length - 1];
      inp.value = val || "";
      function send(p, v) {
        for (var k = 0; k < bs.length; k++) { bs[k].disabled = true; }
        post(p, function (e, r) { draw(r ? r.blocks : list, e, e ? v : ""); });
      }
      function add() {
        var n = String(inp.value || "").replace(/^\s+|\s+$/g, "");
        if (n) { send({ a: "block", name: n }, n); } else { inp.focus(); }
      }
      go.onclick = add;
      inp.onkeydown = function (e) { e = e || w.event; if (e.keyCode === 13) { add(); } };
      for (i = 0; i < list.length; i++) { bs[i].onclick = function () { send({ a: "unblock", name: list[+this.getAttribute("data-i")] }); }; }
    }
    /* Ohne Nickname (401) oder bei einem Server ohne diese Funktion bleibt der Abschnitt ausgeblendet */
    post({ a: "blocks" }, function (e, r) { if (r && r.blocks) { draw(r.blocks); } });
  }

  w.BL = {
    ask: ask, toggle: toggle, names: names, settings: settings,
    btn: function (attr, val, name) { css(); return '<button type="button" class="bl-dots" ' + attr + '="' + esc(val) + '" aria-label="' + esc(name) + ': blockieren oder Blockierung aufheben">⋯</button>'; },
    join: function (list, done) { return ask({ title: names(list) + (list.length > 1 ? " sind" : " ist") + " blockiert", text: "Wirklich beitreten?", yes: "Beitreten", no: "Nein", done: done }); }
  };
})(window, document);
