/* edding – Schiffe versenken. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/schiffe/schiffe.js). Braucht design.js, common.js
   ($, store, rnd, toast, fitWidth) und mehrspieler.js.

   Regeln: 10 × 10 Felder, Flotte Flugzeugträger (5), Kreuzer (4), Zerstörer (3), Schnellboot (3), U-Boot (2); alle gerade,
   jedes mit eigenem Aussehen. Schiffe dürfen sich nicht berühren, auch nicht schräg.
   Wer trifft, schießt noch einmal. Versenkte Schiffe werden mit Wasser umrandet.
   Online prüft der Server die Flotten und Schüsse (die gegnerische Flotte kennt nur er).
   Wer zuschaut, sieht beide Felder mit allen Schüssen, die Schiffe aber erst, wenn sie versenkt sind bzw. am Ende (st.fleets). */
(function (w, d) {
  "use strict";
  var N = 10, SHIPS = [5, 4, 3, 3, 2], LETTERS = "ABCDEFGHIJ";
  /* Schiffstyp = Platz in der Flotte (auch online: der Server behält die Reihenfolge und meldet ihn beim Versenken als k) */
  var TYPES = ["Flugzeugträger", "Kreuzer", "Zerstörer", "Schnellboot", "U-Boot"];
  function typeName(t, len) { return t != null && TYPES[t] ? TYPES[t] : len + "er"; }
  var mode = "cpu", level = "mid", score = store.get("sv.score", { w: 0, l: 0 });
  /* Spielstand. Sitz 0/1; im Spiel gegen das Gerät ist das Gerät Sitz 1.
     fleet[p]  Schiffe als {x, y, l, v, c: [Felder]} (null = unbekannt)
     shots[p]  Schüsse AUF das Brett von p: Feld -> "w" (Wasser), "h" (Treffer), "v" (versenkt)
     sunk[p]   versenkte Schiffe auf dem Brett von p (Feldlisten), sunkT[p] ihr Typ (null = unbekannt) */
  var fleet, shots, sunk, sunkT, ready, phase, turn, me, over, setupFor, sel, vert, busy, cpuT = 0, cover = false, lastShot;
  var elFoe = $("#svFoe"), elOwn = $("#svOwn"), cvFoe = $("#cvFoe"), cvOwn = $("#cvOwn");
  var cFoe = cvFoe.getContext("2d"), cOwn = cvOwn.getContext("2d"), csFoe = 0, csOwn = 0;

  /* ---------- Regeln ---------- */
  function cells(s) { var out = [], k; for (k = 0; k < s.l; k++) { out.push((s.y + (s.v ? k : 0)) * N + s.x + (s.v ? 0 : k)); } return out; }
  function fits(list, s, skip) {
    var c = cells(s), occ = {}, i, j, k, x, y, dx, dy;
    if (s.x < 0 || s.y < 0 || (s.v ? s.y + s.l : s.x + s.l) > N) { return false; }
    for (i = 0; i < list.length; i++) { if (list[i] && list[i] !== skip) { for (j = 0; j < list[i].c.length; j++) { occ[list[i].c[j]] = 1; } } }
    for (k = 0; k < c.length; k++) {
      x = c[k] % N; y = (c[k] - x) / N;
      for (dy = -1; dy <= 1; dy++) { for (dx = -1; dx <= 1; dx++) {
        if (x + dx >= 0 && x + dx < N && y + dy >= 0 && y + dy < N && occ[(y + dy) * N + x + dx]) { return false; }
      } }
    }
    return true;
  }
  function ship(x, y, l, v) { var s = { x: x, y: y, l: l, v: !!v }; s.c = cells(s); return s; }
  function randomFleet() {
    for (var tries = 0; tries < 200; tries++) {
      var list = [], ok = true, i, n, s;
      for (i = 0; i < SHIPS.length && ok; i++) {
        for (n = 0; n < 300; n++) {
          s = ship(rnd(N), rnd(N), SHIPS[i], rnd(2));
          if (fits(list, s)) { list.push(s); break; }
        }
        if (n === 300) { ok = false; }
      }
      if (ok) { return list; }
    }
    return null;
  }
  /* Schiff aus einer Feldliste (Server) */
  function fromCells(c) { var v = c.length > 1 && c[1] - c[0] === N; return ship(c[0] % N, Math.floor(c[0] / N), c.length, v); }
  /* Felder um ein versenktes Schiff als Wasser markieren */
  function surround(p, c, t) {
    var k, x, y, dx, dy, i;
    for (k = 0; k < c.length; k++) {
      x = c[k] % N; y = (c[k] - x) / N;
      for (dy = -1; dy <= 1; dy++) { for (dx = -1; dx <= 1; dx++) {
        if (x + dx < 0 || x + dx >= N || y + dy < 0 || y + dy >= N) { continue; }
        i = (y + dy) * N + x + dx;
        if (!shots[p][i]) { shots[p][i] = "w"; }
      } }
    }
    for (k = 0; k < c.length; k++) { shots[p][c[k]] = "v"; }
    sunk[p].push(c); sunkT[p].push(t == null ? null : t);
  }
  /* Schuss auf das Brett von p auswerten, wenn die Flotte bekannt ist (Gerät, gleiches Gerät) */
  function resolve(p, i) {
    var f = fleet[p], k, j, all;
    for (k = 0; k < f.length; k++) {
      if (f[k].c.indexOf(i) < 0) { continue; }
      shots[p][i] = "h";
      all = true;
      for (j = 0; j < f[k].c.length; j++) { if (!shots[p][f[k].c[j]]) { all = false; } }
      if (all) { surround(p, f[k].c, k); return { r: "v", z: f[k].c, k: k }; }
      return { r: "h" };
    }
    shots[p][i] = "w";
    return { r: "w" };
  }
  function lost(p) { return sunk[p].length === SHIPS.length; }

  /* ---------- Gegner Gerät ---------- */
  function cpuShot() {
    var s = shots[0], free = [], hits = [], i, k, x, y, best = -1, bestV = -1, dens, left, L, v, xx, yy, ok, cov, dirs;
    for (i = 0; i < N * N; i++) { if (!s[i]) { free.push(i); } else if (s[i] === "h") { hits.push(i); } }
    if (level === "easy") {
      // Treffer nebenan ausprobieren, sonst zufällig
      for (k = 0; k < hits.length; k++) {
        dirs = nb(hits[k]);
        for (i = 0; i < dirs.length; i++) { if (!s[dirs[i]]) { return dirs[i]; } }
      }
      return free[rnd(free.length)];
    }
    // Wahrscheinlichkeit: alle Lagen der noch schwimmenden Schiffe, die zu den bekannten Feldern passen
    left = SHIPS.slice();
    for (k = 0; k < sunk[0].length; k++) { i = left.indexOf(sunk[0][k].length); if (i >= 0) { left.splice(i, 1); } }
    dens = [];
    for (i = 0; i < N * N; i++) { dens.push(0); }
    for (k = 0; k < left.length; k++) {
      L = left[k];
      for (v = 0; v < 2; v++) { for (y = 0; y < (v ? N - L + 1 : N); y++) { for (x = 0; x < (v ? N : N - L + 1); x++) {
        ok = true; cov = 0;
        for (i = 0; i < L; i++) {
          xx = x + (v ? 0 : i); yy = y + (v ? i : 0);
          if (s[yy * N + xx] === "w" || s[yy * N + xx] === "v") { ok = false; break; }
          if (s[yy * N + xx] === "h") { cov++; }
        }
        if (!ok) { continue; }
        for (i = 0; i < L; i++) {
          xx = x + (v ? 0 : i); yy = y + (v ? i : 0);
          if (!s[yy * N + xx]) { dens[yy * N + xx] += hits.length ? (cov ? 1 + cov * 40 : (level === "hard" ? 0 : 1)) : 1; }
        }
      } } }
    }
    for (i = 0; i < free.length; i++) {
      k = free[i]; x = k % N; y = (k - x) / N;
      v = dens[k] + (level === "mid" ? rnd(4) : rnd(2) * 0.5);
      if (!hits.length && level === "mid" && (x + y) % 2) { v *= 0.3; }   // Schachbrettmuster bei der Suche
      if (v > bestV) { bestV = v; best = k; }
    }
    return best < 0 ? free[rnd(free.length)] : best;
  }
  function nb(i) {
    var x = i % N, y = (i - x) / N, out = [];
    if (x > 0) { out.push(i - 1); } if (x < N - 1) { out.push(i + 1); }
    if (y > 0) { out.push(i - N); } if (y < N - 1) { out.push(i + N); }
    return out;
  }

  /* ---------- Zeichnen ---------- */
  function C() { return (w.UI && w.UI.c) || { bg: "#fff", sf: "#fff", sf2: "#eef0f3", tx: "#1a1c1f", mu: "#5d636b", bd: "#dde1e6", ac: "#1F3A5F", onac: "#fff", acs: "#d6dde6", err: "#C0362C", ok: "#2E7D32" }; }
  function size() {
    var big = phase === "setup" ? elOwn : elFoe, W = fitWidth(440, 1, big), r = w.devicePixelRatio || 1;
    var Wf = phase === "setup" ? 0 : W, Wo = phase === "setup" ? W : MP.watching() ? W : Math.max(150, Math.min(W, Math.round(W * 0.62)));
    csFoe = Wf / (N + 0.7); csOwn = Wo / (N + 0.7);
    setCv(cvFoe, cFoe, Wf, r); setCv(cvOwn, cOwn, Wo, r);
    draw();
  }
  function setCv(cv, ctx, W, r) {
    cv.style.width = cv.style.height = W + "px";
    cv.width = cv.height = Math.max(1, Math.round(W * r));
    ctx.setTransform(r, 0, 0, r, 0, 0);
  }
  function grid(ctx, cs) {
    var c = C(), o = cs * 0.7, i;
    ctx.clearRect(0, 0, o + cs * N, o + cs * N);
    ctx.fillStyle = c.sf2; ctx.fillRect(o, o, cs * N, cs * N);
    ctx.fillStyle = c.mu; ctx.font = Math.round(cs * 0.42) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (i = 0; i < N; i++) { ctx.fillText(LETTERS.charAt(i), o + (i + 0.5) * cs, o / 2); ctx.fillText(String(i + 1), o / 2, o + (i + 0.5) * cs); }
    ctx.strokeStyle = c.bd; ctx.lineWidth = 1; ctx.beginPath();
    for (i = 0; i <= N; i++) { ctx.moveTo(o + i * cs, o); ctx.lineTo(o + i * cs, o + N * cs); ctx.moveTo(o, o + i * cs); ctx.lineTo(o + N * cs, o + i * cs); }
    ctx.stroke();
    return o;
  }
  /* Schiff zeichnen: jeder Typ hat ein eigenes Aussehen (Blick von oben, Bug rechts bzw. unten).
     t = Typ (0 Flugzeugträger, 1 Kreuzer, 2 Zerstörer, 3 Schnellboot, 4 U-Boot); ohne Typ nach Länge */
  function shipShape(ctx, cs, o, s, col, t) {
    if (t == null) { t = s.l === 5 ? 0 : s.l === 4 ? 1 : s.l === 2 ? 4 : 2; }
    var L = s.l * cs, T = cs, pad = cs * 0.12, x0 = pad, x1 = L - pad, m = T / 2, dark = "rgba(0,0,0,.28)", light = "rgba(255,255,255,.55)";
    function hull(top, bot, bow, stern) {   // Rumpf von oben: Breite oben/unten, Bugspitze (Länge), Heckrundung
      ctx.beginPath();
      ctx.moveTo(x0 + stern, top); ctx.lineTo(x1 - bow, top);
      if (bow) { ctx.quadraticCurveTo(x1 - bow * 0.35, top, x1, m); ctx.quadraticCurveTo(x1 - bow * 0.35, bot, x1 - bow, bot); } else { ctx.lineTo(x1, top); ctx.lineTo(x1, bot); }
      ctx.lineTo(x0 + stern, bot);
      if (stern) { ctx.quadraticCurveTo(x0, bot, x0, m); ctx.quadraticCurveTo(x0, top, x0 + stern, top); } else { ctx.lineTo(x0, bot); ctx.lineTo(x0, top); }
      ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    }
    function dot(x, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, m, r, 0, Math.PI * 2); ctx.fill(); }
    function box(x, y, wd, ht, c) { ctx.fillStyle = c; ctx.fillRect(x, y, wd, ht); }
    ctx.save();
    if (s.v) { ctx.translate(o + (s.x + 1) * cs, o + s.y * cs); ctx.rotate(Math.PI / 2); } else { ctx.translate(o + s.x * cs, o + s.y * cs); }
    if (t === 0) {            // Flugzeugträger: breites, flaches Deck mit Landebahn und Insel am Rand
      hull(pad * 0.6, T - pad * 0.6, cs * 0.35, 0);
      ctx.strokeStyle = light; ctx.lineWidth = Math.max(1, cs * 0.05); if (ctx.setLineDash) { ctx.setLineDash([cs * 0.22, cs * 0.16]); }
      ctx.beginPath(); ctx.moveTo(x0 + cs * 0.3, m); ctx.lineTo(x1 - cs * 0.6, m); ctx.stroke(); if (ctx.setLineDash) { ctx.setLineDash([]); }
      box(x0 + L * 0.55, pad * 0.6, cs * 0.55, cs * 0.18, dark);
    } else if (t === 1) {     // Kreuzer: großer Rumpf, Aufbau in der Mitte, zwei Geschütztürme
      hull(pad, T - pad, cs * 0.7, cs * 0.25);
      box(x0 + L * 0.36, m - cs * 0.16, L * 0.22, cs * 0.32, dark);
      dot(x0 + cs * 0.55, cs * 0.14, dark); dot(x1 - cs * 1.0, cs * 0.14, dark);
    } else if (t === 2) {     // Zerstörer: schlank, spitzer Bug, eckiges Heck, zwei kleine Türme
      hull(pad * 1.4, T - pad * 1.4, cs * 0.6, 0);
      dot(x0 + cs * 0.45, cs * 0.11, dark); dot(x1 - cs * 0.85, cs * 0.11, dark);
      box(x0 + L * 0.4, m - cs * 0.1, L * 0.16, cs * 0.2, dark);
    } else if (t === 3) {     // Schnellboot: schmal, vorne spitz, kleine Kabine weit hinten
      hull(pad * 1.9, T - pad * 1.9, cs * 1.2, cs * 0.08);
      box(x0 + cs * 0.35, m - cs * 0.11, cs * 0.5, cs * 0.22, dark);
    } else {                  // U-Boot: Zigarrenform mit rundem Turm
      hull(pad * 1.8, T - pad * 1.8, cs * 0.45, cs * 0.45);
      dot(x0 + L * 0.42, cs * 0.16, dark);
    }
    ctx.restore();
  }
  function marks(ctx, cs, o, s, p) {
    var c = C(), i, x, y;
    for (i = 0; i < N * N; i++) {
      if (!s[i]) { continue; }
      x = o + (i % N + 0.5) * cs; y = o + (Math.floor(i / N) + 0.5) * cs;
      if (s[i] === "w") { ctx.fillStyle = c.mu; ctx.beginPath(); ctx.arc(x, y, cs * 0.09, 0, Math.PI * 2); ctx.fill(); }
      else {
        if (s[i] === "v") { ctx.fillStyle = c.err; ctx.globalAlpha = 0.28; ctx.fillRect(x - cs / 2 + 1, y - cs / 2 + 1, cs - 2, cs - 2); ctx.globalAlpha = 1; }
        ctx.strokeStyle = c.err; ctx.lineWidth = Math.max(2, cs * 0.12); ctx.beginPath();
        ctx.moveTo(x - cs * 0.24, y - cs * 0.24); ctx.lineTo(x + cs * 0.24, y + cs * 0.24); ctx.moveTo(x + cs * 0.24, y - cs * 0.24); ctx.lineTo(x - cs * 0.24, y + cs * 0.24); ctx.stroke();
      }
      if (i === lastShot && p === lastShotOn) { ctx.strokeStyle = c.act; ctx.lineWidth = 2; ctx.strokeRect(x - cs / 2 + 2, y - cs / 2 + 2, cs - 4, cs - 4); }
    }
  }
  var lastShotOn = -1;
  function draw() {
    var c = C(), o, k, own = setupFor != null ? setupFor : me, foe = 1 - own, f;
    if (csOwn) {
      o = grid(cOwn, csOwn);
      f = fleet[own] || [];
      for (k = 0; k < f.length; k++) { if (f[k]) { shipShape(cOwn, csOwn, o, f[k], phase === "setup" && sel === k ? c.act : c.mu, k); } }
      if (!fleet[own]) { for (k = 0; k < sunk[own].length; k++) { shipShape(cOwn, csOwn, o, fromCells(sunk[own][k]), c.mu, sunkT[own][k]); } }   // beim Zuschauen
      if (phase !== "setup") { marks(cOwn, csOwn, o, shots[own], own); }
    }
    if (csFoe) {
      o = grid(cFoe, csFoe);
      f = fleet[foe];
      if (f && over) { for (k = 0; k < f.length; k++) { shipShape(cFoe, csFoe, o, f[k], c.bd, k); } }
      for (k = 0; k < sunk[foe].length; k++) { shipShape(cFoe, csFoe, o, fromCells(sunk[foe][k]), c.mu, sunkT[foe][k]); }
      marks(cFoe, csFoe, o, shots[foe], foe);
    }
  }

  /* ---------- Ablauf ---------- */
  function msg(s) { $("#svMsg").textContent = s; }
  function pname(p) {
    if (mode === "local") { return "Spieler " + (p + 1); }
    if (MP.watching()) { return MP.seatName(p); }
    if (mode === "online") { return p === me ? "Du" : MP.names()[p] || "Gegner"; }
    return p === 0 ? "Du" : "Das Gerät";
  }
  function newGame(c) {
    clearTimeout(cpuT);
    fleet = [null, null]; shots = [{}, {}]; sunk = [[], []]; sunkT = [[], []]; ready = [false, false];
    over = false; busy = false; lastShot = -1; lastShotOn = -1; cover = false;
    me = mode === "online" && !MP.watching() ? MP.seat() : 0;       // beim Zuschauen: unten das Feld von Sitz 0
    turn = mode === "online" ? MP.first() : 0;
    if (mode === "cpu") { fleet[1] = randomFleet(); ready[1] = true; }
    if (MP.watching()) { startPlay(); } else { startSetup(me); }
  }
  function startSetup(p) {
    phase = "setup"; setupFor = p; sel = 0; vert = false;
    if (!fleet[p]) { fleet[p] = [null, null, null, null, null]; }
    $("#svSetup").style.display = ""; $("#svFoeWrap").style.display = "none"; $("#svDone").style.display = ""; $("#svNew").parentNode.className = "ctl c2";
    $("#svOwnTitle").textContent = mode === "local" ? "Flotte von Spieler " + (p + 1) : "Deine Flotte";
    setupUi(); size();
    msg(mode === "local" ? "Spieler " + (p + 1) + ": Schiffe setzen (der andere schaut weg)" : "Setze deine Schiffe – oder lass sie zufällig verteilen.");
  }
  function placed() { var f = fleet[setupFor], k, n = 0; for (k = 0; k < f.length; k++) { if (f[k]) { n++; } } return n; }
  function setupUi() {
    var f = fleet[setupFor], h = "", k;
    for (k = 0; k < SHIPS.length; k++) {
      h += '<button type="button" class="btn ' + (sel === k ? "mp-on" : "tonal") + '" data-k="' + k + '"' + (f[k] ? ' style="opacity:.5"' : "") + ">" + TYPES[k] + " (" + SHIPS[k] + ")</button>";
    }
    $("#svShips").innerHTML = h;
    $("#svRot").textContent = vert ? "Senkrecht" : "Waagerecht";
    $("#svDone").disabled = placed() < SHIPS.length;
  }
  function firstFree() { var f = fleet[setupFor], k; for (k = 0; k < f.length; k++) { if (!f[k]) { return k; } } return -1; }
  function setupTap(i) {
    var f = fleet[setupFor], k, x = i % N, y = (i - x) / N, s;
    for (k = 0; k < f.length; k++) { if (f[k] && f[k].c.indexOf(i) >= 0) { vert = f[k].v; f[k] = null; sel = k; setupUi(); draw(); return; } }   // aufnehmen
    if (sel < 0 || f[sel]) { sel = firstFree(); }
    if (sel < 0) { return; }
    s = ship(x, y, SHIPS[sel], vert);
    if (!fits(f, s)) {                                                              // passt nicht: am Rand zurückschieben
      s = ship(vert ? x : Math.min(x, N - SHIPS[sel]), vert ? Math.min(y, N - SHIPS[sel]) : y, SHIPS[sel], vert);
      if (!fits(f, s)) { toast("Hier passt es nicht – Schiffe dürfen sich nicht berühren"); return; }
    }
    f[sel] = s; sel = firstFree(); setupUi(); draw();
  }
  function setupDone() {
    var p = setupFor, f = fleet[p], data = [], k;
    if (placed() < SHIPS.length) { return; }
    if (mode === "online") {
      for (k = 0; k < f.length; k++) { data.push({ x: f[k].x, y: f[k].y, l: f[k].l, v: f[k].v ? 1 : 0 }); }
      $("#svDone").disabled = true;
      MP.setup(data, function (e) { if (e) { toast(e); $("#svDone").disabled = false; } });
      return;
    }
    ready[p] = true;
    if (mode === "local" && !ready[1 - p]) { handover(1 - p, function () { startSetup(1 - p); }); return; }
    if (mode === "local") { $("#svSetup").style.display = "none"; handover(turn, startPlay); return; }   // Gerät an den, der beginnt
    startPlay();
  }
  function startPlay() {
    phase = "play"; setupFor = null; sel = -1;
    if (mode === "local") { me = turn; }
    $("#svSetup").style.display = "none"; $("#svFoeWrap").style.display = ""; $("#svDone").style.display = "none"; $("#svNew").parentNode.className = "ctl c1";
    $("#svOwnTitle").textContent = mode === "local" ? "Flotte von Spieler " + (me + 1) : MP.watching() ? "Feld von " + pname(0) + " – hier schießt " + pname(1) : "Deine Flotte";
    $("#svFoeWrap").getElementsByTagName("p")[0].textContent = MP.watching() ? "Feld von " + pname(1) + " – hier schießt " + pname(0) : "Gegnerisches Feld – hier schießt du";
    size(); status();
    if (mode === "cpu" && turn === 1) { cpuGo(); }
  }
  function status() {
    if (over) { return; }
    if (phase === "setup") { return; }
    if (MP.watching()) { msg(ready[0] && ready[1] ? pname(turn) + " ist dran …" : "Die Schiffe werden noch gesetzt …"); return; }
    if (mode === "online") { msg(MP.myTurn() ? "Du bist dran – schieß aufs gegnerische Feld" : pname(1 - me) + " ist dran …"); return; }
    if (mode === "cpu") { msg(turn === 0 ? "Du bist dran – schieß aufs gegnerische Feld" : "Das Gerät zielt …"); return; }
    msg("Spieler " + (turn + 1) + " ist dran");
  }
  /* gleiches Gerät: Brett verdecken, bis der nächste Spieler bereit ist */
  function handover(p, next) {
    cover = true; $("#svCover").style.display = "";
    $("#svCoverTx").textContent = "Gerät an Spieler " + (p + 1) + " geben";
    $("#svCoverGo").onclick = function () { cover = false; $("#svCover").style.display = "none"; next(); };
  }
  function boom(r) { SND.play(r === "w" ? "platsch" : r === "v" ? "versenkt" : "explosion"); }
  function afterShot(shooter, target, res, i) {
    lastShot = i; lastShotOn = target; boom(res.r);
    if (res.r === "v") { toast((target === me && mode !== "local" ? "Dein " : "") + typeName(res.k, res.z.length) + " versenkt!"); }
    if (lost(target)) { finish(shooter); return; }
    if (res.r === "w") { turn = 1 - shooter; }
    draw(); status();
    if (mode === "cpu" && turn === 1) { cpuGo(); }
    else if (mode === "local" && res.r === "w") {
      busy = true;
      setTimeout(function () { busy = false; handover(turn, function () { me = turn; $("#svOwnTitle").textContent = "Flotte von Spieler " + (me + 1); draw(); status(); }); }, 900);
    }
  }
  function finish(winner) {
    over = true; draw();
    if (!replaying) { setTimeout(function () { SND.end(mode === "local" || winner === me); }, 1300); }   // nach dem Untergang
    if (mode === "cpu") { if (winner === 0) { score.w++; } else { score.l++; } store.set("sv.score", score); stats(); }
    msg(mode === "local" ? "Spieler " + (winner + 1) + " hat gewonnen!" : winner === me ? "Gewonnen – alle Schiffe versenkt!" : mode === "online" ? "Verloren – deine Flotte ist versenkt." : "Das Gerät hat gewonnen.");
    $("#svNew").disabled = mode === "online";
  }
  function cpuGo() {
    busy = true; clearTimeout(cpuT);
    cpuT = setTimeout(function () {
      busy = false;
      if (over || mode !== "cpu" || turn !== 1) { return; }
      var i = cpuShot();
      afterShot(1, 0, resolve(0, i), i);
    }, 650);
  }
  function shoot(i) {
    var foe = 1 - me;
    if (over || busy || cover || phase !== "play" || shots[foe][i]) { return; }
    if (mode === "online") {
      if (!MP.myTurn()) { return; }
      busy = true; MP.send({ s: i }); return;           // Ergebnis kommt vom Server (own)
    }
    if (turn !== me) { return; }
    afterShot(me, foe, resolve(foe, i), i);
  }
  /* Online: Ergebnis eines Schusses (eigener oder gegnerischer) eintragen */
  function onlineShot(p, d) {
    var target = 1 - p;
    if (!d || d.s == null || shots[target][d.s] === "h" || shots[target][d.s] === "v") { return; }
    if (d.r === "v") { shots[target][d.s] = "h"; surround(target, d.z, d.k); } else { shots[target][d.s] = d.r; }
    lastShot = d.s; lastShotOn = target;
    if (!replaying) { boom(d.r); liveShot = true; }
    if (d.r === "w") { turn = 1 - p; }
    if (d.r === "v" && !replaying) { toast((MP.watching() ? pname(p) + " versenkt: " + typeName(d.k, d.z.length) : (target === me ? "Dein " : "") + typeName(d.k, d.z.length) + " versenkt!")); }
  }
  var replaying = false, liveShot = false;   // liveShot: in dieser Sitzung wurde geschossen (Ton am Ende nur dann)
  function stats() {
    $("#svStat").textContent = mode === "cpu" ? "Gegen das Gerät: " + score.w + " Siege, " + score.l + " Niederlagen" : "";
  }

  /* ---------- Bedienung ---------- */
  function cellAt(cv, cs, e) {
    var rc = cv.getBoundingClientRect(), o = cs * 0.7, x = Math.floor((e.clientX - rc.left - o) / cs), y = Math.floor((e.clientY - rc.top - o) / cs);
    return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x;
  }
  cvFoe.onclick = function (e) { var i = cellAt(cvFoe, csFoe, e); if (i >= 0) { shoot(i); } };
  cvOwn.onclick = function (e) { var i = cellAt(cvOwn, csOwn, e); if (i >= 0 && phase === "setup" && !(mode === "online" && ready[me])) { setupTap(i); } };
  $("#svShips").onclick = function (e) {
    var b = e.target || e.srcElement; while (b && b.getAttribute && !b.getAttribute("data-k")) { b = b.parentNode; }
    if (b && b.getAttribute) { sel = +b.getAttribute("data-k"); if (fleet[setupFor][sel]) { vert = fleet[setupFor][sel].v; fleet[setupFor][sel] = null; } setupUi(); draw(); }
  };
  $("#svRot").onclick = function () {
    var f = fleet[setupFor], s;
    vert = !vert;
    if (sel >= 0 && f[sel]) { s = ship(f[sel].x, f[sel].y, f[sel].l, vert); if (fits(f, s, f[sel])) { f[sel] = s; } }
    setupUi(); draw();
  };
  $("#svRand").onclick = function () { fleet[setupFor] = randomFleet(); sel = -1; setupUi(); draw(); };
  $("#svClear").onclick = function () { fleet[setupFor] = [null, null, null, null, null]; sel = 0; setupUi(); draw(); };
  $("#svDone").onclick = setupDone;
  $("#svNew").onclick = function () { if (mode !== "online") { newGame(); } };
  w.addEventListener("resize", function () { size(); }, false);
  if (w.UI && w.UI.css) { w.UI.css(function () { setTimeout(draw, 0); return ""; }); }   // Design-/Farbwechsel -> neu zeichnen

  MP.init({
    game: "schiffe", title: "Schiffe versenken", el: $("#mp"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    start: function (c) {
      var k;
      mode = c.mode; level = c.level || level;
      $("#svNew").disabled = mode === "online";
      stats(); newGame();
      if (mode === "online" && c.moves && c.moves.length) {
        replaying = true;
        for (k = 0; k < c.moves.length; k++) { onlineShot(c.moves[k].p, c.moves[k].d); }
        replaying = false;
      }
    },
    state: function (st) {
      var k, j;
      if (mode !== "online") { return; }
      ready = [!!st.ready[0], !!st.ready[1]];
      turn = st.turn;
      if (st.fleet && (!fleet[me] || !fleet[me][0] || phase === "setup")) {
        var f = [];
        for (k = 0; k < st.fleet.length; k++) { f.push(fromCells(st.fleet[k])); }
        fleet[me] = f;
      }
      if (st.foe && !fleet[1 - me]) { var g = []; for (j = 0; j < st.foe.length; j++) { g.push(fromCells(st.foe[j])); } fleet[1 - me] = g; }
      if (st.fleets) {
        for (k = 0; k < 2; k++) {
          if (!st.fleets[k] || fleet[k]) { continue; }
          fleet[k] = []; for (j = 0; j < st.fleets[k].length; j++) { fleet[k].push(fromCells(st.fleets[k][j])); }
        }
      }
      if (st.status === "done" && !over && MP.watching()) {
        over = true;
        if (liveShot && st.result !== "") { setTimeout(function () { SND.end(null); }, 1300); }
        msg(st.result === "0" || st.result === "1" ? pname(+st.result) + " gewinnt" : "Spiel beendet");
      } else if (st.status === "done" && !over) {
        over = true;
        if (liveShot && st.result !== "") { setTimeout(function () { SND.end(st.result === String(me)); }, 1300); }
        msg(st.result === String(me) ? "Gewonnen – alle Schiffe versenkt!" : st.result === String(1 - me) ? (lost(me) ? "Verloren – deine Flotte ist versenkt." : "Verloren") : "Spiel beendet");
      }
      if (phase === "setup" && ready[me] && ready[1 - me]) { startPlay(); }
      else if (phase === "setup" && ready[me]) { $("#svSetup").style.display = "none"; $("#svDone").style.display = "none"; $("#svNew").parentNode.className = "ctl c1"; msg("Warte, bis " + (MP.names()[1 - me] || "der Gegner") + " die Schiffe gesetzt hat …"); draw(); }
      else { status(); draw(); }
    },
    own: function (dd) { busy = false; onlineShot(me, dd); draw(); status(); },
    remote: function (dd, p) { onlineShot(MP.watching() ? p : 1 - me, dd); draw(); status(); }
  });
})(window, document);
