/* edding – Bluescreen: Üben allein, ohne Server und ohne Internet. UEBUNG(trojaner, name, farbe) liefert eine Funktion, die dieselben
   Anfragen beantwortet wie api/bluescreen.php (a=s, a=act), nur mit fünf Statisten, die von Aufgabe zu Aufgabe laufen.
   Eine Besprechung gibt es hier nicht. Reines ES5, identische Kopie in systemtools-web und WP-web.apps. */
var UEBUNG = function (tro, name, farbe) {
  "use strict";
  var K = KARTE, TEMPO = 3.4, t0 = +new Date(), jetzt = t0, i, k, P = [], ev = [], evn = 0, ver = 1, sab = null, tuer = null, sabAb = 0, tuerAb = 0, naechste = tro ? 0 : t0 + 35000, runde = 0, ende = null, leichen = [];
  var ich = { jn: 1, x: 23, y: 7.6, duct: null, ok: [], cool: 0 }, todo = [], NAMEN = ["Pixel", "Byte", "Modem", "Tux", "Chip"], hinweis = "", log = [];
  for (i = 0; i < K.AUFGABE.length; i++) { todo.push(K.AUFGABE[i].id); }
  for (i = 0, k = 0; i < 5; i++, k++) { if (k === farbe) { k++; } P.push({ name: NAMEN[i], col: k, x: K.platz(i + 1, 6).x, y: K.platz(i + 1, 6).y, weg: [], pause: 500 + i * 600, s: [], tot: false, naechste: 0 }); }
  if (tro) { sabAb = t0 + 5000; tuerAb = t0 + 5000; ich.cool = t0 + 8000; }
  function nah(o, r) { var x = ich.x - o[0], y = ich.y - o[1]; return x * x + y * y < r * r; }
  function gehen(p, dt) {
    var z, dx, dy, l, a, w = TEMPO * dt / 1000;
    if (p.pause > 0) { p.pause -= dt; return; }
    if (!p.weg.length) { a = K.AUFGABE[Math.floor(Math.random() * 6)]; p.weg = K.weg(p.x, p.y, a.x, a.y); p.pause = 1500 + Math.random() * 4000; return; }
    while (w > 0 && p.weg.length) { z = p.weg[0]; if (!K.boden(z[0], z[1])) { return; } dx = z[0] - p.x; dy = z[1] - p.y; l = Math.sqrt(dx * dx + dy * dy); if (l <= w) { p.x = z[0]; p.y = z[1]; w -= l; p.weg.shift(); } else { p.x += dx / l * w; p.y += dy / l * w; w = 0; } }
  }
  function weiter() {
    var n = +new Date(), dt, j; if (n - jetzt > 2000) { jetzt = n - 2000; }
    while (jetzt < n) {
      dt = Math.min(50, n - jetzt); jetzt += dt;
      for (j = 0; j < P.length; j++) { if (!P[j].tot) { gehen(P[j], dt); if (jetzt >= P[j].naechste) { P[j].naechste = jetzt + 250; P[j].s.push([jetzt, P[j].x, P[j].y, 0]); if (P[j].s.length > 4) { P[j].s.shift(); } } } }
    }
    if (tuer && n >= tuer.bis) { tuer = null; ver++; }
    if (sab && sab.art === "kuehlung" && n >= sab.bis) { if (tro) { schluss("trojaner", "Das Rechenzentrum ist überhitzt."); } else { sab.bis = n + 45000; sagen("In einer echten Runde hätten jetzt die Trojaner gewonnen."); } }
    if (!tro && !sab && naechste && n >= naechste) { sabotage(runde++ % 2 ? "kuehlung" : "licht"); }
  }
  function sagen(t) { hinweis = t; }
  function sabotage(art) { sab = { art: art, ok: [], bis: art === "kuehlung" ? +new Date() + 45000 : 0 }; ver++; }
  function schluss(win, grund) { ende = { win: win, grund: grund }; sab = tuer = null; ich.duct = null; ver++; }
  function klappe(n) { ev.push([++evn, n]); }
  function act(p) {
    var op = p.op, n = +p.k, t = +new Date(), j, o;
    if (op === "aufgabe" && !tro && ich.ok.indexOf(n) < 0) { ich.ok.push(n); ver++; if (ich.ok.length === todo.length) { schluss("programme", "Alle Aufgaben sind erledigt."); } }
    if (op === "reparatur" && sab && sab.art === p.art) { if (sab.ok.indexOf(n) < 0) { sab.ok.push(n); } if (sab.ok.length >= K.REP[p.art].length) { sab = null; sabAb = t + 10000; naechste = t + 40000; } ver++; }
    if (op === "knopf") { return "In einer echten Runde treffen sich jetzt alle zur Besprechung."; }
    if (op === "melden") { for (j = 0; j < leichen.length; j++) { if (leichen[j][0] === n) { leichen.splice(j, 1); } } ver++; return "Gemeldet. In einer echten Runde treffen sich jetzt alle zur Besprechung."; }
    if (!tro) { return ""; }
    if (op === "absturz") {
      o = P[n - 1]; if (!o || o.tot || t < ich.cool - 300 || ich.duct !== null) { return "Du musst noch warten."; }
      for (j = 0; j < o.s.length && !nah([o.s[j][1], o.s[j][2]], 2.1); j++) {} if (j === o.s.length) { return "Knapp daneben."; }
      o.tot = true; leichen.push([n, o.x, o.y, t]); ich.x = o.x; ich.y = o.y; ich.jn++; ich.cool = t + 8000; ver++;
      for (j = 0; j < P.length && P[j].tot; j++) {} if (j === P.length) { schluss("trojaner", "Alle Statisten sind abgestürzt. In einer echten Runde wehren sie sich."); }
    }
    if (op === "schacht") {
      if (n === -1) { klappe(ich.duct); ich.duct = null; } else { if (ich.duct === null) { if (!nah(K.SCHACHT[n], 1.9)) { return "Du bist zu weit weg."; } klappe(n); } ich.duct = n; ich.x = K.SCHACHT[n][0]; ich.y = K.SCHACHT[n][1]; }
      ich.jn++; ver++;
    }
    if (op === "sabotage") {
      if (p.art === "tuer") { if (tuer || t < tuerAb) { return "Die Türen brauchen noch einen Moment."; } tuer = { raum: p.raum, bis: t + 12000 }; tuerAb = t + 20000; ver++; }
      else { if (sab || t < sabAb) { return "Die nächste Sabotage braucht noch einen Moment."; } sabotage(p.art); }
    }
    return "";
  }
  function sicht(p) {
    var t = +new Date(), pl = [{ pid: 0, name: name, col: farbe, tot: false, tro: tro, wie: "" }], pos = [], j, v;
    for (j = 0; j < P.length; j++) { pl.push({ pid: -1 - j, name: P[j].name, col: P[j].col, tot: false, tro: false, wie: "" }); if (!P[j].tot && P[j].s.length) { pos.push([j + 1, P[j].s.slice(-3)]); } }
    v = { uebung: true, code: "", ver: ver, status: ende ? "done" : "running", now: t, cfg: { mode: "tisch", cool: 8, tasks: 6 }, host: true, my: 0, hostName: name, write: "", read: [], blk: [], phase: ende ? "ende" : "lauf", left: null, p: pl, stand: [ich.ok.length, 6], log: log, imps: 1,
      me: { i: 0, tro: tro, tot: false, wie: "", jn: ich.jn, todo: todo, ok: ich.ok.slice(), knopf: 1, duct: ich.duct, cool: Math.max(0, (ich.cool - t) / 1000), sabAb: Math.max(0, Math.ceil((sabAb - t) / 1000)), tuerAb: Math.max(0, Math.ceil((tuerAb - t) / 1000)) }, pos: pos, leichen: leichen.slice(), e: evn };
    if (+p.jn !== ich.jn) { v.me.x = ich.x; v.me.y = ich.y; }
    if (sab) { v.sab = { art: sab.art, ok: sab.ok.slice(), left: sab.bis ? Math.max(0, Math.ceil((sab.bis - t) / 1000)) : null }; }
    if (tuer) { v.tuer = tuer.raum; }
    if (ende) { v.win = ende.win; v.grund = ende.grund; }
    if (hinweis) { v.hinweis = hinweis; hinweis = ""; }
    for (j = 0; j < ev.length; j++) { if (ev[j][0] > +(p.e || 0)) { (v.ev = v.ev || []).push(ev[j][1]); } }
    return v;
  }
  return function (p, cb) {
    var f = ""; if (p.x !== undefined && +p.jn === ich.jn && ich.duct === null) { ich.x = +p.x; ich.y = +p.y; }
    if (!ende) { weiter(); if (p.a === "act") { f = act(p); } }
    setTimeout(function () { if (f) { cb(f, null, 409); } else { cb(null, sicht(p), 200); } }, 15);
  };
};
