import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { fakeIgdb, spielRoh } from "./igdb-fake";
import { zaehlendeDb } from "./d1-zaehler";
import { fakeFetch } from "./psn-fake";

/**
 * Absichten (Abschnitt 5, Stufe 10): Repository und Routen /api/plans gegen
 * die lokale D1. Der IGDB-Client ist nachgebaut; nichts geht ins Netz.
 */

const B = "https://example.com";
const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const psnStumm = () => erstellePsnClient(fakeFetch([]).fetch);

function app(igdb = fakeIgdb([[]]).client) {
	return createApp(psnStumm, () => igdb);
}

/**
 * Die Antwortformen, die diese Tests lesen - **keine** vollstaendigen
 * Schablonen der Routen, nur die Felder, auf die hier zugesichert wird. Ohne
 * sie gibt `.json()` `unknown` und jede Zusicherung braeuchte eine eigene
 * Behauptung.
 */
type PlanEintrag = { id: number; titel: string; imBesitz: boolean } & Record<string, unknown>;
type PlanListe = { sortierung: string; suche: string; plattformen: string[]; eintraege: PlanEintrag[] };
type Sammlung = { gesamt: number; spiele: Array<{ releases: Array<{ plattform: string }> }> };
type Spieldetail = { plaene: unknown[] };
/** Die Antwort von POST /api/plans (5.2). */
type NeuerEintrag = { id: number; spielId: number; releaseId: number | null } & Record<string, unknown>;

const hole = async <T = PlanListe>(a: ReturnType<typeof app>, pfad: string): Promise<T> =>
	(await (await a.request(`${B}${pfad}`, {}, env)).json()) as T;
const sende = (a: ReturnType<typeof app>, method: string, pfad: string, koerper?: unknown) =>
	a.request(
		`${B}${pfad}`,
		{
			method,
			headers: { "content-type": "application/json" },
			body: koerper === undefined ? undefined : JSON.stringify(koerper),
		},
		env,
	);

/**
 * `sende` plus `.json()` - das Muster `await (await sende(...)).json()` kam an
 * einem Dutzend Stellen vor. Vorgabetyp ist die Antwort von POST/PATCH
 * /api/plans, weil das jedes Mal die gerufene Route ist.
 */
const sendeJson = async <T = NeuerEintrag>(...args: Parameters<typeof sende>): Promise<T> =>
	(await (await sende(...args)).json()) as T;

async function spiel(id: number, titel: string, plattformen: string[], felder: Record<string, unknown> = {}) {
	const spalten = ["id", "title", "sort_title", ...Object.keys(felder)];
	await env.DB.prepare(`INSERT INTO game (${spalten.join(", ")}) VALUES (${spalten.map(() => "?").join(", ")})`)
		.bind(id, titel, titel.toLowerCase(), ...Object.values(felder))
		.run();
	const ids: number[] = [];
	for (const p of plattformen) {
		const r = await env.DB.prepare("INSERT INTO release (game_id, platform) VALUES (?, ?) RETURNING id")
			.bind(id, p)
			.first<{ id: number }>();
		ids.push(r!.id);
	}
	return ids;
}

const zeile = (id: number) => env.DB.prepare("SELECT * FROM plan_entry WHERE id = ?").bind(id).first<Record<string, unknown>>();

beforeEach(async () => {
	await env.DB.batch(
		["plan_entry", "igdb_candidate", "trophy_progress", "physical_copy", "digital_entitlement", "play_status", "release", "game"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
	);
});

describe("PlanRepository", () => {
	it("legt an, liest mit Spieldaten und aendert nur die uebergebenen Felder", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"], { critic_score: 91, cover_url: "c.jpg" });
		const r = repos().plan;
		const id = await r.anlegen("wunsch", { releaseId: ps4 }, "manuell", { note: "Disc" });

		const z = await r.eintrag(id);
		expect(z).toMatchObject({
			kind: "wunsch", release_id: ps4, game_id: null, spiel_id: 1, titel: "Bloodborne",
			platform: "PS4", critic_score: 91, cover_url: "c.jpg", is_favorite: 0, note: "Disc",
			origin: "manuell", status: "offen", resolved_at: null,
		});

		expect(await r.aendern(id, { isFavorite: true })).toBe(true);
		expect(await zeile(id)).toMatchObject({ is_favorite: 1, note: "Disc" });
		expect(await r.aendern(id, {})).toBe(true);
		expect(await r.aendern(999, { isFavorite: true })).toBe(false);
	});

	it("setzt resolved_at beim Erledigen und nimmt es beim Wiederoeffnen zurueck", async () => {
		await spiel(1, "Bloodborne", []);
		const r = repos().plan;
		const id = await r.anlegen("wunsch", { gameId: 1 }, "manuell");

		await r.aendern(id, { status: "erledigt" });
		expect((await zeile(id))!.resolved_at).toEqual(expect.any(String));
		expect(await r.liste("wunsch", "offen")).toHaveLength(0);
		expect(await r.liste("wunsch", "alle")).toHaveLength(1);

		await r.aendern(id, { status: "offen" });
		expect((await zeile(id))!.resolved_at).toBeNull();
	});

	it("Duplikat: Spiel und Release sind zwei Aussagen, dasselbe Release nicht", async () => {
		const [ps4, ps5] = await spiel(1, "Bloodborne", ["PS4", "PS5"]);
		const r = repos().plan;
		const amSpiel = await r.anlegen("wunsch", { gameId: 1 }, "manuell");
		const amPs4 = await r.anlegen("wunsch", { releaseId: ps4 }, "manuell");

		expect(await r.offenerEintrag("wunsch", { gameId: 1 })).toBe(amSpiel);
		expect(await r.offenerEintrag("wunsch", { releaseId: ps4 })).toBe(amPs4);
		expect(await r.offenerEintrag("wunsch", { releaseId: ps5 })).toBeNull();
		expect(await r.offenerEintrag("todo", { releaseId: ps4 })).toBeNull();
		expect(await r.offenerEintrag("wunsch", { titleRaw: "x" })).toBeNull();

		// Ein erledigter Eintrag blockiert nicht.
		await r.aendern(amPs4, { status: "erledigt" });
		expect(await r.offenerEintrag("wunsch", { releaseId: ps4 })).toBeNull();
	});

	it("offeneFuerSpiel findet Eintraege am Spiel und an seinen Releases", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		await spiel(2, "Anderes", ["PS4"]);
		const r = repos().plan;
		await r.anlegen("wunsch", { gameId: 1 }, "manuell");
		await r.anlegen("todo", { releaseId: ps4 }, "triage");
		const fremd = await r.anlegen("wunsch", { gameId: 2 }, "manuell");
		await r.aendern(fremd, { status: "verworfen" });

		const offen = await r.offeneFuerSpiel(1);
		expect(offen.map((z) => [z.kind, z.spiel_id])).toEqual([["wunsch", 1], ["todo", 1]]);
		expect(await r.offeneFuerSpiel(2)).toHaveLength(0);
	});

	it("haelt ein Spiel ohne Release, solange ein offener Wunsch daran haengt", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		const r = repos();
		const id = await r.plan.anlegen("wunsch", { gameId: 1 }, "manuell");

		expect(await r.games.releaseLoeschen(ps4)).toMatchObject({ spielGeloescht: false });
		expect(await r.games.spielExistiert(1)).toBe(true);
		expect(await zeile(id)).not.toBeNull();

		// Ein erledigter Wunsch ist Historie und haelt das Spiel ebenfalls
		// (Stufe 12, Entscheidung des Nutzers vom 15.09.2026).
		await r.plan.aendern(id, { status: "erledigt" });
		const [neu] = await spiel(2, "Zweites", ["PS4"]);
		await env.DB.prepare("UPDATE release SET game_id = 1 WHERE id = ?").bind(neu).run();
		expect(await r.games.releaseLoeschen(neu)).toMatchObject({ spielGeloescht: false });
		expect(await r.games.spielExistiert(1)).toBe(true);

		// Erst ohne jeden Eintrag faellt das leere Spiel weg.
		await r.plan.loeschen(id);
		const [dritt] = await spiel(3, "Drittes", ["PS4"]);
		await env.DB.prepare("UPDATE release SET game_id = 1 WHERE id = ?").bind(dritt).run();
		expect(await r.games.releaseLoeschen(dritt)).toMatchObject({ spielGeloescht: true });
		expect(await r.games.spielExistiert(1)).toBe(false);
	});

	it("haengt To-Do ans Ende, laesst Backlog ohne Position und ordnet neu (Stufe 12)", async () => {
		const [a, b, c] = await spiel(1, "Bloodborne", ["PS3", "PS4", "PS5"]);
		const r = repos().plan;
		const erster = await r.anlegen("todo", { releaseId: a }, "manuell");
		const zweiter = await r.anlegen("todo", { releaseId: b }, "manuell");
		const backlog = await r.anlegen("backlog", { releaseId: c }, "manuell");
		expect((await zeile(erster))!.position).toBe(1);
		expect((await zeile(zweiter))!.position).toBe(2);
		expect((await zeile(backlog))!.position).toBeNull();

		// Hochziehen haengt ans Ende, zurueck ins Backlog nimmt die Position weg.
		await r.aendern(backlog, { kind: "todo" });
		expect((await zeile(backlog))!.position).toBe(3);
		await r.aendern(erster, { kind: "backlog" });
		expect((await zeile(erster))!.position).toBeNull();

		// Erledigt behaelt die Position, wieder oeffnen aendert sie nicht.
		await r.aendern(zweiter, { status: "erledigt" });
		await r.aendern(zweiter, { status: "offen" });
		expect((await zeile(zweiter))!.position).toBe(2);

		expect(await r.neuOrdnen("todo", [backlog, zweiter])).toBe(2);
		expect((await r.liste("todo", "offen")).map((z) => z.id)).toEqual([backlog, zweiter]);
		expect((await zeile(backlog))!.position).toBe(1);
		// Eine Id, die kein offener To-Do-Eintrag ist: nichts wird geschrieben.
		expect(await r.neuOrdnen("todo", [zweiter, erster])).toBeNull();
		expect((await zeile(backlog))!.position).toBe(1);
	});

	it("legt einen abgelehnten Kandidaten verworfen an und liest die Kandidaten aus der View", async () => {
		const [ps4, ps5] = await spiel(1, "Bloodborne", ["PS4", "PS5"], { cover_url: "c.jpg", critic_score: 91 });
		await env.DB.batch([
			env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(ps4),
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'kauf')").bind(ps5),
		]);
		const r = repos().plan;
		expect((await r.backlogKandidaten()).map((k) => k.release_id)).toEqual([ps4, ps5]);
		expect((await r.backlogKandidaten())[0]).toMatchObject({ game_id: 1, title: "Bloodborne", cover_url: "c.jpg", critic_score: 91, platform: "PS4" });

		const id = await r.anlegen("backlog", { releaseId: ps4 }, "manuell", { status: "verworfen" });
		expect(await zeile(id)).toMatchObject({ status: "verworfen", resolved_at: expect.any(String), position: null });
		expect((await r.backlogKandidaten()).map((k) => k.release_id)).toEqual([ps5]);
		// Entfernen macht ihn wieder zum Kandidaten.
		await r.loeschen(id);
		expect(await r.backlogKandidaten()).toHaveLength(2);
	});
});

describe("GET /api/plans", () => {
	it("verlangt kind, sortiert Favoriten zuerst und dann nach Spielerwertung, ohne Wertung ans Ende", async () => {
		// Spieler- und Kritikerwertung laufen gegeneinander, damit jede Sortierung zeigt, welche sie nimmt (20k).
		await spiel(1, "Gut", [], { critic_score: 90, user_score: 70, release_date: "2030-01-01" });
		await spiel(2, "Unbewertet", []);
		await spiel(3, "Favorit", [], { critic_score: 60, user_score: 85, release_date: "2015-05-05" });
		const r = repos().plan;
		await r.anlegen("wunsch", { gameId: 1 }, "manuell");
		await r.anlegen("wunsch", { gameId: 2 }, "manuell");
		await r.anlegen("wunsch", { gameId: 3 }, "manuell", { isFavorite: true });
		await r.anlegen("wunsch", { titleRaw: "Freitext" }, "manuell");
		await r.anlegen("todo", { gameId: 1 }, "manuell");

		const a = app();
		expect((await a.request(`${B}/api/plans`, {}, env)).status).toBe(400);

		const titel = (l: { eintraege: Array<{ titel: string }> }) => l.eintraege.map((e) => e.titel);
		const liste = await hole(a, "/api/plans?kind=wunsch");
		expect(liste.sortierung).toBe("favorit");
		expect(titel(liste)).toEqual(["Favorit", "Gut", "Freitext", "Unbewertet"]);
		expect(liste.eintraege[0]).not.toHaveProperty("rang");
		expect(liste.eintraege[0]).not.toHaveProperty("prioritaet");

		expect(titel(await hole(a, "/api/plans?kind=wunsch&sort=wertung"))).toEqual(["Favorit", "Gut", "Freitext", "Unbewertet"]);
		expect(titel(await hole(a, "/api/plans?kind=wunsch&sort=kritik"))).toEqual(["Gut", "Favorit", "Freitext", "Unbewertet"]);
		expect(titel(await hole(a, "/api/plans?kind=wunsch&sort=titel"))).toEqual(["Favorit", "Freitext", "Gut", "Unbewertet"]);
		expect(titel(await hole(a, "/api/plans?kind=wunsch&sort=release"))).toEqual(["Gut", "Favorit", "Freitext", "Unbewertet"]);
		expect((await hole(a, "/api/plans?kind=wunsch&favorit=1")).eintraege).toHaveLength(1);
	});

	it("filtert nach Plattformen; 'ohne' ist seit Stufe 19d kein Wert mehr", async () => {
		const [ps4] = await spiel(1, "Auf PS4", ["PS4", "PS5"]);
		await spiel(2, "Am Spiel", ["PS3"]);
		const r = repos().plan;
		await r.anlegen("wunsch", { releaseId: ps4 }, "manuell");
		await r.anlegen("wunsch", { gameId: 2 }, "manuell");
		await r.anlegen("wunsch", { titleRaw: "Freitext" }, "manuell");
		const a = app();
		const titel = (l: { eintraege: Array<{ titel: string }> }) => l.eintraege.map((e) => e.titel);
		expect(titel(await hole(a, "/api/plans?kind=wunsch&plattform=PS4"))).toEqual(["Auf PS4"]);
		// 'ohne' wird wie jeder unbekannte Wert ignoriert, nicht als Filter
		// verstanden: Seit Stufe 19d haengt jeder neue Eintrag an einem Release.
		expect(titel(await hole(a, "/api/plans?kind=wunsch&plattform=ohne"))).toHaveLength(3);
		expect(titel(await hole(a, "/api/plans?kind=wunsch&plattform=PS4,ohne"))).toEqual(["Auf PS4"]);
		expect(titel(await hole(a, "/api/plans?kind=wunsch&plattform=PS3"))).toEqual([]);
		// Unbekannte Werte werden ignoriert, nicht mit 400 beantwortet.
		expect(titel(await hole(a, "/api/plans?kind=wunsch&plattform=Switch"))).toHaveLength(3);
	});
});

describe("POST /api/plans", () => {
	/**
	 * Drei Faelle, die auseinandergehalten werden muessen (Stufe 19d): Ein
	 * FEHLENDER Schluessel heisst "auto" - die neueste Plattform, die
	 * ausdrueckliche Ausnahme vom 15.09.2026. Ein ausdrueckliches null und ein
	 * leerer Text heissen "ohne Plattform", und das gibt es nicht mehr.
	 *
	 * Im JSON sind das undefined und null; ein `?? "auto"` wuerde beide gleich
	 * behandeln und damit still einen Wert schreiben, wo der Aufrufer "ohne"
	 * gesagt hat. Deshalb steht hier je ein Test.
	 */
	it("nimmt ohne Angabe die neueste Plattform des Spiels", async () => {
		await spiel(1, "Bloodborne", ["PS4", "PS3"]);
		const auto = await sende(app(), "POST", "/api/plans", { art: "wunsch", spielId: 1 });
		expect(auto.status).toBe(201);
		expect(await auto.json()).toMatchObject({
			art: "wunsch", spielId: 1, plattform: "PS4", favorit: false, herkunft: "manuell", spielAngelegt: false,
		});
	});

	it("weist ein ausdrueckliches null als Plattform mit 400 ab", async () => {
		await spiel(1, "Bloodborne", ["PS4", "PS3"]);
		const antwort = await sende(app(), "POST", "/api/plans", { art: "wunsch", spielId: 1, plattform: null });
		expect(antwort.status).toBe(400);
		expect(await antwort.json()).toMatchObject({ fehler: "Ein Eintrag braucht eine Plattform." });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM plan_entry").first<{ n: number }>()).toMatchObject({ n: 0 });
	});

	it("weist einen leeren Text als Plattform mit 400 ab", async () => {
		await spiel(1, "Bloodborne", ["PS4", "PS3"]);
		const antwort = await sende(app(), "POST", "/api/plans", { art: "wunsch", spielId: 1, plattform: "" });
		expect(antwort.status).toBe(400);
		expect(await antwort.json()).toMatchObject({ fehler: "Ein Eintrag braucht eine Plattform." });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM plan_entry").first<{ n: number }>()).toMatchObject({ n: 0 });
	});

	it("weist auch ein 'auto' ohne auffindbare Plattform mit 400 ab", async () => {
		// Ein Spiel ohne Release und ohne IGDB-Eintrag: Hier gab "auto" bis
		// Stufe 19d stillschweigend einen Eintrag am Spiel zurueck - genau das,
		// was die Stufe verbietet, ueber die Tuer, die als Ausnahme gedacht war.
		await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (1, 'Ohne alles', 'ohne alles')").run();
		const antwort = await sende(app(), "POST", "/api/plans", { art: "wunsch", spielId: 1 });
		expect(antwort.status).toBe(400);
		expect(await antwort.json()).toMatchObject({ fehler: expect.stringContaining("keine Plattform bekannt") });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM plan_entry").first<{ n: number }>()).toMatchObject({ n: 0 });
	});

	it("legt einen Wunsch am Release an und lehnt ein Duplikat am selben Release mit 409 ab", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		const a = app();
		const erste = await sende(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4 });
		expect(erste.status).toBe(201);
		expect(await erste.json()).toMatchObject({ spielId: 1, releaseId: ps4, plattform: "PS4" });

		// Am Spiel selbst: eine andere Aussage, kein Duplikat. Seit Stufe 19d legt
		// die API so etwas nicht mehr an; die Regel gilt weiter fuer Eintraege,
		// die es schon gibt, deshalb entsteht er hier ueber das Repository.
		await repos().plan.anlegen("wunsch", { gameId: 1 }, "manuell");
		// Ohne Angabe waere es die neueste Plattform - also dasselbe Release: Duplikat.
		expect((await sende(a, "POST", "/api/plans", { art: "wunsch", spielId: 1 })).status).toBe(409);
		// Dasselbe Release noch einmal: Duplikat.
		const doppelt = await sende(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4 });
		expect(doppelt.status).toBe(409);
		expect(await doppelt.json()).toMatchObject({ eintragId: expect.any(Number) });
		// Dieselbe Aussage in einer anderen Liste: erlaubt.
		expect((await sende(a, "POST", "/api/plans", { art: "todo", releaseId: ps4 })).status).toBe(201);
	});

	it("legt aus einem IGDB-Treffer ein Spiel mit der neuesten Plattform an und verknuepft es", async () => {
		const { client } = fakeIgdb([[spielRoh({ id: 1001, name: "Bloodborne", platforms: [48, 9] })]]);
		const antwort = await sende(app(client), "POST", "/api/plans", { art: "wunsch", igdbId: 1001, favorit: true });
		expect(antwort.status).toBe(201);
		const e = (await antwort.json()) as NeuerEintrag;
		expect(e).toMatchObject({ titel: "Bloodborne", plattform: "PS4", favorit: true, spielAngelegt: true, kritik: 91 });
		expect(e.releaseId).toEqual(expect.any(Number));

		const g = await env.DB.prepare("SELECT * FROM game WHERE id = ?").bind(e.spielId).first<Record<string, unknown>>();
		expect(g).toMatchObject({ igdb_id: 1001, igdb_matched_source: "manuell", release_status: "erschienen", sort_title: "bloodborne" });
		expect(await env.DB.prepare("SELECT platform FROM release").all()).toMatchObject({ results: [{ platform: "PS4" }] });

		// Das Spiel ist kein Besitz: nicht in der Sammlung, wohl im Spieldetail.
		const sammlung = await hole<Sammlung>(app(client), "/api/games");
		expect(sammlung.gesamt).toBe(0);
		const detail = await hole<Spieldetail>(app(client), `/api/games/${e.spielId}`);
		expect(detail.plaene).toEqual([expect.objectContaining({ id: e.id, art: "wunsch", favorit: true })]);
	});

	it("verwendet ein Spiel mit derselben IGDB-Id wieder, ohne IGDB zu fragen", async () => {
		await spiel(7, "Bloodborne", ["PS4"], { igdb_id: 1001 });
		const { client, aufrufe } = fakeIgdb([[]]);
		const antwort = await sende(app(client), "POST", "/api/plans", { art: "wunsch", igdbId: 1001 });
		expect(antwort.status).toBe(201);
		expect(await antwort.json()).toMatchObject({ spielId: 7, plattform: "PS4", spielAngelegt: false });
		expect(aufrufe.filter((a) => /igdb\.com/.test(a.url))).toHaveLength(0);
	});

	it("legt aus einem IGDB-Treffer das Spiel MIT Release an; '' bekommt 400", async () => {
		// Bis Stufe 19d entstand hier ein Spiel ohne jedes Release, das in der
		// Sammlung gar nicht auftauchte. Jetzt gilt die neueste Plattform des
		// Treffers (PS4), und "ohne" ist kein Weg mehr (Abschnitt 5).
		const { client } = fakeIgdb([[spielRoh({ id: 1001, name: "Bloodborne" })], [spielRoh({ id: 1001, name: "Bloodborne" })]]);
		const abgewiesen = await sende(app(client), "POST", "/api/plans", { art: "wunsch", igdbId: 1001, plattform: "" });
		expect(abgewiesen.status).toBe(400);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game").first<{ n: number }>()).toMatchObject({ n: 0 });

		const antwort = await sende(app(client), "POST", "/api/plans", { art: "wunsch", igdbId: 1001 });
		expect(antwort.status).toBe(201);
		const e = (await antwort.json()) as NeuerEintrag;
		expect(e).toMatchObject({ plattform: "PS4", spielAngelegt: true });
		expect(e.releaseId).not.toBeNull();
		const detail = await hole<Spieldetail>(app(client), `/api/games/${e.spielId}`);
		expect(detail.plaene).toEqual([expect.objectContaining({ id: e.id, art: "wunsch" })]);
	});

	it("antwortet ohne IGDB-Zugang mit 503 und bei unbekannter Id mit 404", async () => {
		const ohne = fakeIgdb([[]], { zugang: null }).client;
		expect((await sende(app(ohne), "POST", "/api/plans", { art: "wunsch", igdbId: 1001 })).status).toBe(503);
		const leer = fakeIgdb([[]]).client;
		expect((await sende(app(leer), "POST", "/api/plans", { art: "wunsch", igdbId: 4242 })).status).toBe(404);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game").first<{ n: number }>()).toMatchObject({ n: 0 });
	});

	it("haengt den Wunsch mit gewaehlter Plattform an ein Release, das bei Bedarf entsteht", async () => {
		const { client } = fakeIgdb([[spielRoh({ id: 1001, name: "Bloodborne" })]]);
		const a = app(client);
		const antwort = await sende(a, "POST", "/api/plans", { art: "wunsch", igdbId: 1001, plattform: "PS4" });
		expect(antwort.status).toBe(201);
		const e = (await antwort.json()) as NeuerEintrag;
		expect(e).toMatchObject({ titel: "Bloodborne", plattform: "PS4", spielAngelegt: true });
		expect(e.releaseId).toEqual(expect.any(Number));

		// Dasselbe Spiel, andere Plattform: zweites Release, kein Duplikat.
		const ps5 = await sende(a, "POST", "/api/plans", { art: "wunsch", spielId: e.spielId, plattform: "PS5" });
		expect(ps5.status).toBe(201);
		expect(await ps5.json()).toMatchObject({ plattform: "PS5", spielAngelegt: false });
		// Dieselbe Plattform noch einmal: dasselbe Release, Duplikat.
		expect((await sende(a, "POST", "/api/plans", { art: "wunsch", igdbId: 1001, plattform: "PS4" })).status).toBe(409);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM release WHERE game_id = ?").bind(e.spielId).first()).toMatchObject({ n: 2 });

		// Ein Release nur aus Wunsch gehoert nicht zur Sammlung ...
		expect((await hole<Sammlung>(a, "/api/games")).gesamt).toBe(0);
		expect((await hole<Sammlung>(a, "/api/games?platform=PS4")).gesamt).toBe(0);
		// ... bis Besitz dazukommt; dann nur das besessene Release.
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(e.releaseId).run();
		const sammlung = await hole<Sammlung>(a, "/api/games");
		expect(sammlung.gesamt).toBe(1);
		expect(sammlung.spiele[0].releases.map((r: { plattform: string }) => r.plattform)).toEqual(["PS4"]);
	});

	it.each([
		[{ art: "wunsch", releaseId: 1, plattform: "PS4" }, /nur zu spielId oder igdbId/],
		[{ art: "wunsch", titel: "x", plattform: "PS4" }, /nur zu spielId oder igdbId/],
		[{ art: "wunsch", spielId: 1, plattform: "Switch" }, /Unbekannte Plattform/],
	])("lehnt die Plattform in %o ab", async (koerper, meldung) => {
		await spiel(1, "Bloodborne", ["PS4"]);
		const antwort = await sende(app(), "POST", "/api/plans", koerper);
		expect(antwort.status).toBe(400);
		expect(((await antwort.json()) as { fehler: string }).fehler).toMatch(meldung);
	});

	it("nimmt Freitext nur ausdruecklich, ohne Spiel und Plattform", async () => {
		const antwort = await sende(app(), "POST", "/api/plans", { art: "wunsch", titel: "  Arbeitstitel  " });
		expect(antwort.status).toBe(201);
		expect(await antwort.json()).toMatchObject({ titel: "Arbeitstitel", spielId: null, plattform: null });
	});

	it.each([
		[{}, /'art'/],
		[{ art: "kauf" }, /Genau eines/],
		[{ art: "wunsch", spielId: 1, titel: "x" }, /Genau eines/],
		[{ art: "wunsch", spielId: 999 }, /nicht gefunden/],
		[{ art: "wunsch", releaseId: 999 }, /nicht gefunden/],
		[{ art: "wunsch", titel: 5 }, /'titel'/],
		[{ art: "wunsch", spielId: 1, favorit: "ja" }, /'favorit'/],
	])("lehnt %o ab", async (koerper, meldung) => {
		await spiel(1, "Bloodborne", ["PS4"]);
		const antwort = await sende(app(), "POST", "/api/plans", koerper);
		expect([400, 404]).toContain(antwort.status);
		expect(((await antwort.json()) as { fehler: string }).fehler).toMatch(meldung);
	});
});

describe("PATCH /api/plans/:id mit Plattform", () => {
	it("haengt den Eintrag an das Release der Plattform um und prueft Duplikate", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		const a = app();
		// Ausgangslage ist ein alter Eintrag am Spiel - seit Stufe 19d entsteht so
		// einer nicht mehr, umhaengen muss er sich trotzdem lassen.
		const id = await repos().plan.anlegen("wunsch", { gameId: 1 }, "manuell");
		expect(await zeile(id)).toMatchObject({ game_id: 1, release_id: null });

		const p = await sende(a, "PATCH", `/api/plans/${id}`, { plattform: "PS5" });
		expect(p.status).toBe(200);
		expect(await p.json()).toMatchObject({ id, plattform: "PS5", spielId: 1 });
		expect((await zeile(id))!.game_id).toBeNull();
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM release WHERE game_id = 1").first()).toMatchObject({ n: 2 });

		// Auf ein Release, an dem schon ein offener Wunsch haengt: 409, nichts geaendert.
		await sende(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4 });
		expect((await sende(a, "PATCH", `/api/plans/${id}`, { plattform: "PS4" })).status).toBe(409);
		expect(await sendeJson(a, "PATCH", `/api/plans/${id}`, {})).toMatchObject({ plattform: "PS5" });

		// Zurueck ans Spiel gibt es seit Stufe 19d nicht mehr.
		const zurueck = await sende(a, "PATCH", `/api/plans/${id}`, { plattform: "" });
		expect(zurueck.status).toBe(400);
		expect(await zurueck.json()).toMatchObject({ fehler: "Ein Eintrag braucht eine Plattform." });
		expect((await sende(a, "PATCH", `/api/plans/${id}`, { plattform: null })).status).toBe(400);
		// Unveraendert, und dieselbe Plattform noch einmal ist kein Duplikat mit sich selbst.
		expect(await sendeJson(a, "PATCH", `/api/plans/${id}`, {})).toMatchObject({ plattform: "PS5" });
		expect(await sendeJson(a, "PATCH", `/api/plans/${id}`, { plattform: "PS5" })).toMatchObject({ plattform: "PS5" });

		const { id: frei } = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", titel: "Freitext" });
		expect((await sende(a, "PATCH", `/api/plans/${frei}`, { plattform: "PS4" })).status).toBe(400);
		expect((await sende(a, "PATCH", `/api/plans/${id}`, { plattform: "Switch" })).status).toBe(400);
	});
});

describe("PATCH und DELETE /api/plans/:id", () => {
	it("aendert Favorit, Status und Art und loescht", async () => {
		// Mit Release: Seit Stufe 19d braucht ein Eintrag am Spiel eine Plattform,
		// die "auto" finden kann.
		await spiel(1, "Bloodborne", ["PS4"]);
		const a = app();
		const { id } = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", spielId: 1 });

		const p = await sende(a, "PATCH", `/api/plans/${id}`, { favorit: true, status: "verworfen", notiz: "zu teuer" });
		expect(p.status).toBe(200);
		expect(await p.json()).toMatchObject({ id, favorit: true, status: "verworfen", notiz: "zu teuer", geaendert: true });
		expect((await zeile(id))!.resolved_at).toEqual(expect.any(String));

		expect((await sende(a, "PATCH", `/api/plans/${id}`, { art: "backlog" })).status).toBe(200);
		expect(await zeile(id)).toMatchObject({ kind: "backlog" });
		expect((await sende(a, "PATCH", `/api/plans/${id}`, { prioritaet: 4 })).status).toBe(200);

		expect((await sende(a, "PATCH", `/api/plans/${id}`, { status: "weg" })).status).toBe(400);
		expect((await sende(a, "PATCH", "/api/plans/999", { favorit: false })).status).toBe(404);

		expect((await sende(a, "DELETE", `/api/plans/${id}`)).status).toBe(200);
		expect(await zeile(id)).toBeNull();
		expect((await sende(a, "DELETE", `/api/plans/${id}`)).status).toBe(404);
	});
});

describe("To-Do, Backlog und Kandidaten (Stufe 12)", () => {
	it("liefert To-Do nach Position; Anlegen koppelt den Status (5.5)", async () => {
		const [ps4, ps5] = await spiel(1, "Bloodborne", ["PS4", "PS5"]);
		const a = app();
		const erster = await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: ps4 });
		const zweiter = await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: ps5 });
		// To-Do heisst am_spielen - auch fuer ein Release ohne Bewertung.
		expect(erster).toMatchObject({ position: 1, eigenerStatus: "am_spielen" });

		const liste = await hole(a, "/api/plans?kind=todo");
		expect(liste.sortierung).toBe("position");
		expect(liste.eintraege.map((e: { id: number }) => e.id)).toEqual([erster.id, zweiter.id]);

		// Die Wunschliste sortiert weiter nach Favorit; Backlog ebenso.
		expect((await hole(a, "/api/plans?kind=backlog")).sortierung).toBe("favorit");
	});

	it("Backlog heisst pausiert - ausser bei nie gestarteten; Umhaengen und Wiederoeffnen koppeln (5.5)", async () => {
		const [ps4, ps5] = await spiel(1, "Bloodborne", ["PS4", "PS5"]);
		await env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, 'am_spielen')").bind(ps4).run();
		const a = app();
		const status = async (r: number) => (await env.DB.prepare("SELECT status FROM play_status WHERE release_id = ?").bind(r).first<{ status: string }>())?.status ?? null;

		const b = await sendeJson(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4 });
		expect(b.eigenerStatus).toBe("pausiert");
		const nie = await sendeJson(a, "POST", "/api/plans", { art: "backlog", releaseId: ps5 });
		expect(nie.eigenerStatus).toBeNull();
		expect(await status(ps5)).toBeNull();

		// Hochziehen: am_spielen, auch beim nie gestarteten.
		expect((await sendeJson(a, "PATCH", `/api/plans/${nie.id}`, { art: "todo" })).eigenerStatus).toBe("am_spielen");
		// Zurueck ins Backlog: pausiert.
		expect((await sendeJson(a, "PATCH", `/api/plans/${nie.id}`, { art: "backlog" })).eigenerStatus).toBe("pausiert");
		// Erledigen ruehrt den Status nicht an; wieder oeffnen koppelt erneut.
		await sende(a, "PATCH", `/api/plans/${b.id}`, { status: "erledigt" });
		await env.DB.prepare("UPDATE play_status SET status = 'durchgespielt' WHERE release_id = ?").bind(ps4).run();
		expect((await sendeJson(a, "PATCH", `/api/plans/${b.id}`, { status: "offen" })).eigenerStatus).toBe("pausiert");
		// Favorit oder Notiz aendern koppelt nichts.
		await env.DB.prepare("UPDATE play_status SET status = 'durchgespielt' WHERE release_id = ?").bind(ps4).run();
		await sende(a, "PATCH", `/api/plans/${b.id}`, { favorit: true });
		expect(await status(ps4)).toBe("durchgespielt");
		// "nicht vorgesehen" koppelt nichts.
		const [ps3] = await spiel(2, "Nioh", ["PS3"]);
		await sende(a, "POST", "/api/plans", { art: "backlog", releaseId: ps3, status: "verworfen" });
		expect(await status(ps3)).toBeNull();
	});

	it("ordnet per PUT /api/plans/reorder neu und weist fremde Ids ab", async () => {
		const [a1, a2, a3] = await spiel(1, "Bloodborne", ["PS3", "PS4", "PS5"]);
		const a = app();
		const ids: number[] = [];
		for (const r of [a1, a2, a3]) ids.push((await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: r })).id);
		// Ein anderes Spiel: Am selben Release haengte Backlog den To-Do-Eintrag um (f1m).
		await spiel(2, "Nioh", ["PS4"]);
		const backlog = (await sendeJson(a, "POST", "/api/plans", { art: "backlog", spielId: 2 })).id;

		const p = await sende(a, "PUT", "/api/plans/reorder", { art: "todo", orderedIds: [ids[2], ids[0], ids[1]] });
		expect(p.status).toBe(200);
		expect(await p.json()).toEqual({ art: "todo", geordnet: 3 });
		expect((await hole(a, "/api/plans?kind=todo")).eintraege.map((e: { id: number }) => e.id)).toEqual([ids[2], ids[0], ids[1]]);

		expect((await sende(a, "PUT", "/api/plans/reorder", { art: "todo", orderedIds: [ids[0], backlog] })).status).toBe(400);
		expect((await sende(a, "PUT", "/api/plans/reorder", { art: "todo", orderedIds: [ids[0], ids[0]] })).status).toBe(400);
		expect((await sende(a, "PUT", "/api/plans/reorder", { art: "todo", orderedIds: "x" })).status).toBe(400);
		expect((await sende(a, "PUT", "/api/plans/reorder", { art: "egal", orderedIds: [] })).status).toBe(400);
		// Nichts davon hat die Ordnung veraendert.
		expect((await hole(a, "/api/plans?kind=todo")).eintraege.map((e: { id: number }) => e.id)).toEqual([ids[2], ids[0], ids[1]]);
	});

	it("liest Kandidaten und lehnt einen als 'nicht vorgesehen' ab", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"], { cover_url: "c.jpg" });
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(ps4).run();
		const a = app();
		expect(await hole(a, "/api/backlog-candidates")).toEqual({
			anzahl: 1,
			abgelehnt: 0,
			kandidaten: [{ releaseId: ps4, spielId: 1, titel: "Bloodborne", plattform: "PS4", bild: "c.jpg", kritik: null, spieler: null, nurPlus: false }],
		});

		const p = await sende(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4, status: "verworfen" });
		expect(p.status).toBe(201);
		expect(await p.json()).toMatchObject({ status: "verworfen", erledigtAm: expect.any(String) });
		expect(await hole(a, "/api/backlog-candidates")).toMatchObject({ anzahl: 0, abgelehnt: 1 });

		expect((await sende(a, "POST", "/api/plans", { art: "backlog", spielId: 1, status: "erledigt" })).status).toBe(400);
	});

	// Nachtrag f1e-b (5.4): `nurPlus` sagt, ob die Zeile "auf die Wunschliste"
	// anbietet - nur, wenn weder Disc noch eine andere Berechtigung da ist.
	it("nennt je Kandidat, ob er nur ueber PS Plus im Besitz ist", async () => {
		const [plus, disc, kauf, plusUndKauf, plusUndDisc] = await spiel(1, "Returnal", ["PS4", "PS5", "PS3", "PSVITA", "PS4"]);
		const recht = env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, ?)");
		const regal = env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)");
		await env.DB.batch([
			recht.bind(plus, "plus"),
			regal.bind(disc),
			recht.bind(kauf, "kauf"),
			recht.bind(plusUndKauf, "plus"),
			recht.bind(plusUndKauf, "kauf"),
			recht.bind(plusUndDisc, "plus"),
			regal.bind(plusUndDisc),
		]);
		const { kandidaten } = await hole<{ kandidaten: Array<{ releaseId: number; nurPlus: boolean }> }>(app(), "/api/backlog-candidates");
		const nurPlus = Object.fromEntries(kandidaten.map((k) => [k.releaseId, k.nurPlus]));
		expect(nurPlus).toEqual({ [plus]: true, [disc]: false, [kauf]: false, [plusUndKauf]: false, [plusUndDisc]: false });
	});

	it("setzt einen Plus-Kandidaten auf die Wunschliste und nimmt das zurueck", async () => {
		const [ps4] = await spiel(1, "Returnal", ["PS4"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'plus')").bind(ps4).run();
		const a = app();
		const vorher = await hole(a, "/api/backlog-candidates");
		expect(vorher).toMatchObject({ anzahl: 1, kandidaten: [{ releaseId: ps4, nurPlus: true }] });

		// Der bestehende Schreibweg: kein absichtenErledigen, der Wunsch bleibt offen.
		const w = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4 });
		expect(w).toMatchObject({ art: "wunsch", releaseId: ps4, status: "offen" });
		expect(await hole(a, "/api/backlog-candidates")).toMatchObject({ anzahl: 0, abgelehnt: 0 });
		const ereignis = await env.DB.prepare("SELECT kind, field FROM game_event WHERE release_id = ? ORDER BY id DESC").bind(ps4).first();
		expect(ereignis).toEqual({ kind: "liste_eintrag_angelegt", field: "wunsch" });

		// Rueckgaengig: Wunsch weg, Besitz und Release bleiben, der Kandidat ist wieder da.
		expect((await sende(a, "DELETE", `/api/plans/${w.id}`)).status).toBe(200);
		expect(await hole(a, "/api/backlog-candidates")).toEqual(vorher);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM plan_entry").first()).toEqual({ n: 0 });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM digital_entitlement WHERE release_id = ?").bind(ps4).first()).toEqual({ n: 1 });
	});

	// Nachtrag f1q (5.4, Entscheidung vom 07.12.2026): Ein verworfener Wunsch
	// nimmt den Release aus den Kandidaten, solange er nur ueber PS Plus
	// besessen wird. Jeder Fall waere ohne die Regel anders ausgegangen oder
	// haelt fest, dass sie nicht weiter greift als verlangt.
	describe("verworfener Wunsch am Plus-Kandidaten (Nachtrag f1q)", () => {
		const kandidaten = async () =>
			(await hole<{ kandidaten: Array<{ releaseId: number }> }>(app(), "/api/backlog-candidates")).kandidaten.map((k) => k.releaseId);
		const plusMitVerworfenemWunsch = async () => {
			const [ps4] = await spiel(1, "Returnal", ["PS4"]);
			await env.DB.batch([
				env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'plus')").bind(ps4),
				env.DB.prepare(
					"INSERT INTO plan_entry (kind, release_id, origin, status, resolved_at) VALUES ('wunsch', ?, 'manuell', 'verworfen', '2026-12-07')",
				).bind(ps4),
			]);
			return ps4;
		};

		it("nimmt einen nur ueber PS Plus besessenen, nie gespielten Release heraus", async () => {
			await plusMitVerworfenemWunsch();
			expect(await kandidaten()).toEqual([]);
		});

		it("laesst ihn Kandidat sein, sobald eine Disc da ist", async () => {
			const ps4 = await plusMitVerworfenemWunsch();
			await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(ps4).run();
			expect(await kandidaten()).toEqual([ps4]);
		});

		it("laesst ihn Kandidat sein, sobald ein Kauf da ist", async () => {
			const ps4 = await plusMitVerworfenemWunsch();
			await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'kauf')").bind(ps4).run();
			expect(await kandidaten()).toEqual([ps4]);
		});

		it("wieder offen nimmt ihn heraus wie bisher (f1e-b), entfernt macht ihn zum Kandidaten", async () => {
			const ps4 = await plusMitVerworfenemWunsch();
			await env.DB.prepare("UPDATE plan_entry SET status = 'offen', resolved_at = NULL").run();
			expect(await kandidaten()).toEqual([]);
			await env.DB.prepare("DELETE FROM plan_entry").run();
			expect(await kandidaten()).toEqual([ps4]);
		});

		it("gilt nur fuer Wuensche: ein erledigter Wunsch nimmt nichts heraus", async () => {
			const ps4 = await plusMitVerworfenemWunsch();
			await env.DB.prepare("UPDATE plan_entry SET status = 'erledigt'").run();
			expect(await kandidaten()).toEqual([ps4]);
		});
	});

	// Nachtrag f2g (5.4, Entscheidung vom 13.12.2026): Ist ein ANDERES Release
	// desselben Spiels gespielt - Trophaeenliste, auch bei 0 %, oder Spielzeit
	// ueber 0 (NICHT_GESPIELT, f1n) -, ist der besessene Release kein Kandidat.
	// Das Geschwister selbst ist nie im Besitz, damit nur diese Regel greift.
	describe("gespieltes Geschwister-Release (Nachtrag f2g)", () => {
		const kandidaten = async () =>
			(await hole<{ kandidaten: Array<{ releaseId: number }> }>(app(), "/api/backlog-candidates")).kandidaten.map((k) => k.releaseId);
		const zweiFassungen = async (id = 1) => {
			const [ps4, ps5] = await spiel(id, `Spiel ${id}`, ["PS4", "PS5"]);
			await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(ps4).run();
			return { ps4, ps5 };
		};
		const liste = (release: number, pct: number) =>
			env.DB.prepare(
				"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at, release_id) " +
					"VALUES (?, 'trophy', 'x', 'PS5', ?, '2026-12-01', ?)",
			)
				.bind(`NPWR-F2G-${release}`, pct, release)
				.run();
		const spielzeit = (release: number, sekunden: number) =>
			env.DB.prepare(
				"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) VALUES (?, 'x', 'PS5', ?, ?, '2026-12-01')",
			)
				.bind(`PPSA-F2G-${release}`, sekunden, release)
				.run();

		beforeEach(async () => {
			await env.DB.prepare("DELETE FROM psn_played_title").run();
		});

		it("ohne gespieltes Geschwister bleibt der Release Kandidat", async () => {
			const { ps4 } = await zweiFassungen();
			expect(await kandidaten()).toEqual([ps4]);
		});

		it("eine Trophaeenliste am Geschwister nimmt ihn heraus, auch bei 0 %", async () => {
			const { ps5 } = await zweiFassungen();
			await liste(ps5, 0);
			expect(await kandidaten()).toEqual([]);
		});

		it("Spielzeit ueber 0 am Geschwister nimmt ihn heraus", async () => {
			const { ps5 } = await zweiFassungen();
			await spielzeit(ps5, 3600);
			expect(await kandidaten()).toEqual([]);
		});

		it("Spielzeit 0 ohne Liste am Geschwister ist nicht gespielt", async () => {
			const { ps4, ps5 } = await zweiFassungen();
			await spielzeit(ps5, 0);
			expect(await kandidaten()).toEqual([ps4]);
		});

		it("ein gespieltes Release eines ANDEREN Spiels laesst ihn Kandidat sein", async () => {
			// Haelt fest, dass die Regel nicht weiter greift als das eigene Spiel.
			const { ps4 } = await zweiFassungen(1);
			const [fremd] = await spiel(2, "Spiel 2", ["PS5"]);
			await liste(fremd, 100);
			expect(await kandidaten()).toEqual([ps4]);
		});

		it("'Auf eine Liste' legt den Release trotzdem ins Backlog (die Ausnahme)", async () => {
			const { ps4, ps5 } = await zweiFassungen();
			await liste(ps5, 100);
			const a = app();
			const p = await sende(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4 });
			expect(p.status).toBe(201);
			expect(await p.json()).toMatchObject({ art: "backlog", releaseId: ps4, status: "offen" });
		});
	});

	it("raeumt beim Loeschen Release und Spiel auf, die nur fuer den Eintrag entstanden", async () => {
		const client = fakeIgdb([[spielRoh()]]).client;
		const a = app(client);
		const e = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", igdbId: 1001 });
		expect(e).toMatchObject({ spielAngelegt: true, plattform: "PS4" });

		const p = await sende(a, "DELETE", `/api/plans/${e.id}`);
		expect(await p.json()).toEqual({ id: e.id, geloescht: true, releaseGeloescht: true, spielGeloescht: true });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game").first<{ n: number }>()).toEqual({ n: 0 });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM release").first<{ n: number }>()).toEqual({ n: 0 });
	});

	it("laesst Release und Spiel stehen, wenn etwas anderes daran haengt", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		const a = app();

		// Trophaeenliste am Release. Ein Wunsch, kein To-Do: To-Do wuerde den Status koppeln (5.5).
		await env.DB.prepare(
			"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, release_id, synced_at) VALUES ('NPWR1', 'trophy', 'Bloodborne', 'PS4', ?, datetime('now'))",
		).bind(ps4).run();
		let e = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4 });
		expect(await sendeJson(a, "DELETE", `/api/plans/${e.id}`)).toMatchObject({ releaseGeloescht: false, spielGeloescht: false });
		await env.DB.prepare("DELETE FROM trophy_progress").run();

		// Eigene Bewertung am Release - die ein To-Do-Eintrag selbst anlegt (am_spielen).
		e = await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: ps4 });
		expect(await sendeJson(a, "DELETE", `/api/plans/${e.id}`)).toMatchObject({ releaseGeloescht: false, spielGeloescht: false });
		await env.DB.prepare("DELETE FROM play_status").run();

		// Ein erledigter Zweiteintrag am Spiel haelt Release und Spiel. Backlog am nie
		// gestarteten Release koppelt keinen Status, das Release bleibt leer.
		const alt = { id: await repos().plan.anlegen("wunsch", { gameId: 1 }, "manuell") };
		await sende(a, "PATCH", `/api/plans/${alt.id}`, { status: "erledigt" });
		e = await sendeJson(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4 });
		expect(await sendeJson(a, "DELETE", `/api/plans/${e.id}`)).toMatchObject({ releaseGeloescht: true, spielGeloescht: false });
		expect(await repos().games.spielExistiert(1)).toBe(true);

		// Ohne alles: weg.
		await sende(a, "DELETE", `/api/plans/${alt.id}`);
		expect(await repos().games.spielExistiert(1)).toBe(false);
	});
});

describe("Kaufliste (Stufe 15)", () => {
	it("nimmt eine Herkunft nur fuer die Kaufliste und nur luecke oder wunsch", async () => {
		// Zwei Plattformen: Der zweite Eintrag laeuft ueber "auto" auf PS5 und ist
		// damit kein Duplikat des ersten an PS4.
		const [ps4] = await spiel(1, "Bloodborne", ["PS4", "PS5"]);
		const a = app();
		const p = await sende(a, "POST", "/api/plans", { art: "kauf", releaseId: ps4, herkunft: "luecke" });
		expect(p.status).toBe(201);
		expect(await p.json()).toMatchObject({ art: "kauf", herkunft: "luecke", aufKaufliste: null, imBesitz: false });

		expect((await sende(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4, herkunft: "luecke" })).status).toBe(400);
		expect((await sende(a, "POST", "/api/plans", { art: "kauf", spielId: 1, herkunft: "triage" })).status).toBe(400);
		// Ohne Herkunft: "manuell". Die Plattform kommt aus "auto" (PS4).
		const ohne = await sende(a, "POST", "/api/plans", { art: "kauf", spielId: 1 });
		expect(await ohne.json()).toMatchObject({ herkunft: "manuell", plattform: "PS5" });
	});

	it("ein Wunsch kommt als Kopie auf die Kaufliste; der Wunsch nennt den Kaufeintrag und bleibt offen", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		const a = app();
		const w = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4, favorit: true });
		const k = await sendeJson(a, "POST", "/api/plans", { art: "kauf", releaseId: ps4, herkunft: "wunsch", favorit: true });
		expect(k).toMatchObject({ art: "kauf", herkunft: "wunsch", favorit: true, aufKaufliste: null });

		const liste = await hole(a, "/api/plans?kind=wunsch");
		expect(liste.eintraege).toHaveLength(1);
		expect(liste.eintraege[0]).toMatchObject({ id: w.id, status: "offen", aufKaufliste: k.id });
		// Der Wunsch ist kein Kandidat mehr, die Kopie liegt schon dort.
		expect(await hole(a, "/api/purchase-candidates")).toMatchObject({ anzahl: 0, wuensche: 0 });
	});

	it("Kauf erledigt erledigt den offenen Wunsch am Release und am Spiel mit; verworfen nicht", async () => {
		const [ps4, ps5] = await spiel(1, "Bloodborne", ["PS4", "PS5"]);
		const a = app();
		const wRelease = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4 });
		// Der Wunsch am Spiel entsteht ueber das Repository: Die API legt seit
		// Stufe 19d keinen mehr an, das Mit-Erledigen gilt fuer ihn weiter.
		const wSpiel = { id: await repos().plan.anlegen("wunsch", { gameId: 1 }, "manuell") };
		const wAnderes = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps5 });
		const k = await sendeJson(a, "POST", "/api/plans", { art: "kauf", releaseId: ps4, herkunft: "wunsch" });

		const v = await sende(a, "PATCH", `/api/plans/${k.id}`, { status: "verworfen" });
		expect(await v.json()).toMatchObject({ status: "verworfen", wuenscheErledigt: 0 });
		expect((await zeile(wRelease.id))?.status).toBe("offen");

		await sende(a, "PATCH", `/api/plans/${k.id}`, { status: "offen" });
		const e = await sende(a, "PATCH", `/api/plans/${k.id}`, { status: "erledigt" });
		expect(await e.json()).toMatchObject({ status: "erledigt", wuenscheErledigt: 2 });
		expect((await zeile(wRelease.id))?.status).toBe("erledigt");
		expect((await zeile(wSpiel.id))?.status).toBe("erledigt");
		// Ein Wunsch an einem anderen Release desselben Spiels ist eine andere Aussage.
		expect((await zeile(wAnderes.id))?.status).toBe("offen");

		// Nochmal erledigt (Notiz aendern) erledigt nichts erneut.
		const n = await sende(a, "PATCH", `/api/plans/${k.id}`, { status: "erledigt", notiz: "x" });
		expect(await n.json()).toMatchObject({ wuenscheErledigt: 0 });
	});

	it("GET /api/plans nennt imBesitz, wenn Disc oder Berechtigung am Release liegt", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(ps4).run();
		await repos().plan.anlegen("wunsch", { releaseId: ps4 }, "import");
		await repos().plan.anlegen("wunsch", { gameId: 1 }, "import");
		const liste = await hole(app(), "/api/plans?kind=wunsch&sort=angelegt");
		expect(liste.eintraege.map((e: { imBesitz: boolean }) => e.imBesitz)).toEqual([false, true]);
	});

	it("GET /api/purchase-candidates liefert Luecken und Wuensche mit Zaehlern; Angekuendigte fehlen", async () => {
		const [ps4] = await spiel(1, "Persona 5", ["PS4"], { cover_url: "p5.jpg", critic_score: 93, user_score: 89 });
		await env.DB.prepare("UPDATE release SET physical_release_status = 'ja' WHERE id = ?").bind(ps4).run();
		await env.DB.prepare(
			"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at, release_id) " +
				"VALUES ('NPWR1', 'trophy', 'x', 'PS4', 40, '2026-01-01', ?)",
		).bind(ps4).run();
		await spiel(2, "Bald", [], { release_status: "angekuendigt", release_date: "2099-01-01" });
		await spiel(3, "Wunsch", []);
		const r = repos().plan;
		await r.anlegen("wunsch", { gameId: 2 }, "manuell");
		const w = await r.anlegen("wunsch", { gameId: 3 }, "manuell", { isFavorite: true });

		const a = app();
		expect(await hole(a, "/api/purchase-candidates")).toEqual({
			anzahl: 2,
			luecken: 1,
			wuensche: 1,
			kandidaten: [
				{ quelle: "luecke", planId: null, releaseId: ps4, spielId: 1, titel: "Persona 5", plattform: "PS4", bild: "p5.jpg", kritik: 93, spieler: 89, favorit: false, besterGebrauchtpreisCents: null, gebrauchtpreisAnbieter: null, gebrauchtpreisUrl: null, gebrauchtpreisItemId: null, gebrauchtpreisVerworfen: 0 },
				{ quelle: "wunsch", planId: w, releaseId: null, spielId: 3, titel: "Wunsch", plattform: null, bild: null, kritik: null, spieler: null, favorit: true, besterGebrauchtpreisCents: null, gebrauchtpreisAnbieter: null, gebrauchtpreisUrl: null, gebrauchtpreisItemId: null, gebrauchtpreisVerworfen: 0 },
			],
		});

		// Luecke uebernehmen: kein Kandidat mehr, Eintrag mit Herkunft luecke.
		await sende(a, "POST", "/api/plans", { art: "kauf", releaseId: ps4, herkunft: "luecke" });
		expect(await hole(a, "/api/purchase-candidates")).toMatchObject({ anzahl: 1, luecken: 0, wuensche: 1 });
		const kauf = await hole(a, "/api/plans?kind=kauf");
		expect(kauf.eintraege[0]).toMatchObject({ titel: "Persona 5", herkunft: "luecke" });
	});

	it("GET /api/upcoming nennt vorgemerkte, noch nicht erschienene Titel mit Datum zuerst", async () => {
		const [ps5] = await spiel(1, "Bald", ["PS5"], { release_status: "angekuendigt", release_date: "2099-01-01", cover_url: "b.jpg" });
		await spiel(2, "Irgendwann", [], { release_status: "angekuendigt", release_date: null });
		await spiel(3, "Da", [], { release_status: "erschienen", release_date: "2020-01-01" });
		const r = repos().plan;
		const k = await r.anlegen("kauf", { releaseId: ps5 }, "manuell", { isFavorite: true });
		const w = await r.anlegen("wunsch", { gameId: 2 }, "manuell");
		await r.anlegen("wunsch", { gameId: 3 }, "manuell");

		expect(await hole(app(), "/api/upcoming")).toEqual({
			anzahl: 2,
			eintraege: [
				{ planId: k, art: "kauf", spielId: 1, releaseId: ps5, titel: "Bald", bild: "b.jpg", plattform: "PS5", erscheinungsdatum: "2099-01-01", favorit: true },
				{ planId: w, art: "wunsch", spielId: 2, releaseId: null, titel: "Irgendwann", bild: null, plattform: null, erscheinungsdatum: null, favorit: false },
			],
		});
	});
});

describe("GET /api/plans?suche=", () => {
	it("filtert als Teilstring im Titel, ohne Gross-/Kleinschreibung", async () => {
		await spiel(1, "Divinity: Original Sin II", ["PS4"]);
		await spiel(2, "Bloodborne", ["PS4"]);
		const a = app();
		await sende(a, "POST", "/api/plans", { art: "wunsch", spielId: 1 });
		await sende(a, "POST", "/api/plans", { art: "wunsch", spielId: 2 });
		const d = await hole(a, "/api/plans?kind=wunsch&suche=original%20sin");
		expect(d.suche).toBe("original sin");
		expect(d.eintraege.map((e: { titel: string }) => e.titel)).toEqual(["Divinity: Original Sin II"]);
		expect((await hole(a, "/api/plans?kind=wunsch&suche=")).eintraege).toHaveLength(2);
	});

	it("uebergeht Apostrophe (19.09.2026)", async () => {
		await spiel(3, "Assassin's Creed II", ["PS4"]);
		const a = app();
		await sende(a, "POST", "/api/plans", { art: "wunsch", spielId: 3 });
		const d = await hole(a, "/api/plans?kind=wunsch&suche=assassins%20creed");
		expect(d.eintraege.map((e: { titel: string }) => e.titel)).toEqual(["Assassin's Creed II"]);
	});
});

describe("Waisen: ein vom Nutzer gepflegter Physisch-Status haelt das Release (Nachtrag f1p)", () => {
	it.each([
		["ja", "manuell"],
		["nein", "manuell"],
	])("laesst ein Release mit '%s' von Hand stehen", async (status, quelle) => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		await env.DB.prepare("UPDATE release SET physical_release_status = ?, physical_source = ? WHERE id = ?").bind(status, quelle, ps4).run();
		const a = app();
		const e = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4 });
		expect(await sendeJson(a, "DELETE", `/api/plans/${e.id}`)).toMatchObject({ releaseGeloescht: false, spielGeloescht: false });
	});

	// Der Befund vom 07.12.2026: IGDB setzte `ja`, der Nutzer loeschte den
	// Wunsch, der Release blieb - ohne alles, was ihn halten sollte.
	it.each(["igdb", "ebay"])("entfernt ein Release, dessen 'ja' von %s stammt", async (quelle) => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		await env.DB.prepare("UPDATE release SET physical_release_status = 'ja', physical_source = ? WHERE id = ?").bind(quelle, ps4).run();
		const a = app();
		const e = await sendeJson(a, "POST", "/api/plans", { art: "wunsch", releaseId: ps4 });
		expect(await sendeJson(a, "DELETE", `/api/plans/${e.id}`)).toMatchObject({ releaseGeloescht: true, spielGeloescht: true });
		const ereignis = await env.DB.prepare("SELECT source, kind, detail FROM game_event WHERE kind = 'release_geloescht' ORDER BY id DESC LIMIT 1").first();
		expect(ereignis).toEqual({ source: "nutzer", kind: "release_geloescht", detail: "Waise" });
	});
});

describe("Umhaengen statt doppelt (Nachtrag f1m, 5.5)", () => {
	const status = async (r: number) =>
		(await env.DB.prepare("SELECT status FROM play_status WHERE release_id = ?").bind(r).first<{ status: string }>())?.status ?? null;
	const offeneAm = async (r: number) =>
		(await env.DB.prepare("SELECT id, kind FROM plan_entry WHERE release_id = ? AND status = 'offen'").bind(r).all<{ id: number; kind: string }>()).results;
	const ereignisseAm = async (r: number) =>
		(
			await env.DB.prepare("SELECT kind, field, old_value, new_value FROM game_event WHERE release_id = ? ORDER BY id")
				.bind(r)
				.all<{ kind: string; field: string; old_value: string | null; new_value: string | null }>()
		).results;
	const todoReihe = async (a: ReturnType<typeof app>) => (await hole(a, "/api/plans?kind=todo")).eintraege.map((e) => e.id);

	it("To-Do bei offenem Backlog haengt den Eintrag um: Notiz und Favorit bleiben, To-Do ans Ende", async () => {
		const [ps3, ps4, ps5] = await spiel(1, "Bloodborne", ["PS3", "PS4", "PS5"]);
		const a = app();
		const t1 = await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: ps3 });
		const t2 = await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: ps5 });
		const b = await sendeJson(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4, favorit: true, notiz: "nach dem DLC" });
		await env.DB.prepare("DELETE FROM game_event WHERE release_id = ?").bind(ps4).run();

		const antwort = await sende(a, "POST", "/api/plans", { art: "todo", releaseId: ps4 });
		expect(antwort.status).toBe(200);
		const um = (await antwort.json()) as NeuerEintrag;
		expect(um).toMatchObject({
			id: b.id,
			art: "todo",
			favorit: true,
			notiz: "nach dem DLC",
			position: 3,
			eigenerStatus: "am_spielen",
			umgehaengt: { art: "backlog", position: null },
		});
		expect(await offeneAm(ps4)).toEqual([{ id: b.id, kind: "todo" }]);
		expect(await todoReihe(a)).toEqual([t1.id, t2.id, b.id]);
		// Ein Ereignis "umgehaengt", kein "angelegt" (8.5).
		expect((await ereignisseAm(ps4)).filter((e) => e.kind.startsWith("liste_"))).toEqual([
			{ kind: "liste_eintrag_geaendert", field: "kind", old_value: "backlog", new_value: "todo" },
		]);

		// Rueckgaengig: alte Art, ohne Position; Notiz und Favorit unberuehrt.
		const zurueck = await sendeJson(a, "PATCH", `/api/plans/${b.id}`, { art: "backlog" });
		expect(zurueck).toMatchObject({ art: "backlog", position: null, favorit: true, notiz: "nach dem DLC" });
		expect(await todoReihe(a)).toEqual([t1.id, t2.id]);
	});

	it("Backlog bei offenem To-Do haengt um; Rueckgaengig setzt ihn an seine alte Stelle", async () => {
		const [ps3, ps4, ps5] = await spiel(1, "Bloodborne", ["PS3", "PS4", "PS5"]);
		const a = app();
		const t1 = await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: ps3 });
		const t2 = await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: ps4, notiz: "Platin fehlt" });
		const t3 = await sendeJson(a, "POST", "/api/plans", { art: "todo", releaseId: ps5 });
		await sende(a, "PATCH", `/api/plans/${t2.id}`, { favorit: true });
		expect(await status(ps4)).toBe("am_spielen");

		const antwort = await sende(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4 });
		expect(antwort.status).toBe(200);
		expect(await antwort.json()).toMatchObject({
			id: t2.id,
			art: "backlog",
			position: null,
			favorit: true,
			notiz: "Platin fehlt",
			eigenerStatus: "pausiert",
			umgehaengt: { art: "todo", position: 2 },
		});
		expect(await offeneAm(ps4)).toEqual([{ id: t2.id, kind: "backlog" }]);
		expect(await todoReihe(a)).toEqual([t1.id, t3.id]);

		// Rueckgaengig: alte Art samt Position, nicht ans Ende; der Status koppelt zurueck.
		const zurueck = await sendeJson(a, "PATCH", `/api/plans/${t2.id}`, { art: "todo", position: 2 });
		expect(zurueck).toMatchObject({ art: "todo", position: 2, favorit: true, notiz: "Platin fehlt", eigenerStatus: "am_spielen" });
		expect(await todoReihe(a)).toEqual([t1.id, t2.id, t3.id]);
	});

	it("haengt nur am selben Release um; dieselbe Art bleibt 409, 'nicht vorgesehen' haengt nichts um", async () => {
		const [ps4, ps5] = await spiel(1, "Bloodborne", ["PS4", "PS5"]);
		const a = app();
		const b = await sendeJson(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4 });
		// Anderes Release desselben Spiels: ein neuer Eintrag.
		expect((await sende(a, "POST", "/api/plans", { art: "todo", releaseId: ps5 })).status).toBe(201);
		expect(await offeneAm(ps4)).toEqual([{ id: b.id, kind: "backlog" }]);
		// Dieselbe Art am selben Release: weiter 409.
		expect((await sende(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4 })).status).toBe(409);
		// "nicht vorgesehen" legt einen verworfenen Eintrag an und laesst To-Do stehen.
		expect((await sende(a, "POST", "/api/plans", { art: "backlog", releaseId: ps5, status: "verworfen" })).status).toBe(201);
		expect(await offeneAm(ps5)).toEqual([expect.objectContaining({ kind: "todo" })]);
	});

	it("eine Position nimmt nur ein offener To-Do-Eintrag, und nur als positive ganze Zahl", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		const a = app();
		const b = await sendeJson(a, "POST", "/api/plans", { art: "backlog", releaseId: ps4 });
		expect((await sende(a, "PATCH", `/api/plans/${b.id}`, { position: 1 })).status).toBe(400);
		expect((await sende(a, "PATCH", `/api/plans/${b.id}`, { art: "todo", position: 0 })).status).toBe(400);
		expect((await sende(a, "PATCH", `/api/plans/${b.id}`, { art: "todo", position: 1.5 })).status).toBe(400);
		expect((await sende(a, "PATCH", `/api/plans/${b.id}`, { art: "todo", position: "1" })).status).toBe(400);
		expect((await sende(a, "PATCH", `/api/plans/${b.id}`, { art: "todo", position: 1, status: "erledigt" })).status).toBe(400);
		expect(await zeile(b.id)).toMatchObject({ kind: "backlog", position: null });
		expect(await sendeJson(a, "PATCH", `/api/plans/${b.id}`, { art: "todo", position: 4 })).toMatchObject({ art: "todo", position: 4 });
	});
});

describe("PlanRepository.anlegen: Ereignis im selben Batch (8.5)", () => {
	it("schreibt Ereignis und Eintrag in einem D1-Aufruf", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		const zaehler = zaehlendeDb(env.DB);
		await createRepositories(zaehler.db, env.NPSSO_KEY).plan.anlegen("todo", { releaseId: ps4 }, "manuell");
		expect(zaehler.aufrufe()).toBe(1);
	});

	it("scheitert das Ereignis, entsteht auch kein Eintrag", async () => {
		const [ps4] = await spiel(1, "Bloodborne", ["PS4"]);
		await env.DB.prepare("CREATE TRIGGER f1m_kein_ereignis BEFORE INSERT ON game_event BEGIN SELECT RAISE(ABORT, 'f1m'); END").run();
		try {
			await expect(repos().plan.anlegen("todo", { releaseId: ps4 }, "manuell")).rejects.toThrow();
		} finally {
			await env.DB.prepare("DROP TRIGGER f1m_kein_ereignis").run();
		}
		expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM plan_entry").first<{ n: number }>())!.n).toBe(0);
	});
});
