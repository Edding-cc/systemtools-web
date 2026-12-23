/* Einmal-Nachricht: Verschlüsselung und Verbindung zum Server (api/einmal.php). ES5, gleiche Datei in server/www/assets und beiden Sammlungen.
   Benutzt von der Leseseite /e/ und den Apps apps/einmal/. Braucht vorher nacl-fast.min.js (TweetNaCl.js 1.0.3, unverändert).

   Link = https://edding.sytes.net/e/#GEHEIMNIS, 24 zufällige Bytes als base64url. Daraus entstehen im Browser:
     Kennung  = Hash("id" + Geheimnis), 16 Bytes: damit findet der Server die Nachricht, zurückrechnen kann er nicht
     Schlüssel = Hash("key" + Geheimnis + gestrecktes Passwort), 32 Bytes: verlässt den Browser nie
     Probe    = Hash("pw" + Geheimnis + gestrecktes Passwort): damit prüft der Server das Passwort vor dem Löschen
   Verschlüsselt wird mit secretbox (XSalsa20-Poly1305) in Stücken; die Nonce enthält Stücknummer und „letztes Stück“, darum fallen
   vertauschte und abgeschnittene Stücke auf. Der Schlüssel gilt nur für diese eine Nachricht.
   Klartext = 4 Bytes Kopflänge, Kopf als JSON {t: "text"|"datei", n: Dateiname}, Inhalt. */
var EINMAL = (function (w) {
  "use strict";
  var API = "/api/einmal.php", STUECK = 262144, RUNDEN = 3000;
  var E = { MAX_TEXT: 10000, MAX_DATEI: 10485760, VERSUCHE: 5 };

  E.ok = function () {
    var c = w.crypto || w.msCrypto;
    return !!(w.nacl && w.Uint8Array && w.FileReader && w.Blob && c && c.getRandomValues);
  };

  /* ---------- Bytes ---------- */
  function utf8(s) {
    var b = unescape(encodeURIComponent(s)), a = new Uint8Array(b.length), i;
    for (i = 0; i < b.length; i++) { a[i] = b.charCodeAt(i); }
    return a;
  }
  function text(a) {
    var s = "", i;
    for (i = 0; i < a.length; i += 4096) { s += String.fromCharCode.apply(null, Array.prototype.slice.call(a.subarray(i, i + 4096))); }
    return decodeURIComponent(escape(s));
  }
  function join() {
    var n = 0, i, a;
    for (i = 0; i < arguments.length; i++) { n += arguments[i].length; }
    a = new Uint8Array(n); n = 0;
    for (i = 0; i < arguments.length; i++) { a.set(arguments[i], n); n += arguments[i].length; }
    return a;
  }
  function hex(a) { var s = "", i; for (i = 0; i < a.length; i++) { s += (a[i] < 16 ? "0" : "") + a[i].toString(16); } return s; }
  function b64(a) {
    var s = "", i;
    for (i = 0; i < a.length; i++) { s += String.fromCharCode(a[i]); }
    return w.btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64(s) {
    var b = w.atob(s.replace(/-/g, "+").replace(/_/g, "/")), a = new Uint8Array(b.length), i;
    for (i = 0; i < b.length; i++) { a[i] = b.charCodeAt(i); }
    return a;
  }

  /* ---------- Schlüssel ---------- */
  function hash(name, a, b) { return w.nacl.hash(join(utf8("edding-einmal " + name + "\n"), a, b || new Uint8Array(0))); }
  /* PBKDF2-HMAC-SHA-512, ein Block, in Häppchen, damit alte Geräte bedienbar bleiben */
  function stretch(pw, salt, cb) {
    var k = utf8(pw.normalize ? pw.normalize("NFC") : pw), inn = new Uint8Array(192), out = new Uint8Array(192), i, n = 1, u, t;
    if (k.length > 128) { k = w.nacl.hash(k); }
    for (i = 0; i < 128; i++) { inn[i] = (k[i] || 0) ^ 0x36; out[i] = (k[i] || 0) ^ 0x5c; }
    function outer(h) { out.set(h, 128); return w.nacl.hash(out); }
    u = outer(w.nacl.hash(join(inn.subarray(0, 128), salt, new Uint8Array([0, 0, 0, 1]))));
    t = new Uint8Array(u);
    (function part() {
      var end = Math.min(RUNDEN, n + 250), j;
      for (; n < end; n++) { inn.set(u, 128); u = outer(w.nacl.hash(inn)); for (j = 0; j < 64; j++) { t[j] ^= u[j]; } }
      if (n < RUNDEN) { setTimeout(part, 0); } else { cb(t); }
    })();
  }
  /* cb({key, probe}); ohne Passwort ist die Probe leer */
  function keys(s, pw, cb) {
    if (!pw) { cb({ key: hash("key", s).subarray(0, 32), probe: "" }); return; }
    stretch(pw, s, function (p) { cb({ key: hash("key", s, p).subarray(0, 32), probe: hex(hash("pw", s, p).subarray(0, 32)) }); });
  }
  function nonce(i, last) { var n = new Uint8Array(24); n[0] = i & 255; n[1] = i >> 8 & 255; n[2] = i >> 16 & 255; n[3] = last ? 1 : 0; return n; }

  /* Stück für Stück; step(Anteil 0…1). seal: Klartext -> Bytes, sonst umgekehrt (null = verändert oder falscher Schlüssel) */
  function run(seal, data, key, step, cb) {
    var ein = STUECK + (seal ? 0 : 16), aus = STUECK + (seal ? 16 : 0), n = Math.max(1, Math.ceil(data.length / ein)), i = 0, off = 0;
    var res;
    if (!seal && data.length < n * 16) { cb(null); return; }
    res = new Uint8Array(data.length + (seal ? 16 : -16) * n);
    (function next() {
      var c = data.subarray(i * ein, (i + 1) * ein), x = seal ? w.nacl.secretbox(c, nonce(i, i === n - 1), key) : w.nacl.secretbox.open(c, nonce(i, i === n - 1), key);
      if (!x) { cb(null); return; }
      res.set(x, i * aus); i++;
      if (step) { step(i / n); }
      if (i < n) { setTimeout(next, 0); } else { cb(res); }
    })();
  }

  /* ---------- Server ---------- */
  function post(q, body, o, cb) {
    var x = new XMLHttpRequest(), line = utf8(JSON.stringify(q) + "\n");
    x.open("POST", API + (q.a === "neu" ? "?neu" : ""), true);
    x.responseType = "arraybuffer";
    x.setRequestHeader("Content-Type", "application/octet-stream");
    if (o.up && x.upload) { x.upload.onprogress = function (e) { if (e.lengthComputable) { o.up(e.loaded / e.total); } }; }
    if (o.down) { x.onprogress = function (e) { if (e.lengthComputable) { o.down(e.loaded / e.total); } }; }
    x.onload = function () {
      var r = null, a = x.response ? new Uint8Array(x.response) : new Uint8Array(0);
      if (x.status === 200 && o.raw) { cb(null, a); return; }
      try { r = JSON.parse(text(a)); } catch (e) {}
      if (x.status === 200 && r) { cb(null, r); return; }
      cb((r && r.error) || (x.status === 429 ? "Zu viele Anfragen, bitte kurz warten." : x.status === 413 ? "Die Nachricht ist zu groß." : "Der Server antwortet nicht wie erwartet."), r, x.status);
    };
    x.onerror = function () { cb("Der Server ist nicht erreichbar.", null, 0); };
    x.send((body ? join(line, body) : line).buffer);
  }

  /* Aus dem Link: Geheimnis oder null, wenn etwas fehlt */
  E.lesen = function (hash) {
    var m = /^#?([A-Za-z0-9_\-]{32})$/.exec(hash || "");
    return m ? unb64(m[1]) : null;
  };
  E.id = function (s) { return hex(hash("id", s).subarray(0, 16)); };

  /* o: {t: "text"|"datei", n: Dateiname, data: Uint8Array oder Text, pw, min, step(Anteil)}; cb(Fehler, {link, id, weg, bis}) */
  E.senden = function (o, cb) {
    var s = w.nacl.randomBytes(24), weg = hex(w.nacl.randomBytes(16)), id = E.id(s), data = typeof o.data === "string" ? utf8(o.data) : o.data;
    var kopf = utf8(JSON.stringify(o.t === "datei" ? { t: "datei", n: o.n } : { t: "text" })), len = new Uint8Array(4), step = o.step || function () {};
    len[0] = kopf.length & 255; len[1] = kopf.length >> 8 & 255;
    keys(s, o.pw, function (k) {
      run(true, join(len, kopf, data), k.key, function (p) { step(p / 2); }, function (box) {
        post({ a: "neu", id: id, min: o.min, weg: weg, pw: k.probe }, box, { up: function (p) { step(0.5 + p / 2); } }, function (err, r) {
          if (err) { cb(err); return; }
          cb(null, { link: E.basis() + "/e/#" + b64(s), id: id, weg: weg, bis: r.bis });
        });
      });
    });
  };
  /* Links zeigen immer auf die öffentliche Adresse, auch wenn die App im Heimnetz geöffnet ist */
  E.basis = function () {
    var h = w.location.hostname;
    return /^(192\.168\.|10\.|edding$)/.test(h) ? "https://edding.sytes.net" : w.location.protocol + "//" + w.location.host;
  };

  E.da = function (s, cb) { post({ a: "da", id: E.id(s) }, null, {}, cb); };
  /* Holt die Nachricht; der Server löscht sie dabei. cb(Fehler, {t, n, data} oder Stand, Status) */
  E.holen = function (s, pw, step, cb) {
    keys(s, pw, function (k) {
      post({ a: "holen", id: E.id(s), pw: k.probe }, null, { raw: true, down: function (p) { step(p / 2); } }, function (err, a, code) {
        if (err) { cb(err, a, code); return; }
        run(false, a, k.key, function (p) { step(0.5 + p / 2); }, function (d) {
          var n, kopf;
          try { n = d[0] | d[1] << 8; kopf = JSON.parse(text(d.subarray(4, 4 + n))); } catch (e) { cb("Die Nachricht ist beschädigt angekommen und lässt sich nicht entschlüsseln.", null, 0); return; }
          cb(null, { t: kopf.t, n: String(kopf.n || "Datei"), data: d.subarray(4 + n), text: kopf.t === "text" ? text(d.subarray(4 + n)) : "" });
        });
      });
    });
  };
  E.weg = function (id, weg, cb) { post({ a: "weg", id: id, weg: weg }, null, {}, cb); };
  E.stand = function (ids, cb) { post({ a: "stand", ids: ids }, null, {}, function (err, r) { cb(err, r && r.stand); }); };

  /* ---------- Anzeige ---------- */
  E.gross = function (b) { return b < 1024 ? b + " Byte" : b < 1048576 ? Math.round(b / 1024) + " KB" : (Math.round(b / 104857.6) / 10).toString().replace(".", ",") + " MB"; };
  function z(n) { return (n < 10 ? "0" : "") + n; }
  /* „heute um 14:05 Uhr“, „morgen um …“, sonst mit Datum */
  E.zeit = function (t) {
    var d = new Date(t * 1000), h = new Date(), tag = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(h.getFullYear(), h.getMonth(), h.getDate())) / 86400000);
    return (tag === 0 ? "heute" : tag === 1 ? "morgen" : tag === -1 ? "gestern" : "am " + d.getDate() + "." + (d.getMonth() + 1) + ".") + " um " + d.getHours() + ":" + z(d.getMinutes()) + " Uhr";
  };
  return E;
})(window);
