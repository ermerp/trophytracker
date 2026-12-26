← [Inhaltsverzeichnis](README.md)

## 16. Umsetzungsreihenfolge – die finalen Stufen

Fünf Stufen zum Abschluss, **bewusst ohne Nummer** (Entscheidung des Nutzers vom 02.10.2026): Es ist offen, ob weitere Funktionsstufen dazukommen. Sie laufen in dieser Reihenfolge, nachdem die offenen Teile von Stufe 20 abgeschlossen sind ([16.2](16-2-offene-stufen.md)); die Nummern 1–5 gelten nur innerhalb dieses Blocks.

**Warum diese Reihenfolge.** Der erste Entwurf stellte die Oberflächenprüfung vor die Finalisierung der Sammlung. Der Nutzer hat eingewandt, dass ihm dann das Material fehlt – und das sticht. Die 22 Ansichten zerfallen nämlich in zwei Gruppen, die **entgegengesetzte** Datenlagen brauchen:

- **Arbeitsansichten** (`/scannen`, `/import`, `/pruefliste`, `/zuordnung`, `/ohne-zuordnung`, `/igdb`, `/pruefen`, Block B der Lücken) brauchen offenes Material. Nach der Finalisierung lassen sie sich gar nicht mehr ernsthaft prüfen, ohne Arbeit zu erfinden – neun ungelesene Wunschlisten und 157 offene Disc-Fragen sind das letzte echte Material.
- **Leseansichten** (`/start`, `/sammlung`, `/spiel/:id`, die vier Listen, `/erscheint-bald`, `/aenderungen`, `/einstellungen`) sehen auf unvollständigen Daten falsch aus.

Deshalb trägt Stufe 1 die Usability-Arbeit an den Arbeitsansichten mit, und Stufe 2 beschränkt sich auf die Leseansichten. So wird keine Ansicht auf der falschen Datenlage beurteilt.

#### 1. Die Sammlung finalisieren

**Abgeschlossen am 13.12.2026**; was bewusst offen blieb, und alle Befunde: [16-4-sammlung-finalisieren.md](16-4-sammlung-finalisieren.md).

#### 2. Oberfläche und Bedienbarkeit

Die **Leseansichten** final durchgehen, in allen drei Breiten, dazu drei Dinge, die im Alltag selten vorkommen und deshalb oft falsch sind:

- **Leere Zustände** – jede Liste mit null Einträgen.
- **Offline** – die PWA hält alle Leseansichten vor; systematisch geprüft wurde das zuletzt in Stufe 18, vor Dashboard, Trophäenliste, Spieldetail-Umbau und Preisen.
- **Das Gerät des Nutzers** für die sicheren Bereiche. `env(safe-area-inset-*)` ist headless null – in 19c wurde dasselbe Verhalten dreimal falsch erklärt, bevor es gemessen war.
- **Was eine Sortierung ordnet, steht auch da** (Vermerk des Nutzers vom 21.10.2026): Seit 20e-b
  sortieren Sammlung und Lücken nach Kritikerwertung und Erscheinungsdatum, aber weder die Kachel
  der Sammlung noch die Zeile der Lücken zeigt einen der beiden Werte. **Erledigt**: für Wunschliste,
  Kaufliste und Lücken mit f2e, für die Sammlung mit f2n (13.1).

**Abgrenzung zu den Tests:** Die 786 automatischen Tests prüfen Verhalten und laufen bei jedem Deploy. Was sie nicht sehen können, ist, ob etwas **auffindbar** ist – und genau das war am 02.10.2026 dreimal der Fehler (Block B ließ sich nicht öffnen, die Preissortierung war nicht zu finden, das native Auswahlfeld passte nicht ins Bild). Keiner davon wäre je rot geworden. Die Handprüfung richtet sich deshalb auf Auffindbarkeit, Verständlichkeit und Wegelänge, nicht auf Funktion.

Ergebnis ist eine **Checkliste im Repository**, damit ein zweiter Durchgang vergleichbar ist: [16-4-checkliste-oberflaeche.md](16-4-checkliste-oberflaeche.md) (angelegt am 13.12.2026). **Reihenfolge** (Entscheidung des Nutzers vom 13.12.2026): Checkliste, Durchgang mit Befundliste, danach der Prototyp für den Sortierwert der Sammlung, dann je entschiedenem Befund ein Nachtrag. **Durchgang abgeschlossen am 14.12.2026** (Nutzer mit echten Daten und Gerät): Bauliste in der Checkliste; neu dazu die **Überarbeitung des Spieldetails** mit Prototyp (Wunsch des Nutzers vom 14.12.2026), nach den Nachträgen zusammen mit dem Sortierwert.

**Begonnen am 15.11.2026 mit den Wünschen des Nutzers**, in vier Teilen ausgeliefert: f2a Suche (Zurück leert zuerst die Suche, ein Kreuz, volle Breite) und Platin in der Platinfarbe, f2d Feed so hoch wie die linke Spalte, f2b Filterzeile (Sortierung neben „Filter", Pillen 28 px, Zurück schließt die Filtertafel), f2c Zeichen für Reiter und Seitenleiste am Desktop und „Spiel anlegen" in der Kopfzeile (13.1–13.3, 5.1, 8.5). Leere Zustände, Offline und sichere Bereiche sind seit dem Durchgang vom 14.12.2026 geprüft (Checkliste); der Sortierwert in der Sammlung ist mit **Nachtrag f2n (18.12.2026)** gebaut. **Damit ist Stufe 2 gebaut;** die dritte Kategorie der Lücken kam mit Nachtrag f2o dazu (18.12.2026, 5.3). Es folgt Stufe 4, dann 5 (Entscheidung des Nutzers vom 18.12.2026).

**Nachtrag f2e (27.11.2026): Wunschliste, Kaufliste und Lücken als Preisliste in Zeilen**, am Prototyp entschieden – Kacheln dort gestrichen, Menü „⋯" je Zeile, Erfassen statt „erledigt", Lücken mit Umschalter und eigenem „auf die Kaufliste", Kaufliste ohne Kandidatenblöcke (13.1, 13.2, 13.3, 5, 5.3). **Nachtrag f2e-c (27.11.2026): Preisfilter** auf Wunsch- und Kaufliste („mit Gebrauchtpreis", „mit Digitalpreis", „im Angebot" – nur der Store), gemeinsam eingrenzend; die Lücken nur mit dem Gebrauchtpreis (13.1). **Die Reste aus f2e sind mit Nachtrag f2m erledigt (17.12.2026):** `/api/gaps` meldet den offenen Kauf (Lesekosten mit 200 offenen Käufen 2 984 → 3 084 Zeilen, ohne Käufe unverändert 2 586), `/api/purchase-candidates` ist entfernt, und das Rückgängig des Scanners setzte die Disc-Fassung schon zurück. **Offen bleibt:** `v_kaufkandidaten` hat keinen Leser mehr und wird mit der nächsten Migration gedroppt, die `v_luecken` anfasst. Seit Nachtrag f2b-c schließt Zurück auch das Sortiermenü und nimmt aus einer Suche nur den Begriff weg. Die Platin-Zahl der Plattformtabelle im Dashboard bleibt golden (Entscheidung des Nutzers vom 15.11.2026).

#### 3. Refactoring

Effizienz, Redundanz, Netz- und Fensterauslastung, toter Code. **Abgeschlossen am 18.12.2026**, samt zwei Runden einer fremden KI (unten), vom Nutzer bestätigt. Es folgt Stufe 4.

Bestandsaufnahme vom 18.12.2026, die Pakete und die zwei Runden der fremden KI: [16-4-refactoring.md](16-4-refactoring.md).

#### 4. Wiederherstellungsprobe

**Durchgeführt am 19.12.2026**, Ergebnis in [14.3](14-3-wiederherstellung.md): Dump mit 18,5 MB und 40 170 `INSERT`-Anweisungen eingespielt, keine Abweichung. Alle Wegwerf-Datenbanken und der Wegwerf-Worker sind gelöscht. Die drei Fragen vom 18.12.2026:

1. **Zugangsdaten nach einer Wiederherstellung:** mit demselben Schlüssel lesbar, mit einem anderen heilt ein neues NPSSO ([14.3](14-3-wiederherstellung.md)).
2. **Abbruch mitten in den Migrationen:** je Datei ganz oder gar nicht, ein zweiter Deploy setzt richtig auf ([15.2](15-repository-deployment.md)).
3. **Deploy zurücknehmen:** `wrangler rollback`, dann `git revert` – geprobt und aufgeschrieben ([15.2](15-repository-deployment.md)).

**Gebaut:** f4a – `DELETE` bleibt beim Ordnen des Dumps an seinem Platz ([14.3](14-3-wiederherstellung.md)); f4b – ohne `NPSSO_KEY` fällt nur PSN aus, vorher antwortete jede API-Route mit 500 ([7.1](07-1-psn-trophaeen.md)).

f4c – das Skript schreibt Tagesteile, weil der Dump sonst um den 08.01.2027 die Schreibgrenze überschritte ([14.3](14-3-wiederherstellung.md)). f4d – die Probe der Tagesteile in eine entfernte D1 am 20. und 21.12.2026 ist bestanden ([14.3](14-3-wiederherstellung.md)). Stufe 5 ist abgeschlossen (unten), die relative Regel des Preisalarms ist als 20g-b deployt ([16.2](16-2-preisalarm-median.md)); die Verdichtung des Preisverlaufs ist bis nach dem Praxistest zurückgestellt. **Damit ist das Projekt am 21.12.2026 abgeschlossen** ([16.5](16-5-nachbesserungen.md)).

#### 5. Außendarstellung auf GitHub

**Abgeschlossen und vom Nutzer abgenommen am 19.12.2026** (Merges `bede39c`, `396e2c6`). Die Seite ist eine Visitenkarte (Vorgabe des Nutzers vom 19.12.2026): Wer sie zum ersten Mal sieht, auch ein Arbeitgeber, soll erkennen, **was die Anwendung kann**. Technik steht kurz dahinter, Anleitungen liegen einen Klick entfernt.

| Teil | Inhalt | Stand |
|---|---|---|
| f5a | Anleitungen aus der README (978 Zeilen) nach [`docs/anleitung/`](../anleitung/README.md), dazu FAQ und Architektur | gebaut am 19.12.2026 |
| f5b | Demo-Bestand (`scripts/demodaten.mjs`) und `scripts/demobilder.mjs`, das alle neun Bilder neu erzeugt | gebaut am 19.12.2026 |
| f5c | [Startseite](../../README.md) mit Bildern, englische Fassung `README.en.md`, Lizenz MIT | gebaut am 19.12.2026 |
| f5d | vier kleine Korrekturen an der App, die auf den Bildern auffielen: Glocke frei vom Zähler, Karte „Wie ich dastehe" gefüllt (13.2), gewählter Trophäenfilter markiert, ein Anführungszeichen; Beschreibung und Schlagwörter hat der Nutzer eingetragen | gebaut am 19.12.2026 |

**Offen, freiwillig:** ein Vorschaubild für geteilte Links (nur in den Repository-Einstellungen hochzuladen); alle gemergten Branches löschen, lokal (367) und auf GitHub (69) – freigegeben am 19.12.2026, als letzter Schritt; am selben Tag geprüft: alle vollständig in `main`; rund 125 weitere sichtbare Texte mit geradem Schlusszeichen. Löst ein günstigeres Marktangebot den Preisalarm aus, zeigt die Liste trotzdem den Händlerpreis (Vorrang nach [7.3](07-3-ebay.md)) – am Code belegt, offen ([16.2](16-2-preisalarm-median.md)). **Verworfen:** selbst erzeugte Cover (der Nutzer wollte echte), eine öffentliche Demo (verbrauchte das Tageskontingent des Kontos mit), Glocke und Lücken als Bilder (Spezialfälle).

**Bilder:** Desktop und Handy stehen nebeneinander (72 % und 25 %, dann gleich hoch) und tragen einen hellen Rahmen, weil die App im dunklen GitHub sonst verschwimmt. Auswahl vom Nutzer (19.12.2026): Sammlung, Spieldetail, Dashboard, Scanner, Wunschliste, Preisverlauf. Das Kamerabild im Scanner ist ein Ausschnitt aus einem echten Scan des Nutzers; Namen, Texte und Symbole der Trophäen von The Witcher 3 sind die echten Angaben zum Spiel, ohne Spielstand.

**Bildschirmfotos sind eine Datenschutzfrage.** Das Repository ist öffentlich, echte Bilder zeigen die Sammlung des Nutzers. Der Demo-Bestand nimmt deshalb echte Spiele mit ihren IGDB-Covern (Entscheidung des Nutzers vom 19.12.2026; der Hinweis auf das Urheberrecht der Publisher lag vor), aber Besitz, Trophäen, Spielzeit und Preise sind **erfunden**, auch auf dem Dashboard. Cover mit sichtbarem PlayStation-Logo werden nicht gewählt (Abschnitt 13).

**Die Spezifikation ist das Interessanteste am Projekt** – rund 7 200 Zeilen Entscheidungen *mit Begründung*, verworfene Quellen samt Messung, Entwürfe, die an Zahlen gescheitert sind. Sie gehört ins Schaufenster, nicht in den Keller. Dass mit Claude Code gebaut wurde und Spezifikation, Entscheidungen und Abnahme beim Nutzer lagen, steht offen auf der Startseite. Für die KI-Seite bleibt **CLAUDE.md die eine Quelle**; sie liegt seit dem 26.12.2026 im privaten Repository ([15.1](15-repository-deployment.md)) und wird im README weder verlinkt noch dupliziert – zwei Dateien, die dasselbe sagen wollen, laufen auseinander.
