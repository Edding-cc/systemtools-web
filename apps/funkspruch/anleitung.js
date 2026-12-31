/* edding – Spielanleitung von Funkspruch. Reines ES5, identische Kopie in systemtools-web und WP-web.apps. Aufbau siehe assets/anleitung.js. */
ANLEITUNG({
  ziel: "Zwei Teams suchen ihre geheimen Wörter auf einem Feld aus 24. Wer zuerst alle eigenen Wörter aufgedeckt hat, gewinnt.",
  ablauf: [
    "Jedes Team hat einen **Funker**. Nur die beiden Funker sehen den Plan, also welches Wort zu wem gehört.",
    "Das Team, das beginnt, sucht 8 Wörter, das andere 7. Dazu kommen 7 neutrale Wörter und 2 Kurzschlüsse.",
    "Der Funker am Zug gibt einen Hinweis aus **einem Wort und einer Zahl** und tippt auf **Funken**. „Zoo 3“ heißt: Drei eurer Wörter passen zu Zoo.",
    "Sein Team rät. Es darf so oft raten, wie die Zahl sagt, und einmal extra, solange alles richtig war.",
    "Ist ein Wort falsch, sind alle Versuche verbraucht oder tippt ihr auf **Zug beenden**, ist das andere Team dran."
  ],
  steuerung: [
    "Tippe ein Wort an, um es vorzuschlagen. Dein Team sieht deinen Namen darunter, das andere Team nicht. Noch einmal tippen nimmt den Vorschlag zurück.",
    "Aufgedeckt wird, sobald mehr als die Hälfte der Ratenden dasselbe Wort gewählt hat. Bei **Zug beenden** ist es genauso.",
    "Rätst du allein oder spielt ihr auf einem Gerät, wählst du das Wort erst aus und tippst dann auf **aufdecken**."
  ],
  regeln: [
    ["Was passiert beim Aufdecken?", [
      "Eigenes Wort (Blau: Kreis, Orange: Dreieck): Ihr dürft weiterraten.",
      "Neutrales Wort (Strich): Der Zug ist vorbei.",
      "Wort des anderen Teams: Es zählt für das andere Team, und der Zug ist vorbei.",
      "Kurzschluss (Blitz): Der Zug ist vorbei, und das andere Team bekommt eines seiner Wörter geschenkt. Der Gastgeber kann stattdessen „sofort verloren“ einstellen."
    ]],
    ["Erlaubte Hinweise", [
      "Genau ein Wort, höchstens 30 Zeichen. Die Zahl geht von 1 bis zu so vielen Wörtern, wie eurem Team noch fehlen.",
      "Verdeckte Wörter vom Spielfeld lehnt die App ab, auch als Anfang oder Ende eines längeren Worts, zum Beispiel „Parkbank“ bei „Bank“.",
      "Hält das andere Team den Hinweis für unfair, tippt es auf **Einspruch gegen den Hinweis**. Das geht einmal je Zug, solange geraten wird. Der Gastgeber entscheidet, die Uhr steht so lange. Antwortet er 45 Sekunden nicht, geht es weiter."
    ]],
    ["Zeit", [
      "Für den Hinweis und zum Raten gibt es je 2 Minuten. Einstellbar sind 1 bis 5 Minuten oder ohne Zeit.",
      "Ist die Zeit um, ist das andere Team dran."
    ]],
    ["Funker", [
      "Der Funker wird ausgelost. Im nächsten Spiel ist dran, wer bisher am seltensten gefunkt hat, und das andere Team beginnt.",
      "Verlässt ein Funker die Runde oder tippt der Gastgeber auf **Jemand anderes soll funken**, übernimmt jemand aus dem Team. Wer den Plan schon kennt, rät in diesem Spiel nicht mehr mit."
    ]]
  ],
  arten: [
    "**Runde erstellen:** 4 bis 12 Leute, mindestens 2 je Team, jeder am eigenen Gerät. Die anderen kommen mit dem Code, dem Link oder dem QR-Code dazu. Mit „Fremde dürfen mitspielen“ steht die Runde bei „Offene Runden“.",
    "**Auf einem Gerät spielen:** Das Gerät geht herum, auch ohne Internet. Der Funker hält **Plan zeigen** gedrückt und sieht den Plan nur so lange.",
    "**Eigene Wörter:** bis zu 200, gemischt mit den 400 mitgelieferten (höchstens 8 je Spielfeld) oder nur eigene (mindestens 24)."
  ],
  ende: [
    "Es gewinnt, wessen Wörter zuerst alle aufgedeckt sind, egal wer sie aufgedeckt hat.",
    "Hat ein Team zu wenige Leute, endet das Spiel ohne Sieger."
  ],
  online: true
});
