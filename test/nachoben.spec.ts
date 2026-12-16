import { describe, expect, it } from "vitest";
import { platzNoetig } from "../frontend/src/nachoben";

describe("platzNoetig (13.3)", () => {
	it("haelt Platz nur, wo der Knopf erscheinen kann", () => {
		expect(platzNoetig(1400, 0, 800)).toBe(false);
		expect(platzNoetig(1401, 0, 800)).toBe(true);
	});

	it("haelt sich nicht selbst am Leben: der eigene Platz zaehlt nicht mit", () => {
		expect(platzNoetig(1450, 60, 800)).toBe(false);
		expect(platzNoetig(1470, 60, 800)).toBe(true);
	});
});
