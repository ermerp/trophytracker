import { describe, expect, it } from "vitest";
import { offeneZahl, stelleVon } from "../frontend/src/platzhalter";
import { mitPlatzhaltern, reiterAus, vermerktZahl, type Platz } from "../frontend/src/storenachtragen";

/**
 * Die Ansicht „Store-Einträge nachtragen" ohne React (Nachtrag 20j-c-b):
 * Reiter aus der Adresse und der Platzhalter eines vermerkten Release.
 */

type E = { releaseId: number; titel: string };
const e = (releaseId: number): E => ({ releaseId, titel: `Spiel ${releaseId}` });
const ids = (zeilen: Array<{ eintrag: E; platz: unknown }>) => zeilen.map((z) => (z.platz ? `(${z.eintrag.releaseId})` : String(z.eintrag.releaseId)));

describe("Reiter", () => {
	it("liest nur 'nicht-im-store' als zweiten Reiter, alles andere als 'Offen'", () => {
		expect(reiterAus("nicht-im-store")).toBe("vermerkt");
		expect(reiterAus(null)).toBe("offen");
		expect(reiterAus("vermerkt")).toBe("offen");
	});
});

describe("Platzhalter an der Stelle der Zeile", () => {
	it("steht hinter seiner alten Vorgaengerin, nachdem der Worker die Zeile nicht mehr nennt", () => {
		const vorher = mitPlatzhaltern([e(1), e(2), e(3)], new Map());
		const stelle = stelleVon(vorher, 2);
		expect(stelle).toEqual({ nach: 1, index: 1 });
		const platz = new Map<number, Platz<E>>([[2, { eintrag: e(2), ...stelle }]]);
		const nachher = mitPlatzhaltern([e(1), e(3)], platz);
		expect(ids(nachher)).toEqual(["1", "(2)", "3"]);
		expect(offeneZahl(nachher)).toBe(2);
	});

	it("bleibt oben, wenn er die erste Zeile war, und gilt auch, wenn der Worker die Zeile noch nennt", () => {
		const platz = new Map<number, Platz<E>>([[1, { eintrag: e(1), nach: null, index: 0 }]]);
		expect(ids(mitPlatzhaltern([e(1), e(2)], platz))).toEqual(["(1)", "2"]);
	});

	it("nimmt den alten Index, wenn die Vorgaengerin inzwischen fehlt", () => {
		const platz = new Map<number, Platz<E>>([[3, { eintrag: e(3), nach: 2, index: 2 }]]);
		expect(ids(mitPlatzhaltern([e(1), e(4), e(5)], platz))).toEqual(["1", "4", "(3)", "5"]);
	});
});

describe("Zahl im Reiter 'Nicht im Store'", () => {
	it("zaehlt einen gerade vermerkten nicht doppelt, wenn der Worker ihn schon nennt", () => {
		const platz = new Map([[2, {}], [7, {}]]);
		expect(vermerktZahl([{ releaseId: 2 }, { releaseId: 5 }], platz)).toBe(3);
	});
});
