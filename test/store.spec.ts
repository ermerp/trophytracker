import { describe, expect, it } from "vitest";
import {
	OHNE_WEBSTORE,
	ergebnisAusFassungen,
	geltendeFassung,
	type StoreFassung,
	ctasAus,
	imPlusKatalog,
	istConceptBlock,
	istPreisBlock,
	kaufpreisAus,
	plattformenSammeln,
	BlockStrom,
	bloeckeAus,
	produktReihe,
	produkteAus,
	standardProdukt,
	storeAdresse,
} from "../src/domain/store";
import { conceptSeite, fakeStore, htmlAntwort, produktSeite } from "./store-fake";

/**
 * Die Auswertung der Store-Seiten (7.4, Stufe 21).
 *
 * Jeder Fall hier ist ein Befund aus der Messung vom 02.10.2026 - keiner ist
 * erfunden. Drei davon waren echte Fehler im ersten Entwurf und in keiner
 * Summe zu sehen.
 */

describe("Bloecke einer Store-Seite", () => {
	it("findet den Block zwischen anderem Markup", () => {
		const html = `<p>x</p><script id="env:abc" type="application/json">{"cache":{"a":1}}</script><p>y</p>`;
		expect(bloeckeAus(html)).toEqual([{ cache: { a: 1 } }]);
	});

	it("liefert nichts, solange der Block nicht vollstaendig ist - und ihn mit dem Rest", () => {
		// Genau der Fall beim Lesen als Strom: Das Stueck endet mitten im Block.
		const strom = new BlockStrom();
		expect(strom.weiter(`<script id="env:a" type="application/json">{"cache":`)).toEqual([]);
		expect(strom.weiter(`{}}</script>`)).toEqual([{ cache: {} }]);
	});

	it("ueberspringt einen Block, der kein JSON ist, statt steckenzubleiben", () => {
		const html = `<script id="env:a" type="application/json">kein json</script><script id="env:b" type="application/json">{"cache":{}}</script>`;
		expect(bloeckeAus(html)).toEqual([null, { cache: {} }]);
	});

	it("nimmt ein anderes Skript mit demselben Anfang nicht fuer einen Block", () => {
		const html = `<script id="env:x" type="text/javascript">{"cache":{"nein":1}}</script><script id="env:b" type="application/json">{"cache":{}}</script>`;
		expect(bloeckeAus(html)).toEqual([{ cache: {} }]);
	});

	it("findet dieselben Bloecke, wie klein die Stuecke auch sind (Stufe 18l)", () => {
		// Der Strom liefert Stuecke beliebiger Groesse; Marker, `</script>` und
		// Umlaute koennen ueber jede Grenze reichen. Gesucht wird nur im neuen
		// Teil - und genau dabei darf an einer Grenze nichts verloren gehen.
		const seite =
			produktSeite("EP1-A_00-X", [{ typ: "ADD_TO_CART", produktId: "EP1-A_00-X" }], { vorspann: 3_000, vorblock: true, name: "Ökö – Spiel" }) +
			`<script id="env:z" type="application/json">kein json</script>`;
		const amStueck = bloeckeAus(seite);
		expect(amStueck).toHaveLength(3);
		for (const groesse of [1, 2, 7, 15, 16, 17, 64, 1_000]) {
			const strom = new BlockStrom();
			const gefunden: unknown[] = [];
			for (let i = 0; i < seite.length; i += groesse) gefunden.push(...strom.weiter(seite.slice(i, i + groesse)));
			expect(gefunden, `Stuecke zu ${groesse}`).toEqual(amStueck);
		}
	});
});

describe("Der Block mit dem Preis", () => {
	const produktId = "EP9000-PPSA01521_00-FORBIDDENWESTPS5";

	it("nimmt NICHT den Baustein, dessen Kaufknopf keinen Preis traegt", () => {
		// Gemessen an Horizon Forbidden West: Block 50 111 hat den Knopf ohne
		// Preis, Block 62 420 denselben mit Preis.
		const html = produktSeite(produktId, [{ typ: "ADD_TO_CART", produktId, grundCents: 5999 }], { vorblock: true });
		let gefunden = 0;
		for (const daten of bloeckeAus(html)) {
			if (istPreisBlock(daten, produktId)) gefunden++;
		}
		expect(gefunden).toBe(1);
	});

	it("nimmt keinen Knopf, der zu einem anderen Produkt gehoert", () => {
		// Eine Produktseite traegt weiter unten die anderen FASSUNGEN samt
		// Preisen. Ohne den Filter landete der Preis der Complete Edition am
		// Basisspiel.
		const fremd = "EP9000-PPSA17903_00-HFWCE00000000000";
		const cache = {
			[`Product:${produktId}`]: { id: produktId, name: "Horizon Forbidden West" },
			[`GameCTA:ADD_TO_CART:ADD_TO_CART:${fremd}-E001:OUTRIGHT`]: {
				type: "ADD_TO_CART",
				price: { basePriceValue: 8999, discountedValue: 8999, serviceBranding: ["NONE"], currencyCode: "EUR" },
			},
		};
		expect(istPreisBlock({ cache }, produktId)).toBeNull();
		expect(ctasAus(cache, produktId)).toHaveLength(0);
	});
});

describe("Der Kaufpreis", () => {
	const p = "EP3383-PPSA14002_00-0872837811678079";

	it("nimmt den Kauf und nicht die PS-Plus-Werbung", () => {
		// Baldur's Gate 3: Der AKTIVE Knopf war die Probe fuer 0,00 EUR,
		// gekauft kostet es 48,99 statt 69,99 (gemessen am 02.10.2026).
		const ctas = [
			{ type: "UPSELL_PS_PLUS_TRIAL", price: { basePriceValue: 0, discountedValue: 0, serviceBranding: ["PS_PLUS"] } },
			{
				type: "ADD_TO_CART",
				price: { basePriceValue: 6999, discountedValue: 4899, serviceBranding: ["NONE"], currencyCode: "EUR" },
			},
		];
		expect(kaufpreisAus(ctas)).toEqual({ preisCents: 4899, grundpreisCents: 6999, waehrung: "EUR", istSale: true });
		expect(imPlusKatalog(ctas)).toBe(false);
	});

	it("erkennt den Katalog nur am Katalog-Knopf, nicht an einer Probe", () => {
		// Bei Mass Effect: Andromeda stand `isTiedToSubscription` am
		// PROBE-Knopf auf false - der Typ ist der Unterschied, nicht das Feld.
		expect(imPlusKatalog([{ type: "UPSELL_PS_PLUS_FULL_GAME_TRIAL", price: { serviceBranding: ["PS_PLUS"] } }])).toBe(false);
		expect(imPlusKatalog([{ type: "UPSELL_PS_PLUS_GAME_CATALOG", price: { serviceBranding: ["PS_PLUS"] } }])).toBe(true);
	});

	it("ist kein Angebot, wenn Grund- und Kaufpreis gleich sind", () => {
		const ctas = [{ type: "ADD_TO_CART", price: { basePriceValue: 2999, discountedValue: 2999, serviceBranding: ["NONE"] } }];
		expect(kaufpreisAus(ctas)?.istSale).toBe(false);
	});

	it("liefert null bei UNAVAILABLE - das Produkt gibt es, kaeuflich ist es nicht", () => {
		expect(kaufpreisAus([{ type: "UNAVAILABLE", price: null }])).toBeNull();
	});

	it("laesst 0 Cent gelten: gratis ist ein Wert, kein fehlender", () => {
		const ctas = [{ type: "ADD_TO_CART", price: { basePriceValue: 0, discountedValue: 0, serviceBranding: ["NONE"] } }];
		expect(kaufpreisAus(ctas)?.preisCents).toBe(0);
	});

	it("nennt den Namen des Produkts, damit eine Edition auffaellt", () => {
		const html = produktSeite(p, [{ typ: "ADD_TO_CART", produktId: p }], { name: "Baldur's Gate 3" });
		const [daten] = bloeckeAus(html);
		expect((istPreisBlock(daten, p) as Record<string, { name?: string }>)[`Product:${p}`].name).toBe("Baldur's Gate 3");
	});
});

describe("Die Wahl des Produkts auf einer Concept-Seite", () => {
	const reihe = (produkte: { id: string; name: string | null }[], titel: string, pf: "PS4" | "PS5", std: string | null = null) =>
		produktReihe(produkte, titel, pf, std).map((p) => p.id);

	it("nimmt die Fassung der richtigen Plattform", () => {
		// Horizon Forbidden West: ein Concept, zwei Fassungen, zwei Preise
		// (PS5 59,99 / PS4 49,99 - gemessen).
		const produkte = [
			{ id: "EP9000-PPSA01521_00-FORBIDDENWESTPS5", name: "Horizon Forbidden West" },
			{ id: "EP9000-CUSA24705_00-FORBIDDENWESTPS4", name: "Horizon Forbidden West" },
		];
		expect(reihe(produkte, "Horizon Forbidden West", "PS5")[0]).toContain("PPSA01521");
		expect(reihe(produkte, "Horizon Forbidden West", "PS4")[0]).toContain("CUSA24705");
	});

	it("verwirft die Demo, statt ihren Preis zu nehmen", () => {
		// Der Fehler des ersten Entwurfs: 0,25 EUR fuer "Kitchen [demo]" als
		// Preis von Resident Evil 7.
		const produkte = [{ id: "EP0102-CUSA06799_00-BH70000KITCHEN01", name: "Kitchen [demo]" }];
		expect(reihe(produkte, "Resident Evil 7: Biohazard", "PS4")).toEqual([]);
	});

	it("nimmt keine Demo, deren Name den Spieltitel enthaelt - auch nicht als Sonys Standard (20j-b)", () => {
		// Resident Evil 2 (PS4) trug seit dem ersten Store-Lauf "RESIDENT EVIL 2
		// R.P.D. Demo" fuer 0,25 EUR: Der Rueckfall "verwandt" liess sie durch,
		// weil "resident evil 2" im Schluessel des Demo-Namens steckt.
		const demo = "EP0102-CUSA09193_00-RE2RPDDEMO000000";
		const spiel = "EP0102-CUSA09193_00-BIOHAZARDRE2EU01";
		expect(reihe([{ id: demo, name: "RESIDENT EVIL 2 R.P.D. Demo" }], "Resident Evil 2", "PS4", demo)).toEqual([]);
		expect(reihe([{ id: demo, name: "Resident Evil 3: Raccoon City Demo" }], "Resident Evil 3", "PS4")).toEqual([]);
		expect(
			reihe([{ id: demo, name: "RESIDENT EVIL 2 R.P.D. Demo" }, { id: spiel, name: "Resident Evil 2 Deluxe Edition" }], "Resident Evil 2", "PS4", demo),
		).toEqual([spiel]);
		// In Klammern ebenso, und jedes Wort der Liste.
		for (const name of ["Resident Evil 2 [Trial]", "Resident Evil 2 (Testversion)", "Resident Evil 2 Beta", "Resident Evil 2 Prologue", "Resident Evil 2 Probeversion", "Resident Evil 2: Prolog"]) {
			expect(reihe([{ id: demo, name }], "Resident Evil 2", "PS4"), name).toEqual([]);
		}
	});

	it("laesst ein Probe-Wort zu, wenn der Spieltitel es selbst traegt, und verwechselt keine Wortteile (20j-b)", () => {
		const id = "EP0102-CUSA00003_00-PROLOGUE00000001";
		expect(reihe([{ id, name: "Prologue" }], "Prologue", "PS4")).toEqual([id]);
		expect(reihe([{ id, name: "Demolition Racer" }], "Demolition Racer", "PS4")).toEqual([id]);
		expect(reihe([{ id, name: "Trials Rising Gold Edition" }], "Trials Rising", "PS4")).toEqual([id]);
	});

	it("nimmt keinen Soundtrack, wenn das Spiel selbst fehlt - auch nicht als Sonys Standard (20j-g)", () => {
		// Der Fall vom 11.12.2026, mit erfundenem Namen: Das Spiel wird nicht
		// mehr verkauft, uebrig ist sein Soundtrack, und der Rueckfall
		// "verwandt" nahm ihn, weil der Spieltitel in seinem Namen steckt.
		const ost = "EP9999-CUSA99003_00-NEBELFEUEROST001";
		expect(reihe([{ id: ost, name: "NEBELFEUER™: Original-Soundtrack" }], "Nebelfeuer", "PS4")).toEqual([]);
		expect(reihe([{ id: ost, name: "NEBELFEUER™: Original-Soundtrack" }], "Nebelfeuer", "PS4", ost)).toEqual([]);
		expect(reihe([{ id: ost, name: "Nebelfeuer OST" }], "Nebelfeuer", "PS4")).toEqual([]);
		expect(reihe([{ id: ost, name: "Nebelfeuer (Soundtrack)" }], "Nebelfeuer", "PS4")).toEqual([]);
	});

	it("verwechselt bei Beigaben keine Wortteile und laesst ein Spiel mit 'Soundtrack' im Titel zu (20j-g)", () => {
		const id = "EP9999-CUSA99004_00-ERFUNDENSPIEL000";
		// "ost" steckt in Ghost, Frost, Lost - kein ganzes Wort. Der Wortteil
		// steht nur im Produktnamen, sonst griffe schon die Titel-Ausnahme.
		expect(reihe([{ id, name: "Nebelfeuer: Ghost Edition" }], "Nebelfeuer", "PS4")).toEqual([id]);
		expect(reihe([{ id, name: "Nebelfeuer - Frostbite Edition" }], "Nebelfeuer", "PS4")).toEqual([id]);
		expect(reihe([{ id, name: "Nebelfeuer: Lost Tales" }], "Nebelfeuer", "PS4")).toEqual([id]);
		// Traegt der Spieltitel das Wort selbst, ist es kein Ausschluss.
		expect(reihe([{ id, name: "Soundtrack Racer™" }], "Soundtrack Racer", "PS4")).toEqual([id]);
	});

	describe("Grundspiel bevorzugen (20j-b, Entscheidung des Nutzers vom 04.12.2026)", () => {
		it("zaehlt eine Plattformangabe im Namen nicht mit - Atomic Heart", () => {
			// "(PS4 & PS5)" machte den Schluessel zu "atomic heart ps4": Das
			// Grundspiel fiel aus der Gruppe, die Ultimate Edition (109,99) gewann.
			const ultimate = "EP4133-PPSA10695_00-ATOMICHEARTULTIM";
			const grund = "EP4133-PPSA10695_00-ATOMICHEARTGAME0";
			const produkte = [
				{ id: ultimate, name: "Atomic Heart - Ultimate Edition" },
				{ id: grund, name: "Atomic Heart (PS4 & PS5)" },
				{ id: "EP4133-PPSA10695_00-ATOMICHEARTGLDED", name: "Atomic Heart - Gold Edition (PS4 & PS5)" },
			];
			expect(reihe(produkte, "Atomic Heart", "PS5", ultimate)[0]).toBe(grund);
		});

		it("zaehlt fehlende Leerzeichen nicht mit - Far Cry 6", () => {
			const goty = "EP0001-PPSA01870_00-FC6EDGOTY0000000";
			const grund = "EP0001-PPSA01870_00-FC6EDSTANDARD000";
			const produkte = [
				{ id: grund, name: "FARCRY 6" },
				{ id: goty, name: "Far Cry® 6 Game of the Year Edition" },
				{ id: "EP0001-PPSA01870_00-FC6EDITIONGOLD00", name: "FARCRY 6 Gold Edition" },
			];
			expect(reihe(produkte, "Far Cry 6", "PS5", grund)[0]).toBe(grund);
		});

		it("misst die Laenge ohne 'Standard Edition' - Forza Horizon 5", () => {
			const deluxe = "UP6312-PPSA22327_00-0547256477986893";
			const standard = "UP6312-PPSA22327_00-0629872585919347";
			const produkte = [
				{ id: "UP6312-PPSA22327_00-0810100104879906", name: "Forza Horizon 5 Premium Edition" },
				{ id: standard, name: "Forza Horizon 5 Standard Edition" },
				{ id: deluxe, name: "Forza Horizon 5 Deluxe Edition" },
			];
			expect(reihe(produkte, "Forza Horizon 5", "PS5", standard)[0]).toBe(standard);
		});

		it("laesst einen bisherigen Treffer gleich - und 'fuer PS5' zieht keine Digital+ Edition in die Gruppe", () => {
			const enhanced = "EP1001-PPSA03603_00-MMSENHANCED00000";
			const produkte = [
				{ id: "EP1001-PPSA03603_00-MMSLEGENDARY0000", name: "Marvel's Midnight Suns Legendary Edition für PS5™" },
				{ id: enhanced, name: "Marvel's Midnight Suns Enhanced Edition" },
				{ id: "EP1001-PPSA03603_00-MMSDIGITALPLUS00", name: "Marvel's Midnight Suns Digital+ Edition für PS5™" },
			];
			expect(reihe(produkte, "Marvel's Midnight Suns", "PS5", enhanced)[0]).toBe(enhanced);
			const dragonAge = [
				{ id: "EP0006-CUSA00503_00-DA3GAMEOFTHEYEAR", name: "Dragon Age™: Inquisition - Game of the Year Edition" },
				{ id: "EP0006-CUSA00503_00-DAIDELUXEEDITION", name: "Dragon Age™: Inquisition Deluxe Edition" },
				{ id: "EP0006-CUSA00503_00-DAINQUISITION000", name: "Dragon Age™: Inquisition" },
			];
			expect(reihe(dragonAge, "Dragon Age: Inquisition", "PS4", "EP0006-CUSA00503_00-DA3GAMEOFTHEYEAR")).toEqual([
				"EP0006-CUSA00503_00-DAINQUISITION000",
				"EP0006-CUSA00503_00-DAIDELUXEEDITION",
				"EP0006-CUSA00503_00-DA3GAMEOFTHEYEAR",
			]);
		});
	});

	it("zieht das Basisspiel der Jubilaeumsausgabe vor", () => {
		// SnowRunner: Sonys Standardprodukt ist die 5-Year Anniversary Edition
		// fuer 129,99 - das Basisspiel kostet 39,99.
		const produkte = [
			{ id: "EP4133-PPSA04929_00-SNOWRUNNER5YEARE", name: "SnowRunner - 5-Year Anniversary Edition" },
			{ id: "EP4133-PPSA04929_00-SNOWRUNNERGAME01", name: "SnowRunner" },
		];
		expect(reihe(produkte, "SnowRunner", "PS5", "EP4133-PPSA04929_00-SNOWRUNNER5YEARE")[0]).toContain("SNOWRUNNERGAME01");
	});

	it("nimmt das Basisspiel, auch wenn Sony die Deluxe Edition vorschlaegt", () => {
		// Der Fall aus der Abnahme am 03.10.2026: Beide Produkte reduzieren auf
		// denselben Titelschluessel, weil `titelSchluessel` "deluxe edition"
		// wegtraegt - und Sonys Standardprodukt ist die teure Fassung.
		// Gekostet hat das den Faktor 3,3: 49,99 statt 14,99 EUR.
		const basis = "EP4008-CUSA07582_00-OUTCAST000000000";
		const deluxe = "EP4008-CUSA07582_00-SIEE600000000000";
		const produkte = [
			{ id: basis, name: "Outcast - Second Contact" },
			{ id: deluxe, name: "Outcast – Second Contact Deluxe Edition" },
		];
		expect(reihe(produkte, "Outcast: Second Contact", "PS4", deluxe)[0]).toBe(basis);
	});

	it("laesst Sonys Standardprodukt vorn, wo der Name NICHT passt", () => {
		// Ausserhalb der Treffergruppe gibt es keinen Titelbeleg - dort bleibt
		// Sonys Wahl die beste Auskunft, auch wenn ein kuerzerer Name danebensteht.
		const kurz = "EP1018-CUSA04402_00-KURZ000000000000";
		const std = "EP1018-CUSA04402_00-KRAKENEDIT0STAND";
		const produkte = [
			{ id: kurz, name: "Mittelerde" },
			{ id: std, name: "Mittelerde: Schatten des Krieges" },
		];
		expect(reihe(produkte, "Middle-earth: Shadow of War", "PS4", std)[0]).toBe(std);
	});

	it("nimmt Sonys Standardprodukt, wenn der Name uebersetzt ist", () => {
		const produkte = [{ id: "EP1018-CUSA04402_00-KRAKENEDIT0STAND", name: "Mittelerde: Schatten des Krieges" }];
		expect(reihe(produkte, "Middle-earth: Shadow of War", "PS4", "EP1018-CUSA04402_00-KRAKENEDIT0STAND")).toHaveLength(1);
	});

	it("laesst einen Rueckfall nur bei verwandtem Namen zu", () => {
		const produkte = [
			{ id: "EP0102-CUSA00001_00-SOMETHINGELSE001", name: "Ein ganz anderes Spiel" },
			{ id: "EP0102-CUSA00002_00-YAKUZA6DELUXE001", name: "Yakuza 6: The Song of Life Deluxe" },
		];
		expect(reihe(produkte, "Yakuza 6: The Song of Life", "PS4")).toEqual(["EP0102-CUSA00002_00-YAKUZA6DELUXE001"]);
	});

	describe("Plattform aus Sonys platforms, Praefix nur als Rueckfall (20j-e)", () => {
		// Erfundene Ids in der Form der echten.
		const CROSSGEN = "EP9999-PPSA99010_00-ERFUNDENCROSSGEN";
		const NUR_PS4 = "EP9999-CUSA99011_00-ERFUNDENNURPS400";
		const ids = (produkte: { id: string; name: string | null; plattformen?: string[] | null }[], pf: "PS4" | "PS5") =>
			produktReihe(produkte, "Nebelwald", pf, null).map((p) => p.id);

		it("nimmt ein PPSA-Produkt mit [PS4, PS5] fuer PS4", () => {
			// Am Praefix allein waere es kein PS4-Produkt - der Befund `fremd`,
			// den 8 von 11 PS4-Releases zu Unrecht trugen (06.12.2026).
			expect(ids([{ id: CROSSGEN, name: "Nebelwald", plattformen: ["PS4", "PS5"] }], "PS4")).toEqual([CROSSGEN]);
			expect(ids([{ id: CROSSGEN, name: "Nebelwald", plattformen: ["PS4", "PS5"] }], "PS5")).toEqual([CROSSGEN]);
		});

		it("nimmt ein CUSA-Produkt mit [PS4] nicht fuer PS5 - und platforms gilt auch gegen das Praefix", () => {
			expect(ids([{ id: NUR_PS4, name: "Nebelwald", plattformen: ["PS4"] }], "PS5")).toEqual([]);
			// Der Fall, in dem NUR platforms entscheidet: Das Praefix sagte PS5.
			expect(ids([{ id: CROSSGEN, name: "Nebelwald", plattformen: ["PS4"] }], "PS5")).toEqual([]);
		});

		it("faellt ohne platforms auf das Praefix zurueck - fehlend, null oder leer", () => {
			for (const plattformen of [undefined, null, []]) {
				expect(ids([{ id: CROSSGEN, name: "Nebelwald", plattformen }], "PS4"), String(plattformen)).toEqual([]);
				expect(ids([{ id: CROSSGEN, name: "Nebelwald", plattformen }], "PS5"), String(plattformen)).toEqual([CROSSGEN]);
				expect(ids([{ id: NUR_PS4, name: "Nebelwald", plattformen }], "PS4"), String(plattformen)).toEqual([NUR_PS4]);
			}
		});

		it("sammelt platforms aus einem spaeteren Block, auch aus Teilobjekten ohne Namen", () => {
			// Wie bei Resident Evil 7 (07.12.2026): Der Concept-Block traegt sie
			// nicht, ein spaeterer schon. Der erste Fund gilt, Leeres zaehlt nicht.
			const html = conceptSeite("1", [
				{ id: CROSSGEN, name: "Nebelwald", plattformen: ["PS4", "PS5"] },
				{ id: NUR_PS4, name: "Nebelwald", plattformen: null },
			]);
			const [, concept, spaeter] = bloeckeAus(html);
			const ziel = new Map<string, readonly string[]>();
			plattformenSammeln(concept, ziel);
			expect(ziel.size).toBe(0);
			plattformenSammeln(spaeter, ziel);
			expect(Object.fromEntries(ziel)).toEqual({ [CROSSGEN]: ["PS4", "PS5"] });
			plattformenSammeln({ cache: { [`Product:${CROSSGEN}`]: { platforms: ["PS5"] }, [`Product:${NUR_PS4}`]: { platforms: [] } } }, ziel);
			expect(Object.fromEntries(ziel)).toEqual({ [CROSSGEN]: ["PS4", "PS5"] });
		});
	});

	it("liest Produkte und Standardprodukt aus dem Concept-Block", () => {
		const html = conceptSeite("234959", [
			{ id: "EP4133-PPSA04929_00-SNOWRUNNERGAME01", name: "SnowRunner" },
			{ id: "EP4133-PPSA04929_00-SNOWRUNNERPRMEDI", name: "SnowRunner - 1-Year Anniversary Edition" },
		]);
		for (const daten of bloeckeAus(html)) {
			const treffer = istConceptBlock(daten);
			if (!treffer) continue;
			expect(produkteAus(treffer.cache, treffer.concept)).toHaveLength(2);
			expect(standardProdukt(treffer.concept)).toContain("SNOWRUNNERGAME01");
			return;
		}
		throw new Error("kein Concept-Block gefunden");
	});
});

describe("Eine eingefuegte Store-Adresse", () => {
	const PRODUKT = "EP0001-CUSA11560_00-AC3GAMEPS4000001";

	it("liest die Produkt-Id aus einer kopierten Adresse", () => {
		expect(storeAdresse(`https://store.playstation.com/de-de/product/${PRODUKT}`)).toEqual({
			art: "produkt",
			id: PRODUKT,
		});
	});

	it("nimmt jede Sprachfassung und stoert sich nicht an Anhaengseln", () => {
		expect(storeAdresse(`  https://store.playstation.com/en-us/product/${PRODUKT}/?smcid=x#top  `)).toEqual({
			art: "produkt",
			id: PRODUKT,
		});
	});

	it("erkennt eine Concept-Adresse - die haengt am Spiel, nicht am Release", () => {
		expect(storeAdresse("https://store.playstation.com/de-de/concept/231856")).toEqual({ art: "concept", id: "231856" });
	});

	it("nimmt auch die blosse Id, beide Formen", () => {
		expect(storeAdresse(PRODUKT)).toEqual({ art: "produkt", id: PRODUKT });
		expect(storeAdresse("231856")).toEqual({ art: "concept", id: "231856" });
	});

	it("verwirft, was keine Store-Adresse ist", () => {
		// Lieber nichts als eine geratene Id: Daran haengt der Preis.
		for (const murks of ["", "   ", "Assassin's Creed", "https://example.invalid/product/X", "EP0001-CUSA11560_00"]) {
			expect(storeAdresse(murks), murks).toBeNull();
		}
	});

	it("verwirft eine Concept-Adresse ohne Zahl und eine Produktadresse mit falschem Muster", () => {
		expect(storeAdresse("https://store.playstation.com/de-de/concept/abc")).toBeNull();
		expect(storeAdresse("https://store.playstation.com/de-de/product/kaputt")).toBeNull();
	});
});

describe("Plattformen ohne Web-Store", () => {
	it("nennt PS3 und Vita - dort fragt der Schritt gar nicht erst", () => {
		expect([...OHNE_WEBSTORE].sort()).toEqual(["PS3", "PSVITA"]);
	});
});

describe("Der Abruf", () => {
	const p = "EP9000-PPSA01521_00-FORBIDDENWESTPS5";

	it("liest den Preis, auch wenn der Block erst spaet auf der Seite steht", async () => {
		// Gemessen liegt er bei rund 57 bis 65 KB von bis zu 1,4 MB.
		const html = produktSeite(p, [{ typ: "ADD_TO_CART", produktId: p, grundCents: 5999 }], {
			vorspann: 80_000,
			vorblock: true,
			name: "Horizon Forbidden West",
		});
		const { client } = fakeStore([[/\/product\//, () => htmlAntwort(html)]]);
		await expect(client.holePreis(p)).resolves.toMatchObject({ preisCents: 5999, produktName: "Horizon Forbidden West" });
	});

	it("liest den Preis aus einem Strom kleiner Stuecke und hoert danach auf (Stufe 18l)", async () => {
		// Byteweise geschnitten, also auch mitten in Umlauten und Markern. Nach
		// dem Preisblock folgt noch reichlich Seite, die nie gelesen werden soll.
		const html =
			produktSeite(p, [{ typ: "ADD_TO_CART", produktId: p, grundCents: 5999 }], {
				vorspann: 60_000,
				vorblock: true,
				name: "Horizon – Ökö",
			}) + "<div>x</div>".repeat(50_000);
		const bytes = new TextEncoder().encode(html);
		for (const groesse of [333, 4_096]) {
			let geholt = 0;
			const strom = new ReadableStream<Uint8Array>({
				pull(c) {
					if (geholt >= bytes.length) return c.close();
					c.enqueue(bytes.slice(geholt, geholt + groesse));
					geholt += groesse;
				},
			});
			const { client } = fakeStore([
				[/\/product\//, () => new Response(strom, { headers: { "content-type": "text/html; charset=utf-8" } })],
			]);
			await expect(client.holePreis(p)).resolves.toMatchObject({ preisCents: 5999, produktName: "Horizon – Ökö" });
			expect(geholt, `Stuecke zu ${groesse}`).toBeLessThan(80_000);
		}
	});

	it("bricht nach der Obergrenze ab, statt eine umgebaute Seite ganz zu parsen", async () => {
		const html = "<div>x</div>".repeat(40_000) + produktSeite(p, [{ typ: "ADD_TO_CART", produktId: p }]);
		expect(html.length).toBeGreaterThan(256 * 1024);
		const { client } = fakeStore([[/\/product\//, () => htmlAntwort(html)]]);
		await expect(client.holePreis(p)).resolves.toBeNull();
	});

	it("wertet den Koerper einer Weiterleitung nicht aus", async () => {
		// Eine unbekannte Produkt-Id leitet auf die Startseite um (gemessen:
		// 302 auf "/"), eine falsche Sku auf eine Fehlerseite. Entschieden
		// wird am Status - selbst ein Koerper, der einen Preis enthielte,
		// aendert daran nichts.
		const ziel = "EP9000-CUSA13323_00";
		const mitPreis = produktSeite(ziel, [{ typ: "ADD_TO_CART", produktId: ziel, grundCents: 1234 }]);
		const { client, aufrufe } = fakeStore([
			[/\/product\//, () => new Response(mitPreis, { status: 302, headers: { location: "/" } })],
		]);
		await expect(client.holePreis(ziel)).resolves.toBeNull();
		expect(aufrufe).toHaveLength(1);
	});

	it("unterscheidet delistet von unlesbar", async () => {
		const leer = conceptSeite("231840", [], { standard: null, angekuendigt: true });
		const { client } = fakeStore([[/\/concept\//, () => htmlAntwort(leer)]]);
		// HITMAN 2: products leer, "Angekuendigt" - der Store fuehrt nichts mehr.
		await expect(client.holeConcept("231840")).resolves.toMatchObject({ ohneProdukt: true });

		const ohneBlock = fakeStore([[/\/concept\//, () => htmlAntwort("<html><body>nichts</body></html>")]]);
		await expect(ohneBlock.client.holeConcept("231840")).resolves.toBeNull();
	});

	describe("Die Concept-Seite mit platforms (20j-e)", () => {
		const CROSSGEN = "EP9999-PPSA99010_00-ERFUNDENCROSSGEN";
		const DELUXE = "EP9999-PPSA99010_00-ERFUNDENDELUXE00";

		/** Eine Antwort in Stuecken, die mitzaehlt, wie viel abgeholt wurde. */
		function stueckweise(html: string) {
			const bytes = new TextEncoder().encode(html);
			const zaehler = { geholt: 0, gesamt: bytes.length };
			const antwort = () =>
				new Response(
					new ReadableStream<Uint8Array>({
						pull(c) {
							if (zaehler.geholt >= bytes.length) return c.close();
							c.enqueue(bytes.slice(zaehler.geholt, zaehler.geholt + 4_096));
							zaehler.geholt += 4_096;
						},
					}),
					{ headers: { "content-type": "text/html; charset=utf-8" } },
				);
			return { antwort, zaehler };
		}

		const seite = (plattformen: string[] | null) =>
			conceptSeite(
				"1",
				[
					{ id: CROSSGEN, name: "Nebelwald", plattformen },
					{ id: DELUXE, name: "Nebelwald Deluxe Edition", plattformen },
				],
				{ zwischen: 100_000, nachher: 200_000 },
			);

		it("liest ueber den Concept-Block hinaus bis zu den platforms und hoert dann auf", async () => {
			const { antwort, zaehler } = stueckweise(seite(["PS4", "PS5"]));
			const { client } = fakeStore([[/\/concept\//, antwort]]);
			const stand = await client.holeConcept("1");
			expect(stand).toMatchObject({
				produkte: [
					{ id: CROSSGEN, plattformen: ["PS4", "PS5"] },
					{ id: DELUXE, plattformen: ["PS4", "PS5"] },
				],
			});
			expect(zaehler.geholt).toBeGreaterThan(100_000);
			expect(zaehler.geholt).toBeLessThan(150_000);
		});

		it("laesst die Plattformen leer, wenn die Seite keine nennt - dann gilt das Praefix", async () => {
			const { antwort } = stueckweise(seite(null));
			const { client } = fakeStore([[/\/concept\//, antwort]]);
			const stand = await client.holeConcept("1");
			expect(stand).toMatchObject({ produkte: [{ id: CROSSGEN, plattformen: null }, { id: DELUXE, plattformen: null }] });
		});

		it("die Gegenprobe der Region liest nur bis zum Concept-Block", async () => {
			// Sie fragt nur, OB es Produkte gibt (21f) - platforms braucht sie nicht.
			const { antwort, zaehler } = stueckweise(seite(["PS4", "PS5"]));
			const { client } = fakeStore([[/\/concept\//, antwort]]);
			await expect(client.kenntAndereRegion("1")).resolves.toBe(true);
			expect(zaehler.geholt).toBeLessThan(50_000);
		});
	});

	it("wirft bei einem Serverfehler, statt ihn als 'kein Preis' auszugeben", async () => {
		const { client } = fakeStore([[/\/product\//, () => htmlAntwort("kaputt", 500)]]);
		await expect(client.holePreis(p)).rejects.toThrow(/500/);
	});
});

describe("geltendeFassung - hoehere Fassung zum gleichen oder tieferen Preis (Nachtrag 20j-d)", () => {
	const fassung = (id: string, preis: [aktuell: number, regulaer: number] | null): StoreFassung => ({
		produktId: id,
		name: id,
		preis: preis === null ? null : { preisCents: preis[0], grundpreisCents: preis[1], waehrung: "EUR", istSale: preis[0] < preis[1] },
		inhalt: [],
		grundspiel: id === "eigen",
		imPlusKatalog: false,
	});
	const geltend = (...f: StoreFassung[]) => geltendeFassung(f, "eigen")?.geltend.produktId;

	it("nimmt eine Fassung mit strikt hoeherem regulaerem Preis, die jetzt weniger kostet", () => {
		expect(geltend(fassung("eigen", [7999, 7999]), fassung("deluxe", [5939, 8999]))).toBe("deluxe");
	});

	it("wechselt nicht bei gleichem regulaerem Preis - gleicher Rang (Blair Witch)", () => {
		expect(geltend(fassung("eigen", [2999, 2999]), fassung("vr", [1999, 2999]))).toBe("eigen");
	});

	it("bei gleichem aktuellem Preis gewinnt die hoehere Fassung", () => {
		expect(geltend(fassung("eigen", [4999, 4999]), fassung("deluxe", [4999, 6999]))).toBe("deluxe");
	});

	it("unter zwei hoeheren zum gleichen Preis gewinnt die mit dem hoeheren Normalpreis", () => {
		expect(geltend(fassung("eigen", [4999, 4999]), fassung("gold", [3999, 6999]), fassung("ultimate", [3999, 9999]))).toBe("ultimate");
	});

	it("bleibt bei der eigenen, wenn sie guenstiger ist", () => {
		expect(geltend(fassung("eigen", [3999, 7999]), fassung("deluxe", [5939, 8999]))).toBe("eigen");
	});

	it("nimmt keine tiefere Fassung, auch wenn sie billiger ist", () => {
		expect(geltend(fassung("eigen", [7999, 7999]), fassung("billig", [999, 1999]))).toBe("eigen");
	});

	it("uebergeht eine Fassung ohne Kaufpreis", () => {
		expect(geltend(fassung("eigen", [7999, 7999]), fassung("plus", null))).toBe("eigen");
	});

	it("gibt null, wenn die eigene Fassung keinen Kaufpreis hat oder fehlt", () => {
		expect(geltendeFassung([fassung("eigen", null), fassung("deluxe", [5939, 8999])], "eigen")).toBeNull();
		expect(geltendeFassung([fassung("deluxe", [5939, 8999])], "eigen")).toBeNull();
	});

	it("das Ergebnis behaelt Produkt-Id und Name der eigenen und traegt den geltenden Preis", () => {
		const e = ergebnisAusFassungen([fassung("eigen", [7999, 7999]), fassung("deluxe", [5939, 8999])], "eigen");
		expect(e).toMatchObject({
			produktId: "eigen",
			produktName: "eigen",
			preisCents: 5939,
			grundpreisCents: 8999,
			istSale: true,
			hoeher: { produktId: "deluxe", produktName: "deluxe", eigenCents: 7999 },
			eigenGrundspiel: true,
		});
		expect(ergebnisAusFassungen([fassung("eigen", [7999, 7999])], "eigen")).toMatchObject({ hoeher: null });
	});
});
