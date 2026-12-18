import { env, SELF } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";

/**
 * Filter auf GET /api/games (Abschnitt 12).
 *
 * Semantik: Ein Spiel erscheint, wenn mindestens ein Release alle
 * Release-Filter zugleich erfuellt.
 */

const B = "https://example.com";
const hole = async (pfad: string) => (await SELF.fetch(`${B}${pfad}`)).json() as Promise<any>;
const titel = async (abfrage: string) =>
	((await hole(`/api/games?${abfrage}`)).spiele as Array<{ titel: string }>).map((s) => s.titel);

async function leeren() {
	await env.DB.batch(
		["physical_copy", "digital_entitlement", "trophy_progress", "release", "game"].map((t) =>
			env.DB.prepare(`DELETE FROM ${t}`),
		),
	);
}

let naechsteId = 1;

type ReleaseSpec = {
	platform: string;
	disc?: "ja" | "nein" | "unbekannt";
	exemplare?: number;
	digital?: string[];
	/** null = keine Trophaeenliste */
	trophaeen?: { pct: number; platinDefiniert?: boolean; platin?: boolean; zuletzt?: string } | null;
};

async function spiel(name: string, releases: ReleaseSpec[]): Promise<number> {
	const gameId = naechsteId++;
	await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)")
		.bind(gameId, name, name.toLowerCase())
		.run();

	for (const r of releases) {
		const releaseId = naechsteId++;
		await env.DB.prepare(
			"INSERT INTO release (id, game_id, platform, physical_release_status) VALUES (?, ?, ?, ?)",
		)
			.bind(releaseId, gameId, r.platform, r.disc ?? "unbekannt")
			.run();
		for (let i = 0; i < (r.exemplare ?? 0); i++) {
			await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(releaseId).run();
		}
		for (const q of r.digital ?? []) {
			await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, ?)")
				.bind(releaseId, q)
				.run();
		}
		if (r.trophaeen) {
			const t = r.trophaeen;
			await env.DB.prepare(
				"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, " +
					"icon_url, progress_pct, defined_platinum, earned_platinum, last_played_at, synced_at, release_id) " +
					"VALUES (?, 'trophy', ?, ?, ?, ?, ?, ?, ?, '2026-01-01', ?)",
			)
				.bind(
					`NPWR${releaseId}`,
					name,
					r.platform,
					`https://beispiel.invalid/${releaseId}.png`,
					t.pct,
					t.platinDefiniert === false ? 0 : 1,
					t.platin ? 1 : 0,
					t.zuletzt ?? null,
					releaseId,
				)
				.run();
		}
	}
	return gameId;
}

beforeEach(async () => {
	await leeren();
	naechsteId = 1;
});

describe("GET /api/games – Filter", () => {
	beforeEach(async () => {
		// Bloodborne: PS4, Disc im Regal, Platin erspielt, zuletzt 2024
		await spiel("Bloodborne", [
			{ platform: "PS4", exemplare: 1, disc: "ja", trophaeen: { pct: 100, platin: true, zuletzt: "2024-06-01T00:00:00Z" } },
		]);
		// Journey: PS3 digital (Plus), PS4 nie angefasst; kein Platin vorgesehen
		await spiel("Journey", [
			{ platform: "PS3", digital: ["plus"], trophaeen: { pct: 40, platinDefiniert: false, zuletzt: "2013-01-01T00:00:00Z" } },
			{ platform: "PS4", trophaeen: { pct: 0, platinDefiniert: false } },
		]);
		// GTA V: PS4-Disc UND PS5 digital gekauft, PS5 gespielt ohne Platin
		await spiel("Grand Theft Auto V", [
			{ platform: "PS4", exemplare: 1, trophaeen: { pct: 20, zuletzt: "2020-01-01T00:00:00Z" } },
			{ platform: "PS5", digital: ["kauf"], trophaeen: { pct: 60, zuletzt: "2025-12-24T00:00:00Z" } },
		]);
		// Regalleiche: zwei PS3-Discs, nie gestartet, keine Trophaeenliste
		await spiel("Ico", [{ platform: "PS3", exemplare: 2, trophaeen: null }]);
		// Nur digital, Disc existiert laut Status nicht
		await spiel("Journey Collector", [{ platform: "PS4", disc: "nein", digital: ["kauf", "plus"], trophaeen: { pct: 5 } }]);
	});

	it("ohne Filter: alle, nach Sortiertitel", async () => {
		const a = await hole("/api/games");
		expect(a.gesamt).toBe(5);
		expect(a.spiele.map((s: any) => s.titel)).toEqual([
			"Bloodborne", "Grand Theft Auto V", "Ico", "Journey", "Journey Collector",
		]);
	});

	it("platform", async () => {
		expect(await titel("platform=PS5")).toEqual(["Grand Theft Auto V"]);
		expect(await titel("platform=PS3")).toEqual(["Ico", "Journey"]);
	});

	it("platform nimmt mehrere Werte (Chip-Filter, Stufe 19)", async () => {
		// ODER-Auswahl: ein Spiel erscheint, wenn eines seiner Releases passt.
		expect(await titel("platform=PS3,PS5")).toEqual(["Grand Theft Auto V", "Ico", "Journey"]);
		// Zusammen mit einem zweiten Filter gilt weiter: dasselbe Release muss
		// beide Bedingungen erfuellen.
		expect(await titel("platform=PS4,PS5&owned=physisch")).toEqual(["Bloodborne", "Grand Theft Auto V"]);
		// Unbekannte Werte fallen einzeln heraus, der Rest greift.
		expect(await titel("platform=XBOX,PS5")).toEqual(["Grand Theft Auto V"]);
		// Bleibt nichts uebrig, gilt der Filter als nicht gesetzt.
		expect(await titel("platform=XBOX,SWITCH")).toEqual(
			["Bloodborne", "Grand Theft Auto V", "Ico", "Journey", "Journey Collector"],
		);
	});

	it("owned", async () => {
		expect(await titel("owned=physisch")).toEqual(["Bloodborne", "Grand Theft Auto V", "Ico"]);
		expect(await titel("owned=digital")).toEqual(["Grand Theft Auto V", "Journey", "Journey Collector"]);
		// 'beide' verlangt beides am selben Release - GTA V hat es auf getrennten
		expect(await titel("owned=beide")).toEqual([]);
		// 'keins': mindestens ein Release ohne jeden Besitz
		expect(await titel("owned=keins")).toEqual(["Journey"]);
	});

	it("played", async () => {
		expect(await titel("played=nein")).toEqual(["Ico", "Journey"]);
		expect(await titel("played=ja")).toEqual(["Bloodborne", "Grand Theft Auto V", "Journey", "Journey Collector"]);
	});

	it("platinum ist dreiwertig", async () => {
		expect(await titel("platinum=ja")).toEqual(["Bloodborne"]);
		expect(await titel("platinum=nein")).toEqual(["Grand Theft Auto V", "Journey Collector"]);
		// Ico hat keine Liste, Journey keine Platin-Trophaee: beide "nicht verfuegbar"
		expect(await titel("platinum=nichtverfuegbar")).toEqual(["Ico", "Journey"]);
	});

	it("physicalAvailable", async () => {
		expect(await titel("physicalAvailable=ja")).toEqual(["Bloodborne"]);
		expect(await titel("physicalAvailable=nein")).toEqual(["Journey Collector"]);
		expect(await titel("physicalAvailable=unbekannt")).toEqual(["Grand Theft Auto V", "Ico", "Journey"]);
	});

	it("search sucht im Titel, unabhaengig von Gross- und Kleinschreibung", async () => {
		expect(await titel("search=JOURN")).toEqual(["Journey", "Journey Collector"]);
		expect(await titel("search=xyz")).toEqual([]);
	});

	it("search uebergeht Apostrophe, gerade und typografische (19.09.2026)", async () => {
		await spiel("Assassin's Creed II", [{ platform: "PS3", trophaeen: { pct: 10 } }]);
		await spiel("Marvel\u2019s Spider-Man", [{ platform: "PS4", trophaeen: { pct: 10 } }]);
		expect(await titel("search=assassins")).toEqual(["Assassin's Creed II"]);
		expect(await titel("search=assassin's")).toEqual(["Assassin's Creed II"]);
		expect(await titel("search=marvels")).toEqual(["Marvel\u2019s Spider-Man"]);
		expect(await titel("search=marvel%E2%80%99s")).toEqual(["Marvel\u2019s Spider-Man"]);
	});

	it("kombiniert Filter auf Release-Ebene", async () => {
		// GTA V hat eine PS4-Disc, aber die PS5 ist digital
		expect(await titel("platform=PS5&owned=physisch")).toEqual([]);
		expect(await titel("platform=PS4&owned=physisch")).toEqual(["Bloodborne", "Grand Theft Auto V"]);
		expect(await titel("owned=digital&played=ja&platinum=nein")).toEqual(["Grand Theft Auto V", "Journey Collector"]);
	});

	it("ignoriert unbekannte Filterwerte statt 400", async () => {
		const antwort = await SELF.fetch(`${B}/api/games?owned=egal&platform=XBOX`);
		expect(antwort.status).toBe(200);
		expect((await antwort.json() as any).gesamt).toBe(5);
	});

	it("sort=zuletzt: zuletzt gespielt zuerst, nie gespielte am Ende", async () => {
		expect(await titel("sort=zuletzt")).toEqual([
			"Grand Theft Auto V", "Bloodborne", "Journey", "Ico", "Journey Collector",
		]);
	});

	it("sort=wertung, sort=kritik und sort=release: beste bzw. neueste zuerst, ohne Wert in beiden Richtungen am Ende (Stufe 20e-b, 20k)", async () => {
		await env.DB.batch([
			env.DB.prepare("UPDATE game SET critic_score = 92, user_score = 88, release_date = '2015-03-24' WHERE title = 'Bloodborne'"),
			env.DB.prepare("UPDATE game SET critic_score = 92, user_score = 80 WHERE title = 'Journey'"),
			env.DB.prepare("UPDATE game SET critic_score = 90, user_score = 88, release_date = '2001-09-24' WHERE title = 'Ico'"),
			env.DB.prepare("UPDATE game SET release_date = '2013-09-17' WHERE title = 'Grand Theft Auto V'"),
		]);
		// `wertung` ist seit 20k die Spielerwertung; Gleichstand (88) entscheidet der Titel, und der dreht sich nicht mit.
		expect(await titel("sort=wertung")).toEqual(["Bloodborne", "Ico", "Journey", "Grand Theft Auto V", "Journey Collector"]);
		expect(await titel("sort=wertung&richtung=auf")).toEqual(["Journey", "Bloodborne", "Ico", "Grand Theft Auto V", "Journey Collector"]);
		// `kritik` ist die Kritikerwertung (bis 20k unter `wertung`).
		expect(await titel("sort=kritik")).toEqual(["Bloodborne", "Journey", "Ico", "Grand Theft Auto V", "Journey Collector"]);
		expect(await titel("sort=kritik&richtung=auf")).toEqual(["Ico", "Bloodborne", "Journey", "Grand Theft Auto V", "Journey Collector"]);
		expect(await titel("sort=release")).toEqual(["Bloodborne", "Grand Theft Auto V", "Ico", "Journey", "Journey Collector"]);
		expect(await titel("sort=release&richtung=auf")).toEqual(["Ico", "Grand Theft Auto V", "Bloodborne", "Journey", "Journey Collector"]);
	});

	it("liefert die Werte, nach denen sortiert wird - fehlende als null, nicht als fehlender Schluessel (f2n)", async () => {
		await env.DB.batch([
			env.DB.prepare("DELETE FROM psn_played_title"),
			env.DB.prepare("UPDATE game SET release_date = '2027-03-12', release_status = 'angekuendigt' WHERE title = 'Bloodborne'"),
			env.DB.prepare(
				"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, play_count, release_id, synced_at) " +
					"SELECT 'CUSA00001', 'Bloodborne', 'PS4', 7200, 1, r.id, '2026-01-01' FROM release r JOIN game g ON g.id = r.game_id WHERE g.title = 'Bloodborne'",
			),
		]);
		const mit = (await hole("/api/games?search=Bloodborne")).spiele[0];
		expect(mit).toMatchObject({ erscheinungsdatum: "2027-03-12", releaseStatus: "angekuendigt", spielzeitSekunden: 7200 });
		// `toMatchObject` mit null verlangt den Schluessel: undefined faellt durch.
		const ohne = (await hole("/api/games?search=Ico")).spiele[0];
		expect(ohne).toMatchObject({ erscheinungsdatum: null, releaseStatus: "unbekannt", spielzeitSekunden: null });
		await env.DB.prepare("DELETE FROM psn_played_title").run();
	});

	it("blaettert und zaehlt gesamt ueber alle Seiten", async () => {
		const a = await hole("/api/games?limit=2&offset=2");
		expect(a.gesamt).toBe(5);
		expect(a.spiele.map((s: any) => s.titel)).toEqual(["Ico", "Journey"]);
	});

	it("liefert je Release Besitz, Fortschritt und Platin dreiwertig", async () => {
		const a = await hole("/api/games?search=Grand");
		const gta = a.spiele[0];
		expect(gta.bild).toMatch(/\.png$/);
		expect(gta.zuletztGespielt).toBe("2025-12-24T00:00:00Z");
		expect(gta.releases).toEqual([
			expect.objectContaining({ plattform: "PS4", exemplare: 1, digital: [], fortschritt: 20, platin: "offen" }),
			expect.objectContaining({
				plattform: "PS5",
				exemplare: 0,
				// Seit Stufe 18c nennt die Antwort auch die Herkunft: Nur eigene
				// Eintraege bekommen in der Oberflaeche ein Loeschkreuz.
				digital: [{ quelle: "kauf", herkunft: "nutzer" }],
				fortschritt: 60,
			}),
		]);

		const ico = (await hole("/api/games?search=Ico")).spiele[0];
		expect(ico.bild).toBeNull();
		expect(ico.releases[0]).toMatchObject({ exemplare: 2, fortschritt: null, platin: null });

		const journey = (await hole("/api/games?search=Journey&platform=PS3")).spiele[0];
		expect(journey.releases[0]).toMatchObject({
			plattform: "PS3",
			platin: "nicht_verfuegbar",
			digital: [{ quelle: "plus", herkunft: "nutzer" }],
		});
	});
});

describe("GET /api/games – eindeutige Reihenfolge (Stufe 22)", () => {
	/**
	 * Endlos-Scrollen haengt Block an Block. Stehen gleiche Werte an einer
	 * Blockgrenze, darf SQLite sie zwischen zwei Abfragen anders ordnen - ein
	 * Spiel kaeme doppelt, ein anderes gar nicht. Deshalb ist `g.id` der
	 * letzte Schluessel. Geprueft in Bloecken zu einem Spiel, in beiden
	 * Richtungen: Absteigend nach Titel liest SQLite den Index rueckwaerts, und
	 * ohne `g.id` kaemen gleiche Titel dann mit absteigender Id.
	 */
	it("ordnet gleiche Werte nach der Id - in jeder Sortierung und Richtung", async () => {
		await leeren();
		const ids: number[] = [];
		// Je eine Disc: Ein leerer Release gehoert seit f1p nicht zur Sammlung.
		for (let i = 0; i < 3; i++) ids.push(await spiel("Gleich", [{ platform: "PS4", exemplare: 1 }]));
		await env.DB.prepare("UPDATE game SET user_score = 80").run();

		for (const abfrage of ["", "richtung=ab", "sort=wertung", "sort=wertung&richtung=auf"]) {
			const gesehen: number[] = [];
			for (let offset = 0; offset < 3; offset++) {
				const seite = await hole(`/api/games?limit=1&offset=${offset}&${abfrage}`);
				gesehen.push(seite.spiele[0].id);
			}
			expect(gesehen, abfrage || "titel").toEqual(ids);
		}
	});
});
