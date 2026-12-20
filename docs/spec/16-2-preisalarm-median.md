← [Inhaltsverzeichnis](README.md) · [20g Preisalarm](16-2-preisalarm.md)

## 16. Umsetzungsreihenfolge – 20g-b relative Regel des Preisalarms

**Gebaut und deployt am 20.12.2026** auf `stufe-20g-b-relative-preisregel` (22 Meldungen vor und nach Migration 0055); eine
echte Meldung der neuen Art steht noch aus. Dritter Auslöser neben Allzeittief und Grenze,
Art `median`: ein Preis deutlich unter dem üblichen, auch wenn er kein neues Tief ist.

#### Die Regel

- **25 % unter dem üblichen Preis und mindestens 5 €** (Entscheidung des Nutzers vom 19.12.2026), genau auf der
  Grenze zählt. Je Reihe gerechnet; Mindesthistorie wie beim Allzeittief, 30 Tage und 3 Punkte.
- **Der übliche Preis ist der zeitgewichtete Median der letzten 30 Tage** (`medianPreis`,
  `src/domain/preisalarm.ts`), eine Treppe: Geschrieben wird nur bei Änderung, jeder Preis wiegt so viel, wie er
  gegolten hat. Der einfache Median der Punkte wöge Tage mit Bewegung schwerer und fände bei 20 % nur 136 statt
  165 Auslöser.
- **Nur beim Unterschreiten:** Lag schon der jüngste Preis der Reihe unter der Schwelle (beide Bedingungen
  zusammen), schweigt die Regel. Das Abfangen der höheren Store-Fassung gilt auch hier.
- **Bremse** (Entscheidung des Nutzers vom 20.12.2026): Gab es zu Release und Kanal in den letzten 30 Tagen eine
  Meldung – gleich welcher Art, auch abgehakt oder entfallen –, entsteht eine neue median-Meldung nur zu einem
  Preis **unter dem tiefsten gemeldeten** (`tiefsterGemeldeter`, `BREMSE_TAGE`). Meldungen zu verworfenen Angeboten
  zählen nicht. Anlass: Ein Spiel meldete im Nachspiel 17,14 €, 13,92 €, 15,10 € und 15,11 €. Sie ist eine Ausnahme
  von „keine Sperrfrist" und „kommt der Preis wieder, meldet er neu", **nur für diese Regel**; Allzeittief und
  Grenze bleiben unberührt. Hingenommen: Entfällt eine median-Meldung ungesehen, weil das Angebot in einem Lauf
  fehlt, bleibt derselbe Preis bis zu 30 Tage still.
- **Bei gleichem Preis** trägt das Tief vor dem Median vor der Grenze. Eine offene Meldung folgt dem Preis und
  entfällt wie jede andere; gebremst werden nur neue.

#### Schreibweg und Anzeige

- **Migration 0055** baut `preis_alarm` neu auf, weil der CHECK auf `art` nur zwei Werte erlaubte. Der Deploy-Job
  hält die Zeilenzahl aus dem Dump gegen die danach; `preis_alarm` steht deshalb in `scripts/sicherung-pruefen.sh`.
  Schreibt ein Preislauf genau zwischen Export und Zählung, bricht der Job ab – dann wiederholen.
- **Keine neue Abfrage im Preisschritt:** Punkte und Meldungen las die Lage schon. Markt-Portion 1 450 statt 1 445,
  Store-Portion 1 710 statt 1 700 Zeilen (`test/lesekosten.spec.ts`). `/api/releases/:id/preise` liest mit einer
  zweiten Anweisung die früheren Meldungen (6 Zeilen, ohne Meldung 0).
- **Glocke:** „Markt 23,85 € · 32 % unter dem üblichen Preis von 34,99 €".
- **Feld „Preisalarm unter":** der höchste Preis, bei dem Allzeittief oder Median melden, mit der Regel dahinter;
  bremst eine frühere Meldung, „tiefer als die zuletzt gemeldeten …". Liegt die Reihe schon unter der Schwelle, steht
  dort nur der Wert des Allzeittiefs. Auslöser und Anzeige laufen im Test gegeneinander. Zu wenig verspricht das Feld
  bei offener Meldung und wenn eine entfallene zu einem tieferen Preis wiederkäme.

#### Gemessen

**Schwellen, am 19.12.2026**, lesend, auf 399 Reihen im Alarmkanal der 315 Releases mit offener Absicht und
Preisreihe; gezählt ist nur, was das Allzeittief nicht meldet und dessen voriger Preis noch über der Schwelle lag:

| Schwelle, Ersparnis gegen den Median | Auslöser 04.11.–18.12. | gerechnet je Tag, wenn alle Reihen 30 Tage alt sind |
|---|---|---|
| 20 %, ohne | 68 | 6,2 |
| 20 %, ab 5 € | 31 | 2,8 |
| 25 %, ohne | 44 | 4,0 |
| 25 %, ab 5 € | 27 | 2,5 |
| 30 %, ab 5 € | 24 | 2,2 |
| zum Vergleich: Allzeittief | 17 | 1,6 |

Die Spalte rechts ist eine Hochrechnung über Reihentage, keine Messung. Scharf waren 102 der 399 Reihen, bis zum
31.12. werden es 307 (Wunschlisten-Import vom 27.11.). Eine Messung vom 06.11. fand 12 Auslöser in einer Nacht (ein
Store-Sale, Mindestalter 30 Tage).

**Nachgespielt am 20.12.2026** mit `alarmPruefen` und der Abfrage der Lage samt Lebenslauf der Meldungen, ohne Haken
und eigene Grenzen, 04.11.–19.12., immer ab 5 €:

| Schwelle | Meldungen ohne Bremse | mit Bremse |
|---|---|---|
| 20 % | 55 | 46 |
| **25 %** | 51 | **44** |
| 30 % | 48 | 42 |
| 40 % | 39 | 36 |
| 50 % | 32 | 30 |
| nur Allzeittief | 21 | 21 |

Die 44 stammen aus dem gebauten Code, die übrigen Werte der rechten Spalte aus einer vereinfachten Bremse im
Mess-Skript (dort 43 bei 25 %). Von den 44 sind 24 `median`, an 20 Releases (Händler 5, Markt 13, Store 6), höchstens
4 Meldungen am Tag. **Die vollständige Liste** ohne Bremse hat der Nutzer am 20.12.2026 gesehen und daraufhin die
Bremse entschieden. Der erste Lauf meldet bei unveränderten Preisen nichts; 5 Reihen liegen schon unter der Schwelle.

#### Offen

- **Prozentwert in den Einstellungen mit Vorschau** („in den letzten Wochen wären das so viele Meldungen gewesen"):
  Wunsch des Nutzers vom 20.12.2026, gebaut **nur wenn nötig** – nach den echten Meldungen im Januar 2027. Zwischen
  20 % und 30 % liegen im Nachspiel nur 4 Meldungen. Die Vorschau müsste der Browser rechnen: rund 5 100 Punkte, 150 KB,
  in Node 60 bis 80 ms.
- **Die Listen zeigen weiter den Händlerpreis**, wenn ein günstigeres Marktangebot meldet: `COALESCE` Händler vor
  Markt in `src/db/plan.ts`, `src/db/sammlung.ts` und `v_luecken`, so entschieden am 16.12.2026
  ([13.1](13-1-spieldetail.md)). Am Code belegt. Mit dieser Regel fällt es öfter auf; ob sich der Vorrang ändert,
  entscheidet der Nutzer.
