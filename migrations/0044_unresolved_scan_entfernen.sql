-- Migration 0044: Tabelle unresolved_scan entfernen (Nachtrag f1k, Abschnitt 9.3)
--
-- Die offenen Scans sind seit Stufe 17d funktionslos: Ein unbekannter Code
-- wird nicht mehr gespeichert. Seit Nachtrag f1k (Schritt 1, schon deployt)
-- liest und schreibt auch kein Code mehr in die Tabelle - der Worker, der
-- beim Zuordnen noch daraus loeschte, laeuft nicht mehr. Erst deshalb darf
-- sie jetzt fallen: Migrationen laufen VOR dem Deploy, der alte Worker muss
-- mit dem neuen Schema weiterlaufen.
--
-- Die letzte Zeile darin war ein Fehlscan; der Nutzer hat am 29.11.2026
-- entschieden, dass sie geloescht werden kann. Der Deploy-Job prueft vorher,
-- dass sie im Dump steht (scripts/sicherung-pruefen.sh), und protokolliert
-- danach, dass die Tabelle fort ist.
--
-- Keine View und kein Index stehen auf der Tabelle.

DROP TABLE unresolved_scan;
