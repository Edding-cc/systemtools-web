/* Übersetzer (ES5, in beiden Sammlungen gleich). Übersetzt auf dem eigenen Server (/api/uebersetzen, server/uebersetzer/dienst.py in der Werkstatt),
   immer von oder nach Deutsch. Gesendet wird erst mit dem Knopf. Gemerkt wird im Browser nur die Sprache und die Richtung, nie der Text. */
(function () {
  "use strict";
  var w = window, d = document;
  var ADRESSE = "/api/uebersetzen";
  var MAX = 3000;                                 // Zeichen, wie ZEICHEN in dienst.py
  var NAME = { en: "Englisch", fr: "Französisch", es: "Spanisch", it: "Italienisch", pl: "Polnisch", cs: "Tschechisch", da: "Dänisch", hu: "Ungarisch", uk: "Ukrainisch", ar: "Arabisch", no: "Norwegisch", fi: "Finnisch" };
  var sprachen = ["en", "fr", "es", "it", "pl"];  // bis der Server sagt, welche er wirklich hat
  var fremd = store.get("ue.sprache", "en"), ausDeutsch = store.get("ue.aus", true) !== false;
  var lauf = 0, laeuft = null;                    // laeuft = Anfrage, die gerade unterwegs ist

  function $id(i) { return d.getElementById(i); }
  function laenge() { return $id("ueEin").value.replace(/\r\n/g, "\n").length; }
  function zeig(el, an) { el.style.display = an ? "" : "none"; }
  function meld(text, fehler) { var s = $id("ueStand"); s.textContent = text || ""; s.className = "ue-st" + (fehler ? " err" : ""); }

  function kopf() {
    var wahl = '<select id="ueWahl" aria-label="Sprache">' + sprachen.map(function (s) {
      return '<option value="' + s + '"' + (s === fremd ? " selected" : "") + ">" + (NAME[s] || s) + "</option>";
    }).join("") + "</select>";
    $id("ueVon").innerHTML = ausDeutsch ? "<b>Deutsch</b>" : wahl;
    $id("ueNach").innerHTML = ausDeutsch ? wahl : "<b>Deutsch</b>";
    $id("ueWahl").onchange = function () { fremd = this.value; store.set("ue.sprache", fremd); abbrechen(); ergebnis(""); meld(""); kopf(); };
    $id("ueEin").lang = ausDeutsch ? "de" : fremd;
    $id("ueAus").lang = ausDeutsch ? fremd : "de";
    $id("ueAus").dir = $id("ueAus").lang === "ar" ? "rtl" : "ltr";
    $id("ueEin").dir = $id("ueEin").lang === "ar" ? "rtl" : "ltr";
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
    laeuft = frage("POST", { von: ausDeutsch ? "de" : fremd, nach: ausDeutsch ? fremd : "de", text: text }, function (r, status) {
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
  $id("ueLeer").onclick = function () { abbrechen(); $id("ueEin").value = ""; ergebnis(""); meld(""); zahl(); $id("ueEin").focus(); };
  $id("ueKopie").onclick = function () { copy($id("ueAus").textContent); };

  if (sprachen.indexOf(fremd) < 0) { fremd = "en"; }
  kopf(); zahl(); ergebnis("");
  frage("GET", null, function (r, status) {
    if (status === 200 && r && r.sprachen && r.sprachen.length) {
      // Englisch zuerst, der Rest nach Namen
      sprachen = r.sprachen.slice().sort(function (a, b) { return a === "en" ? -1 : b === "en" ? 1 : (NAME[a] || a) < (NAME[b] || b) ? -1 : 1; });
      if (sprachen.indexOf(fremd) < 0) { fremd = sprachen[0]; }
      if (r.zeichen) { MAX = r.zeichen; }
      if (!laeuft) { kopf(); zahl(); }
    } else if (!laeuft) { meld(status ? "Der Übersetzer ist gerade nicht erreichbar." : "Keine Verbindung zum Server. Übersetzen geht nur mit Internet.", true); }
  });
})();
