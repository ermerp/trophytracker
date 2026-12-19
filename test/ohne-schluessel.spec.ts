import { createExecutionContext, env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRepositories } from "../src/db";
import { Geheimnis } from "../src/domain/secret";
import { createApp, createScheduled } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { CRON_PSN, CRON_WARTUNG } from "../src/sync/cron";
import { fakeIgdb } from "./igdb-fake";
import { TOKEN_ANTWORT, fakeFetch, jsonAntwort, redirectAntwort, trophaeenRegeln, trophySeite } from "./psn-fake";

/**
 * Stufe f4b: Das Secret NPSSO_KEY fehlt, ist unbrauchbar oder ein anderes als
 * beim Speichern. Die Anwendung laeuft weiter, nur die PSN-Anbindung sagt,
 * was ihr fehlt. Alle Werte sind erfunden.
 */

const FEHLT =
	"Am Worker fehlt das Secret NPSSO_KEY oder es ist ungültig – ohne gültigen Schlüssel ist kein PSN-Abruf möglich.";
const UNLESBAR = "Der gespeicherte PSN-Zugang lässt sich nicht entschlüsseln – bitte das NPSSO neu eintragen.";

const FALSCHER_KEY = btoa("ein-anderer-schluessel-32-bytes!");
const KAPUTTER_KEY = btoa("zu kurz");
const NPSSO = "n".repeat(64);

const umgebung = (key: string | undefined): Env => ({ ...env, NPSSO_KEY: key });
const IN_ZEHN_TAGEN = () => new Date(Date.now() + 10 * 86_400_000).toISOString();

function fakePsn() {
	const { fetch, aufrufe } = fakeFetch([
		[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
		[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
		[/trophyTitles/, () => new Response(trophySeite(0, 20))],
		...trophaeenRegeln(),
	]);
	return { psn: erstellePsnClient(fetch), aufrufe };
}

function anwendung(key: string | undefined) {
	const { psn, aufrufe } = fakePsn();
	const app = createApp(
		() => psn,
		() => fakeIgdb([[]], { zugang: null }).client,
	);
	const rufe = async (pfad: string, koerper?: unknown, methode = "POST") => {
		const antwort = await app.request(
			`/api${pfad}`,
			methode === "GET"
				? {}
				: { method: methode, headers: { "content-type": "application/json" }, body: JSON.stringify(koerper ?? {}) },
			umgebung(key),
		);
		return { status: antwort.status, daten: (await antwort.json()) as Record<string, unknown> };
	};
	return { rufe, aufrufe };
}

/** Ein Aufruf ueber den echten Cron-Einstieg. */
async function cron(key: string | undefined, ausdruck: string) {
	const { psn, aufrufe } = fakePsn();
	await createScheduled(
		() => psn,
		() => fakeIgdb([[]], { zugang: null }).client,
	)({ scheduledTime: Date.now(), cron: ausdruck, noRetry() {} }, umgebung(key), createExecutionContext());
	return aufrufe;
}

const laeufe = async () =>
	(
		await env.DB.prepare("SELECT status, failed_attempts, error_message FROM psn_sync_run ORDER BY id").all<{
			status: string;
			failed_attempts: number;
			error_message: string | null;
		}>()
	).results;
const zugang = () =>
	env.DB.prepare(
		"SELECT (SELECT status FROM psn_credentials) AS status, " +
			"(SELECT COUNT(*) FROM psn_zugang WHERE gestorben_am IS NOT NULL) AS gestorben",
	).first<{ status: string; gestorben: number }>();
const freigabe = () => env.DB.prepare("SELECT release_status AS s FROM game WHERE id = 9101").first<{ s: string }>();
const verlauf = () => createRepositories(env.DB, undefined).sync.cronVerlauf();
const listeAnlegen = () =>
	env.DB.prepare(
		"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at) " +
			"VALUES ('NPWR00001_00', 'trophy', 'Erfunden', 'PS4', 10, datetime('now'))",
	).run();

const log: string[] = [];

beforeEach(async () => {
	await env.DB.batch([
		env.DB.prepare("DELETE FROM psn_raw_response"),
		env.DB.prepare("DELETE FROM psn_sync_run"),
		env.DB.prepare("DELETE FROM psn_credentials"),
		env.DB.prepare("DELETE FROM psn_zugang"),
		env.DB.prepare("DELETE FROM trophy_progress"),
		env.DB.prepare("DELETE FROM app_setting"),
		env.DB.prepare("DELETE FROM game WHERE id = 9101"),
		// Erschienen, aber noch als angekuendigt gefuehrt: Die Wartung gibt es frei.
		env.DB.prepare(
			"INSERT INTO game (id, title, sort_title, release_date, release_status) VALUES (9101, 'Erfunden', 'erfunden', '2020-01-01', 'angekuendigt')",
		),
	]);
	// Ein vollstaendiger Zugang, mit dem richtigen Schluessel abgelegt.
	const { credentials } = createRepositories(env.DB, env.NPSSO_KEY);
	await credentials.npssoSpeichern(new Geheimnis("npsso-alt"));
	await credentials.sitzungSpeichern({
		accessToken: new Geheimnis("access-alt"),
		refreshToken: new Geheimnis("refresh-alt"),
		accessLaeuftAbUm: new Date(Date.now() + 3_600_000).toISOString(),
		refreshLaeuftAbUm: IN_ZEHN_TAGEN(),
	});
	log.length = 0;
	for (const art of ["log", "error", "warn"] as const) {
		vi.spyOn(console, art).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(" ")));
	}
});

afterEach(() => vi.restoreAllMocks());

describe("ohne NPSSO_KEY", () => {
	it.each(["/health", "/games", "/stats", "/sync/status", "/betrieb/warnungen"])("GET %s antwortet mit 200", async (pfad) => {
		expect((await anwendung(undefined).rufe(pfad, undefined, "GET")).status).toBe(200);
	});

	it.each([
		["fehlt", undefined],
		["unbrauchbar", KAPUTTER_KEY],
	])("NPSSO eintragen, Schluessel %s: 503, ohne Sony zu fragen und ohne etwas zu speichern", async (_, key) => {
		const { rufe, aufrufe } = anwendung(key);
		expect(await rufe("/settings/npsso", { npsso: NPSSO })).toEqual({ status: 503, daten: { fehler: FEHLT } });
		expect(aufrufe).toHaveLength(0);
		expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM psn_zugang").first<{ n: number }>())?.n).toBe(1);
	});

	it("der Sync sagt, was fehlt, und endet sofort", async () => {
		const { rufe, aufrufe } = anwendung(undefined);
		expect(await rufe("/sync")).toMatchObject({ status: 502, daten: { status: "fehler", weiter: false, meldung: FEHLT } });
		expect(aufrufe).toHaveLength(0);
		expect(await zugang()).toEqual({ status: "fehler", gestorben: 0 });
	});

	it("das PSN-Fenster bleibt uebersprungen und schreibt nichts", async () => {
		expect(await cron(undefined, CRON_PSN)).toHaveLength(0);
		expect(await laeufe()).toEqual([]);
		expect(await verlauf()).toEqual([]);
		expect(log).toEqual(["cron: PSN uebersprungen, NPSSO_KEY ist nicht gesetzt."]);
	});

	it.each([
		["das Wartungsfenster", CRON_WARTUNG],
		["ein unbekannter Ausdruck", "*/5 * * * *"],
	])("%s tut die Wartung und nur sie", async (_, ausdruck) => {
		expect(await cron(undefined, ausdruck)).toHaveLength(0);
		expect((await freigabe())?.s).toBe("erschienen");
		expect((await verlauf())[0]).toContain("bereich=wartung");
		expect(await laeufe()).toEqual([]);
		expect(await zugang()).toEqual({ status: "ok", gestorben: 0 });
	});
});

describe("mit einem anderen NPSSO_KEY als beim Speichern", () => {
	it("der Sync sagt es beim ersten Versuch und stempelt den Zugang nicht als gestorben", async () => {
		const { rufe, aufrufe } = anwendung(FALSCHER_KEY);
		expect(await rufe("/sync")).toMatchObject({
			status: 502,
			daten: { status: "fehler", weiter: false, meldung: UNLESBAR },
		});
		expect(await laeufe()).toEqual([{ status: "fehler", failed_attempts: 0, error_message: UNLESBAR }]);
		expect(await zugang()).toEqual({ status: "fehler", gestorben: 0 });
		expect(aufrufe).toHaveLength(0);
	});

	it("im Cron ein einziger Lauf; auch die Schritte danach nennen den Grund", async () => {
		for (let i = 0; i < 3; i++) expect(await cron(FALSCHER_KEY, CRON_PSN)).toHaveLength(0);
		expect(await laeufe()).toEqual([{ status: "fehler", failed_attempts: 0, error_message: UNLESBAR }]);
		expect(await zugang()).toEqual({ status: "fehler", gestorben: 0 });
		const zeilen = await verlauf();
		// Zeilen mit Meldung werden nicht verdichtet.
		expect(zeilen).toHaveLength(3);
		expect(zeilen[0]).toContain(`cron: nichts bereich=psn meldung="${UNLESBAR}"`);
		expect(zeilen[2]).toContain(`sync=fehler/abruf offset=0 meldung="${UNLESBAR}"`);
	});

	it("die Kaufliste antwortet mit dem Satz statt einer nackten 500", async () => {
		expect(await anwendung(FALSCHER_KEY).rufe("/sync/besitz")).toEqual({ status: 503, daten: { fehler: UNLESBAR } });
	});

	it("die Einzeltrophaeen nennen den Grund, und er bleibt stehen", async () => {
		await listeAnlegen();
		const { rufe } = anwendung(FALSCHER_KEY);
		expect(await rufe("/sync/trophaeen")).toEqual({
			status: 200,
			daten: { listen: 0, trophaeen: 0, offen: 1, gesamt: 1, meldung: UNLESBAR },
		});
		expect((await rufe("/sync/trophaeen", undefined, "GET")).daten.letzte).toMatchObject({ meldung: UNLESBAR });
	});

	it("ist nichts zu fuellen, nennt derselbe Knopf den Grund statt des Levels", async () => {
		expect(await anwendung(FALSCHER_KEY).rufe("/sync/trophaeen")).toMatchObject({
			status: 200,
			daten: { listen: 0, meldung: UNLESBAR },
		});
	});

	it("ein neu eingetragenes NPSSO heilt: alle drei Chiffrate sind neu, der Sync laeuft", async () => {
		const { rufe } = anwendung(FALSCHER_KEY);
		await rufe("/sync");
		expect((await rufe("/settings/npsso", { npsso: NPSSO })).status).toBe(200);

		const { credentials } = createRepositories(env.DB, FALSCHER_KEY);
		const zeile = await credentials.zeileLesen();
		expect((await credentials.npsso(zeile))?.offenlegen()).toBe(NPSSO);
		expect((await credentials.gueltigerRefreshToken(new Date(), zeile))?.offenlegen()).toBe(TOKEN_ANTWORT.refresh_token);
		expect((await credentials.gueltigerAccessToken(zeile))?.offenlegen()).toBe(TOKEN_ANTWORT.access_token);

		expect(await zugang()).toEqual({ status: "ok", gestorben: 0 });
		expect(await rufe("/sync")).toMatchObject({ status: 200, daten: { status: "laufend", phase: "normalisierung" } });
	});
});

describe("kein Geheimnis und kein Schluessel in Antwort, Datenbank oder Log", () => {
	it.each([
		["fehlt", undefined],
		["anderer", FALSCHER_KEY],
		["unbrauchbar", KAPUTTER_KEY],
	])("Schluessel %s", async (_, key) => {
		await listeAnlegen();
		const { rufe } = anwendung(key);
		const texte: string[] = [];
		for (const pfad of ["/sync", "/sync/besitz", "/sync/trophaeen"]) texte.push(JSON.stringify((await rufe(pfad)).daten));
		for (const ausdruck of [CRON_PSN, CRON_PSN, CRON_WARTUNG]) await cron(key, ausdruck);
		texte.push(...log, ...(await verlauf()), JSON.stringify(await laeufe()));

		const alles = texte.join("\n");
		// Sonst bewiese der Lauf nichts: Der Fehlerpfad muss gelaufen sein.
		expect(alles).toContain(key === FALSCHER_KEY ? UNLESBAR : FEHLT);
		for (const geheim of ["npsso-alt", "refresh-alt", "access-alt", env.NPSSO_KEY, FALSCHER_KEY, KAPUTTER_KEY]) {
			expect(alles).not.toContain(geheim);
		}
		expect(alles).not.toMatch(/\d+ Byte/);
	});
});
