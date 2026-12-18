/* edding – Holzfäller. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/holzfaeller/holzfaeller.js). Braucht common.js, einzel.js, rangliste.js.

   Tippen links oder rechts: Der Holzfäller stellt sich auf diese Seite und hackt das unterste Stück vom Stamm.
   Hängt auf seiner Seite ein Ast in Kopfhöhe, ist das Spiel vorbei. Die Zeitleiste oben läuft ab und wird mit jedem
   Hieb etwas aufgefüllt; mit den Punkten läuft sie schneller ab. Jeder Hieb = 1 Punkt. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, NONE = -1, LEFT = 0, RIGHT = 1, VIS = 9;
  var box = $("#hfBoard"), G = E.canvas(box, 420, 1.4, function () { draw(); });
  var ctx = G.ctx;
  var st, run = E.loop(step);

  function gen() {
    var prev = st.segs.length ? st.segs[st.segs.length - 1] : NONE;
    // nach einem Ast kommt immer ein freies Stück, sonst wäre der nächste Hieb nicht zu schaffen
    if (prev !== NONE || Math.random() < 0.28) { return NONE; }
    return Math.random() < 0.5 ? LEFT : RIGHT;
  }
  function newGame() {
    st = { segs: [], side: LEFT, score: 0, energy: 1, started: false, over: false, t: 0, fall: 0, fly: [], swing: 0, why: "" };
    while (st.segs.length < VIS + 2) { st.segs.push(st.segs.length < 2 ? NONE : gen()); }
    hud(); msg("Tippe links oder rechts vom Stamm"); draw(); run();
  }
  function hud() { $("#hfScore").textContent = st.score; $("#hfBest").textContent = store.get("hf.best", 0); }
  function msg(t) { $("#hfMsg").textContent = t; }

  function chop(side) {
    if (st.over) { if (st.t > 0.6) { newGame(); } return; }
    if (!st.started) { st.started = true; msg(""); }
    st.side = side; st.swing = 1;
    if (st.segs[0] === side) { die("Vom Ast getroffen"); return; }
    var piece = st.segs.shift(); SND.play("zug");
    st.fly.push({ seg: piece, x: 0, y: 0, vx: side === LEFT ? 1 : -1, t: 0 });
    st.segs.push(gen());
    st.fall = 1;
    st.score++; st.energy = Math.min(1, st.energy + 0.1);
    hud();
    if (st.segs[0] === side) { die("Vom Ast erschlagen"); }
    run();
  }
  function die(why) {
    st.over = true; st.t = 0; st.why = why;
    if (w.navigator.vibrate) { try { w.navigator.vibrate(150); } catch (e) {} }
    var rec = E.finish({ key: "hf.best", score: st.score, board: "holzfaeller", game: "Holzfäller" });
    msg(why + " – " + E.pts(st.score) + (rec && st.score > 0 ? " (Rekord)" : ""));
    SND.play("treffer"); if (rec && st.score > 0) { SND.play("sieg", { delay: .45 }); }   // neuer Bestwert
    hud();
  }
  function step(dt) {
    var k;
    st.t += dt;
    if (st.started && !st.over) {
      st.energy -= (0.25 + Math.min(0.45, st.score * 0.003)) * dt;
      if (st.energy <= 0) { st.energy = 0; die("Zeit abgelaufen"); }
    }
    if (st.fall > 0) { st.fall = Math.max(0, st.fall - dt * 12); }
    if (st.swing > 0) { st.swing = Math.max(0, st.swing - dt * 8); }
    for (k = st.fly.length - 1; k >= 0; k--) { st.fly[k].t += dt; if (st.fly[k].t > 0.6) { st.fly.splice(k, 1); } }
    draw();
    return !st.over || st.t < 1 || st.fly.length > 0;
  }

  /* ---------- Zeichnen ---------- */
  function seg(x, y, tw, sh, kind, alpha) {
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = "#8d5a2b"; ctx.fillRect(x - tw / 2, y, tw, sh);
    ctx.fillStyle = "#7a4c22"; ctx.fillRect(x - tw / 2, y, tw * 0.18, sh); ctx.fillRect(x + tw * 0.2, y, tw * 0.08, sh);
    ctx.fillStyle = "#6b4019"; ctx.fillRect(x - tw / 2, y + sh - sh * 0.06, tw, sh * 0.06);
    if (kind !== NONE) {
      var dir = kind === LEFT ? -1 : 1, bx = x + dir * tw / 2, bl = tw * 1.35, by = y + sh * 0.35;
      ctx.fillStyle = "#7a4c22";
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + dir * bl, by + sh * 0.05); ctx.lineTo(bx + dir * bl, by + sh * 0.22); ctx.lineTo(bx, by + sh * 0.32); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#3f9a3f";
      ctx.beginPath(); ctx.arc(bx + dir * bl * 0.95, by + sh * 0.05, sh * 0.26, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx + dir * bl * 0.7, by - sh * 0.05, sh * 0.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function jack(x, gy, s, side, dead) {
    var dir = side === LEFT ? 1 : -1;                  // schaut zum Stamm
    ctx.save(); ctx.translate(x, gy);
    if (dead) { ctx.rotate(-dir * 1.45); }
    ctx.fillStyle = "#2b3a55"; ctx.fillRect(-s * 0.22, -s * 0.55, s * 0.17, s * 0.55); ctx.fillRect(s * 0.05, -s * 0.55, s * 0.17, s * 0.55);   // Beine
    ctx.fillStyle = "#c62828"; E.rr(ctx, -s * 0.3, -s * 1.25, s * 0.6, s * 0.75, s * 0.12); ctx.fill();                                 // Hemd
    ctx.strokeStyle = "#1d1f24"; ctx.lineWidth = s * 0.04;
    ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 1.0); ctx.lineTo(s * 0.3, -s * 1.0); ctx.moveTo(-s * 0.3, -s * 0.75); ctx.lineTo(s * 0.3, -s * 0.75); ctx.moveTo(0, -s * 1.25); ctx.lineTo(0, -s * 0.5); ctx.stroke();
    ctx.fillStyle = "#f1c27d"; ctx.beginPath(); ctx.arc(0, -s * 1.48, s * 0.24, 0, Math.PI * 2); ctx.fill();                          // Kopf
    ctx.fillStyle = "#5d4037"; ctx.beginPath(); ctx.arc(0, -s * 1.38, s * 0.22, 0.15, Math.PI - 0.15); ctx.fill();                     // Bart
    ctx.fillStyle = "#1f3a5f"; E.rr(ctx, -s * 0.27, -s * 1.78, s * 0.54, s * 0.18, s * 0.06); ctx.fill();                             // Mütze
    ctx.fillStyle = "#1d1f24"; ctx.beginPath(); ctx.arc(dir * s * 0.1, -s * 1.52, s * 0.035, 0, Math.PI * 2); ctx.fill();
    // Axt: ausgeholt (swing 0) bzw. am Stamm (swing 1)
    var a = dir * (-1.9 + st.swing * 2.2);
    ctx.save(); ctx.translate(dir * s * 0.15, -s * 1.0); ctx.rotate(a);
    ctx.fillStyle = "#8d6e63"; ctx.fillRect(-s * 0.04, -s * 0.75, s * 0.08, s * 0.8);
    ctx.fillStyle = "#b0bec5"; ctx.beginPath(); ctx.moveTo(-s * 0.04, -s * 0.75); ctx.lineTo(dir * s * 0.3, -s * 0.85); ctx.lineTo(dir * s * 0.3, -s * 0.55); ctx.lineTo(-s * 0.04, -s * 0.6); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  function draw() {
    if (!st) { return; }
    var W = G.W, H = G.H, C = E.c(), gy = H * 0.88, tw = W * 0.22, sh = W * 0.135, k, f, y;
    var sky = ctx.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, C.dark ? "#13243a" : "#9fd3f2"); sky.addColorStop(1, C.dark ? "#26405e" : "#e6f5fc");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.dark ? "#1d3524" : "#a5d68c";
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.quadraticCurveTo(W * 0.25, gy - H * 0.12, W * 0.55, gy - H * 0.04); ctx.quadraticCurveTo(W * 0.8, gy - H * 0.1, W, gy - H * 0.03); ctx.lineTo(W, gy); ctx.fill();
    ctx.fillStyle = C.dark ? "#2e4a24" : "#6fae4f"; ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = "#6b4019"; ctx.fillRect(W / 2 - tw * 0.62, gy - sh * 0.35, tw * 1.24, sh * 0.35);            // Baumstumpf
    for (k = 0; k < Math.min(VIS + 1, st.segs.length); k++) {
      y = gy - sh * 0.35 - (k + 1) * sh - st.fall * sh;
      if (y + sh < 0) { break; }
      seg(W / 2, y, tw, sh, st.segs[k]);
    }
    for (k = 0; k < st.fly.length; k++) {                                       // abgehacktes Stück fliegt weg
      f = st.fly[k];
      ctx.save(); ctx.translate(W / 2 + f.vx * f.t * W * 1.5, gy - sh * 0.35 - sh * 0.5 - f.t * W * 0.9 + f.t * f.t * H * 1.6); ctx.rotate(f.vx * f.t * 7);
      seg(0, -sh / 2, tw, sh, f.seg, 1 - f.t / 0.6);
      ctx.restore();
    }
    var px = st.side === LEFT ? W / 2 - tw / 2 - W * 0.17 : W / 2 + tw / 2 + W * 0.17;
    jack(px, gy - sh * 0.05, W * 0.12, st.side, st.over && st.why !== "Zeit abgelaufen");
    // Zeitleiste
    var bw = W * 0.6, bx = (W - bw) / 2, by = H * 0.05, bh = W * 0.045;
    ctx.fillStyle = "rgba(0,0,0,.3)"; E.rr(ctx, bx - 3, by - 3, bw + 6, bh + 6, bh / 2 + 3); ctx.fill();
    ctx.fillStyle = st.energy < 0.25 ? "#e53935" : st.energy < 0.5 ? "#f9a825" : "#43a047";
    if (st.energy > 0) { E.rr(ctx, bx, by, bw * st.energy, bh, bh / 2); ctx.fill(); }
    ctx.font = "800 " + Math.round(W * 0.12) + "px " + E.FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillText(st.score, W / 2 + 2, H * 0.17 + 2);
    ctx.fillStyle = "#ffffff"; ctx.fillText(st.score, W / 2, H * 0.17);
    if (!st.started && !st.over) {
      ctx.font = "700 " + Math.round(W * 0.05) + "px " + E.FONT; ctx.fillStyle = C.dark ? "#ffffff" : "#1d1f24";
      ctx.fillText("◀ tippen", W * 0.16, H * 0.62); ctx.fillText("tippen ▶", W * 0.84, H * 0.62);
    }
    if (st.over && st.t > 0.35) { E.banner(ctx, W, H, E.pts(st.score), "Tippe für ein neues Spiel", H * 0.42); }
  }

  /* ---------- Bedienung ---------- */
  E.pointer(G.cv, { down: function (p) { chop(p.x < G.W / 2 ? LEFT : RIGHT); } });
  E.keys(function (k) {
    if (k === 37 || k === 65) { chop(LEFT); return true; }
    if (k === 39 || k === 68) { chop(RIGHT); return true; }
    if (k === 32 && st.over) { chop(LEFT); return true; }
    return false;
  });
  $("#hfNew").onclick = function () { newGame(); };
  newGame();

  w.__hf = { s: function () { return st; }, chop: chop };
})(window, document);
