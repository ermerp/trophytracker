import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";

// 16 Tabellen aus Migration 0001 (davon unresolved_scan in 0044 entfernt),
// dazu igdb_candidate aus Migration 0010, die drei Import-Tabellen aus
// Migration 0012, game_event aus 0019, psn_played_title aus 0023, psn_zugang
// aus 0026, die beiden Trophaeentabellen aus 0027, market_offer_verworfen aus
// 0033, preis_alarm aus 0037, psn_purchase_open aus 0040 und
// psn_purchase_hidden aus 0043, disc_hinweis aus 0050 und ohne_besitz_vermerk aus 0051.
const TABELLEN = [
	"app_setting", "digital_entitlement", "disc_hinweis", "ean_mapping", "game", "game_event", "igdb_candidate",
	"market_offer", "market_offer_verworfen", "ohne_besitz_vermerk", "physical_copy", "plan_entry", "play_status", "preis_alarm", "price_snapshot",
	"psn_credentials", "psn_played_title", "psn_purchase_hidden", "psn_purchase_open", "psn_raw_response", "psn_sync_run", "psn_zugang", "release", "review_queue",
	"trophy", "trophy_group", "trophy_progress", "wishlist_import", "wishlist_import_candidate",
	"wishlist_import_line",
];

const VIEWS = [
	"v_abweichungen", "v_backlog_kandidaten", "v_erscheint_bald", "v_kaufkandidaten",
	"v_luecken", "v_ohne_igdb", "v_review_offen",
];

async function namen(typ: "table" | "view"): Promise<string[]> {
	const { results } = await env.DB.prepare(
		"SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE 'sqlite_%' " +
			"AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name <> 'd1_migrations' ORDER BY name",
	)
		.bind(typ)
		.all<{ name: string }>();
	return results.map((r) => r.name);
}

describe("Migration 0001", () => {
	it("legt genau die 29 Tabellen aus der Spezifikation an", async () => {
		expect(await namen("table")).toEqual(TABELLEN);
	});

	it("legt genau die 7 Views aus Abschnitt 11 an", async () => {
		expect(await namen("view")).toEqual(VIEWS);
	});

	it("hat seit Migration 0013 weder Gewichte noch eine Prioritaetsspalte", async () => {
		const { results } = await env.DB.prepare(
			"SELECT key FROM app_setting WHERE key LIKE 'w_%'",
		).all<{ key: string }>();
		expect(results).toEqual([]);

		const spalten = await env.DB.prepare("SELECT name FROM pragma_table_info('plan_entry') ORDER BY cid").all<{ name: string }>();
		expect(spalten.results.map((s) => s.name)).not.toContain("priority");
		expect(spalten.results.map((s) => s.name)).toContain("is_favorite");
	});

	it("legt keine psn_credentials-Zeile an - Abwesenheit heisst 'nicht eingerichtet'", async () => {
		const zeile = await env.DB.prepare("SELECT COUNT(*) AS n FROM psn_credentials").first<{
			n: number;
		}>();
		expect(zeile?.n).toBe(0);
	});

	it("haelt alle Views abfragbar", async () => {
		for (const view of VIEWS) {
			await expect(env.DB.prepare(`SELECT * FROM ${view} LIMIT 1`).all()).resolves.toBeDefined();
		}
	});

	it("verwendet in keiner View SELECT * - sonst wachsen Spalten lautlos mit", async () => {
		const { results } = await env.DB.prepare(
			"SELECT name, sql FROM sqlite_master WHERE type = 'view'",
		).all<{ name: string; sql: string }>();

		for (const view of results) {
			expect(view.sql, `${view.name} nutzt SELECT *`).not.toMatch(/SELECT\s+\*/i);
		}
	});
});

describe("Migration 0014", () => {
	// Die Datenmigration selbst laeuft im Setup auf leerer Tabelle; hier wird
	// ihr UPDATE aus der Datei gelesen und gegen einen Bestand wie den der
	// Produktion (To-Do aus der Triage, ohne Position) noch einmal ausgefuehrt.
	it("gibt offenen To-Do-Eintraegen ohne Position eine, hinter den vorhandenen", async () => {
		const datei = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0014"));
		expect(datei).toBeDefined();
		const update = datei!.queries.find((q) => q.trim().startsWith("UPDATE plan_entry SET position = neu.p"));
		expect(update).toBeDefined();

		await env.DB.batch(["plan_entry", "release", "game"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
		await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (1, 'x', 'x')").run();
		const einfuegen = env.DB.prepare("INSERT INTO plan_entry (id, kind, game_id, origin, status, position) VALUES (?, ?, 1, 'triage', ?, ?)");
		await env.DB.batch([
			einfuegen.bind(10, "todo", "offen", null),
			einfuegen.bind(11, "todo", "offen", 2),
			einfuegen.bind(12, "todo", "offen", null),
			einfuegen.bind(13, "todo", "erledigt", null),
			einfuegen.bind(14, "backlog", "offen", null),
		]);

		await env.DB.prepare(update!).run();

		const { results } = await env.DB.prepare("SELECT id, position FROM plan_entry ORDER BY id").all();
		expect(results).toEqual([
			{ id: 10, position: 3 },
			{ id: 11, position: 2 },
			{ id: 12, position: 4 },
			{ id: 13, position: null },
			{ id: 14, position: null },
		]);
		await env.DB.batch(["plan_entry", "game"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
	});
});

describe("Migration 0015", () => {
	// Dieselbe Probe wie fuer 0014: die drei Statements aus der Datei gegen
	// einen Bestand wie den der Produktion vor der Kopplung (5.5).
	it("gleicht To-Do an am_spielen an und legt Eintraege fuer am_spielen und pausiert nach", async () => {
		const datei = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0015"));
		expect(datei).toBeDefined();
		const statements = datei!.queries.map((q) => q.trim()).filter((q) => /^(UPDATE|INSERT)/.test(q));
		expect(statements).toHaveLength(4);

		await env.DB.batch(["plan_entry", "play_status", "release", "game"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
		await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (1, 'x', 'x')").run();
		const release = env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, 1, 'PS4')");
		const status = env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, ?)");
		const eintrag = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status, position) VALUES (?, ?, 'triage', ?, ?)");
		await env.DB.batch([
			...[1, 2, 3, 4, 5, 6].map((id) => release.bind(id)),
			status.bind(1, "pausiert"), eintrag.bind("todo", 1, "offen", 1), // To-Do, bisher pausiert → am_spielen
			status.bind(2, "am_spielen"), // am_spielen ohne Eintrag → To-Do ans Ende
			status.bind(3, "pausiert"), // pausiert ohne Eintrag → Backlog
			status.bind(4, "pausiert"), eintrag.bind("backlog", 4, "offen", null), // Backlog, bleibt
			status.bind(5, "am_spielen"), eintrag.bind("todo", 5, "erledigt", null), // erledigter Eintrag zaehlt nicht → neuer To-Do
			status.bind(6, "durchgespielt"), eintrag.bind("backlog", 6, "offen", null), // durchgespielt → Eintrag erledigt
		]);

		for (const sql of statements) await env.DB.prepare(sql).run();

		const { results: stati } = await env.DB.prepare("SELECT release_id, status FROM play_status ORDER BY release_id").all();
		expect(stati).toEqual([
			{ release_id: 1, status: "am_spielen" },
			{ release_id: 2, status: "am_spielen" },
			{ release_id: 3, status: "pausiert" },
			{ release_id: 4, status: "pausiert" },
			{ release_id: 5, status: "am_spielen" },
			{ release_id: 6, status: "durchgespielt" },
		]);
		const { results: offen } = await env.DB
			.prepare("SELECT release_id, kind, position FROM plan_entry WHERE status = 'offen' ORDER BY release_id")
			.all();
		expect(offen).toEqual([
			{ release_id: 1, kind: "todo", position: 1 },
			{ release_id: 2, kind: "todo", position: 2 },
			{ release_id: 3, kind: "backlog", position: null },
			{ release_id: 4, kind: "backlog", position: null },
			{ release_id: 5, kind: "todo", position: 3 },
		]);
		expect(await env.DB.prepare("SELECT status, resolved_at IS NOT NULL AS r FROM plan_entry WHERE release_id = 6").first()).toEqual({ status: "erledigt", r: 1 });
		await env.DB.batch(["plan_entry", "play_status", "release", "game"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
	});
});

describe("Migration 0016", () => {
	// Dieselbe Probe: das UPDATE aus der Datei gegen einen Bestand mit
	// gestempelten und ungestempelten Listen.
	it("gibt gestempelten Listen den aktuellen Prozentwert als Referenz, ungestempelte bleiben NULL", async () => {
		const datei = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0016"));
		expect(datei).toBeDefined();
		const update = datei!.queries.find((q) => q.trim().startsWith("UPDATE trophy_progress"));
		expect(update).toBeDefined();

		await env.DB.prepare("DELETE FROM trophy_progress").run();
		const liste = env.DB.prepare(
			"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at, reviewed_at, reviewed_progress_pct) " +
				"VALUES (?, 'trophy', ?, 'PS4', ?, '2026-01-01', ?, ?)",
		);
		await env.DB.batch([
			liste.bind("NPWR1", "gestempelt", 78, "2026-01-02", null),
			liste.bind("NPWR2", "ungestempelt", 45, null, null),
			liste.bind("NPWR3", "schon befuellt", 90, "2026-01-02", 60),
		]);

		const { meta } = await env.DB.prepare(update!).run();
		expect(meta.changes).toBe(1);

		const { results } = await env.DB.prepare(
			"SELECT np_communication_id AS id, reviewed_progress_pct AS pct FROM trophy_progress ORDER BY id",
		).all();
		expect(results).toEqual([
			{ id: "NPWR1", pct: 78 },
			{ id: "NPWR2", pct: null },
			{ id: "NPWR3", pct: 60 },
		]);
		await env.DB.prepare("DELETE FROM trophy_progress").run();
	});
});

describe("Migration 0018", () => {
	// Dieselbe Probe: das UPDATE aus der Datei gegen einen Bestand mit
	// Wuenschen und Kaeufen an Releases mit und ohne Besitz (Abschnitt 5,
	// Erfassen erledigt Absichten - Entscheidung des Nutzers vom 16.09.2026).
	it("erledigt offene Wuensche und Kaeufe an Releases mit Besitz und am Spiel davon, sonst nichts", async () => {
		const datei = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0018"));
		expect(datei).toBeDefined();
		const update = datei!.queries.find((q) => q.trim().startsWith("UPDATE plan_entry"));
		expect(update).toBeDefined();

		const tabellen = ["plan_entry", "physical_copy", "digital_entitlement", "release", "game"];
		await env.DB.batch(tabellen.map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
		await env.DB.batch([1, 2, 3].map((id) => env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, 'x', 'x')").bind(id)));
		const release = env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)");
		const eintrag = env.DB.prepare("INSERT INTO plan_entry (id, kind, release_id, game_id, origin, status) VALUES (?, ?, ?, ?, 'manuell', ?)");
		await env.DB.batch([
			release.bind(1, 1, "PS4"), release.bind(2, 1, "PS5"), release.bind(3, 2, "PS4"), release.bind(4, 3, "PS4"),
			env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (1)"),
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (4, 'kauf')"),
			eintrag.bind(1, "wunsch", 1, null, "offen"), // Disc am Release → erledigt (Anno 117)
			eintrag.bind(2, "wunsch", 2, null, "offen"), // anderes Release desselben Spiels, kein Besitz → bleibt
			eintrag.bind(3, "wunsch", null, 1, "offen"), // am Spiel, dessen PS4 im Regal steht → erledigt
			eintrag.bind(4, "kauf", 4, null, "offen"), // digital erworben → erledigt
			eintrag.bind(5, "wunsch", 3, null, "offen"), // kein Besitz → bleibt
			eintrag.bind(6, "todo", 1, null, "offen"), // To-Do ist keine Kauf-Absicht → bleibt
			eintrag.bind(7, "wunsch", 1, null, "verworfen"), // nicht offen → bleibt verworfen
		]);

		const { meta } = await env.DB.prepare(update!).run();
		expect(meta.changes).toBe(3);
		const { results } = await env.DB.prepare("SELECT id, status, resolved_at IS NOT NULL AS r FROM plan_entry ORDER BY id").all();
		expect(results).toEqual([
			{ id: 1, status: "erledigt", r: 1 },
			{ id: 2, status: "offen", r: 0 },
			{ id: 3, status: "erledigt", r: 1 },
			{ id: 4, status: "erledigt", r: 1 },
			{ id: 5, status: "offen", r: 0 },
			{ id: 6, status: "offen", r: 0 },
			{ id: 7, status: "verworfen", r: 0 },
		]);
		await env.DB.batch(tabellen.map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
	});
});

describe("Migration 0045", () => {
	// Nachtrag 20j-b: Nur die Stempel ohne Id aus der Minute des Laufs mit dem
	// Fehler (27.11.2026, 22:20 UTC) fallen - kein anderer.
	it("setzt nur die Concept-Stempel vom 27.11.2026 22:20 ohne Id zurueck", async () => {
		const datei = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0045"));
		expect(datei).toBeDefined();
		const update = datei!.queries.find((q) => q.trim().startsWith("UPDATE game"));
		expect(update).toBeDefined();

		await env.DB.batch(["plan_entry", "release", "game"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
		const spiel = env.DB.prepare("INSERT INTO game (id, title, sort_title, store_concept_id, store_concept_am) VALUES (?, 'x', 'x', ?, ?)");
		await env.DB.batch([
			spiel.bind(1, null, "2026-11-27 22:20:13"), // aus dem Lauf, ohne Id → zurueck
			spiel.bind(2, "235227", "2026-11-27 22:20:13"), // aus dem Lauf, mit Id → bleibt
			spiel.bind(3, null, "2026-10-03 04:40:01"), // ein frueherer Lauf → bleibt
			spiel.bind(4, null, "2026-11-27 22:21:00"), // eine Minute spaeter → bleibt
			spiel.bind(5, null, null), // nie gefragt → bleibt
		]);

		const { meta } = await env.DB.prepare(update!).run();
		expect(meta.changes).toBe(1);
		const { results } = await env.DB.prepare("SELECT id, store_concept_id AS c, store_concept_am AS am FROM game ORDER BY id").all();
		expect(results).toEqual([
			{ id: 1, c: null, am: null },
			{ id: 2, c: "235227", am: "2026-11-27 22:20:13" },
			{ id: 3, c: null, am: "2026-10-03 04:40:01" },
			{ id: 4, c: null, am: "2026-11-27 22:21:00" },
			{ id: 5, c: null, am: null },
		]);
		await env.DB.prepare("DELETE FROM game").run();
	});
});

describe("Migration 0055", () => {
	const spalten = "id, release_id, kanal, art, reihe, preis_cents, vorher_cents, ebay_item_id, erstellt_am, aktualisiert_am, quittiert_am, entfallen_am, fassung_name";
	const schema = async () =>
		(
			await env.DB.prepare("SELECT type, name, sql FROM sqlite_master WHERE tbl_name = 'preis_alarm' AND name NOT LIKE 'sqlite_%' ORDER BY name").all<{
				type: string;
				name: string;
				sql: string;
			}>()
		).results;

	// Die Tabelle wird auf den Stand von 0037 und 0046 zurueckgebaut, gefuellt
	// und dann mit den Anweisungen der Datei migriert.
	it("baut preis_alarm mit der Art 'median' neu auf und behaelt jede Zeile", async () => {
		const queries = (nr: string) => env.TEST_MIGRATIONS.find((m) => m.name.startsWith(nr))!.queries;
		const nachher = await schema();
		const alt = [
			...queries("0037").filter((q) => /preis_alarm/.test(q) && !/ALTER TABLE release/.test(q)),
			...queries("0046").filter((q) => /ALTER TABLE preis_alarm/.test(q)),
		];
		expect(alt).toHaveLength(4);

		await env.DB.batch(["plan_entry", "release", "game"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
		await env.DB.batch([env.DB.prepare("DROP TABLE preis_alarm"), ...alt.map((q) => env.DB.prepare(q))]);
		await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (1, 'x', 'x')").run();
		await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (1, 1, 'PS4'), (2, 1, 'PS5')").run();
		const zeile = env.DB.prepare(`INSERT INTO preis_alarm (${spalten}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
		const [a, b, c] = ["2026-11-03 18:00:00", "2026-11-04 18:00:00", "2026-11-05 18:00:00"];
		await env.DB.batch([
			zeile.bind(3, 1, "gebraucht", "tief", "markt", 800, 1000, "111", a, b, c, null, null), // quittiert
			zeile.bind(7, 1, "gebraucht", "grenze", "haendler", 900, 1000, "222", a, b, null, c, null), // entfallen
			zeile.bind(8, 1, "gebraucht", "tief", "markt", 700, 800, null, b, c, null, null, null), // offen
			zeile.bind(12, 2, "store", "tief", "store", 5939, 7999, null, a, a, null, null, "Deluxe"), // offen, hoehere Fassung
		]);
		const lies = async () => (await env.DB.prepare(`SELECT ${spalten} FROM preis_alarm ORDER BY id`).all()).results;
		const vorher = await lies();
		expect(vorher).toHaveLength(4);
		const median = () => zeile.bind(20, 2, "gebraucht", "median", "markt", 1699, 2499, null, a, a, null, null, null).run();
		await expect(median()).rejects.toThrow(/CHECK/);

		await env.DB.batch(queries("0055").map((q) => env.DB.prepare(q)));

		expect(await lies()).toEqual(vorher);
		expect(await schema()).toEqual(nachher);
		expect(nachher.map((s) => s.name)).toEqual(["idx_preis_alarm_offen", "idx_preis_alarm_release", "preis_alarm"]);
		await median();
		// Der eindeutige Teilindex haelt: keine zweite offene, eine quittierte schon.
		await expect(zeile.bind(21, 1, "gebraucht", "tief", "markt", 1, 2, null, a, a, null, null, null).run()).rejects.toThrow(/UNIQUE/);
		await zeile.bind(21, 1, "gebraucht", "tief", "markt", 1, 2, null, a, a, c, null, null).run();
		// Und die Loeschweitergabe: Mit dem Release gehen seine Meldungen.
		await env.DB.prepare("DELETE FROM release WHERE id = 1").run();
		expect((await lies()).map((z) => z.id)).toEqual([12, 20]);
		await env.DB.batch(["preis_alarm", "release", "game"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
	});

	it("keine View, kein Trigger und kein Fremdschluessel zeigt auf preis_alarm", async () => {
		const { results } = await env.DB.prepare(
			"SELECT name FROM sqlite_master WHERE sql LIKE '%preis_alarm%' AND tbl_name <> 'preis_alarm'",
		).all();
		expect(results).toEqual([]);
	});
});
