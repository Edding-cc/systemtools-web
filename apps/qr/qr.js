/* QR-Code-Generator (ES5, in beiden Sammlungen gleich). Braucht assets/qrcode.js.
   In der Mitte steht immer ein Icon, das zeigt, worum es geht (Wunsch von Meckes, 24.12.2026): eigene Symbole, bei Links das Icon der Seite.
   Das holt api/seitenicon.php und bekommt dafür nur den Namen der Seite. Ohne Server, ohne Internet oder ohne Icon steht dort eine Weltkugel.
   Eingaben werden nirgends gespeichert. Der Code hat immer die höchste Fehlerkorrektur (H), damit das Icon ihn nicht unlesbar macht. */
(function () {
  "use strict";
  var w = window, d = document, root = d.getElementById("qr");
  var MAX = 1200;           // Bytes; bei Fehlerkorrektur H passen höchstens 1273 in einen Code
  var RAND = 4;             // heller Rand in Punkten, so breit verlangt ihn die Norm
  var ANTEIL = 0.2;         // Breite des Icon-Felds im Verhältnis zum Code
  var IE = !!d.documentMode;
  var art = "link", wpa = true, unsichtbar = false, pwDruck = true;
  var stand = null;         // {n, dunkel(r, c), von, bis, vorn, hinten, art, icon, img, gr: Größe des Icons im Feld}
  var nummer = 0;
  var icons = {};           // Name der Seite -> PNG als data:-Adresse, "" = keins; nur bis zum Schließen
  var iconFuer = "", iconStatus = "", malTimer = 0, iconTimer = 0, warten = 0;

  w.qrcode.stringToBytes = w.qrcode.stringToBytesFuncs["UTF-8"];

  function $id(i) { return d.getElementById(i); }
  function val(i) { return $id(i).value.replace(/^\s+|\s+$/g, ""); }
  function bytes(s) { return unescape(encodeURIComponent(s)).length; }

  /* ---------- Symbole: Pfade aus M, L und C im Feld 24 x 24, damit Canvas und SVG dieselben Daten benutzen ---------- */
  function kreis(x, y, r) {
    var k = r * 0.5523;
    return "M" + (x + r) + " " + y + "C" + [x + r, y + k, x + k, y + r, x, y + r].join(" ") + "C" + [x - k, y + r, x - r, y + k, x - r, y].join(" ") +
      "C" + [x - r, y - k, x - k, y - r, x, y - r].join(" ") + "C" + [x + k, y - r, x + r, y - k, x + r, y].join(" ");
  }
  var SYMBOL = {
    link: kreis(12, 12, 9.5) + "M2.5 12L21.5 12M12 2.5C7 7.5 7 16.5 12 21.5M12 2.5C17 7.5 17 16.5 12 21.5",
    text: "M4 5L20 5M4 12L20 12M4 19L13 19",
    wlan: "M2 9.5C7.5 4 16.5 4 22 9.5M5.5 13.5C9 10 15 10 18.5 13.5M9 17.2C10.7 15.6 13.3 15.6 15 17.2M12 20.5L12 20.6",
    kontakt: kreis(12, 7.5, 4.5) + "M3.5 21C3.5 16.5 7.5 14.8 12 14.8C16.5 14.8 20.5 16.5 20.5 21"
  };
  function symbolMalen(c, pfad, x, y, g) {
    var re = /([MLC])([^MLC]*)/g, m, z, i, f = g / 24;
    c.beginPath();
    while ((m = re.exec(pfad))) {
      z = m[2].split(" ");
      for (i = 0; i < z.length; i++) { z[i] = (i % 2 ? y : x) + z[i] * f; }
      if (m[1] === "M") { c.moveTo(z[0], z[1]); } else if (m[1] === "L") { c.lineTo(z[0], z[1]); } else { c.bezierCurveTo(z[0], z[1], z[2], z[3], z[4], z[5]); }
    }
    c.lineWidth = 2.4 * f; c.lineCap = "round"; c.lineJoin = "round"; c.stroke();
  }

  /* ---------- Farben ---------- */
  function rgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function hell(h) { var c = rgb(h); return hellRgb(c[0], c[1], c[2]); }
  function hellRgb(r, g, b) {
    var c = [r, g, b], i, v;
    for (i = 0; i < 3; i++) { v = c[i] / 255; c[i] = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function farbe(id, sonst) { var v = val(id).toLowerCase(); if (/^[0-9a-f]{6}$/.test(v)) { v = "#" + v; } return /^#[0-9a-f]{6}$/.test(v) ? v : sonst; }

  /* ---------- Inhalt: {t: Text für den Code, leer: true, fehler: "…", host: "…"} ---------- */
  function wEsc(s) { return s.replace(/([\\;,":])/g, "\\$1"); }
  function vEsc(s) { return s.replace(/([\\;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n"); }
  function adresse(v) {
    var a = d.createElement("a"), h;
    if (/^(mailto|tel|sms|geo):/i.test(v)) { return { t: v, host: "" }; }
    if (!/^[a-z][a-z0-9+.\-]*:\/\//i.test(v)) { v = "https://" + v; }
    if (/\s/.test(v)) { return null; }
    try { a.href = v; h = a.hostname || ""; } catch (e) { return null; }
    if (!h || !/^https?:/i.test(v)) { return h || !/^https?:/i.test(v) ? { t: v, host: "" } : null; }
    return h.indexOf(".") < 1 && h !== "localhost" ? null : { t: v, host: h.toLowerCase().replace(/\.$/, "") };
  }
  function inhalt() {
    var v, a, z, n, p, voll;
    if (art === "link") {
      v = val("qrLink"); if (!v) { return { leer: true }; }
      a = adresse(v);
      return a || { fehler: "Das sieht nicht nach einer Adresse aus." };
    }
    if (art === "text") { v = $id("qrText").value; return /\S/.test(v) ? { t: v } : { leer: true }; }
    if (art === "wlan") {
      n = $id("qrSsid").value; p = $id("qrPw").value;
      if (!n) { return { leer: true }; }
      if (bytes(n) > 32) { return { fehler: "Der Netzname ist zu lang, höchstens 32 Zeichen gehen." }; }
      if (wpa && !p) { return { leer: true }; }
      if (wpa && (p.length < 8 || p.length > 64)) { return { fehler: "Ein WLAN-Passwort hat 8 bis 63 Zeichen." }; }
      return { t: "WIFI:T:" + (wpa ? "WPA" : "nopass") + ";S:" + wEsc(n) + ";" + (wpa ? "P:" + wEsc(p) + ";" : "") + (unsichtbar ? "H:true;" : "") + ";" };
    }
    n = val("qrNach"); v = val("qrVor"); p = val("qrFirma");
    voll = (v + " " + n).replace(/^\s+|\s+$/g, "") || p;
    if (!voll) { return { leer: true, hinweis: val("qrTel") || val("qrMail") ? "Es fehlt noch ein Name oder eine Firma." : "" }; }
    z = ["BEGIN:VCARD", "VERSION:3.0", "N:" + vEsc(n) + ";" + vEsc(v) + ";;;", "FN:" + vEsc(voll)];
    if (p) { z.push("ORG:" + vEsc(p)); }
    if (val("qrTel")) { z.push("TEL:" + vEsc(val("qrTel"))); }
    if (val("qrMail")) { z.push("EMAIL:" + vEsc(val("qrMail"))); }
    if (val("qrStr") || val("qrPlz") || val("qrOrt")) { z.push("ADR:;;" + vEsc(val("qrStr")) + ";" + vEsc(val("qrOrt")) + ";;" + vEsc(val("qrPlz")) + ";"); }
    if (val("qrWeb")) { a = adresse(val("qrWeb")); z.push("URL:" + (a ? a.t : val("qrWeb"))); }
    z.push("END:VCARD");
    return { t: z.join("\r\n") };
  }

  /* ---------- Icon der Seite ---------- */
  function iconHolen(host) {
    var x;
    if (icons.hasOwnProperty(host)) { iconStatus = icons[host] ? "da" : "keins"; return; }
    if (!(w.UI && UI.onServer) || !/^([a-z0-9_\-]+\.)+[a-z][a-z0-9\-]+$/.test(host)) { iconStatus = "keins"; return; }
    if (w.navigator.onLine === false) { iconStatus = "offline"; return; }
    if (iconFuer === host && iconStatus === "holt") { return; }
    iconFuer = host; iconStatus = "holt";
    function fertig(bild, merken, status) {
      if (merken) { icons[host] = bild; }
      if (iconFuer !== host) { return; }
      iconFuer = ""; iconStatus = status || (bild ? "da" : "keins"); malen();
    }
    x = new XMLHttpRequest();
    x.open("POST", "/api/seitenicon.php", true);
    x.setRequestHeader("Content-Type", "application/json");
    x.timeout = 15000;
    x.onload = function () {
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && r && r.warten && warten < 3) {
        warten++;
        setTimeout(function () { if (iconFuer === host) { iconFuer = ""; iconHolen(host); } }, 1500);
        return;
      }
      warten = 0;
      if (x.status === 200 && r && r.daten) { umwandeln(r, function (bild) { fertig(bild, true); }); }
      else { fertig("", x.status === 200 && r && r.keins, x.status === 429 ? "viel" : "keins"); }
    };
    x.onerror = x.ontimeout = function () { fertig("", false, "keins"); };
    x.send(JSON.stringify({ host: host }));
  }
  /* Jedes Icon wird zu einem PNG mit 192 x 192 Punkten: So läuft nichts aus der fremden Datei weiter, auch nicht in der gespeicherten SVG */
  function umwandeln(r, cb) {
    var img = new Image(), daten = r.daten, s;
    if (r.typ === "image/svg+xml") {
      try {
        s = w.atob(daten);
        if (!/<svg[^>]*\swidth=/i.test(s)) { daten = w.btoa(s.replace(/<svg/i, '<svg width="192" height="192"')); }    // Firefox malt SVG ohne Maße nicht
      } catch (e) {}
    }
    img.onload = function () {
      var c = d.createElement("canvas"), x = c.getContext("2d"), b = img.naturalWidth || 192, h = img.naturalHeight || 192, f = 192 / Math.max(b, h), bild = "";
      c.width = c.height = 192;
      try { x.drawImage(img, (192 - b * f) / 2, (192 - h * f) / 2, b * f, h * f); bild = leer(x) ? "" : c.toDataURL("image/png"); } catch (e) {}   // IE sperrt Canvas nach SVG
      cb(bild);
    };
    img.onerror = function () { cb(""); };
    img.src = "data:" + r.typ + ";base64," + daten;
  }
  function leer(x) { var p = x.getImageData(0, 0, 192, 192).data, i; for (i = 3; i < p.length; i += 4) { if (p[i] > 20) { return false; } } return true; }

  /* ---------- Code berechnen und zeichnen ---------- */
  function rechnen(t) {
    var q = w.qrcode(0, "H"), n, b;
    q.addData(t, "Byte"); q.make();
    n = q.getModuleCount();
    b = Math.round(n * ANTEIL); if (b % 2 === 0) { b++; }           // ungerade, damit das Feld genau in der Mitte sitzt
    return { n: n, von: (n - b) / 2, bis: (n + b) / 2, dunkel: function (r, c) { return q.isDark(r, c); } };
  }
  function imFeld(s, r, c) { return r >= s.von && r < s.bis && c >= s.von && c < s.bis; }
  function mitte(x, s, v, f) {
    v += f * (1 - s.gr) / 2; f *= s.gr;
    if (s.img) { x.drawImage(s.img, v, v, f, f); } else { x.strokeStyle = s.vorn; symbolMalen(x, SYMBOL[s.art], v, v, f); }
  }
  /* Ab Version 7 kann genau in der Mitte ein Ausrichtungsmuster sitzen (5 x 5: dunkler Rahmen, heller Ring, dunkler Punkt). Dass es fehlt, stört
     Leser nicht. Manche, zum Beispiel zbar, suchen es aber in der Nähe und fallen auf ein Icon herein, das ihm neben der Mitte ähnelt (bis 6 von
     25 Punkten anders). Dann wird der ganze Code unlesbar. Darum das Icon so weit verkleinern, bis neben der Mitte nichts mehr passt. */
  function groesse(s) {
    var stufen = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6], P = 6, b = (s.bis - s.von) * P, c = d.createElement("canvas"), x = c.getContext("2d"),
      grenze = (hell(s.vorn) + hell(s.hinten)) / 2, von = Math.max(2.5 * P, b / 2 - 4 * P), bis = b - von, top = -99, wahl = 1, dunkel = [], i, k, r, bild, dy, dx, f, nah, innen, aussen;
    c.width = c.height = b;
    for (i = 0; i < stufen.length; i++) {
      s.gr = stufen[i]; innen = aussen = 25;
      x.fillStyle = s.hinten; x.fillRect(0, 0, b, b);
      mitte(x, s, P / 2, b - P);
      bild = x.getImageData(0, 0, b, b).data;
      for (k = 0; k < b * b; k++) { dunkel[k] = hellRgb(bild[k * 4], bild[k * 4 + 1], bild[k * 4 + 2]) < grenze; }
      for (dy = von; dy <= bis; dy++) {
        for (dx = von; dx <= bis; dx++) {
          f = 0; nah = Math.abs(dy - b / 2) <= P / 2 && Math.abs(dx - b / 2) <= P / 2;
          for (r = -2; r <= 2; r++) {
            for (k = -2; k <= 2; k++) { if (dunkel[Math.floor(dy + r * P) * b + Math.floor(dx + k * P)] !== (Math.max(Math.abs(r), Math.abs(k)) !== 1)) { f++; } }
          }
          if (nah) { innen = Math.min(innen, f); } else { aussen = Math.min(aussen, f); }
        }
      }
      if (aussen > 7 || innen < aussen) { return; }
      if (aussen - innen > top) { top = aussen - innen; wahl = stufen[i]; }
    }
    s.gr = wahl;
  }
  function vorbereiten(s, cb) {
    function los() { groesse(s); cb(); }
    if (!s.icon) { los(); return; }
    s.img = new Image(); s.img.onload = los; s.img.src = s.icon;
  }
  function zeichnen(s, breite) {
    var g = s.n + 2 * RAND, p = Math.max(1, Math.floor(breite / g)), c = d.createElement("canvas"), x = c.getContext("2d"), r, k;
    c.width = c.height = g * p;
    x.fillStyle = s.hinten; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = s.vorn;
    for (r = 0; r < s.n; r++) { for (k = 0; k < s.n; k++) { if (s.dunkel(r, k) && !imFeld(s, r, k)) { x.fillRect((k + RAND) * p, (r + RAND) * p, p, p); } } }
    mitte(x, s, (s.von + RAND + 0.5) * p, (s.bis - s.von - 1) * p);
    return c;
  }
  function svg(s) {
    var g = s.n + 2 * RAND, p = "", r, c, e, f = (s.bis - s.von - 1) * s.gr, v = g / 2 - f / 2;
    for (r = 0; r < s.n; r++) {
      for (c = 0; c < s.n; c = e + 1) {
        e = c;
        if (!s.dunkel(r, c) || imFeld(s, r, c)) { continue; }
        while (e < s.n && s.dunkel(r, e) && !imFeld(s, r, e)) { e++; }
        p += "M" + (c + RAND) + " " + (r + RAND) + "h" + (e - c) + "v1h-" + (e - c) + "z";
      }
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + g + " " + g + '" width="' + g * 10 + '" height="' + g * 10 + '">' +
      '<rect width="' + g + '" height="' + g + '" fill="' + s.hinten + '"/><path fill="' + s.vorn + '" shape-rendering="crispEdges" d="' + p + '"/>' +
      (s.icon ? '<image x="' + v + '" y="' + v + '" width="' + f + '" height="' + f + '" xlink:href="' + s.icon + '"/>'
        : '<g transform="translate(' + v + " " + v + ") scale(" + f / 24 + ')"><path fill="none" stroke="' + s.vorn + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="' + SYMBOL[s.art] + '"/></g>') + "</svg>";
  }

  /* ---------- Seite ---------- */
  function feld(id, name, typ, extra) { return '<div><label class="fld" for="' + id + '">' + name + '</label><input type="' + typ + '" id="' + id + '" autocomplete="off" ' + (extra || "") + "></div>"; }
  root.innerHTML =
    '<div class="chips qr-art" id="qrArt" role="group" aria-label="Art"><button type="button" data-a="link">Link</button><button type="button" data-a="text">Text</button><button type="button" data-a="wlan">WLAN</button><button type="button" data-a="kontakt">Kontakt</button></div>' +
    '<div class="qr-zwei"><div class="card" id="qrForm">' +
      '<div data-t="link"><label class="fld" for="qrLink">Adresse der Webseite</label><input type="url" id="qrLink" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="example.org"><p class="muted qr-klein" id="qrIcon"></p></div>' +
      '<div data-t="text"><label class="fld" for="qrText">Text</label><textarea id="qrText" rows="5"></textarea></div>' +
      '<div data-t="wlan"><label class="fld" for="qrSsid">Netzname (SSID)</label><input type="text" id="qrSsid" autocomplete="off" autocapitalize="none" spellcheck="false">' +
        '<div class="fld muted qr-ab">Verschlüsselung</div><div class="chips" id="qrSich"><button type="button" data-s="1">WPA, WPA2, WPA3</button><button type="button" data-s="0">Ohne Passwort</button></div>' +
        '<div id="qrPwFeld" class="qr-ab"><label class="fld" for="qrPw">Passwort</label><input type="text" id="qrPw" autocomplete="off" autocapitalize="none" spellcheck="false"></div>' +
        '<div class="chips qr-ab"><button type="button" id="qrHid">Unsichtbares WLAN</button></div></div>' +
      '<div data-t="kontakt"><div class="qr-paar">' + feld("qrVor", "Vorname", "text") + feld("qrNach", "Nachname", "text") + "</div>" +
        feld("qrFirma", "Firma", "text") + '<div class="qr-paar">' + feld("qrTel", "Telefon", "text", 'inputmode="tel"') + feld("qrMail", "E-Mail", "text", 'inputmode="email" autocapitalize="none" spellcheck="false"') + "</div>" +
        feld("qrStr", "Straße und Hausnummer", "text") + '<div class="qr-paar">' + feld("qrPlz", "PLZ", "text", 'inputmode="numeric"') + feld("qrOrt", "Ort", "text") + "</div>" +
        feld("qrWeb", "Webseite", "url", 'autocapitalize="none" spellcheck="false"') + "</div>" +
      '<p class="err qr-klein" id="qrErr" role="alert"></p>' +
    '</div><div class="card qr-aus">' +
      '<div id="qrLeer" class="muted">Hier erscheint der QR-Code, sobald du etwas eingibst.</div>' +
      '<div id="qrDa" hidden><img id="qrBild" alt="QR-Code">' +
        '<div class="qr-kn"><button type="button" class="btn" id="qrGross">Groß anzeigen</button><button type="button" class="btn tonal" id="qrKop">Kopieren</button><button type="button" class="btn tonal" id="qrPng">PNG speichern</button><button type="button" class="btn tonal" id="qrSvg">SVG speichern</button><button type="button" class="btn tonal" id="qrDru">Drucken</button></div>' +
        '<p class="muted qr-klein" id="qrHalt">Zum Speichern halte das Bild gedrückt.</p>' +
        '<div class="chips qr-ab" id="qrPwDruF"><button type="button" id="qrPwDru">Passwort mitdrucken</button></div></div>' +
      '<div class="qr-farben qr-ab"><div><label class="fld" for="qrVorn">Farbe</label><input type="color" id="qrVorn" value="#000000"></div><div><label class="fld" for="qrHinten">Hintergrund</label><input type="color" id="qrHinten" value="#ffffff"></div><button type="button" class="btn text" id="qrStd" hidden>Zurücksetzen</button></div>' +
      '<p class="err qr-klein" id="qrWarn" role="status"></p>' +
    "</div></div>" +
    '<p class="muted qr-klein">Der Code entsteht auf deinem Gerät, deine Eingaben werden nicht gespeichert. Bei einem Link holt der Server das Icon und bekommt dafür nur den Namen der Webseite.</p>';

  var gross = d.createElement("div"), blatt = d.createElement("div");
  gross.id = "qrVoll"; gross.hidden = true; gross.setAttribute("role", "dialog"); gross.setAttribute("aria-label", "QR-Code groß"); gross.tabIndex = -1;
  gross.innerHTML = '<img alt="QR-Code"><p>Zum Schließen tippen</p>';
  blatt.id = "qrBlatt";
  d.body.appendChild(gross); d.body.appendChild(blatt);

  function setzen(b, an) { b.setAttribute("aria-pressed", an ? "true" : "false"); }
  function schalter(id, an, name) { setzen($id(id), an); $id(id).textContent = (an ? "\u2713 " : "") + name; }
  function auswahl() {
    var l = $id("qrArt").children, i, t = $id("qrForm").querySelectorAll("[data-t]"), s = $id("qrSich").children;
    for (i = 0; i < l.length; i++) { setzen(l[i], l[i].getAttribute("data-a") === art); }
    for (i = 0; i < t.length; i++) { t[i].hidden = t[i].getAttribute("data-t") !== art; }
    for (i = 0; i < s.length; i++) { setzen(s[i], (s[i].getAttribute("data-s") === "1") === wpa); }
    schalter("qrHid", unsichtbar, "Unsichtbares WLAN"); schalter("qrPwDru", pwDruck, "Passwort mitdrucken");
    $id("qrPwFeld").hidden = !wpa; $id("qrPwDruF").hidden = art !== "wlan" || !wpa || !w.print;
    malen();
  }

  function malen() {
    var i = inhalt(), vorn = farbe("qrVorn", "#000000"), hinten = farbe("qrHinten", "#ffffff"), a = hell(vorn), b = hell(hinten), n, s;
    clearTimeout(malTimer);
    n = i.t ? bytes(i.t) : 0;
    if (n > MAX) { i = { fehler: "Das ist zu lang für einen QR-Code: " + nf(n, 0) + " von höchstens " + nf(MAX, 0) + " Bytes." }; }
    $id("qrErr").textContent = i.fehler || i.hinweis || "";
    $id("qrStd").hidden = vorn === "#000000" && hinten === "#ffffff";
    $id("qrWarn").textContent = a > b ? "Heller Code auf dunklem Grund: Viele Handys können das nicht lesen." : (b + 0.05) / (a + 0.05) < 4 ? "Zu wenig Kontrast: Der Code lässt sich vielleicht nicht lesen." : "";
    $id("qrIcon").textContent = art !== "link" || !i.host ? "" : { holt: "Das Icon der Seite wird geholt …", da: "In der Mitte steht das Icon von " + i.host + ".", viel: "Zu viele Abrufe, bitte kurz warten. Solange steht eine Weltkugel in der Mitte.",
      offline: "Ohne Internet steht eine Weltkugel in der Mitte.", keins: "Kein Icon gefunden, darum steht eine Weltkugel in der Mitte." }[icons.hasOwnProperty(i.host) ? (icons[i.host] ? "da" : "keins") : iconStatus] || "";
    if (i.t) {
      s = rechnen(i.t);
      s.vorn = vorn; s.hinten = hinten; s.art = art; s.icon = art === "link" && i.host && icons[i.host] || "";
      nummer++; n = nummer;
      vorbereiten(s, function () {
        if (n !== nummer) { return; }                   // inzwischen weitergetippt
        stand = s; $id("qrBild").src = zeichnen(s, IE ? 500 : 800).toDataURL("image/png"); $id("qrLeer").hidden = true; $id("qrDa").hidden = false;
      });
    } else { nummer++; stand = null; $id("qrLeer").hidden = false; $id("qrDa").hidden = true; }
  }
  function getippt(e) {
    clearTimeout(malTimer);
    malTimer = setTimeout(malen, IE ? 250 : 80);
    if (e.target.id === "qrLink") {
      clearTimeout(iconTimer); iconStatus = ""; iconFuer = ""; warten = 0;
      iconTimer = setTimeout(iconJetzt, 1200);           // erst holen, wenn die Adresse fertig getippt ist
    }
  }
  function iconJetzt() {
    var i;
    clearTimeout(iconTimer);
    i = art === "link" ? inhalt() : {};
    if (i.host) { iconHolen(i.host); malen(); }
  }
  root.addEventListener("input", getippt, false);
  $id("qrLink").addEventListener("change", iconJetzt, false);

  root.addEventListener("click", function (e) {
    var b = e.target;
    while (b && b !== root && b.nodeName !== "BUTTON") { b = b.parentNode; }
    if (!b || b === root) { return; }
    if (b.getAttribute("data-a")) { art = b.getAttribute("data-a"); auswahl(); }
    else if (b.getAttribute("data-s")) { wpa = b.getAttribute("data-s") === "1"; auswahl(); }
    else if (b.id === "qrHid") { unsichtbar = !unsichtbar; auswahl(); }
    else if (b.id === "qrPwDru") { pwDruck = !pwDruck; auswahl(); }
    else if (b.id === "qrStd") { $id("qrVorn").value = "#000000"; $id("qrHinten").value = "#ffffff"; malen(); }
    else if (stand) { ({ qrGross: zeigen, qrKop: kopieren, qrPng: png, qrSvg: svgSpeichern, qrDru: drucken }[b.id] || function () {})(); }
  }, false);

  /* ---------- Ausgabe ---------- */
  function zeigen() {
    gross.firstChild.src = zeichnen(stand, 1200).toDataURL("image/png");
    gross.style.background = stand.hinten; gross.lastChild.style.color = stand.vorn;
    gross.hidden = false; gross.focus();
  }
  function zu() { if (!gross.hidden) { gross.hidden = true; $id("qrGross").focus(); } }
  gross.addEventListener("click", zu, false);
  d.addEventListener("keydown", function (e) { if (!gross.hidden && (e.keyCode === 27 || e.keyCode === 13 || e.keyCode === 32)) { e.preventDefault(); zu(); } }, false);

  function blob(c) {
    var s = w.atob(c.toDataURL("image/png").split(",")[1]), a = new Uint8Array(s.length), i;
    for (i = 0; i < s.length; i++) { a[i] = s.charCodeAt(i); }
    return new Blob([a], { type: "image/png" });
  }
  function speichern(b, endung) {
    var a, name = "qr-code-" + stand.art + endung, u;
    if (w.navigator.msSaveBlob) { w.navigator.msSaveBlob(b, name); return; }
    a = d.createElement("a"); u = URL.createObjectURL(b);
    a.href = u; a.download = name; d.body.appendChild(a); a.click(); d.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function png() { speichern(blob(zeichnen(stand, 1600)), ".png"); }
  function svgSpeichern() { speichern(new Blob([svg(stand)], { type: "image/svg+xml" }), ".svg"); }
  function kopieren() {
    w.navigator.clipboard.write([new w.ClipboardItem({ "image/png": blob(zeichnen(stand, 1000)) })]).then(function () { toast("Bild kopiert"); }, function () { toast("Kopieren nicht möglich"); });
  }
  function drucken() {
    var img = new Image();
    blatt.innerHTML = stand.art !== "wlan" ? "<div></div>" : "<h1>WLAN</h1><p>Mit der Kamera scannen und verbinden</p><div></div><dl><dt>Netzname</dt><dd>" + esc($id("qrSsid").value) + "</dd>" +
      (wpa && pwDruck ? "<dt>Passwort</dt><dd>" + esc($id("qrPw").value) + "</dd>" : "") + "</dl>";
    img.onload = function () { blatt.querySelector("div").appendChild(img); w.print(); };
    img.src = zeichnen(stand, 1600).toDataURL("image/png");
  }
  var kannLaden = !!(w.Blob && w.Uint8Array && w.atob && (w.navigator.msSaveBlob || "download" in d.createElement("a"))) && !/IEMobile|Windows Phone/i.test(w.navigator.userAgent);
  $id("qrPng").hidden = $id("qrSvg").hidden = !kannLaden;
  $id("qrHalt").hidden = kannLaden;
  $id("qrKop").hidden = !(w.ClipboardItem && w.navigator.clipboard && w.navigator.clipboard.write);
  $id("qrDru").hidden = !w.print || /IEMobile|Windows Phone/i.test(w.navigator.userAgent);

  auswahl();
})();
