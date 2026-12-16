import { describe, it, expect } from "vitest";
import {
	EREIGNIS_ARTEN,
	beschreibeEreignis,
	istEreignisQuelle,
	quelleAusHerkunft,
	quelleAusMatch,
	type Ereignis,
} from "../src/domain/ereignis";

/**
 * Der Satz zu einem Ereignis (Abschnitt 8.5) wird zur Lesezeit gebildet.
 * Jede Art muss einen liefern, und fehlende Werte heissen "leer" - nie
 * "null" oder "-" (CLAUDE.md, dreiwertige Felder).
 */

function ereignis(teil: Partial<Ereignis>): Ereignis {
	return {
		id: 1,
		occurred_at: "2026-09-16 12:00:00",
		source: "nutzer",
		game_id: 1,
		release_id: 1,
		label: "Spiel (PS4)",
		kind: "status_geaendert",
		field: null,
		old_value: null,
		new_value: null,
		detail: null,
		...teil,
	};
}

describe("beschreibeEreignis", () => {
	it("liefert fuer jede Art einen Satz", () => {
		for (const kind of EREIGNIS_ARTEN) {
			const satz = beschreibeEreignis(ereignis({ kind, field: "x", old_value: "a", new_value: "b" }));
			expect(satz, kind).toBeTruthy();
			expect(satz, kind).not.toContain("undefined");
		}
	});

	it("nennt die Wahl des Hintergrundbilds, nie die Bild-Id (f2l)", () => {
		const satz = (new_value: string, detail: string | null = null) =>
			beschreibeEreignis(ereignis({ kind: "hintergrund_geaendert", field: "hintergrund_wahl", old_value: "x", new_value, detail }));
		expect(satz("nutzer", "ar_erfunden")).toBe("Eigenes Hintergrundbild gewählt");
		expect(satz("keines")).toBe("Hintergrundbild abgeschaltet");
		expect(satz("automatisch")).toBe("Hintergrundbild wieder automatisch");
	});

	/** Plattform umstellen (Nachtrag f1z): die Plattformen als Uebergang, Vita mit ihrem Anzeigenamen. */
	it("beschreibt das Umstellen der Plattform und sein Rueckgaengig", () => {
		expect(beschreibeEreignis(ereignis({ kind: "plattform_umgestellt", old_value: "PS4", new_value: "PSVITA" }))).toBe(
			"Plattform umgestellt: PS4 → Vita",
		);
		expect(
			beschreibeEreignis(ereignis({ kind: "plattform_umgestellt", old_value: "PS3", new_value: "PS4", detail: "Rückgängig" })),
		).toBe("Plattform umgestellt: PS3 → PS4 (Rückgängig)");
	});

	/**
	 * Angebotskorrektur (Stufe 20h): EINE Art fuer beide Richtungen, und die
	 * Richtung steht in den Werten. Die Schleife oben prueft nur den Fall mit
	 * `new_value` - der leere Fall braucht seinen eigenen Test, sonst stuende
	 * dort "Angebot verworfen: leer".
	 */
	it("unterscheidet Verwerfen und Ruecknahme am gesetzten Wert", () => {
		expect(
			beschreibeEreignis(ereignis({ kind: "angebot_verworfen", new_value: "11-11: Memories Retold (6,98 €)", detail: "ebay" })),
		).toBe("Angebot verworfen: 11-11: Memories Retold (6,98 €) (ebay)");
		expect(
			beschreibeEreignis(
				ereignis({ kind: "angebot_verworfen", old_value: "11-11: Memories Retold (6,98 €)", new_value: null, detail: "ebay" }),
			),
		).toBe("Verworfenes Angebot zurückgenommen: 11-11: Memories Retold (6,98 €) (ebay)");
	});

	/**
	 * Nachtrag 18o-b: `zugeordnet` auch fuer einen gespielten Titel. Der Satz
	 * der Trophaeenliste passte dort nicht - `detail='spielzeit'` unterscheidet,
	 * Sonys Name mit Plattform steht im neuen Wert.
	 */
	it("unterscheidet die Zuordnung eines gespielten Titels von der einer Trophaeenliste", () => {
		expect(
			beschreibeEreignis(ereignis({ kind: "zugeordnet", source: "sync", new_value: "Erfundene Reise™ (PS4)", detail: "spielzeit" })),
		).toBe("Spielzeit von PSN zugeordnet: Erfundene Reise™ (PS4)");
		expect(
			beschreibeEreignis(
				ereignis({ kind: "zugeordnet", source: "sync", field: "matched_source", new_value: "automatisch", detail: "Erfundene Reise™" }),
			),
		).toBe("Trophäenliste zugeordnet (Erfundene Reise™)");
	});

	/** Kaeufe ohne Spiel (Stufe 18t-b): eine Art, die Richtung im gesetzten Wert. */
	it("unterscheidet Ausblenden und Zurueckholen eines Kaufs am gesetzten Wert", () => {
		expect(beschreibeEreignis(ereignis({ kind: "kauf_ausgeblendet", new_value: "ausgeblendet" }))).toBe("Kauf ohne Spiel ausgeblendet");
		expect(beschreibeEreignis(ereignis({ kind: "kauf_ausgeblendet", old_value: "ausgeblendet", new_value: null }))).toBe(
			"Ausgeblendeten Kauf ohne Spiel zurückgeholt",
		);
	});

	/** Cross-Gen-Kauf (Nachtrag f1o): die Richtung im gesetzten Wert, der Anlass im detail. */
	it("nennt die zusaetzliche Plattform eines Kaufs und ihre Ruecknahme", () => {
		const feld = { kind: "berechtigung_geaendert" as const, source: "sync" as const, field: "auch_plattform" };
		expect(beschreibeEreignis(ereignis({ ...feld, new_value: "PS4", detail: "psn" }))).toBe("Kauf gilt auch für PS4 (von PSN erkannt)");
		expect(beschreibeEreignis(ereignis({ ...feld, old_value: "PS4", new_value: null }))).toBe("Kauf gilt nicht mehr auch für PS4");
		expect(beschreibeEreignis(ereignis({ ...feld, new_value: "PS5", detail: "psn" }))).toBe("Kauf gilt auch für PS5 (von PSN erkannt)");
	});

	it("nennt die Ablehnung allein und ihre Ruecknahme (f1o)", () => {
		const feld = { kind: "berechtigung_geaendert" as const, field: "auch_plattform_nein" };
		expect(beschreibeEreignis(ereignis({ ...feld, new_value: "PS4" }))).toBe("Kauf gilt nicht für PS4");
		expect(beschreibeEreignis(ereignis({ ...feld, old_value: "PS4", new_value: null }))).toBe("Ablehnung „gilt nicht für PS4\" zurückgenommen");
	});

	it("liest am Vermerk 'nicht im Store' nur, ob er kam oder ging - nicht die Zeitpunkte (20j-c-b)", () => {
		const feld = { kind: "release_geaendert" as const, field: "store_nicht_im_store_am" };
		expect(beschreibeEreignis(ereignis({ ...feld, new_value: "2026-12-06 10:00:00" }))).toBe("Als nicht im Store vermerkt");
		expect(beschreibeEreignis(ereignis({ ...feld, old_value: "2026-12-06 10:00:00" }))).toBe("Vermerk „nicht im Store“ zurückgenommen");
		expect(beschreibeEreignis(ereignis({ ...feld, old_value: "2026-12-06 10:00:00", detail: "adresse" }))).toBe(
			"Vermerk „nicht im Store“ zurückgenommen (Store-Adresse eingetragen)",
		);
	});

	/** Vermerk "geschnitten" (Nachtrag f2f): Setzen und Zuruecknehmen, nie "ungeschnitten" und nie die Rohwerte 0/1. */
	it("nennt den Vermerk 'geschnitten' und seine Ruecknahme (f2f)", () => {
		const feld = { kind: "release_geaendert" as const, field: "geschnitten" };
		expect(beschreibeEreignis(ereignis({ ...feld, old_value: "0", new_value: "1" }))).toBe("Als geschnitten vermerkt");
		const zurueck = beschreibeEreignis(ereignis({ ...feld, old_value: "1", new_value: "0" }));
		expect(zurueck).toBe("Vermerk „geschnitten“ zurückgenommen");
		expect(zurueck).not.toContain("ungeschnitten");
	});

	it("uebersetzt Statuswerte und nennt alt → neu", () => {
		expect(beschreibeEreignis(ereignis({ kind: "status_geaendert", old_value: "am_spielen", new_value: "durchgespielt" }))).toBe(
			"Status: am Spielen → durchgespielt",
		);
		expect(
			beschreibeEreignis(ereignis({ kind: "status_geaendert", old_value: null, new_value: "am_spielen", detail: "aus der Prüfliste" })),
		).toBe("Status: leer → am Spielen (aus der Prüfliste)");
	});

	it("schreibt fehlende Werte als 'leer', nie als null", () => {
		const satz = beschreibeEreignis(ereignis({ kind: "bewertung_geaendert", field: "rating", old_value: null, new_value: "8" }));
		expect(satz).toBe("Bewertung: leer → 8");
		expect(satz).not.toContain("null");
	});

	it("nennt Liste und Anlass eines Eintrags", () => {
		expect(beschreibeEreignis(ereignis({ kind: "liste_eintrag_angelegt", field: "kauf", new_value: "offen", detail: "luecke" }))).toBe(
			"Auf Kaufliste gesetzt (aus Lücke)",
		);
		expect(beschreibeEreignis(ereignis({ kind: "liste_eintrag_angelegt", field: "backlog", new_value: "verworfen", detail: "manuell" }))).toBe(
			"Backlog: nicht vorgesehen (von Hand)",
		);
		expect(beschreibeEreignis(ereignis({ kind: "liste_eintrag_erledigt", field: "wunsch", detail: "besitz" }))).toBe(
			"Wunschliste: erledigt (durch Erfassen)",
		);
		// Stufe 17: der Scanner ist der erste neue Schreiber nach dem Protokoll.
		expect(beschreibeEreignis(ereignis({ kind: "exemplar_angelegt", detail: "scan" }))).toBe("Disc erfasst (per Barcode)");
		expect(beschreibeEreignis(ereignis({ kind: "exemplar_angelegt", new_value: "gut", detail: null }))).toBe("Disc erfasst, Zustand gut");
		// Nachtrag f2a: der Scanner haengt den Code an eine Disc ohne Code; von Hand ohne Anlass.
		expect(beschreibeEreignis(ereignis({ kind: "exemplar_geaendert", field: "ean", old_value: null, new_value: "4006381333931", detail: "scan" }))).toBe(
			"Disc – EAN: ohne Code → 4006381333931 (per Barcode)",
		);
		expect(beschreibeEreignis(ereignis({ kind: "exemplar_geaendert", field: "ean", old_value: "4006381333931", new_value: null, detail: null }))).toBe(
			"Disc – EAN: 4006381333931 → ohne Code",
		);
		// Nur die EAN heisst "ohne Code" (Nachtrag f2i) - die uebrigen Felder bleiben bei "leer".
		expect(beschreibeEreignis(ereignis({ kind: "exemplar_geaendert", field: "condition", old_value: null, new_value: "gut", detail: null }))).toBe(
			"Disc – Zustand: leer → gut",
		);
		expect(beschreibeEreignis(ereignis({ kind: "liste_eintrag_geaendert", field: "kind", old_value: "backlog", new_value: "todo", detail: "kopplung" }))).toBe(
			"Umgehängt: Backlog → To-Do (über die Bewertung)",
		);
	});

	it("nennt den Pruefgrund mit Vorher-Nachher", () => {
		expect(
			beschreibeEreignis(ereignis({ kind: "pruefliste_eingereiht", source: "sync", field: "dlc_erweitert", detail: "78 % → 60 %, Liste um 5 Trophäen gewachsen" })),
		).toBe("In die Prüfliste: neue DLC-Trophäen erschienen (78 % → 60 %, Liste um 5 Trophäen gewachsen)");
	});
});

describe("Quelle", () => {
	it("kommt aus der Herkunft eines Eintrags: nur der Import ist keine Handlung von Hand", () => {
		expect(quelleAusHerkunft("import")).toBe("import");
		for (const h of ["luecke", "wunsch", "manuell", "triage"]) expect(quelleAusHerkunft(h)).toBe("nutzer");
	});

	it("kommt aus der Art der Zuordnung: automatisch heisst Sync oder IGDB", () => {
		expect(quelleAusMatch("automatisch", "sync")).toBe("sync");
		expect(quelleAusMatch("automatisch", "igdb")).toBe("igdb");
		expect(quelleAusMatch("manuell", "igdb")).toBe("nutzer");
	});

	it("kennt genau die sechs Quellen", () => {
		for (const q of ["nutzer", "sync", "igdb", "import", "feed", "migration"]) expect(istEreignisQuelle(q)).toBe(true);
		expect(istEreignisQuelle("cron")).toBe(false);
		expect(istEreignisQuelle(null)).toBe(false);
	});
});
