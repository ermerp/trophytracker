import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiFehler } from "../frontend/src/api";
import { NetzFehler, SCHREIBEN_ABGERISSEN, SCHREIBEN_OHNE_NETZ } from "../frontend/src/netz";
import { auswertungslauf, kauflisteLauf, syncLauf, type Laufstand } from "../frontend/src/psnlauf";
import { ausZwischenablage, zugangSenden } from "../frontend/src/zugangeintragen";
import { alleUebernehmen } from "../frontend/src/zuordnunglauf";

/**
 * Was dasteht, wenn die Verbindung waehrend einer Arbeit wegbleibt (Nachtrag
 * f2m, 13.3): Zuordnung, PSN-Zugang und die Laeufe der Automatik.
 */
const json = (koerper: unknown, status = 200) =>
	new Response(JSON.stringify(koerper), { status, headers: { "content-type": "application/json" } });

/** `fetch` gibt der Reihe nach diese Antworten; ein Fehler wird geworfen. */
function netz(antworten: Array<Response | Error>, onLine = true) {
	const aufrufe: string[] = [];
	vi.stubGlobal("navigator", { onLine });
	vi.stubGlobal("fetch", async (pfad: string) => {
		aufrufe.push(pfad);
		const a = antworten.shift();
		if (a === undefined) throw new Error(`unerwarteter Aufruf ${pfad}`);
		if (a instanceof Error) throw a;
		return a;
	});
	return aufrufe;
}
const weg = () => new TypeError("Failed to fetch");
afterEach(() => vi.unstubAllGlobals());

describe("Laeufe der Automatik", () => {
	const verfolgen = async (lauf: (z: (s: Laufstand) => void) => Promise<void>) => {
		const staende: Laufstand[] = [];
		await lauf((s) => staende.push(s));
		return staende;
	};
	const seite = { status: "laufend", phase: "abruf", offset: 100, titlesSeen: 431, weiter: true };

	it("nimmt den Fortschritt weg, wenn die Verbindung mittendrin abreisst", async () => {
		netz([json(seite), weg()]);
		const s = await verfolgen((z) => syncLauf("Abruf läuft …", z));
		expect(s.map((x) => x.fortschritt)).toEqual(["Abruf läuft …", "Abruf: 100 von 431 Titeln …", null]);
		expect(s.at(-1)?.meldung).toBe(SCHREIBEN_ABGERISSEN);
	});

	it("nennt den Grund eines 502 aus `meldung`, nicht den Status", async () => {
		netz([json({ ...seite, status: "fehler", meldung: "PSN antwortet nicht." }, 502)]);
		expect((await verfolgen((z) => syncLauf("x", z))).at(-1)).toEqual({ fortschritt: null, meldung: "PSN antwortet nicht." });
		netz([json({ status: "fehler", meldung: "Kaufliste gesperrt." }, 502)]);
		expect((await verfolgen(kauflisteLauf)).at(-1)).toEqual({ fortschritt: null, meldung: "Kaufliste gesperrt." });
	});

	it("laesst nach einem Fehlversuch keinen Fortschritt stehen", async () => {
		netz([json(seite), json({ ...seite, weiter: false, meldung: "Zeitüberschreitung.", fehlversuche: 2 })]);
		const letzter = (await verfolgen((z) => syncLauf("x", z))).at(-1);
		expect(letzter?.fortschritt).toBeNull();
		expect(letzter?.meldung).toContain("Versuch 2 von 3");
	});

	it("erkennt die Anmeldeseite statt der API", async () => {
		netz([new Response("<html>", { headers: { "content-type": "text/html" } })]);
		expect((await verfolgen(kauflisteLauf)).at(-1)?.meldung).toContain("Anmeldung abgelaufen");
	});

	it("faengt das Auswerten nicht an, wenn schon das Zuruecksetzen scheitert", async () => {
		const aufrufe = netz([weg()], false);
		expect((await verfolgen(auswertungslauf)).at(-1)).toEqual({ fortschritt: null, meldung: SCHREIBEN_OHNE_NETZ });
		expect(aufrufe).toEqual(["/api/sync/normalize"]);
	});

	it("zeigt den Satz des Workers, wenn die Auswertung belegt ist", async () => {
		const aufrufe = netz([json({ fehler: "Es läuft gerade ein Abruf." }, 409)]);
		expect((await verfolgen(auswertungslauf)).at(-1)).toEqual({ fortschritt: null, meldung: "Es läuft gerade ein Abruf." });
		expect(aufrufe).toEqual(["/api/sync/normalize"]);
	});

	it("laesst das Ergebnis eines fertigen Laufs stehen", async () => {
		netz([json({ status: "erfolg", kauf: 2, plus: 1, entfallen: 0, weiter: true }), json({ status: "erfolg", kauf: 1, plus: 0, entfallen: 4, weiter: false })]);
		expect((await verfolgen(kauflisteLauf)).at(-1)).toEqual({ fortschritt: "Fertig: 3 gekauft, 1 über PS Plus, 4 nicht mehr im Katalog.", meldung: null });
	});
});

describe("Zugang eintragen", () => {
	const ZUGANG = "a1B2".repeat(16);

	it("meldet einen Netzfehler als Netzfehler, auch auf dem Weg ueber die Zwischenablage, und nennt das NPSSO nie", async () => {
		netz([weg()], false);
		const a = await ausZwischenablage(async () => `{"npsso":"${ZUGANG}"}`);
		expect("text" in a).toBe(true);
		const r = await zugangSenden((a as { text: string }).text);
		expect(r).toEqual({ art: "schlecht", text: SCHREIBEN_OHNE_NETZ });
		expect(JSON.stringify(r)).not.toContain(ZUGANG);
	});

	it("unterscheidet unlesbare Zwischenablage und unpassenden Inhalt", async () => {
		expect(await ausZwischenablage(() => Promise.reject(new Error("NotAllowed")))).toMatchObject({ rueck: { text: expect.stringContaining("ließ sich nicht lesen") } });
		expect(await ausZwischenablage(async () => "Einkaufszettel")).toMatchObject({ rueck: { text: expect.stringContaining("stand kein Zugang") } });
	});

	it("zeigt den Grund des Workers und sonst den eigenen Satz, nie den Status", async () => {
		netz([json({ fehler: "PSN lehnt ab." }, 401), json({}, 500)]);
		expect((await zugangSenden(ZUGANG)).text).toBe("PSN lehnt ab.");
		expect((await zugangSenden(ZUGANG)).text).toBe("Der Zugang konnte nicht gespeichert werden.");
	});
});

describe("alleUebernehmen in der Zuordnung", () => {
	const gruppen = ["A", "B", "C", "D"].map((titel) => ({ titel }));

	it("hoert bei einem Netzausfall auf und nennt, wie viele schon uebernommen sind", async () => {
		const versucht: string[] = [];
		const r = await alleUebernehmen(gruppen, async (g) => {
			versucht.push(g.titel);
			if (g.titel === "C") throw new NetzFehler(SCHREIBEN_OHNE_NETZ);
			return true;
		});
		expect(versucht).toEqual(["A", "B", "C"]);
		expect(r.abgebrochen).toBe(true);
		expect(r.uebernommen.map((g) => g.titel)).toEqual(["A", "B"]);
		expect(r.meldung).toBe(`Abgebrochen bei „C": ${SCHREIBEN_OHNE_NETZ} 2 Gruppen vorher schon übernommen.`);
	});

	it("ueberspringt eine einzelne abgewiesene Gruppe und nennt ihren Grund", async () => {
		const r = await alleUebernehmen(gruppen, async (g) => {
			if (g.titel === "B") throw new ApiFehler(409, { fehler: "Liste schon zugeordnet." });
			return true;
		});
		expect(r).toMatchObject({ abgebrochen: false, meldung: '3 Gruppen übernommen, nicht übernommen „B": Liste schon zugeordnet.' });
	});

	it("haelt bei einem Serverfehler und bei abgelaufener Anmeldung an - beides traefe jede folgende", async () => {
		for (const status of [500, 200]) {
			const r = await alleUebernehmen(gruppen, async () => { throw new ApiFehler(status, { fehler: "x" }); });
			expect(r).toMatchObject({ abgebrochen: true, uebernommen: [] });
			expect(r.meldung).toContain("Bis dahin war nichts übernommen.");
		}
	});

	it("zaehlt nur, was uebernommen wurde", async () => {
		expect((await alleUebernehmen(gruppen, async (g) => g.titel === "A")).meldung).toBe("1 Gruppe übernommen.");
		expect((await alleUebernehmen([], async () => true)).meldung).toContain("Nichts übernommen");
	});
});
