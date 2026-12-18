import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { createRepositories } from "../src/db";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { fakeIgdb } from "./igdb-fake";
import { fakeFetch } from "./psn-fake";

/**
 * Plattform umstellen per Umzug (Nachtrag f1z, Abschnitt 7.2). Alle Spiele,
 * Titel und Kennungen sind erfunden.
 */

const B = "https://example.com";
const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const app = () =>
	createApp(
		() => erstellePsnClient(fakeFetch([]).fetch),
		() => fakeIgdb([[]], { zugang: null }).client,
	);

async function ruf(pfad: string, koerper: unknown) {
	const antwort = await app().request(
		`${B}${pfad}`,
		{ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) },
		env,
	);
	return { status: antwort.status, json: (await antwort.json()) as any };
}

const TABELLEN = [
	"game_event",
	"ohne_besitz_vermerk",
	"review_queue",
	"plan_entry",
	"play_status",
	"physical_copy",
	"digital_entitlement",
	"psn_played_title",
	"price_snapshot",
	"trophy_progress",
	"release",
	"game",
];

beforeEach(async () => {
	await env.DB.batch(TABELLEN.map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
});

const SPIEL = 1;
const ALT = 10;

/**
 * Ein Spiel mit einem PS4-Release, das eine geteilte Liste traegt, Status
 * durchgespielt, ein erledigter To-Do- und ein offener Backlog-Eintrag gibt es
 * nicht zugleich - hier ein offener To-Do-Eintrag an Position 3, ein offener
 * Wunsch, ein Kauf von Hand, eine PS4-Spielzeit und ein Preis.
 */
async function bestand(plattformen = "PS3,PSVITA,PS4") {
	await env.DB.batch([
		env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, 'Erfundener Wolf HD', 'erfundener wolf hd')").bind(SPIEL),
		env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, 'PS4')").bind(ALT, SPIEL),
		env.DB.prepare(
			"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at, release_id) " +
				"VALUES ('NPWR90001_00', 'trophy', 'ERFUNDENER WOLF HD', ?, 100, '2026-12-01', ?)",
		).bind(plattformen, ALT),
		env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, 'komplettiert')").bind(ALT),
		env.DB.prepare("INSERT INTO plan_entry (id, kind, release_id, origin, position) VALUES (100, 'todo', ?, 'manuell', 3)").bind(ALT),
		env.DB.prepare("INSERT INTO plan_entry (id, kind, release_id, origin, status) VALUES (101, 'backlog', ?, 'manuell', 'erledigt')").bind(ALT),
		env.DB.prepare("INSERT INTO plan_entry (id, kind, release_id, origin) VALUES (102, 'wunsch', ?, 'manuell')").bind(ALT),
		env.DB.prepare("INSERT INTO review_queue (release_id, reason) VALUES (?, 'neue_trophaeen')").bind(ALT),
		env.DB.prepare("INSERT INTO digital_entitlement (id, release_id, source, herkunft) VALUES (200, ?, 'kauf', 'nutzer')").bind(ALT),
		// Von PSN erkannt: bleibt am alten Release (Entscheidung vom 10.12.2026).
		env.DB.prepare("INSERT INTO digital_entitlement (id, release_id, source, herkunft) VALUES (202, ?, 'plus', 'psn')").bind(ALT),
		env.DB.prepare(
			"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) VALUES ('CUSA90001', 'Erfundener Wolf HD', 'PS4', 26640, ?, '2026-12-01')",
		).bind(ALT),
		env.DB.prepare(
			"INSERT INTO price_snapshot (release_id, channel, source, price_cents, captured_at) VALUES (?, 'gebraucht', 'ebay', 1500, '2026-12-01')",
		).bind(ALT),
	]);
}

/** Wo die Zeilen haengen - je Tabelle die release_id(s). */
async function stand() {
	const r = await env.DB.prepare(
		"SELECT (SELECT release_id FROM trophy_progress) AS liste, (SELECT release_id FROM play_status) AS status, " +
			"(SELECT release_id FROM plan_entry WHERE id = 100) AS todo, (SELECT position FROM plan_entry WHERE id = 100) AS position, " +
			"(SELECT release_id FROM plan_entry WHERE id = 101) AS backlog, (SELECT release_id FROM plan_entry WHERE id = 102) AS wunsch, " +
			"(SELECT release_id FROM review_queue) AS durchsicht, (SELECT release_id FROM digital_entitlement WHERE id = 200) AS kauf, " +
			"(SELECT release_id FROM digital_entitlement WHERE id = 202) AS plus_psn, " +
			"(SELECT release_id FROM psn_played_title) AS spielzeit, (SELECT release_id FROM price_snapshot) AS preis, " +
			"(SELECT COUNT(*) FROM release) AS releases",
	).first<Record<string, number | null>>();
	return r!;
}

const ereignisse = async () =>
	(
		await env.DB.prepare("SELECT release_id, kind, old_value, new_value, detail, source FROM game_event ORDER BY id").all<{
			release_id: number | null;
			kind: string;
			old_value: string | null;
			new_value: string | null;
			detail: string | null;
			source: string;
		}>()
	).results;

describe("Plattform umstellen per Umzug (Nachtrag f1z)", () => {
	it("legt das Ziel-Release an und zieht Liste, Bewertung, To-Do/Backlog, Pruefliste und Berechtigung um", async () => {
		await bestand();
		const r = await repos().plattformumzug.plattformUmstellen(ALT, "PS3");
		if ("fehler" in r) throw new Error(r.fehler);
		expect(r.zielAngelegt).toBe(true);
		expect(r).toMatchObject({ altId: ALT, von: "PS4", nach: "PS3" });
		expect(r.umgezogen).toEqual({
			trophaeen: ["NPWR90001_00"],
			bewertung: true,
			eintraege: [100, 101],
			durchsicht: true,
			vermerk: false,
			berechtigungen: [200],
		});
		const ziel = await env.DB.prepare("SELECT game_id, platform, physical_release_status, edition, region FROM release WHERE id = ?")
			.bind(r.zielId)
			.first();
		expect(ziel).toEqual({ game_id: SPIEL, platform: "PS3", physical_release_status: "unbekannt", edition: null, region: null });
		const s = await stand();
		expect(s).toEqual({
			liste: r.zielId,
			status: r.zielId,
			todo: r.zielId,
			position: 3,
			backlog: r.zielId,
			// Was zur Plattform gehoert, bleibt.
			wunsch: ALT,
			durchsicht: r.zielId,
			kauf: r.zielId,
			plus_psn: ALT,
			spielzeit: ALT,
			preis: ALT,
			// Das alte Release bleibt stehen, auch ohne Liste und Bewertung.
			releases: 2,
		});
		const alt = await env.DB.prepare("SELECT platform FROM release WHERE id = ?").bind(ALT).first();
		expect(alt).toEqual({ platform: "PS4" });

		// Genau ein Umstell-Ereignis je Release, dazu das Anlegen des Ziels.
		const e = await ereignisse();
		expect(e).toEqual([
			{ release_id: r.zielId, kind: "release_angelegt", old_value: null, new_value: "PS3", detail: "durch Umstellen", source: "nutzer" },
			{ release_id: ALT, kind: "plattform_umgestellt", old_value: "PS4", new_value: "PS3", detail: null, source: "nutzer" },
			{ release_id: r.zielId, kind: "plattform_umgestellt", old_value: "PS4", new_value: "PS3", detail: null, source: "nutzer" },
		]);
	});

	it("nimmt ein vorhandenes Ziel-Release ohne Liste und Bewertung und laesst dessen Wunsch stehen", async () => {
		await bestand();
		await env.DB.batch([
			env.DB.prepare("INSERT INTO release (id, game_id, platform, physical_release_status) VALUES (20, ?, 'PSVITA', 'ja')").bind(SPIEL),
			env.DB.prepare("INSERT INTO plan_entry (id, kind, release_id, origin) VALUES (103, 'wunsch', 20, 'manuell')"),
			env.DB.prepare("INSERT INTO digital_entitlement (id, release_id, source) VALUES (201, 20, 'plus')"),
		]);
		const r = await repos().plattformumzug.plattformUmstellen(ALT, "PSVITA");
		if ("fehler" in r) throw new Error(r.fehler);
		expect(r).toMatchObject({ zielId: 20, zielAngelegt: false });
		expect(r.umgezogen.berechtigungen).toEqual([200]);
		const s = await stand();
		expect(s).toMatchObject({ liste: 20, status: 20, todo: 20, wunsch: ALT, kauf: 20, releases: 2 });
		const e = await ereignisse();
		expect(e.map((x) => [x.release_id, x.kind])).toEqual([
			[ALT, "plattform_umgestellt"],
			[20, "plattform_umgestellt"],
		]);
		expect(e[1]).toMatchObject({ old_value: "PS4", new_value: "PSVITA" });
	});

	it("zieht nur die Berechtigung von Hand, die von PSN erkannte bleibt - auch bei gleicher Quelle am Ziel", async () => {
		await bestand();
		await env.DB.batch([
			env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (20, ?, 'PS3')").bind(SPIEL),
			env.DB.prepare("INSERT INTO digital_entitlement (id, release_id, source, herkunft) VALUES (203, 20, 'plus', 'nutzer')"),
		]);
		const r = await repos().plattformumzug.plattformUmstellen(ALT, "PS3");
		if ("fehler" in r) throw new Error(r.fehler);
		expect(r.umgezogen.berechtigungen).toEqual([200]);
		const d = await env.DB.prepare("SELECT id, release_id FROM digital_entitlement ORDER BY id").all();
		expect(d.results).toEqual([
			{ id: 200, release_id: 20 },
			{ id: 202, release_id: ALT },
			{ id: 203, release_id: 20 },
		]);
	});

	it("zieht den Vermerk 'gespielt ohne Besitz' mit", async () => {
		await bestand();
		await env.DB.batch([
			env.DB.prepare("DELETE FROM digital_entitlement"),
			env.DB.prepare("INSERT INTO ohne_besitz_vermerk (release_id, vermerkt_am) VALUES (?, '2026-12-01 10:00:00')").bind(ALT),
		]);
		const r = await repos().plattformumzug.plattformUmstellen(ALT, "PS3");
		if ("fehler" in r) throw new Error(r.fehler);
		expect(r.umgezogen.vermerk).toBe(true);
		const v = await env.DB.prepare("SELECT release_id FROM ohne_besitz_vermerk").first();
		expect(v).toEqual({ release_id: r.zielId });
	});

	describe("lehnt ab und schreibt nichts", () => {
		const unberuehrt = async () => {
			expect(await ereignisse()).toEqual([]);
			expect(await stand()).toMatchObject({ liste: ALT, status: ALT, todo: ALT, kauf: ALT });
		};

		it("auf eine Plattform, die Sony fuer die Liste nicht nennt", async () => {
			await bestand("PS4,PS5");
			expect(await repos().plattformumzug.plattformUmstellen(ALT, "PS3")).toEqual({ fehler: "nicht_genannt", genannt: ["PS4", "PS5"] });
			const route = await ruf(`/api/releases/${ALT}/plattform`, { plattform: "PS3" });
			expect(route.status).toBe(409);
			expect(route.json.fehler).toContain("Sony nennt PS3");
			await unberuehrt();
		});

		it("auf die eigene Plattform", async () => {
			await bestand();
			expect((await ruf(`/api/releases/${ALT}/plattform`, { plattform: "PS4" })).status).toBe(400);
			await unberuehrt();
		});

		it("auf eine Plattform ausserhalb der vier", async () => {
			await bestand("PS4,PSPC");
			expect((await ruf(`/api/releases/${ALT}/plattform`, { plattform: "PSPC" })).status).toBe(400);
			await unberuehrt();
		});

		it("ohne Trophaeenliste", async () => {
			await bestand();
			await env.DB.prepare("UPDATE trophy_progress SET release_id = NULL").run();
			expect(await repos().plattformumzug.plattformUmstellen(ALT, "PS3")).toEqual({ fehler: "ohne_liste" });
			expect(await ereignisse()).toEqual([]);
		});

		it("mit einer Disc am alten Release", async () => {
			await bestand();
			await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(ALT).run();
			const route = await ruf(`/api/releases/${ALT}/plattform`, { plattform: "PS3" });
			expect(route.status).toBe(409);
			expect(route.json.fehler).toContain("Disc");
			await unberuehrt();
		});

		for (const [grund, anlage] of [
			["liste", "INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, synced_at, release_id) VALUES ('NPWR90002_00', 'trophy', 'X', 'PS3', '2026-12-01', 20)"],
			["bewertung", "INSERT INTO play_status (release_id, status) VALUES (20, 'nicht_gespielt')"],
			["durchsicht", "INSERT INTO review_queue (release_id, reason) VALUES (20, 'erstimport')"],
			["vermerk", "INSERT INTO ohne_besitz_vermerk (release_id, vermerkt_am) VALUES (20, '2026-12-01')"],
			["eintrag", "INSERT INTO plan_entry (kind, release_id, origin) VALUES ('backlog', 20, 'manuell')"],
		] as const) {
			it(`mit einem Ziel-Release, das schon traegt: ${grund}`, async () => {
				await bestand();
				await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (20, ?, 'PS3')").bind(SPIEL).run();
				await env.DB.prepare(anlage).run();
				expect(await repos().plattformumzug.plattformUmstellen(ALT, "PS3")).toEqual({ fehler: "ziel_belegt", grund });
				expect((await ruf(`/api/releases/${ALT}/plattform`, { plattform: "PS3" })).status).toBe(409);
				await unberuehrt();
			});
		}

		it("mit einer Berechtigung derselben Quelle am Ziel", async () => {
			await bestand();
			await env.DB.batch([
				env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (20, ?, 'PS3')").bind(SPIEL),
				env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (20, 'kauf')"),
			]);
			expect(await repos().plattformumzug.plattformUmstellen(ALT, "PS3")).toEqual({ fehler: "berechtigung_doppelt", quelle: "kauf" });
			await unberuehrt();
		});
	});

	describe("Rueckgaengig", () => {
		it("stellt alles her und loescht das angelegte Ziel-Release - Ereignis vor dem Loeschen", async () => {
			await bestand();
			const vorher = await stand();
			const umzug = await ruf(`/api/releases/${ALT}/plattform`, { plattform: "PS3" });
			expect(umzug.status).toBe(200);
			const zurueck = await ruf(`/api/releases/${ALT}/plattform/rueckgaengig`, { zielId: umzug.json.zielId, umgezogen: umzug.json.umgezogen });
			expect(zurueck.status).toBe(200);
			// changes zaehlt nur die UPDATEs: Liste, Status, zwei Eintraege, Pruefliste, Kauf.
			expect(zurueck.json).toEqual({ zielGeloescht: true, zurueck: 6 });
			expect(await stand()).toEqual(vorher);
			const e = (await ereignisse()).slice(3);
			expect(e).toEqual([
				// release_id faellt mit dem geloeschten Release auf NULL (ON DELETE SET NULL); das Label bleibt.
				{ release_id: null, kind: "plattform_umgestellt", old_value: "PS3", new_value: "PS4", detail: "Rückgängig", source: "nutzer" },
				{ release_id: ALT, kind: "plattform_umgestellt", old_value: "PS3", new_value: "PS4", detail: "Rückgängig", source: "nutzer" },
				// Das Label stand noch: geschrieben vor dem DELETE.
				{ release_id: null, kind: "release_geloescht", old_value: null, new_value: null, detail: "Umstellen zurückgenommen", source: "nutzer" },
			]);
			const label = await env.DB.prepare("SELECT label FROM game_event WHERE kind = 'release_geloescht'").first();
			expect(label).toEqual({ label: "Erfundener Wolf HD (PS3)" });
		});

		it("laesst ein vorhandenes Ziel-Release stehen und zieht nur zurueck, was umzog", async () => {
			await bestand();
			await env.DB.batch([
				env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (20, ?, 'PS3')").bind(SPIEL),
				env.DB.prepare("INSERT INTO digital_entitlement (id, release_id, source) VALUES (201, 20, 'plus')"),
			]);
			const umzug = await ruf(`/api/releases/${ALT}/plattform`, { plattform: "PS3" });
			const zurueck = await ruf(`/api/releases/${ALT}/plattform/rueckgaengig`, { zielId: 20, umgezogen: umzug.json.umgezogen });
			expect(zurueck.json).toEqual({ zielGeloescht: false, zurueck: 6 });
			const plus = await env.DB.prepare("SELECT release_id FROM digital_entitlement WHERE id = 201").first();
			expect(plus).toEqual({ release_id: 20 });
			expect(await stand()).toMatchObject({ liste: ALT, status: ALT, kauf: ALT, releases: 2 });
		});

		it("lehnt ab, wenn das alte Release inzwischen einen Status traegt", async () => {
			await bestand();
			const umzug = await ruf(`/api/releases/${ALT}/plattform`, { plattform: "PS3" });
			await env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, 'pausiert')").bind(ALT).run();
			const zurueck = await ruf(`/api/releases/${ALT}/plattform/rueckgaengig`, { zielId: umzug.json.zielId, umgezogen: umzug.json.umgezogen });
			expect(zurueck.status).toBe(409);
			expect((await ereignisse()).length).toBe(3);
		});

		it("prueft den Koerper", async () => {
			await bestand();
			expect((await ruf(`/api/releases/${ALT}/plattform/rueckgaengig`, { zielId: 20 })).status).toBe(400);
			expect(
				(await ruf(`/api/releases/${ALT}/plattform/rueckgaengig`, {
					zielId: 20,
					umgezogen: { trophaeen: [], bewertung: "ja", eintraege: [], durchsicht: false, vermerk: false, berechtigungen: [] },
				})).status,
			).toBe(400);
		});
	});

	it("liefert im Spieldetail die Plattformen der Liste - nur die vier erlaubten", async () => {
		await bestand("PS3,PSVITA,PS4,PSPC");
		const antwort = await app().request(`${B}/api/games/${SPIEL}`, undefined, env);
		const j = (await antwort.json()) as any;
		expect(j.releases[0].trophaeen.plattformen).toEqual(["PS3", "PSVITA", "PS4"]);
	});
});
