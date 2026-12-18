import { describe, expect, it } from "vitest";
import { sammlungswert, type SammlungswertFelder } from "../frontend/src/sammlungswert";

/**
 * Der Wert, nach dem die Sammlung sortiert ist (Nachtrag f2n). Jeder Fall
 * nimmt die Lage, in der nur die gepruefte Regel greift - deshalb ist das
 * Grundspiel ein gespieltes auf der PS4 mit allen Werten.
 */
const spiel = (f: Partial<SammlungswertFelder> = {}): SammlungswertFelder => ({
	kritik: 94,
	spieler: 87,
	zuletztGespielt: "2026-12-16T18:00:00Z",
	spielzeitSekunden: 38 * 3600,
	erscheinungsdatum: "2015-03-24",
	releaseStatus: "erschienen",
	releases: [{ plattform: "PS4", status: "durchgespielt" }],
	...f,
});
const fehlt = (vor: string) => ({ vor, wert: "unbekannt", fehlt: true });

describe("sammlungswert", () => {
	it("nennt beim Titel nichts", () => {
		expect(sammlungswert("titel", spiel())).toBeNull();
	});

	it("nennt Kritik und Wertung, jede ihre eigene", () => {
		expect(sammlungswert("kritik", spiel())).toEqual({ vor: "Kritik", wert: "94" });
		expect(sammlungswert("wertung", spiel())).toEqual({ vor: "Wertung", wert: "87" });
	});

	it("schreibt eine fehlende Wertung unbetont als unbekannt aus, eine 0 nicht", () => {
		expect(sammlungswert("kritik", spiel({ kritik: null }))).toEqual(fehlt("Kritik"));
		expect(sammlungswert("wertung", spiel({ spieler: null }))).toEqual(fehlt("Wertung"));
		expect(sammlungswert("kritik", spiel({ kritik: 0 }))).toEqual({ vor: "Kritik", wert: "0" });
		expect(sammlungswert("wertung", spiel({ spieler: 0 }))).toEqual({ vor: "Wertung", wert: "0" });
	});
});

describe("sammlungswert: Erschienen", () => {
	it("nennt das Jahr, bei angekuendigten den Tag", () => {
		expect(sammlungswert("release", spiel())).toEqual({ vor: null, wert: "2015" });
		expect(sammlungswert("release", spiel({ erscheinungsdatum: "2027-03-12", releaseStatus: "angekuendigt" }))).toEqual({
			vor: "erscheint",
			wert: "12.3.2027",
		});
	});

	it("null heisst unbekannt, unbetont", () => {
		expect(sammlungswert("release", spiel({ erscheinungsdatum: null, releaseStatus: "unbekannt" }))).toEqual(fehlt("erschienen"));
		expect(sammlungswert("release", spiel({ erscheinungsdatum: null, releaseStatus: "angekuendigt" }))).toEqual(fehlt("erscheint"));
	});

	it("ein fehlendes Feld (aeltere Antwort) heisst: nichts anzeigen", () => {
		expect(sammlungswert("release", spiel({ erscheinungsdatum: undefined, releaseStatus: undefined }))).toBeNull();
	});
});

describe("sammlungswert: zuletzt gespielt", () => {
	it("nennt den Tag in Ortszeit, nicht in UTC", () => {
		const s = spiel({ zuletztGespielt: "2026-12-16T23:30:00Z" });
		expect(sammlungswert("zuletzt", s, "Europe/Berlin")).toEqual({ vor: "zuletzt", wert: "17.12.2026" });
		expect(sammlungswert("zuletzt", s, "UTC")).toEqual({ vor: "zuletzt", wert: "16.12.2026" });
	});

	it("ohne Datum unbekannt, wenn eine Bewertung sagt, dass es gespielt ist", () => {
		expect(sammlungswert("zuletzt", spiel({ zuletztGespielt: null }))).toEqual(fehlt("zuletzt"));
	});

	it("ein einziges gespieltes Release genuegt", () => {
		const releases = [
			{ plattform: "PS4", status: "nicht_gespielt" },
			{ plattform: "PS5", status: "pausiert" },
		] as const;
		expect(sammlungswert("zuletzt", spiel({ zuletztGespielt: null, releases }))).toEqual(fehlt("zuletzt"));
	});

	it("nie gespielt: nichts - ohne Status, nicht gespielt und unentschieden", () => {
		for (const status of [null, "nicht_gespielt", "unentschieden"] as const) {
			const s = spiel({ zuletztGespielt: null, releases: [{ plattform: "PS4", status }] });
			expect(sammlungswert("zuletzt", s), String(status)).toBeNull();
		}
	});
});

describe("sammlungswert: Spielzeit", () => {
	it("nennt sie ohne Beschriftung", () => {
		expect(sammlungswert("spielzeit", spiel())).toEqual({ vor: null, wert: "38 h" });
	});

	it("null bei einem gespielten PS4- oder PS5-Spiel heisst unbekannt", () => {
		for (const plattform of ["PS4", "PS5"] as const) {
			const s = spiel({ spielzeitSekunden: null, releases: [{ plattform, status: "durchgespielt" }] });
			expect(sammlungswert("spielzeit", s), plattform).toEqual(fehlt("Spielzeit"));
		}
	});

	it("auch, wenn nur das Datum von Sony sagt, dass es gespielt ist", () => {
		const s = spiel({ spielzeitSekunden: null, releases: [{ plattform: "PS4", status: null }] });
		expect(sammlungswert("spielzeit", s)).toEqual(fehlt("Spielzeit"));
	});

	it("nur PS3 oder Vita: nichts, obwohl gespielt - Sony erhebt sie dort nicht", () => {
		for (const plattform of ["PS3", "PSVITA"] as const) {
			const s = spiel({ spielzeitSekunden: null, releases: [{ plattform, status: "durchgespielt" }] });
			expect(sammlungswert("spielzeit", s), plattform).toBeNull();
		}
	});

	it("nie gespielt: nichts, auch auf der PS5", () => {
		const s = spiel({ spielzeitSekunden: null, zuletztGespielt: null, releases: [{ plattform: "PS5", status: "nicht_gespielt" }] });
		expect(sammlungswert("spielzeit", s)).toBeNull();
	});

	it("ein fehlendes Feld (aeltere Antwort) heisst: nichts anzeigen", () => {
		expect(sammlungswert("spielzeit", spiel({ spielzeitSekunden: undefined }))).toBeNull();
	});
});
