/* edding – Mathe-Duell. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps.
   Braucht common.js und duell.js. Beide Seiten sehen dieselbe Aufgabe und drei Antworten; wer zuerst richtig
   tippt, bekommt den Punkt. Eine falsche Antwort sperrt dich für diese Aufgabe. */
(function (w, d) {
  "use strict";
  var DELAY = { easy: [2600, 4200], mid: [1700, 2800], hard: [1000, 1800] }, WRONG = { easy: 0.12, mid: 0.06, hard: 0.03 };
  var SLOW = { leicht: 0.8, mittel: 1, schwer: 1.5 };
  var cfg, ui = [], token = 0, timers = [], task = null, locked = [false, false];

  function later(fn, ms) { var t = token; timers.push(setTimeout(function () { if (t === token && Duell.live()) { fn(); } }, ms)); }
  function clear() { token++; while (timers.length) { clearTimeout(timers.pop()); } }
  var R = rnd;                                         // Zufall; online gemeinsam für beide Geräte
  function r(a, b) { return a + R(b - a + 1); }
  function mix(a) { var i, j, t; for (i = a.length - 1; i > 0; i--) { j = R(i + 1); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function make(stufe) {
    var ops = stufe === "leicht" ? ["+", "−"] : stufe === "mittel" ? ["+", "−", "×"] : ["+", "−", "×", "÷"];
    var op = ops[R(ops.length)], a, b, x;
    if (stufe === "leicht") { a = r(1, 20); b = r(1, 20); }
    else if (stufe === "mittel") { a = r(10, 99); b = r(2, 60); }
    else { a = r(50, 999); b = r(12, 400); }
    if (op === "×") { a = stufe === "mittel" ? r(2, 10) : r(3, 19); b = stufe === "mittel" ? r(2, 10) : r(3, 15); x = a * b; }
    else if (op === "÷") { b = r(2, 12); x = r(2, 25); a = b * x; }
    else if (op === "−") { if (b > a) { x = a; a = b; b = x; } x = a - b; }
    else { x = a + b; }
    var ans = [x], spread = x < 20 ? 3 : x < 100 ? 10 : 30, c, tries = 0;
    while (ans.length < 3 && tries++ < 50) {
      c = x + (R(2) ? 1 : -1) * r(1, spread);
      if (op === "×" && R(2)) { c = x + (R(2) ? a : -a); }                    // typischer Einmaleins-Fehler
      if (c >= 0 && ans.indexOf(c) < 0) { ans.push(c); }
    }
    while (ans.length < 3) { ans.push(x + ans.length * 2); }
    return { text: a + " " + op + " " + b, right: x, ans: mix(ans) };
  }

  function build() {
    var i, h, box, row, k;
    for (i = 0; i < 2; i++) {
      h = Duell.half(i);
      if (ui[i] && ui[i].box.parentNode === h) { continue; }
      box = d.createElement("div"); box.className = "md-q"; h.appendChild(box);
      row = d.createElement("div"); row.className = "md-a"; h.appendChild(row);
      ui[i] = { box: box, btn: [] };
      for (k = 0; k < 3; k++) {
        ui[i].btn[k] = d.createElement("button"); ui[i].btn[k].type = "button"; row.appendChild(ui[i].btn[k]);
        if (!(i === 1 && Duell.cpu())) { (function (seat, idx) { Duell.tap(ui[seat].btn[idx], function () { answer(seat, idx); }); })(i, k); }
        else { ui[i].btn[k].disabled = true; }
      }
    }
  }
  function draw() {
    var i, k, b;
    for (i = 0; i < 2; i++) {
      ui[i].box.textContent = task ? task.text + " = ?" : "Bereit?";
      ui[i].box.parentNode.className = ui[i].box.parentNode.className.replace(/ md-lock/g, "") + (locked[i] ? " md-lock" : "");
      for (k = 0; k < 3; k++) { b = ui[i].btn[k]; b.textContent = task ? task.ans[k] : ""; b.className = ""; }
    }
  }
  function answer(seat, idx) {
    if (!Duell.live() || !task || locked[seat]) { return; }
    if (task.ans[idx] === task.right) {
      clear(); ui[seat].btn[idx].className = "ok"; ui[1 - seat].btn[idx].className = "ok";
      Duell.point(seat, "Richtig!", "Die andere Seite war schneller");
    } else {
      locked[seat] = true; draw(); ui[seat].btn[idx].className = "bad";
      Duell.say(seat, "Falsch – gesperrt");
      if (locked[1 - seat]) { clear(); markRight(); Duell.none("Beide falsch – richtig: " + task.right); }
    }
  }
  function markRight() { for (var i = 0; i < 2; i++) { for (var k = 0; k < 3; k++) { if (task.ans[k] === task.right) { ui[i].btn[k].className = "ok"; } } } }
  function cpuTurn() {
    if (!Duell.cpu()) { return; }
    var wait = Math.round((DELAY[cfg.level][0] + rnd(DELAY[cfg.level][1] - DELAY[cfg.level][0])) * SLOW[cfg.opt.s]);
    later(function () {
      var k, pick = -1, wrong = [];
      for (k = 0; k < 3; k++) { if (task.ans[k] === task.right) { pick = k; } else { wrong.push(k); } }
      if (Math.random() < WRONG[cfg.level]) { pick = wrong[rnd(wrong.length)]; }
      answer(1, pick);
    }, wait);
  }

  /* ---------- Online: dieselbe Aufgabe auf beiden Geräten, jeder misst seine Zeit bis zur richtigen Antwort ---------- */
  var ot = 0;
  if (w.OnlineDuell && $("#mpBox")) {
    OnlineDuell.init({
      game: "mathe", title: "Mathe-Duell", el: $("#mpBox"), stop: function () { clearTimeout(ot); },
      play: function (n, rand, box, done) {
        R = function (k) { return Math.floor(rand() * k); };
        var t = make("mittel"), wrap = d.createElement("div"), q = d.createElement("div"), row = d.createElement("div"), k, t0, over = false;
        R = rnd;
        wrap.className = "md-on"; q.className = "md-q"; row.className = "md-a"; wrap.appendChild(q); wrap.appendChild(row); box.appendChild(wrap);
        q.textContent = t.text + " = ?";
        for (k = 0; k < 3; k++) {
          (function (idx) {
            var b = d.createElement("button"); b.type = "button"; b.textContent = t.ans[idx]; row.appendChild(b);
            OnlineDuell.tap(b, function () {
              if (over) { return; }
              over = true; clearTimeout(ot);
              if (t.ans[idx] === t.right) { b.className = "ok"; done(OnlineDuell.now() - t0); }
              else { b.className = "bad"; done(-3); }
            });
          })(k);
        }
        t0 = OnlineDuell.now();
        ot = setTimeout(function () { over = true; done(-2); }, 10000);
      }
    });
  }

  Duell.init({
    game: "mathe", title: "Mathe-Duell", el: $("#duSetup"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    options: [{ id: "s", label: "Aufgaben", values: [["leicht", "Leicht (+ −)"], ["mittel", "Mittel (+ − ×)"], ["schwer", "Schwer (+ − × ÷)"]], def: "mittel" }],
    goal: [5, 10, 15], goalDef: 10,
    start: function (c) { cfg = c; clear(); build(); task = null; locked = [false, false]; draw(); },
    round: function () {
      clear(); locked = [false, false]; task = make(cfg.opt.s); draw(); cpuTurn();
      later(function () { markRight(); Duell.none("Zeit um – richtig: " + task.right); }, cfg.opt.s === "schwer" ? 15000 : 10000);
    },
    stop: function () { clear(); task = null; }
  });
})(window, document);
