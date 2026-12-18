/* edding – Wheelie. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/wheelie/wheelie.js). Braucht common.js, einzel.js, rangliste.js.

   Gedrückt halten gibt Gas und hebt das Vorderrad, loslassen bremst es wieder herunter. Gezählt werden die Meter
   auf dem Hinterrad. Setzt das Vorderrad auf oder kippt das Motorrad nach hinten, ist die Fahrt vorbei.
   Bodenwellen stoßen das Motorrad an, mit der Strecke öfter und stärker. Rangliste: Meter (1 Meter = 1 Punkt). */
(function (w, d) {
  "use strict";
  var E = w.Einzel;
  var box = $("#whBoard"), G = E.canvas(box, 460, 0.85, function () { draw(); });
  var ctx = G.ctx;
  /* Fahrphysik (Winkel in Bogenmaß, 0 = beide Räder unten) */
  var P = { A: 10, B: 2.6, G: 6, D: 0.22, C: 1.5, FLIP: Math.PI / 2 + 0.12, START: 0.12, WB: 1.45 };
  var st, gas = false, run = E.loop(step);

  function newGame() {
    st = { th: 0, om: 0, x: 0, v: 0, dist: 0, phase: "ready", t: 0, bumpT: 2, shake: 0, crash: null };
    gas = false; hud(); msg("Halten = Gas, loslassen = bremsen"); draw(); run();
  }
  function hud() {
    $("#whDist").textContent = Math.floor(st.dist) + " m";
    $("#whBest").textContent = store.get("wh.best", 0) + " m";
  }
  function msg(t) { $("#whMsg").textContent = t; }

  function end(why) {
    st.phase = "over"; st.t = 0; gas = false;
    var m = Math.floor(st.dist), rec = E.finish({ key: "wh.best", score: m, board: "wheelie", game: "Wheelie", variant: "Meter" });
    msg(why + " – " + m + " m" + (rec && m > 0 ? " (Rekord)" : ""));
    SND.play("treffer"); if (rec && m > 0) { SND.play("sieg", { delay: .45 }); }   // Sturz; neuer Bestwert
    hud();
  }
  function step(dt) {
    var n, h, tau;
    st.t += dt;
    for (n = 0; n < 4; n++) {                                   // feine Teilschritte für stabile Physik
      h = dt / 4;
      if (st.phase === "ready" || st.phase === "run") {
        st.v = Math.min(st.v + (gas ? 6 : -2) * h, 6 + Math.min(9, st.dist * 0.018));
        if (st.phase === "ready" && !gas) { st.v = Math.max(0, st.v); }
        st.v = Math.max(st.phase === "run" ? 3 : 0, st.v);
        st.x += st.v * h;
        tau = (gas ? P.A * (1 - 0.35 * st.th) : -P.B) - P.G * Math.cos(st.th + P.D) - P.C * st.om;
        st.om += tau * h; st.th += st.om * h;
        if (st.th <= 0) {
          st.th = 0; st.om = Math.max(0, st.om);
          if (st.phase === "run") { st.shake = 1; end("Vorderrad aufgesetzt"); break; }
        }
        if (st.phase === "ready" && st.th > P.START) { st.phase = "run"; msg(""); }
        if (st.phase === "run") {
          st.dist += st.v * h;
          st.bumpT -= h;
          if (st.bumpT <= 0) {                                   // Bodenwelle: kurzer Stoß
            var k = (0.35 + Math.random() * 0.55) * (1 + Math.min(1.5, st.dist / 350));
            st.om += Math.random() < 0.55 ? k : -k;
            st.bump = 0.25;
            st.bumpT = Math.max(0.7, 2.6 - st.dist / 250) * (0.6 + Math.random() * 0.8);
          }
          if (st.th > P.FLIP) { st.crash = { th: st.th, om: Math.max(2, st.om) }; end("Überschlagen"); break; }
        }
      } else if (st.crash) {                                     // nach hinten wegkippen
        st.crash.om += 9 * h; st.crash.th = Math.min(Math.PI * 0.98, st.crash.th + st.crash.om * h);
        st.v = Math.max(0, st.v - 8 * h); st.x += st.v * h;
      } else { st.v = Math.max(0, st.v - 7 * h); st.x += st.v * h; }
    }
    if (st.bump > 0) { st.bump -= dt; }
    if (st.shake > 0) { st.shake = Math.max(0, st.shake - dt * 3); }
    if (st.phase === "run") { $("#whDist").textContent = Math.floor(st.dist) + " m"; }
    draw();
    return st.phase !== "over" || st.t < 1.5;
  }

  /* ---------- Zeichnen ---------- */
  function wheel(x, y, r, spin) {
    var k;
    ctx.fillStyle = "#1d1f24"; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#8a9099"; ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#3a3f48"; ctx.lineWidth = r * 0.1;
    for (k = 0; k < 3; k++) { var a = spin + k * Math.PI / 3; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * r * 0.6, y - Math.sin(a) * r * 0.6); ctx.lineTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); ctx.stroke(); }
    ctx.fillStyle = "#d0d4da"; ctx.beginPath(); ctx.arc(x, y, r * 0.16, 0, Math.PI * 2); ctx.fill();
  }
  function bike(rx, ry, th, s) {
    var wr = 0.34 * s, spin = -st.x / 0.34;
    ctx.save(); ctx.translate(rx, ry); ctx.rotate(-th);
    // Koordinaten: Hinterachse = (0,0), Vorderachse = (WB,0), oben = −y
    var L = P.WB * s;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "#555c66"; ctx.lineWidth = s * 0.07;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L * 0.38, -s * 0.42); ctx.stroke();          // Schwinge
    ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L * 0.82, -s * 0.72); ctx.stroke();          // Gabel
    ctx.fillStyle = "#d63a2f";                                                                 // Tank und Verkleidung
    ctx.beginPath(); ctx.moveTo(L * 0.25, -s * 0.48); ctx.lineTo(L * 0.8, -s * 0.66); ctx.lineTo(L * 0.86, -s * 0.5); ctx.lineTo(L * 0.6, -s * 0.36); ctx.lineTo(L * 0.3, -s * 0.36); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#2b2f36"; ctx.fillRect(L * 0.05, -s * 0.56, L * 0.32, s * 0.09);           // Sitz
    ctx.fillStyle = "#3d434c"; E.rr(ctx, L * 0.32, -s * 0.36, L * 0.3, s * 0.2, s * 0.05); ctx.fill();   // Motor
    ctx.strokeStyle = "#9aa1ab"; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.moveTo(L * 0.4, -s * 0.18); ctx.lineTo(-L * 0.05, -s * 0.2); ctx.stroke();  // Auspuff
    // Fahrer
    ctx.strokeStyle = "#1f3a5f"; ctx.lineWidth = s * 0.12;
    ctx.beginPath(); ctx.moveTo(L * 0.2, -s * 0.62); ctx.lineTo(L * 0.45, -s * 0.45); ctx.lineTo(L * 0.52, -s * 0.22); ctx.stroke();   // Bein
    ctx.beginPath(); ctx.moveTo(L * 0.2, -s * 0.62); ctx.lineTo(L * 0.3, -s * 1.12); ctx.stroke();                                   // Rumpf
    ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.moveTo(L * 0.3, -s * 1.02); ctx.lineTo(L * 0.62, -s * 0.9); ctx.lineTo(L * 0.8, -s * 0.78); ctx.stroke();   // Arm
    ctx.fillStyle = "#f2b134"; ctx.beginPath(); ctx.arc(L * 0.33, -s * 1.3, s * 0.17, 0, Math.PI * 2); ctx.fill();               // Helm
    ctx.fillStyle = "#1d1f24"; ctx.fillRect(L * 0.36, -s * 1.36, s * 0.14, s * 0.08);
    ctx.strokeStyle = "#2b2f36"; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.moveTo(L * 0.76, -s * 0.8); ctx.lineTo(L * 0.86, -s * 0.86); ctx.stroke();   // Lenker
    wheel(0, 0, wr, spin); wheel(L, 0, wr, spin);
    ctx.restore();
  }
  function draw() {
    if (!st) { return; }
    var W = G.W, H = G.H, C = E.c(), s = W / 7.5, gy = H * 0.82, k, x0, rx = W * 0.22, th = st.crash ? st.crash.th : st.th;
    var sh = st.shake * s * 0.08 * (Math.random() - 0.5), bob = st.bump > 0 ? Math.sin(st.bump * 40) * s * 0.03 : 0;
    var sky = ctx.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, C.dark ? "#0f1d2e" : "#8ec9f0"); sky.addColorStop(1, C.dark ? "#2a3b52" : "#dff1fb");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // Hügel (Parallaxe)
    ctx.fillStyle = C.dark ? "#1f3326" : "#9fd18b";
    ctx.beginPath(); ctx.moveTo(0, gy);
    for (k = 0; k <= 24; k++) { x0 = k * W / 24; ctx.lineTo(x0, gy - H * 0.12 - Math.sin((x0 + st.x * s * 0.15) / W * 5) * H * 0.06 - Math.sin((x0 + st.x * s * 0.15) / W * 11) * H * 0.025); }
    ctx.lineTo(W, gy); ctx.closePath(); ctx.fill();
    // Straße
    ctx.fillStyle = C.dark ? "#30343b" : "#5d636c"; ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = "#e9e3cf"; var off = (st.x * s) % (s * 1.6);
    for (k = -1; k < W / (s * 1.6) + 1; k++) { ctx.fillRect(k * s * 1.6 - off, gy + (H - gy) * 0.55, s * 0.8, H * 0.012); }
    // Meter-Schilder alle 25 m
    ctx.font = "700 " + Math.round(s * 0.32) + "px " + E.FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var m0 = Math.floor((st.dist - 3) / 25) * 25;
    for (k = m0; k < st.dist + 12; k += 25) {
      if (k <= 0) { continue; }
      var px = rx + (k - st.x + (st.x - st.dist)) * s;
      if (px < -s || px > W + s) { continue; }
      ctx.fillStyle = "#6b4f2c"; ctx.fillRect(px - s * 0.04, gy - s * 0.9, s * 0.08, s * 0.9);
      ctx.fillStyle = "#ffffff"; E.rr(ctx, px - s * 0.38, gy - s * 1.25, s * 0.76, s * 0.4, s * 0.06); ctx.fill();
      ctx.fillStyle = "#1d1f24"; ctx.fillText(k + " m", px, gy - s * 1.05);
    }
    bike(rx + sh, gy - 0.34 * s + bob, th, s);
    // Winkelanzeige rechts oben: grüner Bereich = gut ausbalanciert
    var gx = W - s * 0.9, gyy = s * 1.0, gr = s * 0.65;
    ctx.lineWidth = s * 0.13; ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.arc(gx, gyy, gr, Math.PI, Math.PI + P.FLIP + 0.1); ctx.stroke();
    ctx.strokeStyle = "#43a047"; ctx.beginPath(); ctx.arc(gx, gyy, gr, Math.PI + 0.8, Math.PI + 1.35); ctx.stroke();
    ctx.strokeStyle = "#e53935"; ctx.beginPath(); ctx.arc(gx, gyy, gr, Math.PI + 1.5, Math.PI + P.FLIP + 0.1); ctx.stroke();
    var na = -th;
    ctx.strokeStyle = C.dark ? "#ffffff" : "#1d1f24"; ctx.lineWidth = s * 0.05; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(gx, gyy); ctx.lineTo(gx - Math.cos(na) * gr * 1.05, gyy + Math.sin(na) * gr * 1.05); ctx.stroke();
    // große Meterzahl
    if (st.phase !== "ready") {
      ctx.font = "800 " + Math.round(s * 0.7) + "px " + E.FONT; ctx.textAlign = "center";
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillText(Math.floor(st.dist) + " m", W / 2 + 2, s * 0.9 + 2);
      ctx.fillStyle = "#ffffff"; ctx.fillText(Math.floor(st.dist) + " m", W / 2, s * 0.9);
    }
    if (st.phase === "ready") { E.banner(ctx, W, H, "Wheelie", "Gedrückt halten = Gas", H * 0.36); }
    else if (st.phase === "over" && st.t > 0.4) { E.banner(ctx, W, H, Math.floor(st.dist) + " m", "Tippe für eine neue Fahrt", H * 0.36); }
  }

  /* ---------- Bedienung ---------- */
  function press(on) {
    if (st.phase === "over") { if (on && st.t > 0.8) { newGame(); } return; }
    gas = on; run();
  }
  E.pointer(G.cv, { down: function () { press(true); }, up: function () { press(false); } });
  E.keys(function (k) {
    if (k === 32 || k === 38) { press(true); return true; }
    if (k === -32 || k === -38) { press(false); return true; }
    return false;
  });
  $("#whNew").onclick = function () { newGame(); };
  newGame();

  w.__wh = { s: function () { return st; }, gas: function (on) { press(on); }, P: P };
})(window, document);
