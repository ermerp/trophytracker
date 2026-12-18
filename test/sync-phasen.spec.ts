import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { createRepositories } from "../src/db";
import { einzeln } from "../src/db/baustein";
import { Geheimnis } from "../src/domain/secret";
import { erstellePsnClient } from "../src/psn/client";
import { createApp } from "../src/index";
import { HAENGT_NACH_STUNDEN } from "../src/sync/cron";
import { syncSchritt } from "../src/sync/run";
import { TOKEN_ANTWORT, fakeFetch, jsonAntwort, redirectAntwort } from "./psn-fake";
import { fakeSeite, fakeTitel } from "./trophy-fixtures";

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const GESAMT = 250; // drei Seiten a 100
const wiederholen = () => repos().sync.normalisierungWiederholen();

async function leeren() {
	await env.DB.batch([
		env.DB.prepare("DELETE FROM review_queue"),
		env.DB.prepare("DELETE FROM play_status"),
		env.DB.prepare("DELETE FROM release"),
		env.DB.prepare("DELETE FROM game"),
		env.DB.prepare("DELETE FROM trophy_progress"),
		env.DB.prepare("DELETE FROM psn_raw_response"),
		env.DB.prepare("DELETE FROM psn_sync_run"),
		env.DB.prepare("DELETE FROM psn_credentials"),
	]);
}

function psn() {
	const { fetch, aufrufe } = fakeFetch([
		[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
		[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
		[
			/trophyTitles/,
			() => {
				const offset = Number(
					new URL(aufrufe[aufrufe.length - 1].url).searchParams.get("offset") ?? 0,
				);
				const anzahl = Math.max(0, Math.min(100, GESAMT - offset));
				return new Response(
					fakeSeite(
						Array.from({ length: anzahl }, (_, i) => fakeTitel(offset + i)),
						GESAMT,
						offset,
					),
				);
			},
		],
	]);
	return { client: erstellePsnClient(fetch), aufrufe };
}

/** Ruft syncSchritt, bis nichts mehr offen ist. Gibt alle Ergebnisse zurueck. */
async function bisFertig(max = 30) {
	const schritte = [];
	for (let i = 0; i < max; i++) {
		const e = await syncSchritt(repos(), psn().client);
		schritte.push(e);
		if (!e.weiter) break;
	}
	return schritte;
}

beforeEach(async () => {
	await leeren();
	await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
});

describe("Phasenwechsel", () => {
	it("geht vom Abruf in die Normalisierung und dann auf Erfolg", async () => {
		const schritte = await bisFertig();

		expect(schritte[0].phase).toBe("abruf");
		expect(schritte.some((s) => s.phase === "normalisierung")).toBe(true);
		expect(schritte.at(-1)).toMatchObject({ status: "erfolg", weiter: false });
	});

	it("normalisiert erst, wenn alle Seiten geholt sind", async () => {
		// Erster Schritt holt Seite 1 - es darf noch nichts geschrieben sein.
		await syncSchritt(repos(), psn().client);
		expect(await repos().trophies.anzahl()).toBe(0);
	});

	it("schreibt am Ende alle Titel", async () => {
		await bisFertig();
		expect(await repos().trophies.anzahl()).toBe(GESAMT);
	});

	it("verarbeitet eine Rohantwort je Aufruf", async () => {
		const schritte = await bisFertig();
		const norm = schritte.filter((s) => s.phase === "normalisierung" && s.titelGeschrieben);

		expect(norm).toHaveLength(3);
		expect(norm.map((s) => s.titelGeschrieben)).toEqual([100, 100, 50]);
	});

	it("markiert jede Rohantwort als verarbeitet", async () => {
		await bisFertig();
		const offen = await env.DB.prepare(
			"SELECT COUNT(*) AS n FROM psn_raw_response WHERE normalized_at IS NULL",
		).first<{ n: number }>();
		expect(offen?.n).toBe(0);
	});
});

describe("normalisierungWiederholen", () => {
	it("laeuft ohne PSN-Zugriff und liefert dasselbe Ergebnis", async () => {
		await bisFertig();
		const vorher = await repos().trophies.anzahl();

		expect(await wiederholen()).toMatchObject({ art: "begonnen", seiten: 3 });

		// Ab hier darf kein einziger PSN-Aufruf mehr passieren.
		const { client, aufrufe } = psn();
		for (let i = 0; i < 10; i++) {
			const e = await syncSchritt(repos(), client);
			if (!e.weiter) break;
		}

		expect(aufrufe).toHaveLength(0);
		expect(await repos().trophies.anzahl()).toBe(vorher);
	});

	it("erzeugt keine Dubletten", async () => {
		await bisFertig();
		await wiederholen();
		await bisFertig();

		const zeile = await env.DB.prepare(
			"SELECT COUNT(*) AS gesamt, COUNT(DISTINCT np_communication_id) AS eindeutig FROM trophy_progress",
		).first<{ gesamt: number; eindeutig: number }>();

		expect(zeile?.gesamt).toBe(GESAMT);
		expect(zeile?.eindeutig).toBe(GESAMT);
	});

	it("meldet, wenn es keinen abgeschlossenen Lauf gibt", async () => {
		expect(await wiederholen()).toEqual({ art: "nichts" });
	});

	/** Ein Lauf mit zwei ausgewerteten Seiten, beides `tageAlt` Tage alt. */
	async function lauf(id: number, status: string, phase = "normalisierung", tageAlt = 1, seiten = 2) {
		await env.DB.prepare(
			"INSERT INTO psn_sync_run (id, started_at, finished_at, status, phase, next_offset, error_message, failed_attempts) " +
				`VALUES (?1, datetime('now', '-${tageAlt} days'), CASE WHEN ?2 <> 'laufend' THEN datetime('now', '-${tageAlt} days') END, ?2, ?3, 0, ` +
				"CASE WHEN ?2 = 'fehler' THEN 'Test' END, 1)",
		)
			.bind(id, status, phase)
			.run();
		for (let i = 0; i < seiten; i++) {
			await env.DB.prepare(
				"INSERT INTO psn_raw_response (sync_run_id, endpoint, payload, fetched_at, normalized_at) " +
					`VALUES (?, '/x', ?, datetime('now', '-${tageAlt} days'), datetime('now', '-${tageAlt} days'))`,
			)
				.bind(id, fakeSeite([fakeTitel(i)], 2, i))
				.run();
		}
	}
	const laeufe = async () => (await env.DB.prepare("SELECT * FROM psn_sync_run ORDER BY id").all<Record<string, unknown>>()).results;
	const seiten = async () =>
		(await env.DB.prepare("SELECT id, sync_run_id, normalized_at FROM psn_raw_response ORDER BY id").all<{ sync_run_id: number; normalized_at: string | null }>()).results;
	const offenJeLauf = async () =>
		(await seiten()).filter((s) => s.normalized_at === null).map((s) => s.sync_run_id);

	it("nimmt den Lauf wieder auf und behaelt seinen Abrufzeitpunkt", async () => {
		await lauf(100, "fehler");
		const vorher = (await laeufe())[0];

		expect(await wiederholen()).toEqual({ art: "begonnen", laufId: 100, seiten: 2 });

		const nachher = (await laeufe())[0];
		expect(nachher).toMatchObject({
			status: "laufend", phase: "normalisierung", started_at: vorher.started_at,
			finished_at: null, error_message: null, failed_attempts: 0,
		});
		expect(nachher.resumed_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
		expect(await offenJeLauf()).toEqual([100, 100]);
	});

	it.each(["abruf", "normalisierung"])("aendert nichts, solange ein Lauf in der Phase %s laeuft", async (phase) => {
		await lauf(100, "erfolg");
		await lauf(101, "laufend", phase, 0);
		const vorher = [await laeufe(), await seiten()];

		expect(await wiederholen()).toEqual({ art: "belegt" });

		expect([await laeufe(), await seiten()]).toEqual(vorher);
	});

	it("laesst von zwei gleichzeitigen Wiederholungen genau eine gewinnen", async () => {
		await lauf(99, "erfolg", "normalisierung", 2);
		await lauf(100, "erfolg");

		const arten = (await Promise.all([wiederholen(), wiederholen()])).map((e) => e.art).sort();

		expect(arten).toEqual(["begonnen", "belegt"]);
		expect((await laeufe()).map((l) => l.status)).toEqual(["erfolg", "laufend"]);
		expect(await offenJeLauf()).toEqual([100, 100]);
	});

	it("nimmt nach einer gescheiterten Wiederholung denselben juengsten Lauf", async () => {
		await lauf(99, "erfolg", "normalisierung", 2);
		await lauf(100, "erfolg");
		expect(await wiederholen()).toMatchObject({ laufId: 100 });
		await repos().sync.fehlschlagen(100, "Normalisierung fehlgeschlagen.");

		expect(await wiederholen()).toMatchObject({ art: "begonnen", laufId: 100 });
		expect((await laeufe())[0]).toMatchObject({ id: 99, status: "erfolg" });
	});

	it("uebergeht einen juengeren Lauf, dessen Abruf abbrach", async () => {
		await lauf(100, "erfolg");
		await lauf(101, "fehler", "abruf", 0);
		expect(await wiederholen()).toMatchObject({ laufId: 100 });
	});

	it("uebergeht einen Lauf ohne Rohseiten", async () => {
		await lauf(100, "erfolg");
		await lauf(101, "erfolg", "normalisierung", 0, 0);
		expect(await wiederholen()).toMatchObject({ laufId: 100 });
	});

	it("haelt einen eben wiederaufgenommenen alten Lauf nicht fuer haengend", async () => {
		await lauf(100, "erfolg", "normalisierung", 5);
		await wiederholen();

		expect(await einzeln(env.DB, repos().sync.haengendeAbbrechenBaustein(HAENGT_NACH_STUNDEN))).toBe(0);
		expect((await laeufe())[0]).toMatchObject({ status: "laufend" });
	});

	it("bricht ihn ab, wenn seit der Wiederaufnahme nichts geschah", async () => {
		await lauf(100, "erfolg", "normalisierung", 5);
		await wiederholen();
		await env.DB.prepare(`UPDATE psn_sync_run SET resumed_at = datetime('now', '-${HAENGT_NACH_STUNDEN + 1} hours')`).run();

		expect(await einzeln(env.DB, repos().sync.haengendeAbbrechenBaustein(HAENGT_NACH_STUNDEN))).toBe(1);
		expect((await laeufe())[0]).toMatchObject({ status: "fehler" });
	});

	describe("POST /api/sync/normalize", () => {
		async function rufe() {
			const ctx = createExecutionContext();
			const antwort = await createApp(() => psn().client).fetch(
				new Request("https://example.com/api/sync/normalize", { method: "POST" }), env, ctx,
			);
			await waitOnExecutionContext(ctx);
			return { status: antwort.status, daten: await antwort.json() };
		}

		it("nennt den laufenden Abruf als Grund", async () => {
			await lauf(100, "erfolg");
			await lauf(101, "laufend", "abruf", 0);
			expect(await rufe()).toEqual({
				status: 409,
				daten: { fehler: "Es läuft gerade ein Abruf oder eine Auswertung – bitte warten, bis sie fertig ist." },
			});
		});

		it("sagt, wenn es nichts zu wiederholen gibt", async () => {
			expect(await rufe()).toEqual({
				status: 409,
				daten: { fehler: "Es gibt keinen vollständig abgerufenen Lauf zum Wiederholen." },
			});
		});

		it("nennt Lauf und Seitenzahl", async () => {
			await lauf(100, "erfolg");
			expect(await rufe()).toEqual({ status: 200, daten: { zurueckgesetzt: 2, laufId: 100, weiter: true } });
		});
	});
});

/**
 * Abschnitt 4.2: Die Vorbelegung greift am Ende der Normalisierung - und
 * nur beim ersten Mal. Ein gesetzter Status ueberlebt jeden weiteren Sync.
 */
describe("Vorbelegung von play_status im Sync", () => {
	/** Spiel mit Release, dessen Titelschluessel zur Fixture "Testspiel 7" passt. */
	async function releaseFuerTestspiel7(): Promise<number> {
		await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (1, 'Testspiel 7', 'testspiel 7')").run();
		await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (1, 1, 'PS4')").run();
		return 1;
	}

	it("belegt eine automatisch zugeordnete Liste am Ende des Laufs vor", async () => {
		const releaseId = await releaseFuerTestspiel7();
		const schritte = await bisFertig();

		// Fixture: 45 % Fortschritt → am_spielen; und ab in die Pruefliste
		expect(schritte.at(-1)).toMatchObject({ status: "erfolg", vorbelegt: 1, eingereiht: 1 });
		const z = await env.DB.prepare("SELECT status FROM play_status WHERE release_id = ?").bind(releaseId).first();
		expect(z).toEqual({ status: "am_spielen" });
		const q = await env.DB.prepare("SELECT reason FROM review_queue WHERE release_id = ?").bind(releaseId).first();
		expect(q).toEqual({ reason: "erstimport" });
	});

	it("laesst einen gesetzten Status beim zweiten Sync stehen", async () => {
		const releaseId = await releaseFuerTestspiel7();
		await bisFertig();
		await repos().playStatus.setzen(releaseId, { status: "abgebrochen" });

		const schritte = await bisFertig();

		expect(schritte.at(-1)).toMatchObject({ status: "erfolg", vorbelegt: 0, eingereiht: 0 });
		const z = await env.DB.prepare("SELECT status FROM play_status WHERE release_id = ?").bind(releaseId).first();
		expect(z).toEqual({ status: "abgebrochen" });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM review_queue").first()).toEqual({ n: 0 });
	});
});

/**
 * Zwei fast gleichzeitige Aufrufe - zwei Geraete, oder der Knopf, waehrend der
 * Cron seine Lage schon gelesen hat - duerfen nur einen Lauf ergeben.
 */
describe("Nur ein Lauf zur gleichen Zeit", () => {
	const laeufe = async () =>
		(await env.DB.prepare("SELECT id, status, started_by FROM psn_sync_run ORDER BY id").all<{ id: number; status: string; started_by: string }>())
			.results;

	it("gibt beim zweiten Starten den laufenden Lauf zurueck", async () => {
		const erster = await repos().sync.starten("nutzer");
		const zweiter = await repos().sync.starten("cron");
		expect(zweiter).toEqual(erster);
		expect(await laeufe()).toEqual([{ id: erster.id, status: "laufend", started_by: "nutzer" }]);
	});

	it("startet nach dem Abschluss einen neuen Lauf", async () => {
		const erster = await repos().sync.starten();
		await repos().sync.fehlschlagen(erster.id, "Test");
		const zweiter = await repos().sync.starten();
		expect(zweiter.id).not.toBe(erster.id);
		expect((await laeufe()).map((l) => l.status)).toEqual(["fehler", "laufend"]);
	});

	it("legt bei zwei gleichzeitigen Aufrufen genau einen Lauf an", async () => {
		const ergebnisse = await Promise.all([
			syncSchritt(repos(), psn().client),
			syncSchritt(repos(), psn().client),
		]);
		expect(ergebnisse.map((e) => e.status)).toEqual(["laufend", "laufend"]);
		expect(await laeufe()).toHaveLength(1);

		// Die doppelt geholte Seite schadet nicht: Der Lauf kommt zum Ende.
		expect((await bisFertig()).at(-1)).toMatchObject({ status: "erfolg" });
		expect(await laeufe()).toHaveLength(1);
		expect(await repos().trophies.anzahl()).toBe(GESAMT);
	});

	it("uebernimmt mit veralteter Cron-Lage den laufenden Abruf an seiner Stelle", async () => {
		await syncSchritt(repos(), psn().client);

		const e = await syncSchritt(repos(), psn().client, { ausloeser: "cron", laufend: null });

		expect(e).toMatchObject({ status: "laufend", phase: "abruf", offset: 200 });
		expect(await laeufe()).toHaveLength(1);
	});

	it("uebernimmt mit veralteter Cron-Lage auch einen Lauf in der Normalisierung", async () => {
		for (let i = 0; i < 3; i++) await syncSchritt(repos(), psn().client);
		expect(await repos().sync.laufenderLauf()).toMatchObject({ phase: "normalisierung" });

		const { client, aufrufe } = psn();
		const e = await syncSchritt(repos(), client, { ausloeser: "cron", laufend: null });

		expect(e).toMatchObject({ phase: "normalisierung", titelGeschrieben: 100 });
		expect(aufrufe).toHaveLength(0);
		expect(await laeufe()).toHaveLength(1);
	});
});
