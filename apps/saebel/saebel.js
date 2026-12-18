/* edding – Säbel. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Jeder hat einen Säbel, in der Mitte erscheinen nacheinander Dinge. Ist es eine Frucht, gewinnt, wer zuerst in
   seine Hälfte tippt: Sein Säbel schneidet sie durch. Ist es keine Frucht (Basketball, Bombe, Blumenteller …),
   darf man nicht tippen – sonst zieht sich der eigene Säbel zurück und kommt nur langsam wieder. */
(function (w, d) {
  "use strict";
  var FRUIT = ["melone", "orange", "apfel", "zitrone", "kiwi", "pfirsich"];
  var JUNK = ["basketball", "fussball", "bombe", "blume", "tennis", "stein"];
  var DELAY = { easy: [470, 700], mid: [320, 470], hard: [225, 320] }, OOPS = { easy: 0.22, mid: 0.09, hard: 0.03 }, LOCK = 1.7;
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, loopId = 0, playing = false, timers = [], token = 0;
  var item = null, cut = null, sab = [], showT = 0;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };
  function now() { return +new Date(); }
  function later(fn, ms) { var t = token; timers.push(setTimeout(function () { if (t === token && Duell.live()) { fn(); } }, ms)); }
  function clear() { token++; while (timers.length) { clearTimeout(timers.pop()); } }
  function between(a) { return a[0] + rnd(a[1] - a[0] + 1); }

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    function down(e) {
      var s = Duell.pos(e, cv)[1] > H / 2 ? 0 : 1;
      if (s === 1 && Duell.cpu()) { return; }
      strike(s);
    }
    if (w.PointerEvent) { cv.addEventListener("pointerdown", function (e) { e.preventDefault(); down(e); }, false); }
    else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i]); } }, false);
      cv.addEventListener("mousedown", down, false);
    }
  }
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas() || e.repeat) { return; }
    if (e.keyCode === 32 || e.keyCode === 38) { strike(0); if (e.preventDefault) { e.preventDefault(); } }
    if (e.keyCode === 87 && !Duell.cpu()) { strike(1); }
  }, false);

  /* Ein Spieler schlägt zu (das Gerät über dieselbe Funktion) */
  function strike(s) {
    if (!playing || !Duell.live()) { return; }
    var q = sab[s], t = now();
    if (t < q.lock || t - q.swing < 220) { return; }
    q.swing = t; SND.play("zisch");
    if (item && item.fruit && !cut) {
      var ms = t - showT;
      cut = { s: s, t: t, kind: item.kind }; item = null; clear(); playing = false;
      Duell.point(s, "Geschnitten! " + (ms / 1000).toFixed(2).replace(".", ",") + " s", "Zu langsam");
      return;
    }
    if (item && !item.fruit) {
      // daneben: auf etwas anderes als eine Frucht geschlagen – der Säbel zieht sich zurück
      q.lock = t + LOCK * 1000; SND.play("treffer");
      Duell.say(s, item.kind === "bombe" ? "Bumm! Säbel kommt langsam zurück" : "Keine Frucht! Säbel kommt langsam zurück");
      later(function () { Duell.say(s, ""); }, LOCK * 1000);
    }
  }
  function cpuPlan(it) {
    if (!Duell.cpu()) { return; }
    if (it.fruit) { later(function () { strike(1); }, between(DELAY[cfg.level])); }
    else if (Math.random() < OOPS[cfg.level] * (it.kind === "basketball" || it.kind === "tennis" ? 2 : 1)) { later(function () { strike(1); }, between(DELAY[cfg.level])); }
  }
  /* Eine Runde: ein paar Dinge, die keine Frucht sind, dann eine Frucht */
  function round() {
    clear(); cut = null; item = null; playing = true;
    sab[0].lock = sab[1].lock = 0;
    var junk = rnd(4), t = 700 + rnd(900), i;
    for (i = 0; i < junk; i++) {
      (function (kind, at, dur) {
        later(function () { item = { kind: kind, fruit: false, t: now() }; showT = now(); cpuPlan(item); }, at);
        later(function () { if (item && !item.fruit) { item = null; } }, at + dur);
      })(JUNK[rnd(JUNK.length)], t, 900 + rnd(400));
      t += 1300 + rnd(700);
    }
    later(function () {
      item = { kind: FRUIT[rnd(FRUIT.length)], fruit: true, t: now() }; showT = now(); cpuPlan(item);
      later(function () { if (item && item.fruit) { item = null; playing = false; Duell.none("Niemand hat geschnitten"); } }, 3000);
    }, t + rnd(500));
  }

  /* ---------- Zeichnen ---------- */
  function loop() { var id = ++loopId; (function f() { if (id !== loopId || !Duell.canvas()) { return; } draw(); rAF(f); })(); }
  function draw() {
    var C = Duell.colors, t = now(), s, r = Math.min(W, H) * 0.16;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#93599a"; ctx.fillRect(0, 0, W, H);
    // Ding in der Mitte (springt beim Erscheinen kurz auf)
    if (item) {
      var k = Math.min(1, (t - item.t) / 140), sc = k < 1 ? 0.6 + 0.5 * k : 1;
      thing(item.kind, W / 2, H / 2, r * sc);
    }
    // geschnittene Frucht: zwei Hälften fliegen auseinander
    if (cut) {
      var e = Math.min(1, (t - cut.t) / 700), off = r * 1.4 * e, dir = cut.s === 0 ? -1 : 1;
      half(cut.kind, W / 2 - off * 0.6, H / 2 + dir * off * 0.4, r, -0.6 * e, true);
      half(cut.kind, W / 2 + off * 0.6, H / 2 - dir * off * 0.2, r, 0.5 * e, false);
    }
    for (s = 0; s < 2; s++) { sabre(s, C[s], t); }
  }
  /* Säbel: ruht schräg in der eigenen Hälfte, schlägt durch die Mitte */
  function sabre(s, col, t) {
    var q = sab[s]; if (!q) { return; }
    var L = Math.min(W * 0.8, H * 0.32), sw = t - q.swing, k = sw < 220 ? sw / 220 : 0, e = Math.sin(k * Math.PI), pull = 0, alpha = 1;
    if (t < q.lock) { pull = (q.lock - t) / (LOCK * 1000); alpha = 0.55; }          // zurückgezogen, kommt langsam wieder
    ctx.save();
    if (s === 1) { ctx.translate(W, H); ctx.rotate(Math.PI); }
    // Griff unten rechts der eigenen Hälfte, Klinge zeigt schräg Richtung Mitte; beim Hieb fährt er hoch und schlägt quer durch
    var gx = W * 0.74 - e * W * 0.12 + pull * W * 0.14, gy = H * 0.9 - e * H * 0.2 + pull * H * 0.08;
    ctx.translate(gx, gy); ctx.rotate(-2.25 + 0.75 * k);
    ctx.globalAlpha = alpha;
    ctx.save(); ctx.translate(10, 14); blade(L, "rgba(0,0,0,.18)", "rgba(0,0,0,0)", "rgba(0,0,0,0)"); ctx.restore();
    blade(L, "#111", t < q.lock ? "#f4a3a3" : "#fff", t < q.lock ? "#d98c8c" : "#cfd8e2");
    // Korb (Handschutz) in Spielerfarbe
    ctx.lineWidth = L * 0.05; ctx.lineCap = "round"; ctx.strokeStyle = "#111";
    ctx.beginPath(); ctx.arc(-L * 0.02, 0, L * 0.11, 0.4, 5.3); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = L * 0.028;
    ctx.beginPath(); ctx.arc(-L * 0.02, 0, L * 0.11, 0.4, 5.3); ctx.stroke();
    ctx.fillStyle = "#111"; ctx.fillRect(-L * 0.12, -L * 0.03, L * 0.12, L * 0.06);
    ctx.fillStyle = col; ctx.fillRect(-L * 0.11, -L * 0.018, L * 0.1, L * 0.036);
    ctx.restore();
  }
  function blade(L, edge, fill, shine) {
    // leicht gebogene Klinge vom Griff (0,0) bis zur Spitze
    ctx.beginPath(); ctx.moveTo(0, -L * 0.035);
    ctx.quadraticCurveTo(L * 0.55, -L * 0.07, L * 1.0, L * 0.1);
    ctx.quadraticCurveTo(L * 0.55, L * 0.06, 0, L * 0.035); ctx.closePath();
    ctx.fillStyle = edge; ctx.fill();
    ctx.beginPath(); ctx.moveTo(L * 0.02, -L * 0.02);
    ctx.quadraticCurveTo(L * 0.55, -L * 0.05, L * 0.95, L * 0.09);
    ctx.quadraticCurveTo(L * 0.55, L * 0.04, L * 0.02, L * 0.02); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.beginPath(); ctx.moveTo(L * 0.04, L * 0.005); ctx.quadraticCurveTo(L * 0.55, L * 0.01, L * 0.9, L * 0.085);
    ctx.lineWidth = L * 0.012; ctx.strokeStyle = shine; ctx.stroke();
  }
  function circ(x, y, r, f) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = f; ctx.fill(); }
  function outline(x, y, r) { circ(x + r * 0.12, y + r * 0.18, r * 1.06, "rgba(0,0,0,.18)"); circ(x, y, r * 1.08, "#111"); }
  /* Dinge in der Mitte */
  function thing(k, x, y, r) {
    var i, j, a;
    outline(x, y, r);
    if (k === "melone") {
      circ(x, y, r, "#38d24a"); ctx.strokeStyle = "#2a9e37"; ctx.lineWidth = r * 0.16;
      for (i = -1; i <= 1; i++) { ctx.beginPath(); for (j = 0; j <= 8; j++) { var xx = x - r * 0.9 + j * r * 0.225, yy = y + i * r * 0.45 + Math.sin(j * 1.6) * r * 0.06; if (j) { ctx.lineTo(xx, yy); } else { ctx.moveTo(xx, yy); } } ctx.stroke(); }
    } else if (k === "orange") { circ(x, y, r, "#ff9a1f"); circ(x - r * 0.3, y - r * 0.3, r * 0.2, "rgba(255,255,255,.35)"); circ(x, y - r * 0.82, r * 0.12, "#3a7a2a"); }
    else if (k === "apfel") { circ(x, y, r, "#e8323c"); circ(x - r * 0.35, y - r * 0.3, r * 0.22, "rgba(255,255,255,.35)"); circ(x + r * 0.25, y - r * 0.95, r * 0.17, "#3fae3a"); }
    else if (k === "zitrone") { circ(x, y, r, "#ffe23d"); circ(x - r * 0.3, y - r * 0.3, r * 0.2, "rgba(255,255,255,.45)"); }
    else if (k === "kiwi") { circ(x, y, r, "#8a5a2b"); for (i = 0; i < 14; i++) { circ(x + Math.cos(i * 2.3) * r * 0.6 * ((i % 3) / 3 + 0.3), y + Math.sin(i * 2.3) * r * 0.6 * ((i % 3) / 3 + 0.3), r * 0.05, "#6b4420"); } }
    else if (k === "pfirsich") { circ(x, y, r, "#ffb07a"); circ(x + r * 0.25, y + r * 0.1, r * 0.7, "#ff8a6a"); ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = r * 0.06; ctx.beginPath(); ctx.arc(x - r * 0.6, y, r * 0.9, -0.9, 0.9); ctx.stroke(); }
    else if (k === "basketball") {
      circ(x, y, r, "#f07d22"); ctx.strokeStyle = "#111"; ctx.lineWidth = r * 0.07;
      ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
      ctx.beginPath(); ctx.arc(x - r * 1.25, y, r * 0.95, -0.85, 0.85); ctx.stroke(); ctx.beginPath(); ctx.arc(x + r * 1.25, y, r * 0.95, Math.PI - 0.85, Math.PI + 0.85); ctx.stroke();
    } else if (k === "fussball") {
      circ(x, y, r, "#fff"); circ(x, y, r * 0.3, "#111");
      for (i = 0; i < 5; i++) { a = i * Math.PI * 2 / 5 - Math.PI / 2; circ(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, r * 0.2, "#111"); }
    } else if (k === "bombe") {
      circ(x, y, r, "#22232b"); circ(x - r * 0.35, y - r * 0.35, r * 0.18, "rgba(255,255,255,.3)");
      ctx.fillStyle = "#555"; ctx.fillRect(x + r * 0.4, y - r * 1.05, r * 0.35, r * 0.3);
      ctx.strokeStyle = "#c9a36b"; ctx.lineWidth = r * 0.07; ctx.beginPath(); ctx.moveTo(x + r * 0.58, y - r * 1.05); ctx.quadraticCurveTo(x + r * 0.7, y - r * 1.4, x + r * 1.0, y - r * 1.3); ctx.stroke();
      circ(x + r * 1.02, y - r * 1.3, r * (0.1 + Math.random() * 0.06), "#ffd23d");
    } else if (k === "blume") {
      circ(x, y, r, "#34b54a");
      for (i = 0; i < 6; i++) { a = i * Math.PI / 3; circ(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, r * 0.34, "#fff"); }
      for (i = 0; i < 6; i++) { a = i * Math.PI / 3; circ(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, r * 0.27, "#ff6159"); }
      circ(x, y, r * 0.34, "#fff"); circ(x, y, r * 0.26, "#ffc02e");
    } else if (k === "tennis") {
      circ(x, y, r, "#d4ec3a"); ctx.strokeStyle = "#fff"; ctx.lineWidth = r * 0.1;
      ctx.beginPath(); ctx.arc(x - r * 1.1, y, r * 0.85, -0.95, 0.95); ctx.stroke(); ctx.beginPath(); ctx.arc(x + r * 1.1, y, r * 0.85, Math.PI - 0.95, Math.PI + 0.95); ctx.stroke();
    } else { circ(x, y, r, "#8b8f99"); circ(x - r * 0.3, y - r * 0.2, r * 0.25, "#a3a7b0"); circ(x + r * 0.35, y + r * 0.3, r * 0.18, "#767a84"); }
  }
  /* Hälfte einer geschnittenen Frucht */
  function half(k, x, y, r, rot, left) {
    var IN = { melone: ["#38d24a", "#ff6159", "#ffc02e"], orange: ["#ff9a1f", "#ffc35a", "#fff"], apfel: ["#e8323c", "#fff6dd", "#6b4420"], zitrone: ["#ffe23d", "#fff7a8", "#fff"], kiwi: ["#8a5a2b", "#7cc242", "#222"], pfirsich: ["#ff9a6a", "#ffcf70", "#a0522d"] }[k];
    var a0 = left ? Math.PI / 2 : -Math.PI / 2, a1 = left ? Math.PI * 1.5 : Math.PI / 2, i;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.08, a0, a1); ctx.closePath(); ctx.fillStyle = "#111"; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fillStyle = IN[0]; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.78, a0, a1); ctx.closePath(); ctx.fillStyle = IN[1]; ctx.fill();
    for (i = 0; i < 4; i++) { circ((left ? -1 : 1) * r * (0.25 + (i % 2) * 0.25), (i - 1.5) * r * 0.28, r * 0.07, IN[2]); }
    ctx.restore();
  }

  Duell.init({
    game: "saebel", title: "Säbel", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [5, 7, 10], goalDef: 7,
    start: function (c) { cfg = c; setup(); clear(); item = null; cut = null; sab = [{ swing: 0, lock: 0 }, { swing: 0, lock: 0 }]; playing = false; loop(); },
    round: round,
    stop: function () { clear(); playing = false; loopId++; }
  });
  w.__sb = { s: function () { return { item: item ? [item.kind, item.fruit] : null, playing: playing, lock: [!!sab[0] && sab[0].lock > now(), !!sab[1] && sab[1].lock > now()] }; }, hit: function (s) { strike(s); } };
})(window, document);
