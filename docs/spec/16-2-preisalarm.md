← [Inhaltsverzeichnis](README.md) · [16.2 offene Stufen](16-2-offene-stufen.md)

## 16. Umsetzungsreihenfolge – 20g Preisalarm

**Gebaut am 30.10.2026** auf `stufe-20g-preisalarm`, vorgezogen vor Index-Nachtrag, 18m-b und die
Neubewertung (Entscheidung des Nutzers vom 30.10.2026). **Deployt am 03.11.2026** nach der
Nachtauswertung ([16-2-offene-stufen.md](16-2-offene-stufen.md)); der erste Abendlauf, der Meldungen schreiben
kann, ist der des 03.11.: alle Läufe grün, 87 Portionen, Median 3 ms, höchstens 18, eine Meldung
([16-2-naechte-2.md](16-2-naechte-2.md)).

Die Glocke in der Kopfzeile meldet einen Preis, der zu einer offenen Absicht passt.

#### Kanal

**Der Kanal folgt der Absicht** (Entscheidung des Nutzers vom 09.10.2026), für Alarm *und*
Anzeige: Disc-Fassung `ja` → Gebrauchtpreis; `nein` oder „physisch nicht gewünscht" (verworfener
Kauf, [5.3](05-3-luecke-verwerfen.md)) → Store-Preis; `unbekannt` → **zur Lesezeit** (Entscheidung
vom 11.10.2026): Gebrauchtzweig, sobald eine Gebrauchtreihe besteht, sonst Store. Nichts davon ist
gespeichert (`alarmKanal`, `src/domain/preisalarm.ts`). Der Schritt des anderen Kanals meldet für
dieses Release nichts.

Reichweite am 09.10.2026 über die 60 Releases mit offener Absicht: 48 mit `ja`, 12 mit `unbekannt`,
0 mit `nein`. **Am 30.10.2026:** 51 im Gebrauchtzweig, **8 im Store-Zweig**, 1 ohne Reihe im
eigenen Kanal. Gebaut ist der Store-Zweig trotzdem von Anfang an – in der
finalen Stufe 1 tragen 113 der 157 offenen Releases den Befund „eBay kennt kein Angebot".

#### Zwei Auslöser, eine Meldung

1. **Grenze** am Release, „Preisalarm unter … €". **Sie sitzt am Release, nicht an der Absicht**
   (Entscheidung vom 30.10.2026): Ein Wunsch auf der Kaufliste ist eine Kopie, der Wunsch bleibt
   offen – zwei Grenzen hätten keine Regel. Wirksam und sichtbar nur bei offener Absicht. Ohne eigene Grenze
   zeigt das Feld den **automatischen Wert** (Entscheidung vom 16.12.2026, f2l; vorher leer): den
   höchsten Preis, bei dem das Allzeittief meldet. Er wird bei der Anzeige gerechnet (`automatik`,
   `frontend/src/spieldetail/preisautomatik.ts`, gegen `alarmPruefen` getestet) und **nie
   gespeichert**: Antippen und Verlassen schreibt nichts, Überschreiben setzt eine eigene Grenze, „auf
   automatisch" nimmt sie zurück. Haben Händler und Markt je eine Schwelle, steht die höhere im
   Feld, der Text nennt beide; vor dem Anlauf steht, ab wann es den Wert gibt. Eine eigene Grenze
   schaltet das Allzeittief nicht ab. Eine globale gespeicherte Vorbelegung bleibt verworfen: 29
   der 41 Reihen auf der Wunschliste standen am 09.10. unter 15 €, sie löste sofort 29 Meldungen aus. Gemessen wird am
   tiefsten aktuellen Preis des Kanals. **Sie meldet beim Unterschreiten** und wird erst wieder
   scharf, wenn der Preis über die Grenze zurückgeht – oder die Grenze neu gesetzt wird
   (`preis_grenze_am`). **Eine neue Grenze über dem aktuellen Preis meldet beim nächsten Preislauf**
   (Entscheidung vom 30.10.2026); das Feld sagt dann gleich „liegt schon darunter".
2. **Allzeittief**, je Reihe gerechnet – Händler und Markt werden nie verrechnet (Abschnitt 6):
   **Mindesthistorie 30 Tage** seit dem ersten Punkt der Reihe, **mindestens 3 Punkte** mit dem
   neuen, **Mindesttiefe 10 %** unter dem bisherigen Tief. Gezählt in Tagen, nicht in Punkten – eine
   Reihe mit wenigen Punkten ist ein stabiler Preis. Verworfene Angebote (20h) zählen beim Tief
   nicht mit, wie im Diagramm.

**Höhere Store-Fassung (Nachtrag 20j-d):** Der Alarm rechnet mit dem **geltenden** Preis – auch dem
einer höheren Fassung ([7.4](07-4-store-produktwahl.md)). **Beim ersten Lauf nach dem Deploy wird das
Allzeittief einmal abgefangen** (Entscheidung des Nutzers vom 06.12.2026): Stammt der neue Preis von
einer höheren Fassung und trägt noch kein früherer Store-Punkt des Release eine Produkt-Id – alle
Punkte stammen also aus der Zeit vor Migration 0046 –, meldet er kein Tief; ein Sale der teureren
Fassung wäre sonst ein Wechsel der Reihe, kein Tief. Kein Datum, keine Marke, aus den Daten
abgeleitet; ab dem zweiten Lauf normal. **Die Grenze wird nicht abgefangen.** Eine Meldung zu einer
höheren Fassung nennt deren Namen (`preis_alarm.fassung_name`, in der Glocke ohne den Spieltitel).
Am 06.12.2026 hätten 46 Releases gewechselt, fast alle mit offener Absicht, genau eines mit Grenze.

**Je Release und Kanal eine Meldung mit dem tiefsten Preis** (Entscheidung vom 30.10.2026), nicht
eine je Reihe: Am 18.10. fiel derselbe Preis in Händler- und Marktreihe desselben Titels – das wären
zwei Zeilen für ein Angebot gewesen. Bei Gleichstand zwischen Grenze und Tief trägt das Tief.

**Warum eine Mindesttiefe:** Ohne sie feuert allein die Händlerreihe rund 20-mal je Nacht – ihre
neuen Tiefs liegen im Median 3,7 % unter dem bisherigen, zwei Drittel flacher als 5 %
([7.3](07-3-ebay-reihen.md)). Gemessen am 09.10.: mit 10 % 2,5 Meldungen je Nacht statt 5,8, 12 der
15 aus der Marktreihe. **Nachgerechnet am 30.10.2026** auf den Reihen der offenen Absichten (ohne die
30-Tage-Hürde): 23 Auslöser in 23 Nächten (07.–29.10.), höchstens 4 in einer Nacht, 16 aus dem
Markt, 7 vom Händler, 0 aus dem Store.

**Wann es scharf wird:** Die ersten Punkte mit Kanal stammen vom 03.10. (Store) und 04.10.
(Gebraucht). **Gemessen am 03.11.2026** für den ersten Abendlauf damit: **18 der 85** Reihen im passenden
Kanal sind scharf (am 30.10. waren 12 gerechnet), die übrigen 67 werden es bis zum 23.11. – 8 davon fehlt
noch der dritte Punkt. Ein Release mit offener Absicht hat keine Reihe im eigenen Kanal.

**Die Liste vor dem ersten Lauf** (CLAUDE.md, automatischer Schreibpfad), dem Nutzer am 03.11.2026
vorgelegt: Gerechnet mit `alarmPruefen` und der Bedingung von `lageAnweisungen`, lesend gegen die
Produktion. Grenzen gibt es vor dem Deploy keine, also keine Grenz-Meldung. Von den 18 scharfen Reihen
liegt **keine unter ihrer Schwelle**; vier stehen auf ihrem Tief und meldeten bei weiteren 10 %. Die 30
Abendläufe bis zum 02.11. nachgespielt: keine Meldung (Mindesthistorie). Gegenprobe ohne die 30-Tage-Hürde:
24 Meldungen vom 06. bis 31.10., höchstens 4 an einem Abend – das Nachspielen trifft also. Die Liste selbst
sind Nutzerdaten und steht nicht hier.

#### Wo gerechnet wird

**Im Preisschritt selbst**, nicht als eigener Cron-Schritt: Er ist der einzige Zeitpunkt, an dem
sich etwas ändern kann, und „die Nebenwirkung gehört an den Schritt". Seit 20i und 20j sind das die
Portionsrouten der Preisläufe (`POST /api/sync/markt/ergebnisse`, `/store/ergebnisse`), nicht die
Nachtfenster. Der Lese-Batch liest dazu die Lage der Releases mit offener Absicht (drei Anweisungen,
`PreisalarmRepository.lageAnweisungen`), `alarmPruefen` entscheidet, und höchstens eine Anweisung je
Release kommt **ans Ende** desselben Schreib-Batches. Sie scheitert nicht (`INSERT OR IGNORE`, UPDATE
mit Bedingung); täte sie es doch, bleibt die Portion fällig wie bei jedem anderen Fehler im Batch.

**Portion:** Mit der Meldung sind es beim Markt bis zu acht Anweisungen je Release, sechs Releases
wären 52 gewesen. **`MARKT_JE_POST` ist seit 20g 5** (5 × 8 + 4 = 44), rund 87 statt 72 Portionen je
Tag. Beim Store bleiben es 10 (10 × 4 + 4 = 44).

**Lesekosten** (`test/lesekosten.spec.ts`, Bestand von einem Jahr: 60 Absichten mit je drei Reihen zu
120 Punkten, gemessen am 30.10.2026, Ausgang gegen `main` im eigenen Worktree): Markt-Portion mit
Absicht 1 400 statt 110 Zeilen, ohne Absicht 130 statt 105, Store-Portion 1 500 statt 130, Glocke 100,
Spieldetail 42 statt 36. Die Lage liest die Punkte der Reihen und wächst mit ihnen – am 30.10. haben
die Reihen der offenen Absichten im Mittel 13 Punkte.

#### Wie eine Meldung lebt

`preis_alarm` (Migration 0037): höchstens **eine offene je Release und Kanal** (eindeutiger
Teilindex). Keine Sperrfrist (Entscheidung vom 11.10.2026). **Die offene Meldung folgt dem aktuell
tiefsten Preis des Kanals** (Entscheidung vom 06.11.2026, „wenn weg, dann weg"):

- **Jeder tiefere Preis ersetzt sie**, auch wenn er selbst nicht ausgelöst hätte; ein gleicher lässt
  sie stehen. Ein Preis, der dreimal fällt, meldet einmal mit dem tiefsten Stand.
- **Ist der gemeldete Preis weg, entfällt sie** (`entfallen_am`): teurer als gemeldet oder gar kein
  Preis mehr im Kanal. Gilt nur für einen Lauf, der wirklich gefragt hat: eine übersprungene Portion,
  ein unlesbarer Store-Befund ändern nichts.
- **Ausnahme Grenze:** Liegt der Preis noch unter der Grenze, bleibt die Grenz-Meldung und zeigt den
  neuen Preis. Sie stimmt weiter, und entfiele sie, käme keine neue: Die Grenze wird erst über ihr
  wieder scharf.
- **Gleicher Preis, anderes Angebot:** Die Meldung bleibt und bekommt die Angebots-Id, denn das
  Verwerfen (20h) trifft sie darüber.
- **Kommt der Preis wieder, meldet er neu** (Entscheidung vom 06.11.2026): Das Entfallen hat keine
  Karenz, ein Angebot, das eBay in einem Lauf nicht liefert, nimmt die Meldung mit. Sieht ein späterer
  Lauf denselben oder einen tieferen Preis – eine Grenz-Meldung: wieder unter der Grenze –, entsteht
  eine neue mit Art und Vergleichswert der alten; der Auslöser allein sähe das nie, der Punkt steht
  schon in der Reihe. **Nicht** nach einem Haken und **nicht** nach dem Verwerfen: Maßgeblich ist die
  jüngste Meldung des Kanals, ist sie quittiert oder ihr Angebot gesperrt, gibt es kein Wiederkommen; ein anderes Angebot zum selben Preis ist nach dem Verwerfen trotzdem ein neues Tief, weil das verworfene nicht zur Reihe zählt. Ein Angebot,
  das jeden zweiten Lauf fehlt, meldet deshalb jedes Mal neu; die Meldungen von vor dem 06.11. folgen
  ab dem ersten Abendlauf danach.

- **Quittiert wird über den Haken** (Entscheidung vom 30.10.2026). Der Titel führt ins Spieldetail,
  ohne zu quittieren.
- **Der Haken lässt sich zurücknehmen** (`POST /api/preisalarme/:id/zuruecknehmen`, gebaut am
  06.11.2026) – an zwei Stellen. In der Tafel behält die Zeile ihren Platz, kleiner, der Titel bleibt
  Link, dazu „gesehen" und „Rückgängig", solange die Startseite steht. **Im Spieldetail** steht unter dem Grenzfeld „Preisalarm … € gesehen · Rückgängig", **15 Tage**
  nach dem Haken (`GESEHEN_TAGE`), aus der Datenbank, also auch nach dem Neuladen; nur bei offener
  Absicht und nur, solange zu Release und Kanal keine neuere Meldung folgte. Die 15 Tage sind die
  Länge eines Store-Sales: 31 von 31 abgeschlossenen am 06.11.2026 lagen bei 14 oder 15 Tagen, alle
  aus den ersten fünf Wochen der Reihen, Sales wie um Weihnachten sind nicht dabei. Die Zeile zählt
  nicht an der Glocke und geht von selbst. Gibt es eine neuere offene Meldung, antwortet die Route
  `409`. Den Preis korrigiert der nächste Preislauf: Ist der Sale vorbei, entfällt die Meldung wieder.
- **Stammt die Meldung aus einem später verworfenen Angebot (20h), entfällt sie** (`entfallen_am`).
  Der danach tiefste Punkt löst keine neue aus – er stand schon da. **Die Rücknahme des Verwerfens
  stellt sie wieder her**, wenn zu Release und Kanal inzwischen keine andere offen ist.
- **Ohne offene Absicht** fällt eine Meldung zur Lesezeit aus der Glocke.
- **Kein Ereignis** für eine Meldung („kein Ereignis je Preis", 8.5) und keins fürs Quittieren. Die
  Grenze ist ein Feld des Releases und protokolliert als `release_geaendert`.
- `preis_alarm` wird exportiert: Ohne sie stünden nach einer Wiederherstellung alle quittierten
  Meldungen wieder offen da (14.2).

#### Oberfläche

**Ton Türkis `--preisalarm` (#39b5a4)** – eine gute Nachricht, keine wartende Arbeit. Gold liegt zu
nah am Warn-Gelb (Vorgabe vom 18.10.2026), das Grün von „am Spielen" ist zugleich PS Vita und wäre
neben einem Vita-Kennzeichen doppeldeutig (Entscheidung vom 30.10.2026, am Prototyp). **Die Glocke
wird türkis**, sobald ein Preisalarm offen ist: Rangfolge Rot → Preis → Posten → zur Kenntnis
([13.2](13-2-darstellungsregeln.md)). Die Gruppe „Preise" steht in der Tafel zwischen „Handeln" und
„Offene Posten": Titel mit Plattform, darunter Reihe, Preis und Grund, rechts der Haken. Das Feld
„Preisalarm unter … €" steht in der Release-Karte unter den Preisen und sagt, für welchen Kanal es
gerade gilt.

#### Offen, ausdrücklich

- **Die relative Regel** wird gebaut als Nachtrag 20g-b: **25 % unter dem Median und
  mindestens 5 €** (Entscheidungen des Nutzers vom 19.12.2026). Der Median ist der zeitgewichtete der letzten 30 Tage (Treppe):
  Geschrieben wird nur bei Änderung, der einfache Median der Punkte wiegt Tage mit Bewegung schwerer
  und fände bei 20 % nur 136 statt 165 Auslöser. **Gemessen am 19.12.2026**, lesend, auf 399 Reihen im Alarmkanal der 315
  Releases mit offener Absicht und Preisreihe; gezählt ist nur, was das Allzeittief nicht meldet und
  dessen voriger Preis noch über der Schwelle lag:

  | Schwelle, Ersparnis gegen den Median | Auslöser 04.11.–18.12. | gerechnet je Tag, wenn alle Reihen 30 Tage alt sind |
  |---|---|---|
  | 20 %, ohne | 68 | 6,2 |
  | 20 %, ab 5 € | 31 | 2,8 |
  | 25 %, ohne | 44 | 4,0 |
  | 25 %, ab 5 € | 27 | 2,5 |
  | 30 %, ab 5 € | 24 | 2,2 |
  | zum Vergleich: Allzeittief | 17 | 1,6 |

  Heute sind 102 der 399 Reihen scharf, bis zum 31.12. werden es 307 (Wunschlisten-Import vom 27.11.).
  Die Spalte rechts ist eine Hochrechnung über Reihentage, keine Messung. Eine Messung vom 06.11. fand
  12 Auslöser in einer Nacht (ein Store-Sale, Mindestalter 30 Tage); hier sind es höchstens 4 am Tag.

#### Plan 20g-b – relative Regel (vom Nutzer freigegeben am 19.12.2026, noch nicht gebaut)

- **Auslöser** in `alarmPruefen`, dritte Art `median`, je Reihe: mindestens 30 Tage alt und 3 Punkte (wie das
  Allzeittief), Preis ≤ 75 % des zeitgewichteten 30-Tage-Medians und mindestens 5 € darunter. Er meldet nur
  beim Unterschreiten: Lag schon der vorige Preis unter der Schwelle, schweigt er. Bei gleichem Preis trägt
  das Tief, dann der Median, dann die Grenze. Entfallen, Wiederkommen, Haken und Verwerfen bleiben wie heute.
- **Migration:** `preis_alarm` neu aufbauen, weil der CHECK auf `art` nur `tief` und `grenze` erlaubt (22 Zeilen
  am 19.12., Zeilenzahl vorher und nachher im Deploy-Log, erwartet Gleichheit). Abwärtskompatibel.
- **Keine neue Abfrage:** Die Lage liest die Punkte der Reihen schon.
- **Oberfläche:** Glocke „32 % unter dem üblichen Preis von … €"; das Feld „Preisalarm unter" zeigt den höchsten
  Preis, bei dem eine der Regeln meldet, und nennt sie. Prüfen, ob die Liste neben der Meldung den teureren
  Händlerpreis zeigt ([16.4](16-4-finale-stufen.md)).
- **Vor dem Deploy:** das Nachspielen mit dem echten Code und die vollständige Liste für den Nutzer. Mit dem
  Mess-Skript: 27 Meldungen an 22 Releases vom 04.11. bis 18.12. (Händler 6, Markt 15, Store 6), höchstens 4 am Tag;
  6 Reihen liegen heute schon darunter und melden nicht.
