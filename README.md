# Trophytracker

Single-User-Webanwendung zur Verwaltung einer PlayStation-Spielesammlung
(PS3, PS4, PS5, PS Vita):
Besitz, Trophäenfortschritt, eigene Bewertung, Wunsch- und Kaufliste.

Die vollständige Spezifikation steht in [`docs/spec/`](docs/spec/README.md).

> **Die PSN-Anbindung ist inoffiziell.** Sony stellt kein öffentliches API für
> Trophäendaten bereit; die Anwendung nutzt die Endpunkte, die auch die
> PlayStation-App verwendet. Sie können sich jederzeit ändern oder wegfallen.
> Die Anwendung ist darauf ausgelegt: Ein fehlgeschlagener Sync lässt vorhandene
> Daten unangetastet und macht nichts unbenutzbar.

## Anleitungen

- [Einrichtung](docs/anleitung/einrichtung.md) im eigenen Cloudflare-Konto
- [Anbindungen](docs/anleitung/anbindungen.md): PlayStation, IGDB, eBay
- [Bedienung](docs/anleitung/bedienung.md) und [häufige Fragen](docs/anleitung/faq.md)
- [Architektur](docs/anleitung/architektur.md) und [Entwicklung](docs/anleitung/entwicklung.md)
- [Betrieb](docs/anleitung/betrieb.md), [Sicherung und Wiederherstellung](docs/anleitung/sicherung.md)
- [Funktionen im Überblick](docs/anleitung/funktionen.md)
