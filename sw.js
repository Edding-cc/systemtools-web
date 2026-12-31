/* Service Worker: macht edding sytes installierbar und offline nutzbar.
   Eigene Dateien: erst Netz, bei Fehler aus dem Cache (Updates kommen sofort an).
   Fremde Adressen (CDN, Sprachmodelle, Speedtest, IP-Abfrage) werden nicht angefasst.
   Systembenachrichtigungen von live.js („… sucht einen Gegner“): ein Tipp öffnet die Partie (data.url). */
const CACHE = "st-app-v117";
const PRECACHE = [
  "./",
  "einstellungen/",
  "tools/akku/",
  "tools/bewegung/",
  "tools/fps/",
  "tools/geraete/",
  "tools/geraeteinfo/",
  "tools/licht/",
  "tools/netzwerk/",
  "tools/palette/",
  "tools/rechner/",
  "tools/sensoren/",
  "tools/speedtest/",
  "tools/transkription/",
  "tools/verknuepfungen/",
  "apps/2048/",
  "apps/befehle/",
  "apps/buchstabieren/",
  "apps/codeknacken/",
  "apps/datum/",
  "apps/ausgaben/",
  "apps/ausgaben/ausgaben.js",
  "apps/terminfinder/",
  "apps/terminfinder/terminfinder.js",
  "assets/nacl-fast.min.js",
  "apps/listen/",
  "apps/listen/listen.js",
  "apps/einheiten/",
  "apps/farbfolge/",
  "apps/flattervogel/",
  "apps/fuenfwuerfel/",
  "apps/galgen/",
  "apps/gluecksrad/",
  "apps/laufschrift/",
  "apps/lernkarten/",
  "apps/phishing/",
  "apps/phishing/stil.css",
  "apps/phishing/mails.js",
  "apps/phishing/phishing.js",
  "apps/lichteraus/",
  "apps/mauerbrecher/",
  "apps/memory/",
  "apps/spieleabend/",
  "apps/spieleabend/spieleabend.js",
  "apps/turnier/",
  "apps/turnier/turnier.js",
  "apps/minesweeper/",
  "apps/notizen/",
  "apps/passwort/",
  "apps/textvergleich/",
  "apps/textvergleich/textvergleich.js",
  "apps/uebersetzer/",
  "apps/uebersetzer/uebersetzer.js",
  "apps/qr/",
  "apps/qr/qr.js",
  "apps/einmal/",
  "apps/einmal/einmal.js",
  "assets/einmal.js",
  "apps/pingpong/",
  "apps/ports/",
  "apps/prozent/",
  "apps/reaktion/",
  "apps/reversi/",
  "apps/asteroiden/",
  "apps/asteroiden/asteroiden.js",
  "apps/bubbles/",
  "apps/bubbles/bubbles.js",
  "apps/imposter/",
  "apps/imposter/imposter.js",
  "apps/imposter/woerter.js",
  "apps/stadtland/",
  "apps/stadtland/stadtland.js",
  "apps/stadtland/kategorien.js",
  "apps/maumau/",
  "apps/maumau/stil.css",
  "apps/maumau/karten.js",
  "apps/maumau/regeln.js",
  "apps/maumau/maumau.js",
  "apps/quiz/",
  "apps/quiz/stil.css",
  "apps/quiz/editor.js",
  "apps/quiz/quiz.js",
  "apps/bluescreen/",
  "apps/bluescreen/stil.css",
  "apps/bluescreen/karte.js",
  "apps/bluescreen/bild.js",
  "apps/bluescreen/aufgaben.js",
  "apps/bluescreen/absturz.js",
  "apps/bluescreen/szene.js",
  "apps/bluescreen/ende.js",
  "apps/bluescreen/feld.js",
  "apps/bluescreen/uebung.js",
  "apps/bluescreen/bluescreen.js",
  "apps/montagsmaler/",
  "apps/montagsmaler/stil.css",
  "apps/montagsmaler/woerter.js",
  "apps/montagsmaler/maler.js",
  "apps/montagsmaler/geraet.js",
  "apps/montagsmaler/montagsmaler.js",
  "apps/drumherum/",
  "apps/drumherum/stil.css",
  "apps/drumherum/karten.js",
  "apps/drumherum/drumherum.js",
  "apps/werwolf/",
  "apps/werwolf/werwolf.js",
  "apps/ultimate/",
  "apps/ultimate/ultimate.js",
  "apps/mancala/",
  "apps/mancala/mancala.js",
  "apps/kaesekaestchen/",
  "apps/kaesekaestchen/kaesekaestchen.js",
  "apps/ludo/",
  "apps/ludo/ludo.js",
  "apps/backgammon/",
  "apps/backgammon/backgammon.js",
  "apps/ssp/",
  "apps/ssp/ssp.js",
  "apps/reflex/",
  "apps/reflex/reflex.js",
  "apps/mathe/",
  "apps/mathe/mathe.js",
  "apps/stb/",
  "apps/stb/stb.js",
  "apps/leiter/",
  "apps/leiter/leiter.js",
  "apps/kartoffel/",
  "apps/kartoffel/kartoffel.js",
  "apps/tauziehen/",
  "apps/tauziehen/tauziehen.js",
  "apps/hockey/",
  "apps/hockey/hockey.js",
  "apps/schlangen/",
  "apps/schlangen/schlangen.js",
  "apps/zielschiessen/",
  "apps/zielschiessen/zielschiessen.js",
  "apps/schleuder/",
  "apps/schleuder/schleuder.js",
  "apps/slotcars/",
  "apps/slotcars/slotcars.js",
  "apps/autoduell/",
  "apps/autoduell/autoduell.js",
  "apps/taxirennen/",
  "apps/taxirennen/taxirennen.js",
  "apps/western/",
  "apps/western/western.js",
  "apps/sumo/",
  "apps/sumo/sumo.js",
  "apps/saebel/",
  "apps/saebel/saebel.js",
  "apps/kicker/",
  "apps/kicker/kicker.js",
  "apps/carrom/",
  "apps/carrom/carrom.js",
  "apps/weristes/",
  "apps/weristes/weristes.js",
  "apps/messer/",
  "apps/messer/messer.js",
  "apps/wheelie/",
  "apps/wheelie/wheelie.js",
  "apps/holzfaeller/",
  "apps/holzfaeller/holzfaeller.js",
  "apps/blockpuzzle/",
  "apps/blockpuzzle/blockpuzzle.js",
  "apps/ringsort/",
  "apps/ringsort/ringsort.js",
  "apps/tagesaufgabe/",
  "apps/tagesaufgabe/tagesaufgabe.js",
  "apps/parkplatz/",
  "apps/parkplatz/parkplatz.js",
  "apps/matheheft/",
  "apps/matheheft/matheheft.js",
  "apps/popit/",
  "apps/popit/popit.js",
  "apps/zahlenpaare/",
  "apps/zahlenpaare/zahlenpaare.js",
  "apps/popitduell/",
  "apps/popitduell/popitduell.js",
  "apps/happybirds/",
  "apps/happybirds/happybirds.js",
  "apps/gravityrun/",
  "apps/gravityrun/gravityrun.js",
  "apps/spikes/",
  "apps/spikes/spikes.js",
  "apps/brokentiles/",
  "apps/brokentiles/brokentiles.js",
  "apps/dame/",
  "apps/dame/dame.js",
  "apps/symbole/",
  "apps/symbole/symbole.js",
  "apps/animaltower/",
  "apps/animaltower/animaltower.js",
  "apps/schach/",
  "apps/schach/schach.js",
  "apps/schiffe/",
  "apps/schiffe/schiffe.js",
  "apps/schiebepuzzle/",
  "apps/snake/",
  "apps/solitaer/",
  "apps/stoppuhr/",
  "apps/subnetz/",
  "apps/sudoku/",
  "apps/tetris/",
  "apps/text/",
  "apps/tictactoe/",
  "apps/timer/",
  "apps/todo/",
  "apps/trinkgeld/",
  "apps/vierreihe/",
  "apps/wuerfel/",
  "apps/zaehler/",
  "apps/zahlensysteme/",
  "apps/zeichnen/",
  "assets/style.css",
  "assets/common.js",
  "assets/design.js",
  "assets/rangliste.js",
  "assets/blockieren.js",
  "assets/offen.js",
  "assets/erfolge.js",
  "assets/zuschauen.js",
  "assets/mehrspieler.js",
  "assets/wuerfelspiel.js",
  "assets/bewegung.js",
  "assets/gleiten.js",
  "assets/duell.js",
  "assets/onlineduell.js",
  "assets/einzel.js",
  "assets/parkfeld.js",
  "assets/arena.js",
  "assets/abend.js",
  "assets/planck.min.js",
  "assets/live.js",
  "assets/qrcode.js",
  "manifest.json",
  "assets/icons/icon.svg",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/maskable-512.png",
  "assets/icons/apple-touch-icon.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("st-app-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") { const home = await caches.match(new URL("./", self.registration.scope).href); if (home) return home; }
      throw err;
    }
  })());
});

/* Benachrichtigungen bei geschlossener Seite (Web-Push, api/_push.php): {titel, text, url, tag}. Es muss immer eine erscheinen, sonst entzieht Safari die Erlaubnis. */
self.addEventListener("push", e => {
  let m = {};
  try { m = e.data.json(); } catch (err) {}
  const url = new URL(typeof m.url === "string" ? m.url : "./", self.registration.scope);
  e.waitUntil(self.registration.showNotification(m.titel || "edding sytes", {
    body: m.text || "", tag: m.tag || "push", icon: new URL("assets/icons/icon-192.png", self.registration.scope).href,
    data: { url: url.origin === location.origin ? url.href : self.registration.scope }
  }));
});
/* Der Push-Dienst hat die Zustelladresse geändert: neu anmelden und dem Server Bescheid geben. Kommt das nicht an, holt push.js es beim nächsten Besuch nach. */
self.addEventListener("pushsubscriptionchange", e => {
  const alt = e.oldSubscription;
  if (!alt) return;
  const b64 = k => btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  e.waitUntil((async () => {
    const neu = e.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: alt.options.applicationServerKey });
    await fetch("/api/push.php", { method: "POST", body: new URLSearchParams({ a: "wechsel", alt: alt.endpoint, endpoint: neu.endpoint, p256dh: b64(neu.getKey("p256dh")), auth: b64(neu.getKey("auth")) }) });
  })().catch(() => {}));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = e.notification.data && e.notification.data.url;
  if (!url || new URL(url).origin !== location.origin) return;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) {
      if (c.url === url && "focus" in c) { try { await c.focus(); return; } catch (err) {} }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
