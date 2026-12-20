← [Inhaltsverzeichnis](README.md) · [16.2 CPU-Grenze](16-2-cpu-und-betrieb.md) · [Bewertung vom 03.11.](16-2-bewertung-02-11.md)

## 16. Bewertung der Nachtläufe am 20.12.2026

**Entschieden am 20.12.2026 (Nutzer): Die Abweichung vom Budget ist hingenommen. Solange Cloudflare keinen Lauf
abbricht, wird an den Nachtläufen nichts geändert.** Das Budget (Median ≤ 8 ms, P90 ≤ 10, keiner über 15; Leerlauf Median
um 5, P99 unter 10) bleibt der Maßstab für neue Schritte und wird nicht gelockert.

**Gemessen über die Nächte zum 14. bis 20.12.** (Telemetry je Aufruf, 420 Aufrufe, alle `ok`):

| Aufrufe | n | Median | P90 | P99 | höchstens | über 10 / 15 ms |
|---|---|---|---|---|---|---|
| arbeitend | 139 | 9 | 15 | 22 | 27 | 49 / 12 |
| arbeitend ohne DEN | 116 | 9 | 14 | 19 | 27 | 37 / 5 |
| Leerlauf | 281 | 4 | 7 | 15 | 16 | 10 / 1 |
| Leerlauf ohne DEN | 240 | 4 | 7 | 9 | 11 | 1 / 0 |
| Sync | 77 | 9 | 16 | 27 | 27 | 28 / 8 |
| Kaufliste (eine Nacht) | 15 | 10 | 13 | 19 | 19 | 7 / 1 |
| Spielzeit-Spitze, mit Anmeldung | 7 | 14 | 22 | 22 | 22 | 7 / 3 |

Anfang November lag der Median arbeitender Aufrufe bei 13–15 ms, mit 8–14 Aufrufen über 15 ms je Nacht
([Bewertung vom 03.11.](16-2-bewertung-02-11.md)); jetzt sind es 0–4.

- **Abbrüche:** `workersInvocationsAdaptive`, abgefragt am 20.12. für die Zeit ab dem 10.10., zeigt seit dem 17.10. `exceededResources` nur
  am **27.11. von 21:31 bis 21:35 UTC** (29 Aufrufe, DUS): die Import-Durchsicht der App, kein Cron, behoben mit f1f
  ([8.2](08-2-wunschlisten-import.md)). Davor liefen mindestens zwanzig Minuten lang Aufrufe mit einem P99 von meist 70 bis 180 ms je Minute
  unbehelligt. Das ist Duldung, keine Zusage.
- **DEN** trägt 7 der 12 Aufrufe über 15 ms bei 23 von 139 Aufrufen, erklärt die Abweichung aber nicht allein: P90 ohne DEN 14.
  Der Standort lässt sich nicht festlegen ([10.1](10-1-cron-cpu.md)).

**Damit geschlossen:** die „DEN-Abweichung", kleinere Portionen für Sync und Kaufliste, die Kaufliste als Action,
`ACCESS_RESTZEIT_MS` auf drei Minuten (geschätzt 1–3 ms weniger an der Spitze, verschöbe die Anmeldung) und die
kleinere Portion der Disc-Prüfung, falls sie am 28.12. (49 Spiele) über 10 ms liegt.

**Wieder aufgenommen** wird das Thema, wenn ein Cron-Aufruf abbricht. Die App meldet das als „Kette ohne Ausgang"
([Betriebswarnungen](16-2-betriebswarnungen.md)), still hinter der Glocke und nur 24 Stunden lang; fällt ein Fenster ganz aus,
nach 26 Stunden rot. Abbrüche bei der Nutzung der App meldet sie dort nicht. Ausgewertet wird eine Nacht nur noch bei einer Warnung oder auf Wunsch des Nutzers.
