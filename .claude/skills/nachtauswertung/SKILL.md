---
name: nachtauswertung
description: Eine Nacht der Cron-Fenster auswerten (CPU je Schritt, Standort, Leerlauf, gelesene Zeilen, Preisläufe) und in docs/spec/16-2-naechte-*.md eintragen. Nutzen, wenn die App einen Abbruch oder Ausfall des Crons meldet oder der Nutzer nach einer Nacht fragt – nicht mehr täglich.
---

# Nachtauswertung

Die Regeln stehen in CLAUDE.md unter „CPU-Grenze respektieren“ und „Zeilenlese- und Schreibgrenze“: messen statt schließen, Nächte nur je Standort vergleichen, Budget aus 16.2. Hier steht nur der Ablauf.

## 1. Zeitpunkt prüfen

`date -u`. Die Nacht endet um 05:00 UTC. Vorher ist die Auswertung unvollständig, und dann sagst du das statt zu werten. Die Telemetry hält rund sieben Tage, ältere Nächte gehen nicht mehr.

## 2. Zahlen holen (nur Betriebszahlen, keine Nutzerdaten)

```bash
node scripts/nacht.mjs <JJJJ-MM-TT>            # Kennzahlen; CLOUDFLARE_API_TOKEN steht in der Umgebung
node scripts/nacht.mjs <JJJJ-MM-TT> --liste    # bei Ausreißern: jeder Aufruf mit Schritt, CPU, Standort – die Liste steht VOR den Kennzahlen
npx wrangler d1 info trophytracker             # rows_read_24h / rows_written_24h – rollierend, kein Tageszähler
```

Die Ausgabe liest du ganz, ohne `tail` oder `grep`.

## 3. Bewerten

- **Abbrüche zuerst:** Nur ein abgebrochener Cron-Aufruf (nicht `ok`, `exceededResources`) ist ein Anlass, etwas zu ändern. Die Abweichung vom Budget ist hingenommen (`docs/spec/16-2-bewertung-20-12.md`, dort die Vergleichswerte): nennen, keine Optimierung vorschlagen.
- **Budget** (16.2): Leerlauf Median um 5 ms, P99 unter 10. Arbeitende Aufrufe Median ≤ 8, P90 ≤ 10, keiner über 15. Jeden Aufruf über 10 ms nennst du mit Schritt, Uhrzeit und Standort.
- **Vergleich mit Vornächten nur am selben Standort** (`coloCode`). Die Vornächte stehen in der neuesten `docs/spec/16-2-naechte-*.md`.
- **`rows_read_24h`** gegen den Vortag. Wächst die Zahl ohne Import oder Deploy, benennst du die Ursache stündlich aus `d1AnalyticsAdaptiveGroups` (im Skript enthalten). „Wird schon passen“ ist keine Ursache.
- **Preisläufe** (Block im Skript): Start, Dauer, Ergebnis, Verspätung gegen den Plan. Startet ein Lauf nach Mitternacht, zählen seine Zeilen im PSN-Fenster mit.
- **Anmeldung:** `refresh` oder `zugang_abgelaufen`? Die Frist des Refresh-Tokens liest du nach (`SELECT refresh_expires_at FROM psn_credentials`, nur diese Spalte) und vergleichst sie mit der Erinnerung „Projektstand“: Sony setzt sie ohne Ankündigung neu.
- Was in der Erinnerung „Projektstand“ als Beobachtung für diese Nacht steht, prüfst du ausdrücklich, mit Ja oder Nein und der Zahl dazu.

## 4. Eintragen

- **Ort:** die neueste `docs/spec/16-2-naechte-*.md`. Liegt sie über rund 15 KB, legst du die nächste Nummer an. Sie bekommt die Kopfzeile mit Verweisen wie die Vorgängerin, und `docs/spec/README.md` verweist auf sie.
- **Form wie die Nächte davor:** Überschrift `#### Nacht zum TT.MM.JJJJ`, ein Satz mit Aufrufen, Ausgang, Standorten und dem Zeitpunkt der Auswertung. Darunter eine Tabellenzeile (Sync Median (min–max) über 10/15, Spielzeit, Leerlauf PSN/Wartung, Zeilen PSN/Wartung), danach Stichpunkte nur zu Abweichungen.
- **Keine Titel, keine Nutzerdaten**, nur Zahlen. Das Repository ist öffentlich.
- Die Changelog-Zeile kommt mit dem Wrap-up, nicht je Nacht.

## 5. Berichten

Dem Nutzer die Tabellenzeile und die Abweichungen nennen, dazu jede Beobachtung aus dem Projektstand mit ihrem Ergebnis. Erledigte Beobachtungen streicht der Wrap-up aus der Erinnerung.
