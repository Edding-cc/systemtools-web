/* edding – Hilfen für Einzelspieler-Spiele mit Rangliste. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js (UI.c), common.js ($, store, toast,
   fitWidth) und optional rangliste.js (LBC).

     Einzel.canvas(box, maxW, aspect, onSize)  Canvas in box an die Breite anpassen (aspect = Höhe/Breite),
                                               auch im Vollbild; gibt {cv, ctx, W, H, size} zurück
     Einzel.loop(step)                         Spielschleife; step(dt) gibt false zurück, wenn sie anhalten soll;
                                               liefert run() zum (Wieder-)Starten
     Einzel.pointer(el, {down, move, up})      Maus, Finger und Stift; Koordinaten in CSS-Pixeln relativ zu el
     Einzel.swipe(schritt, fn)                 Wischen: {start(p, e), move(p, e), end(e)} aus down/move/up aufrufen; fn(p)
                                               läuft für jeden Punkt der Spur (Abstand schritt()), je Finger getrennt
     Einzel.keys(fn)                           fn(keyCode, e) gibt true zurück, wenn die Taste verbraucht ist
     Einzel.finish({key, score, board, game, variant, tb})  Rekord speichern und an die Rangliste melden
                                               (tb = optionaler Zweitwert, z. B. erreichtes Level)
     Einzel.c()                                Farben des Designs, Einzel.rr(...) abgerundetes Rechteck,
     Einzel.banner(ctx, W, H, Titel, Zeile)    Hinweisband über dem Spielfeld, Einzel.pts(n) „1 Punkt“/„n Punkte“ */
(function (w, d) {
  "use strict";
  var rafFn = w.requestAnimationFrame || w.msRequestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };
  var FONT = "'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif";

  function c() {
    return (w.UI && w.UI.c) || { bg: "#ffffff", sf: "#ffffff", sf2: "#eef0f3", bd: "#cccccc", mu: "#888888", tx: "#111111", ac: "#1F3A5F", onac: "#ffffff", err: "#c0362c", ok: "#2e7d32", dark: false };
  }

  /* Größe: im WP-Repo ruft der Vollbild-Knopf nur window.onresize auf, darum dort einklinken */
  var sizers = [];
  var prevResize = w.onresize;
  w.onresize = function () {
    var k;
    if (typeof prevResize === "function") { try { prevResize(); } catch (e) {} }
    for (k = 0; k < sizers.length; k++) { sizers[k](); }
  };
  function canvas(box, maxW, aspect, onSize) {
    var cv = box.getElementsByTagName("canvas")[0], ctx = cv.getContext("2d"), o = { cv: cv, ctx: ctx, W: 0, H: 0 };
    function size() {
      var W = Math.round(fitWidth(maxW, aspect, box)), H = Math.round(W * aspect), r = w.devicePixelRatio || 1;
      cv.style.width = W + "px"; cv.style.height = H + "px"; box.style.width = W + "px";
      cv.width = Math.round(W * r); cv.height = Math.round(H * r);
      ctx.setTransform(r, 0, 0, r, 0, 0);
      o.W = W; o.H = H;
      if (onSize) { onSize(W, H); }
    }
    o.size = size;
    sizers.push(size);
    size();
    return o;
  }

  function loop(step) {
    var on = false, last = 0;
    function tick(t) {
      var dt = last ? Math.min(0.05, Math.max(0, (t - last) / 1000)) : 0.016;
      last = t;
      if (step(dt) !== false) { rafFn(tick); } else { on = false; last = 0; }
    }
    return function run() { if (!on) { on = true; last = 0; rafFn(tick); } };
  }

  function pointer(el, h) {
    var down = false;
    function pos(e) { var r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function dn(e) { down = true; if (h.down) { h.down(pos(e), e); } }
    function mv(e) { if (h.move) { h.move(pos(e), down, e); } }
    function upf(e) { if (!down) { return; } down = false; if (h.up) { h.up(pos(e), e); } }
    if (w.PointerEvent) {
      el.addEventListener("pointerdown", function (e) { try { el.setPointerCapture(e.pointerId); } catch (x) {} dn(e); if (e.preventDefault) { e.preventDefault(); } }, false);
      el.addEventListener("pointermove", function (e) { mv(e); if (down && e.preventDefault) { e.preventDefault(); } }, false);
      el.addEventListener("pointerup", upf, false);
      el.addEventListener("pointercancel", upf, false);
    } else {
      el.addEventListener("mousedown", function (e) { dn(e); e.preventDefault(); }, false);
      w.addEventListener("mousemove", mv, false);
      w.addEventListener("mouseup", upf, false);
      el.addEventListener("touchstart", function (e) { dn(e.touches[0]); e.preventDefault(); }, false);
      el.addEventListener("touchmove", function (e) { mv(e.touches[0]); e.preventDefault(); }, false);
      el.addEventListener("touchend", function (e) { upf(e.changedTouches[0]); }, false);
    }
    el.style.touchAction = "none";
    try { el.style.msTouchAction = "none"; } catch (x) {}
  }

  /* Wischspur je Finger; Zwischenpunkte, damit bei schnellem Wischen nichts übersprungen wird */
  function swipe(stepLen, fn) {
    var last = {};
    function id(e) { return e && e.pointerId != null ? e.pointerId : 0; }
    return {
      start: function (p, e) { last[id(e)] = p; },
      move: function (p, e) {
        var i = id(e), a = last[i], n, k;
        if (!a) { return; }
        if (e && e.pointerType === "mouse" && e.buttons === 0) { delete last[i]; return; }   // Loslassen nicht mitbekommen
        n = Math.max(1, Math.ceil(Math.sqrt((p.x - a.x) * (p.x - a.x) + (p.y - a.y) * (p.y - a.y)) / Math.max(1, stepLen())));
        last[i] = p;
        for (k = 1; k <= n; k++) { fn({ x: a.x + (p.x - a.x) * k / n, y: a.y + (p.y - a.y) * k / n }, e); }
      },
      end: function (e) { delete last[id(e)]; }
    };
  }

  function keys(fn) {
    d.addEventListener("keydown", function (e) {
      var tg = e.target || e.srcElement, k = e.keyCode;
      if (e.ctrlKey || e.metaKey || e.altKey) { return; }
      if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) { return; }
      if (tg && tg.tagName === "BUTTON" && (k === 32 || k === 13)) { return; }
      if (fn(k, e) === true && e.preventDefault) { e.preventDefault(); }
    }, false);
    d.addEventListener("keyup", function (e) { if (fn(-e.keyCode, e) === true && e.preventDefault) { e.preventDefault(); } }, false);
  }

  /* Ergebnis werten: Rekord merken (nur in diesem Browser) und an die Rangliste schicken */
  function finish(o) {
    var b = store.get(o.key, 0), rec = o.score > b;
    if (rec) { store.set(o.key, o.score); if (b > 0 && w.toast) { w.toast("Neuer Rekord!"); } }
    if (o.board && o.score >= (o.min || 1) && w.LBC) { w.LBC.submit(o.board, o.score, o.tb == null ? null : o.tb, o.game, o.variant || ""); }
    return rec;
  }

  function rr(ctx, x, y, ww, hh, r) {
    r = Math.max(0, Math.min(r, ww / 2, hh / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + ww - r, y); ctx.quadraticCurveTo(x + ww, y, x + ww, y + r);
    ctx.lineTo(x + ww, y + hh - r); ctx.quadraticCurveTo(x + ww, y + hh, x + ww - r, y + hh);
    ctx.lineTo(x + r, y + hh); ctx.quadraticCurveTo(x, y + hh, x, y + hh - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function banner(ctx, W, H, title, sub, y) {
    var h = sub ? W * 0.2 : W * 0.13, top = (y == null ? H / 2 : y) - h / 2;
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, top, W, h);
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 " + Math.round(W * 0.06) + "px " + FONT;
    ctx.fillText(title, W / 2, top + (sub ? h * 0.36 : h / 2));
    if (sub) { ctx.font = Math.round(W * 0.042) + "px " + FONT; ctx.fillText(sub, W / 2, top + h * 0.72); }
  }

  /* „1 Punkt“, „5 Punkte“ */
  function pts(n) { return n === 1 ? "1 Punkt" : n + " Punkte"; }

  w.Einzel = { pts: pts, c: c, canvas: canvas, loop: loop, pointer: pointer, swipe: swipe, keys: keys, finish: finish, rr: rr, banner: banner, FONT: FONT };
})(window, document);
