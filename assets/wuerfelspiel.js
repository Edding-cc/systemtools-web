/* edding – Bausteine für Spiele mit Würfeln. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js (store).

   WS.glide(legs, set, done, onLeg)   lässt eine Figur gleiten. legs = [{p: [[x, y], …], ms: Dauer, pause: danach warten}, …]; p ist
       der Weg eines Abschnitts (zwei Punkte = gerade Strecke, mehr = Kurve). set(x, y) bei jedem Bild, onLeg(k) am Ende von
       Abschnitt k, done() zum Schluss. Gibt ein Objekt mit stop() zurück (bricht ohne done ab).
   WS.fields(pts)                     Abschnitte für „von Feld zu Feld mit Minipause“ (pts[0] = Ausgangspunkt)
   WS.shake({can: f, roll: f, after: [Elemente]})   Würfeln durch Schütteln: roll() nur, wenn can() wahr ist. Hinter jedes Element aus
       after kommt der Schalter (gilt für alle Spiele, Schlüssel „shake“, Standard an). Er erscheint nur, wenn das Gerät
       Bewegungswerte liefert. Browser geben den Sensor nur über HTTPS frei. iOS fragt beim ersten Tippen nach Erlaubnis. */
(function (w, d) {
  "use strict";
  var FIELD = 200, PAUSE = 100;

  /* ---------- Gleiten ---------- */
  function now() { return +new Date(); }
  /* nächstes Bild; der Zeitgeber springt ein, wenn die Seite im Hintergrund liegt (dort ruht requestAnimationFrame) */
  function frame(f) {
    var ran = false, t = 0;
    function go() { if (!ran) { ran = true; clearTimeout(t); f(); } }
    t = setTimeout(go, w.requestAnimationFrame ? 120 : 16);
    if (w.requestAnimationFrame) { w.requestAnimationFrame(go); }
  }
  /* Punkt auf dem Streckenzug p beim Anteil t (0–1) der Länge */
  function along(p, t) {
    var len = [], sum = 0, i, l, a;
    for (i = 1; i < p.length; i++) { l = Math.sqrt(Math.pow(p[i][0] - p[i - 1][0], 2) + Math.pow(p[i][1] - p[i - 1][1], 2)); len.push(l); sum += l; }
    a = t * sum;
    for (i = 0; i < len.length; i++) {
      if (a <= len[i] && len[i]) { a /= len[i]; return [p[i][0] + (p[i + 1][0] - p[i][0]) * a, p[i][1] + (p[i + 1][1] - p[i][1]) * a]; }
      a -= len[i];
    }
    return p[p.length - 1];
  }
  function glide(legs, set, done, onLeg) {
    var k = 0, t0 = now(), stopped = false, landed = false;
    function tick() {
      if (stopped) { return; }
      var leg = legs[k], t, e, xy;
      if (!leg) { done(); return; }
      t = (now() - t0) / leg.ms;
      if (t < 1) { e = t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); xy = along(leg.p, e); set(xy[0], xy[1]); frame(tick); return; }
      if (!landed) {
        landed = true; xy = leg.p[leg.p.length - 1]; set(xy[0], xy[1]);
        if (onLeg) { onLeg(k); }
      }
      if (now() - t0 < leg.ms + (leg.pause || 0)) { frame(tick); return; }
      t0 += leg.ms + (leg.pause || 0); k++; landed = false; tick();
    }
    tick();
    return { stop: function () { stopped = true; } };
  }
  function fields(pts) {
    var out = [], i;
    for (i = 1; i < pts.length; i++) { out.push({ p: [pts[i - 1], pts[i]], ms: FIELD, pause: PAUSE }); }
    return out;
  }

  /* ---------- Schütteln ---------- */
  var on = store.get("shake", true) !== false, cfg = null, rows = [], sensor = false, asked = false, denied = false;
  var base = null, hits = 0, first = 0, last = 0, calm = 0;
  /* iOS liefert erst nach Erlaubnis Werte. Neuere Chrome-Versionen kennen die Abfrage auch; am PC ohne Sensor soll sie nicht stören */
  function needsAsk() {
    return !sensor && !!(w.DeviceMotionEvent && typeof w.DeviceMotionEvent.requestPermission === "function") &&
      !!(w.matchMedia && w.matchMedia("(pointer: coarse)").matches);
  }
  function draw() {
    var k, show = sensor || denied || needsAsk();
    for (k = 0; k < rows.length; k++) {
      rows[k].style.display = show ? "" : "none";
      rows[k].firstChild.setAttribute("aria-pressed", on ? "true" : "false");
      rows[k].firstChild.innerHTML = "Schütteln zum Würfeln: " + (on ? denied ? "nicht erlaubt" : "an" : "aus");
    }
  }
  /* iOS: Erlaubnis gibt es nur direkt nach einem Tippen */
  function ask() {
    if (!on || asked || !needsAsk()) { return; }
    asked = true;
    try {
      w.DeviceMotionEvent.requestPermission().then(function (r) { denied = r !== "granted"; draw(); }, function () { asked = false; });
    } catch (e) { asked = false; }
  }
  function motion(e) {
    var a = e.accelerationIncludingGravity, t = now(), dx, dy, dz, f;
    if (!a || a.x == null || a.y == null || a.z == null) { return; }
    if (!sensor) { sensor = true; denied = false; draw(); }
    if (!base) { base = [a.x, a.y, a.z]; return; }
    dx = a.x - base[0]; dy = a.y - base[1]; dz = a.z - base[2];
    base = [base[0] + dx * .1, base[1] + dy * .1, base[2] + dz * .1];      // träger Mittelwert = Schwerkraft
    f = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!on || t < calm) { hits = 0; return; }
    if (f < 11 || t - last < 70) { return; }
    if (!hits || t - first > 1000) { hits = 0; first = t; }
    hits++; last = t;
    if (hits >= 3) {                                                       // dreimal kräftig in einer Sekunde
      hits = 0; calm = t + 1200;
      if (!d.hidden && cfg.can()) { cfg.roll(); }
    }
  }
  function shake(c) {
    var k, r;
    cfg = c;
    for (k = 0; k < c.after.length; k++) {
      r = d.createElement("div");
      r.style.cssText = "text-align:center;margin:0 0 10px;display:none";
      r.innerHTML = '<button type="button" class="btn tonal" style="font-size:14px;padding:6px 14px;min-height:36px"></button>';
      r.firstChild.onclick = function () { on = !on; store.set("shake", on); draw(); };   // die iOS-Frage stellt der Klick unten
      c.after[k].parentNode.insertBefore(r, c.after[k].nextSibling);
      rows.push(r);
    }
    draw();
    if (!w.addEventListener || !("ondevicemotion" in w || w.DeviceMotionEvent)) { return; }
    w.addEventListener("devicemotion", motion, false);
    d.addEventListener("click", ask, false);
  }

  w.WS = { glide: glide, fields: fields, shake: shake };
})(window, document);
