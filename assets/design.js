/* edding – Design und Farben (Holo, Neutral, Metro). Reines ES5, läuft auch im IE11 auf Windows Phone 8.1.
   Diese Datei ist in allen Repos (Server-Startseite, systemtools-web, WP-web.apps, Datenschutzerklaerungen)
   identisch. Im <head> VOR allen anderen Skripten und Stylesheets einbinden, damit nichts aufblitzt.

   Geräteklassen und erlaubte Designs:
     desktop  Maus als Hauptzeiger        Holo (Standard), Neutral, Metro
     mobile   Touch als Hauptzeiger       Holo, Neutral (Standard), Metro
     legacy   IE11 / Windows Phone 8.1    Neutral (Standard), Metro

   Gespeichert wird nur in diesem Browser und gilt für alle Seiten derselben Adresse:
     ui.design  gewähltes Design (fehlt = Standard der Geräteklasse)
     ui.accent  Akzentfarbe als #RRGGBB (fehlt = Navy #1F3A5F)
     ui.theme   system | light | dark (Holo ist immer dunkel)
     ui.oled    "1" = reines Schwarz im dunklen Neutral-Design
     ui.breit   Seiten mit voller Breite (Kopie der Liste aus der Verwaltung, siehe unten „Seitenbreite“)
   Eingestellt wird das auf der edding-Startseite (UI.palette). Zusätzlich steht das Design im Cookie "design",
   damit der Server die passende Startseite schickt.

   Ergebnis:
     <html> bekommt d-holo|d-neutral|d-metro, dev-desktop|dev-mobile|dev-legacy, ui-dark|ui-light,
     dazu „breit“, wenn die Seite laut Verwaltung die ganze Bildschirmbreite nutzt.
     UI.c      berechnete Farben des aktiven Designs (bg, sf, sf2, tx, mu, bd, ac, onac, act, onact, acs, link, ok, err, dark)
               ac ist die gewählte Akzentfarbe für Flächen (Schrift darauf: onac), act dieselbe als Schrift, Linie oder Balken, bei Bedarf heller oder dunkler
     UI.h      Holo-Farben, im Farbton der Akzentfarbe gedreht (hc Cyan, hp Pink, hg Gold, hv Violett, hi Tinte …)
     CSS-Variablen --ui-* und --h-* (nur neue Browser), UI.css(fn) für Regeln, die auch der IE11 braucht. */
(function (w, d) {
  /* eigene Adresse merken, um live.js aus demselben Ordner nachzuladen */
  var selfSrc = (function () { var c = d.currentScript, s = d.getElementsByTagName("script"); return (c && c.src) || (s.length ? s[s.length - 1].src : ""); })();
  "use strict";
  var NAMES = { holo: "Holo", neutral: "Neutral", metro: "Metro" };
  var ALLOWED = { desktop: ["holo", "neutral", "metro"], mobile: ["holo", "neutral", "metro"], legacy: ["neutral", "metro"] };
  var DEFAULT = { desktop: "holo", mobile: "neutral", legacy: "neutral" };
  var DEVNAME = { desktop: "Computer mit Maus", mobile: "Touch-Gerät", legacy: "älteres Gerät" };
  var DEFAULT_ACCENT = "#1F3A5F";
  var PRESETS = [["Navy", "#1F3A5F"], ["Lila", "#6750A4"], ["Blau", "#1B6EF3"], ["Grün", "#2E7D32"], ["Orange", "#E8710A"],
    ["Rot", "#C0362C"], ["Petrol", "#00696D"], ["Pink", "#B02A6F"], ["Bernstein", "#8C5000"]];

  function mq(q) { try { return !!(w.matchMedia && w.matchMedia(q).matches); } catch (e) { return false; } }
  function cssVars() { try { return !!(w.CSS && w.CSS.supports && w.CSS.supports("--a", "0")); } catch (e) { return false; } }
  function has(list, v) { for (var i = 0; i < list.length; i++) { if (list[i] === v) { return true; } } return false; }
  function ls(k, v) {
    try {
      if (v === undefined) { return w.localStorage.getItem(k); }
      if (v === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, v); }
    } catch (e) {}
    return null;
  }

  /* ---------- Farbrechnung ---------- */
  function hexToRgb(h) {
    h = String(h).replace("#", "");
    if (h.length === 3) { h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2); }
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(c) {
    var s = "#", i, v;
    for (i = 0; i < 3; i++) { v = Math.max(0, Math.min(255, Math.round(c[i]))).toString(16); s += v.length < 2 ? "0" + v : v; }
    return s;
  }
  function rgbToHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2, dd = mx - mn;
    if (dd) {
      s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }
  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    var a = s * Math.min(l, 1 - l);
    function f(n) { var k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }
    return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
  }
  function lum(hex) {
    var c = hexToRgb(hex), i, v, o = [];
    for (i = 0; i < 3; i++) { v = c[i] / 255; o.push(v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }
    return 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2];
  }
  function mix(a, b, t) {
    var x = hexToRgb(a), y = hexToRgb(b);
    return rgbToHex([x[0] * t + y[0] * (1 - t), x[1] * t + y[1] * (1 - t), x[2] * t + y[2] * (1 - t)]);
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /* Farbe als Schrift oder Linie auf bg: Der Farbton bleibt, nur die Helligkeit wandert, bis der Kontrast 4,5 erreicht ist.
     Reicht er schon (ab min, sonst 4,5), bleibt die Farbe genau gleich. */
  function readable(hex, bg, min) {
    var h = rgbToHsl(hexToRgb(hex)), up = lum(bg) < 0.18, l = h[2], o = hex;
    if (contrast(o, bg) >= (min || 4.5)) { return o; }
    while (contrast(o, bg) < 4.5 && (up ? l < 100 : l > 0)) { l += up ? 1 : -1; o = hslToHex(h[0], h[1], l); }
    return o;
  }
  function validHex(v) { return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v); }

  /* ---------- Gerät und gespeicherte Wahl ---------- */
  var ua = (w.navigator && w.navigator.userAgent) || "";
  var legacy = /Windows Phone|IEMobile|Trident\/|MSIE /.test(ua) || !cssVars();
  var device = legacy ? "legacy" : (mq("(hover: hover) and (pointer: fine)") ? "desktop" : "mobile");
  var root = d.documentElement;

  var chosen = ls("ui.design");
  if (!has(ALLOWED[device], chosen)) { chosen = null; }
  /* Eigene Seiten können ein Standarddesign mitbringen (data-default-design): gilt, solange der Besucher
     selbst keins gewählt hat. Die Vorschau in der Verwaltung erzwingt eins (data-force-design).
     Beides ändert die gespeicherte Wahl und das Cookie nicht. */
  var pageDef = root.getAttribute("data-default-design"), force = root.getAttribute("data-force-design");
  var borrowed = (!chosen && has(ALLOWED[device], pageDef)) || has(ALLOWED[device], force);
  var design = has(ALLOWED[device], force) ? force : chosen || (has(ALLOWED[device], pageDef) ? pageDef : DEFAULT[device]);

  function setCookie(v) {
    try { d.cookie = "design=" + v + "; path=/; max-age=31536000; SameSite=Lax"; } catch (e) {}
  }
  if (!borrowed) { setCookie(design); }

  var P = {};
  function readPalette() {
    P.accent = validHex(ls("ui.accent")) ? ls("ui.accent").toUpperCase() : DEFAULT_ACCENT;
    P.theme = has(["system", "light", "dark"], ls("ui.theme")) ? ls("ui.theme") : "system";
    P.oled = ls("ui.oled") === "1";
  }
  readPalette();

  /* ---------- Holo: alle Farben um den Farbton der Akzentfarbe drehen ---------- */
  var HOLO = {
    hc: "#7cf7ff", hp: "#ff7ad9", hg: "#ffe27a", hv: "#8a7dff", hv2: "#c9b8ff", hp2: "#ff9ee4", hl: "#9cf9ff",
    hi: "#120f2b", hi2: "#2a2468", hi3: "#1d1a4a", hs: "#1b1740", hs2: "#262158", hs3: "#221d4c", hs4: "#17133a",
    hb: "#36306e", hsoft: "#2f2a6e", hcard: "#2b2570",
    ht: "#eef0ff", ht2: "#d9dbff", hm: "#a5a8d6", hf: "#7c7eb3",
    tt1: "#2449c9", tg1: "#5aa2ff", tt2: "#5a3d0a", tg2: "#ffd257", tt3: "#8f1569", tg3: "#ff6fd0",
    tt4: "#11663f", tg4: "#45e59a", tt5: "#0f5e6b", tg5: "#4fe3f0", tt6: "#4a24a8", tg6: "#a88bff",
    l1: "#5b3dff", l2: "#ff3fb8", l3: "#1fd6e6"
  };
  var HOLO_RGB = ["hc", "hp", "hg", "hv", "hi", "hm", "hs"];
  function holoPalette(accent) {
    var base = rgbToHsl(hexToRgb(DEFAULT_ACCENT))[0], hsl = rgbToHsl(hexToRgb(accent));
    var delta = accent === DEFAULT_ACCENT || hsl[1] < 8 ? 0 : hsl[0] - base;
    var o = {}, k, c;
    for (k in HOLO) {
      if (!Object.prototype.hasOwnProperty.call(HOLO, k)) { continue; }
      if (!delta) { o[k] = HOLO[k]; continue; }
      c = rgbToHsl(hexToRgb(HOLO[k]));
      var hue = (((c[0] + delta) % 360) + 360) % 360;
      // Dunkle Töne (Tinte, Flächen): etwas entsättigen und nie oliv/gelblich, das wirkt schmutzig.
      // Fällt der Ton dorthin (z. B. bei Orange), wird ein warmes Dunkelrotbraun daraus.
      if (c[2] < 32) {
        if (hue > 35 && hue < 85) { hue = 22; }
        o[k] = hslToHex(hue, Math.min(c[1], 40), c[2]);
      } else {
        o[k] = hslToHex(hue, c[1], c[2]);
      }
    }
    return o;
  }

  /* ---------- Farben je Design ---------- */
  var C = {}, H = {};
  function compute() {
    var sysDark = legacy || mq("(prefers-color-scheme: dark)");
    var dark = design === "holo" || P.theme === "dark" || (P.theme === "system" && sysDark);
    var t, ac;
    H = holoPalette(P.accent);
    if (design === "holo") {
      t = { bg: H.hi, sf: H.hs, sf2: H.hs2, tx: H.ht, mu: H.hm, bd: H.hb, ok: "#5ef0a0", err: "#ff8fa8" };
      ac = H.hc;
    } else if (design === "metro") {
      t = dark ? { bg: "#000000", sf: "#000000", sf2: "#1f1f1f", tx: "#ffffff", mu: "#a6a6a6", bd: "#4d4d4d", ok: "#60a917", err: "#e51400" }
               : { bg: "#ffffff", sf: "#ffffff", sf2: "#f0f0f0", tx: "#000000", mu: "#666666", bd: "#b3b3b3", ok: "#008a00", err: "#e51400" };
      ac = P.accent === DEFAULT_ACCENT ? "#1BA1E2" : P.accent;
    } else if (dark) {
      t = { bg: "#111316", sf: "#1b1e22", sf2: "#24282d", tx: "#e6e8eb", mu: "#9aa1aa", bd: "#30353b", ok: "#7bc47f", err: "#f08a80" };
      if (P.oled) { t.bg = "#000000"; t.sf = "#0b0b0c"; t.sf2 = "#151618"; t.bd = "#26292d"; }
      ac = P.accent;
      if (lum(ac) < 0.18) { var hs = rgbToHsl(hexToRgb(ac)); ac = hslToHex(hs[0], Math.min(hs[1], 70), 72); }
    } else {
      t = { bg: "#f5f6f8", sf: "#ffffff", sf2: "#eef0f3", tx: "#1a1c1f", mu: "#5d636b", bd: "#dde1e6", ok: "#2E7D32", err: "#C0362C" };
      ac = P.accent;
    }
    t.ac = ac;
    t.onac = lum(ac) > 0.4 ? "#111111" : "#ffffff";
    t.acs = design === "metro" ? t.sf2 : design === "holo" ? H.hsoft : mix(ac, t.bg, dark ? 0.30 : 0.14);
    t.link = design === "holo" ? H.hl : dark ? mix(ac, "#ffffff", design === "metro" ? 0.6 : 0.45) : ac;
    /* Akzentfarbe als Schrift, Linie oder Balken auf dem Hintergrund: act. ac bleibt genau die gewählte Farbe und gehört auf Flächen, mit onac als Schrift darauf. */
    var min = dark ? 4.5 : 2.8;   // hell weniger streng: Metro-Blau und Orange bleiben so, wie sie sind
    t.act = readable(ac, t.bg, min);
    t.onact = t.act === ac ? t.onac : lum(t.act) > 0.18 ? "#111111" : "#ffffff";
    t.link = readable(t.link, t.bg, min);
    t.dark = dark;
    t.design = design;
    t.accent = P.accent;
    C = t;
  }

  var listeners = [], cssFns = [];
  function rgbStr(hex) { return hexToRgb(hex).join(","); }
  function applyAll() {
    compute();
    root.className = (root.className || "").replace(/(^|\s)(d|dev|ui)-[a-z]+/g, "") +
      " d-" + design + " dev-" + device + (C.dark ? " ui-dark" : " ui-light") + (P.oled && design === "neutral" && C.dark ? " ui-oled" : "");
    if (!legacy && root.style.setProperty) {
      var k, v = { bg: C.bg, sf: C.sf, sf2: C.sf2, tx: C.tx, mu: C.mu, bd: C.bd, ac: C.ac, onac: C.onac, act: C.act, onact: C.onact, acs: C.acs, link: C.link, ok: C.ok, err: C.err };
      for (k in v) { if (Object.prototype.hasOwnProperty.call(v, k)) { root.style.setProperty("--ui-" + k, v[k]); } }
      root.style.setProperty("--ui-ac-rgb", rgbStr(C.ac)); root.style.setProperty("--ui-act-rgb", rgbStr(C.act));
      for (k in H) { if (Object.prototype.hasOwnProperty.call(H, k)) { root.style.setProperty("--h-" + k, H[k]); } }
      for (var i = 0; i < HOLO_RGB.length; i++) { root.style.setProperty("--h-" + HOLO_RGB[i] + "-rgb", rgbStr(H[HOLO_RGB[i]])); }
    }
    for (var j = 0; j < cssFns.length; j++) { inject(j); }
    var m = d.querySelector ? d.querySelector('meta[name="theme-color"]') : null;
    if (m) { m.setAttribute("content", C.bg); }
  }
  function inject(i) {
    var id = "ui-css-" + i, s = d.getElementById(id), txt = cssFns[i](C, H);
    if (!s) { s = d.createElement("style"); s.id = id; (d.head || d.getElementsByTagName("head")[0]).appendChild(s); }
    if (s.styleSheet) { s.styleSheet.cssText = txt; } else { s.innerHTML = ""; s.appendChild(d.createTextNode(txt)); }
  }
  applyAll();
  // Folgt dem System, solange "System" gewählt ist
  try {
    var mql = w.matchMedia && w.matchMedia("(prefers-color-scheme: dark)");
    var onSys = function () { if (P.theme === "system") { applyAll(); fire(); } };
    if (mql && mql.addEventListener) { mql.addEventListener("change", onSys); } else if (mql && mql.addListener) { mql.addListener(onSys); }
  } catch (e) {}
  // Andere Tabs derselben Adresse übernehmen die Wahl sofort
  if (w.addEventListener) {
    w.addEventListener("storage", function (e) {
      if (e.key && /^ui\.(accent|theme|oled)$/.test(e.key)) { readPalette(); applyAll(); fire(); }
    }, false);
  }
  function fire() { for (var i = 0; i < listeners.length; i++) { try { listeners[i](C, H); } catch (e) {} } }

  /* Auf dem eigenen Server läuft alles unter einer Adresse (Startseite "/", Ranglisten, Umfragen).
     Auf GitHub Pages oder githack gibt es keine Startseite und keine Ranglisten-Schnittstelle. */
  var onServer = /^https?:$/.test(w.location.protocol) &&
    !/(github\.io|githack\.com|githubusercontent\.com|jsdelivr\.net)$/i.test(w.location.hostname);

  /* ---------- Seitenbreite (Verwaltung → Seitenbreite) ----------
     Breite Seiten bekommen die Klasse „breit“ am <html>, die Regeln dazu stehen in site.css, style.css und designs.css.
     Seiten aus PHP bringen data-breite="1" oder "0" mit. Alle anderen fragen /api/inhalte.php?breite=1 und merken sich die Liste
     in ui.breit, damit beim nächsten Aufruf nichts springt. Ohne eigenen Server (GitHub Pages) bleibt alles schmal. */
  function pageId() {
    var p, m;
    try { p = decodeURIComponent(w.location.pathname).replace(/index\.html$/, ""); } catch (e) { return ""; }
    if (p === "/" || /^\/start\/[a-z]+\.html$/.test(p)) { return "start"; }
    if ((m = /^\/(ranglisten|profil|statistik|neu|impressum)\/$/.exec(p))) { return m[1]; }
    if ((m = /^\/Datenschutzerklaerungen\/([^\/]*)$/.exec(p))) { return "ds:" + (m[1] || "index.html"); }
    if ((m = /^\/(?:systemtools-web|WP-web\.apps)\/(.*)$/.exec(p))) {
      if (!m[1]) { return "apps"; }
      if (m[1] === "einstellungen/") { return "einstellungen"; }
      if ((m = /^(app|tool)s\/([^\/]+)\/$/.exec(m[1]))) { return m[1] + ":" + m[2]; }
    }
    return "";
  }
  function setWide(on) {
    var was = /(^|\s)breit(\s|$)/.test(root.className), e;
    if (was === on) { return; }
    root.className = on ? root.className + " breit" : root.className.replace(/(^|\s)breit(?=\s|$)/g, "");
    if (!d.body) { return; }
    /* Seite steht schon: Spielfelder neu ausmessen lassen */
    try { e = d.createEvent("Event"); e.initEvent("resize", false, false); w.dispatchEvent(e); } catch (x) {}
  }
  (function () {
    var fix = root.getAttribute("data-breite"), id = pageId(), x;
    if (fix !== null) { setWide(fix === "1"); return; }
    if (!onServer || !id) { return; }
    function use(s) { setWide(("|" + (s || "") + "|").indexOf("|" + id + "|") >= 0); }
    use(ls("ui.breit"));
    try {
      x = new XMLHttpRequest();
      x.open("GET", "/api/inhalte.php?breite=1&_=" + new Date().getTime(), true);
      x.onreadystatechange = function () {
        var r = null;
        if (x.readyState !== 4 || x.status !== 200) { return; }
        try { r = JSON.parse(x.responseText).breit.join("|"); } catch (e) { return; }
        ls("ui.breit", r || null); use(r);
      };
      x.send();
    } catch (e) {}
  })();

  /* Seiten, die es je Design als eigene Datei gibt (Startseite), tragen data-page-design.
     Passt es nicht, einmal neu laden: der Server liefert dann anhand des Cookies die richtige Fassung. */
  var page = root.getAttribute("data-page-design");
  if (page && page !== design && onServer) {
    var last = 0;
    try { last = +w.sessionStorage.getItem("ui.redirect") || 0; } catch (e) {}
    if (d.cookie.indexOf("design=" + design) >= 0 && new Date().getTime() - last > 5000) {
      try { w.sessionStorage.setItem("ui.redirect", String(new Date().getTime())); } catch (e) {}
      w.location.replace(root.getAttribute("data-page-home") || "/");
    }
  }

  function set(v) {
    /* Auf Seiten mit eigenem Standarddesign die Wahl immer merken, sonst greift wieder das Seiten-Design */
    ls("ui.design", !v || (v === DEFAULT[device] && !pageDef) ? null : v);
    setCookie(v || DEFAULT[device]);
    try { w.sessionStorage.removeItem("ui.redirect"); } catch (e) {}
    if (page) { w.location.replace(root.getAttribute("data-page-home") || "/"); } else { w.location.reload(); }
  }

  /* Farben ändern. Neue Browser übernehmen sofort, der IE11 lädt die Seite neu. */
  function setPalette(o) {
    if (o.accent !== undefined) { ls("ui.accent", !validHex(o.accent) || o.accent.toUpperCase() === DEFAULT_ACCENT ? null : o.accent.toUpperCase()); }
    if (o.theme !== undefined) { ls("ui.theme", o.theme === "system" ? null : o.theme); }
    if (o.oled !== undefined) { ls("ui.oled", o.oled ? "1" : null); }
    readPalette();
    if (legacy) { w.location.reload(); return; }
    applyAll(); fire();
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* Umschalter: Knöpfe für die erlaubten Designs in el einsetzen (Aussehen kommt vom jeweiligen Design) */
  var lastSw = null;   // zuletzt gezeichneter Umschalter: neu zeichnen, sobald live.js da ist (Schalter Systembenachrichtigung)
  function switcher(el, opts) {
    if (!el) { return; }
    opts = opts || {};
    lastSw = [el, opts];
    var list = ALLOWED[device], h = "", i;
    h += '<div class="ui-switch" role="group" aria-label="Design">';
    for (i = 0; i < list.length; i++) {
      h += '<button type="button" data-d="' + list[i] + '" aria-pressed="' + (list[i] === design ? "true" : "false") + '">' +
        NAMES[list[i]] + (list[i] === DEFAULT[device] ? '<span class="ui-std"> (Standard)</span>' : "") + "</button>";
    }
    h += "</div>";
    if (!opts.compact) {
      h += '<p class="ui-note">Standard für dieses Gerät (' + DEVNAME[device] + "): " + NAMES[DEFAULT[device]] +
        ". Die Wahl gilt für alle Seiten des Servers und wird nur in diesem Browser gespeichert.</p>";
      if (onServer) {
        var off = false;
        try { off = w.localStorage.getItem("live.notify") === "off"; } catch (e) {}
        h += '<div class="ui-switch ui-live" style="margin-top:4px" role="group" aria-label="Hinweise auf Spielersuche">' +
          '<button type="button" data-n="on" aria-pressed="' + !off + '">Hinweise an</button>' +
          '<button type="button" data-n="off" aria-pressed="' + off + '">Hinweise aus</button></div>' +
          '<p class="ui-note">Hinweis oben auf der Seite, wenn jemand bei einem Online-Spiel „Gegen Zufall“ einen Gegner sucht oder Fremde in seiner Runde mitspielen lässt. Kommt nicht, solange du selbst in einer Runde bist.</p>';
        /* Systembenachrichtigung (live.js): nur wenn Hinweise an sind und der Browser es kann */
        var L = w.EddingLive, sy = L && L.sys ? L.sys() : "na";
        if (!off && sy !== "na") {
          h += '<div class="ui-switch ui-live" style="margin-top:4px" role="group" aria-label="Systembenachrichtigung">' +
            '<button type="button" data-y="on" aria-pressed="' + (sy === "on") + '">Systembenachrichtigung an</button>' +
            '<button type="button" data-y="off" aria-pressed="' + (sy !== "on") + '">aus</button></div>' +
            '<p class="ui-note">' + (sy === "blocked" ? "Benachrichtigungen sind für diese Seite im Browser blockiert. Erlauben kannst du sie in den Einstellungen des Browsers (Website-Einstellungen)." :
            "Zusätzlich eine Benachrichtigung des Systems, wenn die Seite gerade nicht bedient wird (anderer Tab, anderes Fenster). Funktioniert nur, solange eine Seite dieses Servers offen ist; auf dem iPhone nur, wenn die Seite zum Home-Bildschirm hinzugefügt ist.") + "</p>";
        }
        h += '<div class="ui-push"></div>';   // Benachrichtigungen bei geschlossener Seite: füllt push.js, wenn es sie gibt
      }
    }
    el.innerHTML = h;
    var pu = el.querySelector ? el.querySelector(".ui-push") : null;
    var btns = el.getElementsByTagName("button");
    for (i = 0; i < btns.length; i++) {
      btns[i].onclick = function () {
        var n = this.getAttribute("data-n");
        if (n) {
          try { if (n === "off") { w.localStorage.setItem("live.notify", "off"); } else { w.localStorage.removeItem("live.notify"); } } catch (e) {}
          switcher(el, opts); return;
        }
        var y = this.getAttribute("data-y");
        if (y) {
          if (w.EddingLive && w.EddingLive.sysSet) { w.EddingLive.sysSet(y === "on", function () { switcher(el, opts); }); }
          return;
        }
        var v = this.getAttribute("data-d");
        if (v !== design) { set(v); }
      };
    }
    if (pu && w.EddingPush) { w.EddingPush.mount(pu); }
  }

  /* Farbwahl für die Startseite: Akzentfarbe, Hell/Dunkel, OLED-Schwarz */
  function palette(el) {
    if (!el) { return; }
    var picking = false;   // Farbe kommt gerade aus dem Feld „Eigene Farbe“
    /* Haken und eigene Farbe nachführen, ohne die Knöpfe neu zu bauen */
    function mark(lab) {
      var b = el.getElementsByTagName("button"), own = true, i, c;
      for (i = 0; i < b.length; i++) {
        c = b[i].getAttribute("data-c");
        if (c) { b[i].setAttribute("aria-pressed", c === P.accent ? "true" : "false"); if (c === P.accent) { own = false; } }
      }
      lab.setAttribute("aria-pressed", own ? "true" : "false");
      lab.style.background = own ? P.accent : "";
    }
    function draw() {
      var h = '<div class="ui-row"><span class="ui-lbl">Akzentfarbe</span><div class="ui-swatches" role="group" aria-label="Akzentfarbe">', i;
      for (i = 0; i < PRESETS.length; i++) {
        h += '<button type="button" class="ui-sw" data-c="' + PRESETS[i][1] + '" style="background:' + PRESETS[i][1] + '" title="' + PRESETS[i][0] +
          '" aria-label="' + PRESETS[i][0] + '" aria-pressed="' + (P.accent === PRESETS[i][1] ? "true" : "false") + '"></button>';
      }
      if (!legacy) {
        var own = true;
        for (i = 0; i < PRESETS.length; i++) { if (PRESETS[i][1] === P.accent) { own = false; } }
        h += '<label class="ui-sw ui-own" title="Eigene Farbe" aria-pressed="' + own + '"' + (own ? ' style="background:' + P.accent + '"' : "") +
          '><input type="color" value="' + P.accent.toLowerCase() + '" aria-label="Eigene Farbe"><span aria-hidden="true">+</span></label>';
      }
      h += "</div></div>";
      // Nur zeigen, was im aktiven Design etwas bewirkt: Holo ist immer dunkel,
      // OLED-Schwarz gibt es nur im dunklen Neutral-Design (Metro ist dunkel ohnehin schwarz).
      if (design !== "holo") {
        h += '<div class="ui-row"><span class="ui-lbl">Hell und dunkel</span><div class="ui-switch ui-theme" role="group" aria-label="Hell und dunkel">';
        var th = [["system", "System"], ["light", "Hell"], ["dark", "Dunkel"]];
        for (i = 0; i < th.length; i++) {
          h += '<button type="button" data-t="' + th[i][0] + '" aria-pressed="' + (P.theme === th[i][0] ? "true" : "false") + '">' + th[i][1] + "</button>";
        }
        h += "</div></div>";
      }
      if (design === "neutral" && C.dark) {
        h += '<div class="ui-row"><span class="ui-lbl">OLED-Schwarz</span><div class="ui-switch ui-oledsw" role="group" aria-label="OLED-Schwarz">' +
          '<button type="button" data-o="0" aria-pressed="' + !P.oled + '">Aus</button><button type="button" data-o="1" aria-pressed="' + P.oled + '">An</button></div></div>';
      }
      h += '<p class="ui-note">' + (design === "holo" ? "Holo ist immer dunkel und schillert im Farbton der Akzentfarbe. " :
        design === "neutral" && C.dark ? "OLED-Schwarz macht den Hintergrund rein schwarz. " : "") +
        "Die Farben gelten für alle Seiten des Servers.</p>";
      el.innerHTML = h;
      var b = el.getElementsByTagName("button");
      for (i = 0; i < b.length; i++) {
        b[i].onclick = function () {
          var c = this.getAttribute("data-c"), t = this.getAttribute("data-t"), o = this.getAttribute("data-o");
          if (c) { setPalette({ accent: c }); } else if (t) { setPalette({ theme: t }); } else if (o) { setPalette({ oled: o === "1" }); }
          draw();
        };
      }
      var inp = el.querySelector ? el.querySelector('input[type="color"]') : null;
      if (inp) {
        /* Nie neu zeichnen, solange die Farbauswahl des Browsers offen sein kann: Verschwindet das Feld aus der Seite, schließt sie sich. */
        inp.oninput = inp.onchange = function () {
          picking = true; setPalette({ accent: this.value }); picking = false;
          mark(this.parentNode);
        };
      }
    }
    draw();
    // Folgt "System" der Hell/Dunkel-Umstellung des Geräts, OLED ein- oder ausblenden
    listeners.push(function () { if (!picking) { draw(); } });
  }

  /* ---------- Eindrücken beim Antippen ----------
     iOS zeigt :active nur, wenn irgendwo ein touchstart-Lauscher hängt.
     Metro: Kacheln kippen wie unter Windows Phone zum Druckpunkt hin. */
  if (d.addEventListener) {
    try { d.addEventListener("touchstart", function () {}, { passive: true }); } catch (e) { d.addEventListener("touchstart", function () {}, false); }
  }
  var TILT = /(^|\s)(tile|tool|ui-tilt)(\s|$)/;
  var tilted = null;
  function untilt() {
    if (!tilted) { return; }
    tilted.style.transform = ""; tilted.style.msTransform = ""; tilted.style.webkitTransform = "";
    tilted = null;
  }
  function onDown(e) {
    if (design !== "metro") { return; }
    var el = e.target || e.srcElement;
    while (el && el !== d.body && !(el.className && typeof el.className === "string" && TILT.test(el.className))) { el = el.parentNode; }
    if (!el || el === d.body || !el.getBoundingClientRect) { return; }
    var r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    var near = Math.abs(px) < 0.18 && Math.abs(py) < 0.18;
    var tr = near ? "scale(.95)" : "perspective(600px) rotateX(" + (-py * 16).toFixed(1) + "deg) rotateY(" + (px * 16).toFixed(1) + "deg) scale(.98)";
    untilt();
    el.style.transform = tr; el.style.msTransform = tr; el.style.webkitTransform = tr;
    tilted = el;
  }
  if (d.addEventListener) {
    var down = w.PointerEvent ? "pointerdown" : "mousedown";
    d.addEventListener(down, onDown, false);
    if (!w.PointerEvent) { d.addEventListener("touchstart", function (e) { if (e.touches && e.touches[0]) { onDown({ target: e.target, clientX: e.touches[0].clientX, clientY: e.touches[0].clientY }); } }, false); }
    var ups = w.PointerEvent ? ["pointerup", "pointercancel"] : ["mouseup", "touchend", "touchcancel"];
    for (var u = 0; u < ups.length; u++) { d.addEventListener(ups[u], function () { setTimeout(untilt, 90); }, false); }
    w.addEventListener("scroll", untilt, false);
  }

  /* ---------- Metro: zu lange Seitentitel laufen durch wie die Anzeige im Bus ----------
     Nur wenn der Titel nicht in seine Zeile passt: kurz stehen, einmal durchlaufen, wieder von vorn. Antippen hält an.
     Bei „Bewegung reduzieren“ läuft nichts, dort bricht der Titel um (site.css). */
  var still = function () { return mq("(prefers-reduced-motion: reduce)"); };
  function laufschrift(h) {
    var box = h.parentNode, st = null, alt = -1, ob = null;
    function text() { var s = h.querySelector(".lauf-t"); return s ? s.textContent : h.textContent; }
    function weg() {
      var t = text();
      if (h.querySelector(".lauf")) { h.textContent = t; }
      box.className = box.className.replace(/(^|\s)(laeuft|haelt)(?=\s|$)/g, "");
      return t;
    }
    function los() {
      if (ob) { ob.disconnect(); }
      var t = weg(), fs, r, breit, weit, pause, dauer, a, b, i;
      if (t && !still() && w.getComputedStyle(h).whiteSpace === "nowrap" && !(h.children && h.children.length)) {
        fs = parseFloat(w.getComputedStyle(h).fontSize);
        r = d.createRange(); r.selectNodeContents(h); r = r.getBoundingClientRect();
        if (r.right > box.getBoundingClientRect().right + fs * 0.04) {
          a = d.createElement("span"); a.className = "lauf"; h.textContent = "";
          for (i = 0; i < 2; i++) { b = d.createElement("span"); b.className = "lauf-t"; b.appendChild(d.createTextNode(t)); if (i) { b.setAttribute("aria-hidden", "true"); } a.appendChild(b); }
          h.appendChild(a); box.className += " laeuft";
          breit = a.children[1].getBoundingClientRect().left - a.children[0].getBoundingClientRect().left;
          pause = 2; weit = breit / (fs * 1.5); dauer = pause + weit;
          if (!st) { st = d.createElement("style"); (d.head || d.getElementsByTagName("head")[0]).appendChild(st); }
          st.textContent = "@keyframes ui-lauf{0%," + (pause / dauer * 100).toFixed(2) + "%{transform:translateX(0)}100%{transform:translateX(-" + breit.toFixed(1) + "px)}}";
          a.style.animation = "ui-lauf " + dauer.toFixed(2) + "s linear infinite";
        }
      }
      alt = w.innerWidth;
      if (ob) { ob.observe(h, { childList: true, characterData: true, subtree: true }); }
    }
    if (w.MutationObserver) { ob = new w.MutationObserver(los); }   // Titel, die erst ein Skript einsetzt
    h.addEventListener("click", function () {
      if (!/(^|\s)laeuft(\s|$)/.test(box.className)) { return; }
      box.className = /(^|\s)haelt(\s|$)/.test(box.className) ? box.className.replace(/(^|\s)haelt(?=\s|$)/g, "") : box.className + " haelt";
    }, false);
    w.addEventListener("resize", function () { if (w.innerWidth !== alt) { los(); } }, false);   // nicht bei jedem Ein- und Ausfahren der Adressleiste
    w.addEventListener("load", los, false);
    try { w.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", los); } catch (e) {}
    los();
  }
  if (design === "metro" && d.addEventListener) {
    d.addEventListener("DOMContentLoaded", function () {
      var h = d.querySelector(".title h1");
      if (h) { laufschrift(h); }
    }, false);
  }

  w.UI = {
    device: device, design: design, chosen: chosen, names: NAMES,
    allowed: ALLOWED[device], standard: DEFAULT[device],
    onServer: onServer, home: "/", set: set, switcher: switcher, palette: palette, setPalette: setPalette,
    touch: device !== "desktop", legacy: legacy, presets: PRESETS, defaultAccent: DEFAULT_ACCENT,
    get c() { return C; }, get h() { return H; }, get dark() { return C.dark; }, get accent() { return P.accent; },
    get theme() { return P.theme; }, get oled() { return P.oled; },
    css: function (fn) { cssFns.push(fn); inject(cssFns.length - 1); },
    on: function (fn) { listeners.push(fn); },
    color: { hexToRgb: hexToRgb, rgbToHex: rgbToHex, rgbToHsl: rgbToHsl, hslToHex: hslToHex, lum: lum, mix: mix, contrast: contrast, readable: readable }
  };

  /* Live-Anzeige (Besucherzahl, Hinweise auf Spielersuche) nur auf dem eigenen Server, nicht in Verwaltung und Umfragen */
  if (onServer && !/^\/(admin|umfragen)(\/|$)/.test(w.location.pathname) && selfSrc && /design\.js/.test(selfSrc) && w.XMLHttpRequest) {
    var lsEl = d.createElement("script");
    lsEl.src = selfSrc.replace(/design\.js/, "live.js"); lsEl.async = true;
    lsEl.onload = function () { if (lastSw && lastSw[0].parentNode) { switcher(lastSw[0], lastSw[1]); } };
    (d.getElementsByTagName("head")[0] || d.documentElement).appendChild(lsEl);
  }
})(window, document);
