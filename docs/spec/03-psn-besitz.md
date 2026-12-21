← [Inhaltsverzeichnis](README.md)

## 3. Datenmodell – Sammlung: Spielzeit und digitaler Besitz aus PSN

Fortsetzung von [3](03-sammlung.md).

**Spielzeit und digitaler Besitz aus PSN (Stufe 18c, Migration 0023).** `psn_played_title` hält, was Sony über gespielte Titel weiß – Spielzeit, Spielzähler, erstes und letztes Spieldatum –, gebaut wie `trophy_progress`: Der Primärschlüssel ist Sonys `title_id`, und `release_id` ist die *Zuordnung*, nicht das Datum selbst. Geht sie daneben, bleibt das Fremddatum unversehrt; eine von Hand gesetzte Zuordnung überschreibt kein Lauf (`COALESCE`). Ein Titel ohne Treffer in der Sammlung bleibt mit `release_id IS NULL` liegen – **importiert wird nichts** (Entscheidung des Nutzers vom 21.09.2026).

`digital_entitlement.herkunft` (`nutzer` / `psn`) trennt Erfasstes von Erkanntem, wie `physical_source` bei der Disc-Fassung. Was der Nutzer selbst eingetragen hat, fasst kein Lauf an; umgekehrt trägt eine von PSN erkannte Zeile in der Oberfläche **kein Löschkreuz** – der nächste Lauf legte sie ohnehin wieder an, und ein wirkungsloses Kreuz wäre eine Falle (7.7). `digital_entitlement.auch_plattform` (Migration 0049, Nachtrag f1o) setzt der Wochenlauf am `kauf` eines Cross-Gen-Kaufs (7.7) – eine Angabe von Sony neben der Zeile, auch an einer vom Nutzer erfassten; Quelle, Herkunft und Datum der Zeile bleiben unberührt. `auch_plattform_nein` ist die Ablehnung des Nutzers („gilt nicht für …"), die der Lauf respektiert. **Beide ohne CHECK**, gemessen: Ein CHECK an einer per `ADD COLUMN` angefügten Spalte kostete die Kaufliste-Seite lokal je Lauf rund 50 gelesene Zeilen mehr (650 → 702, 520 → 572, 07.12.2026); die erlaubten Werte hält der Code (Lauf und Route schreiben nur die vier Plattformen oder null).
