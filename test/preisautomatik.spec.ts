import { describe, expect, it } from "vitest";
import { automatik as ausReihen, beimVerlassen, schwellenText } from "../frontend/src/spieldetail/preisautomatik";
import { alarmPruefen, tiefsterGemeldeter, type AlarmLage, type Gemeldet } from "../src/domain/preisalarm";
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
const automatik = (punkte: Punkte, kanal: "gebraucht" | "store", bis: string, gemeldet: Gemeldet[] = []) => {
	const jetzt = new Date(`${bis.replace(" ", "T")}Z`);
	return ausReihen(reihenLagen(punkte, jetzt), kanal, bis, tiefsterGemeldeter(gemeldet, jetzt));
};

/** Meldet der echte Ausloeser bei diesem Preis in dieser Reihe - gleich nach welcher Regel? */
function meldet(punkte: Punkte, kanal: "gebraucht" | "store", reihe: Reihe, preisCents: number, gemeldet: Gemeldet[] = []): boolean {
	const lage: AlarmLage = {
		releaseId: 1,
		disc: kanal === "gebraucht" ? "ja" : "nein",
		kaufVerworfen: false,
		hatGebrauchtreihe: true,
		grenzeCents: null,
		grenzeAm: null,
		punkte: {},
		offen: {},
		gemeldet: { [kanal]: gemeldet },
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
			{ reihe: "haendler", cents: 1800, regel: "tief" },
			{ reihe: "markt", cents: 900, regel: "tief" },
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

describe("automatik mit dem ueblichen Preis (20g-b) gegen alarmPruefen", () => {
	/** Die Schwelle einer einzelnen Markt-Reihe: Sie meldet, ein Cent mehr nicht. */
	const geprueft = (punkte: Punkte, gemeldet: Gemeldet[] = []) => {
		const a = automatik(punkte, "gebraucht", JETZT, gemeldet);
		expect(meldet(punkte, "gebraucht", "markt", a.cents!, gemeldet), `${a.cents} meldet`).toBe(true);
		expect(meldet(punkte, "gebraucht", "markt", a.cents! + 1, gemeldet), `${a.cents! + 1} meldet nicht`).toBe(false);
		return a.schwellen[0]!;
	};

	it("die Schwelle meldet, ein Cent darueber nicht - ueber alle Rundungen und beide Bedingungen", () => {
		for (const ab of [1500, 1990, 2990]) {
			for (let median = ab; median < ab + 25; median++) {
				const s = geprueft([p("markt", 90, 800), p("markt", 80, median)]);
				expect(s).toMatchObject({ regel: "median", medianCents: median, prozent: median >= 1997 });
			}
		}
	});

	it("ein tiefer juengster Preis sperrt den Median: nur noch das Tief", () => {
		expect(geprueft([p("markt", 90, 1500), p("markt", 80, 4000), p("markt", 2, 3001)])).toMatchObject({ regel: "median", cents: 3000 });
		expect(geprueft([p("markt", 90, 1500), p("markt", 80, 4000), p("markt", 2, 3000)])).toMatchObject({ regel: "tief", cents: 1350 });
	});

	it("juengster Preis unter 75 %, aber ohne 5 EUR Abstand sperrt nicht", () => {
		expect(geprueft([p("markt", 90, 1000), p("markt", 80, 1800), p("markt", 2, 1340)])).toMatchObject({ regel: "median", cents: 1300, prozent: false });
	});

	it("es gilt die hoehere der beiden Regeln, bei Gleichstand das Tief", () => {
		expect(geprueft([p("markt", 90, 3900), p("markt", 80, 4000)])).toMatchObject({ regel: "tief", cents: 3510 });
		// 10 % unter 30,00 und 25 % unter 36,00 sind beide 27,00.
		expect(geprueft([p("markt", 90, 3000), p("markt", 80, 3600)])).toMatchObject({ regel: "tief", cents: 2700 });
	});

	it("ein ueblicher Preis unter 5 EUR ergibt keine Schwelle", () => {
		expect(geprueft([p("markt", 90, 100), p("markt", 80, 450)])).toMatchObject({ regel: "tief", cents: 90 });
	});

	it("wiegt nach Zeit wie der Ausloeser", () => {
		expect(geprueft([p("markt", 90, 1500), p("markt", 80, 4000), p("markt", 6, 3100), p("markt", 5, 3200), p("markt", 4, 3300)])).toMatchObject({
			regel: "median",
			medianCents: 4000,
		});
	});

	it("Haendler und Markt behalten je ihre Regel", () => {
		const punkte = [p("haendler", 90, 2000), p("haendler", 80, 2100), p("markt", 90, 800), p("markt", 80, 2400)];
		const a = automatik(punkte, "gebraucht", JETZT);
		expect(a.schwellen).toEqual([
			{ reihe: "haendler", cents: 1800, regel: "tief" },
			{ reihe: "markt", cents: 1800, regel: "median", medianCents: 2400, prozent: true },
		]);
		for (const s of a.schwellen) {
			expect(meldet(punkte, "gebraucht", s.reihe, s.cents)).toBe(true);
			expect(meldet(punkte, "gebraucht", s.reihe, s.cents + 1)).toBe(false);
		}
	});

	it("die Bremse: hoechstens ein Cent unter dem zuletzt gemeldeten Preis", () => {
		const punkte = [p("markt", 90, 1500), p("markt", 80, 4000)]; // Schwelle 30,00, Tief 13,50
		const am = (tage: number, preisCents: number): Gemeldet => ({ preisCents, am: vor(tage) });
		expect(geprueft(punkte, [am(5, 2500)])).toEqual({ reihe: "markt", cents: 2499, regel: "gemeldet", gemeldetCents: 2500 });
		// Genau auf der Schwelle gemeldet bremst, darueber nicht.
		expect(geprueft(punkte, [am(5, 3000)])).toMatchObject({ regel: "gemeldet", cents: 2999 });
		expect(geprueft(punkte, [am(5, 3001)])).toMatchObject({ regel: "median", cents: 3000 });
		// 30 Tage alt: geloest.
		expect(geprueft(punkte, [am(30, 2500)])).toMatchObject({ regel: "median", cents: 3000 });
		// Nicht ueber dem Wert des Tiefs: dann gilt das Tief.
		expect(geprueft(punkte, [am(5, 1352)])).toMatchObject({ regel: "gemeldet", cents: 1351 });
		expect(geprueft(punkte, [am(5, 1351)])).toMatchObject({ regel: "tief", cents: 1350 });
		expect(geprueft(punkte, [am(5, 900)])).toMatchObject({ regel: "tief", cents: 1350 });
	});

	it("gebremst zaehlt der juengste Preis gegen die Schwelle, nicht gegen den gebremsten Wert", () => {
		const punkte = [p("markt", 90, 1500), p("markt", 80, 4000), p("markt", 2, 2900)];
		expect(geprueft(punkte, [{ preisCents: 2500, am: vor(5) }])).toMatchObject({ regel: "tief", cents: 1350 });
	});

	it("eine Antwort von vor 20g-b (Offline-Cache) ergibt das Tief", () => {
		const alt = [{ reihe: "markt" as const, tiefCents: 1000, ersterAm: vor(90), anzahl: 3 }];
		expect(ausReihen(alt, "gebraucht", JETZT, null).schwellen).toEqual([{ reihe: "markt", cents: 900, regel: "tief" }]);
	});
});

describe("schwellenText (20g-b)", () => {
	const text = (...s: Parameters<typeof schwellenText>[0]) => schwellenText(s).replace(/\u00a0/g, " ");
	const tief = (reihe: Reihe, cents: number) => ({ reihe, cents, regel: "tief" as const });
	const median = (reihe: Reihe, cents: number, medianCents: number, prozent = true) => ({ reihe, cents, regel: "median" as const, medianCents, prozent });

	it("nennt bei einer Reihe die Regel", () => {
		expect(text(tief("store", 900))).toBe("10 % unter dem bisherigen Tief");
		expect(text(median("store", 1874, 2499))).toBe("25 % unter dem üblichen Preis von 24,99 €");
		expect(text(median("store", 1000, 1500, false))).toBe("5 € unter dem üblichen Preis von 15,00 €");
	});

	it("nennt gebremst den zuletzt gemeldeten Preis", () => {
		const gebremst = { reihe: "markt" as const, cents: 1391, regel: "gemeldet" as const, gemeldetCents: 1392 };
		expect(text(gebremst)).toBe("tiefer als die zuletzt gemeldeten 13,92 €");
		expect(text(tief("haendler", 1800), gebremst)).toBe(
			"Händler 18,00 € (10 % unter dem bisherigen Tief), Markt 13,91 € (tiefer als die zuletzt gemeldeten 13,92 €)",
		);
	});

	it("nennt bei zwei Reihen beide Werte, die Regel einmal, wenn es zweimal das Tief ist", () => {
		expect(text(tief("haendler", 1800), tief("markt", 900))).toBe("10 % unter dem bisherigen Tief (Händler 18,00 €, Markt 9,00 €)");
		expect(text(tief("haendler", 1800), median("markt", 1350, 1800))).toBe(
			"Händler 18,00 € (10 % unter dem bisherigen Tief), Markt 13,50 € (25 % unter dem üblichen Preis von 18,00 €)",
		);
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
