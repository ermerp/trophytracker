← [Inhaltsverzeichnis](README.md) · [16.4 Finale Stufen](16-4-finale-stufen.md) · [Stufe 1](16-4-sammlung-finalisieren.md)

## 16.4 Finale Stufe 1 – der Scan-Durchgang (ab 28.11.2026)

**Stand 28.11.2026:** Scanner gebaut und deployt in f1g (Karten je Fall, Ton/Vibration, letzte Scans), f1h (Collection-Disc als Exemplar je Spiel mit gleichem Code, Abschnitt 3) und f1i (IGDB-Bundle in Fall 3), [9.1](09-1-scanner-am-handy.md). Durchgang: PS3, PS4, PS5 und Vita gescannt (46 / 40 / 19 / 7 Discs), **offen sind die fünf Collections** (drei PS3: God of War, Metal Gear Solid Legacy, Far Cry Wild Expedition – die falsch angelegten Collection-Spiele und die codelose Disc an God of War II hat der Nutzer gelöscht –, zwei PS4). Von den zwölf alten Codes in `unresolved_scan` sind **zwei** übrig. **f1j deployt am 29.11.2026** ([9.1](09-1-scanner-am-handy.md)): fehlende Bundle-Spiele ankreuzbar, „+ weiteres Spiel dieser Hülle" bei bekanntem Code. Wolfenstein (New Order lag nur in der Zuordnung) ist erfasst. **Abgeschlossen am 29.11.2026:** alle Collections erfasst und lesend geprüft, der letzte alte Code (Fehlscan) mit der Tabelle `unresolved_scan` entfernt (f1k, 9.3). **Ursprünglich als nächster Schritt geplant:** nach den Collections die zwei Codes lesend auflisten und mit dem Nutzer durchgehen, dann `unresolved_scan` in zwei Deployments entfernen, dann der Prüfbericht.

**Befunde aus dem Durchgang, offen:**

1. Der Abgleich übergeht eine Zahl im eBay-Titel – „Call of Duty 4 Modern Warfare" traf „Call of Duty Modern Warfare" (2019), CoD 4 stand gar nicht in der Sammlung; ein Fall, erst bei einem zweiten messen (9.3).
2. Baldur's Gate III steht in „Letzte Scans" als „abgebrochen", obwohl Disc und Mapping richtig angelegt sind – nicht belegt, ein erneuter Scan klärt es.
3. `.nav` ist content-box: auf dem Gerät 99 px statt 81, `main` hält unten 89 frei.
4. `release_angelegt` im `vorhanden`-Pfad von `POST /api/games` trägt den Text „für einen Listeneintrag".
5. **Erledigt** (am 26.12.2026 am Code geprüft): Jeder IGDB-Abruf und die Anmeldung bei Twitch haben eine Zeitgrenze (`IGDB_ZEITGRENZE_MS`, zehn Sekunden).
7. **Erledigt (f1x, 10.12.2026):** Die Plattform der Hülle kam aus `neuestePlattform` des IGDB-Bundles, nicht aus der Box – eine PS4-Doppelbox bekam zwei PS5-Releases (der Nutzer korrigierte sie von Hand, der Code hängt seither an keinem Release). Seit f1x gilt die Vorrangfolge aus [9.1](09-1-scanner-am-handy.md), auch für Fall 3. Weil der Code an keinem Release mehr hängt, wählt der Nutzer beim erneuten Scannen der Box einmal PS4 von Hand; danach lesend prüfen.
8. Die automatische Erstsuche der Anlegen-Karte kann eine schneller getippte eigene Suche überschreiben (`suchen` verwirft ältere Antworten nicht) – beim Bau von f1x per Skript zweimal, von Hand unwahrscheinlich.
9. Ohne Kamera verdeckt „Code eintippen" bei 360 px teilweise „Kamera starten" (headless gesehen, auf dem Handy mit Kamera nicht belegt).
6. Der Lesekosten-Test „Trophäen eines Spiels (19b)" scheiterte einmal im Volllauf, sonst grün.

**Für den Prüfbericht vorgemerkt (29.11.2026, Wunsch des Nutzers):** getrennte DLC-Trophäenlisten (Beispiel *HITMAN 2 Expansion*, ein Release trägt genau eine Liste) und eine IGDB-Id an mehreren Spielen. Gezählt am 07.12.2026: eine echte Zusatzliste, keine doppelte IGDB-Id – kein Nachtrag ([16-4-pruefbericht.md](16-4-pruefbericht.md)).
