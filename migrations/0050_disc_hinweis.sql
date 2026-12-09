-- Migration 0050: Recherche-Hinweise zur Disc-Fassung (Nachtrag f1r, Block B in 16.4)
--
-- Der Assistent recherchiert je Release unter "Disc unklar" und liefert eine
-- Datei; der Nutzer liest sie in der App ein (POST /api/gaps/hinweise). Ein
-- Hinweis setzt NIE `release.physical_release_status` - "nur digital" ist
-- keine stabile Tatsache (Abschnitt 3, 7.3), eine begruendete Abwesenheit
-- steht als Hinweis da, nicht als Wert in der Spalte. Deshalb eine eigene
-- Tabelle statt einer Spalte am Release.
--
-- Gezeigt wird je Release der Hinweis mit der juengsten `einlesung`, und nur,
-- solange die Disc-Fassung `unbekannt` ist: Nach "ja"/"nein" verschwindet er,
-- nach einem Ruecksetzen auf `unbekannt` steht er wieder da. Die Zeilen
-- bleiben dabei liegen.
--
-- `einlesung` ist der UTC-Zeitstempel, den der Server bei der ersten Portion
-- einer Datei vergibt; alle Portionen derselben Datei tragen ihn. "Rueckgaengig"
-- loescht genau die Zeilen einer Einlesung - ein aelterer Hinweis zum selben
-- Release kommt dadurch wieder zum Vorschein.
--
-- Der Primaerschluessel (release_id, einlesung) deckt den Fremdschluessel und
-- den Lookup "juengster Hinweis je Release" (ORDER BY einlesung DESC LIMIT 1).
-- Das Loeschen einer Einlesung sucht ueber `einlesung` allein - dafuer der
-- zweite Index.
--
-- Nicht in der Sicherung (NICHT_EXPORTIERT): Der Hinweis ist kein Wert und
-- keine Entscheidung des Nutzers, und die Datei liegt beim Nutzer.
-- Kein Ereignis (8.5): Ein Hinweis aendert keine der protokollierten
-- Kategorien.

CREATE TABLE disc_hinweis (
  release_id INTEGER NOT NULL REFERENCES release(id) ON DELETE CASCADE,
  einlesung  TEXT NOT NULL,
  tendenz    TEXT NOT NULL CHECK (tendenz IN ('disc','keine_disc','unklar')),
  grund      TEXT NOT NULL,
  quelle     TEXT NOT NULL,
  sonderfall TEXT CHECK (sonderfall IN ('code_in_box')),
  PRIMARY KEY (release_id, einlesung)
);

CREATE INDEX idx_disc_hinweis_einlesung ON disc_hinweis(einlesung);
