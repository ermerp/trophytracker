import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import { titelSchluessel } from "../src/domain/titel";
import { erstellePsnClient } from "../src/psn/client";
import { cronFakt, cronLogzeile, cronSchritt, SCHLUESSEL_SPIELZEIT_ZUORDNUNG } from "../src/sync/cron";
import { zaehlendeDb } from "./d1-zaehler";
import { fakeIgdb } from "./igdb-fake";
import { fakeFetch } from "./psn-fake";

/**
 * Spielzeit lokal zuordnen (Nachtrag 18o-b, Schritt 10b in 10.1).
 *
 * Ein neues Release kann einem gespielten Titel ohne Zuordnung ein Ziel
 * geben - dafuer lief bis 18o-b ein ganzer Volllauf bei Sony. Jetzt ordnet
 * die Wartung aus `psn_played_title` zu, nach derselben Regel wie der Abruf:
 * genau ein Release mit passender Plattform. Alle Titel und Spiele sind
 * erfunden.
 */

const HEUTE = "2026-12-05";
const GESTERN = "2026-12-04";
const repos = (db: D1Database = env.DB) => createRepositories(db, env.NPSSO_KEY);
const psnStumm = () => erstellePsnClient(fakeFetch([]).fetch);
const igdbOhne = () => fakeIgdb([[]], { zugang: null }).client;
const wartung = (db: D1Database = env.DB) => cronSchritt(repos(db), psnStumm(), igdbOhne(), { heute: HEUTE, bereich: "wartung" });

const spiel = (id: number, titel: string) =>
	env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)").bind(id, titel, titelSchluessel(titel));
const release = (id: number, spielId: number, plattform: string) =>
	env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)").bind(id, spielId, plattform);
const gespielt = (titleId: string, name: string, plattform: "PS4" | "PS5", releaseId: number | null = null) =>
	env.DB.prepare(
		"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) VALUES (?, ?, ?, 3600, ?, datetime('now'))",
	).bind(titleId, name, plattform, releaseId);
const stand = (wert: object) =>
	env.DB.prepare("INSERT OR REPLACE INTO app_setting (key, value) VALUES (?, ?)").bind(SCHLUESSEL_SPIELZEIT_ZUORDNUNG, JSON.stringify(wert));

async function zuordnung(titleId: string): Promise<number | null> {
	const z = await env.DB.prepare("SELECT release_id FROM psn_played_title WHERE title_id = ?").bind(titleId).first<{ release_id: number | null }>();
	return z?.release_id ?? null;
}
async function gespeicherterStand(): Promise<unknown> {
	const z = await env.DB.prepare("SELECT value FROM app_setting WHERE key = ?").bind(SCHLUESSEL_SPIELZEIT_ZUORDNUNG).first<{ value: string }>();
	return z ? JSON.parse(z.value) : null;
}
const ereignisse = async () =>
	(
		await env.DB.prepare("SELECT source, game_id, release_id, label, kind, field, old_value, new_value, detail FROM game_event ORDER BY id").all()
	).results;

beforeEach(async () => {
	await env.DB.batch([
		env.DB.prepare("DELETE FROM game_event"),
		env.DB.prepare("DELETE FROM psn_played_title"),
		env.DB.prepare("DELETE FROM trophy_progress"),
		env.DB.prepare("DELETE FROM plan_entry"),
		env.DB.prepare("DELETE FROM release"),
		env.DB.prepare("DELETE FROM game"),
		env.DB.prepare(
			"DELETE FROM app_setting WHERE key IN ('cron_verlauf', 'cron_stand', 'trophaeen_jahre', 'psn_spielzeit_runde', 'psn_spielzeit_zuordnung')",
		),
		env.DB.prepare("DELETE FROM app_setting WHERE key >= 'cron_begonnen' AND key < 'cron_begonnen;'"),
		// Die Jahre sind heute erledigt - sonst stuenden sie vor dem Schritt.
		env.DB.prepare("INSERT INTO app_setting (key, value) VALUES ('trophaeen_jahre', ?)").bind(JSON.stringify({ standAm: HEUTE, jahre: [] })),
	]);
});

describe("Spielzeit lokal zuordnen (Nachtrag 18o-b)", () => {
	it("ordnet bei genau einem Release mit passender Plattform zu - mit Ereignis, in drei D1-Aufrufen", async () => {
		await env.DB.batch([
			spiel(1, "Erfundene Reise"),
			release(11, 1, "PS4"),
			gespielt("CUSA90001_00", "Erfundene Reise™", "PS4"),
			stand({ release: 10, fertigAm: GESTERN }),
		]);

		const zaehler = zaehlendeDb(env.DB);
		const e = await wartung(zaehler.db);

		expect(e).toMatchObject({ getan: "spielzeit_zuordnen", zuordnung: { status: "erfolg", geprueft: 1, zugeordnet: 1 } });
		expect(await zuordnung("CUSA90001_00")).toBe(11);
		expect(await ereignisse()).toEqual([
			{
				source: "sync",
				game_id: 1,
				release_id: 11,
				label: "Erfundene Reise (PS4)",
				kind: "zugeordnet",
				field: null,
				old_value: null,
				new_value: "Erfundene Reise™ (PS4)",
				detail: "spielzeit",
			},
		]);
		expect(await gespeicherterStand()).toEqual({ release: 11, fertigAm: HEUTE });
		// Lage-Batch, Titel lesen, Kandidaten, Schreib-Batch (ohne den Ausgang,
		// den schreibt erst `scheduled`).
		expect(zaehler.aufrufe()).toBe(4);
		expect(cronLogzeile({ ...e, bereich: "wartung" })).toBe("cron: spielzeit_zuordnen bereich=wartung geprueft=1 zugeordnet=1");
	});

	it("laesst zwei Releases derselben Plattform und ein Release anderer Plattform stehen - und zaehlt trotzdem als getan", async () => {
		await env.DB.batch([
			// Zwei Spiele mit demselben Schluessel, beide PS4: Die Wahl gehoert dem Nutzer.
			spiel(1, "Doppelte Welt"),
			spiel(2, "Doppelte Welt"),
			release(11, 1, "PS4"),
			release(12, 2, "PS4"),
			// Der Titel ist PS5, das einzige Release PS4.
			spiel(3, "Falsche Konsole"),
			release(13, 3, "PS4"),
			gespielt("CUSA90002_00", "Doppelte Welt", "PS4"),
			gespielt("PPSA90003_00", "Falsche Konsole", "PS5"),
			stand({ release: 10, fertigAm: GESTERN }),
		]);

		const e = await wartung();

		expect(e).toMatchObject({ getan: "spielzeit_zuordnen", zuordnung: { status: "erfolg", geprueft: 2, zugeordnet: 0 } });
		expect(await zuordnung("CUSA90002_00")).toBeNull();
		expect(await zuordnung("PPSA90003_00")).toBeNull();
		expect(await ereignisse()).toEqual([]);
		// Erledigt ist der Schritt trotzdem: Bis zum naechsten Release ruht er.
		expect(await gespeicherterStand()).toEqual({ release: 13, fertigAm: HEUTE });
		expect((await wartung()).getan).toBe("nichts");
	});

	it("ueberschreibt kein gesetztes release_id - auch nicht, wenn es zwischen Lesen und Schreiben gesetzt wurde", async () => {
		await env.DB.batch([
			spiel(1, "Erfundene Reise"),
			release(11, 1, "PS4"),
			spiel(2, "Andere Reise"),
			release(12, 2, "PS4"),
			// Von Hand (oder von der Spitze) an ein anderes Release gehaengt.
			gespielt("CUSA90001_00", "Erfundene Reise", "PS4", 12),
		]);

		// Der Treffer, den ein Lauf vor der Zuordnung durch die Spitze gelesen haette.
		const geaendert = await repos().besitz.spielzeitZuordnen([{ titleId: "CUSA90001_00", releaseId: 11 }]);

		expect(geaendert).toBe(0);
		expect(await zuordnung("CUSA90001_00")).toBe(12);
		expect(await ereignisse()).toEqual([]);
	});

	it("tut im Leerlauf nichts: ohne neues Release kein Schritt, kein Aufruf", async () => {
		await env.DB.batch([
			spiel(1, "Erfundene Reise"),
			release(11, 1, "PS4"),
			gespielt("CUSA90001_00", "Erfundene Reise", "PS4"),
			stand({ release: 11, fertigAm: GESTERN }),
		]);

		const zaehler = zaehlendeDb(env.DB);
		expect((await wartung(zaehler.db)).getan).toBe("nichts");
		// Nur der Lage-Batch - die hoechste Release-Id ist eine Anweisung darin.
		expect(zaehler.aufrufe()).toBe(1);
		expect(await zuordnung("CUSA90001_00")).toBeNull();
	});

	it("nimmt ohne eigenen Stand die Runde des Volllaufs als Startwert", async () => {
		await env.DB.batch([
			spiel(1, "Erfundene Reise"),
			release(11, 1, "PS4"),
			gespielt("CUSA90001_00", "Erfundene Reise", "PS4"),
			env.DB.prepare("INSERT INTO app_setting (key, value) VALUES ('psn_spielzeit_runde', ?)").bind(
				JSON.stringify({ vollAm: GESTERN, release: 11, spitzeAm: GESTERN }),
			),
		]);

		expect((await wartung()).getan).toBe("nichts");
	});

	it("ruht am Tag eines Fehlers und versucht es am Tag danach wieder", async () => {
		await env.DB.batch([spiel(1, "Erfundene Reise"), release(11, 1, "PS4"), gespielt("CUSA90001_00", "Erfundene Reise", "PS4")]);

		await stand({ release: 10, fehlerAm: HEUTE }).run();
		expect((await wartung()).getan).toBe("nichts");

		await stand({ release: 10, fehlerAm: GESTERN }).run();
		expect(await wartung()).toMatchObject({ getan: "spielzeit_zuordnen", zuordnung: { zugeordnet: 1 } });
	});

	it("schreibt bei einem gescheiterten Schreib-Batch nichts und {fehlerAm} mit dem alten Wert", async () => {
		await env.DB.batch([
			spiel(1, "Erfundene Reise"),
			release(11, 1, "PS4"),
			gespielt("CUSA90001_00", "Erfundene Reise", "PS4"),
			stand({ release: 10, fertigAm: GESTERN }),
		]);
		// Der dritte Batch ist der Schreib-Batch: Lage-Batch, Kandidaten, Schreiben.
		let batches = 0;
		const kaputt = new Proxy(env.DB, {
			get(ziel, name) {
				if (name === "batch") {
					return async (anweisungen: D1PreparedStatement[]) => {
						if (++batches === 3) throw new Error("D1_ERROR: erfunden, mit Fremdtext");
						return ziel.batch(anweisungen);
					};
				}
				const wert = Reflect.get(ziel, name);
				return typeof wert === "function" ? wert.bind(ziel) : wert;
			},
		});

		const e = await wartung(kaputt);

		expect(e).toMatchObject({
			getan: "spielzeit_zuordnen",
			zuordnung: { status: "fehler", meldung: "Die Zuordnung der Spielzeit ist fehlgeschlagen." },
		});
		expect(cronFakt("2026-12-05 03:05", e).meldung).toBe(true);
		expect(cronLogzeile(e)).not.toContain("D1_ERROR");
		expect(await zuordnung("CUSA90001_00")).toBeNull();
		expect(await ereignisse()).toEqual([]);
		expect(await gespeicherterStand()).toEqual({ release: 10, fehlerAm: HEUTE });
		// Und damit ruht sie fuer heute.
		expect((await wartung()).getan).toBe("nichts");
	});
});
