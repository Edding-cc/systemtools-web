/* edding – Reflex-Rennen. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps.
   Braucht common.js und duell.js. Zwei Spieler teilen sich den Bildschirm (oder du gegen das Gerät):
   Grün – tippe, sobald das Feld grün wird (zu früh = Punkt für die andere Seite).
   Farbwort – tippe, wenn Wort und Schriftfarbe zusammenpassen.
   Paare – tippe, wenn dasselbe Zeichen zweimal hintereinander kommt. */
(function (w, d) {
  "use strict";
  var WORDS = [["ROT", "#ff4d5e"], ["GRÜN", "#34d17a"], ["BLAU", "#4d8dff"], ["GELB", "#ffd23d"]];
  var SYM = ["★", "●", "▲", "■", "◆", "♥"];
  var DELAY = { easy: [520, 800], mid: [360, 520], hard: [230, 330] };
  var MISS = { easy: 0.15, mid: 0.05, hard: 0 }, WRONG = { easy: 0.06, mid: 0.03, hard: 0.01 };
  var cfg, boxes = [], token = 0, timers = [], state = null;

  function later(fn, ms) { var t = token; timers.push(setTimeout(function () { if (t === token && Duell.live()) { fn(); } }, ms)); }
  function clear() { token++; while (timers.length) { clearTimeout(timers.pop()); } }
  function between(a) { return a[0] + rnd(a[1] - a[0] + 1); }

  function show(html, bg, color) {
    for (var i = 0; i < 2; i++) { boxes[i].innerHTML = html; boxes[i].style.background = bg; boxes[i].style.color = color || "#fff"; }
  }
  function build() {
    var i, h, b;
    for (i = 0; i < 2; i++) {
      h = Duell.half(i);
      if (boxes[i] && boxes[i].parentNode === h) { continue; }   // „Nochmal“: Arena steht schon
      b = d.createElement("div"); b.className = "rx-box"; h.appendChild(b); boxes[i] = b;
      if (!(i === 1 && Duell.cpu())) { (function (seat) { Duell.tap(h, function () { hit(seat); }); })(i); }
    }
  }
  /* Tipp eines Spielers (seat). Gerät tippt über dieselbe Funktion. */
  function hit(seat) {
    if (!Duell.live() || !state) { return; }
    clear();
    if (state.go) { Duell.point(seat, state.kind === "gruen" ? "Schneller!" : "Richtig!", "Zu langsam"); }
    else { Duell.point(1 - seat, "Die andere Seite " + (state.kind === "gruen" ? "war zu früh" : "lag daneben"), state.kind === "gruen" ? "Zu früh!" : "Daneben!"); }
  }
  /* Gerät: reagiert auf das Signal oder tippt manchmal daneben */
  function cpuReact(isGo) {
    if (!Duell.cpu()) { return; }
    if (isGo) { if (Math.random() >= MISS[cfg.level]) { later(function () { hit(1); }, between(DELAY[cfg.level])); } }
    else if (Math.random() < WRONG[cfg.level]) { later(function () { hit(1); }, between(DELAY[cfg.level])); }
  }

  function roundGruen() {
    state = { kind: "gruen", go: false };
    show("Warten …", "#5a1d2a", "#ffb3be");
    if (Duell.cpu() && Math.random() < WRONG[cfg.level]) { later(function () { hit(1); }, 600 + rnd(1200)); }
    later(function () {
      state.go = true; show("JETZT!", "#1f9d55");
      cpuReact(true);
      later(function () { Duell.none("Niemand hat getippt"); }, 3000);
    }, 1500 + rnd(3000));
  }
  /* Folge von Bildern; ein Treffer kommt frühestens ab dem 3. Bild */
  function roundSeq(kind) {
    var n = 0, prev = -1, hitAt = 2 + rnd(5);
    state = { kind: kind, go: false };
    (function next() {
      var go = n >= hitAt, a, b;
      if (kind === "farbe") { a = rnd(4); b = go ? a : (a + 1 + rnd(3)) % 4; }
      else { a = go ? prev : (function () { var x; do { x = rnd(SYM.length); } while (x === prev); return x; })(); prev = a; }
      state.go = false; show("", "#1a1e30");                            // kurz leer, damit jedes Bild als neu erkennbar ist
      n++;
      later(function () {
        state.go = go;
        if (kind === "farbe") { show('<span class="rx-w">' + WORDS[a][0] + "</span>", "#1a1e30", WORDS[b][1]); }
        else { show('<span class="rx-s">' + SYM[a] + "</span>", "#1a1e30", "#fff"); }
        cpuReact(go);
        if (go) { later(function () { Duell.none("Verpasst – niemand hat getippt"); }, 1600); }
        else { later(next, 850 + rnd(450)); }
      }, 130);
    })();
  }

  /* ---------- Online: jeder spielt die Runde auf seinem Gerät, abwechselnd Grün, Farbwort und Paare ---------- */
  var ot = [];
  function oLater(fn, ms) { ot.push(setTimeout(fn, ms)); }
  function oClear() { while (ot.length) { clearTimeout(ot.pop()); } }
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(f, 0); };
  if (w.OnlineDuell && $("#mpBox")) {
    OnlineDuell.init({
      game: "reflex", title: "Reflex-Rennen", el: $("#mpBox"), stop: oClear,
      play: function (n, rand, box, done) {
        var kind = ["gruen", "farbe", "paare"][n % 3], go = false, t0 = 0, el = d.createElement("div");
        el.className = "rx-box"; box.appendChild(el);
        function show(html, bg, color, isGo) {
          el.innerHTML = html; el.style.background = bg; el.style.color = color || "#fff";
          go = !!isGo; if (go) { t0 = OnlineDuell.now(); rAF(function () { t0 = OnlineDuell.now(); }); }   // Zeit ab dem Bild, das man sieht
        }
        function R(k) { return Math.floor(rand() * k); }
        OnlineDuell.tap(el, function () { oClear(); done(go ? OnlineDuell.now() - t0 : -1); });
        if (kind === "gruen") {
          show("Warten …", "#5a1d2a", "#ffb3be");
          oLater(function () { show("JETZT!", "#1f9d55", "#fff", true); oLater(function () { done(-2); }, 3000); }, 1500 + R(3000));
          return;
        }
        var k = 0, prev = -1, hitAt = 2 + R(5);
        (function next() {
          var hit = k >= hitAt, a, b;
          if (kind === "farbe") { a = R(4); b = hit ? a : (a + 1 + R(3)) % 4; }
          else { a = hit ? prev : (function () { var x; do { x = R(SYM.length); } while (x === prev); return x; })(); }
          var wait = 850 + R(450);
          show("", "#1a1e30");                                            // kurz leer, damit jedes Bild als neu erkennbar ist
          oLater(function () {
            if (kind === "farbe") { show('<span class="rx-w">' + WORDS[a][0] + "</span>", "#1a1e30", WORDS[b][1], hit); }
            else { show('<span class="rx-s">' + SYM[a] + "</span>", "#1a1e30", "#fff", hit); }
            if (hit) { oLater(function () { done(-2); }, 1600); } else { oLater(next, wait); }
          }, 130);
          if (kind !== "farbe") { prev = a; }
          k++;
        })();
      }
    });
  }

  Duell.init({
    game: "reflex", title: "Reflex-Rennen", el: $("#duSetup"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "v", label: "Variante", values: [["gruen", "Grün"], ["farbe", "Farbwort"], ["paare", "Paare"]], def: "gruen" }],
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; clear(); build(); show("Bereit?", "#1a1e30"); },
    round: function () { clear(); if (cfg.opt.v === "gruen") { roundGruen(); } else { roundSeq(cfg.opt.v); } },
    stop: function () { clear(); state = null; }
  });
})(window, document);
