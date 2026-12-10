import { describe, expect, it } from "vitest";
import { sollNachObenSpringen } from "../frontend/src/ortswechsel";

const ort = (pathname: string, hash = "") => ({ pathname, hash });

describe("sollNachObenSpringen (13.3)", () => {
	it("neuer Pfad per PUSH springt nach oben", () => {
		expect(sollNachObenSpringen(ort("/luecken"), ort("/spiel/42"), "PUSH")).toBe(true);
	});

	it("neuer Pfad per REPLACE springt nach oben", () => {
		expect(sollNachObenSpringen(ort("/luecken"), ort("/kaufliste"), "REPLACE")).toBe(true);
	});

	it("gleicher Pfad, nur state und Navigationsart anders (Zeilenmenü öffnen nach POP), springt nicht", () => {
		// Der Effekt läuft, weil die Art von POP auf PUSH wechselt – der Ort ist derselbe.
		expect(sollNachObenSpringen(ort("/gespielt-ohne-besitz"), ort("/gespielt-ohne-besitz"), "PUSH")).toBe(false);
	});

	it("POP springt nicht, auch auf einen anderen Pfad", () => {
		expect(sollNachObenSpringen(ort("/spiel/42"), ort("/luecken"), "POP")).toBe(false);
	});

	it("eine Adresse mit Anker springt nicht, auch per PUSH auf einen neuen Pfad", () => {
		expect(sollNachObenSpringen(ort("/start"), ort("/einstellungen", "#igdb"), "PUSH")).toBe(false);
	});

	it("Anker weg, gleicher Pfad, per PUSH springt wie bisher nach oben", () => {
		expect(sollNachObenSpringen(ort("/einstellungen", "#igdb"), ort("/einstellungen"), "PUSH")).toBe(true);
	});

	it("der erste Stand nach dem Laden zählt als neuer Ort, außer bei POP", () => {
		expect(sollNachObenSpringen(null, ort("/luecken"), "PUSH")).toBe(true);
		expect(sollNachObenSpringen(null, ort("/luecken"), "POP")).toBe(false);
	});
});
