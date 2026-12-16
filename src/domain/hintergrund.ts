/**
 * Hintergrundbild im Spieldetail (Nachtrag f2l, Abschnitt 7.6).
 *
 * Gespeichert wird nur die IGDB-`image_id`; die Adresse baut die Oberflaeche.
 */

export const HINTERGRUND_WAHLEN = ["automatisch", "nutzer", "keines"] as const;
export type HintergrundWahl = (typeof HINTERGRUND_WAHLEN)[number];

export type Hintergrund = { bild: string | null; wahl: HintergrundWahl; gesuchtAm: string | null };

export type HintergrundBild = {
	bild: string;
	art: "artwork" | "screenshot";
	/** null: IGDB nennt die Masse nicht. */
	breite: number | null;
	hoehe: number | null;
};

/**
 * Eigene Feldliste (wie IGDB_FELDER_PHYSISCH): Suche und naechtliches
 * Auffrischen sollen die Bilder nicht mitschleppen - 50 Spiele braechten
 * 41-68 KB mehr Antwort (gemessen am 16.12.2026, 16.4).
 */
export const IGDB_FELDER_BILDER =
	"artworks.image_id,artworks.width,artworks.height,screenshots.image_id,screenshots.width,screenshots.height";

type BildRoh = { id?: number; image_id?: string; width?: number; height?: number };
export type IgdbBilderRoh = { id: number; artworks?: BildRoh[]; screenshots?: BildRoh[] };

/** Eine IGDB-`image_id`. Sie wird Teil einer Bildadresse, deshalb nur diese Zeichen. */
export function istBildId(wert: unknown): wert is string {
	return typeof wert === "string" && /^[a-z0-9_]{1,64}$/.test(wert);
}

const mass = (n: unknown): number | null => (typeof n === "number" && n > 0 ? n : null);

/** Die Bilder eines Spiels, Artworks zuerst, sonst in der Reihenfolge von IGDB. Ohne brauchbare Id faellt ein Bild weg. */
export function bilderAus(roh: IgdbBilderRoh | null): HintergrundBild[] {
	const liste = (bilder: unknown, art: HintergrundBild["art"]): HintergrundBild[] =>
		(Array.isArray(bilder) ? (bilder as BildRoh[]) : []).flatMap((b) =>
			istBildId(b?.image_id) ? [{ bild: b.image_id, art, breite: mass(b.width), hoehe: mass(b.height) }] : [],
		);
	return [...liste(roh?.artworks, "artwork"), ...liste(roh?.screenshots, "screenshot")];
}

const ARTWORK_MINDESTBREITE = 1280;
const ARTWORK_MINDESTVERHAELTNIS = 1.3;
const ZIELVERHAELTNIS = 1.78;

/**
 * Das automatische Bild: das Artwork ab 1280 px Breite und Seitenverhaeltnis
 * ab 1,3, das 16:9 am naechsten kommt (bei Gleichstand das erste); sonst der
 * erste Screenshot; sonst keines. Gemessen am 16.12.2026 an 738 verknuepften
 * Spielen: 650 mit Artwork, 85 nur mit Screenshot, 3 ohne Bild.
 */
export function waehleHintergrund(bilder: readonly HintergrundBild[]): string | null {
	let bestes: { bild: string; abstand: number } | null = null;
	for (const b of bilder) {
		if (b.art !== "artwork" || b.breite === null || b.hoehe === null) continue;
		const verhaeltnis = b.breite / b.hoehe;
		if (b.breite < ARTWORK_MINDESTBREITE || verhaeltnis < ARTWORK_MINDESTVERHAELTNIS) continue;
		const abstand = Math.abs(verhaeltnis - ZIELVERHAELTNIS);
		if (bestes === null || abstand < bestes.abstand) bestes = { bild: b.bild, abstand };
	}
	return bestes?.bild ?? bilder.find((b) => b.art === "screenshot")?.bild ?? null;
}
