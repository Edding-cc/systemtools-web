/* Übersetzer (ES5, in beiden Sammlungen gleich). Übersetzt auf dem eigenen Server (/api/uebersetzen, server/uebersetzer/dienst.py in der Werkstatt),
   immer von oder nach Deutsch. Gibt es für eine Richtung kein direktes Modell, geht der Text über Englisch. Das steht dann dabei, und
   statt Deutsch lässt sich dort Englisch wählen (basis). Gesendet wird erst mit dem Knopf. Gemerkt wird im Browser nur die Sprache und die Richtung, nie der Text. */
(function () {
  "use strict";
  var w = window, d = document;
  var ADRESSE = "/api/uebersetzen";
  var MAX = 3000;                                 // Zeichen, wie ZEICHEN in dienst.py
  var NAME = { en: "Englisch", fr: "Französisch", es: "Spanisch", it: "Italienisch", pl: "Polnisch" };   // bis der Server seine Namen schickt
  var RECHTS = { ar: 1, he: 1, ur: 1 };           // von rechts nach links
  var umweg = {};                                 // Sprache: 1 = aus dem Deutschen über Englisch, 2 = ins Deutsche, 3 = beides
  var sprachen = ["en", "fr", "es", "it", "pl"];  // bis der Server sagt, welche er wirklich hat
  var fremd = store.get("ue.sprache", "en"), ausDeutsch = store.get("ue.aus", true) !== false, direktEn = store.get("ue.en", false) === true;
  var lauf = 0, laeuft = null;                    // laeuft = Anfrage, die gerade unterwegs ist

  function $id(i) { return d.getElementById(i); }
  function laenge() { return $id("ueEin").value.replace(/\r\n/g, "\n").length; }
  function zeig(el, an) { el.style.display = an ? "" : "none"; }
  function meld(text, fehler) { var s = $id("ueStand"); s.textContent = text || ""; s.className = "ue-st" + (fehler ? " err" : ""); }

  function ueberEn() { return !!((umweg[fremd] || 0) & (ausDeutsch ? 1 : 2)); }
  function basis() { return direktEn && ueberEn() ? "en" : "de"; }      // die feste Seite: Deutsch, bei Sprachen über Englisch auf Wunsch Englisch

  function kopf() {
    var b = basis(), fest = "<b>" + (b === "en" ? "Englisch" : "Deutsch") + "</b>", f = NAME[fremd] || fremd;
    var gruppe = ["", "Teils über Englisch", "Über Englisch"], wahl = '<select id="ueWahl" aria-label="Sprache">' + gruppe.map(function (g, i) {
      var l = sprachen.filter(function (s) { return (umweg[s] || 0) === 3 ? i === 2 : umweg[s] ? i === 1 : i === 0; }).map(function (s) {
        return '<option value="' + s + '"' + (s === fremd ? " selected" : "") + ">" + esc(NAME[s] || s) + "</option>";
      }).join("");
      return g && l ? '<optgroup label="' + g + '">' + l + "</optgroup>" : l;
    }).join("") + "</select>";
    $id("ueVon").innerHTML = ausDeutsch ? fest : wahl;
    $id("ueNach").innerHTML = ausDeutsch ? wahl : fest;
    $id("ueWahl").onchange = function () { fremd = this.value; store.set("ue.sprache", fremd); abbrechen(); ergebnis(""); meld(""); kopf(); };
    $id("ueEin").lang = ausDeutsch ? b : fremd;
    $id("ueAus").lang = ausDeutsch ? fremd : b;
    $id("ueAus").dir = RECHTS[$id("ueAus").lang] ? "rtl" : "ltr";
    $id("ueEin").dir = RECHTS[$id("ueEin").lang] ? "rtl" : "ltr";
    zeig($id("ueUmweg"), ueberEn());
    $id("ueHinweis").textContent = b === "en" ? "Direkt zwischen Englisch und " + f + ", ohne Umweg."
      : (ausDeutsch ? "Von Deutsch nach " + f : "Von " + f + " nach Deutsch") + " geht dein Text über Englisch. Direkt " + (ausDeutsch ? "aus dem Englischen" : "ins Englische") + " geht es schneller und meist genauer.";
    $id("ueBasis").textContent = b === "en" ? "Wieder mit Deutsch" : ausDeutsch ? "Text auf Englisch eingeben" : "Nur ins Englische übersetzen";
  }
  function ergebnis(t) { $id("ueAus").textContent = t; zeig($id("ueErg"), !!t); }
  function zahl() {
    var n = laenge();
    $id("ueZahl").textContent = nf(n, 0) + " von " + nf(MAX, 0) + " Zeichen";
    $id("ueZahl").className = n > MAX ? "err" : "";
    zeig($id("ueLeer"), n > 0);
    $id("ueLos").disabled = !!laeuft || !n || n > MAX;
  }
  function abbrechen() {
    lauf++;
    if (laeuft) { var x = laeuft; laeuft = null; try { x.abort(); } catch (e) {} }
    $id("ueLos").textContent = "Übersetzen";
    zahl();
  }

  function frage(art, daten, fertig) {            // fertig(Antwort oder null, Status)
    var x = new XMLHttpRequest();
    x.open(art, ADRESSE, true);
    if (daten) { x.setRequestHeader("Content-Type", "application/json"); }
    x.timeout = 95000;
    x.onload = function () { var r = null; try { r = JSON.parse(x.responseText); } catch (e) {} fertig(r, x.status); };
    x.onerror = x.ontimeout = function () { fertig(null, 0); };
    x.send(daten ? JSON.stringify(daten) : null);
    return x;
  }
  function los() {
    var text = $id("ueEin").value, ich;
    if (laeuft || !text.replace(/\s/g, "")) { return; }
    if (laenge() > MAX) { return; }
    ich = ++lauf;
    meld("Übersetzt …"); $id("ueLos").textContent = "Übersetzt …";
    laeuft = frage("POST", { von: ausDeutsch ? basis() : fremd, nach: ausDeutsch ? fremd : basis(), text: text }, function (r, status) {
      if (ich !== lauf) { return; }
      laeuft = null;
      $id("ueLos").textContent = "Übersetzen";
      if (status === 200 && r && typeof r.text === "string") { meld(""); ergebnis(r.text); }
      else if (status === 429) { meld("Das waren viele Übersetzungen in kurzer Zeit. Warte bitte eine Minute.", true); }
      else if (r && r.error) { meld(r.error, true); }
      else if (!status) { meld("Keine Verbindung zum Server. Übersetzen geht nur mit Internet.", true); }
      else { meld("Der Übersetzer ist gerade nicht erreichbar. Versuch es später noch einmal.", true); }
      zahl();
    });
    zahl();
  }

  $id("ueLos").onclick = los;
  $id("ueEin").oninput = zahl;
  $id("ueEin").onkeydown = function (e) { if (e.keyCode === 13 && (e.ctrlKey || e.metaKey)) { e.preventDefault(); los(); } };
  $id("ueTausch").onclick = function () {
    var alt = $id("ueAus").textContent;
    abbrechen();
    ausDeutsch = !ausDeutsch; store.set("ue.aus", ausDeutsch);
    if (alt) { $id("ueEin").value = alt; }
    ergebnis(""); meld(""); kopf(); zahl();
  };
  $id("ueBasis").onclick = function () { abbrechen(); direktEn = !direktEn; store.set("ue.en", direktEn); ergebnis(""); meld(""); kopf(); };
  $id("ueLeer").onclick = function () { abbrechen(); $id("ueEin").value = ""; ergebnis(""); meld(""); zahl(); $id("ueEin").focus(); };
  $id("ueKopie").onclick = function () { copy($id("ueAus").textContent); };

  if (sprachen.indexOf(fremd) < 0) { fremd = "en"; }
  kopf(); zahl(); ergebnis("");
  frage("GET", null, function (r, status) {
    if (status === 200 && r && r.sprachen && r.sprachen.length) {
      if (r.umweg) { umweg = r.umweg; }
      if (r.namen) { for (var k in r.namen) { if (r.namen.hasOwnProperty(k)) { NAME[k] = r.namen[k]; } } }
      // Englisch zuerst, der Rest nach Namen
      sprachen = r.sprachen.slice().sort(function (a, b) { return a === "en" ? -1 : b === "en" ? 1 : (NAME[a] || a) < (NAME[b] || b) ? -1 : 1; });
      fremd = store.get("ue.sprache", fremd);          // auch eine nachgeladene Sprache bleibt gewählt
      if (sprachen.indexOf(fremd) < 0) { fremd = sprachen[0]; }
      if (r.zeichen) { MAX = r.zeichen; }
      if (!laeuft) { kopf(); zahl(); }
    } else if (!laeuft) { meld(status ? "Der Übersetzer ist gerade nicht erreichbar." : "Keine Verbindung zum Server. Übersetzen geht nur mit Internet.", true); }
  });
})();
