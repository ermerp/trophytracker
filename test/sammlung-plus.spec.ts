import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";

/**
 * Nachtrag f1n: Ein Release, das nur ueber PS Plus da ist und nicht gespielt
 * wurde, zaehlt nicht zur Sammlung (Abschnitt 3) - weder in /api/games
 * (AUSSER_SAMMLUNG_GEJOINT) noch im Dashboard (AUSSER_SAMMLUNG). "Gespielt"
 * heisst Spielzeit ueber 0 oder eine Trophaeenliste. Und wer Spielzeit hat,
 * ist kein Backlog-Kandidat (5.4).
 *
 * Jeder Fall prueft genau eine Regel: Das Release traegt ausser der
 * Plus-Berechtigung nur das eine Merkmal, um das es geht, und keinen Wunsch -
 * sonst erledigte die Wunsch-Regel aus Stufe 10 den Fall mit.
 *
 * Erfundene Zeilen, nie echte PSN-Daten (CLAUDE.md).
 */

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const B = "https://example.com";

async function leeren() {
	await env.DB.batch(
		[
			"psn_played_title", "plan_entry", "play_status", "physical_copy", "digital_entitlement",
			"trophy_progress", "release", "game",
		].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
	);
}

/** Spiel mit einem Release derselben Id. */
async function release(id: number, plattform = "PS5") {
	await env.DB.batch([
		env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)").bind(id, `Spiel ${id}`, `spiel ${id}`),
		env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)").bind(id, id, plattform),
	]);
}

async function berechtigung(releaseId: number, quelle: "plus" | "kauf") {
	await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, ?)").bind(releaseId, quelle).run();
}

async function spielzeit(releaseId: number, sekunden: number | null) {
	await env.DB.prepare(
		"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) " +
			"VALUES (?, 'x', 'PS5', ?, ?, '2026-12-01')",
	)
		.bind(`PPSA${String(releaseId).padStart(5, "0")}_00`, sekunden, releaseId)
		.run();
}

async function liste(releaseId: number, prozent = 0) {
	await env.DB.prepare(
		"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, " +
			"defined_bronze, earned_bronze, defined_silver, earned_silver, defined_gold, earned_gold, " +
			"defined_platinum, earned_platinum, progress_pct, synced_at, release_id) " +
			"VALUES (?, 'trophy2', 'x', 'PS5', 10, 0, 2, 0, 1, 0, 1, 0, ?, '2026-12-01', ?)",
	)
		.bind(`NPWR${releaseId}`, prozent, releaseId)
		.run();
}

/** Zaehlt die Sammlung auf beiden Wegen - laufen sie auseinander, faellt der Test. */
async function inSammlung(): Promise<{ spiele: number; releases: number; spieleDashboard: number; releasesDashboard: number }> {
	const antwort = (await (await SELF.fetch(`${B}/api/games?limit=100`)).json()) as {
		gesamt: number;
		spiele: { releases: unknown[] }[];
	};
	const k = await repos().stats.kennzahlen();
	return {
		spiele: antwort.gesamt,
		releases: antwort.spiele.reduce((n, s) => n + s.releases.length, 0),
		spieleDashboard: k.spiele,
		releasesDashboard: k.releases,
	};
}

const LEER = { spiele: 0, releases: 0, spieleDashboard: 0, releasesDashboard: 0 };
const EINES = { spiele: 1, releases: 1, spieleDashboard: 1, releasesDashboard: 1 };

beforeEach(leeren);

describe("Sammlung ohne ungespielte PS-Plus-Releases (Nachtrag f1n)", () => {
	it("blendet ein Release aus, das nur ueber PS Plus da ist und nie gespielt wurde", async () => {
		await release(1);
		await berechtigung(1, "plus");

		expect(await inSammlung()).toEqual(LEER);
	});

	it("zaehlt ein Plus-Release mit Spielzeit", async () => {
		await release(1);
		await berechtigung(1, "plus");
		await spielzeit(1, 600);

		expect(await inSammlung()).toEqual(EINES);
	});

	it("zaehlt eine Spielzeit von 0 nicht als gespielt", async () => {
		await release(1);
		await berechtigung(1, "plus");
		await spielzeit(1, 0);

		expect(await inSammlung()).toEqual(LEER);
	});

	it("zaehlt ein Plus-Release mit Trophaeenliste, auch bei 0 %", async () => {
		await release(1, "PS4");
		await berechtigung(1, "plus");
		await liste(1, 0);

		expect(await inSammlung()).toEqual(EINES);
	});

	it("zaehlt ein Plus-Release mit Disc", async () => {
		await release(1, "PS4");
		await berechtigung(1, "plus");
		await env.DB.prepare("INSERT INTO physical_copy (release_id, condition) VALUES (1, 'gut')").run();

		expect(await inSammlung()).toEqual(EINES);
	});

	it("zaehlt ein Plus-Release, das auch gekauft ist", async () => {
		await release(1);
		await berechtigung(1, "plus");
		await berechtigung(1, "kauf");

		expect(await inSammlung()).toEqual(EINES);
	});

	it("laesst ein Release mit Kauf in der Sammlung, auch ungespielt", async () => {
		await release(1);
		await berechtigung(1, "kauf");

		expect(await inSammlung()).toEqual(EINES);
	});

	it("nimmt das ungespielte Plus-Release auch aus der Release-Liste eines Spiels", async () => {
		await release(1, "PS4");
		await env.DB.prepare("INSERT INTO physical_copy (release_id, condition) VALUES (1, 'gut')").run();
		await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (2, 1, 'PS5')").run();
		await berechtigung(2, "plus");

		expect(await inSammlung()).toEqual({ spiele: 1, releases: 1, spieleDashboard: 1, releasesDashboard: 1 });
	});
});

/**
 * Nachtrag f1p (Entscheidung des Nutzers vom 07.12.2026): Ein leerer Release
 * gehoert nicht zur Sammlung - ohne Disc, Berechtigung, Liste, Spielzeit,
 * Bewertung und offenen Eintrag. Jeder Fall nimmt genau EIN Merkmal dazu,
 * das ihn haelt; der Release hat sonst nichts, auch keine Berechtigung (dann
 * griffe die Plus-Regel).
 */
describe("Sammlung ohne leere Releases (Nachtrag f1p)", () => {
	beforeEach(leeren);

	it("nimmt einen leeren Release heraus", async () => {
		await release(1);
		expect(await inSammlung()).toEqual(LEER);
	});

	// Der Befund vom 07.12.2026: ein `ja` von IGDB hielt zwei leere Releases.
	it("nimmt ihn auch mit einer Disc-Fassung 'ja' von IGDB heraus", async () => {
		await release(1);
		await env.DB.prepare("UPDATE release SET physical_release_status = 'ja', physical_source = 'igdb' WHERE id = 1").run();
		expect(await inSammlung()).toEqual(LEER);
	});

	it("nimmt ihn auch mit einem erledigten Eintrag heraus - nur ein offener haelt", async () => {
		await release(1);
		await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status) VALUES ('backlog', 1, 'erledigt')").run();
		expect(await inSammlung()).toEqual(LEER);
	});

	it.each(["backlog", "todo", "kauf"])("haelt ihn mit offenem Eintrag '%s'", async (art) => {
		await release(1);
		await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status) VALUES (?, 1, 'offen')").bind(art).run();
		expect(await inSammlung()).toEqual(EINES);
	});

	it("haelt ihn mit eigener Bewertung", async () => {
		await release(1);
		await env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (1, 'abgebrochen')").run();
		expect(await inSammlung()).toEqual(EINES);
	});

	it("haelt ihn mit Spielzeit", async () => {
		await release(1);
		await spielzeit(1, 600);
		expect(await inSammlung()).toEqual(EINES);
	});

	it("haelt ihn nicht mit leerer Spielzeit (nie gemeldet)", async () => {
		await release(1);
		await spielzeit(1, null);
		expect(await inSammlung()).toEqual(LEER);
	});
});

describe("Backlog-Kandidaten mit Spielzeit (Nachtrag f1n)", () => {
	const kandidaten = async () =>
		((await (await SELF.fetch(`${B}/api/backlog-candidates`)).json()) as { anzahl: number }).anzahl;

	it("nimmt einen Kandidaten mit Spielzeit heraus", async () => {
		// Disc statt Plus: So greift die Sammlungsregel nicht, nur die Spielzeit.
		await release(1, "PS4");
		await env.DB.prepare("INSERT INTO physical_copy (release_id, condition) VALUES (1, 'gut')").run();
		expect(await kandidaten()).toBe(1);

		await spielzeit(1, 600);
		expect(await kandidaten()).toBe(0);
	});

	it("nimmt einen Kandidaten mit Trophaeenliste bei 0 % heraus", async () => {
		// "Gespielt" hat eine Definition (Entscheidung vom 07.12.2026): Die
		// View schliesst nur Fortschritt ueber 0 aus, die Liste bei 0 % erst
		// NICHT_GESPIELT. Disc statt Plus, damit die Sammlungsregel nicht greift.
		await release(1, "PS4");
		await env.DB.prepare("INSERT INTO physical_copy (release_id, condition) VALUES (1, 'gut')").run();
		expect(await kandidaten()).toBe(1);

		await liste(1, 0);
		expect(await kandidaten()).toBe(0);
	});

	it("laesst einen Kandidaten mit leerer Spielzeit stehen", async () => {
		await release(1, "PS4");
		await env.DB.prepare("INSERT INTO physical_copy (release_id, condition) VALUES (1, 'gut')").run();
		await spielzeit(1, null);

		expect(await kandidaten()).toBe(1);
	});
});
