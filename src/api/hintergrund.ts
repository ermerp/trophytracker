import { Hono, type Context } from "hono";
import { HINTERGRUND_WAHLEN, bilderAus, istBildId, waehleHintergrund, type HintergrundWahl } from "../domain/hintergrund";
import { meldungFuer } from "../sync/igdb";
import type { AppEnv } from "../types";
import { istD1Zeitpunkt, liesJson } from "./validierung";

/**
 * Hintergrundbild im Spieldetail (Nachtrag f2l, Abschnitt 7.6).
 *
 * Gesucht wird ueber eine eigene schreibende Route, nie im GET des Spiels.
 * Jeder Fehler von IGDB ist hier 503 und schreibt nichts: Es fehlt nur das
 * Bild, das Spiel gilt nicht als gesucht, und der naechste Aufruf versucht
 * es wieder.
 */

function spielId(c: Context<AppEnv>): number | null {
	const id = Number(c.req.param("id"));
	return Number.isInteger(id) && id > 0 ? id : null;
}

const UNGUELTIG = { fehler: "Ungültige Id." };
const FEHLT = { fehler: "Spiel nicht gefunden." };

export const hintergrundRoutes = new Hono<AppEnv>()
	/** Automatische Suche, einmal je Spiel - sonst der unveraenderte Stand, ohne Anfrage an IGDB. */
	.post("/:id/hintergrund/suchen", async (c) => {
		const id = spielId(c);
		if (id === null) return c.json(UNGUELTIG, 400);
		const stand = await c.var.repos.hintergrund.stand(id);
		if (!stand) return c.json(FEHLT, 404);
		const { igdbId, hintergrund } = stand;
		if (igdbId === null || hintergrund.wahl !== "automatisch" || hintergrund.gesuchtAm !== null) return c.json({ hintergrund });

		let bild: string | null;
		try {
			bild = waehleHintergrund(bilderAus(await c.var.igdb.bilder(igdbId)));
		} catch (fehler) {
			return c.json({ fehler: meldungFuer(fehler) }, 503);
		}
		const danach = await c.var.repos.hintergrund.sucheVermerken(id, igdbId, bild);
		return danach ? c.json({ hintergrund: danach }) : c.json(FEHLT, 404);
	})

	/** Die Auswahl fuer "Hintergrundbild ändern", live aus IGDB. Schreibt nie. */
	.get("/:id/hintergrund/bilder", async (c) => {
		const id = spielId(c);
		if (id === null) return c.json(UNGUELTIG, 400);
		const stand = await c.var.repos.hintergrund.stand(id);
		if (!stand) return c.json(FEHLT, 404);
		if (stand.igdbId === null) return c.json({ bilder: [] });
		try {
			const bilder = bilderAus(await c.var.igdb.bilder(stand.igdbId));
			// Die Schnittstelle nennt Breite und Hoehe immer - ohne Masse steht ein Bild nicht zur Wahl.
			return c.json({ bilder: bilder.filter((b) => b.breite !== null && b.hoehe !== null) });
		} catch (fehler) {
			return c.json({ fehler: meldungFuer(fehler) }, 503);
		}
	})

	/**
	 * Die Wahl des Nutzers: ein bestimmtes Bild, keines, oder wieder
	 * automatisch. Das Rueckgaengig schickt `vorher` unveraendert zurueck; ein
	 * `automatisch` mit `gesuchtAm` stellt Bild und Zeitpunkt her, ohne Suche.
	 */
	.put("/:id/hintergrund", async (c) => {
		const id = spielId(c);
		if (id === null) return c.json(UNGUELTIG, 400);
		const koerper = await liesJson(c);
		if (koerper === null) return c.json({ fehler: "Ungültiges JSON." }, 400);
		if (!(HINTERGRUND_WAHLEN as readonly unknown[]).includes(koerper.wahl)) {
			return c.json({ fehler: "Feld 'wahl' muss automatisch, nutzer oder keines sein." }, 400);
		}
		const wahl = koerper.wahl as HintergrundWahl;
		// Fehlender Schluessel (undefined) und ausdrueckliches null sind zweierlei.
		const { bild, gesuchtAm } = koerper;
		if (gesuchtAm !== undefined && gesuchtAm !== null && !istD1Zeitpunkt(gesuchtAm)) {
			return c.json({ fehler: "Feld 'gesuchtAm' muss ein Zeitpunkt wie 2026-12-16 10:45:05 sein." }, 400);
		}
		// Ein Zeitpunkt ohne `bild` hiesse "gesucht, nichts gefunden" - das sagt nur ein ausdrueckliches null.
		const bildNoetig = wahl === "nutzer" || (wahl === "automatisch" && typeof gesuchtAm === "string");
		const leerErlaubt = (bild === null && wahl !== "nutzer") || (bild === undefined && !bildNoetig);
		if (!leerErlaubt && !istBildId(bild)) {
			return c.json({ fehler: "Feld 'bild' fehlt oder ist keine IGDB-Bild-Id." }, 400);
		}
		const ergebnis = await c.var.repos.hintergrund.waehlen(id, wahl, (bild as string | null | undefined) ?? null, gesuchtAm);
		return ergebnis ? c.json(ergebnis) : c.json(FEHLT, 404);
	});
