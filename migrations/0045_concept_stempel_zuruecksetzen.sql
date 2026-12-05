-- Migration 0045: falsche Concept-Stempel vom 27.11.2026 zuruecknehmen (Nachtrag 20j-b, Abschnitt 7.4)
--
-- Die Store-Action schickte alle Ziele ohne Concept- und Produkt-Id in EINEM
-- Aufruf an POST /api/sync/store/concepts, der IGDB-Client kuerzte still auf
-- 50 Ids, und die Route stempelte danach ALLE uebergebenen Spiele mit
-- store_concept_am = now und store_concept_id = NULL - auch die nie
-- gefragten, als "gefragt, nichts da". Im Lauf vom 27.11.2026 um 22:20 UTC
-- (nach dem Wunschlisten-Import) waren das 207 Spiele, nur 46 mit Id.
--
-- Getroffen werden genau die Stempel aus dieser Minute ohne Id. Gemessen am
-- 04.12.2026 lesend gegen die Produktion: 161 Spiele (eines ohne IGDB-Id), an
-- ihnen 161 Releases mit store_befund = 'ohne_id' (126 PS5, 35 PS4) - das
-- sind ALLE 'ohne_id'-Releases der Produktion. Unter den 161 stehen auch die
-- hoechstens vier, die damals wirklich gefragt wurden und nichts hatten;
-- welche das waren, sagt die Datenbank nicht. Sie werden einmal mehr gefragt,
-- das kostet nichts.
--
-- Kein Release-Stempel wird zurueckgesetzt: Die Auswahl der Action
-- (ZIELE_CTE/FAELLIG_VON in src/db/store.ts) fragt nach
-- store_geprueft_am, nicht nach dem Befund - ein 'ohne_id' ist nach zwoelf
-- Stunden wieder faellig, und ohne Concept-Stempel fragt die Route IGDB
-- erneut (nochOhneConcept: store_concept_am IS NULL).
--
-- Muss vor dem 28.12.2026 laufen: Am 27.12. um 22:20 UTC laeuft die
-- 30-Tage-Frist ab, die naechste Action fragte dieselben Spiele mit dem alten
-- Worker erneut - wieder gekuerzt - und ueberschriebe die Stempel dieser
-- Minute mit neuen, die diese Bedingung nicht mehr trifft.
--
-- Kein Ereignis: store_concept_id und store_concept_am sind
-- IGDB-Metadaten wie cover_url (conceptSetzen protokolliert ebenso nichts).
-- Der Deploy-Job prueft vorher die Sicherung (game steht in
-- scripts/sicherung-pruefen.sh) und protokolliert danach, dass kein Stempel
-- dieser Minute ohne Id uebrig ist.
--
-- Keine View steht auf den beiden Spalten.

UPDATE game
SET store_concept_am = NULL
WHERE store_concept_id IS NULL
  AND store_concept_am >= '2026-11-27 22:20:00'
  AND store_concept_am < '2026-11-27 22:21:00';
