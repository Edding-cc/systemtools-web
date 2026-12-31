/* edding – Lügenbecher: Würfel und Becher als SVG, selbst gezeichnet. Reines ES5.
   Identische Kopie in systemtools-web und WP-web.apps (apps/luegenbecher/bilder.js).

     BILD.wuerfel(augen, joker)   Würfel mit Augen; joker = die Eins trägt einen Stern; augen 0 = verdeckt
     BILD.becher(farbe)           umgestülpter Lederbecher; farbe = Farbe des Bands */
(function (w) {
  "use strict";
  var P = { l: 27, m: 50, r: 73 }, AUGEN = [[], ["mm"], ["lo", "ru"], ["lo", "mm", "ru"], ["lo", "ro", "lu", "ru"], ["lo", "ro", "mm", "lu", "ru"], ["lo", "ro", "lm", "rm", "lu", "ru"]], Y = { o: 27, m: 50, u: 73 };
  function wuerfel(n, joker) {
    var h = '<svg class="wf-b" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><rect x="3" y="7" width="94" height="91" rx="20" fill="#000" opacity=".28"/><rect x="3" y="2" width="94" height="92" rx="20" fill="' + (n ? "#fdf6e6" : "#7d4a30") + '" stroke="' + (n ? "#d9c7a0" : "#5a321e") + '" stroke-width="3"/>';
    if (!n) { return h + '<text x="50" y="66" text-anchor="middle" font-size="52" font-weight="700" font-family="Segoe UI,Arial,sans-serif" fill="#f0cfa8">?</text></svg>'; }
    h += '<g transform="translate(0 -2)">';
    if (n === 1 && joker) { return h + '<path d="M50 17l9.700 21.300 23.300 2.600-17.400 15.700 4.900 22.900L50 67.800 29.500 79.500l4.900-22.900L17 40.900l23.300-2.600z" fill="#c2410c"/></g></svg>'; }
    AUGEN[n].forEach(function (a) { h += '<circle cx="' + P[a.charAt(0)] + '" cy="' + Y[a.charAt(1)] + '" r="9.500" fill="#2a1a22"/>'; });
    return h + "</g></svg>";
  }
  function becher(farbe) {
    return '<svg class="bc-b" viewBox="0 0 100 96" aria-hidden="true" focusable="false"><ellipse cx="50" cy="89" rx="46" ry="6" fill="#000" opacity=".3"/>' +
      '<path d="M24 9Q50 1 76 9L91 83Q50 97 9 83z" fill="#8a4f2d"/><path d="M24 9Q50 1 76 9L78.500 21Q50 13 21.500 21z" fill="#a9683f"/><path d="M64 6.500L76 9 91 83Q83 87.500 73 89.500z" fill="#6c3a1f"/>' +
      '<path d="M17.200 42Q50 52 82.800 42L85.600 56Q50 67 14.400 56z" fill="' + farbe + '"/><path d="M10.600 75Q50 88 89.400 75" fill="none" stroke="#e8b98a" stroke-width="1.800" stroke-dasharray="4 4"/><path d="M22 18Q50 10 78 18" fill="none" stroke="#5a321e" stroke-width="1.500"/></svg>';
  }
  w.BILD = { wuerfel: wuerfel, becher: becher };
})(window);
