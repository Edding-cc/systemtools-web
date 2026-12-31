/* edding – Phishing-Trainer. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/phishing/). Braucht design.js, common.js, mails.js und stil.css.

   Eine Runde zeigt 10 Mails aus mails.js, von leicht nach schwer. Zwei Ansichten:
     allein  – „Echt“ oder „Gefälscht“ tippen, danach sind die Stellen in der Mail markiert und erklärt, am Ende die übersehenen Warnzeichen
     Beamer  – Vollbild für Schulungen: Die Gruppe stimmt per Handzeichen ab, die Moderation deckt Schritt für Schritt auf
   Es wird nichts gespeichert und nichts verschickt. Links, Knöpfe und Anhänge in den Mails zeigen nur ihr Ziel, sie öffnen nie etwas. */
(function (w, d) {
  "use strict";
  var MAILS = w.PHISHING_MAILS, ZEICHEN = w.PHISHING_ZEICHEN, RUNDE = 10, JE_STUFE = [3, 4, 3];
  var BEREICH = { m: "Gemischt", p: "Privat", a: "Arbeit" };
  var box = d.getElementById("ph"), bereich = "m", gesehen = {}, runde = [], antw = [], nr = 0, beam = null, schritt = 0;
  /* für live.js (fragt WW.busy, wie beim Werwolf): keine Hinweise auf Spielersuche auf dem Beamer */
  w.WW = { busy: function () { return !!beam; } };

  /* ---------- Hilfen ---------- */
  function $id(id) { return d.getElementById(id); }
  function on(id, fn) { var e = $id(id); if (e) { e.onclick = fn; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function misch(a) { var i, j, t; for (i = a.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hat(e, c) { return (" " + e.className + " ").indexOf(" " + c + " ") >= 0; }
  function oben() { w.scrollTo(0, 0); }
  function fokus(id) { var e = $id(id); if (e) { try { e.focus(); } catch (x) {} } }
  /* .example-Adressen im Fließtext in Schreibmaschinenschrift, damit man jeden Buchstaben sieht */
  function adressen(s) { return s.replace(/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.example/g, '<span class="adr">$&</span>'); }

  /* ---------- Mail zeichnen ----------
     auf = wie viele Stellen markiert sind (0 = noch nicht aufgelöst) */
  function qrBild() {
    /* sieht aus wie ein QR-Code, ist aber keiner: Ein Scanner findet darin nichts */
    var h = "", x, y, s = 7, n = 25;
    function ecke(a, b) { return '<path d="M' + a + " " + b + 'h7v7h-7zM' + (a + 1) + " " + (b + 1) + 'v5h5v-5zM' + (a + 2) + " " + (b + 2) + 'h3v3h-3z" fill-rule="evenodd"/>'; }
    for (y = 0; y < n; y++) { for (x = 0; x < n; x++) { s = (s * 1103 + 12345) % 65536; if ((x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16)) { continue; } if (s % 7 < 3) { h += "M" + x + " " + y + "h1v1h-1z"; } } }
    return '<svg viewBox="0 0 25 25" fill="#111" aria-hidden="true">' + ecke(0, 0) + ecke(18, 0) + ecke(0, 18) + '<path d="' + h + '"/></svg>';
  }
  function setzen(s, m, auf) {
    s = esc(s).replace(/\{([LBQ])\|([^|}]*)(?:\|([^}]*))?\}/g, function (x, art, a, b) {
      if (art === "Q") { return '<button type="button" class="qr" data-z="' + a + '" data-w="Der QR-Code" aria-label="QR-Code: Ziel anzeigen">' + qrBild() + "</button>"; }
      return '<button type="button" class="' + (art === "B" ? "kn" : "lk") + '" data-z="' + b + '" data-w="' + (art === "B" ? "Der Knopf" : "Der Link") + '">' + a + "</button>";
    });
    return s.replace(/\[(\d)\|([^\]]*)\]/g, function (x, n, t) {
      if (+n > auf) { return t; }
      var i = '<i class="ph-nr">' + n + "</i>", a = '<mark class="' + (m.f ? "f" : "e");
      if (/class="(kn|qr)"/.test(t)) { return a + ' kt">' + t + i + "</mark>"; }
      /* die Nummer steht vor der Stelle und bleibt beim Umbruch am ersten Wort */
      return a + '">' + (t.charAt(0) === "<" ? i + t : t.replace(/^[^\s-]+/, function (wort) { return '<span class="fest">' + i + wort + "</span>"; })) + "</mark>";
    });
  }
  function mailHtml(m, auf) {
    var i, h = '<div class="ph-mail"><div class="kopf"><span class="zeit">Heute, ' + m.zeit + '</span><div class="betr">' + setzen(m.betr, m, auf) + '</div><div class="von"><b>' + setzen(m.von, m, auf) + '</b> <span class="adr">&lt;' + setzen(m.adr, m, auf) + "&gt;</span></div></div><div class=\"text\">";
    for (i = 0; i < m.txt.length; i++) { h += "<p>" + setzen(m.txt[i], m, auf) + "</p>"; }
    h += "</div>";
    if (m.anh) {
      h += '<div class="anh">';
      for (i = 0; i < m.anh.length; i++) {
        var k = /^\[(\d)\|(.*)\]$/.exec(m.anh[i]), name = k ? k[2] : m.anh[i], b = '<button type="button" class="datei" data-d="' + esc(name) + '">' + '<span aria-hidden="true">📎 </span>' + esc(name) + "</button>";
        h += k && +k[1] <= auf ? '<mark class="kt ' + (m.f ? "f" : "e") + '">' + b + '<i class="ph-nr">' + k[1] + "</i></mark>" : b;
      }
      h += "</div>";
    }
    return h + (/data-[zd]=/.test(h) ? '<div class="ziel" aria-live="polite">Links, Knöpfe und Anhänge zeigen beim Antippen, wohin sie führen.</div>' : "") + "</div>";
  }
  function zeigZiel(e, klick) {
    var t = e.target || e.srcElement, z, s;
    while (t && t.getAttribute && !t.getAttribute("data-z") && !t.getAttribute("data-d")) { t = t.parentNode; }
    if (!t || !t.getAttribute) { return; }
    z = t; while (z && !hat(z, "ph-mail")) { z = z.parentNode; }
    if (!z) { return; }
    z = z.querySelector(".ziel");
    s = t.getAttribute("data-z") ? esc(t.getAttribute("data-w")) + ' führt zu: <span class="adr">' + esc(t.getAttribute("data-z")) + "</span>" : 'Dateiname: <span class="adr">' + esc(t.getAttribute("data-d")) + "</span>";
    if (klick) { s += "<br>Hier öffnet sich nichts."; }
    if (z._s !== s && (klick || !z._k)) { z._s = s; z.innerHTML = s; }
    if (klick) { z._k = true; }
  }
  function ziele(e) {
    e.onclick = function (ev) { zeigZiel(ev || w.event, true); };
    /* am Computer reicht wie im echten Mailprogramm die Maus */
    e.onmouseover = function (ev) { zeigZiel(ev || w.event, false); };
  }
  function weissHtml(m) { return '<div class="ph-weiss"><b>Das weißt du:</b> ' + adressen(esc(m.w)) + "</div>"; }
  function liste(m, auf) {
    var i, h = '<ol class="ph-liste">';
    for (i = 0; i < auf; i++) { h += '<li class="' + (m.f ? "f" : "e") + '"><i class="ph-nr">' + (i + 1) + "</i>" + (m.f ? "<b>" + ZEICHEN[m.z[i][0]][0] + "</b>" : "") + adressen(esc(m.z[i][1])) + "</li>"; }
    return h + "</ol>";
  }
  function tunHtml(m) { return '<div class="ph-tun"><b>Was jetzt?</b>' + adressen(esc(m.tun)) + "</div>"; }

  /* ---------- Runde zusammenstellen ----------
     3 leichte, 4 mittlere, 3 schwere Mails, zuerst solche, die noch nicht dran waren. 5 bis 7 sind gefälscht, damit man nicht mitzählen kann. */
  function ziehen(b) {
    var versuch, s, i, stapel, r, f;
    for (versuch = 0; versuch < 300; versuch++) {
      r = []; f = 0;
      for (s = 1; s <= 3; s++) {
        stapel = [];
        for (i = 0; i < MAILS.length; i++) { if (MAILS[i].s === s && (b === "m" || MAILS[i].b === b)) { stapel.push(MAILS[i]); } }
        misch(stapel);
        /* nach 200 Versuchen zählt nur noch die Mischung */
        if (versuch < 200) { stapel = alt(stapel); }
        stapel = misch(stapel.slice(0, JE_STUFE[s - 1]));
        for (i = 0; i < stapel.length; i++) { r.push(stapel[i]); f += stapel[i].f; }
      }
      if (f >= 5 && f <= 7) { break; }
    }
    for (i = 0; i < r.length; i++) { gesehen[r[i].id] = (gesehen[r[i].id] || 0) + 1; }
    return r;
  }
  function alt(a) {   // seltener gesehene nach vorn, sonst Reihenfolge behalten
    var stufen = {}, keys = [], i, n, r = [];
    for (i = 0; i < a.length; i++) { n = gesehen[a[i].id] || 0; if (!stufen[n]) { stufen[n] = []; keys.push(n); } stufen[n].push(a[i]); }
    keys.sort(function (x, y) { return x - y; });
    for (i = 0; i < keys.length; i++) { r = r.concat(stufen[keys[i]]); }
    return r;
  }

  /* ---------- Start ---------- */
  function start() {
    var k, h = '<h2 id="phT" tabindex="-1">Echt oder gefälscht?</h2><p>Du bekommst ' + RUNDE + " Mails und entscheidest, welchen du traust. Danach siehst du, woran man es erkennt.</p>" +
      '<h3>Welche Mails?</h3><div class="wahl" role="group" aria-label="Bereich">';
    for (k in BEREICH) { if (BEREICH.hasOwnProperty(k)) { h += '<button type="button" class="btn' + (k === bereich ? "" : " tonal") + '" data-b="' + k + '" aria-pressed="' + (k === bereich) + '">' + BEREICH[k] + "</button>"; } }
    h += '</div><button type="button" class="btn big" id="phLos">Los geht’s</button><button type="button" class="btn tonal big" id="phBeam">Für die Schulung: Beamer-Modus</button>' +
      '<h3>So liest du die Adressen</h3><p>Alle Firmen und Personen sind erfunden, alle Adressen enden auf <span class="adr">.example</span>. Diese Endung ist für Beispiele reserviert. Wem eine Adresse gehört, sagt das Wort <b>direkt davor</b>:</p>' +
      '<p><span class="adr">flitzpaket.example</span> gehört Flitzpaket.<br><span class="adr">flitzpaket.zoll-zahlung.example</span> gehört zoll-zahlung.</p>' +
      '<p>Links, Knöpfe und Anhänge kannst du antippen. Du siehst dann, wohin sie führen, es öffnet sich aber nichts.</p>' +
      '<p class="muted">Der Trainer speichert nichts und schickt nichts ab.</p><button type="button" class="btn text" id="phMerk">Alle Warnzeichen ansehen</button>';
    box.innerHTML = h;
    box.onclick = function (e) {
      var t = (e || w.event).target;
      if (t.getAttribute && t.getAttribute("data-b")) { bereich = t.getAttribute("data-b"); start(); var x = box.querySelector('[data-b="' + bereich + '"]'); if (x) { x.focus(); } }
    };
    box.onmouseover = null;
    on("phLos", los); on("phBeam", beamAuf);
    on("phMerk", function () { box.onclick = null; box.innerHTML = '<h2 id="phT" tabindex="-1">Alle Warnzeichen</h2>' + merkzettel() + '<button type="button" class="btn big" id="phZur">Zurück</button>'; on("phZur", zurueck); oben(); fokus("phT"); });
  }
  function zurueck() { start(); oben(); fokus("phT"); }
  function merkzettel() {
    var k, h = "<dl>";
    for (k in ZEICHEN) { if (ZEICHEN.hasOwnProperty(k)) { h += "<dt>" + ZEICHEN[k][0] + "</dt><dd>" + ZEICHEN[k][1] + "</dd>"; } }
    return h + "</dl>";
  }

  /* ---------- Allein ---------- */
  function los() { runde = ziehen(bereich); antw = []; nr = 0; frage(); }
  function kopf() { return '<h2 id="phT" tabindex="-1">Mail ' + (nr + 1) + " von " + runde.length + '</h2><div class="ph-lauf"><i style="width:' + (nr + 1) * 100 / runde.length + '%"></i></div>'; }
  function frage() {
    var m = runde[nr];
    box.innerHTML = kopf() + weissHtml(m) + mailHtml(m, 0) + '<div class="ph-ant"><button type="button" class="btn tonal" id="phE">Echt</button><button type="button" class="btn tonal" id="phF">Gefälscht</button></div>';
    ziele(box); on("phE", function () { antwort(0); }); on("phF", function () { antwort(1); });
    oben(); fokus("phT");
  }
  function antwort(a) {
    var m = runde[nr], gut = a === m.f, t;
    antw[nr] = a;
    if (m.f) { t = gut ? "<b>Richtig, die ist gefälscht.</b>" : "<b>Leider nein, die ist gefälscht.</b>Die Stellen sind in der Mail markiert."; }
    else { t = gut ? "<b>Richtig, die ist echt.</b>" : "<b>Die war echt.</b>Misstrauen schadet hier nicht, eine Rückfrage kostet nur etwas Zeit."; }
    box.innerHTML = kopf() + '<div class="ph-urteil ' + (gut ? "e" : "f") + '" id="phU" tabindex="-1">' + t + "</div>" + weissHtml(m) + mailHtml(m, m.z.length) + "<h3>" + (m.f ? "Daran erkennst du es" : "Darum ist sie in Ordnung") + "</h3>" + liste(m, m.z.length) + tunHtml(m) +
      '<button type="button" class="btn big" id="phW">' + (nr + 1 < runde.length ? "Nächste Mail" : "Ergebnis ansehen") + "</button>";
    ziele(box);
    on("phW", function () { nr++; if (nr < runde.length) { frage(); } else { ende(); } });
    oben(); fokus("phU");
  }
  function ende() {
    var i, j, m, k, richtig = 0, rein = 0, streng = 0, off = {}, folge = [], h;
    for (i = 0; i < runde.length; i++) {
      m = runde[i];
      if (antw[i] === m.f) { richtig++; continue; }
      if (!m.f) { streng++; continue; }
      rein++;
      for (j = 0; j < m.z.length; j++) { k = m.z[j][0]; if (!off[k]) { off[k] = []; folge.push(k); } off[k].push(m.von.replace(/,.*$/, "") + ": „" + m.betr.replace(/\[\d\||\]/g, "") + "“"); }
    }
    folge.sort(function (x, y) { return off[y].length - off[x].length; });
    h = '<h2 id="phT" tabindex="-1">Dein Ergebnis</h2><p class="ph-punkte">' + richtig + " von " + runde.length + "</p><p>" +
      (richtig === runde.length ? "Alle richtig erkannt." : (rein ? rein + (rein === 1 ? " Fälschung" : " Fälschungen") + " für echt gehalten" : "Keine Fälschung übersehen") + (streng ? (rein ? ", " : ", aber ") + streng + (streng === 1 ? " echte Mail" : " echte Mails") + " verdächtigt" : "") + ".") + "</p>";
    if (folge.length) {
      h += "<h3>Diese Warnzeichen hast du übersehen</h3><dl>";
      for (i = 0; i < folge.length; i++) { h += "<dt>" + ZEICHEN[folge[i]][0] + "</dt><dd>" + ZEICHEN[folge[i]][1] + '<br><span class="muted">' + esc(off[folge[i]].join(", ")) + "</span></dd>"; }
      h += "</dl>";
    }
    h += '<button type="button" class="btn big" id="phN">Noch eine Runde</button><button type="button" class="btn tonal big" id="phZ">Zur Auswahl</button>';
    if (!folge.length) { h += "<h3>Alle Warnzeichen auf einen Blick</h3>" + merkzettel(); }
    box.innerHTML = h; box.onclick = null; box.onmouseover = null;
    on("phN", los); on("phZ", zurueck);
    oben(); fokus("phT");
  }

  /* ---------- Beamer ----------
     Schritte je Mail: 0 = Frage, 1 = Auflösung, danach je Schritt eine Stelle, zuletzt „Was jetzt?“ */
  function schritte(m) { return m.z.length + 2; }
  /* Schriftgröße nach dem Fenster. Lange Mails werden bis zu einem Viertel kleiner, damit auch die fertige Auflösung ohne Scrollen passt;
     gemessen wird sie einmal je Mail, sonst würde die Schrift beim Aufdecken springen. */
  function groesse() {
    if (!beam) { return; }
    var f = Math.max(14, Math.min(w.innerWidth / 70, w.innerHeight / 39)), min = Math.max(14, f * 0.74), schmal = w.innerWidth < 46 * f, s = schritt, m;
    beam.style.fontSize = f + "px"; beam.className = "ph-beam" + (schmal ? " schmal" : "");
    if (schmal) { beamBild(); return; }
    if (runde[nr]) { schritt = schritte(runde[nr]); }
    beamBild(); schritt = s; m = beam.querySelector(".mitte");
    while (m.scrollHeight > m.clientHeight && f > min) { f = Math.max(min, f * 0.97); beam.style.fontSize = f + "px"; }
    beamBild();
  }
  function istVoll() { return d.fullscreenElement || d.webkitFullscreenElement || d.msFullscreenElement; }
  function vollbild(an) {
    var e = d.documentElement, f = an ? e.requestFullscreen || e.webkitRequestFullscreen || e.msRequestFullscreen : d.exitFullscreen || d.webkitExitFullscreen || d.msExitFullscreen, p;
    if (!f || !!istVoll() === !!an) { return; }
    try { p = f.call(an ? e : d); if (p && p["catch"]) { p["catch"](function () {}); } } catch (x) {}
  }
  function beamAuf() {
    runde = ziehen(bereich); nr = 0; schritt = 0;
    beam = d.createElement("div"); d.body.appendChild(beam); d.body.style.overflow = "hidden";
    ziele(beam); groesse(); vollbild(true);
  }
  function beamZu() {
    if (!beam) { return; }
    beam.parentNode.removeChild(beam); beam = null; d.body.style.overflow = "";
    vollbild(false); zurueck();
  }
  function vor() {
    if (nr >= runde.length) { return; }
    if (schritt < schritte(runde[nr])) { schritt++; } else { nr++; schritt = 0; groesse(); return; }
    beamBild();
  }
  function rueck() {
    if (schritt > 0) { schritt--; } else if (nr > 0) { nr--; schritt = nr < runde.length ? schritte(runde[nr]) : 0; groesse(); return; } else { return; }
    beamBild();
  }
  function beamBild() {
    var m = runde[nr], fertig = nr >= runde.length, auf = m ? Math.max(0, Math.min(schritt - 1, m.z.length)) : 0, k, h, r, t, neu, mitte;
    h = '<div class="oben"><b>Phishing-Trainer</b><span>' + (fertig ? "Geschafft" : "Mail " + (nr + 1) + " von " + runde.length) + '</span><button type="button" class="kk" id="bVoll">Vollbild</button><button type="button" class="kk" id="bZu">Beenden</button></div><div class="mitte" tabindex="-1">';
    if (fertig) {
      h += '<div class="merk"><h2>Die Warnzeichen auf einen Blick</h2>';
      for (k in ZEICHEN) { if (ZEICHEN.hasOwnProperty(k)) { h += "<div><b>" + ZEICHEN[k][0] + "</b><br>" + ZEICHEN[k][1] + "</div>"; } }
      h += "</div>";
    } else {
      if (!schritt) { r = '<p class="frage">Echt oder gefälscht?</p><p>Handzeichen, bitte.</p>'; }
      else {
        r = '<div class="ph-urteil ' + (m.f ? "f" : "e") + '"><b>' + (m.f ? "Gefälscht" : "Echt") + "</b>" + (auf ? "" : m.f ? "Woran erkennt man es?" : "Was spricht dafür?") + "</div>" + liste(m, auf) + (schritt >= schritte(m) ? tunHtml(m) : "");
      }
      h += '<div class="spalten"><div class="links">' + weissHtml(m) + mailHtml(m, auf) + '</div><div class="rechts" aria-live="polite">' + r + "</div></div>";
    }
    t = fertig ? "" : !schritt ? "Auflösen" : schritt <= m.z.length ? (m.f ? "Warnzeichen " : "Punkt ") + schritt + " zeigen" : schritt < schritte(m) ? "Was jetzt?" : nr + 1 < runde.length ? "Nächste Mail" : "Zum Schluss";
    h += '</div><div class="unten"><span class="info">Weiter und zurück geht auch mit den Pfeiltasten oder einem Presenter.</span><button type="button" class="kk" id="bRueck"' + (nr || schritt ? "" : " disabled") + ">Zurück</button>" +
      (fertig ? '<button type="button" class="kk haupt" id="bNeu">Neue Runde</button>' : '<button type="button" class="kk haupt" id="bVor">' + t + "</button>") + "</div>";
    mitte = beam.querySelector(".mitte"); neu = beam._nr !== nr; k = mitte && !neu ? mitte.scrollTop : 0; beam._nr = nr;
    beam.innerHTML = h;
    mitte = beam.querySelector(".mitte"); mitte.scrollTop = k;
    /* auf schmalen Fenstern steht die Erklärung unter der Mail: das Neueste ins Bild holen */
    if (schritt && !fertig) { r = beam.querySelector(".rechts"); r = r.lastChild; if (hat(r, "ph-liste")) { r = r.lastChild || r; } if (r.getBoundingClientRect().bottom > mitte.getBoundingClientRect().bottom) { mitte.scrollTop += r.getBoundingClientRect().bottom - mitte.getBoundingClientRect().bottom + 12; } }
    on("bVor", vor); on("bRueck", rueck); on("bZu", beamZu); on("bVoll", function () { vollbild(!istVoll()); });
    on("bNeu", function () { runde = ziehen(bereich); nr = 0; schritt = 0; groesse(); });
    fokus(fertig ? "bNeu" : "bVor");
  }
  d.addEventListener("keydown", function (e) {
    var k = e.keyCode;
    if (!beam || e.ctrlKey || e.altKey || e.metaKey) { return; }
    /* Leertaste und Eingabe drücken den Knopf, der den Fokus hat, das ist „weiter“ */
    if (k === 39 || k === 34) { e.preventDefault(); vor(); } else if (k === 37 || k === 33) { e.preventDefault(); rueck(); }
  }, false);
  w.addEventListener("resize", groesse, false);

  /* ---------- Farben ---------- */
  if (w.UI && w.UI.css) {
    w.UI.css(function (c) {
      var mix = w.UI.color.mix, rot = mix(c.err, c.sf, c.dark ? 0.24 : 0.13), gruen = mix(c.ok, c.sf, c.dark ? 0.22 : 0.15);
      function lesbar(f, g) {   /* Linkfarbe notfalls zur Textfarbe hin mischen, bis der Kontrast 4,5 erreicht */
        var t = 1, x = f, a = w.UI.color.lum(g), b;
        for (; t > 0; t -= 0.1) { x = mix(f, c.tx, t); b = w.UI.color.lum(x); if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.6) { break; } }
        return x;
      }
      function schrift(f) { return w.UI.color.lum(f) > 0.18 ? "#000000" : "#ffffff"; }
      return ".ph-weiss,.ph-tun{background:" + c.acs + ";color:" + c.tx + "}.ph-lauf i{background:" + c.act + "}" +
        ".ph-mail{background:" + c.sf + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.ph-mail .kopf{border-bottom:1px solid " + c.bd + "}" +
        ".ph-mail .lk{color:" + lesbar(c.link, gruen) + "}.ph-mail .kn{background:" + c.ac + ";color:" + schrift(c.ac) + "}.ph-mail .datei{background:" + c.sf2 + ";border:1px solid " + c.bd + "}" +
        ".ph-mail .ziel{background:" + c.sf2 + ";border-top:1px solid " + c.bd + "}" +
        ".ph-mail mark.f,.ph-liste li.f,.ph-urteil.f{background:" + rot + "}.ph-mail mark.e,.ph-liste li.e,.ph-urteil.e{background:" + gruen + "}" +
        ".ph-mail mark.f{box-shadow:inset 0 -2px 0 " + c.err + "}.ph-mail mark.e{box-shadow:inset 0 -2px 0 " + c.ok + "}.ph-mail mark.kt.f{box-shadow:inset 0 0 0 2px " + c.err + "}.ph-mail mark.kt.e{box-shadow:inset 0 0 0 2px " + c.ok + "}" +
        ".ph-liste,.ph-urteil{color:" + c.tx + "}.f .ph-nr{background:" + c.err + ";color:" + schrift(c.err) + "}.e .ph-nr{background:" + c.ok + ";color:" + schrift(c.ok) + "}" +
        ".ph-beam{background:" + c.bg + ";color:" + c.tx + "}.ph-beam .oben{border-bottom:1px solid " + c.bd + "}.ph-beam .unten{border-top:1px solid " + c.bd + "}" +
        ".ph-beam .kk{background:" + c.sf2 + ";color:" + c.tx + "}.ph-beam .kk.haupt{background:" + c.ac + ";color:" + c.onac + "}";
    });
  }
  box.className = "ph";
  start();
  /* für Tests und den Ausdruck aller Mails (tests/ph_pdf.js) */
  w.__ph = { runde: function () { return runde; }, ziehen: ziehen, vergessen: function () { gesehen = {}; },
    zeig: function (m) { return weissHtml(m) + mailHtml(m, m.z.length) + liste(m, m.z.length) + tunHtml(m); }, merkzettel: merkzettel };
})(window, document);
