/* edding – Designwahl (Holo, Neutral, Metro). Reines ES5, läuft auch im IE11 auf Windows Phone 8.1.
   Diese Datei ist in allen Repos (Server-Startseite, systemtools-web, WP-web.apps, Datenschutzerklaerungen)
   identisch. Im <head> VOR allen anderen Skripten und Stylesheets einbinden, damit nichts aufblitzt.

   Geräteklassen und erlaubte Designs:
     desktop  Maus als Hauptzeiger        Holo (Standard), Neutral, Metro
     mobile   Touch als Hauptzeiger       Holo, Neutral (Standard), Metro
     legacy   IE11 / Windows Phone 8.1    Neutral (Standard), Metro
   Die eigene Wahl gilt für alle Seiten derselben Adresse (localStorage "ui.design").
   Zusätzlich steht das aktive Design im Cookie "design", damit der Server die passende Startseite schickt.
   Setzt auf <html> die Klassen d-holo|d-neutral|d-metro und dev-desktop|dev-mobile|dev-legacy. */
(function (w, d) {
  "use strict";
  var KEY = "ui.design";
  var NAMES = { holo: "Holo", neutral: "Neutral", metro: "Metro" };
  var ALLOWED = { desktop: ["holo", "neutral", "metro"], mobile: ["holo", "neutral", "metro"], legacy: ["neutral", "metro"] };
  var DEFAULT = { desktop: "holo", mobile: "neutral", legacy: "neutral" };
  var DEVNAME = { desktop: "Computer mit Maus", mobile: "Touch-Gerät", legacy: "älteres Gerät" };

  function mq(q) { try { return !!(w.matchMedia && w.matchMedia(q).matches); } catch (e) { return false; } }
  function cssVars() { try { return !!(w.CSS && w.CSS.supports && w.CSS.supports("--a", "0")); } catch (e) { return false; } }
  function has(list, v) { for (var i = 0; i < list.length; i++) { if (list[i] === v) { return true; } } return false; }

  var ua = (w.navigator && w.navigator.userAgent) || "";
  var legacy = /Windows Phone|IEMobile|Trident\/|MSIE /.test(ua) || !cssVars();
  var device = legacy ? "legacy" : (mq("(hover: hover) and (pointer: fine)") ? "desktop" : "mobile");

  var chosen = null;
  try { chosen = w.localStorage.getItem(KEY); } catch (e) {}
  if (!has(ALLOWED[device], chosen)) { chosen = null; }
  var design = chosen || DEFAULT[device];

  function setCookie(v) {
    try { d.cookie = "design=" + v + "; path=/; max-age=31536000; SameSite=Lax"; } catch (e) {}
  }
  setCookie(design);

  /* Hell oder dunkel für Neutral auf den Serverseiten: alte Geräte dunkel, sonst wie das System */
  var dark = legacy || mq("(prefers-color-scheme: dark)");

  var root = d.documentElement;
  root.className = (root.className || "").replace(/(^|\s)(d|dev|ui)-[a-z]+/g, "") +
    " d-" + design + " dev-" + device + (dark ? " ui-dark" : " ui-light");

  /* Auf dem eigenen Server läuft alles unter einer Adresse (Startseite "/", Ranglisten, Umfragen).
     Auf GitHub Pages oder githack gibt es keine Startseite und keine Ranglisten-Schnittstelle. */
  var onServer = /^https?:$/.test(w.location.protocol) &&
    !/(github\.io|githack\.com|githubusercontent\.com|jsdelivr\.net)$/i.test(w.location.hostname);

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
    try {
      if (!v || v === DEFAULT[device]) { w.localStorage.removeItem(KEY); } else { w.localStorage.setItem(KEY, v); }
    } catch (e) {}
    setCookie(v || DEFAULT[device]);
    try { w.sessionStorage.removeItem("ui.redirect"); } catch (e) {}
    if (page) { w.location.replace(root.getAttribute("data-page-home") || "/"); } else { w.location.reload(); }
  }

  /* Umschalter: Knöpfe für die erlaubten Designs in el einsetzen (Aussehen kommt vom jeweiligen Design) */
  function switcher(el, opts) {
    if (!el) { return; }
    opts = opts || {};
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
    }
    el.innerHTML = h;
    var btns = el.getElementsByTagName("button");
    for (i = 0; i < btns.length; i++) {
      btns[i].onclick = function () {
        var v = this.getAttribute("data-d");
        if (v !== design) { set(v); }
      };
    }
  }

  w.UI = {
    device: device, design: design, chosen: chosen, names: NAMES,
    allowed: ALLOWED[device], standard: DEFAULT[device],
    onServer: onServer, home: "/", set: set, switcher: switcher, dark: dark,
    touch: device !== "desktop"
  };
})(window, document);
