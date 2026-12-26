/* Text-Vergleich (ES5, in beiden Sammlungen gleich): zwei Codes oder Texte auf Unterschiede prüfen, dazu die SHA-256-Prüfsumme einer Datei.
   Streng (Wunsch von Meckes, 26.12.2026): Jede Abweichung zählt, nur Leerzeichen und Umbrüche ganz am Anfang und Ende nicht.
   Weichen nur Groß/Klein, Leerraum oder Trennzeichen ab, steht das dabei. Es wird nichts gesendet und nichts gespeichert. */
(function () {
  "use strict";
  var w = window, d = document, root = d.getElementById("tv");
  var MAX = 300000;         // Zeichen je Feld
  var FELD = 6250000;       // größte Tabelle (Länge 1 x Länge 2) für den genauen Zeichenvergleich
  var IE = !!d.documentMode;
  var art = "text", timer = 0;

  function $id(i) { return d.getElementById(i); }
  function rand(s) { return s.replace(/\r\n?/g, "\n").replace(/^[ \t\n]+|[ \t\n]+$/g, ""); }
  function mz(n, eins, viele) { return nf(n, 0) + " " + (n === 1 ? eins : viele); }

  /* ---------- Zeichen: Emojis und andere Zeichen aus zwei Hälften bleiben zusammen ---------- */
  function zeichen(s) { return s.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || []; }

  var UNSICHTBAR = {
    " ": "Leerzeichen", "\t": "Tabulator", "\n": "Zeilenumbruch", "\u00A0": "geschütztes Leerzeichen", "\u00AD": "unsichtbares Trennzeichen", "\u2007": "Leerzeichen in Ziffernbreite",
    "\u2009": "schmales Leerzeichen", "\u200B": "unsichtbares Leerzeichen ohne Breite", "\u200C": "unsichtbarer Bindehemmer", "\u200D": "unsichtbarer Verbinder",
    "\u202F": "schmales geschütztes Leerzeichen", "\u2060": "unsichtbarer Wortverbinder", "\uFEFF": "unsichtbares Zeichen (BOM)"
  };
  var BILD = { " ": "\u2423", "\t": "\u21E5", "\n": "\u21B5" };
  var NAME = {
    "0": "Ziffer Null", O: "großer Buchstabe O", o: "kleiner Buchstabe o", "1": "Ziffer Eins", l: "kleiner Buchstabe L", I: "großer Buchstabe i", i: "kleiner Buchstabe i", "|": "senkrechter Strich",
    "5": "Ziffer Fünf", S: "großer Buchstabe S", s: "kleiner Buchstabe s", "8": "Ziffer Acht", B: "großer Buchstabe B", "2": "Ziffer Zwei", Z: "großer Buchstabe Z", z: "kleiner Buchstabe z",
    "6": "Ziffer Sechs", G: "großer Buchstabe G", "9": "Ziffer Neun", g: "kleiner Buchstabe g", q: "kleiner Buchstabe q",
    "-": "Bindestrich", "\u2010": "typografischer Bindestrich", "\u2011": "geschützter Bindestrich", "\u2013": "Gedankenstrich", "\u2014": "langer Gedankenstrich", "\u2212": "Minuszeichen",
    "'": "gerader Apostroph", "\u2019": "typografischer Apostroph", "\u2018": "einfaches Anführungszeichen", "\u00B4": "Akzent", "`": "Gravis", "\"": "gerades Anführungszeichen",
    "\u201C": "typografisches Anführungszeichen", "\u201D": "typografisches Anführungszeichen", "\u201E": "Anführungszeichen unten"
  };
  var AEHNLICH = ["0Oo", "1lIi|", "5Ss", "8B", "2Zz", "6G", "9gq", "-\u2010\u2011\u2013\u2014\u2212", "'\u2019\u2018\u00B4`", "\"\u201C\u201D\u201E"];
  /* Fremde Buchstaben, die wie lateinische aussehen; jeweils an derselben Stelle */
  var KYR = "\u0410\u0412\u0415\u041A\u041C\u041D\u041E\u0420\u0421\u0422\u0425\u0423\u0405\u0406\u0408\u0430\u0435\u043E\u0440\u0441\u0443\u0445\u0455\u0456\u0458", KYRL = "ABEKMHOPCTXYSIJaeopcyxsij";
  var GRI = "\u0391\u0392\u0395\u0396\u0397\u0399\u039A\u039C\u039D\u039F\u03A1\u03A4\u03A5\u03A7\u03BF\u03BD", GRIL = "ABEZHIKMNOPTYXov";
  function fremd(c) {
    var k = KYR.indexOf(c), g = GRI.indexOf(c);
    return k >= 0 ? ["kyrillischer Buchstabe", KYRL.charAt(k)] : g >= 0 ? ["griechischer Buchstabe", GRIL.charAt(g)] : null;
  }
  function unsichtbar(c) { return UNSICHTBAR.hasOwnProperty(c) ? UNSICHTBAR[c] : /^[\u0000-\u001F\u007F-\u009F]$/.test(c) ? "Steuerzeichen" : /^[\u200E\u200F\u202A-\u202E\u2066-\u2069]$/.test(c) ? "unsichtbares Richtungszeichen" : ""; }
  function verwechselbar(a, b) {
    var i;
    for (i = 0; i < AEHNLICH.length; i++) { if (AEHNLICH[i].indexOf(a) >= 0 && AEHNLICH[i].indexOf(b) >= 0) { return a.toLowerCase() !== b.toLowerCase(); } }
    return false;
  }
  /* Besonderheit eines Zeichens, gesehen neben seinem Gegenüber (leer = nichts Besonderes) */
  function name(c, gegen) {
    var f = fremd(c);
    if (unsichtbar(c)) { return unsichtbar(c); }
    if (f) { return f[0] + ", sieht aus wie " + f[1]; }
    return gegen && gegen !== c && (verwechselbar(c, gegen) || (fremd(gegen) || [])[1] === c) ? NAME[c] || (fremd(gegen) ? "lateinischer Buchstabe" : "") : "";
  }

  /* ---------- Abgleich ---------- */
  /* Längste gemeinsame Folge (Myers); Paare [i, j] oder null, wenn es mehr als maxD Abweichungen sind */
  function folge(a, b, maxD) {
    var n = a.length, m = b.length, off = maxD + 1, v = new Int32Array(2 * maxD + 3), spur = [], D, k, x, y, x0, k0, p = [], t;
    for (D = 0; D <= maxD; D++) {
      spur.push(new Int32Array(v.subarray(off - D, off + D + 1)));
      for (k = -D; k <= D; k += 2) {
        x = k === -D || (k !== D && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
        y = x - k;
        while (x < n && y < m && a[x] === b[y]) { x++; y++; }
        v[off + k] = x;
        if (x >= n && y >= m) {
          for (; D > 0; D--) {
            t = spur[D]; k = x - y;                                   // Stand vor Runde D, Mitte bei Index D
            k0 = k === -D || (k !== D && t[D + k - 1] < t[D + k + 1]) ? k + 1 : k - 1;
            x0 = t[D + k0];
            while (x > x0 && y > x0 - k0) { x--; y--; p.push([x, y]); }
            x = x0; y = x0 - k0;
          }
          while (x > 0 && y > 0) { x--; y--; p.push([x, y]); }
          return p.reverse();
        }
      }
    }
    return null;
  }
  /* Kleinster Abstand (Levenshtein): ersetztes, fehlendes und zusätzliches Zeichen kosten gleich viel. Bei Gleichstand lieber ersetzen. */
  function genau(a, b) {
    var n = a.length, m = b.length, weg = new Uint8Array((n + 1) * (m + 1)), alt = new Int32Array(m + 1), neu = new Int32Array(m + 1), i, j, s, l, r, o = [];
    for (j = m - 1; j >= 0; j--) { alt[j] = m - j; weg[n * (m + 1) + j] = 2; }
    for (i = n - 1; i >= 0; i--) {
      neu[m] = n - i; weg[i * (m + 1) + m] = 1;
      for (j = m - 1; j >= 0; j--) {
        s = alt[j + 1] + (a[i] === b[j] ? 0 : 1); l = alt[j] + 1; r = neu[j + 1] + 1;
        if (s <= l && s <= r) { neu[j] = s; } else if (l <= r) { neu[j] = l; weg[i * (m + 1) + j] = 1; } else { neu[j] = r; weg[i * (m + 1) + j] = 2; }
      }
      s = alt; alt = neu; neu = s;
    }
    i = j = 0;
    while (i < n || j < m) {
      s = weg[i * (m + 1) + j];
      if (s === 0) { o.push([i++, j++]); } else if (s === 1) { o.push([i++, -1]); } else { o.push([-1, j++]); }
    }
    return o;
  }
  function daneben(n, m) {
    var o = [], i;
    for (i = 0; i < n || i < m; i++) { o.push([i < n ? i : -1, i < m ? i : -1]); }
    return o;
  }
  /* Spalten [Stelle in a oder -1, Stelle in b oder -1] */
  function spalten(a, b) {
    var v = 0, h = 0, n = a.length, m = b.length, o = [], p, q, i, j, t, gleich = 0;
    while (v < n && v < m && a[v] === b[v]) { v++; }
    while (h < n - v && h < m - v && a[n - 1 - h] === b[m - 1 - h]) { h++; }
    p = a.slice(v, n - h); q = b.slice(v, m - h);
    for (i = 0; i < v; i++) { o.push([i, i]); }
    if (p.length * q.length <= FELD) {
      t = genau(p, q);
      for (i = 0; i < t.length; i++) { if (t[i][0] >= 0 && t[i][1] >= 0 && p[t[i][0]] === q[t[i][1]]) { gleich++; } }
      if ((v + h + gleich) * 2 < Math.max(n, m)) { t = daneben(p.length, q.length); }       // kaum etwas gemeinsam: Lücken wären Zufall
    } else {
      var f = folge(p, q, 1500), k, x;
      if (!f) { t = daneben(p.length, q.length); }
      else {
        t = []; i = j = 0; f.push([p.length, q.length]);
        for (k = 0; k < f.length; k++) {
          x = daneben(f[k][0] - i, f[k][1] - j);
          x.forEach(function (z) { t.push([z[0] < 0 ? -1 : z[0] + i, z[1] < 0 ? -1 : z[1] + j]); });
          i = f[k][0]; j = f[k][1];
          if (k < f.length - 1) { t.push([i++, j++]); }
        }
      }
    }
    for (i = 0; i < t.length; i++) { o.push([t[i][0] < 0 ? -1 : t[i][0] + v, t[i][1] < 0 ? -1 : t[i][1] + v]); }
    for (i = h; i > 0; i--) { o.push([n - i, m - i]); }
    return o;
  }
  function anders(a, b, s) { return s[0] < 0 || s[1] < 0 || a[s[0]] !== b[s[1]]; }
  /* Zusammenhängende Abweichungen: {von, bis} in Spalten */
  function stellen(a, b, sp) {
    var o = [], i, l = null;
    for (i = 0; i < sp.length; i++) {
      if (!anders(a, b, sp[i])) { l = null; } else if (l) { l.bis = i; } else { l = { von: i, bis: i }; o.push(l); }
    }
    return o;
  }

  /* ---------- Zeilen ---------- */
  function paare(s) { var o = {}, i; for (i = 0; i < s.length - 1 && i < 400; i++) { o["_" + s.substr(i, 2)] = 1; } return o; }
  function aehnlich(p, q) {
    var k, g = 0, a = 0, b = 0;
    for (k in q) { b++; }
    for (k in p) { a++; if (q.hasOwnProperty(k)) { g++; } }
    return a + b ? 2 * g / (a + b) : 0;
  }
  /* Ein Block aus geänderten Zeilen: ähnliche Zeilen nebeneinander, der Rest fehlt auf einer Seite */
  function block(a, b) {
    var n = a.length, m = b.length, k = [], i, j, s, o = [], p, q, sim = [];
    if (!n || !m || n * m > 2500) { return daneben(n, m); }
    p = a.map(paare); q = b.map(paare);
    for (i = n; i >= 0; i--) {
      k[i] = []; sim[i] = [];
      for (j = m; j >= 0; j--) {
        if (i === n || j === m) { k[i][j] = n - i + m - j; continue; }
        s = aehnlich(p[i], q[j]); sim[i][j] = s = n === 1 && m === 1 ? 1 : s >= 0.35 ? s : -1;
        k[i][j] = Math.min(k[i + 1][j] + 1, k[i][j + 1] + 1, s < 0 ? 1e9 : k[i + 1][j + 1] + 1 - s);
      }
    }
    i = j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && sim[i][j] >= 0 && k[i][j] === k[i + 1][j + 1] + 1 - sim[i][j]) { o.push([i++, j++]); }
      else if (i < n && k[i][j] === k[i + 1][j] + 1) { o.push([i++, -1]); }
      else { o.push([-1, j++]); }
    }
    return o;
  }
  function zeilen(a, b) {
    var nr = {}, n = 0, v = 0, h = 0, o = [], f, i, j, k;
    function zahl(s) { if (!nr.hasOwnProperty("_" + s)) { nr["_" + s] = ++n; } return nr["_" + s]; }
    var p = a.map(zahl), q = b.map(zahl);
    while (v < p.length && v < q.length && p[v] === q[v]) { o.push([v, v]); v++; }
    while (h < p.length - v && h < q.length - v && p[p.length - 1 - h] === q[q.length - 1 - h]) { h++; }
    f = folge(p.slice(v, p.length - h), q.slice(v, q.length - h), 2000) || [];
    f = f.map(function (x) { return [x[0] + v, x[1] + v]; });
    for (k = h; k > 0; k--) { f.push([p.length - k, q.length - k]); }
    f.push([p.length, q.length]);
    i = j = v;
    f.forEach(function (x) {
      block(a.slice(i, x[0]), b.slice(j, x[1])).forEach(function (z) { o.push([z[0] < 0 ? -1 : z[0] + i, z[1] < 0 ? -1 : z[1] + j]); });
      i = x[0]; j = x[1];
      if (i < p.length || j < q.length) { o.push([i++, j++]); }
    });
    return o;
  }

  /* ---------- Was steckt hinter dem Unterschied? ---------- */
  var OHNE = [
    ["Groß- und Kleinschreibung", function (s) { return s.toLowerCase(); }],
    ["Leerzeichen und Umbrüchen", function (s) { return s.replace(/\s+/g, ""); }],
    ["Trennzeichen wie : und -", function (s) { return s.replace(/[:\-.]/g, ""); }]
  ];
  function deutung(a, b) {
    var i, k, x, y, t, o = [], best = 0, hex, fa, fb, re = /(?:^|[^A-Za-z0-9+\/])([A-Za-z0-9+\/]{43})=?(?![A-Za-z0-9+\/=])/;
    var FALLNAMEN = [1, 2, 4, 3, 5, 6, 7];
    for (i = 0; i < FALLNAMEN.length && !best; i++) {
      x = a; y = b;
      for (k = 0; k < 3; k++) { if (FALLNAMEN[i] & (1 << k)) { x = OHNE[k][1](x); y = OHNE[k][1](y); } }
      if (x === y) { best = FALLNAMEN[i]; }
    }
    if (best) {
      t = []; for (k = 0; k < 3; k++) { if (best & (1 << k)) { t.push(OHNE[k][0]); } }
      o.push("Die Texte unterscheiden sich nur bei " + (t.length === 3 ? t[0] + ", " + t[1] + " und " + t[2] : t.join(" und ")) + ".");
      hex = a.replace(/^(MD5|SHA-?\d+):/i, "").replace(/[\s:\-.]/g, "");
      if (hex.length >= 8 && /^[0-9a-f]+$/i.test(hex)) { o.push("Falls das Hexadezimalwerte sind, zum Beispiel eine Prüfsumme oder MAC-Adresse, ist der Wert derselbe."); }
      else if (best & 1) { o.push("Bei Passwörtern, Schlüsseln und SSH-Fingerabdrücken mit SHA256 zählt Groß und Klein."); }
    } else if (a.normalize && a.normalize("NFC") === b.normalize("NFC")) {
      o.push("Die Texte sehen gleich aus, aber Umlaute oder Akzente sind unterschiedlich gespeichert.");
    }
    if (/SHA256:/.test(a + b)) {
      fa = re.exec(a); fb = re.exec(b);
      if (fa && fb && fa[1] === fb[1]) { o.push("Der Fingerabdruck selbst ist gleich, nur der Text drumherum weicht ab."); }
    }
    return o;
  }

  /* ---------- Anzeige ---------- */
  function malZeichen(c, falsch) {
    var u = unsichtbar(c);
    if (!falsch) { return c === "\n" ? "\u21B5" : c === "\t" || c === " " ? "\u00A0" : u && c !== "\u00A0" ? "" : esc(c); }
    return '<mark' + (u ? ' title="' + esc(u) + '"' : "") + ">" + (BILD[c] || (u ? "\u25CC" : esc(c))) + "</mark>";
  }
  var LUECKE = '<i class="tv-l">\u00A0</i>';
  function gruppen(a, b, sp) {
    var o = [], n = sp.length, i = 0, g, j, x, y, ab, s = a.join(""), t = b.join(""), vor = /^(SHA256|SHA512|SHA1|MD5):/.exec(s), breite, gl, lauf = [], neu = [];
    vor = vor && t.indexOf(vor[0]) === 0 ? vor[0].length : 0;
    breite = /^([0-9a-f]{2}[:\-]){3,}/i.test(s.substr(vor)) ? 6 : 4;
    while (i < n) {
      g = i === 0 && vor ? vor : breite; x = y = ""; ab = false;
      for (j = i; j < i + g && j < n; j++) {
        gl = !anders(a, b, sp[j]); if (!gl) { ab = true; }
        x += sp[j][0] < 0 ? LUECKE : malZeichen(a[sp[j][0]], !gl);
        y += sp[j][1] < 0 ? LUECKE : malZeichen(b[sp[j][1]], !gl);
      }
      o.push({ h: '<div class="tv-g' + (ab ? " ab" : "") + '"><div>' + x + "</div><div>" + y + "</div></div>", ab: ab, n: j - i });
      i = j;
    }
    /* lange gleiche Strecken einklappen, am Rand der Abweichungen bleiben je 6 Gruppen stehen */
    function leeren() {
      var r = lauf.length, k, z = 0, mitte;
      if (r > 40) {
        mitte = lauf.slice(6, r - 6);
        for (k = 0; k < mitte.length; k++) { z += mitte[k].n; }
        lauf = lauf.slice(0, 6).concat([{ h: klappe(mz(z, "gleiches", "gleiche") + " Zeichen", mitte.map(function (q) { return q.h; }).join("")) }], lauf.slice(r - 6));
      }
      neu = neu.concat(lauf); lauf = [];
    }
    var zahl = 0;
    o.forEach(function (q) { if (q.ab) { zahl++; } if (zahl > 400) { return; } if (q.ab) { leeren(); neu.push(q); } else { lauf.push(q); } });
    if (zahl <= 400) { leeren(); }
    return '<div class="tv-gr">' + neu.map(function (q) { return q.h; }).join("") + "</div>" + (zahl > 400 ? '<p class="muted tv-k">Hier endet die Anzeige, danach kommen noch viele weitere Unterschiede.</p>' : "");
  }
  function klappe(text, inhalt) { return '<button type="button" class="tv-auf" data-auf="1">' + text + ' anzeigen</button><div class="tv-zu" hidden>' + inhalt + "</div>"; }
  function reihe(a, b, sp, seite) {
    var o = "", i, z = seite ? b : a, falsch;
    for (i = 0; i < sp.length; i++) {
      falsch = anders(a, b, sp[i]);
      o += sp[i][seite] < 0 ? LUECKE : falsch ? malZeichen(z[sp[i][seite]], true) : z[sp[i][seite]] === "\n" ? "\u21B5" : esc(z[sp[i][seite]]);
    }
    return o || '<span class="muted">(leere Zeile)</span>';
  }
  function kurz(z) { var s = z.length > 24 ? z.slice(0, 20).concat(["…"]) : z; return "<b class=\"mono\">" + s.map(function (c) { return BILD[c] || (unsichtbar(c) ? "\u25CC" : esc(c)); }).join("") + "</b>"; }
  /* Erklärung zu einer Stelle, Zählung ab 1 */
  function erklaeren(a, b, sp, st) {
    var x = [], y = [], i, von = 0, vonB = 0, t, na, nb;
    for (i = st.von; i <= st.bis; i++) { if (sp[i][0] >= 0) { von = von || sp[i][0] + 1; x.push(a[sp[i][0]]); } if (sp[i][1] >= 0) { vonB = vonB || sp[i][1] + 1; y.push(b[sp[i][1]]); } }
    function ort(p, n) { return "Stelle " + p + (n > 1 ? " bis " + (p + n - 1) : ""); }
    function eins(z, g) { var n = z.length === 1 ? name(z[0], g.length === 1 ? g[0] : "") : ""; return kurz(z) + (n ? " (" + esc(n) + ")" : ""); }
    na = x.length === 1 ? name(x[0], y.length === 1 ? y[0] : "") : ""; nb = y.length === 1 ? name(y[0], x.length === 1 ? x[0] : "") : "";
    if (!y.length) { t = "<b>" + ort(von, x.length) + " in Text 1:</b> " + eins(x, y) + (x.length > 1 ? " fehlen" : " fehlt") + " in Text 2"; }
    else if (!x.length) { t = "<b>" + ort(vonB, y.length) + " in Text 2:</b> " + eins(y, x) + (y.length > 1 ? " fehlen" : " fehlt") + " in Text 1"; }
    else { t = "<b>" + ort(von, x.length) + (vonB !== von ? " (Text 2: " + vonB + ")" : "") + ":</b> in Text 1 " + eins(x, y) + ", in Text 2 " + eins(y, x); }
    return { h: t, besonders: !!(na || nb) };
  }
  function liste(l, mehr) {
    return l.length ? '<ul class="tv-li"><li>' + l.join("</li><li>") + "</li>" + (mehr > 0 ? '<li class="muted">und ' + mz(mehr, "weitere Stelle", "weitere Stellen") + "</li>" : "") + "</ul>" : "";
  }
  function urteil(klasse, kopf, saetze) {
    return '<div class="tv-u ' + klasse + '" role="status">' + (klasse === "ok" ? "\u2713 " : "\u2717 ") + kopf + "</div>" + saetze.map(function (s) { return '<p class="tv-s">' + s + "</p>"; }).join("");
  }
  /* zwei ungleiche Texte -> HTML */
  function einzeilig(s, t) {
    var a = zeichen(s), b = zeichen(t), sp = spalten(a, b), st = stellen(a, b, sp), leer, h, gl;
    leer = (s.match(/\s/g) || []).length;
    h = leer * 14 > a.length ? '<div class="tv-pr"><span>1</span><div>' + reihe(a, b, sp, 0) + '</div></div><div class="tv-pr"><span>2</span><div>' + reihe(a, b, sp, 1) + "</div></div>" : gruppen(a, b, sp);
    gl = sp.filter(function (x) { return !anders(a, b, x); }).length;
    return { n: st.length, fremd: gl * 2 < Math.max(a.length, b.length), h: h + '<p class="muted tv-k">Oben Text 1 mit ' + nf(a.length, 0) + ", unten Text 2 mit " + nf(b.length, 0) + " Zeichen.</p>" +
      liste(st.slice(0, 20).map(function (x) { return erklaeren(a, b, sp, x).h; }), st.length - 20) };
  }
  function mehrzeilig(s, t) {
    var a = s.split("\n"), b = t.split("\n"), r = zeilen(a, b), o = "", lauf = [], n = 0, erste = true;
    function gleiche(ende) {
      var v = erste ? 0 : 2, h = ende ? 0 : 2, x, i;
      function z(i) { return '<div class="tv-pr gl"><span>' + (i + 1) + "</span><div>" + (esc(a[i]) || "\u00A0") + "</div></div>"; }
      if (lauf.length > v + h + 2) {
        for (i = 0; i < v; i++) { o += z(lauf[i]); }
        x = lauf.slice(v, lauf.length - h);
        o += klappe(mz(x.length, "gleiche Zeile", "gleiche Zeilen"), x.length > 5000 ? '<p class="muted">Zu viele Zeilen zum Anzeigen.</p>' : x.map(z).join(""));
        for (i = lauf.length - h; i < lauf.length; i++) { o += z(lauf[i]); }
      } else { o += lauf.map(z).join(""); }
      lauf = [];
    }
    r.forEach(function (p) {
      var x, y, sp, k, e;
      if (p[0] >= 0 && p[1] >= 0 && a[p[0]] === b[p[1]]) { lauf.push(p[0]); return; }
      n++;
      if (n > 300) { lauf = []; return; }
      gleiche(false); erste = false;
      k = p[0] < 0 ? "Zeile " + (p[1] + 1) + " in Text 2, fehlt in Text 1" : p[1] < 0 ? "Zeile " + (p[0] + 1) + " in Text 1, fehlt in Text 2" : "Zeile " + (p[0] + 1) + (p[0] !== p[1] ? " (Text 2: Zeile " + (p[1] + 1) + ")" : "");
      o += '<div class="tv-bl"><div class="tv-k muted">' + k + "</div>";
      if (p[0] >= 0 && p[1] >= 0) {
        x = zeichen(a[p[0]]); y = zeichen(b[p[1]]); sp = spalten(x, y);
        o += '<div class="tv-pr"><span>1</span><div>' + reihe(x, y, sp, 0) + '</div></div><div class="tv-pr"><span>2</span><div>' + reihe(x, y, sp, 1) + "</div></div>";
        e = stellen(x, y, sp).slice(0, 20).map(function (st) { return erklaeren(x, y, sp, st); }).filter(function (q) { return q.besonders; }).map(function (q) { return q.h; });
        o += liste(e.slice(0, 5), 0);
      } else {
        x = p[0] >= 0 ? a[p[0]] : b[p[1]];
        o += '<div class="tv-pr nur"><span>' + (p[0] >= 0 ? 1 : 2) + "</span><div>" + (esc(x) || '<span class="muted">(leere Zeile)</span>') + "</div></div>";
      }
      o += "</div>";
    });
    if (n > 300) { o += '<p class="muted">Und ' + mz(n - 300, "weitere Zeile", "weitere Zeilen") + ".</p>"; } else { gleiche(true); }
    return { n: n, h: '<div class="tv-ze">' + o + "</div>" };
  }

  function vergleichen() {
    var a = rand($id("tvA").value), b = rand($id("tvB").value), aus = $id("tvAus"), e, dt, viel;
    clearTimeout(timer);
    $id("tvLeerA").disabled = !$id("tvA").value; $id("tvLeerB").disabled = !$id("tvB").value;
    if (!a || !b) { aus.innerHTML = '<p class="muted tv-leer">' + (a || b ? "Jetzt fehlt noch der " + (a ? "zweite" : "erste") + " Text." : "Hier erscheint das Ergebnis, sobald beide Felder gefüllt sind.") + "</p>"; return; }
    if (a.length > MAX || b.length > MAX) { aus.innerHTML = '<p class="err tv-leer">Das ist zu lang. Mehr als ' + nf(MAX, 0) + " Zeichen je Feld gehen nicht.</p>"; return; }
    if (a === b) {
      viel = a.split("\n").length;
      aus.innerHTML = urteil("ok", "Gleich", ["Beide Texte stimmen in " + (a.length === 1 ? "dem einen Zeichen" : "allen " + nf(zeichen(a).length, 0) + " Zeichen") + (viel > 1 ? " und " + nf(viel, 0) + " Zeilen" : "") + " überein."]);
      return;
    }
    dt = deutung(a, b);
    viel = a.indexOf("\n") >= 0 && b.indexOf("\n") >= 0;
    e = viel ? mehrzeilig(a, b) : einzeilig(a, b);
    if (e.fremd && !dt.length) { dt = ["Die Texte haben kaum etwas gemeinsam."]; viel = false; }
    aus.innerHTML = urteil(dt.length && !e.fremd ? "wn" : "err", "Nicht gleich: " + (viel ? mz(e.n, "Zeile", "Zeilen") + " verschieden" : mz(e.n, "Unterschied", "Unterschiede")), dt) + e.h;
  }

  /* ---------- SHA-256 (FIPS 180-4), stückweise, damit auch große Dateien gehen ---------- */
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function Sha() {
    var H = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), W = new Int32Array(64), KK = new Int32Array(K);
    function rechne(u, von, bis) {
      var i, j, a, b, c, e, f, g, h, l, x, y, t1, t2;
      for (i = von; i < bis; i += 64) {
        for (j = 0; j < 16; j++) { x = i + j * 4; W[j] = u[x] << 24 | u[x + 1] << 16 | u[x + 2] << 8 | u[x + 3]; }
        for (j = 16; j < 64; j++) {
          x = W[j - 15]; y = W[j - 2];
          W[j] = W[j - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + W[j - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0;
        }
        a = H[0]; b = H[1]; c = H[2]; l = H[3]; e = H[4]; f = H[5]; g = H[6]; h = H[7];
        for (j = 0; j < 64; j++) {
          t1 = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + KK[j] + W[j] | 0;
          t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
          h = g; g = f; f = e; e = l + t1 | 0; l = c; c = b; b = a; a = t1 + t2 | 0;
        }
        H[0] += a; H[1] += b; H[2] += c; H[3] += l; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
      }
    }
    /* Alle Stücke außer dem letzten müssen ein Vielfaches von 64 Bytes lang sein */
    this.dazu = function (u) { rechne(u, 0, u.length); };
    this.ende = function (u, gesamt) {
      var voll = u.length - u.length % 64, r = u.length - voll, x = new Uint8Array(r < 56 ? 64 : 128), hi = Math.floor(gesamt / 536870912), lo = gesamt * 8 % 4294967296, i, n = x.length, o = "";
      rechne(u, 0, voll);
      for (i = 0; i < r; i++) { x[i] = u[voll + i]; }
      x[r] = 128;
      for (i = 0; i < 4; i++) { x[n - 8 + i] = hi >>> (24 - 8 * i) & 255; x[n - 4 + i] = lo >>> (24 - 8 * i) & 255; }
      rechne(x, 0, n);
      for (i = 0; i < 8; i++) { o += ("0000000" + (H[i] >>> 0).toString(16)).slice(-8); }
      return o;
    };
  }

  var datei = null, lauf = 0, STUECK = 4194304;
  function groesse(n) { return n < 1000 ? n + " Bytes" : n < 1e6 ? nf(n / 1e3, 1) + " kB" : n < 1e9 ? nf(n / 1e6, 1) + " MB" : nf(n / 1e9, 2) + " GB"; }
  function lesen(f) {
    var nr = ++lauf, s = new Sha(), pos = 0;
    datei = { name: f.name, n: f.size, hash: "", fehler: "", weit: 0 };
    function weiter() {
      var r = new FileReader(), bis = Math.min(pos + STUECK, f.size);
      r.onload = function () {
        var u;
        if (nr !== lauf) { return; }                            // andere Datei gewählt oder abgebrochen
        u = new Uint8Array(r.result);
        if (u.length !== bis - pos) { r.onerror(); return; }
        pos = bis;
        if (pos < f.size) { s.dazu(u); datei.weit = pos / f.size; $id("tvBal").style.width = datei.weit * 100 + "%"; $id("tvProz").textContent = Math.floor(datei.weit * 100) + " %"; weiter(); }
        else { datei.hash = s.ende(u, f.size); pruefen(); }
      };
      r.onerror = function () { if (nr === lauf) { datei.fehler = "Die Datei ließ sich nicht lesen. Wähle sie bitte noch einmal aus."; pruefen(); } };
      r.readAsArrayBuffer(f.slice(pos, bis));
    }
    pruefen(); weiter();
  }
  function pruefen() {
    var v = rand($id("tvSoll").value), aus = $id("tvAus"), kopf = $id("tvDatei"), re = /(^|[^0-9a-f])([0-9a-f]{64})(?![0-9a-f])/gi, m, alle = [], glatt, e, l;
    $id("tvLeerS").disabled = !$id("tvSoll").value;
    $id("tvBalken").hidden = $id("tvStopF").hidden = !datei || !!datei.hash || !!datei.fehler;
    if (!datei) { kopf.innerHTML = ""; } else {
      kopf.innerHTML = "<b>" + esc(datei.name) + "</b> <span class=\"muted\">" + groesse(datei.n) + "</span>" +
        (datei.hash ? '<div class="muted tv-k">SHA-256-Prüfsumme</div><div class="mono tv-ha">' + datei.hash + '</div><button type="button" class="btn tonal" id="tvKop">Kopieren</button>' : "");
    }
    if (datei && datei.fehler) { aus.innerHTML = '<p class="err tv-leer">' + datei.fehler + "</p>"; return; }
    if (!datei || !datei.hash || !v) {
      aus.innerHTML = '<p class="muted tv-leer">' + (!datei ? "Wähle zuerst eine Datei aus." : !datei.hash ? "Die Prüfsumme wird berechnet …" : "Füge jetzt die Prüfsumme von der Webseite ein.") + "</p>"; return;
    }
    if (v.length > MAX) { aus.innerHTML = '<p class="err tv-leer">Das ist zu lang für eine Prüfsumme.</p>'; return; }
    while ((m = re.exec(v))) { alle.push(m[2].toLowerCase()); }
    glatt = v.replace(/^SHA-?256\s*[:=]?/i, "").replace(/[\s:\-]/g, "").toLowerCase();
    if (!alle.length && /^[0-9a-f]{64}$/.test(glatt)) { alle.push(glatt); }
    if (alle.indexOf(datei.hash) >= 0) {
      aus.innerHTML = urteil("ok", "Gleich", ["Die Datei passt zu " + (alle.length > 1 ? "einer der " + alle.length + " eingefügten Prüfsummen." : "dieser Prüfsumme.")]); return;
    }
    if (alle.length > 1) { aus.innerHTML = urteil("err", "Nicht gleich", ["Keine der " + alle.length + " eingefügten Prüfsummen passt zu dieser Datei."]); return; }
    if (alle.length) {
      e = einzeilig(alle[0], datei.hash);
      aus.innerHTML = urteil("err", "Nicht gleich", ["Die Datei passt nicht zu dieser Prüfsumme. Vielleicht ist es eine andere Version, oder sie kam beschädigt an. Lade sie am besten noch einmal herunter."]) +
        e.h.replace("Oben Text 1", "Oben die Prüfsumme von der Webseite").replace("unten Text 2", "unten die der Datei").replace(/<ul class="tv-li">.*$/, ""); return;
    }
    l = /(?:^|[^0-9a-f])([0-9a-f]{128}|[0-9a-f]{96}|[0-9a-f]{56}|[0-9a-f]{40}|[0-9a-f]{32})(?![0-9a-f])/i.exec(v) || (/^[0-9a-f]{32,128}$/.test(glatt) ? [0, glatt] : null);
    l = l && { 128: "SHA-512", 96: "SHA-384", 56: "SHA-224", 40: "SHA-1", 32: "MD5" }[l[1].length];
    aus.innerHTML = '<div class="tv-u wn" role="status">Kein Vergleich möglich</div><p class="tv-s">' + (l ? "Der Länge nach ist das eine Prüfsumme nach " + l + ". Hier wird nur SHA-256 berechnet, such auf der Webseite bitte nach dieser." :
      "Das ist keine vollständige SHA-256-Prüfsumme. Sie hat 64 Zeichen, nur Ziffern und die Buchstaben a bis f.") + "</p>";
  }

  /* ---------- Oberfläche ---------- */
  var ua = w.navigator.userAgent, lesbar = !!(w.navigator.clipboard && w.navigator.clipboard.readText), ieEin = !lesbar && !!(w.clipboardData && w.clipboardData.getData) && !/IEMobile|Windows Phone/i.test(ua);
  var kannDatei = !!(w.FileReader && w.Uint8Array && w.Blob && w.Blob.prototype.slice) && !/IEMobile|Windows Phone/i.test(ua);
  function feld(id, leer, titel, platz, zeilen) {
    return '<div class="tv-f"><label class="fld" for="' + id + '">' + titel + '</label><textarea id="' + id + '" class="mono" rows="' + zeilen + '" placeholder="' + platz + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>' +
      '<div class="tv-kn">' + (lesbar || ieEin ? '<button type="button" class="btn tonal" data-ein="' + id + '">Einfügen</button>' : "") + '<button type="button" class="btn text" id="' + leer + '" data-leer="' + id + '" disabled>Leeren</button></div></div>';
  }
  root.innerHTML =
    (kannDatei ? '<div class="seg tv-art" role="group" aria-label="Was vergleichen?"><button type="button" data-a="text">Zwei Texte</button><button type="button" data-a="datei">Datei prüfen</button></div>' : "") +
    '<div class="card" id="tvText"><div class="tv-zwei">' + feld("tvA", "tvLeerA", "Text 1", "Zum Beispiel SHA256:…", 4) + feld("tvB", "tvLeerB", "Text 2", "Zum Vergleichen", 4) + "</div></div>" +
    '<div class="card" id="tvDat" hidden><label class="fld" for="tvWahl">Heruntergeladene Datei</label><input type="file" id="tvWahl">' +
      '<div id="tvDatei"></div><div id="tvBalken" class="tv-bal" hidden><i id="tvBal"></i></div><div id="tvStopF" hidden><span id="tvProz" class="muted">0 %</span> <button type="button" class="btn text" id="tvStop">Abbrechen</button></div>' +
      feld("tvSoll", "tvLeerS", "Prüfsumme von der Webseite (SHA-256)", "64 Zeichen, zum Beispiel 9f86d081…", 3) + "</div>" +
    '<div class="card" id="tvAus"></div>' +
    '<p class="muted tv-k" id="tvHin"></p>';

  function anzeigen() {
    var l = root.querySelectorAll("[data-a]"), i, t = art === "text";
    for (i = 0; i < l.length; i++) { l[i].setAttribute("aria-pressed", l[i].getAttribute("data-a") === art ? "true" : "false"); }
    $id("tvText").hidden = !t; $id("tvDat").hidden = t;
    $id("tvHin").textContent = (t ? "Jedes Zeichen zählt, auch Groß und Klein. Nur Leerzeichen und Umbrüche ganz am Anfang und Ende werden ignoriert. " :
      "Stammt die Prüfsumme von derselben Seite wie die Datei, fallen beschädigte Downloads auf, aber nicht unbedingt eine manipulierte Seite. ") + "Alles bleibt auf deinem Gerät, nichts wird gespeichert.";
    neu();
  }
  function neu() { if (art === "text") { vergleichen(); } else { pruefen(); } }
  function setzen(id, s) { $id(id).value = s; neu(); }

  root.addEventListener("input", function (e) {
    if (e.target.nodeName !== "TEXTAREA") { return; }
    clearTimeout(timer);
    timer = setTimeout(neu, e.target.value.length > 5000 || IE ? 300 : 60);
  }, false);
  $id("tvWahl").addEventListener("change", function () { if (this.files && this.files[0]) { lesen(this.files[0]); } }, false);
  root.addEventListener("click", function (e) {
    var b = e.target, x;
    while (b && b !== root && b.nodeName !== "BUTTON") { b = b.parentNode; }
    if (!b || b === root) { return; }
    if (b.getAttribute("data-a")) { art = b.getAttribute("data-a"); anzeigen(); }
    else if (b.getAttribute("data-leer")) { x = b.getAttribute("data-leer"); setzen(x, ""); $id(x).focus(); }
    else if (b.getAttribute("data-ein")) {
      x = b.getAttribute("data-ein");
      if (ieEin) { setzen(x, w.clipboardData.getData("Text") || ""); return; }
      w.navigator.clipboard.readText().then(function (s) { if (s) { setzen(x, s); } else { toast("In der Zwischenablage ist kein Text"); } }, function () { toast("Der Browser erlaubt das nicht, bitte von Hand einfügen"); $id(x).focus(); });
    }
    else if (b.getAttribute("data-auf")) { b.nextSibling.hidden = false; b.parentNode.removeChild(b); }
    else if (b.id === "tvKop") { copy(datei.hash); }
    else if (b.id === "tvStop") { lauf++; datei = null; $id("tvWahl").value = ""; pruefen(); }
  }, false);

  anzeigen();
})();
