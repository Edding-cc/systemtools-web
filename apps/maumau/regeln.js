/* edding – Mau-Mau: Regeln und Bots für das Spiel ohne Internet. Reines ES5, braucht nichts von außen.
   Identische Kopie in systemtools-web und WP-web.apps (apps/maumau/regeln.js).

   Dieselben Regeln stehen auf dem Server in api/_maumauregeln.php (dort ist auch der Spielstand s beschrieben). Beide immer zusammen ändern;
   tests/mau_regeln.js in der Werkstatt vergleicht sie Zug für Zug.

     MAU.neu([{pid, name, bot}], cfg)        neues Spiel, erste Runde ist gegeben
     MAU.geben(s, cfg)                       nächste Runde
     MAU.zug(s, cfg, i, art, karte, wunsch)  leg | zieh | weiter | mau; null oder der Grund, warum es nicht geht
     MAU.botZug(s, cfg, i, leicht)           Bot i macht seinen Zug
     MAU.legbar(s, cfg, i)                   Karten, die i jetzt legen darf */
(function (w) {
  "use strict";
  var PUNKTE = [7, 8, 9, 10, 20, 3, 4, 11], WIRKT = ["sieben", "acht", "neun", "", "bube", "", "", "ass"];
  function farbe(k) { return Math.floor(k / 8); }
  function wert(k) { return k % 8; }
  function zufall(n) { return Math.floor(Math.random() * n); }
  function mischen(a) { var i, j, t; for (i = a.length - 1; i > 0; i--) { j = zufall(i + 1); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function blaetter(n, cfg) { return n >= 5 || n * cfg.karten > (cfg.bis ? 12 : 21) ? 2 : 1; }
  function wirkt(cfg, k) { var x = WIRKT[wert(k)]; return !!(x && cfg[x]); }
  function oben(s) { return s.ab[s.ab.length - 1]; }
  function ev(s, t, i, x) {
    var e = { id: ++s.evn, t: t, i: i }, k;
    for (k in x) { if (x.hasOwnProperty(k)) { e[k] = x[k]; } }
    s.ev.push(e); if (s.ev.length > 30) { s.ev.shift(); }
  }

  function neu(p, cfg) {
    var s = {
      p: p.map(function (x) { return { pid: x.pid, name: x.name, bot: x.bot, h: [], sum: 0, plus: 0, mau: false, muss: false, fehlt: -1, platz: 0 }; }),
      zieh: [], ab: [], farbe: -1, straf: 0, dran: 0, dir: 1, gez: -1, zug: 0, akt: 0, stau: 0, neu: 0, r: 0, erster: zufall(p.length), sieg: -1, phase: "spiel", ev: [], evn: 0
    };
    geben(s, cfg);
    return s;
  }
  function geben(s, cfg) {
    var n = s.p.length, d = [], b, k;
    for (b = blaetter(n, cfg); b > 0; b--) { for (k = 0; k < 32; k++) { d.push(k); } }
    mischen(d);
    s.p.forEach(function (p) { p.h = d.splice(-cfg.karten, cfg.karten); p.plus = 0; p.mau = p.muss = false; p.fehlt = -1; });
    k = d.length - 1;
    while (k > 0 && wirkt(cfg, d[k])) { k--; }
    s.ab = d.splice(k, 1);
    s.zieh = d; s.farbe = s.gez = s.sieg = -1; s.straf = s.stau = s.neu = 0; s.dir = 1; s.phase = "spiel";
    if (s.r) { s.erster = (s.erster + 1) % n; }
    s.dran = s.erster; s.r++; s.zug++; s.akt++;
    ev(s, "geben", s.dran);
  }

  function passt(s, cfg, i, k) {
    var o = oben(s), v = wert(k);
    if (s.gez >= 0 && k !== s.gez) { return false; }
    if (s.straf > 0) { return v === 0; }
    if (cfg.bube && v === 4) { return wert(o) !== 4 && !(cfg.letzter && s.p[i].h.length === 1); }
    if (s.farbe >= 0) { return farbe(k) === s.farbe; }
    return farbe(k) === farbe(o) || v === wert(o);
  }
  function legbar(s, cfg, i) { return s.p[i].h.filter(function (k, x, h) { return h.indexOf(k) === x && passt(s, cfg, i, k); }); }

  function nimm(s) {
    var o;
    if (!s.zieh.length) {
      if (s.ab.length < 2) { return null; }
      o = s.ab.pop(); s.zieh = mischen(s.ab); s.ab = [o]; s.neu++;
      ev(s, "misch", -1);
    }
    return s.zieh.pop();
  }
  function ziehe(s, i, n) {
    var c = 0, k;
    while (c < n && (k = nimm(s)) !== null) { s.p[i].h.push(k); c++; }
    if (c) { s.p[i].mau = s.p[i].muss = false; }
    return c;
  }
  function weiter(s, i, n) {
    var c = s.p.length, d = s.dir;
    s.p.forEach(function (p, j) { if (j !== i && p.muss) { p.muss = false; ev(s, "vergessen", j, { n: ziehe(s, j, 2) }); } });
    if (s.p[i].h.length > 1) { s.p[i].mau = false; }
    if (n === 2) { ev(s, "aus", (i + d + c) % c); }
    s.dran = ((i + d * n) % c + c) % c;
    s.gez = -1; s.zug++;
  }
  function plaetze(s) {
    s.p.forEach(function (p) { p.platz = 1 + s.p.filter(function (x) { return x.sum < p.sum; }).length; });
  }
  function rundeEnde(s, cfg, sieg) {
    s.p.forEach(function (p) { p.plus = p.h.reduce(function (a, k) { return a + PUNKTE[wert(k)]; }, 0); p.sum += p.plus; p.muss = false; });
    s.sieg = sieg; s.gez = -1; s.phase = s.r >= cfg.runden ? "ende" : "stand";
    if (s.phase === "ende") { plaetze(s); }
    ev(s, "runde", sieg);
  }

  function zug(s, cfg, i, a, k, f) {
    var p = s.p[i], n = p.h.length, v, z, c, o, ok, wunsch;
    if (s.phase !== "spiel") { return "Die Runde ist vorbei."; }
    if (a === "mau") {
      if (!cfg.mau || p.mau || !(p.muss || (s.dran === i && n === 2))) { return "„Mau“ passt gerade nicht."; }
      p.mau = true; p.muss = false; ev(s, "mau", i);
      return null;
    }
    if (s.dran !== i) { return "Du bist nicht dran."; }
    if (a === "weiter") {
      if (s.gez < 0) { return "Leg eine Karte oder zieh eine."; }
      s.akt++; weiter(s, i, 1);
      return null;
    }
    if (a === "zieh") {
      if (s.gez >= 0) { return "Du hast schon gezogen."; }
      s.akt++;
      if (s.straf > 0) {
        c = ziehe(s, i, s.straf); s.straf = 0;
        ev(s, "straf", i, { n: c });
        if (s.neu > 30) { rundeEnde(s, cfg, -1); }
        else if (!cfg.weiter) { weiter(s, i, 1); }
        return null;
      }
      o = oben(s); c = 0; ok = false;
      do {
        if (!ziehe(s, i, 1)) { break; }
        c++; k = p.h[p.h.length - 1]; ok = passt(s, cfg, i, k);
      } while (cfg.bis && !ok);
      p.fehlt = s.farbe >= 0 ? s.farbe : farbe(o);
      ev(s, "zieh", i, { n: c });
      s.stau = c ? 0 : s.stau + 1;
      if (s.stau >= s.p.length || s.neu > 30) { rundeEnde(s, cfg, -1); }   // fast alle Karten sind auf den Händen, so würde es nie enden
      else if (ok) { s.gez = k; }
      else { weiter(s, i, 1); }
      return null;
    }
    v = wert(k); z = p.h.indexOf(k);
    if (z < 0) { return "Diese Karte hast du nicht."; }
    if (!passt(s, cfg, i, k)) { return "Diese Karte passt nicht."; }
    wunsch = cfg.bube && v === 4 && n > 1;
    if (wunsch && !(f >= 0 && f <= 3)) { return "Wünsch dir eine Farbe."; }
    p.h.splice(z, 1); n--;
    s.ab.push(k); s.farbe = wunsch ? f : -1; s.gez = -1; s.stau = 0; s.akt++;
    if ((wunsch ? f : farbe(k)) === p.fehlt) { p.fehlt = -1; }
    ev(s, "leg", i, { k: k, f: s.farbe });
    if (cfg.sieben && v === 0) { s.straf += 2; }
    if (cfg.neun && v === 2) { s.dir = -s.dir; }
    if (n === 0) {
      if (!p.muss) { rundeEnde(s, cfg, i); return null; }
      p.muss = false;                                               // letzte Karte ohne „Mau“: das zählt nicht
      ev(s, "vergessen", i, { n: ziehe(s, i, 2) });
      if (!p.h.length) { rundeEnde(s, cfg, i); return null; }
    } else if (n === 1 && cfg.mau && !p.mau) { p.muss = true; }
    if (cfg.ass && v === 7) { s.zug++; }                            // noch einmal
    else { weiter(s, i, cfg.acht && v === 1 ? 2 : 1); }
    return null;
  }

  /* ---------- Bots: nutzen nur, was auch ein Mensch an ihrer Stelle sieht (siehe _maumauregeln.php) ---------- */
  function wunschFarbe(s, i, k, leicht) {
    var h = s.p[i].h.slice(), c = s.p.length, z = [0, 0, 0, 0], o = [], x, nn, best = 0;
    h.splice(h.indexOf(k), 1);
    h.forEach(function (y) { if (wert(y) !== 4) { z[farbe(y)] += 10; } });
    if (leicht) { for (x = 0; x < 4; x++) { if (z[x]) { o.push(x); } } return o.length ? o[zufall(o.length)] : zufall(4); }
    nn = s.p[((i + s.dir) % c + c) % c];
    if (nn.fehlt >= 0 && z[nn.fehlt]) { z[nn.fehlt] += nn.h.length < 3 ? 25 : 8; }   // der Nächste hatte diese Farbe zuletzt nicht
    for (x = 0; x < 4; x++) { z[x] += zufall(6); if (z[x] > z[best]) { best = x; } }
    return best;
  }
  function wieGut(s, cfg, i, k) {
    var v = wert(k), f = farbe(k), rest = s.p[i].h.slice(), c = s.p.length, wenig = 99, nach, vor, nn, folgt = 0, x;
    rest.splice(rest.indexOf(k), 1);
    if (!rest.length) { return 1000; }
    s.p.forEach(function (p, j) { if (j !== i) { wenig = Math.min(wenig, p.h.length); } });
    nach = s.p[((i + s.dir) % c + c) % c]; vor = s.p[((i - s.dir) % c + c) % c].h.length; nn = nach.h.length;
    rest.forEach(function (y) { if (farbe(y) === f) { folgt++; } else if (wert(y) === v) { folgt += 0.5; } });
    x = PUNKTE[v] * (wenig < 3 ? 0.8 : 0.25) + Math.min(3, folgt) * 2;
    if (nach.fehlt === f) { x += nn < 3 ? 6 : 2; }
    if (cfg.bube && v === 4) { x += wenig < 3 || rest.length < 2 ? 0 : -14; }
    if (cfg.sieben && v === 0) { x += nn < 3 ? 12 : 2; }
    if (cfg.acht && v === 1) { x += nn < 3 ? 9 : c === 2 ? 3 : 1; }
    if (cfg.neun && v === 2 && c > 2) { x += nn < 3 && vor > nn ? 8 : nn > vor && vor < 3 ? -8 : 0; }
    if (cfg.ass && v === 7) { x += folgt >= 1 ? 5 : -6; }
    return x;
  }
  function bot(s, cfg, i, leicht) {
    var leg = legbar(s, cfg, i), k, best = -1e9;
    if (!leg.length) { return [s.gez >= 0 ? "weiter" : "zieh", -1, -1]; }
    k = leg[zufall(leg.length)];
    if (!leicht) { leg.forEach(function (y) { var x = wieGut(s, cfg, i, y) + Math.random(); if (x > best) { best = x; k = y; } }); }
    return ["leg", k, cfg.bube && wert(k) === 4 ? wunschFarbe(s, i, k, leicht) : -1];
  }
  function botZug(s, cfg, i, leicht) {
    var z = bot(s, cfg, i, leicht);
    if (z[0] === "leg" && cfg.mau && s.p[i].h.length === 2 && !(leicht && zufall(4) === 0)) { zug(s, cfg, i, "mau"); }
    zug(s, cfg, i, z[0], z[1], z[2]);
  }

  w.MAU = { neu: neu, geben: geben, zug: zug, legbar: legbar, bot: bot, botZug: botZug, farbe: farbe, wert: wert, blaetter: blaetter, wirkt: wirkt, PUNKTE: PUNKTE,
    FARBEN: ["Kreuz", "Pik", "Herz", "Karo"], WERTE: ["7", "8", "9", "10", "Bube", "Dame", "König", "Ass"] };
})(typeof window === "undefined" ? this : window);
