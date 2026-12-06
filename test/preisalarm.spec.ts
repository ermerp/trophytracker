import { describe, it, expect } from "vitest";
import { alarmKanal, alarmPruefen, type AlarmLage, type Punkt } from "../src/domain/preisalarm";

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
