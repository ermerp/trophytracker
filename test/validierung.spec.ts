import { describe, expect, it } from "vitest";
import { istIsoDatum } from "../src/api/validierung";

describe("istIsoDatum", () => {
	it.each(["2024-02-29", "2026-02-28"])("nimmt %s an", (wert) => {
		expect(istIsoDatum(wert)).toBe(true);
	});

	it.each(["2026-02-30", "2026-13-01", "2026-02-29", "2026-2-1", "2026-02-28 ", "", null, 20260228])(
		"lehnt %o ab",
		(wert) => {
			expect(istIsoDatum(wert)).toBe(false);
		},
	);
});
