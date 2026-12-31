/* edding – Spielanleitung hinter dem Fragezeichen in der Kopfzeile. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Der Knopf selbst steht am Ende von common.js (dort auch die Liste der Spiele),
   diese Datei und apps/<id>/anleitung.js werden erst beim ersten Tippen geladen.

   Aufbau von apps/<id>/anleitung.js (gleiche Datei in beiden Repos, reines ES5):
     ANLEITUNG({
       ziel: "Ein bis zwei Sätze.",            // Pflicht
       ablauf: ["Punkt", "Punkt mit **fett**"],  // Pflicht; was nicht passt, weglassen, die Reihenfolge ist fest
       steuerung: [], regeln: [], punkte: [], arten: [], ende: [],
       pause: true,                            // nur Spiele mit Bewegung in Echtzeit: hält die Bildschleife an und löst „blur“ aus
       online: true                            // nur Gruppenspiele ohne mehrspieler.js: Hinweis, dass eine Online-Runde weiterläuft
     });
   Statt eines Punkts geht auch ["Zwischenüberschrift", ["Punkt", "Punkt"]], zum Beispiel für Rollen.
   Beim Öffnen und Schließen läuft auf window das Ereignis „anleitung“, der Zustand steht in Anleitung.offen. */
(function (w, d) {
  "use strict";
  var TEILE = [["ablauf", "Ablauf"], ["steuerung", "Steuerung"], ["regeln", "Sonderregeln"], ["punkte", "Punkte"], ["arten", "Spielarten"], ["ende", "Ende"]];
  var X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var daten = null, ov = null, st = null, vorher = null, marke = false;

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function satz(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>"); }
  function punkte(l) {
    var h = "", i, auf = false;
    for (i = 0; i < l.length; i++) {
      if (typeof l[i] === "string") { h += (auf ? "" : "<ul>") + "<li>" + satz(l[i]) + "</li>"; auf = true; }
      else { h += (auf ? "</ul>" : "") + "<h3>" + esc(l[i][0]) + "</h3>" + punkte(l[i][1]); auf = false; }
    }
    return h + (auf ? "</ul>" : "");
  }
  function online() { try { return !!(w.MP && w.MP.online && w.MP.online()); } catch (e) { return false; } }
  function stil() {
    var c = w.UI.c, eck = w.UI.design === "metro" ? "0" : "16px", ruhig = false;
    try { ruhig = w.localStorage.getItem("ui.gleiten") === "0" || w.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    if (!st) { st = d.createElement("style"); d.getElementsByTagName("head")[0].appendChild(st); }
    st.textContent = "#anl{position:fixed;top:0;left:0;right:0;bottom:0;z-index:90;background:#000;background:rgba(0,0,0,.6)}" +
      "#anl .blatt{position:absolute;top:0;left:0;right:0;bottom:0;max-width:640px;margin:0 auto;display:-ms-flexbox;display:flex;-ms-flex-direction:column;flex-direction:column;overflow:hidden;background:" + c.bg + ";color:" + c.tx + "}" +
      "#anl .kopf{-ms-flex:0 0 auto;flex:0 0 auto;display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;min-height:60px;padding:8px 8px 8px 18px;padding-top:calc(8px + env(safe-area-inset-top));border-bottom:1px solid " + c.bd + "}" +
      "#anl .kopf h1{-ms-flex:1 1 0%;flex:1 1 0%;min-width:0;margin:0;font-size:20px;line-height:1.25;color:" + c.tx + "}" +
      "#anl .text{-ms-flex:1 1 0%;flex:1 1 0%;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;-ms-scroll-chaining:none;outline:none;padding:16px 18px 32px;padding-bottom:calc(32px + env(safe-area-inset-bottom));-ms-touch-action:pan-y;touch-action:pan-y;word-wrap:break-word}" +
      "#anl .ziel{margin:0;padding:12px 14px;border-radius:" + (eck === "0" ? "0" : "12px") + ";background:" + c.acs + ";color:" + c.tx + "}#anl .lauf-hin{margin:12px 0 0;font-size:14px;color:" + c.mu + "}" +
      "#anl h2{margin:22px 0 6px;font-size:17px;font-weight:600;color:" + c.act + "}#anl h3{margin:14px 0 4px;font-size:15px;font-weight:600;color:" + c.tx + "}#anl ul{margin:0;padding-left:20px}#anl li{margin:6px 0}" +
      "@media (min-width:700px) and (min-height:480px){#anl .blatt{top:32px;bottom:32px;border:1px solid " + c.bd + ";border-radius:" + eck + "}}" +
      (ruhig ? "" : "@keyframes anl-a{from{opacity:0}to{opacity:1}}@keyframes anl-b{from{transform:translateY(24px)}to{transform:none}}#anl{animation:anl-a .16s ease-out}#anl .blatt{animation:anl-b .2s ease-out}");
  }
  function melde() {
    var e = d.createEvent("Event"); e.initEvent("anleitung", false, false); w.dispatchEvent(e);
  }
  /* Tasten gehören der Anleitung, solange sie offen ist; Loslassen (keyup) darf ans Spiel durch */
  function taste(e) {
    var k = e.keyCode, a = d.activeElement, knopf = ov.querySelector("button"), text = ov.querySelector(".text");
    if (e.stopImmediatePropagation) { e.stopImmediatePropagation(); }
    if (k === 27) { e.preventDefault(); zu(); }
    else if (k === 9) { e.preventDefault(); (a === knopf ? text : knopf).focus(); }
  }
  function zurueck() { marke = false; weg(); }
  function weg() {
    if (!ov) { return; }
    w.removeEventListener("keydown", taste, true); w.removeEventListener("popstate", zurueck, false);
    d.body.removeChild(ov); ov = null; w.Anleitung.offen = false; w.Anleitung.halten(false); melde();
    if (vorher && vorher.focus) { vorher.focus(); }
  }
  /* Schließen über X, Esc oder daneben nimmt auch den Eintrag im Verlauf wieder heraus */
  function zu() { if (marke) { marke = false; weg(); w.history.back(); } else { weg(); } }
  function auf() {
    var h, i, l, t = d.querySelector("header.top h1"), on = online(), e;
    if (ov || !daten) { return; }
    stil();
    h = '<div class="blatt" role="dialog" aria-modal="true" aria-labelledby="anlT"><div class="kopf"><h1 id="anlT">' + esc(t ? t.textContent : "Spielanleitung") + '</h1><button type="button" class="iconbtn" aria-label="Anleitung schließen">' + X + "</button></div>" +
      '<div class="text" tabindex="0"><p class="ziel"><b>Ziel:</b> ' + satz(daten.ziel) + "</p>";
    if (on || daten.online) { h += '<p class="lauf-hin">' + (on ? "Deine Online-Runde läuft weiter, während du liest." : "Eine laufende Runde geht weiter, während du liest.") + "</p>"; }
    for (i = 0; i < TEILE.length; i++) { l = daten[TEILE[i][0]]; if (l && l.length) { h += "<h2>" + TEILE[i][1] + "</h2>" + punkte(l); } }
    vorher = d.activeElement;
    ov = d.createElement("div"); ov.id = "anl"; ov.innerHTML = h + "</div></div>";
    ov.onclick = function (ev) { if (ev.target === ov) { zu(); } };
    ov.querySelector("button").onclick = zu;
    ov.addEventListener("wheel", function (ev) { if (ev.target === ov) { ev.preventDefault(); } }, false);
    d.body.appendChild(ov);
    w.Anleitung.offen = true;
    if (daten.pause && !on) {
      e = d.createEvent("Event"); e.initEvent("blur", false, false); w.dispatchEvent(e);   // Spiele mit eigener Pause halten darüber an
      w.Anleitung.halten(true);
    }
    melde();
    w.addEventListener("keydown", taste, true);
    try { w.history.pushState({ anleitung: 1 }, ""); marke = true; w.addEventListener("popstate", zurueck, false); } catch (x) { marke = false; }
    ov.querySelector(".text").focus();
  }
  w.ANLEITUNG = function (a) { daten = a; };
  w.Anleitung.auf = auf; w.Anleitung.zu = zu;
})(window, document);
