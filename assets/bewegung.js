/* edding – Werkzeug „Bewegung“: Graphen der Gerätebewegung. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js (UI) und common.js ($, $$, nf).

   Die Seite liefert das Gerüst: #bwGo (Start/Pause), #bwMode (Knöpfe data-m="move|rot"), #bwGrav (Schalter: Checkbox oder
   .tg-Knopf), #bwGravRow, #bwReset, #bwMsg (Hinweis), #bwTip (nur bei „Bewegung“) und #bwList (hier entstehen die vier Graphen).

   Achsen gelten fürs Gerät, nicht für die Bildschirmdrehung: x = rechts, y = Oberkante, z = aus dem Bildschirm zu dir.
   Gemessen wird immer alles (ohne Schwerkraft, mit Schwerkraft, Drehung), damit Umschalten auch in der Pause geht.
   Nichts wird gespeichert oder gesendet. */
(function (w, d) {
  "use strict";
  var SPAN = 10000, GAP = 600;
  var STEPS = { move: [5, 10, 20, 50, 100, 200, 500], rot: [90, 180, 360, 720, 1440, 2880, 5760] };
  // [Titel, Ende bei Plus, Ende bei Minus]; der vierte Graph ist die Gesamtstärke
  var AXES = {
    move: [["Links / rechts", "rechts", "links"], ["Oben / unten", "oben", "unten"], ["Vor / zurück", "zu dir", "von dir weg"], ["Gesamtstärke", "", ""]],
    rot: [["Kippen", "Oberkante zu dir", "Oberkante von dir weg"], ["Neigen", "nach rechts", "nach links"],
      ["Drehen", "gegen den Uhrzeiger", "im Uhrzeiger"], ["Gesamtstärke", "", ""]]
  };
  var KEYS = ["lin", "raw", "rot"];
  var on = false, asking = false, mode = "move", grav = false;
  var data = [], peak = {}, low = null, lowT = 0, noLin = false, got = false, wait = 0, raf = 0, lastDraw = 0, lastText = 0, endT = 0;
  var rows = [], shown = null;

  function now() { return w.performance && w.performance.now ? w.performance.now() : new Date().getTime(); }
  function key() { return mode === "rot" ? "rot" : grav ? "raw" : "lin"; }
  function num(v) { return typeof v === "number" && isFinite(v); }
  function vec(o, a, b, c) { return o && num(o[a]) && num(o[b]) && num(o[c]) ? [o[a], o[b], o[c]] : null; }
  function fmt(v) {
    var n = mode === "rot" ? 0 : 1, a = nf(Math.abs(v), n);
    return (v < 0 && a !== nf(0, n) ? "\u2212" : "") + a;
  }
  function unit() { return mode === "rot" ? "°/s" : "m/s²"; }
  function msg(t) {
    var m = $("#bwMsg");
    if (t === shown) { return; }                                            // sonst liest ein Screenreader den Hinweis ständig neu vor
    shown = t; m.innerHTML = t; m.style.display = t ? "" : "none";
  }

  function clearPeaks() {
    for (var k = 0; k < KEYS.length; k++) { peak[KEYS[k]] = [[0, 0], [0, 0], [0, 0], [0, 0]]; }
  }

  /* ---------- Messen ---------- */
  function motion(e) {
    var t = now(), raw = vec(e.accelerationIncludingGravity, "x", "y", "z"), lin = vec(e.acceleration, "x", "y", "z"),
      rot = vec(e.rotationRate, "alpha", "beta", "gamma"), s, k, i, v, f;
    if (!raw && !lin && !rot) { return; }                                   // PC ohne Sensor: ein Ereignis ohne Werte
    if (!got) { got = true; msg(""); }
    if (!lin && raw) {                                                      // Gerät rechnet die Schwerkraft nicht heraus: träger Mittelwert
      noLin = true;
      if (!low || t - lowT > GAP) { low = raw.slice(); }
      f = 1 - Math.exp(-(t - lowT) / 500);
      for (i = 0; i < 3; i++) { low[i] += (raw[i] - low[i]) * f; }
      lowT = t;
      lin = [raw[0] - low[0], raw[1] - low[1], raw[2] - low[2]];
    }
    s = { t: t, lin: lin, raw: raw, rot: rot };
    for (k = 0; k < KEYS.length; k++) {
      v = s[KEYS[k]];
      if (!v) { continue; }
      v.push(Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]));
      for (i = 0; i < 4; i++) {
        if (v[i] > peak[KEYS[k]][i][0]) { peak[KEYS[k]][i][0] = v[i]; }
        if (v[i] < peak[KEYS[k]][i][1]) { peak[KEYS[k]][i][1] = v[i]; }
      }
    }
    data.push(s);
    while (data.length && t - data[0].t > SPAN + GAP) { data.shift(); }
  }

  function begin() {
    var i, off = data.length ? now() - GAP - data[data.length - 1].t : 0;
    on = true; asking = false; got = false; low = null; noLin = false;
    // Nach der Pause weiterlaufen: der alte Verlauf endet immer eine kleine Lücke vor den neuen Werten
    for (i = 0; i < data.length; i++) { data[i].t += off; }
    msg("Warte auf Werte …"); button();
    w.addEventListener("devicemotion", motion, false);
    clearTimeout(wait);
    wait = setTimeout(function () {
      if (!on || got) { return; }
      halt(); msg("Es kommen keine Werte an. Dieses Gerät hat vermutlich keinen Bewegungssensor, oder der Browser gibt ihn nicht frei.");
    }, 3000);
    raf = w.requestAnimationFrame(loop);
  }
  function halt() {
    on = false; clearTimeout(wait);
    w.removeEventListener("devicemotion", motion, false);
    w.cancelAnimationFrame(raf);
    if (!got) { msg(""); }
    button(); draw(true);
  }
  function denied() {
    asking = false; button();
    msg("Der Zugriff auf die Bewegungssensoren wurde nicht erlaubt. Schließe die Seite, öffne sie neu und erlaube ihn nach dem Tippen auf „Start“, oder gib ihn in den Einstellungen des Browsers für diese Seite frei.");
  }
  function toggle() {
    var M = w.DeviceMotionEvent;
    if (on) { halt(); return; }
    if (asking) { return; }
    if (w.isSecureContext === false) { msg("Dieser Browser gibt die Bewegungssensoren nur über eine sichere Verbindung (https) frei."); return; }
    if (!M && !("ondevicemotion" in w)) { msg("Dieser Browser liefert keine Bewegungsdaten."); return; }
    if (M && typeof M.requestPermission === "function") {                   // iPhone/iPad: Erlaubnis gibt es nur direkt nach einem Tippen
      asking = true;
      try { M.requestPermission().then(function (r) { if (r === "granted") { begin(); } else { denied(); } }, denied); } catch (e) { denied(); }
      return;
    }
    begin();
  }

  /* ---------- Anzeige ---------- */
  function button() { $("#bwGo").innerHTML = on ? "Pause" : data.length ? "Weiter" : "Start"; }
  function build() {
    var h = "", i, r;
    for (i = 0; i < 4; i++) {
      h += '<div class="bw"><div class="bw-h"><b></b><span class="bw-v"></span></div><canvas class="chart" role="img"></canvas><div class="bw-p muted"></div></div>';
    }
    $("#bwList").innerHTML = h;
    r = $$("#bwList .bw");
    for (i = 0; i < 4; i++) {
      rows.push({ b: r[i].querySelector("b"), v: r[i].querySelector(".bw-v"), c: r[i].querySelector("canvas"), p: r[i].querySelector(".bw-p") });
    }
  }
  function setSwitch() {
    var g = $("#bwGrav"), b = $$("#bwMode button"), i;
    if (g.type === "checkbox") { g.checked = grav; } else { g.setAttribute("aria-pressed", grav ? "true" : "false"); }
    for (i = 0; i < b.length; i++) { b[i].setAttribute("aria-pressed", b[i].getAttribute("data-m") === mode ? "true" : "false"); }
    $("#bwGravRow").style.display = $("#bwTip").style.display = mode === "rot" ? "none" : "";
    for (i = 0; i < 4; i++) {
      rows[i].b.innerHTML = AXES[mode][i][0];
      rows[i].c.setAttribute("aria-label", "Verlauf " + AXES[mode][i][0] + ", letzte 10 Sekunden");
    }
  }
  function text() {
    var k = key(), last = data.length ? data[data.length - 1][k] : null, i, a, p;
    for (i = 0; i < 4; i++) {
      a = AXES[mode][i]; p = peak[k][i];
      rows[i].v.innerHTML = (last ? fmt(last[i]) : "–") + " " + unit();
      rows[i].p.innerHTML = i === 3 ? "Höchstwert: " + fmt(p[0]) : "Höchstwerte: " + a[2] + " " + fmt(-p[1]) + " · " + a[1] + " " + fmt(p[0]);
    }
    if (got && data.length && !last) { msg(mode === "rot" ? "Dieses Gerät liefert keine Drehwerte." : "Dieses Gerät liefert diese Werte nicht."); }
    else if (got) { msg(noLin && k === "lin" ? "Dieses Gerät rechnet die Schwerkraft nicht selbst heraus. Sie wird hier geschätzt, beim Kippen schlagen die Linien deshalb kurz aus." : ""); }
  }
  function graph(r, i, k, max, c) {
    var cv = r.c, x = cv.getContext("2d"), W = cv.clientWidth, H = cv.clientHeight, q = w.devicePixelRatio || 1;
    var top = 4, h = H - 8, n, s, px, py, prev = 0, sum = i === 3, zero = sum ? top + h : top + h / 2;
    if (!W) { return; }
    if (cv.width !== Math.round(W * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(W * q); cv.height = Math.round(H * q); }
    x.setTransform(q, 0, 0, q, 0, 0); x.clearRect(0, 0, W, H);
    x.strokeStyle = c.bd; x.lineWidth = 1; x.beginPath();
    for (n = 1; n < 5; n++) { px = Math.round(W * n / 5) + .5; x.moveTo(px, 0); x.lineTo(px, H); }   // alle 2 Sekunden
    x.stroke();
    x.strokeStyle = c.mu; x.beginPath(); x.moveTo(0, Math.round(zero) - .5); x.lineTo(W, Math.round(zero) - .5); x.stroke();
    x.strokeStyle = c.dark ? "#ffffff" : c.act; x.lineWidth = 2; x.lineJoin = "round"; x.beginPath();
    for (n = 0; n < data.length; n++) {
      s = data[n][k];
      if (!s) { prev = 0; continue; }
      px = W - (endT - data[n].t) / SPAN * W;
      py = zero - s[i] / max * (sum ? h : h / 2);
      if (prev && data[n].t - prev < GAP) { x.lineTo(px, py); } else { x.moveTo(px, py); }
      prev = data[n].t;
    }
    x.stroke();
    x.font = "12px 'Segoe UI', system-ui, sans-serif"; x.textAlign = "left";
    label(x, c, (sum ? "" : AXES[mode][i][1] + " ") + max, 15);
    if (!sum) { label(x, c, AXES[mode][i][2] + " " + max, H - 7); }
  }
  // Beschriftung mit Untergrund, damit die Linie sie nicht unlesbar macht
  function label(x, c, t, y) {
    x.globalAlpha = .8; x.fillStyle = c.sf2; x.fillRect(4, y - 12, x.measureText(t).width + 8, 16);
    x.globalAlpha = 1; x.fillStyle = c.mu; x.fillText(t, 8, y);
  }
  function draw(all) {
    var k = key(), m = 0, i, n, s, st = STEPS[mode], max, c = w.UI ? w.UI.c : w.getTheme();
    if (on) { endT = now(); } else if (data.length) { endT = data[data.length - 1].t; }
    for (n = 0; n < data.length; n++) {
      s = data[n][k];
      if (s && endT - data[n].t <= SPAN && s[3] > m) { m = s[3]; }
    }
    max = st[st.length - 1];
    for (i = 0; i < st.length; i++) { if (m <= st[i]) { max = st[i]; break; } }  // gleicher Maßstab für alle vier, damit sie vergleichbar sind
    for (i = 0; i < 4; i++) { graph(rows[i], i, k, max, c); }
    if (all || endT - lastText > 200) { lastText = endT; text(); }
  }
  function loop(t) {
    if (!on) { return; }
    raf = w.requestAnimationFrame(loop);
    if (t - lastDraw < 30) { return; }
    lastDraw = t; draw(false);
  }

  /* ---------- Start ---------- */
  clearPeaks(); build(); setSwitch(); msg(""); draw(true);
  $("#bwGo").onclick = toggle;
  $("#bwReset").onclick = function () { clearPeaks(); text(); };
  $("#bwMode").onclick = function (e) {
    var m = e.target.getAttribute("data-m");
    if (m) { mode = m; setSwitch(); draw(true); }
  };
  $("#bwGrav").onclick = function () { grav = !grav; setSwitch(); draw(true); };
  w.addEventListener("resize", function () { if (!on) { draw(true); } }, false);
  w.addEventListener("pagehide", function () { if (on) { halt(); } }, false);
  if (w.UI && w.UI.on) { w.UI.on(function () { draw(true); }); }
})(window, document);
