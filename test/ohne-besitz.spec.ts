import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { OHNE_BESITZ_ZAHL_SQL } from "../src/db/ohne-besitz";
import { vermerktAmAus, zuletztGespielt } from "../src/domain/ohne-besitz";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { fakeIgdb } from "./igdb-fake";
import { fakeFetch } from "./psn-fake";

/**
 * Vermerk "Gespielt ohne Besitz" (Nachtrag f1u, Abschnitt 3 und 13.1).
 * Alle Spiele, Titel und Kennungen sind erfunden.
 */

const B = "https://example.com";
const app = () =>
	createApp(
		() => erstellePsnClient(fakeFetch([]).fetch),
		() => fakeIgdb([[]], { zugang: null }).client,
	);

async function ruf(pfad: string, methode = "GET", koerper?: unknown, roh?: string) {
	const init: RequestInit =
		roh !== undefined
			? { method: methode, headers: { "content-type": "application/json" }, body: roh }
			: koerper === undefined
				? { method: methode }
				: { method: methode, headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) };
	const antwort = await app().request(`${B}${pfad}`, init, env);
	return { status: antwort.status, json: (await antwort.json()) as any };
}

const TABELLEN = [
	"game_event",
	"ohne_besitz_vermerk",
	"plan_entry",
	"play_status",
	"physical_copy",
	"digital_entitlement",
	"psn_played_title",
	"trophy_progress",
	"release",
	"game",
];

beforeEach(async () => {
	await env.DB.batch(TABELLEN.map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
});

/** Ein Spiel mit einem Release; `id` ist auch die Release-Id mal zehn. */
async function release(id: number, plattform: string, titel = `Erfundenes Spiel ${id}`) {
	await env.DB.batch([
		env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)").bind(id, titel, titel.toLowerCase()),
		env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)").bind(id * 10, id, plattform),
	]);
	return id * 10;
}

async function liste(releaseId: number, prozent = 40, zuletzt: string | null = "2025-03-01T10:00:00Z") {
	await env.DB.prepare(
		"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, last_played_at, synced_at, release_id) " +
			"VALUES (?, 'trophy', 'Erfunden', 'PS4', ?, ?, '2026-12-01', ?)",
	)
		.bind(`NPWR-${releaseId}`, prozent, zuletzt, releaseId)
		.run();
}

async function spielzeit(releaseId: number, titelId: string, sekunden: number | null, zuletzt: string | null) {
	await env.DB.prepare(
		"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, last_played_at, release_id, synced_at) VALUES (?, 'Erfunden', 'PS5', ?, ?, ?, '2026-12-01')",
	)
		.bind(titelId, sekunden, zuletzt, releaseId)
		.run();
}

const ereignisse = () =>
	env.DB.prepare("SELECT source, game_id, release_id, label, kind, old_value, new_value FROM game_event ORDER BY id")
		.all()
		.then((r) => r.results as any[]);

describe("Reine Regeln", () => {
	it("unterscheidet fehlenden Schluessel und null bei vermerktAm", () => {
		const jetzt = new Date("2026-12-10T12:34:56.789Z");
		expect(vermerktAmAus({}, jetzt)).toEqual({ wert: "2026-12-10 12:34:56" });
		expect(vermerktAmAus({ vermerktAm: undefined }, jetzt)).toEqual({ wert: "2026-12-10 12:34:56" });
		expect(vermerktAmAus({ vermerktAm: null }, jetzt)).toHaveProperty("fehler");
		expect(vermerktAmAus({ vermerktAm: "2026-12-01 08:00:00" }, jetzt)).toEqual({ wert: "2026-12-01 08:00:00" });
		expect(vermerktAmAus({ vermerktAm: "2026-12-01" }, jetzt)).toHaveProperty("fehler");
		expect(vermerktAmAus({ vermerktAm: "2026-13-45 99:00:00" }, jetzt)).toHaveProperty("fehler");
	});

	it("nimmt den spaeteren Zeitpunkt aus Liste und Spielzeit, auch in verschiedener Form", () => {
		expect(zuletztGespielt("2026-09-16T15:56:22Z", "2026-10-19T19:26:24.990000Z")).toBe("2026-10-19T19:26:24.990000Z");
		expect(zuletztGespielt("2026-10-20T00:00:00Z", "2026-10-19T19:26:24.990000Z")).toBe("2026-10-20T00:00:00Z");
		expect(zuletztGespielt(null, "2026-10-19T19:26:24Z")).toBe("2026-10-19T19:26:24Z");
		expect(zuletztGespielt("2026-10-19T19:26:24Z", null)).toBe("2026-10-19T19:26:24Z");
		expect(zuletztGespielt(null, null)).toBeNull();
	});
});

describe("Die Auswahl", () => {
	it("nimmt gespielte PS4/PS5-Releases ohne Besitz - Liste oder Spielzeit genuegt", async () => {
		const nurListe = await release(1, "PS4");
		await liste(nurListe);
		const nurSpielzeit = await release(2, "PS5");
		await spielzeit(nurSpielzeit, "PPSA-2", 7200, "2026-11-01T20:00:00Z");
		const mitDisc = await release(3, "PS4");
		await liste(mitDisc);
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(mitDisc).run();
		const mitBerechtigung = await release(4, "PS5");
		await liste(mitBerechtigung);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'plus')").bind(mitBerechtigung).run();
		const ps3 = await release(5, "PS3");
		await liste(ps3);
		const vita = await release(6, "PSVITA");
		await liste(vita);
		await release(7, "PS4"); // nie gespielt
		// Zwei Spielzeit-Titel an einem Release: eine Zeile, Spielzeit summiert.
		const doppelt = await release(8, "PS5");
		await liste(doppelt, 12, "2026-01-01T00:00:00Z");
		await spielzeit(doppelt, "PPSA-8a", 3600, "2026-02-01T00:00:00Z");
		await spielzeit(doppelt, "PPSA-8b", 1800, null);

		const { status, json } = await ruf("/api/ohne-besitz");
		expect(status).toBe(200);
		const nach = new Map(json.eintraege.map((e: any) => [e.releaseId, e]));
		expect([...nach.keys()].sort()).toEqual([nurListe, nurSpielzeit, doppelt].sort());
		expect(nach.get(nurSpielzeit)).toMatchObject({ prozent: null, spielzeitSekunden: 7200, zuletzt: "2026-11-01T20:00:00Z", listen: [] });
		expect(nach.get(nurListe)).toMatchObject({ prozent: 40, spielzeitSekunden: null, discFassung: "unbekannt", vermerktAm: null });
		expect(nach.get(doppelt)).toMatchObject({ spielzeitSekunden: 5400, zuletzt: "2026-02-01T00:00:00Z" });
	});

	it("zaehlt Vermerkte und Faelle mit offenem Wunsch oder Kauf nicht, Backlog und To-Do schon", async () => {
		const ids: number[] = [];
		for (let i = 1; i <= 6; i++) {
			ids.push(await release(i, "PS4"));
			await liste(ids[i - 1]);
		}
		const eintrag = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status) VALUES (?, ?, ?)");
		await env.DB.batch([
			eintrag.bind("wunsch", ids[0], "offen"),
			eintrag.bind("kauf", ids[1], "offen"),
			eintrag.bind("backlog", ids[2], "offen"),
			eintrag.bind("todo", ids[3], "offen"),
			// Ein erledigter Wunsch ist nichts Offenes.
			eintrag.bind("wunsch", ids[4], "erledigt"),
			env.DB.prepare("INSERT INTO ohne_besitz_vermerk (release_id, vermerkt_am) VALUES (?, '2026-12-01 10:00:00')").bind(ids[5]),
		]);
		const { json } = await ruf("/api/ohne-besitz/anzahl");
		// Backlog, To-Do und der erledigte Wunsch: drei zu entscheiden.
		expect(json).toEqual({ anzahl: 3 });
		const n = await env.DB.prepare(OHNE_BESITZ_ZAHL_SQL).first<{ n: number }>();
		expect(n?.n).toBe(3);
		const liste_ = (await ruf("/api/ohne-besitz")).json.eintraege as any[];
		expect(liste_.find((e) => e.releaseId === ids[0]).listen).toEqual(["wunsch"]);
		expect(liste_.find((e) => e.releaseId === ids[4]).listen).toEqual([]);
		expect(liste_.find((e) => e.releaseId === ids[5]).vermerktAm).toBe("2026-12-01 10:00:00");
	});
});

describe("Vermerken und Entfernen", () => {
	it("vermerkt mit Ereignis im selben Batch, ein zweites Mal ohne Ereignis", async () => {
		const r = await release(1, "PS5", "Glasgarten der Erfindung");
		await liste(r);
		const a = await ruf(`/api/releases/${r}/ohne-besitz`, "POST");
		expect(a.status).toBe(201);
		expect(a.json.vermerktAm).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
		const zeile = await env.DB.prepare("SELECT vermerkt_am FROM ohne_besitz_vermerk WHERE release_id = ?").bind(r).first("vermerkt_am");
		expect(zeile).toBe(a.json.vermerktAm);
		expect(await ereignisse()).toEqual([
			{ source: "nutzer", game_id: 1, release_id: r, label: "Glasgarten der Erfindung (PS5)", kind: "ohne_besitz_vermerkt", old_value: null, new_value: a.json.vermerktAm },
		]);
		const nochmal = await ruf(`/api/releases/${r}/ohne-besitz`, "POST");
		expect(nochmal).toEqual({ status: 200, json: { vermerktAm: a.json.vermerktAm, geaendert: false } });
		expect(await ereignisse()).toHaveLength(1);
	});

	it("entfernt mit Ereignis und stellt per Rueckgaengig den alten Zeitpunkt her", async () => {
		const r = await release(1, "PS4");
		await liste(r);
		await env.DB.prepare("INSERT INTO ohne_besitz_vermerk (release_id, vermerkt_am) VALUES (?, '2026-11-30 09:15:00')").bind(r).run();
		const weg = await ruf(`/api/releases/${r}/ohne-besitz`, "DELETE");
		expect(weg).toEqual({ status: 200, json: { vermerktAm: "2026-11-30 09:15:00", geaendert: true } });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM ohne_besitz_vermerk").first("n")).toBe(0);
		expect((await ereignisse()).map((e) => [e.kind, e.old_value, e.new_value])).toEqual([["ohne_besitz_entfernt", "2026-11-30 09:15:00", null]]);
		// Ein zweites Entfernen schreibt nichts.
		expect(await ruf(`/api/releases/${r}/ohne-besitz`, "DELETE")).toEqual({ status: 200, json: { vermerktAm: null, geaendert: false } });
		expect(await ereignisse()).toHaveLength(1);

		const zurueck = await ruf(`/api/releases/${r}/ohne-besitz`, "POST", { vermerktAm: weg.json.vermerktAm });
		expect(zurueck.status).toBe(201);
		expect(await env.DB.prepare("SELECT vermerkt_am FROM ohne_besitz_vermerk WHERE release_id = ?").bind(r).first("vermerkt_am")).toBe("2026-11-30 09:15:00");
		expect((await ereignisse()).map((e) => e.kind)).toEqual(["ohne_besitz_entfernt", "ohne_besitz_vermerkt"]);
	});

	it("lehnt vermerktAm: null ab, nimmt einen fehlenden Schluessel als jetzt", async () => {
		const r = await release(1, "PS4");
		const nullWert = await ruf(`/api/releases/${r}/ohne-besitz`, "POST", { vermerktAm: null });
		expect(nullWert.status).toBe(400);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM ohne_besitz_vermerk").first("n")).toBe(0);
		expect(await ereignisse()).toHaveLength(0);
		const ohne = await ruf(`/api/releases/${r}/ohne-besitz`, "POST", {});
		expect(ohne.status).toBe(201);
		expect(Math.abs(Date.parse(`${ohne.json.vermerktAm.replace(" ", "T")}Z`) - Date.now())).toBeLessThan(60_000);
		expect((await ruf(`/api/releases/${r}/ohne-besitz`, "POST", undefined, "{kaputt")).status).toBe(400);
	});

	it("antwortet 409 bei Besitz und 404 ohne Release - ohne Ereignis", async () => {
		const disc = await release(1, "PS4");
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(disc).run();
		const digital = await release(2, "PS3");
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'kauf')").bind(digital).run();
		expect((await ruf(`/api/releases/${disc}/ohne-besitz`, "POST")).status).toBe(409);
		expect((await ruf(`/api/releases/${digital}/ohne-besitz`, "POST")).status).toBe(409);
		expect((await ruf("/api/releases/999999/ohne-besitz", "POST")).status).toBe(404);
		expect((await ruf("/api/releases/999999/ohne-besitz", "DELETE")).status).toBe(404);
		expect(await ereignisse()).toHaveLength(0);
	});

	it("vermerkt auch PS3, Vita und ungespielte Releases - die Ansicht zeigt sie nicht", async () => {
		const ps3 = await release(1, "PS3");
		await liste(ps3);
		const ungespielt = await release(2, "PS4");
		expect((await ruf(`/api/releases/${ps3}/ohne-besitz`, "POST")).status).toBe(201);
		expect((await ruf(`/api/releases/${ungespielt}/ohne-besitz`, "POST")).status).toBe(201);
		expect((await ruf("/api/ohne-besitz")).json.eintraege).toEqual([]);
	});

	it("zeigt den Vermerk im Spieldetail nur ohne Besitz, und Besitz loescht ihn nicht", async () => {
		const r = await release(1, "PS5");
		await liste(r);
		await ruf(`/api/releases/${r}/ohne-besitz`, "POST", { vermerktAm: "2026-12-10 08:00:00" });
		const vorher = await ruf("/api/games/1");
		expect(vorher.json.releases[0].ohneBesitzAm).toBe("2026-12-10 08:00:00");

		const erfasst = await ruf("/api/digital-entitlements", "POST", { releaseId: r, quelle: "kauf" });
		expect(erfasst.status).toBeLessThan(300);
		const mitBesitz = await ruf("/api/games/1");
		expect(mitBesitz.json.releases[0].ohneBesitzAm).toBeNull();
		expect((await ruf("/api/ohne-besitz")).json.eintraege).toEqual([]);
		expect(await env.DB.prepare("SELECT vermerkt_am FROM ohne_besitz_vermerk WHERE release_id = ?").bind(r).first("vermerkt_am")).toBe("2026-12-10 08:00:00");

		// Besitz wieder fort: Der Vermerk steht wieder da.
		await env.DB.prepare("DELETE FROM digital_entitlement").run();
		expect((await ruf("/api/games/1")).json.releases[0].ohneBesitzAm).toBe("2026-12-10 08:00:00");
	});

	it("geht mit dem Release - ON DELETE CASCADE", async () => {
		const r = await release(1, "PS4");
		await ruf(`/api/releases/${r}/ohne-besitz`, "POST");
		await env.DB.prepare("DELETE FROM release WHERE id = ?").bind(r).run();
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM ohne_besitz_vermerk").first("n")).toBe(0);
	});
});
