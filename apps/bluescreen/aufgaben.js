/* edding – Bluescreen: die Aufgaben als kleine Spiele in einem Fenster. AUFGABEN[id].start(canvas, fertig) liefert {halt}. Reines ES5.
   kabel … kaffee gehören zu den Plätzen in karte.js, licht und kuehlung sind die Reparaturen nach einer Sabotage. Identische Kopie in beiden Sammlungen. */
var AUFGABEN = (function (B) {
  "use strict";
  var rAF = window.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };
  function ton(n) { if (window.SND) { window.SND.play(n); } }
  /* Zeichenfläche 320 × 280, Zeiger in diesen Einheiten */
  function flaeche(cv, h) {
    var c = cv.getContext("2d"), r = Math.min(window.devicePixelRatio || 1, 2), an = true, unten = false, s;
    function mass() { s = cv.clientWidth / 320; cv.width = Math.round(320 * s * r); cv.height = Math.round(280 * s * r); }
    function pos(e) { var q = cv.getBoundingClientRect(); return { x: (e.clientX - q.left) / q.width * 320, y: (e.clientY - q.top) / q.height * 280 }; }
    function dn(e) { unten = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); h.ab(pos(e)); }
    function mv(e) { if (unten) { e.preventDefault(); h.zieh(pos(e)); } }
    function up() { if (unten) { unten = false; h.los(); } }
    mass(); window.addEventListener("resize", mass, false);
    cv.onpointerdown = dn; cv.onpointermove = mv; cv.onpointerup = up; cv.onpointercancel = up;
    var last = 0;
    (function f(t) { if (!an) { return; } t = t || 0; var dt = last ? Math.min(.05, (t - last) / 1000) : .016; last = t; c.setTransform(s * r, 0, 0, s * r, 0, 0); h.bild(c, dt); rAF(f); })();
    return { halt: function () { an = false; window.removeEventListener("resize", mass, false); cv.onpointerdown = cv.onpointermove = cv.onpointerup = cv.onpointercancel = null; } };
  }
  function mischen(a) { var i, j, t; for (i = a.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function zeichen(c, n, x, y, r) {                 // Form je Farbe, damit es ohne Farbsehen geht
    var k, a; c.fillStyle = "#fff"; c.beginPath();
    if (n === 0) { c.arc(x, y, r * .8, 0, Math.PI * 2); }
    else if (n === 1) { c.rect(x - r * .75, y - r * .75, r * 1.5, r * 1.5); }
    else if (n === 2) { c.moveTo(x, y - r); c.lineTo(x + r, y + r * .8); c.lineTo(x - r, y + r * .8); c.closePath(); }
    else { for (k = 0; k < 10; k++) { a = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(x + Math.cos(a) * r * (k % 2 ? .48 : 1.12), y + Math.sin(a) * r * (k % 2 ? .48 : 1.12)); } c.closePath(); }
    c.fill();
  }
  var KF = ["#d8423c", "#3f74d8", "#3f9a4c", "#c98a14"];

  function kabel(cv, fertig) {
    var L = mischen([0, 1, 2, 3]), R = mischen([0, 1, 2, 3]), zu = {}, zieh = null, wo = null, falsch = 0, ende = false;
    function y(i) { return 52 + i * 59; }
    function leitung(c, f, x1, y1, x2, y2) {
      var d = Math.max(40, Math.abs(x2 - x1) * .5); c.lineCap = "round";
      c.strokeStyle = B.hell(f, -.4); c.lineWidth = 15; c.beginPath(); c.moveTo(x1, y1 + 2); c.bezierCurveTo(x1 + d, y1 + 12, x2 - d, y2 + 12, x2, y2 + 2); c.stroke();
      c.strokeStyle = f; c.lineWidth = 11; c.beginPath(); c.moveTo(x1, y1); c.bezierCurveTo(x1 + d, y1 + 10, x2 - d, y2 + 10, x2, y2); c.stroke(); c.lineCap = "butt";
    }
    var h = {
      ab: function (p) { var i; if (ende) { return; } for (i = 0; i < 4; i++) { if (p.x < 130 && Math.abs(p.y - y(i)) < 30 && zu[L[i]] === undefined) { zieh = i; wo = p; } } },
      zieh: function (p) { if (zieh !== null) { wo = p; } },
      los: function () {
        var i; if (zieh === null) { return; }
        for (i = 0; i < 4; i++) { if (wo.x > 200 && Math.abs(wo.y - y(i)) < 30) { if (R[i] === L[zieh]) { zu[R[i]] = 1; ton("stecker"); } else { falsch = .5; ton("falsch"); } } }
        zieh = null; for (i = 0; i < 4; i++) { if (zu[i] === undefined) { return; } }
        ende = true; setTimeout(fertig, 650);
      },
      bild: function (c, dt) {
        var i; falsch = Math.max(0, falsch - dt);
        B.box(c, "#352d50", 0, 0, 320, 280); for (i = 0; i < 9; i++) { B.box(c, "#3d355b", 0, 8 + i * 31, 320, 15); }
        B.box(c, "#c9c4d8", 0, 14, 62, 252, 6); B.box(c, "#c9c4d8", 258, 14, 62, 252, 6);
        for (i = 0; i < 4; i++) {
          B.box(c, "#241e38", 12, y(i) - 20, 44, 40, 6); B.box(c, "#241e38", 264, y(i) - 20, 44, 40, 6); B.box(c, KF[R[i]], 269, y(i) - 15, 34, 30, 4); zeichen(c, R[i], 286, y(i), 8);
          B.box(c, zu[R[i]] ? "#7be07b" : "#6f6785", 312, y(i) - 4, 6, 8);
        }
        for (i = 0; i < 4; i++) { if (zu[L[i]]) { leitung(c, KF[L[i]], 58, y(i), 262, y(R.indexOf(L[i]))); } }
        for (i = 0; i < 4; i++) { B.box(c, KF[L[i]], 17, y(i) - 15, 34, 30, 4); zeichen(c, L[i], 34, y(i), 8); if (!zu[L[i]] && i !== zieh) { B.box(c, KF[L[i]], 54, y(i) - 7, 26, 14, 3); B.box(c, "#e8dfc8", 80, y(i) - 5, 14, 10, 2); } }
        if (zieh !== null) { leitung(c, KF[L[zieh]], 58, y(zieh), wo.x - 12, wo.y); B.box(c, "#e8dfc8", wo.x - 14, wo.y - 6, 18, 12, 2); }
        if (falsch) { B.box(c, "rgba(232,68,60," + falsch * .6 + ")", 0, 0, 320, 280); }
      }
    }, f = flaeche(cv, h);
    f.test = function () { return { L: L, R: R, y: y }; };
    return f;
  }

  function luefter(cv, fertig) {
    var staub = [], weg = [], dreh = 0, tempo = 0, i, a, r, letzte = null, ende = false, gesamt = 30, wischT = 0;
    for (i = 0; i < gesamt; i++) { a = i * 2.399; r = 18 + Math.sqrt(i / gesamt) * 84; staub.push({ x: 160 + Math.cos(a) * r, y: 140 + Math.sin(a) * r, r: 15 + B.rnd(i) * 9, n: i, h: 2 }); }
    function wisch(p) {
      var k, s, dx, dy, l = letzte || p, sx = p.x - l.x, sy = p.y - l.y, n = Math.max(1, Math.ceil(Math.sqrt(sx * sx + sy * sy) / 8)), j, q, vor = staub.length;
      if (ende || Math.abs(sx) + Math.abs(sy) < 1) { return; }
      for (j = 1; j <= n; j++) { q = { x: l.x + sx * j / n, y: l.y + sy * j / n };
        for (k = staub.length - 1; k >= 0; k--) { s = staub[k]; dx = s.x - q.x; dy = s.y - q.y; if (dx * dx + dy * dy < 24 * 24) { staub.splice(k, 1); s.vx = sx * 4 + (Math.random() - .5) * 90; s.vy = sy * 4 - 60; s.a = 1; weg.push(s); } }
      }
      if (staub.length < vor && +new Date() - wischT > 150) { wischT = +new Date(); ton("wischen"); }
      letzte = p; if (!staub.length) { ende = true; ton("luefteran"); setTimeout(fertig, 1500); }
    }
    function flocke(c, s, al) { var k; c.globalAlpha = al; for (k = 0; k < 5; k++) { B.ell(c, ["#b7aea0", "#a39a8c", "#c9c0b2"][(s.n + k) % 3], s.x + Math.cos(k * 1.26 + s.n) * s.r * .5, s.y + Math.sin(k * 1.26 + s.n) * s.r * .4, s.r * .6, s.r * .5); } c.globalAlpha = 1; }
    var h = {
      ab: function (p) { letzte = p; }, zieh: wisch, los: function () { letzte = null; },
      bild: function (c, dt) {
        var k, s; if (ende) { tempo = Math.min(22, tempo + dt * 18); } dreh += tempo * dt;
        B.box(c, "#d5dfdf", 0, 0, 320, 280); for (k = 0; k < 4; k++) { B.ell(c, "#93a6a9", k % 2 ? 294 : 26, k < 2 ? 26 : 254, 8, 8); B.box(c, "#5f7378", (k % 2 ? 294 : 26) - 6, (k < 2 ? 26 : 254) - 1.5, 12, 3); }
        B.ell(c, "#a9babc", 160, 140, 126, 126); B.ell(c, "#1f3238", 160, 140, 116, 116);
        c.save(); c.translate(160, 140); c.rotate(dreh);
        for (k = 0; k < 7; k++) { c.save(); c.rotate(k * Math.PI * 2 / 7); c.fillStyle = "#58a4b3"; c.beginPath(); c.moveTo(16, -10); c.quadraticCurveTo(70, -58, 104, -28); c.quadraticCurveTo(112, 4, 100, 16); c.quadraticCurveTo(60, -10, 18, 12); c.closePath(); c.fill(); c.fillStyle = "rgba(255,255,255,.22)"; c.beginPath(); c.moveTo(24, -12); c.quadraticCurveTo(70, -54, 102, -28); c.quadraticCurveTo(66, -40, 24, -12); c.fill(); c.restore(); }
        B.ell(c, "#e88032", 0, 0, 25, 25); B.ell(c, "#f3a05c", -4, -5, 13, 11); c.restore();
        for (k = 0; k < staub.length; k++) { flocke(c, staub[k], .96); }
        for (k = weg.length - 1; k >= 0; k--) { s = weg[k]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt; s.a -= dt * 1.7; if (s.a <= 0) { weg.splice(k, 1); } else { flocke(c, s, s.a); } }
        B.box(c, "#1f3238", 110, 262, 100, 8, 4); B.box(c, "#7be07b", 110, 262, Math.max(8, 100 * (1 - staub.length / gesamt)), 8, 4);
      }
    }, f = flaeche(cv, h);
    f.test = function () { return { rest: staub.length }; };
    return f;
  }
  function schatten(c, x, y, w, h) { B.box(c, "rgba(0,0,0,.28)", x + 3, y + 4, w, h, 6); }
  function text(c, t, x, y, g, f, l) { c.font = "700 " + g + "px " + B.FONT; c.textAlign = l || "center"; c.fillStyle = f; c.fillText(t, x, y); }

  /* Festplatte: kaputte (rotes Licht) nach rechts herausziehen, neue hineinschieben */
  function platte(cv, fertig) {
    var kaputt = Math.floor(Math.random() * 4), stufe = 0, zieh = null, neu = { x: 226, y: 196 }, ende = false, zeit = 0;
    function y(i) { return 26 + i * 60; }
    function lauf(c, x, py, neuteil, licht) {
      schatten(c, x, py, 84, 44); B.box(c, neuteil ? "#dfe5ee" : "#8d99ad", x, py, 84, 44, 6); B.box(c, neuteil ? "#aab6c8" : "#5d6980", x + 6, py + 8, 50, 28, 4); for (var k = 0; k < 4; k++) { B.box(c, "#2b3448", x + 11 + k * 11, py + 13, 5, 18, 2); }
      B.ell(c, licht, x + 70, py + 14, 5, 5); B.box(c, "#2b3448", x + 64, py + 26, 12, 10, 3);
    }
    var h = {
      ab: function (p) {
        if (ende) { return; }
        if (stufe === 0 && p.x > 30 && p.x < 186 && Math.abs(p.y - y(kaputt) - 22) < 30) { zieh = { dx: p.x - 70, x: 70, y: y(kaputt), dy: p.y - y(kaputt) }; }
        else if (stufe === 1 && p.x > neu.x - 10 && p.y > neu.y - 14 && p.y < neu.y + 58) { zieh = { dx: p.x - neu.x, dy: p.y - neu.y, x: neu.x, y: neu.y }; }
      },
      zieh: function (p) { if (!zieh) { return; } zieh.x = Math.max(4, Math.min(232, p.x - zieh.dx)); zieh.y = Math.max(4, Math.min(232, p.y - zieh.dy)); if (stufe === 0) { zieh.x = Math.max(70, zieh.x); if (zieh.x < 150) { zieh.y = y(kaputt); } } },
      los: function () {
        if (!zieh) { return; }
        if (stufe === 0) { if (zieh.x > 150) { stufe = 1; ton("platteraus"); } }
        else if (zieh.x < 130 && Math.abs(zieh.y - y(kaputt)) < 32) { stufe = 2; ende = true; ton("platterein"); setTimeout(fertig, 700); }
        zieh = null;
      },
      bild: function (c, dt) {
        var i, an; zeit += dt; an = zeit % .7 < .4;
        B.box(c, "#2a3245", 0, 0, 320, 280); B.box(c, "#151b29", 48, 12, 128, 256, 8); B.box(c, "#3c475f", 188, 12, 122, 256, 10); text(c, "Ersatz", 249, 184, 14, "#c9d3e4");
        for (i = 0; i < 4; i++) { B.box(c, "#0b0f19", 62, y(i) - 4, 100, 52, 6); if (i !== kaputt) { lauf(c, 70, y(i), false, "#7be07b"); } }
        if (stufe === 0 && !zieh) { lauf(c, 70, y(kaputt), false, an ? "#ff5a4c" : "#5a1c18"); }
        if (stufe === 2) { lauf(c, 70, y(kaputt), true, "#7be07b"); }
        if (stufe < 2) { if (stufe === 1 && zieh) { B.box(c, "rgba(255,224,138,.28)", 62, y(kaputt) - 4, 100, 52, 6); } else { lauf(c, neu.x, neu.y, true, "#5a6478"); } }
        if (stufe === 1 && !zieh && an) { c.strokeStyle = "#ffe08a"; c.lineWidth = 3; B.rr(c, neu.x - 5, neu.y - 5, 94, 54, 9); c.stroke(); }
        if (zieh) { lauf(c, zieh.x, zieh.y, stufe === 1, stufe ? "#5a6478" : "#ff5a4c"); }
      }
    }, f = flaeche(cv, h);
    f.test = function () { return { kaputt: kaputt, y: y, neu: neu, stufe: stufe }; };
    return f;
  }

  /* Sicherungen: gefallene Hebel hochschieben, dann den Hauptschalter */
  function sicherung(cv, fertig) {
    var i, h = [], zieh = -1, aus = mischen([0, 1, 2, 3, 4]).slice(0, 3), haupt = 1, ende = false;
    for (i = 0; i < 5; i++) { h.push(aus.indexOf(i) < 0 ? 0 : 1); }
    function alle() { var k; for (k = 0; k < 5; k++) { if (h[k] > 0) { return false; } } return true; }
    function hy(v) { return 58 + v * 62; }
    var m = {
      ab: function (p) { var k; if (ende) { return; } if (p.x > 250) { if (alle()) { zieh = 5; } return; } for (k = 0; k < 5; k++) { if (Math.abs(p.x - 38 - k * 46) < 23 && h[k] > 0) { zieh = k; } } },
      zieh: function (p) { if (zieh < 0) { return; } var v = Math.max(0, Math.min(1, (p.y - 75) / (zieh === 5 ? 110 : 62))); if (zieh === 5) { haupt = v; } else { h[zieh] = v; } },
      los: function () { if (zieh < 0) { return; } if (zieh === 5) { haupt = haupt < .3 ? 0 : 1; if (!haupt) { ende = true; ton("stroman"); setTimeout(fertig, 700); } } else { h[zieh] = h[zieh] < .35 ? 0 : 1; if (!h[zieh]) { ton("hebel"); } } zieh = -1; },
      bild: function (c) {
        var k, x; B.box(c, "#6d5a33", 0, 0, 320, 280); B.box(c, "#e9e3d2", 8, 14, 238, 252, 10); B.box(c, "#d0c8b2", 254, 14, 58, 252, 10);
        for (k = 0; k < 5; k++) { x = 38 + k * 46; B.box(c, "#fbf8ef", x - 19, 34, 38, 150, 6); B.box(c, "#3b352b", x - 9, 50, 18, 100, 5); B.box(c, h[k] > 0 ? "#d8423c" : "#3f9a4c", x - 14, hy(h[k]), 28, 32, 5); B.box(c, "rgba(255,255,255,.3)", x - 14, hy(h[k]), 28, 8, 4); B.ell(c, h[k] > 0 ? "#d8423c" : "#7be07b", x, 168, 6, 6); text(c, ["A", "B", "C", "D", "E"][k], x, 212, 17, "#3b352b"); }
        text(c, alle() ? (haupt ? "Jetzt den Hauptschalter" : "Strom ist da") : "Rote Hebel hoch", 127, 245, 15, "#3b352b");
        B.box(c, "#3b352b", 273, 50, 20, 176, 6); B.box(c, alle() ? "#e88032" : "#8c8370", 261, 58 + haupt * 110, 44, 48, 8); B.box(c, "rgba(255,255,255,.3)", 261, 58 + haupt * 110, 44, 10, 6);
      }
    }, f = flaeche(cv, m);
    f.test = function () { return { h: h, hy: hy }; };
    return f;
  }

  /* Bänder: nach Nummern ordnen, zwei tauschen durch Ziehen */
  function band(cv, fertig) {
    var a = mischen([1, 2, 3, 4, 5]), zieh = -1, wo = null, ende = false, i, F = ["#e8c26a", "#79b7a6", "#d97b6a", "#8d9fd0", "#c59ad6"];
    for (i = 0; i < 5 && a[i] === i + 1; i++) {} if (i > 3) { a = [3, 1, 5, 2, 4]; }
    function x(k) { return 14 + k * 60; }
    function kass(c, n, px, py) { schatten(c, px, py, 52, 124); B.box(c, F[n - 1], px, py, 52, 124, 7); B.box(c, "#f7f1e2", px + 7, py + 10, 38, 48, 5); text(c, n, px + 26, py + 45, 30, "#2b2338"); for (var k = 0; k < 2; k++) { B.ell(c, "#2b2338", px + 26, py + 76 + k * 28, 11, 11); B.ell(c, "#f7f1e2", px + 26, py + 76 + k * 28, 5, 5); } }
    var h = {
      ab: function (p) { var k = Math.floor((p.x - 11) / 60); if (!ende && k >= 0 && k < 5 && p.y > 60 && p.y < 220) { zieh = k; wo = p; } },
      zieh: function (p) { if (zieh >= 0) { wo = p; } },
      los: function () {
        var k, t; if (zieh < 0) { return; } k = Math.max(0, Math.min(4, Math.floor((wo.x - 11) / 60))); t = a[k]; a[k] = a[zieh]; a[zieh] = t; if (k !== zieh) { ton("kassette"); } zieh = -1;
        for (k = 0; k < 5; k++) { if (a[k] !== k + 1) { return; } } ende = true; setTimeout(fertig, 700);
      },
      bild: function (c) {
        var k; B.box(c, "#6b3f30", 0, 0, 320, 280); B.box(c, "#33201b", 6, 56, 308, 158, 8); B.box(c, "#99694a", 0, 206, 320, 18); text(c, ende ? "Geordnet" : "1 bis 5 von links nach rechts", 160, 36, 17, "#f7e7cf");
        for (k = 0; k < 5; k++) { if (k !== zieh) { kass(c, a[k], x(k), 80); } text(c, k + 1, x(k) + 26, 252, 18, a[k] === k + 1 ? "#a6f0b4" : "#d9b99a"); }
        if (zieh >= 0) { kass(c, a[zieh], wo.x - 26, wo.y - 62); }
      }
    }, f = flaeche(cv, h);
    f.test = function () { return { a: a, x: x }; };
    return f;
  }

  /* Kaffee: Tasse hinstellen, Knopf halten bis zur Marke */
  function kaffee(cv, fertig) {
    var t, tasse = { x: 30, y: 192 }, steht = false, zieh = null, voll = 0, giesst = false, ende = false, ueber = 0, zeit = 0, lauf = null;
    function fluss(an) { if (lauf) { lauf.stop(); lauf = null; } if (an && window.SND && window.SND.loop) { lauf = window.SND.loop("kaffee"); } }
    var h = {
      ab: function (p) { if (ende) { return; } if (!steht) { if (p.x > tasse.x - 16 && p.x < tasse.x + 86 && p.y > tasse.y - 20) { zieh = { x: p.x - tasse.x, y: p.y - tasse.y }; } } else if (!ueber && Math.abs(p.x - 246) < 42 && Math.abs(p.y - 76) < 42) { giesst = true; fluss(true); } },
      zieh: function (p) { if (zieh) { tasse.x = Math.max(0, Math.min(250, p.x - zieh.x)); tasse.y = Math.max(120, Math.min(200, p.y - zieh.y)); } },
      los: function () {
        if (zieh) { zieh = null; if (Math.abs(tasse.x - 146) < 44) { steht = true; tasse.x = 146; tasse.y = 176; ton("tasse"); } else { tasse.y = 192; } }
        if (giesst) { giesst = false; fluss(false); if (voll > .7 && voll <= .94) { ende = true; setTimeout(fertig, 700); } }
      },
      bild: function (c, dt) {
        var k, x = tasse.x, y = tasse.y; zeit += dt; if (giesst) { voll += dt * .48; if (voll > .94) { giesst = false; fluss(false); ton("falsch"); ueber = 1.1; } } if (ueber > 0) { ueber -= dt; if (ueber <= 0) { ueber = 0; voll = 0; } }
        B.box(c, "#7fae9f", 0, 0, 320, 280); for (k = 0; k < 5; k++) { B.box(c, "rgba(255,255,255,.12)", k * 66, 0, 3, 236); } B.box(c, "#efe7d6", 0, 236, 320, 44); B.box(c, "#cbbfa6", 0, 236, 320, 6);
        B.box(c, "#2f2a35", 112, 20, 180, 104, 12); B.box(c, "#2f2a35", 212, 100, 80, 140, 8); B.box(c, "#453e4f", 112, 226, 180, 16, 6); B.box(c, "#1b1622", 164, 118, 34, 18, 4); B.box(c, "#efe7d6", 128, 36, 66, 26, 5); text(c, steht ? (ende ? "fertig" : "halten") : "Tasse?", 161, 54, 14, "#2f2a35");
        B.ell(c, "#1b1622", 246, 76, 32, 32); B.ell(c, giesst ? "#7be07b" : steht && !ende ? "#e8443c" : "#7a7383", 246, giesst ? 76 : 73, 26, 26);
        if (giesst || ueber > 0) { B.box(c, "#5a3527", 178, 134, 6, y - 100 - voll * 50, 2); }
        schatten(c, x, y, 70, 58); B.box(c, "#d8423c", x + 62, y + 12, 20, 30, 10); B.box(c, "#7fae9f", x + 66, y + 18, 9, 18, 5); B.box(c, "#f7f3ea", x, y, 70, 58, 9); B.box(c, "#d9d2c2", x + 7, y + 5, 40, 48, 5); B.box(c, "#5a3527", x + 7, y + 5 + 48 * (1 - Math.min(1, voll)), 40, 48 * Math.min(1, voll), 4);
        B.box(c, "#3f9a4c", x + 47, y + 5 + 48 * .06, 9, 48 * .24, 2);
        if (ueber > 0) { B.ell(c, "#5a3527", x + 34, 236, 60, 7); }
        if (ende) { for (k = 0; k < 3; k++) { c.globalAlpha = .5; B.ell(c, "#fff", x + 14 + k * 14 + Math.sin(zeit * 5 + k) * 4, y - 14 - (zeit * 30 + k * 9) % 26, 6, 8); c.globalAlpha = 1; } }
        if (!steht && !zieh && zeit % 1 < .6) { c.strokeStyle = "#ffe08a"; c.lineWidth = 3; B.rr(c, x - 5, y - 5, 92, 68, 10); c.stroke(); }
      }
    }, f = flaeche(cv, h);
    t = f.halt; f.halt = function () { fluss(false); t(); };
    f.test = function () { return { voll: voll, steht: steht, tasse: tasse }; };
    return f;
  }

  /* Reparatur „Licht aus“: alle Schalter am Generator auf Grün */
  function generator(cv, fertig) {
    var s = [], i, ende = false, zeit = 0; for (i = 0; i < 6; i++) { s.push(0); } s[Math.floor(Math.random() * 6)] = 1;
    function ort(k) { return { x: 62 + k % 3 * 98, y: 104 + Math.floor(k / 3) * 98 }; }
    var h = {
      ab: function (p) { var k, o; if (ende) { return; } for (k = 0; k < 6; k++) { o = ort(k); if (Math.abs(p.x - o.x) < 44 && Math.abs(p.y - o.y) < 44) { s[k] = 1 - s[k]; ton("schalter"); } } for (k = 0; k < 6; k++) { if (!s[k]) { return; } } ende = true; ton("generator"); setTimeout(fertig, 600); },
      zieh: function () {}, los: function () {},
      bild: function (c, dt) {
        var k, o, n = 0; zeit += dt; for (k = 0; k < 6; k++) { n += s[k]; } B.box(c, "#a8322d", 0, 0, 320, 280); B.box(c, "#7b2320", 10, 10, 300, 42, 8); for (k = 0; k < 6; k++) { B.box(c, k < n ? "#7be07b" : "#4a1614", 20 + k * 47.5, 20, 41, 22, 5); }
        for (k = 0; k < 6; k++) { o = ort(k); B.box(c, "#e9e3d2", o.x - 40, o.y - 40, 80, 80, 12); B.box(c, "#2f2a35", o.x - 16, o.y - 30, 32, 60, 8); B.box(c, s[k] ? "#3f9a4c" : "#8c8494", o.x - 13, o.y + (s[k] ? -27 : 1), 26, 26, 6); B.ell(c, s[k] ? "#7be07b" : zeit % .8 < .4 ? "#ff5a4c" : "#5a1c18", o.x + 28, o.y - 27, 6, 6); }
      }
    }, f = flaeche(cv, h);
    f.test = function () { return { s: s, ort: ort }; };
    return f;
  }

  /* Reparatur „Kühlung kaputt“: Ventil zweimal herumdrehen, Richtung egal */
  function ventil(cv, fertig) {
    var w = 0, summe = 0, letzt = null, ende = false, SOLL = Math.PI * 4, klang = 0;
    function winkel(p) { return Math.atan2(p.y - 150, p.x - 124); }
    var h = {
      ab: function (p) { letzt = winkel(p); },
      zieh: function (p) {
        if (letzt === null || ende) { return; } var n = winkel(p), e = n - letzt; if (e > Math.PI) { e -= Math.PI * 2; } if (e < -Math.PI) { e += Math.PI * 2; } letzt = n; w += e; summe += e; klang += Math.abs(e); if (klang > .9) { klang = 0; ton("ventil"); }
        if (Math.abs(summe) >= SOLL) { ende = true; ton("wasser"); setTimeout(fertig, 600); }
      },
      los: function () { letzt = null; },
      bild: function (c) {
        var k, v = Math.min(1, Math.abs(summe) / SOLL); B.box(c, "#3b7480", 0, 0, 320, 280); B.box(c, "#8fb0b6", 98, 0, 52, 280); B.box(c, "#c7d9dc", 106, 0, 10, 280); B.box(c, "#6f9198", 84, 224, 80, 24, 6); B.box(c, "#6f9198", 84, 34, 80, 24, 6);
        c.save(); c.translate(124, 150); c.rotate(w); c.strokeStyle = "#8f221f"; c.lineWidth = 24; c.beginPath(); c.arc(0, 0, 84, 0, Math.PI * 2); c.stroke(); c.strokeStyle = "#e8443c"; c.lineWidth = 18; c.beginPath(); c.arc(0, -2, 84, 0, Math.PI * 2); c.stroke();
        for (k = 0; k < 4; k++) { c.rotate(Math.PI / 2); B.box(c, "#c93a33", -7, 0, 14, 82, 5); } B.ell(c, "#ffe08a", 0, -84, 9, 9); B.ell(c, "#2f2a35", 0, 0, 20, 20); B.ell(c, "#8c8494", 0, -2, 14, 14); c.restore();
        B.box(c, "#22333a", 248, 24, 52, 232, 12); B.box(c, "#5a1c18", 258, 36, 32, 208, 6); B.box(c, ende ? "#7be07b" : "#58a4b3", 258, 36 + 208 * (1 - v), 32, 208 * v, 6);
      }
    }, f = flaeche(cv, h);
    f.test = function () { return { x: 124, y: 150, r: 84 }; };
    return f;
  }
  return {
    kabel: { titel: "Kabel stecken", hilfe: "Zieh jedes Kabel zur Buchse mit dem gleichen Zeichen.", start: kabel },
    luefter: { titel: "Lüfter reinigen", hilfe: "Wisch den Staub von den Flügeln.", start: luefter },
    platte: { titel: "Festplatte tauschen", hilfe: "Zieh die kaputte Platte heraus und schieb die neue hinein.", start: platte },
    sicherung: { titel: "Sicherung umlegen", hilfe: "Schieb die roten Hebel hoch, dann den Hauptschalter.", start: sicherung },
    band: { titel: "Bänder sortieren", hilfe: "Zieh ein Band auf ein anderes, um beide zu tauschen.", start: band },
    kaffee: { titel: "Kaffee kochen", hilfe: "Stell die Tasse hin und halte den Knopf bis zur grünen Marke.", start: kaffee },
    licht: { titel: "Generator starten", hilfe: "Tipp auf die Schalter, bis alle grün sind.", start: generator },
    kuehlung: { titel: "Ventil öffnen", hilfe: "Dreh das Rad zweimal herum.", start: ventil }
  };
})(BILD);
