/* edding – Zielschießen. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Auf beiden Hälften erscheint dieselbe Zielscheibe an derselben Stelle. Wer sie zuerst trifft, bekommt den Punkt.
   Vorsicht vor roten Bomben: wer eine trifft, schenkt der anderen Seite den Punkt. */
(function (w, d) {
  "use strict";
  var DELAY = { easy: [700, 1100], mid: [470, 740], hard: [320, 520] }, BOMB_HIT = { easy: 0.12, mid: 0.06, hard: 0.02 };
  var cfg, ui = [], token = 0, timers = [], cur = null, raf = 0;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(f, 16); };

  function later(fn, ms) { var t = token; timers.push(setTimeout(function () { if (t === token && Duell.live()) { fn(); } }, ms)); }
  function clear() { token++; while (timers.length) { clearTimeout(timers.pop()); } cur = null; hideAll(); }
  function between(a) { return a[0] + rnd(a[1] - a[0] + 1); }

  function build() {
    var i, h, t;
    for (i = 0; i < 2; i++) {
      h = Duell.half(i);
      if (ui[i] && ui[i].t.parentNode === h) { continue; }
      t = d.createElement("div"); t.className = "zs-t"; t.style.display = "none"; h.appendChild(t);
      ui[i] = { t: t, h: h };
      if (!(i === 1 && Duell.cpu())) { (function (seat) { Duell.tap(t, function () { hit(seat); }); })(i); }
    }
  }
  function hideAll() { for (var i = 0; i < ui.length; i++) { if (ui[i]) { ui[i].t.style.display = "none"; } } }
  /* Ziel oder Bombe an derselben relativen Stelle in beiden Hälften zeigen */
  function spawn(bomb) {
    var fx = 0.12 + Math.random() * 0.76, fy = 0.15 + Math.random() * 0.6, vx = (Math.random() - 0.5) * 0.18, vy = (Math.random() - 0.5) * 0.12, i;
    cur = { bomb: bomb, fx: fx, fy: fy, vx: vx, vy: vy, born: +new Date(), size: 1 };
    for (i = 0; i < 2; i++) {
      ui[i].t.className = "zs-t" + (bomb ? " bomb" : "");
      ui[i].t.innerHTML = bomb ? "<span>✕</span>" : "<i></i><i></i><i></i>";
      ui[i].t.style.display = "";
    }
    place();
    if (Duell.cpu()) {
      if (!bomb || Math.random() < BOMB_HIT[cfg.level]) { later(function () { hit(1); }, between(DELAY[cfg.level])); }
    }
    if (bomb) { later(function () { hideAll(); cur = null; later(target, 500 + rnd(1200)); }, 1500); }
    else { later(function () { clear(); Duell.none("Niemand hat getroffen"); }, 4000); }
  }
  function target() { spawn(false); }
  /* Ziele treiben langsam und werden kleiner */
  function place() {
    if (!cur) { return; }
    var age = (+new Date() - cur.born) / 1000, i, x, y, s;
    x = cur.fx + cur.vx * age; y = cur.fy + cur.vy * age;
    if (x < 0.08 || x > 0.92) { cur.vx = -cur.vx; cur.fx = x - cur.vx * age; x = Math.max(0.08, Math.min(0.92, x)); }
    if (y < 0.1 || y > 0.8) { cur.vy = -cur.vy; cur.fy = y - cur.vy * age; y = Math.max(0.1, Math.min(0.8, y)); }
    s = Math.max(0.55, 1 - age * 0.12);
    for (i = 0; i < 2; i++) {
      ui[i].t.style.left = (x * 100) + "%"; ui[i].t.style.top = (y * 100) + "%";
      ui[i].t.style.transform = "translate(-50%,-50%) scale(" + s.toFixed(3) + ")";
    }
  }
  function anim() { place(); if (Duell.arena()) { raf = rAF(anim); } else { raf = 0; } }
  function hit(seat) {
    if (!Duell.live() || !cur) { return; }
    var bomb = cur.bomb;
    clear();
    if (bomb) { Duell.point(1 - seat, "Die andere Seite hat die Bombe getroffen", "Bombe getroffen!"); }
    else { Duell.point(seat, "Treffer!", "Zu langsam"); }
  }

  Duell.init({
    game: "zielschiessen", title: "Zielschießen", el: $("#duSetup"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "b", label: "Bomben", values: [["on", "Mit Bomben"], ["off", "Ohne"]], def: "on" }],
    goal: [5, 7, 10], goalDef: 7,
    start: function (c) { cfg = c; build(); clear(); if (!raf) { anim(); } },
    round: function () {
      clear();
      later(function () { spawn(cfg.opt.b === "on" && Math.random() < 0.3); }, 600 + rnd(1400));
    },
    stop: function () { clear(); }
  });
})(window, document);
