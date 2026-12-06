import { describe, expect, it } from "vitest";
import { NICHT_IM_STORE_KARTE, digitalOhnePreis, fassungPreisText, fassungStattText, menueZeile, probeText } from "../frontend/src/spieldetail/fassungen";

/** Die Texte der Store-Fassung im Punktmenue (Nachtrag 20j-c). */

const ID = "EP9999-PPSA99001_00-ERFUNDENGRUND000";
const store = (preisCents: number | null, optionen: { grund?: number; sale?: boolean } = {}) => ({
	produktName: "Nebelwald",
	preisCents,
	grundpreisCents: optionen.grund ?? preisCents,
	imAngebot: optionen.sale ?? false,
});

describe("Die Zeile im Punktmenue", () => {
	it("nennt Name und Preis, ohne 'Grundspiel', solange die Liste nicht geholt ist", () => {
		expect(menueZeile(ID, store(2999), undefined)).toEqual({ name: "Nebelwald", zusatz: "29,99 €" });
	});

	it("sagt 'Grundspiel', wenn die geholte Liste die gewaehlte Fassung so nennt", () => {
		expect(menueZeile(ID, store(2999), ID).zusatz).toBe("29,99 € · Grundspiel");
		expect(menueZeile(ID, store(2999), "EP9999-PPSA99001_00-ERFUNDENDELUXE00").zusatz).toBe("29,99 €");
	});

	it("nennt den Grundpreis im Angebot", () => {
		expect(menueZeile(ID, store(299, { grund: 1499, sale: true }), undefined).zusatz).toBe("2,99 € statt 14,99 €");
	});

	it("sagt 'kein Kaufpreis' statt 0, und unterscheidet 'nie gefragt' von 'nichts zugeordnet'", () => {
		expect(menueZeile(ID, store(null), undefined).zusatz).toBe("kein Kaufpreis");
		expect(menueZeile(null, null, undefined)).toEqual({ name: null, zusatz: "noch nicht im Store gefragt" });
		expect(menueZeile(null, store(null), undefined)).toEqual({ name: null, zusatz: "keine Fassung zugeordnet" });
	});
});

describe("Die Texte der Auswahltafel", () => {
	it("zaehlt Probeversionen in Einzahl und Mehrzahl und schweigt bei keiner", () => {
		expect(probeText(0)).toBeNull();
		expect(probeText(1)).toBe("1 Probeversion ausgeblendet");
		expect(probeText(2)).toBe("2 Probeversionen ausgeblendet");
	});

	it("nennt eine Fassung ohne Kaufknopf nicht 0", () => {
		expect(fassungPreisText(null)).toBe("kein Kaufpreis");
		expect(fassungPreisText({ preisCents: 0, grundpreisCents: 0, waehrung: "EUR", istSale: false })).toBe("0,00 €");
	});

	it("nennt 'statt' nur im Angebot", () => {
		expect(fassungStattText({ preisCents: 299, grundpreisCents: 1499, waehrung: "EUR", istSale: true })).toBe("statt 14,99 €");
		expect(fassungStattText({ preisCents: 1499, grundpreisCents: 1499, waehrung: "EUR", istSale: false })).toBeNull();
	});
});

describe("Die Digital-Zeile der Karte mit Vermerk 'nicht im Store' (Nachtrag 20j-c-b)", () => {
	const AM = "2026-12-06 10:00:00";
	const ohne = (befund: string | null, imPlusKatalog = false) => ({ befund, imPlusKatalog, preisCents: null });

	it("ersetzt einen Befund ohne Aussage durch den Vermerk - auch, wenn nie gefragt wurde", () => {
		expect(digitalOhnePreis(ohne("ohne_id"), AM)).toBe("vermerk");
		expect(digitalOhnePreis(ohne("unlesbar"), AM)).toBe("vermerk");
		expect(digitalOhnePreis(null, AM)).toBe("vermerk");
		expect(NICHT_IM_STORE_KARTE).toBe("Digital: nicht im Store (von dir vermerkt)");
	});

	it("laesst ohne Vermerk den Befund stehen und zeigt 'nie gefragt' gar nicht", () => {
		expect(digitalOhnePreis(ohne("ohne_id"), null)).toBe("befund");
		expect(digitalOhnePreis(null, null)).toBeNull();
	});

	it("vermischt nicht: Ein Preis oder ein Befund mit Aussage gilt vor dem Vermerk", () => {
		expect(digitalOhnePreis({ ...ohne("preis"), preisCents: 1999 }, AM)).toBeNull();
		for (const befund of ["delistet", "ohne_kauf", "fremd", "regional"]) expect(digitalOhnePreis(ohne(befund), AM)).toBe("befund");
		expect(digitalOhnePreis(ohne("ohne_id", true), AM)).toBe("befund");
	});
});
