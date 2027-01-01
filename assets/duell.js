/* edding – Duell-Rahmen für Zwei-Spieler-Spiele an einem Gerät (geteilter Bildschirm). Reines ES5.
   Identische Kopie in systemtools-web und WP-web.apps. Braucht common.js (store).

   Duell.init({
     game: "reflex", title: "Reflex-Rennen", el: Element für die Einstellungen,
     levels: [["easy","Leicht"],…], level: "mid",          // Stärke des Geräts
     options: [{ id: "var", label: "Variante", values: [["gruen","Grün"],…], def: "gruen" }, …],
     goal: [3, 5, 7], goalDef: 5,                           // Punkte zum Sieg (Auswahl)
     start: function (cfg) {},   // cfg.mode "two"|"cpu", cfg.level, cfg.opt{…}, cfg.goal – Arena ist offen
     round: function () {},      // nächste Runde beginnen
     stop: function () {}        // Arena wird geschlossen (Timer aufräumen)
   });
   Duell.half(seat)  -> Element der Bildschirmhälfte (0 = unten, 1 = oben; oben ist zu zweit um 180° gedreht)
   Die Arena hält Abstand zu Kamerainsel/abgerundeten Displayecken (safe-area, an beiden Enden gleich, Rand schwarz).
   Zu zweit im Querformat wird sie um 90° gedreht: die Spieler sitzen an den kurzen Seiten, Blau dort, wo im
   Hochformat unten ist (bleibt beim Drehen des Handys fest). Spiele rechnen weiter im Hochformat.
   Duell.pos(e, el)  -> [x, y] eines Zeiger-/Touch-Ereignisses im (ungedrehten) Element el, auch bei gedrehter Arena
   Duell.point(seat, text) / Duell.none(text) -> Runde vorbei (Punkt bzw. kein Punkt), danach geht es selbst weiter
   Duell.add(seat, n) -> Punkt(e) ohne Rundenende; wer das Ziel erreicht, hat gewonnen
   Duell.tap(el, fn)  -> schnelle Berührung (Zeiger-, Touch- oder Mausereignis), auch mehrere Finger gleichzeitig
   Duell.cpu()       -> true gegen das Gerät · Duell.live() -> Runde läuft
   Töne (Paket 6, über SND aus common.js): Countdown, „Los“, Punkt, Sieg/Niederlage am Ende. */
(function (w, d) {
  "use strict";
  var o, cfg, arena, wrap = null, probe = null, rot = 0, cv = null, halves = [], scoreEl = [], banner = [], pts = [0, 0], live = false, timer = null, stats;
  var COL = ["#2f7df6", "#e8455a"];
  function snd(n) { try { if (w.SND) { w.SND.play(n); } } catch (e) {} }   // Töne (common.js), ohne SND still

  function css() {
    if (d.getElementById("duellCss")) { return; }
    var s = d.createElement("style"); s.id = "duellCss";
    s.textContent =
      ".du-wrap{position:fixed;left:0;top:0;right:0;bottom:0;z-index:200;background:#000;overflow:hidden;touch-action:none;-ms-touch-action:none}" +
      ".du-arena{position:absolute;left:0;top:0;width:100%;height:100%;border-radius:18px;background:#0d0f1a;color:#fff;overflow:hidden;" +
      "touch-action:none;-ms-touch-action:none;-webkit-user-select:none;-ms-user-select:none;user-select:none;font-family:inherit}" +
      ".du-half{position:absolute;left:0;right:0;height:50%;overflow:hidden;box-sizing:border-box;padding:12px 12px 40px}" +
      ".du-half.s0{bottom:0}.du-half.s1{top:0}.du-arena.two .du-half.s1{transform:rotate(180deg);-webkit-transform:rotate(180deg)}" +
      ".du-arena.cpu .du-half.s1{padding:40px 12px 12px}" +
      ".du-bar{position:absolute;left:0;right:0;top:50%;height:52px;margin-top:-26px;z-index:3;background:#161a2b;border-top:2px solid " + COL[1] + ";border-bottom:2px solid " + COL[0] + "}" +
      ".du-sc{position:absolute;top:6px;font-size:30px;font-weight:800;line-height:36px;width:60px;text-align:center}" +
      ".du-sc.s0{left:12px;color:" + COL[0] + "}.du-sc.s1{right:12px;color:" + COL[1] + "}" +
      ".du-arena.two .du-sc.s1{transform:rotate(180deg);-webkit-transform:rotate(180deg)}" +
      ".du-x{position:absolute;left:50%;top:6px;margin-left:-60px;width:120px;height:38px;border:0;border-radius:19px;background:#2a3048;color:#fff;font-size:15px;font-weight:600;cursor:pointer}" +
      ".du-ban{position:absolute;left:0;right:0;z-index:2;text-align:center;font-size:22px;font-weight:700;padding:0 16px;pointer-events:none}" +
      ".du-half.s0 .du-ban{bottom:8px}.du-half.s1 .du-ban{bottom:8px}.du-arena.cpu .du-half.s1 .du-ban{bottom:auto;top:8px}" +
      ".du-end{position:absolute;left:0;top:0;right:0;bottom:0;z-index:5;background:rgba(13,15,26,.92);text-align:center}" +
      ".du-eh{position:absolute;left:0;right:0;height:50%;display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;-ms-flex-pack:center;justify-content:center}" +
      ".du-eh.s0{bottom:0}.du-eh.s1{top:0;transform:rotate(180deg);-webkit-transform:rotate(180deg)}.du-eh.one{top:0;height:100%}" +
      ".du-eh>div{width:100%;padding:0 12px}" +
      ".du-end p{font-size:28px;font-weight:800;margin:0 0 22px}.du-eh.s0 p,.du-eh.s1 p{font-size:24px;margin:0 0 12px}.du-end button{display:inline-block;margin:6px;min-width:140px;height:46px;border:0;border-radius:23px;font-size:17px;font-weight:700;cursor:pointer}" +
      ".du-end .go{background:#7cf0ff;color:#0d0f1a}.du-end .no{background:#2a3048;color:#fff}" +
      ".du-set .du-row{margin:0 0 12px}.du-set .du-row>span{display:block;font-size:14px;margin:0 0 6px;opacity:.75}" +
      ".du-set .du-ch{display:inline-block;margin:0 6px 6px 0;padding:8px 14px;min-height:40px}" +
      ".du-cv{position:absolute;left:0;top:0;width:100%;height:100%;display:block}" +
      ".du-arena.full .du-half{pointer-events:none;background:none}.du-arena.full .du-bar{background:rgba(22,26,43,.6);height:44px;margin-top:-22px}" +
      ".du-arena.full .du-sc{top:4px;font-size:26px;line-height:32px}.du-arena.full .du-x{top:4px;height:34px}";
    var txt = s.textContent; s.textContent = "";
    if (s.styleSheet) { s.styleSheet.cssText = txt; } else { s.appendChild(d.createTextNode(txt)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(function (c) { return "html.d-metro .mp-on,html.d-metro .mp-on:active{background:" + c.ac + ";border-color:" + c.ac + ";color:" + c.onac + "}"; }); }
  }

  function key(k) { return o.game + "." + k; }
  function chips(name, list, cur) {
    var h = '<div class="du-row"><span>' + name.label + "</span>", i;
    for (i = 0; i < list.length; i++) {
      h += '<button type="button" class="btn du-ch' + (String(list[i][0]) === String(cur) ? " mp-on" : " tonal") + '" data-k="' + name.id + '" data-v="' + list[i][0] + '" aria-pressed="' + (String(list[i][0]) === String(cur)) + '">' + list[i][1] + "</button>";
    }
    return h + "</div>";
  }
  function drawSetup() {
    var h = '<div class="du-set">', i, op;
    h += chips({ id: "mode", label: "Gegner" }, [["two", "Zu zweit (ein Gerät)"], ["cpu", "Gegen Gerät"]], cfg.mode);
    if (cfg.mode === "cpu" && o.levels) { h += chips({ id: "level", label: "Stärke" }, o.levels, cfg.level); }
    for (i = 0; i < (o.options || []).length; i++) { op = o.options[i]; h += chips(op, op.values, cfg.opt[op.id]); }
    if (o.goal) { h += chips({ id: "goal", label: "Punkte zum Sieg" }, o.goal.map(function (g) { return [g, String(g)]; }), cfg.goal); }
    h += '<div class="ctl c1"><button type="button" class="ac" id="duGo">Los geht’s</button></div>';
    if (cfg.mode === "cpu") { h += '<p class="muted center" style="font-size:14px;text-align:center">Gegen das Gerät: ' + stats.w + " Siege, " + stats.l + " Niederlagen</p>"; }
    o.el.innerHTML = h + "</div>";
    var bs = o.el.getElementsByTagName("button");
    for (i = 0; i < bs.length; i++) {
      if (bs[i].getAttribute("data-k")) {
        bs[i].onclick = function () {
          var k = this.getAttribute("data-k"), v = this.getAttribute("data-v");
          if (k === "mode") { cfg.mode = v; } else if (k === "level") { cfg.level = v; } else if (k === "goal") { cfg.goal = +v; } else { cfg.opt[k] = v; }
          store.set(key("duell"), cfg); drawSetup();
        };
      }
    }
    d.getElementById("duGo").onclick = open;
  }

  function open() {
    var i, h, bar;
    pts = [0, 0];
    wrap = d.createElement("div"); wrap.className = "du-wrap";
    arena = d.createElement("div"); arena.className = "du-arena " + cfg.mode + (o.full ? " full" : ""); wrap.appendChild(arena);
    if (o.full) { cv = d.createElement("canvas"); cv.className = "du-cv"; arena.appendChild(cv); }
    for (i = 1; i >= 0; i--) {
      h = d.createElement("div"); h.className = "du-half s" + i; halves[i] = h;
      banner[i] = d.createElement("div"); banner[i].className = "du-ban"; h.appendChild(banner[i]);
      arena.appendChild(h);
    }
    bar = d.createElement("div"); bar.className = "du-bar";
    bar.innerHTML = '<div class="du-sc s1">0</div><button type="button" class="du-x">Beenden</button><div class="du-sc s0">0</div>';
    arena.appendChild(bar);
    scoreEl = [bar.getElementsByTagName("div")[1], bar.getElementsByTagName("div")[0]];
    bar.getElementsByTagName("button")[0].onclick = close;
    d.body.appendChild(wrap); layout();
    try { if (wrap.requestFullscreen) { wrap.requestFullscreen(); } } catch (e) {}
    o.start({ mode: cfg.mode, level: cfg.level, opt: cfg.opt, goal: cfg.goal });
    countdown();
  }
  function close() {
    live = false; clearTimeout(timer);
    if (o.stop) { o.stop(); }
    try { if (d.fullscreenElement && d.exitFullscreen) { d.exitFullscreen(); } } catch (e) {}
    if (wrap && wrap.parentNode) { wrap.parentNode.removeChild(wrap); }
    arena = null; wrap = null; cv = null; rot = 0; drawSetup();
  }
  /* Abstand zu Kamerainsel und Displayecken (env(safe-area-inset-*), im IE11 0) */
  function safe() {
    if (!probe) {
      probe = d.createElement("div"); probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none";
      try { probe.style.paddingTop = "env(safe-area-inset-top)"; probe.style.paddingRight = "env(safe-area-inset-right)"; probe.style.paddingBottom = "env(safe-area-inset-bottom)"; probe.style.paddingLeft = "env(safe-area-inset-left)"; } catch (e) {}
      d.body.appendChild(probe);
    }
    var cs = w.getComputedStyle ? w.getComputedStyle(probe, null) : null;
    function px(k) { return cs ? parseFloat(cs[k]) || 0 : 0; }
    return { t: px("paddingTop"), r: px("paddingRight"), b: px("paddingBottom"), l: px("paddingLeft") };
  }
  /* Drehung des Bildschirms gegenüber dem Hochformat in Grad (90: Handy nach links gedreht, unten ist rechts) */
  function angle() {
    var s = w.screen || {}, o2 = s.orientation, m = s.msOrientation, a = 90;
    if (o2 && typeof o2.angle === "number") { a = o2.angle; }
    else if (typeof w.orientation === "number") { a = w.orientation; }
    else if (typeof m === "string") { a = m.indexOf("landscape") === 0 ? (m.indexOf("secondary") > 0 ? 270 : 90) : (m.indexOf("secondary") > 0 ? 180 : 0); }
    return ((a % 360) + 360) % 360;
  }
  function layout() {
    if (!wrap || !arena) { return; }
    var W0 = wrap.clientWidth, H0 = wrap.clientHeight, s = safe(), ix = Math.max(s.l, s.r), iy = Math.max(s.t, s.b), aw, ah, st = arena.style, tr;
    if (cfg.mode === "two" && W0 > H0) { rot = angle() === 270 ? 90 : -90; aw = H0 - 2 * iy; ah = W0 - 2 * ix; }
    else { rot = 0; aw = W0 - 2 * ix; ah = H0 - 2 * iy; }
    st.width = aw + "px"; st.height = ah + "px"; st.left = (W0 - aw) / 2 + "px"; st.top = (H0 - ah) / 2 + "px";
    tr = rot ? "rotate(" + rot + "deg)" : "";
    st.transform = tr; st.webkitTransform = tr; st.msTransform = tr;
  }
  function say(seat, t) { if (banner[seat]) { banner[seat].textContent = t || ""; } }
  function sayBoth(t0, t1) { say(0, t0); say(1, t1 === undefined ? t0 : t1); }
  function countdown() {
    var n = 3;
    live = false;
    (function step() {
      if (!arena) { return; }
      if (n === 0) { sayBoth(""); live = true; snd("los"); o.round(); return; }
      sayBoth(String(n)); snd("tick"); n--; timer = setTimeout(step, 600);
    })();
  }
  function finish(text, winner) {
    live = false;
    if (!arena) { return; }
    scoreEl[0].textContent = pts[0]; scoreEl[1].textContent = pts[1];
    if (winner !== undefined) {
      if (cfg.mode === "cpu") { if (winner === 0) { stats.w++; } else { stats.l++; } store.set(key("stats"), stats); }
      snd(cfg.mode === "cpu" && winner !== 0 ? "niederlage" : "sieg");
      var e = d.createElement("div"), msg = cfg.mode === "cpu" ? (winner === 0 ? "Du gewinnst!" : "Das Gerät gewinnt.") : (winner === 0 ? "Blau" : "Rot") + " gewinnt!", bs, i;
      function box(cls, a, b) {   // a = eigene Punkte (links, wie in der Leiste), b = die der anderen Seite
        return '<div class="du-eh ' + cls + '"><div><p>' + msg + '</p><p style="font-size:20px;font-weight:600">' + a + " : " + b + "</p>" +
          '<button type="button" class="go">Nochmal</button><button type="button" class="no">Beenden</button></div></div>';
      }
      e.className = "du-end";
      e.innerHTML = cfg.mode === "two" ? box("s1", pts[1], pts[0]) + box("s0", pts[0], pts[1]) : box("one", pts[0], pts[1]);
      arena.appendChild(e);
      function again() { arena.removeChild(e); pts = [0, 0]; scoreEl[0].textContent = scoreEl[1].textContent = "0"; sayBoth(""); o.start({ mode: cfg.mode, level: cfg.level, opt: cfg.opt, goal: cfg.goal }); countdown(); }
      bs = e.getElementsByTagName("button");
      for (i = 0; i < bs.length; i++) { bs[i].onclick = bs[i].className === "go" ? again : close; }
      return;
    }
    timer = setTimeout(function () { if (!arena) { return; } sayBoth(""); live = true; o.round(); }, 1400);
  }

  w.Duell = {
    init: function (opt) {
      o = opt; css();
      if (!w.__duLay) { w.__duLay = true; w.addEventListener("resize", function () { layout(); }, false); w.addEventListener("orientationchange", function () { setTimeout(layout, 60); }, false); }
      stats = store.get(key("stats"), { w: 0, l: 0 });
      var defOpt = {}, i;
      for (i = 0; i < (o.options || []).length; i++) { defOpt[o.options[i].id] = o.options[i].def; }
      cfg = store.get(key("duell"), null) || { mode: "two", level: o.level || "mid", opt: defOpt, goal: o.goalDef || 5 };
      for (i in defOpt) { if (defOpt.hasOwnProperty(i) && cfg.opt[i] === undefined) { cfg.opt[i] = defOpt[i]; } }
      drawSetup();
    },
    half: function (seat) { return halves[seat]; },
    /* Position eines Ereignisses (clientX/clientY) im ungedrehten Element el; berücksichtigt die Drehung der Arena */
    pos: function (e, el) {
      var r, dx, dy, x, y, n, c;
      if (!rot || !arena) { r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
      r = arena.getBoundingClientRect(); c = rot > 0 ? 1 : -1;
      dx = e.clientX - (r.left + r.width / 2); dy = e.clientY - (r.top + r.height / 2);
      x = c * dy + arena.offsetWidth / 2; y = -c * dx + arena.offsetHeight / 2;
      for (n = el; n && n !== arena; n = n.offsetParent) { x -= n.offsetLeft; y -= n.offsetTop; }
      return [x, y];
    },
    turned: function () { return rot; },
    /* Spiele mit einem Spielfeld über den ganzen Bildschirm (Option full: true) */
    canvas: function () { return cv; },
    arena: function () { return arena; },
    level: function () { return cfg.level; },
    cpu: function () { return cfg.mode === "cpu"; },
    live: function () { return live && !!arena; },
    say: say,
    point: function (seat, text, textOther) {
      if (!live) { return; }
      live = false; pts[seat]++;
      var tw = text || (cfg.mode === "cpu" && seat === 1 ? "Punkt für das Gerät" : "Punkt!"), tl = textOther || "Punkt für " + (cfg.mode === "cpu" ? (seat === 1 ? "das Gerät" : "dich") : "die andere Seite");
      say(seat, tw); say(1 - seat, tl);
      if (pts[seat] < cfg.goal) { snd("punkt"); }
      finish("", pts[seat] >= cfg.goal ? seat : undefined);
    },
    none: function (text) { if (!live) { return; } live = false; sayBoth(text || "Kein Punkt"); finish(""); },
    /* Punkt mitten in der Runde (z. B. je getroffene Zielscheibe); bei Erreichen des Ziels ist das Spiel vorbei */
    add: function (seat, n) {
      if (!live) { return; }
      pts[seat] += n || 1; scoreEl[seat].textContent = pts[seat];
      if (pts[seat] < cfg.goal) { snd("punkt"); }
      if (pts[seat] >= cfg.goal) { live = false; say(seat, "Gewonnen!"); say(1 - seat, ""); finish("", seat); }
    },
    tap: function (el, fn) {
      var last = 0;
      function h(e) {
        var now = +new Date();
        if (e.type === "mousedown" && now - last < 600) { return; }
        if (e.type !== "mousedown") { last = now; }
        if (e.preventDefault && e.cancelable !== false) { e.preventDefault(); }
        fn(e);
      }
      if (w.PointerEvent) { el.addEventListener("pointerdown", h, false); }
      else if (w.navigator.msPointerEnabled) { el.addEventListener("MSPointerDown", h, false); }
      else { el.addEventListener("touchstart", h, false); el.addEventListener("mousedown", h, false); }
    },
    colors: COL
  };
})(window, document);
