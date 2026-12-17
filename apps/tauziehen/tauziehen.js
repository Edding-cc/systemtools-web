/* edding – Tauziehen. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Jeder tippt so schnell er kann auf seine Hälfte; jeder Tipp zieht das Seil ein Stück zu sich. Wer den Knoten
   über seine Linie zieht, gewinnt die Runde. */
(function (w, d) {
  "use strict";
  var RATE = { easy: 5.2, mid: 7.2, hard: 9.4 }, WIN = 16;
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, pos = 0, shown = 0, token = 0, timers = [], bound = false, pulse = [0, 0];

  function later(fn, ms) { var t = token; timers.push(setTimeout(function () { if (t === token && Duell.live()) { fn(); } }, ms)); }
  function clear() { token++; while (timers.length) { clearTimeout(timers.pop()); } }
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(f, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }          // „Nochmal“: gleiche Arena
    cv = c; ctx = cv.getContext("2d"); size();
    if (!bound) {
      bound = true;
      w.addEventListener("resize", function () { if (Duell.canvas()) { size(); } }, false);
    }
    var h = function (e) {
      if (e.preventDefault) { e.preventDefault(); }
      var t = e.clientY !== undefined ? e : (e.touches && e.touches[0] ? e.touches[0] : { clientX: 0, clientY: 0 }), y = Duell.pos(t, cv)[1];
      tap(y > H / 2 ? 0 : 1);
    };
    if (w.PointerEvent) { cv.addEventListener("pointerdown", h, false); } else { cv.addEventListener("touchstart", function (e) { for (var i = 0; i < e.changedTouches.length; i++) { h({ clientX: e.changedTouches[i].clientX, clientY: e.changedTouches[i].clientY, preventDefault: function () {} }); } e.preventDefault(); }, false); cv.addEventListener("mousedown", h, false); }
  }
  function tap(seat) {
    if (!Duell.live()) { return; }
    if (seat === 1 && Duell.cpu() && !cpuTap) { return; }
    pos += seat === 0 ? 1 : -1; pulse[seat] = 1;
    if (pos >= WIN) { clear(); Duell.point(0, "Gezogen!", "Verloren – zu schwach gezogen"); }
    else if (pos <= -WIN) { clear(); Duell.point(1, "Gezogen!", "Verloren – zu schwach gezogen"); }
  }
  var cpuTap = false;
  function cpuLoop() {
    if (!Duell.cpu()) { return; }
    var r = RATE[cfg.level] * (0.85 + Math.random() * 0.3);
    later(function () { cpuTap = true; tap(1); cpuTap = false; cpuLoop(); }, Math.round(1000 / r));
  }

  var loopId = 0;
  function loop() { var id = ++loopId; (function f() { if (id !== loopId || !Duell.canvas()) { return; } draw(); rAF(f); })(); }
  function draw() {
    shown += (pos - shown) * 0.25;
    pulse[0] *= 0.85; pulse[1] *= 0.85;
    var mid = H / 2, unit = (H / 2 - 90) / WIN, ky = mid + shown * unit, x = W / 2;
    ctx.clearRect(0, 0, W, H);
    // Spielhälften
    ctx.fillStyle = "rgba(47,125,246," + (0.16 + pulse[0] * 0.25) + ")"; ctx.fillRect(0, mid, W, H / 2);
    ctx.fillStyle = "rgba(232,69,90," + (0.16 + pulse[1] * 0.25) + ")"; ctx.fillRect(0, 0, W, mid);
    // Ziellinien
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(0, mid + WIN * unit); ctx.lineTo(W, mid + WIN * unit); ctx.moveTo(0, mid - WIN * unit); ctx.lineTo(W, mid - WIN * unit); ctx.stroke();
    ctx.setLineDash([]);
    // Seil
    var g, k;
    ctx.lineWidth = 12; ctx.strokeStyle = "#c79a5a"; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = "#8a6430";
    for (k = -40; k < H + 40; k += 14) { g = k + (shown * unit) % 14; ctx.beginPath(); ctx.moveTo(x - 6, g); ctx.lineTo(x + 6, g + 9); ctx.stroke(); }
    // Knoten mit Fahne
    ctx.fillStyle = "#ffd23d"; ctx.beginPath(); ctx.arc(x, ky, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillRect(x + 16, ky - 4, 46, 8);
    // Anweisung je Hälfte
    text("TIPPEN!", W / 2, H - 30, false, 0);
    if (!Duell.cpu()) { text("TIPPEN!", W / 2, 30, true, 1); }
  }
  function text(t, x, y, flip, seat) {
    ctx.save(); ctx.translate(x, y); if (flip) { ctx.rotate(Math.PI); }
    ctx.font = "800 " + Math.round(28 + pulse[seat] * 8) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillText(t, 0, 0); ctx.restore();
  }

  Duell.init({
    game: "tauziehen", title: "Tauziehen", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [2, 3, 5], goalDef: 3,
    start: function (c) { cfg = c; clear(); setup(); pos = 0; shown = 0; loop(); },
    round: function () { clear(); pos = 0; cpuLoop(); },
    stop: function () { clear(); loopId++; }
  });
})(window, document);
