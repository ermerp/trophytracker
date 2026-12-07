import { erstelleStoreClient, type StoreClient } from "../src/psn/store";
import { fakeFetch, type Aufruf } from "./psn-fake";

/**
 * Nachgebaute Seiten des PlayStation Store.
 *
 * Kein Test geht ins Netz, und keine Zeile stammt aus einer echten Antwort -
 * die FORM ist die gemessene (Abschnitt 7.4): ein
 * `<script id="env:…" type="application/json">`-Block mit `{args, cache}`,
 * darin `Concept:`, `Product:` und `GameCTA:`.
 */

/** Ein Kaufknopf, wie der Store ihn nennt. */
export type FakeCta = {
	typ: string;
	produktId: string;
	sku?: string;
	grundCents?: number;
	preisCents?: number;
	marke?: string[];
	/** Ohne Preis - so sieht der Knopf des zweiten Bausteins derselben Seite aus. */
	ohnePreis?: boolean;
};

function ctaEintrag(cta: FakeCta): [string, unknown] {
	const sku = cta.sku ?? `${cta.produktId}-E001`;
	const schluessel = `GameCTA:${cta.typ}:${cta.typ}:${sku}:OUTRIGHT`;
	if (cta.ohnePreis) return [schluessel, { id: schluessel, __typename: "GameCTA", type: cta.typ }];
	const grund = cta.grundCents ?? 1999;
	const preis = cta.preisCents ?? grund;
	return [
		schluessel,
		{
			id: schluessel,
			__typename: "GameCTA",
			type: cta.typ,
			price: {
				__typename: "Price",
				basePriceValue: grund,
				discountedValue: preis,
				currencyCode: "EUR",
				serviceBranding: cta.marke ?? ["NONE"],
				endTime: null,
				campaignId: null,
				isFree: false,
			},
		},
	];
}

/** Ein `env:`-Block, so wie die Seite ihn traegt. */
export function block(args: Record<string, string>, cache: Record<string, unknown>): string {
	return `<script id="env:${Math.random().toString(16).slice(2)}" type="application/json">${JSON.stringify({
		args,
		overrides: { theme: "dark", locale: "de-de" },
		cache,
		translations: {},
	})}</script>`;
}

/**
 * Eine Produktseite. `vorspann` ist Fuellmaterial - die echte Seite traegt
 * den Block erst nach rund 57 KB, und der Stromleser muss ihn trotzdem
 * finden.
 */
export function produktSeite(
	produktId: string,
	ctas: FakeCta[],
	optionen: { name?: string; vorspann?: number; vorblock?: boolean } = {},
): string {
	const fuellung = "<div>x</div>".repeat(Math.floor((optionen.vorspann ?? 0) / 12));
	// Der erste Baustein traegt denselben Knopf OHNE Preis - genau die Falle
	// aus der Messung vom 02.10.2026 (Horizon Forbidden West).
	const vor = optionen.vorblock
		? block(
				{ productId: produktId },
				Object.fromEntries([
					[`Product:${produktId}`, { id: produktId, __typename: "Product", name: optionen.name ?? "Spiel" }],
					ctaEintrag({ typ: "ADD_TO_CART", produktId, ohnePreis: true }),
				]),
			)
		: "";
	return (
		`<!doctype html><html><body>${fuellung}${vor}` +
		block(
			{ productId: produktId },
			Object.fromEntries([
				[`Product:${produktId}`, { id: produktId, __typename: "Product", name: optionen.name ?? "Spiel" }],
				...ctas.map(ctaEintrag),
			]),
		) +
		"</body></html>"
	);
}

/**
 * Sonys `platforms` eines nachgebauten Produkts (Nachtrag 20j-e): ausdruecklich
 * angegeben, `null` fuer "die Seite nennt keine", sonst wie das Praefix sagt -
 * so stimmen die Faelle ohne Cross-Gen mit dem Stand vor 20j-e ueberein.
 */
function fakePlattformen(id: string, plattformen: string[] | null | undefined): string[] | null {
	if (plattformen !== undefined) return plattformen;
	if (id.includes("-PPSA")) return ["PS5"];
	if (id.includes("-CUSA")) return ["PS4"];
	return null;
}

/**
 * Ein Block nur mit `platforms` je Produkt, als Teilobjekte ohne Namen - so
 * steht es auf der echten Seite NACH dem Concept-Block (gemessen am
 * 07.12.2026). Leer, wenn kein Produkt Plattformen hat.
 */
function plattformBlock(conceptId: string, produkte: { id: string; plattformen?: string[] | null }[]): string {
	const cache: Record<string, unknown> = {};
	for (const p of produkte) {
		const pf = fakePlattformen(p.id, p.plattformen);
		if (pf) cache[`Product:${p.id}`] = { id: p.id, __typename: "Product", platforms: pf };
	}
	if (Object.keys(cache).length === 0) return "";
	cache[`Concept:${conceptId}`] = { id: conceptId, __typename: "Concept", name: "Plattformen" };
	return block({ conceptId }, cache);
}

/**
 * Eine Concept-Seite mit ihrer Produktliste. Die `platforms` stehen wie auf
 * der echten Seite in einem eigenen Block danach (20j-e); `plattformen: null`
 * laesst sie fuer ein Produkt weg, `zwischen` legt Fuellung davor.
 */
export function conceptSeite(
	conceptId: string,
	produkte: { id: string; name: string | null; plattformen?: string[] | null }[],
	optionen: { standard?: string | null; angekuendigt?: boolean; vorspann?: number; zwischen?: number; nachher?: number } = {},
): string {
	const fuellung = "<div>x</div>".repeat(Math.floor((optionen.vorspann ?? 0) / 12));
	const cache: Record<string, unknown> = {
		[`Concept:${conceptId}`]: {
			id: conceptId,
			__typename: "Concept",
			defaultProduct: optionen.standard === null ? null : { __ref: `Product:${optionen.standard ?? produkte[0]?.id}` },
			isAnnounce: optionen.angekuendigt === true,
			products: produkte.map((p) => ({ __ref: `Product:${p.id}` })),
		},
	};
	for (const p of produkte) cache[`Product:${p.id}`] = { id: p.id, __typename: "Product", name: p.name };
	// Ein Baustein VOR dem richtigen, der nur den Namen traegt - die echte
	// Seite hat zwoelf bis vierzehn davon.
	return (
		`<!doctype html><html><body>${fuellung}` +
		block({ conceptId }, { [`Concept:${conceptId}`]: { id: conceptId, __typename: "Concept" } }) +
		block({ conceptId }, cache) +
		"<div>x</div>".repeat(Math.floor((optionen.zwischen ?? 0) / 12)) +
		plattformBlock(conceptId, produkte) +
		"<div>x</div>".repeat(Math.floor((optionen.nachher ?? 0) / 12)) +
		"</body></html>"
	);
}

export function htmlAntwort(text: string, status = 200): Response {
	return new Response(status >= 300 && status < 400 ? null : text, {
		status,
		headers: status >= 300 && status < 400 ? { location: "/" } : { "content-type": "text/html; charset=utf-8" },
	});
}

/**
 * Client mit vorgegebenen Seiten, nach Pfadmuster. Der letzte Eintrag gilt
 * fuer alle weiteren Aufrufe desselben Musters.
 */
export function fakeStore(seiten: Array<[RegExp, () => Response]>): { client: StoreClient; aufrufe: Aufruf[] } {
	const { fetch, aufrufe } = fakeFetch(seiten);
	return { client: erstelleStoreClient(fetch), aufrufe };
}

/** Ein Store, der auf jede Anfrage mit 302 antwortet - "kennt der Store nicht". */
export function storeOhne(): StoreClient {
	return fakeStore([[/store\.playstation\.com/, () => htmlAntwort("", 302)]]).client;
}

/** Eine Fassung auf einer nachgebauten Concept-Seite (Nachtrag 20j-c). */
export type FakeFassung = {
	id: string;
	name: string | null;
	grundCents?: number;
	preisCents?: number;
	/** Nur ein PS-Plus-Knopf, kein Kauf. */
	ohneKauf?: boolean;
	/** Neben dem Kauf ein Katalog-Knopf - im selben Block wie der Preis (gemessen am 06.12.2026). */
	plus?: boolean;
	/** `edition.features`; `undefined` laesst das Feld ganz weg. */
	inhalt?: string[];
	/** Sonys `platforms` im Editions-Baustein (20j-e); fehlt: wie das Praefix, `null`: keine. */
	plattformen?: string[] | null;
};

/**
 * Eine Concept-Seite in der Form vom 06.12.2026: vorn ein Block nur mit dem
 * Namen, dann der Concept-Block mit Produktliste und Namen (Knoepfe dort
 * OHNE Preis), dann Fuellung, dann der Editions-Baustein mit Inhaltslisten
 * und Preisen aller Fassungen - die Produkte dort ohne Namen, damit der
 * Sammler zusammenfuehren muss, dort auch `platforms` (20j-e) -, danach der
 * Rest der Seite.
 */
export function fassungsSeite(
	conceptId: string,
	fassungen: FakeFassung[],
	optionen: { standard?: string; zwischen?: number; nachher?: number } = {},
): string {
	const fuellung = (n: number) => "<div>x</div>".repeat(Math.floor(n / 12));
	const conceptCache: Record<string, unknown> = {
		[`Concept:${conceptId}`]: {
			id: conceptId,
			__typename: "Concept",
			defaultProduct: { __ref: `Product:${optionen.standard ?? fassungen[0]?.id}` },
			products: fassungen.map((f) => ({ __ref: `Product:${f.id}` })),
		},
	};
	for (const f of fassungen) {
		conceptCache[`Product:${f.id}`] = { id: f.id, __typename: "Product", name: f.name, edition: { name: "" } };
		const [k, v] = ctaEintrag({ typ: "ADD_TO_CART", produktId: f.id, ohnePreis: true });
		conceptCache[k] = v;
	}
	const editionen: Record<string, unknown> = {};
	for (const f of fassungen) {
		const plattformen = fakePlattformen(f.id, f.plattformen);
		editionen[`Product:${f.id}`] = {
			id: f.id,
			__typename: "Product",
			...(plattformen ? { platforms: plattformen } : {}),
			edition: { __typename: "ProductEdition", name: "", ...(f.inhalt === undefined ? {} : { features: f.inhalt }), type: "STANDARD" },
		};
		const cta = f.ohneKauf
			? ctaEintrag({ typ: "UPSELL_PS_PLUS_GAME_CATALOG", produktId: f.id, preisCents: 0, grundCents: f.grundCents ?? 1999, marke: ["PS_PLUS"] })
			: ctaEintrag({ typ: "ADD_TO_CART", produktId: f.id, grundCents: f.grundCents, preisCents: f.preisCents });
		editionen[cta[0]] = cta[1];
		if (f.plus && !f.ohneKauf) {
			const k = ctaEintrag({ typ: "UPSELL_PS_PLUS_GAME_CATALOG", produktId: f.id, sku: `${f.id}-E001:SUB`, preisCents: 0, grundCents: f.grundCents ?? 1999, marke: ["PS_PLUS"] });
			editionen[k[0]] = k[1];
		}
	}
	return (
		`<!doctype html><html><body>${fuellung(10_000)}` +
		block({ conceptId }, { [`Concept:${conceptId}`]: { id: conceptId, __typename: "Concept" } }) +
		block({ conceptId }, conceptCache) +
		fuellung(optionen.zwischen ?? 0) +
		block({ conceptId }, editionen) +
		fuellung(optionen.nachher ?? 0) +
		block({ conceptId }, { [`Concept:${conceptId}`]: { id: conceptId, __typename: "Concept", name: "Ende" } }) +
		"</body></html>"
	);
}
