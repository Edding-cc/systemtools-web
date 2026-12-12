/* edding – Double (nach dem Prinzip von Dobble; bis 12.12.2026 „Symbol-Duell“, Kennung bleibt „symbole“). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js, duell.js, mehrspieler.js, onlineduell.js,
   rangliste.js und einzel.js.

   57 Karten mit je 8 Symbolen; zwei beliebige Karten haben immer genau ein Symbol gemeinsam (endliche projektive
   Ebene der Ordnung 7). Man tippt das gemeinsame Symbol zweier Karten an (auf einer der beiden). Falsch getippt:
   1 Sekunde gesperrt.
   Zu zweit / gegen das Gerät: Jeder hat eine Karte und vergleicht sie mit der des Gegners; wer zuerst richtig tippt,
   bekommt den Punkt. Online: gleichzeitig, beide bekommen dieselben
   Karten, gewertet wird die Zeit (Server, wie Reflex-Rennen). Allein: 60 Sekunden, so viele Karten wie möglich
   (Rangliste); die eigene Karte wandert jeweils in die Mitte. */
(function (w, d) {
  "use strict";
  var SYM = ["🍎", "🍌", "🍇", "🍓", "🍒", "🍉", "🍋", "🍍", "🌽", "🍄", "🌵", "🌻", "🌹", "🍀", "🌲", "🌙", "🌈", "🔥", "💧",
    "🎈", "🎁", "🎵", "🔔", "🔑", "🔒", "💡", "🎃", "📌", "🎲", "🏀", "🎸", "🚗", "🚲", "🚀", "🏠", "🐶", "🐱", "🐭", "🐰",
    "🐸", "🐷", "🐵", "🐔", "🐧", "🐢", "🐟", "🐙", "🐌", "🐝", "🐞", "🐘", "👀", "👻", "💎", "🍦", "🍕", "🎩"];
  var DELAY = { easy: [3600, 6500], mid: [2300, 4000], hard: [1400, 2500] }, LOCK = 1000, SOLO = 60;
  var FONT = "'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji','Segoe UI Symbol',sans-serif";

  /* ---------- Kartensatz: projektive Ebene der Ordnung 7 ---------- */
  var DECK = (function () {
    var n = 7, cards = [], m, b, x, c, k;
    for (m = 0; m < n; m++) { for (b = 0; b < n; b++) { c = []; for (x = 0; x < n; x++) { c.push(x * n + (m * x + b) % n); } c.push(n * n + m); cards.push(c); } }
    for (x = 0; x < n; x++) { c = []; for (k = 0; k < n; k++) { c.push(x * n + k); } c.push(n * n + n); cards.push(c); }
    c = []; for (k = 0; k <= n; k++) { c.push(n * n + k); } cards.push(c);
    return cards;
  })();
  /* fester Zufall (mulberry32): dieselbe Karte sieht in beiden Hälften gleich aus */
  function seeded(a) { return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul ? Math.imul(a ^ (a >>> 15), 1 | a) : (a ^ (a >>> 15)) * (1 | a); t = (t + (Math.imul ? Math.imul(t ^ (t >>> 7), 61 | t) : (t ^ (t >>> 7)) * (61 | t))) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function common(a, b) { for (var i = 0; i < 8; i++) { if (DECK[b].indexOf(DECK[a][i]) >= 0) { return DECK[a][i]; } } return -1; }

  /* Karte als Element: 8 Symbole, eins in der Mitte, sieben im Kreis, Größe und Drehung zufällig (rand) */
  function cardEl(ci, size, rand, onTap) {
    var el = d.createElement("div"), syms = DECK[ci].slice(), i, j, t, base = size * 0.16;
    el.className = "sy-card"; el.style.width = el.style.height = size + "px";
    for (i = syms.length - 1; i > 0; i--) { j = Math.floor(rand() * (i + 1)); t = syms[i]; syms[i] = syms[j]; syms[j] = t; }
    var turn = rand() * Math.PI * 2;
    for (i = 0; i < 8; i++) {
      var s = d.createElement("span"), sc = 0.75 + rand() * 0.55, r = i === 0 ? 0 : size * 0.32, a = turn + (i - 1) * Math.PI * 2 / 7;
      if (i === 0) { sc = Math.min(sc, 1.05); }
      s.textContent = SYM[syms[i]]; s.setAttribute("data-s", syms[i]);
      s.style.fontSize = Math.round(base * sc) + "px"; s.style.fontFamily = FONT;
      s.style.left = Math.round(size / 2 + Math.cos(a) * r) + "px"; s.style.top = Math.round(size / 2 + Math.sin(a) * r) + "px";
      var rot = Math.round(rand() * 360);
      s.style.transform = s.style.webkitTransform = s.style.msTransform = "translate(-50%,-50%) rotate(" + rot + "deg)";
      el.appendChild(s);
      (function (sym, span) { tapOn(span, function () { onTap(sym, span); }); })(syms[i], s);
    }
    return el;
  }
  function tapOn(el, fn) { if (w.OnlineDuell) { OnlineDuell.tap(el, fn); } else { Duell.tap(el, fn); } }
  function pickTwo(rand) { var a = Math.floor(rand() * 57), b; do { b = Math.floor(rand() * 57); } while (b === a); return [a, b]; }
  function flash(span, ok) { span.className = ok ? "ok" : "bad"; if (!ok) { setTimeout(function () { span.className = ""; }, LOCK); } }
  function css() {
    var s = d.createElement("style"), t =
      ".sy-card{position:relative;border-radius:50%;background:#fff;box-shadow:0 2px 0 4px rgba(0,0,0,.25);display:inline-block;vertical-align:middle;-webkit-user-select:none;-ms-user-select:none;user-select:none}" +
      ".sy-card span{position:absolute;line-height:1;cursor:pointer;padding:4px;border-radius:50%}" +
      ".sy-card span.ok{background:#b9f6ca}.sy-card span.bad{background:#ffcdd2}" +
      ".sy-pair{text-align:center;white-space:nowrap}.sy-pair .sy-card{margin:0 4px}" +
      ".sy-lbl{display:flex;justify-content:space-around;font-size:13px;opacity:.75;margin:4px 0 0}" +
      ".sy-lock .sy-card{opacity:.45}" +
      ".sy-solo{position:fixed;left:0;top:0;right:0;bottom:0;z-index:200;background:#0d0f1a;color:#fff;text-align:center;overflow:hidden}" +
      ".sy-solo .hd{height:56px;line-height:56px;font-size:20px;font-weight:700;background:#161a2b;position:relative}" +
      ".sy-solo .hd button{position:absolute;right:10px;top:9px;height:38px;line-height:38px;border:0;border-radius:19px;background:#2a3048;color:#fff;padding:0 16px;font-size:15px;font-weight:600}" +
      ".sy-solo .bd{padding-top:12px}.sy-solo .bd .sy-card{display:block;margin:10px auto}" +
      ".sy-solo .end{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(13,15,26,.94);padding-top:28vh}" +
      ".sy-solo .end p{font-size:28px;font-weight:800;margin:0 0 18px}.sy-solo .end button{min-width:150px;height:46px;border:0;border-radius:23px;font-size:17px;font-weight:700;margin:6px;background:#7cf0ff;color:#0d0f1a}";
    if (s.styleSheet) { s.styleSheet.cssText = t; } else { s.appendChild(d.createTextNode(t)); }
    d.getElementsByTagName("head")[0].appendChild(s);
  }
  css();
  function sizeFor(boxW, boxH, two) { return Math.max(120, Math.floor(Math.min(two ? boxW / 2 - 14 : boxW - 30, boxH - 30))); }

  /* ---------- Am Gerät: zu zweit oder gegen das Gerät ---------- */
  var cfg, deal = null, locked = [0, 0], timers = [], token = 0, ui = [];
  function later(fn, ms) { var t = token; timers.push(setTimeout(function () { if (t === token && Duell.live()) { fn(); } }, ms)); }
  function clear() { token++; while (timers.length) { clearTimeout(timers.pop()); } }
  /* Jeder hat genau eine Karte; beide suchen das Symbol, das ihre Karte mit der Karte des Gegners gemeinsam hat */
  function buildRound() {
    var pair = pickTwo(Math.random), i;
    deal = { cards: pair, ans: common(pair[0], pair[1]), seed: [rnd(1e9), rnd(1e9)] };
    for (i = 0; i < 2; i++) {
      var h = Duell.half(i), boxW = h.clientWidth, boxH = h.clientHeight - 60, size = sizeFor(boxW, boxH, true);
      if (ui[i] && ui[i].parentNode) { ui[i].parentNode.removeChild(ui[i]); }
      ui[i] = d.createElement("div"); ui[i].style.paddingTop = Duell.cpu() && i === 1 ? "30px" : "0";
      var pair2 = d.createElement("div"); pair2.className = "sy-pair";
      (function (seat) {
        pair2.appendChild(cardEl(deal.cards[1 - seat], size, seeded(deal.seed[1 - seat]), function (sym, span) { answer(seat, sym, span); }));
        pair2.appendChild(cardEl(deal.cards[seat], size, seeded(deal.seed[seat]), function (sym, span) { answer(seat, sym, span); }));
      })(i);
      ui[i].appendChild(pair2);
      var lbl = d.createElement("div"); lbl.className = "sy-lbl";
      var other = Duell.cpu() ? (i === 0 ? "Karte des Geräts" : "Deine Karte") : (i === 0 ? "Karte von Rot" : "Karte von Blau");
      lbl.innerHTML = "<span>" + other + "</span><span>" + (Duell.cpu() && i === 1 ? "Karte des Geräts" : "Deine Karte") + "</span>";
      ui[i].appendChild(lbl);
      h.appendChild(ui[i]);
    }
  }
  function answer(seat, sym, span) {
    if (!Duell.live() || !deal || locked[seat] > +new Date()) { return; }
    if (seat === 1 && Duell.cpu() && !answer.cpu) { return; }
    if (sym === deal.ans) { clear(); flash(span, true); Duell.point(seat, "Gefunden!", "Die andere Seite war schneller"); return; }
    flash(span, false); locked[seat] = +new Date() + LOCK;
    ui[seat].className = "sy-lock"; setTimeout(function () { if (ui[seat]) { ui[seat].className = ""; } }, LOCK);
    Duell.say(seat, "Falsch – 1 Sekunde Pause");
    later(function () { Duell.say(seat, ""); }, LOCK);
  }
  function cpuTurn() {
    var L = DELAY[cfg.level] || DELAY.mid, wait = L[0] + rnd(L[1] - L[0]);
    later(function () {
      var spans = ui[1].getElementsByTagName("span"), k;
      for (k = 0; k < spans.length; k++) { if (+spans[k].getAttribute("data-s") === deal.ans) { answer.cpu = true; answer(1, deal.ans, spans[k]); answer.cpu = false; return; } }
    }, wait);
  }
  Duell.init({
    game: "symbole", title: "Double", el: $("#duSetup"),
    levels: [["easy", "Leicht"], ["mid", "Mittel"], ["hard", "Schwer"]], level: "mid",
    goal: [5, 10, 15], goalDef: 10,
    start: function (c) { cfg = c; clear(); deal = null; locked = [0, 0]; },
    round: function () {
      clear(); locked = [0, 0]; buildRound();
      if (Duell.cpu()) { cpuTurn(); }
      later(function () { Duell.none("Zeit um – niemand hat es gefunden"); }, 20000);
    },
    stop: function () { clear(); deal = null; }
  });

  /* ---------- Online: beide bekommen dieselben Karten, jeder misst seine Zeit ---------- */
  var ot = 0;
  if (w.OnlineDuell && $("#mpBox")) {
    OnlineDuell.init({
      game: "symbole", title: "Double", el: $("#mpBox"), stop: function () { clearTimeout(ot); },
      play: function (n, rand, box, done) {
        var pair = pickTwo(rand), ans = common(pair[0], pair[1]), over = false, lockUntil = 0, t0;
        var size = sizeFor(box.clientWidth, box.clientHeight / 2 - 10, false), wrap = d.createElement("div");
        wrap.style.paddingTop = "8px"; wrap.style.textAlign = "center";
        function tap(sym, span) {
          if (over || OnlineDuell.now() < lockUntil) { return; }
          if (sym === ans) { over = true; clearTimeout(ot); flash(span, true); done(OnlineDuell.now() - t0); }
          else { flash(span, false); lockUntil = OnlineDuell.now() + LOCK; }   // Strafe: Zeit läuft weiter
        }
        wrap.appendChild(cardEl(pair[0], size, rand, tap)); wrap.appendChild(d.createElement("br")); wrap.appendChild(cardEl(pair[1], size, rand, tap));
        box.appendChild(wrap);
        t0 = OnlineDuell.now();
        ot = setTimeout(function () { over = true; done(-2); }, 20000);
      }
    });
  }

  /* ---------- Allein: 60 Sekunden ---------- */
  var solo = null;
  function soloStart() {
    var el = d.createElement("div"), sc = 0, left = SOLO, mid = rnd(57), own, lockUntil = 0, iv;
    el.className = "sy-solo";
    el.innerHTML = '<div class="hd"><span class="t"></span><button type="button">Beenden</button></div><div class="bd"></div>';
    d.body.appendChild(el);
    var hd = el.getElementsByTagName("span")[0], bd = el.getElementsByTagName("div")[1];
    function head() { hd.textContent = sc + (sc === 1 ? " Karte" : " Karten") + " · " + Math.ceil(left) + " s"; }
    function draw() {
      do { own = rnd(57); } while (own === mid);
      var size = Math.max(140, Math.min(el.clientWidth - 30, (el.clientHeight - 90) / 2 - 20)), ans = common(mid, own);
      bd.innerHTML = "";
      function tap(sym, span) {
        if (left <= 0 || +new Date() < lockUntil) { return; }
        if (sym === ans) { sc++; mid = own; head(); flash(span, true); setTimeout(draw, 120); }
        else { flash(span, false); lockUntil = +new Date() + LOCK; }
      }
      bd.appendChild(cardEl(mid, size, Math.random, tap)); bd.appendChild(cardEl(own, size, Math.random, tap));
    }
    function stop() { clearInterval(iv); if (el.parentNode) { el.parentNode.removeChild(el); } solo = null; best(); }
    el.getElementsByTagName("button")[0].onclick = stop;
    head(); draw();
    var last = +new Date();
    iv = setInterval(function () {
      var now = +new Date(); left -= (now - last) / 1000; last = now;
      if (left <= 0) {
        left = 0; clearInterval(iv); head();
        var rec = w.Einzel ? Einzel.finish({ key: "sy.best", score: sc, board: "symbole", game: "Double", variant: "60 Sekunden" }) : false;
        var e = d.createElement("div"); e.className = "end";
        e.innerHTML = "<p>" + sc + (sc === 1 ? " Karte" : " Karten") + (rec && sc > 0 ? " – Rekord!" : "") + '</p><button type="button">Nochmal</button><button type="button">Beenden</button>';
        el.appendChild(e);
        e.getElementsByTagName("button")[0].onclick = function () { stop(); soloStart(); };
        e.getElementsByTagName("button")[1].onclick = stop;
        return;
      }
      head();
    }, 200);
    solo = { el: el };
  }
  function best() { var b = $("#syBest"); if (b) { b.textContent = store.get("sy.best", 0); } }
  if ($("#sySolo")) { $("#sySolo").onclick = soloStart; best(); }

  w.__sy = { DECK: DECK, common: common, deal: function () { return deal; }, solo: function () { return solo; } };
})(window, document);
