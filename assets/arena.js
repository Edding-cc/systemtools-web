/* edding – Arena: Hilfen für Duell-Spiele mit einem Spielfeld über den ganzen Bildschirm (Duell.init mit full: true).
   Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1). Identische Kopie in systemtools-web und WP-web.apps.
   Braucht duell.js.

   var A = Arena.make({ joy: true, tap: function (seat, x, y) {}, size: function (W, H) {} });
   In start() des Spiels A.bind() aufrufen (Duell legt bei jedem Öffnen ein neues Canvas an).
     A.cv, A.ctx, A.W, A.H        Canvas und Größe in CSS-Pixeln
     A.seatAt(y)                  Sitz für eine Bildschirmhöhe: untere Hälfte 0, obere 1
     A.dir(seat)                  Joystick-Richtung {x, y, m} (m 0…1) oder null; am Computer Pfeiltasten (unten) bzw. WASD (oben)
     A.stick(seat, farbe)         Joystick zeichnen
     A.loop(step, draw)           Spielschleife (step(dt) in kleinen Schritten); A.halt() beendet sie
     A.key(code)                  Taste gedrückt?
   Gegen das Gerät werden Eingaben der oberen Hälfte ignoriert; Tippen ganz unten/oben zählt dann für Sitz 0. */
(function (w, d) {
  "use strict";
  var rAF = w.requestAnimationFrame || w.msRequestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function make(opt) {
    var A = { cv: null, ctx: null, W: 0, H: 0, dpr: 1, joy: [null, null] }, ptr = {}, keys = {}, loopId = 0, lastT = 0, keyBound = false;

    function size() {
      if (!A.cv) { return; }
      A.dpr = Math.min(w.devicePixelRatio || 1, 2);
      A.W = A.cv.clientWidth; A.H = A.cv.clientHeight;
      A.cv.width = Math.round(A.W * A.dpr); A.cv.height = Math.round(A.H * A.dpr);
      if (opt.size) { opt.size(A.W, A.H); }
    }
    A.seatAt = function (y) { return Duell.cpu() ? 0 : (y > A.H / 2 ? 0 : 1); };
    function xy(e) { var r = A.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function down(id, e) {
      var p = xy(e), s = A.seatAt(p[1]);
      if (Duell.cpu() && p[1] < A.H / 2 && opt.joy) { return; }        // gegen das Gerät: Joystick nur unten
      ptr[id] = s;
      if (opt.joy) { A.joy[s] = { x0: p[0], y0: p[1], x: p[0], y: p[1] }; }
      if (opt.tap && Duell.live()) { opt.tap(s, p[0], p[1]); }
    }
    function move(id, e) { var s = ptr[id]; if (s === undefined || !A.joy[s]) { return; } var p = xy(e); A.joy[s].x = p[0]; A.joy[s].y = p[1]; }
    function up(id) { var s = ptr[id]; if (s === undefined) { return; } delete ptr[id]; A.joy[s] = null; }

    A.bind = function () {
      var c = Duell.canvas();
      A.joy = [null, null]; ptr = {};
      if (c === A.cv) { size(); return; }
      A.cv = c; A.ctx = c.getContext("2d"); size();
      w.addEventListener("resize", function () { if (Duell.canvas() === A.cv) { size(); } }, false);
      if (w.PointerEvent) {
        c.addEventListener("pointerdown", function (e) { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x) {} down(e.pointerId, e); }, false);
        c.addEventListener("pointermove", function (e) { move(e.pointerId, e); }, false);
        c.addEventListener("pointerup", function (e) { up(e.pointerId); }, false);
        c.addEventListener("pointercancel", function (e) { up(e.pointerId); }, false);
      } else {
        c.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
        c.addEventListener("touchmove", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { move(e.changedTouches[i].identifier, e.changedTouches[i]); } }, false);
        c.addEventListener("touchend", function (e) { for (var i = 0; i < e.changedTouches.length; i++) { up(e.changedTouches[i].identifier); } }, false);
        var md = false;
        c.addEventListener("mousedown", function (e) { md = true; down("m", e); }, false);
        w.addEventListener("mousemove", function (e) { if (md) { move("m", e); } }, false);
        w.addEventListener("mouseup", function () { if (md) { md = false; up("m"); } }, false);
      }
      if (!keyBound) {
        keyBound = true;
        d.addEventListener("keydown", function (e) {
          if (!Duell.canvas()) { return; }
          if (!keys[e.keyCode] && opt.key && Duell.live()) { opt.key(e.keyCode); }
          keys[e.keyCode] = true;
          if ((e.keyCode >= 37 && e.keyCode <= 40 || e.keyCode === 32) && e.preventDefault) { e.preventDefault(); }
        }, false);
        d.addEventListener("keyup", function (e) { delete keys[e.keyCode]; }, false);
      }
    };
    A.key = function (k) { return !!keys[k]; };
    A.dir = function (s) {
      var j = A.joy[s], r = Math.min(A.W, A.H) * 0.11, kx = 0, ky = 0;
      if (j) {
        var dx = j.x - j.x0, dy = j.y - j.y0, l = Math.sqrt(dx * dx + dy * dy);
        if (l < 6) { return null; }
        return { x: dx / l, y: dy / l, m: Math.min(1, l / r) };
      }
      if (s === 0) { kx = (keys[39] ? 1 : 0) - (keys[37] ? 1 : 0); ky = (keys[40] ? 1 : 0) - (keys[38] ? 1 : 0); }
      else if (!Duell.cpu()) { kx = (keys[68] ? 1 : 0) - (keys[65] ? 1 : 0); ky = (keys[83] ? 1 : 0) - (keys[87] ? 1 : 0); }
      if (!kx && !ky) { return null; }
      var n = Math.sqrt(kx * kx + ky * ky);
      return { x: kx / n, y: ky / n, m: 1 };
    };
    A.stick = function (s, col) {
      var j = A.joy[s], ctx = A.ctx;
      if (!j) { return; }
      var r = Math.min(A.W, A.H) * 0.11, dx = j.x - j.x0, dy = j.y - j.y0, l = Math.sqrt(dx * dx + dy * dy), k = l > r ? r / l : 1;
      ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(j.x0, j.y0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.75; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(j.x0 + dx * k, j.y0 + dy * k, r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    };
    A.loop = function (step, draw) {
      var id = ++loopId; lastT = 0;
      (function f(t) {
        if (id !== loopId || !Duell.canvas()) { return; }
        t = t || +new Date();
        var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)), n = Math.ceil(dt / 0.008), k;
        lastT = t;
        for (k = 0; k < n; k++) { if (step(dt / n) === false) { break; } }
        A.ctx.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
        draw();
        rAF(f);
      })();
    };
    A.halt = function () { loopId++; };
    return A;
  }
  w.Arena = { make: make };
})(window, document);
