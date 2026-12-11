/* edding – Heiße Kartoffel. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Die Kartoffel liegt auf einer Hälfte; wer sie hat, tippt auf seine Hälfte und wirft sie hinüber. Irgendwann
   (4–12 s, geheim) wird sie zu heiß – wer sie dann hält, verliert die Runde. */
(function (w, d) {
  "use strict";
  var HOLD = { easy: [650, 1300], mid: [380, 800], hard: [220, 480] };
  var cfg, ui = [], holder = 0, flying = false, token = 0, timers = [], fuseAt = 0, startAt = 0, raf = 0;

  function later(fn, ms) { var t = token; timers.push(setTimeout(function () { if (t === token && Duell.live()) { fn(); } }, ms)); }
  function clear() { token++; while (timers.length) { clearTimeout(timers.pop()); } if (raf) { (w.cancelAnimationFrame || clearTimeout)(raf); raf = 0; } }
  function between(a) { return a[0] + rnd(a[1] - a[0] + 1); }

  function build() {
    var i, h, b;
    for (i = 0; i < 2; i++) {
      h = Duell.half(i);
      if (ui[i] && ui[i].box.parentNode === h) { continue; }
      b = d.createElement("div"); b.className = "hk-box"; h.appendChild(b);
      ui[i] = { box: b };
      if (!(i === 1 && Duell.cpu())) { (function (seat) { Duell.tap(h, function () { pass(seat); }); })(i); }
    }
  }
  function draw() {
    for (var i = 0; i < 2; i++) {
      var has = holder === i && !flying;
      ui[i].box.className = "hk-box" + (has ? " has" : "");
      ui[i].box.innerHTML = has ? '<span class="hk-p">🥔</span><span class="hk-tip">' + (Duell.cpu() && i === 1 ? "" : "Tippen = weiterwerfen!") + "</span>" : '<span class="hk-wait">' + (flying && holder === i ? "Sie kommt …" : "") + "</span>";
    }
  }
  /* zittern lassen, je näher die Explosion, desto stärker (nur sichtbar, kein genauer Hinweis) */
  function shake() {
    if (!Duell.live()) { return; }
    var left = fuseAt - +new Date(), amp = left < 2500 ? 6 : left < 5000 ? 3 : 1.2, k;
    for (k = 0; k < 2; k++) {
      var p = ui[k].box.getElementsByTagName("span")[0];
      if (p && p.className === "hk-p") { p.style.transform = "translate(" + ((Math.random() - 0.5) * amp * 2).toFixed(1) + "px," + ((Math.random() - 0.5) * amp * 2).toFixed(1) + "px) rotate(" + ((Math.random() - 0.5) * amp * 3).toFixed(1) + "deg)"; }
    }
    raf = (w.requestAnimationFrame || function (f) { return setTimeout(f, 16); })(shake);
  }
  function pass(seat) {
    if (!Duell.live() || flying || holder !== seat) { return; }
    flying = true; holder = 1 - seat; draw();
    later(function () { flying = false; draw(); cpuMaybe(); }, 280);
  }
  function cpuMaybe() {
    if (!Duell.cpu() || holder !== 1) { return; }
    later(function () { pass(1); }, between(HOLD[cfg.level]));
  }
  function boom() {
    clear();
    var loser = holder;
    ui[loser].box.className = "hk-box boom"; ui[loser].box.innerHTML = '<span class="hk-p">💥</span>';
    Duell.point(1 - loser, "Glück gehabt!", "Bumm! Zu heiß");
  }

  Duell.init({
    game: "kartoffel", title: "Heiße Kartoffel", el: $("#duSetup"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; clear(); build(); holder = rnd(2); flying = false; draw(); },
    round: function () {
      clear(); flying = false; holder = rnd(2); draw();
      startAt = +new Date(); fuseAt = startAt + 4000 + rnd(8000);
      later(boom, fuseAt - startAt);
      shake(); cpuMaybe();
    },
    stop: function () { clear(); }
  });
})(window, document);
