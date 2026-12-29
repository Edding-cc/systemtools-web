/* edding – Listen und Kacheln gleiten, statt zu springen. ES5; in systemtools-web, WP-web.apps und auf dem Server (/assets/) identisch.
   Ohne Web Animations (IE11) und bei „Bewegung reduzieren“ passiert die Änderung wie gewohnt sofort.

   Gleiten.los({
     box:    Element mit den Einträgen; darin blenden verschwundene Einträge aus
     klasse: CSS-Klassen, die ein Eintrag um sich herum braucht, um gleich auszusehen
     liste:  function () { return [{ k: "eindeutiger Schlüssel", el: Element }, …]; }   (vor und nach der Änderung gefragt)
     tun:    function () { …Änderung am DOM… }
     von:    optional, neue Einträge kommen so viele Pixel von rechts (negativ: von links)
     halt:   optional, function () { return Schlüssel oder null; } – nach der Änderung gefragt: Dieser Eintrag bleibt
             auf dem Bildschirm stehen, die Seite rollt unsichtbar mit (auch ohne Bewegung)
   });
   Bewegt wird nur, was auf oder nahe am Bildschirm ist, und nur über translate, scale und opacity.

   Gleiten.auto(main) erledigt dasselbe von selbst für ganze Seiten (Werkzeuge und Listen; common.js schaltet es ein):
   Kommt in main etwas dazu, fällt weg oder ändert die Höhe, blendet das Neue ein, das Alte aus, der Rest rückt nach,
   und der Kasten drumherum wächst oder schrumpft weich. Zahlen und Texte, die sich nur ändern, blinken nicht.
   Ausnehmen: Attribut data-starr am Element. */
(function (w, d) {
  "use strict";
  var MS = 320, KURVE = "cubic-bezier(.3,.2,.2,1)", schichten = [];
  var PLATZ = 80;   // Neues erscheint etwas später, wenn die anderen schon Platz gemacht haben

  function ruhig() { try { return w.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function geht() {
    return !!(d.documentElement.animate && w.CSS && CSS.supports && CSS.supports("translate", "1px 1px")) && !d.hidden && !ruhig();
  }
  function stoppe(el) { if (el._gleiten) { el._gleiten.cancel(); el._gleiten = null; } }
  function bewege(el, bilder, warte) {
    stoppe(el);
    warte = warte || 0;
    var an = el._gleiten = el.animate(bilder, { duration: MS - warte, delay: warte, fill: "backwards", easing: KURVE });
    an.onfinish = function () { an.cancel(); if (el._gleiten === an) { el._gleiten = null; } };
  }

  /* Lage aller Einträge im Fenster; ausgeblendete fehlen. genau: auch Deckkraft und Maße für die Kopie merken */
  function lage(liste, vh, genau) {
    var o = {}, i, r, s, p;
    for (i = 0; i < liste.length; i++) {
      r = liste[i].el.getBoundingClientRect();
      if (!r.width && !r.height) { continue; }
      p = { el: liste[i].el, x: r.left, y: r.top, da: r.bottom > 0 && r.top < vh, nah: r.bottom > -vh / 2 && r.top < vh * 1.5, op: 1 };
      if (genau && p.da) {
        s = w.getComputedStyle(p.el);
        p.op = +s.opacity;
        p.stil = { width: s.width, height: s.height, paddingTop: s.paddingTop, paddingRight: s.paddingRight, paddingBottom: s.paddingBottom, paddingLeft: s.paddingLeft };
      }
      o[liste[i].k] = p;
    }
    return o;
  }

  /* Verschwundener Eintrag: Kopie an der alten Stelle ausblenden. Die Schicht liegt fest im Fenster, damit sie die Seite nicht verlängert. */
  function neueSchicht(klasse) {
    var s = d.createElement("div");
    s.className = klasse || "";
    s.setAttribute("aria-hidden", "true");
    s.style.cssText = "display:block;position:fixed;left:0;top:0;width:100%;height:100%;margin:0;overflow:hidden;pointer-events:none";
    return s;
  }
  function kopie(s, p) {
    var c = p.klon, k;
    c.removeAttribute("id"); c.removeAttribute("href"); c.removeAttribute("hidden");
    for (k in p.stil) { if (Object.prototype.hasOwnProperty.call(p.stil, k)) { c.style[k] = p.stil[k]; } }
    c.style.display = ""; c.style.position = "absolute"; c.style.margin = "0"; c.style.left = p.x + "px"; c.style.top = p.y + "px"; c.style.opacity = "0";
    s.appendChild(c);
    c.animate({ opacity: [p.op, 0] }, { duration: MS / 2, easing: "ease-out" });
  }
  function raeumeAuf(s) {
    setTimeout(function () {
      schichten.splice(schichten.indexOf(s), 1);
      if (s.parentNode) { s.parentNode.removeChild(s); }
    }, MS / 2);
  }

  function los(o) {
    var an = geht(), vh = w.innerHeight, vorher = o.liste(), vor = lage(vorher, vh, an), i, k, a, b, s = null;
    for (i = 0; i < vorher.length; i++) {
      stoppe(vorher[i].el);
      b = vor[vorher[i].k];
      if (an && b && b.da) { b.klon = b.el.cloneNode(true); }
    }
    o.tun();
    var neu = o.liste(), h = o.halt && o.halt();
    for (i = 0; i < neu.length; i++) { stoppe(neu[i].el); }
    if (h && vor[h]) {
      for (i = 0; i < neu.length; i++) {
        if (neu[i].k === h) { w.scrollTo(w.pageXOffset, w.pageYOffset + neu[i].el.getBoundingClientRect().top - vor[h].y); break; }
      }
    }
    if (!an) { return; }
    var nach = lage(neu, vh);
    for (k in nach) {
      if (!Object.prototype.hasOwnProperty.call(nach, k)) { continue; }
      a = nach[k]; b = vor[k];
      if (b && b.nah && a.nah) {
        if (Math.abs(b.x - a.x) > 0.5 || Math.abs(b.y - a.y) > 0.5) {
          bewege(a.el, { translate: [(b.x - a.x) + "px " + (b.y - a.y) + "px", "0px 0px"], opacity: [b.op, 1] });
        } else if (b.op < 1) { bewege(a.el, { opacity: [b.op, 1] }); }
      } else if (a.da) {
        bewege(a.el, o.von ? { translate: [o.von + "px 0px", "0px 0px"], opacity: [0, 1] } : { scale: [0.94, 1], opacity: [0, 1] }, PLATZ);
      }
    }
    for (k in vor) {
      if (!Object.prototype.hasOwnProperty.call(vor, k)) { continue; }
      b = vor[k];
      if (b.da && !(nach[k] && nach[k].nah)) { s = s || neueSchicht(o.klasse); kopie(s, b); }
    }
    if (s) { schichten.push(s); raeumeAuf(s); }
    /* Ältere, noch ausblendende Schichten hat tun() vielleicht mit entfernt: wieder einsetzen */
    for (i = 0; i < schichten.length; i++) { if (schichten[i].parentNode !== o.box) { o.box.insertBefore(schichten[i], o.box.firstChild); } }
  }

  /* ---------- Von selbst ----------
     Gemerkt wird nach jeder Änderung die Lage aller Blöcke, jeweils bezogen auf den Kasten drumherum (so stört Rollen nicht).
     Ein MutationObserver meldet Änderungen, verglichen wird im nächsten Bild, also bevor man den Sprung sehen könnte. */
  var KASTEN = /^(DIV|SECTION|ARTICLE|MAIN|UL|OL|FORM|NAV)$/;
  var FEST = /(^|\s)(list-item|chips|seg|ui-switch|hint|tool|btn|big|flex|between)(\s|$)/;
  var BLOCK = /^(block|grid|flow-root)$/;
  var DATEN = ["data-id", "data-k"];

  function schluessel(el) {
    var i, x;
    if (el.id) { return "#" + el.id; }
    for (i = 0; i < DATEN.length; i++) {
      x = el.getAttribute(DATEN[i]) ? el : el.querySelector("[" + DATEN[i] + "]");
      if (x) { return el.tagName + "@" + x.getAttribute(DATEN[i]); }
    }
    return el.tagName + ":" + (el.textContent || "").slice(0, 90);
  }
  /* Lage eines Kastens und seiner Kinder; r = Lage im Fenster */
  function vermiss(el, r, tiefe) {
    var o = { el: el, h: r.height, w: r.width, kinder: [], je: {} }, c, q, k, n;
    for (c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName)) { continue; }
      q = c.getBoundingClientRect();
      if (!q.height || !q.width) { continue; }
      n = schluessel(c); k = n;
      while (o.je[k]) { k += "+"; }
      o.je[k] = c = { el: c, k: k, x: q.left - r.left, y: q.top - r.top, w: q.width, h: q.height, innen: null };
      if (tiefe < 7 && KASTEN.test(c.el.tagName) && c.el.firstElementChild && !FEST.test(c.el.className) && !c.el.hasAttribute("data-starr") && BLOCK.test(w.getComputedStyle(c.el).display)) {
        c.innen = vermiss(c.el, q, tiefe + 1);
      }
      o.kinder.push(c);
      c = c.el;
    }
    return o;
  }
  /* Wer war das vorher? Gleiches Element, sonst gleicher Schlüssel, sonst dieselbe Stelle mit neuem Inhalt */
  function paare(alt, neu) {
    var i, j, n = neu.kinder, a = alt.kinder;
    for (i = 0; i < a.length; i++) { a[i].neu = null; }
    for (i = 0; i < n.length; i++) {
      n[i].alt = null;
      for (j = 0; j < a.length; j++) { if (a[j].el === n[i].el) { n[i].alt = a[j]; a[j].neu = n[i]; break; } }
    }
    for (i = 0; i < n.length; i++) {
      j = alt.je[n[i].k];
      if (!n[i].alt && j && !j.neu) { n[i].alt = j; j.neu = n[i]; }
    }
    for (i = 0; i < n.length; i++) {
      j = a[i];
      if (!n[i].alt && j && !j.neu && j.el.tagName === n[i].el.tagName && a.length === n.length) { n[i].alt = j; j.neu = n[i]; }
    }
  }
  function versatz(el) {   // wo ein noch laufendes Element gerade steht
    var t, m;
    if (!el._gleiten || !el.isConnected) { return [0, 0, 1]; }
    t = w.getComputedStyle(el); m = /^(-?[\d.]+)px(?: (-?[\d.]+)px)?/.exec(t.translate || "");
    return [m ? +m[1] : 0, m && m[2] ? +m[2] : 0, +t.opacity];
  }
  function wachse(el, von, bis) {
    if (el._hoehe) { el._hoehe.cancel(); }
    var alt = el._hoehe ? el._ueber : el.style.overflowY;
    el._ueber = alt; el.style.overflowY = "clip";
    var an = el._hoehe = el.animate({ height: [von + "px", bis + "px"] }, { duration: MS, easing: KURVE });
    an.onfinish = function () { if (el._hoehe === an) { el._hoehe = null; el.style.overflowY = el._ueber; } };
  }
  /* Kopie eines verschwundenen Blocks. Doppelte ids und Optionsgruppen dürfen dem Original nicht in die Quere kommen */
  var ERBT = ["font", "color", "background", "border", "borderRadius", "boxShadow", "textAlign", "letterSpacing", "textTransform", "display", "gap", "alignItems", "justifyContent"];
  function abbild(s, p, x, y) {
    var c, st = p.stil, i, l;
    if (p.el.querySelector("canvas,video,iframe,audio,script") || /^(TR|TBODY|LI|CANVAS|IFRAME|VIDEO|AUDIO|OPTION)$/.test(p.el.tagName)) { return; }
    c = p.el.cloneNode(true);
    l = c.querySelectorAll("[id],[name],[autofocus],[aria-live],[role]");
    for (i = -1; i < l.length; i++) {
      var e = i < 0 ? c : l[i];
      e.removeAttribute("id"); e.removeAttribute("name"); e.removeAttribute("autofocus"); e.removeAttribute("aria-live"); e.removeAttribute("role");
    }
    c.removeAttribute("hidden");
    if (st) { for (i = 0; i < ERBT.length; i++) { c.style[ERBT[i]] = st[ERBT[i]]; } c.style.padding = st.padding; }
    c.style.boxSizing = "border-box"; c.style.position = "absolute"; c.style.margin = "0"; c.style.opacity = "0";
    c.style.left = x + "px"; c.style.top = y + "px"; c.style.width = p.w + "px"; c.style.height = p.h + "px"; c.style.overflow = "hidden";
    s.appendChild(c);
    c.animate({ opacity: [1, 0] }, { duration: MS / 2, easing: "ease-out" });
  }

  function auto(haupt) {
    if (!w.MutationObserver || !d.documentElement.animate || !haupt) { return; }
    var stand = null, ansteht = 0, bis = 0, breite = 0, uhr = 0;
    function messe() { breite = haupt.clientWidth; stand = vermiss(haupt, haupt.getBoundingClientRect(), 0); }
    /* Laufende Bewegungen beenden, damit die echte Lage gemessen wird; was sie gerade zeigen, in weg merken */
    function anhalten(k, weg) {
      var i, x;
      if (k.el._hoehe) { weg.push([k, k.el.isConnected ? k.el.getBoundingClientRect().height : k.h]); }
      for (i = 0; i < k.kinder.length; i++) {
        x = k.kinder[i];
        x.jetzt = versatz(x.el);
        if (x.innen) { anhalten(x.innen, weg); }
      }
    }
    function loesen(k) {
      var i;
      if (k.el._hoehe) { k.el._hoehe.cancel(); k.el._hoehe = null; k.el.style.overflowY = k.el._ueber; }
      for (i = 0; i < k.kinder.length; i++) { stoppe(k.kinder[i].el); if (k.kinder[i].innen) { loesen(k.kinder[i].innen); } }
    }
    function vergleiche(alt, neu, vh, s, frei) {
      var i, a, n, r, anders = false, da, dx, dy, laeuft = false;
      paare(alt, neu);
      for (i = 0; i < alt.kinder.length; i++) { if (!alt.kinder[i].neu) { anders = true; } }
      for (i = 0; i < neu.kinder.length; i++) {
        n = neu.kinder[i]; a = n.alt;
        if (!a || (!(a.innen && n.innen) && Math.abs(a.h - n.h) > 1)) { anders = true; }
        if (a && a.jetzt && (a.jetzt[0] || a.jetzt[1] || a.jetzt[2] < 1)) { laeuft = true; }
        /* gleiche Kinder in anderer Reihenfolge */
        if (a && i && neu.kinder[i - 1].alt && (n.y - neu.kinder[i - 1].y) * (a.y - neu.kinder[i - 1].alt.y) < 0) { anders = true; }
      }
      r = neu.el.getBoundingClientRect();
      if (anders || laeuft) {
        for (i = 0; i < neu.kinder.length; i++) {
          n = neu.kinder[i]; a = n.alt;
          da = r.top + n.y < vh * 1.5 && r.top + n.y + n.h > -vh / 2;
          if (!da) { continue; }
          if (!a) { bewege(n.el, { scale: [0.97, 1], opacity: [0, 1] }, PLATZ); continue; }
          dx = a.x - n.x + (a.jetzt ? a.jetzt[0] : 0); dy = a.y - n.y + (a.jetzt ? a.jetzt[1] : 0);
          if (Math.abs(dy) > vh * 1.5) { continue; }
          if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || (a.jetzt && a.jetzt[2] < 1)) {
            bewege(n.el, { translate: [dx + "px " + dy + "px", "0px 0px"], opacity: [a.jetzt ? a.jetzt[2] : 1, 1] });
          }
        }
        for (i = 0; i < alt.kinder.length; i++) {
          a = alt.kinder[i];
          if (!a.neu && r.top + a.y < vh && r.top + a.y + a.h > 0) { abbild(s, a, r.left + a.x, r.top + a.y); }
        }
      }
      if ((anders || alt.hoehe != null) && frei && neu.el !== haupt && r.top < vh && Math.abs((alt.hoehe || alt.h) - neu.h) > 1) { wachse(neu.el, alt.hoehe || alt.h, neu.h); frei = false; }
      /* In einem Kasten, dessen Inhalt gerade umgebaut wird, wachsen die inneren Kästen nicht zusätzlich */
      for (i = 0; i < neu.kinder.length; i++) {
        n = neu.kinder[i]; a = n.alt;
        if (a && a.innen && n.innen) { vergleiche(a.innen, n.innen, vh, s, frei && !anders); }
      }
    }
    function los() {
      ansteht = 0;
      var alt = stand, weg = [], s, i;
      if (!alt) { messe(); return; }
      anhalten(alt, weg); loesen(alt);
      for (i = 0; i < weg.length; i++) { weg[i][0].hoehe = weg[i][1]; }
      messe();
      if (!geht() || haupt.clientWidth !== alt.w0) { stand.w0 = haupt.clientWidth; return; }
      stand.w0 = breite;
      s = neueSchicht(""); s.style.zIndex = "1"; s.className = "gleiten-alt";
      vergleiche(alt, stand, w.innerHeight, s, true);
      if (s.firstChild) { d.body.appendChild(s); schichten.push(s); raeumeAuf(s); }
      bis = Date.now() + MS + 50;
      spaeter();
    }
    /* Aussehen für spätere Kopien merken (nach dem Entfernen lässt es sich nicht mehr abfragen); erst, wenn gerade nichts gleitet */
    function spaeter() { clearTimeout(uhr); uhr = setTimeout(function () { if (!ansteht) { merkeStil(stand); } }, MS + 80); }
    function merkeStil(k) {
      var i, x, st, j;
      for (i = 0; i < k.kinder.length && i < 60; i++) {
        x = k.kinder[i]; st = w.getComputedStyle(x.el); x.stil = { padding: st.padding };
        for (j = 0; j < ERBT.length; j++) { x.stil[ERBT[j]] = st[ERBT[j]]; }
        if (x.innen) { merkeStil(x.innen); }
      }
    }
    function nurText(l) { for (var i = 0; i < l.length; i++) { if (l[i].nodeType === 1) { return false; } } return true; }
    messe(); stand.w0 = breite; spaeter();
    new MutationObserver(function (l) {
      var i, m, zaehlt = false;
      for (i = 0; i < l.length && !zaehlt; i++) {
        m = l[i];
        zaehlt = m.type === "attributes" ? m.target !== haupt && !m.target.ownerSVGElement &&
          (m.attributeName !== "style" || /display/.test(m.oldValue || "") !== /display/.test(m.target.getAttribute("style") || "") || /display/.test(m.oldValue || "")) : !(nurText(m.addedNodes) && nurText(m.removedNodes)) && !m.target.ownerSVGElement;
      }
      if (zaehlt && !ansteht) { ansteht = w.requestAnimationFrame(los); }
    }).observe(haupt, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["hidden", "class", "style"] });
    /* Ohne Umbau verschoben (Text länger, Fenster gedreht, Bild geladen): nur neu merken */
    if (w.ResizeObserver) {
      new ResizeObserver(function () { if (!ansteht && Date.now() > bis) { messe(); stand.w0 = breite; spaeter(); } }).observe(haupt);
    }
  }

  w.Gleiten = {
    los: los,
    auto: auto,
    geht: geht,
    /* ganze Seite weich überblenden (Wechsel zwischen Liste und Kacheln) */
    blende: function (tun) { if (geht() && d.startViewTransition) { d.startViewTransition(tun); } else { tun(); } },
    /* kurzes Aufploppen, z. B. für den Stern */
    plopp: function (el) { if (el && geht()) { el.animate({ scale: [1, 1.4, 1] }, { duration: MS, easing: "ease-out" }); } },
    /* waagrecht in einer Leiste rollen */
    rolle: function (el, x, sofort) { if (!sofort && geht() && el.scrollTo) { el.scrollTo({ left: x, behavior: "smooth" }); } else { el.scrollLeft = x; } }
  };
})(window, document);
