import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";

/** Leert alle Datentabellen, damit jeder Test von einem bekannten Stand startet. */
async function leeren() {
	await env.DB.batch(
		[
			"plan_entry", "review_queue", "play_status", "trophy_progress",
			"physical_copy", "digital_entitlement", "market_offer", "release", "game",
		].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
	);
}

/** Legt ein Spiel mit genau einem Release an und gibt die release_id zurueck. */
async function spiel(
	id: number,
	titel: string,
	optionen: { physisch?: "ja" | "nein" | "unbekannt"; igdb?: number | null } = {},
): Promise<number> {
	await env.DB.prepare(
		"INSERT INTO game (id, title, sort_title, igdb_id) VALUES (?, ?, ?, ?)",
	)
		.bind(id, titel, titel.toLowerCase(), optionen.igdb ?? null)
		.run();
	await env.DB.prepare(
		"INSERT INTO release (id, game_id, platform, physical_release_status) VALUES (?, ?, 'PS4', ?)",
	)
		.bind(id, id, optionen.physisch ?? "unbekannt")
		.run();
	return id;
}

async function trophaeen(releaseId: number, pct: number, platin = false) {
	await env.DB.prepare(
		"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, " +
			"progress_pct, defined_platinum, earned_platinum, synced_at, release_id) " +
			"VALUES (?, 'trophy', 'x', 'PS4', ?, ?, ?, '2026-01-01', ?)",
	)
		.bind(`NPWR${releaseId}`, pct, platin ? 1 : 0, platin ? 1 : 0, releaseId)
		.run();
}

const zaehle = async (view: string) =>
	(await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${view}`).first<{ n: number }>())?.n ?? -1;

beforeEach(leeren);

describe("v_backlog_kandidaten", () => {
	// Regression zu einem Operator-Vorrang-Fehler in Abschnitt 11 der
	// Spezifikation: Ohne Klammern um das OR band das AND staerker, und die
	// Bedingung wurde als "physical OR (digital AND alles-uebrige)" gelesen.
	// Damit galt jedes Release mit einer Disc als Kandidat.
	it("zaehlt ein unangetastetes Spiel im Besitz", async () => {
		const r = await spiel(1, "Sekiro");
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(r).run();

		expect(await zaehle("v_backlog_kandidaten")).toBe(1);
	});

	it("schliesst ein durchgespieltes Spiel im Regal aus", async () => {
		const r = await spiel(1, "Bloodborne");
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(r).run();
		await trophaeen(r, 100, true);
		await env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, 'komplettiert')")
			.bind(r)
			.run();

		expect(await zaehle("v_backlog_kandidaten")).toBe(0);
	});

	it("schliesst ein Spiel im Regal aus, das schon auf einer Liste steht", async () => {
		const r = await spiel(1, "Nioh");
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(r).run();
		await env.DB.prepare(
			"INSERT INTO plan_entry (kind, release_id, status) VALUES ('backlog', ?, 'offen')",
		)
			.bind(r)
			.run();

		expect(await zaehle("v_backlog_kandidaten")).toBe(0);
	});

	// Migration 0014 (Stufe 12): "nicht vorgesehen" ist ein verworfener
	// Eintrag; ohne diese Bedingung taeuchte der abgelehnte Kandidat bei
	// jeder Abfrage wieder auf - derselbe Fehler wie einst bei v_kaufkandidaten.
	it("schliesst einen als 'nicht vorgesehen' abgelehnten Kandidaten aus, nicht aber einen erledigten", async () => {
		const r = await spiel(1, "Nioh");
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(r).run();
		await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status) VALUES ('backlog', ?, 'verworfen')").bind(r).run();
		expect(await zaehle("v_backlog_kandidaten")).toBe(0);

		await env.DB.prepare("UPDATE plan_entry SET status = 'erledigt'").run();
		expect(await zaehle("v_backlog_kandidaten")).toBe(1);
	});

	it("liefert Spiel-Id, Cover und Kritikerwertung fuer die Anzeige", async () => {
		const r = await spiel(1, "Sekiro");
		await env.DB.prepare("UPDATE game SET cover_url = 'c.jpg', critic_score = 90 WHERE id = 1").run();
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(r).run();
		expect(await env.DB.prepare("SELECT * FROM v_backlog_kandidaten").first()).toEqual({
			game_id: 1, title: "Sekiro", cover_url: "c.jpg", critic_score: 90, release_id: r, platform: "PS4",
		});
	});

	it("schliesst ein angespieltes Spiel im Regal aus", async () => {
		const r = await spiel(1, "Ghost of Tsushima");
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(r).run();
		await trophaeen(r, 12);

		expect(await zaehle("v_backlog_kandidaten")).toBe(0);
	});

	it("zaehlt auch rein digitalen Besitz", async () => {
		const r = await spiel(1, "Returnal");
		await env.DB.prepare(
			"INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'kauf')",
		)
			.bind(r)
			.run();

		expect(await zaehle("v_backlog_kandidaten")).toBe(1);
	});

	it("zaehlt nichts, was gar nicht im Besitz ist", async () => {
		await spiel(1, "Elden Ring");
		expect(await zaehle("v_backlog_kandidaten")).toBe(0);
	});

	// Nachtrag f1e-b (Entscheidung des Nutzers vom 06.12.2026, Regel "A"):
	// Ein offener Wunsch am selben Release beantwortet die Backlog-Frage.
	describe("offener Wunsch (Nachtrag f1e-b)", () => {
		const plus = (r: number) =>
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'plus')").bind(r).run();
		const wunsch = (r: number, status = "offen") =>
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status) VALUES ('wunsch', ?, ?)").bind(r, status).run();

		it("schliesst einen Kandidaten mit offenem Wunsch am selben Release aus", async () => {
			const r = await spiel(1, "Returnal");
			await plus(r);
			await wunsch(r);
			expect(await zaehle("v_backlog_kandidaten")).toBe(0);
		});

		it("schliesst ihn auch bei echtem Besitz aus - die Regel fragt nicht nach der Quelle", async () => {
			const r = await spiel(1, "Returnal");
			await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(r).run();
			await wunsch(r);
			expect(await zaehle("v_backlog_kandidaten")).toBe(0);
		});

		it("laesst ihn drin, wenn der Wunsch an einem anderen Release desselben Spiels haengt", async () => {
			const r = await spiel(1, "Returnal");
			await plus(r);
			await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (2, 1, 'PS5')").run();
			await wunsch(2);
			expect(await zaehle("v_backlog_kandidaten")).toBe(1);
		});

		it("laesst ihn drin, wenn der Wunsch am Spiel ohne Release haengt", async () => {
			const r = await spiel(1, "Returnal");
			await plus(r);
			await env.DB.prepare("INSERT INTO plan_entry (kind, game_id, status) VALUES ('wunsch', 1, 'offen')").run();
			expect(await zaehle("v_backlog_kandidaten")).toBe(1);
		});

		it("laesst ihn drin, wenn der Wunsch erledigt oder verworfen ist", async () => {
			const r = await spiel(1, "Returnal");
			await plus(r);
			await wunsch(r, "erledigt");
			await wunsch(r, "verworfen");
			expect(await zaehle("v_backlog_kandidaten")).toBe(1);
		});

		it("laesst ihn drin, wenn am Release ein offener Kauf steht, kein Wunsch", async () => {
			const r = await spiel(1, "Returnal");
			await plus(r);
			await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status) VALUES ('kauf', ?, 'offen')").bind(r).run();
			expect(await zaehle("v_backlog_kandidaten")).toBe(1);
		});
	});
});

describe("v_luecken", () => {
	it("zeigt digital gespielte Titel, deren Disc existiert", async () => {
		const r = await spiel(1, "Persona 5", { physisch: "ja" });
		await trophaeen(r, 40);

		const zeile = await env.DB.prepare("SELECT title, hat_platin FROM v_luecken").first();
		expect(zeile).toMatchObject({ title: "Persona 5", hat_platin: 0 });
	});

	it("liefert 'unbekannt' als moegliche Luecke mit disc_fassung, 'nein' nie (Migration 0017)", async () => {
		// Fehlende Daten duerfen nie als "gibt es nicht" gelten - die View
		// nennt sie mit ihrer Fassung, die Ansicht trennt sie von den
		// belegten (Entscheidung des Nutzers vom 16.09.2026). Ein 'nein' ist
		// das Urteil des Nutzers und bleibt draussen.
		const r = await spiel(1, "Nier", { physisch: "unbekannt" });
		await trophaeen(r, 40);
		const n = await spiel(2, "Nur digital", { physisch: "nein" });
		await trophaeen(n, 40);

		const { results } = await env.DB.prepare("SELECT title, disc_fassung, game_id, cover_url FROM v_luecken").all();
		expect(results).toEqual([{ title: "Nier", disc_fassung: "unbekannt", game_id: 1, cover_url: null }]);
	});

	it("kennzeichnet eine verworfene Luecke, statt sie zu verstecken (5.3)", async () => {
		const r = await spiel(1, "Persona 5", { physisch: "ja" });
		await trophaeen(r, 40);
		await env.DB.prepare(
			"INSERT INTO plan_entry (kind, release_id, origin, status, resolved_at) VALUES ('kauf', ?, 'luecke', 'verworfen', '2026-09-16')",
		)
			.bind(r)
			.run();

		expect(await env.DB.prepare("SELECT title, verworfen FROM v_luecken").first()).toEqual({ title: "Persona 5", verworfen: 1 });
		// Kaufkandidat ist sie nicht mehr - vorher liess ein verworfener
		// Eintrag den Kandidaten wieder auftauchen.
		expect(await zaehle("v_kaufkandidaten")).toBe(0);
	});

	it("nennt als Kaufkandidat nur belegte Luecken, keine unbekannten", async () => {
		const ja = await spiel(1, "Belegt", { physisch: "ja" });
		await trophaeen(ja, 40);
		const u = await spiel(2, "Unbekannt", { physisch: "unbekannt" });
		await trophaeen(u, 40);

		const { results } = await env.DB.prepare("SELECT quelle, title FROM v_kaufkandidaten").all();
		expect(results).toEqual([{ quelle: "luecke", title: "Belegt" }]);
	});

	it("zeigt nichts, wenn die Disc bereits im Regal steht", async () => {
		const r = await spiel(1, "Demon's Souls", { physisch: "ja" });
		await trophaeen(r, 40);
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(r).run();

		expect(await zaehle("v_luecken")).toBe(0);
	});
});

describe("v_kaufkandidaten und v_erscheint_bald (Stufe 15, Migration 0018)", () => {
	const wunsch = (ziel: { release?: number; game?: number }, status = "offen") =>
		env.DB.prepare("INSERT INTO plan_entry (kind, release_id, game_id, origin, status) VALUES ('wunsch', ?, ?, 'manuell', ?) RETURNING id")
			.bind(ziel.release ?? null, ziel.game ?? null, status)
			.first<{ id: number }>();
	const kauf = (ziel: { release?: number; game?: number }, status = "offen") =>
		env.DB.prepare("INSERT INTO plan_entry (kind, release_id, game_id, origin, status) VALUES ('kauf', ?, ?, 'wunsch', ?)")
			.bind(ziel.release ?? null, ziel.game ?? null, status)
			.run();
	const kandidaten = async () =>
		(await env.DB.prepare("SELECT quelle, plan_id, release_id, game_id, title, platform, is_favorite FROM v_kaufkandidaten ORDER BY quelle, title").all()).results;

	it("nennt offene Wuensche mit Ziel, Cover und Favorit - ohne die, die schon kopiert oder verworfen sind", async () => {
		const r1 = await spiel(1, "Astro Bot");
		const r2 = await spiel(2, "Bloodborne");
		const r3 = await spiel(3, "Celeste");
		await spiel(4, "Doom");
		const w1 = await wunsch({ release: r1 });
		await wunsch({ release: r2 });
		await kauf({ release: r2 }); // Kopie liegt schon auf der Kaufliste
		await wunsch({ release: r3 });
		await kauf({ release: r3 }, "verworfen"); // dort verworfen: kein Kandidat mehr
		const w4 = await wunsch({ game: 4 }); // am Spiel, ohne Release
		await wunsch({ release: r1 }, "erledigt"); // erledigte zaehlen nicht

		expect(await kandidaten()).toEqual([
			{ quelle: "wunsch", plan_id: w1!.id, release_id: r1, game_id: 1, title: "Astro Bot", platform: "PS4", is_favorite: 0 },
			{ quelle: "wunsch", plan_id: w4!.id, release_id: null, game_id: 4, title: "Doom", platform: null, is_favorite: 0 },
		]);

		// Ein Kaufeintrag am Spiel nimmt den Wunsch am Spiel heraus.
		await kauf({ game: 4 });
		expect((await kandidaten()).map((k) => k.title)).toEqual(["Astro Bot"]);
	});

	it("blendet Angekuendigte aus und rechnet ein verstrichenes Datum als erschienen (8.4)", async () => {
		await env.DB.prepare("INSERT INTO game (id, title, sort_title, release_status, release_date) VALUES (1, 'Bald', 'bald', 'angekuendigt', '2099-01-01')").run();
		await env.DB.prepare("INSERT INTO game (id, title, sort_title, release_status, release_date) VALUES (2, 'Ohne Datum', 'ohne datum', 'angekuendigt', NULL)").run();
		await env.DB.prepare("INSERT INTO game (id, title, sort_title, release_status, release_date) VALUES (3, 'Verstrichen', 'verstrichen', 'angekuendigt', '2020-01-01')").run();
		await env.DB.prepare("INSERT INTO game (id, title, sort_title, release_status, release_date) VALUES (4, 'Erschienen', 'erschienen', 'erschienen', '2020-01-01')").run();
		for (const game of [1, 2, 3, 4]) await wunsch({ game });

		expect((await kandidaten()).map((k) => k.title)).toEqual(["Erschienen", "Verstrichen"]);

		const { results } = await env.DB.prepare("SELECT game_id, title, release_date, kind, is_favorite FROM v_erscheint_bald").all();
		expect(results).toEqual([
			{ game_id: 1, title: "Bald", release_date: "2099-01-01", kind: "wunsch", is_favorite: 0 },
			{ game_id: 2, title: "Ohne Datum", release_date: null, kind: "wunsch", is_favorite: 0 },
		]);
	});

	it("v_erscheint_bald nennt Release und Plattform eines Wunsches am Release, nur offene", async () => {
		const r = await spiel(1, "Bald");
		await env.DB.prepare("UPDATE game SET release_status = 'angekuendigt', release_date = '2099-06-01' WHERE id = 1").run();
		await wunsch({ release: r });
		await wunsch({ release: r }, "verworfen");
		const { results } = await env.DB.prepare("SELECT release_id, platform, plan_id IS NOT NULL AS mit_plan FROM v_erscheint_bald").all();
		expect(results).toEqual([{ release_id: r, platform: "PS4", mit_plan: 1 }]);
	});

	it("nennt eine Luecke mit Cover und Wertung des Spiels", async () => {
		const r = await spiel(1, "Persona 5", { physisch: "ja" });
		await env.DB.prepare("UPDATE game SET cover_url = 'p5.jpg', critic_score = 93 WHERE id = 1").run();
		await trophaeen(r, 40);
		const { results } = await env.DB.prepare("SELECT quelle, plan_id, game_id, cover_url, critic_score FROM v_kaufkandidaten").all();
		expect(results).toEqual([{ quelle: "luecke", plan_id: null, game_id: 1, cover_url: "p5.jpg", critic_score: 93 }]);
	});
});

describe("v_abweichungen", () => {
	it("meldet 'durchgespielt' bei sehr geringem Trophaeenfortschritt", async () => {
		const r = await spiel(1, "Yakuza");
		await trophaeen(r, 5);
		await env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, 'durchgespielt')")
			.bind(r)
			.run();

		expect(await zaehle("v_abweichungen")).toBe(1);
		// Seit Migration 0006 mit Ids, damit die Oberflaeche verlinken kann.
		expect(await env.DB.prepare("SELECT game_id, release_id FROM v_abweichungen").first()).toEqual({
			game_id: r,
			release_id: r,
		});
	});

	it("meldet 'nicht_gespielt' trotz Fortschritt", async () => {
		const r = await spiel(1, "Horizon");
		await trophaeen(r, 30);
		await env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, 'nicht_gespielt')")
			.bind(r)
			.run();

		expect(await zaehle("v_abweichungen")).toBe(1);
	});

	it("meldet nichts bei stimmigem Stand", async () => {
		const r = await spiel(1, "God of War");
		await trophaeen(r, 100, true);
		await env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, 'komplettiert')")
			.bind(r)
			.run();

		expect(await zaehle("v_abweichungen")).toBe(0);
	});
});

describe("v_ohne_igdb", () => {
	it("sammelt Spiele ohne IGDB-Zuordnung und Freitext-Eintraege, mit Zustand (Migration 0012)", async () => {
		await spiel(1, "Unbekanntes Spiel", { igdb: null });
		await spiel(2, "Bekanntes Spiel", { igdb: 4711 });
		await spiel(3, "Zur Pruefung", { igdb: null });
		await spiel(4, "Abgelehnt", { igdb: null });
		await env.DB.prepare("UPDATE game SET igdb_checked_at = '2026-09-01' WHERE id IN (3, 4)").run();
		await env.DB.prepare("UPDATE game SET igdb_declined_at = '2026-09-02' WHERE id = 4").run();
		await env.DB.prepare(
			"INSERT INTO plan_entry (kind, title_raw, status) VALUES ('wunsch', 'Nur Text', 'offen')",
		).run();

		const { results } = await env.DB.prepare(
			"SELECT quelle, title, zustand FROM v_ohne_igdb ORDER BY quelle, ref_id",
		).all<{ quelle: string; title: string; zustand: string }>();

		expect(results).toEqual([
			{ quelle: "plan_wunsch", title: "Nur Text", zustand: "freitext" },
			{ quelle: "spiel", title: "Unbekanntes Spiel", zustand: "nicht_gesucht" },
			{ quelle: "spiel", title: "Zur Pruefung", zustand: "zur_pruefung" },
			{ quelle: "spiel", title: "Abgelehnt", zustand: "abgelehnt" },
		]);
	});
});

describe("v_review_offen", () => {
	it("liefert seit Migration 0007 game_id, Bild und Trophaeenverteilung", async () => {
		const r = await spiel(1, "Bloodborne");
		await trophaeen(r, 100, true);
		await env.DB.prepare("INSERT INTO review_queue (release_id, reason) VALUES (?, 'erstimport')").bind(r).run();

		const z = await env.DB.prepare(
			"SELECT game_id, release_id, reason, defined_platinum, earned_platinum, hat_platin FROM v_review_offen",
		).first();
		expect(z).toEqual({
			game_id: r,
			release_id: r,
			reason: "erstimport",
			defined_platinum: 1,
			earned_platinum: 1,
			hat_platin: 1,
		});
	});

	it("sortiert erstimport nach Fortschritt absteigend", async () => {
		const a = await spiel(1, "Niedrig");
		const b = await spiel(2, "Hoch");
		await trophaeen(a, 10);
		await trophaeen(b, 90);
		await env.DB.batch([
			env.DB.prepare("INSERT INTO review_queue (release_id, reason) VALUES (?, 'erstimport')").bind(a),
			env.DB.prepare("INSERT INTO review_queue (release_id, reason) VALUES (?, 'erstimport')").bind(b),
		]);
		const { results } = await env.DB.prepare("SELECT title FROM v_review_offen").all();
		expect(results.map((x: any) => x.title)).toEqual(["Hoch", "Niedrig"]);
	});
});
