# Lehren

Vorfälle mit Datum und Zahlen, aus denen eine Regel entstanden ist. Die **Regel**
steht in der `CLAUDE.md` oder einer ihrer Themendateien (seit 26.12.2026 im privaten Repository) oder im zuständigen
[Spezifikationsabschnitt](spec/README.md); hier steht, **was passiert ist**.

Diese Datei wird **nicht routinemäßig gelesen**. Sie ist da, wenn eine Regel
fragwürdig erscheint oder jemand sie umgehen will: Dann steht hier, was sie
gekostet hat.

Eine Sache zieht sich durch fast alles, was hier steht: **Im Aggregat sieht man
die Wirkung, nicht die Ursache.** Fast jeder Befund kam aus einer einzelnen
Zeile, einem Bildschirmfoto oder dem Nutzer – nicht aus einer Summe.

---

## Lesekosten

**13.09.2026 – die Anwendung war einen Tag tot.** Die Sammlungsansicht las ohne
Indizes **160 000 Zeilen je Seite**, sortiert nach „zuletzt gespielt" **741 000**.
Der Free Tier erlaubt 5 Millionen gelesene Zeilen am Tag; danach antwortet jede
Abfrage bis Mitternacht UTC mit `D1_ERROR`. Migration 0008 legte die Indizes auf
die Fremdschlüssel, Migration 0011 den in 0008 übersehenen nach. Dieselben
Abfragen lesen seither 2 000 bis 5 000 Zeilen.
→ Regel: jeder Fremdschlüssel hat einen Index, in **derselben** Migration wie die
Tabelle.

**28.09.2026 – die Indexregel war zu eng gefasst.** `game.sort_title` ist kein
Fremdschlüssel, trug deshalb keinen Index, und die Abfrage, mit der jeder
Titelabgleich sein Release sucht (`releasesNachSchluessel`), war ein Tabellenscan:
**480 gelesene Zeilen je einzelnem Abgleich** statt vier – 303-mal je Nacht im
Spielzeit-Schritt (≈ 145 000), 730-mal je Kaufliste-Durchlauf (≈ 350 000).
Aufgefallen an `rows_read_24h = 1 335 628` **ohne** Import. Migration 0025.
→ Regel: **jede** Spalte, über die in einer Schleife gesucht wird, braucht einen
Index, auch wenn sie kein Fremdschlüssel ist.

**Und der Wächter hatte ein blindes Feld.** `test/lesekosten.spec.ts` maß bis
dahin ausschließlich Leseansichten. Ein Sync-Schritt, der je Eintrag eine
Abfrage macht, lief deshalb acht Tage lang ungemessen.
→ Regel: Schreibschritte kommen genauso in die Messung wie Listenabfragen.

**01.10.2026 – gemessen wird die Route, nicht die Abfrage.** Der Dashboard-Feed
stand mit **183 Zeilen** in der Messung und las in Wahrheit **18 500**: Die Route
machte eine zweite Abfrage („ist die Erstbefüllung durch?"), die mit
`COUNT(*) FROM trophy` den ganzen Bestand zählte – bei jedem Öffnen des
Dashboards, und zusätzlich am Ende jeder der 108 Portionen der Erstbefüllung
(≈ 2 Mio.). Zusammen **4,16 von 5 Mio.** gelesenen Zeilen an einem Tag; der
Hinweis kam vom Nutzer. `offeneListen()` beantwortet dieselbe Frage aus
`trophy_progress` (431 Zeilen), die Feed-Route liest jetzt **607 statt 18 500**.
→ Regel: Wer eine Route misst, zählt **alles**, was sie tut. Eine Frage nach „ist
etwas offen?" beantwortet die kleine Tabelle, nicht die große.

**02.10.2026 (Nachtrag 21b) – der Leerlauf zählt mit.** Die Auswahl des
Store-Schritts las im **Leerlauf** 430 Zeilen und lief in jedem der 36 Aufrufe
des PSN-Fensters mit: Die Nacht stieg von 54 000 auf **69 444**. Ursache war
`… OR physical_release_status = 'nein'` auf einer Spalte ohne Index. Jetzt eine
CTE aus zwei Index-Lookups plus ein Teilindex (Migration 0032): **4 statt 430**
im Leerlauf, 341 statt 90 mit Arbeit, je Nacht 2 840 statt 12 760. Gefunden hat
es die Lesekosten-Messung **nach** dem Deploy, weil sie um den Leerlauf erweitert
worden war.

**Stufe 15 – `OR` über zwei Spalten in einer Unterabfrage.** Beide Spalten waren
indiziert, und SQLite wich trotzdem auf `idx_plan_offen` aus und las alle
Einträge der Art je Zeile: **12 000 statt 3 200** gelesene Zeilen.
→ Regel: zwei Unterabfragen (`NOT EXISTS … AND NOT EXISTS …`) oder eine `UNION`
zweier Index-Lookups mit den Filtern **innerhalb** der Teilabfragen.

**Stufe 16 – Keyset statt `(? IS NULL OR id < ?)`.** Mit dem Bind las die zweite
Seite des Änderungsprotokolls **2 052 statt 51 Zeilen**.
→ Regel: eine optionale Bedingung gehört als eigener Text ins Statement.

**24.09.2026 – fünf Terme, nicht sechs.** Fünf `UNION ALL`-Teile gehen, sechs
antworten mit `too many terms in compound SELECT` (SQLITE_ERROR 7500) – gemessen
gegen Produktion **und** lokale D1. Eine Zählertabelle als ein großes
`UNION ALL` ist damit ausgeschlossen; `SUM(bedingung)` und `GROUP BY` in einem
Batch (`src/db/stats.ts`).

**18.09.2026 – 100 gebundene Werte je Statement.** `/api/games` mit `limit=200`
antwortete in der Produktion mit `500`, weil `IN (?,…)` über eine ganze Seite das
Bind-Limit sprengt. `limit` wird seither auf 100 gekappt statt mit `D1_ERROR` zu
antworten.

**05.12.2026 (Nachtrag 24d) – der Testbestand ohne Wünsche, die lokale D1 mit anderem Plan.**
Die Wunsch-Prüfung in `NUR_WUNSCH` las in der Produktion je Release ohne Liste, Disc und
Berechtigung alle offenen Wünsche über `idx_plan_offen`: die Plattformtabelle **43 946** statt
4 394 Zeilen, Ende November mehr als 40 000 je Öffnen von Dashboard und Sammlung. Die
Lesekosten-Messung lief auf einem Bestand ohne Wünsche in Produktionsgröße, deshalb blieb der
Ausweg nach dem Wunschlisten-Import vom 27.11. unbemerkt – und am 28.11. wurde „keine
Optimierung“ auf eine Zahl ohne Ursache entschieden. Mit 300 Wünschen im Bestand hätte die Messung
ihn trotzdem nicht gezeigt: Die lokale D1 wählt `idx_plan_release` auch ohne Abhilfe, bei jedem
Bestand und auch nach `ANALYZE`; die Defektprobe blieb bei den Zeilen grün. Rot wurde erst die
Prüfung des Plans mit erzwungenem `idx_plan_offen`.
→ Eine Indexwahl wird mit `EXPLAIN QUERY PLAN` gegen die Produktion geprüft; `meta.rows_read`
der lokalen D1 sagt nichts über einen Plan, den die Produktion anders wählt (CLAUDE.md,
„Zeilenlese- und Schreibgrenze respektieren“).

---

## Wenn mehrere Maßnahmen zugleich ausgeliefert werden

**23.09.2026 – der Bind war es nicht.** Als der nächtliche IGDB-Schritt zwei
Nächte schwieg (Stufe 18b), war der gebundene Datums-Modifier in
`datetime('now', ?)` einer von **drei** Verdächtigen, und alle drei wurden
zugleich geändert. Danach stand er in der Spezifikation als gemessene Ursache.
Er war es nicht: Die auswählende Abfrage (`zumAuffrischen`) band weiterhin, weil
die Umstellung von 18b nur die **Zählabfrage der Statusanzeige** getroffen hatte
– und frischte trotzdem jede Nacht auf (49 Spiele am 23.09.2026). Belegt sind
die beiden anderen Maßnahmen: der fehlende Stempel für Spiele, die IGDB nicht
zurückgibt, und das fehlende `try/catch` um die IGDB-Schritte. Seit Stufe 18d
steht der Modifier überall als Text – als Stil, nicht als Erklärung eines
Ausfalls.

→ **Die größere Lehre:** Werden mehrere Maßnahmen gegen einen Fehler zugleich
ausgeliefert, ist hinterher **keine** davon belegt. Was als Vermutung gebaut
wurde, wird auch als Vermutung aufgeschrieben.

---

## Ein Schritt, der ruht, sagt warum

**27.09.2026 – vier Tage unbemerkt, 210 Einträge weg.** Der Kauflisten-Schritt
schrieb für Erfolg **und** Fehler dieselbe Marke `{fertigAm}` in `app_setting`.
Ein auf der ersten Seite gescheiterter Lauf sah damit aus wie ein vollständiger
und legte sich selbst für sieben Tage still – vier Tage unentdeckt, und in der
Produktion fehlten 210 Berechtigungen. Behoben in 18e mit `{fehlerAm}`.
→ Regel: Erfolg und Fehler dürfen nie dieselbe Marke hinterlassen. Gilt für jeden
periodischen Schritt mit Frist.

**27.11.2026 (gefunden 04.12., Nachtrag 20j-b) – 161 Store-Lücken aus einem stillen Kürzen.** Die Route nahm
bis zu 2 000 Releases für die Concept-Abfrage, der IGDB-Client schnitt still auf 50 ab, und gestempelt wurden
**alle** 207 – die nie gefragten als „nichts da" (46 mit Id). Die Frist von 30 Tagen hätte sie bis Ende Dezember
liegen lassen. Gesehen hat es der Nutzer an der Zahl in den Einstellungen, nicht ein Wächter. → Wer kürzt, wirft
(`RangeError` über 50), und gestempelt wird nur, was in der Anfrage stand – „nicht gefragt" und „nichts da" sind
zwei Ausgänge wie Erfolg und Fehler.

**27.09.2026 – die Nebenwirkung hing am Auslöser statt am Schritt.** Das
Wegräumen eines alten `fehler` am Zugang stand in `cronSchritt`. Der Knopf
„Kaufliste jetzt abrufen" holte daraufhin 210 Berechtigungen, und in den
Einstellungen stand weiter „Fehler beim letzten Versuch".
→ Regel: Wer einen zweiten Weg zu einem Schritt baut, erbt dessen Wirkung sonst
nicht – die Wirkung gehört an den Schritt.

**01.10.2026 (Stufe 18f) – derselbe Fall, eine Stufe später.** In der Nacht zum
01.10. bekam die zweite Spielzeit-Seite `403`; der Schritt schrieb `-1`, und
**179 von 379 Titeln** blieben einen Tag ohne frische Spielzeit, während 20
Aufrufe des Fensters leer liefen. 18e hatte denselben Fall für den Sync gelöst;
dieser Schritt war älter und hatte die Einsicht nie bekommen.

**01.10.2026 – vier Anläufe am Portionsknopf, und die naheliegende Vermutung war
falsch.** Der Knopf für die Einzeltrophäen hielt beim ersten echten Durchlauf
bei **126 von 431** Listen an – 5 464 Trophäen waren gespeichert und alle gestempelt, die Daten
also in Ordnung –, beim zweiten nach zwei Portionen bei **154**. Beide
Zahlen passten zu einem Ratenlimit mit noch offenem Fenster – belegt war es
nicht, und es stand als Vermutung da. Erst weil der dritte Versuch seinen
**Ausgang aufschrieb** (Zahl, Zeitpunkt und Grund in `app_setting`, das Neuladen
überlebend), war er erklärbar: Eine Portion mit 14 Listen und 401 Trophäen lief
sauber durch, danach kam keine Anfrage mehr an, und die Oberfläche wartete still
weiter. Kein Ratenlimit – `fetch` wartet von sich aus unbegrenzt, und die Portion
war nach der **falschen Grenze** geschnitten (14 Listen ≈ zehn Sekunden in einer
Anfrage, abgeleitet aus den 50 erlaubten Fremdanfragen statt aus der Dauer). Jetzt
`AbortSignal.timeout(30 s)` und **vier** Listen je Portion. Dazu drei Fehler in
der Oberfläche: ein fehlgeschlagener `fetch` sprang an jeder Meldung vorbei
heraus, Fortschritt und Meldung standen über bzw. mehrere Bildschirme unter dem
Knopf statt daneben, und der Fortschritt zählte die Listen *dieses* Durchlaufs
und begann nach einem Abbruch wieder bei null, obwohl schon 168 von 431 geholt
waren. Ohne die Aufzeichnung wäre die falsche Vermutung gebaut worden.

**29.09.2026 – NPSSO und Refresh-Token sind gemeinsam gestorben.** Der Nachtlauf
scheiterte um 03:00 im NPSSO-Rückfall – erreichbar nur, wenn Sony vorher den
Refresh-Token abgelehnt hat, obwohl dessen `refresh_expires_at` noch auf den
06.10. stand. Das NPSSO war **25 Tage** alt. Beides ist gemessen; **warum** der
Refresh-Token vor seiner Frist fiel, ist es nicht. Naheliegend, aber unbelegt:
ein Hängen an der NPSSO-Sitzung, aus der er stammt. Der Cron hat sich dabei genau
wie entworfen verhalten – ein Versuch, dann 35 stille Aufrufe.

**09.10.2026 – die Fixpunkt-Vermutung zum Refresh-Token galt als widerlegt (am 23.11. zurückgenommen, unten).** Am 01.10.2026 stand
`refresh_expires_at` auf dem 09.10., exakt zehn Tage nach der NPSSO-Eintragung, und zwei Nachtläufe
schienen den Zeitpunkt nicht zu bewegen. Daraus entstand die Vermutung, Sonys
`refresh_token_expires_in` zähle auf einen **festen Punkt** herunter – mit der prüfbaren Vorhersage,
dass der Lauf am 09.10. auf das NPSSO zurückfällt. Am 09.10.2026 hat der Nachtlauf um 03:05 schlicht
erneuert, und die Frist steht seither auf dem **19.10.2026 03:05**: zehn Tage ab der Erneuerung, nicht
ab der Eintragung. Kein Rückfall, keine neue Kette, `ausgang = 'offen'` unverändert (7.1).

Dass die Vermutung sich überhaupt prüfen ließ, liegt daran, dass sie **als Vermutung mit Datum und
Vorhersage** aufgeschrieben war. Wäre sie als Tatsache in den Abschnitt gewandert, stünde dort heute
eine falsche Erklärung – und niemand hätte am 09.10. nachgesehen.

**23.11.2026 – die Widerlegung stützte sich auf eine Spalte, die den Gegenfall nicht zeigen kann.**
„Kein Rückfall, `ausgang = 'offen'` unverändert" belegt nichts: Der Rückfall auf das NPSSO schreibt nicht
nach `psn_zugang`. Das Ablaufdatum steht auf dem 30.11. 03:00:40, zehn Tage nach dem Lauf vom 20.11.,
obwohl danach drei Nächte liefen. Die Fixpunkt-Vermutung ist wieder offen (7.1).

**23.11.2026 – „nicht heute mergen" war zu vorsichtig.** Empfohlen war, 18r-b bis zum 24.11. liegen zu
lassen, weil sonst die 30 h Stillstand rissen. Auf Nachfrage des Nutzers zeigte sich: Es drohte nur
ein Fehlalarm, kein Datenverlust, und je ein Handlauf der Actions vermied ihn. Die Folge einer Verletzung
gehört vor der Empfehlung benannt, nicht erst auf Rückfrage.

**24.11.2026 – dreimal an einem Tag ohne Vorteil aufgeschoben oder geteilt.** Die Spielzeit-Spitze sollte bis zum
NPSSO-Urteil am 05.12. warten, 18s „frühestens am 25.11." kommen und sein Testbestand ein eigener Schritt sein.
Auf die Frage des Nutzers nach dem Vorteil blieb jedes Mal keiner; 18s ging am selben Tag in einem Rutsch hinaus.
Wer Warten oder Teilen empfiehlt, nennt vorher, was sonst konkret verloren ginge.

**04.12.2026 – zum dritten Mal: „frühestens morgen".** Für 20j-b nannte ich den Deploy „frühestens morgen";
der Nutzer fragte „warum nicht mehr heute?". Die Store-Action läuft außerhalb des Cron-Fensters, ein Grund gab
es nicht – deployt wurde am selben Tag nach Durchsicht der Liste. Die Regel oben gilt also auch für Termine, die
ich aus Gewohnheit setze.

**27.09.2026 – die Egress-Vermutung ist widerlegt.** Der Ausfall der Kaufliste
in 18c war mit „Cloudflares Egress gegen `web.np.playstation.com`" erklärt
worden. Derselbe Worker erreicht den Host; die Kaufliste antwortet einwandfrei
(730 Einträge, gemessen am 27.09.2026). Was die Nacht zum 23.09.2026 zum
Scheitern brachte, **bleibt unerklärt** – wäre aber ab jetzt am nächsten Morgen
zu sehen.

---

## Im Aggregat sieht man die Wirkung, nicht die Ursache

**02.10.2026 (Stufe 20) – das Lesen der 79 Zeilen fand fünf Fehlgriffe.** Der
Abgleich hätte 79 Releases automatisch auf `physical_release_status = 'ja'`
gesetzt. **Jede Kennzahl sprach dafür:** Auf den 197 unabhängig durch IGDB
belegten Discs griff dieselbe Regel 180-mal, und die Fehlgriffe aus der
Vorab-Messung waren alle beseitigt. Das Lesen der 79 Zeilen fand fünf weitere –
ein Einwort-Titel in einem längeren Namen („Journey" → *Robinson: The Journey*),
ein Nachfolger („SteamWorld Dig" → *Dig 2*), ein PS2-Angebot, und zwei, die gar
keine Disc waren: ein **Konto für 261 €** und ein **Trophäen-Dienst für 226 €**.
Keiner war in einer Summe sichtbar, und eine Stichprobe hätte sie auch nur
zufällig getroffen. Vier neue Bedingungen beseitigen alle fünf und kosten einen
belegten und vier unbekannte Treffer.
→ Regel: Wer einen Schritt baut, der Nutzerdaten ohne Rückfrage ändert, legt die
**vollständige Liste des ersten Laufs** vor – dem Nutzer, und sich selbst.

**02.10.2026 (Stufe 21) – dieselbe Regel beim Store, drei Fallen.** Auch hier
sprach jede Kennzahl für den ersten Entwurf, und die Fehler standen in keiner
Summe: Bei Abo-Titeln ist der aktive Knopf die **PS-Plus-Werbung** (Baldur's
Gate stand mit 0,00 € statt 48,99 €, betroffen 17 von 57 Titeln), eine Seite
trägt zwölf bis vierzehn Blöcke und mehrere einen Kaufknopf **ohne** Preis
(Horizon: 50 111 gegen 62 420), und ein ungeschützter Rückfall nahm eine
**Demo für 0,25 €** (Kitchen `[demo]`).

**03.10.2026 (Nachtrag 21c) – gefunden hat es der Nutzer, nicht die Messung.**
Bei *Outcast: Second Contact* wurde die **Deluxe Edition** genommen – 49,99 statt
14,99 €, Faktor 3,3. Beide Produkte tragen denselben Titelschlüssel, weil
„deluxe edition" weggekürzt wird, und innerhalb der Treffergruppe stand Sonys
Standardprodukt vorn. Jetzt gewinnt dort der kürzeste Name. Gegen alle 57 Treffer
gemessen: **genau ein Fall.** Gefunden hat ihn der Nutzer beim Durchsehen der
Liste.

**Und die Folge, die dabei übersehen wurde:** Ein einmal gesetztes
`psn_product_id` wird von keinem automatischen Prozess erneut aufgelöst. Nach
21c stand bei *Outcast* deshalb weiter die Deluxe Edition, weil der billige Weg
sie nie wieder prüft. Der Satz „der Nachtlauf schreibt den Wert heute Nacht
selbst um" war falsch.
→ Regel: Wer eine Auswahlregel korrigiert, sagt dazu, dass **Altbestand sie nicht
sieht**, und baut einen Weg, sie zurückzunehmen (beim Store: Feld leeren löst
sofort neu auf).

**04.12.2026 (Nachtrag 20j-b) – die Demo stand seit dem 03.10. im Bestand.** Die Liste des ersten Laufs zeigte
eine Demo für 0,25 € als Preis; der Bestand hatte dieselbe Falle bei einem zweiten Spiel (PS4, „…Demo"). Der
Schutz vom 02.10. galt nur dem **Rückfall**, gewählt wurde die Demo aber in der ersten Stufe. Jetzt fallen
Probe-Wörter vor jeder Stufe heraus. Und weil Altbestand die Regel nicht sieht, muss der Nutzer das zweite Spiel
von Hand neu auflösen lassen – die Regel aus 21c, zum zweiten Mal gebraucht.

**04.12.2026 – „41 Käufe erledigt" war gezählt, nicht geprüft.** Ich meldete dem Nutzer nach dem Aufräumen der
Käufe ohne Spiel die Summen (übernommen, vermerkt, ausgeblendet). Er fragte, ob ich falsche Zuordnungen oder
ausgeblendete echte Spiele gefunden hätte – gesucht hatte ich nicht. Erst danach las ich die Zeilen: ein Spiel
doppelt (anderes Jahr, PS4-Remaster), rund ein Dutzend echte Spiele unter den ausgeblendeten. → Die Durchsicht
einer Arbeit des Nutzers ist eine Liste wie der erste Lauf, keine Summe.

---

## Rendern findet, was Lesen nicht findet

**Stufe 19 – drei Fehler, beim Lesen des Codes unsichtbar:** ausgeblendete
Navigationspunkte, die doch erschienen; eine Knopfreihe, die dem Titel 66 Pixel
ließ; fünf Symbolknöpfe in einer 171 px breiten Kachel.

**Stufe 19a – vier weitere:** doppelte Überschriften durch die Regelreihenfolge,
eine Marke am falschen Knopf mangels `position: relative`, „Invalid Date" (die
Funktion `datum()` kannte ISO und den blanken Tag, aber nicht SQLites
Schreibweise mit Leerzeichen), und eine Tafel, die oben auf der Seite statt unter
ihrem Knopf aufging.

**Stufe 19b – drei Klassenkollisionen in einer Stufe.** `App.css` hat über 3 600
Zeilen, und drei neue Namen trafen auf bestehende:

- `.deckel` ist der Cover-Platzhalter mit Seitenverhältnis und 1,6 rem Schrift –
  und machte die zugedeckte Trophäe zu einem leeren Kasten.
- `.chips` ist die Filterleiste der Sammlung, ragt mit negativen Rändern heraus
  und bringt eine Linie mit – in der Trophäenliste ragte die links heraus und
  hörte rechts mitten im Kasten auf.
- `.stufe` war Tabellenzeile (19a) **und** Trophäenzeichen (19c); die spätere
  Regel gewann, machte die Tabellenzeilen inline und die farbigen
  Verhältnisbalken unsichtbar. Die Zeichen heißen jetzt `.stufenzeichen`.

Gefunden hat alle drei der Nutzer, nicht das Rendern – im Bild sieht man die
Wirkung, nicht die Ursache.
→ Regel: Vor jedem neuen Klassennamen in `App.css` danach greppen; wer eine
bestehende Klasse mitbenutzt, prüft ihre Regeln **ganz**, nicht nur die Farbe.
Ein Klassenname ist eine Zusage über seinen Kontext.

**01.10.2026 – der Asset-Hash beweist nur, dass es ankommt, nicht dass es
wirkt.** `main` hatte **zwei** `max-width`-Regeln an derselben Auswahl – eine aus
Stufe 5, eine aus der Gestaltungslinie von Stufe 19. Geändert wurde die erste,
gewirkt hat die zweite: Die 80 rem blieben wirkungslos, das Layout blieb bei
64 rem – auf einem 1920er Bildschirm hörte die Kopfzeilen-Linie damit nach 1 024 px mitten im
Fenster auf, und die Glocke hängt an ihrem Ende, und der gemeldete Fehler war am nächsten Tag unverändert da. Gemeldet,
gebaut, deployt, Hash geprüft – und geprüft war nur der Hash. Jetzt trägt die
ältere Regel keinen Deckel mehr; bei 1920 px endet die Kopfzeilen-Linie bei
1 705 und der Feed bei 1 697.
→ Regel: Bei einer Gestaltungsänderung gehört das **Bild** zur Prüfung, nicht die
Prüfsumme.

**27.09.2026 – dreimal falsch erklärt, bis es gemessen war.**
`min-height: 100dvh` auf `body` machte mit `viewport-fit=cover` jede Seite um die
sicheren Bereiche zu hoch: **854 gegen 800** auf dem Gerät des Nutzers, 54 px
Überhang. Vorher ging `viewport-fit=cover` auf Verdacht live und war es nicht;
erst Bildschirmfoto und Pixelmessung zeigten, dass der Strich außerhalb der Seite
liegt. **`env(safe-area-inset-*)` ist headless null, auf dem Handy nicht** –
nachstellbar ist die Geometrie nur, indem die `env()`-Regeln im Browser durch
feste Pixelwerte ersetzt werden. Deshalb gibt es jetzt den Block **„Anzeige"** in
den Einstellungen, der Fenster, Bildschirm, sichere Bereiche und Überhang dort
ausliest, wo sie gelten. Im selben Zug: Im Spieldetail lagen **112 px** unter dem
letzten Element, weil die Ansicht zusätzlich zu `main` noch einmal polsterte.

**Dass etwas genau passt, ist kein Bestand.** In 19c hatte die Wortspalte eines
Knopfes exakt die Breite ihres Textes (49 px), und auf dem Gerät fehlte trotzdem
ein Pixel.
→ Regel: immer drei Breiten rendern – **360 × 800** (das Gerät des Nutzers),
390 × 844 und 1280 × 900. Was bei 390 *gerade eben* passt, schneidet bei 360 ab.

**01.10.2026 – jede Zahl über tausend war betroffen.** Das Tausendertrennzeichen
ist ein Leerraum und damit eine Umbruchstelle: Bei 360 px wurde aus „2 348" ein
„2" über einem „348". Die Zahl trägt jetzt `white-space: nowrap`.

**02.10.2026 (Stufe 20e) – das eine Bedienelement, das die Linie nicht
mitmachte.** Die Sortierung war in fünf Listen ein natives `<select>` – das
einzige Steuerelement, das die Gestaltungslinie aus Stufe 19 nicht mitmachte, und
die Richtung ließ sich gar nicht wählen. Aufgefallen ist es dem Nutzer.
→ Regel: **Ein neues Bedienelement ist fast immer schon da.** Vorher in der
Anwendung nach einem gleichartigen suchen: verankertes Menü
(`.menueanker` + `.menuetafel`), Chip mit Tafel (`Chips`), Auswahltafel
(`ZustandTafel`, `QuellenTafel`). Native Felder bleiben richtig, wo sie ein
**Formular** bedienen.

**02.10.2026 – ein umgekehrter Vergleicher stellt „unbekannt" nach vorn.** Der
erste Entwurf der Sortierrichtung kehrte den Vergleicher um, und absteigend
standen prompt die Releases *ohne* Preis vorn.
→ Regel: Die Richtung gehört **in** den Vergleicher hinein, nicht um ihn herum.

**Eine neue Ansicht bekommt vorher einen Prototyp.** In Stufe 19 und 19a
entstanden die tragenden Entscheidungen beide Male erst im Bild; 19a lief über
sieben Fassungen, 19c über drei Prototypen und sechs Runden am Gerät, die
Trophäenliste über vier Rückmeldungen. In Stufe 19a war die **Desktop-Fassung**
des Dashboards schlicht vergessen, bis der Nutzer danach fragte.

---

## Berichten

**21f – gefilterte Testausgabe.** `npm test | tail -3` schnitt die Zeile mit den
Fehlschlägen weg, und 21f ging mit **sieben roten Tests** in einen Commit. Die
Zusammenfassung steht nicht immer am Ende.
→ Regel: auf `Test Files`/`Tests` greppen oder ungefiltert lesen.

**Stufe 21 – die nachgebaute Abfrage.** Für den Bericht „neun Einträge warten
noch" war die Auswahl des Schritts von Hand nachgebaut und dabei dessen eigene
Ausnahme vergessen. In Wahrheit waren acht davon dauerhaft ausgenommen und nur
einer offen.
→ Regel: Wer berichtet, was ein Schritt tun wird, führt **dessen** Abfrage aus.

**29.09.2026 – „der neueste Lauf" war der vorherige.** Direkt nach dem Push hat
GitHub den neuen Lauf oft noch nicht angelegt, und `gh run list --limit 1`
liefert dann den vorherigen. So wurde ein grüner Deploy gemeldet, während die
Migration gar nicht angewendet war – aufgefallen ist es erst, weil die neue
Tabelle in der Produktion fehlte.
→ Regel: `gh run list --json databaseId,headSha` und die Zeile nehmen, deren
`headSha` zu `git rev-parse HEAD` passt. (Für Logs `gh api
repos/ermerp/trophytracker/actions/jobs/<job-id>/logs` – `gh run view --log`
liefert in Version 2.46 stillschweigend nichts.)

**22.09.2026 – auch ein GET kann schreiben.** `GET /api/scan/:ean/online`
vermerkte den gefundenen Titel am offenen Scan und veränderte so beim **Prüfen**
echte Daten.
→ Regel: Vor dem Prüfen in den Code sehen und mit Wegwerf-Daten arbeiten, nie
mit echten.

**09.10.2026 – die Zahl, auf der eine Entscheidung stand, war geschätzt.** Zur
Wahl des Testreporters hiess es in der Frage an den Nutzer, der Standardreporter
drucke „rund 1 300 Zeilen" und `dot` mache daraus „wenige". Beide Zahlen waren
geraten; der Nutzer entschied daraufhin für `dot`. Gemessen waren es dann
**71 Zeilen** für den Standard, **209** für `dot` und **89** für ein
ausdrückliches `["default"]` – die Entscheidung kehrte sich um, nachdem sie
gefallen war. Die eigentliche Flut waren 58 Wrangler-Zeilen, die kein Reporter
betrifft.
→ Regel: Eine Zahl, auf der eine Entscheidung ruhen soll, wird **vor** der Frage
gemessen.

**11.10.2026 – der Hinweis, mit dem der Nutzer nichts anfangen konnte.** Zum
Abschluss von 20f hiess es unter „Was du jetzt tun kannst": ein Spieldetail
öffnen, „am besten bei einem Release mit Store- *und* Gebrauchtpreis". Alle drei
Reihen tragen aber nur **12 von 490** Releases; der Nutzer suchte und fand
keines. Die Stelle war längst bekannt: Release 475 war in der Planung als
Beispiel mit drei Reihen gemessen worden und stand so auch im Prototyp.
→ Regel: Wer dem Nutzer sagt, wo er etwas ansehen soll, nennt die Stelle, nicht
ihre Beschreibung.

**05.12.2026 – die Stelle, an der das Spiel nicht war.** Für die Korrektur der
Store-Adresse an Resident Evil 2 (PS4) hiess es „in der Sammlung öffnen". Das
Spiel war aber ein offener Wunsch ohne Besitz und Trophäen und stand nur in der
Wunschliste; der Nutzer suchte vergeblich. Ein Blick auf Besitz und Listen des
Releases hätte eine Abfrage gekostet.
→ Regel: Die genannte Stelle wird vorher nachgesehen, nicht aus dem Fall
geschlossen.

---

## Migrationen, Export, Sicherung

**Stufe 19b – ein Test fand es, bevor es irgendwo hinkam.** Der Vollexport
sortierte jede Tabelle mit `ORDER BY rowid`, und eine `WITHOUT ROWID`-Tabelle hat
keine: Der ganze Export antwortete mit `500`. Gefunden beim Bauen, nicht in der
Produktion.
→ Regel: Eine neue Tabelle gehört zugleich in `EXPORT_TABELLEN` oder
`NICHT_EXPORTIERT` **und** braucht einen Blick auf `EXPORT_ORDNUNG`.

**14.09.2026 – der Dump ließ sich nicht unverändert einspielen.**
`wrangler d1 execute --file=backup.sql` gegen eine frische Datenbank scheiterte:
`d1 export` schreibt in `sqlite_master`-Reihenfolge, und `release` stand an
Dump-Zeile 1515, während `INSERT INTO "physical_copy"` schon in Zeile 467 kam –
neun Tabellen verweisen auf `release`. Der Fehler steckte **seit Stufe 3** im
Backup und wäre ohne die Probe erst im Ernstfall aufgefallen. Probe: Dump
910 717 Byte, 1 762 `INSERT`-Anweisungen.
→ Regel: Die Wiederherstellung wird geprobt, nicht angenommen (`scripts/dump-ordnen.mjs`).

**23.09.2026 – 2,31 von 3,26 MB waren Rohantworten, die nie jemand löschte.**
`psn_raw_response` wuchs mit jedem Lauf und wanderte über `d1 export` in jede
wöchentliche Sicherung. Stufe 18d baute einen Aufräumschritt: die jüngsten drei
Läufe und alles Nichtnormalisierte bleiben.
→ Regel: Roh abgelegt wird nur, wo alle drei Merkmale zusammentreffen – teurer
Abruf, komplexe Normalisierung, **einzige** Aufzeichnung.

**01.10.2026 – eine neue Tabelle fehlte im Sicherungsabgleich.**
`scripts/sicherung-pruefen.sh` kannte `psn_zugang` nicht; eine abgeschnittene
neue Tabelle wäre nicht aufgefallen.

**Stufe 16 – `meta.changes` über den Batch.** `PlanRepository.erledigen` gab die
Summe über den ganzen Batch zurück, und damit zählten die Protokollzeilen mit.
→ Regel: Rückgabewerte aus `meta.changes` kommen nur von der eigentlichen
Änderung.

**Views und ihre Basistabellen.** Gemessen gegen SQLite 3.46.1:
`RENAME COLUMN` schreibt die View-Definition selbst um, aber ein
Tabellen-Neuaufbau (`DROP TABLE` + `RENAME TO`) und `DROP COLUMN` scheitern laut
mit `error in view …`. Der Neuaufbau ist SQLites Standardweg für jede
Constraint- oder Typänderung – ohne vorheriges Droppen der Views in **derselben**
Migration ist er nicht ausführbar, und in der Pipeline wäre das ein roter Deploy
mit halb angewendeter Migration. Und: Bei `SELECT *` wächst die Ergebnismenge
einer View nach einem `ADD COLUMN` lautlos mit, während die Definition in
`sqlite_master` unverändert bleibt – der eine Fall, in dem SQLite still
danebengreift.

---

**15.11.2026 – die Klartext-Prüfung kannte die neue Spalte nicht, und der Deploy, der
sie anlegte, konnte das nicht zeigen.** Stufe 18q legte am 12.11. das Access Token
verschlüsselt in `psn_credentials` ab (Migration 0038). `scripts/dump-pruefen.sh`
erwartete höchstens vier Base64-Werte und kein `access_token` in einer `INSERT`-Zeile.
Der Deploy von 18q lief grün, weil der Dump **vor** der Migration entsteht: Die Spalten
gab es noch nicht. Der nächste Deploy – 18p, drei Tage später – stand mit zwei Meldungen
vor der Migration: sechs Werte statt vier (108/16/72/16/3 856/16 Zeichen, alle Chiffrat
oder IV) und ein Treffer für `access_token`, der in keiner der 27 Datentabellen stand,
sondern im Dateinamen `0038_access_token.sql` in `d1_migrations`. Die Produktion blieb
unberührt auf 18q; die wöchentliche Sicherung desselben Tages wäre an derselben Prüfung
gescheitert. Nachtrag 18q-b nimmt `d1_migrations` aus und erwartet sechs Werte, gegen
fünf eingebaute Defekte belegt.
→ Regel in [14.5](spec/14-backup-export.md): Wer eine verschlüsselte Spalte anlegt,
ändert die Prüfung in derselben Stufe – ihr eigener Deploy beweist nichts.

## Das Dokument hat sich dreimal selbst korrigiert

Jedes Mal war eine Zahl in der Spezifikation falsch, und jedes Mal war der Grund
derselbe: Sie war gerechnet und nicht gemessen, oder sie zählte nur einen Teil.

**28.09.2026 – „die Nacht rund 54 000 Zeilen".** Das war die Summe der
**Leerlauf**-Aufrufe; die arbeitenden waren nie gemessen. Es waren gut **200 000**,
mit einer Spitze von 1 335 628.

**24.09.2026 – „siebzehn Aufrufe je Nacht".** Die Bilanz in 10.1 zählte Spielzeit
und Besitz mit je einem Aufruf, während 7.7 für dieselben Schritte zwei und
fünfzehn nennt. Es sind **einunddreißig** – und zusammen mit einer
Kaufliste-Nacht und den gemeinsam fälligen IGDB-Stempeln (368 der 477 Spiele
trugen den 22.09.2026) wären es **37 von 36** Aufrufen. Das war der Anlass, das
Cron-Fenster zu teilen.

**02.10.2026 – „`psn_product_id`, bei 0 von 490 gefüllt".** Die Vorbedingung in
7.4 las sich wie eine Sperre für Stufe 21. Gemessen war sie keine: IGDB nennt
eine Concept-Id, die Concept-Seite trennt daraus die Plattformen, und das
Ergebnis füllt die Spalte selbst.

→ Regel: Was berichtet wird, kommt aus der Sache selbst, nicht aus einem Ersatz.

---

## Entwürfe, die das Messen gekippt hat

**Stufe 20 – drei Entwürfe in einer Messung.** 980 Abfragen über alle 490
Releases haben gekippt: (1) Die Plattform kommt aus eBays strukturiertem Aspekt
statt aus dem Titel – Händler nennen sie dort gar nicht, der erste Messlauf fand
**0 von 90** Händlerangeboten. (2) Die Schwelle für fremde Worte skaliert mit der
Titellänge statt flach zu sein – eine flache Grenze von drei Zusatzworten ließ
zwei Fehlgriffe desselben Musters stehen. (3) **Wikidata ist als Quelle für „nur
digital" verworfen** – 20 % Fehlrate (48 von 235) gegen die belegten Discs.

**29.09.2026 – Sony sagt 60 Tage, gehalten hat der Zugang 25.** `expires_in`
nennt 5 182 926 Sekunden (~60 Tage); der Zugang vom 04.09.2026 hielt 25 Tage.
Deshalb wird nach **Alter** gewarnt, ab 18 Tagen, nicht nach Sonys Zahl – und
deshalb zeichnet `psn_zugang` auf, statt zu schätzen.

**Der Kopierschritt lässt sich nicht abschaffen, nur kürzen** (gemessen am
29.09.2026). Sony spiegelt die fremde Origin und erlaubt Anmeldedaten, CORS steht
also offen; trotzdem kam `403`, während dieselbe Adresse im selben Browser direkt
den Wert lieferte. Der Browser hängt das Cookie bei fremder Herkunft nicht an
(`SameSite`), und ein neues Tab ist wegen der Same-Origin-Policy ebenso zu.

**Der erste Entwurf der finalen Reihenfolge war falsch.** Er stellte die
Oberflächenprüfung **vor** die Finalisierung der Sammlung. Der Nutzer hat
eingewandt, dass sich die Arbeitsansichten danach nicht mehr prüfen lassen, weil
ihnen das Material fehlt.

---

## Warum es für „nur digital" keine Quelle gibt

Nicht aus Mangel an Recherche, sondern weil es die Tatsache nicht gibt (gemessen
am 02.10.2026): Wikidatas Vertriebsformat liegt bei **20 %** der belegten Discs
falsch, IGDBs `external_games.media` ist zu 90 % leer (1 447 ohne Wert, 128
physisch, 34 digital, nur 12 Spiele betroffen), MobyGames kostet 9,99 $/Monat.
Vor allem aber ist „nur digital" **keine stabile Tatsache**: Limited Run hat über
160 digitale Titel nachträglich auf Disc gebracht, 20 bis 30 je Zyklus, darunter
drei aus dieser Sammlung.

Was sich bauen lässt, ist eine **begründete Abwesenheit**: Findet eBay in der
Plattform-Kategorie gar kein Angebot, trifft das bei bekannten Discs nur zu 3 %
zu (8 von 235). Das steht als Hinweis in der Lückenansicht, nicht als Wert in der
Spalte.

---

## Warum es keine offenen Scans mehr gibt

Stufe 17 legte einen unbekannten Barcode als **offenen Scan** ab, Stufe 17b holte
dazu nachts einen Titel bei upcitemdb, Ansicht `/scans` arbeitete sie ab.
Gemessen an 56 Codes des PS3-Regals kannte die Quelle 35, davon führten 22 zu
genau einem Spiel. Der Nutzer hat das am 21.09.2026 abgeschafft, und seine
Begründung ist die Lehre:

> *Es ist mir unmöglich, jetzt noch herauszufinden, welche Spiele es waren.*

Ein Code ohne seine Hülle lässt sich später nicht mehr zuordnen – genau die
Erfahrung, die zur Live-Auflösung geführt hat. Seit der Scanner Titel sofort
liefert (eBay, sonst upcitemdb) und „Spiel anlegen" im selben Fenster steht, gibt
es nichts mehr zu vertagen: Wer gerade nicht zuordnen kann, überspringt und
scannt die Disc später erneut.

---

## Eine gemessene Größe zurückzuschreiben ist eine Rückkopplung

**11.10.2026 – die Tafel am Preis wuchs bei jedem Durchgang.** Das Punktmenü der
Angebotskorrektur (20h) misst beim Aufklappen die eigene Breite, um sich am
Fensterrand zu klemmen, und schrieb sie als `width` zurück. `offsetWidth` ist
**immer** die Rahmenbreite, `.tafel` rechnet aber in `content-box` – die App
setzt nirgends ein globales `box-sizing: border-box`. Also kamen Polster und
Rahmen bei jedem Durchgang obendrauf: **358 → 386 → 414 px**, bis die Tafel bei
390 px Fensterbreite 32 px rechts aus dem Bild stand.

Gesehen wurde es im **Bild**, nicht im Code und nicht in einem Test: Die
Zwischenwerte standen in keiner Ausgabe, und der Fehler sah aus wie ein zu
breites Menü. Gefunden wurde die Ursache erst, als die Breite über einen
`MutationObserver` bei jedem Schritt mitgeschrieben wurde – die Spur zeigte
drei verschiedene Werte, wo einer hätte stehen müssen.

Davor derselbe Vorfall in klein: Die Tafel benutzte zuerst `.menuetafel`, die
mit `right: 0` am Anker hängt. Im Spieldetail und in der Sortierleiste steht
der Anker am rechten Rand, hier mitten in einer Textzeile – die Tafel lief bei
360 px links aus dem Bild. **Ein Klassenname ist eine Zusage über seinen
Kontext**, und diese galt nur für Anker am Rand.

→ Regel: Eine gemessene Größe nie als derselbe Wert zurückschreiben, ohne die
Einheit zu prüfen, die beide meinen. Und: Gestaltung wird angesehen, nicht nur
gebaut – beides wäre in keinem Test aufgefallen.

---

## Zweimal dieselbe Korrektur von Hand ist ein Muster

**11.10.2026 – „ich habe gleich mehrfach verworfen".** Stufe 20h war seit
einer Stunde live, als der Nutzer das nebenbei erwähnte. Beide Angebote, die
er verworfen hatte, trugen „Nur Disc" im Titel. Erst diese Bemerkung war der
Anlass, den Bestand zu durchsuchen – dort standen **9 von 355 Angeboten
(2,5 %)** mit demselben Muster, alle im Marktkanal. Die Zahl war vom ersten
Tag an messbar; gefehlt hat nicht die Messung, sondern der Anlass.

Daraus wurde 20h-b, und dabei zeigte sich, dass die naheliegende Lösung
falsch gewesen wäre: „Nur Disc" in `KEIN_DATENTRAEGER` hätte auch den
Disc-Nachweis gekostet – eine lose Disc belegt die Disc-Fassung besonders
gut. Zwei Listen und zwei Antworten statt einer.

→ Regel: Eine Korrektur, die der Nutzer zweimal von Hand vornimmt, ist ein
Befund und wird gemessen.

---

## Ein Bauplan ist eine Behauptung über den Code

**11.10.2026 – „ist schon die eine Stelle für alle vier Vorkommen".** So stand es
im Bauplan zu 20h über `frontend/src/Preis.tsx`. Tatsächlich benutzten nur drei
Ansichten die Komponente; die `ReleaseKarte` im Spieldetail rendert ihren Preis
seit Stufe 20 selbst, mit eigener „Angebot ansehen"-Zeile. Hätte das Menü nur in
`Preis.tsx` gehangen, wäre es im Spieldetail nicht erschienen – und der Bauplan
hätte recht behalten, nur die Oberfläche nicht.

Gefunden beim Lesen des Codes **vor** dem ersten Handgriff, nicht beim Bauen.
Der Satz war zum Zeitpunkt des Plans schon falsch, nicht veraltet.

→ Regel: Ein Bauplan sagt, was gelten **soll**; was gilt, sagt der Code. Beim
Lesen des Plans wird jede Behauptung über den Bestand nachgesehen.

---

## Eine Option, die schätzt, entscheidet falsch

**20.10.2026 (Nachträge 19-b bis 19-d) – drei Folgen versprochen, keine gemessen.**
Für den Überlauf des Dashboards bei 1280 px schlug ich `minmax(0, 1fr)` vor
(„vermutlich hilft"): Die Seite passte danach, aber die Kacheln lagen 42 px über
dem Feed. In der nächsten Frage stand „die Zahlen rund zwei Drittel so groß, auf
breiten Schirmen unverändert" – es wurde die Hälfte (20 statt 38 px), und durch
den Deckel von `main` nie wieder 2,4 rem. Die gewählte Option versprach „der Feed
bleibt rechts"; bei 800 px blieben dann links 216 px für Blöcke ab 220. Der
Nutzer entschied dreimal auf einer Beschreibung, die nicht gemessen war.
Dazu zweimal: Lokal mit erfundenen Daten passte alles, in der Produktion nicht –
die Stufenzahlen brauchten 366 px in 336, die Tabellen 472 in 440. Erfundene
Zahlen haben andere Stellen als echte.
→ Was eine Option verspricht, wird vor der Frage gemessen (Regel in CLAUDE.md,
Arbeitsweise); eine Gestaltungsänderung wird in der Produktion auf Überstände
gemessen, als Zahlen (Regel in CLAUDE.md, Arbeitsweise).

---

## Ein Test, der nichts prüfte, ist grün

`test/keine-lecks.spec.ts` hält die Regel aus Abschnitt 15.3: Geheimnisse
dürfen nie in einer Antwort, einer Fehlermeldung oder im Log erscheinen. Der
Test setzt in jede Fremdantwort einen Markierungswert und sucht ihn in allen
Ausgaben.

Für den Fall aus Stufe 18e – der Körper einer PSN-Fehlerantwort darf nicht in
die Meldung wandern – stand im Fake `MARKIERUNGEN.accessToken`. Diesen
Schlüssel gab es nicht; er heißt `access`. Der Antwortkörper lautete also
wörtlich `Fehler: undefined`, und der Test prüfte **12 Tage** nichts
(27.09.2026 bis 09.10.2026). Sein eigener Kommentar versprach das Gegenteil:
*„Wer die Schablone später um den Antwortkörper erweitert, fällt hier auf."*

Gefunden hat es nicht ein Testlauf, sondern `tsc` – die Typen des Workers
wurden bis dahin nirgends geprüft (vitest transpiliert mit esbuild,
`npm run build` baut nur das Frontend). **Ein Zugriff auf einen Schlüssel, den
es nicht gibt, ist in JavaScript `undefined` und kein Fehler**; in einem Test
ist er deshalb unsichtbar, weil der Test grün bleibt.

Zwei Lehren:

1. **Ein reparierter Test wird gegen ein echtes Leck gehalten.** Nach der
   Korrektur wurde die Schablone in `holeTrophyTitlesSeite` absichtlich um
   `await antwort.text()` erweitert: Vier Tests wurden rot, und das Leck reichte
   bis in `app_setting` (den Cron-Verlauf) und `backup.json` – ein fremder
   Fehlertext wäre also dauerhaft gespeichert und mitexportiert worden. Danach
   zurückgebaut. Der erste Versuch traf die falsche der beiden Stellen mit
   derselben Schablone (`trophyJson`, die der Sync nicht nimmt) und blieb grün –
   auch das ist Teil der Lehre: Wer einen Nachweis führt, prüft, dass die Probe
   überhaupt am geprüften Pfad liegt.
2. **Eine Messung aus einer schon veränderten Arbeitskopie ist keine
   Ausgangszahl.** Der erste Lauf in `test/` zählte 52 Fehler, ein Lauf gegen
   den unberührten Stand in einem eigenen `git worktree` 102. Berichtet wurde
   zuerst die falsche Zahl.

**20.10.2026 (Nachtrag 20i-b) – eine Defektprobe hat die eigene Änderung
gelöscht.** Für die neuen Tests baute ich drei Defekte nacheinander in den
Arbeitsbaum ein und nahm sie jeweils mit `git checkout -- <datei>` zurück. Die
erste Probe lag in `src/db/markt.ts`, und dieselbe Datei trug schon die
Änderung, um die es ging (`MARKT_FRIST_STUNDEN` 20 → 12): Der Checkout setzte
beide zurück. Aufgefallen ist es nur, weil in der zweiten Probe auch der
Fristtest rot wurde und `git status` die Datei nicht mehr führte – sonst wäre
ein Nachtrag ohne seine Hauptänderung gemergt worden, mit grünen Tests.
→ Defektproben laufen in einem eigenen `git worktree` mit den Änderungen, nie
mit `git checkout` im Arbeitsbaum (Vorgabe des Nutzers vom 20.10.2026; Regel in
CLAUDE.md, Arbeitsweise).

## Die CPU-Grenze war geduldet, nicht eingehalten

**10. bis 16.10.2026 – eine Woche Wartung mit Lücken, und der Verlauf sah aus wie
„nichts zu tun".** Ab dem 11.10. lief der Jahre-Schritt an keinem Tag mehr,
`psn_raw_response` wuchs auf neun Läufe statt drei, und der Gebrauchtpreis-Schritt
schaffte seine 431 Releases nicht mehr; am 11.10. lief er gar nicht. Im Verlauf stand
davon nichts: Am 16.10. zeigte er `markt ×16 06:06–08:56`, und dass dazwischen
**18 Aufrufe** fehlten, fiel erst am Abgleich mit den Stempeln in `release` auf – ein
Aufruf um 06:30 hatte 12 statt 20 Releases gestempelt und keine Zeile hinterlassen.

Die erste Vermutung lautete „nicht ausgelöst". Die Analytics widerlegten sie: 863 von
864 Aufrufen waren da, die fehlenden mit `exceededResources` bei genau 10,0 ms. Und sie
zeigten mehr, als gesucht war: **Auch die erfolgreichen Aufrufe lagen weit über
10 ms** – Leerlauf 12–20, Spielzeit 200–250, Gebrauchtpreise bis 170 –, und zwar seit
Beginn der Messung am 05.10. Die Spezifikation führte seit Stufe 18 „Seite holen
≈ 3 ms, auswerten 5–7 ms"; diese Zahlen waren nie gegen Cloudflare gemessen. Gelaufen
ist es, weil Cloudflare seltene Überschreitungen duldet. Ab dem 10.10. – der
Marktaufruf sprang an dem Tag ohne Deploy von rund 70 auf 140 ms – wurde die Duldung
für Stunden ausgesetzt, und dann starb jeder Aufruf, auch der Leerlauf.

Drei Lehren:

1. **Was eine Laufzeit duldet, ist keine Einhaltung.** Eine Grenze, die nur bei
   dauerhafter Überschreitung greift, beweist mit jedem durchgelaufenen Aufruf nichts.
   Gemessen wird an der Quelle (`workersInvocationsScheduled`: eine Zeile je Aufruf
   mit CPU-Zeit und Status), nicht am Ausbleiben von Fehlern.
2. **Ein Abbruch durch die Laufzeit erreicht kein `catch`.** „Auch ein Absturz wird
   vermerkt" galt nur für Ausnahmen. Eine Spur, die überlebt, muss **vor** der Arbeit
   geschrieben werden (Marke „begonnen", 18g).
3. **Eine Zahl in der Verlaufszeile, die sich nie bewegt, verdeckt den Stillstand.**
   `offen=59` stand in jeder Marktzeile jeder Nacht – es waren die Releases außerhalb
   der Auswahl. Dieselbe Lehre wie 18d, an einer Zeile, die jünger ist als die Lehre.

Nebenbei: Die Lesekosten-Messung des Leerlaufs zählte die Auswahl des Marktschritts
nicht mit (**430 Zeilen** je Aufruf, obwohl nichts fällig ist) und rechnete den
Schreibpfad mit zehn statt zwanzig Releases. Und die Auswahl dort war eine Abschrift
mit der 14-Tage-Frist aus Stufe 20, während der Code täglich fragt – seit 18g misst der
Test mit der Bedingung des Codes.

**16.10.2026 (Stufe 18h) – gespart wurde an der falschen Stelle.** Seit Stufe 18 war die
10-ms-Grenze eine Grenze für **Rechenarbeit**: eine Seite holen *oder* auswerten, Sammlung einmal
vorbereiten, Portionen nach Fremdanfragen schneiden. Gemessen ist, dass das Rechnen klein ist –
der Leerlauf rechnet 1 ms, die Spielzeit für 200 Titel 6 ms – und der **D1-Aufruf** der Posten:
rund 0,7 ms je Abfrage, 217 Abfragen für eine Spielzeit-Seite, 170 ms. Ein Batch mit 100
Anweisungen kostete 2 ms, 100 einzelne Abfragen 35–45. Die Lesekosten-Messung zählt Zeilen und
sah davon nichts: Zeilen sind fast umsonst (1 000 in einer Abfrage: 2,3 ms), Aufrufe nicht.
→ Regel in CLAUDE.md (CPU-Grenze): Gezählt wird nicht die Arbeit, sondern die D1-Aufrufe je
Cron-Aufruf.

**16.10.2026 – vorgeschlagen war, in einer Vorschau-Version des Produktions-Workers zu messen.**
Sie hätte alle Routen, die Produktions-D1 und alle Secrets getragen, und ob Access die
Vorschau-Adressen schützt, war nicht geprüft. Der Nutzer hat es abgelehnt; gemessen wurde in einem
eigenen Worker ohne Bindungen, dann mit einer Wegwerf-D1, beide danach gelöscht. Der Ersatz war
nicht schlechter: Der Leerlauf ließ sich daraus in Rechnen, D1-Aufrufe und Start zerlegen, was in
der Produktion gar nicht ginge.
→ Regel in CLAUDE.md (Arbeitsweise, „Auch ein GET kann schreiben").

**17.10.2026 – der Sprung vom 10.10. war ein Umzug.** Seit 18g stand in 10.1, der
Gebrauchtpreis-Aufruf sei am 10.10. um 07:00 ohne Deploy von rund 70 auf 140 ms gesprungen –
ungeklärt. Die Auswertung der Nacht zum 17.10. sollte den Effekt von 18g und 18i zeigen und fand
etwas anderes: `workersInvocationsAdaptive` nennt je Aufruf das Rechenzentrum, und vom 10. bis
16.10. lief **jeder** Cron-Aufruf in Singapur, davor jede Nacht in Newark, am 17.10. verstreut über
die USA. Der Sprung lag schon vor dem Sync um 03:00 und traf jeden Schritt (Sync 10 → 16 ms,
Spielzeit 130 → 230). Innerhalb einer einzigen Nacht streute der PSN-Leerlauf je Standort um 5 ms –
mehr, als 18i bewirken sollte. Dessen Wirkung ist deshalb nicht belegt: Am selben Standort (EWR) lag
der Leerlauf mit Token-Erneuerung bei 10,4 ms, ohne bei 11,5.
→ Nächte nur je Standort vergleichen (10.1); der Vergleich zweier Nächte ohne Standort ist keiner.
Nebenbei: `workersInvocationsScheduled` war an diesem Morgen seit dem Vortag leer – die Regel nannte
ihn als einzige Quelle. → Regel in CLAUDE.md (CPU-Grenze) ergänzt.

**17.10.2026 (Stufe 18j) – die Messung des Leerlaufs war zum dritten Mal eine Abschrift.** Die
Lesekosten des Leerlaufs standen in `test/lesekosten.spec.ts` als Summe nachgebauter Einzelabfragen.
Bis 18g fehlte darin die Marktauswahl (430 Zeilen); 18g zog sie nach und schrieb die Regel „gemessen
wird die Route". Die D1-Analytics der Nacht zum 17.10. zeigten je Abfrage, dass es wieder fehlte:
Der PSN-Leerlauf las in der Produktion rund 430 Zeilen über die Einzeltrophäen-Auswahl – der Test
lief ohne PSN-Zugang, und ohne Zugang kommt der Cron gar nicht bis zu diesem Schritt. Und die
Freigabe erschienener Titel liest zweimal die ganze Tabelle (Protokoll und UPDATE), gezählt war
einmal. Als echter Aufruf gemessen lag die Wartung bei 3 075 statt der geführten 2 659 Zeilen. Seit
18j misst der Test den Aufruf durch den Einstieg mit einer D1, die `meta.rows_read` aller
Anweisungen summiert, mit eingerichtetem Zugang; beide Abfragen bekamen einen Teilindex (Migration
0034), und die Wartung liest 2 218.
→ Wer den Aufruf misst, misst ihn **in dem Zustand, in dem er in der Produktion läuft** – mit Zugang,
mit allen Ständen von heute –, sonst fällt ein Zweig weg, ohne dass etwas scheitert (Regel in
CLAUDE.md, Zeilenlesegrenze, geschärft).

**17.10.2026 (Stufe 18j) – der Bauplan bündelte den Cron und vergaß den Knopf.** Der Plan legte
alle Auswahlen in einen Lage-Batch des Cron. Die Portionsknöpfe in den Einstellungen brauchen
dieselben Auswahlen und hätten weiter ihre eigenen Abfragen gelesen – zwei Fassungen derselben
Frage, die still auseinanderlaufen, genau der Fall aus 18e. Der Nutzer hat es vor dem Bau
ergänzt; gebaut ist jede Auswahl als Baustein, den das Repository allein ausführt und der
Lage-Batch einfügt. Im selben Plan standen Schreibzugriffe (Marke, Hänger, Freigabe, Aufräumen)
in einem Batch, der „Lese-Batch" hieß, ohne zu sagen, was beim Scheitern einer Anweisung geschieht –
auch das kam vom Nutzer: Reihenfolge festlegen, Scheitern benennen.
→ Regeln in CLAUDE.md (CPU-Grenze: Baustein; Batch als Transaktion, geschärft).

**18.10.2026 (Stufe 18m) – der Plan schlug eine Regel vor, die es schon anders gab.** Der Plan für
die Betriebswarnungen nannte als NPSSO-Regel „läuft in ≤ N Tagen ab" und rechnete mit Sonys Datum
(28.11.). Der Nutzer entschied darauf Vorläufe von 14 und 3 Tagen. Erst beim Bauen stand in 7.1 die
Entscheidung vom 29.09.2026: gewarnt wird nach dem gemessenen Alter, nicht nach Sonys Zahl – der erste
Zugang hielt 25 statt 60 Tage. Nach Sonys Datum hätte die Warnung für den laufenden Zugang am 14.11.
eingesetzt, drei Wochen nach seinem wahrscheinlichen Ende um den 24.10.; die Einstellungen meldeten
zur selben Zeit schon „läuft bald ab". Die Frage ging vor dem Bau zurück an den Nutzer.
→ Wer eine Regel vorschlägt, sucht vorher in der Spezifikation nach derselben Sache – eine Warnung,
eine Frist, eine Schwelle hat oft schon eine Stelle und eine Entscheidung dahinter (Regel in
CLAUDE.md, Arbeitsweise).

**18.10.2026 (Stufe 18m) – eine Stichprobe als Messwert vorgelegt.** Für die Lesekosten des
Lage-Batches nannte ich „~2 870 Zeilen je Wartungsaufruf, 30 % über dem Test", gerechnet aus
`d1QueriesAdaptiveGroups`. Der Nutzer legte darauf die Vorgabe „Bestand auf Produktionsgröße
bringen". Exakt gelesen (`meta.rows_read`, dieselben Anweisungen aus dem Code) waren es 2 590,
also 17 %, und ein Drittel des Abstands lag nicht an der Menge, sondern an 59 nie geprüften
Releases; die Kosten selbst kommen von drei Auswahlen ohne passenden Index. Dieselbe Quelle hatte
am 17.10. die Nachtsumme mit 178 600 statt 229 836 angegeben.
→ Summen und Zeilen je Aufruf nie aus der Stichprobe (Regel in CLAUDE.md, Zeilenlesegrenze).

**18.10.2026 (Stufe 18m) – Gold für eine gute Nachricht.** Der Prototyp der Betriebswarnungen
setzte den Platzhalter für den Preisalarm in Gold. Der Nutzer korrigierte: Gold liegt neben dem
Warn-Gelb der Glocke, und ein Preisalarm ist eine gute Nachricht, keine wartende Arbeit. Gold ist
in `tokens.css` als Akzent für Auszeichnung beschrieben, nicht für Meldungen.
→ Ein Ton wird nach seiner Bedeutung gewählt (Regel in CLAUDE.md, Tokens).

**18.10.2026 (Session-Befehle) – das bisherige Verhalten aus der Erinnerung nachgebaut.** Für
`/wrapup` schrieb ich einen Abschnitt „Session-Abschluss" in CLAUDE.md, der das Verhalten „wie
bisher" halten sollte, aus den Erinnerungen und ohne nach dem bisherigen Abschlussprompt zu fragen.
Der Abschnitt erlaubte Schreiben und Committen ohne Rückfrage. Der Prompt des Nutzers verlangte
„Zeig mir den Diff, bevor du schreibst" und drei Regeln dazu: nur echte Abweichungen, Korrekturen
nach `lehren.md`, CLAUDE.md nur schärfen. Gemergt und deployt war der Abschnitt schon, als der
Nutzer den Prompt nachreichte.
→ Ein Ablauf, der ersetzt wird, kommt aus seiner Vorlage, nicht aus der Erinnerung an ihn (Regel
in CLAUDE.md, Arbeitsweise).

**18.10.2026 (Session-Start) – eine Einschränkung beim Umformulieren verloren.** Beim Einarbeiten
der neuen Vorgaben für `/catchup` ersetzte ich die Zeile „nur den Abschnitt der nächsten Stufe
lesen, nicht ganz 16" durch „beide Dateien lesen". Die alte Fassung stand im eigenen Diff als
Minuszeile daneben. Der Nutzer korrigierte: Sonst liest jeder Start rund 26 KB statt eines
Abschnitts. Zwei Stunden vorher war am selben Ablauf schon der Diff vor dem Schreiben verloren
gegangen (Eintrag oben).
→ Was die Vorlage einschränkt, fällt nur weg, wenn das jemand ausdrücklich sagt (Regel in
CLAUDE.md, Arbeitsweise).

---

## Ein Vergleicher, den nie jemand ausgeführt hat

**21.10.2026 (Nachtrag 20e-b) – drei Sortierungen 19 Tage lang verkehrt herum.**
Mit der gemeinsamen Sortierleiste (02.10.2026) bekam jeder Vergleicher der Listen
eine Richtung. In Wunschliste, Backlog und Kaufliste standen danach in der
natürlichen Richtung – der, die man ohne Klick sieht – die Kritikerwertung mit der
schlechtesten zuerst, „zuletzt angelegt" mit dem ältesten zuerst und die
Standardsortierung „Favoriten zuerst" mit den Unbewerteten vor den Bewerteten. Der
Worker sortierte richtig; die Oberfläche sortierte mit der Richtung nach und drehte
es wieder um. Kein Test hat die Vergleicher je ausgeführt – sie lagen in einer
React-Datei. Aufgefallen ist es beim Lesen für eine andere Änderung und erst
belegt, als die Vergleicher mit vier erfundenen Einträgen liefen.
→ Logik wird getestet, wo sie steht, auch im Frontend: Die Vergleicher stehen ohne
React in `frontend/src/vergleich.ts`, `test/vergleich.spec.ts` prüft beide
Richtungen (Regel in CLAUDE.md, Arbeitsweise „Testen, was Logik ist"; 5.2).

---

## Ein Netz aus demselben Garn

**22.10.2026 (Stufe 20j) – die Warnung prüfte mit der Auswahl, die sie prüfen sollte.**
Damit ein leerer Lauf der Store-Action nach dem Probelauf nicht warnt, ließ ich die
Ausgangs-Route zählen, was noch fällig ist – mit derselben Bedingung wie die Lage.
Der Nutzer fragte nach: Liefert die Auswahl durch einen Fehler immer 0, findet die
Lage nichts, die Zählung sagt „nichts fällig", und die Warnung käme nie. Davor hatte
ich schon geschrieben, die Warnung käme nach dem Probelauf „nur im Grenzfall"; seine
Rechnung zeigte rund 33 Stunden, also sicher. Behoben mit dem ältesten Prüfstempel
aus einer eigenen Abfrage (42 h); die Defektprobe – Auswahl auf 0 – zeigt, dass die
Warnung kommt, und ohne das Netz nicht.
→ Ob nichts zu tun ist, prüft eine Warnung nicht mit der Auswahl, die die Arbeit
findet (Regel in CLAUDE.md, „Ein Schritt, der ruht, sagt warum"; 16.2).

---

## Typgeprüft war nur die Hälfte

**22.10.2026 (Stufe 20j) – der Deploy von Teil B scheiterte am Typecheck von `test/`.**
Nach dem Einbau des Sicherheitsnetzes prüfte ich die Typen mit `npx tsc --noEmit -p .`
– das nimmt nur `src/`. Ein Test las ein neues Feld aus einem zu eng getypten
Stand; die Pipeline brach bei `npm run typecheck` ab, deployt wurde nichts. Der
Befehl, der `src/` und `test/` prüft, steht in CLAUDE.md unter „Befehle" und ist
derselbe, den `deploy.yml` ruft.
→ Vor dem Merge laufen die Befehle der Pipeline selbst (`npm run typecheck`), keine
Teilmenge (CLAUDE.md, „Was berichtet wird, kommt aus der Sache selbst").

---

## Grau hieß Gelb

**24.10.2026 (Planung 18n) – ich nannte „zur Kenntnis" gelb.** Im Vorschlag für die
Warnung `auffrischen_stau` schrieb ich zweimal „gelbe Warnung (zur Kenntnis)". In der
Glocke ist Gelb der offene Posten, „zur Kenntnis" ist grau (13.2, Rangfolge vom
20.10.2026); der Nutzer musste korrigieren. Die Spezifikation stand richtig da – ich
hatte sie nicht gelesen, sondern die Farbe aus der Erinnerung genannt.
→ Wer eine Stufe oder Farbe der Glocke nennt, nimmt sie aus 13.2, nicht aus der
Erinnerung (CLAUDE.md, „Was berichtet wird, kommt aus der Sache selbst").

---

## Die Rückmeldung hinter der Leiste

**24.10.2026 (20k) – zehnmal „Metadaten auffrischen" ohne sichtbares Ergebnis.** Nach
dem Deploy von 20k bat ich den Nutzer, den Knopf zehnmal zu klicken. Er meldete, er habe
nicht gesehen, ob sich etwas tut: Jeder Klick schrieb dieselbe Zeile „50 von 50", und die
stand bei 360 px hinter der unteren Leiste (y 750–774, Leiste ab 735). Gewirkt hatten die
Klicks (478 von 478). Den Knopf hatte seit Stufe 18 niemand nach dem Klick angesehen, und
ich hatte eine Anleitung dafür gegeben, ohne ihn selbst auszuprobieren. Behoben in 18n-b:
ein Durchgang mit Fortschritt direkt unter den Knöpfen.
→ Wer dem Nutzer einen Handgriff aufträgt, sieht vorher an, was danach auf dem Bildschirm
steht – bei 360 px (CLAUDE.md, „Oberfläche wird angesehen").

---

## Der Pfad, den der Nutzer nicht erreicht

**30.10.2026 (Stufe 20g) – „ich finde die bilder nicht".** Ich nannte für die
Bildschirmfotos den Scratchpad-Pfad unter `/tmp/claude-1000/…` – vollständig, wie verlangt,
aber in WSL. Der Nutzer arbeitet unter Windows und erreicht `/tmp` nicht; `explorer.exe`
zum Öffnen des Prototyps lieferte Exit 1, ob er aufging, war nicht festzustellen. Behoben
durch eine Kopie nach `C:\Users\phili\Downloads\trophytracker-20g-bilder`.
→ Die Stelle, die dem Nutzer genannt wird, muss eine sein, die er erreicht (CLAUDE.md,
„Was berichtet … wird").
---

## Die Vorgabe, die nur verlinkt war

**02.11.2026 – „ab wann kann man auswerten?" beantwortete ich mit 09:00 UTC.** Dass die
Nachtläufe seit der Vorgabe vom 17.10.2026 bis 05:00 UTC fertig sein sollen, erwähnte ich
nicht; der Nutzer fragte „wollten wir das nicht anpassen?". Der Punkt steht in
`16-2-betriebswarnungen.md` – beim Session-Start gelesen werden `16-2-offene-stufen.md` und
`16-2-cpu-und-betrieb.md`, und die verlinken ihn nur mit einer Überschrift.
→ Beim Session-Start gehören auch die offenen Punkte dazu, auf die die beiden Dateien nur
verweisen (CLAUDE.md, „Session-Start").

---

## Die Zahl auf der Grenze

**03.11.2026 (Nachtauswertung) – „waren sie alle unter 10 ms? das ist die Grenze oder?"** Ich
berichtete das Auffrischen nach 18n-c als „8–10 ms statt 28–60". Zwei der drei Aufrufe lagen bei
genau 10 ms, also an der Grenze, nicht darunter – und `cpuTimeMs` der Telemetry ist ganzzahlig,
eine 10 kann also auch 10,9 sein. Die Spanne klang nach Einhaltung, weil die Verbesserung groß war.
→ Ein Messwert wird gegen die Grenze berichtet, nicht gegen den Vorher-Wert; was auf ihr liegt,
heißt „an der Grenze" (CLAUDE.md, „Was die Laufzeit duldet, ist keine Einhaltung").

---

## Die Differenz ohne Gegenprobe

**04.11.2026 (Nachtauswertung).** In den Nächten 01.–03.11. schrieb ich die Mehrzeilen der Stunde 06
dem Auffrischen zu, rund 7 000–8 000 je Aufruf, und nannte sie ungeklärt. Die Nacht zum 31.10. hatte
kein Auffrischen und las trotzdem 22 348 Zeilen mehr: Es war der Schritt Jahre. Ein Auffrisch-Aufruf
liest rund 700–1 000 mehr. Die Vergleichsnacht lag die ganze Zeit in der Telemetry.
→ Eine Differenz wird erst einem Schritt zugeschrieben, wenn eine Nacht ohne ihn sie widerlegen
könnte und es nicht tut.

**Am selben Tag – „sollten wir uns nicht von oben nach unten runter arbeiten?"** Die Reihenfolge
„Häufigkeit mal Überschreitung" setzte den Sync nach vorn; die Spielzeit lag mit 14 von 14 Aufrufen
über 15 ms davor, und erst die Nachfrage brachte die Rechnung je Aufruf. Danach ergab die Frage „warum
so teuer?" den eigentlichen Hebel: 303 Zeilen je Nacht für einen gespielten Titel je Woche.
→ Ein Budget je Aufruf wird am teuersten Aufruf abgearbeitet, und vor dem Bündeln steht die Frage, ob
die Arbeit überhaupt nötig ist.

---

## Die Regel, die nur am Auslöser hing

**06.11.2026.** Die Spezifikation sagte seit 20g: „ein tieferer Preis aktualisiert die offene Meldung". Der
Code prüfte das erst, nachdem der neue Preis selbst ausgelöst hätte: mindestens 10 % unter dem Tief, und
eine Grenz-Meldung gar nicht mehr, solange der Preis unter der Grenze blieb. Der Test fiel von 850 auf 700
und traf genau den Fall, der ohnehin auslöst. Aufgefallen ist es nicht in einer Prüfung, sondern an der
Frage des Nutzers, was die Glocke bei einem günstigeren Angebot zeigt; dieselbe Frage ergab, dass eine
Meldung nach dem Verkauf des Angebots mit dem alten Preis stehen blieb.
→ Ein Test zu einer Regel nimmt den Fall, in dem **nur** diese Regel greift, nicht einen, den eine andere
schon erledigt.

---

## Die Unabhängigkeit, die nur behauptet war

**06.11.2026.** Für den Cron wurde die Nacht zum 07.11. abgewartet, weil eine Änderung die Spitze stören
könnte; die Nacht zum 08.11. sollte dagegen frei sein, weil der Sync vom Auffrischen unabhängig sei. Die
Spielzeit läuft aber direkt hinter dem Sync. Erst die Nachfrage des Nutzers legte offen, dass dieselbe
Begründung zweimal entgegengesetzt verwendet wurde.
→ Ob zwei Schritte sich stören, wird an der Kette im Fenster geprüft, nicht am Namen des Schritts.

**Am selben Tag – „Rückgängig":** Die zurückgeholte Zeile sprang an den Anfang der Liste, statt an ihren
Platz. Das verletzte die bestehende Regel, dass ein Rückgängig den Stand vor der Aktion vollständig
herstellt: Die Position gehört dazu.

---

## Die Breite, die nur meine war

**07.11.2026.** Am Prototyp des Dashboards riet ich von drei Spalten ab, weil sie bei 1280 px Legende und
Platin-Text quetschten. Der Nutzer arbeitet aber mit rund 2 030 CSS-px (Skalierung 1,25); erst sein
Bildschirmfoto zeigte, dass die linke Spalte dort 915 statt 700 px breit ist und drei Spalten passen. Die
Empfehlung beruhte auf einer Breite, die nur auf dem Entwicklungsrechner galt.
→ Eine Layout-Entscheidung wird auch in der Breite vorgelegt, in der der Nutzer arbeitet, nicht nur in den
drei Testbreiten.

**Am selben Tag – ein „gut" auf ein Entweder-oder:** Gefragt war, ob die letzte Trophäe unseren Pokal oder das
Bild aus PSN tragen soll; die Antwort „finde ich gut" habe ich als Wahl des Pokals gelesen und so gebaut.
Gemeint war das PSN-Symbol, korrigiert nach dem Deploy (Nachtrag 24b).
→ Eine Zustimmung ohne Nennung einer der Möglichkeiten ist keine Wahl; dann wird nachgefragt.

## Der Speicher, den drei Agenten teilten

**15.11.2026 – das WSL ist abgestürzt, der Rechner musste neu starten.** Drei Agenten liefen
zugleich: zwei bauten und prüften im Hauptarbeitsbaum und in einem eigenen `git worktree`, je mit
`wrangler dev` (samt `workerd`), headless Chrome und Vitest, der dritte zeichnete und renderte
Zeichen. Das WSL hat 7,7 GB. Ein Agent sah vor dem Absturz Systemlast um 30, einen abgestürzten
`wrangler dev`, `/api/games` mit 7,8 s und 12 Tests, die nach 5 s an Zeitüberschreitung scheiterten.
Verschärft hat es, dass Vitest `.claude/` nicht ausschloss: Ein schlichtes `npm test` im
Hauptarbeitsbaum lief auch über die Kopie im Worktree des anderen Agenten, die Testmenge doppelt.
Verloren ging nichts – beide Arbeitsstände lagen uncommittet, aber unversehrt im Arbeitsbaum.
Seitdem schließt Vitest `.claude/**` aus (f2b), und Agenten mit Browserprüfung laufen nacheinander.
Die Ursache ist **nicht belegt** – das Kernel-Protokoll war mit dem Neustart fort; Speicher ist
die Vermutung, die zu allen Zeichen passt.
→ Höchstens ein `wrangler dev` und ein Chrome zugleich, nie neben Vitest oder dem Build (CLAUDE.md).

**Am selben Tag – ein gekürzter Titel, den es nicht gab.** Das Bild der Produktion zeigte
„Sammlu…" bei 360 px, obwohl der Agent lokal mit Saira 12 px Luft gemessen hatte. Das Prüfskript
setzte die Access-Header per `Network.setExtraHTTPHeaders` – für **jede** Anfrage, auch an Google
Fonts. Die Schrift lud mit `error`, und das Bild maß die breitere Ersatzschrift (113 statt 106 px).
Mit den Headern nur an die eigene Domain (`Fetch.enable`) war Saira geladen und der Titel ganz.
→ Access-Header nur an die eigene Domain; vor einer Breitenaussage `document.fonts.check` (CLAUDE.md).

## Zwei Beschriftungen für ein Kriterium

**15.11.2026 – der Nutzer hat korrigiert.** Damit „Favoriten zuerst, dann Wertung" bei 360 px in
die Sortier-Pille passt, stand dort ein Kurztext, im Menü weiter der lange – so hatte ich die Wahl
„Kurztext in der Pille" gelesen und so gebaut (f2b). Nach der Abnahme kam: Im Menü sollen dieselben
Begriffe stehen. Zwei Namen für ein Kriterium sind zwei Dinge, die man lernen muss, und die Pille
sagte etwas anderes als das Menü, aus dem man sie gewählt hatte. Nachtrag f2b-b hat die
Kurztext-Mechanik wieder entfernt.
→ Eine Beschriftung je Sache; reicht der Platz nicht, wird die Sache umbenannt, nicht nur ihre
Anzeige an einer Stelle.

## Die Desktop-Fassung, die nicht gerendert war

**27.11.2026 – Nachtrag f2e-b.** Die Preiszeilen der Wunsch- und Kaufliste und der Lücken (f2e)
bekamen ein Menü „⋯" je Zeile. Angesehen war die Ansicht nur bei 360 px, wo die Hauptaktion
allein im Menü steht. Am Desktop steht sie zusätzlich als Knopf in der Zeile – und stand
deshalb dort doppelt, als Knopf und als Menüeintrag. Die Regel, immer alle drei Breiten zu
rendern und die Desktop-Fassung mitzuprüfen, gab es schon; sie war nicht eingehalten. f2e-b
nahm den Eintrag am Desktop aus dem Menü und blendet ein dann leeres Menü aus.
→ Immer drei Breiten, auch wenn die Änderung „nur das Handy" betrifft (CLAUDE.md, „Oberfläche
wird angesehen").

## Die Schwelle, die vor der Messung stand

**27.11.2026 – Nachtrag f1c.** Das Protokoll sollte die Schritte eines Vorgangs zu einer Zeile
bündeln. Der Plan, den der Nutzer freigab, nannte „höchstens 10 Sekunden" – geschätzt, nicht
gemessen. Beim Ansehen mit den lokalen Daten verschluckte die Schwelle ein „Rückgängig" im
Vorgang davor; eine zweite, ebenfalls ungemessene Regel („gleiche Art beginnt neu") trennte
dafür ein Rückgängig, das Wunsch und Kauf zugleich öffnet. Erst die Messung an den letzten
200 Ereignissen des Nutzers gab die Zahl: von 109 Paaren desselben Spiels 85 in derselben
Sekunde, 6 eine Sekunde auseinander, ab zwei Sekunden einzelne Handgriffe. Gebaut wurde eine
Sekunde. → Eine Zahl, auf der eine Entscheidung des Nutzers ruht, wird vor der Frage gemessen
(CLAUDE.md, „Arbeitsweise") – auch eine, die nur nach Detail aussieht.

## Der Apostroph, der es nicht war

**27.11.2026 – Nachtrag f1b.** Der Nutzer meldete, die IGDB-Suche finde „Marvel's" und „Silent
Hill: Townfall" nur mit `'` oder `:`. Zehn Marvel-Titel ließen sich mit und ohne Apostroph
gleich finden. Die Telemetry zeigte die echten Eingaben: Wortanfänge („marvels wol", „star wars
galac", „the blood of dawn"). IGDBs Volltextsuche findet nur ganze Wörter; `'` und `:` lösten
zufällig einen Rückfall aus, der bei „silent hill: town" Silent Hill 2 und 3 lieferte. Über
denselben Rückfall war vermutlich die Deluxe Edition statt des Hauptspiels auf die Wunschliste
gekommen. → Ein gemeldeter Fehler wird erst belegt, dann behoben (CLAUDE.md) – mit der Eingabe,
die tatsächlich ankam, nicht mit der, die man vermutet.

## Der Vergleich, der mit dem Bestand wuchs

**27.11.2026 – Nachtrag f1f.** f1b und f1d bauten den Hinweis auf ähnliche
Wünsche: je Zeile der Import-Durchsicht bis zu drei Namen gegen **alle** offenen Wünsche, und
jeder Vergleich normalisierte beide Titel neu – bei 20 Zeilen und 300 Wünschen rund 36 000
`titelSchluessel` je Seite. Gemessen wurde nur das Lesen der Wunschtitel (drei Zeilen je
Wunsch), nicht die Rechenzeit; deployt wurde bei 57 offenen Wünschen. Am selben Abend
importierte der Nutzer seine Listen, der Bestand stieg auf 298: Die Seite brauchte von
19:35 bis 21:35 UTC im Median 12 ms CPU, höchstens 199, 286 von 541 Aufrufen lagen über
10 ms, ab 21:31 brach Cloudflare fast jeden mit `exceededCpu` ab. Lokal mit 600 erfundenen
Wünschen: 467 ms je Seite vorher, 3 ms nach dem Vorbereiten. → Abgleiche bereiten den Bestand
**einmal** vor, nicht je Eingabe (CLAUDE.md, „CPU-Grenze respektieren") – und wer gegen einen
wachsenden Bestand vergleicht, misst die Rechenzeit mit der Größe, die er erreichen wird,
nicht mit der von heute.

## Das Gerät, das ich annahm

**27.11.2026 – Nachtrag f1e.** Der Nutzer meldete: Nach dem Verschieben in der To-Do-Liste
öffnet sich das Spiel. Ich nahm das Handy an, weil die Erinnerung „Gerät des Nutzers" es
nennt, und ließ den Fingerweg nachstellen: nicht nachstellbar; mit der Maus dagegen belegt.
Der Bericht nannte den Fix deshalb „für das Handy eine Vermutung", und ich schlug vor, dass
der Nutzer auf dem Handy prüft. Gemeldet war der Fehler am PC – genau der belegte Fall. →
Bei einem gemeldeten Fehler wird das Gerät gefragt, nicht aus der Erinnerung ergänzt
(CLAUDE.md, „Arbeitsweise").

## Die Uhrzeit aus der Erinnerung

**27.11.2026 – nach f1f.** Ich kündigte zweimal an, den Gebrauchtpreis-Lauf „um 22:17 UTC"
zu lesen – die Zeit aus der Reihenfolge-Entscheidung vom 22.10. (20i-c), die 18r-b am
23.11. auf 13:17 und 15:17 verlegt hat. Erst `markt.yml` zeigte es. → Wer einen Termin nennt,
liest ihn aus der Quelle (Workflow, `wrangler.jsonc`), nicht aus einer Spezifikationszeile,
die eine spätere Stufe überholt hat (CLAUDE.md, „Was berichtet … wird, kommt aus der Sache selbst").

**28.11.2026 – Scan-Durchgang.** Während der Nutzer die Sammlung scannte, liefen drei Deploys und
viele Abfragen; das D1-Tageskontingent stand bei über 80 % (4,16 von 5 Mio. Zeilen bis 11 UTC), und
der Nutzer erfuhr es aus einer Mail von Cloudflare, nicht von mir. Dashboard und Sammlung lesen je
Öffnen 45 000 bis 100 000 Zeilen, und die App öffnet auf dem Dashboard. → An einem Tag mit viel
Betrieb `rows_read` des UTC-Tags mitlesen (`d1AnalyticsAdaptiveGroups` je Stunde), bevor ein weiterer
Deploy oder eine Messung dazukommt (CLAUDE.md, „Zeilenlese- und Schreibgrenze").

## Gemessen am einen Schlüssel, entschieden am anderen

**29.11.2026 – 18t-b, f1j.** Dreimal fand der Nutzer beim Benutzen einen Fall, den der Bau nicht kannte: Bei
„AutoChess" bot die Käufe-Ansicht „ergänzen" an, der Server antwortete 409 – die Sammlung hatte „Auto Chess" mit
PS4-Release, gefunden nur über die IGDB-Id, nicht über den Titelschlüssel (5 von 41 offenen Käufen). Die
Bundle-Auswahl kannte nur Spiele der Sammlung (Mafia III, MGS3 HD, Peace Walker HD fehlten), und ein bekannter
Code ließ kein weiteres Spiel zu (God of War II). Gemessen hatte ich vor 18t-b nur über den **Titelschlüssel**
(„5 haben ein Spiel auf anderer Plattform"); die Ansicht entscheidet aber auch über die **IGDB-Id**. → Wer vor
dem Bau die Fälle zählt, zählt sie an **jedem** Schlüssel, über den die Oberfläche später entscheidet, und für
jeden Knopf den Zustand, in dem er scheitern würde (CLAUDE.md, „Abgleichlogik gegen die echten Daten prüfen").

## Ein Befund ist eine Liste von Messwerten, bis er geordnet ist

**04.12.2026 – Zählung zu Spielzeit-Spitze und Sync.** Ich legte die Messung als Tabelle je Schritt mit fünf
Folgerungen und vier Hebeln vor; der Nutzer fragte zurück, was genau das Problem sei, wodurch es entstehe und wie
man es behebe. Erst die Ordnung zeigte, dass von elf Überschreitungen über 15 ms vier am Volllauf und fünf am
Standort DEN hingen. Und ein Hebel (`ACCESS_RESTZEIT_MS` 10 → 3 min) hatte ich mit „rund 1 ms bei der Spitze"
bewertet, ohne die Nacht durchzurechnen: Ein Token gilt eine Stunde, die Anmeldung wandert nur zum nächsten
Aufruf. Dazu ruhte der alte Vorschlag auf einem einzigen Wertepaar (ORD, 27.11.), das sieben Nächte widerlegten
(1 statt 5–10 ms). → Ein Befund wird als Problem (gegen welches Ziel, wie oft), Ursache und Behebung vorgelegt,
und ein Hebel wird an der ganzen Nacht gerechnet, nicht am einen Aufruf (CLAUDE.md, „Was berichtet … wird,
kommt aus der Sache selbst").

## Der Pfad in der Auswahlbox

**06.12.2026.** Für die Entscheidung über 20j-c stand der Pfad zum Prototyp nur in einer Frage der Auswahlbox.
Dort lässt sich nichts kopieren; der Nutzer brach die Frage ab, und auch die Antwort darauf (Pfad als Codeblock)
erreichte ihn nicht – erst als Fließtext. → Was der Nutzer öffnen oder kopieren soll, steht im Antworttext,
als Fließtext und nicht nur als Codeblock, bevor eine Frage gestellt wird (CLAUDE.md, „nennt die Stelle … eine, die er erreicht").

## Die Regel vom alten Rechner

**06.12.2026.** Die Regel „höchstens ein `wrangler dev` und ein Chrome, nie neben Vitest oder dem Build – das WSL
trägt das nicht“ stammte vom alten Laptop. Auf dem neuen (i7-1185G7, WSL ohne `.wslconfig`: 15,6 GB, 8 Threads)
gemessen, mit `vmstat` je Sekunde: Testsuite allein 60 s, kleinster freier Speicher 6,8 GB; neben `wrangler dev`,
Chrome (18 Bilder) und Daueranfragen 54 s, 5,9 GB; **zwei** Testläufe und der Build gleichzeitig neben `wrangler dev`
84 s je Lauf, 4,1 GB frei, nie Swap, CPU zeitweise voll. Alle Läufe 1635/1635. Bei derselben Messung beendete
`pkill -f` die eigene Shell – die alte Warnung gilt weiter. → Eine Grenze, die mit der Maschine begründet ist, wird
nach einem Gerätewechsel neu gemessen; Port-Konflikte bleiben (CLAUDE.md, „Oberfläche wird angesehen").

## Termine aus der Erinnerung, ohne Uhr

**06.12.2026.** Beim Session-Start nannte ich die CPU-Messung der Fassungs-Route „schon jetzt machbar“ und den
Store-Lauf „vielleicht noch zu früh“. Es war 10:07 UTC: Der Lauf kam erst um 13:47, und die Zeitangabe der Aufrufe im
Projektstand (10:15–10:30 UTC) lag in der Zukunft – die Aufrufe liefen tatsächlich um 09:47–09:59. Der Nutzer fragte
nach („sicher, dass die Aufrufe schon durch sind?“). → Was der Projektstand an einen Zeitpunkt bindet, wird beim
Session-Start gegen `date -u` gelesen, bevor es als machbar genannt wird, und Uhrzeiten in der Erinnerung kommen aus
der Quelle (Telemetry, Lauf), nicht aus dem Gedächtnis (CLAUDE.md, „Session-Start“).

## Der Zeitplan ist nicht die Startzeit

**06.12.2026.** Beim Session-Start nannte ich den Store-Lauf „um 13:47 UTC, Rückfall 15:47“ als bald lesbar und
startete einen Hintergrundauftrag, der ab 15:47 bis 17:18 auf ihn wartete. Er kam nicht: Die Läufe der Vortage hatten
erst um 21:30–22:45 UTC begonnen, rund acht Stunden nach dem Zeitplan – nachzulesen in `gh run list`, das ich erst auf
die Frage des Nutzers ansah. Einen zweiten Warteauftrag lehnte er ab („mach das nicht“). → Wann ein geplanter Lauf
kommt, sagen die Startzeiten der letzten Läufe, nicht der `cron` der Workflow-Datei; gewartet wird darauf nicht im
Hintergrund, der Lauf wird in der nächsten Session gelesen (CLAUDE.md, „Session-Start“: gegen `date -u` lesen).

## Direkt nach dem Deploy antwortet noch die alte Fassung

**07.12.2026.** Nach dem Deploy von 20j-e rief ich die Fassungsroute dreimal ab: einmal das neue Ergebnis (zwei
Fassungen), zweimal das alte (leere Liste). Es sah wie ein Fehler der neuen Regel aus – eine wechselnde Store-Seite
oder eine Lesegrenze –, und ich untersuchte die Seite des Store, bevor die Telemetry es auflöste: Um 15:50 UTC liefen
zwei Fassungen des Workers nebeneinander (`scriptVersion`), die leeren Antworten kamen von der alten. Ab 15:51 waren
zehn Aufrufe in Folge richtig. → Eine Prüfung direkt nach dem Deploy liest die Fassung jedes Aufrufs mit, bevor ein
abweichendes Ergebnis als Befund gilt (CLAUDE.md, „Nach jedem Deploy die Produktion selbst prüfen“).

## Ein Verhalten des Codes ist erst gegen die Regel ein Fehler

**07.12.2026.** In der Durchsicht der Wünsche meldete ich einen offenen Wunsch an einem Release mit digitalem Kauf als
„wohl ein Fehler im Code" – aus dem Code geschlossen, der jeden Besitz als erfüllend behandelte. Der Nutzer fragte
zurück, ob die Regel nicht die Disc verlange; sie tat es (Abschnitt 5, „Wann ein Wunsch erfüllt ist“), und falsch war
der Code an anderer Stelle (PS Plus erledigte Wünsche) – daraus wurde f1p. → Bevor ein Verhalten als Fehler gemeldet
wird, steht die Regel aus der Spezifikation daneben, nicht die Erwartung aus dem Code (CLAUDE.md, „Was berichtet …
wird, kommt aus der Sache selbst“).

## Eine fehlende Angabe ist kein Gegenbeleg

**07.12.2026.** Für Befund 8 des Prüfberichts blieben vier PS5-Releases mit `ja` von eBay ohne heutigen Beleg. Bei
einem führte IGDB vier physische Amazon-Einträge für PS4 und keinen für PS5; dazu nahm ich aus dem Gedächtnis an, das
Spiel gebe es nur als PS4-Disc, und nannte das `ja` „wahrscheinlich falsch". Der Nutzer fand alle drei offenen Discs
bei Amazon. → Fehlt eine Angabe in einer lückenhaften Quelle, ist das auch gegen ein bestehendes `ja` kein Hinweis
(CLAUDE.md, „Dreiwertige Felder“: für `nein` gibt es keine Quelle).

## Wo ein Fehler auftrat, wird gefragt, nicht aus dem Ticket geschlossen

**07.12.2026.** Der Nutzer fragte, ob behoben sei, dass ein gelöschter Wunsch das Spiel in der Sammlung lasse. Ich
bejahte aus dem Nachtrag f1p (leere Releases) und belegte es mit der Sammlungsroute. Gemeint war ein anderer Weg: Das
Spiel stand nach dem **Verwerfen** des Wunsches als Backlog-Kandidat in der **Glocke**, weil es Sony als PS-Plus-Titel
meldete und nur ein offener Wunsch die Kandidaten unterdrückte – daraus wurde f1q. → Ein gemeldeter Fehler wird an
der Stelle belegt, an der er auftrat, und die wird gefragt (CLAUDE.md, „Arbeitsweise“).

## Eine Vorauswahl, die niemand nachprüft, wird zur Tatsache

**10.12.2026.** Beim Durchgehen der Disc-Hinweise fiel dem Nutzer auf, dass ein Spiel, das er auf der Vita gespielt
hatte, als PS3-Release geführt war. Alle drei geteilten Listen `PS3,PSVITA` waren am 12.09.2026 binnen 16 Minuten der PS3
zugeordnet worden, zwei davon falsch: Die Rangfolge der Vorauswahl stellt PS3 vor Vita, und bestätigt wurde, was
vorgewählt war. Ein Weg, die Plattform umzustellen, ohne den Status zu verlieren, fehlte. → Jede Korrektur von Hand ist
ein Befund (CLAUDE.md, „Arbeitsweise“); gemessen wurde das Muster über alle geteilten Listen, nicht nur der Einzelfall.

Am selben Tag sagte ich, ein neu angelegtes PS4-Release mit Disc `ja` erscheine unter Lücken. Es erscheint nicht:
`v_luecken` verlangt eine Trophäenliste mit Fortschritt. Der Nutzer suchte es vergeblich. → Wo etwas zu sehen sein
soll, wird nachgesehen, nicht aus dem Fall geschlossen (CLAUDE.md, „Arbeitsweise“).

## Was das Werkzeug ins Log schreibt

**10.12.2026.** Beim Lesen des Deploy-Logs nach f1u (Lauf 48568260999, Job 149230105312) stand im Schritt
„Datenbank sichern" ein **vorsignierter Download-Link zum vollständigen Dump**, eine Stunde gültig: `wrangler d1 export
--remote` gibt ihn von sich aus aus („You can also download your export from the following URL manually …"), und
`cloudflare/wrangler-action` reichte die Zeile in das **öffentliche** Log der Action. Das galt seit dem 04.09.2026
(Commit db628f3) für jeden Deploy – 299 Läufe – und für jede Sicherung über `backup.yml` – 15 Läufe –, je ein Link.
Geprüft war, dass der **Dump** keine Klartext-Geheimnisse enthält (`dump-pruefen.sh`) und dass er nicht als Artifact
hochgeladen wird – nicht aber, was das **Werkzeug** selbst ins Log schreibt. Nachtrag f1v leitet die Ausgabe über
`scripts/d1-export.sh` in eine Datei um; `test/d1-export.spec.ts` hält, dass kein Workflow `d1 export` am Skript vorbei
aufruft. → Regel in CLAUDE.md („Geheimnisse sind im Typ gekapselt"): Das Log einer Action enthält nur Zahlen, auch
nicht, was ein Werkzeug von sich aus ausgibt.

## Ein Verlaufseintrag ohne Ortswechsel trifft, was am Ort hängt

**10.12.2026.** Der Nutzer meldete am Desktop, dass „⋯" in „Gespielt ohne Besitz" die Seite nach oben springen lässt.
Gemessen auf „Gespielt ohne Besitz" und „Lücken" bei 360, 1280 und 2030 px: auf 900 gescrollt, Menü öffnen → 0. `NeuerOrtBeginntOben`
(27.09.2026) hing an `[pathname, hash, art]`; Filtertafel (Stufe f2b, 15.11.2026), Sortiermenü (f2b-c, 15.11.2026)
und Zeilenmenü (f2e, 27.11.2026) legen einen Eintrag mit **derselben** Adresse per PUSH an und schließen per POP – der
Wechsel der Art allein löste den Sprung aus (für Tafel und Sortiermenü aus dem Code geschlossen, nicht gemessen), bei jedem Öffnen nach einem Laden, Zurück oder vorigem Schließen. Geprüft
war bei den drei Stufen, dass Zurück schließt, nicht, wo die Seite danach steht. 25 Tage bis zur Meldung, vermutlich
weil der Sprung nach einem Link-Klick in die Ansicht (PUSH → PUSH) ausbleibt – aus dem Code, nicht gemessen. Nachtrag f1w vergleicht den Ort selbst
(`ortswechsel.ts`, 13.3). → Wer einen neuen Verlaufseintrag ohne Ortswechsel einführt, prüft, was global am Ort hängt,
und misst die Scrollhöhe nach dem Öffnen nach einem Neuladen.

## Die neueste Plattform ist keine Angabe über den Gegenstand

**10.12.2026.** Beim Scannen einer PS4-Doppelbox legte „+ weiteres Spiel dieser Hülle" zwei PS5-Releases an, obwohl der Code an einem PS4-Release hing: Die Hülle nahm `neuestePlattform` des IGDB-Bundles. Der Nutzer löschte beide und erfasste die Discs von Hand an PS4 – dabei fiel die Zuordnung des Codes mit weg. Am 27.11.2026 hatte dieselbe Regel beim Wunschlisten-Import fünfmal PS5 statt PS4 gesetzt (f1a); behoben wurde damals nur der Import, nicht die zweite Stelle, die dieselbe Vorauswahl nimmt. **Regel:** Eine Vorauswahl nimmt zuerst, was über **diesen** Gegenstand bekannt ist; die neueste Plattform ist nur der Rückfall – und wer eine Vorauswahl korrigiert, sucht die anderen Stellen mit derselben Vorauswahl (Nachtrag f1x).

**Am selben Abend die dritte Stelle:** OKAMI HD stand auf PS4, weil Sonys Trophäenliste „PS3,PS4" nennt und die Verknüpfung die neueste nimmt – zuletzt gespielt 06/2014, die PS4-Fassung erschien 12/2017. Der Nutzer erinnerte sich richtig, die Anwendung nicht. Gezählt: 23 geteilte Listen mit PS4, alle auf PS4, 8 ohne Spielzeit. f1x hat die Regel oben wieder nur an **einer** Stelle umgesetzt; die Suche nach den anderen hätte die Trophäenzuordnung gefunden (Nachtrag f1z, 16.4).

## Eine Anweisung an den Nutzer ohne Blick auf den Bestand

**10.12.2026.** Nach f1x hieß es: „Beim erneuten Scannen wählst du einmal PS4 von Hand." Es ging nicht – beide PS4-Releases trugen schon eine Disc ohne Code (vom Nutzer am Nachmittag angelegt), und je Release gibt es genau eine Disc. Eine Abfrage vorher (drei Zeilen) hätte es gezeigt; gelöst durch Löschen beider Discs und Neuscannen. **Regel** (CLAUDE.md, „aus der Sache selbst"): Wer dem Nutzer einen Handgriff in der Anwendung ansagt, sieht vorher nach, ob der Bestand ihn zulässt.

## Die Produkt-Id ist nicht der Produktname

**11.12.2026.** Nach dem ersten Store-Lauf nach Block B nannte ich drei der 47 neuen Zuordnungen „vermutlich falsch" – Testversion, Soundtrack, DLC –, geschlossen allein aus Kürzeln in der Produkt-Id (`…TRIAL001`, `…OST…`, `…DLC…`), und zwei Cross-Gen-Zuordnungen „der Vollständigkeit halber". Der Nutzer korrigierte: Vier davon waren richtig, nur der Soundtrack nicht. Der Name stand die ganze Zeit in `store_produkt_name`; eine Abfrage hätte drei Vermutungen auf eine belegte reduziert. Am selben Tag beschrieb ich den Rücknahmeweg für den Soundtrack („nächster Lauf nach der Frist", „Store nachtragen") aus der Erinnerung – der Code löst sofort neu auf und kennt dort keinen Eintrag; der bauende Agent fand es, bevor der Nutzer danach handelte. **Regel** (CLAUDE.md, „aus der Sache selbst"): Ein Verdacht gegen eine Zuordnung wird am gespeicherten Namen geprüft, bevor er dem Nutzer vorgelegt wird, und ein Weg in der Anwendung wird im Code nachgesehen, bevor er angesagt wird.

## Die Nachstellung und die Testdaten erfinden Befunde

**14.12.2026.** Der Messdurchgang der finalen Stufe 2 (13.12.) legte 23 Befunde vor, sieben davon als Fehler. Im Durchgang mit dem Nutzer hielten mehrere nicht: Die untere Leiste, nachgestellt mit 17 px sicherem Bereich 99 statt 82 px hoch (B1), war auf dem Gerät rund 82 px hoch; der Offline-Balken, nachgestellt 21 px verdeckt (B2), war auf dem Gerät ganz lesbar. Rund 100 px Leerraum in einer Startkachel (B21) gab es nur, weil die Testdaten kein Trophäen-Level haben; die unnatürliche Titelsortierung (B23) betraf unter 739 echten Spielen eine Stelle; ein Rohwert im Änderungsprotokoll kam in den echten Ereignissen nie vor. Dazu waren die Befunde als Text für den Nutzer schwer nachzuvollziehen – erst Bilder mit markierter Stelle machten sie entscheidbar –, und nach der ersten Ansicht ging es ohne Frage in die nächste. **Regel** (CLAUDE.md, „Ein gemeldeter Fehler wird erst belegt"): Was nur die Nachstellung oder nur die Testdaten zeigen, ist ein Verdacht und wird am Gerät bzw. lesend an den echten Daten belegt, bevor es zur Entscheidung steht.

## Die Startseite nur hell und bei 500 px angesehen

**19.12.2026.** Den Entwurf der GitHub-Startseite habe ich in Desktopbreite und bei 500 px geprüft, beides hell, und als fertig vorgelegt. Der Nutzer fand sofort zwei Fehler: Auf seinem Handy (360 px) waren die drei Bilder der Tabelle verschieden groß, weil GitHub die Spalten nach der Textlänge verteilt, und im Dark Mode verschwammen Browser- und Handybild. Bei 500 px war der erste Fehler im eigenen Bild schon zu sehen. **Regel** (CLAUDE.md, „Oberfläche wird angesehen"): Die drei Breiten gelten auch für Seiten außerhalb der Anwendung, und was auf fremdem Grund steht, wird hell und dunkel angesehen.

## „89 % D1" war die Schreibgrenze, nicht die Lesegrenze

**19.12.2026.** Der Nutzer erinnerte daran, dass D1 bei 89 % steht. Ich nahm die gelesenen Zeilen an, fand dafür nur 2,71 von 5 Mio. und riet trotz des Widerspruchs, einen Sicherheits-Fix erst am nächsten Tag auszuliefern. Es waren die **geschriebenen**: Die Wiederherstellungsprobe vom selben Tag hatte 87 194 von 100 000 gebraucht, das stand in 14.3, und der Nutzer musste selbst darauf verweisen. Ein Deploy ohne Migration schreibt fast nichts. **Regel** (CLAUDE.md, „aus der Sache selbst"): D1 hat zwei Tageskontingente, für das ganze Konto – vor einem Rat wird geklärt, welches gemeint ist, und was der nächste Schritt davon braucht. Passt die gemessene Zahl nicht zur genannten, ist zuerst die Annahme falsch.

## Der Händler, der nie antwortete

**26.12.2026.** Der Nutzer wunderte sich, dass immer nur rebuy auftauchte. Von 12 576
Gebraucht-Preispunkten seit dem 02.10.2026 kam **keiner** von medimops: Im Filter stand der
Name des eBay-Shops (`medimops_shop`) statt des Verkäufernamens (`medimops`). eBay meldet dazu
weder Fehler noch Warnung, und der Test verglich nur mit demselben falschen Namen. Gezählt
wurde immer „Händler" zusammen, dort verdeckte rebuy die Null.
→ Regel: je Anbieter zählen, `local/claude/regeln/daten-und-zuordnung.md`, Technik in [7.3](spec/07-3-ebay.md).
