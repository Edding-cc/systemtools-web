/* edding – Heiße Kartoffel. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Sechs Leute sitzen im Kreis ums Lagerfeuer, abwechselnd Blau und Rot (Blick von oben, das Handy liegt zwischen euch).
   Wer die Kartoffel hat, dreht sich. Das Team des Halters tippt in seine Hälfte (Blau unten, Rot oben): Die Kartoffel
   fliegt in Blickrichtung. Schaut der Halter genau einen Nachbarn an, fängt der sie; sonst fällt sie auf den Boden,
   und das werfende Team verliert den Punkt. Wer sich zu lange dreht, dem wird sie zu heiß: Er lässt sie fallen. */
(function (w, d) {
  "use strict";
  var AI = { easy: { sd: 0.085, skip: 0.25 }, mid: { sd: 0.045, skip: 0.1 }, hard: { sd: 0.022, skip: 0.02 } };
  var ANG = [90, 30, -30, -90, -150, 150];                     // Plätze im Kreis (Grad, 90 = unten), Team = Platz % 2
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, CX = 0, CY = 0, RR = 0, PR = 0, loopId = 0, lastT = 0, playing = false;
  var lastToss = null, ppl = [], hold = -1, spin = 3.2, held = 0, maxHold = 2.8, fly = null, ground = null, cpuAt = -1, passes = 0, tNow = 0;
  var rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    CX = W / 2; CY = H / 2; RR = Math.min(W * 0.5, H * 0.3); PR = RR * 0.17;
    for (var i = 0; i < ppl.length; i++) { place(ppl[i], i); }
  }
  function place(p, i) { var a = ANG[i] * Math.PI / 180; p.x = CX + Math.cos(a) * RR * 0.8; p.y = CY + Math.sin(a) * RR * 0.8; }
  function team(i) { return i % 2 === 0 ? 0 : 1; }
  function toCenter(i) { return Math.atan2(CY - ppl[i].y, CX - ppl[i].x); }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    function down(e) {
      var r = cv.getBoundingClientRect(), s = e.clientY - r.top > H / 2 ? 0 : 1;
      if (s === 1 && Duell.cpu()) { return; }
      toss(s);
    }
    if (w.PointerEvent) { cv.addEventListener("pointerdown", function (e) { e.preventDefault(); down(e); }, false); }
    else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i]); } }, false);
      cv.addEventListener("mousedown", down, false);
    }
  }
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas() || e.repeat) { return; }
    if (e.keyCode === 32 || e.keyCode === 38) { toss(0); if (e.preventDefault) { e.preventDefault(); } }
    if (e.keyCode === 87 && !Duell.cpu()) { toss(1); }
  }, false);

  function reset() {
    var i;
    ppl = [];
    for (i = 0; i < 6; i++) { ppl.push({ x: 0, y: 0, a: 0, d: 1 }); place(ppl[i], i); ppl[i].a = toCenter(i); }
    hold = rnd(6); held = 0; spin = 3.1; maxHold = 2.9; fly = null; ground = null; passes = 0; cpuAt = -1;
    ppl[hold].d = Math.random() < 0.5 ? 1 : -1;
  }
  /* Das Team s wirft, wenn einer der eigenen Leute die Kartoffel hat */
  function toss(s) {
    if (!playing || !Duell.live() || hold < 0 || fly || team(hold) !== s) { return; }
    var p = ppl[hold], dist = RR * 0.8;                        // Abstand zu den Nachbarn (Sechseck: Seite = Radius)
    fly = { from: hold, x0: p.x, y0: p.y, x1: p.x + Math.cos(p.a) * dist, y1: p.y + Math.sin(p.a) * dist, t: 0 };
    lastToss = [fly.from, +p.a.toFixed(2), +toCenter(fly.from).toFixed(2), +spin.toFixed(2)];
    hold = -1; cpuAt = -1;
  }
  function land() {
    var f = fly, i, best = -1, bd = (RR * 0.8 * 0.4) * (RR * 0.8 * 0.4);
    fly = null;
    for (i = 0; i < 6; i++) {
      if (i === f.from || !(Math.abs(i - f.from) === 1 || Math.abs(i - f.from) === 5)) { continue; }   // nur die Nachbarn fangen
      var dx = ppl[i].x - f.x1, dy = ppl[i].y - f.y1;
      if (dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = i; }
    }
    if (best < 0) { drop(f.from, f.x1, f.y1, "Daneben geworfen!"); return; }
    hold = best; held = 0; passes++;
    spin = Math.min(9.5, 3.1 + passes * 0.3); maxHold = Math.max(1.2, 2.9 - passes * 0.08);   // wird immer schneller
    ppl[best].a = toCenter(best); ppl[best].d = Math.random() < 0.5 ? 1 : -1;
  }
  function drop(who, x, y, why) {
    ground = { x: x, y: y, t: tNow }; hold = -1; playing = false;
    var t = team(who);
    Duell.point(1 - t, "Punkt!", why);
  }
  /* Gerät: wartet auf den Moment, in dem der Halter einen Nachbarn anschaut (mit Zeitfehler je Stufe) */
  function cpuPlan() {
    var p = ppl[hold], a = AI[cfg.level], c = toCenter(hold), best = 9, k, tgt;
    for (k = -1; k <= 1; k += 2) {
      tgt = c + k * Math.PI / 3;                               // Nachbarn liegen 60° neben der Richtung zur Mitte
      var diff = ((tgt - p.a) * p.d) % (Math.PI * 2); if (diff < 0.05) { diff += Math.PI * 2; }
      var tm = diff / spin; if (tm < best) { best = tm; }
    }
    if (Math.random() < a.skip) { best += Math.PI * 4 / 3 / spin; }   // manchmal erst beim anderen Nachbarn
    var g = 0, i; for (i = 0; i < 6; i++) { g += Math.random(); } g = (g - 3) / 1.0;   // ungefähr normalverteilt
    cpuAt = tNow + best + g * a.sd;
  }

  function step(dt) {
    tNow += dt;
    if (fly) {
      fly.t += dt / 0.32;
      if (fly.t >= 1) { land(); }
      return;
    }
    if (hold < 0) { return; }
    var p = ppl[hold];
    p.a += p.d * spin * dt; held += dt;
    if (Duell.cpu() && team(hold) === 1) {
      if (cpuAt < 0) { cpuPlan(); }
      if (tNow >= cpuAt) { toss(1); return; }
    }
    if (held > maxHold) { drop(hold, p.x + Math.cos(p.a) * PR * 1.3, p.y + Math.sin(p.a) * PR * 1.3, "Zu heiß – fallen gelassen!"); }
  }
  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live() && ppl.length) { var n = Math.ceil(dt / 0.005), k; for (k = 0; k < n && playing; k++) { step(dt / n); } }
    else { tNow += dt; }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function f(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(f); })(); }

  /* ---------- Zeichnen ---------- */
  function circ(x, y, r, f) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = f; ctx.fill(); }
  function draw() {
    var C = ["#13b8ee", "#ff5d5d"], i;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#271b19"; ctx.fillRect(0, 0, W, H);
    circ(CX, CY, RR * 1.08, "#6c3b37"); circ(CX, CY, RR * 0.94, "#442827");
    fire();
    if (ground) { potato(ground.x, ground.y, PR * 0.55, 1, true); }
    for (i = 0; i < 6; i++) { person(i, C[team(i)]); }
    if (fly) {
      var k = fly.t, x = fly.x0 + (fly.x1 - fly.x0) * k, y = fly.y0 + (fly.y1 - fly.y0) * k;
      potato(x, y, PR * 0.55 * (1 + Math.sin(k * Math.PI) * 0.45), Math.min(1, held / maxHold), false);
    }
  }
  function fire() {
    var t = tNow, s = RR * 0.2, k;
    ctx.save(); ctx.translate(CX, CY);
    ctx.lineCap = "round"; ctx.lineWidth = s * 0.28;
    ctx.strokeStyle = "#111"; ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.75); ctx.lineTo(s * 0.25, s * 0.75); ctx.stroke();
    ctx.strokeStyle = "#2b1a10"; ctx.beginPath(); ctx.moveTo(s * 0.3, -s * 0.75); ctx.lineTo(-s * 0.05, s * 0.75); ctx.stroke();
    var cols = ["#ff5a1f", "#ff8a00", "#ffb000", "#ffd23d"];
    for (k = 0; k < 4; k++) {
      var f = 1 - k * 0.2, wob = Math.sin(t * 9 + k * 1.7) * s * 0.08;
      ctx.save(); ctx.translate(-s * 0.35 + k * s * 0.08 + wob, 0); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = cols[k]; ctx.fillRect(-s * 0.5 * f, -s * 0.5 * f, s * f, s * f); ctx.restore();
    }
    ctx.restore();
  }
  /* Person von oben: Schultern in Teamfarbe, Kopf mit Haaren, Gesicht und Händen in Blickrichtung */
  function person(i, col) {
    var p = ppl[i], r = PR, has = hold === i;
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2); ctx.fill();   // Sitzkissen-Schatten
    ctx.rotate(p.a);
    // Arme nach vorn
    ctx.lineCap = "round";
    var reach = has ? r * 1.05 : r * 0.75;
    ctx.lineWidth = r * 0.42; ctx.strokeStyle = "#111";
    ctx.beginPath(); ctx.moveTo(0, -r * 0.75); ctx.lineTo(reach, -r * 0.55); ctx.moveTo(0, r * 0.75); ctx.lineTo(reach, r * 0.55); ctx.stroke();
    ctx.lineWidth = r * 0.26; ctx.strokeStyle = col;
    ctx.beginPath(); ctx.moveTo(0, -r * 0.75); ctx.lineTo(reach * 0.8, -r * 0.58); ctx.moveTo(0, r * 0.75); ctx.lineTo(reach * 0.8, r * 0.58); ctx.stroke();
    circ(reach, -r * 0.55, r * 0.2, "#111"); circ(reach, -r * 0.55, r * 0.14, "#ffd9a8");
    circ(reach, r * 0.55, r * 0.2, "#111"); circ(reach, r * 0.55, r * 0.14, "#ffd9a8");
    // Schultern
    ctx.fillStyle = "#111"; box(-r * 0.55, -r * 0.95, r * 0.95, r * 1.9, r * 0.4); ctx.fill();
    ctx.fillStyle = col; box(-r * 0.47, -r * 0.87, r * 0.79, r * 1.74, r * 0.34); ctx.fill();
    // Kopf: Haare hinten, Gesicht vorn
    circ(0, 0, r * 0.66, "#111");
    ctx.fillStyle = "#ffd9a8"; ctx.beginPath(); ctx.arc(0, 0, r * 0.56, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.moveTo(r * 0.2, -r * 0.3); ctx.lineTo(r * 0.42, -r * 0.15); ctx.lineTo(r * 0.22, -r * 0.1); ctx.fill();
    ctx.beginPath(); ctx.moveTo(r * 0.2, r * 0.3); ctx.lineTo(r * 0.42, r * 0.15); ctx.lineTo(r * 0.22, r * 0.1); ctx.fill();
    if (has) { potato(reach + r * 0.25, 0, r * 0.55, Math.min(1, held / maxHold), false, true); }
    ctx.restore();
  }
  function potato(x, y, r, heat, onGround, local) {
    var red = Math.round(255), g = Math.round(193 - heat * 120), b = Math.round(46 - heat * 30);
    circ(x, y, r * 1.12, "#111"); circ(x, y, r, "rgb(" + red + "," + g + "," + Math.max(0, b) + ")");
    circ(x - r * 0.3, y - r * 0.3, r * 0.22, "rgba(255,255,255,.35)");
    if (heat > 0.45 || onGround) {                      // Rauch
      var k, t = tNow;
      for (k = 0; k < 3; k++) {
        var ph = (t * 1.3 + k / 3) % 1;
        ctx.fillStyle = "rgba(200,200,200," + (0.35 * (1 - ph)) + ")";
        ctx.beginPath(); ctx.arc(x + (local ? -ph * r * 2 : Math.sin(k * 2) * r * 0.5), y + (local ? (k - 1) * r * 0.4 : -ph * r * 2.2), r * (0.25 + ph * 0.35), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  function box(x, y, w2, h2, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w2 - r, y); ctx.quadraticCurveTo(x + w2, y, x + w2, y + r); ctx.lineTo(x + w2, y + h2 - r);
    ctx.quadraticCurveTo(x + w2, y + h2, x + w2 - r, y + h2); ctx.lineTo(x + r, y + h2); ctx.quadraticCurveTo(x, y + h2, x, y + h2 - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  Duell.init({
    game: "kartoffel", title: "Heiße Kartoffel", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); reset(); playing = false; loop(); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__kt = { s: function () { return { hold: hold, team: hold >= 0 ? team(hold) : -1, fly: !!fly, a: hold >= 0 ? +ppl[hold].a.toFixed(2) : 0, c: hold >= 0 ? +toCenter(hold).toFixed(2) : 0, playing: playing, last: lastToss }; }, toss: function (s) { toss(s); } };
})(window, document);
