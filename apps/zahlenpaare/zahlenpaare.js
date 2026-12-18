/* edding – Zahlenpaare. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/zahlenpaare/zahlenpaare.js). Braucht common.js, einzel.js, rangliste.js.

   Zwei Zahlen streichen, die gleich sind oder zusammen 10 ergeben. Sie müssen nebeneinander, übereinander oder
   diagonal liegen – gestrichene Felder dazwischen zählen nicht – oder in Leserichtung aufeinander folgen (auch vom
   Ende einer Zeile zum Anfang der nächsten). „+ Zahlen“ hängt alle übrigen Zahlen noch einmal hinten an (4× pro Stufe, ab Stufe 3 nur 3×;
   ab Stufe 2 startet das Feld mit mehr Zahlen).
   Punkte: direkt benachbart 1, mit Lücke 4, volle Zeile weg 10, Feld leer 150 (dann nächste Stufe).
   Geht kein Paar mehr und ist „+ Zahlen“ aufgebraucht, ist das Spiel vorbei. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, C9 = 9, ADDS = 4, HINTS = 3;
  var grid = $("#zpGrid"), st;
  /* Farben der Felder aus dem aktiven Design (auch für IE11 ohne CSS-Variablen) */
  if (w.UI && w.UI.css) {
    w.UI.css(function (c) {
      return ".zpC span{background:" + c.sf2 + ";color:" + c.tx + "}.zpC.off span{background:none;color:" + c.mu + "}" +
        ".zpC.sel span{background:" + c.ac + ";color:" + c.onac + "}.zpC.hint span{box-shadow:inset 0 0 0 3px " + c.ok + "}";
    });
  }

  function newBoard() {
    var k, a = [];
    for (k = 0; k < 36 + 9 * Math.min(2, st.stage - 1); k++) { a.push(1 + rnd(9)); }
    st.cells = a; st.adds = st.stage <= 2 ? ADDS : ADDS - 1; st.hints = HINTS; st.sel = -1; st.hint = null;
  }
  function newGame() {
    st = { score: 0, stage: 1, over: false };
    newBoard(); render(); hud(); msg("Tippe zwei Zahlen an: gleich oder Summe 10");
  }
  function hud() {
    $("#zpScore").textContent = st.score; $("#zpStage").textContent = st.stage; $("#zpBest").textContent = store.get("zp.best", 0);
    var b = $("#zpAdd"); b.textContent = "+ Zahlen (" + st.adds + ")"; b.disabled = st.over || st.adds <= 0;
    b = $("#zpHint"); b.textContent = "Tipp (" + st.hints + ")"; b.disabled = st.over || st.hints <= 0;
  }
  function msg(t) { $("#zpMsg").textContent = t; }

  /* ---------- Regeln ---------- */
  function between(i, j, dr, dc) {                          // alle Felder zwischen i und j auf der Linie gestrichen?
    var r = Math.floor(i / C9), c = i % C9, rj = Math.floor(j / C9), cj = j % C9;
    r += dr; c += dc;
    while (r !== rj || c !== cj) {
      if (st.cells[r * C9 + c] !== 0) { return false; }
      r += dr; c += dc;
    }
    return true;
  }
  /* 0 = kein Paar, 1 = direkt benachbart, 2 = mit Lücke */
  function pairType(i, j) {
    if (i === j) { return 0; }
    if (i > j) { var t = i; i = j; j = t; }
    var a = st.cells[i], b = st.cells[j];
    if (!a || !b || (a !== b && a + b !== 10)) { return 0; }
    var ri = Math.floor(i / C9), ci = i % C9, rj = Math.floor(j / C9), cj = j % C9, dr = rj - ri, dc = cj - ci, k, ok = false, gap = false;
    // Leserichtung (deckt auch waagerecht ab)
    for (ok = true, k = i + 1; k < j; k++) { if (st.cells[k] !== 0) { ok = false; break; } }
    if (ok) { return j - i === 1 ? 1 : 2; }
    if (dc === 0 && dr > 0) { if (between(i, j, 1, 0)) { gap = dr > 1; return gap ? 2 : 1; } }
    if (Math.abs(dc) === dr && dr > 0) { if (between(i, j, 1, dc > 0 ? 1 : -1)) { return dr > 1 ? 2 : 1; } }
    return 0;
  }
  function findPair() {
    var n = st.cells.length, i, j;
    for (i = 0; i < n; i++) {
      if (!st.cells[i]) { continue; }
      for (j = i + 1; j < n; j++) { if (st.cells[j] && pairType(i, j)) { return [i, j]; } }
    }
    return null;
  }
  function active() { var n = 0; for (var k = 0; k < st.cells.length; k++) { if (st.cells[k]) { n++; } } return n; }

  function strike(i, j) {
    var tp = pairType(i, j), r, k, removed = 0, full, pts = tp === 1 ? 1 : 4;
    st.cells[i] = 0; st.cells[j] = 0; st.sel = -1; st.hint = null;
    // volle Zeilen entfernen (von unten nach oben, damit die Indizes stimmen)
    for (r = Math.ceil(st.cells.length / C9) - 1; r >= 0; r--) {
      for (full = true, k = r * C9; k < Math.min(st.cells.length, r * C9 + C9); k++) { if (st.cells[k]) { full = false; break; } }
      if (full && r * C9 + C9 <= st.cells.length) { st.cells.splice(r * C9, C9); removed++; }
    }
    while (st.cells.length && st.cells[st.cells.length - 1] === 0) { st.cells.pop(); }    // gestrichener Rest am Ende
    pts += removed * 10;
    st.score += pts; SND.play("punkt");
    if (!active()) {
      st.score += 150; st.stage++;
      msg("Feld leer! +150 – Stufe " + st.stage);
      newBoard();
    } else { msg("+" + pts + (removed ? " (" + (removed > 1 ? removed + " Zeilen" : "Zeile") + " weg)" : "")); }
    check(); render(); hud();
  }
  function addNumbers() {
    if (st.over || st.adds <= 0) { return; }
    var k, rest = [];
    for (k = 0; k < st.cells.length; k++) { if (st.cells[k]) { rest.push(st.cells[k]); } }
    st.cells = st.cells.concat(rest); st.adds--; st.sel = -1; st.hint = null;
    msg(rest.length + " Zahlen angehängt");
    check(); render(); hud();
    var last = grid.lastChild; if (last && last.scrollIntoView && st.cells.length > 63) { try { last.scrollIntoView(false); } catch (e) {} }
  }
  function check() {
    if (st.over || findPair() || st.adds > 0) { return; }
    st.over = true;
    var rec = E.finish({ key: "zp.best", score: st.score, board: "zahlenpaare", game: "Zahlenpaare" });
    msg("Kein Paar mehr – " + E.pts(st.score) + (rec && st.score > 0 ? " (Rekord)" : ""));
  }
  function hint() {
    if (st.over || st.hints <= 0) { return; }
    var p = findPair();
    if (!p) { msg("Kein Paar sichtbar – nimm „+ Zahlen“"); return; }
    st.hint = p; st.hints--; st.sel = -1; render(); hud(); msg("Tipp: die markierten Zahlen");
  }
  function tap(i) {
    if (st.over || !st.cells[i]) { return; }
    if (st.sel < 0) { st.sel = i; render(); return; }
    if (st.sel === i) { st.sel = -1; render(); return; }
    if (pairType(st.sel, i)) { strike(st.sel, i); return; }
    var a = st.cells[st.sel], b = st.cells[i]; SND.play("wand");
    msg(a !== b && a + b !== 10 ? a + " und " + b + " passen nicht zusammen" : "Die beiden liegen nicht frei nebeneinander");
    st.sel = i; render();
  }

  /* ---------- Darstellung (Felder als Elemente, wachsen nach unten) ---------- */
  function render() {
    var n = Math.max(st.cells.length, C9 * 4), rows = Math.ceil(n / C9), html = [], r, c, i, v, cls;
    for (r = 0; r < rows; r++) {
      html.push('<div class="zpRow">');
      for (c = 0; c < C9; c++) {
        i = r * C9 + c; v = i < st.cells.length ? st.cells[i] : -1;
        cls = "zpC" + (v === 0 ? " off" : v < 0 ? " empty" : "") + (i === st.sel ? " sel" : "") + (st.hint && (st.hint[0] === i || st.hint[1] === i) ? " hint" : "");
        html.push('<div class="' + cls + '" data-i="' + i + '"><span>' + (v > 0 ? v : v === 0 ? "·" : "") + "</span></div>");
      }
      html.push("</div>");
    }
    grid.innerHTML = html.join("");
  }
  grid.onclick = function (e) {
    var t = (e || w.event).target || (e || w.event).srcElement;
    while (t && t !== grid && !(t.getAttribute && t.getAttribute("data-i"))) { t = t.parentNode; }
    if (t && t !== grid) { tap(+t.getAttribute("data-i")); }
  };
  $("#zpAdd").onclick = addNumbers;
  $("#zpHint").onclick = hint;
  $("#zpNew").onclick = function () {
    if (!st.over && st.score > 0 && !w.confirm("Laufendes Spiel beenden und neu anfangen?")) { return; }
    newGame();
  };
  newGame();

  w.__zp = { s: function () { return st; }, tap: tap, pairType: pairType, findPair: findPair, add: addNumbers, strike: strike };
})(window, document);
