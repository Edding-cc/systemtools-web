/* edding – Messerwurf. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/messer/messer.js). Braucht common.js, einzel.js, rangliste.js.

   Ein Holzstamm dreht sich, Tippen wirft ein Messer. Es bleibt stecken, außer es trifft ein anderes Messer:
   dann ist das Spiel vorbei. Sind alle Messer einer Stufe im Stamm, zerbricht er und die nächste Stufe beginnt.
   Jede 5. Stufe ist ein Boss mit sprunghafter Drehung. Messer = 1 Punkt, Apfel = 2 Punkte, Boss geschafft = 5 Punkte. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, TAU = Math.PI * 2;
  var box = $("#meBoard"), G = E.canvas(box, 420, 1.45, function () { draw(); });
  var ctx = G.ctx;
  var HIT = 0.2, APPLE = 0.24;     // Mindestabstand zwischen Messern / Fangbereich eines Apfels (Bogenmaß)
  var st;                          // Spielzustand
  var run = E.loop(step);

  function wrap(a) { a = (a + Math.PI) % TAU; if (a < 0) { a += TAU; } return a - Math.PI; }
  function free(list, a, gap) { for (var i = 0; i < list.length; i++) { if (Math.abs(wrap(list[i] - a)) < gap) { return false; } } return true; }

  function newGame() {
    st = { score: 0, stage: 0, over: false, t: 0, fx: [], deadKnife: null, ready: true };
    nextStage();
    hud(); msg("Tippe, um ein Messer zu werfen");
    draw(); run();
  }
  function nextStage() {
    var s = st.stage + 1, boss = s % 5 === 0, k, a, n;
    st.stage = s; st.boss = boss;
    st.need = boss ? 8 + Math.min(4, Math.floor(s / 5)) : Math.min(10, 5 + Math.floor(s / 2));
    st.left = st.need;
    st.rot = Math.random() * TAU; st.t = 0;
    st.base = (boss ? 2.6 : 1.5 + Math.min(1.3, s * 0.09)) * (Math.random() < 0.5 ? -1 : 1);
    st.kind = boss ? 3 : s < 3 ? 0 : s % 3;          // 0 gleichmäßig, 1 schneller/langsamer, 2 wechselt die Richtung
    st.stuck = []; st.apples = [];
    n = boss ? 0 : Math.min(3, Math.floor((s - 1) / 2));
    for (k = 0; k < n * 20 && st.stuck.length < n; k++) { a = Math.random() * TAU; if (free(st.stuck, a, 0.5)) { st.stuck.push(a); } }
    n = Math.random() < 0.6 ? 1 + (Math.random() < 0.3 ? 1 : 0) : 0;
    for (k = 0; k < 40 && st.apples.length < n; k++) { a = Math.random() * TAU; if (free(st.stuck, a, 0.45) && free(st.apples, a, 0.6)) { st.apples.push(a); } }
    st.fly = null; st.hitFx = 0;
  }
  function omega() {
    var t = st.t, b = st.base;
    if (st.kind === 1) { return b * (1 + 0.85 * Math.sin(t * 1.4)); }
    if (st.kind === 2) { return b * 1.5 * Math.sin(t * 0.95); }
    if (st.kind === 3) { return b * (Math.sin(t * 2.2) > -0.35 ? 1 : -1.5); }
    return b;
  }
  function hud() {
    $("#meScore").textContent = st.score;
    $("#meStage").textContent = st.boss ? "Boss" : st.stage;
    $("#meBest").textContent = store.get("me.best", 0);
  }
  function msg(t) { $("#meMsg").textContent = t; }

  /* ---------- Werfen ---------- */
  function lay() {
    var W = G.W, H = G.H;
    return { cx: W / 2, cy: H * 0.34, r: W * (st.boss ? 0.2 : 0.18), kl: W * 0.2, ky: H * 0.86 };
  }
  function throwKnife() {
    if (st.over) { if (st.t > 0.6) { newGame(); } return; }
    if (st.fly || st.left <= 0 || st.breakT) { return; }
    st.ready = false; msg("");
    st.fly = { y: lay().ky }; SND.play("zisch");
    run();
  }
  function land() {
    var L = lay(), a = wrap(Math.PI / 2 - st.rot), k;
    st.fly = null;
    if (!free(st.stuck, a, HIT)) {                         // Messer getroffen → vorbei
      st.over = true; st.t = 0;
      st.deadKnife = { x: L.cx, y: L.cy + L.r + L.kl * 0.35, vx: (Math.random() < 0.5 ? -1 : 1) * G.W * 0.5, vy: -G.H * 0.2, a: 0, va: 9 };
      if (w.navigator.vibrate) { try { w.navigator.vibrate(120); } catch (e) {} }
      var rec = E.finish({ key: "me.best", score: st.score, board: "messer", game: "Messerwurf" });
      msg("Vorbei – " + E.pts(st.score) + (rec && st.score > 0 ? " (Rekord)" : "")); hud();
      SND.play("treffer"); SND.play(rec && st.score > 0 ? "sieg" : "aus", { delay: .45 });   // neuer Bestwert: Sieg-Ton
      return;
    }
    st.stuck.push(a); st.left--; st.score++; st.hitFx = 1; SND.play("zug");
    for (k = st.apples.length - 1; k >= 0; k--) {
      if (Math.abs(wrap(st.apples[k] - a)) < APPLE) {
        st.score += 2;
        var wa = st.apples[k] + st.rot;
        st.fx.push({ x: L.cx + Math.cos(wa) * L.r * 1.12, y: L.cy + Math.sin(wa) * L.r * 1.12, t: 0, apple: true });
        st.apples.splice(k, 1);
      }
    }
    if (st.left === 0) {                                   // Stamm zerbricht
      if (st.boss) { st.score += 5; }
      var n, pa;
      for (n = 0; n < 7; n++) { pa = n / 7 * TAU; st.fx.push({ x: L.cx, y: L.cy, vx: Math.cos(pa) * G.W * 0.5, vy: Math.sin(pa) * G.W * 0.5 - G.W * 0.2, a: pa, va: (Math.random() - 0.5) * 8, t: 0, piece: true, r: L.r }); }
      for (n = 0; n < st.stuck.length; n++) { pa = st.stuck[n] + st.rot; st.fx.push({ x: L.cx + Math.cos(pa) * L.r, y: L.cy + Math.sin(pa) * L.r, vx: Math.cos(pa) * G.W * 0.6, vy: Math.sin(pa) * G.W * 0.6 - G.W * 0.3, a: pa + Math.PI / 2, va: (Math.random() - 0.5) * 10, t: 0, knife: true }); }
      st.breakT = 0.75; SND.play("bonus", { delay: .1 });
      msg(st.boss ? "Boss geschafft! +5" : "Stufe " + st.stage + " geschafft");
    }
    hud();
  }

  /* ---------- Ablauf ---------- */
  function step(dt) {
    var L = lay(), k, f;
    st.t += dt;
    if (!st.over && !st.breakT) { st.rot += omega() * dt; }
    if (st.breakT) {
      st.breakT -= dt;
      if (st.breakT <= 0) { st.breakT = 0; nextStage(); hud(); }
    }
    if (st.fly) {
      st.fly.y -= G.H * 2.9 * dt;
      if (st.fly.y - L.kl * 0.5 <= L.cy + L.r) { land(); }
    }
    if (st.hitFx > 0) { st.hitFx = Math.max(0, st.hitFx - dt * 6); }
    for (k = st.fx.length - 1; k >= 0; k--) {
      f = st.fx[k]; f.t += dt;
      if (f.vx != null) { f.vy += G.H * 1.6 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; }
      if (f.t > (f.apple ? 0.5 : 1.4)) { st.fx.splice(k, 1); }
    }
    if (st.deadKnife) { f = st.deadKnife; f.vy += G.H * 1.8 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; if (f.y > G.H + 80) { st.deadKnife = null; } }
    draw();
    return !st.over || !!st.deadKnife || st.fx.length > 0 || st.t < 0.7;
  }

  /* ---------- Zeichnen ---------- */
  function knife(x, y, ang, len) {
    var bw = len * 0.13;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    // Klinge zeigt nach oben (−y), Griff unten
    ctx.fillStyle = "#d9dde3";
    ctx.beginPath(); ctx.moveTo(0, -len * 0.5); ctx.lineTo(bw * 0.55, -len * 0.3); ctx.lineTo(bw * 0.55, len * 0.05); ctx.lineTo(-bw * 0.55, len * 0.05); ctx.lineTo(-bw * 0.55, -len * 0.36); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#aeb4bd"; ctx.fillRect(-bw * 0.55, -len * 0.3, bw * 0.3, len * 0.35);
    ctx.fillStyle = "#555b66"; ctx.fillRect(-bw * 0.8, len * 0.04, bw * 1.6, len * 0.05);
    ctx.fillStyle = "#3b3f47"; E.rr(ctx, -bw * 0.45, len * 0.09, bw * 0.9, len * 0.41, bw * 0.3); ctx.fill();
    ctx.restore();
  }
  function apple(x, y, r, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = "#e53935"; ctx.beginPath(); ctx.arc(-r * 0.3, 0, r * 0.72, 0, TAU); ctx.arc(r * 0.3, 0, r * 0.72, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.beginPath(); ctx.arc(-r * 0.45, -r * 0.3, r * 0.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#5d4037"; ctx.lineWidth = r * 0.16; ctx.beginPath(); ctx.moveTo(0, -r * 0.5); ctx.lineTo(r * 0.1, -r * 0.95); ctx.stroke();
    ctx.fillStyle = "#43a047"; ctx.beginPath(); ctx.ellipse ? ctx.ellipse(r * 0.35, -r * 0.85, r * 0.3, r * 0.14, -0.4, 0, TAU) : ctx.arc(r * 0.35, -r * 0.85, r * 0.2, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function log(L) {
    var r = L.r * (1 + st.hitFx * 0.03), k;
    ctx.save(); ctx.translate(L.cx, L.cy - st.hitFx * G.W * 0.012); ctx.rotate(st.rot);
    if (st.boss) {
      ctx.fillStyle = "#f2b134"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.fillStyle = "#d9901a";
      for (k = 0; k < 9; k++) { ctx.beginPath(); ctx.arc(Math.cos(k * 2.1) * r * 0.55, Math.sin(k * 2.1) * r * 0.55, r * (0.08 + (k % 3) * 0.04), 0, TAU); ctx.fill(); }
      ctx.strokeStyle = "#a86a10"; ctx.lineWidth = r * 0.07; ctx.beginPath(); ctx.arc(0, 0, r * 0.96, 0, TAU); ctx.stroke();
    } else {
      ctx.fillStyle = "#a9713d"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#8a5a2e"; ctx.lineWidth = r * 0.035;
      for (k = 1; k <= 4; k++) { ctx.beginPath(); ctx.arc(r * 0.04 * k, 0, r * (0.2 * k), 0, TAU); ctx.stroke(); }
      ctx.strokeStyle = "#6d4421"; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.arc(0, 0, r * 0.96, 0, TAU); ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = r * 0.03;
      ctx.beginPath(); ctx.moveTo(r * 0.1, r * 0.1); ctx.lineTo(r * 0.75, r * 0.45); ctx.stroke();
    }
    ctx.restore();
  }
  function draw() {
    if (!st) { return; }
    var W = G.W, H = G.H, C = E.c(), L = lay(), k, a, f;
    ctx.fillStyle = C.dark ? "#1b2430" : "#e9eef3"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.dark ? "#222d3b" : "#dde4ec"; ctx.beginPath(); ctx.arc(L.cx, L.cy, L.r * 1.9, 0, TAU); ctx.fill();
    if (!st.breakT) {
      for (k = 0; k < st.stuck.length; k++) {           // steckende Messer: Klinge im Stamm, Griff außen
        a = st.stuck[k] + st.rot;
        knife(L.cx + Math.cos(a) * (L.r + L.kl * 0.3), L.cy + Math.sin(a) * (L.r + L.kl * 0.3), a - Math.PI / 2, L.kl);
      }
      for (k = 0; k < st.apples.length; k++) { a = st.apples[k] + st.rot; apple(L.cx + Math.cos(a) * L.r * 1.12, L.cy + Math.sin(a) * L.r * 1.12, W * 0.04, a + Math.PI / 2); }
      log(L);
    }
    for (k = 0; k < st.fx.length; k++) {
      f = st.fx[k];
      ctx.globalAlpha = Math.max(0, 1 - f.t / (f.apple ? 0.5 : 1.4));
      if (f.piece) {
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a);
        ctx.fillStyle = st.boss ? "#f2b134" : "#a9713d"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, f.r * 0.8, -0.45, 0.45); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (f.knife) { knife(f.x, f.y, f.a, L.kl); }
      else if (f.apple) { apple(f.x - W * 0.03 * f.t * 4, f.y, W * 0.04 * (1 - f.t), -f.t * 6); apple(f.x + W * 0.03 * f.t * 4, f.y, W * 0.04 * (1 - f.t), f.t * 6); }
      ctx.globalAlpha = 1;
    }
    if (st.fly) { knife(L.cx, st.fly.y, 0, L.kl); }
    else if (!st.over && st.left > 0 && !st.breakT) { knife(L.cx, L.ky, 0, L.kl); }
    if (st.deadKnife) { f = st.deadKnife; knife(f.x, f.y, f.a, L.kl); }
    // übrige Messer der Stufe links unten
    for (k = 0; k < st.need; k++) {
      ctx.fillStyle = k < st.left ? C.tx : C.mu; ctx.globalAlpha = k < st.left ? 0.85 : 0.3;
      ctx.save(); ctx.translate(W * 0.06, H * 0.94 - k * W * 0.055); ctx.rotate(-Math.PI / 4);
      ctx.fillRect(-W * 0.03, -W * 0.007, W * 0.06, W * 0.014);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.mu; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = "600 " + Math.round(W * 0.045) + "px " + E.FONT;
    ctx.fillText(st.boss ? "Boss · Stufe " + st.stage : "Stufe " + st.stage, W / 2, H * 0.04);
    if (st.ready) { E.banner(ctx, W, H, "Messerwurf", "Tippe zum Werfen", H * 0.66); }
    else if (st.over && !st.deadKnife) { E.banner(ctx, W, H, "Vorbei: " + E.pts(st.score), "Tippe für ein neues Spiel", H * 0.66); }
  }

  /* ---------- Bedienung ---------- */
  E.pointer(G.cv, { down: function () { throwKnife(); } });
  E.keys(function (k) { if (k === 32 || k === 38 || k === 13) { throwKnife(); return true; } return false; });
  $("#meNew").onclick = function () { newGame(); };
  newGame();

  /* Testhaken: Zustand, Wurf, Drehwinkel setzen */
  w.__me = { s: function () { return st; }, t: throwKnife, rot: function (r) { st.rot = r; } };
})(window, document);
