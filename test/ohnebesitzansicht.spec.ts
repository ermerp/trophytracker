import { describe, expect, it } from "vitest";
import {
	absichtText,
	gruppen,
	leerOffen,
	monatJahr,
	nichtsZuEntscheiden,
	ordne,
	reiterVon,
	reiterZahl,
	zeilenFuer,
	type OhneBesitzEintrag,
	type Platz,
} from "../frontend/src/ohnebesitzansicht";

/** Die Ansicht "Gespielt ohne Besitz" (Nachtrag f1u, drei Reiter seit f1y) - erfundene Eintraege. */

let n = 0;
function eintrag(teil: Partial<OhneBesitzEintrag>): OhneBesitzEintrag {
	n += 1;
	return {
		releaseId: n,
		spielId: n,
		titel: `Erfunden ${n}`,
		bild: null,
		plattform: "PS4",
		discFassung: "unbekannt",
		prozent: 10,
		status: null,
		spielzeitSekunden: null,
		zuletzt: null,
		listen: [],
		vermerktAm: null,
		...teil,
	};
}

describe("Ordnung", () => {
	it("stellt PS5 vor PS4 und in der Gruppe zuletzt gespielt zuerst, unbekannt ans Ende", () => {
		const alt = eintrag({ titel: "Alt", zuletzt: "2021-01-01T00:00:00Z" });
		const neu = eintrag({ titel: "Neu", zuletzt: "2024-06-01T00:00:00.990000Z" });
		const ohne = eintrag({ titel: "Ohne", zuletzt: null });
		const ps5 = eintrag({ titel: "Zett", plattform: "PS5", zuletzt: "2019-01-01T00:00:00Z" });
		const ps5Ohne = eintrag({ titel: "Aah", plattform: "PS5", zuletzt: null });
		expect(ordne([ohne, alt, ps5Ohne, neu, ps5]).map((e) => e.titel)).toEqual(["Zett", "Aah", "Neu", "Alt", "Ohne"]);
		// Unbekannt steht am Ende, gleich aus welcher Reihenfolge - die Richtung steckt im Vergleicher.
		expect(ordne([alt, ohne, neu]).map((e) => e.titel)).toEqual(["Neu", "Alt", "Ohne"]);
		expect(ordne([ohne, neu, alt]).map((e) => e.titel)).toEqual(["Neu", "Alt", "Ohne"]);
	});

	it("vergleicht D1-Zeitpunkte ohne Zone als UTC und ordnet Gleichstand nach Titel", () => {
		const a = eintrag({ titel: "Beta", zuletzt: "2024-06-01 10:00:00" });
		const b = eintrag({ titel: "Alpha", zuletzt: "2024-06-01T10:00:00Z" });
		const c = eintrag({ titel: "Gamma", zuletzt: "2024-06-01T09:59:59Z" });
		expect(ordne([c, a, b]).map((e) => e.titel)).toEqual(["Alpha", "Beta", "Gamma"]);
	});
});

describe("Nichts zu entscheiden", () => {
	it("gilt nur fuer offenen Wunsch oder Kauf, nicht fuer Backlog und To-Do", () => {
		expect(nichtsZuEntscheiden({ listen: ["wunsch"] })).toBe(true);
		expect(nichtsZuEntscheiden({ listen: ["kauf", "backlog"] })).toBe(true);
		expect(nichtsZuEntscheiden({ listen: ["backlog"] })).toBe(false);
		expect(nichtsZuEntscheiden({ listen: ["todo"] })).toBe(false);
		expect(nichtsZuEntscheiden({ listen: [] })).toBe(false);
		expect(absichtText({ listen: ["wunsch"] })).toBe("auf der Wunschliste");
		expect(absichtText({ listen: ["wunsch", "kauf"] })).toBe("auf der Kaufliste");
		expect(absichtText({ listen: ["todo"] })).toBeNull();
	});

});

describe("Drei Reiter (Nachtrag f1y)", () => {
	const VERMERKT = "2026-12-10 08:00:00";

	it("stellt eine Zeile nur mit offenem Wunsch auf die Liste", () => {
		expect(reiterVon(eintrag({ listen: ["wunsch"] }))).toBe("liste");
	});

	it("stellt eine Zeile nur mit offenem Kauf auf die Liste", () => {
		expect(reiterVon(eintrag({ listen: ["kauf"] }))).toBe("liste");
	});

	it("laesst Backlog und To-Do in Offen", () => {
		expect(reiterVon(eintrag({ listen: ["backlog"] }))).toBe("offen");
		expect(reiterVon(eintrag({ listen: ["todo"] }))).toBe("offen");
		expect(reiterVon(eintrag({}))).toBe("offen");
	});

	it("laesst den Vermerk vorgehen: vermerkt mit Wunsch steht unter Vermerkt", () => {
		const e = eintrag({ listen: ["wunsch"], vermerktAm: VERMERKT });
		expect(reiterVon(e)).toBe("vermerkt");
		expect(zeilenFuer("vermerkt", [e], new Map())).toHaveLength(1);
		expect(zeilenFuer("liste", [e], new Map())).toHaveLength(0);
	});

	it("zaehlt je Reiter nur seine Zeilen ohne Platzhalter", () => {
		const offen = eintrag({ listen: ["backlog"] });
		const offen2 = eintrag({});
		const wunsch = eintrag({ listen: ["wunsch"] });
		const kauf = eintrag({ listen: ["kauf"] });
		const kauf2 = eintrag({ listen: ["kauf", "todo"] });
		const vermerkt = eintrag({ vermerktAm: VERMERKT });
		const alle = [offen, offen2, wunsch, kauf, kauf2, vermerkt];
		// offen2 ist eben vermerkt worden - der Platzhalter steht in Offen und zaehlt nicht.
		const platz = new Map<number, Platz>([[offen2.releaseId, { art: "vermerkt", eintrag: offen2 }]]);
		const daten = alle.map((e) => (e === offen2 ? { ...e, vermerktAm: VERMERKT } : e));
		expect(reiterZahl(zeilenFuer("offen", daten, platz))).toBe(1);
		expect(zeilenFuer("offen", daten, platz)).toHaveLength(2);
		expect(reiterZahl(zeilenFuer("liste", daten, platz))).toBe(3);
		expect(reiterZahl(zeilenFuer("vermerkt", daten, platz))).toBe(2);
	});

	it("nennt im leeren Offen die anderen Reiter und laesst leere Teile weg", () => {
		expect(leerOffen(24, 23)).toBe("Nichts offen – 24 auf der Liste, 23 vermerkt.");
		expect(leerOffen(1, 0)).toBe("Nichts offen – 1 auf der Liste.");
		expect(leerOffen(0, 1)).toBe("Nichts offen – 1 vermerkt.");
		expect(leerOffen(0, 0)).toBe(
			"Nichts offen. Alles, was du auf PS4 oder PS5 gespielt hast, steht mit Besitz in der Sammlung.",
		);
	});
});

describe("Reiter und Platzhalter", () => {
	it("trennt die Reiter nach dem Vermerk und laesst den Platzhalter an der Stelle seiner Zeile", () => {
		const a = eintrag({ zuletzt: "2024-03-01T00:00:00Z" });
		const b = eintrag({ zuletzt: "2024-02-01T00:00:00Z" });
		const c = eintrag({ zuletzt: "2024-01-01T00:00:00Z" });
		// b ist eben vermerkt: Der Worker nennt es im Reiter "Vermerkt".
		const bVermerkt = { ...b, vermerktAm: "2026-12-10 08:00:00" };
		const platz = new Map<number, Platz>([[b.releaseId, { art: "vermerkt", eintrag: b }]]);
		const offen = zeilenFuer("offen", [a, bVermerkt, c], platz);
		expect(offen.map((z) => [z.eintrag.releaseId, z.platz?.art ?? null])).toEqual([
			[a.releaseId, null],
			[b.releaseId, "vermerkt"],
			[c.releaseId, null],
		]);
		// Der Platzhalter zaehlt nicht mehr als offen.
		expect(reiterZahl(offen)).toBe(2);
		// Im anderen Reiter steht die Zeile, wie der Worker sie nennt.
		const vermerkt = zeilenFuer("vermerkt", [a, bVermerkt, c], platz);
		expect(vermerkt.map((z) => [z.eintrag.releaseId, z.platz])).toEqual([[b.releaseId, null]]);
		expect(reiterZahl(vermerkt)).toBe(1);
	});

	it("nimmt die Zeile des Workers nicht doppelt, wenn ein Neuladen dem Schreiben zuvorkam", () => {
		const a = eintrag({});
		const platz = new Map<number, Platz>([[a.releaseId, { art: "vermerkt", eintrag: a }]]);
		const offen = zeilenFuer("offen", [a], platz);
		expect(offen).toHaveLength(1);
		expect(offen[0].platz?.art).toBe("vermerkt");
	});

	it("haelt beim Entfernen den alten Zeitpunkt im Reiter Vermerkt", () => {
		const a = eintrag({ vermerktAm: "2026-11-30 09:15:00" });
		const nachher = { ...a, vermerktAm: null };
		const platz = new Map<number, Platz>([[a.releaseId, { art: "entfernt", eintrag: a, vermerktAm: "2026-11-30 09:15:00" }]]);
		const vermerkt = zeilenFuer("vermerkt", [nachher], platz);
		expect(vermerkt).toHaveLength(1);
		const p = vermerkt[0].platz;
		expect(p?.art === "entfernt" ? p.vermerktAm : null).toBe("2026-11-30 09:15:00");
		expect(reiterZahl(vermerkt)).toBe(0);
	});

	it("laesst die Zeile nach dem Wunsch an ihrer Stelle in Offen, obwohl der Worker sie auf der Liste nennt", () => {
		const a = eintrag({ zuletzt: "2024-03-01T00:00:00Z" });
		const b = eintrag({ zuletzt: "2024-02-01T00:00:00Z" });
		const c = eintrag({ zuletzt: "2024-01-01T00:00:00Z" });
		const bWunsch = { ...b, listen: ["wunsch" as const] };
		const platz = new Map<number, Platz>([[b.releaseId, { art: "wunsch", eintrag: b, planId: 77 }]]);
		const offen = zeilenFuer("offen", [a, bWunsch, c], platz);
		expect(offen.map((z) => [z.eintrag.releaseId, z.platz?.art ?? null])).toEqual([
			[a.releaseId, null],
			[b.releaseId, "wunsch"],
			[c.releaseId, null],
		]);
		expect(reiterZahl(offen)).toBe(2);
		// Unter "Auf der Liste" steht sie, wie der Worker sie nennt.
		const liste = zeilenFuer("liste", [a, bWunsch, c], platz);
		expect(liste.map((z) => [z.eintrag.releaseId, z.platz])).toEqual([[b.releaseId, null]]);
		// Kam ein Neuladen dem Schreiben zuvor, gilt der Platzhalter - keine doppelte Zeile.
		expect(zeilenFuer("offen", [a, b, c], platz).filter((z) => z.eintrag.releaseId === b.releaseId)).toHaveLength(1);
	});

	it("laesst eine aus Auf der Liste vermerkte Zeile dort als Platzhalter stehen", () => {
		const a = eintrag({ listen: ["kauf"] });
		const aVermerkt = { ...a, vermerktAm: "2026-12-10 08:00:00" };
		const platz = new Map<number, Platz>([[a.releaseId, { art: "vermerkt", eintrag: a }]]);
		const liste = zeilenFuer("liste", [aVermerkt], platz);
		expect(liste.map((z) => [z.eintrag.releaseId, z.platz?.art ?? null])).toEqual([[a.releaseId, "vermerkt"]]);
		expect(reiterZahl(liste)).toBe(0);
		expect(zeilenFuer("offen", [aVermerkt], platz)).toHaveLength(0);
		expect(zeilenFuer("vermerkt", [aVermerkt], platz).map((z) => z.platz)).toEqual([null]);
	});

	it("gruppiert PS5 vor PS4 und laesst leere Gruppen weg", () => {
		const zeilen = zeilenFuer("offen", [eintrag({ plattform: "PS4" }), eintrag({ plattform: "PS5" })], new Map());
		expect(gruppen(zeilen).map((g) => [g.plattform, g.zeilen.length])).toEqual([
			["PS5", 1],
			["PS4", 1],
		]);
		expect(gruppen(zeilenFuer("offen", [eintrag({ plattform: "PS4" })], new Map())).map((g) => g.plattform)).toEqual(["PS4"]);
	});
});

describe("Monat und Jahr", () => {
	it("nennt unbekannt statt eines Strichs", () => {
		expect(monatJahr(null)).toBe("unbekannt");
		expect(monatJahr("kaputt")).toBe("unbekannt");
		expect(monatJahr("2024-11-15T12:00:00Z")).toMatch(/^11\/2024$/);
	});
});
