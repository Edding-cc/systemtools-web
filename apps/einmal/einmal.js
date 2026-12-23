/* Einmal-Nachricht schreiben (ES5, in beiden Sammlungen gleich). Verschlüsselung und Server: assets/einmal.js, Lesen: Seite /e/ auf dem Server.
   Der Browser merkt sich unter „einmal“ nur Kennung und Lösch-Schlüssel, nie den Link: wer das Gerät später benutzt, kann nichts öffnen. */
(function () {
  "use strict";
  var root = document.getElementById("em"), E = window.EINMAL;
  var art = "text", dauer = 1440, datei = null, busy = false, timer = 0, letzte = null;
  var mine = store.get("einmal", []);
  if (!(mine instanceof Array)) { mine = []; }

  function $id(i) { return document.getElementById(i); }
  function now() { return Math.floor(new Date().getTime() / 1000); }
  function press(sel, attr, v) { var b = root.querySelectorAll(sel), i; for (i = 0; i < b.length; i++) { b[i].setAttribute("aria-pressed", b[i].getAttribute(attr) === String(v) ? "true" : "false"); } }

  if (!(window.UI && UI.onServer) || !E || !E.ok()) {
    root.innerHTML = '<div class="card"><p style="margin:0">' + (E && !E.ok() ? "Dieser Browser kann die Nachricht nicht sicher verschlüsseln." : "Einmal-Nachrichten gehen nur auf dem edding-Server (edding.sytes.net).") + "</p></div>";
    return;
  }

  root.innerHTML =
    '<div id="emNeu">' +
      '<div class="seg em-seg" id="emArt" role="group" aria-label="Art"><button type="button" data-a="text">Text</button><button type="button" data-a="datei">Datei</button></div>' +
      '<div class="card">' +
        '<div id="emText"><label class="fld" for="emTxt">Nachricht</label><textarea id="emTxt" rows="6" maxlength="' + E.MAX_TEXT + '" autocomplete="off" spellcheck="false"></textarea><div class="muted em-klein" id="emN"></div></div>' +
        '<div id="emDatei" hidden><div class="em-wahl"><b id="emName">Datei wählen</b><span class="muted em-klein" id="emGr">Höchstens 10 MB</span><input type="file" id="emFile" aria-label="Datei wählen"></div></div>' +
        '<label class="fld em-ab" for="emPw">Passwort (freiwillig)</label><input type="text" id="emPw" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="200">' +
        '<p class="muted em-klein" style="margin:4px 0 0">Schick es auf einem anderen Weg als den Link.</p>' +
        '<div class="fld em-ab">Gültig</div><div class="seg" id="emDauer" role="group" aria-label="Gültig"><button type="button" data-d="60">1 Stunde</button><button type="button" data-d="1440">1 Tag</button></div>' +
      "</div>" +
      '<button type="button" class="btn em-los" id="emLos">Link erstellen</button>' +
      '<p class="err em-klein" id="emErr" role="alert"></p>' +
    "</div>" +
    '<div class="card" id="emFertig" hidden></div>' +
    '<div id="emListe"></div>' +
    '<p class="muted em-klein">Die Nachricht wird auf deinem Gerät verschlüsselt. Der Schlüssel steckt nur im Link, der Server bekommt ihn nicht. Nach dem ersten Öffnen, nach Ablauf oder bei einem Neustart des Servers ist sie weg. Wer den Link hat, kann sie öffnen.</p>';

  /* ---------- Schreiben ---------- */
  function zaehlen() { $id("emN").textContent = nf($id("emTxt").value.length, 0) + " von " + nf(E.MAX_TEXT, 0) + " Zeichen"; }
  function setArt(a) { art = a; press("#emArt button", "data-a", a); $id("emText").hidden = a !== "text"; $id("emDatei").hidden = a !== "datei"; $id("emErr").textContent = ""; }
  function setDauer(d) { dauer = +d; press("#emDauer button", "data-d", d); }
  function wahl(f) {
    datei = f && f.size <= E.MAX_DATEI && f.size > 0 ? f : null;
    $id("emErr").textContent = f && !datei ? (f.size ? "Die Datei ist " + E.gross(f.size) + " groß, höchstens 10 MB gehen." : "Die Datei ist leer.") : "";
    $id("emName").textContent = datei ? datei.name : "Datei wählen";
    $id("emGr").textContent = datei ? E.gross(datei.size) : "Höchstens 10 MB";
  }
  function setBusy(on) {
    var l = root.querySelectorAll("#emNeu button, #emNeu input, #emNeu textarea"), i;
    busy = on;
    for (i = 0; i < l.length; i++) { l[i].disabled = on; }
    $id("emLos").textContent = on ? "Einen Moment …" : "Link erstellen";
  }
  function fehler(t) { setBusy(false); $id("emErr").textContent = t; }

  function senden(o) {
    o.pw = $id("emPw").value; o.min = dauer;
    o.step = function (p) { $id("emLos").textContent = (p < 0.5 ? "Verschlüsseln … " : "Senden … ") + Math.round(p * 100) + " %"; };
    E.senden(o, function (err, r) {
      if (err) { fehler(err); return; }
      setBusy(false);
      mine.unshift({ id: r.id, weg: r.weg, bis: r.bis, seit: now(), t: o.t, n: o.t === "datei" ? o.n : "", st: "offen" });
      mine = mine.slice(0, 50); store.set("einmal", mine);
      letzte = { id: r.id, link: r.link, bis: r.bis, pw: !!o.pw };
      $id("emTxt").value = ""; $id("emPw").value = ""; $id("emFile").value = ""; wahl(null); zaehlen();
      fertig(); liste();
      window.scrollTo(0, 0);
    });
  }
  function los() {
    var t = $id("emTxt").value, r;
    if (busy) { return; }
    $id("emErr").textContent = "";
    if (art === "text") {
      if (!t.replace(/\s/g, "")) { fehler("Schreib erst eine Nachricht."); return; }
      setBusy(true); senden({ t: "text", data: t });
      return;
    }
    if (!datei) { fehler("Wähle erst eine Datei."); return; }
    setBusy(true);
    r = new FileReader();
    r.onload = function () { senden({ t: "datei", n: datei.name, data: new Uint8Array(r.result) }); };
    r.onerror = function () { fehler("Die Datei lässt sich nicht lesen."); };
    r.readAsArrayBuffer(datei);
  }

  /* ---------- Link zeigen ---------- */
  function qr(el) {
    var s, q;
    if (window.qrcode) {
      try { q = window.qrcode(0, "M"); q.addData(letzte.link); q.make(); el.innerHTML = '<img alt="QR-Code zum Link" src="' + q.createDataURL(5, 10) + '">'; } catch (e) {}
      return;
    }
    s = document.createElement("script"); s.src = (window.ROOT || "../../") + "assets/qrcode.js";
    s.onload = function () { if (letzte && $id("emQr")) { qr($id("emQr")); } };
    document.body.appendChild(s);
  }
  function fertig() {
    var el = $id("emFertig");
    el.hidden = !letzte; $id("emNeu").hidden = !!letzte;
    if (!letzte) { el.innerHTML = ""; return; }
    el.innerHTML = '<h3 style="margin-top:0">Dein Link ist fertig</h3><p>Er lässt sich genau einmal öffnen und gilt bis ' + E.zeit(letzte.bis) + ". Öffne ihn nicht selbst, sonst ist die Nachricht weg." + (letzte.pw ? " Das Passwort schickst du am besten auf einem anderen Weg." : "") + "</p>" +
      '<div class="em-link mono" id="emLink"></div><div class="em-kn"><button type="button" class="btn" id="emCopy">Kopieren</button>' +
      (navigator.share ? '<button type="button" class="btn tonal" id="emShare">Teilen</button>' : "") + '<button type="button" class="btn tonal" id="emNoch">Neue Nachricht</button></div>' +
      '<div class="em-qr" id="emQr"></div><p class="muted em-klein" style="margin-bottom:0">Der Link steht nur hier. Verlässt du die Seite, lässt er sich nicht noch einmal anzeigen.</p>';
    $id("emLink").textContent = letzte.link;
    $id("emCopy").onclick = function () { copy(letzte.link); };
    if ($id("emShare")) { $id("emShare").onclick = function () { var p = navigator.share({ url: letzte.link }); if (p && p.then) { p.then(null, function () {}); } }; }
    $id("emNoch").onclick = function () { letzte = null; fertig(); };
    qr($id("emQr"));
  }

  /* ---------- Eigene Nachrichten ---------- */
  function stand(m) {
    if (m.st === "geoeffnet") { return "Geöffnet " + E.zeit(m.am); }
    if (m.st === "geloescht") { return "Von dir gelöscht " + E.zeit(m.am); }
    if (m.st === "passwort") { return "Gelöscht " + E.zeit(m.am) + ", 5-mal falsches Passwort"; }
    if (m.st === "unbekannt") { return "Nicht mehr da, der Server wurde neu gestartet"; }
    return m.bis <= now() ? "Abgelaufen, wurde nicht geöffnet" : "Noch nicht geöffnet, gilt bis " + E.zeit(m.bis);
  }
  function liste() {
    var h = "", i, m, keep = [];
    for (i = 0; i < mine.length; i++) { if (mine[i] && mine[i].bis > now() - 86400) { keep.push(mine[i]); } }   // einen Tag nach dem Ablauf vergessen
    if (keep.length !== mine.length) { mine = keep; store.set("einmal", mine); }
    for (i = 0; i < mine.length; i++) {
      m = mine[i];
      h += '<div class="list-item em-z"><div class="grow"><b>' + (m.t === "datei" ? esc(m.n) : "Text") + "</b><small>Erstellt " + E.zeit(m.seit) + "</small><small" + (m.st === "geoeffnet" ? ' class="ok"' : "") + ">" + stand(m) + "</small></div>" +
        (m.st === "offen" && m.bis > now() ? '<button type="button" class="btn tonal" data-weg="' + esc(m.id) + '">Löschen</button>' : "") + "</div>";
    }
    $id("emListe").innerHTML = h ? '<h2>Deine Nachrichten</h2><div class="card">' + h + "</div>" : "";
  }
  function fragen() {
    var ids = [], i;
    clearTimeout(timer);
    for (i = 0; i < mine.length; i++) { if (mine[i].st === "offen" && mine[i].bis > now()) { ids.push(mine[i].id); } }
    if (!ids.length || document.hidden) { timer = setTimeout(fragen, 10000); return; }
    E.stand(ids, function (err, s) {
      var j, x, neu = false;
      if (!err && s) {
        for (j = 0; j < mine.length; j++) {
          x = s[mine[j].id];
          if (x && mine[j].st === "offen" && x.st !== "offen" && mine[j].bis > now()) { mine[j].st = x.st; mine[j].am = x.am || now(); neu = true; }
        }
        if (neu) { store.set("einmal", mine); }
        liste();
      }
      timer = setTimeout(fragen, 10000);
    });
  }

  $id("emArt").onclick = function (e) { var a = e.target.getAttribute("data-a"); if (a && !busy) { setArt(a); } };
  $id("emDauer").onclick = function (e) { var a = e.target.getAttribute("data-d"); if (a && !busy) { setDauer(a); } };
  $id("emTxt").oninput = zaehlen;
  $id("emFile").onchange = function () { wahl(this.files[0]); };
  $id("emLos").onclick = los;
  $id("emListe").onclick = function (e) {
    var id = e.target.getAttribute("data-weg"), i;
    if (!id) { return; }
    for (i = 0; i < mine.length; i++) { if (mine[i].id === id) { break; } }
    e.target.disabled = true;
    E.weg(id, mine[i].weg, function (err, r) {
      if (err) { toast(err); liste(); return; }
      mine[i].st = r.st; mine[i].am = r.am || now(); store.set("einmal", mine);
      if (letzte && letzte.id === id) { letzte = null; fertig(); }
      liste();
    });
  };
  setArt("text"); setDauer(1440); zaehlen(); liste(); fragen();
})();
