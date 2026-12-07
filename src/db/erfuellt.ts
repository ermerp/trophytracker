import { NICHT_GESPIELT } from "./stats";

/**
 * Wann Besitz einen Wunsch oder Kauf erfuellt (Abschnitt 5, Nachtrag f1p,
 * Entscheidung des Nutzers vom 07.12.2026) - fuer `wunsch` und `kauf` gleich:
 *
 * 1. Eine Disc am Release erfuellt immer. Das regeln die Disc-Wege selbst
 *    (`absichtenErledigen`, `absichtenFuerHuelle`), hier steht nur der
 *    digitale Teil.
 * 2. Digital nur, wenn der Nutzer die Disc-Fassung auf `nein` gesetzt hat
 *    ("sicher nur digital" - `nein` setzt keine automatische Quelle, 3) UND
 *    am Release ein Kauf (`source = 'kauf'`) steht ODER PS Plus und der
 *    Release ist gespielt (`NICHT_GESPIELT`, Nachtrag f1n - dieselbe
 *    Definition, keine Abschrift).
 * 3. Bei `ja` oder `unbekannt` erfuellt kein digitaler Weg; `trial` und
 *    `sonstiges` zaehlen nie.
 *
 * Die Regel steht EINMAL, als SQL ueber einen Release-Alias, in zwei
 * Fassungen aus denselben Gliedern: `ERFUELLT_DURCH` fragt "erfuellt, wenn
 * (auch) eine Berechtigung dieser Quelle da ist" - fuer Schreiber, die sie
 * gerade anlegen und VOR ihrem INSERT pruefen (Kaufliste von Sony, Vermerken
 * eines Kaufs); `DIGITAL_ERFUELLT` fragt den Stand, wie er ist - fuer
 * Schreiber, die etwas anderes aendern (Disc-Fassung auf `nein`) oder nach
 * dem Anlegen lesen (Berechtigung von Hand). Keine Unterabfrage liegt in
 * einem OR (CLAUDE.md, Zeilenlesegrenze): Kauf oder Plus ist ein CASE, jede
 * Unterabfrage ein Lookup ueber idx_digital_release bzw. die Indizes von
 * NICHT_GESPIELT.
 */
const NUR_DIGITAL = (r: string) => `${r}.physical_release_status = 'nein'`;
const GESPIELT = (r: string) => `NOT ${NICHT_GESPIELT(`${r}.id`)}`;

/** Die Quellen, die einen Wunsch digital erfuellen koennen; `trial` und `sonstiges` nie. */
export type ErfuellendeQuelle = "kauf" | "plus";

export const ERFUELLT_DURCH = (quelle: ErfuellendeQuelle, r: string): string =>
	quelle === "kauf" ? `(${NUR_DIGITAL(r)})` : `(${NUR_DIGITAL(r)} AND ${GESPIELT(r)})`;

export const DIGITAL_ERFUELLT = (r: string): string =>
	`(${NUR_DIGITAL(r)} AND CASE ` +
	`WHEN EXISTS (SELECT 1 FROM digital_entitlement dk WHERE dk.release_id = ${r}.id AND dk.source = 'kauf') THEN 1 ` +
	`WHEN EXISTS (SELECT 1 FROM digital_entitlement dp WHERE dp.release_id = ${r}.id AND dp.source = 'plus') THEN ${GESPIELT(r)} ` +
	"ELSE 0 END)";
