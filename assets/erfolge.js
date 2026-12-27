/* edding – Erfolge: Zeichen der Abzeichen und der Hinweis „Neues Abzeichen“. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie auf dem Server (/assets), in systemtools-web und in WP-web.apps. Vergeben werden Abzeichen nur auf dem Server
   (api/_erfolge.php). Die Spiele laden diese Datei erst, wenn es etwas zu zeigen gibt (rangliste.js, mehrspieler.js).

     ERF.icon(id, an)   Zeichen als SVG-Text; an = false: noch nicht verdient (grau)
     ERF.show(e)        Hinweis oben auf der Seite; e = {neu: [{id, name, text}], frage: true = noch nie nach dem Profil gefragt}
     ERF.ask(el, fn)    Frage „Profil für alle zeigen?“ in el; fn(an) nach der Antwort */
(function (w, d) {
  "use strict";
  var LB = "/api/lb.php", n = 0;
  /* Kennung: [Metall (1 Bronze, 2 Silber, 3 Gold), Form (r = rund, s = Schild), Zeichen, Zahl darunter] */
  var B = {
    liste1: [1, "r", "liste", "1"], liste5: [1, "r", "liste", "5"], liste15: [2, "r", "liste", "15"], listealle: [3, "r", "liste", "alle"],
    top3: [1, "r", "podest", ""], platz1: [2, "r", "krone", ""], platz1x5: [3, "r", "krone", "5"],
    sieg1: [1, "s", "pokal", "1"], sieg10: [1, "s", "pokal", "10"], sieg50: [2, "s", "pokal", "50"], sieg100: [3, "s", "pokal", "100"],
    serie3: [1, "s", "flamme", "3"], serie5: [2, "s", "flamme", "5"], serie10: [3, "s", "flamme", "10"],
    viel5: [2, "s", "wuerfel", "5"], viel10: [3, "s", "wuerfel", "10"], elo1100: [2, "s", "kurve", "1100"], elo1200: [3, "s", "kurve", "1200"],
    riese: [3, "s", "blitz", ""]
  };
  var M = { 0: ["#8b8f9c", "#6f7380", "#565a66", "#e6e8ee"], 1: ["#ffd9b8", "#d98a4e", "#8a4a1f", "#3b1a05"], 2: ["#ffffff", "#c3cade", "#7d86a6", "#23283d"], 3: ["#fff6c4", "#ffcf4a", "#b87c0c", "#402a00"] };
  /* Zeichen in einem Feld von 24 × 24 */
  var Z = {
    liste: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.6M4 12h.6M4 18h.6"/>',
    podest: '<path d="M3 20v-6h6v6M9 20V8h6v12M15 20v-4h6v4M2 20h20"/><path d="M12 2.6v3"/>',
    krone: '<path d="M4 18h16M4.4 15L3 7l5 3.6L12 4l4 6.6L21 7l-1.4 8z"/>',
    pokal: '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H3.6c0 3.4 1.4 5 3.8 5.2M17 6h3.4c0 3.4-1.4 5-3.8 5.2M12 15v4M8 20h8"/>',
    flamme: '<path d="M12 21c-4 0-6.5-2.6-6.5-6.2 0-4.3 4.2-5.8 4.7-11.8 3.8 2 5.3 4.8 5.3 7.5 .9-.5 1.4-1.3 1.5-2.3 1.1 1.7 1.5 3.9 1.5 6 0 4.2-2.5 6.8-6.5 6.8z"/>',
    wuerfel: '<path d="M4 4h16v16H4z"/><path d="M8.5 8.5h.1M15.5 8.5h.1M12 12h.1M8.5 15.5h.1M15.5 15.5h.1" stroke-width="3"/>',
    kurve: '<path d="M3 18l6-6 4 3.5L21 6M15.5 6H21v5.5"/>',
    blitz: '<path d="M13.5 2.5L5 13.5h6l-1.5 8L19 10h-6.5z"/>'
  };
  function icon(id, an) {
    var b = B[id] || [1, "r", "liste", ""], c = M[an === false ? 0 : b[0]], g = "erfg" + (++n), round = b[1] === "r", wide = 12 + b[3].length * 6;
    return '<svg class="erf-ic" viewBox="0 0 64 68" aria-hidden="true" focusable="false"' + (an === false ? ' style="opacity:.55"' : "") + '><defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + c[0] + '"/><stop offset=".5" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient></defs>' +
      (round ? '<circle cx="32" cy="32" r="29" fill="url(#' + g + ')"/><circle cx="32" cy="32" r="24" fill="none" stroke="' + c[3] + '" stroke-opacity=".28" stroke-width="1.5"/>'
        : '<path d="M32 2l26 8v22c0 15-11 25-26 32C17 57 6 47 6 32V10z" fill="url(#' + g + ')"/><path d="M32 7.5l21 6.4V32c0 12-8.5 20.4-21 26.4C19.5 52.4 11 44 11 32V13.9z" fill="none" stroke="' + c[3] + '" stroke-opacity=".28" stroke-width="1.5"/>') +
      '<g transform="translate(' + (b[3] ? "18.5 13) scale(1.12)" : "17 " + (round ? 17 : 15.5) + ") scale(1.25)") + '" fill="none" stroke="' + c[3] + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + Z[b[2]] + "</g>" +
      (b[3] ? '<rect x="' + (32 - wide / 2) + '" y="45" width="' + wide + '" height="16" rx="8" fill="' + c[3] + '"/><text x="32" y="57" text-anchor="middle" font-family="Segoe UI,Segoe WP,Roboto,Arial,sans-serif" font-size="11.5" font-weight="700" fill="' + c[0] + '">' + b[3] + "</text>" : "") + "</svg>";
  }

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function token(v) { try { if (v) { w.localStorage.setItem("lb.token", v); } return w.localStorage.getItem("lb.token") || ""; } catch (e) { return ""; } }
  /* Antwort speichern: cb(Fehlertext oder null) */
  function save(an, cb) {
    var x = new XMLHttpRequest();
    x.open("POST", LB, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var r = null; try { r = JSON.parse(x.responseText); } catch (e) {}
      if (r && r.token) { token(r.token); }
      cb(x.status === 200 ? null : (r && r.error) || "Server nicht erreichbar");
    };
    x.send("a=sichtbar&on=" + (an ? 1 : 0) + "&token=" + encodeURIComponent(token()));
  }
  function ask(el, fn) {
    el.innerHTML = "<p><b>Dein Profil für alle zeigen?</b><br>Dann sehen alle Besucher unter deinem Nickname deine Abzeichen, Ranglistenplätze und Online-Wertung. Das kannst du jederzeit in den Einstellungen unter „Rangliste“ ändern. " +
      '<a href="/Datenschutzerklaerungen/edding%20sytes.html">Datenschutz</a></p><p class="erf-b"><button type="button">Ja, zeigen</button> <button type="button">Nein</button></p><p class="erf-e" role="status"></p>';
    var b = el.getElementsByTagName("button");
    function go(an) {
      b[0].disabled = b[1].disabled = true;
      save(an, function (err) {
        if (err) { b[0].disabled = b[1].disabled = false; el.querySelector(".erf-e").innerHTML = "Nicht gespeichert: " + esc(err); return; }
        fn(an);
      });
    }
    b[0].onclick = function () { go(true); };
    b[1].onclick = function () { go(false); };
  }

  /* ---------- Hinweis ---------- */
  var CSS = ".erf{position:fixed;left:12px;right:12px;top:12px;z-index:9000;max-width:440px;margin:0 auto;padding:14px 16px 12px;max-height:90%;overflow:auto;-webkit-box-sizing:border-box;box-sizing:border-box;" +
    "background:#191c33;color:#f1f2ff;border:1px solid #ffcf4a;border-radius:18px;box-shadow:0 14px 44px rgba(0,0,0,.55);font-size:15px;line-height:1.4;text-align:left}" +
    ".erf h3{margin:0 34px 8px 0;font-size:14px;font-weight:600;color:#ffcf4a}.erf p{margin:8px 0 0;font-size:14px;color:#f1f2ff}.erf a{color:#ffdf85}" +
    ".erf-l{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;margin:0 0 8px}.erf-l svg{width:52px;height:55px;margin-right:12px;-ms-flex-negative:0;flex-shrink:0}.erf-l div{min-width:0}.erf-l b{display:block;font-size:18px}" +
    ".erf button{font:inherit;font-size:15px;min-height:40px;padding:6px 16px;margin:0 6px 4px 0;border:0;border-radius:999px;background:#ffcf4a;color:#2a1c00;font-weight:600;cursor:pointer}.erf button+button{background:#343957;color:#f1f2ff}" +
    ".erf .erf-x{position:absolute;right:6px;top:6px;width:40px;height:40px;padding:0;margin:0;background:none;color:#f1f2ff;font-size:22px;font-weight:400}.erf .erf-e:empty{display:none}" +
    "html.d-metro .erf,html.d-metro .erf button{border-radius:0}html.d-metro .erf{border-width:2px}" +
    /* Erscheinen: gleitet von oben herein, dann springen die Abzeichen auf. Verschwinden: gleitet nach oben hinaus (OUT ms).
       Wer am Gerät „weniger Bewegung“ eingestellt hat, sieht nur ein Ein- und Ausblenden */
    anim("erfin", "0%{opacity:0;~transform:translateY(-130%)}100%{opacity:1;~transform:translateY(0)}") +
    anim("erfout", "0%{opacity:1;~transform:translateY(0)}100%{opacity:0;~transform:translateY(-130%)}") +
    anim("erfpop", "0%{opacity:0;~transform:scale(.3)}60%{opacity:1;~transform:scale(1.18)}100%{opacity:1;~transform:scale(1)}") +
    anim("erffade", "0%{opacity:0}100%{opacity:1}") + anim("erffadeout", "0%{opacity:1}100%{opacity:0}") +
    pre(".erf{~animation:erfin .4s cubic-bezier(.2,.8,.2,1) both}.erf-l svg{~animation:erfpop .45s ease-out .3s both}" +
    ".erf.erf-out{~animation:erfout .3s ease-in both;pointer-events:none}" +
    "@media (prefers-reduced-motion:reduce){.erf{~animation:erffade .3s both}.erf-l svg{~animation:none}.erf.erf-out{~animation:erffadeout .3s both}}");
  /* „~“ = Eigenschaft einmal mit und einmal ohne -webkit- (ältere Safari- und Android-Browser) */
  function pre(t) { return t.replace(/~([^;}]*)/g, "-webkit-$1;$1"); }
  function anim(name, t) { return "@-webkit-keyframes " + name + "{" + t.replace(/~/g, "-webkit-") + "}@keyframes " + name + "{" + t.replace(/~/g, "") + "}"; }
  var box = null, timer = 0, OUT = 300;
  function close() {
    var b = box;
    clearTimeout(timer); box = null;
    if (!b) { return; }
    b.className += " erf-out";
    setTimeout(function () { if (b.parentNode) { b.parentNode.removeChild(b); } }, OUT);
  }
  function show(e) {
    var i, h, l = e && e.neu;
    if (!l || !l.length) { return; }
    if (!d.getElementById("erfcss")) {
      var s = d.createElement("style"); s.id = "erfcss";
      if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
      d.getElementsByTagName("head")[0].appendChild(s);
    }
    close();
    h = "<h3>" + (l.length > 1 ? "Neue Abzeichen" : "Neues Abzeichen") + "</h3>";
    for (i = 0; i < l.length; i++) { h += '<div class="erf-l">' + icon(l[i].id) + "<div><b>" + esc(l[i].name) + "</b>" + esc(l[i].text) + "</div></div>"; }
    box = d.createElement("div"); box.className = "erf"; box.setAttribute("role", "status");
    box.innerHTML = '<div></div><div class="erf-q"></div><button type="button" class="erf-x" aria-label="Schließen">×</button>';
    box.firstChild.innerHTML = h;
    d.body.appendChild(box);
    var q = box.querySelector(".erf-q"), link = '<p><a href="/profil/">Mein Profil ansehen</a></p>', x = box.querySelector(".erf-x");
    if (e.frage) {
      ask(q, function (an) { q.innerHTML = "<p>" + (an ? "Dein Profil ist jetzt für alle sichtbar." : "Dein Profil siehst nur du.") + "</p>" + link; timer = setTimeout(close, 6000); x.onclick = close; });
      x.onclick = function () { save(false, function () {}); close(); };       // ohne Antwort geschlossen = nein, nicht noch einmal fragen
    } else {
      q.innerHTML = link; x.onclick = close; timer = setTimeout(close, 9000);
    }
    try { if (w.SND && w.SND.play) { w.SND.play("bonus"); } } catch (err) {}
  }

  w.ERF = { icon: icon, show: show, ask: ask, close: close };
})(window, document);
