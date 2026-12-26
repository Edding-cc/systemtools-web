/* edding – Bluescreen: Spielfeld. Zeichnet die Umgebung, bewegt die eigene Figur und zeigt die anderen aus den Meldungen des Servers.
   Reines ES5 (auch IE11), identische Kopie in systemtools-web und WP-web.apps. Braucht karte.js und bild.js.

   Woher die Meldungen kommen, ist hier egal: bluescreen.js reicht sie weiter (Server oder Übung).
     FELD.start(canvas) / FELD.stop()
     FELD.S            Zustand, den bluescreen.js setzt: ich {x, y, dir, col, name, geist}, spieler [{name, col}], leichen [[i, x, y]], tro, dunkel,
                       duct (Nummer des Schachts | null), frei (darf laufen), plaetze [{x, y}] (gelb markierte Ziele), alarm [{x, y}] (rot markiert)
     FELD.uhr(ms)      Serverzeit einer Antwort; FELD.bilder([[i, [[ms, x, y, dir], …]], …]) Positionen der anderen
     FELD.setz(x, y)   eigene Figur versetzen; FELD.klappe(k) Schacht k bewegt sich
     FELD.takt = fn(dt) wird vor jedem Bild gerufen, FELD.sturz = fn(i) einmal, wenn Spieler i im Sichtfeld abstürzt */
var FELD = (function (K, B) {
  "use strict";
  var SICHT = 5.2, DUNKEL = 2.1, TEMPO = 3.7, PUFFER = 500, WEITER = 160;     // Felder, Felder je Sekunde, Millisekunden
  var w = window, d = document, rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };
  var cv = null, c = null, W = 0, H = 0, dpr = 1, grenze = 2, T = 40, q = 0, grund = null, moebel = null, an = false, zeit = 0, sicht = SICHT, cam = { x: 23, y: 6 }, last = 0;
  var S = {}, F = [], klappen = [], off = null, langsam = 0, schnitt = 16;
  var ruhig = w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function platz(m, r) { return K.boden(m[1] + r * .7, m[2]) && K.boden(m[1] + r * 1.15, m[2]); }      // zu dieser Seite passt ein umgekippter Rechner hin
  var fall = {}, laut = {}, bruch = [];                       // seit wann ein Rechner umkippt, zerspringende Schilde
  function neu() { fall = {}; laut = {}; bruch = []; S = api.S = { ich: { x: 23, y: 7.5, dir: 0, geht: -1, col: 0, name: "", geist: false }, spieler: [], leichen: [], tro: false, dunkel: false, duct: null, schild: -1, ziel: -1, frei: false, plaetze: [], alarm: [] }; F = []; klappen = []; off = null; sicht = SICHT; }

  /* ---------- Größe ---------- */
  function groesse() {
    if (!cv) { return; }
    W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) { return; }
    dpr = Math.min(w.devicePixelRatio || 1, grenze); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    T = Math.max(28, Math.min(74, Math.min(W, H) / 10));               // der ganze Sichtkreis passt auf jedes Gerät: gleiche Chancen
    var n = Math.floor(Math.min(T * dpr, Math.sqrt((d.documentMode ? 4e6 : 9e6) / (K.W * K.H))));
    if (n !== q) { q = n; grund = B.boden(q); moebel = B.moebel(q); }
  }

  /* ---------- Steuerung: Finger irgendwo aufs Feld = Joystick, sonst Pfeiltasten oder WASD ---------- */
  var taste = {}, joy = null;
  function ab(e) { e.preventDefault(); if (!S.frei || joy) { return; } joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} }
  function zieh(e) { if (joy && joy.id === e.pointerId) { joy.x = e.clientX; joy.y = e.clientY; } }
  function auf(e) { if (joy && joy.id === e.pointerId) { joy = null; } }
  function los() { taste = {}; joy = null; }
  function runter(e) { var k = e.keyCode, t = e.target && e.target.tagName; if (t === "INPUT" || e.ctrlKey || e.altKey || e.metaKey) { return; } if ((k >= 37 && k <= 40) || k === 87 || k === 65 || k === 83 || k === 68) { taste[k] = 1; if (S.frei) { e.preventDefault(); } } }
  function hoch(e) { delete taste[e.keyCode]; }
  function richtung() {
    var x, y, l;
    if (joy) { x = joy.x - joy.x0; y = joy.y - joy.y0; l = Math.sqrt(x * x + y * y); return l < 8 ? null : { x: x / l, y: y / l, m: Math.min(1, l / 46) }; }
    x = (taste[39] || taste[68] ? 1 : 0) - (taste[37] || taste[65] ? 1 : 0); y = (taste[40] || taste[83] ? 1 : 0) - (taste[38] || taste[87] ? 1 : 0);
    if (!x && !y) { return null; } l = Math.sqrt(x * x + y * y); return { x: x / l, y: y / l, m: 1 };
  }
  function blick(f, x, y) { if (Math.abs(x) > Math.abs(y) * .8) { f.dir = x < 0 ? 1 : 2; } else { f.dir = y < 0 ? 3 : 0; } }

  /* ---------- Die anderen: gezeigt wird der Stand von vor einer halben Sekunde, dazwischen gleitend ---------- */
  function uhr(ms) { var o = ms - (+new Date()); off = off === null || Math.abs(o - off) > 3000 ? o : Math.max(o, off - 2); }   // die schnellste Antwort zählt; geht die Uhr falsch, langsam nachziehen
  function bilder(liste) {
    var i, k, f, b, s, da = {};
    for (i = 0; i < liste.length; i++) {
      k = liste[i][0]; b = liste[i][1]; f = F[k] || (F[k] = { p: [], x: 0, y: 0, dir: 0, geht: -1, a: 0, steht: 0 }); da[k] = 1;
      for (s = 0; s < b.length; s++) {
        if (f.p.length && b[s][0] <= f.p[f.p.length - 1][0]) { continue; }
        if (f.p.length && b[s][0] - f.p[f.p.length - 1][0] > 1500 && f.weg) { f.p = []; }       // war länger nicht zu sehen
        f.p.push(b[s]);
      }
      if (f.p.length > 12) { f.p.splice(0, f.p.length - 12); }
      f.weg = false;
    }
    for (i = 0; i < F.length; i++) { if (F[i] && !da[i]) { F[i].weg = true; } }
  }
  function anderer(f, dt) {
    var p = f.p, t = +new Date() + (off || 0) - PUFFER, a, b, k, x, y, dx, dy, l, n = p.length;
    if (!n) { f.a = 0; return; }
    while (p.length > 2 && p[1][0] <= t) { p.shift(); } n = p.length; a = p[0]; b = n > 1 ? p[1] : null;
    if (!b || t <= a[0]) { x = a[1]; y = a[2]; k = b ? b[3] : a[3]; }
    else {
      l = Math.sqrt((b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2])); k = (t - a[0]) / (b[0] - a[0]);
      if (l > 3) { k = k < 1 ? 0 : 1; }                                // versetzt, nicht gelaufen
      else if (k > 1) { k = Math.min(k, 1 + WEITER / (b[0] - a[0])); }   // Meldung verspätet: kurz weiterlaufen lassen
      x = a[1] + (b[1] - a[1]) * k; y = a[2] + (b[2] - a[2]) * k; if (k > 1 && !f.geist && !K.steht(x, y)) { x = b[1]; y = b[2]; } k = b[3];
    }
    if (f.a < .05 || Math.abs(x - f.x) + Math.abs(y - f.y) > 3) { f.x = x; f.y = y; f.dir = k || 0; }
    dx = (x - f.x) * Math.min(1, dt * 18); dy = (y - f.y) * Math.min(1, dt * 18); l = Math.sqrt(dx * dx + dy * dy); f.x += dx; f.y += dy;
    if (l > dt * .5) { blick(f, dx, dy); f.geht = Math.max(0, f.geht) + dt * 11; f.steht = 0; } else { f.steht += dt; if (f.steht > .12) { f.geht = -1; } }
    f.a = f.weg && t > p[p.length - 1][0] ? Math.max(0, f.a - dt * 6) : Math.min(1, f.a + dt * 6); if (f.weg && !f.a) { f.p = []; }
  }

  /* ---------- Schleife ---------- */
  function setz(x, y) { S.ich.x = x; S.ich.y = y; S.ich.geht = -1; if (Math.abs(cam.x - x) + Math.abs(cam.y - y) > 6) { cam.x = x; cam.y = y; } }
  function schleife(t) {
    if (!an) { return; }
    var dt = last ? Math.min(.12, (t - last) / 1000) : .016, r, i, m = S.ich, bx, by, l;
    if (last) { schnitt += (Math.min(200, t - last) - schnitt) * .02; if (schnitt > 34 && grenze > 1 && ++langsam > 90) { grenze = 1; q = 0; groesse(); } }   // schwaches Gerät: gröber zeichnen
    last = t; zeit += dt;
    if (api.takt) { api.takt(dt); }
    r = S.frei && S.duct === null ? richtung() : null; bx = m.x; by = m.y;
    if (r) {
      l = r.m * TEMPO * dt;
      if (m.geist) { m.x = Math.max(.6, Math.min(K.W - .6, m.x + r.x * l)); m.y = Math.max(.6, Math.min(K.H - .6, m.y + r.y * l)); } else { K.schritt(m, r.x * l, r.y * l); }
      blick(m, r.x, r.y);
    }
    if (r && Math.abs(m.x - bx) + Math.abs(m.y - by) > dt * .3) { m.geht = Math.max(0, m.geht) + dt * 11 * Math.max(.5, r.m); } else { m.geht = -1; }
    for (i = 0; i < F.length; i++) { if (F[i]) { anderer(F[i], dt); } }
    for (i = klappen.length - 1; i >= 0; i--) { klappen[i].t += dt; if (klappen[i].t > .7) { klappen.splice(i, 1); } }
    sicht += ((S.dunkel && !S.tro && !m.geist ? DUNKEL : SICHT) - sicht) * Math.min(1, dt * 5);
    cam.x += (m.x - cam.x) * Math.min(1, dt * 9); cam.y += (m.y - .5 - cam.y) * Math.min(1, dt * 9);
    if (W && grund) { malen(); }
    rAF(schleife);
  }
  function sx(x) { return Math.round((x - cam.x) * T + W / 2); }
  function sy(y) { return Math.round((y - cam.y) * T + H / 2); }
  function ring(m, f) { var p = ruhig ? 1 : 1 + Math.sin(zeit * 3) * .08; c.strokeStyle = f; c.lineWidth = 3; c.save(); c.translate(sx(m.x), sy(m.y)); c.scale(1, .5); c.beginPath(); c.arc(0, 0, T * .52 * p, 0, Math.PI * 2); c.restore(); c.stroke(); }
  function malen() {
    var schrift, i, l, m, liste = [], f, x0 = (W / 2) / T + 2, y0 = (H / 2) / T + 3, X, Y, ich = S.ich, tu = K.zu(), frei = ich.geist;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#171221"; c.fillRect(0, 0, W, H);
    c.drawImage(grund, sx(0), sy(0), grund.width * T / q, grund.height * T / q);
    for (i = 0; i < klappen.length; i++) { klappeMalen(klappen[i]); }
    if (S.tro && !ich.geist) { for (i = 0; i < K.SCHACHT.length; i++) { ring({ x: K.SCHACHT[i][0], y: K.SCHACHT[i][1] }, "rgba(232,90,76,.8)"); } }
    for (i = 0; i < S.plaetze.length; i++) { ring(S.plaetze[i], "#ffe08a"); }
    for (i = 0; i < S.alarm.length; i++) { ring(S.alarm[i], "#ff6a5c"); }
    if (S.ziel >= 0 && F[S.ziel]) { ring(F[S.ziel], "#8fdcff"); }
    for (i = 0; i < moebel.length; i++) { m = moebel[i]; if (m.x + m.w > cam.x - x0 && m.x < cam.x + x0 && m.y + m.h > cam.y - y0 && m.y < cam.y + y0) { liste.push({ y: m.fuss, m: m }); } }
    for (i = 0; i < tu.length; i++) { liste.push({ y: tu[i][1] + .9, tu: tu[i] }); }
    for (i = 0; i < S.leichen.length; i++) { m = S.leichen[i]; if (frei || K.sieht(ich.x, ich.y, m[1], m[2], sicht + .3)) { if (m[3] && !laut[m[0]] && (!frei || (Math.abs(m[1] - cam.x) < W / 2 / T && Math.abs(m[2] - cam.y) < H / 2 / T))) { laut[m[0]] = true; if (api.sturz) { api.sturz(m[0]); } } if (m[3] && !fall[m[0]] && !ruhig) { fall[m[0]] = zeit; } l = fall[m[0]] ? (zeit - fall[m[0]]) / 1.3 : 1; liste.push({ y: m[2] - .05, f: { x: m[1], y: m[2], tot: true, fall: Math.min(1, l), seite: platz(m, -1) || !platz(m, 1) ? -1 : 1, eng: !platz(m, -1) && !platz(m, 1), col: S.spieler[m[0]].col } }); } }
    for (i = 0; i < F.length; i++) { f = F[i]; if (f && f.a > 0 && S.spieler[i] && (frei || K.sieht(ich.x, ich.y, f.x, f.y, sicht + .3))) { f.col = S.spieler[i].col; f.name = S.spieler[i].name; f.bot = S.spieler[i].bot === 1; f.geist = S.spieler[i].tot; f.nr = i; f.engel = !!S.spieler[i].engel; f.rot = S.spieler[i].tro && S.tro; liste.push({ y: f.y + .2, f: f }); } }
    liste.push({ y: ich.y + .2, f: ich });
    liste.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < liste.length; i++) {
      if (liste[i].m) { m = liste[i].m; c.drawImage(m.cv, sx(m.x), sy(m.y), m.w * T, m.h * T); lebend(m); continue; }
      c.save();
      if (liste[i].tu) { c.translate(sx(liste[i].tu[0]), sy(liste[i].tu[1])); c.scale(T, T); B.tuer(c); c.restore(); continue; }
      f = liste[i].f; f.zu = (zeit + f.col * 1.7) % 3.9 < .12; c.globalAlpha = (f.a === undefined ? 1 : f.a) * (f.geist || (f === ich && S.duct !== null) ? .45 : 1);
      c.translate((f.x - cam.x) * T + W / 2, (f.y - cam.y) * T + H / 2 - (f.geist && !ruhig ? (Math.sin(zeit * 2.2 + f.col) * .06 + .1) * T : 0)); c.scale(T, T); B.figur(c, f, zeit); if (S.schild >= 0 && f.nr === S.schild) { c.globalAlpha = 1; B.schild(c, zeit, 0); } c.restore();
    }
    dunkel(frei);
    for (i = bruch.length - 1; i >= 0; i--) { l = (zeit - bruch[i].t) / .8; if (l >= 1) { bruch.splice(i, 1); continue; } c.save(); c.translate(sx(bruch[i].x), sy(bruch[i].y)); c.scale(T, T); B.schild(c, zeit, Math.max(.01, l)); c.restore(); }
    c.textAlign = "center"; c.font = schrift = "600 " + Math.max(12, Math.round(T * .27)) + "px " + B.FONT; c.lineJoin = "round";
    for (i = 0; i < liste.length; i++) { f = liste[i].f; if (!f || f.tot || !f.name || (f.a !== undefined && f.a < .5)) { continue; } X = (f.x - cam.x) * T + W / 2; Y = (f.y - cam.y) * T + H / 2 + T * .42; c.lineWidth = 4; c.strokeStyle = "rgba(20,12,34,.85)"; c.strokeText(f.name, X, Y); c.fillStyle = f.rot || (f === ich && S.tro) ? "#ff9a8c" : "#fff"; c.fillText(f.name, X, Y); if (f.bot) { c.font = "600 " + Math.max(10, Math.round(T * .2)) + "px " + B.FONT; c.strokeText("Bot", X, Y + T * .24); c.fillStyle = "#c4b9d6"; c.fillText("Bot", X, Y + T * .24); c.font = schrift; } }
    if (S.duct === null) { for (i = 0; i < S.plaetze.length; i++) { zeiger(S.plaetze[i], "#ffe08a"); } for (i = 0; i < S.alarm.length; i++) { zeiger(S.alarm[i], "#ff6a5c"); } }
    if (joy) { var g = 46, p; X = joy.x - joy.x0; Y = joy.y - joy.y0; p = Math.sqrt(X * X + Y * Y); p = p > g ? g / p : 1; m = cv.getBoundingClientRect(); c.strokeStyle = "rgba(255,255,255,.4)"; c.lineWidth = 3; c.beginPath(); c.arc(joy.x0 - m.left, joy.y0 - m.top, g, 0, Math.PI * 2); c.stroke(); B.ell(c, "rgba(255,255,255,.55)", joy.x0 - m.left + X * p, joy.y0 - m.top + Y * p, 20, 20); }
  }
  function klappeMalen(k) {                         // Gitter klappt kurz hoch, darunter Dunkel und etwas Staub
    var o = K.SCHACHT[k.k], a = Math.sin(Math.min(1, k.t / .7) * Math.PI), i;
    c.save(); c.translate(sx(o[0]), sy(o[1])); c.scale(T, T); B.box(c, "#05030a", -.5, -.31, 1, .62, .08); B.box(c, "#8f87a3", -.55, -.36 - a * .42, 1.1, .72 * (1 - a * .75) + .05, .08);
    for (i = 0; i < 5; i++) { c.globalAlpha = (1 - k.t / .7) * .5; B.ell(c, "#cfc8da", (i - 2) * .26 * (1 + k.t), .3 - k.t * .5, .12, .09); } c.restore();
  }
  function lebend(o) {                              // blinkende Lämpchen und drehende Lüfter
    var i, k, m = o.m, X = sx(m.x), Y = sy(m.y + m.h - m.z), a, steht = S.steht;
    if (m.t === "rack") { for (i = 0; i < m.w; i++) { for (k = 0; k < 6; k++) { a = B.rnd(i * 13 + k * 7 + m.x + (ruhig ? 0 : Math.floor(zeit * (1.5 + B.rnd(i + k) * 3)))); c.fillStyle = a > .4 ? "#7bf0a0" : "#23513c"; c.fillRect(X + (i + .2) * T, Y + (.22 + k * .2) * T, T * .07, T * .06); c.fillStyle = a > .7 ? "#ffd86b" : "#4c4526"; c.fillRect(X + (i + .32) * T, Y + (.22 + k * .2) * T, T * .07, T * .06); } } }
    if (m.t === "kuehler") { for (i = 0; i < 2; i++) { c.save(); c.translate(X + (.8 + i * 1.4) * T, Y + (m.z - .82) * T); c.rotate(steht || ruhig ? .3 : zeit * 9); for (k = 0; k < 5; k++) { c.rotate(Math.PI * .4); c.fillStyle = steht ? "#9a9184" : "#7cc3d0"; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(T * .2, -T * .26, T * .48, -T * .1); c.quadraticCurveTo(T * .3, T * .04, 0, 0); c.fill(); } B.ell(c, "#e88032", 0, 0, T * .1, T * .1); c.restore(); } }
  }
  var nacht = d.createElement("canvas"), nc = nacht.getContext("2d");
  function dunkel(frei) {                           // dunkle Folie in halber Auflösung, Sichtfeld weich ausgestanzt; Geister sehen alles
    var o = S.ich, v, i, g, X = (o.x - cam.x) * T + W / 2, Y = (o.y - cam.y) * T + H / 2, b = Math.ceil(W / 2), h = Math.ceil(H / 2), rot = S.steht && !ruhig ? .1 + Math.sin(zeit * 5) * .06 : 0;
    if (frei) { c.fillStyle = "rgba(40,60,110,.22)"; c.fillRect(0, 0, W, H); }
    else {
      v = K.sichtfeld(o.x, o.y - .05, sicht);
      if (nacht.width !== b || nacht.height !== h) { nacht.width = b; nacht.height = h; }
      nc.setTransform(1, 0, 0, 1, 0, 0); nc.globalCompositeOperation = "source-over"; nc.clearRect(0, 0, b, h); nc.fillStyle = S.dunkel ? "rgba(16,9,28,.9)" : "rgba(16,9,28,.68)"; nc.fillRect(0, 0, b, h);
      nc.setTransform(.5, 0, 0, .5, 0, 0); nc.globalCompositeOperation = "destination-out"; nc.beginPath();
      for (i = 0; i < v.length; i++) { nc.lineTo((v[i][0] - cam.x) * T + W / 2, (v[i][1] - cam.y) * T + H / 2); }
      nc.closePath(); g = nc.createRadialGradient(X, Y, sicht * T * .6, X, Y, sicht * T); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)"); nc.fillStyle = g; nc.fill();
      c.drawImage(nacht, 0, 0, b * 2, h * 2);
    }
    if (rot) { c.fillStyle = "rgba(255,60,40," + rot + ")"; c.fillRect(0, 0, W, H); }
  }
  function zeiger(m, f) {                           // Pfeil am Rand zum nächsten Ziel
    var dx = m.x - S.ich.x, dy = m.y - S.ich.y, l = Math.sqrt(dx * dx + dy * dy), r = Math.min(W, H) * .4, a = Math.atan2(dy, dx); if (l * T < r + T) { return; }
    c.save(); c.translate((S.ich.x - cam.x) * T + W / 2 + Math.cos(a) * r, (S.ich.y - .4 - cam.y) * T + H / 2 + Math.sin(a) * r); c.rotate(a); c.fillStyle = f; c.strokeStyle = "rgba(20,12,34,.8)"; c.lineWidth = 3; c.beginPath(); c.moveTo(13, 0); c.lineTo(-7, -10); c.lineTo(-2, 0); c.lineTo(-7, 10); c.closePath(); c.stroke(); c.fill(); c.restore();
  }
  /* Übersichtskarte in ein Canvas zeichnen; liefert Pixel je Feld */
  function plan(p) {
    var k = p.clientWidth / K.W, r = dpr, x, i, m, o = S.ich, z = K.zu(); p.width = p.clientWidth * r; p.height = Math.round(k * K.H) * r; x = p.getContext("2d"); x.scale(r, r);
    for (i = 0; i < K.GANG.length; i++) { m = K.GANG[i]; B.box(x, "#6d6585", m[0] * k, m[1] * k, m[2] * k, m[3] * k); }
    for (i = 0; i < z.length; i++) { B.box(x, "#e8443c", z[i][0] * k, z[i][1] * k, k, k); }
    for (i = 0; i < K.RAUM.length; i++) { m = K.RAUM[i]; B.box(x, m.f[0], m.x * k, m.y * k, m.w * k, m.h * k, 4); x.fillStyle = m.id === "kueche" ? "#1d2a22" : "#fff"; x.textAlign = "center"; x.font = "600 " + Math.max(9, Math.min(17, k * 1.25)) + "px " + B.FONT; x.fillText(m.name, (m.x + m.w / 2) * k, (m.y + m.h / 2 + .4) * k); }
    if (S.tro) { for (i = 0; i < K.NETZ.length; i++) { x.strokeStyle = "rgba(255,106,92,.75)"; x.lineWidth = 2; x.beginPath(); for (m = 0; m < K.NETZ[i].length; m++) { x.lineTo(K.SCHACHT[K.NETZ[i][m]][0] * k, K.SCHACHT[K.NETZ[i][m]][1] * k); } x.stroke(); } for (i = 0; i < K.SCHACHT.length; i++) { m = K.SCHACHT[i]; B.box(x, "#ff6a5c", m[0] * k - 5, m[1] * k - 4, 10, 8, 2); } }
    function punkt(l, f) { for (i = 0; i < l.length; i++) { B.ell(x, "#2b2338", l[i].x * k, l[i].y * k, 7, 7); B.ell(x, f, l[i].x * k, l[i].y * k, 5, 5); } }
    punkt(S.plaetze, "#ffe08a"); punkt(S.alarm, "#ff6a5c"); B.ell(x, "#fff", o.x * k, o.y * k, 8, 8); B.ell(x, B.FARBE[o.col][1], o.x * k, o.y * k, 6, 6);
    return k;
  }
  function kopf(cv2, col, opt) {                    // kleine Figur in ein Canvas, z. B. für Lobby und Besprechung
    var x = cv2.getContext("2d"), f = opt || {}, s = cv2.width / 1.36; x.clearRect(0, 0, cv2.width, cv2.height); x.save(); x.translate(cv2.width / 2 - (f.tot ? -s * .04 : 0), cv2.height * .93); x.scale(s, s); B.figur(x, { col: col, dir: 0, geht: -1, tot: f.tot }, .4); x.restore();
  }
  /* Nächste lebende Figur im Umkreis r, die ok(i) erfüllt, oder -1 */
  function naechster(r, ok, frei) {
    var i, f, dx, dy, l, b = -1, o = S.ich;
    for (i = 0; i < F.length; i++) { f = F[i]; if (!f || f.a < .5 || !ok(i)) { continue; } dx = f.x - o.x; dy = f.y - o.y; l = Math.sqrt(dx * dx + dy * dy); if (l < r && (frei || K.sieht(o.x, o.y, f.x, f.y, r))) { r = l; b = i; } }
    return b;
  }
  function held(cv2) {                              // Bild für die Startseite: Ausschnitt der Serverhalle mit ein paar Figuren
    var x = cv2.getContext("2d"), s = cv2.width / 11, g = B.boden(s), m = B.moebel(s), l = [], i, f; x.fillStyle = "#171221"; x.fillRect(0, 0, cv2.width, cv2.height); x.translate(-16.2 * s, -11.6 * s); x.drawImage(g, 0, 0);
    for (i = 0; i < m.length; i++) { l.push({ y: m[i].fuss, m: m[i] }); }
    f = [{ x: 18.4, y: 16.1, dir: 2, geht: 1, col: 1 }, { x: 20.2, y: 15.7, dir: 0, geht: -1, col: 3 }, { x: 23, y: 14.2, dir: 1, geht: 2.4, col: 6 }, { x: 25.6, y: 16.2, dir: 1, geht: -1, tot: true, col: 7 }];
    for (i = 0; i < f.length; i++) { l.push({ y: f[i].y + .2, f: f[i] }); } l.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < l.length; i++) { if (l[i].m) { x.drawImage(l[i].m.cv, l[i].m.x * s, l[i].m.y * s); } else { x.save(); x.translate(l[i].f.x * s, l[i].f.y * s); x.scale(s, s); B.figur(x, l[i].f, .3); x.restore(); } }
  }
  var api = {
    naechster: naechster, held: held, S: S, takt: null, sturz: null, neu: neu, uhr: uhr, bilder: bilder, setz: setz, plan: plan, kopf: kopf, los: los,
    splittern: function (i) { if (F[i]) { bruch.push({ x: F[i].x, y: F[i].y, t: zeit }); } },
    klappe: function (k) { klappen.push({ k: k, t: 0 }); },
    start: function (el) {
      if (an) { return; } cv = el; c = cv.getContext("2d"); an = true; last = 0;
      cv.addEventListener("pointerdown", ab, false); cv.addEventListener("pointermove", zieh, false); cv.addEventListener("pointerup", auf, false); cv.addEventListener("pointercancel", auf, false);
      d.addEventListener("keydown", runter, false); d.addEventListener("keyup", hoch, false); w.addEventListener("blur", los, false); w.addEventListener("resize", groesse, false);
      groesse(); cam.x = S.ich.x; cam.y = S.ich.y; rAF(schleife);
      if (d.fonts && d.fonts.ready) { d.fonts.ready.then(function () { q = 0; groesse(); }); }   // Bodenbeschriftung mit geladener Schrift
    },
    stop: function () {
      if (!an) { return; } an = false; los(); K.tueren(null);
      d.removeEventListener("keydown", runter, false); d.removeEventListener("keyup", hoch, false); w.removeEventListener("blur", los, false); w.removeEventListener("resize", groesse, false);
    },
    test: function () { return { F: F, T: T, W: W, H: H, cam: cam, sicht: sicht, schnitt: schnitt, grenze: grenze }; }
  };
  neu();
  return api;
})(KARTE, BILD);
