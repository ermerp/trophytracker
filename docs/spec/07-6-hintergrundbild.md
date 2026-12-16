← [Inhaltsverzeichnis](README.md)

## 7.6 IGDB – Hintergrundbild im Spieldetail

Teil von Abschnitt 7.6 ([07-6-igdb.md](07-6-igdb.md)), Nachtrag f2l, Migration 0053. Plan vom Nutzer freigegeben am 16.12.2026.

**Gespeichert** werden drei Spalten an `game`, nur hinzugefügt: `hintergrund_bild` (die IGDB-`image_id`, nie eine Adresse), `hintergrund_wahl` (`automatisch` / `nutzer` / `keines`, Standard `automatisch`, ohne CHECK wie in 0052, Abschnitt 3) und `hintergrund_gesucht_am` (leer heißt: noch suchen). Der Export nimmt sie mit.

**Gesucht wird einmal je Spiel**, beim ersten Öffnen des Spieldetails über `POST /api/games/:id/hintergrund/suchen` – nie im GET und nie im Nachtlauf. Eine Anfrage mit eigener Feldliste (`IGDB_FELDER_BILDER`), rund 0,5 s; Suche und Auffrischen schleppen die Bilder nicht mit.

- **Auswahl** (`waehleHintergrund`, `src/domain/hintergrund.ts`): das Artwork ab 1280 px Breite und Seitenverhältnis ab 1,3, das 16:9 am nächsten kommt; sonst der erste Screenshot; sonst keines. Gemessen am 16.12.2026 an allen 738 verknüpften Spielen: 650 mit passendem Artwork, 85 nur mit Screenshot, 3 ohne Bild.
- **„Nichts gefunden" wird gestempelt, ein Fehler nicht:** Antwortet IGDB nicht (503), fehlt nur das Bild, und das nächste Öffnen versucht es wieder.
- **Geschrieben wird bedingt:** Hat der Nutzer während der Anfrage gewählt oder das Spiel neu zugeordnet, gilt das.

**Die Wahl des Nutzers** („⋯" → „Hintergrundbild ändern") zeigt die Bilder live aus IGDB, dazu „kein Bild" und „wieder automatisch". `PUT /api/games/:id/hintergrund` schreibt sie samt Ereignis `hintergrund_geaendert` ([8.5](08-5-aenderungsprotokoll.md)) und antwortet mit `vorher`. **„Rückgängig" schickt `vorher` unverändert zurück** und stellt Bild, Wahl und Suchzeitpunkt her, ohne IGDB zu fragen.

**Andere IGDB-Zuordnung oder gelöste Verknüpfung:** Das Bild fällt samt Suchzeitpunkt, eine Wahl von Hand wird wieder automatisch, „kein Bild" bleibt (`hintergrundBeiZuordnung`, im selben UPDATE wie `igdb_id`). Dasselbe Spiel erneut zu verknüpfen oder aufzufrischen fasst nichts an. Ein eigenes Ereignis gibt es dafür nicht; es steht die Zuordnung da.

**Bekannte Grenzen:** Manche Artworks tragen den Schriftzug des Spiels, er liegt dann hinter dem Titel – Abhilfe ist ein anderes Bild. Wird zwischen Aktion und „Rückgängig" neu zugeordnet, kommt das Bild des alten Eintrags zurück.

**Verworfen:** Abruf im nächtlichen Auffrischen – 50 Spiele bringen 41–68 KB mehr Antwort in einen Schritt, der das CPU-Budget schon reißt (15 ms in HKG und DFW, [16.2](16-2-naechte-6.md)); eigener Upload – bräuchte einen Bildspeicher.
