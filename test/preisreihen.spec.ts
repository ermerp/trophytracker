import { describe, expect, it } from "vitest";
import { sollSuchen } from "../frontend/src/spieldetail/bildwahl";
import { kopfpreise, masse, naechsterPunkt, reihenstaende, zeit, type Preispunkt } from "../frontend/src/spieldetail/preisreihen";

const p = (reihe: Preispunkt["reihe"], tag: string, preisCents: number): Preispunkt => ({
	reihe,
	stand: `2026-12-${tag} 08:00:00`,
	preisCents,
	quelle: "x",
	fassung: null,
});
type R = Parameters<typeof reihenstaende>[1] & Parameters<typeof kopfpreise>[0];
const r = (teil: Record<string, unknown>): R => ({ plattform: "PS4", markt: null, store: null, exemplare: [], nichtImStoreAm: null, ...teil }) as R;
const ohneNbsp = (s: string) => s.replace(/ /g, " ");
const kopf = (teil: Record<string, unknown>) => kopfpreise(r(teil)).map((x) => ohneNbsp(`${x.name} ${x.preis}`.trim()));

describe("reihenstaende (f2l)", () => {
	const punkte = [p("markt", "05", 900), p("haendler", "02", 1200), p("haendler", "09", 1100), p("store", "01", 2999)];
	const gilt = (teil: Record<string, unknown>) => Object.fromEntries(reihenstaende(punkte, r(teil)).map((s) => [s.reihe, s.aktuell]));

	it("nimmt je Reihe den juengsten Punkt", () => {
		expect(reihenstaende(punkte, r({})).map((s) => s.letzter.preisCents)).toEqual([1100, 900, 2999]);
	});

	it("sagt nicht, ein verschwundener Preis gelte noch", () => {
		expect(gilt({ markt: { preisCents: null }, store: { preisCents: null } })).toEqual({ haendler: false, markt: false, store: false });
		expect(gilt({ markt: { preisCents: 900, anbieter: "eBay" }, store: { preisCents: 2999 } })).toEqual({ haendler: false, markt: true, store: true });
		expect(gilt({ markt: { preisCents: 1100, anbieter: "rebuy" } })).toEqual({ haendler: true, markt: true, store: false });
	});
});

describe("kopfpreise (f2l)", () => {
	it("nennt beide Preise", () => {
		expect(kopf({ markt: { preisCents: 1250 }, store: { preisCents: 2999 } })).toEqual(["gebraucht 12,50 €", "Store 29,99 €"]);
	});

	it("fehlt alles, steht einmal unbekannt", () => {
		expect(kopf({})).toEqual(["unbekannt"]);
	});

	it("mit Disc im Regal zaehlt nur der Store", () => {
		expect(kopf({ exemplare: [{}], markt: { preisCents: 1250 }, store: { preisCents: 2999 } })).toEqual(["Store 29,99 €"]);
	});

	it("was nicht erhoben wird, heisst nicht unbekannt", () => {
		expect(kopf({ plattform: "PS3", exemplare: [{}] })).toEqual([]);
		expect(kopf({ plattform: "PS3" })).toEqual(["unbekannt"]);
		expect(kopf({ exemplare: [{}], nichtImStoreAm: "2026-12-01 10:00:00" })).toEqual([]);
	});
});

describe("Diagramm (f2l)", () => {
	const punkte = [p("haendler", "01", 1200), p("markt", "01", 800), p("markt", "10", 600)];
	const m = masse(punkte, 300, zeit("2026-12-01 08:00:00"), zeit("2026-12-16 08:00:00"));

	it("ein Tippen waehlt die naechste Kurve und darin die geltende Stufe", () => {
		const x = m.x(zeit("2026-12-05 08:00:00"));
		expect(naechsterPunkt(punkte, m, x, m.y(820))).toBe(punkte[1]);
		expect(naechsterPunkt(punkte, m, x, m.y(1190))).toBe(punkte[0]);
		expect(naechsterPunkt(punkte, m, m.x(zeit("2026-12-12 08:00:00")), m.y(650))).toBe(punkte[2]);
	});

	it("hat immer ein bis fuenf Netzlinien im Bild", () => {
		for (const [a, b] of [[905, 907], [1000, 1000], [499, 6999], [100, 59_999], [5, 20]]) {
			const n = masse([p("markt", "01", a), p("markt", "02", b)], 300, 0, 1).netz;
			expect(n.length).toBeGreaterThan(0);
			expect(n.length).toBeLessThanOrEqual(5);
		}
	});
});

describe("sollSuchen (f2l)", () => {
	const igdb = (id: number | null) => ({ id }) as Parameters<typeof sollSuchen>[0]["igdb"];
	const nie = { bild: null, wahl: "automatisch", gesuchtAm: null } as const;

	it("sucht einmal je Oeffnen, wenn verknuepft und nie gesucht", () => {
		expect(sollSuchen({ igdb: igdb(7), hintergrund: nie }, null)).toBe(true);
		expect(sollSuchen({ igdb: igdb(7), hintergrund: nie }, 7)).toBe(false);
		expect(sollSuchen({ igdb: igdb(8), hintergrund: nie }, 7)).toBe(true);
	});

	it("sonst nicht: gesucht, gewaehlt, ohne Verknuepfung, ohne das Feld", () => {
		expect(sollSuchen({ igdb: igdb(7), hintergrund: { ...nie, gesuchtAm: "2026-12-16 10:00:00" } }, null)).toBe(false);
		expect(sollSuchen({ igdb: igdb(7), hintergrund: { ...nie, wahl: "keines" } }, null)).toBe(false);
		expect(sollSuchen({ igdb: igdb(null), hintergrund: nie }, null)).toBe(false);
		expect(sollSuchen({ igdb: igdb(7) }, null)).toBe(false);
	});
});
