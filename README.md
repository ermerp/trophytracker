<p align="center">
  <img src="frontend/public/icon.svg" width="96" alt="">
</p>

<h1 align="center">Trophytracker</h1>

<p align="center">
  Die eigene PlayStation-Sammlung an einem Ort: Spiele, Trophäen, Wunschliste und Preise.<br>
  Für PS3, PS4, PS5 und PS Vita, am Handy und im Browser.
</p>

<p align="center">
  <img src="docs/bilder/sammlung-desktop.webp" width="74%" alt="Sammlung im Browser: Cover mit Plattform, Trophäenfortschritt und Status">
  <img src="docs/bilder/sammlung-handy.webp" width="24%" alt="Dieselbe Sammlung auf dem Handy">
</p>

Welche Spiele stehen im Regal, welche habe ich nur digital, was fehlt noch zum Platin, und was kostet die Disc gerade gebraucht? Trophytracker beantwortet das in einer App. Die Trophäen kommen automatisch aus dem PlayStation Network, Discs erfasst die Kamera, und Preise werden täglich abgerufen.

## Was die App kann

### Jedes Spiel im Detail

Besitz als Disc oder Download, Fortschritt, Spielzeit, eigene Bewertung und die vollständige Trophäenliste mit Seltenheit. Versteckte Trophäen bleiben verdeckt, bis man sie aufdeckt.

<p align="center">
  <img src="docs/bilder/spieldetail-desktop.webp" width="74%" alt="Spieldetail von The Witcher 3 im Browser mit Trophäenliste und Verlauf">
  <img src="docs/bilder/spieldetail-handy.webp" width="24%" alt="Dasselbe Spieldetail auf dem Handy">
</p>

### Alles auf einen Blick

Trophäen-Level, Bestand je Plattform, letztes Platin, Trophäen je Jahr und was sich zuletzt getan hat. Nachts gleicht die App den Stand selbst mit dem PlayStation Network ab.

<p align="center">
  <img src="docs/bilder/dashboard-desktop.webp" width="74%" alt="Dashboard im Browser mit Level, Plattformen, Status und Neuigkeiten">
  <img src="docs/bilder/dashboard-handy.webp" width="24%" alt="Dasselbe Dashboard auf dem Handy">
</p>

### Scannen, wünschen, Preise verfolgen

<table>
  <tr>
    <td width="33%"><img src="docs/bilder/scanner-handy.webp" alt="Barcode einer Spielhülle wird gescannt, die App erkennt The Witcher 3"></td>
    <td width="33%"><img src="docs/bilder/wunschliste-handy.webp" alt="Wunschliste mit Gebraucht- und Store-Preisen"></td>
    <td width="33%"><img src="docs/bilder/preisverlauf-handy.webp" alt="Preisverlauf eines Spiels über mehrere Wochen"></td>
  </tr>
  <tr>
    <td valign="top"><b>Hülle scannen.</b> Barcode vor die Kamera halten, Spiel bestätigen, fertig. Unbekannte Codes sucht die App online.</td>
    <td valign="top"><b>Wünsche im Blick.</b> Gebrauchtpreis der Disc und Preis im Store nebeneinander, Rabatte inklusive.</td>
    <td valign="top"><b>Preise verfolgen.</b> Verlauf je Spiel und ein Alarm bei Allzeittief oder unter der eigenen Grenze.</td>
  </tr>
</table>

### Und außerdem

- **Lücken finden:** digital gespielte Titel, die es auch als Disc gibt
- **Planen:** Kaufliste, To-Do mit eigener Reihenfolge und Backlog
- **Installieren:** läuft als App auf Handy und Desktop, Lesen geht auch offline
- **Nachvollziehen:** jede Änderung steht im Protokoll, Zuordnungen lassen sich zurücknehmen
- **Mitnehmen:** Export als CSV und JSON, dazu eine wöchentliche Sicherung

[Alle Funktionen im Überblick](docs/anleitung/funktionen.md)

## Technik

| Bereich | Eingesetzt |
|---|---|
| Frontend | React, TypeScript, Vite, installierbar als PWA |
| Backend | Cloudflare Worker mit Hono, TypeScript |
| Datenbank | Cloudflare D1 (SQLite) |
| Automatik | Cron Triggers für den nächtlichen Abgleich, GitHub Actions für Preise, Sicherung und Deployment |
| Qualität | über 2 200 automatische Tests, darunter Messungen der Datenbankkosten |

Drei Aufgaben, die das Projekt interessant machen:

- **10 Millisekunden Rechenzeit.** Mehr erlaubt der kostenlose Tarif je Aufruf nicht. Der nächtliche Abgleich ist deshalb in kleine Schritte zerlegt, die ihren Fortschritt in der Datenbank festhalten. [Mehr dazu](docs/spec/10-1-cron-cpu.md)
- **Vorschlagen statt raten.** Spieltitel heißen in jeder Quelle etwas anders. Nur eindeutige Treffer ordnet die App selbst zu, alles andere legt sie zur Entscheidung vor. [Mehr dazu](docs/spec/07-2-matching.md)
- **Eine Schnittstelle, die jederzeit ausfallen kann.** Für Trophäen gibt es keinen offiziellen Zugang. Bricht er weg, bleiben alle Daten erhalten und die App benutzbar. [Mehr dazu](docs/spec/07-1-psn-trophaeen.md)

Wie die Teile zusammenspielen, zeigt die [Architektur](docs/anleitung/architektur.md).

## Wie es entstanden ist

Trophytracker ist mit [Claude Code](https://claude.com/claude-code) gebaut. Anforderungen, Entscheidungen und Abnahme lagen bei mir, der Code entstand im Dialog mit der KI.

Grundlage ist eine ausführliche [Spezifikation](docs/spec/README.md): Sie hält fest, was gebaut wurde, warum, und welche Wege nach einer Messung verworfen wurden. Dazu gehören die [Lehren](docs/lehren.md) aus Fehlern und die [Regeln](CLAUDE.md), nach denen die KI arbeitet.

## Selbst nutzen

Trophytracker ist für eine Person gedacht und läuft im eigenen Cloudflare-Konto, im kostenlosen Tarif.

- [Einrichtung](docs/anleitung/einrichtung.md) und [Anbindungen](docs/anleitung/anbindungen.md)
- [Bedienung](docs/anleitung/bedienung.md) und [häufige Fragen](docs/anleitung/faq.md)
- [Alle Anleitungen](docs/anleitung/README.md), auch zu Entwicklung, Betrieb und Sicherung

## Hinweise

- Die Anbindung an das PlayStation Network ist **inoffiziell** und kann sich jederzeit ändern oder wegfallen.
- Das Projekt steht in keiner Verbindung zu Sony Interactive Entertainment. „PlayStation“ ist eine Marke von Sony Interactive Entertainment.
- Die Bilder zeigen echte Spiele mit erfundenen Daten. Cover, Trophäensymbole und Spieletitel gehören ihren jeweiligen Rechteinhabern und fallen nicht unter die Lizenz dieses Projekts.

Der Quelltext steht unter der [MIT-Lizenz](LICENSE).
