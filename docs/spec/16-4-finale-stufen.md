← [Inhaltsverzeichnis](README.md)

## 16. Umsetzungsreihenfolge – die finalen Stufen

Fünf Stufen zum Abschluss, **bewusst ohne Nummer** (Entscheidung des Nutzers vom 02.10.2026): Es ist offen, ob weitere Funktionsstufen dazukommen. Sie laufen in dieser Reihenfolge, nachdem die offenen Teile von Stufe 20 abgeschlossen sind ([16.2](16-2-offene-stufen.md)); die Nummern 1–5 gelten nur innerhalb dieses Blocks.

**Warum diese Reihenfolge.** Der erste Entwurf stellte die Oberflächenprüfung vor die Finalisierung der Sammlung. Der Nutzer hat eingewandt, dass ihm dann das Material fehlt – und das sticht. Die 22 Ansichten zerfallen nämlich in zwei Gruppen, die **entgegengesetzte** Datenlagen brauchen:

- **Arbeitsansichten** (`/scannen`, `/import`, `/pruefliste`, `/zuordnung`, `/ohne-zuordnung`, `/igdb`, `/pruefen`, Block B der Lücken) brauchen offenes Material. Nach der Finalisierung lassen sie sich gar nicht mehr ernsthaft prüfen, ohne Arbeit zu erfinden – neun ungelesene Wunschlisten und 157 offene Disc-Fragen sind das letzte echte Material.
- **Leseansichten** (`/start`, `/sammlung`, `/spiel/:id`, die vier Listen, `/erscheint-bald`, `/aenderungen`, `/einstellungen`) sehen auf unvollständigen Daten falsch aus.

Deshalb trägt Stufe 1 die Usability-Arbeit an den Arbeitsansichten mit, und Stufe 2 beschränkt sich auf die Leseansichten. So wird keine Ansicht auf der falschen Datenlage beurteilt.

#### 1. Die Sammlung finalisieren

Nächster Schritt (06.12.2026): f1l, 20j-c, 20j-d, 20j-c-b und f1e-b sind deployt; zuerst den ersten Store-Lauf nach 20j-d lesen, dann 20j-e bauen ([16-4-einstellungen.md](16-4-einstellungen.md)). Weiter mit dem Bestand: den Befund „2 gegen II“ und deutsche Namen lesend messen (Befunde in 16-4-einstellungen.md). Glocke am 06.12. bis auf die Backlog-Kandidaten leer; die arbeitet der Nutzer in der Anwendung ab. **Offen, klein:** `PlanRepository.anlegen` schreibt das Ereignis in einem zweiten Aufruf nach dem INSERT statt im selben Batch (gegen 8.5, Befund vom 06.12.2026, betrifft jeden Weg über `POST /api/plans`); diese Datei liegt über 15 KB und ist aufzuteilen.

Alles erfassen, was fehlt – per Barcode oder von Hand (Stand 02.10.2026: 53 Discs erfasst) –, die restlichen **neun** Wunschlisten importieren (2019 bis 2026 und `Spiele.txt`, rund 274 Titelzeilen; bis 27.11.2026 stand hier „zehn von dreizehn", gezählt sind am 27.11. neun Dateien neben den drei importierten), und die Datensätze gemeinsam durchgehen.

**Import abgeschlossen (27.11.2026):** alle zwölf Listen, 241 Zeilen in den neun neuen (200 übernommen, 25 übersprungen, 16 schon vorhanden), danach 298 offene Wünsche; lesend geprüft, die Fehlgriffe (ein DLC statt des Remakes, falsche PS3-Fassungen, eine Doppelung) hat der Nutzer in der Anwendung korrigiert. Vorher gebaut: f1a (Besitz am Ziel-Release – Disc oder Kauf, nicht PS Plus –, Plattform zur Zeit der Liste, Jahresabstand zur Durchsicht), f1b (Wortanfang-Suche, ähnliche Wünsche), f1d (Treffer nennt Wunschliste und Sammlung); währenddessen f1e (Jahreszeile ist Überschrift) und f1f (CPU der Durchsicht, 8.2). **f1e-b (deployt am 06.12.2026, Merge `50acee9`; Produktion: 27 Kandidaten):** Ein offener Wunsch am selben Release nimmt den Titel aus den Backlog-Kandidaten, „auf die Wunschliste" bei reinem PS-Plus-Besitz (Migration 0048, 5.4). Der Gebrauchtpreis-Lauf mit allen Wünschen trägt (27.11.: 661 Releases in 745 s gegen 30 Minuten, 16.2). **Zurückgestellt (Entscheidung des Nutzers vom 27.11.2026: so ein großer Import kommt nicht wieder):** die Blockübernahme (`importUebernahmeSchritt`, 25 Zeilen) brauchte am 27.11. im Median 81 ms CPU, lokal 284 D1-Aufrufe mit 351 Anweisungen je Schritt (rund elf je Zeile); `abgleich` 21 ms, nach f1f 19 statt 26 Aufrufe. Wege, falls doch: kleinere Portion oder die Schreibkette je Zeile als Batch (berührt `zielAusKandidat` und `POST /api/plans`, behebt nebenbei zwei Ereignisse, die nach dem INSERT statt im selben Batch laufen – `spielOhneRelease`, `releaseFuerPlattform`, 8.5). **Zurückgestellt:** einen Wunsch direkt auf ein anderes Spiel umhängen – die Spiele, die der Import anlegt, haben keine Trophäenliste, und für sie reicht „Anderen Eintrag wählen" im Spieldetail; gebaut wird es erst, wenn ein Fall auftritt, den dieser Weg nicht löst.

**Beginnt mit einem Prüfbericht, nicht mit dem Aufräumen:** eine Handvoll Abfragen, die jede Art von Lücke benennt und zählt (am 02.10.2026: 183 Releases mit unbekannter Disc-Fassung, 59 Spiele ohne Trophäenliste, 1 ohne IGDB-Eintrag, dazu veraltete Sortierschlüssel und Einträge ohne Zuordnung). Das macht aus „validieren" eine endliche Liste. Teile davon gibt es als Ansicht (`/pruefen`, `/abweichungen`, `/ohne-zuordnung`), zusammengefasst sind sie nirgends.

**Die Frage nach den Schnittfassungen wird hier erneut geprüft** (Wunsch des Nutzers vom 08.10.2026). Er möchte grundsätzlich die ungeschnittenen Fassungen. Am 08.10.2026 war keine Quelle dafür zu haben – schnittberichte.com sperrt `ClaudeBot` und `anthropic-ai`, die USK bewertet nur die eingereichte Fassung (7.4). Das einzige verwertbare Signal ist die Store-Verfügbarkeit, und die gilt nur für PS4 und PS5: Über die ganze Sammlung gemessen fand sie **genau einen** Fall (Dying Light). Die Lücke sitzt bei **PS3 und Vita** – den Jahrgängen, in denen deutsche Schnittfassungen am häufigsten waren, und für die der Web-Store gar keine Seiten führt. Sobald die Sammlung vollständig ist, lohnt die Frage einmal neu: Wie viele Titel betrifft es überhaupt, gibt es inzwischen eine benutzbare Quelle, und reicht sonst ein Feld von Hand? Vorher ist jede Antwort eine Schätzung auf unvollständigem Bestand.

**Die zwölf Zeilen in `unresolved_scan` waren Material** (Entscheidung des Nutzers vom 09.10.2026): im Scan-Durchgang bis auf einen Fehlscan zugeordnet, die Tabelle ist mit Nachtrag f1k am 29.11.2026 entfernt ([9.3](09-3-ean-quellen.md)).

**Die Usability der Arbeitsansichten gehört hierher** – und zwar *bevor* die jeweilige Arbeit getan wird, nicht danach. **Reihenfolge ab 28.11.2026** (Entscheidung des Nutzers): Scanner überarbeiten → zweiter vollständiger Scan-Durchgang → Prüfbericht → Block B, PS+ und Schnittfassungen auf den Zahlen danach. **Stand, nächster Schritt und offene Befunde des Scan-Durchgangs:** [16-4-scan-durchgang.md](16-4-scan-durchgang.md).

**Befund aus der Prüfung der drei importierten Listen (27.11.2026, 53 Zeilen, nur gelesen):** 47 korrekt, 6 Fehlgriffe – drei in der Durchsicht von Hand gewählt (Bundle, Remake statt HD-Fassung, Portierung statt Remastered), zwei von der Automatik: ein **eindeutiger Titeltreffer schlägt das Listenjahr** („Dragons Dogma" 2017 wurde das PS3-Original von 2012 statt „Dark Arisen" für PS4), und die Regel **„neueste Plattform" setzte bei Listen aus der PS4-Zeit fünfmal PS5**. Korrigiert am 27.11.2026 (vier von sechs; zwei hat der Nutzer so bestätigt), als einmalige Ausnahme über die API ([entscheidungen.md](../entscheidungen.md)). Beide Muster der Automatik behebt Nachtrag f1a (oben, 8.2).

**„Gemeinsam korrigieren" heißt weiterhin: Nutzerdaten ändert nur der Nutzer, in der Anwendung** (Entscheidung vom 18.09.2026). Wo ein Weg fehlt, wird er gebaut. Erster Kandidat ist eine **Sammelaktion in Block B**: 113 der 157 offenen Releases tragen den Befund „eBay kennt kein Angebot" (3 % gemessene Fehlrate) und wären einzeln 113 Klicks. Ein „alle übernehmen" mit der Möglichkeit, vorher einzelne herauszunehmen, ist dasselbe Muster wie „Alle erfassen" bei den Scans oder „Alle übernehmen" im Wunschlisten-Import – keine Umgehung der Regel, sondern ihre Erfüllung. Eine Ausnahme, bei der der Assistent direkt schreibt, ist erwogen und verworfen: Das Änderungsprotokoll bekäme die falsche Quelle, und `physical_release_status = 'nein'` ist nach Abschnitt 3 definitionsgemäß die Entscheidung des Nutzers – die Daten würden über sich selbst lügen.

#### 2. Oberfläche und Bedienbarkeit

Die **Leseansichten** final durchgehen, in allen drei Breiten, dazu drei Dinge, die im Alltag selten vorkommen und deshalb oft falsch sind:

- **Leere Zustände** – jede Liste mit null Einträgen.
- **Offline** – die PWA hält alle Leseansichten vor; systematisch geprüft wurde das zuletzt in Stufe 18, vor Dashboard, Trophäenliste, Spieldetail-Umbau und Preisen.
- **Das Gerät des Nutzers** für die sicheren Bereiche. `env(safe-area-inset-*)` ist headless null – in 19c wurde dasselbe Verhalten dreimal falsch erklärt, bevor es gemessen war.
- **Was eine Sortierung ordnet, steht auch da** (Vermerk des Nutzers vom 21.10.2026): Seit 20e-b
  sortieren Sammlung und Lücken nach Kritikerwertung und Erscheinungsdatum, aber weder die Kachel
  der Sammlung noch die Zeile der Lücken zeigt einen der beiden Werte. Im Redesign klären, ob und
  wie sie erscheinen; „unbekannt" gilt auch hier (Abschnitt 13). **Für Wunschliste, Kaufliste und
  Lücken erledigt mit f2e** (Meta-Zeile, 13.1); für die Sammlung offen.

**Abgrenzung zu den Tests:** Die 786 automatischen Tests prüfen Verhalten und laufen bei jedem Deploy. Was sie nicht sehen können, ist, ob etwas **auffindbar** ist – und genau das war am 02.10.2026 dreimal der Fehler (Block B ließ sich nicht öffnen, die Preissortierung war nicht zu finden, das native Auswahlfeld passte nicht ins Bild). Keiner davon wäre je rot geworden. Die Handprüfung richtet sich deshalb auf Auffindbarkeit, Verständlichkeit und Wegelänge, nicht auf Funktion.

Ergebnis ist eine **Checkliste im Repository**, damit ein zweiter Durchgang vergleichbar ist.

**Begonnen am 15.11.2026 mit den Wünschen des Nutzers**, in vier Teilen ausgeliefert: f2a Suche (Zurück leert zuerst die Suche, ein Kreuz, volle Breite) und Platin in der Platinfarbe, f2d Feed so hoch wie die linke Spalte, f2b Filterzeile (Sortierung neben „Filter", Pillen 28 px, Zurück schließt die Filtertafel), f2c Zeichen für Reiter und Seitenleiste am Desktop und „Spiel anlegen" in der Kopfzeile (13.1–13.3, 5.1, 8.5). **Offen bleiben** die vier Punkte oben (leere Zustände, Offline, sichere Bereiche, Sortierwert in der Sammlung) und die Checkliste.

**Nachtrag f2e (27.11.2026): Wunschliste, Kaufliste und Lücken als Preisliste in Zeilen**, am Prototyp entschieden – Kacheln dort gestrichen, Menü „⋯" je Zeile, Erfassen statt „erledigt", Lücken mit Umschalter und eigenem „auf die Kaufliste", Kaufliste ohne Kandidatenblöcke (13.1, 13.2, 13.3, 5, 5.3). **Nachtrag f2e-c (27.11.2026): Preisfilter** auf Wunsch- und Kaufliste („mit Gebrauchtpreis", „mit Digitalpreis", „im Angebot" – nur der Store), gemeinsam eingrenzend; die Lücken nur mit dem Gebrauchtpreis (13.1). **Offen aus f2e**, keiner blockiert: ob `/api/gaps` je Lücke einen offenen Kauf meldet, damit der Knopf ihn zeigt statt eines `409` (Backend, Lesekosten messen); ob das Rückgängig des Scanners die Disc-Fassung zurücksetzt wie die Listen; ob `/api/purchase-candidates` ohne Aufrufer im Frontend entfällt (Entscheidung des Nutzers steht aus). Seit Nachtrag f2b-c schließt Zurück auch das Sortiermenü und nimmt aus einer Suche nur den Begriff weg. Die Platin-Zahl der Plattformtabelle im Dashboard bleibt golden (Entscheidung des Nutzers vom 15.11.2026).

**Befund für Stufe 1 (15.11.2026):** Eine PS+-Berechtigung kann still fehlen. Bei einem Spiel mit PS4- und PS5-Release und PSN-Spielzeit auf beiden gibt es keine Zeile in `digital_entitlement` und nie ein `berechtigung_angelegt`; der Abgleich der Kaufliste (`src/sync/besitz.ts`) verlangt Titelschlüssel und Plattform bei genau einem Release und verwirft alles andere **ohne Spur**. Wie Sony den Titel dort nennt, ist nirgends abgelegt – die Ursache ist deshalb **nicht belegt**. **Gehört zu Stufe 1** (Entscheidung des Nutzers vom 15.11.2026); bis dahin wird PS+ im Spieldetail von Hand erfasst. Vorschlag, offen: Der Schritt schreibt die Zahl der Einträge ohne Treffer in seinen Stand, und eine Arbeitsansicht zeigt sie zum Zuordnen.

#### 3. Refactoring

Effizienz, Redundanz, Netz- und Fensterauslastung, toter Code.

**Abgetragen am 09.10.2026** (ein Branch, fünf Merges): `Spieldetail.tsx` (1 318 Zeilen) liegt als eine Datei je Komponente in `frontend/src/spieldetail/`, `App.css` (3 848 Zeilen) als 16 Ausschnitte in `frontend/src/css/` – beides nachweislich ohne Verhaltensänderung, das gebaute CSS war byte-identisch (13.3). Dazu 21 tote CSS-Regeln, die Wartungsfenster-Zahl aus dem Cron-Ausdruck statt als Literal in zwei Tests (10.1), die Testausgabe von 71 auf 13 Zeilen und `worker-configuration.d.ts` (580 KB, erzeugt) aus Git.

**Nachtrag c am 09.10.2026: die Typprüfung hängt in der Action.** Ein Typfehler im Worker lässt den Deploy jetzt scheitern. Wie die Env-Typen dabei ohne `.dev.vars` zustande kommen, steht in [15.1](15-repository-deployment.md) – hier nur, was der Nachtrag geräumt hat.

In `test/` waren 102 Fehler aus acht Ursachen zu räumen, keiner mit `any` oder `@ts-ignore`: zwei ungetypte Helfer in `plan-route.spec.ts` (75 – `.json()` gibt `unknown`), ein seit dem Plugin-Wechsel funktionsloses `test/env.d.ts` (14 – `ProvidedEnv` gibt es in `@cloudflare/vitest-plugin` 1.x nicht mehr, `env` ist `Cloudflare.Env`), drei `CronErgebnis`-Fixtures ohne `abgebrochen`, vier ungetypte `.json()`-Aufrufe, eine unnötige `@ts-expect-error`-Direktive, `TextDecoder`-Optionen und ein Typprädikat für `istBestaetigt`. Dazu **ein echter Befund**: `test/keine-lecks.spec.ts` prüfte seinen 18e-Fall seit dem 27.09.2026 nicht (falscher Markierungsname) – belegt gegen ein absichtlich eingebautes Leck, [`docs/lehren.md`](../lehren.md).

**Altlast erledigt:** `unresolved_scan` ist seit Migration 0044 (29.11.2026) entfernt.

**„Verhält sich noch genauso" braucht Zahlen, nicht nur grüne Tests.** Die Tests prüfen Verhalten, `test/lesekosten.spec.ts` prüft Kosten – und die sind hier der eigentliche Vertrag. Ein Refactoring, das eine Abfrage schöner macht und dabei den Index verliert, ist grün und trotzdem ein Ausfall. Also dieselben Messungen vorher und nachher, Zahl gegen Zahl.

**In kleinen Merges**, jeder mit `git revert -m 1` einzeln zurücknehmbar – die `--no-ff`-Konvention trägt das bereits.

**Feedback einer fremden KI ist ausdrücklich erwünscht, aber als Hinweisliste**, nicht als Vorlage: Ein Außenstehender kennt die Grenzen dieses Projekts nicht (10 ms CPU je Aufruf, 5 Millionen gelesene Zeilen am Tag, 50 Fremdanfragen je Aufruf, fünf Terme in einem zusammengesetzten SELECT). Vieles, was allgemein sauberer heißt, wäre hier falsch. Jeder Punkt wird gegen die Regeln in CLAUDE.md gemessen – als Anstoß für eigene Ideen taugt er trotzdem.

#### 4. Wiederherstellungsprobe

Die letzte war am **14.09.2026** und hat einen echten Fehler gefunden (14.3). Seitdem ist die Datenbank von 1,79 auf **8,47 MB** gewachsen, der Dump auf 12,6 MB, und es sind drei Tabellen und sechs Migrationen dazugekommen. Eine Sicherung, die nie gegen den gewachsenen Bestand geprobt wurde, ist nur scheinbar eine Sicherung – und sie ist das Einzige zwischen dem Nutzer und dem Verlust seiner Bewertungen: Die Trophäen kämen aus PSN zurück, seine Entscheidungen nicht (Risikotabelle, Abschnitt 17).

#### 5. Außendarstellung auf GitHub

Die README ist heute ein **Betriebshandbuch von 1 550 Zeilen**; wer das Projekt zum ersten Mal sieht, findet darin nicht, was es ist. Sie wird geteilt: README als Schaufenster, der Betrieb nach `docs/`. Dazu Unterkapitel für FAQ, Einrichtung und Architektur.

**Bildschirmfotos sind eine Datenschutzfrage.** Das Repository ist öffentlich, echte Bilder zeigen die Sammlung des Nutzers. Dafür gibt es `scripts/testdaten.mjs` mit erfundenen Zeilen – genau daraus entstehen die Bilder. Dieselbe Regel wie beim Datenbank-Dump.

**Die Spezifikation ist das Interessanteste am Projekt** – fast 3 000 Zeilen Entscheidungen *mit Begründung*, verworfene Quellen samt Messung, Entwürfe, die an Zahlen gescheitert sind. Sie gehört ins Schaufenster, nicht in den Keller. Für die KI-Seite bleibt **CLAUDE.md die eine Quelle**; sie wird im README verlinkt, nicht dupliziert – zwei Dateien, die dasselbe sagen wollen, laufen auseinander.
