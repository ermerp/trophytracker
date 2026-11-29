/**
 * Kaeufe ohne Spiel (Stufe 18t-b, 7.7) - was an der Liste und am Uebernehmen
 * gerechnet wird. Ohne Datenbank testbar (test/kaeufe.spec.ts).
 */

/** Ein Spiel der Sammlung mit demselben Titelschluessel wie ein Kauf. */
export type SpielDa = { spielId: number; titel: string; plattformen: string[]; igdbId: number | null };

/**
 * "Spiel schon da": Spiele mit dem Titelschluessel des Kaufs, denen die
 * Plattform des Kaufs noch fehlt - nur dort kann "als Release ergaenzen"
 * etwas anlegen. Ein Spiel, das die Plattform schon hat, ist kein Angebot:
 * Haette der Wochenlauf genau ein solches Release gefunden, stuende der Kauf
 * nicht in der Liste, und ein zweites Release derselben Plattform waere ein
 * `409`.
 */
export function spielDaFuer(
	plattform: string,
	spiele: ReadonlyArray<{ id: number; title: string; igdb_id: number | null; plattformen: readonly string[] }>,
): SpielDa[] {
	return spiele
		.filter((s) => !s.plattformen.includes(plattform))
		.map((s) => ({ spielId: s.id, titel: s.title, plattformen: [...s.plattformen], igdbId: s.igdb_id }));
}

/**
 * Ordnung der Liste (Entscheidung des Nutzers vom 29.11.2026): die Faelle
 * "Spiel schon da" als Gruppe oben, danach alphabetisch nach Titelschluessel
 * - nicht nach Sonys Rohnamen, dessen Gross- und Sonderzeichen ("KNACK™ 2")
 * sonst die Reihenfolge machten. Bei gleichem Schluessel die Plattform.
 */
export function ordneKaeufe<T extends { schluessel: string; plattform: string; spielDa: readonly unknown[] }>(eintraege: readonly T[]): T[] {
	return [...eintraege].sort(
		(a, b) =>
			(a.spielDa.length > 0 ? 0 : 1) - (b.spielDa.length > 0 ? 0 : 1) ||
			(a.schluessel < b.schluessel ? -1 : a.schluessel > b.schluessel ? 1 : 0) ||
			(a.plattform < b.plattform ? -1 : a.plattform > b.plattform ? 1 : 0),
	);
}

/**
 * Fuehrt IGDB den Kauf als eigenes Spiel? (offen aus dem Plan, entschieden im
 * Prototyp vom 29.11.2026: dann wird "als eigenes Spiel" der Hauptknopf.)
 *
 * Wahr nur, wenn es einen eindeutigen Treffer gibt UND jedes vorhandene
 * Spiel mit dem Schluessel eine ANDERE IGDB-Id traegt - Beispiel *Dishonored:
 * Definitive Edition* gegen *Dishonored* (PS3). Ein Spiel ohne IGDB-Id
 * entscheidet nichts: Ob es derselbe Eintrag waere, weiss niemand, und dann
 * bleibt "ergaenzen" vorn. Ohne "Spiel schon da" gibt es nichts zu zweifeln.
 */
export function zweifelAus(eindeutig: number | null, spielDa: readonly SpielDa[]): boolean {
	if (eindeutig === null || spielDa.length === 0) return false;
	return spielDa.every((s) => s.igdbId !== null && s.igdbId !== eindeutig);
}

/**
 * Die wartende Trophaeenliste, die ein Uebernehmen anhaengt: nur, wenn es
 * GENAU EINE gibt. Zwei Listen mit Schluessel und Plattform des Kaufs sind
 * eine Entscheidung des Nutzers (kein vollautomatisches Matching) - dann
 * haengt keine, und die Zuordnung zeigt beide.
 */
export function wartendeListe<T>(listen: readonly T[]): T | null {
	return listen.length === 1 ? listen[0] : null;
}

/**
 * "Release schon da" (Nachtrag 18t-c): Hat das Spiel eines IGDB-Kandidaten
 * auf der Plattform des Kaufs schon ein Release, wird der Kauf dort
 * VERMERKT, statt ein zweites Release zu versuchen (das waere ein `409`).
 * Anlass: Sony nennt "AutoChess", die Sammlung hat "Auto Chess" mit
 * PS4-Release ohne Berechtigung - der Titelschluessel unterscheidet das
 * Leerzeichen, deshalb ordnete der Wochenlauf nicht zu.
 *
 * Je Spiel eine Zeile je Release der Plattform (oder eine mit
 * `release_id` NULL, wenn es keines hat). Gewaehlt wird in dieser Ordnung:
 * eines, das schon `kauf` traegt - dann bleibt es bei einer Berechtigung -,
 * dann die Grundfassung (ohne Edition und Region, dieselbe Belegung wie
 * `releaseAnlegen`), dann die kleinste Id. Ergebnis je Spiel-Id.
 */
export type ReleaseDa = { releaseId: number; hatKauf: boolean };

export function releaseDaAus(
	zeilen: ReadonlyArray<{ game_id: number; release_id: number | null; grund: number; hat_kauf: number }>,
): Map<number, ReleaseDa | null> {
	const raus = new Map<number, ReleaseDa | null>();
	const bestes = new Map<number, { release_id: number; grund: number; hat_kauf: number }>();
	for (const z of zeilen) {
		if (!raus.has(z.game_id)) raus.set(z.game_id, null);
		if (z.release_id === null) continue;
		const b = bestes.get(z.game_id);
		const besser =
			!b ||
			z.hat_kauf - b.hat_kauf > 0 ||
			(z.hat_kauf === b.hat_kauf && (z.grund - b.grund > 0 || (z.grund === b.grund && z.release_id < b.release_id)));
		if (besser) bestes.set(z.game_id, { release_id: z.release_id, grund: z.grund, hat_kauf: z.hat_kauf });
	}
	for (const [spiel, b] of bestes) raus.set(spiel, { releaseId: b.release_id, hatKauf: b.hat_kauf === 1 });
	return raus;
}
