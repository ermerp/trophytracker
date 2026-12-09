import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import {
	GRUND_HOECHSTENS,
	HINWEIS_FORMAT,
	HINWEISE_JE_PORTION,
	QUELLE_HOECHSTENS,
	istEinlesung,
	pruefeEintrag,
	pruefePortion,
} from "../src/domain/disc-hinweis";
import { JE_PORTION, hinweisdateiTeilen } from "../frontend/src/hinweisdatei";

/**
 * Recherche-Hinweise zur Disc-Fassung (Nachtrag f1r): die Pruefung der Datei
 * ohne D1, das Teilen im Client, und Repository und Route gegen die lokale
 * D1 mit nachgebauten Zeilen.
 */

const gut = { releaseId: 7, tendenz: "keine_disc", grund: "Nur im Store erschienen.", quelle: "https://example.org/a" };
const datei = (hinweise: unknown[], mehr: Record<string, unknown> = {}) => ({ format: HINWEIS_FORMAT, version: 1, hinweise, ...mehr });

describe("pruefeEintrag", () => {
	it("nimmt einen vollstaendigen Eintrag und schneidet Leerraum ab", () => {
		expect(pruefeEintrag({ ...gut, grund: "  Grund  ", quelle: " https://example.org/a " })).toEqual({
			releaseId: 7,
			tendenz: "keine_disc",
			grund: "Grund",
			quelle: "https://example.org/a",
			sonderfall: null,
		});
	});

	it("fehlender und ausdruecklich null gesetzter Sonderfall heissen beide: keiner", () => {
		expect(pruefeEintrag(gut)).toMatchObject({ sonderfall: null });
		expect(pruefeEintrag({ ...gut, sonderfall: null })).toMatchObject({ sonderfall: null });
		expect(pruefeEintrag({ ...gut, sonderfall: "code_in_box" })).toMatchObject({ sonderfall: "code_in_box" });
	});

	it.each([
		["kein Objekt", "x"],
		["Liste statt Objekt", [gut]],
		["releaseId fehlt", { ...gut, releaseId: undefined }],
		["releaseId als Text", { ...gut, releaseId: "7" }],
		["releaseId 0", { ...gut, releaseId: 0 }],
		["releaseId negativ", { ...gut, releaseId: -3 }],
		["releaseId gebrochen", { ...gut, releaseId: 7.5 }],
		["Tendenz unbekannt", { ...gut, tendenz: "nein" }],
		["Tendenz fehlt", { ...gut, tendenz: undefined }],
		["Grund leer", { ...gut, grund: "   " }],
		["Grund kein Text", { ...gut, grund: 3 }],
		["Grund zu lang", { ...gut, grund: "x".repeat(GRUND_HOECHSTENS + 1) }],
		["Quelle leer", { ...gut, quelle: "" }],
		["Quelle zu lang", { ...gut, quelle: `https://example.org/${"x".repeat(QUELLE_HOECHSTENS)}` }],
		["Quelle javascript:", { ...gut, quelle: "javascript:alert(1)" }],
		["Quelle data:", { ...gut, quelle: "data:text/html,<b>x</b>" }],
		["Quelle ftp:", { ...gut, quelle: "ftp://example.org/a" }],
		["Quelle ohne Schema", { ...gut, quelle: "example.org/a" }],
		["Sonderfall unbekannt", { ...gut, sonderfall: "steelbook" }],
		["Sonderfall leerer Text", { ...gut, sonderfall: "" }],
	])("weist ab: %s", (_, eintrag) => {
		const r = pruefeEintrag(eintrag);
		expect(r).not.toHaveProperty("releaseId");
		expect(r).toHaveProperty("grund");
	});

	it("laesst Grund und Quelle genau an der Grenze zu", () => {
		const quelle = `https://example.org/${"x".repeat(QUELLE_HOECHSTENS - "https://example.org/".length)}`;
		expect(quelle).toHaveLength(QUELLE_HOECHSTENS);
		expect(pruefeEintrag({ ...gut, grund: "x".repeat(GRUND_HOECHSTENS), quelle })).toHaveProperty("releaseId", 7);
	});
});

describe("pruefePortion", () => {
	it.each([
		["kein Objekt", [gut]],
		["null", null],
		["falsches Format", { ...datei([gut]), format: "andere-datei" }],
		["Format fehlt", { version: 1, hinweise: [gut] }],
		["falsche Version", { ...datei([gut]), version: 2 }],
		["Version als Text", { ...datei([gut]), version: "1" }],
		["keine Liste", { ...datei([]), hinweise: { 0: gut } }],
		["zu viele Eintraege", datei(Array.from({ length: HINWEISE_JE_PORTION + 1 }, (_, i) => ({ ...gut, releaseId: i + 1 })))],
		["kaputte Einlesung", datei([gut], { einlesung: "gestern" })],
	])("weist die ganze Portion ab: %s", (_, wert) => {
		expect(pruefePortion(wert)).toHaveProperty("fehler");
	});

	it("trennt gueltige von abgewiesenen Eintraegen und nennt den Grund", () => {
		const r = pruefePortion(datei([gut, { ...gut, releaseId: 8, quelle: "javascript:x" }, "kaputt"]));
		expect(r).toMatchObject({ einlesung: null, hinweise: [{ releaseId: 7 }] });
		if ("fehler" in r) throw new Error("abgewiesen");
		expect(r.abgewiesen).toEqual([
			{ releaseId: 8, grund: "Quelle ist keine http(s)-Adresse." },
			{ releaseId: null, grund: "Eintrag ist kein Objekt." },
		]);
	});

	it("doppelte releaseId: der letzte gilt, der fruehere zaehlt als uebersprungen", () => {
		const r = pruefePortion(datei([{ ...gut, tendenz: "disc" }, { ...gut, releaseId: 9 }, { ...gut, tendenz: "unklar" }]));
		if ("fehler" in r) throw new Error("abgewiesen");
		expect(r.hinweise.map((h) => [h.releaseId, h.tendenz])).toEqual([
			[9, "keine_disc"],
			[7, "unklar"],
		]);
		expect(r.abgewiesen).toHaveLength(1);
	});

	it("nimmt die Kennung einer Folgeportion", () => {
		const einlesung = "2026-12-09T10:11:12.345Z";
		expect(pruefePortion(datei([gut], { einlesung }))).toMatchObject({ einlesung });
		expect(istEinlesung(einlesung)).toBe(true);
		expect(istEinlesung("2026-13-45T10:11:12.345Z")).toBe(false);
	});
});

describe("hinweisdateiTeilen (Client)", () => {
	it("meldet kaputtes JSON und ein Nicht-Objekt selbst", () => {
		expect(hinweisdateiTeilen("{kaputt")).toEqual({ fehler: "Die Datei ist kein gültiges JSON." });
		expect(hinweisdateiTeilen("[1,2]")).toEqual({ fehler: "Die Datei ist kein JSON-Objekt." });
	});

	it("teilt in Portionen mit dem Kopf der Datei", () => {
		const hinweise = Array.from({ length: JE_PORTION * 2 + 1 }, (_, i) => ({ ...gut, releaseId: i + 1 }));
		const t = hinweisdateiTeilen(JSON.stringify(datei(hinweise)));
		if ("fehler" in t) throw new Error(t.fehler);
		expect(t.portionen.map((p) => (p.hinweise as unknown[]).length)).toEqual([JE_PORTION, JE_PORTION, 1]);
		expect(t.portionen.every((p) => p.format === HINWEIS_FORMAT && p.version === 1)).toBe(true);
		expect(JE_PORTION).toBe(HINWEISE_JE_PORTION);
	});

	it("doppelte releaseId ueber Portionsgrenzen: der letzte bleibt, der fruehere zaehlt als doppelt", () => {
		const hinweise = Array.from({ length: JE_PORTION + 5 }, (_, i) => ({ ...gut, releaseId: i + 1 }));
		hinweise.push({ ...gut, releaseId: 1, tendenz: "disc" });
		const t = hinweisdateiTeilen(JSON.stringify(datei(hinweise)));
		if ("fehler" in t) throw new Error(t.fehler);
		expect(t.doppelt).toBe(1);
		const alle = t.portionen.flatMap((p) => p.hinweise as Array<{ releaseId: number; tendenz: string }>);
		expect(alle.filter((h) => h.releaseId === 1)).toEqual([expect.objectContaining({ tendenz: "disc" })]);
	});

	it("reicht eine Datei ohne Liste unveraendert weiter - der Worker sagt, was fehlt", () => {
		const t = hinweisdateiTeilen(JSON.stringify({ format: "x" }));
		expect(t).toEqual({ portionen: [{ format: "x" }], doppelt: 0 });
	});
});

// --- gegen die lokale D1 ---------------------------------------------------

const B = "https://example.com";
const repos = () => createRepositories(env.DB, env.NPSSO_KEY);

async function aufbauen() {
	await env.DB.batch(
		["disc_hinweis", "game_event", "plan_entry", "play_status", "trophy_progress", "physical_copy", "release", "game"].map((t) =>
			env.DB.prepare(`DELETE FROM ${t}`),
		),
	);
	await env.DB.batch([
		env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (1, 'Erfunden Eins', 'erfunden eins'), (2, 'Erfunden Zwei', 'erfunden zwei'), (3, 'Erfunden Drei', 'erfunden drei')"),
		env.DB.prepare(
			"INSERT INTO release (id, game_id, platform, physical_release_status, physical_source) VALUES " +
				"(11, 1, 'PS4', 'unbekannt', NULL), (12, 2, 'PS3', 'ja', 'igdb'), (13, 3, 'PS5', 'nein', 'manuell')",
		),
		env.DB.prepare(
			"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, " +
				"defined_platinum, earned_platinum, synced_at, release_id) VALUES " +
				"('NPWR11', 'trophy', 'x', 'PS4', 40, 1, 0, '2026-01-01', 11), ('NPWR12', 'trophy', 'x', 'PS3', 40, 1, 0, '2026-01-01', 12)",
		),
	]);
}

const postHinweise = async (koerper: unknown) => {
	const r = await SELF.fetch(`${B}/api/gaps/hinweise`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(koerper),
	});
	return { status: r.status, body: (await r.json()) as any };
};

const zeile = async (releaseId: number) => {
	const r = (await (await SELF.fetch(`${B}/api/gaps?unbekannte=1`)).json()) as any;
	return { zeile: [...r.luecken, ...r.moeglich].find((l: any) => l.releaseId === releaseId), mitHinweis: r.mitHinweis as number };
};

const discSetzen = (id: number, discFassung: string) =>
	SELF.fetch(`${B}/api/releases/${id}`, {
		method: "PATCH",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ discFassung }),
	});

describe("Hinweise einlesen (Route und Repository)", () => {
	beforeEach(aufbauen);

	it("liest nur zu unbekannter Disc-Fassung ein; ja, nein und ein fehlendes Release werden uebersprungen", async () => {
		const a = await postHinweise(
			datei([
				{ ...gut, releaseId: 11, sonderfall: "code_in_box" },
				{ ...gut, releaseId: 12 },
				{ ...gut, releaseId: 13 },
				{ ...gut, releaseId: 99 },
				{ ...gut, releaseId: 11.5 },
			]),
		);
		expect(a.status).toBe(200);
		expect(istEinlesung(a.body.einlesung)).toBe(true);
		expect(a.body).toMatchObject({ eingelesen: 1, uebersprungen: 4 });
		expect(a.body.gruende.map((g: any) => g.releaseId)).toEqual([11.5, 12, 13, 99]);

		const { results } = await env.DB.prepare("SELECT release_id, sonderfall FROM disc_hinweis").all();
		expect(results).toEqual([{ release_id: 11, sonderfall: "code_in_box" }]);
		// Der Hinweis setzt nie die Disc-Fassung.
		const r = await env.DB.prepare("SELECT physical_release_status AS s FROM release WHERE id = 11").first();
		expect(r).toEqual({ s: "unbekannt" });
		// Und schreibt kein Ereignis (8.5).
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game_event").first()).toEqual({ n: 0 });

		const { zeile: z, mitHinweis } = await zeile(11);
		expect(z.hinweis).toEqual({ tendenz: "keine_disc", grund: gut.grund, quelle: gut.quelle, sonderfall: "code_in_box" });
		expect(mitHinweis).toBe(1);
		// Die belegte Luecke traegt nie einen Hinweis.
		expect((await zeile(12)).zeile.hinweis).toBeNull();
	});

	it("weist eine ganze Datei mit falschem Format ab, ohne zu schreiben", async () => {
		const a = await postHinweise({ ...datei([{ ...gut, releaseId: 11 }]), format: "falsch" });
		expect(a.status).toBe(400);
		expect(a.body.fehler).toMatch(/Format/);
		const kaputt = await SELF.fetch(`${B}/api/gaps/hinweise`, { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
		expect(kaputt.status).toBe(400);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM disc_hinweis").first()).toEqual({ n: 0 });
	});

	it("Folgeportionen tragen dieselbe Einlesung; gleiche (Release, Einlesung) ersetzt und zaehlt einmal", async () => {
		const erste = await postHinweise(datei([{ ...gut, releaseId: 11, tendenz: "disc" }]));
		const zweite = await postHinweise(datei([{ ...gut, releaseId: 11, tendenz: "unklar" }], { einlesung: erste.body.einlesung }));
		expect(zweite.body).toMatchObject({ einlesung: erste.body.einlesung, eingelesen: 1, uebersprungen: 0 });
		const { results } = await env.DB.prepare("SELECT einlesung, tendenz FROM disc_hinweis").all();
		expect(results).toEqual([{ einlesung: erste.body.einlesung, tendenz: "unklar" }]);
	});

	it("der juengste gewinnt; Rueckgaengig bringt den aelteren zurueck", async () => {
		const alt = "2026-12-01T00:00:00.000Z";
		const neu = "2026-12-05T00:00:00.000Z";
		const gaps = repos().gaps;
		await gaps.hinweiseEinlesen(alt, [{ releaseId: 11, tendenz: "disc", grund: "alt", quelle: "https://example.org/alt", sonderfall: null }]);
		await gaps.hinweiseEinlesen(neu, [{ releaseId: 11, tendenz: "keine_disc", grund: "neu", quelle: "https://example.org/neu", sonderfall: null }]);
		expect((await zeile(11)).zeile.hinweis).toMatchObject({ grund: "neu" });

		const r = await SELF.fetch(`${B}/api/gaps/hinweise/${encodeURIComponent(neu)}`, { method: "DELETE" });
		expect(await r.json()).toEqual({ einlesung: neu, geloescht: 1 });
		expect((await zeile(11)).zeile.hinweis).toMatchObject({ grund: "alt", tendenz: "disc" });

		const falsch = await SELF.fetch(`${B}/api/gaps/hinweise/gestern`, { method: "DELETE" });
		expect(falsch.status).toBe(400);
	});

	it("verschwindet bei 'ja' und kommt beim Ruecksetzen auf 'unbekannt' wieder", async () => {
		await postHinweise(datei([{ ...gut, releaseId: 11 }]));
		expect((await discSetzen(11, "ja")).status).toBe(200);
		const belegt = await zeile(11);
		expect(belegt.zeile.discFassung).toBe("ja");
		expect(belegt.zeile.hinweis).toBeNull();
		expect(belegt.mitHinweis).toBe(0);

		expect((await discSetzen(11, "unbekannt")).status).toBe(200);
		const zurueck = await zeile(11);
		expect(zurueck.zeile.hinweis).toMatchObject({ tendenz: "keine_disc" });
		expect(zurueck.mitHinweis).toBe(1);
	});

	it("der Lookup des juengsten Hinweises laeuft ueber den Primaerschluessel", async () => {
		const { HINWEIS_JOIN } = await import("../src/db/gaps");
		const { results } = await env.DB.prepare(
			`EXPLAIN QUERY PLAN SELECT l.release_id, h.tendenz FROM v_luecken l ${HINWEIS_JOIN}`,
		).all<{ detail: string }>();
		const hinweis = results.map((r) => r.detail).filter((d) => d.includes("disc_hinweis") || d.includes(" h2") || d.includes(" h "));
		expect(hinweis.length).toBeGreaterThan(0);
		for (const d of hinweis) expect(d, d).toMatch(/USING (COVERING )?INDEX sqlite_autoindex_disc_hinweis_1|USING PRIMARY KEY/);
	});
});
