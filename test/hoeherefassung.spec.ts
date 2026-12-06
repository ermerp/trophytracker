import { describe, expect, it } from "vitest";
import { fassungKurzname, vergleichsZeile } from "../frontend/src/spieldetail/hoeherefassung";

/** `euro` setzt ein geschuetztes Leerzeichen vor das Zeichen. */
const ohneNbsp = (s: string) => s.replace(/ /g, " ");

describe("fassungKurzname - Fassungsname ohne den Spieltitel davor (Nachtrag 20j-d)", () => {
	it("nimmt den Titel vorn weg, ohne Gross/Klein", () => {
		expect(fassungKurzname("DEATH STRANDING 2: ON THE BEACH Digital Deluxe Edition", "Death Stranding 2: On the Beach")).toBe(
			"Digital Deluxe Edition",
		);
	});

	it("uebersieht Markenzeichen und Trenner", () => {
		expect(fassungKurzname("Borderlands®4 Super Deluxe Edition", "Borderlands 4")).toBe("Super Deluxe Edition");
		expect(fassungKurzname("FARCRY 6 Game of the Year Edition", "Far Cry 6")).toBe("Game of the Year Edition");
		expect(fassungKurzname("Diablo II: Resurrected – Infernal Edition", "Diablo II: Resurrected")).toBe("Infernal Edition");
		expect(fassungKurzname("Outcast - Second Contact Deluxe Edition", "Outcast: Second Contact")).toBe("Deluxe Edition");
	});

	it("laesst einen Namen ganz, der nicht mit dem Titel beginnt", () => {
		expect(fassungKurzname("Der Stab der Wahrheit + Die rektakuläre Zerreißprobe", "South Park: Die rektakuläre Zerreißprobe")).toBe(
			"Der Stab der Wahrheit + Die rektakuläre Zerreißprobe",
		);
		expect(fassungKurzname("Diablo® Prime Evil Collection", "Diablo II: Resurrected")).toBe("Diablo® Prime Evil Collection");
	});

	it("schneidet nicht mitten im Wort ab", () => {
		expect(fassungKurzname("Spielwelt Deluxe", "Spiel")).toBe("Spielwelt Deluxe");
	});

	it("gibt leer zurueck, wenn die Fassung wie das Spiel heisst", () => {
		expect(fassungKurzname("DEATH STRANDING 2: ON THE BEACH", "Death Stranding 2: On the Beach")).toBe("");
		expect(fassungKurzname("Ghost of Tsushima™", "Ghost of Tsushima")).toBe("");
	});
});

describe("vergleichsZeile", () => {
	const titel = "Death Stranding 2: On the Beach";
	const h = { produktId: "x", name: "DEATH STRANDING 2: ON THE BEACH Digital Deluxe Edition", eigenCents: 7999 };

	it("nennt die Grundversion ohne Namen, wenn sie wie das Spiel heisst", () => {
		const z = vergleichsZeile({ ...h, eigenGrundspiel: true }, "DEATH STRANDING 2: ON THE BEACH", titel);
		expect(ohneNbsp(z.vorn + z.vergleich)).toBe("günstiger als Grundversion 79,99 €");
	});

	it("nennt 'deine Fassung' mit Kurznamen, wenn die eigene nicht das Grundspiel ist", () => {
		const z = vergleichsZeile(
			{ ...h, eigenCents: 2599, eigenGrundspiel: false },
			"Diablo II: Resurrected Infernal Edition",
			"Diablo II: Resurrected",
		);
		expect(ohneNbsp(z.vorn)).toBe("günstiger als deine Fassung ");
		expect(ohneNbsp(z.vergleich)).toBe("Infernal Edition 25,99 €");
	});

	it("sagt bei unbekanntem Grundspiel 'deine Fassung' - das stimmt immer", () => {
		const z = vergleichsZeile({ ...h, eigenGrundspiel: null }, "DEATH STRANDING 2: ON THE BEACH", titel);
		expect(ohneNbsp(z.vorn + z.vergleich)).toBe("günstiger als deine Fassung 79,99 €");
	});
});
