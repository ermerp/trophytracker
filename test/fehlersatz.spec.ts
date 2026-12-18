import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiFehler, anfrage, fehlersatz } from "../frontend/src/api";
import { NetzFehler, SCHREIBEN_OHNE_NETZ } from "../frontend/src/netz";

/**
 * Jede angezeigte Fehlermeldung laeuft ueber `fehlersatz` (13.3): der Satz von
 * Worker oder Netz, sonst der Ersatzsatz der Ansicht - nie „HTTP 500".
 */
afterEach(() => vi.unstubAllGlobals());

describe("fehlersatz", () => {
	it("zeigt den Satz des Workers", () => {
		expect(fehlersatz(new ApiFehler(409, { fehler: "Liste schon zugeordnet." }), "Ersatz.")).toBe("Liste schon zugeordnet.");
	});

	it("zeigt den Ersatz statt „HTTP 500“, wenn der Worker keinen Satz schickt", () => {
		expect(fehlersatz(new ApiFehler(500, {}), "Ersatz.")).toBe("Ersatz.");
		expect(fehlersatz(new ApiFehler(500, { fehler: 7 }), "Ersatz.")).toBe("Ersatz.");
	});

	it("auch, wenn die Fehlerantwort gar kein JSON ist", async () => {
		vi.stubGlobal("fetch", async () => new Response("Internal Server Error", { status: 500 }));
		const f = await anfrage("/api/games").then(() => null, (g: unknown) => g);
		expect(f).toBeInstanceOf(ApiFehler);
		expect(fehlersatz(f, "Laden fehlgeschlagen.")).toBe("Laden fehlgeschlagen.");
	});

	it("zeigt den Satz eines Netzausfalls und eines eigenen Fehlers", () => {
		expect(fehlersatz(new NetzFehler(SCHREIBEN_OHNE_NETZ), "Ersatz.")).toBe(SCHREIBEN_OHNE_NETZ);
		expect(fehlersatz(new Error("Release nicht gefunden."), "Ersatz.")).toBe("Release nicht gefunden.");
	});

	it("zeigt den Ersatz, wenn gar kein Fehler geworfen wurde", () => {
		for (const f of ["HTTP 500", null, undefined, { message: "x" }]) expect(fehlersatz(f, "Ersatz.")).toBe("Ersatz.");
	});
});
