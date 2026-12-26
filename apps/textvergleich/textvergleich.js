/* Text-Vergleich (ES5, in beiden Sammlungen gleich): zwei Codes oder Texte auf Unterschiede prüfen, dazu die Prüfsumme einer Datei (MD5, SHA, SHA-3, BLAKE2b, CRC32).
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

  /* ---------- Prüfsummen (MD5: RFC 1321, SHA: FIPS 180-4, SHA-3: FIPS 202, BLAKE2b: RFC 7693), stückweise, damit auch große Dateien gehen ---------- */
  var K = new Int32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    /* ab hier nur SHA-384 und SHA-512; deren Konstanten beginnen mit denen von SHA-256 */
    0xca273ece, 0xd186b8c7, 0xeada7dd6, 0xf57d4f7f, 0x06f067aa, 0x0a637dc5, 0x113f9804, 0x1b710b35, 0x28db77f5, 0x32caab7b, 0x3c9ebe0a, 0x431d67c4,
    0x4cc5d4be, 0x597f299c, 0x5fcb6fab, 0x6c44198c]);
  var KL = new Int32Array([0xd728ae22, 0x23ef65cd, 0xec4d3b2f, 0x8189dbbc, 0xf348b538, 0xb605d019, 0xaf194f9b, 0xda6d8118, 0xa3030242, 0x45706fbe, 0x4ee4b28c, 0xd5ffb4e2,
    0xf27b896f, 0x3b1696b1, 0x25c71235, 0xcf692694, 0x9ef14ad2, 0x384f25e3, 0x8b8cd5b5, 0x77ac9c65, 0x592b0275, 0x6ea6e483, 0xbd41fbd4, 0x831153b5,
    0xee66dfab, 0x2db43210, 0x98fb213f, 0xbeef0ee4, 0x3da88fc2, 0x930aa725, 0xe003826f, 0x0a0e6e70, 0x46d22ffc, 0x5c26c926, 0x5ac42aed, 0x9d95b3df,
    0x8baf63de, 0x3c77b2a8, 0x47edaee6, 0x1482353b, 0x4cf10364, 0xbc423001, 0xd0f89791, 0x0654be30, 0xd6ef5218, 0x5565a910, 0x5771202a, 0x32bbd1b8,
    0xb8d2d0c8, 0x5141ab53, 0xdf8eeb99, 0xe19b48a8, 0xc5c95a63, 0xe3418acb, 0x7763e373, 0xd6b2b8a3, 0x5defb2fc, 0x43172f60, 0xa1f0ab72, 0x1a6439ec,
    0x23631e28, 0xde82bde9, 0xb2c67915, 0xe372532b, 0xea26619c, 0x21c0c207, 0xcde0eb1e, 0xee6ed178, 0x72176fba, 0xa2c898a6, 0xbef90dae, 0x131c471b,
    0x23047d84, 0x40c72493, 0x15c9bebc, 0x9c100d4c, 0xcb3e42b6, 0xfc657e2a, 0x3ad6faec, 0x4a475817]);
  var KM = new Int32Array(64), SM = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  (function () { for (var i = 0; i < 64; i++) { KM[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296); } })();
  var W = new Int32Array(80), WL = new Int32Array(80);

  /* Je Verfahren: Startwerte, Blockgröße, Länge des Ergebnisses in 32-Bit-Worten und die Rechnung über ganze Blöcke */
  function md5(H, u, von, bis) {
    var i, j, a, b, c, e, f, g, x, r;
    for (i = von; i < bis; i += 64) {
      for (j = 0; j < 16; j++) { x = i + j * 4; W[j] = u[x] | u[x + 1] << 8 | u[x + 2] << 16 | u[x + 3] << 24; }
      a = H[0]; b = H[1]; c = H[2]; e = H[3];
      for (j = 0; j < 64; j++) {
        if (j < 16) { f = b & c | ~b & e; g = j; } else if (j < 32) { f = e & b | ~e & c; g = 5 * j + 1 & 15; } else if (j < 48) { f = b ^ c ^ e; g = 3 * j + 5 & 15; } else { f = c ^ (b | ~e); g = 7 * j & 15; }
        f = f + a + KM[j] + W[g] | 0; r = SM[(j >> 4) * 4 + (j & 3)];
        a = e; e = c; c = b; b = b + (f << r | f >>> 32 - r) | 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += e;
    }
  }
  function sha1(H, u, von, bis) {
    var i, j, a, b, c, l, e, f, x;
    for (i = von; i < bis; i += 64) {
      for (j = 0; j < 16; j++) { x = i + j * 4; W[j] = u[x] << 24 | u[x + 1] << 16 | u[x + 2] << 8 | u[x + 3]; }
      for (j = 16; j < 80; j++) { x = W[j - 3] ^ W[j - 8] ^ W[j - 14] ^ W[j - 16]; W[j] = x << 1 | x >>> 31; }
      a = H[0]; b = H[1]; c = H[2]; l = H[3]; e = H[4];
      for (j = 0; j < 80; j++) {
        f = j < 20 ? (b & c | ~b & l) + 0x5a827999 : j < 40 ? (b ^ c ^ l) + 0x6ed9eba1 : j < 60 ? (b & c | b & l | c & l) - 0x70e44324 : (b ^ c ^ l) - 0x359d3e2a;
        x = (a << 5 | a >>> 27) + f + e + W[j] | 0;
        e = l; l = c; c = b << 30 | b >>> 2; b = a; a = x;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += l; H[4] += e;
    }
  }
  function sha256(H, u, von, bis) {
    var i, j, a, b, c, e, f, g, h, l, x, y, t1, t2;
    for (i = von; i < bis; i += 64) {
      for (j = 0; j < 16; j++) { x = i + j * 4; W[j] = u[x] << 24 | u[x + 1] << 16 | u[x + 2] << 8 | u[x + 3]; }
      for (j = 16; j < 64; j++) {
        x = W[j - 15]; y = W[j - 2];
        W[j] = W[j - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + W[j - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0;
      }
      a = H[0]; b = H[1]; c = H[2]; l = H[3]; e = H[4]; f = H[5]; g = H[6]; h = H[7];
      for (j = 0; j < 64; j++) {
        t1 = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[j] + W[j] | 0;
        t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
        h = g; g = f; f = e; e = l + t1 | 0; l = c; c = b; b = a; a = t1 + t2 | 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += l; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
  }
  /* 64-Bit-Zahlen als zwei Hälften: xh oben, xl unten; der Übertrag kommt aus der Summe der unteren Hälften */
  function sha512(H, u, von, bis) {
    var i, j, x, s, ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl, xh, xl, yh, yl, th, tl;
    for (i = von; i < bis; i += 128) {
      for (j = 0; j < 16; j++) {
        x = i + j * 8;
        W[j] = u[x] << 24 | u[x + 1] << 16 | u[x + 2] << 8 | u[x + 3]; WL[j] = u[x + 4] << 24 | u[x + 5] << 16 | u[x + 6] << 8 | u[x + 7];
      }
      for (j = 16; j < 80; j++) {
        xh = W[j - 15]; xl = WL[j - 15]; yh = W[j - 2]; yl = WL[j - 2];
        s = (((xl >>> 1 | xh << 31) ^ (xl >>> 8 | xh << 24) ^ (xl >>> 7 | xh << 25)) >>> 0) + (((yl >>> 19 | yh << 13) ^ (yh >>> 29 | yl << 3) ^ (yl >>> 6 | yh << 26)) >>> 0) + (WL[j - 7] >>> 0) + (WL[j - 16] >>> 0);
        W[j] = ((xh >>> 1 | xl << 31) ^ (xh >>> 8 | xl << 24) ^ xh >>> 7) + ((yh >>> 19 | yl << 13) ^ (yl >>> 29 | yh << 3) ^ yh >>> 6) + W[j - 7] + W[j - 16] + (s / 4294967296 | 0) | 0;
        WL[j] = s | 0;
      }
      ah = H[0]; al = H[1]; bh = H[2]; bl = H[3]; ch = H[4]; cl = H[5]; dh = H[6]; dl = H[7]; eh = H[8]; el = H[9]; fh = H[10]; fl = H[11]; gh = H[12]; gl = H[13]; hh = H[14]; hl = H[15];
      for (j = 0; j < 80; j++) {
        s = (hl >>> 0) + (((el >>> 14 | eh << 18) ^ (el >>> 18 | eh << 14) ^ (eh >>> 9 | el << 23)) >>> 0) + ((el & fl ^ ~el & gl) >>> 0) + (KL[j] >>> 0) + (WL[j] >>> 0);
        th = hh + ((eh >>> 14 | el << 18) ^ (eh >>> 18 | el << 14) ^ (el >>> 9 | eh << 23)) + (eh & fh ^ ~eh & gh) + K[j] + W[j] + (s / 4294967296 | 0) | 0; tl = s | 0;
        s = (((al >>> 28 | ah << 4) ^ (ah >>> 2 | al << 30) ^ (ah >>> 7 | al << 25)) >>> 0) + ((al & bl ^ al & cl ^ bl & cl) >>> 0);
        yh = ((ah >>> 28 | al << 4) ^ (al >>> 2 | ah << 30) ^ (al >>> 7 | ah << 25)) + (ah & bh ^ ah & ch ^ bh & ch) + (s / 4294967296 | 0) | 0; yl = s | 0;
        hh = gh; hl = gl; gh = fh; gl = fl; fh = eh; fl = el;
        s = (dl >>> 0) + (tl >>> 0); eh = dh + th + (s / 4294967296 | 0) | 0; el = s | 0;
        dh = ch; dl = cl; ch = bh; cl = bl; bh = ah; bl = al;
        s = (tl >>> 0) + (yl >>> 0); ah = th + yh + (s / 4294967296 | 0) | 0; al = s | 0;
      }
      x = [ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl];
      for (j = 0; j < 16; j += 2) { s = (H[j + 1] >>> 0) + (x[j + 1] >>> 0); H[j] += x[j] + (s / 4294967296 | 0); H[j + 1] = s | 0; }
    }
  }
  /* SHA-3: H hat 25 Felder zu 64 Bit, jeweils erst die untere, dann die obere Hälfte */
  var RCL = new Int32Array([0x1, 0x8082, 0x808a, 0x80008000, 0x808b, 0x80000001, 0x80008081, 0x8009, 0x8a, 0x88, 0x80008009, 0x8000000a, 0x8000808b, 0x8b, 0x8089, 0x8003, 0x8002, 0x80, 0x800a, 0x8000000a, 0x80008081, 0x8080, 0x80000001, 0x80008008]);
  var RCH = [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1];
  var DREH = [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44], ZIEL = [10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1];
  var C = new Int32Array(10);
  function keccak(H) {
    var n, i, j, a, b, l, h, x, y, q;
    for (n = 0; n < 24; n++) {
      for (i = 0; i < 10; i++) { C[i] = H[i] ^ H[i + 10] ^ H[i + 20] ^ H[i + 30] ^ H[i + 40]; }
      for (i = 0; i < 10; i += 2) {
        a = (i + 8) % 10; b = (i + 2) % 10;
        l = C[a] ^ (C[b] << 1 | C[b + 1] >>> 31); h = C[a + 1] ^ (C[b + 1] << 1 | C[b] >>> 31);
        for (j = i; j < 50; j += 10) { H[j] ^= l; H[j + 1] ^= h; }
      }
      l = H[2]; h = H[3];
      for (i = 0; i < 24; i++) {
        j = ZIEL[i] * 2; q = DREH[i]; x = H[j]; y = H[j + 1];
        if (q >= 32) { a = l; l = h; h = a; q -= 32; }
        H[j] = l << q | h >>> 32 - q; H[j + 1] = h << q | l >>> 32 - q;
        l = x; h = y;
      }
      for (j = 0; j < 50; j += 10) {
        for (i = 0; i < 10; i++) { C[i] = H[j + i]; }
        for (i = 0; i < 10; i++) { H[j + i] ^= ~C[(i + 2) % 10] & C[(i + 4) % 10]; }
      }
      H[0] ^= RCL[n]; if (RCH[n]) { H[1] ^= 0x80000000; }
    }
  }
  function sha3(H, u, von, bis, v) {
    var i, j, x;
    for (i = von; i < bis; i += v.blk) {
      for (j = 0; j < v.blk / 4; j++) { x = i + j * 4; H[j] ^= u[x] | u[x + 1] << 8 | u[x + 2] << 16 | u[x + 3] << 24; }
      keccak(H);
    }
  }
  /* BLAKE2b mit 512 Bit; H[16] und H[17] zählen die Bytes; „bytes“ gibt es nur beim letzten Block */
  var IV = [0xf3bcc908, 0x6a09e667, 0x84caa73b, 0xbb67ae85, 0xfe94f82b, 0x3c6ef372, 0x5f1d36f1, 0xa54ff53a, 0xade682d1, 0x510e527f, 0x2b3e6c1f, 0x9b05688c, 0xfb41bd6b, 0x1f83d9ab, 0x137e2179, 0x5be0cd19];
  var SIGMA = ["0123456789abcdef", "ea489fd61c02b753", "b8c052fdae367194", "7931dcbe265a40f8", "905724afe1bc683d", "2c6a0b834d75fe19", "c51fed4a0763928b", "db7ec13950f4862a", "6fe9b308c2d714a5", "a2847615fb9e3cd0"].map(function (z) { return z.split("").map(function (c) { return parseInt(c, 16) * 2; }); });
  var V = new Int32Array(32), M = new Int32Array(32);
  function misch(a, b, c, e, x, y) {
    var s, l, h;
    s = (V[a] >>> 0) + (V[b] >>> 0) + (M[x] >>> 0); V[a + 1] = V[a + 1] + V[b + 1] + M[x + 1] + (s / 4294967296 | 0); V[a] = s | 0;
    l = V[e] ^ V[a]; h = V[e + 1] ^ V[a + 1]; V[e] = h; V[e + 1] = l;
    s = (V[c] >>> 0) + (V[e] >>> 0); V[c + 1] = V[c + 1] + V[e + 1] + (s / 4294967296 | 0); V[c] = s | 0;
    l = V[b] ^ V[c]; h = V[b + 1] ^ V[c + 1]; V[b] = l >>> 24 | h << 8; V[b + 1] = h >>> 24 | l << 8;
    s = (V[a] >>> 0) + (V[b] >>> 0) + (M[y] >>> 0); V[a + 1] = V[a + 1] + V[b + 1] + M[y + 1] + (s / 4294967296 | 0); V[a] = s | 0;
    l = V[e] ^ V[a]; h = V[e + 1] ^ V[a + 1]; V[e] = l >>> 16 | h << 16; V[e + 1] = h >>> 16 | l << 16;
    s = (V[c] >>> 0) + (V[e] >>> 0); V[c + 1] = V[c + 1] + V[e + 1] + (s / 4294967296 | 0); V[c] = s | 0;
    l = V[b] ^ V[c]; h = V[b + 1] ^ V[c + 1]; V[b] = l << 1 | h >>> 31; V[b + 1] = h << 1 | l >>> 31;
  }
  function blake2b(H, u, von, bis, v, bytes) {
    var i, j, x, t, g;
    for (i = von; i < bis; i += 128) {
      for (j = 0; j < 32; j++) { x = i + j * 4; M[j] = u[x] | u[x + 1] << 8 | u[x + 2] << 16 | u[x + 3] << 24; }
      t = (H[16] >>> 0) + (bytes === undefined ? 128 : bytes); H[17] += t / 4294967296 | 0; H[16] = t | 0;
      for (j = 0; j < 16; j++) { V[j] = H[j]; V[j + 16] = IV[j]; }
      V[24] ^= H[16]; V[25] ^= H[17];
      if (bytes !== undefined) { V[28] = ~V[28]; V[29] = ~V[29]; }
      for (j = 0; j < 12; j++) {
        g = SIGMA[j % 10];
        misch(0, 8, 16, 24, g[0], g[1]); misch(2, 10, 18, 26, g[2], g[3]); misch(4, 12, 20, 28, g[4], g[5]); misch(6, 14, 22, 30, g[6], g[7]);
        misch(0, 10, 20, 30, g[8], g[9]); misch(2, 12, 22, 24, g[10], g[11]); misch(4, 14, 16, 26, g[12], g[13]); misch(6, 8, 18, 28, g[14], g[15]);
      }
      for (j = 0; j < 16; j++) { H[j] ^= V[j] ^ V[j + 16]; }
    }
  }
  var TAB = new Int32Array(256);
  (function () { for (var i = 0, j, c; i < 256; i++) { c = i; for (j = 0; j < 8; j++) { c = c & 1 ? c >>> 1 ^ 0xedb88320 : c >>> 1; } TAB[i] = c; } })();
  function crc32(H, u, von, bis) { var c = H[0], i; for (i = von; i < bis; i++) { c = TAB[(c ^ u[i]) & 255] ^ c >>> 8; } H[0] = c; }

  var VERF = {
    "CRC32": { r: crc32, h: [0xffffffff], blk: 1, w: 1, art: "crc" },
    "MD5": { r: md5, h: [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476], blk: 64, w: 4, le: true, alt: true },
    "SHA-1": { r: sha1, h: [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0], blk: 64, w: 5, alt: true },
    "SHA-224": { r: sha256, h: [0xc1059ed8, 0x367cd507, 0x3070dd17, 0xf70e5939, 0xffc00b31, 0x68581511, 0x64f98fa7, 0xbefa4fa4], blk: 64, w: 7 },
    "SHA-256": { r: sha256, h: [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], blk: 64, w: 8 },
    "SHA-384": { r: sha512, h: [0xcbbb9d5d, 0xc1059ed8, 0x629a292a, 0x367cd507, 0x9159015a, 0x3070dd17, 0x152fecd8, 0xf70e5939, 0x67332667, 0xffc00b31, 0x8eb44a87, 0x68581511, 0xdb0c2e0d, 0x64f98fa7, 0x47b5481d, 0xbefa4fa4], blk: 128, w: 12 },
    "SHA-512": { r: sha512, h: [0x6a09e667, 0xf3bcc908, 0xbb67ae85, 0x84caa73b, 0x3c6ef372, 0xfe94f82b, 0xa54ff53a, 0x5f1d36f1, 0x510e527f, 0xade682d1, 0x9b05688c, 0x2b3e6c1f, 0x1f83d9ab, 0xfb41bd6b, 0x5be0cd19, 0x137e2179], blk: 128, w: 16 },
    "SHA3-256": { r: sha3, h: 50, blk: 136, w: 8, le: true, art: "sha3" },
    "SHA3-512": { r: sha3, h: 50, blk: 72, w: 16, le: true, art: "sha3" },
    "BLAKE2b": { r: blake2b, h: IV.concat([0, 0]), blk: 128, w: 16, le: true, art: "blake" }
  };
  VERF.BLAKE2b.h[0] ^= 0x01010040;                              // 64 Bytes Ergebnis, kein Schlüssel
  /* Reihenfolge nach Stärke; bei gleicher Länge gilt beim Erkennen das üblichere Verfahren, es steht hier zuerst */
  var NAMEN = ["CRC32", "MD5", "SHA-1", "SHA-224", "SHA-256", "SHA-384", "SHA-512", "SHA3-256", "SHA3-512", "BLAKE2b"];
  /* Auswahlliste: die gängigen vor den seltenen, jeweils alphabetisch (Wunsch von Meckes, 26.12.2026) */
  var AUSWAHL = [["Gängig", ["MD5", "SHA-1", "SHA-256", "SHA-384", "SHA-512"]], ["Seltener", ["BLAKE2b", "CRC32", "SHA-224", "SHA3-256", "SHA3-512"]]];
  function laenge(n) { return VERF[n].w * 8; }
  function mitLaenge(n) { return NAMEN.filter(function (x) { return laenge(x) === n; }); }

  function Summe(name) {
    var v = VERF[name], H = new Int32Array(v.h);
    /* Alle Stücke außer dem letzten müssen ein Vielfaches der Blockgröße lang sein */
    this.dazu = function (u) { v.r(H, u, 0, u.length, v); };
    this.ende = function (u, gesamt) {
      var voll = u.length - u.length % v.blk, r, n, x, hi = Math.floor(gesamt / 536870912), lo = gesamt * 8 % 4294967296, i, z, o = "";
      if (v.art === "blake" && voll === u.length && voll) { voll -= v.blk; }            // der letzte Block zählt extra, auch wenn er voll ist
      r = u.length - voll;
      n = v.art || r < v.blk - v.blk / 8 ? v.blk : 2 * v.blk; x = new Uint8Array(n);
      v.r(H, u, 0, voll, v);
      for (i = 0; i < r; i++) { x[i] = u[voll + i]; }
      if (v.art === "crc") { H[0] = ~H[0]; }
      else if (v.art === "blake") { v.r(H, x, 0, n, v, r); }
      else if (v.art === "sha3") { x[r] = 6; x[n - 1] |= 128; v.r(H, x, 0, n, v); }
      else {
        x[r] = 128;
        for (i = 0; i < 4; i++) {
          if (v.le) { x[n - 8 + i] = lo >>> 8 * i & 255; x[n - 4 + i] = hi >>> 8 * i & 255; }
          else { x[n - 8 + i] = hi >>> 24 - 8 * i & 255; x[n - 4 + i] = lo >>> 24 - 8 * i & 255; }
        }
        v.r(H, x, 0, n, v);
      }
      for (i = 0; i < v.w; i++) {
        z = H[i]; if (v.le) { z = z << 24 | (z & 65280) << 8 | z >>> 8 & 65280 | z >>> 24; }
        o += ("0000000" + (z >>> 0).toString(16)).slice(-8);
      }
      return o;
    };
  }

  var verf = "SHA-256", datei = null, lauf = 0, STUECK = 4194304;            // Bytes je Leseschritt, abgerundet auf ganze Blöcke
  function groesse(n) { return n < 1000 ? n + " Bytes" : n < 1e6 ? nf(n / 1e3, 1) + " kB" : n < 1e9 ? nf(n / 1e6, 1) + " MB" : nf(n / 1e9, 2) + " GB"; }
  function neueDatei(f) { datei = { f: f, name: f.name, n: f.size, hash: {}, fehler: "" }; rechnen(); }
  /* Fortschritt nur bei Dateien aus mehreren Stücken sichtbar; jedes Verfahren wird je Datei nur einmal gerechnet */
  function rechnen() {
    var nr = ++lauf, name = verf, dat = datei, f = dat && dat.f, s, pos = 0, schritt = STUECK - STUECK % VERF[name].blk;
    if (!dat || dat.fehler || dat.hash[name]) { pruefen(); return; }
    s = new Summe(name);
    function weit() { $id("tvBal").style.width = (f.size ? pos / f.size * 100 : 0) + "%"; $id("tvProz").textContent = Math.floor(f.size ? pos / f.size * 100 : 0) + " %"; }
    function weiter() {
      var r = new FileReader(), bis = Math.min(pos + schritt, f.size);
      r.onload = function () {
        var u;
        if (nr !== lauf) { return; }                            // andere Datei, anderes Verfahren oder abgebrochen
        u = new Uint8Array(r.result);
        if (u.length !== bis - pos) { r.onerror(); return; }
        pos = bis;
        if (pos < f.size) { s.dazu(u); weit(); weiter(); }
        else { dat.hash[name] = s.ende(u, f.size); pruefen(); }
      };
      r.onerror = function () { if (nr === lauf) { dat.fehler = "Die Datei ließ sich nicht lesen. Wähle sie bitte noch einmal aus."; pruefen(); } };
      r.readAsArrayBuffer(f.slice(pos, bis));
    }
    weit(); pruefen(); weiter();
  }
  /* Alle Prüfsummen im eingefügten Text. Acht Zeichen (CRC32) nur, wenn sonst nichts da steht oder CRC32 gewählt ist, denn so sieht auch ein Datum aus. */
  function gefunden(v) {
    var re = /(^|[^0-9a-f])([0-9a-f]{8,128})(?![0-9a-f])/gi, m, o = [], g;
    if (v.length > MAX) { return o; }
    while ((m = re.exec(v))) { if (mitLaenge(m[2].length).length && (m[2].length > 8 || verf === "CRC32")) { o.push(m[2].toLowerCase()); } }
    g = v.replace(/^(MD5|SHA3-\d+|SHA-?\d+|BLAKE2b(-512)?|CRC-?32)\s*[:=]?/i, "").replace(/^\s*0x/i, "").replace(/[\s:\-]/g, "").toLowerCase();
    if (!o.length && /^[0-9a-f]+$/.test(g) && mitLaenge(g.length).length) { o.push(g); }
    return o;
  }
  /* Nach dem Einfügen: passt nichts zum gewählten Verfahren, das stärkste vorhandene nehmen */
  function erkennen() {
    var l = gefunden(rand($id("tvSoll").value)), i, best = -1;
    for (i = 0; i < l.length; i++) { if (l[i].length === laenge(verf)) { pruefen(); return; } best = Math.max(best, NAMEN.indexOf(mitLaenge(l[i].length)[0])); }
    if (best >= 0) { verf = NAMEN[best]; rechnen(); } else { pruefen(); }
  }
  function aufzaehlen(l) { return l.length > 1 ? l.slice(0, -1).join(", ") + " oder " + l[l.length - 1] : l[0]; }
  function pruefen() {
    var v = rand($id("tvSoll").value), aus = $id("tvAus"), kopf = $id("tvDatei"), hash = datei && datei.hash[verf] || "", alle, passend, e, auch;
    $id("tvVerf").value = verf;
    $id("tvAlt").textContent = verf === "CRC32" ? "CRC32 findet nur Übertragungsfehler, vor Fälschungen schützt es nicht." : VERF[verf].alt ? verf + " gilt als unsicher: Beschädigte Downloads fallen damit auf, gezielte Fälschungen unter Umständen nicht. Gibt die Webseite auch SHA-256 an, nimm lieber das." : "";
    $id("tvLeerS").disabled = !$id("tvSoll").value;
    $id("tvBalken").hidden = $id("tvStopF").hidden = !datei || !!hash || !!datei.fehler;
    kopf.innerHTML = !datei ? "" : "<b>" + esc(datei.name) + "</b> <span class=\"muted\">" + groesse(datei.n) + "</span>" +
      (hash ? '<div class="muted tv-k">' + verf + '-Prüfsumme</div><div class="mono tv-ha">' + hash + '</div><button type="button" class="btn tonal" id="tvKop">Kopieren</button>' : "");
    if (datei && datei.fehler) { aus.innerHTML = '<p class="err tv-leer">' + datei.fehler + "</p>"; return; }
    if (!datei || !hash || !v) {
      aus.innerHTML = '<p class="muted tv-leer">' + (!datei ? "Wähle zuerst eine Datei aus." : !hash ? "Die Prüfsumme wird berechnet …" : "Füge jetzt die Prüfsumme von der Webseite ein.") + "</p>"; return;
    }
    if (v.length > MAX) { aus.innerHTML = '<p class="err tv-leer">Das ist zu lang für eine Prüfsumme.</p>'; return; }
    alle = gefunden(v);
    passend = alle.filter(function (x) { return x.length === laenge(verf); });
    auch = mitLaenge(laenge(verf)).filter(function (x) { return x !== verf; });
    auch = auch.length ? ["Genauso lang sind Prüfsummen nach " + auch.join(" und ") + ". Steht auf der Webseite ein anderes Verfahren, wähle es oben aus."] : [];
    if (passend.indexOf(hash) >= 0) {
      aus.innerHTML = urteil("ok", "Gleich", ["Die Datei passt zu " + (passend.length > 1 ? "einer der " + passend.length + " eingefügten " + verf + "-Prüfsummen." : "dieser " + verf + "-Prüfsumme.")]); return;
    }
    if (passend.length > 1) { aus.innerHTML = urteil("err", "Nicht gleich", ["Keine der " + passend.length + " eingefügten " + verf + "-Prüfsummen passt zu dieser Datei."].concat(auch)); return; }
    if (passend.length) {
      e = einzeilig(passend[0], hash);
      aus.innerHTML = urteil("err", "Nicht gleich", ["Die Datei passt nicht zu dieser " + verf + "-Prüfsumme. Vielleicht ist es eine andere Version, oder sie kam beschädigt an. Lade sie am besten noch einmal herunter."].concat(auch)) +
        e.h.replace("Oben Text 1", "Oben die Prüfsumme von der Webseite").replace("unten Text 2", "unten die der Datei").replace(/<ul class="tv-li">.*$/, ""); return;
    }
    aus.innerHTML = '<div class="tv-u wn" role="status">Kein Vergleich möglich</div><p class="tv-s">' + (alle.length ? "Der Länge nach ist das eine Prüfsumme nach " + aufzaehlen(mitLaenge(alle[0].length)) + ". Wähle oben " + (mitLaenge(alle[0].length).length > 1 ? "das passende Verfahren" : mitLaenge(alle[0].length)[0]) + " aus." :
      "Das ist keine vollständige Prüfsumme. Nach " + verf + " hat sie " + laenge(verf) + " Zeichen, nur Ziffern und die Buchstaben a bis f.") + "</p>";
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
      feld("tvSoll", "tvLeerS", "Prüfsumme von der Webseite", "Das Verfahren wird an der Länge erkannt", 3) +
      '<label class="fld tv-vf" for="tvVerf">Verfahren</label><select id="tvVerf">' + AUSWAHL.map(function (g) { return '<optgroup label="' + g[0] + '">' + g[1].map(function (n) { return "<option>" + n + "</option>"; }).join("") + "</optgroup>"; }).join("") + '</select><p class="muted tv-k" id="tvAlt"></p></div>' +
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
  function setzen(id, s) { $id(id).value = s; if (id === "tvSoll") { erkennen(); } else { neu(); } }

  root.addEventListener("input", function (e) {
    if (e.target.nodeName !== "TEXTAREA") { return; }
    clearTimeout(timer);
    timer = setTimeout(e.target.id === "tvSoll" ? erkennen : neu, e.target.value.length > 5000 || IE ? 300 : 60);
  }, false);
  $id("tvWahl").addEventListener("change", function () { if (this.files && this.files[0]) { neueDatei(this.files[0]); } }, false);
  $id("tvVerf").addEventListener("change", function () { verf = this.value; rechnen(); }, false);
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
    else if (b.id === "tvKop") { copy(datei.hash[verf]); }
    else if (b.id === "tvStop") { lauf++; datei = null; $id("tvWahl").value = ""; pruefen(); }
  }, false);

  anzeigen();
})();
