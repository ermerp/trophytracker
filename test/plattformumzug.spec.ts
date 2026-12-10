import { describe, it, expect } from "vitest";
import { spielzeitHinweis, umzugFrage, umzugSperre, umzugZiele, type UmzugRelease } from "../frontend/src/plattformumzug";

/**
 * Auswahl, Hinweis und Bestaetigung beim Plattform-Umzug (Nachtrag f1z,
 * Abschnitt 7.2). Alle Titel sind erfunden.
 */

const release = (teil: Partial<UmzugRelease> = {}): UmzugRelease => ({
	id: 1,
	plattform: "PS4",
	edition: null,
	region: null,
	trophaeen: { plattformen: ["PS3", "PSVITA", "PS4"] },
	bewertung: { status: "komplettiert" },
	exemplare: [],
	digital: [],
	spielzeit: null,
	ohneBesitzAm: null,
	...teil,
});

describe("umzugZiele", () => {
	it("nennt die uebrigen Plattformen der Liste, die neueste zuerst", () => {
		const r = release();
		expect(umzugZiele(r, [r], []).map((z) => z.plattform)).toEqual(["PS3", "PSVITA"]);
	});

	it("bietet nichts an bei einer Liste fuer eine Plattform oder ohne Liste", () => {
		expect(umzugZiele(release({ trophaeen: { plattformen: ["PS4"] } }), [], [])).toEqual([]);
		expect(umzugZiele(release({ trophaeen: null }), [], [])).toEqual([]);
	});

	it("nimmt ein vorhandenes Release gleicher Edition und Region als Ziel", () => {
		const r = release();
		const ps3 = release({ id: 2, plattform: "PS3", trophaeen: null, bewertung: null });
		const andereEdition = release({ id: 3, plattform: "PSVITA", edition: "Limited", trophaeen: null, bewertung: null });
		const ziele = umzugZiele(r, [r, ps3, andereEdition], []);
		expect(ziele.map((z) => [z.plattform, z.zielId, z.sperre])).toEqual([
			["PS3", 2, null],
			["PSVITA", null, null],
		]);
	});

	it("sperrt ein Ziel mit Liste, Status, offenem Eintrag oder gleicher Berechtigung", () => {
		const r = release({ digital: [{ quelle: "kauf", herkunft: "nutzer" }] });
		const sperre = (ziel: Partial<UmzugRelease>, plaene: Array<{ art: string; releaseId: number | null }> = []) =>
			umzugZiele(r, [r, release({ id: 2, plattform: "PS3", trophaeen: null, bewertung: null, ...ziel })], plaene)[0].sperre;
		expect(sperre({ trophaeen: { plattformen: ["PS3"] } })).toContain("eigene Trophäenliste");
		expect(sperre({ bewertung: { status: "nicht_gespielt" } })).toContain("Status");
		expect(sperre({}, [{ art: "backlog", releaseId: 2 }])).toContain("Backlog");
		expect(sperre({}, [{ art: "wunsch", releaseId: 2 }])).toBeNull();
		expect(sperre({ digital: [{ quelle: "kauf", herkunft: "nutzer" }] })).toContain("Kauf");
		expect(sperre({ digital: [{ quelle: "plus", herkunft: "nutzer" }] })).toBeNull();
	});

	it("sperrt nicht wegen einer PSN-Berechtigung - sie zieht nicht um", () => {
		const r = release({ digital: [{ quelle: "kauf", herkunft: "psn" }] });
		const ziel = release({ id: 2, plattform: "PS3", trophaeen: null, bewertung: null, digital: [{ quelle: "kauf", herkunft: "nutzer" }] });
		expect(umzugZiele(r, [r, ziel], [])[0].sperre).toBeNull();
	});

	it("sperrt das ganze Release, wenn eine Disc daran steht", () => {
		expect(umzugSperre(release({ exemplare: [{}] }))).toContain("Disc gilt für PS4");
		expect(umzugSperre(release())).toBeNull();
	});
});

/**
 * Der Hinweis zeigt nur, was Sony MELDET. Fehlende Spielzeit ist kein
 * Gegenbeleg (Befund vom 10.12.2026: auf PS4 gespielte Titel ohne PS4-
 * Spielzeit) - dann steht nichts da, auch kein "keine Spielzeit".
 */
describe("spielzeitHinweis", () => {
	it("nennt die gemeldete Spielzeit auf PS4 und PS5", () => {
		expect(spielzeitHinweis(release({ spielzeit: { sekunden: 26_640 } }))).toBe("Sony meldet 7,4 h auf PS4");
		expect(spielzeitHinweis(release({ plattform: "PS5", spielzeit: { sekunden: 40 * 3600 } }))).toBe("Sony meldet 40 h auf PS5");
	});

	it("sagt nichts, wenn Sony nichts meldet", () => {
		expect(spielzeitHinweis(release({ spielzeit: null }))).toBeNull();
		expect(spielzeitHinweis(release({ spielzeit: { sekunden: null } }))).toBeNull();
		expect(spielzeitHinweis(null)).toBeNull();
	});

	it("sagt fuer PS3 und Vita gar nichts - Sony erhebt dort keine Spielzeit", () => {
		expect(spielzeitHinweis(release({ plattform: "PS3", spielzeit: { sekunden: 3600 } }))).toBeNull();
		expect(spielzeitHinweis(release({ plattform: "PSVITA", spielzeit: { sekunden: 3600 } }))).toBeNull();
	});

	it("haengt am Ziel, das Sony fuer seine Plattform gemeldet hat", () => {
		const r = release({ trophaeen: { plattformen: ["PS4", "PS5"] } });
		const ps5 = release({ id: 2, plattform: "PS5", trophaeen: null, bewertung: null, spielzeit: { sekunden: 7200 } });
		expect(umzugZiele(r, [r, ps5], [])[0].hinweis).toBe("Sony meldet 2,0 h auf PS5");
		expect(umzugZiele(r, [r], [])[0].hinweis).toBeNull();
	});
});

describe("umzugFrage", () => {
	const plaene = [
		{ art: "todo", releaseId: 1 },
		{ art: "wunsch", releaseId: 1 },
	];

	it("sagt, was mitzieht und was bleibt", () => {
		const r = release({ digital: [{ quelle: "kauf", herkunft: "nutzer" }] });
		const [ziel] = umzugZiele(r, [r], plaene);
		expect(umzugFrage("Erfundener Wolf", r, ziel, plaene).split("\n")).toEqual([
			"„Erfundener Wolf\" von PS4 auf PS3 umstellen?",
			"Zieht mit: Trophäenliste, Status „komplettiert\", To-Do-Eintrag, digitale Berechtigung (Kauf).",
			"Bleibt bei PS4: offener Wunsch, Preise und Store-Daten.",
			"Ein PS3-Release wird angelegt.",
		]);
	});

	it("nennt eine von PSN erkannte Berechtigung unter dem, was bleibt (Entscheidung vom 10.12.2026)", () => {
		const r = release({ digital: [{ quelle: "kauf", herkunft: "nutzer" }, { quelle: "plus", herkunft: "psn" }] });
		const [ziel] = umzugZiele(r, [r], []);
		const zeilen = umzugFrage("Erfundener Wolf", r, ziel, []).split("\n");
		expect(zeilen[1]).toBe("Zieht mit: Trophäenliste, Status „komplettiert\", digitale Berechtigung (Kauf).");
		expect(zeilen[2]).toBe("Bleibt bei PS4: PS Plus von PSN, Preise und Store-Daten.");
	});

	it("sagt bei gemeldeter Spielzeit, dass das alte Release als gespielt bleibt", () => {
		const r = release({ spielzeit: { sekunden: 26_640 } });
		const [, vita] = umzugZiele(r, [r], []);
		const zeilen = umzugFrage("Erfundener Wolf", r, vita, []).split("\n");
		expect(zeilen[0]).toBe("„Erfundener Wolf\" von PS4 auf Vita umstellen?");
		expect(zeilen[2]).toBe("Bleibt bei PS4: Preise und Store-Daten, Sonys Spielzeit.");
		expect(zeilen.at(-1)).toBe("Sony meldet 7,4 h auf PS4 – das PS4-Release bleibt deshalb als gespielt in der Sammlung.");
	});

	it("sagt ohne gemeldete Spielzeit nichts ueber die Sammlung", () => {
		const r = release();
		const [ziel] = umzugZiele(r, [r], []);
		expect(umzugFrage("Erfundener Wolf", r, ziel, [])).not.toContain("Sammlung");
		expect(umzugFrage("Erfundener Wolf", r, ziel, [])).not.toContain("Sony");
	});
});
