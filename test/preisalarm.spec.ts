import { describe, it, expect } from "vitest";
import { alarmKanal, alarmPruefen, medianPreis, tiefsterGemeldeter, type AlarmLage, type Punkt } from "../src/domain/preisalarm";

const JETZT = new Date("2026-11-05T21:00:00Z");

/** Punkte im Abstand von Tagen vor JETZT, aeltester zuerst. */
const reihe = (...p: Array<[tageVorher: number, cents: number]>): Punkt[] =>
	p.map(([t, c]) => ({
		preisCents: c,
		am: new Date(JETZT.getTime() - t * 86_400_000).toISOString().slice(0, 19).replace("T", " "),
	}));

const lage = (teil: Partial<AlarmLage> = {}): AlarmLage => ({
	releaseId: 7,
	disc: "ja",
	kaufVerworfen: false,
	hatGebrauchtreihe: true,
	grenzeCents: null,
	grenzeAm: null,
	punkte: {},
	offen: {},
	gemeldet: {},
	letzteGrenzeAm: null,
	...teil,
});

describe("alarmKanal", () => {
	it("Disc ja -> Gebrauchtpreis, nein -> Store", () => {
		expect(alarmKanal("ja", false, false)).toBe("gebraucht");
		expect(alarmKanal("nein", false, true)).toBe("store");
	});

	it("physisch nicht gewuenscht schlaegt Disc ja", () => {
		expect(alarmKanal("ja", true, true)).toBe("store");
	});

	it("unbekannt folgt der Gebrauchtreihe, zur Lesezeit", () => {
		expect(alarmKanal("unbekannt", false, true)).toBe("gebraucht");
		expect(alarmKanal("unbekannt", false, false)).toBe("store");
	});
});

describe("alarmPruefen - Allzeittief", () => {
	const alt = { punkte: { markt: reihe([40, 1000], [20, 950]) } };

	it("meldet ein Tief 10 % unter dem bisherigen, wenn die Reihe 30 Tage alt ist", () => {
		const a = alarmPruefen(lage(alt), "gebraucht", [{ reihe: "markt", preisCents: 855, ebayItemId: "x" }], JETZT);
		expect(a).toMatchObject({ art: "tief", reihe: "markt", preisCents: 855, vorherCents: 950, ebayItemId: "x", ersetzt: null });
	});

	it("genau 10 % ist ein Treffer, knapp darueber nicht", () => {
		expect(alarmPruefen(lage(alt), "gebraucht", [{ reihe: "markt", preisCents: 855, ebayItemId: null }], JETZT)).not.toBeNull();
		expect(alarmPruefen(lage(alt), "gebraucht", [{ reihe: "markt", preisCents: 856, ebayItemId: null }], JETZT)).toBeNull();
	});

	it("die Mindesthistorie zaehlt in Tagen: 29 Tage reichen nicht", () => {
		const jung = { punkte: { markt: reihe([29, 1000], [10, 950]) } };
		expect(alarmPruefen(lage(jung), "gebraucht", [{ reihe: "markt", preisCents: 500, ebayItemId: null }], JETZT)).toBeNull();
	});

	it("braucht drei Punkte mit dem neuen - ein stabiler Preis mit zwei alten reicht", () => {
		const einer = { punkte: { markt: reihe([60, 1000]) } };
		expect(alarmPruefen(lage(einer), "gebraucht", [{ reihe: "markt", preisCents: 500, ebayItemId: null }], JETZT)).toBeNull();
		const zwei = { punkte: { markt: reihe([60, 1000], [59, 1000]) } };
		expect(alarmPruefen(lage(zwei), "gebraucht", [{ reihe: "markt", preisCents: 500, ebayItemId: null }], JETZT)).not.toBeNull();
	});

	it("verrechnet Haendler und Markt nie: das Tief der EIGENEN Reihe zaehlt", () => {
		const zwei = { punkte: { markt: reihe([40, 1000], [20, 1000]), haendler: reihe([40, 700], [20, 700]) } };
		// 880 ist 12 % unter dem Markt-Tief, aber ueber dem Haendler-Tief.
		const a = alarmPruefen(lage(zwei), "gebraucht", [{ reihe: "markt", preisCents: 880, ebayItemId: null }], JETZT);
		expect(a).toMatchObject({ reihe: "markt", vorherCents: 1000 });
	});

	it("meldet aus zwei Reihen EINE Meldung mit dem tiefsten Preis", () => {
		const zwei = { punkte: { markt: reihe([40, 1226], [20, 1226]), haendler: reihe([40, 1226], [20, 1226]) } };
		const a = alarmPruefen(
			lage(zwei),
			"gebraucht",
			[
				{ reihe: "haendler", preisCents: 1084, ebayItemId: "h" },
				{ reihe: "markt", preisCents: 1050, ebayItemId: "m" },
			],
			JETZT,
		);
		expect(a).toMatchObject({ reihe: "markt", preisCents: 1050, ebayItemId: "m" });
	});

	it("meldet nichts auf dem fremden Kanal", () => {
		const s = { disc: "ja", punkte: { store: reihe([40, 3000], [20, 3000]) } };
		expect(alarmPruefen(lage(s), "store", [{ reihe: "store", preisCents: 1000, ebayItemId: null }], JETZT)).toBeNull();
	});

	it("Store-Zweig bei Disc nein", () => {
		const s = { disc: "nein", hatGebrauchtreihe: false, punkte: { store: reihe([40, 3000], [20, 2999]) } };
		expect(alarmPruefen(lage(s), "store", [{ reihe: "store", preisCents: 1499, ebayItemId: null }], JETZT)).toMatchObject({
			kanal: "store",
			reihe: "store",
		});
	});

});

describe("alarmPruefen - eine offene Meldung folgt dem Preis (06.11.2026)", () => {
	const markt = (preisCents: number) => [{ reihe: "markt" as const, preisCents, ebayItemId: "neu" }];
	// Die Lage NACH der Meldung: Der gemeldete Preis steht schon in der Reihe.
	const tief = {
		punkte: { markt: reihe([40, 1000], [20, 1000], [1, 800]) },
		offen: { gebraucht: { id: 3, art: "tief" as const, preisCents: 800, vorherCents: 1000, ebayItemId: "neu" } },
	};
	const grenze = {
		grenzeCents: 1500,
		grenzeAm: "2026-10-01 10:00:00",
		letzteGrenzeAm: "2026-10-30 10:00:00",
		punkte: { markt: reihe([40, 2000], [1, 1200]) },
		offen: { gebraucht: { id: 4, art: "grenze" as const, preisCents: 1200, vorherCents: 1500, ebayItemId: "neu" } },
	};

	it("ein gleicher Preis aendert nichts", () => {
		expect(alarmPruefen(lage(tief), "gebraucht", markt(800), JETZT)).toBeNull();
	});

	it("gleicher Preis, anderes Angebot: Die Meldung bleibt und zeigt auf das Angebot, das noch da ist", () => {
		expect(alarmPruefen(lage(tief), "gebraucht", [{ reihe: "markt", preisCents: 800, ebayItemId: "b" }], JETZT)).toMatchObject({
			art: "tief",
			preisCents: 800,
			vorherCents: 1000,
			ebayItemId: "b",
			ersetzt: 3,
		});
	});

	it("kommt der entfallene Preis wieder, meldet er neu - auch ohne eigenen Ausloeser", () => {
		const wieder = { punkte: tief.punkte, entfallen: { gebraucht: { id: 3, art: "tief" as const, preisCents: 800, vorherCents: 1000 } } };
		expect(alarmPruefen(lage(wieder), "gebraucht", markt(800), JETZT)).toMatchObject({ art: "tief", preisCents: 800, vorherCents: 1000, ersetzt: null });
		expect(alarmPruefen(lage(wieder), "gebraucht", markt(790), JETZT)).toMatchObject({ preisCents: 790, ersetzt: null });
		expect(alarmPruefen(lage(wieder), "gebraucht", markt(801), JETZT)).toBeNull();
	});

	it("eine entfallene Grenz-Meldung kommt wieder, sobald der Preis unter der Grenze liegt", () => {
		const { offen: _, ...ohne } = grenze;
		const wieder = { ...ohne, entfallen: { gebraucht: { id: 4, art: "grenze" as const, preisCents: 1200, vorherCents: 1500 } } };
		expect(alarmPruefen(lage(wieder), "gebraucht", markt(1400), JETZT)).toMatchObject({ art: "grenze", preisCents: 1400, vorherCents: 1500, ersetzt: null });
		expect(alarmPruefen(lage(wieder), "gebraucht", markt(1500), JETZT)).toBeNull();
		expect(alarmPruefen(lage({ ...wieder, grenzeCents: null }), "gebraucht", markt(1400), JETZT)).toBeNull();
	});

	it("ein tieferer Preis ersetzt sie auch dann, wenn er selbst nicht ausgeloest haette", () => {
		// 760 ist nur 5 % unter dem Tief von 800.
		expect(alarmPruefen(lage(tief), "gebraucht", markt(760), JETZT)).toEqual({
			art: "tief",
			reihe: "markt",
			preisCents: 760,
			vorherCents: 1000,
			ebayItemId: "neu",
			fassungName: null,
			releaseId: lage().releaseId,
			kanal: "gebraucht",
			ersetzt: 3,
		});
		expect(alarmPruefen(lage(grenze), "gebraucht", markt(1100), JETZT)).toMatchObject({ art: "grenze", preisCents: 1100, vorherCents: 1500, ersetzt: 4 });
	});

	it("ein Preis, der selbst ausloest, traegt sein neues Tief", () => {
		expect(alarmPruefen(lage(tief), "gebraucht", markt(700), JETZT)).toMatchObject({ art: "tief", preisCents: 700, vorherCents: 800, ersetzt: 3 });
	});

	it("ist der Preis weg, entfaellt sie - teurer oder gar kein Angebot", () => {
		expect(alarmPruefen(lage(tief), "gebraucht", markt(900), JETZT)).toEqual({ entfaellt: 3 });
		expect(alarmPruefen(lage(tief), "gebraucht", [], JETZT)).toEqual({ entfaellt: 3 });
	});

	it("eine Grenz-Meldung bleibt, solange der Preis unter der Grenze liegt", () => {
		expect(alarmPruefen(lage(grenze), "gebraucht", markt(1300), JETZT)).toMatchObject({ art: "grenze", preisCents: 1300, vorherCents: 1500, ersetzt: 4 });
		expect(alarmPruefen(lage(grenze), "gebraucht", markt(1500), JETZT)).toEqual({ entfaellt: 4 });
		expect(alarmPruefen(lage(grenze), "gebraucht", [], JETZT)).toEqual({ entfaellt: 4 });
	});

	it("ohne offene Meldung und ohne Preis geschieht nichts", () => {
		expect(alarmPruefen(lage({ punkte: tief.punkte }), "gebraucht", [], JETZT)).toBeNull();
	});

	it("gehoert das Release inzwischen zum anderen Kanal, faellt die Meldung nur noch weg", () => {
		const anders = { ...tief, disc: "nein" };
		expect(alarmPruefen(lage(anders), "gebraucht", markt(700), JETZT)).toBeNull();
		expect(alarmPruefen(lage(anders), "gebraucht", markt(900), JETZT)).toEqual({ entfaellt: 3 });
	});
});

describe("alarmPruefen - Grenze", () => {
	const unter = [{ reihe: "markt" as const, preisCents: 795, ebayItemId: null }];

	it("eine neu gesetzte Grenze ueber dem aktuellen Preis meldet beim naechsten Lauf", () => {
		const l = lage({ grenzeCents: 1000, grenzeAm: "2026-11-05 10:00:00", punkte: { markt: reihe([3, 795]) } });
		expect(alarmPruefen(l, "gebraucht", unter, JETZT)).toMatchObject({ art: "grenze", vorherCents: 1000, preisCents: 795 });
	});

	it("bleibt still, solange der Preis darunter bleibt und schon gemeldet ist", () => {
		const l = lage({
			grenzeCents: 1000,
			grenzeAm: "2026-11-01 10:00:00",
			letzteGrenzeAm: "2026-11-02 21:00:00",
			punkte: { markt: reihe([3, 795]) },
		});
		expect(alarmPruefen(l, "gebraucht", unter, JETZT)).toBeNull();
	});

	it("wird wieder scharf, wenn der Preis ueber die Grenze ging", () => {
		const l = lage({
			grenzeCents: 1000,
			grenzeAm: "2026-11-01 10:00:00",
			letzteGrenzeAm: "2026-11-02 21:00:00",
			punkte: { markt: reihe([3, 795], [1, 1200]) },
		});
		expect(alarmPruefen(l, "gebraucht", unter, JETZT)).toMatchObject({ art: "grenze" });
	});

	it("wird wieder scharf, wenn die Grenze nach der letzten Meldung neu gesetzt ist", () => {
		const l = lage({
			grenzeCents: 900,
			grenzeAm: "2026-11-04 10:00:00",
			letzteGrenzeAm: "2026-11-02 21:00:00",
			punkte: { markt: reihe([3, 795]) },
		});
		expect(alarmPruefen(l, "gebraucht", unter, JETZT)).toMatchObject({ art: "grenze", vorherCents: 900 });
	});

	it("ohne Grenze kein Grenz-Alarm", () => {
		expect(alarmPruefen(lage({ punkte: { markt: reihe([3, 795]) } }), "gebraucht", unter, JETZT)).toBeNull();
	});

	it("der Preis auf der Grenze ist kein Unterschreiten", () => {
		const l = lage({ grenzeCents: 795, grenzeAm: "2026-11-05 10:00:00" });
		expect(alarmPruefen(l, "gebraucht", unter, JETZT)).toBeNull();
	});

	it("Grenze und Allzeittief zugleich: eine Meldung, bei Gleichstand das Tief", () => {
		const l = lage({ grenzeCents: 1000, grenzeAm: "2026-11-05 10:00:00", punkte: { markt: reihe([40, 1000], [20, 950]) } });
		expect(alarmPruefen(l, "gebraucht", unter, JETZT)).toMatchObject({ art: "tief", preisCents: 795 });
	});
});

describe("alarmPruefen - hoehere Store-Fassung (Nachtrag 20j-d)", () => {
	// Ein Release ohne Disc alarmiert ueber den Store; die alten Punkte sind
	// die der eigenen Fassung (79,99), der Sale der Deluxe kostet 59,39.
	const store = (teil: Partial<AlarmLage> = {}) =>
		lage({ disc: "nein", hatGebrauchtreihe: false, punkte: { store: reihe([60, 7999], [30, 7999]) }, ...teil });
	const deluxe = [{ reihe: "store" as const, preisCents: 5939, ebayItemId: null, fassung: { name: "Spiel Digital Deluxe Edition" } }];

	it("meldet beim ersten Lauf nach dem Deploy kein Allzeittief - kein alter Punkt traegt eine Produkt-Id", () => {
		expect(alarmPruefen(store({ storeMitProdukt: false }), "store", deluxe, JETZT)).toBeNull();
	});

	it("meldet ab dem zweiten Lauf normal und nennt die Fassung", () => {
		expect(alarmPruefen(store({ storeMitProdukt: true }), "store", deluxe, JETZT)).toMatchObject({
			art: "tief",
			preisCents: 5939,
			vorherCents: 7999,
			fassungName: "Spiel Digital Deluxe Edition",
		});
	});

	it("faengt nur die hoehere Fassung ab - die eigene meldet auch beim ersten Lauf", () => {
		const eigene = [{ reihe: "store" as const, preisCents: 5939, ebayItemId: null }];
		expect(alarmPruefen(store({ storeMitProdukt: false }), "store", eigene, JETZT)).toMatchObject({ art: "tief", fassungName: null });
	});

	it("faengt die Grenze nicht ab", () => {
		const a = alarmPruefen(store({ storeMitProdukt: false, grenzeCents: 6000, grenzeAm: "2026-10-01 00:00:00" }), "store", deluxe, JETZT);
		expect(a).toMatchObject({ art: "grenze", preisCents: 5939, vorherCents: 6000, fassungName: "Spiel Digital Deluxe Edition" });
	});
});

describe("medianPreis - zeitgewichtet, als Treppe (Nachtrag 20g-b)", () => {
	it("wiegt jeden Preis mit seiner Dauer, nicht mit der Zahl der Punkte", () => {
		// 2000 gilt 20 von 30 Tagen; von den sechs Punkten im Fenster stehen fuenf auf 1000 bis 1400.
		const p = reihe([30, 2000], [10, 1000], [8, 1100], [6, 1200], [4, 1300], [2, 1400]);
		expect(medianPreis(p, JETZT)).toBe(2000);
	});

	it("der letzte Preis gilt bis jetzt", () => {
		expect(medianPreis(reihe([30, 2000], [29, 2100], [28, 2200], [20, 900]), JETZT)).toBe(900);
	});

	it("ein Punkt vor dem Fenster zaehlt mit dem Teil, der hineinragt - und nur mit dem", () => {
		// 2000 gilt seit 100 Tagen, ragt aber nur 16 bzw. 14 Tage ins Fenster.
		expect(medianPreis(reihe([100, 2000], [14, 1000]), JETZT)).toBe(2000);
		expect(medianPreis(reihe([100, 2000], [16, 1000]), JETZT)).toBe(1000);
	});

	it("ein Preis, der vor dem Fenster endete, zaehlt nicht", () => {
		expect(medianPreis(reihe([200, 100], [31, 2000]), JETZT)).toBe(2000);
	});

	it("genau die Haelfte reicht: der tiefere der beiden Preise, kein Mittelwert", () => {
		expect(medianPreis(reihe([30, 2000], [15, 1000]), JETZT)).toBe(1000);
		expect(medianPreis(reihe([30, 1000], [15, 2000]), JETZT)).toBe(1000);
	});

	it("derselbe Preis an zwei Stellen zaehlt zusammen", () => {
		// 1500 gilt 16 Tage in zwei Stuecken, keines allein waere die Mehrheit.
		expect(medianPreis(reihe([30, 1500], [22, 900], [15, 2500], [8, 1500]), JETZT)).toBe(1500);
	});

	it("die Reihenfolge der Punkte ist egal", () => {
		const p = reihe([100, 2000], [30, 1900], [10, 1000], [2, 1400]);
		expect(medianPreis([p[2]!, p[0]!, p[3]!, p[1]!], JETZT)).toBe(medianPreis(p, JETZT));
		expect(medianPreis([p[2]!, p[0]!, p[3]!, p[1]!], JETZT)).toBe(1900);
	});

	it("ohne Punkte gibt es keinen", () => {
		expect(medianPreis([], JETZT)).toBeNull();
	});
});

describe("alarmPruefen - Median (Nachtrag 20g-b)", () => {
	const markt = (preisCents: number) => [{ reihe: "markt" as const, preisCents, ebayItemId: "x" }];
	// Ein altes, tiefes Tief haelt das Allzeittief aus dem Spiel.
	const ab = (median: number, tief: number, ...danach: Array<[number, number]>) =>
		lage({ punkte: { markt: reihe([90, tief], [80, median], ...danach) } });
	const pruefe = (l: AlarmLage, cents: number) => alarmPruefen(l, "gebraucht", markt(cents), JETZT);

	it("meldet, was weit unter dem ueblichen Preis liegt, aber kein Tief ist", () => {
		expect(pruefe(ab(2499, 1500), 1699)).toEqual({
			art: "median",
			reihe: "markt",
			preisCents: 1699,
			vorherCents: 2499,
			ebayItemId: "x",
			fassungName: null,
			releaseId: 7,
			kanal: "gebraucht",
			ersetzt: null,
		});
	});

	it("25 % ohne 5 EUR Abstand reichen nicht", () => {
		expect(pruefe(ab(1600, 900), 1101)).toBeNull(); // 31 %, 4,99 EUR
		expect(pruefe(ab(1600, 900), 1100)).toMatchObject({ art: "median" }); // genau 5 EUR
	});

	it("5 EUR ohne 25 % reichen nicht", () => {
		expect(pruefe(ab(4000, 2000), 3001)).toBeNull(); // 9,99 EUR, knapp unter 25 %
		expect(pruefe(ab(4000, 2000), 3000)).toMatchObject({ art: "median" }); // genau 25 %
	});

	it("vergleicht ganzzahlig: bei krummem Median entscheidet der Cent", () => {
		// 75 % von 2999 sind 2249,25.
		expect(pruefe(ab(2999, 1500), 2249)).toMatchObject({ art: "median" });
		expect(pruefe(ab(2999, 1500), 2250)).toBeNull();
	});

	it("schweigt, wenn schon der juengste Preis unter der Schwelle lag", () => {
		expect(pruefe(ab(4000, 2000, [3, 2900]), 2500)).toBeNull();
		expect(pruefe(ab(4000, 2000, [3, 3000]), 2500)).toBeNull(); // genau darauf ist auch darunter
		expect(pruefe(ab(4000, 2000, [3, 3001]), 2500)).toMatchObject({ art: "median", vorherCents: 4000 });
	});

	it("der juengste Preis zaehlt, nicht ein frueherer Ausflug unter die Schwelle", () => {
		expect(pruefe(ab(4000, 2000, [5, 2900], [2, 3900]), 2900)).toMatchObject({ art: "median" });
	});

	it("Vorpreis unter 75 %, aber ohne 5 EUR Abstand: noch nicht unterschritten, also meldet er", () => {
		// Median 18 EUR: 75 % sind 13,50, der Abstand verlangt 13,00.
		expect(pruefe(ab(1800, 1200, [3, 1340]), 1300)).toMatchObject({ art: "median", vorherCents: 1800 });
	});

	it("rechnet mit dem zeitgewichteten Median, nicht mit dem der Punkte", () => {
		// Einfacher Median der Punkte: 2600 - 2500 laege keine 25 % darunter.
		const l = lage({ punkte: { markt: reihe([90, 2000], [80, 4000], [6, 2550], [5, 2600], [4, 2600], [3, 3500]) } });
		expect(pruefe(l, 2500)).toMatchObject({ art: "median", vorherCents: 4000 });
	});

	it("der neue Preis gehoert nicht zum Median", () => {
		// 16 Tage alt waere er allein die Mehrheit; gemessen wird gegen die Punkte davor.
		expect(pruefe(ab(4000, 2000, [1, 3500]), 2900)).toMatchObject({ vorherCents: 4000 });
	});

	it("braucht 30 Tage und drei Punkte mit dem neuen, wie das Allzeittief", () => {
		const mit = (...p: Array<[number, number]>) => lage({ punkte: { markt: reihe(...p) } });
		// 2200 liegt nur 8 % unter dem Tief von 2400 - allein der Median koennte melden.
		expect(pruefe(mit([30, 2400], [29, 4000]), 2200)).toMatchObject({ art: "median" });
		expect(pruefe(mit([29, 2400], [28, 4000]), 2200)).toBeNull();
		expect(pruefe(mit([60, 4000]), 2200)).toBeNull();
	});

	it("verrechnet Haendler und Markt nie", () => {
		const l = lage({ punkte: { haendler: reihe([90, 2000], [80, 4000]), markt: reihe([90, 1500], [80, 2200]) } });
		// 1800 liegt weit unter dem Haendler-Median, aber nur 18 % unter dem des Markts.
		expect(pruefe(l, 1800)).toBeNull();
		expect(alarmPruefen(l, "gebraucht", [{ reihe: "haendler", preisCents: 2900, ebayItemId: null }], JETZT)).toMatchObject({ art: "median", reihe: "haendler" });
	});

	it("bei gleichem Preis traegt das Tief vor dem Median", () => {
		const l = lage({ punkte: { markt: reihe([90, 3000], [80, 4000]) } });
		expect(pruefe(l, 2700)).toMatchObject({ art: "tief", vorherCents: 3000 });
		// Auch ueber zwei Reihen, in beiden Reihenfolgen.
		const zwei = lage({ punkte: { haendler: reihe([90, 2000], [80, 4000]), markt: reihe([90, 3000], [80, 3100]) } });
		const h = { reihe: "haendler" as const, preisCents: 2700, ebayItemId: null };
		const m = { reihe: "markt" as const, preisCents: 2700, ebayItemId: null };
		expect(alarmPruefen(zwei, "gebraucht", [h, m], JETZT)).toMatchObject({ art: "tief", reihe: "markt" });
		expect(alarmPruefen(zwei, "gebraucht", [m, h], JETZT)).toMatchObject({ art: "tief", reihe: "markt" });
	});

	it("bei gleichem Preis traegt der Median vor der Grenze", () => {
		const l = { ...ab(4000, 2000), grenzeCents: 3500, grenzeAm: "2026-11-05 10:00:00" };
		expect(pruefe(l, 2900)).toMatchObject({ art: "median", vorherCents: 4000 });
	});

	it("der tiefste Preis traegt, auch gegen ein Allzeittief", () => {
		const l = lage({ punkte: { haendler: reihe([90, 3000], [80, 3100]), markt: reihe([90, 2000], [80, 4000]) } });
		const a = alarmPruefen(
			l,
			"gebraucht",
			[
				{ reihe: "haendler", preisCents: 2600, ebayItemId: null },
				{ reihe: "markt", preisCents: 2500, ebayItemId: null },
			],
			JETZT,
		);
		expect(a).toMatchObject({ art: "median", reihe: "markt", preisCents: 2500 });
	});

	it("faengt die hoehere Store-Fassung beim ersten Lauf ab, danach nicht", () => {
		const store = (storeMitProdukt: boolean) =>
			lage({ disc: "nein", hatGebrauchtreihe: false, storeMitProdukt, punkte: { store: reihe([90, 4000], [80, 7999]) } });
		const deluxe = [{ reihe: "store" as const, preisCents: 5939, ebayItemId: null, fassung: { name: "Deluxe" } }];
		expect(alarmPruefen(store(false), "store", deluxe, JETZT)).toBeNull();
		expect(alarmPruefen(store(true), "store", deluxe, JETZT)).toMatchObject({ art: "median", vorherCents: 7999, fassungName: "Deluxe" });
	});

	describe("die Meldung lebt wie ein Allzeittief", () => {
		// Nach der Meldung: 2900 steht in der Reihe, unter der Schwelle von 3000.
		const danach = ab(4000, 2000, [1, 2900]);
		const meldung = { id: 5, art: "median" as const, preisCents: 2900, vorherCents: 4000 };
		const offen = { ...danach, offen: { gebraucht: { ...meldung, ebayItemId: "x" } } };

		it("folgt einem tieferen Preis mit Art und Vergleichswert", () => {
			expect(pruefe(offen, 2800)).toMatchObject({ art: "median", preisCents: 2800, vorherCents: 4000, ersetzt: 5 });
			expect(pruefe(offen, 2900)).toBeNull();
		});

		it("entfaellt, wenn der Preis steigt - auch wenn er noch unter der Schwelle liegt", () => {
			expect(pruefe(offen, 2950)).toEqual({ entfaellt: 5 });
			expect(alarmPruefen(offen, "gebraucht", [], JETZT)).toEqual({ entfaellt: 5 });
		});

		it("kommt der entfallene Preis nach der Bremse wieder, meldet er neu - auch ohne Unterschreiten", () => {
			const wieder = { ...danach, entfallen: { gebraucht: meldung }, gemeldet: { gebraucht: reihe([30, 2900]) } };
			expect(pruefe(wieder, 2900)).toMatchObject({ art: "median", preisCents: 2900, vorherCents: 4000, ersetzt: null });
			expect(pruefe(wieder, 2901)).toBeNull();
			expect(pruefe(danach, 2900)).toBeNull();
		});
	});
});

describe("alarmPruefen - Bremse gegen wiederholte Median-Meldungen (20.12.2026)", () => {
	const markt = (preisCents: number) => [{ reihe: "markt" as const, preisCents, ebayItemId: "x" }];
	const pruefe = (l: AlarmLage, cents: number) => alarmPruefen(l, "gebraucht", markt(cents), JETZT);
	// Median 40,00, Schwelle 30,00; das alte Tief haelt das Allzeittief heraus.
	// Der juengste Preis liegt darueber: Jeder Preis bis 30,00 unterschreitet.
	const basis = { punkte: { markt: reihe([90, 1500], [80, 4000]) } };
	const mit = (gemeldet: Punkt[], teil: Partial<AlarmLage> = {}) => lage({ ...basis, gemeldet: { gebraucht: gemeldet }, ...teil });

	it("derselbe Preis meldet nicht noch einmal, ein Cent tiefer schon", () => {
		expect(pruefe(lage(basis), 2500)).toMatchObject({ art: "median" }); // ohne Meldung davor
		expect(pruefe(mit(reihe([5, 2500])), 2500)).toBeNull();
		expect(pruefe(mit(reihe([5, 2500])), 2501)).toBeNull();
		expect(pruefe(mit(reihe([5, 2500])), 2499)).toMatchObject({ art: "median", preisCents: 2499, vorherCents: 4000, ersetzt: null });
	});

	it("bremst bis 30 Tage nach der Meldung, genau dann nicht mehr", () => {
		expect(pruefe(mit(reihe([29, 2500])), 2500)).toBeNull();
		expect(pruefe(mit(reihe([30 - 1 / 86_400, 2500])), 2500)).toBeNull();
		expect(pruefe(mit(reihe([30, 2500])), 2500)).toMatchObject({ art: "median" });
	});

	it("es zaehlt die tiefste der frischen Meldungen, nicht die juengste und keine alte", () => {
		expect(tiefsterGemeldeter(reihe([40, 900], [20, 1714], [10, 1392], [5, 1500]), JETZT)).toBe(1392);
		expect(tiefsterGemeldeter([], JETZT)).toBeNull();
		const l = mit(reihe([40, 1600], [20, 1714], [10, 1692], [5, 1800]));
		expect(pruefe(l, 1692)).toBeNull();
		expect(pruefe(l, 1691)).toMatchObject({ art: "median" });
	});

	it("17,14 meldet, 13,92 meldet, 15,10 und 15,11 nicht", () => {
		const p = { punkte: { markt: reihe([90, 1200], [80, 2400]) } };
		expect(pruefe(lage(p), 1714)).toMatchObject({ art: "median" });
		expect(pruefe(lage({ ...p, gemeldet: { gebraucht: reihe([12, 1714]) } }), 1392)).toMatchObject({ art: "median" });
		const danach = lage({ ...p, gemeldet: { gebraucht: reihe([12, 1714], [8, 1392]) } });
		expect(pruefe(danach, 1510)).toBeNull();
		expect(pruefe(danach, 1511)).toBeNull();
	});

	it("eine Meldung des anderen Kanals bremst nicht", () => {
		expect(pruefe(lage({ ...basis, gemeldet: { store: reihe([5, 2000]) } }), 2500)).toMatchObject({ art: "median" });
	});

	it("das Wiederkommen einer Median-Meldung bremst sie ebenso", () => {
		// Der juengste Preis liegt schon unter der Schwelle: Nur das Wiederkommen koennte melden.
		const wieder = (gemeldetVor: number) =>
			lage({
				punkte: { markt: reihe([90, 1500], [80, 4000], [3, 2900]) },
				entfallen: { gebraucht: { id: 5, art: "median", preisCents: 2900, vorherCents: 4000 } },
				gemeldet: { gebraucht: reihe([gemeldetVor, 2900]) },
			});
		expect(pruefe(wieder(3), 2900)).toBeNull();
		expect(pruefe(wieder(3), 2899)).toMatchObject({ art: "median", preisCents: 2899, vorherCents: 4000 });
		expect(pruefe(wieder(30), 2900)).toMatchObject({ art: "median", preisCents: 2900 });
	});

	it("das Wiederkommen eines Tiefs und einer Grenze bremst sie nicht", () => {
		const tief = lage({
			punkte: { markt: reihe([40, 1000], [20, 1000], [1, 800]) },
			entfallen: { gebraucht: { id: 3, art: "tief", preisCents: 800, vorherCents: 1000 } },
			gemeldet: { gebraucht: reihe([1, 800]) },
		});
		expect(pruefe(tief, 800)).toMatchObject({ art: "tief", preisCents: 800 });
		const grenze = lage({
			grenzeCents: 1500,
			grenzeAm: "2026-10-01 10:00:00",
			letzteGrenzeAm: "2026-10-30 10:00:00",
			punkte: { markt: reihe([10, 1200]) },
			entfallen: { gebraucht: { id: 4, art: "grenze", preisCents: 1200, vorherCents: 1500 } },
			gemeldet: { gebraucht: reihe([1, 1200]) },
		});
		expect(pruefe(grenze, 1400)).toMatchObject({ art: "grenze", preisCents: 1400 });
	});

	it("bremst weder Allzeittief noch Grenze", () => {
		const tief = lage({ punkte: { markt: reihe([40, 1000], [20, 950]) }, gemeldet: { gebraucht: reihe([5, 700]) } });
		expect(pruefe(tief, 855)).toMatchObject({ art: "tief" });
		const grenze = lage({ grenzeCents: 1000, grenzeAm: "2026-11-05 10:00:00", gemeldet: { gebraucht: reihe([5, 700]) } });
		expect(pruefe(grenze, 795)).toMatchObject({ art: "grenze" });
	});

	it("ein gebremster Median verdeckt weder Grenze noch Tief", () => {
		// Derselbe Preis: Ungebremst truege der Median vor der Grenze.
		const grenze = { grenzeCents: 3500, grenzeAm: "2026-11-05 10:00:00" };
		expect(pruefe(mit([], grenze), 2900)).toMatchObject({ art: "median" });
		expect(pruefe(mit(reihe([5, 2000]), grenze), 2900)).toMatchObject({ art: "grenze", vorherCents: 3500 });
		// Zwei Reihen: Der tiefere Preis waere der gebremste Median des Markts.
		const zwei = lage({
			punkte: { haendler: reihe([90, 3000], [80, 3100]), markt: reihe([90, 2000], [80, 4000]) },
			gemeldet: { gebraucht: reihe([5, 2400]) },
		});
		const neu = [
			{ reihe: "haendler" as const, preisCents: 2600, ebayItemId: null },
			{ reihe: "markt" as const, preisCents: 2500, ebayItemId: null },
		];
		expect(alarmPruefen({ ...zwei, gemeldet: {} }, "gebraucht", neu, JETZT)).toMatchObject({ art: "median", reihe: "markt" });
		expect(alarmPruefen(zwei, "gebraucht", neu, JETZT)).toMatchObject({ art: "tief", reihe: "haendler", preisCents: 2600 });
	});

	it("eine offene Meldung bremst nichts: Sie folgt weiter und traegt einen neuen Median", () => {
		// 2500 ist der offene Preis, 2000 vor zehn Tagen gemeldet.
		const offen = mit(reihe([10, 2000], [1, 2500]), {
			offen: { gebraucht: { id: 9, art: "grenze", preisCents: 2500, vorherCents: 2600, ebayItemId: "x" } },
		});
		expect(pruefe(offen, 2400)).toMatchObject({ art: "median", preisCents: 2400, vorherCents: 4000, ersetzt: 9 });
		expect(pruefe(offen, 2600)).toEqual({ entfaellt: 9 });
	});
});
