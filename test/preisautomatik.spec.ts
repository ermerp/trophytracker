import { describe, expect, it } from "vitest";
import { automatik as ausReihen, beimVerlassen } from "../frontend/src/spieldetail/preisautomatik";
import { alarmPruefen, type AlarmLage } from "../src/domain/preisalarm";
import { reihenLagen, type Rohpunkt } from "../src/domain/preisverlauf";

/**
 * Das Feld "Preisalarm unter" zeigt den Wert, bei dem der Ausloeser wirklich
 * meldet. Seine Definition steht in src/domain/preisalarm.ts - diese Tests
 * lassen beide gegeneinander laufen, statt die Regel abzuschreiben.
 */
type Reihe = "haendler" | "markt" | "store";
const JETZT = "2026-12-16 18:00:00";
const TAG = 86_400_000;
const vor = (tage: number, plusMs = 0) =>
	new Date(Date.parse("2026-12-16T18:00:00Z") - tage * TAG + plusMs).toISOString().slice(0, 19).replace("T", " ");
const p = (reihe: Reihe, tage: number, preisCents: number, plusMs = 0): Rohpunkt => {
	const stand = vor(tage, plusMs);
	return { reihe, stand, preisCents, quelle: "x", fassung: null, eimer: stand.slice(0, 10), nurPreisgleich: 0 };
};
type Punkte = Rohpunkt[];

/** Der Weg der Route: erst die Reihen des Worker, daraus der Wert. */
const automatik = (punkte: Punkte, kanal: "gebraucht" | "store", bis: string) => ausReihen(reihenLagen(punkte), kanal, bis);

/** Meldet der echte Ausloeser bei diesem Preis in dieser Reihe ein Allzeittief? */
function meldet(punkte: Punkte, kanal: "gebraucht" | "store", reihe: Reihe, preisCents: number): boolean {
	const lage: AlarmLage = {
		releaseId: 1,
		disc: kanal === "gebraucht" ? "ja" : "nein",
		kaufVerworfen: false,
		hatGebrauchtreihe: true,
		grenzeCents: null,
		grenzeAm: null,
		punkte: {},
		offen: {},
		letzteGrenzeAm: null,
	};
	for (const x of punkte) (lage.punkte[x.reihe] ??= []).push({ preisCents: x.preisCents, am: x.stand });
	return alarmPruefen(lage, kanal, [{ reihe, preisCents, ebayItemId: null }], new Date("2026-12-16T18:00:00Z")) !== null;
}

describe("automatik (f2l) gegen alarmPruefen", () => {
	it("die Schwelle meldet, ein Cent darueber nicht - ueber alle Rundungen", () => {
		for (let tief = 500; tief < 520; tief++) {
			const punkte = [p("markt", 40, tief + 300), p("markt", 20, tief), p("markt", 3, tief + 90)];
			const a = automatik(punkte, "gebraucht", JETZT);
			expect(a.cents).not.toBeNull();
			expect(meldet(punkte, "gebraucht", "markt", a.cents!)).toBe(true);
			expect(meldet(punkte, "gebraucht", "markt", a.cents! + 1)).toBe(false);
		}
	});

	it("30 Tage auf die Sekunde: davor kein Wert, ab dann einer", () => {
		const alt = [p("markt", 30, 1000), p("markt", 5, 900)];
		const jung = [p("markt", 30, 1000, 1000), p("markt", 5, 900)];
		expect(automatik(alt, "gebraucht", JETZT).cents).toBe(810);
		expect(meldet(alt, "gebraucht", "markt", 810)).toBe(true);
		expect(automatik(jung, "gebraucht", JETZT).cents).toBeNull();
		expect(meldet(jung, "gebraucht", "markt", 1)).toBe(false);
	});

	it("nennt vor dem Anlauf den Tag, ab dem es ihn gibt", () => {
		const a = automatik([p("markt", 12, 1000), p("haendler", 20, 1500)], "gebraucht", JETZT);
		expect(a).toMatchObject({ cents: null, wartet: false });
		expect(a.abMs).toBe(Date.parse("2026-12-26T18:00:00Z"));
	});

	it("ein einziger Punkt reicht auch nach 30 Tagen nicht", () => {
		const eins = [p("store", 45, 2999)];
		expect(automatik(eins, "store", JETZT)).toMatchObject({ cents: null, abMs: null, wartet: true });
		expect(meldet(eins, "store", "store", 1)).toBe(false);
	});

	it("rechnet Haendler und Markt getrennt und zeigt die hoehere Schwelle", () => {
		const punkte = [p("haendler", 40, 2000), p("haendler", 10, 2100), p("markt", 40, 1000), p("markt", 10, 1200)];
		const a = automatik(punkte, "gebraucht", JETZT);
		expect(a.schwellen).toEqual([
			{ reihe: "haendler", cents: 1800 },
			{ reihe: "markt", cents: 900 },
		]);
		expect(a.cents).toBe(1800);
		for (const s of a.schwellen) {
			expect(meldet(punkte, "gebraucht", s.reihe, s.cents)).toBe(true);
			expect(meldet(punkte, "gebraucht", s.reihe, s.cents + 1)).toBe(false);
		}
	});

	it("der andere Kanal zaehlt nicht", () => {
		const punkte = [p("store", 40, 500), p("store", 10, 600), p("markt", 40, 2000), p("markt", 10, 2100)];
		expect(automatik(punkte, "gebraucht", JETZT).cents).toBe(1800);
		expect(automatik(punkte, "store", JETZT).cents).toBe(450);
	});

	it("ohne Punkte gibt es weder Wert noch Datum", () => {
		expect(automatik([], "gebraucht", JETZT)).toEqual({ schwellen: [], cents: null, abMs: null, wartet: false });
	});
});

describe("beimVerlassen (f2l)", () => {
	it("speichert den automatischen Wert nie: unberuehrt oder unveraendert wieder da", () => {
		expect(beimVerlassen(null, null, 810)).toEqual({ art: "nichts" });
		expect(beimVerlassen("8,10", null, 810)).toEqual({ art: "nichts" });
		expect(beimVerlassen("8.1", null, 810)).toEqual({ art: "nichts" });
	});

	it("speichert einen anderen Wert", () => {
		expect(beimVerlassen("7,50", null, 810)).toEqual({ art: "speichern", cents: 750 });
	});

	it("laesst eine eigene Grenze stehen, wenn sich nichts geaendert hat", () => {
		expect(beimVerlassen("7,50", 750, 810)).toEqual({ art: "nichts" });
	});

	it("eine eigene Grenze laesst sich auch auf den automatischen Betrag setzen", () => {
		expect(beimVerlassen("8,10", 750, 810)).toEqual({ art: "speichern", cents: 810 });
	});

	it("leer nimmt die eigene Grenze zurueck - null, nicht 0", () => {
		expect(beimVerlassen("", 750, 810)).toEqual({ art: "speichern", cents: null });
		expect(beimVerlassen("", null, 810)).toEqual({ art: "nichts" });
	});

	it("meldet, was kein Betrag ist", () => {
		expect(beimVerlassen("billig", null, 810)).toEqual({ art: "falsch" });
		expect(beimVerlassen("0", 750, null)).toEqual({ art: "falsch" });
	});
});
