/* edding – Mau-Mau: Spielkarten als SVG, selbst gezeichnet. Reines ES5.
   Identische Kopie in systemtools-web und WP-web.apps (apps/maumau/karten.js). Karte = Farbe * 8 + Wert, siehe regeln.js.
     KARTE.vorn(k)     HTML der Vorderseite
     KARTE.hinten()    HTML der Rückseite
     KARTE.zeichen(f)  Farbzeichen allein (Kreuz, Pik, Herz, Karo)
     KARTE.name(k)     „Herz 7“ */
(function (w) {
  "use strict";
  var FARBE = ["Kreuz", "Pik", "Herz", "Karo"], WERT = ["7", "8", "9", "10", "Bube", "Dame", "König", "Ass"], ECK = ["7", "8", "9", "10", "B", "D", "K", "A"];
  var TINTE = ["#20242c", "#20242c", "#c9252d", "#c9252d"], ZWEIT = ["#2f6f5e", "#35588f", "#7a2350", "#b5651d"], HAAR = ["#4a3324", "#2b2320", "#c98f3c", "#8a4a22"];
  /* Farbzeichen im Feld 24 × 24 */
  var PFAD = [
    "M12 2.2a4.7 4.7 0 0 1 3.9 7.3 4.7 4.7 0 1 1-2.7 7.9c.1 2.1.9 3.6 2.4 4.6H8.4c1.5-1 2.3-2.5 2.4-4.6a4.7 4.7 0 1 1-2.7-7.9A4.7 4.7 0 0 1 12 2.2z",
    "M12 2C13 5.4 21.6 9.4 21.6 14.4c0 2.8-2 4.4-4.3 4.4-1.7 0-3.2-.8-4.1-2.2.1 2.4 1 4.3 2.6 5.4H8.2c1.6-1.1 2.5-3 2.6-5.4-.9 1.4-2.4 2.2-4.1 2.2-2.3 0-4.3-1.6-4.3-4.4C2.4 9.4 11 5.4 12 2z",
    "M12 21.4C5.4 15.9 2.2 12 2.2 8.1 2.2 5 4.5 2.9 7.2 2.9c2 0 3.8 1.1 4.8 3 1-1.9 2.8-3 4.8-3 2.7 0 5 2.1 5 5.2 0 3.9-3.2 7.8-9.8 13.3z",
    "M12 1.8c2 4 4.7 7.4 7.8 10.2-3.1 2.8-5.8 6.2-7.8 10.2-2-4-4.7-7.4-7.8-10.2C7.3 9.2 10 5.8 12 1.8z"
  ];
  /* Zeichen auf den Zahlenkarten: [x, y] der Mitte, unter der Mitte stehen sie auf dem Kopf */
  var L = 40, M = 50, R = 60, PIPS = [
    [[L, 32], [R, 32], [M, 53], [L, 75], [R, 75], [L, 118], [R, 118]],
    [[L, 32], [R, 32], [M, 53], [L, 75], [R, 75], [M, 97], [L, 118], [R, 118]],
    [[L, 32], [R, 32], [L, 60], [R, 60], [M, 75], [L, 90], [R, 90], [L, 118], [R, 118]],
    [[L, 32], [R, 32], [M, 46], [L, 60], [R, 60], [L, 90], [R, 90], [M, 104], [L, 118], [R, 118]]
  ];
  var merk = {};
  function f(k) { return Math.floor(k / 8); }
  function zeichen(x, y, g, farbe, dreh, fuell) {
    return '<path transform="translate(' + x + " " + y + ")" + (dreh ? " rotate(180)" : "") + " scale(" + (g / 24) + ') translate(-12 -12)" fill="' + (fuell || TINTE[farbe]) + '" d="' + PFAD[farbe] + '"/>';
  }
  function ecke(k) {
    var t = ECK[k % 8], c = TINTE[f(k)];
    return '<text x="17" y="28" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="' + (t === "10" ? 25 : 28) + '"' + (t === "10" ? ' textLength="25" lengthAdjust="spacingAndGlyphs"' : "") + ' fill="' + c + '">' + t + "</text>" + zeichen(17, 42, 20, f(k));
  }
  /* Obere Hälfte einer Bildkarte, die untere ist dieselbe um 180 Grad gedreht */
  function bild(k) {
    var a = f(k), c = TINTE[a], z = ZWEIT[a], h = HAAR[a], v = k % 8, gold = "#e3ac35", haut = "#f4d3b0", s = "";
    if (v === 5) { s += '<path d="M39 44c0-10 5-15 11-15s11 5 11 15c0 7 3 11 4 17H35c1-6 4-10 4-17z" fill="' + h + '"/>'; }           // lange Haare
    if (v === 6) { s += '<path d="M40 38h20l2 16H38z" fill="' + h + '"/>'; }
    s += '<path d="M33 75c0-11 5-17 17-17s17 6 17 17z" fill="' + c + '"/><path d="M37 75c1-7 3-11 6-14l7 14zM63 75c-1-7-3-11-6-14l-7 14z" fill="' + z + '"/>' +      // Gewand
      '<path d="M42 59.5l8 9 8-9-3-3H45z" fill="' + gold + '"/><path d="M46.5 50h7v8l-3.5 4-3.5-4z" fill="' + haut + '"/>' +
      '<ellipse cx="50" cy="45" rx="7.5" ry="9.5" fill="' + haut + '"/><path d="M46.2 44h2M51.8 44h2" stroke="#33271f" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M48 ' + (v === 6 ? 49 : 50) + 'q2 1.4 4 0" fill="none" stroke="#b3543f" stroke-width="1.3" stroke-linecap="round"/>';
    if (v === 6) {
      s += '<path d="M42.5 46c0 9 3.5 13 7.5 13s7.5-4 7.5-13c-1.5 3-3 3.5-4.5 2.5-2-1.2-4-1.2-6 0-1.5 1-3 .5-4.5-2.5z" fill="' + h + '"/><path d="M48.3 51.5q1.7 1.2 3.4 0" fill="none" stroke="#f4d3b0" stroke-width="1.2" stroke-linecap="round"/>' +
        '<path d="M41 38l-2.5-14 6.5 6 5-9 5 9 6.5-6L59 38z" fill="' + gold + '"/><path d="M41 38h18v-3H41z" fill="' + c + '"/><circle cx="50" cy="20.5" r="2" fill="' + c + '"/><circle cx="38.5" cy="23.5" r="1.8" fill="' + c + '"/><circle cx="61.5" cy="23.5" r="1.8" fill="' + c + '"/>';
    } else if (v === 5) {
      s += '<path d="M41.5 44c0-7 3-11 8.5-11s8.5 4 8.5 11c-3-1-5.5-3-7-6.5-2 3.5-6 5.5-10 6.5z" fill="' + h + '"/><path d="M41 35c5-3 13-3 18 0l-1.5-6-4.2 2.600L50 26l-3.3 5.6-4.2-2.600z" fill="' + gold + '"/><circle cx="50" cy="25.5" r="1.8" fill="' + c + '"/><circle cx="42" cy="51" r="1.4" fill="' + gold + '"/><circle cx="58" cy="51" r="1.4" fill="' + gold + '"/>';
    } else {
      s += '<path d="M42 47c-1.5-3-1.5-8 0-10h16c1.5 2 1.5 7 0 10-.8-2.5-1.5-4-2-6H44c-.5 2-1.2 3.5-2 6z" fill="' + h + '"/><path d="M39 38c-1-8 5-12 12-12 7 0 11 4 10.5 9.5L60 38z" fill="' + c + '"/><path d="M39 38h21.5v-3H39.200z" fill="' + gold + '"/>' +
        '<path d="M57 31c1-6 4-10 9-11-.5 5-3 9-7.5 12z" fill="' + z + '"/><path d="M58 31.5c2-4 4-7 7-10" stroke="#fff" stroke-width=".8" fill="none" opacity=".7"/>';
    }
    return s;
  }
  function svg(inhalt) { return '<svg class="kt-b" viewBox="0 0 100 150" preserveAspectRatio="xMidYMid meet" focusable="false" aria-hidden="true">' + inhalt + "</svg>"; }
  function vorn(k) {
    var a = f(k), v = k % 8, s, b;
    if (merk[k]) { return merk[k]; }
    s = '<rect x=".75" y=".75" width="98.5" height="148.5" rx="9" fill="#fffdf8" stroke="#b9b4a8" stroke-width="1.5"/>' + ecke(k) + '<g transform="rotate(180 50 75)">' + ecke(k) + "</g>";
    if (v < 4) { PIPS[v].forEach(function (p) { s += zeichen(p[0], p[1], 17, a, p[1] > 75); }); }
    else if (v === 7) { s += '<circle cx="50" cy="75" r="27" fill="none" stroke="' + TINTE[a] + '" stroke-width="1" opacity=".35"/>' + zeichen(50, 75, 38, a); }
    else {
      b = bild(k);
      s += '<rect x="31" y="17" width="38" height="116" rx="3" fill="#f7eed8" stroke="' + TINTE[a] + '" stroke-width="1" opacity=".9"/>' + b + '<g transform="rotate(180 50 75)">' + b + '</g><path d="M31 75h38" stroke="#e3ac35" stroke-width="2"/>';
    }
    return (merk[k] = svg(s));
  }
  function hinten() {
    var s, x, y;
    if (merk.r) { return merk.r; }
    s = '<rect x=".75" y=".75" width="98.5" height="148.5" rx="9" fill="#fffdf8" stroke="#b9b4a8" stroke-width="1.5"/><rect x="7" y="7" width="86" height="136" rx="5" fill="#1f3a5f"/>';
    for (y = 0; y < 8; y++) { for (x = 0; x < 5; x++) { s += zeichen(18 + x * 16, 19 + y * 16, 9, (x + y) % 4, false, (x + y) % 2 ? "#5f86b8" : "#e3ac35"); } }
    return (merk.r = svg(s + '<rect x="10" y="10" width="80" height="130" rx="3" fill="none" stroke="#e3ac35" stroke-width="1.2"/>'));
  }
  w.KARTE = {
    vorn: vorn, hinten: hinten, name: function (k) { return FARBE[f(k)] + " " + WERT[k % 8]; },
    zeichen: function (a) { return '<svg class="kt-z" viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="' + TINTE[a] + '" d="' + PFAD[a] + '"/></svg>'; }
  };
})(window);
