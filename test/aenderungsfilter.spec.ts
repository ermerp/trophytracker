import { describe, expect, it } from "vitest";
import { gesetzteQuelle, leererSatz } from "../frontend/src/aenderungsfilter";
import { EREIGNIS_QUELLEN } from "../src/domain/ereignis";

/** Der Filter der Ansicht "Aenderungen" (Nachtrag f2i). */
describe("Filter der Aenderungen", () => {
	it("nimmt genau eine bekannte Quelle", () => {
		expect(gesetzteQuelle("sync", EREIGNIS_QUELLEN)).toBe("sync");
		expect(gesetzteQuelle(null, EREIGNIS_QUELLEN)).toBeNull();
	});

	it("behandelt Unbekanntes als keinen Filter - wie /api/events", () => {
		expect(gesetzteQuelle("quatsch", EREIGNIS_QUELLEN)).toBeNull();
		// Einfachauswahl: eine Liste ist keine Quelle.
		expect(gesetzteQuelle("sync,igdb", EREIGNIS_QUELLEN)).toBeNull();
	});

	it("unterscheidet das leere Protokoll von einem Filter ohne Treffer", () => {
		expect(leererSatz(false)).toBe("Noch keine Änderungen protokolliert.");
		expect(leererSatz(true)).toBe("Nichts passt zum Filter.");
	});
});
