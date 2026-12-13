import { Hono } from "hono";
import { DISC_FILTER, type DiscFassung, type Umgezogen } from "../db/games";
import type { PlayStatusZeile } from "../db/play-status";
import { PLAY_STATUS, istPlayStatus } from "../domain/play-status";
import { istErlaubtePlattform } from "../domain/titel";
import type { AppEnv } from "../types";
import { liesJson, pruefeDatum } from "./validierung";

export function bewertungAntwort(z: PlayStatusZeile) {
	return {
		releaseId: z.release_id,
		status: z.status,
		begonnenAm: z.started_at,
		beendetAm: z.finished_at,
		bewertung: z.rating,
		notiz: z.notes,
		geaendertAm: z.updated_at,
	};
}

/**
 * Releases von Hand anlegen und loeschen, eigene Bewertung setzen
 * (Abschnitt 12). Jede Bewertung zieht seit der Kopplung (5.5) To-Do und
 * Backlog nach: am_spielen → To-Do, pausiert → Backlog, durchgespielt /
 * komplettiert / abgebrochen → Eintrag erledigt.
 */
export const releaseRoutes = new Hono<AppEnv>()
	/**
	 * Stufe 14: Disc-Fassung von Hand (ja / nein / unbekannt, Quelle
	 * 'manuell') und PSN-Produkt-Id; seit 20g die Grenze des Preisalarms in
	 * Cent, seit f2f der Vermerk `geschnitten` (true/false, null wie false).
	 * Nur die genannten Felder aendern sich. Seit f1p erledigt der
	 * Wechsel auf `nein` Kauf und Wunsch, die ein Kauf oder gespieltes PS Plus
	 * am Release erfuellt (`absichtenErledigt`, Abschnitt 5).
	 */
	.patch("/:id", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id) || id <= 0) return c.json({ fehler: "Ungültige Id." }, 400);

		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);

		const felder: { discFassung?: DiscFassung; psnProductId?: string | null; preisGrenzeCents?: number | null; geschnitten?: boolean } = {};
		if (k.discFassung !== undefined) {
			if (typeof k.discFassung !== "string" || !(DISC_FILTER as readonly string[]).includes(k.discFassung)) {
				return c.json({ fehler: `discFassung muss eines von ${DISC_FILTER.join(", ")} sein.` }, 400);
			}
			felder.discFassung = k.discFassung as DiscFassung;
		}
		if (k.psnProductId !== undefined) {
			if (k.psnProductId === null || k.psnProductId === "") felder.psnProductId = null;
			else if (typeof k.psnProductId === "string") felder.psnProductId = k.psnProductId.trim() || null;
			else return c.json({ fehler: "psnProductId muss Text sein." }, 400);
		}
		// Preisalarm (Stufe 20g): Ein fehlender Schluessel laesst die Grenze,
		// wie sie ist; ein ausdrueckliches null leert sie (CLAUDE.md, Abschnitt 3).
		if (k.preisGrenzeCents !== undefined) {
			const g: unknown = k.preisGrenzeCents;
			if (g === null) felder.preisGrenzeCents = null;
			else if (typeof g === "number" && Number.isInteger(g) && g > 0 && g <= 1_000_000) felder.preisGrenzeCents = g;
			else return c.json({ fehler: "preisGrenzeCents muss eine ganze Zahl von 1 bis 1000000 oder null sein." }, 400);
		}
		// Vermerk "geschnitten" (Nachtrag f2f): Ein fehlender Schluessel laesst
		// ihn, wie er ist; true setzt, false und ein ausdrueckliches null nehmen
		// ihn zurueck - zweiwertig, "kein Vermerk" ist der eine andere Wert.
		if (k.geschnitten !== undefined) {
			if (k.geschnitten === null || k.geschnitten === false) felder.geschnitten = false;
			else if (k.geschnitten === true) felder.geschnitten = true;
			else return c.json({ fehler: "geschnitten muss true, false oder null sein." }, 400);
		}
		if (
			felder.discFassung === undefined &&
			felder.psnProductId === undefined &&
			felder.preisGrenzeCents === undefined &&
			felder.geschnitten === undefined
		) {
			return c.json({ fehler: "Nichts zu ändern: discFassung, psnProductId, preisGrenzeCents oder geschnitten angeben." }, 400);
		}

		const r = await c.var.repos.games.releaseAendern(id, felder);
		if (!r) return c.json({ fehler: "Release nicht gefunden." }, 404);
		return c.json({
			id,
			discFassung: r.physical_release_status,
			discQuelle: r.physical_source,
			psnProductId: r.psn_product_id,
			preisGrenzeCents: r.preis_grenze_cents,
			geschnitten: r.geschnitten === 1,
			// Nachtrag f1p: Kauf- und Wunscheintraege, die die Disc-Fassung
			// `nein` erfuellt hat (Abschnitt 5) - die Oberflaeche sagt es.
			absichtenErledigt: r.erledigt.map((e) => ({ id: e.id, art: e.kind })),
		});
	})

	/**
	 * Use Case 2: eigene Bewertung. Die einzige Stelle, an der der Nutzer
	 * play_status schreibt - und sie gilt zugleich als Durchsicht (8.1).
	 */
	.put("/:id/play-status", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id) || id <= 0) return c.json({ fehler: "Ungültige Id." }, 400);

		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);

		if (!istPlayStatus(k.status)) {
			return c.json({ fehler: `Status muss einer von ${PLAY_STATUS.join(", ")} sein.` }, 400);
		}
		const begonnen = pruefeDatum(k, "begonnenAm");
		if ("fehler" in begonnen) return c.json({ fehler: begonnen.fehler }, 400);
		const beendet = pruefeDatum(k, "beendetAm");
		if ("fehler" in beendet) return c.json({ fehler: beendet.fehler }, 400);

		let rating: number | null = null;
		if (k.bewertung !== undefined && k.bewertung !== null && k.bewertung !== "") {
			if (typeof k.bewertung !== "number" || !Number.isInteger(k.bewertung) || k.bewertung < 1 || k.bewertung > 10) {
				return c.json({ fehler: "Bewertung muss eine ganze Zahl von 1 bis 10 sein." }, 400);
			}
			rating = k.bewertung;
		}
		let notes: string | null = null;
		if (k.notiz !== undefined && k.notiz !== null && k.notiz !== "") {
			if (typeof k.notiz !== "string") return c.json({ fehler: "Notiz muss Text sein." }, 400);
			notes = k.notiz.trim() || null;
		}

		const zeile = await c.var.repos.playStatus.setzen(id, {
			status: k.status,
			startedAt: begonnen.wert,
			finishedAt: beendet.wert,
			rating,
			notes,
		});
		if (!zeile) return c.json({ fehler: "Release nicht gefunden." }, 404);
		const liste = await c.var.repos.kopplung.listeNachStatus(id, k.status, "manuell");
		return c.json({ ...bewertungAntwort(zeile), ...liste });
	})

	/**
	 * Nur der Status - Datum, Bewertung und Notiz bleiben stehen. Fuer die
	 * Knoepfe "durchgespielt" / "abgebrochen" auf To-Do und Backlog (5.5);
	 * gilt wie PUT als Durchsicht und zieht die Liste nach.
	 */
	.patch("/:id/play-status", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id) || id <= 0) return c.json({ fehler: "Ungültige Id." }, 400);
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		if (!istPlayStatus(k.status)) {
			return c.json({ fehler: `Status muss einer von ${PLAY_STATUS.join(", ")} sein.` }, 400);
		}
		const zeile = await c.var.repos.playStatus.statusSetzen(id, k.status);
		if (!zeile) return c.json({ fehler: "Release nicht gefunden." }, 404);
		const liste = await c.var.repos.kopplung.listeNachStatus(id, k.status, "manuell");
		return c.json({ ...bewertungAntwort(zeile), ...liste });
	})

	/**
	 * Plattform umstellen per Umzug (Nachtrag f1z, 7.2): Die Bewertung zieht
	 * samt Trophaeenliste auf das Release der Zielplattform desselben Spiels;
	 * `release.platform` aendert sich nie. Die Antwort nennt, was umzog - das
	 * Rueckgaengig darunter schickt es zurueck.
	 */
	.post("/:id/plattform", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id) || id <= 0) return c.json({ fehler: "Ungültige Id." }, 400);
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		if (typeof k.plattform !== "string" || !istErlaubtePlattform(k.plattform)) {
			return c.json({ fehler: `Unbekannte Plattform: ${String(k.plattform)}` }, 400);
		}
		const ziel = k.plattform;
		const r = await c.var.repos.games.plattformUmstellen(id, ziel);
		if (!("fehler" in r)) return c.json(r);
		switch (r.fehler) {
			case "nicht_gefunden":
				return c.json({ fehler: "Release nicht gefunden." }, 404);
			case "gleiche_plattform":
				return c.json({ fehler: `Das Release steht schon auf ${anzeige(ziel)}.` }, 400);
			case "ohne_liste":
				return c.json({ fehler: "Umstellen geht nur bei einem Release mit Trophäenliste." }, 409);
			case "nicht_genannt":
				return c.json({ fehler: `Sony nennt ${anzeige(ziel)} für diese Trophäenliste nicht (${r.genannt.map(anzeige).join(", ")}).` }, 409);
			case "disc":
				return c.json({ fehler: "An diesem Release steht eine Disc – die gilt für seine Plattform. Erst die Disc entfernen." }, 409);
			case "ziel_belegt":
				return c.json({ fehler: `Das ${anzeige(ziel)}-Release trägt schon ${ZIEL_BELEGT[r.grund]}.` }, 409);
			case "berechtigung_doppelt":
				return c.json({ fehler: `Das ${anzeige(ziel)}-Release hat schon eine digitale Berechtigung „${r.quelle}".` }, 409);
		}
	})

	/** Den Umzug zuruecknehmen (f1z): `:id` ist das alte Release, der Koerper die Antwort des Umzugs. */
	.post("/:id/plattform/rueckgaengig", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id) || id <= 0) return c.json({ fehler: "Ungültige Id." }, 400);
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const zielId = Number(k.zielId);
		if (!Number.isInteger(zielId) || zielId <= 0 || zielId === id) return c.json({ fehler: "Feld 'zielId' fehlt oder ist ungültig." }, 400);
		const u = umgezogenAus(k.umgezogen);
		if (!u) return c.json({ fehler: "Feld 'umgezogen' fehlt oder ist ungültig." }, 400);
		const r = await c.var.repos.games.plattformZuruecknehmen(id, zielId, u);
		if (!("fehler" in r)) return c.json(r);
		switch (r.fehler) {
			case "nicht_gefunden":
				return c.json({ fehler: "Release nicht gefunden." }, 404);
			case "nichts_zurueck":
				return c.json({ fehler: "Nichts zurückzunehmen." }, 400);
			case "alt_belegt":
				return c.json({ fehler: `Inzwischen trägt das alte Release ${ALT_BELEGT[r.grund]} – zurücknehmen geht nicht mehr.` }, 409);
		}
	})

	.post("/", async (c) => {
		let koerper: unknown;
		try {
			koerper = await c.req.json();
		} catch {
			return c.json({ fehler: "Ungültiges JSON." }, 400);
		}
		const k = koerper as { spielId?: unknown; plattform?: unknown };

		const spielId = Number(k?.spielId);
		if (!Number.isInteger(spielId) || spielId <= 0) {
			return c.json({ fehler: "Feld 'spielId' fehlt oder ist ungültig." }, 400);
		}
		if (typeof k?.plattform !== "string" || !istErlaubtePlattform(k.plattform)) {
			return c.json({ fehler: `Unbekannte Plattform: ${String(k?.plattform)}` }, 400);
		}

		const ergebnis = await c.var.repos.games.releaseAnlegen(spielId, k.plattform);
		if (ergebnis === "spiel_fehlt") return c.json({ fehler: "Spiel nicht gefunden." }, 404);
		if (ergebnis === "belegt") {
			return c.json({ fehler: "Dieses Spiel hat auf der Plattform bereits ein Release." }, 409);
		}
		return c.json({ releaseId: ergebnis.releaseId, spielId, plattform: k.plattform }, 201);
	})

	.delete("/:id", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id) || id <= 0) return c.json({ fehler: "Ungültige Id." }, 400);

		const ergebnis = await c.var.repos.games.releaseLoeschen(id);
		if (!ergebnis) return c.json({ fehler: "Release nicht gefunden." }, 404);
		return c.json({ id, geloescht: true, ...ergebnis });
	});

const anzeige = (p: string): string => (p === "PSVITA" ? "Vita" : p);

const ZIEL_BELEGT: Record<string, string> = {
	liste: "eine eigene Trophäenliste",
	bewertung: "einen eigenen Status",
	durchsicht: "einen Eintrag in der Prüfliste",
	vermerk: "den Vermerk „gespielt ohne Besitz“",
	eintrag: "einen offenen To-Do- oder Backlog-Eintrag",
};

const ALT_BELEGT: Record<string, string> = {
	bewertung: "einen Status",
	durchsicht: "einen Eintrag in der Prüfliste",
	vermerk: "den Vermerk „gespielt ohne Besitz“",
	eintrag: "einen offenen To-Do- oder Backlog-Eintrag",
	berechtigung: "eine digitale Berechtigung derselben Quelle",
};

/** Hoechstens so viele Ids je Feld - D1 erlaubt 100 gebundene Werte je Statement. */
const IDS_HOECHSTENS = 90;

/** Die Angabe "was umzog" aus dem Koerper, geprueft; null bei jeder Abweichung. */
function umgezogenAus(w: unknown): Umgezogen | null {
	if (typeof w !== "object" || w === null) return null;
	const o = w as Record<string, unknown>;
	const zahlen = (x: unknown): number[] | null =>
		Array.isArray(x) && x.length <= IDS_HOECHSTENS && x.every((n) => Number.isInteger(n) && (n as number) > 0) ? (x as number[]) : null;
	const texte = (x: unknown): string[] | null =>
		Array.isArray(x) && x.length <= IDS_HOECHSTENS && x.every((t) => typeof t === "string" && t !== "") ? (x as string[]) : null;
	const trophaeen = texte(o.trophaeen);
	const eintraege = zahlen(o.eintraege);
	const berechtigungen = zahlen(o.berechtigungen);
	if (!trophaeen || !eintraege || !berechtigungen) return null;
	if (typeof o.bewertung !== "boolean" || typeof o.durchsicht !== "boolean" || typeof o.vermerk !== "boolean") return null;
	return { trophaeen, bewertung: o.bewertung, eintraege, durchsicht: o.durchsicht, vermerk: o.vermerk, berechtigungen };
}
