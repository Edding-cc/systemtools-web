ANLEITUNG({
  ziel: "Werde als Erster alle Karten los.",
  ablauf: [
    "Leg eine Karte ab, die dieselbe Farbe oder denselben Wert hat wie die oberste.",
    "Kannst oder willst du nicht, zieh eine Karte. Passt sie, darfst du sie sofort legen.",
    "Dann ist der Nächste dran."
  ],
  steuerung: [
    "Karte antippen, um sie zu legen. Auf den Stapel tippen, um zu ziehen.",
    "Tippe auf **Mau**, wenn du deine vorletzte Karte legst."
  ],
  regeln: [
    ["Von Anfang an eingeschaltet", [
      "**7:** Der Nächste zieht 2 Karten oder gibt sie mit einer 7 weiter. Dann werden es 2 mehr.",
      "**8:** Der Nächste setzt aus.",
      "**Bube:** Passt auf alles außer auf einen Buben. Du wünschst dir eine Farbe.",
      "**Mau:** Vergisst du es, ziehst du 2 Strafkarten."
    ]],
    ["Kannst du dazuschalten", [
      "**Ass:** Du bist noch einmal dran.",
      "**9:** Die Richtung dreht sich um.",
      "Ziehen, bis eine Karte passt.",
      "Ein Bube darf nicht die letzte Karte sein.",
      "Nach den Strafkarten gleich weiterspielen."
    ]]
  ],
  punkte: [
    "Wer am Ende einer Runde noch Karten hat, bekommt Minuspunkte: 7 bis 10 nach Zahl, Dame 3, König 4, Ass 11, Bube 20."
  ],
  arten: [
    "**Allein gegen Bots:** ohne Internet, Stärke Leicht oder Normal.",
    "**Online-Runde:** 2 bis 6 Leute mit Code, Link oder QR-Code. Bots können auffüllen.",
    "3 bis 7 Karten für jeden und 1 bis 10 Runden.",
    "Online hast du je Zug eine Bedenkzeit, normalerweise 30 Sekunden. Danach wird für dich gezogen."
  ],
  ende: [
    "Eine Runde endet, sobald jemand keine Karten mehr hat.",
    "Nach der letzten Runde gewinnt, wer die wenigsten Minuspunkte hat."
  ],
  online: true
});
