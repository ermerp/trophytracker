/** Gemeinsame Antwortbausteine der Routen. */
import { IgdbKonfigError } from "../igdb/client";
import { meldungFuer } from "../sync/igdb";
import { KeinePlattformError } from "../sync/plan-ziel";

export type Platin = "erspielt" | "offen" | "nicht_verfuegbar";

/** Platin dreiwertig: 93 der 431 Listen haben gar kein Platin, dort waere "offen" falsch. */
export function platinAus(definiert: number | null, erspielt: number | null): Platin {
	if ((definiert ?? 0) === 0) return "nicht_verfuegbar";
	return (erspielt ?? 0) > 0 ? "erspielt" : "offen";
}

export function ohneZugang(c: { json: (o: unknown, s: 503) => Response }) {
	return c.json({ fehler: "IGDB-Zugangsdaten sind nicht hinterlegt." }, 503);
}

/** Was `zielAusIgdbId` wirft, als Antwort. */
export function zielFehler(c: { json: (o: unknown, s: 400 | 502 | 503) => Response }, fehler: unknown) {
	if (fehler instanceof IgdbKonfigError) return ohneZugang(c);
	// "auto" hat keine Plattform gefunden (Stufe 19d) - kein IGDB-Problem.
	if (fehler instanceof KeinePlattformError) return c.json({ fehler: fehler.message }, 400);
	return c.json({ fehler: meldungFuer(fehler) }, 502);
}
