← [Anleitungen](README.md)

# Häufige Fragen

**Was kostet der Betrieb?**
Nichts. Alles läuft im Free Tier von Cloudflare und GitHub; wo die Grenzen liegen, steht unter [Kosten](betrieb.md#kosten).

**Kann ich Trophytracker für mich nutzen?**
Ja, mit eigenem Cloudflare-Konto und eigenem PlayStation-Zugang: [Einrichtung](einrichtung.md).

**Können mehrere Personen eine Installation teilen?**
Nein. Die Anwendung kennt genau einen Nutzer; jede Person braucht ihre eigene Installation.

**Brauche ich mein PlayStation-Passwort?**
Nein. Der Zugang läuft über das NPSSO, ein Cookie aus dem angemeldeten Browser. Es liegt verschlüsselt in der Datenbank: [PlayStation-Anbindung](anbindungen.md#playstation-anbindung).

**Ist die PlayStation-Anbindung offiziell?**
Nein. Sie kann sich jederzeit ändern oder wegfallen. Die gespeicherten Daten bleiben dann erhalten und die übrige Anwendung läuft weiter.

**Warum muss ich den Zugang immer wieder erneuern?**
Sony lässt ihn ablaufen. Die App warnt vorher und führt durch die Schritte: [PlayStation-Anbindung](anbindungen.md#playstation-anbindung).

**Welche Plattformen gibt es?**
PS3, PS4, PS5 und PS Vita, bewusst keine anderen.

**Brauche ich IGDB und eBay?**
Nein. Ohne IGDB fehlen Cover, Wertungen und Erscheinungsdaten, ohne eBay die Gebrauchtpreise. Alles Übrige läuft: [Anbindungen](anbindungen.md).

**Warum ordnet die App manche Spiele nicht selbst zu?**
Weil ein falscher Treffer mehr schadet als eine Nachfrage. Nur eindeutige Treffer werden übernommen, alles andere wird vorgeschlagen: [Matching](../spec/07-2-matching.md).

**Funktioniert die App offline?**
Lesen ja, ändern nein: [Als App installieren](bedienung.md#als-app-installieren).

**Wie bekomme ich meine Daten heraus?**
Als CSV je Liste oder vollständig als JSON: [Export](bedienung.md#export).

**Die App antwortet mit Fehler 500. Was nun?**
Meist ist das Tageslimit der Datenbank erreicht: [Wenn die Anwendung mit 500 antwortet](betrieb.md#wenn-die-anwendung-mit-500-antwortet).
