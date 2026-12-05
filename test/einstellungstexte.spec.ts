import { describe, expect, it } from "vitest";
import {
	ANKER,
	einstellungenZiel,
	einzeltrophaeenStand,
	igdbUngesucht,
	kaeufeOhneSpiel,
	kauflisteStand,
	marktStand,
	sicherungStand,
	sicherungVeraltet,
	storeOhneEintrag,
	storeSuchUrl,
	tagText,
	trophaeenStand,
	WARNUNG_ANKER,
	warnungsZiel,
} from "../frontend/src/einstellungstexte";
import { BETRIEB_ARTEN } from "../src/domain/betrieb";

/**
 * Die Texte und Anker der Einstellungen (Stufe f1l). Logik, die in React
 * niemand erreicht: wohin die Glocke springt, die Zaehlsaetze der
 * Zu-tun-Zeilen und die Standzeilen der Automatik.
 */
const BERLIN = "Europe/Berlin";
const jetzt = new Date("2026-12-05T10:00:00Z");

describe("Sprung von der Glocke", () => {
	it("kennt fuer jede Art der Betriebswarnungen einen Bereich", () => {
		for (const art of BETRIEB_ARTEN) expect(WARNUNG_ANKER[art], art).toBeDefined();
	});

	it("fuehrt Zugang, Sicherung und Kaufliste an ihren Bereich, den Rest in den Verlauf", () => {
		expect(warnungsZiel("zugang_abgelaufen")).toBe("/einstellungen#playstation");
		expect(warnungsZiel("sicherung")).toBe(`/einstellungen#${ANKER.backup}`);
		expect(warnungsZiel("kaufliste")).toBe("/einstellungen#kaufliste");
		expect(warnungsZiel("fenster_offen")).toBe("/einstellungen#verlauf");
	});

	it("eine unbekannte Art fuehrt an den Anfang, nicht ins Leere", () => {
		expect(warnungsZiel("gibt_es_nicht")).toBe("/einstellungen");
	});

	it("baut die Adresse eines Bereichs", () => {
		expect(einstellungenZiel(ANKER.igdb)).toBe("/einstellungen#igdb");
	});
});

describe("Zu-tun-Zeilen", () => {
	it("nichts zu tun ist keine Zeile – auch nicht bei unbekannter Zahl", () => {
		expect(igdbUngesucht(0)).toBeNull();
		expect(igdbUngesucht(null)).toBeNull();
		expect(igdbUngesucht(undefined)).toBeNull();
	});

	it("unterscheidet Einzahl und Mehrzahl", () => {
		expect(kaeufeOhneSpiel(1)).toEqual({ zahl: 1, text: "Kauf hat kein Spiel in der Sammlung." });
		expect(kaeufeOhneSpiel(41)).toEqual({ zahl: 41, text: "Käufe haben kein Spiel in der Sammlung." });
		expect(storeOhneEintrag(2)?.text).toBe("Einträge haben keinen Store-Eintrag.");
	});
});

describe("Standzeilen", () => {
	const lauf = { status: "erfolg", gestartetAm: "2026-12-05 00:00:00", beendetAm: "2026-12-05 00:50:00", titlesSeen: 432 };

	it("nennt den letzten Lauf mit Tag, Spanne in Ortszeit und Titeln", () => {
		expect(trophaeenStand(lauf, jetzt, BERLIN)).toBe("heute 01:00–01:50 · 432 Titel");
		expect(trophaeenStand({ ...lauf, gestartetAm: "2026-12-04 00:00:00", beendetAm: "2026-12-04 00:05:00" }, jetzt, BERLIN)).toBe(
			"gestern 01:00–01:05 · 432 Titel",
		);
	});

	it("rechnet den Tag in Ortszeit, nicht in UTC", () => {
		// 23:30 UTC am 04.12. ist in Berlin schon der 05.12.
		expect(trophaeenStand({ ...lauf, gestartetAm: "2026-12-04 23:30:00", beendetAm: null }, jetzt, BERLIN)).toBe("heute 00:30 · 432 Titel");
	});

	it("sagt bei laufendem und gescheitertem Lauf, was ist", () => {
		expect(trophaeenStand({ ...lauf, status: "laufend", beendetAm: null }, jetzt, BERLIN)).toBe("läuft seit heute 01:00 · 432 Titel");
		expect(trophaeenStand({ ...lauf, status: "fehler" }, jetzt, BERLIN)).toBe("zuletzt gescheitert heute 01:00–01:50");
		expect(trophaeenStand(null, jetzt, BERLIN)).toBe("noch kein automatischer Lauf");
	});

	it("laesst eine unbekannte Titelzahl weg, statt 0 zu schreiben", () => {
		expect(trophaeenStand({ ...lauf, titlesSeen: null }, jetzt, BERLIN)).toBe("heute 01:00–01:50");
	});

	it("Kaufliste: Datum, Fehlversuch und offener Durchlauf", () => {
		expect(kauflisteStand({ fertigAm: "2026-11-29", fehlerAm: null, laeuft: false })).toBe("zuletzt vollständig 29.11.2026 · wöchentlich");
		expect(kauflisteStand({ fertigAm: null, fehlerAm: "2026-11-30", laeuft: true })).toBe(
			"noch kein vollständiger Durchlauf · wöchentlich · Fehlversuch 30.11.2026 · ein Durchlauf ist offen",
		);
		expect(kauflisteStand(undefined)).toBe("wöchentlich · Stand unbekannt");
		expect(tagText(null)).toBe("unbekannt");
	});

	it("Einzeltrophaeen: vollstaendig oder wie weit", () => {
		expect(einzeltrophaeenStand({ offen: 0, gesamt: 432, gespeichert: 18450, level: { level: 514 } })).toBe(
			"vollständig · 18.450 Trophäen aus 432 Listen · Level 514",
		);
		expect(einzeltrophaeenStand({ offen: 32, gesamt: 432, gespeichert: 100, level: null })).toBe("400 von 432 Listen geholt · 100 Trophäen");
	});

	it("Gebrauchtpreise ohne Zugangsdaten ruhen und sagen „unbekannt“", () => {
		expect(marktStand({ zugangsdaten: true, geprueft: 662, mitPreis: 415, ohneAngebot: 160 }, "14:17")).toBe(
			"täglich 14:17 · 662 gefragt, 415 mit Preis, 160 ohne Angebot",
		);
		expect(marktStand({ zugangsdaten: false, geprueft: 0, mitPreis: 0, ohneAngebot: 0 }, "14:17")).toContain("„unbekannt\"");
	});

	it("Sicherung: Zeitpunkt in Ortszeit, Alter, und ab wann sie ausgeblieben ist", () => {
		expect(sicherungStand({ letzterErfolgAm: "2026-11-29T12:05:00Z", tageSeit: 5 }, BERLIN)).toBe(
			"29.11.2026 13:05 – vor 5 Tagen · sonntags automatisch",
		);
		expect(sicherungStand({ letzterErfolgAm: null, tageSeit: null })).toBe("noch keine Sicherung · sonntags automatisch");
		expect(sicherungVeraltet({ letzterErfolgAm: "2026-11-29T12:05:00Z", tageSeit: 8 })).toBe(false);
		expect(sicherungVeraltet({ letzterErfolgAm: "2026-11-29T12:05:00Z", tageSeit: 9 })).toBe(true);
		expect(sicherungVeraltet({ letzterErfolgAm: null, tageSeit: null })).toBe(true);
	});
});

describe("Suche im Store", () => {
	it("bildet die Suchadresse des deutschen Stores", () => {
		expect(storeSuchUrl("Ascheland")).toBe("https://store.playstation.com/de-de/search/Ascheland");
	});

	it("kodiert Leerzeichen, Umlaute und Zeichen, die sonst Teil der Adresse wuerden", () => {
		expect(storeSuchUrl(" Nebelpfad: Ursprung ")).toBe("https://store.playstation.com/de-de/search/Nebelpfad%3A%20Ursprung");
		expect(storeSuchUrl("Bärenfels / Teil 2?")).toBe("https://store.playstation.com/de-de/search/B%C3%A4renfels%20%2F%20Teil%202%3F");
	});
});
