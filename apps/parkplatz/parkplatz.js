/* edding – Parkplatzchaos. Reines ES5 (läuft auch im IE11 auf Windows Phone 8.1).
   Identische Kopie in systemtools-web und WP-web.apps (apps/parkplatz/parkplatz.js). Braucht common.js, einzel.js, rangliste.js.

   7×7-Parkplatz, Autos (2 Felder) und Transporter (3 Felder) fahren nur vor und zurück. Ziel: das rote Auto
   durch die Ausfahrt rechts bringen. Ein Zug = ein Fahrzeug beliebig weit verschieben.
   Modus „Level“: 60 feste Level in 4 Stufen (Leicht 8–14, Mittel 15–22, Schwer 23–30, Profi ab 31 Zügen), vorab erzeugt und vom Löser geprüft (Mindestzüge stehen dabei),
   der Fortschritt bleibt gespeichert. Modus „Zeitrennen“: 3 Minuten ab dem ersten Zug, Level aus einem eigenen
   Vorrat, die immer schwerer werden; jedes gelöste Level bringt 1 Punkt (Rangliste).
   Level-Kodierung: je Fahrzeug 2 Zeichen – Feld (0–48 als Zeichen aus ALPHA, links oben) + Art (a = Auto waagerecht,
   b = Transporter waagerecht, c = Auto senkrecht, d = Transporter senkrecht); das erste ist das rote Auto. */
(function (w, d) {
  "use strict";
  var E = w.Einzel, N = 7, ROW = 3, RACE = 180;
  var ALPHA = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  var TIERS = ["Leicht", "Mittel", "Schwer", "Profi"], PER = 15;
  /* 60 Level: [Kodierung, Mindestzüge] */
  var LEVELS = [
    ["la0b3b7cAaCaEaGbKaaacaibpcrc",8],["la0b5a7c8c9cCcEcFcGbhcjckcndsaza",8],["la3a5aFcaacafbiakdncodpctd",9],["la0a2c4a6c7c8cBbIaLaaagaidnctdxazc",9],["la1c6c9cCaEaGbeakcndocsaxa",10],
    ["ma0a3d4a6cCaEaHbKbbaebiakdocuc",10],["oa1b4c9dCaFcIaKacaearcuc",11],["oa4c5a8bCaEcJacahajdsbva",11],["ma1d2b5cBaEaHaKbaaechcibtc",12],["la2a4b7a9bBcCbFcGaKaccddganctcvaxa",12],
    ["oa1c2b5aLaddfchasbvdwayczb",13],["la2b6c7cAbDbHabdcdgckcsdvaxa",13],["la0b7c9aDaFcIbbbfahajandocpcsctd",14],["la0c1b4a6c8aBaIaKaaaeahdibncqdrdtd",14],["na0a3a5a7a9aAcEaIaKbbaedfbjdmcrcubzc",14],
    ["la1d5a9aEcHbbagciakcpcqctcuayd",15],["oa0c1b4a6c8cCcHaLaccedmcqdrcuawdzb",15],["oa1b4c5a7c8d9aBacagchajckclctcuaxcyd",16],["na1d2c3b7cAcCcKaaacagaiakclcmcqducyczc",16],["la0c1a3a5aAbDaHaJbbaddhajdpcsbydzc",17],
    ["la0c9cAcBaDaIbLaabhajdncoczc",17],["oa0a2a4c7dCcDcEaGacagcqcsaubzb",18],["la0a4c6d8c9aBbIbLagdiaqdrdva",18],["ma1a4c5a8bBbHbLaccddfahaocpcqdsbyczc",19],["ma0c1c2b5a9bBbHaJaLacaecfbjckdsauawaza",19],
    ["oa0a2a4c5a8cAaCaFcJbcaedhbmcqdrcubzc",20],["la5c7a9bBcCbGagchcjatcuawayc",20],["na0d1a4b8aBcFcGaKaaacafcgbjalcqcrctavaza",21],["na1a4a7a9bBcCaEaGaKbcaecfcgaibrcsctava",21],["oa0c1c2a4a6dIaKbacbccdedfancvaxczb",22],
    ["la0d1d2b9aBcEaGaJabagbjcncocpdsctc",23],["la1c2a4a9dAcCaFcIaKaaacaeaiaocpcscucxa",23],["oa1d2b5a7c9aBcKbbadchajclcmcrduawcxcza",24],["ma0c1c2b9aAcDaFcIaKabadcecfaicjcsaucvaxa",24],["na0c2a4a6d9bAaEaGaIbLaeagaicrcsavcwc",25],
    ["oa0a2a4a6c8bEaHbKabcgcjdkdsbvcwc",25],["la0d2a4c5a9aDaHaKagchcibsducvdyd",26],["oa0a2a4d8cAcDcIaaccaedkcmcndqcydzc",26],["oa0a2b5c8bAaHaJaLabcddecfbjcmcvcwayc",27],["la0b3b7bAaEcGaIaaaccgchakcsctavcwb",27],
    ["la0b3c4c7c8aBaDaGbJacagdhbkcza",28],["la0a2c4a7cCbGaIaKaaacafahcjcsctavbyd",28],["la3b7a9bBcDaGacceahaodqcscta",29],["na0b6c7a9cDcEaGaIabaecfchajckcsctavaxa",29],["na0a2c4a8dAaCcDcEaHaaacaidrcsauazc",30],
    ["la0d1c2a4a6cCaIaKbbcgchcjaqdsaubyczc",31],["pa2c3a6c7cCcEaGbaafahbkcndocsawcxa",31],["la0a2a4a6c7c8aAaEcGbJaaafbkcncodwb",31],["na0b3c8cDaFcHabbhajamcpcucvcxaza",32],["na0d2d3a5aDbHaJaLadchajdpcrcsbvczc",32],
    ["ma0c2b5c6c9bAcCaEaIaKaeahdiakdpcqcsauc",33],["ma1b5c6c7bBcCaEaGaadiakdlcpcqctcua",34],["la0a2a4c7c8c9dBbHbKaddhciasctcuawayd",34],["oa0a2b5a7a9aBaEaHaJbbadcfahajcmdncwcxa",35],["na3c4b7bBaHaJaLacaecfbjckcsbvbycza",37],
    ["la0d1a3a5a8c9aEaHaJaLabaddgchapdsauazc",38],["ma1a4c5c7c8c9aBcCaEcFcGaidjalctcuaxa",40],["la0d1a3c4bBbEadcgaicjdncrcsctcva",42],["ma0c1a3a5a9aEcFcGbJacaeagbkcoducwbza",46],["oa0c1b4b8aFcGaIaaacddceagancsawdxa",71]
  ];
  /* Vorrat fürs Zeitrennen (5–25 Züge) */
  var RACEPOOL = [
    ["la0d1c3a5a9aAcCbIaKagchajaocsbxa",5],["maadbdjckctcubxazc",5],["la0a3a7bAcIaaacagajandpcrcsc",5],["naBaDaFcHaJabbfbicjckcmdubxa",5],["la7a9aJabaeagciapctdua",5],
    ["ma0c1c2cBaDcEaIaLabdcdebhckcsauawbza",5],["la5a8c9aEaHaJaLagckdtcub",5],["la0c1c2a4b9bIbLaeagcibpcrctbzc",5],["na0d2b9aAcBaJaLacafdgaibldpdqcrc",5],["oa0a2a4a8dBaEaHbLaaacaedgaibqcrctava",5],
    ["la0c1c2c4aAcDcIagaiandocsawa",6],["la1a3a7a9aeagchbocpcrcsaud",6],["ma0a2a5a7a9aAcBbFcIaKacaeagaibldpctaxa",6],["la7bAbEaGbLaacebncsc",6],["la1b7cDcIahandpcrc",6],
    ["na0c1d3c4bBbEaHaLaddecicjcmcwbza",6],["la0d9aAaGaIbbbgchajaodta",6],["na1a3aBaDaGaIaKabdcajc",6],["la2a9aCbFcGaIaKabbgbjarcsctavb",6],["ma1a3a5a8caacaickdocqcwc",6],
    ["la1a3c4a7aDaHabaeagaibndpcsdtcvdxa",7],["na1a3c4b8dDbIbLabadcpctcxa",7],["la0d1d2a4aAbGaIaKbaacagchbkcuayc",7],["ma1b4bDaLaadbakdqctb",7],["na3c4bAaDbGaLacdddfbicsauawa",7],
    ["oa1b4b8dGaIbLaacbaecjckcsctcwcxa",7],["oa6dEaGbJacceahaldqcrcwc",7],["ma0a2a4a7c8cBaEcFcHaJaabhbocpdtaxaza",7],["la8aBaDaIaLaaacafaicnctdwa",7],["ma2a4bCaEaHbaacaecfbkcocza",7],
    ["la1c2a4a9aAcCaIaKbbbeahcibrcsdtb",8],["la0c8c9cAcCcEaKbaahajandocpcsaxa",8],["na1a4a7a9bEaHaKacaecfahbkcmcucvaxazc",8],["na3dGaIbLabajckdtbxcza",8],["ma1d4aAbFcGacagbjarc",8],
    ["ma2a5aCbHbKabbeagbjdocrdsbza",8],["la2c3aCcaadcfahdidndqcrdsa",8],["la2a4b8aCaEaIabbfahajandrcsawazc",8],["la0b3c4c5a7bAbDaGbgcha",8],["oa4a8cBbEaGaIaKabccajdkdsaub",8],
    ["la1c5c9bCaFcGaIaKagciasctavaxa",9],["la2cHaJaadgcjcsctcuawb",9],["na0d1a3a6d8c9aAcBbIbLabagaialcmcrdvbzc",9],["ma0c1d2a4c5aCcDaechcibqcrcsbva",9],["la0a3d6d7cAcBcEaJaLafaicjcodrcsdwa",9],
    ["la1a4b9dAaCaEaGaIaKaabhciakcsauaxa",9],["la9aAbDcHabaeahcicjckctavb",9],["la1c4aadbdcaeagcjckctbwa",9],["ma2d3bFcHabccapcrc",9],["naDabdcafbjckcvdwb",9],
    ["la6c7c8aBaEaHaJaLaabkcocqc",10],["pa1c2b5a7dEaHaJaLaaaddfcsbwczc",10],["na0a2a5aEcGaIbacbaeaialdqcrctb",10],["la4c5aAaCaFcGbJbccddfahapcqcsa",10],["ma1d6dCaEcGbJaedgaiapcqcrcta",10],
    ["ma0c3dAcBbFcIbbaddiaocxa",10],["ma0a4a8cEcHabdgajaqcucva",10],["la3aBcCaEaaddcfaiancrcva",10],["la1a3a6d9bAaDcEaGbLafahapcrcua",10],["na1b4a6c8bDbGaIaKabaecfbjckcvcwb",10],
    ["la1c2a4b9aAaEcGabccagcjctavaxa",11],["la0d1a3a5aCaEaIbLaaacafahbkcpcqctdua",11],["na1a3c7cBcCcGabccagajcldpdrctaxd",11],["ma3b8aCaEcIaadbbqcucva",11],["na2c6c7aAbDbGaKbfdgbkcubxa",11],
    ["ma0c1c3b6cCaEaGaJaeagaicjckcsctcuawb",11],["ma2c6c7dCcLaaafahcibqdrctcuawdzc",11],["la0d1a3b6cAbEacdgakcocscwcxa",11],["la0a2c3bCcDabdeagajcncocwa",11],["ma1c2b5a9aBbEaHaJaLaedfahckdtcvbzc",11],
    ["ma0a3c4a7d8cCaEaKbcdgaicrcsaucvbzc",12],["ma2d3aFcGaaacaeahcibldrcvdwa",12],["ma8cCaEaKbabddgaiaocpctc",12],["la0a9aBabbeagdhajaoctdwcyc",12],["la0c2a4a8bBaHaJaLabcebhcjckcpduaxaza",12],
    ["ma1d2b6cAaCaEaGaIaKbabicjaqcrc",12],["na1a3a5a9cFcbccafckdpc",12],["na2a4a7a9bAaCaJbcdddebicsbvaxcyc",12],["na1c2a5aAbKaacbbfaicjasaubxc",12],["la0c2a4a9aDaGaIaKbbaeagcicsctcubxa",12],
    ["na1c2a4aEaGbJaLaacbbfaicjalcqcrcwc",13],["ma0c1c2b5a9bCaEccaicjdlcva",13],["ma2a4a6d7cCcDaHaKbbahajdlcpcrdtbzb",13],["na0a2c3a6c7aEabdecfcgajckcudvdwbzc",13],["ma0a3c4b8cGaIaKabbedgbjcpcrctaxc",13],
    ["la0d1c2a4c5aEaGaKbcddcgcharcsctavb",13],["la3b6d7a9bAcBaEaIbLacdoc",13],["na1a3a5c7bCcKbbceagalcpcqdrctbzc",13],["la1c4a6c9aEcbagcjaodpdsbxa",13],["la0a2a6c7cEcGaIbacbcfajaqcrcsctava",13],
    ["ma0c1a3b9cAbJaLaaacaechcicjardsaub",14],["la0a3a8c9aJabadcgchajcpdtbxa",14],["ma0a2d3a6c8cAcCcDaKaaaechajaocpcsctaxa",14],["ma2c8cBcCcFcKacaedgaibocpdqdrctazc",14],["na1b5a7aAbDbJaLaacbaddfaiamcpcuaxa",14],
    ["ma0d1d2c3a5aAcDaJaaccaibldodpcrd",14],["la1c2a4a6d9dBbHbaaeaicqdrdsaua",14],["na1c2c3d4a6cBcDcEccdickcsctavaxa",14],["oa0c1a3c4d5aAaDaGaIaddecjdsctbyd",14],["na0a2a5a9aAaDbHbKacdddeagbvcwb",14],
    ["na0b3bBcCaacbccajalcpctbxcycza",15],["la2c3a8cBaDaFcadgcjarcsctdua",15],["ma1a3c4a6d8cBaHaJbcdechardsdtavaxc",15],["oa0a3d4aBcEcGafaiakdmcqcua",15],["la0c3b8aBcDaJaLaabeagaicjcodtawa",15],
    ["la0a2a4a7c9aHaJbbadcgdicqcrcsazc",15],["pa0a2c3c4b7aBcFcJafcgaibldocrctaxd",15],["na0a2a5a7d8aBbFcHaJaaacafcgaibpcrcsaua",15],["na2d3a5cBaGaIaKaaceajcmduawayc",15],["na0a2a4a6c7aCcDaGbLabccceagaldqcrcub",15],
    ["la2c3b7c8cAaEcHbadgdickcsavcwcxa",16],["ma1d2a4a6c9aEaKbbdhckdudvc",16],["oa0c1c2a4bAcDcEaIaLabadcecgcjcrcsauawa",16],["na1c3c5aDcIaLabadcfbiapcqdrdsctb",16],["na1c2dAcDcIaaaccfcidkcqczc",16],
    ["la0a2a4b8aBaDaFcIabbgdhajasctcvaxa",16],["ma0b4c5a7a9aDbHaJaLaddeahcialctcvaxazc",16],["oa0c1c2a4bBaEcGaIbabddecfbjdncsavaza",16],["la0d1b4a6cBaDcEaGaIaLaadicjckdtcub",16],["la7bBaDaJaLabddcgcjcrdsctdub",16],
    ["la0c1a3a5a8aCaIbLaabddeaicqcsbvayczc",17],["ma2dDcEaGaIaaadceajdpcrcuc",17],["ma0d1d2c3bEaGaIaaacagbjcldocrctcwd",17],["la1c3a9aBaDaFcbdcafbjcncscwb",17],["la0a2a4a7c9aAaCcDcGaLabbfahbncscvb",17],
    ["la0a2b6c7a9aCaGaIaKabagcicjaucvaxa",17],["la1b4b8bAaCcGaLabaddgchajcsctavbyc",17],["la0c3a8bBaDaFcIabcccdcebhctdubxa",17],["ma0c3b6d8cAcBcDbJaLagaialdodqcrcta",17],["ma0a2a6c7a9bAaEaGbJaLaechcicjaqcsctava",17],
    ["la4b7a9cBbEcFcabddncocxazc",18],["la0a2c3b6cAcbaeagchcidjaqdsdtavcyc",18],["na7d8bCcDcEaHaLabaddgaidmdqc",18],["la3a5d6c8aBcCcKaaaeagaicncqdrcvaza",18],["la0a3d5aBaGbJbcaebiakcncocwcydza",18],
    ["ma0b3b6d7bBcCaEcGaJaaahciaqcsaubyc",18],["na1c2c4d7cAaCcDacdfbkcmcpcuayc",18],["na0d3a5a8aCcDcEaHaabdcgaialcqcrctavazc",18],["la2a4c5a7a9aCaIacdeagchaocrcucxd",18],["la0d2a4c8aAcCbJaLacafbiakcqcsauayczc",18],
    ["la4c7bAaCaGbJaLaaceagcicjascxcyc",19],["la2a4aAcBcDaFcJacceagbncpcsavcxa",19],["oa0c1a3a5a9aEaHaJbbadcecndqcrcsawc",19],["pa1c2b5aAcBbJaLaaaddeagchdldtaxcyc",19],["la0b3a6d9bBbEaGaIbeagaicncwb",19],
    ["na0a2c7cEcFcGaaaccdcfcgaiclctcuawdxa",19],["la0d1a3a5a8aBbFcGaIaaacaicjarcsctcuawa",19],["la1c3a5c6cDcGaIaLaaaebhciakdpcsctb",19],["oa1c2a5a7dBbHaJbacddfancqdsaydzc",19],["la0c1a3b6dEaHaJaLaaccdebicsauawcxa",19],
    ["na0b3a5c6d7cBbEaLaacfcialcpcxaza",20],["na1b4a6cBcEaJaLafcicjckdtbwcza",20],["la1c3a5aCbHaJaaacaeahciakcsdtcubyd",20],["na0d2c3a5aAbHaJbaccdddfalcmcvaxcyd",20],["oa5c8c9cCcDaFcGbhajandqcrcsava",20],
    ["na0c3d6c8c9cCaEaiakclcmdpcucxa",20],["oa0c1a3d6c8aEaeagcjckdudvcwd",20],["la1c2a4c6c9aCbJaLaebhcicjardscub",20],["ma3b7c8c9bCaEaGaIbLacdddgalcocucwa",20],["oa0c1a4c9cCcDaHaKbcahbkcndsavayc",20],
    ["na0a3c4a7aCcDcEaGaLabaddecfahajdpcsctb",21],["ma0b3b9cBaDcHbacbadceaicocwbza",21],["la1a5c7a9aAcLabdeagchdjasbwayc",21],["ma0b3b6c9cCcDcEaHaLaabechajaoctcucwbzc",21],["oa0b3d4c5c9cCcDcEaecfcjcndrcsa",21],
    ["ma0a2c8cEcIaabgaicjaoctawb",21],["ma4b7bEcGaIbadfaialcqcucvaza",21],["na0a2a6d7cBcCaJaLaacbafclcqdrdtcubzc",21],["na0a2cCcabecgaicjasaubxczb",21],["na1a3d4a6c7a9cBcCaJbfcidjalctbxcyczc",21],
    ["pa0a6c9bEaHaJaLaccecfcgckcsauawcxazc",22],["la1d3a5aCcDaGbbdgakcndocyd",22],["pa0a2a4cAaDaGbJbadcagckclctavcwayd",22],["la1a3b6c9cAaIbabeahcidjancscvcxa",22],["na0a3c4a6c7cBbEcGaIbbafahajclcpcuaxaza",22],
    ["la0d1a3b8aAcBaDaIaKaaacagchbqcsctavayc",22],["la1b5c6c7c8bAcBaDaJaLagchdjaqcrdta",22],["ma1d2b7d9bDcEaIaLacagaidkdsctavc",22],["la1c2c3a5aCbKaeagchajdkcpctduayczc",22],["na1a3c6cAbHaJaLabafbicjamcqcrdscwc",22],
    ["na1a4c5a8bAaDaGbJaLaddfcgaiapcqcvcyc",23],["na0c1b4c8aAaCaHaJaLaaccaibpcqdsaua",23],["la2a4b7a9aBcCaEaGaJaLabadcgchciapcsaua",23],["la0c1c2c3a5aLabaeagchajckdsdtavdwdxc",23],["ma0c1d2a4aDcEcGaIaaaedhcibpcqcrdvc",23],
    ["oa0a2a4c5a7a9aBaEaHaJbcdedfcgbtcvbzc",23],["la7c8c9aBaFcHaKabbkcncpdsctcxc",23],["ma1a3a5a9cHbKaacbbicjdkcsbwcydzc",23],["ma0a2d3bBaFcGaIaacbbeajclctavaxaza",23],["pa0a3c4d5a7cBaHaJaddgchclcmcubxdydzc",23],
    ["oa3c4b7aAbDbHaJaLabccaeagakdlcmcuawazc",24],["la0a2a5c6c7c8cCaEaHaJaLagaiakcndpcxazc",24],["oa1a3c4b8aBcCcLaeagchbldqdrctcuawd",24],["la1c2a4c6c9aBbHaJaLafbiakdocpcsbzc",24],["pa0c1a4c8aEcFcIacaedgdiakcmcvaxazb",24],
    ["ma0a2a4a7aCaEcGbJaaaechdibucwbza",24],["la0a4c7c9aBbFcHaJacagdhajckcsdvaxa",24],["la1b4c5c6d7c8c9aAcBcCaLagchdiasctawb",24],["la0d8c9cAcBaIaKaaacahcibncpdscxcyc",24],["la1c2a4c6c9aCcDbGaebhajdkdpcsctb",24],
    ["na1b4b7a9cCcEaHaLaacbbeaicjalcmcrcvbzc",25],["la0a2c7cBaGbJaLaabfahcicjaqcsawcycza",25],["na0b3c5d6c7d9cBbEahakcpcscua",25],["ma0a2b5c7c8c9bBcDaGaJaLaddhbocpcsctayc",25],["la0b3c7c8aBaDcHaLabbfahcjancrctcvb",25],
    ["ma2c4aAcDbIaKbaacddcebhciclcvcwbzc",25],["ma0a2c3a5d6c7cBaDcGaIabdfblcoctawaza",25],["la2b7c8c9cAaCaGaIbLaabddhcncqdscva",25],["la3a8c9bAbEcHagaicjancsavb",25],["la0c1c2a4c5a9dAaDaFcHaJacahajaqcrcsauazc",25]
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
      cell = ALPHA.indexOf(code.charAt(k)); t = "abcd".indexOf(code.charAt(k + 1));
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
    var states = [start.slice()], par = [-1], mv = [null], seen = {}, i, v, dir, p, np, cell, s, k, j, n = V.length;
    var g = [], cells = [];
    for (k = 0; k < N * N; k++) { g.push(-1); }
    seen[key(start)] = 1;
    if (won(start)) { return []; }
    for (i = 0; i < states.length; i++) {
      if (states.length > limit) { return null; }
      s = states[i];
      for (k = 0; k < cells.length; k++) { g[cells[k]] = -1; }                 // Belegung nur neu setzen, nicht neu anlegen
      cells.length = 0;
      for (v = 0; v < n; v++) {
        for (j = 0; j < V[v].len; j++) { cell = V[v].h ? V[v].fix * N + s[v] + j : (s[v] + j) * N + V[v].fix; g[cell] = v; cells.push(cell); }
      }
      for (v = 0; v < n; v++) {
        var o = s[v];
        for (dir = -1; dir <= 1; dir += 2) {
          p = o;
          for (;;) {
            np = p + dir;
            if (np < 0 || np + V[v].len > N) { break; }
            if (g[cellAt(V[v], dir < 0 ? np : np + V[v].len - 1)] >= 0) { break; }
            p = np;
            s[v] = p; k = key(s); s[v] = o;
            if (seen[k]) { continue; }
            seen[k] = 1;
            var t = s.slice(); t[v] = p;
            states.push(t); par.push(i); mv.push([v, p]);
            if (v === 0 && p === N - 2) {
              var path = [], q = states.length - 1;
              while (q > 0) { path.unshift(mv[q]); q = par[q]; }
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
    var want = Math.min(RACEPOOL[RACEPOOL.length - 1][1], 5 + n * 1.3), c = [], k;
    for (k = 0; k < RACEPOOL.length; k++) { if (Math.abs(RACEPOOL[k][1] - want) <= 1.5) { c.push(RACEPOOL[k]); } }
    if (!c.length) { c = RACEPOOL; }
    var pick = c[Math.floor(Math.random() * c.length)];
    return { code: pick[0], min: pick[1] };
  }
  function startLevel() {
    var L = mode === 0 ? levelData(st.level - 1) : raceCode(st.score);
    st.V = parse(L.code); st.min = L.min;
    st.pos = []; for (var k = 0; k < st.V.length; k++) { st.pos.push(st.V[k].pos); }
    st.start = st.pos.slice(); st.hist = []; st.moves = 0; st.tips = 0; st.hint = null; st.plan = null; st.solved = false; st.exit = null; st.snap = null;
    drag = null; hud(); draw();
  }
  function newGame() {
    timerStop();
    var lv = Math.max(1, Math.min(LEVELS.length, store.get("pp.lv7", 1)));
    st = { level: lv, score: 0, left: RACE, over: false, started: false, t: 0 };
    startLevel();
    msg(mode === 0 ? tierMsg() : "Die Zeit läuft ab dem ersten Zug");
    var bs = $("#ppMode").getElementsByTagName("button"), k;
    for (k = 0; k < bs.length; k++) { bs[k].setAttribute("aria-pressed", +bs[k].getAttribute("data-m") === mode ? "true" : "false"); }
    $("#ppNew").textContent = mode === 0 ? "Level wählen" : "Neues Rennen";
  }
  function tierMsg() { return "Stufe " + TIERS[Math.floor((st.level - 1) / PER)] + " – schaffst du es in " + st.min + " Zügen?"; }
  function bestMoves() { return store.get("pp.bm7", {}); }
  function bestTips() { return store.get("pp.bt7", {}); }                 // Tipps beim Bestwert (fehlt = 0)
  function tipsTxt(n) { return n === 1 ? "1 Tipp" : n + " Tipps"; }
  function hud() {
    var bm = bestMoves()[st.level], bt = bestTips()[st.level] || 0;
    $("#ppA").textContent = mode === 0 ? st.level : st.score;
    $("#ppAL").textContent = mode === 0 ? "Level" : "Punkte";
    $("#ppB").textContent = mode === 0 ? st.moves : fmtDur(Math.max(0, st.left) * 1000);
    $("#ppBL").textContent = mode === 0 ? "Züge" : "Zeit";
    $("#ppBS").textContent = mode === 0 ? "mind. " + st.min : "";
    $("#ppC").textContent = mode === 0 ? (bm ? bm : "–") : store.get("pp.best", 0);
    $("#ppCS").textContent = mode === 0 && bm && bt ? "mit " + tipsTxt(bt) : "";
    $("#ppD").textContent = st.tips;
    $("#ppTips").style.display = mode === 0 ? "" : "none";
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
      var bm = bestMoves(), bt = bestTips(), lv = st.level;
      /* Bestwert = wenigste Züge, bei Gleichstand wenigste Tipps; die Tipps gehören immer zu diesem Versuch */
      if (!bm[lv] || st.moves < bm[lv] || (st.moves === bm[lv] && st.tips < (bt[lv] || 0))) {
        bm[lv] = st.moves; bt[lv] = st.tips; store.set("pp.bm7", bm); store.set("pp.bt7", bt);
      }
      if (lv + 1 > store.get("pp.max7", 1)) { store.set("pp.max7", Math.min(LEVELS.length, lv + 1)); }
      msg("Level " + lv + " geschafft in " + st.moves + (st.moves === 1 ? " Zug" : " Zügen") + (st.tips ? " mit " + tipsTxt(st.tips) : "") + (st.moves <= st.min && !st.tips ? " – perfekt!" : " (mind. " + st.min + ")"));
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
      st.level++; store.set("pp.lv7", st.level); startLevel(); msg(tierMsg());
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
    st.pos = st.start.slice(); st.hist = []; st.moves = 0; st.tips = 0; st.hint = null; st.plan = null; drag = null;
    hud(); draw();
  }
  function hint() {
    if (st.over || st.solved) { return; }
    if (st.hint) { showHint(st.plan); return; }                             // derselbe Hinweis steht noch: zählt nicht
    if (st.plan && st.plan.length) { st.tips++; hud(); showHint(st.plan); return; }
    msg("Ich suche einen Tipp …");
    var lv = st.V, at = st.pos.slice();
    setTimeout(function () {
      if (st.V !== lv || st.solved || st.over) { return; }
      var p = solve(lv, at, 800000);
      if (st.pos.join() !== at.join()) { return; }
      if (!p || !p.length) { msg("Von hier aus finde ich keinen Weg – mach ein paar Züge rückgängig"); return; }
      st.tips++; hud(); showHint(p);
    }, 30);
  }
  function showHint(p) {
    st.plan = p; st.hint = p[0];
    msg("Tipp: das markierte Fahrzeug an die gestrichelte Stelle schieben (noch " + p.length + (p.length === 1 ? " Zug)" : " Züge)"));
    draw();
  }

  /* ---------- Level-Auswahl ---------- */
  function openPick() {
    var C = E.c(), bm = bestMoves(), bt = bestTips(), max = Math.max(1, store.get("pp.max7", 1)), h = "", t, k, n, ok;
    for (t = 0; t < TIERS.length; t++) {
      h += '<h3 class="pp-tier">' + TIERS[t] + "</h3><div class=\"pp-grid\">";
      for (k = 0; k < PER; k++) {
        n = t * PER + k + 1; ok = n <= max;
        h += '<button type="button" data-l="' + n + '"' + (ok ? "" : " disabled") + ' style="background:' + (n === st.level ? C.ac : C.sf2) + ";color:" + (n === st.level ? C.onac : C.tx) + '">' +
          "<b>" + n + "</b><span>" + (bm[n] ? "✓ " + bm[n] : ok ? "neu" : "🔒") + "</span>" + (bm[n] && bt[n] ? "<span>" + tipsTxt(bt[n]) + "</span>" : "") + "</button>";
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
    st.level = +b.getAttribute("data-l"); store.set("pp.lv7", st.level);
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
