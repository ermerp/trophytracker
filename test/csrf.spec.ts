import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { fakeFetch } from "./psn-fake";

/**
 * Schutz vor fremden Seiten (CSRF): Das Access-Cookie traegt SameSite=none,
 * ein POST von anderswo kommt also angemeldet an.
 */

const EIGEN = "https://example.com";
const FREMD = "https://fremd.example";

/** PSN-Client ohne einen einzigen Weg nach draussen. */
const app = createApp(() => erstellePsnClient(fakeFetch([]).fetch));

async function rufe(methode: string, pfad: string, kopf: Record<string, string>, body?: string): Promise<Response> {
	const ctx = createExecutionContext();
	// Als Bytes: Einen Textkoerper versieht `Request` von sich aus mit text/plain.
	const koerper = body === undefined ? undefined : new TextEncoder().encode(body);
	const antwort = await app.fetch(new Request(`${EIGEN}${pfad}`, { method: methode, headers: kopf, body: koerper }), env, ctx);
	await waitOnExecutionContext(ctx);
	return antwort;
}

const anzahl = async (tabelle: string) =>
	(await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabelle}`).first<{ n: number }>())?.n;

const DISC = JSON.stringify({ releaseId: 1 });

beforeEach(async () => {
	await env.DB.batch(
		["game_event", "physical_copy", "psn_raw_response", "psn_sync_run", "psn_credentials", "release", "game"].map((t) =>
			env.DB.prepare(`DELETE FROM ${t}`),
		),
	);
	await env.DB.batch([
		env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (1, 'Spiel 1', 'spiel 1')"),
		env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (1, 1, 'PS4')"),
	]);
});

describe("Anfragen fremder Seiten", () => {
	it("weist einen text/plain-Koerper mit gueltigem JSON ab und schreibt nichts", async () => {
		const antwort = await rufe("POST", "/api/physical-copies", { origin: FREMD, "content-type": "text/plain" }, DISC);
		expect(antwort.status).toBe(403);
		expect(await anzahl("physical_copy")).toBe(0);
		expect(await anzahl("game_event")).toBe(0);
	});

	it("weist einen koerperlosen POST auf den Sync ab, ohne einen Lauf anzulegen", async () => {
		const antwort = await rufe("POST", "/api/sync", { origin: FREMD, "sec-fetch-site": "cross-site" });
		expect(antwort.status).toBe(403);
		expect(await anzahl("psn_sync_run")).toBe(0);
	});

	it("weist Origin \"null\" ab", async () => {
		const antwort = await rufe("POST", "/api/physical-copies", { origin: "null", "content-type": "text/plain" }, DISC);
		expect(antwort.status).toBe(403);
		expect(await anzahl("physical_copy")).toBe(0);
	});

	// Ein Link mit `ping` schickt beim Anklicken einen POST dieses Typs; hono
	// liess ihn bis 4.13.15 durch (GHSA-46wx-v44x-9hh2).
	it("weist den Ping eines fremden Links ab, ohne einen Lauf anzulegen", async () => {
		const kopf = { origin: FREMD, "sec-fetch-site": "cross-site", "content-type": "text/ping" };
		expect((await rufe("POST", "/api/sync", kopf, "PING")).status).toBe(403);
		expect(await anzahl("psn_sync_run")).toBe(0);
	});

	it("laesst ein GET durch", async () => {
		expect((await rufe("GET", "/api/health", { origin: FREMD })).status).toBe(200);
	});
});

describe("Eigene Anfragen", () => {
	// Ohne NPSSO scheitert der Sync mit 502 - er ist aber gelaufen.
	it("laesst den eigenen Ursprung ohne Koerper durch", async () => {
		expect((await rufe("POST", "/api/sync", { origin: EIGEN })).status).toBe(502);
		expect(await anzahl("psn_sync_run")).toBe(1);
	});

	it("laesst same-origin bei abweichendem Origin durch (Vite-Proxy)", async () => {
		const kopf = { origin: "http://localhost:5173", "sec-fetch-site": "same-origin" };
		expect((await rufe("POST", "/api/sync", kopf)).status).toBe(502);
	});

	it("laesst eine Anfrage ohne beide Header durch (curl, Action)", async () => {
		expect((await rufe("POST", "/api/sync", {})).status).toBe(502);
	});

	it("laesst application/json ohne Origin durch", async () => {
		// Mit Sec-Fetch-Site, damit die Ausnahme des Inhaltstyps greift und
		// nicht schon die fuer Anfragen ohne beide Header.
		const kopf = { "sec-fetch-site": "cross-site", "content-type": "application/json" };
		expect((await rufe("POST", "/api/physical-copies", kopf, DISC)).status).toBe(201);
	});
});
