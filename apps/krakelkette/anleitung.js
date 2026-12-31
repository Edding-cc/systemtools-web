/* edding – Spielanleitung für Krakelkette (Fragezeichen in der Kopfzeile). Reines ES5, identisch in systemtools-web und WP-web.apps. */
ANLEITUNG({
  ziel: "Stille Post mit Bildern: Aus einem Satz wird ein Bild, aus dem Bild eine Beschreibung und daraus wieder ein Bild. Am Ende seht ihr, was davon übrig ist, und wählt eure Lieblinge.",
  ablauf: [
    "Es spielen **4 bis 10 Leute**. Alle beginnen gleichzeitig eine eigene Kette.",
    "**Satz:** Tippe einen der drei Vorschläge an oder schreib selbst einen Satz mit höchstens 120 Zeichen. Dafür hast du 40 Sekunden.",
    "Dann wandern alle Ketten eins weiter. Du siehst immer nur, was direkt vor dir kam.",
    "**Bekommst du einen Text,** malst du ihn. Dafür hast du 90 Sekunden.",
    "**Bekommst du ein Bild,** beschreibst du es in einem Satz. Dafür hast du 45 Sekunden.",
    "Bist du früher fertig, tippe auf **Fertig**. Mit **Doch noch ändern** kannst du zurück, solange andere noch arbeiten. Sind alle fertig, geht es sofort weiter.",
    "Jeder kommt in jeder Kette einmal dran, und jede Kette endet mit einer Beschreibung. Bei gerader Personenzahl malst du deshalb zuerst deinen eigenen Satz.",
    "**Auflösung:** Ihr seht gemeinsam Kette für Kette. Es geht von selbst weiter, der Gastgeber kann mit **Weiter** vorblättern.",
    "Nach jeder Kette gibst du einem Bild oder einer Beschreibung dein **Herz**."
  ],
  steuerung: [
    "Mal mit Finger, Stift oder Maus. Es gibt 12 Farben, vier Strichstärken, Radierer und Fülleimer.",
    "**Rückgängig** nimmt den letzten Schritt zurück, **Leeren** wischt alles weg. Auch das Leeren kannst du rückgängig machen."
  ],
  regeln: [
    "Schreib keine Wörter und Buchstaben ins Bild, sonst ist der Witz weg. Das prüft niemand, das ist Ehrensache.",
    "Ist die Zeit um, zählt, was bis dahin da ist. Hast du noch keinen Satz, nimmt das Spiel einen der drei Vorschläge.",
    "Gibst du nichts ab oder bist du länger als 25 Sekunden weg, wirst du übersprungen. Der Nächste bekommt dann, was vor dir kam.",
    "Der Chat ist nur in der Lobby, beim Auflösen und am Ende offen, damit niemand etwas verrät.",
    "Der Gastgeber kann beim Auflösen einzelne Bilder und Texte mit **ausblenden** verstecken. Ihre Herzen zählen dann nicht."
  ],
  punkte: [
    "Jedes Herz zählt einen Punkt für den, der das Bild gemalt oder die Beschreibung geschrieben hat.",
    "Du hast je Kette ein Herz und 25 Sekunden Zeit. Für Eigenes und für den Startsatz geht es nicht. Mit **Kein Herz** setzt du aus.",
    "Wer wie viele Herzen bekommen hat, seht ihr erst nach der Abstimmung."
  ],
  arten: [
    "**Online:** Jeder spielt am eigenen Gerät, mit Chat. Beitreten geht mit Code, Link oder QR-Code. Schaltet der Gastgeber **Fremde dürfen mitspielen** ein, steht die Runde auch unter „Offene Runden“.",
    "**Am Tisch:** genauso, nur ohne Chat.",
    "**Auf einem Gerät:** Ihr reicht das Gerät herum, auch ohne Internet. Dabei entsteht eine Kette nach der anderen, und ihr einigt euch je Kette auf ein Herz.",
    "Im **Spieleabend** zählen die Herzen für die Gesamtwertung.",
    "Der Gastgeber kann die Zeiten ändern: Satz und Beschreiben je 20 bis 120 Sekunden, Malen 30 bis 240 Sekunden."
  ],
  ende: [
    "Nach der letzten Kette gewinnt, wer die meisten Herzen hat. Bei Gleichstand gewinnen alle mit den meisten.",
    "Danach kannst du jede Kette noch einmal ansehen und ohne Namen **als Bild speichern**.",
    "Der Server löscht alles eine Stunde nach dem Spiel."
  ],
  online: true
});
