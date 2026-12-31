/* edding – Lügenbecher: Regeln und Bots für das Spiel ohne Internet. Reines ES5, braucht nichts von außen.
   Identische Kopie in systemtools-web und WP-web.apps (apps/luegenbecher/regeln.js).

   Dieselben Regeln stehen auf dem Server in api/_luegenbecherregeln.php (dort ist auch der Spielstand s beschrieben). Beide immer zusammen ändern;
   tests/lue_regeln.js in der Werkstatt vergleicht sie Zug für Zug.

     LUE.neu([{pid, name, bot}], cfg)       neues Spiel, die erste Runde ist gewürfelt
     LUE.geben(s)                           nächste Runde: alle würfeln neu
     LUE.zug(s, cfg, i, art, anzahl, zahl)  sag | zweifel | genau; null oder der Grund, warum es nicht geht
     LUE.geht(s, cfg, anzahl, zahl)         ist diese Ansage erlaubt? (s braucht nur ansage und p[].n)
     LUE.botZug(s, cfg, i, leicht)          Bot i macht seinen Zug
     LUE.schnell(s, cfg, leicht)            den Rest gleich ausspielen */
(function (w) {
  "use strict";
  var RUNDEN = 300;   // „Genau!“ bringt Würfel zurück; damit trotzdem kein Spiel ewig läuft
  function zufall(n) { return Math.floor(Math.random() * n); }
  function ev(s, t, i, x) {
    var e = { id: ++s.evn, t: t, i: i }, k;
    for (k in x) { if (x.hasOwnProperty(k)) { e[k] = x[k]; } }
    s.ev.push(e); if (s.ev.length > 30) { s.ev.shift(); }
  }
  function wuerfel(leute, cfg) { return cfg.wuerfel || (leute >= 6 ? 3 : 5); }
  function alle(s) { return s.p.reduce(function (a, p) { return a + p.n; }, 0); }
  function dabei(s) { return s.p.filter(function (p) { return p.n > 0; }).length; }
  function zaehlt(cfg, x, z) { return x === z || (cfg.joker && x === 1); }
  function treffer(cfg, wurf, z) { return wurf.filter(function (x) { return zaehlt(cfg, x, z); }).length; }

  function neu(p, cfg) {
    var n = wuerfel(p.length, cfg), s = {
      p: p.map(function (x) { return { pid: x.pid, name: x.name, bot: x.bot, n: n, w: [], sagt: null, platz: 0 }; }),
      start: n, ansage: null, auf: null, dran: 0, erster: zufall(p.length), zug: 0, akt: 0, r: 0, phase: "spiel", ev: [], evn: 0
    };
    geben(s);
    return s;
  }
  function geben(s) {
    s.p.forEach(function (p) {
      p.w = []; p.sagt = null;
      while (p.w.length < p.n) { p.w.push(1 + zufall(6)); }
      p.w.sort();
    });
    s.ansage = s.auf = null; s.phase = "spiel"; s.dran = s.erster; s.r++; s.zug++; s.akt++;
    ev(s, "wurf", s.dran);
  }
  function nach(s, i) {
    var c = s.p.length, k;
    for (k = 1; k <= c; k++) { if (s.p[(i + k) % c].n > 0) { return (i + k) % c; } }
    return i;
  }
  function geht(s, cfg, n, z) {
    var a = s.ansage;
    if (z < (cfg.joker ? 2 : 1) || z > 6 || n < 1 || n > alle(s)) { return false; }
    return !a || n > a.n || (n === a.n && z > a.z);
  }

  function zug(s, cfg, i, a, n, z) {
    var x = s.ansage, p = s.p[i], da = 0, ab, plus = 0, opfer, weg, noch, e;
    if (s.phase !== "spiel") { return "Die Becher sind schon offen."; }
    if (s.dran !== i) { return "Du bist nicht dran."; }
    if (a === "sag") {
      if (!geht(s, cfg, n, z)) { return x ? "Du musst höher ansagen." : "Diese Ansage geht nicht."; }
      s.ansage = { n: n, z: z, i: i }; p.sagt = [n, z];
      ev(s, "sag", i, { n: n, z: z });
      s.dran = nach(s, i); s.zug++; s.akt++;
      return null;
    }
    if (a !== "zweifel" && !(a === "genau" && cfg.genau)) { return "Unbekannter Zug"; }
    if (!x) { return "Noch hat niemand etwas angesagt."; }
    s.p.forEach(function (y) { da += treffer(cfg, y.w, x.z); });
    ab = da - x.n;                                                 // unter 0 = zu hoch angesagt
    if (a === "genau") {
      opfer = ab === 0 ? -1 : i; weg = ab === 0 ? 0 : 1;
      if (ab === 0 && p.n < s.start) { plus = 1; p.n++; }
    } else {
      opfer = ab < 0 ? x.i : i;
      weg = Math.min(s.p[opfer].n, cfg.abstand ? Math.max(1, Math.abs(ab)) : 1);
    }
    noch = dabei(s);
    if (opfer >= 0) {
      s.p[opfer].n -= weg;
      if (!s.p[opfer].n) { s.p[opfer].platz = noch--; }
    }
    s.auf = { art: a, i: i, von: x.i, n: x.n, z: x.z, da: da, opfer: opfer, weg: weg, plus: plus };
    s.akt++; s.zug++; s.phase = "auf";
    e = opfer >= 0 ? opfer : i;                                    // wer verloren hat, beginnt; ist er draußen, der Nächste
    s.erster = s.p[e].n > 0 ? e : nach(s, e);
    ev(s, a, i, { n: x.n, z: x.z, da: da, opfer: opfer, weg: weg, plus: plus });
    if (opfer >= 0 && !s.p[opfer].n) { ev(s, "raus", opfer); }
    if (noch < 2 || s.r >= RUNDEN) { ende(s); }
    return null;
  }
  function ende(s) {
    var da = s.p.filter(function (p) { return p.n > 0; });
    da.forEach(function (p) { p.platz = 1 + da.filter(function (x) { return x.n > p.n; }).length; });
    s.phase = "ende";
    ev(s, "ende", -1);
  }
  function schnell(s, cfg, leicht) {
    var k;
    for (k = 0; k < 20000 && s.phase !== "ende"; k++) { if (s.phase === "auf") { geben(s); } else { botZug(s, cfg, s.dran, leicht); } }
  }

  /* ---------- Bots: nutzen nur den eigenen Wurf, die Ansagen und die Würfelzahlen (siehe _luegenbecherregeln.php) ---------- */
  function verteilung(s, cfg, i, z, merkt) {
    var v = [1], p0 = cfg.joker && z > 1 ? 1 / 3 : 1 / 6;
    s.p.forEach(function (q, j) {
      var p, k, n, c;
      if (j === i || !q.n) { return; }
      p = merkt && q.sagt ? (q.sagt[1] === z ? p0 * 1.35 : p0 * 0.93) : p0;
      for (k = 0; k < q.n; k++) {
        n = [0];
        for (c = 0; c < v.length; c++) { n[c] += v[c] * (1 - p); n[c + 1] = v[c] * p; }
        v = n;
      }
    });
    return v;
  }
  function chance(s, cfg, i, n, z, merkt) {
    var fehlt = n - treffer(cfg, s.p[i].w, z);
    return verteilung(s, cfg, i, z, merkt).reduce(function (a, p, k) { return k >= fehlt ? a + p : a; }, 0);
  }
  function glaubhaft(s, cfg, n, z) {
    var p = cfg.joker && z > 1 ? 1 / 3 : 1 / 6, g = alle(s), x = 0, b = Math.pow(1 - p, g), k;
    for (k = 0; k <= g; k++) { if (k >= n) { x += b; } b *= (g - k) / (k + 1) * p / (1 - p); }
    return x;
  }
  function bot(s, cfg, i, leicht) {
    var a = s.ansage, wahl = [], n, z, von, max = -1, zugNeu = ["zweifel", 0, 0], wahr, x;
    function wuerze(m) { return Math.random() * m; }
    von = a ? a.n : Math.max(1, Math.floor(alle(s) * (cfg.joker ? 1 / 3 : 1 / 6)) - 1);
    for (n = von; n <= von + 2; n++) { for (z = cfg.joker ? 2 : 1; z <= 6; z++) { if (geht(s, cfg, n, z)) { wahl.push([n, z]); } } }
    if (!wahl.length) { return zugNeu; }
    if (leicht) {
      if (a && chance(s, cfg, i, a.n, a.z, false) < 0.1 + wuerze(0.45)) { return zugNeu; }
      x = wahl.filter(function (y) { return y[0] <= von + 1; });
      (x.length ? x : wahl).forEach(function (y) {
        var g = treffer(cfg, s.p[i].w, y[1]) - (y[0] - von) * 0.8 + wuerze(2);
        if (g > max) { max = g; zugNeu = ["sag", y[0], y[1]]; }
      });
      return zugNeu;
    }
    if (a) {
      wahr = chance(s, cfg, i, a.n, a.z, true);
      max = 1 - wahr + wuerze(0.05);
      if (cfg.genau) {
        x = (wahr - chance(s, cfg, i, a.n + 1, a.z, true)) * (s.p[i].n < s.start ? 1.6 : 1) + wuerze(0.05);
        if (x > max) { max = x; zugNeu = ["genau", 0, 0]; }
      }
    }
    wahl.forEach(function (y) {
      var q = Math.max(0.04, Math.min(0.96, (0.8 - glaubhaft(s, cfg, y[0], y[1])) / 0.65)), g = 1 - q * (1 - chance(s, cfg, i, y[0], y[1], true)) + wuerze(0.07);
      if (g > max) { max = g; zugNeu = ["sag", y[0], y[1]]; }
    });
    return zugNeu;
  }
  function botZug(s, cfg, i, leicht) { var z = bot(s, cfg, i, leicht); zug(s, cfg, i, z[0], z[1], z[2]); }

  w.LUE = { neu: neu, geben: geben, zug: zug, geht: geht, bot: bot, botZug: botZug, schnell: schnell, ende: ende, alle: alle, wuerfel: wuerfel, zaehlt: zaehlt, treffer: treffer, chance: chance, glaubhaft: glaubhaft };
})(typeof window === "undefined" ? this : window);
