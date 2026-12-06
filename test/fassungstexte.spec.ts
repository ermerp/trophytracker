import { describe, expect, it } from "vitest";
import { fassungPreisText, fassungStattText, menueZeile, probeText } from "../frontend/src/spieldetail/fassungen";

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
