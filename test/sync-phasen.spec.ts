import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { createRepositories } from "../src/db";
import { Geheimnis } from "../src/domain/secret";
import { erstellePsnClient } from "../src/psn/client";
import { normalisierungWiederholen, syncSchritt } from "../src/sync/run";
import { TOKEN_ANTWORT, fakeFetch, jsonAntwort, redirectAntwort } from "./psn-fake";
import { fakeSeite, fakeTitel } from "./trophy-fixtures";

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const GESAMT = 250; // drei Seiten a 100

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

		const wiederholung = await normalisierungWiederholen(repos());
		expect(wiederholung).toMatchObject({ seiten: 3 });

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
		await normalisierungWiederholen(repos());
		await bisFertig();

		const zeile = await env.DB.prepare(
			"SELECT COUNT(*) AS gesamt, COUNT(DISTINCT np_communication_id) AS eindeutig FROM trophy_progress",
		).first<{ gesamt: number; eindeutig: number }>();

		expect(zeile?.gesamt).toBe(GESAMT);
		expect(zeile?.eindeutig).toBe(GESAMT);
	});

	it("meldet null, wenn es keinen abgeschlossenen Lauf gibt", async () => {
		expect(await normalisierungWiederholen(repos())).toBeNull();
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
