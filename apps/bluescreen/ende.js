/* Bluescreen: Gewonnen-/Verloren-Bildschirm
   ENDE.spielen(canvas, {sieg: bool, titel, satz, grund, farbe: Akzentfarbe #rrggbb, reihe: [], ruhig: bool (Standbild), ton: fn(name)}) -> {halt}
   reihe: {col, name, tro, tot, wie, engel, ich}. Man selbst steht immer vorn in der Mitte (Wunsch von Meckes).
   Gewonnen leuchtet in der Akzentfarbe (so weit aufgehellt, dass sie auf Schwarz lesbar ist), verloren immer rot. ENDE.malen(c, breite, höhe, sekunde, opt) zeichnet ein einzelnes Bild. */
var ENDE = (function (B) {
  "use strict";
  var w = window, rAF = w.requestAnimationFrame || function (f) { return setTimeout(function () { f(+new Date()); }, 16); }, PI = Math.PI;
  function von(t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); }
  function weich(k) { return k * k * (3 - 2 * k); }
  function raus(k) { return 1 - (1 - k) * (1 - k) * (1 - k); }
  function feder(k) { return k >= 1 ? 1 : 1 - Math.pow(1 - k, 2) * Math.cos(k * 9); }
  function rgba(f, a) { return "rgba(" + f + "," + a + ")"; }
  /* Farbe aufhellen, bis die Helligkeit mindestens min ist (0..1); Farbton bleibt. Ergebnis "r,g,b" */
  function heller(hex, min) {
    var r = parseInt(hex.substr(1, 2), 16) / 255, g = parseInt(hex.substr(3, 2), 16) / 255, b = parseInt(hex.substr(5, 2), 16) / 255, i, k, l;
    for (i = 0; i < 40; i++) { l = .299 * r + .587 * g + .114 * b; if (l >= min) { break; } if (Math.max(r, g, b) < .97) { k = 1.06; r = Math.min(1, r * k + .004); g = Math.min(1, g * k + .004); b = Math.min(1, b * k + .004); } else { r += (1 - r) * .07; g += (1 - g) * .07; b += (1 - b) * .07; } }
    return Math.round(r * 255) + "," + Math.round(g * 255) + "," + Math.round(b * 255);
  }
  function schein(c, x, y, r, f, a, qy) { var g; c.save(); c.translate(x, y); c.scale(1, qy || 1); g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, rgba(f, a)); g.addColorStop(.45, rgba(f, a * .42)); g.addColorStop(1, rgba(f, 0)); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore(); }
  function stellt(c, x, y, s, f, t, a) { c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(s, s); B.figur(c, f, t); c.restore(); }

  /* Reihenfolge: ich zuerst, dann die anderen; Platz 0 vorn in der Mitte, danach abwechselnd links und rechts nach hinten */
  function reihe(l) { var a = [], i; for (i = 0; i < l.length; i++) { if (l[i].ich) { a.unshift(l[i]); } else { a.push(l[i]); } } return a; }

  /* trauriges Gesicht für die Verlierer */
  function traurig(f) { return function (c, x, y, b, h) { var i, m = x + b / 2; for (i = -1; i <= 1; i += 2) { c.fillStyle = f; c.beginPath(); c.moveTo(m + i * .05, y + .13); c.lineTo(m + i * .16, y + .19); c.lineTo(m + i * .16, y + .27); c.lineTo(m + i * .05, y + .27); c.closePath(); c.fill(); } B.strich(c, f, .035, [m - .08, y + .37, m - .03, y + .33, m + .03, y + .33, m + .08, y + .37]); }; }
  function gitter(c, x, y, s, a) { var i; c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(s, s); B.box(c, "rgba(255,224,138,.1)", -.68, -1.5, 1.36, 1.56, .06); for (i = 0; i < 6; i++) { B.box(c, "#8d86a0", -.65 + i * .25, -1.5, .06, 1.56, .02); } B.box(c, "#6c6580", -.7, -1.56, 1.4, .12, .04); B.box(c, "#6c6580", -.7, 0, 1.4, .12, .04); c.restore(); }

  function titel(c, W, H, y, gr, t, o, f) {
    var s = o.titel, i, k, x, b = [], sum = 0, luft = gr * (.02 + .07 * raus(von(t, .45, 2.4))), wackel;
    c.font = "800 " + gr + "px " + B.FONT; c.textBaseline = "middle"; c.textAlign = "left";
    for (i = 0; i < s.length; i++) { b[i] = c.measureText(s.charAt(i)).width; sum += b[i] + (i ? luft : 0); }
    x = (W - sum) / 2;
    for (i = 0; i < s.length; i++) {
      k = von(t, .45 + i * .05, .95 + i * .05); wackel = 0;
      if (!o.sieg && t > 1.5) { k *= (i === 4 && Math.sin(t * 2.1) > .7 && Math.sin(t * 37) > 0) ? .35 : 1; }      // ein Buchstabe flackert wie eine kaputte Röhre
      if (o.sieg) { wackel = -Math.max(0, Math.sin((t - 1.5 - i * .07) * 2.2)) * gr * .05 * von(t, 1.5, 2) * (Math.sin((t - 1.5 - i * .07) * 1.1) > 0 ? 1 : 0); }
      c.globalAlpha = k * .3; c.fillStyle = rgba(f, 1); c.fillText(s.charAt(i), x, y + gr * .07 + wackel + (1 - raus(k)) * gr * .25);
      c.globalAlpha = k; c.fillStyle = rgba(f, 1); c.fillText(s.charAt(i), x, y + wackel + (1 - raus(k)) * gr * .25);
      x += b[i] + luft;
    }
    c.globalAlpha = 1; c.textAlign = "center";
  }

  function malen(c, W, H, t, o) {
    var schrift = o.sieg ? heller(o.farbe, .56) : "255,54,50", f = o.sieg ? heller(o.farbe, .45) : "226,24,28", hoch = H > W, boden = hoch ? H * .6 : Math.min(H * .7, H - 124), i, k, a, x, y, s, g, l = reihe(o.reihe), n = l.length, p, seiten = Math.ceil((n - 1) / 2),
      dicht = hoch ? (seiten > 2 ? .52 : .66) : .94, S = Math.min(W / 3.6, H * (hoch ? .17 : H < 430 ? .17 : .2), W * .95 / (1 + seiten * 2 * dicht)), schritt = S * dicht, an = raus(von(t, .1, .42)), gr = Math.min(W / 6.6, H * .18), y0 = H * (hoch ? .17 : .165), r, puls = 1 + Math.sin(t * (o.sieg ? 1.6 : 2.6)) * .06;
    c.save(); c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
    /* wie ein alter Bildschirm: erst eine helle Linie, dann öffnet sich das Bild */
    if (an < 1) { c.beginPath(); c.rect(0, H / 2 - H / 2 * an - 1, W, H * an + 2); c.clip(); }
    a = weich(von(t, .35, 1.3)) * puls;
    /* das Leuchten hinter der Reihe */
    x = Math.max(W * .58, S * (1.2 + seiten)); schein(c, W / 2, boden - S * .15, x, f, a * .6, hoch ? .72 : .46); schein(c, W / 2, boden - S * .1, x * .8, f, a * .5, hoch ? .34 : .24); schein(c, W / 2, boden + S * .4, x * .72, f, a * .55, .12);
    /* Staub im Licht */
    for (i = 0; i < 34; i++) { k = (B.rnd(i + 3) + t * (.012 + B.rnd(i + 60) * .02)) % 1; x = (B.rnd(i + 11) + Math.sin(t * .2 + i) * .02) * W; y = H * (o.sieg ? 1 - k : k); c.globalAlpha = Math.sin(k * PI) * .5 * a; r = 1 + B.rnd(i + 5) * 2.4; c.fillStyle = i % 4 ? rgba(f, 1) : "#fff"; c.fillRect(x, y, r, r); } c.globalAlpha = 1;
    /* flacher Keil, von hinten nach vorn */
    for (i = n - 1; i >= 0; i--) {
      p = l[i]; r = Math.ceil(i / 2); k = von(t, .8 + (seiten - r) * .13, 1.45 + (seiten - r) * .13); if (!k) { continue; }
      s = S * (1 - Math.min(.26, r * .06)); x = W / 2 + (i % 2 ? -1 : 1) * r * schritt * (1 - r * .015); y = boden + S * .42 - r * S * .1; a = Math.min(1, k * 1.8);
      g = o.sieg ? null : traurig(p.tro ? "#ff6a5c" : "#9df5df"); if (p.wie === "quarantaene" && !o.sieg) { p = { col: p.col, tro: p.tro, name: p.name, wie: p.wie }; } a = p.tot ? a * .62 : a; if (p.tot) { y -= S * (.16 + Math.sin(t * 2 + i) * .04); }
      if (!p.tot) { y -= o.sieg && t > 1.7 ? Math.abs(Math.sin((t - 1.7) * 3.1 + i * .8)) * S * (i ? .06 : .1) : 0; c.save(); c.translate(x, boden + S * .42 - r * S * .1 + S * .06); c.scale(1, -.45); stellt(c, 0, 0, s, { col: p.col, dir: 0, geht: -1, boese: p.tro && o.sieg, schirm: g }, t, a * .13); c.restore(); }
      y += (1 - feder(k)) * S * .55;
      stellt(c, x, y, s, { col: p.col, dir: 0, geht: -1, boese: p.tro && o.sieg, schirm: g, engel: p.engel && p.tot, zu: !p.tro && (t + i * 1.3) % 4.1 < .12 }, t, a);
      if (p.wie === "quarantaene" && !o.sieg) { k = von(t, 1.7 + r * .1, 2.05 + r * .1); if (k) { gitter(c, x, y - (1 - k * k) * H * .8 + S * .08, s * .92, 1); } }      // das Gitter der Quarantäne fällt herunter
    }
    /* Namen, sobald alle stehen */
    k = von(t, 2, 2.5); if (k) {
      c.textBaseline = "middle"; c.textAlign = "center";
      for (i = 0; i < n; i++) { p = l[i]; r = Math.ceil(i / 2); if (i && schritt < 66) { continue; } s = i ? 13 : 16; c.font = "700 " + s + "px " + B.FONT; x = W / 2 + (i % 2 ? -1 : 1) * r * schritt * (1 - r * .015); y = boden + S * .42 - r * S * .1 + s * 1.7; c.globalAlpha = k * (p.tot ? .7 : 1); c.fillStyle = p.tro ? "#ffb3a8" : "#f6f1e6"; c.lineWidth = 4; c.lineJoin = "round"; c.strokeStyle = "rgba(9,6,15,.75)"; g = p.name + (p.ich && p.name !== "Du" ? " (du)" : ""); c.strokeText(g, x, y, schritt * 1.05 + (i ? 0 : 40)); c.fillText(g, x, y, schritt * 1.05 + (i ? 0 : 40)); } c.globalAlpha = 1;
    }
    /* Verloren: Bildstörung, die immer wieder durchläuft */
    if (!o.sieg) { k = (t % 3.4) / .5; if (k < 1 && t > 1.4) { for (i = 0; i < 5; i++) { c.fillStyle = i % 2 ? "rgba(255,90,76,.16)" : "rgba(255,255,255,.08)"; c.fillRect(0, H * ((B.rnd(i + Math.floor(t * 20)) + k) % 1), W, 2 + B.rnd(i + 9) * H * .02); } } }
    k = c.createRadialGradient(W / 2, H * .5, Math.min(W, H) * .45, W / 2, H * .5, Math.max(W, H) * .75); k.addColorStop(0, "rgba(0,0,0,0)"); k.addColorStop(1, "rgba(0,0,0,.7)"); c.fillStyle = k; c.fillRect(0, 0, W, H);
    titel(c, W, H, y0, gr, t, o, schrift);
    k = von(t, 1.1, 1.6); c.globalAlpha = k; c.textBaseline = "middle"; c.fillStyle = "#f6f1e6"; s = Math.max(15, Math.min(24, gr * .34)); c.font = "700 " + s + "px " + B.FONT; c.fillText(o.satz, W / 2, y0 + gr * .84, W - 28);
    c.globalAlpha = k * .8; c.font = "400 " + Math.max(14, s * .74) + "px " + B.FONT; c.fillText(o.grund, W / 2, y0 + gr * .84 + s * 1.35, W - 28); c.globalAlpha = 1;
    c.restore();
    if (t < .5) { c.globalAlpha = 1 - von(t, .22, .5); k = raus(von(t, 0, .14)); c.fillStyle = "#fff"; c.fillRect(W / 2 - W / 2 * k, H / 2 - H / 2 * an - 1.5, W * k, 3); c.fillRect(W / 2 - W / 2 * k, H / 2 + H / 2 * an - 1.5, W * k, 3); c.globalAlpha = 1; }
  }

  function spielen(cv, o) {
    var an = true, t0 = 0, los = 0, c = cv.getContext("2d"), W = 0, H = 0, r = Math.min(2, w.devicePixelRatio || 1), fest = false, T = [[.05, "schalter"], [.5, o.sieg ? "sieg" : "niederlage"]];
    function bild(z) {
      if (!an) { return; } if (!t0) { t0 = z; } var t = (z - t0) / 1000;
      if (cv.clientWidth !== W || cv.clientHeight !== H) { W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * r); cv.height = Math.round(H * r); fest = false; }
      while (los < T.length && t >= T[los][0]) { if (o.ton) { o.ton(T[los][1]); } los++; }
      if (W && !fest) { c.setTransform(r, 0, 0, r, 0, 0); malen(c, W, H, o.ruhig ? 2.6 : t, o); fest = !!o.ruhig; } rAF(bild);
    }
    rAF(bild); return { halt: function () { an = false; } };
  }
  return { malen: malen, spielen: spielen };
})(BILD);
