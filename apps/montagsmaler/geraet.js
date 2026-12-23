/* edding – Montagsmaler auf einem Gerät zum Herumreichen, ohne Server und ohne Internet. Reines ES5, identisch in systemtools-web und WP-web.apps.
   Wird vor montagsmaler.js geladen; die gemeinsamen Teile (Werkzeuge, Galerie, Punkteliste) kommen von dort über window.MMH.
   Ablauf: namen -> gib (Gerät weitergeben) -> wahl -> malen -> loesung -> gib … -> ende. Punkte wie auf dem Server (mm_treffer).
   localStorage „mm.local“: Namen, Einstellungen und der Stand der Runde samt Bildern. Wird die Seite beim Zeichnen neu geladen, ist derselbe noch einmal dran. */
var GERAET = (function (w, d) {
  "use strict";
  var S = null, H = null, m = null, tick = 0, endeT = 0, angebot = [], wort = null, tipp = [], sicht = false, um = false, da = false, sekunde = -1;
  function norm(s) { return String(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]/g, ""); }
  function misch(a) { var i, j, t; for (i = a.length - 1; i > 0; i--) { j = rnd(i + 1); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function save() { try { w.localStorage.setItem("mm.local", JSON.stringify(S)); } catch (e) { try { var g = S.gal; S.gal = []; w.localStorage.setItem("mm.local", JSON.stringify(S)); S.gal = g; } catch (x) {} } }
  function fresh() { return { names: [], phase: "namen", c: { rounds: 2, time: 80, hint: true, own: [], only: false }, used: [], p: [], gal: [] }; }
  function auf() {
    H = w.MMH; da = true;
    try { S = JSON.parse(H.ls("mm.local") || "null"); } catch (e) { S = null; }
    if (!S || !S.c || !S.names) { S = fresh(); }
    if (S.phase === "wahl" || S.phase === "malen") { S.phase = "gib"; }
    draw();
  }
  function phase(p) { S.phase = p; clearInterval(tick); save(); draw(); w.scrollTo(0, 0); }
  function zeichner() { return S.order[S.turn]; }

  function frei(l) { return l.filter(function (x) { return S.used.indexOf(norm(x)) < 0; }); }
  function aussuchen() {
    var own = misch(frei(S.c.own)), o = [], i, f, L = w.MONTAGSMALER_WOERTER;
    if (S.c.only) { if (own.length < 3) { S.used = []; own = misch(S.c.own.slice()); } return own.slice(0, 3).map(function (x) { return [x, 3]; }); }
    for (i = 0; i < 3; i++) { f = frei(L[i]); if (!f.length) { f = L[i]; } o.push([f[rnd(f.length)], i]); }
    if (own.length) { o[rnd(3)] = [own[0], 3]; }
    return o;
  }
  function start() {
    var i;
    if (S.c.only && S.c.own.length < 3) { H.err("Trag mindestens 3 eigene Wörter ein."); return; }
    S.p = S.names.map(function (n) { return { name: n, pts: 0, plus: 0 }; }); S.order = []; S.gal = []; S.turn = 0; S.pass = 1;
    for (i = 0; i < S.p.length; i++) { S.order.push(i); }
    misch(S.order); phase("gib");
  }
  function nimm(k) {
    var b = [], i;
    wort = angebot[k]; S.used.push(norm(wort[0]));
    for (i = 0; i < wort[0].length; i++) { if (/[A-Za-zÄÖÜäöüß]/.test(wort[0].charAt(i))) { b.push(i); } }
    tipp = S.c.hint ? misch(b.slice()).slice(0, b.length >= 5 ? 2 : b.length >= 3 ? 1 : 0) : [];
    sicht = um = false; endeT = +new Date() + S.c.time * 1000; phase("malen"); H.ton("los");
  }
  function fertig(i) {          // i = wer es erraten hat, -1 = niemand
    var f = wort[1] === 2 ? 1.5 : 1, r = Math.max(0, Math.min(1, (endeT - new Date()) / 1000 / S.c.time)), z = zeichner(), j, a, b;
    for (j = 0; j < S.p.length; j++) { S.p[j].plus = 0; }
    if (i >= 0) { a = Math.round((50 + 50 * r) * f); b = Math.round(25 * f); S.p[i].pts += a; S.p[i].plus = a; S.p[z].pts += b; S.p[z].plus = b; }
    S.gal.push({ w: wort[0], von: S.p[z].name, ok: i >= 0 ? 1 : 0, ops: befehle() }); S.wer = i;
    H.ton(i >= 0 ? "bonus" : "aus"); phase("loesung");
  }
  /* Zeichnung als kurze Befehlsliste: nur, was am Ende noch zu sehen ist */
  function befehle() {
    var o = [], s = m.schritte(), i;
    for (i = 0; i < s.length; i++) { if (s[i].t === "x") { o = []; } else if (s[i].t === "f") { o.push(["f", s[i].c, s[i].x, s[i].y]); } else { o.push(["l", s[i].c, s[i].w, s[i].p]); } }
    return o;
  }
  function weiter() {
    if (++S.turn >= S.order.length) { S.turn = 0; S.pass++; }
    if (S.pass > S.c.rounds) { S.pass = S.c.rounds; phase("ende"); if (w.SND) { w.SND.end(true); } return; }
    phase("gib");
  }

  function draw() {
    var h = "", i, b = H.box, ph = S.phase, z = ph !== "namen" && S.p[zeichner()];
    clearInterval(tick); b.onclick = klick; H.breit(ph === "malen" || ph === "ende"); m = null;
    if (ph === "namen") {
      h = '<h2>Auf einem Gerät</h2><p class="muted">Namen eintragen, dann das Gerät herumreichen. Geraten wird laut.</p>' +
        '<div class="row"><input type="text" class="grow" id="lName" maxlength="20" placeholder="Name" aria-label="Name" autocomplete="off"><button type="button" class="btn" id="lAdd">Hinzufügen</button></div>';
      for (i = 0; i < S.names.length; i++) { h += '<div class="pl"><span class="nm">' + H.esc(S.names[i]) + '</span><button type="button" class="btn text" data-ldel="' + i + '" aria-label="' + H.esc(S.names[i]) + ' entfernen" style="min-height:32px">✕</button></div>'; }
      h += "<h3>Einstellungen</h3>" + H.cfgHtml(S.c, true) + '<p class="err" id="bErr"></p><button type="button" class="btn big" id="lStart"' + (S.names.length < 3 ? " disabled" : "") + ">Spiel starten</button>" +
        (S.names.length < 3 ? '<p class="muted">Es braucht mindestens 3 Mitspieler.</p>' : "") + '<button type="button" class="btn text" id="lBack">Zurück</button>';
    } else if (ph === "gib") {
      h = '<div class="mm-kopf"><div><small>Durchgang ' + S.pass + " von " + S.c.rounds + '</small><div class="mm-wort">' + H.esc(z.name) + ' zeichnet</div></div></div><div class="card" style="text-align:center"><p>Gib das Gerät an</p><p style="font-size:28px;font-weight:800">' + H.esc(z.name) +
        '</p><p class="muted">Alle anderen schauen kurz weg.</p><button type="button" class="btn big" id="lZeig" style="margin:0">Ich bin ' + H.esc(z.name) + " – Wörter zeigen</button></div><h3>Punkte</h3>" + H.rangHtml(S.p.map(ohnePlus)) + '<button type="button" class="btn text" id="lQuit">Spiel abbrechen</button>';
    } else if (ph === "wahl") {
      h = '<div class="card"><p><b>Welches Wort zeichnest du?</b></p>' + angebot.map(function (o, k) { return '<button type="button" class="btn big' + (k === 1 ? "" : " tonal") + '" data-lw="' + k + '">' + H.esc(o[0]) + ' <small style="font-weight:400">' + H.STUFE[o[1]] + "</small></button>"; }).join("") + '<p class="muted" style="margin:0">Danach siehst nur du dein Wort noch einmal, wenn du auf „Wort zeigen“ tippst. Die Zeit läuft ab deiner Wahl.</p></div>';
    } else if (ph === "malen") {
      h = '<div class="mm-kopf"><div><small>' + H.esc(z.name) + ' zeichnet</small><div class="mm-wort' + (wort[0].length > 13 ? " lang" : "") + '" id="mWort"></div></div><div class="rechts"><div class="zeit" id="mZeit"></div><button type="button" class="btn text" id="lWort"></button></div></div>' +
        '<div class="mm-bild" id="mBild"><canvas id="mCv" aria-label="Zeichenfläche"></canvas></div><div id="mWerk">' + H.werkHtml() + '</div><p class="muted" id="lFrage"></p><div class="namen">' +
        S.p.map(function (p, k) { return k === zeichner() ? "" : '<button type="button" class="btn" data-lhat="' + k + '">' + H.esc(p.name) + "</button>"; }).join("") + '<button type="button" class="btn text" id="lNie">Niemand, weiter</button></div>';
    } else if (ph === "loesung") {
      i = S.gal[S.gal.length - 1];
      h = '<div class="mm-kopf"><div><small>' + (S.wer >= 0 ? H.esc(S.p[S.wer].name) + " hat es erraten. " : "Niemand hat es erraten. ") + 'Das Wort war</small><div class="mm-wort">' + H.esc(i.w) + '</div></div></div><canvas class="held" id="lBild" width="800" height="600"></canvas><button type="button" class="btn big" id="lWeiter">Weiter</button><h3>Punkte</h3>' + H.rangHtml(S.p);
    } else {
      h = '<div class="mm-kopf" style="text-align:center"><div><div class="mm-wort">' + H.esc(H.siegHtml(S.p)) + '</div></div></div><button type="button" class="btn big" id="lStart">Noch einmal mit denselben Leuten</button><button type="button" class="btn tonal big" id="lSetup">Namen und Einstellungen</button><h3>Endstand</h3>' + H.rangHtml(S.p.map(ohnePlus)) +
        '<h3>Galerie</h3><p class="muted">Tippe ein Bild an, um es groß zu sehen und zu speichern. Die Bilder liegen nur auf diesem Gerät und verschwinden mit der nächsten Runde.</p>' + H.galerieHtml(S.gal);
    }
    b.innerHTML = '<div id="lRoot">' + h + "</div>";
    if (ph === "namen") {
      H.enterKey("lName", add);
      H.cfgBinden(S.c, function () { S.c.time = Math.max(30, Math.min(180, S.c.time || 80)); H.id("cTime").value = S.c.time; save(); });
    } else if (ph === "malen") {
      m = w.MALER.neu(H.id("mCv")); H.werkAn(H.id("mWerk"), m); m.an(true); sekunde = -1; passt(); lauf(); tick = setInterval(lauf, 250);
    } else if (ph === "loesung") { w.MALER.klein(H.id("lBild"), i.ops); }
    else if (ph === "ende") { for (i = 0; i < S.gal.length; i++) { H.galerieMalen(b, i, S.gal[i]); } }
  }
  function ohnePlus(p) { return { name: p.name, pts: p.pts }; }
  function passt() { var g = H && H.id("mBild"), k = d.querySelector("header.top"); if (g && da && m) { H.groesse(g, (k ? k.offsetHeight : 0) + 84 + H.id("mWerk").offsetHeight + 60); } }
  w.addEventListener("resize", passt, false);
  function lauf() {
    if (!m || !H.id("mZeit")) { clearInterval(tick); return; }
    m.holen();                                                                           // die Befehlsliste braucht hier niemand, befehle() liest die Schritte
    var s = Math.max(0, Math.ceil((endeT - new Date()) / 1000)), v = 1 - s / S.c.time, auf = tipp.slice(0, v >= .75 ? 2 : v >= .5 ? 1 : 0), a = [], i, e = H.id("mZeit"), c;
    for (i = 0; i < wort[0].length; i++) { c = wort[0].charAt(i); a.push(!/[A-Za-zÄÖÜäöüß]/.test(c) || auf.indexOf(i) >= 0 ? c : "_"); }
    H.setz("mWort", sicht ? H.esc(wort[0]) : H.maskeHtml(a)); H.wortPasst(sicht ? null : a); H.setz("lWort", sicht ? "Verstecken" : "Wort zeigen");
    e.innerHTML = s; e.className = "zeit" + (s <= 10 ? " eng" : "");
    if (s !== sekunde && s <= 5 && s > 0 && sekunde > 0) { H.ton("tick"); }
    if (!s && !um) { um = true; m.an(false); H.ton("aus"); H.brumm([200, 100, 200]); }
    sekunde = s;
    H.setz("lFrage", um ? "Die Zeit ist um. Hat es noch jemand erraten?" : "Wer hat es zuerst gerufen?");
  }
  function add() {
    var e = H.id("lName"), n = H.trim(e.value);
    if (!n) { return; }
    if (S.names.length >= 12) { H.err("Mehr als 12 Leute gehen nicht."); return; }
    if (S.names.some(function (x) { return x.toLowerCase() === n.toLowerCase(); })) { H.err("Diesen Namen gibt es schon."); return; }
    S.names.push(n); save(); draw(); H.id("lName").focus();
  }
  function klick(e) {
    var t, b = H.box;
    if ((t = H.mitAttr(e, "data-ldel", b))) { S.names.splice(+t.getAttribute("data-ldel"), 1); save(); draw(); return; }
    if ((t = H.mitAttr(e, "data-lw", b))) { nimm(+t.getAttribute("data-lw")); return; }
    if ((t = H.mitAttr(e, "data-lhat", b))) { fertig(+t.getAttribute("data-lhat")); return; }
    if ((t = H.mitAttr(e, "data-bild", b))) { H.gross(S.gal[+t.getAttribute("data-bild")]); return; }
    t = H.mitAttr(e, "id", b); t = t && t.id;
    if (t === "lAdd") { add(); }
    else if (t === "lStart") { start(); }
    else if (t === "lBack") { da = false; H.home(); }
    else if (t === "lZeig") { angebot = aussuchen(); phase("wahl"); }
    else if (t === "lWort") { sicht = !sicht; lauf(); }
    else if (t === "lNie") { fertig(-1); }
    else if (t === "lWeiter") { weiter(); }
    else if (t === "lSetup") { S.gal = []; phase("namen"); }
    else if (t === "lQuit") { if (w.confirm("Spiel abbrechen? Die Namen bleiben.")) { S.gal = []; phase("namen"); } }
  }
  return { auf: auf, busy: function () { return da && !!S && S.phase !== "namen" && S.phase !== "ende"; }, test: function () { return { S: S, wort: wort, m: m, ende: function (t) { endeT = t; } }; } };
})(window, document);
