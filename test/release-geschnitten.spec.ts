import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/index";
import { createRepositories } from "../src/db";
import { erstelleEbayClient } from "../src/ebay/client";
import { erstellePsnClient } from "../src/psn/client";
import { fakeFetch } from "./psn-fake";
import { zaehlendeDb } from "./d1-zaehler";

/**
 * Vermerk "geschnitten" am Release (Nachtrag f2f) gegen die lokale D1:
 * Setzen und Zuruecknehmen ueber `releaseAendern` mit `release_geaendert`
 * im selben Batch (8.5), gleicher Wert ohne Ereignis, und an der Route
 * PATCH /api/releases/:id der fehlende Schluessel gegen ausdrueckliches
 * false/null (CLAUDE.md). Erfundene Zeilen.
 */

const app = createApp(
	() => erstellePsnClient(fakeFetch([]).fetch),
	() => ({ konfiguriert: () => false }) as never,
	() => erstelleEbayClient(null),
);
const patch = (id: number, koerper: unknown) =>
	app.request(
		`/api/releases/${id}`,
		{ method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) },
		env,
	);

const wert = async (id: number) =>
	(await env.DB.prepare("SELECT geschnitten FROM release WHERE id = ?").bind(id).first<{ geschnitten: number }>())?.geschnitten;
const ereignisse = async () =>
	(
		await env.DB.prepare(
			"SELECT source, kind, release_id, field, old_value, new_value FROM game_event WHERE field = 'geschnitten' ORDER BY id",
		).all()
	).results;

beforeEach(async () => {
	for (const t of ["game_event", "plan_entry", "release", "game"]) await env.DB.prepare(`DELETE FROM ${t}`).run();
	await env.DB.batch([
		env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (1, 'Erfundenes Spiel', 'erfundenes spiel')"),
		env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (1, 1, 'PS3')"),
	]);
});

describe("releaseAendern: Vermerk geschnitten (f2f)", () => {
	it("steht ohne Zutun auf 0 - kein Vermerk", async () => {
		expect(await wert(1)).toBe(0);
	});

	it("setzt den Vermerk und protokolliert im selben Batch", async () => {
		const z = zaehlendeDb(env.DB);
		const r = await createRepositories(z.db, env.NPSSO_KEY).games.releaseAendern(1, { geschnitten: true });
		expect(r?.geschnitten).toBe(1);
		expect(await wert(1)).toBe(1);
		// Lesen vorher, EIN Batch (Ereignis + UPDATE), Lesen nachher - ein
		// Ereignis nach dem UPDATE als eigener Aufruf waeren vier.
		expect(z.aufrufe()).toBe(3);
		expect(await ereignisse()).toEqual([
			{ source: "nutzer", kind: "release_geaendert", release_id: 1, field: "geschnitten", old_value: "0", new_value: "1" },
		]);
	});

	it("nimmt den Vermerk zurueck und protokolliert alt → neu", async () => {
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		await repos.games.releaseAendern(1, { geschnitten: true });
		const r = await repos.games.releaseAendern(1, { geschnitten: false });
		expect(r?.geschnitten).toBe(0);
		expect(await wert(1)).toBe(0);
		const e = await ereignisse();
		expect(e).toHaveLength(2);
		expect(e[1]).toMatchObject({ old_value: "1", new_value: "0" });
	});

	it("schreibt bei gleichem Wert weder Zeile noch Ereignis", async () => {
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		await repos.games.releaseAendern(1, { geschnitten: true });
		const z = zaehlendeDb(env.DB);
		await createRepositories(z.db, env.NPSSO_KEY).games.releaseAendern(1, { geschnitten: true });
		expect(z.geschrieben()).toBe(0);
		expect(await ereignisse()).toHaveLength(1);
		// Ohne Vermerk ebenso: false auf 0 ist kein Ereignis.
		await env.DB.prepare("DELETE FROM game_event").run();
		await repos.games.releaseAendern(1, { geschnitten: false });
		await repos.games.releaseAendern(1, { geschnitten: false });
		expect(await ereignisse()).toHaveLength(1);
	});

	it("laesst den Vermerk stehen, wenn nur ein anderes Feld geaendert wird", async () => {
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		await repos.games.releaseAendern(1, { geschnitten: true });
		await repos.games.releaseAendern(1, { discFassung: "ja" });
		expect(await wert(1)).toBe(1);
		expect(await ereignisse()).toHaveLength(1);
	});

	/**
	 * Ein Release mit Vermerk ist keine Waise (WAISE): Ein Wunsch, der das
	 * Release angelegt hat, nimmt es beim Entfernen nicht samt Vermerk mit.
	 */
	it("haelt ein Release mit Vermerk beim Aufraeumen nach einem geloeschten Wunsch", async () => {
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		await env.DB.batch([
			env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (2, 1, 'PS4')"),
		]);
		await repos.games.releaseAendern(1, { geschnitten: true });
		expect(await repos.games.waiseAufraeumen(null, 1)).toMatchObject({ releaseGeloescht: false });
		expect(await repos.games.waiseAufraeumen(null, 2)).toMatchObject({ releaseGeloescht: true });
		expect(await wert(1)).toBe(1);
	});
});

describe("PATCH /api/releases/:id mit geschnitten (f2f)", () => {
	it("setzt mit true und nennt den Wert in der Antwort", async () => {
		const a = await patch(1, { geschnitten: true });
		expect(a.status).toBe(200);
		expect(await a.json()).toMatchObject({ id: 1, geschnitten: true });
		expect(await wert(1)).toBe(1);
	});

	it("laesst den Vermerk, wenn der Schluessel fehlt", async () => {
		await patch(1, { geschnitten: true });
		const a = await patch(1, { preisGrenzeCents: 1500 });
		expect(a.status).toBe(200);
		expect(await a.json()).toMatchObject({ geschnitten: true, preisGrenzeCents: 1500 });
		expect(await wert(1)).toBe(1);
		expect(await ereignisse()).toHaveLength(1);
	});

	it("nimmt den Vermerk mit ausdruecklichem false zurueck", async () => {
		await patch(1, { geschnitten: true });
		const a = await patch(1, { geschnitten: false });
		expect(await a.json()).toMatchObject({ geschnitten: false });
		expect(await wert(1)).toBe(0);
	});

	it("nimmt den Vermerk mit ausdruecklichem null zurueck", async () => {
		await patch(1, { geschnitten: true });
		const a = await patch(1, { geschnitten: null });
		expect(a.status).toBe(200);
		expect(await wert(1)).toBe(0);
	});

	it("weist andere Werte ab und aendert nichts", async () => {
		for (const w of [1, 0, "ja", "true"]) {
			const a = await patch(1, { geschnitten: w });
			expect(a.status, String(w)).toBe(400);
		}
		expect(await wert(1)).toBe(0);
		expect(await ereignisse()).toHaveLength(0);
	});

	it("traegt den Vermerk im Spieldetail und in der Wunschliste", async () => {
		await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('wunsch', 1, 'manuell')").run();
		await patch(1, { geschnitten: true });
		const spiel = (await (await app.request("/api/games/1", {}, env)).json()) as { releases: Array<{ id: number; geschnitten: boolean }> };
		expect(spiel.releases[0]).toMatchObject({ id: 1, geschnitten: true });
		const liste = (await (await app.request("/api/plans?kind=wunsch", {}, env)).json()) as { eintraege: Array<{ geschnitten: boolean }> };
		expect(liste.eintraege[0].geschnitten).toBe(true);
	});
});
