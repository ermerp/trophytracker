import { describe, expect, it } from "vitest";
import { rechtsVersatz, scrollWeg } from "../frontend/src/menuelage";

// Das Geraet des Nutzers: 800 hoch, Kopfzeile 37 + 56, Leiste 64 + 17.
const sichtbar = { oben: 93, unten: 719 };

describe("scrollWeg (13.3)", () => {
	it("scrollt nicht, wenn das Menue ganz zu sehen ist", () => {
		expect(scrollWeg({ oben: 200, unten: 500 }, sichtbar, 8)).toBe(0);
		expect(scrollWeg({ oben: 101, unten: 711 }, sichtbar, 8)).toBe(0);
	});

	it("scrollt genau so weit, dass es mit Luft ueber der Leiste endet", () => {
		expect(scrollWeg({ oben: 600, unten: 900 }, sichtbar, 8)).toBe(189);
	});

	it("zaehlt die Leiste, nicht den Fensterrand", () => {
		// Im Fenster (800) ganz zu sehen, hinter der Leiste aber nicht.
		expect(scrollWeg({ oben: 480, unten: 780 }, sichtbar, 8)).toBe(69);
	});

	it("schiebt ein zu hohes Menue nicht unter die Kopfzeile", () => {
		expect(scrollWeg({ oben: 300, unten: 1100 }, sichtbar, 8)).toBe(199);
	});

	it("holt ein oben verdecktes Menue zurueck, ohne dass es unten anstoesst", () => {
		expect(scrollWeg({ oben: 81, unten: 400 }, sichtbar, 8)).toBe(-20);
		expect(scrollWeg({ oben: 81, unten: 706 }, sichtbar, 8)).toBe(-5);
	});

	it("richtet ein oben und unten ueberstehendes Menue am Anfang aus", () => {
		expect(scrollWeg({ oben: 60, unten: 900 }, sichtbar, 8)).toBe(-41);
	});
});

describe("rechtsVersatz", () => {
	it("rueckt nur, was links ueber den Rand ragt", () => {
		expect(rechtsVersatz(-50, 0, 8)).toBe(58);
		expect(rechtsVersatz(8, 0, 8)).toBe(0);
		// Am Desktop beginnt die Ansicht rechts neben der Navigation.
		expect(rechtsVersatz(200, 224, 8)).toBe(32);
	});
});
