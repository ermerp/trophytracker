import { afterEach, describe, expect, it, vi } from "vitest";
import { LESEN_OHNE_NETZ, NetzFehler, SCHREIBEN_ABGERISSEN, SCHREIBEN_OHNE_NETZ, holen } from "../frontend/src/netz";

/**
 * Ohne Verbindung ein deutscher Satz statt „Failed to fetch" (Nachtrag f2h,
 * 13.3). `fetch` ist nachgestellt: Es geht nur darum, was aus dem Fehler wird.
 */
const scheitert = (fehler: unknown, onLine: boolean) => {
	vi.stubGlobal("fetch", vi.fn().mockRejectedValue(fehler));
	vi.stubGlobal("navigator", { onLine });
};
const ohneNetz = () => new TypeError("Failed to fetch");
const fehlerAus = (p: Promise<unknown>) => p.then(() => null, (f: unknown) => f);

afterEach(() => vi.unstubAllGlobals());

describe("holen ohne Verbindung", () => {
	it("Lesen sagt, warum nichts vorliegt", async () => {
		scheitert(ohneNetz(), false);
		const f = await fehlerAus(holen("/api/games/1"));
		expect(f).toBeInstanceOf(NetzFehler);
		expect((f as Error).message).toBe(LESEN_OHNE_NETZ);
	});

	it("Lesen sagt dasselbe, wenn das Geraet sich fuer verbunden haelt", async () => {
		scheitert(ohneNetz(), true);
		expect(await fehlerAus(holen("/api/games/1", { method: "GET" }))).toMatchObject({ message: LESEN_OHNE_NETZ });
	});

	it("Schreiben offline sagt, dass nichts gespeichert ist", async () => {
		scheitert(ohneNetz(), false);
		const f = await fehlerAus(holen("/api/plans", { method: "POST" }));
		expect(f).toBeInstanceOf(NetzFehler);
		expect((f as Error).message).toBe(SCHREIBEN_OHNE_NETZ);
	});

	it("Schreiben mit abgerissener Verbindung behauptet es nicht", async () => {
		scheitert(ohneNetz(), true);
		expect(await fehlerAus(holen("/api/plans", { method: "PATCH" }))).toMatchObject({ message: SCHREIBEN_ABGERISSEN });
	});

	it("ein Abbruch ist kein Netzausfall, auch offline", async () => {
		for (const name of ["AbortError", "TimeoutError"]) {
			const abbruch = new DOMException("abgebrochen", name);
			scheitert(abbruch, false);
			expect(await fehlerAus(holen("/api/plans", { method: "POST" }))).toBe(abbruch);
		}
	});

	it("eine Fehlerantwort des Servers kommt unveraendert durch", async () => {
		const antwort = new Response("{}", { status: 500 });
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(antwort));
		expect(await holen("/api/plans", { method: "POST" })).toBe(antwort);
	});
});
