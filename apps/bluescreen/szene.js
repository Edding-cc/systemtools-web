/* edding – Bluescreen: Todesszene. Kurzer Film für das Opfer, bevor der Absturzbildschirm kommt. Reines ES5, identische Kopie in beiden Sammlungen.
   SZENE.spielen(canvas, {art: 0–2, opfer: Farbe, ton: fn(name)}, fertig) -> {halt}   art: 0 USB-Stick, 1 Stecker, 2 Magnet
   Der Trojaner ist nur ein schwarzer Schatten: Wer es war, erfährt auch das Opfer nicht (Entscheidung von Meckes). Der Server schickt es darum auch nicht mit.
   SZENE.malen(c, breite, höhe, sekunde, opt) zeichnet ein einzelnes Bild. */
var SZENE = (function (B) {
  "use strict";
  var w = window, rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); };
  var DAUER = 2.7, TREFFER = 1.25, FALL = 1.85, NAMEN = ["USB-Stick", "Stecker gezogen", "Magnet"];
  function von(t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); }
  function weich(k) { return k * k * (3 - 2 * k); }
  function raus(k) { return 1 - (1 - k) * (1 - k); }

  /* Bildschirm des Opfers nach dem Treffer */
  function schirm(art, t) {
    return function (c, x, y, b, h) {
      var i, k = t - TREFFER, r = Math.floor(t * 22), z;
      c.save(); c.beginPath(); c.rect(x, y, b, h); c.clip();
      if (k > .5) {                                                     // Absturzbild
        B.tot(c, x, y, b, h);
      } else if (art === 1) {                                           // Strom weg: Bild fällt zur Linie und zum Punkt zusammen
        z = Math.max(.02, h * (1 - von(k, 0, .16))); B.box(c, "#e9fff8", x + b / 2 * von(k, .16, .34), y + h / 2 - z / 2, b * (1 - von(k, .16, .34)), z);
      } else if (art === 2) {                                           // Magnet: Farben laufen, das Gesicht wird nach oben gezogen
        for (i = 0; i < 7; i++) { B.ell(c, ["#ff5a7a", "#5adfff", "#ffe08a", "#8cff9a"][(i + r) % 4], x + b * B.rnd(i + 1) - .04, y + h * (.75 - .6 * von(k, 0, .4) * B.rnd(i + 9)), .16, .1); }
        for (i = -1; i <= 1; i += 2) { B.box(c, "#9df5df", x + b / 2 + i * .11 - .045, y - .02, .09, .2 + .2 * k, .04); }
      } else {                                                          // Stick: Streifen und Rauschen
        for (i = 0; i < 8; i++) { B.box(c, ["#ff5a7a", "#5adfff", "#ffe08a", "#efe7d6", "#8cff9a"][Math.floor(B.rnd(i + r) * 5)], x + b * (B.rnd(i * 3 + r) - .3), y + h * i / 8, b * (.3 + B.rnd(i + r * 2) * .8), h / 9); }
        if (r % 3) { for (i = -1; i <= 1; i += 2) { B.box(c, "#182430", x + b / 2 + i * .11 - .06, y + .08, .12, .2, .05); } }
      }
      c.restore();
    };
  }
  function stick(c) { B.box(c, "#2b2533", -.42, -.12, .5, .24, .05); B.box(c, "#e8443c", -.36, -.05, .1, .1, .05); B.box(c, "#efe7d6", -.2, -.03, .2, .05, .02); B.box(c, "#c9cfda", .08, -.09, .24, .18, .02); B.box(c, "#59627a", .14, -.05, .06, .04); B.box(c, "#59627a", .14, .02, .06, .04); }
  function magnet(c) {                                                  // Hufeisen, offen nach rechts
    var i; c.lineCap = "butt"; c.lineWidth = .17; c.strokeStyle = "#e8443c"; c.beginPath(); c.arc(0, 0, .26, Math.PI / 2, Math.PI * 1.5); c.stroke();
    for (i = -1; i <= 1; i += 2) { B.box(c, "#e8443c", -.01, i * .26 - .085, .18, .17); B.box(c, "#e6e3dc", .17, i * .26 - .085, .14, .17); }
  }
  function stecker(c) { B.box(c, "#2b2533", -.16, -.11, .26, .22, .06); B.box(c, "#c9cfda", -.28, -.07, .13, .04); B.box(c, "#c9cfda", -.28, .04, .13, .04); }
  function hand(c, x, y) { B.ell(c, "#0b0812", x, y, .1, .1); }
  function funken(c, x, y, k, n, f) { var i, a, l; if (k <= 0 || k >= 1) { return; } c.lineCap = "round"; for (i = 0; i < n; i++) { a = i / n * 6.283 + B.rnd(i) * .6; l = .25 + raus(k) * (.5 + B.rnd(i + 3) * .5); B.strich(c, f || (i % 2 ? "#ffe08a" : "#fff"), .05 * (1 - k), [x + Math.cos(a) * l * .7, y + Math.sin(a) * l * .7, x + Math.cos(a) * l, y + Math.sin(a) * l]); } c.lineCap = "butt"; }

  function malen(c, W, H, t, o) {
    var S = Math.min(W / 4.1, H / 2.9), k, i, x, y, a, treff = t >= TREFFER, art = o.art, kipp = von(t, FALL, FALL + .38), beben = treff ? Math.max(0, 1 - (t - TREFFER) * 2.2) : 0, tx, ox = .5, auf = raus(von(t, 0, .22)), blitz = treff ? 1 - von(t, TREFFER, TREFFER + .16) : 0, f;
    if (kipp >= 1) { beben = Math.max(beben, .6 - (t - FALL - .38) * 3); }
    c.save(); c.fillStyle = "#120d1c"; c.fillRect(0, 0, W, H);
    c.translate(W / 2 + Math.sin(t * 90) * beben * S * .05, H / 2 + Math.cos(t * 70) * beben * S * .05); c.scale(S, S); c.translate(.08, 0);
    /* Bühne: schräges Band, das aufgeht, dahinter Streifen */
    c.save(); c.rotate(-.07); c.beginPath(); c.rect(-9, -1.45 * auf, 18, 2.75 * auf); c.clip();
    B.box(c, treff ? "#8f1f2d" : "#3a2350", -9, -2, 18, 4);
    for (i = 0; i < 16; i++) { x = ((B.rnd(i) * 18 + t * (3 + B.rnd(i + 4) * 5) * (treff ? 1 : -.35)) % 18 + 18) % 18 - 9; B.box(c, treff ? "rgba(255,150,120,.16)" : "rgba(180,140,230,.12)", x, -1.4 + i * .17, 1.2 + B.rnd(i + 8) * 2, .05); }
    B.box(c, treff ? "#5c1220" : "#271638", -9, .86, 18, 2); c.restore();
    y = .98; f = B.lage(kipp * kipp, 1).punkt(-.2, -.4);                                                            // Boden
    /* Stecker-Szene: Dose links an der Wand, Kabel zum Rücken des Opfers */
    tx = -3.2 + weich(von(t, .1, 1.02)) * (art === 1 ? 1.78 : 2.34);                    // Trojaner schleicht heran
    if (treff && art === 1) { tx -= raus(von(t, TREFFER, TREFFER + .3)) * .25; }
    if (auf === 1 && art === 1) {
      B.box(c, "#efe7d6", -.92, -.02, .3, .36, .06); B.box(c, "#59627a", -.83, .08, .04, .1); B.box(c, "#59627a", -.75, .08, .04, .1);
      a = treff ? raus(von(t, TREFFER, TREFFER + .3)) : 0; c.lineCap = "round"; c.strokeStyle = "#1c1726"; c.lineWidth = .07; c.beginPath(); c.moveTo(ox + kipp * .3 + f[0] * 1.25, y + f[1] * 1.25); c.quadraticCurveTo(-.15, y + .1 + a * .1, treff ? tx + .74 : -.56, treff ? .02 : .14); c.stroke(); c.lineCap = "butt";
    }
    if (auf === 1) {
      /* Opfer: merkt nichts, erschrickt, kippt um */
      c.save(); c.translate(ox + (treff ? Math.sin(t * 60) * .03 * (1 - kipp) * von(t, TREFFER, TREFFER + .1) : 0), y);
      if (kipp) { c.translate(.3 * kipp, 0); }
      if (treff && art === 2) { k = raus(von(t, TREFFER, TREFFER + .25)) * (1 - kipp); c.translate(-.16 * k, -.12 * k); c.rotate(-.14 * k); }
      c.scale(1.25, 1.25); f = { col: o.opfer, dir: treff ? 0 : 2, geht: -1, zu: !treff && t > .55 && t < .68 }; if (treff) { f.schirm = schirm(art, t); }
      if (kipp) { B.kippt(c, f, kipp * kipp, t, 1); } else { B.figur(c, f, t); }
      c.restore();
      /* Trojaner */
      k = treff && art !== 1 ? raus(von(t, TREFFER - .02, TREFFER + .1)) * (1 - von(t, TREFFER + .3, TREFFER + .6)) : 0;
      x = tx + k * .14; c.save(); c.translate(x, y); c.scale(1.25, 1.25); c.rotate(t > .5 && !treff ? .05 : 0); B.figur(c, { col: 0, dir: treff && t > FALL + .2 ? 0 : 2, geht: t < 1.02 ? t * 15 : -1, boese: true, schatten: true }, t); c.restore();
      /* Werkzeug in der Hand */
      a = weich(von(t, .75, 1.02));
      if (art === 0) { k = raus(von(t, TREFFER - .12, TREFFER)); if (t < FALL + .1) { c.save(); c.translate(treff ? ox - .62 : x + .5 + k * .5, y - .62 + (1 - a) * .5); c.globalAlpha = a; stick(c); c.globalAlpha = 1; c.restore(); } if (a) { hand(c, treff ? Math.min(x + .5, ox - .95) : x + .38 + k * .46, y - .58 + (1 - a) * .4); } }
      if (art === 1) { if (treff) { c.save(); c.translate(tx + .62, .02); stecker(c); c.restore(); } hand(c, treff ? tx + .6 : x + .46 + a * .22, treff ? .02 : y - .55 - a * .28); }
      if (art === 2) { c.save(); c.translate(x + .66, y - .72 - a * .42); c.globalAlpha = a; c.scale(1.15, 1.15); c.rotate(.12 + (treff ? Math.sin(t * 40) * .05 * (1 - kipp) : 0)); magnet(c); c.globalAlpha = 1; c.restore(); if (a) { hand(c, x + .46, y - .66 - a * .36); }
        if (treff && t < FALL + .1) { for (i = 0; i < 3; i++) { k = (t * 3 + i / 3) % 1; c.strokeStyle = "rgba(160,225,255," + (1 - k) * .9 + ")"; c.lineWidth = .045; c.beginPath(); c.arc(x + .85, y - 1.14, .2 + k * .55, -.5, .75); c.stroke(); } } }
      if (treff) { funken(c, art === 1 ? -.7 : ox - .42, art === 1 ? .12 : y - .78, von(t, TREFFER, TREFFER + .45), 14); funken(c, ox + .5, y - .3, von(t, FALL + .36, FALL + .8), 12, "#cfe0ff"); }
      if (kipp >= 1) { k = von(t, FALL + .38, FALL + .8); c.globalAlpha = (1 - k) * .5; B.ell(c, "#e8dff2", ox - .5 - k * .4, y, .2 + k * .2, .12 + k * .06); B.ell(c, "#e8dff2", ox + 1.1 + k * .4, y, .2 + k * .2, .12 + k * .06); c.globalAlpha = 1; }
    }
    c.restore();
    if (blitz > 0) { c.fillStyle = "rgba(255,255,255," + blitz * .45 + ")"; c.fillRect(0, 0, W, H); }
    k = von(t, DAUER - .18, DAUER); if (k) { c.fillStyle = "rgba(18,13,28," + k + ")"; c.fillRect(0, 0, W, H); }
  }
  function spielen(cv, o, fertig) {
    var an = true, t0 = 0, los = 0, r = Math.min(2, w.devicePixelRatio || 1), c = cv.getContext("2d"), ton = o.ton || function () {}, W = cv.clientWidth, H = cv.clientHeight,
      T = [[.12, "schritt1"], [.36, "schritt2"], [.6, "schritt1"], [.84, "schritt2"], [TREFFER, ["stecker", "platteraus", "zisch"][o.art]], [TREFFER + .06, "rechneraus"], [FALL + .36, "schlag"]];
    cv.width = Math.round(W * r); cv.height = Math.round(H * r);
    function bild(z) {
      if (!an) { return; } if (!t0) { t0 = z; } var t = (z - t0) / 1000;
      while (los < T.length && t >= T[los][0]) { ton(T[los++][1]); }
      c.setTransform(r, 0, 0, r, 0, 0); malen(c, W, H, Math.min(t, DAUER), o);
      if (t >= DAUER) { an = false; if (fertig) { fertig(); } return; }
      rAF(bild);
    }
    rAF(bild); return { halt: function () { an = false; } };
  }
  return { DAUER: DAUER, NAMEN: NAMEN, malen: malen, spielen: spielen };
})(BILD);
