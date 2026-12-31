/* edding – Bluescreen: Absturzbildschirm für alle, die der Trojaner erwischt. Je nach System des Geräts, eigene Gestaltung ohne Logos.
   Reines ES5, identische Kopie in beiden Sammlungen. */
var ABSTURZ = (function () {
  "use strict";
  var ART = [["windows", "Windows"], ["linux", "Linux"], ["mac", "Mac"], ["android", "Android"], ["ios", "iPhone/iPad"], ["wp", "Windows Phone"]];
  function system() {
    var u = navigator.userAgent || "", t = navigator.maxTouchPoints || 0;
    if (/Windows Phone|IEMobile/i.test(u)) { return "wp"; }          // zuerst: meldet sich auch als Android und iPhone
    if (/Android/i.test(u)) { return "android"; }
    if (/iPhone|iPad|iPod/i.test(u) || (/Macintosh/i.test(u) && t > 1)) { return "ios"; }
    if (/Macintosh|Mac OS/i.test(u)) { return "mac"; }
    if (/Windows/i.test(u)) { return "windows"; }
    return "linux";
  }
  var KERN = "Dein System wurde zerstört";         // Wortlaut so vorgegeben
  var TEXT = {
    windows: function () { return '<div class="gross">x_x</div><h2>' + KERN + '</h2><p class="satz">Der Trojaner war schneller. Wir sammeln noch ein paar Erinnerungen, dann geht es als Geist weiter.</p><p class="satz"><span class="zahl">0</span> % gesammelt</p><p class="klein">Stoppcode: TROJANER_WAR_SCHNELLER<br>Fehlerhaftes Modul: vertrauen.sys</p>'; },
    linux: function () { return '<pre>[   42.000001] Trojaner: Zugriff auf Prozess „du“\n[   42.000002] Kernel-Panik\n</pre><h2>' + KERN + '</h2><pre>[   42.000011] Aufrufliste:\n[   42.000012]   allein_im_gang+0x1a\n[   42.000013]   niemandem_bescheid_gesagt+0x2f\n[   42.000014]   trojaner_von_hinten+0x99\n[   42.000020] Starte geist.service … <span class="zahl">0</span> %\n---[ Ende der Panik ]---</pre>'; },
    mac: function () { return '<div class="karte"><div class="ring"></div><h2>' + KERN + '</h2><p>Your system has been destroyed.</p><p>Votre système a été détruit.</p><p>Il tuo sistema è stato distrutto.</p></div>'; },
    android: function () { return '<div class="dialog"><h2>' + KERN + '</h2><p>Der Trojaner hat „Programm“ beendet. Deine Aufgaben sind noch offen.</p><p>Geist wird geöffnet … <span class="zahl">0</span> %</p></div>'; },
    ios: function () { return '<div class="kreis"></div><h2>' + KERN + '</h2><p>Der Trojaner hat es angetippt und nicht mehr losgelassen. Geist wird geladen … <span class="zahl">0</span> %</p>'; },
    wp: function () { return '<div class="kacheln"><i></i><i></i><i></i><i></i></div><div class="gross">hoppla</div><h2>' + KERN + '</h2><p class="klein">Eine Kachel ist umgefallen. Es war deine. Geist wird angeheftet … <span class="zahl">0</span> %</p>'; }
  };
  var timer = 0;
  function zeigen(el, art, name) {
    var n = 0; clearInterval(timer);
    el.className = "absturz a-" + art; el.getElementsByTagName("div")[0].innerHTML = TEXT[art]();
    el.getElementsByTagName("b")[0].innerHTML = "Das gehört zum Spiel „" + name + "“. Deinem Gerät geht es gut."; el.style.display = "";
    timer = setInterval(function () { var z = el.querySelectorAll(".zahl"), i; n = Math.min(100, n + Math.ceil(Math.random() * 9)); for (i = 0; i < z.length; i++) { z[i].innerHTML = n; } if (n >= 100) { clearInterval(timer); } }, 160);
  }
  function weg(el) { clearInterval(timer); el.style.display = "none"; }
  return { ART: ART, weg: weg, system: system, zeigen: zeigen };
})();
