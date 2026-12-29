/* edding – Live-Quiz, Fragen bearbeiten. Reines ES5. Identische Kopie in systemtools-web und WP-web.apps (apps/quiz/); auch die Verwaltung lädt sie.
   QZED.open(Kasten, Quiz, {save: function (quiz, fertig(fehler)), back: function (), img: function (alt, fertig(kennung)) oder nichts, hin: Hinweis über „Speichern“ oder nichts, oben: fertiges HTML für einen Kasten über dem Titel oder nichts})
   Quiz und Fragen wie in api/_quiz.php (qz_clean). Der Server prüft beim Speichern; seine Meldung nennt die Frage, die dann aufklappt. */
(function (w, d) {
  "use strict";
  var ARTEN = [["wahl", "Auswahl (eine oder mehrere richtig)"], ["wf", "Wahr oder falsch"], ["zahl", "Schätzfrage (Zahl)"], ["umfrage", "Umfrage (nichts ist richtig)"], ["wolke", "Wortwolke (eigene Wörter)"]],
    KURZ = { wahl: "Auswahl", wf: "Wahr/Falsch", zahl: "Schätzen", umfrage: "Umfrage", wolke: "Wortwolke" }, ZEITEN = [0, 10, 15, 20, 30, 45, 60, 90, 120], MAX = 50, ANTW = 6, ABC = "ABCDEF";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function opt(v, cur, t) { return '<option value="' + v + '"' + (String(v) === String(cur) ? " selected" : "") + ">" + esc(t) + "</option>"; }
  function neu(alt) { return { t: alt ? alt.t : "wahl", q: "", o: ["", "", "", ""], r: [], s: alt ? alt.s : 30, e: "", u: "", multi: false, k: alt ? alt.k : 3, live: alt ? alt.live : false }; }
  function voll(f) {     // gespeicherte Frage für die Felder ergänzen
    var o = (f.t === "wf" ? [] : f.o || []).slice(0), z = f.t === "zahl";
    while (o.length < 4) { o.push(""); }
    return { t: f.t, q: f.q || "", o: o, r: z ? [] : (f.r || []).slice(0), z: z && f.r != null ? String(f.r).replace(".", ",") : "", s: f.s, e: f.e || "", u: f.u || "", multi: !!f.multi, k: f.k || 3, live: !!f.live, img: f.img || "" };
  }
  function schick(f) {
    var x = { t: f.t, q: f.q, s: +f.s, e: f.e };
    if (f.img) { x.img = f.img; }
    if (f.t === "zahl") { x.r = f.z; x.u = f.u; } else if (f.t === "wf") { x.r = f.r; } else if (f.t === "wolke") { x.k = +f.k; x.live = f.live; } else { x.o = f.o; if (f.t === "wahl") { x.r = f.r; } else { x.multi = f.multi; x.live = f.live; } }
    return x;
  }
  function open(box, quiz, o) {
    var z = { title: quiz.title || "", mode: quiz.mode || "wettbewerb", solo: !!quiz.solo, q: (quiz.q || []).map(voll) }, auf = z.q.length ? -1 : 0, dirty = false, busy = false;
    if (!z.q.length) { z.q.push(neu()); }
    function q(s) { return box.querySelector(s); }
    function warnen(e) { if (dirty) { e = e || w.event; e.returnValue = "Nicht gespeichert"; return e.returnValue; } }
    w.addEventListener("beforeunload", warnen);
    function zu() { w.removeEventListener("beforeunload", warnen); }
    function meld(t, gut) { var e = q("#eErr"); e.innerHTML = esc(t); e.className = gut ? "ok" : "err"; }

    function frageHtml(f, i) {
      function live(t) { return '<label class="ck"><input type="checkbox" data-f="live"' + (f.live ? " checked" : "") + "> " + t + "</label>"; }
      var offen = i === auf, h = '<div class="card ed-f' + (offen ? " offen" : "") + '" data-k="' + i + '"><button type="button" class="ed-kopf" data-a="auf" aria-expanded="' + offen + '"><span class="ed-nr">' + (i + 1) + '</span><span class="ed-tx">' + (esc(f.q.replace(/\s+/g, " ")) || "<i>Neue Frage</i>") + '</span><small>' + KURZ[f.t] + "</small></button>", k;
      if (!offen) { return h + "</div>"; }
      h += '<div class="ed-in"><label for="eArt">Art der Frage</label><select id="eArt" data-f="t">';
      for (k = 0; k < ARTEN.length; k++) { h += opt(ARTEN[k][0], f.t, ARTEN[k][1]); }
      h += '</select><label for="eQ">' + (f.t === "wf" ? "Aussage" : "Frage") + '</label><textarea id="eQ" data-f="q" rows="2" maxlength="300">' + esc(f.q) + "</textarea>";
      if (o.img) { h += '<div class="ed-bild">' + (f.img ? '<img alt="Bild zur Frage" src="/datei/' + esc(f.img) + '"><button type="button" class="btn text" data-a="bildweg">Bild entfernen</button>' : "") + '<button type="button" class="btn tonal" data-a="bild">' + (f.img ? "Anderes Bild" : "Bild hinzufügen") + "</button></div>"; }
      if (f.t === "zahl") {
        h += '<div class="ed-zwei"><div><label for="eZ">Richtige Zahl</label><input type="text" id="eZ" data-f="z" maxlength="20" inputmode="decimal" autocomplete="off" value="' + esc(f.z) + '"></div><div><label for="eU">Einheit (optional)</label><input type="text" id="eU" data-f="u" maxlength="20" autocomplete="off" placeholder="m, kg, Jahre" value="' + esc(f.u) + '"></div></div>';
      } else if (f.t === "wf") {
        h += '<div class="ed-wf" role="radiogroup" aria-label="Richtig ist"><label><input type="radio" name="eWf" data-r="0"' + (f.r[0] === 0 ? " checked" : "") + '> Wahr</label><label><input type="radio" name="eWf" data-r="1"' + (f.r[0] === 1 ? " checked" : "") + "> Falsch</label></div>";
      } else if (f.t === "wolke") {
        h += '<p class="ed-hin">Alle tippen eigene Wörter ein. Je öfter ein Wort kommt, desto größer steht es auf dem Bildschirm. Unpassende Wörter klickst du dort weg.</p><label for="eK">Antworten pro Person</label><select id="eK" data-f="k">';
        for (k = 1; k <= 5; k++) { h += opt(k, f.k, k === 1 ? "1" : "Bis zu " + k); }
        h += "</select>" + live("Die Wolke wächst live mit. Sonst erscheint sie erst nach dem Auflösen.");
      } else {
        h += '<p class="ed-hin">' + (f.t === "wahl" ? "Hake jede richtige Antwort an. Leere Felder fallen weg." : "Leere Felder fallen weg.") + "</p>";
        for (k = 0; k < f.o.length; k++) {
          h += '<div class="ed-o">' + (f.t === "wahl" ? '<input type="checkbox" data-r="' + k + '" aria-label="Antwort ' + ABC.charAt(k) + ' ist richtig"' + (f.r.indexOf(k) >= 0 ? " checked" : "") + ">" : "") + "<b>" + ABC.charAt(k) + '</b><input type="text" data-o="' + k + '" maxlength="120" autocomplete="off" aria-label="Antwort ' + ABC.charAt(k) + '" value="' + esc(f.o[k]) + '"></div>';
        }
        if (f.o.length < ANTW) { h += '<button type="button" class="btn text" data-a="mehr">Noch eine Antwort</button>'; }
        if (f.t === "umfrage") { h += '<label class="ck"><input type="checkbox" data-f="multi"' + (f.multi ? " checked" : "") + "> Mehrere Antworten erlaubt</label>" + live("Die Balken wachsen live mit. Sonst erscheinen sie erst nach dem Auflösen."); }
      }
      h += '<label for="eS">Zeit</label><select id="eS" data-f="s">';
      for (k = 0; k < ZEITEN.length; k++) { h += opt(ZEITEN[k], f.s, ZEITEN[k] ? ZEITEN[k] + " Sekunden" : "Ohne Limit"); }
      return h + '</select><label for="eE">Erklärung zur Auflösung (optional)</label><textarea id="eE" data-f="e" rows="2" maxlength="500">' + esc(f.e) + "</textarea>" +
        '<div class="row"><button type="button" class="btn tonal" data-a="hoch"' + (i ? "" : " disabled") + ' aria-label="Frage nach oben">↑</button><button type="button" class="btn tonal" data-a="runter"' + (i < z.q.length - 1 ? "" : " disabled") + ' aria-label="Frage nach unten">↓</button>' +
        '<button type="button" class="btn tonal" data-a="kopie">Kopieren</button><button type="button" class="btn text" data-a="weg">Löschen</button></div></div></div>';
    }
    function mal(fokus) {
      var h = '<h2>Quiz bearbeiten</h2>' + (o.oben ? '<div class="card">' + o.oben + "</div>" : "") + '<div class="card"><label for="eT">Titel</label><input type="text" id="eT" maxlength="80" autocomplete="off" value="' + esc(z.title) + '"><label for="eM">Art des Quiz</label><select id="eM">' +
        opt("wettbewerb", z.mode, "Wettbewerb: mit Namen, Punkten und Rangliste") + opt("schulung", z.mode, "Schulung: ohne Namen, nur Verteilung der Antworten") + '</select><label class="ck"><input type="checkbox" id="eSolo"' + (z.solo ? " checked" : "") + '> Kann auch allein gespielt werden, jederzeit mit einem festen Code. Umfragen, Wortwolken und Zeitlimits fallen dabei weg.</label></div>', i, e;
      for (i = 0; i < z.q.length; i++) { h += frageHtml(z.q[i], i); }
      h += '<button type="button" class="btn tonal big" id="eNeu"' + (z.q.length < MAX ? "" : " disabled") + '>Frage hinzufügen</button>' + (o.hin ? '<p class="muted">' + esc(o.hin) + "</p>" : "") + '<p class="err" id="eErr" role="alert"></p><div class="row"><button type="button" class="btn" id="eSave">Speichern</button><button type="button" class="btn text" id="eBack">Zurück</button></div>';
      box.innerHTML = h;
      q("#eNeu").onclick = function () { z.q.push(neu(z.q[z.q.length - 1])); auf = z.q.length - 1; dirty = true; mal("#eQ"); };
      q("#eSave").onclick = sichern;
      q("#eBack").onclick = function () {
        if (dirty && q("#eBack").innerHTML === "Zurück") { q("#eBack").innerHTML = "Ohne Speichern zurück?"; return; }
        zu(); o.back();
      };
      if (fokus && (e = q(fokus))) { try { e.focus(); if (e.scrollIntoView) { e.parentNode.scrollIntoView(); w.scrollBy(0, -80); } } catch (x) {} }
    }
    function sichern() {
      if (busy) { return; }
      busy = true; meld("Speichere …", true);
      o.save({ title: z.title, mode: z.mode, solo: z.solo, q: z.q.map(schick) }, function (e) {
        var m = /^Frage (\d+):/.exec(e || "");
        busy = false;
        if (e) { if (m && +m[1] - 1 !== auf) { auf = +m[1] - 1; mal("#eQ"); } meld(e); return; }
        dirty = false; meld("Gespeichert.", true);
      });
    }
    function feld(ev) {
      var t = (ev || w.event).target, a = t.getAttribute("data-f"), f = z.q[auf], r = t.getAttribute("data-r"), k = t.getAttribute("data-o"), i;
      if (t.id === "eT") { z.title = t.value; dirty = true; return; }
      if (t.id === "eSolo") { z.solo = t.checked; dirty = true; return; }
      if (t.id === "eM") { z.mode = t.value; dirty = true; return; }
      if (!f || (a === null && r === null && k === null)) { return; }
      dirty = true;
      if (k !== null) { f.o[+k] = t.value; return; }
      if (r !== null) {
        if (f.t === "wf") { f.r = [+r]; return; }
        i = f.r.indexOf(+r); if (t.checked && i < 0) { f.r.push(+r); } else if (!t.checked && i >= 0) { f.r.splice(i, 1); }
        return;
      }
      if (a === "t") { if (f.t !== t.value) { f.t = t.value; f.r = []; f.live = f.t === "wolke"; mal("#eArt"); } return; }
      f[a] = t.type === "checkbox" ? t.checked : t.value;
      if (a === "q") { q(".offen .ed-tx").innerHTML = esc(f.q.replace(/\s+/g, " ")) || "<i>Neue Frage</i>"; }
    }
    box.oninput = feld; box.onchange = feld;
    box.onclick = function (ev) {
      var t = (ev || w.event).target, a, i, f;
      while (t && t !== box && !(t.getAttribute && t.getAttribute("data-a"))) { t = t.parentNode; }
      if (!t || t === box) { return; }
      a = t.getAttribute("data-a"); i = +closestK(t); f = z.q[i];
      if (a === "auf") { auf = auf === i ? -1 : i; mal(auf < 0 ? "" : '[data-k="' + i + '"] .ed-kopf'); return; }
      if (a === "weg" && t.innerHTML === "Löschen") { t.innerHTML = "Wirklich löschen?"; return; }
      if (a === "bild") { o.img(f.img, function (id) { f.img = id; dirty = true; mal(); }); return; }
      dirty = true;
      if (a === "mehr") { f.o.push(""); mal('[data-o="' + (f.o.length - 1) + '"]'); return; }
      if (a === "bildweg") { f.img = ""; }
      if (a === "weg") { z.q.splice(i, 1); auf = -1; if (!z.q.length) { z.q.push(neu()); auf = 0; } }
      if (a === "kopie") { if (z.q.length >= MAX) { return; } z.q.splice(i + 1, 0, JSON.parse(JSON.stringify(f))); auf = i + 1; }
      if (a === "hoch" || a === "runter") { auf = i + (a === "hoch" ? -1 : 1); z.q[i] = z.q[auf]; z.q[auf] = f; }
      mal('[data-k="' + auf + '"] .ed-kopf');
    };
    function closestK(t) { while (t && t.getAttribute("data-k") === null) { t = t.parentNode; } return t.getAttribute("data-k"); }
    mal(z.title ? "" : "#eT");
    return { close: function () { zu(); box.oninput = box.onchange = null; } };
  }
  w.QZED = { open: open };
})(window, document);
