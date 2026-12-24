/* edding – Spieleabend auf den Seiten der Spiele (Wunsch vom 24.12.2026). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht design.js. common.js lädt die Datei nur, solange in diesem Browser ein Abend
   läuft (localStorage ab.id), und die Seite apps/spieleabend immer.

   Alle bleiben von selbst zusammen: Ist ein Spiel gewertet, erscheinen die Punkte, und nach einer kurzen Zeit geht es zum Zwischenstand
   oder gleich ins nächste Spiel. Auf anderen Seiten erscheint nur ein Hinweis, wenn ein Spiel losgeht.

   localStorage    ab.id = Nummer des Abends, ab.zeit = zuletzt auf der Seite des Abends oder in einem seiner Spiele (nach 3 Stunden ist Ruhe),
                   ab.name = eigener Nickname
   sessionStorage  ab.nr = Nummer des Spiels, das in diesem Tab offen ist
     AB.post(p, cb)   Anfrage an api/abend.php, cb(Fehler, Antwort, Status, Antwort bei Fehler)
     AB.go(v)         ins laufende Spiel des Abends wechseln (v = Stand vom Server)
     AB.nr([n])       ab.nr lesen oder setzen, 0 = in keinem Spiel */
(function (w, d) {
  "use strict";
  var API = "/api/abend.php", RUHE = 3 * 3600000, ZURUECK = 20, WEITER = 6;
  if (w.AB || !w.UI || !w.UI.onServer || !w.XMLHttpRequest) { return; }

  function st(s, k, x) { try { if (x === undefined) { return s.getItem(k); } if (x === null) { s.removeItem(k); } else { s.setItem(k, x); } } catch (e) {} return null; }
  function ls(k, x) { return st(w.localStorage, k, x); }
  function ss(k, x) { return st(w.sessionStorage, k, x); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function post(p, cb) {
    var x = new XMLHttpRequest(), b = [], k;
    p.token = ls("lb.token") || "";
    for (k in p) { if (Object.prototype.hasOwnProperty.call(p, k) && p[k] != null) { b.push(k + "=" + encodeURIComponent(p[k])); } }
    x.open("POST", API, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 12000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && r) { cb(null, r, 200); }
      else { cb((r && r.error) || (x.status === 429 ? "Zu viele Anfragen – kurz warten" : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), null, x.status, r); }
    };
    x.send(b.join("&"));
  }
  function nr(n) { if (n === undefined) { return +(ss("ab.nr") || 0); } ss("ab.nr", n ? n : null); return n; }
  function go(v) {
    var j = v.jetzt, u = j.url, i;
    nr(j.nr); ls("ab.zeit", +new Date());
    for (i = 0; i < v.members.length; i++) { if (v.members[i].id === v.me) { ls("ab.name", v.members[i].name); } }   // das Quiz kennt nur Namen
    ss("mp." + j.game + ".room", null);                                                                          // eine frühere Partie im selben Spiel nicht fortsetzen
    if (j.game === "quiz" && (ls("qz.host") || "").indexOf(u.split("=")[1] + " ") === 0) { u = "quiz/"; }         // wer moderiert, kommt über seinen eigenen Schlüssel hinein
    w.location.href = "../" + u;
  }
  w.AB = { post: post, go: go, nr: nr };

  var ort = /\/apps\/([^\/]+)\//.exec(w.location.pathname), abend = !!ort && ort[1] === "spieleabend", id = +(ls("ab.id") || 0);
  if (!ort || abend || !id) { return; }
  if (+new Date() - (ls("ab.zeit") || 0) > RUHE) { nr(0); return; }

  /* ---------- Darstellung ---------- */
  var timer = 0, uhr = 0, chip = null, karte = null, weg = 0, warte = 0, root = d.documentElement;
  var stil = d.createElement("style");
  stil.appendChild(d.createTextNode(".ab-chip{display:block;margin:0 0 10px;padding:8px 14px;border-radius:12px;font-size:14px;line-height:1.35;text-decoration:none;text-align:center}" +
    ".ab-chip b{font-weight:600}.ab-karte{position:fixed;left:0;right:0;bottom:0;z-index:380;padding:14px 16px;font-size:16px;line-height:1.4;text-align:center;box-shadow:0 -6px 24px rgba(0,0,0,.35)}" +
    ".ab-karte p{margin:0 auto 10px;max-width:640px}.ab-karte b{font-weight:700}.ab-karte .btn{margin:0 4px 4px}.ab-karte small{display:block;font-size:14px;opacity:.85}" +
    /* „Noch einmal“ gibt es am Spieleabend nicht im Spiel, sondern auf der Seite des Abends */
    "html.ab-in [data-los=again],html.ab-in #mAgain,html.ab-in #tNochmal,html.ab-in #iAgain,html.ab-in #wAgain,html.ab-in #mpRematch,html.ab-in #mpNew{display:none!important}html.d-metro .ab-chip{border-radius:0}"));
  (d.getElementsByTagName("head")[0] || root).appendChild(stil);
  if (w.UI.css) { w.UI.css(function (c) { return ".ab-chip{background:" + c.acs + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.ab-karte{background:" + c.bg + ";color:" + c.tx + ";border-top:1px solid " + c.bd + "}"; }); }

  function markiere(an) { root.className = root.className.replace(/ ?\bab-in\b/, "") + (an ? " ab-in" : ""); if (!an && chip) { chip.parentNode.removeChild(chip); chip = null; } }
  function zeigeChip(j) {
    var m = d.querySelector("main");
    if (chip || !m) { return; }
    chip = d.createElement("a"); chip.className = "ab-chip"; chip.href = "../spieleabend/";
    chip.innerHTML = "<b>Spieleabend</b> · Spiel " + j.nr + (j.x2 ? ", zählt doppelt" : "") + " · Zwischenstand";
    m.insertBefore(chip, m.firstChild);
  }
  /* Karte am unteren Rand. knoepfe = [[Text, Funktion], …] */
  function zeige(html, knoepfe) {
    var i, h = "", b;
    zu();
    karte = d.createElement("div"); karte.className = "ab-karte"; karte.setAttribute("role", "status");
    for (i = 0; i < knoepfe.length; i++) { h += '<button type="button" class="btn' + (i ? " text" : "") + '">' + esc(knoepfe[i][0]) + "</button>"; }
    karte.innerHTML = "<p>" + html + "</p>" + h;
    (d.fullscreenElement || d.webkitFullscreenElement || d.msFullscreenElement || d.body).appendChild(karte);
    b = karte.getElementsByTagName("button");
    for (i = 0; i < knoepfe.length; i++) { b[i].onclick = knoepfe[i][1]; }
  }
  function zu() { clearInterval(uhr); if (karte && karte.parentNode) { karte.parentNode.removeChild(karte); } karte = null; }
  function zurueck() { nr(0); w.location.href = "../spieleabend/"; }

  /* Das Spiel ist vorbei: eigene Punkte zeigen, dann weiter */
  function vorbei(v) {
    var s = null, i, p, t, n, ziel = v.jetzt && v.jetzt.url ? function () { go(v); } : zurueck, sek = v.jetzt && v.jetzt.url ? WEITER : ZURUECK;
    for (i = 0; i < v.spiele.length; i++) { if (v.spiele[i].nr === nr()) { s = v.spiele[i]; } }
    p = s && s.p[v.me]; n = 0;
    for (i = 0; i < v.members.length; i++) { if (v.members[i].id === v.me) { n = v.members[i].pts; } }
    t = p ? "Du bekommst <b>" + p[0] + (p[0] === 1 ? " Punkt" : " Punkte") + "</b>" + (p[1] ? " für Platz " + p[1] : p[2] === "sieg" ? " für den Sieg" : p[2] === "schnitt" ? ", den Durchschnitt der anderen" : "") + (s.x2 ? ", doppelt gezählt" : "") + ". Insgesamt hast du " + n + "."
      : s ? "In diesem Spiel hast du keine Punkte bekommen." : esc(v.hin || "Dieses Spiel zählt nicht.");
    zeige(t + "<small></small>", [[v.jetzt && v.jetzt.url ? "Zum nächsten Spiel" : "Zum Zwischenstand", ziel], ["Hier bleiben", function () { nr(0); markiere(false); zu(); }]]);
    warte = sek;
    function tick() {
      if (warte <= 0) { clearInterval(uhr); ziel(); return; }
      var e = karte && karte.getElementsByTagName("small")[0]; if (e) { e.innerHTML = "Weiter in " + warte + " s"; }
      warte--;
    }
    tick(); uhr = setInterval(tick, 1000);
    try { SND.play("dran"); } catch (e) {}
  }

  /* ---------- Abfrage ---------- */
  function poll() {
    clearTimeout(timer);
    post({ a: "state", t: id }, function (e, v, s) {
      if (e) {
        if (s === 401 || s === 403 || s === 404) { ls("ab.id", null); nr(0); markiere(false); zu(); return; }   // nicht mehr dabei oder gelöscht
      } else { stand(v); }
      timer = setTimeout(poll, nr() ? 4000 : 10000);
    });
  }
  function stand(v) {
    var j = v.jetzt, n = nr();
    if (n && j && j.nr === n) { ls("ab.zeit", +new Date()); markiere(true); zeigeChip(j); return; }
    if (n) { if (!karte || karte._nr !== (j ? j.nr : -1)) { vorbei(v); karte._nr = j ? j.nr : -1; } return; }
    if (v.status !== "offen") { ls("ab.id", null); return; }
    if (!j || !j.url || weg === j.nr) { zu(); return; }
    if (karte) { return; }
    zeige("<b>Spieleabend:</b> " + esc(j.titel) + " geht los.", [["Mitspielen", function () { go(v); }], ["Jetzt nicht", function () { weg = j.nr; zu(); }]]);
    try { SND.play("dran"); } catch (e) {}
  }
  if (nr()) { markiere(true); }
  if (d.body) { poll(); } else { d.addEventListener("DOMContentLoaded", poll, false); }
  w.addEventListener("pagehide", function () { clearTimeout(timer); clearInterval(uhr); }, false);
})(window, document);
