import { DISCQUELLE, DISC_FASSUNGEN, QUELLENTEXT, anfrage } from '../api'
import { PsnProduktId, storeAdresseSpeichern } from './PsnProduktId'
import { menueZeile } from './fassungen'
import { discFassungMeldung } from '../preisliste'
import { OhneStoreSeite } from './OhneStoreSeite'
import { plattformName, spielzeitHinweis, umzugSperre, umzugZiele, type UmzugZiel } from '../plattformumzug'
import type { Release, Spiel } from './typen'
import { useEscape } from './useEscape'

/** Das Punktmenü des Release: Disc-Fassung, Schnittfassung, Store-Fassung, Entfernen, Löschen. */
export function ReleaseMenue({
  release: r,
  titel,
  laeuft,
  schliessen,
  tue,
  onLoeschen,
  grundspielId,
  onFassungAendern,
  onOhneBesitz,
  spiel,
  onUmstellen,
  onGeschnitten,
  onZustand,
}: {
  release: Release
  /** Der Titel des Spiels, für „Im Store suchen" (20j-c-b). */
  titel: string
  laeuft: boolean
  schliessen: () => void
  tue: (aktion: () => Promise<unknown>, erfolg?: string) => Promise<void>
  onLoeschen: () => void
  /** Das Grundspiel aus der zuletzt geholten Fassungsliste; undefined: noch nicht geholt. */
  grundspielId: string | null | undefined
  /** Öffnet die Auswahltafel der Store-Fassungen (20j-c). */
  onFassungAendern: () => void
  /** Vermerkt „Gespielt ohne Besitz" (Nachtrag f1u). */
  onOhneBesitz: () => void
  /** Das ganze Spiel – die Ziele des Umzugs sind seine anderen Releases (f1z). */
  spiel: Spiel
  /** Plattform umstellen per Umzug (Nachtrag f1z, 7.2); fragt selbst nach. */
  onUmstellen: (ziel: UmzugZiel) => void
  /** Vermerk „geschnitten" setzen (true) oder zurücknehmen (false) – Nachtrag f2f. */
  onGeschnitten: (setzen: boolean) => void
  /** Öffnet die Zustandswahl – nur, wenn die Karte keine Statuszeile trägt (reiner Wunsch, f2l). */
  onZustand?: () => void
}) {
  useEscape(schliessen)
  const ziele = umzugZiele(r, spiel.releases, spiel.plaene)
  const sperre = umzugSperre(r)
  const gemeldet = spielzeitHinweis(r)
  // Gilt gerade eine höhere Fassung (20j-d), steht oben deren Preis – hier
  // aber die GEWÄHLTE Fassung, also ihr eigener Preis (ohne Normalpreis, den
  // speichert der Lauf nur für die geltende).
  const eigene =
    r.store?.hoeher != null
      ? { ...r.store, preisCents: r.store.hoeher.eigenCents, grundpreisCents: null, imAngebot: false }
      : r.store
  const zeile = menueZeile(r.psnProductId, eigene, grundspielId)
  const adressfeld = (
    <PsnProduktId
      key={r.psnProductId ?? ''}
      release={r}
      laeuft={laeuft}
      onSpeichern={(wert) => {
        schliessen()
        void storeAdresseSpeichern(r.id, wert, tue)
      }}
    />
  )
  return (
    <div className="tafel menuetafel" role="menu">
      {r.trophaeen && (
        <>
          {/* Der Rohtitel von Sony steht hier statt auf der Karte: Er weicht
              bei 132 der 431 Listen ab (gemessen 27.09.2026) und wäre dort
              auf jedem dritten Spiel eine zweite Zeile. Gebraucht wird er
              beim Zweifel an der Zuordnung – und dafür schlägt man nach. */}
          <div className="tafelname">Trophäenliste</div>
          <p className="menuezeile">
            <span className="still">
              bei Sony: „{r.trophaeen.rohTitel}"
              <br />
              {r.trophaeen.npCommunicationId}
            </span>
          </p>
        </>
      )}

      {/* Plattform umstellen (Nachtrag f1z, 7.2): nur bei einer Liste, die
          Sony für mehrere Plattformen führt, und nur auf eine davon. Der
          Hinweis nennt, was Sony an Spielzeit MELDET – fehlt sie, steht
          nichts da: Sie ist kein Beleg, dass dort nicht gespielt wurde. */}
      {ziele.length > 0 && (
        <>
          <div className="tafelname">Plattform</div>
          <p className="menuezeile">
            <span className="still">
              Sony führt die Liste für {r.trophaeen!.plattformen.map(plattformName).join(', ')}
              {gemeldet && (
                <>
                  <br />
                  {gemeldet}
                </>
              )}
            </span>
          </p>
          {sperre ? (
            <p className="menuezeile">
              <span className="still">{sperre}</span>
            </p>
          ) : (
            ziele.map((z) => (
              <p key={z.plattform} className="menuezeile">
                <span>
                  Auf {plattformName(z.plattform)}
                  {(z.sperre ?? z.hinweis) && (
                    <>
                      <br />
                      <span className="still">{z.sperre ?? z.hinweis}</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  className="knopf"
                  disabled={laeuft || z.sperre !== null}
                  onClick={() => {
                    schliessen()
                    onUmstellen(z)
                  }}
                >
                  umstellen
                </button>
              </p>
            ))
          )}
        </>
      )}

      {onZustand && (
        <>
          <div className="tafelname">Zustand</div>
          <p className="menuezeile">
            <span>nicht gespielt</span>
            <button
              type="button"
              className="knopf"
              disabled={laeuft}
              onClick={() => {
                schliessen()
                onZustand()
              }}
            >
              ändern
            </button>
          </p>
        </>
      )}

      <div className="tafelname">Disc-Fassung</div>
      <p className="menuezeile">
        <label>
          <select
            value={r.discFassung}
            disabled={laeuft}
            onChange={(ev) => {
              schliessen()
              const fassung = ev.target.value
              void tue(async () => {
                const a = await anfrage<{ absichtenErledigt?: Array<{ id: number; art: string }> }>(`/api/releases/${r.id}`, {
                  methode: 'PATCH',
                  koerper: { discFassung: fassung },
                })
                // „nein" kann Kauf und Wunsch erledigen (Nachtrag f1p) – die Meldung sagt es.
                return { meldung: discFassungMeldung(a.absichtenErledigt ?? []) }
              })
            }}
          >
            {DISC_FASSUNGEN.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </label>
        {r.discQuelle && <span className="still"> {DISCQUELLE[r.discQuelle] ?? r.discQuelle}</span>}
      </p>

      {/* Schnittfassung (Nachtrag f2f): ein Vermerk des Nutzers, zweiwertig.
          Ohne ihn behauptet die Zeile nichts – kein „ungeschnitten". */}
      <div className="tafelname">Schnittfassung</div>
      <p className="menuezeile">
        {/* Kurz gehalten: Bei 360 px brach „Als geschnitten vermerkt" den Knopf
            „zurücknehmen" in eine eigene Zeile (Bild vom 13.12.2026). */}
        <span>{r.geschnitten ? 'Geschnitten' : 'Geschnittene Fassung'}</span>
        <button
          type="button"
          className="knopf"
          disabled={laeuft}
          onClick={() => {
            schliessen()
            onGeschnitten(!r.geschnitten)
          }}
        >
          {r.geschnitten ? 'zurücknehmen' : 'vermerken'}
        </button>
      </p>

      {/* PS3 und Vita führt der Web-Store nicht (21d): Für sie bleibt das
          Adressfeld, wie es vor 20j-c für alle stand. */}
      {r.plattform === 'PS3' || r.plattform === 'PSVITA' ? (
        <>
          <div className="tafelname">Store-Adresse</div>
          {adressfeld}
        </>
      ) : r.store !== null && r.store.conceptId === null ? (
        // Ohne Concept-Id gibt es keine Liste – dann bleibt das Feld (20j-c).
        <>
          <div className="tafelname">Store-Fassung</div>
          <OhneStoreSeite
            release={r}
            titel={titel}
            grund="ohne_concept"
            adressfeld={adressfeld}
            laeuft={laeuft}
            tue={tue}
            schliessen={schliessen}
          />
        </>
      ) : (
        <>
          <div className="tafelname">Store-Fassung</div>
          <p className="menuezeile">
            <span className="fassungszeile">
              {zeile.name !== null && (
                <>
                  {zeile.name}
                  <br />
                </>
              )}
              <span className="still">{zeile.zusatz}</span>
            </span>
            <button
              type="button"
              className="knopf"
              disabled={laeuft}
              onClick={() => {
                schliessen()
                onFassungAendern()
              }}
            >
              ändern
            </button>
          </p>
        </>
      )}

      {/* Gespielt ohne Besitz (Nachtrag f1u): an JEDEM Release ohne Besitz und
          ohne Vermerk – eine allgemeine Besitzaussage. Die Ansicht in den
          Werkzeugen listet nur PS4 und PS5. Entfernt wird an der Zeile auf
          der Karte. */}
      {r.exemplare.length === 0 && r.digital.length === 0 && r.ohneBesitzAm === null && (
        <>
          <div className="tafelname">Besitz</div>
          <p className="menuezeile">
            <span>Gespielt ohne Besitz</span>
            <button
              type="button"
              className="knopf"
              disabled={laeuft}
              onClick={() => {
                schliessen()
                onOhneBesitz()
              }}
            >
              vermerken
            </button>
          </p>
        </>
      )}

      {(r.exemplare.length > 0 || r.digital.some((d) => d.herkunft === 'nutzer')) && (
        <>
          <div className="tafelname">Besitz entfernen</div>
          {r.exemplare.map((e) => (
            <p key={e.id} className="menuezeile">
              <span>
                Disc
                {/* Die EAN bleibt der Zuordnung erhalten: Sie steht in
                    `ean_mapping` am Release, nicht am Exemplar, und ein
                    gelöschtes Exemplar fasst sie nicht an (Abschnitt 9.2). */}
                {e.ean && <span className="still"> · EAN {e.ean}</span>}
              </span>
              <button
                type="button"
                className="knopf gefahr"
                disabled={laeuft}
                onClick={() => {
                  if (!confirm('Diese Disc entfernen? Die gescannte EAN bleibt dem Release zugeordnet.')) return
                  schliessen()
                  void tue(() => anfrage(`/api/physical-copies/${e.id}`, { methode: 'DELETE' }), 'Disc entfernt.')
                }}
              >
                entfernen
              </button>
            </p>
          ))}
          {r.digital
            .filter((d) => d.herkunft === 'nutzer')
            .map((d) => (
              <p key={d.id} className="menuezeile">
                <span>{QUELLENTEXT[d.quelle]}</span>
                <button
                  type="button"
                  className="knopf gefahr"
                  disabled={laeuft}
                  onClick={() => {
                    if (!confirm(`„${QUELLENTEXT[d.quelle]}" entfernen?`)) return
                    schliessen()
                    void tue(() => anfrage(`/api/digital-entitlements/${d.id}`, { methode: 'DELETE' }), 'Entfernt.')
                  }}
                >
                  entfernen
                </button>
              </p>
            ))}
        </>
      )}

      <div className="tafelname gefahr">Gefährlich</div>
      <p className="menuezeile">
        <button
          type="button"
          className="knopf gefahr"
          disabled={laeuft}
          onClick={() => {
            schliessen()
            onLoeschen()
          }}
        >
          Release löschen
        </button>
      </p>
    </div>
  )
}
