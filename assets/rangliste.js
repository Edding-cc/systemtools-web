/* edding – Ranglisten-Anbindung für die Spiele. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js (UI.onServer).

   Nur auf dem eigenen Server aktiv (Schnittstelle /api/lb.php). Auf GitHub Pages passiert nichts.
   Der Nickname gilt für alle Spiele beider App-Sammlungen auf diesem Gerät:
     lb.token  Geräte-Schlüssel (der Server speichert nur dessen Hash). Der Server legt ihn zusätzlich in
               ein HttpOnly-Cookie; löscht der Browser den lokalen Speicher (Safari nach 7 Tagen), holt
               a=me ihn von dort zurück. Für weitere Geräte/Adressen gibt es einen Übertragungscode.
     lb.name   zuletzt bekannter Nickname (nur zur Anzeige)
     lb.ask    "0" = nach Spielende nicht mehr nach einem Nickname fragen

   Neue Abzeichen (Antwort „erfolge“, api/_erfolge.php) zeigt erfolge.js; die Datei wird erst dann geladen.

   Spiele rufen nach einem gewerteten Ergebnis auf:
     LBC.submit("tetris", 12345, null, "Tetris", "")
     LBC.submit("memory.8", züge, sekunden, "Memory", "16 Karten")
   Sechster Wert (optional, Tagesaufgabe): {post: weitere Felder für den Server, text(r): Satz statt „Neuer Bestwert …“,
     kurz: zweite Zeile der Meldung, done(r): nach dem Eintragen, force: auch fragen, wenn „Nicht mehr fragen“ gewählt ist} */
(function (w, d) {
  "use strict";
  var API = "/api/lb.php";
  var enabled = !!(w.UI && w.UI.onServer && w.XMLHttpRequest);

  function ls(k, v) {
    try {
      if (v === undefined) { return w.localStorage.getItem(k); }
      if (v === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, v); }
    } catch (e) {}
    return null;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function post(params, cb) {
    var x = new XMLHttpRequest(), body = [], k;
    for (k in params) { if (Object.prototype.hasOwnProperty.call(params, k) && params[k] != null) { body.push(k + "=" + encodeURIComponent(params[k])); } }
    x.open("POST", API, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 10000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var data = null;
      try { data = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && data) { cb(null, data, 200); }
      else { cb((data && data.error) || (x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status); }
    };
    x.ontimeout = function () { cb("Zeitüberschreitung", null, 0); };
    x.send(body.join("&"));
  }
  var NAME_RE = /^[^\s<>"'&;\\\/]{1}[^<>"'&;\\\/]{0,14}[^\s<>"'&;\\\/]$/;
  function nameError(n) {
    if (n.length < 3 || n.length > 15) { return "Der Nickname braucht 3 bis 15 Zeichen."; }
    if (!NAME_RE.test(n) || /\s\s/.test(n)) { return "Erlaubt sind Buchstaben, Ziffern, Leerzeichen sowie _ . -"; }
    return "";
  }

  /* ---------- Meldung in der Kopfzeile ----------
     Der Platz steht neben dem Titel in der Kopfzeile und verdeckt so weder Spielfeld noch Knöpfe. Auf schmalen
     Bildschirmen tritt er für die Zeit an die Stelle des Titels, im Vollbild und bei weggescrollter Kopfzeile
     steht er oben am Rand. Farben: style.css bzw. common.js (WP-Version). */
  var CHIP_CSS = "#lbChip{display:block;-webkit-box-sizing:border-box;box-sizing:border-box;max-width:320px;padding:4px 14px;border-radius:12px;overflow:hidden;" +
    "text-decoration:none;text-align:center;line-height:1.25;white-space:nowrap}" +
    "#lbChip b,#lbChip span{display:block;overflow:hidden;text-overflow:ellipsis}#lbChip b{font-size:16px}#lbChip span{font-size:12px}" +
    "#lbChip.lb-mitte{position:absolute;left:50%;top:50%;-ms-transform:translate(-50%,-50%);-webkit-transform:translate(-50%,-50%);transform:translate(-50%,-50%)}" +
    "#lbChip.lb-titel{position:absolute;top:50%;-ms-transform:translateY(-50%);-webkit-transform:translateY(-50%);transform:translateY(-50%);padding:4px 2px}" +
    "#lbChip.lb-rand{position:fixed;z-index:80;left:50%;top:6px;-ms-transform:translateX(-50%);-webkit-transform:translateX(-50%);transform:translateX(-50%);box-shadow:0 4px 16px rgba(0,0,0,.35)}";
  var chip = null, chipTitle = null, chipTimer = 0;
  function chipClose() {
    clearTimeout(chipTimer);
    if (chip && chip.parentNode) { chip.parentNode.removeChild(chip); }
    if (chipTitle) { chipTitle.style.visibility = ""; }
    chip = chipTitle = null;
  }
  function chipPlace() {
    if (!chip) { return; }
    var wrap = d.querySelector("header.top .wrap"), h1 = wrap && wrap.getElementsByTagName("h1")[0], hr, tr, mid, right, i, k, b;
    if (chipTitle) { chipTitle.style.visibility = ""; chipTitle = null; }
    chip.style.left = chip.style.width = "";
    hr = wrap && wrap.getBoundingClientRect();
    if (!h1 || !hr.height || hr.bottom < 50) { chip.className = "lb-rand"; d.body.appendChild(chip); return; }
    wrap.parentNode.appendChild(chip);
    chip.className = "lb-mitte";
    /* Platz in der Mitte: rechts vom Titeltext und links vom ersten Knopf? */
    tr = d.createRange(); tr.selectNodeContents(h1); tr = tr.getBoundingClientRect();
    right = hr.right; k = wrap.children;
    for (i = 0; i < k.length; i++) {
      b = k[i].getBoundingClientRect();
      if (b.width && b.left >= h1.getBoundingClientRect().right - 1 && b.left < right) { right = b.left; }
    }
    mid = chip.getBoundingClientRect();
    if (mid.left > tr.right + 12 && mid.right < right - 8) { return; }
    b = h1.getBoundingClientRect();
    chip.className = "lb-titel";
    chip.style.left = (b.left - wrap.parentNode.getBoundingClientRect().left) + "px";
    chip.style.width = Math.max(104, Math.min(b.width, 220)) + "px";
    chipTitle = h1; h1.style.visibility = "hidden";
  }
  /* oben: „Platz 3“, unten: kurzer Zusatz, lang: ganzer Satz für Vorleseprogramme und Mauszeiger */
  function chipShow(oben, unten, lang, href, ms) {
    ensureCss(); close(); chipClose();
    chip = d.createElement("a"); chip.id = "lbChip"; chip.href = href;
    chip.setAttribute("role", "status"); chip.setAttribute("aria-label", lang + " Rangliste ansehen"); chip.title = lang;
    chip.innerHTML = "<b>" + esc(oben) + "</b><span>" + esc(unten) + "</span>";
    chipPlace();
    chipTimer = setTimeout(chipClose, ms);
  }
  w.addEventListener("resize", chipPlace, false);

  /* ---------- Fenster unten am Bildschirm (nur noch für die Frage nach dem Nickname) ---------- */
  var BASE_CSS = "#lbPanel{position:fixed;left:12px;right:12px;bottom:12px;z-index:80;max-width:440px;margin:0 auto;padding:16px 16px 12px;" +
    "box-shadow:0 12px 40px rgba(0,0,0,.45)}#lbPanel h3{margin:0 24px 6px 0;font-size:17px}#lbPanel p{margin:0 0 10px;font-size:15px}" +
    "#lbPanel .lb-x{position:absolute;right:6px;top:6px;width:40px;height:40px;border:0;background:none;cursor:pointer;font-size:22px;line-height:40px;color:inherit;padding:0}" +
    "#lbPanel .lb-err{font-size:14px;min-height:20px;margin:6px 0 0}#lbPanel .lb-row{margin-top:10px}#lbPanel .lb-row .btn{margin:0 8px 6px 0}" +
    "#lbPanel label.lb-ask{display:block;font-size:14px;margin-top:4px;cursor:pointer}#lbPanel label.lb-ask input{width:auto;margin-right:6px;vertical-align:middle}" +
    "#lbPanel .lb-rank{font-size:40px;font-weight:700;line-height:1.1}";
  var panel = null;
  function ensureCss() {
    if (d.getElementById("lbcss")) { return; }
    var s = d.createElement("style"); s.id = "lbcss";
    if (s.styleSheet) { s.styleSheet.cssText = BASE_CSS + CHIP_CSS; } else { s.appendChild(d.createTextNode(BASE_CSS + CHIP_CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
  }
  function close() {
    if (panel && panel.parentNode) { panel.parentNode.removeChild(panel); }
    panel = null;
  }
  function open(html) {
    ensureCss(); close(); chipClose();
    panel = d.createElement("div");
    panel.id = "lbPanel"; panel.className = "card lb-panel";
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-live", "polite");
    panel.innerHTML = '<button type="button" class="lb-x" aria-label="Schließen">×</button>' + html;
    d.body.appendChild(panel);
    panel.getElementsByTagName("button")[0].onclick = close;
    return panel;
  }
  function $p(sel) { return panel ? panel.querySelector(sel) : null; }

  function rankLink(game) {
    return "/ranglisten/" + (game ? "#" + encodeURIComponent(game) : "");
  }

  /* Nur ein neuer Bestwert wird gemeldet; sonst schließt sich höchstens das Fenster mit der Nickname-Frage. */
  function showResult(r, game, variant, more) {
    if (!r.improved) { close(); return; }
    var satz = more && more.text ? more.text(r) : "Neuer Bestwert für " + r.name + " eingetragen.";
    chipShow("Platz " + r.rank, (more && more.kurz) || "Neuer Bestwert",
      game + (variant ? " · " + variant : "") + ": Platz " + r.rank + ". " + satz, rankLink(game), 9000);
  }

  /* erfolge.js liegt neben dieser Datei */
  function withErf(cb) {
    if (w.ERF) { cb(); return; }
    var l = d.getElementsByTagName("script"), src = "", i, s;
    for (i = 0; i < l.length; i++) { if (/rangliste\.js/.test(l[i].src)) { src = l[i].src.replace(/rangliste\.js.*$/, "erfolge.js"); } }
    s = d.createElement("script"); s.src = src; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }

  function send(board, value, tiebreak, game, variant, more) {
    var p = { a: "submit", token: ls("lb.token"), board: board, value: value, tiebreak: tiebreak, erf: 1 }, k;
    if (more && more.post) { for (k in more.post) { if (Object.prototype.hasOwnProperty.call(more.post, k)) { p[k] = more.post[k]; } } }
    post(p, function (err, r, status) {
      if (err) {
        if (status === 401) { ls("lb.token", null); ls("lb.name", null); ask(board, value, tiebreak, game, variant, more); return; }
        chipShow("Kein Eintrag", err, "Ergebnis nicht eingetragen: " + err + ".", rankLink(game), 6000);
        return;
      }
      if (r.token) { ls("lb.token", r.token); }
      ls("lb.name", r.name);
      showResult(r, game, variant, more);
      if (more && more.done) { more.done(r); }
      if (r.erfolge && r.erfolge.neu.length) { withErf(function () { setTimeout(function () { w.ERF.show(r.erfolge); }, 900); }); }   // nach dem Schlusston
    });
  }

  /* Eingabe für einen Übertragungscode in el; done(name) nach Erfolg */
  function claimForm(el, done) {
    el.innerHTML = '<input type="text" class="lb-code" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="z. B. K7MP-Q2XA" aria-label="Übertragungscode" style="text-transform:uppercase;letter-spacing:.1em">' +
      '<p class="lb-err err" style="font-size:14px;min-height:20px;margin:6px 0"></p>' +
      '<div class="lb-row row"><button type="button" class="btn">Übernehmen</button></div>';
    var inp = el.getElementsByTagName("input")[0], er = el.getElementsByTagName("p")[0], b = el.getElementsByTagName("button")[0];
    function go() {
      var c = String(inp.value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (c.length !== 8) { er.innerHTML = "Der Code hat 8 Zeichen."; return; }
      b.disabled = true; er.innerHTML = "";
      post({ a: "claim", code: c }, function (err, r) {
        b.disabled = false;
        if (err) { er.innerHTML = esc(err); return; }
        ls("lb.token", r.token); ls("lb.name", r.name); ls("lb.ask", null);
        done(r.name);
      });
    }
    b.onclick = go;
    /* Minus nach dem 4. Zeichen selbst setzen; beim Löschen nicht gleich wieder anhängen */
    var vorher = 0;
    inp.oninput = function () {
      var v = inp.value, c = v.replace(/[^A-Za-z0-9]/g, "").slice(0, 8), pos = v.length, n;
      try { pos = inp.selectionStart; } catch (x) { }
      n = v.slice(0, pos).replace(/[^A-Za-z0-9]/g, "").length;   // Zeichen vor dem Cursor
      if (c.length > 4 || (c.length === 4 && v.length > vorher)) { c = c.slice(0, 4) + "-" + c.slice(4); }
      if (c !== v) {
        if (n > 4 || (n === 4 && v.length > vorher)) { n++; }
        inp.value = c;
        try { inp.setSelectionRange(n, n); } catch (x2) { }
      }
      vorher = c.length;
    };
    inp.onkeydown = function (e) { e = e || w.event; if (e.stopPropagation) { e.stopPropagation(); } if (e.keyCode === 13) { go(); } };
  }

  function ask(board, value, tiebreak, game, variant, more) {
    open("<h3>In die Rangliste eintragen?</h3>" +
      "<p>Wähle einen Nickname. Er gilt für alle Spiele auf diesem Gerät und kann von niemand anderem benutzt werden.</p>" +
      '<input type="text" id="lbName" maxlength="15" autocomplete="nickname" autocapitalize="off" spellcheck="false" placeholder="Nickname" aria-label="Nickname">' +
      '<p class="lb-err err" id="lbErr"></p>' +
      '<div class="lb-row"><button type="button" class="btn" id="lbGo">Eintragen</button><button type="button" class="btn text" id="lbNo">Nicht jetzt</button></div>' +
      '<label class="lb-ask"><input type="checkbox" id="lbNever"> Nicht mehr fragen</label>' +
      '<p style="margin:10px 0 0;font-size:14px"><a href="#" id="lbHave">Ich habe schon einen Nickname (Code eingeben)</a></p>');
    var inp = $p("#lbName"), errEl = $p("#lbErr"), go = $p("#lbGo");
    function fail(m) { errEl.innerHTML = esc(m); go.disabled = false; }
    function submitName() {
      var n = String(inp.value || "").replace(/^\s+|\s+$/g, ""), e = nameError(n);
      if (e) { fail(e); return; }
      go.disabled = true; errEl.innerHTML = "";
      post({ a: "register", name: n }, function (err, r, status) {
        if (err) { fail(status === 409 ? "„" + n + "“ ist schon vergeben. Bitte einen anderen wählen." : err); return; }
        ls("lb.token", r.token); ls("lb.name", r.name);
        send(board, value, tiebreak, game, variant, more);
      });
    }
    go.onclick = submitName;
    inp.onkeydown = function (e) { e = e || w.event; if (e.stopPropagation) { e.stopPropagation(); } if (e.keyCode === 13) { submitName(); } };
    $p("#lbNo").onclick = function () { if ($p("#lbNever").checked) { ls("lb.ask", "0"); } close(); };
    $p("#lbHave").onclick = function () {
      open("<h3>Nickname übernehmen</h3><p>Auf dem Gerät mit deinem Nickname unter Einstellungen → Rangliste „Auf weiterem Gerät nutzen“ antippen und den Code hier eingeben.</p><div id=\"lbClaim\"></div>");
      claimForm($p("#lbClaim"), function () { send(board, value, tiebreak, game, variant, more); });
      return false;
    };
  }

  /* Ergebnis melden. tiebreak: null, wenn die Rangliste keinen Zweitwert hat. */
  function submit(board, value, tiebreak, game, variant, more) {
    if (!enabled || !(value > 0)) { return; }
    value = Math.round(value);
    if (tiebreak != null) { tiebreak = Math.max(0, Math.round(tiebreak)); }
    if (ls("lb.token")) { send(board, value, tiebreak, game, variant, more); return; }
    post({ a: "me" }, function (err, r) {
      if (r && r.token) { ls("lb.token", r.token); ls("lb.name", r.name); send(board, value, tiebreak, game, variant, more); }
      else if (ls("lb.ask") !== "0" || (more && more.force)) { ask(board, value, tiebreak, game, variant, more); }
    });
  }

  /* Abschnitt für die Einstellungen: Nickname anzeigen, festlegen, ändern; Nachfrage ein/aus */
  function settings(el) {
    if (!el) { return; }
    if (!enabled) { el.innerHTML = '<p class="muted">Ranglisten gibt es nur, wenn die Apps vom edding-Server geladen werden.</p>'; return; }
    var prof = null;   // Profil für alle sichtbar? null = Server kennt noch keine Profile
    function draw(name, msg) {
      var token = ls("lb.token");
      el.innerHTML = (token ? "<p>Dein Nickname: <b>" + esc(name || ls("lb.name") || "…") + "</b></p>" : "<p>Noch kein Nickname auf diesem Gerät.</p>") +
        '<input type="text" id="lbSetName" maxlength="15" autocapitalize="off" spellcheck="false" placeholder="' + (token ? "Neuer Nickname" : "Nickname") + '" aria-label="Nickname">' +
        '<p class="err" id="lbSetErr" style="font-size:14px;min-height:20px;margin:6px 0">' + esc(msg || "") + "</p>" +
        '<div class="row"><button type="button" class="btn" id="lbSetGo">' + (token ? "Ändern" : "Festlegen") + "</button>" +
        '<a class="btn text" href="/ranglisten/">Ranglisten ansehen</a></div>' +
        '<label class="switch"><span>Nach Spielende fragen, ob das Ergebnis eingetragen werden soll</span>' +
        '<input type="checkbox" id="lbSetAsk"' + (ls("lb.ask") === "0" ? "" : " checked") + "></label>" +
        (token && prof !== null
          ? '<p style="margin:14px 0 6px"><b>Erfolge und Profil</b></p><label class="switch"><span>Mein Profil für alle zeigen: Abzeichen, Ranglistenplätze und Online-Wertung unter meinem Nickname</span>' +
            '<input type="checkbox" id="lbSetProf"' + (prof ? " checked" : "") + '></label><p class="err" id="lbProfErr" style="font-size:14px;margin:0"></p>' +
            '<div class="row"><a class="btn tonal" href="/profil/">Mein Profil ansehen</a></div>' : "") +
        (token
          ? '<p style="margin:14px 0 6px"><b>Auf weiterem Gerät nutzen</b></p><p class="muted" style="margin:0 0 8px">Erzeugt einen Code, mit dem du diesen Nickname auf einem anderen Gerät oder Browser übernimmst.</p>' +
            '<div class="row"><button type="button" class="btn tonal" id="lbLink">Code erzeugen</button></div><div id="lbLinkOut"></div>'
          : '<p style="margin:14px 0 6px"><b>Schon einen Nickname?</b></p><p class="muted" style="margin:0 0 8px">Auf dem anderen Gerät unter Einstellungen → Rangliste einen Code erzeugen und hier eingeben.</p><div id="lbClaimSet"></div>');
      var inp = el.querySelector("#lbSetName"), b = el.querySelector("#lbSetGo"), er = el.querySelector("#lbSetErr");
      el.querySelector("#lbSetAsk").onchange = function () { ls("lb.ask", this.checked ? null : "0"); };
      if (el.querySelector("#lbSetProf")) {
        el.querySelector("#lbSetProf").onchange = function () {
          var c = this, an = c.checked, er = el.querySelector("#lbProfErr");
          c.disabled = true; er.innerHTML = "";
          post({ a: "sichtbar", token: token, on: an ? 1 : 0 }, function (err) {
            c.disabled = false;
            if (err) { c.checked = !an; er.innerHTML = "Nicht gespeichert: " + esc(err); } else { prof = an; }
          });
        };
      }
      if (token) {
        el.querySelector("#lbLink").onclick = function () {
          var lb = this, out = el.querySelector("#lbLinkOut");
          lb.disabled = true;
          post({ a: "link", token: token }, function (err, r) {
            lb.disabled = false;
            out.innerHTML = err ? '<p class="err">' + esc(err) + "</p>"
              : '<p style="font-size:28px;font-weight:700;letter-spacing:.12em;margin:10px 0 4px">' + esc(r.code) + "</p>" +
                '<p class="muted" style="margin:0">Gilt ' + r.minutes + " Minuten und nur einmal. Auf dem anderen Gerät unter Einstellungen → Rangliste → „Schon einen Nickname?“ eingeben.</p>";
          });
        };
      } else {
        claimForm(el.querySelector("#lbClaimSet"), function (n) { draw(n); fresh(); });
      }
      b.onclick = function () {
        var n = String(inp.value || "").replace(/^\s+|\s+$/g, ""), e = nameError(n);
        if (e) { er.innerHTML = esc(e); return; }
        b.disabled = true;
        var p = token ? { a: "rename", token: token, name: n } : { a: "register", name: n };
        post(p, function (err, r, status) {
          b.disabled = false;
          if (err) {
            if (status === 401) { ls("lb.token", null); draw(null, "Dieses Gerät ist nicht mehr bekannt. Bitte neu festlegen."); return; }
            er.innerHTML = esc(status === 409 ? "„" + n + "“ ist schon vergeben." : err); return;
          }
          if (r.token) { ls("lb.token", r.token); }
          ls("lb.name", r.name); draw(r.name);
          if (!token) { fresh(); }
        });
      };
    }
    draw();
    /* Mit Schlüssel: Namen auffrischen. Ohne: beim Server nachfragen, ob das Cookie den Schlüssel noch kennt. */
    function fresh() {
      post({ a: "me", token: ls("lb.token") }, function (err, r, status) {
        if (r) { if (r.token) { ls("lb.token", r.token); } ls("lb.name", r.name); if (r.profil !== undefined) { prof = r.profil; } draw(r.name); }
        else if (status === 401 && ls("lb.token")) { ls("lb.token", null); draw(); }
      });
    }
    fresh();
  }

  w.LBC = { enabled: enabled, submit: submit, settings: settings, close: function () { close(); chipClose(); } };
})(window, document);
