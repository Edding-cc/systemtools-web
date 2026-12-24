/* edding – Gemeinsame Listen (Einkauf und To-do per Link). Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/listen/listen.js). Braucht design.js, common.js ($) und
   assets/nacl-fast.min.js (TweetNaCl 1.0.3, unverändert).

   Listen ohne Konto über /api/liste.php. Name, Einträge und Häkchen verschlüsselt der Browser (nacl.secretbox). Die Adresse trägt alles
   hinter dem #, das schickt kein Browser mit:
     #KENNUNG.SCHLÜSSEL             Link zum Teilen, damit darf jeder eintragen, abhaken, ändern und Einträge löschen
     #KENNUNG.SCHLÜSSEL.VERWALTUNG  geheimer Link für den, der die Liste angelegt hat (wird sofort aus der Adresszeile genommen)
     #neu                           neue Liste; Aufgaben aus der To-do-Liste liegen dann in sessionStorage „li.import“

   Ohne Netz: Jede Änderung gilt sofort auf dem Gerät und steht in ops, bis der Server sie bestätigt hat.
     ops[Kennung] = {n: neu, b: Text geändert, h: Häkchen geändert, x: gelöscht}; die Werte selbst stehen in items.
   localStorage: „li.lists“ = bekannte Listen [{id, k, a, t, x}] (Schlüssel, Verwaltung, Name, Löschdatum),
     „li.d.KENNUNG“ = {rev, meta: {t, art}, items: [{i, v: {t, m, a, w, f}, h, r}], ops, sort}, im Klartext, damit es ohne Netz geht. */
(function (w, d) {
  "use strict";
  var API = "/api/liste.php", PUBLIC = "https://edding.sytes.net", MAX = 200, KEEP = 90, POLL = 3000;
  var server = !!(w.UI && w.UI.onServer && w.XMLHttpRequest), nacl = w.nacl;
  var box = $("#gl"), S = null, timer = 0, soon = 0, edit = "", panel = "", mem = {}, form = null;

  /* Abteilungen in der Reihenfolge eines üblichen Supermarkts, dazu Wortteile zum Erkennen */
  var ABT = [
    ["obst", "Obst & Gemüse", "obst gemüse apfel äpfel birne banane orange mandarine clementine zitrone limette traube beere erdbeere kirsche pfirsich nektarine pflaume zwetschge aprikose melone ananas mango kiwi avocado granatapfel feige tomate gurke paprika salat rucola spinat karotte möhre kartoffel zwiebel knoblauch lauch porree sellerie kohl kohlrabi brokkoli blumenkohl zucchini aubergine kürbis pilz champignon spargel radieschen rettich ingwer fenchel mais bohne petersilie schnittlauch basilikum kräuter rote_bete chili sprossen"],
    ["brot", "Brot & Backwaren", "brot brötchen semmel toast baguette ciabatta brezel breze croissant kuchen torte laugenstange knäckebrot zwieback wrap tortilla fladenbrot"],
    ["kuehl", "Kühlregal", "milch butter margarine käse gouda mozzarella parmesan feta quark joghurt sahne schmand crème_fraîche creme_fraiche frischkäse skyr kefir buttermilch pudding eier hefe tofu hummus schlagsahne ayran halloumi camembert emmentaler"],
    ["fleisch", "Fleisch & Fisch", "fleisch hack hackfleisch wurst würstchen schinken salami speck steak schnitzel hähnchen huhn pute rind schwein lamm filet kotelett bratwurst aufschnitt leberwurst fisch lachs forelle garnele krabben gulasch mortadella"],
    ["tk", "Tiefkühl", "tiefkühl tk pizza eis fischstäbchen pommes eiswürfel rahmspinat eiscreme"],
    ["vorrat", "Vorräte", "nudel spaghetti pasta penne reis mehl zucker salz pfeffer öl essig linsen konserve dose tomatenmark passata ketchup senf mayo mayonnaise soße sauce gewürz brühe suppe müsli haferflocken cornflakes marmelade konfitüre honig nutella aufstrich erdnussbutter backpulver vanillezucker grieß couscous bulgur kichererbsen oliven pesto sojasauce milchreis paniermehl speisestärke kokosmilch thunfisch erbsen rosinen kidneybohnen paprikapulver püree"],
    ["suess", "Süßes & Snacks", "schokolade praline keks gummibärchen bonbon chips flips nüsse mandeln erdnüsse salzstangen riegel popcorn kaugummi lakritz waffel cracker cookies marzipan lebkuchen"],
    ["trinken", "Getränke", "wasser saft cola limo limonade bier wein sekt kaffee kaffeebohne espresso tee eistee sprudel schorle energy sirup kakao likör wodka rum gin whisky hafermilch mandelmilch sojamilch fanta sprite radler glühwein"],
    ["drogerie", "Drogerie", "shampoo duschgel seife zahnpasta zahnbürste zahnseide deo creme sonnencreme rasierer windel tampon binde taschentuch taschentücher wattestäbchen pflaster haarspray lotion feuchttücher mundspülung kondome make-up spülung"],
    ["haushalt", "Haushalt", "klopapier toilettenpapier küchenrolle müllbeutel müllsack waschmittel weichspüler spülmittel spültabs spülmaschinentabs reiniger schwamm alufolie frischhaltefolie backpapier batterie kerze teelicht glühbirne serviette putzmittel gefrierbeutel lappen entkalker katzenfutter hundefutter katzenstreu tierfutter filtertüten kaffeefilter grillkohle"],
    ["sonst", "Sonstiges", ""]
  ];

  /* ---------- Hilfen ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function trim(s) { return String(s == null ? "" : s).replace(/^\s+|\s+$/g, ""); }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function q(sel) { return box.querySelector(sel); }
  function on(sel, fn) { var e = q(sel); if (e) { e.onclick = fn; } }
  function val(sel) { var e = q(sel); return e ? trim(e.value) : ""; }
  function err(msg) { var e = q("#glErr"); if (e) { e.textContent = msg || ""; } else if (msg) { toastMsg(msg); } }
  function toastMsg(m) { if (typeof toast === "function") { toast(m); } else { w.alert(m); } }
  function attr(e, name) { var t = e.target || e.srcElement; while (t && t !== box) { if (t.getAttribute && t.getAttribute(name) != null) { return t; } t = t.parentNode; } return null; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function count(o) { var n = 0, k; for (k in o) { if (has(o, k)) { n++; } } return n; }
  function post(a, params, cb) {
    var x = new XMLHttpRequest(), body = [], k;
    for (k in params) { if (has(params, k) && params[k] != null) { body.push(k + "=" + encodeURIComponent(params[k])); } }
    x.open("POST", API + "?a=" + a, true);
    x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    x.timeout = 12000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var data = null;
      try { data = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && data) { cb(null, data, 200); }
      else { cb((data && data.error) || (x.status === 429 ? "Zu viele Anfragen, bitte kurz warten." : x.status ? "Fehler " + x.status : "Server nicht erreichbar"), data, x.status); }
    };
    x.send(body.join("&"));
  }

  /* ---------- Verschlüsselung ---------- */
  function utf8(s) { var b = unescape(encodeURIComponent(s)), a = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) { a[i] = b.charCodeAt(i); } return a; }
  function bin(a) { var s = "", i; for (i = 0; i < a.length; i++) { s += String.fromCharCode(a[i]); } return s; }
  function rid(n) { return w.btoa(bin(nacl.randomBytes(n))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function boxKey(k) { return nacl.hash(utf8("liste:" + k)).subarray(0, 32); }
  /* Auf volle 64 Byte mit Leerzeichen aufgefüllt, damit die Länge wenig verrät; JSON.parse überliest sie. Häkchen sind ohnehin immer gleich lang. */
  function seal(obj, key) {
    var s = JSON.stringify(obj), n = nacl.randomBytes(24), fill = has(obj, "h") ? 0 : (64 - utf8(s).length % 64) % 64;
    while (fill--) { s += " "; }
    return w.btoa(bin(n) + bin(nacl.secretbox(utf8(s), n, key)));
  }
  function open(b64, key) {
    try {
      var s = w.atob(b64), a = new Uint8Array(s.length), i, m;
      for (i = 0; i < s.length; i++) { a[i] = s.charCodeAt(i); }
      m = nacl.secretbox.open(a.subarray(24), a.subarray(0, 24), key);
      return m ? JSON.parse(decodeURIComponent(escape(bin(m)))) : null;
    } catch (e) { return null; }
  }

  /* ---------- Speicher dieses Browsers ---------- */
  function get(k) { try { var v = w.localStorage.getItem(k); if (v != null) { return JSON.parse(v); } } catch (e) {} return has(mem, k) ? JSON.parse(mem[k]) : null; }
  function put(k, v) {
    if (v == null) { delete mem[k]; try { w.localStorage.removeItem(k); } catch (e) {} return; }
    v = JSON.stringify(v);
    try { w.localStorage.setItem(k, v); delete mem[k]; } catch (e2) { mem[k] = v; }
  }
  function lists() {
    var a = get("li.lists"), now = Date.now() / 1000, ok = [], i;
    a = Array.isArray(a) ? a : [];
    for (i = 0; i < a.length; i++) {
      if (!a[i] || !a[i].id || !a[i].k) { continue; }
      if (a[i].x && a[i].x < now) { put("li.d." + a[i].id, null); } else { ok.push(a[i]); }
    }
    if (ok.length !== a.length) { put("li.lists", ok.length ? ok : null); }
    return ok;
  }
  function known(id) { var a = lists(), i; for (i = 0; i < a.length; i++) { if (a[i].id === id) { return a[i]; } } return null; }
  function remember(p) {
    var a = lists(), i;
    for (i = 0; i < a.length; i++) { if (a[i].id === p.id) { if (JSON.stringify(a[i]) !== JSON.stringify(p)) { a[i] = p; put("li.lists", a); } return; } }
    a.unshift(p); put("li.lists", a);
  }
  function forget(id) { var a = lists().filter(function (o) { return o.id !== id; }); put("li.lists", a.length ? a : null); put("li.d." + id, null); }

  /* ---------- Abgleich mit dem Server ----------
     Z = {p: Listeneintrag, key, L: Daten, fly: gerade unterwegs, busy, off: ohne Verbindung} */
  function load(p) {
    var L = get("li.d." + p.id), o = known(p.id);
    if (o && o.k !== p.k) { L = null; }   // Link mit anderem Schlüssel: gespeicherten Stand nicht dafür nehmen
    if (!L || !Array.isArray(L.items) || !L.ops) { L = { rev: 0, meta: null, items: [], ops: {} }; }
    return { p: p, key: boxKey(p.k), L: L, fly: {}, busy: false, off: false };
  }
  function join(a, b) {
    var o = {}, k, f;
    for (k in a) { if (has(a, k)) { o[k] = a[k]; } }
    for (k in b) { if (has(b, k)) { f = o[k] || {}; o[k] = b[k].x || f.x ? { x: 1 } : { n: f.n || b[k].n, b: f.b || b[k].b, h: f.h || b[k].h }; } }
    return o;
  }
  function save(Z) { var L = Z.L; put("li.d." + Z.p.id, { rev: L.rev, meta: L.meta, items: L.items, ops: join(Z.fly, L.ops), sort: L.sort }); }
  function find(L, id) { for (var i = 0; i < L.items.length; i++) { if (L.items[i].i === id) { return L.items[i]; } } return null; }
  function mark(id, what) { var o = {}; o[id] = what; S.L.ops = join(S.L.ops, o); save(S); clearTimeout(soon); soon = setTimeout(function () { sync(S); }, 250); }
  function sync(Z, done) {
    var L = Z.L, k, f, it, o, ops = [], rest = {};
    if (Z.busy) { return; }
    Z.busy = true; Z.fly = {};
    for (k in L.ops) {
      if (!has(L.ops, k)) { continue; }
      f = L.ops[k]; it = find(L, k);
      if (ops.length >= MAX) { rest[k] = f; continue; }
      if (f.x) { ops.push({ i: k, x: 1 }); } else if (it) {
        o = { i: k }; if (f.n) { o.n = 1; }
        if (f.n || f.b) { o.b = seal(it.v, Z.key); }
        if (f.n || f.h) { o.h = seal({ h: it.h ? 1 : 0 }, Z.key); }
        ops.push(o);
      } else { continue; }
      Z.fly[k] = f;
    }
    L.ops = rest;
    post("stand", { id: Z.p.id, rev: L.rev, admin: Z.p.a, ops: ops.length ? JSON.stringify(ops) : null }, function (e, r, st) {
      var news, sent = ops.length;
      Z.busy = false; L = Z.L;
      if (Z !== S && S && S.p.id === Z.p.id) { return; }   // inzwischen selbst geöffnet, dort läuft der Abgleich weiter
      if (e && r && r.weg) { forget(Z.p.id); if (done) { done("weg"); } if (Z === S) { gone(e); } return; }
      if (e && st === 400 && sent) { Z.fly = {}; L.rev = 0; save(Z); toastMsg("Eine Änderung wurde nicht angenommen."); if (done) { done(e); } return; }
      if (e) { L.ops = join(Z.fly, L.ops); Z.fly = {}; news = !Z.off; Z.off = true; if (Z === S && news) { status(); } if (done) { done(e); } if (Z === S && !L.meta) { waiting(e); } return; }
      Z.fly = {}; news = !!r.ids; k = Z.off; Z.off = false;
      if (news && !merge(Z, r)) { if (Z === S) { gone("Diese Liste lässt sich mit dem Link nicht entschlüsseln. Bitte lass ihn dir noch einmal vollständig schicken."); } return; }
      if (r.voll) { L.rev = 0; toastMsg("Die Liste ist voll, " + plural(r.voll, "Änderung passte", "Änderungen passten") + " nicht mehr hinein."); } else { L.rev = r.rev; }
      if (news || sent) { save(Z); }
      if (done) { done(null); }
      if (Z === S) { if (news) { show(); } else if (k || sent) { status(); } if (r.voll || count(L.ops)) { sync(Z); } }
    });
  }
  function merge(Z, r) {
    var L = Z.L, meta = open(r.body, Z.key), neu = {}, alt = {}, list = [], i, x, o, v, h;
    if (!meta) { return false; }
    L.meta = { t: String(meta.t || "Liste"), art: meta.art === "todo" ? "todo" : "einkauf" };
    for (i = 0; i < L.items.length; i++) { alt[L.items[i].i] = L.items[i]; }
    for (i = 0; i < r.items.length; i++) {
      x = r.items[i]; o = L.ops[x.i] || {}; v = open(x.b, Z.key); h = open(x.h, Z.key);
      v = v && typeof v === "object" ? v : { t: "(nicht lesbar)" }; v.t = String(v.t || "");
      neu[x.i] = { i: x.i, v: o.b && alt[x.i] ? alt[x.i].v : v, h: o.h && alt[x.i] ? alt[x.i].h : h && h.h ? 1 : 0, r: x.r };
    }
    for (i = 0; i < r.ids.length; i++) {
      x = r.ids[i]; o = L.ops[x] || {};
      if (o.x) { delete alt[x]; continue; }
      if (neu[x] || alt[x]) { list.push(neu[x] || alt[x]); delete alt[x]; } else { r.rev = 0; }   // Lücke: beim nächsten Mal alles holen
    }
    for (i = 0; i < L.items.length; i++) { x = L.items[i]; if (alt[x.i] && L.ops[x.i] && L.ops[x.i].n) { list.push(x); } }
    L.items = list;
    if (Z.p.a && !r.admin) { delete Z.p.a; }
    Z.p.t = L.meta.t; Z.p.x = r.expires; remember(Z.p);
    return true;
  }

  /* ---------- Einträge ---------- */
  var words = null;
  function dept(t) {
    /* Der letzte Wortteil entscheidet (Apfelsaft = Getränke), bei gleichem Ende der längere (Milchreis vor Eis) */
    var s = " " + t.toLowerCase().replace(/[^a-zäöüßèéêî-]+/g, " ") + " ", best = "sonst", be = 0, bl = 0, i, j, a, p, e, n;
    if (!words) { words = []; for (i = 0; i < ABT.length; i++) { a = ABT[i][2].split(" "); for (j = 0; j < a.length; j++) { if (a[j]) { words.push([a[j].replace("_", " "), ABT[i][0]]); } } } }
    if (/ (tk |tiefkühl)/.test(s)) { return "tk"; }
    for (i = 0; i < words.length; i++) {
      n = words[i][0]; p = s.lastIndexOf(n);
      if (n.length < 4 && p > 0 && s.charAt(p - 1) !== " " && !/^(eis|tee|öl)$/.test(n)) { continue; }
      if (p < 0) { continue; }
      e = p + n.length;
      if (e > be || (e === be && n.length > bl)) { best = words[i][1]; be = e; bl = n.length; }
    }
    return best;
  }
  function abtName(id) { for (var i = 0; i < ABT.length; i++) { if (ABT[i][0] === id) { return ABT[i][1]; } } return ""; }
  function abtOf(v) { return abtName(v.a) ? v.a : dept(v.t); }
  var MENGE = /^((?:\d+(?:[.,\/]\d+)?|½)\s?(?:x|g|gr|gramm|kg|kilo|ml|cl|l|liter|stk|stück|pack|packung|packungen|pck|dose|dosen|flasche|flaschen|glas|gläser|kiste|kisten|kasten|kästen|beutel|tüte|tüten|bund|netz|becher|tafel|tafeln|rolle|rollen)?\.?)\s+(\S.*)$/i;
  function parseDay(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s), g = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(s), dt;
    if (!m && !g) { return ""; }
    dt = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(+g[3], +g[2] - 1, +g[1], 12);
    return dt.getDate() === +(m ? m[3] : g[1]) ? dt.getFullYear() + "-" + p2(dt.getMonth() + 1) + "-" + p2(dt.getDate()) : "";
  }
  function native(type) { var e = d.createElement("input"); e.setAttribute("type", type); return e.type === type; }
  function fDay(s) { return s.slice(8, 10) + "." + s.slice(5, 7) + "." + s.slice(0, 4); }
  function today() { var n = new Date(); return n.getFullYear() + "-" + p2(n.getMonth() + 1) + "-" + p2(n.getDate()); }
  /* Felder für einen Eintrag lesen; pre = "gN" (neu) oder "gE" (ändern) */
  function read(pre) {
    var v = { t: val("#" + pre + "T") }, e, m, f;
    if (!v.t) { return null; }
    if (S.L.meta.art === "einkauf") {
      v.m = val("#" + pre + "M"); e = q("#" + pre + "A"); if (e && e.value) { v.a = e.value; }
      if (!v.m && pre === "gN" && (m = MENGE.exec(v.t))) { v.m = trim(m[1]); v.t = m[2]; }
      if (!v.m) { delete v.m; }
    } else {
      e = q("#" + pre + "W"); if (e && e.getAttribute("aria-pressed") === "true") { v.w = 1; }
      f = val("#" + pre + "F");
      if (f) { v.f = parseDay(f); if (!v.f) { err("Das Datum bitte als TT.MM.JJJJ eingeben."); return false; } }
    }
    return v;
  }
  function add() {
    var v = read("gN"), L = S.L, i, it, id, e;
    if (v === false) { return; }
    if (!v) { q("#gNT").focus(); return; }
    err("");
    function clear() { q("#gNT").value = ""; e = q("#gNM"); if (e) { e.value = ""; } e = q("#gNF"); if (e) { e.value = ""; } e = q("#gNW"); if (e) { e.setAttribute("aria-pressed", "false"); } q("#gNT").focus(); }
    if (L.meta.art === "einkauf") {
      for (i = 0; i < L.items.length; i++) {
        it = L.items[i];
        if (it.v.t.toLowerCase() !== v.t.toLowerCase()) { continue; }
        if (!it.h && (!v.m || v.m === it.v.m)) { toastMsg("Steht schon auf der Liste"); clear(); return; }
        toastMsg(it.h ? "Wieder auf der Liste" : "Menge geändert");
        id = { h: it.h ? 1 : 0 };
        if (it.h ? (v.m || "") !== (it.v.m || "") : true) { if (v.m) { it.v.m = v.m; } else { delete it.v.m; } id.b = 1; }
        it.h = 0; mark(it.i, id); clear(); drawList(); return;
      }
    }
    if (L.items.length >= MAX) { err("Mehr als " + MAX + " Einträge passen nicht auf eine Liste. Lösch bitte erst etwas."); return; }
    it = { i: rid(9), v: v, h: 0, r: 0 }; L.items.push(it); mark(it.i, { n: 1 }); clear(); drawList();
  }
  function toggle(id) { var it = find(S.L, id); if (!it) { return; } it.h = it.h ? 0 : 1; it.r = S.L.rev + 1; mark(id, { h: 1 }); drawList(); }
  function remove(ids) {
    var i, o = {};
    for (i = 0; i < ids.length; i++) { o[ids[i]] = { x: 1 }; }
    S.L.items = S.L.items.filter(function (x) { return !o[x.i]; });
    S.L.ops = join(S.L.ops, o); save(S); sync(S); drawList();
  }

  /* ---------- Aussehen ---------- */
  var CSS = ".gl h2{font-size:21px;margin:12px 0 2px;text-transform:none!important;overflow-wrap:anywhere;word-wrap:break-word}.gl h3{font-size:16px;margin:0 0 8px}.gl p{margin:0 0 8px}.gl .muted{font-size:14px}" +
    ".gl .card{margin:0 0 12px}.gl .btn{min-height:44px}.gl .big{display:block;width:100%;min-height:52px;font-size:17px;margin:0 0 8px}" +
    ".gl .row{display:-ms-flexbox;display:flex;-ms-flex-wrap:wrap;flex-wrap:wrap;-ms-flex-align:center;align-items:center;margin:0 -4px}.gl .row>*{margin:0 4px 8px}" +
    ".gl input[type=text],.gl input[type=date],.gl select{display:block;width:100%;box-sizing:border-box;margin:0;padding:10px 12px;min-height:44px;font:inherit;font-size:16px;border-radius:12px;-webkit-appearance:none;appearance:none}.gl select{-webkit-appearance:menulist;appearance:auto}" +
    ".gl .fld{margin-top:12px}.gl .err{min-height:0;margin:8px 0 0;font-size:15px}.gl .err:empty{display:none}" +
    ".gl .new{display:-ms-flexbox;display:flex}.gl .new>*{margin:0 0 0 8px}.gl .new>:first-child{margin-left:0}.gl .new .t{-ms-flex:1 1 0px;flex:1 1 0;min-width:0}.gl .new .m{margin-left:8px;-ms-flex:0 0 84px;flex:0 0 84px;width:84px;min-width:0}.gl .new .btn{-ms-flex:none;flex:none;min-width:48px;padding:8px 0;font-size:22px;line-height:1}" +
    ".gl .new2{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;margin-top:8px}.gl .new2 label{margin:0 8px 0 14px;font-size:14px}.gl .new2 input{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;max-width:190px}" +
    ".gl .gt{min-height:44px;padding:8px 14px;border-radius:12px;font:inherit;font-size:15px;cursor:pointer}.gl .gt[aria-pressed=true]{font-weight:600}" +
    ".gl .art{display:-ms-flexbox;display:flex;margin:0 -4px}.gl .art .gt{-ms-flex:1 1 0px;flex:1 1 0;margin:0 4px}" +
    ".gl .stat{min-height:20px;margin:0 0 10px;font-size:14px}.gl .grp{font-size:13px;font-weight:700;margin:14px 0 2px}.gl .grp:first-child{margin-top:0}" +
    ".gl .it{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center}.gl .it .go{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;min-height:50px;padding:6px 0;border:0;background:none;color:inherit;font:inherit;font-size:17px;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}" +
    ".gl .bx{-ms-flex:none;flex:none;width:26px;height:26px;box-sizing:border-box;margin-right:12px;border-radius:8px;font-size:16px;font-weight:700;line-height:22px;text-align:center}" +
    ".gl .tx{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;overflow-wrap:anywhere;word-wrap:break-word;line-height:1.3}.gl .tx small{display:block;font-size:13px}.gl .mg{font-weight:600}.gl .it.h .t{text-decoration:line-through;opacity:.6}.gl .it.h small{display:none}" +
    ".gl .ed{-ms-flex:none;flex:none;width:44px;height:44px;padding:11px;border:0;background:none;color:inherit;opacity:.6;cursor:pointer}.gl .ed svg{display:block;width:22px;height:22px}.gl .form{padding:10px 0 14px}" +
    ".gl .imp{display:inline-block;font-size:12px;font-weight:700;padding:1px 8px;border-radius:999px;margin-right:6px}" +
    ".gl .qr{display:block;width:176px;height:176px;background:#fff;padding:6px;border-radius:8px;margin:0 0 8px;image-rendering:pixelated;-ms-interpolation-mode:nearest-neighbor}" +
    ".gl .li{display:-ms-flexbox;display:flex;-ms-flex-align:center;align-items:center;padding:8px 0}.gl .li .g{-ms-flex:1 1 0px;flex:1 1 0;min-width:0;overflow-wrap:anywhere;word-wrap:break-word}.gl .x{border:0;background:none;color:inherit;font-size:20px;line-height:1;width:44px;height:44px;padding:0;cursor:pointer}" +
    "html.d-metro .gl input,html.d-metro .gl select,html.d-metro .gl .gt,html.d-metro .gl .bx,html.d-metro .gl .imp,html.d-metro .gl .qr{border-radius:0}";
  function colors(c) {
    return ".gl.gl h2{color:" + c.tx + "}.gl input[type=text],.gl input[type=date],.gl select{background:" + c.sf2 + ";color:" + c.tx + ";border:1px solid " + c.bd + ";color-scheme:" + (c.dark ? "dark" : "light") + "}" +
      ".gl select option{background:" + c.sf + ";color:" + c.tx + "}.gl .fld,.gl .new2 label,.gl .grp,.gl .tx small,.gl .stat{color:" + c.mu + "}.gl .tx small.late,.gl .stat.off,.gl .err{color:" + c.err + "}" +
      ".gl .gt{background:" + c.sf2 + ";color:" + c.tx + ";border:1px solid " + c.bd + "}.gl .gt[aria-pressed=true]{background:" + c.ac + ";color:" + c.onac + ";border-color:" + c.ac + "}" +
      ".gl .bx{border:2px solid " + c.mu + "}.gl .it.h .bx{background:" + c.ac + ";border-color:" + c.ac + ";color:" + c.onac + "}.gl .imp{background:" + c.ac + ";color:" + c.onac + "}" +
      ".gl .it+.it,.gl .li,.gl .form{border-top:1px solid " + c.bd + "}.gl .li:first-child,.gl .form:first-child{border-top:0}";
  }
  (function () {
    var s = d.createElement("style");
    if (s.styleSheet) { s.styleSheet.cssText = CSS; } else { s.appendChild(d.createTextNode(CSS)); }
    d.getElementsByTagName("head")[0].appendChild(s);
    if (w.UI && w.UI.css) { w.UI.css(colors); }
    box.className = (box.className ? box.className + " " : "") + "gl";
  })();
  var PEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>';

  /* ---------- Übersicht ---------- */
  function stop() { clearInterval(timer); clearTimeout(soon); timer = 0; box.onclick = null; box.onkeydown = null; box.oninput = null; S = null; edit = panel = ""; form = null; }
  function home(msg) {
    var a, h, i, L, n;
    stop();
    h = '<p class="muted">Eine Einkaufs- oder To-do-Liste, die mehrere zusammen führen. Schick den Link herum, alle tragen ein und haken ab. Ohne Konto, verschlüsselt und auch ohne Empfang.</p>';
    if (msg) { h += '<div class="hint">' + esc(msg) + "</div>"; }
    if (!server) { box.innerHTML = h + '<div class="hint">Gemeinsame Listen gibt es nur auf dem edding-Server (edding.sytes.net).</div>'; return; }
    if (!nacl) { box.innerHTML = h + '<div class="hint">Die Verschlüsselung konnte nicht geladen werden. Bitte lade die Seite neu.</div>'; return; }
    h += '<button type="button" class="btn big" id="glNew">Neue Liste</button>';
    a = lists();
    if (a.length) {
      h += '<div class="card" style="margin-top:8px"><h3>Deine Listen</h3>';
      for (i = 0; i < a.length; i++) {
        L = get("li.d." + a[i].id) || { items: [], ops: {} }; n = L.items.filter(function (x) { return !x.h; }).length;
        h += '<div class="li"><span class="g"><a href="#' + esc(a[i].id + "." + a[i].k) + '">' + esc(a[i].t || "Liste") + '</a><br><span class="muted">' + n + " offen" + (count(L.ops || {}) ? " · noch nicht alles übertragen" : "") + "</span></span>" +
          '<button type="button" class="x" data-forget="' + esc(a[i].id) + '" title="Von diesem Gerät entfernen" aria-label="' + esc(a[i].t || "Liste") + ' von diesem Gerät entfernen">×</button></div>';
        if (count(L.ops || {})) { sync(load(a[i]), function (e) { if (!e || e === "weg") { again(); } }); }
      }
      h += '<p class="muted" style="margin:8px 0 0">Diese Übersicht gibt es nur in diesem Browser. Löschst du seine Daten, brauchst du den Link.</p></div>';
    }
    box.innerHTML = h;
    on("#glNew", function () { create([]); });
    box.onclick = function (e) { var t = attr(e, "data-forget"), p; if (t && (p = known(t.getAttribute("data-forget"))) && askForget(p)) { forget(p.id); home(); } };
  }
  function again() { if (!S && !form && q("#glNew")) { home(); } }
  function askForget(p) {
    var L = get("li.d." + p.id);
    return w.confirm("„" + (p.t || "Liste") + "“ von diesem Gerät entfernen? Für die anderen bleibt sie bestehen." + (p.a ? " Ohne den geheimen Link kannst du sie danach nicht mehr umbenennen oder löschen." : "") +
      (L && count(L.ops || {}) ? " Achtung: Änderungen von diesem Gerät sind noch nicht übertragen und gehen verloren." : ""));
  }

  /* ---------- Neue Liste ---------- */
  function create(imp) {
    stop(); w.scrollTo(0, 0);
    form = { art: imp.length ? "todo" : "einkauf" };
    box.innerHTML = '<div class="card"><h3>Neue Liste</h3>' + (imp.length ? "<p>" + plural(imp.length, "Aufgabe wird", "Aufgaben werden") + " übernommen. Deine eigene To-do-Liste bleibt, wie sie ist.</p>" : "") +
      '<label class="fld" for="glName" style="margin-top:0">Name</label><input type="text" id="glName" maxlength="60" autocomplete="off" placeholder="z. B. Wocheneinkauf">' +
      (imp.length ? "" : '<div class="fld">Art</div><div class="art" role="group" aria-label="Art der Liste"><button type="button" class="gt" data-art="einkauf" aria-pressed="true">Einkauf</button><button type="button" class="gt" data-art="todo" aria-pressed="false">To-do</button></div>') +
      '<p class="err" id="glErr" role="alert"></p></div><button type="button" class="btn big" id="glGo">Liste anlegen</button>' +
      '<p class="muted">Jeder mit dem Link darf eintragen, abhaken, ändern und Einträge löschen. Dein Browser verschlüsselt alles, der Schlüssel steckt nur im Link. Auf jedem Gerät, das die Liste öffnet, bleibt sie lesbar gespeichert, damit sie auch ohne Empfang geht. Gelöscht wird sie ' + KEEP + ' Tage nach der letzten Änderung.</p>' +
      '<button type="button" class="btn text" id="glBack">Abbrechen</button>';
    on("#glBack", function () { form = null; if (w.location.hash.length > 1) { w.location.hash = ""; } else { home(); } });
    box.onclick = function (e) {
      var t = attr(e, "data-art"), a, i; if (!t) { return; }
      form.art = t.getAttribute("data-art"); a = t.parentNode.children;
      for (i = 0; i < a.length; i++) { a[i].setAttribute("aria-pressed", a[i] === t ? "true" : "false"); }
    };
    box.oninput = function () { err(""); };
    box.onkeydown = function (e) { if (e.keyCode === 13 && (e.target || e.srcElement).id === "glName") { e.preventDefault(); go(); } };
    on("#glGo", go);
    function go() {
      var name = val("#glName"), p = { k: rid(16), a: rid(16) }, key, L, i, ops = [], f = form;
      if (!name) { err("Gib der Liste bitte einen Namen."); q("#glName").focus(); return; }
      if (q("#glGo").disabled) { return; }
      p.t = name; key = boxKey(p.k); L = { rev: 0, meta: { t: name, art: form.art }, items: [], ops: {} };
      for (i = 0; i < imp.length && i < MAX; i++) { L.items.push({ i: rid(9), v: imp[i].v, h: imp[i].h ? 1 : 0, r: 0 }); }
      for (i = 0; i < L.items.length; i++) { ops.push({ i: L.items[i].i, n: 1, b: seal(L.items[i].v, key), h: seal({ h: L.items[i].h }, key) }); }
      q("#glGo").disabled = true; err("");
      post("neu", { admin: p.a, body: seal(L.meta, key), ops: ops.length ? JSON.stringify(ops) : null }, function (e, r) {
        if (e) { if (form === f) { err(e === "Server nicht erreichbar" ? "Zum Anlegen brauchst du eine Verbindung zum Server." : e); q("#glGo").disabled = false; } return; }
        if (r.voll) { toastMsg(plural(r.voll, "Aufgabe passte", "Aufgaben passten") + " nicht mehr hinein"); }
        try { w.sessionStorage.removeItem("li.import"); } catch (x) {}
        p.id = r.id; remember(p); put("li.d." + p.id, L);
        if (form !== f) { return; }
        fresh = p.id; w.location.hash = p.id + "." + p.k;
      });
    }
    q("#glName").focus();
  }
  var fresh = "";

  /* ---------- Liste ansehen ---------- */
  function route() {
    var m = /^#([A-Za-z0-9]{12})\.([A-Za-z0-9_-]{22})(?:\.([A-Za-z0-9_-]{22}))?$/.exec(w.location.hash), p, imp = [];
    if (w.location.hash === "#neu" && server && nacl) {
      try { imp = JSON.parse(w.sessionStorage.getItem("li.import")) || []; } catch (e) {}
      create(Array.isArray(imp) ? imp.slice(0, MAX) : []); return;
    }
    if (!m || !server || !nacl) { home(w.location.hash.length > 1 && server ? "Der Link ist unvollständig. Bitte lass ihn dir noch einmal schicken." : ""); return; }
    p = known(m[1]); if (p && p.k !== m[2]) { p = null; }
    p = p || { id: m[1], k: m[2] };
    if (m[3]) {
      /* geheimen Teil merken und aus der Adresszeile nehmen, damit ihn niemand aus Versehen weiterschickt */
      p.a = m[3];
      if (w.history && w.history.replaceState) { w.history.replaceState(null, "", "#" + p.id + "." + p.k); }
    }
    stop(); S = load(p); if (m[3]) { S.L.rev = 0; }
    if (fresh === p.id) { panel = "teilen"; } fresh = "";
    w.scrollTo(0, 0);
    if (S.L.meta) { frame(); } else { box.innerHTML = '<p class="muted">Liste wird geladen …</p>'; }
    sync(S);
    timer = setInterval(function () { if (!d.hidden) { sync(S); } }, POLL);
  }
  function waiting(e) { box.innerHTML = '<div class="hint">' + esc(e) + '. Sobald es wieder geht, erscheint die Liste hier.</div><button type="button" class="btn text" data-do="home">Zur Übersicht</button>'; box.onclick = click; }
  function gone(msg) { var h = w.location.hash; stop(); if (w.history && w.history.replaceState && h) { w.history.replaceState(null, "", w.location.pathname + w.location.search); } home(msg); }
  function link(admin) {
    var h = w.location.hostname, local = /^(\d+\.){3}\d+$/.test(h) || h === "localhost";
    return (local ? PUBLIC : w.location.protocol + "//" + w.location.host) + w.location.pathname + "#" + S.p.id + "." + S.p.k + (admin ? "." + S.p.a : "");
  }
  /* nach Neuigkeiten vom Server: Kopf nur anfassen, wenn sich dort etwas geändert hat, damit eine angefangene Eingabe stehen bleibt */
  function show() {
    var e = q("h2");
    if (!e || !q("#gNT") || box.getAttribute("data-kopf") !== S.L.meta.art + "|" + !!S.p.a) { frame(); return; }
    if (e.textContent !== S.L.meta.t) { e.textContent = S.L.meta.t; }
    drawList(); foot();
  }
  function frame() {
    var L = S.L, ek = L.meta.art === "einkauf";
    box.setAttribute("data-kopf", L.meta.art + "|" + !!S.p.a);
    box.innerHTML = "<h2>" + esc(L.meta.t) + '</h2><p class="stat" id="glStat" role="status"></p><div class="card"><div class="new">' +
      '<input type="text" class="t" id="gNT" maxlength="300" autocomplete="off" enterkeyhint="done" placeholder="' + (ek ? "Was fehlt?" : "Neue Aufgabe") + '" aria-label="' + (ek ? "Neuer Eintrag" : "Neue Aufgabe") + '">' +
      (ek ? '<input type="text" class="m" id="gNM" maxlength="30" autocomplete="off" enterkeyhint="done" placeholder="Menge" aria-label="Menge">' : "") + '<button type="button" class="btn" data-do="add" aria-label="Hinzufügen">+</button></div>' +
      (ek ? "" : '<div class="new2"><button type="button" class="gt" id="gNW" data-do="flip" aria-pressed="false">Wichtig</button><label for="gNF">Fällig</label><input type="date" id="gNF" placeholder="TT.MM.JJJJ"></div>') +
      '<p class="err" id="glErr" role="alert"></p></div><div class="row"><button type="button" class="gt" data-do="teilen" aria-expanded="false">Teilen</button>' +
      (ek ? '<button type="button" class="gt" data-do="sort" aria-pressed="' + !!L.sort + '">Nach Abteilung</button>' : "") + '</div><div id="glPanel"></div><div class="card" id="glList"></div><div id="glDone"></div><div id="glFoot"></div>';
    edit = "";
    drawPanel(); drawList(); foot();
    box.onclick = click;
    box.oninput = function () { err(""); };
    box.onkeydown = function (e) {
      var id = (e.target || e.srcElement).id;
      if (e.keyCode === 13 && /^gN[TMF]$/.test(id)) { e.preventDefault(); add(); }
      else if (e.keyCode === 13 && /^gE[TMF]$/.test(id)) { e.preventDefault(); saveEdit(); }
      else if (e.keyCode === 27 && edit) { edit = ""; drawList(); }
    };
  }
  function status() {
    var e = q("#glStat"), n = count(S.L.ops) + count(S.fly), t;
    if (!e) { return; }
    t = S.off ? "Keine Verbindung zum Server. " + (n ? plural(n, "Änderung wartet", "Änderungen warten") + " auf diesem Gerät und " + (n === 1 ? "wird" : "werden") + " nachgetragen." : "Du kannst trotzdem weitermachen.") : plural(S.L.items.filter(function (x) { return !x.h; }).length, "Eintrag", "Einträge") + " offen";
    if (e.textContent !== t) { e.textContent = t; }
    e.className = "stat" + (S.off ? " off" : "");
  }
  function drawList() {
    var L = S.L, ek = L.meta.art === "einkauf", open = [], done = [], i, h = "", last = "", a, act = d.activeElement, key = act && act.getAttribute && q("#glList") && box.contains(act) && act.getAttribute("data-k");
    status();
    if (edit) { if (find(L, edit)) { return; } edit = ""; toastMsg("Der Eintrag wurde inzwischen gelöscht"); }   // beim Bearbeiten nichts neu zeichnen
    for (i = 0; i < L.items.length; i++) { a = { it: L.items[i], n: i }; if (a.it.h) { done.push(a); } else { if (ek && L.sort) { a.s = abtIndex(abtOf(a.it.v)); } open.push(a); } }
    open.sort(function (x, y) {
      if (ek) { return (x.s || 0) - (y.s || 0) || x.n - y.n; }
      return (y.it.v.w || 0) - (x.it.v.w || 0) || ((x.it.v.f || "9") < (y.it.v.f || "9") ? -1 : (x.it.v.f || "9") > (y.it.v.f || "9") ? 1 : x.n - y.n);
    });
    done.sort(function (x, y) { return (y.it.r || 0) - (x.it.r || 0) || x.n - y.n; });
    for (i = 0; i < open.length; i++) {
      if (ek && L.sort) { a = ABT[open[i].s][1]; if (a !== last) { h += '<div class="grp">' + esc(a) + "</div>"; last = a; } }
      h += row(open[i].it);
    }
    q("#glList").innerHTML = h || '<p class="muted" style="margin:0">' + (done.length ? "Alles erledigt!" : "Noch steht nichts auf der Liste.") + "</p>";
    h = "";
    if (done.length) {
      h = '<div class="card"><h3>Erledigt (' + done.length + ")</h3><div>";
      for (i = 0; i < done.length; i++) { h += row(done[i].it); }
      h += '</div><button type="button" class="btn text" data-do="leeren">Erledigte löschen</button></div>';
    }
    q("#glDone").innerHTML = h;
    if (key) { a = box.querySelectorAll("[data-k]"); for (i = 0; i < a.length; i++) { if (a[i].getAttribute("data-k") === key) { a[i].focus(); break; } } }
  }
  function abtIndex(id) { for (var i = 0; i < ABT.length; i++) { if (ABT[i][0] === id) { return i; } } return ABT.length - 1; }
  function row(it) {
    var v = it.v, sub = "";
    if (v.f) { sub = '<small class="' + (v.f < today() ? "late" : "") + '">fällig ' + (v.f === today() ? "heute" : fDay(v.f)) + "</small>"; }
    return '<div class="it' + (it.h ? " h" : "") + '" data-row="' + esc(it.i) + '"><button type="button" class="go" role="checkbox" aria-checked="' + !!it.h + '" data-tog="' + esc(it.i) + '" data-k="t' + esc(it.i) + '"><span class="bx" aria-hidden="true">' + (it.h ? "✓" : "") + '</span><span class="tx">' +
      (v.w ? '<span class="imp">wichtig</span>' : "") + '<span class="t">' + (v.m ? '<span class="mg">' + esc(v.m) + "</span> " : "") + esc(v.t) + "</span>" + sub + "</span></button>" +
      '<button type="button" class="ed" data-ed="' + esc(it.i) + '" data-k="e' + esc(it.i) + '" aria-label="' + esc(v.t) + ' ändern">' + PEN + "</button></div>";
  }
  function startEdit(id) {
    var it = find(S.L, id), v, h, i, r, a;
    if (edit) { edit = ""; drawList(); }
    if (!it) { return; }
    v = it.v;
    h = '<label class="fld" for="gET" style="margin-top:0">Text</label><input type="text" id="gET" maxlength="300" autocomplete="off" value="' + esc(v.t) + '">';
    if (S.L.meta.art === "einkauf") {
      h += '<label class="fld" for="gEM">Menge</label><input type="text" id="gEM" maxlength="30" autocomplete="off" value="' + esc(v.m) + '"><label class="fld" for="gEA">Abteilung</label><select id="gEA"><option value="">Automatisch (' + esc(abtName(dept(v.t))) + ")</option>";
      for (i = 0; i < ABT.length; i++) { h += '<option value="' + ABT[i][0] + '"' + (v.a === ABT[i][0] ? " selected" : "") + ">" + esc(ABT[i][1]) + "</option>"; }
      h += "</select>";
    } else {
      h += '<div class="new2"><button type="button" class="gt" id="gEW" data-do="flip" aria-pressed="' + !!v.w + '">Wichtig</button><label for="gEF">Fällig</label><input type="date" id="gEF" placeholder="TT.MM.JJJJ" value="' + (v.f ? native("date") ? v.f : fDay(v.f) : "") + '"></div>';
    }
    h += '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-do="saveedit">Speichern</button><button type="button" class="btn text" data-do="cancel">Abbrechen</button><button type="button" class="btn danger" data-do="del">Löschen</button></div>';
    a = box.querySelectorAll("[data-row]");
    for (i = 0; i < a.length; i++) { if (a[i].getAttribute("data-row") === id) { r = a[i]; } }
    if (!r) { return; }
    r.className = "form"; r.innerHTML = h; edit = id; q("#gET").focus();
  }
  function saveEdit() {
    var it = find(S.L, edit), v = read("gE"), id = edit;
    if (v === false) { toastMsg("Das Datum bitte als TT.MM.JJJJ eingeben"); return; }
    if (!v) { toastMsg("Der Text fehlt"); return; }
    edit = "";
    if (it && JSON.stringify(it.v) !== JSON.stringify(v)) { it.v = v; mark(id, { b: 1 }); }
    drawList();
  }
  function withQr(cb) {
    if (w.qrcode) { cb(); return; }
    var s = d.createElement("script"); s.src = "../../assets/qrcode.js"; s.onload = cb; d.getElementsByTagName("head")[0].appendChild(s);
  }
  function drawPanel() {
    var e = q("#glPanel"), b = q("[data-do=teilen]");
    b.setAttribute("aria-expanded", panel === "teilen" ? "true" : "false"); b.setAttribute("aria-pressed", panel === "teilen" ? "true" : "false");
    if (panel !== "teilen") { e.innerHTML = ""; return; }
    e.innerHTML = '<div class="card"><h3>Link zur Liste</h3><p class="muted">Wer ihn hat, sieht alles und darf alles eintragen, abhaken, ändern und löschen.</p><span id="glQr"></span><div class="row"><button type="button" class="btn" data-do="copy">Link kopieren</button>' +
      (w.navigator.share ? '<button type="button" class="btn tonal" data-do="share">Verschicken</button>' : "") + "</div></div>";
    withQr(function () { try { var c = w.qrcode(0, "M"), x = q("#glQr"); c.addData(link()); c.make(); if (x) { x.innerHTML = '<img class="qr" alt="QR-Code zur Liste" src="' + c.createDataURL(4, 2) + '">'; } } catch (y) {} });
  }
  function foot() {
    var x = S.p.x ? new Date(S.p.x * 1000) : null;
    q("#glFoot").innerHTML = (S.p.a ? '<div class="card"><h3>Verwalten</h3><p class="muted">Das kannst nur du, an diesem Gerät oder über den geheimen Link. Gib ihn nicht weiter.</p><div class="row"><button type="button" class="btn tonal" data-do="name">Umbenennen</button>' +
      '<button type="button" class="btn tonal" data-do="copyadmin">Geheimen Link kopieren</button><button type="button" class="btn danger" data-do="loeschen">Ganze Liste löschen</button></div></div>' : "") +
      (x ? '<p class="muted">Ändert niemand mehr etwas, wird die Liste am ' + p2(x.getDate()) + "." + p2(x.getMonth() + 1) + "." + x.getFullYear() + " automatisch gelöscht.</p>" : "") +
      '<div class="row"><button type="button" class="btn text" data-do="home">Zur Übersicht</button><button type="button" class="btn text" data-do="weg">Von diesem Gerät entfernen</button></div>';
  }
  function copyLink(u) {
    function done() { toastMsg("Link kopiert"); }
    function ask() { w.prompt("Link:", u); }
    if (w.navigator.clipboard) { w.navigator.clipboard.writeText(u).then(done, ask); } else { ask(); }
  }
  function click(e) {
    var t = attr(e, "data-tog"), a, n, Z = S;
    if (t) { toggle(t.getAttribute("data-tog")); return; }
    if ((t = attr(e, "data-ed"))) { startEdit(t.getAttribute("data-ed")); return; }
    t = attr(e, "data-do"); if (!t) { return; }
    a = t.getAttribute("data-do");
    if (a === "home") { w.location.hash = ""; }
    else if (a === "add") { add(); }
    else if (a === "flip") { t.setAttribute("aria-pressed", t.getAttribute("aria-pressed") === "true" ? "false" : "true"); }
    else if (a === "teilen") { panel = panel ? "" : "teilen"; drawPanel(); }
    else if (a === "sort") { S.L.sort = !S.L.sort; t.setAttribute("aria-pressed", S.L.sort ? "true" : "false"); save(S); drawList(); }
    else if (a === "saveedit") { saveEdit(); }
    else if (a === "cancel") { edit = ""; drawList(); }
    else if (a === "del") { n = edit; edit = ""; remove([n]); }
    else if (a === "leeren") {
      n = S.L.items.filter(function (x) { return x.h; }).map(function (x) { return x.i; });
      if (w.confirm(plural(n.length, "erledigten Eintrag", "erledigte Einträge") + " für alle löschen?")) { edit = ""; remove(n); }
    }
    else if (a === "copy") { copyLink(link()); }
    else if (a === "copyadmin") { copyLink(link(true)); }
    else if (a === "share") { w.navigator.share({ title: S.L.meta.t, url: link() })["catch"](function () {}); }
    else if (a === "weg") { if (askForget(S.p)) { n = S.p.id; stop(); forget(n); w.location.hash = ""; } }
    else if (a === "name") {
      n = trim(w.prompt("Name der Liste:", S.L.meta.t)).slice(0, 60);
      if (!n || n === S.L.meta.t) { return; }
      post("text", { id: S.p.id, admin: S.p.a, body: seal({ t: n, art: S.L.meta.art }, S.key) }, function (er) { if (er) { toastMsg(er); } else if (Z === S) { sync(S); } });
    } else if (a === "loeschen") {
      if (!w.confirm("Die ganze Liste endgültig löschen, für alle?")) { return; }
      post("loeschen", { id: S.p.id, admin: S.p.a }, function (er, r) { if (er && !(r && r.weg)) { toastMsg(er); return; } forget(Z.p.id); toastMsg("Liste gelöscht"); if (Z === S) { stop(); w.location.hash = ""; } });
    }
  }

  w.addEventListener("hashchange", route, false);
  w.addEventListener("online", function () { if (S) { sync(S); } }, false);
  w.addEventListener("focus", function () { if (S) { sync(S); } }, false);
  /* beim Weglegen des Handys sofort abschicken, beim Zurückkommen sofort nachsehen */
  d.addEventListener("visibilitychange", function () { if (S && (!d.hidden || count(S.L.ops))) { sync(S); } }, false);
  /* dieselbe Liste in einem zweiten Tab: dessen Stand übernehmen */
  w.addEventListener("storage", function (e) {
    var L;
    if (!S || S.busy || edit || e.key !== "li.d." + S.p.id || !e.newValue) { return; }
    L = get(e.key); if (L && L.meta && L.items && L.ops) { S.L = L; show(); }
  }, false);
  if (w.location.search.indexOf("test=1") >= 0) { w.__li = { dept: dept, seal: seal, open: open, state: function () { return S; } }; }
  route();
})(window, document);
