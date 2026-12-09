← [Inhaltsverzeichnis](README.md)

## 16.4 Finale Stufe 1 – der Prüfbericht (07.12.2026)

Einmalig und nur lesend (Entscheidung des Nutzers vom 07.12.2026): Abfragen gegen die Produktion, die Bedingungen aus dem Code (`AUSSER_SAMMLUNG`, `NICHT_GESPIELT`, `KAEUFE_OFFEN_SQL`, `NACHPFLEGE_OFFEN_SQL`, `titelSchluessel`, `guenstigstesGeprueft`), mit esbuild gebündelt. Rund 13 000 gelesene Zeilen. Die Listen mit Titeln hat der Nutzer bekommen, ins Repository kommen nur Zahlen. Ob daraus eine dauerhafte Ansicht wird, entscheidet sich an diesen Zahlen; Stand: nicht geplant.

Bestand: **450 Spiele, 462 Releases in der Sammlung** (mit Wünschen 740 und 756).

| # | Lückenart | Zahl | 02.10.2026 | Aufteilung |
|---|---|---|---|---|
| 1 | Disc-Fassung `unbekannt` in der Sammlung | **159** | 183 | PS3 33, PS4 96, PS5 16, Vita 14; eBay: 107 ohne jedes Angebot, 35 mit Angeboten ohne Beleg, 17 nie geprüft. Davon **Block B der Lücken 143** (107 / 35 / 1). An offenen Wünschen dazu 74 (57 PS5) |
| 2 | Spiele ohne Trophäenliste | **29** | 59 | alle besessen und nie gestartet: 15 Disc, 11 Kauf, 3 andere Berechtigung. Trophäenlisten ohne Release: 0 |
| 3 | ohne IGDB-Eintrag | **2** | 1 | beide „gibt es nicht"; offene Kandidaten 0; eine IGDB-Id an mehreren Spielen: 0 |
| 4 | veraltete Sortierschlüssel | **0** | – | |
| 5 | „2 gegen II", deutsche Namen | **0** | – | unten |
| 6 | getrennte DLC-Trophäenlisten | **1** | – | unten |
| 7 | gespielt ohne Besitz | **120** | – | PS3 52, Vita 18, PS4 36, PS5 14; 25 mit Spielzeit. Trophäenliste oder Spielzeit, aber weder Disc noch Berechtigung |
| 8 | „PS4/PS5" im Marktabgleich | **0** falsche `ja` | – | unten |
| 9 | Kleines | | | Prüfliste 0, Store nachtragen 0, Erscheinungsdatum unbekannt 2, Kritikerwertung unbekannt 52 |

**5 – Titelschlüssel.** Kein Kauf ohne Spiel ist offen, alle 41 sind ausgeblendet. Eine Faltung der römischen Zahlen II–IX im Titelschlüssel (wie in `scan-titel.ts`, 9.3) brächte keinem einen Treffer und keinem wartenden Trophäentitel; neue Zusammenlegungen im Bestand: 0. Die beiden Fälle vom 04.12. hat der Nutzer von Hand gelöst. **`titelSchluessel` bleibt**; ein zweites Muster kam nicht dazu. Deutsche Namen lassen sich nicht falten, nur zählen – heute kein offener Fall.

**6 – Zusatzlisten.** Gesucht: Listen, deren Titelschlüssel den einer anderen Liste derselben Plattform fortsetzt, oder mit einem Erweiterungswort. 21 Verdachtsfälle, fast alle Fortsetzungen; dazu 84 Listen ohne Platin mit höchstens 25 Trophäen durchgesehen. Echte Zusatzliste eines Hauptspiels: **eine** (*HITMAN 2 Expansion*); eigenständig verkaufte Erweiterungen mit eigener Liste sind eigene Spiele. Ein Nachtrag „Zusatzliste am Release" lohnt nicht.

**7 – gespielt ohne Besitz.** Die 70 auf PS3 und Vita füllt keine Automatik: Sonys Kaufliste nennt keine PS3-Käufe (7.7). Die 50 auf PS4 und PS5 sind der Befund vom 15.11.2026 (PS+-Berechtigung fehlt still, [16-4-finale-stufen.md](16-4-finale-stufen.md)) – verkaufte Discs, abgelaufenes PS Plus oder ein verworfener Kaufabgleich, nicht unterschieden.

**8 – „PS4/PS5".** `plattformWiderspruch` lässt einen Titel durch, der neben der gesuchten Plattform eine andere nennt. Gespeichert ist nur das Preisangebot des letzten Laufs (`market_offer`), nicht der Beleg vom Tag des Setzens; die Tabelle allein zeigte 0. Deshalb am 07.12.2026 die **103 PS5-Releases mit `physical_source = 'ebay'`** lesend neu gegen eBay geprüft (206 Anfragen, `angeboteFuer`-Abgleich je Angebot): 99 mit passenden Angeboten, die nur PS5 nennen (Median 6), 3 mit einer Doppelangabe daneben, **keiner allein durch eine Doppelangabe belegt**, 4 heute ohne passendes Angebot. Die vier: eines mit physischem Amazon-Eintrag für PS5 bei IGDB, drei vom Nutzer bei Amazon als PS5-Disc belegt – darunter eines, für das IGDB nur PS4-Discs führt. **Kein falsches `ja`.** Die Lücke trifft heute nur den **Preis**: Ein Angebot „… – PS4 / PS5 Upgrade" ist eine PS4-Disc und kann als PS5-Gebrauchtpreis gelten. Vorschlag, offen: für PS5 zählt eine Doppelangabe mit PS4 weder als Preis noch als Beleg, für PS4 bleibt sie gültig (eine Auswahlregel – erreicht nur frisch Geprüftes).

**Nebenbefund (ein Fall):** Bei einem PS5-Release bestanden Angebote eines anderen Spiels derselben Reihe den Titelabgleich (Untertitel statt Hauptname). Erst bei einem zweiten Fall messen (wie Befund 1 des [Scan-Durchgangs](16-4-scan-durchgang.md)).

**Reihenfolge danach** (Entscheidung des Nutzers vom 07.12.2026): **Block B**, dann eine Arbeitsansicht für **„gespielt ohne Besitz"** auf PS4/PS5, dann der kleine Nachtrag zu **Befund 8**; Schnittfassungen wie in [16.4](16-4-finale-stufen.md) danach.

**Block B – Recherche-Hinweis statt Sammelaktion** (Entscheidung des Nutzers vom 09.12.2026, am Prototyp der Sammelaktion). Ziel: **keine Disc-Fassung `unbekannt` mehr in der Sammlung.** Der Nutzer geht alle Releases unter „Disc unklar" **einzeln** durch – am 09.12. **141** (106 „eBay kennt kein Angebot", PS3 22 / PS4 60 / PS5 11 / Vita 13; 35 mit Angeboten ohne Beleg, Median 2 Angebote, 7 mit 20). Dazu recherchiert der Assistent je Release im Web und liefert eine **Datei** (Release-Id, Tendenz Disc / keine Disc / unklar, Grund, Quelle); der Nutzer **liest sie in der App ein** („Hinweise einlesen" unter „Disc unklar", der Weg wird gebaut – Recherche-Ergebnisse nie per API oder `d1 execute`). Der Hinweis steht in der Zeile unter dem eBay-Befund, in einer **eigenen Tabelle**, setzt nie `ja`/`nein` (Abschnitt 3: begründete Abwesenheit als Hinweis, nicht als Wert) und verschwindet nach der Entscheidung. **Vorher gemessen:** Blindrecherche an 20 Releases mit belegter Disc – wie oft „keine Disc" falsch ist, wie die 3 % von eBay (7.3). **Verworfen:** die Sammelaktion mit Herausnehmen (Prototyp vom 09.12., drei Varianten) – der Nutzer will jede Zeile selbst entscheiden. **Folge, hingenommen:** Ein `nein` ohne Kauf macht den Release zum Store-Ziel (78 der 106 ohne Kauf, davon 42 PS4/PS5 ohne Store-Zuordnung) – nach dem ersten Lauf zählen, was unter „Store nachtragen" landet.

**Nächster Schritt:** Blindmessung über einen Agenten (Suchergebnisse nicht im Hauptkontext), dann Prototyp der Zeile mit Hinweis, dann Bau von „Hinweise einlesen" und Recherche der 141 in Portionen.
