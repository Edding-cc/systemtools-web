/* edding – Spieleabend (Wunsch vom 24.12.2026). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js, common.js, blockieren.js, mehrspieler.js und abend.js.

   Alle treten einmal per Code bei. Der Gastgeber wählt hier das nächste Spiel, die Seiten der anderen wechseln von selbst dorthin und kommen
   danach zurück (assets/abend.js). Spiele, Punkte und Wertung liegen auf dem Server, siehe api/_abend.php und api/abend.php.
   Adresse: ?code=XXXXXX = beitreten (Link, QR-Code, Codeeingabe der Startseite), ?t=NUMMER = diesen Abend zeigen. */
(function (w, d) {
  "use strict";
  var PUBLIC = "https://edding.sytes.net", AB = w.AB, server = !!(AB && w.UI && w.UI.onServer);
  /* So legt der Browser des Gastgebers eine Runde an; das Quiz braucht dazu eins der eigenen Quizze. Alles andere legt der Server an. */
  var RUNDE = { stadtland: "stadtland", schaetzrunde: "schaetzrunde", montagsmaler: "montagsmaler", bluescreen: "bluescreen", imposter: "imposter", werwolf: "ww", quiz: "quiz" };
  var box = d.getElementById("sa"), v = null, tid = 0, timer = 0, busy = false, view = "", frage = null, frageId = 0, games = {}, los = 0;
  /* Auswahl des Gastgebers: g = Spiel ("" = keins, "eigen" = Brettspiel), aus = {Spieler: 1}, x2, titel, pl = {Spieler: Platz}, quiz = Nummer, quizze = Liste */
  var sel = null, laden = false, zeigCode = false;

  /* ---------- Hilfen ---------- */
  function ls(k, x) { try { if (x === undefined) { return w.localStorage.getItem(k); } if (x === null) { w.localStorage.removeItem(k); } else { w.localStorage.setItem(k, x); } } catch (e) {} return null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function q(s) { return box.querySelector(s); }
  function on(s, fn) { var e = q(s); if (e) { e.onclick = fn; } }
  function err(m) { var e = q("#saErr"); if (e) { e.innerHTML = esc(m || ""); } }
  function setHtml(e, h, still) { if (e && e._h !== h) { e._h = h; if (!still) { e.innerHTML = h; } } }
  function hidden() { return !!(d.hidden || d.msHidden); }
  /* nach oben bis zu diesem Element; die Kopfzeile bleibt stehen und braucht Platz */
  function hoch(e) { var y = e.getBoundingClientRect().top - 70; if (y < 0) { w.scrollBy(0, y); } }
  function url(s) { if (w.history && w.history.replaceState) { w.history.replaceState(null, "", w.location.pathname + s); } }
  function und(a) { return a.length > 1 ? a.slice(0, -1).join(", ") + " und " + a[a.length - 1] : a[0] || ""; }
  function pkt(n) { return n + (n === 1 ? " Punkt" : " Punkte"); }
  function member(id) { for (var i = 0; i < v.members.length; i++) { if (v.members[i].id === id) { return v.members[i]; } } return null; }
  function nameOf(id) { var m = member(id); return m ? m.name : "?"; }
  function host() { return v.host === v.me; }
  function neuSel() { sel = { g: "", aus: {}, x2: false, titel: "", pl: {}, quiz: 0, quizze: sel ? sel.quizze : null }; }
  function joinUrl(code) {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost" || /\.lan$/.test(h);
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "?code=" + code;
  }
  function ck(id, an, text, attr) { return '<label class="sa-ck"><input type="checkbox" ' + (attr || "") + ' id="' + id + '"' + (an ? " checked" : "") + "><span>" + text + "</span></label>"; }
  /* Rang nach Punkten: [{id, name, pts, platz, …}], gleiche Punkte = gleicher Platz */
  function rang() {
    var l = v.members.slice(0), i;
    l.sort(function (a, b) { return b.pts - a.pts || (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1); });
    for (i = 0; i < l.length; i++) { l[i].platz = i && l[i].pts === l[i - 1].pts ? l[i - 1].platz : i + 1; }
    return l;
  }

  /* ---------- Start: anlegen, beitreten, eigene Abende ---------- */
  function home(msg) {
    clearTimeout(timer); frageZu(); tid = 0; v = null; view = "home"; url("");
    if (!server) { box.innerHTML = '<p class="sa-note">Spieleabende gibt es nur auf edding.sytes.net.</p>'; return; }
    MP.name(box, function () {
      AB.post({ a: "mine" }, function (e, r, s) {
        var h, i, x, mode = ls("ab.mode") === "tisch" ? "tisch" : "online";
        if (view !== "home") { return; }
        if (e) { box.innerHTML = '<div class="card"><p class="err">' + esc(s === 404 ? "Der Spieleabend ist auf dem Server noch nicht eingerichtet." : e) + '</p><button type="button" class="btn tonal" id="saRe">Nochmal</button></div>'; on("#saRe", function () { home(msg); }); return; }
        h = '<div class="card"><h3>Neuer Spieleabend</h3><p class="sa-note">Alle treten einmal bei. Danach sucht der Gastgeber ein Spiel nach dem anderen aus, und am Ende gibt es eine Gesamtwertung.</p>' +
          '<div class="seg" role="group" aria-label="Wo seid ihr?"><button type="button" data-m="online" aria-pressed="' + (mode === "online") + '">Jeder woanders</button><button type="button" data-m="tisch" aria-pressed="' + (mode === "tisch") + '">Alle am Tisch</button></div>' +
          '<div class="sa-row"><button type="button" class="btn" id="saNew">Anlegen</button></div></div>' +
          '<div class="card"><h3>Mit Code beitreten</h3><div class="sa-row"><input type="text" id="saCode" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" aria-label="Code des Spieleabends">' +
          '<button type="button" class="btn tonal" id="saJoin">Beitreten</button></div></div><p class="err" id="saErr" role="status">' + esc(msg || "") + "</p>";
        if (r.list.length) {
          h += '<div class="card"><h3>Deine Spieleabende</h3><ul class="sa-list">';
          for (i = 0; i < r.list.length; i++) {
            x = r.list[i];
            h += '<li><span class="sa-g">' + x.n + (x.n === 1 ? " Person" : " Leute") + "<small>" + (x.spiele === 1 ? "1 Spiel" : x.spiele + " Spiele") + (x.status === "offen" ? "" : " · beendet") + '</small></span><button type="button" class="btn tonal" data-t="' + x.t + '">Öffnen</button></li>';
          }
          h += '</ul><p class="sa-note">Ein Spieleabend wird einen Tag nach der letzten Aktivität gelöscht.</p></div>';
        }
        box.innerHTML = h;
        on("#saNew", function () { q("#saNew").disabled = true; AB.post({ a: "create", mode: mode }, function (e2, r2) { if (e2) { q("#saNew").disabled = false; err(e2); return; } zeigCode = true; open(r2); }); });
        on("#saJoin", function () { join(q("#saCode").value); });
        q("#saCode").onkeydown = function (ev) { ev = ev || w.event; if (ev.keyCode === 13) { join(q("#saCode").value); } };
        var ms = box.querySelectorAll("[data-m]"), bs = box.querySelectorAll("[data-t]");
        for (i = 0; i < ms.length; i++) { ms[i].onclick = function () { mode = this.getAttribute("data-m"); ls("ab.mode", mode); for (var k = 0; k < ms.length; k++) { ms[k].setAttribute("aria-pressed", ms[k] === this); } }; }
        for (i = 0; i < bs.length; i++) { bs[i].onclick = function () { show(+this.getAttribute("data-t")); }; }
      });
    }, function () { w.location.href = ROOT; });
  }
  function join(code, ok) {
    code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 6) { err("Der Code hat 6 Zeichen."); return; }
    AB.post({ a: "join", code: code, ok: ok ? 1 : null }, function (e, r, s, x) {
      if (x && x.blocked) { w.BL.join(x.blocked, function (y) { if (y) { join(code, true); } else { home(); } }); return; }
      if (e) { if (q("#saErr")) { err(e); } else { home(e); } return; }
      open(r);
    });
  }
  function show(id) { tid = id; view = ""; neuSel(); url("?t=" + id); poll(); }
  function open(r) { tid = r.t; view = ""; neuSel(); url("?t=" + tid); update(r); again(); }

  /* ---------- Abfrage ---------- */
  function again() { clearTimeout(timer); if (tid) { timer = setTimeout(poll, hidden() || v && v.status !== "offen" ? 10000 : 2500); } }
  function poll() {
    clearTimeout(timer);
    if (!tid || busy) { again(); return; }
    var my = tid; busy = true;
    AB.post({ a: "state", t: my, spiele: games.schach ? null : 1 }, function (e, r, s) {
      busy = false;
      if (my !== tid) { return; }
      if (e) { if (s === 401 || s === 403 || s === 404) { raus(e); return; } err(e); timer = setTimeout(poll, 5000); return; }
      update(r); again();
    });
  }
  function raus(e) { ls("ab.id", null); AB.nr(0); home(e); }
  function act(p, cb) {
    var my = tid; p.t = tid;
    AB.post(p, function (e, r) {
      if (my !== tid) { return; }
      frageId = 0;
      if (cb) { cb(e, r); }
      if (e) { err(e); return; }
      if (r.t) { update(r); err(""); } else { raus(); }
    });
  }
  function update(r) {
    var j = r.jetzt;
    v = r; if (r.games) { games = r.games; }
    ls("ab.id", v.status === "offen" ? v.t : null); ls("ab.zeit", +new Date());
    if (!j) { AB.nr(0); }
    ask();
    /* Ein neues Spiel öffnet sich von selbst; wer aus einem laufenden Spiel hierher kommt, bleibt hier */
    if (j && j.url && AB.nr() !== j.nr && los !== j.nr) { los = j.nr; try { SND.play("dran"); } catch (e) {} setTimeout(function () { if (v && v.jetzt && v.jetzt.nr === los) { AB.go(v); } }, 1500); }
    if (v.status === "offen") { abend(); } else { ende(); }
  }

  /* ---------- Blockierte Personen (wie in den Runden) ---------- */
  function frageZu() { if (frage) { frage.close(); } frage = null; frageId = 0; }
  function ask() {
    var x = v.ask && v.ask[0], h = host();
    if (!x) { if (frageId > 0) { frageZu(); } return; }
    if (x.id === frageId) { return; }
    frageZu(); frageId = x.id;
    frage = w.BL.ask({ title: x.name + " ist blockiert", text: h ? x.name + " möchte zu deinem Spieleabend dazukommen. Wirklich zusammen spielen?" : x.name + " ist auch bei diesem Spieleabend. Möchtest du bleiben?",
      yes: h ? "Zulassen" : "Bleiben", no: h ? "Nein" : "Spieleabend verlassen",
      done: function (y) { frage = null; if (y) { act({ a: "allow", who: x.id }); } else if (h) { act({ a: "deny", who: x.id }); } else { act({ a: "leave" }); } } });
  }
  function sicher(titel, text, ja, fn) { w.BL.ask({ title: titel, text: text, yes: ja, no: "Zurück", done: function (y) { if (y) { fn(); } } }); }

  /* ---------- Der Abend ---------- */
  function abend() {
    if (view !== "abend") {
      view = "abend";
      box.innerHTML = '<div class="card" id="saTop"></div><p class="err" id="saErr" role="status"></p><div class="card" id="saWahl" style="display:none"></div><div class="card"><h3>Zwischenstand</h3><ul class="sa-list" id="saMem"></ul>' +
        '<button type="button" class="btn tonal" id="saInv" aria-expanded="false">Leute einladen</button><div id="saQrBox" style="display:none"><p class="sa-note">QR-Code scannen, Link öffnen oder den Code hier oder auf der Startseite eingeben. Dazukommen geht jederzeit:</p>' +
        '<div class="sa-code">' + esc(v.code) + '</div><span id="saQr"></span><div class="sa-row"><button type="button" class="btn tonal" id="saCopy">Link kopieren</button></div></div></div>' +
        '<div class="card" id="saSpiele"></div><div class="sa-row" id="saFuss"></div>';
      on("#saInv", function () { zeigCode = !zeigCode; einladen(); });
      on("#saCopy", function () {
        var link = joinUrl(v.code), done = function () { q("#saCopy").innerHTML = "Kopiert"; }, alt = function () { w.prompt("Link:", link); };
        if (w.navigator.clipboard && w.navigator.clipboard.writeText) { w.navigator.clipboard.writeText(link).then(done, alt); } else { alt(); }
      });
      q("#saMem").onclick = klickMem; q("#saSpiele").onclick = klickSpiele; q("#saFuss").onclick = klickFuss; q("#saTop").onclick = klickTop;
      q("#saWahl").onclick = klickWahl; q("#saWahl").onchange = q("#saWahl").oninput = eingabe;
      einladen();
    }
    oben(); wahl(); stand(); spiele();
    setHtml(q("#saFuss"), (host() ? '<button type="button" class="btn tonal" data-f="ende">Abend beenden</button><button type="button" class="btn text" data-f="mode">' + (v.mode === "tisch" ? "Wir sitzen nicht mehr am Tisch" : "Wir sitzen am Tisch") + "</button>" : "") +
      '<button type="button" class="btn text" data-f="leave">Verlassen</button>');
  }
  function einladen() {
    q("#saQrBox").style.display = zeigCode ? "" : "none"; q("#saInv").setAttribute("aria-expanded", zeigCode);
    if (zeigCode && !q("#saQr").innerHTML) { MP.qr(q("#saQr"), joinUrl(v.code)); }
  }
  function oben() {
    var j = v.jetzt, h, w1 = "", i, m = member(v.me);
    if (j) {
      h = '<p class="sa-kind">Spiel ' + j.nr + (j.x2 ? " · zählt doppelt" : "") + "</p><h3>" + esc(j.titel) + "</h3><p>" +
        (j.url ? (AB.nr() === j.nr ? "Das Spiel läuft noch." : "Es geht los …") : j.aus.indexOf(v.me) >= 0 ? "Du setzt aus und bekommst den Durchschnitt der anderen." : "Du bist bei diesem Spiel nicht dabei. Beim nächsten geht es für dich weiter.") + "</p>" +
        '<div class="sa-row">' + (j.url ? '<button type="button" class="btn" data-o="go">Zum Spiel</button>' : "") + (host() ? '<button type="button" class="btn text" data-o="stopp">Spiel abbrechen</button>' : "") + "</div>";
    } else {
      h = (v.hin ? '<p class="sa-note">' + esc(v.hin) + "</p>" : "");
      if (host()) { h += "<h3>" + (v.spiele.length ? "Was kommt als Nächstes?" : "Womit fangt ihr an?") + '</h3><p class="sa-note">Tipp auf ein Spiel. Alle, die gerade hier sind, kommen von selbst mit.</p>'; }
      else {
        for (i in games) { if (Object.prototype.hasOwnProperty.call(games, i)) { w1 += '<option value="' + i + '"' + (m && m.w === i ? " selected" : "") + ">" + esc(games[i].titel) + "</option>"; } }
        h += "<h3>Gleich geht es " + (v.spiele.length ? "weiter" : "los") + "</h3><p>" + esc(nameOf(v.host)) + ' sucht das nächste Spiel aus. Bleib auf dieser Seite, es öffnet sich von selbst.</p><label class="fld" for="saWunsch">Dein Wunsch</label><select id="saWunsch"><option value="">egal</option>' + w1 + "</select>";
      }
    }
    if (v.nimm) { h += '<p class="sa-note sa-last">' + esc(nameOf(v.host)) + ' ist gerade nicht da.</p><button type="button" class="btn tonal" data-o="nimm">Gastgeber werden</button>'; }
    setHtml(q("#saTop"), h);
    if (q("#saWunsch")) { q("#saWunsch").onchange = function () { act({ a: "wunsch", game: this.value }); }; }
  }
  function klickTop(e) {
    var t = (e || w.event).target || w.event.srcElement, o = t.getAttribute && t.getAttribute("data-o"), j = v.jetzt;
    if (o === "go") { AB.go(v); }
    else if (o === "nimm") { act({ a: "nimm" }); }
    else if (o === "stopp") { sicher("Spiel abbrechen?", j.titel + " zählt dann nicht. Alle kommen hierher zurück.", "Abbrechen", function () { act({ a: "stopp", nr: j.nr }); }); }
  }

  /* ---------- Auswahl des Gastgebers ---------- */
  function da() { return v.members.filter(function (m) { return m.da; }); }
  function mit() { return da().filter(function (m) { return !sel.aus[m.id]; }); }
  /* warum geht das Spiel gerade nicht? "" = es geht. alle: ohne Rücksicht auf die, die aussetzen */
  function hindernis(g, n) { return g.art === "duell" && da().length > 2 ? "nur zu zweit" : n < g.min ? (g.art === "duell" ? "nur zu zweit" : "ab " + g.min + " Leuten") : n > g.max ? "bis " + g.max + " Leute" : ""; }
  function wahl(still) {
    var e = q("#saWahl"), an = host() && !v.jetzt, k, h = "", ids = [], n = da().length, w1 = {}, zwei = n === 2, x, g, i, m, warum;
    e.style.display = an ? "" : "none";
    if (!an) { return; }
    if (!sel.g) {
      for (i = 0; i < v.members.length; i++) { m = v.members[i]; if (m.w) { (w1[m.w] = w1[m.w] || []).push(m.name); } }
      for (k in games) { if (Object.prototype.hasOwnProperty.call(games, k) && (games[k].art !== "duell" || zwei)) { ids.push(k); } }
      ids.sort(function (a, b) { return (w1[b] || []).length - (w1[a] || []).length || (games[a].titel.toLowerCase() < games[b].titel.toLowerCase() ? -1 : 1); });
      for (i = 0; i < ids.length; i++) {
        /* zu viele Leute sind kein Hindernis, dann setzen welche aus */
        x = games[ids[i]]; warum = n < x.min ? hindernis(x, n) : "";
        h += '<button type="button" class="sa-spiel" data-g="' + ids[i] + '"' + (warum ? " disabled" : "") + "><b>" + esc(x.titel) + "</b><small>" + (warum || (x.max < n ? "bis " + x.max + " Leute, " + (n - x.max) + (n - x.max === 1 ? " setzt aus" : " setzen aus") : w1[ids[i]] ? "" : x.art === "duell" ? "zu zweit" : x.min + " bis " + x.max + " Leute")) +
          (w1[ids[i]] ? (warum ? " · " : "") + "Wunsch von " + esc(und(w1[ids[i]])) : "") + "</small></button>";
      }
      h = '<div class="sa-spiele">' + h + '<button type="button" class="sa-spiel" data-g="eigen"><b>Eigenes Spiel</b><small>Brett- oder Kartenspiel, du trägst die Plätze ein</small></button></div>' +
        (zwei ? "" : '<p class="sa-note sa-last">Schach, Dame und die anderen Spiele für zwei erscheinen, wenn ihr genau zu zweit seid.</p>');
    } else if (sel.g === "eigen") {
      h = '<h3>Eigenes Spiel</h3><label class="fld" for="sTitel">Name des Spiels</label><input type="text" id="sTitel" maxlength="40" autocomplete="off" placeholder="z. B. Kniffel" value="' + esc(sel.titel) + '"><ul class="sa-list">';
      for (i = 0; i < v.members.length; i++) {
        m = v.members[i];
        h += '<li><label class="sa-g" for="sP' + m.id + '">' + esc(m.name) + '</label><select id="sP' + m.id + '" data-p="' + m.id + '"><option value="">war nicht dabei</option>';
        for (k = 1; k <= v.members.length; k++) { h += '<option value="' + k + '"' + (sel.pl[m.id] === k ? " selected" : "") + ">Platz " + k + "</option>"; }
        h += "</select></li>";
      }
      h += '</ul><p class="sa-note">Gleicher Platz geht auch.</p>' + ck("sX2", sel.x2, "Zählt doppelt") + '<div class="sa-row"><button type="button" class="btn" data-w="eintragen">Eintragen</button><button type="button" class="btn text" data-w="zurueck">Zurück</button></div>';
    } else {
      g = games[sel.g];
      h = "<h3>" + esc(g.titel) + "</h3>";
      if (sel.g === "quiz") {
        if (!sel.quizze) { h += '<p class="sa-note">Deine Quizze werden geladen …</p>'; ladeQuizze(); }
        else if (!sel.quizze.length) { h += '<p>Du hast noch kein Quiz vom Typ „Wettbewerb“. Leg zuerst eins an, danach steht es hier zur Auswahl.</p><p><a href="../quiz/">Zum Live-Quiz</a></p>'; }
        else {
          h += '<p class="sa-note">Du moderierst und bekommst den Durchschnitt der anderen.</p><label class="fld" for="sQuiz">Welches Quiz?</label><select id="sQuiz">';
          for (i = 0; i < sel.quizze.length; i++) { h += '<option value="' + sel.quizze[i].id + '"' + (sel.quizze[i].id === sel.quiz ? " selected" : "") + ">" + esc(sel.quizze[i].title) + " (" + sel.quizze[i].n + (sel.quizze[i].n === 1 ? " Frage" : " Fragen") + ")</option>"; }
          h += "</select>";
        }
      }
      if (g.art !== "duell") {
        h += '<p class="fld sa-aus">Wer setzt aus?</p>';
        for (i = 0; i < v.members.length; i++) { m = v.members[i]; if (m.da && !(g.art === "runde" && m.id === v.me)) { h += ck("sA" + m.id, !!sel.aus[m.id], esc(m.name), 'data-aus="' + m.id + '"'); } }
        h += '<p class="sa-note">Wer aussetzt, bekommt den Durchschnitt der anderen.</p>';
      }
      h += ck("sX2", sel.x2, "Zählt doppelt") + '<p class="sa-note" id="sWarum"></p><div class="sa-row"><button type="button" class="btn" data-w="los">Starten</button><button type="button" class="btn text" data-w="zurueck">Zurück</button></div>';
    }
    setHtml(e, h, still);
    if (sel.g && sel.g !== "eigen") {
      warum = hindernis(games[sel.g], mit().length);
      setHtml(q("#sWarum"), warum ? "Gerade sind " + mit().length + " dabei, das Spiel geht " + warum + "." : "");
      q('[data-w="los"]').disabled = !!warum || laden || (sel.g === "quiz" && !sel.quiz);
    }
  }
  function ladeQuizze() {
    if (laden) { return; }
    laden = true;
    anlegen("quiz", { a: "meine" }, function (e, r) {
      laden = false;
      if (e) { err(e); sel.g = ""; } else { sel.quizze = r.l.filter(function (x) { return x.mode === "wettbewerb"; }); sel.quiz = sel.quizze.length ? sel.quizze[0].id : 0; }
      wahl();
    });
  }
  function eingabe(e) {
    var t = (e || w.event).target, p;
    if (!t || !t.id) { return; }
    if (t.id === "sTitel") { sel.titel = t.value; }
    else if (t.id === "sX2") { sel.x2 = t.checked; }
    else if (t.id === "sQuiz") { sel.quiz = +t.value; }
    else if ((p = t.getAttribute("data-p"))) { sel.pl[p] = +t.value || 0; }
    else if ((p = t.getAttribute("data-aus"))) { if (t.checked) { sel.aus[p] = 1; } else { delete sel.aus[p]; } }
    wahl(true);   // nur merken, das Feld bleibt, wie es ist
  }
  function klickWahl(e) {
    var t = (e || w.event).target, g, a;
    while (t && t !== this && !(t.getAttribute && (t.getAttribute("data-g") || t.getAttribute("data-w")))) { t = t.parentNode; }
    if (!t || t === this || t.disabled) { return; }
    g = t.getAttribute("data-g"); a = t.getAttribute("data-w"); err("");
    if (g) { sel.g = g; if (g === "quiz") { sel.quizze = null; } wahl(); hoch(q("#saWahl")); }
    else if (a === "zurueck") { neuSel(); wahl(); }
    else if (a === "eintragen") { act({ a: "eigen", titel: sel.titel, x2: sel.x2 ? 1 : 0, pl: plaetze() }, function (f) { if (!f) { neuSel(); } }); }
    else if (a === "los") { starten(); }
  }
  function plaetze() { var o = {}, k; for (k in sel.pl) { if (sel.pl[k]) { o[k] = sel.pl[k]; } } return JSON.stringify(o); }
  /* Anfrage an die Schnittstelle eines Spiels */
  function anlegen(api, p, cb) {
    var x = new XMLHttpRequest(), b = [], k;
    p.token = ls("lb.token") || "";
    for (k in p) { if (Object.prototype.hasOwnProperty.call(p, k) && p[k] != null) { b.push(k + "=" + encodeURIComponent(p[k])); } }
    x.open("POST", "/api/" + api + ".php", true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded"); x.timeout = 12000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null; try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && r) { cb(null, r); } else { cb((r && r.error) || "Server nicht erreichbar"); }
    };
    x.send(b.join("&"));
  }
  function starten() {
    var g = sel.g, api = RUNDE[g], p = { a: "los", game: g, x2: sel.x2 ? 1 : 0, aus: JSON.stringify(Object.keys(sel.aus).map(Number)) };
    function melden() { act(p, function (e) { laden = false; if (!e) { neuSel(); } else { wahl(); } }); }
    if (laden) { return; }
    laden = true; wahl();
    if (games[g].art !== "runde") { melden(); return; }
    if (!api) { api = g; }
    anlegen(api, g === "quiz" ? { a: "start", id: sel.quiz } : { a: "create", cfg: g === "stadtland" ? ls("sl.cfg") : g === "schaetzrunde" ? ls("sz.cfg") : null }, function (e, r) {
      if (e) { laden = false; wahl(); err(e); return; }
      if (g === "quiz") { ls("qz.host", r.code + " " + r.key); }
      p.code = r.code; melden();
    });
  }

  /* ---------- Zwischenstand und Liste der Spiele ---------- */
  function stand() {
    var l = rang(), h = "", i, m, j = v.jetzt;
    for (i = 0; i < l.length; i++) {
      m = l[i];
      h += '<li><i class="sa-pl">' + (v.spiele.length ? m.platz + "." : "") + '</i><span class="sa-g' + (m.id === v.me ? " me" : "") + '">' + esc(m.name) + (m.id === v.me ? " (du)" : "") + (m.blk ? " <i>(blockiert)</i>" : "") + "<small>" +
        und([m.id === v.host ? "Gastgeber" : "", !m.da && !j ? "gerade nicht da" : "", m.w && games[m.w] && !j ? "wünscht sich " + esc(games[m.w].titel) : ""].filter(Boolean)) + "</small></span><b>" + m.pts + "</b>" +
        (m.id !== v.me ? w.BL.btn("data-bl", m.id, m.name) : '<span class="bl-dots"></span>') + "</li>";
    }
    setHtml(q("#saMem"), h);
  }
  function klickMem(e) {
    var t = (e || w.event).target, id = t && t.getAttribute && t.getAttribute("data-bl"), m = id && member(+id), f;
    if (!m) { return; }
    if (!host()) { w.BL.toggle(m.id, m.name, m.blk, function () { poll(); }); return; }
    f = w.BL.ask({ title: m.name, html: '<p><button type="button" class="btn tonal" data-x="gast">Zum Gastgeber machen</button><button type="button" class="btn tonal" data-x="kick">Entfernen</button><button type="button" class="btn tonal" data-x="block">' + (m.blk ? "Blockierung aufheben" : "Blockieren") + "</button></p>", yes: "Schließen", no: false, done: function () {} });
    var bs = d.querySelectorAll(".bl-box [data-x]"), i;
    for (i = 0; i < bs.length; i++) {
      bs[i].onclick = function () {
        var x = this.getAttribute("data-x"); f.close();
        if (x === "block") { w.BL.toggle(m.id, m.name, m.blk, function () { poll(); }); }
        else if (x === "gast") { act({ a: "gast", who: m.id }); }
        else { sicher(m.name + " entfernen?", "Mit dem Code kann " + m.name + " wieder dazukommen und hat dann seine Punkte noch.", "Entfernen", function () { act({ a: "kick", who: m.id }); }); }
      };
    }
  }
  function ergebnis(s) {
    var l = [], k;
    for (k in s.p) { if (Object.prototype.hasOwnProperty.call(s.p, k)) { l.push([nameOf(+k), s.p[k][0], s.p[k][2] === "schnitt"]); } }
    l.sort(function (a, b) { return b[1] - a[1] || (a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1); });
    return l;
  }
  function spiele() {
    var h = "", i, s, l, k, h2 = host() && v.status === "offen";
    for (i = v.spiele.length - 1; i >= 0; i--) {
      s = v.spiele[i]; l = ergebnis(s);
      for (k = 0; k < l.length; k++) { l[k] = esc(l[k][0]) + "&nbsp;" + l[k][1] + (l[k][2] ? "*" : ""); }
      h += '<li><span class="sa-g">' + (i + 1) + ". " + esc(s.titel) + (s.x2 ? " (doppelt)" : "") + "<small>" + (l.join(" · ") || "niemand mehr da") + "</small></span>" + (h2 ? '<button type="button" class="btn text" data-weg="' + s.nr + '" aria-label="' + esc(s.titel) + ' streichen">Streichen</button>' : "") + "</li>";
    }
    q("#saSpiele").style.display = h ? "" : "none";
    setHtml(q("#saSpiele"), '<h3>Gespielt</h3><ul class="sa-list">' + h + "</ul>" + (h.indexOf("*") >= 0 ? '<p class="sa-note">* hat ausgesetzt oder geleitet und bekommt den Durchschnitt</p>' : ""));
  }
  function klickSpiele(e) {
    var t = (e || w.event).target, nr = t && t.getAttribute && +t.getAttribute("data-weg"), i;
    if (!nr) { return; }
    for (i = 0; i < v.spiele.length; i++) { if (v.spiele[i].nr === nr) { sicher(v.spiele[i].titel + " streichen?", "Die Punkte aus diesem Spiel fallen für alle weg.", "Streichen", function () { act({ a: "weg", nr: nr }); }); } }
  }
  function klickFuss(e) {
    var t = (e || w.event).target, f = t && t.getAttribute && t.getAttribute("data-f");
    if (f === "leave") { sicher("Spieleabend verlassen?", "Mit dem Code " + v.code + " kannst du wiederkommen und hast deine Punkte noch.", "Verlassen", function () { act({ a: "leave" }); }); }
    else if (f === "mode") { act({ a: "mode", mode: v.mode === "tisch" ? "online" : "tisch" }); }
    else if (f === "ende") {
      if (v.jetzt) { err("Es läuft noch ein Spiel."); return; }
      sicher("Spieleabend beenden?", "Danach kommt die Siegerehrung.", "Beenden", function () { act({ a: "ende" }); });
    }
  }

  /* ---------- Siegerehrung ---------- */
  function ende() {
    var l = rang(), h, i, k, stufen, wer, sieger;
    if (view !== "ende") {
      view = "ende"; AB.nr(0); url("?t=" + tid);
      box.innerHTML = '<div class="card sa-mitte" id="saPod"></div><p class="err" id="saErr" role="status"></p><div class="card"><h3>Gesamtwertung</h3><ul class="sa-list" id="saMem"></ul></div><div class="card" id="saSpiele"></div>' +
        '<div class="sa-row"><button type="button" class="btn" id="saBild">Als Bild speichern</button><button type="button" class="btn tonal" id="saWeiter" style="display:none">Doch weiterspielen</button><button type="button" class="btn text" id="saHome">Zur Übersicht</button></div>';
      on("#saBild", bild); on("#saWeiter", function () { act({ a: "weiter" }); }); on("#saHome", function () { home(); });
      q("#saMem").onclick = klickMem;
      hoch(box);
      if (v.spiele.length) { try { SND.play("sieg"); } catch (e) {} konfetti(); }
    }
    q("#saWeiter").style.display = host() ? "" : "none";
    if (!v.spiele.length) { h = "<h3>Der Spieleabend ist beendet</h3><p>Es wurde kein Spiel gewertet.</p>"; }
    else {
      sieger = l.filter(function (m) { return m.platz === 1; }).map(function (m) { return m.id === v.me ? "du" : m.name; });
      h = "<h3>" + (sieger[0] === "du" && sieger.length === 1 ? "Du gewinnst den Spieleabend!" : esc(und(sieger)) + (sieger.length > 1 ? " gewinnen" : " gewinnt") + " den Spieleabend!") + '</h3><div class="sa-pod">';
      stufen = [2, 1, 3];
      for (i = 0; i < 3; i++) {
        wer = l.filter(function (m) { return m.platz === stufen[i]; });
        h += '<div class="sa-s' + stufen[i] + '">';
        for (k = 0; k < wer.length; k++) { h += "<b>" + esc(wer[k].name) + "</b>"; }
        h += (wer.length ? "<small>" + pkt(wer[0].pts) + "</small>" : "") + "<i>" + (wer.length ? stufen[i] : "") + "</i></div>";
      }
      h += "</div>";
    }
    setHtml(q("#saPod"), h); stand(); spiele();
  }

  function farben() { var c = w.UI.c; return ["#f0a30a", "#9aa5b1", "#b8733a", c.act, "#2e9d4a", "#b02a6f"]; }
  /* Jede Lage wird aus der vergangenen Zeit berechnet: auf langsamen Geräten ruckelt es höchstens, dauert aber nicht länger. */
  function konfetti() {
    var raf = w.requestAnimationFrame, cv = d.createElement("canvas"), g = cv.getContext && cv.getContext("2d"), s = [], f = farben(), b = w.innerWidth, h = w.innerHeight, n = w.UI.legacy ? 40 : 130, i, t0 = 0;
    try { if (w.matchMedia("(prefers-reduced-motion: reduce)").matches) { return; } } catch (e) {}
    if (!raf || !g) { return; }
    for (i = 0; i < n; i++) { s.push({ x: Math.random() * b, ab: Math.random() * 2500, zeit: 2200 + Math.random() * 1200, gr: 6 + Math.random() * 6, weit: 12 + Math.random() * 30, takt: 1.5 + Math.random() * 2.5, dreh: (Math.random() - 0.5) * 8, farbe: f[i % f.length] }); }
    cv.width = b; cv.height = h; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;left:0;top:0;z-index:370;pointer-events:none"; d.body.appendChild(cv);
    function zeichne(t) {
      var k, p, z;
      if (!t0) { t0 = t; } t -= t0;
      if (t > 6200) { d.body.removeChild(cv); return; }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, b, h);
      for (k = 0; k < n; k++) {
        p = s[k]; z = t - p.ab; if (z < 0 || z > p.zeit) { continue; }
        g.setTransform(1, 0, 0, 1, p.x + Math.sin(z / 1000 * p.takt) * p.weit, z / p.zeit * (h + 40) - 20);
        g.rotate(z / 1000 * p.dreh); g.scale(Math.max(0.15, Math.abs(Math.cos(z / 400 * p.takt))), 1);
        g.fillStyle = p.farbe; g.fillRect(-p.gr / 2, -p.gr * 0.8, p.gr, p.gr * 1.6);
      }
      raf(zeichne);
    }
    raf(zeichne);
  }

  /* Bild für alle: Treppchen, Gesamtwertung und die Spiele. Entsteht nur hier im Browser. */
  function bild() {
    var c = w.UI.c, l = rang(), B = 1080, R = 60, y = 0, cv = d.createElement("canvas"), g = cv.getContext("2d"), f = farben(), i, k, wer, x, hoch, s, zeilen = [], F = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
    function schrift(px, fett) { g.font = (fett ? "700 " : "400 ") + px + "px " + F; }
    function kurz(t, breit) { if (g.measureText(t).width <= breit) { return t; } while (t.length > 1 && g.measureText(t + "…").width > breit) { t = t.slice(0, -1); } return t + "…"; }
    function umbruch(teile, breit) { var a = [], z = "", n; for (n = 0; n < teile.length; n++) { if (z && g.measureText(z + " · " + teile[n]).width > breit) { a.push(z); z = teile[n]; } else { z = z ? z + " · " + teile[n] : teile[n]; } } a.push(z); return a; }
    schrift(28); hoch = 0;
    for (i = 0; i < v.spiele.length; i++) {
      s = umbruch(ergebnis(v.spiele[i]).map(function (e) { return e[0] + " " + e[1]; }), B - 2 * R);
      zeilen.push(s); hoch += 48 + s.length * 38 + 14;
    }
    cv.width = B; cv.height = 640 + l.length * 58 + 90 + hoch + 70;
    g.fillStyle = c.bg; g.fillRect(0, 0, B, cv.height); g.textBaseline = "alphabetic";
    g.fillStyle = c.tx; g.textAlign = "center"; schrift(60, true); g.fillText("Spieleabend", B / 2, 100);
    schrift(30); g.fillText(new Date().toLocaleDateString("de-DE").replace(/\u200e/g, "") + ", " + (v.spiele.length === 1 ? "1 Spiel" : v.spiele.length + " Spiele") + ", " + v.members.length + " Leute", B / 2, 148);
    for (i = 0; i < 3; i++) {
      k = [2, 1, 3][i]; wer = l.filter(function (m) { return m.platz === k; }); if (!wer.length) { continue; }
      x = R + 20 + i * 310; hoch = [0, 240, 170, 120][k]; y = 560 - hoch;
      g.fillStyle = f[k - 1]; g.fillRect(x, y, 300, hoch); g.fillStyle = "#ffffff"; schrift(70, true); g.fillText(String(k), x + 150, y + 85);
      g.fillStyle = c.tx; schrift(28); g.fillText(pkt(wer[0].pts), x + 150, y - 16);
      schrift(34, true); g.fillText(kurz(wer.length > 2 ? wer[0].name + " + " + (wer.length - 1) : wer.map(function (m) { return m.name; }).join(", "), 296), x + 150, y - 56);
    }
    y = 640; g.fillStyle = c.tx;
    for (i = 0; i < l.length; i++) {
      schrift(36, l[i].platz === 1); g.textAlign = "left"; g.fillText(l[i].platz + ".", R, y); g.fillText(kurz(l[i].name, 640), R + 80, y);
      g.textAlign = "right"; g.fillText(String(l[i].pts), B - R, y); y += 58;
    }
    y += 40; g.textAlign = "left";
    for (i = 0; i < v.spiele.length; i++) {
      schrift(32, true); g.fillText(kurz((i + 1) + ". " + v.spiele[i].titel + (v.spiele[i].x2 ? " (doppelt)" : ""), B - 2 * R), R, y); y += 42; schrift(28);
      for (k = 0; k < zeilen[i].length; k++) { g.fillText(zeilen[i][k], R, y); y += 38; }
      y += 20;
    }
    if (w.navigator.msSaveBlob && cv.msToBlob) { w.navigator.msSaveBlob(cv.msToBlob(), "spieleabend.png"); return; }
    cv.toBlob(function (blob) {
      var a = d.createElement("a"), u = w.URL.createObjectURL(blob);
      a.href = u; a.download = "spieleabend.png"; d.body.appendChild(a); a.click(); d.body.removeChild(a); setTimeout(function () { w.URL.revokeObjectURL(u); }, 5000);
    }, "image/png");
  }

  /* ---------- Los ---------- */
  var mt = /[?&]t=(\d+)/.exec(w.location.search), mc = /[?&]code=([A-Za-z0-9]{6})/.exec(w.location.search), alt = +(ls("ab.id") || 0);
  if (server && mc) { MP.name(box, function () { join(mc[1]); }, function () { home(); }); }
  else if (server && (mt || alt) && ls("lb.token")) { show(mt ? +mt[1] : alt); }
  else { home(); }
  if (typeof onLeave === "function") { onLeave(function () { clearTimeout(timer); }); }
  d.addEventListener("visibilitychange", function () { if (!hidden() && tid) { poll(); } }, false);
})(window, document);
