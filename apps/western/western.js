/* edding – Western-Duell. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Zwei Revolverhelden stehen sich gegenüber (Blick von oben, das Handy liegt zwischen euch). Erst wenn „ZIEHT!“ erscheint,
   tippt jeder in seine Hälfte: Wer zuerst tippt, gewinnt die Runde. Wer zu früh tippt, verliert sie.
   Variante „Täuschung“: Vorher tauchen ähnliche Wörter auf, auf die man nicht hereinfallen darf. */
(function (w, d) {
  "use strict";
  var DELAY = { easy: [430, 650], mid: [300, 420], hard: [215, 300] };      // Gerät: Reaktionszeit in ms
  var EARLY = { easy: 0.16, mid: 0.07, hard: 0.025 };                       // Gerät: fällt auf eine Täuschung herein
  var FAKE = ["ZIEGE!", "ZIELT!", "ZIEHT NICHT!", "ZIEHT?", "ZIMT!", "ZIEHHARMONIKA", "ZISCHT!", "ZIEH… DICH AN!", "ZIRKUS!", "ZIEHT GLEICH!"];
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, loopId = 0, playing = false, timers = [], token = 0;
  var sign = { text: "", go: false, t: 0 }, goAt = 0, shot = null, tumble = { x: -60, v: 40, r: 0 };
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
      var r = cv.getBoundingClientRect(), s = e.clientY - r.top > H / 2 ? 0 : 1;
      if (s === 1 && Duell.cpu()) { return; }
      fire(s);
    }
    if (w.PointerEvent) { cv.addEventListener("pointerdown", function (e) { e.preventDefault(); down(e); }, false); }
    else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i]); } }, false);
      cv.addEventListener("mousedown", down, false);
    }
  }
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas() || e.repeat) { return; }
    if (e.keyCode === 32 || e.keyCode === 38) { fire(0); if (e.preventDefault) { e.preventDefault(); } }
    if (e.keyCode === 87 && !Duell.cpu()) { fire(1); }
  }, false);

  /* Ein Spieler zieht (seat). Das Gerät zieht über dieselbe Funktion. */
  function fire(seat) {
    if (!playing || !Duell.live() || shot) { return; }
    clear(); playing = false;
    if (sign.go) {
      var ms = now() - goAt;
      shot = { s: seat, hit: true, t: now() };
      Duell.point(seat, "Treffer! " + (ms / 1000).toFixed(2).replace(".", ",") + " s", "Zu langsam");
    } else {
      shot = { s: seat, hit: false, t: now() };
      Duell.point(1 - seat, "Die andere Seite war zu früh", "Zu früh gezogen!");
    }
  }
  function cpuPlan(isGo) {
    if (!Duell.cpu()) { return; }
    if (isGo) { later(function () { fire(1); }, between(DELAY[cfg.level])); }
    else if (Math.random() < EARLY[cfg.level]) { later(function () { fire(1); }, between(DELAY[cfg.level]) + 60); }
  }
  function show(text, go) { sign = { text: text, go: !!go, t: now() }; }
  function round() {
    clear(); shot = null; playing = true; show("Bereit …");
    var fakes = cfg.opt.v === "taeuschung" ? 1 + rnd(4) : 0, t = 1300 + rnd(1600), i;
    for (i = 0; i < fakes; i++) {
      (function (word, at) {
        later(function () { show(word); cpuPlan(false); }, at);
        later(function () { show("…"); }, at + 750);
      })(FAKE[rnd(FAKE.length)], t);
      t += 1100 + rnd(1100);
    }
    later(function () {
      show("ZIEHT!", true); goAt = now(); cpuPlan(true);
      later(function () { playing = false; Duell.none("Niemand hat gezogen"); }, 3000);
    }, t + (fakes ? 300 + rnd(1200) : rnd(1800)));
  }

  /* ---------- Zeichnen ---------- */
  function frame(t) {
    var dt = 1 / 60;
    tumble.x += tumble.v * dt; tumble.r += tumble.v * dt / 14;
    if (tumble.x > W + 80) { tumble.x = -80 - rnd(400); tumble.v = 30 + rnd(40); }
    draw(t);
  }
  function loop() { var id = ++loopId; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || now()); rAF(f); })(); }

  function draw() {
    var C = Duell.colors, s, h = H / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#b7652f"); g.addColorStop(0.5, "#e9a35c"); g.addColorStop(1, "#b7652f");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Spuren im Sand und die Straße zwischen beiden
    ctx.fillStyle = "rgba(255,230,190,.18)"; ctx.fillRect(W * 0.3, 0, W * 0.4, H);
    ctx.strokeStyle = "rgba(120,60,20,.18)"; ctx.lineWidth = 2;
    for (s = 0; s < 14; s++) { ctx.beginPath(); ctx.moveTo(W * (0.33 + (s % 7) * 0.05), (s * 97) % H); ctx.lineTo(W * (0.34 + (s % 7) * 0.05), (s * 97) % H + 18); ctx.stroke(); }
    // Steppenläufer
    ctx.save(); ctx.translate(tumble.x, H * 0.5 + Math.sin(tumble.x / 30) * 8); ctx.rotate(tumble.r);
    ctx.strokeStyle = "rgba(110,70,30,.75)"; ctx.lineWidth = 1.5;
    for (s = 0; s < 7; s++) { ctx.beginPath(); ctx.arc(0, 0, 9 + (s % 3) * 3, s, s + 2.4); ctx.stroke(); }
    ctx.restore();
    for (s = 0; s < 2; s++) {
      ctx.save();
      if (s === 1) { ctx.translate(W, 0); ctx.rotate(Math.PI); }       // obere Hälfte gedreht: jeder sieht sich von hinten
      else { ctx.translate(0, H); }
      half(s, h, C);
      ctx.restore();
    }
    // Schuss: Leuchtspur quer über die Straße
    if (shot && shot.hit && now() - shot.t < 260) {
      var cr = Math.min(W * 0.16, h * 0.2), y0 = H - h * 0.34 - cr * 1.9, y1 = h * 0.34, x0 = W * 0.5 + cr * 0.42;
      if (shot.s === 1) { y0 = H - y0; y1 = H - y1; x0 = W - x0; }
      ctx.strokeStyle = "rgba(255,240,170," + (1 - (now() - shot.t) / 260) + ")"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(W - x0, y1); ctx.stroke();
    }
  }
  /* Eine Hälfte in eigenen Koordinaten: Mittellinie bei y = -h, eigener Rand bei y = 0 */
  function half(s, h, C) {
    // Kaktus in der Ecke
    cactus(W * 0.12, -h * 0.22, Math.min(W, h) * 0.16);
    var hurt = shot && shot.hit && shot.s !== s, drawn = (sign.go || (shot && shot.s === s)) && !hurt;
    cowboy(W * 0.5, -h * 0.34, Math.min(W * 0.16, h * 0.2), C[s], drawn, hurt, shot && shot.s === s && shot.hit && now() - shot.t < 200, shot && shot.s === s && !shot.hit);
    // Schild mit dem Kommando, nah an der Mitte
    if (sign.text && !(s === 1 && Duell.cpu())) {
      var fs = Math.min(W * 0.11, h * 0.16), y = -h * 0.74;
      ctx.font = "900 " + Math.round(fs) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var tw = Math.min(W * 0.92, ctx.measureText(sign.text).width + fs * 1.2);
      ctx.fillStyle = sign.go ? "#1f9d55" : "rgba(60,30,10,.78)"; box(W / 2 - tw / 2, y - fs * 0.8, tw, fs * 1.6, fs * 0.4); ctx.fill();
      ctx.fillStyle = sign.go ? "#fff" : "#ffe1b0"; ctx.fillText(sign.text, W / 2, y + fs * 0.05, W * 0.88);
    }
  }
  function cactus(x, y, r) {
    ctx.fillStyle = "rgba(60,40,20,.25)"; ctx.beginPath(); ctx.ellipse ? ctx.ellipse(x + r * 0.35, y + r * 0.2, r * 0.5, r * 0.22, 0, 0, 7) : ctx.arc(x, y, r * 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = "#3f7d3a"; ctx.beginPath(); ctx.arc(x, y, r * 0.32, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x - r * 0.38, y - r * 0.12, r * 0.16, 0, 7); ctx.arc(x + r * 0.36, y + r * 0.08, r * 0.15, 0, 7); ctx.fill();
    ctx.fillStyle = "#5aa450"; ctx.beginPath(); ctx.arc(x - r * 0.06, y - r * 0.06, r * 0.14, 0, 7); ctx.fill();
  }
  /* Revolverheld von oben: Hut, Schultern, Arm mit Revolver. Blick nach -y (zur Mitte). */
  function cowboy(x, y, r, col, drawn, hurt, flash, misfire) {
    ctx.save(); ctx.translate(x, y);
    if (hurt) { ctx.rotate(0.35); }
    ctx.fillStyle = "rgba(60,30,10,.28)"; ctx.beginPath(); ctx.arc(r * 0.3, r * 0.35, r * 0.85, 0, 7); ctx.fill();   // Schatten
    // Schultern / Poncho
    ctx.fillStyle = "#111"; ctx.beginPath(); rr(-r * 1.02, -r * 0.42, r * 2.04, r * 0.9, r * 0.42); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); rr(-r * 0.95, -r * 0.36, r * 1.9, r * 0.78, r * 0.36); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = r * 0.08;
    ctx.beginPath(); ctx.moveTo(-r * 0.7, r * 0.1); ctx.lineTo(r * 0.7, r * 0.1); ctx.stroke();
    // rechter Arm: gezogen nach vorn, sonst am Holster
    ctx.lineCap = "round"; ctx.strokeStyle = "#111"; ctx.lineWidth = r * 0.36;
    var hx = drawn ? r * 0.42 : r * 0.95, hy = drawn ? -r * 1.55 : r * 0.35;
    ctx.beginPath(); ctx.moveTo(r * 0.72, -r * 0.05); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = r * 0.24; ctx.beginPath(); ctx.moveTo(r * 0.72, -r * 0.05); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = "#3a3a44"; ctx.fillRect(hx - r * 0.09, hy - (drawn ? r * 0.55 : r * 0.1), r * 0.18, drawn ? r * 0.55 : r * 0.42);   // Revolver
    if (flash) {
      ctx.fillStyle = "#ffe066"; ctx.beginPath();
      for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + (i - 4.5) * 0.28, l = i % 2 ? r * 0.35 : r * 0.75; ctx.lineTo(hx + Math.cos(a) * l, hy - r * 0.55 + Math.sin(a) * l); }
      ctx.fill();
    }
    if (misfire) { ctx.fillStyle = "#fff"; ctx.font = "800 " + Math.round(r * 0.5) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("klick", hx, hy - r * 0.8); }
    // Hut (fliegt beim Treffer weg)
    if (hurt) { ctx.translate(-r * 0.9, r * 0.9); ctx.rotate(-0.8); }
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.62, 0, 7); ctx.fill();
    ctx.fillStyle = "#8a5a2b"; ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.56, 0, 7); ctx.fill();
    ctx.fillStyle = "#5e3b1a"; ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.32, 0, 7); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.36, 0, 7); ctx.stroke();
    ctx.restore();
  }
  function rr(x, y, w2, h2, r) {
    ctx.moveTo(x + r, y); ctx.lineTo(x + w2 - r, y); ctx.quadraticCurveTo(x + w2, y, x + w2, y + r); ctx.lineTo(x + w2, y + h2 - r);
    ctx.quadraticCurveTo(x + w2, y + h2, x + w2 - r, y + h2); ctx.lineTo(x + r, y + h2); ctx.quadraticCurveTo(x, y + h2, x, y + h2 - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function box(x, y, w2, h2, r) { ctx.beginPath(); rr(x, y, w2, h2, r); }

  Duell.init({
    game: "western", title: "Western-Duell", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "v", label: "Variante", values: [["klassisch", "Klassisch"], ["taeuschung", "Täuschung"]], def: "klassisch" }],
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); clear(); shot = null; playing = false; show(""); loop(); },
    round: round,
    stop: function () { clear(); playing = false; loopId++; }
  });
  w.__we = { s: function () { return { sign: sign.text, go: sign.go, playing: playing, shot: shot }; } };
})(window, document);
