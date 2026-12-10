import { Link } from 'react-router-dom'
import { STORE_NACHTRAGEN_PFAD } from './einstellungstexte'
import { KAEUFE_PFAD } from './kaeufeansicht'
import { OHNE_BESITZ_PFAD } from './ohnebesitzansicht'

/**
 * Werkzeuge, die keine Dauernavigation sind (Abschnitt 13) – seit Stufe f1l
 * in drei Gruppen (Prototyp vom 04.12.2026). Bis dahin eine lose Liste in
 * `App.tsx`. Eine Zahl am Werkzeug heißt: Dort wartet etwas; sie kommt aus
 * denselben Anfragen wie die Zu-tun-Zeilen der Seite.
 */

type Werkzeug = { ziel: string; name: string; was: string; zahl?: number | null }

function Gruppe({ titel, werkzeuge }: { titel: string; werkzeuge: Werkzeug[] }) {
  return (
    <div className="werkzeuggruppe">
      <h3>{titel}</h3>
      <ul>
        {werkzeuge.map((w) => (
          <li key={w.ziel}>
            <Link to={w.ziel}>
              <span>{w.name}</span>
              <span className="still">{w.was}</span>
              {w.zahl ? <span className="marke">{w.zahl}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Werkzeuge({
  igdbPruefung,
  kaeufe,
  storeOffen,
  ohneBesitz,
}: {
  igdbPruefung: number | null
  kaeufe: number | null
  storeOffen: number | null
  /** Was in „Gespielt ohne Besitz" zu entscheiden ist (Nachtrag f1u) – nicht in der Glocke. */
  ohneBesitz: number | null
}) {
  return (
    <section>
      <h2 id="werkzeuge">Werkzeuge</h2>
      <p className="wozu">Arbeitsansichten. Eine Zahl heißt: Dort wartet etwas.</p>
      <div className="werkzeuge-raster">
        <Gruppe
          titel="Zuordnen"
          werkzeuge={[
            { ziel: '/zuordnung', name: 'Trophäenlisten zuordnen', was: 'Listen zu Spielen und Releases machen' },
            { ziel: '/igdb', name: 'IGDB-Zuordnung', was: 'Spiele mit mehreren Treffern', zahl: igdbPruefung },
            { ziel: '/ohne-zuordnung', name: 'Ohne IGDB-Eintrag', was: 'listenübergreifend nachziehen' },
            { ziel: KAEUFE_PFAD, name: 'Käufe ohne Spiel', was: 'was Sony als gekauft nennt', zahl: kaeufe },
            {
              ziel: STORE_NACHTRAGEN_PFAD,
              name: 'Store-Einträge nachtragen',
              was: 'Adresse aus dem PlayStation Store',
              zahl: storeOffen,
            },
          ]}
        />
        <Gruppe
          titel="Durchsehen"
          werkzeuge={[
            { ziel: '/pruefliste', name: 'Prüfliste', was: 'Trophäenbestand, danach nur Änderungen' },
            { ziel: '/pruefen', name: 'Sammlung prüfen', was: 'alle Zuordnungen als Tabelle' },
            { ziel: OHNE_BESITZ_PFAD, name: 'Gespielt ohne Besitz', was: 'gespielt, aber weder Disc noch digital', zahl: ohneBesitz },
            { ziel: '/erscheint-bald', name: 'Erscheint bald', was: 'vorgemerkt, noch nicht erschienen' },
            { ziel: '/aenderungen', name: 'Änderungen', was: 'wer wann was geschrieben hat' },
          ]}
        />
        <Gruppe
          titel="Importieren"
          werkzeuge={[{ ziel: '/import', name: 'Wunschliste importieren', was: 'Textdateien einlesen und abgleichen' }]}
        />
      </div>
    </section>
  )
}
