import { describe, it, expect } from "vitest";
import { wunschAnbieten } from "../frontend/src/backlogkandidat";

/** Nachtrag f1e-b (5.4): "auf die Wunschliste" nur bei reinem PS-Plus-Besitz. */
describe("wunschAnbieten", () => {
	it("bietet den Knopf bei reinem PS-Plus-Besitz an", () => {
		expect(wunschAnbieten({ nurPlus: true })).toBe(true);
	});

	it("bietet ihn bei echtem Besitz nicht an", () => {
		expect(wunschAnbieten({ nurPlus: false })).toBe(false);
	});

	it("bietet ihn nicht an, wenn die Antwort das Feld nicht kennt", () => {
		expect(wunschAnbieten({})).toBe(false);
		expect(wunschAnbieten({ nurPlus: null })).toBe(false);
	});
});
