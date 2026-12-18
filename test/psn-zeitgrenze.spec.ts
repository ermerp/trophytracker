import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRepositories } from "../src/db";
import { Geheimnis } from "../src/domain/secret";
import { erstellePsnClient, PSN_ZEITGRENZE_MS, PsnAbrufError, type PsnClient } from "../src/psn/client";
import { syncSchritt, type Anmeldung } from "../src/sync/run";
import { TOKEN_ANTWORT, fakeFetch, jsonAntwort, redirectAntwort } from "./psn-fake";

/**
 * Refactoring p: Jeder Abruf bei Sony hat eine Zeitgrenze, und eine
 * Zeitueberschreitung ist voruebergehend - nie eine Ablehnung des Zugangs.
 * Kein Test wartet die echten zehn Sekunden: Der Abbruch wird nachgebaut.
 */

const SATZ = "PSN hat nicht rechtzeitig geantwortet.";
const GEHEIM = new Geheimnis("geheim-markierung");
const zuLangsam = () => new DOMException("https://sony.test/?token=geheim-markierung", "TimeoutError");

/** Eine 200-Antwort, deren Koerper mitten im Lesen abbricht. */
const koerperHaengt = () =>
	new Response(
		new ReadableStream({
			start(c) {
				c.enqueue(new TextEncoder().encode('{"a":'));
			},
			pull(c) {
				c.error(zuLangsam());
			},
		}),
		{ status: 200 },
	);

type Abruf = { muster: RegExp; ruf: (psn: PsnClient) => Promise<unknown>; ohneKoerper?: true };

/**
 * Jede Methode des Clients, die zu Sony geht. Die drei Abrufe ueber
 * `trophyJson` neben `holeTrophySummary` stehen mit da, damit die Liste
 * vollstaendig ist - das prueft der erste Test.
 */
const ABRUFE: Record<keyof PsnClient, Abruf> = {
	tokenAusRefresh: { muster: /oauth\/token/, ruf: (p) => p.tokenAusRefresh(GEHEIM) },
	// Der Authorize-Schritt liest nur den Location-Header, nie den Koerper.
	tokenAusNpsso: { muster: /oauth\/authorize/, ruf: (p) => p.tokenAusNpsso(GEHEIM), ohneKoerper: true },
	holeTrophyTitlesSeite: { muster: /trophyTitles/, ruf: (p) => p.holeTrophyTitlesSeite(GEHEIM, 0, 100) },
	holeTrophaeen: { muster: /trophies/, ruf: (p) => p.holeTrophaeen(GEHEIM, "NPWR1", "trophy") },
	holeTrophaeenStand: { muster: /trophies/, ruf: (p) => p.holeTrophaeenStand(GEHEIM, "NPWR1", "trophy") },
	holeTrophaeenGruppen: { muster: /trophyGroups/, ruf: (p) => p.holeTrophaeenGruppen(GEHEIM, "NPWR1", "trophy") },
	holeTrophySummary: { muster: /trophySummary/, ruf: (p) => p.holeTrophySummary(GEHEIM) },
	holeGespielteSeite: { muster: /gamelist\/v2/, ruf: (p) => p.holeGespielteSeite(GEHEIM, 0, 100) },
	holeKaeufeSeite: { muster: /graphql/, ruf: (p) => p.holeKaeufeSeite(GEHEIM, 0, 50) },
};
const FAELLE = Object.entries(ABRUFE) as Array<[keyof PsnClient, Abruf]>;

const werfen = (fehler: unknown) => () => {
	throw fehler;
};

async function fehlerVon(ruf: Promise<unknown>): Promise<unknown> {
	return ruf.then(
		() => null,
		(f: unknown) => f,
	);
}

function erwarteZeitueberschreitung(fehler: unknown) {
	expect(fehler).toBeInstanceOf(PsnAbrufError);
	expect((fehler as Error).message).toBe(SATZ);
	// Auch nicht als `cause`: Die Ursache kann URL und Token zitieren.
	expect((fehler as Error).cause).toBeUndefined();
}

afterEach(() => vi.restoreAllMocks());

describe("Zeitgrenze an jedem Abruf (Refactoring p)", () => {
	it("die Liste unten nennt jede Methode des Clients", () => {
		expect(Object.keys(ABRUFE).sort()).toEqual(Object.keys(erstellePsnClient()).sort());
	});

	it.each(FAELLE)("%s uebergibt das Signal mit PSN_ZEITGRENZE_MS", async (_name, { muster, ruf }) => {
		const signal = new AbortController().signal;
		const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(signal);
		const { fetch, aufrufe } = fakeFetch([[muster, () => new Response("nein", { status: 500 })]]);

		await fehlerVon(ruf(erstellePsnClient(fetch)));

		expect(aufrufe).toHaveLength(1);
		expect(aufrufe[0].url).toMatch(muster);
		expect(aufrufe[0].init?.signal).toBe(signal);
		expect(timeout).toHaveBeenCalledWith(PSN_ZEITGRENZE_MS);
	});

	it("auch der Token-Tausch nach dem Authorize-Schritt traegt ein Signal", async () => {
		const { fetch, aufrufe } = fakeFetch([
			[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
			[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
		]);
		await erstellePsnClient(fetch).tokenAusNpsso(GEHEIM);

		expect(aufrufe).toHaveLength(2);
		for (const a of aufrufe) expect(a.init?.signal).toBeInstanceOf(AbortSignal);
		// Methode und Weiterleitung ueberleben den Helfer.
		expect(aufrufe[0].init?.redirect).toBe("manual");
		expect(aufrufe[1].init?.method).toBe("POST");
	});

	it.each(FAELLE)("%s: keine Antwort ist ein PsnAbrufError mit festem Satz", async (_name, { muster, ruf }) => {
		const { fetch } = fakeFetch([[muster, werfen(zuLangsam())]]);
		erwarteZeitueberschreitung(await fehlerVon(ruf(erstellePsnClient(fetch))));
	});

	it.each(FAELLE.filter(([, a]) => !a.ohneKoerper))(
		"%s: ein Abbruch beim Lesen des Koerpers ergibt denselben Fehler",
		async (_name, { muster, ruf }) => {
			const { fetch } = fakeFetch([[muster, koerperHaengt]]);
			erwarteZeitueberschreitung(await fehlerVon(ruf(erstellePsnClient(fetch))));
		},
	);

	it("ein AbortError zaehlt ebenso, ein anderer Netzfehler geht unveraendert durch", async () => {
		const mit = (f: unknown) => erstellePsnClient(fakeFetch([[/trophySummary/, werfen(f)]]).fetch);
		erwarteZeitueberschreitung(await fehlerVon(mit(new DOMException("x", "AbortError")).holeTrophySummary(GEHEIM)));

		const netz = new TypeError("Network connection lost.");
		expect(await fehlerVon(mit(netz).holeTrophySummary(GEHEIM))).toBe(netz);
	});
});

describe("Zeitueberschreitung im Sync (Refactoring p)", () => {
	const repos = () => createRepositories(env.DB, env.NPSSO_KEY);

	beforeEach(async () => {
		await env.DB.batch([
			env.DB.prepare("DELETE FROM psn_raw_response"),
			env.DB.prepare("DELETE FROM psn_sync_run"),
			env.DB.prepare("DELETE FROM psn_credentials"),
			env.DB.prepare("DELETE FROM psn_zugang"),
		]);
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
	});

	it.each([
		["beim Warten", werfen(zuLangsam())],
		["beim Lesen des Koerpers", koerperHaengt],
	])("Refresh %s: kein NPSSO-Rueckfall, Zugang bleibt, Lauf bleibt laufend", async (_wo, token) => {
		await repos().credentials.refreshTokenSpeichern(
			new Geheimnis("refresh-test"),
			new Date(Date.now() + 10 * 86_400_000).toISOString(),
		);
		const vorher = (await repos().credentials.anzeige()).status;
		const { fetch, aufrufe } = fakeFetch([
			[/oauth\/token/, token],
			[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
		]);
		const gemeldet: Anmeldung[] = [];

		const ergebnis = await syncSchritt(repos(), erstellePsnClient(fetch), { melder: (a) => gemeldet.push(a) });

		expect(ergebnis).toMatchObject({ status: "laufend", weiter: false, meldung: SATZ, fehlversuche: 1 });
		expect(aufrufe.map((a) => new URL(a.url).pathname)).toEqual(["/api/authz/v3/oauth/token"]);
		expect(gemeldet).toEqual([{ weg: "gescheitert", grund: "fehler" }]);
		expect((await repos().credentials.anzeige()).status).toBe(vorher);
		expect(vorher).not.toBe("abgelaufen");
		expect(await env.DB.prepare("SELECT status, failed_attempts, error_message FROM psn_sync_run").all()).toMatchObject({
			results: [{ status: "laufend", failed_attempts: 1, error_message: SATZ }],
		});
	});
});
