/* edding – Krakelkette auf einem Gerät zum Herumreichen, ohne Server und ohne Internet. Reines ES5, identisch in systemtools-web und WP-web.apps.
   Wird vor krakelkette.js geladen; die gemeinsamen Teile (Werkzeuge, Stationen, Herzen) kommen von dort über window.KKH.
   Eine Kette nach der anderen: namen -> gib (Gerät weitergeben) -> satz | bild | text -> gib … -> zeigen -> gib (nächste Kette) … -> ende.
   Reihenfolge wie auf dem Server (kk_weit): bei gerader Zahl malt der Erste seinen eigenen Satz. Das Herz vergibt die Gruppe gemeinsam.
   localStorage „kk.local“: Namen, Einstellungen und der Stand der Runde samt Bildern. Wird die Seite mittendrin neu geladen, ist derselbe noch einmal dran. */
var GERAET = (function (w, d) {
  "use strict";
  var S = null, H = null, m = null, tick = 0, endeT = 0, da = false, sekunde = -1, offers = [], gemalt = 0;
  function save() { try { w.localStorage.setItem("kk.local", JSON.stringify(S)); } catch (e) { try { var a = S.alle; S.alle = []; w.localStorage.setItem("kk.local", JSON.stringify(S)); S.alle = a; } catch (x) {} } }
  function fresh() { return { names: [], phase: "namen", c: { t1: 40, t2: 90, t3: 45 }, used: [], p: [], alle: [] }; }
  function auf() {
    H = w.KKH; da = true;
    try { S = JSON.parse(H.ls("kk.local") || "null"); } catch (e) { S = null; }
    if (!S || !S.c || !S.names) { S = fresh(); }
    if (S.phase === "satz" || S.phase === "bild" || S.phase === "text") { S.phase = "gib"; }
    draw();
  }
  function phase(p) { S.phase = p; clearInterval(tick); save(); draw(); w.scrollTo(0, 0); }
  function weit(s) { return S.p.length % 2 ? s : Math.max(0, s - 1); }
  function letzter() { return S.p.length % 2 ? S.p.length - 1 : S.p.length; }
  function wer(s) { return (S.start + weit(s === undefined ? S.s : s)) % S.p.length; }
  function name(i) { return S.p[i].name; }
  function vor() { return S.st[S.st.length - 1]; }
  function art() { return !S.st.length ? "satz" : vor().t === "text" ? "bild" : "text"; }

  function start() { S.p = S.names.map(function (n) { return { name: n, pts: 0 }; }); S.alle = []; S.start = rnd(S.p.length); neueKette(); }
  function neueKette() { S.s = 0; S.st = []; S.herz = -1; phase("gib"); }
  function los() {
    var a = art(), L = w.KRAKELKETTE_SAETZE, i, f;
    if (a === "satz") {
      f = []; for (i = 0; i < L.length; i++) { if (S.used.indexOf(i) < 0) { f.push(i); } }
      if (f.length < 3) { S.used = []; f = L.map(function (x, k) { return k; }); }
      offers = []; while (offers.length < 3) { offers.push(f.splice(rnd(f.length), 1)[0]); }
      S.used = S.used.concat(offers);
    }
    endeT = +new Date() + (a === "satz" ? S.c.t1 : a === "bild" ? S.c.t2 : S.c.t3) * 1000;
    phase(a); H.ton("los");
  }
  /* Abgeben; um = die Zeit ist abgelaufen, dann darf es auch leer sein (der Nächste bekommt, was davor kam) */
  function ab(um) {
    var a = S.phase, x, e = H.id("kText");
    H.err("");
    if (a === "bild") {
      if (m.leere()) { if (!um) { H.err("Mal zuerst etwas."); return; } } else { S.st.push({ a: wer(), t: "bild", s: S.s, ops: befehle() }); }
    } else {
      x = H.trim(e.value).slice(0, H.LANG);
      if (!x && !um) { H.err("Schreib zuerst etwas."); return; }
      if (!x && a === "satz") { x = w.KRAKELKETTE_SAETZE[offers[0]]; }
      if (x) { S.st.push({ a: wer(), t: "text", s: S.s, x: x }); }
    }
    clearInterval(tick); H.ton(um ? "aus" : "klick"); if (um) { H.brumm([200, 100, 200]); }
    x = wer(); S.s++;
    if (S.s > letzter()) { S.zs = 1; phase("zeigen"); return; }
    if (wer() === x) { los(); } else { phase("gib"); }                       // eigener Satz: das Gerät bleibt, wo es ist
  }
  function befehle() {
    var o = [], s = m.schritte(), i;
    for (i = 0; i < s.length; i++) { if (s[i].t === "x") { o = []; } else if (s[i].t === "f") { o.push(["f", s[i].c, s[i].x, s[i].y]); } else { o.push(["l", s[i].c, s[i].w, s[i].p]); } }
    return o;
  }
  /* Herz vergeben, Kette ablegen und weiter */
  function ablegen() { if (S.herz >= 0) { S.p[S.st[S.herz].a].pts++; } S.alle.push({ st: S.st, h: S.herz }); S.start = (S.start + 1) % S.p.length; }

  function draw() {
    var h = "", i, b = H.box, ph = S.phase, n = S.p.length, schritt = ph === "namen" || ph === "ende" ? "" : "Kette " + (S.alle.length + 1) + " · Schritt " + (S.s + 1) + " von " + (letzter() + 1), z;
    clearInterval(tick); b.onclick = klick; H.breit(ph === "bild"); m = null; gemalt = 0;
    if (ph === "namen") {
      h = '<h2>Auf einem Gerät</h2><p class="muted">Namen eintragen, am besten so, wie ihr sitzt. Dann wandert das Gerät herum, und es entsteht eine Kette nach der anderen.</p>' +
        '<div class="row"><input type="text" class="grow" id="lName" maxlength="20" placeholder="Name" aria-label="Name" autocomplete="off"><button type="button" class="btn" id="lAdd">Hinzufügen</button></div>';
      for (i = 0; i < S.names.length; i++) { h += '<div class="pl"><span class="nm">' + H.esc(S.names[i]) + '</span><button type="button" class="btn text" data-ldel="' + i + '" aria-label="' + H.esc(S.names[i]) + ' entfernen" style="min-height:32px">✕</button></div>'; }
      h += "<h3>Einstellungen</h3>" + H.cfgHtml(S.c, true) + '<p class="err" id="bErr"></p><button type="button" class="btn big" id="lStart"' + (S.names.length < H.MIN ? " disabled" : "") + ">Spiel starten</button>" +
        (S.names.length < H.MIN ? '<p class="muted">Es braucht mindestens ' + H.MIN + " Mitspieler.</p>" : "") + '<button type="button" class="btn text" id="lBack">Zurück</button>';
    } else if (ph === "gib") {
      z = H.esc(name(wer())); i = art();
      h = '<div class="kk-kopf"><div><small>' + schritt + '</small><div class="kk-gr">' + z + (i === "satz" ? " beginnt" : i === "bild" ? " malt" : " beschreibt") + '</div></div></div><div class="card" style="text-align:center"><p>Gib das Gerät an</p><p style="font-size:28px;font-weight:800">' + z +
        '</p><p class="muted">Alle anderen schauen weg.</p><button type="button" class="btn big" id="lZeig" style="margin:0">Ich bin ' + z + " – los</button></div>" + (S.alle.length ? "<h3>Herzen</h3>" + H.rangHtml(S.p) : "") + '<button type="button" class="btn text" id="lQuit">Spiel abbrechen</button>';
    } else if (ph === "satz" || ph === "text") {
      h = H.kopfHtml(schritt, ph === "satz" ? "Womit beginnt deine Kette?" : "Was siehst du? Beschreib es in einem Satz.") +
        (ph === "satz" ? '<p class="muted">Such dir einen Satz aus oder schreib selbst einen, den man malen kann.</p>' + offers.map(function (o, k) { return '<button type="button" class="btn tonal kk-vor" data-lsatz="' + k + '">' + H.esc(w.KRAKELKETTE_SAETZE[o]) + "</button>"; }).join("") : '<div class="kk-bild" id="kBild"><canvas id="kCv" aria-label="Zeichnung, die du beschreiben sollst"></canvas></div>') +
        '<textarea id="kText" rows="2" maxlength="' + H.LANG + '" placeholder="' + (ph === "satz" ? "Dein Satz" : "Was ist zu sehen?") + '" aria-label="' + (ph === "satz" ? "Dein Satz" : "Was ist zu sehen?") + '"></textarea><p class="err" id="bErr"></p><button type="button" class="btn big" id="lAb">Fertig</button>';
    } else if (ph === "bild") {
      h = H.kopfHtml(schritt + (vor().a === wer() ? " · mal deinen eigenen Satz" : " · mal das"), H.esc(vor().x)) + '<div class="kk-bild" id="kBild"><canvas id="kCv" aria-label="Zeichenfläche"></canvas></div><div id="kArbeit"><div id="kWerk">' + H.werkHtml() + '</div><p class="err" id="bErr"></p><button type="button" class="btn big" id="lAb">Fertig</button></div>';
    } else if (ph === "zeigen") {
      h = '<div class="kk-kopf"><div><small>Kette ' + (S.alle.length + 1) + '</small><div class="kk-gr">' + H.esc(name(S.st[0].a)) + ' hat angefangen</div></div></div><div class="kk-kette" id="kKette"></div><div id="kUnten"></div>';
    } else {
      h = '<div class="kk-kopf" style="text-align:center"><div><div class="kk-gr">' + H.esc(H.siegHtml(S.p)) + '</div></div></div><button type="button" class="btn big" id="lStart">Noch einmal mit denselben Leuten</button><button type="button" class="btn tonal big" id="lSetup">Namen und Einstellungen</button><h3>Endstand</h3>' + H.rangHtml(S.p) +
        '<h3>Alle Ketten</h3><p class="muted">Tippe eine Kette an, um sie als Bild zu sehen und zu speichern. Sie liegen nur auf diesem Gerät und verschwinden mit der nächsten Runde.</p>' +
        S.alle.map(function (k, j) { var l = k.st[k.st.length - 1]; return '<button type="button" class="pl" data-lk="' + j + '"><span class="nm">' + H.esc(k.st[0].x) + "<small>" + (k.st.length > 1 && l.t === "text" ? "wurde zu: " + H.esc(l.x) : "") + "</small></span></button>"; }).join("");
    }
    b.innerHTML = '<div id="lRoot">' + h + "</div>";
    if (ph === "namen") {
      H.enterKey("lName", add); H.cfgBinden(S.c, save);
    } else if (ph === "satz" || ph === "text") {
      if (ph === "text") { w.MALER.neu(H.id("kCv")).alle(vor().ops); }
      H.enterKey("kText", function () { ab(false); }); sekunde = -1; passt(); lauf(); tick = setInterval(lauf, 250);
    } else if (ph === "bild") {
      m = w.MALER.neu(H.id("kCv")); H.werkAn(H.id("kWerk"), m); m.an(true); sekunde = -1; passt(); lauf(); tick = setInterval(lauf, 250);
    } else if (ph === "zeigen") { zeigen(); }
  }
  /* Auflösen: Stationen nacheinander anhängen, am Ende ein gemeinsames Herz */
  function zeigen() {
    var el = H.id("kKette"), alle = S.zs >= S.st.length, i, x, t, c, mm, h, wahl;
    for (i = gemalt; i < S.zs; i++) {
      x = S.st[i]; t = d.createElement("div"); t.innerHTML = H.stationHtml(x, i, { name: name(x.a) }); t = t.firstChild; el.appendChild(t);
      if (x.t === "bild") { c = t.querySelector("canvas"); mm = w.MALER.neu(c); if (i === S.zs - 1 && gemalt) { mm.spiel(x.ops, 4200); } else { mm.alle(x.ops); } }
    }
    if (gemalt && S.zs > gemalt) { H.ton(S.st[S.zs - 1].t === "bild" ? "zisch" : "punkt"); H.hin(alle ? H.id("kUnten") : el.lastChild); }
    gemalt = S.zs;
    if (alle) {
      for (i = 1; i < S.st.length; i++) {
        t = el.children[i]; x = t.querySelector("[data-lh]"); if (!x) { x = d.createElement("button"); x.type = "button"; x.className = "btn tonal kk-herz"; x.setAttribute("data-lh", i); t.appendChild(x); }
        wahl = S.herz === i; x.setAttribute("aria-pressed", wahl ? "true" : "false"); x.innerHTML = H.HERZ + (wahl ? "Euer Herz" : "Herz geben");
      }
    }
    h = alle ? '<p id="kFrage"><b>' + (S.st.length > 1 ? "Was war am besten? Einigt euch auf ein Herz." : "Aus dieser Kette ist nichts geworden.") + '</b></p><button type="button" class="btn big" id="lNeu">Nächste Kette</button><button type="button" class="btn tonal big" id="lEnde">Schluss für heute</button>' : '<button type="button" class="btn big" id="lWeiter">Weiter</button>';
    H.setz("kUnten", h);
  }
  function passt() {
    var g = H && H.id("kBild"), k = d.querySelector("header.top"), a = H && H.id("kArbeit");
    if (g && da) { H.groesse(g, (k ? k.offsetHeight : 0) + H.id("kKopf").offsetHeight + (a ? a.offsetHeight + 34 : 190)); }
  }
  w.addEventListener("resize", passt, false);
  function lauf() {
    var e = H.id("kZeit"), s;
    if (!e) { clearInterval(tick); return; }
    if (m) { m.holen(); }                                                              // die Befehlsliste braucht hier niemand, befehle() liest die Schritte
    s = Math.max(0, Math.ceil((endeT - new Date()) / 1000)); e.innerHTML = s; e.className = "zeit" + (s <= 10 ? " eng" : "");
    if (s !== sekunde && s <= 5 && s > 0 && sekunde > 0) { H.ton("tick"); }
    sekunde = s;
    if (!s) { ab(true); }
  }
  function add() {
    var e = H.id("lName"), n = H.trim(e.value);
    if (!n) { return; }
    if (S.names.length >= H.MAX) { H.err("Mehr als " + H.MAX + " Leute gehen nicht."); return; }
    if (S.names.some(function (x) { return x.toLowerCase() === n.toLowerCase(); })) { H.err("Diesen Namen gibt es schon."); return; }
    S.names.push(n); save(); draw(); H.id("lName").focus();
  }
  function klick(e) {
    var t, b = H.box, k;
    if ((t = H.mitAttr(e, "data-ldel", b))) { S.names.splice(+t.getAttribute("data-ldel"), 1); save(); draw(); return; }
    if ((t = H.mitAttr(e, "data-lsatz", b))) { H.ton("klick"); H.id("kText").value = w.KRAKELKETTE_SAETZE[offers[+t.getAttribute("data-lsatz")]]; return; }
    if ((t = H.mitAttr(e, "data-lh", b))) { k = +t.getAttribute("data-lh"); S.herz = S.herz === k ? -1 : k; H.ton("klick"); save(); zeigen(); return; }
    if ((t = H.mitAttr(e, "data-lk", b))) { k = S.alle[+t.getAttribute("data-lk")]; H.gross(H.kettenBild(k.st, function (i) { return k.st[i].ops; }), k.st[0].x); return; }
    t = H.mitAttr(e, "id", b); t = t && t.id;
    if (t === "lAdd") { add(); }
    else if (t === "lStart") { start(); }
    else if (t === "lBack") { da = false; H.home(); }
    else if (t === "lZeig") { los(); }
    else if (t === "lAb") { ab(false); }
    else if (t === "lWeiter") { S.zs++; save(); zeigen(); }
    else if (t === "lNeu") { ablegen(); neueKette(); }
    else if (t === "lEnde") { ablegen(); phase("ende"); if (w.SND) { w.SND.end(true); } }
    else if (t === "lSetup") { S.alle = []; phase("namen"); }
    else if (t === "lQuit") { if (w.confirm("Spiel abbrechen? Die Namen bleiben.")) { if (S.alle.length) { phase("ende"); } else { phase("namen"); } } }
  }
  return { auf: auf, busy: function () { return da && !!S && S.phase !== "namen" && S.phase !== "ende"; }, test: function () { return { S: S, m: m, ende: function (t) { endeT = t; } }; } };
})(window, document);
