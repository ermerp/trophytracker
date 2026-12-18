/** Gemeinsame Pruefmuster der Routen. */
const ISO_DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Ein Tag als JJJJ-MM-TT, und den Tag gibt es auch - `2026-02-30` rollt sonst still in den Maerz. */
export function istIsoDatum(wert: unknown): wert is string {
	if (typeof wert !== "string" || !ISO_DATUM.test(wert)) return false;
	const t = Date.parse(`${wert}T00:00:00Z`);
	return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === wert;
}

/** Ein Zeitpunkt, wie D1 ihn mit `datetime('now')` schreibt (UTC). */
export const D1_ZEITPUNKT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

/** Wie D1_ZEITPUNKT, und den Tag gibt es auch (siehe `istIsoDatum`). */
export function istD1Zeitpunkt(wert: unknown): wert is string {
	if (typeof wert !== "string" || !D1_ZEITPUNKT.test(wert)) return false;
	const t = Date.parse(`${wert.replace(" ", "T")}Z`);
	return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 19).replace("T", " ") === wert;
}

/** Liest den JSON-Koerper; null bei ungueltigem JSON oder Nicht-Objekt. */
export async function liesJson(c: { req: { json(): Promise<unknown> } }): Promise<Record<string, unknown> | null> {
	try {
		const k = await c.req.json();
		return k !== null && typeof k === "object" ? (k as Record<string, unknown>) : null;
	} catch {
		return null;
	}
}

/** Eine Id aus Pfad oder Koerper; null, wenn sie keine positive ganze Zahl ist. */
export function idAus(roh: unknown): number | null {
	const id = Number(roh);
	return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Optionales Datumsfeld: fehlt/null/"" → null, gueltig → Wert, sonst Fehler.
 * Rueckgabe undefined bedeutet "Feld nicht im Koerper".
 */
export function pruefeDatum(
	k: Record<string, unknown>,
	feld: string,
): { wert: string | null } | { fehler: string } {
	const v = k[feld];
	if (v === undefined || v === null || v === "") return { wert: null };
	if (istIsoDatum(v)) return { wert: v };
	return { fehler: `Feld '${feld}' muss ein gültiges Datum der Form JJJJ-MM-TT sein.` };
}
