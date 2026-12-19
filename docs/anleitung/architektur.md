← [Anleitungen](README.md)

# Architektur

**Ein** Cloudflare Worker liefert sowohl das gebaute React-Frontend (als Static
Assets) als auch die API unter `/api/*`. Dadurch teilen sich beide eine Origin:
kein CORS, ein Deploy-Pfad, eine Access-Richtlinie. Die Daten liegen in
Cloudflare D1.

```mermaid
flowchart LR
    app["App im Browser<br/>React, PWA"] --> access["Cloudflare Access<br/>Anmeldung"]
    actions["GitHub Actions<br/>Preise, Sicherungsvermerk"] --> access
    access --> worker["Cloudflare Worker<br/>Hono, API und Frontend"]
    cron["Cron Trigger<br/>nachts"] --> worker
    worker --> db[("Cloudflare D1<br/>SQLite")]
    worker --> quellen["PSN, IGDB, eBay"]
    actions --> preise["eBay, PlayStation Store"]
```

| Baustein | Aufgabe | Mehr dazu |
|---|---|---|
| Frontend | React und Vite, installierbar, offline lesbar | [13](../spec/13-frontend.md) |
| Worker | API, Zugriff auf die Datenbank nur über `src/db/` | [2](../spec/02-stack.md), [12](../spec/12-api-routen.md) |
| Cron | zwei Fenster je Nacht, je Aufruf ein Arbeitsschritt | [10.1](../spec/10-1-cron.md) |
| GitHub Actions | Deployment, wöchentliche Sicherung, Gebraucht- und Store-Preise | [15](../spec/15-repository-deployment.md) |
| Zugriffsschutz | Cloudflare Access vor dem ganzen Worker | [15.3](../spec/15-repository-deployment.md) |

## Was den Entwurf prägt

- **10 ms CPU je Aufruf.** Arbeit wird in kleine Schritte geteilt, der Fortschritt steht in der Datenbank ([10.1](../spec/10-1-cron-cpu.md)).
- **Fremddaten und eigene Bewertung bleiben getrennt.** Ein Sync überschreibt nie, was der Nutzer entschieden hat ([4](../spec/04-fortschritt.md)).
- **Vorschlagen statt raten.** Nur eindeutige Treffer werden automatisch zugeordnet, und jede Zuordnung lässt sich zurücknehmen ([7.2](../spec/07-2-matching.md)).
- **Jede Änderung wird protokolliert**, im selben Batch wie die Änderung selbst ([8.5](../spec/08-5-aenderungsprotokoll.md)).

Die Ordner des Quelltexts beschreibt [Entwicklung](entwicklung.md#aufbau).
