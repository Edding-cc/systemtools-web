/* edding – Säbel. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js und duell.js.
   Zwei Fechter auf der Planche (Blick von oben, das Handy liegt zwischen euch). Jeder hat zwei Knöpfe:
   Hieb – der Säbel holt kurz aus (das sieht der andere) und trifft dann.
   Parade – fängt einen Hieb ab, der genau dann ankommt. Danach taumelt der Angreifer, und der eigene Nachhieb
   (Riposte) kommt besonders schnell. Wer pariert, ist kurz danach offen. Wer zuerst ausholt, hat Vorrang.
   Finte: Ein zweiter Tipp auf Hieb während des Ausholens bricht den Angriff ab – wer darauf pariert hat, steht offen. */
(function (w, d) {
  "use strict";
  var WIND = 0.4, WIND_R = 0.2, PARRY = 0.3, PARRY_CD = 0.5, STAG = 0.75, RECOVER = 0.35, RIPOSTE = 0.8;
  var AI = { easy: { react: [0.28, 0.46], parry: 0.45, punish: 0.45, idle: [1.4, 3], wait: 0.1, feint: 0 },
             mid: { react: [0.16, 0.28], parry: 0.65, punish: 0.8, idle: [1.2, 2.6], wait: 0.25, feint: 0.45 },
             hard: { react: [0.09, 0.18], parry: 0.8, punish: 0.97, idle: [1, 2.2], wait: 0.2, feint: 0.85 } };
  var cfg, cv, ctx, W = 0, H = 0, dpr = 1, loopId = 0, lastT = 0, playing = false, tNow = 0;
  var f = [], fx = null, cpuAt = 0, cpuDo = null, held = {};
  var rAF = w.requestAnimationFrame || function (fn) { return setTimeout(function () { fn(+new Date()); }, 16); };

  function size() {
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  /* Knöpfe in Bildschirmkoordinaten: [Hieb, Parade] je Spieler */
  function buttons(s) {
    var r = Math.min(W * 0.15, H * 0.075), y = H - r * 1.5, xa = r * 1.45, xb = W - r * 1.45;
    if (s === 0) { return [{ x: xa, y: y, r: r }, { x: xb, y: y, r: r }]; }
    return [{ x: W - xa, y: H - y, r: r }, { x: W - xb, y: H - y, r: r }];
  }
  function setup() {
    var c = Duell.canvas();
    if (c === cv) { size(); return; }
    cv = c; ctx = cv.getContext("2d"); size();
    function down(e) {
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, s = y > H / 2 ? 0 : 1, B, k;
      if (s === 1 && Duell.cpu()) { return; }
      B = buttons(s);
      for (k = 0; k < 2; k++) { if ((x - B[k].x) * (x - B[k].x) + (y - B[k].y) * (y - B[k].y) < B[k].r * B[k].r * 2.2) { act(s, k); return; } }
      // daneben getippt: linke Bildschirmhälfte (aus Sicht des Spielers) = Hieb, rechte = Parade
      act(s, (s === 0 ? x < W / 2 : x > W / 2) ? 0 : 1);
    }
    if (w.PointerEvent) { cv.addEventListener("pointerdown", function (e) { e.preventDefault(); down(e); }, false); }
    else {
      cv.addEventListener("touchstart", function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { down(e.changedTouches[i]); } }, false);
      cv.addEventListener("mousedown", down, false);
    }
  }
  d.addEventListener("keydown", function (e) {
    if (!Duell.canvas() || held[e.keyCode]) { return; }
    held[e.keyCode] = true;
    var k = e.keyCode;
    if (k === 38 || k === 32) { act(0, 0); } else if (k === 40) { act(0, 1); }
    else if (!Duell.cpu() && k === 87) { act(1, 0); } else if (!Duell.cpu() && k === 83) { act(1, 1); }
    if (k >= 32 && k <= 40 && e.preventDefault) { e.preventDefault(); }
  }, false);
  d.addEventListener("keyup", function (e) { delete held[e.keyCode]; }, false);

  function fencer() { return { st: "idle", t: 0, until: 0, rip: 0, wind: WIND, feint: -9, fc: false }; }
  /* Aktion eines Fechters: k 0 = Hieb, 1 = Parade */
  function act(s, k) {
    if (!playing || !Duell.live()) { return; }
    var me = f[s];
    if (k === 0 && me.st === "wind" && me.until - tNow > 0.08) { me.st = "recover"; me.t = tNow; me.until = tNow + 0.15; me.feint = tNow; return; }   // Finte
    if (me.st !== "idle") { return; }
    if (k === 0) { me.st = "wind"; me.t = tNow; me.wind = tNow < me.rip ? WIND_R : WIND; me.until = tNow + me.wind; me.rip = 0; }
    else { me.st = "parry"; me.t = tNow; me.until = tNow + PARRY; }
    if (Duell.cpu() && s === 0) { cpuSee(k); }
  }
  /* Gerät: reagiert auf das, was der Mensch tut */
  function cpuSee(k) {
    var a = AI[cfg.level], me = f[1];
    if (k === 0 && me.st === "idle" && Math.random() < a.parry) { plan("parry", lerp(a.react) + (cfg.level === "hard" ? 0.08 : 0)); }
  }
  function plan(what, inSec) { cpuDo = what; cpuAt = tNow + inSec; }
  function lerp(r) { return r[0] + Math.random() * (r[1] - r[0]); }
  function cpu() {
    var a = AI[cfg.level], me = f[1], op = f[0];
    if (cpuDo && tNow >= cpuAt) {
      var what = cpuDo; cpuDo = null;
      if (me.st === "idle" && what !== "wait") { act(1, what === "parry" ? 1 : 0); }
      return;
    }
    // Gegner pariert schon während des eigenen Ausholens: Finte und gleich nachsetzen
    if (me.st === "wind" && op.st === "parry" && !me.fc) {
      me.fc = true;
      if (me.until - tNow > 0.1 && Math.random() < a.feint) { act(1, 0); plan("hit", 0.16 + Math.random() * 0.06); }
      return;
    }
    if (me.st !== "wind") { me.fc = false; }
    if (cpuDo || me.st !== "idle") { return; }
    // Gegner offen (taumelt oder pariert ins Leere) oder eigene Riposte bereit: zuschlagen
    if ((op.st === "stag" || op.st === "pcd" || tNow < me.rip) && Math.random() < a.punish) { plan("hit", lerp(a.react) * 0.7); return; }
    if (op.st === "idle") { var r = Math.random(); plan(r < a.wait ? "wait" : r < a.wait + (1 - a.wait) * 0.82 ? "hit" : "parry", lerp(a.idle)); }
  }

  function step(dt) {
    tNow += dt;
    if (Duell.cpu()) { cpu(); }
    var s, me, op;
    for (s = 0; s < 2; s++) {
      me = f[s]; op = f[1 - s];
      if (me.st === "wind" && tNow >= me.until) {
        if (op.st === "parry") {
          me.st = "stag"; me.t = tNow; me.until = tNow + STAG;
          op.st = "recover"; op.t = tNow; op.until = tNow + 0.15; op.rip = tNow + RIPOSTE;
          fx = { kind: "parry", s: 1 - s, t: tNow };
          Duell.say(1 - s, "Pariert! Jetzt nachsetzen!"); Duell.say(s, "Abgewehrt!");
        } else if (op.st === "wind" && op.until - tNow < 0.06) {
          me.st = op.st = "recover"; me.t = op.t = tNow; me.until = op.until = tNow + RECOVER;
          fx = { kind: "clash", t: tNow }; Duell.say(0, "Klingen gekreuzt"); Duell.say(1, "Klingen gekreuzt");
        } else {
          me.st = "strike"; me.t = tNow; fx = { kind: "hit", s: s, t: tNow };
          playing = false;
          Duell.point(s, op.st === "stag" ? "Riposte – Treffer!" : "Treffer!", op.st === "pcd" ? "Zu früh pariert" : "Getroffen");
          return;
        }
      } else if (me.st === "parry" && tNow >= me.until) { me.st = "pcd"; me.t = tNow; me.until = tNow + PARRY_CD; }
      else if ((me.st === "pcd" || me.st === "stag" || me.st === "recover") && tNow >= me.until) {
        if (me.st === "stag") { Duell.say(s, ""); }
        me.st = "idle"; me.t = tNow;
      }
      if (me.st === "idle" && me.rip && tNow > me.rip) { me.rip = 0; Duell.say(s, ""); }
    }
  }

  function frame(t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (lastT || t)) / 1000)); lastT = t;
    if (playing && Duell.live() && f.length) { var n = Math.ceil(dt / 0.01), k; for (k = 0; k < n && playing; k++) { step(dt / n); } }
    else { tNow += dt; }
    draw();
  }
  function loop() { var id = ++loopId; lastT = 0; (function fn(t) { if (id !== loopId || !Duell.canvas()) { return; } frame(t || +new Date()); rAF(fn); })(); }

  /* ---------- Zeichnen ---------- */
  function draw() {
    var C = Duell.colors, s, h = H / 2, pw = Math.min(W * 0.36, 150);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#14182a"; ctx.fillRect(0, 0, W, H);
    // Planche
    var g = ctx.createLinearGradient(W / 2 - pw / 2, 0, W / 2 + pw / 2, 0);
    g.addColorStop(0, "#5d6475"); g.addColorStop(0.5, "#8a92a6"); g.addColorStop(1, "#5d6475");
    ctx.fillStyle = g; ctx.fillRect(W / 2 - pw / 2, 0, pw, H);
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.fillRect(W / 2 - pw / 2, H * 0.5 - 1, pw, 2); ctx.fillRect(W / 2 - pw / 2, H * 0.5 - h * 0.62, pw, 2); ctx.fillRect(W / 2 - pw / 2, H * 0.5 + h * 0.62, pw, 2);
    if (!f.length) { return; }
    for (s = 0; s < 2; s++) {
      ctx.save();
      if (s === 1) { ctx.translate(W, 0); ctx.rotate(Math.PI); } else { ctx.translate(0, H); }
      fencerDraw(s, f[s], C[s], h);
      ctx.restore();
    }
    // Wirkung in der Mitte
    if (fx && tNow - fx.t < 0.35) {
      var a = 1 - (tNow - fx.t) / 0.35, cy = fx.kind === "hit" ? (fx.s === 0 ? H * 0.5 - h * 0.36 : H * 0.5 + h * 0.36) : fx.kind === "parry" ? (fx.s === 0 ? H * 0.5 + h * 0.2 : H * 0.5 - h * 0.2) : H * 0.5;
      ctx.fillStyle = fx.kind === "hit" ? "rgba(255,90,90," + a + ")" : fx.kind === "parry" ? "rgba(124,240,255," + a + ")" : "rgba(255,240,170," + a + ")";
      star(W / 2, cy, 14 + (1 - a) * 30);
    }
    for (s = 0; s < 2; s++) { if (!(s === 1 && Duell.cpu())) { btnDraw(s, C[s]); } }
  }
  function star(x, y, r) {
    ctx.beginPath();
    for (var i = 0; i < 16; i++) { var a = i * Math.PI / 8, l = i % 2 ? r * 0.4 : r; ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); }
    ctx.fill();
  }
  /* Fechter in eigenen Koordinaten: Mitte bei y = -h, eigener Rand bei y = 0 */
  function fencerDraw(s, q, col, h) {
    var r = Math.min(W * 0.1, h * 0.12), x = W / 2, y = -h * 0.46, ang = -Math.PI / 2 - 0.35, len = h * 0.42, k, back = 0;
    if (q.st === "wind") { k = Math.min(1, (tNow - q.t) / q.wind); ang = -Math.PI / 2 - 0.35 - k * 1.6; }
    else if (q.st === "strike") { ang = -Math.PI / 2 + 0.05; len = h * 0.62; back = -h * 0.12; }
    else if (q.st === "parry") { ang = -Math.PI + 0.25; len = h * 0.32; }
    else if (q.st === "pcd") { ang = -Math.PI + 0.6; }
    else if (q.st === "recover" && tNow - q.feint < 0.2) { ang = -Math.PI / 2 - 1.2; }
    else if (q.st === "stag") { back = h * 0.08 * Math.sin(Math.min(1, (tNow - q.t) / 0.2) * Math.PI / 2); ang = -Math.PI / 2 + 1.3; }
    y += back;
    // Schatten, Körper (weiße Fechtjacke), Maske
    ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.arc(x + r * 0.2, y + r * 0.3, r * 1.15, 0, 7); ctx.fill();
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(x, y, r * 1.08, 0, 7); ctx.fill();
    ctx.fillStyle = "#f4f6fb"; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.fillRect(x - r * 0.95, y - r * 0.12, r * 1.9, r * 0.24);
    // Säbelarm (rechts) mit Klinge
    var hx = x + r * 0.7, hy = y - r * 0.2, tx = hx + Math.cos(ang) * len, ty = hy + Math.sin(ang) * len;
    if (q.st === "wind" || tNow < q.rip) { ctx.strokeStyle = q.st === "wind" ? "rgba(255,220,120,.55)" : "rgba(124,240,255,.45)"; ctx.lineWidth = r * 0.5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke(); }
    ctx.strokeStyle = "#dfe6f2"; ctx.lineWidth = Math.max(2, r * 0.12); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = "#c9a227"; ctx.beginPath(); ctx.arc(hx + Math.cos(ang) * r * 0.35, hy + Math.sin(ang) * r * 0.35, r * 0.32, 0, 7); ctx.fill();   // Glocke
    ctx.fillStyle = "#1b1b22"; ctx.beginPath(); ctx.arc(x, y - r * 0.2, r * 0.55, 0, 7); ctx.fill();          // Maske
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1;
    for (k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + k * r * 0.18, y - r * 0.7); ctx.lineTo(x + k * r * 0.18, y + r * 0.25); ctx.stroke(); }
    if (q.st === "stag") { ctx.fillStyle = "#ffd23d"; ctx.font = "700 " + Math.round(r * 0.6) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("✦ ✦", x, y - r * 1.4); }
  }
  function btnDraw(s, col) {
    var B = buttons(s), k, me = f[s], busy = !me || me.st !== "idle";
    for (k = 0; k < 2; k++) {
      var b = B[k];
      ctx.save(); ctx.translate(b.x, b.y); if (s === 1) { ctx.rotate(Math.PI); }
      ctx.globalAlpha = busy ? 0.45 : 1;
      ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill();
      ctx.fillStyle = k === 0 ? col : "#2a3048"; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.9, 0, 7); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = b.r * 0.11; ctx.lineCap = "round"; ctx.beginPath();
      if (k === 0) { ctx.moveTo(-b.r * 0.38, b.r * 0.38); ctx.lineTo(b.r * 0.42, -b.r * 0.42); ctx.moveTo(-b.r * 0.42, b.r * 0.1); ctx.lineTo(-b.r * 0.1, b.r * 0.42); }
      else { ctx.moveTo(0, -b.r * 0.45); ctx.lineTo(b.r * 0.36, -b.r * 0.3); ctx.lineTo(b.r * 0.3, b.r * 0.12); ctx.lineTo(0, b.r * 0.45); ctx.lineTo(-b.r * 0.3, b.r * 0.12); ctx.lineTo(-b.r * 0.36, -b.r * 0.3); ctx.closePath(); }
      ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = "700 " + Math.round(b.r * 0.32) + "px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText(k === 0 ? "Hieb" : "Parade", 0, -b.r * 1.12);
      ctx.restore();
    }
  }

  function reset() { f = [fencer(), fencer()]; fx = null; cpuDo = null; tNow = 0; Duell.say(0, ""); Duell.say(1, ""); }
  Duell.init({
    game: "saebel", title: "Säbel", el: $("#duSetup"), full: true,
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [3, 5, 7], goalDef: 5,
    start: function (c) { cfg = c; setup(); reset(); playing = false; loop(); },
    round: function () { reset(); playing = true; },
    stop: function () { playing = false; loopId++; }
  });
  w.__sb = { s: function () { return { f: f.map(function (q) { return [q.st, +(q.until - tNow).toFixed(2), q.rip > tNow]; }), t: +tNow.toFixed(2), playing: playing }; },
    act: function (s, k) { act(s, k); } };
})(window, document);
