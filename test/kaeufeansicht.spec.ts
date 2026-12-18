import { describe, expect, it } from "vitest";
import {
	alleGewaehlt,
	alleOderKeiner,
	bestaetigung,
	gesehenText,
	gewaehlteKaeufe,
	gewaehlterTreffer,
	gruppen,
	hauptwahl,
	inPortionen,
	istVermerk,
	kandidatHinweis,
	kandidatKnopf,
	kaufKey,
	mitPlatzhaltern,
	uebernahmeZurueck,
	uebernommenText,
	umschalten,
	vermerktText,
	vermerkZurueck,
	type Platz,
	type UebernahmeAntwort,
	type VermerkAntwort,
} from "../frontend/src/kaeufeansicht";
import { offeneZahl, stelleVon } from "../frontend/src/platzhalter";

/** Die Ansicht „Käufe ohne Spiel" (Stufe 18t-b) – nachgebaute Käufe, keine echten. */

type K = { entitlementId: string; plattform: string; titel: string; spielDa: Array<{ spielId: number }> };
const kauf = (id: string, spielDa = false, plattform = "PS4"): K => ({
	entitlementId: id,
	plattform,
	titel: `Titel ${id}`,
	spielDa: spielDa ? [{ spielId: 7 }] : [],
});

const liste = [kauf("a", true), kauf("b", true), kauf("c"), kauf("d"), kauf("e")];
const keys = (z: Array<{ key: string }>) => z.map((x) => x.key.split("|")[1]);

describe("kaufKey", () => {
	it("trennt dieselbe Berechtigung auf zwei Plattformen", () => {
		expect(kaufKey(kauf("x", false, "PS4"))).not.toBe(kaufKey(kauf("x", false, "PS5")));
	});
});

describe("mitPlatzhaltern", () => {
	it("setzt einen Platzhalter hinter die Zeile, hinter der er stand", () => {
		const zeilen = mitPlatzhaltern(liste, new Map());
		const stelle = stelleVon(zeilen, kaufKey(liste[3]));
		expect(stelle).toEqual({ nach: kaufKey(liste[2]), index: 3 });
		// Der Worker nennt "d" nicht mehr, der Platzhalter steht an seiner Stelle.
		const ohne = liste.filter((k) => k.entitlementId !== "d");
		const platz = new Map<string, Platz<K>>([[kaufKey(liste[3]), { art: "aus", eintrag: liste[3], ...stelle }]]);
		const neu = mitPlatzhaltern(ohne, platz);
		expect(keys(neu)).toEqual(["a", "b", "c", "d", "e"]);
		expect(neu[3].platz?.art).toBe("aus");
	});

	it("steht die erste Zeile still, bleibt ihr Platzhalter oben", () => {
		const zeilen = mitPlatzhaltern(liste, new Map());
		const stelle = stelleVon(zeilen, kaufKey(liste[0]));
		expect(stelle.nach).toBeNull();
		const platz = new Map<string, Platz<K>>([[kaufKey(liste[0]), { art: "aus", eintrag: liste[0], ...stelle }]]);
		expect(keys(mitPlatzhaltern(liste.slice(1), platz))).toEqual(["a", "b", "c", "d", "e"]);
	});

	it("zwei Platzhalter hintereinander finden ihre Reihenfolge wieder", () => {
		// Erst "c" weg, dann "d" (dessen Vorgänger ist jetzt der Platzhalter "c").
		const eins = mitPlatzhaltern(liste, new Map());
		const platz = new Map<string, Platz<K>>();
		platz.set(kaufKey(liste[2]), { art: "aus", eintrag: liste[2], ...stelleVon(eins, kaufKey(liste[2])) });
		const zwei = mitPlatzhaltern(liste.filter((k) => k.entitlementId !== "c"), platz);
		platz.set(kaufKey(liste[3]), { art: "aus", eintrag: liste[3], ...stelleVon(zwei, kaufKey(liste[3])) });
		const drei = mitPlatzhaltern(liste.filter((k) => !["c", "d"].includes(k.entitlementId)), platz);
		expect(keys(drei)).toEqual(["a", "b", "c", "d", "e"]);
	});

	it("fehlt der Vorgänger inzwischen, gilt der alte Index", () => {
		const platz = new Map<string, Platz<K>>([[kaufKey(liste[3]), { art: "aus", eintrag: liste[3], nach: "PS4|weg", index: 1 }]]);
		expect(keys(mitPlatzhaltern(liste.filter((k) => k.entitlementId !== "d"), platz))).toEqual(["a", "d", "b", "c", "e"]);
	});

	it("nennt der Worker den Kauf noch, gilt der Platzhalter – keine Doppelzeile", () => {
		const platz = new Map<string, Platz<K>>([[kaufKey(liste[1]), { art: "aus", eintrag: liste[1], nach: kaufKey(liste[0]), index: 1 }]]);
		const z = mitPlatzhaltern(liste, platz);
		expect(keys(z)).toEqual(["a", "b", "c", "d", "e"]);
		expect(z[1].platz).not.toBeNull();
	});
});

describe("gruppen und offeneZahl", () => {
	it("„Spiel schon da“ oben, ein Platzhalter bleibt in seiner Gruppe und zählt nicht als offen", () => {
		const platz = new Map<string, Platz<K>>([[kaufKey(liste[0]), { art: "aus", eintrag: liste[0], nach: null, index: 0 }]]);
		const z = mitPlatzhaltern(liste.slice(1), platz);
		const g = gruppen(z);
		expect(keys(g.da)).toEqual(["a", "b"]);
		expect(keys(g.rest)).toEqual(["c", "d", "e"]);
		expect(offeneZahl(z)).toBe(4);
	});
});

describe("Auswahl", () => {
	it("schaltet um, ohne die alte Menge zu ändern", () => {
		const alt = new Set(["x"]);
		const neu = umschalten(alt, "y");
		expect([...neu].sort()).toEqual(["x", "y"]);
		expect([...alt]).toEqual(["x"]);
		expect([...umschalten(neu, "x")]).toEqual(["y"]);
	});

	it("„Alle wählen“, und sind schon alle gewählt, „Keinen“", () => {
		const alle = alleOderKeiner(new Set(["a"]), ["a", "b"]);
		expect(alleGewaehlt(alle, ["a", "b"])).toBe(true);
		expect(alleOderKeiner(alle, ["a", "b"]).size).toBe(0);
		expect(alleGewaehlt(new Set(), [])).toBe(false);
	});

	it("schickt nur Gewähltes ohne Platzhalter, in der Reihenfolge der Liste", () => {
		const platz = new Map<string, Platz<K>>([[kaufKey(liste[2]), { art: "aus", eintrag: liste[2], nach: kaufKey(liste[1]), index: 2 }]]);
		const z = mitPlatzhaltern(liste, platz);
		const auswahl = new Set([kaufKey(liste[4]), kaufKey(liste[2]), kaufKey(liste[0])]);
		expect(gewaehlteKaeufe(z, auswahl)).toEqual([
			{ entitlementId: "a", plattform: "PS4" },
			{ entitlementId: "e", plattform: "PS4" },
		]);
	});

	it("teilt in Portionen zu höchstens 100", () => {
		const viele = Array.from({ length: 205 }, (_, i) => i);
		expect(inPortionen(viele).map((p) => p.length)).toEqual([100, 100, 5]);
		expect(inPortionen([])).toEqual([]);
	});
});

describe("hauptwahl", () => {
	it("Spiel da ohne Zweifel: ergänzen – auch solange IGDB noch nicht geantwortet hat", () => {
		expect(hauptwahl(1, false, false)).toBe("ergaenzen");
		expect(hauptwahl(1, null, false)).toBe("ergaenzen");
	});

	it("Spiel da, IGDB führt den Kauf als eigenes Spiel: „als eigenes Spiel“ wird der Hauptknopf", () => {
		expect(hauptwahl(1, true, false)).toBe("eigen");
	});

	it("kein Spiel da oder „als eigenes Spiel“ gewählt: die IGDB-Auswahl", () => {
		expect(hauptwahl(0, null, false)).toBe("igdb");
		expect(hauptwahl(0, true, false)).toBe("igdb");
		expect(hauptwahl(1, false, true)).toBe("igdb");
	});
});

describe("gewaehlterTreffer", () => {
	it("ohne Wahl gilt der eindeutige Treffer, ein mehrdeutiger wählt nichts vor", () => {
		expect(gewaehlterTreffer(42, undefined)).toBe(42);
		expect(gewaehlterTreffer(null, undefined)).toBeNull();
	});

	it("abgewählt ist eine Wahl: null bleibt null, auch wenn es einen eindeutigen gibt", () => {
		expect(gewaehlterTreffer(42, null)).toBeNull();
		expect(gewaehlterTreffer(42, 7)).toBe(7);
	});
});

const antwort = (felder: Partial<UebernahmeAntwort> = {}): UebernahmeAntwort => ({
	spielId: 12,
	spielNeu: true,
	releaseId: 34,
	plattform: "PS4",
	titel: "Sternenwacht",
	igdbVerknuepft: true,
	berechtigungId: 56,
	listeAngehaengt: null,
	listenMehrdeutig: 0,
	absichtenErledigt: [],
	aufListe: false,
	...felder,
});

describe("uebernahmeZurueck", () => {
	it("neues Spiel: erst die Absichten öffnen, dann das Spiel löschen", () => {
		expect(uebernahmeZurueck(antwort({ absichtenErledigt: [{ id: 3, art: "kauf", titel: "x" }] }))).toEqual([
			{ methode: "PATCH", pfad: "/api/plans/3", koerper: { status: "offen" } },
			{ methode: "DELETE", pfad: "/api/games/12" },
		]);
	});

	it("ergänzt: nur das Release löschen, nie das vorhandene Spiel", () => {
		expect(uebernahmeZurueck(antwort({ spielNeu: false }))).toEqual([{ methode: "DELETE", pfad: "/api/releases/34" }]);
	});
});

describe("uebernommenText", () => {
	it("nennt, was geschah, und wiederholt den Namen nur, wenn das Spiel anders heißt", () => {
		expect(uebernommenText(antwort(), "Sternenwacht")).toBe("als neues Spiel mit PS4-Release übernommen.");
		expect(uebernommenText(antwort(), "STERNENWACHT™")).toBe('als neues Spiel „Sternenwacht" mit PS4-Release übernommen.');
		expect(uebernommenText(antwort({ igdbVerknuepft: false }), "x")).toBe("ohne IGDB-Eintrag als neues Spiel übernommen.");
		expect(uebernommenText(antwort({ spielNeu: false, plattform: "PSVITA" }), "Sternenwacht: Definitive")).toBe('als Vita-Release zu „Sternenwacht" ergänzt.');
		expect(uebernommenText(antwort({ spielNeu: false }), "Sternenwacht")).toBe("als PS4-Release ergänzt.");
	});

	it("hängt Liste und erledigte Einträge an", () => {
		const t = uebernommenText(antwort({ listeAngehaengt: "NPWR00000_00", absichtenErledigt: [{ id: 1, art: "wunsch", titel: "x" }] }), "Sternenwacht");
		expect(t).toBe("als neues Spiel mit PS4-Release übernommen, die Trophäenliste ist angehängt, von der Wunschliste erledigt.");
		expect(uebernommenText(antwort({ listenMehrdeutig: 2 }), "x")).toContain("2 Trophäenlisten passen");
	});
});

describe("gesehenText", () => {
	const tag = (z: string) => z.slice(0, 10);
	it("ein Tag für alle, eine Spanne, oder nichts", () => {
		expect(gesehenText(["2026-11-29 01:20:00", "2026-11-29 01:10:00"], tag)).toBe("Alle zuerst gesehen am 2026-11-29.");
		expect(gesehenText(["2026-11-29 12:00:00", null, "2026-11-22 12:00:00"], tag)).toBe("Zuerst gesehen zwischen 2026-11-22 und 2026-11-29.");
		expect(gesehenText(["2026-11-29 12:00:00"], tag)).toBe("Zuerst gesehen am 2026-11-29.");
		expect(gesehenText([null], tag)).toBeNull();
	});
});

describe("Release schon da (Nachtrag 18t-c)", () => {
	const g = (felder: Partial<Parameters<typeof kandidatKnopf>[0]> = {}) => ({ igdbId: 900, name: "Sternenwacht", spielId: null, releaseDa: null, ...felder });

	it("Hauptknopf je Kandidat: vermerken, wenn das Spiel ein Release der Kaufplattform hat", () => {
		const k = kandidatKnopf(g({ spielId: 3, releaseDa: { releaseId: 31, hatKauf: false } }), "PS4");
		expect(k).toEqual({
			art: "vermerken",
			text: "Kauf am PS4-Release von Sternenwacht vermerken",
			erklaerung: 'Das Release ist schon da; es bekommt die Berechtigung „Kauf".',
			ziel: { art: "vermerken", releaseId: 31 },
		});
		expect(kandidatKnopf(g({ spielId: 3, releaseDa: { releaseId: 31, hatKauf: true } }), "PSVITA").erklaerung).toBe(
			"Das Vita-Release ist schon als Kauf vermerkt – der Eintrag wird nur erledigt.",
		);
	});

	it("ohne Release der Plattform: ergänzen am Spiel, sonst neu – beide über die IGDB-Id", () => {
		const e = kandidatKnopf(g({ spielId: 3 }), "PS5");
		expect([e.art, e.text, e.ziel]).toEqual(["ergaenzen", "Als PS5-Release zu Sternenwacht ergänzen", { art: "neu", igdbId: 900 }]);
		const n = kandidatKnopf(g(), "PS4");
		expect([n.art, n.text, n.ziel]).toEqual(["neu", "Als neues Spiel übernehmen", { art: "neu", igdbId: 900 }]);
	});

	it("der Hinweis am Kandidaten sagt, wohin der Kauf käme", () => {
		expect(kandidatHinweis(g({ spielId: 3, releaseDa: { releaseId: 31, hatKauf: false } }), "PS4")).toBe(
			"steht schon in der Sammlung mit PS4-Release – der Kauf wird dort vermerkt",
		);
		expect(kandidatHinweis(g({ spielId: 3, releaseDa: { releaseId: 31, hatKauf: true } }), "PS4")).toBe(
			"steht schon in der Sammlung, das PS4-Release ist als Kauf vermerkt",
		);
		expect(kandidatHinweis(g({ spielId: 3 }), "PS4")).toBe("steht schon in der Sammlung – das Release kommt dorthin");
		expect(kandidatHinweis(g(), "PS4")).toBeNull();
	});

	const vermerk = (felder: Partial<VermerkAntwort> = {}): VermerkAntwort => ({
		art: "vermerken",
		spielId: 3,
		releaseId: 31,
		plattform: "PS4",
		titel: "Sternen Wacht",
		schonKauf: false,
		berechtigungId: 77,
		markiert: true,
		absichtenErledigt: [],
		aufListe: false,
		...felder,
	});
	const kauf = { entitlementId: "E-SW", plattform: "PS4", titel: "SternenWacht" };

	it("Rückgängig: erst die Absichten öffnen, dann zurücknehmen – nie das Release löschen", () => {
		const s = vermerkZurueck(vermerk({ absichtenErledigt: [{ id: 5, art: "wunsch", titel: "x" }] }), kauf);
		expect(s).toEqual([
			{ methode: "PATCH", pfad: "/api/plans/5", koerper: { status: "offen" } },
			{ methode: "POST", pfad: "/api/psn/kaeufe/zuruecknehmen", koerper: { entitlementId: "E-SW", plattform: "PS4", berechtigungId: 77 } },
		]);
		expect(s.some((x) => x.methode === "DELETE")).toBe(false);
		// Keine neue Berechtigung: null geht mit, ausdrücklich – nicht weggelassen.
		const ohne = vermerkZurueck(vermerk({ berechtigungId: null, schonKauf: true }), kauf);
		expect(ohne).toHaveLength(1);
		expect(ohne[0].koerper).toHaveProperty("berechtigungId", null);
	});

	it("Bestätigung: Text und Rückweg je nach Antwort", () => {
		expect(vermerktText(vermerk(), kauf.titel)).toBe('als Kauf am PS4-Release von „Sternen Wacht" vermerkt.');
		expect(vermerktText(vermerk({ titel: "SternenWacht" }), kauf.titel)).toBe("als Kauf am PS4-Release vermerkt.");
		expect(vermerktText(vermerk({ schonKauf: true }), kauf.titel)).toBe('war am PS4-Release von „Sternen Wacht" schon als Kauf vermerkt – erledigt.');
		expect(vermerktText(vermerk({ absichtenErledigt: [{ id: 1, art: "kauf", titel: "x" }] }), kauf.titel)).toContain("von der Kaufliste erledigt");

		expect(istVermerk(vermerk())).toBe(true);
		expect(istVermerk(antwort())).toBe(false);
		expect(bestaetigung(vermerk(), kauf).schritte.at(-1)?.pfad).toBe("/api/psn/kaeufe/zuruecknehmen");
		expect(bestaetigung(antwort({ spielNeu: false }), kauf).schritte).toEqual([{ methode: "DELETE", pfad: "/api/releases/34" }]);
	});
});
