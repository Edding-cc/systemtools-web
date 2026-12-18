/* edding – Parkplatzchaos. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/parkplatz/parkplatz.js). Braucht common.js, einzel.js, rangliste.js.

   6×6-Parkplatz, Autos (2 Felder) und Transporter (3 Felder) fahren nur vor und zurück. Ziel: das rote Auto
   durch die Ausfahrt rechts bringen. Ein Zug = ein Fahrzeug beliebig weit verschieben.
   Modus „Level“: 60 feste Level in 4 Stufen, vorab erzeugt und vom Löser geprüft (Mindestzüge stehen dabei),
   der Fortschritt bleibt gespeichert. Modus „Zeitrennen“: 3 Minuten ab dem ersten Zug, Level aus einem eigenen
   Vorrat, die immer schwerer werden; jedes gelöste Level bringt 1 Punkt (Rangliste).
   Level-Kodierung: je Fahrzeug 2 Zeichen – Feld (0–35, Basis 36, links oben) + Art (a = Auto waagerecht,
   b = Transporter waagerecht, c = Auto senkrecht, d = Transporter senkrecht); das erste ist das rote Auto. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, N = 6, ROW = 2, RACE = 180;
  var TIERS = ["Leicht", "Mittel", "Schwer", "Profi"], PER = 15;
  /* 60 Level: [Kodierung, Mindestzüge] */
  var LEVELS = [
    ["da4abccclapctcwb",3],["ca0c2a9cecialbpcsc",4],["ca0c1a9abcecfcpc",4],["ca1c2a8c9afchcjapcwaya",5],["da0a3d4alaocraxa",5],["ca0c8c9cacbcjdlcmctcwb",5],
    ["ca0c7a9cecialaqcra",6],["ea3c4a7dacbckbocqbwaya",6],["ca4a7aacbcecicjdlaqaxb",6],["ea3c4aaagcickascua",7],["ea0d2a4aaagchckaratcva",7],["ca3a9aedfcgchcidsc",7],
    ["da2c3b9abcfcjarc",8],["ca1a6a8c9abdicjbrcya",8],["da4c5c7agchcjaqcraxb",8],["ea3c4aaagchcidkaqatcvaxa",9],["da0d1c3a8bbcfcgcidjcqcsctc",9],["ca2a6a8bbcfcgcidjarb",10],
    ["ca1a3d4aaagchcjbqasctcwa",10],["ca2a4a6a8bbcgcidkapasawa",10],["da0c1a3a5d8aacfcjcmarcya",11],["ea1a4c5c6d7cgchcjbrcsava",11],["da4a6c9caahcickdlatc",11],["ca0a2b7aacecfdhcidpcqcxb",12],
    ["ca1c2a4a9becidlcncpava",12],["ca2a5d8aacecfcmaqasawaya",12],["ca0c2a4c8cbdjcmcqaxb",13],["ea2c3abdddgckaqcsaua",13],["da2c3d4a6aacjclbqatcva",14],["ca2a7bacbceciaocpcqasawa",14],
    ["ca0c1c2a4a8c9cacicjalarauawb",15],["da2c4abdgciakapcqasaxb",15],["ea1c3aadbddckaocrcvaya",16],["ca0c1a3c4c8cbcfcgckdua",16],["ea1a3a6c7c8aaahcjcldocsava",16],["da2b9caagdhcjbqcuaxa",17],
    ["da0a2b6a8bbcccgcncqcraxb",17],["ca0c1c2a4a9daaecgchcsctcuawa",17],["ea0c1a3c4d5cccdckclcsa",18],["ca0c3b7a9cecicjclaqascvb",18],["ca0c2a4cbcecfcgdiapcqatcwb",19],["da0c1c2a4a9abdgcibqcrbya",19],
    ["da1c2a4c6cfcgdhckdrcya",20],["fa0c1a3c8caahciamcoaqatcub",20],["ea1a3a6a8aacbdcddckclcsauawb",21],["da2c3a6d9cbcgcjaldqcscua",22],["da0c1c2a4a8aaccdfcmaqcratcua",22],["ea1c3aadcdddkaqcrcuaya",23],
    ["ea0a2c7c9bccgchcjalcscva",23],["ca1c4a8aaaechcialcmcocpatcwa",24],["ea0a2c5c7chcibldocqcsaya",25],["fa0d1a3c7caaechciapbtcua",25],["ea1a7c9abdgcicjckaqcrcsaua",26],["ca0b3a5c7aechciclaqasc",26],
    ["ca0b3a8bbcecfcicmaqascua",27],["ea0d1a3c4a7aaddchckaqcrbuaya",28],["ca2b7aacecfcicjcmaqcratcua",32],["ca8c9daagchciaocpbsctcvb",34],["fa0c1c2a4c5c8dhcialcocsawaya",35],["ca0c1b7bbdfcgciakcrcsava",45]
  ];
  /* Vorrat fürs Zeitrennen (3–20 Züge) */
  var RACEPOOL = [
    ["ca0c9agckaoaqasaya",3],["ea0c4a7a9agchcocpcya",3],["ea4a8aaahcjclasa",3],["da6c7a9caagcickapc",3],["ca0c8afcicpcqaxa",3],["da0c1c3a8aaacdfcjcmarava",3],
    ["ea0d1c5c8aacdchclcmdpc",3],["ea0c1c2c3cacbcccdckbocpbsaya",3],["ca0b4a6a9abcfcidwaya",3],["ca0b6becpasaubxb",3],["da0d4a8abcickclapcsa",3],["ea0c4a9abcdcickbncqcrcuaya",3],
    ["ca1c3aecfciamaqa",4],["ca0c2c9cbcecjcla",4],["da4aaacchcoaratcwa",4],["ca1a3caaecfdocpa",4],["ea3c4a7dbcmapcsa",4],["fa0c2c3b7c9abcccjdmaocsaya",4],
    ["da8bfcgcjapasawa",4],["da8abcfcicjaraxb",4],["ca0a3a6b9caaecialbrcscua",4],["da0a3badhcicjaxa",4],["ca2a9afcgchcicjcvb",4],["ca8c9afcjapcraxb",4],
    ["ea1d2a4a8bbccckdlbrcsc",5],["da0c1c8aacbdsaya",5],["ca0c2a8cgchckdoc",5],["ca0c4a8abcecialbobscwa",5],["ea3a8bcdgchcscub",5],["ea1d4d5d6clcmapc",5],
    ["da3a6bccfcgchdpcya",5],["da1c2b6c8aacickclbva",5],["ca1c2b8c9bhcjalaocsavb",5],["ea0a3a6a9abcgciaparauaya",5],["da0c4a8bccgchckaqasava",5],["ca4a8bbceciamaqavb",5],
    ["da3c4a7abcfcibmaocqawaya",6],["da1b6b9caagchcidjdkarawb",6],["ca1c2b8aacbcjalbobuawaya",6],["da0d2a4a7a9afcgdhcqcxa",6],["ca0a2a6b9ceciclapcqcxb",6],["ca1c8aacfcidjamapbva",6],
    ["ca2b7aacbceclbqa",6],["da0a2a4d6a8ahcjckbra",6],["da0c1c3bccgchckaocqcraya",6],["da4c6dbcgcjdkancqbya",6],["ca3a8c9caahcidjdkbsaya",6],["da2a6c9abdfcibpcrb",6],
    ["ca0c1c5d8c9cocpcwaya",7],["ca3d4aacbcjclawa",7],["ea2a5d7aadccdclcpcwb",7],["da1c3a9cbckclbrava",7],["ea3c4aaaccgchctcuawb",7],["ea2c3aaccddclcsawa",7],
    ["ea0d2c3baadcgchcicpctc",7],["ca5d6a8cacjckama",7],["ca1a4c6abcgcickaqasauawaya",7],["ca1c8c9dbcgcicpcraxa",7],["da3a9caagchcjaparavaxb",7],["ea0c2c3a7cadcchcjaocpcrawb",7],
    ["ca2b7a9afcgchcparava",8],["da3a5c7bacfchdicjamcqawaya",8],["ca1a4c6a8aecfcgdhciapatcvaxa",8],["ca2a8c9agchciakcra",8],["ea1a3c4a6caaddgchckdtc",8],["ca2a8caagchckcsavaya",8],
    ["ca0c1c2a4a8c9caakbparawa",8],["ca4d8abcecmarcya",8],["da0c5c8aacfchcidrcsavaya",8],["ea1a6c7cgdjaldya",8],["ea0c3aadhdldqcya",8],["da0c1a4afcgchckcravbya",8],
    ["fa3c4a8cbcickamarcsa",9],["ca0a3a6b9cbcecjclbocqavaxb",9],["ca7badhcibocqasawb",9],["ca2a4a8aaaedfcgchcjcocrcva",9],["ca0c1c2a4aaaedgchciaoctc",9],["da4d5c9chckclarcya",9],
    ["da0d2b9cbcgciakaparbuaxb",9],["da2c3a6a9dacmcocpcxb",9],["ea2a4c8agchclcpasawa",9],["da2c4a9abcfcicjamapcrc",9],["da2a4a8aaafcgchciaocqatcvaxa",9],["da2c3c4aacbciaparbub",9],
    ["da0c2c3a9accfdgcpcscwa",10],["da2c6d9afcgchcoasc",10],["fa0c1a3c8caacdhckamctcwa",10],["ea2b5d6a8adcgclcsa",10],["ca2d3baafdgchcocpctcwa",10],["da0d1c2a4a9abcfcgcndscwa",10],
    ["da4d7a9chcjaqcraxa",10],["ea3c4aaaccgchcjbratc",10],["ea0c4c5dccdcgckclcsaya",10],["ca4a7aadbciancocparaxa",10],["ca0c1a3a7a9dachcmdqawa",10],["ea7badialcocsawaya",10],
    ["ea1a4c7abcdcgdkdpcxa",11],["ea2a4d8abclcmasavaya",11],["da2a4a9caaccgdhcjbqatcxa",11],["ca1c2a4c8cidjclaqasavaya",11],["da2a4d9cbckdpcrcya",11],["ca1c4a8aaaechciclcpawaya",11],
    ["ca1c2a4a8aaaecfcgchcoctcwb",11],["da1a5c8aacfdhckcsawa",11],["ea2c3c4a6cbcgcicjalctc",11],["ea1c2c4a9addgcncqbva",11],["ca0c1a3a7aaafcgchciascva",11],["da1c2a4a6c8aaagchcjaocratcxa",11],
    ["da1c2a4a8aaaccgchcjbocratcxa",12],["ea2c3c4a6aacbcccddrctcva",12],["ca0c2a4c5c7bfcgchciarcsauaya",12],["da2c3a9dmapcratcwb",12],["da0a3caaccfcgchcocpbtcvb",12],["ea0c1a3a5d7c8agclcsawaya",12],
    ["da1c2a4a6c9caagdhckaocqatcxa",12],["ca1a4a8abcecgciancocpara",12],["ca2c3a5dfcicmaparbwaya",12],["da0c1a3b7bacbcccjdndqbwb",12],["da2a4d6a9dbcccmaocqavb",12],["ca0b3d6bacbcickbqasctcuawa",12],
    ["ea0a2a4d5c7c8aidjalcsawb",13],["da2a5c8aadfchciaocrcsavaya",13],["da0d1c2a4aacbciakamcncobvaxa",13],["ca0c2a4a8caahcjckaqbtcuaxa",13],["da2a4a6c9daagchciakdratcxa",13],["ca2a7bbdfcgcibocparbwaya",13],
    ["da2c3c4a6aacbccdfcjcmcncqcua",13],["da2c3a6a9daccdjcmaqatc",13],["da1c3a8aacbcfcjckcrbvaxa",13],["da1a3a5d9cackclcsaxb",13],["ea0a3a5d6c8bgclcpcsawaya",13],["ca1a4a8c9bgchcicjckaratcvaxa",13],
    ["ca0c1c3b8aaaeciclcmcpa",14],["da1c2a4a9abdgciakaocpbsaxb",14],["ca2c9cecgdiapcqa",14],["ca0a2b5c6a9cacidjckamawa",14],["da1a3a5c7a9ccckclarcsaub",14],["ca0b3c8caagchcicqbtc",14],
    ["da1c2c3a5c9cjalcmaqcsaxa",14],["ea0c1a3c4a7aaaddgcicqcraua",14],["ca0a3a5c6aacfdibocsavb",14],["da3c4aaafcgchcicjaqcratc",14],["da1a3a5d9ckclcocsavaxb",14],["ca6badbciakaocparawb",14],
    ["da1c2a4a9caajclbratcvaxa",15],["da0a2c9abccdgcjbpcrcsa",15],["ca0c1a3a5d8becmaoaqascva",15],["ca2a7bbcecfciamaocpbscva",15],["ca0c9bfchdibpcraxa",15],["da0a2b5d8acdgclcqcsauaya",15],
    ["ca1c2a4c8c9cbcickclaravaxb",15],["ca1a3d4a8caagchcicjbqatcuaxa",15],["ea6a8aadccjckaocrcsava",15],["da3cacbcfcicjancpcra",15],["ca0b3a6a8c9aicjalandqaubxa",15],["ea1d6cadiblcqcxa",15],
    ["da0c3c5dacfckcmapcrawaya",16],["ca1b4c5c8cgchcickapawa",16],["ea0a3c6c7aadhciakcpcwaya",16],["ca1c2a4c5c9cecgchclcwa",16],["da1b4a7bbdjalapcqasawaya",16],["ca0c1a3c5c8cgcicjbpcqasawaya",16],
    ["ca1b4c5c8cicjckamarcscva",16],["ca0c2a7a9dacecjcqcraxa",16],["ea0c2c4a9abccddcgcldscub",16],["ea0a2a4d6a8abcdckclcmaoavaxa",16],["ca0a2a8dbclapbsctcwa",16],["da0c2a4d9cbckclcmasavaxa",16],
    ["da2c3b6a9cgchdjckaocqbvaxb",17],["da0a2c6c9caagciancoaqbubxa",17],["ca0c1a3a5c7bacecfdmapatcvaxa",17],["ca3b6b9cacbcecicmcqatcvb",17],["ca1a3a6aadbdiakaocparavaxa",17],["ea2c4a7cacbdjbmcparcya",17],
    ["fa0a2a4c6c8abdecialcsawaya",17],["da0a2b5c6d7aacjckamarctcua",17],["ca0c1a3c8daahcjclaqasctcva",17],["ea0c1a3c4d5ddciclcsaxa",17],["da1c2c3a6c9cbcgcjalcscwa",17],["ca1c2a4cbcecfcgdidqctcxa",17],
    ["ca0c1c2c3a9cecmcncpbuaxa",18],["ea1a3c6c7caagchcjapasctcuawa",18],["ea0c1b4a8abdccdcgckarcsava",18],["ca1c3a8aacbcecfcicmcncrcva",18],["ca3c8dacbcfcicjcmcqava",18],["daadbccdjbncqcrauaya",18],
    ["ca1c3a8aacbcedfcmcncocrc",18],["ca3c4a6aadhdiakaocparawaya",18],["ea0d1a3c4a7adcgcickandqcscua",18],["ca2c3cecfcgdhdjcocqaxa",18],["da0a2a4d6a9cbccdkclcmavaxa",18],["ca0a2a4c9cidjbmapcratcxa",18],
    ["ea0c2c4a7cacbcccjalancobrcub",19],["da0c1c2a4a9accfcjcmaqascuawa",19],["ca2d3d4abcjcmcncqa",19],["ea1d2c3c4a6cgchciakcrcsctcva",19],["ca1a8d9abcfcmapbtcvb",19],["ca0c1c3a5c8d9cialcmcoctcwa",19],
    ["ca1a3c4a8cbcgciakancocqavaxa",19],["ea0c3c4a7cbdccgcjbqcrcuaya",19],["ca0c2a4cecfdgdobxb",19],["fa0c3c4a7d8chcmcpbtcvaxa",19],["ca3a8d9abcfcmaocqascvb",19],["da0c1b4c7agchcjckarcsava",19],
    ["ca1c2a4c8cbciakclancocrcva",20],["ea1a7c8aadbcicjckancqcraua",20],["da1c2a4c5c6d9cgdhckaocrcya",20],["ca3d4aaaicjalancqcrauaya",20],["ca0a6b9cacechdiamcocqaya",20],["ea2c7c9accgcobsc",20],
    ["da0a2b5c6a8bgchcicjalcqcsaxb",20],["da0c3c4aadfcibqcrauaxa",20],["ea0a2c7c9agchcialcocsavbya",20],["ea0a2c5d6c7cacjclcmaocsavbya",20],["da2c3b9caagciakancparavaxa",20],["ca2d3c4aacbcicjcmcqa",20]
  ];
  var RED = "#e53935";
  var COLORS = ["#1e88e5", "#43a047", "#fdd835", "#8e24aa", "#fb8c00", "#00acc1", "#ec407a", "#8d6e63", "#7cb342", "#3949ab", "#b0bec5", "#26a69a", "#f06292", "#ffb300"];
  var box = $("#ppBoard"), G = E.canvas(box, 440, 1, function () { draw(); });
  var ctx = G.ctx;
  var mode = store.get("pp.mode", 0) === 1 ? 1 : 0, st, run = E.loop(step), timer = 0, drag = null;

  /* ---------- Level lesen ---------- */
  function parse(code) {
    var V = [], k, cell, t;
    for (k = 0; k < code.length; k += 2) {
      cell = parseInt(code.charAt(k), 36); t = "abcd".indexOf(code.charAt(k + 1));
      var h = t < 2, len = t % 2 ? 3 : 2, r = Math.floor(cell / N), c = cell % N;
      V.push({ h: h, len: len, fix: h ? r : c, pos: h ? c : r, face: V.length === 0 ? 1 : ((cell * 7 + V.length * 3) % 5 < 2 ? -1 : 1) });
    }
    return V;
  }
  function levelData(i) { return { code: LEVELS[i][0], min: LEVELS[i][1] }; }

  /* ---------- Spielregeln ---------- */
  function grid(V, pos) {
    var g = [], k, v, j;
    for (k = 0; k < N * N; k++) { g.push(-1); }
    for (v = 0; v < V.length; v++) {
      for (j = 0; j < V[v].len; j++) { g[V[v].h ? V[v].fix * N + pos[v] + j : (pos[v] + j) * N + V[v].fix] = v; }
    }
    return g;
  }
  function cellAt(veh, p) { return veh.h ? veh.fix * N + p : p * N + veh.fix; }
  function range(V, pos, v) {
    var g = grid(V, pos), veh = V[v], lo = pos[v], hi = pos[v];
    while (lo > 0 && g[cellAt(veh, lo - 1)] < 0) { lo--; }
    while (hi + veh.len < N && g[cellAt(veh, hi + veh.len)] < 0) { hi++; }
    return [lo, hi];
  }
  function won(pos) { return pos[0] === N - 2; }
  /* Löser: Breitensuche bis zum ersten Zustand, in dem das rote Auto an der Ausfahrt steht */
  function solve(V, start, limit) {
    var key = function (p) { return String.fromCharCode.apply(null, p); };
    var states = [start.slice()], par = [-1], mv = [null], seen = {}, i, v, dir, p, np, cell, g, t, k;
    seen[key(start)] = 1;
    if (won(start)) { return []; }
    for (i = 0; i < states.length; i++) {
      if (states.length > limit) { return null; }
      g = grid(V, states[i]);
      for (v = 0; v < V.length; v++) {
        for (dir = -1; dir <= 1; dir += 2) {
          p = states[i][v];
          for (;;) {
            np = p + dir;
            if (np < 0 || np + V[v].len > N) { break; }
            cell = cellAt(V[v], dir < 0 ? np : np + V[v].len - 1);
            if (g[cell] >= 0) { break; }
            p = np;
            t = states[i].slice(); t[v] = p; k = key(t);
            if (seen[k]) { continue; }
            seen[k] = 1; states.push(t); par.push(i); mv.push([v, p]);
            if (won(t)) {
              var path = [], j = states.length - 1;
              while (j > 0) { path.unshift(mv[j]); j = par[j]; }
              return path;
            }
          }
        }
      }
    }
    return null;
  }

  /* ---------- Ablauf ---------- */
  function raceCode(n) {
    /* Zielschwierigkeit steigt mit jedem gelösten Level, aus dem Vorrat ein zufälliges in der Nähe */
    var want = Math.min(RACEPOOL[RACEPOOL.length - 1][1], 2 + n * 1.2), c = [], k;
    for (k = 0; k < RACEPOOL.length; k++) { if (Math.abs(RACEPOOL[k][1] - want) <= 1.5) { c.push(RACEPOOL[k]); } }
    if (!c.length) { c = RACEPOOL; }
    var pick = c[Math.floor(Math.random() * c.length)];
    return { code: pick[0], min: pick[1] };
  }
  function startLevel() {
    var L = mode === 0 ? levelData(st.level - 1) : raceCode(st.score);
    st.V = parse(L.code); st.min = L.min;
    st.pos = []; for (var k = 0; k < st.V.length; k++) { st.pos.push(st.V[k].pos); }
    st.start = st.pos.slice(); st.hist = []; st.moves = 0; st.hint = null; st.plan = null; st.solved = false; st.exit = null; st.snap = null;
    drag = null; hud(); draw();
  }
  function newGame() {
    timerStop();
    var lv = Math.max(1, Math.min(LEVELS.length, store.get("pp.level", 1)));
    st = { level: lv, score: 0, left: RACE, over: false, started: false, t: 0 };
    startLevel();
    msg(mode === 0 ? tierMsg() : "Die Zeit läuft ab dem ersten Zug");
    var bs = $("#ppMode").getElementsByTagName("button"), k;
    for (k = 0; k < bs.length; k++) { bs[k].setAttribute("aria-pressed", +bs[k].getAttribute("data-m") === mode ? "true" : "false"); }
    $("#ppNew").textContent = mode === 0 ? "Level wählen" : "Neues Rennen";
  }
  function tierMsg() { return "Stufe " + TIERS[Math.floor((st.level - 1) / PER)] + " – schaffst du es in " + st.min + " Zügen?"; }
  function bestMoves() { return store.get("pp.bm", {}); }
  function hud() {
    var bm = bestMoves()[st.level];
    $("#ppA").textContent = mode === 0 ? st.level : st.score;
    $("#ppAL").textContent = mode === 0 ? "Level" : "Punkte";
    $("#ppB").textContent = mode === 0 ? st.moves : fmtDur(Math.max(0, st.left) * 1000);
    $("#ppBL").textContent = mode === 0 ? "Züge (mind. " + st.min + ")" : "Zeit";
    $("#ppC").textContent = mode === 0 ? (bm ? bm : "–") : store.get("pp.best", 0);
    $("#ppCL").textContent = mode === 0 ? "Bestwert" : "Rekord";
    $("#ppUndo").disabled = !st.hist.length || st.over || st.solved;
  }
  function msg(t) { $("#ppMsg").textContent = t; }

  function timerStop() { if (timer) { clearInterval(timer); timer = 0; } }
  function timerStart() {
    if (timer || mode !== 1) { return; }
    var last = +new Date();
    timer = setInterval(function () {
      var now = +new Date();
      st.left -= (now - last) / 1000; last = now;
      if (st.left <= 0) { st.left = 0; raceOver(); }
      hud();
    }, 250);
  }
  function raceOver() {
    timerStop(); st.over = true; st.t = 0; drag = null; st.hint = null;
    var rec = E.finish({ key: "pp.best", score: st.score, board: "parkplatz", game: "Parkplatzchaos", variant: "Zeitrennen 3 Minuten" });
    if (w.SND) { SND.play(rec && st.score > 0 ? "sieg" : "aus"); }
    msg("Zeit um – " + E.pts(st.score) + (rec && st.score > 0 ? " (Rekord)" : ""));
    hud(); draw(); run();
  }

  /* ---------- Züge ---------- */
  function commit(v, p) {
    if (p === st.pos[v]) { return; }
    if (st.plan && st.plan.length && st.plan[0][0] === v && st.plan[0][1] === p) { st.plan.shift(); } else { st.plan = null; }
    st.hist.push([v, st.pos[v]]);
    st.pos[v] = p; st.moves++; st.hint = null;
    if (w.SND) { SND.play("stein"); }
    if (mode === 1 && !st.started) { st.started = true; timerStart(); msg(""); }
    if (won(st.pos)) { solvedLevel(); }
    hud(); draw();
  }
  function solvedLevel() {
    st.solved = true; st.exit = { t: 0 };
    if (w.SND) { SND.play("bonus", { delay: .15 }); }
    if (mode === 0) {
      var bm = bestMoves(), lv = st.level;
      if (!bm[lv] || st.moves < bm[lv]) { bm[lv] = st.moves; store.set("pp.bm", bm); }
      if (lv + 1 > store.get("pp.max", 1)) { store.set("pp.max", Math.min(LEVELS.length, lv + 1)); }
      msg("Level " + lv + " geschafft in " + st.moves + (st.moves === 1 ? " Zug" : " Zügen") + (st.moves <= st.min ? " – perfekt!" : " (mind. " + st.min + ")"));
    } else {
      st.score++;
      msg("+1 Punkt");
    }
    hud(); run();
  }
  function afterExit() {
    if (st.over) { return; }
    if (mode === 0) {
      if (st.level >= LEVELS.length) {
        msg("Alle Level geschafft!");
        st.exit = null; draw(); openPick(); return;
      }
      st.level++; store.set("pp.level", st.level); startLevel(); msg(tierMsg());
    } else { startLevel(); }
  }
  function undo() {
    if (!st.hist.length || st.over || st.solved) { return; }
    var m = st.hist.pop();
    st.pos[m[0]] = m[1];
    st.moves = Math.max(0, st.moves - 1); st.hint = null; st.plan = null; drag = null;
    hud(); draw();
  }
  function restart() {
    if (st.over || st.solved) { return; }
    st.pos = st.start.slice(); st.hist = []; st.moves = 0; st.hint = null; st.plan = null; drag = null;
    hud(); draw();
  }
  function hint() {
    if (st.over || st.solved) { return; }
    var p = st.plan && st.plan.length ? st.plan : solve(st.V, st.pos, 600000);
    if (!p || !p.length) { msg("Von hier aus finde ich keinen Weg – mach ein paar Züge rückgängig"); return; }
    st.plan = p; st.hint = p[0];
    msg("Tipp: das markierte Fahrzeug an die gestrichelte Stelle schieben (noch " + p.length + (p.length === 1 ? " Zug)" : " Züge)"));
    draw();
  }

  /* ---------- Level-Auswahl ---------- */
  function openPick() {
    var C = E.c(), bm = bestMoves(), max = Math.max(1, store.get("pp.max", 1)), h = "", t, k, n, ok;
    for (t = 0; t < TIERS.length; t++) {
      h += '<h3 class="pp-tier">' + TIERS[t] + "</h3><div class=\"pp-grid\">";
      for (k = 0; k < PER; k++) {
        n = t * PER + k + 1; ok = n <= max;
        h += '<button type="button" data-l="' + n + '"' + (ok ? "" : " disabled") + ' style="background:' + (n === st.level ? C.ac : C.sf2) + ";color:" + (n === st.level ? C.onac : C.tx) + '">' +
          "<b>" + n + "</b><span>" + (bm[n] ? "✓ " + bm[n] : ok ? "neu" : "🔒") + "</span></button>";
      }
      h += "</div>";
    }
    $("#ppPickList").innerHTML = h;
    msg("Wähle ein Level");
    $("#ppPick").style.display = "block";
    $("#ppGame").style.display = "none";
  }
  function closePick() {
    if ($("#ppPick").style.display === "none") { return; }
    $("#ppPick").style.display = "none"; $("#ppGame").style.display = "block"; G.size(); draw();
    if (mode === 0 && st && !st.solved) { msg(tierMsg()); }
  }
  $("#ppPickList").onclick = function (e) {
    var b = e.target || e.srcElement;
    while (b && b.tagName !== "BUTTON") { b = b.parentNode; }
    if (!b || b.disabled || !b.getAttribute("data-l")) { return; }
    st.level = +b.getAttribute("data-l"); store.set("pp.level", st.level);
    closePick(); startLevel(); msg(tierMsg());
  };
  $("#ppPickClose").onclick = closePick;

  /* ---------- Darstellung ---------- */
  function lay() { var m = G.W * 0.06; return { m: m, S: (G.W - 2 * m) / N }; }
  function vehRect(L, v, p) {
    var veh = st.V[v], x = veh.h ? p : veh.fix, y = veh.h ? veh.fix : p;
    return { x: L.m + x * L.S, y: L.m + y * L.S, w: (veh.h ? veh.len : 1) * L.S, h: (veh.h ? 1 : veh.len) * L.S };
  }
  function drawLot(L) {
    var W = G.W, H = G.H, k, S = L.S, m = L.m, ey = m + ROW * S;
    ctx.fillStyle = "#9aa0a6"; E.rr(ctx, 0, 0, W, H, W * 0.035); ctx.fill();                        // Bordstein
    ctx.fillStyle = "#c3c7cb"; E.rr(ctx, m * 0.3, m * 0.3, W - m * 0.6, H - m * 0.6, W * 0.03); ctx.fill();
    ctx.fillStyle = "#3d4248"; ctx.fillRect(m, m, S * N, S * N);                                       // Asphalt
    ctx.fillRect(m + S * N - 1, ey, m + 2, S);                                                          // Ausfahrt
    ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 1;
    for (k = 1; k < N; k++) {
      ctx.beginPath(); ctx.moveTo(m + k * S, m); ctx.lineTo(m + k * S, m + N * S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(m, m + k * S); ctx.lineTo(m + N * S, m + k * S); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = Math.max(1.5, S * 0.035);           // Parklinien-Ecken
    for (k = 0; k <= N; k++) {
      for (var j = 0; j <= N; j++) {
        var x = m + k * S, y = m + j * S, a = S * 0.12;
        ctx.beginPath(); ctx.moveTo(x - a, y); ctx.lineTo(x + a, y); ctx.moveTo(x, y - a); ctx.lineTo(x, y + a); ctx.stroke();
      }
    }
    /* Pfeile zur Ausfahrt */
    ctx.fillStyle = "rgba(255,255,255,.22)";
    ctx.beginPath(); ctx.moveTo(m + N * S - S * 0.15, ey + S / 2); ctx.lineTo(m + N * S - S * 0.4, ey + S * 0.3); ctx.lineTo(m + N * S - S * 0.4, ey + S * 0.7); ctx.closePath(); ctx.fill();
    /* Schranke */
    var open = st.exit ? Math.min(1, st.exit.t * 3) : 0, bx = m + N * S + m * 0.5, by = ey - S * 0.05;
    ctx.fillStyle = "#555"; ctx.beginPath(); ctx.arc(bx, by, m * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(bx, by); ctx.rotate(-open * Math.PI / 2 * 0.95);
    var len = S * 1.08, bw = Math.max(3, S * 0.1), sg = len / 6;
    for (k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? "#ffffff" : "#e53935"; ctx.fillRect(-bw / 2, k * sg, bw, sg + 0.5); }
    ctx.restore();
  }
  /* Fahrzeug in eigenen Koordinaten: Spitze zeigt nach +x, Mitte im Ursprung */
  function car(veh, col, red, Lg, B) {
    var x0 = -Lg / 2, y0 = -B / 2, r = B * 0.26;
    ctx.fillStyle = "rgba(0,0,0,.35)"; E.rr(ctx, x0 + B * 0.04, y0 + B * 0.07, Lg, B, r); ctx.fill();    // Schatten
    ctx.fillStyle = col; E.rr(ctx, x0, y0, Lg, B, r); ctx.fill();
    if (veh.len === 2) {
      ctx.fillStyle = "rgba(255,255,255,.2)"; E.rr(ctx, -Lg * 0.24, y0 + B * 0.16, Lg * 0.36, B * 0.68, B * 0.14); ctx.fill();   // Dach
      ctx.fillStyle = "#1f2a35"; E.rr(ctx, Lg * 0.12, y0 + B * 0.14, Lg * 0.14, B * 0.72, B * 0.1); ctx.fill();                  // Frontscheibe
      E.rr(ctx, -Lg * 0.36, y0 + B * 0.18, Lg * 0.1, B * 0.64, B * 0.08); ctx.fill();                                             // Heckscheibe
    } else {
      ctx.fillStyle = "rgba(255,255,255,.28)"; E.rr(ctx, x0 + Lg * 0.04, y0 + B * 0.1, Lg * 0.6, B * 0.8, B * 0.08); ctx.fill(); // Laderaum
      ctx.strokeStyle = "rgba(0,0,0,.15)"; ctx.lineWidth = 1;
      for (var k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x0 + Lg * 0.04 + Lg * 0.15 * k, y0 + B * 0.14); ctx.lineTo(x0 + Lg * 0.04 + Lg * 0.15 * k, y0 + B * 0.86); ctx.stroke(); }
      ctx.fillStyle = "#1f2a35"; E.rr(ctx, Lg * 0.3, y0 + B * 0.14, Lg * 0.09, B * 0.72, B * 0.08); ctx.fill();                  // Frontscheibe
    }
    if (red) {                                                                                                                   // Rennstreifen
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.fillRect(x0 + Lg * 0.03, -B * 0.09, Lg * 0.94, B * 0.06); ctx.fillRect(x0 + Lg * 0.03, B * 0.03, Lg * 0.94, B * 0.06);
    }
    ctx.fillStyle = "#fff7c2";                                                                                                   // Scheinwerfer
    E.rr(ctx, Lg / 2 - B * 0.1, y0 + B * 0.1, B * 0.08, B * 0.18, B * 0.03); ctx.fill();
    E.rr(ctx, Lg / 2 - B * 0.1, B / 2 - B * 0.28, B * 0.08, B * 0.18, B * 0.03); ctx.fill();
    ctx.fillStyle = "#b71c1c";                                                                                                   // Rücklichter
    ctx.fillRect(x0 + B * 0.02, y0 + B * 0.1, B * 0.06, B * 0.16); ctx.fillRect(x0 + B * 0.02, B / 2 - B * 0.26, B * 0.06, B * 0.16);
  }
  function drawVeh(L, v, p, extraX, ghost) {
    var veh = st.V[v], R = vehRect(L, v, p), pad = L.S * 0.08, ang;
    var cx = R.x + R.w / 2 + (extraX || 0), cy = R.y + R.h / 2;
    ang = veh.h ? (veh.face > 0 ? 0 : Math.PI) : (veh.face > 0 ? Math.PI / 2 : -Math.PI / 2);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    var Lg = veh.len * L.S - 2 * pad, B = L.S - 2 * pad;
    if (ghost) {
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2, L.S * 0.05);
      if (ctx.setLineDash) { ctx.setLineDash([L.S * 0.12, L.S * 0.08]); }
      E.rr(ctx, -Lg / 2, -B / 2, Lg, B, B * 0.26); ctx.stroke();
      if (ctx.setLineDash) { ctx.setLineDash([]); }
    } else {
      car(veh, v === 0 ? RED : COLORS[(v - 1) % COLORS.length], v === 0, Lg, B);
    }
    ctx.restore();
  }
  function draw() {
    if (!st) { return; }
    var L = lay(), v, p;
    ctx.clearRect(0, 0, G.W, G.H);
    drawLot(L);
    if (st.hint) { drawVeh(L, st.hint[0], st.hint[1], 0, true); }
    for (v = 0; v < st.V.length; v++) {
      p = drag && drag.v === v ? drag.cur : st.pos[v];
      if (st.hint && st.hint[0] === v) {
        var R = vehRect(L, v, p);
        ctx.fillStyle = "rgba(255,235,59,.55)"; E.rr(ctx, R.x + L.S * 0.02, R.y + L.S * 0.02, R.w - L.S * 0.04, R.h - L.S * 0.04, L.S * 0.2); ctx.fill();
      }
      drawVeh(L, v, p, v === 0 && st.exit ? st.exit.t * st.exit.t * L.S * 4 : 0);
    }
    if (st.over && mode === 1) { E.banner(ctx, G.W, G.H, "Zeit um: " + E.pts(st.score), "Tippe für ein neues Rennen"); }
  }
  function step(dt) {
    var busy = false;
    if (st.exit) {
      st.exit.t += dt * 1.6;
      if (st.exit.t >= 1.1) { st.exit = null; afterExit(); } else { busy = true; }
    }
    if (st.over) { st.t += dt; busy = busy || st.t < 0.6; }
    draw();
    return busy;
  }

  /* ---------- Bedienung ---------- */
  function along(p, veh, L) { return ((veh.h ? p.x : p.y) - L.m) / L.S; }
  E.pointer(G.cv, {
    down: function (p) {
      if (st.over) { if (st.t > 0.5) { newGame(); } return; }
      if (st.solved) { return; }
      var L = lay(), c = Math.floor((p.x - L.m) / L.S), r = Math.floor((p.y - L.m) / L.S);
      if (c < 0 || r < 0 || c >= N || r >= N) { return; }
      var v = grid(st.V, st.pos)[r * N + c];
      if (v < 0) { return; }
      var rg = range(st.V, st.pos, v);
      drag = { v: v, off: along(p, st.V[v], L) - st.pos[v], lo: rg[0], hi: rg[1], cur: st.pos[v] };
      draw();
    },
    move: function (p, down) {
      if (!drag || !down) { return; }
      var f = along(p, st.V[drag.v], lay()) - drag.off;
      drag.cur = Math.max(drag.lo, Math.min(drag.hi, f));
      draw();
    },
    up: function () {
      if (!drag) { return; }
      var v = drag.v, np = Math.round(drag.cur);
      drag = null;
      commit(v, np);
      draw();
    }
  });
  E.keys(function (k) {
    if (k === 90 || k === 8) { undo(); return true; }
    return false;
  });
  $("#ppMode").onclick = function (e) {
    var b = e.target || e.srcElement;
    while (b && b.tagName !== "BUTTON") { b = b.parentNode; }
    if (!b || !b.getAttribute("data-m")) { return; }
    if (mode === 1 && st.started && !st.over && !w.confirm("Laufendes Zeitrennen abbrechen?")) { return; }
    mode = +b.getAttribute("data-m"); store.set("pp.mode", mode); closePick(); newGame();
  };
  $("#ppUndo").onclick = undo;
  $("#ppRestart").onclick = restart;
  $("#ppHint").onclick = hint;
  $("#ppNew").onclick = function () {
    if (mode === 0) { if (!st.solved) { openPick(); } return; }
    if (st.started && !st.over && !w.confirm("Laufendes Zeitrennen abbrechen?")) { return; }
    newGame();
  };
  if (w.onLeave) { w.onLeave(timerStop); }
  newGame();

  w.__pp = { s: function () { return st; }, commit: commit, solve: function () { return solve(st.V, st.pos, 400000); }, raceOver: raceOver, mode: function () { return mode; }, levels: LEVELS, race: RACEPOOL, pick: openPick,
    check: function (code) { var V = parse(code), p = [], k; for (k = 0; k < V.length; k++) { p.push(V[k].pos); } var r = solve(V, p, 2000000); return r ? r.length : -1; } };
})(window, document);
