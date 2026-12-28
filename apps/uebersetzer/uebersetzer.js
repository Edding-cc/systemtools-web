/* Übersetzer: übersetzt im Browser mit dem Motor aus Firefox (Bergamot, WebAssembly) und den Sprachmodellen von Mozilla. Der Text verlässt das Gerät nicht.
   Die Modelle (je Richtung rund 25 MB, mit gzip gepackt) kommen erst nach einem Tipp vom eigenen Server und bleiben danach im Cache des Browsers.
   Es ist immer nur eine Richtung geladen: Jede belegt rund 350 MB Arbeitsspeicher. Der Motor gibt ihn nicht zurück, darum beendet ein Wechsel den Worker. */
(() => {
  "use strict";
  const QUELLE = "/uebersetzer-modelle/";
  const LAGER = "uebersetzer-1";                 // Name im Cache-Speicher; bei neuen Modellen hochzählen
  const NAME = { de: "Deutsch", en: "Englisch" };
  // Dateien je Richtung: Modell, Wortliste, Vokabeln; gross = Bytes gepackt (für den Ladebalken)
  const MODELLE = {
    "de-en": { gross: 25444292, dateien: ["model.deen.intgemm.alphas.bin", "lex.50.50.deen.s2t.bin", "vocab.deen.spm"] },
    "en-de": { gross: 25720702, dateien: ["model.ende.intgemm.alphas.bin", "lex.50.50.ende.s2t.bin", "vocab.ende.spm"] }
  };
  const el = id => document.getElementById(id);
  const mb = b => nf(b / 1e6, 0) + " MB";
  let von = store.get("ue.von", "de") === "en" ? "en" : "de";
  let worker = null, motor = "", nr = 0, offen = {}, laedt = false, lauf = 0, timer = 0;
  const nach = () => von === "de" ? "en" : "de";
  const paar = () => von + "-" + nach();

  /* ---------- Modelle: Netz oder Cache ---------- */
  const adresse = (p, f) => QUELLE + p + "/" + f + ".gz";
  const lager = async () => { try { return await caches.open(LAGER); } catch (e) { return null; } };   // fehlt z. B. in manchen privaten Fenstern
  async function vorhanden(p) {
    const c = await lager();
    if (!c) return false;
    return (await Promise.all(MODELLE[p].dateien.map(f => c.match(adresse(p, f))))).every(Boolean);
  }
  async function hole(p, f, fortschritt) {
    const c = await lager(), url = adresse(p, f);
    let r = c && await c.match(url);
    if (!r) {
      r = await fetch(url);
      if (!r.ok) throw new Error("Sprachpaket nicht gefunden (" + r.status + ")");
      const teile = [], leser = r.body.getReader();
      for (let t; !(t = await leser.read()).done;) { teile.push(t.value); fortschritt(t.value.length); }
      const blob = new Blob(teile);
      if (c) await c.put(url, new Response(blob)).catch(() => {});   // voller Speicher: läuft trotzdem, nur ohne Merken
      r = new Response(blob);
    }
    return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  }

  /* ---------- Motor ---------- */
  function ruf(name, ...args) {
    return new Promise((ok, nein) => { offen[++nr] = { ok, nein }; worker.postMessage({ id: nr, name, args }); });
  }
  function beenden(grund) {
    if (worker) worker.terminate();
    worker = null; motor = "";
    const alt = offen; offen = {};
    Object.values(alt).forEach(o => o.nein(new Error(grund || "abgebrochen")));
  }
  async function starten(fortschritt) {
    const p = paar();
    if (motor === p) return;
    beenden();
    const puffer = [];
    for (const f of MODELLE[p].dateien) puffer.push(await hole(p, f, fortschritt || (() => {})));
    if (p !== paar()) throw new Error("abgebrochen");
    worker = new Worker("motor/translator-worker.js");
    worker.onmessage = e => {
      const o = offen[e.data.id]; delete offen[e.data.id];
      if (o) e.data.error ? o.nein(new Error(e.data.error.message)) : o.ok(e.data.result);
    };
    worker.onerror = e => beenden(e.message || "Der Übersetzer ist abgestürzt");
    await ruf("initialize", {});
    const [model, shortlist, vocab] = puffer;
    await ruf("loadTranslationModel", { from: von, to: nach() }, { model, shortlist, vocabs: [vocab] });
    motor = p;
  }

  /* ---------- Übersetzen: Zeile für Zeile, damit lange Texte nach und nach erscheinen und Umbrüche bleiben ---------- */
  async function uebersetze() {
    const ich = ++lauf, text = el("ueEin").value;
    zeigeText();
    if (!text.trim()) { el("ueAus").value = ""; el("ueStand").textContent = ""; knoepfe(); return; }
    if (laedt || !el("ueLade").hidden) return;
    try {
      el("ueStand").textContent = "Übersetzt …";
      await starten();
      const zeilen = text.split("\n"), aus = [], v = von, n = nach();
      for (const z of zeilen) {
        const kern = z.trim();
        if (!kern) { aus.push(""); continue; }
        const r = await ruf("translate", { models: [{ from: v, to: n }], texts: [{ text: kern, html: false }] });
        if (ich !== lauf) return;
        aus.push(z.match(/^\s*/)[0] + r[0].target.text);
        el("ueAus").value = aus.join("\n");
      }
      el("ueAus").value = aus.join("\n");
      el("ueStand").textContent = "";
    } catch (e) {
      if (ich !== lauf) return;
      beenden();
      el("ueStand").textContent = "Das hat nicht geklappt: " + e.message;
    }
    knoepfe();
  }
  function knoepfe() { el("ueKopie").hidden = !el("ueAus").value; }
  function zeigeText() {
    const n = el("ueEin").value.length;
    el("ueZahl").textContent = n ? nf(n, 0) + " von 20.000 Zeichen" : "";
    el("ueLeer").hidden = !n;
  }

  /* ---------- Oberfläche ---------- */
  async function richtung() {
    const p = paar(), da = await vorhanden(p).catch(() => false);
    if (p !== paar()) return;
    el("ueVon").textContent = NAME[von]; el("ueNach").textContent = NAME[nach()];
    el("ueEin").lang = von; el("ueAus").lang = nach();
    el("ueLade").hidden = da || motor === p;
    el("ueBal").hidden = true; el("ueLaden").hidden = false; el("ueLaden").disabled = false;
    el("ueLadeText").textContent = "Für " + NAME[von] + " → " + NAME[nach()] + " braucht dein Gerät einmal ein Sprachpaket. Danach geht es auch ohne Internet.";
    el("ueLaden").textContent = "Sprachpaket laden (" + mb(MODELLE[p].gross) + ")";
    let summe = 0;
    for (const q in MODELLE) if (await vorhanden(q).catch(() => false)) summe += MODELLE[q].gross;
    el("ueWegZeile").hidden = !summe; el("ueWegGr").textContent = mb(summe);
  }
  el("ueLaden").onclick = async () => {
    const p = paar(), balken = el("ueBal").firstElementChild;
    let geladen = 0;
    laedt = true; el("ueLaden").disabled = true; el("ueTausch").disabled = true; el("ueBal").hidden = false; balken.style.width = "0";
    try {
      await starten(n => {
        geladen += n;
        balken.style.width = Math.min(100, geladen / MODELLE[p].gross * 100) + "%";
        el("ueLaden").textContent = mb(geladen) + " von " + mb(MODELLE[p].gross);
      });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      laedt = false;
      await richtung();
      uebersetze();
    } catch (e) {
      laedt = false; beenden();
      await richtung();
      el("ueLade").hidden = false;               // auch wenn die Dateien schon da sind und erst der Motor scheitert
      el("ueLadeText").textContent = "Das Laden hat nicht geklappt: " + e.message + ". Was schon fertig war, bleibt erhalten.";
    }
    el("ueTausch").disabled = false;
  };
  el("ueTausch").onclick = async () => {
    const alt = el("ueAus").value;
    lauf++; beenden();
    von = nach(); store.set("ue.von", von);
    if (alt) el("ueEin").value = alt;
    el("ueAus").value = ""; el("ueStand").textContent = "";
    await richtung();
    uebersetze();
  };
  el("ueEin").oninput = () => { zeigeText(); clearTimeout(timer); timer = setTimeout(uebersetze, 500); };
  el("ueLeer").onclick = () => { el("ueEin").value = ""; uebersetze(); el("ueEin").focus(); };
  el("ueKopie").onclick = async () => {
    try { await navigator.clipboard.writeText(el("ueAus").value); toast("Kopiert"); }
    catch (e) { el("ueAus").select(); toast("Bitte von Hand kopieren"); }
  };
  el("ueWeg").onclick = async () => { lauf++; beenden(); await caches.delete(LAGER); el("ueAus").value = ""; knoepfe(); await richtung(); toast("Sprachpakete gelöscht"); };

  // WebAssembly mit SIMD (kleinstes Testmodul) und Entpacken im Browser: Chrome ab 91, Firefox ab 113, Safari ab 16.4
  const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  let geht = false;
  try { geht = typeof DecompressionStream === "function" && WebAssembly.validate(SIMD); } catch (e) {}
  if (geht) { richtung(); zeigeText(); }
  else {
    el("ueLade").hidden = false; el("ueLaden").hidden = true; el("ueEin").disabled = true;
    el("ueLadeText").textContent = "Dein Browser ist dafür zu alt. Der Übersetzer läuft in aktuellen Versionen von Chrome, Edge, Firefox und Safari.";
  }
})();
